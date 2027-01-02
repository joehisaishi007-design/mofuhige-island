// 人の体を描く。骨 25 本の姿勢を 1 人ずつ計算し、まとめて 1 枚の絵（テクスチャ）で GPU にわたす。
// 形・服・肌・髪は MakeHuman の CC0 データから作った assets/people.bin と assets/people/*.webp。
import * as THREE from 'three';
import { patched } from './surface.js';
import { assetBytes, assetImage, gunzip } from './asset.js';
import { dress, hairAxis, HANG } from './kimono.js';

const NB = 25, COLS = NB * 3 + 6;
// 骨の番号
const HIPS = 0, SP1 = 1, SP2 = 2, CHEST = 3, NECK = 4, HEAD = 5, JAW = 6, L0 = 7, R0 = 16; // 片がわ: 鎖骨 上腕 前腕 手 指 もも すね 足 つま先
const D = Math.PI / 180;
/** 1 周期の角度の表（度）をなめらかにつなぐ */
function lut(keys) { const n = 64, o = new Float32Array(n), K = keys.length, at = i => { const q = keys[((i % K) + K) % K]; return [q[0] + Math.floor(i / K), q[1]]; };
  for (let j = 0; j < n; j++) { const t = j / n; let i = 0; while (i < K - 1 && keys[i + 1][0] <= t) i++; const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), u = (t - b[0]) / (c[0] - b[0]), h = c[0] - b[0], m1 = (c[1] - a[1]) / (c[0] - a[0]) * h, m2 = (d[1] - b[1]) / (d[0] - b[0]) * h, u2 = u * u, u3 = u2 * u; o[j] = ((2 * u3 - 3 * u2 + 1) * b[1] + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * c[1] + (u3 - u2) * m2) * D; } return o; }
const smp = (T, t) => { t = (t - Math.floor(t)) * 64; const i = t | 0, f = t - i; return T[i & 63] * (1 - f) + T[(i + 1) & 63] * f; };
// 歩き・走りの関節の角度（歩行分析の平均的な曲線。0 = かかとがつく時）
const WALK = { hip: lut([[0, 24], [.12, 19], [.3, 2], [.5, -12], [.62, -2], [.74, 17], [.87, 27]]), knee: lut([[0, 4], [.13, 16], [.28, 8], [.42, 4], [.54, 14], [.64, 42], [.73, 60], [.84, 36], [.94, 6]]), ank: lut([[0, 2], [.07, -6], [.2, 3], [.45, 10], [.6, -16], [.72, -3], [.85, 3]]) };
const RUN = { hip: lut([[0, 34], [.15, 18], [.38, -12], [.55, 2], [.75, 42], [.9, 42]]), knee: lut([[0, 22], [.12, 38], [.35, 18], [.52, 72], [.66, 104], [.85, 46], [.95, 22]]), ank: lut([[0, 2], [.15, 14], [.36, -20], [.55, -8], [.8, 4]]) };

const VHEAD = `attribute vec4 aMeta, aJ, aW; attribute float iSlot; uniform highp sampler2D tPose; flat varying vec4 vM; flat varying vec3 vC1, vC2, vC3; flat varying vec4 vPar; varying vec3 vRest;
  mat4 bone_(float b){ int c = int(b + 0.5) * 3, s = int(iSlot + 0.5); vec4 r0 = texelFetch(tPose, ivec2(c, s), 0), r1 = texelFetch(tPose, ivec2(c + 1, s), 0), r2 = texelFetch(tPose, ivec2(c + 2, s), 0); return mat4(vec4(r0.x, r1.x, r2.x, 0.0), vec4(r0.y, r1.y, r2.y, 0.0), vec4(r0.z, r1.z, r2.z, 0.0), vec4(r0.w, r1.w, r2.w, 1.0)); }
  mat4 skin_(){ return bone_(aJ.x) * aW.x + bone_(aJ.y) * aW.y + bone_(aJ.z) * aW.z + bone_(aJ.w) * aW.w; }
  vec3 hang_(vec3 p){ if (aMeta.x < 5.5 || aMeta.z < 11.5 || aMeta.z > 12.5) return vec3(0.0); vec3 ax = normalize(mat3(bone_(aJ.x)) * vec3(sign(p.x) * 0.51, -0.48, 0.715)), bk = normalize(mat3(bone_(0.0)) * vec3(0.0, 0.0, -1.0)); return normalize(vec3(0.0, -1.0, 0.0) + bk * 0.75 * smoothstep(0.35, 1.0, -ax.y)) * aMeta.w * ${(HANG / 255).toFixed(6)}; }\n`; // たもと: 腕がどう動いても、布の重さで真下へ垂れる

