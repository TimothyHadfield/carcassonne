// The same rules and the same Hard computer as js/engine.js + js/ai.js, on flat number arrays, so that practice games and
// look-ahead are cheap. Base game, 2-5 players, farmers, 3rd-edition farms, 2-tile city = 4, with or without The River.
// The River: its tiles are played first and only at the river's open end (rc = that square, rf = the side it enters from,
// rt = the last bend). Everybody knows that the next tile is a river tile while there are any, and the lake comes last.
// tests/net.test.js replays whole site games through both and compares every score and every move value.
//
// What a player may know is exactly what a State holds: the board, scores, meeples, the tile in hand and HOW MANY of each
// tile are left. The order of the bag is never in a State; it lives in the game driver (deal/nextTile) only.
'use strict';
const T = require('../../js/tiles.js'), E = require('../../js/engine.js');
const TYPES = T.TYPES, NL = TYPES.findIndex((t) => t.set !== 'base'), NT = TYPES.findIndex((t) => t.set === 'ic'), LAKE = T.LAKE;   // land tiles come first, then the river's
const W = 150, CENTER = 75 * W + 75, D = [-W, 1, W, -1], N8 = [-W - 1, -W, -W + 1, -1, 1, W - 1, W, W + 1];
const MAXN = 5, MAXT = 90, MAXG = MAXT * 9;
const CITY = 1, ROAD = 2, FIELD = 3, CLOISTER = 4, RIVER = 5, KIND = { city: 1, road: 2, field: 3, cloister: 4, river: 5 };
// group: 0 parent, 1 type, 2 open, 3 shields, 4 done, 5 tiles, 6-10 meeples, 11-14 tile bits, 15-18 city bits (fields), 19 square
const Q = 20, GM = 6, GT = 11, GC = 15;
const TS = 14;   // tile: 0 type, 1 turn, 2 square, 3 monk (player + 1), 4.. group of each feature
const SC = { F: 1, R: 2, C: 3, I: 4 };

// --- tile tables
const ROT = [], ONCE = new Uint8Array(NT), FIT = new Uint8Array(NT * 256), FITU = new Uint8Array(NT * 256);
for (let t = 0; t < NT; t++) {
  const seen = new Set(); let uniq = 0;
  for (let r = 0; r < 4; r++) {
    const R = TYPES[t].rot[r], nf = R.feats.length;
    const o = { nf, side: R.side.map((s) => SC[s]), pf: Uint8Array.from(R.portFeat), type: R.feats.map((f) => KIND[f.type]), ns: R.feats.map((f) => f.sides.length), sh: R.feats.map((f) => f.shield), adj: R.feats.map((f) => f.adj.slice()), riv: t < NL ? null : R.feats.find((f) => f.type === 'river').sides };
    ROT.push(o);
    // a turn that gives the very same tile again (straight road, monastery...) is the same move
    const sig = o.type.map((ty, i) => ty + ':' + R.feats[i].ports.slice().sort((a, b) => a - b) + ':' + o.sh[i] + ':' + o.adj[i].map((a) => R.feats[a].ports.slice().sort((x, y) => x - y)).sort()).sort().join('|');
    if (!seen.has(sig)) { seen.add(sig); uniq |= 1 << r; }
    if (t < NL) for (let code = 0; code < 256; code++) {
      let ok = code > 0;
      for (let s = 0; s < 4; s++) { const c = (code >> (2 * s)) & 3; if (c && c !== o.side[s]) ok = false; }
      if (ok) FIT[t * 256 + code] |= 1 << r;
    }
  }
  for (let code = 0; code < 256; code++) FITU[t * 256 + code] = FIT[t * 256 + code] & uniq;
  ONCE[t] = uniq;
}
const pop = (x) => { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return Math.imul((x + (x >>> 4)) & 0x0F0F0F0F, 0x01010101) >>> 24; };

