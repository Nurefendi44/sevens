import assert from 'node:assert/strict';
import {
  initJengkes,
  createShuffledJengkesDeck,
  getJengkesCardTier,
  validateJengkesMeld,
  drawFromDeckJengkes,
  drawFromDiscardJengkes,
  undoDiscardDrawJengkes,
  meldCardsJengkes,
  discardCardJengkes,
  finishRoundJengkes,
} from './jengkesEngine.js';
import { chooseJengkesBotMove } from './jengkesBotAI.js';

const c = (rank, suit, deckIndex = 1) => ({
  id: `D${deckIndex}_${rank}_${suit}`,
  deckIndex,
  suit,
  rank,
  label: String(rank),
  symbol: suit === 'spades' ? '♠' : suit === 'hearts' ? '♥' : suit === 'diamonds' ? '♦' : '♣',
  isJoker: false,
});

const joker = (deckIndex = 1) => ({
  id: `D${deckIndex}_JOKER`,
  deckIndex,
  suit: 'joker',
  rank: 'JOKER',
  label: 'JOKER',
  symbol: '🃏',
  isJoker: true,
});

// 1. Deck size: 52 for 2-4 players, 104 for 5-7 players
assert.equal(createShuffledJengkesDeck(4).length, 52, '4 players should have 52 cards');
assert.equal(createShuffledJengkesDeck(5).length, 104, '5 players should have 104 cards');
assert.equal(createShuffledJengkesDeck(7).length, 104, '7 players should have 104 cards');

// 2. Init game for 7 players + random Joker indicator
const g7 = initJengkes({ playerCount: 7 });
assert.equal(g7.players.length, 7);
assert.equal(g7.deckCount, 2);
assert.ok(g7.jokerIndicatorCard, 'jokerIndicatorCard must be set');
assert.equal(g7.hands.player_1.length, 7);
assert.equal(g7.discardPile.length, 1);
assert.equal(g7.deck.length, 104 - 7 * 7 - 1);

const allCardsIn7 = [
  ...g7.players.flatMap((p) => g7.hands[p.id]),
  ...g7.discardPile.map((e) => e.card),
  ...g7.deck,
];
const jokerCardsIn7 = allCardsIn7.filter((card) => card.isJoker);
assert.equal(jokerCardsIn7.length, 8, 'Double deck must have 8 cards matching jokerIndicatorCard rank');
assert.ok(
  jokerCardsIn7.every(
    (card) => card.rank === g7.jokerIndicatorCard.rank
  )
);

// 3. Meld Validation
assert.equal(validateJengkesMeld([c(4, 'spades'), c(5, 'spades'), c(6, 'spades')]).isValid, true);
assert.equal(validateJengkesMeld([c(9, 'spades'), c(10, 'spades'), c('J', 'spades')]).isValid, false, 'Cross-tier 9-10-J must fail');
assert.equal(validateJengkesMeld([c('Q', 'hearts'), c('K', 'hearts'), c('A', 'hearts')]).isValid, false, 'Cross-tier Q-K-A must fail');
assert.equal(validateJengkesMeld([c('J', 'diamonds'), joker(1), c('K', 'diamonds')]).isValid, true, 'J-Joker-K must succeed');
assert.equal(validateJengkesMeld([c('J', 'diamonds'), c('Q', 'diamonds'), c('K', 'diamonds'), joker(1)]).isValid, false, 'Court > 3 cards must fail');
assert.equal(validateJengkesMeld([c('A', 'spades'), c('A', 'hearts'), joker(1)], 1).isValid, true);
assert.equal(validateJengkesMeld([c('A', 'spades', 1), c('A', 'spades', 2), c('A', 'hearts', 1)], 1).isValid, false, 'Single deck duplicate Ace suit must fail');
assert.equal(validateJengkesMeld([c('A', 'spades', 1), c('A', 'spades', 2), c('A', 'hearts', 1)], 2).isValid, true, 'Double deck duplicate Ace suit must succeed');
assert.equal(validateJengkesMeld([joker(1), joker(2), c(5, 'clubs')]).isValid, true);
assert.equal(validateJengkesMeld([joker(1), joker(2), joker(3)]).isValid, false, 'All jokers must fail');

