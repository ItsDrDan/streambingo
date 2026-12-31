/* Bingo rules, used by both the server and the pages. Squares are numbered 0-24, left to right, top to bottom.
   A set of squares is one 25-bit number (a mask). Square 12 is the free center. */
export const LETTERS = 'BINGO';
export const letter = n => LETTERS[Math.floor((n - 1) / 15)];
export const FREE = 1 << 12, ALL = (1 << 25) - 1;

export function rand(n) { // fair whole number from 0 to n-1
  const a = new Uint32Array(1), top = Math.floor(2 ** 32 / n) * n;
  do crypto.getRandomValues(a); while (a[0] >= top);
  return a[0] % n;
}
export function makeCard() {
  const card = Array(25).fill(0);
  for (let c = 0; c < 5; c++) {
    const pool = Array.from({ length: 15 }, (_, i) => c * 15 + i + 1);
    for (let r = 0; r < 5; r++) card[r * 5 + c] = pool.splice(rand(pool.length), 1)[0];
  }
  card[12] = 0;
  return card;
}

const draw = s => { let m = 0; [...s.replace(/\s/g, '')].forEach((ch, i) => { if (ch === 'X') m |= 1 << i; }); return m; };
const range = [0, 1, 2, 3, 4];
const of = f => range.map(i => range.reduce((m, j) => m | 1 << f(i, j), 0));
const ROWS = of((i, j) => i * 5 + j), COLS = of((i, j) => j * 5 + i), DIAGS = [draw('X.....X.....X.....X.....X'), draw('....X...X...X...X...X....')];
const LINES = [...ROWS, ...COLS, ...DIAGS];
const block = (r, c, n) => { let m = 0; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) m |= 1 << (r + i) * 5 + c + j; return m; };

/* show = the masks the little picture flips through */
const P = (id, name, speed, masks, how, show) => ({ id, name, speed, masks, how, show: show || masks });
export const PATTERNS = [
  P('line', 'Any line', 'Quick', LINES, 'Any row, column or diagonal', [ROWS[1], COLS[3], DIAGS[0]]),
  P('row', 'Any row', 'Quick', ROWS, 'Five across'),
  P('col', 'Any column', 'Quick', COLS, 'Five down'),
  P('diag', 'Diagonal', 'Quick', DIAGS, 'Corner to corner, either way'),
  P('corners', 'Four corners', 'Quick', [draw('X...X...............X...X')], 'All four corner squares'),
  P('stamp', 'Postage stamp', 'Quick', [block(0, 3, 2), block(0, 0, 2), block(3, 0, 2), block(3, 3, 2)], 'A 2 by 2 block in any corner'),
  P('two', 'Two lines', 'Medium', LINES.flatMap((a, i) => LINES.slice(i + 1).map(b => a | b)), 'Any two lines', [ROWS[0] | ROWS[3], COLS[1] | ROWS[4], DIAGS[0] | COLS[4]]),
  P('plus', 'Plus', 'Medium', [ROWS[2] | COLS[2]], 'Middle row and middle column'),
  P('x', 'Letter X', 'Medium', [DIAGS[0] | DIAGS[1]], 'Both diagonals'),
  P('t', 'Letter T', 'Medium', [ROWS[0] | COLS[2]], 'Top row and middle column'),
  P('l', 'Letter L', 'Medium', [COLS[0] | ROWS[4]], 'Left column and bottom row'),
  P('nine', 'Block of nine', 'Medium', [block(1, 1, 3)], 'The 3 by 3 block in the middle'),
  P('smile', 'Smiley', 'Medium', [draw('.....' + '.X.X.' + '.....' + 'X...X' + '.XXX.')], 'Two eyes and a grin'),
  P('diamond', 'Diamond', 'Medium', [draw('..X..' + '.X.X.' + 'X...X' + '.X.X.' + '..X..')], 'The big diamond outline'),
  P('arrow', 'Arrow', 'Medium', [draw('..X..' + '.XXX.' + 'X.X.X' + '..X..' + '..X..')], 'Pointing up'),
  P('crown', 'Crown', 'Long', [draw('.....' + 'X.X.X' + 'XXXXX' + 'XXXXX' + '.....')], 'Fit for a champion'),
  P('heart', 'Heart', 'Long', [draw('.X.X.' + 'XXXXX' + 'XXXXX' + '.XXX.' + '..X..')], 'A full heart'),
  P('frame', 'Picture frame', 'Long', [ROWS[0] | ROWS[4] | COLS[0] | COLS[4]], 'All the outside squares'),
  P('checker', 'Checkerboard', 'Long', [draw('X.X.X.X.X.X.X.X.X.X.X.X.X')], 'Every other square'),
  P('blackout', 'Blackout', 'Long', [ALL], 'The whole card'),
  P('longgum', 'Long GumGum', 'Valora', [draw('.XXXX' + 'X....' + '.XXX.' + '....X' + 'XXXX.')], 'One long, wiggly GumGum'),
  P('merlin', 'Merlin', 'Valora', [draw('X...X' + 'XX.XX' + 'X.X.X' + 'XXXXX' + '.XXX.')], 'A very suspicious cat'),
  P('harlow', 'Harlow', 'Valora', [draw('X...X' + 'XX.XX' + '.XXX.' + '..X..' + '.X.X.')], 'A crow in flight')
];
let SAVED = []; // the host's saved shapes, in the browser only. The server passes its own list, because one server can hold many rooms
export const setSaved = list => { SAVED = list || []; };
export const savedShape = x => P(x.id, x.n, 'Saved', [x.m], 'A shape the host saved');
export function active(ids, custom, saved = SAVED) { // the chosen patterns, including one the host drew
  return ids.map(id => id === 'custom' ? P('custom', 'Custom shape', 'Custom', [custom | 0], 'Drawn by the host') : PATTERNS.find(p => p.id === id) || saved.filter(x => x.id === id).map(savedShape)[0]).filter(p => p && p.masks[0]);
}
export function cleanPatterns(ids, custom, saved = []) {
  custom = (Number(custom) | 0) & ALL;
  const ok = new Set(PATTERNS.map(p => p.id));
  const out = [...new Set(Array.isArray(ids) ? ids : [])].filter(i => ok.has(i) || saved.some(x => x.id === i) || i === 'custom' && custom & ~FREE);
  return { pats: out.length ? out : ['line'], custom };
}
const bits = m => { let n = 0; while (m) { m &= m - 1; n++; } return n; };
export function marked(card, calls) { const s = calls instanceof Set ? calls : new Set(calls); return card.reduce((m, n, i) => s.has(n) ? m | 1 << i : m, FREE); }
/* How far a card is from a win: need = squares missing, pat = the closest pattern, miss = mask of every square that
   would be the last one needed (only filled in when need is 1), hit = the finished squares when need is 0. */
export function status(have, pats) {
  let need = 99, pat = '', miss = 0, hit = 0;
  for (const p of pats) for (const m of p.masks) {
    const left = m & ~have, n = bits(left);
    if (n < need) { need = n; pat = p.id; miss = 0; }
    if (n === need && n === 1) miss |= left;
    if (!n) hit |= m;
  }
  return { need, pat, miss, hit };
}