class State {
  constructor(n) {
    this.n = n; this.cell = new Int16Array(W * W);   // tile number + 1, or -(place in the frontier + 1)
    this.F = new Int32Array(200); this.Fc = new Uint8Array(200); this.nF = 0;
    this.T = new Int32Array(MAXT * TS); this.nT = 0; this.G = new Int32Array(MAXG * Q); this.nG = 0;
    this.CS = new Int16Array(128); this.nC = 0;
    this.left = new Uint8Array(NT); this.leftN = 0;
    this.score = new Int32Array(MAXN); this.meeples = new Int32Array(MAXN); this.turn = 0; this.cur = -1; this.over = false; this.moves = 0;
    this.rc = 0; this.rf = 0; this.rt = 0; this.rv = 0;   // rv: river tiles left, the lake included
  }
  copy(s) {
    // the map: only the squares in use change, so clear mine and write theirs
    const c = this.cell;
    for (let i = 0; i < this.nT; i++) c[this.T[i * TS + 2]] = 0;
    for (let i = 0; i < this.nF; i++) c[this.F[i]] = 0;
    const tn = s.nT * TS, gn = s.nG * Q;
    if (tn > 200) this.T.set(s.T.subarray(0, tn)); else for (let i = 0; i < tn; i++) this.T[i] = s.T[i];
    this.G.set(s.G.subarray(0, gn));
    for (let i = 0; i < s.nT; i++) c[s.T[i * TS + 2]] = i + 1;
    for (let i = 0; i < s.nF; i++) { const q = s.F[i]; this.F[i] = q; this.Fc[i] = s.Fc[i]; c[q] = -i - 1; }
    for (let i = 0; i < s.nC; i++) this.CS[i] = s.CS[i];
    this.left.set(s.left); this.leftN = s.leftN;
    for (let i = 0; i < MAXN; i++) { this.score[i] = s.score[i]; this.meeples[i] = s.meeples[i]; }
    this.n = s.n; this.nF = s.nF; this.nT = s.nT; this.nG = s.nG; this.nC = s.nC; this.turn = s.turn; this.cur = s.cur; this.over = s.over; this.moves = s.moves; this.rc = s.rc; this.rf = s.rf; this.rt = s.rt; this.rv = s.rv;
    return this;
  }
  find(g) { const G = this.G; while (G[g * Q] !== g) { const p = G[g * Q]; G[g * Q] = G[p * Q]; g = G[g * Q]; } return g; }
  union(a, b) {
    a = this.find(a); b = this.find(b); if (a === b) return a;
    const G = this.G; if (G[a * Q + 5] < G[b * Q + 5]) { const t = a; a = b; b = t; }
    const A = a * Q, B = b * Q; G[B] = a; G[A + 2] += G[B + 2]; G[A + 3] += G[B + 3];
    for (let i = 0; i < MAXN; i++) G[A + GM + i] += G[B + GM + i];
    let n = 0; for (let i = 0; i < 4; i++) { G[A + GT + i] |= G[B + GT + i]; n += pop(G[A + GT + i]); G[A + GC + i] |= G[B + GC + i]; }
    G[A + 5] = n; return a;
  }
  put(c, t, r, p, fi) {
    const R = ROT[t * 4 + r], id = this.nT++, o = id * TS, A = this.T, G = this.G, cell = this.cell;
    A[o] = t; A[o + 1] = r; A[o + 2] = c; A[o + 3] = 0;
    if (cell[c] < 0) {   // leave the frontier
      const i = -cell[c] - 1, l = --this.nF; if (i !== l) { this.F[i] = this.F[l]; this.Fc[i] = this.Fc[l]; cell[this.F[i]] = -i - 1; }
    }
    cell[c] = id + 1;
    for (let f = 0; f < R.nf; f++) {
      const g = this.nG++, q = g * Q; G.fill(0, q, q + Q); G[q] = g; G[q + 1] = R.type[f]; G[q + 2] = R.ns[f]; G[q + 3] = R.sh[f]; G[q + 19] = c; A[o + 4 + f] = g;
      if (R.type[f] <= ROAD) { G[q + 5] = 1; G[q + GT + (id >> 5)] = 1 << (id & 31); }
      if (R.type[f] === CITY) this.CS[this.nC++] = g;
    }
    for (let f = 0; f < R.nf; f++) if (R.type[f] === FIELD) for (const a of R.adj[f]) {
      const g = A[o + 4 + a]; let k = this.nC - 1; while (this.CS[k] !== g) k--;
      G[A[o + 4 + f] * Q + GC + (k >> 5)] |= 1 << (k & 31);
    }
    for (let s = 0; s < 4; s++) {
      const nc = c + D[s], v = cell[nc], os = (s + 2) & 3;
      if (v > 0) {
        const no = (v - 1) * TS, NR = ROT[A[no] * 4 + A[no + 1]];
        for (let k = 0; k < 3; k++) {
          const fa = R.pf[3 * s + k], g = this.union(A[o + 4 + fa], A[no + 4 + NR.pf[3 * os + 2 - k]]);
          if (k === 1 && R.type[fa] <= ROAD) G[g * Q + 2] -= 2;
        }
      } else {
        let i = -v - 1; if (!v) { i = this.nF++; this.F[i] = nc; this.Fc[i] = 0; cell[nc] = -i - 1; }
        if (R.side[s] < 4) this.Fc[i] |= R.side[s] << (2 * os);   // (the river's open end is rc)
      }
    }
    if (fi >= 0) { G[this.find(A[o + 4 + fi]) * Q + GM + p]++; if (R.type[fi] === CLOISTER) A[o + 3] = p + 1; this.meeples[p]--; }
    return id;
  }
  award(q, pts) {
    const G = this.G; let top = 0; for (let i = 0; i < this.n; i++) if (G[q + GM + i] > top) top = G[q + GM + i];
    if (top && pts) for (let i = 0; i < this.n; i++) if (G[q + GM + i] === top) this.score[i] += pts;
  }
  home(q) { const G = this.G; for (let i = 0; i < this.n; i++) { this.meeples[i] += G[q + GM + i]; G[q + GM + i] = 0; } }
  around(c) { let n = 0; for (let i = 0; i < 8; i++) if (this.cell[c + N8[i]] > 0) n++; return n; }
  // The turns in which river tile t fits at the river's open end, as bits.
  riverFits(t) {
    if (!this.rc) return 0; const code = this.Fc[-this.cell[this.rc] - 1]; let m = 0;
    for (let r = 0; r < 4; r++) {
      const R = ROT[t * 4 + r]; if (!R.riv.includes(this.rf)) continue; let ok = true;
      for (let s = 0; s < 4; s++) { const c = (code >> (2 * s)) & 3; if (c && c !== R.side[s]) ok = false; }
      const out = R.riv.find((s) => s !== this.rf); if (out !== undefined) { const b = bend(this.rf, out); if ((b && b === this.rt) || this.cell[this.rc + D[out]] > 0) ok = false; }
      if (ok) m |= 1 << r;
    }
    return m;
  }
  // Can t be the next tile drawn? River tiles first, then the lake, then the land.
  next(t) { return this.rv === 0 ? t < NL : this.rv > this.left[LAKE] ? t >= NL && t !== LAKE : t === LAKE; }
  // The whole move of the player to act, scoring included, but no new tile drawn (cur = -1, the next player's turn).
  play(c, r, fi) {
    const A = this.T, G = this.G, t = this.cur, id = this.put(c, t, r, this.turn, fi), R = ROT[t * 4 + r];
    if (t >= NL) { const out = R.riv.find((s) => s !== this.rf); if (out === undefined) this.rc = 0; else { this.rt = bend(this.rf, out); this.rc = c + D[out]; this.rf = (out + 2) & 3; } }
    for (let f = 0; f < R.nf; f++) if (R.type[f] <= ROAD) {
      const q = this.find(A[id * TS + 4 + f]) * Q; if (G[q + 4] || G[q + 2]) continue;
      G[q + 4] = 1; this.award(q, R.type[f] === CITY ? 2 * (G[q + 5] + G[q + 3]) : G[q + 5]); this.home(q);
    }
    for (let i = 0; i < 9; i++) {
      const cc = i < 8 ? c + N8[i] : c, v = this.cell[cc]; if (v <= 0) continue;
      const o = (v - 1) * TS, CR = ROT[A[o] * 4 + A[o + 1]]; if (CR.type[0] !== CLOISTER) continue;
      const q = A[o + 4] * Q; if (G[q + 4] || this.around(cc) < 8) continue;
      G[q + 4] = 1; this.award(q, 9); this.home(q); A[o + 3] = 0;
    }
    this.cur = -1; this.moves++; this.turn = (this.turn + 1) % this.n; return this;
  }
  fitsSomewhere(t) { if (t >= NL) return this.riverFits(t) !== 0; const b = t * 256; for (let i = 0; i < this.nF; i++) if (FIT[b + this.Fc[i]] && this.F[i] !== this.rc) return true; return false; }
  // Tile t was drawn: it leaves the bag. False = it fits nowhere and is set aside (draw again).
  draw(t) { this.left[t]--; this.leftN--; if (t >= NL) this.rv--; if (!this.fitsSomewhere(t)) return false; this.cur = t; return true; }
  finish() {
    if (this.over) return this; this.over = true; const G = this.G;
    for (let g = 0; g < this.nG; g++) {
      const q = g * Q; if (G[q] !== g || G[q + 4]) continue;
      if (G[q + 1] === RIVER) continue;
      if (G[q + 1] === CITY) this.award(q, G[q + 5] + G[q + 3]); else if (G[q + 1] === ROAD) this.award(q, G[q + 5]);
      else if (G[q + 1] === CLOISTER) this.award(q, 1 + this.around(G[q + 19])); else this.award(q, 3 * this.farmCities(q, 1));
    }
    return this;
  }
  // how many different cities a farm touches: finished (1) or not (0)
  farmCities(q, done) {
    const G = this.G; stamp++; let n = 0;
    for (let w = 0; w < 4; w++) { let b = G[q + GC + w]; while (b) { const k = 31 - Math.clz32(b & -b); b &= b - 1; const g = this.find(this.CS[w * 32 + k]); if (mark[g] !== stamp) { mark[g] = stamp; if (G[g * Q + 4] === done) n++; } } }
    return n;
  }
}
const bend = (from, out) => { const head = (from + 2) & 3; return out === head ? 0 : out === ((head + 1) & 3) ? 1 : -1; };
const mark = new Int32Array(MAXG); let stamp = 0;

