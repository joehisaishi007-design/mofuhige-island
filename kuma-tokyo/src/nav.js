// カーナビ: 実際の道のつながりから道順を探し、路面の線・標識・声で案内する。自動運転も、この道順をたどる。
import * as THREE from 'three';
import { ROADS, pathAt } from './geo.js';
import { groundY, paveLift, CROSSINGS, roadNear, isGreen, isWater, collidersNear, pushOut } from './field.js';
import { streets as S, streetNear, streetsAt } from './real.js';
import { G } from './state.js';
import { Sound } from './audio.js';

const COST = [0, 1, 1.05, 1.35, 2.6], KMAX = 4, _P = {}, _r = {}, _po = {};
const turnOf = a => { while (a > Math.PI) a -= 6.2832; while (a < -Math.PI) a += 6.2832; return a; };

/** 道のつながり。はじめて使うときに一度だけ作る */
class Graph {
  constructor() {
    const id = new Map(), X = [], Z = [], E = [], at = (x, z) => { const k = Math.round(x * 4) * 200003 + Math.round(z * 4); let v = id.get(k); if (v === undefined) { v = X.length; id.set(k, v); X.push(x); Z.push(z); } return v; };
    const link = (a, b, c, w, r) => { if (a !== b) E.push(a, b, c, w, r); };
    const deg = new Map(), first = [];
    for (let i = 0; i < S.n; i++) { const k = S.k[i]; if (k > KMAX || k < 1) continue; let p = -1, a0 = -1; for (let q = S.o[i]; q < S.o[i + 1]; q++) { const v = at(S.pt[q * 2], S.pt[q * 2 + 1]); if (p >= 0) link(p, v, COST[k] * (S.w[i] < 3.6 ? 1.6 : 1), S.w[i], -1); else a0 = v; p = v; } for (const v of [a0, p]) deg.set(v, (deg.get(v) || 0) + 1); first.push(i, a0, p); }
    const J = ROADS.map(() => []); // 幹線道路の上の、つなぎ目（道のり, 点）
    for (let t = 0; t < first.length; t += 3) for (const v of [first[t + 1], first[t + 2]]) { // 行きどまりに見える端を、そばの道・幹線道路へつなぐ
      roadNear(X[v], Z[v], _r); if (_r.o && _r.d < _r.o.half + _r.o.walk + 6) J[ROADS.indexOf(_r.o)].push(_r.s, v);
      if (deg.get(v) > 1) continue; const l = streetsAt(X[v], Z[v], first[t], 7, KMAX); for (let a = 0; a < l.length; a += 2) { const j = l[a]; let s = l[a + 1]; if (S.k[j] < 1) continue; for (let q = S.o[j]; q < S.o[j + 1] - 1; q++) { const ax = S.pt[q * 2], az = S.pt[q * 2 + 1], bx = S.pt[q * 2 + 2], bz = S.pt[q * 2 + 3], L = Math.hypot(bx - ax, bz - az); if (s <= L || q === S.o[j + 1] - 2) { const u = Math.max(0, Math.min(1, s / (L || 1))), m = at(ax + (bx - ax) * u, az + (bz - az) * u); link(at(ax, az), m, COST[S.k[j]], S.w[j], -1); link(m, at(bx, bz), COST[S.k[j]], S.w[j], -1); link(m, v, 1.5, S.w[j], -1); break; } s -= L; } } }
    ROADS.forEach((r, i) => { if (r.noCar) return; const L = J[i]; for (let s = 0; s < r.path.len; s += 14) L.push(s, -1); L.push(r.path.len, -1); for (const c of r.cross || []) L.push(c.s, -2); const o = []; for (let k = 0; k < L.length; k += 2) o.push([L[k], L[k + 1]]); o.sort((a, b) => a[0] - b[0]);
      let p = -1; for (const [s, v] of o) { pathAt(r.path, s, _P); const n = at(_P.x, _P.z); if (p >= 0) link(p, n, r.cls === 'C' ? 1.1 : 0.85, r.half * 2, i); p = n; if (v >= 0) link(n, v, 1.2, 6, i); } });
    for (const c of CROSSINGS) { if (c.a.road.noCar || c.b.road.noCar) continue; pathAt(c.a.road.path, c.a.s, _P); const a = at(_P.x, _P.z); pathAt(c.b.road.path, c.b.s, _P); link(a, at(_P.x, _P.z), 1, 10, -1); }
    const N = this.N = X.length, m = E.length / 5; this.x = Float32Array.from(X); this.z = Float32Array.from(Z); const o = this.o = new Uint32Array(N + 1); for (let e = 0; e < m; e++) { o[E[e * 5] + 1]++; o[E[e * 5 + 1] + 1]++; } for (let i = 0; i < N; i++) o[i + 1] += o[i];
    const f = o.slice(); this.to = new Uint32Array(m * 2); this.c = new Float32Array(m * 2); this.w = new Float32Array(m * 2); this.r = new Int16Array(m * 2);
    for (let e = 0; e < m; e++) { const a = E[e * 5], b = E[e * 5 + 1], d = Math.hypot(X[a] - X[b], Z[a] - Z[b]) * E[e * 5 + 2]; for (const [u, v] of [[a, b], [b, a]]) { const k = f[u]++; this.to[k] = v; this.c[k] = d; this.w[k] = E[e * 5 + 3]; this.r[k] = E[e * 5 + 4]; } }
    // いちばん大きなひと続きの道だけを使う
    const comp = this.comp = new Int32Array(N).fill(-1); let best = -1, bn = 0; for (let i = 0, c = 0; i < N; i++) { if (comp[i] >= 0) continue; const st = [i]; comp[i] = c; let n = 0; while (st.length) { const u = st.pop(); n++; for (let k = o[u]; k < o[u + 1]; k++) { const v = this.to[k]; if (comp[v] < 0) { comp[v] = c; st.push(v); } } } if (n > bn) { bn = n; best = c; } c++; } this.main = best; this.size = bn;
    this.cell = new Map(); for (let i = 0; i < N; i++) { if (comp[i] !== best) continue; const k = Math.floor(X[i] / 40) * 4099 + Math.floor(Z[i] / 40); let l = this.cell.get(k); if (!l) this.cell.set(k, l = []); l.push(i); }
    this.g = new Float32Array(N); this.pv = new Int32Array(N); this.seen = new Uint32Array(N); this.done = new Uint32Array(N); this.run = 0;
  }
  /** いちばん近い道の上の点。yaw があれば、進む向きに合う点を選びやすくする */
  near(x, z, yaw, wide) { let b = -1, bd = 1e9; const cx = Math.floor(x / 40), cz = Math.floor(z / 40); for (let R = 0; R < 12 && (b < 0 || R * 40 - 40 < bd); R++) for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== R) continue; for (const v of this.cell.get((cx + i) * 4099 + cz + j) || []) { const dx = this.x[v] - x, dz = this.z[v] - z; let d = Math.hypot(dx, dz); if (wide) { let w = 0; for (let k = this.o[v]; k < this.o[v + 1]; k++) w = Math.max(w, this.w[k]); if (w < 5.5) d += 110; } if (yaw !== undefined && dx * Math.sin(yaw) + dz * Math.cos(yaw) < 0) d = d * 1.6 + 6; if (d < bd) { bd = d; b = v; } } } return b; }
  route(a, b) {
    const { x, z, o, to, c, g, pv, seen, done } = this, R = ++this.run, H = [], K = []; const h = v => Math.hypot(x[v] - x[b], z[v] - z[b]) * 0.85;
    const push = (v, k) => { let i = H.length; H.push(v); K.push(k); while (i) { const p = i - 1 >> 1; if (K[p] <= k) break; H[i] = H[p]; K[i] = K[p]; i = p; } H[i] = v; K[i] = k; };
    const pop = () => { const v = H[0], lv = H.pop(), lk = K.pop(), n = H.length; if (n) { let i = 0; for (;;) { let q = i * 2 + 1; if (q >= n) break; if (q + 1 < n && K[q + 1] < K[q]) q++; if (K[q] >= lk) break; H[i] = H[q]; K[i] = K[q]; i = q; } H[i] = lv; K[i] = lk; } return v; };
    seen[a] = R; g[a] = 0; pv[a] = -1; push(a, h(a));
    while (H.length) { const u = pop(); if (u === b) break; if (done[u] === R) continue; done[u] = R; const p = pv[u]; for (let k = o[u]; k < o[u + 1]; k++) { const v = to[k]; if (done[v] === R) continue; let e = g[u] + c[k]; if (p >= 0) { const ax = x[u] - x[p], az = z[u] - z[p], bx = x[v] - x[u], bz = z[v] - z[u], q = (ax * bx + az * bz) / ((Math.hypot(ax, az) * Math.hypot(bx, bz)) || 1); if (q < 0.5) e += q < -0.6 ? 400 : 22; } if (seen[v] !== R || e < g[v]) { seen[v] = R; g[v] = e; pv[v] = u; push(v, e + h(v)); } } }
    if (seen[b] !== R) return null; const P = []; for (let v = b; v >= 0; v = pv[v]) P.push(v); return P.reverse();
  }
  edge(a, b) { for (let k = this.o[a]; k < this.o[a + 1]; k++) if (this.to[k] === b) return k; return -1; }
  deg(v) { return this.o[v + 1] - this.o[v]; }
}

