import { $, el, ball, shape, shapeCycle, store, connect, party, names, newWins, newRage, shapesOf, countdown, patName, plural } from './ui.js';
import { active, setSaved, marked, status, letter, FREE, LETTERS } from './bingo.js';
import { board, paint } from './board.js';
import { setLook, isValora, STAMPS, rain, rigged, loadMad, MAD } from './valora.js';
const code = location.pathname.split('/')[1].toLowerCase(), KEY = 'me.' + code;
setLook(code);
let me = store.get(KEY), s = null, net = null, daubs = new Set(), last = '', toastT;
const seen = {};
let myWin = null, dev = store.get('dev'); if (!dev) store.set('dev', dev = Math.random().toString(36).slice(2, 14) + Date.now().toString(36)); // lets the host keep a removed player out

const show = playing => { $('#join').hidden = playing; for (const i of ['now', 'say', 'card', 'crowd', 'foot']) $('#' + i).hidden = !playing; };
$('#where').textContent = 'Room: ' + code;
if (me) go(); else { show(false); $('#name').value = store.get('name') || ''; }
$('#join').onsubmit = e => { e.preventDefault(); const n = $('#name').value.trim(); if (n.length < 2) return $('#err').textContent = 'Type a name with at least 2 letters.'; store.set('name', n); me = { n }; $('#err').textContent = ''; go(); };
function go() { if (net) net.stop(); net = connect(code, () => ({ t: 'hello', r: 'p', id: me.id, tok: me.tok, n: me.n || store.get('name') || '', dev, hk: store.get('host.' + code) || undefined }), got); }

function got(m) {
  if (m.t === 'gone') { show(false); $('#join').replaceChildren(el('h1', '', 'No bingo here'), el('p', '', 'There is no room called ' + code + '. Check the name on the stream.')); return; }
  if (m.t === 'kicked') { store.del(KEY); show(false); $('#join').replaceChildren(el('h1', '', 'You were removed'), el('p', '', 'The host took this card out of the game.')); return; }
  if (m.t === 'err') { store.del(KEY); net.stop(); show(false); $('#err').textContent = m.m; return; }
  if (m.t === 'me') { const fresh = !me.card || me.card.join() !== m.card.join(); me = m; if (fresh || !store.get(KEY)?.daubs) daubs = new Set(); else daubs = new Set(store.get(KEY).daubs); me.seen = store.get(KEY)?.seen; if (fresh) { $('#over').hidden = true; } save(); card(); show(true); $('#who').textContent = m.n; return; }
  if (m.t === 'won') {
    myWin = m; const k = m.g + '.' + m.r; if (me.seen === k) return; me.seen = k; save(); // also catches a win that landed while the phone was locked
    openNums(false); $('#overp').textContent = (m.pn || patName(m.p)) + ' on ball ' + m.c + (m.tie ? ', shared with ' + plural(m.tie, 'other player') : ''); $('#over').hidden = false; $('#overx').focus(); navigator.vibrate?.([80, 60, 80, 60, 200]); party(true); if (isValora()) rain($('#over'), 18); return;
  }
  if (m.t === 'no') {
    const b = $('#shout'), end = Date.now() + m.wait; b.disabled = true; clearInterval(b._t); const tick = () => { const left = Math.ceil((end - Date.now()) / 1000); if (left > 0) b.textContent = 'Wait ' + left; else { clearInterval(b._t); b.disabled = false; b.textContent = 'BINGO!'; } }; tick(); b._t = setInterval(tick, 200); $('#shout').classList.add('no'); setTimeout(() => $('#shout').classList.remove('no'), 500); return toast('Not a bingo yet. Only called numbers you marked count.'); }
  if (m.t === 's') { s = m; setSaved(m.shapes); setLook(code, m.look); draw(); }
}
const save = () => store.set(KEY, { id: me.id, tok: me.tok, n: me.n, card: me.card, seen: me.seen, daubs: [...daubs] });

