// 素材の質感。細かい凹凸・色むら・ざらつきを計算で作り、標準の光の計算に差しこむ。
import { ROOM } from './room.js';
import * as THREE from 'three';
import { rng } from './rng.js';

/** 全素材で共有する値 */
export const env = { post: { value: 0 }, sun: { value: new THREE.Vector3(0, 1, 0) }, sunC: { value: new THREE.Color(1, 1, 1) },  skyTop: { value: new THREE.Color(0.2, 0.4, 0.8) }, skyHor: { value: new THREE.Color(0.7, 0.8, 0.9) }, wet: { value: 0 }, night: { value: 0 }, day: { value: 1 }, late: { value: 1 }, time: { value: 0 }, probe: { value: 0 } };

// ───── くり返せるノイズ ─────
function lattice(per, seed) { const r = rng(seed), a = new Float32Array(per * per); for (let i = 0; i < a.length; i++) a[i] = r(); return a; }
function fbm(size, per, oct, seed) {
  const out = new Float32Array(size * size); let amp = 0.5;
  for (let o = 0; o < oct; o++) {
    const L = lattice(per, seed + o * 17), k = per / size;
    for (let y = 0; y < size; y++) { const fy = y * k, iy = fy | 0, ty = fy - iy, sy = ty * ty * (3 - 2 * ty), y1 = (iy + 1) % per;
      for (let x = 0; x < size; x++) { const fx = x * k, ix = fx | 0, tx = fx - ix, sx = tx * tx * (3 - 2 * tx), x1 = (ix + 1) % per;
        const a = L[iy * per + ix], b = L[iy * per + x1], c = L[y1 * per + ix], d = L[y1 * per + x1]; out[y * size + x] += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy); } }
    per *= 2; amp *= 0.5; if (per > size) break;
  }
  return out;
}
/** 高さ・明るさ・ざらつきを 1 枚に詰める: RG=法線 B=明るさ(0.5が標準) A=ざらつき */
function pack(size, H, A, Ro, bump) {
  const d = new Uint8Array(size * size * 4), m = size - 1;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, dx = (H[y * size + ((x + 1) & m)] - H[y * size + ((x - 1) & m)]) * bump, dy = (H[((y + 1) & m) * size + x] - H[((y - 1) & m) * size + x]) * bump, l = 1 / Math.hypot(dx, dy, 1);
    d[i * 4] = 127.5 - dx * l * 127.5; d[i * 4 + 1] = 127.5 - dy * l * 127.5; d[i * 4 + 2] = Math.max(0, Math.min(255, A[i] * 127.5)); d[i * 4 + 3] = Math.max(0, Math.min(255, Ro[i] * 255));
  }
  const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
/** 石つぶをばらまく */
function stones(size, n, r0, r1, seed, H, A, av) {
  const r = rng(seed), m = size - 1;
  for (let k = 0; k < n; k++) {
    const cx = r() * size, cy = r() * size, rad = r0 + r() * (r1 - r0), e = 0.7 + r() * 0.6, tone = 1 + (r() - 0.5) * av, base = r() * 0.25, R = Math.ceil(rad * 1.4);
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const q = (x * x * e + y * y / e) / (rad * rad); if (q >= 1) continue; const h = base + Math.sqrt(1 - q) * 0.75, i = (((cy | 0) + y) & m) * size + (((cx | 0) + x) & m); if (h > H[i]) { H[i] = h; A[i] = tone * (0.75 + 0.25 * Math.sqrt(1 - q)); } }
  }
}
export function makeDetail() {
  const S = 512, N = S * S, mk = (v = 0) => new Float32Array(N).fill(v), D = {};
  const n1 = fbm(S, 4, 7, 11), n2 = fbm(S, 16, 6, 31), n3 = fbm(S, 64, 4, 51);
  { // アスファルト: 骨材の粒とすき間、ひび（1 枚 = 2m）
    const H = mk(), A = mk(0.72), Ro = mk(0.92); stones(S, 13000, 1.6, 4.2, 5, H, A, 0.5);
    for (let i = 0; i < N; i++) { A[i] *= 0.82 + n1[i] * 0.4; H[i] += n2[i] * 0.4; Ro[i] = 0.8 + 0.18 * (1 - H[i]); }
    D.asphalt = pack(S, H, A, Ro, 1.1);
  }
  { // 歩道の舗装ブロック 20cm × 10cm（1 枚 = 1.6m）
    const H = mk(), A = mk(1), Ro = mk(0.85), bw = S / 8, bh = S / 16, r = rng(8), tone = Array.from({ length: 256 }, () => 0.84 + r() * 0.3), tilt = Array.from({ length: 256 }, () => [(r() - 0.5) * 0.12, (r() - 0.5) * 0.12]);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const row = y / bh | 0, xx = (x + (row & 1) * bw / 2) % S, cx = xx / bw | 0, fx = (xx % bw) / bw, fy = (y % bh) / bh, i = y * S + x, id = row * 8 + cx;
      const e = Math.min(fx * bw, (1 - fx) * bw, fy * bh, (1 - fy) * bh), k = Math.min(1, Math.max(0, (e - 1) / 3)); // 目地
      H[i] = k * (1.2 + tilt[id][0] * fx * 3 + tilt[id][1] * fy * 3) + n3[i] * 0.45; A[i] = (0.42 + 0.58 * k) * tone[id] * (0.8 + n2[i] * 0.45); Ro[i] = 0.78 + (1 - k) * 0.2;
    }
    D.paving = pack(S, H, A, Ro, 1.6);
  }
  { // コンクリート・モルタル（1 枚 = 3m）
    const H = mk(), A = mk(1), Ro = mk(0.88), r = rng(9);
    for (let i = 0; i < N; i++) { H[i] = n2[i] * 0.7 + n3[i] * 0.9; A[i] = 0.7 + n1[i] * 0.45 + n3[i] * 0.16; }
    for (let k = 0; k < 420; k++) { const cx = r() * S | 0, cy = r() * S | 0, q = 1 + r() * 2.2; for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (x * x + y * y < q * q) { const i = ((cy + y) & 511) * S + ((cx + x) & 511); H[i] -= 0.25; A[i] *= 0.9; } }
    D.concrete = pack(S, H, A, Ro, 1.0);
  }
  { // 草（1 枚 = 1.4m）
    const H = mk(), A = mk(0.45), Ro = mk(0.95), r = rng(10);
    for (let k = 0; k < 15000; k++) { let x = r() * S, y = r() * S; const a = r() * 6.28, l = 8 + r() * 20, t = 0.55 + r() * 0.95, cv = (r() - 0.5) * 0.12; let an = a; for (let s = 0; s < l; s++) { x += Math.cos(an); y += Math.sin(an); an += cv; const i = ((y | 0) & 511) * S + ((x | 0) & 511), h = s / l; if (h + t * 0.2 > H[i]) { H[i] = h + t * 0.2; A[i] = t * (0.5 + h * 0.75); } } }
    for (let i = 0; i < N; i++) A[i] *= 0.8 + n1[i] * 0.45;
    D.grass = pack(S, H, A, Ro, 1.4);
  }
  { // 玉砂利（1 枚 = 1.2m）
    const H = mk(), A = mk(0.4), Ro = mk(0.85); stones(S, 5200, 5, 12, 12, H, A, 0.55); for (let i = 0; i < N; i++) { A[i] *= 0.9 + n3[i] * 0.3; }
    D.gravel = pack(S, H, A, Ro, 3.2);
  }
  { // 瓦: 波形の桟瓦（1 枚 = 4 列 × 4 段 = 1.1m）
    const H = mk(), A = mk(1), Ro = mk(0.45), c = S / 4, r = rng(13), tone = Array.from({ length: 16 }, () => 0.8 + r() * 0.4);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = (x % c) / c, v = (y % c) / c, id = (y / c | 0) * 4 + (x / c | 0), i = y * S + x, prof = u < 0.32 ? Math.sin(u / 0.32 * Math.PI) * 1.0 : -0.32 * Math.sin((u - 0.32) / 0.68 * Math.PI);
      H[i] = prof * 14 + (1 - v) * 9 + n3[i] * 0.6; const gap = v < 0.05 ? 0.35 : 1, gu = Math.abs(u - 0.33) < 0.02 ? 0.55 : 1; A[i] = tone[id] * gap * gu * (0.75 + n2[i] * 0.5) * (0.85 + 0.2 * prof); Ro[i] = 0.42 + n1[i] * 0.35;
    }
    D.tile = pack(S, H, A, Ro, 0.22);
  }
  { // 大きなむら（汚れ・雨だれ・水たまり用）
    const d = new Uint8Array(N * 4); for (let i = 0; i < N; i++) { d[i * 4] = n1[i] * 255; d[i * 4 + 1] = n2[i] * 255; d[i * 4 + 2] = n3[i] * 255; d[i * 4 + 3] = 255; }
    const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; D.macro = t;
  }
  D.u = {}; for (const k of ['asphalt', 'paving', 'concrete', 'grass', 'gravel', 'tile', 'macro']) D.u[k] = { value: D[k] }; D.u.plaster = { value: D.concrete }; D.u.stone = { value: D.concrete }; D.u.wood = { value: D.concrete }; for (const k of ['barkk', 'barks', 'barkp', 'tiles']) D.u[k] = { value: D.concrete };
  return D;
}
/** 実写の素材（Poly Haven, CC0）が読めたら、計算で作った絵と入れかえる。1 枚に 凹凸・明るさ・ざらつき をまとめる */
export async function loadScans(renderer, D, size, img) {
  const bl = new THREE.ShaderMaterial({ uniforms: { n: { value: null }, d: { value: null } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D n, d; varying vec2 v; void main(){ vec4 a = texture2D(n, v); gl_FragColor = vec4(a.r, a.g, texture2D(d, v).g, a.b); }' });
  const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bl); q.frustumCulled = false; sc.add(q);
  const tx = i => { const t = new THREE.Texture(i); t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; return t; };
  await Promise.all(['asphalt', 'paving', 'concrete', 'grass', 'gravel', 'plaster', 'stone', 'wood', 'barkk', 'barks', 'barkp', 'tiles'].map(async k => {
    const [a, b] = await Promise.all([img(`scan/${k}_n.webp`), img(`scan/${k}_d.webp`)]), rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 });
    bl.uniforms.n.value = tx(a); bl.uniforms.d.value = tx(b); const o = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(sc, cam); renderer.setRenderTarget(o); bl.uniforms.n.value.dispose(); bl.uniforms.d.value.dispose(); D.u[k].value = rt.texture;
  }));
}

// ───── 標準素材への差しこみ ─────
const VERT_HEAD = 'varying vec3 vWP; varying vec3 vWN;\n';
const HASH = 'float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }\n';
/** parts: {head, color, rough, normal, emissive} の GLSL を差しこんだ素材を作る */
export function patched(opts, uniforms, parts, key, fogK) {
  const m = new THREE.MeshStandardMaterial(opts);
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms, { uWet: env.wet, uNight: env.night, uDay: env.day, uLate: env.late, uT: env.time, uProbe: env.probe, uPost: env.post, uSun: env.sun, uSunC: env.sunC });
    sh.vertexShader = VERT_HEAD + sh.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
      vec4 wp_ = vec4(transformed, 1.0); vec3 wn_ = objectNormal;
      #ifdef USE_INSTANCING
        wp_ = instanceMatrix * wp_; wn_ = mat3(instanceMatrix) * wn_;
      #endif
      ${parts.local ? 'vWP = wp_.xyz;' : 'vWP = (modelMatrix * wp_).xyz;'} vWN = mat3(modelMatrix) * wn_; vWN = dot(vWN, vWN) > 1e-8 ? normalize(vWN) : vec3(0.0, 1.0, 0.0);
      ${fogK ? '#ifdef USE_FOG\n vFogDepth *= ' + fogK.toFixed(2) + ';\n#endif' : ''}`);
    if (parts.vertex) sh.vertexShader = (parts.vhead || '') + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + parts.vertex);
    if (parts.vnormal) sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + parts.vnormal);
    let f = sh.fragmentShader;
    f = f.replace('#include <color_fragment>', '#include <color_fragment>\n' + (parts.color || '') + (parts.sss || ''));
    f = f.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (parts.rough || ''));
    f = f.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + (parts.metal || ''));
    f = f.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (parts.normal || ''));
    f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (parts.emissive || ''));
    f = f.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n if (uProbe < 0.5) { vec3 w_ = mix(vec3(1.0), vec3(1.10, 0.995, 0.86), uDay * smoothstep(0.95, 0.4, vWN.y)); reflectedLight.indirectDiffuse *= w_; }'); // 軽い画質は空の明かりだけなので、壁の日かげに、地面からの照り返しの色を足す
    if (parts.final) f = f.replace('#include <opaque_fragment>', parts.final + '\n#include <opaque_fragment>');
    if (parts.mirror) f = f.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.a = 1.0 - uPost * clamp(' + parts.mirror + ', 0.0, 1.0);'); // 画面の透明度に「映りこみの強さ」を書いておく（post.js が使う）
    sh.fragmentShader = (parts.sss ? '#define SSS\n' : '') + 'varying vec3 vWP; varying vec3 vWN; uniform float uWet, uNight, uDay, uLate, uT, uProbe, uPost; uniform vec3 uSun, uSunC;\n' + HASH + (parts.head || '') + '\n' + f;
  };
  m.customProgramCacheKey = () => 'sf-' + key + (fogK || '') + (parts.local ? 'L' : '');
  return m;
}

/** 地面: 描いた絵の色から、舗装の種類を見分けて細かい凹凸を足す */
const groundParts = {
  head: `uniform sampler2D tA, tP, tC, tG, tR, tM, tD;
