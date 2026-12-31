import { el } from './ui.js';
import { LETTERS } from './bingo.js';
export function board(host) { [...LETTERS].forEach((l, r) => { host.append(el('b', 'l' + l, l)); for (let i = 1; i <= 15; i++) { const c = el('i', 'l' + l, r * 15 + i); c.dataset.n = r * 15 + i; host.append(c); } }); }
export function paint(host, calls) { const on = new Set(calls), last = calls.at(-1); host.querySelectorAll('i').forEach(c => { c.classList.toggle('on', on.has(+c.dataset.n)); c.classList.toggle('last', +c.dataset.n === last); }); }
