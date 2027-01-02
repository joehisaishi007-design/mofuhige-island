// 主役のくま。写真のぬいぐるみを手本にしている。
// 毛は「シェルファー」: 同じ形を少しずつ外側へずらして何層も描き、毛の束だけ残して透かす。
import * as THREE from 'three';

const FUR = 0xae7f45, FUR_HEAD = 0xb4874c, EAR = 0x4c2e1e, EAR_IN = 0x3a2215, MUZZLE = 0xe9d9bd, NOSE = 0x8d6a52, BEARD = 0xa8744d, PAD = 0xf0e2c8, THREAD = 0x6b4630, IRIS = 0x182f8c;

const FUR_VERT = `
uniform float uLen; uniform float uDroop; uniform float uShells; uniform float uTime; uniform float uSway; uniform vec3 uWind;
varying float vSh; varying vec3 vObj; varying vec3 vObjN;
`;
const FUR_VERT_MAIN = `
float sh = float(gl_InstanceID) / max(uShells - 1.0, 1.0);
vSh = sh; vObj = position; vObjN = normal;
transformed += normalize(normal) * sh * uLen;
transformed.y -= sh * sh * uDroop;
transformed.xz += sh * sh * (uWind.xz + uSway * vec2(sin(uTime * 2.3 + position.y * 9.0), cos(uTime * 1.9 + position.x * 9.0)));
`;
const FUR_FRAG = `
uniform float uDensity, uCurl, uThick, uRoot, uLod, uSolid; uniform vec3 uTip;
varying float vSh; varying vec3 vObj; varying vec3 vObjN;
float fhash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
/** 毛の模様 1 段ぶん。n = 段（1 段ごとに束が 2 倍の太さになる）。返り値 = 濃さ, 明るさ */
vec2 furAt(vec2 q, float n, float side_) {
  q = q * exp2(-n) + n * 13.7; float ts = max(2.4, 5.0 * exp2(-n * 0.6));
  // 毛束: 根もとは均一、先へいくほど束の中心へ集まる。横の面では下へ流れる
  vec2 wq = q + 1.6 * vec2(sin(q.y * 0.19), cos(q.x * 0.17)); vec2 tuft = floor(wq / ts); vec2 tc = (tuft + 0.5 + 0.5 * (vec2(fhash(tuft + 9.1), fhash(tuft + 5.3)) - 0.5)) * ts - (wq - q);
  float ta = fhash(tuft) * 6.2832;
  q = tc + (q - tc) / (1.0 - 0.5 * vSh * vSh);
  q += uCurl * vSh * vSh * 2.6 * exp2(-n * 0.5) * vec2(cos(ta), sin(ta)) + vec2(0.0, 2.2 * uCurl * exp2(-n * 0.5) * vSh * side_);
  q += 0.35 * min(n, 1.0) * vec2(sin(q.y * 1.7 + ta), sin(q.x * 1.3 + ta * 2.0));
  vec2 cell = floor(q); vec2 f = fract(q) - 0.5;
  float rnd = fhash(cell);
  vec2 off = (vec2(fhash(cell + 17.3), fhash(cell + 41.7)) - 0.5) * (0.45 + 0.4 * min(n, 1.0));
  float len = 0.5 + 0.5 * rnd;
  float tt = vSh / len; float rad = uThick * (1.0 - 0.62 * tt * tt);
  float a = vSh <= 0.0 ? 1.0 : smoothstep(rad, rad - 0.16 - 0.1 * n, length(f - off)) * step(vSh, len);
  return vec2(a, (0.88 + 0.18 * rnd) * (0.80 + 0.36 * fhash(tuft + 3.1)));
}
`;
const FUR_FRAG_MAIN = `
{
  vec3 an = abs(vObjN);
  vec2 q = ((an.x > an.y && an.x > an.z) ? vObj.zy : ((an.y > an.z) ? vObj.xz : vObj.xy)) * uDensity;
  float side_ = an.y > 0.75 ? 0.0 : 1.0;
  // 画面の上で毛がいつも 2〜3 画素より細くならないよう、遠いほど太い束に切りかえる（ちらつき防止）
  float n_ = floor(uLod), k_ = smoothstep(0.15, 0.85, uLod - n_);
  vec2 r_ = k_ <= 0.0 ? furAt(q, n_, side_) : k_ >= 1.0 ? furAt(q, n_ + 1.0, side_) : mix(furAt(q, n_, side_), furAt(q, n_ + 1.0, side_), k_);
  float a = mix(r_.x, step(vSh, 0.4), uSolid);
  if (a < 0.08) discard;
  diffuseColor.a = a;
  float rim_ = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));
  float shade = mix(mix(uRoot, 1.0, pow(vSh, 0.5)) * r_.y, (0.70 + 0.42 * rim_ * rim_) * (0.95 + 0.05 * sin(q.x * 0.33 + sin(q.y * 0.21) * 2.0) * sin(q.y * 0.29)), uSolid);
  diffuseColor.rgb = mix(diffuseColor.rgb, uTip, mix(vSh * vSh * 0.5, 0.16 + 0.4 * rim_ * rim_, uSolid)) * shade;
  sssC = vec3(0.40, 0.28, 0.18); sssT = 0.5; sssK = 0.35 + 0.65 * vSh; // 毛先ほど光をふくむ
}
`;
const shared = { uTime: { value: 0 }, uWind: { value: new THREE.Vector3() } };

