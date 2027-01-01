/**
 * BIG TWO STYLE LEARNER ("Bot Meniru Saya")
 *
 * Merekam setiap keputusan pemain manusia (main kombinasi / pass) pada mode Lawan Bot,
 * lalu mempelajari preferensinya memakai model linear "conditional logit" (imitation learning
 * ringan yang berjalan sepenuhnya di browser). Bot kemudian menilai semua langkah sah dengan
 * bobot yang sama sehingga cara berpikirnya mendekati gaya bermain pemain.
 *
 * - Data disimpan di localStorage (perangkat ini saja).
 * - Aturan permainan tetap ditegakkan oleh engine; learner hanya memilih di antara langkah sah
 *   dan tetap menghindari langkah "bunuh diri" (aturan kartu 2 terakhir).
 */

import {
  generateCombos,
  isSuicidalRule1Move,
  isTwo,
  chooseBigTwoBotMove,
} from '../../../engine/botAI.js';
import { evaluateCombo, canBeatCombo, sortBigTwoCards, getCardRank, getCardSuitValue } from './handEvaluator.js';

export const BIGTWO_STYLE_STORAGE_KEY = 'bigtwo_style_model_v1';
export const BIGTWO_MIMIC_TOGGLE_KEY = 'bigtwo_bot_mimic_enabled';

export const STYLE_FEATURES = [
  'isPass',
  'size1',
  'size2',
  'size3',
  'size5',
  'relStrength',
  'twosUsed',
  'highAvg',
  'breaksGroup',
  'cardsLeftFrac',
  'finishes',
  'dangerXStrength',
  'dangerXPass',
  'earlyXTwo',
  'lateXStrength',
  'baselineMatch',
];

const FEATURE_COUNT = STYLE_FEATURES.length;
const BASELINE_IDX = STYLE_FEATURES.indexOf('baselineMatch');
const LEARNING_RATE = 0.18;
const L2 = 0.002;
const RECENT_WINDOW = 40;

function initialWeights() {
  const w = new Array(FEATURE_COUNT).fill(0);
  // Sebelum belajar, bot berperilaku seperti bot standar
  w[BASELINE_IDX] = 2.5;
  return w;
}

export function createEmptyStyleModel() {
  return {
    version: 1,
    weights: { lead: initialWeights(), respond: initialWeights() },
    stats: {
      totalDecisions: 0,
      leadCount: 0,
      respondCount: 0,
      respondOpportunities: 0,
      passWhenCouldBeat: 0,
      leadSizeCounts: { 1: 0, 2: 0, 3: 0, 5: 0 },
      twosPlayed: 0,
      twosPlayedEarly: 0,
      strongPlays: 0,
      weakPlays: 0,
      baselineAgreement: 0,
      recentPredictions: [],
    },
    updatedAt: null,
  };
}

