// A fair match: every seed is played twice with the seats swapped. 95% interval over seeds, not games.
// Players are functions (State, rand) -> move. They get the State only; the bag's order stays in here, and their random
// numbers come from a different stream than the one that shuffled the bag.
'use strict';
const X = require('./fast.js');
const stream = (seed, seat) => X.rng((Math.imul(seed ^ 0x5bd1e995, 0x9E3779B1) ^ Math.imul(seat + 77, 0x85EBCA6B)) >>> 0);
const LM = new X.Moves();
function legal(S, m) { const n = X.rank(S, LM, true); for (let i = 0; i < n; i++) if (LM.c[i] === m.c && LM.r[i] === m.r && LM.f[i] === m.f) return true; return false; }

// players[seat]; time[seat] collects CPU ms and moves when given
function game(players, seed, time) {
  const g = X.deal(players.length, seed), S = g.S, rs = players.map((_, i) => stream(seed, i));
  while (!S.over) {
    const p = S.turn, t0 = time ? performance.now() : 0, m = players[p](S, rs[p]);
    if (time) { const d = performance.now() - t0; time[p].ms += d; time[p].n++; if (d > time[p].max) time[p].max = d; }
    if (players[p] !== X.hard && !legal(S, m)) throw new Error('illegal move from seat ' + p + ', seed ' + seed + ': ' + JSON.stringify(m));
    S.play(m.c, m.r, m.f); X.nextTile(g);
  }
  return S.score.slice(0, S.n);
}
// One seed, two games: a's share of the two wins (0..1) and a's average margin.
function pair(a, b, seed, time) {
  const s = game([a, b], seed, time && [time, { ms: 0, n: 0, max: 0 }]), t = game([b, a], seed, time && [{ ms: 0, n: 0, max: 0 }, time]);
  const w = (d) => (d > 0 ? 1 : d === 0 ? 0.5 : 0), d1 = s[0] - s[1], d2 = t[1] - t[0];
  return [(w(d1) + w(d2)) / 2, (d1 + d2) / 2];
}
// rows [[share, margin], ...] -> summary
function summary(rows) {
  const n = rows.length, stat = (k) => { const m = rows.reduce((s, r) => s + r[k], 0) / n, v = rows.reduce((s, r) => s + (r[k] - m) ** 2, 0) / Math.max(1, n - 1); return [m, 1.96 * Math.sqrt(v / n)]; };
  const [w, wi] = stat(0), [d, di] = stat(1), f = (x) => +(100 * x).toFixed(2);
  return { games: 2 * n, winPct: f(w), lo: f(w - wi), hi: f(w + wi), margin: +d.toFixed(2), marginCi: +di.toFixed(2) };
}
module.exports = { game, pair, summary, stream, legal };