vec4 gD; float gPud; vec3 gAg; vec3 pvC; vec2 pvN;
/** 歩道のブロック。q=地面の位置 a=向き T=種類 dx,dy=1 画素ぶんの動き。返り値は、細かい傾き・明るさ・粗さ */
vec4 PAVE(vec2 q, float a, float T, vec2 dx, vec2 dy) {
  mat2 R = mat2(cos(a), -sin(a), sin(a), cos(a)); vec2 p = R * q, fw = abs(R * dx) + abs(R * dy) + 1e-5, J = T < 0.5 ? vec2(0.3) : T < 1.5 ? vec2(0.2, 0.1) : vec2(0.6, 0.3); vec2 g = p / J; if (T > 0.5) g.x += 0.5 * mod(floor(g.y), 2.0);
  vec2 i = floor(g), f = fract(g), d = min(f, 1.0 - f) * J; float jw = T > 1.5 ? 0.0022 : T > 0.5 ? 0.0020 : 0.0017, vis = smoothstep(0.75, 0.25, max(fw.x / J.x, fw.y / J.y)), h = h21(i + 0.5), h2 = h21(i * 1.7 + 9.0); vec2 ln = (1.0 - smoothstep(vec2(jw), vec2(jw) + fw, d)) * (jw / (jw + fw * 0.5)); float j = max(ln.x, ln.y);
  vec2 sl = sign(f - 0.5) * smoothstep(vec2(T > 0.5 && T < 1.5 ? 0.007 : 0.004), vec2(0.001), d) * (0.006 / (0.006 + fw)); vec4 m = textureGrad(tC, q / 1.3, dx / 1.3, dy / 1.3); float lum = 0.385 + (m.b - 0.5) * 0.5;
  pvC = T < 0.5 ? vec3(1.0, 0.985, 0.95) * (1.0 + (h - 0.5) * 0.13 * vis) : T < 1.5 ? mix(vec3(0.985, 0.955, 0.90), mix(mix(vec3(1.06, 1.02, 0.95), vec3(0.90, 0.80, 0.70), step(0.52, h)), vec3(0.80, 0.78, 0.75), step(0.86, h)), vis) * (1.0 + (h2 - 0.5) * 0.10 * vis) : vec3(1.02, 1.0, 0.965) * (1.0 + (h - 0.5) * 0.17 * vis);
  if (T > 1.5) { vec2 s = p / 0.0055; float w = smoothstep(1.4, 0.4, max(fw.x, fw.y) / 0.0055), n = h21(floor(s)); pvC *= mix(1.0, n > 0.84 ? 0.58 : n < 0.22 ? 1.24 : 1.0, w); } else { vec2 s = p / 0.0040; float w = smoothstep(1.4, 0.4, max(fw.x, fw.y) / 0.0040), n = h21(floor(s)); pvC *= 1.0 + (n - 0.5) * 0.34 * w; }
  pvC *= mix(1.0, h2 > 0.985 ? 0.80 : h2 < 0.012 ? 1.10 : 1.0, vis); pvC *= 1.0 - 0.58 * j; vec2 N = sl * 0.55 + (vec2(h, h2) - 0.5) * 0.035 * vis; N = N * R;
  return vec4(clamp(m.rg * 0.6 + 0.2 + N * 0.5, 0.0, 1.0), lum, mix(T > 1.5 ? 0.62 : 0.86, 0.95, j) - 0.06 * h * vis);
}
`,
  color: `
    float seam_ = 0.0; float cd_ = length(vWP - cameraPosition);
    if (cd_ < 34.0 && uPost > 0.5) { // 近くでは、舗装・土・草の境目を締める（まわり 8 点の両端の色へ寄せる）
      vec2 px_ = 1.5 / vec2(textureSize(map, 0)); const vec3 K_ = vec3(-1.4, 1.6, 1.0); vec3 lo_ = diffuseColor.rgb, hi_ = lo_; float mc_ = dot(sqrt(lo_), K_), ml_ = mc_, mh_ = mc_;
      for (int i = 0; i < 8; i++) { float a_ = float(i) * 0.785398; vec3 s_ = textureLod(map, vMapUv + vec2(cos(a_), sin(a_)) * px_, 0.0).rgb; float m_ = dot(sqrt(s_), K_); if (m_ < ml_) { ml_ = m_; lo_ = s_; } if (m_ > mh_) { mh_ = m_; hi_ = s_; } }
      float d_ = mh_ - ml_, k_ = smoothstep(0.05, 0.12, d_) * smoothstep(34.0, 22.0, cd_), t_ = (mc_ - ml_) / max(d_, 1e-3); diffuseColor.rgb = mix(diffuseColor.rgb, mix(lo_, hi_, smoothstep(0.42, 0.58, t_)), k_); seam_ = k_ * smoothstep(0.24, 0.04, abs(t_ - 0.5)); }
    vec3 g_ = pow(max(diffuseColor.rgb, 0.0), vec3(0.4545)); float lum_ = dot(g_, vec3(0.333));
    float wG = smoothstep(0.02, 0.07, g_.g - max(g_.r, g_.b)); float wR = smoothstep(0.055, 0.085, g_.r - g_.b) * (1.0 - wG);
    float wA = (1.0 - smoothstep(0.43, 0.48, lum_)) * (1.0 - wG) * (1.0 - wR); float wP = smoothstep(0.625, 0.655, lum_) * (1.0 - smoothstep(0.76, 0.8, lum_)) * (1.0 - wG) * (1.0 - wR);
    float wC = max(0.0, 1.0 - wG - wR - wA - wP); float line_ = smoothstep(0.72, 0.8, lum_) * (1.0 - wG) * (1.0 - wR);
    vec2 q_ = vWP.xz; vec3 mac = texture2D(tM, q_ / 23.0).rgb; vec3 mac2 = texture2D(tM, q_ / 71.0 + 0.37).rgb;
    // アスファルト: 実写の凹凸を向きと大きさを変えて 2 重に重ね、くり返しとひびの目立ちを消す。近くでは骨材の粒を 1 つずつ出す
    vec4 dA = texture2D(tA, q_ / 2.0); { vec4 d2_ = texture2D(tA, mat2(0.8, -0.6, 0.6, 0.8) * q_ / 1.37 + 0.31); float old_ = smoothstep(0.56, 0.68, mac.b * 0.6 + mac2.r * 0.45); dA = mix(d2_, dA, 0.5); dA.b = mix(max(dA.b, 0.41 + 0.16 * (dA.b - 0.3)), dA.b, old_ * 0.8); dA.rg = mix(mix(vec2(0.5), dA.rg, 0.7), dA.rg, old_); }
    gAg = vec3(0.0); if (cd_ < 16.0 && wA + line_ > 0.02) { float n_ = smoothstep(16.0, 5.0, cd_); vec2 g1_ = q_ / 0.0115, c_ = floor(g1_), best_ = vec2(0.0); float md_ = 9.0, id_ = 0.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o_ = c_ + vec2(float(i), float(j)); vec2 r_ = o_ + 0.15 + 0.7 * vec2(h21(o_ + 0.7), h21(o_ + 5.1)) - g1_; float l_ = dot(r_, r_) * (0.7 + 0.9 * h21(o_ + 2.2)); if (l_ < md_) { md_ = l_; best_ = r_; id_ = h21(o_ + 8.8); } }
      float w_ = n_ * smoothstep(0.9, 0.35, max(fwidth(g1_.x), fwidth(g1_.y))), st_ = smoothstep(0.42, 0.12, md_), k_ = mix(1.0, 0.45, line_); gAg = vec3(-best_ * 1.5 * smoothstep(0.02, 0.3, md_), st_) * w_ * k_; dA.b *= mix(1.0, mix(0.60, 0.82 + 0.75 * id_ * id_ + (id_ > 0.93 ? 0.5 : 0.0), st_), w_ * k_ * 0.85); dA.a = mix(dA.a, mix(0.95, 0.55, st_ * id_), w_ * 0.7); }
    vec4 di_ = texture2D(tD, vMapUv); vec2 qx_ = dFdx(q_), qy_ = dFdy(q_); vec4 pv_ = vec4(0.5); pvC = vec3(1.0); if (wP > 0.01) { pv_ = PAVE(q_, floor(di_.r * 255.0 + 0.5) * 0.0872665, floor(di_.g * 255.0 + 0.5), qx_, qy_); diffuseColor.rgb *= mix(vec3(1.0), pvC, wP); }
    gD = dA * (wA + line_ * 0.0) + pv_ * wP + mix(texture2D(tC, q_ / 3.0), dA, line_) * wC + texture2D(tG, q_ / 1.4) * wG + texture2D(tR, q_ / 1.2) * wR;
    float far_ = smoothstep(25.0, 90.0, length(vWP - cameraPosition));
    diffuseColor.rgb *= mix(gD.b * 2.0, 1.0, line_ * 0.55) * (0.78 + 0.44 * mac.r) * (0.86 + 0.28 * mac2.g);
    diffuseColor.rgb *= 1.0 - 0.35 * smoothstep(0.62, 0.72, mac.g) * (wA + wP) * mac2.r;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.03, 1.0, 0.94), 0.8);
    diffuseColor.rgb *= 1.0 + 0.25 * wA * (1.0 - uWet * 0.6);
    gPud = uWet * smoothstep(0.52, 0.6, mac.r * 0.6 + mac2.g * 0.45) * (1.0 - wG) * smoothstep(0.7, 0.95, vWN.y);
    diffuseColor.rgb *= 1.0 - line_ * (0.20 + 0.30 * smoothstep(0.92, 0.55, dA.b * 2.0) * (1.0 - far_) + 0.12 * mac.g); diffuseColor.rgb *= 1.0 - uWet * 0.42 * (1.0 - wG * 0.5); diffuseColor.rgb *= 1.0 - 0.34 * seam_ * (1.0 - line_);`,
  rough: 'roughnessFactor = mix(gD.a, 0.42, uWet * 0.75); roughnessFactor = mix(roughnessFactor, 0.04, gPud); roughnessFactor = max(roughnessFactor, 0.6 * smoothstep(8.0, 45.0, length(vWP - cameraPosition)));',
  normal: `{ vec3 dn = (vec3(gD.r * 2.0 - 1.0, 0.0, gD.g * 2.0 - 1.0) + vec3(gAg.x, 0.0, gAg.y) * 0.55 * max(wA, line_)) * (1.0 - gPud) * (1.0 - far_ * 0.7);
    if (gPud > 0.0 && far_ < 0.5) { vec2 rp = vWP.xz * 3.0; vec2 c_ = floor(rp); float h_ = h21(c_), t_ = fract(uT * 0.9 + h_); vec2 o_ = fract(rp) - 0.5; float r_ = length(o_); dn.xz += normalize(o_ + 1e-4) * sin((r_ - t_ * 0.5) * 50.0) * smoothstep(0.08, 0.0, abs(r_ - t_ * 0.5)) * (1.0 - t_) * 0.35 * gPud * (1.0 - far_ * 2.0) * smoothstep(26.0, 8.0, length(vWP - cameraPosition)); }
    normal = normalize(normal + mat3(viewMatrix) * dn * 0.9); }`,
  mirror: '(0.10 + 0.90 * pow(1.0 - clamp(dot(normalize(vViewPosition), mat3(viewMatrix) * vWN), 0.0, 1.0), 2.6)) * mix(uWet * 0.8 * (1.0 - wG) * (0.55 + 0.45 * smoothstep(0.35, 0.6, mac.g)), 1.0, gPud) * step(0.02, uWet)',
};
/** 歩道のブロックの計算だけ（twin.js でも使う） */
export const PAVE_GLSL = groundParts.head.slice(groundParts.head.indexOf('/** 歩道のブロック'));
const NODIR = new THREE.DataTexture(new Uint8Array(4), 1, 1); NODIR.needsUpdate = true;
export function groundMaterial(D, map, dir) { return patched({ map, alphaTest: 0.5, roughness: 1, metalness: 0 }, { tD: { value: dir || NODIR }, tA: D.u.asphalt, tP: D.u.paving, tC: D.u.concrete, tG: D.u.grass, tR: D.u.gravel, tM: D.u.macro }, groundParts, 'ground'); }

/** 点字ブロック: 30cm 角。uv=(よこ, 進む向き) m。よこが 10 以上なら、止まれの点 */
export function tactileMaterial(D) {
  return patched({ roughness: 0.7, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }, { tC: D.u.concrete, tM: D.u.macro }, {
    head: 'uniform sampler2D tC, tM; varying vec2 vTc; vec2 tcN; vec2 tcU;\n', vhead: 'varying vec2 vTc;\n', vertex: 'vTc = uv;',
    color: `{ vec2 p = vTc; float dt_ = step(9.5, p.x); p.x -= 10.0 * dt_; vec2 fw = fwidth(p) + 1e-5; vec2 f = fract(p / 0.3) * 0.3, e = min(f, 0.3 - f); float jn = max((1.0 - smoothstep(0.002, 0.002 + fw.x, e.x)) * 0.002 / (0.002 + fw.x * 0.5), (1.0 - smoothstep(0.002, 0.002 + fw.y, e.y)) * 0.002 / (0.002 + fw.y * 0.5)); float vis = smoothstep(0.030, 0.010, max(fw.x, fw.y)), h; tcN = vec2(0.0);
      if (dt_ > 0.5) { vec2 c = (fract(f / 0.06) - 0.5) * 0.06; float r = length(c); h = smoothstep(0.0165, 0.0105, r); tcN = c / max(r, 1e-4) * smoothstep(0.0175, 0.014, r) * smoothstep(0.009, 0.012, r); }
      else { float c = (fract(f.x / 0.075) - 0.5) * 0.075, l = smoothstep(0.012, 0.018, e.y); h = smoothstep(0.0165, 0.0115, abs(c)) * l; tcN.x = sign(c) * smoothstep(0.0175, 0.014, abs(c)) * smoothstep(0.010, 0.013, abs(c)) * l; }
      tcN *= vis; h = mix(0.45, h, vis); vec3 m = texture2D(tM, vWP.xz / 5.0).rgb; float g = texture2D(tC, vWP.xz / 1.1).b, id = h21(floor(p / 0.3) + floor(vWP.xz / 40.0)); vec3 c_ = mix(vec3(0.66, 0.40, 0.045), vec3(0.72, 0.47, 0.10), id) * (0.80 + 0.40 * g) * (0.86 + 0.20 * h); c_ = mix(c_, vec3(0.30, 0.26, 0.19), smoothstep(0.45, 0.8, m.g) * 0.45 * (1.0 - 0.5 * h)); diffuseColor.rgb = c_ * (1.0 - 0.5 * jn) * (1.0 - uWet * 0.35); float yw_ = 0.0; }`,
    rough: 'roughnessFactor = mix(0.72, 0.25, uWet * 0.8);',
    normal: '{ vec2 a_ = dFdx(vTc), b_ = dFdy(vTc); vec3 X_ = dFdx(vWP), Y_ = dFdy(vWP); float d_ = a_.x * b_.y - b_.x * a_.y; if (abs(d_) > 1e-12) { vec3 T_ = (X_ * b_.y - Y_ * a_.y) / d_, B_ = (Y_ * a_.x - X_ * b_.x) / d_; normal = normalize(normal + mat3(viewMatrix) * (normalize(T_ + 1e-6) * tcN.x + normalize(B_ + 1e-6) * tcN.y) * 0.8); } }',
  }, 'tactile');
}
/** 道路の標示の塗料: 縁はくっきり、路面の粒の谷ですり切れ、車の通る所ほど薄い。黄色い印（青が 0）は「止まれ」の字 */
export function markMaterial(D) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 384; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 512, 384); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.translate(256, 200); g.scale(1, 2.05); g.font = '900 160px "Hiragino Sans","Noto Sans CJK JP","Noto Sans JP",sans-serif'; g.fillText('止まれ', 0, 0, 496); g.restore();
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8;
  return patched({ vertexColors: true, roughness: 0.62, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }, { tA: D.u.asphalt, tM: D.u.macro, tS: { value: t } }, {
    head: 'uniform sampler2D tA, tM, tS; varying vec2 vMk; vec4 mD; float mWr;\n', vhead: 'varying vec2 vMk;\n', vertex: 'vMk = uv;',
    color: `bool tx_ = vColor.b < 0.01 && vColor.r > 0.9; vec2 q_ = vWP.xz; mD = texture2D(tA, q_ / 2.0); vec4 d2_ = texture2D(tA, mat2(0.8, -0.6, 0.6, 0.8) * q_ / 1.37 + 0.31); vec3 m_ = texture2D(tM, q_ / 7.0).rgb, m2_ = texture2D(tM, q_ / 41.0 + 0.2).rgb; float cd_ = length(vWP - cameraPosition), a_;
      if (tx_) { a_ = texture2D(tS, vMk).r; a_ = clamp((a_ - 0.5) / max(fwidth(a_), 0.02) + 0.5, 0.0, 1.0); diffuseColor.rgb = vec3(0.80, 0.79, 0.75); }
      else { float w_ = max(length(vec2(dFdx(vMk.x), dFdy(vMk.x))), 1e-4); a_ = clamp((vMk.y - abs(vMk.x)) / w_ + 0.5, 0.0, 1.0); }
      float ht_ = mix(mD.b, d2_.b, 0.5) + (h21(floor(q_ / 0.008)) - 0.5) * 0.16 * smoothstep(14.0, 4.0, cd_), old_ = smoothstep(0.38, 0.72, m_.r * 0.6 + m2_.g * 0.5); mWr = smoothstep(0.12 + old_ * 0.14, 0.24 + old_ * 0.20, ht_); // 谷から先にすり切れる
      diffuseColor.a *= a_ * mix(mWr, 0.86 - old_ * 0.22, smoothstep(10.0, 40.0, cd_)) * 0.96; diffuseColor.rgb *= (0.70 + 0.22 * m_.g + 0.22 * ht_) * (1.0 - uWet * 0.25);`,
    rough: 'roughnessFactor = mix(0.62, 0.16, uWet * 0.8);',
    normal: 'normal = normalize(normal + mat3(viewMatrix) * vec3(mD.r * 2.0 - 1.0, 0.0, mD.g * 2.0 - 1.0) * 0.5);',
  }, 'mark');
}

const TRI = `
  vec3 wn = normalize(vWN); vec3 tu = abs(wn.y) > 0.999 ? vec3(1.0, 0.0, 0.0) : normalize(cross(vec3(0.0, 1.0, 0.0), wn)); vec3 tv = cross(wn, tu);
  vec2 wuv = vec2(dot(vWP, tu), dot(vWP, tv));`;
/** 名所の部材の色から、材質を決める（landmarks.js の C と同じ色）。石・塗り・金・青銅・銅板・鉄で、光の返しかたを変える */
const LMK = { stone: [0x9a968c, 0x6f6d68, 0xb9b4a8, 0x8d897f, 0xc9c2b0, 0xaaa392], lac: [0xb5392a, 0x8f2c22, 0xc8281e, 0xd2552b], gold: [0xc9a13b], brz: [0x6a6c58], cop: [0x5f9484], iron: [0x2c2e30, 0x8a9096], brk: [0x8f4a36], gls: [0x232c36], stp: [0xb7b2a5], mon: [0x9c988e, 0xa6a297, 0x89857c] };
const LMC = Object.entries(LMK).map(([k, l]) => `bool ${k}_(vec3 c) { return ${l.map(h => { const c = new THREE.Color(h); return `is_(c, vec3(${c.r.toFixed(5)}, ${c.g.toFixed(5)}, ${c.b.toFixed(5)}))`; }).join(' || ')}; }`).join('\n');
const LMHEAD = () => WALLTEX.slice(WALLTEX.indexOf('/** 目地のある')) + `float lK, lR, lM; vec2 lN; bool is_(vec3 a, vec3 b) { vec3 d = abs(a - b); return max(d.r, max(d.g, d.b)) < 0.0025; }\n${LMC}\n`;
const LMCOL = `
      kO = 0.0; kA = 1.0; if (brk_(vColor.rgb) && abs(wn.y) < 0.6) { vec3 v_ = normalize(vWP - cameraPosition); SKINX(14.0, wuv, vec3(dot(v_, tu), dot(v_, tv), -dot(v_, wn)), vec3(dot(uSun, tu), dot(uSun, tv), dot(uSun, wn))); diffuseColor.rgb = kB * vec3(1.18, 1.0, 0.95) * kA * (0.80 + 0.30 * pm.r); }
      lK = 0.0; lN = vec2(0.0); lR = 0.0; lM = 0.0; { vec3 v_ = vColor.rgb; float nr_ = smoothstep(60.0, 18.0, length(vWP - cameraPosition)), vt_ = step(abs(wn.y), 0.6);
        if (stone_(v_) || stp_(v_) || mon_(v_)) { lK = 1.0; bool sp_ = stp_(v_), mo_ = mon_(v_); mS = 0.0; mW = 0.0; mL = 0.0; float rh_ = 0.44, r_ = floor(vWP.y / rh_), bw_ = 0.95 + 0.35 * h21(vec2(r_, 3.0)); vec2 q_ = vt_ > 0.5 ? vec2(wuv.x / bw_ + 0.5 * mod(r_, 2.0) + 0.2 * h21(vec2(r_, 9.0)), vWP.y / rh_) : vWP.xz / 0.9, i_ = floor(q_), f_ = fract(q_); if (sp_) { q_ = vec2(wuv.x / 1.5 + 0.5 * mod(floor(vWP.y / 0.1 + 0.5), 2.0), 0.5 + floor(vWP.y / 0.1 + 0.5)); i_ = floor(q_); f_ = vec2(fract(q_.x), 0.5); bw_ = 1.5; rh_ = 0.44; if (vt_ < 0.5) f_ = vec2(0.5); } if (mo_) { f_ = vec2(0.5); i_ = vec2(0.0); } // 段石: 横の目地は出さず、縦の継ぎ目だけ
 vec2 e_ = min(f_, 1.0 - f_) * (vt_ > 0.5 ? vec2(bw_, rh_) : vec2(0.9)); float cv_ = step(length(fwidth(wn)), 0.0004), j_ = mix(1.0, min(e_.x, e_.y), cv_ * step(-0.5, wn.y)), a_ = mix(0.5, h21(i_ + 1.7), cv_), b_ = mix(0.5, h21(i_ * 1.3 + 8.1), cv_); // 切石積み（丸い柱と天井には目地を出さない）
          float px_ = max(fwidth(wuv.x), fwidth(wuv.y)) + 1e-4; diffuseColor.rgb *= mix(0.90 + 0.20 * a_, 1.0, 1.0 - max(nr_, 0.35)) * mix(vec3(1.0), vec3(1.04, 1.0, 0.93), b_); diffuseColor.rgb *= 1.0 - 0.36 * smoothstep(0.007 + px_ * 0.7, 0.003, j_) * max(nr_, 0.15);
          { vec2 g2_ = wuv / 0.006; float w_ = cv_ * smoothstep(1.6, 0.4, max(fwidth(g2_.x), fwidth(g2_.y))), s_ = h21(floor(g2_)); diffuseColor.rgb *= mix(1.0, s_ > 0.86 ? 0.55 : s_ < 0.18 ? 1.28 : 1.0, w_); } // 御影石の粒
          vec2 d_ = min(f_, 1.0 - f_) * vec2(bw_, rh_); lN = vec2(f_.x < 0.5 ? -1.0 : 1.0, f_.y < 0.5 ? -1.0 : 1.0) * vec2(smoothstep(0.022, 0.0, d_.x), smoothstep(0.022, 0.0, d_.y)) * 0.6 * nr_ * cv_; lR = 0.72 + 0.2 * a_; if (mo_) { float ms_ = smoothstep(0.50, 0.72, pm.g) * (0.35 + 0.65 * smoothstep(0.1, 0.8, wn.y)); diffuseColor.rgb = mix(diffuseColor.rgb * (0.84 + 0.3 * pm.r), vec3(0.17, 0.20, 0.10), ms_ * 0.55); } } // 彫った石: 目地はなく、上の面に苔
        else if (lac_(v_)) { lK = 2.0; float up_ = abs(wn.y) > 0.4 && cameraPosition.y < vWP.y ? 0.15 : 1.0, ol_ = smoothstep(0.50, 0.74, pm.g) * up_, st_ = texture2D(tM, vec2(wuv.x / 0.9, wuv.y / 14.0)).g; diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))), diffuseColor.rgb, 0.84) * (0.72 + 0.16 * pm.r) * (1.0 - 0.22 * smoothstep(0.5, 0.75, st_)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.80, 0.66, 0.60) + vec3(0.012), ol_ * 0.6); lR = mix(0.30, 0.62, ol_); } // 漆・丹塗り: つやと、色あせ
        else if (gold_(v_)) { lK = 3.0; diffuseColor.rgb = vec3(0.86, 0.60, 0.22) * (0.75 + 0.35 * pm.r); lM = 0.95; lR = 0.26 + 0.16 * pm.g; }
        else if (brz_(v_)) { lK = 4.0; float g_2 = smoothstep(0.45, 0.7, pm.g); diffuseColor.rgb = mix(vec3(0.20, 0.16, 0.10), vec3(0.17, 0.26, 0.21), g_2) * (0.8 + 0.4 * pm.r); lM = mix(0.85, 0.15, g_2); lR = mix(0.36, 0.75, g_2); }
        else if (cop_(v_)) { lK = 5.0; float s_ = texture2D(tM, vec2(wuv.x / 1.3, wuv.y / 17.0)).r; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.72, 0.68), smoothstep(0.42, 0.68, s_) * 0.7); diffuseColor.rgb *= 1.0 - 0.3 * smoothstep(0.012, 0.004, abs(fract(wuv.x / 0.45) - 0.5) * 0.45) * nr_; lM = 0.12; lR = 0.55 + 0.25 * s_; } // 緑青の銅板と、はぎ目
        else if (kO > 0.5) { lK = 7.0; lR = kR; lN = kN; } else if (gls_(v_)) { lK = 6.2; lM = 0.0; lR = 0.05; vec2 g_7 = floor(vWP.xz / 2.4) + floor(vWP.y / 3.6) * 7.0; float cu_ = step(0.45, h21(g_7)); diffuseColor.rgb = mix(vec3(0.012, 0.016, 0.02), vec3(0.17, 0.16, 0.135) * (0.8 + 0.2 * sin(wuv.x * 46.0)), cu_ * 0.6); }
        else if (iron_(v_)) { lK = 6.0; lM = 0.75; lR = 0.38 + 0.25 * pm.g; } }`;
/** 手もと（約 7m より近く）の細かい模様: 大きい模様だけでは、寄ると絵がぼけるので、砂粒と小さな凹凸を 2 段重ねる。k = 強さ */
const MIC = k => ` { float n_ = smoothstep(8.0, 1.6, length(vWP - cameraPosition)) * (${k}); mic_ = vec2(0.0); if (n_ > 0.01) { vec4 a_ = texture2D(tC, wuv / 0.37), b_ = texture2D(tC, wuv.yx / 0.093 + 0.3); diffuseColor.rgb *= mix(1.0, clamp((0.35 + a_.b * 1.3) * (0.30 + b_.b * 1.4), 0.45, 1.6), n_ * 0.55); mic_ = (a_.rg + b_.rg - 1.0) * n_ * 0.8; } }`;
/** ふつうの物（コンクリート・木・金属の部材）。o.lm = 名所用に、色から材質を細かく分ける */
export function plainMaterial(D, o = {}, fogK) {
  return patched({ vertexColors: true, roughness: o.roughness ?? 0.85, metalness: o.metalness ?? 0 }, { tC: D.u.concrete, tM: D.u.macro, tW: D.u.wood, tP: D.u.paving, tR: D.u.gravel }, {
    head: 'uniform sampler2D tC, tM, tW, tP, tR; vec4 pD; vec3 pU, pV; vec2 mic_; float mW, mS, mL, mG, mM;\n' + (o.lm ? LMHEAD() : ''),
    color: TRI + ` pU = tu; pV = tv; pD = texture2D(tC, wuv / 1.7); vec3 pm = texture2D(tM, wuv / 13.0).rgb;
      // 色から素材を見分ける: 茶色は木、あざやかな色は塗り（うるし・ペンキ）、上を向いた灰色は石畳
      vec3 g_ = pow(max(diffuseColor.rgb, 0.0), vec3(0.4545)); float mx_ = max(g_.r, max(g_.g, g_.b)), mn_ = min(g_.r, min(g_.g, g_.b)), sat_ = (mx_ - mn_) / max(mx_, 0.02), gr_ = g_.g / max(g_.r, 0.02);
      mW = smoothstep(0.66, 0.71, gr_) * smoothstep(0.86, 0.83, gr_) * smoothstep(0.32, 0.38, sat_) * smoothstep(0.62, 0.56, sat_) * step(g_.b, g_.g);
      mL = smoothstep(0.42, 0.58, sat_) * smoothstep(0.25, 0.4, mx_) * (1.0 - mW); mG = smoothstep(0.755, 0.775, gr_) * smoothstep(0.90, 0.87, gr_) * smoothstep(0.52, 0.60, sat_) * smoothstep(0.90, 0.84, sat_) * smoothstep(0.58, 0.68, mx_); mL *= 1.0 - mG; mW *= 1.0 - mG; mS = smoothstep(0.93, 0.98, wn.y) * smoothstep(0.24, 0.18, sat_) * smoothstep(0.42, 0.52, mx_) * smoothstep(0.90, 0.84, mx_)${o.con ? ' * 0.0' : ''};
      mM = ${o.con ? '0.0' : 'smoothstep(0.010, 0.020, g_.b - g_.r) * smoothstep(0.15, 0.11, sat_) * smoothstep(0.24, 0.32, mx_) * smoothstep(0.93, 0.90, mx_)'}; mS *= 1.0 - mM; // 青みのある灰色は金属（アルミ・ステンレス・亜鉛びき）
      if (mW > 0.01) { vec4 w_ = texture2D(tW, vec2(wuv.x, wuv.y * 0.72) / 1.15); if (abs(wn.y) > 0.7) w_ = texture2D(tW, wuv.yx / 1.15); pD = mix(pD, w_, mW); }
      if (mS > 0.01) pD = mix(pD, texture2D(tP, vWP.xz / 1.6), mS);
      { vec3 b_ = min(abs(vColor.rgb - vec3(0.25415, 0.23074, 0.18782)), abs(vColor.rgb - vec3(0.23455, 0.21223, 0.17144))); if (max(b_.r, max(b_.g, b_.b)) < 0.004 && wn.y > 0.9) { mS = 0.0; pD = texture2D(tR, vWP.xz / 1.1); pD.b = mix(pD.b, 0.5, 0.15); diffuseColor.rgb *= vec3(0.86, 0.76, 0.66) * (0.85 + 0.3 * pm.g); } } // 線路の砂利: 鉄さびで茶色っぽい
      if (mL > 0.01) { vec4 w_ = texture2D(tW, vec2(wuv.x, wuv.y * 0.5) / 1.6); pD = mix(pD, vec4(mix(vec2(0.5), w_.rg, 0.45), mix(0.5, w_.b, 0.16), 0.42 + w_.a * 0.2), mL); float wear_ = smoothstep(0.66, 0.74, pm.g * 0.7 + w_.b * 0.4) * (abs(wn.y) > 0.4 && cameraPosition.y < vWP.y ? 0.0 : 1.0); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.55, 0.5), wear_ * mL * 0.5); }
      diffuseColor.rgb *= mix(1.0, pD.b * 2.0, 0.65 + 0.3 * max(mW, mS)) * mix(0.8 + 0.4 * pm.r, 0.93 + 0.14 * pm.r, mL);
      { vec3 st_ = texture2D(tM, vec2(wuv.x / 2.3, wuv.y / 19.0)).rgb; diffuseColor.rgb *= 1.0 - 0.22 * smoothstep(0.5, 0.72, st_.g) * step(abs(wn.y), 0.5); } // 雨だれ