// 3b. Joker indicator recognition across all suits of same rank
const kingDiamondsIndicator = { id: 'D1_K_diamonds', rank: 13, label: 'K', suit: 'diamonds' };
assert.equal(getJengkesCardTier(c('K', 'clubs'), kingDiamondsIndicator), 'JOKER');
assert.equal(getJengkesCardTier(c('K', 'hearts'), kingDiamondsIndicator), 'JOKER');
assert.equal(
  validateJengkesMeld(
    [c(3, 'diamonds'), c('K', 'clubs'), c('K', 'hearts'), c('K', 'diamonds'), c(7, 'diamonds')],
    1,
    kingDiamondsIndicator
  ).isValid,
  true,
  'All K suits must act as JOKER in 3♦-4-5-6-7♦ meld when K♦ is indicator'
);
assert.equal(
  validateJengkesMeld([c('A', 'hearts'), c('Q', 'hearts'), c('J', 'hearts')], 1, kingDiamondsIndicator).isValid,
  false,
  'Non-indicator A♥ must NOT mix with COURT Q♥ J♥'
);

// 4. Discard draw + 2k expansion rule + Pentung
let g4 = initJengkes({ playerCount: 4 });
g4.jokerIndicatorCard = { id: 'D1_Q_spades', rank: 12, label: 'Q', suit: 'spades' };
g4.hands.player_1 = [c(7, 'hearts'), c(8, 'hearts'), c(2, 'spades')];
g4.hands.player_2 = [c(3, 'clubs'), c(4, 'clubs'), c(5, 'clubs')];
g4.discardPile = [
  { card: c(4, 'hearts'), discardedByPlayerId: 'player_3', turnNumber: 1 },
  { card: c(5, 'hearts'), discardedByPlayerId: 'player_2', turnNumber: 2 },
  { card: c(6, 'hearts'), discardedByPlayerId: 'player_4', turnNumber: 3 },
];
// Attempt taking 4 (> N-1=3) must fail
assert.equal(drawFromDiscardJengkes(g4, 'player_1', 4).success, false);
// Taking 2 connected cards (5♥, 6♥) requires length >= 4
let drawRes = drawFromDiscardJengkes(g4, 'player_1', 2);
assert.equal(drawRes.success, true);
g4 = drawRes.gameState;
// Melding only 3 cards (5♥ 6♥ 7♥) leaves 8♥ unmelded and only len 3 < 4
let meldShort = meldCardsJengkes(g4, 'player_1', [c(5, 'hearts'), c(6, 'hearts'), c(7, 'hearts')]);
assert.equal(meldShort.success, true);
// Trying to discard 2♠ should fail due to expansion rule (len 3 < 4)
assert.equal(discardCardJengkes(meldShort.gameState, 'player_1', c(2, 'spades')).success, false);

// Now meld 4 cards (5♥ 6♥ 7♥ 8♥) and discard final 2♠ -> Closes AND triggers Pentung against player_4 (50 pts)!
const meld4 = meldCardsJengkes(g4, 'player_1', [c(5, 'hearts'), c(6, 'hearts'), c(7, 'hearts'), c(8, 'hearts')]);
assert.equal(meld4.success, true);
const closeRes = discardCardJengkes(meld4.gameState, 'player_1', c(2, 'spades'));
assert.equal(closeRes.success, true);
assert.equal(closeRes.gameState.gameStatus, 'GAME_OVER');
assert.ok(closeRes.gameState.roundSummary.pentung, 'Pentung must trigger');
assert.equal(closeRes.gameState.roundSummary.pentung.amount, 50);

