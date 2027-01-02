/* Runs the Expert's thinking (js/expert-search.js) away from the page. js/expert.js sends {id, load} once, then
 * {id, table, seed, ms, sent}; the answer is {id, move} or {id, error}. Bump the ?v= here with the files. */
importScripts('tiles.js?v=5', 'expert-search.js?v=2');
self.onmessage = (e) => {
  const q = e.data;
  try {
    if (q.load) { self.CarcExpertSearch.think(q.table, 1, 250); self.postMessage({ id: q.id }); return; }   // one short think on an empty table, so the first real move isn't slower
    // on a slow device the question itself can arrive late: that comes off the clock (half a second at most, the device may have slept)
    const wait = Math.max(0, Math.min(500, Date.now() - q.sent)) || 0;
    self.postMessage({ id: q.id, move: self.CarcExpertSearch.think(q.table, q.seed, q.ms && q.ms - wait) });
  } catch (err) { self.postMessage({ id: q.id, error: String((err && err.message) || err) }); }
};
