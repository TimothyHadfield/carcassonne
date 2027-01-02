/* Runs the Expert's thinking (js/expert-search.js) away from the page. js/expert.js sends {id, load, table} once for each kind of game (with 2 players also net, the
 * network's file), then
 * {id, table, seed, ms, sent}; the answer is {id, move} or {id, error}. Bump the ?v= here with the files. */
importScripts('tiles.js?v=5', 'expert-search.js?v=4', 'expert-net.js?v=2');
const nets = {};   // the network of the base game and the one of The River
self.onmessage = (e) => {
  const q = e.data;
  try {
    const two = q.table.n === 2, kind = q.table.river ? 'river' : 'base';   // 2 players: the trained network; 3-5: the look-ahead. Never one for the other
    if (q.load) {   // and one short think on an empty table, so the first real move isn't slower
      if (two) { nets[kind] = self.CarcExpertNet.open(q.net, kind); self.CarcExpertNet.think(nets[kind], q.table, 250); } else self.CarcExpertSearch.think(q.table, 1, 250);
      self.postMessage({ id: q.id }); return;
    }
    // on a slow device the question itself can arrive late: that comes off the clock (half a second at most, the device may have slept)
    const wait = Math.max(0, Math.min(500, Date.now() - q.sent)) || 0;
    const ms = q.ms && q.ms - wait;
    self.postMessage({ id: q.id, move: two ? self.CarcExpertNet.think(nets[kind], q.table, ms) : self.CarcExpertSearch.think(q.table, q.seed, ms) });
  } catch (err) { self.postMessage({ id: q.id, error: String((err && err.message) || err) }); }
};