const ARROW = { left: 'M34 58V36H20V46L4 28 20 10V20H50V58Z', right: 'M26 58V36H40V46L56 28 40 10V20H10V58Z', sl: 'M36 58V32L22 20 28 14 6 8 10 30 16 26 24 36V58Z', sr: 'M24 58V32L38 20 32 14 54 8 50 30 44 26 36 36V58Z', st: 'M24 58V24H12L30 4 48 24H36V58Z', u: 'M44 58V26A14 14 0 0 0 16 26V38H6L22 56 38 38H28V26A3 3 0 0 1 32 26V58Z', goal: 'M12 58V6H18V10H52L44 22 52 34H18V58Z' };
const WORD = { left: '左', right: '右', sl: 'ななめ左', sr: 'ななめ右', u: 'うしろ' };

export class Nav {
  constructor(h) { this.h = h; this.on = null; this.t = 0; this.off = 0; this.msg = ''; this.box = document.getElementById('nav'); this.auto = false; this.mesh = null; this.wait = 0; }
  get graph() { return this.gr || (this.gr = new Graph()); }
  opt() { return G.nav || (G.nav = { line: true, sign: true, voice: true, auto: true }); }
  /** 目的地をきめる {x, z, name, kind} */
  go(d, quiet) { this.dest = d; const ok = this.plan(quiet); if (!ok) { this.stop(true); this.h.ui.toast('', 'そこへつながる道が見つからない。', '', 2600); } return ok; }
  stop(quiet) { this.on = null; this.dest = null; this.auto = false; if (this.mesh) this.mesh.visible = false; this.sign(); if (!quiet) this.say('案内を終わります。'); }
  plan(quiet) {
    const g = this.graph, w = this.h.where(), d = this.dest, a = g.near(w.x, w.z, w.car && Math.abs(w.v) > 1 ? w.yaw : undefined), b = g.near(d.x, d.z, undefined, w.car); if (a < 0 || b < 0) return false; const V = a === b ? [a] : g.route(a, b); if (!V) return false;
    const P = [], push = (x, z, w, r, dg) => { const q = P[P.length - 1]; if (q && Math.hypot(q.x - x, q.z - z) < 0.4) { q.dg = Math.max(q.dg, dg); return; } P.push({ x, z, w, r, dg }); }; V.forEach((v, i) => { const e = i ? g.edge(V[i - 1], v) : V.length > 1 ? g.edge(v, V[1]) : -1; push(g.x[v], g.z[v], e < 0 ? 6 : g.w[e], e < 0 ? -1 : g.r[e], g.deg(v)); });
    let s = 0; P.forEach((p, i) => { if (i) s += Math.hypot(p.x - P[i - 1].x, p.z - P[i - 1].z); p.s = s; }); this.on = { P, len: s, s: 0, i: 0 }; this.turns(); this.lanes(); this.spoke = new Set(); this.off = 0; this.t = 0;
    if (!quiet) { const km = s < 950 ? Math.round(s / 50) * 50 + 'メートル' : (s / 1000).toFixed(1) + 'キロ'; this.say(`${d.name ? d.name + 'まで、' : ''}およそ${km}です。${w.car ? '案内を始めます。' : '車に乗ると、案内を始めます。'}`); } this.draw(true); return true;
  }
  /** 道のり s の点と向き */
  at(s, o = {}) { const P = this.on.P, n = P.length; s = Math.max(0, Math.min(this.on.len, s)); let a = 0, b = n - 1; while (b - a > 1) { const m = a + b >> 1; P[m].s <= s ? a = m : b = m; } const p = P[a], q = P[Math.min(a + 1, n - 1)], L = q.s - p.s || 1, u = (s - p.s) / L; o.x = p.x + (q.x - p.x) * u; o.z = p.z + (q.z - p.z) * u; o.dx = (q.x - p.x) / L; o.dz = (q.z - p.z) / L; o.w = q.w; o.r = q.r; return o; }
  /** 曲がり角: 前後14mの向きのちがいで決める */
  turns() {
    const R = this.on, P = R.P, T = []; const a = {}, b = {};
    for (let i = 1; i < P.length - 1; i++) { const p = P[i], e = Math.min(14, Math.max(6, p.w)); this.at(p.s - e, a); this.at(p.s + e, b); const m = this.at(p.s), h = turnOf(Math.atan2(b.x - m.x, b.z - m.z) - Math.atan2(m.x - a.x, m.z - a.z)), k = Math.abs(h); if (k < 0.6) continue; let fork = p.dg > 2; for (let j = i - 1; j > 0 && p.s - P[j].s < 12; j--) fork = fork || P[j].dg > 2; for (let j = i + 1; j < P.length - 1 && P[j].s - p.s < 12; j++) fork = fork || P[j].dg > 2; if (!fork && k < 1.1) continue;
      const L = T[T.length - 1], q = { s: p.s, k, type: k > 2.6 ? 'u' : k < 0.95 ? h > 0 ? 'sl' : 'sr' : h > 0 ? 'left' : 'right', road: this.name(p.s + 25), x: p.x, z: p.z }; if (L && q.s - L.s < 20) { if (q.k > L.k) T[T.length - 1] = q; } else T.push(q); }
    R.T = T;
  }
  name(s) { const q = this.at(s, _P); return q.r >= 0 ? ROADS[q.r].name : ''; }
  /** 走る線: 左側通行に合わせてずらし、角をまるめる。2m ごとの点 */
  lanes() {
    const R = this.on, n = Math.max(2, Math.ceil(R.len / 2) + 1), X = new Float32Array(n), Z = new Float32Array(n), q = {}; for (let i = 0; i < n; i++) { this.at(i * 2, q); const ro = q.r >= 0 ? ROADS[q.r] : null, off = ro ? ro.half / ro.lanes * (Math.max(0, ro.lanes - 2) + 0.5) : q.w > 5 ? Math.min(3.1, q.w * 0.21) : 0; X[i] = q.x + q.dz * off; Z[i] = q.z - q.dx * off; }
    for (let k = 0; k < 6; k++) { const A = X.slice(), B = Z.slice(); for (let i = 1; i < n - 1; i++) { X[i] = (A[i - 1] + A[i] * 2 + A[i + 1]) / 4; Z[i] = (B[i - 1] + B[i] * 2 + B[i + 1]) / 4; } } R.X = X; R.Z = Z; R.n = n;
  }
  say(t) { this.msg = t; if (!this.opt().voice || globalThis.KUMA_MUTE || !(G.vol > 0)) return; speak(t, Math.min(1, G.vol * 1.2)); }
  update(dt) {
    const w = this.h.where(); if (this.mesh) this.mesh.material.uniforms.t.value += dt; if (!this.on) return; if (w.stage) { if (this.mesh) this.mesh.visible = false; this.box.classList.add('hide'); return; }
    this.t -= dt; const R = this.on; { // いまの道のり
      let bd = 1e9, bs = R.s; const lo = Math.max(0, (R.s / 2 | 0) - 12), hi = Math.min(R.n - 1, (R.s / 2 | 0) + 40); for (let i = lo; i <= hi; i++) { const d = Math.hypot(R.X[i] - w.x, R.Z[i] - w.z); if (d < bd) { bd = d; bs = i * 2; } } R.d = bd; if (bd < 40) R.s = bs; this.off = bd > (w.car ? this.auto ? 13 : 24 : 45) ? this.off + dt : 0; }
    const left = R.len - R.s, dd = Math.hypot(this.dest.x - w.x, this.dest.z - w.z); if (left < 14 && R.d < 25 || dd < 14) { this.say('目的地の近くです。案内を終わります。お疲れさまでした。'); this.h.ui.toast('目的地に着いた', this.dest.name || '', 'get', 3200); const f = this.dest.done; this.stop(true); if (f) f(); return; }
    if (this.off > 2.2) { this.off = 0; if (w.car) this.say('道順を、さがしなおします。'); if (!this.plan(true)) { this.stop(true); return; } return; }
    const T = R.T.find(t => t.s > R.s - 4), d = T ? T.s - R.s : left; R.next = T; R.nd = d;
    if (w.car && T) { const v = Math.abs(w.v), id = T.s.toFixed(0), far = Math.max(130, v * 13), near = Math.max(32, v * 4.2), W = WORD[T.type]; if (d < near && !this.spoke.has(id + 'n')) { this.spoke.add(id + 'n').add(id + 'f'); const N = R.T[R.T.indexOf(T) + 1]; this.say(`まもなく、${W}方向です。${N && N.s - T.s < 90 ? `その先、${WORD[N.type]}方向です。` : ''}`); } else if (d < far && d > near + 25 && !this.spoke.has(id + 'f')) { this.spoke.add(id + 'f'); this.say(`およそ${Math.max(50, Math.round(d / 50) * 50)}メートル先、${W}方向です。${T.road ? T.road + 'に入ります。' : ''}`); } else if (d > 700 && !this.spoke.has(id + 's')) { this.spoke.add(id + 's'); this.say('この先、しばらく道なりです。'); } }
    if (this.t <= 0) { this.t = 0.2; this.sign(w); this.draw(); }
  }
  sign(w) {
    const b = this.box, R = this.on; b.classList.toggle('hide', !R || !this.opt().sign); if (!R || !this.opt().sign) return; const T = R.next, k = T ? T.type : 'goal', d = Math.max(0, R.nd ?? R.len), left = R.len - R.s, m = d < 30 ? 'まもなく' : d < 1000 ? Math.round(d / 10) * 10 + ' m' : (d / 1000).toFixed(1) + ' km', mn = Math.max(1, Math.round(left / (w && w.car ? 8 : 1.4) / 60));
    const h = `<svg viewBox="0 0 60 62" aria-hidden="true"><path d="${ARROW[k]}"/></svg><div><b>${m}</b><span>${T ? WORD[k] + 'へ' + (T.road ? '　' + T.road : '') : '目的地'}</span></div><small>${this.auto ? '自動運転　' : ''}のこり ${left < 1000 ? Math.round(left / 10) * 10 + ' m' : (left / 1000).toFixed(1) + ' km'}　約${mn}分</small>`; if (h !== this.html) this.box.innerHTML = this.html = h;
  }
  /** 路面の線 */
  draw(now) {
    const o = this.opt(), R = this.on; if (!R || !o.line) { if (this.mesh) this.mesh.visible = false; return; }
    const N = 110; if (!this.mesh) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(N * 4), 2).setUsage(THREE.DynamicDrawUsage)); const ix = []; for (let i = 0; i < N - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(ix);
      this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { t: { value: 0 }, len: { value: 1 }, col: { value: new THREE.Color(0x1f8bff) } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'varying vec2 v; uniform float t, len; uniform vec3 col; void main(){ float x = abs(v.x - 0.5) * 2.0, e = smoothstep(1.0, 0.86, x), c = fract((v.y - x * 0.9) / 7.0 - t * 0.7), a = smoothstep(0.0, 0.04, c) * smoothstep(0.30, 0.26, c), f = smoothstep(0.0, 6.0, v.y) * smoothstep(len, len - 40.0, v.y); gl_FragColor = vec4(mix(col, vec3(1.0), max(a * 0.85, smoothstep(0.80, 0.9, x) * 0.7)), e * f * (0.42 + a * 0.4)); }' })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.h.scene.add(this.mesh); }
    const w = this.h.where(), i0 = Math.max(0, (R.s / 2 | 0) - 1); this.mesh.visible = true; if (!now && this.i0 === i0) return; this.i0 = i0; const p = this.mesh.geometry.attributes.position, u = this.mesh.geometry.attributes.uv, hw = w.car ? 0.75 : 0.32; let c = 0;
    for (let k = 0; k < N; k++) { const i = Math.min(R.n - 1, i0 + k), a = Math.max(0, i - 1), b = Math.min(R.n - 1, i + 1), dx = R.X[b] - R.X[a], dz = R.Z[b] - R.Z[a], L = Math.hypot(dx, dz) || 1, nx = dz / L * hw, nz = -dx / L * hw; if (i0 + k <= R.n - 1) c = k; for (const e of [0, 1]) { const x = R.X[i] + (e ? nx : -nx), z = R.Z[i] + (e ? nz : -nz); p.setXYZ(k * 2 + e, x, groundY(x, z) + paveLift(x, z) + 0.07, z); u.setXY(k * 2 + e, e, (i - i0) * 2); } }
    p.needsUpdate = u.needsUpdate = true; this.mesh.geometry.setDrawRange(0, c * 6); this.mesh.material.uniforms.len.value = Math.max(42, c * 2);
  }
  // ───── 自動運転 ─────
  /** 走る線を横へ off だけずらした帯の、どこまで空いているか */
  scan(v, off, ctx) {
    const R = this.on, sp = Math.max(0, v.v), sy = Math.sin(v.yaw), cy = Math.cos(v.yaw), hw = v.T.W / 2, hl = v.T.L / 2, n = this.near_, m = 25, X = this.px || (this.px = new Float32Array(m)), Z = this.pz || (this.pz = new Float32Array(m)), i0 = Math.round(R.s / 2); let gap = 60, why = '';
    for (let k = 0; k < m; k++) { const j = Math.min(R.n - 1, i0 + k), a = Math.max(0, j - 1), b = Math.min(R.n - 1, j + 1), dx = R.X[b] - R.X[a], dz = R.Z[b] - R.Z[a], L = Math.hypot(dx, dz) || 1, u = Math.min(1, k * 2 / (hl + 5 + sp * 0.8)), cur = this.lat || 0, o = cur + (off - cur) * u; X[k] = R.X[j] + dz / L * o; Z[k] = R.Z[j] - dx / L * o; }
    const test = (x, z, r, back, vv, tag) => { const ax = x - v.x, az = z - v.z, fw = ax * sy + az * cy; if (fw < hl * 0.75) return; const di = Math.abs(ax * cy - az * sy); let bd = 1e9, bs = 0; for (let k = 0; k < m; k++) { const d = Math.hypot(X[k] - x, Z[k] - z); if (d < bd) { bd = d; bs = k * 2; } } if (!(bd < hw + r + 0.28 || fw < hl + 1.6 && di < hw + r + 0.12)) return; const g = Math.max(0, Math.min(bs, fw + 2) - hl - 1.3 - back + Math.max(0, vv) * 0.6); if (g < gap) { gap = g; why = tag; } };
    for (const q of n) test(q[0], q[1], q[2], q[3], q[4], q[5]);
    const far = Math.min(m - 1, Math.ceil((hl + 9 + sp * 2.4) / 2)); for (let h = Math.ceil(hl); h <= far * 2; h++) { const k = h / 2, a = h >> 1, b = Math.min(m - 1, a + (h & 1)), x = (X[a] + X[b]) / 2, z = (Z[a] + Z[b]) / 2, y = groundY(x, z); let hit = isWater(x, z); if (!hit) for (const c of collidersNear(x, z) || []) { if (c.veh || c.y1 < y + 0.3 || c.y0 > y + 1.6) continue; if (pushOut(c, x, z, hw * 0.95 + 0.12, _po)) { hit = true; break; } } if (hit) { const g = Math.max(0, k * 2 - hl - 1.6); if (g < gap) { gap = g; why = 'wall'; } break; } }
    return [gap, why];
  }
  /** 道順の線をたどり、前の車・人・物・赤信号で止まる。ふさがっていれば横へよける。traffic.drive に渡すアクセル・ブレーキ・ハンドルを返す */
  pilot(v, dt, ctx) {
    const R = this.on; if (!R) return null; const sp = Math.max(0, v.v), sy = Math.sin(v.yaw), cy = Math.cos(v.yaw), hl = v.T.L / 2, wb = v.T.wb ? v.T.wb[0] - v.T.wb[1] : 1.1;
    { // まわりの物: [x, z, 半径, 奥行き, 進む速さ, 種類]
      const L = this.near_ = []; for (const c of ctx.cars) { if (c === v || Math.abs(c.x - v.x) + Math.abs(c.z - v.z) > 60) continue; const s = Math.sin(c.yaw), k = Math.cos(c.yaw), al = s * sy + k * cy, cv = Math.max(0, (c.v || 0) * al), r = c.T.W / 2, h = c.T.L / 2 - r; for (const e of h > 0.6 ? [-h, 0, h] : [0]) L.push([c.x + s * e, c.z + k * e, r, 0, cv, 'car']); if ((c.v || 0) > 1) L.push([c.x + s * c.v, c.z + k * c.v, r, 0, cv, 'car']); }
      for (const n of ctx.people) { if (n.hide || Math.abs(n.x - v.x) + Math.abs(n.z - v.z) > 45) continue; L.push([n.x, n.z, 0.35, 0.8, 0, 'man']); if (n.cur > 0.2) L.push([n.x + Math.sin(n.tyaw || 0) * 1.3, n.z + Math.cos(n.tyaw || 0) * 1.3, 0.35, 0.8, 0, 'man']); } }
    this.lat = this.lat || 0; this.pick = (this.pick || 0) - dt; if (this.pick <= 0) { // どこを通るか
      this.pick = 0.3; const here = this.at(R.s, _P), W = here.r >= 0 ? ROADS[here.r].half * 2 : here.w, base = this.scan(v, 0, ctx); let bs = -1e9; const rm = Math.max(1.2, W * 0.42); for (const o of [0, 0.7, -0.7, 1.4, -1.4, 2.2, -2.2, -3.2]) { if (o < -rm - 1 || o > rm) continue; const [g, w] = o ? this.scan(v, o, ctx) : base, moving = w === 'car' && g > 6 && sp > 3 ? 8 : 0, sc = Math.min(28, g + moving) - Math.abs(o) * 1.7 - Math.abs(o - (this.want || 0)) * 0.9; if (sc > bs) { bs = sc; this.want2 = o; } } this.want = this.want2; }
    { const d = (this.want || 0) - this.lat; this.lat += Math.sign(d) * Math.min(Math.abs(d), dt * (0.5 + Math.min(1.6, sp * 0.35))); }
    const [g0, w0] = this.scan(v, this.want || 0, ctx); let gap = g0, why = w0;
    // ハンドル: 少し先の点へ向ける
    const look = 3.6 + hl * 0.7 + sp * 0.5, i = Math.min(R.n - 1, Math.round((R.s + look) / 2)), a = Math.max(0, i - 1), b = Math.min(R.n - 1, i + 1), tx = R.X[b] - R.X[a], tz = R.Z[b] - R.Z[a], tl = Math.hypot(tx, tz) || 1, lo = this.lat + ((this.want || 0) - this.lat) * 0.8, dx = R.X[i] + tz / tl * lo - v.x, dz = R.Z[i] - tx / tl * lo - v.z, f = dx * sy + dz * cy, l = dx * cy - dz * sy;
    const bend = Math.atan2(2 * wb * l, dx * dx + dz * dz), kk = v.T.kind === 'bike' ? 0.55 : 0.62; let st = Math.max(-1, Math.min(1, bend * 1.12 / kk * (1 + sp * 0.055))); if (f < 0) st = l > 0 ? 1 : -1;
    let rub = 0; for (const e of [hl * 0.75, hl + 1, hl + 2.2]) { const x = v.x + sy * e, z = v.z + cy * e, y = groundY(x, z); for (const c of collidersNear(x, z) || []) { if (c.veh || c.y1 < y + 0.3 || c.y0 > y + 1.6 || !pushOut(c, x, z, v.T.W / 2 + 0.4, _po)) continue; const q = _po.x * cy - _po.z * sy; if (Math.abs(q) > Math.abs(rub)) rub = q; } } if (rub && f > 0) st = Math.max(-1, Math.min(1, st + rub * 1.6)); // すれすれの柱や柵からはなれる
    // 速さ: 道はば、先のカーブ、残りの距離
    const here = this.at(R.s, _P), ro = here.r >= 0 ? ROADS[here.r] : null; let max = ro ? ro.cls === 'A' ? 13 : ro.cls === 'B' ? 11 : 8 : here.w > 9 ? 10.5 : here.w > 5.5 ? 8 : 5; max = Math.min(max, v.T.max * 0.8); if (Math.abs(rub) > 0.12) max = Math.min(max, 3.2); if (Math.abs(R.d) > 3 || Math.abs((this.want || 0) - this.lat) > 0.8) max = Math.min(max, 4.5); if (f < look * 0.6) max = Math.min(max, 2.8);
    for (let s = 4; s < 60; s += 4) { const a = Math.min(R.n - 1, Math.round((R.s + s - 4) / 2)), b = Math.min(R.n - 1, a + 2), c = Math.min(R.n - 1, a + 4); if (c === a) break; const h = Math.abs(turnOf(Math.atan2(R.X[c] - R.X[b], R.Z[c] - R.Z[b]) - Math.atan2(R.X[b] - R.X[a], R.Z[b] - R.Z[a]))), vc = Math.max(2.6, Math.sqrt(2.6 * 4 / Math.max(0.02, h))); max = Math.min(max, Math.sqrt(vc * vc + 2 * 2.2 * Math.max(0, s - 4))); } max = Math.min(max, Math.sqrt(2 * 2 * Math.max(0, R.len - R.s - 5)) + 0.8);
    // 信号
    const near = {}; this.at(R.s + hl, near); if (near.r >= 0) { const r = ROADS[near.r], q = roadNear(near.x, near.z, _r); if (q.o === r) for (const cr of r.cross || []) { const d = (cr.s - q.s) * ((near.dx * q.dx + near.dz * q.dz) >= 0 ? 1 : -1), o = (cr.isA ? cr.c.b : cr.c.a).road, g = d - o.half - 3; if (g > -1.5 && g < 40 && !isGreen(cr.c, cr.isA, ctx.time) && !(g < 1 && sp > 6) && g < gap) { gap = Math.max(0, g); why = 'signal'; } } }
    max = Math.min(max, Math.sqrt(2 * 3 * gap)); if (gap < 0.3) max = 0; this.why = why;
    // 動けないとき: 後ろが空いていれば、下がって向きを変える
    this.stuck = sp < 0.25 && why !== 'signal' && !(this.back > 0) ? (this.stuck || 0) + dt : this.back > 0 || sp < 0.6 ? this.stuck || 0 : 0; const wait = why === 'man' ? 9 : why === 'car' ? 5 : 1.6;
    if (this.back > 0) { this.back -= dt; const rear = this.rear(v); if (!rear || this.back <= 0) { this.back = 0; this.stuck = 0; this.pick = 0; } else return { thr: 0, brk: v.v > -2 ? 0.6 : 0.05, st: this.bst, hold: false }; }
    if (this.stuck > wait) { this.tries = (this.tries || 0) + 1; this.stuck = 0; if (this.rear(v)) { this.back = 1.6 + (this.tries % 3) * 0.7; this.bst = st > 0 ? 1 : -1; if (this.tries % 4 === 3) this.bst *= -1; } if (this.tries === 4 || this.tries === 8) this.avoid(); if (this.tries > 11) { this.tries = 0; return null; } } if (sp > 5) this.tries = 0;
    const e = max - v.v; return { thr: e > 0.15 ? Math.min(1, 0.25 + e * 0.35) : 0, brk: v.v > 0.1 && (e < -0.35 || max < 0.05) ? Math.min(1, 0.15 - e * 0.35) : 0, st: -st, hold: max < 0.05 };
  }
  /** 通れなかったところをさけて、道順を引きなおす */
  avoid() { const g = this.graph, R = this.on; for (const p of R.P) { if (p.s < R.s + 2 || p.s > R.s + 16) continue; const v = g.near(p.x, p.z); for (let k = g.o[v]; k < g.o[v + 1]; k++) { g.c[k] += 600; const u = g.to[k]; for (let j = g.o[u]; j < g.o[u + 1]; j++) if (g.to[j] === v) g.c[j] += 600; } } this.plan(true); this.back = 2.6; this.bst = 0; }
  /** うしろへ下がれるか */
  rear(v) { const s = Math.sin(v.yaw), c = Math.cos(v.yaw); for (const d of [0.6, 1.6]) { const e = v.T.L / 2 + d, x = v.x - s * e, z = v.z - c * e, y = groundY(x, z); if (isWater(x, z)) return false; for (const k of collidersNear(x, z) || []) if (k.veh !== v && k.y1 > y + 0.3 && k.y0 < y + 1.5 && pushOut(k, x, z, v.T.W * 0.45, _po)) return false; for (const q of this.near_ || []) if (Math.hypot(q[0] - x, q[1] - z) < q[2] + v.T.W * 0.55) return false; } return true; }
}

