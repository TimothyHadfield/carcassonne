// What each GitHub step runs, with all sizes and seeds in one place (docs/trained-computer-plan.md).
//   node tools/net/job.js plan            prints the jobs of the step in .github/net-run.json (for the workflow)
//   node tools/net/job.js run <part>      runs one job: 4 processes, results in out/
//   node tools/net/job.js merge <dir>     joins the results of all jobs and prints the table
'use strict';
const fs = require('fs'), path = require('path'), { fork } = require('child_process');
const X = require('./fast.js'), S = require('./search.js'), A = require('./arena.js');
const PROCS = +process.env.PROCS || 4;

// name -> [player, number of seeds (two games each)]. Every match is against Hard.
const MATCHES = {
  screen: () => ({ 'look2-12': [S.look2(12), 500], 'look2-40': [S.look2(40), 500], 'roll-8x16': [S.roll(8, 16), 400], 'roll-8x48': [S.roll(8, 48), 200] }),
};
const STEPS = {
  screen: { parts: 3, seed: 100000, minutes: 52 },
};
const cfg = () => JSON.parse(fs.readFileSync(process.env.RUN_FILE || path.join(__dirname, '../../.github/net-run.json'), 'utf8'));

// one process: its share of the seeds; stops at the time limit, whatever the scores are
function child(step, slot, slots) {
  const o = STEPS[step], M = MATCHES[step](), names = Object.keys(M), rows = {}, time = {}, t0 = Date.now(), most = Math.max(...names.map((k) => M[k][1]));
  names.forEach((k) => { rows[k] = []; time[k] = { ms: 0, n: 0, max: 0 }; });
  for (let i = slot; i < most; i += slots) for (const k of names) {
    if (i >= M[k][1] || Date.now() - t0 > o.minutes * 60000) continue;
    rows[k].push([i, ...A.pair(M[k][0], X.hard, o.seed + i, time[k])]);
  }
  fs.mkdirSync('out', { recursive: true }); fs.writeFileSync(`out/${step}-${slot}.json`, JSON.stringify({ step, rows, time, wanted: names.map((k) => [k, M[k][1]]), minutes: (Date.now() - t0) / 60000 }));
}
function merge(dir) {
  const rows = {}, time = {}; let want = {}, hours = 0;
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const f = path.join(d, e.name); if (e.isDirectory()) return walk(f); if (!/^[a-z]+-\d+\.json$/.test(e.name)) return;
    const j = JSON.parse(fs.readFileSync(f, 'utf8')); want = Object.fromEntries(j.wanted); hours += j.minutes / 60;
    for (const k in j.rows) { (rows[k] = rows[k] || []).push(...j.rows[k]); const t = time[k] = time[k] || { ms: 0, n: 0, max: 0 }; t.ms += j.time[k].ms; t.n += j.time[k].n; t.max = Math.max(t.max, j.time[k].max); }
  });
  walk(dir); console.log('| player vs Hard | games (wanted) | wins % | 95% | margin | ms a move (max) |\n|---|---|---|---|---|---|');
  for (const k in rows) { const s = A.summary(rows[k].map((r) => r.slice(1))); console.log(`| ${k} | ${s.games} (${2 * want[k]}) | ${s.winPct} | ${s.lo} to ${s.hi} | ${s.margin} ± ${s.marginCi} | ${(time[k].ms / time[k].n).toFixed(1)} (${time[k].max.toFixed(0)}) |`); }
  console.log(`\nprocess-hours used: ${hours.toFixed(2)}`);
}
if (require.main === module) {
  const [, , what, a, b, c] = process.argv;
  if (what === 'plan') { const s = cfg().step; if (!STEPS[s]) throw new Error('unknown step ' + s); console.log('parts=' + JSON.stringify(Array.from({ length: STEPS[s].parts }, (_, i) => i))); console.log('step=' + s); }
  else if (what === 'run') {
    const s = cfg().step, n = STEPS[s].parts * PROCS; let bad = 0;
    for (let j = 0; j < PROCS; j++) fork(__filename, ['child', s, +a * PROCS + j, n]).on('exit', (x) => { if (x) { bad = 1; process.exitCode = 1; console.log('a process failed'); } });
  } else if (what === 'child') child(a, +b, +c); else if (what === 'merge') merge(a);
}
module.exports = { STEPS, MATCHES, merge };
