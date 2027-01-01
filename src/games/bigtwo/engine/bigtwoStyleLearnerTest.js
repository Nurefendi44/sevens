/* Quick verification for Big Two style learner (run with: node src/games/bigtwo/engine/bigtwoStyleLearnerTest.js) */
import assert from 'node:assert/strict';
import { initBigTwo, playComboBigTwo, passTurnBigTwo } from './bigtwoEngine.js';
import { chooseBigTwoBotMove } from '../../../engine/botAI.js';
import {
  createEmptyStyleModel,
  recordHumanBigTwoDecision,
  chooseStyledBigTwoMove,
  buildDecisionContext,
  summarizeStyleModel,
} from './bigtwoStyleLearner.js';

// Synthetic "human" with a distinct style: always plays the STRONGEST legal non-suicidal option,
// prefers single cards on lead, and never passes when able to beat.
function syntheticHuman(gameState, pid) {
  const ctx = buildDecisionContext(gameState, pid);
  const plays = ctx.candidates.filter((c) => !c.isPass && !c.suicidal);
  if (plays.length === 0) return ctx.isFreeTurn ? chooseBigTwoBotMove(gameState, pid) : { action: 'pass' };
  const singles = plays.filter((c) => c.cards.length === 1);
  const pool = ctx.isFreeTurn && singles.length ? singles : plays;
  const best = pool.reduce((a, b) => (b.strength > a.strength ? b : a));
  return { action: 'play', cards: best.cards };
}

const sameMove = (a, b) => {
  if (a.action !== b.action) return false;
  if (a.action === 'pass') return true;
  const k = (cs) => cs.map((c) => `${c.rank}_${c.suit}`).sort().join('|');
  return k(a.cards) === k(b.cards);
};

function runGames(n, model, evalMode = false) {
  let agree = 0;
  let total = 0;
  for (let g = 0; g < n; g++) {
    let s = initBigTwo({ playerCount: 4 });
    let steps = 0;
    while (s.gameStatus !== 'GAME_OVER' && steps < 400) {
      const pid = s.currentPlayer;
      let move;
      if (pid === s.players[0].id) {
        move = syntheticHuman(s, pid);
        if (evalMode) {
          const botGuess = chooseStyledBigTwoMove(s, pid, model);
          total += 1;
          if (sameMove(botGuess, move)) agree += 1;
        } else {
          recordHumanBigTwoDecision(s, pid, move.action === 'pass' ? null : move.cards, model);
        }
      } else {
        move = chooseBigTwoBotMove(s, pid);
      }
      let res = move.action === 'pass' ? passTurnBigTwo(s, pid) : playComboBigTwo(s, pid, move.cards);
      if (!res.success) {
        const hand = s.hands[pid];
        res = playComboBigTwo(s, pid, [hand[0]]);
        if (!res.success) res = passTurnBigTwo(s, pid);
      }
      if (!res.success) break;
      s = res.gameState;
      steps += 1;
    }
  }
  return total ? agree / total : 0;
}

const model = createEmptyStyleModel();
const before = runGames(15, model, true);
runGames(40, model, false);
const after = runGames(15, model, true);
const summary = summarizeStyleModel(model);

console.log(`Agreement with synthetic human style: before=${(before * 100).toFixed(1)}%  after=${(after * 100).toFixed(1)}%`);
console.log(`Recorded decisions: ${summary.totalDecisions}, level: ${summary.level}, fav lead: ${summary.favoriteLead}`);
assert.ok(summary.totalDecisions > 50, 'Should record many decisions');
assert.ok(after > before + 0.1, 'Learned bot should imitate the human style noticeably better than baseline');
console.log('✓ BIG TWO STYLE LEARNER TEST PASSED!');