// 5. Partial discard take (non-connected cards: only 1 needs melding, other can be kept/discarded)
let gPartial = initJengkes({ playerCount: 4 });
gPartial.jokerIndicatorCard = { id: 'D1_Q_spades', rank: 12, label: 'Q', suit: 'spades' };
gPartial.melds.player_1 = [];
gPartial.hands.player_1 = [c(6, 'hearts'), c(7, 'hearts'), c(2, 'spades'), c('A', 'clubs')];
gPartial.discardPile = [
  { card: c(10, 'hearts'), discardedByPlayerId: 'player_3', turnNumber: 1 },
  { card: c(5, 'hearts'), discardedByPlayerId: 'player_2', turnNumber: 2 },
];
// Make sure none of these test cards were marked as Joker by random indicator
gPartial.hands.player_1.forEach((x) => { x.isJoker = false; });
gPartial.discardPile.forEach((e) => { e.card.isJoker = false; });
const pDraw = drawFromDiscardJengkes(gPartial, 'player_1', 2);
assert.equal(pDraw.success, true);
// 10♥ and 5♥ are gap > 2, so requiredMinimumMelds must be empty!
assert.equal(pDraw.gameState.pendingDiscardRule.requiredMinimumMelds.length, 0);
const pMeld = meldCardsJengkes(pDraw.gameState, 'player_1', [c(5, 'hearts'), c(6, 'hearts'), c(7, 'hearts')]);
assert.equal(pMeld.success, true);
// Ace cannot be discarded before opening? Wait: player_1 JUST opened a meld above! So let's test Ace block BEFORE opening:
let gAceTest = initJengkes({ playerCount: 4 });
gAceTest.jokerIndicatorCard = { id: 'D1_Q_spades', rank: 12, label: 'Q', suit: 'spades' };
gAceTest.melds.player_1 = [];
gAceTest.hands.player_1 = [c('A', 'spades'), c(4, 'clubs')];
gAceTest.hands.player_1.forEach((x) => { x.isJoker = false; });
gAceTest.turnPhase = 'MELD_AND_DISCARD';
assert.equal(discardCardJengkes(gAceTest, 'player_1', c('A', 'spades')).success, false, 'Ace cannot be discarded before opening 1 meld');
// Anti soft-lock: only Aces in hand -> allowed
gAceTest.hands.player_1 = [c('A', 'spades')];
gAceTest.hands.player_1[0].isJoker = false;
assert.equal(discardCardJengkes(gAceTest, 'player_1', c('A', 'spades')).success, true, 'Only Aces in hand must allow discarding Ace');
// Leftover 10♥ from pMeld CAN now be discarded on same turn
const pDiscLeftover = discardCardJengkes(pMeld.gameState, 'player_1', c(10, 'hearts'));
assert.equal(pDiscLeftover.success, true, 'Leftover non-connected discard card can be discarded after melding >= 1 card');

// 6. Normal draw from deck + discard
let g2 = initJengkes({ playerCount: 2 });
const dRes = drawFromDeckJengkes(g2, 'player_1');
assert.equal(dRes.success, true);
assert.equal(dRes.gameState.hands.player_1.length, 8);
const cardOut = dRes.gameState.hands.player_1.find((x) => x.rank !== 'A' && x.label !== 'A') || dRes.gameState.hands.player_1[0];
const discRes = discardCardJengkes(dRes.gameState, 'player_1', cardOut);
assert.equal(discRes.success, true);
assert.equal(discRes.gameState.currentPlayer, 'player_2');
assert.equal(discRes.gameState.turnPhase, 'DRAW');

// 6b. Empty Draw Pile must NOT recycle discard pile; ends round cleanly
let gEmpty = initJengkes({ playerCount: 4 });
gEmpty.deck = [];
gEmpty.discardPile = [
  { card: c(3, 'spades'), discardedByPlayerId: 'player_2', turnNumber: 1 },
  { card: c(9, 'hearts'), discardedByPlayerId: 'player_3', turnNumber: 2 },
];
const emptyRes = drawFromDeckJengkes(gEmpty, 'player_1');
assert.equal(emptyRes.success, true);
assert.equal(emptyRes.gameState.gameStatus, 'GAME_OVER', 'Empty deck must end round immediately without recycling');
assert.equal(emptyRes.gameState.deck.length, 0);