${o.lm ? LMCOL : ''}
      if (mM > 0.01) { float cd_ = length(vWP - cameraPosition); vec4 h_ = texture2D(tC, vec2(wuv.x / 0.9, wuv.y / 0.045)); float ln_ = smoothstep(9.0, 3.0, cd_); pD = mix(pD, vec4(0.5 + (h_.r - 0.5) * 0.10 * ln_, 0.5, mix(0.5, h_.b, 0.22 * ln_), 0.5), mM); vec3 c_ = pow(g_, vec3(2.2)) * (0.86 + 0.24 * pm.r) * mix(1.0, 0.80 + 0.40 * h_.b, ln_ * 0.5); c_ *= 1.0 - 0.30 * smoothstep(0.60, 0.76, pm.g); diffuseColor.rgb = mix(diffuseColor.rgb, c_ * 1.12, mM); } // 引いた筋と、白くくもった跡
     ${MIC('max(0.0, 1.0 - mM - mL * 0.7) * (1.0 - mW * 0.5)' + (o.lm ? ' * step(lK, 1.5)' : ''))}
       diffuseColor.rgb *= 1.0 - uWet * 0.28 * step(0.3, wn.y);`,
    metal: 'metalnessFactor = mix(metalnessFactor, 0.28, mM); if (mG > 0.01) { metalnessFactor = mix(metalnessFactor, 0.95, mG); roughnessFactor = mix(roughnessFactor, 0.30 + 0.16 * pD.b, mG); }' + (o.lm ? ' if (lK > 0.5) metalnessFactor = lM;' : ''), // 金箔・金具
    rough: 'roughnessFactor = clamp(roughnessFactor * mix(0.75 + pD.b * 0.5, 0.42 + pD.a * 0.25, mL), 0.05, 1.0); roughnessFactor = mix(roughnessFactor, 0.30 + 0.24 * pD.b, mM);' + (o.lm ? ' if (lK > 0.5) roughnessFactor = lR;' : '') + ' roughnessFactor = mix(roughnessFactor, 0.3, uWet * 0.5); float pud_ = mS * uWet * smoothstep(0.50, 0.60, texture2D(tM, vWP.xz / 23.0).r * 0.6 + texture2D(tM, vWP.xz / 71.0 + 0.37).g * 0.45); roughnessFactor = mix(roughnessFactor, 0.05, pud_);',
    mirror: '(0.10 + 0.90 * pow(1.0 - clamp(dot(normalize(vViewPosition), mat3(viewMatrix) * vWN), 0.0, 1.0), 2.6)) * mS * mix(uWet * 0.75, 1.0, pud_) * step(0.02, uWet)' + (o.lm ? ' + (lK > 2.5 && lK < 3.5 ? 0.30 : lK > 6.1 && lK < 6.3 ? 0.10 + 0.5 * pow(1.0 - abs(dot(normalize(vWP - cameraPosition), normalize(vWN))), 4.0) : 0.0)' : ''),
    normal: (o.lm ? 'if (lK > 0.5 && lK < 1.5 || lK > 6.5) normal = normalize(normal + mat3(viewMatrix) * (pU * lN.x + pV * lN.y)); ' : '') + 'normal = normalize(normal + mat3(viewMatrix) * (1.0 - pud_) * (pU * (pD.r * 2.0 - 1.0) + pV * (pD.g * 2.0 - 1.0)) * (0.5 + 0.6 * max(mW, mS)) + mat3(viewMatrix) * (pU * mic_.x + pV * mic_.y) * 0.7);',
    // 漆の上塗り: 下の色とは別に、すきとおった層が太陽と空を鋭く映す。木は木目に沿ってにぶく光る
    final: `if (mL > 0.05 || mW > 0.05) { vec3 V_ = normalize(vViewPosition), N_ = normalize(mix(normal, normalize(vNormal), 0.6)), S_ = normalize(mat3(viewMatrix) * uSun), H_ = normalize(V_ + S_); float lit_ = clamp(dot(reflectedLight.directDiffuse, vec3(0.33)) / max(2e-3, dot(diffuseColor.rgb, vec3(0.33))), 0.0, 1.5), f_ = 0.04 + 0.96 * pow(1.0 - clamp(dot(N_, V_), 0.0, 1.0), 5.0); float nh_ = max(dot(N_, H_), 0.0);
      vec3 sk_ = mix(vec3(0.10, 0.10, 0.09), vec3(0.46, 0.58, 0.74), smoothstep(-0.25, 0.5, reflect(-V_, N_).y)) * (0.12 + 0.88 * uDay); outgoingLight += mL * (uSunC * lit_ * (pow(nh_, 420.0) * 1.6 + pow(nh_, 60.0) * 0.10) + sk_ * f_ * 0.8 * (1.0 - 0.6 * uProbe));
      vec3 T_ = normalize(mat3(viewMatrix) * pV); float th_ = dot(T_, H_); outgoingLight += mW * uSunC * diffuseColor.rgb * lit_ * pow(max(0.0, 1.0 - th_ * th_), 40.0) * nh_ * 0.35; }`,
  }, o.lm ? 'plainLm' : o.con ? 'plainCon' : 'plain', fogK);
}
/** 灯の面: 昼はうすく、夜は明るく光る */
export function litMaterial() { return patched({ vertexColors: true, roughness: 0.5 }, {}, { color: 'diffuseColor.rgb *= 0.35;', emissive: 'totalEmissiveRadiance += vColor.rgb * mix(0.30, 0.72, uNight);' }, 'lit', 0.6); }
/** 石垣: 実物の石積みの写真から */
export function stoneMaterial(D, fogK) {
  return patched({ vertexColors: true, roughness: 0.92 }, { tC: D.u.stone, tM: D.u.macro }, {
    head: 'uniform sampler2D tC, tM; vec4 pD; vec3 pU, pV;\n',
    color: TRI + ` pU = tu; pV = tv; pD = texture2D(tC, wuv / 3.2); vec3 pm = texture2D(tM, wuv / 17.0).rgb;
      diffuseColor.rgb *= mix(1.0, pD.b * 2.0, 0.95) * (0.72 + 0.5 * pm.r); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.09, 0.11, 0.05), smoothstep(0.58, 0.78, pm.g) * 0.4); diffuseColor.rgb *= 1.0 - uWet * 0.35;`,
    rough: 'roughnessFactor = mix(roughnessFactor, 0.35, uWet * 0.6);',
    normal: 'normal = normalize(normal + mat3(viewMatrix) * (pU * (pD.r * 2.0 - 1.0) + pV * (pD.g * 2.0 - 1.0)) * 1.3);',
  }, 'ishi', fogK);
}
/** 瓦屋根 */
export function roofMaterial(D) {
  return patched({ vertexColors: true, roughness: 0.5, metalness: 0.3 }, { tT: D.u.tile, tM: D.u.macro }, {
    head: 'uniform sampler2D tT, tM; vec4 pD; vec3 pU, pV; vec2 rfT; float rfW;\n',
    color: TRI + ' pU = tu; pV = tv; { vec2 c_ = wuv / 0.275; rfW = smoothstep(0.7, 0.25, max(fwidth(c_.x), fwidth(c_.y))) * step(0.08, abs(wn.y)); vec2 i_ = floor(c_); rfT = vec2(h21(i_ + 2.0), h21(i_ + 9.0)) - 0.5; diffuseColor.rgb *= 1.0 + rfT.x * 0.30 * rfW; } // 瓦 1 枚ごとの焼き色と傾き\n pD = mix(vec4(0.5, 0.5, 0.5, 0.9), texture2D(tT, wuv / 1.1), step(0.08, abs(wn.y))); vec3 pm = texture2D(tM, wuv / 9.0).rgb; diffuseColor.rgb *= pD.b * 2.0 * (0.72 + 0.5 * pm.r); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.12, 0.06), smoothstep(0.6, 0.75, pm.g) * 0.25);',
    rough: 'roughnessFactor = mix(clamp(pD.a * 0.85 + rfT.y * 0.22 * rfW, 0.22, 1.0), 0.2, uWet * 0.7);',
    normal: 'normal = normalize(normal + mat3(viewMatrix) * ((pU * rfT.x + pV * rfT.y) * 0.10 * rfW) + mat3(viewMatrix) * (pU * (pD.r * 2.0 - 1.0) + pV * (pD.g * 2.0 - 1.0)) * 1.0);',
  }, 'roof');
}

const WALLTEX = `
/** 外壁の仕上げ。k: 0=吹きつけ 1=タイル 2=打ち放し 3=板 */
#define WALLTEX(k, uv_) ((k) < 0.5 ? texture2D(tL, (uv_) / 0.85) : (k) < 1.5 ? texture2D(tT, (uv_) / 1.6) : (k) < 2.5 ? texture2D(tC, (uv_) / 2.6) : (k) < 3.5 ? texture2D(tW, (uv_) / 1.15) : (k) > 9.5 && (k) < 10.5 ? texture2D(tC, (uv_) / 2.6) : (k) > 8.5 && (k) < 9.5 ? texture2D(tL, (uv_) / 0.85) : vec4(0.5, 0.5, 0.5, 0.75))
/** 目地のある仕上げ。k: 7=花崗岩の板 8=金属パネル 9=外壁パネル(ALC) 10=型枠の跡のあるコンクリート 11=小さなタイル 12=波板 13=手すりのガラス。p=壁の上の位置(m)。kC=色の倍率 kN=傾き */
// 近くでは、面の高さをたどって本当に奥行きのある見えかたにする（視差）。d=目から見た向き sl=太陽の向き（どちらも壁の面から見た座標）
vec3 kC, kB; vec2 kN; float kR, kM, kJ, kO, kA;
float bhs(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + 1.0), f.x), f.y); }
/** 面の高さ 0..1 と、1 個ごとの番号 */
float SKH(float k, vec2 p, out vec2 id) {
  if (k > 13.5) { vec2 B = vec2(0.225, 0.075); float r = floor(p.y / B.y), hd = step(5.5, mod(r, 6.0)); B.x = mix(B.x, 0.1125, hd); float x = p.x / B.x + 0.5 * mod(r, 2.0) + 0.02 * h21(vec2(r, 5.0)); id = vec2(floor(x), r + hd * 0.5); vec2 f = vec2(fract(x), fract(p.y / B.y)) * B, d = min(f, B - f); float n = bhs(p * 95.0), a = h21(id + 3.1), c = bhs(p * 28.0 + a * 40.0);
    float e = min(d.x, d.y) - 0.0048 - 0.0030 * n - 0.006 * smoothstep(0.80, 0.95, c) * step(0.55, a); float t = (f.x / B.x - 0.5) * (h21(id + 7.7) - 0.5) + (f.y / B.y - 0.5) * (h21(id + 9.3) - 0.5); return smoothstep(0.0, 0.0045, e) * (0.66 + 0.26 * a + 0.22 * t - 0.10 * n - 0.20 * smoothstep(0.72, 0.9, bhs(p * 60.0))) + 0.10 * n * step(e, 0.0); }
  vec2 J = k < 7.5 ? vec2(0.9, 0.6) : k < 8.5 ? vec2(1.6, 0.8) : k < 9.5 ? vec2(0.6, 3.2) : k < 10.5 ? vec2(1.8, 0.9) : vec2(0.1, 0.05); float jw = k < 7.5 ? 0.004 : k < 8.5 ? 0.007 : k < 9.5 ? 0.005 : k < 10.5 ? 0.0035 : 0.0028; vec2 g = p / J, f = fract(g); id = floor(g); vec2 d = min(f, 1.0 - f) * J; float h = smoothstep(jw * 0.5, jw * 1.6, min(d.x, d.y)) * (k > 10.5 ? 0.8 + 0.2 * h21(id) : 1.0);
  if (k > 9.5 && k < 10.5) { vec2 c = (abs(fract(p / vec2(0.9, 0.45)) - 0.5)) * vec2(0.9, 0.45); h *= smoothstep(0.010, 0.014, length(c)); } return h;
}
void SKINX(float k, vec2 p, vec3 d, vec3 sl) {
  kC = vec3(1.0); kB = vec3(0.0); kO = 0.0; kA = 1.0; kN = vec2(0.0); kR = -1.0; kM = 0.0; kJ = 0.0; if (k < 6.5) return; vec2 fw = fwidth(p); float px = max(fw.x, fw.y), nr = smoothstep(0.012, 0.005, px); vec2 id;
  if ((k < 11.5 || k > 13.5) && nr > 0.0 && d.z > 0.04) { float D = (k > 13.5 ? 0.017 : k > 10.5 ? 0.004 : k > 9.5 ? 0.022 : 0.012) * nr, st = 1.0 / 12.0, z = 0.0, h = 1.0, hp = 1.0; vec2 v = clamp(d.xy / d.z, -3.5, 3.5) * D, p0 = p;
    for (int i = 0; i < 12; i++) { h = SKH(k, p0 + v * z, id); if (1.0 - h <= z) break; hp = h; z += st; } float a0 = z - (1.0 - h), b0 = (1.0 - hp) - (z - st); z -= st * a0 / max(a0 + b0, 1e-4); z = max(z, 0.0); p = p0 + v * z;
    if (sl.z > 0.03) { vec2 s_ = clamp(sl.xy / sl.z, -4.0, 4.0) * D; float sh = 0.0; for (int i = 1; i <= 5; i++) { float t = z * float(i) / 5.5; sh = max(sh, (z - t) * -1.0 + SKH(k, p + s_ * t, id) - (1.0 - z) - t + (z - t)); } kA = 1.0 - 0.55 * smoothstep(0.02, 0.22, sh) * nr * uDay; } }
  if (k > 13.5) { // れんが: 焼き色のむら、黒く焼けた小口、欠け、白っぽい目地
    float far = smoothstep(0.032, 0.10, px); vec3 fc = vec3(0.262, 0.118, 0.080) * (0.82 + 0.36 * bhs(p * vec2(1.7, 6.0))); if (far > 0.99) { kB = fc; kO = 1.0; kR = 0.86; return; }
    float h = SKH(k, p, id); vec2 i2; float e = max(0.0016, px * 0.7), hx = SKH(k, p + vec2(e, 0.0), i2), hy = SKH(k, p + vec2(0.0, e), i2); kN = clamp(vec2(h - hx, h - hy) * 0.011 / e, -1.3, 1.3) * mix(1.0, 0.25, smoothstep(0.004, 0.02, px));
    float a = h21(id + 1.9), b = h21(id + 4.3), m = smoothstep(0.30, 0.46, h), g = bhs(p * 240.0), g2 = bhs(p * 21.0 + a * 30.0); vec3 c = mix(vec3(0.265, 0.100, 0.064), vec3(0.345, 0.150, 0.092), a); c = b > 0.93 ? vec3(0.140, 0.078, 0.066) : b > 0.86 ? vec3(0.385, 0.205, 0.128) : b < 0.10 ? vec3(0.21, 0.075, 0.052) : c; c *= (0.80 + 0.40 * g2) * (0.86 + 0.28 * g); c = mix(c, c * 0.45, smoothstep(0.70, 0.92, bhs(p * 60.0)) * 0.7);
    vec3 mo = vec3(0.40, 0.375, 0.335) * (0.62 + 0.36 * g + 0.2 * g2); kB = mix(mo * (0.62 + 0.38 * smoothstep(0.0, 0.10, h)), c, m); kB = mix(kB, fc, far); kO = 1.0; kR = mix(0.95, 0.74 + 0.16 * g, m); kJ = 1.0 - m; return; }
  if (k > 12.5 && k < 13.5) { kR = 0.08; kM = 0.1; return; }
  if (k > 11.5) { float w = smoothstep(0.045, 0.012, fw.x), a = p.x / 0.076 * 6.2832; kN.x = cos(a) * 0.75 * w; kC *= 1.0 - 0.22 * w * (0.5 - 0.5 * sin(a)); float s = abs(fract(p.y / 1.82) - 0.5) * 1.82; kC *= 1.0 - 0.3 * smoothstep(0.012 + fw.y, 0.004, s) * smoothstep(0.2, 0.05, fw.y); kR = 0.42; kM = 0.35; return; }
  vec2 J = k < 7.5 ? vec2(0.9, 0.6) : k < 8.5 ? vec2(1.6, 0.8) : k < 9.5 ? vec2(0.6, 3.2) : k < 10.5 ? vec2(1.8, 0.9) : vec2(0.1, 0.05); float jw = k < 7.5 ? 0.004 : k < 8.5 ? 0.007 : k < 9.5 ? 0.005 : k < 10.5 ? 0.0035 : 0.0028;
  vec2 g = p / J, i = floor(g), f = fract(g), jd = min(f, 1.0 - f) * J, ln = (1.0 - smoothstep(vec2(jw), vec2(jw) + fw, jd)) * (jw / (jw + fw * 0.5)); float vis = smoothstep(0.5, 0.15, max(fw.x / J.x, fw.y / J.y)), h = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453); kJ = max(ln.x, ln.y) * vis;
  kN = vec2(sign(f.x - 0.5) * smoothstep(jw * 3.0, jw * 0.5, jd.x), sign(f.y - 0.5) * smoothstep(jw * 3.0, jw * 0.5, jd.y)) * vis * 0.6; kN *= vec2(jw * 3.0) / (vec2(jw * 3.0) + max(fw.xy - jw, 0.0) * 3.0);
  if (k < 7.5) { vec2 q = p / 0.007; float w = smoothstep(1.5, 0.4, max(fwidth(q.x), fwidth(q.y))), n = fract(sin(dot(floor(q), vec2(12.99, 78.23))) * 43758.5453); kC *= (1.0 + (h - 0.5) * 0.14 * vis) * mix(1.0, n > 0.85 ? 0.62 : n < 0.2 ? 1.22 : 1.0, w); kR = 0.30; }
  else if (k < 8.5) { kN += (vec2(h, fract(h * 17.3)) - 0.5) * 0.035 * vis; kC *= 1.0 + (h - 0.5) * 0.05 * vis; kR = 0.34; kM = 0.45; }
  else if (k < 9.5) { kC *= 1.0 + (h - 0.5) * 0.05 * vis; }
  else if (k < 10.5) { vec2 c = (abs(fract(p / vec2(0.9, 0.45)) - 0.5)) * vec2(0.9, 0.45); float r = length(c), w = smoothstep(0.03, 0.008, max(fw.x, fw.y)); kC *= (1.0 + (h - 0.5) * 0.12 * vis) * (1.0 - 0.45 * smoothstep(0.017, 0.012, r) * w); }
  else { float h2 = fract(h * 91.7); vec2 S = abs(fract(p / 0.3) - 0.5) * 0.3; kC *= 1.0 + ((h - 0.5) * 0.20 + step(0.93, h2) * 0.14) * vis; kN += (vec2(h, h2) - 0.5) * 0.06 * vis; kC *= 1.0 - 0.05 * smoothstep(0.146, 0.149, max(S.x, S.y)) * vis; kR = 0.26 + 0.2 * h; }
  kC *= 1.0 - (k > 9.5 && k < 10.5 ? 0.28 : 0.42) * kJ; if (kR > 0.0) kR = mix(kR, 0.85, kJ); kM *= 1.0 - kJ;
}
`;
/** ビルの外壁: 凹凸つきの壁と、奥行きのある窓 */
export function facadeMaterial(D, map, nmap, rows) {
  return patched({ map, vertexColors: true, roughness: 0.85, metalness: 0 }, { tN: { value: nmap }, tC: D.u.concrete, tL: D.u.plaster, tT: D.u.tiles, tW: D.u.wood, tM: D.u.macro }, {
    head: 'uniform sampler2D tN, tC, tL, tT, tW, tM; vec2 mic_; float fKd; float fSky; vec3 fCity; vec4 fD, cD; vec3 pU, pV, fRoom; float fGlass, fSign, fTint, fLit;\n' + WALLTEX + ROOM(1, 0, 0),
    color: TRI + `
      pU = tu; pV = tv; fD = texture2D(tN, vMapUv); fKd = floor(vMapUv.x / 100.0 + 0.001); vec2 mu_ = vec2(vMapUv.x - fKd * 100.0, vMapUv.y); cD = WALLTEX(fKd, wuv); vec3 pm = texture2D(tM, vec2(wuv.x / 17.0, wuv.y / 29.0)).rgb, st = texture2D(tM, vec2(wuv.x / 5.0, wuv.y / 60.0)).rgb;
      fGlass = smoothstep(0.7, 0.9, fD.a); fSign = smoothstep(0.35, 0.45, fD.a) * (1.0 - smoothstep(0.55, 0.65, fD.a)); float row_ = floor((1.0 - vMapUv.y) * ${rows}.0); fTint = step(row_, 0.5);
      vec2 cell = vec2(mu_.x * 8.0, mu_.y * ${rows * 4}.0); vec2 id = floor(cell) + floor(vec2(vWP.x + vWP.z, vWP.y) / vec2(47.0, 12.8)) * 13.0 + floor(wn.xz * 3.0) * 5.0; vec2 in_ = fract(cell);
      vec3 V = normalize(vWP - cameraPosition), d = vec3(dot(V, tu), dot(V, tv), -dot(V, wn));
      fLit = step(h21(id + 1.3), 0.46 * uLate); fRoom = vec3(0.0);
      // 窓の彫りの深さ: ガラスを壁の面より奥に置いて、枠の内側の面と、枠が落とす日かげを出す
      float dp_ = mix(0.17, 0.05, fTint), rev_ = 0.0, shw_ = 0.0; vec2 pm_ = vec2(1.0 / 25.6, 1.0 / (12.8 * ${rows}.0));
      if (fGlass > 0.5 && d.z > 0.02) { vec2 o_ = clamp(d.xy / d.z, -4.0, 4.0) * dp_ * pm_, dx_ = dFdx(vMapUv), dy_ = dFdy(vMapUv); rev_ = 1.0 - smoothstep(0.35, 0.75, textureGrad(tN, vMapUv + o_, dx_, dy_).a);
        vec3 sl_ = vec3(dot(uSun, tu), dot(uSun, tv), dot(uSun, wn)); if (sl_.z > 0.03) shw_ = 1.0 - smoothstep(0.35, 0.75, textureGrad(tN, vMapUv + o_ + clamp(sl_.xy / sl_.z, -5.0, 5.0) * dp_ * pm_, dx_, dy_).a); }
      fGlass *= 1.0 - rev_;
      rS = vec3(dot(uSun, tu), dot(uSun, tv), -dot(uSun, wn)); if (fGlass > 0.01) fRoom = (1.0 - 0.6 * shw_ * uDay) * room(in_ * vec2(3.2, 3.2), d, vec3(3.2, 3.2, 4.2), id, fLit * uNight);
      float drip = texture2D(tM, vec2(wuv.x / 1.7, wuv.y / 26.0)).r * smoothstep(0.75, 0.0, abs(in_.x - 0.5)) * smoothstep(0.30, 0.0, in_.y);
      float grime = (0.74 + 0.42 * pm.r) * (1.0 - 0.3 * smoothstep(0.5, 0.75, st.g)) * (1.0 - 0.55 * drip);
      fSky = 0.0; fCity = vec3(0.0);
      if (fGlass > 0.01) { vec3 wob_ = texture2D(tM, id / 32.0 + wuv * 0.012).rgb - 0.5; vec3 R_ = reflect(V, normalize(wn + (tu * wob_.r + tv * wob_.g) * 0.05)); // ガラスに映る向かいのビル
        vec3 hp = vWP + R_ * (26.0 / max(length(R_.xz), 0.05)); float ax = abs(wn.x) > abs(wn.z) ? hp.z : hp.x, bl_ = floor(ax / 15.0), top_ = 9.0 + 44.0 * h21(vec2(bl_, floor(vWP.x / 60.0) + floor(vWP.z / 60.0))); float bx = fract(ax / 15.0);
        fSky = smoothstep(top_ + 0.6, top_ - 0.6, hp.y) * smoothstep(0.02, 0.05, bx); float wn_ = step(0.35, fract(ax / 1.9)) * step(0.45, fract(hp.y / 2.4)); float tone = 0.16 + 0.34 * h21(vec2(bl_, 4.0));
        fCity = mix(vec3(tone, tone * 0.98, tone * 0.93), vec3(0.05, 0.065, 0.08), wn_ * 0.45) * (0.35 + 0.65 * uDay * (0.6 + 0.4 * clamp(hp.y / 30.0, 0.0, 1.0))) * uDay + wn_ * uNight * uLate * vec3(0.5, 0.36, 0.2) * step(0.55, h21(floor(vec2(ax / 1.9, hp.y / 2.4)))); }
      vec3 wallc = diffuseColor.rgb * mix(1.0, cD.b * 2.0, fKd > 0.5 && fKd < 1.5 ? 1.0 : 0.7) * grime; { vec3 s3_ = vec3(dot(uSun, tu), dot(uSun, tv), dot(uSun, wn)); SKINX(fKd, wuv, d, s3_); } wallc = mix(wallc, kB * grime * 1.25, kO); wallc *= kC * kA * (fKd > 6.5 && fKd < 8.5 || fKd > 10.5 ? 0.5 + 0.5 / max(grime, 0.4) : 1.0); { float fr_ = (1.0 - fTint) * (1.0 - fGlass) * (1.0 - rev_) * smoothstep(0.07, 0.035, abs(fD.b - 0.38)) * step(fD.a, 0.35) * smoothstep(1.4, 0.5, max(fwidth(vMapUv.x) * 2048.0, fwidth(vMapUv.y) * 4096.0) * 0.5); vec2 ex_ = dFdx(vMapUv), ey_ = dFdy(vMapUv), ew_ = abs(ex_) + abs(ey_); if (fD.a > 0.04 && fD.a < 0.92 && fTint < 0.5) { vec2 e_ = vec2(1.6 / 2048.0, 1.6 / 4096.0) + ew_ * 0.5; float g_ = max(max(textureGrad(tN, vMapUv + vec2(e_.x, 0.0), ex_, ey_).a, textureGrad(tN, vMapUv - vec2(e_.x, 0.0), ex_, ey_).a), max(textureGrad(tN, vMapUv + vec2(0.0, e_.y), ex_, ey_).a, textureGrad(tN, vMapUv - vec2(0.0, e_.y), ex_, ey_).a)); float b_ = smoothstep(0.70, 0.85, g_); fr_ = max(fr_, b_); fSign *= 1.0 - b_; } wallc = mix(wallc, texture2D(map, vMapUv).rgb * (0.80 + 0.25 * pm.r), fr_); kN *= 1.0 - fr_; cD = mix(cD, vec4(0.5), fr_); kO *= 1.0 - fr_; } // 窓の枠には、壁の仕上げを張らない
      wallc = mix(wallc, vec3(0.30, 0.31, 0.31) * (0.45 + 0.35 * uDay), rev_); if (rev_ > 0.01) { kN *= 1.0 - rev_; kO *= 1.0 - rev_; kM *= 1.0 - rev_; kR = mix(kR > 0.0 ? kR : 0.75, 0.75, rev_); fD.rg = mix(fD.rg, vec2(0.5), rev_); cD = mix(cD, vec4(0.5), rev_); }  { vec3 keep_ = diffuseColor.rgb; diffuseColor.rgb = wallc; ${MIC('(1.0 - fGlass) * (1.0 - 0.6 * kO)')} wallc = diffuseColor.rgb; diffuseColor.rgb = keep_; }
      diffuseColor.rgb = mix(wallc, mix(vec3(0.015), vec3(0.15, 0.19, 0.21) * mix(vec3(1.0), diffuseColor.rgb / max(dot(diffuseColor.rgb, vec3(0.333)), 0.02), 0.45) * mix(0.75, 1.9, clamp(dot(vColor.rgb, vec3(0.333)) * 1.5 - 0.45, 0.0, 1.0)), fTint) * (1.0 - 0.8 * fSky), fGlass);`,
    rough: 'roughnessFactor = mix(clamp(fD.b * (0.8 + cD.b * 0.4) * (fKd > 0.5 && fKd < 1.5 ? 0.35 + cD.a * 0.75 : 1.0), 0.1, 1.0), mix(0.06, 0.03, fTint), fGlass); if (kR > 0.0) roughnessFactor = mix(kR, roughnessFactor, fGlass);',
    metal: 'metalnessFactor = mix(kM, mix(0.12, 0.72, fTint), fGlass);',
    normal: `{ vec2 n2 = (fD.rg * 2.0 - 1.0) * 1.15 + (cD.rg * 2.0 - 1.0) * (fKd > 0.5 && fKd < 1.5 ? 0.8 : 0.5) * (1.0 - fGlass) + (kN + mic_ * 0.7) * (1.0 - fGlass); if (fGlass > 0.5) { vec3 wob = texture2D(tM, floor(vMapUv * vec2(8.0, 32.0)) / 32.0 + wuv_() * 0.004).rgb; n2 += (wob.rg - 0.5) * 0.045; }
      normal = normalize(normal + mat3(viewMatrix) * (pU * n2.x + pV * n2.y)); }`.replace('wuv_()', 'vWP.xy'),
    emissive: `{ float dayA = 0.16 * uDay; vec3 warm = mix(vec3(1.0, 0.74, 0.42), vec3(0.86, 0.94, 1.0), step(0.55, fract(fRoom.r * 91.0 + fLit * 0.0 + floor(vMapUv.x * 8.0) * 0.37)));
      totalEmissiveRadiance += fGlass * fRoom * (dayA * (1.0 - fTint * 0.6) + uNight * (fLit * warm * 1.35 + 0.012)); { float fr_ = 0.05 + 0.95 * pow(1.0 - abs(dot(normalize(vWP - cameraPosition), normalize(vWN))), 5.0); totalEmissiveRadiance += fGlass * fSky * fCity * mix(max(fr_, 0.12), 0.42, fTint) * (1.0 - 0.6 * uProbe); } totalEmissiveRadiance += fSign * diffuseColor.rgb * uNight * 1.6 * uLate; }`,
    mirror: 'fGlass * mix(0.10, 0.34, fTint) + fGlass * 0.55 * pow(1.0 - abs(dot(normalize(vWP - cameraPosition), normalize(vWN))), 4.0)',
  }, 'facade');
}
/** 柱型・帯・手すり壁・パラペットなど、外壁と同じ仕上げの立体。uv.x = 仕上げ */
export function wallMaterial(D) {
  return patched({ vertexColors: true, roughness: 0.85 }, { tC: D.u.concrete, tL: D.u.plaster, tT: D.u.tiles, tW: D.u.wood, tM: D.u.macro }, {
    vhead: 'varying float vK;\n', vertex: 'vK = uv.x;', head: 'uniform sampler2D tC, tL, tT, tW, tM; varying float vK; vec2 mic_; vec4 cD; vec3 pU, pV; float isT, isG, isS;\n' + WALLTEX,
    color: TRI + ` pU = tu; pV = tv; float k_ = floor(vK + 0.5); if (abs(wn.y) > 0.7 && (k_ > 0.5 && k_ < 1.5 || k_ > 6.5 && k_ < 12.5 || k_ > 13.5)) k_ = 2.0; isT = step(0.5, k_) * step(k_, 1.5); cD = WALLTEX(k_, wuv); vec3 pm = texture2D(tM, vec2(wuv.x / 17.0, wuv.y / 29.0)).rgb, st = texture2D(tM, vec2(wuv.x / 1.9, wuv.y / 31.0)).rgb;
      isG = step(4.5, k_) * step(k_, 5.5); isS = step(5.5, k_) * step(k_, 6.5); { vec3 v_ = normalize(vWP - cameraPosition); SKINX(k_, wuv, vec3(dot(v_, tu), dot(v_, tv), -dot(v_, wn)), vec3(dot(uSun, tu), dot(uSun, tv), dot(uSun, wn))); } diffuseColor.rgb = mix(diffuseColor.rgb, kB, kO) * kC * kA; // 5 = みがいた御影石 6 = ステンレス
      if (isG > 0.5) { vec2 q_ = wuv / 0.007; float w_ = smoothstep(2.0, 0.5, max(fwidth(q_.x), fwidth(q_.y))), a_ = h21(floor(q_)), b_ = h21(floor(q_ * 0.41 + 7.0)), j_ = smoothstep(0.002, 0.005, abs(fract(wuv.x / 0.9) - 0.5)); diffuseColor.rgb *= mix(1.0, (0.62 + 0.7 * a_ * a_) * (b_ > 0.8 ? 1.7 : b_ < 0.16 ? 0.35 : 1.0), w_) * mix(0.4, 1.0, j_); cD = vec4(0.5, 0.5, 0.5, 0.5); }
      if (isS > 0.5) { float h_ = texture2D(tM, vec2(wuv.x / 3.0, wuv.y * 7.0)).r; diffuseColor.rgb *= 0.86 + 0.26 * h_; cD = vec4(0.5, 0.5, 0.5, h_); }
      diffuseColor.rgb *= mix(1.0, cD.b * 2.0, isT > 0.5 ? 1.0 : 0.75) * (0.74 + 0.42 * pm.r) * (1.0 - (k_ > 7.5 && k_ < 8.5 ? 0.10 : 0.30) * smoothstep(0.5, 0.74, st.g) * step(abs(wn.y), 0.5)); if (wn.y > 0.7) diffuseColor.rgb *= 0.72; diffuseColor.rgb *= 1.0 - uWet * 0.25;${MIC('(1.0 - isG) * (1.0 - isS) * (1.0 - 0.6 * kO)')}`,
    rough: 'roughnessFactor = mix(clamp(0.7 + cD.b * 0.4, 0.3, 1.0), clamp(cD.a * 0.9, 0.2, 1.0), isT); roughnessFactor = mix(roughnessFactor, 0.14, isG); roughnessFactor = mix(roughnessFactor, 0.24 + cD.a * 0.14, isS); if (kR > 0.0) roughnessFactor = kR; roughnessFactor = mix(roughnessFactor, 0.12, uWet * 0.5 * step(0.5, vWN.y));',
    metal: 'metalnessFactor = max(0.92 * isS, kM);',
    normal: 'normal = normalize(normal + mat3(viewMatrix) * ((pU * (cD.r * 2.0 - 1.0) + pV * (cD.g * 2.0 - 1.0)) * 0.7 + pU * (kN.x + mic_.x * 0.7) + pV * (kN.y + mic_.y * 0.7)));',
    mirror: 'step(12.5, vK) * step(vK, 13.5) * 0.4 + isG * (0.07 + 0.6 * pow(1.0 - abs(dot(normalize(vWP - cameraPosition), normalize(vWN))), 4.0)) + isS * (0.34 + 0.3 * pow(1.0 - abs(dot(normalize(vWP - cameraPosition), normalize(vWN))), 4.0))',
  }, 'wall');
}
/** 高層ビル: 空から撮った写真の色を下地に、窓・方立・部屋・映りこみを細かく描く */
export function towerMaterial(D, map) {
  return patched({ map, roughness: 0.8, metalness: 0, side: THREE.DoubleSide }, { tC: D.u.concrete, tM: D.u.macro }, {
    vhead: 'attribute float aH, aB; varying float vH; flat varying float vB;\n', vertex: 'vH = aH; vB = aB;',
    head: 'uniform sampler2D tC, tM; varying float vH; flat varying float vB; float fKind, fGrv, fRev; vec2 fN; vec3 pU, pV, fRoom, fCity; float fGlass, fLit, fSky, fCur, fMul;\n' + ROOM(1, 0, 1),
    color: TRI + `
      pU = tu; pV = tv; float dist_ = length(vWP - cameraPosition); vec3 raw_ = diffuseColor.rgb; float l_ = dot(raw_, vec3(0.3, 0.55, 0.15));
      float blue_ = clamp((raw_.b - raw_.r) / max(l_, 0.02), -0.5, 1.6); vec3 base_ = mix(vec3(l_), raw_, 0.62) * vec3(1.06, 1.0, 0.93);
      fGlass = 0.0; fLit = 0.0; fSky = 0.0; fCity = vec3(0.0); fRoom = vec3(0.0); fMul = 0.0; fKind = -1.0; fGrv = 0.0; fRev = 0.0; fN = vec2(0.0); vec3 pm = texture2D(tM, vec2(wuv.x / 23.0, wuv.y / 47.0)).rgb; vec4 cD = texture2D(tC, wuv / 2.4);
      if (abs(wn.y) < 0.35) {
        fCur = step(0.25, fract(vB * 0.5)); // ガラスの壁か、窓のならぶ壁か（棟ごと）
        if (fCur < 0.5) { float n_ = 0.19 + 0.62 * l_; base_ = mix(vec3(l_) * vec3(1.05, 1.0, 0.93), base_, 0.8) * n_ / max(l_, 0.02); l_ = n_; } // 空から撮った壁の色は日かげで暗いので、持ち上げる
        float sp_ = vB > 254.5 ? 1.0 : vB > 253.5 ? 2.0 : 0.0; if (sp_ > 0.5) { fCur = 0.0; base_ = sp_ > 1.5 ? vec3(0.78, 0.79, 0.80) : vec3(0.62, 0.57, 0.49); l_ = 0.6; } // 1=石の百貨店 2=白い格子
        float s1 = h21(vec2(vB, 1.0)), s2 = h21(vec2(vB, 2.0)), s3 = h21(vec2(vB, 3.0)), lob = 1.0 - step(4.3, vH), cw = step(0.5, fCur); fKind = sp_ > 1.5 ? 2.0 : sp_ > 0.5 || s1 < 0.30 ? 0.0 : s1 < 0.55 ? 1.0 : s1 < 0.78 ? 2.0 : 3.0; // 0=花崗岩の板 1=タイル 2=金属パネル 3=打放しに近い板
        float bay = mix(s2 < 0.35 ? 1.6 : s2 < 0.7 ? 3.2 : 4.8, s2 < 0.5 ? 1.2 : 1.6, cw), fh = 4.0; bay = mix(bay, 4.8, lob); vec2 c_ = vec2(wuv.x / bay, vH / fh), f_ = fract(c_), id = floor(c_) + floor(wn.xz * 5.0) * 17.0; vec2 px = fwidth(vec2(wuv.x, vH)) / vec2(bay, fh); float ap = max(px.x, px.y);
        vec2 lo = mix(vec2(0.13, 0.27), vec2(0.035, 0.20), fCur), hi = mix(vec2(0.87, 0.80), vec2(0.965, 0.97), fCur); { float w_ = s2 < 0.35 ? 0.20 : s2 < 0.7 ? 0.13 : 0.05, sill = s3 < 0.4 ? 0.30 : s3 < 0.75 ? 0.22 : 0.08; lo = mix(vec2(w_, sill), lo, cw); hi = mix(vec2(1.0 - w_, s3 < 0.4 ? 0.74 : 0.82), hi, cw); lo = mix(lo, vec2(0.05, 0.10), lob); hi = mix(hi, vec2(0.95, 0.90), lob); if (sp_ > 0.5 && sp_ < 1.5 && lob < 0.5) { float g_ = mod(id.x, 4.0), top_ = step(38.0, vH); lo = g_ < 0.5 ? vec2(0.98) : vec2(0.34, 0.06); hi = g_ < 0.5 ? vec2(0.99) : vec2(0.66, 0.97); if (top_ > 0.5) { lo = vec2(0.04, 0.12); hi = vec2(0.96, 0.9); } } } vec2 e_ = max(px, vec2(0.012));
        float win = smoothstep(lo.x - e_.x, lo.x + e_.x, f_.x) * smoothstep(hi.x + e_.x, hi.x - e_.x, f_.x) * smoothstep(lo.y - e_.y, lo.y + e_.y, f_.y) * smoothstep(hi.y + e_.y, hi.y - e_.y, f_.y); float avg_ = (hi.x - lo.x) * (hi.y - lo.y);
        fGlass = mix(win, avg_, smoothstep(0.3, 0.9, ap)) * mix(0.92, 1.0, fCur); fMul = (1.0 - win) * fCur;
        { float n_ = smoothstep(0.35, 0.08, ap), m_ = fract(f_.x * (bay > 4.0 ? 3.0 : bay > 2.0 ? 2.0 : 1.0)), mw_ = 0.03 * (bay > 4.0 ? 3.0 : bay > 2.0 ? 2.0 : 1.0) / bay * 1.6; float sash = (1.0 - cw) * step(2.0, bay) * (1.0 - smoothstep(mw_, mw_ + px.x * 2.0, min(m_, 1.0 - m_))) + (1.0 - smoothstep(0.012, 0.012 + px.y, abs(f_.y - mix(lo.y, hi.y, 0.74)))) * lob; fGlass *= 1.0 - clamp(sash, 0.0, 1.0) * n_ * win; // 窓の縦枠
          float up_ = (hi.y - f_.y) * fh, sd_ = min(f_.x - lo.x, hi.x - f_.x) * bay; fRev = win * n_ * (1.0 - cw) * max(smoothstep(0.42, 0.0, up_) * 0.6, smoothstep(0.12, 0.0, sd_) * 0.35); // 奥まった窓の、上と横の影
          vec2 J = fKind < 0.5 ? vec2(1.2, 0.8) : fKind < 1.5 ? vec2(0.227, 0.06) : fKind < 2.5 ? vec2(1.6, 1.333) : vec2(1.8, 0.9), g_ = vec2(wuv.x, vH) / J, gf = fract(g_), gw = fwidth(vec2(wuv.x, vH)) / J; if (fKind > 0.5 && fKind < 1.5) gf.x = fract(g_.x + 0.5 * mod(floor(g_.y), 2.0));
          vec2 jd = min(gf, 1.0 - gf) * J; float jw = fKind < 1.5 && fKind > 0.5 ? 0.004 : fKind > 1.5 && fKind < 2.5 ? 0.010 : 0.006, jv = smoothstep(0.45, 0.12, max(gw.x, gw.y)); { vec2 aw = gw * J, ln = (1.0 - smoothstep(vec2(jw), vec2(jw) + aw, jd)) * (jw / (jw + aw * 0.5)); fGrv = (1.0 - win) * jv * max(ln.x, ln.y); } // 1 画素より細い目地は、薄くして点線にしない
          fN = (1.0 - win) * jv * vec2(sign(gf.x - 0.5) * smoothstep(jw * 3.0, 0.0, jd.x), sign(gf.y - 0.5) * smoothstep(jw * 3.0, 0.0, jd.y)) * vec2(jw * 3.0) / (vec2(jw * 3.0) + max(gw * J - jw, 0.0) * 3.0); fN += (h21(floor(g_) + vB) - 0.5) * vec2(0.03, 0.02) * step(1.5, fKind) * jv; }
        if (sp_ > 1.5 && lob < 0.5) { float bd_ = step(abs(vH - 13.0), 1.9) + step(abs(vH - 29.0), 1.9); vec2 q_ = vec2(wuv.x, vH) / 1.7, r_ = vec2(q_.x + q_.y, q_.x - q_.y), i_ = floor(r_), c2_ = r_ - i_ - 0.5, a2_ = abs(c2_); float w_ = max(fwidth(r_.x), fwidth(r_.y)), far_ = smoothstep(0.35, 0.9, w_), sz_ = 0.20 + 0.17 * h21(i_ + 3.0) * smoothstep(0.0, 1.0, sin(q_.x * 0.35 + q_.y * 0.22) * 0.5 + 0.7), op_ = mix(1.0 - smoothstep(sz_ - w_, sz_ + w_, max(a2_.x, a2_.y)), 0.30, far_); // 白い板を編んだような格子
          if (bd_ > 0.5) { vec2 m_ = abs(fract(vec2(wuv.x / 1.7, 0.0)) - 0.5); op_ = 1.0 - smoothstep(0.47, 0.485, m_.x); } fGlass = op_ * 0.94; win = op_; fRev = 0.0; fMul = 0.0; fGrv = (1.0 - op_) * (1.0 - far_) * (1.0 - bd_) * smoothstep(0.035, 0.0, min(0.5 - a2_.x, 0.5 - a2_.y)); fN = (1.0 - op_) * (1.0 - far_) * (1.0 - bd_) * vec2(c2_.x + c2_.y, c2_.x - c2_.y) * 0.9; }
        vec3 V = normalize(vWP - cameraPosition), d = vec3(dot(V, tu), V.y, -dot(V, wn)); fLit = mix(step(h21(id + 1.3), 0.5 * uLate), 0.42 * uLate, smoothstep(0.4, 1.0, ap)); if (d.z < 0.0) d.z = -d.z;
        rmT = 4.0; rS = vec3(dot(uSun, tu), dot(uSun, tv), -dot(uSun, wn)); if (ap < 0.5) fRoom = room(f_ * vec2(bay, 3.2), d, vec3(bay * 2.0, 3.2, mix(4.9, 5.5, lob)), id, fLit * uNight) * smoothstep(0.5, 0.2, ap); else fRoom = vec3(0.2);
        vec3 nF = dot(V, wn) > 0.0 ? -wn : wn; vec3 wob_ = texture2D(tM, id / 32.0 + wuv * 0.01).rgb - 0.5; vec3 R_ = reflect(V, normalize(nF + (tu * wob_.r + tv * wob_.g) * 0.035)); vec3 hp = vWP + R_ * (45.0 / max(length(R_.xz), 0.05)); float ax = abs(wn.x) > abs(wn.z) ? hp.z : hp.x, b_ = floor(ax / 27.0), top_ = 14.0 + 85.0 * pow(h21(vec2(b_, floor(vWP.x / 90.0) + floor(vWP.z / 90.0))), 1.6);
        fSky = smoothstep(top_ + 1.0, top_ - 1.0, hp.y) * smoothstep(0.0, 0.03, fract(ax / 27.0)); float tone = 0.14 + 0.3 * h21(vec2(b_, 4.0)), w2 = step(0.35, fract(ax / 2.6)) * step(0.45, fract(hp.y / 3.6)); fCity = (vec3(tone) * vec3(1.0, 0.98, 0.94) * (1.0 - 0.4 * w2)) * uDay * 0.9 + w2 * uNight * uLate * vec3(0.4, 0.3, 0.18) * step(0.6, h21(floor(vec2(ax / 2.6, hp.y / 3.6))));
        vec3 wall_ = mix(base_ * mix(1.55, 1.15, smoothstep(0.1, 0.5, l_)), vec3(0.32, 0.34, 0.35) * (0.6 + l_), fCur) * mix(1.0, cD.b * 2.0, 0.5) * (0.84 + 0.3 * pm.r) * (1.0 - 0.12 * smoothstep(0.06, 0.0, f_.y));
        { vec2 gi = floor(vec2(wuv.x, vH) / (fKind < 0.5 ? vec2(1.2, 0.8) : fKind < 1.5 ? vec2(0.227, 0.06) : fKind < 2.5 ? vec2(1.6, 1.333) : vec2(1.8, 0.9))); float pv = h21(gi + vB * 3.0), fw = smoothstep(0.5, 0.1, ap); vec3 k_ = fKind < 0.5 ? vec3(0.86, 0.82, 0.77) : fKind < 1.5 ? mix(vec3(0.80, 0.66, 0.54), vec3(0.92, 0.88, 0.80), s3) : fKind < 2.5 ? vec3(0.88, 0.91, 0.94) : vec3(0.84, 0.84, 0.81);
          vec3 w2_ = wall_ * k_ * (1.0 + (pv - 0.5) * fw * (fKind < 0.5 ? 0.16 : fKind < 1.5 ? 0.24 : 0.06)); if (fKind < 0.5) { vec2 g2 = wuv / 0.007; w2_ *= mix(1.0, 0.72 + 0.56 * h21(floor(g2)), smoothstep(1.5, 0.4, max(fwidth(g2.x), fwidth(g2.y)))); } if (fKind > 2.5) { vec2 h_ = abs(fract(vec2(wuv.x / 0.9 + 0.5, vH / 0.45 + 0.5)) - 0.5) * vec2(0.9, 0.45); w2_ *= 1.0 - 0.45 * smoothstep(0.018, 0.012, length(h_)) * fw; }
          w2_ *= 1.0 - 0.10 * smoothstep(0.55, 0.75, texture2D(tM, vec2(wuv.x / 1.7, vH / 38.0)).g) * step(0.3, 1.0 - fCur); wall_ = mix(w2_ * (1.0 - 0.5 * fGrv), wall_ * (1.0 - 0.3 * fGrv), cw); }
        vec3 gls = mix(vec3(0.022, 0.03, 0.034), base_ * vec3(0.34, 0.42, 0.46), 0.5 * fCur + 0.15); diffuseColor.rgb = mix(mix(wall_, vec3(0.16, 0.17, 0.18), win * (1.0 - cw)), gls, fGlass) * (1.0 - fRev);
      } else { diffuseColor.rgb = base_ * mix(1.0, cD.b * 2.0, 0.5) * 1.1; }`,
    rough: '{ float rk = fKind < 0.0 ? 0.55 + 0.35 * texture2D(tC, vWP.xz / 2.4).a : fKind < 0.5 ? 0.34 : fKind < 1.5 ? 0.28 : fKind < 2.5 ? 0.36 : 0.82; roughnessFactor = mix(max(rk, fGrv * 0.9), 0.05, fGlass); }',
    metal: 'metalnessFactor = max(max(fGlass * mix(0.14, 0.62, fCur), fMul * 0.5), (1.0 - fGlass) * (1.0 - fGrv) * (fKind > 1.5 && fKind < 2.5 ? 0.45 : 0.0));',
    normal: '{ vec3 wob = texture2D(tM, floor(vec2(dot(vWP, pU) / 1.6, vH / 4.0)) / 32.0 + vWP.xy * 0.004).rgb; normal = normalize(normal + mat3(viewMatrix) * (pU * (wob.r - 0.5) + pV * (wob.g - 0.5)) * 0.04 * fGlass + mat3(viewMatrix) * (pU * fN.x + pV * fN.y) * 0.5 * (1.0 - fGlass)); }',
    emissive: `{ vec3 warm = mix(vec3(1.0, 0.76, 0.46), vec3(0.86, 0.94, 1.0), step(0.4, h21(floor(vec2(vWP.x + vWP.z, vH) / vec2(23.0, 8.0))))); totalEmissiveRadiance += (1.0 - fRev) * fGlass * fRoom * (0.10 * uDay * (1.0 - 0.6 * fCur) + uNight * fLit * warm * 1.25); float fr_ = 0.05 + 0.95 * pow(1.0 - abs(dot(normalize(vWP - cameraPosition), normalize(vWN))), 5.0); totalEmissiveRadiance += fGlass * fSky * fCity * mix(max(fr_, 0.12), 0.4, fCur) * (1.0 - 0.6 * uProbe); }`,
    mirror: 'fGlass * (0.14 + 0.2 * fCur + 0.5 * pow(1.0 - abs(dot(normalize(vWP - cameraPosition), normalize(vWN))), 4.0))',
  }, 'tower', 0.42);
}
/** 遠くのビル: 窓の並びだけを計算で描く */
export function lodMaterial(D) {
  return patched({ vertexColors: true, roughness: 0.8 }, { tM: D.u.macro }, {
    head: 'uniform sampler2D tM; float lG, lL;\n',
    color: TRI + ` lG = 0.0; lL = 0.0; vec3 pm = texture2D(tM, wuv / 60.0).rgb; diffuseColor.rgb *= 0.78 + 0.44 * pm.r;
      if (abs(wn.y) < 0.4) { vec2 c_ = wuv / vec2(3.2, 3.2), f_ = fract(c_); float px = fwidth(c_.x) + fwidth(c_.y); float m_ = smoothstep(0.12, 0.18, f_.x) * smoothstep(0.9, 0.84, f_.x) * smoothstep(0.28, 0.34, f_.y) * smoothstep(0.86, 0.8, f_.y); lG = mix(m_, 0.36, smoothstep(0.25, 0.9, px)); lL = mix(step(h21(floor(c_) + floor(wn.xz * 3.0)), 0.42 * uLate), 0.3, smoothstep(0.4, 1.0, px)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.065, 0.08), lG); }`,
    rough: 'roughnessFactor = mix(roughnessFactor, 0.15, lG);', metal: 'metalnessFactor = lG * 0.35;',
    emissive: 'totalEmissiveRadiance += lG * lL * uNight * vec3(1.0, 0.78, 0.5) * 0.9;',
  }, 'lod');
}
/** 店先: ガラスの反射と、夜の明かり */
export function shopMaterial(D, map, lit, rows, kinds = []) {
  const NK = Math.max(1, kinds.length);
  return patched({ map, vertexColors: true, roughness: 0.7 }, { tL: { value: lit }, tC: D.u.plaster, tM: D.u.macro }, {
    head: 'uniform sampler2D tL, tC, tM; vec4 cD; vec3 pU, pV, sR; vec2 sB; float sG, sV;\nfloat glsG(vec3 c) { c = pow(max(c, 0.0), vec3(0.4545)); return smoothstep(0.03, 0.06, c.b - c.r) * (1.0 - smoothstep(0.36, 0.44, c.g)); }\n' + `const float KIND[${NK}] = float[${NK}](${(kinds.length ? kinds : [0]).map(k => k.toFixed(1)).join(', ')});\n` + ROOM(1, 1, 1),
    color: (TRI + ` pU = tu; pV = tv; cD = mix(texture2D(tC, wuv / 0.8), vec4(0.5, 0.5, 0.5, 0.75), 0.25); vec3 pm = texture2D(tM, wuv / 7.0).rgb; vec3 raw_ = texture2D(map, vMapUv).rgb; sG = glsG(raw_); sR = vec3(0.0); sV = 0.0; sB = vec2(0.0);
      { vec2 e_ = vec2(1.0 / 4096.0, 1.0 / 2816.0) * 1.5, dx_ = dFdx(vMapUv), dy_ = dFdy(vMapUv); float nr_ = smoothstep(26.0, 9.0, length(vWP - cameraPosition));
        if (nr_ > 0.0) { vec3 w_ = vec3(0.3, 0.55, 0.15); sB = vec2(dot(textureGrad(map, vMapUv - vec2(e_.x, 0.0), dx_, dy_).rgb - textureGrad(map, vMapUv + vec2(e_.x, 0.0), dx_, dy_).rgb, w_), dot(textureGrad(map, vMapUv - vec2(0.0, e_.y), dx_, dy_).rgb - textureGrad(map, vMapUv + vec2(0.0, e_.y), dx_, dy_).rgb, w_)); sB = sign(sB) * max(abs(sB) - 0.05, 0.0); sB = clamp(sB * 7.0, -0.8, 0.8) * nr_ * (1.0 - sG); }
        if (sG > 0.3) { vec3 V = normalize(vWP - cameraPosition), d = vec3(dot(V, tu), dot(V, tv), -dot(V, wn)); vec2 pm_ = vec2(1.0 / (5.2 * 8.0), 1.0 / (3.7 * ROWS)); if (d.z > 0.02) sV = 1.0 - smoothstep(0.2, 0.6, glsG(textureGrad(map, vMapUv + clamp(d.xy / d.z, -4.0, 4.0) * 0.13 * pm_, dx_, dy_).rgb)); sG *= 1.0 - sV;
          vec2 c_ = floor(vMapUv * vec2(8.0, ROWS)), q_ = (vMapUv * vec2(8.0, ROWS) - c_) * vec2(5.2, 3.7); rmT = KIND[int(clamp((ROWS - 1.0 - c_.y) * 8.0 + mod(c_.x, 8.0), 0.0, float(KIND.length() - 1)))]; rS = vec3(dot(uSun, tu), dot(uSun, tv), -dot(uSun, wn)); sR = room(q_, d, vec3(5.2, 3.2, rmT > 4.5 ? 3.8 : 6.0), c_ + floor(vWP.xz / 9.0) * 3.0, max(uNight, 0.55)); } } diffuseColor.rgb *= mix(mix(1.0, cD.b * 2.0, 0.55) * (0.78 + 0.4 * pm.r), 0.25, sG); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.16, 0.155), sV);`).replace(/ROWS/g, rows + '.0'),
    rough: 'roughnessFactor = mix(0.55 + cD.b * 0.4, 0.05, sG);', metal: 'metalnessFactor = sG * 0.3;',
    normal: 'normal = normalize(normal + mat3(viewMatrix) * (pU * (cD.r * 2.0 - 1.0) + pV * (cD.g * 2.0 - 1.0)) * 0.4 * (1.0 - sG) + mat3(viewMatrix) * (pU * sB.x + pV * sB.y));',
    emissive: '{ vec3 l_ = texture2D(tL, vMapUv).rgb; totalEmissiveRadiance += sG * sR * (vec3(0.30 * uDay + 0.10 * uNight) + mix(vec3(1.0, 0.86, 0.66), l_, 0.35) * 0.95 * uNight * uLate); totalEmissiveRadiance += l_ * (uNight * 0.6 * uLate + 0.04 * uDay) * (1.0 - 0.86 * sG); }',
    mirror: 'sG * (0.10 + 0.5 * pow(1.0 - abs(dot(normalize(vWP - cameraPosition), normalize(vWN))), 4.0))',
  }, 'shop'.concat(rows));
}
/** 店の看板: 板と、浮かせて重ねた文字。夜は、作りかたごとに板か文字が光る */
export function fasciaMaterial(D, map, rows, cols, glow) {
  const n = glow.length;
  return patched({ map, vertexColors: true, roughness: 0.5, alphaTest: 0.45 }, { tC: D.u.wood, tM: D.u.macro }, {
    head: `uniform sampler2D tC, tM; vec4 cD; vec3 pU, pV; vec2 gL; float ty_, wd_;\nconst vec4 GL[${n}] = vec4[${n}](${glow.map(g => `vec4(${g.map(v => v.toFixed(2)).join(', ')})`).join(', ')});\n`,
    color: TRI + ` pU = tu; pV = tv; { vec2 c_ = vec2(vMapUv.x * ${(4096 / 682).toFixed(5)}, (1.0 - vMapUv.y) * ${rows * 2}.0); ty_ = step(${rows}.0, c_.y); vec4 q_ = GL[int(clamp(mod(floor(c_.y), ${rows}.0) * ${cols}.0 + floor(c_.x), 0.0, ${n - 1}.0))]; gL = q_.xy; wd_ = q_.z; }
      cD = texture2D(tC, vec2(wuv.x, wuv.y * 0.8) / 1.3); if (wd_ < 0.5) cD = vec4(0.5, 0.5, 0.5, 0.5); vec3 pm = texture2D(tM, wuv / 5.0).rgb; diffuseColor.rgb *= mix(1.0, cD.b * 2.0, 0.5 * (1.0 - ty_)) * (0.88 + 0.22 * pm.r);`,
    rough: 'roughnessFactor = mix(wd_ > 0.5 ? 0.62 : gL.x > 0.6 ? 0.16 : 0.36, 0.3, ty_);', metal: 'metalnessFactor = 0.0;',
    normal: 'normal = normalize(normal + mat3(viewMatrix) * (pU * (cD.r * 2.0 - 1.0) + pV * (cD.g * 2.0 - 1.0)) * 0.7 * (1.0 - ty_));',
    emissive: 'totalEmissiveRadiance += texture2D(map, vMapUv).rgb * vColor.rgb * mix(gL.x, gL.y, ty_) * (uNight * 0.9 * uLate + 0.05 * uDay);',
    mirror: '(1.0 - ty_) * (wd_ > 0.5 ? 0.02 : 0.07 + 0.4 * pow(1.0 - abs(dot(normalize(vWP - cameraPosition), normalize(vWN))), 4.0))',
  }, 'fas');
}
/** 葉: 写真の葉でできた枝先の束。風でゆれ、日に透ける */
export function leafMaterial(map) {
  const m = patched({ map, vertexColors: true, roughness: 0.62, side: THREE.DoubleSide, alphaTest: 0.4 }, {}, {
    sss: ' sssC = mix(vec3(0.6), vec3(0.62, 0.72, 0.16), step(diffuseColor.r, diffuseColor.g)); sssT = 1.5; sssK = 0.9;',
    head: 'float lfN, lfL; vec2 lfG;\n',
    vhead: 'uniform float uT;\n', vertex: 'transformed += vec3(sin(uT * 1.7 + position.x * 0.9 + position.y * 1.3), 0.4 * sin(uT * 2.3 + position.z), cos(uT * 1.5 + position.z * 0.9 + position.y)) * 0.04 + vec3(sin(uT * 5.3 + uv.x * 40.0 + position.x * 5.0), 0.0, cos(uT * 4.7 + position.z * 5.0)) * 0.012;',
    color: `{ vec2 t_ = vMapUv * vec2(2048.0, 1024.0); vec2 a_ = dFdx(t_), b_ = dFdy(t_); float l_ = max(0.0, 0.5 * log2(max(dot(a_, a_), dot(b_, b_)))); diffuseColor.a = texture2D(map, vMapUv, -1.0).a * (1.0 + max(0.0, l_ - 1.0) * 0.10); { vec3 n_ = cross(dFdx(vWP), dFdy(vWP)); diffuseColor.a *= smoothstep(0.03, 0.26, abs(dot(n_, normalize(vWP - cameraPosition))) / max(length(n_), 1e-9)); } // 真横を向いた束は消す

      // 近くでは、葉の写真の明るさから葉脈と縁のおうとつを読む
      lfN = 1.0 - smoothstep(0.4, 2.2, l_); lfL = dot(texture2D(map, vMapUv).rgb, vec3(0.33)); lfG = vec2(0.0); if (lfN > 0.0) lfG = vec2(dot(texture2D(map, vMapUv + vec2(1.5 / 2048.0, 0.0)).rgb, vec3(0.33)) - lfL, dot(texture2D(map, vMapUv + vec2(0.0, 1.5 / 1024.0)).rgb, vec3(0.33)) - lfL) * lfN;
      // 葉のかたまりごとに、若い葉・古い葉・日焼けした葉の色をまぜる
      vec3 q_2 = vWP * 7.0; float v_ = sin(q_2.x + 1.7 * sin(q_2.y * 0.8)) * sin(q_2.y * 1.1 + q_2.z) * 0.5 + 0.5, w_2 = sin(vWP.x * 1.3 + vWP.z * 0.9) * sin(vWP.y * 1.1 - vWP.z * 0.7) * 0.5 + 0.5; float gr_ = step(diffuseColor.r, diffuseColor.g);
      diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.84, 0.90, 0.92), vec3(1.16, 1.10, 0.74), v_), gr_) * (0.88 + 0.24 * w_2); diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))), diffuseColor.rgb, 1.0 - 0.12 * gr_); }
      diffuseColor.rgb = min(diffuseColor.rgb, vec3(0.92));`,
    rough: 'roughnessFactor = mix(0.72, 0.46 + 0.3 * smoothstep(0.3, 0.8, lfL), lfN * step(diffuseColor.r, diffuseColor.g));',
    final: 'outgoingLight -= reflectedLight.indirectSpecular * 0.8; { float in_ = smoothstep(0.3, -0.6, normal.y); outgoingLight *= 1.0 - 0.18 * in_; }', // 葉の裏が、空の色で青く光らないように
    normal: 'normal = normalize(vNormal + mat3(viewMatrix) * vec3(0.0, 0.25, 0.0)); if (lfN > 0.0) { vec2 a_ = dFdx(vMapUv), b_ = dFdy(vMapUv); vec3 p_ = dFdx(vViewPosition), r_ = dFdy(vViewPosition); vec3 T_ = p_ * b_.y - r_ * a_.y, B_ = r_ * a_.x - p_ * b_.x; normal = normalize(normal + (normalize(T_ + 1e-9) * lfG.x + normalize(B_ + 1e-9) * lfG.y) * 1.6); }',
    emissive: '{ vec3 V_ = normalize(vWP - cameraPosition); float th_ = max(dot(-normalize(vWN), uSun), 0.0) * 0.30 + pow(max(dot(V_, uSun), 0.0), 4.0) * 0.55; vec3 c_ = diffuseColor.rgb; totalEmissiveRadiance += c_ * mix(vec3(1.0), vec3(1.15, 1.2, 0.35), step(c_.r, c_.g)) * uSunC * th_ * uDay * (1.0 - 0.8 * uWet) * (1.0 - 0.55 * uPost) + c_ * 0.05 * uDay; }',
  }, 'leaf');
  m.shadowSide = THREE.DoubleSide; return m;
}
/** 樹皮: ケヤキ・桜・松の写真から。uv = (まわり m, 長さ m + 種類×100) */
export function barkMaterial(D) {
  return patched({ vertexColors: true, roughness: 0.92 }, { tK: D.u.barkk, tS: D.u.barks, tP: D.u.barkp, tM: D.u.macro }, {
    vhead: 'varying vec2 vB; varying vec3 vBT;\n', vertex: 'vB = uv; vBT = normalize(cross(normal, vec3(0.0, 1.0, 0.001)));\n#ifdef USE_INSTANCING\n vBT = mat3(instanceMatrix) * vBT;\n#endif\n',
    head: 'uniform sampler2D tK, tS, tP, tM; varying vec2 vB; varying vec3 vBT; vec4 pD;\n',
    color: 'float k_ = floor(vB.y / 100.0); vec2 q_ = vec2(vB.x, fract(vB.y / 100.0) * 100.0); pD = k_ < 0.5 ? texture2D(tK, q_ / 1.1) : k_ < 1.5 ? texture2D(tS, q_ / 1.0) : texture2D(tP, q_ / 1.0); vec3 pm = texture2D(tM, q_ / vec2(5.0, 7.0) + vWP.xz * 0.03).rgb; diffuseColor.rgb *= pow(pD.b * 2.0, 1.7) * (0.7 + 0.6 * pm.r); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.16, 0.07) * (pD.b * 2.0), smoothstep(0.52, 0.72, pm.g) * 0.45 * (0.5 - 0.5 * vWN.z)); diffuseColor.rgb *= 1.0 - uWet * 0.35;',
    rough: 'roughnessFactor = mix(clamp(pD.a, 0.5, 1.0), 0.4, uWet * 0.6);',
    normal: 'normal = normalize(normal + mat3(viewMatrix) * (normalize(vBT + 1e-4) * (pD.r * 2.0 - 1.0) - cross(normalize(vBT + 1e-4), normalize(vWN)) * (pD.g * 2.0 - 1.0)) * 1.35);',
  }, 'bark');
}

/** 水面: 風のさざ波とうねり。空と岸がうつりこみ、のぞきこむと深い緑にみえる */
export function waterMaterial(D) {
  return patched({ color: 0xffffff, roughness: 0.08, metalness: 0 }, { tM: D.u.macro, sTop: env.skyTop, sHor: env.skyHor }, {
    head: `uniform sampler2D tM; uniform vec3 sTop, sHor; vec3 wN; float wF;
      vec2 wv(vec2 q, float a, float l, float s, float d, float ph){ vec2 k = vec2(cos(a), sin(a)); float w = 6.2832 / l; return k * cos(dot(q, k) * w - uT * sqrt(9.8 * w) * 0.62 + ph) * s * smoothstep(l * 75.0, l * 14.0, d); }`,
    color: `{ vec2 q = vWP.xz; float d = length(vWP - cameraPosition); vec3 m1 = texture2D(tM, q / 47.0 + uT * 0.002).rgb, m2 = texture2D(tM, q / 13.0 - uT * 0.006).rgb; float p1 = m1.r * 14.0, p2 = m2.r * 11.0, gust = 0.45 + 1.1 * smoothstep(0.3, 0.7, texture2D(tM, q / 210.0 + uT * 0.0012).g);
      vec2 g = wv(q, 0.5, 9.0, 0.020, d, p1) + wv(q, 1.35, 5.3, 0.024, d, p1 * 1.3) + wv(q, -0.35, 3.1, 0.030, d, p2) + wv(q, 2.1, 2.2, 0.030, d, p1 + p2) + wv(q, 0.9, 1.35, 0.034, d, p2 * 1.7) + wv(q, -1.1, 0.87, 0.034, d, p2 * 2.1) + wv(q, 1.8, 0.53, 0.034, d, p2 * 2.6 + p1) + wv(q, 0.1, 0.31, 0.03, d, p2 * 3.1);
      g *= gust * (1.0 + uWet * 0.6); wN = normalize(vec3(-g.x, 1.0, -g.y)); vec3 V = normalize(cameraPosition - vWP); wF = 0.02 + 0.98 * pow(1.0 - clamp(dot(V, wN), 0.0, 1.0), 5.0);
      vec3 deep = mix(vec3(0.020, 0.052, 0.056), vec3(0.036, 0.078, 0.066), m1.g); diffuseColor.rgb = deep * (1.0 + 2.0 * clamp(g.x + g.y, -0.3, 0.4)); }`,
    rough: 'roughnessFactor = mix(0.06, 0.12, smoothstep(30.0, 500.0, length(vWP - cameraPosition)));',
    normal: '{ vec3 V = normalize(cameraPosition - vWP); float f_ = smoothstep(20.0, 260.0, length(vWP - cameraPosition)); normal = normalize(mat3(viewMatrix) * normalize(wN + vec3(V.x, 0.0, V.z) * (0.05 + 0.13 * f_))); }', // 遠くでは、こちらを向いた波の面だけが見える
    final: `{ vec3 V = normalize(cameraPosition - vWP); float f_ = smoothstep(20.0, 260.0, length(vWP - cameraPosition)); vec3 N = normalize(wN + vec3(V.x, 0.0, V.z) * (0.03 + 0.12 * f_)); vec3 R = reflect(-V, N); float up = clamp(abs(R.y), 0.0, 1.0); vec3 sk = mix(sHor, sTop, pow(up, 0.55)); float F = 0.02 + 0.98 * pow(1.0 - clamp(dot(V, normalize(wN + vec3(V.x, 0.0, V.z) * 0.05)), 0.0, 1.0), 5.0); outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular * 0.7 + sk * F; }`,
    mirror: '0.10 + 0.6 * wF',
  }, 'water');
}

/** 小物の材質: 物についた座標で模様を貼るので、転がっても模様が流れない。kind = props.js の素材名 */
const PK = { metal: 0, can: 0, glass: 0, wood: 1, paper: 2, plastic: 3, rubber: 3, plush: 6, ceramic: 4, stone: 5, cloth: 6, plant: 7 };
export function propMaterial(D, kind) {
  return patched({ vertexColors: true, roughness: 0.5, metalness: 0.05 }, { tC: D.u.concrete, tM: D.u.macro, tW: D.u.wood, uK: { value: PK[kind] ?? 3 }, uGl: { value: kind === 'glass' ? 1 : 0 } }, {
    vhead: 'varying vec3 vOP, vON;\n', vertex: 'vOP = position; vON = normal;',
    head: 'uniform sampler2D tC, tM, tW; uniform float uK, uGl; varying vec3 vOP, vON; vec2 oB; float oR, oM, oP;\nfloat lin_(float x) { float w_ = fwidth(x); return mix(0.5 + 0.5 * sin(x * 6.28318), 0.5, smoothstep(0.25, 0.7, w_)); }\n',
    color: TRI + ` oB = vec2(0.0); oR = 0.5; oM = 0.0; oP = 0.0; vec3 an_ = abs(vON); vec2 q_ = an_.y > 0.7 ? vOP.xz : an_.x > an_.z ? vOP.zy : vOP.xy; float nr_ = smoothstep(16.0, 4.0, length(vWP - cameraPosition));
      vec3 g_ = pow(max(diffuseColor.rgb, 0.0), vec3(0.4545)); float mx_ = max(g_.r, max(g_.g, g_.b)), mn_ = min(g_.r, min(g_.g, g_.b)), sat_ = (mx_ - mn_) / max(mx_, 0.02), gn_ = smoothstep(0.02, 0.08, g_.g - max(g_.r, g_.b)); vec3 pm = texture2D(tM, q_ / 1.3 + 0.21).rgb; vec4 c1 = texture2D(tC, q_ / 0.55), c2 = texture2D(tC, q_.yx / 0.13 + 0.4);
      float bare_ = smoothstep(0.005, 0.016, g_.b - g_.r) * smoothstep(0.12, 0.08, sat_) * smoothstep(0.5, 0.6, mx_) * smoothstep(0.9, 0.82, mx_); // 青みのある灰色は、塗っていない金属
      if (bare_ > 0.5) { vec4 h_ = texture2D(tC, vec2(q_.x / 0.02, q_.y / 0.5)); diffuseColor.rgb *= 1.05 * mix(1.0, 0.75 + 0.5 * h_.b, 0.4 * nr_); oB = vec2(h_.r - 0.5, 0.0) * 0.15 * nr_; oR = 0.28 + 0.2 * h_.b; oM = 0.6; }
      else if (uK > 6.5 || (gn_ > 0.6 && uK > 3.5 && uK < 4.5)) { diffuseColor.rgb *= mix(1.0, (0.6 + 0.8 * c2.b) * (0.75 + 0.5 * pm.r), nr_); oB = (c2.rg - 0.5) * 0.6 * nr_; oR = 0.42 + 0.2 * c1.b; oP = gn_; } // 葉
      else if (uK < 0.5) { diffuseColor.rgb *= 0.90 + 0.18 * pm.r; float ch_ = smoothstep(0.735, 0.76, pm.g * 0.62 + c1.b * 0.42) * (1.0 - uGl) * nr_; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.12, 0.08) * (0.6 + c2.b), ch_ * 0.75); vec4 s_ = texture2D(tC, vec2(q_.x / 0.7 + q_.y / 0.9, q_.y / 0.05)); diffuseColor.rgb += 0.05 * smoothstep(0.66, 0.8, s_.b) * nr_ * (1.0 - uGl); oB = (c1.rg - 0.5) * (0.10 + 0.8 * ch_) * nr_; oR = mix(0.26 + 0.18 * pm.b, 0.85, ch_); oM = 0.08; if (uGl > 0.5) oR = 0.12; } // 塗った鉄: ゆず肌・すり傷・はげたところのさび
      else if (uK < 1.5) { vec4 w_ = texture2D(tW, (an_.y > 0.7 ? q_.yx : q_.yx) / vec2(0.55, 0.75)); diffuseColor.rgb *= mix(1.0, 0.35 + 1.3 * w_.b, 0.8) * (0.82 + 0.34 * pm.r); oB = (w_.gr - 0.5) * 1.1 * nr_; oR = 0.55 + 0.3 * w_.a; }
      else if (uK < 2.5) { float l_ = lin_(q_.x / 0.0065); diffuseColor.rgb *= (0.88 + 0.20 * pm.r) * mix(1.0, 0.72 + 0.56 * c2.b, 0.45 * nr_) * (1.0 - 0.07 * l_ * nr_ * step(0.25, sat_) * step(sat_, 0.6)); float f_ = h21(floor(q_ / 0.0016)); diffuseColor.rgb *= 1.0 - 0.10 * step(0.93, f_) * smoothstep(3.0, 1.0, length(vWP - cameraPosition)); oB = (c2.rg - 0.5) * 0.35 * nr_; oR = 0.88; } // 紙: 段の筋と繊維
      else if (uK < 3.5) { diffuseColor.rgb *= 0.90 + 0.18 * pm.r; float s_ = smoothstep(0.62, 0.8, texture2D(tC, vec2(q_.x / 0.06, q_.y / 0.6)).b); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.333))) * 1.25, s_ * 0.16 * nr_); oB = (c2.rg - 0.5) * 0.28 * nr_; oR = 0.42 + 0.22 * c2.b + 0.1 * s_; } // 樹脂: しぼと、すれて白けた筋
      else if (uK < 4.5) { float un_ = smoothstep(0.30, 0.42, sat_); diffuseColor.rgb *= mix(1.0, 0.62 + 0.76 * c2.b, 0.7 * un_ * nr_) * (0.86 + 0.26 * pm.r); float wb_ = smoothstep(0.52, 0.70, pm.g * 0.6 + c1.b * 0.4) * un_; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.56, 0.50), wb_ * 0.30); oB = (c2.rg - 0.5) * 0.7 * un_ * nr_; oR = mix(0.12, 0.86, un_); } // 素焼き（白い粉ふき）と、上薬の焼きもの
      else if (uK < 5.5) { float s_ = h21(floor(q_ / 0.0045)), w_ = smoothstep(9.0, 2.5, length(vWP - cameraPosition)); diffuseColor.rgb *= mix(1.0, 0.45 + 1.1 * c1.b, 0.8) * mix(1.0, s_ > 0.86 ? 0.6 : s_ < 0.2 ? 1.25 : 1.0, w_ * 0.8); float ms_ = smoothstep(0.50, 0.70, pm.g) * (0.3 + 0.7 * smoothstep(0.0, 0.8, wn.y)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.16, 0.07) * (0.5 + c2.b), ms_ * 0.6); oB = (c1.rg + c2.rg - 1.0) * 0.8 * nr_; oR = 0.92; } // 御影石と苔
      else { float a_ = lin_(q_.x / 0.0016), b_ = lin_(q_.y / 0.0016); diffuseColor.rgb *= 0.92 + 0.12 * a_ * b_ + 0.1 * (pm.r - 0.5); oB = (c1.rg - 0.5) * 0.25 * nr_; oR = 0.62; }
      { float dn_ = smoothstep(0.62, 0.80, pm.g * 0.7 + c1.b * 0.3) * 0.22 * (1.0 - uGl); diffuseColor.rgb *= 1.0 - dn_; } diffuseColor.rgb *= 1.0 - uWet * 0.22 * step(1.5, uK);`,
    rough: 'roughnessFactor = mix(clamp(oR, 0.05, 1.0), 0.22, uWet * 0.5);', metal: 'metalnessFactor = oM;',
    normal: 'normal = normalize(normal + mat3(viewMatrix) * (tu * oB.x + tv * oB.y));',
    emissive: '{ vec3 V_ = normalize(vWP - cameraPosition); totalEmissiveRadiance += oP * diffuseColor.rgb * vec3(1.15, 1.2, 0.4) * uSunC * (max(dot(-wn, uSun), 0.0) * 0.18 + pow(max(dot(V_, uSun), 0.0), 4.0) * 0.3) * uDay; }',
  }, 'prop');
}