function card() {
  const c = $('#card'); c.replaceChildren(...[...LETTERS].map(l => el('div', 'hd l' + l, l)));
  me.card.forEach((n, i) => {
    const b = el('button', 'sq' + (n ? '' : ' free on'), ''); b.style.setProperty('--r', (n * 37 % 70 - 35) + 'deg'); b.dataset.i = i; b.append(el('span', '', n || 'FREE'));
    b.onclick = () => tap(n, b); c.append(b);
  });
}
function tap(n, b) {
  if (!s || !n) return;
  if (s.mode !== 'tap') return toast('No need to tap. Your card marks itself.');
  if (daubs.has(n)) daubs.delete(n);
  else if (s.calls.includes(n)) { daubs.add(n); navigator.vibrate?.(15); }
  else { b.classList.add('no'); setTimeout(() => b.classList.remove('no'), 400); return; }
  save(); draw();
}
function draw() {
  nums();
  if (!me.card) return;
  const tapMode = s.mode === 'tap', pats = active(s.pats, s.custom), playing = s.phase !== 'lobby';
  const called = new Set(s.calls), mine = tapMode ? new Set([...daubs].filter(n => called.has(n))) : called;
  const have = marked(me.card, mine), st = status(have, pats), wonNow = myWin && myWin.g === s.game && myWin.r === s.round;
  const missed = tapMode ? me.card.filter(n => n && called.has(n) && !mine.has(n) && n !== s.calls.at(-1)).length : 0;

  if (last !== s.calls.length + '.' + s.game) { last = s.calls.length + '.' + s.game; $('#ball').replaceChildren(ball(s.calls.at(-1), 'pop')); $('#old').replaceChildren(...s.calls.slice(-5, -1).reverse().map(n => ball(n))); }
  const pk = s.pats.join() + s.custom; if ($('#pic').dataset.k !== pk) { $('#pic').dataset.k = pk; shapeCycle($('#pic'), { show: pats.flatMap(p => p.show) }); $('#picn').textContent = pats.length > 1 ? plural(pats.length, 'shape') : pats[0].name; }

  for (const b of $('#card').querySelectorAll('.sq')) {
    const i = +b.dataset.i, n = me.card[i], on = !!(have >> i & 1);
    b.classList.toggle('on', on); b.classList.toggle('need', playing && !wonNow && st.need === 1 && !!(st.miss >> i & 1)); b.classList.toggle('hit', st.need === 0 && !!(st.hit >> i & 1));
    b.setAttribute('aria-label', (n ? letter(n) + ' ' + n : 'Free square') + (on ? ', marked' : ''));
  }
  const say = $('#say'); say.className = 'say';
  if (!playing) say.textContent = tapMode ? 'You\'re in! Tap your numbers when they are called.' : 'You\'re in! Your card marks itself.';
  else if (wonNow) { say.classList.add('won'); say.textContent = 'You won this round!'; }
  else if (st.need === 0) { say.classList.add('won'); say.textContent = tapMode ? 'You have it! Press BINGO!' : 'You have it!'; }
  else if (st.need === 1) { say.classList.add('near'); const w = me.card.filter((n, i) => n && st.miss >> i & 1); const out = w.find(n => called.has(n)); say.textContent = out ? 'Look again! ' + letter(out) + ' ' + out + ' was called' : 'One away! You need ' + w.slice(0, 3).map(n => letter(n) + ' ' + n).join(' or ') + (w.length > 3 ? ' and more' : ''); }
  else say.textContent = missed ? plural(missed, 'called number') + ' left to mark' : st.need + ' away from ' + patName(st.pat).toLowerCase();

  countdown($('#cd'), s);
  const c = $('#crowd');
  c.replaceChildren();
  if (s.phase === 'won' && s.rw) c.append(el('b', '', 'Won: '), names(s.win.map(w => w.n), s.rw));
  else if (!playing) c.append('Waiting for the host to start. ' + s.on + ' playing');
  else if (playing && s.close[0]) c.append(el('b', '', plural(s.close[0], 'player') + ' one away: '), names(s.near, s.close[0]));
  else if (playing && s.close[1]) c.append(plural(s.close[1], 'player') + ' two away, ' + s.on + ' playing');
  else c.append(s.on + ' playing');
  $('#shout').hidden = !tapMode || !playing || wonNow;

  if (newRage(s, seen)) {
    const r = s.rage; clearTimeout(seen.t); seen.t = setTimeout(() => {
      if (r.n !== me.n || r.test) return toast('ROSIE RAGE! ' + r.n + ' has lost ' + r.c + ' in a row.');
      $('#ragen').textContent = r.c + ' losses in a row'; $('#ragep').textContent = 'The stream can see you raging.'; $('#rage').hidden = false; $('#ragex').focus(); navigator.vibrate?.([200, 60, 200, 60, 400]); rain($('#rage'), 16, MAD);
    }, r.test ? 0 : 4000);
  }
  if (!s.rage) { clearTimeout(seen.t); $('#rage').hidden = true; }
  if (s.rigged) loadMad();
  const f = newWins(s, seen), rk = s.game + '.' + s.round;
  if (f.n && s.rigged && seen.lost !== rk) { // you lost. In tap mode there is a moment to press BINGO too, so wait for that
    seen.lost = rk; setTimeout(() => { if (s.rigged && s.phase === 'won' && s.game + '.' + s.round === rk && !(myWin && myWin.g === s.game && myWin.r === s.round) && $('#rage').hidden && !(s.rage && s.rage.n === me.n && !s.rage.test)) rigged(); }, s.mode === 'tap' ? 4000 : 900);
  } if (f.n && !(wonNow && myWin.c === s.calls.length)) toast('🎉 ' + names(f.list.map(w => w.n), f.n) + ' got bingo with ' + shapesOf(f.list) + '!');
}
/* stamps (ValoraPlays look) */
function stamp(k) { store.set('stamp', k); $('#card').style.setProperty('--stamp', 'var(--' + k + ')'); $('#stamps').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k)); }
STAMPS.forEach(([k, n]) => { const b = el('button'); b.dataset.k = k; b.style.backgroundImage = 'var(--' + k + ')'; b.setAttribute('aria-label', n); b.title = n; b.onclick = () => { stamp(k); openStamps(false); }; $('#stamps').append(b); });
const openStamps = on => { $('#stamps').hidden = !on; $('#stampb').setAttribute('aria-expanded', on); };
$('#stampb').onclick = () => { openNums(false); openStamps($('#stamps').hidden); };
stamp(STAMPS.some(q => q[0] === store.get('stamp')) ? store.get('stamp') : 'gumgum');
$('#ragex').onclick = () => $('#rage').hidden = true;
$('#shout').onclick = () => { if (!net.send({ t: 'bingo', marks: [...daubs] })) toast('Reconnecting. Press it again in a moment.'); };
$('#overx').onclick = () => { $('#over').hidden = true; };
function toast(t) { $('#toast').textContent = t; $('#toast').hidden = false; clearTimeout(toastT); toastT = setTimeout(() => $('#toast').hidden = true, 5000); }
$('#goal').onclick = () => s && toast('Win with: ' + active(s.pats, s.custom).map(p => p.name + ' (' + p.how.toLowerCase() + ')').join(', or '));
/* all 75 numbers, called ones lit. Closes with the same link, the X, Escape or a tap anywhere else */
board($('#board'));
function openNums(on) { $('#nums').hidden = !on; $('#all').setAttribute('aria-expanded', on); $('#all').textContent = on ? 'Hide numbers' : 'All numbers'; if (on) { $('#toast').hidden = true; place(); nums(); } }
function place() { const a = $('.play').getBoundingClientRect(), f = $('#foot').getBoundingClientRect(); $('#nums').style.bottom = a.bottom - f.top + 4 + 'px'; $('#nums').style.setProperty('--room', f.top - Math.max(0, a.top) + 'px'); } // sits right above the links
addEventListener('resize', () => { if (!$('#nums').hidden) place(); });
function nums() { if ($('#nums').hidden || !s) return; paint($('#board'), s.calls); $('#numc').textContent = s.calls.length ? s.calls.length + ' of 75 called' : 'No numbers called yet'; }
$('#all').onclick = () => { openStamps(false); openNums($('#nums').hidden); };
$('#numx').onclick = () => { openNums(false); $('#all').focus(); };
document.addEventListener('click', e => { if (!$('#nums').hidden && !e.target.closest('#nums,#all')) { openNums(false); e.preventDefault(); e.stopPropagation(); } }, true); // that tap only closes, it never marks a square
document.addEventListener('keydown', e => { if (e.key === 'Escape') openNums(false); });
