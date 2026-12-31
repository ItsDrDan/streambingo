/* Rosie Rage: node test/rage.mjs [url]. Plays on a server you started, about 15 seconds. */
import assert from 'node:assert/strict';
const U = process.argv[2] || 'http://127.0.0.1:8799', code = 'valora_r' + Date.now().toString(36), sleep = ms => new Promise(r => setTimeout(r, ms));
const { key } = await (await fetch(U + '/api/new', { method: 'POST', body: JSON.stringify({ code }) })).json(); assert(key);
const until = async (f, what) => { const t = Date.now(); while (!f()) { if (Date.now() - t > 10000) throw Error('timed out: ' + what); await sleep(5); } };
const conn = async hello => { const w = new WebSocket(U.replace('http', 'ws') + '/api/room/' + code), c = { send: o => w.send(JSON.stringify(o)) }; w.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 's') c.s = m; if (m.t === 'h') c.h = m; if (m.t === 'me') c.me = m; }; w.onopen = () => w.send(JSON.stringify(hello)); await until(() => c.s, 'join'); return c; };
const H = await conn({ t: 'hello', r: 'h', key }), rosie = await conn({ t: 'hello', r: 'p', n: 'Calamity_Rosie' }), pal = await conn({ t: 'hello', r: 'p', n: 'pal' }); await conn({ t: 'hello', r: 'p', n: 'Rosie_fan' });
await until(() => H.h?.rage.who.length === 1, 'only Rosie is watched'); const streak = () => H.h.rage.who[0].c;
const finish = async (who) => { // tap mode, so the test picks the winner
  H.send({ t: 'set', mode: 'tap', pats: ['line'] }); H.send({ t: 'start' }); await until(() => H.s.phase === 'play', 'start');
  while (H.s.calls.length < 75) { const n = H.s.calls.length; H.send({ t: 'call', c: n }); await until(() => H.s.calls.length > n, 'call'); }
  who.send({ t: 'bingo', marks: H.s.calls }); await until(() => H.s.phase === 'won', 'bingo'); await sleep(40);
};
const again = async () => { const g = H.s.game; H.send({ t: 'new' }); await until(() => H.s.game > g && H.s.phase === 'lobby', 'new game'); };
for (let i = 1; i <= 3; i++) { await finish(pal); assert.equal(streak(), i); assert.equal(H.s.rage, null, 'off means no rage'); await again(); }
H.send({ t: 'ragetest' }); await sleep(100); assert.equal(H.s.rage, null, 'no test while off');
H.send({ t: 'rage', on: true }); await until(() => H.h.rage.on, 'on'); H.send({ t: 'rage', at: 4 }); await sleep(50); assert.equal(H.h.rage.at, 3);
await finish(pal); await again(); await finish(pal); assert.equal(H.s.rage, null); await again(); await finish(pal); assert.equal(streak(), 6); assert.equal(H.s.rage.n, 'Calamity_Rosie'); assert.equal(H.s.rage.c, 6);
rosie.send({ t: 'bingo', marks: H.s.calls }); await until(() => H.s.rage === null, 'Rosie shares the win, so no rage'); assert.equal(streak(), 0); await again();
for (let i = 1; i <= 3; i++) { await finish(pal); assert.equal(streak(), i); if (i < 3) { assert.equal(H.s.rage, null); await again(); } } assert(H.s.rage);
H.send({ t: 'look', look: 'classic' }); await until(() => H.s.look === 'classic', 'look'); assert.equal(H.s.rage, null); H.send({ t: 'look', look: 'valora' }); await until(() => H.s.rage, 'back');
H.send({ t: 'rage', on: false }); await until(() => H.s.rage === null, 'switched off'); assert.equal(H.s.rigged, true); H.send({ t: 'rigged', on: false }); await until(() => !H.s.rigged && !H.h.rigged, 'rigged off'); H.send({ t: 'rigged', on: true }); await until(() => H.s.rigged, 'rigged on'); console.log('ROSIE RAGE PASSED'); process.exit();