// 7. Pre-validation blocks unmeldable discard take, and undoDiscardDrawJengkes restores pre-draw state
let gSoftLock = initJengkes({ playerCount: 4 });
gSoftLock.jokerIndicatorCard = { id: 'D1_Q_spades', rank: 12, label: 'Q', suit: 'spades' };
gSoftLock.hands.player_1 = [c(2, 'hearts'), c(8, 'spades'), c(9, 'diamonds')];
gSoftLock.hands.player_1.forEach((x) => { x.isJoker = false; });
gSoftLock.discardPile = [
  { card: c(4, 'clubs'), discardedByPlayerId: 'player_2', turnNumber: 1 },
];
gSoftLock.discardPile[0].card.isJoker = false;
const impossibleDraw = drawFromDiscardJengkes(gSoftLock, 'player_1', 1);
assert.equal(impossibleDraw.success, false, 'Unmeldable discard draw must be rejected upfront');

// Valid discard draw -> partial meld -> Undo restores hand, melds, discardPile & DRAW phase
let gUndo = initJengkes({ playerCount: 4 });
gUndo.jokerIndicatorCard = { id: 'D1_Q_spades', rank: 12, label: 'Q', suit: 'spades' };
gUndo.hands.player_1 = [c(7, 'hearts'), c(8, 'hearts'), c(9, 'hearts'), c(2, 'spades')];
gUndo.hands.player_1.forEach((x) => { x.isJoker = false; });
gUndo.discardPile = [
  { card: c(5, 'hearts'), discardedByPlayerId: 'player_2', turnNumber: 1 },
  { card: c(6, 'hearts'), discardedByPlayerId: 'player_3', turnNumber: 2 },
];
gUndo.discardPile.forEach((e) => { e.card.isJoker = false; });
const validDraw = drawFromDiscardJengkes(gUndo, 'player_1', 2);
assert.equal(validDraw.success, true);
const wrongMeld3 = meldCardsJengkes(validDraw.gameState, 'player_1', [c(5, 'hearts'), c(6, 'hearts'), c(7, 'hearts')]);
assert.equal(wrongMeld3.success, true);
const undoRes = undoDiscardDrawJengkes(wrongMeld3.gameState, 'player_1');
assert.equal(undoRes.success, true);
assert.equal(undoRes.gameState.turnPhase, 'DRAW');
assert.equal(undoRes.gameState.hands.player_1.length, 4);
assert.equal(undoRes.gameState.melds.player_1.length, 0);
assert.equal(undoRes.gameState.discardPile.length, 2);

// 8. Auto-detect valid melds remaining in hand at round end (Jadi di Tangan -> +Rangkaian, not -Sisa)
let gEndMelds = initJengkes({ playerCount: 2 });
gEndMelds.jokerIndicatorCard = { id: 'D1_Q_spades', rank: 12, label: 'Q', suit: 'spades' };
gEndMelds.melds.player_1 = [];
gEndMelds.hands.player_1 = [c(4, 'hearts'), c(5, 'hearts'), c(6, 'hearts'), c(2, 'clubs')];
gEndMelds.hands.player_1.forEach((x) => { x.isJoker = false; });
gEndMelds.melds.player_2 = [];
gEndMelds.hands.player_2 = [c('A', 'spades')];
gEndMelds.hands.player_2[0].isJoker = false;
const endRes = finishRoundJengkes(gEndMelds, 'player_2');
assert.equal(endRes.success, true);
const p1Rank = endRes.gameState.rankings.find((r) => r.id === 'player_1');
assert.equal(p1Rank.autoHandMelds.length, 1, '4♥ 5♥ 6♥ in hand must be auto-extracted as a meld');
assert.equal(p1Rank.meldScore, 15, '4♥ 5♥ 6♥ = 15 pts');
assert.equal(p1Rank.handPenalty, 5, 'Only 2♣ = 5 pts penalty');
assert.equal(p1Rank.score, 10, '15 - 5 = 10 pts');

