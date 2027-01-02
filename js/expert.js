/* The "Expert" level, page side. The thinking always runs in js/expert-worker.js, never here: with 2 players
 * a trained network (js/expert-net.js), with 3-5 the look-ahead (js/expert-search.js).
 *   CarcExpert.can(opts, players)  does it play these rules?
 *   CarcExpert.choose(st)          -> Promise of an action for the player to move
 *   CarcExpert.stop()              forget the move being thought about
 * It is handed a "table": what anybody at the table can see. The bag goes in as HOW MANY of each tile are left, never in
 * order. The move that comes back must be legal by js/engine.js, or it counts as a failure. It never falls back to
 * another level: a failure is an error the page shows.
 */
(function () {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const T = node ? require('./tiles.js') : self.CarcTiles;
  const E = node ? require('./engine.js') : self.CarcEngine;
  const WORKER = 'js/expert-worker.js?v=4';
  // The networks' weights, 0.13 MB each, one for the base game and one for The River: fetched on the Expert's first turn with 2 players and kept for offline from then on.
  // In two pieces on purpose: sw.js saves every file name it can read in a script for everybody.
  const NET = { base: 'js/expert-net.' + 'bin?v=2', river: 'js/expert-river.' + 'bin?v=1' };
  const THINK_MS = 1100;     // the clock for slow devices, a fast one is done long before; such a device adds up to half a second on the way (docs/expert-level.md)
  const ANSWER_MS = 15000;   // no answer after this long, with the page in sight = broken
  const SIZES = [2, 3, 4, 5];   // players it was measured with, all passed (docs/expert-level.md)
  const KNOWN = T.TYPES.findIndex((t) => t.set === 'ic');   // land and river tiles

  const rulesOk = (o) => o.farmers !== false && o.farm !== '1st' && +o.smallCity !== 2 && !o.ic && !o.tb && !(+o.hand > 1);
  const can = (o, players) => rulesOk(o) && SIZES.includes(players) && (!o.river || +players === 2);   // The River: only the network, 2 players

  function table(st) {
    const left = new Array(KNOWN).fill(0);
    for (const t of st.bag) left[t]++;
    return {
      n: st.n, turn: st.turn, cur: st.cur, scores: st.scores.slice(), meeples: st.meeples.slice(), left, river: !st.opts.river ? null : st.river ? [st.river.x, st.river.y, st.river.from, st.river.turn] : [],   // the river's open end; [] once it is finished
      tiles: Object.keys(st.board).map((k) => { const b = st.board[k], [x, y] = k.split(',').map(Number); return [x, y, b.t, b.r, b.m ? b.m[0] : -1, b.m ? b.m[1] : -1]; }),
    };
  }
  // The answer as an action, checked by the site's own rules.
  function action(st, m) {
    if (!m || !E.canPlace(st, m.x, m.y, st.cur, m.r) || (m.fi !== -1 && !E.meepleSpots(st, m.x, m.y, m.r).includes(m.fi))) throw new Error('expert: its move is not legal here');
    return { type: 'place', x: m.x, y: m.y, r: m.r, fi: m.fi, big: false };
  }

  const outOfSight = () => typeof document !== 'undefined' && document.hidden;
  const getNet = (kind) => fetch(NET[kind]).then((r) => { if (!r.ok) throw new Error('expert: network file ' + r.status); return r.arrayBuffer(); });
  /** start() makes the worker, hidden() says if the page is out of sight, get(kind) fetches a network (the tests hand in
   *  pretend ones). */
  function create(start, answerMs, hidden, get) {
    hidden = hidden || outOfSight; get = get || getNet;
    let w = null, loading = {}, ready = false, seq = 0; const file = {};
    const waiting = new Map();
    function end(err) {   // everything waiting fails; the next move starts a new worker
      const all = [...waiting.values()];
      if (w) w.terminate();
      w = null; loading = {}; ready = false; waiting.clear();
      for (const q of all) { clearInterval(q.timer); q.rej(err); }
    }
    const answer = (id, v) => { const q = waiting.get(id); if (q) { waiting.delete(id); clearInterval(q.timer); q.res(v); } };
    const ask = (msg) => wait((id) => w.postMessage(Object.assign({ id }, msg)));
    function wait(begin) {
      return new Promise((res, rej) => {
        const id = ++seq;
        // Small steps, not one long timer: a phone stops the worker while you are in another app, and a page that was
        // asleep gets one late step, not the whole time it slept.
        let left = 20;
        const timer = setInterval(() => { if (!hidden() && --left <= 0) end(new Error('expert: no answer')); }, (answerMs || ANSWER_MS) / 20);
        waiting.set(id, { res, rej, timer });
        begin(id);
      });
    }
    function load(players, river) {
      const two = players === 2, kind = !two ? 'look' : river ? 'river' : 'base';
      if (loading[kind]) return loading[kind];
      if (!w) try {
        const mine = w = start();
        w.onmessage = (e) => {
          const d = e.data || {};
          if (w !== mine) return;
          if (d.error) { end(new Error(d.error)); return; }
          answer(d.id, d);
        };
        w.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); if (w === mine) end(new Error('expert: ' + ((e && e.message) || 'worker'))); };
      } catch (e) { w = null; return Promise.reject(e); }
      const first = (net) => ask({ load: true, table: table(E.newGame({ players: two ? 2 : 3, seed: 1, river: kind === 'river' })), net });
      const bytes = () => wait((id) => get(kind).then((f) => answer(id, f), (e) => { if (waiting.has(id)) end(e); }));
      const all = !two ? first() : file[kind] ? first(file[kind]) : bytes().then((f) => first(f).then(() => { file[kind] = f; }));   // kept only once the worker took it
      return (loading[kind] = all.then(() => { ready = true; }));
    }
    // One failure is tried again quietly, with a new worker; the second is an error.
    async function choose(st, seed) {
      try { return await once(st, seed); } catch (e) { if (/stopped/.test(e.message)) throw e; return once(st, seed); }
    }
    async function once(st, seed) {
      const tb = table(st);
      await load(st.n, st.opts.river);
      const a = await ask({ table: tb, seed: seed == null ? (Math.random() * 2 ** 32) >>> 0 : seed, ms: THINK_MS, sent: Date.now() });
      try { return action(st, a.move); } catch (e) { end(e); throw e; }
    }
    // A move nobody waits for any more: stop it, or the next one would have to wait its turn.
    function stop() { if (waiting.size) end(new Error('expert: stopped')); }
    return { load, choose, stop, get ready() { return ready; } };
  }

  const page = node ? null : create(() => new Worker(WORKER));
  // Keep the networks it has used for offline. The first visit has no service worker yet and a new build starts an empty store, so ask
  // for it by name, now and when a new one takes over.
  const kept = new Set();
  function keep(kind) {
    const s = self.navigator && navigator.serviceWorker; if (!s) return;
    const ask = () => s.ready.then((r) => { if (r.active) r.active.postMessage({ type: 'pwa:cache', urls: [...kept].map((k) => new URL(NET[k], document.baseURI).href) }); }).catch(() => {});
    if (!kept.size) s.addEventListener('controllerchange', ask); kept.add(kind); ask();
  }
  const api = { can, rulesOk, SIZES, THINK_MS, table, action, create, load: (n, river) => page.load(n, river), choose: (st, seed) => page.choose(st, seed).then((a) => { const kind = st.opts.river ? 'river' : 'base'; if (st.n === 2 && !kept.has(kind)) keep(kind); return a; }), stop: () => page.stop(), ready: () => page.ready };
  if (node) module.exports = api; else self.CarcExpert = api;
})();
