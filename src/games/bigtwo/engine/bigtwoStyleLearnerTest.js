/* Verification & Benchmark for Big Two Style-Guided Tactical AI
 * Run with: node src/games/bigtwo/engine/bigtwoStyleLearnerTest.js
 */
import assert from 'node:assert/strict';
import { initBigTwo, playComboBigTwo, passTurnBigTwo } from './bigtwoEngine.js';
import { chooseBigTwoBotMove } from '../../../engine/botAI.js';
import {
  createEmptyStyleModel,
  recordHumanBigTwoDecision,
  finalizeRoundStyleLearning,
  chooseStyledBigTwoMove,
  buildDecisionContext,
  evaluateHandStructure,
  summarizeStyleModel,
} from './bigtwoStyleLearner.js';

// 1. Verify Hand Decomposition Lookahead
const sampleBadHand = [
  { rank: 3, suit: 'diamonds' },
  { rank: 3, suit: 'spades' },
  { rank: 6, suit: 'hearts' },
  { rank: 6, suit: 'spades' },
  { rank: 7, suit: 'spades' },
  { rank: 2, suit: 'clubs' },
  { rank: 2, suit: 'spades' },
];
const struct = evaluateHandStructure(sampleBadHand);
assert.equal(struct.pairCount, 3, 'Should detect 3 pairs (3-3, 6-6, 2-2)');
assert.equal(struct.deadwoodCount, 1, 'Should detect 1 deadwood (7♠)');
assert.equal(struct.turnsToEmpty, 4, 'Should need 4 turns to empty');

// 2. Train model on sample human gameplay + outcome-weighted round finalization
function syntheticHuman(gameState, pid) {
  const ctx = buildDecisionContext(gameState, pid);
  const plays = ctx.candidates.filter((c) => !c.isPass && !c.suicidal);
  if (plays.length === 0) return ctx.isFreeTurn ? chooseBigTwoBotMove(gameState, pid) : { action: 'pass' };
  // Style: likes pairs & 5-card combos, cautious with 2s early
  const nonTwos = plays.filter((c) => !c.cards.some((x) => x.rank === 2));
  const pool = nonTwos.length ? nonTwos : plays;
  const pick = pool[0];
  return { action: 'play', cards: pick.cards };
}

const model = createEmptyStyleModel();
for (let g = 0; g < 20; g++) {
  let s = initBigTwo({ playerCount: 4 });
  let steps = 0;
  const humanId = s.players[0].id;
  while (s.gameStatus !== 'GAME_OVER' && steps < 400) {
    const pid = s.currentPlayer;
    const move = pid === humanId ? syntheticHuman(s, pid) : chooseBigTwoBotMove(s, pid);
    if (pid === humanId) {
      recordHumanBigTwoDecision(s, pid, move.action === 'pass' ? null : move.cards, model);
    }
    let res = move.action === 'pass' ? passTurnBigTwo(s, pid) : playComboBigTwo(s, pid, move.cards);
    if (!res.success) {
      res = playComboBigTwo(s, pid, [s.hands[pid][0]]);
      if (!res.success) res = passTurnBigTwo(s, pid);
    }
    if (!res.success) break;
    s = res.gameState;
    steps += 1;
  }
  if (s.gameStatus === 'GAME_OVER') {
    finalizeRoundStyleLearning(s, humanId, model);
  }
}

const summary = summarizeStyleModel(model);
assert.ok(summary.totalDecisions > 40, 'Should record human decisions');
assert.ok(summary.roundsRecorded > 0, 'Should record completed rounds');
assert.ok(summary.insights.length > 0, 'Should generate gameplay insights');

// 3. Benchmark: Smart Styled Bot (Seat 0) vs 3 Standard Bots over 60 games
let smartWins = 0;
let smartTop2 = 0;
let smartCardsLeftTotal = 0;
let stdCardsLeftTotal = 0;
const GAMES = 60;

for (let g = 0; g < GAMES; g++) {
  let s = initBigTwo({ playerCount: 4 });
  let steps = 0;
  const smartId = s.players[0].id;
  while (s.gameStatus !== 'GAME_OVER' && steps < 400) {
    const pid = s.currentPlayer;
    const move =
      pid === smartId ? chooseStyledBigTwoMove(s, pid, model) : chooseBigTwoBotMove(s, pid);
    let res = move.action === 'pass' ? passTurnBigTwo(s, pid) : playComboBigTwo(s, pid, move.cards);
    if (!res.success) {
      res = playComboBigTwo(s, pid, [s.hands[pid][0]]);
      if (!res.success) res = passTurnBigTwo(s, pid);
    }
    if (!res.success) break;
    s = res.gameState;
    steps += 1;
  }
  if (s.gameStatus === 'GAME_OVER' && Array.isArray(s.rankings)) {
    const r0 = s.rankings.find((r) => r.id === smartId);
    if (r0) {
      if (r0.rank === 1) smartWins += 1;
      if (r0.rank <= 2) smartTop2 += 1;
      smartCardsLeftTotal += r0.remainingCards || 0;
    }
    const stdEntries = s.rankings.filter((r) => r.id !== smartId);
    stdCardsLeftTotal +=
      stdEntries.reduce((sum, r) => sum + (r.remainingCards || 0), 0) / Math.max(1, stdEntries.length);
  }
}

const smartAvgCards = smartCardsLeftTotal / GAMES;
const stdAvgCards = stdCardsLeftTotal / GAMES;
const winRate = (smartWins / GAMES) * 100;
const top2Rate = (smartTop2 / GAMES) * 100;

console.log(
  `Benchmark (${GAMES} games): SmartBot win=${winRate.toFixed(1)}% (baseline 25%), top2=${top2Rate.toFixed(1)}% (baseline 50%), avgCardsLeft=${smartAvgCards.toFixed(2)} vs StdBot=${stdAvgCards.toFixed(2)}`
);
assert.ok(winRate > 25, `SmartBot win rate (${winRate.toFixed(1)}%) should beat 25% baseline`);
assert.ok(smartAvgCards < stdAvgCards, `SmartBot avg cards left (${smartAvgCards.toFixed(2)}) should be lower than StdBot (${stdAvgCards.toFixed(2)})`);
console.log('✓ BIG TWO STYLE-GUIDED TACTICAL AI BENCHMARK PASSED!');
