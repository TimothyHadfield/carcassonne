// The Expert level in plain node: its fast rules are the site's rules, it is told only what the table shows, and what
// happens when its worker fails. Run: node tests/expert.test.js
// SEARCH, PAGE, NET, WORKER=<copy of js/expert-search.js, expert.js, expert-net.js, expert-worker.js> test broken copies
// (tools/expert-faults.js).
'use strict';
let finished = false; process.on('exit', () => { if (!finished) { console.log('  FAIL: stopped before the end'); process.exitCode = 1; } });   // (a promise nobody settles ends node quietly)
const fs = require('fs'), path = require('path'), { ok, eq, done } = require('./helpers');
const E = require('../js/engine.js'), AI = require('../js/ai.js');
const R = require(process.env.SEARCH ? path.resolve(process.env.SEARCH) : '../js/expert-search.js'), X = require(process.env.PAGE ? path.resolve(process.env.PAGE) : '../js/expert.js');
const N = require(process.env.NET ? path.resolve(process.env.NET) : '../js/expert-net.js'), bytes = (f) => { const b = fs.readFileSync(path.join(__dirname, '../js', f)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); }, FILE = bytes('expert-net.bin'), RFILE = bytes('expert-river.bin'), net = N.open(FILE, 'base'), rnet = N.open(RFILE, 'river'), of = (tb) => (tb.river ? rnet : net);
const W_SRC = fs.readFileSync(process.env.WORKER || path.join(__dirname, '../js/expert-worker.js'), 'utf8');

// ---- the same rules and the same Hard, 2-5 players, odd random games too
{
  let score = 0, unknown = 0, short = 0, worst = 0, farm = 0, moves = 0, looked = 0;
  for (let i = 0; i < 32; i++) {   // the last 12 with The River
    const n = 2 + (i % 4), st = E.newGame({ players: n, seed: 8100 + i, river: i > 19 }), rand = E.rng(i), M = new R.Moves(), S = R.fromTable(X.table(st));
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
        const left = X.table(st).left; left.forEach((c, t) => { S.leftN += c - S.left[t]; S.left[t] = c; }); S.cur = st.cur; S.rv = left.slice(R.NL).reduce((a, b) => a + b, 0);
        for (let p = 0; p < n; p++) if (st.scores[p] !== S.score[p] || st.meeples[p] !== S.meeples[p]) score++;
      }
    }
  }
  eq([score, farm], [0, 0], `same scores and meeples after each of ${moves} moves, same final scores`);
  eq([unknown, short], [0, 0], `same legal moves (${looked} positions)`);
  ok(worst < 1e-9, `same value as Hard for every move (largest difference ${worst})`);
}

