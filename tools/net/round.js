// One round of practice: many short jobs play games, one job learns from them (.github/workflows/net-train.yml).
//   node tools/net/round.js play <round> <part>   4 processes of games with the net of the round before -> out/
//   node tools/net/round.js learn <round>         trains on this round and the two before -> out/net.json, out/report.json
// Round 0 plays Hard and starts a fresh net. Files of earlier jobs are in in/.
// PILOT=small (rehearsal) makes everything tiny. RULES=river: games with The River; they start from the finished net of the
// base game (base-net.json) as round 0, so the first round is 1.
'use strict';
const fs = require('fs'), path = require('path'), { fork } = require('child_process');
const X = require('./fast.js'), N = require('./net.js'), D = require('./data.js'), Tr = require('./train.js'), A = require('./arena.js');
const PROCS = +process.env.PROCS || 4, small = process.env.PILOT === 'small';
const SIZE = { h: [64, 32, 96], parts: 10, games: 2750, firstGames: 2750, steps: 12000, batch: 512, window: 3, heldOut: 30, check: 200, minutes: 20 };
if (small) Object.assign(SIZE, { parts: 1, games: 12, firstGames: 150, steps: 60, heldOut: 10, check: 4 });
const SEED = 10000000;   // practice seeds: 10,000,000 + round * 1,000,000; no match uses seeds above 1,000,000
const river = X.RULES === 'river', START = river ? 30000000 : SEED, STEP = river ? 10000 : 20000;
if (river && !small) Object.assign(SIZE, { parts: 20, games: 1375, heldOut: 15 });

const files = (dir, re) => (fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true }).map((f) => path.join(dir, String(f))).filter((f) => re.test(path.basename(f))).sort() : []);
const netOf = (r) => (river && r === 0 ? path.join(__dirname, 'base-net.json') : netFile(r));
const netFile = (r) => files('in', /^net\.json$/).find((f) => path.basename(path.dirname(f)) === 'net-' + r);

function playSlot(round, slot) {
  const f = round > 0 ? netOf(round - 1) : null; if (round > 0 && !f) throw new Error('no net of round ' + (round - 1));
  const net = f ? N.load(f) : null, games = round ? SIZE.games : SIZE.firstGames, t0 = Date.now(), recs = [], held = []; let n = 0;
  for (; n < games && Date.now() - t0 < SIZE.minutes * 60000; n++) D.gameRecords(net, START + round * 1000000 + slot * STEP + n, n < SIZE.heldOut ? held : recs);
  fs.mkdirSync('out', { recursive: true }); D.write(`out/data-${round}-${slot}.bin`, recs); D.write(`out/held-${round}-${slot}.bin`, held);
  console.log(JSON.stringify({ round, slot, games: n, wanted: games, positions: recs.length, minutes: +((Date.now() - t0) / 60000).toFixed(1) }));
}
// Small checks after a round: the net alone against Hard (broken or not), and from round 3 on against the net of three
// rounds earlier (still growing or not). Neither picks a net.
function checkSlot(slot, round) {
  const net = N.net1(N.load('out/net.json')), old = round >= 3 ? N.net1(N.load(netOf(round - 3))) : null, rows = { hard: [], old: [] };
  for (let i = slot; i < SIZE.check; i += PROCS) { rows.hard.push(A.pair(net, X.hard, (river ? 320000 : 300000) + i, null, true)); if (old) rows.old.push(A.pair(net, old, (river ? 330000 : 310000) + i, null, true)); }
  fs.writeFileSync(`out/check-${slot}.json`, JSON.stringify(rows));
}
const each = (args) => Promise.all(Array.from({ length: PROCS }, (_, j) => new Promise((ok, no) => fork(__filename, args(j)).on('exit', (x) => (x ? no(new Error('a process failed')) : ok())))));

async function learn(round) {
  const t0 = Date.now(), use = []; for (let r = Math.max(river ? 1 : 0, round - SIZE.window + 1); r <= round; r++) use.push(...files('in', new RegExp(`^data-${r}-\\d+\\.bin$`)));
  const data = D.load(use), held = D.load(files('in', new RegExp(`^held-${round}-\\d+\\.bin$`))), from = round ? N.read(netOf(round - 1)) : Tr.start(...SIZE.h, 1);
  const before = Tr.measure(from, held), net = Tr.fit(from, data, { steps: SIZE.steps, batch: SIZE.batch, lr: round ? 5e-4 : 1e-3, lrEnd: 5e-5, threads: PROCS, seed: 1 + round, print: 1 }), after = Tr.measure(net, held);
  const info = { round, files: use.length, positions: data.n, before, after, trainMinutes: +((Date.now() - t0) / 60000).toFixed(1) };
  fs.mkdirSync('out', { recursive: true }); fs.writeFileSync('out/net.json', N.save(new N.Net(net), info));
  await each((j) => ['check', j, round]); const rows = { hard: [], old: [] }; for (let j = 0; j < PROCS; j++) { const c = JSON.parse(fs.readFileSync(`out/check-${j}.json`, 'utf8')); rows.hard.push(...c.hard); rows.old.push(...c.old); fs.unlinkSync(`out/check-${j}.json`); }
  info.vsHard = A.summary(rows.hard); if (rows.old.length) info.vsThreeRoundsEarlier = A.summary(rows.old); fs.writeFileSync('out/report.json', JSON.stringify(info, null, 1)); console.log(JSON.stringify(info));
  if (!small && river && round >= 3 && info.vsThreeRoundsEarlier.hi < 50) { console.log('STOP: clearly worse than three rounds earlier'); process.exitCode = 1; }
  if (!small && round >= 3 && info.vsHard.hi < 50) { console.log('STOP: still clearly below Hard after round 3'); process.exitCode = 1; }
}
if (require.main === module) {
  const [, , what, a, b] = process.argv, fail = (e) => { console.error(e); process.exitCode = 1; };
  if (what === 'play') each((j) => ['slot', a, +b * PROCS + j]).catch(fail); else if (what === 'slot') playSlot(+a, +b); else if (what === 'learn') learn(+a).catch(fail); else if (what === 'check') checkSlot(+a, +b);
}
module.exports = { SIZE, SEED };
