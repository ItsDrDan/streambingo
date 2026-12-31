import { $, el, ball, shapeCycle, store, connect, qr, names, newWins, patName, plural, party } from './ui.js';
import { active, PATTERNS, LETTERS, letter, FREE } from './bingo.js';
import { board, paint } from './board.js';
import { setLook } from './valora.js';
const [code, given] = location.hash.slice(1).split('.');
if (given) { store.set('host.' + code, given); history.replaceState(null, '', '/host#' + code); }
setLook(code || '');
const key = store.get('host.' + code), base = location.origin + '/' + code;
let s = null, h = null, pick = null, custom = 0, voice = false, said = null, toastT, sure = 0;
const seen = new Set();
const stop = t => { $('#host').hidden = true; $('#msg').hidden = false; $('#msg').replaceChildren(t + ' ', Object.assign(el('a', '', 'Go to the start page'), { href: '/' })); };
const net = code && key ? connect(code, () => ({ t: 'hello', r: 'h', key }), got) : (stop('This browser does not have the host key for this room. Open your private host link.'), null);

function got(m) {
  if (m.t === 'err') { net.stop(); return stop(m.m); }
  if (m.t === 'gone') return stop('This room no longer exists.');
  if (m.t === 's') { const old = s; s = m; if (!pick || !old || old.round !== s.round || old.game !== s.game || s.phase === 'lobby') { pick = [...s.pats]; custom = s.custom || custom; } $('#host').hidden = false; draw(); }
  if (m.t === 'h') { h = m; people(); if (s) pats(); }
}
const toast = t => { $('#toast').textContent = t; $('#toast').hidden = false; clearTimeout(toastT); toastT = setTimeout(() => $('#toast').hidden = true, 2500); };
const copy = async (t, what) => { try { await navigator.clipboard.writeText(t); toast(what + ' copied'); } catch { prompt('Copy this:', t); } };

/* fixed parts */
$('#title').textContent = code + ' bingo'; $('#link').textContent = base.replace(/^https?:\/\//, ''); qr($('#qr'), base); $('#openshow').href = base + '/show';
$('#copychat').onclick = () => copy('Play bingo with us! Get your own card, no sign-up: ' + base, 'Chat message');
$('#copylink').onclick = () => copy(base, 'Link'); $('#copyshow').onclick = () => copy(base + '/show', 'Full screen link'); $('#copybar').onclick = () => copy(base + '/show?bar', 'Bottom bar link');
$('#copykey').onclick = () => copy(location.origin + '/host#' + code + '.' + key, 'Private host link');
const seg = (host, list, fn) => list.forEach(([v, t]) => { const b = el('button', '', t); b.dataset.v = v; b.onclick = () => fn(v); $(host).append(b); });
seg('#auto', [[0, 'By hand'], [6, 'Every 6 s'], [10, '10 s'], [15, '15 s'], [25, '25 s']], sec => net.send({ t: 'auto', sec }));
seg('#mode', [['auto', 'Automatic'], ['tap', 'Players tap']], mode => net.send({ t: 'set', mode }));
seg('#look', [['classic', 'Bingo hall'], ['valora', 'ValoraPlays']], look => net.send({ t: 'look', look }));
const press = (host, v) => $(host).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === String(v)));
board($('#board'));