// 9. Selective discard take: take [10♠, 8♥, 7♥], meld ONLY 8♠ 9♠ 10♠ (Scenario A: valid 3 cards, 8♥/7♥ unused & discardable!)
let gScenarioA = initJengkes({ playerCount: 4 });
gScenarioA.jokerIndicatorCard = { id: 'D1_Q_spades', rank: 12, label: 'Q', suit: 'spades' };
gScenarioA.melds.player_1 = [];
gScenarioA.hands.player_1 = [c(8, 'spades'), c(9, 'spades'), c(2, 'clubs')];
gScenarioA.hands.player_1.forEach((x) => { x.isJoker = false; });
gScenarioA.discardPile = [
  { card: c(10, 'spades'), discardedByPlayerId: 'player_2', turnNumber: 1 },
  { card: c(8, 'hearts'), discardedByPlayerId: 'player_3', turnNumber: 2 },
  { card: c(7, 'hearts'), discardedByPlayerId: 'player_4', turnNumber: 3 },
];
gScenarioA.discardPile.forEach((e) => { e.card.isJoker = false; });
const drawA = drawFromDiscardJengkes(gScenarioA, 'player_1', 3);
assert.equal(drawA.success, true, 'Scenario A draw must be allowed even without 6♥/9♥');
const meldA = meldCardsJengkes(drawA.gameState, 'player_1', [c(8, 'spades'), c(9, 'spades'), c(10, 'spades')]);
assert.equal(meldA.success, true);
const discA = discardCardJengkes(meldA.gameState, 'player_1', c(8, 'hearts'));
assert.equal(discA.success, true, 'Scenario A: unused 8♥ from connected group can be discarded when only 10♠ was melded');

// Scenario B1: draw rejected if only 3-card ♥ (6♥ 7♥ 8♥) is possible and no 10♠ meld
let gScenarioB1 = initJengkes({ playerCount: 4 });
gScenarioB1.jokerIndicatorCard = { id: 'D1_Q_spades', rank: 12, label: 'Q', suit: 'spades' };
gScenarioB1.melds.player_1 = [];
gScenarioB1.hands.player_1 = [c(6, 'hearts'), c(2, 'clubs')];
gScenarioB1.hands.player_1.forEach((x) => { x.isJoker = false; });
gScenarioB1.discardPile = [
  { card: c(10, 'spades'), discardedByPlayerId: 'player_2', turnNumber: 1 },
  { card: c(8, 'hearts'), discardedByPlayerId: 'player_3', turnNumber: 2 },
  { card: c(7, 'hearts'), discardedByPlayerId: 'player_4', turnNumber: 3 },
];
gScenarioB1.discardPile.forEach((e) => { e.card.isJoker = false; });
const drawB1 = drawFromDiscardJengkes(gScenarioB1, 'player_1', 3);
assert.equal(drawB1.success, false, 'Scenario B1 draw must be rejected if neither 10♠ nor 4-card ♥ group can be formed');

// Scenario B2: with [5♥, 6♥, 2♣], melding only 5♥ 6♥ 7♥ triggers [7♥, 8♥] 4-card requirement so discarding 2♣ fails!
let gScenarioB2 = initJengkes({ playerCount: 4 });
gScenarioB2.jokerIndicatorCard = { id: 'D1_Q_spades', rank: 12, label: 'Q', suit: 'spades' };
gScenarioB2.melds.player_1 = [];
gScenarioB2.hands.player_1 = [c(5, 'hearts'), c(6, 'hearts'), c(2, 'clubs')];
gScenarioB2.hands.player_1.forEach((x) => { x.isJoker = false; });
gScenarioB2.discardPile = [
  { card: c(10, 'spades'), discardedByPlayerId: 'player_2', turnNumber: 1 },
  { card: c(8, 'hearts'), discardedByPlayerId: 'player_3', turnNumber: 2 },
  { card: c(7, 'hearts'), discardedByPlayerId: 'player_4', turnNumber: 3 },
];
gScenarioB2.discardPile.forEach((e) => { e.card.isJoker = false; });
const drawB2 = drawFromDiscardJengkes(gScenarioB2, 'player_1', 3);
assert.equal(drawB2.success, true);
const shortMeldB2 = meldCardsJengkes(drawB2.gameState, 'player_1', [c(5, 'hearts'), c(6, 'hearts'), c(7, 'hearts')]);
assert.equal(shortMeldB2.success, true);
assert.equal(discardCardJengkes(shortMeldB2.gameState, 'player_1', c(2, 'clubs')).success, false, 'Using 7♥ from [7♥, 8♥] must require 8♥ and 4-card meld');

