import { $, el, ball, shapeCycle, connect, qr, names, newWins, patName, plural, party } from './ui.js';
import { active } from './bingo.js';
import { board, paint } from './board.js';
import { setLook, isValora, gumLength, rain } from './valora.js';
const code = location.pathname.split('/')[1].toLowerCase(), base = location.origin + '/' + code, quiet = new URLSearchParams(location.search).has('mute');
setLook(code);
const seen = new Set(); let last = null, pk = '', ac, overT;
board($('#board')); qr($('#qr'), base); $('#link').textContent = base.replace(/^https?:\/\//, '');
function tone(list) { if (quiet) return; try { ac = ac || new AudioContext(); if (ac.state !== 'running') return void ac.resume(); list.forEach(([f, at, d]) => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.18, t + .015); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d); }); } catch { } }
connect(code, () => ({ t: 'hello', r: 's' }), s => {
  if (s.t === 'gone') return $('#t1').textContent = 'There is no room called ' + code;
  if (s.t !== 's') return;
  setLook(code, s.look); $('#gum').style.setProperty('--grow', s.calls.length / 75); $('#gumt').textContent = 'GumGum is ' + gumLength(s.calls.length) + ' long' + (s.phase === 'play' && s.close[0] ? '. Merlin is wiggling!' : '');
  const id = s.game + '.' + s.calls.length;
  if (last !== id) { if (last !== null && s.calls.length) tone([[660, 0, .18], [990, .09, .3]]); last = id; $('#ball').replaceChildren(ball(s.calls.at(-1), 'pop')); $('#old').replaceChildren(...s.calls.slice(-5, -1).reverse().map(n => ball(n))); }
  paint($('#board'), s.calls);
  const pats = active(s.pats, s.custom), k = s.pats.join() + s.custom;
  if (k !== pk) { pk = k; shapeCycle($('#pic'), { show: pats.flatMap(p => p.show) }); $('#goal').textContent = pats.length > 2 ? 'Any of ' + pats.length + ' shapes' : pats.map(p => p.name).join(' or '); $('#how').textContent = pats.length === 1 ? pats[0].how : ''; }
  $('#t1').textContent = s.on + ' playing' + (s.calls.length ? ', ' + plural(s.calls.length, 'number') + ' called' : '');
  const w = s.win.filter(x => x.r === s.round), t2 = $('#t2'); t2.replaceChildren();
  if (s.phase === 'lobby') t2.append('Get your card now. The game starts soon!');
  else if (s.phase === 'won') t2.append(el('b', '', 'Won: '), names(w.map(x => x.n), w.length));
  else if (s.close[0]) t2.append(el('b', '', s.close[0] + ' one away: '), names(s.near, s.close[0]));
  else if (s.close[1]) t2.append(el('b', '', s.close[1] + ' two away'));
  const f = newWins(s, seen);
  if (f.length) { $('#overp').textContent = names(f.map(x => x.n), f.length) + ' with ' + [...new Set(f.map(x => patName(x.p).toLowerCase()))].join(', '); $('#over').hidden = false; party(true); if (isValora()) rain($('#over'), 34); tone([[523, 0, .25], [659, .13, .25], [784, .26, .25], [1047, .39, .7]]); clearTimeout(overT); overT = setTimeout(() => $('#over').hidden = true, 9000); }
  if (s.phase !== 'won') $('#over').hidden = true;
});
