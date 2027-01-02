// The network and the players built on it.
//   every open feature -> a small net of its own kind (city, road, farm, monastery) -> added up per kind
//   sums + table numbers -> one hidden layer -> (1) expected points still to gain on the rival, (2) chance to win
// `value` is the win chance plus the expected final margin / 100: the same yardstick as the look-ahead in search.js.
'use strict';
const X = require('./fast.js'), C = require('./encode.js');
const { FX, GX, KINDS, LIST } = C;
const MARGIN = 20;   // the net's points output is in units of 20 points

// Where each block of weights sits in one long list.
function layout(h1, h2, h3) {
  const P = KINDS * h2 + GX; let o = 0; const at = (n) => { const v = o; o += n; return v; };
  return { h1, h2, h3, P, w1: at(KINDS * FX * h1), w2: at(KINDS * h1 * h2), b2: at(KINDS * h2), w3: at(P * h3), b3: at(h3), w4: at(h3 * 2), b4: at(2), skip: at(P * 2), size: o };
}
const MEMO = 4096;
class Net {
  constructor(f) {   // f: { h1, h2, h3, w } with w a plain list or Float32Array
    this.L = layout(f.h1, f.h2, f.h3); this.w = Float32Array.from(f.w); if (this.w.length !== this.L.size) throw new Error('weights do not match the size');
    this.x = new Float32Array(FX); this.a1 = new Float32Array(f.h1); this.p = new Float32Array(this.L.P); this.h = new Float32Array(f.h3); this.t = new Float32Array(GX);
    this.a = new Int32Array(LIST); this.b = new Int32Array(LIST); this.g = new Int32Array(C.TAB);
    this.memo = new Map(); this.out = new Float32Array(MEMO * (f.h2 + 2)); this.points = 0; this.win = 0;
  }
  fresh() { this.memo.clear(); C.newBag(); }   // once per decision: tiles left are the same for all its moves
  feature(a, b, left) {
    const { L, w, x, a1, out } = this, key = a * 4194304 + b; let s = this.memo.get(key); if (s !== undefined) return s;
    if (this.memo.size >= MEMO) this.memo.clear(); s = this.memo.size * (L.h2 + 2); this.memo.set(key, s);
    x.fill(0); const ty = C.expand(a, b, left, x), h1 = L.h1, h2 = L.h2; a1.fill(0);
    for (let i = 0; i < FX; i++) { const v = x[i]; if (v === 0) continue; const o = L.w1 + (ty * FX + i) * h1; for (let j = 0; j < h1; j++) a1[j] += v * w[o + j]; }
    for (let j = 0; j < h2; j++) out[s + j] = w[L.b2 + ty * h2 + j];
    for (let i = 0; i < h1; i++) { const v = a1[i]; if (v <= 0) continue; const o = L.w2 + (ty * h1 + i) * h2; for (let j = 0; j < h2; j++) out[s + j] += v * w[o + j]; }
    for (let j = 0; j < h2; j++) if (out[s + j] < 0) out[s + j] = 0;
    out[s + h2] = ty; out[s + h2 + 1] = x[36]; return s;
  }
  run(a, b, k, g) {
    const { L, w, p, h, out } = this, h2 = L.h2; p.fill(0); let ev = 0;
    for (let i = 0; i < k; i++) { const s = this.feature(a[i], b[i], g[2]), o = out[s + h2] * h2; for (let j = 0; j < h2; j++) p[o + j] += out[s + j]; ev += out[s + h2 + 1]; }
    C.table(g, ev, this.t); p.set(this.t, KINDS * h2);
    for (let j = 0; j < L.h3; j++) h[j] = w[L.b3 + j]; let y0 = w[L.b4], y1 = w[L.b4 + 1];
    for (let i = 0; i < L.P; i++) { const v = p[i]; if (v === 0) continue; const o = L.w3 + i * L.h3; for (let j = 0; j < L.h3; j++) h[j] += v * w[o + j]; y0 += v * w[L.skip + 2 * i]; y1 += v * w[L.skip + 2 * i + 1]; }
    for (let j = 0; j < L.h3; j++) if (h[j] > 0) { y0 += h[j] * w[L.w4 + 2 * j]; y1 += h[j] * w[L.w4 + 2 * j + 1]; }
    this.points = y0; this.win = 1 / (1 + Math.exp(-y1)); return this;
  }
  // The position right after p's move, from p's side.
  value(S, p) {
    if (S.leftN === 0 && S.cur < 0) { END.copy(S).finish(); return worth(END, p); }   // nothing left to draw: count it
    const k = C.describe(S, p, this.a, this.b, this.g); this.run(this.a, this.b, k, this.g); return this.win + (this.points * MARGIN + this.g[0] - this.g[1]) / 100;
  }
}
const END = new X.State(2);
const { worth, shuffled, best } = require('./search.js');

