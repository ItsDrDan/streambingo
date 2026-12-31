import { $, el, ball, shapeCycle, store, connect, qr, names, newWins, shapesOf, patName, plural, party } from './ui.js';
import { active, PATTERNS, LETTERS, letter, FREE, setSaved, savedShape } from './bingo.js';
import { board, paint } from './board.js';
import { setLook } from './valora.js';
const [code, given] = location.hash.slice(1).split('.');
if (given) { store.set('host.' + code, given); history.replaceState(null, '', '/host#' + code); }
setLook(code || '');
const key = store.get('host.' + code), base = location.origin + '/' + code;
let s = null, h = null, pick = null, custom = 0, voice = false, said = null, toastT, hold = 0;
const seen = {};
const stop = t => { $('#host').hidden = true; $('#msg').hidden = false; $('#msg').replaceChildren(t + ' ', Object.assign(el('a', '', 'Go to the start page'), { href: '/' })); };
const net = code && key ? connect(code, () => ({ t: 'hello', r: 'h', key }), got) : (stop('This browser does not have the host key for this room. Open your private host link.'), null);

function got(m) {
  if (m.t === 'err') { net.stop(); return stop(m.m); }
  if (m.t === 'gone') return stop('This room no longer exists.');
  if (m.t === 's') { const old = s; s = m;
    if (s.phase === 'won' && (!old || old.phase !== 'won')) { pick = []; if (old) { hold = Date.now() + 2000; setTimeout(main, 2050); } }
    else if (s.phase !== 'won' && !(s.phase === 'lobby' && old && old.phase === 'lobby' && drawing())) { pick = [...s.pats]; custom = s.custom || custom; }
    $('#host').hidden = false; draw(); }
  if (m.t === 'h') { h = m; savedTiles(); people(); if (s) { pats(); main(); pickSaved(); } }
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
seg('#rigged', [['off', 'Off'], ['on', 'On']], v => net.send({ t: 'rigged', on: v === 'on' }));
seg('#rage', [['off', 'Off'], ['on', 'On']], v => net.send({ t: 'rage', on: v === 'on' }));
seg('#rageat', [[3, '3 losses'], [5, '5'], [7, '7']], at => net.send({ t: 'rage', at }));
$('#ragetest').onclick = () => { if (net.send({ t: 'ragetest' })) toast('Look at your stream page'); };
const press = (host, v) => $(host).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === String(v)));
board($('#board'));

