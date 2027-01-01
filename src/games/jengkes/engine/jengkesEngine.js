/**
 * REMI JENGKES GAME ENGINE
 * Supports 2 to 7 players:
 *  - 2-4 players: Single Deck (52 standard cards, 1 random card chosen as Joker)
 *  - 5-7 players: Double Deck (104 standard cards, matching rank+suit cards act as Joker)
 */

import { createDeck, shuffleDeck } from '../../../engine/deck.js';
import { shuffleForDeal } from '../../../engine/shuffleMode.js';
import {
  GAME_STATUS_JENGKES,
  TURN_PHASE_JENGKES,
  JENGKES_TIERS,
  JENGKES_BASE_POINTS,
  JENGKES_PENTUNG_MULTIPLIER,
  JENGKES_DEFAULT_CONFIG,
} from './constantsJengkes.js';

const SUIT_ORDER = {
  spades: 1,
  hearts: 2,
  diamonds: 3,
  clubs: 4,
  joker: 5,
};

/**
 * Normalizes card rank to numeric value for sorting/meld logic.
 * - '2'..'10' -> 2..10
 * - 'J' / 11 -> 11, 'Q' / 12 -> 12, 'K' / 13 -> 13
 * - 'A' / 1 / 14 -> 14
 * - 'JOKER' -> 99
 */
export function getJengkesNumericRank(card) {
  if (!card) return 0;
  if (card.isJoker || card.rank === 'JOKER' || card.suit === 'joker') return 99;
  const r = card.rank;
  if (r === 'A' || r === 1 || r === 14 || card.label === 'A') return 14;
  if (r === 'K' || r === 13 || card.label === 'K') return 13;
  if (r === 'Q' || r === 12 || card.label === 'Q') return 12;
  if (r === 'J' || r === 11 || card.label === 'J') return 11;
  const num = Number(r);
  return Number.isFinite(num) ? num : 0;
}

/**
 * Returns true if `card` is a Joker for the current round (either flagged `isJoker`,
 * literal 'JOKER', or matching `jokerIndicatorCard` rank across all suits).
 */
export function isJengkesJoker(card, jokerIndicatorCard = null) {
  if (!card) return false;
  if (card.isJoker || card.rank === 'JOKER' || card.suit === 'joker') {
    return true;
  }
  if (jokerIndicatorCard) {
    if (card.rank !== undefined && jokerIndicatorCard.rank !== undefined && card.rank === jokerIndicatorCard.rank) {
      return true;
    }
    if (card.label && jokerIndicatorCard.label && card.label === jokerIndicatorCard.label) {
      return true;
    }
  }
  return false;
}

/**
 * Returns card tier: 'NUMBER' | 'COURT' | 'ACE' | 'JOKER'
 */
export function getJengkesCardTier(card, jokerIndicatorCard = null) {
  if (!card) return null;
  if (isJengkesJoker(card, jokerIndicatorCard)) {
    return JENGKES_TIERS.JOKER;
  }
  const num = getJengkesNumericRank(card);
  if (num >= 2 && num <= 10) return JENGKES_TIERS.NUMBER;
  if (num >= 11 && num <= 13) return JENGKES_TIERS.COURT;
  if (num === 14 || num === 1) return JENGKES_TIERS.ACE;
  return null;
}

/**
 * Returns the natural tier of a card ignoring Joker status ('NUMBER' | 'COURT' | 'ACE' | null).
 */
export function getJengkesNaturalTier(card) {
  if (!card || card.isJoker || card.rank === 'JOKER' || card.suit === 'joker') return null;
  const num = getJengkesNumericRank(card);
  if (num >= 2 && num <= 10) return JENGKES_TIERS.NUMBER;
  if (num >= 11 && num <= 13) return JENGKES_TIERS.COURT;
  if (num === 14 || num === 1) return JENGKES_TIERS.ACE;
  return null;
}

/**
 * Checks whether a Joker card is allowed in a meld of `targetTier`:
 * - Joker Angka (2-10): hanya untuk rangkaian ANGKA (NUMBER)
 * - Joker Court (J, Q, K): untuk rangkaian ANGKA (NUMBER) dan COURT (J, Q, K)
 * - Joker As (A): untuk rangkaian ANGKA (NUMBER) dan AS (ACE)
 */
export function canJokerJoinTier(jokerCard, targetTier) {
  const natTier = getJengkesNaturalTier(jokerCard);
  if (!natTier) return true;
  if (natTier === JENGKES_TIERS.NUMBER) return targetTier === JENGKES_TIERS.NUMBER;
  if (natTier === JENGKES_TIERS.COURT) {
    return targetTier === JENGKES_TIERS.NUMBER || targetTier === JENGKES_TIERS.COURT;
  }
  if (natTier === JENGKES_TIERS.ACE) {
    return targetTier === JENGKES_TIERS.NUMBER || targetTier === JENGKES_TIERS.ACE;
  }
  return false;
}

/**
 * Base point value of a card: NUMBER=5, COURT=10, ACE=15, JOKER=25
 */
export function getJengkesCardPoints(card, jokerIndicatorCard = null) {
  const tier = getJengkesCardTier(card, jokerIndicatorCard);
  return JENGKES_BASE_POINTS[tier] || 0;
}

/**
 * Calculates total points for a valid meld:
 * - Non-Joker cards use their base tier value (NUMBER=5, COURT=10, ACE=15)
 * - Joker cards adapt to the meld's tier (ACE=15, COURT=10, NUMBER=5)
 *   (Unmelded Jokers in hand remain -25 via getJengkesCardPoints).
 */
export function getJengkesMeldPoints(meldOrCards, deckCount = 1, jokerIndicatorCard = null) {
  const cards = Array.isArray(meldOrCards) ? meldOrCards : (meldOrCards?.cards || []);
  if (cards.length === 0) return 0;

  let meldTier = !Array.isArray(meldOrCards) ? meldOrCards?.tier : null;
  if (!meldTier || meldTier === JENGKES_TIERS.JOKER) {
    const nonJoker = cards.find((c) => getJengkesCardTier(c, jokerIndicatorCard) !== JENGKES_TIERS.JOKER);
    if (nonJoker) {
      meldTier = getJengkesCardTier(nonJoker, jokerIndicatorCard);
    } else {
      const v = validateJengkesMeld(cards, deckCount, jokerIndicatorCard);
      meldTier = v.tier || JENGKES_TIERS.NUMBER;
    }
  }

  const jokerMeldValue = JENGKES_BASE_POINTS[meldTier] || JENGKES_BASE_POINTS.JOKER;
  return cards.reduce((sum, c) => {
    const tier = getJengkesCardTier(c, jokerIndicatorCard);
    if (tier === JENGKES_TIERS.JOKER) {
      return sum + jokerMeldValue;
    }
    return sum + (JENGKES_BASE_POINTS[tier] || 0);
  }, 0);
}

/**
 * Pentung penalty/bonus value (10x base value)
 */
