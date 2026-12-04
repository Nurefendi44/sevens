/**
 * REMI JENGKES BOT AI
 * Smart tactical bot that:
 *  - Evaluates whether taking top discard card(s) forms an immediate valid meld
 *  - Satisfies pendingDiscardRule (mandatory meld + 2k expansion) without soft-locking
 *  - Melds valid NUMBER / COURT / ACE combinations (using Jokers if needed)
 *  - Avoids discarding high-Pentung cards (Ace / Joker / Court) when an opponent is close to closing
 */

import { TURN_PHASE_JENGKES, JENGKES_TIERS } from './constantsJengkes.js';
import {
  isJengkesJoker,
  getJengkesCardTier,
  getJengkesNumericRank,
  getJengkesCardPoints,
  validateJengkesMeld,
  buildPendingDiscardRule,
  checkPendingDiscardSatisfied,
} from './jengkesEngine.js';

/**
 * Finds all valid melds that can be formed from `hand`, optionally requiring `requiredCardIds`
 */
export function findBestMeldInHand(hand = [], deckCount = 1, requiredCardIds = [], jokerIndicatorCard = null) {
  if (!Array.isArray(hand) || hand.length < 3) return null;

  const reqSet = new Set(requiredCardIds);
  const jokers = hand.filter((c) => getJengkesCardTier(c, jokerIndicatorCard) === JENGKES_TIERS.JOKER);
  const nonJokers = hand.filter((c) => getJengkesCardTier(c, jokerIndicatorCard) !== JENGKES_TIERS.JOKER);

  const candidates = [];

  // 1. ACE melds
  const aces = nonJokers.filter((c) => getJengkesCardTier(c, jokerIndicatorCard) === JENGKES_TIERS.ACE);
  if (aces.length >= 2) {
    // Try natural Aces first (up to max allowed)
    const uniqueAces = [];
    const seenSuit = new Set();
    for (const a of aces) {
      if (deckCount === 1 && seenSuit.has(a.suit)) continue;
      seenSuit.add(a.suit);
      uniqueAces.push(a);
    }
    if (uniqueAces.length >= 3) {
      const v = validateJengkesMeld(uniqueAces, deckCount, jokerIndicatorCard);
      if (v.isValid) candidates.push(v.cards);
    }
    if (uniqueAces.length === 2 && jokers.length >= 1) {
      const v = validateJengkesMeld([...uniqueAces, jokers[0]], deckCount, jokerIndicatorCard);
      if (v.isValid) candidates.push(v.cards);
    }
  }

  // 2. NUMBER & COURT straight flushes grouped by (tier + suit)
  const bySuitTier = new Map();
  for (const c of nonJokers) {
    const tier = getJengkesCardTier(c, jokerIndicatorCard);
    if (tier !== JENGKES_TIERS.NUMBER && tier !== JENGKES_TIERS.COURT) continue;
    const key = `${tier}_${c.suit}`;
    if (!bySuitTier.has(key)) bySuitTier.set(key, []);
    bySuitTier.get(key).push(c);
  }

  for (const group of bySuitTier.values()) {
    // Deduplicate ranks within same suit+tier (double deck safety)
    const uniqueByRank = [];
    const seenRanks = new Set();
    const sorted = [...group].sort((a, b) => getJengkesNumericRank(a) - getJengkesNumericRank(b));
    for (const c of sorted) {
      const r = getJengkesNumericRank(c);
      if (!seenRanks.has(r)) {
        seenRanks.add(r);
        uniqueByRank.push(c);
      }
    }

    // Try all contiguous slices of length >= 2 (plus optional jokers)
    for (let i = 0; i < uniqueByRank.length; i++) {
      for (let j = i + 1; j <= uniqueByRank.length; j++) {
        const sub = uniqueByRank.slice(i, j);
        if (sub.length >= 3) {
          const v = validateJengkesMeld(sub, deckCount, jokerIndicatorCard);
          if (v.isValid) candidates.push(v.cards);
        }
        // Try filling gaps with 1 or 2 jokers
        for (let jk = 1; jk <= Math.min(2, jokers.length); jk++) {
          const withJoker = [...sub, ...jokers.slice(0, jk)];
          if (withJoker.length >= 3) {
            const v = validateJengkesMeld(withJoker, deckCount, jokerIndicatorCard);
            if (v.isValid) candidates.push(v.cards);
          }
        }
      }
    }
  }

  if (candidates.length === 0) return null;

  // Score candidates: prefer covering requiredCardIds, prefer without jokers unless needed, prefer longer melds
  candidates.sort((a, b) => {
    const reqA = a.filter((c) => reqSet.has(c.id)).length;
    const reqB = b.filter((c) => reqSet.has(c.id)).length;
    if (reqB !== reqA) return reqB - reqA;

    const jokA = a.filter((c) => isJengkesJoker(c, jokerIndicatorCard)).length;
    const jokB = b.filter((c) => isJengkesJoker(c, jokerIndicatorCard)).length;
    if (jokA !== jokB) return jokA - jokB;

    return b.length - a.length;
  });

  if (reqSet.size > 0) {
    const best = candidates.find((cand) => cand.some((c) => reqSet.has(c.id)));
    return best || null;
  }

  return candidates[0];
}

/**
 * Checks if taking `takeCount` from discard allows immediately satisfying pendingDiscardRule
 */
