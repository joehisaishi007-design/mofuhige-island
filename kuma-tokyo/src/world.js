// 街の生成。128m 四方の区画（チャンク）ごとに、近づいたら作り、離れたら捨てる。
import * as THREE from 'three';
import { fasciaUV, panelUV, FC, glowOf, signOf, typeRaised } from './signs.js';
import { growTree, plantTrees, treePools, TREES } from './tree.js';
import { Pool, watchGroup, clusterTris } from './cull.js';
import { LM_TREES } from './landmarks.js';
import { WORLD, ROADS, PARKS, LANDMARKS, LINES, EXPRESSWAYS, pathAt, LM } from './geo.js';
import { hash2, rng, groundY, baseHeight, roadNear, railNear, expNear, waterEdge, CLEAR, SITES, siteAt, isWater, waterY, bodyAt, DECK, parkAt, landAt, landmarkZone, districtAt, addCollider, removeCollider, CROSSINGS, collidersNear, pushOut } from './field.js';
import { waterside } from './water.js';
import { buildTracks, onTrack } from './track.js';
import { viaducts, station, gates, gateOf, GATE_CLEAR } from './viaduct.js';
import { roadMarks } from './marks.js';
import { linkSignals, buildSignal, signalMaterial } from './signals.js';
import { streets, streetNear, streetIdx, linesIn, rails, areas, waters, points, CellIndex, bars, barIdx, bollards } from './real.js';
import { Towers } from './tower.js';
import { TWIN, TWIN_IDS, onTwin, inTwin } from './twindata.js';
import { buildTwin, twinTrees, twinHedges, twinLamps } from './twin.js';
import { adUV, adMaterial, visionMaterial, WIDE, SQ } from './ads.js';
import { boardsOf } from './famous.js';
import { HUBS } from './hub.js';
import { assetImage } from './asset.js';
import { cityBuildings, reserve, assignCells, dress, lodGeometry, cap, hipRoof, footY, PIL } from './city.js';
import { GeoBuilder, SplitBuilder, FONT, drop } from './gfx.js';
import { PROFILES } from './profiles.js';
import { SHOPS, VSIGNS, panelAt, shopsByCat, SHOP_COLS, SHOP_ROWS } from './textures.js';
import { env, makeDetail, groundMaterial, tactileMaterial, plainMaterial, roofMaterial, facadeMaterial, lodMaterial, towerMaterial, shopMaterial, leafMaterial, barkMaterial, wallMaterial, fasciaMaterial, markMaterial, waterMaterial, litMaterial } from './surface.js';

export const CH = 128;
const R_FULL = 2, R_LOD = 8;        // 細かく作る半径、箱だけで見せる半径（チャンク数）
const GROUND_PX = 1024, PXM = GROUND_PX / CH;
const FINE_PAVE = new Set(['office', 'skyscraper', 'midoffice', 'gov', 'luxury', 'bay']);
const GRAVEL_LM = new Set(['meijijingu', 'kandamyojin', 'nezu', 'zojoji', 'sengakuji', 'gokokuji', 'tsukuda', 'ryogoku', 'fukagawa', 'atago', 'kaneiji', 'yushima', 'sugamo']);
const SAKURA_PARKS = new Set(['ueno', 'sumidapark', 'palace', 'yasukuni', 'yanakabochi', 'aoyamabochi', 'kinshi', 'gyoen']);
// 手作りの名所が使っている場所: ここにある実際の建物の箱は出さない
const TAKEN = [];
export function takePlace(poly) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const p of poly) { a = Math.min(a, p[0]); b = Math.min(b, p[1]); c = Math.max(c, p[0]); d = Math.max(d, p[1]); } TAKEN.push({ poly, a, b, c, d }); }
/** 名所の模型と、面積の 3 割より多く重なる建物か */
const covered = b => { let q = b.bb; if (!q) { q = [1e9, 1e9, -1e9, -1e9]; for (const p of b.poly) { q[0] = Math.min(q[0], p[0]); q[1] = Math.min(q[1], p[1]); q[2] = Math.max(q[2], p[0]); q[3] = Math.max(q[3], p[1]); } } const L = TAKEN.filter(t => t.a < q[2] && t.c > q[0] && t.b < q[3] && t.d > q[1]); if (!L.length) return false; let n = 0, m = 0; for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { const x = q[0] + (q[2] - q[0]) * (i + 0.5) / 9, z = q[1] + (q[3] - q[1]) * (j + 0.5) / 9; if (!inside(b.poly, x, z)) continue; n++; if (L.some(t => inside(t.poly, x, z))) m++; } return n > 0 && m > n * 0.3; };
const taken = (x, z, b) => { if (b && b.poly && covered(b)) return true; for (const t of TAKEN) { if (x > t.a && x < t.c && z > t.b && z < t.d && inside(t.poly, x, z)) return true; if (b && Math.abs((t.a + t.c) / 2 - x) < 170 && Math.abs((t.b + t.d) / 2 - z) < 170 && inside(b.poly, (t.a + t.c) / 2, (t.b + t.d) / 2)) return true; } return false; };
const key = (cx, cz) => cx * 4096 + cz;
/** 実測の路面がある所からは、計算で置いた区画線と縁石を外す */
const cutTwin = b => { const P = b.pos, I = b.idx; if (!P || !I) return; let n = 0; for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, c = I[i + 1] * 3, e = I[i + 2] * 3; if (inTwin((P[a] + P[c] + P[e]) / 3, (P[a + 2] + P[c + 2] + P[e + 2]) / 3, 0.5)) continue; I[n++] = I[i]; I[n++] = I[i + 1]; I[n++] = I[i + 2]; } I.length = n; };
const FINE = 46; // 細かい部材を描く距離
const IR = 1024; // 高架をまとめて作る広さ
const _r = {}, _g = {}, _cb = new THREE.Color();
const inside = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
const edgeDist = (P, x, z) => { let b = 1e9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const vx = P[i][0] - P[j][0], vz = P[i][1] - P[j][1]; let t = ((x - P[j][0]) * vx + (z - P[j][1]) * vz) / (vx * vx + vz * vz || 1); t = t < 0 ? 0 : t > 1 ? 1 : t; b = Math.min(b, Math.hypot(x - P[j][0] - vx * t, z - P[j][1] - vz * t)); } return b; };

const _tc = new THREE.Color();
/** 実物に近い木を 1 本。pb = 幹、lb = 葉（葉の写真を使う材料） */
export { growTree };
/** 外壁の絵の地の色（立体の部材を同じ色にそろえる） */
/** 業種 → 縦の袖看板の番号 */
const VKIND = {}; for (const [c, t] of Object.entries({ izakaya: '居酒屋', karaoke: 'カラオケ', ramen: 'ラーメン', jansou: '麻雀', yakiniku: '焼肉', drug: '薬', clinic: '歯科', juku: '学習塾', fudosan: '不動産', kissaten: '喫茶', cafe: '喫茶', bar: 'ＢＡＲ', hotel: 'ホテル', sushi: '寿司', soba: 'そば', book: '古本', barber: '美容室', rice: '酒', teishoku: '定食', chuka: '中華', unagi: 'うなぎ', game: 'ゲーム', snack: 'スナック', yakitori: '焼鳥', curry: 'カレー', flower: '花' })) VKIND[c] = VSIGNS.indexOf(t);
const NAMED = SHOPS.filter(q => q.name && !['conbini', 'bank', 'sento', 'fish', 'yaoya', 'niku', 'tofu', 'ryokan'].includes(q.cat)).map(q => q.idx);
const WALLC = ['#7f8a90', '#cfcac0', '#d6cfc0', '#bdb5a5', '#5f4a38', '#dcd3c0', '#b9ab95', '#9aa1a5'].map(c => new THREE.Color(c));
/** ガラスごしに見える店内の種類（surface.js の rmT） */
/** 高い建物の 1 階: 決まった店は面に 1 つだけ。残りは、場所に合う店と入口をまぜる */
const DEPT = new Set([266060, 266022]);
function towerCell(B, f, k, n, R) {
  const pick = l => l[R() * l.length | 0]; if (DEPT.has(B.id)) return R() < 0.82 ? pick(shopsByCat.luxury) : pick(shopsByCat.office);
  if (!B.isShop) return pick(shopsByCat.office); if (k === (n >> 1)) return B.shop; const q = R(), l = q < 0.5 ? 'office' : q < 0.64 ? 'cafe' : q < 0.76 ? 'bank' : q < 0.88 ? 'fashion' : 'book'; return pick(shopsByCat[l] || shopsByCat.office);
}
const ROOM_KIND = {}; for (const [k, l] of [[1, 'ramen soba udon sushi tempura unagi izakaya yakitori yakiniku monja teishoku gyudon chanko curry kissaten cafe korean chuka bar snack oden tonkatsu yoshoku famires burger donut'], [2, 'fashion luxury kimono fabric'], [3, 'book usedbook record'], [4, 'office bank gov mansion hotel ryokan doya barber clinic juku fudosan karaoke gakki sento laundry'], [5, 'house back']]) for (const c of l.split(' ')) ROOM_KIND[c] = k;
const shadeHex = (c, k) => (Math.min(255, (c >> 16) * k) << 16) | (Math.min(255, (c >> 8 & 255) * k) << 8) | Math.min(255, (c & 255) * k);
let acG = null;
/** 室外機（壁を背に、外が +z）。形は一つだけ作り、町じゅうで使い回す */
function acGeo() {
  if (acG) return acG; const b = new GeoBuilder(), Y = 0.4, z = 0.34; for (const e of [-1, 1]) b.box(0.09, 0.1, 0.34, e * 0.27, 0.05, z, 0x5c5a55); b.box(0.8, 0.58, 0.29, 0, Y, z, 0xefede4); b.box(0.82, 0.03, 0.31, 0, Y + 0.295, z, 0xeceae0); b.box(0.008, 0.5, 0.01, 0.2, Y, z + 0.147, 0xb0aea5);
  b.cyl(0.225, 0.225, 0.012, -0.1, Y, z + 0.146, 0x2b2e30, 20, Math.PI / 2); b.cyl(0.05, 0.05, 0.024, -0.1, Y, z + 0.146, 0x8f9190, 10, Math.PI / 2); for (let i = -4; i <= 4; i++) b.box(2 * Math.sqrt(0.0506 - (i * 0.05) ** 2), 0.008, 0.01, -0.1, Y + i * 0.05, z + 0.156, 0xc9c7bd); for (let i = 0; i < 6; i++) b.box(0.12, 0.012, 0.008, 0.3, Y + 0.18 - i * 0.045, z + 0.147, 0x9b998f);
  b.box(0.05, 1.5, 0.05, 0.44, Y + 0.65, 0.04, 0xd9d2be); b.box(0.05, 0.05, 0.3, 0.44, Y - 0.1, 0.18, 0xd9d2be); return acG = b.build();
}
/** 壁ぎわの室外機（遠くからも見える、かんたんな形） */
const unit = (bx, lx, y) => { bx(0.86, 0.62, 0.32, lx, y, 0.2, 0xd4d2c8); bx(0.44, 0.44, 0.04, lx - 0.12, y, 0.37, 0x5a5e60); bx(0.05, 1.6, 0.05, lx + 0.36, y + 1.0, 0.05, 0xcfcab8); };
export class World {
  constructor(scene, T, hooks = {}) {
    this.scene = scene; this.T = T; this.hooks = hooks;
    this.chunks = new Map(); this.queue = []; this.canvasPool = [];
    this.broken = new Set();
    const lam = o => new THREE.MeshLambertMaterial(o);
    const D = this.D = makeDetail();
    this.mat = {
      facade: facadeMaterial(D, T.facade, T.facadeN, T.facadeRows), shop: shopMaterial(D, T.shop, T.shopLit, SHOP_ROWS, SHOPS.map(q => ROOM_KIND[q.cat] || 0)), plain: plainMaterial(D), kerb: plainMaterial(D, { con: 1, roughness: 0.95 }), roof: roofMaterial(D), leaf: leafMaterial(T.leaf), bark: barkMaterial(D), wall: wallMaterial(D),
      mark: markMaterial(D), ad: adMaterial(D, T.ads), vision: visionMaterial(T.ads),
      fas: fasciaMaterial(D, T.fascia, T.fasciaRows, FC, SHOPS.map(q => q.name ? [...glowOf(q), ['wood', 'dark'].includes(signOf(q)[0]) ? 1 : 0, 0] : [0, 0, 0, 0])),
      sign: new THREE.MeshStandardMaterial({ map: T.sign, emissiveMap: T.sign, emissive: 0xffffff, emissiveIntensity: 0.05, side: THREE.DoubleSide, roughness: 0.4 }), lod: lodMaterial(D), far: lam({ vertexColors: true }),
    };
    const tt = this.towerTex = new THREE.DataTexture(new Uint8Array([120, 122, 120, 255]), 1, 1); tt.colorSpace = THREE.SRGBColorSpace; tt.needsUpdate = true; const tm = this.mat.tower = towerMaterial(D, tt);
    assetImage('tower.webp').then(async im => { const small = matchMedia('(pointer: coarse)').matches ? 2048 : 4096, bm = small < im.width ? await createImageBitmap(im, { resizeWidth: small, resizeHeight: small }) : im, t = new THREE.Texture(bm); t.flipY = true; if (bm !== im) { const c = document.createElement('canvas'); c.width = c.height = small; c.getContext('2d').drawImage(im, 0, 0, small, small); t.image = c; } t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; tm.map = t; this.towerTex = t; }).catch(e => console.error(e));
    this.pats = null;
    if (TWIN) { const t = this.twinTex = new THREE.DataTexture(new Uint8Array([150, 152, 152, 255]), 1, 1); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; }
    this.night = 0;
    this.group = new THREE.Group(); scene.add(this.group); watchGroup(this.group); this.pools = new THREE.Group(); scene.add(this.pools); this.footOf = footY; this.lodGen = 0;
    if (TWIN) { const G = this.twin = buildTwin(this, this.twinTex); assetImage('twin.webp').then(im => { const t = new THREE.Texture(im); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; G.children.forEach(m => { if (m.material.map) m.material.map = t; }); this.twinTex = t; }).catch(e => console.error(e)); }
    this.buildFar(); this.towers = new Towers(globalThis.KUMA_CITY.tw, this.mat.tower, this.group, taken); reserve(taken); this.farR = matchMedia('(pointer: coarse)').matches ? 1800 : 3600;
    this.buildInfra(); this.buildStations(); this.pts = {}; for (const k of ['cross', 'vend', 'post', 'bench', 'pole', 'bus', 'lamp', 'hyd', 'sig']) { const m = this.pts[k] = new Map(); for (const q of points(k)) { const c = key(Math.floor(q[0] / CH), Math.floor(q[1] / CH)); let l = m.get(c); if (!l) m.set(c, l = []); l.push(q); } }
    linkSignals(this); this.mat.signal = signalMaterial();
    this.areaIdx = this.boxes(areas); this.railIdx = new CellIndex(rails, 64, 6);
    this.mapCanvas = this.drawMap();
  }
  setNight(n, hour) {
    this.night = n;
    const late = hour > 1 && hour < 5 ? 0.45 : 1;
    env.night.value = n; env.day.value = 1 - n; env.late.value = late; this.mat.sign.emissiveIntensity = 0.05 + n * 1.5;
    if (this.railLamp) this.railLamp.emissiveIntensity = n;
  }

