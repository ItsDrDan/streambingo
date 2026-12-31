/* Stream Bingo server. The server makes every card, draws every number and checks every win, so a phone can't cheat. */
import { DurableObject } from 'cloudflare:workers';
import './shim.js';
import './namefilter.js';
import { makeCard, rand, active, cleanPatterns, marked, status, PATTERNS, FREE } from '../public/bingo.js';

const RESERVED = new Set(['host', 'play', 'show', 'api', 'index', 'admin']);
const CODE = /^[a-z0-9_]{3,25}$/;
const DAY = 864e5, AWAY = 3 * 60e3, MAX = 3000;
const json = (o, status = 200) => Response.json(o, { status });
const id = n => { const A = 'abcdefghjkmnpqrstuvwxyz23456789'; let s = ''; while (s.length < n) s += A[rand(A.length)]; return s; };

export default {
  async fetch(req, env) {
    const url = new URL(req.url), p = url.pathname.split('/').filter(Boolean);
    if (p[0] === 'api') {
      if (p[1] === 'new' && req.method === 'POST') {
        let want = ''; try { want = String((await req.json()).code || '').trim().toLowerCase(); } catch { }
        if (want && (!CODE.test(want) || RESERVED.has(want) || badName(want))) return json({ error: 'Use 3 to 25 letters, numbers or underscores.' }, 400);
        for (let i = 0; i < 5; i++) {
          const code = want || id(5), key = await env.ROOMS.get(env.ROOMS.idFromName(code)).init(code);
          if (key) return json({ code, key });
          if (want) return json({ error: 'That room name is taken. If it is yours, open your saved host link.' }, 409);
        }
        return json({ error: 'Please try again.' }, 500);
      }
      if (p[1] === 'room' && CODE.test(p[2] || '') && req.headers.get('Upgrade') === 'websocket') return env.ROOMS.get(env.ROOMS.idFromName(p[2])).fetch(req);
      return json({ error: 'Not found' }, 404);
    }
    // /code is the phone page, /code/show is the stream page
    const code = (p[0] || '').toLowerCase();
    if (CODE.test(code) && !RESERVED.has(code)) {
      if (p.length === 1) return env.ASSETS.fetch(new URL('/play', url));
      if (p.length === 2 && p[1] === 'show') return env.ASSETS.fetch(new URL('/show', url));
    }
    return Response.redirect(url.origin + '/', 302);
  }
};

