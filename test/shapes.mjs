/* Saved shapes: node test/shapes.mjs [url]. Clicks through the host page on a server you started, about 15 seconds. Needs Playwright. */
import { createRequire } from 'node:module'; import assert from 'node:assert/strict';
const { chromium } = createRequire(new URL('../../package.json', import.meta.url))('playwright');
const U = process.argv[2] || 'http://127.0.0.1:8799', shots = process.argv[3], code = 'valora_p' + Date.now().toString(36);
const { key } = await (await fetch(U + '/api/new', { method: 'POST', body: JSON.stringify({ code }) })).json(); assert(key);
const b = await chromium.launch(), errs = [];
const open = async (w, h, path) => { const c = await b.newContext({ viewport: { width: w, height: h } }); await c.addInitScript(([c, k]) => localStorage.setItem('bingo.host.' + c, JSON.stringify(k)), [code, key]); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(U + path); return p; };
const [h, show, p] = await Promise.all([open(1280, 900, '/host#' + code), open(1920, 1080, `/${code}/show?mute`), open(375, 640, '/' + code)]);
await p.fill('#name', 'shaper'); await p.click('#join button'); await p.waitForSelector('.sq');
const make = async (name, squares) => { await h.click('.pat[data-id=custom]'); for (const i of squares) await h.locator('#grid button').nth(i).click(); if (shots && name) await h.screenshot({ path: shots + 'draw.png', fullPage: true }); await h.fill('#savename', name); await h.click('#save'); await h.waitForFunction(n => [...document.querySelectorAll('.saved .pat')].some(x => x.getAttribute('aria-pressed') === 'true' && (!n || x.textContent.includes(n))), name); };
const goal = (page, sel, t) => page.waitForFunction(([s, t]) => document.querySelector(s).textContent === t, [sel, t]);
await h.click('.pat[data-id=line]').catch(() => {}); await make('Top corners', [0, 4]); await h.click('.pat[data-id=line]'); // line off again if it was still picked
if (await h.getAttribute('.pat[data-id=line]', 'aria-pressed') === 'true') await h.click('.pat[data-id=line]');
await goal(p, '#picn', 'Top corners'); await goal(show, '#goal', 'Top corners');
await make('Low corners', [20, 24]); assert.equal(await h.locator('.saved').count(), 2); await goal(show, '#goal', 'Top corners or Low corners'); await goal(p, '#picn', '2 shapes');
await make('Bottoms', [20, 24]); assert.equal(await h.locator('.saved').count(), 2, 'same squares only rename'); await goal(show, '#goal', 'Top corners or Bottoms');
if (shots) { await h.screenshot({ path: shots + 'host.png', fullPage: true }); await p.screenshot({ path: shots + 'phone.png' }); await show.screenshot({ path: shots + 'show.png' }); }
await h.click('#main'); await h.waitForFunction(() => document.querySelector('#main').textContent === 'Call the first number'); for (let i = 0; i < 76 && await h.locator('#won').isHidden(); i++) { const was = await h.locator('#tip').innerText(); await h.click('#main'); await h.waitForFunction(t => document.querySelector('#tip').textContent !== t, was); } // wait for each number, so it also works on a distant server
await p.waitForFunction(() => /^(Top corners|Bottoms) on ball/.test(document.querySelector('#overp').textContent)); await h.waitForFunction(() => /(Top corners|Bottoms), \d+ number/.test(document.querySelector('#log').textContent));
assert((await h.locator('.saved small').allInnerTexts()).some(t => /have it/.test(t)), 'counts who has it');
await h.locator('.saved .del').first().click(); await h.locator('.saved .del').first().click(); await h.waitForSelector('text=This round is using that shape'); assert.equal(await h.locator('.saved').count(), 2);
await h.click('#new'); await h.click('#new'); await h.waitForFunction(() => document.querySelector('#main').textContent === 'Start the game'); await h.reload(); await h.waitForSelector('.saved'); assert.equal(await h.locator('.saved').count(), 2, 'kept after a new game and a reload');
await h.locator('.saved .del').first().click(); assert.equal(await h.locator('.saved').count(), 2, 'one press does not delete'); await h.locator('.saved .del').first().click(); await h.waitForFunction(() => document.querySelectorAll('.saved').length === 1); await goal(show, '#goal', 'Bottoms');
await h.locator('.saved .del').click(); await h.locator('.saved .del').click(); await goal(show, '#goal', 'Any line'); assert(/Top corners|Bottoms/.test(await h.locator('#log').innerText()), 'the winner list keeps the name');
assert.equal(await h.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0); assert.deepEqual(errs, []); console.log('SAVED SHAPES PASSED'); process.exit();
