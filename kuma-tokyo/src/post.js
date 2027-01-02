// 仕上げ: 照り返しの光とすき間の影、ぬれた地面への映りこみ、光の筋、ピントのぼけ、光のにじみ、色の調整
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

import { SAFE } from './safe.js';
import { VOL } from './gi.js';
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const COM = SAFE + `varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 iproj, proj; uniform vec2 px;
  vec3 vp(vec2 uv){ float d = texture2D(tDepth, uv).x; vec4 p = iproj * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
  vec3 nrm(vec3 p){ vec3 r = vp(vUv + vec2(px.x, 0.0)) - p, l = p - vp(vUv - vec2(px.x, 0.0)), u = vp(vUv + vec2(0.0, px.y)) - p, d = p - vp(vUv - vec2(0.0, px.y)); return normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d)); }
  float ign(vec2 p){ return fract(52.9829 * fract(dot(p, vec2(0.06711, 0.00584)))); }
`;
class ScenePass extends Pass {
  constructor(scene, camera, gu) {
    super(); this.scene = scene; this.fr = 0; this.cut = true; this.camera = camera; this.needsSwap = true; this.high = false; this.shadow = null; this.wet = 0;
    const H = { type: THREE.HalfFloatType, depthBuffer: false };
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.gi = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, H)); this.gh = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, H)); this.gz = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { type: THREE.FloatType, format: THREE.RedFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })); this.sr = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, H)); this.vl = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }));
    const u = this.u = { tDepth: { value: this.rt.depthTexture }, tC: { value: this.rt.texture }, iproj: { value: new THREE.Matrix4() }, proj: { value: new THREE.Matrix4() }, view: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, cw: { value: new THREE.Matrix4() }, pvp: { value: new THREE.Matrix4() }, rnd: { value: 0 } }; this.lp = { value: Array.from({ length: 7 }, () => new THREE.Vector4()) }; this.lc = { value: Array.from({ length: 7 }, () => new THREE.Vector3()) }; this.air = { value: 0 };
    this.old = { value: 0 }; this.haze = { value: 1 }; this.sun = { dir: { value: new THREE.Vector3() }, col: { value: new THREE.Color() } };
    const mat = (un, fs) => new THREE.ShaderMaterial({ uniforms: { ...u, ...un }, vertexShader: VS, depthTest: false, depthWrite: false, blending: THREE.NoBlending, fragmentShader: COM + fs });
    // 照り返し: まわりの面が受けた光を集めて、色のついた間接光にする。a = すき間の影
    this.mGI = mat({ nS: { value: 14 }, tP: { value: null }, kP: { value: 0 }, ...gu }, `uniform sampler2D tC, tP; uniform float nS, rnd, kP; uniform mat4 cw; ${VOL}
      void main(){ vec3 p = vp(vUv); if (-p.z > 160.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; } vec3 n = nrm(p);
        float ang = 6.2832 * ign(gl_FragCoord.xy + rnd), R = 0.55 - p.z * 0.02, sr = clamp(R * proj[1][1] / -p.z * 0.5, px.y * 4.0, 0.16), o = 0.0; float asp = px.x / px.y;
        for (int i = 0; i < 20; i++) { if (float(i) >= nS) break; float f = (float(i) + 0.5) / nS, a = ang + float(i) * 2.39996; vec3 v = vp(vUv + vec2(cos(a) * asp, sin(a)) * f * sr) - p; float dd = dot(v, v); o += max(0.0, dot(v, n) - 0.012 + p.z * 0.0009) / (dd + 0.04) * smoothstep(R * R * 2.6, R * R * 0.6, dd); }
        o *= R * 1.6 / nS;
        vec3 il = vec3(0.0); float RG = 2.2 - p.z * 0.06, sg = clamp(RG * proj[1][1] / -p.z * 0.5, px.y * 10.0, 0.42);
        for (int i = 0; i < 16; i++) { if (float(i) >= nS) break; float f = (float(i) + 0.5) / nS, a = ang * 1.7 + float(i) * 2.39996; vec2 q = vUv + vec2(cos(a) * asp, sin(a)) * f * f * sg; if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) continue; vec3 v = vp(q) - p; float dd = dot(v, v), l = sqrt(dd) + 1e-4;
          vec3 c_ = safe3(texture2D(tC, q).rgb, 4.0); c_ += safe3(texture2D(tP, q).rgb, 4.0) * c_ / (max(c_.r, max(c_.g, c_.b)) + 0.12) * 0.7 * kP; // 前のコマの照り返しも足す = 何度もはね返る
          il += c_ * max(0.0, dot(v, n) / l - 0.08) * smoothstep(RG * RG * 2.4, 0.0, dd); }
        vec3 vb = bounce((cw * vec4(p, 1.0)).xyz, mat3(cw) * n); // 画面の外の、日のあたる面からの照り返し
        gl_FragColor = vec4(safe3(il / nS + vb, 8.0), 1.0 - safe1(o, 1.0)); }`);
    // 前のコマの結果を、カメラの動きに合わせて重ね、ざらつきを消す
    this.mAcc = mat({ tA: { value: null }, tH: { value: null }, tZ: { value: null }, kP: { value: 0 } }, `uniform sampler2D tA, tH, tZ; uniform mat4 cw, pvp; uniform float kP;
      void main(){ vec4 c = texture2D(tA, vUv), lo = c, hi = c; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec4 s = texture2D(tA, vUv + vec2(x, y) * px * 2.0); lo = min(lo, s); hi = max(hi, s); } vec4 h = pvp * (cw * vec4(vp(vUv), 1.0)); vec2 q = h.xy / h.w * 0.5 + 0.5; float k = kP * 0.9;
        if (h.w <= 0.0 || q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) k = 0.0; else { float z = texture2D(tZ, q).r; k *= smoothstep(0.10, 0.03, abs(z - h.w) / h.w); } vec4 e = (hi - lo) * 0.35 + 0.004, o = clamp(texture2D(tH, q), lo - e, hi + e); o = mix(c, o, k); gl_FragColor = vec4(safe3(o.rgb, 8.0), safe1(o.a, 1.0)); }`);
    this.mZ = mat({}, `void main(){ gl_FragColor = vec4(-vp(vUv).z); }`);
    this.mBlur = mat({ tA: { value: null } }, `uniform sampler2D tA;
      void main(){ float z = vp(vUv).z, w = 0.0; vec4 s = vec4(0.0); for (int y = -2; y <= 1; y++) for (int x = -2; x <= 1; x++) { vec2 q = vUv + (vec2(x, y) + 0.5) * px; float k = exp(-abs(vp(q).z - z) * 6.0 / (1.0 - z * 0.05)) + 1e-4; s += texture2D(tA, q) * k; w += k; } gl_FragColor = s / w; }`);
    // 映りこみ: 上を向いたぬれた面から、画面の中を光の道すじに沿ってさがす
    this.mSSR = mat({ nR: { value: 28 }, nW: { value: 1 }, tA: { value: null } }, `uniform sampler2D tC; uniform mat4 view; uniform float nR, nW;
      void main(){ gl_FragColor = vec4(0.0); float re = 1.0 - texture2D(tC, vUv).a; if (re < 0.02) return; vec3 p = vp(vUv); if (-p.z > 200.0) return; vec3 up = normalize((view * vec4(0.0, 1.0, 0.0, 0.0)).xyz), n = nrm(p); float uu = dot(n, up); if (uu < 0.75) { if (nW < 0.5 || abs(uu) > 0.3 || -p.z > 90.0) return; n = normalize(n - up * uu); } else n = normalize(mix(n, up, 0.93)); // 床と水は上向き、壁はまっすぐ立った面として映す
        float j = ign(gl_FragCoord.xy); vec3 d = reflect(normalize(p), n); d = normalize(d + (vec3(ign(gl_FragCoord.yx + 7.0), j, ign(gl_FragCoord.xy + 31.0)) - 0.5) * vec3(0.05, 0.16, 0.05) * (1.0 - re)); if (d.z > 0.35) return;
        float t = 0.08 + 0.12 * j, pt = 0.0, st = 0.16 + -p.z * 0.02; bool hit = false; vec2 q = vUv;
        for (int i = 0; i < 48; i++) { if (float(i) >= nR) break; vec3 s = p + d * t; vec4 c = proj * vec4(s, 1.0); q = c.xy / c.w * 0.5 + 0.5; if (c.w <= 0.0 || q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) break; float dz = vp(q).z - s.z; if (dz > 0.0 && dz < (t - pt) * 1.3 + 0.25) { hit = true; break; } pt = t; t += st; st *= 1.17; }
        if (!hit) return; float a = pt, b = t; for (int i = 0; i < 5; i++) { float m = (a + b) * 0.5; vec3 s = p + d * m; vec4 c = proj * vec4(s, 1.0); q = c.xy / c.w * 0.5 + 0.5; if (vp(q).z > s.z) b = m; else a = m; }
        vec2 e = smoothstep(vec2(0.0), vec2(0.12, 0.06), q) * smoothstep(vec2(0.0), vec2(0.12, 0.06), 1.0 - q); gl_FragColor = vec4(safe3(texture2D(tC, q).rgb, 12.0), 1.0) * e.x * e.y; }`);
    // 光の筋: 目から物までの空気が、日なたか日かげかを影の地図で調べる
    this.mVol = mat({ tS: { value: null }, shM: { value: new THREE.Matrix4() }, nV: { value: 14 } }, `uniform sampler2D tS; uniform mat4 shM; uniform float nV;
      float up_(vec4 v){ return dot(v, vec4(255.0 / 256.0) / vec4(1.0, 256.0, 65536.0, 16777216.0)); }
      void main(){ vec3 p = vp(vUv); float L = length(p), D = min(L, 130.0), j = ign(gl_FragCoord.xy), s = 0.0, w = 0.0; vec3 d = p / L;
        for (int i = 0; i < 24; i++) { if (float(i) >= nV) break; float f = (float(i) + j) / nV, t = D * f * f, k = f; vec3 c = (shM * vec4(d * t, 1.0)).xyz; float v = 1.0; if (c.x > 0.0 && c.x < 1.0 && c.y > 0.0 && c.y < 1.0 && c.z < 1.0) v = step(c.z - 0.001, up_(texture2D(tS, c.xy))); s += v * k; w += k; }
        gl_FragColor = vec4(vec3(s / w), 1.0); }`);
    this.mOut = mat({ tA: { value: null }, tR: { value: null }, tV: { value: null }, sd: this.sun.dir, sc: this.sun.col, old: this.old, haze: this.haze, kR: { value: 0 }, lp: this.lp, lc: this.lc, air: this.air }, `uniform vec4 lp[7]; uniform vec3 lc[7]; uniform float air; uniform sampler2D tC, tA, tR, tV; uniform vec3 sd, sc; uniform float old, haze, kR;
      void main(){ vec4 c4 = texture2D(tC, vUv); vec3 c = c4.rgb, p = vp(vUv); c = safe3(c, 30.0); vec4 g4 = texture2D(tA, vUv); float dist = length(p), fd = smoothstep(80.0, 150.0, dist), ao = mix(g4.a, 1.0, fd);
        c *= mix(vec3(ao), vec3(1.0), clamp(dot(c, vec3(0.2, 0.7, 0.1)) * 0.4, 0.0, 0.4)); // 明るい所は弱める
        vec3 al = c / (max(c.r, max(c.g, c.b)) + 0.12); c += g4.rgb * (0.25 + 0.75 * al) * 0.95 * (1.0 - fd) * mix(ao, 1.0, 0.3);
        if (kR > 0.0) { vec4 r = texture2D(tR, vUv); vec3 n = vec3(0.0); c = mix(c, r.rgb / max(r.a, 1e-3), clamp(r.a * (1.0 - c4.a), 0.0, 0.92)); }
        float g = max(dot(p / dist, sd), 0.0), v = texture2D(tV, vUv).r; v = mix(v, 1.0, smoothstep(120.0, 500.0, dist) * 0.7);
        c += sc * (pow(g, 7.0) * 0.42 + 0.075) * haze * v * (1.0 - exp(-min(dist, 900.0) * 0.0034));
        if (air > 0.0) { vec3 dv = p / dist; float D = min(dist, 60.0); for (int i = 0; i < 7; i++) { if (lp[i].w <= 0.0) continue; vec3 q = lp[i].xyz; float b = dot(q, dv), h2 = dot(q, q) - b * b + 0.06, h = sqrt(h2); if (h2 > 400.0) continue; c += lc[i] * air * (atan((D - b) / h) + atan(b / h)) / h * smoothstep(400.0, 40.0, h2); } } // 街灯のまわりの空気が光る（目から物までの光の合計を式で求める）
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, 0.98); c *= 1.0 + (ign(gl_FragCoord.xy + fract(sc.r * 91.7) * 61.0) - 0.5) * 0.03; c = mix(c, mix(vec3(l), c, 0.45) * vec3(1.10, 1.0, 0.84), old); vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q) * (0.42 + old * 0.75);
        gl_FragColor = vec4(safe3(c, 30.0), 1.0); }`);
    this.q = new FullScreenQuad(); this.white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); this.white.needsUpdate = true;
  }
  setSize(w, h) { this.rt.setSize(w, h); const a = Math.max(1, w >> 1), b = Math.max(1, h >> 1); for (const t of [...this.gi, ...this.sr, ...this.vl, ...this.gh, ...this.gz]) t.setSize(a, b); this.cut = true; this.u.px.value.set(1 / a, 1 / b); }
  pass(r, m, to) { this.q.material = m; r.setRenderTarget(to); this.q.render(r); }
  two(r, m, t) { this.pass(r, m, t[0]); this.mBlur.uniforms.tA.value = t[0].texture; this.pass(r, this.mBlur, t[1]); return t[1].texture; }
  render(r, write) {
    const u = this.u, O = this.mOut.uniforms, cam = this.camera, hi = this.high;
    r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, cam);
    u.proj.value.copy(cam.projectionMatrix); u.iproj.value.copy(cam.projectionMatrixInverse); u.view.value.copy(cam.matrixWorldInverse); u.cw.value.copy(cam.matrixWorld); this.fr++; u.rnd.value = this.fr % 16 * 5.588;
    this.mGI.uniforms.nS.value = hi ? 16 : 11; { const i = this.fr & 1, k = this.cut ? 0 : 1, G = this.mGI.uniforms, A = this.mAcc.uniforms; this.cut = false; G.tP.value = A.tH.value = this.gh[1 - i].texture; G.kP.value = A.kP.value = k; A.tA.value = this.two(r, this.mGI, this.gi); A.tZ.value = this.gz[1 - i].texture; this.pass(r, this.mAcc, this.gh[i]); this.pass(r, this.mZ, this.gz[i]); O.tA.value = this.gh[i].texture; }
    O.kR.value = 1; if (O.kR.value) { this.mSSR.uniforms.nW.value = hi ? 1 : 0; this.mSSR.uniforms.nR.value = hi ? 40 : 24; O.tR.value = this.two(r, this.mSSR, this.sr); }
    const s = this.shadow, c = this.sun.col.value; if (s && s.map && s.camera && c.r + c.g > 0.02) { const V = this.mVol.uniforms; V.tS.value = s.map.texture; V.shM.value.copy(s.matrix).multiply(cam.matrixWorld); V.nV.value = hi ? 20 : 12; O.tV.value = this.two(r, this.mVol, this.vl); } else O.tV.value = this.white;
    this.pass(r, this.mOut, this.renderToScreen ? null : write);
  }
}
/** 会話のとき、話し手の顔にピントを合わせて、うしろをぼかす */
class FocusPass extends Pass {
  constructor(sp) {
    super(); this.sp = sp; this.k = 0; this.enabled = false;
    this.m = new THREE.ShaderMaterial({ uniforms: { ...sp.u, tI: { value: null }, fo: { value: 2 }, ks: { value: 0 } }, vertexShader: VS, depthTest: false, depthWrite: false, blending: THREE.NoBlending, fragmentShader: COM + `uniform sampler2D tI; uniform float fo, ks;
      float coc(vec2 q){ float d = -vp(q).z; return clamp(abs(1.0 / fo - 1.0 / d) * fo * 1.15 - 0.12, 0.0, 1.0) * ks; }
      void main(){ float c0 = coc(vUv), d0 = -vp(vUv).z; vec4 s = vec4(safe3(texture2D(tI, vUv).rgb, 12.0), 1.0); float a0 = ign(gl_FragCoord.xy) * 6.2832; vec2 as = vec2(px.x / px.y, 1.0) * 0.013;
        for (int i = 0; i < 40; i++) { float f = sqrt((float(i) + 0.5) / 40.0), a = a0 + float(i) * 2.39996; vec2 q = vUv + vec2(cos(a), sin(a)) * as * f * max(c0, 0.25 * ks); float c = coc(q), dq = -vp(q).z; float w = dq > d0 ? min(c0, 1.0) : c; w = smoothstep(0.0, 0.25, w); s += vec4(safe3(texture2D(tI, q).rgb, 12.0), 1.0) * w; }
        gl_FragColor = vec4(s.rgb / s.a, 1.0); }` }); this.q = new FullScreenQuad(this.m);
  }
  render(r, write, read) { this.m.uniforms.tI.value = read.texture; r.setRenderTarget(this.renderToScreen ? null : write); this.q.render(r); }
}
const NB = 8;
/** モーションブラー: カメラの動きと、車やくまの一つずつの動きから、画素ごとの流れる向きを出してぶれさせる */
class MotionPass extends Pass {
  constructor(sp) {
    super(); this.sp = sp; this.enabled = true; this.k = 1; this.last = new Map(); this.pv = new THREE.Matrix4(); this.m0 = new THREE.Matrix4(); this.cp = new THREE.Vector3(); this.cd = new THREE.Vector3(); this.has = false; const M = () => Array.from({ length: NB }, () => new THREE.Matrix4());
    this.m = new THREE.ShaderMaterial({ uniforms: { ...sp.u, tI: { value: null }, bi: { value: M() }, bp: { value: M() }, bh: { value: Array.from({ length: NB }, () => new THREE.Vector3()) }, nb: { value: 0 }, ks: { value: 0 } }, vertexShader: VS, depthTest: false, depthWrite: false, blending: THREE.NoBlending, fragmentShader: COM + `uniform sampler2D tI; uniform mat4 cw, pvp, bi[${NB}], bp[${NB}]; uniform vec3 bh[${NB}]; uniform int nb; uniform float ks;
      vec2 mv(vec2 uv, vec3 p){ vec4 w = cw * vec4(p, 1.0), c = pvp * w; for (int i = 0; i < ${NB}; i++) { if (i >= nb) break; vec3 l = (bi[i] * w).xyz; if (all(lessThan(abs(l), bh[i]))) { c = bp[i] * vec4(l, 1.0); break; } } return c.w <= 0.01 ? vec2(0.0) : uv - (c.xy / c.w * 0.5 + 0.5); }
      void main(){ vec3 p = vp(vUv); vec2 v = mv(vUv, p) * ks; float a = px.y / px.x, l = length(v * vec2(a, 1.0)); vec4 s = vec4(safe3(texture2D(tI, vUv).rgb, 30.0), 1.0); if (l > px.y * 0.6) { v *= min(1.0, 0.045 / l); float j = ign(gl_FragCoord.xy) - 0.5; for (int i = 0; i < 12; i++) { vec2 q = vUv + v * ((float(i) + 0.5 + j) / 12.0 - 0.5); if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) continue; float z = vp(q).z, w = smoothstep(0.9, 0.2, (z - p.z) / (0.4 - p.z * 0.03)); s += vec4(safe3(texture2D(tI, q).rgb, 30.0), 1.0) * w; } } gl_FragColor = vec4(s.rgb / s.a, 1.0); }` }); this.q = new FullScreenQuad(this.m);
  }
  /** list = [{ id, x, y, z, yaw, hw, h, hl }]（動く物の箱）。dt = 前のコマからの秒 */
  step(cam, list, dt) {
    const u = this.sp.u, U = this.m.uniforms, e = cam.matrixWorld.elements, V = this.pv.clone(); let n = 0; const seen = new Map(); u.pvp.value.copy(V);
    for (const b of list) { const M = new THREE.Matrix4().makeRotationY(b.yaw).setPosition(b.x, b.y, b.z), o = this.last.get(b.id); seen.set(b.id, M); if (!o || n >= NB) continue; const d = Math.hypot(M.elements[12] - o.elements[12], M.elements[14] - o.elements[14]); if (d > 3) continue; if (b.s) { const e0 = o.elements, e1 = M.elements; for (let q = 0; q < 16; q++) o.elements[q] = e1[q] + (e0[q] - e1[q]) * b.s; } U.bi.value[n].copy(M).multiply(this.m0.makeTranslation(0, b.h / 2, 0)).invert(); U.bp.value[n].copy(V).multiply(o).multiply(this.m0.makeTranslation(0, b.h / 2, 0)); U.bh.value[n].set(b.hw, b.h / 2, b.hl); n++; }
    this.last = seen; U.nb.value = n; const mv = Math.hypot(e[12] - this.cp.x, e[13] - this.cp.y, e[14] - this.cp.z), tr = e[8] * this.cd.x + e[9] * this.cd.y + e[10] * this.cd.z, cut = !this.has || mv > 4 || tr < 0.88;
    if (cut) this.sp.cut = true; U.ks.value = cut ? 0 : this.k * Math.min(1, 0.0125 / Math.max(dt, 1e-3)); this.enabled = this.k > 0 && U.ks.value > 0; this.cp.set(e[12], e[13], e[14]); this.cd.set(e[8], e[9], e[10]); this.pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.has = true;
  }
  render(r, write, read) { this.m.uniforms.tI.value = read.texture; r.setRenderTarget(this.renderToScreen ? null : write); this.q.render(r); }
}
/** カラーグレーディング: 時刻と天気で、影の色・光の色・コントラストを少しずつ変える。まんなかの明るさは変えない */
class GradePass extends Pass {
  constructor() {
    super(); this.m = new THREE.ShaderMaterial({ uniforms: { tI: { value: null }, px: { value: new THREE.Vector2() }, lo: { value: new THREE.Vector3(1, 1, 1) }, hi: { value: new THREE.Vector3(1, 1, 1) }, con: { value: 0 }, sat: { value: 1 }, k: { value: 1 }, sh: { value: 0.3 } }, vertexShader: VS, depthTest: false, depthWrite: false, blending: THREE.NoBlending, fragmentShader: SAFE + `varying vec2 vUv; uniform sampler2D tI; uniform vec2 px; uniform vec3 lo, hi; uniform float con, sat, k, sh; const vec3 Y = vec3(0.2126, 0.7152, 0.0722);
      void main(){ vec2 d = vUv - 0.5, ca = d * dot(d, d) * 0.002 * k; vec3 c = texture2D(tI, vUv).rgb; c.r = mix(c.r, texture2D(tI, vUv - ca).r, 1.0); c.b = texture2D(tI, vUv + ca).b; vec3 a = texture2D(tI, vUv + vec2(px.x, 0.0)).rgb, b = texture2D(tI, vUv - vec2(px.x, 0.0)).rgb, e = texture2D(tI, vUv + vec2(0.0, px.y)).rgb, f = texture2D(tI, vUv - vec2(0.0, px.y)).rgb, mn = min(c, min(min(a, b), min(e, f))), mx = max(c, max(max(a, b), max(e, f))); vec3 w = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, 1e-3), 0.0, 1.0)) * -0.125 * sh; c = clamp((c + (a + b + e + f) * w) / (1.0 + 4.0 * w), 0.0, 1.0);
        float l = dot(c, Y); vec3 g = c * mix(lo / dot(lo, Y), hi / dot(hi, Y), smoothstep(0.08, 0.75, l)); float m = l - 0.42; m *= m < 0.0 ? 0.3 : 1.0; g *= 1.0 + con * m * (1.0 - l) * 1.6; float s = max(g.r, max(g.g, g.b)) - min(g.r, min(g.g, g.b)); g = mix(vec3(dot(g, Y)), g, sat + (sat - 1.0) * (1.0 - s)); c = mix(c, g, k); c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5) - 0.5) / 255.0; gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0); }` }); this.q = new FullScreenQuad(this.m);
  }
  setSize(w, h) { this.m.uniforms.px.value.set(1 / w, 1 / h); }
  /** 夕・夜・くもりの割合（0..1）と、仕上げの種類（0 自然、1 映画、2 あざやか） */
  mood(dusk, night, gray, kind) {
    const u = this.m.uniforms, L = (v, a, b, c, d) => { const t = 1 - Math.max(dusk * (1 - night), night), g = gray * (1 - night); v.set(0, 0, 0); [[a, t * (1 - g)], [b, dusk * (1 - night) * (1 - g * 0.7)], [c, night], [d, g]].forEach(([q, w]) => { v.x += q[0] * w; v.y += q[1] * w; v.z += q[2] * w; }); };
    L(u.lo.value, [0.96, 1.0, 1.05], [0.95, 0.98, 1.08], [0.95, 1.0, 1.05], [0.96, 1.0, 1.04]); L(u.hi.value, [1.015, 1.0, 0.975], [1.09, 1.0, 0.88], [1.02, 1.0, 0.975], [0.99, 1.0, 1.01]);
    u.k.value = kind ? 1 : 0; u.con.value = kind === 2 ? 0.5 : 0.36; u.sat.value = kind === 2 ? 1.22 : 1.05 - gray * 0.08;
  }
  render(r, write, read) { this.m.uniforms.tI.value = read.texture; r.setRenderTarget(this.renderToScreen ? null : write); this.q.render(r); }
}
export class Post {
  constructor(renderer, scene, camera, gu) { this.c = new EffectComposer(renderer); this.scene = new ScenePass(scene, camera, gu); this.motion = new MotionPass(this.scene); this.grade = new GradePass(); this.focus = new FocusPass(this.scene); this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.2, 0.6, 0.95); this.c.addPass(this.scene); this.c.addPass(this.motion); this.c.addPass(this.focus); this.c.addPass(this.bloom); this.c.addPass(new OutputPass()); this.c.addPass(this.grade); this.cam = camera; }
  size(w, h, pr) { this.c.setPixelRatio(pr); this.c.setSize(w, h); }
  sun(dir, col, k) { this.scene.sun.dir.value.copy(dir).transformDirection(this.cam.matrixWorldInverse); this.scene.sun.col.value.copy(col).multiplyScalar(k); }
  /** k = ぼけの強さ 0..1、d = ピントの距離 */
  dof(k, d) { this.focus.enabled = k > 0.02; this.focus.m.uniforms.ks.value = k; this.focus.m.uniforms.fo.value = d; }
  /** 街灯（点の光）を、空気の中で光らせる。k = 空気の濃さ */
  lamps(L, k) { const S = this.scene, V = this.cam.matrixWorldInverse; S.air.value = k; L.forEach((l, i) => { const p = S.lp.value[i], c = S.lc.value[i]; if (!p) return; const v = new THREE.Vector3().copy(l.position).applyMatrix4(V); p.set(v.x, v.y, v.z, l.intensity > 0.01 ? 1 : 0); c.set(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity); }); }
  render() { this.c.render(); }
}