// 10. Scenario C: take [4♦, 7♠, 9♠], meld 2♦ 3♦ 4♦ AND 7♠ 8♠ 9♠ (3 cards) -> MUST be valid without 4-card spade expansion!
let gScenarioC = initJengkes({ playerCount: 4 });
gScenarioC.jokerIndicatorCard = { id: 'D1_Q_spades', rank: 12, label: 'Q', suit: 'spades' };
gScenarioC.melds.player_1 = [];
gScenarioC.hands.player_1 = [c(2, 'diamonds'), c(3, 'diamonds'), c(8, 'spades'), c(5, 'clubs')];
gScenarioC.hands.player_1.forEach((x) => { x.isJoker = false; });
gScenarioC.discardPile = [
  { card: c(4, 'diamonds'), discardedByPlayerId: 'player_2', turnNumber: 1 },
  { card: c(7, 'spades'), discardedByPlayerId: 'player_3', turnNumber: 2 },
  { card: c(9, 'spades'), discardedByPlayerId: 'player_4', turnNumber: 3 },
];
gScenarioC.discardPile.forEach((e) => { e.card.isJoker = false; });
const drawC = drawFromDiscardJengkes(gScenarioC, 'player_1', 3);
assert.equal(drawC.success, true);
const meldC1 = meldCardsJengkes(drawC.gameState, 'player_1', [c(2, 'diamonds'), c(3, 'diamonds'), c(4, 'diamonds')]);
assert.equal(meldC1.success, true);
const meldC2 = meldCardsJengkes(meldC1.gameState, 'player_1', [c(7, 'spades'), c(8, 'spades'), c(9, 'spades')]);
assert.equal(meldC2.success, true);
const discC = discardCardJengkes(meldC2.gameState, 'player_1', c(5, 'clubs'));
assert.equal(discC.success, true, 'Scenario C: 7♠ 8♠ 9♠ (3 cards) must be allowed when 4♦ from discard is already melded');

// 11. Flexible Joker scoring: NUMBER meld (+5), COURT meld (+10), ACE meld (+15), unmelded in hand (-25)
let gJokerScore = initJengkes({ playerCount: 2 });
const jokerInd = { id: 'D1_Q_spades', rank: 12, label: 'Q', suit: 'spades' }; // All Qs are Joker
gJokerScore.jokerIndicatorCard = jokerInd;
const qHeartsJoker = c('Q', 'hearts');
const qClubsJoker = c('Q', 'clubs');
const literalJoker = joker(1);
const qSpadesJoker = c('Q', 'spades');
gJokerScore.melds.player_1 = [
  { id: 'm_num', tier: 'NUMBER', cards: [c(4, 'hearts'), c(5, 'hearts'), qHeartsJoker] },   // 5+5+5 = 15
  { id: 'm_crt', tier: 'COURT', cards: [c('J', 'clubs'), qClubsJoker, c('K', 'clubs')] },   // 10+10+10 = 30
  { id: 'm_ace', tier: 'ACE', cards: [c('A', 'spades'), c('A', 'hearts'), literalJoker] },  // 15+15+15 = 45
];
gJokerScore.hands.player_1 = [qSpadesJoker]; // unmelded Joker -> -25
gJokerScore.melds.player_2 = [];
gJokerScore.hands.player_2 = [c(2, 'clubs')];
const jokerEnd = finishRoundJengkes(gJokerScore, 'player_2');
const jP1 = jokerEnd.gameState.rankings.find((r) => r.id === 'player_1');
assert.equal(jP1.meldScore, 90, 'Joker meld points must adapt to tier: 15 (num) + 30 (court) + 45 (ace) = 90');
assert.equal(jP1.handPenalty, 25, 'Unmelded Joker in hand must remain -25 penalty');
assert.equal(jP1.score, 65, '90 - 25 = 65');