// The shared filter was written for classrooms. These milder words are common in Twitch names, so they pass here.
const MILD = new Set(['420', '69', 'kill', 'nut', 'nuts', 'drunk', 'weed', 'damn', 'hell', 'crap', 'simp', 'bomb', 'balls', 'butt', 'bong', 'stoner', 'wtf', 'stfu']);
// Letters from other alphabets that look like ours, so a swear can't hide behind them.
const LOOK = Object.fromEntries([...'аaеeоoрpсcуyхxіiјjѕsԁdһhкkмmтtвbнhɡgαaοoρpνvιiκkτtυuεe'].reduce((l, c, i, a) => (i % 2 || l.push([c, a[i + 1]]), l), []));
const latin = n => [...n.normalize('NFKD').toLowerCase()].map(c => LOOK[c] || c).join('');
const badName = n => { const l = latin(n); return globalThis.cgBadName(l) && globalThis.cgBadName(l.split(/[\s_.\-]+/).filter(w => !MILD.has(w)).join(' ')); };
const isLink = n => /https?|www\.|discord[\s._-]*gg|\.(gg|com|net|org|tv|io|ly|me|xyz|link|shop)(?![a-z])/.test(latin(n));
const plainName = n => latin(n).replace(/[1i|!]/g, 'l').replace(/0/g, 'o').replace(/[^a-z0-9]/g, '');
const ROSIE = new Set(['Rosie', 'CalamityRosie'].map(plainName)); // who Rosie Rage watches
const cleanName = n => String(n || '').normalize('NFKC').replace(/[^\p{L}\p{N}\p{Emoji_Presentation} _.\-!]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 25);

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.players = new Map(); this.sock = new Map(); this.tick = null; this.fresh = new Set(); this.wait = new Map(); this.draft = 0;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => {
      this.s = await ctx.storage.get('room') || null;
      if (this.s) this.s = { locked: false, ban: [], log: [], rage: false, rageAt: 3, streak: {}, raging: null, rigged: true, shapes: [], ...this.s };
      if (this.s) for (const [k, v] of await ctx.storage.list({ prefix: 'p:' })) this.players.set(k.slice(2), v);
      this.sigs = new Set([...this.players.values()].map(p => p.card.join()));
      for (const ws of ctx.getWebSockets()) { const a = ws.deserializeAttachment(); if (a) this.sock.set(ws, a); }
    });
  }
  async init(code) {
    if (this.s) return null;
    this.s = { code, key: id(24), phase: 'lobby', game: 1, round: 1, pats: ['line'], custom: 0, mode: 'auto', look: code.includes('valora') ? 'valora' : 'classic', locked: false, ban: [], log: [], rage: false, rageAt: 3, streak: {}, raging: null, rigged: true, shapes: [], calls: [], win: [], auto: 0, nextAt: 0 };
    await this.save(); return this.s.key;
  }
  async save() {
    await this.ctx.storage.put('room', this.s);
    await this.ctx.storage.setAlarm(this.s.nextAt || Date.now() + 180 * DAY);
  }
  putPlayer(p) { return this.ctx.storage.put('p:' + p.id, p); }

  async fetch() {
    const [client, ws] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(ws);
    if (!this.s) { ws.send(JSON.stringify({ t: 'gone' })); ws.close(4004, 'no room'); }
    return new Response(null, { status: 101, webSocket: client });
  }

  /* ---- cards ---- */
  newCard(late) { // never the same as another card in the room; a late card can't start closer than the typical player
    const pats = active(this.s.pats, this.s.custom, this.s.shapes), calls = new Set(this.s.calls);
    let floor = 0, best = null, far = -1;
    if (late && calls.size) {
      const all = [...this.players.values()].map(p => status(marked(p.card, calls), pats).need).sort((a, b) => a - b);
      floor = Math.max(2, all[all.length >> 1] || 0);
    }
    for (let i = 0; i < 60; i++) {
      const c = makeCard(); if (this.sigs.has(c.join())) continue;
      const need = floor ? status(marked(c, calls), pats).need : 99;
      if (need > far) { far = need; best = c; }
      if (need >= floor) break;
    }
    this.sigs.add(best.join()); return best;
  }
  online() { const s = new Set(); for (const a of this.sock.values()) if (a.r === 'p') s.add(a.id); return s; }
  inPlay() { const on = this.online(), now = Date.now(); return [...this.players.values()].filter(p => on.has(p.id) || now - (p.left || 0) < AWAY); }
  need(p, calls = new Set(this.s.calls), pats = active(this.s.pats, this.s.custom, this.s.shapes)) { return status(marked(p.card, calls), pats); }
  winOf(pid) { return this.s.win.find(w => w.id === pid && w.r === this.s.round); }
  wonRound(pid) { return !!this.winOf(pid); }

  /* ---- messages out ---- */
  view() { // win = names of the latest winners this round, rw = how many there are in all
    const s = this.s, rw = s.win.filter(w => w.r === s.round), won = new Set(rw.map(w => w.id)), calls = new Set(s.calls), pats = active(s.pats, s.custom, s.shapes), close = [0, 0, 0], near = [];
    if (s.phase !== 'lobby') for (const p of this.inPlay()) {
      if (won.has(p.id)) continue;
      const n = this.need(p, calls, pats).need;
      if (n >= 1 && n <= 3) close[n - 1]++;
      if (n === 1 && near.length < 12) near.push(p.n);
    }
    return { t: 's', code: s.code, phase: s.phase, game: s.game, round: s.round, pats: s.pats, custom: s.custom, mode: s.mode, look: s.look, calls: s.calls, win: rw.slice(-12).map(({ n, p, c }) => ({ n, p, c })), rw: rw.length, locked: s.locked, shapes: s.shapes.filter(x => s.pats.includes(x.id)), rigged: s.rigged && s.look === 'valora', rage: s.rage && s.look === 'valora' ? s.raging : null, auto: s.auto, nextIn: s.nextAt ? Math.max(0, s.nextAt - Date.now()) : 0, on: this.online().size, close, near };
  }
  hostView() {
    const on = this.online(), calls = new Set(this.s.calls), pats = active(this.s.pats, this.s.custom, this.s.shapes);
    const players = [...this.players.values()].map(p => ({ id: p.id, n: p.n, on: on.has(p.id), need: this.need(p, calls, pats).need })).sort((a, b) => b.on - a.on || a.need - b.need || a.n.localeCompare(b.n)).slice(0, 300);
    let have = null;
    if (this.s.phase === 'won') { // how many already finished each shape, so the host doesn't pick one that ends at once
      have = {}; const m = this.inPlay().map(p => marked(p.card, calls));
      for (const q of [...PATTERNS, ...active(['custom', ...this.s.shapes.map(x => x.id)], this.draft, this.s.shapes)]) have[q.id] = m.filter(x => status(x, [q]).need === 0).length;
    }
    return { t: 'h', players, total: this.players.size, have, log: this.s.log.slice(-150), bans: this.s.ban.length, shapes: this.s.shapes, rigged: this.s.rigged, rage: { on: this.s.rage, at: this.s.rageAt, who: [...this.players.values()].filter(p => ROSIE.has(plainName(p.n))).map(p => ({ n: p.n, c: this.s.streak[plainName(p.n)]?.c || 0 })) } };
  }
  send(ws, o) { try { ws.send(typeof o === 'string' ? o : JSON.stringify(o)); } catch { } }
  all() {
    clearTimeout(this.tick); this.tick = null;
    const v = JSON.stringify(this.view()); let h = null;
    for (const [ws, a] of this.sock) {
      if (a.id && this.fresh.has(a.id)) this.sendWin(ws, a.id);
      this.send(ws, v); if (a.r === 'h') this.send(ws, h = h || JSON.stringify(this.hostView()));
    }
    this.fresh.clear();
  }
  sendWin(ws, pid) { const w = this.winOf(pid); if (w) this.send(ws, { t: 'won', pn: this.nameOf(w.p), g: this.s.game, r: w.r, p: w.p, c: w.c, tie: this.s.win.filter(x => x.r === w.r && x.c === w.c).length - 1 }); }
  soon() { if (!this.tick) this.tick = setTimeout(() => this.all(), 700); } // many joins at once become one update

  /* ---- messages in ---- */
  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > 2000 || !this.s) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const a = this.sock.get(ws);
    if (m.t === 'hello' && !a) return this.hello(ws, m);
    if (!a) return;
    if (a.r === 'p' && m.t === 'bingo') return this.claim(ws, a.id, m.marks);
    if (a.r === 'h') return this.host(m);
  }
  async hello(ws, m) {
    if (m.r === 'h' && m.key !== this.s.key) return this.send(ws, { t: 'err', m: 'This host link does not match the room.' });
    if (this.sock.has(ws) || ws.busy) return; ws.busy = true;
    try { await this.enter(ws, m); } finally { ws.busy = false; }
  }
  async enter(ws, m) {
    const no = (t, why) => this.send(ws, { t: 'err', m: t, why });
    let att = { r: m.r === 'h' ? 'h' : 's' };
    if (m.r === 'p') {
      let p = this.players.get(String(m.id || ''));
      if (!p || p.tok !== m.tok) {
        const n = cleanName(m.n), dev = String(m.dev || '').slice(0, 24), owner = m.hk === this.s.key;
        if (n.length < 2) return this.send(ws, { t: 'err', m: 'Type a name with at least 2 letters.' });
        if (badName(n) || isLink(n)) return no('Please pick a different name.');
        if (!owner && [this.s.code, 'host', 'streamer', 'mod', 'moderator', 'admin', 'valora', 'valoraplays'].some(r => plainName(r) === plainName(n))) return no('That name is saved for the host. Please pick a different one.');
        if (this.s.ban.some(b => b.dev && b.dev === dev || b.n === plainName(n) && b.n)) return no('The host removed you from this room.', 'ban');
        if (this.s.locked && !owner) return no('The host has closed the room to new players. Try again next game.', 'locked');
        if (this.players.size >= MAX) return this.send(ws, { t: 'err', m: 'This room is full.' });
        const used = new Set([...this.players.values()].map(q => q.n.toLowerCase()));
        let name = n; for (let i = 2; used.has(name.toLowerCase()); i++) name = n + ' (' + i + ')';
        p = { id: id(8), tok: id(20), n: name, dev, card: this.newCard(this.s.phase !== 'lobby') };
        this.players.set(p.id, p); await this.putPlayer(p);
      }
      att = { r: 'p', id: p.id };
      this.send(ws, this.me(p)); if (this.wonRound(p.id)) this.sendWin(ws, p.id);
    }
    if (ws.readyState > 1) return; // left while joining
    ws.serializeAttachment(att); this.sock.set(ws, att);
    if (att.r === 'p' && this.s.phase === 'play' && this.s.mode === 'auto' && this.check([this.players.get(att.id)])) { await this.save(); return this.all(); }
    this.send(ws, this.view());
    if (att.r === 'h') this.send(ws, this.hostView());
    this.soon();
  }
  me(p) { return { t: 'me', id: p.id, tok: p.tok, n: p.n, card: p.card }; }

  nameOf(pat) { return this.s.shapes.find(x => x.id === pat)?.n; } // saved shapes only
  addWin(p, pat) {
    this.fresh.add(p.id); this.s.log.push({ id: p.id, n: p.n, p: pat, pn: this.nameOf(pat), c: this.s.calls.length, g: this.s.game, r: this.s.round }); if (this.s.log.length > 1000) this.s.log.splice(0, this.s.log.length - 1000);
    this.s.win.push({ id: p.id, n: p.n, p: pat, b: this.s.calls.at(-1) || 0, c: this.s.calls.length, r: this.s.round });
  }
  tally() { // Rosie's losses in a row: one per round, counted when somebody else gets bingo. A win later in that round clears it
    const s = this.s, k = s.game + '.' + s.round;
    for (const p of this.inPlay()) {
      const q = plainName(p.n); if (!ROSIE.has(q)) continue;
      const r = s.streak[q] || { c: 0, k: '' };
      if (this.wonRound(p.id)) { s.streak[q] = { c: 0, k }; if (s.raging?.n === p.n) s.raging = null; continue; }
      if (r.k === k) continue;
      s.streak[q] = { c: r.c + 1, k };
      if (s.rage && (r.c + 1) % s.rageAt === 0) s.raging = { n: p.n, c: r.c + 1, i: id(6) };
    }
  }
  check(list) { // automatic mode: everybody who just finished a shape wins together
    const calls = new Set(this.s.calls), pats = active(this.s.pats, this.s.custom, this.s.shapes); let any = false;
    for (const p of list) if (!this.wonRound(p.id)) { const st = this.need(p, calls, pats); if (st.need === 0) { this.addWin(p, st.pat); any = true; } }
    if (any) { this.s.phase = 'won'; this.s.nextAt = 0; this.tally(); }
    return any;
  }
  async claim(ws, pid, marks) { // tap mode: only squares that were called AND marked count. A wrong BINGO costs 5 seconds
    const p = this.players.get(pid), s = this.s;
    if (!p || s.mode !== 'tap' || !['play', 'won'].includes(s.phase) || this.wonRound(pid)) return;
    const left = (this.wait.get(pid) || 0) - Date.now(); if (left > 0) return this.send(ws, { t: 'no', wait: left });
    const mine = new Set(Array.isArray(marks) ? marks.slice(0, 75) : []), st = this.need(p, new Set(s.calls.filter(n => mine.has(n))));
    if (st.need) { this.wait.set(pid, Date.now() + 5000); return this.send(ws, { t: 'no', wait: 5000 }); }
    this.wait.delete(pid);
    this.addWin(p, st.pat); s.phase = 'won'; s.nextAt = 0; this.tally(); await this.save(); this.all();
  }
  arm() { this.s.nextAt = this.s.phase === 'play' && this.s.auto && this.s.calls.length < 75 ? Date.now() + this.s.auto * 1000 : 0; }
  async call() {
    const s = this.s; if (s.phase !== 'play' || s.calls.length >= 75) return;
    const left = []; for (let n = 1; n <= 75; n++) if (!s.calls.includes(n)) left.push(n);
    s.calls.push(left[rand(left.length)]);
    if (s.mode !== 'auto' || !this.check(this.inPlay())) this.arm();
    await this.save(); this.all();
  }
  async host(m) {
    const s = this.s, on = s.phase;
    if (m.t === 'call') { if (m.c !== undefined && m.c !== s.calls.length) return; return this.call(); } // a double tap draws one ball
    if (m.t === 'set' && on === 'lobby') { if (m.pats) Object.assign(s, cleanPatterns(m.pats, m.custom, s.shapes)); if (m.mode === 'auto' || m.mode === 'tap') s.mode = m.mode; }
    else if (m.t === 'look' && ['classic', 'valora'].includes(m.look)) s.look = m.look;
    else if (m.t === 'auto') { const v = Number(m.sec) || 0; s.auto = v ? Math.min(60, Math.max(4, Math.round(v))) : 0; this.arm(); }
    else if (m.t === 'start' && on === 'lobby') { s.phase = 'play'; this.arm(); }
    else if (m.t === 'keep' && on === 'won') { s.phase = 'play'; this.arm(); }
    else if (m.t === 'next' && on === 'won') { Object.assign(s, cleanPatterns(m.pats, m.custom, s.shapes)); s.round++; s.phase = 'play'; if (s.mode !== 'auto' || !this.check(this.inPlay())) this.arm(); }
    else if (m.t === 'lock') s.locked = !!m.on;
    else if (m.t === 'rage') { if ('on' in m) s.rage = !!m.on; if ([3, 5, 7].includes(m.at)) s.rageAt = m.at; if (!s.rage) s.raging = null; }
    else if (m.t === 'rigged') s.rigged = !!m.on;
    else if (m.t === 'ragetest' && s.rage) s.raging = { n: 'CalamityRosie', c: s.rageAt, i: id(6), test: true };
    else if (m.t === 'save') { // keep a drawn shape for later games. The same squares again just change the name
      const mask = cleanPatterns(['custom'], m.m).custom | FREE, n = cleanName(m.n).slice(0, 18).trim(), old = s.shapes.find(x => x.m === mask); if (mask === FREE) return;
      if (old) old.n = n || old.n; else if (s.shapes.length < 24) s.shapes.push({ id: 'my_' + id(5), n: n || 'My shape ' + (s.shapes.length + 1), m: mask }); else return;
    }
    else if (m.t === 'unsave') { // not while the round is using it
      if (on !== 'lobby' && s.pats.includes(m.id)) return;
      s.shapes = s.shapes.filter(x => x.id !== m.id); s.pats = s.pats.filter(x => x !== m.id); if (!s.pats.length) s.pats = ['line'];
    }
    else if (m.t === 'unban') s.ban = [];
    else if (m.t === 'clearlog') s.log = [];
    else if (m.t === 'draft') { this.draft = cleanPatterns(['custom'], m.custom).custom; for (const [ws, a] of this.sock) if (a.r === 'h') this.send(ws, this.hostView()); return; }
    else if (m.t === 'new') return this.newGame();
    else if (m.t === 'kick') return this.kick(String(m.id));
    else return;
    await this.save(); this.all();
  }
  async newGame() {
    const s = this.s, on = this.online(), now = Date.now(), gone = [], put = {};
    Object.assign(s, { phase: 'lobby', game: s.game + 1, round: 1, calls: [], win: [], nextAt: 0 });
    this.sigs.clear();
    for (const p of [...this.players.values()]) {
      if (!on.has(p.id) && now - (p.left || 0) > 10 * 60e3) { this.players.delete(p.id); gone.push('p:' + p.id); continue; }
      p.card = this.newCard(false); put['p:' + p.id] = p;
    }
    const keys = Object.keys(put);
    for (let i = 0; i < gone.length; i += 128) await this.ctx.storage.delete(gone.slice(i, i + 128));
    for (let i = 0; i < keys.length; i += 128) await this.ctx.storage.put(Object.fromEntries(keys.slice(i, i + 128).map(k => [k, put[k]])));
    await this.save();
    for (const [ws, a] of this.sock) if (a.r === 'p' && this.players.has(a.id)) this.send(ws, this.me(this.players.get(a.id)));
    this.all();
  }
  async kick(pid) {
    const p = this.players.get(pid); if (!p) return;
    this.players.delete(pid); this.sigs.delete(p.card.join()); this.s.win = this.s.win.filter(w => w.id !== pid); this.s.log = this.s.log.filter(w => w.id !== pid);
    this.s.ban = [...this.s.ban, { dev: p.dev || '', n: plainName(p.n) }].slice(-300);
    await this.ctx.storage.delete('p:' + pid);
    if (this.s.phase === 'won' && !this.s.win.some(w => w.r === this.s.round)) { this.s.phase = 'play'; this.arm(); }
    for (const [ws, a] of [...this.sock]) if (a.id === pid) { this.send(ws, { t: 'kicked' }); this.sock.delete(ws); try { ws.close(4001, 'removed'); } catch { } }
    await this.save(); this.all();
  }
  async webSocketClose(ws) { await this.drop(ws); }
  async webSocketError(ws) { await this.drop(ws); }
  async drop(ws) {
    const a = this.sock.get(ws); this.sock.delete(ws); try { ws.close(); } catch { }
    if (!a) return;
    if (a.r === 'p' && !this.online().has(a.id)) { const p = this.players.get(a.id); if (p) { p.left = Date.now(); await this.putPlayer(p); } }
    this.soon();
  }
  async alarm() {
    const s = this.s; if (!s) return;
    if (s.nextAt) {
      if (!this.sock.size) { s.nextAt = 0; s.auto = 0; return this.save(); } // everybody left
      return this.call();
    }
    if (!this.sock.size) { await this.ctx.storage.deleteAll(); this.s = null; this.players.clear(); this.sigs.clear(); } // unused for 180 days
    else await this.save();
  }
}
