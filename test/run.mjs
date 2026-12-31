/* Full test against a local server: npx wrangler dev, then node test/run.mjs [players] [url] */
import assert from 'node:assert/strict';
import { PATTERNS, active, marked, status, makeCard, cleanPatterns, ALL } from '../public/bingo.js';
const N = +process.argv[2] || 300, URL_ = process.argv[3] || 'http://127.0.0.1:8799', sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, what, ms = 15000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw Error('timed out: ' + what); await sleep(15); } };

/* rules */
for (let i = 0; i < 500; i++) { const c = makeCard(); assert.equal(new Set(c).size, 25); c.forEach((n, j) => n ? assert(n > j % 5 * 15 && n <= j % 5 * 15 + 15) : assert.equal(j, 12)); }
const bits = m => m.toString(2).replace(/0/g, '').length;
assert.equal(new Set(PATTERNS.map(p => p.id)).size, PATTERNS.length);
assert.deepEqual(Object.fromEntries(PATTERNS.map(p => [p.id, [p.masks.length, bits(p.masks[0])]])), { line: [12, 5], row: [5, 5], col: [5, 5], diag: [2, 5], corners: [1, 4], stamp: [4, 4], two: [66, 10], plus: [1, 9], x: [1, 9], t: [1, 9], l: [1, 9], nine: [1, 9], smile: [1, 7], diamond: [1, 8], arrow: [1, 9], crown: [1, 13], heart: [1, 16], frame: [1, 16], checker: [1, 13], blackout: [1, 25], longgum: [1, 13], merlin: [1, 17], harlow: [1, 12] });
for (const p of PATTERNS) for (const m of p.masks) { assert.equal(status(m | 1 << 12, [p]).need, 0); const b = [...Array(25).keys()].find(i => i !== 12 && m >> i & 1); const st = status((m | 1 << 12) & ~(1 << b), [p]); if (p.masks.length === 1) { assert.equal(st.need, 1); assert.equal(st.miss, 1 << b); } }
assert.deepEqual(cleanPatterns(['nope'], 5).pats, ['line']); assert.deepEqual(cleanPatterns(['custom'], 1 << 12).pats, ['line']);
console.log('rules ok:', PATTERNS.length, 'patterns');

const conn = (code, hello) => new Promise((ok, no) => { const w = new WebSocket(URL_.replace('http', 'ws') + '/api/room/' + code), c = { w, s: null, me: null, h: null, log: [], won: [], send: o => w.send(JSON.stringify(o)) }; w.onopen = () => { c.send(hello); ok(c); }; w.onerror = no; w.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 's') c.s = m; else if (m.t === 'me') c.me = m; else if (m.t === 'h') c.h = m; else if (m.t === 'won') c.won.push(m); else c.log.push(m); }; });
const make = async code => (await fetch(URL_ + '/api/new', { method: 'POST', body: JSON.stringify({ code }) })).json();
const code = 'test_' + Date.now().toString(36) + process.pid, room = await make(code); assert(room.key);
assert.match((await make(code)).error, /taken/); assert((await make('host')).error); assert((await make('a b')).error);
const bad = await conn(code, { t: 'hello', r: 'h', key: 'wrong' }); await until(() => bad.log.length, 'bad key'); bad.send({ t: 'start' });
const gone = await conn('no_such_room', { t: 'hello', r: 'p', n: 'Bob' }); await until(() => gone.log[0]?.t === 'gone', 'missing room');
const host = await conn(code, { t: 'hello', r: 'h', key: room.key }); await until(() => host.s && host.h, 'host'); assert.equal(host.s.phase, 'lobby');
let t = Date.now(); const ps = []; for (let i = 0; i < N; i += 50) ps.push(...await Promise.all([...Array(Math.min(50, N - i))].map((_, j) => conn(code, { t: 'hello', r: 'p', n: 'viewer' + (i + j) }))));
await until(() => ps.every(p => p.me), 'cards'); await until(() => host.s.on === N, 'player count');
assert.equal(new Set(ps.map(p => p.me.card.join())).size, N); console.log(N, 'players joined, every card different,', Date.now() - t, 'ms');
const dup = await conn(code, { t: 'hello', r: 'p', n: 'viewer0' }); await until(() => dup.me, 'dup'); assert.equal(dup.me.n, 'viewer0 (2)'); host.send({ t: 'kick', id: dup.me.id }); // people who leave stay in play for 3 minutes, so take the extra out

