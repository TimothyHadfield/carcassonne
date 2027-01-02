// Our Expert (the page's own files, 2 players) against JCloisterZone's LegacyAiPlayer, hosted by JCloisterZone (Bridge.java).
// Their program draws the tiles; ours is told a tile when it is drawn. Every move is played in both engines and the scores
// must agree after every single one, or the match stops.
//   node tools/outsider/match.js <basic.xml of their program> <java class path> <seeds> <part> <parts>   one line a game
//   node tools/outsider/match.js read <files...>
'use strict';
const fs = require('fs'), path = require('path'), { spawn } = require('child_process'), rl = require('readline');
const E = require('../../js/engine.js'), T = require('../../js/tiles.js'), X = require('../../js/expert.js'), N = require('../../js/expert-net.js');
const SEED = 900000;

// ---- their tiles and ours: the same features at the same edges
const BIT = { NL: 1, NR: 2, EL: 4, ER: 8, SL: 16, SR: 32, WL: 64, WR: 128, N: 0x300, E: 0xC00, S: 0x3000, W: 0xC000 }, CLOISTER = 4 << 16;
function theirTiles(xml) {
  const out = {}; for (const t of xml.matchAll(/<tile\s([^>]*)>([\s\S]*?)<\/tile>/g)) {
    const f = []; for (const q of t[2].matchAll(/<(cloister|road|city|farm)\b([^>]*?)(\/>|>([^<]*)<)/g)) f.push([q[1] === 'farm' ? 'field' : q[1], q[1] === 'cloister' ? CLOISTER : q[4].trim().split(/\s+/).reduce((m, s) => { if (!BIT[s]) throw new Error('edge ' + s); return m | BIT[s]; }, 0), /pennant="yes"/.test(q[2]) ? 1 : 0].join());
    out['BA.' + t[1].match(/id="([^"]+)"/)[1]] = { n: +t[1].match(/count="(\d+)"/)[1], sig: f.sort().join(' ') };
  }
  return out;
}
// a feature of our tile in turn r as their number for its place
const mask = (f) => (f.type === 'cloister' ? CLOISTER : f.type === 'field' ? f.ports.reduce((m, p) => m | 1 << (2 * Math.floor(p / 3) + (p % 3 === 2 ? 1 : 0)), 0) : f.sides.reduce((m, s) => m | 3 << (8 + 2 * s), 0));
function pairUp(theirs) {
  const map = {}, used = new Set();
  for (const id in theirs) for (let t = 0; t < T.TYPES.length && !map[id]; t++) {
    if (T.TYPES[t].set !== 'base' || used.has(t) || T.TYPES[t].count !== theirs[id].n) continue;
    for (let r = 0; r < 4; r++) if (T.TYPES[t].rot[r].feats.map((f) => [f.type, mask(f), f.shield ? 1 : 0].join()).sort().join(' ') === theirs[id].sig) { map[id] = { t, r }; used.add(t); break; }
  }
  const lost = Object.keys(theirs).filter((id) => !map[id]); if (lost.length || used.size !== T.TYPES.filter((q) => q.set === 'base').length) throw new Error('tiles without a partner: ' + lost.join(' ')); return map;
}

