// 物語を動かす仕組み: 会話の画面、事件帳、住人と通行人の人生、昔の町への出入り
import { CASES, CAST } from './cases.js';
import { RESIDENTS, lifeOf, residentPlace } from './people.js';
import { LM } from './geo.js';
import { LORE, FOODS, DISTRICT_SUB } from './lore.js';
import { G, KT, save } from './state.js';
import { Sound } from './audio.js';
import { groundY, districtAt, rayBlock } from './field.js';
import { freeSpot } from './player.js';
import { buildPast, STAGE_Y } from './past.js';
import { JOURNEYS, LCAST } from './learn.js';
import { buildSet } from './sets.js';
import { buildUnder, isUnder } from './under.js';
import { COURSES as C1 } from './mystery.js';
import { COURSES2 } from './tales2.js';
import { COURSES3 } from './tales3.js';
import { AFTER } from './after.js';
const COURSES = { ...C1, ...COURSES2, ...COURSES3 };
import { Hands } from './hands.js';

export const ALL = [...CASES, ...JOURNEYS], MAN = { ...CAST, ...LCAST };

const $ = id => document.getElementById(id);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const esc = s => KT.f(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const HEART = ['はじめまして', '顔なじみ', 'なかよし', '親友'];
const sum = s => [...s].reduce((a, c) => a * 33 + c.charCodeAt(0) | 0, 5381) >>> 0;

export class Story {
  constructor(h) { // h: world,npcs,ui,player,bears,mate,boards,enter,leave,onQuest,camera
    this.h = h; this.talking = null; this.stage = null; this.casts = new Map(); this.things = []; this.t = 0; this.spots = new Map(); this.busy = false; this.cam = null; this.gone = new Set(); this.solo = false; this.still = 0;
    this.idsLore = Object.keys(LORE).filter(id => LM[id]); this.idsFood = Object.keys(FOODS);
    this.box = $('talk'); this.box.onclick = e => { if (e.target.tagName !== 'BUTTON') this.next(); };
  }
  get cur() { return ALL.find(c => c.id === G.cur) || null; }
  st(id = G.cur) { return G.cases[id] || (G.cases[id] = { s: 0, d: {}, c: {}, end: 0 }); }
  /** 相棒が連れていかれる話では、操作しているくまが「さがす側」になる */
  get swap() { const c = this.cur; return !!(c && c.swap && G.active === 1); }
  names(s) { const w = this.swap ? 1 : 0; return KT.f(s).replaceAll('{1}', G.names[w]).replaceAll('{2}', G.names[1 - w]); }
  // ───── 会話 ─────
  /** L: 台詞の列。ctx.on = 相手の位置 */
  play(L, ctx = {}, done) { this.h.npcs.talker = ctx.on && ctx.on.K ? ctx.on : null; this.talking = { q: L.slice(), ctx, done, line: null, opts: null, sel: 0, shown: 0, full: '' }; this.box.classList.remove('hide'); $('hud').classList.add('talking'); { const d = this.h.input && this.h.input.device; $('tcam').textContent = d === 'touch' ? '指でなぞると、見まわせる' : d === 'pad' ? '右スティック: 見まわす　おしこむ: もどす' : 'マウス・← →: 見まわす　C: もどす'; } this.h.player.vel.set(0, 0, 0); this.step(); }
  who(k) {
    if (k === '1' || k === '2') return [G.names[k - 1], ''];
    if (k === 'n') return ['', '']; const r = RESIDENTS[k]; if (r) return [r[0], `${r[1]}歳・${r[2]}`]; const c = MAN[k]; if (c) return c; return this.talking.ctx.name || ['', ''];
  }
  step() {
    const T = this.talking; if (!T) return; if (T.hold && --T.hold === 0) this.h.moves.release(); T.opts = null; $('topts').innerHTML = '';
    const L = T.q.shift();
    if (L === undefined) { const d = T.done; this.h.npcs.speaker = null; this.talking = null; this.cam = null; this.box.classList.add('hide'); $('hud').classList.remove('talking'); if (d) d(); return; }
    if (typeof L === 'function') { const r = L(); if (Array.isArray(r)) T.q.unshift(...r); return this.step(); }
    if (typeof L === 'string') {
      const i = L.indexOf('|'), k0 = L.slice(0, i), k = this.swap && (k0 === '1' || k0 === '2') ? String(3 - k0) : k0, text = this.names(L.slice(i + 1)), w = this.who(k);
      this.line(k, w, text); return;
    }
    if (L.c) { const s = this.st(); const [id, name, desc] = L.c; if (!s.c[id]) { s.c[id] = [name, desc]; Sound.ui('discover'); this.line('c', ['手がかり', name], desc); save(); } else this.step(); return; }
    if (L.q) { this.ask(this.names(L.q), L.a.map(a => ({ t: this.names(a[0]), go: () => { const right = L.a.some(x => x[2]); if (right && !a[2]) { Sound.ui('error'); T.q.unshift(...a[1], L); } else { if (right) Sound.ui('quest'); T.q.unshift(...a[1]); } } }))); return; }
    if (L.ev) {
      const s = this.st(); this.ask(L.ev, Object.keys(s.c).map(id => ({ t: s.c[id][0], sub: s.c[id][1], go: () => { if ([].concat(L.ok).includes(id)) { Sound.ui('quest'); T.q.unshift('n|そうだ。「' + s.c[id][0] + '」。すべてが、ひとつにつながった。'); } else { Sound.ui('error'); T.q.unshift('2|うーん、それだとつながらないかも。' + L.hint, L); } } })), '証拠をえらぶ'); return;
    }
    if (L.fx) { const [f, a] = L.fx.split(':'); if (f === 'gone') { this.gone.add(a); const n = this.casts.get(a); if (n) n.hide = true; Sound.suzu && n && Sound.suzu(n.x, n.y + 1, n.z); } else if (!(this.stage && this.stage.fx && this.stage.fx(f)) && f === 'bell') { const p = this.h.player.pos; Sound.bell(p.x, p.y + 6, p.z - 6); } if (f === 'join') this.solo = false; if (f === 'mute') { Sound.setMaster(0); clearTimeout(this.muT); this.muT = setTimeout(() => Sound.setMaster(G.vol), 2600); } if ((f === 'bow' || f === 'pray') && this.h.manners) this.h.manners.act(f); if (f === 'clap') { const p = this.h.player.pos; for (let i = 0; i < 9; i++) setTimeout(() => Sound.clap(p.x + 1.5, p.y + 1, p.z - 1), i * 130); } if (f === 'knock') for (let i = 0; i < 3; i++) setTimeout(() => { const p = this.h.player.pos; Sound.impact('wood', 0.8, p.x + 2, p.y + 1, p.z - 2, 2); }, i * 420); if (f === 'piano') [76, 75, 76, 72, 69, 64].forEach((m, i) => Sound.play1('piano', m - 12, 0.3, i * 0.42)); return this.step(); }
    if (L.act) { this.box.classList.add('hide'); T.line = null; T.opts = []; this.hands = this.hands || new Hands(this.h.ui); this.hands.open(L.act, L.arg, () => { if (this.talking !== T) return; T.opts = null; this.box.classList.remove('hide'); this.step(); }); return; }
    if (L.hold) { const o = T.ctx.on; if (!o || !o.b || !this.h.moves) return this.step(); this.h.moves.hold(o); this.box.classList.add('hide'); T.line = 'n'; T.full = ''; T.shown = 0; T.quiet = true; this.h.ui.caption('ふかふかの手で、そっと、つつみこむ'); setTimeout(() => { if (this.talking !== T) return; T.quiet = false; T.hold = 2; this.h.ui.caption(''); this.box.classList.remove('hide'); this.step(); }, 3000); return; }
    if (L.menu) { this.ask(L.menu, L.opts, L.sub); return; }
    this.step();
  }
  line(k, w, text) {
    const T = this.talking; T.line = k; T.full = text; T.shown = 0; $('tname').textContent = w[0]; $('trole').textContent = w[1] || ''; this.box.className = k === 'n' ? 'narr' : k === 'c' ? 'clue' : k === '1' || k === '2' ? 'bear' : ''; $('ttext').textContent = ''; $('tnext').classList.remove('hide');
    const o = this.pos(k); if (k === '1' || k === '2') Sound.bearVoice(/！/.test(text) ? 'effort' : 'happy'); else if (o) Sound.voice((sum(k + (T.ctx.name ? T.ctx.name[0] : '')) % 997) / 997, o.x, o.y + 1.5, o.z, /！？|！！|！/.test(text) ? 'surprised' : 'talk');
    this.h.npcs.speaker = o && o.K ? o : null; this.frame(k, o);
  }
  ask(text, opts, sub) { const T = this.talking; T.line = null; T.full = text; T.shown = text.length; T.opts = opts; T.sel = 0; this.box.className = 'ask'; $('tname').textContent = sub || 'どうする？'; $('trole').textContent = ''; $('ttext').textContent = text; $('tnext').classList.add('hide');
    const b = $('topts'); b.innerHTML = ''; opts.forEach((o, i) => { const e = el('button', i ? '' : 'on', `<kbd>${i + 1}</kbd><span>${esc(o.t)}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</span>`); e.type = 'button'; e.onclick = () => this.pick(i); b.appendChild(e); }); }
  pick(i) { const T = this.talking; if (!T || !T.opts || !T.opts[i]) return; const o = T.opts[i]; T.opts = null; Sound.ui('select'); o.go(); this.step(); }
  next() { const T = this.talking; if (!T || T.opts || T.quiet) return; if (T.shown < T.full.length) { T.shown = T.full.length; $('ttext').textContent = T.full; } else this.step(); }
  keys(input) {
    const T = this.talking; if (!T) return; if (input.hit('Skip')) { this.next(); return; }
    if (T.opts) { const n = T.opts.length; let d = 0; if (input.hit('ArrowDown') || input.hit('KeyS')) d = 1; if (input.hit('ArrowUp') || input.hit('KeyW')) d = -1; if (d) { T.sel = (T.sel + d + n) % n; [...$('topts').children].forEach((c, i) => { c.classList.toggle('on', i === T.sel); if (i === T.sel) c.scrollIntoView({ block: 'nearest' }); }); }
      for (let i = 0; i < Math.min(9, n); i++) if (input.hit('Digit' + (i + 1))) return this.pick(i);
      if (input.hit('KeyE') || input.hit('Enter') || input.hit('Space') || input.click) this.pick(T.sel);
    } else if (input.hit('KeyE') || input.hit('Enter') || input.hit('Space') || input.click) this.next();
  }
  /** 話し手の位置 */
  pos(k) { const p = this.h.player.pos, m = this.h.net && this.h.net.far ? p : this.h.mate; if (k === '1' || k === '2') return G.active === k - 1 ? p : this.solo && this.stage ? { x: this.stage.ox + 3.3, y: STAGE_Y + 0.3, z: this.stage.oz + 3 } : m; if (k === 'n' || k === 'c' || !k) return null; const n = this.casts.get(k); return n || this.talking.ctx.on || null; }
  /** 話し手に寄るカメラ */
  frame(k, o) {
    if (!o) return; const p = this.h.player.pos, bear = k === '1' || k === '2', other = bear ? this.talking.ctx.on || this.last : p; if (!bear) this.last = o;
    let dx = (other ? other.x : p.x + Math.sin(this.h.player.yaw)) - o.x, dz = (other ? other.z : p.z + Math.cos(this.h.player.yaw)) - o.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    const a = (sum(k) % 2 ? 1 : -1) * 0.55, c = Math.cos(a), s = Math.sin(a), rx = dx * c - dz * s, rz = dx * s + dz * c, hy = o.y + (bear ? 0.4 : 1.57 * (o.H || 1)), R = bear ? 0.86 : 1.35, y = hy + (bear ? 0.05 : -0.12); const t = Math.max(0.55, rayBlock(o.x, hy, o.z, o.x + rx * R, y, o.z + rz * R));
    const q = bear ? 0.05 : 0.12; this.cam = { bear, o: bear ? null : o, hy0: 1.57 * (o.H || 1), x: o.x + rx * R * t, y, z: o.z + rz * R * t, tx: o.x + rz * q, ty: hy - (bear ? 0.13 : 0.2), tz: o.z - rx * q };
  }
  // ───── 場所と人 ─────
  base(id) { const b = this.h.boards.find(b => b.id === id), l = LM[id]; return b ? { x: b.x, z: b.z } : { x: l.x, z: l.z }; }
  spot(id, dx, dz) { const key = id + dx + ',' + dz; let s = this.spots.get(key); if (!s) { const b = this.base(id); s = freeSpot(b.x + dx, b.z + dz, 0.55); this.spots.set(key, s); } return s; }
  put(key, kind, x, y, z, seed, title) { let n = this.casts.get(key); if (n && !n.dead) return n; n = this.h.npcs.cast(kind, x, y, z, seed, key); if (!n) return null; n.person = key; n.title = title; this.casts.set(key, n); return n; }
  drop(key) { const n = this.casts.get(key); if (n) { if (!n.dead) this.h.npcs.kill(n); this.casts.delete(key); } }
  near(s, r = 110) { const p = this.h.player.pos; return Math.hypot(s.x - p.x, s.z - p.z) < r; }
  /** 今の場面で、調べる相手と物をならべる */
  refresh() {
    const c = this.cur, live = new Set(); this.things = []; if (this.stage && this.stage.metro) return;
    if (c && !this.talking) {
      const s = this.st(), k = c.steps[s.s];
      if (k && !s.end) for (const pt of k.pts) {
        if (k.past && !this.stage) break; const [dx, dz, w, sc] = pt; let P;
        if (this.stage) P = { x: this.stage.ox + dx, y: STAGE_Y, z: this.stage.oz + dz }; else { P = this.spot(k.at, dx, dz); if (!this.near(P)) continue; }
        if (w[0] === '@') { const id = w.slice(1); if (this.gone.has(id)) continue; live.add(id); const n = this.put(id, MAN[id][2], P.x, P.y, P.z, sum(id) % 1e6, MAN[id][0]); if (n) { n.mark = !s.d[sc]; if (this.stage && !this.stage.under && !c.learn) n.sad = true; } } else this.things.push({ x: P.x, y: P.y, z: P.z, name: w, sc, done: !!s.d[sc] });
      }
      if (this.stage && this.stage.learn) { const g = this.stage; g.aud.forEach(([kd, x, z], i) => { const id = 'aud' + i; live.add(id); const n = this.put(id, kd, g.ox + x, STAGE_Y, g.oz + z, sum(id + g.id) % 1e6); if (n) n.home = Math.atan2(-x, -9 - z); }); g.marks.forEach((m, i) => { if (m) m.visible = !s.d[`e${s.s}p${i}`]; }); }
      if (k && !s.end && k.past && !this.stage) { const from = c.steps.slice(0, s.s).reverse().find(q => q.at), P = this.spot(from ? from.at : c.at, 0, 5); this.things.push({ x: P.x, y: P.y, z: P.z, name: k.door ? k.door[0] : '光るランプ', go: k.door && k.door[1], door: true }); }
    }
    if (!this.stage) for (const id in RESIDENTS) { const r = RESIDENTS[id], q = residentPlace(r, G.time), P = this.spot(q[1], q[2], q[3]), n = this.casts.get(id); if (this.near(P, 105) && !(n && Math.hypot(n.x - P.x, n.z - P.z) > 3 && this.near(n, 30))) { if (n && Math.hypot(n.x - P.x, n.z - P.z) > 3) this.drop(id); live.add(id); this.put(id, r[3], P.x, P.y, P.z, sum(id) % 1e6, r[0]); } else if (n && this.near(n, 30)) live.add(id); }
    for (const key of [...this.casts.keys()]) if (!live.has(key)) this.drop(key);
  }
  update(dt) {
    this.t -= dt; if (this.t <= 0 && !this.talking) { this.t = 0.5; this.refresh(); }
    if (this.stage) { { const P = this.h.player.pos, m = this.h.mate; this.stage.update(dt, this.h.player, this.stage.under ? [[P.x, STAGE_Y, P.z, 0.46], ...(this.solo ? [] : [[m.x, STAGE_Y, m.z, 0.46]]), ...[...this.casts.values()].filter(n => !n.hide).map(n => [n.x, n.y, n.z, 0.85])] : null); } if (this.stage.under) this.lead(dt); const p = this.h.player.pos, b = this.stage.bounds, m = this.h.mate; p.x = Math.min(Math.max(p.x, this.stage.ox + b[0]), this.stage.ox + b[1]); p.z = Math.min(Math.max(p.z, this.stage.oz + b[2]), this.stage.oz + b[3]); if (m.y < STAGE_Y - 1.5) { m.y = STAGE_Y; m.x = p.x + 0.9; m.z = p.z + 0.4; } }
    const T = this.talking; if (this.cam && this.cam.o && this.cam.o.b && this.cam.o.b.hy) { const C = this.cam, d = C.o.b.hy * 1 - 0.02 - C.hy0; C.hy0 += d; C.y += d; C.ty += d; } // 相手がしゃがんでも、顔から目をはなさない
    if (T && T.shown < T.full.length) { T.shown = Math.min(T.full.length, T.shown + dt * 42); $('ttext').textContent = T.full.slice(0, T.shown | 0); }
  }
  /** しらべられる物を候補に入れる */
  cands(set) { const p = this.h.player.pos; for (const t of this.things) { const d = Math.hypot(t.x - p.x, t.z - p.z); if (d < 2.4) set({ k: 'thing', t, x: t.x, y: t.y, z: t.z }, d * 0.5); } }
  target() { const c = this.cur; if (!c || this.stage) return null; const s = this.st(), k = c.steps[s.s]; if (!k || s.end) return null; if (k.past) { const t = this.things.find(t => t.door); if (t) return t; const from = c.steps.slice(0, s.s).reverse().find(q => q.at); return this.spot(from ? from.at : c.at, 0, 5); } for (const pt of k.pts) if (!s.d[pt[3]]) return this.spot(k.at, pt[0], pt[1]); return this.base(k.at); }
  quest() { const c = this.cur; if (!c) return null; const s = this.st(), k = c.steps[s.s]; if (!k || s.end) return null; const n = k.pts.filter(p => s.d[p[3]]).length; return { t: c.t, d: (k.past && !this.stage ? k.door ? `「${k.door[0]}」へ。${k.door[1]}` : '光るランプにさわって、昔の町へ' : this.names(k.d)) + `　${n} / ${k.pts.length}` }; }
  thing(t) { if (t.door) { this.enter(); return; } this.scene(t.sc, t); }
  scene(sc, on) {
    const c = this.cur, s = this.st(), again = s.d[sc]; let L = c.sc[sc]; if (again && !c.learn) L = L.filter(l => typeof l === 'string');
    this.play(L, { on }, () => { s.d[sc] = 1; this.still = 0; save(); this.h.onQuest(); const k = c.steps[s.s]; if (!again && k.pts.every(p => s.d[p[3]])) { if (k.then) this.play(c.sc[k.then], { on: null }, () => this.advance()); else this.advance(); } else this.t = 0; });
  }
  advance() {
    const c = this.cur, s = this.st(), k = c.steps[s.s]; if (c.learn) { (s.v = s.v || {})[s.s] = 1; s.d = {}; const n = c.steps.length; let i = 1; while (i < n && s.v[(s.s + i) % n]) i++; s.s = i < n ? (s.s + i) % n : n; } else s.s++; this.gone.clear(); const nx = c.steps[s.s]; save();
    if (!nx) { const fin = () => this.finish(c, s); if (k.past) this.leave(fin); else fin(); return; }
    if (nx.past) this.enter(); else if (k.past) this.leave(); else { Sound.ui('quest'); this.clock(nx); this.h.ui.toast('つぎの手がかり', nx.d, 'get', 6500); }
    this.t = 0; this.h.onQuest();
  }
  finish(c, s) {
    const nw = !s.end; s.end = 1; G.cur = null; const gift = c.learn ? 2000 : 1000 + c.lv * 500; if (nw) { G.coins += gift; } save(); Sound.ui('questdone'); this.h.onQuest(); this.t = 0;
    const ui = this.h.ui; ui.open = 'entry'; const b = ui.show(c.learn ? '旅のまとめ' : '事件解決', '{KeyE} か {Escape} でとじる'); b.appendChild(el('div', 'read', `<span class="cat">${esc(c.kind)}</span><h3>${esc(c.t)}</h3><p class="era">${esc(c.era)}</p>${c.learn ? this.notes(c, s) : ''}${AFTER[c.id] ? `<h4>その後</h4><p>${esc(this.names(AFTER[c.id].p))}</p>` : ''}<h4>${c.learn ? 'この旅について' : '史実と作り話'}</h4><p>${esc(c.fact)}</p><p class="note">事件帳（${KT.f('{KeyJ}')}）にのこりました。${c.learn ? '' : `　解決 ${CASES.filter(x => (G.cases[x.id] || {}).end).length} / ${CASES.length}`}${nw ? '　ごほうび ' + gift.toLocaleString('ja-JP') + ' 円' : ''}</p>`)); if (c.course) { const op = CASES.filter(q => q.course && !(G.cases[q.id] || {}).end && !this.locked(q)), r = b.lastChild; r.insertAdjacentHTML('beforeend', op.length ? `<h4>物語はつづく</h4><p>${esc(c.next || 'ものがたりの糸は、まだつながっています。')}</p>` : '<h4>おしまい</h4><p>『わすれもの』の物語を、さいごまで見とどけました。</p>'); if (op.length) { const m = el('div', 'menu'); for (const q of op) { const e = el('button', '', `<span>${esc(q.t)}</span><small>${esc(COURSES[q.course][0])}</small>`); e.type = 'button'; e.onclick = () => this.book('case', q.id); m.appendChild(e); } r.appendChild(m); } }
  }
  /** 学んだことのまとめ */
  notes(c, s) { return '<dl class="clues">' + c.steps.map((k, i) => s && s.v && s.v[i] ? `<dt>${esc(k.era.y.replace('　', ' '))}<br>${esc(k.era.t)}</dt><dd>${esc(k.era.sum)}<br>${esc(k.era.world)}</dd>` : '').join('') + '</dl>'; }
  /** まなびの旅: えらんだ時代へ、その場から出かける */
  trip(id, i) {
    const s = this.st(id); s.v = s.v || {}; const go = () => { if (s.s !== i || s.end) s.d = {}; s.s = i; s.end = 0; G.cur = id; save(); this.t = 0; this.h.onQuest(); if (this.h.player.mode === 'walk') this.enter(); else this.h.ui.toast('まなびの旅', '乗りものをおりてから、もう一度えらぶか、光るランプにさわってください。', '', 6000); };
    if (this.busy) return; this.h.ui.close(); if (this.stage && this.stage.metro) { this.h.ui.toast('まなびの旅', this.stage.shop ? '店を出てからえらんでください。' : '地下鉄の駅から、地上に出てからえらんでください。', '', 5000); return; } if (this.stage) this.leave(() => go()); else go();
  }
  // ───── 昔の町 ─────
  enter() {
    if (this.busy) return; const c = this.cur, s = this.st(), k = c.steps[s.s]; this.busy = true; Sound.ui('discover'); this.h.ui.fade(true);
    setTimeout(() => { if (this.stage) this.clear(); const p = this.h.player.pos; if (!G.back) G.back = { time: G.time, weather: G.weather, flow: G.flow, wLock: G.wLock, pos: { x: p.x, z: p.z, yaw: this.h.player.yaw } };
      for (const key of [...this.casts.keys()]) this.drop(key); const x = G.back.pos.x, z = G.back.pos.z; this.still = 0; this.stage = k.era ? buildSet(k.past, this.h.world, x, z, k) : isUnder(k.past) ? buildUnder(k.past, this.h.world, x, z) : buildPast(k.past, this.h.world, x, z); this.h.enter(this.stage, k); { const [ks, n, sp] = this.stage.crowd, sg = this.stage; for (let i = 0; i < n; i++) this.h.npcs.extra(ks[i % ks.length], sg.ox - 8.5 + (i * 7.3) % 17, STAGE_Y, sg.oz - 40 + (i * 13.7) % 70, i * 37 + 11, sp, sg.oz - 42, sg.oz + 34, !!sg.o.fire); } this.solo = !!k.solo; if (k.fx) this.stage.fx(k.fx); this.t = 0; this.refresh(); this.h.onQuest(); this.busy = false;
      this.h.ui.toast(this.stage.o.label, this.names(k.d), 'get', 7000); this.h.ui.fade(false); }, 420);
  }
  clear() { for (const key of [...this.casts.keys()]) this.drop(key); this.stage.group.removeFromParent(); this.stage.dispose(); this.stage = null; this.solo = false; this.things = []; }
  leave(then) { if (!this.stage || this.busy) { then && then(); return; } this.busy = true; this.h.ui.fade(true); setTimeout(() => { this.clear(); this.h.leave(); this.busy = false; this.t = 0; this.h.onQuest(); this.h.ui.fade(false); save(); if (then) then(); else if (this.quest()) { const c = this.cur; this.clock(c.steps[this.st().s]); this.h.ui.toast('現代の東京', this.quest().d, 'get', 6000); } }, 420); }
  begin(id) {
    const c = ALL.find(c => c.id === id), s = this.st(id); if (s.end) G.cases[id] = { s: 0, d: {}, c: {}, end: 0, again: 1 };
    const go = () => { G.cur = id; this.gone.clear(); this.clock(c.steps[this.st().s]); save(); this.t = 0; this.h.onQuest(); Sound.ui('quest'); this.h.ui.toast((c.learn ? 'まなびの旅: ' : '事件: ') + c.t, c.steps[this.st().s].d + '（黄色い光の柱が目じるし）', 'get', 7500); };
    this.h.ui.close(); if (this.stage) this.leave(go); else go();
  }
  /** 記録をよみこんだあと: 会話の途中で残した記録でも、つづきへ進めるようにする */
  mend() { const c = this.cur, s = c && this.st(); if (!c || s.end) return false; const k = c.steps[s.s]; if (!k) { this.finish(c, s); return false; } if (k.pts.every(p => s.d[p[3]])) delete s.d[k.pts[k.pts.length - 1][3]]; return !!k.past; }
  /** 会話をその場でやめる（よみこみのとき） */
  hush() { if (this.h.moves) this.h.moves.release(); this.talking = null; this.cam = null; this.h.npcs.speaker = null; this.box.classList.add('hide'); $('hud').classList.remove('talking'); }
  stop() { this.h.ui.close(); const f = () => { G.cur = null; save(); this.t = 0; this.h.onQuest(); }; if (this.stage) this.leave(f); else f(); }
  /** 場面の時刻と天気（夜の話は夜に始まる） */
  clock(k) { if (!k || k.past || k.hour === undefined || this.stage) return; G.time = k.hour; if (k.w) { G.weather = k.w; G.wLock = false; } }
  /** 部屋の舞台: 鈴の音とみちびきの火で道を教える。黒いもやにつかまったら、はじめから */
  lead(dt) {
    const g = this.stage, p = this.h.player.pos, c = this.cur, s = c && this.st(), k = c && c.steps[s.s], q = k && !s.end && k.pts.filter(q => !s.d[q[3]] && !(q[2][0] === '@' && this.gone.has(q[2].slice(1)))).sort((a, b) => Math.hypot(a[0] + g.ox - p.x, a[1] + g.oz - p.z) - Math.hypot(b[0] + g.ox - p.x, b[1] + g.oz - p.z))[0], goal = q ? { x: g.ox + q[0], z: g.oz + q[1] } : null;
    if (!this.talking) this.still += dt; if (g.guide) g.guide(dt, p, goal, this.still); if (goal && !this.talking && g.open) { this.ring = (this.ring || 0) - dt; if (this.ring <= 0) { this.ring = 5; Sound.suzu(goal.x, STAGE_Y + 1, goal.z); } }
    if (g.chase && g.chase.go(dt, p, !!this.talking || this.busy) && !this.busy) { this.busy = true; Sound.ui('error'); this.h.ui.fade(true); setTimeout(() => { const [x, z, a] = g.start, P = this.h.player, m = this.h.mate; P.pos.set(g.ox + x, STAGE_Y, g.oz + z); P.vel.set(0, 0, 0); P.yaw = P.camYaw = a; P.snapCam = true; m.x = g.ox + x + 0.5; m.z = g.oz + z + 0.4; g.chase.home(); this.busy = false; this.h.ui.fade(false); this.h.ui.toast('……あれ？', 'どこへ行くんだっけ。……そうだ、思い出した。黒いもやに、さわられないように進もう。', '', 6500); }, 450); }
  }
  /** 事件をはじめられるか。まだなら、先に解く話の名前 */
  locked(c) { const n = (c.need || []).filter(id => !(G.cases[id] || {}).end); return n.length && !(G.cases[c.id] || {}).end ? n.map(id => CASES.find(q => q.id === id).t) : null; }
  // ───── 事件帳と人びと ─────
  book(tab = 'case', sel) {
    const ui = this.h.ui; ui.open = 'book'; const solved = CASES.filter(c => (G.cases[c.id] || {}).end).length, met = Object.keys(G.people).length;
    const body = ui.show('事件帳', `解決 ${solved} / ${CASES.length}　・　知りあい ${met} 人`); body.style.gridTemplateRows = 'auto minmax(0, 1fr)';
    const tabs = el('div', 'tabs'); body.appendChild(tabs); for (const [k, n] of [['case', '物語をえらぶ'], ['learn', 'まなびの旅'], ['people', '人びと']]) { const b = el('button', k === tab ? 'on' : '', n); b.type = 'button'; b.onclick = () => { Sound.ui('select'); this.book(k); }; tabs.appendChild(b); }
    const cols = el('div', 'cols'), list = el('div', 'list'), read = el('div', 'read'); cols.append(list, read); body.appendChild(cols);
    const mark = id => [...list.children].forEach(c => c.classList.toggle('on', !!c.dataset.id && c.dataset.id === id));
    if (tab === 'case') {
      const show = c => { mark(c.id); const s = G.cases[c.id], on = G.cur === c.id; read.innerHTML = `<span class="cat">${esc(c.kind)}</span><h3>${esc(c.t)}</h3><p class="era">${esc(c.era)}　・　始まり: ${esc(LM[c.at].name)}　・　むずかしさ ${'●'.repeat(c.lv)}${'○'.repeat(3 - c.lv)}</p><p>${esc(c.lead)}</p>`;
        const m = el('div', 'menu'), add = (t, f, sm = '') => { const b = el('button', '', `<span>${t}</span><small>${sm}</small>`); b.type = 'button'; b.onclick = f; m.appendChild(b); };
        const lk = this.locked(c); if (lk) read.insertAdjacentHTML('beforeend', `<p class="note">先に ${lk.map(s => '「' + esc(s) + '」').join('')} を解くと、はじめられます。</p>`);
        if (lk && !on) ; else if (on) add('中断する', () => this.stop(), 'とちゅうまで記録されます'); else add(s && s.end ? 'もう一度はじめから' : s && s.s + Object.keys(s.d).length ? 'つづきから' : 'この話をはじめる', () => this.begin(c.id));
        if (!this.stage && !lk) add('始まりの場所へひとっとび', () => { if (!on) this.begin(c.id); else ui.close(); this.h.jump(this.target() || this.base(c.at)); }, '歩いていくこともできます'); read.appendChild(m);
        const cl = s ? Object.values(s.c) : []; if (cl.length) read.insertAdjacentHTML('beforeend', '<h4>手がかり</h4><dl class="clues">' + cl.map(q => `<dt>${esc(q[0])}</dt><dd>${esc(q[1])}</dd>`).join('') + '</dl>'); if (s && (s.end || s.again)) read.insertAdjacentHTML('beforeend', `${s.end && AFTER[c.id] ? `<h4>その後</h4><p>${esc(this.names(AFTER[c.id].p))}</p>` : ''}<h4>史実と作り話</h4><p>${esc(c.fact)}</p>`); };
      let hd = null; for (const c of [...CASES.filter(c => c.course), ...CASES.filter(c => !c.course)]) { const gp = c.course || 'old'; if (gp !== hd) { hd = gp; list.appendChild(el('div', 'lhead', c.course ? `<b>${esc(COURSES[gp][0])}</b><small>${esc(COURSES[gp][1])}</small>` : '<b>昔の東京の事件</b><small>江戸から昭和へ。一話ずつ楽しめます</small>')); } const s = G.cases[c.id], lk = this.locked(c), b = el('button', lk ? 'lock' : '', `<span>${esc(c.t)}</span><small>${lk ? 'まだ' : s && s.end ? '解決' : G.cur === c.id ? '調査中' : s && s.s ? '中断' : esc(c.kind)}</small>`); b.type = 'button'; b.dataset.id = c.id; b.onclick = () => show(c); list.appendChild(b); } show(CASES.find(c => c.id === (sel || G.cur)) || CASES.find(c => c.course && !(G.cases[c.id] || {}).end && !this.locked(c)) || CASES.find(c => !(G.cases[c.id] || {}).end) || CASES[0]);
    } else if (tab === 'learn') {
      const show = c => { mark(c.id); const s = G.cases[c.id], v = s && s.v || {}, on = G.cur === c.id; read.innerHTML = `<span class="cat">まなびの旅</span><h3>${esc(c.t)}</h3><p class="era">${esc(c.sub)}</p><p>${esc(c.lead)}</p><h4>時代をえらぶ</h4>`; const m = el('div', 'menu'); read.appendChild(m);
        c.steps.forEach((k, i) => { const b = el('button', '', `<span>${v[i] ? '✓ ' : ''}${esc(k.era.t)}<br><small>${esc(k.era.y)}</small></span><small>${on && this.stage && s.s === i ? 'いまここ' : v[i] ? '学んだ' : '出かける'}</small>`); b.type = 'button'; b.onclick = () => on && this.stage && s.s === i ? ui.close() : this.trip(c.id, i); m.appendChild(b); });
        if (on) { const b = el('button', '', `<span>${this.stage ? '現代の東京へもどる' : 'この旅を中断する'}</span><small>学んだことは残ります</small>`); b.type = 'button'; b.onclick = () => this.stop(); m.appendChild(b); }
        if (Object.keys(v).length) read.insertAdjacentHTML('beforeend', '<h4>まなびノート</h4>' + this.notes(c, s)); read.insertAdjacentHTML('beforeend', `<h4>この旅について</h4><p>${esc(c.fact)}</p>`); };
      for (const c of JOURNEYS) { const n = Object.keys((G.cases[c.id] || {}).v || {}).length, b = el('button', '', `<span>${esc(c.t)}</span><small>${n} / ${c.steps.length}</small>`); b.type = 'button'; b.dataset.id = c.id; b.onclick = () => show(c); list.appendChild(b); } show(JOURNEYS.find(c => c.id === (sel || G.cur)) || JOURNEYS[0]);
    } else {
      const rows = [...Object.keys(RESIDENTS).map(id => ({ id, r: RESIDENTS[id], m: G.people[id] })), ...Object.keys(G.people).filter(k => !RESIDENTS[k]).map(id => ({ id, m: G.people[id] }))].sort((a, b) => !!b.m - !!a.m);
      const show = q => { mark(q.id); if (q.r && !q.m) { read.innerHTML = `<h3>？？？</h3><p class="note">まだ会っていない住人。${esc(LM[q.r[4][0][1]].name)} のあたりを、よく歩いているらしい。</p>`; return; } const lv = q.m.lv;
        if (q.r) { const r = q.r; read.innerHTML = `<span class="cat">${HEART[Math.min(3, lv)]}</span><h3>${esc(r[0])}</h3><p class="era">${r[1]}歳・${esc(r[2])}・${esc(r[5])}</p>` + r[6].slice(0, q.m.ch || 0).map(t => `<p>${esc(t)}</p>`).join('') + `<h4>一日のすごし方</h4><dl class="clues">${r[4].map(s => `<dt>${s[0]}時ごろ</dt><dd>${esc(LM[s[1]].name)}</dd>`).join('')}</dl>`; }
        else { const L = q.m.life, sy = L.say; read.innerHTML = `<span class="cat">${HEART[Math.min(3, lv)]}</span><h3>${esc(L.name)}</h3><p class="era">${L.age}歳・${esc(L.job)}・ふるさと: ${esc(L.home)}・出会った町: ${esc(L.town)}</p>` + (q.m.w ? `<p>「${esc(sy.worry.join('。'))}。」</p>` : '') + (q.m.v ? `<p>「${esc(sy.view.join('。'))}。」</p>` : '') + (lv >= 3 ? `<p>「${esc(sy.secret)}」</p>` : '') + `<p class="note">${esc(L.town)}を歩いていると、また会えるかもしれません。${q.m.ask && !q.m.ok ? '<br>たのまれごと: ' + esc(this.wish(L)) : ''}</p>`; } };
      for (const q of rows) { const b = el('button', q.m ? '' : 'lock', `<span>${q.m ? esc(q.r ? q.r[0] : q.m.life.name) : '？？？'}</span><small>${q.m ? HEART[Math.min(3, q.m.lv)] : ''}</small>`); b.type = 'button'; b.dataset.id = q.id; b.onclick = () => show(q); list.appendChild(b); } show(rows.find(q => q.m) || rows[0]);
    }
  }
  // ───── 人と話す ─────
  wish(L) { return L.want.t === 0 ? `「${LM[L.want.id].name}」の案内板を読んで、どんな所か教えてほしい` : `「${FOODS[L.want.id][0]}」を食べて、味を教えてほしい`; }
  granted(L) { return L.want.t === 0 ? !!G.codex[L.want.id] : !!G.foods[L.want.id]; }
  talk(n) {
    const c = this.cur, s = c && this.st(), k = c && !s.end && c.steps[s.s];
    if (k && n.person) { const pt = k.pts.find(p => p[2] === '@' + n.person); if (pt && (!k.past || this.stage)) { n.look = 1; this.scene(pt[3], n); return; } }
    if (RESIDENTS[n.person]) this.resident(n, n.person); else this.passer(n);
  }
  resident(n, id) {
    const r = RESIDENTS[id], m = G.people[id] || (G.people[id] = { lv: 0, ch: 0, day: -1 }), h = G.time, hi = h < 10 ? 'おはよう' : h < 17 ? 'こんにちは' : 'こんばんは', used = {}; const X = t => id + '|' + t; n.look = 1;
    const wx = G.weather === 'rain' ? 'よく降るね。ぬれたら風邪をひくよ。' : G.weather === 'snow' ? '雪だ。足もとに気をつけて。' : null, nx = r[4].find(q => q[0] > h) || r[4][0];
    const L = [X(m.ch === 0 ? `${hi}。……おや、くまが、二ひき。` : wx || `${hi}、${G.names[G.active]}。${['また会ったね。', '待ってたよ。', '顔を見ると、ほっとするよ。'][Math.min(2, m.lv)]}`)];
    const menu = () => { const o = []; const can = m.ch < 4 && (m.ch === 0 || m.day !== G.day || m.hr !== Math.floor(h));
      if (can) o.push({ t: m.ch === 0 ? 'どんな人なの？' : '身の上話のつづきを聞く', go: () => { const t = r[6][m.ch]; m.ch++; m.day = G.day; m.hr = Math.floor(h); m.lv = Math.min(3, m.ch - 1); save(); T.q.unshift(X(t), ...(m.ch === 4 ? ['n|' + r[0] + 'と、親友になった。', () => { G.coins += 500; Sound.ui('questdone'); }] : []), loop); } });
      for (const [key, t] of [['町', 'この町のことを聞く'], ['昔', '昔のことを、どう思う？'], ['くらし', 'だいじにしていることは？']]) if (!used[key] && m.ch > 0) o.push({ t, go: () => { used[key] = 1; T.q.unshift(X(r[7][key]), loop); } });
      if (!used.rel && m.ch > 1) o.push({ t: '知りあいのことを聞く', go: () => { used.rel = 1; T.q.unshift(X(r[8][1]), loop); } });
      if (!used.pl && m.ch > 0) o.push({ t: 'このあとは、どこへ？', go: () => { used.pl = 1; T.q.unshift(X(`${nx[0]}時ごろには、${LM[nx[1]].name}のほうにいるよ。よかったら、おいで。`), loop); } });
      if (!used.hd && m.ch > 0) o.push({ t: 'そっと、手をにぎる', go: () => { used.hd = 1; T.q.unshift({ hold: 1 }, X(['おや。……ふかふかで、あったかいねえ。', '……ありがとう。なんだか、肩の力がぬけたよ。', 'この手に、何度たすけられたかな。'][Math.min(2, m.lv)]), loop); } });
      o.push({ t: 'またね', go: () => { T.q.unshift(X(m.ch >= 4 ? 'いつでもおいで。ここは、きみたちの町でもあるんだから。' : 'また話そう。つづきは、日をあらためてな。'.replace('な。', 'ね。'))); } }); return { menu: r[0] + 'と話す', opts: o, sub: HEART[Math.min(3, m.lv)] }; };
    const loop = () => [menu()]; this.play([...L, loop], { on: n, name: [r[0], r[2]] }); const T = this.talking;
  }
  life(n) { const key = 'p' + n.seed; return (G.people[key] && G.people[key].life) || lifeOf(n.kind, n.seed, districtAt(n.x, n.z).name, this.idsLore, this.idsFood, n.b ? n.b.c.g : undefined); }
  passer(n) {
    if (this.stage) { const f = this.stage.o.fire, r = this.stage.o.ruin > 0.5, T = this.stage.learn ? ['ゆっくり見ていってね。', '案内の人に聞くと、くわしく教えてくれるよ。', '黄色い光が目じるしだよ。', 'くまさんも、まなびに来たの？ えらいねえ。'] : f ? ['はやく！ とまるな！', 'うちの子を見なかった！？', '荷物は置いていけ！'] : r ? ['……家が、あのへんだったんだけどねえ。', '水は、あっちの井戸が使えるよ。', '屋根さえあれば、なんとかなるさ。'] : ['くまだ！ 見世物かい？', 'きょうは、よい日和だねえ。', '急いでるんだ。すまないね。', 'その毛なみ、あったかそうだねえ。']; this.play(['x|' + T[n.seed % T.length]], { on: n, name: ['通りの人', ''] }); return; }
    const key = 'p' + n.seed, L = this.life(n), known = G.people[key], m = known || { lv: 0, life: L, dist: districtAt(n.x, n.z).id, kind: n.kind, seed: n.seed }, X = t => 'x|' + t, used = {}, d = districtAt(n.x, n.z), S = L.say; n.look = 1; n.state = 'stand'; n.wait = 1e9;
    const keep = () => { if (!G.people[key]) { G.people[key] = m; const ks = Object.keys(G.people).filter(k => !RESIDENTS[k] && G.people[k].lv < 2); if (ks.length > 80) delete G.people[ks[0]]; } save(); };
    const up = () => { m.lv = Math.min(3, Math.max(m.lv, (used.w || m.w ? 1 : 0) + (used.v || m.v ? 1 : 0) + (m.ok ? 1 : 0))); keep(); };
    const open = known ? `あ、${G.names[G.active]}！ おぼえてる？ ${L.name}だよ。` : S.hello;
    const menu = () => { const o = []; if (m.ask && !m.ok && this.granted(L)) o.push({ t: 'たのまれたことを伝える', go: () => { m.ok = 1; up(); G.coins += 400; T.q.unshift(L.want.t === 0 ? `1|${LM[L.want.id].name}、行ってきたよ。あのね……` : `1|${FOODS[L.want.id][0]}、食べたよ。あのね……`, X('ほんとうに、行ってきてくれたの。……ありがとう。話を聞いただけで、景色が見えたよ。'), X(S.secret), 'n|400 円をもらった。', () => Sound.ui('questdone'), loop); } });
      if (!used.w) o.push({ t: 'このごろ、どう？', go: () => { used.w = m.w = 1; up(); T.q.unshift(X(S.worry[0] + '。'), X(S.worry[1] + '。'), { q: 'なんと答える？', a: [['だまって、手をにぎる', [{ hold: 1 }, X('……あったかいね。くまの手って。')]], ['「話してくれて、ありがとう」', [X('こちらこそ。口に出したら、すこし軽くなった。')]], ['「きっと、だいじょうぶ」', [X('ふふ。くまに言われると、そんな気がしてくる。')]]] }, loop); } });
      if (!used.v) o.push({ t: 'だいじにしている考えは？', go: () => { used.v = m.v = 1; up(); T.q.unshift(X(S.view[0] + '。'), X(S.view[1] + '。'), loop); } });
      if (!used.j) o.push({ t: 'すきなことは？', go: () => { used.j = 1; keep(); T.q.unshift(X(S.joy), loop); } });
      if (!m.ask) o.push({ t: 'なにか、てつだえることある？', go: () => { m.ask = 1; keep(); T.q.unshift(X(this.wish(L) + 'んだ。じぶんでは、なかなか行けなくて。'.replace('んだ', 'な')), 'n|たのまれごとを、事件帳（{KeyJ}）の「人びと」に書きとめた。', loop); } });
      if (!used.t && DISTRICT_SUB[d.id]) o.push({ t: 'この町は、どんなところ？', go: () => { used.t = 1; T.q.unshift(X(`${d.name}？ ${DISTRICT_SUB[d.id]}だよ。`), ...(this.h.hint(n) ? [X(this.h.hint(n))] : []), loop); } });
      if (!used.hd && used.w && !used.hh) o.push({ t: 'そっと、手をにぎる', go: () => { used.hd = 1; T.q.unshift({ hold: 1 }, X(['……あったかい。冬の日の、ひなたみたい。', 'ふふ、やわらかいなあ。ずっとこうしていたいよ。', '……ありがとう。きょう、会えてよかった。'][n.seed % 3]), loop); } });
      o.push({ t: 'またね', go: () => { T.q.unshift(X(['またね、くまさん。', '気をつけてね。', 'きょうは、いい日になったよ。'][n.seed % 3])); } }); return { menu: L.name + 'と話す', opts: o, sub: known || m.w ? HEART[Math.min(3, m.lv)] : '' }; };
    const loop = () => [menu()]; this.play([X(open), loop], { on: n, name: [L.name, `${L.age}歳・${L.job}`] }, () => { n.wait = 1.5; }); const T = this.talking;
  }
}
