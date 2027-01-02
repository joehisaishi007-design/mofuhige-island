// 車まわり: 持っている車、車の店、ガソリンスタンド、雨の日の幌（ほろ）
import * as THREE from 'three';
import { ROADS, pathAt } from './geo.js';
import { groundY, addCollider, SITES } from './field.js';
import { reserve } from './city.js';
import { GeoBuilder, farFog, textCanvas, canvasTex } from './gfx.js';
import { VEH } from './traffic.js';
import { G } from './state.js';
import { Sound } from './audio.js';

// 実際の地図で、建物も水も細い道もかからない道ばたの空き地をさがして選んだ場所 [道, 道のり, 側]。店そのものは架空
const GAS = [['chuo', 1075, -1], ['tokaido', 2776, -1], ['tokaido', 4846, -1], ['meiji', 11866, 1], ['yamate', 4369, 1], ['yamate', 6196, -1], ['yamate', 10273, 1], ['yasukuni', 2866, -1], ['yasukuni', 9220, 1], ['showa', 5836, -1], ['showa', 7645, 1], ['harumi', 3433, -1], ['ariake', 1390, -1], ['ariake', 3505, -1]];
const DEAL = [['chuo', 1408, -1], ['tokaido', 3766, -1], ['aoyama', 1759, 1], ['yamate', 2506, -1], ['yamate', 13468, 1]];
/** 店の車の値段（ゲームの中のお金） */
export const PRICE = { bicycle: 800, scooter: 3000, kei: 6000, keitruck: 7000, sedan: 9000, van: 10000, suv: 12000, open: 15000, truck: 16000, sport: 20000 };
/** 物語をいくつ解いたら、もらえるか */
const GIFT = [[3, 'kei', '相談にのってくれたお礼に、と軽自動車をゆずってもらった。'], [8, 'suv', '町の人たちから、遠くへも行けるようにとSUVがとどいた。'], [16, 'sport', '「名探偵には、これくらい速い車が似合う」とスポーツカーがとどいた。']];
const FULL_KM = 30;
export const sites = [];
/** 町を作る前に、店の場所をとっておく */
export function layoutSites() {
  const P = {}; for (const [kind, L, W, D] of [['gas', GAS, 24, 18], ['car', DEAL, 34, 20]]) for (const [id, s, side] of L) {
    const r = ROADS.find(q => q.id === id); if (!r) continue; pathAt(r.path, s, P); const nx = -P.dz * side, nz = P.dx * side, o = r.half + r.walk + D / 2 + 0.5, x = P.x + nx * o, z = P.z + nz * o, yaw = Math.atan2(-nx, -nz), c = Math.cos(yaw), q = Math.sin(yaw);
    const S = { kind, x, z, yaw, W, D, road: r, c, s: q, wx: (a, b) => x + a * c + b * q, wz: (a, b) => z - a * q + b * c, lx: (X, Z) => (X - x) * c - (Z - z) * q, lz: (X, Z) => (X - x) * q + (Z - z) * c, front: r.walk + 1.4 };
    S.has = (X, Z, m = 0) => { const a = S.lx(X, Z), b = S.lz(X, Z); return Math.abs(a) < W / 2 + m && b > -D / 2 - m && b < D / 2 + S.front + m; }; S.gx = S.wx(0, D / 2 + r.walk + 2); S.gz = S.wz(0, D / 2 + r.walk + 2); sites.push(S); SITES.push(S);
  }
  reserve((X, Z, b) => sites.some(S => Math.hypot(S.x - X, S.z - Z) < 60 && (S.has(X, Z, 0.5) || b.poly.some(v => S.has(v[0], v[1], -0.3)))));
}

