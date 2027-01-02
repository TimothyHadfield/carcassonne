// The tools behind the trained computer (tools/net/). Run: node tests/net.test.js
'use strict';
const { ok, eq, done } = require('./helpers');
const E = require('../js/engine.js'), AI = require('../js/ai.js'), X = require('../tools/net/fast.js');

// ---- the fast rules are the site's rules: same scores after every move, same tiles, same move values as Hard
{
  let worst = 0, missing = 0, scoreOff = 0, moves = 0, finals = 0, conv = 0;
  for (let i = 0; i < 48; i++) {   // the second half with the River
    const n = 2 + (i % 4), river = i > 23, st = E.newGame({ players: n, seed: 7000 + i, river }), g = X.deal(n, 7000 + i, 0, river ? 'river' : ''), rand = E.rng(i), M = new X.Moves();
    while (!st.over) {
      const level = i % 3 === 0 ? 'random' : i % 3 === 1 ? 'hard' : 'medium';   // random games reach odd positions
      if (g.S.cur !== st.cur || g.S.turn !== st.turn || g.S.leftN !== st.bag.length) { scoreOff++; break; }
      if (moves % 3 === 0) {
        for (const S of [g.S, X.fromSite(st)]) {
          const k = X.rank(S, M, true), mine = new Map();
          for (let j = 0; j < k; j++) { const q = X.xy(M.c[j]); mine.set(q.x + ',' + q.y + ',' + M.r[j] + ',' + M.f[j], M.v[j]); }
          const site = AI.rankMoves(st, st.turn, 'hard'); if (site.length !== k) missing++;
          for (const m of site) { const v = mine.get(m.x + ',' + m.y + ',' + m.r + ',' + m.fi); if (v === undefined) missing++; else worst = Math.max(worst, Math.abs(v - m.v)); }
        }
        conv++;
      }
      const a = AI.choose(st, level, rand);
      E.applyMut(st, a); g.S.play(X.CENTER + a.y * X.W + a.x, a.r, a.fi); X.nextTile(g); moves++;
      for (let p = 0; p < n; p++) if (!st.over && (st.scores[p] !== g.S.score[p] || st.meeples[p] !== g.S.meeples[p])) scoreOff++;
    }
    if (g.S.over && st.scores.every((v, p) => v === g.S.score[p])) finals++;
  }
  eq(scoreOff, 0, `same scores, meeples and tiles over ${moves} moves`);
  eq(finals, 48, 'same final scores, farms included (48 games, 2-5 players, half with the River)');
  eq(missing, 0, `same legal moves (${conv} positions)`);
  ok(worst < 1e-9, `same value for every move as the site's Hard (largest difference ${worst})`);
}

const S = require('../tools/net/search.js'), A = require('../tools/net/arena.js'), F = require('../tools/net/faults.js'), C = require('../tools/net/encode.js');
const N = require('../tools/net/net.js'), D = require('../tools/net/data.js'), Tr = require('../tools/net/train.js');
const fs = require('fs'), os = require('os'), path = require('path');

// ---- copying a State gives the same game; a repeated turn of the same tile is listed once
{
  const g = X.deal(3, 5), r = X.rng(1), B = new X.State(2); B.copy(X.deal(2, 9).S); let off = 0;
  for (let i = 0; i < 40; i++) { B.copy(g.S); const m = X.hard(g.S, r), m2 = m; g.S.play(m.c, m.r, m.f); B.play(m2.c, m2.r, m2.f); if (String(B.score) !== String(g.S.score) || B.nF !== g.S.nF || B.nG !== g.S.nG || B.turn !== g.S.turn) off++; for (let k = 0; k < g.S.nF; k++) if (B.cell[g.S.F[k]] !== g.S.cell[g.S.F[k]]) off++; X.nextTile(g); }
  eq(off, 0, 'a copied State plays on exactly like the original');
  const M = new X.Moves(), h = X.deal(2, 3).S, all = X.rank(h, M, true), hi = Math.max(...M.v.slice(0, all)), once = X.rank(h, M, false);
  ok(once <= all && Math.abs(Math.max(...M.v.slice(0, once)) - hi) < 1e-9, `equal moves once: ${once} of ${all}, same best value`);
}

// ---- a tiny net, trained for a moment, to test the players with
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'carcnet-')), recs = [];
for (let i = 0; i < 60; i++) D.gameRecords(null, 9000000 + i, recs);
D.write(path.join(dir, 'a.bin'), recs.slice(0, 700)); D.write(path.join(dir, 'b.bin'), recs.slice(700));
const data = D.load([path.join(dir, 'a.bin'), path.join(dir, 'b.bin')]); fs.rmSync(dir, { recursive: true });
eq(data.n, recs.length, 'training files: every position written is read back');
const raw = Tr.start(12, 8, 16, 1), L = N.layout(12, 8, 16);
{
  // gradients against small steps (weights moved off zero first), in the middle of a layer and at the ends
  const w = Float64Array.from(raw.w), r = X.rng(3), g = new Float64Array(w.length), core = new Tr.Core(L); for (let i = 0; i < w.length; i++) w[i] += 0.1 * (r() - 0.5);
  for (const k of ['xs', 'a1', 'o2', 'p', 'dp', 'h', 'dh', 'd1', 't']) core[k] = new Float64Array(core[k].length);
  const at = data.at[200]; core.one(w, data.x, at, g); const f = () => { core.one(w, data.x, at, null); return 0.5 * core.lm + core.lw; };
  let worst = 0, used = 0; for (let q = 0; q < 1500; q++) { const i = Math.floor(r() * w.length), o = w[i], e = 1e-6; w[i] = o + e; const a = f(); w[i] = o - e; const b = f(); w[i] = o; if (g[i]) used++; worst = Math.max(worst, Math.abs((a - b) / (2 * e) - g[i])); }
  ok(worst < 1e-5 && used > 100, `trainer: gradients right (worst ${worst.toExponential(1)}, ${used} weights in use)`);
}
const before = Tr.measure(raw, data), fitted = Tr.fit(raw, data, { steps: 60, batch: 128, threads: 2 }), after = Tr.measure(fitted, data), net = new N.Net(JSON.parse(N.save(new N.Net(fitted), {})));
ok(after.points < before.points && after.win < before.win, `trainer: learns (points off ${before.points} -> ${after.points}, win ${before.win} -> ${after.win})`);
{
  const core = new Tr.Core(L); let worst = 0;
  for (let i = 0; i < 100; i++) { const o = data.at[i], k = data.x[o], a = [], b = []; for (let j = 0; j < k; j++) { a.push(data.x[o + D.HEAD + 2 * j]); b.push(data.x[o + D.HEAD + 1 + 2 * j]); } net.fresh(); net.run(a, b, k, data.x.subarray(o + 1, o + 1 + C.TAB)); core.one(fitted.w, data.x, o, null); worst = Math.max(worst, Math.abs(net.points - core.y0)); }
  ok(worst < 1e-3, `the net answers the same in play as in training (off by ${worst.toExponential(1)})`);
}

