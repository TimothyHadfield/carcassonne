/* The "Expert" level with 2 players: a small trained network that judges positions. Runs in js/expert-worker.js and in the
 * tests, never in the page. With The River it has other weights of the same shape, trained on from
 * these. With 3-5 players the look-ahead in js/expert-search.js plays instead.
 *
 * It looks at all its moves one move deep, then at the best 12: every tile the rival could draw (by how many are left) and
 * the best of the 16 answers Hard likes most, all judged by the network. No chance in it: same table, same move.
 * It was trained by playing against itself (docs/expert-level.md says how and how strong). Its weights are
 * js/expert-net.bin and js/expert-river.bin; inputs, sizes and weights belong together: change one and it must be trained and measured again.
 */
(function () {
'use strict';
const node = typeof module !== 'undefined' && module.exports;
const X = node ? require('./expert-search.js') : self.CarcExpertSearch;
const { RIVER, NL, Q, GM, GC, TS, CITY, ROAD, FIELD, CLOISTER, MAXG, ROT, FIT, D, N8, NT, W } = X;
const cap = (v, m) => (v > m ? m : v);

// --- what the network sees: every open feature packed into two whole numbers, and 8 numbers about the table. It all comes
// from a State, which has no order of the bag.
const KINDS = 4, FX = 37, GX = 25, LIST = 300, TAB = 8;
const cellOf = new Int32Array(MAXG), holes = new Int32Array(MAXG), minF = new Int32Array(MAXG), sumF = new Int32Array(MAXG), sOpp = new Int32Array(MAXG), sMe = new Int32Array(MAXG), sFree = new Int32Array(MAXG), cm = new Int32Array(MAXG);
const fits = new Int16Array(256), here = new Int32Array(16); let cstamp = 0, kstamp = 0;
// how many of the tiles left fit a hole with these sides; forgotten whenever the tiles left change (Net.fresh)
function fitCount(S, code) { let v = fits[code]; if (v < 0) { v = 0; for (let t = 0; t < NT; t++) if (S.left[t] && FIT[t * 256 + code]) v += S.left[t]; fits[code] = v; } return v; }

// The position right after player p's move. Fills a, b (features) and g (table); returns how many features.
// a: kind 2, mine 2, rival 2, open 4, holes 3, tiles 4, shields 3, fewest fitting tiles 4 bits
// b: average fitting tiles 5, next to rival's 2, to mine 2, to free 2, finished cities 3, open cities 3, likely cities 5 bits
function describe(S, p, a, b, g) {
  const { G, T: A, cell, n } = S; let k = 0;
  for (let i = 0; i < S.nG; i++) { holes[i] = 0; minF[i] = 99; sumF[i] = 0; sOpp[i] = 0; sMe[i] = 0; sFree[i] = 0; }
  const own = (q) => { let o = 0; for (let z = 0; z < n; z++) if (z !== p && G[q + GM + z] > o) o = G[q + GM + z]; return o; };
  for (let i = 0; i < S.nF; i++) {
    const c = S.F[i], fc = c === S.rc ? S.rv : fitCount(S, S.Fc[i]); let m = 0; cstamp++;
    for (let s = 0; s < 4; s++) {
      const v = cell[c + D[s]]; if (v <= 0) continue; const o = (v - 1) * TS, R = ROT[A[o] * 4 + A[o + 1]], os = (s + 2) & 3, road = R.side[os] === 2;
      for (let j = road ? 0 : 1; j < (road ? 3 : 2); j++) {
        const gr = S.find(A[o + 4 + R.pf[3 * os + j]]); if (cellOf[gr] === cstamp) continue; cellOf[gr] = cstamp; here[m++] = gr;
        holes[gr]++; sumF[gr] += fc; if (fc < minF[gr]) minF[gr] = fc;
      }
    }
    // two different cities (roads, farms) at one hole can still be joined
    for (let x = 0; x < m; x++) for (let y = 0; y < m; y++) {
      if (x === y || G[here[x] * Q + 1] !== G[here[y] * Q + 1]) continue;
      const q = here[y] * Q, me = G[q + GM + p], op = own(q); if (op > me) sOpp[here[x]]++; else if (me) sMe[here[x]]++; else sFree[here[x]]++;
    }
  }
  let opp = -1; for (let z = 0; z < n; z++) if (z !== p && (opp < 0 || S.score[z] > S.score[opp])) opp = z;
  for (let gr = 0; gr < S.nG; gr++) {
    const q = gr * Q; if (G[q] !== gr || G[q + 4]) continue;
    if (G[q + 1] === RIVER) continue;
    const ty = G[q + 1], me = G[q + GM + p], op = own(q); let open = G[q + 2], tiles = G[q + 5], h = holes[gr], mn = minF[gr], sm = sumF[gr], fin = 0, und = 0, lik = 0;
    if (ty === CLOISTER) {
      if (!me && !op) continue; const c = G[q + 19]; open = 0; h = 0; mn = 99; sm = 0;
      for (let i = 0; i < 8; i++) { const v = cell[c + N8[i]]; if (v > 0) continue; open++; if (v < 0) { const f = fitCount(S, S.Fc[-v - 1]); h++; sm += f; if (f < mn) mn = f; } }
    } else if (ty === FIELD) {
      if (!me && !op && !h) continue; open = h; tiles = 0; kstamp++;
      for (let w = 0; w < 4; w++) { let bits = G[q + GC + w]; while (bits) { const z = 31 - Math.clz32(bits & -bits); bits &= bits - 1; const cg = S.find(S.CS[w * 32 + z]); if (cm[cg] === kstamp) continue; cm[cg] = kstamp; if (G[cg * Q + 4]) fin++; else { und++; lik += X.pDone(CITY, G[cg * Q + 2], S.leftN); } } }
    }
    a[k] = (ty - 1) | cap(me, 3) << 2 | cap(op, 3) << 4 | cap(open, 15) << 6 | cap(h, 7) << 10 | cap(tiles, 15) << 13 | cap(G[q + 3], 7) << 17 | cap(mn, 15) << 20;
    b[k++] = (h ? cap(Math.round(sm / h), 31) : 0) | cap(sOpp[gr], 3) << 5 | cap(sMe[gr], 3) << 7 | cap(sFree[gr], 3) << 9 | cap(fin, 7) << 11 | cap(und, 7) << 14 | cap(Math.round(lik * 8), 31) << 17;
  }
  g[0] = S.score[p]; g[1] = S.score[opp]; g[2] = S.leftN; g[3] = S.meeples[p]; g[4] = S.meeples[opp]; g[5] = S.nF; g[6] = S.n; g[7] = S.rv;
  return k;
}
// One packed feature -> its FX inputs (x is zeroed by the caller); returns the kind 0..3. The last one is what the feature
// is worth to me by Hard's rough numbers: a hint.
function expand(a, b, left, x) {
  const ty = a & 3, me = a >> 2 & 3, op = a >> 4 & 3, open = a >> 6 & 15, h = a >> 10 & 7, tiles = a >> 13 & 15, sh = a >> 17 & 7, mn = a >> 20 & 15;
  const fin = b >> 11 & 7, und = b >> 14 & 7, lik = (b >> 17 & 31) / 8;
  if (me) x[me - 1] = 1; if (op) x[2 + op] = 1;
  if (me > op) x[6] = 1; else if (me && me === op) x[7] = 1; else if (op) x[8] = 1;
  if (open) x[8 + cap(open, 5)] = 1;
  let now, full, ev;
  if (ty === 3) { now = 9 - open; full = 9; ev = X.monkEV(8 - open, left); } else if (ty === 2) { now = 3 * fin; full = 3 * (fin + und); ev = 3 * (fin + 0.9 * lik); }
  else { now = tiles + (ty === 0 ? sh : 0); full = ty === 0 ? 2 * (tiles + 0.6 * open + sh) : tiles + 0.6 * open; ev = X.featEV(ty + 1, tiles, sh, open, left); }
  x[14] = h / 4; x[15] = tiles / 8; x[16] = sh / 3; x[17] = now / 10; x[18] = full / 20;
  if (h) { if (!mn) x[19] = 1; else if (mn <= 2) x[20] = 1; else if (mn <= 5) x[21] = 1; x[22] = mn / 15; x[23] = (b & 31) / 31; }
  x[24] = (b >> 5 & 3) / 2; x[25] = (b >> 7 & 3) / 2; x[26] = (b >> 9 & 3) / 2; x[27] = fin / 4; x[28] = und / 4; x[29] = lik / 4; x[30] = open / 8;
  x[31] = left / 71; x[32] = left < 24 ? 1 - left / 24 : 0; x[33] = open ? cap(left / (open * 4), 1) : 1; x[34] = ev / 10; x[35] = 1;
  const r = me > op ? ev : op > me ? -ev : 0; x[36] = r / 10; return ty;
}
// The table numbers -> GX inputs. ev = the sum of the features' hints.
function table(g, ev, x) {
  x.fill(0, 0, GX); x[0] = (g[0] - g[1]) / 30; x[1] = g[0] / 100; x[2] = g[1] / 100; x[3] = g[2] / 71; x[4] = g[2] < 24 ? 1 - g[2] / 24 : 0;
  x[5 + cap(g[3], 7)] = 1; x[13 + cap(g[4], 7)] = 1; x[21] = ev; x[22] = g[5] / 40; if (g[7]) { x[23] = g[7] / 11; x[24] = 1; }   // river tiles left
}

// --- the network: every feature -> a small net of its kind -> added up per kind; the sums and the table numbers -> one
// hidden layer -> (1) points still to gain on the rival, in units of 20, (2) chance to win
const H1 = 64, H2 = 32, H3 = 96, P = KINDS * H2 + GX, MEMO = 4096, MARGIN = 20;
let size = 0; const at = (n) => { const v = size; size += n; return v; };
const w1 = at(KINDS * FX * H1), w2 = at(KINDS * H1 * H2), b2 = at(KINDS * H2), w3 = at(P * H3), b3 = at(H3), w4 = at(H3 * 2), b4 = at(2), skip = at(P * 2);
const SIZE = size, CHECK = { base: 3677284988, river: 2653123675 };   // number of weights, and the fingerprints of the two files
function fingerprint(bytes) { let h = 2166136261; for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i], 16777619); return h >>> 0; }
/** The file's bytes (ArrayBuffer) -> the network for 'base' or 'river'. A wrong or damaged file is an error, never a weak player. */
function open(buffer, kind) {
  if (!buffer || buffer.byteLength !== SIZE * 4 || fingerprint(new Uint8Array(buffer)) !== CHECK[kind]) throw new Error('expert: its network file is damaged');
  const v = new DataView(buffer), w = new Float32Array(SIZE); for (let i = 0; i < SIZE; i++) w[i] = v.getFloat32(4 * i, true); return new Net(w, kind);
}
class Net {
  constructor(w, kind) {
    this.w = w; this.kind = kind; this.x = new Float32Array(FX); this.a1 = new Float32Array(H1); this.p = new Float32Array(P); this.h = new Float32Array(H3); this.t = new Float32Array(GX);
    this.a = new Int32Array(LIST); this.b = new Int32Array(LIST); this.g = new Int32Array(TAB);
    this.memo = new Map(); this.out = new Float32Array(MEMO * (H2 + 2));
  }
  fresh() { this.memo.clear(); fits.fill(-1); }   // whenever the tiles left change
  feature(a, b, left) {
    const { w, x, a1, out } = this, key = a * 4194304 + b; let s = this.memo.get(key); if (s !== undefined) return s;
    if (this.memo.size >= MEMO) this.memo.clear(); s = this.memo.size * (H2 + 2); this.memo.set(key, s);
    x.fill(0); const ty = expand(a, b, left, x); a1.fill(0);
    for (let i = 0; i < FX; i++) { const v = x[i]; if (v === 0) continue; const o = w1 + (ty * FX + i) * H1; for (let j = 0; j < H1; j++) a1[j] += v * w[o + j]; }
    for (let j = 0; j < H2; j++) out[s + j] = w[b2 + ty * H2 + j];
    for (let i = 0; i < H1; i++) { const v = a1[i]; if (v <= 0) continue; const o = w2 + (ty * H1 + i) * H2; for (let j = 0; j < H2; j++) out[s + j] += v * w[o + j]; }
    for (let j = 0; j < H2; j++) if (out[s + j] < 0) out[s + j] = 0;
    out[s + H2] = ty; out[s + H2 + 1] = x[36]; return s;
  }
  // How good the position right after p's move is for p: the chance to win plus the expected final margin / 100.
  value(S, p) {
    if (S.leftN === 0 && S.cur < 0) {   // nothing left to draw: count it
      END.copy(S).finish(); let o = -Infinity; for (let i = 0; i < END.n; i++) if (i !== p && END.score[i] > o) o = END.score[i];
      const d = END.score[p] - o; return (d > 0 ? 1 : d === 0 ? 0.5 : 0) + d / 100;
    }
    const { w, p: q, h, out, a, b, g } = this, k = describe(S, p, a, b, g); q.fill(0); let ev = 0;
    for (let i = 0; i < k; i++) { const s = this.feature(a[i], b[i], g[2]), o = out[s + H2] * H2; for (let j = 0; j < H2; j++) q[o + j] += out[s + j]; ev += out[s + H2 + 1]; }
    table(g, ev, this.t); q.set(this.t, KINDS * H2);
    for (let j = 0; j < H3; j++) h[j] = w[b3 + j]; let y0 = w[b4], y1 = w[b4 + 1];
    for (let i = 0; i < P; i++) { const v = q[i]; if (v === 0) continue; const o = w3 + i * H3; for (let j = 0; j < H3; j++) h[j] += v * w[o + j]; y0 += v * w[skip + 2 * i]; y1 += v * w[skip + 2 * i + 1]; }
    for (let j = 0; j < H3; j++) if (h[j] > 0) { y0 += h[j] * w[w4 + 2 * j]; y1 += h[j] * w[w4 + 2 * j + 1]; }
    return 1 / (1 + Math.exp(-y1)) + (y0 * MARGIN + g[0] - g[1]) / 100;
  }
}