const rude = await conn(code, { t: 'hello', r: 'p', n: 'sh1t' }); await until(() => rude.log.length, 'name filter'); assert.equal(rude.log[0].t, 'err');
ps[0].send({ t: 'start' }); ps[0].send({ t: 'call' }); ps[0].send({ t: 'kick', id: ps[1].me.id }); await sleep(200); assert.equal(host.s.phase, 'lobby'); assert.equal(ps[1].log.length, 0);

/* automatic game; my own check of every card must agree with the server */
const need = (p, ids) => status(marked(p.me.card, host.s.calls), active(ids, host.s.custom)).need;
let slow = 0; const call = async () => { const c = host.s.calls.length, t = Date.now(); host.send({ t: 'call', c }); host.send({ t: 'call', c }); await until(() => host.s.calls.length === c + 1 && ps.every(p => p.s.calls.length === c + 1), 'call'); slow = Math.max(slow, Date.now() - t); await sleep(5); assert.equal(host.s.calls.length, c + 1); };
const hasWon = p => p.won.some(w => w.g === host.s.game && w.r === host.s.round);
const round = async ids => { const done = new Set(ps.filter(hasWon).map(p => p.me.id)); while (host.s.phase === 'play') { await call(); const open = ps.filter(p => !done.has(p.me.id)), won = open.filter(p => need(p, ids) === 0), one = open.filter(p => need(p, ids) === 1); assert.equal(host.s.phase === 'won', won.length > 0); assert.deepEqual(open.filter(hasWon).map(p => p.me.id).sort(), won.map(p => p.me.id).sort()); assert.equal(host.s.rw, done.size + won.length); won.forEach(p => assert.equal(p.won.at(-1).tie, won.length - 1)); assert.equal(host.s.close[0], one.length); assert.equal(new Set(host.s.calls).size, host.s.calls.length); } };
ps[0].send({ t: 'look', look: 'valora' }); host.send({ t: 'look', look: 'nope' }); await sleep(100); assert.equal(host.s.look, 'classic'); host.send({ t: 'look', look: 'valora' }); await until(() => ps.every(p => p.s.look === 'valora'), 'look');
host.send({ t: 'set', pats: ['line'] }); host.send({ t: 'start' }); await until(() => host.s.phase === 'play', 'start'); await round(['line']); console.log('any line won on ball', host.s.calls.length, 'by', host.s.rw);
host.send({ t: 'keep' }); await until(() => host.s.phase === 'play', 'keep'); await round(['line']);
await until(() => host.h.have, 'have'); host.send({ t: 'next', pats: ['x', 'custom'], custom: 0b11111 }); await until(() => host.s.round === 2, 'next'); if (host.s.phase === 'play') await round(['x', 'custom']);
const late = await conn(code, { t: 'hello', r: 'p', n: 'late' }); await until(() => late.me, 'late'); assert(need(late, ['x', 'custom']) >= 1); host.send({ t: 'kick', id: late.me.id }); // people who leave stay in play for 3 minutes, so take the extra out
 await until(() => host.s.on === N, 'late left');
host.send({ t: 'next', pats: ['blackout'], custom: 0 }); await until(() => host.s.round === 3, 'blackout'); await round(['blackout']); console.log('blackout on ball', host.s.calls.length, '| slowest call to reach everybody', slow, 'ms');
/* reconnect keeps the card */
const old = ps[0].me; ps[0].w.close(); await until(() => host.s.on === N - 1, 'left'); ps[0] = await conn(code, { t: 'hello', r: 'p', id: old.id, tok: old.tok }); await until(() => ps[0].me && ps[0].s, 'back'); assert.deepEqual(ps[0].me.card, old.card);
const thief = await conn(code, { t: 'hello', r: 'p', id: ps[2].me.id, tok: 'x', n: 'thief' }); await until(() => thief.me, 'thief'); assert.notEqual(thief.me.id, ps[2].me.id); host.send({ t: 'kick', id: thief.me.id }); // people who leave stay in play for 3 minutes, so take the extra out

