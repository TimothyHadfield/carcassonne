// Arena: the new Hard computer (js/ai.js) against the frozen baseline
// (tests/baseline-ai.js, Hard as of 2026-12-01), real engine, seeded.
// Two-player: seats alternate, same seed played both ways round.
// Multi-player: one new vs (n-1) baseline, new seat rotating.
// Prints win rate and average score margin with 95% intervals.
// Usage: node tests/arena.js [games] [players]   OPTS='{"river":true,"ic":true}'
// AIA / AIB = paths of the two ai.js files (default new / baseline).
const path = require('path');
const E = require('../js/engine.js');
const A = require(process.env.AIA ? path.resolve(process.env.AIA) : '../js/ai.js');
const B = require(process.env.AIB ? path.resolve(process.env.AIB) : './baseline-ai.js');
const OPTS = Object.assign({ river: true, ic: true }, process.env.OPTS ? JSON.parse(process.env.OPTS) : {});

function game(seatAI, seed) {
  const st = E.newGame(Object.assign({}, OPTS, { players: seatAI.length, seed }));
  const rand = E.rng(seed * 7919 + 1);
  while (!st.over) E.applyMut(st, seatAI[st.turn].choose(st, 'hard', rand));
  return st.scores;
}
const N = +process.argv[2] || 200, P = +process.argv[3] || 2;
let win = 0, margins = [];
const t0 = Date.now();
for (let i = 0; i < N; i++) {
  const me = i % P, seats = [];
  for (let s = 0; s < P; s++) seats.push(s === me ? A : B);
  const s = game(seats, 1000 + Math.floor(i / P));
  const others = s.filter((_, k) => k !== me), top = Math.max(...others);
  win += s[me] > top ? 1 : s[me] === top ? 1 / (1 + others.filter((v) => v === top).length) : 0;
  margins.push(s[me] - others.reduce((a, b) => a + b, 0) / others.length);
}
const mean = margins.reduce((a, b) => a + b, 0) / N;
const sd = Math.sqrt(margins.reduce((a, b) => a + (b - mean) ** 2, 0) / (N - 1));
const wr = win / N, wci = 1.96 * Math.sqrt(wr * (1 - wr) / N);
console.log(`${P}p ${N} games ${JSON.stringify(OPTS)}: new wins ${(100 * wr).toFixed(1)}% ±${(100 * wci).toFixed(1)} (fair ${(100 / P).toFixed(0)}%), margin ${mean.toFixed(2)} ±${(1.96 * sd / Math.sqrt(N)).toFixed(2)} pts, ${((Date.now() - t0) / 1000).toFixed(0)}s`);
