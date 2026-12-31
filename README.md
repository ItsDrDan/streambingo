# Stream Bingo

Bingo for a Twitch stream. Viewers open one link, type a name and get their own card. No account or app.

- `/` start page · `/<room>` phone card · `/host` controls · `/<room>/show` stream page (`?bar` = bottom bar, `?mute` = no sounds)
- The server (`src/worker.js`) makes the cards, draws the numbers and checks every win. Rules and shapes are in `public/bingo.js`.
- Looks: Bingo hall and ValoraPlays (`public/valora.js`; emotes load from Twitch and BetterTTV, no copies here).
- A player who leaves stays in play for 3 minutes, so a locked phone does not lose. A late card never starts closer than the typical player.
- `public/party.v1.js` (from `ItsDrDan/games`) and `public/qrcode.js` (from `ItsDrDan/finalexam`) are copies, so an owner's site needs nothing from ours.
- Saved shapes live in the room (`shapes` in `src/worker.js`, up to 24) and act like any other pattern. Test: `node test/shapes.mjs [url]`.
- Rosie Rage (ValoraPlays look, off by default): names are in `ROSIE` in `src/worker.js`. A loss counts once per round, when somebody else wins. Test: `node test/rage.mjs [url]`.
- `src/namefilter.js` is a copy of the Class Game name filter (`ItsDrDan/finalexam`, `assets/namefilter.js`).

**Put it on your own free Cloudflare account:** https://itsdrdan.github.io/streambingo/ (`docs/index.html`).

Run it: `npm install`, then `npm run dev`. Test it while it runs: `node test/run.mjs 300`, `node test/auto.mjs 20`, `node test/ui.mjs` (needs Playwright). Publish: `npm run deploy`.