/* new game in tap mode */
const before = ps.map(p => p.me.card.join()); host.send({ t: 'new' }); await until(() => host.s.phase === 'lobby' && ps.every((p, i) => p.me.card.join() !== before[i]), 'new cards');
host.send({ t: 'set', mode: 'tap', pats: ['corners'] }); host.send({ t: 'start' }); await until(() => host.s.phase === 'play' && host.s.mode === 'tap', 'tap'); 
await until(() => ps.every(p => p.s.mode === 'tap'), 'tap everywhere');
const all75 = [...Array(75)].map((_, i) => i + 1); ps[3].send({ t: 'bingo', marks: all75 }); await until(() => ps[3].log.at(-1)?.t === 'no', 'false claim'); assert.equal(ps[3].log.at(-1).wait, 5000); ps[3].send({ t: 'bingo', marks: all75 }); await until(() => ps[3].log.length > 1 && ps[3].log.at(-1).wait < 5000, 'still waiting'); let w; while (!(w = ps.find((p, i) => i !== 3 && need(p, ['corners']) === 0))) await call(); assert.equal(host.s.phase, 'play');
w.send({ t: 'bingo' }); await until(() => w.log.at(-1)?.t === 'no', 'claim with nothing marked'); assert.equal(host.s.phase, 'play'); await sleep(5100);
w.send({ t: 'bingo', marks: w.me.card.filter(n => host.s.calls.includes(n)) }); await until(() => host.s.phase === 'won', 'claim'); await until(() => hasWon(w), 'winner told'); assert.equal(host.s.win.at(-1).n, w.me.n); console.log('tap mode ok');
host.send({ t: 'kick', id: w.me.id }); await until(() => w.log.at(-1)?.t === 'kicked' && host.s.phase === 'play', 'kick');
ps.splice(ps.indexOf(w), 1);
await until(() => !host.h.log.some(x => x.id === w.me.id && x.g === host.s.game), 'removed winner leaves the list');
const ask = async (n, dev, extra) => { const c = await conn(code, { t: 'hello', r: 'p', n, dev, ...extra }); await until(() => c.me || c.log.length, 'answer for ' + n); c.w.close(); return c.me ? 'in' : c.log[0].why || 'name'; };
assert.equal(await ask(w.me.n), 'ban'); for (const n of ['b!tch', 'fu\u0441k', 'discord.gg-free', 'Valora_Plays', 'VaIoraPlays', 'h0st', 'www.x.com', code]) assert.equal(await ask(n), 'name', n);
assert.equal(await ask('Valora', '', { hk: room.key }), 'in'); for (const n of ['Dr.Dan_420', 'xX_potato_Xx', 'Zoë', 'crowmom!', 'Discord_Dan', 'Mod_Squad']) assert.equal(await ask(n), 'in', n);
const dev = await conn(code, { t: 'hello', r: 'p', n: 'troll', dev: 'd1' }); await until(() => dev.me, 'troll'); host.send({ t: 'kick', id: dev.me.id }); await until(() => dev.log.at(-1)?.t === 'kicked', 'troll out'); assert.equal(await ask('new_name', 'd1'), 'ban'); host.send({ t: 'unban' }); await sleep(100); assert.equal(await ask('new_name', 'd1'), 'in');
host.send({ t: 'lock', on: true }); await until(() => host.s.locked, 'lock'); assert.equal(await ask('latecomer'), 'locked'); const q = await conn(code, { t: 'hello', r: 'p', id: ps[5].me.id, tok: ps[5].me.tok }); await until(() => q.me, 'locked room lets players back'); q.w.close(); host.send({ t: 'lock', on: false }); await until(() => !host.s.locked, 'unlock'); console.log('names, removals and lock ok');
/* automatic calling */
const c0 = host.s.calls.length; host.send({ t: 'auto', sec: 4 }); await until(() => host.s.calls.length >= c0 + 2, 'auto caller', 12000).catch(e => { console.log(JSON.stringify({ c0, n: host.s.calls.length, phase: host.s.phase, auto: host.s.auto, nextIn: host.s.nextIn, state: host.w.readyState })); throw e; }); host.send({ t: 'auto', sec: 0 }); await sleep(5000); assert(host.s.calls.length <= c0 + 3); console.log('automatic caller ok'); 
/* everybody wins at once */
host.send({ t: 'new' }); await until(() => host.s.phase === 'lobby', 'tie game'); host.send({ t: 'set', mode: 'auto', pats: ['blackout'] }); host.send({ t: 'start' }); await until(() => host.s.phase === 'play', 'tie start'); while (host.s.phase === 'play') await call(); for (let i = 0; host.s.calls.length < 75 && i < 75; i++) { host.send({ t: 'keep' }); await until(() => host.s.phase === 'play', 'keep on'); while (host.s.phase === 'play' && host.s.calls.length < 75) await call(); }
const live = ps, n0 = live.map(p => p.won.length); host.send({ t: 'next', pats: ['line'], custom: 0 }); await until(() => host.s.round === 2 && live.every((p, i) => p.won.length === n0[i] + 1), 'every tied winner told'); assert(host.s.rw >= live.length); assert(host.s.win.length <= 12); console.log('tie of', host.s.rw, 'ok, all told'); console.log('ALL PASSED'); process.exit(0);
