import { $, el, ball, shape, shapeCycle, store, connect, party, names, newWins, patName, plural } from './ui.js';
import { active, marked, status, letter, FREE, LETTERS } from './bingo.js';
import { setLook, isValora, STAMPS, rain } from './valora.js';
const code = location.pathname.split('/')[1].toLowerCase(), KEY = 'me.' + code;
setLook(code);
let me = store.get(KEY), s = null, net = null, daubs = new Set(), last = '', toastT;
const seen = new Set();

const show = playing => { $('#join').hidden = playing; for (const i of ['now', 'say', 'card', 'crowd', 'foot']) $('#' + i).hidden = !playing; };
$('#where').textContent = 'Room: ' + code;
if (me) go(); else { show(false); $('#name').value = store.get('name') || ''; }
$('#join').onsubmit = e => { e.preventDefault(); const n = $('#name').value.trim(); if (n.length < 2) return $('#err').textContent = 'Type a name with at least 2 letters.'; store.set('name', n); me = { n }; $('#err').textContent = ''; go(); };
function go() { if (net) net.stop(); net = connect(code, () => ({ t: 'hello', r: 'p', id: me.id, tok: me.tok, n: me.n || store.get('name') || '' }), got); }

function got(m) {
  if (m.t === 'gone') { show(false); $('#join').replaceChildren(el('h1', '', 'No bingo here'), el('p', '', 'There is no room called ' + code + '. Check the name on the stream.')); return; }
  if (m.t === 'kicked') { store.del(KEY); show(false); $('#join').replaceChildren(el('h1', '', 'You were removed'), el('p', '', 'The host took this card out of the game.')); return; }
  if (m.t === 'err') { store.del(KEY); net.stop(); show(false); $('#err').textContent = m.m; return; }
  if (m.t === 'me') { const fresh = !me.card || me.card.join() !== m.card.join(); me = m; if (fresh || !store.get(KEY)?.daubs) daubs = new Set(); else daubs = new Set(store.get(KEY).daubs); if (fresh) { $('#over').hidden = true; } save(); card(); show(true); $('#who').textContent = m.n; return; }
  if (m.t === 'no') { $('#shout').classList.add('no'); setTimeout(() => $('#shout').classList.remove('no'), 500); return toast('Not yet. You still need ' + plural(m.need, 'number') + '.'); }
  if (m.t === 's') { s = m; setLook(code, m.look); draw(); }
}
const save = () => store.set(KEY, { id: me.id, tok: me.tok, n: me.n, card: me.card, daubs: [...daubs] });