  // ───── 遠景の地面（全体を粗い格子で） ─────
  colorAt(x, z, c, land) {
    if (!land && isWater(x, z)) return c.setHex(0x3f6f7c);
    const p = parkAt(x, z); if (p) return c.setHex(p.kind === 'grave' ? 0x7f8a6c : 0x4f7a42);
    roadNear(x, z, _r); if (_r.o && _r.d < _r.o.half + _r.o.walk) return c.setHex(0x5c5f62);
    return c.setHex(0x8f8d88);
  }
  buildFar() {
    const step = 64, nx = Math.ceil((WORLD.maxX - WORLD.minX) / step) + 9, nz = Math.ceil((WORLD.maxZ - WORLD.minZ) / step) + 9;
    const pos = [], col = [], idx = [], c = new THREE.Color();
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = WORLD.minX - 256 + i * step, z = WORLD.minZ - 256 + j * step;
      let lo = 1e9; for (let u = -3; u <= 3; u++) for (let v = -3; v <= 3; v++) { const X = x + u * step / 3, Z = z + v * step / 3; lo = Math.min(lo, baseHeight(X, Z)); if (waterEdge(X, Z) > -6) lo = Math.min(lo, waterY(X, Z) - 0.6); } // 谷の底より上へ出ないよう、まわりでいちばん低い高さに合わせる
      pos.push(x, Math.min(lo - 0.8, baseHeight(x, z) - 3.2), z); this.colorAt(x, z, c); col.push(c.r, c.g, c.b);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; idx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); clusterTris(g, 768);
    const m = new THREE.Mesh(g, this.mat.far); m.receiveShadow = false; this.group.add(m);
    // 世界の外側は海と霞
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000), new THREE.MeshLambertMaterial({ color: 0x7f8f92 })); sea.rotation.x = -Math.PI / 2; sea.position.y = -14; this.group.add(sea); // 町の外
    // 水面: 実際の川・堀・湾の形。近くは区画ごとの細かい水面が上にのる
    const wmat = this.waterMat = waterMaterial(this.D);
    const Q = 40, qx = Math.ceil((WORLD.maxX - WORLD.minX) / Q), qz = Math.ceil((WORLD.maxZ - WORLD.minZ) / Q), wp = [], wi = [], at = new Map(), nd = (i, j, B) => { const k = (j * (qx + 1) + i) * 400 + B.i; let v = at.get(k); if (v === undefined) { const x = WORLD.minX + i * Q, z = WORLD.minZ + j * Q; at.set(k, v = wp.length / 3); wp.push(x, waterY(x, z, B) - 0.3, z); } return v; };
    for (let j = 0; j < qz; j++) for (let i = 0; i < qx; i++) { const x = WORLD.minX + (i + 0.5) * Q, z = WORLD.minZ + (j + 0.5) * Q; if (waterEdge(x, z) < -Q * 0.6) continue; const B = bodyAt(x, z), a = nd(i, j, B), b = nd(i + 1, j, B), c = nd(i, j + 1, B), d = nd(i + 1, j + 1, B); wi.push(a, c, b, b, c, d); }
    { const n = wp.length / 3, y = -0.3, z = WORLD.maxZ - 4; wp.push(WORLD.minX - 9000, y, z, WORLD.maxX + 9000, y, z, WORLD.minX - 9000, y, z + 9000, WORLD.maxX + 9000, y, z + 9000); wi.push(n, n + 2, n + 1, n + 1, n + 2, n + 3); } // 南の海
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); wg.setIndex(wi); wg.computeVertexNormals(); const wm = new THREE.Mesh(wg, wmat); wm.receiveShadow = true; this.group.add(wm);
  }
  /** 建物も道もない広い空き地（庁舎の前庭など）をさがして、芝と木を置く場所にする */
  greens(ch) {
    if (ch.green) return ch.green; const o = ch.green = [], n = 14, st = CH / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const x = ch.x0 + (i + 0.5) * st, z = ch.z0 + (j + 0.5) * st; if (landAt(x, z) !== 0 || waterEdge(x, z) > -3) continue; roadNear(x, z, _r); if (_r.o && _r.d < _r.o.half + _r.o.walk + 3.5) continue; streetNear(x, z, _r, 7); if (_r.i >= 0 && _r.e < 3.2) continue; railNear(x, z, _r); if (_r.o && _r.d < 17) continue; expNear(x, z, _r); if (_r.o && _r.d < _r.o.half + 3) continue;
      if (Math.hypot(x - LM.tokyostation.x + 70, z - LM.tokyostation.z - 10) < 110 || Math.hypot(x - LM.hachiko.x, z - LM.hachiko.z) < 60) continue; let ok = true;
      for (const B of ch.bld) if (x > B.bb[0] - 7 && x < B.bb[2] + 7 && z > B.bb[1] - 7 && z < B.bb[3] + 7 && (inside(B.poly, x, z) || edgeDist(B.poly, x, z) < 7)) { ok = false; break; } if (!ok) continue;
      for (const t of TAKEN) if (x > t.a - 9 && x < t.c + 9 && z > t.b - 9 && z < t.d + 9) { ok = false; break; } if (ok && !this.nearWall(ch, x, z, 7, 110)) o.push([x, z]);
    }
    return o;
  }
  /** 区画の水面（岸までぴったり届くように、地面の下へ少しもぐらせる） */
  chunkWater(ch, N) {
    const pos = [], uv = [], idx = []; let n = 0; const st = CH / N;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = ch.x0 + i * st, z = ch.z0 + j * st, we = waterEdge(x + st / 2, z + st / 2); if (we < -st) continue; const B = bodyAt(x + st / 2, z + st / 2); for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const X = x + u * st, Z = z + v * st; pos.push(X, waterY(X, Z, B), Z); uv.push(X / 24, Z / 24); } idx.push(n, n + 2, n + 1, n + 1, n + 2, n + 3); n += 4; }
    if (!n) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); this.add(ch, g, this.waterMat, false);
  }

  // ───── 高架（線路と首都高） ─────
  buildInfra() {
    this.railH = 7.2; this.infMat = plainMaterial(this.D, { lm: true }, 0.6); this.litMat = litMaterial(); this.fineL = new Map(); this.fineT = 0; this.regions = new Map(); this.inf = new Map();
    const strip = (path, o) => { let cur = null, ck = ''; for (let s = 0; s < path.len; s += 12) { pathAt(path, s, _r); const k = Math.floor(_r.x / IR) + '_' + Math.floor(_r.z / IR); if (k !== ck) { ck = k; cur = { path, s0: s, s1: s, ...o }; let l = this.regions.get(k); if (!l) this.regions.set(k, l = []); l.push(cur); } cur.s1 = s + 12; } };
    for (const l of LINES) strip(l.path, { line: l, half: 4.6, h: this.railH, deck: 0x8a8478, side: 0xa8a59c, every: 24, rails: [-2.6, -1.2, 1.2, 2.6] });
    for (const e of EXPRESSWAYS) strip(e.path, { half: e.half, h: e.h, deck: 0x4c4f52, side: 0xb4b6b4, every: 36, ex: true });
    for (let i = 0; i < rails.n; i++) if (rails.k[i]) { const p = []; for (let q = rails.o[i]; q < rails.o[i + 1]; q++) p.push([rails.pt[q * 2], rails.pt[q * 2 + 1]]); let len = 0; const cum = [0]; for (let q = 1; q < p.length; q++) cum.push(len += Math.hypot(p[q][0] - p[q - 1][0], p[q][1] - p[q - 1][1])); strip({ p, cum, len }, { half: 1.9, h: rails.f[i] === 3 ? 10 : this.railH - 0.06, deck: 0x857f73, side: 0xaaa79e, every: 24, rails: rails.f[i] === 3 ? null : [-0.7, 0.7], low: true }); }
  }
  /** 近くの高架だけを作る */
  updateInfra(px, pz) {
    const cx = Math.floor(px / IR), cz = Math.floor(pz / IR), want = new Set(); for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const k = (cx + i) + '_' + (cz + j); if (this.regions.has(k)) want.add(k); }
    for (const [k, m] of this.inf) if (!want.has(k)) { this.group.remove(m); m.geometry.dispose(); for (const q of m.children) q.geometry.dispose(); for (const c of m.cols) removeCollider(c); this.inf.delete(k); for (const q of this.fineL.get(k) || []) this.dropFine(q); this.fineL.delete(k); }
    let left = this.calm ? 1 : 2; if (this.calm && this.job) left = 0; for (const k of want) if (!this.inf.has(k) && left-- > 0) { const cols = [], V = viaducts(this, this.regions.get(k), cols), m = new THREE.Mesh(V.geo, this.infMat); this.fineL.set(k, V.fine); m.cols = cols; m.castShadow = m.receiveShadow = true; this.group.add(m); this.inf.set(k, m); if (V.shop) { const q = new THREE.Mesh(V.shop, this.mat.shop); q.receiveShadow = true; m.add(q); } }
  }
  /** 高架下の店 1 軒の絵の場所。戻り値 [uv, 開いているか] */
  underCell(pf, h) {
    const L = pf === 'electric' ? ['denki', 'hobby', 'denki', 'game', 'ramen', 'curry'] : pf === 'market' || pf === 'marketst' ? ['fashion', 'yaoya', 'fish', 'izakaya', 'drug', 'yakitori', 'sushi', 'fashion'] : pf === 'luxury' ? ['fashion', 'cafe', 'izakaya', 'yakitori', 'bar'] : ['izakaya', 'yakitori', 'ramen', 'soba', 'udon', 'bar', 'cafe', 'curry', 'drug', 'barber'], l = L.map(c => shopsByCat[c]).filter(q => q && q.length), a = l[h * l.length | 0], t = h * 97 % 1, cell = a[t * a.length | 0], cu = cell % SHOP_COLS, cr = cell / SHOP_COLS | 0, e = 0.002;
    return [[cu / SHOP_COLS + e, 1 - (cr + 1) / SHOP_ROWS + e, (cu + 1) / SHOP_COLS - e, 1 - cr / SHOP_ROWS - e], h * 31 % 1 < 0.88];
  }
  /** 高架と駅の細かい部材: 近い所から 1 つずつ作り、離れたら消す */
  /** 遠くの建物を見せる範囲（区画の数） */
  setFar(n) { if (this.rLod === n) return; this.rLod = n; this.lastCx = NaN; }
  updateFine(px, pz) {
    if (this.job && this.calm) return; const now = performance.now(); if (now < this.fineT) return; this.fineT = now + 60; let best = null, bd = 100;
    for (const L of this.fineL.values()) for (const q of L) { const d = Math.hypot(q.x - px, q.z - pz); if (q.g) { if (d > 140) this.dropFine(q); } else if (d < bd) { bd = d; best = q; } }
    if (!best) { this.fineT = now + 400; return; }
    const G = best.g = new THREE.Group(), b = new GeoBuilder(), lit = new GeoBuilder(); best.f(b, lit, { add: m => G.add(m), mat: t => { const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.12 + env.night.value * 0.5 }); m.userData.own = true; return m; } });
    if (!b.empty) { const m = new THREE.Mesh(b.build(), this.infMat); m.castShadow = m.receiveShadow = true; G.add(m); } if (!lit.empty) G.add(new THREE.Mesh(lit.build(), this.litMat)); this.group.add(G);
  }
  dropFine(q) { if (!q.g) return; this.group.remove(q.g); q.g.traverse(m => { if (!m.isMesh) return; m.geometry.dispose(); if (m.material.userData.own) { m.material.map.dispose(); m.material.dispose(); } }); q.g = null; }
  noGate(x, z) { return isWater(x, z) || !!parkAt(x, z); }
  inBuilding(x, z) { const a = collidersNear(x, z); return !!a && a.some(c => c.poly && pushOut(c, x, z, 0.8, {})); }
  /** 横断歩道の線 [x, z, 向き dx, dz, 半分の長さ]。通りをまたぐ向き */
  zebraLine(q) { if (q[2] !== undefined) return q[2]; const r = {}; roadNear(q[0], q[1], r); if (r.o && r.d < r.o.half + 1) { const p = pathAt(r.o.path, r.s, {}); return q[2] = [p.x, p.z, -p.dz, p.dx, r.o.half + Math.max(2, r.o.walk * 0.6)]; } streetNear(q[0], q[1], r, 3); return q[2] = r.i >= 0 && r.d < 3 ? [r.px, r.pz, -r.dz, r.dx, streets.w[r.i] / 2 + 0.6] : null; }
  /** 人の通る線（歩道橋や路地や公園の道、横断歩道）を、半径 r の物がふさぐか。物を置く前に、かならず調べる */
  way(x, z, r = 0.3) {
    if (TWIN && inTwin(x, z, -1)) return true; // 実測の区画には、測られた物だけを置く
    const I = streetIdx, c = I.range(x, z), S = streets, P = S.pt; if (c >= 0) for (let a = I.start[c]; a < I.start[c + 1]; a++) { const i = I.ln[a]; if (S.k[i] < 4) continue; const q = I.seg[a] * 2, ax = P[q], az = P[q + 1], vx = P[q + 2] - ax, vz = P[q + 3] - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz || 1))), d = Math.hypot(x - ax - vx * t, z - az - vz * t); if (d < Math.min(S.w[i] / 2, 0.7) + r) return true; }
    const cx = Math.floor(x / CH), cz = Math.floor(z / CH); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = this.pts.cross.get(key(cx + i, cz + j)); if (l) for (const q of l) { if (Math.abs(q[0] - x) > 30 || Math.abs(q[1] - z) > 30) continue; const Z = this.zebraLine(q); if (!Z) continue; const dx = x - Z[0], dz = z - Z[1]; if (Math.abs(dx * Z[2] + dz * Z[3]) < Z[4] + 0.6 + r && Math.abs(dx * Z[3] - dz * Z[2]) < 1.7 + r) return true; } }
    return false;
  }
  /** となりの区画の建物とも重ならないか（まだ作っていない区画も調べる） */
  nearWall(ch, x, z, pad = 0.8, far = 45) {
    for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      if ((i < 0 && x > ch.x0 + far) || (i > 0 && x < ch.x0 + CH - far) || (j < 0 && z > ch.z0 + far) || (j > 0 && z < ch.z0 + CH - far)) continue;
      const k = key(ch.cx + i, ch.cz + j), c = this.chunks.get(k), S = this.side || (this.side = new Map()); let L = c && c.bld || S.get(k); if (!L) { if (S.size > 60) S.clear(); S.set(k, L = cityBuildings(ch.cx + i, ch.cz + j)); if (c) c.bld = L; }
      for (const B of L) if (x > B.bb[0] - pad && x < B.bb[2] + pad && z > B.bb[1] - pad && z < B.bb[3] + pad && (inside(B.poly, x, z) || edgeDist(B.poly, x, z) < pad)) return true;
    }
    return false;
  }
  buildStations() {
    // 駅: ホームと屋根、駅名標
    const sb = new GeoBuilder(), fine = []; this.gatePts = LINES.flatMap(l => l.stations.map(st => { const g = gateOf(this, l, st); if (GATE_CLEAR.includes(l.id + ':' + st.id)) takePlace(g.poly); return g; }));
    this.stations = [];
    for (const l of LINES) for (const st of l.stations) {
      const S = station(this, sb, l, st, this.railH); gates(sb, S, S.GF, S.y - S.py + 1.1); fine.push(...S.fine); delete S.fine; this.stations.push({ line: l, st, ...S });
    }
    this.fineL.set('stations', fine);
    const sm = new THREE.Mesh(sb.build(), this.infMat); sm.castShadow = true; sm.receiveShadow = true; this.group.add(sm);
  }

  // ───── 全体の地図（ミニマップ用） ─────
  drawMap() {
    const sc = 0.14, W = Math.ceil((WORLD.maxX - WORLD.minX) * sc), H = Math.ceil((WORLD.maxZ - WORLD.minZ) * sc);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    g.setTransform(sc, 0, 0, sc, -WORLD.minX * sc, -WORLD.minZ * sc); g.fillStyle = '#e9e4d8'; g.fillRect(WORLD.minX, WORLD.minZ, WORLD.maxX - WORLD.minX, WORLD.maxZ - WORLD.minZ);
    const line = (p, w, col) => { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.lineWidth = w; g.strokeStyle = col; g.lineJoin = g.lineCap = 'round'; g.stroke(); };
    const trace = (L, i) => { for (let q = L.o[i]; q < L.o[i + 1]; q++) q === L.o[i] ? g.moveTo(L.pt[q * 2], L.pt[q * 2 + 1]) : g.lineTo(L.pt[q * 2], L.pt[q * 2 + 1]); };
    for (let i = 0; i < areas.n; i++) { const v = areas.k[i]; if (v > 250) continue; const pk = PARKS[v - 1]; g.beginPath(); trace(areas, i); g.fillStyle = pk && pk.kind === 'grave' ? '#cfd6bd' : pk && pk.kind === 'campus' ? '#e6dfc4' : '#b9d6a2'; g.fill(); }
    g.beginPath(); for (const w of waters) for (const r of [w.p, ...w.holes]) { r.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); } g.fillStyle = '#a9cfe0'; g.fill('evenodd');
    for (const [k, w, col] of [[3, 7, '#fff'], [2, 13, '#fff'], [1, 18, '#fff']]) { g.beginPath(); for (let i = 0; i < streets.n; i++) if (streets.k[i] === k) trace(streets, i); g.lineWidth = w; g.strokeStyle = col; g.stroke(); }
    for (const r of ROADS) line(r.path.p, r.half * 2 + 20, '#fff'); for (const r of ROADS) line(r.path.p, r.half * 2 + 8, r.cls === 'A' ? '#f6d98a' : '#fbf3cf');
    g.beginPath(); for (const e of EXPRESSWAYS) e.path.p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.lineWidth = 9; g.strokeStyle = '#8fb7a5'; g.stroke();
    g.beginPath(); for (let i = 0; i < rails.n; i++) trace(rails, i); g.lineWidth = 6; g.strokeStyle = '#9a9a9a'; g.stroke();
    for (const l of LINES) { line(l.path.p, 24, '#555'); g.setLineDash([36, 36]); line(l.path.p, 14, l.id === 'yamanote' ? '#8fc31f' : '#ffd400'); g.setLineDash([]); }
    return { canvas: c, sc };
  }
  /** 面の外枠（はやく絞りこむため） */
  boxes(L) { const o = new Float32Array(L.n * 4); for (let i = 0; i < L.n; i++) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let q = L.o[i]; q < L.o[i + 1]; q++) { const x = L.pt[q * 2], z = L.pt[q * 2 + 1]; if (x < a) a = x; if (x > c) c = x; if (z < b) b = z; if (z > d) d = z; } o.set([a, b, c, d], i * 4); } return o; }

  // ───── 区画の出し入れ ─────
  update(px, pz, budget = 6) {
    this.calm = budget < 15; this.updateInfra(px, pz); this.updateFine(px, pz); this.towers.update(px, pz, this.farR);
    const cx = Math.floor(px / CH), cz = Math.floor(pz / CH);
    if (cx !== this.lastCx || cz !== this.lastCz) {
      this.lastCx = cx; this.lastCz = cz;
      const want = new Map();
      const RL = this.rLod || R_LOD; for (let i = -RL; i <= RL; i++) for (let j = -RL; j <= RL; j++) {
        const d = Math.max(Math.abs(i), Math.abs(j)), d2 = i * i + j * j; if (d2 > RL * RL + 2) continue;
        const x = (cx + i) * CH, z = (cz + j) * CH; if (x < WORLD.minX - CH || x > WORLD.maxX || z < WORLD.minZ - CH || z > WORLD.maxZ) continue;
        want.set(key(cx + i, cz + j), d <= R_FULL ? 0 : 1);
      }
      if (this.job && want.get(this.job.k) !== 0) this.dropJob();
      for (const [k, ch] of this.chunks) { if (!want.has(k)) { this.free(ch, true); this.chunks.delete(k); } }
      this.queue.length = 0;
      for (const [k, lod] of want) {
        const ch = this.chunks.get(k);
        if (this.job && this.job.k === k) continue;
        if (!ch || ch.lod !== lod) { const ccx = Math.floor(k / 4096 + 0.5), ccz = k - ccx * 4096; this.queue.push({ k, cx: ccx, cz: ccz, lod, d: (ccx - cx) ** 2 + (ccz - cz) ** 2 - (lod === 0 ? 1000 : 0) }); }
      }
      this.queue.sort((a, b) => b.d - a.d);
    }
    if (this.fineNow || !(--this.fineT > 0)) { this.fineT = 12; this.fineNow = false; for (const ch of this.chunks.values()) if (ch.lod === 0 && ch.fine) for (const [m, x, z] of ch.fine) m.visible = Math.hypot(Math.max(x - px, px - x - CH / 2, 0), Math.max(z - pz, pz - z - CH / 2, 0)) < FINE; } // 細かい部材は近くだけ
    const t0 = performance.now(); let n = 0;
    while ((this.job || this.queue.length) && (performance.now() - t0 < budget || n === 0)) {
      if (this.job) { n++; if (this.runJob(t0, budget)) break; continue; } // 作りかけの区画を、時間いっぱいまで進める
      const q = this.queue.pop(); n++;
      let ch = this.chunks.get(q.k);
      if (ch && ch.lod === q.lod) continue;
      if (!ch) { ch = { k: q.k, cx: q.cx, cz: q.cz, lod: -1, x0: q.cx * CH, z0: q.cz * CH, meshes: [], cols: [], bld: null }; this.chunks.set(q.k, ch); }
      if (q.lod !== 0) this.free(ch, false);
      if (!ch.bld) ch.bld = this.side && this.side.get(q.k) || cityBuildings(ch.cx, ch.cz);
      if (q.lod === 0) { this.startJob(ch, q.k); continue; } this.buildLod(ch);
      ch.lod = q.lod;
    }
    this.busy = this.queue.length + (this.job ? 1 : 0); if (n) this.lodGen++;
    if (n && this.fineNow) { this.fineT = 0; }
  }
  // ───── 近くの区画は、何コマにも分けて作る（走っているときに止まらないように） ─────
  startJob(ch, k) {
    const old = ch.meshes; ch.meshes = []; for (const c of ch.cols) removeCollider(c); ch.cols.length = 0; ch.steps = ch.acs = ch.fine = null; this.dropItems(ch);
    this.job = { ch, k, old, gen: null, up: null }; this.job.gen = this.buildFull(ch);
  }
  /** 作りかけをやめる。遠くの姿はそのまま残す */
  dropJob() { const J = this.job; this.job = null; const ch = J.ch, lod = ch.lod; ch.lod = -1; this.free(ch, false); ch.meshes = J.old; ch.lod = lod; }
  /** 1つ進める。true なら、このコマはここまで */
  runJob(t0, budget) {
    const J = this.job, ch = J.ch, calm = budget < 15;
    if (J.gen) { do { if (J.gen.next().done) { J.gen = null; J.up = calm ? ch.meshes.map(m => [m, m.visible, m.frustumCulled]) : []; return calm; } } while (performance.now() - t0 < budget); return true; }
    if (J.up.length) { // 形を1つずつ先に送っておく（描くのは0個）。全部そろってから見せる
      let v = 0; while (J.up.length && v < 60000) { const [m, vis, fc] = J.up.pop(), g = m.geometry, own = !m.isInstancedMesh; (J.show || (J.show = [])).push([m, vis, fc, own]); if (own) { v += g.attributes.position ? g.attributes.position.count : 0; m.visible = true; m.frustumCulled = false; g.setDrawRange(0, 0); this.group.add(m); if (m.userData.tex && this.hooks.initTexture) { this.hooks.initTexture(m.userData.tex); v += 60000; } } } return true;
    }
    for (const [m, vis, fc, own] of J.show || []) { m.visible = vis; m.frustumCulled = fc; if (own) m.geometry.setDrawRange(0, Infinity); }
    for (const m of ch.meshes) if (m.parent !== this.group) this.group.add(m);
    const nw = ch.meshes; ch.meshes = J.old; this.dispose(ch); ch.meshes = nw; this.job = null; ch.lod = 0; if (ch.items && !ch.itemsOn) { ch.itemsOn = true; for (const [P, it] of ch.items) P.items.push(it); } if (this.hooks.onFull) this.hooks.onFull(ch); this.fineNow = true; return calm;
  }
  put(ch, m) { if (!(this.job && this.job.ch === ch)) this.group.add(m); ch.meshes.push(m); }
  ready(px, pz) { const ch = this.chunks.get(key(Math.floor(px / CH), Math.floor(pz / CH))); return !!ch && ch.lod === 0; }
  dispose(ch) {
    for (const m of ch.meshes) { this.group.remove(m); if (m.userData.keep) m.dispose(); else m.geometry.dispose(); if (m.userData.tex) { this.canvasPool.push(m.userData.tex.image); m.userData.tex.dispose(); m.material.dispose(); } }
    ch.meshes.length = 0;
  }
  free(ch, all) {
    this.dispose(ch);
    for (const c of ch.cols) removeCollider(c); ch.cols.length = 0; ch.steps = null; ch.acs = null; ch.fine = null;
    if (ch.lod === 0 && this.hooks.onFree) this.hooks.onFree(ch);
    ch.lod = -1; this.dropItems(ch);
  }
  dropItems(ch) { if (ch.itemsOn) for (const [P, it] of ch.items) P.remove(it); ch.items = null; ch.itemsOn = false; }
  /** 木と室外機を、見える分だけ並べる。描く直前に呼ぶ */
  arrange(sunFar) { const q = TREES.q, near = q >= 1 ? 36 : q > 0.6 ? 26 : 15; for (const P of treePools()) { P.o.near = near; P.o.far = q >= 1 ? 74 : q > 0.6 ? 56 : 34; P.update(sunFar); } if (this.acPool) this.acPool.update(sunFar); }
  add(ch, geo, mat, shadow = true) { if (!geo.boundingSphere) geo.computeBoundingSphere(); /* 送ったあとは頂点を捨てるので、先に測る */ for (const a of [geo.index, ...Object.values(geo.attributes)]) if (a && a.isBufferAttribute && !a.isInstancedBufferAttribute) a.onUpload(drop); const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; this.put(ch, m); return m; }

  buildLod(ch) {
    const b = new GeoBuilder(); lodGeometry(ch.bld, b);
    if (!b.empty) this.add(ch, b.build(), this.mat.lod, false); this.chunkWater(ch, 16);
    { const w = new GeoBuilder(); waterside(ch, w, CH, false); if (!w.empty) this.add(ch, w.build(), this.infMat, false); }
    // 遠くの地面（建物の足もとが浮かないように、本当の高さで敷く）
    const N = 16, st = CH / N, pos = [], col = [], idx = [], c = new THREE.Color(); for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const x = ch.x0 + i * st, z = ch.z0 + j * st; pos.push(x, baseHeight(x, z) - 0.12, z); this.colorAt(x, z, c, true); col.push(c.r, c.g, c.b); }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = ch.x0 + (i + 0.5) * st, z = ch.z0 + (j + 0.5) * st; if (waterEdge(x, z) > 0.4 && isWater(x, z)) continue; const a = j * (N + 1) + i; idx.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); }
    if (idx.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); this.add(ch, g, this.mat.far, false); }
  }

  *buildFull(ch) {
    const T = this.T, x0 = ch.x0, z0 = ch.z0, x1 = x0 + CH, z1 = z0 + CH, R = rng((hash2(ch.cx, ch.cz, 99) * 4294967296) >>> 0);
    // ── 地面 ──
    const cv = this.canvasPool.pop() || Object.assign(document.createElement('canvas'), { width: GROUND_PX, height: GROUND_PX });
    const mk = this.paintGround(cv, ch); if (TWIN) for (const b of [mk, mk.curb, mk.tac]) if (b) cutTwin(b); yield;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    const N = 32, pos = new Float32Array((N + 1) * (N + 1) * 3), uv = new Float32Array((N + 1) * (N + 1) * 2), idx = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const k = j * (N + 1) + i, x = x0 + i * CH / N, z = z0 + j * CH / N;
      pos[k * 3] = x; pos[k * 3 + 1] = baseHeight(x, z); pos[k * 3 + 2] = z; uv[k * 2] = i / N; uv[k * 2 + 1] = 1 - j / N;
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; idx.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); gg.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); gg.setIndex(idx); gg.computeVertexNormals();
    const gm = this.add(ch, gg, groundMaterial(this.D, tex, this.paveDir(ch)), false); gm.userData.tex = tex;
    if (!mk.empty) this.add(ch, mk.build(), this.mat.mark, false).renderOrder = 1; if (mk.curb && !mk.curb.empty) this.add(ch, mk.curb.build(), this.mat.kerb, false).userData.kerb = 1; if (mk.tac && !mk.tac.empty) this.add(ch, mk.tac.build(), this.mat.tactile || (this.mat.tactile = tactileMaterial(this.D)), false);

    yield;
    // ── 建物 ──
    const nb = new GeoBuilder(true), fb = new GeoBuilder(true), sb = new GeoBuilder(true), pb = new SplitBuilder(x0 + CH / 2, z0 + CH / 2), gb = new GeoBuilder(true), wb = this.wb = new GeoBuilder(true), rb = new GeoBuilder(), lb = this.lb = new GeoBuilder(true), ab = this.ab = new GeoBuilder(true), vb = this.vb = new GeoBuilder(true);
    waterside(ch, pb, CH, true); yield;
    const props = [], parked = [];
    const NS = T.facadeRows;
    this.chunkWater(ch, 32); yield;
    // この区画にかかる幹線道路すべてについて、車道の上かどうか
    const rds = ROADS.filter(r => r.path.p.some((q, i, a) => { const n = a[i + 1] || q, w = r.half + 8; return Math.max(q[0], n[0]) > x0 - w && Math.min(q[0], n[0]) < x1 + w && Math.max(q[1], n[1]) > z0 - w && Math.min(q[1], n[1]) < z1 + w; }));
    this.lane = (x, z, pad = 0, but = null) => { for (const r of rds) { if (r === but) continue; const p = r.path.p, w = r.half + pad; for (let i = 0; i < p.length - 1; i++) { const ax = p[i][0], az = p[i][1], bx = p[i + 1][0], bz = p[i + 1][1]; if (x < Math.min(ax, bx) - w || x > Math.max(ax, bx) + w || z < Math.min(az, bz) - w || z > Math.max(az, bz) + w) continue; const vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz || 1))); if (Math.hypot(x - ax - vx * t, z - az - vz * t) < w) return true; } } return false; };
    for (const B of ch.bld) {
      dress(B); const BR = rng(B.seed), y0 = footY(B), top = y0 + B.eave, one = B.floors < 2, gfl = one ? B.eave : Math.min(4.2, Math.max(3, B.eave - (B.floors - 1) * 3.3 < 3 ? B.eave / B.floors : B.eave - (B.floors - 1) * 3.3)), fh = one ? 0 : (B.eave - gfl) / (B.floors - 1); B.y0 = y0; B.top = top; B.gfl = gfl; B.fh = fh;
      const col = { poly: B.poly, y0: Math.min(y0 - 3, B.lo - 1), y1: top, mat: B.style === 4 ? 'wood' : (B.style === 0 ? 'glass' : 'stone'), bld: B, grow: B.style === 6 ? 0.2 : 0.09 };
      if (B.pil) { this.piloti(ch, B, y0, top, pb, fb, wb, BR); continue; }
      if (B.open) { // 壁のない屋根だけの建物: 柱と屋根
        const P = B.poly, n = P.length, MT = 0x84888a, MD = 0x6f7375; cap(pb, P, top, B.roofCol); cap(pb, P, top - 0.05, 0xa9abaa, true); // 上の面と、下から見える裏の面
        let ux = 1, uz = 0, bl = 0; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > bl) { bl = l; ux = (b[0] - a[0]) / l; uz = (b[1] - a[1]) / l; } pb.quad([b[0], top - 0.25, b[1]], [a[0], top - 0.25, a[1]], [a[0], top, a[1]], [b[0], top, b[1]], 0x9a9c9c); const r = Math.atan2(-(b[1] - a[1]), b[0] - a[0]), mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, k = Math.min(0.12, 0.5 / (Math.hypot(B.X - mx, B.Z - mz) || 1)); if (l > 0.4) { pb.box(l, 0.2, 0.1, mx + (B.X - mx) * k, top - 0.17, mz + (B.Z - mz) * k, MT, r); pb.box(l + 0.1, 0.1, 0.12, mx, top - 0.02, mz, MD, r); } }
        // 屋根裏の梁と母屋（多角形で切りそろえる）
        const lines = (dx, dz, step, h, w, y, c) => { let lo = 1e9, hi = -1e9; for (const q of P) { const v = -q[0] * dz + q[1] * dx; lo = Math.min(lo, v); hi = Math.max(hi, v); } const m = Math.min(40, Math.floor((hi - lo) / step)); for (let i = 0; i < m; i++) { const v = lo + (i + 0.5 + ((hi - lo) / step - m) / 2) * step, X = []; for (let k = 0; k < n; k++) { const a = P[k], b = P[(k + 1) % n], va = -a[0] * dz + a[1] * dx - v, vb = -b[0] * dz + b[1] * dx - v; if ((va < 0) !== (vb < 0)) { const t = va / (va - vb), x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; X.push(x * dx + z * dz); } } X.sort((a, b) => a - b); for (let k = 0; k + 1 < X.length; k += 2) { const l = X[k + 1] - X[k] - 0.1, c0 = (X[k] + X[k + 1]) / 2; if (l > 0.3) pb.box(l, h, w, dx * c0 - dz * v, y, dz * c0 + dx * v, c, Math.atan2(-dz, dx)); } } };
        lines(ux, uz, 0.95, 0.07, 0.06, top - 0.085, MT); lines(-uz, ux, 2.6, 0.16, 0.09, top - 0.19, MD);
        for (const [px, pz] of this.postsAt(B, top - y0 > 6 ? 9 : 6.5)) { const g = Math.min(y0, groundY(px, pz)), rr = Math.atan2(-uz, ux), w = Math.min(0.5, 0.1 + (top - y0) * 0.02 + Math.sqrt(B.area) * 0.004); pb.box(w, top - 0.2 - g, w, px, (top - 0.2 + g) / 2, pz, MT, rr); pb.box(w * 1.9, 0.025, w * 1.9, px, g + 0.03, pz, MD, rr); pb.box(w * 2.6, 0.3, w * 2.6, px, g - 0.13, pz, 0xa8a49a, rr); const e = w * 0.72; for (const s of [-1, 1]) for (const t of [-1, 1]) pb.box(0.03, 0.04, 0.03, px + ux * s * e - uz * t * e, g + 0.06, pz + uz * s * e + ux * t * e, 0x55585a, rr); ch.cols.push(addCollider({ x: px, z: pz, hw: w * 0.75, hd: 0, round: true, y0: g, y1: top, mat: 'metal', thin: true })); }
        ch.cols.push(addCollider({ poly: B.poly, y0: top - 0.2, y1: top, mat: 'metal', bld: B })); continue;
      }
      if (B.twin) { col.grow = 0.02; B.shopCells = []; ch.cols.push(addCollider(col)); continue; }
      if (B.tower) { for (const f of B.faces) { if (!f.st && !f.front) continue; const len = f.hw * 2; if (len < 3) continue; const n = Math.max(1, Math.round(len / 5.2)), Pt = (lx, y, lz) => [f.x + lx * f.c - lz * f.s, y, f.z + lx * f.s + lz * f.c]; for (let k = 0; k < n; k++) { const cell = towerCell(B, f, k, n, BR), cu = cell % SHOP_COLS, cr = cell / SHOP_COLS | 0, e = 0.002; sb.quad(Pt(-f.hw + len * k / n, y0, 0.07), Pt(-f.hw + len * (k + 1) / n, y0, 0.07), Pt(-f.hw + len * (k + 1) / n, y0 + 4.2, 0.07), Pt(-f.hw + len * k / n, y0 + 4.2, 0.07), 0xffffff, [cu / SHOP_COLS + e, 1 - (cr + 1) / SHOP_ROWS + e, (cu + 1) / SHOP_COLS - e, 1 - cr / SHOP_ROWS - e]); } } this.towerFoot(B); if (B.fam) this.boards(B, y0, y0 + 5, top, pb); col.grow = 0.2; B.shopCells = []; ch.cols.push(addCollider(col)); continue; }
      const bayW = B.style === 4 ? 2.4 : 3.2, tint = B.tint, uoff = (BR() * 8 | 0) / 8 + B.skin * 100, par = B.pitched ? 0 : Math.min(0.9, B.eave * 0.12), wc = WALLC[B.style], dark = B.blank ? _tc.set(tint).multiplyScalar(0.82).getHex() : _tc.set(tint).multiply(wc).multiplyScalar(0.95).getHex(), cells0 = [];
      assignCells(B, BR);
      for (const f of B.faces) {
        const len = f.hw * 2, Pt = (lx, y, lz) => [f.x + lx * f.c - lz * f.s, y, f.z + lx * f.s + lz * f.c], h = f.hw;
        // 1 階
        const n = Math.max(1, Math.round(len / 5.2));
        for (let k = 0; k < n; k++) {
          let cell = f.cells[k];
          if (!f.front) { const m = (-h + len * (k + 0.5) / n), q = Pt(m, 0, 0.4), d = y0 - groundY(q[0], q[2]); if (d < -0.35 || d > 0.75) cell = -1; } // 坂で埋まる・浮く所には、ドアや店を置かない
          if (f.front) cells0.push(cell); f.cells[k] = cell;
          const cu = cell % SHOP_COLS, cr = cell / SHOP_COLS | 0, e = 0.002, a = -h + len * k / n, b = -h + len * (k + 1) / n;
          if (len < 1.6 && !f.front) { pb.quad(Pt(a, y0, 0), Pt(b, y0, 0), Pt(b, y0 + gfl, 0), Pt(a, y0 + gfl, 0), dark); continue; }
          if (cell < 0) { wb.quad(Pt(a, y0, 0), Pt(b, y0, 0), Pt(b, y0 + gfl, 0), Pt(a, y0 + gfl, 0), dark, [B.skin, 0, B.skin, 1]); continue; }
          sb.quad(Pt(a, y0, 0), Pt(b, y0, 0), Pt(b, y0 + gfl, 0), Pt(a, y0 + gfl, 0), f.front ? 0xffffff : tint, [cu / SHOP_COLS + e, 1 - (cr + 1) / SHOP_ROWS + e, (cu + 1) / SHOP_COLS - e, 1 - cr / SHOP_ROWS - e]);
        }
        // 2 階から上: 実際の階の高さで、4 階ぶんずつ帯にして貼る
        const wide = Math.max(1, Math.round(len / bayW)), u1 = uoff + (len < 1.5 ? 0.02 : wide / 8);
        if (B.blank) { if (top - y0 - gfl > 0.2) wb.quad(Pt(-h, y0 + gfl, 0), Pt(h, y0 + gfl, 0), Pt(h, top, 0), Pt(-h, top, 0), dark, [B.skin, 0, B.skin, 1]); } else for (let fl = 1; fl < B.floors; fl += 4) { const nf = Math.min(4, B.floors - fl), ya = y0 + gfl + (fl - 1) * fh, yb = ya + nf * fh, e = 0.0015; fb.quad(Pt(-h, ya, 0), Pt(h, ya, 0), Pt(h, yb, 0), Pt(-h, yb, 0), tint, [uoff, 1 - (B.style + nf / 4) / NS + e, u1, 1 - B.style / NS - e]); }
        { const dp = waterEdge(f.x, f.z) > -2 ? y0 - waterY(f.x, f.z) + 1 : Math.max(3, y0 - B.lo + 1); pb.quad(Pt(-h, y0 - dp, 0), Pt(h, y0 - dp, 0), Pt(h, y0, 0), Pt(-h, y0, 0), 0x8a877e); } // 基礎（坂で地面との間にすき間が出ないように）
        if (par > 0.2) { wb.quad(Pt(-h, top, 0), Pt(h, top, 0), Pt(h, top + par, 0), Pt(-h, top + par, 0), dark, [B.skin, 0, B.skin, 1]); const w = 0.22, m = Math.max(0, h - 0.1); wb.quad(Pt(m, top, -w), Pt(-m, top, -w), Pt(-m, top + par, -w), Pt(m, top + par, -w), dark, [2, 0, 2, 1]); pb.quad(Pt(-h, top + par, 0), Pt(h, top + par, 0), Pt(m, top + par, -w), Pt(-m, top + par, -w), 0x8f9090); }
      }
      B.shopCells = cells0; B.uoff = uoff; 
      // 屋根
      const ang = Math.atan2(B.s, B.c);
      if (B.pitched) { cap(pb, B.poly, top - 0.02, 0x4a4640); hipRoof(rb, B, top, B.roofCol, 0.45, pb); }
      else {
        cap(pb, B.poly, top, B.roofCol);
        if (B.area > 45) { // 屋上: 塔屋、貯水タンク、室外機
          const at = () => { for (let t = 0; t < 6; t++) { const x = B.bb[0] + BR() * (B.bb[2] - B.bb[0]), z = B.bb[1] + BR() * (B.bb[3] - B.bb[1]); if (inside(B.poly, x, z) && inside(B.poly, x + 1.8, z) && inside(B.poly, x - 1.8, z) && inside(B.poly, x, z + 1.8) && inside(B.poly, x, z - 1.8)) return [x, z]; } return null; };
          const a = B.floors > 2 && at(); if (a) pb.box(3, 2.6, 3.4, a[0], top + 1.3, a[1], 0xa8a59c, -ang); const q2 = B.floors > 2 && BR() < 0.4 && at(); if (q2) { pb.cyl(1.1, 1.1, 1.8, q2[0], top + 2.2, q2[1], 0xd8d2c0, 10); pb.box(1.6, 1.4, 1.6, q2[0], top + 0.7, q2[1], 0x777777, -ang); }
          for (let k = 0, m = Math.min(14, 2 + B.area / 90); k < m; k++) if (BR() < 0.75) { const q3 = at(); if (q3) { const big = BR() < 0.3; pb.box(big ? 2.2 : 0.95, big ? 1.5 : 0.85, big ? 1.4 : 0.55, q3[0], top + (big ? 0.85 : 0.5), q3[1], big ? 0xbfc1bf : 0xdcdcd6, -ang); if (big) pb.cyl(0.42, 0.42, 0.08, q3[0], top + 1.64, q3[1], 0x3a3d3f, 10); } }
        }
        if (B.floors >= 5 && B.isShop && B.hw > 2.5 && BR() < B.p.sign * 0.35) { // 屋上の広告
          const Pt = (lx, y, lz) => [B.x + lx * B.c - lz * B.s, y, B.z + lx * B.s + lz * B.c], k = BR() * 16 | 0, wide = B.hw > 4.5 || k % 3, w = Math.min(B.hw * 1.8, wide ? 12 : 6.5), hh = wide ? w / 2 : w, ww = w / 2, yb = top + par + 0.9, i = wide ? WIDE[k % 8] : SQ[k % 8];
          const bx = (w, h, d, lx, y, lz, c) => { const q = Pt(lx, y, lz); pb.box(w, h, d, q[0], q[1], q[2], c, -ang); }; this.board(Pt, bx, i, 0, yb + hh / 2, w, hh, -0.35, B.id);
          for (let j = 0, n = Math.max(2, Math.round(w / 2.4)); j <= n; j++) { const x = -ww + 0.15 + (w - 0.3) * j / n; bx(0.1, hh + par + 0.8, 0.1, x, top + (hh + par + 0.8) / 2, -0.75, 0x6a6e70); bx(0.09, par + 1, 0.09, x, top + (par + 1) / 2, -2.0, 0x6a6e70); for (let q = 0; q < 4; q++) { const t = (q + 0.5) / 4; bx(0.07, (hh + par) / 4 + 0.1, 0.07, x, top + (hh + par) * t, -2.0 + 1.2 * t, 0x6a6e70); } } for (const q of [0.15, 0.55, 0.95]) bx(w, 0.08, 0.08, 0, yb + hh * q, -0.72, 0x6a6e70);
        }
      }
      this.cc = ch; this.details(B, y0, top, gfl, fh, pb, sb, rb, gb, BR, nb);
      this.boards(B, y0, y0 + gfl, top, pb); this.footing(ch, B, y0, top, gfl, pb, BR);
      if (B.f0 && B.f0.st) this.shopProps(B, y0, R, props, (lx, y, lz) => [B.x + lx * B.c - lz * B.s, y, B.z + lx * B.s + lz * B.c]);
      ch.cols.push(addCollider(col)); yield;
    }
    if (!fb.empty) { this.add(ch, fb.build(), this.mat.facade); yield; }
    if (!sb.empty) { this.add(ch, sb.build(), this.mat.shop); yield; }
    if (!wb.empty) { this.add(ch, wb.build(), this.mat.wall); yield; }

    // ── 並木、街灯、電柱、公園の木 ──
    { const t = buildTracks(ch, pb, this.railIdx, this.infMat); if (t) { this.put(ch, t); yield; } } // 地上の線路
    this.decorate(ch, pb, gb, props, parked, R); yield;
    ch.items = plantTrees(ch.trees, this.mat, this.pools); yield;
    { // 室外機は、入口の段（向かいの建物の段も）の前には置かない
      const on = c => ch.steps && ch.steps.some(r => { const x = c.x - r.x, z = c.z - r.z, o = x * r.nx + z * r.nz; return o > -0.1 && o < r.step + 0.75 && Math.abs(z * r.nx - x * r.nz) < r.w / 2 + 0.6; }), out = c => { removeCollider(c); ch.cols.splice(ch.cols.indexOf(c), 1); };
      if (ch.low) for (const [c, draw] of ch.low) if (on(c)) out(c); else draw(); ch.low = null;
      if (ch.acs) { ch.acs = ch.acs.filter(a => !on(a[4]) || out(a[4])); if (!ch.acs.length) ch.acs = null; } }
    if (ch.acs) { const g = acGeo(), P = this.acPool || (this.acPool = new Pool(this.pools, { name: 'ac', hi: [[g, this.mat.plain]], sh: [[g, this.mat.plain]], r: 0.62, cy: 0.5, px: 2.2, cap: 512, far: 24, res: 64 })), M = new THREE.Matrix4(), W = new Float32Array([1, 1, 1]); for (const a of ch.acs) ch.items.push([P, { x: a[0], y: a[1], z: a[2], s: 1, m: new Float32Array(M.makeRotationY(a[3]).setPosition(a[0], a[1], a[2]).elements), c: W }]); ch.acs = null; }
    if (!pb.empty) { this.add(ch, pb.build(), this.mat.plain); yield; }
    ch.fine = []; pb.fine.forEach((b, i) => { if (b.empty) return; const m = this.add(ch, b.build(), this.mat.plain); m.visible = false; ch.fine.push([m, x0 + (i & 1) * CH / 2, z0 + (i >> 1) * CH / 2]); }); yield;
    if (!rb.empty) { this.add(ch, rb.build(), this.mat.roof); yield; }
    if (!lb.empty) this.add(ch, lb.build(), this.mat.leaf);
    if (!gb.empty) { this.add(ch, gb.build(), this.mat.sign, false); yield; }
    if (!nb.empty) this.add(ch, nb.build(), this.mat.fas, false); if (!ab.empty) this.add(ch, ab.build(), this.mat.ad, false); if (!vb.empty) this.add(ch, vb.build(), this.mat.vision, false);
    { const lane = this.lane, inStep = d => ch.steps && ch.steps.some(r => { const x = d.x - r.x, z = d.z - r.z; if (x * x + z * z > 36) return false; const o = x * r.nx + z * r.nz; return o > -0.3 && o < r.step + 0.35 && Math.abs(z * r.nx - x * r.nz) < r.w / 2 + 0.1; }), side = d => { if (!this.way(d.x, d.z, 0.32)) return true; for (const o of [0.6, 1.1, 1.7]) for (let a = 0; a < 8; a++) { const x = d.x + Math.cos(a * 0.785) * o, z = d.z + Math.sin(a * 0.785) * o; if (!this.way(x, z, 0.32) && !this.inBuilding(x, z)) { d.x = x; d.z = z; return true; } } return false; }, ok = d => side(d) && !isWater(d.x, d.z) && !lane(d.x, d.z, -0.15) && !inStep(d); ch.props = props.filter(d => d.type === 'cone' ? !this.way(d.x, d.z, 0.2) : ok(d)); ch.parked = parked.filter(ok); } // 水の上と車道には置かない
  }

  /** 高層ビルの足もと: 石の土台、玄関の柱とひさし、1 階の上の帯 */
  towerFoot(B) {
    const wb = this.wb, y0 = footY(B), yb = baseHeight(B.X, B.Z), G = B.id % 3, gr = [0x8a857d, 0xa9a499, 0x74726e][G], mt = [0x9a9d9e, 0x6a6c6e, 0xb9b4a8][G];
    const box = (f, w, h, d, lx, y, lz, c, k) => { const n = wb.uv.length; wb.box(w, h, d, f.x + lx * f.c - lz * f.s, y, f.z + lx * f.s + lz * f.c, c, -Math.atan2(f.s, f.c)); for (let i = n; i < wb.uv.length; i += 2) wb.uv[i] = k; };
    for (const f of B.faces) {
      const W = f.hw * 2, st = (f.st || f.front) && W >= 3; if (W < 0.5) continue; const gy = x => groundY(f.x + x * f.c - 0.1 * f.s, f.z + x * f.s + 0.1 * f.c);
      let g_0 = 1e9, g_1 = -1e9; for (let i = 0; i <= 8; i++) { const y = gy(-f.hw + W * i / 8); g_0 = Math.min(g_0, y); g_1 = Math.max(g_1, y); } const n = g_1 - g_0 < 0.12 ? 1 : Math.max(1, Math.ceil(W / 4)); // 平らなら継ぎ目なしの 1 枚
      if (!st) { // 土台は地面の傾きに合わせて段々にする。上に細い水切り
        for (let i = 0; i < n; i++) { const a = -f.hw + W * i / n, b = a + W / n, g0 = Math.min(gy(a), gy(b)), g1 = Math.max(gy(a), gy(b)) + 0.55, e0 = i ? 0 : 0.14, e1 = i === n - 1 ? 0.14 : 0; box(f, b - a + e0 + e1, g1 - g0 + 0.6, 0.18, (a + b) / 2 + (e1 - e0) / 2, (g0 - 0.6 + g1) / 2, 0.05, gr, 5); box(f, b - a + e0 + e1 + 0.02, 0.05, 0.22, (a + b) / 2 + (e1 - e0) / 2, g1 + 0.02, 0.05, 0xb9b4a8, 5); }
        if (W > 2) box(f, W + 0.2, 0.3, 0.16, 0, yb + 4.15, 0.04, mt, 6); continue; }
      const m = Math.max(1, Math.round(W / 5.2)), k0 = m >> 1; // 1 階の区切りごとの柱と、玄関のひさし
      for (let i = 0; i <= m; i++) { const x = -f.hw + W * i / m, g = gy(x); box(f, 0.42, y0 + 4.3 - g + 0.4, 0.26, x, (y0 + 4.3 + g - 0.4) / 2, 0.07, gr, 5); box(f, 0.52, 0.3, 0.34, x, g + 0.12, 0.07, shadeHex(gr, 0.8), 5); }
      box(f, W + 0.3, 0.36, 0.3, 0, y0 + 4.36, 0.09, mt, 6);
      if (f.front && W > 6 && !B.isShop) { const x = -f.hw + W * (k0 + 0.5) / m, w = Math.min(W / m + 0.6, 6.4); box(f, w, 0.16, 1.7, x, y0 + 3.55, 0.95, mt, 6); box(f, w - 0.3, 0.02, 1.4, x, y0 + 3.46, 0.95, 0xf3ead2, 6); for (const s of [-1, 1]) box(f, 0.05, 0.75, 0.05, x + s * (w / 2 - 0.3), y0 + 3.95, 1.3, mt, 6); }
    }
  }
  /** 店の看板 1 枚: 箱・枠・板と、板から浮かせた文字（薄い層を重ねて厚みにする） */
  fascia(fb, Pt, bx, i, lx, y, z, w, h) {
    const sh = SHOPS[i], mk = signOf(sh)[0], rows = this.T.fasciaRows, q = (uv, dz, c, ww = w, hh = h) => fb.quad(Pt(lx - ww / 2, y - hh / 2, z + dz), Pt(lx + ww / 2, y - hh / 2, z + dz), Pt(lx + ww / 2, y + hh / 2, z + dz), Pt(lx - ww / 2, y + hh / 2, z + dz), c, uv);
    const fr = mk === 'wood' ? 0x5a3a20 : mk === 'dark' ? 0x20130b : mk === 'lamp' ? 0xc4c7c9 : mk === 'paint' ? 0x6f6a60 : 0x2b2c2f, t = mk === 'wood' || mk === 'dark' ? 0.07 : 0.045, d = z + 0.02;
    q(fasciaUV(i, rows, 0), 0, 0xffffff); for (const s of [-1, 1]) { bx(w + t * 2, t, d + 0.035, lx, y + s * (h / 2 + t / 2), d / 2 + 0.018, fr); bx(t, h, d + 0.035, lx + s * (w / 2 + t / 2), y, d / 2 + 0.018, fr); }
    if (typeRaised(sh)) { const uv = fasciaUV(i, rows, 1), D = mk === 'metal' || mk === 'lux' ? 0.055 : mk === 'neon' ? 0.05 : mk === 'lamp' ? 0.03 : 0.024, n = D > 0.04 ? 6 : 3; for (let k = 1; k <= n; k++) q(uv, D * k / n, k === n ? 0xffffff : mk === 'neon' ? 0x3a3a3a : 0x6f6f6f); }
    if (mk === 'wood' || mk === 'dark' || mk === 'paint') { const m = Math.max(2, Math.round(w / 1.4)); for (let k = 0; k < m; k++) { const x = lx - w / 2 + w * (k + 0.5) / m; bx(0.03, 0.03, 0.34, x, y + h / 2 + 0.2, z + 0.13, 0x1c1c1e); bx(0.13, 0.05, 0.09, x, y + h / 2 + 0.18, z + 0.32, 0x1c1c1e); bx(0.1, 0.01, 0.06, x, y + h / 2 + 0.152, z + 0.32, 0xfff0cf); } } // 上から照らす小さな灯り
  }
  /** 店先の立体: のれん・提灯・格子・戸の枠・ガラスの方立と取っ手。絵（256×176）の場所に合わせる */
  front(sh, i, Pt, bx, pb, sb, x0, cw, y0, gfl) {
    const X = p => x0 + p / 256 * cw, Y = p => y0 + gfl * (1 - p / 176), t = sh.type, B = (a, b, c, d, z, dp, col) => bx(X(c) - X(a), Y(b) - Y(d), dp, (X(a) + X(c)) / 2, (Y(b) + Y(d)) / 2, z, col), cu = i % SHOP_COLS, cr = i / SHOP_COLS | 0, k = 256 / cw, py = 176 / gfl; // k, py = 1m あたりの絵の幅と高さ
    const frame = (a, b, c, d, w, dp, col) => { const h = w * py / k; B(a - w, b - h, c + w, b, dp / 2, dp, col); B(a - w, d, c + w, d + h, dp / 2, dp, col); B(a - w, b, a, d, dp / 2, dp, col); B(c, b, c + w, d, dp / 2, dp, col); };
    if (t === 'noren') { const W1 = 0x33231a, W2 = 0x4a3324; frame(18, 84, 88, 154, 3, 0.12, W1); for (let q = 25; q < 86; q += 8) B(q, 84, q + 2.4, 154, 0.07, 0.05, W2); B(18, 116, 88, 118.5, 0.055, 0.03, W2); frame(110, 54, 206, 172, 3, 0.14, W1); for (const q of [110, 157, 203]) B(q, 56, q + 4, 172, 0.05, 0.05, W2); for (const q of [92, 130]) B(112, q, 204, q + 2.5, 0.045, 0.04, W2); B(151, 118, 153, 128, 0.085, 0.02, 0x111111);
      const y = Y(50), z = 0.24; { const p = Pt(X(158), y, z); pb.cyl(0.018, 0.018, X(214) - X(102), p[0], p[1], p[2], 0x8a6a3a, 8, 0, -Math.atan2(this.fs_, this.fc_), Math.PI / 2); } for (const q of [104, 212]) B(q - 0.8, 47, q + 0.8, 51, z / 2, z, 0x222222);
      for (let j = 0; j < 4; j++) { const a = 110 + j * 24, n = 4, m = 4, ph = hash2(i, j, 3) * 6, sw = (hash2(i, j, 5) - 0.5) * 0.10, P = (u, v) => { const w = 0.022 * v * Math.sin(u * 5 + ph) + sw * v * v + 0.03 * v; return Pt(X(a + 23 * u), Y(50 + 48 * v), z + w); }; for (let u = 0; u < n; u++) for (let v = 0; v < m; v++) { const uv = [(cu + (a + 23 * u / n) / 256) / SHOP_COLS, 1 - (cr + (50 + 48 * (v + 1) / m) / 176) / SHOP_ROWS, (cu + (a + 23 * (u + 1) / n) / 256) / SHOP_COLS, 1 - (cr + (50 + 48 * v / m) / 176) / SHOP_ROWS], p1 = P(u / n, (v + 1) / m), p2 = P((u + 1) / n, (v + 1) / m), p3 = P((u + 1) / n, v / m), p4 = P(u / n, v / m); sb.quad(p1, p2, p3, p4, 0xffffff, uv); sb.quad(p2, p1, p4, p3, 0xb8b8b8, [uv[2], uv[1], uv[0], uv[3]]); } } // 風でふくらんだ布
      { const x = X(231), yl = Y(92), z = 0.30, p = Pt(x, yl, z); pb.sphere(1, p[0], p[1], p[2], 0xb8301f, 14, 0.17, 0.25, 0.17); for (const q of [-0.16, -0.08, 0, 0.08, 0.16]) { const r = 0.172 * Math.sqrt(1 - (q / 0.25) ** 2); pb.cyl(r + 0.004, r + 0.004, 0.007, p[0], p[1] + q, p[2], 0x7c1d12, 16); } for (const e of [-0.235, 0.235]) pb.cyl(0.085, 0.085, 0.05, p[0], p[1] + e, p[2], 0x141210, 12); pb.cyl(0.006, 0.006, 0.2, p[0], p[1] + 0.35, p[2], 0x141210, 4); bx(0.03, 0.03, z + 0.02, x, yl + 0.45, z / 2, 0x141210); }
    } else if (t === 'glass' || t === 'lobby') { const c = t === 'lobby' ? 0x3a3c3f : hash2(i, 2, 9) < 0.5 ? 0x8d9194 : 0x35383c; frame(12, 50, 112, 164, 2.6, 0.1, c); B(61, 50, 63.4, 164, 0.05, 0.08, c); B(12, 72, 112, 74, 0.045, 0.06, c); frame(124, 50, 184, 174, 2.6, 0.12, c); B(153, 50, 155.4, 174, 0.06, 0.08, c); frame(196, 50, 244, 164, 2.6, 0.1, c); for (const q of [149, 158.5]) { B(q, 98, q + 1.5, 134, 0.11, 0.03, 0xc2c7ca); for (const e of [100, 131]) B(q, e, q + 1.5, e + 1.5, 0.06, 0.1, 0xc2c7ca); } B(8, 165, 116, 176, 0.05, 0.1, c); B(193, 165, 248, 176, 0.05, 0.1, c); bx((X(184) - X(124)) * 0.9, 0.012, 0.6, X(154), groundY(...[0, 2].map(q => Pt(X(154), 0, 0.42)[q])) + 0.012, 0.42, 0x3b3a36); }
    else if (t === 'bright') { const c = 0xc3c7ca; frame(8, 52, 158, 166, 2.4, 0.09, c); for (const q of [58, 108]) B(q, 52, q + 2, 166, 0.045, 0.07, c); frame(166, 52, 248, 174, 2.4, 0.11, c); B(206, 52, 208.4, 174, 0.055, 0.08, c); B(166, 60, 248, 62, 0.07, 0.1, 0x6a6d70); bx(0.24, 0.09, 0.12, X(207), Y(48), 0.12, 0x1a1b1d); B(4, 167, 162, 176, 0.05, 0.1, 0x8e9294); }
  }
  /** 袖看板 1 本: 厚みのある箱・両面・枠・壁からの金具。st=入っている店（複数なら階ごとの案内） */
  sleeve(gb, fb, Pt, bx, sx, y, w, h, kk, st) {
    const T2 = 0.11, z0 = 0.22, z1 = z0 + w, e = 0.0015, zm = (z0 + z1) / 2, col = 0x8d9194; bx(T2 * 2 - 0.02, h, w - 0.02, sx, y + h / 2, zm, 0x3b3d40);
    for (const s of [-1, 1]) { const x = sx + s * T2, a = s > 0 ? z1 : z0, b = s > 0 ? z0 : z1; // 右の面と左の面。どちらから見ても文字が正しく読める向き
      if (!st) { const u0 = (kk % 16) / 32 + e, u1 = (kk % 16 + 1) / 32 - e, v0 = 1 - ((kk / 16 | 0) + 1) * 0.25 + e, v1 = 1 - (kk / 16 | 0) * 0.25 - e; gb.quad(Pt(x, y, a), Pt(x, y, b), Pt(x, y + h, b), Pt(x, y + h, a), 0xffffff, [u0, v0, u1, v1]); }
      else { const n = st.length, p = h / n; st.forEach((i, k) => { const ya = y + h - p * (k + 1) + 0.02, yb = y + h - p * k - 0.02; for (const ty of [0, 1]) if (!ty || typeRaised(SHOPS[i])) { const X = x + s * (0.004 + ty * 0.006); fb.quad(Pt(X, ya, a), Pt(X, ya, b), Pt(X, yb, b), Pt(X, yb, a), 0xffffff, fasciaUV(i, this.T.fasciaRows, ty)); } }); }
      }
    for (const z of [z0, z1]) bx(T2 * 2 + 0.03, h + 0.06, 0.035, sx, y + h / 2, z, col); for (const q of [y - 0.012, y + h + 0.012]) bx(T2 * 2 + 0.03, 0.035, w, sx, q, zm, col); for (const q of [0.12, 0.88]) bx(0.05, 0.05, z0 + 0.06, sx, y + h * q, z0 / 2, 0x55585b);
  }
  /** 雑居ビルの看板の列。list=入っている店（上の階から）。1 軒に 1 枚 */
  stack(gb, Pt, bx, sx, y, list) {
    const T2 = 0.12, w = 1.08, p = 0.8, z0 = 0.2, z1 = z0 + w, zm = (z0 + z1) / 2, h = list.length * p, col = 0x7f8386; bx(T2 * 2 - 0.02, h, w - 0.02, sx, y + h / 2, zm, 0x3b3d40);
    list.forEach((i, k) => { const [u0, v0, u1, v1] = panelUV(panelAt[i]), ya = y + h - p * (k + 1) + 0.015, yb = y + h - p * k - 0.015; for (const s of [-1, 1]) { const x = sx + s * T2, a = s > 0 ? z1 : z0, b = s > 0 ? z0 : z1; gb.quad(Pt(x, ya, a), Pt(x, ya, b), Pt(x, yb, b), Pt(x, yb, a), 0xffffff, [u0, v0, u1, v1]); } if (k) bx(T2 * 2 + 0.02, 0.03, w, sx, y + h - p * k, zm, col); });
    for (const z of [z0, z1]) bx(T2 * 2 + 0.03, h + 0.06, 0.035, sx, y + h / 2, z, col); for (const q of [y - 0.012, y + h + 0.012]) bx(T2 * 2 + 0.03, 0.035, w, sx, q, zm, col); for (let q = y + 0.3; q < y + h; q += 1.6) bx(0.05, 0.05, z0 + 0.06, sx, q, z0 / 2, 0x55585b);
  }
  /** 広告の板か大型ビジョンを 1 枚: 箱・枠・面と、上から照らす灯り */
  board(Pt, bx, k, lx, y, w, h, z, id) {
    const v = k === 'v', d = v ? 0.42 : 0.2, fr = v ? 0x16181b : 0x7b8083, e = z + d + 0.03, q = [Pt(lx - w / 2, y - h / 2, e), Pt(lx + w / 2, y - h / 2, e), Pt(lx + w / 2, y + h / 2, e), Pt(lx - w / 2, y + h / 2, e)]; bx(w, h, d, lx, y, z + d / 2, v ? 0x101214 : 0x4c5053);
    if (v) { const n = id % 13, c = new THREE.Color(Math.min(1, w / h / 8), 0, 0); this.vb.quad(...q, c, [n + 0.0005, 0, n + 0.9995, 1]); } else this.ab.quad(...q, 0xffffff, adUV(k, w / h));
    const t = v ? 0.22 : 0.09; for (const s of [-1, 1]) { bx(w + t * 2, t, d + 0.1, lx, y + s * (h / 2 + t / 2), z + d / 2 + 0.02, fr); bx(t, h, d + 0.1, lx + s * (w / 2 + t / 2), y, z + d / 2 + 0.02, fr); }
    if (!v && w > 2.6) for (let i = 0, n = Math.max(2, Math.round(w / 2.2)); i < n; i++) { const x = lx - w / 2 + w * (i + 0.5) / n; bx(0.05, 0.05, 0.95, x, y + h / 2 + 0.14, e + 0.42, 0x3a3d40); bx(0.42, 0.09, 0.2, x, y + h / 2 + 0.1, e + 0.9, 0x2c2e31); bx(0.36, 0.015, 0.14, x, y + h / 2 + 0.05, e + 0.9, 0xfff4d8); }
  }
  /** 屋根や上の階をささえる柱の場所: 角の内側と、広ければ中にも。車道・歩く道・線路・水の上は、さける */
  postsAt(B, step) {
    const P = B.poly, n = P.length, o = [], r = {}, ok = (x, z) => { if (isWater(x, z) || this.lane(x, z, 0.5) || o.some(q => Math.hypot(q[0] - x, q[1] - z) < step * 0.5)) return false; roadNear(x, z, r); if (r.o && r.d < r.o.half + 0.5) return false; railNear(x, z, r); if (r.o && r.d < 3) return false; streetNear(x, z, r, 6); if (r.i >= 0 && r.e < 0.4) return false; return true; }, put = (x, z) => { if (ok(x, z)) o.push([x, z]); };
    let ux = 1, uz = 0, bl = 0; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], p = P[(i + n - 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.hypot(a[0] - p[0], a[1] - p[1]); if (l > bl) { bl = l; ux = (b[0] - a[0]) / l; uz = (b[1] - a[1]) / l; } if (l < 0.5 || m < 0.5) continue; let dx = (b[0] - a[0]) / l + (p[0] - a[0]) / m, dz = (b[1] - a[1]) / l + (p[1] - a[1]) / m; const k = Math.hypot(dx, dz); if (k < 0.5) continue; const e = Math.min(0.75, l * 0.3, m * 0.3), x = a[0] + dx / k * e * 1.4, z = a[1] + dz / k * e * 1.4; if (inside(P, x, z)) put(x, z); }
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const q of P) { const u = q[0] * ux + q[1] * uz, v = q[1] * ux - q[0] * uz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const nu = Math.max(1, Math.round((u1 - u0 - 1.6) / step)), nv = Math.max(1, Math.round((v1 - v0 - 1.6) / step)); if (nu * nv < 500) for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = u0 + 0.8 + (u1 - u0 - 1.6) * i / nu, v = v0 + 0.8 + (v1 - v0 - 1.6) * j / nv, x = u * ux - v * uz, z = u * uz + v * ux; if (inside(P, x, z) && edgeDist(P, x, z) > 0.55) put(x, z); }
    return o;
  }
  /** 1 階が吹き抜けの建物: 太い柱、天井と明かり、その上に窓のならぶ階 */
  piloti(ch, B, y0, top, pb, fb, wb, R) {
    const g0 = y0 + PIL, P = B.poly, fh = (top - g0) / (B.floors - 1), NS = this.T.facadeRows, bayW = 3.2, uoff = (R() * 8 | 0) / 8 + B.skin * 100, wc = WALLC[B.style], dark = _tc.set(B.tint).multiply(wc).multiplyScalar(0.95).getHex(), t = new THREE.Color(B.tint).multiply(wc), tone = k => _tc.copy(t).multiplyScalar(k).getHex(), par = Math.min(0.9, B.eave * 0.12), sk = B.skin; B.gfl = PIL; B.fh = fh;
    for (const f of B.faces) {
      const h = f.hw, len = h * 2, ang = Math.atan2(f.s, f.c), Pt = (lx, y, lz) => [f.x + lx * f.c - lz * f.s, y, f.z + lx * f.s + lz * f.c], bw = (w, hh, d, lx, y, lz, c, k = sk) => { const q = Pt(lx, y, lz), n = wb.uv.length; wb.box(w, hh, d, q[0], q[1], q[2], c, -ang); for (let i = n; i < wb.uv.length; i += 2) wb.uv[i] = k; }, bx = (w, hh, d, lx, y, lz, c) => { const q = Pt(lx, y, lz); pb.box(w, hh, d, q[0], q[1], q[2], c, -ang); };
      const wide = Math.max(1, Math.round(len / bayW)), u1 = uoff + (len < 1.5 ? 0.02 : wide / 8);
      for (let fl = 1; fl < B.floors; fl += 4) { const nf = Math.min(4, B.floors - fl), ya = g0 + (fl - 1) * fh, yb = ya + nf * fh, e = 0.0015; fb.quad(Pt(-h, ya, 0), Pt(h, ya, 0), Pt(h, yb, 0), Pt(-h, yb, 0), B.tint, [uoff, 1 - (B.style + nf / 4) / NS + e, u1, 1 - B.style / NS - e]); }
      wb.quad(Pt(-h, top, 0), Pt(h, top, 0), Pt(h, top + par, 0), Pt(-h, top + par, 0), dark, [sk, 0, sk, 1]); const w = 0.22, m = Math.max(0, h - 0.1); wb.quad(Pt(m, top, -w), Pt(-m, top, -w), Pt(-m, top + par, -w), Pt(m, top + par, -w), dark, [2, 0, 2, 1]); pb.quad(Pt(-h, top + par, 0), Pt(h, top + par, 0), Pt(m, top + par, -w), Pt(-m, top + par, -w), 0x8f9090);
      if (len > 0.6) { bw(len + 0.12, 0.75, 0.24, 0, g0 + 0.1, 0.02, tone(1), 8); for (let k = 2; k < Math.min(B.floors, 24); k++) bw(len + 0.08, 0.14, 0.16, 0, g0 + (k - 1) * fh, 0.05, tone(0.88)); }
      if (len > 1.7 && (f.st || f.front) && B.style !== 0) this.windows(B, f, len, h, g0, fh, Math.min(B.floors, 9), bw, bx, tone, t);
    }
    cap(pb, P, top, B.roofCol); cap(pb, P, g0 - 0.26, 0xe9e6de, true);
    { const a = -Math.atan2(B.s, B.c), b = B.bb, R0 = Math.hypot(b[2] - b[0], b[3] - b[1]) / 2, st = Math.max(3.6, R0 / 9), cx = (b[0] + b[2]) / 2, cz = (b[1] + b[3]) / 2, n = Math.ceil(R0 / st); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const u = i * st, v = j * st, x = cx + u * B.c - v * B.s, z = cz + u * B.s + v * B.c; if (!inside(P, x, z) || edgeDist(P, x, z) < 1.1) continue; pb.box(1.5, 0.05, 0.3, x, g0 - 0.28, z, 0x8f9292, a); pb.box(1.4, 0.05, 0.2, x, g0 - 0.295, z, 0xffffff, a); } } // 天井の明かり
    for (const [x, z] of this.postsAt(B, 8.4)) { const g = Math.min(y0, groundY(x, z)), a = -Math.atan2(B.s, B.c), w = 0.72, n = wb.uv.length; wb.box(w, g0 - g - 0.2, w, x, (g0 - 0.2 + g) / 2, z, 0xb9b5ab, a); for (let i = n; i < wb.uv.length; i += 2) wb.uv[i] = 7; pb.box(w + 0.08, 0.16, w + 0.08, x, g + 0.06, z, 0x6d6b66, a); pb.box(w + 0.06, 0.1, w + 0.06, x, g0 - 0.3, z, 0x8d9092, a); ch.cols.push(addCollider({ x, z, hw: w / 2, hd: w / 2, rot: a, y0: g - 1, y1: g0, mat: 'stone' })); }
    this.boards(B, g0, g0, top, pb); ch.cols.push(addCollider({ poly: P, y0: g0 - 0.26, y1: top, mat: B.style === 0 ? 'glass' : 'stone', bld: B, grow: 0.09 }));
  }
  boards(B, y0, y1, top, pb) {
    for (const [f, k, lx, y, w, h] of boardsOf(B, y1, top)) { const a = Math.atan2(f.s, f.c), Pt = (x, yy, z) => [f.x + x * f.c - z * f.s, yy, f.z + x * f.s + z * f.c], bx = (ww, hh, d, x, yy, z, c) => { const q = Pt(x, yy, z); pb.box(ww, hh, d, q[0], q[1], q[2], c, -a); }; this.board(Pt, bx, k, lx, y, w, h, B.blank ? 0.12 : 0.34, B.id); }
  }
  /** 建物に付ける立体の部材: ベランダ、庇、看板の箱、柱型、雨どい、室外機 */
  details(B, y0, top, gfl, fh, pb, sb, rb, gb, R, fb) {
    const { style, floors } = B, t = new THREE.Color(B.tint).multiply(WALLC[style]), wb = this.wb, sk = B.skin, T = this.T, near = Math.min(floors, 9), tone = k => _tc.copy(t).multiplyScalar(k).getHex(), low = Math.min(floors, 24), side = [];
    for (const f of B.faces) {
      const hw = f.hw, W = hw * 2; if (W < 1.7) continue; const ang = Math.atan2(f.s, f.c), Pt = (lx, y, lz) => [f.x + lx * f.c - lz * f.s, y, f.z + lx * f.s + lz * f.c];
      const bx = (w, h, d, lx, y, lz, c) => { const q = Pt(lx, y, lz); pb.box(w, h, d, q[0], q[1], q[2], c, -ang); };
      const bw = (w, h, d, lx, y, lz, c, k = sk) => { const q = Pt(lx, y, lz), n = wb.uv.length; wb.box(w, h, d, q[0], q[1], q[2], c, -ang); for (let i = n; i < wb.uv.length; i += 2) wb.uv[i] = k; };
      const street = f.front || f.st, sunny = f.c < -0.2 && false; if (!street) side.push([f, Pt, bx]);
      if (style === 2 && floors > 1 && W > 4 && (street || (!B.sunDone && f.c > 0.6))) { // マンションのベランダ
        if (!street) B.sunDone = true; let gm = -1e9; for (const u of [-hw, 0, hw]) { const q = Pt(u, 0, 1.0); gm = Math.max(gm, groundY(q[0], q[2])); } const k0 = Math.max(1, Math.ceil((gm + 2.0 - y0 - gfl) / fh) + 1); // 坂の山側では、地面に近すぎる階に付けない
        for (let k = k0; k < low; k++) { const y = y0 + gfl + (k - 1) * fh; bw(W - 0.3, 0.16, 1.1, 0, y, 0.52, tone(0.86)); const rk = B.id % 3; // 手すり: 壁・ガラス・横格子
          if (!rk) bw(W - 0.3, 1.02, 0.08, 0, y + 0.58, 1.03, tone(1.06)); else { bw(W - 0.3, 0.2, 0.1, 0, y + 0.18, 1.03, tone(1.06)); const np = Math.max(1, Math.round((W - 0.3) / 1.7)); for (let i = 0; i <= np; i++) bx(0.045, 0.84, 0.05, -hw + 0.18 + (W - 0.36) * i / np, y + 0.7, 1.03, 0x8b8f91); if (rk === 1) bw(W - 0.36, 0.76, 0.02, 0, y + 0.7, 1.05, B.id % 2 ? 0x7f9396 : 0xa9b6b6, 13); else for (let i = 0; i < 5; i++) bx(W - 0.34, 0.075, 0.025, 0, y + 0.38 + i * 0.145, 1.055, B.id % 2 ? 0xd9d9d4 : 0x6a5f55); }
          bx(W - 0.3, 0.05, 0.13, 0, y + 1.12, 1.03, 0x9a9d9e); }
        const n = Math.max(1, Math.round(W / 6.4)), H = (low - k0) * fh, yb = y0 + gfl + (k0 - 1) * fh; if (H > 0) for (let k = 0; k <= n; k++) bw(0.07, H, 1.0, -hw + 0.18 + (W - 0.36) * k / n, yb + H / 2, 0.5, tone(0.96));
      }
      if (sk === 14 && street && floors > 1) { for (let i = 0; i < 4; i++) bw(W + 0.05 * i, 0.075, 0.06 + 0.07 * i, 0, top - 0.34 + i * 0.075, 0.02, tone(1)); for (let q = 0; q < 3; q++) bw(W + 0.02, 0.075, 0.05 + 0.03 * q, 0, y0 + gfl + 0.12 + q * 0.075, 0.02, tone(1)); if (W > 5) for (const sx of [-1, 1]) for (let q = 0, n = Math.min(60, Math.floor((top - y0 - gfl - 0.8) / 0.45)); q < n; q++) bw(q % 2 ? 0.45 : 0.68, 0.36, 0.09, (hw - (q % 2 ? 0.225 : 0.34)) * sx, y0 + gfl + 0.6 + q * 0.45, 0.02, 0xc9c0ae, 7); } // れんがの建物: 軒の段々の積み、胴の帯、角の石
      if ((style === 1 || style === 3) && sk !== 14 && street && floors > 1 && !B.blank) { for (let k = 1; k < low; k++) bw(W + 0.1, 0.14, 0.18, 0, y0 + gfl + (k - 1) * fh, 0.06, tone(0.86)); if (W > 5) for (const sx of [-1, 1]) bw(0.42, top - y0, 0.22, (hw - 0.2) * sx, (y0 + top) / 2, 0.06, tone(0.96)); }
      if (style === 0 && floors > 1) { // ガラスの外壁: 方立と帯の作りを、建物ごとに変える
        const v = B.fam ? 3 : B.id % 5, h = top - y0 - gfl, n = Math.min(40, Math.max(1, Math.round(W / (v === 2 ? 1.6 : v === 4 ? 6.4 : 3.2)))), ym = y0 + gfl + h / 2, al = [0x8b979e, 0xe2e4e4, 0xc9ced0, 0xb4bcc0, 0xd8d4ca][v];
        for (let k = 0; k <= n; k++) { const x = -hw + W * k / n; if (v === 4) bw(0.75, h, 0.34, Math.max(-hw + 0.37, Math.min(hw - 0.37, x)), ym, 0.1, al, 8); else bx([0.09, 0.05, 0.07, 0.05][v], h, [0.2, 0.1, 0.46, 0.08][v], x, ym, [0.08, 0.04, 0.2, 0.03][v], al); }
        for (let k = 1; k < low; k++) { const y = y0 + gfl + (k - 1) * fh; if (v === 1) bw(W + 0.12, 0.95, 0.22, 0, y + 0.1, 0.06, al, 8); else if (v === 4) bw(W + 0.06, 0.6, 0.2, 0, y, 0.06, al, 8); else bx(W, v === 3 ? 0.05 : 0.1, v === 3 ? 0.07 : 0.12, 0, y, v === 3 ? 0.03 : 0.05, v === 2 ? 0x8a9296 : 0x7f8a90); } if (street) bx(W + 0.3, 0.4, 1.5, 0, y0 + gfl - 0.1, 0.7, 0x7d878c); }
      if (style === 6 && street) { for (const [y, h, d] of [[y0 + gfl, 0.4, 0.25], [top - 0.25, 0.6, 0.4], [y0 + 0.35, 0.7, 0.15]]) bw(W + d, h, d * 2, 0, y, 0, tone(0.98)); const n = Math.max(1, Math.round(W / 6.4)); for (let k = 0; k <= n; k++) bw(0.6, top - y0, 0.3, -hw + 0.3 + (W - 0.6) * k / n, (y0 + top) / 2, 0.08, tone(1.06)); }
      if (B.house) { // 庇と雨どい
        if (floors > 1 && f.front) { const y1 = y0 + gfl + 0.38, y2 = y0 + gfl + 0.02, a = Pt(-hw, y2, 0.8), b = Pt(hw, y2, 0.8), c = Pt(hw, y1, -0.05), d = Pt(-hw, y1, -0.05); rb.quad(a, b, c, d, B.pitched ? B.roofCol : 0x6a6c6e); pb.quad(b, a, Pt(-hw, y2 - 0.08, 0), Pt(hw, y2 - 0.08, 0), 0x4a3a2c); bx(W, 0.09, 0.07, 0, y2 - 0.02, 0.8, style === 4 ? 0x3a2b20 : 0x8a8a84); }
        if (street) { const q = Pt(hw - 0.12, (y0 + top) / 2, 0.07); pb.cyl(0.045, 0.045, top - y0, q[0], q[1], q[2], 0x7a766c, 6); if (style === 4) for (const sx of [-1, 1]) bx(0.2, top - y0, 0.2, (hw - 0.08) * sx, (y0 + top) / 2, 0.02, 0x3a2a1e); }
      }
      if (street && !B.pitched) bx(W + 0.12, 0.05, 0.32, 0, B.top + Math.min(0.9, B.eave * 0.12) + 0.03, -0.04, 0xa4a8aa);
      if (street && floors > 1 && !B.blank) this.windows(B, f, W, hw, y0 + gfl, fh, near, bw, bx, tone, t);
      // 実在の店が入っているビル: 上の階の店の看板を、階の順に積む。残りは、その階の窓の下に横長の板で
      const ten = f.front && B.real && B.real.length ? B.real.filter(i => panelAt[i] >= 0 && !(f.cells || []).includes(i)) : null, room = top - y0 - gfl - 0.5;
      if (ten && ten.length && floors >= 2 && !B.house && W > 2.6 && room > 1 && (B.area < 900 || B.use === 3 || B.use === 7)) {
        const m = Math.min(12, Math.floor(room / 0.8)), s0 = B.id % 2 ? 1 : -1, A = ten.slice(0, m), C = W > 6.5 ? ten.slice(m, m * 2) : []; this.stack(gb, Pt, bx, s0 * (hw - 0.2), y0 + gfl + 0.3 + (B.id % 3) * 0.3 * Math.max(0, Math.min(1, room - A.length * 0.8)), A); if (C.length) this.stack(gb, Pt, bx, -s0 * (hw - 0.2), y0 + gfl + 0.3, C);
        const vs = [...new Set(ten.map(i => VKIND[SHOPS[i].cat]).filter(q => q >= 0))]; if (vs.length && W > 5 && !C.length && room > 3.4) { const w = 0.62 + (B.id % 4) * 0.08; this.sleeve(gb, fb, Pt, bx, -s0 * (hw - 0.22), Math.max(y0 + gfl + 0.3, top - w * 4 - 0.5), w, Math.min(w * 4, room), vs[B.id % vs.length]); }
        ten.slice(0, Math.min(floors - 1, 6)).forEach((i, k) => { if (hash2(B.id, k, 7) < 0.42) return; const w = Math.min(W - 1.6, 2.6 + hash2(B.id, k, 9) * 1.8), y = y0 + gfl + k * fh + 0.3; if (w < 1.8 || y > top - 0.5) return; this.fascia(fb, Pt, bx, i, (hash2(B.id, k, 8) - 0.5) * Math.max(0, W - w - 1.2), y, style === 2 ? 1.12 : 0.2, w, w * 0.2265); });
      }
      // 袖看板（縦）
      else if (street && !(B.real && B.real.length && f.front) && B.isShop && floors >= 2 && style !== 0 && !B.house && W > 2.6 && R() < B.p.sign) {
        const ns = 1 + (R() * Math.min(3, floors - 1) | 0); for (let k = 0; k < ns; k++) { const sx = (R() < 0.5 ? -1 : 1) * (hw - 0.25 - R() * 0.4), sh = Math.min(2.4 + R() * 3, top - y0 - gfl - 0.4); if (sh < 1) break; const sy = y0 + gfl + 0.3 + R() * Math.max(0.1, top - y0 - gfl - sh - 0.5), kk = R() * 48 | 0, tn = B.id % 3 === 0 && k === 0 && sh > 1.6; if (tn) { const L = NAMED, m = Math.min(6, Math.floor(sh / 0.32)), l = Array.from({ length: m }, (_, i) => L[(kk * 7 + i * 13 + B.id) % L.length]); this.sleeve(gb, fb, Pt, bx, sx, sy, 1.35, m * 0.33, kk, l); } else { const w = Math.min(0.95, Math.max(0.5, sh / 4)), hh = w * 4; this.sleeve(gb, fb, Pt, bx, sx, Math.min(sy, Math.max(y0 + gfl + 0.3, top - hh - 0.3)), w, Math.min(hh, sh * 1.4), kk); } }
      }
    }
    if (style !== 0 && style !== 6 && side.length) for (let k = 0, n = 1 + (R() * 3 | 0); k < n; k++) { const [f, Pt, bx] = side[R() * side.length | 0]; if (f.hw < 1.2) continue; let lx = (R() - 0.5) * f.hw * 1.4, y = y0 + 0.45 + (R() < 0.5 || floors < 2 ? 0 : gfl + (R() * Math.max(0, Math.min(low, 8) - 2) | 0) * fh + 0.4); let g1 = -1e9; for (const u of [-0.43, 0.43]) { const q = Pt(lx + u, 0, 0.2); g1 = Math.max(g1, groundY(q[0], q[2])); } if (y < g1 + 1.2) { if (y > y0 + 1) continue; y = g1 + 0.45; /* ドアの前には置かない */ { const cs = f.cells || [], cw = f.hw * 2 / (cs.length || 1), at = u => cs.some((c, j) => { if (c < 0) return false; const s = SHOPS[c].cat, d = s === 'back' ? [194, 244] : s === 'house' ? [128, 212] : f.st ? [0, 256] : null; return d && u + 0.7 > -f.hw + cw * (j + d[0] / 256) && u - 0.7 < -f.hw + cw * (j + d[1] / 256); }); if (at(lx)) continue; } const q = Pt(lx, 0, 0.18), col = addCollider({ x: q[0], z: q[2], hw: 0.43, hd: 0.18, rot: Math.atan2(f.s, f.c), y0: g1 - 0.3, y1: g1 + 0.76, mat: 'metal' }); this.cc.cols.push(col); (this.cc.low ||= []).push([col, () => unit(bx, lx, y)]); continue; } unit(bx, lx, y); }
    // 店の看板の箱とテント
    const cells = B.shopCells || [], n = cells.length, W = B.hw * 2, ang = Math.atan2(B.s, B.c); if (!n || W < 1.8) return; const Pt = (lx, y, lz) => [B.x + lx * B.c - lz * B.s, y, B.z + lx * B.s + lz * B.c], bx = (w, h, d, lx, y, lz, c) => { const q = Pt(lx, y, lz); pb.box(w, h, d, q[0], q[1], q[2], c, -ang); };
    this.fs_ = B.s; this.fc_ = B.c;
    for (let k = 0; k < n; k++) {
      const sh = SHOPS[cells[k]], cw = W / n, lx = -B.hw + cw * (k + 0.5); if (!sh.name) continue;
      const cu = cells[k] % SHOP_COLS, cr = cells[k] / SHOP_COLS | 0, z = 0.28, h = 0.74, y1 = y0 + gfl - 0.06, a = cw / 2 - 0.12;
      this.fascia(fb, Pt, bx, cells[k], lx, y1 - h / 2, z, Math.min(a * 2, 7), h);
      this.front(sh, cells[k], Pt, bx, pb, sb, lx - cw / 2, cw, y0, gfl);
      if (sh.type === 'open' || (sh.type === 'noren' && R() < 0.4) || (sh.type === 'glass' && R() < 0.35)) { // 日よけのテント
        const c1 = new THREE.Color(sh.bg).multiplyScalar(0.9).getHex(), m = Math.max(3, Math.round(cw / 0.7)), yA = y1 - h - 0.05, yB = yA - 0.5, zA = 0.02, zB = 1.25;
        for (let j = 0; j < m; j++) { const xa = lx - cw / 2 + 0.15 + (cw - 0.3) * j / m, xb = lx - cw / 2 + 0.15 + (cw - 0.3) * (j + 1) / m, cl = sh.type === 'open' && j % 2 ? 0xeeeadd : c1; const P1 = Pt(xa, yB, zB), P2 = Pt(xb, yB, zB), P3 = Pt(xb, yA, zA), P4 = Pt(xa, yA, zA); pb.quad(P1, P2, P3, P4, cl); pb.quad(P4, P3, P2, P1, cl); const Q1 = Pt(xa, yB - 0.2, zB), Q2 = Pt(xb, yB - 0.2, zB); pb.quad(Q1, Q2, P2, P1, cl); pb.quad(P1, P2, Q2, Q1, cl); }
      }
    }
  }
  /** 建物の足もと: 入口の段、巾木、柱の根もと、角の役物、雨どいと雨水ます、犬走り、排水のふた、メーター */
  footing(ch, B, y0, top, gfl, pb, R) {
    this.pb_ = pb;
    const wb = this.wb, sk = B.skin, { style } = B, wall = _tc.set(B.tint).multiply(WALLC[style]).getHex(), tone = k => _tc.set(wall).multiplyScalar(k).getHex();
    const stone = B.house ? 2 : style === 0 || style === 6 || (B.id % 5) < 3 ? 5 : 2, base = stone === 5 ? [0x4a4744, 0x6b625c, 0x8d8780, 0x37383b][B.id % 4] : 0x8d8a82, hb = B.house ? 0.34 : 0.3 + (B.id % 3) * 0.09;
    let spouts = 0;
    for (const f of B.faces) {
      const hw = f.hw, W = hw * 2; if (W < 0.9) continue; const ang = Math.atan2(f.s, f.c), Pt = (lx, y, lz) => [f.x + lx * f.c - lz * f.s, y, f.z + lx * f.s + lz * f.c];
      const bx = (w, h, d, lx, y, lz, c) => { const q = Pt(lx, y, lz); pb.box(w, h, d, q[0], q[1], q[2], c, -ang); };
      const bw = (w, h, d, lx, y, lz, c, k = sk) => { const q = Pt(lx, y, lz), n = wb.uv.length; wb.box(w, h, d, q[0], q[1], q[2], c, -ang); for (let i = n; i < wb.uv.length; i += 2) wb.uv[i] = k; };
      const G = lx => { const q = Pt(lx, 0, 0.3); return groundY(q[0], q[2]); }, street = f.front || f.st; if (waterEdge(f.x, f.z) > -1.2) continue; const gl = G(-hw), gr = G(hw), lo = Math.min(gl, gr, y0) - 0.12;
      if (street) { // 店や玄関のならぶ面: 柱の根もとと、入口の段
        const cells = f.front && B.shopCells && B.shopCells.length ? B.shopCells : null, n = cells ? cells.length : Math.max(1, Math.round(W / 5.2)), cw = W / n;
        for (let k = 0; k <= n; k++) { const lx = -hw + cw * k, e = k === 0 ? 0.13 : k === n ? -0.13 : 0; if (style !== 4) { const dz = e ? 0.3 : 0; bw(0.26, gfl + 0.1, 0.09 + dz, lx + e, y0 + gfl / 2, 0.03 - dz / 2, tone(0.92)); bw(0.31, hb + y0 - lo, 0.13 + dz, lx + e, (lo + y0 + hb) / 2, 0.04 - dz / 2, base, stone); } } // 角の柱は奥行きをつけ、となりの面の柱とひとつながりにする
        for (let k = 0; k < n; k++) {
          const lx = -hw + cw * (k + 0.5), g = G(lx), dh = y0 - g, w = cw - 0.36; if (w < 0.7 || !f.front && f.cells && f.cells[k] < 0) continue;
          bw(w, 0.045, 0.3, lx, y0 + 0.005, 0.12, stone === 5 ? 0x8f8b86 : 0x9a978f, stone); bw(w * 0.96, 0.02, 0.035, lx, y0 + 0.035, 0.02, 0xc9ccce, 6); { const q = Pt(lx, 0, 0.12); ch.cols.push(addCollider({ x: q[0], z: q[2], hw: w / 2, hd: 0.15, rot: ang, y0: lo - 0.5, y1: y0 + 0.028, mat: 'stone', thin: true })); } // 敷居と、ステンレスのレール
          if (dh > 0.07) { const m = Math.min(7, Math.ceil(dh / 0.17)), rise = dh / m; { const q = Pt(lx, 0, 0); (ch.steps ||= []).push({ k: 'step', x: q[0], z: q[2], y: y0, nx: -f.s, nz: f.c, w: w - 0.1, step: 0.42 + (m - 1) * 0.3 }); } for (let i = 0; i < m; i++) { const y1 = y0 - rise * i - 0.01, dp = 0.42 + i * 0.3, q = Pt(lx, 0, dp / 2); bw(w - 0.1, y1 - lo, dp, lx, (y1 + lo) / 2, dp / 2, 0xa29f97, 2); bw(w - 0.1, 0.03, 0.035, lx, y1 - 0.02, dp - 0.0165, 0x6f6c66, 2); ch.cols.push(addCollider({ x: q[0], z: q[2], hw: w / 2 - 0.048, hd: dp / 2 + 0.003, rot: ang, y0: lo - 0.5, y1, mat: 'stone', thin: true })); } }
        }
        if (W > 3 && R() < 0.55) { const lx = (R() - 0.5) * (W - 1.6), q = Pt(lx, 0, 0.75), y = groundY(q[0], q[2]); if (!this.lane(q[0], q[2], 0.4) && y0 - G(lx) < 0.07) { bx(0.62, 0.02, 0.3, lx, y - 0.002, 0.75, 0x2a2b2c); for (let i = 0; i < 9; i++) bw(0.018, 0.02, 0.28, lx - 0.28 + i * 0.07, y + 0.003, 0.75, 0xa9adb0, 6); for (const e of [-1, 1]) bw(0.62, 0.02, 0.02, lx, y + 0.003, 0.75 + e * 0.14, 0xa9adb0, 6); } } // 側溝のふた
      } else {
        { // 上り坂の側では、地面の線に沿って巾木をせり上げる
          const n = Math.max(1, Math.ceil(W / 0.9)), T = lx => Math.max(y0 + hb, G(lx) + hb); for (let k = 0; k < n; k++) { const a = -hw - (k ? 0 : 0.045) + (k ? W * k / n : 0), b = k === n - 1 ? hw + 0.045 : -hw + W * (k + 1) / n, ta = T(a), tb = T(b); if (ta < y0 + hb + 0.03 && tb < y0 + hb + 0.03) continue; const z = 0.052, uv = [stone, 0, stone, 1]; wb.quad(Pt(a, y0 + hb - 0.02, z), Pt(b, y0 + hb - 0.02, z), Pt(b, tb, z), Pt(a, ta, z), base, uv); wb.quad(Pt(a, ta, z), Pt(b, tb, z), Pt(b, tb + 0.015, -0.01), Pt(a, ta + 0.015, -0.01), base, uv); if (k === 0) wb.quad(Pt(a, y0 + hb - 0.02, -0.02), Pt(a, y0 + hb - 0.02, z), Pt(a, ta, z), Pt(a, ta, -0.02), base, uv); if (k === n - 1) wb.quad(Pt(b, y0 + hb - 0.02, z), Pt(b, y0 + hb - 0.02, -0.02), Pt(b, tb, -0.02), Pt(b, tb, z), base, uv); } }
        { let a = -hw - 0.01; const cs = W < 1.6 ? [] : f.cells || [], cw = W / (cs.length || 1), put = b => { if (b - a > 0.05) bw(b - a, y0 + hb - lo, 0.07, (a + b) / 2, (lo + y0 + hb) / 2, 0.015, base, stone); }; // 巾木（裏口のドアの所は、とぎれて段になる）
          cs.forEach((c, k) => { if (c < 0) return; const d = SHOPS[c].cat === 'back' ? [194, 244] : SHOPS[c].cat === 'house' ? [128, 212] : null; if (!d) return; const p = -hw + cw * (k + d[0] / 256), q = -hw + cw * (k + d[1] / 256), m = (p + q) / 2, w = q - p; put(p); a = q; const y1 = y0 + 0.01, dp = 0.42; if (y1 - lo > 0.06) { const dh = y1 - G(m), nS = Math.max(1, Math.min(7, Math.ceil((dh - 0.03) / 0.18))), rise = dh / nS; if (dh > 0.07) { const q = Pt(m, 0, 0); (ch.steps ||= []).push({ k: 'step', x: q[0], z: q[2], y: y1, nx: -f.s, nz: f.c, w: w + 0.2, step: dp + (nS - 1) * 0.28 }); }
            for (let i = 0; i < nS; i++) { const Y = y1 - rise * i, D = dp + i * 0.28, Q = Pt(m, 0, D / 2); bw(w + 0.24, Y - lo, D, m, (Y + lo) / 2, D / 2, 0x9d9a91, 2); ch.cols.push(addCollider({ x: Q[0], z: Q[2], hw: w / 2 + 0.12, hd: D / 2, rot: ang, y0: lo - 0.5, y1: Y, mat: 'stone', thin: true })); }
            if (nS > 3) for (const e of [-1, 1]) { const D = dp + (nS - 1) * 0.28, X = m + e * (w / 2 + 0.1); for (const [z, y] of [[0.3, y1], [D - 0.1, y1 - rise * (nS - 1)]]) bx(0.035, 0.85, 0.035, X, y + 0.42, z, 0x8a8f92); const p = Pt(X, y1 + 0.85, 0.3), q = Pt(X, y1 - rise * (nS - 1) + 0.85, D - 0.1), L = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); pb.box(0.04, 0.04, L, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, 0x9a9fa2, Math.atan2(q[0] - p[0], q[2] - p[2]), Math.asin((p[1] - q[1]) / L)); } } bx(w * 1.15, 0.05, 0.5, m, y0 + gfl * 0.71, 0.24, 0x7f8486); });
          put(hw + 0.01);
          cs.forEach((c, k) => { if (c < 0 || SHOPS[c].cat !== 'back' || cw < 2.6 || hash2(B.id + k, f.hw, 3) > 0.7) return; const x = -hw + cw * (k + 46 / 256), g = G(x), Y = g + 0.4, z = 0.34; if (y0 + gfl < Y + 0.5 || this.lane(...[Pt(x, 0, 0.6)].flatMap(q => [q[0], q[2]]), 0.2)) return; // 室外機
            { const q = Pt(x, 0, 0); const o = Pt(x, 0, z), col = addCollider({ x: o[0], z: o[2], hw: 0.41, hd: 0.16, rot: ang, y0: g - 0.3, y1: Y + 0.31, mat: 'metal', thin: true }); ch.cols.push(col); (ch.acs ||= []).push([q[0], g, q[2], -ang, col]); } }); }
        if (B.house) for (let k = 0, n = Math.floor(W / 2.2); k < n; k++) bx(0.34, 0.12, 0.03, -hw + (k + 0.5) * W / n, y0 + 0.14, 0.05, 0x3a3a38); // 床下の換気口
        { const n = Math.max(1, Math.ceil(W / 4)), P = (lx, lz) => { const q = Pt(lx, 0, lz); q[1] = groundY(q[0], q[2]) + 0.016; return q; }; for (let k = 0; k < n; k++) { const a = -hw + W * k / n, b = -hw + W * (k + 1) / n, A = P(a, 0.42), E = P(b, 0.42); let er = 0; for (const z of [0.42, 0.05]) { const y0 = P(a, z)[1], y1 = P(b, z)[1]; for (const u of [0.25, 0.5, 0.75]) er = Math.max(er, Math.abs(P(a + (b - a) * u, z)[1] - y0 - (y1 - y0) * u)); } const m = er > 0.012 ? Math.min(16, Math.ceil((b - a) / 0.25)) : 1; // 地面が曲がる所だけ細かく分けて、浮かせない
          if (m === 1) pb.quad(A, E, P(b, 0), P(a, 0), 0x9b978d); else for (let j = 0; j < m; j++) { const p = a + (b - a) * j / m, q = a + (b - a) * (j + 1) / m; pb.quad(P(p, 0.42), P(q, 0.42), P(q, 0), P(p, 0), 0x9b978d); } } } // 犬走り
        if (W > 2.2 && spouts < 2 && style !== 0) { // 雨どい → 雨水ます
          spouts++; const lx = hw - 0.22, g = G(lx), c = style === 4 || B.house ? 0x7a746a : tone(0.8), h = top - g - 0.12, q = Pt(lx, g + 0.12 + h / 2, 0.09); pb.cyl(0.042, 0.042, h, q[0], q[1], q[2], c, 8); for (let y = g + 0.6; y < Math.min(top, g + 30); y += 2.7) bx(0.13, 0.03, 0.12, lx, y, 0.06, 0x8b8f91);
          let lo = 1e9, hi = -1e9; for (const [u, v] of [[-0.18, 0.12], [0.18, 0.12], [-0.18, 0.48], [0.18, 0.48]]) { const e = Pt(lx + u, 0, v), y = groundY(e[0], e[2]); lo = Math.min(lo, y); hi = Math.max(hi, y); }
          if (hi - lo < 0.022) bx(0.085, 0.085, 0.13, lx, g + 0.12, 0.105, c), bx(0.36, 0.03, 0.36, lx, g + 0.004, 0.3, 0x8b8880), bx(0.26, 0.012, 0.26, lx, g + 0.016, 0.3, 0x6c6a65); // 急な斜面では、ますを置かない
        }
        if (!B.house && !B.stair_ && B.floors > 2 && B.floors < 11 && W > 6.4 && hash2(B.id, 5, 81) < 0.28) this.stairs(ch, B, f, Pt, bx, y0, top, gfl, hw);
        if (W > 3 && B.floors < 12 && R() < 0.6) { const lx = -hw + 0.7 + R() * (W - 1.8), g = G(lx); bx(0.24, 0.3, 0.17, lx, g + 0.55, 0.13, 0xd2d2ca); bx(0.13, 0.07, 0.01, lx, g + 0.6, 0.22, 0x2c3032); for (const e of [-1, 1]) bx(0.03, 0.42, 0.03, lx + e * 0.08, g + 0.2, 0.12, 0xb9b6a6); bx(0.19, 0.27, 0.12, lx + 0.45, g + 1.75, 0.09, 0xc4c6c2); const q = Pt(lx + 0.45, g + 1.8, 0.16); pb.cyl(0.07, 0.07, 0.05, q[0], q[1], q[2], 0x9fb0b4, 10); bx(0.03, Math.max(0.2, Math.min(top - g - 2, 3)), 0.03, lx + 0.45, g + 1.9 + Math.max(0.2, Math.min(top - g - 2, 3)) / 2, 0.05, 0x77776f); } // ガスと電気のメーター
      }
      if (sk <= 1 && W > 2 && style !== 0) for (const e of [-1, 1]) bw(0.12, top - y0 - (street ? gfl : hb), 0.03, e * (hw - 0.055), (top + y0 + (street ? gfl : hb)) / 2, 0.006, tone(0.86)); // 角の役物
    }
  }
  /** 外付けの鉄骨の非常階段: 踊り場・斜めのけた・段・手すり・各階の扉 */
  stairs(ch, B, f, Pt, bx, y0, top, gfl, hw) {
    const nf = B.floors - 1, fh = (top - y0 - gfl) / nf, L = 3.1, D = 1.7, cx = -hw + 0.5 + L / 2 + 0.7; if (!(fh > 2.4 && fh < 4.4)) return;
    for (const lx of [cx - 2.4, cx, cx + 2.4]) for (const z of [0.6, 1.3, D + 0.5]) { const q = Pt(lx, 0, z); if (this.inBuilding(q[0], q[2], 0.1) || this.lane(q[0], q[2], 0.5) || waterEdge(q[0], q[2]) > -1) return; } B.stair_ = 1;
    const c = [0x8a8f91, 0x6d5a4c, 0x4f6a5e, 0xb9bcb8][B.id % 4], ang = Math.atan2(f.s, f.c), pb = this.pb_, gq = Pt(cx, 0, 1), g = groundY(gq[0], gq[2]); let ya = g + 0.02;
    const tilt = (x0, y0_, x1, y1, z, h, d, col) => { const l = Math.hypot(x1 - x0, y1 - y0_), q = Pt((x0 + x1) / 2, (y0_ + y1) / 2, z); pb.box(l, h, d, q[0], q[1], q[2], col, -ang, 0, Math.atan2(y1 - y0_, x1 - x0)); };
    for (let k = 1; k <= nf; k++) { const yb = y0 + gfl + (k - 1) * fh, e = k % 2 ? 1 : -1, z = k % 2 ? 1.28 : 0.55, a = cx - e * L / 2, b = cx + e * L / 2, n = Math.min(16, Math.round((yb - ya) / 0.21));
      for (const s of [-0.34, 0.34]) { tilt(a, ya, b, yb, z + s, 0.2, 0.035, c); tilt(a, ya + 0.95, b, yb + 0.95, z + s, 0.035, 0.035, c); for (const t of [0.12, 0.5, 0.88]) bx(0.025, 0.95, 0.025, a + (b - a) * t, ya + (yb - ya) * t + 0.48, z + s, c); }
      for (let i = 1; i < n; i++) bx(L / n + 0.03, 0.025, 0.66, a + (b - a) * i / n, ya + (yb - ya) * i / n, z, 0x7f8385);
      const px = b + e * 0.5; bx(1.0, 0.05, D, px, yb - 0.03, D / 2 + 0.04, 0x7f8385); bx(1.0, 0.14, 0.05, px, yb - 0.1, D, c); bx(0.05, 0.14, D, b + e, yb - 0.1, D / 2, c); for (const h of [0.5, 1.05]) { bx(1.0, 0.035, 0.035, px, yb + h, D, c); bx(0.035, 0.035, D, b + e, yb + h, D / 2, c); } for (let j = 0; j < 5; j++) bx(0.018, 1.05, 0.018, b + e, yb + 0.52, 0.2 + j * 0.34, c);
      bx(0.82, 2.0, 0.05, px, yb + 1.0, 0.035, 0x9aa09f); bx(0.9, 0.05, 0.09, px, yb + 2.04, 0.05, 0x6f7476); bx(0.035, 0.1, 0.06, px - e * 0.3, yb + 0.98, 0.08, 0xd0d3d4); ya = yb; }
    const yt = y0 + gfl + (nf - 1) * fh; for (const e of [-1, 1]) for (const z of [0.14, D]) bx(0.09, yt - g + 0.2, 0.09, cx + e * (L / 2 + 0.98), (yt + g) / 2, z, c);
    const m = Pt(cx, 0, D / 2 + 0.05); ch.cols.push(addCollider({ x: m[0], z: m[2], hw: L / 2 + 1, hd: D / 2, rot: ang, y0: g - 0.5, y1: yt, mat: 'metal' }));
  }
  /** 窓まわりの立体: 窓台、ひさし、枠、室外機、花台 */
  windows(B, f, W, hw, yb, fh, near, bw, bx, tone, t) {
    const s = B.style, n = Math.max(1, Math.round(W / (s === 4 ? 2.4 : 3.2))), bw_ = W / n, u0 = Math.round((B.uoff - B.skin * 100) * 8), H = (k, i, q) => hash2(B.id + k * 7.3, i * 3.1 + f.hw, q);
    for (let k = 1; k < near; k++) {
      const y = yb + (k - 1) * fh, fy = q => y + (1 - q / 128) * fh;
      if (s === 1) { bx(W - 0.1, 0.05, 0.16, 0, fy(91), 0.07, 0xb9bcbc); bw(W, 0.34, 0.12, 0, fy(12), 0.05, tone(1.02)); continue; }
      if (s !== 3 && s !== 5 && s !== 6) continue; const grp = (k - 1) % 4, nf = Math.min(4, B.floors - 1 - (k - 1 - grp)), row = nf - 1 - grp;
      for (let i = 0; i < n; i++) {
        const X = q => -hw + (i + q / 256) * bw_;
        if (s === 5) { bw(154 / 256 * bw_, 0.07, 0.42, X(123), fy(15), 0.2, tone(0.95), 2); bx(146 / 256 * bw_, 0.05, 0.13, X(123), fy(101), 0.06, 0xb4b7b6); if (H(k, i, 5) < 0.3) { for (const q of [0.25, 0.42, 0.59]) bx(140 / 256 * bw_, 0.025, 0.025, X(123), fy(101) + q, 0.34, 0x55595c); for (const e of [-1, 0, 1]) bx(0.03, 0.62, 0.34, X(123 + e * 69), fy(101) + 0.31, 0.17, 0x55595c); if (H(k, i, 6) < 0.5) for (let q = 0; q < 3; q++) bx(0.2, 0.16, 0.18, X(80 + q * 42), fy(101) + 0.12, 0.2, [0xa8583a, 0x4c7a3a, 0xd9d4c4][q]); } }
        else if (s === 6) { bw(128 / 256 * bw_, 0.14, 0.22, X(128), fy(108), 0.1, tone(1.15)); bw(0.2, 0.34, 0.2, X(128), fy(4), 0.08, tone(1.2)); }
        else { const w = this.T.win3[row * 8 + (u0 + i) % 8] || 96, a = Math.abs(w), sg = w < 0; if (sg) { const c = 0x6f7374; bx((a + 14) / 256 * bw_, 0.05, 0.2, X(20 + a / 2), fy(20), 0.1, c); bx((a + 14) / 256 * bw_, 0.05, 0.2, X(20 + a / 2), fy(97), 0.1, c); for (const e of [-1, 1]) bx(0.05, 76 / 128 * fh, 0.2, X(20 + a / 2 + e * (a + 14) / 2), fy(58), 0.1, c); } else { bx((a + 16) / 256 * bw_, 0.06, 0.15, X(20 + a / 2), fy(94), 0.07, 0xb0b1ac); if (H(k, 1, 7) < 0.5) bw((a + 20) / 256 * bw_, 0.06, 0.32, X(20 + a / 2), fy(19), 0.15, tone(0.95), 2); } }
      }
    }
  }
  /** 近くの明かりを、近い順に n 個 */
  lampsNear(x, z, n, out) {
    out.length = 0; const cx = Math.floor(x / CH), cz = Math.floor(z / CH);
    for (const ch of this.chunks.values()) { if (!ch.lamps || Math.abs(ch.cx - cx) > 1 || Math.abs(ch.cz - cz) > 1) continue; for (const l of ch.lamps) { const d = (l[0] - x) ** 2 + (l[2] - z) ** 2; if (d < 1600) out.push([d, l]); } }
    out.sort((a, b) => a[0] - b[0]); if (out.length > n) out.length = n; return out;
  }
  shopProps(B, y0, R, props, Pt) {
    const p = B.p, f = B.front, hd = B.hd, hw = B.hw;
    const put = (type, lx, off, rot = 0) => { const q = Pt(lx, 0, (hd + off) * f); props.push({ type, x: q[0], z: q[2], rot: Math.atan2(B.s, B.c) + rot + (f > 0 ? 0 : Math.PI) }); };
    const shop = SHOPS[B.shop], cat = shop.cat;
    const rx = () => (R() - 0.5) * hw * 1.6;
    if (R() < p.vend) put('vending', rx(), 0.5);
    if (R() < p.pots) { const n = 1 + (R() * 4 | 0); for (let i = 0; i < n; i++) put(R() < 0.7 ? 'pot' : 'planter', rx(), 0.35, R() * 6); }
    if (R() < p.bikes) put('bike', rx(), 0.8, Math.PI / 2 + (R() - 0.5) * 0.4);
    if (cat === 'izakaya' || cat === 'yakitori' || cat === 'ramen' || cat === 'snack' || cat === 'bar') { if (R() < 0.7) put('beercrate', rx(), 0.5); if (R() < 0.4) put('asign', rx(), 1.1); if (R() < 0.3) put('chochin', rx(), 0.6); if (R() < 0.25) put('stool', rx(), 0.9); }
    else if (cat === 'conbini' || cat === 'drug') { if (R() < 0.8) put('trashcan', hw * 0.7, 0.5); if (R() < 0.5) put('nobori', -hw * 0.7, 0.7); if (R() < 0.3) put('gacha', rx(), 0.45); }
    else if (cat === 'yaoya' || cat === 'niku' || cat === 'rice' || cat === 'tofu') { for (let i = 0; i < 3; i++) if (R() < 0.7) put('crate', rx(), 0.7, R()); if (R() < 0.4) put('cardboard', rx(), 0.6, R()); }
    else if (cat === 'fish' || cat === 'sushi') { for (let i = 0; i < 3; i++) if (R() < 0.6) put('fishbox', rx(), 0.7, R()); }
    else if (cat === 'usedbook' || cat === 'book') { if (R() < 0.8) put('bookwagon', rx(), 0.8); if (R() < 0.3) put('cardboard', rx(), 0.6); }
    else if (cat === 'denki' || cat === 'hobby' || cat === 'game') { if (R() < 0.6) put('gacha', rx(), 0.45); if (R() < 0.5) put('cardboard', rx(), 0.7, R()); if (R() < 0.4) put('nobori', rx(), 0.7); }
    else if (cat === 'tonya' || cat === 'fabric' || cat === 'dogu' || cat === 'ware') { for (let i = 0; i < 3; i++) if (R() < 0.5) put('cardboard', rx(), 0.7, R()); if (R() < 0.3) put('drum', rx(), 0.7); }
    else if (cat === 'cafe' || cat === 'kissaten' || cat === 'bakery' || cat === 'fashion' || cat === 'flower' || cat === 'crepe') { if (R() < 0.5) put('asign', rx(), 1.0); if (R() < 0.5) put('planter', rx(), 0.4); if (cat === 'flower') for (let i = 0; i < 4; i++) put('pot', rx(), 0.6, R()); }
    else if (cat === 'wagashi' || cat === 'senbei' || cat === 'ningyo' || cat === 'kimono' || cat === 'ryokan') { if (R() < 0.4) put('maneki', rx(), 0.4); if (R() < 0.3) put('daruma', rx(), 0.4); if (R() < 0.3) put('barrel', rx(), 0.6); }
    else if (cat === 'sento') { put('bike', rx(), 0.8, Math.PI / 2); put('bike', rx(), 0.8, Math.PI / 2); }
    else if (cat === 'back' || cat === 'office' || cat === 'mansion') { if (R() < 0.12) put('cone', rx(), 0.8); if (R() < 0.1) put('trashbag', rx(), 0.5); }
    // 裏口: ビールケースや段ボール
    if (R() < 0.25 && p.shop > 0.5) { const q = Pt(rx(), 0, -(hd + 0.5) * f); props.push({ type: R() < 0.5 ? 'beercrate' : 'cardboard', x: q[0], z: q[2], rot: R() * 6 }); }
  }

  decorate(ch, pb, gb, props, parked, R) {
    const x0 = ch.x0, z0 = ch.z0, x1 = x0 + CH, z1 = z0 + CH, P = {};
    const inC = (x, z) => x >= x0 && x < x1 && z >= z0 && z < z1;
    const col = (x, z, r, y, h, mat) => ch.cols.push(addCollider({ x, z, hw: r, hd: 0, round: true, y0: y - 1, y1: y + h, mat, thin: true }));
    const fence = (x, z, hw, hd, ry, y, h, mat = 'metal') => ch.cols.push(addCollider({ x, z, hw, hd, rot: -ry, y0: y - 1, y1: y + h, mat, thin: true, fence: true }));
    const lane = this.lane, way = (x, z, r) => this.way(x, z, r);
    /** 柵をひと続き。人の通る所では切れ目をあける。kind 0=白いパイプの柵 1=金網やたて格子 2=生け垣 3=塀 */
    const rail = (cx, cz, dx, dz, L, kind, chk) => {
      const n = Math.max(1, Math.round(L / 0.5)), a = -Math.atan2(dz, dx), at = i => (i / n - 0.5) * L; let s = -1;
      const put = (i, j) => { const l = at(j) - at(i); if (l < (kind ? 0.9 : 1.4)) return; const m = (at(i) + at(j)) / 2, x = cx + dx * m, z = cz + dz * m, y = groundY(x, z);
        if (kind === 0) { fence(x, z, l / 2, 0.05, a, y, 0.81); for (const h of [0.78, 0.5, 0.24]) pb.box(l, h > 0.7 ? 0.06 : 0.035, h > 0.7 ? 0.06 : 0.035, x, y + h, z, 0xe4e4df, a); }
        else if (kind === 1) { fence(x, z, l / 2, 0.04, a, y, 1.15); for (const h of [1.12, 0.16]) pb.box(l, 0.05, 0.05, x, y + h, z, 0x5c6660, a); for (let u = -l / 2 + 0.06; u < l / 2; u += 0.13) pb.box(0.018, 0.96, 0.018, x + dx * u, y + 0.64, z + dz * u, 0x5c6660, a); }
        else if (kind === 3) { fence(x, z, l / 2, 0.08, a, y, 1.35, 'stone'); const o = 0.4; for (let u = -l / 2, k = 0; u < l / 2 - 0.02; u += o, k++) for (let q = 0; q < 7; q++) { const w = Math.min(o, l / 2 - u), t = 0.86 + hash2(k + x, q + z, 7) * 0.2; pb.box(w - 0.008, 0.192, 0.13, x + dx * (u + w / 2), y + q * 0.2 + 0.05, z + dz * (u + w / 2), _cb.setRGB(0.5 * t, 0.49 * t, 0.46 * t).getHex(), a); } pb.box(l, 0.07, 0.19, x, y + 1.38, z, 0x9b988f, a); }
        const N = kind === 3 ? 0 : Math.max(1, Math.round(l / 2.4)); if (kind < 2) for (let q = 0; q <= N; q++) { const u = (q / N - 0.5) * (l - 0.05), qx = x + dx * u, qz = z + dz * u; pb.box(0.06, kind ? 1.4 : 0.92, 0.06, qx, groundY(qx, qz) + (kind ? 0.5 : 0.34), qz, kind ? 0x4c5650 : 0xe4e4df, a); } };
      for (let i = 0; i <= n; i++) { const x = cx + dx * at(i), z = cz + dz * at(i), ok = i < n && !way(x + dx * 0.25, z + dz * 0.25, 0.5) && (!chk || chk(x, z)); if (ok && s < 0) s = i; if (!ok && s >= 0) { put(s, i); s = -1; } }
    };
    const tree = (x, z, kind, sc = 1, y = groundY(x, z)) => { if (isWater(x, z) || lane(x, z, 0.35) || way(x, z, 0.35) || siteAt(x, z, 1.5) || CLEAR.some(c => Math.hypot(x - c[0], z - c[1]) < c[2])) return; { const q = {}; roadNear(x, z, q); if (q.o && q.d < q.o.half + 0.35) return; streetNear(x, z, q, 4); if (q.i >= 0 && q.e < -0.4) return; } if (this.inBuilding(x, z) || this.nearWall(ch, x, z) || onTrack(this.railIdx, x, z, kind === 'bush' ? 2.4 : 3.2)) return; // 車の通るところと、建物の中には植えない
     
      col(x, z, kind === 'bush' ? 0.36 : 0.22 * sc, y, kind === 'bush' ? 0.8 : 3, 'wood');
      ch.trees.push({ x, y, z, kind, sc }); };
    ch.trees = [];
    this.treeFn = tree;
    if (TWIN) { // 実測の街路樹・植え込み・街灯
      for (const [x, z, , h, w] of twinTrees()) if (inC(x, z)) { const y = groundY(x, z); col(x, z, 0.16, y, 3, 'wood'); ch.trees.push({ x, y, z, kind: 'tree', sc: Math.max(0.55, Math.min(1.7, h / 7.2)) }); }
      for (const q of twinHedges()) { const h = q[q.length - 1], n = q.length - 1; let x = 0, z = 0, a = 0; for (let i = 0; i < n; i++) { x += q[i][0] / n; z += q[i][2] / n; const e = q[(i + 1) % n]; a += q[i][0] * e[2] - e[0] * q[i][2]; } a = Math.abs(a / 2); if (a < 0.15 || !inC(x, z)) continue; const m = Math.min(20, Math.max(1, Math.round(a / 0.3))); for (let k = 0; k < m; k++) { let u = 1, s = 0; const p = [0, 0]; for (let i = 0; i < n; i++) { const w = hash2(x * 10 + k, i, 17) + 0.02; p[0] += q[i][0] * w; p[1] += q[i][2] * w; s += w; } p[0] /= s; p[1] /= s; ch.trees.push({ x: p[0], y: groundY(p[0], p[1]), z: p[1], kind: 'bush', sc: Math.max(0.09, Math.min(0.9, h) * 0.18) }); } }
      for (const [x, z, y] of twinLamps()) if (inC(x, z)) (ch.lamps ||= []).push([x, y - 0.1, z, 0xffe2b8, 1]);
    }
    for (const t of LM_TREES) if (inC(t.x, t.z)) tree(t.x, t.z, { pine: 'pine', willow: 'willow', cedar: 'cedar' }[t.kind] || 'tree', t.h / (t.kind === 'cedar' ? 5.2 : 6.4), t.y);
    // 幹線道路: 並木と街灯、ガードレール
    const seen = new Set();
    for (const r of ROADS) {
      const path = r.path, p = path.p; let s0 = -1, s1 = -1;
      for (let i = 0; i < p.length; i++) if (p[i][0] > x0 - 40 && p[i][0] < x1 + 40 && p[i][1] > z0 - 40 && p[i][1] < z1 + 40) { if (s0 < 0) s0 = path.cum[i]; s1 = path.cum[i]; }
      if (s0 < 0) continue;
      const prof = PROFILES[districtAt((x0 + x1) / 2, (z0 + z1) / 2).profile] || PROFILES.mixed;
      const kind = r.id === 'omotesando' ? 'keyaki' : (r.id === 'chuo' && prof.id === 'luxury') ? 'willow' : (r.id === 'gaiennishi' || r.id === 'aoyama') ? 'ginkgo' : 'tree';
      const step = 13, pt_ = r.walk > 2 ? Math.max(prof.tree, 0.82) : prof.tree * 0.5;
      const avenue = (x, z, P, side, k) => { // 街路樹 1 本: 植えますの縁石、土、足もとの低い植え込み
        const n = ch.trees.length, X = x, Z = z, sc = (kind === 'keyaki' ? 1.7 : 1) * (0.86 + hash2(k, side, 31) * 0.22); for (const u of [0, 1.7, -1.7, 2.8, -2.8]) { x = X + P.dx * u; z = Z + P.dz * u; tree(x, z, kind, sc); if (ch.trees.length > n) break; } if (ch.trees.length === n || r.walk < 2.4) return; const y = groundY(x, z), a = -Math.atan2(P.dz, P.dx), L = 1.5, W = 1.0, at = (u, v) => [x + P.dx * u - P.dz * v, z + P.dz * u + P.dx * v];
        pb.box(L - 0.1, 0.05, W - 0.1, x, y + 0.028, z, 0x5b4a38, a); for (const e of [-1, 1]) { const p = at(0, e * W / 2), q = at(e * L / 2, 0); pb.box(L + 0.1, 0.1, 0.1, p[0], y + 0.045, p[1], 0xa5a298, a); pb.box(0.1, 0.1, W - 0.1, q[0], y + 0.045, q[1], 0x9c998f, a); }
        if (hash2(k, side, 32) < 0.55) for (const e of [-1, 1]) { const p = at(e * 0.52, 0); tree(p[0], p[1], 'bush', 0.15 + hash2(k, e, 33) * 0.04); } };
      for (let s = Math.ceil((s0 - 30) / step) * step; s <= s1 + 30; s += step) {
        if (s < 0 || s > path.len) continue;
        pathAt(path, s, P); const k = Math.round(s / step);
        for (const side of [-1, 1]) {
          const o = r.half + 1.0, x = P.x - P.dz * o * side, z = P.z + P.dx * o * side;
          if (!inC(x, z)) continue;
          if (waterEdge(x, z) > -1 || lane(x, z, 0.3, r) || lane(x + P.dx * 4.5, z + P.dz * 4.5, 0, r) || lane(x - P.dx * 4.5, z - P.dz * 4.5, 0, r)) continue; // 橋の上の欄干は water.js。ほかの車道の上にも置かない
          // 交差点の近くには置かない
          let nearX = false; if (r.cross) for (const c of r.cross) if (Math.abs(c.s - s) < (c.c.solo ? 9 + (c.c.g ? c.c.g.half : 0) : 16)) { nearX = true; break; }
          if (nearX || SITES.length && [-5, 0, 5].some(u => siteAt(x + P.dx * u, z + P.dz * u, 0.5))) continue;
          const y = groundY(x, z); { const x2 = x + P.dx * step / 2, z2 = z + P.dz * step / 2; roadNear(x2, z2, _g); if (inC(x2, z2) && hash2(k, side, r.idx + 7) < pt_ * 0.9 && _g.o === r && !(r.cross || []).some(c => Math.abs(c.s - s - step / 2) < (c.c.solo ? 9 + (c.c.g ? c.c.g.half : 0) : 16))) avenue(x2, z2, P, side, k + 500); }
          if (k % 2 === 0) { if (hash2(k, side, r.idx) < pt_) avenue(x, z, P, side, k); }
          else if (!way(x, z, 0.25)) { // 街灯
            col(x, z, 0.12, y, 6, 'metal'); pb.cyl(0.07, 0.1, 6.4, x, y + 3.2, z, 0x6a6e70, 6); pb.box(0.12, 0.12, 1.6, x + P.dz * 0.7 * side, y + 6.3, z - P.dx * 0.7 * side, 0x6a6e70, -Math.atan2(P.dz, P.dx));
            const lx = x + P.dz * 1.4 * side, lz = z - P.dx * 1.4 * side, e = 0.99; (ch.lamps ||= []).push([lx, y + 5.9, lz, 0xffd9a0, 1]);
            gb.quad([lx - 0.3, y + 6.2, lz - 0.3], [lx + 0.3, y + 6.2, lz - 0.3], [lx + 0.3, y + 6.2, lz + 0.3], [lx - 0.3, y + 6.2, lz + 0.3], 0xffffff, [e, 1 - e - 0.005, e + 0.005, 1 - e]);
            if (hash2(k, side, 77) < 0.1) props.push({ type: hash2(k, side, 78) < 0.5 ? 'postbox' : 'phonebooth', x: x - P.dz * 2 * side, z: z + P.dx * 2 * side, rot: Math.atan2(P.dz, P.dx) });
            else if (hash2(k, side, 79) < 0.14) props.push({ type: 'bench', x: x - P.dz * 2.2 * side, z: z + P.dx * 2.2 * side, rot: -Math.atan2(P.dz, P.dx) });
            else if (hash2(k, side, 80) < 0.1 * prof.bikes * 8) for (let q = 0; q < 5; q++) props.push({ type: 'bike', x: x - P.dz * 2 * side + P.dx * (q - 2) * 0.7, z: z + P.dx * 2 * side + P.dz * (q - 2) * 0.7, rot: -Math.atan2(P.dz, P.dx) + Math.PI / 2 });
          }
          // ガードレール
          let gap = false; for (let u = -5.4; u <= 5.4 && !gap; u += 1.35) { streetNear(x + P.dx * u, z + P.dz * u, _g, 4); gap = _g.i >= 0 && _g.e < 0.5 && (Math.abs(_g.dx * P.dx + _g.dz * P.dz) < 0.8 || Math.abs((_g.px - x) * P.dz - (_g.pz - z) * P.dx) < 1.5); } // 横の道の出入口はあけておく
          if (r.cls !== 'C' && !gap) { // 白い鉄パイプの柵
            const ax = x + P.dz * 0.4 * side, az = z - P.dx * 0.4 * side, a = -Math.atan2(P.dz, P.dx), L = step - 3; rail(ax, az, P.dx, P.dz, L, 0);
          }
        }
      }
    }
    for (const B of ch.bld) if (B.shopCells) for (let k = 0; k < B.shopCells.length; k += 2) { if (SHOPS[B.shopCells[k]].name) { const lx = (-B.hw + B.hw * 2 * (k + 0.5) / B.shopCells.length) * B.front, lz = (B.hd + 1.9) * B.front, x = B.x + lx * B.c - lz * B.s, z = B.z + lx * B.s + lz * B.c; (ch.lamps ||= []).push([x, groundY(x, z) + 2.5, z, 0xffc27a, 0.42]); } }
    // 細い道: 電柱と電線、カーブミラー、街灯、並木、とめてある乗り物
    const S = streets, near = this.nearLines = [...linesIn(streetIdx, x0, z0, x1, z1)], Q = {};
    const along = (i, d, o) => { let q = S.o[i]; for (; q < S.o[i + 1] - 1; q++) { const ax = S.pt[q * 2], az = S.pt[q * 2 + 1], vx = S.pt[q * 2 + 2] - ax, vz = S.pt[q * 2 + 3] - az, L = Math.hypot(vx, vz) || 1e-3; if (d <= L) { o.x = ax + vx / L * d; o.z = az + vz / L * d; o.dx = vx / L; o.dz = vz / L; return true; } d -= L; } return false; };
    const free = (x, z, r = 0.3) => { if (lane(x, z, 0.3) || siteAt(x, z, 0.5) || way(x, z, r * 0.5)) return false; roadNear(x, z, _r); if (_r.o && _r.d < _r.o.half + 0.4) return false; if (waterEdge(x, z) > -1) return false; for (const B of ch.bld) if (!B.open && x > B.bb[0] - r && x < B.bb[2] + r && z > B.bb[1] - r && z < B.bb[3] + r && (inside(B.poly, x, z) || edgeDist(B.poly, x, z) < r)) return false; return true; };
    { const lb = new GeoBuilder(true), put = (x, z, r, y, h, m) => col(x, z, r, y, h, m); put.blocked = (x, z) => this.inBuilding(x, z) || ch.bld.some(B => x > B.bb[0] - 0.3 && x < B.bb[2] + 0.3 && z > B.bb[1] - 0.3 && z < B.bb[3] + 0.3 && (inside(B.poly, x, z) || edgeDist(B.poly, x, z) < 0.3)); 
      for (const q of this.pts.cross.get(key(ch.cx, ch.cz)) || []) { if (q.sg && q.sg.draw && !(TWIN && inTwin(q.sg.line[0], q.sg.line[1], 6))) buildSignal(q.sg, pb, lb, put); } for (const s of this.hubSig && this.hubSig.get(key(ch.cx, ch.cz)) || []) buildSignal(s, pb, lb, put);
      if (!lb.empty) this.add(ch, lb.build(), this.mat.signal, false); }
    for (const i of near) {
      const k = S.k[i], w = S.w[i]; if (k > 4) continue; const m = (S.o[i] + S.o[i + 1]) >> 1, pf = PROFILES[districtAt(S.pt[m * 2], S.pt[m * 2 + 1]).profile] || PROFILES.mixed, sd = hash2(i, 1, 5) < 0.5 ? 1 : -1, pole = k >= 3 && pf.pole, step = pole ? 27 : 24, base = 6 + hash2(i, 2, 5) * 8, eg = w / 2 + 0.12;
      // 電柱の立つ場所。じゃまな所では、道にそって少しずらす。となりの電柱も同じ計算なので、電線は必ず電柱から電柱へ渡る
      const stand = d => { for (const o of [0, 2.4, -2.4, 4.8, -4.8]) { if (d + o < 1 || !along(i, d + o, Q)) continue; const x = Q.x - Q.dz * eg * sd, z = Q.z + Q.dx * eg * sd; if (!landmarkZone(x, z) && free(x, z, 0.12) && streetNear(x, z, _g, 3, i).e >= -0.7 && !this.nearWall(ch, x, z, 0.12, 45)) return { x, z, dx: Q.dx, dz: Q.dz }; } return null; };
      if (k <= 3) for (let d = base, n = 0; n < 60; d += step, n++) {
        if (!along(i, d, Q)) break; if (pole) { const p = stand(d); if (!p) continue; Object.assign(Q, p); Q.x += Q.dz * eg * sd; Q.z -= Q.dx * eg * sd; } const x = Q.x - Q.dz * eg * sd, z = Q.z + Q.dx * eg * sd, a = -Math.atan2(Q.dz, Q.dx), dx = Q.dx, dz = Q.dz; if (!inC(x, z)) continue; if (landmarkZone(x, z) || !free(x, z, 0.12) || streetNear(x, z, _g, 3, i).e < -0.7) continue; const y = groundY(x, z);
        if (pole) {
          col(x, z, 0.18, y, 9, 'stone'); pb.cyl(0.13, 0.17, 9.4, x, y + 4.7, z, 0x8a8a84, 8); pb.box(0.1, 0.1, 1.9, x, y + 8.5, z, 0x6a6a66, a); pb.box(0.1, 0.1, 1.5, x, y + 7.7, z, 0x6a6a66, a); if (hash2(i, n, 6) < 0.45) { pb.cyl(0.24, 0.24, 0.62, x + dx * 0.4, y + 7.3, z + dz * 0.4, 0x9a9a96, 10); pb.cyl(0.05, 0.05, 0.16, x + dx * 0.4, y + 7.7, z + dz * 0.4, 0xd8d8d0, 6); } pb.box(0.06, 0.62, 0.3, x + dz * 0.2 * sd, y + 2.6, z - dx * 0.2 * sd, hash2(i, n, 8) < 0.5 ? 0xf0c21c : 0xe9e9e2, a); for (let q = 0; q < 6; q++) pb.box(0.02, 0.02, 0.4, x, y + 2.4 + q * 0.75, z, 0x55585a, a);
          const lx = x + dz * 0.8 * sd, lz = z - dx * 0.8 * sd; pb.box(0.06, 0.06, 0.8, x + dz * 0.4 * sd, y + 4.95, z - dx * 0.4 * sd, 0x77797a, a); pb.box(0.42, 0.1, 0.2, lx, y + 4.92, lz, 0xf4f4ee, a); (ch.lamps ||= []).push([lx, y + 4.7, lz, 0xe8f0ff, 0.6]);
          const nx = stand(d + step); if (nx && [0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9].every(u => { const X = x + (nx.x - x) * u, Z = z + (nx.z - z) * u; return !this.nearWall(ch, X, Z, 0, 45) && !ch.bld.some(B => !B.open && B.h > 6 && X > B.bb[0] && X < B.bb[2] && Z > B.bb[1] && Z < B.bb[3] && inside(B.poly, X, Z)); })) { const tx = nx.x, tz = nx.z, L = Math.hypot(tx - x, tz - z), yy = groundY(tx, tz); if (L < 34 && L > 4) for (const [h, o] of [[8.55, 0.8], [8.55, -0.8], [8.55, 0], [7.75, 0.5], [6.9, 0.1], [6.5, 0.1]]) { const N = 4, px = -(tz - z) / L * o, pz = (tx - x) / L * o; for (let q = 0; q < N; q++) { const u = q / N, v = (q + 1) / N, sag = t => -0.42 * 4 * t * (1 - t), ax = x + px + (tx - x) * u, az = z + pz + (tz - z) * u, bx = x + px + (tx - x) * v, bz = z + pz + (tz - z) * v, ay = y + (yy - y) * u + h + sag(u), by = y + (yy - y) * v + h + sag(v), l = L / N; pb.box(l, h < 7 ? 0.05 : 0.026, h < 7 ? 0.05 : 0.026, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, 0x222222, -Math.atan2(bz - az, bx - ax), 0, Math.atan2(by - ay, l)); } } }
          if (n === 0 && hash2(i, 3, 31) < 0.3) { col(x + dx * 0.5, z + dz * 0.5, 0.06, y, 2.6, 'metal'); pb.cyl(0.04, 0.04, 2.6, x + dx * 0.5, y + 1.3, z + dz * 0.5, 0xe07a1a, 6); pb.cyl(0.4, 0.4, 0.05, x + dx * 0.5, y + 2.7, z + dz * 0.5, 0xd0d8dc, 14, Math.PI / 2, hash2(i, 4, 32) * 6); }
        } else for (const s2 of k <= 2 ? [1, -1] : [sd]) {
          const X = Q.x - dz * (eg - 0.5) * s2, Z = Q.z + dx * (eg - 0.5) * s2; if (!inC(X, Z) || !free(X, Z, 0.12) || streetNear(X, Z, _g, 3, i).e < -0.7) continue; const Y = groundY(X, Z);
          if (k <= 2 && w > 11 && n % 2) { if (hash2(i, n, 9) < pf.tree) tree(X, Z, hash2(i, n, 12) < 0.5 ? 'keyaki' : 'tree', 0.85); continue; }
          col(X, Z, 0.1, Y, 5, 'metal'); pb.cyl(0.05, 0.08, 5.2, X, Y + 2.6, Z, 0x5f6466, 8); pb.box(0.09, 0.09, 1.0, X + dz * 0.45 * s2, Y + 5.15, Z - dx * 0.45 * s2, 0x5f6466, a); const lx = X + dz * 0.9 * s2, lz = Z - dx * 0.9 * s2, e = 0.99; (ch.lamps ||= []).push([lx, Y + 4.9, lz, 0xffe2b8, 0.8]); gb.quad([lx - 0.22, Y + 5.08, lz - 0.22], [lx + 0.22, Y + 5.08, lz - 0.22], [lx + 0.22, Y + 5.08, lz + 0.22], [lx - 0.22, Y + 5.08, lz + 0.22], 0xffffff, [e, 1 - e - 0.005, e + 0.005, 1 - e]);
        }
      }
      if (w > 4.2 && hash2(i, 6, 41) < 0.3 && along(i, 6 + hash2(i, 7, 42) * 30, Q)) { const kd = ['scooter', 'bicycle', 'keitruck', 'bicycle', 'scooter', 'car'][hash2(i, 8, 43) * (w > 5.4 ? 6 : 2) | 0], o = w / 2 - (kd === 'scooter' || kd === 'bicycle' ? 0.5 : 1.15), vx = Q.x + Q.dz * o * sd, vz = Q.z - Q.dx * o * sd; if (inC(vx, vz) && !landmarkZone(vx, vz) && free(vx, vz, 0.9)) parked.push({ kind: kd, x: vx, z: vz, rot: -Math.atan2(Q.dz, Q.dx) }); }
      if (hash2(i, 9, 51) < 0.04 && along(i, 5, Q) && inC(Q.x, Q.z)) { const o = w / 2 - 0.5, vx = Q.x - Q.dz * o * sd, vz = Q.z + Q.dx * o * sd; if (free(vx, vz)) props.push({ type: 'cone', x: vx, z: vz, rot: 0 }, { type: 'cone', x: vx + Q.dx * 0.9, z: vz + Q.dz * 0.9, rot: 0 }, { type: 'barricade', x: vx + Q.dx * 2, z: vz + Q.dz * 2, rot: -Math.atan2(Q.dz, Q.dx) }); }
      if (hash2(i, 9, 61) < 0.08 && k === 3 && pf.pots > 0.2 && along(i, 9, Q) && inC(Q.x, Q.z)) { const o = w / 2 - 0.35, vx = Q.x + Q.dz * o * sd, vz = Q.z - Q.dx * o * sd; if (free(vx, vz)) props.push({ type: 'trashbag', x: vx, z: vz, rot: 1 }, { type: 'trashbag', x: vx + Q.dx * 0.6, z: vz + Q.dz * 0.6, rot: 2 }, { type: 'can', x: vx + Q.dx * 1.1, z: vz + Q.dz * 1.1, rot: 0 }); }
    }
    { // 芝生のふち: 地面とほぼ同じ高さの、細長いコンクリートの縁石
      const cu = {}, clear = (x, z) => { if (waterEdge(x, z) > -0.4 || landmarkZone(x, z)) return false; roadNear(x, z, cu); if (cu.o && cu.d < cu.o.half + cu.o.walk + 0.1) return false; streetNear(x, z, cu, 4); if (cu.i >= 0 && cu.e < 0.15) return false; return !this.inBuilding(x, z); };
      const curb = (ax, az, bx, bz, chk) => { const L = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.round(L / 0.9)), ry = -Math.atan2(bz - az, bx - ax); for (let i = 0; i < m; i++) { const t = (i + 0.5) / m, x = ax + (bx - ax) * t, z = az + (bz - az) * t; if (!inC(x, z) || !clear(x, z) || (chk && !chk(x, z))) continue; const s = 0.9 + hash2(x, z, 77) * 0.14 - (hash2(x, z, 78) < 0.06 ? 0.16 : 0); pb.box(L / m - 0.012, 0.045, 0.11, x, groundY(x, z) - 0.008, z, _cb.setRGB(0.52 * s, 0.51 * s, 0.48 * s).getHex(), ry); } };
      const gs = this.greens(ch), r = CH / 14, has = new Set(gs.map(q => Math.round((q[0] - x0) / r - 0.5) + ',' + Math.round((q[1] - z0) / r - 0.5))); for (const [x, z] of gs) { const i = Math.round((x - x0) / r - 0.5), j = Math.round((z - z0) / r - 0.5), h = (a, b) => has.has((i + a) + ',' + (j + b)), e = r * 0.56;
        for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { if (h(a, b)) continue; const px = -b, pz = a, end = s => h(a + px * s, b + pz * s) ? r * 0.44 : h(px * s, pz * s) ? r * 0.5 : e - 1.5, l0 = -end(-1), l1 = end(1); curb(x + a * e + px * l0, z + b * e + pz * l0, x + a * e + px * l1, z + b * e + pz * l1); if (hash2(x + a, z + b, 95) < 0.34) for (let t = l0 + 0.7; t < l1 - 0.5; t += 0.95) tree(x + a * (e - 0.75) + px * t, z + b * (e - 0.75) + pz * t, 'bush', 0.14 + hash2(x + t, z, 96) * 0.03); }
        for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) if (!h(a, 0) && !h(0, b) && !h(a, b)) for (let k = 0; k < 3; k++) { const c = q => [x + a * (e - 1.5 + 1.5 * Math.sin(q)), z + b * (e - 1.5 + 1.5 * Math.cos(q))], p = c(k * Math.PI / 6), q = c((k + 1) * Math.PI / 6); curb(p[0], p[1], q[0], q[1]); } }
      const lawn = (x, z) => { const v = landAt(x, z), pk = v > 0 && v < 250 ? PARKS[v - 1] : null; return v === 250 || (pk && !['grave', 'shrine', 'campus', 'gaienpine'].includes(pk.kind)); };
      for (let i = 0; i < areas.n; i++) { const B = this.areaIdx, k = i * 4; if (B[k] > x1 || B[k + 2] < x0 || B[k + 1] > z1 || B[k + 3] < z0) continue; const v = areas.k[i], pk = v < 250 ? PARKS[v - 1] : null; if (!(v === 250 || (pk && !['grave', 'shrine', 'campus', 'gaienpine'].includes(pk.kind)))) continue;
        for (let q = areas.o[i]; q < areas.o[i + 1] - 1; q++) { const ax = areas.pt[q * 2], az = areas.pt[q * 2 + 1], bx = areas.pt[q * 2 + 2], bz = areas.pt[q * 2 + 3]; if (Math.max(ax, bx) < x0 || Math.min(ax, bx) > x1 || Math.max(az, bz) < z0 || Math.min(az, bz) > z1) continue; const L = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / L * 4.5, nz = (bx - ax) / L * 4.5; curb(ax, az, bx, bz, (x, z) => !(lawn(x + nx, z + nz) && lawn(x - nx, z - nz))); } }
    }
    for (const [x, z] of this.greens(ch)) { const h = hash2(x, z, 91); if (h < 0.42) tree(x + h * 5 - 1, z + hash2(x, z, 92) * 4 - 2, h < 0.1 ? 'pine' : 'tree', 0.8 + h); }
    { // 実際の場所にある柵・生け垣・塀・車止め
      const okB = (x, z) => inC(x, z) && !isWater(x, z) && !lane(x, z, 0.1) && !landmarkZone(x, z) && !siteAt(x, z, 0.3) && !(collidersNear(x, z) || []).some(c => c.poly && pushOut(c, x, z, 0.12, {}));
      for (const i of linesIn(barIdx, x0, z0, x1, z1)) { const k = bars.k[i], T = bars.pt; for (let q = bars.o[i]; q < bars.o[i + 1] - 1; q++) { const ax = T[q * 2], az = T[q * 2 + 1], vx = T[q * 2 + 2] - ax, vz = T[q * 2 + 3] - az, L = Math.hypot(vx, vz); if (L < 0.5) continue; const dx = vx / L, dz = vz / L; if (k === 2 || k === 4) { for (let u = 0.3; u < L; u += k === 2 ? 0.8 : 1.5) { const x = ax + dx * u, z = az + dz * u; if (!okB(x, z) || way(x, z, 0.4)) continue; if (k === 2) tree(x, z, 'bush', 0.24 + hash2(x, z, 96) * 0.05); else { const y = groundY(x, z); col(x, z, 0.06, y, 0.8, 'metal'); pb.cyl(0.05, 0.055, 0.85, x, y + 0.42, z, 0xd8d8d4, 10); } } } else for (let u = 0; u < L; u += 9) { const l = Math.min(9, L - u); rail(ax + dx * (u + l / 2), az + dz * (u + l / 2), dx, dz, l, k, okB); } } }
      for (const [x, z] of bollards) if (inC(x, z) && okB(x, z) && !way(x, z, -0.45)) { const y = groundY(x, z); col(x, z, 0.06, y, 0.8, 'metal'); pb.cyl(0.055, 0.06, 0.82, x, y + 0.41, z, 0xc8ccd0, 12); pb.cyl(0.062, 0.062, 0.07, x, y + 0.66, z, 0xf0c21c, 12); }
    }
    // 実際の場所にある自販機・ポスト・ベンチ
    for (const [k, type] of [['vend', 'vending'], ['post', 'postbox'], ['bench', 'bench']]) for (const [x, z] of this.pts[k].get(key(ch.cx, ch.cz)) || []) { let X = x, Z = z; const B = ch.bld.find(b => !b.open && inside(b.poly, X, Z)); if (B) { let bd = 1e9; for (const f of B.faces || []) { const u = Math.max(-f.hw, Math.min(f.hw, (x - f.x) * f.c + (z - f.z) * f.s)), px = f.x + u * f.c - 0.5 * f.s, pz = f.z + u * f.s + 0.5 * f.c, d = Math.hypot(px - x, pz - z); if (d < bd) { bd = d; X = px; Z = pz; } } } if (landmarkZone(X, Z)) continue; roadNear(X, Z, _r); if (_r.o && _r.d < _r.o.half + 0.5) continue; streetNear(X, Z, _r, 5); const nx = _r.i >= 0 ? _r.px - X : 0, nz = _r.i >= 0 ? _r.pz - Z : 1; props.push({ type, x: X, z: Z, rot: Math.atan2(-nx, nz) + (type === 'bench' ? 0 : 0) }); }
    // 公園・境内: 木、ベンチ、灯籠、墓石
    const step = 9;
    for (let gx = Math.ceil(x0 / step) * step; gx < x1; gx += step) for (let gz = Math.ceil(z0 / step) * step; gz < z1; gz += step) {
      const x = gx + (hash2(gx, gz, 21) - 0.5) * 6, z = gz + (hash2(gx, gz, 22) - 0.5) * 6;
      const pk = parkAt(x, z); const h = hash2(gx, gz, 23);
      if (!pk) { // 川沿いの桜（目黒川・神田川の一部・隅田川の土手）
        const w = waterEdge(x, z); if (w > -7 && w < -2.5 && h < 0.5) { roadNear(x, z, _r); if (!(_r.o && _r.d < _r.o.half + _r.o.walk + 1)) tree(x, z, hash2(gx, gz, 24) < 0.7 ? 'sakura' : 'willow'); }
        continue;
      }
      if (waterEdge(x, z) > -3 || landmarkZone(x, z)) continue;
      roadNear(x, z, _r); if (_r.o && _r.d < _r.o.half + _r.o.walk + 2) continue;
      if (pk.kind === 'palace' || pk.kind === 'gaienpine') {
        // 皇居前広場（南東）は玉砂利と黒松。それ以外は深い森
        if (pk.kind === 'gaienpine') { if (h < 0.4) tree(x, z, 'pine', 0.95 + hash2(gx, gz, 28) * 0.35); } else if (h < 0.85) tree(x, z, hash2(gx, gz, 25) < 0.06 ? 'sakura' : hash2(gx, gz, 25) < 0.36 ? 'pine' : h < 0.4 ? 'keyaki' : 'tree', 1.5);
        continue;
      }
      const dens = pk.kind === 'forest' ? 0.9 : pk.kind === 'garden' ? 0.5 : pk.kind === 'grave' ? 0.2 : pk.kind === 'shrine' ? 0.5 : pk.kind === 'campus' ? 0.35 : 0.4;
      if (h < dens) tree(x, z, SAKURA_PARKS.has(pk.id) && hash2(gx, gz, 26) < 0.55 ? 'sakura' : (pk.kind === 'garden' && hash2(gx, gz, 27) < 0.3 ? 'pine' : (pk.id === 'gaien' ? 'ginkgo' : 'tree')), pk.kind === 'forest' ? 1.6 : 1.15);
      else if (pk.kind === 'grave') { const y = groundY(x, z); for (let k = 0; k < 3; k++) { const xx = x + (k - 1) * 2.2; pb.box(0.9, 0.35, 0.9, xx, y + 0.17, z, 0x9a968c); fence(xx, z, 0.42, 0.42, 0, y, 1.45, 'stone'); pb.box(0.45, 1.1, 0.45, xx, y + 0.9, z, 0x7f7c74); } }
      else if (h > 0.93) props.push({ type: 'bench', x, z, rot: h * 40 });
      else if (h > 0.9 && (pk.kind === 'garden' || pk.kind === 'shrine')) props.push({ type: 'stonelantern', x, z, rot: 0 });
      else if (h > 0.88) props.push({ type: 'trashcan', x, z, rot: 0 });
    }
  }

  // ───── 地面の絵 ─────
  /** 歩道の敷きかた: 2m ごとに、近くの道の向き（5 度きざみ）と、ブロックの種類。0=30cm の平板 1=れんが大のブロック 2=大判のみかげ石 */
  paveDir(ch) {
    const N = 64, d = new Uint8Array(N * N * 4), r = {}, s = {}, st = CH / N, pf = districtAt(ch.x0 + CH / 2, ch.z0 + CH / 2).profile, fine = FINE_PAVE.has(pf), kind = h => fine ? (h < 0.75 ? 2 : 0) : h < 0.46 ? 0 : h < 0.88 ? 1 : 2; let la = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = ch.x0 + (i + 0.5) * st, z = ch.z0 + (j + 0.5) * st, k = (j * N + i) * 4; let dx, dz, t; roadNear(x, z, r);
      if (r.o && r.d < r.o.half + r.o.walk + 2) { dx = r.dx; dz = r.dz; t = kind(hash2(r.o.half * 7 + r.o.path.p[0][0], r.o.path.p[0][1], 61)); } else { streetNear(x, z, s, 14); if (s.i >= 0) { dx = s.dx; dz = s.dz; } t = kind(hash2(Math.floor(x / 64), Math.floor(z / 64), 62)); }
      if (dx !== undefined) la = Math.round(Math.atan2(dz, dx) / Math.PI * 36 + 72) % 36; d[k] = la; d[k + 1] = t; }
    const t = new THREE.DataTexture(d, N, N); t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
  }
  paintGround(cv, ch) {
    const T = this.T, g = cv.getContext('2d'), x0 = ch.x0, z0 = ch.z0, x1 = x0 + CH, z1 = z0 + CH;
    if (!this.pats) { this.pats = {}; for (const k in T.pat) { const p = g.createPattern(T.pat[k], 'repeat'); p.setTransform(new DOMMatrix().scale(1 / 8)); this.pats[k] = p; } }
    const pt = this.pats, S = streets;
    g.setTransform(PXM, 0, 0, PXM, -x0 * PXM, -z0 * PXM); g.setLineDash([]);
    const dc = districtAt((x0 + x1) / 2, (z0 + z1) / 2), pc = PROFILES[dc.profile] || PROFILES.mixed;
    g.fillStyle = pt.lot; g.fillRect(x0, z0, CH, CH);
    // 敷地のむら: 建物のまわりを少しずつ違う舗装に
    for (const B of ch.bld) { const k = B.id % 5; if (k > 2 && !B.house) continue; const P = B.poly; g.beginPath(); P.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 1.6 + k * 0.6; g.strokeStyle = B.house ? (k === 0 ? pt.soil : k === 1 ? pt.gravel : k === 2 ? pt.walk : pt.lot) : k ? pt.walk : pt.stone; g.stroke(); }
    const near = (a, i, pad) => a[i * 4] < x1 + pad && a[i * 4 + 2] > x0 - pad && a[i * 4 + 1] < z1 + pad && a[i * 4 + 3] > z0 - pad;
    const trace = (L, i) => { for (let q = L.o[i]; q < L.o[i + 1]; q++) q === L.o[i] ? g.moveTo(L.pt[q * 2], L.pt[q * 2 + 1]) : g.lineTo(L.pt[q * 2], L.pt[q * 2 + 1]); };
    // 公園・境内・校庭・広場
    const KF = { grave: pt.soil, shrine: pt.gravel, campus: pt.walk, gaienpine: pt.gravel };
    for (let i = 0; i < areas.n; i++) { if (!near(this.areaIdx, i, 2)) continue; const v = areas.k[i], pk = v < 250 ? PARKS[v - 1] : null; g.beginPath(); trace(areas, i); g.closePath(); g.fillStyle = pk ? KF[pk.kind] || pt.grass : v === 250 ? pt.grass : v === 251 ? pt.sand : v === 252 ? pt.stone : v === 253 ? pt.sand : pt.gravel; g.fill(); if (v === 254) { g.fillStyle = 'rgba(98,86,70,.6)'; g.fill(); } if (pk || v === 252) { g.lineWidth = 0.3; g.strokeStyle = '#a09c90'; g.stroke(); } }
    { const gs = this.greens(ch), r = CH / 14; g.fillStyle = pt.grass; for (const [x, z] of gs) { g.beginPath(); g.roundRect(x - r * 0.56, z - r * 0.56, r * 1.12, r * 1.12, 1.5); g.fill(); } }
    // 名所の敷地
    for (const l of LANDMARKS) { if (l.r <= 0 || l.x + l.r < x0 || l.x - l.r > x1 || l.z + l.r < z0 || l.z - l.r > z1) continue; g.beginPath(); g.arc(l.x, l.z, l.r, 0, 7); g.fillStyle = GRAVEL_LM.has(l.id) ? pt.gravel : pt.stone; g.fill(); }
    // 川・堀・海
    for (const w of waters) { if (w.bb[0] > x1 + 6 || w.bb[2] < x0 - 6 || w.bb[1] > z1 + 6 || w.bb[3] < z0 - 6) continue; g.beginPath(); for (const r of [w.p, ...w.holes]) { r.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); } g.lineWidth = 3; g.strokeStyle = '#8f8b80'; g.lineJoin = 'round'; g.stroke(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.fill('evenodd'); g.globalCompositeOperation = 'source-over'; }
    // 橋の床: 水の上を通る道は、両わきまで床をはる
    { g.save(); g.beginPath(); let any = false; for (const w of waters) { if (w.bb[0] > x1 + 6 || w.bb[2] < x0 - 6 || w.bb[1] > z1 + 6 || w.bb[3] < z0 - 6) continue; any = true; for (const r of [w.p, ...w.holes]) { r.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); } } if (any) { g.clip('evenodd'); g.lineCap = 'butt'; g.lineJoin = 'round'; for (const i of linesIn(streetIdx, x0, z0, x1, z1)) { g.beginPath(); trace(S, i); g.lineWidth = S.w[i] + DECK * 2; g.strokeStyle = pt.walk; g.stroke(); } } g.restore(); }
    // 線路の敷地（地上の線路）
    const rl = [...linesIn(this.railIdx, x0, z0, x1, z1)]; g.lineCap = 'butt'; g.lineJoin = 'round';
    const rs = (i, w, st, dash) => { g.beginPath(); trace(rails, i); g.lineWidth = w; g.strokeStyle = st; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]); };
    for (const i of rl) if (!rails.k[i]) { rs(i, 4.4, pt.gravel); rs(i, 4.4, 'rgba(98,86,70,.6)'); } for (const i of rl) if (!rails.k[i]) { rs(i, 2.5, '#6d6558', [0.26, 0.34]); rs(i, 1.22, '#4b4a48'); rs(i, 1.08, pt.gravel); rs(i, 1.08, 'rgba(109,101,88,.55)', [0.26, 0.34]); } else rs(i, 5, 'rgba(0,0,0,.16)');
    // 細い道（実際の形と幅）
    const st = [...linesIn(streetIdx, x0, z0, x1, z1)].sort((a, b) => S.k[b] - S.k[a]), ss = (i, w, c, dash) => { g.beginPath(); trace(S, i); g.lineWidth = w; g.strokeStyle = c; g.setLineDash(dash || []); g.stroke(); }; g.lineCap = 'round';
    const fine = i => S.k[i] === 6 || S.k[i] === 7;
    for (const i of st) if (fine(i)) { const q = S.o[i] * 2, pk = parkAt(S.pt[q], S.pt[q + 1]); g.lineCap = 'butt'; ss(i, S.w[i] * (pk ? 1.3 : 1), S.k[i] === 7 ? pt.stone : pk ? (pk.kind === 'forest' || pk.kind === 'shrine' ? pt.gravel : pt.sand) : pt.walk); if (S.k[i] === 7) ss(i, S.w[i], 'rgba(70,68,62,.45)', [0.06, 0.3]); g.lineCap = 'round'; }
    const road = st.filter(i => !fine(i)), walk = i => S.k[i] <= 2 && S.w[i] > 9 ? Math.min(3.2, S.w[i] * 0.17) : 0;
    for (const i of road) { const w = S.w[i]; if (walk(i)) ss(i, w + 0.4, pt.walk); else if (S.k[i] <= 4) ss(i, w + 0.5, '#8d8b84'); }
    for (const i of road) if (walk(i)) ss(i, S.w[i] - walk(i) * 2 + 0.36, '#8a8880'); // ふちの色を全部ぬってから、車道をかさねる（交差点に丸いふちを残さない）
    for (const i of road) { const w = S.w[i], k = S.k[i]; if (walk(i)) ss(i, w - walk(i) * 2, pt.asphalt); else ss(i, w, k === 5 ? pt.stone : k === 4 ? pt.alley : pc.sw < 5.6 ? pt.alley : pt.asphalt); }
    g.lineCap = 'butt';
    const signs = []; for (const i of road) { const w = S.w[i], k = S.k[i]; // 標示そのものは marks.js が形として作る
      if (k === 3 && hash2(i, 3, 71) < 0.4) for (const e of [0, 1]) { const a = S.o[i], n = S.o[i + 1] - a, p = e ? a + n - 1 : a, q = e ? p - 1 : a + 1, dx = S.pt[q * 2] - S.pt[p * 2], dz = S.pt[q * 2 + 1] - S.pt[p * 2 + 1], L = Math.hypot(dx, dz) || 1; if (L > 8) signs.push([S.pt[p * 2] + dx / L * 4.6, S.pt[p * 2 + 1] + dz / L * 4.6, dx / L, dz / L, w, w > 4 && e === (i & 1)]); }
      if (k <= 4 && hash2(i, 5, 72) < 0.5) { const a = S.o[i] + (hash2(i, 7, 73) * (S.o[i + 1] - S.o[i]) | 0); g.fillStyle = '#4a4a48'; g.beginPath(); g.arc(S.pt[a * 2] + 0.6, S.pt[a * 2 + 1] + 0.6, 0.33, 0, 7); g.fill(); g.strokeStyle = '#6a6a66'; g.lineWidth = 0.05; g.stroke(); }
    }
    g.setLineDash([]);
    const sub = (path, pad) => { const p = path.p, out = []; let run = null; for (let i = 0; i < p.length; i++) { const inr = p[i][0] > x0 - pad && p[i][0] < x1 + pad && p[i][1] > z0 - pad && p[i][1] < z1 + pad; if (inr) { if (!run) { run = [p[Math.max(0, i - 1)]]; out.push(run); } run.push(p[i]); } else if (run) { run.push(p[i]); run = null; } } return out; };
    const stroke = (run, w, style, dash) => { g.beginPath(); run.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.lineWidth = w; g.strokeStyle = style; g.lineJoin = 'round'; g.lineCap = 'butt'; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]); };
    // 高架の影
    for (const l of LINES) for (const run of sub(l.path, 20)) stroke(run, 10, 'rgba(0,0,0,.22)');
    for (const e of EXPRESSWAYS) { const p = e.path.p[0], q = e.path.p[e.path.p.length - 1], m = e.path.len + 30; if (Math.abs(p[0] - x0) > m + CH || Math.abs(p[1] - z0) > m + CH) continue; for (const run of sub(e.path, 24)) stroke(run, e.half * 2, 'rgba(0,0,0,.2)'); }
    // 幹線道路
    const roads = []; for (const r of ROADS) { const runs = sub(r.path, r.half + r.walk + 20); if (runs.length) roads.push([r, runs]); }
    for (const [r, runs] of roads) for (const run of runs) stroke(run, (r.half + r.walk) * 2, pt.walk);
    for (const [r, runs] of roads) for (const run of runs) { stroke(run, r.half * 2 + 0.5, '#8a8880'); stroke(run, r.half * 2, pt.asphalt); }
    // 横断歩道: 実際にある場所へ、その道の幅だけ
    const zeb = []; const zbr = (x, z, dx, dz, half) => { if (zeb.some(q => { const X = x - q[0], Z = z - q[1], c = q[2] * dx + q[3] * dz; if (half > 3 && q[4] > 3 && Math.abs(c) < 0.9 && Math.abs(c) > 0.35 && Math.hypot(X, Z) < Math.min(half, q[4]) * 0.75) return true; return Math.hypot(X, Z) < 4 || (half > 4 && q[4] > 4 && Math.abs(q[2] * dx + q[3] * dz) > 0.9 && Math.abs(X * dx + Z * dz) < 8 && Math.abs(Z * dx - X * dz) < half); })) return; zeb.push([x, z, dx, dz, half]); };
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [x, z] of this.pts.cross.get(key(ch.cx + i, ch.cz + j)) || []) { if (x < x0 - 30 || x > x1 + 30 || z < z0 - 30 || z > z1 + 30) continue; roadNear(x, z, _r); if (_r.o && _r.d < _r.o.half + 1) { const p = pathAt(_r.o.path, _r.s, {}); zbr(p.x, p.z, p.dx, p.dz, _r.o.half); continue; } streetNear(x, z, _r, 3); if (_r.i >= 0 && _r.d < 3 && S.w[_r.i] > 4.5) zbr(_r.px, _r.pz, _r.dx, _r.dz, S.w[_r.i] / 2 - walk(_r.i)); }
    // 交差点
    const crs = []; for (const c of CROSSINGS) {
      if (c.x < x0 - 40 || c.x > x1 + 40 || c.z < z0 - 40 || c.z > z1 + 40) continue;
      const A = pathAt(c.a.road.path, c.a.s, {}), B = pathAt(c.b.road.path, c.b.s, {});
      const ha = c.a.road.half, hb = c.b.road.half;
      g.fillStyle = pt.asphalt; g.beginPath(); g.arc(c.x, c.z, Math.max(ha, hb) + 1.5, 0, 7); g.fill();
      crs.push([c.x, c.z, Math.max(ha, hb) + 1.5, Math.hypot(c.x - LM.hachiko.x, c.z - LM.hachiko.z) < 60 ? [1, -1].map(q => Math.atan2(A.dz, A.dx) + q * Math.PI / 4) : null]); void B; // スクランブル交差点は斜めにも渡れる
    }
    for (const h of HUBS) { if (h.x < x0 - 60 || h.x > x1 + 60 || h.z < z0 - 60 || h.z > z1 + 60) continue; g.fillStyle = pt.asphalt; g.beginPath(); h.ground.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.fill(); crs.push([...h.mark, null]); for (let i = zeb.length - 1; i >= 0; i--) if (Math.hypot(zeb[i][0] - h.mark[0], zeb[i][1] - h.mark[1]) < 27) zeb.splice(i, 1); for (const [ax, az, bx, bz] of h.zebra) { const l = Math.hypot(bx - ax, bz - az); zeb.push([(ax + bx) / 2, (az + bz) / 2, (bz - az) / l, -(bx - ax) / l, l / 2]); } }
    g.fillStyle = pt.asphalt; for (const [x, z, dx, dz, half] of zeb) if (half > 4) { g.save(); g.translate(x, z); g.rotate(Math.atan2(dz, dx)); g.fillRect(-1.9, -half + 0.3, 3.8, half * 2 - 0.6); g.restore(); }
    g.setTransform(1, 0, 0, 1, 0, 0);
    return roadMarks(ch, CH, { roads, st: road, walk, zeb, cross: crs, signs, curb: !this.noCurb });
  }

  // ───── 問い合わせ ─────
  /** 足もとの素材（足音用） */
  surfaceAt(x, z) {
    roadNear(x, z, _r); if (_r.o) { if (_r.d < _r.o.half) return 'asphalt'; if (_r.d < _r.o.half + _r.o.walk) return 'tile'; }
    streetNear(x, z, _r, 7); if (_r.i >= 0 && _r.e < 0) { const k = streets.k[_r.i]; if (k <= 4) return 'asphalt'; if (k === 5) return 'stone'; if (k === 7) return 'stone'; const pk = parkAt(x, z); return pk ? (pk.kind === 'forest' || pk.kind === 'shrine' ? 'gravel' : 'sand') : 'tile'; }
    { const c = this.chunks.get(key(Math.floor(x / CH), Math.floor(z / CH))); if (c && c.green && c.green.length) for (const g of c.green) if (Math.abs(g[0] - x) < CH / 25 && Math.abs(g[1] - z) < CH / 25) return 'grass'; }
    const l = landmarkZone(x, z); if (l) return GRAVEL_LM.has(l.id) ? 'gravel' : 'stone';
    const v = landAt(x, z), pk = v > 0 && v < 250 ? PARKS[v - 1] : null; if (pk) return pk.kind === 'shrine' || pk.kind === 'gaienpine' ? 'gravel' : pk.kind === 'grave' ? 'sand' : pk.kind === 'campus' ? 'tile' : 'grass';
    return v === 250 ? 'grass' : v === 251 || v === 253 ? 'sand' : v === 252 ? 'stone' : v === 254 ? 'gravel' : 'tile';
  }
  /** 目の前の店（建物の正面から 3m 以内） */
  shopAt(x, z) {
    const ch = this.chunks.get(key(Math.floor(x / CH), Math.floor(z / CH))); if (!ch || !ch.bld) return null;
    let best = null, bd = 3.2;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      const c2 = di || dj ? this.chunks.get(key(ch.cx + di, ch.cz + dj)) : ch; if (!c2 || !c2.bld) continue;
      for (const B of c2.bld) {
        if (!B.shopCells) continue;
        const dx = x - B.x, dz = z - B.z, lx = dx * B.c + dz * B.s, lz = (-dx * B.s + dz * B.c) * B.front;
        if (Math.abs(lx) > B.hw || lz < B.hd - 0.5 || lz > B.hd + bd) continue;
        const n = B.shopCells.length, k = Math.min(n - 1, Math.max(0, Math.floor((B.front > 0 ? (lx + B.hw) : (B.hw - lx)) / (B.hw * 2) * n)));
        const shop = SHOPS[B.shopCells[k]]; if (!shop || !shop.name) continue;
        bd = lz - B.hd; best = { shop, B, k };
      }
    }
    return best;
  }
}
