// 東京の名所を手続きで組み立てる。
// 向きの決まり: Site の a は「局所 x 軸が世界の (cos a, sin a) を向く」角度。局所 +z が正面。
// 当たり判定の rot も同じ向き。局所の ry は three.js と同じ（上から見て反時計回り）。
import * as THREE from 'three';
import { watchGroup } from './cull.js';
import { ll, LM, ROADS, WORLD, pathAt } from './geo.js';
import { hasStatue, statueRaw } from './statues.js';
import { drop, GeoBuilder, farFog, textCanvas, canvasTex, FONT, FONT_MIN } from './gfx.js';
import { hash2, SEATS, groundY, baseHeight, roadNear, waterEdge, waterY, railNear, expNear, rng, removeCollider, addPave, DECK, CLEAR } from './field.js';
import { streetNear, streets, buildingsIn, streetIdx, linesIn } from './real.js';
import { OWN, MOUTH } from './water.js';

/** 案内板の位置 {id,x,z}。buildLandmarks が埋める。 */
export const INFO_BOARDS = [];
/** 名所の木 {x,y,z,h,kind}。葉は world.js が街の木と同じ作りで描く */
export const LM_TREES = [];

const D = Math.PI / 180, TAU = Math.PI * 2;
const C = {
  verm: 0xb5392a, vermD: 0x8f2c22, wood: 0x8a6a45, woodD: 0x5a4330, woodL: 0xa98a5f, kawara: 0x3f4347, copper: 0x5f9484, granite: 0xb9b4a8, mono: 0x9c988e, monoL: 0xa6a297, monoD: 0x89857c, step: 0xb7b2a5, graniteD: 0x8d897f,
  brick: 0x8f4a36, plaster: 0xe8e4da, stone: 0x9a968c, stoneD: 0x6f6d68, gold: 0xc9a13b, black: 0x24211f, white: 0xf2f0ea, bronze: 0x6a6c58, iron: 0x2c2e30,
  concrete: 0xb0aba0, slate: 0x4a4f58, gravel: 0xb8b2a4, earth: 0x8a7a5e, grass: 0x6f8a4e, leaf: 0x4f7040, leafD: 0x3a5a36, water: 0x4a6b66, dark: 0x2a2420,
  red: 0xc8281e, orange: 0xd2552b, straw: 0xd8c79a, purple: 0x5a3a78, navy: 0x2a3a5a, steel: 0x8a9096, cream: 0xe3d8bd, asphalt: 0x4a4a4c, paper: 0xf3e6c0, skin: 0xe8c8a8,
};
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => x < a ? a : x > b ? b : x;
/** 色を明るさ k 倍にする */
function shade(c, k) { return (clamp(((c >> 16) & 255) * k, 0, 255) << 16) | (clamp(((c >> 8) & 255) * k, 0, 255) << 8) | clamp((c & 255) * k, 0, 255) | 0; }
/** 方位（北=0、時計回り、度）を向く Site の角度 */
const face = brg => (brg + 180) * D;
/** 世界の向き (fx,fz) を正面にする角度 */
const faceDir = (fx, fz) => Math.atan2(-fx, fz);

// ───────── 組み立ての状態 ─────────
let ST = null;
/** 作法の場所。gate=門や鳥居 hall=お参りする所。x,z と、外を向く向き (nx,nz) */
export const SACRED = [];
// 作った関数ごとの、宗教の施設（j=神社 t=寺）。それ以外の門やお堂では、作法をしない
const RITE = { sensoji: ['t', '浅草寺'], meijijingu: ['j', '明治神宮'], bentendo: ['t', '不忍池弁天堂'], kaneiji: ['t', '寛永寺'], kandaMyojin: ['j', '神田明神'], nezu: ['j', '根津神社'], zojoji: ['t', '増上寺'], sengakuji: ['t', '泉岳寺'], gokokuji: ['t', '護国寺'], yasukuni: ['j', '靖国神社'], tsukuda: ['j', '住吉神社'], ryogoku: ['t', '回向院'], fukagawa: ['j', '富岡八幡宮'], atago: ['j', '愛宕神社'], honganji: ['t', '築地本願寺'] };
function rite(S, k, o) { const R = ST && ST.fn && RITE[ST.fn]; if (!R) return; ST.rites.push({ k, id: ST.fn, jin: (o.jin ?? R[0]) === 'j', name: o.name || R[1], S, lx: o.lx || 0, lz: o.lz || 0, y: S.y + (o.y || 0), w: o.w, ...(o.more || {}) }); }
const GRID = { m: [16, 20], k: [16, 20], s: [16, 20], g: [8, 10], l: [16, 20], n: [16, 20], e: [16, 20], t: [6, 8] }; // 素材ごとの分け方
const UVK = { g: true, n: true, e: true };
const UBOX = new THREE.BoxGeometry(1, 1, 1), UCYL = new Map(), USPH = new Map();
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const zeroUV = arr => { arr.push(0, 0); };
function getB(key, uv) {
  let b = ST.b.get(key);
  if (!b) {
    b = new GeoBuilder(!!uv);
    if (uv) { const add = b.add; b.add = function (g, m, c, f) { return add.call(this, g, m, c, f || zeroUV); }; }
    ST.b.set(key, b);
  }
  return b;
}
function regionB(kind, x, z) {
  const g = GRID[kind];
  const i = clamp(Math.floor((x - WORLD.minX) / (WORLD.maxX - WORLD.minX) * g[0]), 0, g[0] - 1), j = clamp(Math.floor((z - WORLD.minZ) / (WORLD.maxZ - WORLD.minZ) * g[1]), 0, g[1] - 1);
  return getB(kind + ':' + i + '_' + j, UVK[kind]);
}

/** 局所座標で形を足す窓口 */
class LB {
  constructor(S, b) { this.S = S; this.b = b; }
  p(x, y, z) { const S = this.S; return [S.x + x * S.ca - z * S.sa, S.yy(x, y, z), S.z + x * S.sa + z * S.ca]; }
  box(w, h, d, x, y, z, col, ry = 0, rx = 0, rz = 0) { const S = this.S; this.b.box(w, h, d, S.wx(x, z), S.yy(x, y, z), S.wz(x, z), col, ry - S.a, rx, rz); return this; }
  cyl(rt, rb, h, x, y, z, col, seg = 10, rx = 0, ry = 0, rz = 0) { const S = this.S; this.b.cyl(rt, rb, h, S.wx(x, z), S.yy(x, y, z), S.wz(x, z), col, seg, rx, ry - S.a, rz); return this; }
  cone(r, h, x, y, z, col, seg = 8, rx = 0, ry = 0, rz = 0) { const S = this.S; this.b.cone(r, h, S.wx(x, z), S.yy(x, y, z), S.wz(x, z), col, seg, rx, ry - S.a, rz); return this; }
  blob(r, x, y, z, col, detail = 1, sx = 1, sy = 1, sz = 1, ry = 0) { const S = this.S; this.b.blob(r, S.wx(x, z), S.yy(x, y, z), S.wz(x, z), col, detail, sx, sy, sz, ry - S.a); return this; }
  sphere(r, x, y, z, col, seg = 10, sx = 1, sy = 1, sz = 1, ry = 0) {
    const S = this.S; let g = USPH.get(seg); if (!g) USPH.set(seg, g = new THREE.SphereGeometry(1, seg, Math.max(4, seg * 0.6 | 0)));
    _q.setFromEuler(_e.set(0, ry - S.a, 0)); _m4.compose(_v1.set(S.wx(x, z), S.yy(x, y, z), S.wz(x, z)), _q, _v2.set(r * sx, r * sy, r * sz));
    this.b.add(g, _m4, col); return this;
  }
  gable(w, h, d, x, y, z, col, ry = 0, wallCol = null) { const S = this.S; this.b.gable(w, h, d, S.wx(x, z), S.yy(x, y, z), S.wz(x, z), col, ry - S.a, wallCol); return this; }
  hip(w, h, d, x, y, z, col, ry = 0, top = 0.15) { const S = this.S; this.b.hip(w, h, d, S.wx(x, z), S.yy(x, y, z), S.wz(x, z), col, ry - S.a, top); return this; }
  quad(a, b, c, d, col, uv) { this.b.quad(this.p(a[0], a[1], a[2]), this.p(b[0], b[1], b[2]), this.p(c[0], c[1], c[2]), this.p(d[0], d[1], d[2]), col, uv); return this; }
  quad2(a, b, c, d, col, uv) { return this.quad(a, b, c, d, col, uv).quad(b, a, d, c, col, uv); }
  tri(a, b, c, col) { return this.quad(a, b, c, c, col); }
  /** 2 点を結ぶ角材。t は水平方向の太さ、t2 は縦方向の太さ。 */
  strut(x0, y0, z0, x1, y1, z1, t, col, t2 = t, geo = UBOX) {
    const a = this.p(x0, y0, z0), b = this.p(x1, y1, z1);
    _v1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = _v1.length(); if (len < 1e-4) return this;
    _v1.multiplyScalar(1 / len); if (Math.abs(_v1.y) > 0.9995) _v2.set(1, 0, 0); else _v2.set(_v1.z, 0, -_v1.x).normalize();
    _v3.crossVectors(_v2, _v1); _m4.makeBasis(_v2, _v1, _v3).scale(_v4.set(t, len, t2)).setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    if (geo === UBOX && !this.b.uv) { this.b.slab(t, len, t2, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, col, _v2, _v1, _v3); return this; }
    this.b.add(geo, _m4, col); return this;
  }
  /** 2 点を結ぶ丸棒 */
  tube(x0, y0, z0, x1, y1, z1, r, col, seg = 8, rTop = r) {
    const k = seg + '_' + (rTop / r).toFixed(3); let g = UCYL.get(k); if (!g) UCYL.set(k, g = new THREE.CylinderGeometry(rTop / r, 1, 1, seg));
    return this.strut(x0, y0, z0, x1, y1, z1, r, col, r, g);
  }
}

/** 名所ひとつ分の座標系 */
class Site {
  constructor(x, z, a = 0, y = null, ov = null) { if (ST && !ST.first) ST.first = this; this.x = x; this.z = z; this.a = a; this.ca = Math.cos(a); this.sa = Math.sin(a); this.y = y === null ? groundY(x, z) : y; this.ov = ov; this._lb = {}; }
  lb(k) { return this._lb[k] || (this._lb[k] = new LB(this, (this.ov && this.ov[k]) || regionB(k, this.x, this.z))); }
  get m() { return this.lb('m'); } get s() { return this.lb('s'); } get g() { return this.lb('g'); } get l() { return this.lb('l'); }
  wx(lx, lz) { return this.x + lx * this.ca - lz * this.sa; }
  wz(lx, lz) { return this.z + lx * this.sa + lz * this.ca; }
  /** 高さ。hz があれば、その場所の路面の高低にそわせる（傾いた橋） */
  yy(x, y, z) { return this.y + y + (this.hz ? this.hz(x, z) : 0); }
  /** 局所の点の地面の高さ（基準面からの差） */
  gl(lx, lz) { return groundY(this.wx(lx, lz), this.wz(lx, lz)) - this.y; }
  /** 子の座標系（高さは親のまま） */
  at(lx, lz, ry = 0, dy = 0) { const T = new Site(this.wx(lx, lz), this.wz(lx, lz), this.a - ry, this.yy(lx, dy, lz), this.ov); T.flat = this.flat; if (this.hz && !ry) { const h = this.hz(lx, lz); T.hz = (x, z) => this.hz(lx + x, lz + z) - h; } return T; }
  /** 子の座標系（その場所の地面に置く） */
  on(lx, lz, ry = 0) { return this.flat ? this.at(lx, lz, ry) : new Site(this.wx(lx, lz), this.wz(lx, lz), this.a - ry, null, this.ov); } // flat: 台の上では地面に合わせない
  col(lx, lz, hw, hd, y0, y1, mat = 'stone', ry = 0) { ST.addCollider({ x: this.wx(lx, lz), z: this.wz(lx, lz), hw, hd, rot: this.a - ry, y0: this.yy(lx, y0, lz), y1: this.yy(lx, y1, lz), mat }); }
  colR(lx, lz, r, y0, y1, mat = 'stone') { ST.addCollider({ x: this.wx(lx, lz), z: this.wz(lx, lz), hw: r, hd: 0, round: true, y0: this.y + y0, y1: this.y + y1, mat }); }
  /** 文字の板。中心 (x,y,z)、正面は局所 +z を ry だけ回した向き */
  sign(text, x, y, z, w, h, ry = 0, o = {}) {
    const uv = signUV(text, w, h, o), c = Math.cos(ry), s = Math.sin(ry), hw = w / 2, hh = h / 2;
    const L = this.lb(o.neon ? 'e' : 'n'), tilt = o.tilt || 0; // tilt: 上を奥へ倒す
    const P = (u, v) => [x + u * c - v * tilt * s, y + v, z - u * s - v * tilt * c];
    L.quad(P(-hw, -hh), P(hw, -hh), P(hw, hh), P(-hw, hh), 0xffffff, uv);
    if (o.double) this.sign(text, x - (o.gap || 0) * s, y, z - (o.gap || 0) * c, w, h, ry + Math.PI, { ...o, double: false });
    return this;
  }
}

// ───────── 文字の画像（1 枚にまとめる） ─────────
const AT = 2048, ATH = 2048;
function atlasRect(pw, ph) {
  const A = ST.atlas; pw = Math.min(AT - 4, Math.ceil(pw)); ph = Math.ceil(ph);
  const cls = ph <= 32 ? 32 : ph <= 44 ? 44 : ph <= 64 ? 64 : ph <= 96 ? 96 : ph <= 128 ? 128 : ph <= 192 ? 192 : 256; ph = Math.min(ph, cls);
  let sh = A.shelves.find(s => s.h === cls && s.x + pw + 4 <= AT);
  if (!sh) { if (A.y + cls + 4 > ATH) { A.full = true; return { x: 0, y: 0, w: 8, h: 8 }; } sh = { h: cls, x: 2, y: A.y + 2 }; A.y += cls + 4; A.shelves.push(sh); }
  const r = { x: sh.x, y: sh.y, w: pw, h: ph }; sh.x += pw + 4; return r;
}
function drawText(g, r, text, o) {
  const bg = o.bg ?? '#efe6cf', fg = o.fg ?? '#2a2420', pad = o.pad ?? Math.max(3, r.h * 0.1), fam = o.min ? FONT_MIN : FONT, wt = o.weight ?? 'bold';
  g.fillStyle = bg; g.fillRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4);
  if (o.border) { g.strokeStyle = o.border; g.lineWidth = Math.max(2, r.h * 0.05); g.strokeRect(r.x + g.lineWidth / 2, r.y + g.lineWidth / 2, r.w - g.lineWidth, r.h - g.lineWidth); }
  if (o.draw) { g.save(); g.translate(r.x, r.y); o.draw(g, r.w, r.h); g.restore(); }
  if (!text) return;
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (o.vertical) {
    const ch = [...text], fs = Math.min((r.h - pad * 2) / ch.length * 0.96, (r.w - pad * 2) * 0.92); g.font = `${wt} ${fs}px ${fam}`;
    const step = (r.h - pad * 2) / ch.length;
    ch.forEach((c, i) => {
      const cx = r.x + r.w / 2, cy = r.y + pad + step * (i + 0.5);
      if (c === 'ー') { g.save(); g.translate(cx, cy); g.rotate(Math.PI / 2); g.fillText(c, 0, 0); g.restore(); } else g.fillText(c, cx, cy + fs * 0.04);
    });
  } else {
    const lines = text.split('\n'), top = o.head ? r.h * 0.26 : 0, lh = (r.h - top - pad * 2) / lines.length; let fs = lh * 0.84; g.font = `${wt} ${fs}px ${fam}`;
    let mw = 1; for (const l of lines) mw = Math.max(mw, g.measureText(l).width);
    if (mw > r.w - pad * 2) { fs *= (r.w - pad * 2) / mw; g.font = `${wt} ${fs}px ${fam}`; }
    lines.forEach((l, i) => g.fillText(l, r.x + r.w / 2, r.y + top + pad + lh * (i + 0.5) + fs * 0.04));
    if (o.head) { g.fillStyle = o.headBg || '#5a4330'; g.fillRect(r.x, r.y, r.w, top); g.fillStyle = o.headFg || '#f3e6c0'; g.font = `bold ${top * 0.66}px ${FONT}`; g.fillText(o.head, r.x + r.w / 2, r.y + top * 0.54); }
  }
}
/** 文字の板の uv を返す（同じ内容は使い回す） */
function signUV(text, w, h, o = {}) {
  const A = ST.atlas, key = text + '|' + (w / h).toFixed(2) + '|' + (o.bg || '') + (o.fg || '') + (o.vertical ? 'v' : '') + (o.min ? 'm' : '') + (o.head || '') + (o.border || '') + (o.key || '') + (o.px || '');
  let uv = A.cache.get(key); if (uv) return uv;
  const px = (o.px ?? clamp(Math.max(w, h) * 96, 96, 640)) * 0.66, k = px / Math.max(w, h);
  const r = atlasRect(w * k, h * k); drawText(A.g, r, text, o);
  uv = [r.x / AT, 1 - (r.y + r.h) / ATH, (r.x + r.w) / AT, 1 - r.y / ATH]; A.cache.set(key, uv); return uv;
}

/** 模型を実際の建物の大きさ・向き・場所に合わせる。s=[横,高さ,奥行き]の倍率 a=実際の向き(度) at=中心。real=実際の立体（tower.bin など）にまかせて、案内板だけ立てる */
const REALF = new Set(['tokyostation', 'diet', 'tokyodome', 'kokugikan', 'budokan', 'yoyogigym', 'honganji', 'kabukiza', 'wako', 'odaibatv', 'asahi', 'yushima', 'gokokuji', 'kandamyojin', 'sensoji', 'zojoji', 'sengakuji', 'nezu', 'ryogoku']);
const FIT = {
  diet: { s: [1.6, 1.12, 1.55], a: 77.3 }, tokyoDome: { s: [2.35, 1.35, 2.35] }, kokugikan: { s: [1.75, 1.4, 1.75], a: 13.7 }, budokan: { s: [1.7, 1.45, 1.7] }, yoyogiGym: { s: [1.9, 1.2, 1.9], a: 22 },
  honganji: { s: [2.2, 1.35, 1.9], a: -26.8, at: [1774, 2070] }, kabukiza: { s: [2.1, 1.6, 1.4] }, wako: { s: [1.9, 1.35, 1.9], at: [1106, 1504] }, odaibaTV: { s: [2.05, 1.55, 2], a: -33.4 }, asahi: { s: [1.55, 1.2, 1.25], a: -55, at: [4297, -2733] },
  yushima: { s: [1.3, 1.15, 1.3], a: 35.2 }, gokokuji: { s: [1.35, 1.2, 1.35], a: -35 }, kandaMyojin: { s: [1.25, 1.1, 1.25] }, tokyoStation: { s: [1, 1.08, 1.3] },
  tocho: { real: ['tocho'] }, sunshine: { real: ['sunshine'] }, roppongiHills: { real: ['roppongihills'] }, nishiShinjuku: { real: ['nishishinjuku'] }, stadium: { real: ['stadium'] }, toyosuMarket: { real: ['toyosumarket'] }, kabutocho: { real: ['kabutocho'] }, ebisu: { real: ['ebisu'] },
};
/** 案内板を、近くの道のはしに立てる */
function curbInfo(id) { const l = LM[id], q = {}; let bx = l.x, bz = l.z, fx = 0, fz = 1; streetNear(l.x, l.z, q, 6); for (let r = 20; r < 260 && (q.i < 0 || q.e > 6); r += 20) for (let k = 0; k < 12 && (q.i < 0 || q.e > 6); k++) streetNear(l.x + Math.sin(k * TAU / 12) * r, l.z + Math.cos(k * TAU / 12) * r, q, 6); if (q.i >= 0) { const w = streets.w[q.i], nx = -q.dz, nz = q.dx; const s = [1, -1].find(k => bldGap(q.px + nx * k * (w / 2 + 0.55), q.pz + nz * k * (w / 2 + 0.55)) > 0.5) || 0, o = s ? s * (w / 2 + 0.55) : w / 2 - 0.4; bx = q.px + nx * o; bz = q.pz + nz * o; fx = -nx * (s || 1); fz = -nz * (s || 1); } info(new Site(bx, bz, faceDir(fx, fz)), id, 0, 0, 0); }
// ───────── 場所さがし ─────────
const _rn = {}, _rl = {}, _ex = {};
const _bc = new Map();
/** 実際の建物の外なら正（壁までの距離、最大 12）、中なら負 */
export function bldGap(x, z) {
  let best = 12; const cx = Math.floor(x / 128), cz = Math.floor(z / 128);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const X = cx + i, Z = cz + j; const k = X + '_' + Z; let l = _bc.get(k);
    if (!l) { l = buildingsIn(X, Z).filter(b => !b.open).map(b => { let a = 1e9, c = 1e9, d = -1e9, e = -1e9; for (const p of b.poly) { a = Math.min(a, p[0]); c = Math.min(c, p[1]); d = Math.max(d, p[0]); e = Math.max(e, p[1]); } return [b.poly, a, c, d, e]; }); _bc.set(k, l); }
    for (const [P, a, c, d, e] of l) { if (x < a - best || x > d + best || z < c - best || z > e + best) continue; let inn = false, m = 1e9; for (let u = 0, v = P.length - 1; u < P.length; v = u++) { const vx = P[u][0] - P[v][0], vz = P[u][1] - P[v][1]; if ((P[u][1] > z) !== (P[v][1] > z) && x < vx * (z - P[u][1]) / vz + P[u][0]) inn = !inn; let t = ((x - P[v][0]) * vx + (z - P[v][1]) * vz) / (vx * vx + vz * vz || 1); t = t < 0 ? 0 : t > 1 ? 1 : t; m = Math.min(m, Math.hypot(x - P[v][0] - vx * t, z - P[v][1] - vz * t)); } best = Math.min(best, inn ? -m : m); }
  }
  return best;
}
/** 道・線路・高架・水辺にどれだけ食い込むか（0 以下なら空いている） */
function viol(x, z, R) {
  let v = waterEdge(x, z) + R + 1.5;
  const r = roadNear(x, z, _rn); if (r.o) v = Math.max(v, r.o.half + r.o.walk + R + 0.5 - r.d);
  const rl = railNear(x, z, _rl); if (rl.o) v = Math.max(v, 7 + R - rl.d);
  const ex = expNear(x, z, _ex); if (ex.o) v = Math.max(v, ex.o.half + R - ex.d); if (v <= 0) v = Math.max(v, Math.min(R, 11) - bldGap(x, z));
  return v;
}
/** (x,z) の近くで、半径 R の物が置ける場所を探す。pref は寄せたい向き。 */
function spot(x, z, R, pref = null) {
  if (viol(x, z, R) <= 0) return [x, z];
  for (let d = 2; d <= 260; d += 2) {
    let best = null, bs = 1e9;
    for (let k = 0; k < 32; k++) {
      const t = k / 32 * TAU, px = x + Math.sin(t) * d, pz = z - Math.cos(t) * d; if (viol(px, pz, R) > 0) continue;
      const sc = pref ? -(Math.sin(t) * pref[0] - Math.cos(t) * pref[1]) : 0; if (sc < bs) { bs = sc; best = [px, pz]; }
    }
    if (best) return best;
  }
  return [x, z];
}
/** 合わせたあとの模型とも、実際の建物とも重ならない場所 */
function clearSpot(x, z, cols, mv) { const P = cols.filter(c => c.y1 - c.y0 > 1).map(c => { const a = c.rot || 0, ca = Math.cos(a), sa = Math.sin(a), h = c.round ? c.hw : c.hd; return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => mv(c.x + u * c.hw * ca - v * h * sa, c.z + u * c.hw * sa + v * h * ca)); }), hit = (x, z) => P.some(p => { let s = 0; for (let i = 0; i < 4; i++) { const a = p[i], b = p[(i + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = ((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0])) / L; if (d > -1) s++; } return s === 4; });
  for (let d = 0; d < 200; d += 3) for (let k = 0; k < (d ? 24 : 1); k++) { const X = x + Math.sin(k * TAU / 24) * d, Z = z + Math.cos(k * TAU / 24) * d; if (viol(X, Z, 0.9) <= 0 && !hit(X, Z)) return [X, Z]; } return [x, z]; }
/** 道 id の上で (x,z) に一番近い点 */
function roadPt(id, x, z) {
  const road = ROADS.find(r => r.id === id), p = road.path.p; let o = null, bd = 1e9;
  for (let i = 0; i < p.length - 1; i++) {
    const ax = p[i][0], az = p[i][1], vx = p[i + 1][0] - ax, vz = p[i + 1][1] - az, L = Math.hypot(vx, vz) || 1;
    const t = clamp(((x - ax) * vx + (z - az) * vz) / (L * L), 0, 1), px = ax + vx * t, pz = az + vz * t, d = Math.hypot(x - px, z - pz);
    if (d < bd) { bd = d; o = { road, x: px, z: pz, dx: vx / L, dz: vz / L, d, s: road.path.cum[i] + L * t, side: (vx * (z - az) - vz * (x - ax)) > 0 ? 1 : -1 }; }
  }
  o.cor = road.half + road.walk; return o;
}
/** 道と川が交わる点（橋の中心） */
function crossing(roadId, riverId, near) {
  const road = ROADS.find(r => r.id === roadId), p0 = near || LM[riverId], q0 = roadPt(roadId, p0.x, p0.z), Q = {}; let best = null;
  // 道をたどって、水の上にある区間をさがす
  let a = null; const lo = Math.max(0, q0.s - 260), hi = Math.min(road.path.len, q0.s + 260);
  for (let s = lo; s <= hi; s += 2) { pathAt(road.path, s, Q); const w = waterEdge(Q.x, Q.z) > 0; if (w && a === null) a = s; if ((!w || s + 2 > hi) && a !== null) { const m = (a + s) / 2, L = s - a, sc = Math.abs(m - q0.s) - L * 0.6; if (L > 5 && (!best || sc < best.sc)) best = { sc, m, L }; a = null; } }
  if (!best) best = { m: q0.s, L: 20 };
  pathAt(road.path, best.m, Q);
  const dx = Q.dx, dz = Q.dz, L = 1, o = { i: 0, rx: -Q.dz, rz: Q.dx, w: best.L }, P = [[Q.x, Q.z]];
  // 交点を線分上で細かく合わせる
  const q = roadPt(roadId, P[o.i][0], P[o.i][1]);
  return { road, x: P[o.i][0], z: P[o.i][1], s: q.s, dx: dx / L, dz: dz / L, cor: road.half + road.walk, w: o.w, sin: Math.abs((dx / L) * o.rz - (dz / L) * o.rx) || 1 };
}

// ───────── 部品 ─────────
/** 上が小さい（または大きい）四角い台。y0→y1 */
function frust(L, w0, d0, w1, d1, x, y0, y1, z, col, ry = 0, cap = true, capCol = col) {
  const c = Math.cos(ry), s = Math.sin(ry), P = (lx, ly, lz) => [x + lx * c + lz * s, ly, z - lx * s + lz * c];
  const a = w0 / 2, b = d0 / 2, e = w1 / 2, f = d1 / 2;
  L.quad(P(-a, y0, b), P(a, y0, b), P(e, y1, f), P(-e, y1, f), col); L.quad(P(a, y0, -b), P(-a, y0, -b), P(-e, y1, -f), P(e, y1, -f), col);
  L.quad(P(a, y0, b), P(a, y0, -b), P(e, y1, -f), P(e, y1, f), col); L.quad(P(-a, y0, -b), P(-a, y0, b), P(-e, y1, f), P(-e, y1, -f), col);
  if (cap) L.quad(P(-e, y1, f), P(e, y1, f), P(e, y1, -f), P(-e, y1, -f), capCol);
}
/** 多角形の柱。pts は上から見て 正面左→正面右→奥 の順 */
function prism(L, pts, y0, y1, col, capCol = col, uvS = null) {
  let u = uvS ? uvS.u0 : 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    L.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], col, uvS ? [u, y0 / TH, u + len / TW, y1 / TH] : undefined); if (uvS) u = Math.round((u + len / TW) * 8) / 8;
  }
  if (capCol !== false) for (let i = 1; i < pts.length - 1; i++) L.quad([pts[0][0], y1, pts[0][1]], [pts[i][0], y1, pts[i][1]], [pts[i + 1][0], y1, pts[i + 1][1]], [pts[i + 1][0], y1, pts[i + 1][1]], capCol, uvS ? [0, 0, 0, 0] : undefined);
}
/** 回転体。prof = [[y, r], ...]。col は色か (段, 角)→色。o.plan(t) で断面を変える */
function lathe(L, x, z, prof, seg, col, o = {}) {
  const sx = o.sx ?? 1, sz = o.sz ?? 1, ry = o.ry ?? 0, c = Math.cos(ry), s = Math.sin(ry), ph = o.phase ?? 0, plan = o.plan, uv = o.uv;
  let rmax = 0; for (const p of prof) rmax = Math.max(rmax, p[1]);
  const nu = Math.max(1, Math.round(TAU * rmax * (sx + sz) / 2 / TW));
  const pt = (j, i) => { const t = i / seg * TAU + ph, r = prof[j][1] * (plan ? plan(t, prof[j][0]) : 1), lx = r * sx * Math.sin(t), lz = r * sz * Math.cos(t); return [x + lx * c + lz * s, prof[j][0], z - lx * s + lz * c]; };
  for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < seg; i++) {
    const cc = typeof col === 'function' ? col(j, i) : col;
    L.quad(pt(j, i), pt(j, i + 1), pt(j + 1, i + 1), pt(j + 1, i), cc, uv ? [i / seg * nu, prof[j][0] / TH, (i + 1) / seg * nu, prof[j + 1][0] / TH] : undefined);
    if (seg >= 8 && !plan && L.S && L.b && L.b.nor) { // 丸いものは、面の角が見えないようになめらかにする
      const T = L.S, nn = (jj, ii, o) => { const t = ii / seg * TAU + ph, a = prof[Math.max(0, jj - 1)], b = prof[Math.min(prof.length - 1, jj + 1)], sl = Math.atan2(-(b[1] - a[1]), Math.abs(b[0] - a[0]) + 1e-4), lx = Math.sin(t) * Math.cos(sl), lz = Math.cos(t) * Math.cos(sl), px = lx * c + lz * s, pz = -lx * s + lz * c; L.b.nor[o] = px * T.ca - pz * T.sa; L.b.nor[o + 1] = Math.sin(sl); L.b.nor[o + 2] = px * T.sa + pz * T.ca; }, q = (L.b.n - 4) * 3;
      const sharp = Math.abs(prof[j + 1][0] - prof[j][0]) < 0.02; if (!sharp) { nn(j, i, q); nn(j, i + 1, q + 3); nn(j + 1, i + 1, q + 6); nn(j + 1, i, q + 9); }
    }
  }
  if (o.cap) { const j = prof.length - 1, cc = o.capCol ?? (typeof col === 'function' ? col(j, 0) : col); for (let i = 1; i < seg - 1; i++) L.quad(pt(j, 0), pt(j, i), pt(j, i + 1), pt(j, i + 1), cc, uv ? [0, 0, 0, 0] : undefined); }
}
/** 四角い枠（梁や手すり） */
function frameRect(L, w, d, y, h, t, col) {
  L.box(w + t, h, t, 0, y, d / 2, col).box(w + t, h, t, 0, y, -d / 2, col).box(t, h, d - t, w / 2, y, 0, col).box(t, h, d - t, -w / 2, y, 0, col);
}
/**
 * 反りのある屋根。中心 (x,z)、軒の高さ y、軒の大きさ w×d、高さ h。
 * top: gable=入母屋 hip=寄棟 pyr=宝形。軒先は角へ向かって持ち上がる。
 */
function roofC(L, w, d, x, y, z, h, col, o = {}) {
  if (Math.min(w, d) > 4) wood(L, M => eavesC(M, w, d, x, y, z, h, col, o));
  const ry = o.ry || 0, c = Math.cos(ry), s = Math.sin(ry), P = (lx, ly, lz) => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c];
  const hw = w / 2, hd = d / 2, m = Math.min(hw, hd), N = o.n || 6, top = o.top || 'gable';
  const lift = o.lift ?? m * 0.1, th = o.th ?? Math.min(0.3, 0.1 + m * 0.02), under = o.under ?? C.woodD, fascia = o.fascia ?? C.plaster;
  const bw = (o.bw ?? w * 0.72) / 2, bd = (o.bd ?? d * 0.72) / 2;
  const ins = [0, m * 0.36, m * (top === 'gable' ? 0.58 : 0.68)], ys = [0, h * 0.13, h * (top === 'gable' ? 0.34 : 0.44)], lf = [lift, lift * 0.2, 0];
  const ring = (a, b, y0, lv) => {
    const out = [];
    for (let k = 0; k < 4; k++) for (let i = 0; i < N; i++) {
      const u = -1 + 2 * i / N, yy = y0 + lv * Math.pow(Math.abs(u), 2.6);
      out.push(k === 0 ? P(u * a, yy, b) : k === 1 ? P(a, yy, -u * b) : k === 2 ? P(-u * a, yy, -b) : P(-a, yy, u * b));
    }
    return out;
  };
  const R = [0, 1, 2].map(j => ring(hw - ins[j], hd - ins[j], ys[j], lf[j])), n = 4 * N;
  for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) L.quad(R[j][i], R[j][(i + 1) % n], R[j + 1][(i + 1) % n], R[j + 1][i], col);
  // 軒裏と鼻隠し
  const O = ring(hw, hd, -th, lift), Bd = ring(bw, bd, -th - 0.02, 0);
  for (let i = 0; i < n; i++) { const k = (i + 1) % n; L.quad(O[k], O[i], Bd[i], Bd[k], under); L.quad(O[i], O[k], R[0][k], R[0][i], fascia); }
  const a2 = hw - ins[2], b2 = hd - ins[2], y2 = ys[2], rc = o.ridge ?? shade(col, 0.8);
  { const t = Math.max(0.2, m * 0.034); for (let j = 0; j < 2; j++) for (let k = 0; k < 4; k++) { const A = R[j][k * N], B = R[j + 1][k * N]; L.strut(A[0], A[1] + t * 0.35, A[2], B[0], B[1] + t * 0.35, B[2], t, rc, t * 1.3); } if (top !== 'gable') { const rl = top === 'hip' ? Math.max(0, hw - hd) + (o.ridgeAdd ?? 0) : 0; for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const A = P(sx * a2, y2, sz * b2), B = P(sx * rl, h, 0); L.strut(A[0], A[1] + t * 0.35, A[2], B[0], B[1] + t * 0.35, B[2], t, rc, t * 1.3); } } } // 隅棟
  if (top === 'gable') {
    L.quad(P(-a2, y2, b2), P(a2, y2, b2), P(a2, y2, -b2), P(-a2, y2, -b2), col);
    L.quad(P(-a2, y2, b2), P(a2, y2, b2), P(a2, h, 0), P(-a2, h, 0), col); L.quad(P(a2, y2, -b2), P(-a2, y2, -b2), P(-a2, h, 0), P(a2, h, 0), col);
    const ge = a2 - Math.min(0.7, a2 * 0.1), gb = b2 * 0.93, gh = y2 + (h - y2) * 0.93, gc = o.gcol ?? C.plaster;
    L.tri(P(ge, y2, gb), P(ge, y2, -gb), P(ge, gh, 0), gc); L.tri(P(-ge, y2, -gb), P(-ge, y2, gb), P(-ge, gh, 0), gc);
    const bt = Math.max(0.12, m * 0.018);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const A = P(sx * (ge + 0.04), y2, sz * gb), B = P(sx * (ge + 0.04), gh, 0); L.strut(A[0], A[1], A[2], B[0], B[1], B[2], bt, fascia, bt * 2.2); }
    const r0 = P(0, h + 0.12, 0); L.box(a2 * 2 + 0.5, Math.max(0.3, m * 0.05), Math.max(0.4, m * 0.07), r0[0], r0[1], r0[2], rc, ry);
    for (const sx of [-1, 1]) { const e = P(sx * (a2 + 0.15), h + 0.32, 0); L.box(Math.max(0.35, m * 0.05), Math.max(0.6, m * 0.11), Math.max(0.5, m * 0.09), e[0], e[1], e[2], rc, ry); }
  } else if (top === 'hip') {
    const rl = Math.max(0, hw - hd) + (o.ridgeAdd ?? 0), A = P(-a2, y2, b2), B = P(a2, y2, b2), Cc = P(a2, y2, -b2), Dd = P(-a2, y2, -b2), Lp = P(-rl, h, 0), Rp = P(rl, h, 0);
    L.quad(A, B, Rp, Lp, col); L.quad(Cc, Dd, Lp, Rp, col); L.tri(B, Cc, Rp, col); L.tri(Dd, A, Lp, col);
    if (rl > 0.3) { const r0 = P(0, h + 0.1, 0); L.box(rl * 2 + 0.5, Math.max(0.3, m * 0.05), Math.max(0.4, m * 0.07), r0[0], r0[1], r0[2], rc, ry); for (const sx of [-1, 1]) { const e = P(sx * (rl + 0.15), h + 0.3, 0); L.box(Math.max(0.35, m * 0.05), Math.max(0.55, m * 0.1), Math.max(0.5, m * 0.09), e[0], e[1], e[2], rc, ry); } }
  } else {
    const T = P(0, h, 0), A = P(-a2, y2, b2), B = P(a2, y2, b2), Cc = P(a2, y2, -b2), Dd = P(-a2, y2, -b2);
    L.tri(A, B, T, col); L.tri(B, Cc, T, col); L.tri(Cc, Dd, T, col); L.tri(Dd, A, T, col);
  }
}
/** 上の縁 (x,z) から、局所 +z（ry 回転後）へ地面まで下りる石段 */
function stepsDown(S, x, z, ry, w, topY, col = C.step, mat = 'stone', o = {}) {
  const T = S.at(x, z, ry), rise = o.rise ?? 0.2, run = o.run ?? 0.36, max = o.max ?? 90; let n = 0;
  for (let i = 0; i < max; i++) {
    const top = topY - (i + 1) * rise, zc = (i + 0.5) * run, g = T.gl(0, zc + run * 0.5);
    if (top <= g + 0.03) break;
    const bot = Math.min(g, top) - 1.2; T.m.box(w, top - bot, run, 0, (top + bot) / 2, zc, col); T.col(0, zc, w / 2, run / 2, bot, top, mat); n++;
  }
  return n;
}
/** 下の端 (原点) から局所 -z へ上る石段。n 段。 */
function stairsUp(S, w, n, rise, run, col = C.step, mat = 'stone', skirt = 1.0) {
  for (let i = 0; i < n; i++) { const top = (i + 1) * rise, zc = -(i + 0.5) * run; S.m.box(w, top + skirt, run, 0, (top - skirt) / 2, zc, col); S.col(0, zc, w / 2, run / 2, -skirt, top, mat); }
}
/** 地面に沿わせた敷石。局所の矩形 (x0..x1, z0..z1) */
function drape(S, x0, z0, x1, z1, col, cell = 4, lift = 0.07) {
  const nx = Math.max(1, Math.round((x1 - x0) / cell)), nz = Math.max(1, Math.round((z1 - z0) / cell)), L = S.m;
  const P = (i, j) => { const x = x0 + (x1 - x0) * i / nx, z = z0 + (z1 - z0) * j / nz; return [x, S.gl(x, z) + lift, z]; };
  const n0 = L.b.pos.length; ST.paves.push({ b: L.b, n0, x: S.wx((x0 + x1) / 2, (z0 + z1) / 2), z: S.wz((x0 + x1) / 2, (z0 + z1) / 2), hw: Math.abs(x1 - x0) / 2, hd: Math.abs(z1 - z0) / 2, c: S.ca, s: S.sa, lift });
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) L.quad(P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), P(i, j), typeof col === 'function' ? col(i, j) : col);
  ST.paves[ST.paves.length - 1].n1 = L.b.pos.length;
}
/** 折れ線（世界座標）に沿った道。 */
function drapePath(pts, width, col, lift = 0.07) {
  const S = new Site(pts[0][0], pts[0][1], 0, 0), L = S.m, hw = width / 2; let prev = null;
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k], b = pts[k + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(len / 3.5)), dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len;
    ST.paves.push({ b: L.b, n0: L.b.pos.length, x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, hw: len / 2, hd: hw, c: dx, s: dz, lift });
    for (let i = (k ? 1 : 0); i <= n; i++) {
      const x = a[0] + (b[0] - a[0]) * i / n, z = a[1] + (b[1] - a[1]) * i / n;
      const row = [-1, 0, 1].map(u => { const px = x - dz * hw * u, pz = z + dx * hw * u; return [px - S.x, groundY(px, pz) + lift, pz - S.z]; });
      if (prev) for (let u = 0; u < 2; u++) L.quad(prev[u], prev[u + 1], row[u + 1], row[u], col);
      prev = row;
    }
    ST.paves[ST.paves.length - 1].n1 = L.b.pos.length;
  }
}
/** さい銭箱と、お参りする場所。zf=扉の面 zp=台の端 */
function altar(S, zf, base, wh, zp, stepW, run, o = {}) {
  const m = S.m, z = zf + 0.32, H = 0.34, W = Math.min(1.5, stepW * 0.4), wd = 0x5a3d26, jn = (o.jin ?? RITE[ST.fn][0]) === 'j';
  m.box(W, H - 0.05, 0.36, 0, base + H / 2 + 0.02, z, wd); for (const k of [-1, 1]) { m.box(0.05, H + 0.05, 0.42, k * (W / 2), base + H / 2 + 0.02, z, 0x4a301d); m.box(W + 0.08, 0.04, 0.05, 0, base + H + 0.01, z + k * 0.19, 0x4a301d); m.box(0.05, 0.05, 0.38, k * W * 0.42, base + 0.03, z, 0x3a2617); }
  for (let i = 0; i < 9; i++) m.box(0.035, 0.03, 0.36, (i - 4) * W / 9.4, base + H, z, 0x6f4c2f); m.box(W * 0.8, 0.02, 0.3, 0, base + H - 0.06, z, 0x120d09);
  S.sign(jn ? '奉納' : '浄財', 0, base + H * 0.52, z + 0.19, 0.34, 0.16, 0, { bg: '#5a3d26', fg: '#e6cf9a', min: true });
  S.col(0, z, W / 2 + 0.02, 0.2, base, base + H, 'wood'); const ry = base + Math.min(wh - 0.35, 3.1);
  m.box(0.1, 0.1, 0.9, 0, ry + 0.2, zf + 0.35, 0x3a2617); S.s.sphere(0.15, 0, ry + 0.02, z, C.gold, 10); S.s.box(0.2, 0.025, 0.05, 0, ry - 0.06, z, 0x3a2c14);
  rite(S, 'hall', { lz: zf + 0.5 + 0.23, y: base, w: stepW, jin: o.jin, name: o.rite, more: { rope: ry - base - 0.1, step: zp + run - zf - 0.73 } });
}
/** お堂の中（正面の戸の間から、格子ごしに見える）。x0..x1 が開いた幅、zf が正面、dep が奥行き */
function naijin(S, x0, x1, base, wh, zf, dep, jin) {
  const m = S.m, w = x1 - x0, zb = zf - dep, cx = (x0 + x1) / 2, h = wh - 0.5, k = Math.min(1.5, w / 5, h / 3.2), WD = 0x3a2a1c, GO = C.gold;
  m.box(w, 0.06, dep, cx, base + 0.12, zf - dep / 2, 0x7d6a48); for (let z = zf - 0.9; z > zb + 0.3; z -= 0.9) m.box(w, 0.012, 0.05, cx, base + 0.152, z, 0x2c3326); // 畳とへり
  m.box(w, 0.1, dep, cx, base + wh - 0.05, zf - dep / 2, WD); for (let z = zf - 0.6; z > zb; z -= 0.8) m.box(w, 0.1, 0.08, cx, base + wh - 0.14, z, 0x4e3a26); // 天井
  m.box(w, wh - 0.1, 0.06, cx, base + wh / 2, zb + 0.04, jin ? 0x6a543a : 0x57401f); for (const s of [-1, 1]) m.box(0.06, wh - 0.1, dep, s < 0 ? x0 + 0.04 : x1 - 0.04, base + wh / 2, zf - dep / 2, 0x54422e);
  const z = zb + 0.85 * k; m.box(3.0 * k, 0.5 * k, 1.1 * k, cx, base + 0.15 + 0.25 * k, z, jin ? 0x8a6a45 : 0x26201c); // 壇
  if (jin) { // 神社: 御簾、鏡、御幣、榊
    m.box(2.6 * k, 0.28 * k, 0.5 * k, cx, base + 0.15 + 0.64 * k, z - 0.25 * k, 0xa98a5f); S.s.cyl(0.24 * k, 0.24 * k, 0.03, cx, base + 0.15 + 1.12 * k, z - 0.2 * k, 0xdfe4e6, 24, Math.PI / 2); m.box(0.3 * k, 0.08 * k, 0.12 * k, cx, base + 0.15 + 0.82 * k, z - 0.2 * k, WD);
    for (const s of [-1, 1]) { m.cyl(0.02 * k, 0.02 * k, 0.9 * k, cx + s * 0.75 * k, base + 0.15 + 1.2 * k, z - 0.2 * k, 0xc9b48a, 6); for (let i = 0; i < 4; i++) m.box(0.15 * k, 0.15 * k, 0.012, cx + s * (0.75 + (i % 2 ? 0.1 : 0.03)) * k, base + 0.15 + (1.52 - i * 0.14) * k, z - 0.17 * k, C.white); m.cyl(0.07 * k, 0.05 * k, 0.22 * k, cx + s * 1.2 * k, base + 0.15 + 0.61 * k, z, C.white, 10); for (let i = 0; i < 7; i++) m.sphere(0.09 * k, cx + s * 1.2 * k + Math.sin(i * 2.4) * 0.09 * k, base + 0.15 + (0.8 + i * 0.06) * k, z + Math.cos(i * 2.4) * 0.09 * k, C.leafD, 6); }
    for (const s of [-1, 1]) { m.box(w * 0.28, h * 0.3, 0.03, cx + s * w * 0.3, base + h * 0.86, zb + dep * 0.45, 0x9a8a50); m.box(w * 0.28, 0.06, 0.04, cx + s * w * 0.3, base + h * 0.71, zb + dep * 0.45, 0x5a3a78); }
  } else { // お寺: 厨子（扉は閉じたまま）、天蓋、幡、ろうそく、花
    const y = base + 0.15 + 0.5 * k; m.box(1.3 * k, 1.5 * k, 0.6 * k, cx, y + 0.75 * k, z - 0.2 * k, 0x1c1614); for (const s of [-1, 1]) { S.s.box(0.52 * k, 1.2 * k, 0.03, cx + s * 0.28 * k, y + 0.72 * k, z + 0.115 * k, GO); S.s.cyl(0.05 * k, 0.05 * k, 1.5 * k, cx + s * 0.62 * k, y + 0.75 * k, z + 0.12 * k, GO, 8); } S.s.box(1.7 * k, 0.1 * k, 0.9 * k, cx, y + 1.55 * k, z - 0.15 * k, GO); m.box(1.4 * k, 0.18 * k, 0.7 * k, cx, y + 1.68 * k, z - 0.18 * k, 0x1c1614);
    if (h > 3) { S.s.box(1.5 * k, 0.12, 1.1 * k, cx, base + h - 0.25, z + 0.9 * k, GO); for (let i = 0; i <= 8; i++) S.s.box(0.03, 0.34 * k, 0.03, cx + (i - 4) * 0.18 * k, base + h - 0.42 - 0.12 * k, z + 1.45 * k, GO); }
    for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) m.box(0.2 * k, 0.36 * k, 0.02, cx + s * 1.75 * k, base + h - (0.4 + i * 0.4) * k, z + 0.5 * k, [0x8f2c22, 0xc9b48a, 0x2f5a46, 0x5a3a78][i]); S.s.cyl(0.035 * k, 0.09 * k, 0.4 * k, cx + s * 0.9 * k, y + 0.2 * k, z + 0.35 * k, GO, 8); m.cyl(0.03 * k, 0.03 * k, 0.24 * k, cx + s * 0.9 * k, y + 0.5 * k, z + 0.35 * k, C.white, 6); S.l.sphere(0.035 * k, cx + s * 0.9 * k, y + 0.66 * k, z + 0.35 * k, 0xffc878, 6); S.s.cyl(0.07 * k, 0.05 * k, 0.24 * k, cx + s * 1.25 * k, y + 0.12 * k, z + 0.3 * k, GO, 8); for (let i = 0; i < 5; i++) S.s.sphere(0.08 * k, cx + s * 1.25 * k + Math.sin(i * 1.3) * 0.1 * k, y + (0.32 + i * 0.07) * k, z + 0.3 * k, GO, 6); }
  }
  for (const s of [-1, 1]) { const lx = cx + s * w * 0.36, ly = base + h * 0.72, lz = zb + dep * 0.6; m.cyl(0.012, 0.012, base + wh - ly, lx, (ly + base + wh) / 2, lz, C.black, 4); S.l.cyl(0.13 * k, 0.1 * k, 0.32 * k, lx, ly, lz, 0xffdca0, 8); m.cyl(0.03, 0.18 * k, 0.08, lx, ly + 0.2 * k, lz, 0x3a2a14, 8); } // 灯籠
}
/** お堂。S の原点が中心、+z が正面。 */
/** 近づいたときだけ作る木組みと瓦。LB と同じ窓口 M に、あとで形を足す */
function wood(L, f) { if (ST && ST.wood && L.S) ST.wood.push({ S: L.S, f }); }
/** 像の肌: 石は粒と雨だれ、青銅は細い雨筋とつやのむら */
function grain(m, k) {
  const o = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => {
    if (o) o.call(m, sh, r); sh.vertexShader = 'varying vec3 vSp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSp = position;');
    sh.fragmentShader = ('varying vec3 vSp; float sg_;\nfloat sh_(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }\nfloat sn_(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(sh_(i), sh_(i + vec3(1, 0, 0)), f.x), mix(sh_(i + vec3(0, 1, 0)), sh_(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(sh_(i + vec3(0, 0, 1)), sh_(i + vec3(1, 0, 1)), f.x), mix(sh_(i + vec3(0, 1, 1)), sh_(i + vec3(1, 1, 1)), f.x), f.y), f.z); }\n' + sh.fragmentShader)
      .replace('#include <color_fragment>', `#include <color_fragment>\n { vec3 q_ = mod(vSp, 512.0); float w_ = smoothstep(1.4, 0.4, length(fwidth(vSp)) / 0.007), dr_ = sn_(q_ * vec3(9.0, 0.9, 9.0)); ${k === 'stone' ? 'float g_ = sn_(q_ * 150.0); sg_ = sn_(q_ * 5.0); diffuseColor.rgb *= mix(1.0, g_ > 0.72 ? 0.62 : g_ < 0.3 ? 1.22 : 1.0, w_) * (0.84 + 0.3 * sg_) * (1.0 - 0.32 * smoothstep(0.55, 0.85, dr_));' : 'sg_ = sn_(q_ * 11.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.27, 0.22), 0.45 * smoothstep(0.55, 0.85, dr_)) * (0.86 + 0.26 * sg_);'} }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + (sg_ - 0.5) * 0.3, 0.2, 1.0);');
  }; m.customProgramCacheKey = () => 'grain-' + k; return m;
}
/** 彫った像を置く。k = 倍率。metal: 青銅。データがないときは false（前の簡単な形を使う） */
function statue(S, id, x, y, z, ry, k, col = C.bronze, metal = true) {
  if (!hasStatue(id)) return false; if (!ST || !ST.wood) return true;
  const T = S.at(x, z, ry, y), px = T.x, py = T.y, pz = T.z, ca = T.ca, sa = T.sa;
  ST.wood.push({ S, id, front: [-sa, ca], st: metal ? 'metal' : 'stone', f: L => { const b = L.b, r = statueRaw(id, col, metal), n0 = b.n; b.mark(9); for (let i = 0; i < r.pos.length; i += 3) { const a = r.pos[i] * k, c = r.pos[i + 2] * k, u = r.nor[i], w = r.nor[i + 2]; b.pos.push(px + a * ca - c * sa, py + r.pos[i + 1] * k, pz + a * sa + c * ca); b.nor.push(u * ca - w * sa, r.nor[i + 1], u * sa + w * ca); b.col.push(r.col[i], r.col[i + 1], r.col[i + 2]); } for (const q of r.idx) b.idx.push(n0 + q); b.n += r.pos.length / 3; } });
  return true;
}
const isCu = c => (c >> 8 & 255) > (c >> 16 & 255) * 1.12, WHITE = 0xf2eee2;
/** 軒の裏の垂木（二段）・隅木・茅負と、屋根の丸瓦の列・軒先の瓦・妻の格子 */
function eavesC(M, w, d, x, y, z, h, col, o) {
  const ry = o.ry || 0, c = Math.cos(ry), s = Math.sin(ry), P = (lx, ly, lz) => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c], hw = w / 2, hd = d / 2, m = Math.min(hw, hd), N = o.n || 6, top = o.top || 'gable';
  const lift = o.lift ?? m * 0.1, th = o.th ?? Math.min(0.3, 0.1 + m * 0.02), bw = (o.bw ?? w * 0.72) / 2, bd = (o.bd ?? d * 0.72) / 2, under = o.under ?? C.woodD, tip = under === C.verm || under === C.red ? 0xe8c878 : WHITE;
  const pw = (u, l) => { const q = (clamp(u, -1, 1) + 1) / 2 * N, i = Math.min(N - 1, Math.floor(q)), g = j => l * Math.pow(Math.abs(-1 + 2 * j / N), 2.6); return lerp(g(i), g(i + 1), q - i); }; // 屋根の折れ線と同じ高さ
  const S4 = [[hw, hd, bw, bd, (a, y, b) => P(a, y, b)], [hd, hw, bd, bw, (a, y, b) => P(b, y, -a)], [hw, hd, bw, bd, (a, y, b) => P(-a, y, -b)], [hd, hw, bd, bw, (a, y, b) => P(-b, y, a)]], st = (A, B, t, cc, t2) => M.strut(A[0], A[1], A[2], B[0], B[1], B[2], t, cc, t2);
  const gap = Math.max(0.34, Math.sqrt(w * d) / 70), rt = clamp(gap * 0.24, 0.075, 0.13);
  for (const [H, E, ib, ie, Q] of S4) { // H: 横の半分、E: 軒先までの奥行き
    const at = (a, t, dy) => { const W = lerp(ib, H, t); return Q(a, -th - 0.02 * (1 - t) + pw(a / W, lift) * t + dy, lerp(ie, E, t)); }, n = Math.floor(H * 2 / gap);
    for (let i = 0; i <= n; i++) { const a = (i - n / 2) * gap, t0 = Math.abs(a) > ib ? (Math.abs(a) - ib) / (H - ib) : 0; if (t0 > 0.93) continue; if (t0 < 0.6) st(at(a, t0, -rt * 1.75), at(a, 0.66, -rt * 1.75), rt, under, rt * 1.15); st(at(a, t0, -rt * 0.55), at(a, 0.975, -rt * 0.55), rt, under, rt * 1.1); // 地垂木と飛檐垂木
      const e = at(a, 0.982, -rt * 0.55), g = Q(0, 0, 1), g0 = Q(0, 0, 0); M.box(Math.abs(g[0] - g0[0]) > 0.7 ? 0.02 : rt * 0.94, rt * 1.05, Math.abs(g[0] - g0[0]) > 0.7 ? rt * 0.94 : 0.02, e[0], e[1], e[2], tip, ry % (Math.PI / 2) ? ry : 0); }
    for (let i = 0; i < N * 2; i++) { const a = -H + H * i / N, b = a + H / N; for (const [t, dy, k] of [[0.67, -rt * 1.1, 1.3], [0.99, -rt * 0.1, 0.9]]) { const W = lerp(ib, H, t) / H; st(at(a * W, t, dy), at(b * W, t, dy), rt * k, under, rt * k); } } // 木負・茅負
    { const A = at(-ib, 0, -rt * 2), B = at(-H * 0.985, 0.985, -rt * 1.6); st(A, B, rt * 2.1, under, rt * 2.4); M.box(rt * 2.3, rt * 2.6, rt * 2.3, B[0], B[1], B[2], C.gold); } // 隅木と、先の金具
  }
  // 瓦の列
  const cu = isCu(col), tg = Math.max(cu ? 0.45 : 0.36, m / 28), tr = cu ? 0.045 : 0.075, tc = shade(col, cu ? 0.93 : 0.9), ins = [0, m * 0.36, m * (top === 'gable' ? 0.58 : 0.68)], ys = [0, h * 0.13, h * (top === 'gable' ? 0.34 : 0.44)], lf = [lift, lift * 0.2, 0];
  const row = (A, B) => { const e = cu ? 0.02 : 0.03; st([A[0], A[1] + e, A[2]], [B[0], B[1] + e, B[2]], tr * (cu ? 1 : 2), tc, tr * (cu ? 1.2 : 1.5)); };
  S4.forEach(([H, E, , , Q], k) => { const n = Math.floor((H * 2 - 0.3) / tg);
    for (let i = 0; i <= n; i++) { const a = (i - n / 2) * tg; for (let j = 0; j < 2; j++) { const W0 = H - ins[j], W1 = H - ins[j + 1], A = Math.abs(a), f = A > W1 ? (W0 - A) / (W0 - W1) : 1; if (f < 0.08) continue; const y0 = ys[j] + pw(a / W0, lf[j]), y1 = ys[j + 1] + pw(a / W1, lf[j + 1]), yf = lerp(y0, f < 1 ? ys[j + 1] + lf[j + 1] : y1, f); row(Q(a, y0, E - ins[j]), Q(a, yf, E - lerp(ins[j], ins[j + 1], f)));
        if (!j && !cu) { const q = Q(a, y0 - 0.005, E + 0.015), al = Math.abs(Q(0, 0, 1)[0] - Q(0, 0, 0)[0]) > 0.7; M.cyl(0.088, 0.088, 0.05, q[0], q[1], q[2], shade(col, 0.72), 8, al ? 0 : Math.PI / 2, 0, al ? Math.PI / 2 : 0); } } // 軒丸瓦
      const a2 = H - ins[2], e2 = E - ins[2]; if (Math.abs(a) > a2) continue; if (top === 'gable') { if (k % 2 === 0) row(Q(a, ys[2], e2), Q(a, h, 0)); } else { const rl = top === 'hip' ? Math.max(0, hw - hd) + (o.ridgeAdd ?? 0) : 0, re = k % 2 ? 0 : rl, A = Math.abs(a), f = A > re ? (a2 - A) / (a2 - re) : 1; if (f > 0.06) row(Q(a, ys[2], e2), Q(a, lerp(ys[2], h, f), lerp(e2, k % 2 ? rl : 0, f))); } } });
  if (top === 'gable') { // 妻: 木連格子、梁、束、懸魚
    const a2 = hw - ins[2], b2 = hd - ins[2], ge = a2 - Math.min(0.7, a2 * 0.1), gb = b2 * 0.93, y2 = ys[2], gh = y2 + (h - y2) * 0.93, wd = under;
    for (const sx of [-1, 1]) { const X = sx * (ge + 0.05), n = Math.max(4, Math.round(gb / 0.2)); for (let i = -n + 1; i < n; i++) { const v = i / n * gb, H = (gh - y2) * (1 - Math.abs(i / n)) - 0.15; if (H > 0.15) st(P(X, y2, v), P(X, y2 + H, v), 0.045, wd, 0.045); } for (let q = 1; q < 6; q++) { const u = q / 6, b = gb * (1 - u); if (b > 0.2) st(P(X, lerp(y2, gh, u), -b), P(X, lerp(y2, gh, u), b), 0.045, wd, 0.045); }
      st(P(X + sx * 0.06, y2 + 0.12, -gb), P(X + sx * 0.06, y2 + 0.12, gb), 0.16, wd, 0.22); const g = clamp(m * 0.1, 0.25, 0.9), G = P(X + sx * 0.2, gh - g * 0.75, 0); M.sphere(1, G[0], G[1], G[2], tip === WHITE ? wd : C.gold, 8, ry % Math.PI ? g * 0.45 : 0.06, g * 0.62, ry % Math.PI ? 0.06 : g * 0.45); const G2 = P(X + sx * 0.27, gh - g * 0.62, 0); M.sphere(g * 0.13, G2[0], G2[1], G2[2], C.gold, 8); }
  }
  if (top !== 'pyr') { const a2 = top === 'gable' ? hw - ins[2] : Math.max(0, hw - hd) + (o.ridgeAdd ?? 0), rc = o.ridge ?? shade(col, 0.8), H = Math.max(0.3, m * 0.05), D2 = Math.max(0.4, m * 0.07); if (a2 > 0.4) for (const [q, e] of [[-0.3, 0.1], [-0.02, 0.07], [0.26, 0.05], [0.52, 0.12]]) st(P(-a2 - 0.25, h + 0.12 + H * q, 0), P(a2 + 0.25, h + 0.12 + H * q, 0), D2 + e, shade(rc, q > 0.5 ? 1.15 : 0.9), 0.045); } // 熨斗瓦の段
}
function eavesK(M, w, d, x, y, z, h, col, o) {
  const ry = o.ry || 0, c = Math.cos(ry), s = Math.sin(ry), P = (lx, ly, lz) => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c], hw = w / 2, hd = d / 2, N = o.n || 6, lift = o.lift ?? hd * 0.1, th = o.th ?? 0.2, under = o.under ?? C.woodD, st = (A, B, t, cc, t2) => M.strut(A[0], A[1], A[2], B[0], B[1], B[2], t, cc, t2);
  const bs = [hd, hd * 0.58, hd * 0.24, 0], ys = [0, h * 0.2, h * 0.58, h], pw = (a, j) => { const q = (a / hw + 1) / 2 * N, i = clamp(Math.floor(q), 0, N - 1), g = k => lift * (1 - j / 3) * Math.pow(Math.abs(-1 + 2 * k / N), 2.6); return lerp(g(i), g(i + 1), q - i); }, cu = isCu(col), tg = cu ? 0.45 : 0.34, tr = cu ? 0.045 : 0.07, tc = shade(col, 0.9), tip = under === C.verm ? 0xe8c878 : WHITE;
  for (const q of [1, -1]) { const n = Math.floor((w - 0.3) / tg); for (let i = 0; i <= n; i++) { const a = (i - n / 2) * tg; for (let j = 0; j < 3; j++) { const e = 0.03; st(P(a, ys[j] + pw(a, j) + e, q * bs[j]), P(a, ys[j + 1] + pw(a, j + 1) + e, q * bs[j + 1]), tr * (cu ? 1 : 2), tc, tr * 1.4); } if (!cu) { const e = P(a, pw(a, 0), q * (hd + 0.015)); M.cyl(0.082, 0.082, 0.05, e[0], e[1], e[2], shade(col, 0.72), 8, Math.PI / 2, 0, 0); } }
    const g = 0.32, k = Math.floor((w - 0.2) / g); for (let i = 0; i <= k; i++) { const a = (i - k / 2) * g, A = P(a, -th + pw(a, 0) - 0.045, q * (hd - 0.03)), B = P(a, ys[1] - th + pw(a, 1) - 0.045, q * bs[1]); st(A, B, 0.075, under, 0.085); } for (const t of [0.985, 0.7]) for (let i = 0; i < N; i++) { const a = -hw + w * i / N, b = a + w / N, f = (1 - t) / 0.42, Y = v => -th + lerp(pw(v, 0), ys[1] + pw(v, 1), f) - 0.12; st(P(a, Y(a), q * hd * t), P(b, Y(b), q * hd * t), 0.1, under, 0.1); } }
  for (const [q, e] of [[-0.12, 0.1], [0.02, 0.06], [0.2, 0.1]]) st(P(-hw - 0.14, h + 0.14 + q, 0), P(hw + 0.14, h + 0.14 + q, 0), Math.max(0.44, hd * 0.1) + e, shade(o.ridge ?? shade(col, 0.8), 0.92), 0.045); void tip;
}
/** 柱の上の組物（斗と肘木を二段に積み、丸桁を受ける）。y = 柱の頭 */
function kumimono(M, w, d, nx, nz, y, col, k = 1, sc = 1) {
  const cap = shade(col, 1.08), one = (x, z, ax, az, corner) => { const tx = -az, tz = ax, B = (a, b, h, wA, wT, hh, cc) => M.box((Math.abs(ax) * wA + Math.abs(tx) * wT) * sc, hh * sc, (Math.abs(az) * wA + Math.abs(tz) * wT) * sc, x + (ax * a + tx * b) * sc, y + 0.45 - (0.45 - h) * sc, z + (az * a + tz * b) * sc, cc); // 大きな堂では、上の高さをそろえて全体を大きくする
    B(0.27, 0, -0.12, 0.34, 0.36, 0.2, cap); B(0.5, 0, 0.04, 0.62, 0.13, 0.14, col); B(0.82, 0, 0.02, 0.022, 0.115, 0.125, WHITE); for (const b of corner ? [0] : [-0.42, 0, 0.42]) B(0.42, b, 0.155, 0.17, 0.17, 0.09, cap); if (!corner) B(0.42, 0, 0.055, 0.12, 1.02, 0.13, col); // 一の肘木
    B(0.62 * 1, 0, 0.255, 0.95 * k, 0.12, 0.13, col); B(0.62 + 0.485 * k, 0, 0.25, 0.022, 0.105, 0.115, WHITE); B(0.88 * k, 0, 0.27, 0.12, corner ? 0.5 : 1.2, 0.12, col); for (const b of corner ? [0] : [-0.5, 0, 0.5]) B(0.88 * k, b, 0.365, 0.17, 0.17, 0.08, cap); };
  for (let i = 0; i <= nx; i++) for (const z of [1, -1]) one(-w / 2 + i * w / nx, z * d / 2, 0, z, i === 0 || i === nx); for (let j = 0; j <= nz; j++) for (const x of [1, -1]) one(x * w / 2, -d / 2 + j * d / nz, x, 0, j === 0 || j === nz);
  for (let i = 0; i < nx; i++) for (const z of [1, -1]) { const x = -w / 2 + (i + 0.5) * w / nx; M.box(0.1, 0.3, 0.06, x, y + 0.03, z * (d / 2 + 0.39), col); M.box(0.42, 0.09, 0.07, x, y - 0.1, z * (d / 2 + 0.39), col); M.box(0.2, 0.1, 0.1, x, y + 0.22, z * (d / 2 + 0.4), cap); } // 中備え
  const q = 0.88 * k * sc; frameRect(M, w + q * 2, d + q * 2, y + 0.45, 0.13 * sc, 0.15 * sc, col);
}
/** 本堂・拝殿の、壁と向拝の細かい所 */
function hallWood(M, q) {
  const { w, d, base, wh, ov, pr, bays, nz, d0, nd, bwd, ey, post, roof, o } = q; { const sc = clamp(pr / 0.24, 1, 1.8); kumimono(M, w, d, bays, nz, base + wh, post, Math.min(1, ov / 2.2 / Math.sqrt(sc)), sc); }
  const la = o.lattice ?? C.woodD, gd = C.gold;
  for (let i = 0; i < bays; i++) { const x = -w / 2 + (i + 0.5) * bwd; if (i >= d0 && i < d0 + nd) continue; const W = bwd - pr * 2 - 0.2, H = wh * 0.42, y = base + wh * 0.52, n = Math.max(5, Math.round(W / 0.13)), z = d / 2 + 0.015; for (let j = 0; j <= n; j++) M.box(0.045, H, 0.06, x - W / 2 + W * j / n, y, z, shade(la, 1.25)); for (const v of [-0.5, 0, 0.5]) M.box(W + 0.06, 0.07, 0.09, x, y + H * v, z + 0.01, post); for (const v of [-0.5, 0.5]) M.box(0.08, H, 0.1, x + W * v, y, z + 0.01, post); } // 連子
  for (let i = 0; i <= bays; i++) for (const z of [1, -1]) { const x = -w / 2 + i * bwd; for (const [v, r] of [[wh - 0.2, 0.085], [wh * 0.28, 0.07], [0.14, 0.07]]) M.cyl(r, r, 0.035, x, base + v, z * (d / 2 + pr + 0.012), gd, 10, Math.PI / 2); M.cyl(pr * 1.35, pr * 1.5, 0.14, x, base + 0.07, z * d / 2, C.stoneD, 12); } // 釘隠しと礎石
  for (const sz of [1, -1]) for (const [v, t] of [[wh * 0.28, 0.12], [wh * 0.8, 0.16]]) for (const sx of [1, -1]) M.box(0.06, t, d - pr * 2, sx * (w / 2 + 0.03), base + v, 0, post); // 長押（横）
  if (!o.kohai) return; const kw = o.kohai, z0 = d / 2 + ov * 0.6, z1 = d / 2 + ov + 2.0, y0 = ey + 0.5, y1 = ey - 0.9, n = Math.round(kw / 0.34), cu = isCu(roof);
  for (let i = 0; i <= n; i++) { const x = -kw / 2 + kw * i / n; M.strut(x, y1 - 0.13, z1 - 0.04, x, y0 - 0.13, z0, 0.075, post, 0.09); M.box(0.07, 0.085, 0.02, x, y1 - 0.13, z1 - 0.02, WHITE); M.strut(x, y1 + 0.03, z1 + 0.02, x, y0 + 0.03, z0, cu ? 0.05 : 0.13, shade(roof, 0.9), cu ? 0.05 : 0.1); if (!cu) M.cyl(0.08, 0.08, 0.05, x, y1 + 0.01, z1 + 0.04, shade(roof, 0.72), 8, Math.PI / 2); }
  for (const sx of [-1, 1]) { M.strut(sx * (kw / 2 + 0.05), y1 - 0.02, z1 + 0.05, sx * (kw / 2 + 0.05), y0 - 0.02, z0, 0.07, C.plaster, 0.26); const px = sx * (kw / 2 - 0.4), zp = z1 - 0.5; for (const [ww, hh, y] of [[0.42, 0.18, -0.25], [1.1, 0.13, -0.12], [0.2, 0.09, -0.02]]) M.box(ww, hh, y === -0.12 ? 0.14 : 0.42 * (ww > 0.3 ? 1 : 0.5), px, y1 + y, zp, post); M.box(0.5, 0.2, 0.18, px + sx * 0.36, y1 - 0.45, zp, post); M.box(0.03, 0.19, 0.17, px + sx * 0.62, y1 - 0.45, zp, WHITE);
    M.strut(px, y1 - 0.5, zp, px, base + wh - 0.25, d / 2, 0.2, post, 0.26); for (const v of [0.45, 1.6]) M.cyl(0.05, 0.05, 0.03, px, base * 0 + y1 - v, zp + 0.16, gd, 10, Math.PI / 2); } // 海老虹梁と木鼻
  M.box(1.3, 0.12, 0.12, 0, y1 - 0.24, z1 - 0.5, post); M.box(0.8, 0.12, 0.13, 0, y1 - 0.14, z1 - 0.5, post); M.sphere(0.13, 0, y1 - 0.2, z1 - 0.42, gd, 10, 1, 1, 0.4); // 蟇股
}
function hall(S, o) {
  const w = o.w, d = o.d, base = o.base ?? 1.0, wh = o.wallH ?? 4.5, rh = o.roofH ?? Math.max(4, Math.min(w, d) * 0.55), ov = o.over ?? Math.min(3.4, 1.3 + Math.min(w, d) * 0.1);
  const post = o.post ?? C.verm, body = o.body ?? C.plaster, roof = o.roof ?? C.kawara, bays = o.bays ?? Math.max(3, Math.round(w / 3.4) | 1), m = S.m;
  const pw = w + ov * 0.9, pd = d + ov * 0.9, pr = o.pr ?? Math.min(0.42, 0.15 + w * 0.008), bwd = w / bays;
  if (base > 0) { m.box(pw, base + 3, pd, 0, base / 2 - 1.5, 0, o.baseCol ?? C.stone); m.box(pw + 0.3, 0.18, pd + 0.3, 0, base - 0.07, 0, C.granite); S.col(0, 0, pw / 2, pd / 2, -3, base, 'stone'); }
  const nd = o.doors ?? (bays >= 5 ? 3 : 1), d0 = (bays - nd) / 2, deep = d > 4.5 && wh > 3 ? Math.min(d * 0.5, 4.5) : 0, bz = d / 2 - 0.125, ox = nd * bwd / 2;
  if (!deep) m.box(w - 0.25, wh, d - 0.25, 0, base + wh / 2, 0, body);
  else { m.box(w - 0.25, wh, d - 0.25 - deep, 0, base + wh / 2, -deep / 2, body); const sw = w / 2 - 0.125 - ox; if (sw > 0.05) for (const s of [-1, 1]) m.box(sw, wh, deep, s * (ox + sw / 2), base + wh / 2, bz - deep / 2, body); naijin(S, -ox, ox, base, wh, bz, deep, (o.jin ?? (RITE[ST.fn] || ['t'])[0]) === 'j'); }
  const nz = Math.max(2, Math.round(d / bwd));
  for (let i = 0; i <= bays; i++) for (const z of [d / 2, -d / 2]) m.cyl(pr, pr, wh, -w / 2 + i * bwd, base + wh / 2, z, post, 8);
  for (let j = 1; j < nz; j++) for (const x of [w / 2, -w / 2]) m.cyl(pr, pr, wh, x, base + wh / 2, -d / 2 + j * d / nz, post, 8);
  frameRect(m, w, d, base + wh - 0.2, 0.42, 0.34, post); frameRect(m, w, d, base + 0.14, 0.26, 0.3, post);
  for (let i = 0; i < bays; i++) {
    const x = -w / 2 + (i + 0.5) * bwd, isDoor = i >= d0 && i < d0 + nd;
    if (isDoor && deep) { // 格子戸: 腰から下は板、上は格子。左右に引いてある
      const W = bwd - pr * 2, dw = W * 0.27, H = wh * 0.8, zd = d / 2 - 0.06, dc = o.door ?? C.woodD; m.box(bwd, 0.18, 0.2, x, base + H + 0.09, zd, post); m.box(bwd, wh - H - 0.18, 0.08, x, base + (wh + H + 0.18) / 2, zd - 0.03, body);
      for (const s of [-1, 1]) { const cx = x + s * (W / 2 - dw / 2), n = Math.max(3, Math.round(dw / 0.16)), nh = Math.max(3, Math.round(H * 0.68 / 0.3)); m.box(dw, H * 0.28, 0.05, cx, base + 0.2 + H * 0.14, zd, dc); for (let j = 0; j <= n; j++) m.box(j % n ? 0.03 : 0.08, H - 0.2, 0.06, cx + (j / n - 0.5) * (dw - 0.08), base + 0.2 + (H - 0.2) / 2, zd, dc); for (let j = 0; j <= nh; j++) m.box(dw, j % nh ? 0.03 : 0.08, 0.045, cx, base + 0.2 + H * 0.28 + j / nh * (H * 0.72 - 0.24), zd, dc); }
      for (const y of [0.42, 0.86]) m.box(W, 0.07, 0.07, x, base + y, zd - 0.12, dc); for (let j = 1; j < 6; j++) m.box(0.05, 0.72, 0.05, x + (j / 6 - 0.5) * W, base + 0.52, zd - 0.12, dc); // 結界の低い柵
    } else if (isDoor) m.box(bwd - pr * 2 - 0.1, wh * 0.74, 0.12, x, base + wh * 0.37 + 0.2, d / 2 - 0.06, o.door ?? C.dark);
    else { m.box(bwd - pr * 2 - 0.2, wh * 0.42, 0.1, x, base + wh * 0.52, d / 2 - 0.06, o.lattice ?? C.woodD); m.box(bwd, 0.16, 0.2, x, base + wh * 0.28, d / 2, post); }
  }
  m.box(w + 0.7, 0.45, d + 0.7, 0, base + wh + 0.22, 0, body); m.box(w + 1.5, 0.3, d + 1.5, 0, base + wh + 0.6, 0, post);
  const ey = base + wh + 0.75;
  roofC(m, w + 2 * ov, d + 2 * ov, 0, ey, 0, rh, roof, { bw: w + 1.5, bd: d + 1.5, under: o.under ?? post, top: o.top, lift: o.lift, gcol: o.gcol, fascia: o.fascia });
  wood(m, M => hallWood(M, { w, d, base, wh, ov, pr, bays, nz, nd, d0, bwd, ey, post, body, roof, o }));
  if (o.kohai) { // 向拝（正面の階段の上の屋根）
    const kw = o.kohai, z0 = d / 2 + ov * 0.6, z1 = d / 2 + ov + 2.0, y0 = ey + 0.5, y1 = ey - 0.9;
    m.quad2([-kw / 2, y1, z1], [kw / 2, y1, z1], [kw / 2, y0, z0], [-kw / 2, y0, z0], roof); m.box(kw, 0.14, 0.14, 0, y1 - 0.02, z1, C.plaster);
    for (const sx of [-1, 1]) { const px = sx * (kw / 2 - 0.4), g = S.flat ? 0 : Math.min(base, S.gl(px, z1 - 0.5)); m.box(0.3, y1 - g - 0.1, 0.3, px, (y1 + g - 0.1) / 2, z1 - 0.5, post); m.box(0.62, 0.9, 0.62, px, g - 0.25, z1 - 0.5, C.granite); m.box(0.46, 0.1, 0.46, px, g + 0.24, z1 - 0.5, C.stoneD); S.colR(px, z1 - 0.5, 0.3, g - 0.5, y1, 'wood'); }
    m.box(kw - 0.4, 0.3, 0.26, 0, y1 - 0.45, z1 - 0.5, post);
  }
  S.col(0, 0, w / 2, d / 2, base, ey + rh, o.mat ?? 'wood');
  if (ST.fn && RITE[ST.fn] && !o.sub) altar(S, d / 2, base, wh, pd / 2, o.stepW ?? Math.min(w * 0.5, 9), o.steps === false ? 1.5 : Math.ceil(base / 0.2) * 0.36, o);
  if (base > 0 && o.steps !== false) stepsDown(S, 0, pd / 2, 0, o.stepW ?? Math.min(w * 0.5, 9), base);
  return { ey, top: ey + rh, pw, pd };
}
/** 楼門・二重門。S の原点が中心、+z が正面。中央の間は通り抜けられる。 */
function gate2(S, o) {
  const w = o.w, d = o.d, h1 = o.h1, h2 = o.h2 ?? 0, rh = o.roofH, bays = o.bays ?? 3, open = o.open ?? (bays >= 5 ? 3 : 1);
  const post = o.post ?? C.verm, body = o.body ?? C.plaster, roof = o.roof ?? C.kawara, m = S.m, bw = w / bays, pr = o.pr ?? 0.36, ov = o.over ?? 2.6, b0 = 0.15, s0 = (bays - open) / 2; rite(S, 'gate', { w: bw * open, lz: d / 2 });
  m.box(w + 2, b0 + 2.5, d + 2, 0, b0 / 2 - 1.25, 0, C.stone); S.col(0, 0, w / 2 + 1, d / 2 + 1, -2.5, b0, 'stone');
  for (let i = 0; i <= bays; i++) {
    const x = -w / 2 + i * bw, openSide = i >= s0 && i <= s0 + open;
    for (const z of [d / 2, 0, -d / 2]) { m.cyl(pr, pr * 1.06, h1, x, b0 + h1 / 2, z, post, 10); m.cyl(pr * 1.35, pr * 1.5, 0.25, x, b0 + 0.12, z, C.stoneD, 10); if (openSide) S.colR(x, z, pr + 0.06, 0, h1, 'wood'); }
  }
  for (let i = 0; i < bays; i++) {
    const x = -w / 2 + (i + 0.5) * bw;
    if (i < s0 || i >= s0 + open) { // 脇の間（像を置くところ）
      m.box(bw - pr, h1 * 0.94, 0.14, x, b0 + h1 * 0.47, -d / 2 + 0.1, body); m.box(0.14, h1 * 0.94, d - pr, x + (i < s0 ? -1 : 1) * (bw / 2 - 0.08), b0 + h1 * 0.47, 0, body);
      m.box(bw - pr, h1 * 0.94, 0.14, x, b0 + h1 * 0.47, 0, body);
      for (const z of [d / 2, o.backNiche ? -d / 2 : null]) if (z !== null) { m.box(bw - pr * 2, 0.1, 0.1, x, b0 + 1.7, z, post); m.box(bw - pr * 2, 0.1, 0.1, x, b0 + 0.3, z, post); for (let k = 0; k < 7; k++) m.box(0.07, 1.4, 0.07, x - bw / 2 + pr + (k + 0.5) * (bw - pr * 2) / 7, b0 + 1.0, z, post); }
      S.col(x, 0, bw / 2, d / 2, 0, h1, 'wood');
    } else if (o.doors !== false) for (const sx of [-1, 1]) m.box(0.12, h1 * 0.74, bw / 2 - 0.5, x + sx * (bw / 2 - pr - 0.12), b0 + h1 * 0.37, -d / 4 + 0.2, shade(post, 0.85));
    for (const z of [d / 2, 0, -d / 2]) m.box(bw, 0.5, 0.4, x, b0 + h1 - 0.25, z, post);
    for (const z of [d / 2, -d / 2]) m.box(bw, 0.3, 0.3, x, b0 + h1 * 0.8, z, post);
  }
  for (const sx of [-1, 1]) m.box(0.4, 0.5, d, sx * w / 2, b0 + h1 - 0.25, 0, post);
  m.box(w + 0.5, 0.45, d + 0.5, 0, b0 + h1 + 0.2, 0, body);
  let ry = b0 + h1 + 0.42, uw = w, ud = d;
  if (h2 > 0) {
    uw = w - 1.4; ud = d - 1.4;
    if (o.lower) roofC(m, w + 2 * ov, d + 2 * ov, 0, ry + 0.2, 0, h2 * 0.75, roof, { bw: w + 0.5, bd: d + 0.5, under: post, top: 'hip', lift: o.lift });
    else { m.box(w + 2.6, 0.22, d + 2.6, 0, ry + 0.11, 0, post); frameRect(m, w + 2.4, d + 2.4, ry + 1.15, 0.1, 0.1, post); frameRect(m, w + 2.4, d + 2.4, ry + 0.7, 0.07, 0.07, post); for (let i = 0; i <= bays * 2; i++) for (const z of [1, -1]) m.box(0.1, 1.1, 0.1, -(w + 2.4) / 2 + i * (w + 2.4) / (bays * 2), ry + 0.7, z * (d + 2.4) / 2, post); }
    const y0 = ry + (o.lower ? h2 * 0.3 : 0.22), uh = h2 - (o.lower ? h2 * 0.3 : 0);
    m.box(uw - 0.2, uh, ud - 0.2, 0, y0 + uh / 2, 0, body);
    for (let i = 0; i <= bays; i++) for (const z of [ud / 2, -ud / 2]) m.cyl(pr * 0.8, pr * 0.8, uh, -uw / 2 + i * uw / bays, y0 + uh / 2, z, post, 8);
    for (let i = 0; i < bays; i++) for (const z of [1, -1]) m.box(uw / bays - pr * 2, uh * 0.5, 0.1, -uw / 2 + (i + 0.5) * uw / bays, y0 + uh * 0.5, z * (ud / 2 - 0.05), i % 2 ? C.woodD : shade(body, 0.92));
    frameRect(m, uw, ud, y0 + uh - 0.18, 0.36, 0.3, post);
    m.box(uw + 0.7, 0.4, ud + 0.7, 0, y0 + uh + 0.2, 0, body); m.box(uw + 1.4, 0.28, ud + 1.4, 0, y0 + uh + 0.54, 0, post);
    ry = y0 + uh + 0.68;
  }
  if (o.top === 'kiri') roofK(m, uw + 2 * ov, ud + 2 * ov, 0, ry, 0, rh, roof, { bw: uw + 0.6, under: post, lift: o.lift, gcol: o.gcol });
  else roofC(m, uw + 2 * ov, ud + 2 * ov, 0, ry, 0, rh, roof, { bw: uw + 1.4, bd: ud + 1.4, under: post, top: o.top || 'gable', lift: o.lift, gcol: o.gcol });
  wood(m, M => { kumimono(M, w, d, bays, 2, b0 + h1, post, o.lower ? 1 : 0.9); if (h2 > 0) kumimono(M, uw, ud, bays, 2, ry - 0.68, post, 1); });
  S.col(0, 0, w / 2, d / 2, h1 - 0.3, ry + rh, 'wood');
  return { top: ry + rh };
}
/** 塔（五重塔など）。S の原点が中心。 */
function pagoda(S, o) {
  const n = o.n ?? 5, w0 = o.w, H = o.h, col = o.col ?? C.verm, roof = o.roof ?? C.kawara, m = S.m, base = o.base ?? 1.0, fh = H * 0.2, sh = (H - base - fh) / n;
  m.box(w0 + 3.4, base + 3, w0 + 3.4, 0, base / 2 - 1.5, 0, C.stone); S.col(0, 0, w0 / 2 + 1.7, w0 / 2 + 1.7, -3, base, 'stone');
  for (const rz of [0, 1, 2, 3]) stepsDown(S, Math.sin(rz * Math.PI / 2) * (w0 / 2 + 1.7), Math.cos(rz * Math.PI / 2) * (w0 / 2 + 1.7), rz * Math.PI / 2, 2.4, base);
  for (let k = 0; k < n; k++) {
    const wk = w0 * (1 - k * 0.1), y = base + k * sh, bh = sh * 0.66, ov = w0 * 0.36 * (1 - k * 0.06);
    wood(m, M => { kumimono(M, wk, wk, 3, 3, y + bh, col, 0.8); for (let i = 0; i < 4; i++) for (const z of [1, -1]) { const u = -wk / 2 + i * wk / 3; M.cyl(0.13, 0.13, bh, u, y + bh / 2, z * wk / 2, col, 8); M.cyl(0.13, 0.13, bh, z * wk / 2, y + bh / 2, u, col, 8); } });
    m.box(wk, bh, wk, 0, y + bh / 2, 0, col);
    for (let f = 0; f < 4; f++) { const a = f * Math.PI / 2, sx = Math.sin(a), cz = Math.cos(a); for (const u of [-1, 0, 1]) m.box(wk * 0.26, bh * 0.62, 0.08, sx * (wk / 2 + 0.01) + cz * u * wk * 0.31, y + bh * 0.45, cz * (wk / 2 + 0.01) - sx * u * wk * 0.31, u === 0 ? C.dark : C.plaster, a); }
    if (k > 0) { m.box(wk + 1.3, 0.14, wk + 1.3, 0, y + 0.07, 0, col); frameRect(m, wk + 1.2, wk + 1.2, y + 0.7, 0.08, 0.08, col); }
    m.box(wk + 0.6, sh * 0.1, wk + 0.6, 0, y + bh + sh * 0.05, 0, C.plaster);
    roofC(m, wk + ov * 2, wk + ov * 2, 0, y + bh + sh * 0.1, 0, k === n - 1 ? sh * 0.62 : sh * 0.4, roof, { bw: wk + 0.6, bd: wk + 0.6, top: 'pyr', under: col, lift: w0 * 0.09, n: 5 });
  }
  const fy = base + n * sh + sh * 0.3, br = o.finial ?? C.bronze;
  m.cyl(0.1, 0.22, fh, 0, fy + fh / 2, 0, br, 6); m.cyl(0.5, 0.7, 0.5, 0, fy + 0.3, 0, br, 8);
  for (let i = 0; i < 9; i++) m.cyl(0.62 - i * 0.04, 0.62 - i * 0.04, 0.07, 0, fy + fh * 0.2 + i * fh * 0.07, 0, br, 8);
  m.sphere(0.24, 0, fy + fh * 0.93, 0, C.gold, 6);
  S.col(0, 0, w0 / 2, w0 / 2, base, H, 'wood');
}
/** 鳥居。w=柱の間、h=全高。柱だけ当たる。 */
function torii(S, o) {
  const w = o.w, h = o.h, col = o.col ?? C.verm, L = S.lb(o.L || 'm'), r = o.r ?? h * 0.042, lean = o.lean ?? 0.035, hn = h * 0.74, hk = h * 0.9, myo = o.kind !== 'shinmei'; rite(S, 'gate', { w, lz: 0.4, jin: 'j', more: { torii: 1 } });
  for (const sx of [-1, 1]) {
    L.tube(sx * w / 2, 0, 0, sx * (w / 2 - lean * hk), hk, 0, r, col, 28, r * 0.9);
    L.cyl(r * 1.45, r * 1.6, Math.max(0.3, h * 0.05), sx * w / 2, Math.max(0.15, h * 0.025), 0, o.baseCol ?? C.monoD, 28); L.cyl(r * 1.36, r * 1.45, 0.05, sx * w / 2, Math.max(0.3, h * 0.05) + 0.02, 0, C.monoL, 28);
    S.colR(sx * w / 2, 0, r + 0.06, 0, h, o.mat ?? 'wood');
  }
  L.box(w + (myo ? r * 7 : -r * 0.5), r * 1.7, r * 0.9, 0, hn, 0, col);
  if (myo) { L.box(r * 1.3, hk - hn - r * 0.6, r * 0.8, 0, (hk + hn) / 2 + r * 0.2, 0, col); for (const sx of [-1, 1]) for (const k of [-1, 1]) L.box(r * 0.5, r * 0.9, r * 1.3, sx * (w / 2 - lean * hn) + k * r * 1.2, hn + r * 0.3, 0, shade(col, 0.8)); }
  // 笠木と島木（両端を反らせる）
  const parts = myo ? [[hk + r * 0.5, r * 1.3, r * 1.7, 1.2, col], [hk + r * 1.75, r * 1.2, r * 2.3, 1.27, o.capCol ?? col]] : [[hk + r * 0.7, r * 1.8, r * 1.9, 1.24, col]];
  for (const [y, t, dd, k, cc] of parts) {
    const tot = w * k, ce = tot * 0.56, en = (tot - ce) / 2, ang = myo ? 7 * D : 0;
    L.box(ce + 0.02, t, dd, 0, y, 0, cc);
    for (const sx of [-1, 1]) L.box(en + t * 0.12, t, dd, sx * (ce / 2 + en / 2 * Math.cos(ang)), y + en / 2 * Math.sin(ang), 0, cc, 0, 0, sx * ang);
  }
  if (o.gaku) { L.box(h * 0.075, h * 0.1, 0.1, 0, (hk + hn) / 2 + r * 0.2, r * 0.6, C.woodD); S.sign(o.gaku, 0, (hk + hn) / 2 + r * 0.2, r * 0.6 + 0.06, h * 0.06, h * 0.085, 0, { vertical: true, bg: '#2a2420', fg: '#c9a13b', min: true }); }
}
/** 切妻屋根（反りつき）。棟は x 方向。軒の高さ y、軒の大きさ w×d、高さ h。 */
function roofK(L, w, d, x, y, z, h, col, o = {}) {
  if (Math.min(w, d) > 3) wood(L, M => eavesK(M, w, d, x, y, z, h, col, o));
  const ry = o.ry || 0, c = Math.cos(ry), s = Math.sin(ry), P = (lx, ly, lz) => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c];
  const hw = w / 2, hd = d / 2, N = o.n || 6, lift = o.lift ?? hd * 0.1, th = o.th ?? 0.2, under = o.under ?? C.woodD, fascia = o.fascia ?? C.plaster, gc = o.gcol ?? C.plaster;
  const bs = [hd, hd * 0.58, hd * 0.24, 0], ys = [0, h * 0.2, h * 0.58, h], gx = (o.bw ?? w * 0.8) / 2;
  const row = (j, sz, dy) => { const out = []; for (let i = 0; i <= N; i++) { const u = -1 + 2 * i / N; out.push(P(u * hw, ys[j] + dy + lift * (1 - j / 3) * Math.pow(Math.abs(u), 2.6), sz * bs[j])); } return out; };
  for (const sz of [1, -1]) {
    for (let j = 0; j < 3; j++) {
      const A = row(j, sz, 0), B = row(j + 1, sz, 0), A2 = row(j, sz, -th), B2 = row(j + 1, sz, -th);
      for (let i = 0; i < N; i++) { if (sz > 0) { L.quad(A[i], A[i + 1], B[i + 1], B[i], col); L.quad(A2[i + 1], A2[i], B2[i], B2[i + 1], under); } else { L.quad(A[i + 1], A[i], B[i], B[i + 1], col); L.quad(A2[i], A2[i + 1], B2[i + 1], B2[i], under); } }
      // 破風板
      for (const e of [0, N]) L.strut(A[e][0], A[e][1] - th / 2, A[e][2], B[e][0], B[e][1] - th / 2, B[e][2], th * 1.6, fascia, 0.12);
      // 妻壁
      for (const sx of [-1, 1]) { const q = [P(sx * gx, ys[j] - th, sz * bs[j] * 0.94), P(sx * gx, ys[j] - th, 0), P(sx * gx, ys[j + 1] - th, 0), P(sx * gx, ys[j + 1] - th, sz * bs[j + 1] * 0.94)]; if (sx * sz > 0) L.quad(q[0], q[1], q[2], q[3], gc); else L.quad(q[1], q[0], q[3], q[2], gc); }
    }
    const A = row(0, sz, 0), A2 = row(0, sz, -th); for (let i = 0; i < N; i++) { if (sz > 0) L.quad(A2[i], A2[i + 1], A[i + 1], A[i], fascia); else L.quad(A2[i + 1], A2[i], A[i], A[i + 1], fascia); }
  }
  const rc = o.ridge ?? shade(col, 0.8), r0 = P(0, h + 0.14, 0); L.box(w + 0.3, Math.max(0.34, hd * 0.07), Math.max(0.44, hd * 0.1), r0[0], r0[1], r0[2], rc, ry);
  for (const sx of [-1, 1]) { const e = P(sx * (hw + 0.1), h + 0.36, 0); L.box(Math.max(0.36, hd * 0.07), Math.max(0.66, hd * 0.16), Math.max(0.56, hd * 0.13), e[0], e[1], e[2], rc, ry); }
}
/** 赤ちょうちん */
function chochin(S, x, y, z, r, h, col = C.red, cap = C.black, seg = 8) {
  S.l.sphere(r, x, y, z, col, seg, 1, h / (2 * r), 1);
  S.m.cyl(r * 0.6, r * 0.6, h * 0.1, x, y + h * 0.47, z, cap, seg); S.m.cyl(r * 0.6, r * 0.6, h * 0.1, x, y - h * 0.47, z, cap, seg);
}
/** 大提灯（雷門など）。y は下端。前後に縦書きの文字。 */
function bigLantern(S, x, y, z, r, h, col, text, back, o = {}) {
  const pr = [], N = h > 1.5 ? 56 : 14; for (let i = 0; i <= N; i++) { const v = i / N, e = Math.abs(v - 0.5) * 2; pr.push([y + h * v, r * (e < 0.5 ? 1 : 0.55 + 0.45 * Math.sqrt(Math.max(0, 1 - ((e - 0.5) / 0.5) ** 2.4))) - (i % 2 ? r * 0.012 : 0)]); }
  lathe(S.lb(o.L || 'l'), x, z, pr, 36, (j) => shade(col, 0.82 + 0.18 * Math.sin((j + 0.5) / N * Math.PI) - (j % 2 ? 0.06 : 0)), { phase: TAU / 72 });
  S.m.cyl(r * 0.6, r * 0.6, h * 0.07, x, y + h + h * 0.03, z, C.black, 28); S.m.cyl(r * 0.6, r * 0.62, h * 0.06, x, y - h * 0.02, z, C.black, 28);
  S.m.cyl(r * 0.64, r * 0.64, 0.05, x, y - h * 0.05, z, C.gold, 28); S.m.cyl(0.05, 0.05, o.rod ?? 1.2, x, y + h + (o.rod ?? 1.2) / 2, z, C.black, 4);
  const ap = r * Math.cos(TAU / 72) + 0.012, fw = 2 * r * Math.sin(TAU / 72) * 1.02, L = S.lb('e');
  const put = (tx, flip) => {
    if (!tx) return; const uv = signUV(tx, fw * 8, h * 0.46, { vertical: true, bg: o.bg ?? '#c8281e', fg: o.fg ?? '#1c1614', min: true, px: 256, key: 'lan' });
    for (let k = -4; k <= 4; k++) {
      const t = k * TAU / 36 + (flip ? Math.PI : 0), cx = x + ap * Math.sin(t), cz = z + ap * Math.cos(t), ex = Math.cos(t) * fw / 2, ez = -Math.sin(t) * fw / 2, y0 = y + h * 0.27, y1 = y + h * 0.73, u0 = lerp(uv[0], uv[2], (k + 4) / 9), u1 = lerp(uv[0], uv[2], (k + 5) / 9);
      L.quad([cx - ex, y0, cz - ez], [cx + ex, y0, cz + ez], [cx + ex, y1, cz + ez], [cx - ex, y1, cz - ez], 0xffffff, [u0, uv[1], u1, uv[3]]);
    }
  };
  put(text, false); put(back, true);
}
/** ごく簡単な人の像。h=背丈。 */
function figure(L, x, y, z, h, col, o = {}) {
  const k = h / 1.7, ry = o.ry || 0, c = Math.cos(ry), s = Math.sin(ry), P = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  L.cyl(0.21 * k, 0.3 * k, 0.85 * k, x, y + 0.42 * k, z, o.skirt ?? col, 7); L.cyl(0.27 * k, 0.22 * k, 0.6 * k, x, y + 1.12 * k, z, col, 7);
  L.sphere(0.15 * k, x, y + 1.57 * k, z, o.head ?? col, 7);
  for (const sx of [-1, 1]) { const a = P(sx * 0.27 * k, 0), b = P(sx * (o.armOut ?? 0.34) * k, (o.armFwd ?? 0.12) * k); L.tube(a[0], y + 1.36 * k, a[1], b[0], y + (o.armY ?? 0.85) * k, b[1], 0.075 * k, o.arm ?? col, 5); }
}
/** 石灯籠。下から 基壇・基礎（返花）・竿（節）・中台・火袋・笠（蕨手）・宝珠 */
function toro(S, x, z, h = 2.2, col = C.mono) {
  const T = S.on(x, z), m = T.m, k = h / 2.2, hi = shade(col, 1.07), lo = shade(col, 0.88), hex = (r0, r1, y0, y1, c) => m.cyl(r1 * k, r0 * k, (y1 - y0) * k, 0, (y0 + y1) / 2 * k, 0, c, 6);
  hex(0.54, 0.54, -0.4, 0.1, lo); hex(0.44, 0.44, 0.1, 0.24, col); hex(0.42, 0.24, 0.24, 0.34, hi);
  lathe(m, 0, 0, [[0.34, 0.17], [0.44, 0.15], [0.74, 0.14], [0.78, 0.17], [0.86, 0.17], [0.9, 0.14], [1.2, 0.15], [1.28, 0.18]].map(p => [p[0] * k, p[1] * k]), 14, col);
  hex(0.2, 0.4, 1.28, 1.38, hi); hex(0.42, 0.42, 1.38, 1.47, col); hex(0.27, 0.27, 1.47, 1.5, lo); hex(0.27, 0.27, 1.76, 1.8, lo);
  T.l.cyl(0.19 * k, 0.19 * k, 0.26 * k, 0, 1.63 * k, 0, C.paper, 6);
  for (let i = 0; i < 6; i++) { const a = i * TAU / 6; m.box(0.07 * k, 0.28 * k, 0.07 * k, Math.sin(a) * 0.235 * k, 1.63 * k, Math.cos(a) * 0.235 * k, col, a); }
  hex(0.5, 0.56, 1.8, 1.85, lo); { const N = 6, P = (i, rr, y) => { const a = i * TAU / N; return [Math.sin(a) * rr * k, y * k, Math.cos(a) * rr * k]; }; for (let i = 0; i < N; i++) { const A = P(i, 0.58, 1.92), B = P(i + 1, 0.58, 1.92), M = [(A[0] + B[0]) / 2, 1.85 * k, (A[2] + B[2]) / 2], D0 = P(i, 0.26, 1.97), E = P(i + 1, 0.26, 1.97), G = P(i, 0.1, 2.06), H = P(i + 1, 0.1, 2.06), Mu = [(D0[0] + E[0]) / 2, 1.97 * k, (D0[2] + E[2]) / 2], A0 = P(i, 0.56, 1.84), B0 = P(i + 1, 0.56, 1.84); m.quad(A, M, Mu, D0, hi).quad(M, B, E, Mu, hi).quad(D0, E, H, G, hi).tri(A0, M, A, lo).tri(M, B0, B, lo); } } // 反りのある笠
  for (let i = 0; i < 6; i++) { const a = i * TAU / 6; m.sphere(0.055 * k, Math.sin(a) * 0.57 * k, 1.95 * k, Math.cos(a) * 0.57 * k, col, 7, 0.8, 1.1, 0.8); } // 蕨手
  hex(0.13, 0.16, 2.05, 2.09, col); lathe(m, 0, 0, [[2.09, 0.08], [2.13, 0.105], [2.19, 0.085], [2.25, 0.02], [2.27, 0]].map(p => [p[0] * k, p[1] * k]), 12, hi); T.colR(0, 0, 0.44 * k, 0, h, 'stone');
}
/** 常香炉（大きな香炉）。roofed で屋根つき */
function jokoro(S, r = 1.0, roofed = false) {
  const m = S.m;
  for (let i = 0; i < 3; i++) m.cyl(r * 0.12, r * 0.09, r * 0.6, Math.sin(i * TAU / 3) * r * 0.6, r * 0.3, Math.cos(i * TAU / 3) * r * 0.6, C.bronze, 6);
  lathe(m, 0, 0, [[r * 0.5, r * 0.45], [r * 0.7, r * 0.9], [r * 1.05, r], [r * 1.15, r * 1.08], [r * 1.15, r * 0.9]], 12, C.bronze);
  m.cyl(r * 0.9, r * 0.9, 0.04, 0, r * 1.1, 0, 0xb9b4ac, 12);
  for (let i = 0; i < 5; i++) m.blob(r * (0.16 + i * 0.05), Math.sin(i * 2.1) * r * 0.25, r * (1.5 + i * 0.42), Math.cos(i * 1.7) * r * 0.25, 0xd9d6d0, 0);
  for (let i = 0; i < 7; i++) m.box(0.02, r * 0.3, 0.02, Math.sin(i * 0.9) * r * 0.5, r * 1.25, Math.cos(i * 0.9) * r * 0.5, 0x4a7a4a);
  S.colR(0, 0, r * 1.05, 0, r * 1.2, 'metal');
  if (roofed) {
    const pw = r * 1.75, ph = r * 2.9;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { m.cyl(0.11, 0.13, ph, sx * pw, ph / 2, sz * pw, C.bronze, 6); S.colR(sx * pw, sz * pw, 0.16, 0, ph, 'metal'); }
    frameRect(m, pw * 2, pw * 2, ph - 0.1, 0.2, 0.16, C.bronze);
    roofC(m, pw * 2 + r * 1.8, pw * 2 + r * 1.8, 0, ph + 0.06, 0, r * 1.3, C.copper, { bw: pw * 2, bd: pw * 2, top: 'hip', under: C.bronze, n: 4 });
  }
}
/** 柵。局所の 2 点を結ぶ。 */
function fence(S, x0, z0, x1, z1, h, col, o = {}) {
  const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz), ry = Math.atan2(-dz, dx), n = Math.max(1, Math.round(len / (o.step ?? 1.8))), m = S.lb(o.L || 'm'), t = o.t ?? 0.1;
  for (let i = 0; i <= n; i++) m.box(t, h, t, x0 + dx * i / n, h / 2, z0 + dz * i / n, col);
  for (const k of o.rails ?? [0.92, 0.5]) m.box(len, t * 0.7, t * 0.6, (x0 + x1) / 2, h * k, (z0 + z1) / 2, col, ry);
  if (o.col !== false) S.col((x0 + x1) / 2, (z0 + z1) / 2, len / 2, 0.1, 0, h, o.mat ?? 'wood', ry);
}
/** 透塀。腰は板、上は格子、銅板などの屋根つき */
function sukibei(S, x0, z0, x1, z1, h, col, cap, tip = 0xe8c878) {
  const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz), ry = Math.atan2(-dz, dx), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, m = S.m, ux = dx / len, uz = dz / len, P = (a, y, b) => [cx + ux * a - uz * b, y, cz + uz * a + ux * b], n = Math.max(1, Math.round(len / 1.9)), bw = len / n, lo = h * 0.36;
  m.box(len + 0.3, 1.24, 0.46, cx, -0.38, cz, C.stone, ry); m.box(len, 0.14, 0.2, cx, 0.31, cz, col, ry); m.box(len, 0.12, 0.17, cx, lo, cz, col, ry); m.box(len, 0.16, 0.2, cx, h - 0.1, cz, col, ry); m.box(len, lo - 0.4, 0.05, cx, 0.38 + (lo - 0.4) / 2, cz, 0xe8e4da, ry);
  for (let i = 0; i <= n; i++) { const e = P(-len / 2 + i * bw, 0, 0); m.box(0.18, h - 0.2, 0.18, e[0], 0.2 + (h - 0.2) / 2, e[2], col, ry); }
  const k = Math.round(len / 0.13); for (let i = 1; i < k; i++) { const e = P(-len / 2 + len * i / k, 0, 0); m.box(0.045, h - lo - 0.2, 0.06, e[0], (h + lo) / 2 - 0.02, e[2], 0x2f5a4c, ry); } // 連子格子
  m.gable(len + 0.5, 0.42, 1.25, cx, h + 0.08, cz, cap, ry); S.col(cx, cz, len / 2, 0.24, -1, h + 0.45, 'wood', ry);
  wood(m, M => { const st = (A, B, t, c, u) => M.strut(A[0], A[1], A[2], B[0], B[1], B[2], t, c, u), g = 0.24, q = Math.floor((len + 0.4) / g);
    for (let i = 0; i <= q; i++) { const a = (i - q / 2) * g; for (const b of [1, -1]) { st(P(a, h + 0.3, 0), P(a, h + 0.03, b * 0.6), 0.055, col, 0.065); const e = P(a, h + 0.035, b * 0.615); M.box(0.05, 0.06, 0.02, e[0], e[1], e[2], tip, ry); if (i % 2) st(P(a, h + 0.5, 0), P(a, h + 0.1, b * 0.63), 0.045, shade(cap, 0.92), 0.05); } }
    M.box(len + 0.54, 0.16, 0.2, cx, h + 0.56, cz, shade(cap, 0.8), ry); M.box(len + 0.56, 0.04, 0.28, cx, h + 0.65, cz, shade(cap, 1.05), ry); for (let i = 0; i <= n; i++) for (const b of [1, -1]) { const e = P(-len / 2 + i * bw, 0, b * 0.105); for (const y of [0.31, lo, h - 0.1]) { M.tube(e[0], y, e[2], e[0] - uz * b * 0.02, y, e[2] + ux * b * 0.02, 0.05, C.gold, 10); } M.box(0.2, 0.2, 0.2, P(-len / 2 + i * bw, 0, 0)[0], 0.32, P(-len / 2 + i * bw, 0, 0)[2], C.gold, ry); } });
}
/** 築地塀。瓦の笠つき。 */
function wall(S, x0, z0, x1, z1, h, col = C.plaster, o = {}) {
  const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz), ry = Math.atan2(-dz, dx), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, t = o.t ?? 0.5, m = S.m;
  m.box(len, h + 2, t, cx, h / 2 - 1, cz, col, ry); if (o.base) m.box(len + 0.02, o.base, t + 0.06, cx, o.base / 2, cz, o.baseCol ?? C.stone, ry);
  m.gable(len + 0.3, 0.35, t + 0.7, cx, h, cz, o.cap ?? C.kawara, ry); S.col(cx, cz, len / 2, t / 2, -1, h + 0.35, o.mat ?? 'stone', ry);
  wood(m, M => { // 笠の丸瓦と軒丸瓦、熨斗の棟、腕木、腰の石、柱
    const ux = dx / len, uz = dz / len, cap = o.cap ?? C.kawara, cu = isCu(cap), hw = t / 2 + 0.35, P = (a, y, b) => [cx + ux * a - uz * b, y, cz + uz * a + ux * b], g = 0.32, n = Math.floor((len + 0.2) / g), tc = shade(cap, 0.9), wd = o.mat === 'wood' ? shade(col, 0.9) : C.woodD;
    for (let i = 0; i <= n; i++) { const a = (i - n / 2) * g; for (const q of [1, -1]) { const A = P(a, h + 0.03, q * hw), B = P(a, h + 0.37, q * 0.05); M.strut(A[0], A[1], A[2], B[0], B[1], B[2], cu ? 0.05 : 0.12, tc, cu ? 0.05 : 0.09); if (!cu) { const e = P(a, h + 0.015, q * (hw + 0.02)); M.tube(e[0], e[1], e[2], e[0] - uz * q * 0.04, e[1], e[2] + ux * q * 0.04, 0.072, shade(cap, 0.72), 8); } } }
    for (const [y, w2, k] of [[0.36, 0.26, 0.92], [0.42, 0.2, 1.1], [0.49, 0.24, 0.85]]) M.box(len + 0.32, 0.065, w2, cx, h + y, cz, shade(cap, k), ry); for (const q of [1, -1]) { const e = P(q * (len / 2 + 0.17), h + 0.42, 0); M.box(0.1, 0.3, 0.32, e[0], e[1], e[2], shade(cap, 0.8), ry); }
    M.box(len + 0.2, 0.1, t + 0.5, cx, h - 0.05, cz, wd, ry); const m2 = Math.max(1, Math.round(len / 0.9)); for (let i = 0; i <= m2; i++) { const e = P((i / m2 - 0.5) * (len - 0.1), h - 0.15, 0); M.box(0.09, 0.11, t + 0.56, e[0], e[1], e[2], wd, ry); }
    if (o.base) M.box(len + 0.04, 0.07, t + 0.16, cx, o.base + 0.02, cz, shade(o.baseCol ?? C.stone, 1.1), ry); else M.box(len + 0.04, 0.18, t + 0.14, cx, 0.07, cz, C.stone, ry);
    if (o.mat === 'wood') { const k = Math.max(1, Math.round(len / 2.2)); for (let i = 0; i <= k; i++) { const e = P((i / k - 0.5) * (len - 0.16), h / 2, 0); M.box(0.18, h, t + 0.08, e[0], e[1], e[2], wd, ry); } for (const y of [0.34, 0.72]) M.box(len, 0.1, t + 0.05, cx, h * y, cz, wd, ry); }
  });
}
/** 木。kind: broad / pine / cedar / willow */
function tree(S, x, z, h = 7, kind = 'broad', seed = 1, dy = null) {
  const T = dy === null ? S.on(x, z) : S.at(x, z, 0, dy); LM_TREES.push({ x: T.x, y: T.y, z: T.z, h, kind });
}
/** 案内板（歴史を読む場所の目印） */
function info(S, id, x, z, ry = 0, dy = null) {
  if (ST.defer) { const a = S.wx(x, z), b = S.wz(x, z); ST.defer.push([id, a, b, S.a - ry]); return; } // 大きさを合わせたあとで立てる
  let T = dy === null ? S.on(x, z, ry) : S.at(x, z, ry, dy); { const l = LM[id]; if (bldGap(T.x, T.z) < 0.2 && !(l && l.r >= 20 && Math.hypot(T.x - l.x, T.z - l.z) > 0 && REALF.has(id)) || waterEdge(T.x, T.z) > 0) { const q = spot(T.x, T.z, 1); T = new Site(q[0], q[1], T.a); } const q = streetNear(T.x, T.z, {}, 5); if (q.i >= 0 && q.e < 0.4) { const w = streets.w[q.i] / 2 + 0.6, k0 = (T.x - q.px) * -q.dz + (T.z - q.pz) * q.dx >= 0 ? 1 : -1; for (const [k, o] of [[k0, 0], [-k0, 0], [k0, 3], [-k0, 3], [k0, -3], [-k0, -3], [k0, 7], [-k0, 7], [k0, -7], [-k0, -7]]) { const x = q.px - q.dz * k * w + q.dx * o, z = q.pz + q.dx * k * w + q.dz * o, e = streetNear(x, z, {}, 5), r = roadNear(x, z, _rn); if (e.i >= 0 && e.e < 0.4 || r.o && r.d < r.o.half + 0.4 || waterEdge(x, z) > -1 || bldGap(x, z) < 0.5) continue; T = new Site(x, z, faceDir(q.dz * k, -q.dx * k)); break; } } } const m = T.m, name = (LM[id] && LM[id].name) || id;
  for (const sx of [-1, 1]) m.box(0.09, 1.9, 0.09, sx * 0.62, 0.45, 0, C.woodD);
  m.box(1.3, 0.8, 0.06, 0, 0.98, 0, C.wood); m.gable(1.6, 0.16, 0.34, 0, 1.42, 0, C.kawara);
  let t = name; if (t.length > 8) { const k = t.search(/[ ・]/); t = k > 1 && k < t.length - 2 ? t.slice(0, k) + '\n' + t.slice(k + 1) : t.slice(0, Math.ceil(t.length / 2)) + '\n' + t.slice(Math.ceil(t.length / 2)); }
  T.sign(t, 0, 0.98, 0.035, 1.2, 0.7, 0, { head: '歴史案内', px: 168, min: true });
  T.col(0, 0, 0.68, 0.08, 0, 1.45, 'wood');
  INFO_BOARDS.push({ id, x: T.x, z: T.z });
}
/** 通りのアーチ看板。S の原点が道の中心、局所 x が道を横切る向き。両面に文字。 */
function archSign(S, o) {
  const span = o.span, h = o.h ?? 5.2, col = o.col ?? C.red, L = S.lb(o.L || 's'), bh = o.bandH ?? 1.1, rise = o.rise ?? 0.8, pr = o.pr ?? 0.16, n = 10;
  for (const sx of [-1, 1]) { L.cyl(pr, pr * 1.2, h + bh, sx * span / 2, (h + bh) / 2, 0, col, 8); L.cyl(pr * 1.8, pr * 2, 0.4, sx * span / 2, 0.2, 0, shade(col, 0.7), 8); S.colR(sx * span / 2, 0, pr + 0.08, 0, h + bh, o.mat ?? 'metal'); }
  const yAt = u => h + bh + rise * (1 - u * u);
  for (let i = 0; i < n; i++) { const u0 = -1 + 2 * i / n, u1 = u0 + 2 / n; L.strut(u0 * span / 2, yAt(u0), 0, u1 * span / 2, yAt(u1), 0, pr * 1.3, col, pr * 1.6); if (o.lower !== false) L.strut(u0 * span / 2, yAt(u0) - bh - rise * 0.5 * (1 - u0 * u0), 0, u1 * span / 2, yAt(u1) - bh - rise * 0.5 * (1 - u1 * u1), 0, pr, col, pr * 1.3); }
  const sw = o.signW ?? span * 0.78, sy = h + bh * 0.5 + rise * 0.45;
  L.box(sw + 0.16, bh + 0.12, 0.14, 0, sy, 0, o.frame ?? shade(col, 0.75));
  S.sign(o.text, 0, sy, 0.08, sw, bh, 0, { bg: o.bg ?? '#b5392a', fg: o.fg ?? '#fff4d8', neon: o.neon, double: true, gap: 0.16, min: o.min, border: o.border, px: 640 });
  if (o.lamps) for (let i = 0; i <= 8; i++) { const u = -1 + i / 4; S.l.sphere(0.12, u * span / 2 * 0.96, yAt(u) + pr * 1.2 + 0.1, 0, o.lamps, 6); }
}
/** ベンチ */
function bench(S, x, z, ry = 0, col = C.wood) {
  const T = S.on(x, z, ry), m = T.m; m.box(1.6, 0.08, 0.45, 0, 0.42, 0, col); m.box(1.6, 0.4, 0.06, 0, 0.7, -0.2, col, 0, -0.15);
  for (const sx of [-1, 1]) m.box(0.08, 0.42, 0.42, sx * 0.7, 0.21, 0, C.iron); T.col(0, 0, 0.8, 0.24, 0, 0.46, 'wood');
  { const x0 = T.wx(0, 0), z0 = T.wz(0, 0); SEATS.push({ x: x0, y: T.y + 0.46, z: z0, yaw: Math.atan2(T.wx(0, 1) - x0, T.wz(0, 1) - z0) }); }
}
// ───────── ガラスの壁（窓の模様つき） ─────────
const TW = 12.8, TH = 28.8; // 模様 1 枚ぶんの大きさ（m）: 横 8 窓、縦 8 階
/** 窓つきの箱。y は下端。 */
function gbox(S, w, h, d, x, y, z, tint, ry = 0, o = {}) {
  const L = S.g, c = Math.cos(ry), s = Math.sin(ry), a = w / 2, b = d / 2, P = (lx, ly, lz) => [x + lx * c + lz * s, ly, z - lx * s + lz * c];
  const u0 = ((Math.abs(x * 7 + z * 13 + y) | 0) % 8) / 8, v0 = y / TH, v1 = (y + h) / TH, sol = o.solid;
  const uv = (k, len) => sol ? [0, 0, 0, 0] : [u0 + k * 0.25, v0, u0 + k * 0.25 + Math.round(len / TW * 8) / 8, v1];
  L.quad(P(-a, y, b), P(a, y, b), P(a, y + h, b), P(-a, y + h, b), tint, uv(0, w)); L.quad(P(a, y, -b), P(-a, y, -b), P(-a, y + h, -b), P(a, y + h, -b), tint, uv(2, w));
  L.quad(P(a, y, b), P(a, y, -b), P(a, y + h, -b), P(a, y + h, b), tint, uv(1, d)); L.quad(P(-a, y, -b), P(-a, y, b), P(-a, y + h, b), P(-a, y + h, -b), tint, uv(3, d));
  if (o.top !== false) L.quad(P(-a, y + h, b), P(a, y + h, b), P(a, y + h, -b), P(-a, y + h, -b), o.top ?? shade(tint, 0.62), [0, 0, 0, 0]);
}
/** n 角形の点列（正面から右回りに奥へ）。phase=0 で頂点が正面。 */
function ngon(n, r, phase = 0, sx = 1, sz = 1) { const o = []; for (let i = 0; i < n; i++) { const t = i / n * TAU + phase; o.push([r * sx * Math.sin(t), r * sz * Math.cos(t)]); } return o; }

const LMS = []; // 名所ごとの組み立て関数

// ───────── 1. 東京タワー ─────────
LMS.push(function tokyoTower() {
  const l = LM.tokyotower, S = new Site(l.x, l.z, 0, null, { s: getB('t:tokyotower', false) }), s = S.s, m = S.m;
  const OR = C.orange, WH = 0xeeeae2, hw = y => 24 * Math.exp(-0.0137 * y), band = y => y < 88 ? OR : (Math.floor((y - 88) / 13) % 2 ? OR : WH);
  // 4 本の脚（格子の柱）
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const cs = (y, i) => { const o = hw(y), lw = lerp(7.2, 5.6, y / 40); return [sx * (o - (i & 1 ? lw : 0)), sz * (o - (i & 2 ? lw : 0))]; };
    for (let k = 0; k < 4; k++) {
      const y0 = k * 10, y1 = y0 + 10;
      for (let i = 0; i < 4; i++) { const a = cs(y0, i), b = cs(y1, i); s.strut(a[0], y0, a[1], b[0], y1, b[1], 0.55, OR); }
      for (const [i, j] of [[0, 1], [1, 3], [3, 2], [2, 0]]) { const a = cs(y0, i), b = cs(y0, j), c = cs(y1, i), e = cs(y1, j); s.strut(a[0], y0, a[1], e[0], y1, e[1], 0.28, OR); s.strut(b[0], y0, b[1], c[0], y1, c[1], 0.28, OR); s.strut(c[0], y1, c[1], e[0], y1, e[1], 0.3, OR); }
    }
    const f = hw(0) - 3.6; m.box(9, 6, 9, sx * f, -1, sz * f, C.concrete); S.col(sx * f, sz * f, 4.5, 4.5, -4, 2, 'stone'); S.col(sx * f, sz * f, 3.4, 3.4, 2, 12, 'metal');
  }
  // 脚の間のアーチと、その上の横桁
  for (let f = 0; f < 4; f++) {
    const a = f * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a), P = (u, y, w) => [u * ca + w * sa, y, -u * sa + w * ca], xa = hw(16) - 6.4; let prev = null;
    for (let i = 0; i <= 12; i++) {
      const t = -1 + i / 6, y = 37 - 21 * t * t, p = P(t * xa, y, hw(y) - 0.3);
      if (prev) s.strut(prev[0], prev[1], prev[2], p[0], p[1], p[2], 0.5, OR);
      if (i % 2 === 0 && i > 0 && i < 12) { const q = P(t * xa, 40, hw(40)); s.strut(p[0], p[1], p[2], q[0], q[1], q[2], 0.24, OR); }
      prev = p;
    }
    for (const y of [40, 43.5]) { const p = P(-hw(y), y, hw(y)), q = P(hw(y), y, hw(y)); s.strut(p[0], p[1], p[2], q[0], q[1], q[2], 0.42, OR); }
    for (let i = 0; i < 8; i++) { const u0 = -1 + i / 4, u1 = u0 + 0.25, p = P(u0 * hw(40), i % 2 ? 43.5 : 40, hw(41.7)), q = P(u1 * hw(40), i % 2 ? 40 : 43.5, hw(41.7)); s.strut(p[0], p[1], p[2], q[0], q[1], q[2], 0.24, OR); }
  }
  // 上の格子
  const ys = [43.5, 52, 61, 70, 79, 88, 96, 105, 114, 123, 132, 141, 148, 156, 165];
  for (let k = 0; k < ys.length - 1; k++) {
    const y0 = ys[k], y1 = ys[k + 1], a = hw(y0), b = hw(y1), col = band((y0 + y1) / 2), t = lerp(0.5, 0.26, k / 14);
    for (let f = 0; f < 4; f++) {
      const an = f * Math.PI / 2, ca = Math.cos(an), sa = Math.sin(an), P = (u, y, w) => [u * ca + w * sa, y, -u * sa + w * ca];
      const p0 = P(-a, y0, a), p1 = P(a, y0, a), q0 = P(-b, y1, b), q1 = P(b, y1, b), mid = P(0, y1, b);
      s.strut(p0[0], p0[1], p0[2], q0[0], q0[1], q0[2], t * 1.25, col); s.strut(q0[0], q0[1], q0[2], q1[0], q1[1], q1[2], t * 0.8, col);
      s.strut(p0[0], p0[1], p0[2], mid[0], mid[1], mid[2], t * 0.6, col); s.strut(p1[0], p1[1], p1[2], mid[0], mid[1], mid[2], t * 0.6, col);
    }
  }
  s.box(3.2, 80, 3.2, 0, 48, 0, 0xd8d4cc);
  // 展望台
  const dk = hw(90) + 2.8; s.box(dk * 2, 8.5, dk * 2, 0, 90.2, 0, WH); s.box(dk * 2 + 0.2, 1.5, dk * 2 + 0.2, 0, 92.2, 0, 0x2f3a44); s.box(dk * 2 + 0.2, 1.5, dk * 2 + 0.2, 0, 88.6, 0, 0x2f3a44); s.box(dk * 2 + 1, 0.4, dk * 2 + 1, 0, 94.6, 0, OR);
  s.cyl(4.6, 4.2, 5, 0, 149.5, 0, WH, 8, 0, Math.PI / 8); s.cyl(4.7, 4.7, 1.2, 0, 150, 0, 0x2f3a44, 8, 0, Math.PI / 8);
  // アンテナ
  [[165, 172, 1.5, WH], [172, 179, 1.3, OR], [179, 186, 1.0, WH], [186, 193, 0.7, OR], [193, 200, 0.35, WH]].forEach(([a, b, r, c]) => s.cyl(r * 0.85, r, b - a, 0, (a + b) / 2, 0, c, 6));
  for (const y of [168, 176, 183]) s.box(3.4, 0.25, 3.4, 0, y, 0, 0x9a9a98);
  // 足もとの建物
  m.box(30, 16, 21, 0, 5, 0, 0xcfc9bc); for (let i = 0; i < 3; i++) m.box(30.2, 1.5, 21.2, 0, 4 + i * 3.6, 0, 0x2f3a44); m.box(31, 0.5, 22, 0, 13.2, 0, 0xb9b4a8);
  m.box(12, 0.4, 4, 0, 4.2, 12.5, OR); for (const sx of [-1, 1]) m.box(0.4, 4.2, 0.4, sx * 5.5, 2.1, 14, 0xcfc9bc); m.box(8, 3.4, 0.2, 0, 1.7, 10.6, 0x1d2a33);
  S.col(0, 0, 15, 10.5, -3, 13.4, 'stone'); S.sign('東京タワー', 0, 5.4, 14.56, 7, 1.1, 0, { bg: '#d2552b', fg: '#ffffff' });
  ST.beacons.push([S.x, S.y + 200.5, S.z]); for (const sx of [-1, 1]) for (const sz of [-1, 1]) ST.beacons.push([S.x + sx * dk, S.y + 95.2, S.z + sz * dk]);
  info(S, 'tokyotower', 9, 26, 0);
});

// ───────── 2. 東京スカイツリー ─────────
LMS.push(function skytree() {
  const l = LM.skytree, cx = l.x, cz = l.z, S = new Site(cx, cz, 0, null, { s: getB('t:skytree', false) }), s = S.s, m = S.m, WH = 0xdfe8ee;
  // 断面は下が三角（南が平らな辺）、上が円
  const rad = (y, t) => { const k = ((t % (TAU / 3)) + TAU / 3) % (TAU / 3) - TAU / 6, mm = clamp(y / 185, 0, 1), sm = mm * mm * (3 - 2 * mm); return lerp(lerp(11.5, 9.5, mm) / Math.cos(k) * 0.98, lerp(15, 9.2, clamp(y / 204, 0, 1)), sm); };
  const N = 12, lv = []; for (let y = 0; y <= 204; y += 12) lv.push(y);
  const pt = (j, i) => { const t = (i % N) / N * TAU + TAU / 6, r = rad(lv[j], t); return [r * Math.sin(t), lv[j], r * Math.cos(t)]; };
  for (let j = 0; j < lv.length - 1; j++) for (let i = 0; i < N; i++) {
    const a = pt(j, i), b = pt(j, i + 1), c = pt(j + 1, i), e = pt(j + 1, i + 1), k = j / lv.length;
    s.tube(a[0], a[1], a[2], c[0], c[1], c[2], lerp(0.6, 0.36, k), WH, 5); s.strut(c[0], c[1], c[2], e[0], e[1], e[2], 0.3, WH);
    s.strut(a[0], a[1], a[2], e[0], e[1], e[2], 0.24, WH); s.strut(b[0], b[1], b[2], c[0], c[1], c[2], 0.24, WH);
  }
  lathe(s, 0, 0, [[0, 4.4], [204, 4.2], [262, 3.8]], 10, 0xcfd6da);
  const dcol = j => j === 1 || j === 3 ? 0x2c3a46 : WH;
  lathe(s, 0, 0, [[203, 9.2], [206, 12.2], [209, 12.8], [211, 13.1], [215, 13.6], [217, 12.6], [219, 8.6]], 20, dcol, { cap: true });
  for (let j = 0; j < 4; j++) for (let i = 0; i < N; i++) { const t0 = i / N * TAU, t1 = (i + 1) / N * TAU, y0 = 219 + j * 10.7, y1 = y0 + 10.7, r0 = lerp(8.4, 6.6, j / 4), r1 = lerp(8.4, 6.6, (j + 1) / 4); s.strut(r0 * Math.sin(t0), y0, r0 * Math.cos(t0), r1 * Math.sin(t1), y1, r1 * Math.cos(t1), 0.24, WH); s.strut(r0 * Math.sin(t1), y0, r0 * Math.cos(t1), r1 * Math.sin(t0), y1, r1 * Math.cos(t0), 0.24, WH); s.strut(r0 * Math.sin(t0), y0, r0 * Math.cos(t0), r1 * Math.sin(t0), y1, r1 * Math.cos(t0), 0.34, WH); }
  lathe(s, 0, 0, [[261, 6.4], [264, 8.8], [267, 9.3], [271, 9.6], [273, 8.2], [275, 4.6]], 18, dcol, { cap: true });
  lathe(s, 0, 0, [[275, 4.2], [283, 3.3], [300, 3.0], [330, 2.4], [352, 2.0], [353, 1.3], [372, 1.05], [380, 0.3]], 8, WH, { cap: true });
  for (const y of [296, 318, 340, 352]) s.cyl(3.6, 3.6, 0.5, 0, y, 0, 0xbfc8ce, 10);
  // 足もと（三角形の低い建物）
  const tri = ngon(3, 30, Math.PI / 3); prism(m, tri, -3, 6.5, 0xd5d9d6, 0xb9bdb8); prism(m, ngon(3, 30.3, Math.PI / 3), 2.2, 4.6, 0x2c3a46, false);
  S.colR(0, 0, 14.5, -3, 6.5, 'stone'); for (let i = 0; i < 3; i++) { const t = i * TAU / 3 + Math.PI / 3; S.colR(Math.sin(t) * 19, Math.cos(t) * 19, 7, -3, 6.5, 'stone'); S.colR(Math.sin(t) * 9, Math.cos(t) * 9, 11, -3, 6.5, 'stone'); }
  S.sign('東京スカイツリー', 0, 3.4, 15.36, 9, 1.1, 0, { bg: '#dfe8ee', fg: '#2a3a5a' });
  ST.beacons.push([S.x, S.y + 380.5, S.z], [S.x + 13.6, S.y + 216, S.z], [S.x - 13.6, S.y + 216, S.z], [S.x, S.y + 216, S.z + 13.6], [S.x, S.y + 216, S.z - 13.6], [S.x + 9.6, S.y + 272, S.z], [S.x - 9.6, S.y + 272, S.z]);
  info(S, 'skytree', 8, 18.5, 0);
});

// ───────── 3. 浅草寺と雷門 ─────────
const SHOPS = ['人形焼', '雷おこし', '扇子', 'だんご', '煎餅', '提灯', '手ぬぐい', 'おもちゃ', '草履', '飴', 'かんざし', '甘酒'];
/** 店先の品: 店ごとに形がちがう */
function stall(m, nm, sx, z, r) {
  const y = 0.8, pal = { 人形焼: [0xb87a3a, 0xa8682e], 雷おこし: [0xd9b26a, 0xc8923e], 扇子: [0xc8553a, 0x3a5a8a, 0xe3d8bd], だんご: [0xe8dcc0, 0x7a9a4a, 0xd98a9a], 煎餅: [0xb8783a, 0x8a5428], 提灯: [0xc8281e, 0xf3e6c0], 手ぬぐい: [0x2a4a7a, 0xe3d8bd, 0xb84a4a, 0x4a7a6a], おもちゃ: [0xd9a441, 0x3a7ab0, 0xc8553a, 0x5a9a5a], 草履: [0x8a2a2a, 0x2a3a5a], 飴: [0xe05a5a, 0xf0c040, 0x60b070, 0xf0f0e0], かんざし: [0xc9a13b, 0xc8553a, 0xe8a0b8], 甘酒: [0x7a4a2a, 0xe3d8bd] }[nm] || [0xd9a441];
  const pick = () => pal[(r() * pal.length) | 0];
  for (let t = 0; t < 3; t++) { const zc = z + (t - 1) * 0.72, xc = sx * 3.95; m.box(0.62, 0.05, 0.66, xc, y + 0.03, zc, 0x6a5038); for (const s of [-1, 1]) m.box(0.62, 0.1, 0.02, xc, y + 0.07, zc + s * 0.33, 0x7a5c40); m.box(0.02, 0.1, 0.12, sx * 3.63, y + 0.13, zc, 0xf6f2e6); m.box(0.022, 0.03, 0.08, sx * 3.628, y + 0.14, zc, 0xb83020);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { if (r() < 0.1) continue; const x = xc + (i - 1.5) * 0.135, zz = zc + (j - 1.5) * 0.145, c = pick();
      if (nm === '煎餅' || nm === '人形焼') m.cyl(0.055, 0.055, 0.02, x, y + 0.07 + r() * 0.02, zz, c, 10); else if (nm === '飴' || nm === 'だんご') m.sphere(0.045, x, y + 0.1, zz, c, 8); else if (nm === '草履') m.box(0.11, 0.03, 0.05, x, y + 0.07, zz + (j & 1 ? -0.03 : 0.03), c); else if (nm === '扇子' || nm === 'かんざし') m.box(0.12, 0.015, 0.03, x, y + 0.075, zz, c, 0, (r() - 0.5) * 0.5); else if (nm === '甘酒') { m.cyl(0.04, 0.032, 0.09, x, y + 0.1, zz, c, 10); } else { const h = 0.05 + r() * 0.06; m.box(0.11, h, 0.11, x, y + 0.055 + h / 2, zz, c, 0, (r() - 0.5) * 0.3); } } }
  // 軒からつるした品
  for (let i = 0; i < 6; i++) { const zz = z - 0.95 + i * 0.38, c = pick(); if (nm === '手ぬぐい') m.box(0.02, 0.5, 0.3, sx * 4.5, 2.3, zz, c); else if (nm === '扇子' || nm === 'おもちゃ' || nm === '提灯') { m.box(0.008, 0.18, 0.008, sx * 4.3, 2.75, zz, 0x3a2a20); m.sphere(0.08, sx * 4.3, 2.6, zz, c, 8); } }
}
LMS.push(function sensoji() {
  const K = LM.kaminarimon, [hx, hz] = [3974, -3277], S = new Site(K.x, K.z, faceDir(K.x - hx, K.z - hz)), len = Math.hypot(hx - K.x, hz - K.z), m = S.m, r = rng(77);
  // 雷門（切妻の八脚門）
  gate2(S, { w: 11.4, d: 5, h1: 5.7, roofH: 4.4, bays: 3, open: 1, over: 2.3, top: 'kiri', backNiche: true, doors: false });
  bigLantern(S, 0, 1.95, 0, 1.66, 3.9, C.red, '雷門', '風雷神門', { rod: 0.5 });
  statue(S, 'nio_un', 3.8, 0.5, 1.3, 0, 1.5, 0x4f6a52, false) || figure(m, 3.8, 0.5, 1.3, 2.6, 0x4f6a52, { head: 0x5f7a5e, armY: 1.5, armOut: 0.5 }); m.tube(3.0, 2.6, 1.3, 3.8, 3.5, 1.3, 0.2, C.white, 6); m.tube(3.8, 3.5, 1.3, 4.6, 2.6, 1.3, 0.2, C.white, 6); // 風神
  statue(S, 'nio_a', -3.8, 0.5, 1.3, 0, 1.5, 0x8f3a2e, false) || figure(m, -3.8, 0.5, 1.3, 2.6, 0x8f3a2e, { head: 0xa0483a, armY: 1.5, armOut: 0.5 }); for (let i = 0; i < 6; i++) m.cyl(0.16, 0.16, 0.12, -3.8 + Math.cos(i * 0.6 + 0.1) * 0.95, 2.6 + Math.sin(i * 0.6 + 0.1) * 0.95, 1.15, C.gold, 6, Math.PI / 2); // 雷神
  for (const sx of [-1, 1]) statue(S, 'kongzi', sx * 3.8, 0.5, -1.3, Math.PI, 1.3, 0x8a6a48, false) || figure(m, sx * 3.8, 0.5, -1.3, 2.3, C.bronze, { ry: Math.PI });
  S.sign('金龍山', 0, 6.35, 2.72, 2.2, 0.7, 0, { bg: '#2a2420', fg: '#c9a13b', min: true, border: '#c9a13b' });
  info(S, 'kaminarimon', 8.4, 3.6, 0);
  // 仲見世（幅 7m の参道の両側に 2.5m 間口の店）
  const zEnd = -(len - 106), paveCol = (i, j) => (i + j) % 2 ? 0xb4aea2 : 0xafa99d;
  drape(S, -3.5, zEnd - 4, 3.5, -3.2, paveCol, 3.5);
  const rows = [[-8.5, -36], [-41, -68.5], [-73.5, zEnd]]; let si = 0;
  for (const [za, zb] of rows) for (const sx of [-1, 1]) {
    const n = Math.max(1, Math.floor((za - zb) / 2.5)), L = n * 2.5, zc = za - L / 2, T = S.on(0, zc), tm = T.m;
    tm.box(3.1, 0.14, L, sx * 5, 0.07, 0, C.stone); tm.box(0.2, 3.2, L, sx * 6.45, 1.6, 0, 0x9c3528); tm.box(0.3, 1.0, L + 0.2, sx * 3.62, 3.6, 0, C.verm); tm.box(2.9, 0.9, L + 0.2, sx * 5.15, 3.65, 0, 0xd9cdb0);
    tm.gable(L + 0.6, 1.1, 4.4, sx * 5, 4.1, 0, C.copper, Math.PI / 2, 0xd9cdb0); tm.box(0.14, 0.1, L + 0.6, sx * 2.82, 4.08, 0, C.plaster);
    for (let i = 0; i <= n; i++) { const z = L / 2 - i * 2.5; tm.box(3.0, 3.2, 0.14, sx * 5, 1.6, z, 0x9c3528); chochin(T, sx * 3.42, 2.45, z, 0.15, 0.4, i % 4 === 0 ? C.paper : C.red, C.black, 6); }
    for (let i = 0; i < n; i++) {
      const z = L / 2 - (i + 0.5) * 2.5, nm = SHOPS[si++ % SHOPS.length];
      tm.box(0.7, 0.78, 2.2, sx * 3.95, 0.39, z, C.wood); for (let k = 0; k < 5; k++) tm.box(0.03, 0.40 + r() * 0.02, 0.43, sx * (3.72 + (k & 1) * 0.02), 2.87, z + (k - 2) * 0.468, i % 3 ? C.red : 0x2a3a5a, 0, (r() - 0.5) * 0.12); tm.box(0.05, 0.05, 2.34, sx * 3.72, 3.1, z, C.woodD); stall(tm, nm, sx, z, r);
      tm.box(0.06, 1.9, 2.2, sx * 6.3, 1.3, z, 0x6a5038); for (let k = 0; k < 4; k++) { tm.box(0.36, 0.03, 2.2, sx * 6.12, 0.75 + k * 0.42, z, 0x7a5c40); const c0 = [0xd9a441, 0xc8553a, 0xe3d8bd, 0x4f7a8a, 0x8a4a5a][(r() * 5) | 0]; for (let q = 0; q < 8; q++) { if (r() < 0.12) continue; const h = 0.12 + r() * 0.2; tm.box(0.22, h, 0.12 + r() * 0.1, sx * 6.08, 0.77 + k * 0.42 + h / 2, z - 0.95 + q * 0.27, r() < 0.7 ? c0 : 0xeae2cc); } }
      T.sign(nm, sx * 3.45, 3.6, z, 1.9, 0.5, -sx * Math.PI / 2, { bg: '#f3e6c0', fg: '#8f2c22', min: true });
    }
    T.col(sx * 5, 0, 1.5, L / 2 + 0.1, -1, 5.2, 'wood');
  }
  // 宝蔵門
  const H = S.on(0, -(len - 89)); gate2(H, { w: 21, d: 8, h1: 7.4, h2: 5.6, roofH: 7.2, bays: 5, open: 3, over: 3.4, lower: true, pr: 0.5 });
  bigLantern(H, 0, 3.4, 0, 1.4, 3.6, C.red, '小舟町', null, { rod: 0.6 }); for (const sx of [-1, 1]) bigLantern(H, sx * 4.2, 4.1, 0, 0.85, 2.7, 0x3a3a34, null, null, { L: 'm', rod: 0.6 });
  for (const sx of [-1, 1]) { statue(H, sx > 0 ? 'nio_a' : 'nio_un', sx * 8.4, 0.4, 2.0, 0, 2.05, 0xa3503a, false) || figure(H.m, sx * 8.4, 0.4, 2.0, 3.6, 0x8f3a2e, { armY: 1.5, armOut: 0.5 }); H.m.box(1.5, 4.4, 0.3, sx * 8.4, 3.2, -4.25, C.straw); H.m.box(1.1, 0.5, 0.34, sx * 8.4, 5.2, -4.27, shade(C.straw, 0.8)); }
  drape(S, -9, -(len - 24), 9, -(len - 82), paveCol, 4.5);
  // 常香炉・手水舎
  jokoro(S.on(0, -(len - 46)), 1.3, true);
  const W = S.on(18, -(len - 52)); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { W.m.cyl(0.16, 0.18, 3.2, sx * 2.2, 1.6, sz * 1.6, C.woodD, 6); W.colR(sx * 2.2, sz * 1.6, 0.2, 0, 3.2, 'wood'); }
  roofC(W.m, 7, 5.6, 0, 3.2, 0, 1.9, C.kawara, { bw: 4.4, bd: 3.2, top: 'hip' }); W.m.box(2.6, 0.8, 1.5, 0, 0.4, 0, C.stoneD); W.m.box(2.2, 0.06, 1.1, 0, 0.8, 0, 0x5f8a94); W.col(0, 0, 1.3, 0.75, 0, 0.82, 'stone');
  // 本堂（急な大屋根）
  const M = S.on(0, -len); hall(M, { w: 34, d: 30, base: 2.6, wallH: 8, roofH: 17.5, over: 4.2, bays: 7, doors: 3, roof: 0x4a4f52, stepW: 15, lift: 2.4, pr: 0.5 });
  bigLantern(M, 0, 5.4, 15.4, 1.5, 3.8, C.red, '志ん橋', null, { rod: 0.9 });
  for (const sx of [-1, 1]) { stepsDown(M, sx * (34 + 4.2 * 0.9) / 2, 4, sx * Math.PI / 2, 5, 2.6); toro(S, sx * 11, -(len - 22), 3.2, C.bronze); }
  // 五重塔（本堂の西）
  pagoda(S.on(-59, -(len - 76)), { w: 9, h: 48 });
  for (const [x, z] of [[-24, -(len - 60)], [26, -(len - 62)], [-36, -(len - 30)], [38, -(len - 24)]]) tree(S, x, z, 9, 'broad', x);
  info(S, 'sensoji', 5.6, -(len - 72), -Math.PI / 2);
});

// ───────── 4. 東京駅 丸の内駅舎 ─────────
/** 奥まったガラスと、白い木の枠・桟（上げ下げ窓） */
const pane = (m, w, h, x, y, z) => { const k = Math.sign(z) || 1, F = 0xe9e4d8, b = 0.07; m.box(w, h, 0.04, x, y, z + 0.03 * k, 0x232c36); if (z < 0 && Math.abs(z) < 8) return; for (const s of [-1, 1]) { m.box(b, h, 0.13, x + s * (w / 2 - b / 2), y, z + 0.05 * k, F); m.box(w, b, 0.13, x, y + s * (h / 2 - b / 2), z + 0.05 * k, F); } m.box(w, b, 0.1, x, y + h * 0.06, z + 0.04 * k, F); m.box(b * 0.6, h, 0.08, x, y, z + 0.04 * k, F); m.box(w + 0.24, 0.12, 0.24, x, y - h / 2 - 0.05, z + 0.08 * k, 0xe6e0d2); };
LMS.push(function tokyoStation() {
  const l = LM.tokyostation, S = new Site(l.x, l.z, faceDir(-0.974, -0.225)), m = S.m, DX = 106; // 正面は皇居の方（西）
  S.y = Math.max(S.gl(-150, 0), S.gl(150, 0), S.gl(0, 10), 0) + S.y + 0.1;
  const BR = C.brick, BD = 0xe6e0d2, SL = C.slate, WIN = 0x232c36, H3 = 12.6, north = S.wz(DX, 0) < S.wz(-DX, 0) ? 1 : -1;
  const win = (x, z, sz, w = 1.15) => { [[2.5, 2.7], [6.5, 2.5], [10.5, 1.7]].forEach(([y, h], f) => { pane(m, w, h, x, y, z); if (sz > 0) m.box(w + 0.4, 0.26, 0.2, x, y + h / 2 + 0.13, z, BD); }); };
  // 本体（ドームの下は吹き抜けの広間なので分ける）
  for (const [x0, x1] of [[-159, -DX - 11], [-DX + 11, DX - 11], [DX + 11, 159]]) {
    const w = x1 - x0, cx = (x0 + x1) / 2;
    m.box(w, H3 + 3, 15, cx, H3 / 2 - 1.5, 0, BR); m.box(w + 0.1, 1.1, 15.3, cx, 0.55, 0, C.granite);
    for (const y of [4.5, 8.6]) m.box(w + 0.05, 0.3, 15.24, cx, y, 0, BD); m.box(w + 0.1, 0.55, 15.5, cx, H3 - 0.1, 0, BD);
    frust(m, w, 15.4, w, 8.5, cx, H3 + 0.17, H3 + 3.2, 0, SL); S.col(cx, 0, w / 2, 7.5, -3, H3 + 3.2, 'stone');
    for (let x = x0 + 1.5; x <= x1 - 1.4; x += 2.6) { if (Math.abs(x) < 10) continue; win(x, 7.5, 1); win(x, -7.5, -1); m.box(0.3, H3 - 1.2, 0.14, x + 1.3, H3 / 2 + 0.5, 7.52, BD); if (Math.round(x * 10) % 4 === 0) m.box(1.0, 1.0, 0.9, x, H3 + 1.2, 6.2, BD); }
  }
  // 中央（貴賓口）
  m.box(19, 15.2, 17, 0, 7.6, 0.6, BR); for (const y of [4.5, 8.6, 12.5]) m.box(19.1, 0.3, 17.2, 0, y, 0.6, BD); m.box(19.4, 0.6, 17.5, 0, 15.2, 0.6, BD);
  frust(m, 19.2, 17.2, 10, 6, 0, 15.5, 20.6, 0.6, SL); m.box(10.4, 0.35, 0.35, 0, 20.75, 0.6, C.copper);
  m.tri([-6.5, 15.5, 9.2], [6.5, 15.5, 9.2], [0, 19.4, 9.2], BR); for (const sx of [-1, 1]) m.strut(sx * 6.7, 15.5, 9.26, 0, 19.6, 9.26, 0.32, BD, 0.16); m.cyl(0.9, 0.9, 0.12, 0, 17.0, 9.28, BD, 12, Math.PI / 2);
  for (let i = -3; i <= 3; i++) if (Math.abs(i) > 1) win(i * 2.6, 9.12, 1); else { pane(m, 1.3, 2.6, i * 2.6, 6.6, 9.12); pane(m, 1.3, 1.8, i * 2.6, 10.6, 9.12); }
  m.box(8.4, 0.4, 3.2, 0, 4.4, 10.6, BD); for (const sx of [-1, 1]) for (const k of [0, 1]) { m.cyl(0.26, 0.3, 4.2, sx * (1.6 + k * 2.2), 2.1, 11.8, BD, 8); S.colR(sx * (1.6 + k * 2.2), 11.8, 0.32, 0, 4.4, 'stone'); }
  m.box(5.4, 3.6, 0.14, 0, 1.8, 9.14, 0x3a2c22); S.col(0, 0.6, 9.5, 8.5, -3, 20.6, 'stone');
  S.sign('東京駅', 0, 13.6, 9.28, 5.4, 1.3, 0, { bg: '#e6e0d2', fg: '#3a2c22', min: true, border: '#8f4a36' });
  // 両端の小塔
  for (const sx of [-1, 1]) { frust(m, 11.4, 15.8, 4.5, 7, sx * 153.5, H3 + 3.2, H3 + 7.6, 0, SL); m.box(4.7, 0.3, 0.3, sx * 153.5, H3 + 7.7, 0, C.copper); for (const sz of [-1, 1]) { m.cyl(0.8, 0.8, H3 + 2, sx * 158.4, H3 / 2 + 1, sz * 7.2, BR, 8); m.cone(1.0, 2.4, sx * 158.4, H3 + 3.2, sz * 7.2, C.copper, 8); } }
  // 南北のドーム
  for (const sx of [-1, 1]) {
    const T = S.at(sx * DX, 2), t = T.m, PH = 14.8, isN = sx === north;
    t.box(22, PH + 3, 0.9, 0, PH / 2 - 1.5, -8.55, BR); T.col(0, -8.55, 11, 0.45, -3, PH, 'stone');
    for (const k of [-1, 1]) { t.box(0.9, PH + 3, 18, k * 10.55, PH / 2 - 1.5, 0, BR); T.col(k * 10.55, 0, 0.45, 9, -3, PH, 'stone'); }
    const piers = [-10, -5.6, -1.9, 1.9, 5.6, 10], pw = [2, 1.2, 0.8, 0.8, 1.2, 2];
    piers.forEach((x, i) => { t.box(pw[i], 5 + 3, 0.9, x, 1, 8.55, BR); t.box(pw[i] + 0.1, 1.1, 1.0, x, 0.55, 8.55, C.granite); T.col(x, 8.55, pw[i] / 2, 0.45, -3, 5, 'stone'); });
    t.box(22, PH - 4.6, 0.9, 0, (PH + 4.6) / 2, 8.55, BR); T.col(0, 8.55, 11, 0.45, 4.6, PH, 'stone');
    for (const x of [-7.6, -3.65, 0, 3.65, 7.6]) for (let i = 0; i < 6; i++) { const a0 = i / 6 * Math.PI, a1 = (i + 1) / 6 * Math.PI, rr = 1.4; t.strut(x - Math.cos(a0) * rr, 4.0 + Math.sin(a0) * 0.9, 9.04, x - Math.cos(a1) * rr, 4.0 + Math.sin(a1) * 0.9, 9.04, 0.3, BD, 0.12); }
    for (const x of [-3.75, 0, 3.75]) { pane(t, 2.2, 3.0, x, 8.6, 9.02); t.box(2.6, 0.3, 0.2, x, 10.25, 9.04, BD); pane(t, 1.3, 1.5, x, 12.4, 9.02); }
    for (const k of [-1, 1]) { pane(t, 1.2, 2.4, k * 8, 8.4, 9.02); pane(t, 1.2, 1.5, k * 8, 12.4, 9.02); }
    for (const y of [5.2, 10.9]) t.box(22.1, 0.32, 18.2, 0, y, 0, BD); t.box(22.5, 0.6, 18.6, 0, PH, 0, BD);
    // 広間の中
    t.quad([-10.1, 0.09, 8.1], [10.1, 0.09, 8.1], [10.1, 0.09, -8.1], [-10.1, 0.09, -8.1], 0xd9cfb4); T.col(0, 0, 10.1, 8.1, -1, 0.09, 'tile');
    t.quad([10.1, 12.4, 8.1], [-10.1, 12.4, 8.1], [-10.1, 12.4, -8.1], [10.1, 12.4, -8.1], 0xe9dc9a); lathe(t, 0, 0, [[12.35, 7.4], [12.2, 7.0]], 8, 0xf3efe2, { phase: TAU / 16 });
    t.quad([-10.08, 0, -8.08], [10.08, 0, -8.08], [10.08, 12.4, -8.08], [-10.08, 12.4, -8.08], 0xe6dcc4); for (const k of [-1, 1]) t.quad2([k * 10.08, 0, 8.08], [k * 10.08, 0, -8.08], [k * 10.08, 12.4, -8.08], [k * 10.08, 12.4, 8.08], 0xe6dcc4);
    t.quad([10.08, 5.0, 8.08], [-10.08, 5.0, 8.08], [-10.08, 12.4, 8.08], [10.08, 12.4, 8.08], 0xe6dcc4);
    for (let i = -3; i <= 3; i++) { t.box(0.3, 1.0, 1.4, i * 1.5, 0.5, -5.6, 0xb9bcc0); T.col(i * 1.5, -5.6, 0.15, 0.7, 0, 1.0, 'metal'); }
    t.box(14, 1.6, 0.2, 0, 4.4, -7.9, 0x1d2a33); T.sign(isN ? '丸の内北口 改札' : '丸の内南口 改札', 0, 4.4, -7.78, 9, 1.0, 0, { bg: '#1d3a2a', fg: '#ffffff', neon: true });
    T.sign(isN ? '丸の内北口' : '丸の内南口', 0, 6.4, 9.04, 6, 0.9, 0, { bg: '#e6e0d2', fg: '#3a2c22', min: true });
    // 八角のドーム
    t.cyl(10.2, 10.2, 3.2, 0, PH + 1.9, 0, BR, 8, 0, Math.PI / 8); t.cyl(10.4, 10.4, 0.4, 0, PH + 3.5, 0, BD, 8, 0, Math.PI / 8);
    for (let i = 0; i < 8; i++) { const a = i * TAU / 8; t.cyl(0.8, 0.8, 0.14, Math.sin(a) * 9.46, PH + 1.9, Math.cos(a) * 9.46, WIN, 10, Math.PI / 2, a); }
    lathe(t, 0, 0, [[PH + 3.7, 10.3], [PH + 5.6, 9.7], [PH + 8.0, 8.2], [PH + 10.2, 5.8], [PH + 11.8, 2.9], [PH + 12.4, 1.1]], 8, SL, { phase: TAU / 16, cap: true });
    t.cyl(1.0, 1.1, 1.6, 0, PH + 13.1, 0, BD, 8); t.cone(1.3, 2.2, 0, PH + 15, 0, C.copper, 8);
    for (const k of [-1, 1]) { t.cyl(1.0, 1.0, 3.4, k * 10.3, PH + 1.6, 8.4, BR, 8); t.cone(1.25, 2.6, k * 10.3, PH + 4.6, 8.4, C.copper, 8); }
    T.col(0, 0, 11, 9, 5.2, PH + 12, 'stone');
  }
  drape(S, -159, 9.6, 159, 34, (i, j) => (i + j) % 2 ? 0xc9c4b8 : 0xbfbaae, 6);
  info(S, 'tokyostation', 14, 24, 0);
});
/** 東京駅の前の広場。駅は実際の建物に合わせて大きさを直すので、道に合わせる広場は別に、実際の座標のまま組む */
LMS.push(function ekimae() {
  const l = LM.tokyostation, S = new Site(l.x, l.z, faceDir(-0.974, -0.225));
  { // 駅前広場: 白い石の広場、芝生、けやき、街灯、石の長いす。道と建物は避ける
    const q = {}, w = {}, ok = (x, z, r) => { const X = S.wx(x, z), Z = S.wz(x, z); streetNear(X, Z, q, 6); if (q.i >= 0 && q.e < r) return false; roadNear(X, Z, w); return !(w.o && w.d < w.o.half + r) && bldGap(X, Z) > r + 0.6; };
    const kerb = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L / 3), ry = Math.atan2(x1 - x0, z1 - z0); for (let i = 0; i < n; i++) { const T = S.on(x0 + (x1 - x0) * (i + 0.5) / n, z0 + (z1 - z0) * (i + 0.5) / n, ry); T.m.box(0.28, 0.42, L / n + 0.02, 0, 0, 0, i % 2 ? 0xb9b4a8 : 0xaaa392); T.col(0, 0, 0.14, L / n / 2, -0.3, 0.21, 'stone'); } };
    const lawn = (x0, z0, x1, z1) => { drape(S, x0, z0, x1, z1, C.grass, 4, 0.09); kerb(x0, z0, x1, z0); kerb(x0, z1, x1, z1); kerb(x0, z0, x0, z1); kerb(x1, z0, x1, z1); };
    lawn(-55, 47, -29, 71); lawn(-55, 77, -29, 104);
    for (const [x0, x1] of [[-52, -32]]) for (let z = 50; z < 102; z += 8.5) for (const x of [x0, x1]) if (Math.abs(z - 74) > 4) tree(S, x, z, 8.5 + (z * 7 + x) % 3, 'broad', 1 + (z | 0) % 5);
    for (let x = 26; x < 140; x += 11) for (let z = 48; z < 112; z += 11) if (ok(x, z, 2.2)) { const T = S.on(x, z); T.m.cyl(0.95, 0.95, 0.1, 0, 0.03, 0, C.stoneD, 20); T.m.cyl(0.82, 0.82, 0.1, 0, 0.045, 0, 0x5b4a38, 20); tree(S, x, z, 7.5 + (x + z) % 3, 'broad', 1 + (x + z) % 5); }
    for (let z = 47; z <= 108; z += 16) for (const x of [-17, 12]) if (ok(x, z, 0.7)) { const T = S.on(x, z); lampPost(T, 0, 0, 4.2, 0x3c4038, 2); T.colR(0, 0, 0.2, 0, 4, 'metal'); }
    for (let z = 55; z <= 103; z += 16) for (const x of [-15.5, 10.5]) if (ok(x, z, 0.9)) { const T = S.on(x, z); for (const k of [-1, 1]) T.m.box(0.4, 0.4, 0.3, 0, 0.17, k * 1.1, C.graniteD); T.m.box(0.56, 0.12, 3.2, 0, 0.42, 0, C.granite); T.col(0, 0, 0.28, 1.6, -0.2, 0.48, 'stone'); } // 石の長いす
    for (let x = -12; x <= 8; x += 1.6) if (ok(x, 111, 0.2)) { const T = S.on(x, 111); T.m.cyl(0.09, 0.1, 0.85, 0, 0.4, 0, C.iron, 10); T.m.sphere(0.1, 0, 0.84, 0, C.iron, 8); T.colR(0, 0, 0.12, -0.2, 0.9, 'metal'); } // 車止め
  }
});
/** 石垣（下へ行くほど広がる）。w,d は上端の大きさ。 */
function ishigaki(L, w, d, x, z, y0, y1, bat = 0.14, ry = 0, col = C.stone, capCol = null) {
  L = L.S.lb('k'); const n = Math.max(1, Math.round((y1 - y0) / 1.15)), e = y => Math.pow(Math.max(0, y1 - y), 1.2) * bat * 2;
  for (let k = 0; k < n; k++) { const a = y0 + (y1 - y0) * k / n, b = y0 + (y1 - y0) * (k + 1) / n; frust(L, w + e(a), d + e(a), w + e(b), d + e(b), x, a, b, z, shade(col, k % 2 ? 1.05 : 0.94), ry, k === n - 1, capCol ?? shade(col, 1.08)); }
}
/** 飾りの街灯（橋の上など）。h=高さ */
function lampPost(S, x, z, h = 3.4, col = C.bronze, arms = 4, y = 0) {
  const s = S.s; s.cyl(0.09, 0.14, h, x, y + h / 2, z, col, 6); s.cyl(0.22, 0.26, 0.3, x, y + 0.15, z, col, 6);
  for (let i = 0; i < arms; i++) { const a = i / arms * TAU + (arms === 2 ? Math.PI / 2 : Math.PI / 4), ax = x + Math.sin(a) * 0.55, az = z + Math.cos(a) * 0.55; s.tube(x, y + h * 0.82, z, ax, y + h * 0.9, az, 0.035, col, 4); S.l.sphere(0.17, ax, y + h * 0.9 + 0.2, az, C.paper, 6); }
  S.l.sphere(0.21, x, y + h + 0.2, z, C.paper, 6);
  wood(S.at(x, z, 0, y).m, M => { // 台座の段、たて溝、つる草の腕木、ほやの受けと笠
    const ring = (a, b, t, v, n = 12) => M.cyl(a, b, t, 0, v, 0, col, n), hat = (px, py, pz, k) => { M.cyl(0.62 * k, 0.32 * k, 0.4 * k, px, py - 0.92 * k, pz, col, 10); M.cyl(0.66 * k, 0.66 * k, 0.08 * k, px, py - 0.7 * k, pz, col, 10); M.cone(0.55 * k, 0.42 * k, px, py + 1.08 * k, pz, col, 10); M.sphere(0.13 * k, px, py + 1.36 * k, pz, col, 6); };
    ring(0.31, 0.35, 0.08, 0.04, 8); ring(0.27, 0.31, 0.05, 0.1, 8); ring(0.21, 0.27, 0.07, 0.33); ring(0.16, 0.21, 0.06, 0.395); ring(0.185, 0.185, 0.035, 0.44); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; M.box(0.09, 0.17, 0.03, Math.sin(a) * 0.255, 0.21, Math.cos(a) * 0.255, col, a); }
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, c = Math.sin(a), d = Math.cos(a); M.tube(c * 0.132, 0.46, d * 0.132, c * 0.104, h * 0.72, d * 0.104, 0.017, col, 4); }
    for (const [v, a] of [[0.72, 0.15], [0.735, 0.12], [0.8, 0.13], [0.86, 0.14], [0.95, 0.12]]) ring(a, a * 0.86, 0.045, h * v);
    for (let i = 0; i < arms; i++) { const a = i / arms * TAU + (arms === 2 ? Math.PI / 2 : Math.PI / 4), c = Math.sin(a), d = Math.cos(a); let p = null; for (let k = 0; k <= 11; k++) { const t = k / 11, q = t < 0.6 ? [0.1 + 0.42 * Math.sin(t / 0.6 * 1.5), h * 0.7 + (h * 0.17) * (t / 0.6) ** 1.6] : [0.42 + 0.1 * Math.cos((t - 0.6) * 13), h * 0.87 - 0.02 - 0.1 * Math.sin((t - 0.6) * 13) * (1.2 - t)]; if (p) M.tube(c * p[0], p[1], d * p[0], c * q[0], q[1], d * q[0], 0.021, col, 5); p = q; } hat(c * 0.55, h * 0.9 + 0.2, d * 0.55, 0.17); }
    hat(0, h + 0.2, 0, 0.21);
  });
}
/** 折れ線の鋼材（アーチや塔）を、近くで見たときの組み立て材にする: 上下のフランジ、継ぎ目の添え板、びょうの列。Q: [x,y,z] の並び */
function steelFine(S, Q, col, t, t2, o = {}) {
  const dk = shade(col, 0.9), G = 3;
  for (let g = 0; g < Q.length - 1; g += G) {
    const P = Q.slice(g, g + G + 1), c = P[P.length >> 1], T = S.at(c[0], c[2]);
    wood(T.m, M => { for (let i = 0; i < P.length - 1; i++) {
      const A = P[i], B = P[i + 1], d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], L = Math.hypot(...d); if (L < 0.3) continue; for (let k = 0; k < 3; k++) d[k] /= L;
      let hx = d[2], hz = -d[0], hl = Math.hypot(hx, hz); if (hl < 0.03) { hx = 1; hz = 0; hl = 1; } hx /= hl; hz /= hl; const n = [-d[1] * hz, hz * d[0] - hx * d[2], hx * d[1]];
      const at = (u, a, b) => [A[0] + d[0] * u + hx * a + n[0] * b - c[0], A[1] + d[1] * u + n[1] * b, A[2] + d[2] * u + hz * a + n[2] * b - c[2]], bar = (u0, u1, a, b, w, q, k) => { const e = at(u0, a, b), f = at(u1, a, b); M.strut(e[0], e[1], e[2], f[0], f[1], f[2], w, k, q); };
      for (const e of [-1, 1]) bar(-0.02, L + 0.02, 0, e * t2 / 2, t * 1.34, 0.05, col);
      const m = Math.max(1, Math.round(L / 0.42)), rv = (u, b, z = 0.034) => { for (const e of [-1, 1]) bar(u - z / 2, u + z / 2, e * (t / 2 + 0.012), b, 0.03, z, dk); };
      for (let k = 0; k < m; k++) { const u = (k + 0.5) * L / m; rv(u, t2 / 2 - 0.1); rv(u, -t2 / 2 + 0.1); }
      if (o.splice !== false) { const w = Math.min(0.5, L * 0.2); bar(0, w, 0, 0, t + 0.045, t2 * 0.62, col); for (const u of [0.1, 0.24, 0.38]) if (u < w) for (const b of [-0.22, 0, 0.22]) { for (const e of [-1, 1]) bar(u - 0.02, u + 0.02, e * (t / 2 + 0.034), b * t2, 0.03, 0.04, dk); } }
    } });
  }
}
/** 橋の外側の桁を鋼の I 形に: 上下の張り出し、補剛材、びょう。off: 外の面までの距離 y0,y1: 桁の下と上 */
function girderFine(S, col, off, y0, y1) {
  const dk = shade(col, 0.9), n = Math.ceil(S.Lr / 8);
  for (const sx of [-1, 1]) for (let q = 0; q < n; q++) {
    const za = -S.Lr + q * 2 * S.Lr / n, zb = za + 2 * S.Lr / n, zc = (za + zb) / 2, xc = S.X(sx, zc), T = S.at(xc, zc), X = z => S.X(sx, z) + sx * off - xc;
    wood(T.m, M => { const k = Math.round((zb - za) / 1.5), w = (zb - za) / k; for (let i = 0; i < k; i++) { const a = za + i * w, b = a + w, xa = X(a), xb = X(b);
      for (const y of [y0 + 0.02, y1 - 0.02]) M.strut(xa + sx * 0.06, y, a - zc, xb + sx * 0.06, y, b - zc, 0.16, col, 0.05); M.box(0.13, y1 - y0 - 0.08, 0.035, xa + sx * 0.055, (y0 + y1) / 2, a - zc, col);
      for (let j = 0; j < 5; j++) { const u = (j + 0.5) / 5, z = a + w * u - zc, x = xa + (xb - xa) * u + sx * 0.012; for (const y of [y0 + 0.12, y1 - 0.12]) M.box(0.03, 0.036, 0.036, x, y, z, dk); } for (const y of [0.25, 0.42, 0.58, 0.75]) for (const e of [-0.07, 0.07]) M.box(0.03, 0.034, 0.034, xa + sx * 0.012, y0 + (y1 - y0) * y, a - zc + e, dk); } });
  }
}
/** 水から立つ橋脚: 丸い水切り、笠石、水ぎわの藻の帯。外の面は x + sx*w/2 */
function pierIn(S, x, z, sx, w, d, top, col = C.granite) {
  const m = S.m, wl = waterY(S.wx(x, z), S.wz(x, z)) - S.yy(x, 0, z), H = top - wl + 3, y = top - H / 2, e = x + sx * w / 2;
  m.box(w, H, d, x, y, z, col); m.cyl(d / 2, d / 2 * 1.05, H, e, y, z, col, 14); m.cyl(d / 2 + 0.14, d / 2 + 0.14, 0.3, e, top - 0.15, z, 0xcfcabc, 14); m.box(w + 0.02, 0.3, d + 0.28, x, top - 0.15, z, 0xcfcabc);
  m.cyl(d / 2 + 0.05, d / 2 + 0.07, 0.75, e, wl + 0.18, z, 0x4b5341, 14); m.box(w, 0.75, d + 0.12, x, wl + 0.18, z, 0x4b5341); m.cyl(d / 2 + 0.03, d / 2 + 0.04, 0.4, e, wl + 0.72, z, 0x8a8773, 14);
}

// ───────── 5. 皇居 二重橋・天守台 ─────────
LMS.push(function nijubashi() {
  const GR = C.granite, WH = C.plaster;
  // 正門石橋（めがね橋）: お堀の両岸の出っぱりを結ぶ、花崗岩の 2 連アーチ。局所 z が橋の向き（＋が皇居側）
  const S = new Site(170.2, 578.9, Math.atan2(14.6, 36.2), 7.15), m = S.m, L = 20.6, bw = 6.4, wl = -3.75; OWN.push({ x: S.x, z: S.z, r: 21 }, { x: 57, z: 549, r: 12 });
  MOUTH.push({ S, hw: bw, hl: L + 5 }); const Y = z => 0.12 + 0.55 * (1 - (z / L) ** 2), sp = 8.1, cz = 10.3, arc = u => wl + 0.3 + 3.0 * Math.sqrt(Math.max(0, 1 - u * u)), N = 28;
  for (let i = 0; i < N; i++) { // 橋の面と、アーチの上の壁
    const z0 = -L + i * 2 * L / N, z1 = z0 + 2 * L / N, y0 = Y(z0), y1 = Y(z1); m.quad([-bw, y0, z0], [-bw, y1, z1], [bw, y1, z1], [bw, y0, z0], i % 2 ? 0xc9c4b7 : 0xc1bcaf);
    S.col(0, (z0 + z1) / 2, bw + 0.3, L / N, Math.min(y0, y1) - 0.9, Math.max(y0, y1), 'stone');
    const bot = z => { const c = z < 0 ? -cz : cz, u = (z - c) / sp; return Math.abs(u) < 1 ? arc(u) : wl - 1.5; }, q0 = bot(z0), q1 = bot(z1);
    for (const sx of [-1, 1]) { const x = sx * bw, q = [[x, q0, z0], [x, q1, z1], [x, y1, z1], [x, y0, z0]]; if (sx < 0) m.quad(q[0], q[1], q[2], q[3], GR); else m.quad(q[1], q[0], q[3], q[2], GR); }
  }
  for (const c of [-cz, cz]) for (let i = 0; i < 16; i++) { // アーチの輪石と内側
    const u0 = -1 + i / 8, u1 = u0 + 1 / 8, z0 = c + u0 * sp, z1 = c + u1 * sp, y0 = arc(u0), y1 = arc(u1);
    m.quad([bw, y0, z0], [bw, y1, z1], [-bw, y1, z1], [-bw, y0, z0], shade(GR, 0.7)); m.quad([-bw, y0, z0], [-bw, y1, z1], [bw, y1, z1], [bw, y0, z0], shade(GR, 0.7));
    for (const sx of [-1, 1]) m.strut(sx * (bw + 0.05), y0 + 0.26, z0, sx * (bw + 0.05), y1 + 0.26, z1, 0.18, i % 2 ? 0xd2cdbf : 0xc4bfb1, 0.55);
  }
  for (const [z, d] of [[0, 4.4], [-L + 0.6, 3.2], [L - 0.6, 3.2]]) { m.box(bw * 2 - 0.02, 6, d, 0, wl + 0.6, z, GR); S.col(0, z, bw, d / 2, wl - 3, 0, 'stone'); }
  for (const sx of [-1, 1]) { // 橋脚の丸い水切り、石の欄干、飾りの街灯
    m.cyl(1.7, 1.95, 4.6, sx * bw, wl + 0.8, 0, GR, 12); m.cyl(1.95, 1.95, 0.3, sx * bw, wl + 3.2, 0, 0xcfcabc, 12);
    const x = sx * (bw - 0.1), n = 56; for (let i = 0; i <= n; i++) { const z = -L + i * 2 * L / n, big = i % 14 === 0; m.box(big ? 0.62 : 0.17, big ? 1.35 : 0.72, big ? 0.62 : 0.2, x, Y(z) + (big ? 0.67 : 0.52), z, GR); if (big) { m.box(0.78, 0.14, 0.78, x, Y(z) + 1.4, z, 0xcfcabc); lampPost(S, x, z, 2.7, 0x33413a, 4, Y(z) + 1.45); } }
    for (let i = 0; i < 14; i++) { const z0 = -L + i * L / 7, z1 = z0 + L / 7; for (const [h, t, w] of [[0.1, 0.24, 0.36], [0.98, 0.2, 0.36]]) m.strut(x, Y(z0) + h, z0, x, Y(z1) + h, z1, w, 0xc9c4b6, t); }
    S.col(x, 0, 0.18, L, -0.5, 1.8, 'stone');
  }
  // 正門: 橋を渡った先の高麗門と白い塀
  const Gt = S.at(0, 47, Math.PI), gy = 0; for (const e of [-1, 1]) { wall(Gt, e * 4.2, 0, e * 17, 0, 3, WH, { base: 0.9 }); Gt.m.box(0.7, 5.2, 0.7, e * 3.5, 2.6 + gy, 0, C.woodD); Gt.col(e * 3.5, 0, 0.4, 0.4, -1, 5.2, 'wood'); Gt.m.box(0.18, 4.2, 3.1, e * 3.1, 2.1, -1.6, 0x3a3028); Gt.col(e * 3.1, -1.6, 0.12, 1.5, -1, 4.2, 'wood'); }
  Gt.m.box(8.6, 0.6, 0.5, 0, 4.7, 0, C.woodD); roofK(Gt.m, 10.4, 4.6, 0, 5.2, 0, 1.7, C.kawara, { bw: 8 });
  drape(S, -5.5, L + 0.4, 5.5, 60, C.gravel, 5); CLEAR.push([S.wx(0, 38), S.wz(0, 38), 21]);
  // 正門鉄橋（二重橋）: 奥のせまい堀にかかる、黒っぽい鉄のアーチ橋
  const I = new Site(57, 549.4, 0, 7.02), s = I.s, FE = 0x3d4a44, R = 11.2, iw = 4.6, Z = z => 0.15 + 0.35 * (1 - (z / R) ** 2);
  MOUTH.push({ S: I, hw: iw, hl: R + 4 });
  for (let i = 0; i < 12; i++) { const z0 = -R + i * R / 6, z1 = z0 + R / 6; I.m.quad([-iw, Z(z0), z0], [-iw, Z(z1), z1], [iw, Z(z1), z1], [iw, Z(z0), z0], 0xb9b4a8); I.m.quad([iw, Z(z0) - 0.4, z0], [iw, Z(z1) - 0.4, z1], [-iw, Z(z1) - 0.4, z1], [-iw, Z(z0) - 0.4, z0], shade(FE, 0.7)); I.col(0, (z0 + z1) / 2, iw + 0.2, R / 12, Math.min(Z(z0), Z(z1)) - 0.5, Math.max(Z(z0), Z(z1)), 'stone'); }
  for (const x of [-iw, -iw / 3, iw / 3, iw]) { let pv = null; for (let i = 0; i <= 14; i++) { const u = -1 + i / 7, z = u * (R - 1.4), y = -2.9 + 2.35 * Math.sqrt(Math.max(0, 1 - u * u * 0.98)); if (pv) s.strut(x, pv[0], pv[1], x, y, z, 0.2, FE, 0.34); s.strut(x, y, z, x, Z(z) - 0.2, z, 0.12, FE, 0.12); pv = [y, z]; } for (let i = 0; i < 12; i++) { const z0 = -R + i * R / 6, z1 = z0 + R / 6; s.strut(x, Z(z0) - 0.22, z0, x, Z(z1) - 0.22, z1, 0.24, FE, 0.44); } }
  for (const e of [-1, 1]) { I.m.box(iw * 2 + 1.6, 6.4, 2.2, 0, -3.1, e * (R - 0.6), GR); I.col(0, e * (R - 0.6), iw + 0.8, 1.1, -6, 0, 'stone'); }
  for (const sx of [-1, 1]) { const x = sx * (iw - 0.05); for (let i = 0; i < 12; i++) { const z0 = -R + i * R / 6, z1 = z0 + R / 6, zm = (z0 + z1) / 2; for (const h of [0.12, 0.86, 1.12]) s.strut(x, Z(z0) + h, z0, x, Z(z1) + h, z1, 0.09, FE, 0.08); s.tube(x, Z(z0) + 0.12, z0, x, Z(z1) + 0.86, z1, 0.03, FE, 4); s.tube(x, Z(z0) + 0.86, z0, x, Z(z1) + 0.12, z1, 0.03, FE, 4); s.cyl(0.2, 0.2, 0.05, x, Z(zm) + 0.49, zm, 0xb08d3c, 10, 0, 0, Math.PI / 2); s.box(0.12, 1.15, 0.12, x, Z(z0) + 0.57, z0, FE); } I.col(x, 0, 0.1, R, -0.5, 1.6, 'metal'); for (const e of [-1, 1]) { I.m.box(0.9, 1.5, 0.9, x, 0.75, e * R, GR); lampPost(I, x, e * R, 3, FE, 4, 1.5); } }
  drape(I, -4, R + 0.3, 4, 24, C.gravel, 5); drape(I, -4, -26, 4, -R - 0.3, C.gravel, 5); CLEAR.push([57, 549, 30]);
  { // 正門の内側から鉄橋への道
    const ax = S.wx(0, 57), az = S.wz(0, 57), bx = 57, bz = 572, d = Math.hypot(bx - ax, bz - az), R2 = new Site(ax, az, Math.atan2(-(bx - ax), bz - az)); drape(R2, -4, -5, 4, d, C.gravel, 4); for (let k = 0; k <= d; k += 7) CLEAR.push([R2.wx(0, k), R2.wz(0, k), 6.5]); }
  // 伏見櫓と多聞: 鉄橋の北西、石垣の上
  const F = new Site(23, 529, 0, 7.05), TO = 4.4; ishigaki(F.m, 48, 9.4, 2, 0, -2, TO, 0.09); F.col(2, 0, 24.4, 5, -2, TO, 'stone'); CLEAR.push([10, 532, 20], [38, 532, 20]);
  const K = F.at(0, 0, 0, TO), y = K.m;
  y.box(9, 3.4, 7, 0, 1.7, 0, WH); y.box(9.1, 0.5, 7.1, 0, 0.25, 0, C.stoneD); roofC(y, 12, 10, 0, 3.4, 0, 2.2, C.kawara, { bw: 9, bd: 7, top: 'hip', under: WH, lift: 0.7 });
  y.box(6.4, 3.0, 4.8, 0, 5.6, 0, WH); roofC(y, 9.4, 7.8, 0, 7.1, 0, 2.9, C.kawara, { bw: 6.4, bd: 4.8, under: WH, lift: 0.7 });
  for (const sx of [-1, 1]) { y.box(0.3, 0.6, 0.5, sx * 2.6, 10.5, 0, C.gold); for (const k of [-1, 0, 1]) { y.box(0.7, 0.9, 0.1, k * 2.6, 2.0, 3.52, C.dark); y.box(0.6, 0.8, 0.1, k * 1.8, 5.8, 2.42, C.dark); } }
  for (const [x0, w] of [[14.5, 20], [-12, 16]]) { y.box(w, 2.8, 4.4, x0, 1.4, 0.4, WH); roofK(y, w + 0.6, 6.4, x0, 2.8, 0.4, 1.7, C.kawara, { bw: w, under: WH, lift: 0.3 }); for (let i = 0; i < w / 3 - 1; i++) y.box(0.5, 0.7, 0.1, x0 - w / 2 + 2 + i * 3, 1.7, 2.62, C.dark); }
  for (const [x, z, h] of [[-22, 9, 7], [-10, 9.6, 5.5], [20, 9.4, 6]]) tree(F, x, z, h, 'pine', x);
  info(S, 'nijubashi', -9.5, -L - 3.5, 0);
});
LMS.push(function tenshudai() {
  const l = LM.tenshudai, S = new Site(l.x, l.z, 0), m = S.m, H = 11, e = y => Math.pow(H - y, 1.2) * 0.3;
  ishigaki(m, 26, 24, 0, 0, -3, H, 0.15, 0, 0x9c978c, C.gravel);
  for (const [a, b] of [[-3, 3.7], [3.7, 7.4], [7.4, H]]) { const k = e(Math.max(0, a)) / 2 + (a < 0 ? 0.12 : 0); S.col(0, 0, 13 + k, 12 + k, a, b, 'stone'); }
  // 角の算木積み
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let k = 0; k < 9; k++) { const y = 0.6 + k * 1.15, o = e(y) / 2; m.box(k % 2 ? 2.2 : 1.1, 1.0, k % 2 ? 1.1 : 2.2, sx * (13 + o - (k % 2 ? 1.0 : 0.45)), y, sz * (12 + o - (k % 2 ? 0.45 : 1.0)), 0xb4afa2, 0, 0, 0); }
  // 南の登り口
  stepsDown(S, 0, 12, 0, 5.5, H, 0xa39e92, 'stone', { rise: 0.22, run: 0.42 });
  for (const sx of [-1, 1]) m.strut(sx * 3.1, H - 0.2, 12, sx * 3.1, S.gl(sx * 3.1, 33) - 0.3, 33.5, 0.7, 0x8d897f, 1.6);
  { const g = S.gl(3.1, 33) - 0.3, n = 18; for (const sx of [-1, 1]) for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, y = H - 0.2 + (g - H + 0.2) * t; S.col(sx * 3.1, 12 + 21.5 * t, 0.36, 21.5 / n / 2 + 0.02, y - 3, y + 1.0, 'stone'); } }
  const T = S.at(0, 0, 0, H);
  fence(T, -12.6, -11.6, 12.6, -11.6, 0.9, C.stoneD, { step: 2.5, rails: [0.8], mat: 'stone' }); fence(T, -12.6, -11.6, -12.6, 11.6, 0.9, C.stoneD, { step: 2.5, rails: [0.8], mat: 'stone' }); fence(T, 12.6, -11.6, 12.6, 11.6, 0.9, C.stoneD, { step: 2.5, rails: [0.8], mat: 'stone' });
  fence(T, -12.6, 11.6, -3.2, 11.6, 0.9, C.stoneD, { step: 2.5, rails: [0.8], mat: 'stone' }); fence(T, 3.2, 11.6, 12.6, 11.6, 0.9, C.stoneD, { step: 2.5, rails: [0.8], mat: 'stone' });
  for (const x of [-6, 6]) { T.m.box(1.6, 0.08, 0.45, x, 0.42, -6, C.wood); for (const k of [-1, 1]) T.m.box(0.1, 0.42, 0.4, x + k * 0.7, 0.21, -6, C.stoneD); T.col(x, -6, 0.8, 0.24, 0, 0.46, 'wood'); }
  info(S, 'tenshudai', 5.2, 35.5, 0);
});

// ───────── 6. 日本橋 ─────────
/** 麒麟（翼つき）と獅子の像。青銅。 */
function kirin(S, x, y, z, ry) {
  if (statue(S, 'kirin', x, y + 0.07, z, ry, 1.0)) return;
  const T = S.at(x, z, ry, y), s = T.s, B = C.bronze;
  s.sphere(0.42, 0, 0.55, 0, B, 8, 0.8, 1.0, 1.25); s.sphere(0.36, 0, 1.0, 0.42, B, 8, 0.8, 1.2, 0.8); s.tube(0, 1.25, 0.5, 0, 1.75, 0.72, 0.17, B, 6, 0.13);
  s.sphere(0.2, 0, 1.85, 0.84, B, 6, 0.8, 0.85, 1.3); s.cone(0.05, 0.36, 0, 2.1, 0.74, B, 4, -0.5); for (const k of [-1, 1]) { s.tube(k * 0.2, 0.4, 0.5, k * 0.22, 0, 0.62, 0.09, B, 5); s.box(0.06, 0.95, 0.6, k * 0.34, 1.55, -0.02, B, 0, -0.5, k * 0.5); s.box(0.05, 0.7, 0.4, k * 0.48, 1.42, -0.3, B, 0, -0.9, k * 0.6); }
  s.tube(0, 0.4, -0.5, 0, 0.9, -0.85, 0.07, B, 4);
}
function lion(S, x, y, z, ry) {
  if (statue(S, 'shishi', x, y + 0.09, z, ry, 1.4)) return;
  const T = S.at(x, z, ry, y), s = T.s, B = C.bronze;
  s.sphere(0.4, 0, 0.5, -0.15, B, 8, 0.85, 1.0, 1.1); s.sphere(0.34, 0, 0.95, 0.2, B, 8, 0.9, 1.15, 0.8); s.blob(0.36, 0, 1.45, 0.22, B, 1, 1, 1, 0.9); s.sphere(0.2, 0, 1.45, 0.48, B, 6, 0.9, 0.85, 1);
  for (const k of [-1, 1]) s.tube(k * 0.2, 0.75, 0.38, k * 0.22, 0, 0.5, 0.09, B, 5); s.box(0.5, 0.6, 0.08, 0, 0.42, 0.62, 0x6a6a52, 0, -0.12);
}
LMS.push(function nihonbashi() {
  const l = LM.nihonbashi, X = crossing('chuo', 'nihonbashi', l); OWN.push({ x: X.x, z: X.z, r: X.w / 2 / X.sin + 6, edge: C.granite }); const cor = X.cor, S = new Site(X.x, X.z, faceDir(X.dx, X.dz)), m = S.m, GR = C.granite; // 局所 z が道の向き
  const Lr = X.w / 2 / X.sin + 0.8, HL = Lr + 4.2, a = (Lr - 1.0) / 2, arc = u => -2.75 + 2.0 * Math.sqrt(Math.max(0, 1 - u * u));
  for (const sx of [-1, 1]) {
    const x = sx * (cor + 0.4);
    // 側面（2 連アーチ）
    for (const zc of [-(1.0 + a), 1.0 + a]) for (let i = 0; i < 10; i++) {
      const u0 = -1 + i / 5, u1 = u0 + 0.2, z0 = zc + u0 * a, z1 = zc + u1 * a, q = [[x, arc(u0), z0], [x, arc(u1), z1], [x, 0.3, z1], [x, 0.3, z0]];
      if (sx < 0) m.quad(q[0], q[1], q[2], q[3], GR); else m.quad(q[1], q[0], q[3], q[2], GR);
      m.strut(x + sx * 0.05, arc(u0) + 0.16, z0, x + sx * 0.05, arc(u1) + 0.16, z1, 0.14, 0xcfcabc, 0.4);
      m.quad2([x, arc(u0), z0], [x, arc(u1), z1], [x - sx * 3, arc(u1), z1], [x - sx * 3, arc(u0), z0], shade(GR, 0.6));
    }
    m.box(0.9, 5, 2.0, x - sx * 0.3, -1.6, 0, GR); m.cyl(0.9, 1.1, 3.6, x + sx * 0.2, -2.0, 0, GR, 8);
    for (const sz of [-1, 1]) m.box(0.9, 5, HL - Lr + 0.4, x - sx * 0.3, -1.6, sz * (Lr + (HL - Lr) / 2), GR);
    // 高欄
    m.box(0.62, 1.15, HL * 2, x, -0.315, 0, GR); m.box(1.3, 0.6, HL * 2, x - sx * 0.7, -0.33, 0, GR); // 歩道との間のすき間をふさぐ地覆
    m.box(0.6, 0.3, HL * 2, x, 0.4, 0, GR); m.box(0.56, 0.22, HL * 2, x, 1.2, 0, GR); for (let i = 0; i <= 40; i++) m.box(0.2, 0.62, 0.2, x, 0.82, -HL + i * HL / 20, 0xc6c1b4);
    S.col(x, 0, 0.32, HL, -0.4, 1.32, 'stone');
    // 親柱と像
    for (const zz of [-HL, 0, HL]) {
      m.box(1.5, 2.3, 1.5, x, 1.15, zz, GR); m.box(1.8, 0.25, 1.8, x, 2.4, zz, 0xcfcabc); m.box(1.7, 0.4, 1.7, x, 0.2, zz, 0xcfcabc); S.col(x, zz, 0.8, 0.8, -1, 2.5, 'stone');
      lampPost(S, x, zz, 3.3, C.bronze, 4, 2.5);
      if (zz === 0) { for (const k of [-1, 1]) { m.box(1.2, 1.5, 1.3, x, 0.75, k * 1.4, GR); kirin(S, x, 1.5, k * 1.5, k > 0 ? 0 : Math.PI); S.col(x, k * 1.4, 0.6, 0.65, -1, 1.5, 'stone'); } }
      else { const k = Math.sign(zz); m.box(1.3, 1.3, 1.5, x, 0.65, zz + k * 1.5, GR); lion(S, x, 1.3, zz + k * 1.5, k > 0 ? 0 : Math.PI); S.col(x, zz + k * 1.5, 0.65, 0.75, -1, 1.3, 'stone'); }
    }
    for (const zz of [-HL, -HL / 2, 0, HL / 2, HL]) { const big = zz % HL === 0, w = big ? 1.5 : 0.8, h = big ? 2.28 : 1.5, L2 = 0xd6d1c3, l2 = 0xc6c1b4; wood(S.at(x, zz).m, M => { // 親柱: 段の座と軒蛇腹、歯形の飾り、四面の鏡板
      for (const [y, e, t] of [[0.08, 0.32, 0.16], [0.44, 0.12, 0.06], [h - 0.06, 0.1, 0.08], [h - 0.18, 0.05, 0.05]]) M.box(w + e, t, w + e, 0, y, 0, y > 1 ? L2 : l2); if (!big) M.box(w + 0.2, 0.1, w + 0.2, 0, h + 0.03, 0, L2);
      const nd = Math.round(w / 0.13); for (let f = 0; f < 4; f++) { const c = Math.cos(f * Math.PI / 2), d = Math.sin(f * Math.PI / 2), P = (u, y, o, bw, bh, k = L2) => M.box(bw, bh, 0.05, u * c + (w / 2 + o) * d, y, -u * d + (w / 2 + o) * c, k, f * Math.PI / 2); for (let i = 0; i < nd; i++) P((i + 0.5) * w / nd - w / 2, h - 0.25, 0.02, 0.07, 0.07); const a = w * 0.34, y0 = 0.62, y1 = h - 0.42; for (const e of [-1, 1]) { P(e * a, (y0 + y1) / 2, 0.005, 0.07, y1 - y0); } P(0, y0, 0.005, a * 2 + 0.07, 0.07); P(0, y1, 0.005, a * 2 + 0.07, 0.07); if (big) { P(0, (y0 + y1) / 2, 0, a * 1.3, 0.34, 0x6a6c58); P(0, (y0 + y1) / 2, 0.012, a * 1.1, 0.22, 0x5f9484); } }
    }); }
    for (let q = -2; q < 2; q++) wood(S.at(x, (q + 0.5) * HL / 2).m, M => { // 高欄: ふくらみのある束と、手すりの繰形
      const h = HL / 2, n = 10; for (const [y, w, t] of [[0.58, 0.68, 0.05], [1.07, 0.62, 0.05], [1.33, 0.44, 0.05]]) M.box(w, t, h, 0, y, 0, 0xd0cbbd); for (let i = 0; i < n * 2; i++) { const z = -h / 2 + (i + 0.5) * h / n / 2; if (Math.abs(z) > h / 2 - 0.45) continue; M.cyl(0.055, 0.1, 0.2, 0, 0.88, z, 0xc6c1b4, 8); M.cyl(0.1, 0.06, 0.14, 0, 0.71, z, 0xc6c1b4, 8); M.cyl(0.09, 0.09, 0.04, 0, 1.0, z, 0xd0cbbd, 8); }
      const zz = (q + 0.5) * HL / 2; if (q === -1 || q === 0) { const k = (q ? -1 : 1) * (1.0 + a) - zz; M.box(0.34, 0.85, 0.5, sx * 0.06, arc(0) + 0.42, k, 0xcfcabc); M.box(0.42, 0.12, 0.62, sx * 0.06, arc(0) + 0.88, k, 0xcfcabc); } for (const y of [0.18, 0.05]) M.box(0.16, 0.08, h, sx * (y > 0.1 ? 0.32 : 0.26), y, 0, 0xcfcabc);
    });
    for (const zz of [-HL / 2, HL / 2]) { m.box(0.8, 1.5, 0.8, x, 0.75, zz, GR); lampPost(S, x, zz, 2.6, C.bronze, 2, 1.5); }
  }
  // 道路元標（車道の真ん中）
  S.lb('n').quad([-0.35, 0.1, 0.35], [0.35, 0.1, 0.35], [0.35, 0.1, -0.35], [-0.35, 0.1, -0.35], 0xffffff, signUV('日本国\n道路元標', 0.7, 0.7, { bg: '#6b5a32', fg: '#f0dfa8', min: true, border: '#c9a13b', px: 200 }));
  const R = S.on(-(cor + 3.2), -(HL + 3.5)); R.m.box(1.3, 0.5, 1.3, 0, 0.25, 0, GR); R.lb('n').quad([-0.5, 0.52, 0.5], [0.5, 0.52, 0.5], [0.5, 0.56, -0.5], [-0.5, 0.56, -0.5], 0xffffff, signUV('日本国\n道路元標', 0.7, 0.7, { bg: '#6b5a32', fg: '#f0dfa8', min: true, border: '#c9a13b', px: 200 })); R.col(0, 0, 0.65, 0.65, 0, 0.5, 'stone');
  S.sign('日本橋', -(cor + 0.4) + 0.78, 1.5, -HL, 0.5, 1.4, Math.PI / 2, { vertical: true, bg: '#b9b4a8', fg: '#2a2420', min: true });
  S.sign('日本橋', (cor + 0.4) - 0.78, 1.5, HL, 0.5, 1.4, -Math.PI / 2, { vertical: true, bg: '#b9b4a8', fg: '#2a2420', min: true });
  info(S, 'nihonbashi', -(cor + 3.2), -(HL + 6), Math.PI / 2);
});

// ───────── 7. 国会議事堂 ─────────
LMS.push(function diet() {
  const l = LM.diet, S = new Site(l.x, l.z - 11, face(90)), m = S.m, G = C.granite, GD = 0xa7a296, WIN = 0x2a3038, F = 2.0;
  S.y += Math.max(S.gl(-55, 0), S.gl(55, 0), S.gl(0, 16), S.gl(0, -16), 0) + 0.1;
  const block = (w, h, d, x, z) => { m.box(w, h + 3, d, x, h / 2 - 1.5, z, G); m.box(w + 0.3, F, d + 0.3, x, F / 2, z, GD); m.box(w + 0.7, 0.7, d + 0.7, x, h - 0.2, z, 0xc6c1b4); m.box(w - 1.5, 0.5, d - 1.5, x, h + 0.25, z, 0x8d897f); S.col(x, z, w / 2, d / 2, -3, h + 0.5, 'stone'); };
  const bays = (x0, x1, z, y0, y1, n) => { for (let i = 0; i < n; i++) { const x = lerp(x0, x1, (i + 0.5) / n); m.box(Math.abs(x1 - x0) / n * 0.42, y1 - y0, 0.14, x, (y0 + y1) / 2, z, WIN); m.box(Math.abs(x1 - x0) / n * 0.5, 0.3, 0.2, x, (y0 + y1) / 2 + 0.2, z, GD); } };
  block(30, 21, 30, 0, -2); for (const sx of [-1, 1]) { block(32, 14, 18, sx * 31, -4); block(15, 16.5, 28, sx * 54.5, -2); bays(sx * 15.5, sx * 46.5, 5.02, 3, 12.2, 11); bays(sx * 48, sx * 61, 12.02, 3, 14.5, 4); bays(sx * 15.5, sx * 46.5, -13.02, 3, 12.2, 11); for (const k of [-1, 1]) m.box(1.2, 16, 1.0, sx * (54.5 + k * 7), 8.2, 12, G); }
  bays(-13, 13, 13.02, 13, 19.5, 7);
  // 車寄せ（列柱）
  m.box(24, F + 3, 7, 0, F / 2 - 1.5, 16.4, GD); S.col(0, 16.4, 12, 3.5, -3, F, 'stone'); m.box(24, 1.8, 6.6, 0, 13, 16.2, G); m.box(24.6, 0.5, 7.2, 0, 14.1, 16.2, 0xc6c1b4);
  for (let i = 0; i < 8; i++) { const x = -10.5 + i * 3; m.cyl(0.62, 0.7, 10.1, x, F + 5.05, 18.6, 0xc6c1b4, 10); m.box(1.6, 0.4, 1.6, x, F + 0.2, 18.6, G); m.box(1.5, 0.35, 1.5, x, 12.0, 18.6, G); S.colR(x, 18.6, 0.75, F, 12, 'stone'); }
  for (const x of [-6, 0, 6]) { m.box(2.6, 6.4, 0.2, x, F + 3.2, 13.1, 0x4a3a28); m.box(3.0, 0.4, 0.3, x, F + 6.6, 13.1, GD); }
  stepsDown(S, 0, 19.9, 0, 22, F, G, 'stone');
  // 中央塔（段々のピラミッド）
  m.box(17, 7.5, 17, 0, 24.7, -2, G); for (let f = 0; f < 4; f++) { const a = f * Math.PI / 2; for (const u of [-1, 0, 1]) m.box(2.6, 4.6, 0.2, Math.sin(a) * 8.52 + Math.cos(a) * u * 4.6, 24.6, -2 + Math.cos(a) * 8.52 - Math.sin(a) * u * 4.6, WIN, a); for (const u of [-1.5, -0.5, 0.5, 1.5]) m.box(0.9, 6.6, 0.5, Math.sin(a) * 8.6 + Math.cos(a) * u * 4.6, 24.6, -2 + Math.cos(a) * 8.6 - Math.sin(a) * u * 4.6, 0xc6c1b4, a); }
  m.box(18, 0.7, 18, 0, 28.6, -2, 0xc6c1b4);
  for (let k = 0; k < 9; k++) m.box(16.4 - k * 1.5, 1.12, 16.4 - k * 1.5, 0, 29.5 + k * 1.1, -2, k % 2 ? G : 0xc0bbae);
  m.box(2.6, 1.4, 2.6, 0, 40.0, -2, GD); S.col(0, -2, 8.5, 8.5, 21, 40.6, 'stone');
  drape(S, -6, 22, 6, 52, 0xc4bfb2, 5); for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) tree(S, sx * 10, 26 + i * 7, 6, 'cedar', i);
  S.sign('国会議事堂', 0, 15.2, 19.85, 7, 1.0, 0, { bg: '#c6c1b4', fg: '#2a2420', min: true });
  info(S, 'diet', 8.5, 30, -Math.PI / 2);
});

// ───────── 8. 明治神宮 ─────────
LMS.push(function meijijingu() {
  const l = LM.meijijingu, [tx, tz] = ll(35.6715, 139.7003), W = 0x8a6a45, WD = 0x6f5438, WB = 0x9a7a52, CU = C.copper;
  const pth = [[tx, tz + 6], [tx, tz - 100], [l.x + 4, l.z + 78], [l.x, l.z + 60], [l.x, l.z + 30]];
  drapePath(pth, 9, C.gravel);
  const mk = (x, z, dx, dz) => new Site(x, z, faceDir(-dx, -dz));
  const crest = T => { for (const u of [-0.32, 0, 0.32]) T.s.cyl(0.26, 0.26, 0.06, u * 9, 12 * 0.9 + 0.3, 0.52, C.gold, 10, Math.PI / 2); };
  // 南の鳥居・大鳥居・三の鳥居（白木の明神鳥居）
  const T1 = mk(tx, tz - 4, 0, -1); torii(T1, { w: 9, h: 12, col: W, r: 0.6, capCol: 0x6a8a7c, baseCol: 0x6f5438 }); crest(T1);
  const d2 = [pth[2][0] - pth[1][0], pth[2][1] - pth[1][1]], T2 = mk(pth[1][0] + d2[0] * 0.2, pth[1][1] + d2[1] * 0.2, d2[0], d2[1]); torii(T2, { w: 9.1, h: 12, col: W, r: 0.6, capCol: 0x6a8a7c, baseCol: 0x6f5438 }); crest(T2);
  const T3 = mk(l.x, l.z + 44, 0, -1); torii(T3, { w: 7, h: 8.5, col: W, capCol: 0x6a8a7c, baseCol: 0x6f5438 });
  info(T1, 'meijijingu', 6.5, 5, 0);
  // 奉納の酒樽（参道の東）とワイン樽（西）
  const K = new Site(tx + 7.4, tz - 52, face(270)), k = K.m, r = rng(31);
  k.box(20.6, 0.5, 1.5, 0, 0.25, 0, WD); for (let i = 0; i <= 5; i++) k.box(0.2, 4.6, 0.2, -10 + i * 4, 2.3, -0.5, WD); roofK(k, 21.6, 2.6, 0, 4.6, 0, 0.9, CU, { bw: 20.6, under: WD, lift: 0.1 });
  for (let j = 0; j < 5; j++) for (let i = 0; i < 28; i++) { const x = -9.45 + i * 0.7, y = 0.86 + j * 0.7; k.cyl(0.33, 0.33, 0.74, x, y, 0, (i + j) % 3 ? C.straw : 0xefe8d6, 8, Math.PI / 2); k.box(0.3, 0.3, 0.02, x, y, 0.38, [0xb5392a, 0x2a3a5a, 0x24211f, 0xc9a13b, 0x4f7040][(r() * 5) | 0]); k.box(0.5, 0.08, 0.02, x, y - 0.22, 0.375, 0x2a2420); }
  K.col(0, 0, 10.3, 0.75, 0, 4.6, 'wood'); K.sign('奉献 清酒菰樽', -8.2, 4.25, 0.3, 3.4, 0.5, 0, { min: true });
  const K2 = new Site(tx - 7.4, tz - 52, face(90)), k2 = K2.m; k2.box(14.6, 0.5, 1.5, 0, 0.25, 0, WD); for (let i = 0; i <= 3; i++) k2.box(0.2, 3.4, 0.2, -7 + i * 4.67, 1.7, -0.5, WD); roofK(k2, 15.6, 2.6, 0, 3.4, 0, 0.8, CU, { bw: 14.6, under: WD, lift: 0.1 });
  for (let j = 0; j < 3; j++) for (let i = 0; i < 16; i++) { const x = -6.75 + i * 0.9, y = 0.95 + j * 0.86; k2.cyl(0.36, 0.42, 0.5, x, y, -0.25, 0x7a5a3a, 8, Math.PI / 2); k2.cyl(0.42, 0.36, 0.5, x, y, 0.25, 0x7a5a3a, 8, Math.PI / 2); k2.cyl(0.43, 0.43, 0.06, x, y, 0, 0x3a3a3a, 8, Math.PI / 2); }
  K2.col(0, 0, 7.3, 0.75, 0, 3.4, 'wood');
  // 社殿（南向き）
  const S = new Site(l.x, l.z, 0), m = S.m;
  drape(S, -23, -3, 23, 25, (i, j) => (i + j) % 2 ? 0xbdb7aa : 0xb4aea1, 4.6);
  gate2(S.on(0, 26), { w: 12, d: 6, h1: 5.4, h2: 3.2, roofH: 4.0, bays: 3, open: 1, post: W, body: WB, roof: CU, over: 2.6, doors: false });
  for (const sx of [-1, 1]) {
    wall(S, sx * 7.2, 26, sx * 24, 26, 3.4, WB, { cap: CU, t: 2.2, mat: 'wood' }); wall(S, sx * 24, 27, sx * 24, 8, 3.4, WB, { cap: CU, t: 2.2, mat: 'wood' }); wall(S, sx * 24, 2, sx * 24, -12, 3.4, WB, { cap: CU, t: 2.2, mat: 'wood' });
    const E = S.on(sx * 24, 5, sx * Math.PI / 2); for (const k of [-1, 1]) { E.m.cyl(0.24, 0.26, 4.4, k * 2.8, 2.2, 0, W, 8); E.colR(k * 2.8, 0, 0.3, 0, 4.4, 'wood'); } roofK(E.m, 8.4, 5, 0, 4.4, 0, 1.7, CU, { bw: 6, under: WD }); E.col(0, 0, 3.6, 1.5, 4.2, 6.2, 'wood');
    tree(S, sx * 15, 12, 13, 'broad', sx + 3); const tr = S.on(sx * 15, 12); tr.m.cyl(0.5, 0.5, 0.12, 0, 1.5, 0, C.white, 8); fence(tr, -1.6, 1.6, 1.6, 1.6, 0.7, W, { col: false }); fence(tr, -1.6, -1.6, 1.6, -1.6, 0.7, W, { col: false }); fence(tr, -1.6, -1.6, -1.6, 1.6, 0.7, W, { col: false }); fence(tr, 1.6, -1.6, 1.6, 1.6, 0.7, W, { col: false }); tr.col(0, 0, 1.6, 1.6, 0, 0.7, 'wood');
  }
  const Hd = S.on(0, -9); hall(Hd, { w: 26, d: 10, base: 1.2, wallH: 4.6, roofH: 5.6, post: W, body: WB, roof: CU, bays: 7, doors: 5, over: 2.8, kohai: 9, under: WD, fascia: 0xd8c79a, stepW: 12, door: 0x3a2c20, lattice: WD });
  Hd.m.box(2.6, 0.9, 1.0, 0, 1.2 + 0.45, 4.2, WD); Hd.col(0, 4.2, 1.3, 0.5, 1.2, 2.1, 'wood');
  for (const sx of [-1, 1]) hall(Hd.at(sx * 19, 1.5), { sub: true, w: 9, d: 7, base: 0.8, wallH: 3.6, roofH: 3.4, post: W, body: WB, roof: CU, bays: 3, doors: 1, over: 1.8, under: WD, fascia: 0xd8c79a, steps: false });
  hall(S.on(0, -25), { sub: true, w: 12, d: 9, base: 1.6, wallH: 4.2, roofH: 6.4, post: W, body: WB, roof: CU, bays: 3, doors: 1, over: 2.4, under: WD, fascia: 0xd8c79a, steps: false });
});

// ───────── 9. ハチ公前 ─────────
LMS.push(function hachiko() {
  const l = LM.hachiko, [x, z] = spot(l.x, l.z, 11), S = new Site(x, z, face(20)), m = S.m, B = 0x4a4636;
  drape(S, -11, -9, 11, 9, (i, j) => (i + j) % 2 ? 0xbdb8ac : 0xb3aea2, 1);
  // 像
  m.box(1.5, 0.3, 1.7, 0, 0.15, 0, C.graniteD); m.box(1.2, 1.3, 1.4, 0, 0.95, 0, C.granite); m.box(1.36, 0.14, 1.56, 0, 1.67, 0, C.graniteD); S.col(0, 0, 0.75, 0.85, 0, 1.74, 'stone');
  S.sign('忠犬ハチ公', 0, 0.95, 0.71, 0.9, 0.34, 0, { bg: '#5b5d4c', fg: '#e9d9a0', min: true });
  if (!statue(S, 'akita', 0, 1.8, 0.02, 0, 1.15, B)) {
  const d = S.at(0, 0, 0, 1.74).s; d.sphere(0.3, 0, 0.3, -0.12, B, 8, 0.9, 0.9, 1.1); d.sphere(0.27, 0, 0.58, 0.08, B, 8, 0.85, 1.25, 0.8); d.sphere(0.19, 0, 0.98, 0.16, B, 8); d.sphere(0.1, 0, 0.93, 0.33, B, 6, 0.9, 0.8, 1.3);
  for (const k of [-1, 1]) d.tube(k * 0.13, 0.5, 0.2, k * 0.14, 0, 0.3, 0.06, B, 5); d.cone(0.07, 0.16, 0.11, 1.18, 0.12, B, 4); d.cone(0.07, 0.15, -0.14, 1.1, 0.14, B, 4, 0, 0, 1.4); d.sphere(0.1, 0.16, 0.36, -0.42, B, 6);
  }
  // 緑の電車（待ち合わせの目印）
  const T = S.on(-6.6, -4.2, 0.35), t = T.m, GN = 0x5a8f55;
  t.box(7.2, 0.12, 1.9, 0, 0.06, 0, C.gravel); for (const k of [-1, 1]) T.s.box(7.2, 0.1, 0.07, 0, 0.17, k * 0.53, C.steel); for (let i = 0; i < 10; i++) t.box(0.2, 0.08, 1.6, -3.2 + i * 0.71, 0.12, 0, C.woodD);
  t.box(5.2, 0.55, 2.3, 0, 0.5, 0, 0x33363a); t.box(5.4, 2.1, 2.5, 0, 1.8, 0, GN); for (const k of [-1, 1]) t.cyl(1.25, 1.25, 2.1, k * 2.7, 1.8, 0, GN, 12); t.box(5.4, 0.22, 2.3, 0, 2.95, 0, 0xd8dccb); for (const k of [-1, 1]) t.cyl(1.15, 1.2, 0.22, k * 2.7, 2.95, 0, 0xd8dccb, 12);
  for (const sz of [-1, 1]) { for (let i = 0; i < 5; i++) t.box(0.8, 0.7, 0.06, -2.0 + i * 1.0, 2.15, sz * 1.26, 0x26323a); t.box(0.8, 1.7, 0.06, 2.4 * sz, 1.65, sz * 1.26, 0x3f6a42); }
  for (const k of [-1, 1]) { t.box(0.06, 0.6, 1.3, k * 3.94, 2.2, 0, 0x26323a); T.l.sphere(0.12, k * 3.96, 1.2, 0, C.paper, 6); }
  T.col(0, 0, 3.95, 1.25, 0, 3.1, 'metal'); T.sign('観光案内所', 0, 2.75, 1.27, 2.2, 0.32, 0, { bg: '#f2f0ea', fg: '#3f6a42' });
  bench(S, 5, -4, -0.6); bench(S, 6.5, 1.5, -Math.PI / 2); bench(S, -4.5, 5.5, 0.2);
  for (const [px, pz] of [[4.5, 5.5], [-8.5, 3]]) { const P = S.on(px, pz); P.m.cyl(1.1, 1.0, 0.55, 0, 0.27, 0, C.concrete, 10); P.m.blob(0.8, 0, 0.8, 0, C.leaf, 1, 1.2, 0.6, 1.2); P.m.blob(0.5, 0.3, 1.2, 0.2, 0xc86a7a, 0); P.colR(0, 0, 1.1, 0, 0.6, 'stone'); }
  tree(S, 8.5, -7, 7, 'broad', 2);
  info(S, 'hachiko', 2.6, 2.4, -0.4);
});

// ───────── 10. 高層ビル ─────────
LMS.push(function tocho() {
  const l = LM.tocho, S = new Site(l.x - 10, l.z, face(90)), m = S.m, G = 0xd6cfc0, GD = 0xbcb5a6; // 正面（+z）は東
  S.y += Math.max(S.gl(-30, 0), S.gl(30, 0), S.gl(0, 40), 0);
  gbox(S, 68, 20, 30, 0, -3, 0, GD); gbox(S, 56, 91, 22, 0, -3, 0, G); gbox(S, 15, 96, 24.5, 0, -3, 0, GD);
  for (const sx of [-1, 1]) {
    gbox(S, 19, 30, 19, sx * 18.5, 86, 0, G); for (const a of [-1, 1]) for (const b of [-1, 1]) gbox(S, 4, 12, 4, sx * 18.5 + a * 9, 86, b * 9, GD);
    gbox(S, 14.5, 21, 14.5, sx * 18.5, 114, 0, G, Math.PI / 4); gbox(S, 8.5, 8.5, 8.5, sx * 18.5, 133, 0, GD);
    S.s.cyl(0.25, 0.6, 9, sx * 18.5, 146, 0, C.steel, 6); ST.beacons.push([S.wx(sx * 18.5, 0), S.y + 151, S.wz(sx * 18.5, 0)]);
  }
  S.col(0, 0, 34, 15, -3, 20, 'stone'); S.col(0, 0, 28, 11, 20, 96, 'stone');
  m.box(20, 0.5, 4, 0, 5.4, 16.6, GD); for (const k of [-1, 1]) m.box(0.8, 5.4, 0.8, k * 9, 2.7, 18, GD); S.sign('東京都庁', 0, 6.6, 15.06, 6.4, 1.1, 0, { bg: '#d6cfc0', fg: '#2a2420', min: true });
  // 都民広場と議会棟（半円）
  const pc = 40; drape(S, -19, pc - 19, 19, pc + 2, (i, j) => (i + j) % 2 ? 0xc9c2b2 : 0xbdb6a6, 4.2);
  for (let i = 0; i < 9; i++) { const t = (-80 + i * 20) * D, x = Math.sin(t) * 22, z = pc + Math.cos(t) * 22; gbox(S, 7.9, 20, 7, x, -3, z, i % 2 ? G : GD, t); S.col(x, z, 3.95, 3.5, -3, 17, 'stone', t); }
  for (let i = 0; i <= 12; i++) { const t = (-84 + i * 14) * D, x = Math.sin(t) * 16.6, z = pc + Math.cos(t) * 16.6; m.cyl(0.42, 0.46, 8, x, 4, z, GD, 8); S.colR(x, z, 0.5, 0, 8, 'stone'); if (i) { const t0 = (-84 + (i - 1) * 14) * D; m.strut(Math.sin(t0) * 16.6, 8.2, pc + Math.cos(t0) * 16.6, x, 8.2, z, 0.6, G, 1.4); } }
  m.cyl(2.2, 2.4, 0.5, 0, 0.25, pc + 2, C.graniteD, 12); m.cyl(0.3, 0.4, 2.6, 0, 1.6, pc + 2, C.bronze, 6); S.colR(0, pc + 2, 2.3, 0, 0.5, 'stone');
  info(S, 'tocho', 11, 21, 0);
});
LMS.push(function sunshine() {
  const l = LM.sunshine, [x, z] = spot(l.x, l.z, 17), rp = roadNear(x, z, {}), S = new Site(x, z, rp.o ? faceDir(rp.dz * rp.side, -rp.dx * rp.side) : 0), T = 0xd8d2c4;
  gbox(S, 44, 139, 22, 0, -3, 0, T); for (const k of [-1, 1]) gbox(S, 3, 139, 23, k * 16, -3, 0, shade(T, 0.9), 0, { solid: true });
  gbox(S, 30, 5, 14, 0, 136, 0, 0xa9a498, 0, { solid: true }); S.s.cyl(0.2, 0.4, 8, 6, 145, 0, C.steel, 6); ST.beacons.push([S.wx(6, 0), S.y + 149.5, S.wz(6, 0)], [S.wx(-21, 10), S.y + 137, S.wz(-21, 10)], [S.wx(21, -10), S.y + 137, S.wz(21, -10)]);
  gbox(S, 52, 13, 26, 0, -3, -5, 0xc4beb0); S.col(0, -2, 26, 15, -3, 10, 'stone'); S.col(0, 0, 22, 11, 10, 136, 'stone');
  S.sign('サンシャイン60', 0, 4.4, 11.06, 8, 1.1, 0, { bg: '#2a3a5a', fg: '#ffffff', neon: true });
  info(S, 'sunshine', 9, 13.6, 0);
});
LMS.push(function roppongiHills() {
  const l = LM.roppongihills, [x, z] = spot(l.x, l.z, 25), S = new Site(x, z, 30 * D), T = 0xa9bac2;
  const plan = t => 1 / Math.pow(Math.pow(Math.abs(Math.cos(t)), 3.2) + Math.pow(Math.abs(Math.sin(t)), 3.2), 1 / 3.2);
  lathe(S.g, 0, 0, [[-3, 17.5], [26, 18.2], [56, 20.4], [92, 20.4], [116, 19], [131, 17], [138, 14.6]], 32, T, { plan, uv: true, cap: true, capCol: 0x6f7c84 });
  lathe(S.g, 0, 0, [[138, 11], [143, 10.4]], 16, 0x8796a0, { plan, cap: true, capCol: 0x5a666e });
  for (let i = 0; i < 4; i++) { const t = i * TAU / 4 + TAU / 8; for (const [y0, y1] of [[20, 60], [64, 104]]) S.s.strut(Math.sin(t) * 27.2, y0, Math.cos(t) * 27.2, Math.sin(t) * 27.6, y1, Math.cos(t) * 27.6, 0.5, 0xd9dee0, 6); }
  lathe(S.m, 0, 0, [[-3, 25], [7, 25], [7.4, 23.5]], 20, 0xcfc9bc, { cap: true, capCol: 0xb9b4a8 }); S.colR(0, 0, 23, -3, 138, 'stone');
  ST.beacons.push([S.x, S.y + 144, S.z]);
  S.sign('六本木の丘', 0, 4, 25.1, 6, 1.0, 0, { bg: '#2a2420', fg: '#d9c48a' });
  info(S, 'roppongihills', 6, 27, 0);
});
LMS.push(function nishiShinjuku() {
  const N = LM.nishishinjuku, at = (i, j, R = 19) => { const [x, z] = spot(N.x + 6 + i * 58, N.z - 80 + j * 70, R); return new Site(x, z, 0); };
  // 繭の形のタワー（白い網目）
  let S = at(0, 0); const pr = [[-3, 12], [8, 14.4], [36, 17.6], [72, 17.2], [98, 13.8], [114, 8.4], [122, 2.2]], rAt = y => { for (let i = 0; i < pr.length - 1; i++) if (y <= pr[i + 1][0]) return lerp(pr[i][1], pr[i + 1][1], (y - pr[i][0]) / (pr[i + 1][0] - pr[i][0])); return 2; };
  lathe(S.g, 0, 0, pr, 20, 0x3d566e, { uv: true, cap: true });
  for (let k = 0; k < 10; k++) for (const dir of [-1, 1]) for (let i = 0; i < 12; i++) { const y0 = i * 9.9, y1 = y0 + 9.9, t0 = k * TAU / 10 + dir * y0 / 119 * Math.PI, t1 = k * TAU / 10 + dir * y1 / 119 * Math.PI, r0 = rAt(y0) + 0.2, r1 = rAt(y1) + 0.2; S.m.strut(Math.sin(t0) * r0, y0, Math.cos(t0) * r0, Math.sin(t1) * r1, y1, Math.cos(t1) * r1, 0.7, 0xe9e9e4, 0.3); }
  S.colR(0, 0, 17, -3, 120, 'stone');
  // 三角形の平面のビル
  S = at(1, 0); const tri = []; for (let k = 0; k < 3; k++) for (const e of [-1, 1]) { const t = k * TAU / 3 + e * 0.22; tri.push([Math.sin(t) * 22, Math.cos(t) * 22]); }
  prism(S.g, tri, -3, 124, 0xa89c8c, 0x6a6258, { u0: 0 }); prism(S.g, tri.map(p => [p[0] * 0.6, p[1] * 0.6]), 124, 127, 0x8a8074, 0x5a534a, { u0: 0 }); S.colR(0, 0, 12, -3, 124, 'stone'); for (let k = 0; k < 3; k++) S.colR(Math.sin(k * TAU / 3) * 14, Math.cos(k * TAU / 3) * 14, 7, -3, 124, 'stone');
  // 頂上が斜めのビル
  S = at(2, 0); gbox(S, 30, 93, 24, 0, -3, 0, 0x8fa4b4); { const g = S.g, c = 0x8fa4b4; g.quad([15, 90, -12], [-15, 90, -12], [-15, 116, -12], [15, 116, -12], c, [0, 90 / TH, 30 / TW, 116 / TH]); g.quad([-15, 90, 12], [15, 90, 12], [15, 116, -12], [-15, 116, -12], 0x55626c, [0, 0, 0, 0]); for (const k of [-1, 1]) { const q = [[k * 15, 90, 12], [k * 15, 90, -12], [k * 15, 116, -12]]; if (k > 0) g.quad(q[0], q[1], q[2], q[2], c, [0, 0, 0, 0]); else g.quad(q[1], q[0], q[2], q[2], c, [0, 0, 0, 0]); } }
  S.col(0, 0, 15, 12, -3, 100, 'stone'); ST.beacons.push([S.x, S.y + 117, S.z - 12]);
  // 裾が広がる白いビル
  S = at(0, 1); for (const [y0, y1, d] of [[-3, 5, 34], [5, 11, 29], [11, 17, 25.4], [17, 24, 22.6], [24, 32, 21]]) gbox(S, 27, y1 - y0, d, 0, y0, 0, 0xe4e0d6, 0, { top: 0xe4e0d6 });
  gbox(S, 27, 88, 20, 0, 32, 0, 0xe4e0d6); for (const k of [-1, 1]) gbox(S, 2.4, 123, 21, k * 14, -3, 0, 0xd2cec4, 0, { solid: true }); S.col(0, 0, 15, 13, -3, 120, 'stone');
  // 黒いガラスに X の筋交い
  S = at(1, 1); gbox(S, 40, 135, 22, 0, -3, 0, 0x4a525a); for (const k of [-1, 1]) for (let i = 0; i < 3; i++) { const y0 = 2 + i * 43, y1 = y0 + 43; S.s.strut(k * 20.2, y0, -10.6, k * 20.2, y1, 10.6, 1.0, 0x8a9096, 0.4); S.s.strut(k * 20.2, y0, 10.6, k * 20.2, y1, -10.6, 1.0, 0x8a9096, 0.4); S.s.box(0.4, 0.9, 22, k * 20.2, y1, 0, 0x8a9096); }
  S.col(0, 0, 20, 11, -3, 132, 'stone'); ST.beacons.push([S.x + 19, S.y + 133, S.z + 10], [S.x - 19, S.y + 133, S.z - 10]);
  // 三つの塔が段々に並ぶビル
  S = at(2, 1); [[-13, -5, 96], [0, 0, 112], [13, 5, 128]].forEach(([px, pz, h]) => { gbox(S, 19, h + 3, 19, px, -3, pz, 0xb4bcb6, 0, { top: false }); const g = S.g, a = 9.5; [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]].forEach(([x0, z0, x1, z1]) => g.quad([px + x0 * a, h, pz + z0 * a], [px + x1 * a, h, pz + z1 * a], [px, h + 9, pz], [px, h + 9, pz], 0xcdd6d0, [0, 0, 0, 0])); });
  S.col(0, 0, 22.5, 14.5, -3, 110, 'stone');
  const I = new Site(N.x + 6 + 29, N.z - 80 + 35, 0); info(I, 'nishishinjuku', 0, 0, 0);
});
// ───────── 11. 通りのアーチ看板 ─────────
/** 小さな猫 */
function cat(L, x, y, z, col, ry = 0) {
  const c = Math.cos(ry), s = Math.sin(ry); L.sphere(0.13, x, y + 0.12, z, col, 6, 0.8, 0.85, 1.3, ry); L.sphere(0.085, x + s * 0.16, y + 0.24, z + c * 0.16, col, 6);
  for (const k of [-1, 1]) L.cone(0.03, 0.06, x + s * 0.16 + c * k * 0.05, y + 0.33, z + c * 0.16 - s * k * 0.05, col, 4); L.tube(x - s * 0.16, y + 0.1, z - c * 0.16, x - s * 0.3, y + 0.3, z - c * 0.3, 0.02, col, 4);
}
LMS.push(function arches() {
  { // 歌舞伎町一番街
    const l = LM.kabukicho, r = roadPt('yasukuni', l.x, l.z), S = new Site(l.x, l.z, faceDir(r.x - l.x, r.z - l.z));
    archSign(S, { span: 8.6, h: 5.2, col: 0xc8281e, text: '歌舞伎町一番街', neon: true, bg: '#c8281e', fg: '#fff4d8', lamps: 0xffe9a0, rise: 1.3, border: '#ffe9a0' });
    for (const sx of [-1, 1]) { S.l.box(0.07, 5.6, 0.07, sx * 4.3, 3.2, 0.2, 0xff5a4a); S.l.box(0.07, 5.6, 0.07, sx * 4.3, 3.2, -0.2, 0xff5a4a); }
    drape(S, -4, -14, 4, 4, 0x5a595c, 4); info(S, 'kabukicho', 5.8, 1.2, 0);
  }
  { // アメ横（線路ぞい）
    const l = LM.ameyoko, rl = railNear(l.x, l.z, {}), k = rl.dz < 0 ? 1 : -1, S = new Site(l.x, l.z, faceDir(rl.dx * k, rl.dz * k));
    archSign(S, { span: 7, h: 4.8, col: 0x2a5a9a, text: 'アメ横', neon: true, bg: '#f2c230', fg: '#c8281e', lamps: 0xfff0c0, bandH: 1.5, signW: 4.6, border: '#c8281e' });
    S.sign('アメヤ横丁 商店街', 0, 5.2, 0.09, 4.4, 0.36, 0, { bg: '#2a5a9a', fg: '#ffffff', neon: true, double: true, gap: 0.18 });
    drape(S, -3.4, -14, 3.4, 4, 0x5a595c, 4); info(S, 'ameyoko', 4.9, 1.2, 0);
  }
  { // 谷中ぎんざ・夕やけだんだん（西へ下りる石段）
    const l = LM.yanakaginza, S = new Site(l.x, l.z, face(270)), m = S.m, H = 4; S.y += S.gl(0, 9);
    m.box(9, H + 3, 9, 0, H / 2 - 1.5, -4.5, 0xa9a49a); S.col(0, -4.5, 4.5, 4.5, -3, H, 'stone'); m.quad([-4.5, H + 0.02, 0], [4.5, H + 0.02, 0], [4.5, H + 0.02, -9], [-4.5, H + 0.02, -9], 0xbdb8ac);
    const n = stepsDown(S, 0, 0, 0, 8, H, 0xb8b2a6, 'stone', { rise: 0.2, run: 0.38 }); stepsDown(S, 0, -9, Math.PI, 6, H, 0xb8b2a6, 'stone', { rise: 0.2, run: 0.38 });
    for (const sx of [-1, 1]) { m.strut(sx * 4.25, H + 0.5, 0, sx * 4.25, 0.6, n * 0.38, 0.4, 0x9a968c, 1.0); S.col(sx * 4.3, n * 0.19, 0.25, n * 0.19, -1, H + 0.6, 'stone'); fence(S.at(0, 0, 0, H), sx * 4.3, -9, sx * 4.3, 0, 1.0, C.iron, { L: 's', step: 1.5, mat: 'metal' }); }
    S.s.strut(0, H + 0.9, 0, 0, 0.9, n * 0.38, 0.06, C.steel); for (let i = 0; i <= 4; i++) S.s.box(0.05, 0.9, 0.05, 0, H + 0.45 - i * H / 4, i * n * 0.38 / 4, C.steel);
    cat(m, 2.4, H - 0.2 * 5, 0.38 * 4.5, 0xd9a05a, 0.6); cat(m, -2.8, H - 0.2 * 11, 0.38 * 10.5, 0x3a3836, -0.9); cat(m, 3.2, H, -2, 0xe9e6de, 2.4);
    archSign(S.on(0, n * 0.38 + 3.2), { span: 6.4, h: 3.5, col: C.woodD, L: 'm', text: '谷中ぎんざ', bg: '#5a4330', fg: '#f3e6c0', min: true, mat: 'wood', lower: false, rise: 0.25, bandH: 1.0, pr: 0.14 });
    info(S, 'yanakaginza', 5.6, n * 0.38 + 1.5, 0);
  }
  { // 月島もんじゃストリート
    const l = LM.tsukishima, r = roadPt('tsukishima', l.x, l.z), S = new Site(r.x, r.z, faceDir(r.dx, r.dz)), sp = (r.road.half + 0.9) * 2;
    archSign(S, { span: sp, h: 5.3, col: 0x2a6a7a, text: '月島もんじゃストリート', neon: true, bg: '#f2f0ea', fg: '#b5392a', lamps: 0xffe9a0, border: '#2a6a7a' }); info(S, 'tsukishima', sp / 2 + 1.1, 1.6, 0);
  }
  { // 巣鴨地蔵通り（参道の入口とお堂）
    const l = LM.sugamo, r = roadPt('nakasendo', l.x, l.z), nx = (l.x - r.x) / r.d, nz = (l.z - r.z) / r.d, S = new Site(r.x + nx * (r.cor + 1.2), r.z + nz * (r.cor + 1.2), faceDir(-nx, -nz));
    archSign(S, { span: 7, h: 4.8, col: 0xb5392a, text: '巣鴨地蔵通り商店街', neon: true, bg: '#f2f0ea', fg: '#b5392a', lamps: 0xff6a5a, border: '#b5392a' });
    drape(S, -3, -15, 3, 0, 0xbdb7aa, 3); jokoro(S.on(0, -8.5), 0.75, true);
    const H = S.on(0, -22); hall(H, { w: 11, d: 9, base: 1.0, wallH: 4, roofH: 5, post: C.woodD, bays: 3, kohai: 5, stepW: 5 });
    for (const sx of [-1, 1]) { toro(S, sx * 3.6, -14, 2.2); chochin(S.on(sx * 2.2, -16.2), 0, 3.4, 0, 0.3, 0.75); }
    const Wk = S.on(6.5, -10); Wk.m.box(1.6, 0.5, 1.2, 0, 0.25, 0, C.stoneD); figure(Wk.m, 0, 0.5, 0, 1.2, 0x9a968c); Wk.m.box(0.9, 0.45, 0.6, 1.4, 0.22, 0, C.stoneD); Wk.col(0.4, 0, 1.3, 0.6, 0, 0.9, 'stone');
    S.sign('とげぬき地蔵尊', 0, 3.3, -16.4, 2.6, 0.6, 0, { bg: '#5a4330', fg: '#f3e6c0', min: true });
    info(S, 'sugamo', 4.7, -3, 0);
  }
  { // かっぱ橋: 屋上にコックの大きな胸像
    const l = LM.kappabashi, r = roadPt('kappabashi', l.x, l.z), k = r.dz > 0 ? 1 : -1, nx = r.dz * k * -1, nz = r.dx * k, S = new Site(r.x + nx * (r.cor + 5.8), r.z + nz * (r.cor + 5.8), faceDir(-nx, -nz)), m = S.m, T = 0xe3dccb, HH = 14;
    m.box(10, HH + 3, 10, 0, HH / 2 - 1.5, 0, T); m.box(10.3, 0.5, 10.3, 0, HH + 0.1, 0, 0xcfc8b4); S.col(0, 0, 5, 5, -3, HH, 'stone');
    for (let f = 1; f < 4; f++) for (let i = 0; i < 4; i++) { m.box(1.5, 1.6, 0.1, -3.6 + i * 2.4, 1.6 + f * 3.4, 5.02, 0x2c3a46); m.box(1.5, 1.6, 0.1, 5.02, 1.6 + f * 3.4, -3.6 + i * 2.4, 0x2c3a46, Math.PI / 2); }
    m.box(9.4, 3.0, 0.3, 0, 1.6, 4.9, 0x2a2420); m.box(10.4, 0.25, 1.6, 0, 3.4, 5.7, 0xb5392a, 0, 0.18); for (let i = 0; i < 7; i++) { S.s.cyl(0.22, 0.2, 0.3, -3.6 + i * 1.2, 1.0, 5.3, [0xb9bcc0, 0xc98a3a, 0x8a9096][i % 3], 8); m.box(0.9, 0.85, 0.5, -3.6 + i * 1.2, 0.42, 5.3, C.wood); } S.col(0, 5.3, 4.2, 0.3, 0, 1.2, 'wood');
    S.sign('かっぱ橋道具街', 0, 4.4, 5.06, 7.5, 1.0, 0, { bg: '#f2c230', fg: '#2a2420' }); S.sign('厨房道具\n食品サンプル', 5.06, 7, 0, 3.4, 1.6, Math.PI / 2, { bg: '#f2f0ea', fg: '#b5392a' });
    const y = HH + 0.3, SK = C.skin; m.cyl(1.7, 2.7, 2.0, 0, y + 1.0, 0, C.white, 12); m.cyl(1.0, 1.1, 0.5, 0, y + 2.2, 0, 0xc8281e, 10); m.sphere(2.0, 0, y + 4.2, 0, SK, 12, 0.95, 1.1, 0.95);
    m.cyl(2.0, 1.8, 2.2, 0, y + 6.8, 0, C.white, 12); m.sphere(2.5, 0, y + 8.3, 0, C.white, 10, 1, 0.55, 1); m.sphere(0.36, 0, y + 4.0, 1.9, SK, 6, 1, 1, 1.2);
    for (const sx of [-1, 1]) { m.sphere(0.17, sx * 0.7, y + 4.7, 1.72, 0x2a2420, 6); m.box(0.9, 0.22, 0.2, sx * 0.55, y + 3.45, 1.84, 0x3a2c22, 0, 0, sx * 0.35); m.sphere(0.4, sx * 1.9, y + 4.2, 0, SK, 6, 0.5, 1, 0.8); m.box(0.6, 0.1, 0.1, sx * 0.7, y + 5.1, 1.7, 0x3a2c22); }
    info(S, 'kappabashi', 6.2, 5.6, 0);
  }
  { // 竹下通り
    const [ax, az] = ll(35.6703, 139.7032), r = roadPt('takeshita', ax + 24, az - 11), S = new Site(r.x, r.z, faceDir(-r.dx, -r.dz)), sp = (r.road.half + 0.9) * 2;
    archSign(S, { span: sp, h: 5.3, col: 0xe07aa0, text: '竹下通り', neon: true, bg: '#fff4f8', fg: '#e0457a', rise: 1.6, bandH: 1.3, signW: 5.4, border: '#e0457a' });
    for (let i = 0; i <= 14; i++) { const u = -1 + i / 7; S.l.sphere(0.26, u * sp / 2 * 0.97, 5.3 + 1.3 + 1.6 * (1 - u * u) + 0.45, 0, [0xff9ab8, 0xffe08a, 0x9ad8ff, 0xc8a8ff, 0xa8f0c0][i % 5], 6); }
    info(S, 'harajuku', sp / 2 + 1.1, 1.6, 0);
  }
});

// ───────── 12. ドーム・国技館・武道館・競技場・体育館 ─────────
LMS.push(function tokyoDome() {
  const l = LM.tokyodome, R = 36, S = new Site(l.x - 12, l.z, 0), m = S.m, DK = R + 5; // 西は台地なので、東の低地に合わせて 2 階デッキに載せる
  S.y = Math.min(groundY(l.x + 32, l.z), groundY(l.x + 22, l.z + 30), groundY(l.x + 22, l.z - 30)) + 4.4;
  lathe(m, 0, 0, [[-7.5, DK], [0, DK]], 32, (j, i) => i % 2 ? 0xa9a498 : 0x9f9a8e, { cap: true, capCol: 0xbdb8ac }); S.colR(0, 0, DK, -7.5, 0, 'stone');
  lathe(m, 0, 0, [[0, DK + 0.1], [1.0, DK + 0.1], [1.0, DK - 0.2]], 32, 0x8d897f);
  for (const t of [Math.PI / 2, 0.62, Math.PI - 0.62]) { stepsDown(S, Math.sin(t) * (DK - 0.6), Math.cos(t) * (DK - 0.6), t, 11, 0, 0xb4afa3, 'stone', { rise: 0.24, run: 0.34 }); }
  lathe(m, 0, 0, [[0, R], [12.4, R]], 32, (j, i) => i % 2 ? 0xd9d4c6 : 0xcfcabc); lathe(m, 0, 0, [[6.2, R + 0.12], [9.2, R + 0.12]], 32, 0x2c3a46); lathe(m, 0, 0, [[12.2, R + 0.9], [13.4, R + 0.9], [13.6, R - 0.6]], 32, 0xb9b4a8);
  const pr = [1, 0.985, 0.93, 0.82, 0.66, 0.46, 0.24, 0.02].map(k => [13.4 + 19 * Math.sqrt(1 - k * k), R * k]);
  lathe(m, 0, 0, pr, 32, (j, i) => (i + j) % 2 ? 0xf2f0ea : 0xe4e1d8, { cap: true });
  for (let i = 0; i < 16; i++) { const t = i / 16 * TAU + TAU / 32; m.box(1.4, 13.4, 1.2, Math.sin(t) * (R + 0.4), 6.7, Math.cos(t) * (R + 0.4), 0xb9b4a8, t); }
  S.colR(0, 0, R + 0.4, 0, 13.4, 'stone');
  [[Math.PI / 2, '22 ゲート'], [0.62, '25 ゲート'], [Math.PI - 0.62, '11 ゲート']].forEach(([t, nm]) => { const G = S.at(Math.sin(t) * (R + 2.0), Math.cos(t) * (R + 2.0), t); G.m.box(8, 0.35, 3.6, 0, 4.2, 0, 0xe9e6de); for (const k of [-1, 1]) { G.m.box(0.4, 4.2, 0.4, k * 3.6, 2.1, 1.5, 0xb9b4a8); G.colR(k * 3.6, 1.5, 0.32, 0, 4.2, 'stone'); } G.m.box(6, 3.2, 0.3, 0, 1.6, -1.7, 0x1d2a33); G.sign(nm, 0, 4.75, 1.84, 3.4, 0.6, 0, { bg: '#2a3a5a', fg: '#ffffff' }); });
  S.sign('東京ドーム', Math.sin(1.18) * (R + 0.3), 10.8, Math.cos(1.18) * (R + 0.3), 12, 2.0, 1.18, { bg: '#d9d4c6', fg: '#2a3a5a' });
  info(S, 'tokyodome', DK - 2.4, 6.5, Math.PI / 2, 0);
});
LMS.push(function kokugikan() {
  const l = LM.kokugikan, [x, z] = spot(l.x, l.z, 35, [1, 0]), S = new Site(x, z, 0), m = S.m, T = 0xe3dccb, CU = 0x4f8474;
  m.box(48, 13 + 3, 48, 0, 5, 0, T); for (const y of [4, 9]) m.box(48.2, 1.5, 48.2, 0, y, 0, 0x3a3f46); for (let f = 0; f < 4; f++) { const a = f * Math.PI / 2; for (let i = 0; i < 12; i++) m.box(0.7, 13, 0.3, Math.sin(a) * 24.1 + Math.cos(a) * (-22 + i * 4), 6.5, Math.cos(a) * 24.1 - Math.sin(a) * (-22 + i * 4), T, a); }
  m.box(53, 0.7, 53, 0, 13.2, 0, 0xcfc8b4); frust(m, 52, 52, 15, 15, 0, 13.5, 26, 0, CU); frust(m, 15.6, 15.6, 7, 7, 0, 26, 28.6, 0, C.gold); for (let f = 0; f < 4; f++) { const a = f * Math.PI / 2 + Math.PI / 4; m.strut(Math.sin(a) * 36.6, 13.6, Math.cos(a) * 36.6, Math.sin(a) * 10.6, 26.1, Math.cos(a) * 10.6, 0.5, 0x6fa494); }
  S.col(0, 0, 24, 24, -3, 26, 'stone');
  // 正面の入口
  m.box(16, 0.5, 6, 0, 5.2, 27, CU); roofK(m, 17, 7, 0, 5.5, 27, 2.2, CU, { bw: 15, gcol: T }); for (const k of [-1, -0.33, 0.33, 1]) { m.box(0.6, 5.2, 0.6, k * 7, 2.6, 29.4, T); S.colR(k * 7, 29.4, 0.45, 0, 5.2, 'stone'); }
  m.box(12, 3.6, 0.3, 0, 1.8, 24.2, 0x1d2a33); S.sign('國技館', 0, 6.9, 30.56, 3.6, 1.1, 0, { bg: '#2a2420', fg: '#c9a13b', min: true, border: '#c9a13b' });
  // 櫓（やぐら）と太鼓
  const Y = S.on(18, 35), y = Y.m, W = C.woodL, cs = (k, yy) => { const hw = lerp(1.6, 0.95, yy / 14); return [(k & 1 ? 1 : -1) * hw, (k & 2 ? 1 : -1) * hw]; };
  for (let k = 0; k < 4; k++) { const a = cs(k, 0), b = cs(k, 14); y.tube(a[0], 0, a[1], b[0], 14, b[1], 0.11, W, 6); }
  for (let lv = 0; lv < 5; lv++) { const y0 = lv * 2.8, y1 = y0 + 2.8; for (const [i, j] of [[0, 1], [1, 3], [3, 2], [2, 0]]) { const a = cs(i, y0), b = cs(j, y1), c = cs(i, y1), e = cs(j, y1), f = cs(j, y0); y.tube(a[0], y0, a[1], b[0], y1, b[1], 0.05, W, 4); y.tube(f[0], y0, f[1], c[0], y1, c[1], 0.05, W, 4); y.tube(c[0], y1, c[1], e[0], y1, e[1], 0.07, W, 4); } }
  y.box(2.9, 0.16, 2.9, 0, 14.1, 0, W); frameRect(y, 2.8, 2.8, 15.0, 0.08, 0.08, W); for (const k of [0, 1, 2, 3]) { const a = cs(k, 14); y.box(0.1, 2.6, 0.1, a[0] * 1.4, 15.4, a[1] * 1.4, W); } roofK(y, 4.2, 4, 0, 16.7, 0, 0.9, 0x6a5a48, { bw: 3 });
  y.cyl(0.5, 0.5, 0.7, 0, 15.0, 0, 0x7a4a32, 10, 0, 0, Math.PI / 2); for (const k of [-1, 1]) y.cyl(0.47, 0.47, 0.04, k * 0.36, 15.0, 0, C.paper, 10, 0, 0, Math.PI / 2);
  for (const k of [-1, 1]) { y.tube(k * 0.9, 16.2, 0.4, k * 3.6, 19.8, 1.2, 0.04, 0x8a9a5a, 4); y.blob(0.3, k * 3.6, 19.6, 1.2, C.white, 0, 0.6, 1.6, 0.6); }
  Y.col(0, 0, 1.7, 1.7, 0, 14, 'wood');
  // のぼり
  const NB = [['大相撲', '#b5392a'], ['国技館', '#2a4a8a'], ['満員御礼', '#3f7a4a'], ['千秋楽', '#6a3a8a'], ['東京場所', '#c87a1e']];
  for (let i = 0; i < 10; i++) { const N = S.on(-23 + i * 3.6 + (i > 4 ? 12 : 0), 33.5), [tx, bg] = NB[i % 5]; N.s.cyl(0.035, 0.045, 6.2, -0.5, 3.1, 0, 0x8a9a5a, 5); N.s.box(1.0, 0.04, 0.04, 0, 5.9, 0, 0x8a9a5a); N.sign(tx, 0, 3.55, 0.02, 0.9, 4.6, 0, { vertical: true, bg, fg: '#ffffff', min: true, double: true, gap: 0.04 }); N.colR(-0.5, 0, 0.08, 0, 6.2, 'wood'); }
  info(S, 'kokugikan', 9.5, 33, 0);
});
LMS.push(function budokan() {
  const l = LM.budokan, S = new Site(l.x, l.z, 0), m = S.m, R = 24, ph = { phase: TAU / 16 }, GRN = 0x5a8a78;
  lathe(m, 0, 0, [[-3, 28], [1.2, 28]], 8, C.stone, { ...ph, cap: true, capCol: 0xbdb8ac }); S.colR(0, 0, 26.6, -3, 1.2, 'stone');
  for (let i = 0; i < 4; i++) stepsDown(S, Math.sin(i * Math.PI / 2) * 25.8, Math.cos(i * Math.PI / 2) * 25.8, i * Math.PI / 2, 10, 1.2);
  lathe(m, 0, 0, [[1.2, R], [11.2, R]], 8, 0xe6e0d0, ph); lathe(m, 0, 0, [[8.2, R + 0.14], [10.4, R + 0.14]], 8, 0x4a3a2c, ph); lathe(m, 0, 0, [[1.3, R + 0.14], [3.9, R + 0.14]], 8, 0x55504a, ph);
  for (let i = 0; i < 8; i++) { const t = i * TAU / 8 + TAU / 16; m.cyl(0.75, 0.8, 10, Math.sin(t) * R, 6.2, Math.cos(t) * R, 0x5a4330, 8); }
  lathe(m, 0, 0, [[10.9, R], [10.9, 30]], 8, 0x4a3a2c, ph); lathe(m, 0, 0, [[10.9, 30], [11.3, 30.1], [12.3, 24.5], [14.4, 17.6], [18, 10.4], [22.6, 4.2], [24.6, 1.5]], 8, (j, i) => j === 0 ? 0xd8d2c0 : (j % 2 ? GRN : 0x548270), ph);
  for (let i = 0; i < 8; i++) { const t = i * TAU / 8 + TAU / 16, P = (r, y) => [Math.sin(t) * r, y, Math.cos(t) * r], pts = [P(30.2, 11.5), P(24.6, 12.5), P(17.7, 14.6), P(10.5, 18.2), P(4.3, 22.8), P(1.6, 24.7)]; for (let k = 0; k < 5; k++) m.strut(pts[k][0], pts[k][1], pts[k][2], pts[k + 1][0], pts[k + 1][1], pts[k + 1][2], 0.4, 0x7aa898); }
  lathe(S.s, 0, 0, [[24.4, 1.7], [25.1, 1.2], [25.9, 1.9], [27.1, 2.05], [28.3, 1.25], [29.5, 0.2]], 10, C.gold, { cap: true });
  S.colR(0, 0, R * 0.96, 1.2, 24, 'stone');
  const E = S.at(0, R * Math.cos(TAU / 16) + 2.6, 0, 1.2); E.m.box(13, 0.4, 5.6, 0, 5.2, 0, 0x4a3a2c); roofK(E.m, 14, 6.6, 0, 5.4, 0, 2.0, GRN, { bw: 12, gcol: 0xe6e0d0 }); for (const k of [-1, 1]) { E.m.box(0.7, 5.2, 0.7, k * 5.8, 2.6, 2.2, 0x5a4330); E.colR(k * 5.8, 2.2, 0.5, 0, 5.2, 'wood'); }
  E.m.box(9, 3.6, 0.3, 0, 1.8, -2.4, 0x1d2a33); E.sign('日本武道館', 0, 6.5, 3.36, 4.6, 0.9, 0, { bg: '#5a4330', fg: '#f3e6c0', min: true });
  info(S, 'budokan', 8.5, 32.5, 0);
});
LMS.push(function stadium() {
  const l = LM.stadium, r = roadPt('gaiennishi', l.x, l.z), nx = -r.dz * r.side, nz = r.dx * r.side, rx = 33, rz = 48, S = new Site(r.x + nx * (r.cor + rx + 2.5), r.z + nz * (r.cor + rx + 2.5), faceDir(r.dx, r.dz)), m = S.m, N = 36;
  S.y = Math.max(S.gl(0, 0), S.gl(rx, 0), S.gl(-rx, 0), S.gl(0, rz), S.gl(0, -rz)) + S.y + 0.1;
  const E = (i, k, y) => { const t = i / N * TAU; return [Math.sin(t) * rx * k, y, Math.cos(t) * rz * k]; }, el = { sx: rx, sz: rz }, gate = i => i % 9 === 0, WD = 0xb08a5a;
  for (let i = 0; i < N; i++) {
    const a = E(i, 0.93, -3), b = E(i + 1, 0.93, -3), c = E(i + 1, 0.93, 5.8), e = E(i, 0.93, 5.8);
    if (!gate(i)) m.quad(a, b, c, e, i % 2 ? 0xb9b4a8 : 0x3a4046);
    else { const ai = E(i, 0.45, 0), bi = E(i + 1, 0.45, 0), a4 = E(i, 0.93, 4.4), b4 = E(i + 1, 0.93, 4.4); m.quad(a4, b4, c, e, 0xb9b4a8); m.quad2([a[0], 0, a[2]], [ai[0], 0, ai[2]], [ai[0], 4.4, ai[2]], a4, 0x8d897f); m.quad2([bi[0], 0, bi[2]], [b[0], 0, b[2]], b4, [bi[0], 4.4, bi[2]], 0x8d897f); m.quad([ai[0], 4.4, ai[2]], [bi[0], 4.4, bi[2]], b4, a4, 0x6f6d68); }
    // 当たり判定（スタンドの帯）
    const o0 = E(i, 0.97, 0), o1 = E(i + 1, 0.97, 0), i0 = E(i, 0.45, 0), i1 = E(i + 1, 0.45, 0), cx = (o0[0] + o1[0] + i0[0] + i1[0]) / 4, cz = (o0[2] + o1[2] + i0[2] + i1[2]) / 4, tx = o1[0] - o0[0], tz = o1[2] - o0[2], tl = Math.hypot(tx, tz);
    S.col(cx, cz, tl / 2 + 0.5, Math.hypot((o0[0] + o1[0] - i0[0] - i1[0]) / 2, (o0[2] + o1[2] - i0[2] - i1[2]) / 2) / 2, gate(i) ? 4.4 : -3, 22, 'stone', Math.atan2(-tz, tx));
    if (gate(i)) for (const [p, q] of [[o0, i0], [o1, i1]]) S.col((p[0] + q[0]) / 2, (p[2] + q[2]) / 2, Math.hypot(p[0] - q[0], p[2] - q[2]) / 2, 0.4, -1, 4.4, 'stone', Math.atan2(-(q[2] - p[2]), q[0] - p[0]));
  }
  // 重なる庇と緑
  [6, 11.5, 17].forEach((y, k) => {
    const ro = 1.0 + k * 0.012; lathe(m, 0, 0, [[y - 0.28, 0.93], [y - 0.1, ro]], N, WD, el); lathe(m, 0, 0, [[y - 0.1, ro], [y + 0.16, ro], [y + 0.22, 0.93]], N, 0xe9e7e0, el); lathe(m, 0, 0, [[y + 0.2, 0.935], [y + 5.3, 0.935]], N, (j, i) => i % 3 ? 0x4a4a48 : 0x6a5a48, el);
    for (let i = 0; i < N; i++) { const p = E(i + 0.5, ro - 0.025, y + 0.4); if ((i + k) % 2) m.blob(0.9, p[0], p[1], p[2], (i + k) % 4 === 1 ? C.leaf : 0x5d7d48, 0, 1.3, 0.6, 1.0, i); const q = E(i, 0.955, y + 2.7); m.box(0.24, 5.2, 0.24, q[0], q[1], q[2], WD); }
  });
  // 大屋根（木と鉄の庇）
  lathe(m, 0, 0, [[21.7, 1.035], [22.4, 1.035], [25.4, 0.52]], N, 0xe9e7e0, el); lathe(m, 0, 0, [[24.9, 0.52], [21.7, 1.035]], N, (j, i) => i % 2 ? 0xa98a5f : 0x9a7c52, el); lathe(m, 0, 0, [[24.9, 0.52], [25.4, 0.52]], N, 0xd8d6ce, { ...el, }); // 内側の縁は外向きでよい（薄い）
  // スタンドとフィールド
  const seat = [0x6f5a45, 0x8a7a5e, 0x4f7040, 0xd9d4c6, 0x7a8a6a], sr = rng(5);
  lathe(m, 0, 0, [[20.5, 0.93], [14, 0.76], [7.4, 0.6], [1.4, 0.455]], N, () => seat[(sr() * 5) | 0], el); lathe(m, 0, 0, [[1.4, 0.455], [0.12, 0.45]], N, 0x8d897f, el);
  lathe(m, 0, 0, [[0.12, 0.455], [0.12, 0.335]], N, 0x9a4a3a, el); lathe(m, 0, 0, [[0.11, 0.335], [0.12, 0.335]], N, 0x5f8a4a, { ...el, cap: true }); S.col(0, 0, rx * 0.44, rz * 0.44, -1, 0.12, 'gravel');
  const G = S.on(-(rx + 3.5), 0, -Math.PI / 2); G.sign('国立競技場', 0, 3.2, 0.16, 5.2, 1.0, 0, { bg: '#e9e7e0', fg: '#5a4330', min: true, double: true, gap: 0.32 }); G.m.box(5.6, 1.3, 0.3, 0, 3.2, 0, WD); for (const k of [-1, 1]) { G.m.box(0.3, 3.9, 0.3, k * 2.6, 1.95, 0, WD); G.colR(k * 2.6, 0, 0.25, 0, 3.9, 'wood'); }
  info(S, 'stadium', -(rx + 4.5), 5.5, -Math.PI / 2);
});
LMS.push(function yoyogiGym() {
  const l = LM.yoyogigym, S = new Site(l.x, l.z, 20 * D), m = S.m, s = S.s, CN = 0xb0aba0, RF = 0x4f5a5c, HM = 34, MH = 27;
  S.y = Math.max(S.gl(-30, 0), S.gl(30, 0), 0) + S.y;
  const yc = u => 13 + (MH - 13) * u * u, gap = u => 2.4 * (1 - u * u) + 0.3;
  for (const sx of [-1, 1]) {
    frust(m, 3.4, 2.8, 1.8, 1.6, sx * HM, -3, MH + 1.5, 0, CN); S.col(sx * HM, 0, 1.7, 1.4, -3, MH, 'stone'); m.box(4, 6, 6, sx * 51, 0, 0, CN); S.col(sx * 51, 0, 2, 3, -3, 3, 'stone');
    for (const sz of [-1, 1]) s.tube(sx * HM, MH + 0.6, sz * 0.4, sx * 50.5, 2.6, sz * 1.6, 0.22, 0x33383a, 6);
  }
  for (const sz of [-1, 1]) {
    const C0 = u => [u * HM, yc(u), sz * gap(u)], R0 = u => [u * 30 - sz * 5, 8.2 + 2.2 * u * u, sz * (4.5 + 24 * Math.sqrt(Math.max(0, 1 - u * u)))];
    const P = (i, j) => { const u = -1 + i / 8, v = j / 5, a = C0(u), b = R0(u); return [lerp(a[0], b[0], v), lerp(a[1], b[1], v) - 2.4 * Math.sin(Math.PI * v) * (1 - u * u * 0.6), lerp(a[2], b[2], v)]; };
    for (let i = 0; i < 16; i++) {
      for (let j = 0; j < 5; j++) { const q = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]; if (sz < 0) { m.quad(q[0], q[1], q[2], q[3], (i + j) % 2 ? RF : 0x566264); m.quad(q[1], q[0], q[3], q[2], 0x8a8478); } else { m.quad(q[1], q[0], q[3], q[2], (i + j) % 2 ? RF : 0x566264); m.quad(q[0], q[1], q[2], q[3], 0x8a8478); } }
      const a = C0(-1 + i / 8), b = C0(-1 + (i + 1) / 8); s.tube(a[0], a[1] + 0.1, a[2], b[0], b[1] + 0.1, b[2], 0.2, 0x33383a, 6);
      // 外周の壁（外へ倒れたコンクリート）
      const r0 = R0(-1 + i / 8), r1 = R0(-1 + (i + 1) / 8), g0 = [r0[0], -3, r0[2] + sz * 1.6 - Math.sign(r0[2]) * 0], g1 = [r1[0], -3, r1[2] + sz * 1.6];
      m.quad2(g0, g1, r1, r0, CN);
      const w0 = [lerp(g0[0], r0[0], 0.7), lerp(-3, r0[1], 0.7), lerp(g0[2], r0[2], 0.7) + sz * 0.05], w1 = [lerp(g1[0], r1[0], 0.7), lerp(-3, r1[1], 0.7), lerp(g1[2], r1[2], 0.7) + sz * 0.05]; s.strut(w0[0], w0[1], w0[2], w1[0], w1[1], w1[2], 0.9, 0x2c3a46, 0.1);
    }
  }
  S.colR(0, 0, 26.5, -3, 9, 'stone'); for (const sx of [-1, 1]) S.colR(sx * 16, -sx * 4, 16, -3, 9, 'stone');
  S.sign('国立代々木競技場', 0, 2.2, 31.6, 6, 0.9, 0, { bg: '#b0aba0', fg: '#2a2420', min: true, double: true, gap: 0.3 }); m.box(6.4, 3.0, 0.24, 0, 1.2, 31.6, CN); S.col(0, 31.6, 3.2, 0.15, 0, 2.8, 'stone');
  info(S, 'yoyogigym', 6, 33, 0);
});
// ───────── 13. 寺と神社 ─────────
/** 台の上の座標系（子も地面に合わせない） */
function flat(S, lx = 0, lz = 0, ry = 0, dy = 0) { const T = S.at(lx, lz, ry, dy); T.flat = true; return T; }
/** 斜面では正面側の地面に合わせる（奥は掘り込む） */
function onFront(S, lx, lz, w, d, ry = 0) { const T = S.at(lx, lz, ry, 0); T.y += Math.max(T.gl(-w / 2, d / 2), T.gl(w / 2, d / 2), T.gl(0, d / 2), T.gl(0, 0)); return T; }
/** 石碑。文字は正面（+z）。 */
function stele(S, x, z, w, h, text, ry = 0, col = C.stoneD) {
  const T = S.on(x, z, ry); T.m.box(w + 0.5, 0.4, 0.9, 0, 0.2, 0, C.stone); T.m.box(w, h, 0.4, 0, 0.4 + h / 2, 0, col); T.m.box(w * 0.7, 0.2, 0.36, 0, 0.5 + h, 0, col);
  if (text) T.sign(text, 0, 0.4 + h * 0.52, 0.215, w * 0.6, h * 0.82, 0, { vertical: true, bg: '#' + col.toString(16).padStart(6, '0'), fg: '#f0ead8', min: true }); T.col(0, 0, w / 2 + 0.25, 0.45, 0, h + 0.5, 'stone');
}
/** 小さな門（柱 2 本と切妻屋根） */
function smallGate(S, w, h, col = C.woodD, roof = C.kawara) {
  rite(S, 'gate', { w, lz: 0.4 });
  for (const sx of [-1, 1]) { S.m.box(0.4, h, 0.4, sx * w / 2, h / 2, 0, col); S.m.box(0.3, h * 0.8, 0.3, sx * w / 2, h * 0.4, -1.3, col); S.m.box(0.2, 0.2, 1.3, sx * w / 2, h * 0.7, -0.65, col); S.colR(sx * w / 2, 0, 0.3, 0, h, 'wood'); S.colR(sx * w / 2, -1.3, 0.25, 0, h, 'wood'); }
  S.m.box(w + 1, 0.4, 0.34, 0, h - 0.2, 0, col); roofK(S.m, w + 2.6, 3.6, 0, h, -0.5, 1.3, roof, { bw: w + 1, under: col });
  wood(S.m, M => { for (const sx of [-1, 1]) { const x = sx * w / 2; for (const [z, q] of [[0, 0.62], [-1.3, 0.5]]) M.box(q, 0.16, q, x, 0.05, z, C.stoneD); for (const y of [h * 0.3, h * 0.62, h - 0.2]) M.cyl(0.07, 0.07, 0.04, x, y, 0.21, C.gold, 10, Math.PI / 2); M.box(0.16, 0.18, 0.7, x, h - 0.02, 0.3, col); M.box(0.13, 0.15, 0.02, x, h - 0.02, 0.66, WHITE); M.box(0.42, 0.1, 0.44, x, h * 0.02 + 0.2, 0, C.iron); } M.box(w - 0.4, 0.14, 0.16, 0, h * 0.8, 0, col); for (const u of [-0.25, 0, 0.25]) M.box(0.12, h * 0.2 - 0.45, 0.1, u * w, h * 0.9 - 0.16, 0, col); });
}
LMS.push(function ueno() {
  const l = LM.ueno, [x, z] = spot(l.x, l.z, 6), S = new Site(x, z, 0), m = S.m, G = C.granite, B = C.bronze, s = S.s, y = 3.78;
  [[7.4, 0.18], [6.6, 0.36], [5.8, 0.54]].forEach(([w, h]) => { m.box(w, h + 1, w, 0, h / 2 - 0.5, 0, h > 0.4 ? 0xc6c1b4 : G); S.col(0, 0, w / 2, w / 2, -1, h, 'stone'); });
  m.box(2.9, 0.4, 2.3, 0, 0.74, 0, C.graniteD); m.box(2.5, 2.6, 1.9, 0, 2.24, 0, G); m.box(2.8, 0.25, 2.2, 0, 3.66, 0, C.graniteD); S.col(0, 0, 1.45, 1.15, 0.54, 3.78, 'stone');
  S.sign('西郷隆盛像', 0, 2.3, 0.96, 1.5, 0.5, 0, { bg: '#5b5d4c', fg: '#e9d9a0', min: true });
  if (statue(S, 'saigo', 0.35, y + 0.04, 0, 0, 2.0)) { statue(S, 'tsun', -0.82, y, 0.25, 0.25, 0.95); s.tube(-0.18, y + 1.85, 0.46, -0.78, y + 0.72, 0.62, 0.014, B, 6); } else {
  figure(s, -0.2, y, 0, 3.6, B, { armOut: 0.38, armY: 0.8 }); s.sphere(0.52, -0.2, y + 2.05, 0.12, B, 8, 1.1, 1, 1); s.sphere(0.37, -0.2, y + 3.36, 0, B, 8);
  // 犬のツン
  s.sphere(0.26, 0.95, y + 0.52, 0.1, B, 6, 0.8, 0.85, 1.5); s.sphere(0.17, 0.95, y + 0.82, 0.5, B, 6); for (const k of [-1, 1]) s.cone(0.05, 0.14, 0.95 + k * 0.08, y + 1.02, 0.48, B, 4);
  for (const [dx, dz] of [[-0.12, 0.38], [0.12, 0.38], [-0.12, -0.2], [0.12, -0.2]]) s.cyl(0.05, 0.05, 0.42, 0.95 + dx, y + 0.21, 0.1 + dz, B, 5);
  s.tube(0.95, y + 0.6, -0.3, 0.95, y + 0.95, -0.42, 0.04, B, 4); s.tube(0.42, y + 1.7, 0.3, 0.95, y + 0.85, 0.42, 0.015, B, 3);
  }
  for (const sx of [-1, 1]) { toro(S, sx * 5, 3, 2.0); tree(S, sx * 7.5, -4, 8, 'broad', sx + 5); }
  bench(S, -5.5, 7, 0.5); info(S, 'ueno', 4.6, 5.6, 0);
});
LMS.push(function bentendo() {
  const l = LM.bentendo, S = new Site(l.x, l.z, face(90), baseHeight(l.x, l.z) + 0.3), m = S.m, V = C.verm, CU = C.copper, ph = { phase: TAU / 16 }; S.flat = true; // 正面は東（参道）。八角堂。
  lathe(m, 0, 0, [[-4.5, 15.6], [-0.25, 15], [0, 14.6]], 20, C.stoneD, { cap: true, capCol: C.gravel }); S.colR(0, 0, 14.8, -4.5, 0, 'stone');
  // 東の岸までの参道（池の底が東へ上がるので、それに沿わせる）
  let top = 0, pz = 13, py = 0;
  for (let z = 13; z < 110; z += 2) {
    const zc = z + 1, g = S.gl(0, zc), we = waterEdge(S.wx(0, zc), S.wz(0, zc)); if (we < -2.5 && Math.abs(g - top) < 0.45) break;
    top = clamp(Math.max(0, g + 0.2), top - 0.26, top + 0.26); const bot = Math.min(g, top) - 1.5;
    m.box(5.6, top - bot, 2.02, 0, (top + bot) / 2, zc, (z / 2) % 2 ? 0xbdb8ac : 0xb3aea2); S.col(0, zc, 2.8, 1.01, bot, top, 'stone');
    if ((z - 13) % 4 === 0) { for (const sx of [-1, 1]) { m.box(0.12, 1.0, 0.12, sx * 2.7, top + 0.5, zc, V); if (z > 13) for (const k of [0.92, 0.5]) m.strut(sx * 2.7, py + k, pz, sx * 2.7, top + k, zc, 0.09, V, 0.07); } pz = zc; py = top; }
    if ((z - 13) % 12 === 4) for (const sx of [-1, 1]) chochin(S, sx * 2.7, top + 1.25, zc, 0.2, 0.46);
  }
  rite(S, 'gate', { w: 5.4, lz: pz + 0.6, y: top }); // 島へ渡る参道の口
  for (const sx of [-1, 1]) toro(S, sx * 4.2, 11.5, 2.2);
  // 蓮の葉（水面は島より 1.45 m 下）
  const lr = rng(77); for (let i = 0; i < 46; i++) { const t = Math.PI * (0.55 + lr() * 1.4), d = 17 + lr() * 26, x = Math.sin(t) * d, z = Math.cos(t) * d; if (waterEdge(S.wx(x, z), S.wz(x, z)) < 1.2) continue; const wy = S.gl(x, z) + 0.04; m.cyl(0.5 + lr() * 0.5, 0.4, 0.04, x, wy, z, i % 3 ? 0x4f7a48 : 0x5f8a50, 7); if (i % 5 === 0) m.cone(0.14, 0.4, x + 0.3, wy + 0.3, z, 0xe9a0b8, 5); }
  lathe(m, 0, 0, [[-1, 7.4], [0.9, 7.2]], 8, C.stone, { ...ph, cap: true, capCol: C.granite }); S.colR(0, 0, 6.7, -1, 0.9, 'stone'); stairsUp(flat(S, 0, 7.2 * 0.924 + 0.9), 4.4, 3, 0.3, 0.3);
  lathe(m, 0, 0, [[0.9, 5], [5.4, 5]], 8, V, ph); lathe(m, 0, 0, [[5.4, 5.25], [5.9, 5.25]], 8, C.plaster, ph);
  for (let i = 0; i < 8; i++) { const t = i * TAU / 8; m.box(1.9, 3.0, 0.1, Math.sin(t) * 4.64, 2.7, Math.cos(t) * 4.64, i % 2 ? C.plaster : 0x3a2c22, t); m.box(3.4, 0.3, 0.14, Math.sin(t) * 4.66, 4.6, Math.cos(t) * 4.66, C.vermD, t); m.cyl(0.24, 0.26, 4.5, Math.sin(t + TAU / 16) * 5, 3.15, Math.cos(t + TAU / 16) * 5, V, 8); }
  lathe(m, 0, 0, [[5.9, 5.2], [6.0, 8.6]], 8, C.vermD, ph); lathe(m, 0, 0, [[6.0, 8.6], [6.25, 8.7], [6.6, 6.9], [7.5, 4.9], [8.9, 2.7], [10.6, 0.8]], 8, (j) => j === 0 ? C.plaster : (j % 2 ? CU : 0x578a7a), { ...ph, cap: true });
  for (let i = 0; i < 8; i++) { const t = i * TAU / 8 + TAU / 16, P = (r, yy) => [Math.sin(t) * r, yy, Math.cos(t) * r], a = [P(9.3, 6.75), P(7.5, 6.75), P(5.3, 7.65), P(2.9, 9.05), P(0.9, 10.75)]; for (let k = 0; k < 4; k++) m.strut(a[k][0], a[k][1], a[k][2], a[k + 1][0], a[k + 1][1], a[k + 1][2], 0.3, 0x76a898); }
  m.cyl(0.5, 0.9, 0.7, 0, 10.9, 0, CU, 8); S.s.sphere(0.5, 0, 11.7, 0, C.gold, 8, 1, 1.2, 1); S.s.cone(0.2, 0.6, 0, 12.5, 0, C.gold, 6);
  for (const sx of [-1, 1]) { m.cyl(0.2, 0.22, 3.7, sx * 2.2, 2.75, 7.6, V, 8); S.colR(sx * 2.2, 7.6, 0.26, 0, 4.6, 'wood'); } roofK(m, 6.4, 4.4, 0, 4.6, 6.4, 1.4, CU, { bw: 5, under: V });
  bigLantern(S, 0, 2.9, 7.2, 0.5, 1.2, C.red, '辯才天', null, { rod: 0.5 }); 
  S.colR(0, 0, 5, 0.9, 10, 'wood'); altar(S, 5.6, 0.9, 3.2, 7.2 * 0.924, 4.4, 1.2);
  for (const [x, z, h] of [[-9, 6, 5], [9, 5, 4.5], [-10, -5, 5.5], [8, -8, 5], [0, -11.5, 6]]) tree(S, x, z, h, x * z > 0 ? 'pine' : 'willow', x + z);
  const B = flat(S, -7.5, 10.5, 0.5); B.m.box(1.3, 0.3, 0.9, 0, 0.15, 0, C.stone); B.s.sphere(0.4, 0, 0.9, 0, C.bronze, 6, 1, 1.5, 0.35); B.s.box(0.12, 0.9, 0.08, 0, 1.6, 0, C.bronze); B.col(0, 0, 0.65, 0.45, 0, 1.6, 'stone'); // 琵琶の碑
  info(S, 'bentendo', 4.3, 9.2, 0);
});
LMS.push(function kaneiji() {
  const l = LM.kaneiji, S = new Site(l.x, l.z, 0), WD = 0x4a3a2c;
  drape(S, -3, 2, 3, 24, 0xbdb7aa, 4);
  hall(S.on(0, -8), { w: 17, d: 13, base: 1.2, wallH: 5, roofH: 7, post: WD, body: 0x6a5642, roof: C.kawara, kohai: 7, bays: 5, under: WD });
  pagoda(S.on(-19, 8), { w: 5.2, h: 30, col: 0x8a3a2c });
  const G = S.on(0, 25); smallGate(G, 4.6, 4.2, WD); for (const sx of [-1, 1]) wall(S, sx * 3.4, 25, sx * 24, 25, 2.4, C.plaster, { base: 0.6 });
  for (const sx of [-1, 1]) for (const z of [6, 13, 20]) toro(S, sx * 4.4, z, 2.6, 0x55615a);
  tree(S, 14, 10, 9, 'broad', 3); tree(S, 20, -4, 8, 'pine', 4); S.sign('東叡山', 0, 4.9, 25.2, 1.8, 0.6, 0, { bg: '#2a2420', fg: '#c9a13b', min: true });
  info(S, 'kaneiji', 5.6, 21, 0);
});
LMS.push(function kandaMyojin() {
  const l = LM.kandamyojin, S = new Site(l.x, l.z, 0), V = C.verm, CU = C.copper;
  drape(S, -13, -2, 13, 13, (i, j) => (i + j) % 2 ? 0xbdb7aa : 0xb4aea1, 4); drape(S, -3, 19, 3, 38, 0xbdb7aa, 4);
  hall(onFront(S, 0, -10, 20, 13), { w: 19, d: 12, base: 1.4, wallH: 4.8, roofH: 6.2, roof: CU, kohai: 8, bays: 5, fascia: C.gold });
  gate2(S.on(0, 16), { w: 10, d: 5.4, h1: 4.8, h2: 3, roofH: 3.6, bays: 3, open: 1, roof: CU, over: 2.3, doors: false });
  torii(S.on(0, 36), { w: 5.6, h: 6.6, col: 0xa9a59a, mat: 'stone', gaku: '神田神社' });
  for (const sx of [-1, 1]) { wall(S, sx * 6.2, 16, sx * 15, 16, 2.3, V, { cap: CU, t: 0.4, mat: 'wood' }); wall(S, sx * 15, 16, sx * 15, -18, 2.3, V, { cap: CU, t: 0.4, mat: 'wood' }); const K = S.on(sx * 4.6, 4.5, -sx * 0.5); K.m.box(1.3, 1.3, 1.6, 0, 0.65, 0, C.stone); statue(K, sx > 0 ? 'koma_a' : 'koma_un', 0, 1.4, 0, 0, 1.5, C.mono, false) || lion(K, 0, 1.3, 0, 0); K.col(0, 0, 0.65, 0.8, 0, 1.3, 'stone'); toro(S, sx * 4.2, 22, 2.4); }
  const Dk = S.on(-10.5, 6, -0.6); Dk.m.box(3.2, 1.2, 2.6, 0, 0.6, 0, C.stone); if (!statue(Dk, 'daikoku', 0, 1.66, 0, 0, 1.9, C.mono, false)) { figure(Dk.m, 0, 1.2, 0, 3.0, 0x9a968c, { armOut: 0.5 }); Dk.m.sphere(0.8, 0, 2.3, 0.1, 0x9a968c, 7, 1.1, 0.9, 1); Dk.m.sphere(0.6, 0.9, 1.7, 0.3, 0xa9a59a, 6); } Dk.col(0, 0, 1.6, 1.3, 0, 4, 'stone'); // だいこく様
  info(S, 'kandamyojin', 4.6, 30, 0);
});
LMS.push(function yushima() {
  const l = LM.yushima, S = new Site(l.x, l.z - 9, 0), BK = 0x1d1d20, B2 = 0x28282c, RF = 0x4a665a;
  drape(S, -11, -3, 11, 11, 0xa9a49a, 4); drape(S, -3, 14, 3, 24, 0xa9a49a, 4);
  const H = onFront(S, 0, -11, 20, 13), r = hall(H, { w: 19, d: 12, base: 1.6, wallH: 6, roofH: 6, post: BK, body: B2, roof: RF, under: BK, bays: 5, door: 0x121214, lattice: 0x34343a, fascia: 0x6a8a7c, stepW: 9 });
  for (const sx of [-1, 1]) { H.s.box(0.5, 1.5, 0.6, sx * 5.2, r.top + 0.5, 0, 0x6a6c58); H.s.cone(0.3, 0.8, sx * 5.2, r.top + 1.6, 0, 0x6a6c58, 5); } H.sign('大成殿', 0, 1.6 + 6.3, 6.2, 2.2, 0.8, 0, { bg: '#1d1d20', fg: '#c9a13b', min: true });
  gate2(S.on(0, 13), { w: 8, d: 4, h1: 4.4, roofH: 2.8, bays: 3, open: 1, post: BK, body: B2, roof: RF, over: 1.8, top: 'kiri', doors: false });
  for (const sx of [-1, 1]) { wall(S, sx * 5, 13, sx * 14, 13, 3, B2, { cap: RF, t: 1.6, mat: 'wood' }); wall(S, sx * 14, 14, sx * 14, -19, 3, B2, { cap: RF, t: 1.6, mat: 'wood' }); }
  const K = S.on(10, 20, -0.5); K.m.box(2.4, 1.6, 2.4, 0, 0.8, 0, C.granite); statue(K, 'kongzi', 0, 1.6, 0, 0, 2.3) || figure(K.s, 0, 1.6, 0, 4.4, C.bronze, { armOut: 0.2, armFwd: 0.3, armY: 1.1 }); K.col(0, 0, 1.2, 1.2, 0, 6, 'stone'); K.sign('孔子像', 0, 0.9, 1.22, 1.2, 0.5, 0, { bg: '#b9b4a8', fg: '#2a2420', min: true });
  tree(S, -9, 19, 9, 'broad', 7); tree(S, 18, 4, 9, 'broad', 8); tree(S, -19, -4, 10, 'broad', 9);
  info(S, 'yushima', -4.6, 21, 0);
});
LMS.push(function nezu() {
  const l = LM.nezu, S = new Site(l.x, l.z, 0), m = S.m, V = C.verm, RF = 0x4a665a;
  drape(S, -3, 0, 3, 34, 0xbdb7aa, 4);
  hall(S.on(0, -10), { w: 15, d: 11, base: 1.2, wallH: 4.4, roofH: 5.6, roof: RF, kohai: 7, bays: 5, fascia: C.gold, body: 0x2a2624 });
  smallGate(S.on(0, 3), 4, 3.8, V, RF); for (const sx of [-1, 1]) { sukibei(S, sx * 2.5, 3, sx * 12, 3, 2.3, V, RF); sukibei(S, sx * 12, 3, sx * 12, -18, 2.3, V, RF); }
  gate2(S.on(0, 22), { w: 9, d: 5, h1: 4.6, h2: 2.9, roofH: 3.4, bays: 3, open: 1, roof: RF, over: 2.2, doors: false });
  torii(S.on(0, 36), { w: 5, h: 6, gaku: '根津神社' });
  // 池
  const pp = ngon(14, 1, 0, 8, 5.5).map(p => [p[0] - 15, p[1] + 13]); prism(m, pp.map(p => [(p[0] + 15) * 1.07 - 15, (p[1] - 13) * 1.09 + 13]), -0.6, 0.12, C.stoneD); prism(m, pp, -0.5, 0.15, C.water); S.colR(-15, 13, 5.4, -0.5, 0.62, 'stone');
  for (const [x, z, c] of [[-13, 11, 0xd9682a], [-17, 14, 0xe9e6de], [-15, 15.5, 0xd9a02a]]) m.sphere(0.2, x, 0.14, z, c, 5, 0.5, 0.2, 1.6);
  // 千本鳥居（乙女稲荷）: くぐって歩ける
  const tx = -24.5, z0 = 26, n = 30, sp = 1.15, T = S.on(tx, z0 - n * sp / 2);
  drape(S, tx - 0.8, z0 - n * sp - 2, tx + 0.8, z0 + 2, 0xa9a49a, 3);
  for (let i = 0; i < n; i++) { const z = z0 - i * sp, g = S.gl(tx, z); for (const k of [-1, 1]) m.cyl(0.07, 0.08, 2.0, tx + k * 0.82, g + 1.0, z, V, 6); m.box(1.9, 0.12, 0.1, tx, g + 1.62, z, V); m.box(2.3, 0.14, 0.2, tx, g + 2.04, z, V); m.box(2.4, 0.06, 0.26, tx, g + 2.14, z, 0x24211f); for (const k of [-1, 1]) m.box(0.2, 0.24, 0.2, tx + k * 0.82, g + 0.12, z, 0x24211f); }
  for (const k of [-1, 1]) T.col(k * 0.84, 0, 0.1, n * sp / 2, -1, 2.3, 'wood');
  const I = S.on(tx, z0 - n * sp - 5); I.m.box(2.2, 0.5, 2.2, 0, 0.25, 0, C.stone); I.m.box(1.4, 1.5, 1.4, 0, 1.25, 0, V); roofK(I.m, 2.6, 2.6, 0, 2.0, 0, 0.9, RF, { bw: 1.6 }); I.col(0, 0, 1.1, 1.1, 0, 2.9, 'wood');
  for (const k of [-1, 1]) { I.m.box(0.4, 0.6, 0.5, k * 1.6, 0.3, 1.6, C.stone); if (!statue(I, 'kitsune', k * 1.6, 0.63, 1.6, 0, 0.62, 0xd9d5c8, false)) { I.m.sphere(0.16, k * 1.6, 0.8, 1.6, 0xe9e6de, 5, 0.8, 1.3, 1); I.m.cone(0.07, 0.2, k * 1.6, 1.12, 1.66, 0xe9e6de, 4); } I.m.box(0.13, 0.12, 0.02, k * 1.6, 0.9, 1.71, C.red); }
  // つつじ
  const rr = rng(9); for (let i = 0; i < 16; i++) { const x = -20 - rr() * 3, z = -4 + i * 1.9; S.on(x, z).m.blob(0.7 + rr() * 0.3, 0, 0.45, 0, [0xd9608a, 0xc84a7a, 0xe9a0b8, C.leaf][i % 4], 0, 1.2, 0.7, 1.2); }
  for (const sx of [-1, 1]) toro(S, sx * 4, 28, 2.3); tree(S, 16, 14, 10, 'broad', 12); tree(S, 13, 30, 9, 'broad', 13);
  info(S, 'nezu', 4.6, 31, 0);
});
LMS.push(function zojoji() {
  const l = LM.zojoji, S = new Site(l.x + 12 * 0.994, l.z + 12 * 0.112, faceDir(0.994, 0.112)), m = S.m, V = C.verm, WD = 0x5a4330, GZ = 140; // 正面は東。局所 x は北。
  S.y = groundY(S.wx(0, 40), S.wz(0, 40));
  drape(S, -6, 8, 6, GZ - 6, (i, j) => (i + j) % 2 ? 0xbdb7aa : 0xb4aea1, 4.5);
  gate2(S.on(0, GZ), { w: 21, d: 10, h1: 8.4, h2: 5.8, roofH: 7, bays: 5, open: 3, over: 3.2, pr: 0.48, doors: false, lower: true });
  for (const sx of [-1, 1]) wall(S, sx * 11.6, GZ, sx * 36, GZ, 2.8, C.plaster, { base: 0.8 });
  const H = onFront(S, 0, -12, 44, 36); hall(H, { w: 44, d: 34, base: 3, wallH: 8.5, roofH: 14, post: WD, body: C.plaster, roof: 0x3a3d42, kohai: 12, bays: 7, doors: 3, over: 3.6, stepW: 14, under: WD });
  H.sign('大殿', 0, 3 + 9.1, 17.3, 2.4, 0.9, 0, { bg: '#2a2420', fg: '#c9a13b', min: true });
  jokoro(S.on(0, 24), 1.0, true);
  // 鐘楼
  const B = S.on(-30, 84), b = B.m; b.box(6, 1.0, 6, 0, 0.5, 0, C.stone); B.col(0, 0, 3, 3, -1, 1.0, 'stone'); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { b.box(0.4, 5, 0.4, sx * 2, 3.5, sz * 2, WD); B.colR(sx * 2, sz * 2, 0.3, 1, 6, 'wood'); }
  frameRect(b, 4, 4, 5.6, 0.4, 0.3, WD); roofC(b, 8, 8, 0, 6, 0, 2.8, C.kawara, { bw: 4.6, bd: 4.6, under: WD }); lathe(B.s, 0, 0, [[2.6, 0.95], [3.0, 1.0], [4.6, 0.85], [5.0, 0.5], [5.2, 0.12]], 10, 0x55615a, { cap: true }); B.s.box(0.2, 0.2, 2.6, 1.4, 3.2, 0, WD);
  // 千躰子育地蔵（赤い帽子と風車）
  const wc = [0xe9c82a, 0x3a8ad9, 0xd9488a, 0x4ab96a, 0xf2f0ea], rr = rng(21);
  for (let row = 0; row < 2; row++) {
    m.box(1.0, 0.45 + 2, 30, 26.5 + row * 1.5, 0.45 / 2 - 1 + S.gl(26.5, 8) + row * 0.35, 8, C.stoneD);
    for (let i = 0; i < 24; i++) {
      const x = 26.5 + row * 1.5, z = -6.4 + i * 1.25, y = S.gl(26.5, 8) + 0.45 + row * 0.35, c = wc[(rr() * 5) | 0];
      m.cyl(0.17, 0.21, 0.6, x, y + 0.3, z, 0xa9a59a, 6); m.sphere(0.16, x, y + 0.74, z, 0xb4b0a6, 5); m.sphere(0.175, x, y + 0.8, z, C.red, 5, 1, 0.7, 1); m.box(0.3, 0.2, 0.03, x - 0.19, y + 0.5, z, C.red, Math.PI / 2);
      m.box(0.02, 0.8, 0.02, x - 0.26, y + 0.4, z + 0.3, 0x8a9a5a); m.box(0.02, 0.36, 0.1, x - 0.28, y + 0.8, z + 0.3, c, 0, rr() * 3); m.box(0.02, 0.1, 0.36, x - 0.28, y + 0.8, z + 0.3, c, 0, rr() * 3);
    }
  }
  S.col(27.25, 8, 1.3, 15, S.gl(26.5, 8) - 1, S.gl(26.5, 8) + 1.7, 'stone');
  for (let i = 0; i < 8; i++) for (const sx of [-1, 1]) tree(S, sx * (13 + (i % 2) * 5), 34 + i * 12, 9 + i % 3, ['broad', 'pine', 'cedar'][i % 3], i);
  info(S, 'zojoji', 9.4, GZ - 12, 0);
});
LMS.push(function sengakuji() {
  const l = LM.sengakuji, fx = 0.94, fz = 0.34, S = new Site(l.x - fx * 10, l.z - fz * 10, faceDir(fx, fz)), m = S.m, WD = 0x4a3a2c;
  drape(S, -3, -1, 3, 18, 0xbdb7aa, 4);
  gate2(S.on(0, 13.5), { w: 8.4, d: 4.6, h1: 4.4, h2: 2.8, roofH: 3.2, bays: 3, open: 1, post: WD, body: 0x6a5642, over: 2, doors: false });
  hall(S.on(0, -10), { w: 15, d: 11, base: 1.2, wallH: 4.6, roofH: 6, post: WD, body: C.plaster, kohai: 7, bays: 5, under: WD });
  const O = S.on(8, 16, -0.4); O.m.box(1.8, 2.2, 1.8, 0, 1.1, 0, C.granite); statue(O, 'bushi', 0, 2.2, 0, 0, 1.45) || figure(O.s, 0, 2.2, 0, 2.6, C.bronze, { armFwd: 0.3 }); O.col(0, 0, 0.9, 0.9, 0, 4.6, 'stone'); O.sign('大石内蔵助', 0, 1.2, 0.92, 1.2, 0.4, 0, { bg: '#b9b4a8', fg: '#2a2420', min: true });
  // 赤穂義士の墓（47 基）
  const G = S.on(-19, -2), g = G.m; drape(G, -7.5, -11, 7.5, 11, 0xb4aea1, 5);
  for (const [a, b] of [[[-7.5, -11], [7.5, -11]], [[-7.5, -11], [-7.5, 11]], [[7.5, -11], [7.5, 5]], [[-7.5, 11], [7.5, 11]]]) fence(G, a[0], a[1], b[0], b[1], 1.0, C.stoneD, { step: 1.5, rails: [0.85], t: 0.14, mat: 'stone' });
  let k = 0; for (const [x, n] of [[-5.6, 16], [-0.6, 15], [4.4, 16]]) { for (let i = 0; i < n; i++, k++) { const z = -9 + i * 1.15; g.box(0.5, 0.2, 0.5, x, 0.1, z, C.stone); g.box(0.34, 1.05, 0.26, x, 0.72, z, k % 3 ? 0x8d897f : 0x9a968c); g.cyl(0.08, 0.06, 0.14, x + 0.42, 0.07, z, 0x55615a, 5); G.l.box(0.03, 0.05, 0.03, x + 0.42, 0.17, z, 0xff6a3a); if (k % 2) g.blob(0.12, x + 0.44, 0.5 + (k % 5) * 0.08, z, 0xd9d6d0, 0); } G.col(x, -9 + (n - 1) * 0.575, 0.3, n * 0.575, 0, 1.3, 'stone'); }
  const A = G.on(4.4, -9.6 + 16 * 1.15 + 0.6); roofK(A.m, 2, 2, 0, 1.9, 0, 0.6, C.kawara, { bw: 1.4 }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) A.m.box(0.1, 1.9, 0.1, sx * 0.6, 0.95, sz * 0.6, WD);
  smallGate(G.on(7.5, 8, -Math.PI / 2), 2.4, 2.8, WD); G.sign('赤穂義士墓所', 7.7, 3.2, 8, 2.2, 0.4, -Math.PI / 2, { bg: '#2a2420', fg: '#f0ead8', min: true });
  tree(S, 12, -2, 9, 'broad', 2); tree(S, -10, 14, 8, 'pine', 3);
  info(S, 'sengakuji', 4.6, 17.5, 0);
});
LMS.push(function gokokuji() {
  const l = LM.gokokuji, S = new Site(l.x, l.z, 0), V = C.verm, WD = 0x5a4330;
  drape(S, -3, 2, 3, 30, 0xbdb7aa, 4);
  gate2(S.on(0, 24), { w: 10, d: 5.4, h1: 5, roofH: 4.2, bays: 3, open: 1, over: 2.4, doors: false, backNiche: true });
  hall(S.on(0, -9), { w: 21, d: 16, base: 1.5, wallH: 5.4, roofH: 8, post: WD, body: 0x6a5642, roof: 0x587a6c, kohai: 9, bays: 7, doors: 3, under: WD, stepW: 10 });
  pagoda(S.on(-19, 8), { n: 2, w: 5.4, h: 14, col: WD, roof: 0x587a6c });
  jokoro(S.on(0, 7), 0.8, false); for (const sx of [-1, 1]) { toro(S, sx * 4.2, 14, 2.6, 0x55615a); wall(S, sx * 6.2, 24, sx * 24, 24, 2.4, C.plaster, { base: 0.6 }); }
  tree(S, 15, 10, 10, 'broad', 3); tree(S, 20, -8, 9, 'cedar', 4);
  info(S, 'gokokuji', 4.6, 29.5, 0);
});
LMS.push(function yasukuni() {
  const l = LM.yasukuni, S = new Site(l.x - 13, l.z + 8, face(90)), ST_ = 0x4a4038;
  torii(S, { w: 15, h: 25, col: ST_, L: 's', r: 1.0, kind: 'shinmei', mat: 'metal', baseCol: C.granite, lean: 0 });
  drape(S, -5, -34, 5, 6, C.gravel, 5);
  for (const sx of [-1, 1]) { const T = S.on(sx * 8.8, -12), m = T.m; m.box(3, 1.6, 3, 0, 0.8, 0, C.granite); m.box(1.5, 4, 1.5, 0, 3.6, 0, C.stone); m.box(2.6, 0.5, 2.6, 0, 5.85, 0, C.stone); T.l.box(1.5, 1.5, 1.5, 0, 6.85, 0, C.paper); for (const a of [-1, 1]) for (const b of [-1, 1]) m.box(0.22, 1.5, 0.22, a * 0.8, 6.85, b * 0.8, C.stone); m.cone(2.2, 1.4, 0, 8.3, 0, C.stone, 4, 0, Math.PI / 4); T.col(0, 0, 1.5, 1.5, 0, 9, 'stone'); }
  stele(S, 10, 4, 0.9, 4.2, '靖國神社', 0, C.granite);
  info(S, 'yasukuni', 6.6, 3, 0);
});
LMS.push(function tsukuda() {
  const l = LM.tsukuda, S = new Site(l.x, l.z, face(270)), m = S.m, V = C.verm, WD = C.wood;
  drape(S, -1.6, -1, 1.6, 13, 0xbdb7aa, 4);
  torii(S.on(0, 12), { w: 3.6, h: 4.6, col: 0xa9a59a, mat: 'stone', gaku: '住吉神社' });
  hall(S.on(0, -5), { w: 6.4, d: 5, base: 0.8, wallH: 3.2, roofH: 3.4, post: WD, body: 0x9a7a52, roof: C.copper, kohai: 3.6, bays: 3, under: C.woodD, stepW: 3 });
  for (const sx of [-1, 1]) { toro(S, sx * 2.6, 6, 1.9); const K = S.on(sx * 2.4, 2.4); K.m.box(0.8, 0.8, 1.0, 0, 0.4, 0, C.stone); if (!statue(K, sx > 0 ? 'koma_a' : 'koma_un', 0, 0.86, 0, 0, 0.9, C.mono, false)) { K.m.sphere(0.3, 0, 1.1, 0, 0x9a968c, 6, 0.9, 1, 1.2); K.m.sphere(0.2, 0, 1.45, 0.25, 0x9a968c, 5); } K.col(0, 0, 0.4, 0.5, 0, 1.5, 'stone'); }
  // 堀と赤い小橋（佃小橋）
  prism(m, [[9.6, 12.4], [15.4, 12.4], [15.4, -8.4], [9.6, -8.4]], -0.8, 0.1, C.stoneD); prism(m, [[10, 12], [15, 12], [15, -8], [10, -8]], -0.6, 0.13, C.water);
  S.col(12.5, -3.9, 2.9, 4.5, -0.6, 0.62, 'stone'); S.col(12.5, 7.9, 2.9, 4.5, -0.6, 0.62, 'stone');
  const hs = [0.25, 0.5, 0.74, 0.94, 1.04, 0.94, 0.74, 0.5, 0.25];
  hs.forEach((h, i) => { const x = 8.5 + (i + 0.5) * 0.9; m.box(0.92, 0.22, 3.2, x, h - 0.11, 2, 0x8a5a3a); S.col(x, 2, 0.46, 1.6, h - 0.3, h, 'wood'); });
  for (const sz of [-1, 1]) { for (let i = 0; i <= 9; i += 3) { const x = 8.5 + i * 0.9, h = i === 0 || i === 9 ? 0.1 : hs[i - 1] * 0.5 + hs[Math.min(8, i)] * 0.5; m.cyl(0.11, 0.11, 1.2, x, h + 0.6, 2 + sz * 1.55, V, 6); m.cone(0.13, 0.28, x, h + 1.36, 2 + sz * 1.55, 0x24211f, 6); if (i < 9) { const h2 = i === 6 ? 0.1 : hs[i + 2] * 0.5 + hs[Math.min(8, i + 3)] * 0.5; for (const yy of [1.0, 0.55]) m.strut(x, h + yy, 2 + sz * 1.55, x + 2.7, h2 + yy, 2 + sz * 1.55, 0.1, V, 0.08); } } S.col(12.55, 2 + sz * 1.6, 4.1, 0.08, 0, 2.3, 'wood'); }
  stele(S, -4.6, 9, 0.7, 2.2, '佃島渡船', 0.3); tree(S, -6, -2, 7, 'broad', 5); tree(S, 6, -7, 6, 'pine', 6);
  info(S, 'tsukuda', 3.6, 10, 0);
});
LMS.push(function ryogoku() {
  const l = LM.ryogoku, [x, z] = spot(l.x, l.z, 15, [0, 1]), S = new Site(x, z, face(0)), WD = 0x4a3a2c; // 回向院。正面は北（通り側）
  drape(S, -2.5, -2, 2.5, 13, 0xbdb7aa, 4);
  smallGate(S.on(0, 12.5), 4.4, 4.4, 0x6a6c68, 0x587a6c); S.sign('回向院', 0, 5.0, 12.7, 2.0, 0.6, 0, { bg: '#2a2420', fg: '#c9a13b', min: true });
  hall(S.on(0, -7), { w: 12, d: 9, base: 1.0, wallH: 4.4, roofH: 5, post: WD, body: C.plaster, kohai: 5.6, bays: 3, under: WD });
  stele(S, -7.5, 5, 1.8, 3.6, '力塚', 0.5, 0x7f7b72); stele(S, 7, 6.5, 0.9, 2.2, '鼠小僧之墓', -0.5); stele(S, 8.6, 2.5, 1.1, 2.8, '万霊供養塔', -0.7, 0x8d897f); stele(S, -9.5, 0, 0.8, 1.8, '犬猫供養', 0.8); stele(S, 10, -2, 0.8, 2.0, '海難供養', -0.9, 0x7f7b72);
  for (const sx of [-1, 1]) toro(S, sx * 3.2, 7, 2.2); tree(S, -10, -8, 8, 'broad', 3);
  info(S, 'ryogoku', 4.4, 10.5, 0);
});
LMS.push(function fukagawa() {
  const l = LM.fukagawa, S = new Site(l.x, l.z, 0), V = C.verm, WD = 0x4a3a2c;
  // 富岡八幡宮（東）
  const H = S.on(15, 0); drape(H, -3, 0, 3, 28, 0xbdb7aa, 4);
  torii(H.on(0, 27), { w: 7, h: 9.5, gaku: '富岡八幡宮' });
  hall(H.on(0, -8), { w: 14, d: 10, base: 1.4, wallH: 4.6, roofH: 5.8, roof: C.copper, kohai: 7, bays: 5, fascia: C.gold });
  for (const sx of [-1, 1]) { toro(H, sx * 4, 18, 2.6); toro(H, sx * 4, 8, 2.2); }
  stele(H, 9.5, 12, 2.2, 3.6, '横綱力士碑', -0.5, 0x7f7b72);
  const In = H.on(-7.5, 20, 0.4); In.m.box(2.6, 0.4, 1.4, 0, 0.2, 0, C.granite); statue(In, 'tabibito', 0, 0.43, 0, 0, 1.22) || figure(In.s, 0, 0.4, 0, 2.2, C.bronze, { armFwd: 0.4 }); In.col(0, 0, 1.3, 0.7, 0, 2.6, 'stone'); In.sign('伊能忠敬像', 0, 0.22, 0.71, 1.4, 0.3, 0, { bg: '#b9b4a8', fg: '#2a2420', min: true });
  // 深川不動堂（西）
  const F = S.on(-17, 0); drape(F, -3, 0, 3, 28, 0xbdb7aa, 4);
  archSign(F.on(0, 28), { span: 6.4, h: 4.6, col: V, text: '成田山 深川不動堂', bg: '#b5392a', fg: '#f6e7b0', min: true, bandH: 1.0, rise: 0.4, L: 'm', mat: 'wood', lower: false });
  hall(F.on(0, -8), { jin: 't', rite: '深川不動堂', w: 13, d: 10, base: 1.3, wallH: 4.6, roofH: 6, post: WD, body: 0x6a5642, kohai: 6.4, bays: 5, under: WD });
  jokoro(F.on(0, 4.5), 0.8, true);
  for (let i = 0; i < 6; i++) { const N = F.on(i % 2 ? 3.6 : -3.6, 9 + i * 2.8); N.s.cyl(0.03, 0.04, 4.4, 0, 2.2, 0, 0x8a9a5a, 5); N.sign('深川不動尊', 0.36, 2.6, 0, 0.6, 3.2, 0, { vertical: true, bg: '#b5392a', fg: '#ffffff', min: true, double: true, gap: 0.03 }); N.colR(0, 0, 0.07, 0, 4.4, 'wood'); }
  info(S, 'fukagawa', -1, 24, 0);
});
LMS.push(function atago() {
  const l = LM.atago, S = new Site(l.x - 2, l.z, face(90)), m = S.m, V = C.verm, n = 40, rise = 0.3, run = 0.36, zt = 10; // 東向きの「出世の石段」
  S.y = groundY(S.wx(0, zt + n * run), S.wz(0, zt + n * run)) + n * rise; S.flat = true;
  frust(m, 46, 40, 26, 24, 0, -17, 0, -2, 0x5d7446, 0, true, 0xa9a08a); m.box(26, 14, 24, 0, -7.02, -2, 0x6a6a50);
  S.col(0, -2, 13, 12, -20, 0, 'stone'); S.col(0, -2, 17, 15.5, -20, -6, 'stone'); S.col(0, -2, 21, 19, -20, -12, 'stone');
  // 石段（踊り場なしの急坂）
  for (let i = 0; i < n; i++) { const top = -(i + 1) * rise, zc = zt + (i + 0.5) * run; m.box(5, 3.2, run, 0, top - 1.6, zc, i % 2 ? 0xa9a59a : 0x9f9b90); S.col(0, zc, 2.5, run / 2, top - 3.2, top, 'stone'); }
  for (const sx of [-1, 1]) { m.strut(sx * 2.8, 0.1, zt, sx * 2.8, -n * rise + 0.1, zt + n * run, 0.6, 0x8d897f, 1.1); S.col(sx * 2.85, zt + n * run / 2, 0.3, n * run / 2, -n * rise - 1, 0.6, 'stone'); m.box(8, 16, n * run, sx * 6.8, -9, zt + n * run / 2, 0x556b40, 0, 0, 0); }
  S.s.strut(0, 0.95, zt, 0, -n * rise + 0.95, zt + n * run, 0.06, C.steel); for (let i = 0; i <= 8; i++) S.s.box(0.05, 0.95, 0.05, 0, 0.47 - i * n * rise / 8, zt + i * n * run / 8, C.steel);
  for (const sx of [-1, 1]) S.col(sx * 6.8, zt + n * run * 0.3, 4, n * run * 0.3, -20, -n * rise * 0.3, 'stone');
  const F = new Site(S.wx(0, zt + n * run + 2.2), S.wz(0, zt + n * run + 2.2), S.a); torii(F, { w: 4.6, h: 5.6, col: 0xa9a59a, mat: 'stone', gaku: '愛宕神社' }); info(F, 'atago', 4.4, 1.5, 0);
  // 山の上: 丹塗りの門と社殿
  m.quad([-2, 0.03, zt], [2, 0.03, zt], [2, 0.03, -3], [-2, 0.03, -3], 0xbdb7aa);
  const Gt = flat(S, 0, 5); for (const sx of [-1, 1]) { Gt.m.cyl(0.24, 0.26, 3.6, sx * 2, 1.8, 0, V, 8); Gt.m.cyl(0.18, 0.2, 3.0, sx * 2, 1.5, -1.5, V, 8); Gt.colR(sx * 2, 0, 0.3, 0, 3.6, 'wood'); Gt.colR(sx * 2, -1.5, 0.26, 0, 3.6, 'wood'); wall(Gt, sx * 2.6, 0, sx * 9, 0, 1.9, V, { cap: 0x587a6c, t: 0.3, mat: 'wood' }); }
  Gt.m.box(5, 0.4, 0.34, 0, 3.5, 0, V); roofK(Gt.m, 7, 4, 0, 3.7, -0.6, 1.4, 0x587a6c, { bw: 5, under: V });
  const Hs = flat(S, 0, -7); hall(Hs, { w: 8, d: 6, base: 0.8, wallH: 3.4, roofH: 3.8, roof: 0x587a6c, kohai: 4, bays: 3, steps: false }); stairsUp(flat(Hs, 0, (6 + 2.1 * 0.9) / 2 + 4 * 0.3), 3.6, 4, 0.2, 0.3);
  const Pd = flat(S, -8, 3); prism(Pd.m, ngon(10, 1, 0, 3, 2.2), -0.3, 0.1, C.stoneD); prism(Pd.m, ngon(10, 1, 0, 2.7, 1.9), -0.2, 0.13, C.water); Pd.colR(0, 0, 2.2, -0.3, 0.6, 'stone');
  for (const [x, z, h, k] of [[10, 6, 9, 'broad'], [-10, -8, 10, 'cedar'], [10, -10, 9, 'broad'], [-11, 9, 8, 'broad'], [6, -11, 8, 'cedar']]) tree(S, x, z, h, k, x + z);
  const NF = new Site(S.x, S.z, S.a); for (const [x, z, h] of [[17, 12, 9], [-17, 10, 10], [19, -8, 9], [-18, -12, 10], [0, -21, 11], [9, -19, 9], [-9, 22, 8], [14, 26, 8], [-13, 27, 9]]) tree(NF, x, z, h, 'broad', x - z);
  stele(S, 6, 2, 0.6, 1.5, '三等三角点', -0.4);
});
// ───────── 14. 銀座・築地・本郷・新宿の名所 ─────────
/** (x,z) を接線 (tx,tz) の向きにずらして、交わる道 other から half だけ離す */
function slideFrom(x, z, tx, tz, other, half) {
  const o = roadPt(other, x, z), need = o.cor + half + 1 - o.d; if (need <= 0) return [x, z];
  const k = ((x - o.x) * tx + (z - o.z) * tz) >= 0 ? 1 : -1; return [x + tx * k * need * 1.08, z + tz * k * need * 1.08];
}
LMS.push(function kabukiza() {
  const l = LM.kabukiza, r = roadPt('harumi', l.x, l.z), nx = -r.dz * r.side, nz = r.dx * r.side, [kx, kz] = slideFrom(r.x + nx * (r.cor + 10.5), r.z + nz * (r.cor + 10.5), r.dx, r.dz, 'showa', 16), S = new Site(kx, kz, faceDir(-nx, -nz)), m = S.m, W = 0xe8e4da, K = 0x3a3d42, V = C.verm;
  m.box(31, 14, 17, 0, 4, 0, W); m.box(31.3, 1.0, 17.3, 0, 0.5, 0, C.granite); S.col(0, 0, 15.5, 8.5, -3, 11, 'stone');
  m.box(14, 5, 17.2, 0, 13, 0, W); roofC(m, 22, 18, 0, 15.4, 0, 6, K, { ry: Math.PI / 2, bw: 17.4, bd: 14.2, under: W, gcol: W, lift: 1.2 });
  for (const sx of [-1, 1]) { roofC(m, 12.5, 21, sx * 10.6, 11, 0, 4.2, K, { bw: 9.6, bd: 17.2, under: W, gcol: W, top: 'hip', lift: 1.0 }); m.box(31.6, 0.4, 2.2, 0, 6.3, 9.2, K, 0, 0.2); }
  // 唐破風の車寄せ
  roofC(m, 7, 10.5, 0, 6.6, 10, 2.4, K, { ry: Math.PI / 2, bw: 5, bd: 8.6, under: W, gcol: 0xd9c48a, lift: 0.9, top: 'gable' });
  for (const sx of [-1, 1]) for (const k of [1.4, 4.2]) { m.box(0.5, 6.6, 0.5, sx * k, 3.3, 12.4, W); S.colR(sx * k, 12.4, 0.36, 0, 6.6, 'stone'); }
  for (const x of [-11, -5.5, 0, 5.5, 11]) { m.box(2.6, 3.2, 0.2, x, 2.6, 8.52, 0x3a2c22); m.box(3.0, 0.3, 0.3, x, 4.4, 8.56, V); }
  for (let i = 0; i < 12; i++) { const x = -13.2 + i * 2.4; if (Math.abs(x) > 4.6) chochin(S, x, 5.1, 9.3, 0.3, 0.7); m.box(1.2, 2.0, 0.1, x, 8.6, 8.52, 0x4a3a2c); }
  fence(S.at(0, 8.8, 0, 6.9), -15.4, 0, 15.4, 0, 0.8, V, { step: 1.4, col: false });
  S.sign('歌舞伎座', 0, 5.3, 12.72, 4.4, 1.1, 0, { bg: '#4a2a6a', fg: '#f6e7b0', min: true, border: '#c9a13b' });
  [['寿 初春大歌舞伎', '#b5392a'], ['昼の部 夜の部', '#2a3a5a'], ['一幕見席', '#3f6a42'], ['大入', '#b5392a']].forEach(([t, bg], i) => S.sign(t, [-13.5, -8.2, 8.2, 13.5][i], 2.6, 8.66, 1.0, 3.0, 0, { vertical: true, bg, fg: '#ffffff', min: true }));
  // うしろの高いビル
  gbox(S, 27, 87, 13, 0, -3, -16, 0xdad6cc); for (const k of [-1, 1]) gbox(S, 1.6, 87, 13.6, k * 13, -3, -16, 0xc6c2b8, 0, { solid: true }); S.col(0, -16, 13.8, 6.8, -3, 84, 'stone'); ST.beacons.push([S.wx(12, -16), S.y + 85, S.wz(12, -16)]);
  info(S, 'kabukiza', 8.5, 10.6, 0);
});
LMS.push(function wako() {
  const l = LM.wako, c0 = roadPt('chuo', l.x, l.z), h1 = roadPt('harumi', c0.x, c0.z), c1 = roadPt('chuo', h1.x, h1.z), W = 15, H = 24, G = 0xd9d2c0, GD = 0xc4bda9;
  let best = null; for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) { const a = s1 * (c1.cor + W / 2 + 0.6), b = s2 * (h1.cor + W / 2 + 0.6), px = c1.x + h1.dx * a + c1.dx * b, pz = c1.z + h1.dz * a + c1.dz * b; if (!best || pz < best.pz) best = { px, pz, s1, s2 }; }
  const S = new Site(best.px, best.pz, faceDir(-best.s2 * c1.dx, -best.s2 * c1.dz)), m = S.m, cs = (S.ca * -best.s1 * h1.dx + S.sa * -best.s1 * h1.dz) > 0 ? 1 : -1, hw = W / 2, R = 6;
  // 交差点に向いた角を丸める
  const pts = [[-hw * cs, hw]]; for (let i = 0; i <= 6; i++) { const t = i / 6 * Math.PI / 2; pts.push([cs * (hw - R + Math.sin(t) * R), hw - R + Math.cos(t) * R]); } pts.push([hw * cs, -hw], [-hw * cs, -hw]); if (cs < 0) pts.reverse();
  prism(m, pts, -3, H, G, 0x9a958a); prism(m, pts.map(p => [p[0] * 1.02, p[1] * 1.02]), 4.6, 5.3, GD); prism(m, pts.map(p => [p[0] * 1.03, p[1] * 1.03]), H - 0.9, H + 0.3, GD); prism(m, pts.map(p => [p[0] * 1.004, p[1] * 1.004]), 0.4, 4.2, 0x5a5650, false); prism(m, pts.map(p => [p[0] * 1.02, p[1] * 1.02]), -3, 0.5, 0x4a4744);
  S.col(0, 0, hw, hw, -3, H, 'stone');
  // 柱のあいだの窓: 下の 3 層は、青銅の飾り板をはさんだ縦長のひと続き。その上に四角い窓、軒の下にアーチの窓
  const GLS = 0x232d36, bays = []; for (let i = 0; i < 3; i++) { const q = hw - 2.2 - i * 2.9; bays.push([-cs * q, hw, 0], [cs * hw, -q, cs * Math.PI / 2]); } for (let i = 1; i <= 5; i += 2) { const t = i / 6 * Math.PI / 2; bays.push([cs * (hw - R + Math.sin(t) * R), hw - R + Math.cos(t) * R, cs * t]); }
  for (const [x, z, ry] of bays) { const B = S.at(x, z, ry), w = B.m, fr = (cx, y, ww, h, d = 0.16) => { for (const e of [-1, 1]) { w.box(0.16, h + 0.32, d, cx + e * (ww / 2 + 0.08), y, d / 2, G); w.box(ww + 0.32, 0.16, d, cx, y + e * (h / 2 + 0.08), d / 2, G); } }, pane = (cx, y, ww, h, nx, ny) => { w.box(ww, h, 0.05, cx, y, 0.02, GLS); if (hash2(Math.round(x * 3), Math.round(y * 5), Math.round(z * 3)) < 0.55) B.l.box(ww * 0.98, h * 0.5, 0.01, cx, y - h * 0.22, 0.052, 0x7a5c30); for (let i = 1; i < nx; i++) w.box(0.06, h, 0.09, cx - ww / 2 + ww * i / nx, y, 0.06, C.bronze); for (let i = 1; i < ny; i++) w.box(ww, 0.05, 0.08, cx, y - h / 2 + h * i / ny, 0.055, C.bronze); };
    w.box(1.76, 9.7, 0.03, 0, 10.6, 0.005, GD); fr(0, 10.6, 1.62, 9.6, 0.3); w.box(2.3, 0.26, 0.5, 0, 5.62, 0.24, GD); for (const e of [-1, 1]) w.box(0.2, 0.34, 0.34, e * 0.92, 5.34, 0.18, G); w.box(2.2, 0.22, 0.46, 0, 15.72, 0.22, GD); w.box(0.44, 0.62, 0.42, 0, 15.5, 0.24, G);
    for (let f = 0; f < 3; f++) { const y = 7.0 + f * 3.3; pane(0, y, 1.6, 2.3, 3, 3); if (f < 2) { w.box(1.6, 0.92, 0.1, 0, y + 1.64, 0.05, C.bronze); w.box(1.34, 0.66, 0.06, 0, y + 1.64, 0.12, C.bronze); for (const e of [-0.42, 0, 0.42]) { w.cyl(0.17, 0.17, 0.06, e, y + 1.64, 0.16, C.bronze, 14, Math.PI / 2); w.box(0.06, 0.5, 0.05, e, y + 1.64, 0.18, C.bronze); } w.box(1.66, 0.09, 0.18, 0, y + 1.17, 0.09, C.bronze); w.box(1.66, 0.09, 0.18, 0, y + 2.1, 0.09, C.bronze); } }
    pane(0, 18.05, 1.5, 1.7, 2, 2); fr(0, 18.05, 1.5, 1.7); w.box(1.95, 0.14, 0.34, 0, 17.0, 0.16, GD);
    for (const e of [-0.52, 0.52]) { w.cyl(0.52, 0.52, 0.12, e, 21.35, 0.06, G, 18, Math.PI / 2); w.box(1.0, 1.35, 0.12, e, 20.7, 0.06, G); w.cyl(0.36, 0.36, 0.06, e, 21.35, 0.12, GLS, 18, Math.PI / 2); w.box(0.72, 1.3, 0.06, e, 20.72, 0.12, GLS); w.box(0.05, 1.6, 0.06, e, 20.9, 0.17, C.bronze); w.box(0.72, 0.05, 0.06, e, 21.3, 0.17, C.bronze); w.box(0.16, 0.3, 0.2, e, 21.86, 0.1, GD); } w.cyl(0.075, 0.09, 1.3, 0, 20.7, 0.2, G, 10); w.box(0.26, 0.14, 0.26, 0, 21.38, 0.2, GD); w.box(2.3, 0.14, 0.32, 0, 19.96, 0.14, GD); }
  const ring = k => pts.map(p => [p[0] * k, p[1] * k]); prism(m, ring(1.012), 16.35, 16.75, GD); prism(m, ring(1.022), 16.75, 16.95, G); prism(m, ring(1.01), 19.3, 19.6, GD); prism(m, ring(1.045), H - 0.45, H - 0.2, G); prism(m, ring(1.055), H - 0.2, H + 0.02, GD);
  { // 軒の歯形のならびと、屋上の手すり
    const P = pts, n = P.length; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.2 || (Math.abs(a[1] + hw) < 0.01 && Math.abs(b[1] + hw) < 0.01) || (Math.abs(a[0] + cs * hw) < 0.01 && Math.abs(b[0] + cs * hw) < 0.01)) continue; const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, o = uz * mx - ux * mz > 0 ? 1 : -1, nx = uz * o, nz = -ux * o, ry = Math.atan2(nx, nz);
      for (let k = 0, c = Math.max(1, Math.round(L / 0.42)); k < c; k++) { const s = (k + 0.5) / c * L, x = a[0] + ux * s, z = a[1] + uz * s; m.box(0.2, 0.24, 0.24, x + nx * 0.16, H - 1.06, z + nz * 0.16, G, ry); m.cyl(0.07, 0.085, 0.72, x - nx * 0.2, H + 0.72, z - nz * 0.2, G, 7); } m.box(L + 0.1, 0.14, 0.34, mx - nx * 0.2, H + 1.14, mz - nz * 0.2, GD, ry); m.box(L + 0.1, 0.12, 0.34, mx - nx * 0.2, H + 0.36, mz - nz * 0.2, GD, ry); m.box(0.42, 0.95, 0.42, a[0] - nx * 0.2, H + 0.76, a[1] - nz * 0.2, G, ry); } }
  // 時計塔
  const T = S.at(cs * (hw - R + 1.2), hw - R + 1.2, cs * Math.PI / 4, H), t = T.m; t.box(6.4, 1.2, 6.4, 0, 0.6, 0, GD); t.box(5.2, 6.4, 5.2, 0, 4.4, 0, G); t.box(5.8, 0.5, 5.8, 0, 7.8, 0, GD); for (const a of [-1, 1]) for (const b of [-1, 1]) { t.box(0.8, 6.4, 0.8, a * 2.35, 4.4, b * 2.35, G); t.box(1.0, 0.3, 1.0, a * 2.35, 1.4, b * 2.35, GD); t.box(1.0, 0.36, 1.0, a * 2.35, 7.35, b * 2.35, GD); t.cyl(0.16, 0.3, 1.1, a * 2.5, 8.6, b * 2.5, G, 10); T.s.sph && T.s.sph(0.2, a * 2.5, 9.25, b * 2.5, GD); } t.box(6.3, 0.22, 6.3, 0, 8.12, 0, G); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, U = T.at(Math.sin(a) * 1.8, Math.cos(a) * 1.8, a).m; for (let i = 0; i < 6; i++) U.box(1.7, 0.08, 0.14, 0, 8.45 + i * 0.17, 0.05, C.bronze); U.box(0.3, 1.5, 0.2, -1.15, 8.9, 0.05, GD); U.box(0.3, 1.5, 0.2, 1.15, 8.9, 0.05, GD); } t.box(3.6, 1.6, 3.6, 0, 8.8, 0, G); frust(t, 3.9, 3.9, 0.5, 0.5, 0, 9.6, 11.4, 0, 0x587a6c); T.s.cyl(0.05, 0.08, 3.2, 0, 13, 0, C.steel, 5);
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, sx = Math.sin(a), cz = Math.cos(a); const rx = k % 2 ? 0 : Math.PI / 2, rz = k % 2 ? Math.PI / 2 : 0; t.cyl(1.75, 1.75, 0.12, sx * 2.62, 4.6, cz * 2.62, 0x2a2420, 20, rx, 0, rz); T.l.cyl(1.55, 1.55, 0.06, sx * 2.78, 4.6, cz * 2.78, 0xb8b098, 32, rx, 0, rz); const N = T.at(sx * 2.82, cz * 2.82, a).m; for (let i = 0; i < 12; i++) { const q = i * Math.PI / 6; N.box(i % 3 ? 0.07 : 0.12, i % 3 ? 0.22 : 0.34, 0.03, Math.sin(q) * 1.32, 4.6 + Math.cos(q) * 1.32, 0, 0x18181a, 0, 0, -q); } }
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, sx = Math.sin(a), cz = Math.cos(a); ST.clocks.push({ x: T.wx(sx * 2.86, cz * 2.86), y: T.y + 4.6, z: T.wz(sx * 2.86, cz * 2.86), ry: a - T.a, r: 1.4 }); }
  // 1階のショーウインドーと、石の柱
  { const win = (x, z, ry, w, col) => { const B = new Site(S.wx(x, z), S.wz(x, z), S.a + ry, S.y); const M = B.m, bk = [0x3a1a22, 0x1c2a44, 0x23382e][cols.indexOf(col)] ?? 0x3a1a22; M.box(w, 2.5, 0.04, 0, 2.15, 0.0, bk); for (let i = 0; i < 13; i++) B.l.cyl(0.06, 0.06, 2.4, -w / 2 + w * (i + 0.5) / 13, 2.15, 0.03, i % 2 ? shade(bk, 2.6) : shade(bk, 2.0), 7); // 奥の幕
    M.box(w, 0.14, 0.44, 0, 0.95, 0.2, 0xe8e2d2); for (const e of [-1, 1]) { M.box(0.09, 2.62, 0.5, e * (w / 2 + 0.05), 2.13, 0.22, C.bronze); M.box(0.3, 3.5, 0.2, e * (w / 2 + 0.24), 2.2, 0.1, 0x4a4744); } M.box(w + 0.2, 0.1, 0.5, 0, 3.44, 0.22, C.bronze); M.box(w + 0.2, 0.12, 0.5, 0, 0.84, 0.22, C.bronze); M.box(w + 0.7, 0.4, 0.24, 0, 3.72, 0.12, 0x4a4744);
    for (const e of [-0.3, 0, 0.3]) B.l.cyl(0.05, 0.05, 0.05, e * w, 3.36, 0.24, 0xfff0d0, 8);
    M.cyl(0.24, 0.24, 0.62, -w * 0.28, 1.32, 0.2, 0xf2f0ea, 18); M.cyl(0.2, 0.2, 1.05, 0, 1.54, 0.2, 0xf2f0ea, 18); M.cyl(0.22, 0.22, 0.4, w * 0.28, 1.22, 0.2, 0xf2f0ea, 18);
    M.cyl(0.25, 0.25, 0.09, 0, 2.36, 0.2, C.gold, 24, Math.PI / 2); B.l.cyl(0.21, 0.21, 0.02, 0, 2.36, 0.255, 0xfbf7ea, 24, Math.PI / 2); M.box(0.02, 0.15, 0.015, 0, 2.42, 0.27, 0x18181a); M.box(0.11, 0.02, 0.015, 0.05, 2.36, 0.27, 0x18181a); M.cyl(0.08, 0.13, 0.06, 0, 2.09, 0.2, C.gold, 14);
    M.sphere(0.17, -w * 0.28, 1.8, 0.2, col, 16, 1, 1.05, 1); M.cyl(0.06, 0.09, 0.2, -w * 0.28, 2.04, 0.2, col, 14); M.cyl(0.1, 0.06, 0.05, -w * 0.28, 2.15, 0.2, C.gold, 14);
    M.box(0.42, 0.24, 0.2, w * 0.28, 1.55, 0.2, col); M.box(0.43, 0.05, 0.21, w * 0.28, 1.6, 0.2, C.gold); for (const e of [-0.1, 0.1]) M.box(0.025, 0.2, 0.025, w * 0.28 + e, 1.76, 0.2, C.gold); M.box(0.22, 0.025, 0.025, w * 0.28, 1.86, 0.2, C.gold); };
    const cols = [0x7a2a30, 0x2a3a5a, 0x3a5a46]; for (let i = 0; i < 3; i++) { const q = hw - 2.2 - i * 2.9; win(-cs * q + 0, hw * 1.004, 0, 2.1, cols[i]); win(cs * hw * 1.004, -q, -cs * Math.PI / 2, 2.1, cols[(i + 1) % 3]); m.box(0.5, 4, 0.3, -cs * (q - 1.45), 2.4, hw, G); m.box(0.3, 4, 0.5, cs * hw, 2.4, -(q - 1.45), G); }
    for (let i = 1; i <= 5; i += 2) { const t = i / 6 * Math.PI / 2, rr = R + 0.04; win(cs * (hw - R + Math.sin(t) * rr), hw - R + Math.cos(t) * rr, -cs * t, 2.2, cols[i >> 1]); } }
  info(S, 'wako', -cs * 4.5, hw + 0.9, 0);
});
LMS.push(function honganji() {
  const l = LM.honganji, r = roadPt('harumi', l.x, l.z), nx = -r.dz * r.side, nz = r.dx * r.side, kk = (r.dx + r.dz) < 0 ? 1 : -1, fx = r.dx * kk, fz = r.dz * kk; // 正面は北西
  const S = new Site(r.x + nx * (r.cor + 27), r.z + nz * (r.cor + 27), faceDir(fx, fz)), m = S.m, G = 0xc9c2b0, GD = 0xaaa392, B = 2.2;
  m.box(50, B + 3, 16, 0, B / 2 - 1.5, -1, GD); S.col(0, -1, 25, 8, -3, B, 'stone');
  m.box(20, 11, 18, 0, B + 5.5, -2, G); S.col(0, -1.77, 10, 9.23, B, B + 19, 'stone'); m.cyl(8.2, 8.2, 18.6, 0, B + 11, -2, G, 56, Math.PI / 2); m.cyl(6.6, 6.6, 0.4, 0, B + 11.2, 7.2, 0x8f8a7c, 56, Math.PI / 2); m.cyl(5.2, 5.2, 0.5, 0, B + 11.2, 7.3, 0x2c3238, 56, Math.PI / 2); m.box(14.6, 2.5, 0.3, 0, B + 6.25, 7.5, G);
  m.cone(1.3, 3, 0, B + 20.4, 7, G, 8); m.cyl(0.9, 1.2, 1.2, 0, B + 19.2, 7, GD, 8); S.s.sphere(0.5, 0, B + 22.4, 7, C.gold, 6);
  for (const sx of [-1, 1]) {
    m.box(14, 8, 12, sx * 17, B + 4, -1, G); m.box(14.4, 0.6, 12.4, sx * 17, B + 8.1, -1, GD); S.col(sx * 17, -1, 7, 6, B, B + 8.4, 'stone');
    m.box(5.4, 12, 5.4, sx * 23, B + 6, 1, G); m.box(6, 0.6, 6, sx * 23, B + 12.2, 1, GD); m.cyl(2.2, 2.4, 2.2, sx * 23, B + 13.5, 1, G, 10); m.sphere(2.2, sx * 23, B + 14.6, 1, G, 28, 1, 1.1, 1); m.cone(0.5, 2, sx * 23, B + 18, 1, GD, 6); S.col(sx * 23, 1, 2.7, 2.7, B, B + 17, 'stone');
    for (let i = 0; i < 4; i++) { m.box(1.5, 3.6, 0.16, sx * (11.8 + i * 2.5), B + 4.2, 5.02, 0x2c3238); m.cyl(0.75, 0.75, 0.16, sx * (11.8 + i * 2.5), B + 6, 5.02, 0x2c3238, 28, Math.PI / 2); }
    const Ln = S.on(sx * 8.5, 14.5, -sx * 0.3); Ln.m.box(1.6, 1.4, 2, 0, 0.7, 0, G); statue(Ln, sx > 0 ? 'koma_a' : 'koma_un', 0, 1.53, 0, 0, 1.9, C.mono, false) || lion(Ln, 0, 1.4, 0, 0); Ln.col(0, 0, 0.8, 1, 0, 1.4, 'stone');
  }
  for (const x of [-6.3, -2.1, 2.1, 6.3]) { m.cyl(0.6, 0.66, 7, x, B + 3.5, 8.2, G, 24); m.box(1.6, 0.5, 1.6, x, B + 7.2, 8.2, GD); S.colR(x, 8.2, 0.7, B, B + 7, 'stone'); }
  m.box(16, 1.2, 3.4, 0, B + 8, 8, G); for (const x of [-4.2, 0, 4.2]) { m.box(3.0, 4.9, 0.14, x, B + 2.5, 7.36, GD); for (const k of [-1, 1]) { m.box(1.27, 4.6, 0.2, x + k * 0.65, B + 2.4, 7.37, 0x4a3a28); for (const y of [1.2, 3.4]) m.box(0.9, 1.6, 0.05, x + k * 0.65, B + y, 7.48, 0x5c4a34); S.s.sphere(0.05, x + k * 0.12, B + 2.1, 7.52, C.gold, 8); } }
  m.box(17, B + 3, 3, 0, B / 2 - 1.5, 8.2, GD); S.col(0, 8.2, 8.5, 1.5, -3, B, 'stone'); stepsDown(S, 0, 9.7, 0, 15, B, C.step, 'stone', { run: 0.4 });
  wood(m, M => {
    const cy = B + 11.2, zf = 7.6, DK = 0x5a5244, arc = (r, a0, a1, n, x, y, z, t, c, t2) => { for (let i = 0; i < n; i++) { const p = lerp(a0, a1, i / n), q = lerp(a0, a1, (i + 1) / n); M.strut(x + Math.cos(p) * r, y + Math.sin(p) * r, z, x + Math.cos(q) * r, y + Math.sin(q) * r, z, t2 ?? t, c, t); } };
    const lowA = -Math.asin(2.6 / 5.2); // 楣の上から見える範囲だけ
    for (const q of [2.1, 3.6, 5.1]) arc(q, q > 3 ? -Math.asin(2.6 / q) : -Math.PI, q > 3 ? Math.PI + Math.asin(2.6 / q) : Math.PI, 40, 0, cy, zf, q > 5 ? 0.2 : 0.11, DK); // 丸窓の桟
    for (let i = 0; i <= 14; i++) { const a = lerp(lowA, Math.PI - lowA, i / 14); M.strut(Math.cos(a) * 2.1, cy + Math.sin(a) * 2.1, zf, Math.cos(a) * 5.1, cy + Math.sin(a) * 5.1, zf, 0.09, DK, 0.12); }
    for (const [n, q, w, c] of [[12, 1.35, 0.42, G], [8, 0.8, 0.34, shade(G, 1.08)]]) for (let i = 0; i < n; i++) { const a = i * TAU / n; M.strut(Math.cos(a) * q * 0.3, cy + Math.sin(a) * q * 0.3, zf + 0.06, Math.cos(a) * q * 1.35, cy + Math.sin(a) * q * 1.35, zf + 0.06, w * 0.8, c, 0.12); M.sphere(w * 0.42, Math.cos(a) * q * 1.35, cy + Math.sin(a) * q * 1.35, zf + 0.06, c, 10, 1, 1, 0.3); } M.sphere(0.42, 0, cy, zf + 0.12, C.gold, 14, 1, 1, 0.4); // 蓮の花
    for (let i = 0; i < 27; i++) { const a = lerp(-0.42, Math.PI + 0.42, i / 26), k = i % 2 ? 1 : 1.07; M.strut(Math.cos(a) * 5.3, cy + Math.sin(a) * 5.3, 7.48, Math.cos(a) * 6.55, cy + Math.sin(a) * 6.55, 7.48, 0.66, shade(G, k), 0.22); } arc(6.7, -0.42, Math.PI + 0.42, 40, 0, cy, 7.5, 0.22, G); arc(8.05, -0.1, Math.PI + 0.1, 48, 0, B + 11, 7.38, 0.3, shade(G, 1.05)); // 迫石と縁
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 4; i++) { const x = sx * (11.8 + i * 2.5), z = 5.16; for (const q of [-1, 1]) { M.box(0.22, 3.6, 0.22, x + q * 0.84, B + 4.2, z, shade(G, 1.05)); M.box(0.3, 0.2, 0.28, x + q * 0.84, B + 6, z, G); } M.box(2.1, 0.2, 0.36, x, B + 2.32, z, shade(G, 1.05)); M.box(1.8, 0.24, 0.18, x, B + 2.1, z, GD); arc(0.84, 0, Math.PI, 14, x, B + 6, z, 0.22, shade(G, 1.05)); for (const q of [-0.25, 0.25]) M.box(0.05, 4.2, 0.06, x + q, B + 4.5, z - 0.05, DK); for (const y of [3.2, 4.2, 5.2, 6]) M.box(1.5, 0.05, 0.06, x, B + y, z - 0.05, DK); }
      for (let i = 0; i < 28; i++) M.box(0.24, 0.26, 0.24, sx * (10.35 + i * 0.5), B + 7.66, 5.1, GD); M.box(13.6, 0.16, 0.2, sx * 17, B + 7.45, 5.06, G); M.box(13.8, 0.4, 0.24, sx * 17, B + 0.2, 5.08, GD);
      for (let i = 0; i < 12; i++) { const a = i * TAU / 12, X = sx * 23; for (let j = 0; j < 6; j++) { const p = j * 0.25, q = p + 0.25, f = (e) => [X + Math.sin(a) * Math.cos(e) * 2.21, B + 14.6 + Math.sin(e) * 2.43, 1 + Math.cos(a) * Math.cos(e) * 2.21], A = f(p), Z = f(q); M.strut(...A, ...Z, 0.1, GD, 0.1); } M.box(0.5, 1.1, 0.12, X + Math.sin(a) * 2.26, B + 13.3, 1 + Math.cos(a) * 2.26, 0x2c3238, a); M.box(0.14, 1.5, 0.2, X + Math.sin(a + 0.26) * 2.3, B + 13.3, 1 + Math.cos(a + 0.26) * 2.3, G, a + 0.26); } M.cyl(2.5, 2.5, 0.2, sx * 23, B + 14.2, 1, GD, 28); // 小塔の円蓋
      for (const q of [-1, 1]) M.box(0.5, 11.8, 0.2, sx * 23 + q * 2.4, B + 6, 3.76, shade(G, 1.05)); M.box(2.2, 4.6, 0.1, sx * 23, B + 7, 3.74, GD); arc(1.0, 0, Math.PI, 12, sx * 23, B + 9.3, 3.8, 0.2, G);
    }
    for (const x of [-6.3, -2.1, 2.1, 6.3]) { for (const [y, q, h, c] of [[0.12, 0.95, 0.24, GD], [0.32, 0.82, 0.16, G], [0.5, 0.74, 0.12, GD], [5.7, 0.68, 0.1, GD], [5.95, 0.72, 0.1, G]]) M.cyl(q, q, h, x, B + y, 8.2, c, 24); M.cyl(0.95, 0.64, 0.8, x, B + 6.55, 8.2, G, 24); for (let i = 0; i < 12; i++) { const a = i * TAU / 12; M.sphere(0.24, x + Math.sin(a) * 0.76, B + 6.5, 8.2 + Math.cos(a) * 0.76, shade(G, 1.07), 8, 0.8, 1.5, 0.5); } } // 蓮の柱頭と礎盤
    for (let i = 0; i < 40; i++) M.box(0.2, 0.22, 0.2, -7.8 + i * 0.4, B + 7.28, 9.76, GD); M.box(16.3, 0.2, 0.3, 0, B + 8.62, 9.7, shade(G, 1.05)); M.box(16.2, 0.12, 0.2, 0, B + 7.46, 9.74, GD);
    for (const x of [-4.2, 0, 4.2]) { for (const q of [-1, 1]) { M.box(0.26, 5.0, 0.26, x + q * 1.52, B + 2.5, 7.5, shade(G, 1.05)); for (const k of [-1, 1]) for (const y of [1.2, 3.4]) for (const e of [-1, 1]) { M.box(0.06, 1.7, 0.05, x + q * 0.65 + e * 0.46, B + y, 7.52, 0x3a2c1e); if (k > 0) M.box(0.95, 0.06, 0.05, x + q * 0.65, B + y + e * 0.84, 7.52, 0x3a2c1e); } } M.box(3.6, 0.32, 0.34, x, B + 5.1, 7.52, G); }
  });
  for (const sx of [-1, 1]) { const g = S.gl(sx * 6.4, 23.5); m.box(1.1, 0.5, 1.1, sx * 6.4, g + 0.1, 23.5, GD); m.box(0.84, 2.6, 0.84, sx * 6.4, g + 1.6, 23.5, G); m.box(1.06, 0.2, 1.06, sx * 6.4, g + 2.98, 23.5, GD); m.box(0.7, 0.16, 0.7, sx * 6.4, g + 3.16, 23.5, G); S.col(sx * 6.4, 23.5, 0.55, 0.55, g - 1, g + 3.2, 'stone'); } rite(S, 'gate', { w: 11.6, lz: 23.9, y: S.gl(0, 23.5) }); // 門柱
  altar(S, 7.1, B, 5, 9.7, 13, B * 2);
  S.sign('築地本願寺', 0, B + 8, 9.72, 6, 0.9, 0, { bg: '#c9c2b0', fg: '#2a2420', min: true });
  info(S, 'honganji', 10.5, 19, 0);
});
LMS.push(function akamon() {
  const l = LM.akamon, S = new Site(l.x + 2, l.z, face(270)), m = S.m, V = C.verm, NK = 0x34383c;
  gate2(S, { w: 8.4, d: 4, h1: 5.2, roofH: 3.2, bays: 3, open: 1, body: V, over: 2.0, top: 'kiri', doors: true, pr: 0.4 });
  for (const sx of [-1, 1]) {
    const B = S.at(sx * 8, 0.6); B.m.box(5, 3.4 + 2, 3.6, 0, 0.7, 0, V); B.m.box(5.1, 0.9, 3.7, 0, 0.45, 0, C.stone); roofC(B.m, 7, 5.6, 0, 3.4, 0, 2.0, C.kawara, { bw: 5, bd: 3.6, under: V, top: 'hip' }); roofC(B.m, 3, 3.4, 0, 3.0, 2.2, 1.0, C.kawara, { ry: Math.PI / 2, bw: 2, bd: 2.4, under: V, gcol: V }); for (let k = 0; k < 6; k++) B.m.box(0.08, 1.2, 0.08, -1 + k * 0.4, 1.9, 1.84, 0x3a2c22); B.col(0, 0, 2.5, 1.8, -1, 5.4, 'wood');
    wall(S, sx * 10.6, 0, sx * 24, 0, 2.7, NK, { base: 0.9, t: 0.7 }); for (let i = 0; i < 9; i++) for (const k of [-1, 1]) m.box(0.08, 1.9, 0.76, sx * (11.3 + i * 1.5), 1.8 + S.gl(sx * 17, 0), 0, C.plaster, 0, 0, k * 0.6);
  }
  S.sign('東京大学', -5.4, 2.2, 2.2, 0.5, 1.6, 0, { vertical: true, bg: '#5a4330', fg: '#f0ead8', min: true }); m.box(0.6, 1.8, 0.1, -5.4, 2.2, 2.13, C.woodD);
  drape(S, -2.4, -9, 2.4, 9, 0xbdb7aa, 4); tree(S, 9, -8, 11, 'broad', 2); tree(S, -11, -9, 12, 'broad', 3);
  info(S, 'akamon', 5.4, 5.4, 0);
});
LMS.push(function kabutocho() {
  const l = LM.kabutocho, [x, z] = spot(l.x, l.z, 24, [-0.4, 0.9]), rp = roadNear(x, z, {}), S = new Site(x, z, rp.o ? faceDir(rp.dz * rp.side, -rp.dx * rp.side) : 0), m = S.m, G = 0xcfc9bb, GD = 0xb4ae9f;
  m.box(30, 29, 22, 0, 11.5, -6, G); m.box(30.6, 0.8, 22.6, 0, 26.2, -6, GD); S.col(0, -6, 15, 11, -3, 26, 'stone');
  for (let f = 0; f < 5; f++) for (let i = 0; i < 9; i++) { m.box(1.6, 2.6, 0.12, -12.8 + i * 3.2, 4.6 + f * 4.4, 5.02, 0x2c3a46); }
  lathe(m, 0, 9, [[-3, 10.5], [20, 10.5]], 20, G, { cap: true, capCol: 0x9a958a }); lathe(m, 0, 9, [[20, 11], [21, 11], [21.2, 10]], 20, GD); lathe(m, 0, 9, [[4.4, 10.62], [16.5, 10.62]], 20, (j, i) => i % 2 ? 0x2c3a46 : G); S.colR(0, 9, 10.6, -3, 20, 'stone');
  for (let i = 0; i < 20; i++) { const t = i / 20 * TAU; if (Math.cos(t) > -0.3) m.cyl(0.5, 0.56, 13, Math.sin(t) * 11, 10.5, 9 + Math.cos(t) * 11, 0xdcd6c8, 8); }
  m.box(5, 4, 0.5, 0, 2, 19.4, 0x2a2e34); S.sign('東京証券取引所', 0, 5.2, 19.75, 7, 0.9, 0, { bg: '#cfc9bb', fg: '#2a2420', min: true });
  S.sign('日経平均 ▲ 株価 ▲ 円相場', 0, 18.2, 19.7, 11, 1.1, 0, { bg: '#101418', fg: '#ff9a2a', neon: true });
  stele(S, 14, 22, 0.8, 2.0, '銀行発祥の地', -0.4); info(S, 'kabutocho', -8, 23, 0);
});
LMS.push(function goldenGai() {
  const l = LM.shinjukugolden, r = roadPt('yasukuni', l.x, l.z), nx = -r.dz * r.side, nz = r.dx * r.side, [gx, gz] = slideFrom(r.x + nx * (r.cor + 11), r.z + nz * (r.cor + 11), r.dx, r.dz, 'meiji', 22), S = new Site(gx, gz, faceDir(-nx, -nz)), m = S.m, rr = rng(88); // 正面（+z）は靖国通り
  const NM = ['深夜食堂', 'しの', 'ナイト', 'ひしょう', 'クラクラ', 'こどじ', 'ばるぼら', '夜間飛行', '十月', 'シラムレン', '凪', '唯尼庵', 'スナック蘭', 'バー 月', '酒場 風', '花の木'], BG = ['#2a2420', '#b5392a', '#2a3a5a', '#f2c230', '#3f6a42', '#f2f0ea', '#6a3a8a'], FG = ['#f6e7b0', '#ffffff', '#ffffff', '#2a2420', '#ffffff', '#b5392a', '#ffffff'];
  const WC = [0x6a5a4a, 0x4a4238, 0x7a6a58, 0x3a3836, 0x8a7a6a, 0x5a4a3a, 0x6f6a62, 0x7a4a3a], AL = ['Ｇ１通り', 'Ｇ２通り', 'あかるい花園一番街', 'あかるい花園三番街', 'あかるい花園五番街', 'まねき通り'];
  drape(S, -21.5, -9.5, 21.5, 9.5, 0x55524e, 5.5);
  for (let row = 0; row < 7; row++) {
    const dbl = row > 0 && row < 6, dp = dbl ? 5.2 : 2.6, cx = -21 + (row === 0 ? 1.3 : 2.6 + 1.8 + (row - 1) * 7 + 2.6);
    S.col(cx, 0, dp / 2, 9, -1, 6, 'wood');
    for (let k = 0; k < 6; k++) {
      const z = -7.5 + k * 3, h = 5.2 + rr() * 1.4, c = WC[(rr() * 8) | 0]; m.box(dp, h + 1, 2.94, cx, h / 2 - 0.5, z, c); m.box(dp + 0.2, 0.12, 3.0, cx, h, z, shade(c, 0.7));
      for (const sd of dbl ? [-1, 1] : [row === 0 ? 1 : -1]) {
        const fx = cx + sd * dp / 2, i = (rr() * 16) | 0, j = (rr() * 7) | 0, ry = sd * Math.PI / 2;
        m.box(0.08, 1.9, 0.8, fx + sd * 0.02, 0.95, z - 0.7, [0x3a2c22, 0x5a2a22, 0x2a3a4a, 0x4a4a32][j % 4]); m.box(0.06, 0.9, 1.0, fx + sd * 0.02, 3.6, z + 0.2, 0x26323a); m.box(0.3, 0.3, 0.5, fx + sd * 0.16, 2.7, z + 1.0, 0xb9bcc0);
        S.sign(NM[i], fx + sd * 0.07, 2.35, z + 0.3, 1.3, 0.38, ry, { bg: BG[j], fg: FG[j], neon: true });
        if ((k + row) % 2) S.l.sphere(0.13, fx + sd * 0.28, 1.9, z - 1.25, [0xff5a3a, 0xffd27a, 0xff8a5a][j % 3], 5, 1, 1.5, 1); else S.l.box(0.1, 0.5, 0.28, fx + sd * 0.2, 1.5, z - 1.3, 0xfff0c8);
        if (rr() < 0.3) { m.cyl(0.16, 0.13, 0.3, fx + sd * 0.25, 0.15, z + 1.2, 0x8a5a3a, 6); m.blob(0.22, fx + sd * 0.25, 0.5, z + 1.2, C.leaf, 0); }
      }
    }
  }
  // 路地の入口の看板
  for (let a = 0; a < 6; a++) { const x = -21 + 2.6 + 0.9 + a * 7; for (const sz of [-1, 1]) { S.s.box(1.9, 0.08, 0.08, x, 2.75, sz * 9.3, 0x3a3836); S.sign(AL[a], x, 3.0, sz * 9.3, 1.7, 0.42, sz > 0 ? 0 : Math.PI, { bg: '#f2f0ea', fg: '#b5392a', neon: true }); } for (let k = 0; k < 4; k++) S.s.box(0.03, 0.03, 1.8, x - 0.6 + (k % 2) * 1.2, 4.4 + (k % 3) * 0.3, -6 + k * 4.2, 0x24211f, Math.PI / 2); }
  info(S, 'shinjukugolden', 22.6, 8.4, -Math.PI / 2);
});
LMS.push(function omoide() {
  const l = LM.omoide, rl = railNear(l.x, l.z, {}), S = new Site(l.x, l.z, faceDir(rl.dx, rl.dz)), m = S.m, rr = rng(42), N = 9, L = N * 3; // 線路ぞいの横丁
  const NM = ['やきとり', 'もつ焼', 'うなぎ', 'そば', 'ホルモン', 'おでん', '焼鳥 大衆酒場', 'ラーメン', '串焼'];
  drape(S, -3.6, -L / 2 - 2, 3.6, L / 2 + 2, 0x55524e, 4);
  for (const sx of [-1, 1]) {
    m.box(1.2, 5.6, L, sx * 2.9, 2.3, 0, 0x4a4238); m.box(2.8, 0.16, L, sx * 2.1, 3.4, 0, 0x3a3836); S.col(sx * 2.25, 0, 1.4, L / 2, -1, 5, 'wood');
    for (let i = 0; i < N; i++) {
      const z = -L / 2 + 1.5 + i * 3, c = [0x7a5a3a, 0x6a4a32, 0x8a6a45][i % 3];
      m.box(0.5, 1.0, 2.5, sx * 1.05, 0.5, z, c); m.box(0.7, 0.06, 2.6, sx * 1.02, 1.03, z, shade(c, 1.2)); m.box(0.1, 3.4, 0.12, sx * 0.85, 1.7, z + 1.5, 0x3a2c22);
      for (let k = 0; k < 4; k++) m.box(0.03, 0.55, 0.52, sx * 0.84, 2.55, z - 0.9 + k * 0.6, k % 2 ? 0x2a3a5a : 0xb5392a);
      chochin(S, sx * 0.78, 2.5, z + 1.15, 0.2, 0.5); S.sign(NM[(i + (sx > 0 ? 4 : 0)) % 9], sx * 0.82, 3.05, z, 2.0, 0.42, -sx * Math.PI / 2, { bg: i % 2 ? '#f2c230' : '#f2f0ea', fg: i % 2 ? '#2a2420' : '#b5392a', neon: true });
      S.s.box(0.4, 0.14, 0.9, sx * 1.75, 1.0, z, 0x2a2a2c); S.l.box(0.3, 0.03, 0.8, sx * 1.75, 1.08, z, 0xff5a2a); if (i % 2) m.blob(0.3, sx * 1.7, 1.9 + rr() * 0.4, z, 0xd9d6d0, 0);
      for (const k of [-0.6, 0.6]) m.cyl(0.14, 0.12, 0.5, sx * 0.62, 0.25, z + k, 0x8a2a22, 6);
    }
  }
  for (let i = 0; i <= N; i++) { const z = -L / 2 + i * 3; S.s.box(1.7, 0.08, 0.08, 0, 3.3, z, 0x3a3836); if (i < N) { m.quad2([-0.85, 3.34, z], [0.85, 3.34, z], [0.85, 3.5, z + 3], [-0.85, 3.5, z + 3], i % 2 ? 0x6a7a6a : 0x7a8a7a); S.s.box(0.02, 0.02, 3, 0, 3.0, z + 1.5, 0x24211f); for (let k = 0; k < 3; k++) S.l.sphere(0.08, 0, 2.95, z + 0.5 + k, 0xffd27a, 4); } }
  for (const sz of [-1, 1]) { const A = S.at(0, sz * (L / 2 + 0.4), sz > 0 ? 0 : Math.PI); A.s.box(5.6, 0.9, 0.12, 0, 3.9, 0, 0x3f6a42); A.sign('思い出横丁', 0, 3.9, 0.08, 5.2, 0.75, 0, { bg: '#3f6a42', fg: '#f2c230', neon: true }); for (const k of [-1, 1]) { A.s.box(0.12, 3.5, 0.12, k * 2.7, 1.75, 0, 0x3f6a42); A.colR(k * 2.7, 0, 0.12, 0, 3.5, 'metal'); } }
  info(S, 'omoide', 4.4, L / 2 + 1.2, 0);
});
// ───────── 15. 橋（飾りだけ。車道には当たり判定を置かない） ─────────
/** 橋の座標系: 局所 z が道の向き、原点は川の真ん中。dev(z) は道の曲がりによる横ずれ。 */
/** 橋の部材を路面の高低にそわせる。左右の歩道ぎわと中央を 2m おきに測っておき、間は直線でつなぐ */
function onDeck(S) {
  const m = new Map(), at = (e, k) => { const q = e + '_' + k; let h = m.get(q); if (h === undefined) { const z = Math.max(-S.Lr - 1, Math.min(S.Lr + 1, k * 2)), x = S.dev(z) + e * (S.cor - 0.8); m.set(q, h = groundY(S.wx(x, z), S.wz(x, z)) - S.y); } return h; };
  S.hz = (x, z) => { const u = (x - S.dev(z)) / S.cor, e = u > 0.5 ? 1 : u < -0.5 ? -1 : 0, k = Math.floor(z / 2), t = z / 2 - k; return at(e, k) * (1 - t) + at(e, k + 1) * t; }; return S;
}
function bridgeSite(roadId, riverId, lm) {
  const X = crossing(roadId, riverId, lm), S = new Site(X.x, X.z, faceDir(X.dx, X.dz)); S.cor = X.cor + 0.45; S.Lr = X.w / 2 / X.sin + 2.5;
  S.dev = z => { const q = roadPt(roadId, S.wx(0, z), S.wz(0, z)); return (q.x - S.wx(0, z)) * S.ca + (q.z - S.wz(0, z)) * S.sa; };
  S.X = (sx, z) => S.dev(z) + sx * S.cor;
  S.busy = (lx, lz, pad) => { const x = S.wx(lx, lz), z = S.wz(lx, lz), r = roadNear(x, z, _rn), q = railNear(x, z, _rl); return (r.o && r.d < r.o.half + pad) || (q.o && q.d < 7 + pad); };
  S.board = (id, e) => { const [bx, bz] = spot(S.wx(S.X(1, e * (S.Lr + 5)) + 2.4, e * (S.Lr + 5)), S.wz(S.X(1, e * (S.Lr + 5)) + 2.4, e * (S.Lr + 5)), 1.6), q = roadPt(roadId, bx, bz); info(new Site(bx, bz, faceDir(q.x - bx, q.z - bz)), id, 0, 0, 0); };
  return onDeck(S);
}
/** 欄干の近景: 地覆の石、たての格子、柱の座金と頭、丸い手すり */
function railFine(S, col, steel) {
  const N = Math.max(6, Math.round(S.Lr / 3)) * 2, n = Math.ceil(N / 5), st = 2 * S.Lr / N;
  for (const sx of [-1, 1]) for (let q = 0; q < n; q++) {
    const i0 = q * 5, i1 = Math.min(N, i0 + 5), zc = -S.Lr + (i0 + i1) / 2 * st, xc = S.X(sx, zc), T = S.at(xc, zc);
    wood(T.m, M => { for (let i = i0; i < i1; i++) { const a = -S.Lr + i * st, b = a + st, xa = S.X(sx, a) - xc, xb = S.X(sx, b) - xc, za = a - zc, L = b - a, X = u => xa + (xb - xa) * u;
      M.strut(xa, 0.07, za, xb, 0.07, za + L, 0.36, 0xb7b2a5, 0.16); if (steel) M.tube(xa, 1.19, za, xb, 1.19, za + L, 0.075, col, 8); else M.strut(xa, 1.2, za, xb, 1.2, za + L, 0.3, shade(col, 0.94), 0.08);
      const k = Math.round(L / (steel ? 0.15 : 0.3)); for (let j = 1; j < k; j++) { if (j * 2 === k) continue; M.box(steel ? 0.024 : 0.1, 0.92, steel ? 0.024 : 0.13, X(j / k), 0.6, za + L * j / k, col); }
      if (steel) M.strut(xa, 0.2, za, xb, 0.2, za + L, 0.05, col, 0.04);
      for (const u of [0, 0.5]) { const x = X(u), z = za + L * u, w = u ? 0.13 : 0.16; M.box(w + 0.1, 0.025, w + 0.1, x, 0.165, z, col); M.box(w + 0.03, 0.06, w + 0.03, x, 0.2, z, col); if (!u) { M.box(w + 0.04, 0.04, w + 0.04, x, 1.27, z, col); M.sphere(0.075, x, 1.33, z, col, 8, 1, 0.8, 1); } for (const e of [-1, 1]) for (const g of [-1, 1]) M.cyl(0.013, 0.013, 0.03, x + e * (w / 2 + 0.028), 0.19, z + g * (w / 2 + 0.028), 0x8a9096, 6); }
    } });
  }
}
/** 低い橋の両側: 欄干、外側の桁（アーチの飾り）、親柱。道に沿って曲げる。 */
function lowBridge(S, col, o = {}) {
  OWN.push({ x: S.x, z: S.z, r: S.Lr, edge: shade(col, 0.72) }); const steel = o.L !== 'm'; if (steel) girderFine(S, col, 0.35, -0.85, 0.15); railFine(S, col, steel);
  const Lr = S.Lr, n = o.arches ?? 3, L = S.lb(o.L || 's'), dk = shade(col, 0.72), sp = 2 * Lr / n, N = Math.max(6, Math.round(Lr / 3)) * 2;
  for (const sx of [-1, 1]) {
    let pz = -Lr, px = S.X(sx, pz);
    for (let i = 1; i <= N; i++) {
      const z = -Lr + i * 2 * Lr / N, x = S.X(sx, z);
      L.strut(px + sx * 0.1, -0.35, pz, x + sx * 0.1, -0.35, z, 0.5, col, 1.0); S.m.strut(px - sx * 0.5, -0.17, pz, x - sx * 0.5, -0.17, z, 0.8, 0xb7b2a5, 0.3); L.strut(px, 1.1, pz, x, 1.1, z, 0.2, col, 0.14); L.strut(px, 0.62, pz, x, 0.62, z, 0.16, col, 0.1); L.box(0.12, 1.0, 0.12, x, 0.6, z, col); L.box(0.1, 1.0, 0.1, (x + px) / 2, 0.6, (z + pz) / 2, col);
      { S.m.strut(px, 0.07, pz, x, 0.07, z, 0.33, 0xb7b2a5, 0.15); const k = Math.round((z - pz) / (steel ? 0.15 : 0.3)), e = steel ? 2 : 1, w = steel ? 0.021 : 0.09; for (let j = e; j < k; j += e) if (j * 2 !== k) S.m.box(w, 0.9, w, px + (x - px) * j / k, 0.6, pz + (z - pz) * j / k, col); } // 離れて見ても、足もとの石とたての格子がある
      if (!S.busy((px + x) / 2, (pz + z) / 2, 0.3)) S.col((px + x) / 2, (pz + z) / 2, 0.2, Math.hypot(x - px, z - pz) / 2, -3, 1.2, 'metal', Math.atan2(x - px, z - pz));
      px = x; pz = z;
    }
    for (let k = 0; k < n; k++) { const zc = -Lr + (k + 0.5) * sp, f = u => -2.9 + (o.rise ?? 1.9) * Math.sqrt(Math.max(0, 1 - u * u)); for (let i = 0; i < 16; i++) { const u0 = -Math.cos(i * Math.PI / 16), u1 = -Math.cos((i + 1) * Math.PI / 16), z0 = zc + u0 * sp * 0.47, z1 = zc + u1 * sp * 0.47; L.strut(S.X(sx, z0) + sx * 0.38, f(u0), z0, S.X(sx, z1) + sx * 0.38, f(u1), z1, 0.34, dk, 0.2); if (i) L.strut(S.X(sx, z0) + sx * 0.38, f(u0), z0, S.X(sx, z0) + sx * 0.3, -0.8, z0, 0.16, dk, 0.16); } if (steel) steelFine(S, Array.from({ length: 13 }, (_, i) => { const u = -Math.cos((i + 2) * Math.PI / 16), z = zc + u * sp * 0.47; return [S.X(sx, z) + sx * 0.38, f(u), z]; }), dk, 0.34, 0.2, { splice: false }); if (k) pierIn(S, S.X(sx, zc - sp / 2) + sx * 0.3, zc - sp / 2, sx, 1.4, 2.2, -0.86, o.pier ?? C.granite); }
    for (const sz of [-1, 1]) { const z = sz * (Lr + 0.9), x = S.X(sx, z) + sx * 0.25; if (S.busy(x, z, 0.9)) continue; const P = S.at(x, z); if (o.pillar) o.pillar(P, sx, sz); else { P.m.box(1.3, 2.4, 1.3, 0, 1.2, 0, o.pier ?? C.granite); P.m.box(1.5, 0.2, 1.5, 0, 2.5, 0, C.graniteD); lampPost(P, 0, 0, 2.6, dk, 2, 2.6); } P.col(0, 0, 0.7, 0.7, -1, 2.6, 'stone'); }
    if (o.lamps !== false) for (let i = 1; i < n; i++) lampPost(S, S.X(sx, -Lr + i * sp), -Lr + i * sp, 3.6, dk, 2, 1.1);
  }
}
LMS.push(function rainbow() {
  const R = ROADS.find(r => r.id === 'rainbow'), q = roadPt('rainbow', LM.rainbow.x, LM.rainbow.z), o = {}, W = 0xf2f2ee, off = R.half + R.walk + 2.4, HT = 75, SP = 112, AN = 232;
  const at = s => { pathAt(R.path, q.s + s, o); return { x: o.x, z: o.z, dx: o.dx, dz: o.dz }; }, y0 = groundY(q.x, q.z), S0 = new Site(q.x, q.z, 0, y0), s = S0.s;
  const cy = v => { const a = Math.abs(v); return a <= SP ? 8 + (HT - 12) * (a / SP) ** 2 : 1.6 + (HT - 5.6) * ((AN - a) / (AN - SP)) ** 1.5; }; // 主ケーブルの高さ
  for (const k of [-1, 1]) {
    let pv = null; for (let v = -AN; v <= AN + 0.1; v += 8) { const p = at(v), x = p.x - p.dz * k * off - q.x, z = p.z + p.dx * k * off - q.z, y = cy(v); if (pv) { s.strut(pv[0], pv[1], pv[2], x, y, z, 0.5, W, 0.5); s.strut(pv[0], 0.7, pv[2], x, 0.7, z, 0.5, 0xdfe2e0, 1.3); if (y > 3 && Math.abs(Math.abs(v) - SP) > 5) { s.strut(x, 1.3, z, x, y, z, 0.12, W, 0.12); if ((Math.round(v / 8) & 1) === 0) S0.l.sphere(0.3, x, y + 0.5, z, 0xfff4d8, 4); } } pv = [x, y, z]; }
    for (const e of [-1, 1]) { const p = at(e * AN), A = new Site(p.x - p.dz * k * off, p.z + p.dx * k * off, faceDir(p.dx, p.dz), y0); A.m.box(4, 7, 9, 0, 0.5, 0, 0xcfd2d0); A.col(0, 0, 2, 4.5, -3, 4, 'stone'); }
  }
  for (const e of [-1, 1]) {
    const p = at(e * SP), T = new Site(p.x, p.z, faceDir(p.dx, p.dz), y0), t = T.s;
    for (const k of [-1, 1]) { t.box(3.0, HT + 4, 3.8, k * off, HT / 2 - 2, 0, W); t.box(3.6, 1.2, 4.4, k * off, HT + 0.4, 0, 0xdfe2e0); T.col(k * off, 0, 1.5, 1.9, -4, HT, 'metal'); ST.beacons.push([T.wx(k * off, 0), y0 + HT + 1.6, T.wz(k * off, 0)]); }
    for (const y of [11, 40, HT - 3]) t.box(2 * off, 2.6, 3.0, 0, y, 0, W); t.strut(-off, 13, 0, off, 38, 0, 0.9, 0xdfe2e0, 0.9); t.strut(off, 13, 0, -off, 38, 0, 0.9, 0xdfe2e0, 0.9);
    for (const k of [-1, 1]) T.m.box(7, 6, 9, k * off, -1, 0, 0xb9bcba);
  }
  let v = -150; while (v > -520 && waterEdge(at(v).x, at(v).z) > -6) v -= 6; const p = at(v - 4), B = new Site(p.x - p.dz * (R.half + R.walk + 2), p.z + p.dx * (R.half + R.walk + 2), faceDir(-p.dz, p.dx) + Math.PI);
  info(B, 'rainbow', 0, 0, 0);
});
LMS.push(function kachidoki() {
  const S = bridgeSite('harumi', 'sumida', LM.kachidoki), s = S.s, c = 0xb4c0c4, Lr = S.Lr, a = Lr * 0.36;
  lowBridge(S, c, { arches: 3, lamps: false });
  for (const sx of [-1, 1]) {
    for (const zc of [-(Lr - a), Lr - a]) { let pv = null; for (let i = 0; i <= 10; i++) { const u = -1 + i / 5, z = zc + u * a, y = 1.2 + 8.6 * (1 - u * u), x = S.X(sx, z) + sx * 0.5; if (pv) { s.strut(pv[2], pv[1], pv[0], x, y, z, 0.7, c, 0.6); } if (i > 0 && i < 10) s.strut(x, 1.2, z, x, y, z, 0.16, c, 0.16); pv = [z, y, x]; } steelFine(S, Array.from({ length: 11 }, (_, i) => { const u = -1 + i / 5, z = zc + u * a; return [S.X(sx, z) + sx * 0.5, 1.2 + 8.6 * (1 - u * u), z]; }), c, 0.7, 0.6); }
    // 中央の跳ね橋の運転室
    for (const sz of [-1, 1]) { const T = S.at(S.X(sx, sz * (Lr - 2 * a - 0.5)) + sx * 2.2, sz * (Lr - 2 * a - 0.5)); T.m.box(3.4, 7, 3.4, 0, 0.5, 0, C.granite); T.m.box(3.0, 2.6, 3.0, 0, 5.3, 0, 0xd9d4c6); T.m.box(3.02, 1.0, 3.02, 0, 5.5, 0, 0x2c3a46); roofC(T.m, 4.4, 4.4, 0, 6.6, 0, 1.3, 0x587a6c, { bw: 3.2, bd: 3.2, top: 'pyr' }); T.col(0, 0, 1.7, 1.7, -3, 7.8, 'stone'); T.l.sphere(0.2, -sx * 1.8, 5.2, 0, 0xff5a3a, 5); }
  }
  S.board('kachidoki', 1);
});
LMS.push(function eitai() {
  const S = bridgeSite('eitai', 'sumida', LM.eitai), s = S.s, c = 0x3f6fae, Lr = S.Lr, a = Lr * 0.62;
  lowBridge(S, c, { arches: 3 });
  for (const sx of [-1, 1]) { let pv = null; for (let i = 0; i <= 16; i++) { const u = -1 + i / 8, z = u * a, y = 1.2 + 12.5 * (1 - u * u), x = S.X(sx, z) + sx * 0.5; if (pv) s.strut(pv[2], pv[1], pv[0], x, y, z, 1.1, c, 0.8); if (i > 0 && i < 16) s.strut(x, 1.2, z, x, y, z, 0.2, c, 0.2); pv = [z, y, x]; } steelFine(S, Array.from({ length: 17 }, (_, i) => { const u = -1 + i / 8, z = u * a; return [S.X(sx, z) + sx * 0.5, 1.2 + 12.5 * (1 - u * u), z]; }), c, 1.1, 0.8); }
  for (let i = 1; i < 8; i++) { const u = -1 + i / 4, y = 1.2 + 12.5 * (1 - u * u); if (y > 7.5) s.box(2 * S.cor + 1, 0.5, 0.5, S.dev(u * a), y, u * a, c); }
  S.board('eitai', 1);
});
LMS.push(function azumabashi() {
  const S = bridgeSite('asakusa', 'sumida', LM.azumabashi); lowBridge(S, 0xc8281e, { arches: 3, rise: 2.2 });
  S.board('azumabashi', 1);
});
LMS.push(function ryogokubashi() {
  const S = bridgeSite('yasukuni', 'sumida', LM.ryogokubashi);
  lowBridge(S, 0x7a9a8a, { arches: 3, rise: 1.2, pillar: (P) => { P.m.box(2.0, 1.8, 2.0, 0, 0.9, 0, C.granite); P.m.cyl(0.7, 0.9, 0.5, 0, 2.05, 0, C.graniteD, 8); P.m.sphere(1.05, 0, 3.2, 0, 0xcfcabc, 10); } });
  for (const sx of [-1, 1]) for (let i = -2; i <= 2; i++) S.sign('両国', S.X(sx, i * S.Lr / 3) - sx * 0.12, 0.62, i * S.Lr / 3, 0.7, 0.7, -sx * Math.PI / 2, { bg: '#7a9a8a', fg: '#f6e7b0', min: true });
  S.board('ryogokubashi', 1);
});
LMS.push(function hijiri() {
  const S = bridgeSite('hongo', 'kanda', LM.hijiri), c = 0xcfc9b8; S.Lr += 4;
  lowBridge(S, c, { arches: 1, rise: 2.3, L: 'm', pier: c, lamps: false, pillar: (P) => { P.m.box(1.5, 2.2, 1.5, 0, 1.1, 0, c); P.m.box(1.1, 0.5, 1.1, 0, 2.45, 0, 0xb9b3a2); P.l.box(0.6, 0.7, 0.6, 0, 3.05, 0, C.paper); P.m.box(0.8, 0.15, 0.8, 0, 3.47, 0, 0xb9b3a2); } });
  for (const sx of [-1, 1]) for (let i = -3; i <= 3; i++) S.m.box(0.52, 1.5, 0.5, S.X(sx, i * S.Lr / 4) + sx * 0.1, -1.3, i * S.Lr / 4, 0xb9b3a2);
  S.board('hijiri', -1);
});

// ───── 隅田川などの、形で見わけられる橋 ─────
/** 街路のデータから、橋の中心・向き・幅を読みとる。上りと下りが別の線なら、まとめて 1 本とみる */
function streetBridge(x, z, ang) {
  const dx = Math.sin(ang * D), dz = Math.cos(ang * D), L = [];
  const hit = (i, px, pz) => { const P = streets.pt; for (let q = streets.o[i]; q < streets.o[i + 1] - 1; q++) { const ax = P[q * 2], az = P[q * 2 + 1], vx = P[q * 2 + 2] - ax, vz = P[q * 2 + 3] - az, a = (ax - px) * dx + (az - pz) * dz, b = a + vx * dx + vz * dz; if (a * b > 0 || a === b) continue; const t = a / (a - b); return (ax + vx * t - px) * -dz + (az + vz * t - pz) * dx; } return null; };
  for (const i of linesIn(streetIdx, x - 20, z - 20, x + 20, z + 20)) { if (streets.k[i] > 2) continue; const u = hit(i, x, z); if (u !== null && Math.abs(u) < 14) L.push(i); }
  const mid = (px, pz) => { let lo = 1e9, hi = -1e9; for (const i of L) { const u = hit(i, px, pz); if (u === null || Math.abs(u) > 18) continue; lo = Math.min(lo, u - streets.w[i] / 2); hi = Math.max(hi, u + streets.w[i] / 2); } return hi < lo ? [0, 5] : [(lo + hi) / 2, (hi - lo) / 2]; };
  let a = 0, b = 0; while (a > -400 && waterEdge(x + dx * (a - 2), z + dz * (a - 2)) > 0) a -= 2; while (b < 400 && waterEdge(x + dx * (b + 2), z + dz * (b + 2)) > 0) b += 2;
  const c = (a + b) / 2, cx = x + dx * c, cz = z + dz * c, S = new Site(cx, cz, faceDir(dx, dz), baseHeight(cx, cz)); S.cor = mid(cx, cz)[1] + DECK + 0.35; S.Lr = (b - a) / 2 + 2; const m = new Map();
  S.dev = v => { const k = Math.round(v * 2); let d = m.get(k); if (d === undefined) { const q = mid(S.wx(0, v), S.wz(0, v))[0]; m.set(k, d = -q * Math.sign(-dz * S.ca + dx * S.sa) * -1); } return d; }; S.X = (sx, v) => S.dev(v) + sx * S.cor; return onDeck(S);
}
const roadBridge = (id, x, z) => bridgeSite(id, 'sumida', { x, z });
const paintOwn = (S, tone) => OWN.push({ x: S.x, z: S.z, r: S.Lr + 6, tone });
/** 路面の上に出るアーチ。両わきに 1 本ずつ、吊材と上の横つなぎつき。lean: 外への傾き */
function deckArch(S, zc, a, h, col, th, o = {}) {
  const s = S.s, n = o.n || 16, y0 = o.y0 ?? 0.3, lean = o.lean || 0, Y = u => y0 + h * (1 - u * u);
  for (const sx of [-1, 1]) { let pv = null; for (let i = 0; i <= n; i++) { const u = -1 + 2 * i / n, z = zc + u * a, y = Y(u), x = S.X(sx, z) + sx * (0.55 + lean * (y - y0)); if (pv) s.strut(pv[0], pv[1], pv[2], x, y, z, th, col, th * (o.deep || 1.2)); if (i > 0 && i < n && y > 1.6) s.strut(S.X(sx, z) + sx * 0.45, 0.4, z, x, y, z, o.hang || 0.18, col, o.hang || 0.18); pv = [x, y, z]; } steelFine(S, Array.from({ length: n + 1 }, (_, i) => { const u = -1 + 2 * i / n, z = zc + u * a, y = Y(u); return [S.X(sx, z) + sx * (0.55 + lean * (y - y0)), y, z]; }), col, th, th * (o.deep || 1.2)); }
  if (o.brace !== false) for (let i = 1; i < n; i++) { const u = -1 + 2 * i / n, z = zc + u * a, y = Y(u); if (y > 6.2) s.strut(S.X(-1, z) - 0.5, y, z, S.X(1, z) + 0.5, y, z, 0.4, col, 0.4); }
}
/** 橋脚（両わきの張り出し）と、主桁 */
function ribs(S, zs, col, girder = 1.1) { girderFine(S, col, 0.48, -0.35 - girder / 2, -0.35 + girder / 2); for (const z of zs) for (const sx of [-1, 1]) { pierIn(S, S.X(sx, z) + sx * 0.8, z, sx, 2.2, 3.0, 0.1); S.col(S.X(sx, z) + sx * 0.8, z, 1.1, 1.5, -6, 0, 'stone'); } const N = 24; for (const sx of [-1, 1]) for (let i = 0; i < N; i++) { const z0 = -S.Lr + i * 2 * S.Lr / N, z1 = z0 + 2 * S.Lr / N; S.s.strut(S.X(sx, z0) + sx * 0.28, -0.35, z0, S.X(sx, z1) + sx * 0.28, -0.35, z1, 0.4, col, girder); } }
LMS.push(function sumidaBridges() {
  { // 清洲橋: 青い吊り橋。鋼の板をつないだ主ケーブル
    const S = streetBridge(3529, 305, 57), c = 0x3a6fa8, H = 17, T = S.Lr * 0.5, s = S.s; paintOwn(S, c); ribs(S, [-T, T], c, 1.4);
    for (const e of [-1, 1]) { for (const sx of [-1, 1]) { const x = S.X(sx, e * T) + sx * 0.7; s.box(1.1, H + 1, 1.5, x, H / 2, e * T, c); s.box(1.5, 0.5, 1.9, x, H + 0.6, e * T, c); s.box(1.5, 1.4, 2.0, x, 0.5, e * T, c); } const xa = S.X(-1, e * T), xb = S.X(1, e * T); s.strut(xa, H - 1, e * T, xb, H - 1, e * T, 1.0, c, 1.5); s.strut(xa, H - 4.4, e * T, xb, H - 4.4, e * T, 0.6, c, 0.7); for (let i = 0; i < 5; i++) { const u = i / 5, v = (i + 1) / 5; s.strut(lerp(xa, xb, u), i % 2 ? H - 1.4 : H - 4.2, e * T, lerp(xa, xb, v), i % 2 ? H - 4.2 : H - 1.4, e * T, 0.3, c); } }
    const Y = z => Math.abs(z) <= T ? 2.2 + (H - 2.2) * (z / T) ** 2 : 0.9 + (H - 0.9) * Math.max(0, (S.Lr - Math.abs(z)) / (S.Lr - T)) ** 1.35; for (const sx of [-1, 1]) { let pv = null; for (let i = 0; i <= 44; i++) { const z = -S.Lr + i * S.Lr / 22, y = Y(z), x = S.X(sx, z) + sx * 0.7; if (pv) { s.strut(pv[0], pv[1], pv[2], x, y, z, 0.34, c, 0.62); } if (y > 1.5 && i % 1 === 0) s.strut(x, 0.2, z, x, y, z, 0.13, c, 0.13); pv = [x, y, z]; } }
  }
  { // 新大橋: 黄色い主塔の斜張橋
    const S = roadBridge('shinohashi', 3553, -253), c = 0xe0a030, w = 0xe8e4d8, H = 30, T = -S.Lr * 0.2, s = S.s; paintOwn(S, 0x8a8f94); ribs(S, [T], 0xd8d4c8);
    for (const sx of [-1, 1]) { const x = S.X(sx, T) + sx * 0.9; s.box(1.7, H + 2, 2.2, x, H / 2, T, c); for (let k = 0; k < 6; k++) for (const e of [-1, 1]) { const z = T + e * (10 + k * 9.5); if (Math.abs(z) > S.Lr) continue; s.strut(x, H - 1 - (5 - k) * 1.7, T, S.X(sx, z) + sx * 0.7, 0.4, z, 0.16, w, 0.16); } } s.strut(S.X(-1, T), H - 3, T, S.X(1, T), H - 3, T, 1.6, c, 1.8);
  }
  { // 蔵前橋: 稲穂の黄色。床の下に 3 連のアーチ
    const S = roadBridge('kuramae', 3678, -1746); lowBridge(S, 0xe2bd3a, { arches: 3, rise: 1.9, pillar: P => { P.m.box(1.5, 2.6, 1.5, 0, 1.3, 0, C.granite); P.m.box(1.8, 0.25, 1.8, 0, 2.7, 0, 0xcfcabc); P.s.box(0.16, 1.5, 0.16, 0, 3.5, 0, 0x4a4a44); P.l.box(0.5, 0.75, 0.5, 0, 4.5, 0, C.paper); P.s.cone(0.45, 0.35, 0, 5.05, 0, 0x4a4a44, 4); } });
  }
  { // 厩橋: 緑の 3 連アーチ
    const S = roadBridge('kasuga', 3828, -2131), c = 0x3f8a6c, a = S.Lr / 3; paintOwn(S, c); ribs(S, [-a, a], c, 1.3); for (const k of [-1, 0, 1]) deckArch(S, k * 2 * a, a * 0.97, k ? 6.6 : 8.2, c, 0.8, { n: 12, deep: 1.3 });
    for (const sx of [-1, 1]) for (const e of [-1, 1]) { const z = e * (S.Lr + 1), x = S.X(sx, z) + sx * 0.4; S.m.box(1.4, 3.0, 1.4, x, 1.5, z, C.granite); S.s.box(0.9, 1.2, 0.9, x, 3.6, z, c); S.l.box(0.6, 0.7, 0.92, x, 3.6, z, 0xf0c060); S.s.cone(0.8, 0.7, x, 4.5, z, c, 4); }
  }
  { // 駒形橋: 青い中央のアーチと、床下のアーチ
    const S = streetBridge(4034, -2558, 59), c = 0x3f7fb4, T = S.Lr * 0.5; paintOwn(S, c); ribs(S, [-T, T], c, 1.3); deckArch(S, 0, T * 0.98, 13, c, 1.0, { deep: 1.5, y0: -0.5 });
    for (const sx of [-1, 1]) for (const e of [-1, 1]) { let pv = null; for (let i = 0; i <= 8; i++) { const u = -1 + i / 4, z = e * (T + S.Lr) / 2 + u * (S.Lr - T) / 2 * 0.94, y = -2.7 + 2.0 * Math.sqrt(Math.max(0, 1 - u * u)), x = S.X(sx, z) + sx * 0.5; if (pv) S.s.strut(pv[0], pv[1], pv[2], x, y, z, 0.4, c, 0.4); pv = [x, y, z]; } const x = S.X(sx, e * T) + sx * 1.0; S.m.box(3.2, 1.2, 4.2, x + sx * 0.4, 0.4, e * T, C.granite); lampPost(S, x + sx * 0.6, e * T, 3.4, 0x3a4a52, 2, 1.0); }
  }
  { // 中央大橋: かぶとの形の主塔をもつ斜張橋
    const S = streetBridge(2858, 1492, 13), c = 0xdfe3e4, H = 34, s = S.s; paintOwn(S, 0xb8c0c4); ribs(S, [0], 0xcfd4d6);
    for (const sx of [-1, 1]) { const x = S.X(sx, 0) + sx * 0.9; let pv = [x + sx * 0.6, -2, 0]; for (const [q, y] of [[0.8, 8], [0.2, 16], [-2.2, 25], [-4.2, H]]) { const n = [x + sx * q, y, 0]; s.strut(pv[0], pv[1], pv[2], n[0], n[1], n[2], 1.5, c, 2.4); pv = n; } for (let k = 0; k < 8; k++) for (const e of [-1, 1]) { const z = e * (12 + k * (S.Lr - 14) / 8), y = 19 + k * 1.8; s.strut(x - sx * (0.6 + (y - 19) * 0.24), y, 0, S.X(sx, z) + sx * 0.5, 0.3, z, 0.13, 0xf0f0ec, 0.13); } } s.strut(S.X(-1, 0), 15, 0, S.X(1, 0), 15, 0, 1.6, c, 1.6);
  }
  { // 佃大橋: 平らな箱桁
    const S = streetBridge(2561, 1932, 42); paintOwn(S, 0x7fa0b0); ribs(S, [-S.Lr * 0.42, S.Lr * 0.42], 0xb8c4c8, 1.7);
  }
  { // 白鬚橋: 白いアーチ
    const S = streetBridge(5143, -4748, 81), c = 0xe6e8e4, T = S.Lr * 0.52; paintOwn(S, c); ribs(S, [-T, T], c, 1.4); deckArch(S, 0, T, 14, c, 0.9, { deep: 1.6, n: 18 });
    for (const sx of [-1, 1]) for (const e of [-1, 1]) { let pv = null; for (let i = 0; i <= 6; i++) { const u = i / 6, z = e * (T + u * (S.Lr - T)), y = 0.6 + 7 * (1 - u) ** 2 * (u ? 1 : 0.5), x = S.X(sx, z) + sx * 0.55; if (pv) S.s.strut(pv[0], pv[1], pv[2], x, y, z, 0.6, c, 0.7); pv = [x, y, z]; } }
  }
  { // 築地大橋: 外へひらく 2 本のアーチ
    const S = streetBridge(1650, 2902, 41), c = 0xd3e2dc; paintOwn(S, 0xb4c4c0); const T = S.Lr * 0.9; ribs(S, [-T, T], c, 1.6); deckArch(S, 0, T, 26, c, 1.5, { lean: 0.2, brace: false, n: 22, hang: 0.14, deep: 1.3 });
  }
  { // 江戸橋: 床下に 2 連の鋼のアーチ、石の親柱
    const S = roadBridge('showa', 2183, 99); lowBridge(S, 0x5f7f78, { arches: 2, rise: 1.9, pillar: P => { P.m.box(1.7, 2.8, 1.7, 0, 1.4, 0, C.granite); P.m.box(2.0, 0.25, 2.0, 0, 2.9, 0, 0xcfcabc); P.m.box(1.1, 0.7, 1.1, 0, 3.35, 0, C.granite); P.l.box(0.7, 0.9, 0.7, 0, 4.1, 0, C.paper); P.s.cone(0.6, 0.4, 0, 4.75, 0, C.bronze, 4); } });
  }
});

// ───────── 16. 湾岸 ─────────
LMS.push(function odaibaTV() {
  const l = LM.odaibatv, S = new Site(l.x, l.z, face(270)), m = S.m, s = S.s, AL = 0xb9c0c8, ST_ = 0xd0d5da; // 正面は西（海側）
  for (const sx of [-1, 1]) { gbox(S, 20, 77, 20, sx * 30, -3, 0, AL); S.col(sx * 30, 0, 10, 10, -3, 74, 'metal'); }
  for (const y of [18, 36, 54, 70]) { gbox(S, 40, 4.5, 9, 0, y, -3, 0xa9b2bc); for (const z of [-7.6, 1.6]) s.box(40, 0.6, 0.6, 0, y - 0.3, z, ST_); }
  for (const x of [-12, 0, 12]) for (const z of [-7.6, 1.6]) { s.box(1.0, 77, 1.0, x, 35.5, z, ST_); S.col(x, z, 0.5, 0.5, -3, 74, 'metal'); }
  for (let i = 0; i < 3; i++) for (const k of [-1, 1]) s.strut(k * 12, 22.5 + i * 18, 1.7, 0, 36 + i * 18 - (i === 2 ? 2 : 0), 1.7, 0.4, ST_, 0.4);
  s.sphere(9.6, 7, 52, 0, 0xd9dee2, 14); S.l.sphere(1.1, 7, 62.2, 0, 0xfff4d8, 6); ST.beacons.push([S.wx(-30, 0), S.y + 75, S.wz(-30, 0)], [S.wx(30, 0), S.y + 75, S.wz(30, 0)]);
  // 大階段
  for (let i = 0; i < 12; i++) { const top = 3.6 - i * 0.3, zc = 10.4 + (i + 0.5) * 0.5; m.box(26, top + 1, 0.5, 0, top / 2 - 0.5, zc, i % 2 ? 0xc6c8c6 : 0xb9bcba); S.col(0, zc, 13, 0.25, -1, top, 'stone'); }
  m.box(26, 4.6, 10.4, 0, 1.3, 5.2, 0xc6c8c6); S.col(0, 5.2, 13, 5.2, -1, 3.6, 'stone'); S.sign('球体展望室 はちたま', 0, 5.2, 10.3, 7, 0.9, 0, { bg: '#2a3a5a', fg: '#ffffff', neon: true }); m.box(7.4, 1.3, 0.3, 0, 5.2, 10.1, 0x2a3a5a); for (const k of [-1, 1]) m.box(0.3, 1.2, 0.3, k * 3.4, 4.2, 10.1, 0x8a9096);
  info(S, 'odaibatv', 15, 19, 0);
  // 海ぞいの遊歩道（西の岸）
  let d = 60; while (d < 220 && waterEdge(l.x - d, l.z) < -5) d += 3; const P = new Site(l.x - d + 2, l.z, face(270)), WD = 0x9a7a52;
  for (let i = -6; i < 6; i++) { const T = P.on(i * 6 + 3, 0); T.m.box(6.04, 0.5, 5, 0, -0.07, 0, i % 2 ? WD : 0x8f7048); for (let k = 0; k < 6; k++) T.m.box(0.04, 0.02, 5, -2.5 + k, 0.19, 0, 0x6f5438); T.col(0, 0, 3.02, 2.5, -0.4, 0.18, 'wood'); if (i % 3 === 0) { lampPost(T, 0, -2.2, 3.4, 0x55615a, 2, 0.18); bench(T, 2.5, -1.6, 0); } }
  fence(P, -36, 2.4, 36, 2.4, 1.1, 0xe9e7e0, { L: 's', step: 2, mat: 'metal' });
  stele(P, -30, -4, 0.8, 1.6, 'お台場海浜公園', Math.PI);
});
LMS.push(function daiba() {
  const l = LM.daiba, r = roadPt('rainbow', l.x, l.z), nx = (l.x - r.x) / r.d, nz = (l.z - r.z) / r.d, S = new Site(r.x + nx * (r.cor + 21), r.z + nz * (r.cor + 21), faceDir(-nx, -nz)), m = S.m, H = 4.2, W = 34, e = y => Math.pow(H - y, 1.2) * 0.28; // 正面は道の側
  ishigaki(m, W, W, 0, 0, -3, H, 0.14, 0, 0x8d897f, 0x6f8450);
  for (const [a, b] of [[-3, 1.4], [1.4, 2.8], [2.8, H]]) S.col(0, 0, W / 2 + e((a + b) / 2) / 2, W / 2 + e((a + b) / 2) / 2, a, b, 'stone');
  stepsDown(S, 0, W / 2, 0, 4, H, 0xa39e92, 'stone', { rise: 0.21, run: 0.36 });
  const T = flat(S, 0, 0, 0, H);
  // 土塁（海側の三方）と砲台
  for (const [x, z, w, d] of [[0, -14.5, 34, 5], [-14.5, 2, 5, 28], [14.5, 2, 5, 28]]) { frust(T.m, w, d, w - 2.4, d - 2.4, x, 0, 1.5, z, 0x6a7a4a); T.col(x, z, w / 2 - 0.4, d / 2 - 0.4, 0, 1.5, 'gravel'); }
  for (const x of [-6, 6]) { const Cn = flat(T, x, -9.5); Cn.m.box(3.2, 0.5, 4, 0, 0.25, 0, 0x9a968c); Cn.m.box(1.4, 0.7, 2.4, 0, 0.85, 0, 0x4a3a2c); Cn.s.cyl(0.26, 0.36, 3.4, 0, 1.6, -0.9, 0x24262a, 8, Math.PI / 2 - 0.16); Cn.s.cyl(0.4, 0.4, 0.3, 0, 1.36, 0.75, 0x24262a, 8, Math.PI / 2); for (const k of [-1, 1]) Cn.m.cyl(0.6, 0.6, 0.18, k * 0.85, 0.9, 0.2, 0x3a2c22, 10, 0, 0, Math.PI / 2); Cn.col(0, 0, 1.6, 2, 0, 1.6, 'metal'); }
  for (const [x, z] of [[-4, 5], [5, 3]]) { T.m.box(5, 0.5, 3.4, x, 0.25, z, 0x8d897f); T.m.box(4, 0.7, 0.5, x, 0.6, z - 1.3, 0x8d897f); T.col(x, z, 2.5, 1.7, 0, 0.5, 'stone'); }
  tree(T, -9, 8, 6, 'pine', 3); tree(T, 9.5, 9, 5.5, 'pine', 4); tree(T, 2, -3, 5, 'pine', 5); stele(T, 5, 12, 0.7, 1.6, '史蹟 品川台場', 0);
  info(S, 'daiba', 5, W / 2 + 6.5, 0);
});
LMS.push(function asahi() {
  const l = LM.asahi, [x, z] = spot(l.x, l.z, 24, [1, 0]), rp = roadNear(x, z, {}), S = new Site(x, z, rp.o ? faceDir(rp.dz * rp.side, -rp.dx * rp.side) : 0), m = S.m, BK = 0x1b1b1e, GO = 0xd9a520;
  // 黒い逆台形のホール
  const H = S.at(-10, 0); H.m.box(15, 5, 15, 0, 0.5, 0, 0x2c3238); frust(H.m, 17, 17, 22, 22, 0, 3, 19, 0, BK, 0, true, 0x2a2a2e); H.col(0, 0, 8.5, 8.5, -3, 19, 'stone'); H.col(0, 0, 11, 11, 4, 19, 'stone');
  for (let i = 0; i < 5; i++) H.m.box(1.4, 0.5, 0.2, -5 + i * 2.5, 12, 10.2 + 0.0, 0x3a3a40, 0, -0.16);
  const s = H.s; s.sphere(3.3, -4, 23.4, 0, GO, 12, 2.3, 1.0, 1.0); s.cone(2.9, 15, 5.6, 24.6, 0, GO, 12, 0, 0, -Math.PI / 2 + 0.17); s.cyl(1.1, 1.6, 1.6, -3, 19.7, 0, GO, 10); // 金色の炎
  H.sign('スーパードライホール', 0, 2.0, 7.56, 6, 0.8, 0, { bg: '#1b1b1e', fg: '#d9a520', neon: true });
  // ジョッキ形のビル（金のガラスと白い泡）
  gbox(S, 18, 60, 16, 13, -3, -2, 0xc9a13b, 0, { top: false }); m.box(19, 5, 17, 13, 59.5, -2, 0xf2f0ea); for (let i = 0; i < 5; i++) m.sphere(3.4, 6.5 + i * 3.4, 62, -2 + (i % 2 ? 3 : -3), 0xf2f0ea, 7, 1, 0.6, 1); S.col(13, -2, 9, 8, -3, 60, 'stone');
  info(S, 'asahi', 1.5, 12, 0);
});
LMS.push(function toyosuMarket() {
  const l = LM.toyosumarket, r = roadPt('toyosu', l.x, l.z), k = r.side || 1, nx = -r.dz * k, nz = r.dx * k, S = new Site(r.x + nx * (r.cor + 32), r.z + nz * (r.cor + 32), faceDir(-nx, -nz)), m = S.m, G = 0xdcdcd6, s = S.s;
  m.box(72, 17, 38, 0, 5.5, -1, G); m.box(72.4, 2.2, 38.4, 0, 9.2, -1, 0x2c3a46); m.box(73, 0.6, 39, 0, 14.2, -1, 0xb9bcb6); m.quad([-35, 14.55, 17], [35, 14.55, 17], [35, 14.55, -19], [-35, 14.55, -19], 0x6f8a52); S.col(0, -1, 36, 19, -3, 14.5, 'stone');
  for (let i = 0; i < 9; i++) { m.box(5.2, 4.2, 0.2, -32 + i * 8, 2.1, 18.06, i % 3 === 1 ? 0x1d2a33 : 0x8a9096); m.box(0.5, 14, 0.5, -36 + i * 9, 7, 18.1, 0xb9bcb6); }
  S.sign('豊洲市場 水産卸売場棟', 0, 12.2, 18.06, 16, 1.5, 0, { bg: '#dcdcd6', fg: '#2a3a5a' }); S.sign('マグロのせり 見学者通路', -22, 5.4, 18.2, 6, 0.8, 0, { bg: '#2a3a5a', fg: '#ffffff' });
  // 大きなマグロの模型
  const F = S.on(12, 22.5); F.m.box(3.6, 0.5, 1.4, 0, 0.25, 0, C.granite); F.col(0, 0, 1.8, 0.7, 0, 2.6, 'stone'); F.s.sphere(0.7, 0, 1.7, 0, 0x2a3a52, 10, 2.3, 1, 0.8); F.s.sphere(0.6, 0.1, 1.5, 0, 0xc6ccd2, 8, 2.2, 0.8, 0.82); F.s.cone(0.5, 0.9, -2.0, 1.7, 0, 0x2a3a52, 4, 0, 0, Math.PI / 2); F.s.cone(0.22, 0.7, 0.1, 2.5, 0, 0x2a3a52, 4); for (const kk of [-1, 1]) F.m.box(0.12, 1.0, 0.12, kk * 1, 0.9, 0, 0x8a9096);
  // ターレ（運搬車）
  for (const [tx, tz, c] of [[-8, 22, 0xe9c82a], [-3, 24, 0x3a8ad9], [24, 21.5, 0xe9c82a]]) { const T = S.on(tx, tz, tx * 0.2); T.s.cyl(0.42, 0.42, 0.9, 0, 0.75, 0.9, c, 10); T.s.box(1.2, 0.16, 2.2, 0, 0.42, -0.5, 0x8a9096); T.s.cyl(0.3, 0.3, 0.05, 0, 1.25, 0.9, 0x24262a, 10); for (const [wx, wz] of [[0, 0.9], [-0.55, -1.3], [0.55, -1.3]]) T.m.cyl(0.22, 0.22, 0.18, wx, 0.22, wz, 0x24262a, 8, 0, 0, Math.PI / 2); T.m.box(0.9, 0.5, 0.9, 0, 0.75, -0.9, 0xf2f0ea); T.col(0, -0.2, 0.6, 1.4, 0, 1.2, 'metal'); }
  info(S, 'toyosumarket', 3, 22, 0);
});
LMS.push(function ebisu() {
  const l = LM.ebisu, S = new Site(l.x, l.z, 0), m = S.m, s = S.s, BR = C.brick, T = 0xb9a58a;
  drape(S, -15, -6, 15, 22, (i, j) => (i + j) % 2 ? 0xc4b8a4 : 0xb9ad98, 4);
  gbox(S, 24, 103, 20, -22, -3, -22, T); gbox(S, 16, 6, 12, -22, 100, -22, 0x8f8272, 0, { solid: true }); S.col(-22, -22, 12, 10, -3, 100, 'stone'); ST.beacons.push([S.x - 22, S.y + 107, S.z - 22]);
  // 城のようなレストラン
  const Ch = S.on(0, -15); Ch.m.box(18, 9 + 2, 10, 0, 3.5, 0, 0xe6dcc0); frust(Ch.m, 18.6, 10.6, 13, 5, 0, 9, 13.5, 0, 0x4a5058); for (const k of [-1, 1]) { Ch.m.box(5, 12, 11, k * 8, 4.5, 0, 0xe6dcc0); frust(Ch.m, 5.6, 11.6, 2, 6, k * 8, 10.5, 15.5, 0, 0x4a5058); }
  for (let f = 0; f < 2; f++) for (let i = 0; i < 7; i++) { Ch.m.box(1.1, 2.4, 0.12, -9 + i * 3, 2 + f * 3.8, 5.52 + (Math.abs(i - 3) === 3 ? 0 : -0.5 + 0.02), 0x2c3a46); } Ch.m.box(2.4, 3.4, 0.2, 0, 1.7, 5.06, 0x4a3a28); Ch.col(0, 0, 10.5, 5.5, -2, 13, 'stone');
  // ビール工場のころの煉瓦の建物
  const Bk = S.on(22, 4, -Math.PI / 2); Bk.m.box(26, 9 + 2, 10, 0, 3.5, 0, BR); roofK(Bk.m, 27, 11.4, 0, 9, 0, 2.6, 0x4a5058, { bw: 26, gcol: BR, lift: 0 }); for (let i = 0; i < 8; i++) { Bk.m.box(1.4, 3.2, 0.12, -10.5 + i * 3, 3.2, 5.02, 0x2c3a46); Bk.m.cyl(0.7, 0.7, 0.12, -10.5 + i * 3, 4.8, 5.02, 0x2c3a46, 8, Math.PI / 2); Bk.m.box(1.8, 0.3, 0.2, -10.5 + i * 3, 1.5, 5.04, C.granite); } Bk.col(0, 0, 13, 5, -2, 11, 'stone');
  Bk.sign('ヱビスビール記念館', 0, 7.2, 5.06, 8, 0.9, 0, { bg: '#8f4a36', fg: '#f6e7b0', min: true }); Bk.m.cyl(1.3, 1.6, 14, -9, 7, -8, BR, 10); Bk.m.cyl(1.5, 1.5, 0.6, -9, 14.2, -8, 0x6f3a2a, 10); Bk.colR(-9, -8, 1.6, 0, 14, 'stone');
  // 広場の大屋根と銅の仕込み釜
  for (let i = 0; i < 5; i++) { const z = 0 + i * 4.4; let pv = null; for (let k = 0; k <= 8; k++) { const u = -1 + k / 4, x = u * 12, y = 2 + 7.5 * Math.sqrt(Math.max(0, 1 - u * u)); if (pv) s.strut(pv[0], pv[1], z, x, y, z, 0.3, 0xe9e7e0, 0.3); pv = [x, y]; } for (const k of [-1, 1]) { s.box(0.4, 2.2, 0.4, k * 12, 1.1, z, 0xe9e7e0); S.colR(k * 12, z, 0.3, 0, 2.4, 'metal'); } }
  for (const u of [-0.7, 0, 0.7]) s.box(0.2, 0.2, 17.6, u * 12, 2 + 7.5 * Math.sqrt(1 - u * u), 8.8, 0xe9e7e0);
  const Kt = S.on(-7, 9); lathe(Kt.s, 0, 0, [[0, 1.6], [1.4, 1.7], [2.2, 1.3], [2.8, 0.5], [4.2, 0.3]], 12, 0xb87a4a, { cap: true }); Kt.m.cyl(1.9, 2.0, 0.3, 0, 0.15, 0, C.granite, 12); Kt.colR(0, 0, 1.8, 0, 2.8, 'metal');
  info(S, 'ebisu', 5, 20, 0);
});

// ───────── 17. 小さな史跡 ─────────
LMS.push(function markers() {
  { // 品川宿: 街道ぞいの町家
    const l = LM.shinagawashuku, r = roadPt('tokaido', l.x, l.z), nx = (l.x - r.x) / r.d, nz = (l.z - r.z) / r.d, S = new Site(r.x + nx * (r.cor + 5), r.z + nz * (r.cor + 5), faceDir(-nx, -nz)), m = S.m;
    [['旅籠 相模屋', 0x5a4330, '#2a3a5a'], ['御休処 茶屋', 0x6a5642, '#b5392a'], ['問屋場', 0x4a3a2c, '#3f6a42'], ['畳 たたみ', 0x5f4a36, '#6a3a8a']].forEach(([nm, c, nc], i) => {
      const x = -8.4 + i * 5.6; m.box(5.4, 5.4 + 1, 7.6, x, 2.2, 0, c); m.box(5.44, 2.3, 0.1, x, 4.1, 3.82, C.plaster); for (let k = 0; k < 11; k++) m.box(0.08, 2.0, 0.08, x - 2.2 + k * 0.3, 1.3, 3.86, 0x2a2420); m.box(1.5, 2.1, 0.1, x + 1.7, 1.05, 3.83, 0x1d1814);
      for (let k = 0; k < 4; k++) m.box(0.34, 0.7, 0.03, x + 1.15 + k * 0.37, 1.85, 3.92, parseInt(nc.slice(1), 16)); m.box(5.6, 0.12, 1.3, x, 2.75, 4.3, C.kawara, 0, 0.22); roofK(m, 5.6, 9.4, x, 5.4, 0, 1.9, C.kawara, { bw: 5.4, gcol: c, lift: 0.15 });
      S.sign(nm, x - 0.9, 3.5, 3.9, 2.6, 0.6, 0, { bg: '#e8dcc0', fg: '#2a2420', min: true }); if (i % 2 === 0) chochin(S, x + 0.9, 2.2, 4.2, 0.2, 0.5, 0xf2e6c8);
    });
    S.col(0, 0, 11.2, 3.8, -1, 7, 'wood'); stele(S, -13, 3, 0.5, 1.6, '東海道 品川宿', 0.3); info(S, 'shinagawashuku', 13, 3.4, -0.3);
  }
  { // 四谷大木戸跡
    const l = LM.okido, [x, z] = spot(l.x, l.z, 7), rp = roadNear(x, z, {}), S = new Site(x, z, faceDir(-rp.dz * rp.side * -1, rp.dx * rp.side * -1));
    for (const sx of [-1, 1]) { ishigaki(S.m, 3.2, 2.4, sx * 3.4, 0, -1, 2.6, 0.12); S.col(sx * 3.4, 0, 1.8, 1.4, -1, 2.6, 'stone'); }
    stele(S, 0, -1.2, 1.3, 4.2, '水道碑記', 0, 0x6f6b62); stele(S, 5.6, 1.6, 0.5, 1.5, '四谷大木戸跡', -0.3); info(S, 'okido', -5.4, 2.2, 0.3);
  }
  { // 新橋 SL 広場
    const l = LM.shimbashisl, S = new Site(l.x, l.z, 0.5), m = S.m, s = S.s, BK = 0x1c1c1e;
    m.box(13, 0.5, 4, 0, 0.25, 0, C.granite); S.col(0, 0, 6.5, 2, -0.5, 0.5, 'stone'); for (const k of [-1, 1]) s.box(12.4, 0.12, 0.08, 0, 0.56, k * 0.55, C.steel); for (let i = 0; i < 16; i++) m.box(0.2, 0.1, 1.6, -5.8 + i * 0.78, 0.53, 0, C.woodD);
    s.cyl(0.85, 0.85, 5.6, 1.2, 2.25, 0, BK, 12, 0, 0, Math.PI / 2); s.cyl(0.9, 0.9, 0.2, 4.0, 2.25, 0, 0x2c2c30, 12, 0, 0, Math.PI / 2); s.box(2.4, 2.4, 2.3, -2.8, 2.5, 0, BK); s.box(2.8, 0.14, 2.6, -2.8, 3.75, 0, BK); s.box(2.6, 1.5, 2.2, -5.0, 2.0, 0, BK);
    s.cyl(0.22, 0.3, 0.9, 3.1, 3.5, 0, BK, 8); s.sphere(0.4, 1.4, 3.15, 0, BK, 8); s.sphere(0.3, 0.2, 3.1, 0, 0xb89a3a, 6); s.box(8.6, 0.5, 2.0, 0.2, 1.3, 0, BK); S.l.sphere(0.2, 4.15, 2.9, 0, C.paper, 6);
    for (const k of [-1, 1]) { for (const wx of [-0.6, 1.0, 2.6]) { s.cyl(0.62, 0.62, 0.14, wx, 1.2, k * 0.72, 0x2a2a2c, 12, Math.PI / 2); s.cyl(0.18, 0.18, 0.2, wx, 1.2, k * 0.76, 0xb5392a, 6, Math.PI / 2); } for (const wx of [3.8, -2.6, -4.6]) s.cyl(0.36, 0.36, 0.14, wx, 0.94, k * 0.72, 0x2a2a2c, 10, Math.PI / 2); s.box(3.6, 0.1, 0.06, 1.0, 1.2, k * 0.84, 0x8a9096); }
    S.col(-0.4, 0, 5.2, 1.3, 0.5, 4, 'metal'); S.sign('Ｃ１１ ２９２', -2.8, 2.2, 1.17, 1.4, 0.36, 0, { bg: '#1c1c1e', fg: '#d9a520', double: true, gap: 2.34 }); stele(S, 7.6, 2.6, 0.5, 1.5, '鉄道発祥の地', -0.4);
    info(S, 'shimbashisl', -3, 3.4, 0);
  }
  { // 高輪築堤: 海の上の線路の石垣
    const l = LM.takanawa, [x, z] = spot(l.x, l.z, 9), rl = railNear(x, z, {}), S = new Site(x, z, faceDir(-rl.dz, rl.dx)), m = S.m;
    ishigaki(m, 16, 3.4, 0, 0, -1, 1.8, 0.5, 0, 0x8a867a, C.gravel); S.col(0, 0, 8.6, 2.3, -1, 1.2, 'stone'); S.col(0, 0, 8, 1.7, 1.2, 1.8, 'stone');
    for (const k of [-1, 1]) S.s.box(15.6, 0.12, 0.08, 0, 1.9, k * 0.55, 0x6a4a3a); for (let i = 0; i < 18; i++) m.box(0.22, 0.1, 1.7, -7.4 + i * 0.87, 1.85, 0, C.woodD); for (let i = 0; i < 9; i++) m.cyl(0.14, 0.16, 2.2, -8 + i * 2, 0.3, 3.3, 0x4a3a2c, 5);
    m.box(2.6, 1.3, 0.2, 2, 0.6, 2.6, 0x1d1814); stele(S, -6, 5, 0.5, 1.4, '高輪築堤跡', 0.2); info(S, 'takanawa', 3, 5.4, 0);
  }
  { // 吉原大門と見返り柳
    const l = LM.yoshiwara, S = new Site(l.x, l.z, 0), s = S.s, BK = 0x24262a;
    for (const sx of [-1, 1]) { s.cyl(0.22, 0.3, 5.4, sx * 3, 2.7, 0, BK, 8); s.cyl(0.4, 0.46, 0.6, sx * 3, 0.3, 0, BK, 8); S.l.sphere(0.34, sx * 3, 5.8, 0, 0xfff0c8, 8); S.colR(sx * 3, 0, 0.36, 0, 5.4, 'metal'); }
    let pv = null; for (let i = 0; i <= 8; i++) { const u = -1 + i / 4, p = [u * 3, 4.6 + 1.1 * (1 - u * u)]; if (pv) s.strut(pv[0], pv[1], 0, p[0], p[1], 0, 0.16, BK, 0.16); pv = p; } S.sign('よし原大門', 0, 4.9, 0, 3.0, 0.6, 0, { bg: '#24262a', fg: '#f6e7b0', min: true, double: true, gap: 0.04 });
    tree(S, 6.4, 2.5, 8, 'willow', 4); stele(S, 5.2, 4.2, 0.5, 1.3, '見返り柳', -0.4); info(S, 'yoshiwara', -5, 3, 0.2);
  }
  { // 蔵前: 御米蔵
    const l = LM.kuramae, S = new Site(l.x, l.z, 0), m = S.m;
    m.box(7, 4.6 + 1, 5, 0, 1.8, -2, C.plaster); m.box(7.06, 1.5, 5.06, 0, 0.75, -2, 0x34383c); for (let i = 0; i < 8; i++) for (const k of [-1, 1]) m.box(0.07, 1.6, 0.03, -3.1 + i * 0.9, 0.75, 0.56, 0xe8e4da, 0, 0, k * 0.78); roofK(m, 8, 6.6, 0, 4.6, -2, 1.8, C.kawara, { bw: 7, gcol: C.plaster, lift: 0.2 }); m.box(1.5, 2.3, 0.2, 0, 1.15, 0.5, 0x2a2420); m.box(0.9, 0.9, 0.12, 0, 3.6, 0.52, 0x2a2420); S.col(0, -2, 3.5, 2.5, -1, 6, 'stone');
    for (let j = 0; j < 3; j++) for (let i = 0; i < 4 - j; i++) m.cyl(0.36, 0.36, 0.9, 4.6 + j * 0.37 + i * 0.74, 0.36 + j * 0.64, 1.4, C.straw, 8, Math.PI / 2); S.col(5.7, 1.4, 1.5, 0.5, 0, 1.4, 'wood');
    tree(S, -6, 1, 7, 'pine', 2); stele(S, -4.6, 3.6, 0.5, 1.5, '浅草御蔵跡', 0.3); info(S, 'kuramae', 2.6, 4.6, 0);
  }
  { // 旧新橋停車場
    const l = LM.shiodome, [x, z] = spot(l.x, l.z, 14), S = new Site(x, z, 0), m = S.m, G = 0xd9d4c6;
    for (const sx of [-1, 1]) { m.box(7, 8 + 1, 9, sx * 7.5, 3.5, 0, G); m.box(7.4, 0.5, 9.4, sx * 7.5, 8.2, 0, 0xb9b4a8); frust(m, 7.2, 9.2, 4, 6, sx * 7.5, 8.4, 9.8, 0, 0x55615a); for (let f = 0; f < 2; f++) for (const k of [-1, 1]) { m.box(1.1, 2.2, 0.12, sx * 7.5 + k * 1.6, 2 + f * 3.6, 4.52, 0x2c3a46); m.cyl(0.55, 0.55, 0.12, sx * 7.5 + k * 1.6, 3.1 + f * 3.6, 4.52, 0x2c3a46, 8, Math.PI / 2); } for (const k of [-1, 1]) m.box(0.5, 8, 0.5, sx * 7.5 + k * 3.3, 4, 4.4, 0xc6c1b4); S.col(sx * 7.5, 0, 3.5, 4.5, -1, 8.4, 'stone'); }
    m.box(8, 4.6 + 1, 6, 0, 1.8, -0.5, 0xcfc9bb); roofK(m, 8.6, 7.6, 0, 4.6, -0.5, 1.4, 0x55615a, { bw: 8 }); for (const k of [-1, 0, 1]) m.box(1.6, 2.8, 0.14, k * 2.4, 1.4, 2.52, 0x4a3a28); S.col(0, -0.5, 4, 3, -1, 4.6, 'stone');
    m.box(22, 0.7, 4, 0, 0.35, -7.5, C.granite); S.col(0, -7.5, 11, 2, -0.5, 0.7, 'stone'); for (const k of [-1, 1]) S.s.box(22, 0.12, 0.08, 0, 0.1, -10.4 + k * 0.55, 0x6a4a3a); m.box(0.3, 1.2, 0.3, 9, 1.3, -7.5, C.white); S.sign('０哩', 9, 1.4, -7.34, 0.26, 0.6, 0, { vertical: true, bg: '#f2f0ea', fg: '#2a2420', min: true });
    S.sign('旧新橋停車場', 0, 5.3, 2.56, 4.4, 0.7, 0, { bg: '#cfc9bb', fg: '#2a2420', min: true }); info(S, 'shiodome', 3.6, 7, 0);
  }
  { // 高田馬場跡
    const l = LM.takadanobaba, S = new Site(l.x, l.z, 0), m = S.m, WD = C.wood;
    fence(S, -9, -2.4, 9, -2.4, 1.1, WD, { step: 2.25, rails: [0.9, 0.5], t: 0.12, mat: 'wood' }); const T = S.on(6, -5); T.m.box(0.12, 2.2, 0.12, 0, 1.1, 0, WD); T.m.box(0.9, 0.9, 0.06, 0, 2.0, 0.05, 0xe8dcc0); T.m.cyl(0.3, 0.3, 0.02, 0, 2.0, 0.09, 0x2a2420, 10, Math.PI / 2); T.m.cyl(0.12, 0.12, 0.03, 0, 2.0, 0.1, 0xb5392a, 8, Math.PI / 2); T.colR(0, 0, 0.12, 0, 2.2, 'wood');
    const Hs = S.on(-3.5, -5.2, 1.3), h = Hs.s, B = C.bronze; Hs.m.box(3, 0.5, 1.3, 0, 0.25, 0, C.granite); if (!statue(Hs, 'kiba', -0.1, 0.5, 0, -Math.PI / 2, 1.15)) { h.sphere(0.5, 0, 1.75, 0, B, 8, 1.9, 1, 0.9); h.tube(0.75, 1.9, 0, 1.3, 2.55, 0, 0.24, B, 6, 0.18); h.sphere(0.22, 1.5, 2.65, 0, B, 6, 1.6, 0.9, 0.8); for (const [lx, lz] of [[0.7, 0.25], [0.7, -0.25], [-0.7, 0.25], [-0.7, -0.25]]) h.cyl(0.07, 0.09, 1.3, lx, 1.1, lz, B, 5); h.tube(-0.9, 1.8, 0, -1.3, 1.2, 0, 0.06, B, 4); figure(h, 0, 1.75, 0, 1.5, B, { armFwd: 0.3 }); } Hs.col(0, 0, 1.5, 0.65, 0, 3.4, 'stone');
    tree(S, 9, 2, 7, 'pine', 6); stele(S, 2, -5.5, 0.5, 1.6, '高田馬場跡', 0); info(S, 'takadanobaba', -1.5, 2.6, 0);
  }
  { // 日比谷公園: 大噴水と石垣
    const l = LM.hibiya, S = new Site(l.x, l.z, 0), m = S.m;
    lathe(m, 0, 0, [[-0.5, 6.4], [0.5, 6.2], [0.55, 5.6]], 20, C.granite); lathe(m, 0, 0, [[0.2, 5.6], [0.34, 5.6]], 20, C.water, { cap: true }); lathe(m, 0, 0, [[0.3, 2.6], [1.1, 2.4], [1.2, 2.2]], 14, C.granite, { cap: true, capCol: C.water }); lathe(m, 0, 0, [[1.2, 0.5], [2.3, 0.4], [2.5, 1.5], [2.6, 0.2]], 10, C.granite, { cap: true });
    for (let i = 0; i < 8; i++) { const t = i * TAU / 8; m.tube(Math.sin(t) * 1.4, 2.5, Math.cos(t) * 1.4, Math.sin(t) * 3.6, 0.5, Math.cos(t) * 3.6, 0.06, 0xdfeef2, 4); } m.cone(0.3, 1.8, 0, 3.5, 0, 0xdfeef2, 6);
    S.colR(0, 0, 6.3, -0.5, 0.56, 'stone'); S.colR(0, 0, 2.5, 0.5, 2.6, 'stone');
    const W = S.on(11, -5, -0.5); ishigaki(W.m, 9, 2.4, 0, 0, -1, 2.4, 0.12); W.col(0, 0, 4.9, 1.5, -1, 2.4, 'stone'); tree(W, 0, 0, 5, 'pine', 3, 2.4); stele(S, 8.6, -0.6, 0.5, 1.4, '日比谷見附跡', -0.5);
    for (const k of [-1, 1]) bench(S, k * 8.4, 5, k * -0.9); lampPost(S, -7.4, -6, 4.2, 0x3f4a40, 2); S.colR(-7.4, -6, 0.2, 0, 4, 'metal'); info(S, 'hibiya', 0, 8.6, 0);
  }
  { // 九段坂の常燈明台
    const l = LM.kudan, r = roadPt('yasukuni', l.x, l.z), nx = (l.x - r.x) / r.d, nz = (l.z - r.z) / r.d, S = new Site(r.x + nx * (r.cor + 4.2), r.z + nz * (r.cor + 4.2), faceDir(-nx, -nz)), m = S.m, ph = { phase: TAU / 12 };
    ishigaki(m, 4.2, 4.2, 0, 0, -1, 4.6, 0.16); S.col(0, 0, 2.7, 2.7, -1, 4.6, 'stone'); lathe(m, 0, 0, [[4.6, 1.9], [5.0, 1.8], [9.6, 1.25]], 6, 0xe9e6dc, ph); lathe(m, 0, 0, [[9.6, 1.9], [9.9, 1.9], [9.9, 1.3]], 6, 0x55615a, ph); fence(S.at(0, 0, 0, 9.9), -1.7, 1.5, 1.7, 1.5, 0.7, 0x55615a, { col: false, L: 's' });
    lathe(S.l, 0, 0, [[9.9, 1.0], [11.5, 1.0]], 6, 0xfff0c8, ph); for (let i = 0; i < 6; i++) { const t = i * TAU / 6 + TAU / 12; m.box(0.1, 1.6, 0.1, Math.sin(t) * 1.02, 10.7, Math.cos(t) * 1.02, 0x55615a); } lathe(m, 0, 0, [[11.5, 1.5], [12.6, 0.2]], 6, 0x587a6c, { ...ph, cap: true }); S.s.cyl(0.03, 0.03, 1.6, 0, 13.4, 0, C.gold, 4); S.s.box(0.9, 0.05, 0.05, 0, 13.7, 0, C.gold); S.s.sphere(0.14, 0, 13.0, 0, C.gold, 6);
    stele(S, 4.4, 1.5, 0.5, 1.4, '九段坂', -0.3); info(S, 'kudan', -4.4, 1.8, 0.3);
  }
  { // 水道橋: 神田上水の懸樋
    const l = LM.suidobashi, [x, z] = spot(l.x, l.z, 7), S = new Site(x, z, 0.4), m = S.m, WD = 0x7a5f40;
    m.box(11, 0.7, 1.2, 0, 2.6, 0, WD); m.box(10.6, 0.5, 0.8, 0, 2.86, 0, C.water); roofK(m, 11.6, 2.2, 0, 3.6, 0, 0.7, 0x6a5642, { bw: 11, lift: 0.05 }); for (const px of [-4.6, -1.5, 1.5, 4.6]) { for (const k of [-1, 1]) { m.box(0.22, 3.6, 0.22, px, 1.8, k * 0.75, WD); S.colR(px, k * 0.75, 0.16, 0, 3.6, 'wood'); } m.strut(px, 0.3, -0.75, px, 2.2, 0.75, 0.12, WD, 0.12); }
    prism(m, ngon(8, 1, 0, 1.2, 0.9).map(p => [p[0] + 6.3, p[1]]), -0.2, 0.5, C.stoneD); prism(m, ngon(8, 1, 0, 1.0, 0.7).map(p => [p[0] + 6.3, p[1]]), 0.2, 0.42, C.water); S.colR(6.3, 0, 1.1, -0.2, 0.6, 'stone');
    stele(S, -6.6, 1.6, 0.5, 1.5, '神田上水懸樋跡', 0.3); info(S, 'suidobashi', 0, 3, 0);
  }
  { // 木場: 貯木場と角乗り
    const l = LM.kiba, S = new Site(l.x, l.z, 0), m = S.m, LG = 0x9a7448, rr = rng(64);
    prism(m, [[-7.4, 5.4], [7.4, 5.4], [7.4, -5.4], [-7.4, -5.4]], -0.8, 0.14, C.stoneD); prism(m, [[-7, 5], [7, 5], [7, -5], [-7, -5]], -0.6, 0.02, C.water); S.col(0, 0, 7.4, 5.4, -0.8, 0.6, 'stone');
    for (let i = 0; i < 9; i++) m.cyl(0.24, 0.26, 5 + rr() * 2.5, -5.4 + i * 1.25 + rr() * 0.3, 0.1, -1.5 + rr() * 3, i % 2 ? LG : 0x8a6840, 7, Math.PI / 2, 0, 0);
    m.box(0.5, 0.5, 4.2, 2, 0.24, 1.2, 0xb08a58, 0.5); figure(m, 2, 0.5, 1.2, 1.6, 0x2a3a5a, { head: C.skin, armOut: 0.6, armY: 1.3 }); m.tube(1.2, 1.7, 1.0, 3.3, 2.2, 1.6, 0.03, 0x8a9a5a, 4);
    const Rk = S.on(-4, -8.6); for (const k of [-1, 1]) { Rk.m.box(0.2, 5.4, 0.2, k * 3.2, 2.7, 0, 0x5a4330); Rk.colR(k * 3.2, 0, 0.16, 0, 5.4, 'wood'); } Rk.m.box(6.8, 0.2, 0.2, 0, 5.2, 0, 0x5a4330); for (let i = 0; i < 10; i++) Rk.m.box(0.4, 5.6, 0.12, -2.6 + i * 0.58, 2.7, 0.75, i % 3 ? 0xc6a878 : 0xb8966a, 0, -0.26); Rk.col(0, 0.75, 3, 0.8, 0, 5, 'wood');
    stele(S, 6.5, -8, 0.5, 1.5, '木場 貯木場跡', -0.3); info(S, 'kiba', 0, 7.6, 0);
  }
});
// ──END──

// ───────── 素材 ─────────
function windowTex() {
  const r = rng(4242), N = 8, P = 16, cell = (g, i, j) => g.fillRect(i * P + 2, j * P + 4, P - 3, P - 7);
  const day = textCanvas(N * P, N * P, (g, w, h) => { g.fillStyle = '#b6b6b2'; g.fillRect(0, 0, w, h); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const v = 0.75 + r() * 0.5; g.fillStyle = `rgb(${58 * v | 0},${74 * v | 0},${92 * v | 0})`; cell(g, i, j); } });
  const night = textCanvas(N * P, N * P, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = r(); if (q > 0.44) continue; g.globalAlpha = 0.55 + r() * 0.45; g.fillStyle = q < 0.3 ? '#ffd9a0' : q < 0.39 ? '#fff2d8' : '#cfe4ff'; cell(g, i, j); } g.globalAlpha = 1; });
  return [canvasTex(day, true, 8), canvasTex(night, true, 4)];
}
/** 頂点色で光らせる（提灯やタワーの照明） */
function glow(mat) {
  farFog(mat); const base = mat.onBeforeCompile;
  mat.onBeforeCompile = sh => { base(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef USE_COLOR\n totalEmissiveRadiance *= vColor.rgb;\n#endif'); };
  mat.customProgramCacheKey = () => 'farfog-glow'; return mat;
}

/**
 * 名所をすべて作る。
 * 戻り値: { group, nightMats, update(dt, hours) }
 */
export function buildLandmarks({ addCollider }) {
  INFO_BOARDS.length = 0; LM_TREES.length = 0;
  const canvas = textCanvas(AT, ATH, g => { g.fillStyle = '#efe6cf'; g.fillRect(0, 0, AT, ATH); });
  ST = { cols: [], info: [], addCollider: c => { ST.cols.push(c); return addCollider(c); }, b: new Map(), atlas: { g: canvas.getContext('2d'), y: 0, shelves: [], cache: new Map(), full: false }, beacons: [], clocks: [], built: [], paves: [], rites: [], wood: [] }; const WOOD = [];
  // 小さな史跡は、実際の建物や道とぶつからない一番近い場所へ
  for (const l of Object.values(LM)) if (l.r > 0 && l.r <= 16 && !REALF.has(l.id) && !['tokyotower', 'hachiko', 'ueno', 'bentendo', 'akamon', 'nijubashi', 'tsukuda', 'yanakaginza', 'omoide', 'shinjukugolden'].includes(l.id)) { const R = l.r >= 8 ? 5 : 2.4; if (viol(l.x, l.z, R) > 0) [l.x, l.z] = spot(l.x, l.z, R); }
  for (const fn of LMS) {
    const at = new Map(); for (const [k, b] of ST.b) at.set(k, b.pos.length); const c0 = ST.cols.length, m0 = [INFO_BOARDS.length, LM_TREES.length, ST.beacons.length, ST.clocks.length]; ST.first = null; ST.fn = fn.name; ST.paves.length = ST.rites.length = ST.wood.length = 0; let mvR = null; ST.defer = FIT[fn.name] && FIT[fn.name].s ? [] : null; fn(); const late = ST.defer; ST.defer = null; ST.built.push(fn.name);
    const o = { name: fn.name, x0: 1e9, z0: 1e9, x1: -1e9, z1: -1e9, y1: -1e9, cols: ST.cols.slice(c0) }; const F = FIT[fn.name];
    for (const [k, b] of ST.b) for (let i = at.get(k) || 0; i < b.pos.length; i += 3) { o.x0 = Math.min(o.x0, b.pos[i]); o.x1 = Math.max(o.x1, b.pos[i]); o.z0 = Math.min(o.z0, b.pos[i + 2]); o.z1 = Math.max(o.z1, b.pos[i + 2]); o.y1 = Math.max(o.y1, b.pos[i + 1]); }
    if (F && F.real) { // 模型は使わない
      for (const [k, b] of ST.b) { const n = at.get(k) || 0; if (b.pos.length <= n) continue; const v = n / 3; b.pos.length = n; b.nor.length = n; b.col.length = n; if (b.uv) b.uv.length = v * 2; let i = b.idx.length; while (i > 0 && b.idx[i - 1] >= v) i--; b.idx.length = i; b.n = v; }
      for (const c of o.cols) removeCollider(c); o.cols = []; INFO_BOARDS.length = m0[0]; LM_TREES.length = m0[1]; ST.beacons.length = m0[2]; ST.clocks.length = m0[3]; ST.paves.length = ST.rites.length = ST.wood.length = 0; for (const id of F.real) curbInfo(id);
    } else if (F) {
      const S0 = ST.first, deg = Math.PI / 180; let da = 0; if (F.a !== undefined) { da = F.a * deg - S0.a; da -= Math.round(da / Math.PI) * Math.PI; } const ca = S0.ca, sa = S0.sa, cb = Math.cos(S0.a + da), sb = Math.sin(S0.a + da), [kx, ky, kz] = F.s, tx = F.at ? F.at[0] : S0.x, tz = F.at ? F.at[1] : S0.z;
      const mv = (x, z) => { const dx = x - S0.x, dz = z - S0.z, u = (dx * ca + dz * sa) * kx, v = (-dx * sa + dz * ca) * kz; return [tx + u * cb - v * sb, tz + u * sb + v * cb]; }, my = y => y > S0.y ? S0.y + (y - S0.y) * ky : y; mvR = { mv, my, da, kx, ky, kz, S0, ca, sa, cb, sb };
      for (const [k, b] of ST.b) for (let i = at.get(k) || 0; i < b.pos.length; i += 3) { const q = mv(b.pos[i], b.pos[i + 2]); b.pos[i] = q[0]; b.pos[i + 1] = my(b.pos[i + 1]); b.pos[i + 2] = q[1]; const nx = b.nor[i], nz = b.nor[i + 2], u = (nx * ca + nz * sa) / kx, v = (-nx * sa + nz * ca) / kz, w = b.nor[i + 1] / ky, l = Math.hypot(u, v, w) || 1; b.nor[i] = (u * cb - v * sb) / l; b.nor[i + 1] = w / l; b.nor[i + 2] = (u * sb + v * cb) / l; }
      for (const [id, x, z, a] of late) { const q = mv(x, z), r = clearSpot(q[0], q[1], o.cols, mv); info(new Site(r[0], r[1], a + da), id, 0, 0, 0); }
      for (const c of o.cols) { removeCollider(c); const q = mv(c.x, c.z), t = (c.rot || 0) - S0.a, al = Math.abs(Math.cos(t)), C2 = { x: q[0], z: q[1], hw: c.hw * (al * kx + (1 - al) * kz), hd: c.hd * (al * kz + (1 - al) * kx), rot: (c.rot || 0) + da, y0: c.y0, y1: my(c.y1), mat: c.mat }; if (c.round) C2.round = true; Object.assign(c, C2); addCollider(C2); }
      for (const l of [LM_TREES.slice(m0[1])]) for (const t of l) if (t && t.x !== undefined) { const q = mv(t.x, t.z); t.x = q[0]; t.z = q[1]; }
      for (const t of ST.beacons.slice(m0[2])) { const q = mv(t[0], t[2]); t[0] = q[0]; t[1] = my(t[1]); t[2] = q[1]; }
      for (const t of ST.clocks.slice(m0[3])) { const q = mv(t.x, t.z); t.x = q[0]; t.y = my(t.y); t.z = q[1]; t.ry -= da; }
    }
    for (const q of ST.wood) { const p = mvR ? mvR.mv(q.S.x, q.S.z) : [q.S.x, q.S.z]; WOOD.push({ S: q.S, st: q.st, id: q.id, front: q.front, f: q.f, mv: mvR, x: p[0], z: p[1], mesh: null }); }
    for (const p of ST.paves) { // 敷石: 動かした先の地面に、もう一度沿わせる
      if (mvR) { const q = mvR.mv(p.x, p.z), t = Math.atan2(p.s, p.c) - mvR.S0.a, al = Math.abs(Math.cos(t)); p.x = q[0]; p.z = q[1]; p.hw *= al * mvR.kx + (1 - al) * mvR.kz; p.hd *= al * mvR.kz + (1 - al) * mvR.kx; const a = t + mvR.S0.a + mvR.da; p.c = Math.cos(a); p.s = Math.sin(a); for (let i = p.n0; i < p.n1; i += 3) p.b.pos[i + 1] = groundY(p.b.pos[i], p.b.pos[i + 2]) + p.lift; }
      delete p.b; addPave(p);
    }
    for (const r of ST.rites) {
      const S = r.S; let x = S.wx(r.lx, r.lz), z = S.wz(r.lx, r.lz), a = S.a, y = r.y; if (mvR) { [x, z] = mvR.mv(x, z); a += mvR.da; y = mvR.my(y); r.w *= mvR.kx; if (r.rope) r.rope *= mvR.ky || 1; }
      delete r.S; SACRED.push(Object.assign(r, { x, z, y, nx: -Math.sin(a), nz: Math.cos(a) }));
    }
    ST.info.push(o);
  }

  const [winDay, winNight] = windowTex(), atlasTex = canvasTex(canvas, false, 8);
  const mats = {
    m: farFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })),
    k: farFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })),
    s: farFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15 })),
    t: glow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25, emissive: 0xffc890, emissiveIntensity: 0 })),
    g: farFog(new THREE.MeshStandardMaterial({ vertexColors: true, map: winDay, emissiveMap: winNight, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.38, metalness: 0.2 })),
    l: glow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, emissive: 0xffffff, emissiveIntensity: 0 })),
    n: farFog(new THREE.MeshStandardMaterial({ vertexColors: true, map: atlasTex, emissiveMap: atlasTex, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 })),
    e: farFog(new THREE.MeshStandardMaterial({ vertexColors: true, map: atlasTex, emissiveMap: atlasTex, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 })),
  };
  mats.t.userData.nightBoost = 0.55; mats.g.userData.nightBoost = 0.9; mats.l.userData.nightBoost = 1.7; mats.n.userData.nightBoost = 0.22; mats.e.userData.nightBoost = 1.25;
  const nightMats = [mats.t, mats.g, mats.l, mats.n, mats.e];

  const group = new THREE.Group(); group.name = 'landmarks'; watchGroup(group); let tris = 0;
  for (const [key, b] of ST.b) {
    if (b.empty) continue;
    const kind = key[0], mesh = new THREE.Mesh(b.build(), mats[kind]); mesh.name = 'lm_' + key;
    mesh.castShadow = kind === 'm' || kind === 'k' || kind === 's' || kind === 'l'; mesh.receiveShadow = kind !== 'l' && kind !== 'e'; mesh.frustumCulled = true;
    tris += mesh.geometry.index.count / 3; group.add(mesh);
  }
  // 航空障害灯（点滅）
  const bm = new THREE.MeshBasicMaterial({ color: 0xff2a1a }); farFog(bm, 0.25);
  if (ST.beacons.length) {
    const gb = new GeoBuilder(false), sg = new THREE.SphereGeometry(1, 6, 4);
    for (const p of ST.beacons) gb.add(sg, _m4.compose(_v1.set(p[0], p[1], p[2]), _q.identity(), _v2.set(0.9, 0.9, 0.9)), 0xffffff);
    const mesh = new THREE.Mesh(gb.build(), bm); mesh.name = 'lm_beacons'; tris += mesh.geometry.index.count / 3; group.add(mesh);
  }
  // 時計の針
  let hands = null;
  if (ST.clocks.length) {
    const hg = new THREE.BoxGeometry(1, 1, 1); hg.translate(0, 0.42, 0);
    hands = new THREE.InstancedMesh(hg, farFog(new THREE.MeshStandardMaterial({ color: 0x1c1a18, roughness: 0.6 })), ST.clocks.length * 2); hands.name = 'lm_clockhands'; hands.frustumCulled = false; group.add(hands); tris += ST.clocks.length * 24;
  }
  const clocks = ST.clocks, mA = new THREE.Matrix4(), mB = new THREE.Matrix4(); let lastH = -99, time = 0;
  const setHands = hours => {
    clocks.forEach((c, i) => {
      for (let k = 0; k < 2; k++) {
        const ang = k ? (hours % 1) * TAU : (hours % 12) / 12 * TAU, len = c.r * (k ? 0.86 : 0.58), wd = c.r * (k ? 0.07 : 0.11);
        _q.setFromEuler(_e.set(0, c.ry, -ang, 'YXZ')); mA.compose(_v1.set(c.x, c.y, c.z), _q, _v2.set(wd, len, 0.04 + k * 0.03)); hands.setMatrixAt(i * 2 + k, mA);
      }
    });
    hands.instanceMatrix.needsUpdate = true;
  };
  // 遠くの名所は、細かい部材から順に描くのをやめる
  const LIM = { m: 1700, k: 1700, s: 2600, g: 4000, l: 900, n: 700, e: 1100, t: 9000 }, parts = group.children.filter(m => /^lm_[mksglnet]:/.test(m.name)).map(m => { if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); return [m, m.geometry.boundingSphere, LIM[m.name[3]] * (/:[a-z]/.test(m.name) ? 6 : 1)]; }); let cullT = 0, cx_ = 1e9, cz_ = 0;
  function cull(x, z) { for (const [m, b, d] of parts) m.visible = Math.hypot(b.center.x - x, b.center.z - z) - b.radius < d; }
  // 木組みと瓦の列: 近くへ来たものから、1 回に 1 つずつ作る。離れたら捨てる
  let woodT = 0, woodMat = null; const stMat = {};
  function woods(x, z) {
    let best = null, bd = 95; for (const w of WOOD) { const D = Math.hypot(w.x - x, w.z - z); if (w.mesh) { if (D > (w.st ? 290 : 135)) { group.remove(w.mesh); w.mesh.geometry.dispose(); w.mesh = null; } } else if (!w.none && (w.st ? D * 0.4 : D) < bd) { bd = w.st ? D * 0.4 : D; best = w; } } if (!best) return false;
    const b = new GeoBuilder(); best.f(new LB(best.S, b)); if (b.empty) { best.none = true; return true; } const M = best.mv;
    if (M) for (let i = 0; i < b.pos.length; i += 3) { const q = M.mv(b.pos[i], b.pos[i + 2]); b.pos[i] = q[0]; b.pos[i + 1] = M.my(b.pos[i + 1]); b.pos[i + 2] = q[1]; const nx = b.nor[i], nz = b.nor[i + 2], u = (nx * M.ca + nz * M.sa) / M.kx, v = (-nx * M.sa + nz * M.ca) / M.kz, t = b.nor[i + 1] / M.ky, l = Math.hypot(u, v, t) || 1; b.nor[i] = (u * M.cb - v * M.sb) / l; b.nor[i + 1] = t / l; b.nor[i + 2] = (u * M.sb + v * M.cb) / l; }
    woodMat ||= group.children.find(m => /^lm_m/.test(m.name)).material; const g = best.mesh = new THREE.Mesh(b.build(), best.st ? stMat[best.st] ||= grain(farFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: best.st === 'metal' ? 0.46 : 0.88, metalness: best.st === 'metal' ? 0.45 : 0 })), best.st) : woodMat); for (const a of [g.geometry.index, ...Object.values(g.geometry.attributes)]) if (a.isBufferAttribute) a.onUpload(drop); g.castShadow = g.receiveShadow = true; g.name = 'wood'; g.userData.id = best.id; g.userData.front = best.front; group.add(g); return true;
  }
  function update(dt, hours, x, z) {
    if (x !== undefined && (woodT -= dt) <= 0) woodT = woods(x, z) ? 0.06 : 0.6;
    cullT -= dt; if (x !== undefined && (cullT <= 0 || Math.abs(x - cx_) + Math.abs(z - cz_) > 60)) { cullT = 0.5; cx_ = x; cz_ = z; cull(x, z); }
    time += dt; const k = 0.5 + 0.5 * Math.sin(time * 3.9), v = 0.18 + 0.82 * k * k * k; bm.color.setRGB(v, v * 0.12, v * 0.06);
    if (hands && Math.abs(hours - lastH) > 1 / 360) { lastH = hours; setHands(hours); }
  }
  if (hands) setHands(10 + 10 / 60);
  group.userData.stats = { triangles: Math.round(tris), drawCalls: group.children.length, atlasFull: ST.atlas.full, built: ST.built, boards: INFO_BOARDS.length };
  const built = ST.info; ST = null;
  return { group, nightMats, update, info: built };
}