const A = new X.State(2), M1 = new X.Moves();
// Every legal move with the net's value, best first.
function rankNet(net, S) {
  const n = X.rank(S, M1, false), p = S.turn, L = []; net.fresh();
  for (let i = 0; i < n; i++) { A.copy(S).play(M1.c[i], M1.r[i], M1.f[i]); L.push({ c: M1.c[i], r: M1.r[i], f: M1.f[i], v: net.value(A, p), hv: M1.v[i] }); }
  return L.sort((a, b) => b.v - a.v);
}
const net1 = (net) => (S) => rankNet(net, S)[0];
// One move deeper (2 players): my k best moves, every tile the rival could draw, and the rival's best of the j answers
// Hard likes most, both judged by the net.
const B1 = new X.State(2), B2 = new X.State(2), M2 = new X.Moves();
function net2(net, k, j) {
  return (S) => {
    const L = rankNet(net, S).slice(0, k); if (L.length === 1 || S.n !== 2 || !S.leftN) return L[0]; let lo = Infinity, pick = L[0];
    for (const m of L) {
      B1.copy(S).play(m.c, m.r, m.f); let sum = 0, w = 0;
      for (let t = 0; t < X.NT; t++) {
        const many = B1.left[t]; if (!many || !B1.next(t) || !B1.fitsSomewhere(t)) continue;
        const rv = B1.rv; B1.left[t]--; B1.leftN--; if (t >= X.NL) B1.rv--; B1.cur = t; const n = X.rank(B1, M2, false), ix = []; for (let i = 0; i < n; i++) ix.push(i);
        ix.sort((x, y) => M2.v[y] - M2.v[x]); net.fresh(); let b = -Infinity;
        for (let i = 0; i < n && i < j; i++) { const q = ix[i]; B2.copy(B1).play(M2.c[q], M2.r[q], M2.f[q]); const v = net.value(B2, B1.turn); if (v > b) b = v; }
        B1.left[t]++; B1.leftN++; B1.rv = rv; B1.cur = -1; sum += many * b; w += many;
      }
      if (!w) continue; if (sum / w < lo) { lo = sum / w; pick = m; }
    }
    return pick;
  };
}
// Look-ahead with the net as judge (2 players): each of my k best moves is played on for d moves with both sides on Hard,
// then the net says how it stands. The games are spread as in search.js halving: k moves get `first` games, the better half
// twice as many more, and so on.
// The judge WITHOUT any training: the score as it stands plus Hard's own estimate of every open feature, turned into a win
// chance with a spread that shrinks as the tiles run out (20 points at the start; the constants are guesses, never tuned).
// It answers the same question as a Net, so `cut` with it shows what the look-ahead gives by itself.
class HardJudge {
  constructor() { this.a = new Int32Array(LIST); this.b = new Int32Array(LIST); this.g = new Int32Array(C.TAB); this.x = new Float32Array(FX); }
  fresh() { C.newBag(); }
  value(S, p) {
    if (S.leftN === 0 && S.cur < 0) { END.copy(S).finish(); return worth(END, p); }
    const k = C.describe(S, p, this.a, this.b, this.g); let m = this.g[0] - this.g[1];
    for (let i = 0; i < k; i++) { this.x.fill(0); C.expand(this.a[i], this.b[i], this.g[2], this.x); m += 10 * this.x[36]; }
    return 1 / (1 + Math.exp(-m / (1 + 10 * Math.sqrt(this.g[2] / 71)))) + m / 100;
  }
}
const C2 = new X.State(2), M3 = new X.Moves(), CG = { S: C2, bag: null };
function cut(net, k, first, d) {
  return (S, rand) => {
    const p = S.turn; let L = (net instanceof Net ? rankNet(net, S).slice(0, k) : best(S, k)).map((m) => ({ m, s: 0 })), n = first;
    while (L.length > 1) {
      for (let g = 0; g < n; g++) {
        const bag = shuffled(S, rand);
        for (const q of L) {
          C2.copy(S).play(q.m.c, q.m.r, q.m.f); CG.bag = bag.slice(); let who = p;
          for (let i = 0; i < d; i++) { X.nextTile(CG); if (C2.over) break; who = C2.turn; const j = X.hardIndex(C2, M3, rand, false); C2.play(M3.c[j], M3.r[j], M3.f[j]); }
          if (C2.over) q.s += worth(C2, p); else { net.fresh(); const v = net.value(C2, who); q.s += who === p ? v : 1 - v; }
        }
      }
      L.sort((a, b) => b.s - a.s); L = L.slice(0, Math.ceil(L.length / 2)); n *= 2;
    }
    return L[0].m;
  };
}
// A net from before the river's two table numbers gets them with weight 0: it plays the base game exactly as it did.
const OLD_GX = 23;
function widen(f) {
  const L = layout(f.h1, f.h2, f.h3), gone = GX - OLD_GX; if (f.w.length !== L.size - gone * (f.h3 + 2)) return f;
  const at = L.w3 + L.P * f.h3 - gone * f.h3, zero = (n) => new Array(n).fill(0), w = Array.from(f.w); return { ...f, w: [...w.slice(0, at), ...zero(gone * f.h3), ...w.slice(at), ...zero(gone * 2)] };
}
const read = (file) => widen(JSON.parse(require('fs').readFileSync(file, 'utf8')));
const load = (file) => new Net(read(file));
const save = (net, info) => JSON.stringify({ h1: net.L.h1, h2: net.L.h2, h3: net.L.h3, info, w: Array.from(net.w, (v) => +v.toPrecision(6)) });
module.exports = { Net, HardJudge, layout, rankNet, net1, net2, cut, load, read, widen, save, MARGIN };
