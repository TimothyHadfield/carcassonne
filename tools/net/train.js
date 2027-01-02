// Trainer in plain JS (no packages), on several threads that share the data and the weights.
// Every step: each thread takes its part of the batch, the parts are added up, one Adam step.
'use strict';
const { Worker, isMainThread, workerData } = require('worker_threads');
const X = require('./fast.js'), C = require('./encode.js'), N = require('./net.js'), D = require('./data.js');
const { FX, GX, KINDS, LIST, TAB } = C, HEAD = D.HEAD;

function start(h1, h2, h3, seed) {   // fresh weights; the two answers start at zero
  const L = N.layout(h1, h2, h3), w = new Float32Array(L.size), r = X.rng(seed), gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.283185307 * r());
  const init = (o, n, s) => { for (let i = 0; i < n; i++) w[o + i] = s * gauss(); };
  init(L.w1, KINDS * FX * h1, Math.sqrt(2 / 12)); init(L.w2, KINDS * h1 * h2, Math.sqrt(2 / h1) / 3); init(L.w3, L.P * h3, Math.sqrt(2 / L.P));
  return { h1, h2, h3, w };
}
// Forward and backward for one record; adds to grad, returns the two losses. Pass grad = null to only measure.
class Core {
  constructor(L) { this.L = L; this.xs = new Float32Array(LIST * FX); this.a1 = new Float32Array(LIST * L.h1); this.o2 = new Float32Array(LIST * L.h2); this.ty = new Int32Array(LIST); this.p = new Float32Array(L.P); this.dp = new Float32Array(L.P); this.h = new Float32Array(L.h3); this.dh = new Float32Array(L.h3); this.d1 = new Float32Array(L.h1); this.t = new Float32Array(GX); this.g = new Int32Array(TAB); this.f = new Float32Array(1); this.i = new Int32Array(this.f.buffer); }
  one(w, data, at, grad) {
    const { L, xs, a1, o2, ty, p, dp, h, dh, d1, g } = this, { h1, h2, h3, P } = L, k = data[at]; let ev = 0;
    for (let i = 0; i < TAB; i++) g[i] = data[at + 1 + i]; this.i[0] = data[at + TAB + 1]; const tw = this.f[0]; this.i[0] = data[at + TAB + 2]; const tm = (this.f[0] - (g[0] - g[1])) / N.MARGIN;
    p.fill(0); xs.fill(0, 0, k * FX); a1.fill(0, 0, k * h1);
    for (let q = 0; q < k; q++) {
      const xo = q * FX, ao = q * h1, oo = q * h2, t = ty[q] = C.expand(data[at + HEAD + 2 * q], data[at + HEAD + 2 * q + 1], g[2], this.sub(q)); ev += xs[xo + 36];
      for (let i = 0; i < FX; i++) { const v = xs[xo + i]; if (v === 0) continue; const o = L.w1 + (t * FX + i) * h1; for (let j = 0; j < h1; j++) a1[ao + j] += v * w[o + j]; }
      for (let j = 0; j < h2; j++) o2[oo + j] = w[L.b2 + t * h2 + j];
      for (let i = 0; i < h1; i++) { const v = a1[ao + i]; if (v <= 0) continue; const o = L.w2 + (t * h1 + i) * h2; for (let j = 0; j < h2; j++) o2[oo + j] += v * w[o + j]; }
      for (let j = 0; j < h2; j++) if (o2[oo + j] > 0) p[t * h2 + j] += o2[oo + j];
    }
    C.table(g, ev, this.t); p.set(this.t, KINDS * h2);
    for (let j = 0; j < h3; j++) h[j] = w[L.b3 + j]; let y0 = w[L.b4], y1 = w[L.b4 + 1];
    for (let i = 0; i < P; i++) { const v = p[i]; if (v === 0) continue; const o = L.w3 + i * h3; for (let j = 0; j < h3; j++) h[j] += v * w[o + j]; y0 += v * w[L.skip + 2 * i]; y1 += v * w[L.skip + 2 * i + 1]; }
    for (let j = 0; j < h3; j++) if (h[j] > 0) { y0 += h[j] * w[L.w4 + 2 * j]; y1 += h[j] * w[L.w4 + 2 * j + 1]; }
    const win = 1 / (1 + Math.exp(-y1)), e0 = y0 - tm, e1 = win - tw; this.lm = e0 * e0; this.lw = -(tw * Math.log(win + 1e-9) + (1 - tw) * Math.log(1 - win + 1e-9)); this.y0 = y0; this.y1 = y1;
    if (!grad) return;
    grad[L.b4] += e0; grad[L.b4 + 1] += e1; dp.fill(0);
    for (let j = 0; j < h3; j++) { if (h[j] <= 0) { dh[j] = 0; continue; } grad[L.w4 + 2 * j] += e0 * h[j]; grad[L.w4 + 2 * j + 1] += e1 * h[j]; grad[L.b3 + j] += dh[j] = e0 * w[L.w4 + 2 * j] + e1 * w[L.w4 + 2 * j + 1]; }
    for (let i = 0; i < P; i++) { const v = p[i], o = L.w3 + i * h3; let s = e0 * w[L.skip + 2 * i] + e1 * w[L.skip + 2 * i + 1]; if (v !== 0) { grad[L.skip + 2 * i] += e0 * v; grad[L.skip + 2 * i + 1] += e1 * v; } for (let j = 0; j < h3; j++) { s += dh[j] * w[o + j]; if (v !== 0) grad[o + j] += v * dh[j]; } dp[i] = s; }
    for (let q = 0; q < k; q++) {
      const t = ty[q], ao = q * h1, oo = q * h2, xo = q * FX; d1.fill(0);
      for (let j = 0; j < h2; j++) if (o2[oo + j] > 0) grad[L.b2 + t * h2 + j] += dp[t * h2 + j];
      for (let i = 0; i < h1; i++) { const v = a1[ao + i]; if (v <= 0) continue; const o = L.w2 + (t * h1 + i) * h2; let s = 0; for (let j = 0; j < h2; j++) if (o2[oo + j] > 0) { const d = dp[t * h2 + j]; grad[o + j] += v * d; s += d * w[o + j]; } d1[i] = s; }
      for (let i = 0; i < FX; i++) { const v = xs[xo + i]; if (v === 0) continue; const o = L.w1 + (t * FX + i) * h1; for (let j = 0; j < h1; j++) if (d1[j] !== 0) grad[o + j] += v * d1[j]; }
    }
  }
  sub(q) { return this.views ? this.views[q] : (this.views = Array.from({ length: LIST }, (_, i) => this.xs.subarray(i * FX, (i + 1) * FX)))[q]; }
}
// ctl: 0 = step to do, 1 = threads finished. Loss sums go to loss[thread * 2 ..].
function part(s, core, r, id) { const gr = s.grads[id], m = s.batch / s.threads; gr.fill(0); let a = 0, b = 0; for (let i = 0; i < m; i++) { core.one(s.w, s.x, s.at[Math.floor(r() * s.at.length)], gr); a += core.lm; b += core.lw; } s.loss[2 * id] = a; s.loss[2 * id + 1] = b; }
if (!isMainThread && workerData && workerData.carcTrain) {
  const s = workerData.carcTrain, id = workerData.id, core = new Core(N.layout(...s.h)), r = X.rng(s.seed + 1000 * id + 17);
  for (let step = 1; step <= s.steps; step++) { let v; while ((v = Atomics.load(s.ctl, 0)) < step) Atomics.wait(s.ctl, 0, v); part(s, core, r, id); Atomics.add(s.ctl, 1, 1); Atomics.notify(s.ctl, 1); }
}
// net = { h1, h2, h3, w }; data from D.load. Returns the trained net (the input is not changed).
function fit(net, data, o) {
  o = Object.assign({ batch: 512, steps: 2000, lr: 1e-3, lrEnd: 1e-4, threads: 4, seed: 1, log: 0 }, o);
  const L = N.layout(net.h1, net.h2, net.h3), sh = (n) => new Float32Array(new SharedArrayBuffer(4 * n));
  const s = { w: sh(L.size), grads: Array.from({ length: o.threads }, () => sh(L.size)), loss: new Float64Array(new SharedArrayBuffer(16 * o.threads)), ctl: new Int32Array(new SharedArrayBuffer(8)), x: data.x, at: data.at, batch: o.batch, threads: o.threads, steps: o.steps, seed: o.seed, h: [net.h1, net.h2, net.h3] };
  s.w.set(net.w); const W = []; for (let id = 1; id < o.threads; id++) W.push(new Worker(__filename, { workerData: { carcTrain: s, id } }));
  const core = new Core(L), r = X.rng(o.seed + 17), m = new Float32Array(L.size), v = new Float32Array(L.size), hist = []; let a = 0, b = 0, n = 0;
  for (let step = 1; step <= o.steps; step++) {
    Atomics.store(s.ctl, 1, 0); Atomics.store(s.ctl, 0, step); Atomics.notify(s.ctl, 0); part(s, core, r, 0);
    let d; while ((d = Atomics.load(s.ctl, 1)) < o.threads - 1) Atomics.wait(s.ctl, 1, d, 1000);
    const lr = o.lrEnd + (o.lr - o.lrEnd) * 0.5 * (1 + Math.cos(Math.PI * step / o.steps)), c1 = 1 / (1 - Math.pow(0.9, step)), c2 = 1 / (1 - Math.pow(0.999, step));
    for (let i = 0; i < L.size; i++) { let g = 0; for (let t = 0; t < o.threads; t++) g += s.grads[t][i]; g /= o.batch; m[i] = 0.9 * m[i] + 0.1 * g; v[i] = 0.999 * v[i] + 0.001 * g * g; s.w[i] -= lr * m[i] * c1 / (Math.sqrt(v[i] * c2) + 1e-7); }
    for (let t = 0; t < o.threads; t++) { a += s.loss[2 * t]; b += s.loss[2 * t + 1]; } n += o.batch;
    if (step % (o.log || Math.ceil(o.steps / 8)) === 0) { hist.push({ step, points: +(Math.sqrt(a / n) * N.MARGIN).toFixed(2), win: +(b / n).toFixed(4) }); if (o.log !== undefined && o.print) console.log(JSON.stringify(hist[hist.length - 1])); a = b = n = 0; }
  }
  return { h1: net.h1, h2: net.h2, h3: net.h3, w: Float32Array.from(s.w), hist };
}
// Average miss in points and log loss of the win chance on positions it never saw; "guess" = always 50% / the score as it stands.
function measure(net, data) {
  const core = new Core(N.layout(net.h1, net.h2, net.h3)); let a = 0, b = 0, g0 = 0;
  for (let i = 0; i < data.n; i++) { core.one(net.w, data.x, data.at[i], null); a += core.lm; b += core.lw; const o = data.at[i]; core.i[0] = data.x[o + TAB + 2]; g0 += (core.f[0] - (data.x[o + 1] - data.x[o + 2])) ** 2; }
  return { n: data.n, points: +(Math.sqrt(a / data.n) * N.MARGIN).toFixed(3), win: +(b / data.n).toFixed(4), pointsGuess: +Math.sqrt(g0 / data.n).toFixed(3) };
}
module.exports = { start, Core, fit, measure };
