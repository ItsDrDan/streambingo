# Stream Bingo

Bingo for a Twitch stream. Viewers open one link, type a name and get their own card. No account or app.

- `/` start page · `/<room>` phone card · `/host` controls · `/<room>/show` stream page (`?bar` = bottom bar, `?mute` = no sounds)
- The server (`src/worker.js`) makes the cards, draws the numbers and checks every win. Rules and shapes are in `public/bingo.js`.
- Looks: Bingo hall and ValoraPlays (`public/valora.js`; emotes load from Twitch and BetterTTV, no copies here).
- A player who leaves stays in play for 3 minutes, so a locked phone does not lose. A late card never starts closer than the typical player.
- `src/namefilter.js` is a copy of `finalexam/assets/namefilter.js`: when this is published, add it to `catalog/shared-files.json`.

Run it: `../kvk/bot/node_modules/.bin/wrangler dev --port 8799`. Test it: `node test/run.mjs 300` and `node test/auto.mjs 20`.
Publish (only with Dr. Dan's OK): `wrangler deploy`.