for (const sp of ['Valora', 'Quick', 'Medium', 'Long']) {
  $('#pats').append(el('h3', sp, { Valora: 'ValoraPlays shapes', Quick: 'Quick games', Medium: 'Medium games', Long: 'Long games' }[sp]));
  PATTERNS.filter(p => p.speed === sp).forEach(p => { const b = tile(p.id, p.name, p); b.classList.add(sp); $('#pats').append(b); });
}
$('#pats').append(el('h3', '', 'Your own'), tile('custom', 'Draw a shape', null));
let mine = '', want = 0; // want = a drawn shape that was just saved, so its new tile gets picked
function savedTiles() {
  setSaved(h.shapes); const k = JSON.stringify(h.shapes); if (k === mine) return; mine = k;
  document.querySelectorAll('.saved').forEach(x => x.remove());
  h.shapes.forEach(x => {
    const box = el('div', 'saved'), del = el('button', 'del'); twice(del, '✕', 'Delete?', () => true, () => { if (s.phase !== 'lobby' && s.pats.includes(x.id)) return toast('This round is using that shape. Delete it after a new game starts.'); pick = pick.filter(i => i !== x.id); net.send({ t: 'unsave', id: x.id }); });
    del.setAttribute('aria-label', 'Delete ' + x.n); box.append(tile(x.id, x.n, savedShape(x)), del); $('.pat[data-id=custom]').before(box);
  });
}
$('#saveform').onsubmit = e => { e.preventDefault(); if (drawing()) return toast('Tap some squares first.'); if (h.shapes.length > 23 && !h.shapes.some(x => x.m === (custom | FREE))) return toast('You can keep 24 shapes. Delete one first.'); want = custom | FREE; net.send({ t: 'save', n: $('#savename').value, m: custom }); };
function pickSaved() { const x = want && h.shapes.find(x => x.m === want); if (!x) return; want = 0; $('#savename').value = ''; toast('Saved as ' + x.n); if (s.phase === 'play') return; pick = [...pick.filter(i => i !== 'custom' && i !== x.id), x.id]; custom = 0; push(); }
function tile(id, name, p) { const b = el('button', 'pat'), pic = el('div', 'pic'); b.dataset.id = id; b.append(pic, el('span', '', name), el('small')); if (p) { b.title = p.how; shapeCycle(pic, p); } b.onclick = () => choose(id); return b; }
for (let i = 0; i < 25; i++) { const b = el('button'); b.setAttribute('aria-label', 'Row ' + ((i / 5 | 0) + 1) + ', column ' + (i % 5 + 1)); b.onclick = () => { custom ^= 1 << i; push(); }; $('#grid').append(b); }
const drawing = () => pick.includes('custom') && !(custom & ~FREE); // chose "Draw a shape" but has not tapped a square yet
function choose(id) { if (!s || s.phase === 'play') return; pick = pick.includes(id) ? pick.filter(x => x !== id) : [...pick, id]; if (!pick.length && s.phase === 'lobby') pick = [id]; push(); }
function push() { if (s.phase === 'lobby' && !drawing()) net.send({ t: 'set', pats: pick, custom }); if (s.phase === 'won' && pick.includes('custom')) net.send({ t: 'draft', custom }); pats(); main(); }
function pats() {
  const lock = s.phase === 'play';
  $('#pathelp').textContent = lock ? 'Shapes are set until somebody wins.' : s.phase === 'won' ? 'Pick shapes for the next round. Everybody keeps the same card.' : 'Pick one or more. Finishing any of them wins.';
  document.querySelectorAll('.pat').forEach(b => { const id = b.dataset.id, n = h && h.have && h.have[id]; b.setAttribute('aria-pressed', pick.includes(id)); b.disabled = lock; b.lastChild.textContent = s.phase === 'won' && n ? n + ' have it' : ''; });
  $('#custom').hidden = !pick.includes('custom') || lock;
  shapeCycle(document.querySelector('.pat[data-id=custom] .pic'), { show: [custom] });
  [...$('#grid').children].forEach((b, i) => b.setAttribute('aria-pressed', !!(custom >> i & 1)));
}
function main() {
  const b = $('#main'), tip = $('#tip'), what = pick.map(patName).join(' or '), wait = Date.now() < hold; // no accidental click right after a win
  $('#keep').hidden = s.phase !== 'won'; $('#keep').disabled = wait; b.disabled = false;
  if (s.phase === 'play') { const n = s.calls.length; b.textContent = n ? 'Call the next number' : 'Call the first number'; b.disabled = n > 74; tip.textContent = n > 74 ? 'All 75 numbers are out.' : n + ' of 75 called. ' + (s.close[0] ? plural(s.close[0], 'player') + ' one away: ' + names(s.near, s.close[0]) : s.close[1] ? plural(s.close[1], 'player') + ' two away' : ''); return; }
  const ready = pick.length && !drawing(), won = s.phase === 'won'; b.disabled = !ready || wait;
  b.textContent = won ? 'Next round, same cards' : 'Start the game';
  const have = won && h && h.have ? Math.max(0, ...pick.map(id => h.have[id] || 0)) : 0;
  tip.textContent = drawing() ? 'Tap squares below to draw your shape.' : !ready ? 'Pick a shape below for the next round.' : have ? plural(have, 'player') + (have === 1 ? ' already has ' : ' already have ') + what.toLowerCase() + ' and will win right away.' : (won ? 'Next round is for: ' : 'Playing for: ') + what;
}
$('#main').onclick = () => { if (s.phase === 'lobby') net.send({ t: 'start' }); else if (s.phase === 'won') net.send({ t: 'next', pats: pick, custom }); else net.send({ t: 'call', c: s.calls.length }); };
$('#keep').onclick = () => net.send({ t: 'keep' });
function twice(b, label, again, need, fn) { // asks for a second press when there is something to lose
  let t; const reset = () => { clearTimeout(t); t = 0; b.textContent = label; }; reset();
  b.onclick = () => { if (need() && !t) { b.textContent = again; t = setTimeout(reset, 4000); } else { reset(); fn(); } };
}
twice($('#new'), 'New game, new cards', 'Press again to end this game', () => s.phase !== 'lobby' && s.calls.length, () => net.send({ t: 'new' }));
twice($('#clearlog'), 'Clear list', 'Press again to clear', () => true, () => net.send({ t: 'clearlog' }));
$('#lock').onclick = () => net.send({ t: 'lock', on: !s.locked });
$('#unban').onclick = () => net.send({ t: 'unban' });
$('#voice').onclick = () => { voice = !voice; $('#voice').textContent = 'Read aloud: ' + (voice ? 'on' : 'off'); $('#voice').setAttribute('aria-pressed', voice); if (!voice) window.speechSynthesis?.cancel(); };

