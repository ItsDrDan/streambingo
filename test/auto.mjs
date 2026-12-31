/* Many rooms on automatic calling at once: every room must keep time. About 35 seconds. node test/auto.mjs [rooms] [url] */
const R = +process.argv[2] || 25, U = process.argv[3] || 'http://127.0.0.1:8799', sleep = ms => new Promise(r => setTimeout(r, ms)), at = {}, H = {};
const room = async i => {
  const code = 'auto_' + Date.now().toString(36) + i; at[i] = 'creating';
  const made = await (await fetch(U + '/api/new', { method: 'POST', body: JSON.stringify({ code }) })).json(); if (!made.key) throw Error(JSON.stringify(made));
  const conn = (who, hello) => new Promise((ok, no) => { const w = new WebSocket(U.replace('http', 'ws') + '/api/room/' + code), c = { w, times: [], send: o => w.send(JSON.stringify(o)) }; at[i + who] = 'opening'; w.onopen = () => { at[i + who] = 'waiting for state'; c.send(hello); }; w.onerror = () => no(Error(who + ' socket error')); w.onclose = e => { at[i + who] = 'closed ' + e.code; }; w.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'err') no(Error(m.m)); if (m.t === 's') { delete at[i + who]; if (c.s && m.calls.length > c.s.calls.length) c.times.push(Date.now()); c.s = m; ok(c); } if (m.t === 'me') c.me = m; }; });
  const h = H[i] = await conn(' host', { t: 'hello', r: 'h', key: made.key }); at[i] = 'players joining';
  const ps = await Promise.all([...Array(12)].map((_, j) => conn(' player' + j, { t: 'hello', r: 'p', n: 'viewer' + j })));
  h.send({ t: 'set', pats: ['blackout'], mode: 'tap' }); h.send({ t: 'start' }); if (i % 2) h.send({ t: 'kick', id: ps[0].me.id });
  await sleep(i * 40); at[i] = 'calling'; const t0 = Date.now(); h.send({ t: 'auto', sec: 4 }); await sleep(26e3);
  const gaps = h.times.map((t, k) => t - (k ? h.times[k - 1] : t0)); delete at[i]; return { i, n: gaps.length, worst: Math.max(0, ...gaps), gaps };
};
setTimeout(() => { console.log('STUCK', JSON.stringify(Object.entries(at).filter(([, v]) => !v.startsWith('closed')).slice(0, 20))); process.exit(1); }, 45e3);
const out = (await Promise.all([...Array(R)].map((_, i) => room(i).catch(e => { console.log('room', i, e.message); return null; })))).filter(Boolean), bad = out.filter(o => o.n < 6 || o.worst > 5500);
bad.forEach(o => console.log(JSON.stringify(o))); console.log(out.length, 'of', R, 'rooms ran,', bad.length, 'late, worst gap', Math.max(...out.map(o => o.worst)), 'ms'); process.exit(bad.length || out.length < R ? 1 : 0);
