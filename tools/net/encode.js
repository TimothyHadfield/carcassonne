// What the network sees, one file for training and for play. Everything comes from a State (board, scores, meeples and
// HOW MANY of each tile are left), so the order of the bag cannot get in.
//
// A position is judged right after player p's move. It is described as a list of its open features (every unfinished city,
// road, monastery and farm), each packed into two whole numbers, plus 8 numbers about the whole table. With more than two
// players "the rival" is the strongest other player; the pilot trains 2 players only.
'use strict';
const X = require('./fast.js');
const { RIVER, Q, GM, GC, TS, CITY, ROAD, FIELD, CLOISTER, MAXG, ROT, D, N8 } = X;
const KINDS = 4, FX = 37, GX = 25, LIST = 300, TAB = 8;   // TAB numbers about the table in g

const cellOf = new Int32Array(MAXG), holes = new Int32Array(MAXG), minF = new Int32Array(MAXG), sumF = new Int32Array(MAXG), sOpp = new Int32Array(MAXG), sMe = new Int32Array(MAXG), sFree = new Int32Array(MAXG), cm = new Int32Array(MAXG);
const fits = new Int16Array(256); let cstamp = 0, kstamp = 0;
// Call once per decision: how many of the tiles left fit a hole with these sides (the same for every candidate move).
function newBag() { fits.fill(-1); }
function fitCount(S, code) { let v = fits[code]; if (v < 0) { v = 0; for (let t = 0; t < X.NT; t++) if (S.left[t] && X.FIT[t * 256 + code]) v += S.left[t]; fits[code] = v; } return v; }
const cap = (v, m) => (v > m ? m : v);
const here = new Int32Array(16);

// Fills a, b (packed features) and g (table numbers); returns how many features.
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

// One packed feature -> its FX inputs (x must be zeroed by the caller); returns the kind 0..3.
// The last value is how much the feature is worth to me by Hard's rough numbers: a starting hint the net may overrule.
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
// The table numbers -> GX inputs. ev = the sum of the features' last value (x[36]).
function table(g, ev, x) {
  x.fill(0, 0, GX); x[0] = (g[0] - g[1]) / 30; x[1] = g[0] / 100; x[2] = g[1] / 100; x[3] = g[2] / 71; x[4] = g[2] < 24 ? 1 - g[2] / 24 : 0;
  x[5 + cap(g[3], 7)] = 1; x[13 + cap(g[4], 7)] = 1; x[21] = ev; x[22] = g[5] / 40; if (g[7]) { x[23] = g[7] / 11; x[24] = 1; }   // river tiles left
}
module.exports = { TAB, describe, newBag, expand, table, FX, GX, KINDS, LIST };