export function getJengkesPentungPoints(card, jokerIndicatorCard = null) {
  return getJengkesCardPoints(card, jokerIndicatorCard) * JENGKES_PENTUNG_MULTIPLIER;
}

/**
 * Sorts cards in hand by Tier (NUMBER -> COURT -> ACE -> JOKER), then Suit, then Rank
 */
export function sortJengkesHand(hand = [], jokerIndicatorCard = null) {
  const tierOrder = { NUMBER: 1, COURT: 2, ACE: 3, JOKER: 4 };
  return [...hand].sort((a, b) => {
    const tA = tierOrder[getJengkesCardTier(a, jokerIndicatorCard)] || 9;
    const tB = tierOrder[getJengkesCardTier(b, jokerIndicatorCard)] || 9;
    if (tA !== tB) return tA - tB;

    const sA = SUIT_ORDER[a.suit] || 9;
    const sB = SUIT_ORDER[b.suit] || 9;
    if (sA !== sB) return sA - sB;

    const rA = getJengkesNumericRank(a);
    const rB = getJengkesNumericRank(b);
    return rA - rB;
  });
}

/**
 * Builds and shuffles a standard Remi Jengkes deck:
 * - 2-4 players: 1 deck (52 cards)
 * - 5-7 players: 2 decks (104 cards)
 */
export function createShuffledJengkesDeck(playerCount = 4) {
  const deckCount = playerCount >= 5 ? 2 : 1;
  const allCards = [];

  for (let d = 1; d <= deckCount; d++) {
    const baseDeck = createDeck();
    for (const card of baseDeck) {
      allCards.push({
        ...card,
        id: `D${d}_${card.label}_${card.suit}`,
        deckIndex: d,
        isJoker: false,
      });
    }
  }

  return shuffleDeck(allCards, 4);
}

/**
 * Validates whether a set of cards forms a legal Jengkes meld.
 * Returns { isValid, tier, cards, error }
 */
export function validateJengkesMeld(cards = [], deckCount = 1, jokerIndicatorCard = null) {
  if (!Array.isArray(cards) || cards.length < 3) {
    return { isValid: false, error: 'Rangkaian wajib terdiri dari minimal 3 kartu.' };
  }

  const jokers = cards.filter((c) => getJengkesCardTier(c, jokerIndicatorCard) === JENGKES_TIERS.JOKER);
  const nonJokers = cards.filter((c) => getJengkesCardTier(c, jokerIndicatorCard) !== JENGKES_TIERS.JOKER);

  if (nonJokers.length === 0) {
    return { isValid: false, error: 'Rangkaian tidak boleh seluruhnya berisi Joker.' };
  }

  const tiers = new Set(nonJokers.map((c) => getJengkesCardTier(c, jokerIndicatorCard)));
  if (tiers.size !== 1) {
    return {
      isValid: false,
      error: 'Kasta kartu tidak boleh dicampur (Angka 2-10, Court J-Q-K, dan As harus terpisah)!',
    };
  }

  const tier = [...tiers][0];

  for (const jk of jokers) {
    if (!canJokerJoinTier(jk, tier)) {
      const natTier = getJengkesNaturalTier(jk);
      const jkLabel =
        natTier === JENGKES_TIERS.NUMBER
          ? 'Joker Angka (2-10)'
          : natTier === JENGKES_TIERS.COURT
          ? 'Joker Court (J-Q-K)'
          : 'Joker As (A)';
      const targetLabel =
        tier === JENGKES_TIERS.NUMBER
          ? 'Angka (2-10)'
          : tier === JENGKES_TIERS.COURT
          ? 'Court (J-Q-K)'
          : 'As (A)';
      return {
        isValid: false,
        error: `${jkLabel} tidak dapat digunakan pada rangkaian ${targetLabel}!`,
      };
    }
  }

  // ACE tier: Set / Of a Kind of Aces
  if (tier === JENGKES_TIERS.ACE) {
    const maxAces = 4 * (deckCount >= 2 ? 2 : 1);
    if (cards.length > maxAces) {
      return {
        isValid: false,
        error: `Rangkaian As maksimal ${maxAces} kartu untuk mode ${deckCount >= 2 ? 'Double' : 'Single'} Deck.`,
      };
    }
    if (deckCount === 1) {
      const suits = new Set(nonJokers.map((c) => c.suit));
      if (suits.size !== nonJokers.length) {
        return {
          isValid: false,
          error: 'Pada mode Single Deck, rangkaian As tidak boleh memiliki kembang kembar.',
        };
      }
    }
    return {
      isValid: true,
      tier,
      cards: [...nonJokers, ...jokers],
    };
  }

  // NUMBER (2..10) & COURT (11..13): Straight Flush in same suit
  const suits = new Set(nonJokers.map((c) => c.suit));
  if (suits.size !== 1) {
    return {
      isValid: false,
      error: `Rangkaian ${tier === JENGKES_TIERS.COURT ? 'Court (J-Q-K)' : 'Angka (2-10)'} harus satu kembang/suit yang sama.`,
    };
  }

  const tierMin = tier === JENGKES_TIERS.COURT ? 11 : 2;
  const tierMax = tier === JENGKES_TIERS.COURT ? 13 : 10;
  const maxTierLength = tierMax - tierMin + 1;

  if (cards.length > maxTierLength) {
    return {
      isValid: false,
      error: `Rangkaian ${tier === JENGKES_TIERS.COURT ? 'Court (J-Q-K)' : 'Angka (2-10)'} maksimal ${maxTierLength} kartu.`,
    };
  }

  const sortedNonJokers = [...nonJokers].sort(
    (a, b) => getJengkesNumericRank(a) - getJengkesNumericRank(b)
  );
  const ranks = sortedNonJokers.map((c) => getJengkesNumericRank(c));

  for (let i = 1; i < ranks.length; i++) {
    if (ranks[i] === ranks[i - 1]) {
      return {
        isValid: false,
        error: 'Straight Flush tidak boleh memiliki angka yang kembar.',
      };
    }
  }

  let internalGaps = 0;
  for (let i = 1; i < ranks.length; i++) {
    internalGaps += ranks[i] - ranks[i - 1] - 1;
  }

  if (internalGaps > jokers.length) {
    return {
      isValid: false,
      error: 'Angka tidak berurutan (selisih kartu melebihi jumlah Joker yang tersedia).',
    };
  }

  // Order cards cleanly with jokers placed in gaps & bounds
  const ordered = [];
  let jokerIdx = 0;
  for (let i = 0; i < sortedNonJokers.length; i++) {
    ordered.push(sortedNonJokers[i]);
    if (i < sortedNonJokers.length - 1) {
      const gap = ranks[i + 1] - ranks[i] - 1;
      for (let g = 0; g < gap && jokerIdx < jokers.length; g++) {
        ordered.push(jokers[jokerIdx++]);
      }
    }
  }

  // Place leftover jokers at the top if within tierMax, else prepend at bottom
  let highRank = ranks[ranks.length - 1];
  let lowRank = ranks[0];
  while (jokerIdx < jokers.length) {
    if (highRank < tierMax) {
      ordered.push(jokers[jokerIdx++]);
      highRank += 1;
    } else if (lowRank > tierMin) {
      ordered.unshift(jokers[jokerIdx++]);
      lowRank -= 1;
    } else {
      return {
        isValid: false,
        error: 'Rangkaian melampaui batas angka kasta!',
      };
    }
  }

  return {
    isValid: true,
    tier,
    cards: ordered,
  };
}

