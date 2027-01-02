// A fair match: every seed is played twice with the seats swapped. 95% interval over seeds, not games.
// Players are functions (State, rand) -> move. They get the State only; the bag's order stays in here, and their random
// numbers come from a different stream than the one that shuffled the bag.
//
// late = true: the bag has NO order at all. Every tile is drawn at random at the moment it is drawn, from a stream made
// for that. A computer that wins by peeking at the order loses its edge here, so a strong result must hold up this way.
'use strict';
const X = require('./fast.js');
const stream = (seed, seat) => X.rng((Math.imul(seed ^ 0x5bd1e995, 0x9E3779B1) ^ Math.imul(seat + 77, 0x85EBCA6B)) >>> 0);
const LM = new X.Moves();
function legal(S, m) { const n = X.rank(S, LM, true); for (let i = 0; i < n; i++) if (LM.c[i] === m.c && LM.r[i] === m.r && LM.f[i] === m.f) return true; return false; }

// players[seat]; time[seat] collects ms and moves when given
function game(players, seed, time, late) {
  const g = X.deal(players.length, seed), S = g.S, rs = players.map((_, i) => stream(seed, i)), ld = late ? stream(seed, 50) : null;
  while (!S.over) {
    const p = S.turn, t0 = time ? performance.now() : 0, m = players[p](S, rs[p], late ? null : g);   // (g only exists for the planted peek in faults.js)
    if (time) { const d = performance.now() - t0; time[p].ms += d; time[p].n++; if (d > time[p].max) time[p].max = d; }
    if (players[p] !== X.hard && !legal(S, m)) throw new Error('illegal move from seat ' + p + ', seed ' + seed + ': ' + JSON.stringify(m));
    S.play(m.c, m.r, m.f);
    if (ld && g.bag.length) {   // pick the tile now: swap a random one to the end (the river lies on top of the land, the lake under it)
      const draw = () => { const l = g.bag.length - 1, lake = S.left[X.LAKE], many = !S.rv ? g.bag.length : Math.max(1, S.rv - lake), i = g.bag.length - many + Math.floor(ld() * many), x = g.bag[i]; g.bag[i] = g.bag[l]; g.bag[l] = x; };
      draw(); while (g.bag.length && !S.fitsSomewhere(g.bag[g.bag.length - 1])) { S.draw(g.bag.pop()); if (g.bag.length) draw(); }
    }
    X.nextTile(g);
  }
  return S.score.slice(0, S.n);
}
// One seed, two games: a's share of the two wins (0..1) and a's average margin.
// time, timeB: collect how long a and b think.
function pair(a, b, seed, time, late, timeB) {
  const tb = timeB || { ms: 0, n: 0, max: 0 };
  const s = game([a, b], seed, time && [time, tb], late), t = game([b, a], seed, time && [tb, time], late);
  const w = (d) => (d > 0 ? 1 : d === 0 ? 0.5 : 0), d1 = s[0] - s[1], d2 = t[1] - t[0];
  return [(w(d1) + w(d2)) / 2, (d1 + d2) / 2, (s[0] + t[1]) / 2, (s[1] + t[0]) / 2];
}
// More than two at the table: one a, the rest b, two games with a in different seats. Share of the win, margin over the
// best other, a's points, the others' average points.
function crowd(a, b, n, seed, time, late, timeB) {
  const tb = timeB || { ms: 0, n: 0, max: 0 }, row = [0, 0, 0, 0];
  for (let k = 0; k < 2; k++) {
    const me = (seed + k) % n, who = Array.from({ length: n }, (_, i) => (i === me ? a : b)), s = Array.from(game(who, seed, time && who.map((_, i) => (i === me ? time : tb)), late));
    const top = Math.max(...s), rest = s.filter((_, i) => i !== me); row[0] += (s[me] === top ? 1 / s.filter((v) => v === top).length : 0) / 2; row[1] += (s[me] - Math.max(...rest)) / 2; row[2] += s[me] / 2; row[3] += rest.reduce((x, y) => x + y, 0) / rest.length / 2;
  }
  return row;
}
// rows [[share, margin], ...] -> summary
function summary(rows) {
  const n = rows.length, stat = (k) => { const m = rows.reduce((s, r) => s + r[k], 0) / n, v = rows.reduce((s, r) => s + (r[k] - m) ** 2, 0) / Math.max(1, n - 1); return [m, 1.96 * Math.sqrt(v / n)]; };
  const [w, wi] = stat(0), [d, di] = stat(1), f = (x) => +(100 * x).toFixed(2);
  return { games: 2 * n, winPct: f(w), lo: f(w - wi), hi: f(w + wi), margin: +d.toFixed(2), marginCi: +di.toFixed(2) };
}
module.exports = { game, pair, crowd, summary, stream, legal };