async function games(xml, cp, seeds, part, parts) {
  const map = pairUp(theirTiles(fs.readFileSync(xml, 'utf8'))), file = fs.readFileSync(path.join(__dirname, '../../js/expert-net.bin')), net = N.open(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
  const java = spawn('java', ['-Djava.awt.headless=true', '-Dorg.slf4j.simpleLogger.defaultLogLevel=error', '-cp', cp, 'Bridge'], { stdio: ['pipe', 'pipe', 'inherit'] });
  const lines = rl.createInterface({ input: java.stdout })[Symbol.asyncIterator](), read = async () => { const q = await lines.next(); if (q.done) throw new Error('their program stopped'); return q.value.split(' '); };
  for (let i = part; i < seeds; i += parts) for (const mine of [0, 1]) {
    java.stdin.write(`G ${SEED + i} ${1 - mine}\n`);
    let st = E.newGame({ players: 2, seed: 1, first: 0 }), msMine = 0, msTheirs = 0, n = 0; st.bag.push(st.cur, ...st.discards); st.discards = []; st.cur = -1; let aside = 0;
    for (;;) {
      const w = await read(); if (w[0] === 'E') { if (+w[1] !== st.scores[0] || +w[2] !== st.scores[1] || !st.over) throw new Error(`end: theirs ${w[1]} ${w[2]}, ours ${st.scores}, over ${st.over}`); break; }
      if (w[0] !== 'T' || +w[1] !== st.turn || +w[3] !== st.scores[0] || +w[4] !== st.scores[1]) throw new Error(`seed ${SEED + i}, move ${st.moves}: theirs ${w.join(' ')}, ours turn ${st.turn}, ${st.scores}`);
      // the tiles they set aside and the one they drew leave our bag
      const gone = w[6].split(',').slice(1).slice(aside).map((id) => map[id].t); aside += gone.length; const m = map[w[2]];
      for (const t of [...gone, m.t]) { const k = st.bag.indexOf(t); if (k < 0) throw new Error('tile not in our bag'); st.bag.splice(k, 1); } st.discards.push(...gone); st.cur = m.t;
      if (st.bag.length !== +w[5]) throw new Error(`tiles left: theirs ${w[5]}, ours ${st.bag.length}`);
      let a;
      if (st.turn === mine) {
        const t0 = performance.now(); a = X.action(st, N.think(net, X.table(st), 0)); msMine += performance.now() - t0; n++;
        java.stdin.write(`P ${a.x} ${a.y} ${(a.r - m.r + 4) % 4} ${a.fi < 0 ? 0 : mask(T.TYPES[st.cur].rot[a.r].feats[a.fi])}\n`);
      } else {
        const q = await read(), r = (+q[3] + m.r) % 4, k = +q[4], fi = k ? T.TYPES[st.cur].rot[r].feats.findIndex((f) => mask(f) === k) : -1; if (q[0] !== 'P' || (k && fi < 0)) throw new Error('their move: ' + q.join(' ')); msTheirs += +q[5];
        a = { type: 'place', x: +q[1], y: +q[2], r, fi, big: false };
      }
      // our engine draws a tile by itself after a move: put it back, they draw
      const before = st.discards.length; E.applyMut(st, a); if (!st.over) { const back = st.discards.splice(before); st.bag.push(...back); if (st.cur >= 0) st.bag.push(st.cur); st.cur = -1; }
      else if (st.discards.length > before) { st.bagWasStuck = true; }
    }
    const d = st.scores[mine] - st.scores[1 - mine]; console.log(JSON.stringify({ i, mine, share: d > 0 ? 1 : d === 0 ? 0.5 : 0, me: st.scores[mine], it: st.scores[1 - mine], ms: Math.round(msMine / n), msIt: Math.round(msTheirs / Math.max(1, st.moves - n)) }));
  }
  java.stdin.end();
}
function table(files) {
  const rows = []; for (const f of files) for (const l of fs.readFileSync(f, 'utf8').split('\n')) if (l[0] === '{') rows.push(JSON.parse(l));
  const by = {}; for (const r of rows) (by[r.i] = by[r.i] || []).push(r.share); const v = Object.values(by).map((q) => q.reduce((a, b) => a + b, 0) / q.length), m = v.reduce((a, b) => a + b, 0) / v.length, h = 1.96 * Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1) / v.length), av = (k) => (rows.reduce((s, r) => s + r[k], 0) / rows.length).toFixed(1);
  console.log(`| games | our wins | 95% | average points | our ms a move | their ms a move |\n|---|---|---|---|---|---|\n| ${rows.length} | ${(100 * m).toFixed(1)}% | ${(100 * (m - h)).toFixed(1)} to ${(100 * (m + h)).toFixed(1)} | ${av('me')} – ${av('it')} | ${av('ms')} | ${av('msIt')} |`);
}
if (require.main === module) { const a = process.argv.slice(2); if (a[0] === 'read') table(a.slice(1)); else games(a[0], a[1], +a[2], +a[3], +a[4]).catch((e) => { console.error(e); process.exit(1); }); }
module.exports = { theirTiles, pairUp, mask };
