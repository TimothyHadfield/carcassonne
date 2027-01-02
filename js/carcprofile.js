// Carcassonne's part of the player profile (shared kit: js/profile.js, never edit that one here):
// the computer levels' ratings, the achievement list and turning a finished game into a result.
(function (root) {
  'use strict';
  // Elo of each level from the measured one-on-one games (tools/sim.js, 400 games each, 2026-10-27):
  // Hard beats Medium 78.5% (+225). Medium beats Easy 95.5% (+530, capped at +400). Easy anchored at 1000.
  // Expert beats Hard 90.8% (+398, 300 games, 2027-01-02, docs/expert-level.md).
  const LEVELS = [
    { id: 'easy', name: 'Easy', rating: 1000 },
    { id: 'medium', name: 'Medium', rating: 1400 },
    { id: 'hard', name: 'Hard', rating: 1625 },
    { id: 'expert', name: 'Expert', rating: 2025 },
  ];
  const RANK = { easy: 0, medium: 1, hard: 2, expert: 3 };
  const won = (c) => !!(c.last && c.last.won);
  const ex = (c) => (c.last && c.last.extra) || {};
  const achievements = () => [
    { id: 'first', title: 'First win', desc: 'Win a game', test: (c) => c.stats.wins >= 1 },
    { id: 'medium', title: 'Builder', desc: 'Beat Medium', test: (c) => won(c) && RANK[c.last.level] >= 1 },
    { id: 'hard', title: 'Master builder', desc: 'Beat Hard', test: (c) => won(c) && RANK[c.last.level] >= 2 },
    { id: 'crowd', title: 'Full table', desc: 'Win against 4 computers', test: (c) => won(c) && ex(c).players >= 5 },
    { id: 'city', title: 'Cathedral town', desc: 'Finish a city worth 20 or more', test: (c) => ex(c).city >= 20 },
    { id: 'road', title: 'Long road', desc: 'Finish a road worth 8 or more', test: (c) => ex(c).road >= 8 },
    { id: 'monks', title: 'Abbot', desc: 'Finish 3 monasteries in one game', test: (c) => ex(c).monks >= 3 },
    { id: 'farm', title: 'Farmer', desc: 'Score 15 or more from farms in one game', test: (c) => ex(c).farm >= 15 },
    { id: 'hundred', title: 'Hundred', desc: 'Score 100 points in a game', test: (c) => ex(c).score >= 100 },
    { id: 'streak', title: 'Hat trick', desc: 'Win 3 in a row', test: (c) => c.stats.bestStreak >= 3 },
    { id: 'daily', title: 'Daily player', desc: '3-day Daily streak', test: (c) => c.daily.streak >= 3 },
  ];

  // What `me` did this game, from the scoring log ({kind, who, pts, end}).
  function extra(st, me, log, seats) {
    const o = { players: seats.length, score: st.scores[me] || 0, farm: (st.bd[me] && st.bd[me].farm) || 0, city: 0, road: 0, monks: 0 };
    for (const e of log || []) {
      if (e.end || !e.who || !e.who.includes(me)) continue;
      if (e.kind === 'city') o.city = Math.max(o.city, e.pts);
      if (e.kind === 'road') o.road = Math.max(o.road, e.pts);
      if (e.kind === 'cloister') o.monks++;
    }
    return o;
  }

  // A game (finished, or quit after your first move = a loss) -> Profile.recordResult input.
  // helped: Hint, hint numbers, study mode or Undo was used -> "with help", not rated.
  // Only one person against computers counts against a level; more people at this phone = pass and play.
  function result(g, me, opts) {
    opts = opts || {};
    const st = g.st, seats = g.seats;
    const x = extra(st, me, g.log, seats);
    const top = Math.max(...st.scores);
    const best = st.scores.map((v, i) => (v === top ? i : -1)).filter((i) => i >= 0);
    const finished = !!st.over;
    const iWon = finished && best.length === 1 && best[0] === me;
    const draw = finished && best.length > 1 && best.includes(me);
    if (opts.online) return { mode: 'online', won: iWon, draw, score: x.score, extra: x };
    if (seats.filter((k) => k === 'you').length > 1) return { mode: 'friends', won: null, score: x.score, extra: x };
    const levels = seats.filter((k, i) => i !== me && RANK[k] != null);
    const level = levels.length ? levels.reduce((a, b) => (RANK[b] > RANK[a] ? b : a)) : null;   // the strongest computer at the table
    const mode = opts.helped ? 'help' : 'computer';
    return { mode, level: mode === 'computer' ? level : null, won: iWon, draw, score: x.score, daily: !!opts.daily, extra: x };
  }

  // ---- the game log (kit 2.0): names for the Stats tab and one game's own numbers
  const LOG = { scoreName: 'Points', othersName: 'Best opponent', roundsName: 'Your tiles', note: 'No undo, hints or study mode. Quitting is a loss.',
    x: { city: { name: 'City points', dp: 1 }, road: { name: 'Road points', dp: 1 }, monks: { name: 'Monastery points', dp: 1 }, farm: { name: 'Farm points', dp: 1 },
      late: { name: 'Points scored at the end', dp: 1 }, big: { name: 'Best finished city', dp: 1 }, gave: { name: 'Points lost per tile vs Hard', dp: 2 } } };
  const variant = (o) => ['Base game', o.river ? 'River' : '', o.ic ? 'Inns' : '', o.tb ? 'Traders' : '', +o.hand > 1 ? 'hand of ' + o.hand : '', o.farmers === false ? 'no farmers' : ''].filter(Boolean).slice(o.river || o.ic || o.tb ? 1 : 0).join(', ');
  const seatOf = (st, me) => { const n = st.scores.length; return st.opts.first == null ? null : (me - st.opts.first + n) % n + 1; };
  // vals: what each of my tiles gave up against Hard's best spot (expected points)
  function details(g, me) {
    const st = g.st, bd = st.bd[me] || {}, log = (g.log || []).filter((e) => e.who && e.who.includes(me)), vals = g.vals || [];
    return { score: st.scores[me], others: st.scores.filter((_, i) => i !== me), rounds: (g.tiles && g.tiles[me]) || null, players: st.scores.length, seat: seatOf(st, me), variant: variant(st.opts),
      x: { city: bd.city, road: bd.road, monks: bd.cloister, farm: bd.farm, late: st.final ? st.final.filter((e) => e.who.includes(me)).reduce((a, e) => a + e.pts, 0) : null,
        big: log.filter((e) => !e.end && e.kind === 'city').reduce((a, e) => Math.max(a, e.pts), 0), gave: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null } };
  }

  const api = { LEVELS, RANK, achievements, result, extra, LOG, variant, seatOf, details };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CarcProfile = api;
})(typeof window !== 'undefined' ? window : globalThis);