function draw() {
  const n = s.calls.at(-1), id = s.game + '.' + s.calls.length;
  if (said !== id) { $('#ball').replaceChildren(ball(n, 'pop')); if (said !== null && voice && n) { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(letter(n) + ', ' + n)); } said = id; }
  paint($('#board'), s.calls); setLook(code, s.look); $('#rigbox').hidden = $('#ragebox').hidden = s.look !== 'valora'; press('#look', s.look); press('#auto', s.auto); press('#mode', s.mode); $('#mode').querySelectorAll('button').forEach(b => b.disabled = s.phase !== 'lobby');
  $('#modetip').textContent = (s.mode === 'auto' ? 'Cards mark themselves and winners are announced right away.' : 'Players tap their own numbers and press BINGO. The game checks every claim.') + (s.phase === 'lobby' ? '' : ' You can change this before the next game.');
  $('#count').textContent = plural(s.on, 'player') + ' here';
  $('#won').hidden = s.phase !== 'won';
  if (s.phase === 'won') $('#won').replaceChildren(el('h2', '', 'BINGO!'), el('div', '', names(s.win.map(x => x.n), s.rw) + ' with ' + shapesOf(s.win)));
  $('#lock').textContent = s.locked ? 'Room locked. Unlock it' : 'Lock room'; $('#lock').setAttribute('aria-pressed', s.locked); $('#locktip').textContent = s.locked ? 'Nobody new can join. Players who already have a card can come back.' : '';
  if (newWins(s, seen).n) party(true);
  pats(); main();
}
let sure = '', sureT;
function people() {
  press('#rigged', h.rigged ? 'on' : 'off'); const r = h.rage; press('#rage', r.on ? 'on' : 'off'); press('#rageat', r.at); $('#ragetest').hidden = $('#ragerow').hidden = !r.on;
  $('#ragetip').textContent = (r.on ? 'When Rosie loses ' + r.at + ' rounds in a row, the stream shows it. ' : 'Shows a rage screen when Rosie or CalamityRosie keeps losing. ') + r.who.map(p => p.n + ': ' + (p.c ? plural(p.c, 'loss', 'losses') + ' in a row' : 'no losing streak') + '.').join(' ');
  $('#ph').textContent = 'Players (' + h.total + ')'; $('#unban').hidden = !h.bans; $('#unban').textContent = 'Let ' + plural(h.bans, 'removed player') + ' back in';
  $('#people').replaceChildren(...h.players.map(p => {
    const li = el('li', p.on ? '' : 'off'), k = el('button', '', sure === p.id ? 'Sure?' : 'Remove'); li.append(el('span', '', p.n + (p.on ? '' : ' (away)')));
    if (s && s.phase !== 'lobby') li.append(el('span', p.need < 2 ? 'tag' : 'quiet', p.need ? p.need + ' away' : 'Bingo'));
    k.setAttribute('aria-label', (sure === p.id ? 'Yes, remove ' : 'Remove ') + p.n);
    k.onclick = () => { clearTimeout(sureT); if (sure === p.id) { sure = ''; net.send({ t: 'kick', id: p.id }); } else { sure = p.id; sureT = setTimeout(() => { sure = ''; people(); }, 5000); people(); } };
    li.append(k); return li;
  }));
  if (!h.total) $('#people').append(el('li', 'quiet', 'Nobody yet. Paste the chat message to invite people.'));
  const rows = []; // one line for everybody who won on the same number
  for (const w of h.log) { const last = rows.at(-1); if (last && last.g === w.g && last.r === w.r && last.c === w.c && last.p === w.p) last.n.push(w.n); else rows.push({ ...w, n: [w.n] }); }
  const text = w => 'Game ' + w.g + ', round ' + w.r + ': ' + w.n.join(', ') + ' (' + (w.pn || patName(w.p)) + ', ' + plural(w.c, 'number') + ' called)';
  $('#log').replaceChildren(...rows.slice().reverse().map(w => el('li', 'win', text(w)))); if (!rows.length) $('#log').append(el('li', 'quiet', 'Winners show here and stay between games.'));
  $('#logb').hidden = !rows.length; $('#copylog').onclick = () => copy(rows.map(text).join('\n'), 'Winner list');
}
