/* Clicks through the host page and one phone. node test/ui.mjs [url]. Needs playwright from ../node_modules */
import { createRequire } from 'module'; import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright'), U = process.argv[2] || 'http://127.0.0.1:8799', b = await chromium.launch(), errs = [];
const run = async (name, vp) => {
  const c = await b.newContext({ viewport: vp }), h = await c.newPage(), p = await (await b.newContext({ viewport: { width: 375, height: 640 } })).newPage(); for (const q of [h, p]) q.on('pageerror', e => errs.push(e.message)); h.setDefaultTimeout(9000); p.setDefaultTimeout(9000);
  const code = 'ui_' + name + Date.now().toString(36); await h.goto(U); await h.fill('#want', code); await h.click('#make button'); await h.waitForSelector('#host:not([hidden])');
  await p.goto(U); await p.fill('#code', code.toUpperCase()); await p.click('#join button'); await p.fill('#name', 'Tester'); await p.click('#join button'); await p.waitForSelector('.sq'); await h.waitForSelector('text=Tester');
  await h.click('.pat[data-id=corners]'); await h.click('.pat[data-id=line]'); await h.waitForFunction(() => document.querySelector('#tip').textContent === 'Playing for: Four corners');
  await h.click('#look button[data-v=valora]'); await p.waitForFunction(() => document.documentElement.dataset.look === 'valora'); await h.click('#look button[data-v=classic]'); await p.waitForFunction(() => document.documentElement.dataset.look === 'classic');
  const first = await p.locator('#card').innerText(); await h.click('#main');
  for (let i = 1; i <= 75; i++) { if (await h.locator('#won').isVisible()) break; await h.waitForFunction(() => /^Call the/.test(document.querySelector('#main').textContent)); await h.click('#main'); await h.waitForFunction(n => document.querySelectorAll('#board i.on').length === n, i); }
  await h.waitForSelector('#won:not([hidden])'); await p.waitForSelector('#over:not([hidden])'); await p.click('#overx');
  await h.click('.pat[data-id=custom]'); await h.click('.pat[data-id=corners]'); assert(await h.locator('#main').isDisabled()); for (const i of [0, 1, 2]) await h.locator('#grid button').nth(i).click(); await h.click('#main'); await h.waitForFunction(() => document.querySelector('#auto') && !document.querySelector('#tip').textContent.startsWith('Next round is for: Custom') || !document.querySelector('#won').hidden);
  await p.waitForFunction(() => document.querySelector('#picn').textContent === 'Custom shape'); await p.reload(); await p.waitForSelector('.sq'); assert.equal(await p.locator('#card').innerText(), first);
  await h.click('#new'); if (/again/.test(await h.locator('#new').innerText())) await h.click('#new'); await h.waitForFunction(() => document.querySelector('#main').textContent === 'Start the game'); await p.waitForFunction(t => document.querySelector('#card').innerText !== t, first);
  assert.equal(await h.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  await h.locator('.people button').click(); await h.locator('.people button').click(); await p.waitForSelector('text=You were removed'); console.log(name, 'ok');
};
await Promise.all([run('desk', { width: 1280, height: 860 }), run('phone', { width: 375, height: 700 })]); assert.deepEqual(errs, []); console.log('UI PASSED'); process.exit(0);
