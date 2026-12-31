import { $, el, ball, shapeCycle, connect, qr, names, newWins, newRage, shapesOf, countdown, plural, party } from './ui.js';
import { active, setSaved } from './bingo.js';
import { board, paint } from './board.js';
import { setLook, isValora, gumLength, rain, rigged, loadMad, MAD } from './valora.js';
const code = location.pathname.split('/')[1].toLowerCase(), base = location.origin + '/' + code, quiet = new URLSearchParams(location.search).has('mute');
setLook(code);
let shown = null, mad = null, madT;
function rage() { // waits for the winner's banner to finish
  if (!mad || !$('#over').hidden) return;
  $('#ragen').textContent = mad.n; $('#ragep').textContent = 'has lost ' + mad.c + ' in a row' + (bar ? ' #rigged' : ''); $('#rage').hidden = false; rain($('#rage'), 30, MAD); if (!bar) rigged(0); mad = null;
  tone([[196, 0, .3], [185, .28, .3], [175, .56, .3], [98, .84, 1]]); clearTimeout(madT); madT = setTimeout(() => $('#rage').hidden = true, 7000);
}
const seen = {}, bar = document.documentElement.classList.contains('bar'); let last = null, pk = '', ac, overT;
board($('#board')); qr($('#qr'), base); { const h = location.host, r = '/' + code; $('#link').append(el('span', '', h), el('span', '', r)); $('#join1').style.setProperty('--len', (h + r).length); $('#join1').style.setProperty('--part', Math.max(h.length, r.length)); }
function tone(list) { if (quiet) return; try { ac = ac || new AudioContext(); if (ac.state !== 'running') return void ac.resume(); list.forEach(([f, at, d]) => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.18, t + .015); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d); }); } catch { } }
connect(code, () => ({ t: 'hello', r: 's' }), s => {
  if (s.t === 'gone') return $('#t1').textContent = 'There is no room called ' + code;
  if (s.t !== 's') return;
  setSaved(s.shapes); setLook(code, s.look); $('#gum').style.setProperty('--grow', s.calls.length / 75); $('#gumt').textContent = 'GumGum is ' + gumLength(s.calls.length) + ' long' + (s.phase === 'play' && s.close[0] ? '. Merlin is wiggling!' : '');
  const id = s.game + '.' + s.calls.length;
  if (last !== id) { if (last !== null && s.calls.length) tone([[660, 0, .18], [990, .09, .3]]); last = id; $('#ball').replaceChildren(ball(s.calls.at(-1), 'pop')); $('#old').replaceChildren(...s.calls.slice(-5, -1).reverse().map(n => ball(n))); }
  paint($('#board'), s.calls);
  const pats = active(s.pats, s.custom), k = s.pats.join() + s.custom;
  if (k !== pk) { pk = k; shapeCycle($('#pic'), { show: pats.flatMap(p => p.show) }); $('#goal').textContent = pats.length > 2 ? 'Any of ' + pats.length + ' shapes' : pats.map(p => p.name).join(' or '); $('#how').textContent = pats.length === 1 ? pats[0].how : ''; }
  $('#t1').textContent = s.on + ' playing' + (s.calls.length ? ', ' + plural(s.calls.length, 'number') + ' called' : '');
  countdown($('#cd'), s); $('#joint').textContent = s.locked ? 'The room is closed to new players:' : 'Get your own card:';
  const t2 = $('#t2'); t2.replaceChildren();
  if (s.phase === 'lobby') t2.append('Get your card now. The game starts soon!');
  else if (s.phase === 'won') t2.append(el('b', '', 'Won: '), names(s.win.map(x => x.n), s.rw));
  else if (s.close[0]) t2.append(el('b', '', s.close[0] + ' one away: '), names(s.near, s.close[0]));
  else if (s.close[1]) t2.append(el('b', '', s.close[1] + ' two away'));
  const f = newWins(s, seen);
  if (f.n) {
    const more = !$('#over').hidden && shown; // people press BINGO one after another: add them to the banner that is already up
    if (more) { f.n += shown.n; f.list = [...shown.list, ...f.list].slice(0, 12); } shown = f;
    const top = f.list.slice(0, bar ? 1 : 3); $('#overn').textContent = top.map(x => x.n).join(', ') + (f.n > top.length ? ' + ' + (f.n - top.length) + ' more' : ''); $('#overp').textContent = 'with ' + shapesOf(f.list); $('#over').hidden = false;
    if (!more) { if (!bar) party(true, ['confetti', 'sparkles']); if (isValora()) rain($('#over'), 34); tone([[523, 0, .25], [659, .13, .25], [784, .26, .25], [1047, .39, .7]]); } clearTimeout(overT); overT = setTimeout(() => { $('#over').hidden = true; rage(); }, mad || s.rage ? 6000 : 9000); }
  if (s.phase !== 'won') $('#over').hidden = true;
  if (isValora()) loadMad();
  if (newRage(s, seen)) mad = s.rage; if (!s.rage) { mad = null; $('#rage').hidden = true; }
  if (s.calls.length !== seen.calls) { seen.calls = s.calls.length; if (s.phase === 'play') { $('#rage').hidden = true; document.querySelector('.rigged')?.remove(); } } // never cover a new number
  rage();
});
