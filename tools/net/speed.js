// How long things take on this computer, with an untrained net of the pilot's size (speed does not depend on the weights
// much). No match is counted. Run: node tools/net/speed.js
'use strict';
const X = require('./fast.js'), S = require('./search.js'), N = require('./net.js'), D = require('./data.js'), Tr = require('./train.js'), A = require('./arena.js');
const fs = require('fs'), os = require('os'), path = require('path'), { SIZE } = require('./round.js');
const file = path.join(os.tmpdir(), 'carc-speed.bin'), show = (k, v) => console.log(k.padEnd(46), v), ms = (t) => performance.now() - t;
let recs = [], t = performance.now(); for (let i = 0; i < 300; i++) D.gameRecords(null, 9500000 + i, recs); show('round 0: ms a game', (ms(t) / 300).toFixed(1)); show('positions kept a game', (recs.length / 300).toFixed(1));
D.write(file, recs); const data = D.load([file]), raw = Tr.start(...SIZE.h, 1); show('weights', raw.w.length); show('bytes a position', (fs.statSync(file).size / recs.length).toFixed(0));
t = performance.now(); let net = Tr.fit(raw, data, { steps: 200, batch: 512, threads: 1 }); show('learning, 1 thread: ms a position', (ms(t) / 200 / 512).toFixed(3));
t = performance.now(); Tr.fit(net, data, { steps: 200, batch: 512, threads: 4 }); show('learning, 4 threads: ms a position', (ms(t) / 200 / 512).toFixed(3));
const n = new N.Net(net); recs = []; t = performance.now(); for (let i = 0; i < 20; i++) D.gameRecords(n, 9600000 + i, recs); show('later rounds: ms a game', (ms(t) / 20).toFixed(0));
for (const [k, p] of [['roll-8x48', S.roll(8, 48)], ['halving-16x6', S.halving(16, 6)], ['net1', N.net1(n)], ['net2-8x8', N.net2(n, 8, 8)], ['cut-8x12x2', N.cut(n, 8, 12, 2)], ['cut-8x12x8', N.cut(n, 8, 12, 8)]]) {
  const q = { ms: 0, n: 0, max: 0 }; for (let i = 0; i < 2; i++) A.game([p, X.hard], 9700000 + i, [q, { ms: 0, n: 0, max: 0 }], true); show(k + ': ms a move (slowest)', (q.ms / q.n).toFixed(1) + ' (' + q.max.toFixed(0) + ')');
}
fs.unlinkSync(file);