function card() {
  const c = $('#card'); c.replaceChildren(...[...LETTERS].map(l => el('div', 'hd l' + l, l)));
  me.card.forEach((n, i) => {
    const b = el('button', 'sq' + (n ? '' : ' free on'), ''); b.style.setProperty('--r', (n * 37 % 70 - 35) + 'deg'); b.dataset.i = i; b.append(el('span', '', n || 'FREE'));
    b.onclick = () => tap(n, b); c.append(b);
  });
}
function tap(n, b) {
  if (!s || s.mode !== 'tap' || !n) return;
  if (daubs.has(n)) daubs.delete(n);
  else if (s.calls.includes(n)) { daubs.add(n); navigator.vibrate?.(15); }
  else { b.classList.add('no'); setTimeout(() => b.classList.remove('no'), 400); return; }
  save(); draw();
}
function draw() {
  if (!me.card) return;
  const tapMode = s.mode === 'tap', pats = active(s.pats, s.custom), playing = s.phase !== 'lobby';
  const called = new Set(s.calls), mine = tapMode ? new Set([...daubs].filter(n => called.has(n))) : called;
  const have = marked(me.card, mine), st = status(have, pats), win = s.win.filter(w => w.id === me.id).at(-1), wonNow = win && win.r === s.round;
  const missed = tapMode ? me.card.filter(n => n && called.has(n) && !mine.has(n) && n !== s.calls.at(-1)).length : 0;

  if (last !== s.calls.length + '.' + s.game) { last = s.calls.length + '.' + s.game; $('#ball').replaceChildren(ball(s.calls.at(-1), 'pop')); $('#old').replaceChildren(...s.calls.slice(-5, -1).reverse().map(n => ball(n))); }
  const pk = s.pats.join() + s.custom; if ($('#pic').dataset.k !== pk) { $('#pic').dataset.k = pk; shapeCycle($('#pic'), { show: pats.flatMap(p => p.show) }); $('#picn').textContent = pats.length > 1 ? plural(pats.length, 'shape') : pats[0].name; }

  for (const b of $('#card').querySelectorAll('.sq')) {
    const i = +b.dataset.i, n = me.card[i], on = !!(have >> i & 1);
    b.classList.toggle('on', on); b.classList.toggle('need', playing && !wonNow && st.need === 1 && !!(st.miss >> i & 1)); b.classList.toggle('hit', st.need === 0 && !!(st.hit >> i & 1));
    b.setAttribute('aria-label', (n ? letter(n) + ' ' + n : 'Free square') + (on ? ', marked' : ''));
  }
  const say = $('#say'); say.className = 'say';
  if (!playing) say.textContent = 'You\'re in! Waiting for the host to start.';
  else if (wonNow) { say.classList.add('won'); say.textContent = 'You won this round!'; }
  else if (st.need === 0) { say.classList.add('won'); say.textContent = tapMode ? 'You have it! Press BINGO!' : 'You have it!'; }
  else if (st.need === 1) { say.classList.add('near'); const w = me.card.filter((n, i) => n && st.miss >> i & 1); const out = w.find(n => called.has(n)); say.textContent = out ? 'Look again! ' + letter(out) + ' ' + out + ' was called' : 'One away! You need ' + w.slice(0, 3).map(n => letter(n) + ' ' + n).join(' or ') + (w.length > 3 ? ' and more' : ''); }
  else say.textContent = missed ? plural(missed, 'called number') + ' left to mark' : st.need + ' away from ' + patName(st.pat).toLowerCase();

  const c = $('#crowd'), roundWins = s.win.filter(w => w.r === s.round);
  c.replaceChildren();
  if (s.phase === 'won' && roundWins.length) c.append(el('b', '', 'Won: '), names(roundWins.map(w => w.n), roundWins.length));
  else if (playing && s.close[0]) c.append(el('b', '', plural(s.close[0], 'player') + ' one away: '), names(s.near, s.close[0]));
  else if (playing && s.close[1]) c.append(plural(s.close[1], 'player') + ' two away, ' + s.on + ' playing');
  else c.append(s.on + ' playing');
  $('#shout').hidden = !tapMode || !playing || wonNow;

  const fresh = newWins(s, seen), mineWin = fresh.find(w => w.id === me.id);
  if (mineWin) { $('#overp').textContent = patName(mineWin.p) + ' on ball ' + mineWin.c + (fresh.length > 1 ? ', shared with ' + plural(fresh.length - 1, 'other player') : ''); $('#over').hidden = false; $('#overx').focus(); navigator.vibrate?.([80, 60, 80, 60, 200]); party(true); if (isValora()) rain($('#over'), 18); }
  else if (fresh.length) toast('🎉 ' + names(fresh.map(w => w.n), fresh.length) + ' got bingo with ' + patName(fresh[0].p).toLowerCase() + '!');
}
/* stamps (ValoraPlays look) */
function stamp(k) { store.set('stamp', k); $('#card').style.setProperty('--stamp', 'var(--' + k + ')'); $('#stamps').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k)); }
STAMPS.forEach(([k, n]) => { const b = el('button'); b.dataset.k = k; b.style.backgroundImage = 'var(--' + k + ')'; b.setAttribute('aria-label', n); b.title = n; b.onclick = () => { stamp(k); openStamps(false); }; $('#stamps').append(b); });
const openStamps = on => { $('#stamps').hidden = !on; $('#stampb').setAttribute('aria-expanded', on); };
$('#stampb').onclick = () => openStamps($('#stamps').hidden);
stamp(STAMPS.some(q => q[0] === store.get('stamp')) ? store.get('stamp') : 'gumgum');
$('#shout').onclick = () => { if (!net.send({ t: 'bingo' })) toast('Reconnecting. Press it again in a moment.'); };
$('#overx').onclick = () => { $('#over').hidden = true; };
function toast(t) { $('#toast').textContent = t; $('#toast').hidden = false; clearTimeout(toastT); toastT = setTimeout(() => $('#toast').hidden = true, 5000); }
$('#goal').onclick = () => s && toast('Win with: ' + active(s.pats, s.custom).map(p => p.name + ' (' + p.how.toLowerCase() + ')').join(', or '));
$('#all').onclick = () => s && toast(s.calls.length ? s.calls.slice().sort((a, b) => a - b).map(n => letter(n) + n).join('  ') : 'No numbers called yet.');