function canImmediatelyMeldDiscard(hand, discardPile, takeCount, deckCount, jokerIndicatorCard = null) {
  if (!discardPile || discardPile.length < takeCount) return false;
  const takenEntries = discardPile.slice(discardPile.length - takeCount);
  const takenCards = takenEntries.map((e) => e.card);
  const combinedHand = [...hand, ...takenCards];
  const pendingRule = buildPendingDiscardRule(takenEntries, deckCount, jokerIndicatorCard);

  // Simulate greedy melding for required cards
  let simHand = [...combinedHand];
  const simMelded = [];
  let remainingIds = [...pendingRule.takenCardIds];

  for (let step = 0; step < 4 && remainingIds.length > 0; step++) {
    const meld = findBestMeldInHand(simHand, deckCount, remainingIds, jokerIndicatorCard);
    if (!meld) break;
    const meldIds = new Set(meld.map((c) => c.id));
    simHand = simHand.filter((c) => !meldIds.has(c.id));
    simMelded.push({ cards: meld });
    remainingIds = remainingIds.filter((id) => !meldIds.has(id));
  }

  return checkPendingDiscardSatisfied(pendingRule, simMelded).satisfied;
}

/**
 * Chooses the best tactical move for a Remi Jengkes bot
 */
export function chooseJengkesBotMove(gameState, botId) {
  if (!gameState || !gameState.hands || !gameState.hands[botId]) return null;
  const hand = gameState.hands[botId];
  const deckCount = gameState.deckCount || 1;
  const discardPile = gameState.discardPile || [];
  const jokerIndicatorCard = gameState.jokerIndicatorCard || null;

  // Phase 1: DRAW
  if (gameState.turnPhase === TURN_PHASE_JENGKES.DRAW) {
    const maxTake = Math.min(3, discardPile.length, Math.max(1, (gameState.players?.length || 2) - 1));
    for (let t = 1; t <= maxTake; t++) {
      if (canImmediatelyMeldDiscard(hand, discardPile, t, deckCount, jokerIndicatorCard)) {
        return { action: 'drawDiscard', takeCount: t };
      }
    }
    return { action: 'drawDeck' };
  }

  // Phase 2: MELD_AND_DISCARD
  if (gameState.turnPhase === TURN_PHASE_JENGKES.MELD_AND_DISCARD) {
    const pendingRule = gameState.pendingDiscardRule;

    // If we have pending discard cards that must be melded first
    const pendingCheck = checkPendingDiscardSatisfied(pendingRule, gameState.meldedThisTurn || []);
    if (pendingRule && !pendingCheck.satisfied) {
      const meldedIds = new Set(
        (gameState.meldedThisTurn || []).flatMap((m) => (m.cards || []).map((c) => c.id))
      );
      const priorityIds =
        pendingCheck.unsatisfiedGroupCardIds?.length > 0
          ? pendingCheck.unsatisfiedGroupCardIds
          : (pendingRule.takenCardIds || []).filter((id) => !meldedIds.has(id));
      if (priorityIds.length > 0) {
        const meld = findBestMeldInHand(hand, deckCount, priorityIds, jokerIndicatorCard);
        if (meld) {
          return { action: 'meld', cards: meld };
        }
      }
    }

    // Try forming any natural meld in hand
    const naturalMeld = findBestMeldInHand(hand, deckCount, [], jokerIndicatorCard);
    if (naturalMeld) {
      return { action: 'meld', cards: naturalMeld };
    }

    // Discard 1 card:
    //  - Avoid bound discard cards if pending rule isn't satisfied
    //  - Never discard an Ace before opening at least 1 meld (unless hand only has Aces)
    const takenSet = new Set(pendingCheck.satisfied ? [] : (pendingRule?.takenCardIds || []));
    const discardable = hand.filter((c) => !takenSet.has(c.id));
    let pool = discardable.length > 0 ? discardable : hand;

    const hasOpenedMeld = (gameState.melds?.[botId] || []).length > 0;
    if (!hasOpenedMeld) {
      const nonAcePool = pool.filter((c) => getJengkesCardTier(c, jokerIndicatorCard) !== JENGKES_TIERS.ACE);
      if (nonAcePool.length > 0) {
        pool = nonAcePool;
      }
    }

    const minOpponentHand = Math.min(
      ...gameState.players
        .filter((p) => p.id !== botId)
        .map((p) => (gameState.hands[p.id] || []).length),
      99
    );

    const scored = pool.map((card) => {
      let penalty = getJengkesCardPoints(card, jokerIndicatorCard);
      if (isJengkesJoker(card, jokerIndicatorCard)) penalty += 100;
      if (minOpponentHand <= 3) penalty *= 2;

      // Keep cards that have same-suit neighbors in hand
      const tier = getJengkesCardTier(card, jokerIndicatorCard);
      const r = getJengkesNumericRank(card);
      const hasNeighbor = hand.some(
        (other) =>
          other.id !== card.id &&
          getJengkesCardTier(other, jokerIndicatorCard) === tier &&
          (tier === JENGKES_TIERS.ACE ||
            (other.suit === card.suit && Math.abs(getJengkesNumericRank(other) - r) <= 2))
      );
      if (hasNeighbor) penalty += 18;

      return { card, penalty };
    });

    scored.sort((a, b) => a.penalty - b.penalty);
    return { action: 'discard', card: scored[0].card };
  }

  return null;
}
