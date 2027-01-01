import assert from 'node:assert/strict';
import { setShuffleMode } from './shuffleMode.js';
import { initGame } from './gameEngine.js';
import { initGame41 } from '../games/game41/engine/engine41.js';
import { initBigTwo } from '../games/bigtwo/engine/bigtwoEngine.js';
import { initJengkes } from '../games/jengkes/engine/jengkesEngine.js';

const roster = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, isHuman: true }));

const games = [
  { name: 'sevens', init: initGame, counts: [2, 3, 4, 5, 6], rest: (s) => s.playedCards },
  { name: '41', init: initGame41, counts: [2, 3, 4, 5, 6], rest: (s) => [...s.drawPile, ...s.discardPile] },
  { name: 'bigtwo', init: initBigTwo, counts: [2, 3, 4, 5, 6], rest: () => [] },
  { name: 'bigtwo double', init: initBigTwo, counts: [5, 6], cfg: { deckMode: 'double' }, size: 104, rest: () => [] },
  { name: 'jengkes', init: initJengkes, counts: [2, 3, 4, 5, 6, 7], rest: (s) => [...s.deck, ...s.discardPile.map((d) => d.card)] },
];

// 1. Tidak ada kartu hilang/dobel dan jumlah kartu per tangan rata, di kedua mode
for (const mode of ['random', 'hand']) {
  setShuffleMode(mode);
  for (const g of games) {
    for (const n of g.counts) {
      for (let t = 0; t < 50; t++) {
        const s = g.init({ ...g.cfg, playerCount: n }, roster(n));
        const hands = Object.values(s.hands);
        const ids = [...hands.flat(), ...g.rest(s)].map((c) => c.id);
        const expected = g.size || (g.name === 'jengkes' && n >= 5 ? 104 : 52);
        assert.equal(ids.length, expected, `${mode} ${g.name} ${n}p: jumlah kartu`);
        assert.equal(new Set(ids).size, expected, `${mode} ${g.name} ${n}p: kartu dobel`);
        const sizes = hands.map((h) => h.length);
        assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1, `${mode} ${g.name} ${n}p: tangan tidak rata`);
      }
    }
  }
}

// 2. Kocokan tangan: kursi tetap adil, tapi bom lebih sering daripada acak penuh
const ROUNDS = 8000;
const stats = (mode) => {
  setShuffleMode(mode);
  const high = [0, 0, 0, 0];
  const bombs = [0, 0, 0, 0];
  for (let t = 0; t < ROUNDS; t++) {
    Object.values(initBigTwo({ playerCount: 4 }, roster(4)).hands).forEach((hand, seat) => {
      const ranks = {};
      for (const c of hand) {
        ranks[c.rank] = (ranks[c.rank] || 0) + 1;
        if ([1, 2, 12, 13].includes(c.rank)) high[seat]++;
      }
      if (Object.values(ranks).includes(4)) bombs[seat]++;
    });
  }
  return { high: high.map((x) => x / ROUNDS), bombPct: bombs.map((x) => (x / ROUNDS) * 100) };
};
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const random = stats('random');
const hand = stats('hand');
console.log({ random, hand });
for (const s of [random, hand]) s.high.forEach((h) => assert.ok(Math.abs(h - 4) < 0.12, `kursi tidak adil: ${h}`));
assert.ok(avg(hand.bombPct) > avg(random.bombPct) * 1.4, 'kocokan tangan harus lebih ekstrem');

console.log('--- SHUFFLE MODE TESTS PASSED ---');
