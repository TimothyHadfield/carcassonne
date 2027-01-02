// Expert against the site's own Hard, with the site's engine, exactly as the page plays it but without the clock.
//   node tools/expert-arena.js <players> <games> [part] [parts] [games a move of the look-ahead, normally 6]   -> one line a game on stdout
//   node tools/expert-arena.js read <files...>                                               -> the table
// One Expert, the rest Hard. 2 players: every bag twice with the seats swapped. More: the Expert's seat goes round.
'use strict';
const fs = require('fs'), E = require('../js/engine.js'), AI = require('../js/ai.js'), X = require('../js/expert.js'), R = require('../js/expert-search.js'), N = require('../js/expert-net.js');
const RIVER = process.env.RULES === 'river', BIN = fs.readFileSync(require('path').join(__dirname, RIVER ? '../js/expert-river.bin' : '../js/expert-net.bin')), net = N.open(BIN.buffer.slice(BIN.byteOffset, BIN.byteOffset + BIN.length), RIVER ? 'river' : 'base');   // 2 players: the trained network
const SEED = 700000;
// a stream that has nothing to do with the one that shuffled the bag
const mix = (a, b) => (Math.imul(a ^ 0x5bd1e995, 0x9E3779B1) ^ Math.imul(b + 77, 0x85EBCA6B)) >>> 0;
function play(n, i, few) {
  const seed = SEED + (RIVER ? 50000 : 0) + n * 10000 + (n === 2 ? i >> 1 : i), seat = i % n, st = E.newGame({ players: n, seed, river: RIVER }), hard = E.rng(mix(seed, 1)), mine = E.rng(mix(seed, 2)), ms = [];
  while (!st.over) {
    if (st.turn !== seat) { E.applyMut(st, AI.choose(st, 'hard', hard)); continue; }
    const t = performance.now(), a = X.action(st, n === 2 && !few ? N.think(net, X.table(st), 0) : R.think(X.table(st), (mine() * 2 ** 32) >>> 0, 0, few)); ms.push(performance.now() - t); E.applyMut(st, a);
  }
  const top = Math.max(...st.scores), share = st.scores[seat] === top ? 1 / st.scores.filter((v) => v === top).length : 0, others = st.scores.filter((_, q) => q !== seat);
  return { n, i, few: few || 6, share, me: st.scores[seat], others: others.reduce((a, b) => a + b, 0) / others.length, ms: ms.reduce((a, b) => a + b, 0) / ms.length, max: Math.max(...ms) };
}
function read(files) {
  const by = {}; for (const f of files) for (const l of fs.readFileSync(f, 'utf8').split('\n')) if (l[0] === '{') { const r = JSON.parse(l); (by[r.n + (r.few === 6 ? '' : ' (only ' + r.few + ')')] = by[r.n + (r.few === 6 ? '' : ' (only ' + r.few + ')')] || []).push(r); }
  console.log('| players | games | wins | 95% | even share | average points | ms a move (slowest) |\n|---|---|---|---|---|---|---|');
  for (const k in by) {
    const rows = by[k], n = rows[0].n, unit = {}; for (const r of rows) (unit[n === 2 ? r.i >> 1 : r.i] = unit[n === 2 ? r.i >> 1 : r.i] || []).push(r.share);   // 2 players: the two games of one bag are one observation
    const v = Object.values(unit).map((a) => a.reduce((x, y) => x + y, 0) / a.length), m = v.reduce((a, b) => a + b, 0) / v.length, h = 1.96 * Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1) / v.length), av = (q) => rows.reduce((s, r) => s + r[q], 0) / rows.length, p = (x) => (100 * x).toFixed(1);
    console.log(`| ${k} | ${rows.length} | ${p(m)}% | ${p(m - h)} to ${p(m + h)} | ${p(1 / n)}% | ${av('me').toFixed(0)} – ${av('others').toFixed(0)} | ${av('ms').toFixed(0)} (${Math.max(...rows.map((r) => r.max)).toFixed(0)}) |`);
  }
}
if (process.argv[2] === 'read') read(process.argv.slice(3));
else { const [n, games, part = 0, parts = 1, few] = process.argv.slice(2).map(Number); for (let i = 0; i < games; i++) if ((n === 2 ? i >> 1 : i) % parts === part) console.log(JSON.stringify(play(n, i, few))); }