function areCardsConnectedForDiscard(a, b, deckCount = 1, jokerIndicatorCard = null) {
  const tA = getJengkesCardTier(a, jokerIndicatorCard);
  const tB = getJengkesCardTier(b, jokerIndicatorCard);
  if (tA === JENGKES_TIERS.JOKER && tB === JENGKES_TIERS.JOKER) return true;
  if (tA === JENGKES_TIERS.JOKER) return canJokerJoinTier(a, tB);
  if (tB === JENGKES_TIERS.JOKER) return canJokerJoinTier(b, tA);
  if (tA !== tB) return false;
  if (tA === JENGKES_TIERS.ACE) {
    return deckCount >= 2 ? true : a.suit !== b.suit;
  }
  return a.suit === b.suit && Math.abs(getJengkesNumericRank(a) - getJengkesNumericRank(b)) <= 2;
}

/**
 * Computes required minimum meld expansion rules when taking cards from Discard Pile.
 * Uses connected components:
 *  - NUMBER/COURT: same suit & |rankA - rankB| <= 2
 *  - ACE: other ACE (diff suit in single deck, any ACE in double deck)
 *  - JOKER: connects to any card in the taken group
 * Only connected components of size k >= 2 require total meld length >= 2*k.
 */
export function buildPendingDiscardRule(takenEntries = [], deckCount = 1, jokerIndicatorCard = null) {
  if (!takenEntries || takenEntries.length === 0) return null;

  const cards = takenEntries.map((e) => e.card);
  const visited = new Array(cards.length).fill(false);
  const components = [];

  for (let i = 0; i < cards.length; i++) {
    if (visited[i]) continue;
    const queue = [i];
    visited[i] = true;
    const comp = [];
    while (queue.length > 0) {
      const idx = queue.shift();
      comp.push(cards[idx]);
      for (let j = 0; j < cards.length; j++) {
        if (!visited[j] && areCardsConnectedForDiscard(cards[idx], cards[j], deckCount, jokerIndicatorCard)) {
          visited[j] = true;
          queue.push(j);
        }
      }
    }
    components.push(comp);
  }

  const requiredMinimumMelds = [];
  for (const groupCards of components) {
    if (groupCards.length >= 2) {
      const k = groupCards.length;
      const hasJoker = groupCards.some((c) => getJengkesCardTier(c, jokerIndicatorCard) === JENGKES_TIERS.JOKER);
      const firstNonJoker = groupCards.find((c) => getJengkesCardTier(c, jokerIndicatorCard) !== JENGKES_TIERS.JOKER);
      const tier = firstNonJoker ? getJengkesCardTier(firstNonJoker, jokerIndicatorCard) : JENGKES_TIERS.NUMBER;
      const singleMeldMax =
        !hasJoker && tier === JENGKES_TIERS.COURT && deckCount === 1
          ? 3
          : !hasJoker && tier === JENGKES_TIERS.ACE && deckCount === 1
          ? 4
          : 2 * k;
      const reqLen = Math.max(3, Math.min(2 * k, singleMeldMax));
      requiredMinimumMelds.push({
        groupCardIds: groupCards.map((c) => c.id),
        groupCards,
        requiredLength: reqLen,
      });
    }
  }

  return {
    takenEntries,
    takenCardIds: cards.map((c) => c.id),
    requiredMinimumMelds,
  };
}

/**
 * Checks whether pendingDiscardRule constraints are satisfied by melds created this turn:
 *  - At least 1 card from takenCardIds must be melded (remaining unused cards may be kept or discarded)
 *  - Satisfied if EITHER:
 *      1) At least 1 standalone taken card (outside any connected k>=2 group) is melded in a valid >= 3 meld
 *         (if so, any other taken connected-group cards melded in separate melds do NOT trigger 2k expansion), OR
 *      2) At least 1 connected group in requiredMinimumMelds (k >= 2) has ALL its cards melded
 *         with total length >= requiredLength (2*k).
 */
export function checkPendingDiscardSatisfied(pendingRule, meldedThisTurn = []) {
  if (!pendingRule || !pendingRule.takenCardIds || pendingRule.takenCardIds.length === 0) {
    return { satisfied: true, unsatisfiedGroupCardIds: [] };
  }

  const meldedCardIds = new Set();
  for (const meld of meldedThisTurn) {
    for (const c of meld.cards || []) {
      meldedCardIds.add(c.id);
    }
  }

  const meldedTakenCount = pendingRule.takenCardIds.filter((id) => meldedCardIds.has(id)).length;
  if (meldedTakenCount < 1) {
    return {
      satisfied: false,
      reason: 'Minimal 1 kartu dari tumpukan buangan wajib dirangkai & diturunkan terlebih dahulu!',
      unsatisfiedGroupCardIds: [],
    };
  }

  const groups = pendingRule.requiredMinimumMelds || [];
  const groupedCardIds = new Set();
  for (const req of groups) {
    for (const id of req.groupCardIds || []) {
      groupedCardIds.add(id);
    }
  }

  // If player melded at least 1 standalone taken card (e.g. 4♦ when taking [4♦, 7♠, 9♠]),
  // the discard obligation is already fulfilled and other connected groups (like 7♠ 8♠ 9♠) need no 2k expansion.
  const hasSatisfiedStandalone = pendingRule.takenCardIds.some(
    (id) => !groupedCardIds.has(id) && meldedCardIds.has(id)
  );
  if (hasSatisfiedStandalone) {
    return { satisfied: true, unsatisfiedGroupCardIds: [] };
  }

  const unsatisfiedGroupCardIds = new Set();
  let firstGroupError = null;
  let hasSatisfiedGroup = false;

  for (const req of groups) {
    const groupSet = new Set(req.groupCardIds);
    const usedInGroup = req.groupCardIds.filter((id) => meldedCardIds.has(id));
    if (usedInGroup.length === 0) {
      continue;
    }
    const missingInGroup = req.groupCardIds.filter((id) => !meldedCardIds.has(id));
    let totalLen = 0;
    for (const meld of meldedThisTurn) {
      if ((meld.cards || []).some((c) => groupSet.has(c.id))) {
        totalLen += meld.cards.length;
      }
    }
    if (missingInGroup.length === 0 && totalLen >= req.requiredLength) {
      hasSatisfiedGroup = true;
    } else {
      missingInGroup.forEach((id) => unsatisfiedGroupCardIds.add(id));
      if (!firstGroupError) {
        firstGroupError = `Hukuman rangkaian beruntun: ${req.groupCards.length} kartu serangkaian dari buangan wajib turun semua dengan total minimal ${req.requiredLength} kartu (baru ${totalLen} kartu)!`;
      }
    }
  }

  if (hasSatisfiedGroup) {
    return { satisfied: true, unsatisfiedGroupCardIds: [] };
  }

  if (firstGroupError) {
    return {
      satisfied: false,
      reason: firstGroupError,
      unsatisfiedGroupCardIds: [...unsatisfiedGroupCardIds],
    };
  }

  return { satisfied: true, unsatisfiedGroupCardIds: [] };
}