// ---------------------------------------------------------------------------
// Storage helpers
// ---------------------------------------------------------------------------
function hasStorage() {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function loadStyleModel() {
  if (!hasStorage()) return createEmptyStyleModel();
  try {
    const raw = window.localStorage.getItem(BIGTWO_STYLE_STORAGE_KEY);
    if (!raw) return createEmptyStyleModel();
    const parsed = JSON.parse(raw);
    const base = createEmptyStyleModel();
    const fixWeights = (arr) =>
      Array.isArray(arr) && arr.length === FEATURE_COUNT ? arr.map((x) => Number(x) || 0) : initialWeights();
    return {
      ...base,
      ...parsed,
      weights: {
        lead: fixWeights(parsed?.weights?.lead),
        respond: fixWeights(parsed?.weights?.respond),
      },
      stats: {
        ...base.stats,
        ...(parsed?.stats || {}),
        leadSizeCounts: { ...base.stats.leadSizeCounts, ...(parsed?.stats?.leadSizeCounts || {}) },
        recentPredictions: Array.isArray(parsed?.stats?.recentPredictions) ? parsed.stats.recentPredictions : [],
      },
    };
  } catch {
    return createEmptyStyleModel();
  }
}

export function saveStyleModel(model) {
  if (!hasStorage()) return;
  try {
    window.localStorage.setItem(BIGTWO_STYLE_STORAGE_KEY, JSON.stringify(model));
  } catch {
    // ignore quota errors
  }
}

export function resetStyleModel() {
  const fresh = createEmptyStyleModel();
  saveStyleModel(fresh);
  return fresh;
}

export function isBigTwoMimicEnabled() {
  if (!hasStorage()) return false;
  return window.localStorage.getItem(BIGTWO_MIMIC_TOGGLE_KEY) === '1';
}

export function setBigTwoMimicEnabled(enabled) {
  if (!hasStorage()) return;
  window.localStorage.setItem(BIGTWO_MIMIC_TOGGLE_KEY, enabled ? '1' : '0');
}

// ---------------------------------------------------------------------------
// Candidate generation & features
// ---------------------------------------------------------------------------
const cardKey = (c) => `${c.rank}_${c.suit}`;
const comboKey = (cards = []) => cards.map(cardKey).sort().join('|');

function comboStrength(combo) {
  const cards = combo.cards || [];
  let hi = cards[0];
  for (const c of cards) {
    const d = getCardRank(c) - getCardRank(hi) || getCardSuitValue(c) - getCardSuitValue(hi);
    if (d > 0) hi = c;
  }
  const primary = combo.primaryRank || getCardRank(combo.highestCard || hi);
  const suit = getCardSuitValue(combo.highestCard || hi);
  return (combo.tier || 0) * 1000 + primary * 10 + suit;
}

/**
 * Returns the decision context and all legal candidates for `playerId`.
 * Each candidate: { isPass, cards, combo, strength, suicidal }
 */
export function buildDecisionContext(gameState, playerId) {
  const hand = sortBigTwoCards(gameState?.hands?.[playerId] || []);
  const tableCombo = gameState?.currentTrick?.combo || null;
  const isFreeTurn = !tableCombo || !gameState?.currentTrick?.cards?.length;

  let anchor = null;
  if (isFreeTurn && gameState?.isFirstPlayOfGame && gameState?.config?.starterCardMandatory && gameState?.lowestCard) {
    anchor =
      hand.find(
        (c) => getCardRank(c) === getCardRank(gameState.lowestCard) && c.suit === gameState.lowestCard.suit
      ) || null;
  }

  const candidates = [];
  if (isFreeTurn) {
    for (const size of [1, 2, 3, 5]) {
      generateCombos(hand, size, anchor).forEach((combo) => candidates.push({ isPass: false, cards: combo.cards, combo }));
    }
  } else {
    const size = gameState.currentTrick.cards.length;
    generateCombos(hand, size)
      .filter((c) => canBeatCombo(c, tableCombo).canBeat)
      .forEach((combo) => candidates.push({ isPass: false, cards: combo.cards, combo }));
    candidates.push({ isPass: true, cards: [], combo: null });
  }

  const playable = candidates.filter((c) => !c.isPass);
  playable.forEach((c) => {
    c.strength = comboStrength(c.combo);
    c.suicidal = isSuicidalRule1Move(hand, c.cards);
  });

  // Percentile strength per size group
  const bySize = {};
  playable.forEach((c) => {
    (bySize[c.cards.length] = bySize[c.cards.length] || []).push(c);
  });
  Object.values(bySize).forEach((group) => {
    const sorted = [...group].sort((a, b) => a.strength - b.strength);
    sorted.forEach((c, i) => {
      c.relStrength = sorted.length > 1 ? i / (sorted.length - 1) : 0;
    });
  });

  const opponents = (gameState?.players || []).filter((p) => p.id !== playerId);
  const oppCounts = opponents
    .map((p) => (gameState?.hands?.[p.id] || []).length)
    .filter((n) => n > 0);
  const minOpp = oppCounts.length ? Math.min(...oppCounts) : 13;

  let baselineKey = null;
  try {
    const base = chooseBigTwoBotMove(gameState, playerId, { deterministic: true });
    baselineKey = !base || base.action === 'pass' ? 'PASS' : comboKey(base.cards || []);
  } catch {
    baselineKey = null;
  }

  return {
    hand,
    isFreeTurn,
    mode: isFreeTurn ? 'lead' : 'respond',
    candidates,
    minOpp,
    baselineKey,
    canBeat: playable.length > 0,
  };
}

function rankGroups(hand) {
  const map = {};
  hand.forEach((c) => {
    const r = getCardRank(c);
    map[r] = (map[r] || 0) + 1;
  });
  return map;
}

export function featurize(ctx, cand) {
  const f = new Array(FEATURE_COUNT).fill(0);
  const handLen = ctx.hand.length || 1;
  const danger = ctx.minOpp <= 3 ? 1 : 0;
  const key = cand.isPass ? 'PASS' : comboKey(cand.cards);
  f[BASELINE_IDX] = ctx.baselineKey && ctx.baselineKey === key ? 1 : 0;

  if (cand.isPass) {
    f[0] = 1;
    f[9] = handLen / 13;
    f[12] = danger;
    return f;
  }

  const size = cand.cards.length;
  f[1] = size === 1 ? 1 : 0;
  f[2] = size === 2 ? 1 : 0;
  f[3] = size === 3 ? 1 : 0;
  f[4] = size === 5 ? 1 : 0;
  const rel = Number(cand.relStrength || 0);
  f[5] = rel;
  const twos = cand.cards.filter(isTwo).length;
  f[6] = Math.min(1, twos / 2);
  f[7] = cand.cards.reduce((s, c) => s + (getCardRank(c) - 3) / 12, 0) / size;

  const groups = rankGroups(ctx.hand);
  const playedPerRank = {};
  cand.cards.forEach((c) => {
    const r = getCardRank(c);
    playedPerRank[r] = (playedPerRank[r] || 0) + 1;
  });
  let broken = 0;
  Object.entries(playedPerRank).forEach(([r, n]) => {
    if ((groups[r] || 0) > n && (groups[r] || 0) >= 2) broken += n;
  });
  f[8] = broken / size;

  const left = handLen - size;
  f[9] = left / 13;
  f[10] = left === 0 ? 1 : 0;
  f[11] = rel * danger;
  f[13] = f[6] * (handLen > 8 ? 1 : 0);
  f[14] = rel * (handLen <= 4 ? 1 : 0);
  return f;
}

const dot = (w, f) => w.reduce((s, wi, i) => s + wi * f[i], 0);

function softmax(scores) {
  const max = Math.max(...scores);
  const exps = scores.map((s) => Math.exp(s - max));
  const sum = exps.reduce((a, b) => a + b, 0) || 1;
  return exps.map((e) => e / sum);
}

// ---------------------------------------------------------------------------
// Recording (training) the human decision
// ---------------------------------------------------------------------------
/**
 * Records a human Big Two decision and performs one online learning step.
 * @param {object} gameState  State BEFORE the move was applied
 * @param {string} playerId   Human player id
 * @param {Array|null} playedCards  Cards played, or null/[] for PASS
 * @returns {object|null} Updated model
 */
export function recordHumanBigTwoDecision(gameState, playerId, playedCards = null, modelIn = null) {
  const hand = gameState?.hands?.[playerId] || [];
  if (!gameState || hand.length === 0) return null;

  const ctx = buildDecisionContext(gameState, playerId);
  const isPass = !playedCards || playedCards.length === 0;
  const chosenKey = isPass ? 'PASS' : comboKey(playedCards);

  const candidates = [...ctx.candidates];
  let chosenIdx = candidates.findIndex((c) => (c.isPass ? 'PASS' : comboKey(c.cards)) === chosenKey);
  if (chosenIdx < 0) {
    if (isPass) {
      candidates.push({ isPass: true, cards: [] });
    } else {
      const combo = evaluateCombo(sortBigTwoCards(playedCards));
      if (!combo.isValid) return null;
      candidates.push({
        isPass: false,
        cards: combo.cards,
        combo,
        strength: comboStrength(combo),
        relStrength: 0.5,
        suicidal: isSuicidalRule1Move(ctx.hand, combo.cards),
      });
    }
    chosenIdx = candidates.length - 1;
  }
  if (candidates.length < 2) return null; // No real choice to learn from

  const model = modelIn || loadStyleModel();
  const w = model.weights[ctx.mode];
  const feats = candidates.map((c) => featurize(ctx, c));
  const scores = feats.map((f) => dot(w, f));
  const probs = softmax(scores);

  // Track prediction accuracy (was the model already able to guess the human's move?)
  let predictedIdx = 0;
  scores.forEach((s, i) => {
    if (s > scores[predictedIdx]) predictedIdx = i;
  });
  const stats = model.stats;
  stats.recentPredictions = [...(stats.recentPredictions || []), predictedIdx === chosenIdx ? 1 : 0].slice(-RECENT_WINDOW);

  // Gradient step: w += lr * (f_chosen - E_p[f]) - l2 * w
  const expected = new Array(FEATURE_COUNT).fill(0);
  feats.forEach((f, i) => f.forEach((v, j) => (expected[j] += probs[i] * v)));
  const chosenF = feats[chosenIdx];
  for (let j = 0; j < FEATURE_COUNT; j++) {
    w[j] += LEARNING_RATE * (chosenF[j] - expected[j]) - L2 * w[j];
  }

  // Descriptive stats for the profile panel
  stats.totalDecisions += 1;
  if (ctx.mode === 'lead') {
    stats.leadCount += 1;
    if (!isPass) {
      const sz = playedCards.length;
      stats.leadSizeCounts[sz] = (stats.leadSizeCounts[sz] || 0) + 1;
    }
  } else {
    stats.respondCount += 1;
    if (ctx.canBeat) {
      stats.respondOpportunities += 1;
      if (isPass) stats.passWhenCouldBeat += 1;
    }
  }
  if (!isPass) {
    const twos = playedCards.filter(isTwo).length;
    stats.twosPlayed += twos;
    if (twos > 0 && hand.length > 8) stats.twosPlayedEarly += 1;
    const rel = candidates[chosenIdx].relStrength ?? 0.5;
    if (rel >= 0.66) stats.strongPlays += 1;
    else if (rel <= 0.33) stats.weakPlays += 1;
  }
  if (ctx.baselineKey && ctx.baselineKey === chosenKey) stats.baselineAgreement += 1;

  model.updatedAt = new Date().toISOString();
  saveStyleModel(model);
  return model;
}

// ---------------------------------------------------------------------------
// Bot decision using the learned style
// ---------------------------------------------------------------------------
/**
 * Chooses a Big Two move that imitates the recorded human style.
 * Returns { action: 'play', cards } or { action: 'pass' } (same shape as chooseBigTwoBotMove).
 */
export function chooseStyledBigTwoMove(gameState, botId, modelIn = null) {
  const hand = gameState?.hands?.[botId] || [];
  if (hand.length === 0) return { action: 'pass' };

  const isFreeTurn = !gameState?.currentTrick?.combo || !gameState?.currentTrick?.cards?.length;
  if (!isFreeTurn && gameState.passedPlayers?.includes(botId)) return { action: 'pass' };

  const ctx = buildDecisionContext(gameState, botId);
  // Safety: never choose suicidal moves (aturan kartu 2) when an alternative exists
  let pool = ctx.candidates.filter((c) => c.isPass || !c.suicidal);
  if (pool.length === 0 || (isFreeTurn && pool.every((c) => c.isPass))) {
    return chooseBigTwoBotMove(gameState, botId);
  }

  const model = modelIn || loadStyleModel();
  const w = model.weights[ctx.mode];
  let best = null;
  let bestScore = -Infinity;
  for (const cand of pool) {
    const s = dot(w, featurize(ctx, cand)) + Math.random() * 0.05; // tiny tie-break noise
    if (s > bestScore) {
      bestScore = s;
      best = cand;
    }
  }

  if (!best) return chooseBigTwoBotMove(gameState, botId);
  if (best.isPass) return isFreeTurn ? chooseBigTwoBotMove(gameState, botId) : { action: 'pass' };
  return { action: 'play', cards: best.cards };
}

// ---------------------------------------------------------------------------
// Profile summary for the UI panel
// ---------------------------------------------------------------------------
export function summarizeStyleModel(model = loadStyleModel()) {
  const s = model.stats || {};
  const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0);
  const recent = s.recentPredictions || [];
  const similarity = recent.length ? Math.round((recent.reduce((a, b) => a + b, 0) / recent.length) * 100) : 0;
  const totalLeads = Object.values(s.leadSizeCounts || {}).reduce((a, b) => a + b, 0);
  const favLead = Object.entries(s.leadSizeCounts || {}).sort((a, b) => b[1] - a[1])[0];
  const sizeLabel = { 1: 'Single', 2: 'Pair', 3: 'Triple', 5: 'Kombinasi 5 Kartu' };
  const decided = (s.strongPlays || 0) + (s.weakPlays || 0);

  let level = 'Belum Belajar';
  if (s.totalDecisions >= 150) level = 'Sangat Mirip';
  else if (s.totalDecisions >= 60) level = 'Cukup Mirip';
  else if (s.totalDecisions >= 20) level = 'Mulai Belajar';
  else if (s.totalDecisions > 0) level = 'Baru Merekam';

  return {
    totalDecisions: s.totalDecisions || 0,
    leadCount: s.leadCount || 0,
    respondCount: s.respondCount || 0,
    similarity,
    similaritySample: recent.length,
    level,
    passRate: pct(s.passWhenCouldBeat || 0, s.respondOpportunities || 0),
    aggression: decided > 0 ? pct(s.strongPlays || 0, decided) : 0,
    twosEarlyRate: pct(s.twosPlayedEarly || 0, Math.max(1, (s.leadCount || 0) + (s.respondCount || 0))),
    favoriteLead: favLead && favLead[1] > 0 ? `${sizeLabel[favLead[0]] || favLead[0]} (${pct(favLead[1], totalLeads)}%)` : '-',
    leadSizeCounts: s.leadSizeCounts || {},
    baselineAgreement: pct(s.baselineAgreement || 0, s.totalDecisions || 0),
    updatedAt: model.updatedAt,
  };
}