// 12. Joker tier restrictions:
// - Joker Angka (5): ONLY NUMBER
const ind5 = { id: 'D1_5_spades', rank: 5, label: '5', suit: 'spades' };
assert.equal(validateJengkesMeld([c(2, 'hearts'), c(3, 'hearts'), c(5, 'clubs')], 1, ind5).isValid, true);
assert.equal(validateJengkesMeld([c('J', 'hearts'), c('Q', 'hearts'), c(5, 'clubs')], 1, ind5).isValid, false, 'Joker Angka cannot join COURT meld');
assert.equal(validateJengkesMeld([c('A', 'hearts'), c('A', 'spades'), c(5, 'clubs')], 1, ind5).isValid, false, 'Joker Angka cannot join ACE meld');

// - Joker Court (Q): NUMBER and COURT only
const indQ = { id: 'D1_Q_spades', rank: 12, label: 'Q', suit: 'spades' };
assert.equal(validateJengkesMeld([c(2, 'hearts'), c(3, 'hearts'), c('Q', 'clubs')], 1, indQ).isValid, true);
assert.equal(validateJengkesMeld([c('J', 'hearts'), c('K', 'hearts'), c('Q', 'clubs')], 1, indQ).isValid, true);
assert.equal(validateJengkesMeld([c('A', 'hearts'), c('A', 'spades'), c('Q', 'clubs')], 1, indQ).isValid, false, 'Joker Court cannot join ACE meld');

// - Joker As (A): NUMBER and ACE only (not COURT)
const indA = { id: 'D1_A_spades', rank: 14, label: 'A', suit: 'spades' };
assert.equal(validateJengkesMeld([c(2, 'hearts'), c(3, 'hearts'), c('A', 'clubs')], 1, indA).isValid, true);
assert.equal(validateJengkesMeld([c('J', 'hearts'), c('Q', 'hearts'), c('A', 'clubs')], 1, indA).isValid, false, 'Joker As cannot join COURT meld');

console.log('✓ ALL REMI JENGKES ENGINE TESTS PASSED!');

// 6. Simulate full 7-player bot match to completion
let sim = initJengkes({ playerCount: 7 });
let steps = 0;
while (sim.gameStatus === 'PLAYING' && steps < 600) {
  const pid = sim.currentPlayer;
  const move = chooseJengkesBotMove(sim, pid);
  assert.ok(move, `Bot ${pid} must return a move at step ${steps}`);
  let res;
  if (move.action === 'drawDeck') res = drawFromDeckJengkes(sim, pid);
  else if (move.action === 'drawDiscard') res = drawFromDiscardJengkes(sim, pid, move.takeCount || 1);
  else if (move.action === 'meld') res = meldCardsJengkes(sim, pid, move.cards);
  else if (move.action === 'discard') res = discardCardJengkes(sim, pid, move.card);
  assert.equal(res.success, true, `Step ${steps} (${move.action}) failed: ${res?.error}`);
  sim = res.gameState;
  steps += 1;
}
assert.equal(sim.gameStatus, 'GAME_OVER', `7-player bot simulation should finish within 600 steps (stuck at ${steps})`);
assert.equal(sim.rankings.length, 7);
console.log(`✓ 7-player bot match finished cleanly in ${steps} steps! Winner: ${sim.rankings[0].name} (${sim.rankings[0].score} pts)`);
