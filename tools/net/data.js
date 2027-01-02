// Practice games -> training positions. Two players.
// A game starts with a stretch of 0-45 mixed moves (Hard, the net, or a random one of Hard's ten best), so that many kinds
// of boards are seen; only positions after that stretch are kept. From there both sides play the net of the last round
// (round 0: Hard), now and then a move that is nearly as good.
// What a position should be worth: 80% what the game went on to show, 20% what the net said one move later, all the way
// down ("TD lambda"); in round 0 simply how the game ended. These answers use the real draws; the inputs never do.
'use strict';
const fs = require('fs'), X = require('./fast.js'), C = require('./encode.js'), N = require('./net.js'), S = require('./search.js');
const { stream } = require('./arena.js');
const TAB = C.TAB, HEAD = TAB + 3;   // a record: count, TAB table numbers, win share and final margin (as floats), then two numbers a feature
const LAMBDA = 0.8, TEMP = 0.01, KEEP = 0.3;
const fbuf = new Float32Array(1), ibuf = new Int32Array(fbuf.buffer), bits = (v) => { fbuf[0] = v; return ibuf[0]; };
const HM = new X.Moves(), a = new Int32Array(C.LIST), b = new Int32Array(C.LIST), g7 = new Int32Array(TAB);

function gameRecords(net, seed, out) {
  const g = X.deal(2, seed), st = g.S, r = stream(seed, 9), mix = r() < 0.25 ? 0 : Math.floor(r() * 46), style = r(), seq = [];
  while (!st.over) {
    const p = st.turn, early = st.moves < mix; let m, v = null;
    if (early && style < 0.25) { const L = S.best(st, 10); m = L[Math.floor(r() * L.length)]; }
    else if (!net || (early && style < 0.6)) { const i = X.hardIndex(st, HM, r, false); m = X.mv(HM, i); }
    else {
      const L = N.rankNet(net, st); let sum = 0, n = 0; while (n < L.length && L[n].v > L[0].v - 0.04) sum += Math.exp((L[n++].v - L[0].v) / TEMP);
      let x = r() * sum; m = L[0]; for (let i = 0; i < n; i++) { x -= Math.exp((L[i].v - L[0].v) / TEMP); if (x <= 0) { m = L[i]; break; } }
    }
    st.play(m.c, m.r, m.f);
    if (!early && st.leftN > 0) {
      C.newBag(); const k = C.describe(st, p, a, b, g7), rec = new Int32Array(HEAD + 2 * k); rec[0] = k; rec.set(g7, 1);
      for (let i = 0; i < k; i++) { rec[HEAD + 2 * i] = a[i]; rec[HEAD + 2 * i + 1] = b[i]; }
      if (net) { net.fresh(); net.run(a, b, k, g7); v = [net.win, net.points * N.MARGIN + g7[0] - g7[1]]; }
      seq.push({ p, rec, v });
    }
    X.nextTile(g);
  }
  const d = st.score[0] - st.score[1]; let w = d > 0 ? 1 : d === 0 ? 0.5 : 0, t = d;   // from seat 0
  for (let i = seq.length - 1; i >= 0; i--) {
    const q = seq[i], flip = q.p === 1;
    q.rec[TAB + 1] = bits(flip ? 1 - w : w); q.rec[TAB + 2] = bits(flip ? -t : t);
    if (r() < KEEP) out.push(q.rec);
    if (q.v) { w = LAMBDA * w + (1 - LAMBDA) * (flip ? 1 - q.v[0] : q.v[0]); t = LAMBDA * t + (1 - LAMBDA) * (flip ? -q.v[1] : q.v[1]); }
  }
  return d;
}
function write(file, recs) {
  let n = 0; for (const q of recs) n += q.length; const all = new Int32Array(n); let o = 0; for (const q of recs) { all.set(q, o); o += q.length; }
  fs.writeFileSync(file, Buffer.from(all.buffer));
}
// All files -> one shared block plus where each record starts.
function load(files) {
  const sizes = files.map((f) => fs.statSync(f).size / 4), total = sizes.reduce((s, v) => s + v, 0), x = new Int32Array(new SharedArrayBuffer(4 * total)); let o = 0;
  files.forEach((f, i) => { const fd = fs.openSync(f, 'r'), u = Buffer.from(x.buffer, 4 * o, 4 * sizes[i]); let d = 0; while (d < u.length) d += fs.readSync(fd, u, d, Math.min(u.length - d, 1 << 28)); fs.closeSync(fd); o += sizes[i]; });
  let n = 0; for (let i = 0; i < total; i += HEAD + 2 * x[i]) n++;
  const at = new Uint32Array(new SharedArrayBuffer(4 * n)); for (let i = 0, j = 0; i < total; i += HEAD + 2 * x[i]) at[j++] = i;
  return { x, at, n };
}
module.exports = { gameRecords, write, load, HEAD };