function furMaterial(color, o, L) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0 });
  m.alphaToCoverage = true; m.defines.SSS = '';
  const u = {
    uLen: { value: o.len }, uDroop: { value: o.droop || 0 }, uShells: { value: o.shells }, uSway: { value: o.sway || 0 },
    uDensity: { value: o.density }, uCurl: { value: o.curl || 0 }, uThick: { value: o.thick || 0.62 },
    uTip: { value: new THREE.Color(o.tip !== undefined ? o.tip : color) }, uRoot: { value: o.root !== undefined ? o.root : 0.45 },
    uTime: shared.uTime, uWind: shared.uWind, uLod: L.lod, uSolid: L.solid,
  };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = FUR_VERT + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + FUR_VERT_MAIN);
    sh.fragmentShader = FUR_FRAG + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + FUR_FRAG_MAIN);
  };
  m.customProgramCacheKey = () => 'fur';
  m.userData.u = u;
  return m;
}
/** 毛の層の数の上限。層のデータは、どの部品も必ずこの数だけ用意する（足りないと、その部品が丸ごと描かれなくなる） */
const SHELLS = 32;
/** 毛の下の生地。毛が描けないときも、体が空っぽに見えないようにする */
const cores = new Map();
function coreMat(m) { let c = cores.get(m); if (!c) { c = new THREE.MeshStandardMaterial({ color: m.color.clone().multiplyScalar(0.55), roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }); cores.set(m, c); } return c; }
const _id = new THREE.Matrix4();
/** 毛の生えた部品。geo は変形ずみ。 */
function furPart(geo, mat) {
  const shells = SHELLS;
  const g = new THREE.Group();
  const im = new THREE.InstancedMesh(geo, mat, shells);
  for (let i = 0; i < shells; i++) im.setMatrixAt(i, _id);
  im.frustumCulled = false; im.castShadow = false; im.receiveShadow = true;
  const sc = new THREE.Mesh(geo, coreMat(mat)); sc.castShadow = sc.receiveShadow = true; sc.frustumCulled = false;
  im.userData.n = shells; g.add(im, sc); return g;
}
/** 楕円体。fn で頂点をさらに変形できる。 */
function ellipsoid(rx, ry, rz, seg = 28, fn) {
  const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i) * rx, y = p.getY(i) * ry, z = p.getZ(i) * rz;
    if (fn) { const r = fn(x, y, z, p.getX(i), p.getY(i), p.getZ(i)); x = r[0]; y = r[1]; z = r[2]; }
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  // 球の継ぎ目で法線が割れないよう、同じ位置の法線をそろえる
  const n = g.attributes.normal, map = new Map();
  for (let i = 0; i < p.count; i++) { const k = Math.round(p.getX(i) * 2000) + '_' + Math.round(p.getY(i) * 2000) + '_' + Math.round(p.getZ(i) * 2000); let a = map.get(k); if (!a) map.set(k, a = [0, 0, 0, []]); a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); a[3].push(i); }
  for (const a of map.values()) { const l = Math.hypot(a[0], a[1], a[2]) || 1; for (const i of a[3]) n.setXYZ(i, a[0] / l, a[1] / l, a[2] / l); }
  return g;
}

/** 胸の長いひげ（房の束）。1 本ずつ細い帯を垂らす。 */
function beardGeometry(seed, big) {
  let s = seed; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const pos = [], nor = [], col = [], idx = [], par = [], side = []; let n = 0;
  const c0 = new THREE.Color(BEARD), c1 = new THREE.Color(0x87583a), c2 = new THREE.Color(0xc79a72), c = new THREE.Color();
  const N = 820, SEG = 13;
  for (let k = 0; k < N; k++) {
    // 根元: あごの下から胸にかけての弧
    const u = R() * 2 - 1, v = R();
    const ang = u * 1.0, rr = 0.165 + v * 0.045;
    const bx = Math.sin(ang) * rr * (1 - v * 0.15), bz = Math.cos(ang) * rr * 0.9 - 0.02 + v * 0.03, by = 0.0 - v * 0.2 - Math.abs(u) * 0.03;
    const len = (0.12 + R() * 0.15) * (1 - Math.abs(u) * 0.3) * (big ? 1.1 : 1);
    const w = 0.0055 + R() * 0.006, wav = 0.006 + R() * 0.012, ph = R() * 6.28, waves = 0.5 + R() * 1.2, outX = Math.sin(ang) * (0.03 + R() * 0.05), outZ = 0.05 + R() * 0.06, tw = R() * 6.28;
    c.copy(c0).lerp(R() < 0.5 ? c1 : c2, R() * 0.85); const shv = 0.78 + R() * 0.3;
    const base = n; const nx = Math.sin(ang) * 0.5, nz = Math.cos(ang) * 0.5 + 0.5, nl = Math.hypot(nx, 0.45, nz);
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG, y = by - len * t;
      const bulge = Math.sin(Math.min(1, t * 1.3) * Math.PI * 0.6);
      const x = bx + outX * bulge + Math.sin(ph + t * waves * 6.283) * wav * (0.3 + t), z = bz + outZ * bulge * (1 - t * 0.35) + Math.cos(ph * 1.3 + t * waves * 5.1) * wav * (0.3 + t);
      const ww = w * (1 - t * 0.8), a = tw + t * 1.2;
      const dx = Math.cos(a) * ww, dz = Math.sin(a) * ww;
      pos.push(x - dx, y, z - dz, x + dx, y, z + dz); side.push(-dx, 0, -dz, dx, 0, dz);
      nor.push(nx / nl, 0.45 / nl, nz / nl, nx / nl, 0.45 / nl, nz / nl);
      const sh = (0.62 + 0.38 * t) * shv; col.push(c.r * sh, c.g * sh, c.b * sh, c.r * sh * 0.9, c.g * sh * 0.9, c.b * sh * 0.9);
      par.push(t, ph, t, ph);
      if (i < SEG) idx.push(base + i * 2, base + i * 2 + 1, base + i * 2 + 2, base + i * 2 + 1, base + i * 2 + 3, base + i * 2 + 2);
    }
    n += (SEG + 1) * 2;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aPar', new THREE.Float32BufferAttribute(par, 2)); g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 3)); g.setIndex(idx);
  return g;
}
function beardMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
  const u = { uTime: shared.uTime, uWind: shared.uWind, uSwing: { value: new THREE.Vector3() }, uFat: { value: 1 } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;'));
    sh.vertexShader = 'attribute vec2 aPar; attribute vec3 aSide; uniform float uFat; uniform float uTime; uniform vec3 uWind; uniform vec3 uSwing;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n float tt = aPar.x * aPar.x; transformed += aSide * (uFat - 1.0); transformed.xz += tt * (uSwing.xz + uWind.xz * 0.6 + 0.006 * vec2(sin(uTime * 2.1 + aPar.y), cos(uTime * 1.7 + aPar.y * 1.7))); transformed.y += tt * uSwing.y;');
  };
  m.customProgramCacheKey = () => 'beard';
  m.userData.u = u; return m;
}

