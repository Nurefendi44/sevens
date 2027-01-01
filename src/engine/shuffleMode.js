/**
 * MODE KOCOKAN
 * - 'random': acak penuh (Fisher-Yates), tiap susunan kartu sama peluangnya.
 * - 'hand'  : meniru kocokan tangan. Kartu dikumpulkan masih bergerombol (set & urutan),
 *             dikocok seadanya, lalu dibagi beberapa lembar sekaligus.
 *
 * Mode disimpan per perangkat. Di multiplayer yang membagi kartu adalah Host,
 * jadi pilihan Host yang berlaku.
 */

import { shuffleDeck, secureRandom } from './deck.js';

const STORAGE_KEY = 'poker_shuffle_mode';
let currentMode = null;

export function getShuffleMode() {
  if (currentMode === null) {
    currentMode = 'random';
    try {
      if (localStorage.getItem(STORAGE_KEY) === 'hand') currentMode = 'hand';
    } catch { /* storage tidak tersedia */ }
  }
  return currentMode;
}

export function setShuffleMode(mode) {
  currentMode = mode === 'hand' ? 'hand' : 'random';
  try {
    localStorage.setItem(STORAGE_KEY, currentMode);
  } catch { /* storage tidak tersedia */ }
  return currentMode;
}

const randInt = (n) => Math.floor(secureRandom() * n);

/** Tumpukan kartu bekas main: campuran set (2-4 kembar), urutan (3-5 sejenis), dan kartu lepas. */
function gatherPile(deck) {
  const pool = shuffleDeck(deck, 1);
  const pile = [];

  while (pool.length > 0) {
    const first = pool.pop();
    pile.push(first);
    const kind = secureRandom();

    if (kind < 0.4) {
      for (let want = 1 + randInt(3); want > 0; want--) {
        const i = pool.findIndex((c) => c.rank === first.rank);
        if (i === -1) break;
        pile.push(...pool.splice(i, 1));
      }
    } else if (kind < 0.75) {
      const want = 2 + randInt(3);
      for (let step = 1; step <= want; step++) {
        const i = pool.findIndex((c) => c.suit === first.suit && c.rank === first.rank + step);
        if (i === -1) break;
        pile.push(...pool.splice(i, 1));
      }
    }
  }
  return pile;
}

/** Kocok biasa (overhand): ambil 2-9 lembar dari atas, tumpuk terbalik urutannya. */
function overhand(cards) {
  let out = [];
  for (let i = 0; i < cards.length;) {
    const size = 2 + randInt(8);
    out = [...cards.slice(i, i + size), ...out];
    i += size;
  }
  return out;
}

/** Riffle: belah dua, lalu selipkan bersilang secara tidak sempurna. */
function riffle(cards) {
  let half = 0;
  for (let i = 0; i < cards.length; i++) if (secureRandom() < 0.5) half++;
  const out = [];
  let a = 0;
  let b = half;
  while (a < half || b < cards.length) {
    const leftA = half - a;
    const leftB = cards.length - b;
    out.push(secureRandom() * (leftA + leftB) < leftA ? cards[a++] : cards[b++]);
  }
  return out;
}

/** Potong dek di titik acak. Ini juga yang membuat tiap kursi berpeluang sama. */
function cut(cards) {
  const k = randInt(cards.length);
  return [...cards.slice(k), ...cards.slice(0, k)];
}

/**
 * Susun ulang dek agar pembagian satu-satu oleh engine menghasilkan
 * tangan yang sama dengan pembagian per paket.
 */
function arrangeForPacketDeal(cards, playerCount, dealtCount, packetSize) {
  const out = [...cards];
  const nextSlot = Array.from({ length: playerCount }, (_, seat) => seat);
  let source = 0;
  for (let seat = 0; source < dealtCount; seat = (seat + 1) % playerCount) {
    for (let k = 0; k < packetSize && nextSlot[seat] < dealtCount; k++) {
      out[nextSlot[seat]] = cards[source++];
      nextSlot[seat] += playerCount;
    }
  }
  return out;
}

/**
 * Kocok dek sesuai mode aktif. Hasilnya siap dibagikan satu-satu memutar dari indeks 0.
 * @param {Array<Object>} deck
 * @param {number} playerCount
 * @param {number} [handSize] kartu per pemain; kosongkan bila dek dibagi habis
 */
export function shuffleForDeal(deck, playerCount, handSize) {
  if (getShuffleMode() !== 'hand') return shuffleDeck(deck);

  const cards = cut(riffle(overhand(overhand(gatherPile(deck)))));
  const dealtCount = handSize ? Math.min(handSize * playerCount, cards.length) : cards.length;
  // Tangan kecil (mis. 41: 4 kartu) dibagi per 2, selain itu per 4
  const packetSize = Math.min(4, Math.ceil(dealtCount / playerCount / 2));
  return arrangeForPacketDeal(cards, playerCount, dealtCount, packetSize);
}
