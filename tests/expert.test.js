// The Expert level in plain node: its fast rules are the site's rules, it is told only what the table shows, and what
// happens when its worker fails. Run: node tests/expert.test.js
// SEARCH=<copy of js/expert-search.js> and PAGE=<copy of js/expert.js> test broken copies (tools/expert-faults.js).
'use strict';
let finished = false; process.on('exit', () => { if (!finished) { console.log('  FAIL: stopped before the end'); process.exitCode = 1; } });   // (a promise nobody settles ends node quietly)
const path = require('path'), { ok, eq, done } = require('./helpers');
const E = require('../js/engine.js'), AI = require('../js/ai.js');
const R = require(process.env.SEARCH ? path.resolve(process.env.SEARCH) : '../js/expert-search.js'), X = require(process.env.PAGE ? path.resolve(process.env.PAGE) : '../js/expert.js');

// ---- the same rules and the same Hard, 2-5 players, odd random games too
{
  let score = 0, unknown = 0, short = 0, worst = 0, farm = 0, moves = 0, looked = 0;
  for (let i = 0; i < 20; i++) {
    const n = 2 + (i % 4), st = E.newGame({ players: n, seed: 8100 + i }), rand = E.rng(i), M = new R.Moves(), S = R.fromTable(X.table(st));
    while (!st.over) {
      if (moves % 4 === 0) for (const Q of [S, R.fromTable(X.table(st))]) {
        const site = new Map(AI.rankMoves(st, st.turn, 'hard').map((m) => [[m.x, m.y, m.r, m.fi].join(), m.v])), k = R.rank(Q, M); let top = -Infinity; looked++;
        for (let j = 0; j < k; j++) { const v = site.get([M.c[j] % R.W - 75, Math.floor(M.c[j] / R.W) - 75, M.r[j], M.f[j]].join()); if (v === undefined) unknown++; else worst = Math.max(worst, Math.abs(v - M.v[j])); top = Math.max(top, M.v[j]); }
        // equal moves are listed once, but every value the site sees must be there
        const have = Array.from(M.v.slice(0, k)); for (const v of site.values()) if (!have.some((q) => Math.abs(q - v) < 1e-9)) short++;
      }
      const a = AI.choose(st, i % 3 ? 'hard' : 'random', rand); E.applyMut(st, a); moves++;
      S.play(R.CENTER + a.y * R.W + a.x, a.r, a.fi);
      if (st.over) { for (const t of st.discards) S.left[t] = 0; S.finish(); if (String(st.scores) !== String(Array.from(S.score.slice(0, n)))) farm++; } else {
        // the tiles that came off the bag since then
        const left = X.table(st).left; left.forEach((c, t) => { S.leftN += c - S.left[t]; S.left[t] = c; }); S.cur = st.cur;
        for (let p = 0; p < n; p++) if (st.scores[p] !== S.score[p] || st.meeples[p] !== S.meeples[p]) score++;
      }
    }
  }
  eq([score, farm], [0, 0], `same scores and meeples after each of ${moves} moves, same final scores`);
  eq([unknown, short], [0, 0], `same legal moves (${looked} positions)`);
  ok(worst < 1e-9, `same value as Hard for every move (largest difference ${worst})`);
}

