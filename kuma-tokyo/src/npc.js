// 町の人びと。地区と時間帯で、種類と人数が変わる。
import { walkGreen } from './signals.js';
import { hubNear, hubSpot, hubStep, hubPhase } from './hub.js';
import { pathAt } from './geo.js';
import { hash2, groundY, roadNear, isWater, parkAt, districtAt, collidersNear, pushOut, landmarkZone, isGreen } from './field.js';
import { streets, streetNear, streetAt, streetLen, streetsAt } from './real.js';
import { PROFILES } from './profiles.js';
import { LINES } from './lore.js';
import { rumor } from './after.js';
import { G } from './state.js';
import { Sound } from './audio.js';
import { Crowd } from './crowd.js';

const pick = (a, r) => a[Math.floor(r * a.length) % a.length];
// 種類ごとの見た目: top/bottom の色の候補、背の高さ、歩く速さ など
const KINDS = {
  office: { top: [0x2a2f3a, 0x33363c, 0x1f2430, 0x4a4d55, 0xdfe3e8], bot: [0x23262e, 0x2c2f36, 0x1c1f28], sp: 1.45, bag: 0x2a2420, bagP: 0.6 },
  casual: { top: [0x6a8fb0, 0xc9b79a, 0x7a9a6a, 0xd9d4c8, 0xb05a4a, 0x4a5a7a, 0xe0c060, 0x8a6a8a, 0x3a3a3a, 0xf0f0ea], bot: [0x3a4a6a, 0x2c3038, 0x6a6458, 0xb8ae98, 0x45506a], sp: 1.25, bagP: 0.3, bag: 0x8a7a5a, skirtP: 0.2 },
  elder: { top: [0xa89a84, 0x8a8f7a, 0x9a8a8a, 0x7a7f8a, 0xb5a890, 0x6f6a5f], bot: [0x5a554c, 0x6a6a64, 0x4a4a4a], sp: 0.8, hair: [0xc9c9c4, 0xdcdcd8, 0x9a9a96, 0x8a8a86], hunch: 0.22, hatP: 0.35, hat: [0xa8a08a, 0x6a6458] },
  student: { top: [0x1c2440, 0xf2f2ee, 0x1c2440, 0x2a2a34], bot: [0x1c2440, 0x2a2f3a, 0x30364a], sp: 1.5, bagP: 0.9, bag: 0x2a2a30, pack: true, h: 0.94, skirtP: 0.45 },
  tourist: { top: [0xe8533a, 0x3aa0d8, 0xf0c030, 0x4ab070, 0xf2f2f2, 0xe07aa0], bot: [0xb8a888, 0x4a5a7a, 0x6a7a5a, 0x3a3a3a], sp: 1.0, bagP: 0.85, bag: 0x3a6a8a, pack: true, hatP: 0.5, hat: [0xe8dcc0, 0xd04a3a, 0x3a5a8a], hair: [0x1c1612, 0x8a6a3a, 0xc9a45a, 0x5a3a22, 0x2e221a], h: 1.04 },
  fancy: { top: [0x1a1a1a, 0xc9a67a, 0xf2efe8, 0x7a2a3a, 0x2a3a4a], bot: [0x1a1a1a, 0x2a2a2a, 0xd9d2c4], sp: 1.2, bagP: 0.8, bag: 0x7a4a2a, skirtP: 0.5 },
  worker: { top: [0x5a7a9a, 0x6a7a6a, 0x8a8a7a, 0x3a5a7a], bot: [0x4a5a6a, 0x5a5a4a, 0x3a4a5a], sp: 1.35, hatP: 0.7, hat: [0xf0d040, 0xf2f2f2], helmet: true },
  kid: { top: [0xf0d040, 0xe85a5a, 0x5aa0e8, 0x6ac06a, 0xf2f2f2], bot: [0x2a3a6a, 0x3a3a3a, 0x7a5a3a], sp: 1.3, h: 0.62, hatP: 0.7, hat: [0xf2d94a], bagP: 0.8, bag: 0xb02a2a, pack: true },
  kimono: { top: [0x5a3a78, 0x2a3a6a, 0xc97a8a, 0x3a6a5a, 0x8a2a3a, 0xd9c9a0], bot: null, sp: 0.85, robe: true, obi: [0xc9a13b, 0xb5392a, 0xf2efe8] },
  monk: { top: [0x1f1c1a, 0x2a2420, 0x3a2a4a], bot: null, sp: 0.85, robe: true, bald: true, obi: [0xc9a13b] },
  sumo: { top: [0x9ac0d8, 0xe8e2d0, 0x6a8ab0], bot: null, sp: 0.9, robe: true, wide: 1.55, h: 1.12, obi: [0x1c2440, 0x5a2a2a], topknot: true },
  otaku: { top: [0xb04a3a, 0x3a5a8a, 0x4a7a4a, 0x2a2a2a], bot: [0x3a4a6a, 0x6a6458], sp: 1.3, bagP: 1, bag: 0x2a2a2a, pack: true },
  guard: { top: [0x2a3a6a], bot: [0x1c2440], sp: 1.0, hatP: 1, hat: [0x1c2440] },
  police: { top: [0x2f4a8a], bot: [0x1c2440], sp: 1.6, hatP: 1, hat: [0x1c2440] },
  jogger: { top: [0xf05a3a, 0x3ad0a0, 0xf0e040, 0x3a8af0], bot: [0x1a1a1a, 0x2a2a3a], sp: 2.9 },
};
const _s = {}, _r = {}, _P = {}, _Q = {}, _w = {}, _po = {};
// 物語・住人のうち、女の人と年配の人（名前からは決められないので、書いておく）
const WOMEN = new Set('oyu okiku ofuku obasan sachi osen chiyo chiyoko haha mei intern hisa gakusei ropeko yone yoneko mio fumi shiori masumi koharu amina yukari mitsuko misaki lin hinata sakura'.split(' ')), OLD = new Set('hashiban genpaku ryotaku tomo seno chiyo hisa yone fumi kazuo genzo toku tatsuo'.split(' ')), MID = new Set('hoshina katsu tatewaki daiku ofuku obasan haha saigo ryoshi masumi mitsuko sakura oto goro yukari'.split(' ')), PLAIN = new Set('tatsuo toku goro hinata mitsuko yatai'.split(' '));
export class NPCs {
  constructor(scene, renderer, max = 110) {
    this.max = max; this.list = []; this.onSay = null; this.crowd = new Crowd(scene, renderer, 172); this.all = [this.crowd.group]; this.t = 0; this.spawnT = 0; this.scare = 0;
  }
  slot(hour) { return hour < 5 ? 3 : hour < 9.5 ? 0 : hour < 16.5 ? 1 : hour < 21.5 ? 2 : 3; }
  // ───── 出す ─────
make(kind, x, z, seed, key) {
    const W = this.crowd; if (!W.ready || !W.free.length) return null;
    const K = KINDS[kind] || KINDS.casual, h = n => hash2(seed, n, 91);
    // 体・服・髪
    if (PLAIN.has(key)) kind = 'casual';
    const lad = key && (WOMEN.has(key) ? 0 : 1), old = key && OLD.has(key), mid = key && MID.has(key);
    let want = null; if (key && !/monk|sumo|police|guard|worker/.test(kind)) want = kind === 'kid' ? c => c.g === lad && c.age < 0.3 : c => c.g === lad && c.age > 0.3 && (old ? c.age > 0.85 : mid ? c.age > 0.58 && c.age < 0.85 : c.age < (kind === 'elder' ? 2 : 0.85));
    const c = W.choose(kind, h(1.5), want), black = [0x14100e, 0x1a1411, 0x0f0d0c, 0x241812, 0x33211a], gray = [0x9a9893, 0xbcbab4, 0x6f6c68, 0x55524f], brown = [0x5a3b22, 0x8a6236, 0x3a2618, 0xb08a4c];
    const L = { char: c, hair: pick(c.gray ? gray : c.brown ? brown : black, h(12)), skin: pick([0xffffff, 0xfff4ea, 0xf6e6d8, 0xffeee0, 0xeedccb], h(11)), pat: 0, cloth: 0xffffff, cloth2: 0xffffff, acc: 0x222222, scale: 0.965 + h(3) * 0.07 };
    if (c.fab === 'solid') { L.pat = 1; L.cloth = pick(K.top, h(8)); L.cloth2 = pick(K.bot || [0x2c2f36], h(9)); }
    if (c.era) { L.cloth = pick(c.g ? [0x2c3550, 0x4a4138, 0x5d6a62, 0x3a3f46, 0x6b5a44, 0x35464a, 0x7a7466] : [0x7a3f5c, 0x3f5f86, 0xb5606a, 0x4f7568, 0x8a3a44, 0xc9a56e, 0x5a4a7c, 0xa8a4b8], h(8)); L.cloth2 = pick(c.g ? [0x9aa0a4, 0xb0a48c, 0x1c1f28] : [0xf2e6d8, 0xe8c9a0, 0xf4d4d8, 0xf5f0e6], h(9)); L.pat = c.g ? pick([1, 2, 2, 3, 5], h(17)) : pick([1, 3, 4, 4, 5, 2], h(17)); L.acc = pick(c.g ? [0x2a2622, 0x4a3a2a, 0x6a6458] : [0xc9a13b, 0xa83a30, 0xe6ddca, 0x2f4a44, 0x6a2a4a], h(14)); if (kind === 'monk') { L.cloth = pick([0x171412, 0x2a241e, 0x4a3a1e], h(8)); L.pat = 1; L.acc = 0xb08a3a; } if (kind === 'sumo') { L.cloth = pick([0x5f8fb4, 0xcfc6b0, 0x3f5a80], h(8)); L.pat = 5; L.cloth2 = 0xf2f2ee; } }
    if (kind === 'police' || kind === 'guard') { L.cloth2 = 0x1a2036; L.cloth = kind === 'police' ? 0x27406e : 0x3a4a5a; L.acc = 0x16203a; } if (kind === 'worker') L.acc = pick([0xf0c020, 0xf2f2ee, 0x2a6ab0], h(13)); if (kind === 'student') { L.cloth = c.g ? 0xe8e8e4 : 0x232c4c; L.cloth2 = c.g ? 0x1c2236 : 0xf0efe8; L.acc = 0x1c2030; } if (kind === 'kid') L.acc = pick([0xa8201c, 0x181818, 0x2a4a8a, 0x8a4a6a], h(13)); if (kind === 'tourist' || kind === 'otaku' || kind === 'casual') L.acc = pick([0x2a2c30, 0x3a5a4a, 0x6a4a30, 0x2f3f66], h(13)); if (c.id === 'fanA') L.cloth = pick([0x7a1a2a, 0x1c2440, 0x1c3a32, 0x202022], h(8));
    const b = W.add(L); if (!b) return null;
    const n = { b, kind, K, x, z, y: groundY(x, z), yaw: 0, ph: h(1) * 6, ex: 0, ez: 0, qx: 0, qz: 0, sd: 0, hold: 0, sp: K.sp * (0.85 + h(2) * 0.3) * (c.era ? 0.86 : 1), cur: 0, H: c.eye * L.scale / 1.57, state: 'walk', wait: 0, say: 0, seed, bump: 0, lean: 0, look: 0, dead: false, robe: !!c.era, wide: c.wei > 0.9 ? 1.5 : 1, hl: 0, tk: 0, bw: 0, mouth: 0, idle: [0, 0, 1, 2, 3, 0, 1][Math.floor(h(20) * 7)], S: {} };
    if (/kid|sumo|jogger/.test(kind)) n.idle = 0; if (n.robe && n.idle === 1) n.idle = 3; if (key && n.idle === 1) n.idle = c.g ? 2 : 3;
    b.x = x; b.z = z; b.y = n.y; this.list.push(n); return n;
  }
  kill(n) {
    if (n.dead) return; n.dead = true; this.crowd.remove(n.b); const i = this.list.indexOf(n); if (i >= 0) { this.list[i] = this.list[this.list.length - 1]; this.list.pop(); }
  }
  /** いま話している相手と、そのつれ。この人たちは、消さない・かくさない・歩かせない */
  kept(n) { const T = this.talker; return !!T && (n === T || n.mate === T || n.lead === T); }
  clear() { for (const n of this.list.slice()) this.kill(n); }
  blocked(x, z, y) { const a = collidersNear(x, z); if (a) for (const c of a) { if (c.thin || c.prop || c.y1 < y + 0.6 || c.y0 > y + 1.5) continue; if (pushOut(c, x, z, 0.25, _po)) return true; } return false; }
  /** 物語の人・住人を、決まった場所に立たせる */
  cast(kind, x, y, z, seed, key) {
    if (!this.crowd.free.length) { const v = this.list.find(n => n.mode !== 'cast' && n.mode !== 'police' && !this.kept(n)); if (v) this.kill(v); }
    const n = this.make(kind, x, z, seed, key || 'x'); if (!n) return null; n.mode = 'cast'; n.state = 'cast'; n.y = n.fy = y; n.hx = x; n.hz = z; n.home = hash2(seed, 3, 5) * 6.28; n.yaw = n.tyaw = n.home; return n;
  }
  /** 昔の町の通りを行く人 */
  extra(kind, x, y, z, seed, speed, z0, z1, run) { const n = this.make(kind, x, z, seed); if (!n) return null; Object.assign(n, { mode: 'extra', fy: y, y, lane: x, dir: run || seed % 2 ? 1 : -1, z0, z1, run, sp: speed * (0.75 + hash2(seed, 2, 9) * 0.5) }); return n; }
  /** 大きな交差点の人: 角で待っているか、わたっている途中 */
  hubSpawn(h, px, pz, camYaw, first, time) {
    if (!this.crowd.free.length || this.list.length >= this.max) { const v = this.list.filter(n => (n.mode === 'road' || n.mode === 'street') && !n.mate && !n.lead && !this.kept(n)).sort((a, b) => Math.hypot(b.x - px, b.z - pz) - Math.hypot(a.x - px, a.z - pz))[0]; if (!v || Math.hypot(v.x - px, v.z - pz) < (first ? 0 : 45)) return false; this.kill(v); }
    const no = (x, z) => this.blocked(x, z, groundY(x, z)), i = Math.random() * h.corners.length | 0, q = hubSpot(h, i, no); if (!q) return false; const d = Math.hypot(q[0] - px, q[1] - pz); if (!first && (d < 24 || ((q[0] - px) * Math.sin(camYaw) + (q[1] - pz) * Math.cos(camYaw)) / d > 0.3 && d < 70)) return false;
    const p = PROFILES[districtAt(q[0], q[1]).profile] || PROFILES.mixed, seed = Math.floor(Math.random() * 1e6), kind = pick(p.who, Math.random()), n = this.make(kind === 'jogger' ? 'casual' : kind, q[0], q[1], seed); if (!n) return false;
    n.mode = 'hub'; n.hub = h; n.hc = i; n.hd = (i + 1 + (Math.random() * (h.corners.length - 1) | 0)) % h.corners.length; n.hs = 0; n.hw = Math.random() * 3.5; n.y = groundY(n.x, n.z);
    const [ph, left] = hubPhase(h, time || 0); if (first && ph === 2) { const t = hubSpot(h, n.hd, no); if (t) { const k = Math.random() * 0.8; n.x += (t[0] - n.x) * k; n.z += (t[1] - n.z) * k; n.ht = t; n.hs = 1; } } return true;
  }
  trySpawn(px, pz, camYaw, hour, rain, first) {
    const ang = Math.random() * 6.283, dist = first ? 12 + Math.random() * 75 : 42 + Math.random() * 45;
    // できるだけカメラの後ろか遠くに出す
    let x = px + Math.sin(ang) * dist, z = pz + Math.cos(ang) * dist;
    if (isWater(x, z)) return;
    const d = districtAt(x, z), p = PROFILES[d.profile] || PROFILES.mixed, slot = this.slot(hour);
    let dens = p.npc[slot] * (rain ? 0.55 : 1);
    const pk = parkAt(x, z), lm = landmarkZone(x, z);
    if (pk) dens = pk.kind === 'palace' ? 0.25 : (slot === 3 ? 0.08 : 0.5); if (lm) dens = Math.max(dens, slot === 3 ? 0.15 : 0.75);
    if (Math.random() > dens) return;
    let seed = Math.floor(Math.random() * 1e6), kind = pick(p.who, Math.random()), again = null;
    // 知りあいに、また会う
    if (Math.random() < 0.1 && this.known) { const a = this.known(d.id).filter(q => !this.list.some(n => n.seed === q.seed)); if (a.length) { again = a[Math.floor(Math.random() * a.length)]; seed = again.seed; } }
    if (slot === 3 && (kind === 'kid' || kind === 'elder' || kind === 'student')) kind = Math.random() < 0.6 ? 'office' : 'casual';
    if (slot === 0 && kind === 'tourist' && Math.random() < 0.6) kind = 'office';
    if (lm && Math.random() < 0.5) kind = 'tourist';
    if (again) kind = again.kind;
    let n;
    roadNear(x, z, _r);
    if (pk && pk.kind !== 'palace' && pk.kind !== 'grave') {
      if (this.blocked(x, z, groundY(x, z)) || this.onCar(x, z) || this.wideAt(x, z, -1)) return;
      if (!again) { if (Math.random() < 0.25 && slot !== 3) kind = 'jogger'; else if (Math.random() < 0.3) kind = 'elder'; }
      n = this.make(kind, x, z, seed); if (!n) return; n.mode = 'free'; n.park = pk; n.yaw = Math.random() * 6.28;
    } else if (_r.o && _r.d < 70 && Math.random() < 0.6) {
      const o = _r.o, side = Math.random() < 0.5 ? 1 : -1, lat = o.half + 0.9 + Math.random() * (o.walk - 1.6);
      n = this.make(kind, x, z, seed); if (!n) return; n.mode = 'road'; n.road = o; n.s = _r.s; n.side = side; n.lat = lat; n.dir = Math.random() < 0.5 ? 1 : -1;
      this.placeRoad(n); if (isWater(n.x, n.z)) { this.kill(n); return; }
    } else {
      if (lm || pk) return;
      // 実際の細い道の端に乗せる
      streetNear(x, z, _s, 6); if (_s.i < 0 || _s.e > 30 || streets.k[_s.i] === 6 && Math.random() < 0.6) return; const at = streetsAt(_s.px, _s.pz, -1, 0.5, 6), q = at.indexOf(_s.i); if (q < 0) return;
      roadNear(_s.px, _s.pz, _r); if (_r.o && _r.d < _r.o.half + 0.5) return;
      n = this.make(kind, _s.px, _s.pz, seed); if (!n) return; n.mode = 'street'; n.st = _s.i; n.s = at[q + 1]; n.len = streetLen(_s.i); n.side = Math.random() < 0.5 ? 1 : -1; n.dir = Math.random() < 0.5 ? 1 : -1; n.lj = Math.random(); n.chk = 0; this.placeStreet(n);
      if (isWater(n.x, n.z) || this.blocked(n.x, n.z, groundY(n.x, n.z)) || this.wideAt(n.x, n.z, -1, 0.2)) { this.kill(n); return; }
    }
    if (!first) { // 目の前に急に出ないように
      const ddx = n.x - px, ddz = n.z - pz, dd = Math.hypot(ddx, ddz), f = (ddx * Math.sin(camYaw) + ddz * Math.cos(camYaw)) / (dd || 1);
      if (dd < 30 || (f > 0.5 && dd < 60)) { this.kill(n); return; }
    }
    n.y = groundY(n.x, n.z);
    // 二人づれ・親子
    if (Math.random() < 0.22 && n.mode !== 'free' && kind !== 'jogger' && kind !== 'police') { const k2 = kind === 'casual' && Math.random() < 0.35 && slot !== 3 ? 'kid' : kind; const m = this.make(k2, n.x, n.z, seed + 7); if (m) { m.mode = 'pair'; m.lead = n; m.off = 0.62; m.sp = n.sp; n.sp = m.sp = Math.min(n.sp, m.K.sp) * 0.9; n.mate = m; } }
  }
  // ───── 歩く人の交通ルール ─────
  /** 歩道の幅（細い車道）。world.js の描きかたと同じ */
  walkW(i) { return streets.k[i] <= 2 && streets.w[i] > 9 ? Math.min(3.2, streets.w[i] * 0.17) : 0; }
  /** 道のどこを歩くか（中心からの距離）。歩道があれば歩道の中、なければ白線の外側。歩行者の道だけ、まん中も歩く */
  latOf(n) { const i = n.st, k = streets.k[i], w = streets.w[i] / 2, q = this.walkW(i); return (k >= 5 ? (n.lj * 1.6 - 0.8) * w * 0.7 : q ? w - q * (0.25 + n.lj * 0.5) : Math.max(0.3, w - 0.4 - n.lj * Math.min(0.5, w * 0.2))) * n.side; }
  /** 道をうつるときは、いまいる所に近い側へ（車道をななめに横切らない） */
  sideNear(n) { const o = streetAt(n.st, n.s, _P); n.side = (n.x - o.x) * -o.dz + (n.z - o.z) * o.dx >= 0 ? 1 : -1; }
  /** 車道のまん中寄りにいるか（幹線道路） */
  onCar(x, z) { roadNear(x, z, _r); return !!_r.o && !_r.o.noCar && _r.d < _r.o.half - 0.15; }
  /** (x,z) が、広い通り（車道の幅が7m以上）の車道の上か。except: いま歩いている道 */
  wideAt(x, z, except, pad = 0) {
    const l = streetsAt(x, z, except, 11, 3); for (let a = 0; a < l.length; a += 2) { const j = l[a], h = streets.w[j] / 2 - this.walkW(j); if (h < 3.4) continue; const o = streetAt(j, l[a + 1], _Q), d = Math.hypot(x - o.x, z - o.z); if (d < h - pad) { _w.j = j; _w.s = l[a + 1]; _w.d = d; _w.h = h; _w.dx = o.dx; _w.dz = o.dz; return _w; } }
    return null;
  }
  /** 近くの横断歩道のうち、道 j をわたるもの。[手前の歩道, 向こうの歩道] を返す */
  zebra(j, x, z, R) {
    const M = this.zeb; if (!M) return null; let b = null, bd = R, sg = null; const cx = Math.floor(x / 128), cz = Math.floor(z / 128);
    for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (const q of M.get((cx + a) * 4096 + cz + c) || []) { const d = Math.hypot(q[0] - x, q[1] - z); if (d >= bd) continue; const l = streetsAt(q[0], q[1], -1, 3, 3), k = l.indexOf(j); if (k < 0 || k % 2) continue; bd = d; b = l[k + 1]; sg = q.sg; }
    if (b === null || sg && !walkGreen(sg, this.now || 0, streets.w[j] / 1.2 * 0.7)) return null; const o = streetAt(j, b, {}), w = streets.w[j] / 2 - (this.walkW(j) ? this.walkW(j) * 0.45 : 0.25), side = (x - o.x) * -o.dz + (z - o.z) * o.dx >= 0 ? 1 : -1, off = Math.random() * 2 - 1; return { j, s: b, P: [side, -side].map(e => [o.x - o.dz * w * e + o.dx * off, o.z + o.dx * w * e + o.dz * off]) };
  }
  /** 細い道の人が、広い通りの車道へ出そうになったら: 近くの横断歩道へ回るか、その通りの歩道を歩く */
  streetRule(n) {
    const e = 0.9, x = n.x + Math.sin(n.tyaw) * e, z = n.z + Math.cos(n.tyaw) * e, W = this.wideAt(x, z, -1); if (!W) return;
    const j = W.j, s = W.s, own = j === n.st, Z = !own && Math.random() < 0.6 && (n.zT || 0) < this.t ? this.zebra(j, n.x, n.z, 16) : null; if (Z) { n.go = Z.P; n.gj = Z; n.goW = -1; n.zT = this.t + 25; return; }
    n.st = j; n.s = s; n.len = streetLen(j); this.sideNear(n); if (!own && Math.random() < 0.5) n.dir = -n.dir; }
  /** 幹線道路の歩道を行く人: 交差点では、縁石の手前で止まり、青になってから横断歩道をわたる。true なら待つ */
  crossRule(n) {
    const o = n.road; if (n.xing) { const X = n.xing, ds = (n.s - X.s) * n.dir; if (ds > X.w || ds < -X.w - 4) n.xing = null; else return false; }
    if (o.cross) for (const cr of o.cross) { const ds = (cr.s - n.s) * n.dir; if (ds < -30 || ds > 40) continue; const ot = cr.isA ? cr.c.b : cr.c.a, R = ot.road; if (R.noCar) continue; pathAt(R.path, ot.s, _Q); pathAt(o.path, cr.s, _P);
      const sn = Math.abs(_P.dx * _Q.dz - _P.dz * _Q.dx) || 1, off = -_P.dz * n.lat * n.side * -_Q.dz + _P.dx * n.lat * n.side * _Q.dx, c0 = ((_P.dx * -_Q.dz + _P.dz * _Q.dx) > 0 ? -1 : 1) * off / sn, w = (R.half + 0.5) / sn, u = n.s - cr.s - c0; // u: わたる道の中心から、自分の道にそって測った位置
      if (u * n.dir > -w - 0.9 && u * n.dir < -w + 0.6) { const need = w * 2 / Math.max(0.6, n.sp * 1.15), t = this.now || 0; if (isGreen(cr.c, cr.isA, t) && isGreen(cr.c, cr.isA, t + Math.min(9, need * 0.6))) { n.xing = { s: cr.s + c0, w }; return false; } return true; }
      if (Math.abs(u) < w) { n.xing = { s: cr.s + c0, w }; return false; } }
    // 信号のない所で、ほかの幹線道路にぶつかったら、ひき返す
    const q = pathAt(o.path, Math.max(2, Math.min(o.path.len - 2, n.s + n.dir * 1.2)), _P), x = q.x - q.dz * n.lat * n.side, z = q.z + q.dx * n.lat * n.side; if (roadNear(x, z, _r).o !== o && _r.o && !_r.o.noCar && _r.d < _r.o.half - 0.1 && this.t - (n.back || -9) > 3) { n.dir = -n.dir; n.back = this.t; }
    return false;
  }
  placeRoad(n) { pathAt(n.road.path, n.s, _P); n.x = _P.x - _P.dz * n.lat * n.side; n.z = _P.z + _P.dx * n.lat * n.side; n.tyaw = Math.atan2(_P.dx * n.dir, _P.dz * n.dir); }
  placeStreet(n) { const o = streetAt(n.st, n.s, _P), lat = this.latOf(n); n.x = o.x - o.dz * lat; n.z = o.z + o.dx * lat; n.tyaw = Math.atan2(o.dx * n.dir, o.dz * n.dir); }
  gridYaw(n) { const d = n.d, ax = n.along === 0 ? d.cos : -d.sin, az = n.along === 0 ? d.sin : d.cos; n.tyaw = Math.atan2(ax * n.dir, az * n.dir); }
  // ───── ぶつからないように ─────
  /** 人どうし・小物・車・くまを、よける。ex, ez は道の上の位置からのずれ */
  apart(dt, px, pz, py) {
    const L = this.list, N = L.length, G = this.cells || (this.cells = new Map()); G.clear(); const key = (a, b) => a * 8191 + b;
    for (const n of L) { if (n.hide || n.sit) continue; const k = key(Math.floor(n.x / 2), Math.floor(n.z / 2)); let a = G.get(k); if (!a) G.set(k, a = []); a.push(n); }
    for (let i = 0; i < N; i++) {
      const n = L[i]; if (n.hide || n.sit || n.mode === 'cast' && n.rider) continue; const pd = Math.hypot(n.x - px, n.z - pz); if (pd > 60) { n.ex *= 1 - Math.min(1, dt); n.ez *= 1 - Math.min(1, dt); continue; }
      const mv = n.mode !== 'cast' && n.mode !== 'extra' || n.mode === 'extra', r = 0.21 * (n.wide || 1), fx = Math.sin(n.tyaw), fz = Math.cos(n.tyaw), walk = n.state === 'walk' && n.cur > 0.1; let ax = 0, az = 0, hx = 0, hz = 0;
      const see = (ox, oz, R, face) => { const dx = n.x - ox, dz = n.z - oz, d = Math.hypot(dx, dz) || 0.01, need = r + R; if (d < need) { hx += dx / d * (need - d); hz += dz / d * (need - d); }
        if (!walk) return; const ah = -(dx * fx + dz * fz), lat = -(dx * fz - dz * fx); if (ah > 0 && ah < 1.7 && Math.abs(lat) < need + 0.12) { const s = Math.abs(lat) < 0.06 ? 1 : lat > 0 ? -1 : 1, k = (1 - ah / 1.7) * (need + 0.15 - Math.abs(lat)) * (face ? 3.4 : 2.4); ax += fz * s * k; az -= fx * s * k; if (ah < need + 0.1 && Math.abs(lat) < need * 0.7) n.hold = Math.max(n.hold, 0.12); } };
      const cx = Math.floor(n.x / 2), cz = Math.floor(n.z / 2);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const q = G.get(key(cx + a, cz + b)); if (q) for (const o of q) { if (o === n || Math.abs(o.y - n.y) > 1.5 || n.lead === o && o.lead !== n && Math.hypot(o.x - n.x, o.z - n.z) > 0.45) continue; if (n.mate === o) continue; see(o.x, o.z, 0.21 * (o.wide || 1), 1); } }
      if (pd < 2.5 && Math.abs(py - n.y) < 1.4) { see(px, pz, 0.32, 1); if (this.bears) see(this.bears[1].x, this.bears[1].z, 0.32, 1); }
      if (n.mode !== 'cast' && this.props && pd < 40) this.props.near(n.x, n.z, 2, p => { const S = p.t.size; if (Math.min(Math.max(S[0], S[2]), S[1]) < 0.2 || Math.abs(p.y - n.y) > 1.6) return; see(p.x, p.z, p.t.r * 0.85); });
      if (n.mode !== 'cast' && pd < 40) { const q = collidersNear(n.x, n.z); if (q) for (const c of q) { if (c.prop || c.y1 < n.y + 0.4 || c.y0 > n.y + 1.5) continue; if (pushOut(c, n.x, n.z, r, _po)) { hx += _po.x; hz += _po.z; if (c.round && walk) { ax += fz * 0.6; az -= fx * 0.6; } } } }
      if (n.mode === 'cast') continue; // 動かない人は、相手がよける
      const back = 1 - Math.min(1, dt * (Math.abs(ax) + Math.abs(az) > 0.01 ? 0.15 : 0.7)); n.ex *= back; n.ez *= back; const m = Math.hypot(hx, hz), q = m > 0 ? Math.min(1, dt * 2.6 / m) : 0; // 重なりは、歩く速さくらいで離れる
      const sm = Math.min(1, 1.2 / (Math.hypot(ax, az) || 1)); n.ex += ax * sm * dt + hx * q; n.ez += az * sm * dt + hz * q; const e = Math.hypot(n.ex, n.ez); if (e > 1.6) { n.ex *= 1.6 / e; n.ez *= 1.6 / e; }
    }
  }
  /** くまが人にふれたら、くまのほうが止まる。ふれていれば true */
  /** 人の体の半径。歩幅・すわった足・ついたひざの分だけ、前後に長い */
  rad(n, dx, dz) { const d = Math.hypot(dx, dz) || 1, f = (dx * Math.sin(n.yaw) + dz * Math.cos(n.yaw)) / d, w = 0.2 * (n.wide || 1); return w + f * f * ((n.cr || 0) * 0.16 * (f > 0 ? 1 : 0.6) + (n.sit ? 0.28 * (f > 0 ? 1 : 0) : 0) + 0.16 * Math.min(1, n.cur || 0)); }
  touch(p, r) {
    let hit = false; for (const n of this.list) { if (n.hide) continue; const dx = p.x - n.x, dz = p.z - n.z; if (Math.abs(dx) > 1 || Math.abs(dz) > 1) continue; const R = r + this.rad(n, dx, dz); if (Math.abs(dx) >= R || Math.abs(dz) >= R || Math.abs(p.y - n.y) > 1.5) continue; const d = Math.hypot(dx, dz); if (d >= R) continue; const k = d > 1e-3 ? (R - d) / d : 0; p.x += d > 1e-3 ? dx * k : R; p.z += dz * k; hit = true; }
    return hit;
  }
  /** 運転中の車: 近づくと人がわきへよけ、間に合わなければ車が止まる */
  car(v, dt) {
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), s = v.v < 0 ? -1 : 1, sp = Math.abs(v.v), hw = v.T.W / 2 + 0.3, hl = v.T.L / 2; let k = 1, near = null;
    for (const n of this.list) { if (n.hide || n.sit) continue; const dx = n.x - v.x, dz = n.z - v.z, ah = (dx * fx + dz * fz) * s - hl, lat = dx * fz - dz * fx; if (Math.abs(lat) > hw || ah < -hl * 2 - 0.2 || ah > 1.2 + sp * 0.9 || Math.abs(n.y - v.y) > 2) continue;
      const q = lat > 0 ? 1 : -1, go = Math.min(hw - Math.abs(lat), dt * 3.2); if (n.mode !== 'cast') { n.ex += fz * q * go; n.ez -= fx * q * go; } // わきへ小走りによける
      if (ah > -0.5) { const stop = 0.6 + sp * sp / 26; if (ah < stop) { k = Math.min(k, ah < 0.35 ? 0 : Math.max(0, 1 - dt * 13 / Math.max(sp, 0.5))); if (ah < 1.5) near = n; } } }
    return k < 1 ? { k, near } : null;
  }
  // ───── 動かす ─────
  /** くまとカメラの間に立っている人。画面をふさぐので描かない */
  covers(n, px, pz) { const c = this.view; if (!c) return false; const a = this.aim; if (a && this.between(n, a.x, a.z, c)) return true; return this.between(n, px, pz, c); }
  /** カメラのすぐそばか、カメラと見る点のあいだに立っているか */
  between(n, px, pz, c) { if (Math.abs(n.x - c.x) < 0.52 && Math.abs(n.z - c.z) < 0.52 && c.y < n.y + 1.9) return true; const dx = px - c.x, dz = pz - c.z, l2 = dx * dx + dz * dz; if (l2 < 0.01) return false; const l = Math.sqrt(l2), t = ((n.x - c.x) * dx + (n.z - c.z) * dz) / l2; if (t * l < -0.3 || t * l > l - 0.45) return false; return Math.abs((n.x - c.x) * dz - (n.z - c.z) * dx) / l < 0.42 + 0.12 * (n.b.hide ? 1 : 0); }
  update(dt, ctx) {
    this.view = ctx.cover ? ctx.cam : null; this.bears = ctx.bears; this.aim = ctx.aim || null;
    const { px, pz, py, hour, rain, camYaw } = ctx; this.t += dt; if (Math.hypot(px - (this.ox ?? 1e9), pz - (this.oz ?? 1e9)) > 60) { ctx.first = true; this.spawnT = 0; } this.ox = px; this.oz = pz;
    // 人数の調整
    const d = districtAt(px, pz), p = PROFILES[d.profile] || PROFILES.mixed, want = Math.round(this.max * Math.min(1, 0.25 + p.npc[this.slot(hour)] * 0.9) * (rain ? 0.7 : 1));
    const hub = this.hold ? null : hubNear(px, pz, 45), hot = hub && p.npc[this.slot(hour)] > 0.12; this.now = this.now || 0;
    this.spawnT -= dt;
    if (hot && (this.hubT = (this.hubT || 0) - dt) <= 0) { this.hubT = 0.12; const m = Math.round(this.max * hub.n * (rain ? 0.7 : 1) * Math.min(1, p.npc[this.slot(hour)] + 0.35)); let c = 0; for (const n of this.list) if (n.mode === 'hub') c++; for (let k = 0; k < (ctx.first || !c ? m : 3) && c < m; k++) if (this.hubSpawn(hub, px, pz, camYaw, ctx.first || !c, this.now)) c++; }
    if (!this.hold && this.list.length < want && this.spawnT <= 0) { for (let k = 0; k < (ctx.first ? 400 : 6); k++) { if (this.list.length >= want) break; this.trySpawn(px, pz, camYaw, hour, rain, ctx.first); } this.spawnT = 0.15; }
    if (this.scare > 0) this.scare -= dt;
    this.apart(dt, px, pz, py);
    const L = this.list.slice(); // とちゅうで何人か消えても、くずれないように写しを回す
    for (let k = L.length - 1; k >= 0; k--) {
      const n = L[k]; if (n.dead) continue;
      const dx = n.x - px, dz = n.z - pz, dist = Math.hypot(dx, dz);
      if (n.mode === 'cast') { n.state = 'cast'; n.cur = 0; n.x += (n.hx - n.x) * Math.min(1, dt * 3); n.z += (n.hz - n.z) * Math.min(1, dt * 3); if (n.look && dist > 6) n.look = 0; n.tyaw = n.fix !== undefined ? n.fix : dist < 5 ? Math.atan2(px - n.x, pz - n.z) : n.home + Math.sin(this.t * 0.25 + n.ph) * 0.5; }
      if (n.mode === 'extra') { if (n.state === 'walk') { n.z += n.dir * n.cur * dt; n.x += (n.lane + Math.sin(n.z * 0.2 + n.ph * 0) * 0.5 - n.x) * Math.min(1, dt); n.tyaw = n.dir > 0 ? 0 : Math.PI; if (n.z > n.z1) { n.dir = -1; if (n.run) n.z = n.z0; } if (n.z < n.z0) { n.dir = 1; } if (n.run) n.dir = 1; } }
      if (n.mode === 'cast') n.ex = n.ez = n.qx = n.qz = 0;
      const tk = this.kept(n);
      if (!tk && dist > 125 && n.mode !== 'police' && n.mode !== 'cast' && n.mode !== 'extra') { if (n.mate) this.kill(n.mate); if (n.mode !== 'pair') this.kill(n); else if (n.lead.dead) this.kill(n); continue; }
      // 話しているあいだは、本人も、つれの人も、そこに立って、くまの顔を見る
      const T = this.talker; if (tk) { if (n.state === 'walk') n.state = 'stand'; n.wait = Math.max(n.wait || 0, 1.5); n.look = 1; n.cur *= Math.exp(-dt * 9); n.bump = Math.max(n.bump, 0.2); n.said = 1; } else if (n.said) { n.said = 0; if (n.mode !== 'cast') n.wait = Math.min(n.wait || 0, 1.5); }
      { const w = n === T && !n.sit && !n.rider && n.kind !== 'kid' && !this.noKneel ? 1 : 0; n.cr = (n.cr || 0) + Math.max(-dt * 1.7, Math.min(dt * 1.5, w - (n.cr || 0))); }
      let target = n.state === 'walk' ? n.sp : 0;
      // くまに気づく・ぶつかる
      const nearBear = !tk && dist < 0.5 * n.wide && Math.abs(py - n.y) < 1.4;
      if (nearBear && n.bump <= 0) { n.bump = 1.4; n.lean = 0.15; n.state = 'stand'; n.wait = 1.2; n.look = 1; if (ctx.speed > 3) { this.speak(n, pick(LINES.bump, Math.random())); Sound.voice(n.seed % 997 / 997, n.x, n.y + 1.5, n.z, 'surprised'); ctx.onBump && ctx.onBump(n); } }
      if (n.bump > 0) n.bump -= dt;
      n.lean *= Math.exp(-dt * 3);
      if (dist < 4.5 && n.say <= 0 && !this.hold && n.state === 'walk' && Math.random() < dt * 0.22 && n.kind !== 'jogger') { // ひとこと
        n.say = 14 + Math.random() * 20; this.speak(n, this.lineFor(n, hour, rain)); Sound.voice(n.seed % 997 / 997, n.x, n.y + 1.5, n.z, 'talk');
        if (Math.random() < 0.5) { n.state = 'stand'; n.wait = 2.2; n.look = 1; }
      }
      if (n.say > 0) n.say -= dt;
      if (n.hold > 0) { n.hold -= dt; target = 0; } // 前がふさがっているあいだは、待つ
      n.x -= n.qx; n.z -= n.qz; const bx = n.x, bz = n.z; // よけた分をいったん戻して、道の上の位置から動かす
      if (n.state === 'stand') { n.wait -= dt; if (n.wait <= 0) { n.state = 'walk'; n.look = 0; } }
      else if (n.state === 'walk' && n.mode !== 'pair' && n.mode !== 'police' && n.kind !== 'jogger' && !n.xing && !n.waitS && !n.go && n.mode !== 'hub' && Math.random() < dt * 0.02) { n.state = 'stand'; n.wait = 3 + Math.random() * 8; n.look = 0; n.tyaw += (Math.random() < 0.5 ? 1 : -1) * 1.57; } // 立ち止まって店をのぞく
      if (n.mode === 'road' && n.state === 'walk' && !tk && this.crossRule(n)) { target = 0; n.waitS = 1; } else { n.waitS = 0; if (n.xing) target *= 1.15; }
      if (n.go && n.goW > 0) { n.goW -= dt; target = 0; } // 横断歩道の手前で、左右をたしかめる
      n.cur += (target - n.cur) * Math.min(1, dt * 5);
      const step = n.cur * dt;
      if (n.mode === 'road') {
        n.s += step * n.dir; const len = n.road.path.len;
        if (n.s < 4 || n.s > len - 4) { n.dir = -n.dir; n.s = Math.max(4, Math.min(len - 4, n.s)); }
        if (n.state === 'walk') this.placeRoad(n);
      } else if (n.mode === 'street') {
        if (n.go) { // 横断歩道をわたる: 手前の歩道 → 向こうの歩道
          const g = n.go[0], dx = g[0] - n.x, dz = g[1] - n.z, d = Math.hypot(dx, dz), m = Math.min(d, step * (n.go.length === 1 ? 1.15 : 1)); if (d > 0.05) { n.x += dx / d * m; n.z += dz / d * m; if (!tk && n.state === 'walk') n.tyaw = Math.atan2(dx, dz); }
          if (d < 0.12) { n.go.shift(); if (n.go.length) { n.goW = 0.8 + Math.random() * 2; n.tyaw = Math.atan2(n.go[0][0] - n.x, n.go[0][1] - n.z); } else { n.go = null; n.st = n.gj.j; n.s = n.gj.s; n.len = streetLen(n.st); this.sideNear(n); n.dir = Math.random() < 0.5 ? 1 : -1; } }
        } else if (n.state === 'walk') {
          const ox = n.x, oz = n.z; n.s += step * n.dir;
          if (n.s < 0 || n.s > n.len) { // 道のおわり: つながっている別の道へ
            const o = streetAt(n.st, n.s < 0 ? 0 : n.len, _P), l = streetsAt(o.x, o.z, n.st); if (l.length) { const j = (Math.random() * (l.length / 2) | 0) * 2; n.st = l[j]; n.s = l[j + 1]; n.len = streetLen(n.st); n.dir = n.s < 1 ? 1 : n.s > n.len - 1 ? -1 : Math.random() < 0.5 ? 1 : -1; this.sideNear(n); } else { n.dir = -n.dir; n.s = Math.max(0, Math.min(n.len, n.s)); }
          } else if (Math.random() < dt * 0.04) { const o = streetAt(n.st, n.s, _P), l = streetsAt(o.x, o.z, n.st, 1); if (l.length) { const j = (Math.random() * (l.length / 2) | 0) * 2; n.st = l[j]; n.s = l[j + 1]; n.len = streetLen(n.st); n.dir = n.s < 1 ? 1 : n.s > n.len - 1 ? -1 : Math.random() < 0.5 ? 1 : -1; this.sideNear(n); } }
          this.placeStreet(n); const tx = n.x, tz = n.z, d = Math.hypot(tx - ox, tz - oz), m = Math.max(step * 1.5, 0.02); if (d > m && d < 12) { n.x = ox + (tx - ox) / d * m; n.z = oz + (tz - oz) / d * m; if (d > 0.6) n.tyaw = Math.atan2(tx - ox, tz - oz); } // 道をうつるときも、歩いて寄る
          n.chk -= dt; if (n.chk <= 0) { n.chk = 0.35; if (dist < 110) this.streetRule(n); if (dist < 110 && !n.go && (n.zT || 0) < this.t && this.walkW(n.st) && Math.random() < 0.12) { const Z = this.zebra(n.st, n.x, n.z, streets.w[n.st] / 2 + 1); if (Z) { n.go = Z.P; n.gj = Z; n.goW = -1; n.zT = this.t + 40; } } { const fx = n.x + Math.sin(n.tyaw) * 1.1, fz = n.z + Math.cos(n.tyaw) * 1.1; roadNear(fx, fz, _r); const o = _r.o; // 幹線道路に出たら、横切らずに、その歩道を歩く
            if (o && !o.noCar && _r.d < o.half + 1.2) { const s0 = _r.s, d = _r.d; pathAt(o.path, s0, _P); n.mode = 'road'; n.road = o; n.s = s0; n.side = (n.x - _P.x) * -_P.dz + (n.z - _P.z) * _P.dx >= 0 ? 1 : -1; n.lat = o.half + 0.9 + n.lj * (o.walk - 1.6); n.dir = Math.random() < 0.5 ? 1 : -1; n.xing = null; } }
          if (n.mode === 'street' && !n.go && this.blocked(n.x, n.z, n.y)) { n.lj = Math.random(); if ((n.hit = (n.hit || 0) + 1) > 3) { n.hit = 0; n.dir = -n.dir; } } }
        }
      } else if (n.mode === 'hub') {
        if (!tk && n.state === 'walk') { if (!hubStep(n, n.hub, this.now || 0, step, dt, (x, z) => this.blocked(x, z, groundY(x, z)))) n.cur *= Math.exp(-dt * 8); }
      } else if (n.mode === 'free') {
        if (n.state === 'walk') {
          n.tyaw += (hash2(n.seed, Math.floor(this.t * 0.5), 5) - 0.5) * dt * 1.2;
          const fx = n.x + Math.sin(n.tyaw) * (step + 1.2), fz = n.z + Math.cos(n.tyaw) * (step + 1.2);
          if (parkAt(fx, fz) !== n.park || isWater(fx, fz) || this.blocked(fx, fz, n.y) || dist < 110 && (this.onCar(fx, fz) || this.wideAt(fx, fz, -1))) n.tyaw = Math.atan2(n.park.x - n.x, n.park.z - n.z) + (Math.random() - 0.5) * 1.6;
          else { n.x += Math.sin(n.tyaw) * step; n.z += Math.cos(n.tyaw) * step; }
        }
      } else if (n.mode === 'pair') {
        const l = n.lead; if (l.dead && !tk) { this.kill(n); continue; }
        if (!tk) { const tx = l.x + Math.cos(l.yaw) * n.off, tz = l.z - Math.sin(l.yaw) * n.off;
        n.x += (tx - n.x) * Math.min(1, dt * 6); n.z += (tz - n.z) * Math.min(1, dt * 6); n.tyaw = l.tyaw; n.cur = l.cur; n.state = l.state;
        if (l.state === 'stand' && !l.look) n.tyaw = Math.atan2(l.x - n.x, l.z - n.z); } // 立ち話
      } else if (n.mode === 'police' && !tk) {
        const tx = px - n.x, tz = pz - n.z, td = Math.hypot(tx, tz);
        n.tyaw = Math.atan2(tx, tz);
        if (td > 1.6) { n.cur = Math.min(3.2, td); n.x += tx / td * n.cur * dt; n.z += tz / td * n.cur * dt; n.state = 'walk'; }
        else { n.cur = 0; if (!n.told) { n.told = true; ctx.onPolice && ctx.onPolice(n); } n.wait2 = (n.wait2 || 0) + dt; if (n.wait2 > 6) { n.mode = 'free'; n.park = null; this.kill(n); continue; } }
        if (td > 90) { this.kill(n); continue; }
      }
      if (n.mode === 'road' || n.mode === 'pair') { const mx = n.x - bx, mz = n.z - bz, d = Math.hypot(mx, mz), m = n.mode === 'pair' ? Math.max(3, n.cur * 1.7) * dt : Math.max(n.cur * 1.6 * dt, 0.02); if (d > m && d < 12) { n.x = bx + mx / d * m; n.z = bz + mz / d * m; } } // 道の角でも、歩く速さで回る
      { const vx = (n.ex - n.qx) / Math.max(dt, 1e-3), vz = (n.ez - n.qz) / Math.max(dt, 1e-3), sd = vx * Math.cos(n.tyaw) - vz * Math.sin(n.tyaw); n.sd += ((n.state === 'walk' && n.cur > 0.2 ? Math.max(-0.7, Math.min(0.7, sd / Math.max(0.8, n.cur) * 0.8)) : 0) - n.sd) * Math.min(1, dt * 5); if ((n.mode === 'road' || n.mode === 'pair') && dist < 90 && !n.xing && !(n.lead && (n.lead.xing || n.lead.go)) && Math.abs(n.ex) + Math.abs(n.ez) > 0.02 && this.onCar(n.x + n.ex, n.z + n.ez) && !this.onCar(n.x, n.z)) { n.ex *= 0.5; n.ez *= 0.5; if (this.onCar(n.x + n.ex, n.z + n.ez)) n.ex = n.ez = 0; n.hold = Math.max(n.hold || 0, 0.15); } // よけるときも、車道へはみ出さない
        n.x += n.ex; n.z += n.ez; n.qx = n.ex; n.qz = n.ez; }
      // くまと重ならない: 歩いている人は、体ひとつぶん手前で止まり、わきへ寄る
      if (dist < 4 && ctx.bears && n.mode !== 'cast' && !n.sit && !n.hide) for (const b of ctx.bears) { if (Math.abs(b.y - n.y) > 1.3) continue; const ax = n.x - b.x, az = n.z - b.z, d = Math.hypot(ax, az), R = 0.17 + this.rad(n, -ax, -az); if (d >= R || d < 1e-4) continue; const mx = ax / d * (R - d), mz = az / d * (R - d); n.hold = Math.max(n.hold || 0, 0.35); if (this.blocked(n.x + mx, n.z + mz, n.y) || isWater(n.x + mx, n.z + mz)) continue; n.x += mx; n.z += mz; n.ex += mx; n.ez += mz; n.qx += mx; n.qz += mz; }
      if (n.look) n.tyaw = Math.atan2(px - n.x, pz - n.z);
      // おどろいて逃げる（物がこわれた・車が来た）
      if (this.scare > 0 && dist < 9 && n.mode !== 'police') { n.lean = Math.max(n.lean, 0.3); }
      let dy = n.tyaw + (n.look ? 0 : n.sd) - n.yaw; while (dy > Math.PI) dy -= 6.2832; while (dy < -Math.PI) dy += 6.2832; n.yaw += dy * Math.min(1, dt * 7);
      if (!tk && n.fy === undefined && isWater(n.x, n.z)) { n.x -= n.ex; n.z -= n.ez; n.ex = n.ez = n.qx = n.qz = 0; if (n.mode === 'pair') { n.x = n.lead.x; n.z = n.lead.z; } if (isWater(n.x, n.z)) { if (n.mate) this.kill(n.mate); this.kill(n); continue; } } // 水の上へは出ない
      n.y = n.fy ?? groundY(n.x, n.z);
      n.ph += dt * this.crowd.cadence(n.b, n.ph, n.cur, n.kind === 'jogger' || n.run || n.cur > 2.4);
      n.b.x = n.x; n.b.y = n.y; n.b.z = n.z; n.skip = !n.skip; if (dist < 45 || (dist < 130 && n.skip) || !n.posed) { n.posed = 1; this.write(n, dt, px, pz, dist, py); }
    }
    this.crowd.flush(ctx.cam);
  }
  lineFor(n, hour, rain) {
    const r = Math.random();
    { const q = Math.random() < 0.16 && n.kind !== 'police' && rumor(G.cases, Math.random(), Math.random()); if (q) return q; } // 解決した事件の、その後のうわさ
    if (rain && r < 0.25) return pick(LINES.rain, Math.random());
    if (r < 0.45) return pick(LINES.any, Math.random());
    if (hour < 9 && r < 0.6) return pick(LINES.morning, Math.random());
    if ((hour > 21 || hour < 4) && r < 0.7) return pick(LINES.night, Math.random());
    const k = n.kind === 'jogger' ? 'casual' : n.kind === 'police' ? 'guard' : n.kind;
    return pick(LINES[k] || LINES.any, Math.random());
  }
  speak(n, text) { if (this.onSay) this.onSay(n, text); }
  angry(x, z) { // 近くの人がおこる
    this.scare = 2; let who = null, bd = 16;
    for (const n of this.list) { const d = Math.hypot(n.x - x, n.z - z); if (d < bd) { bd = d; who = n; } }
    if (who) { who.state = 'stand'; who.wait = 2.5; who.look = 1; this.speak(who, pick(LINES.angry, Math.random())); Sound.voice(who.seed % 997 / 997, who.x, who.y + 1.5, who.z, 'angry'); }
    return who;
  }
  callPolice(px, pz) {
    if (this.list.some(n => n.mode === 'police')) return;
    const a = Math.random() * 6.28, x = px + Math.sin(a) * 26, z = pz + Math.cos(a) * 26; if (isWater(x, z)) return;
    const n = this.make('police', x, z, 4242); if (n) { n.mode = 'police'; n.tyaw = 0; }
    return n;
  }
  nearest(x, z, r) { let best = null, bd = r; for (const n of this.list) { const d = Math.hypot(n.x - x, n.z - z); if (d < bd) { bd = d; best = n; } } return best; }
  talk(n, px, pz, text) { n.state = 'stand'; n.wait = 4; n.look = 1; n.say = 20; this.speak(n, text); Sound.voice(n.seed % 997 / 997, n.x, n.y + 1.5, n.z, 'talk'); }
  // ───── 体を動かす ─────
  write(n, dt, px, pz, dist, py) {
    const s = n.S, t = this.t, say = this.speaker === n || n.say > 12 && dist < 8 ? 1 : 0, e = Math.min(1, dt * 4);
    n.tk += (say - n.tk) * e; const tb = dist < 7 && (n.look || n.mode === 'cast' || dist < 3) && (n.kind !== 'jogger' || n === this.talker); let a = tb && !n.rider ? Math.atan2(px - n.x, pz - n.z) - n.yaw : Math.sin(t * 0.33 + n.seed) * 0.35 * (n.cur < 0.3 ? 1 : 0.4); while (a > Math.PI) a -= 6.2832; while (a < -Math.PI) a += 6.2832; if (Math.abs(a) > 1.7) a = 0;
    n.hl += (Math.max(-1.05, Math.min(1.05, a)) - n.hl) * Math.min(1, dt * 5); n.bw += ((n.bow ? 0.6 : 0) - n.bw) * e;
    n.b.hide = !!n.hide || (dist < 15 && !this.kept(n) && !(this.talker && n.mode === 'cast') && this.covers(n, px, pz)); s.x = n.x; s.y = n.y; s.z = n.z; s.yaw = n.yaw; s.ph = n.ph; s.v = n.cur; s.run = n.kind === 'jogger' || n.run || n.cur > 2.4; s.lean = n.lean * 0.6; s.look = n.hl; s.tilt = n.tk * Math.sin(t * 1.7 + n.seed) * 0.04; s.talk = n.tk; s.hunch = n.sad ? 0.1 : 0; s.bow = n.bw; s.idle = n.tk > 0.3 ? 0 : n.idle; s.sit = n.sit; s.wave = n.waveT > 0; if (n.waveT > 0) n.waveT -= dt;
    s.crouch = n.cr ? n.cr * n.cr * (3 - 2 * n.cr) : 0; s.hands = n.hands || null; s.over = n.over || 0; if (s.crouch > 0.2) s.idle = 0; if (n === this.talker && !n.sit) s.wave = false;
    s.nod = (n.idle === 1 && !tb && s.v < 0.3 ? 0.42 : 0) + (tb && dist < 5 ? Math.min(0.62, Math.atan2((n.b.hy || 1.5) - 0.4, Math.max(0.5, dist)) * 0.8) * (py !== undefined && py < n.y + 0.8 ? 1 : 0) : 0) + n.tk * Math.sin(t * 4.3) * 0.045 + (n.sad ? 0.16 : 0); s.mouth = n.tk * Math.max(0, Math.sin(t * 11 + n.seed) * 0.6 + Math.sin(t * 17.3) * 0.5); s.t = t + n.seed % 100;
    this.crowd.pose(n.b, s);
  }
}