// --- games. A Game owns the bag's order; a player is only ever handed game.S.
// rules: '' or 'river'; RULES in the environment sets it for a whole run.
const RULES = process.env.RULES || '';
function deal(n, seed, first, rules) {
  const river = (rules === undefined ? RULES : rules) === 'river', S = new State(n), st = E.newGame({ players: n, seed, first: first || 0, river }), bag = st.bag.slice(); bag.push(st.cur, ...st.discards.slice().reverse());
  for (const t of bag) { S.left[t]++; S.leftN++; if (t >= NL) S.rv++; }
  S.meeples.fill(7, 0, n); S.turn = st.turn; S.put(CENTER, river ? T.SPRING : T.START, 0, -1, -1); if (river) { S.rc = CENTER + 1; S.rf = 3; }
  const g = { S, bag }; nextTile(g); return g;
}
function nextTile(g) { const { S, bag } = g; while (bag.length) if (S.draw(bag.pop())) return S; return S.finish(); }
// From a site game: copies the board by replaying the tiles on it, and the bag as counts.
// Anything hidden (the order) is dropped right here.
const opened = (o) => o.players >= 2 && o.players <= MAXN && o.farmers && o.smallCity === 4 && o.farm === '3rd' && !o.ic && !o.tb && !(o.hand > 1);
function fromSite(st) {
  if (!opened(st.opts)) return null;
  const S = new State(st.n); let order = Object.keys(st.board);   // a site board keeps the order the tiles were laid in
  for (const k of order) { const [x, y] = k.split(',').map(Number), b = st.board[k]; S.put(CENTER + y * W + x, b.t, b.r, b.m ? b.m[0] : -1, b.m ? b.m[1] : -1); }
  // finished features are marked done; their meeples are home already
  for (let g = 0; g < S.nG; g++) { const q = g * Q; if (S.G[q] !== g) continue; if (S.G[q + 1] <= ROAD && !S.G[q + 2]) S.G[q + 4] = 1; if (S.G[q + 1] === CLOISTER && S.around(S.G[q + 19]) === 8) S.G[q + 4] = 1; }
  for (let i = 0; i < st.bag.length; i++) { S.left[st.bag[i]]++; S.leftN++; if (st.bag[i] >= NL) S.rv++; }
  if (st.river) { S.rc = CENTER + st.river.y * W + st.river.x; S.rf = st.river.from; S.rt = st.river.turn; }
  for (let i = 0; i < st.n; i++) { S.score[i] = st.scores[i]; S.meeples[i] = st.meeples[i]; }
  S.turn = st.turn; S.cur = st.cur; S.over = st.over; S.moves = st.moves; return S;
}
const xy = (c) => ({ x: (c % W) - 75, y: Math.floor(c / W) - 75 });

