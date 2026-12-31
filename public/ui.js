/* Pieces shared by the phone, host and stream pages. */
import { letter, active } from './bingo.js';
export const $ = s => document.querySelector(s);
export function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
export const store = { get(k) { try { return JSON.parse(localStorage.getItem('bingo.' + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('bingo.' + k, JSON.stringify(v)); } catch { } }, del(k) { try { localStorage.removeItem('bingo.' + k); } catch { } } };
export const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');

export function ball(n, cls = '') {
  const b = el('div', 'ball ' + cls + (n ? ' l' + letter(n) : ' none'));
  if (n) { b.append(el('b', '', letter(n)), el('span', '', n)); b.setAttribute('role', 'img'); b.setAttribute('aria-label', letter(n) + ' ' + n); }
  return b;
}
const NS = 'http://www.w3.org/2000/svg';
export function shape(mask) { // small picture of a pattern
  const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 50 50'); s.setAttribute('class', 'shape'); s.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 25; i++) { const c = document.createElementNS(NS, 'rect'); c.setAttribute('x', i % 5 * 10 + .7); c.setAttribute('y', (i / 5 | 0) * 10 + .7); c.setAttribute('width', 8.6); c.setAttribute('height', 8.6); c.setAttribute('rx', 2); if (mask >> i & 1) c.setAttribute('class', 'on'); s.append(c); }
  return s;
}
export function shapeCycle(host, p) { // shows each version in turn
  let i = 0; const go = () => host.replaceChildren(shape(p.show[i++ % p.show.length])); go();
  clearInterval(host._t); if (p.show.length > 1) host._t = setInterval(go, 1400);
}
export const patName = id => id === 'custom' ? 'Custom shape' : (active([id])[0] || {}).name || '';

export function connect(code, hello, on) { // keeps one live connection, and comes back by itself after a lock screen or lost signal
  let ws, tries = 0, dead = false, beat, wait, heard = 0;
  const open = () => {
    clearTimeout(wait); if (dead) return;
    ws = new WebSocket(location.origin.replace(/^http/, 'ws') + '/api/room/' + code); const me = ws;
    ws.onopen = () => { heard = Date.now(); ws.send(JSON.stringify(hello())); clearInterval(beat); beat = setInterval(() => { if (Date.now() - heard > 50e3) return retry(me); try { me.send('ping'); } catch { } }, 20e3); };
    ws.onmessage = e => { if (me !== ws) return; heard = Date.now(); tries = 0; document.body.classList.remove('lost'); if (e.data === 'pong') return; const m = JSON.parse(e.data); if (m.t === 'gone' || m.t === 'kicked') { dead = true; clearInterval(beat); } on(m); };
    ws.onclose = () => { if (me === ws) retry(me); };
  };
  const retry = old => { if (old !== ws || dead) return; clearInterval(beat); ws = null; try { old.close(); } catch { } if (tries) document.body.classList.add('lost'); clearTimeout(wait); wait = setTimeout(open, Math.min(8000, 300 * 2 ** tries++) + Math.random() * 400); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !dead && (!ws || Date.now() - heard > 25e3)) { const o = ws; ws = null; if (o) try { o.close(); } catch { } tries = 0; open(); } });
  open();
  return { send(o) { if (ws && ws.readyState === 1) { ws.send(JSON.stringify(o)); return true; } return false; }, stop() { dead = true; clearInterval(beat); if (ws) ws.close(); } };
}
export function qr(host, text) { // QR maker shared with the Class Game
  if (!window.qrcode) return void addEventListener('load', () => window.qrcode && qr(host, text), { once: true });
  const q = window.qrcode(0, 'M'); q.addData(text); q.make(); host.innerHTML = q.createSvgTag({ cellSize: 4, margin: 8, scalable: true });
  host.setAttribute('role', 'img'); host.setAttribute('aria-label', 'QR code to join');
}
export const party = (big, effects = ['confetti', 'balloons', 'fireworks', 'sparkles']) => { try { window.ddParty && window.ddParty.celebrate({ effects, big }); } catch { } };
export function names(list, total) { const a = list.slice(0, 4), more = total - a.length; return a.join(', ') + (more > 0 ? ' and ' + more + ' more' : ''); }
export function newWins(s, seen) { // winners since the last update: { n: how many, list: the latest names }
  const k = s.game + '.' + s.round, first = seen.k === undefined, n = s.rw - (seen.k === k ? seen.rw : 0);
  seen.k = k; seen.rw = s.rw; return first || n <= 0 ? { n: 0, list: [] } : { n, list: s.win.slice(-n) };
}
export function newRage(s, seen) { // true once for each new Rosie Rage, never for one from before the page opened
  const i = s.rage ? s.rage.i : '', fresh = seen.rage !== undefined && i && seen.rage !== i; seen.rage = i || seen.rage || ''; return fresh;
}
export const shapesOf = list => [...new Set(list.map(w => patName(w.p).toLowerCase()))].join(', ');
export function countdown(bar, s) { // a bar that runs out when the next number is due
  bar._a?.cancel(); bar.hidden = !(s.phase === 'play' && s.nextIn && s.auto); if (bar.hidden) return;
  bar._a = bar.firstElementChild.animate([{ transform: `scaleX(${Math.min(1, s.nextIn / s.auto / 1000)})` }, { transform: 'scaleX(0)' }], { duration: s.nextIn, fill: 'forwards' });
}