// ---- what it is told, and its moves
const mid = (seed, k, n) => { const st = E.newGame({ players: n || 2, seed }), r = E.rng(seed); for (let i = 0; i < k; i++) E.applyMut(st, AI.choose(st, 'hard', r)); return st; };
{
  const st = mid(31, 30), other = E.clone(st); other.bag.reverse();
  ok(JSON.stringify(st.bag) !== JSON.stringify(other.bag) && JSON.stringify(X.table(st)) === JSON.stringify(X.table(other)), 'the order of the bag is not in what it is told');
  eq(Object.keys(X.table(st)).sort(), ['cur', 'left', 'meeples', 'n', 'scores', 'tiles', 'turn'], 'it is told these things and nothing else');
  eq(X.table(st).left.reduce((a, b) => a + b, 0), st.bag.length, 'all tiles left are counted');
  let same = 0, legal = 0, full = 0;
  for (const [seed, k, n] of [[1, 50, 2], [2, 55, 3], [3, 60, 4], [4, 62, 5], [5, 69, 2], [6, 70, 2]]) {
    const q = mid(seed, k, n), tb = X.table(q), a = R.think(tb, 9, 0), b = R.think(tb, 9, 0), c = R.think(tb, 9, 1e6); if (JSON.stringify(a) === JSON.stringify(b) && JSON.stringify(a) === JSON.stringify(c)) same++;
    if (R.rank(R.fromTable(tb), new R.Moves()) >= 16 && a.played === 384) full++;
    E.apply(q, X.action(q, a)); legal++;
  }
  eq([same, legal], [6, 6], 'the same seed gives the same move, with and without the clock, and the site\'s rules allow it');
  ok(full >= 3, `a full think is 384 games (${full} positions)`);
  // the clock: a slow device plays fewer games, and is not late
  const t0 = performance.now(), a = R.think(X.table(mid(7, 4)), 3, 60), took = performance.now() - t0; ok(a.played < 384 && took < 700, `the clock stops it (${a.played} games, ${took.toFixed(0)} ms for a limit of 60)`);
  eq(R.think(X.table(mid(7, 4)), 3, 1).played, 16, 'out of time: it stops after the first round of games');
  // a device that gets 30 times slower in the middle of a move (time = boards copied, two a game): at most one game late
  { const real = performance.now, copy = R.State.prototype.copy; let t = 0; R.State.prototype.copy = function (s) { t += t > 400 ? 30 : 1; return copy.call(this, s); }; performance.now = () => t;
    try { const m = R.think(X.table(mid(7, 4)), 3, 1000); ok(t > 1000 && t <= 1060, `slowed in the middle of a move: stopped at ${t} of 1000, one game is 60`); E.apply(mid(7, 4), X.action(mid(7, 4), m)); } finally { performance.now = real; R.State.prototype.copy = copy; } }
  // it sees the last move of the game through: of all moves it takes one with the best final result
  let right = 0; for (let s = 0; s < 6; s++) { const q = mid(40 + s, 70); if (q.over || q.bag.length) { right++; continue; } const me = q.turn, end = (m) => { const e = E.apply(q, m); return e.scores[me] - e.scores[1 - me]; }, top = Math.max(...AI.rankMoves(q, me, 'hard').slice(0, 16).map((m) => end({ type: 'place', x: m.x, y: m.y, r: m.r, fi: m.fi }))); if (end(X.action(q, R.think(X.table(q), 1, 0))) >= top) right++; }
  eq(right, 6, 'the last tile goes where it scores most');
  let said = 0; for (const m of [null, { x: 0, y: 0, r: 0, fi: -1 }, { x: 40, y: 40, r: 0, fi: -1 }]) try { X.action(st, m); } catch (e) { if (/not legal/.test(e.message)) said++; }
  const good = R.think(X.table(st), 1, 0), spots = E.meepleSpots(st, good.x, good.y, good.r); for (let f = 0; f < 12; f++) if (!spots.includes(f)) { try { X.action(st, { ...good, fi: f }); } catch (e) { said++; } break; }
  eq(said, 4, 'a move the rules do not allow is refused');
}
// ---- which games it plays
{
  const b = { farmers: true, farm: '3rd', smallCity: 4, river: false, ic: false, tb: false, hand: 1 };
  ok(X.SIZES.every((n) => X.can(b, n)) && !X.can(b, 6), 'base rules: the measured table sizes');
  for (const o of [{ farmers: false }, { farm: '1st' }, { smallCity: 2 }, { river: true }, { ic: true }, { tb: true }, { hand: 2 }]) ok(!X.can({ ...b, ...o }, 2), 'not with ' + JSON.stringify(o));
  ok(!X.can({ ...b, hand: '3' }, 2) && !X.can({ ...b, smallCity: '2' }, 2), 'settings kept as text count too');
  let thrown = ''; try { AI.choose(mid(1, 3), 'expert', () => 0.5); } catch (e) { thrown = String(e); } ok(thrown, 'js/ai.js has no "expert": asking it for one is an error, not a Hard move');
}
// ---- the worker: pretend ones that answer, fail, keep silent
(async () => {
  const pretend = (fn) => { const log = []; return { log, start() { log.push('made'); const w = { terminate() { log.push('stopped'); }, postMessage(m) { log.push(m); const a = fn(m); if (a) setTimeout(() => w.onmessage({ data: { id: m.id, ...a } })); } }; return w; } }; };
  const st = mid(31, 30), good = R.think(X.table(st), 1, 0), fails = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };
  let p = pretend((m) => (m.load ? {} : { move: good })), x = X.create(p.start); const a = await x.choose(st, 5);
  eq([a.x, a.y, a.r, a.fi], [good.x, good.y, good.r, good.fi], 'its answer becomes the move');
  const asked = p.log.filter((m) => m.id && !m.load); eq([asked.length, Object.keys(asked[0]).sort()], [1, ['id', 'ms', 'seed', 'sent', 'table']], 'one question: table, seed, clock');
  ok(asked[0].ms > 0 && asked[0].ms < 2000 && JSON.stringify(asked[0].table) === JSON.stringify(X.table(st)), 'the question is the table as it is now');
  p = pretend((m) => (m.load ? {} : { move: { x: 0, y: 0, r: 0, fi: -1 } })); ok(/not legal/.test(await fails(X.create(p.start).choose(st))) && p.log[p.log.length - 1] === 'stopped', 'an illegal answer is an error and stops the worker');
  let broken = true; p = pretend((m) => (broken ? { error: 'no file' } : m.load ? {} : { move: good })); x = X.create(p.start); ok(/no file/.test(await fails(x.choose(st))) && !x.ready && p.log.filter((m) => m === 'made').length === 2, 'a worker that fails twice is an error'); broken = false; ok((await x.choose(st)).x === good.x && p.log.filter((m) => m === 'made').length === 3, 'and the next try starts a new one');
  let n = 0; p = pretend((m) => (m.load ? {} : n++ ? { move: good } : { error: 'hiccup' })); ok((await X.create(p.start).choose(st)).x === good.x && p.log.filter((m) => m === 'made').length === 2, 'one failure is tried again quietly');
  // the worker itself: a question that arrives late has less time, but never less than 600 ms
  { const src = require('fs').readFileSync(path.join(__dirname, '../js/expert-worker.js'), 'utf8'), ms = [], self = { postMessage() {}, CarcExpertSearch: { think: (tb, s, m) => { ms.push(m); return {}; } } }; new Function('self', 'importScripts', src)(self, () => {});
    for (const late of [0, 300, 60000, -9000]) self.onmessage({ data: { id: 1, table: {}, seed: 1, ms: 1100, sent: Date.now() - late } }); self.onmessage({ data: { id: 1, table: {}, seed: 1, ms: 0 } });
    ok(ms[0] > 1050 && Math.abs(ms[1] - 800) < 50 && ms[2] === 600 && ms[3] === 1100 && ms[4] === 0, `a late question has less time (${ms})`); }
  p = pretend(() => null); ok(/no answer/.test(await fails(X.create(p.start, 40).choose(st))), 'silence is an error');
  // in another app: the phone stops the worker, and that time doesn't count
  let away = true, over = false; p = pretend((m) => (m.load ? {} : null)); x = X.create(p.start, 60, () => away); const far = fails(x.choose(st)).then((e) => { over = true; return e; });
  await new Promise((f) => setTimeout(f, 1500)); ok(!over && p.log.filter((m) => m === 'made').length === 1, 'out of sight for long: not a failure'); away = false; ok(/no answer/.test(await far), 'back in sight the time runs again');
  p = pretend((m) => (m.load ? {} : null)); x = X.create(p.start); const q = fails(x.choose(st)); await new Promise((f) => setTimeout(f, 20)); x.stop(); ok(/stopped/.test(await q) && p.log[p.log.length - 1] === 'stopped' && p.log.filter((m) => m === 'made').length === 1, 'a move nobody waits for is stopped');
  finished = true; done('expert');
})();