/**
 * Generates candidate valid melds from `hand` that contain at least one card from `targetSet`.
 */
function findCandidateMeldsTouchingTargets(hand, targetSet, deckCount, jokerIndicatorCard) {
  const jokers = hand.filter((c) => getJengkesCardTier(c, jokerIndicatorCard) === JENGKES_TIERS.JOKER);
  const nonJokers = hand.filter((c) => getJengkesCardTier(c, jokerIndicatorCard) !== JENGKES_TIERS.JOKER);
  const candidates = [];

  // 1. ACE melds
  const aces = nonJokers.filter((c) => getJengkesCardTier(c, jokerIndicatorCard) === JENGKES_TIERS.ACE);
  if (aces.length + jokers.length >= 3 && (aces.some((a) => targetSet.has(a.id)) || jokers.some((j) => targetSet.has(j.id)))) {
    const uniqueAces = [];
    const seenSuit = new Set();
    for (const a of aces) {
      if (deckCount === 1 && seenSuit.has(a.suit)) continue;
      seenSuit.add(a.suit);
      uniqueAces.push(a);
    }
    for (let jk = 0; jk <= jokers.length; jk++) {
      const slice = [...uniqueAces, ...jokers.slice(0, jk)];
      if (slice.length >= 3 && slice.some((c) => targetSet.has(c.id))) {
        const v = validateJengkesMeld(slice, deckCount, jokerIndicatorCard);
        if (v.isValid) candidates.push(v.cards);
      }
      if (uniqueAces.length >= 3 && jk === 0) {
        // Also allow 3-card subsets of Aces if 4 Aces exist
        for (let skip = 0; skip < uniqueAces.length; skip++) {
          const sub3 = uniqueAces.filter((_, idx) => idx !== skip);
          if (sub3.length >= 3 && sub3.some((c) => targetSet.has(c.id))) {
            const v3 = validateJengkesMeld(sub3, deckCount, jokerIndicatorCard);
            if (v3.isValid) candidates.push(v3.cards);
          }
        }
      }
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
    const sorted = [...group].sort((a, b) => getJengkesNumericRank(a) - getJengkesNumericRank(b));
    // Group by rank so double-deck duplicates can each be tried
    const byRank = new Map();
    for (const c of sorted) {
      const r = getJengkesNumericRank(c);
      if (!byRank.has(r)) byRank.set(r, []);
      byRank.get(r).push(c);
    }
    const rankKeys = [...byRank.keys()].sort((a, b) => a - b);
    // Prioritize target-id card if duplicate rank exists
    const pickForRank = (r) => {
      const list = byRank.get(r);
      return list.find((c) => targetSet.has(c.id)) || list[0];
    };

    for (let i = 0; i < rankKeys.length; i++) {
      for (let j = i + 1; j <= rankKeys.length; j++) {
        const sub = rankKeys.slice(i, j).map(pickForRank);
        for (let jk = 0; jk <= Math.min(2, jokers.length); jk++) {
          const comb = [...sub, ...jokers.slice(0, jk)];
          if (comb.length >= 3 && comb.some((c) => targetSet.has(c.id))) {
            const v = validateJengkesMeld(comb, deckCount, jokerIndicatorCard);
            if (v.isValid) candidates.push(v.cards);
          }
        }
      }
    }
  }

  return candidates;
}

function canCoverTargetsWithMelds(hand, targetIds, minTotalLength, deckCount, jokerIndicatorCard, depth = 0) {
  if (targetIds.length === 0) return minTotalLength <= 0;
  if (depth >= 4) return false;
  const targetSet = new Set(targetIds);
  const candidates = findCandidateMeldsTouchingTargets(hand, targetSet, deckCount, jokerIndicatorCard);
  for (const meldCards of candidates) {
    const usedIds = new Set(meldCards.map((c) => c.id));
    const nextTargets = targetIds.filter((id) => !usedIds.has(id));
    const nextMinLen = minTotalLength - meldCards.length;
    if (nextTargets.length === 0 && nextMinLen <= 0) return true;
    const nextHand = hand.filter((c) => !usedIds.has(c.id));
    if (canCoverTargetsWithMelds(nextHand, nextTargets, Math.max(0, nextMinLen), deckCount, jokerIndicatorCard, depth + 1)) {
      return true;
    }
  }
  return false;
}

/**
 * Pre-validates whether at least ONE legal meld scenario exists in `combinedHand`:
 *  - Either melding a standalone card from `takenCardIds` (>= 3 cards),
 *  - OR melding an entire connected group in `requiredMinimumMelds` (>= 2*k cards).
 */
export function canSatisfyDiscardDraw(combinedHand, pendingRule, deckCount = 1, jokerIndicatorCard = null) {
  if (!pendingRule || !pendingRule.takenCardIds?.length) return true;
  const groups = pendingRule.requiredMinimumMelds || [];

  for (const id of pendingRule.takenCardIds) {
    const owningGroup = groups.find((req) => req.groupCardIds.includes(id));
    if (owningGroup) {
      if (canCoverTargetsWithMelds(combinedHand, owningGroup.groupCardIds, owningGroup.requiredLength, deckCount, jokerIndicatorCard)) {
        return true;
      }
    } else {
      if (canCoverTargetsWithMelds(combinedHand, [id], 3, deckCount, jokerIndicatorCard)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Initializes a new Remi Jengkes match (2-7 players)
 */
export function initJengkes(configOverrides = {}, customPlayers = null) {
  const safeOverrides =
    configOverrides && typeof configOverrides === 'object' && !configOverrides.nativeEvent
      ? configOverrides
      : {};
  const {
    sessionScores: incomingSessionScores,
    startingPlayerId: overrideStartingId,
    firstPlayerId: overrideFirstId,
    ...cleanConfig
  } = safeOverrides;

  const desiredCount = customPlayers ? customPlayers.length : (cleanConfig.playerCount || 4);
  const playerCount = Math.max(2, Math.min(7, desiredCount));
  const deckCount = playerCount >= 5 ? 2 : 1;

  const config = {
    ...JENGKES_DEFAULT_CONFIG,
    ...cleanConfig,
    playerCount,
    deckCount,
  };

  const defaultAvatars = ['👑', '⚡', '🌟', '💎', '🔥', '🎲', '🎯'];
  const defaultNames = [
    'Pemain 1 (Anda)',
    'Pemain 2',
    'Pemain 3',
    'Pemain 4',
    'Pemain 5',
    'Pemain 6',
    'Pemain 7',
  ];

  const players =
    customPlayers && customPlayers.length >= playerCount
      ? customPlayers.slice(0, playerCount).map((p) => ({
          ...p,
          isBot: Boolean(p.isBot),
          isHuman: !p.isBot,
        }))
      : Array.from({ length: playerCount }, (_, idx) => ({
          id: `player_${idx + 1}`,
          name: defaultNames[idx],
          avatar: defaultAvatars[idx % defaultAvatars.length],
          isHuman: idx === 0,
          isBot: idx !== 0,
          isHost: idx === 0,
        }));

  const baseDeck = createShuffledJengkesDeck(playerCount);

  // Pick 1 random card from the deck as the Joker indicator, return it to the deck, and re-shuffle
  const indicatorPickIdx = Math.floor(Math.random() * baseDeck.length);
  const pickedIndicator = baseDeck[indicatorPickIdx];
  const jokerIndicatorCard = {
    ...pickedIndicator,
    isJoker: true,
  };

  const fullDeck = shuffleForDeal(
    baseDeck.map((card) => ({
      ...card,
      isJoker: card.rank === jokerIndicatorCard.rank,
    })),
    players.length,
    config.initialHandSize
  );

  const hands = {};
  const melds = {};

  players.forEach((p) => {
    hands[p.id] = [];
    melds[p.id] = [];
  });

  // Deal 7 cards per player
  let deckCursor = 0;
  for (let round = 0; round < config.initialHandSize; round++) {
    for (const p of players) {
      if (deckCursor < fullDeck.length) {
        hands[p.id].push(fullDeck[deckCursor++]);
      }
    }
  }

  players.forEach((p) => {
    hands[p.id] = sortJengkesHand(hands[p.id], jokerIndicatorCard);
  });

  const remainingDeck = fullDeck.slice(deckCursor);
  const discardPile = [];
  if (remainingDeck.length > 0) {
    const initialOpenCard = remainingDeck.shift();
    discardPile.push({
      card: initialOpenCard,
      discardedByPlayerId: null, // initial card cannot trigger Pentung
      turnNumber: 0,
    });
  }

  const explicitStarterId = overrideStartingId || overrideFirstId;
  let startingPlayerId = explicitStarterId;
  if (!startingPlayerId || !players.some((p) => p.id === startingPlayerId)) {
    startingPlayerId = players[0].id;
  }

  const startingPlayer = players.find((p) => p.id === startingPlayerId) || players[0];

  return {
    gameType: 'jengkes',
    matchId: `jk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    stateVersion: 1,
    roundNumber: 1,
    deckCount,
    jokerIndicatorCard,
    config,
    players,
    hands,
    melds,
    deck: remainingDeck,
    discardPile,
    deckRecycledCount: 0,
    currentPlayer: startingPlayerId,
    turnNumber: 1,
    turnPhase: TURN_PHASE_JENGKES.DRAW,
    turnStartedAt: Date.now(),
    pendingDiscardRule: null,
    meldedThisTurn: [],
    preDiscardDrawSnapshot: null,
    gameStatus: GAME_STATUS_JENGKES.PLAYING,
    winner: null,
    rankings: null,
    roundSummary: null,
    sessionScores: incomingSessionScores || {},
    lastAction: null,
    history: [
      {
        turn: 1,
        message: `Remi Jengkes dimulai (${playerCount} pemain, ${
          deckCount === 2 ? 'Double Deck • 104 Kartu' : 'Single Deck • 52 Kartu'
        }). Kartu Joker ronde ini: ${jokerIndicatorCard.label}${jokerIndicatorCard.symbol}. Giliran pertama: ${startingPlayer.name}!`,
      },
    ],
  };
}

/**
 * Helper to advance to next player clockwise
 */
function getNextPlayer(players, currentId) {
  const idx = players.findIndex((p) => p.id === currentId);
  if (idx === -1) return players[0];
  return players[(idx + 1) % players.length];
}

/**
 * Phase 1A: Draw 1 card from Draw Pile (Deck)
 */
export function drawFromDeckJengkes(gameState, playerId) {
  if (!gameState || gameState.gameStatus !== GAME_STATUS_JENGKES.PLAYING) {
    return { success: false, error: 'Permainan telah selesai.' };
  }
  if (gameState.currentPlayer !== playerId) {
    return { success: false, error: 'Bukan giliran Anda!' };
  }
  if (gameState.turnPhase !== TURN_PHASE_JENGKES.DRAW) {
    return { success: false, error: 'Anda sudah mengambil kartu pada giliran ini.' };
  }

  const nextDeck = [...(gameState.deck || [])];
  const nextDiscard = [...(gameState.discardPile || [])];

  // Never auto-recycle discard pile back into Draw Pile; when Draw Pile is empty, end round cleanly
  if (nextDeck.length === 0) {
    return finishRoundJengkes(
      gameState,
      null,
      'Dek Utama habis — skor akhir dihitung dari rangkaian & sisa kartu!'
    );
  }

  const drawnCard = nextDeck.shift();
  const prevHand = gameState.hands?.[playerId] || [];
  const nextHand = sortJengkesHand([...prevHand, drawnCard], gameState.jokerIndicatorCard);
  const playerObj = gameState.players.find((p) => p.id === playerId);

  const nextState = {
    ...gameState,
    stateVersion: (gameState.stateVersion || 1) + 1,
    deck: nextDeck,
    discardPile: nextDiscard,
    hands: {
      ...gameState.hands,
      [playerId]: nextHand,
    },
    turnPhase: TURN_PHASE_JENGKES.MELD_AND_DISCARD,
    pendingDiscardRule: null,
    meldedThisTurn: [],
    preDiscardDrawSnapshot: null,
    lastAction: {
      type: 'DRAW_DECK',
      playerId,
      playerName: playerObj?.name || 'Pemain',
      avatar: playerObj?.avatar || '🃏',
      message: `${playerObj?.name || 'Pemain'} mengambil 1 kartu dari Dek Utama`,
    },
  };

  return { success: true, gameState: nextState, drawnCard };
}

/**
 * Phase 1B: Draw `takeCount` top cards from Discard Pile (max N - 1)
 */
export function drawFromDiscardJengkes(gameState, playerId, takeCount = 1) {
  if (!gameState || gameState.gameStatus !== GAME_STATUS_JENGKES.PLAYING) {
    return { success: false, error: 'Permainan telah selesai.' };
  }
  if (gameState.currentPlayer !== playerId) {
    return { success: false, error: 'Bukan giliran Anda!' };
  }
  if (gameState.turnPhase !== TURN_PHASE_JENGKES.DRAW) {
    return { success: false, error: 'Anda sudah mengambil kartu pada giliran ini.' };
  }

  const discardPile = gameState.discardPile || [];
  const maxTake = Math.max(1, (gameState.players?.length || 2) - 1);
  const count = Number(takeCount) || 1;

  if (count < 1 || count > maxTake) {
    return {
      success: false,
      error: `Pengambilan buangan minimal 1 dan maksimal ${maxTake} kartu teratas (N - 1)!`,
    };
  }
  if (discardPile.length < count) {
    return {
      success: false,
      error: `Tumpukan buangan hanya memiliki ${discardPile.length} kartu.`,
    };
  }

  const splitIdx = discardPile.length - count;
  const remainingDiscard = discardPile.slice(0, splitIdx);
  const takenEntries = discardPile.slice(splitIdx);
  const takenCards = takenEntries.map((e) => e.card);

  const prevHand = gameState.hands?.[playerId] || [];
  const nextHand = sortJengkesHand([...prevHand, ...takenCards], gameState.jokerIndicatorCard);
  const pendingDiscardRule = buildPendingDiscardRule(
    takenEntries,
    gameState.deckCount || 1,
    gameState.jokerIndicatorCard
  );

  // Pre-validate: ensure combined hand can legally satisfy mandatory meld & 2k expansion rules
  if (
    !canSatisfyDiscardDraw(
      nextHand,
      pendingDiscardRule,
      gameState.deckCount || 1,
      gameState.jokerIndicatorCard
    )
  ) {
    return {
      success: false,
      error: 'Kartu di tangan tidak mencukupi untuk membentuk rangkaian wajib dari tumpukan buangan!',
    };
  }

  const playerObj = gameState.players.find((p) => p.id === playerId);

  const nextState = {
    ...gameState,
    stateVersion: (gameState.stateVersion || 1) + 1,
    discardPile: remainingDiscard,
    hands: {
      ...gameState.hands,
      [playerId]: nextHand,
    },
    turnPhase: TURN_PHASE_JENGKES.MELD_AND_DISCARD,
    pendingDiscardRule,
    meldedThisTurn: [],
    preDiscardDrawSnapshot: {
      playerId,
      hand: prevHand,
      melds: gameState.melds?.[playerId] || [],
      discardPile,
    },
    lastAction: {
      type: 'DRAW_DISCARD',
      playerId,
      playerName: playerObj?.name || 'Pemain',
      avatar: playerObj?.avatar || '📥',
      count,
      cards: takenCards,
      message: `${playerObj?.name || 'Pemain'} mengambil ${count} kartu dari Buangan (Wajib dirangkai!)`,
    },
  };

  return { success: true, gameState: nextState, takenCards };
}

/**
 * Undo / Cancel Discard Draw: restores hand, melds, and discardPile to pre-draw snapshot
 * and returns turnPhase to DRAW so the player can draw from Draw Pile instead (prevents soft-lock).
 */
export function undoDiscardDrawJengkes(gameState, playerId) {
  if (!gameState || gameState.gameStatus !== GAME_STATUS_JENGKES.PLAYING) {
    return { success: false, error: 'Permainan telah selesai.' };
  }
  if (gameState.currentPlayer !== playerId) {
    return { success: false, error: 'Bukan giliran Anda!' };
  }
  if (gameState.turnPhase !== TURN_PHASE_JENGKES.MELD_AND_DISCARD) {
    return { success: false, error: 'Pembatalan hanya dapat dilakukan sebelum membuang kartu.' };
  }
  const snap = gameState.preDiscardDrawSnapshot;
  if (!snap || snap.playerId !== playerId) {
    return { success: false, error: 'Tidak ada pengambilan kartu buangan yang dapat dibatalkan.' };
  }

  const playerObj = gameState.players.find((p) => p.id === playerId);

  const nextState = {
    ...gameState,
    stateVersion: (gameState.stateVersion || 1) + 1,
    hands: {
      ...gameState.hands,
      [playerId]: snap.hand,
    },
    melds: {
      ...gameState.melds,
      [playerId]: snap.melds,
    },
    discardPile: snap.discardPile,
    turnPhase: TURN_PHASE_JENGKES.DRAW,
    pendingDiscardRule: null,
    meldedThisTurn: [],
    preDiscardDrawSnapshot: null,
    lastAction: {
      type: 'UNDO_DISCARD_DRAW',
      playerId,
      playerName: playerObj?.name || 'Pemain',
      avatar: playerObj?.avatar || '↩️',
      message: `${playerObj?.name || 'Pemain'} membatalkan pengambilan kartu buangan`,
    },
  };

  return { success: true, gameState: nextState };
}

/**
 * Phase 2A: Meld selected cards onto the player's table melds
 */
export function meldCardsJengkes(gameState, playerId, selectedCards = []) {
  if (!gameState || gameState.gameStatus !== GAME_STATUS_JENGKES.PLAYING) {
    return { success: false, error: 'Permainan telah selesai.' };
  }
  if (gameState.currentPlayer !== playerId) {
    return { success: false, error: 'Bukan giliran Anda!' };
  }
  if (gameState.turnPhase !== TURN_PHASE_JENGKES.MELD_AND_DISCARD) {
    return { success: false, error: 'Ambil kartu terlebih dahulu sebelum merangkai!' };
  }

  const playerHand = gameState.hands?.[playerId] || [];
  const usedIdx = new Set();
  const matchedCards = [];

  for (const card of selectedCards) {
    const idx = playerHand.findIndex((c, i) => !usedIdx.has(i) && c.id === card.id);
    if (idx === -1) {
      return { success: false, error: 'Kartu tidak ditemukan di tangan Anda!' };
    }
    usedIdx.add(idx);
    matchedCards.push(playerHand[idx]);
  }

  const validation = validateJengkesMeld(
    matchedCards,
    gameState.deckCount || 1,
    gameState.jokerIndicatorCard
  );
  if (!validation.isValid) {
    return { success: false, error: validation.error };
  }

  const newHand = playerHand.filter((_, i) => !usedIdx.has(i));
  const newMeld = {
    id: `meld_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    tier: validation.tier,
    cards: validation.cards,
  };

  const prevMelds = gameState.melds?.[playerId] || [];
  const nextMelds = [...prevMelds, newMeld];
  const nextMeldedThisTurn = [...(gameState.meldedThisTurn || []), newMeld];
  const playerObj = gameState.players.find((p) => p.id === playerId);

  const nextState = {
    ...gameState,
    stateVersion: (gameState.stateVersion || 1) + 1,
    hands: {
      ...gameState.hands,
      [playerId]: newHand,
    },
    melds: {
      ...gameState.melds,
      [playerId]: nextMelds,
    },
    meldedThisTurn: nextMeldedThisTurn,
    lastAction: {
      type: 'MELD',
      playerId,
      playerName: playerObj?.name || 'Pemain',
      avatar: playerObj?.avatar || '✨',
      meld: newMeld,
      message: `${playerObj?.name || 'Pemain'} menurunkan rangkaian ${newMeld.cards.map((c) => `${c.label}${c.isJoker ? '' : c.symbol}`).join(' ')}`,
    },
  };

  // Check if player just emptied their hand!
  if (newHand.length === 0) {
    const ruleCheck = checkPendingDiscardSatisfied(
      gameState.pendingDiscardRule,
      nextMeldedThisTurn
    );
    if (!ruleCheck.satisfied) {
      return {
        success: false,
        error: ruleCheck.reason,
      };
    }
    return finishRoundJengkes(nextState, playerId);
  }

  return { success: true, gameState: nextState, meld: newMeld };
}

/**
 * Phase 2B: Discard 1 card to end turn (or close round if 0 cards remain)
 */
export function discardCardJengkes(gameState, playerId, cardToDiscard) {
  if (!gameState || gameState.gameStatus !== GAME_STATUS_JENGKES.PLAYING) {
    return { success: false, error: 'Permainan telah selesai.' };
  }
  if (gameState.currentPlayer !== playerId) {
    return { success: false, error: 'Bukan giliran Anda!' };
  }
  if (gameState.turnPhase !== TURN_PHASE_JENGKES.MELD_AND_DISCARD) {
    return { success: false, error: 'Ambil kartu terlebih dahulu sebelum membuang kartu!' };
  }
  if (!cardToDiscard) {
    return { success: false, error: 'Pilih 1 kartu untuk dibuang.' };
  }

  const playerHand = gameState.hands?.[playerId] || [];
  const cardIdx = playerHand.findIndex((c) => c.id === cardToDiscard.id);
  if (cardIdx === -1) {
    return { success: false, error: 'Kartu tidak ada di tangan Anda!' };
  }

  // Enforce mandatory meld rule if player drew from discard pile this turn
  if (gameState.pendingDiscardRule) {
    const ruleCheck = checkPendingDiscardSatisfied(
      gameState.pendingDiscardRule,
      gameState.meldedThisTurn || []
    );
    if (!ruleCheck.satisfied) {
      return { success: false, error: ruleCheck.reason };
    }
  }

  // Rule: Cannot discard an Ace before opening at least 1 meld on the table (unless hand only has Aces)
  const playerMelds = gameState.melds?.[playerId] || [];
  const cardTier = getJengkesCardTier(cardToDiscard, gameState.jokerIndicatorCard);
  if (playerMelds.length === 0 && cardTier === JENGKES_TIERS.ACE) {
    const hasNonAceCard = playerHand.some(
      (c) => getJengkesCardTier(c, gameState.jokerIndicatorCard) !== JENGKES_TIERS.ACE
    );
    if (hasNonAceCard) {
      return {
        success: false,
        error: 'Anda tidak boleh membuang kartu As sebelum menurunkan minimal 1 rangkaian!',
      };
    }
  }

  const discardedCard = playerHand[cardIdx];
  const newHand = playerHand.filter((_, i) => i !== cardIdx);
  const nextDiscardPile = [
    ...(gameState.discardPile || []),
    {
      card: discardedCard,
      discardedByPlayerId: playerId,
      turnNumber: gameState.turnNumber || 1,
    },
  ];
  const playerObj = gameState.players.find((p) => p.id === playerId);

  // If discarding last card closes the hand!
  if (newHand.length === 0) {
    const closingState = {
      ...gameState,
      stateVersion: (gameState.stateVersion || 1) + 1,
      hands: {
        ...gameState.hands,
        [playerId]: [],
      },
      discardPile: nextDiscardPile,
      lastAction: {
        type: 'CLOSE_DISCARD',
        playerId,
        playerName: playerObj?.name || 'Pemain',
        avatar: playerObj?.avatar || '🏆',
        card: discardedCard,
        message: `${playerObj?.name || 'Pemain'} menutup permainan dengan membuang ${discardedCard.label}${discardedCard.isJoker ? '' : discardedCard.symbol}!`,
      },
    };
    return finishRoundJengkes(closingState, playerId);
  }

  const nextPlayer = getNextPlayer(gameState.players, playerId);

  const nextState = {
    ...gameState,
    stateVersion: (gameState.stateVersion || 1) + 1,
    hands: {
      ...gameState.hands,
      [playerId]: newHand,
    },
    discardPile: nextDiscardPile,
    currentPlayer: nextPlayer.id,
    turnNumber: (gameState.turnNumber || 1) + 1,
    turnPhase: TURN_PHASE_JENGKES.DRAW,
    turnStartedAt: Date.now(),
    pendingDiscardRule: null,
    meldedThisTurn: [],
    preDiscardDrawSnapshot: null,
    lastAction: {
      type: 'DISCARD',
      playerId,
      playerName: playerObj?.name || 'Pemain',
      avatar: playerObj?.avatar || '🗑️',
      card: discardedCard,
      message: `${playerObj?.name || 'Pemain'} membuang ${discardedCard.label}${discardedCard.isJoker ? '' : discardedCard.symbol}`,
    },
    history: [
      ...(gameState.history || []).slice(-15),
      {
        turn: gameState.turnNumber || 1,
        message: `${playerObj?.name || 'Pemain'} membuang ${discardedCard.label}${discardedCard.isJoker ? '' : discardedCard.symbol}. Giliran ${nextPlayer.name}.`,
      },
    ],
  };

  return { success: true, gameState: nextState };
}

/**
 * Extracts the disjoint combination of valid melds from `handCards` that maximizes
 * (meldPoints - remainingHandPenalty) when a round ends.
 */
export function extractBestMeldsFromHand(handCards = [], deckCount = 1, jokerIndicatorCard = null) {
  if (!Array.isArray(handCards) || handCards.length < 3) {
    return { melds: [], unmeldedCards: Array.isArray(handCards) ? [...handCards] : [] };
  }

  const allIds = new Set(handCards.map((c) => c.id));
  const rawCandidates = findCandidateMeldsTouchingTargets(handCards, allIds, deckCount, jokerIndicatorCard);
  if (rawCandidates.length === 0) {
    return { melds: [], unmeldedCards: [...handCards] };
  }

  // Deduplicate candidate melds by sorted card IDs
  const seenKey = new Set();
  const candidates = [];
  for (const cards of rawCandidates) {
    const key = cards.map((c) => c.id).sort().join('|');
    if (!seenKey.has(key)) {
      seenKey.add(key);
      const pts = getJengkesMeldPoints(cards, deckCount, jokerIndicatorCard);
      const handPts = cards.reduce((s, c) => s + getJengkesCardPoints(c, jokerIndicatorCard), 0);
      candidates.push({
        cards,
        ids: new Set(cards.map((c) => c.id)),
        points: pts,
        handPoints: handPts,
      });
    }
  }

  // Sort highest net gain (meld points + saved hand penalty) first for faster pruning
  candidates.sort((a, b) => (b.points + b.handPoints) - (a.points + a.handPoints));

  const totalHandPoints = handCards.reduce(
    (s, c) => s + getJengkesCardPoints(c, jokerIndicatorCard),
    0
  );

  let bestNetScore = -totalHandPoints;
  let bestChosen = [];

  const search = (startIdx, usedIds, chosen, meldPts, usedHandPts) => {
    const remPenalty = totalHandPoints - usedHandPts;
    const net = meldPts - remPenalty;
    if (net > bestNetScore) {
      bestNetScore = net;
      bestChosen = [...chosen];
    }

    for (let i = startIdx; i < candidates.length; i++) {
      const cand = candidates[i];
      let overlaps = false;
      for (const id of cand.ids) {
        if (usedIds.has(id)) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) continue;

      for (const id of cand.ids) usedIds.add(id);
      chosen.push(cand.cards);
      search(i + 1, usedIds, chosen, meldPts + cand.points, usedHandPts + cand.handPoints);
      chosen.pop();
      for (const id of cand.ids) usedIds.delete(id);
    }
  };

  search(0, new Set(), [], 0, 0);

  const meldedIds = new Set(bestChosen.flatMap((cards) => cards.map((c) => c.id)));
  const melds = bestChosen.map((cards, idx) => {
    const v = validateJengkesMeld(cards, deckCount, jokerIndicatorCard);
    return {
      id: `auto_meld_${idx}_${Date.now()}`,
      tier: v.tier,
      cards: v.cards || cards,
      isFromHand: true,
    };
  });
  const unmeldedCards = handCards.filter((c) => !meldedIds.has(c.id));

  return { melds, unmeldedCards };
}

/**
 * Finishes the round, calculates Meld (+), Hand (-), and Pentung (+/-) scores
 */
export function finishRoundJengkes(gameState, closerId = null, customReason = null) {
  const players = gameState.players || [];

  // Detect Pentung: closer drew from discard on this same turn and immediately closed
  let pentungInfo = null;
  if (closerId && gameState.pendingDiscardRule?.takenEntries?.length > 0) {
    const candidates = gameState.pendingDiscardRule.takenEntries.filter(
      (entry) => entry.discardedByPlayerId && entry.discardedByPlayerId !== closerId
    );
    if (candidates.length > 0) {
      // Pick the card with highest Pentung penalty
      let highest = candidates[0];
      for (const c of candidates) {
        if (
          getJengkesPentungPoints(c.card, gameState.jokerIndicatorCard) >
          getJengkesPentungPoints(highest.card, gameState.jokerIndicatorCard)
        ) {
          highest = c;
        }
      }
      const amount = getJengkesPentungPoints(highest.card, gameState.jokerIndicatorCard);
      const victimObj = players.find((p) => p.id === highest.discardedByPlayerId);
      const closerObj = players.find((p) => p.id === closerId);
      pentungInfo = {
        closerId,
        closerName: closerObj?.name || 'Penutup',
        victimId: highest.discardedByPlayerId,
        victimName: victimObj?.name || 'Pembuang Umpan',
        triggerCard: highest.card,
        amount,
      };
    }
  }

  const scoreBreakdown = players.map((p) => {
    const tableMelds = gameState.melds?.[p.id] || [];
    const pHand = gameState.hands?.[p.id] || [];

    const { melds: autoHandMelds, unmeldedCards } = extractBestMeldsFromHand(
      pHand,
      gameState.deckCount || 1,
      gameState.jokerIndicatorCard
    );

    const sumCardsPoints = (cards = []) =>
      cards.reduce((s, c) => s + getJengkesCardPoints(c, gameState.jokerIndicatorCard), 0);

    const deckCount = gameState.deckCount || 1;
    const tableMeldScore = tableMelds.reduce(
      (sum, m) => sum + getJengkesMeldPoints(m, deckCount, gameState.jokerIndicatorCard),
      0
    );
    const autoHandMeldScore = autoHandMelds.reduce(
      (sum, m) => sum + getJengkesMeldPoints(m, deckCount, gameState.jokerIndicatorCard),
      0
    );
    const meldScore = tableMeldScore + autoHandMeldScore;
    const handPenalty = sumCardsPoints(unmeldedCards);

    let pentungDelta = 0;
    if (pentungInfo) {
      if (p.id === pentungInfo.closerId) pentungDelta = +pentungInfo.amount;
      else if (p.id === pentungInfo.victimId) pentungDelta = -pentungInfo.amount;
    }

    const roundScore = meldScore - handPenalty + pentungDelta;
    const prevAccum = Number(gameState.sessionScores?.[p.id]?.totalScore || 0);
    const cumulativeScore = prevAccum + roundScore;

    return {
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      isBot: Boolean(p.isBot),
      isBotTakeover: Boolean(p.isBotTakeover),
      isCloser: p.id === closerId,
      melds: tableMelds,
      autoHandMelds,
      tableMeldScore,
      autoHandMeldScore,
      remainingCards: unmeldedCards,
      remainingCount: unmeldedCards.length,
      meldScore,
      handPenalty,
      pentungDelta,
      score: roundScore,
      cumulativeScore,
    };
  });

  // Rank players by roundScore descending (tie-break: closer wins, then fewer cards left)
  const sorted = [...scoreBreakdown].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.isCloser !== b.isCloser) return a.isCloser ? -1 : 1;
    return a.remainingCount - b.remainingCount;
  });

  const totalPlayers = players.length;
  const rankings = sorted.map((entry, idx) => {
    const rank = idx + 1;
    const pointsEarned = Math.max(0, totalPlayers - rank);
    return {
      ...entry,
      rank,
      pointsEarned,
      isWinner: rank === 1,
    };
  });

  const winnerEntry = rankings[0];
  const roundSummary = {
    closerId,
    closerName: players.find((p) => p.id === closerId)?.name || null,
    pentung: pentungInfo,
    reason:
      customReason ||
      (pentungInfo
        ? `⚡ PENTUNG! ${pentungInfo.closerName} menutup lewat kartu umpan ${pentungInfo.triggerCard.label}${pentungInfo.triggerCard.isJoker ? '' : pentungInfo.triggerCard.symbol} dari ${pentungInfo.victimName} (+${pentungInfo.amount} / -${pentungInfo.amount})!`
        : `${winnerEntry?.name || 'Pemain'} memenangkan ronde dengan ${winnerEntry?.score || 0} poin!`),
    rankings,
  };

  return {
    success: true,
    gameState: {
      ...gameState,
      stateVersion: (gameState.stateVersion || 1) + 1,
      turnPhase: TURN_PHASE_JENGKES.ROUND_OVER,
      gameStatus: GAME_STATUS_JENGKES.GAME_OVER,
      winner: winnerEntry?.id || closerId,
      rankings,
      roundSummary,
      pendingDiscardRule: null,
      meldedThisTurn: [],
      history: [
        ...(gameState.history || []).slice(-15),
        {
          turn: gameState.turnNumber || 1,
          message: roundSummary.reason,
        },
      ],
    },
  };
}

/**
 * Sets or clears Bot Takeover on a player (AFK > 2 minutes)
 */
export function setBotTakeoverJengkes(gameState, playerId, isTakeover = true) {
  if (!gameState || !gameState.players) return gameState;
  return {
    ...gameState,
    stateVersion: (gameState.stateVersion || 1) + 1,
    players: gameState.players.map((p) =>
      p.id === playerId ? { ...p, isBotTakeover: Boolean(isTakeover) } : p
    ),
  };
}
