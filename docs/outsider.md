# An outsider as yardstick (2027-01-02)

Until now our computers only met each other, and all of them were raised on Hard. So the 2-player Expert (the page's own `js/expert-net.js`) plays 200 games against a computer somebody else wrote: **`LegacyAiPlayer` of JCloisterZone 4.6.1**, base game, both programs' usual rules (3 points a city for farms, 4 for a 2-tile city).

**The bar, written before any counted game: the lower 95% bound of our wins is above 80%.** 100 seeds (900000+), each twice with the seats swapped, one run (`outsider/match`), read once. It decides nothing about shipping. Below the bar: our rivals have been too much alike, and the next training gets other rivals.

- Their program hosts the game and draws the tiles; ours learns a tile when it is drawn. Every move is played in both engines and the scores must agree after every move, or the match stops.
- JCloisterZone is AGPL-3.0. It is fetched and built on the GitHub computer for each run, never on the laptop, never in this repo, and nothing of it goes to the site. `tools/outsider/Bridge.java` calls its classes and is AGPL-3.0 too; it stays on branch `outsider-match`, which is not merged.
- Limit: 2 job-hours.

| Run | Result |
|---|---|
| tries (`outsider/try...`, 4 seeds, not counted) | 53332667391 works: 8 games, scores equal after every move (we won 7). Three tries before it only failed to build |
| **counted** | **PASSED**, 53332919101, read once: **94.0% of 200 games (90.8 to 97.2)**, 109 to 77 points on average, 138 ms a move against their 62; scores equal after every move. Its first 4 seeds are the try's 8 games (one of them lost). 0.1 job-hours |
