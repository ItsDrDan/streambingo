/* Stream Bingo server. The server makes every card, draws every number and checks every win, so a phone can't cheat. */
import { DurableObject } from 'cloudflare:workers';
import './shim.js';
import './namefilter.js';
import { makeCard, rand, active, cleanPatterns, marked, status, PATTERNS } from '../public/bingo.js';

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
const badName = n => globalThis.cgBadName(n) && globalThis.cgBadName(n.split(/[^A-Za-z0-9]+/).filter(w => !MILD.has(w.toLowerCase())).join(' '));
const cleanName = n => String(n || '').normalize('NFKC').replace(/[^\p{L}\p{N}\p{Emoji_Presentation} _.\-!]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 25);

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.players = new Map(); this.sock = new Map(); this.tick = null;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => {
      this.s = await ctx.storage.get('room') || null;
      if (this.s) for (const [k, v] of await ctx.storage.list({ prefix: 'p:' })) this.players.set(k.slice(2), v);
      this.sigs = new Set([...this.players.values()].map(p => p.card.join()));
      for (const ws of ctx.getWebSockets()) { const a = ws.deserializeAttachment(); if (a) this.sock.set(ws, a); }
    });
  }
  async init(code) {
    if (this.s) return null;
    this.s = { code, key: id(24), phase: 'lobby', game: 1, round: 1, pats: ['line'], custom: 0, mode: 'auto', look: code.includes('valora') ? 'valora' : 'classic', calls: [], win: [], auto: 0, nextAt: 0 };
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
    const pats = active(this.s.pats, this.s.custom), calls = new Set(this.s.calls);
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
  need(p, calls = new Set(this.s.calls), pats = active(this.s.pats, this.s.custom)) { return status(marked(p.card, calls), pats); }
  wonRound(pid) { return this.s.win.some(w => w.id === pid && w.r === this.s.round); }

  /* ---- messages out ---- */
  view() {
    const s = this.s, calls = new Set(s.calls), pats = active(s.pats, s.custom), close = [0, 0, 0], near = [];
    if (s.phase !== 'lobby') for (const p of this.inPlay()) {
      if (this.wonRound(p.id)) continue;
      const n = this.need(p, calls, pats).need;
      if (n >= 1 && n <= 3) close[n - 1]++;
      if (n === 1 && near.length < 12) near.push(p.n);
    }
    return { t: 's', code: s.code, phase: s.phase, game: s.game, round: s.round, pats: s.pats, custom: s.custom, mode: s.mode, look: s.look, calls: s.calls, win: s.win.slice(-60), wins: s.win.length, auto: s.auto, nextIn: s.nextAt ? Math.max(0, s.nextAt - Date.now()) : 0, on: this.online().size, close, near };
  }
  hostView() {
    const on = this.online(), calls = new Set(this.s.calls), pats = active(this.s.pats, this.s.custom);
    const players = [...this.players.values()].map(p => ({ id: p.id, n: p.n, on: on.has(p.id), need: this.need(p, calls, pats).need })).sort((a, b) => b.on - a.on || a.need - b.need || a.n.localeCompare(b.n)).slice(0, 300);
    let have = null;
    if (this.s.phase === 'won') { // how many already finished each shape, so the host doesn't pick one that ends at once
      have = {}; const m = this.inPlay().map(p => marked(p.card, calls));
      for (const q of PATTERNS) have[q.id] = m.filter(x => status(x, [q]).need === 0).length;
    }
    return { t: 'h', players, total: this.players.size, have };
  }
  send(ws, o) { try { ws.send(typeof o === 'string' ? o : JSON.stringify(o)); } catch { } }
  all() {
    clearTimeout(this.tick); this.tick = null;
    const v = JSON.stringify(this.view()); let h = null;
    for (const [ws, a] of this.sock) { this.send(ws, v); if (a.r === 'h') this.send(ws, h = h || JSON.stringify(this.hostView())); }
  }
  soon() { if (!this.tick) this.tick = setTimeout(() => this.all(), 700); } // many joins at once become one update

  /* ---- messages in ---- */
  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > 2000 || !this.s) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const a = this.sock.get(ws);
    if (m.t === 'hello' && !a) return this.hello(ws, m);
    if (!a) return;
    if (a.r === 'p' && m.t === 'bingo') return this.claim(ws, a.id);
    if (a.r === 'h') return this.host(m);
  }
  async hello(ws, m) {
    if (m.r === 'h' && m.key !== this.s.key) return this.send(ws, { t: 'err', m: 'This host link does not match the room.' });
    let att = { r: m.r === 'h' ? 'h' : 's' };
    if (m.r === 'p') {
      let p = this.players.get(String(m.id || ''));
      if (!p || p.tok !== m.tok) {
        const n = cleanName(m.n);
        if (n.length < 2) return this.send(ws, { t: 'err', m: 'Type a name with at least 2 letters.' });
        if (badName(n)) return this.send(ws, { t: 'err', m: 'Please pick a different name.' });
        if (this.players.size >= MAX) return this.send(ws, { t: 'err', m: 'This room is full.' });
        const used = new Set([...this.players.values()].map(q => q.n.toLowerCase()));
        let name = n; for (let i = 2; used.has(name.toLowerCase()); i++) name = n + ' (' + i + ')';
        p = { id: id(8), tok: id(20), n: name, card: this.newCard(this.s.phase !== 'lobby') };
        this.players.set(p.id, p); await this.putPlayer(p);
      }
      att = { r: 'p', id: p.id };
      this.send(ws, this.me(p));
    }
    ws.serializeAttachment(att); this.sock.set(ws, att);
    if (att.r === 'p' && this.s.phase === 'play' && this.s.mode === 'auto' && this.check([this.players.get(att.id)])) { await this.save(); return this.all(); }
    this.send(ws, this.view());
    if (att.r === 'h') this.send(ws, this.hostView());
    this.soon();
  }
  me(p) { return { t: 'me', id: p.id, tok: p.tok, n: p.n, card: p.card }; }

  addWin(p, pat) { this.s.win.push({ id: p.id, n: p.n, p: pat, b: this.s.calls.at(-1) || 0, c: this.s.calls.length, r: this.s.round }); }
  check(list) { // automatic mode: everybody who just finished a shape wins together
    const calls = new Set(this.s.calls), pats = active(this.s.pats, this.s.custom); let any = false;
    for (const p of list) if (!this.wonRound(p.id)) { const st = this.need(p, calls, pats); if (st.need === 0) { this.addWin(p, st.pat); any = true; } }
    if (any) { this.s.phase = 'won'; this.s.nextAt = 0; }
    return any;
  }
  async claim(ws, pid) { // tap mode: the player says BINGO and the server checks the card
    const p = this.players.get(pid), s = this.s;
    if (!p || s.mode !== 'tap' || !['play', 'won'].includes(s.phase) || this.wonRound(pid)) return;
    const st = this.need(p);
    if (st.need) return this.send(ws, { t: 'no', need: st.need });
    this.addWin(p, st.pat); s.phase = 'won'; s.nextAt = 0; await this.save(); this.all();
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
    if (m.t === 'set' && on === 'lobby') { if (m.pats) Object.assign(s, cleanPatterns(m.pats, m.custom)); if (m.mode === 'auto' || m.mode === 'tap') s.mode = m.mode; }
    else if (m.t === 'look' && ['classic', 'valora'].includes(m.look)) s.look = m.look;
    else if (m.t === 'auto') { const v = Number(m.sec) || 0; s.auto = v ? Math.min(60, Math.max(4, Math.round(v))) : 0; this.arm(); }
    else if (m.t === 'start' && on === 'lobby') { s.phase = 'play'; this.arm(); }
    else if (m.t === 'keep' && on === 'won') { s.phase = 'play'; this.arm(); }
    else if (m.t === 'next' && on === 'won') { Object.assign(s, cleanPatterns(m.pats, m.custom)); s.round++; s.phase = 'play'; if (s.mode !== 'auto' || !this.check(this.inPlay())) this.arm(); }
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
    this.players.delete(pid); this.sigs.delete(p.card.join()); this.s.win = this.s.win.filter(w => w.id !== pid);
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
