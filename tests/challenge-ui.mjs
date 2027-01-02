// Challenge games + game log, headless: node tests/challenge-ui.mjs <url> [shotDir]
import { check } from '../../_profile/tools/challenge-check.mjs';
// one tile of my own, picked by the Easy computer (true when the game is over)
const step = (p) => p.evaluate(() => { const g = CarcApp.state.game; if (!g || g.st.over) return true; if (CarcApp.isHumanTurn()) CarcApp.submit(CarcAI.choose(g.st, 'easy')); return CarcApp.state.game.st.over; });
const tab = (p, t) => p.click(`#tabs [data-tab="${t}"]`);
await check({
  game: 'carcassonne', url: process.argv[2], out: process.argv[3],
  ready: async (p) => { await p.waitForTimeout(800); const no = p.getByText('No thanks', { exact: true }); if (await no.isVisible().catch(() => false)) await no.click(); },
  setup: async (p) => { await tab(p, 'settings'); await p.waitForTimeout(200); },
  start: async (p) => { await p.click('#btn-new'); await p.waitForTimeout(400); const d = p.locator('.pf-dlg [data-a="1"]'); if (await d.isVisible()) await d.click(); else if (await p.locator('#btn-new.armed').isVisible()) await p.click('#btn-new'); await p.waitForTimeout(400); },
  off: (p) => p.evaluate(() => { CarcApp.state.set.hints = CarcApp.state.set.study = true; window.dispatchEvent(new Event('resize')); const vis = (q) => [...document.querySelectorAll(q)].some((n) => n.offsetParent); const r = !vis('#btn-undo') && !vis('#btn-hint') && !document.querySelector('#board .cand text, #side-extra .bag'); CarcApp.state.set.hints = CarcApp.state.set.study = false; return r; }),
  move: async (p) => { for (let i = 0; i < 20 && !(await p.evaluate(() => CarcApp.state.game.moved)); i++) { await step(p); await p.waitForTimeout(200); } await p.waitForTimeout(1000); },
  resume: (p) => tab(p, 'play'),
  leave: async (p) => { await tab(p, 'settings'); await p.click('#btn-new'); },
  // the page is still open here: without the last line a computer about to move saves the game again, and the save is not gone at all
  lost: () => { const k = Object.keys(localStorage).find((x) => { try { return JSON.parse(localStorage[x]).game; } catch (e) { return 0; } }); const s = JSON.parse(localStorage[k]); s.game = null; localStorage[k] = JSON.stringify(s); Storage.prototype.setItem = () => {}; },
  finish: async (p) => { for (let i = 0; i < 2000; i++) { if (await step(p)) return; await p.waitForTimeout(40); } },
  finishMs: 4000, need: ['n', 'f', 'k', 'l', 'v', 'o', 'sc', 'os'], x: ['city', 'road', 'monks', 'farm', 'late', 'big', 'gave'],
  verify: (g, p) => p.evaluate((g) => { const s = CarcApp.state.game.st, sum = ['city', 'road', 'monks', 'farm'].reduce((a, k) => a + g.x[k], 0), t = s.moves; return sum === g.sc && g.sc === s.scores[0] && Math.abs(g.k - t / 2) <= 1 && g.x.late <= g.sc ? true : JSON.stringify([sum, g.sc, s.scores, g.k, t]); }, g),
});