const NONE = {};
const clampS = v => v < -1 ? -1 : v > 1 ? 1 : v;
const _ka = new THREE.Vector3(), _kb = new THREE.Vector3(), _kq = new THREE.Quaternion();
export class Bear {
  /** opt: {big: true で大きいほうの子, gadget: 'wrist'|'orb'} */
  constructor(T, opt = {}) {
    this.opt = opt;
    const big = !!opt.big;
    const root = this.group = new THREE.Group();
    const S = this.scale = big ? 1.08 : 1.0;
    const body = this.body = new THREE.Group(); root.add(body); body.scale.setScalar(S);
    const furTex = T && T.fur;
    this.L = { lod: { value: 0 }, solid: { value: 0 } }; this.shells = [];
    const mk = (color, o) => { const m = furMaterial(color, o, this.L); if (furTex) { m.bumpMap = furTex; m.bumpScale = 0.6; } return m; };
    // 毛の種類: 体はくるっとした短い巻き毛、頭は少し長め
    const mBody = mk(FUR, { len: 0.033, shells: SHELLS, density: 220, curl: 0.9, thick: 0.64, droop: 0.02, tip: 0xdcba80, root: 0.42, sway: 0.001 });
    const mHead = mk(FUR_HEAD, { len: 0.034, shells: SHELLS, density: 210, curl: 0.8, thick: 0.66, droop: 0.022, tip: 0xe2c28a, root: 0.42, sway: 0.001 });
    const mEar = mk(EAR, { len: 0.02, shells: SHELLS, density: 300, curl: 0.9, thick: 0.6, droop: 0.003, tip: 0x8a5d42, root: 0.4 });
    const mEarIn = mk(EAR_IN, { len: 0.014, shells: SHELLS, density: 300, curl: 0.4, thick: 0.66, tip: 0x5a3a24, root: 0.55 });
    const mBib = mk(BEARD, { len: 0.034, shells: SHELLS, density: 210, curl: 1.1, thick: 0.66, droop: 0.03, tip: 0xc39068, root: 0.42, sway: 0.004 });
    const mPad = new THREE.MeshStandardMaterial({ color: 0xe6d5b6, roughness: 1, bumpMap: furTex || null, bumpScale: 0.4 });
    this.furMats = [mBody, mHead, mEar, mEarIn, mBib];

    // ── 胴: 下ぶくれの洋なし形 ──
    const torso = this.torso = new THREE.Group(); body.add(torso); torso.position.y = 0.33;
    const tg = ellipsoid(0.235, 0.26, 0.2, 30, (x, y, z, ux, uy) => { const k = 1 + Math.max(0, -uy) * 0.22 - Math.max(0, uy) * 0.2; return [x * k, y, z * k + Math.max(0, -uy) * 0.015]; });
    torso.add(furPart(tg, mBody, 30));
    const tail = furPart(ellipsoid(0.055, 0.05, 0.05, 12), mBody, 30); tail.position.set(0, -0.14, -0.21); torso.add(tail);

    // ── 足 ──
    this.legs = [];
    for (const sx of [-1, 1]) {
      const hip = new THREE.Group(); hip.position.set(sx * 0.13, 0.17, 0.02); body.add(hip);
      const lg = ellipsoid(0.098, 0.115, 0.125, 18, (x, y, z, ux, uy, uz) => [x, y, z + Math.max(0, -uy) * 0.05 * (uz > 0 ? 1 : 0.3)]);
      const leg = furPart(lg, mBody, 30); leg.position.set(0, -0.08, 0.03); hip.add(leg);
      // 足裏の肉球（クリーム色）と、片足だけのピンクの刺しゅう
      const sole = new THREE.Mesh(ellipsoid(0.074, 0.084, 0.113, 22), mPad); sole.position.set(0, -0.138, 0.07); hip.add(sole);
      if (sx < 0) {
        const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
        g.fillStyle = '#f0e2c8'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#f2a9c0'; g.beginPath(); g.arc(64, 70, 30, 0, 7); g.fill(); g.beginPath(); g.ellipse(46, 36, 9, 20, -0.2, 0, 7); g.fill(); g.beginPath(); g.ellipse(82, 36, 9, 20, 0.2, 0, 7); g.fill();
        g.fillStyle = '#d9779b'; g.beginPath(); g.arc(54, 66, 3.5, 0, 7); g.arc(74, 66, 3.5, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 78, 7, 0, 7); g.fill();
        g.strokeStyle = '#e58fb0'; g.lineWidth = 3; g.strokeRect(22, 96, 84, 14);
        const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
        const patch = new THREE.Mesh(new THREE.CircleGeometry(0.034, 20), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.9 })); patch.rotation.x = 0.67; patch.position.set(0, -0.182, 0.1715); hip.add(patch);
      }
      this.legs.push(hip);
    }
    // ── 腕 ──
    this.arms = [];
    for (const sx of [-1, 1]) {
      const sh = new THREE.Group(); sh.position.set(sx * 0.2, 0.44, 0.03); body.add(sh);
      const ag = ellipsoid(0.075, 0.15, 0.08, 16, (x, y, z, ux, uy) => { const k = 1 + Math.max(0, -uy) * 0.12; return [x * k, y, z * k]; });
      const arm = furPart(ag, mBody, 30); arm.position.set(sx * 0.02, -0.12, 0.01); sh.add(arm);
      const pad = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10), mPad); pad.scale.set(1, 0.5, 1.05); pad.position.set(sx * 0.02, -0.262, 0.03); sh.add(pad);
      sh.rotation.z = sx * 0.22;
      const hand = new THREE.Group(); hand.position.set(sx * 0.02, -0.27, 0.05); sh.add(hand);
      this.arms.push(sh); (this.hands || (this.hands = [])).push(hand);
    }

    // ── 頭 ──
    const neck = this.neck = new THREE.Group(); neck.position.set(0, 0.6, 0.01); body.add(neck);
    const head = this.head = new THREE.Group(); head.position.set(0, 0.185, 0.0); neck.add(head);
    const hg = ellipsoid(0.254, 0.262, 0.24, 38, (x, y, z, ux, uy, uz) => { const cheek = 1 + Math.max(0, -uy) * 0.07; return [x * cheek, y, z + Math.max(0, uz) * Math.max(0, uy) * 0.012]; });
    head.add(furPart(hg, mHead, 30));
    // 耳: 表も裏もこげ茶。大きくて、先が前へ折れて垂れる
    this.ears = [];
    for (const sx of [-1, 1]) {
      // 頭の上かどの丸みに沿って付く、横に広くて丸い耳。ふちが前へ折れる
      const ear = new THREE.Group(); ear.position.set(sx * 0.196, 0.196, -0.02); ear.rotation.set(0.12, sx * 0.42, -sx * 0.82); head.add(ear);
      const cup = (x, y, z, ux, uy, uz) => { const rr = ux * ux + Math.max(0, uy) ** 2; return [x * (1 - Math.max(0, uy) * 0.06), y, z + rr * 0.036 - (uz > 0 ? (1 - rr) * 0.016 : 0)]; };
      ear.add(furPart(ellipsoid(0.138, 0.112, 0.034, 28, cup), mEar, 24));
      const ei = furPart(ellipsoid(0.102, 0.078, 0.01, 22, (x, y, z, ux, uy) => [x, y, z + (ux * ux + Math.max(0, uy) ** 2) * 0.02]), mEarIn, 14); ei.position.set(0, 0.004, 0.014); ear.add(ei);
      this.ears.push(ear);
    }
    // 口もと: クリーム色の短い毛。前へ丸く突き出る
    const muz = new THREE.Group(); muz.position.set(0, -0.1, 0.196); head.add(muz);
    const mg = ellipsoid(0.122, 0.108, 0.102, 40, (x, y, z, ux, uy, uz) => [x * (1 + Math.max(0, -uy) * 0.05), y, uz < 0 ? z * 0.4 : z]);
    const mz = new THREE.Mesh(mg, new THREE.MeshPhysicalMaterial({ color: 0xf1e7d6, roughness: 0.82, bumpMap: furTex || null, bumpScale: 0.35, sheen: 0.4, sheenColor: 0xfff4e4, sheenRoughness: 0.7 })); mz.castShadow = mz.receiveShadow = true; muz.add(mz);
    this.muz = muz;
    // 鼻: 茶色のベルベット。丸みのある逆三角
    const nose = new THREE.Mesh(ellipsoid(0.04, 0.032, 0.02, 24, (x, y, z, ux, uy) => [x * (1 - Math.max(0, -uy) * 0.16), y, z]), new THREE.MeshStandardMaterial({ color: NOSE, roughness: 1, metalness: 0 }));
    nose.position.set(0, 0.036, 0.0935); muz.add(nose); nose.castShadow = true;
    // 口: 細い刺しゅう糸。鼻の下へ 1 本、そこから左右へ、ごくゆるく丸まる
    const thread = new THREE.MeshStandardMaterial({ color: THREAD, roughness: 0.9 });
    const onMuz = (x, y) => { // 口もとの楕円体の表面（前側）に乗せる
      const wide = 1 + Math.max(0, -y / 0.108) * 0.05, nx = x / (0.122 * wide), ny = y / 0.108; const zz = Math.sqrt(Math.max(0.02, 1 - nx * nx - ny * ny)) * 0.102; return new THREE.Vector3(x, y, zz + 0.0028);
    };
    const line = (pts, r = 0.0019) => { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => onMuz(p[0], p[1]))), 14, r, 6), thread); muz.add(m); return m; };
    line([[0, 0.006], [0, -0.006], [0, -0.017]]);
    this.mouthL = line([[0, -0.017], [-0.011, -0.0212], [-0.024, -0.0216], [-0.036, -0.0182]], 0.0022);
    this.mouthR = line([[0, -0.017], [0.011, -0.0212], [0.024, -0.0216], [0.036, -0.0182]], 0.0022);
    // 目: 黒い瞳のまわりに青い輪。つやのあるドーム
    const irisMat = new THREE.MeshPhysicalMaterial({ color: IRIS, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 });
    const pupilMat = new THREE.MeshPhysicalMaterial({ color: 0x050506, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03 });
    const glint = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.eyes = []; this.brows = [];
    for (const sx of [-1, 1]) {
      const eye = new THREE.Group(); eye.scale.setScalar(1.12); eye.userData.eye = 1; eye.position.set(sx * 0.131, -0.046, 0.2295); eye.rotation.set(0.02, sx * 0.42, 0); head.add(eye);
      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0285, 28, 16), irisMat); iris.scale.z = 0.36; eye.add(iris);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0234, 24, 14), pupilMat); pupil.scale.z = 0.7; pupil.position.z = 0.0016; eye.add(pupil);
      const gl = new THREE.Mesh(new THREE.SphereGeometry(0.0052, 10, 8), glint); gl.scale.set(1, 1, 0.4); gl.position.set(-0.006, 0.0095, 0.0172); eye.add(gl);
      const gl2 = new THREE.Mesh(new THREE.SphereGeometry(0.0024, 8, 6), glint); gl2.scale.set(1, 1, 0.4); gl2.position.set(0.007, -0.006, 0.0178); eye.add(gl2);
      // まゆは付けない（写真の子たちには、はっきりしたまゆがない）。動きのための節だけ残す
      const brow = new THREE.Group(); brow.position.set(sx * 0.119, 0.04, 0.2); brow.rotation.set(0.35, sx * 0.36, -sx * 0.16); head.add(brow);
      this.eyes.push(eye); this.brows.push(brow);
    }
    // ── 胸の長いひげ ──
    const bib = furPart(ellipsoid(0.17, 0.12, 0.085, 22, (x, y, z, ux, uy, uz) => [x * (1 - Math.max(0, -uy) * 0.25), y, uz < 0 ? z * 0.3 : z]), mBib, 34);
    bib.position.set(0, 0.47, 0.135); body.add(bib);
    this.beardMat = beardMaterial();
    const beard = this.beard = new THREE.Mesh(beardGeometry(big ? 99 : 4242, big), this.beardMat); beard.position.set(0, 0.615, 0.02); beard.castShadow = true; beard.frustumCulled = false; body.add(beard);
    // あごひげ: 口のすぐ下の三角から生える
    const chin = furPart(ellipsoid(0.105, 0.04, 0.06, 16), mBib, 34); chin.position.set(0, -0.205, 0.17); head.add(chin);
    // 口のすぐ下へ、三角に食いこむ毛
    const wedge = furPart(ellipsoid(0.05, 0.036, 0.03, 18, (x, y, z, ux, uy) => [x * (1 - Math.max(0, uy) * 0.75), y, z]), mBib, 30); wedge.position.set(0, -0.088, 0.058); wedge.rotation.x = 0.55; muz.add(wedge);
    const cb = this.chinBeard = new THREE.Mesh(beardGeometry(big ? 71 : 1717, false), this.beardMat); cb.scale.set(0.42, 0.62, 0.52); cb.position.set(0, -0.122, 0.158); cb.castShadow = true; cb.frustumCulled = false; head.add(cb);

    // ── 持ち物 ──
    if (opt.gadget === 'orb') { // 紫の玉（しらべる道具）
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.066, 0.025, 20), new THREE.MeshStandardMaterial({ color: 0xe8e8ee, roughness: 0.4 })); g.add(base);
      this.orbMat = new THREE.MeshPhysicalMaterial({ color: 0x5a3fa0, roughness: 0.08, transmission: 0, transparent: true, opacity: 0.82, emissive: 0x4a2fa0, emissiveIntensity: 0.25, clearcoat: 1 });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.06, 20, 14), this.orbMat); dome.position.y = 0.012; g.add(dome);
      g.position.set(-0.03, -0.01, 0.07); g.rotation.x = 0.9; this.hands[1].add(g); this.gadget = g;
    } else if (opt.gadget === 'wrist') { // 白い腕輪（ちからの道具）
      const g = new THREE.Group(); const wm = new THREE.MeshStandardMaterial({ color: 0xefeee8, roughness: 0.35 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.02, 10, 24), wm); ring.rotation.x = Math.PI / 2; g.add(ring);
      const face = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.03, 16), wm); face.rotation.z = Math.PI / 2; face.position.x = -0.09; g.add(face);
      this.wristLight = new THREE.MeshStandardMaterial({ color: 0xb9a8ff, emissive: 0x8a70ff, emissiveIntensity: 0.3, roughness: 0.2 });
      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), this.wristLight); lens.position.x = -0.108; g.add(lens);
      g.position.set(0, 0.06, -0.03); this.hands[0].add(g); this.gadget = g;
    }
    root.traverse(o => { if (o.isMesh && !o.isInstancedMesh && o !== this.beard) o.castShadow = true; });

    root.traverse(o => { if (o.isInstancedMesh && o.userData.n) this.shells.push(o); });
    // 動きの状態
    this.t = Math.random() * 10; this.walk = 0; this.sit = 0; this.punchT = -1; this.eatT = -1; this.waveT = -1; this.squash = 0; this.lean = 0; this.headYaw = 0; this.headPitch = 0; this.happy = 0;
    this.footY = 0.05; this.lift = [0, 0]; this.prevVel = new THREE.Vector3(); this.swing = new THREE.Vector3();
  }
  /** 遠さに合わせて毛をかんたんにする。h = 描く画面の高さ（画素） */
  lod(cam, h) {
    const g = this.group, c = cam.position, s = g.scale.x, d = Math.max(0.2, Math.hypot(g.position.x - c.x, g.position.y + s * 0.7 - c.y, g.position.z - c.z));
    const ppu = h / (2 * d * Math.tan(cam.fov * Math.PI / 360)) * s, raw = Math.log2(2.7 * 220 / ppu), L = this.L;
    L.lod.value = Math.max(0, Math.min(2.9, raw)); const so = Math.max(0, Math.min(1, (raw - 2.6) / 1.2)), k = L.solid.value = so * so * (3 - 2 * so);
    const N = k >= 1 ? 4 : Math.round(SHELLS / (1 + L.lod.value * 0.45)); if (N !== this.N) { this.N = N; for (const m of this.furMats) m.userData.u.uShells.value = N; for (const m of this.shells) m.count = Math.min(N, m.instanceMatrix.count); }
    for (const m of this.furMats) m.bumpScale = 0.6 * Math.max(0, 1 - raw * 0.5);
    // ひげは、本数をへらして太くする。目は、遠くでも表情がわかるように少し大きくする
    const f = Math.max(1, Math.min(7, 2.4 / (0.014 * ppu))); this.beardMat.userData.u.uFat.value = f; for (const b of [this.beard, this.chinBeard]) b.geometry.setDrawRange(0, Math.floor(820 / Math.pow(f, 0.85)) * 78);
    for (const e of this.eyes) e.scale.setScalar(1.12 * (1 + 0.45 * k));
  }
  punch() { if (this.punchT < 0) this.punchT = 0; }
  eat() { this.eatT = 0; }
  wave() { this.waveT = 0; }
  land(v) { this.squash = Math.min(0.35, v * 0.03); }
  /** st: {speed, moving, air, steer, lat(横にかかる力), acc, row, pedal, brace, vy, sit(0/1), drive, lookYaw, lookPitch, vx, vz} */
  update(dt, st) {
    this.t += dt; shared.uTime.value += dt * 0.5;
    const t = this.t, sp = st.speed || 0;
    this.walk += dt * (5.5 + sp * 2.9) * (st.moving ? 1 : 0);
    const amp = st.moving ? Math.min(1, sp / 2.2) : 0;
    this.sit += ((st.sit ? 1 : 0) - this.sit) * Math.min(1, dt * 7);
    const sit = this.sit, w = this.walk, sw = Math.sin(w) * amp, air = st.air ? 1 : 0;
    this.squash *= Math.exp(-dt * 9);
    // 体: 歩くと左右にゆれる（ぬいぐるみのよちよち歩き）。着地でつぶれる
    const M = st.man || NONE, hop = M.hop === undefined ? 0 : Math.sin(Math.min(1, M.hop / 0.18) * Math.PI) * 0.16, hold = M.hold || 0, lat = st.lat || 0, bow = M.bow || 0, wipe = M.wipe || 0, bob = Math.abs(Math.cos(w)) * 0.035 * amp, breathe = Math.sin(t * 1.6) * 0.006;
    this.body.rotation.z = Math.sin(w) * 0.09 * amp - lat * 0.16 + (M.balance ? Math.sin(t * 5) * 0.07 * M.balance : 0) + (wipe ? (M.leg ? -1 : 1) * -0.1 * wipe : 0);
    this.lean += ((st.moving ? Math.min(0.2, sp * 0.04) : 0) - this.lean) * Math.min(1, dt * 6);
    if (st.kit) this.kit = st.kit; const kw = this.kw = (this.kw || 0) + ((st.kit ? 1 : 0) - (this.kw || 0)) * Math.min(1, dt * 6); // 運転席の道具に、手足を合わせる度合い
    const pitch = this.body.rotation.x = this.lean + kw * 0.2 - sit * 0.06 + air * -0.1 + bow + wipe * 0.16 + hold * 0.1 + (st.row === undefined ? 0 : Math.cos(st.row) * 0.2) + (st.acc || 0) * -0.012;
    const sq = this.squash + hop; this.body.scale.set(this.scale * (1 + sq * 0.5), this.scale * (1 - sq + breathe), this.scale * (1 + sq * 0.5));
    // 足: 左右それぞれの床の高さに合わせる。いちばん低い足の裏が、ちょうど床にふれる高さに体を置く
    let need = -1; const fl = st.floor;
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, hip = this.legs[i];
      hip.rotation.x = -sit * 1.42 + (1 - sit) * (Math.sin(w + (i ? Math.PI : 0)) * 0.75 * amp - air * 0.4);
      if (st.pedal !== undefined) { const a = st.pedal + i * Math.PI; hip.rotation.x = -1.02 + Math.sin(a) * 0.36; }
      hip.rotation.z = sit * s * 0.22 * (st.pedal === undefined ? 1 : 0.3); hip.rotation.y = sit * s * 0.3;
      if (wipe) { const me = M.leg === i ? wipe : 0; hip.rotation.x -= me * 1.25; hip.rotation.y += me * s * -0.35 + Math.sin((M.pat || 0) * 34) * 0.09 * me; }
      hip.position.z = 0.02; if (kw > 0.01) { const p = this.kit.press[i] * 0.045; hip.rotation.x += (-1.0 - pitch - hip.rotation.x) * kw; hip.rotation.y *= 1 - kw; hip.rotation.z *= 1 - kw; hip.position.z += 0.84 * p * kw; }
      hip.rotation.x -= pitch * (1 - sit); // おじぎをしても、足はまっすぐ立つ
      const d = fl && !air && !sit ? fl[i] / this.scale : 0, up = Math.max(0, Math.min(0.2, d)); this.lift[i] += (up - this.lift[i]) * Math.min(1, dt * 18);
      hip.position.y = 0.17 + sit * 0.02 + this.lift[i] - (kw > 0.01 ? 0.54 * 0.045 * this.kit.press[i] * kw : 0); const th = hip.rotation.x + pitch, c = Math.cos(th), n = Math.sin(th), low = Math.min(-0.138 * c - 0.07 * n - Math.hypot(0.084 * c, 0.113 * n), -0.08 * c - 0.03 * n - Math.hypot(0.133 * c, 0.168 * n));
      need = Math.max(need, d - (0.17 + (hip.position.y - 0.17) * Math.cos(pitch) + low));
    }
    if (sit > 0.01) need = Math.max(need, -0.045); /* おしりと足が、すわる面にふれる高さ */ const down = !air || sit > 0.3; if (kw > 0.01) need += (-0.05 - need) * kw;
    if (down) this.footY += (need - this.footY) * Math.min(1, dt * 30); if ((need > this.footY || kw > 0.5) && down) this.footY = need;
    // おじぎは、足の付け根を中心に折る
    this.body.position.set(0, (this.footY + 0.17 - 0.17 * Math.cos(pitch)) * this.scale + bob * 0.35, -0.17 * Math.sin(pitch) * this.scale);
    // 腕
    let pun = 0; if (this.punchT >= 0) { this.punchT += dt * 3.6; pun = Math.sin(Math.min(1, this.punchT) * Math.PI); if (this.punchT >= 1) this.punchT = -1; }
    let eat = 0; if (this.eatT >= 0) { this.eatT += dt * 0.55; eat = Math.sin(Math.min(1, this.eatT) * Math.PI) > 0.2 ? 1 : 0; if (this.eatT >= 1) this.eatT = -1; }
    let wave = 0; if (this.waveT >= 0) { this.waveT += dt * 0.7; wave = 1; if (this.waveT >= 1) this.waveT = -1; }
    this.happy += ((eat || wave || M.happy ? 1 : 0) - this.happy) * Math.min(1, dt * 5);
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, a = this.arms[i];
      let rx = Math.sin(w + (i ? 0 : Math.PI)) * 0.6 * amp - sit * 0.5 - air * 1.0, rz = s * (0.22 + sit * 0.12 + air * 0.5);
      if (st.drive) { const q = clampS(st.steer || 0); rx = -1.15 + s * q * 0.42; rz = s * 0.1 - q * 0.22; } // ハンドルに両手。切ると、片手が上がり、片手が下がる
      if (st.brace) { rx = -0.95; rz = s * 0.16 - lat * 0.1; } // となりの席: 前につかまる
      if (st.row !== undefined) { rx = -1.05 + Math.sin(st.row) * 0.5; rz = s * 0.35; }
      if (M.hop !== undefined && !sit) { rx = -2.3 * Math.sin(Math.min(1, M.hop * 1.1) * Math.PI); rz = s * 0.35; }
      if (M.balance) { rx += (-0.1 - rx) * M.balance; rz += (s * (1.25 + Math.sin(t * 5) * 0.18) - rz) * M.balance; }
      if (M.reach && i === 1) { rx += (-2.2 - rx) * M.reach; rz += (s * 0.05 - rz) * M.reach; }
      if (hold && (!M.pat || i === (M.pat > 0 ? 1 : 0))) { rx += (-1.62 + Math.sin(t * 2.2) * 0.03 - rx) * hold; rz += (-s * (M.pat ? 0.1 : 0.3) - rz) * hold; } // 両手で、そっとはさむ
      if (i === 0 && pun) { rx = -1.9 * pun; rz = s * 0.05; }
      if (eat) { rx = -1.7 + Math.sin(t * 14) * 0.12; rz = -s * 0.55; }
      if (M.join) { rx += (-1.3 - bow * 0.15 - rx) * M.join; rz += (-s * 0.72 - rz) * M.join; }
      if (M.toss && i === 1) { rx = -1.7 * M.toss; rz = s * 0.05; }
      if (M.ring) { rx += (-2.35 + M.pull * 0.22 - rx) * M.ring; rz += (-s * 0.5 - rz) * M.ring; }
      if (bow && !M.join) { rx += -bow * 0.75 * (1 - sit); rz *= 1 - 0.4 * bow; }
      if (wipe && i === M.leg) { rx = -1.05 * wipe + Math.sin((M.pat || 0) * 34) * 0.22; rz = -s * 0.1; }
      if (i === 1 && wave) { rx = -0.2; rz = s * (2.3 + Math.sin(t * 12) * 0.35); }
      const ab = this.ab || (this.ab = [{ x: 0, z: -0.22 }, { x: 0, z: 0.22 }]), q = ab[i]; q.x += (rx - q.x) * Math.min(1, dt * 16); q.z += (rz - q.z) * Math.min(1, dt * 16); a.rotation.set(q.x, 0, q.z); a.scale.y = 1;
      if (kw > 0.01) { // 手のひらを、ハンドルの輪へ。とどかない分は、ぬいぐるみの腕が少しのびる
        if (!i) this.body.updateWorldMatrix(true, false); const p = this.body.worldToLocal(_ka.copy(this.kit.hands[i])).sub(a.position), l = p.length() || 1; _kb.set(s * 0.02, -0.275, 0.03); const l0 = _kb.length(), e = Math.max(0.75, Math.min(1.5, l / l0)); _kb.y *= e; _kb.normalize(); a.quaternion.slerp(_kq.setFromUnitVectors(_kb, p.divideScalar(l)), kw); a.scale.y = 1 + (e - 1) * kw;
      }
    }
    this.torso.rotation.y = pun * -0.35;
    // 頭: 見ている方へ少し向く。歩くとゆれる。食べるとこくこく
    this.headYaw += ((st.lookYaw || 0) - this.headYaw) * Math.min(1, dt * 5);
    this.headPitch += ((st.lookPitch || 0) - this.headPitch) * Math.min(1, dt * 5);
    this.neck.rotation.y = (M.bow || M.join ? 0 : this.headYaw) + (wipe ? (M.leg ? 1 : -1) * 0.25 * wipe : 0) + Math.sin(t * 0.37) * 0.05 * (1 - amp);
    this.neck.rotation.x = bow * 0.22 + wipe * 0.42 + (M.ring ? -0.3 * M.ring : 0) + this.headPitch * (1 - Math.min(1, bow * 2)) + Math.sin(w * 2) * 0.035 * amp + (eat ? Math.sin(t * 14) * 0.07 + 0.12 : 0) + sit * 0.05;
    this.neck.rotation.x -= kw * 0.2; this.neck.position.z = 0.01 - kw * 0.05;
    this.neck.rotation.z = -Math.sin(w) * 0.07 * amp + Math.sin(t * 0.53) * 0.025;
    // 耳: ぴくっと動く
    const tw = Math.max(0, Math.sin(t * 0.9 + 1) - 0.94) * 4;
    this.ears[0].rotation.z = 0.82 + tw * 0.5 + this.happy * 0.1; this.ears[1].rotation.z = -0.82 - Math.max(0, Math.sin(t * 0.7) - 0.96) * 6 - this.happy * 0.1;
    // まゆ: うれしいと少し上がる
    for (let i = 0; i < 2; i++) { const s = i ? 1 : -1; this.brows[i].position.y = 0.04 + this.happy * 0.008; this.brows[i].rotation.z = -s * (0.16 - this.happy * 0.1); }
    // ひげと毛のゆれ: 動きの変化と風で遅れてゆれる
    const ax = ((st.vx || 0) - this.prevVel.x), az = ((st.vz || 0) - this.prevVel.z); this.prevVel.set(st.vx || 0, 0, st.vz || 0);
    const cy = Math.cos(-this.group.rotation.y), sy = Math.sin(-this.group.rotation.y);
    const lx = ax * cy + az * sy, lz = -ax * sy + az * cy; // 体の向きに合わせる
    this.swing.x += (-lx * 0.02 - this.swing.x * 14 * dt); this.swing.z += (-lz * 0.02 - sp * 0.012 * dt * 60 * 0.05 - this.swing.z * 14 * dt);
    const su = this.beardMat.userData.u.uSwing.value; su.set(this.swing.x + Math.sin(w) * 0.012 * amp, 0, this.swing.z - amp * 0.03 - air * 0.0);
    su.y = air * 0.03 + bob * 0.3;
    if (this.orbMat) this.orbMat.emissiveIntensity = 0.25 + (st.sense || 0) * 1.6 + Math.sin(t * 3) * 0.05;
    if (this.wristLight) this.wristLight.emissiveIntensity = 0.3 + pun * 2.5;
  }
  static setWind(x, z) { shared.uWind.value.set(x, 0, z); }
}
