/**
 * BIG TWO STYLE-GUIDED TACTICAL AI ("Bot Meniru + Dioptimalkan")
 *
 * Merekam keputusan pemain manusia pada mode Lawan Bot, menganalisis kebiasaan & hasil
 * akhirnya (Outcome-Weighted Learning), lalu menggabungkan preferensi gaya pemain dengan
 * kecerdasan taktis (Hand Decomposition Lookahead, Card Counting / Boss Card, dan Endgame Urgency)
 * agar bot bermain jauh lebih pintar meski memegang kartu jelek sekalipun.
 */

import {
  generateCombos,
  isSuicidalRule1Move,
  isTwo,
  chooseBigTwoBotMove,
} from '../../../engine/botAI.js';
import {
  evaluateCombo,
  canBeatCombo,
  sortBigTwoCards,
  getCardRank,
  getCardSuitValue,
} from './handEvaluator.js';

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
const LEARNING_RATE = 0.16;
const L2 = 0.0025;
const RECENT_WINDOW = 40;

// Buffer keputusan dalam 1 ronde agar bisa dibobot berdasarkan hasil akhir (Juara 1..N)
let roundBufferMatchId = null;
let roundDecisionBuffer = [];

function initialWeights() {
  const w = new Array(FEATURE_COUNT).fill(0);
  w[BASELINE_IDX] = 1.5;
  return w;
}