// --- today's Hard: the numbers of js/ai.js evaluate(st, p, ..., 'hard')
const POW_C = [], POW_R = []; for (let i = 0; i < 200; i++) { POW_C.push(Math.pow(0.58, i - 1) * 0.85); POW_R.push(Math.pow(0.72, i - 1) * 0.85); }
const pDone = (type, open, left) => (open <= 0 ? 1 : left <= 0 ? 0 : (type === CITY ? POW_C : POW_R)[open] * Math.min(1, left / (open * 4)));
function monkEV(nb, left) { const miss = 8 - nb; if (!miss) return 9; const pc = Math.max(0, 1 - miss * 0.085) * Math.min(1, left / (miss * 3)); return pc * 9 + (1 - pc) * (1 + nb); }
function featEV(type, tiles, sh, open, left) {
  if (type === ROAD) { if (!open) return tiles; const pc = pDone(ROAD, open, left); return pc * (tiles + 0.6 * open) + (1 - pc) * tiles; }
  if (!open) return 2 * tiles + 2 * sh;
  const pc = pDone(CITY, open, left); return pc * (2 * (tiles + 0.6 * open) + 2 * sh) + (1 - pc) * (tiles + sh);
}
function relAt(M, o, n, p, ev) {
  let top = 0; for (let i = 0; i < n; i++) if (M[o + i] > top) top = M[o + i];
  if (!top) return 0; let k = 0; for (let i = 0; i < n; i++) if (M[o + i] === top) k++;
  return M[o + p] === top ? ev - (k - 1) * ev / (n - 1) : -k * ev / (n - 1);
}
const scarce = (have) => (have <= 1 ? 2.2 : have <= 3 ? 1.5 : 1);