// ---- hidden information: nobody may care about the order of the bag; the planted peek must be caught
const players = { Hard: [X.hard, 4], look2: [S.look2(5), 9], roll: [S.roll(3, 2), 12], halving: [S.halving(4, 1), 12], net1: [N.net1(net), 9], net2: [N.net2(net, 2, 2), 24], cut: [N.cut(net, 4, 1, 3), 12], 'cut without a net': [N.cut(new N.HardJudge(), 4, 1, 3), 12] };
for (const k in players) { const q = F.orderMatters(players[k][0], [11, 12], players[k][1]); ok(q.asked >= 4 && q.changed === 0, `${k}: same move whatever the order of the bag (${q.asked} positions, ${q.changed} changed)`); }
const peek = F.orderMatters(F.peeker(12), [11, 12], 4); ok(peek.changed >= 3, `planted peek at the next tile is caught (${peek.changed} of ${peek.asked} positions changed)`);
{
  // from a site game (whose bag IS in order): the State the computer gets is the same for every order, and its turn plays
  const st = E.newGame({ players: 2, seed: 31 }), r = E.rng(2); for (let i = 0; i < 30; i++) E.applyMut(st, AI.choose(st, 'hard', r));
  const other = E.clone(st); other.bag.reverse(); const a = JSON.stringify(X.fromSite(st)), b = JSON.stringify(X.fromSite(other));
  ok(a === b && JSON.stringify(st.bag) !== JSON.stringify(other.bag), 'a State made from a site game does not hold the order of the bag');
  const m = N.cut(net, 4, 1, 3)(X.fromSite(st), E.rng(4)), q = X.xy(m.c); E.applyMut(st, { type: 'place', x: q.x, y: q.y, r: m.r, fi: m.f }); ok(st.moves === 31, 'its move is legal in the site game');
  const rv = E.newGame({ players: 2, seed: 8, river: true }), ro = E.clone(rv); ro.bag.reverse(); ok(JSON.stringify(X.fromSite(rv)) === JSON.stringify(X.fromSite(ro)), 'nor does one with the River');
  ok(X.fromSite(E.newGame({ players: 2, seed: 1, ic: true })) === null, 'rules it does not know: no State (the site keeps Hard there)');
}
// ---- The River: only river tiles are expected while there are any, and an old net plays the base game as before
{
  const g = X.deal(2, 77, 0, 'river'), r = X.rng(1), q = X.rng(2); let wrong = 0, seen = 0, legal = 0;
  while (!g.S.over) { const S = g.S, want = new Set(); for (let t = 0; t < X.NT; t++) if (S.left[t] && S.next(t)) want.add(t); if (g.bag.length) { seen++; if (!want.has(g.bag[g.bag.length - 1])) wrong++; } const top = require('../tools/net/search.js').shuffled(S, r).slice(-S.rv); if (S.rv && top.some((t) => t < X.NL)) wrong++; const m = S.moves % 5 ? X.hard(S, q) : N.net2(net, 3, 3)(S); if (A.legal(S, m)) legal++; S.play(m.c, m.r, m.f); X.nextTile(g); }
  ok(wrong === 0 && seen > 75 && legal === g.S.moves, `The River: its tiles come first, moves are legal (${legal} of ${g.S.moves})`);
  const base = require('fs').readFileSync(require('path').join(__dirname, '../tools/net/base-net.json'), 'utf8'), wide = N.load(require('path').join(__dirname, '../tools/net/base-net.json')); ok(JSON.parse(base).w.length + 2 * 98 === wide.w.length && wide.L.P === 4 * 32 + C.GX, 'the base game\'s net gets the two new inputs');
}
// ---- the match
{
  let said = ''; try { A.game([F.illegal, X.hard], 1); } catch (e) { said = e.message; } ok(/illegal move/.test(said), 'an illegal move stops the match');
  const rows = []; for (let i = 0; i < 10; i++) rows.push(A.pair(X.hard, X.hard, 40 + i, null, true)); ok(rows.every((v) => v[0] >= 0 && v[0] <= 1), 'a match without a bag order finishes');
  eq(A.summary([[1, 10], [0, -10], [0.5, 0]]).winPct, 50, 'summary: an even match is 50%');
  eq(JSON.stringify(A.pair(S.roll(3, 2), X.hard, 77)), JSON.stringify(A.pair(S.roll(3, 2), X.hard, 77)), 'the same seed gives the same match');
}
done('net');