export function createEmptyStyleModel() {
  return {
    version: 2,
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
      breaksGroupCount: 0,
      baselineAgreement: 0,
      roundsRecorded: 0,
      winsRecorded: 0,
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
      Array.isArray(arr) && arr.length === FEATURE_COUNT
        ? arr.map((x) => Number(x) || 0)
        : initialWeights();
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
        leadSizeCounts: {
          ...base.stats.leadSizeCounts,
          ...(parsed?.stats?.leadSizeCounts || {}),
        },
        recentPredictions: Array.isArray(parsed?.stats?.recentPredictions)
          ? parsed.stats.recentPredictions
          : [],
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
  roundBufferMatchId = null;
  roundDecisionBuffer = [];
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
// Candidate generation, Hand Decomposition & Card Counting
// ---------------------------------------------------------------------------
const cardKey = (c) => c?.id || `${c.rank}_${c.suit}`;
const comboKey = (cards = []) => cards.map((c) => `${c.rank}_${c.suit}`).sort().join('|');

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
 * Mengurai sisa kartu di tangan menjadi kombinasi optimal (5-kartu, Triple, Pair, Single)
 * untuk memperkirakan berapa giliran minimum untuk habis & berapa banyak kartu mati (deadwood).
 */
export function evaluateHandStructure(cards = []) {
  if (!cards || cards.length === 0) {
    return {
      turnsToEmpty: 0,
      fiveCardCount: 0,
      tripleCount: 0,
      pairCount: 0,
      singleCount: 0,
      deadwoodCount: 0,
      highControlCount: 0,
    };
  }

  let pool = sortBigTwoCards(cards);
  let fiveCardCount = 0;

  // Ambil kombinasi 5 kartu terbaik yang tidak saling tumpang tindih (maks 2 kali untuk <=13 kartu)
  for (let pass = 0; pass < 2 && pool.length >= 5; pass++) {
    const fives = generateCombos(pool, 5);
    if (fives.length === 0) break;
    fives.sort((a, b) => comboStrength(b) - comboStrength(a));
    const bestFive = fives[0];
    const used = new Set(bestFive.cards.map(cardKey));
    pool = pool.filter((c) => !used.has(cardKey(c)));
    fiveCardCount += 1;
  }

  const byRank = {};
  pool.forEach((c) => {
    const r = getCardRank(c);
    (byRank[r] = byRank[r] || []).push(c);
  });

  let tripleCount = 0;
  let pairCount = 0;
  let singleCount = 0;
  let deadwoodCount = 0;
  let highControlCount = 0;

  Object.entries(byRank).forEach(([rankStr, grp]) => {
    const r = Number(rankStr);
    if (r >= 14) highControlCount += grp.length;
    if (grp.length >= 3) {
      tripleCount += 1;
      const rem = grp.length - 3;
      if (rem === 2) pairCount += 1;
      else if (rem === 1) {
        singleCount += 1;
        if (r < 14) deadwoodCount += 1;
      }
    } else if (grp.length === 2) {
      pairCount += 1;
    } else if (grp.length === 1) {
      singleCount += 1;
      if (r < 14) deadwoodCount += 1;
    }
  });

  return {
    turnsToEmpty: fiveCardCount + tripleCount + pairCount + singleCount,
    fiveCardCount,
    tripleCount,
    pairCount,
    singleCount,
    deadwoodCount,
    highControlCount,
  };
}

/**
 * Card Counting: cek apakah kombinasi Single/Pair adalah kartu tertinggi yang tersisa di permainan
 * (tidak ada kartu lawan yang belum keluar yang bisa mengalahkannya).
 */
function isBossMove(gameState, playerId, cards = []) {
  if (!gameState?.hands || !cards.length) return false;
  const otherCards = [];
  Object.entries(gameState.hands).forEach(([pid, h]) => {
    if (pid !== playerId && Array.isArray(h)) otherCards.push(...h);
  });
  if (otherCards.length === 0) return true;

  if (cards.length === 1) {
    const c = cards[0];
    const r = getCardRank(c);
    const s = getCardSuitValue(c);
    return !otherCards.some(
      (o) => getCardRank(o) > r || (getCardRank(o) === r && getCardSuitValue(o) > s)
    );
  }

  if (cards.length === 2) {
    const r = getCardRank(cards[0]);
    const maxS = Math.max(...cards.map(getCardSuitValue));
    const oppByRank = {};
    otherCards.forEach((o) => {
      const or = getCardRank(o);
      (oppByRank[or] = oppByRank[or] || []).push(getCardSuitValue(o));
    });
    for (const [orStr, suits] of Object.entries(oppByRank)) {
      const or = Number(orStr);
      if (suits.length < 2) continue;
      if (or > r) return false;
      if (or === r && Math.max(...suits) > maxS) return false;
    }
    return true;
  }

  return false;
}

/**
 * Returns the decision context and all legal candidates for `playerId`.
 */
export function buildDecisionContext(gameState, playerId) {
  const hand = sortBigTwoCards(gameState?.hands?.[playerId] || []);
  const tableCombo = gameState?.currentTrick?.combo || null;
  const isFreeTurn = !tableCombo || !gameState?.currentTrick?.cards?.length;

  let anchor = null;
  if (
    isFreeTurn &&
    gameState?.isFirstPlayOfGame &&
    gameState?.config?.starterCardMandatory &&
    gameState?.lowestCard
  ) {
    anchor =
      hand.find(
        (c) =>
          getCardRank(c) === getCardRank(gameState.lowestCard) &&
          c.suit === gameState.lowestCard.suit
      ) || null;
  }

  const candidates = [];
  if (isFreeTurn) {
    for (const size of [1, 2, 3, 5]) {
      generateCombos(hand, size, anchor).forEach((combo) =>
        candidates.push({ isPass: false, cards: combo.cards, combo })
      );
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

function countBrokenCards(hand, playedCards) {
  const groups = rankGroups(hand);
  const playedPerRank = {};
  playedCards.forEach((c) => {
    const r = getCardRank(c);
    playedPerRank[r] = (playedPerRank[r] || 0) + 1;
  });
  let broken = 0;
  Object.entries(playedPerRank).forEach(([r, n]) => {
    if ((groups[r] || 0) > n && (groups[r] || 0) >= 2) broken += n;
  });
  return broken;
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
  f[8] = countBrokenCards(ctx.hand, cand.cards) / size;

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
// Recording & Outcome-Weighted Learning
// ---------------------------------------------------------------------------
function applyGradientStep(w, feats, chosenIdx, lr) {
  const scores = feats.map((f) => dot(w, f));
  const probs = softmax(scores);
  const expected = new Array(FEATURE_COUNT).fill(0);
  feats.forEach((f, i) => f.forEach((v, j) => (expected[j] += probs[i] * v)));
  const chosenF = feats[chosenIdx];
  for (let j = 0; j < FEATURE_COUNT; j++) {
    w[j] += lr * (chosenF[j] - expected[j]) - L2 * Math.abs(lr) * w[j];
  }
}

/**
 * Merekam keputusan manusia dan menyimpannya ke buffer ronde untuk pembobotan hasil akhir.
 */
export function recordHumanBigTwoDecision(gameState, playerId, playedCards = null, modelIn = null) {
  const hand = gameState?.hands?.[playerId] || [];
  if (!gameState || hand.length === 0) return null;

  if (gameState.matchId && roundBufferMatchId !== gameState.matchId) {
    roundBufferMatchId = gameState.matchId;
    roundDecisionBuffer = [];
  }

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
  if (candidates.length < 2) return null;

  const model = modelIn || loadStyleModel();
  const w = model.weights[ctx.mode];
  const feats = candidates.map((c) => featurize(ctx, c));

  let predictedIdx = 0;
  const scores = feats.map((f) => dot(w, f));
  scores.forEach((s, i) => {
    if (s > scores[predictedIdx]) predictedIdx = i;
  });

  const stats = model.stats;
  stats.recentPredictions = [
    ...(stats.recentPredictions || []),
    predictedIdx === chosenIdx ? 1 : 0,
  ].slice(-RECENT_WINDOW);

  // Update ringan langsung, sisanya diperkuat sesuai hasil ronde di finalizeRoundStyleLearning
  applyGradientStep(w, feats, chosenIdx, LEARNING_RATE * 0.45);
  roundDecisionBuffer.push({ mode: ctx.mode, feats, chosenIdx });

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
    if (countBrokenCards(ctx.hand, playedCards) > 0) {
      stats.breaksGroupCount = (stats.breaksGroupCount || 0) + 1;
    }
    const rel = candidates[chosenIdx].relStrength ?? 0.5;
    if (rel >= 0.66) stats.strongPlays += 1;
    else if (rel <= 0.33) stats.weakPlays += 1;
  }
  if (ctx.baselineKey && ctx.baselineKey === chosenKey) stats.baselineAgreement += 1;

  model.updatedAt = new Date().toISOString();
  saveStyleModel(model);
  return model;
}

/**
 * Dipanggil saat ronde Big Two selesai (GAME_OVER) untuk memperkuat pola dari ronde yang menang
 * dan mengurangi pengaruh pola dari ronde yang kalah/tersangkut.
 */
export function finalizeRoundStyleLearning(gameState, playerId, modelIn = null) {
  if (!gameState || gameState.gameStatus !== 'GAME_OVER') return null;
  const rankings = gameState.rankings || [];
  const entry = rankings.find((r) => r.id === playerId);
  if (!entry) return null;

  const model = modelIn || loadStyleModel();
  const totalPlayers = rankings.length || 4;
  const rank = entry.rank || totalPlayers;

  // Outcome multiplier: Juara 1 diperkuat, Peringkat bawah tidak diperkuat
  let mult = 0;
  if (rank === 1) mult = 0.85;
  else if (rank === 2) mult = 0.35;
  else if (rank >= totalPlayers) mult = -0.15;

  if (mult !== 0 && roundDecisionBuffer.length > 0) {
    for (const item of roundDecisionBuffer) {
      const w = model.weights[item.mode];
      applyGradientStep(w, item.feats, item.chosenIdx, LEARNING_RATE * mult);
    }
  }

  model.stats.roundsRecorded = (model.stats.roundsRecorded || 0) + 1;
  if (rank === 1) model.stats.winsRecorded = (model.stats.winsRecorded || 0) + 1;
  model.updatedAt = new Date().toISOString();
  saveStyleModel(model);

  roundDecisionBuffer = [];
  roundBufferMatchId = null;
  return model;
}

// ---------------------------------------------------------------------------
// Style-Guided Tactical AI Decision
// ---------------------------------------------------------------------------
function scoreTacticalMove(ctx, cand, baseStruct, gameState, playerId) {
  if (cand.suicidal) return -10000;

  const handLen = ctx.hand.length;
  const minOpp = ctx.minOpp;

  if (cand.isPass) {
    let passScore = 0;
    if (minOpp === 1) passScore -= 90;
    else if (minOpp === 2) passScore -= 60;
    else if (minOpp === 3) passScore -= 38;
    else if (minOpp === 4) passScore -= 20;
    else if (handLen >= 8 && baseStruct.turnsToEmpty >= 5) passScore -= 6;
    else passScore += 2;
    return passScore;
  }

  const playedSet = new Set(cand.cards.map(cardKey));
  const remaining = ctx.hand.filter((c) => !playedSet.has(cardKey(c)));
  if (remaining.length === 0) return 2000; // Langsung menang!

  const remStruct = evaluateHandStructure(remaining);
  const turnsSaved = baseStruct.turnsToEmpty - remStruct.turnsToEmpty;
  const deadwoodSaved = baseStruct.deadwoodCount - remStruct.deadwoodCount;
  const broken = countBrokenCards(ctx.hand, cand.cards);
  const twosCount = cand.cards.filter(isTwo).length;
  const avgRankNorm =
    cand.cards.reduce((s, c) => s + (getCardRank(c) - 3) / 12, 0) / cand.cards.length;
  const boss = isBossMove(gameState, playerId, cand.cards);

  let score = 0;
  // 1. Evaluasi struktur sisa tangan (inti pencegahan kartu tersangkut!)
  score += turnsSaved * 18;
  score += deadwoodSaved * 7;

  // Bonus besar jika setelah langkah ini hanya butuh 1 giliran lagi untuk habis!
  if (remStruct.turnsToEmpty === 1) score += 65;
  else if (remStruct.turnsToEmpty === 2) score += 22;

  // Penalti memecah Pair/Triple kecuali mendesak, tinggal 1 giliran, atau jadi langkah Boss
  if (broken > 0 && minOpp > 3 && !boss && remStruct.turnsToEmpty > 1) {
    score -= broken * 14;
  }

  if (ctx.isFreeTurn) {
    // 2. Giliran Bebas (Lead): prioritaskan buang kombinasi besar (5-kartu/Triple/Pair) agar cepat habis
    const sizeBonus = { 1: 0, 2: 12, 3: 18, 5: 26 };
    score += sizeBonus[cand.cards.length] || 0;

    // Jika sisa hanya 1 giliran lagi dan langkah ini adalah Boss Move, ambil kontrol & menang!
    if (remStruct.turnsToEmpty === 1 && boss) {
      score += 55;
    } else {
      // Utamakan keluarkan kartu/kombinasi lemah dulu agar kartu kontrol tetap terjaga
      score -= (cand.relStrength || 0) * 14;
      score += (1 - avgRankNorm) * 8;
    }

    // Jangan buang kartu 2 di giliran bebas jika kartu masih > 2 (kecuali 5-kartu!)
    if (twosCount > 0 && cand.cards.length <= 3 && remaining.length >= 2 && remStruct.turnsToEmpty > 1) {
      score -= 28;
    }

    // Jika sisa kartu tinggal 2-3 dan punya kartu 2 + bukan-2, buang kartu 2 dulu agar tidak bunuh diri
    if (twosCount > 0 && remaining.length <= 2 && remaining.every((c) => !isTwo(c))) {
      score += 30;
    }

    // Endgame Lead: jika ada lawan tinggal 1-2 kartu, JANGAN lempar single rendah yang gampang dimakan
    if (minOpp === 1 && cand.cards.length === 1) {
      if (boss || getCardRank(cand.cards[0]) >= 14) score += 24;
      else if (getCardRank(cand.cards[0]) < 12) score -= 38;
    } else if (minOpp <= 2 && cand.cards.length === 2 && (cand.relStrength || 0) < 0.3) {
      score -= 14;
    }
  } else {
    // 3. Merespons meja lawan (Respond)
    score -= (cand.relStrength || 0) * 14;

    // Jika pegang Boss Card dan sisa giliran sedikit atau lawan kritis, rebut kontrol untuk menang!
    if (boss) {
      if (remStruct.turnsToEmpty <= 2 || minOpp <= 4) score += 28;
      else if (baseStruct.turnsToEmpty >= 5 && remStruct.deadwoodCount >= 2) score += 10;
    }

    // Hemat kartu 2 di awal permainan jika lawan masih aman dan belum dekat menang
    if (twosCount > 0 && handLen > 7 && minOpp > 5 && !boss && remStruct.turnsToEmpty > 2) {
      score -= 16;
    } else if (twosCount > 0 && (minOpp <= 4 || remStruct.turnsToEmpty <= 2)) {
      score += 14;
    }
  }

  return score;
}

/**
 * Memilih langkah Big Two menggunakan Style-Guided Tactical AI:
 * menggabungkan gaya bermain hasil rekaman Anda dengan optimasi struktur sisa tangan,
 * card counting, dan strategi akhir ronde.
 */
export function chooseStyledBigTwoMove(gameState, botId, modelIn = null) {
  const hand = gameState?.hands?.[botId] || [];
  if (hand.length === 0) return { action: 'pass' };

  const isFreeTurn = !gameState?.currentTrick?.combo || !gameState?.currentTrick?.cards?.length;
  if (!isFreeTurn && gameState.passedPlayers?.includes(botId)) return { action: 'pass' };

  const ctx = buildDecisionContext(gameState, botId);
  let pool = ctx.candidates.filter((c) => c.isPass || !c.suicidal);
  if (pool.length === 0 || (isFreeTurn && pool.every((c) => c.isPass))) {
    return chooseBigTwoBotMove(gameState, botId);
  }

  const model = modelIn || loadStyleModel();
  const w = model.weights[ctx.mode];
  const baseStruct = evaluateHandStructure(ctx.hand);
  const totalDecisions = model.stats?.totalDecisions || 0;

  // Bobot gaya mengecil saat kondisi kritis agar bot tetap tajam di akhir ronde
  const isCritical = ctx.minOpp <= 3 || ctx.hand.length <= 4;
  const styleScale = isCritical ? 0.2 : totalDecisions < 15 ? 0.15 : 0.65;

  let best = null;
  let bestScore = -Infinity;
  for (const cand of pool) {
    const tacticalScore = scoreTacticalMove(ctx, cand, baseStruct, gameState, botId);
    const rawStyle = dot(w, featurize(ctx, cand));
    const clampedStyle = Math.max(-8, Math.min(8, rawStyle));
    const total = tacticalScore + styleScale * clampedStyle;
    if (total > bestScore) {
      bestScore = total;
      best = cand;
    }
  }

  if (!best) return chooseBigTwoBotMove(gameState, botId);
  if (best.isPass) return isFreeTurn ? chooseBigTwoBotMove(gameState, botId) : { action: 'pass' };
  return { action: 'play', cards: best.cards };
}

// ---------------------------------------------------------------------------
// Profile summary & Gameplay Insights for the UI panel
// ---------------------------------------------------------------------------
export function summarizeStyleModel(model = loadStyleModel()) {
  const s = model.stats || {};
  const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0);
  const recent = s.recentPredictions || [];
  const similarity = recent.length
    ? Math.round((recent.reduce((a, b) => a + b, 0) / recent.length) * 100)
    : 0;
  const totalLeads = Object.values(s.leadSizeCounts || {}).reduce((a, b) => a + b, 0);
  const favLead = Object.entries(s.leadSizeCounts || {}).sort((a, b) => b[1] - a[1])[0];
  const sizeLabel = { 1: 'Single', 2: 'Pair', 3: 'Triple', 5: 'Kombinasi 5 Kartu' };
  const decided = (s.strongPlays || 0) + (s.weakPlays || 0);

  const passRate = pct(s.passWhenCouldBeat || 0, s.respondOpportunities || 0);
  const aggression = decided > 0 ? pct(s.strongPlays || 0, decided) : 0;
  const twosEarlyRate = pct(
    s.twosPlayedEarly || 0,
    Math.max(1, (s.leadCount || 0) + (s.respondCount || 0))
  );
  const breakRate = pct(
    s.breaksGroupCount || 0,
    Math.max(1, (s.leadCount || 0) + (s.respondCount || 0))
  );

  let level = 'Belum Belajar';
  if (s.totalDecisions >= 150) level = 'Sangat Terlatih';
  else if (s.totalDecisions >= 60) level = 'Cukup Terlatih';
  else if (s.totalDecisions >= 20) level = 'Mulai Belajar';
  else if (s.totalDecisions > 0) level = 'Baru Merekam';

  // Analisis otomatis kebiasaan + cara bot mengoptimalkannya
  const insights = [];
  if (s.totalDecisions >= 10) {
    if (passRate >= 45) {
      insights.push(
        'Anda sering menahan/Pass saat bisa melawan — bot meniru kesabaran Anda, namun otomatis memblokir jika lawan sisa ≤ 4 kartu.'
      );
    } else if (passRate <= 20) {
      insights.push(
        'Gaya Anda agresif menekan meja — bot ikut agresif mengambil kendali sambil menjaga struktur kombinasi agar tidak pecah.'
      );
    }
    if (twosEarlyRate >= 15) {
      insights.push(
        'Anda cukup berani memakai kartu 2 di awal — bot mengoptimalkannya hanya saat kartu 2 tersebut jadi Boss Card atau dibutuhkan membuang sampah.'
      );
    } else {
      insights.push(
        'Anda hemat menyimpan kartu 2 — bot ikut menyimpannya untuk kontrol akhir ronde kecuali situasi mendesak.'
      );
    }
    if (breakRate >= 25) {
      insights.push(
        'Terekam cukup sering memecah Pair/Triple — bot memperbaiki ini dengan menjaga keutuhan kombinasi agar tidak tersangkut banyak kartu.'
      );
    }
  }

  return {
    totalDecisions: s.totalDecisions || 0,
    roundsRecorded: s.roundsRecorded || 0,
    winsRecorded: s.winsRecorded || 0,
    leadCount: s.leadCount || 0,
    respondCount: s.respondCount || 0,
    similarity,
    similaritySample: recent.length,
    level,
    passRate,
    aggression,
    twosEarlyRate,
    favoriteLead:
      favLead && favLead[1] > 0
        ? `${sizeLabel[favLead[0]] || favLead[0]} (${pct(favLead[1], totalLeads)}%)`
        : '-',
    leadSizeCounts: s.leadSizeCounts || {},
    baselineAgreement: pct(s.baselineAgreement || 0, s.totalDecisions || 0),
    insights,
    updatedAt: model.updatedAt,
  };
}