export class Garage {
  /** h: {scene, traffic, player, ui, toast, night(), wet()} */
  constructor(h) { this.h = h; this.top = null; this.k = 0; this.t = 0; this.mats = null; for (const S of sites) this.solid(S); }
  // ───── 持っている車 ─────
  cars() { if (!G.cars) G.cars = (G.play > 60 || G.story > 0 || Object.keys(G.cases).length ? ['open', 'sport', 'sedan', 'suv', 'kei', 'keitruck', 'scooter', 'bicycle'] : ['open', 'bicycle']).map(t => ({ t, c: 0, f: 1 })); return G.cars; }
  /** よぶ: 色と燃料を引きつぐ */
  call(rec) { const { traffic: T, player: p } = this.h, v = T.summon(p.pos.x, p.pos.z, rec.t); if (v) { v.rec = rec; v.col3.set(v.T.tint[rec.c % v.T.tint.length]); G.car = this.cars().indexOf(rec); } return v; }
  gifts() { const n = Object.values(G.cases).filter(c => c && c.end).length; for (const [k, t, s] of GIFT) { if (n < k || (G.gifts || []).includes(t)) continue; (G.gifts || (G.gifts = [])).push(t); const L = this.cars(); if (L.some(c => c.t === t)) continue; L.push({ t, c: 1, f: 1 }); Sound.ui('questdone'); this.h.ui.toast(VEH[t].jp + 'をもらった', s + ' {KeyG} の長押しで、よべます。', 'get', 6000); return; } }
  dealer() {
    const ui = this.h.ui, L = this.cars(); ui.open = 'garage'; const body = ui.show('くまのくるま屋', '所持金 ' + G.coins.toLocaleString('ja-JP') + ' 円'), p = document.createElement('div'); p.className = 'pad'; body.appendChild(p); const again = () => this.dealer(), hex = c => '#' + c.toString(16).padStart(6, '0');
    for (const t in PRICE) { const T = VEH[t], own = L.filter(c => c.t === t), r = document.createElement('div'); r.className = 'carrow'; r.innerHTML = `<b>${T.jp}</b><span>最高 ${Math.round(T.max * 3.6)} km/h${own.length ? '　持っている' : ''}</span>`; const cs = document.createElement('div'); cs.className = 'dots'; let pick = own[0] ? own[0].c : 0; const bt = document.createElement('button'); bt.type = 'button'; const lab = () => { bt.textContent = own.length ? pick === own[0].c ? '売る　' + (PRICE[t] / 2).toLocaleString('ja-JP') + ' 円' : '色をぬりかえる　500 円' : '買う　' + PRICE[t].toLocaleString('ja-JP') + ' 円'; bt.disabled = own.length > 0 && pick === own[0].c && L.length < 2; };
      T.tint.forEach((c, i) => { const d = document.createElement('button'); d.type = 'button'; d.style.background = hex(c); d.setAttribute('aria-label', '色 ' + (i + 1)); d.className = i === pick ? 'on' : ''; d.onclick = () => { pick = i; [...cs.children].forEach((e, j) => e.classList.toggle('on', j === i)); lab(); Sound.ui('select'); }; cs.appendChild(d); });
      bt.onclick = () => { if (own.length) { if (pick === own[0].c) { if (this.h.traffic.own && this.h.traffic.own.rec === own[0]) this.h.traffic.own.rec = null; L.splice(L.indexOf(own[0]), 1); G.coins += PRICE[t] / 2; Sound.ui('coin'); } else { if (G.coins < 500) { Sound.ui('error'); return; } G.coins -= 500; own[0].c = pick; const o = this.h.traffic.own; if (o && o.rec === own[0]) o.col3.set(T.tint[pick]); Sound.ui('coin'); } } else { if (G.coins < PRICE[t]) { Sound.ui('error'); ui.toast('', 'お金がたりない。物語を解くと、お礼がもらえます。', 'warn', 2600); return; } G.coins -= PRICE[t]; L.push({ t, c: pick, f: 1 }); Sound.ui('coin'); this.h.save(); ui.after = () => this.h.call(L[L.length - 1]); ui.close(); return; } this.h.save(); again(); };
      lab(); r.append(cs, bt); p.appendChild(r); }
    const b = p.querySelector('button'); if (b) b.focus();
  }
  // ───── 店の建物 ─────
  solid(S) { // 当たり判定だけ、先に置く
    const box = (x, z, hw, hd, h, mat, lo = -0.5) => { const X = S.wx(x, z), Z = S.wz(x, z), y = groundY(X, Z); addCollider({ x: X, z: Z, hw, hd, rot: -S.yaw, y0: y + lo, y1: y + h, mat }); };
    if (S.kind === 'gas') { for (const x of [-6.5, 0.5]) for (const z of [-1.4, 3.4]) box(x, z, 0.5, 0.35, 1.7, 'metal'); for (const x of [-6.5, 0.5]) box(x, 1, 0.16, 0.16, 5.2, 'metal'); box(8.2, -4.2, 3.2, 3.4, 3.4, 'stone'); box(0, -8.8, 12, 0.15, 1.8, 'stone'); box(-11.6, 7.6, 0.25, 0.25, 7, 'metal'); }
    else { box(0, -9.6, 17, 0.2, 5.4, 'stone'); for (const e of [-1, 1]) { box(e * 16.8, -2.6, 0.2, 7.2, 5.4, 'stone'); box(e * 10.4, 4.6, 6.6, 0.1, 5, 'glass'); } box(0, -6.4, 1.6, 0.4, 1.05, 'wood'); box(-15.6, 9, 0.25, 0.25, 6.4, 'metal'); }
  }
  build(S) {
    if (!this.mats) { const std = (o = {}) => farFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.05, ...o }), 0.8); this.mats = { b: std(), m: std({ roughness: 0.32, metalness: 0.7 }), l: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4e0, emissiveIntensity: 0.2 }), g: new THREE.MeshStandardMaterial({ color: 0xbfd8dc, transparent: true, opacity: 0.22, roughness: 0.06, metalness: 0.2, side: THREE.DoubleSide, depthWrite: false }) }; }
    const b = new GeoBuilder(), m = new GeoBuilder(), l = new GeoBuilder(), g = new GeoBuilder(), y0 = groundY(S.x, S.z), gy = (x, z) => groundY(S.wx(x, z), S.wz(x, z)) - y0, W = S.W, D = S.D, grp = new THREE.Group(); grp.position.set(S.x, y0, S.z); grp.rotation.y = S.yaw;
    { const nx = 12, nz = 12, z0 = -D / 2, z1 = D / 2 + 0.5, pt = (i, j) => { const x = -W / 2 + W * i / nx, z = z0 + (z1 - z0) * j / nz; return [x, gy(x, z) + 0.035, z]; }; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) b.quad(pt(i, j + 1), pt(i + 1, j + 1), pt(i + 1, j), pt(i, j), S.kind === 'gas' ? (i + j) % 2 ? 0x8d8f90 : 0x898b8c : (i + j) % 2 ? 0xc9c6bf : 0xc2bfb8); }
    const tex = (w, h, draw, x, y, z, sw, sh, ry = 0, glow = true) => { const t = canvasTex(textCanvas(w, h, draw)), q = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: glow ? 0.25 : 0, roughness: 0.5 })); q.position.set(x, y, z); q.rotation.y = ry; grp.add(q); (S.glow ||= []).push(q.material); return q; }, F = '"Hiragino Sans","Noto Sans JP",sans-serif';
    const word = (t, bg, fg, px) => (c, w, h) => { c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = fg; c.font = `bold ${px}px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, w / 2, h / 2 + px * 0.04); };
    if (S.kind === 'gas') {
      for (const x of [-6.5, 0.5]) { m.box(0.32, 5.2, 0.32, x, 2.6 + gy(x, 1), 1, 0xe4e6e6); for (const z of [-1.4, 3.4]) { const y = gy(x, z); b.box(1.5, 0.16, 1.5, x, y + 0.08, z, 0xb9bbb8); b.box(0.9, 1.62, 0.6, x, y + 0.95, z, 0xf1f1ec); b.box(0.92, 0.36, 0.62, x, y + 1.5, z, 0xc23a2b); for (const e of [-1, 1]) { b.box(0.5, 0.26, 0.02, x, y + 1.18, z + e * 0.305, 0x16201c); l.box(0.36, 0.1, 0.02, x, y + 1.2, z + e * 0.315, 0xffffff); for (let k = 0; k < 3; k++) { const hx = x - 0.28 + k * 0.28, c = [0xc23a2b, 0xe0b020, 0x2f7a3a][k]; b.box(0.09, 0.24, 0.12, hx, y + 0.82, z + e * 0.34, c); m.box(0.03, 0.03, 0.16, hx, y + 0.73, z + e * 0.42, 0x9a9ea0); b.cyl(0.016, 0.016, 0.56, hx, y + 0.45, z + e * 0.35, 0x17181a, 6); } } } }
      const Y = 5.2; b.box(17, 0.7, 11, -3, Y + 0.35, 1, 0xf4f4f0); b.box(17.06, 0.24, 11.06, -3, Y + 0.34, 1, 0xc23a2b); b.box(16.6, 0.04, 10.6, -3, Y - 0.01, 1, 0xdedfdc); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) l.box(1, 0.05, 0.5, -9 + i * 4, Y - 0.03, -2.6 + j * 3.6, 0xffffff);
      b.box(6.4, 3.3, 6.6, 8.2, 1.65, -4.2, 0xf0eee6); b.box(6.8, 0.3, 7, 8.2, 3.42, -4.2, 0xc23a2b); b.box(4.6, 2.3, 0.06, 8.2, 1.3, -0.88, 0x1c2a30); for (let k = 0; k < 4; k++) m.box(0.06, 2.3, 0.1, 5.9 + k * 1.53, 1.3, -0.86, 0xbfc3c6); l.box(4.2, 0.08, 0.05, 8.2, 2.5, -0.84, 0xffffff); b.box(24, 1.8, 0.3, 0, 0.9, -8.8, 0xd8d5cc); for (let k = 0; k < 3; k++) { b.cyl(0.33, 0.33, 0.24, 11.2, 0.12 + k * 0.24, 0.6, 0x1a1b1d, 18); }
      tex(1024, 96, word('くま石油', '#f4f4f0', '#c23a2b', 74), -3, Y + 0.35, 6.54, 7.4, 0.62); m.box(0.3, 7, 0.3, -11.6, 3.5 + gy(-11.6, 7.6), 7.6, 0xe4e6e6);
      const pole = (c, w, h) => { c.fillStyle = '#f4f4f0'; c.fillRect(0, 0, w, h); c.fillStyle = '#c23a2b'; c.fillRect(0, 0, w, 92); c.fillStyle = '#fff'; c.font = `bold 58px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('くま石油', w / 2, 49); c.fillStyle = '#15181c'; [['レギュラー', '満タン'], ['ハイオク', '1000円'], ['軽油', '均一']].forEach((q, i) => { c.font = `bold 34px ${F}`; c.textAlign = 'left'; c.fillText(q[0], 16, 140 + i * 66); c.textAlign = 'right'; c.fillText(q[1], w - 16, 140 + i * 66); }); }; for (const e of [-1, 1]) tex(320, 320, pole, -11.6 + e * 0.17, 5.6, 7.6, 2, 2, e * Math.PI / 2);
    } else {
      const H = 5.2; b.box(34, H, 0.4, 0, H / 2, -9.6, 0xe9e6de); for (const e of [-1, 1]) b.box(0.4, H, 14.4, e * 16.8, H / 2, -2.6, 0xe9e6de); b.box(35, 0.5, 15.6, 0, H + 0.25, -2.4, 0xf2f0ea); b.box(35.1, 0.9, 0.3, 0, H + 0.05, 5.3, 0x2f4a3a); for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) l.box(2.4, 0.05, 0.3, -13 + i * 6.5, H - 0.03, -7.4 + j * 4.6, 0xffffff);
      for (const e of [-1, 1]) { g.box(13.2, 4.6, 0.05, e * 10.4, 2.4, 4.6, 0xffffff); for (let k = 0; k <= 5; k++) m.box(0.07, 4.8, 0.12, e * (3.8 + k * 2.64), 2.4, 4.6, 0x3a3d40); m.box(13.2, 0.1, 0.14, e * 10.4, 0.1, 4.6, 0x3a3d40); }
      b.box(3.2, 1.05, 0.8, 0, 0.52, -6.4, 0x8a6a48); b.box(3.4, 0.06, 0.95, 0, 1.07, -6.4, 0xd9cdb8); b.box(0.5, 0.34, 0.04, 0.5, 1.28, -6.4, 0x1a1c1f); for (const x of [-12, -4, 4, 12]) { b.cyl(0.3, 0.24, 0.5, x, 0.25, -8.8, 0xd8d3c6, 14); for (let k = 0; k < 7; k++) b.box(0.05, 1.1, 0.14, x + Math.cos(k * 0.9) * 0.18, 0.95, -8.8 + Math.sin(k * 0.9) * 0.18, 0x3f6a3a, k * 0.9, 0.28); }
      tex(1024, 128, word('くまのくるま屋', '#2f4a3a', '#f6f0dc', 86), 0, H + 0.05, 5.47, 6.6, 0.82); m.box(0.3, 6.4, 0.3, -15.6, 3.2, 9, 0x3a3d40); for (const e of [-1, 1]) tex(256, 384, (c, w, h) => { c.fillStyle = '#2f4a3a'; c.fillRect(0, 0, w, h); c.fillStyle = '#f6f0dc'; c.font = `bold 58px ${F}`; c.textAlign = 'center'; ['くま', 'の', 'くるま屋'].forEach((t, i) => c.fillText(t, w / 2, 110 + i * 92, w - 20)); }, -15.6 + e * 0.17, 5, 9, 1.8, 2.7, e * Math.PI / 2);
      S.show = [['sport', -11.6, -1.8, 0.5], ['open', -6.4, -4.4, 0.35], ['suv', 6.6, -4.2, -0.4], ['kei', 12, -1.6, -0.5]].map(([t, x, z, a], i) => { const v = this.h.traffic.alloc(t, S.wx(x, z), S.wz(x, z), S.yaw + a, (i * 0.37 + S.x * 0.013) % 1 + 1e-3); v.sale = true; v.y = groundY(v.x, v.z) + 0.04; this.h.traffic.collider(v); return v; });
    }
    for (const [q, mat, sh] of [[b, this.mats.b, 1], [m, this.mats.m, 1], [l, this.mats.l, 0], [g, this.mats.g, 0]]) if (q.n) { const e = new THREE.Mesh(q.build(), mat); e.castShadow = !!sh; e.receiveShadow = true; grp.add(e); } this.h.scene.add(grp); S.grp = grp;
  }
  free(S) { if (S.show) for (const v of S.show) this.h.traffic.release(v); S.show = null; S.glow = null; S.grp.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.map) { o.material.map.dispose(); o.material.dispose(); } }); this.h.scene.remove(S.grp); S.grp = null; }
  // ───── 毎フレーム ─────
  update(dt, stage) {
    const { traffic: T, player: p } = this.h, x = p.pos.x, z = p.pos.z, night = this.h.night(); if (--this.t <= 0) { this.t = 20; for (const S of sites) { const d = Math.hypot(S.x - x, S.z - z); if (!S.grp && d < 420 && !stage) { this.build(S); break; } if (S.grp && d > 560) this.free(S); if (S.grp) { S.grp.visible = !stage; for (const m of S.glow || []) m.emissiveIntensity = 0.12 + night * 0.75; } } if (this.mats) this.mats.l.emissiveIntensity = 0.25 + night * 1.5; }
    T.show = stage ? [] : sites.flatMap(S => S.show || []);
    // 燃料
    const v = T.driven, r = v && v.rec, eng = v && v.type !== 'bicycle'; if (r && eng) { r.f = Math.max(0, (r.f ?? 1) - Math.abs(v.v) * dt / 1000 / FULL_KM); if (r.f < 0.15 && !r.low) { r.low = 1; this.h.low(r.f); } v.dry = r.f <= 0; } this.fuel = r && eng ? r.f ?? 1 : -1;
    // 幌: 雨や雪で閉まり、やむと開く
    const o = v && v.type === 'open' ? v : T.own && T.own.type === 'open' && !T.own.dead ? T.own : null; if (!o || stage) { if (this.top) this.top.visible = false; return; } const wet = G.weather === 'rain' || G.weather === 'snow', near = Math.hypot(o.x - x, o.z - z) < 160; if (this.own !== o) { this.own = o; this.k = wet ? 1 : 0; this.top && (this.lk = -1); }
    if (!near) { if (this.top) this.top.visible = false; return; } const to = wet ? 1 : 0; if (to !== this.to) { if (this.to !== undefined && this.k !== to) Sound.impact('metal', 0.18, o.x, o.y + 1, o.z, 1); this.to = to; } this.k += Math.sign(to - this.k) * Math.min(Math.abs(to - this.k), dt / 3.2); this.roof(o);
  }
  /** 幌の形: 前の窓わくから、いすのうしろまで。k = 0 たたむ、1 とじる */
  roof(v) {
    const NU = 16, NV = 10; if (!this.top) { const g = new THREE.BufferGeometry(), n = (NU + 1) * (NV + 1); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); const ix = []; for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b = a + NV + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); } g.setIndex(ix); this.top = new THREE.Group(); const cloth = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x3a2c22, roughness: 0.94, side: THREE.DoubleSide })); cloth.castShadow = true; this.top.add(cloth); this.cloth = cloth; const w = new THREE.Shape(); w.moveTo(0.3, 0); w.lineTo(-0.9, 0); w.lineTo(-0.66, 0.36); w.lineTo(0.05, 0.42); w.lineTo(0.3, 0.33); const wg = new THREE.ShapeGeometry(w); wg.rotateY(-Math.PI / 2); this.win = [-1, 1].map(s => { const q = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ color: 0x9fb4b8, transparent: true, opacity: 0.24, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false })); q.position.x = s * 0.72; this.top.add(q); return q; }); this.h.scene.add(this.top); this.lk = -1; }
    const T = this.top; T.visible = true; T.position.set(v.x, v.y, v.z); T.rotation.set(v.pitch || 0, v.yaw, v.roll || 0, 'YXZ'); if (Math.abs(this.lk - this.k) < 1e-4) return; this.lk = this.k; const P = this.cloth.geometry.attributes.position, k = this.k, sm = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
    for (let i = 0; i <= NU; i++) { const u = i / NU, q = sm(k * 1.7 - (1 - u) * 0.7), ez = 0.31 - 1.36 * u, ey = u < 0.72 ? 1.265 + 0.10 * Math.sin(u / 0.72 * Math.PI * 0.62) : 1.265 + 0.10 * Math.sin(Math.PI * 0.62) - (((u - 0.72) / 0.28) ** 1.7) * 0.42, fz = -0.90 - 0.10 * (i % 2 ? 1 : -1) * 0.8, fy = 0.955 + 0.004 * i, z = fz + (ez - fz) * q, y = fy + (ey - fy) * q + Math.sin(q * Math.PI) * 0.22 * (1 - u * 0.6);
      for (let j = 0; j <= NV; j++) { const a = j / NV * 2 - 1, e = Math.abs(a); P.setXYZ(i * (NV + 1) + j, a * (0.70 + 0.03 * Math.min(1, u * 2)), y - q * (0.035 * a * a + 0.085 * e ** 9), z); } }
    P.needsUpdate = true; this.cloth.geometry.computeVertexNormals(); this.cloth.geometry.computeBoundingSphere(); const g = sm((k - 0.7) / 0.3); for (const w of this.win) { w.visible = g > 0.01; w.position.y = 0.92 - (1 - g) * 0.36; }
  }
  /** いま、給油できるか。店の車のそばか */
  at(x, z) { for (const S of sites) { if (Math.abs(S.x - x) + Math.abs(S.z - z) > 60) continue; if (S.kind === 'gas' && S.has(x, z, 2)) return S; if (S.kind === 'car' && S.grp && S.has(x, z, 0)) { if (Math.hypot(S.lx(x, z), S.lz(x, z) + 5.6) < 2 || (S.show || []).some(v => Math.hypot(v.x - x, v.z - z) < 3)) return S; } } return null; }
  fill() { const r = this.h.traffic.driven && this.h.traffic.driven.rec; if (!r) return; const need = Math.ceil((1 - r.f) * 100) * 10, pay = Math.min(need, G.coins); r.f = Math.min(1, r.f + Math.max(0.1, pay / 1000)); r.low = 0; G.coins -= pay; Sound.ui('coin'); this.h.ui.toast(r.f > 0.99 ? '満タンになった' : '入れられるだけ、入れてもらった', pay ? pay.toLocaleString('ja-JP') + ' 円。いってらっしゃい。' : '店の人が、すこしおまけしてくれた。', 'get', 3200); this.h.save(); }
}