export class Crowd {
  constructor(scene, renderer, max) {
    this.scene = scene; this.r = renderer; this.max = max; this.ready = false; this.meshes = []; this.chars = []; this.near = 13; this.mid = 42; this.t = 0;
    this.data = new Float32Array(COLS * max * 4); this.tex = new THREE.DataTexture(this.data, COLS, max, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true;
    this.free = Array.from({ length: max }, (_, i) => max - 1 - i); this.live = new Array(max).fill(null);
    this.group = new THREE.Group(); this.group.frustumCulled = false; scene.add(this.group);
    this.R = Array.from({ length: NB }, () => new Float32Array(9)); this.H = Array.from({ length: NB }, () => new Float32Array(9)); this.P = Array.from({ length: NB }, () => new Float32Array(3));
  }
  async load(onStep) {
    const buf = await gunzip(await assetBytes('people.bin')), n = new DataView(buf).getUint32(0, true), I = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), base = 4 + n; onStep && onStep(0.3);
    // 種類（肌とそのほか）で 2 組に分ける
    const isA = l => l.startsWith('skin') || l === '@misc', A = [], B = [], map = I.layers.map(l => { const q = isA(l) ? A : B; q.push(l); return q.length - 1; });
    const big = !this.small, sA = big ? 1024 : 512, sB = big ? 1024 : 256; this.tA = this.layers(sA, A.length); this.tB = this.layers(this.hi ? 1024 : sB === 256 ? 256 : 512, B.length);
    let done = 0; await Promise.all(I.layers.map(async (l, i) => { const im = await assetImage(`people/${String(i).padStart(2, '0')}.webp`); this.blit(im, isA(l) ? this.tA : this.tB, map[i]); onStep && onStep(0.3 + 0.7 * ++done / I.layers.length); }));
    for (const t of [this.tA, this.tB]) { t.texture.generateMipmaps = true; this.blitEnd(t); }
    this.material();
    for (const c of I.chars) {
      let o = base + c.at; const nv = c.nv, at = (C, k) => { const a = new C(buf, o, nv * k); o += a.byteLength; o += (4 - (o - base) % 4) % 4; return a; };
      const P = at(Int16Array, 3), N = at(Int8Array, 3), U = at(Uint16Array, 2), M = at(Uint8Array, 4), J = at(Uint8Array, 4), W = at(Uint8Array, 4), ni = c.lod.reduce((a, b) => a + b, 0), X = new Uint16Array(buf, o, ni);
      let pos = new Float32Array(nv * 3); for (let i = 0; i < pos.length; i++) pos[i] = P[i] * c.q; let nor = new Int8Array(nv * 4); for (let i = 0; i < nv; i++) { nor[i * 4] = N[i * 3]; nor[i * 4 + 1] = N[i * 3 + 1]; nor[i * 4 + 2] = N[i * 3 + 2]; M[i * 4 + 1] = M[i * 4 + 1] === 255 ? 255 : map[M[i * 4 + 1]]; }
      const Q = dress(c, { pos, nor, uv: U, M, J, W, X }, this.small); pos = Q.pos; nor = Q.nor; // 着物の仕立てと、ほつれ毛を足す
      const at_ = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 4, true), uv: new THREE.BufferAttribute(Q.uv, 2, true), aMeta: new THREE.BufferAttribute(Q.M, 4), aJ: new THREE.BufferAttribute(Q.J, 4), aW: new THREE.BufferAttribute(Q.W, 4, true) };
      c.mesh = []; let s = 0; for (let l = 0; l < c.lod.length; l++) { const g = new THREE.InstancedBufferGeometry(); for (const k in at_) g.setAttribute(k, at_[k]); g.setIndex(new THREE.BufferAttribute(Q.X.slice(s, s + c.lod[l]), 1)); s += c.lod[l]; const sl = new THREE.InstancedBufferAttribute(new Float32Array(32), 1); sl.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iSlot', sl); g.instanceCount = 0;
        const m = new THREE.Mesh(g, this.mat); m.customDepthMaterial = this.depth; m.frustumCulled = false; m.castShadow = l < 2; m.receiveShadow = true; m.visible = false; this.group.add(m); c.mesh.push(m); }
      this.rig(c); c.kinds = c.kinds.split(' '); this.chars.push(c);
    }
    this.ready = true;
  }
  /** 体ごとの骨の長さと、「腕をまっすぐ下ろした形」への補正 */
  rig(c) {
    const H = c.heads.map(h => new THREE.Vector3(...h)), dn = new THREE.Vector3(0, -1, 0), q = new THREE.Quaternion(), m = new THREE.Matrix4(); c.h = c.heads; c.C = Array(NB).fill(null);
    const fix = (b, a, e, to = dn) => { q.setFromUnitVectors(H[e].clone().sub(H[a]).normalize(), to); m.makeRotationFromQuaternion(q); const e_ = m.elements; c.C[b] = new Float32Array([e_[0], e_[4], e_[8], e_[1], e_[5], e_[9], e_[2], e_[6], e_[10]]); };
    for (const s of [L0, R0]) { fix(s + 1, s + 1, s + 2); fix(s + 2, s + 2, s + 3); fix(s + 3, s + 3, s + 4); c.C[s + 4] = c.C[s + 3]; fix(s + 5, s + 5, s + 6); fix(s + 6, s + 6, s + 7); }
    // 手のひらを体の横へ向ける（親指が前）。ひじの曲がる向きは変えずに、腕の軸のまわりだけをひねる
    for (const s of [L0, R0]) { const sg = s === L0 ? 1 : -1, tw = (b, a) => { const C = c.C[b], x = Math.cos(a), y = Math.sin(a); c.C[b] = new Float32Array([x * C[0] + y * C[6], x * C[1] + y * C[7], x * C[2] + y * C[8], C[3], C[4], C[5], -y * C[0] + x * C[6], -y * C[1] + x * C[7], -y * C[2] + x * C[8]]); }; tw(s + 1, sg * 0.18); tw(s + 2, sg * 0.62); tw(s + 3, sg * 1.05); tw(s + 4, sg * 1.05); }
    c.hx = c.heads[L0 + 5][0]; c.legL = c.heads[L0 + 5][1] - c.heads[L0 + 7][1]; c.toe = Math.atan2(c.heads[L0 + 8][0] - c.heads[L0 + 7][0], c.fz0 = c.heads[L0 + 8][2] - c.heads[L0 + 7][2]);
    c.l1 = H[L0 + 5].distanceTo(H[L0 + 6]); c.l2 = H[L0 + 6].distanceTo(H[L0 + 7]); c.fy = c.heads[L0 + 7][1]; c.fz = c.heads[L0 + 8][2] - c.heads[L0 + 7][2]; c.hy = c.heads[L0 + 5][1]; c.eye = c.heads[HEAD][1] + (c.top - c.heads[HEAD][1]) * 0.42;
  }
  layers(size, n) { const t = new THREE.WebGLArrayRenderTarget(size, size, n, { depthBuffer: false }); t.texture.minFilter = THREE.LinearMipmapLinearFilter; t.texture.magFilter = THREE.LinearFilter; t.texture.generateMipmaps = false; t.texture.anisotropy = 6; t.texture.wrapS = t.texture.wrapT = THREE.ClampToEdgeWrapping; return t; }
  blit(img, rt, layer) {
    if (!this.bl) { this.bl = { s: new THREE.Scene(), c: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), m: new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D t; varying vec2 v; void main(){ gl_FragColor = texture2D(t, v); }', depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false }) }; const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.bl.m); q.frustumCulled = false; this.bl.s.add(q); }
    const t = new THREE.Texture(img); t.flipY = false; t.premultiplyAlpha = false; t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; this.bl.m.uniforms.t.value = t; const r = this.r, o = r.getRenderTarget(), ac = r.autoClear; r.setRenderTarget(rt, layer); r.render(this.bl.s, this.bl.c); r.setRenderTarget(o); r.autoClear = ac; t.dispose(); rt.last = [img, layer];
  }
  blitEnd(rt) { this.blit(rt.last[0], rt, rt.last[1]); rt.last = null; }
  material() {
    const U = { tPose: { value: this.tex }, tA: { value: this.tA.texture }, tB: { value: this.tB.texture } };
    this.mat = patched({ roughness: 0.8, metalness: 0, side: THREE.DoubleSide }, U, {
      vhead: VHEAD, vnormal: 'mat4 sk_ = skin_(); objectNormal = mat3(sk_) * normalize(objectNormal);',
      vertex: 'vRest = position; transformed = (sk_ * vec4(position, 1.0)).xyz + hang_(position); vM = aMeta; { int s = int(iSlot + 0.5); vC1 = texelFetch(tPose, ivec2(75, s), 0).rgb; vC2 = texelFetch(tPose, ivec2(76, s), 0).rgb; vC3 = texelFetch(tPose, ivec2(77, s), 0).rgb; vPar = texelFetch(tPose, ivec2(78, s), 0); } vPU = uv;',
      head: `flat varying vec4 vM; flat varying vec3 vC1, vC2, vC3; flat varying vec4 vPar; varying vec3 vRest; varying vec2 vPU; uniform highp sampler2DArray tA, tB; float kd, ha, vC_; vec3 tx; vec4 hs_ = vec4(0.0); varying vec3 vRN, vHT; flat varying vec3 vHx;
        vec3 lin_(vec3 c){ return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
        float seigaiha(vec2 p){ vec2 c = vec2(p.x + 0.5 * mod(floor(p.y), 2.0), p.y); vec2 f = fract(c) - vec2(0.5, 0.0); float r = length(f * vec2(1.0, 1.0)); return smoothstep(0.06, 0.02, abs(abs(r - 0.36) - 0.11)); }
        varying float vArm; float gK_ = 0.0, fH_ = 0.0; vec2 sk_ = vec2(0.0);
        float vn_(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + 1.0), f.x), f.y); }
        // 反物の上の位置: 着物は平らな布を縫いあわせたもの。身ごろは正面とうしろへ、袖は腕に沿って平らに広げる
        vec2 cq_(vec3 p, vec3 n){ if (vArm > 0.5) { vec2 a = vec2(0.695, -0.719), b = vec2(0.719, 0.695), r = vec2(abs(p.x), p.y); float v = abs(dot(vec2(n.x * sign(p.x), n.y), b)) > 0.72 ? p.z + 3.0 : dot(r, b); return vec2(sign(p.x) * dot(r, a), v); } vec2 o_ = p.y > vPar.z - 0.40 ? n.xz / max(length(n.xz), 0.01) * 1.08 : normalize(vec2(p.x * 0.8, p.z + 0.02)); return abs(o_.x) > 0.80 ? vec2(p.z + sign(p.x) * 0.31, p.y) : vec2(p.x + (o_.y < 0.0 ? 0.7 : 0.0), p.y); }
        // 折りじわ（高さ m）: 帯の下は裾へ流れ、袖は斜めにたるむ
        float fold_(vec3 p){ if (vArm > 0.5) { float u = dot(vec2(abs(p.x), p.y), vec2(0.695, -0.719)), v = dot(vec2(abs(p.x), p.y), vec2(0.719, 0.695)); return 0.0042 * vn_(vec2(u * 17.0 + v * 9.0 + p.z * 5.0, v * 5.0 - p.z * 7.0)) + 0.0016 * vn_(vec2(u * 46.0 - v * 13.0, v * 11.0 + p.z * 9.0)); }
          float lw = smoothstep(vPar.z - 0.35, vPar.z - 0.62, p.y), a = atan(p.x, p.z + 0.02) * 0.17; return mix(0.0022 * vn_(vec2(a * 34.0 + p.y * 9.0, p.y * 15.0 - a * 8.0)) + 0.0010 * vn_(vec2(a * 80.0 - p.y * 30.0, p.y * 28.0)), 0.0046 * vn_(vec2(a * 24.0 + 0.6 * sin(p.y * 5.0), p.y * 1.7)) + 0.0012 * vn_(vec2(a * 70.0, p.y * 4.0)), lw); }
        float pat_(vec2 q){ float p_ = 0.0; if (vPar.x < 1.5) return 0.0; if (vPar.x < 2.5) p_ = step(0.5, fract(q.x * 34.0)) * 0.16; else if (vPar.x < 3.5) p_ = seigaiha(q * 16.0) * 0.4; else if (vPar.x < 4.5) { vec2 Q = q * 9.0 + vec2(0.5 * mod(floor(q.y * 9.0), 2.0), 0.0), c = floor(Q), g = fract(Q) - 0.5; float r1 = h21(c + 3.0), r2 = h21(c + 11.0), s = 0.72 + 0.5 * r2; g = (g - (vec2(r2, r1) - 0.5) * 0.22) / s; float an = atan(g.y, g.x) + r1 * 6.28, r = length(g), pe = abs(cos(an * 2.5)), rim = 0.2 + 0.09 * sqrt(pe) - 0.035 * smoothstep(0.93, 1.0, pe), w = length(fwidth(vRest)) * 9.0 + 0.004;
          // 梅の花: 花びらのぼかし、しべ、花芯。ところどころは、つぼみと小枝
          float fl = smoothstep(w, -w, r - rim); fl *= 0.60 + 0.42 * smoothstep(0.05, 0.24, r); float st = smoothstep(0.92, 1.0, abs(cos(an * 7.5))) * step(0.04, r) * smoothstep(0.125, 0.11, r); fl *= 1.0 - 0.75 * st * smoothstep(0.03, 0.01, w); fl *= 1.0 - 0.7 * smoothstep(0.035, 0.025, r); fl *= 1.0 - 0.35 * smoothstep(0.10, 0.02, pe) * smoothstep(0.08, 0.2, r);
          float bud = smoothstep(w, -w, r - 0.10) * 0.55 + smoothstep(w + 0.012, 0.0, abs(g.x * 0.6 + g.y + 0.05 * sin(g.x * 14.0))) * step(r, 0.34) * 0.35; p_ = r1 > 0.80 ? bud : fl * 0.78; } else p_ = 0.2 * step(0.5, fract(q.x * 14.0)) + 0.2 * step(0.5, fract(q.y * 14.0)); return p_; }
        // 布目: 糸の太さのむら。遠くでは消える
        float weave_(vec2 q){ vec2 g = q * 900.0; float f = 1.0 - smoothstep(0.25, 0.8, max(fwidth(g.x), fwidth(g.y))); return 1.0 + (sin(g.x * 6.2832) * sin(g.y * 6.2832) * 0.10 * f) + (h21(floor(vec2(q.x * 260.0, 3.0))) + h21(floor(vec2(7.0, q.y * 260.0))) - 1.0) * 0.07 * (1.0 - smoothstep(0.4, 1.0, max(fwidth(q.x), fwidth(q.y)) * 260.0)); }
        // 髪の流れ: つむじ（まげ）を軸にした、毛筋の向きと並び
        vec4 strand_(vec3 p, vec3 n){ vec3 o = p - vec3(0.0, vHx.x, vHx.y), D = vec3(0.0, cos(vHx.z), -sin(vHx.z)), S = cross(D, vec3(1.0, 0.0, 0.0)); float a = atan(dot(o, S), o.x), w = dot(normalize(o), D); a += sin(w * 7.0 + a * 5.0) * 0.012; float fw = min(fwidth(a), 0.5), r = 0.0, k = 0.0; vec2 F = vec2(95.0, 330.0); for (int i = 0; i < 2; i++) { float x = a * F[i], q = floor(x), g = fract(x), h = mix(h21(vec2(q, float(i) + 3.0)), h21(vec2(q + 1.0, float(i) + 3.0)), g * g * (3.0 - 2.0 * g)), f = 1.0 - smoothstep(0.35, 1.1, fw * F[i]); r += (h - 0.5) * f * (i == 0 ? 0.9 : 0.8); k += (fract(x) - 0.5) * f; } vec3 T = normalize(D - n * dot(n, D) + 1e-5); return vec4(T, r); }`,
      color: `kd = floor(vM.x + 0.5); float ly = vM.y; bool a_ = kd < 0.5 || (kd > 2.5 && kd < 5.5); vec2 dx_ = dFdx(vPU), dy_ = dFdy(vPU); vec4 t_ = a_ ? textureGrad(tA, vec3(vPU, ly), dx_, dy_) : textureGrad(tB, vec3(vPU, ly), dx_, dy_);
        if (kd > 5.5) t_ = vec4(1.0); tx = t_.rgb; ha = t_.a; vec3 c_ = lin_(t_.rgb);
        if (kd < 0.5 && vEye.x > 0.0) { float S_ = vEye.x / 0.029; vec2 e_ = vec2(abs(vRest.x), vRest.y - vEye.y) / S_; sk_.x = smoothstep(0.022, 0.006, e_.x) * smoothstep(-0.058, -0.045, e_.y) * smoothstep(0.075, 0.03, e_.y) * step(0.0, vRest.z); // 鼻すじと額は、少しつやがある
          sk_.y = smoothstep(1.0, 0.72, length(vec2(e_.x / 0.027, (e_.y + 0.069) / 0.0125))) * smoothstep(1.75, 2.3, c_.r / max(c_.g, 0.004)) * step(0.0, vRest.z); float ln_ = vn_(vec2(vRest.x * 1500.0, vRest.y * 160.0)) - 0.5, ff_ = 1.0 - smoothstep(0.3, 0.9, fwidth(vRest.x) * 1500.0); c_ *= 1.0 + sk_.y * ln_ * 0.35 * ff_; // くちびるの、縦の細いしわ
          float ck_ = exp(-dot((e_ - vec2(0.040, -0.036)) / vec2(0.017, 0.014), (e_ - vec2(0.040, -0.036)) / vec2(0.017, 0.014))) * step(0.0, vRest.z); c_ *= mix(vec3(1.0), vec3(1.06, 0.90, 0.88), ck_ * 0.8); vec2 mo_ = floor(vRest.xy * 260.0 + vHx.x * 91.0), mf_ = fract(vRest.xy * 260.0 + vHx.x * 91.0) - 0.5; float mr_ = h21(mo_ + vEye.y * 7.0); c_ *= mix(vec3(1.0), vec3(0.52, 0.42, 0.36), step(0.9945, mr_) * smoothstep(0.20, 0.10, length(mf_)) * step(0.0, vRest.z)); } // ほほの赤みと、小さなほくろ
        if (kd < 0.5) { { float o_ = smoothstep(2.6, 6.0, c_.r / max(c_.b, 0.004)), y_ = dot(c_, vec3(0.30, 0.59, 0.11)); c_ = mix(c_, vec3(1.22, 0.94, 0.74) * y_, o_ * 0.55); } c_ *= mix(vec3(1.0), vC3, 0.6); { vec3 q_ = vRest * 55.0; float m_ = sin(q_.x + sin(q_.y * 1.3)) * sin(q_.y * 1.1 + sin(q_.z)) ; c_ *= vec3(1.0 + 0.035 * m_, 1.0 - 0.015 * m_, 1.0 - 0.02 * m_); if (vPar.y > 0.5 && vRest.y < 0.135) c_ = vRest.y < 0.014 ? vec3(0.30, 0.20, 0.11) : vec3(0.70, 0.69, 0.66) * (0.9 + 0.1 * smoothstep(0.0, 0.004, abs(vRest.y - 0.12))); if (vHx.x > 0.0) c_ = mix(c_, vHair * 0.6, smoothstep(0.0, 0.012, vHx.y - 0.012 - vRest.z) * smoothstep(-0.035, -0.015, vRest.y - vHx.x) * smoothstep(0.074, 0.066, abs(vRest.x))); }
          if (vPar.y > 0.5 && abs(vRest.x) < 0.24 && vRest.y < vPar.z + 0.03 && vRest.y > vPar.z - 0.5) { float w_ = max(0.0, (vRest.y - vPar.z + 0.02) * 0.62), l_ = abs(vRest.x) - w_; vec3 in_ = l_ < 0.016 ? vec3(0.82, 0.80, 0.75) : vC1 * 0.75; float e_ = fwidth(l_); c_ = mix(c_, in_ * (0.75 + 0.25 * smoothstep(0.0, 0.004, abs(l_ - 0.016))), smoothstep(-e_, e_, l_)); kd = l_ > 0.0 ? 1.0 : 0.0; vC_ = 1.0; } }
        else if (kd < 1.5) { if (vPar.x > 0.5) { c_ = pow(c_, vec3(0.8)) * (vM.z > 6.5 ? vC2 : vC1) * 1.12;
            if (vPar.x > 1.5) { vec2 q = vPar.y > 0.5 ? cq_(vRest, normalize(vRN)) : vec2(atan(vRest.x, vRest.z + 0.02) * 0.17, vRest.y); c_ = mix(c_, vC2 * 1.1, pat_(q)); } if (vPar.y > 0.5) { vec3 n_ = normalize(vRN); vec2 q = cq_(vRest, n_); c_ *= weave_(q); fH_ = fold_(vRest); c_ *= 0.80 + 0.34 * smoothstep(0.0006, 0.0034, fH_); // 折り目の底は暗い
              float e_ = max(fwidth(vRest.x), 0.0004), bs_ = vArm < 0.5 && n_.z < -0.2 ? smoothstep(e_ + 0.0012, e_ * 0.3, abs(vRest.x)) : 0.0; c_ *= 1.0 - 0.45 * bs_; } // 背縫い
 }
          else c_ *= mix(vec3(1.0), vC1, 0.35);
          if (ha < 0.4) discard; }
        else if (kd < 2.5) { hs_ = strand_(vRest, normalize(vRN)); if (ha + hs_.w * 0.42 < 0.40) discard; c_ = vC2_hair_ * (0.45 + 1.1 * c_.g) * (1.0 + 1.1 * hs_.w); }
        else if (kd < 3.5) { if (ha < 0.4) discard; c_ *= 1.0 + 0.9 * smoothstep(0.25, 0.02, c_.r);
          if (vEye.x > 0.0) { // 目: 白目のまるみと、虹彩のすじ、ふちの濃い輪、瞳孔、窓の光
            vec2 e_ = vec2(abs(vRest.x) - vEye.x, vRest.y - vEye.y) * 1000.0; float r_ = length(e_), w_ = max(fwidth(r_), 0.12), a_e = atan(e_.y, e_.x); vec3 wh_ = mix(vec3(0.66, 0.60, 0.56), vec3(0.50, 0.33, 0.28), smoothstep(6.5, 12.0, abs(e_.x))) * (0.62 + 0.38 * smoothstep(5.5, 1.0, e_.y));
            float fb_ = h21(vec2(floor(a_e * 14.0), 2.0)) * 0.5 + h21(vec2(floor(a_e * 31.0), 5.0)) * 0.5; vec3 ir_ = mix(vec3(0.066, 0.030, 0.014), vec3(0.028, 0.013, 0.008), smoothstep(2.0, 5.6, r_)) * (0.72 + 0.6 * fb_) * (1.0 + 1.1 * smoothstep(1.0, -4.0, e_.y)); ir_ *= 1.0 - 0.75 * smoothstep(4.7, 5.8, r_);
            c_ = mix(ir_, wh_, smoothstep(5.75 - w_, 5.95 + w_, r_)); c_ = mix(vec3(0.004), c_, smoothstep(2.1 - w_, 2.3 + w_, r_)); c_ *= 1.0 - 0.45 * smoothstep(2.0, 5.0, e_.y); } }
        else if (kd > 4.5 && kd < 5.5) { { float q_ = abs(vRest.x) * 1500.0 + vRest.y * 700.0, g_ = fract(q_), b_ = (mix(h21(vec2(floor(q_), 1.0)), h21(vec2(floor(q_) + 1.0, 1.0)), g_) - 0.5) * (1.0 - smoothstep(0.4, 1.0, fwidth(q_))); float al_ = ha + b_ * 0.28; bool br_ = vM.z > 0.5; bool lo_ = !br_ && vRest.y < vEye.y - 0.001; if (al_ < (br_ ? 0.30 : lo_ ? 0.74 : 0.54)) discard; c_ = mix(c_, vC2_hair_ * 0.7, 0.88) * (1.0 + b_ * 0.25); if (!br_) c_ = mix(c_, vec3(0.30, 0.17, 0.12) * mix(vec3(1.0), vC3, 0.6), lo_ ? 0.55 : 0.12); if (br_) c_ = mix(vec3(0.50, 0.30, 0.215) * mix(vec3(1.0), vC3, 0.6), c_ + vec3(0.022, 0.016, 0.012), smoothstep(0.22, 0.85, al_) * 0.92); } }
        else if (kd > 5.5 && vM.z > 7.5) { float k = floor(vM.z + 0.5);
          if (k < 8.5 || (k > 11.5 && k < 12.5)) { vec2 q = k < 8.5 ? cq_(vRest, normalize(vRN)) : vPU; fH_ = k < 8.5 ? fold_(vRest) * 0.5 : 0.0; c_ = lin_(vec3(0.80)) * vC1; c_ = mix(pow(vec3(0.66), vec3(0.8)) * vC1 * 1.12, vC2 * 1.1, pat_(q)) * weave_(q); if (k > 11.5) c_ *= 0.72 + 0.28 * smoothstep(0.0, 0.06, vM.w / 255.0 * 0.4); }
          else if (k < 9.5) c_ = vec3(0.80, 0.78, 0.73) * weave_(vPU);
          else if (k < 10.5) { vec2 q = vPU * 24.0, g = abs(fract(q + vec2(0.5 * mod(floor(q.y), 2.0), 0.0)) - 0.5); float d = smoothstep(0.30, 0.24, g.x + g.y) - smoothstep(0.16, 0.10, g.x + g.y); c_ = vAcc * (0.82 + 0.10 * sin(vPU.y * 2400.0) * (1.0 - smoothstep(0.3, 0.9, fwidth(vPU.y) * 380.0))) + (vAcc * 0.55 + 0.10) * d * 0.55; gK_ = clamp(d, 0.0, 1.0); }
          else if (k < 11.5) c_ = mix(vC2, vAcc, 0.35) * (0.86 + 0.14 * sin((vRest.x + vRest.y + vRest.z) * 900.0));
          else { if (k > 13.5 && textureLod(tB, vec3(vPU, ly), 3.0).a < 0.13 + vM.w * 0.0013) discard; c_ = vC2_hair_ * (0.7 + vM.w / 255.0 * 1.5); float x_ = vPU.x * 900.0, f_ = 1.0 - smoothstep(0.4, 1.1, fwidth(x_)); if (k < 13.5 && vPU.x > 0.0) c_ *= 1.0 + (h21(vec2(floor(x_), 4.0)) - 0.5) * 1.3 * f_; } }
        else if (kd > 5.5) { float k = floor(vM.z + 0.5); c_ = k < 2.5 ? vC4_ : k < 3.5 ? vec3(0.012) : k < 4.5 ? vC2_hair_ * 0.8 : k < 5.5 ? vC4_ : vC4_ * (0.85 + 0.15 * step(0.5, fract(vRest.y * 60.0))); }
        diffuseColor.rgb = c_;`.replaceAll('vC2_hair_', 'vHair').replaceAll('vC4_', 'vAcc'),
      rough: 'roughnessFactor = kd < 0.5 ? 0.54 + 0.1 * tx.g - 0.14 * sk_.x - 0.20 * sk_.y : kd < 1.5 ? 0.86 : kd < 2.5 ? 0.5 + 0.2 * tx.g : kd < 3.5 ? 0.07 : kd < 4.5 ? 0.45 : vM.z > 1.5 && vM.z < 2.5 ? 0.3 : vM.z > 9.5 && vM.z < 11.5 ? 0.48 : vM.z > 12.5 ? 0.72 : 0.82;',
      metal: 'if (gK_ > 0.0) { metalnessFactor = 0.55 * gK_; roughnessFactor = mix(roughnessFactor, 0.34, gK_); }',
      normal: '{ if (fH_ > 0.0) { vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), a_ = cross(dy, normal), b_ = cross(normal, dx); float det = dot(dx, a_), hx = dFdx(fH_), hy = dFdy(fH_); vec3 g_ = sign(det) * (hx * a_ + hy * b_); float l_ = length(g_), m_ = abs(det) * 0.9; if (l_ > m_) g_ *= m_ / l_; normal = normalize(abs(det) * normal - g_); } if (kd < 0.5) { float s_ = 1700.0, f_ = 1.0 - smoothstep(0.3, 0.9, length(fwidth(vRest)) * s_); if (f_ > 0.0) { vec3 q_ = vRest * s_; vec2 u_ = vec2(q_.x + q_.z * 0.7, q_.y) * 0.8; float a_ = vn_(u_) + 0.5 * vn_(u_ * 2.3 + 7.0), b_ = vn_(u_ + vec2(0.35, 0.0)) + 0.5 * vn_((u_ + vec2(0.35, 0.0)) * 2.3 + 7.0), d_ = vn_(u_ + vec2(0.0, 0.35)) + 0.5 * vn_((u_ + vec2(0.0, 0.35)) * 2.3 + 7.0); normal = normalize(normal + vec3(a_ - b_, a_ - d_, 0.0) * 0.22 * f_); } } if (kd > 0.5 && kd < 1.5) { vec3 n_ = vec3(dFdx(tx.g), dFdy(tx.g), 0.0); normal = normalize(normal - n_ * min(3.0, 0.5 / max(1e-3, length(dx_) * 60.0))); } }',
      emissive: 'if (kd > 2.5 && kd < 3.5 && vEye.x > 0.0) { vec2 e_ = vec2(vRest.x - sign(vRest.x) * vEye.x, vRest.y - vEye.y) * 1000.0 - vec2(1.7, 2.0); float g_ = smoothstep(1.0, 0.65, length(e_ * vec2(1.0, 0.8))) + 0.3 * smoothstep(0.7, 0.4, length(e_ + vec2(3.6, 4.2))); totalEmissiveRadiance += vec3(0.9, 0.95, 1.0) * g_ * (0.10 + 0.55 * uDay); } if (kd < 0.5) { float w_ = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.0); totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.42, 0.28) * (0.05 + 0.10 * w_) * (0.25 + 0.75 * uDay); } totalEmissiveRadiance += diffuseColor.rgb * uNight * 0.03;',
      final: `if (kd > 0.5 && kd < 1.5 || kd > 5.5 && vM.z > 7.5 && vM.z < 12.5) { // 布の毛羽と絹のつや: 輪郭に近いほど、やわらかく明るい
        float nv_ = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), sh_ = pow(1.0 - nv_, 3.0); vec3 irr_ = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / max(diffuseColor.rgb, vec3(0.02)); outgoingLight += (diffuseColor.rgb * 0.55 + 0.035) * min(irr_, vec3(3.0)) * sh_ * (vPar.y > 0.5 ? 0.55 : 0.30);
        if (vPar.y > 0.5) { vec3 H_ = normalize(normalize(mat3(viewMatrix) * uSun) + normalize(vViewPosition)); vec3 T_ = normalize(mat3(viewMatrix) * vec3(1.0, 0.0, 0.0) + normal * 0.001); T_ = normalize(T_ - normal * dot(T_, normal)); float th_ = dot(T_, H_), nh_ = max(dot(normal, H_), 0.0); float lit_ = clamp(dot(reflectedLight.directDiffuse, vec3(0.33)) / max(1e-3, dot(diffuseColor.rgb, vec3(0.33))), 0.0, 1.5); outgoingLight += (diffuseColor.rgb * 0.5 + 0.02) * pow(max(0.0, 1.0 - th_ * th_), 10.0) * pow(nh_, 12.0) * lit_ * 0.55; } }
      if (kd > 1.5 && kd < 2.5 || kd > 5.5 && vM.z > 12.5) { // 髪のつや: 毛筋と直角に、二すじの帯になって光る（影の中では消える）
        vec3 L_ = normalize(mat3(viewMatrix) * uSun), V_ = normalize(vViewPosition), H_ = normalize(L_ + V_), T_ = normalize(vHT - normal * dot(vHT, normal)); float lit_ = clamp(dot(reflectedLight.directDiffuse, vec3(0.33)) / max(1e-4, dot(diffuseColor.rgb, vec3(0.33))) * 0.9, 0.0, 1.0);
        float a1_ = dot(normalize(T_ + normal * (0.10 + hs_.w * 0.22)), H_), a2_ = dot(normalize(T_ - normal * (0.12 - hs_.w * 0.3)), H_); vec3 k_ = vec3(0.10, 0.095, 0.09) * pow(max(0.0, 1.0 - a1_ * a1_), 90.0) + (diffuseColor.rgb * 1.6 + 0.012) * pow(max(0.0, 1.0 - a2_ * a2_), 22.0); outgoingLight += k_ * lit_ * (0.55 + 0.9 * (hs_.w + 0.5)) * 1.3; }`,
      sss: ' sssK = kd < 0.5 ? 1.0 : kd < 1.5 && vPar.y > 0.5 ? 0.25 : 0.0; sssC = kd < 0.5 ? vec3(0.44, 0.17, 0.09) : vec3(0.2); sssT = kd < 0.5 ? 0.35 : 0.2;',
    }, 'crowd');
    const obc = this.mat.onBeforeCompile; this.mat.onBeforeCompile = sh => { obc(sh); sh.vertexShader = 'varying vec2 vPU; varying float vArm; varying vec3 vRN, vHT; flat varying vec3 vHair, vAcc, vHx; flat varying vec2 vEye;\n' + sh.vertexShader.replace('vPU = uv;', 'vPU = uv; { int s = int(iSlot + 0.5); vHx = vec3(texelFetch(tPose, ivec2(75, s), 0).a, texelFetch(tPose, ivec2(76, s), 0).a, texelFetch(tPose, ivec2(77, s), 0).a); vRN = normal; { vec4 j_ = aJ, y_ = step(vec4(7.5), j_) * step(j_, vec4(11.5)) + step(vec4(16.5), j_) * step(j_, vec4(20.5)); vArm = dot(y_, aW); } vec3 D_ = vec3(0.0, cos(vHx.z), -sin(vHx.z)); vHT = mat3(viewMatrix) * mat3(sk_) * (D_ - normal * dot(normal, D_)); vHair = texelFetch(tPose, ivec2(79, s), 0).rgb; vEye = vec2(texelFetch(tPose, ivec2(79, s), 0).a, texelFetch(tPose, ivec2(80, s), 0).a); vAcc = texelFetch(tPose, ivec2(80, s), 0).rgb; }'); sh.fragmentShader = 'flat varying vec3 vHair, vAcc; flat varying vec2 vEye;\n' + sh.fragmentShader; };
    this.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); this.depth.onBeforeCompile = sh => { sh.uniforms.tPose = U.tPose; sh.vertexShader = VHEAD.replace(/flat varying[^;]*;|varying[^;]*;/g, '') + sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = (skin_() * vec4(position, 1.0)).xyz + hang_(position);'); }; this.depth.customProgramCacheKey = () => 'crowd-depth';
  }
  // ───── 人をふやす・へらす ─────
  /** look: {char, cloth, cloth2, hair, acc, skin, pat, scale} */
  add(look) { const s = this.free.pop(); if (s === undefined) return null; const b = { slot: s, c: look.char, look, lod: 2, sc: look.scale || 1 }; this.live[s] = b; this.paint(b); return b; }
  paint(b) { const o = (b.slot * COLS + 75) * 4, d = this.data, L = b.look, c = new THREE.Color(), put = (k, h) => { c.set(h ?? 0xffffff); d[o + k * 4] = c.r; d[o + k * 4 + 1] = c.g; d[o + k * 4 + 2] = c.b; }; put(0, L.cloth); put(1, L.cloth2); put(2, L.skin); [d[o + 3], d[o + 7], d[o + 11]] = hairAxis(b.c); d[o + 12] = L.pat || 0; d[o + 13] = b.c.era ? 1 : 0; d[o + 14] = b.c.heads[L0][1]; put(4, L.hair); put(5, L.acc); d[o + 19] = b.c.ex ?? -9; d[o + 23] = b.c.ey ?? -9; }
  remove(b) { if (!this.live[b.slot]) return; this.live[b.slot] = null; this.free.push(b.slot); }
  /** 種類に合う体をえらぶ */
  choose(kind, h, want) { let L = this.chars.filter(c => c.kinds.includes(kind)); if (!L.length) L = this.chars.filter(c => c.kinds.includes('casual')); if (want) { const q = L.filter(want); if (q.length) L = q; else { const r = this.chars.filter(c => !!c.era === !!L[0].era && want(c)); if (r.length) L = r; } } return L[Math.floor(h * L.length) % L.length]; }
  /** 地面についている足が、すべらないような足の運びの速さ（1 秒あたりの周期） */
  cadence(b, ph, v, run) {
    const c = b.c, G = run ? RUN : WALK, k = Math.min(1, v / 0.9) * (c.era ? 0.66 : 1) * Math.min(run ? 1.12 : 1.26, 0.8 + v * 0.3); if (v < 0.03) return 0;
    const key = (c.era ? 0 : 1) + (run ? 2 : 0) + '_' + Math.round(k * 12); let S = (c.str || (c.str = {}))[key];
    if (!S) { const kk = Math.max(0.08, Math.round(k * 12) / 12), N = 48; let sum = 0; const at = u => { const h = smp(G.hip, u) * kk, kn = smp(G.knee, u) * Math.min(kk, 1.02), an = smp(G.ank, u) * Math.min(kk, 1.02), f = h - kn + an, ax = c.l1 * Math.sin(h) + c.l2 * Math.sin(h - kn), ay = -c.l1 * Math.cos(h) - c.l2 * Math.cos(h - kn), P = (y, z) => [ax + z * Math.cos(f) + y * Math.sin(f), ay - y * Math.cos(f) + z * Math.sin(f)]; return [P(c.fy, -0.05), P(c.fy, c.fz)]; };
      for (let i = 0; i < N; i++) { const u = i / N * (run ? 0.36 : 0.5), d = (run ? 0.36 : 0.5) / N, a = at(u), e = at(u + d), q = a[0][1] < a[1][1] ? 0 : 1; sum += (a[q][0] - e[q][0]) * (run ? 0.5 / 0.36 : 1) * 2; } S = c.str[key] = Math.max(0.3, sum); }
    return v / (S * b.sc);
  }
  // ───── 姿勢 ─────
  /** 骨 b を、親の向き × 角度 で置く */
  bone(b, par, rx, ry, rz) {
    const H = this.H, h = H[b], c = this.cc, C = c.C[b], R = this.R[b], p = this.P[b];
    const sx = Math.sin(rx), cx = Math.cos(rx), sy = Math.sin(ry), cy = Math.cos(ry), sz = Math.sin(rz), cz = Math.cos(rz);
    const e0 = cy * cz + sy * sx * sz, e1 = -cy * sz + sy * sx * cz, e2 = sy * cx, e3 = cx * sz, e4 = cx * cz, e5 = -sx, e6 = -sy * cz + cy * sx * sz, e7 = sy * sz + cy * sx * cz, e8 = cy * cx;
    if (par < 0) { h[0] = e0; h[1] = e1; h[2] = e2; h[3] = e3; h[4] = e4; h[5] = e5; h[6] = e6; h[7] = e7; h[8] = e8; }
    else { const a = H[par], q = this.P[par], S = this.R[par], u = c.h[b], v = c.h[par]; for (let i = 0; i < 9; i += 3) { h[i] = a[i] * e0 + a[i + 1] * e3 + a[i + 2] * e6; h[i + 1] = a[i] * e1 + a[i + 1] * e4 + a[i + 2] * e7; h[i + 2] = a[i] * e2 + a[i + 1] * e5 + a[i + 2] * e8; } const x = u[0] - v[0], y = u[1] - v[1], z = u[2] - v[2]; p[0] = q[0] + S[0] * x + S[1] * y + S[2] * z; p[1] = q[1] + S[3] * x + S[4] * y + S[5] * z; p[2] = q[2] + S[6] * x + S[7] * y + S[8] * z; }
    if (C) for (let i = 0; i < 9; i += 3) { R[i] = h[i] * C[0] + h[i + 1] * C[3] + h[i + 2] * C[6]; R[i + 1] = h[i] * C[1] + h[i + 1] * C[4] + h[i + 2] * C[7]; R[i + 2] = h[i] * C[2] + h[i + 1] * C[5] + h[i + 2] * C[8]; } else R.set(h);
  }
  /** 手を、世界の点 T=[x,y,z,強さ] へのばす（肩とひじの角度を解いて、ずれを4回直す） */
  reachTo(o, sg, T, s, A, cl) {
    const c = this.cc, sc = this.sc_, P = this.P, cy = Math.cos(s.yaw), sy = Math.sin(s.yaw), wx = (T[0] - s.x) / sc, wz = (T[2] - s.z) / sc, g = [cy * wx - sy * wz, (T[1] - s.y) / sc, sy * wx + cy * wz], len = (a, b) => Math.hypot(c.h[a][0] - c.h[b][0], c.h[a][1] - c.h[b][1], c.h[a][2] - c.h[b][2]), up = len(o + 1, o + 2), fo = len(o + 2, o + 3), t = g.slice(), k = T[3];
    for (let it = 0; it < 4; it++) {
      const S = P[o + 1], H = this.H[o], v = [t[0] - S[0], t[1] - S[1], t[2] - S[2]], x = H[0] * v[0] + H[3] * v[1] + H[6] * v[2], y = H[1] * v[0] + H[4] * v[1] + H[7] * v[2], z = H[2] * v[0] + H[5] * v[1] + H[8] * v[2];
      const L = Math.min(up + fo - 0.004, Math.max(0.12, Math.hypot(x, y, z))), e = Math.acos(Math.max(-1, Math.min(1, (L * L - up * up - fo * fo) / (2 * up * fo)))), be = Math.atan2(fo * Math.sin(e), up + fo * Math.cos(e)), rz = Math.asin(Math.max(-0.95, Math.min(0.95, x / L))), q = Math.atan2(z, -y);
      this.bone(o + 1, o, A[0] + (-(q - be) - A[0]) * k, 0, A[1] + (rz - A[1]) * k); this.bone(o + 2, o + 1, A[2] + (-e - A[2]) * k, A[3] * (1 - k), 0); this.bone(o + 3, o + 2, -0.25 * k, 0, 0); if (k < 1) break; for (let i = 0; i < 3; i++) t[i] += g[i] - P[o + 3][i];
    }
    this.bone(o + 4, o + 3, -0.35 * k, 0, -sg * 0.15);
  }
  /** s: {x,y,z,yaw, ph(0..1), v, run, lean, look, nod, talk, hunch, sad, idle, sit, robe, t} */
  pose(b, s) {
    const c = this.cc = b.c, P = this.P, sc = this.sc_ = b.sc, t = s.t, sd = b.slot * 1.7, robe = c.era ? 1 : 0, w = Math.min(1, s.v / 0.9), run = s.run ? Math.min(1, Math.max(0, (s.v - 1.9) / 0.8)) : 0, G = run > 0.5 ? RUN : WALK, k = w * (robe ? 0.66 : 1) * Math.min(run > 0.5 ? 1.12 : 1.26, 0.8 + s.v * 0.3), kk = Math.min(k, 1.02);
    const lh = smp(G.hip, s.ph) * k, rh = smp(G.hip, s.ph + 0.5) * k, lk = smp(G.knee, s.ph) * kk, rk = smp(G.knee, s.ph + 0.5) * kk, la = smp(G.ank, s.ph) * kk, ra = smp(G.ank, s.ph + 0.5) * kk;
    const sh = Math.sin(t * 0.35 + sd) , idle = 1 - w, br = Math.sin(t * 1.5 + sd), hunch = (c.hunch || 0) + s.hunch + run * 0.14, sw_ = Math.cos((s.ph + 0.04) * 6.2832), st_ = Math.sin((s.ph + 0.02) * 6.2832), tw = sw_ * w * (robe ? 0.6 : 1) * (1 + run * 0.6); // sw_: 左足が前 = 1、st_: 左足で立つ = 1
    const sway = sh * 0.016 * idle + st_ * 0.018 * w * (1 - run), roll = sh * 0.035 * idle + st_ * 0.038 * w, sit = s.sit ? 1 : 0;
    // もも・すね
    const cr = sit ? 0 : s.crouch || 0, cw = s.over || 0; // cr: ひざをつく / cw: 前へ身をのり出す
    const lh_ = cr * 0.72 + lh + sit * 1.5 + idle * Math.max(0, sh) * 0.09, rh_ = cr * 0.72 + rh + sit * 1.5 + idle * Math.max(0, -sh) * 0.09, lk_ = cr * 2.2 + lk + sit * 1.5 + idle * Math.max(0, sh) * 0.2, rk_ = cr * 2.2 + rk + sit * 1.5 + idle * Math.max(0, -sh) * 0.2;
    // いちばん低い足のうらが地面につくように、腰の高さを決める
    const reach = (h, kn, an) => c.l1 * Math.cos(h) + c.l2 * Math.cos(h - kn) + Math.max(c.fy * Math.cos(h - kn + an), c.fy * Math.cos(h - kn + an) - Math.sin(h - kn + an) * c.fz * 1.25, c.fy + Math.sin(h - kn + an) * 0.05), lift = run * 0.055 * Math.max(0, Math.sin((s.ph * 2 + 0.32) * 6.2832));
    const hipY = sit ? 0.46 * (c.hy / 0.9) + 0.06 : Math.max(reach(lh_, lk_, la - cr * 1.25), reach(rh_, rk_, ra - cr * 1.25), cr > 0.02 ? c.l1 * Math.cos(lh_) + 0.065 : 0) + lift;
    const hp = P[HIPS], hh = c.h[HIPS], cy = Math.cos(s.yaw), sy = Math.sin(s.yaw), ox = sway, oy = hipY + (hh[1] - c.hy); 
    // 原点で組み立ててから、向きと場所をかける
    hp[0] = ox; hp[1] = oy; hp[2] = hh[2]; this.bone(HIPS, -1, s.lean * 0.1 + cr * 0.08 + cw * 0.25, -tw * 0.085, roll);
    this.bone(SP1, HIPS, hunch * 0.35 + s.lean * 0.3 + s.bow * 0.4 + cr * 0.06 + cw * 0.22, tw * 0.06, -roll * 0.6); this.bone(SP2, SP1, hunch * 0.35 + s.lean * 0.2 + s.bow * 0.35 + cr * 0.05 + cw * 0.2 + br * 0.006, tw * 0.06, -roll * 0.5); this.bone(CHEST, SP2, hunch * 0.3 + s.bow * 0.2 - br * 0.01, tw * 0.05, 0);
    const lk1 = s.look, nod = s.nod - hunch * 0.75 - run * 0.1; this.bone(NECK, CHEST, nod * 0.4 + s.bow * 0.15, lk1 * 0.4 - tw * 0.045, 0); this.bone(HEAD, NECK, nod * 0.6 + s.bow * 0.1, lk1 * 0.55 - tw * 0.04, Math.sin(t * 0.5 + sd) * 0.025 + s.tilt); this.bone(JAW, HEAD, s.mouth * 0.16, 0, 0);
    // 腕
    const arm = (o, sg, sw, g, idx) => { // sg: 左 +1 右 -1
      const out = (robe ? 0.13 : c.g ? 0.075 : 0.06) + run * 0.08 + (c.wei > 0.9 ? 0.2 : 0), a = -sw * (run ? 0.75 : 0.42) * w + 0.03 + hunch * 0.4 - s.lean * 0.3; let ux = a + br * 0.01, uz = out, uy = 0, fx = -(0.16 + w * 0.16 + run * 1.35 + Math.max(0, sw) * 0.2 * w), fy = 0, hx = 0, fz = 0, cl = 0.0;
      if (g > 0) { const q = Math.sin(t * 2.2 + idx * 2.1 + sd), r = Math.sin(t * 3.4 + idx); ux += -(0.35 + q * 0.16) * g; fx += -(1.05 + r * 0.28) * g; fy += -sg * 0.35 * g; uz += 0.05 * g; hx = q * 0.2 * g; }
      if (s.idle === 1 && idx === 1 && !sit) { ux = -0.45; fx = -1.75; fy = -sg * 0.35; uz = 0.1; cl = 0.5; } // 電話を見る
      if (s.idle === 2 && !sit) { ux = 0.32 * idle + ux * w; fx = fx * w - 0.55 * idle; fy = -sg * 0.9 * idle; uz = 0.22; } // 手をうしろに
      if (s.idle === 3 && !sit && w < 0.3) { ux = -0.28; fx = -1.15; fy = -sg * 1.0; uz = 0.06; cl = 0.4; } // 手を前で重ねる
      if (s.bag && idx === 0) { fx = -0.1; ux *= 0.4; cl = 0.8; }
      if (cr > 0) { ux += (-0.42 - ux) * cr; fx += (-0.95 - fx) * cr; fy += (-sg * 0.35 - fy) * cr; uz += (0.12 - uz) * cr; } // 手は、ももの上
      if (sit) { ux = -0.5; fx = -0.75; fy = -sg * 0.5; }
      if (s.wave && idx === 1) { ux = -0.3; uz = 2.5; fx = -0.3; fz = Math.sin(t * 9) * 0.4 * sg; }
      this.bone(o, CHEST, 0, 0, sg * (s.wave && idx === 1 ? 0.2 : 0)); this.bone(o + 1, o, ux, 0, sg * uz); this.bone(o + 2, o + 1, fx, fy, fz - sg * 0.04); this.bone(o + 3, o + 2, hx, 0, -sg * 0.05); this.bone(o + 4, o + 3, 0, 0, -sg * (0.15 + cl));
      const H = s.hands && s.hands[idx]; if (H && H[3] > 0) this.reachTo(o, sg, H, s, [ux, sg * uz, fx, fy], cl); };
    arm(L0, 1, -sw_, s.talk * 0.55, 0); arm(R0, -1, sw_, s.talk, 1); // 腕は、反対の足と同じ向きに振る
    // 脚
    // 足は、体のまん中の線の近くに、まっすぐ前を向けて置く（立っているときは腰の幅）
    const wd = c.hx * (c.wei > 0.9 ? 1.05 : robe ? 0.55 : c.g ? 0.56 : 0.46) * w * (1 - run * 0.35) + c.hx * (c.g ? 0.95 : 0.78) * idle, out_ = (robe && !c.g ? -0.02 : 0.05) * w + (c.g ? 0.13 : 0.06) * idle - c.toe;
    const leg = (o, sg, h, kn, an) => { const q = sit ? sg * 0.09 : Math.atan2(sg * (wd + Math.max(0, kn - 0.5) * 0.02 * w - c.hx) - ox, c.legL), rz = q - roll;
      this.bone(o + 5, HIPS, -h - s.lean * 0.1 - cr * 0.08 - cw * 0.25, tw * 0.07 * (1 - sit), rz); this.bone(o + 6, o + 5, kn, 0, 0); this.bone(o + 7, o + 6, sit ? 0 : idle * (h - kn) * (1 - cr) + cr * 1.25 - an + 0, sg * out_, sit ? 0 : -q); const tr = Math.max(0, -(an)) * 1.2 + Math.max(0, kn - h) * 0.35 * w; this.bone(o + 8, o + 7, -Math.min(0.6, tr), 0, 0); };
    leg(L0, 1, lh_, lk_, la); leg(R0, -1, rh_, rk_, ra);
    b.hy = P[HEAD][1] * sc + 0.1 * sc; b.hx = (cy * P[HEAD][0] + sy * P[HEAD][2]) * sc; b.hz = (-sy * P[HEAD][0] + cy * P[HEAD][2]) * sc; // 顔の高さと位置（カメラと目線に使う）
    // 書き出し
    const d = this.data; let o = b.slot * COLS * 4; const X = s.x, Y = s.y, Z = s.z;
    for (let i = 0; i < NB; i++) { const R = this.R[i], p = P[i], h = c.h[i]; const tx = p[0] - (R[0] * h[0] + R[1] * h[1] + R[2] * h[2]), ty = p[1] - (R[3] * h[0] + R[4] * h[1] + R[5] * h[2]), tz = p[2] - (R[6] * h[0] + R[7] * h[1] + R[8] * h[2]);
      d[o++] = (cy * R[0] + sy * R[6]) * sc; d[o++] = (cy * R[1] + sy * R[7]) * sc; d[o++] = (cy * R[2] + sy * R[8]) * sc; d[o++] = (cy * tx + sy * tz) * sc + X;
      d[o++] = R[3] * sc; d[o++] = R[4] * sc; d[o++] = R[5] * sc; d[o++] = ty * sc + Y;
      d[o++] = (-sy * R[0] + cy * R[6]) * sc; d[o++] = (-sy * R[1] + cy * R[7]) * sc; d[o++] = (-sy * R[2] + cy * R[8]) * sc; d[o++] = (-sy * tx + cy * tz) * sc + Z; }
  }
  /** 近い順に形のこまかさを決めて、描く一覧を作る */
  flush(cam, seen) {
    if (!this.ready) return; const c4 = b => b.c.lod[3] ? b.c.mesh[3] : null; const N = this.near, M = this.mid;
    for (const c of this.chars) for (const m of c.mesh) m.n = 0;
    for (const b of this.live) { if (!b || b.hide) continue; const d = Math.hypot(b.x - cam.x, b.z - cam.z, (b.y || 0) + 1 - cam.y); const k = b.lod === 0 ? 1.12 : 0.95; b.lod = d < N * k ? 0 : d < M * (b.lod < 2 ? 1.1 : 0.95) ? 1 : 2; if (d > 130 || seen && !b.seat && d > (b.lod < 2 ? 22 : 6) && !seen.ball(b.x, (b.y || 0) + 0.9, b.z, 1.3)) continue; const m = b.c.mesh[b.lod], a = m.geometry.attributes.iSlot; if (m.n >= a.array.length) continue; a.array[m.n++] = b.slot; const f = c4(b); if (f && d < Math.min(5.5, N)) f.geometry.attributes.iSlot.array[f.n < 32 ? f.n++ : 31] = b.slot; }
    for (const c of this.chars) for (const m of c.mesh) { m.visible = m.n > 0; m.geometry.instanceCount = m.n; if (m.n) m.geometry.attributes.iSlot.needsUpdate = true; }
    this.tex.needsUpdate = true;
  }
}