// --- thinking
const TRY = 12, ANSWERS = 16;
const END = new X.State(2), A = new X.State(2), B = new X.State(2), C = new X.State(2), M = new X.Moves(), R = new X.Moves();
/** The move for the player to act: {x, y, r, fi, played: how many of its moves it has looked at all the way}. ms (0 = none)
 *  is a clock for slow devices, looked at before every tile the rival could draw: past ms it stops, and a move it has not
 *  looked at all the way does not count. Its moves are in order, the likeliest first. */
function think(net, tb, ms) {
  if (!net) throw new Error('expert: no network'); if (tb.n !== 2) throw new Error('expert: the network plays with 2 players only'); if (net.kind !== (tb.river ? 'river' : 'base')) throw new Error('expert: the network of other rules');
  const S = X.fromTable(tb), me = S.turn, now = () => performance.now(), t0 = now(), n = X.rank(S, M), all = []; net.fresh();
  for (let i = 0; i < n; i++) { A.copy(S).play(M.c[i], M.r[i], M.f[i]); all.push({ c: M.c[i], r: M.r[i], f: M.f[i], v: net.value(A, me) }); }
  const L = all.sort((a, b) => b.v - a.v).slice(0, TRY); let lo = Infinity, pick = L[0], played = 0;
  look: for (const m of S.leftN && L.length > 1 ? L : []) {
    B.copy(S).play(m.c, m.r, m.f); let sum = 0, many = 0;
    for (let t = 0; t < NT; t++) {
      const k = B.left[t]; if (!k || !B.next(t) || !B.fitsSomewhere(t)) continue;
      if (ms && now() - t0 > ms) break look;
      const rv = B.rv; B.left[t]--; B.leftN--; if (t >= NL) B.rv--; B.cur = t; const q = X.rank(B, R), ix = []; for (let i = 0; i < q; i++) ix.push(i);
      ix.sort((x, y) => R.v[y] - R.v[x]); net.fresh(); let hi = -Infinity;
      for (let i = 0; i < q && i < ANSWERS; i++) { const j = ix[i]; C.copy(B).play(R.c[j], R.r[j], R.f[j]); const v = net.value(C, B.turn); if (v > hi) hi = v; }
      B.left[t]++; B.leftN++; B.rv = rv; B.cur = -1; sum += k * hi; many += k;
    }
    played++; if (many && sum / many < lo) { lo = sum / many; pick = m; }
  }
  return { x: pick.c % W - 75, y: Math.floor(pick.c / W) - 75, r: pick.r, fi: pick.f, played };
}
const api = { think, open, SIZE, fingerprint };
if (node) module.exports = api; else self.CarcExpertNet = api;
})();
