// 通信: 2 台で同じ町を歩く。相手がくまの片方を動かす。
// claude.ai では「room」を、それ以外のページでは p2p.js（2 台を直接つなぐ）を使う。相手から来る値は、だれでも書けるものとして、数の範囲・種類・長さをたしかめてから使う。
import { G, KEEP } from './state.js';
import { VEH } from './traffic.js';
import { LM } from './geo.js';
import { LORE } from './lore.js';
import { removeCollider } from './field.js';
import { Sound } from './audio.js';

const num = (v, a, b, d = 0) => typeof v === 'number' && Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d;
const int = (v, a, b, d = 0) => Math.round(num(v, a, b, d));
const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
const clean = (s, n = 8) => typeof s === 'string' ? [...s.replace(/[\p{C}<>&"'`]/gu, '').trim()].slice(0, n).join('') : '';
const turn = d => { while (d > Math.PI) d -= 6.2832; while (d < -Math.PI) d += 6.2832; return d; };
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s !== undefined) e.textContent = s; return e; };
const btn = (s, small, f, c) => { const b = el('button', c); b.type = 'button'; b.append(el('span', '', s)); if (small) b.append(el('small', '', small)); b.onclick = f; return b; };
export const PHRASES = ['こっちだよ！', 'まって！', 'いっしょに行こう', 'ありがとう', 'すごい！', 'おなかすいた'];
const WTH = ['clear', 'cloud', 'rain', 'snow'];
/** 送る間隔（秒）と、相手がいなくなったとみなすまで（秒） */
const EVERY = 1 / 15, GONE = 8;

/** 部屋の決めごと（だれがどのくまか・名前）。番号の大きいほうが新しい。同じなら文字の順 */
export const newer = (a, b) => a.n > b.n || (a.n === b.n && a.w > b.w);
export const readReg = r => r && typeof r === 'object' && typeof r.w === 'string' && r.w.length < 80 ? { n: int(r.n, 0, 1e6), w: r.w, b: r.b === 1 ? 1 : 0 } : null;
export const readNames = r => r && typeof r === 'object' && typeof r.w === 'string' && r.w.length < 80 ? { n: int(r.n, 0, 1e6), w: r.w, v: [clean(r.a), clean(r.b)] } : null;
/** 部屋にいる人のうち、遊ぶ 2 人（先に入った順） */
export const seats = L => L.filter(p => p.presence && p.presence.v === 1).sort((a, b) => num(a.presence.t, 0, 1e14) - num(b.presence.t, 0, 1e14) || (a.peer < b.peer ? -1 : 1)).slice(0, 2);
/** 相手の状態を、安全な形に直す */
export function readState(s) {
  if (!s || typeof s !== 'object') return null; const m = int(s.m, 0, 5, -1); if (m < 0) return null;
  const o = { m, c: num(s.c, 0, 1e14), x: num(s.x, -20000, 20000), y: num(s.y, -100, 5000), z: num(s.z, -20000, 20000), a: num(s.a, -1e4, 1e4), u: num(s.u, -60, 60), w: num(s.w, -60, 60), p: num(s.p, 0, 60), j: num(s.j, -40, 40), f: int(s.f, 0, 63), v: num(s.v, -60, 60), r: num(s.r, -1.2, 1.2), o: num(s.o, -1, 1), i: num(s.i, -1, 1), h: int(s.h, 0, 0xffffff), q: num(s.q, 0, 1), t: '' };
  if (m === 1) { if (!own(VEH, s.t)) return null; o.t = s.t; } if (m === 2) o.t = s.t === 'row' ? 'row' : 'yakata'; return o;
}

export class Net {
  /** h: {player, mate, bears, traffic, boats, ui, story, playing, begin, warp, status, seatOf, walkOut, alive} */
  constructor(h) {
    this.h = h; this.base = null; this.room = null; this.code = ''; this.state = 'off'; this.me = ''; this.t0 = 0; this.reg = null; this.names = null; this.rd = -1; this.go = false; this.S = null; this.peer = null; this.sendT = 0; this.lost = 0; this.seen = {}; this.car = null; this.cx = []; this.cnt = { w: 0, p: 0, h: 0, k: 0 }; this.msg = ''; this.first = true; this.body = null; this.box = document.getElementById('pal'); this.off = [];
    if (this.box) this.box.onclick = () => this.panel();
  }
  /** つながっていて、二人とも出発したか */
  get on() { return this.go && !!this.peer && !!this.S; }
  /** 相手のくまを、相手の動きで動かすか（自分が建物や昔の町の中のときは、いつものつれが付いてくる） */
  get live() { return this.on && !this.h.story.stage; }
  /** 相手のくまが、いまここから見えない所にいるか */
  get hide() { if (!this.live) return false; const s = this.S; return s.m === 3 || s.m === 5 || Math.hypot(s.x - this.h.player.pos.x, s.z - this.h.player.pos.z) > 420; }
  /** 相手が、自分の車のとなりに乗っているか */
  get rider() { return this.live && this.S.m === 4; }
  get far() { const m = this.h.mate, p = this.h.player.pos; return this.live && (this.hide || Math.hypot(m.x - p.x, m.z - p.z) > 6); }
  get myBear() { return this.reg ? this.reg.w === this.me ? this.reg.b : 1 - this.reg.b : G.active; }
  palName() { return G.names[1 - G.active]; }

  // ───── 部屋 ─────
  async connect() {
    if (this.base) return true; const C = globalThis.claude; if (!C || typeof C.use !== 'function') { try { this.base = (await import('./p2p.js')).p2p; } catch (e) { console.warn('通信', e); return false; } return true; }
    this.msg = 'つないでいます…'; this.draw(); let r = null; try { r = await Promise.race([C.use('room'), new Promise(q => setTimeout(() => q(null), 65000))]); } catch (e) { r = null; }
    if (!r) return false; this.base = r;
    r.onPeers(() => { if (this.state === 'off') this.draw(); }, () => { this.base = null; if (this.state !== 'off') this.end('通信が切れました。'); else this.draw(); });
    return true;
  }
  open() { return this.base ? this.base.peers().filter(p => !p.sameTab && p.presence.kt === 1 && typeof p.presence.code === 'string' && /^\d{4}$/.test(p.presence.code)).map(p => p.presence.code).filter((c, i, a) => a.indexOf(c) === i).slice(0, 8) : []; }
  async enter(code, host) {
    if (this.busy) return; this.busy = true; this.msg = '部屋に入っています…'; this.draw();
    try {
      if (!await this.connect()) { this.msg = 'この画面では、通信が使えません。claude.ai で開いたページで、サインインして試してください。'; return; }
      const R = await this.base.join(this.base.direct ? code : 'kuma-' + code, host); if (!this.base.direct) await new Promise(q => setTimeout(q, host ? 400 : 1600));
      const L = R.peers(), mine = L.find(p => p.sameTab), others = L.filter(p => !p.sameTab && p.presence.v === 1); if (!mine) { await R.leave(); this.msg = 'うまく入れませんでした。もう一度ためしてください。'; return; }
      if (others.length > 1) { await R.leave(); this.msg = 'その部屋は、もう 2 人います。'; return; } if (!host && !others.length) { await R.leave(); this.msg = `「${code}」の部屋が見つかりません。番号をたしかめてください。`; return; }
      this.room = R; this.code = code; this.me = mine.peer; this.t0 = Date.now(); this.state = 'lobby'; this.go = false; this.S = null; this.peer = null; this.rd = -1; this.cx = []; this.seen = {}; this.first = true; this.lost = 0; this.host = host; this.reg = { n: host ? 1 : 0, w: this.me, b: G.active }; this.names = { n: host ? 1 : 0, w: this.me, v: [...G.names] }; this.msg = '';
      this.tries = 0; this.keep = { active: G.active, wLock: G.wLock }; this.push(); if (host) this.base.presence({ kt: 1, code });
      this.off = [R.onPeers(() => this.sync(), e => { if (this.room === R) this.end(e && e.code === 'limit_reached' ? '部屋がいっぱいです。' : '通信が切れました。'); })];
    } catch (e) { const c = e && e.code; if (c === 'taken' && host && (this.tries = (this.tries || 0) + 1) < 4) { this.busy = false; return await this.make(); } const M = { no_room: `「${code}」の部屋が見つかりません。番号と、相手の画面が開いたままかを、たしかめてください。`, full: 'その部屋は、もう 2 人います。', offline: '通信の仲介につながりませんでした。ネットの接続をたしかめて、もう一度ためしてください。', taken: 'うまく部屋を作れませんでした。もう一度ためしてください。', unsupported: 'このブラウザーは、通信に対応していません。Safari か Chrome の新しい版で試してください。' }; this.msg = own(M, c) ? M[c] : e && e.code === 'not_permitted' ? 'この画面では、部屋に入れません。' : e && e.code === 'limit_reached' ? 'いまは部屋を開けません。少し待ってください。' : 'うまくつながりませんでした。もう一度ためしてください。'; }
    finally { this.busy = false; this.draw(); }
  }
  /** 番号のけた数。直接つなぐときは、知らない人が当てにくいように 6 けた */
  get dig() { return this.base && this.base.direct ? 6 : 4; }
  /** 相手に送る、番号つきのリンク */
  get link() { return this.base && this.base.direct && /^https?:/.test(location.protocol) ? location.origin + location.pathname + '?room=' + this.code : ''; }
  async share() { const u = this.link; try { if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ title: 'くまの東京さんぽ', text: `いっしょに さんぽしよう。部屋 ${this.code}`, url: u }); return; } await navigator.clipboard.writeText(u); this.msg = 'リンクをコピーしました。相手に送ってください。'; } catch (e) { if (e && e.name === 'AbortError') return; this.msg = 'このリンクを相手に送ってください: ' + u; } this.draw(); }
  /** リンクから開いたとき */
  invite() { const c = new URLSearchParams(location.search).get('room'); if (!/^\d{6}$/.test(c || '') || globalThis.claude?.use) return; history.replaceState(null, '', location.pathname); this.panel(c); }
  make() { let c; const b = 10 ** (this.dig - 1); do c = String(b + crypto.getRandomValues(new Uint32Array(1))[0] % (9 * b)); while (this.open().includes(c)); return this.enter(c, true); }
  /** 部屋の決めごとを送る */
  push() { if (this.room) this.room.presence({ v: 1, t: this.t0, reg: this.reg, nm: { n: this.names.n, w: this.names.w, a: this.names.v[0], b: this.names.v[1] }, rd: this.rd, go: this.go ? 1 : 0 }).catch(() => { }); }
  /** 相手から届いた */
  sync() {
    if (!this.room) return; const L = this.room.peers(), S = seats(L); if (L.length > 2 && S.length === 2 && !S.some(p => p.peer === this.me) && L.some(p => p.sameTab && p.presence.v === 1)) { this.end('その部屋は、もう 2 人います。'); return; }
    const o = S.find(p => p.peer !== this.me) || null, was = this.peer; let ch = !!o !== !!was; if (o) { this.lost = 0; this.peer = o; } else if (was && !this.lost) { this.lost = 1e-6; if (!this.go) this.peer = null; ch = true; }
    if (o) {
      const P = o.presence, r = readReg(P.reg), n = readNames(P.nm); if (r && newer(r, this.reg)) { this.reg = r; ch = true; this.push(); } if (n && newer(n, this.names)) { n.v = n.v.map((s, i) => s || ['くまきち', 'こぐま'][i]); this.names = n; ch = true; this.push(); }
      const rd = int(P.rd, -1, 1e6, -1), go = P.go === 1; if (rd !== this.ord || go !== this.ogo) { this.ord = rd; this.ogo = go; ch = true; }
      if (!this.go && this.rd === this.reg.n && (rd === this.reg.n || go)) this.start();
      if (this.go) { const s = readState(P.s); if (s) { if (!this.S || s.c !== this.S.c) s.at = performance.now(); else s.at = this.S.at; this.S = s; } this.events(P); }
    }
    if (ch) this.draw();
  }
  /** くまをえらぶ。相手は、のこりのほうになる */
  pick(b) { this.reg = { n: this.reg.n + 1, w: this.me, b }; if (!this.go) this.rd = -1; this.push(); Sound.ui('select'); this.draw(); }
  rename(i, s) { s = clean(s); if (!s || s === this.names.v[i]) return; const v = [...this.names.v]; v[i] = s; this.names = { n: this.names.n + 1, w: this.me, v }; this.push(); }
  ready() { this.rd = this.rd === this.reg.n ? -1 : this.reg.n; this.push(); Sound.ui('select'); this.sync(); this.draw(); }
  start() {
    this.go = true; this.state = 'play'; this.first = true; this.S = null; this.push(); if (this.base) this.base.presence({ kt: null, code: null }); this.apply(); const h = this.h; if (h.ui.open) h.ui.close(); if (!h.playing()) h.begin();
    this.seen = {}; h.ui.toast('ふたりで さんぽ', `あなたは「${G.names[G.active]}」。`, 'get', 5000);
  }
  /** おわり。名前・くま・天気の設定を、もとにもどす */
  end(why) {
    const R = this.room; this.room = null; for (const f of this.off) f(); this.off = []; if (R) R.leave().catch(() => { }); if (this.base) this.base.presence({ kt: null, code: null }).catch(() => { });
    const play = this.go; if (this.h.player.mode === 'pass') this.h.walkOut(); this.go = false; this.peer = null; this.S = null; this.state = 'off'; this.msg = why || ''; this.dropCar();
    if (KEEP.names) { G.names = KEEP.names; KEEP.names = null; } if (KEEP.active !== null) { G.active = KEEP.active; KEEP.active = null; this.h.player.power = G.active === 0 ? 1.7 : 1; } if (this.keep) { G.wLock = this.keep.wLock; this.keep = null; }
    if (play) { const m = this.h.mate, p = this.h.player.pos; if (Math.hypot(m.x - p.x, m.z - p.z) > 20) { m.x = p.x + 0.5; m.z = p.z + 0.2; m.y = p.y; } this.h.ui.toast('ひとりの さんぽに もどりました', why || '', '', 5000); } if (this.box) this.box.classList.add('hide'); this.draw();
  }
  /** 通信の間だけの名前とくま。もとの値は KEEP に残し、記録にはそちらを書く */
  apply() {
    const v = this.names.v; if (G.names !== this.gn || G.names[0] !== v[0] || G.names[1] !== v[1]) { if (G.names !== this.gn || !KEEP.names) KEEP.names = [...G.names]; this.gn = G.names = [...v]; }
    const b = this.myBear; if (KEEP.active === null) KEEP.active = G.active; if (G.active !== b) { G.active = b; this.h.player.power = b === 0 ? 1.7 : 1; }
  }

  // ───── 毎コマ ─────
  tick(dt) {
    if (!this.room) return; if (this.lost) { this.lost += dt; if (this.lost > GONE && this.go) { this.lost = 0; this.end('相手との通信が切れました。'); return; } if (this.lost > GONE) this.lost = 0; }
    if (!this.go) return; this.apply(); this.sendT -= dt; if (this.sendT <= 0) { this.sendT = EVERY; this.send(); }
    const s = this.S, h = this.h; if (!s) return; if (this.first && h.alive()) { this.first = false; if (!this.host && !h.story.stage) this.join(); }
    if (this.live) this.follow(dt); else this.dropCar(); this.chip(dt);
    if (!this.host && !h.story.stage) { const T = this.peer.presence.tm; if (Array.isArray(T)) { const t = num(T[0], 0, 24, G.time), w = WTH[int(T[1], 0, 3)]; let d = t - G.time; if (d > 12) d -= 24; if (d < -12) d += 24; if (Math.abs(d) > 0.04) G.time = (G.time + d + 24) % 24; if (w !== G.weather) G.weather = w; G.wLock = true; } }
  }
  /** 自分の状態を送る */
  send() {
    const h = this.h, p = h.player, o = p.pos, st = h.status(), k = this.cnt, s = { m: st.m, c: Date.now(), x: r2(o.x), y: r2(o.y), z: r2(o.z), a: r3(turn(p.yaw)), u: r2(p.vel.x), w: r2(p.vel.z), p: r2(p.speed), j: r2(p.vel.y), f: (p.ground ? 0 : 1) | (p.sit ? 2 : 0) | (p.moving ? 4 : 0) | (st.paused ? 8 : 0) | (st.talk ? 16 : 0) };
    if (st.m === 1 || st.m === 2) { const v = p.vehicle; Object.assign(s, { t: v.type, x: r2(v.x), y: r2(v.y), z: r2(v.z), a: r3(turn(v.yaw)), v: r2(v.v || 0), r: r2(v.steer || 0), o: r2(v.roll || 0), i: r2(v.pitch || 0), h: v.col3 ? v.col3.getHex() : 0, q: r3(v.seed || 0) }); }
    this.room.presence({ s, e: [k.w, k.p, k.h, k.k], cx: this.cx, cs: typeof G.cur === 'string' ? G.cur : '', tm: [r3((G.back || G).time), Math.max(0, WTH.indexOf((G.back || G).weather))] }).catch(() => { });
  }
  /** 合図・ことば・みつけた案内板 */
  events(P) {
    const e = Array.isArray(P.e) ? P.e.map(q => int(q, 0, 1e9)) : [0, 0, 0, 0], z = this.seen, h = this.h, B = h.bears[1 - G.active], near = this.live && !this.hide; if (z.e) { if (e[0] !== z.e[0] && near) B.wave(); if (e[1] !== z.e[1] && near) B.punch(); if (e[2] !== z.e[2]) this.say(PHRASES[int(e[3], 0, PHRASES.length - 1)]); } z.e = e;
    if (Array.isArray(P.cx)) for (const id of P.cx.slice(-6)) if (own(LORE, id) && own(LM, id) && !G.codex[id]) { G.codex[id] = 1; h.ui.toast(`${this.palName()}が、案内板を見つけた`, `「${LM[id].name}」が、歴史手帳にのこりました。`, 'get', 5000); Sound.ui('discover'); }
    const cs = own(this.h.cases, P.cs) ? P.cs : ''; if (cs !== z.cs) { if (cs && z.cs !== undefined) h.ui.toast(`${this.palName()}が、「${h.cases[cs].t}」をしらべはじめた`, 'メニューの「ふたりで遊ぶ」から、同じ話をはじめられます。', '', 6000); z.cs = cs; }
  }
  say(t) { const h = this.h, m = h.mate; Sound.bearVoice('happy'); if (this.live && !this.hide && !this.far) h.ui.bubble({ x: m.x, y: m.y, z: m.z }, t, 0.75, 3200); h.ui.toast(this.palName(), t, '', 3200); }
  speak(i) { if (!this.on) return; this.cnt.h++; this.cnt.k = i; const p = this.h.player.pos; Sound.bearVoice('happy'); this.h.ui.bubble({ x: p.x, y: p.y, z: p.z }, PHRASES[i], 0.75, 2600); }
  found(id) { if (this.go) { this.cx = this.cx.filter(q => q !== id).concat(id).slice(-6); } }
  /** 相手のところへ */
  join() { const s = this.S, h = this.h; if (!s) return; if (h.story.stage) { h.ui.toast('', '外に出てから、えらぼう。', '', 2200); return; } if (h.ui.open) h.ui.close(); if (Math.hypot(s.x - h.player.pos.x, s.z - h.player.pos.z) < 5) return; h.warp(s.x + 0.9, s.z + 0.5, this.palName() + 'のところ'); }

  // ───── 相手のくまと乗りもの ─────
  follow(dt) {
    const s = this.S, m = this.h.mate, age = Math.min(0.25, (performance.now() - s.at) / 1000), k = 1 - Math.exp(-dt * 12);
    if (s.m === 1 || s.m === 2) { this.drive(s, age, dt); return; } if (this.car) this.parkCar();
    if (s.m === 4) { m.x = this.h.player.pos.x; m.y = this.h.player.pos.y; m.z = this.h.player.pos.z; m.vx = m.vz = m.speed = 0; return; }
    const tx = s.x + s.u * age, tz = s.z + s.w * age, ty = s.y, d = Math.hypot(tx - m.x, tz - m.z), q = d > 6 ? 1 : k; m.x += (tx - m.x) * q; m.z += (tz - m.z) * q; m.y += (ty - m.y) * (d > 6 || Math.abs(ty - m.y) > 3 ? 1 : 1 - Math.exp(-dt * 16)); m.yaw += turn(s.a - m.yaw) * k; m.vx = s.u; m.vz = s.w; m.speed = s.f & 4 ? s.p : 0; m.stuck = 0;
  }
  drive(s, age, dt) {
    const h = this.h, boat = s.m === 2; let v = this.car; if (v && (v.type !== s.t || v.left)) { this.dropCar(); v = null; }
    if (!v) { if (boat) { v = h.boats.get(s.t); if (h.boats.on === v) return; v.out = true; } else { v = h.traffic.alloc(s.t, s.x, s.z, s.a, s.q); v.seed = s.q; v.col3.setHex(s.h); v.net = true; h.traffic.net = v; const P = h.traffic.parked.find(o => o.type === s.t && Math.hypot(o.x - s.x, o.z - s.z) < 2.5); if (P) h.traffic.dropParked(P); } v.x = s.x; v.y = s.y; v.z = s.z; v.yaw = s.a; v.boat = boat; this.car = v; }
    const k = 1 - Math.exp(-dt * 10), sy = Math.sin(s.a), cy = Math.cos(s.a), tx = s.x + sy * s.v * age, tz = s.z + cy * s.v * age, d = Math.hypot(tx - v.x, tz - v.z), q = d > 14 ? 1 : k; v.x += (tx - v.x) * q; v.z += (tz - v.z) * q; v.y += (s.y - v.y) * q; v.yaw += turn(s.a - v.yaw) * k; v.v = s.v; v.steer += (s.r - v.steer || 0) * k; v.roll = s.o; v.pitch = s.i; v.spin = (v.spin || 0) + s.v * dt / 0.32; v.brake = 0;
    const slow = Math.abs(s.v) < 0.4; if (!boat) { if (slow && !v.col && d < 0.3) h.traffic.collider(v); else if (!slow && v.col) { removeCollider(v.col); v.col = null; } if (!slow && h.player.mode === 'walk') this.bump(v); }
    const m = h.mate; m.x = v.x; m.y = v.y; m.z = v.z; m.yaw = v.yaw; m.vx = m.vz = m.speed = 0;
  }
  /** 走ってくる相手の車に、体がめりこまない */
  bump(v) {
    const p = this.h.player.pos, s = Math.sin(v.yaw), c = Math.cos(v.yaw), dx = p.x - v.x, dz = p.z - v.z, f = dx * s + dz * c, l = dx * c - dz * s, W = v.T.W / 2 + 0.2, L = v.T.L / 2 + 0.2; if (Math.abs(f) > L || Math.abs(l) > W || Math.abs(p.y - v.y) > 2) return; const g = l < 0 ? -1 : 1, e = W - Math.abs(l); p.x += c * g * e; p.z -= s * g * e; if (this.h.player.bumpT <= 0) { this.h.player.bumpT = 1.2; this.h.player.vel.x += c * g * 2; this.h.player.vel.z -= s * g * 2; Sound.impact('plush', 0.7, p.x, p.y + 0.4, p.z, 1); Sound.bearVoice('grunt'); }
  }
  parkCar() { const v = this.car; if (v.left) return; v.left = true; v.v = 0; if (v.boat) return; v.steer = 0; if (!v.col) this.h.traffic.collider(v); }
  dropCar() { const v = this.car; if (!v) return; this.car = null; if (v.boat) { if (this.h.boats.on !== v) v.out = false; v.g.visible = false; return; } this.h.traffic.net = null; this.h.traffic.release(v); }
  /** 相手の体の形。b は bear.update へわたす値 */
  pose(M, b, foot, dt) {
    const s = this.S, m = this.h.mate, v = this.car; b.man = null; b.kit = null; b.row = b.pedal = undefined; b.lat = b.acc = b.steer = 0; b.brace = false; b.sense = 0; b.lookPitch = 0;
    if ((s.m === 1 || s.m === 2) && v && !v.left) { if (v.boat) this.h.boats.seat(v, 0, M.group.position); else { const q = this.h.seatOf(v, 0); M.group.position.set(q.x, q.y, q.z); } M.vy = undefined; M.group.rotation.y = v.yaw; const car = !v.boat && v.T.kind === 'car'; M.group.rotation.order = 'YXZ'; M.group.rotation.x = car ? v.pitch : 0; M.group.rotation.z = car ? v.roll : 0; Object.assign(b, { speed: 0, moving: false, air: false, sit: 1, drive: true, vx: Math.sin(v.yaw) * v.v, vz: Math.cos(v.yaw) * v.v, lookYaw: s.r * 0.5, steer: Math.max(-1, Math.min(1, s.r * 1.7)) }); if (v.type === 'bicycle') b.pedal = v.spin * 0.45; return; }
    M.group.rotation.x = M.group.rotation.z = 0; const air = !!(s.f & 1), sit = !!(s.f & 2); foot(M, b, m.x, m.y, m.z, m.yaw, !air && !sit, dt); const p = this.h.player.pos, d = Math.hypot(p.x - m.x, p.z - m.z), look = turn(Math.atan2(p.x - m.x, p.z - m.z) - m.yaw);
    Object.assign(b, { speed: m.speed, moving: m.speed > 0.2, air, vy: s.j, sit: sit ? 1 : 0, drive: false, vx: m.vx, vz: m.vz, lookYaw: m.speed > 0.3 || d > 6 ? 0 : Math.max(-1, Math.min(1, look)) * 0.6 });
  }
  /** 相手の車に、いっしょに乗れるか */
  canRide(p) { const v = this.car; return this.live && this.S.m === 1 && v && !v.left && !v.boat && Math.abs(this.S.v) < 1.2 && Math.hypot(v.x - p.x, v.z - p.z) < v.T.L / 2 + 1.4 ? v : null; }

  // ───── 画面 ─────
  chip(dt) {
    this.chipT = (this.chipT || 0) - dt; if (!this.box || this.chipT > 0) return; this.chipT = 0.3; const s = this.S, p = this.h.player.pos, d = Math.hypot(s.x - p.x, s.z - p.z), a = turn(Math.atan2(s.x - p.x, s.z - p.z) - this.h.player.camYaw), still = performance.now() - s.at > 4000;
    const w = this.lost || still ? '通信をまっています' : s.f & 8 ? 'メニューをひらいています' : s.m === 5 ? '建物の中・昔の町にいます' : s.m === 3 ? '電車にのっています' : s.m === 4 ? 'いっしょに のっています' : d < 8 ? 'すぐそば' : (d < 1000 ? Math.round(d) + 'm' : (d / 1000).toFixed(1) + 'km') + ' ' + '↑↖←↙↓↘→↗'[(Math.round(a / 0.7854) + 8) % 8];
    if (this.box.dataset.w !== w + this.palName()) { this.box.dataset.w = w + this.palName(); this.box.replaceChildren(el('b', '', this.palName()), el('span', '', w)); } this.box.classList.remove('hide');
  }
  panel(code) { const ui = this.h.ui; ui.after = null; ui.open = 'net'; const b = ui.show('ふたりで遊ぶ', '2台の画面で、同じ町を歩けます'); this.body = el('div', 'pad'); b.appendChild(this.body); this.draw(); if (!this.base && !this.busy) { this.busy = true; this.connect().then(ok => { this.busy = false; this.msg = ok ? '' : 'この画面では、通信が使えません。claude.ai で開いたページで、サインインして試してください。'; this.draw(); if (ok && code) this.enter(code, false); }); } else if (code && this.state === 'off') this.enter(code, false); }
  draw() {
    const P = this.body; if (this.h.ui.open !== 'net' || !P || !P.isConnected) return; const f = document.activeElement, fk = f && P.contains(f) ? f.dataset.k : ''; if (f && f.tagName === 'INPUT' && P.contains(f) && this.state !== 'off' && this.dk === this.key()) return; this.dk = this.key(); P.replaceChildren(); const add = (...e) => P.append(...e), row = (...e) => { const r = el('div', 'row'); r.append(...e); P.append(r); return r; }, K = (e, k) => { e.dataset.k = k; return e; };
    if (this.msg) { const e = el('p', 'netmsg', this.msg); e.setAttribute('role', 'status'); add(e); }
    if (this.state === 'off') {
      if (!this.base) { add(el('p', 'note', 'くまは二ひき。もう1台のパソコン・スマホ・タブレットで同じページをひらくと、片方のくまを、相手が動かせます。')); return; }
      const m = el('div', 'menu'); m.append(K(btn('部屋をつくる', `${this.dig}けたの番号が出ます。相手に伝えてください`, () => this.make()), 'mk')); for (const c of this.open()) m.append(K(btn(`部屋 ${c} に入る`, 'いま、相手を待っています', () => this.enter(c, false)), 'r' + c)); add(m);
      const i = K(el('input'), 'code'); i.type = 'text'; i.inputMode = 'numeric'; i.maxLength = this.dig; i.placeholder = '123456'.slice(0, this.dig); i.style.width = '110px'; i.id = 'ncode'; const l = el('label', '', '番号で入る'); l.htmlFor = 'ncode'; const go = () => { const c = i.value.replace(/[０-９]/g, q => String.fromCharCode(q.charCodeAt(0) - 0xfee0)).replace(/\D/g, ''); if (/^\d+$/.test(c) && c.length === this.dig) this.enter(c, false); else { this.msg = `${this.dig}けたの番号を入れてください。`; this.draw(); } }; i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') go(); }; row(l, i, K(btn('入る', '', go, 'mini'), 'go'));
      add(el('p', 'note', this.base.direct ? 'パソコン・スマホ・タブレットのどれでも、2台で遊べます。アカウントはいりません。つなぐ間は、画面を開いたままにしてください。2台を直接つなぐため、相手と、つなぐための仲介（PeerJS）に、ネットの住所（IPアドレス）が伝わります。知っている人とだけ遊んでください。相手に見えるのは、くまの名前・場所・動き・調べている話だけです。' : '同じ人の2台なら、そのまま使えます。ほかの人と遊ぶときは、このページを、その人に共有してから番号を伝えてください。相手にも Claude のアカウントが必要です。相手に見えるのは、くまの名前・場所・動き・調べている話だけです。'));
    } else {
      const here = !!this.peer && !this.lost; row(el('b', 'code', '部屋 ' + this.code), el('span', '', here ? '相手が入っています' : '相手を待っています…')); if (this.link && !here && this.host) { const r = el('div', 'menu'); r.append(K(btn('リンクを送る', '相手がひらくと、この部屋に入ります', () => this.share()), 'sh')); add(r); }
      const g = el('div', 'nbears'), mine = this.myBear; for (const b of [0, 1]) { const c = el('div', 'nbear' + (mine === b ? ' me' : '')), who = mine === b ? 'あなた' : here ? '相手' : 'あいています'; c.append(el('b', '', b ? '小さい子' : '大きい子'), el('span', '', b ? 'くまセンスがつかえる' : 'ちからもち。重い物も動かせる'), el('em', '', who)); const i = K(el('input'), 'n' + b); i.type = 'text'; i.maxLength = 8; i.value = this.names.v[b]; i.setAttribute('aria-label', (b ? '小さい子' : '大きい子') + 'の名前（通信の間だけ）'); i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') i.blur(); }; i.onchange = () => { this.rename(b, i.value); i.value = this.names.v[b]; }; c.append(i, K(btn(mine === b ? 'このくまを動かす' : 'こっちにする', '', () => { if (this.myBear !== b) this.pick(b); }, mine === b ? 'on' : ''), 'p' + b)); g.append(c); } add(g);
      add(el('p', 'note', '名前は、通信の間だけ変わります。おわると、もとの名前にもどります。くまを変えると、相手はもう片方になります。'));
      const m = el('div', 'menu'); if (!this.go) { const rd = this.rd === this.reg.n; m.append(K(btn(rd ? 'じゅんびOK（とりけす）' : 'これで じゅんびOK', !here ? '相手が入ると、はじめられます' : rd ? '相手の「じゅんびOK」を待っています' : this.ogo || this.ord === this.reg.n ? '相手は、もうOKです' : '二人がおすと、出発します', () => { if (here) this.ready(); }), 'rd')); }
      else { m.append(K(btn('相手のところへ行く', '', () => this.join()), 'jn')); const cs = this.seen.cs; if (cs && cs !== G.cur) m.append(K(btn(`「${this.h.cases[cs].t}」を いっしょにしらべる`, '相手がしらべている話を、自分もはじめる', () => { if (this.h.player.mode === 'walk') this.h.story.begin(cs); else this.h.ui.close(); }), 'cs')); for (const [i, t] of PHRASES.entries()) m.append(K(btn(`「${t}」`, '', () => { this.h.ui.close(); this.speak(i); }), 'h' + i)); }
      m.append(K(btn('通信をおわる', '', () => { this.end(''); }), 'end')); add(m); if (this.go) add(el('p', 'note', '時間と天気は、部屋をつくった人の画面にあわせます。こわした物・通行人・ほかの車は、それぞれの画面で別々です。店・地下鉄・昔の町の中では、相手のくまの代わりに、いつものつれが付いてきます。'));
    }
    const t = fk && P.querySelector(`[data-k="${CSS.escape(fk)}"]`) || (this.h.pad() && P.querySelector('button')); if (t) t.focus();
  }
  key() { return [this.state, this.go, this.msg, !!this.peer, !!this.lost, this.reg && this.reg.n + this.reg.w, this.names && this.names.n + this.names.w, this.rd, this.ord, this.ogo, this.seen.cs].join(); }
}