// ───── 声 ─────
let voice = null, vT = 0;
/** 端末に入っている日本語の声から、女性の声を選ぶ。通信で合成する声は、ほかに無いときだけ使わず、文字だけにする */
function pickVoice() {
  if (voice || !globalThis.speechSynthesis) return voice; const L = speechSynthesis.getVoices().filter(v => /^ja/i.test(v.lang) && v.localService !== false); if (!L.length) return null; const F = /kyoko|o-?ren|nanami|haruka|ayumi|sayaka|mizuki|shiori|mayu|aoi|female|女/i, M = /otoya|ichiro|keita|hattori|male|男/i; return voice = L.find(v => F.test(v.name) && !/male/i.test(v.name.replace(/female/i, ''))) || L.find(v => !M.test(v.name)) || L[0];
}
export function speak(t, vol = 1) {
  Sound.ui('select'); const s = globalThis.speechSynthesis; if (!s) return false; const v = pickVoice(); if (!v) return false; try { s.cancel(); const u = new SpeechSynthesisUtterance(t); u.voice = v; u.lang = 'ja-JP'; u.rate = 1.02; u.pitch = 1.08; u.volume = vol; clearTimeout(vT); vT = setTimeout(() => s.speak(u), 160); return true; } catch { return false; }
}
if (globalThis.speechSynthesis) { try { speechSynthesis.getVoices(); speechSynthesis.addEventListener?.('voiceschanged', pickVoice); } catch { /* 声が使えない環境では文字だけ */ } }