// ---- what it is told, and its moves
const mid = (seed, k, n, river) => { const st = E.newGame({ players: n || 2, seed, river: !!river }), r = E.rng(seed); for (let i = 0; i < k; i++) E.applyMut(st, AI.choose(st, 'hard', r)); return st; };
{
  const st = mid(31, 30), other = E.clone(st); other.bag.reverse();
  ok(JSON.stringify(st.bag) !== JSON.stringify(other.bag) && JSON.stringify(X.table(st)) === JSON.stringify(X.table(other)), 'the order of the bag is not in what it is told');
  eq(Object.keys(X.table(st)).sort(), ['cur', 'left', 'meeples', 'n', 'river', 'scores', 'tiles', 'turn'], 'it is told these things and nothing else');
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
// ---- 2 players: the trained network
{
  // the moves of the player that was measured (tools/net on branch trained-computer), written down on tables of whole games
  const rows = JSON.parse(fs.readFileSync(path.join(__dirname, 'expert-net.json'), 'utf8')); let diff = 0, full = 0;
  for (const [tb, want] of rows) { const a = N.think(of(tb), tb, 0), b = N.think(of(tb), tb, 1e6); if (String([a.x, a.y, a.r, a.fi]) !== String(want) || JSON.stringify(a) !== JSON.stringify(b)) diff++; if (a.played === 12) full++; }
  ok(rows.length >= 80 && rows.filter((q) => q[0].river && q[0].river.length).length >= 5 && rows.filter((q) => q[0].river && !q[0].river.length).length >= 30 && diff === 0, `the network plays the measured player's moves, with and without the clock (${rows.length} tables, ${diff} different)`); ok(full > rows.length * 0.7, `a full think looks at 12 moves (${full})`);
  // site rules, and the order of the bag changes nothing
  let legal = 0, same = 0; for (const [seed, k, river] of [[61, 3], [62, 25], [63, 50], [64, 68], [65, 69], [66, 70], [67, 0, 1], [68, 5, 1], [69, 10, 1], [70, 11, 1], [71, 40, 1], [72, 80, 1]]) { const q = mid(seed, k, 2, river), o = E.clone(q); o.bag.reverse(); const a = N.think(river ? rnet : net, X.table(q), 0); if (JSON.stringify(a) === JSON.stringify(N.think(river ? rnet : net, X.table(o), 0))) same++; E.apply(q, X.action(q, a)); legal++; }
  eq([legal, same], [12, 12], 'its moves are legal, also at the very end, and the order of the bag changes nothing');
  // the last tile: of all moves the best final result
  let right = 0; for (let s = 0; s < 6; s++) { const q = mid(40 + s, 70); if (q.over || q.bag.length) { right++; continue; } const me = q.turn, end = (m) => { const e = E.apply(q, m); return e.scores[me] - e.scores[1 - me]; }; if (end(X.action(q, N.think(net, X.table(q), 0))) >= Math.max(...AI.rankMoves(q, me, 'hard').map((m) => end({ type: 'place', x: m.x, y: m.y, r: m.r, fi: m.fi })))) right++; }
  eq(right, 6, 'the network puts the last tile where it scores most');
  // the clock (time = boards copied): one tile of the rival at most too late; an unfinished move doesn't count
  { const real = performance.now, copy = R.State.prototype.copy, q = X.table(mid(7, 30)); let t = 0; R.State.prototype.copy = function (s) { t++; return copy.call(this, s); }; performance.now = () => t;
    try { N.think(net, q, 0); const all = t; t = 0; const a = N.think(net, q, Math.round(all / 2)); const stop = t; t = 0; const b = N.think(net, q, 1); ok(stop > all / 2 && stop <= all / 2 + 20 && a.played > 2 && a.played < 12, `network, slow device: stopped at ${stop} of ${Math.round(all / 2)}, ${a.played} moves looked at`); eq(b.played, 0, 'network, no time at all: its first choice, no half-finished looks'); E.apply(mid(7, 30), X.action(mid(7, 30), b)); }
    finally { performance.now = real; R.State.prototype.copy = copy; } }
  // the best of an unfinished pass: a move only replaces another once it has been looked at all the way
  { const real = performance.now, first = (tb) => { let n = 0; performance.now = () => (n++ ? 1e9 : 0); const a = N.think(net, tb, 1); performance.now = real; return [a.x, a.y, a.r, a.fi].join(); }, some = rows.filter(([tb, want]) => !tb.river && tb.tiles.length > 45 && first(tb) !== String(want)).slice(0, 5); let odd = 0, stops = 0, kinds = 0;
    for (const [q] of some) { let calls = 0, stop = 1e9; performance.now = () => (++calls > stop ? 1e9 : 0); const at = [];
    try { N.think(net, q, 1e8); const most = calls; for (let s = 1; s <= most; s += 2) { calls = 0; stop = s; const a = N.think(net, q, 1e8); at.push([a.played, [a.x, a.y, a.r, a.fi].join()]); } } finally { performance.now = real; }
    const by = {}; for (const [n, m] of at) { if (by[n] === undefined) by[n] = m; else if (by[n] !== m) odd++; } stops += at.length; if (new Set(Object.values(by)).size > 1) kinds++; }
    ok(odd === 0 && some.length >= 4 && kinds === some.length, `the choice only changes when a move has been looked at all the way (${stops} stops on ${some.length} tables)`); }
  const fails = (f) => { try { f(); return ''; } catch (e) { return e.message; } }, bad = FILE.slice(0); new Uint8Array(bad)[70000] ^= 1;
  ok([bad, FILE.slice(0, 131000), null, new ArrayBuffer(0)].every((f) => /damaged/.test(fails(() => N.open(f, 'base')))) && /damaged/.test(fails(() => N.open(FILE, 'river'))) && /damaged/.test(fails(() => N.open(RFILE, 'base'))), 'a damaged, short, missing or swapped network file is an error');
  ok(/other rules/.test(fails(() => N.think(net, X.table(mid(3, 9, 2, 1)), 0))) && /other rules/.test(fails(() => N.think(rnet, X.table(mid(3, 9)), 0))) && /does not play The River/.test(fails(() => R.think(X.table(mid(3, 9, 3, 1)), 1, 0))), 'the River\'s network only plays the River, the base game\'s only the base game, the look-ahead no River');
  ok(/no network/.test(fails(() => N.think(null, rows[0][0], 0))) && /2 players/.test(fails(() => N.think(net, X.table(mid(3, 9, 3)), 0))), 'without its network, or with 3 players: an error, no weaker move');
}
// ---- which games it plays
{
  const b = { farmers: true, farm: '3rd', smallCity: 4, river: false, ic: false, tb: false, hand: 1 };
  ok(X.SIZES.every((n) => X.can(b, n)) && !X.can(b, 6), 'base rules: the measured table sizes');
  ok(X.can({ ...b, river: true }, 2) && ![3, 4, 5].some((n) => X.can({ ...b, river: true }, n)), 'The River: with 2 players only');
  for (const o of [{ farmers: false }, { farm: '1st' }, { smallCity: 2 }, { ic: true }, { tb: true }, { hand: 2 }]) ok(!X.can({ ...b, ...o }, 2), 'not with ' + JSON.stringify(o));
  ok(!X.can({ ...b, hand: '3' }, 2) && !X.can({ ...b, smallCity: '2' }, 2), 'settings kept as text count too');
  let thrown = ''; try { AI.choose(mid(1, 3), 'expert', () => 0.5); } catch (e) { thrown = String(e); } ok(thrown, 'js/ai.js has no "expert": asking it for one is an error, not a Hard move');
}
// ---- the worker: pretend ones that answer, fail, keep silent
(async () => {
  const pretend = (fn) => { const log = []; return { log, start() { log.push('made'); const w = { terminate() { log.push('stopped'); }, postMessage(m) { log.push(m); const a = fn(m); if (a) setTimeout(() => w.onmessage({ data: { id: m.id, ...a } })); } }; return w; } }; };
  const st = mid(31, 30), good = N.think(net, X.table(st), 0), got = { n: 0 }, get = async (kind) => { got.n++; return kind === 'river' ? RFILE : FILE; }, make = (start, ms, hid) => X.create(start, ms, hid, get), fails = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };
  let p = pretend((m) => (m.load ? {} : { move: good })), x = make(p.start); const a = await x.choose(st, 5);
  eq([a.x, a.y, a.r, a.fi], [good.x, good.y, good.r, good.fi], 'its answer becomes the move');
  const asked = p.log.filter((m) => m.id && !m.load); eq([asked.length, Object.keys(asked[0]).sort()], [1, ['id', 'ms', 'seed', 'sent', 'table']], 'one question: table, seed, clock');
  ok(asked[0].ms > 0 && asked[0].ms < 2000 && JSON.stringify(asked[0].table) === JSON.stringify(X.table(st)), 'the question is the table as it is now');
  p = pretend((m) => (m.load ? {} : { move: { x: 0, y: 0, r: 0, fi: -1 } })); ok(/not legal/.test(await fails(make(p.start).choose(st))) && p.log[p.log.length - 1] === 'stopped', 'an illegal answer is an error and stops the worker');
  let broken = true; p = pretend((m) => (broken ? { error: 'no file' } : m.load ? {} : { move: good })); x = make(p.start); ok(/no file/.test(await fails(x.choose(st))) && !x.ready && p.log.filter((m) => m === 'made').length === 2, 'a worker that fails twice is an error'); broken = false; ok((await x.choose(st)).x === good.x && p.log.filter((m) => m === 'made').length === 3, 'and the next try starts a new one');
  let n = 0; p = pretend((m) => (m.load ? {} : n++ ? { move: good } : { error: 'hiccup' })); ok((await make(p.start).choose(st)).x === good.x && p.log.filter((m) => m === 'made').length === 2, 'one failure is tried again quietly');
  // the network's file: fetched once, for 2 players only; without it an error, never the look-ahead
  { const loads = (q) => q.log.filter((m) => m.load); p = pretend((m) => (m.load ? {} : { move: good })); got.n = 0; x = make(p.start); const st3 = mid(5, 8, 3);
    await fails(x.choose(st3)); ok(got.n === 0 && loads(p).length >= 1 && loads(p).every((m) => !m.net && m.table.n === 3), 'with 3 players the network is not fetched');
    p = pretend((m) => (m.load ? {} : { move: good })); x = make(p.start); await x.choose(st); await x.choose(st); ok(got.n === 1 && loads(p).length === 1 && loads(p)[0].net === FILE, 'with 2 players it is fetched once and handed to the worker');
    const sr = mid(6, 20, 2, 1); await fails(x.choose(sr)); ok(got.n >= 2 && loads(p).some((m) => m.net === RFILE && m.table.river), 'a game with The River gets its own network'); got.n = 0; p = pretend((m) => (m.load ? {} : { move: good })); x = make(p.start); await x.choose(st);
    const q = x.choose(st).catch(() => 0); await new Promise((f) => setTimeout(f)); x.stop(); await q; await x.choose(st); ok(got.n === 1 && loads(p).length === 2, 'after Undo the new worker gets it again without a fetch');
    let tries = 0; p = pretend((m) => (m.load ? {} : { move: good })); x = X.create(p.start, 0, null, async () => { tries++; throw new Error('offline'); }); ok(/offline/.test(await fails(x.choose(st))) && tries === 2 && !p.log.some((m) => m.id), 'no network file: an error after a second try, and nobody is asked for a move');
    p = pretend((m) => (m.load ? {} : { move: good })); x = X.create(p.start, 40, null, () => new Promise(() => {})); ok(/no answer/.test(await fails(x.choose(st))), 'a download that never ends is an error');
    let worse = true; got.n = 0; p = pretend((m) => (m.load ? (worse ? { error: 'damaged' } : {}) : { move: good })); x = make(p.start); await fails(x.choose(st)); worse = false; await x.choose(st); ok(got.n === 3, 'a damaged file is fetched again'); }
  // the worker: who plays at which table
  const worker = () => { const out = [], who = [], self = { postMessage: (m) => out.push(m), CarcExpertNet: { open: (f, kind) => { if (f !== (kind === 'river' ? RFILE : FILE)) throw new Error('damaged'); return kind; }, think: (n, tb, m) => { if (!n) throw new Error('no network'); who.push(['net', n, m]); return {}; } }, CarcExpertSearch: { think: (tb, s, m) => { who.push(['look', s, m]); return {}; } } }; new Function('self', 'importScripts', W_SRC)(self, () => {}); return { self, out, who, ask: (d) => self.onmessage({ data: { id: 1, seed: 1, ms: 0, ...d } }) }; };
  { const w = worker(), two = { n: 2 }; w.ask({ table: two }); ok(w.out[0].error && !w.who.length, 'worker: 2 players without a network is an error, not the look-ahead'); w.ask({ load: true, table: two }); ok(w.out[1].error && !w.who.length, 'worker: no file, no load');
    w.ask({ load: true, table: two, net: FILE }); w.ask({ table: two }); w.ask({ load: true, table: { n: 3 } }); w.ask({ table: { n: 3 } }); w.ask({ table: { n: 5 } }); w.ask({ table: { n: 2, river: [] } }); ok(w.out[w.out.length - 1].error, 'worker: the River without its network is an error'); w.ask({ load: true, table: { n: 2, river: [1, 0, 3, 0] }, net: RFILE }); w.ask({ table: { n: 2, river: [] } }); w.ask({ table: two }); eq(w.who.splice(5).map((q) => q[1]), ['river', 'river', 'base'], 'worker: each kind of game its own network'); eq(w.who.map((q) => q[0]), ['net', 'net', 'look', 'look', 'look'], 'worker: 2 players the network, 3-5 the look-ahead'); }
  // the worker itself: a question that arrives late has less time, but never less than 600 ms
  for (const n of [2, 3]) { const w = worker(), self = w.self, ms = []; self.CarcExpertNet.think = (net, tb, m) => { ms.push(m); return {}; }; self.CarcExpertSearch.think = (tb, s, m) => { ms.push(m); return {}; };
    for (const late of [0, 300, 60000, -9000]) self.onmessage({ data: { id: 1, table: { n }, seed: 1, ms: 1100, sent: Date.now() - late } }); self.onmessage({ data: { id: 1, table: { n }, seed: 1, ms: 0 } });
    ok(ms[0] > 1050 && Math.abs(ms[1] - 800) < 50 && ms[2] === 600 && ms[3] === 1100 && ms[4] === 0, `${n} players: a late question has less time (${ms})`); }
  p = pretend(() => null); ok(/no answer/.test(await fails(make(p.start, 40).choose(st))), 'silence is an error');
  // in another app: the phone stops the worker, and that time doesn't count
  let away = true, over = false; p = pretend((m) => (m.load ? {} : null)); x = make(p.start, 60, () => away); const far = fails(x.choose(st)).then((e) => { over = true; return e; });
  await new Promise((f) => setTimeout(f, 1500)); ok(!over && p.log.filter((m) => m === 'made').length === 1, 'out of sight for long: not a failure'); away = false; ok(/no answer/.test(await far), 'back in sight the time runs again');
  p = pretend((m) => (m.load ? {} : null)); x = make(p.start); const q = fails(x.choose(st)); await new Promise((f) => setTimeout(f, 20)); x.stop(); ok(/stopped/.test(await q) && p.log[p.log.length - 1] === 'stopped' && p.log.filter((m) => m === 'made').length === 1, 'a move nobody waits for is stopped');
  finished = true; done('expert');
})();
