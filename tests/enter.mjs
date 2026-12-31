// The site opens on the cards (tests/start-ui.mjs tests those). The older page tests start at the table:
// Continue with the saved game, or else a new game from the base card. Does nothing on a page already at the table.
export async function enter(page) {
  await page.waitForFunction(() => window.CarcApp && document.querySelector('[data-st-card], #world'));
  await page.evaluate(() => {
    const go = document.querySelector('[data-st-go]'), card = document.querySelector('[data-st-card="base"]');
    if (!card || !card.offsetParent) return;
    if (go) go.click(); else { card.click(); document.querySelector('#btn-new-go').click(); }
  });
  await page.waitForSelector('#world');
}
