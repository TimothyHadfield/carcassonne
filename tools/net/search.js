// Looking ahead with today's Hard evaluation, no training.
//   look2: for each of my best moves, every tile the next player could draw (by how many are left) and their best answer
//   roll : play my best moves out to the end with both sides on Hard, with freshly shuffled bags (the same for every move)
// Both only read the State: counts of the tiles left, never an order.
'use strict';
const X = require('./fast.js');

// My k best moves by Hard's own numbers, best first.
const TOP = new X.Moves();
function best(S, k) {
  const m = X.rank(S, TOP, false), ix = []; for (let i = 0; i < m; i++) ix.push(i);
  ix.sort((a, b) => TOP.v[b] - TOP.v[a]); return ix.slice(0, k).map((i) => ({ c: TOP.c[i], r: TOP.r[i], f: TOP.f[i], v: TOP.v[i] }));
}
const A = new X.State(2), B = new X.State(2), R = new X.Moves();
function look2(k) {
  return (S) => {
    const L = best(S, k); let hi = -Infinity, pick = L[0];
    for (const m of L) {
      A.copy(S).play(m.c, m.r, m.f); let sum = 0, w = 0;
      for (let t = 0; t < X.NT; t++) {
        if (!A.left[t] || !A.next(t) || !A.fitsSomewhere(t)) continue; const k2 = A.left[t];
        A.cur = t; A.leftN--; const n = X.rank(A, R, false); A.leftN++; A.cur = -1;
        let b = -Infinity; for (let i = 0; i < n; i++) if (R.v[i] > b) b = R.v[i];
        sum += k2 * b; w += k2;
      }
      const q = m.v - (w ? sum / w / (S.n - 1) : 0); if (q > hi) { hi = q; pick = m; }
    }
    return pick;
  };
}
// A new random order of the tiles that are left; the last one is drawn first, so the river lies on top, the lake under it.
function shuffled(S, rand) {
  const mix = (b) => { for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)), x = b[i]; b[i] = b[j]; b[j] = x; } return b; };
  const b = []; for (let t = 0; t < X.NL; t++) for (let i = 0; i < S.left[t]; i++) b.push(t); mix(b); if (!S.rv) return b;
  const r = []; for (let t = X.NL; t < X.NT; t++) if (t !== X.LAKE) for (let i = 0; i < S.left[t]; i++) r.push(t);
  if (S.left[X.LAKE]) b.push(X.LAKE); return b.concat(mix(r));
}
// How good an end is for player p: the win, plus a little for the margin.
function worth(S, p) { let o = -Infinity; for (let i = 0; i < S.n; i++) if (i !== p && S.score[i] > o) o = S.score[i]; const d = S.score[p] - o; return (d > 0 ? 1 : d === 0 ? 0.5 : 0) + d / 100; }
const G = { S: B, bag: null }, PM = new X.Moves();
function playOut(S, bag, rand) {
  G.S = B.copy(S); G.bag = bag.slice(); X.nextTile(G);
  while (!B.over) { const i = X.hardIndex(B, PM, rand, false); B.play(PM.c[i], PM.r[i], PM.f[i]); X.nextTile(G); }
  return B;
}
function roll(k, games) {
  return (S, rand) => {
    const L = best(S, k); if (L.length === 1) return L[0];
    const sum = L.map(() => 0);
    for (let g = 0; g < games; g++) { const bag = shuffled(S, rand); L.forEach((m, i) => { A.copy(S).play(m.c, m.r, m.f); sum[i] += worth(playOut(A, bag, rand), S.turn); }); }
    let j = 0; for (let i = 1; i < L.length; i++) if (sum[i] > sum[j]) j = i; return L[j];
  };
}
// The same idea with the games spent better: 16 moves get 6 games each, the better half 12 more, then 24, then 48
// (k = 16, first = 6: 384 games a move, as many as roll(8, 48)).
function halving(k, first) {
  return (S, rand) => {
    let L = best(S, k).map((m) => ({ m, s: 0 })), n = first;
    while (L.length > 1) {
      for (let g = 0; g < n; g++) { const bag = shuffled(S, rand); for (const q of L) { A.copy(S).play(q.m.c, q.m.r, q.m.f); q.s += worth(playOut(A, bag, rand), S.turn); } }
      L.sort((a, b) => b.s - a.s); L = L.slice(0, Math.ceil(L.length / 2)); n *= 2;
    }
    return L[0].m;
  };
}
module.exports = { best, look2, roll, halving, shuffled, worth, playOut };