for (const sp of ['Valora', 'Quick', 'Medium', 'Long']) {
  $('#pats').append(el('h3', sp, { Valora: 'ValoraPlays shapes', Quick: 'Quick games', Medium: 'Medium games', Long: 'Long games' }[sp]));
  PATTERNS.filter(p => p.speed === sp).forEach(p => { const b = tile(p.id, p.name, p); b.classList.add(sp); $('#pats').append(b); });
}
$('#pats').append(el('h3', '', 'Your own'), tile('custom', 'Draw a shape', null));
function tile(id, name, p) { const b = el('button', 'pat'), pic = el('div', 'pic'); b.dataset.id = id; b.append(pic, el('span', '', name), el('small')); if (p) { b.title = p.how; shapeCycle(pic, p); } b.onclick = () => choose(id); return b; }
for (let i = 0; i < 25; i++) { const b = el('button'); b.setAttribute('aria-label', 'Row ' + ((i / 5 | 0) + 1) + ', column ' + (i % 5 + 1)); b.onclick = () => { custom ^= 1 << i; push(); }; $('#grid').append(b); }
function choose(id) { if (!s || s.phase === 'play') return; pick = pick.includes(id) ? pick.filter(x => x !== id) : [...pick, id]; if (!pick.length) pick = [id]; push(); }
function push() { if (s.phase === 'lobby' && active(pick, custom).length) net.send({ t: 'set', pats: pick, custom }); pats(); main(); }
function pats() {
  const lock = s.phase === 'play';
  $('#pathelp').textContent = lock ? 'Shapes are set until somebody wins.' : s.phase === 'won' ? 'Pick shapes for the next round. Everybody keeps the same card.' : 'Pick one or more. Finishing any of them wins.';
  document.querySelectorAll('.pat').forEach(b => { const id = b.dataset.id, n = h && h.have && h.have[id]; b.setAttribute('aria-pressed', pick.includes(id)); b.disabled = lock; b.lastChild.textContent = s.phase === 'won' && n ? n + ' have it' : ''; });
  $('#custom').hidden = !pick.includes('custom') || lock;
  shapeCycle(document.querySelector('.pat[data-id=custom] .pic'), { show: [custom] });
  [...$('#grid').children].forEach((b, i) => b.setAttribute('aria-pressed', !!(custom >> i & 1)));
}
function main() {
  const b = $('#main'), empty = !active(pick, custom).some(p => p.id !== 'custom' || p.masks[0] & ~FREE), names_ = pick.map(patName).join(' or ');
  $('#keep').hidden = s.phase !== 'won'; b.disabled = false;
  if (s.phase === 'lobby') { b.textContent = 'Start the game'; b.disabled = empty; $('#tip').textContent = 'Playing for: ' + names_; }
  else if (s.phase === 'won') { b.textContent = 'Next round, same cards'; b.disabled = empty; $('#tip').textContent = 'Next round is for: ' + names_; }
  else { b.textContent = s.calls.length ? 'Call the next number' : 'Call the first number'; b.disabled = s.calls.length > 74; $('#tip').textContent = s.calls.length > 74 ? 'All 75 numbers are out.' : s.calls.length + ' of 75 called. ' + (s.close[0] ? plural(s.close[0], 'player') + ' one away: ' + names(s.near, s.close[0]) : s.close[1] ? plural(s.close[1], 'player') + ' two away' : ''); }
}
$('#main').onclick = () => { if (s.phase === 'lobby') net.send({ t: 'start' }); else if (s.phase === 'won') net.send({ t: 'next', pats: pick, custom }); else net.send({ t: 'call', c: s.calls.length }); };
$('#keep').onclick = () => net.send({ t: 'keep' });
$('#new').onclick = () => { if (s.phase === 'play' && s.calls.length && Date.now() - sure > 4000) { sure = Date.now(); $('#new').textContent = 'Press again to end this game'; setTimeout(() => $('#new').textContent = 'New game, new cards', 4000); return; } sure = 0; $('#new').textContent = 'New game, new cards'; net.send({ t: 'new' }); };
$('#voice').onclick = () => { voice = !voice; $('#voice').textContent = 'Read aloud: ' + (voice ? 'on' : 'off'); $('#voice').setAttribute('aria-pressed', voice); if (!voice) window.speechSynthesis?.cancel(); };

function draw() {
  const n = s.calls.at(-1), id = s.game + '.' + s.calls.length;
  if (said !== id) { $('#ball').replaceChildren(ball(n, 'pop')); if (said !== null && voice && n) { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(letter(n) + ', ' + n)); } said = id; }
  paint($('#board'), s.calls); setLook(code, s.look); press('#look', s.look); press('#auto', s.auto); press('#mode', s.mode); $('#mode').querySelectorAll('button').forEach(b => b.disabled = s.phase !== 'lobby');
  $('#modetip').textContent = (s.mode === 'auto' ? 'Cards mark themselves and winners are announced right away.' : 'Players tap their own numbers and press BINGO. The game checks every claim.') + (s.phase === 'lobby' ? '' : ' You can change this before the next game.');
  $('#count').textContent = plural(s.on, 'player') + ' here';
  const w = s.win.filter(x => x.r === s.round); $('#won').hidden = s.phase !== 'won';
  if (s.phase === 'won') $('#won').replaceChildren(el('h2', '', 'BINGO!'), el('div', '', names(w.map(x => x.n), w.length) + ' with ' + [...new Set(w.map(x => patName(x.p).toLowerCase()))].join(', ')));
  if (newWins(s, seen).length) party(true);
  pats(); main();
}
function people() {
  $('#ph').textContent = 'Players (' + h.total + ')';
  $('#people').replaceChildren(...h.players.map(p => { const li = el('li', p.on ? '' : 'off'), k = el('button', '', 'Remove'); li.append(el('span', '', p.n + (p.on ? '' : ' (away)'))); if (s && s.phase !== 'lobby') li.append(el('span', p.need < 2 ? 'tag' : 'quiet', p.need ? p.need + ' away' : 'Bingo')); k.setAttribute('aria-label', 'Remove ' + p.n); k.onclick = () => { if (k.dataset.sure) net.send({ t: 'kick', id: p.id }); else { k.dataset.sure = 1; k.textContent = 'Sure?'; } }; li.append(k); return li; }));
  if (!h.total) $('#people').append(el('li', 'quiet', 'Nobody yet. Paste the chat message to invite people.'));
}