// Every legal move. MV.c/r/f/v are arrays filled up to the returned count; f = -1: no meeple.
// all = true lists equal moves as often as the site does (needed to choose exactly as Hard does); otherwise each once.
class Moves { constructor() { this.c = new Int32Array(4000); this.r = new Int8Array(4000); this.f = new Int8Array(4000); this.v = new Float64Array(4000); this.n = 0; } }
const par = new Int8Array(12), conn = new Int8Array(12), lg = new Int32Array(16), lf = new Int8Array(16), cT = new Int32Array(12), cO = new Int32Array(12), cS = new Int32Array(12), cM = new Int32Array(12 * MAXN), opt = new Float64Array(12);
const top12 = (i) => { while (par[i] !== i) i = par[i]; return i; };
const gmark = new Int32Array(MAXG), gown = new Int8Array(MAXG); let gs = 0;
function rank(S, MV, all) {
  const { G, T: A, cell, n } = S, p = S.turn, t = S.cur, left = S.leftN, have = S.meeples[p], mc = (0.6 + 2.4 * left / 71) * scarce(have), tab = all ? FIT : FITU, rm = t < NL ? 0 : S.riverFits(t) & (all ? 15 : ONCE[t]);
  let m = 0;
  for (let i = 0; i < S.nF; i++) {
    const c = S.F[i], mask = t < NL ? (c === S.rc ? 0 : tab[t * 256 + S.Fc[i]]) : c === S.rc ? rm : 0; if (!mask) continue;
    // neighbouring monasteries gain a tile, whatever the turn
    let around = 0;
    for (let k = 0; k < 8; k++) {
      const v = cell[c + N8[k]]; if (v <= 0) continue; const own = A[(v - 1) * TS + 3]; if (!own) continue;
      const nb = S.around(c + N8[k]), gain = (nb + 1 === 8 ? 9 : monkEV(nb + 1, left - 1)) - monkEV(nb, left);
      if (own - 1 === p) around += gain + (nb + 1 === 8 ? mc * 0.5 : 0); else around -= gain / Math.max(1, n - 1);
    }
    for (let r = 0; r < 4; r++) {
      if (!(mask >> r & 1)) continue;
      const R = ROT[t * 4 + r], nf = R.nf; let nl = 0; gs++;
      for (let f = 0; f < nf; f++) { par[f] = f; conn[f] = 0; }
      for (let s = 0; s < 4; s++) {
        const v = cell[c + D[s]]; if (v <= 0) continue;
        const no = (v - 1) * TS, NR = ROT[A[no] * 4 + A[no + 1]], os = (s + 2) & 3;
        for (let k = 0; k < 3; k++) {
          const fa = R.pf[3 * s + k], g = S.find(A[no + 4 + NR.pf[3 * os + 2 - k]]);
          if (gmark[g] !== gs) { gmark[g] = gs; gown[g] = fa; lg[nl] = g; lf[nl++] = fa; } else { const a = top12(fa), b = top12(gown[g]); if (a < b) par[b] = a; else par[a] = b; }
          if (k === 1 && R.type[fa] <= ROAD) conn[fa]++;
        }
      }
      for (let f = 0; f < nf; f++) { cT[f] = 1; cO[f] = 0; cS[f] = 0; for (let q = 0; q < n; q++) cM[f * MAXN + q] = 0; }
      for (let f = 0; f < nf; f++) { const o = top12(f); cO[o] += R.ns[f] - 2 * conn[f]; cS[o] += R.sh[f]; }
      for (let j = 0; j < nl; j++) { const o = top12(lf[j]), q = lg[j] * Q; cT[o] += G[q + 5]; cO[o] += G[q + 2]; cS[o] += G[q + 3]; for (let z = 0; z < n; z++) cM[o * MAXN + z] += G[q + GM + z]; }
      let base = 0;
      for (let f = 0; f < nf; f++) {
        opt[f] = NaN; if (par[f] !== f) continue;
        const ty = R.type[f]; if (ty === RIVER) continue; let any = 0; for (let z = 0; z < n; z++) any += cM[f * MAXN + z];
        if (ty === CLOISTER) { opt[f] = monkEV(S.around(c), left - 1); continue; }
        if (ty <= ROAD) {
          const ev = featEV(ty, cT[f], cS[f], cO[f], left - 1);
          if (!any) { opt[f] = ev + (cO[f] === 0 ? 1.5 * mc : 0); continue; }
          let before = 0;
          for (let j = 0; j < nl; j++) if (top12(lf[j]) === f) { const q = lg[j] * Q; before += relAt(G, q + GM, n, p, featEV(ty, G[q + 5], G[q + 3], G[q + 2], left)); }
          base += relAt(cM, f * MAXN, n, p, ev) - before; if (cO[f] === 0) base += cM[f * MAXN + p] * mc * 0.5;
          continue;
        }
        // a farm: what the cities it touches are likely to pay
        let before = 0, s = 0; const st0 = ++stamp;
        for (let j = 0; j < nl; j++) if (top12(lf[j]) === f) {
          const q = lg[j] * Q, one = any ? ++stamp : 0; let e = 0;
          for (let w = 0; w < 4; w++) {
            let b = G[q + GC + w];
            while (b) {
              const k = 31 - Math.clz32(b & -b); b &= b - 1; const g = S.find(S.CS[w * 32 + k]), gq = g * Q;
              if (any && mark2[g] !== one) { mark2[g] = one; e += G[gq + 4] ? 1 : pDone(CITY, G[gq + 2], left - 1) * 0.9; }   // (the site counts one tile fewer for farms)
              if (mark[g] !== st0) { mark[g] = st0; s += G[gq + 4] ? 1 : pDone(CITY, G[gq + 2], left - 2) * 0.9; }
            }
          }
          if (any) before += relAt(G, q + GM, n, p, 3 * e);
        }
        let seen = 0;
        for (let f2 = f; f2 < nf; f2++) if (top12(f2) === f) for (const a of R.adj[f2]) { if (seen >> a & 1) continue; seen |= 1 << a; const o = cO[top12(a)]; s += o === 0 ? 1 : pDone(CITY, o, left - 2) * 0.9; }
        if (any) base += relAt(cM, f * MAXN, n, p, 3 * s) - before; else opt[f] = 3 * s - mc * 0.6;
      }
      base += around;
      MV.c[m] = c; MV.r[m] = r; MV.f[m] = -1; MV.v[m++] = base;
      if (have > 0) for (let f = 0; f < nf; f++) { const o = top12(f); if ((all || o === f) && opt[o] === opt[o]) { MV.c[m] = c; MV.r[m] = r; MV.f[m] = f; MV.v[m++] = base + opt[o] - mc; } }
    }
  }
  return (MV.n = m);
}
const mark2 = new Int32Array(MAXG);
// Hard's choice: any move within 0.35 of the best, the closer the likelier (as AI.choose).
const NEAR = 0.35, HM = new Moves();
function hardIndex(S, MV, rand, all) {
  const m = rank(S, MV, all); let hi = -Infinity, sum = 0; for (let i = 0; i < m; i++) if (MV.v[i] > hi) hi = MV.v[i];
  for (let i = 0; i < m; i++) if (MV.v[i] >= hi - NEAR) sum += Math.exp((MV.v[i] - hi) / (NEAR / 2));
  let x = rand() * sum, last = 0;
  for (let i = 0; i < m; i++) if (MV.v[i] >= hi - NEAR) { last = i; x -= Math.exp((MV.v[i] - hi) / (NEAR / 2)); if (x <= 0) break; }
  return last;
}
const mv = (M, i) => ({ c: M.c[i], r: M.r[i], f: M.f[i] });
const hard = (S, rand) => mv(HM, hardIndex(S, HM, rand, true));   // the opponent in every match: exactly the site's Hard

module.exports = { RULES, NL, LAKE, RIVER, State, Moves, deal, nextTile, fromSite, xy, rank, hardIndex, hard, mv, opened, pDone, featEV, monkEV, rng: E.rng, ROT, FIT, FITU, TYPES, NT, W, CENTER, D, N8, Q, GM, GT, GC, TS, MAXN, MAXG, CITY, ROAD, FIELD, CLOISTER };
