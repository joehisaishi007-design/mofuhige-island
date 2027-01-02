// 着物の仕立てと、髪の毛筋。体の形（people.bin）を測って、衿・半衿・前の重ね・帯・たもと・ほつれ毛を立体で足す。
// 頂点の印 aMeta = [6, 255, 種類, 垂れる長さ]。種類: 8 着物の布 9 半衿 10 帯 11 帯締め・帯揚げ 12 たもと（布の重さで真下へ垂れる） 13 髪の毛筋
const len = v => Math.hypot(v[0], v[1], v[2]) || 1, unit = v => { const l = len(v); return [v[0] / l, v[1] / l, v[2] / l]; }, lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const HANG = 0.4;
/** 髪の流れの軸: つむじ（または、まげ・束ね目）の向き。[中心の高さ, 中心の前後, 軸の傾き] */
export function hairAxis(c) { return [c.hair ? c.top - 0.115 * c.top / 1.6 : -9, 0.043, c.hat === 'knot' ? 0.32 : /bun|braid|ponytail/.test(c.hair || '') ? 1.05 : /bob|long|_01/.test(c.hair || '') ? 0.25 : 0.45]; }

class Add {
  constructor(n) { this.n = n; this.p = []; this.nr = []; this.uv = []; this.m = []; this.j = []; this.w = []; this.i = []; }
  v(p, n, u, v, code, hang, W) { this.p.push(p[0], p[1], p[2]); this.nr.push(n[0], n[1], n[2]); this.uv.push(u, v); this.m.push(6, 255, code, hang); this.j.push(...W[0]); this.w.push(...W[1]); return this.n++; }
  /** 面: f(u,v) → 位置。色の種類、布目の座標、重みの求め方 */
  sheet(nu, nv, f, code, uvf, W, flip) {
    const P = [], b = this.n; for (let i = 0; i <= nu; i++) for (let k = 0; k <= nv; k++) P.push(f(i / nu, k / nv)); const w = nv + 1, at = (i, k) => P[Math.max(0, Math.min(nu, i)) * w + Math.max(0, Math.min(nv, k))];
    for (let i = 0; i <= nu; i++) for (let k = 0; k <= nv; k++) { const p = at(i, k), a = at(i + 1, k), c = at(i - 1, k), d = at(i, k + 1), e = at(i, k - 1); let n = unit(cross([a[0] - c[0], a[1] - c[1], a[2] - c[2]], [d[0] - e[0], d[1] - e[1], d[2] - e[2]])); if (flip) n = n.map(q => -q); const t = uvf ? uvf(i / nu, k / nv) : [0, 0]; this.v(p, n, t[0], t[1], code, p[3] || 0, W(p)); }
    for (let i = 0; i < nu; i++) for (let k = 0; k < nv; k++) { const a = b + i * w + k, q = flip ? [a, a + 1, a + w, a + 1, a + w + 1, a + w] : [a, a + w, a + 1, a + 1, a + w, a + w + 1]; this.i.push(...q); }
  }
}

/** a: {pos, nor(4つ組), uv, M, J, W, X(全部の三角形), lod}。足したあとの同じ形を返す */
export function dress(c, a, small) {
  face(c, a); if (c.hair && !small) a = smooth(c, a);
  const nv = a.pos.length / 3, X0 = a.X.subarray(0, c.lod[0]), H = c.heads, A = new Add(nv), R = (i => () => { i = Math.imul(i ^ i >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; return ((i ^ i >>> 13) >>> 0) / 4294967296; })(c.at + 77);
  let cut = null; if (c.era) cut = robe(c, a, X0, H, A); const mid = A.i.length; if (c.hair) strands(c, a, X0, A, R);
  if (A.n === nv) return a; const n1 = A.n, cat = (C, o, x, k) => { const r = new C(o.length + x.length); r.set(o); r.set(x, o.length); return r; };
  const nor = new Int8Array(n1 * 4); nor.set(a.nor); for (let i = nv; i < n1; i++) for (let k = 0; k < 3; k++) nor[i * 4 + k] = Math.round(A.nr[(i - nv) * 3 + k] * 127);
  const L = []; let s = 0; for (let l = 0; l < 3; l++) { let t = Array.from(a.X.subarray(s, s + c.lod[l])); s += c.lod[l]; if (cut && l < 2) { const o = []; for (let i = 0; i < t.length; i += 3) if (!cut(t[i]) || !cut(t[i + 1]) || !cut(t[i + 2])) o.push(t[i], t[i + 1], t[i + 2]); t = o; } if (l < 2) for (let i = 0; i < mid; i++) t.push(A.i[i]); L.push(t); } L.push(A.i.slice(mid)); // 4つめ: ほつれ毛だけ（すぐ近くの人にだけ描く）
  c.lod = L.map(t => t.length); return { pos: cat(Float32Array, a.pos, A.p), nor, uv: cat(Uint16Array, a.uv, A.uv.map(q => Math.round((q - Math.floor(q)) * 65535))), M: cat(Uint8Array, a.M, A.m), J: cat(Uint8Array, a.J, A.j), W: cat(Uint8Array, a.W, A.w), X: Uint16Array.from([].concat(...L)) };
}

/** 表情: 目とくちの位置を形から読みとり、眉間をゆるめ、口角をすこし上げる。人ごとに強さを変える */
function face(c, a) {
  const { pos, M, J, W } = a, nv = pos.length / 3; let x0 = 9, x1 = -9, y0 = 9, y1 = -9, ez = -9; for (let i = 0; i < nv; i++) if (M[i * 4] === 3 && pos[i * 3] > 0) { const x = pos[i * 3], y = pos[i * 3 + 1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); ez = Math.max(ez, pos[i * 3 + 2]); }
  if (x1 < 0) { c.ex = c.ey = -9; return; } const ex = c.ex = (x0 + x1) / 2, ey = c.ey = (y0 + y1) / 2, S = ex / 0.029, P = []; // P: 横顔の線（5mm きざみ）
  for (let s = 0; s < 24; s++) { let m = -9; for (let i = 0; i < nv; i++) if (M[i * 4] === 0 && Math.abs(pos[i * 3]) < 0.006 && Math.abs(pos[i * 3 + 1] - ey + s * 0.004) < 0.004) m = Math.max(m, pos[i * 3 + 2]); P.push(m); }
  { // 眉とまつげを、つながりで見分けて印をつける（aMeta.z = 1 が眉）
    const { X } = a, r = new Map(), f = i => { let q = i; while (r.get(q) !== q) q = r.get(q); r.set(i, q); return q; }, n0 = c.lod[0]; for (let t = 0; t < n0; t += 3) { if (M[X[t] * 4] !== 5) continue; const q = [X[t], X[t + 1], X[t + 2]]; for (const i of q) if (!r.has(i)) r.set(i, i); const g = f(q[0]); r.set(f(q[1]), g); r.set(f(q[2]), f(q[0])); }
    const top = new Map(); for (const i of r.keys()) { const k = f(i); top.set(k, Math.max(top.get(k) ?? -9, pos[i * 3 + 1])); } for (let i = 0; i < nv; i++) if (M[i * 4] === 5) M[i * 4 + 2] = r.has(i) ? +(top.get(f(i)) > ey + 0.0115 * S) : +(pos[i * 3 + 1] > ey + 0.0095 * S); }
  let my = 0.069 * S, best = 0; for (let s = 14; s < 21; s++) { const d = Math.max(P[s - 1], P[s - 2]) + Math.max(P[s + 1], P[s + 2] || -9) - 2 * P[s]; if (P[s] > 0 && d > best) { best = d; my = s * 0.004; } } my = ey - my;
  const k = 0.7 + ((c.at * 2654435761 >>> 0) / 4294967296) * 0.6, g = (x, y, r) => Math.exp(-(x * x + y * y) / (2 * r * r));
  for (let i = 0; i < nv; i++) { if (M[i * 4] === 1 || M[i * 4] === 2 || M[i * 4] === 3 || M[i * 4] === 6) continue; const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], q = Math.abs(x), sg = Math.sign(x); if (y < ey - 0.12 || z < 0.03) continue;
    const m = g(q - 0.025 * S, y - my, 0.010 * S) * k, b = g(q - 0.013 * S, y - ey - 0.019 * S, 0.0095 * S) * k, o = g(q - 0.045 * S, y - ey - 0.018 * S, 0.010 * S) * k, l = g(q * 0.6, y - my, 0.0085 * S), h = g(q - 0.037 * S, y - ey + 0.036 * S, 0.014 * S) * k;
    pos[i * 3] += sg * (m * 0.0014 + b * 0.0016); pos[i * 3 + 1] += m * 0.0030 + b * 0.0016 + h * 0.0008; pos[i * 3 + 2] += -m * 0.0010 - l * 0.0016 + h * 0.0014; }
}

/** 髪の面を 4 つに割って、法線に合わせてふくらませる。近くで輪郭の角ばりが見えないように */
function smooth(c, a) {
  const { pos, nor, uv, M, J, W, X } = a, nv = pos.length / 3, n0 = c.lod[0], key = i => Math.round(pos[i * 3] * 5e3) + ',' + Math.round(pos[i * 3 + 1] * 5e3) + ',' + Math.round(pos[i * 3 + 2] * 5e3), avg = new Map(), kk = [];
  for (let i = 0; i < nv; i++) if (M[i * 4] === 2) { const k = kk[i] = key(i); let v = avg.get(k); if (!v) avg.set(k, v = [0, 0, 0]); for (let j = 0; j < 3; j++) v[j] += nor[i * 4 + j]; }
  const N = i => { const v = avg.get(kk[i]), l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, p = [], n = [], u = [], m = [], jj = [], w = [], mid = new Map(), out = []; let cnt = nv;
  const half = (i, j) => { const k = i < j ? i * 65536 + j : j * 65536 + i; let r = mid.get(k); if (r !== undefined) return r; mid.set(k, r = cnt++); const a_ = [0, 1, 2].map(q => pos[i * 3 + q]), b_ = [0, 1, 2].map(q => pos[j * 3 + q]), na = N(i), nb = N(j), c_ = a_.map((q, t) => (q + b_[t]) / 2), da = na.reduce((s, q, t) => s + (c_[t] - a_[t]) * q, 0), db = nb.reduce((s, q, t) => s + (c_[t] - b_[t]) * q, 0), L = Math.hypot(...a_.map((q, t) => q - b_[t])), lim = L * 0.14, same = na.reduce((s, q, t) => s + q * nb[t], 0) > 0.2 ? 1 : 0; let d = na.map((q, t) => -(da * q + db * nb[t]) / 2 * same); const l = Math.hypot(...d); if (l > lim) d = d.map(q => q * lim / l);
    for (let t = 0; t < 3; t++) p.push(c_[t] + d[t]); const v = [0, 1, 2].map(t => nor[i * 4 + t] + nor[j * 4 + t]), vl = Math.hypot(...v) || 1; n.push(...v.map(q => Math.round(q / vl * 127)), 0); u.push((uv[i * 2] + uv[j * 2]) >> 1, (uv[i * 2 + 1] + uv[j * 2 + 1]) >> 1); for (let t = 0; t < 4; t++) { m.push(M[i * 4 + t]); jj.push(J[i * 4 + t]); w.push(W[i * 4 + t]); } return r; };
  for (let t = 0; t < n0; t += 3) { const A = X[t], B = X[t + 1], C = X[t + 2]; if (M[A * 4] !== 2 || M[B * 4] !== 2 || M[C * 4] !== 2 || cnt > 40000) { out.push(A, B, C); continue; } const d = half(A, B), e = half(B, C), f = half(C, A); out.push(A, d, f, d, B, e, f, e, C, d, e, f); }
  const cat = (T, o, x) => { const r = new T(o.length + x.length); r.set(o); r.set(x, o.length); return r; }; c.lod = [out.length, ...c.lod.slice(1)];
  return { ...a, pos: cat(Float32Array, pos, p), nor: cat(Int8Array, nor, n), uv: cat(Uint16Array, uv, u), M: cat(Uint8Array, M, m), J: cat(Uint8Array, J, jj), W: cat(Uint8Array, W, w), X: cat(Uint16Array, Uint16Array.from(out), X.subarray(n0)) };
}

function robe(c, a, X, H, A) {
  const { pos, M, J, W } = a, nv = pos.length / 3, fem = !c.g, S = c.top / 1.6, cl = H[7][1], arm = i => { let s = 0; for (let k = 0; k < 4; k++) { const j = J[i * 4 + k]; if (j > 7 && j < 12 || j > 16 && j < 21) s += W[i * 4 + k]; } return s; };
  // 胴の前とうしろの高さの地図（1cm きざみ）
  const st = 0.01, x0 = -0.3, NX = 61, NY = Math.ceil(c.top / st) + 2, F = new Float32Array(NX * NY).fill(-9), B = new Float32Array(NX * NY).fill(9), torso = new Uint8Array(nv); for (let i = 0; i < nv; i++) torso[i] = (M[i * 4] === 1 || M[i * 4] === 0 && pos[i * 3 + 1] < cl + 0.13 * S) && arm(i) < 90 ? 1 : 0;
  for (let t = 0; t < X.length; t += 3) { const q = [X[t], X[t + 1], X[t + 2]]; if (!torso[q[0]] || !torso[q[1]] || !torso[q[2]]) continue; const v = q.map(i => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]), d = (v[1][0] - v[0][0]) * (v[2][1] - v[0][1]) - (v[2][0] - v[0][0]) * (v[1][1] - v[0][1]); if (Math.abs(d) < 1e-9) continue;
    const bx = v.map(p => p[0]), by = v.map(p => p[1]); for (let i = Math.max(0, Math.floor((Math.min(...bx) - x0) / st)); i <= Math.min(NX - 1, Math.ceil((Math.max(...bx) - x0) / st)); i++) for (let k = Math.max(0, Math.floor(Math.min(...by) / st)); k <= Math.min(NY - 1, Math.ceil(Math.max(...by) / st)); k++) { const x = x0 + i * st, y = k * st, u = ((x - v[0][0]) * (v[2][1] - v[0][1]) - (v[2][0] - v[0][0]) * (y - v[0][1])) / d, w = ((v[1][0] - v[0][0]) * (y - v[0][1]) - (x - v[0][0]) * (v[1][1] - v[0][1])) / d; if (u < -0.05 || w < -0.05 || u + w > 1.05) continue; const z = v[0][2] + (v[1][2] - v[0][2]) * u + (v[2][2] - v[0][2]) * w, o = k * NX + i; F[o] = Math.max(F[o], z); B[o] = Math.min(B[o], z); } }
  for (let r = 0; r < 14; r++) for (const [G, bad] of [[F, -9], [B, 9]]) { const o = G.slice(); for (let k = 0; k < NY; k++) for (let i = 0; i < NX; i++) { if (o[k * NX + i] !== bad) continue; let s = 0, n = 0; for (const [e, f] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const x = i + e, y = k + f; if (x < 0 || y < 0 || x >= NX || y >= NY) continue; const q = o[y * NX + x]; if (q !== bad) { s += q; n++; } } if (n) G[k * NX + i] = s / n; } }
  const samp = (G, x, y) => { const fx = Math.max(0, Math.min(NX - 1.001, (x - x0) / st)), fy = Math.max(0, Math.min(NY - 1.001, y / st)), i = fx | 0, k = fy | 0, u = fx - i, w = fy - k, g = (e, f) => { const q = G[(k + f) * NX + i + e]; return Math.abs(q) > 5 ? 0 : q; }; return (g(0, 0) * (1 - u) + g(1, 0) * u) * (1 - w) + (g(0, 1) * (1 - u) + g(1, 1) * u) * w; };
  // 布は、体のくぼみには落ちこまず、まわりの高い所に張る
  const front = (x, y) => { let m = -9, s = 0; for (const [e, f] of [[0, 0], [.012, 0], [-.012, 0], [0, .012], [0, -.012]]) { const q = samp(F, x + e, y + f); m = Math.max(m, q); s += q; } return m * 0.8 + s * 0.04; }, back = (x, y) => { let m = 9; for (const e of [0, .012, -.012]) m = Math.min(m, samp(B, x + e, y)); return m; };
  const near = []; for (let i = 0; i < nv; i++) if (torso[i] && M[i * 4] === 1 && pos[i * 3 + 1] > 0.05) near.push(i);
  const chest = [[3, 0, 0, 0], [255, 0, 0, 0]], skin = p => { if (p[1] > cl + 0.02 * S) return chest; let b = -1, bd = 9; for (const i of near) { const d = (pos[i * 3] - p[0]) ** 2 + (pos[i * 3 + 1] - p[1]) ** 2 + 0.6 * (pos[i * 3 + 2] - p[2]) ** 2; if (d < bd) { bd = d; b = i; } } return b < 0 ? chest : [[0, 1, 2, 3].map(k => J[b * 4 + k]), [0, 1, 2, 3].map(k => W[b * 4 + k])]; };
  // ── 衿 ──
  const obi = []; for (let i = 0; i < nv; i++) if (M[i * 4] === 6 && M[i * 4 + 2] === 6) obi.push(i); const belt = obi.length > 400 ? obi.slice(0, 287) : obi, by = belt.map(i => pos[i * 3 + 1]), oy1 = belt.length ? Math.max(...by) : cl - 0.3 * S, oy0 = belt.length ? Math.min(...by) : cl - 0.4 * S;
  if (belt.length) { // 帯を、袖ではなく胴の太さに合わせる
    let bw = 0, f0 = -9, b0 = 9; for (let i = 0; i < nv; i++) if (torso[i] && arm(i) < 12 && pos[i * 3 + 1] > oy0 && pos[i * 3 + 1] < oy1) { bw = Math.max(bw, Math.abs(pos[i * 3])); f0 = Math.max(f0, pos[i * 3 + 2]); b0 = Math.min(b0, pos[i * 3 + 2]); }
    const X1 = Math.max(...belt.map(i => Math.abs(pos[i * 3]))), Z1 = Math.max(...belt.map(i => pos[i * 3 + 2])), Z0 = Math.min(...belt.map(i => pos[i * 3 + 2])), kx = Math.min(1, (bw + 0.012) / X1), m1 = (f0 + b0) / 2, kz = Math.min(1.02, (f0 - b0 + 0.026) / (Z1 - Z0)); for (const i of belt) { const x = pos[i * 3], e = Math.abs(x) / X1; pos[i * 3] = x * kx; pos[i * 3 + 2] = m1 + (pos[i * 3 + 2] - (Z1 + Z0) / 2) * kz; }
    // 向きごとに胴の太さを測り、帯がそこから浮かないようにする
    const NA = 48, rad = new Float32Array(NA).fill(0); for (let i = 0; i < nv; i++) if (torso[i] && arm(i) < 8 && Math.abs(pos[i * 3]) < bw + 0.002 && pos[i * 3 + 1] > oy0 - 0.02 && pos[i * 3 + 1] < oy1 + 0.02) { const x = pos[i * 3], z = pos[i * 3 + 2] - m1, k = (Math.atan2(x, z) / 6.28318 + 1) * NA, r = Math.hypot(x, z); for (const e of [0, 1]) { const q = (Math.floor(k) + e) % NA; rad[q] = Math.max(rad[q], r); } }
    for (let t = 0; t < 4; t++) { const o = rad.slice(); for (let k = 0; k < NA; k++) { const l = o[(k + NA - 1) % NA], r = o[(k + 1) % NA]; rad[k] = o[k] ? Math.max(o[k], ((l || o[k]) + (r || o[k])) / 2) : Math.max(l, r); } }
    for (const i of belt) { const x = pos[i * 3], z = pos[i * 3 + 2] - m1, r = Math.hypot(x, z), k = (Math.atan2(x, z) / 6.28318 + 1) * NA, a_ = Math.floor(k) % NA, f = k - Math.floor(k), R = rad[a_] * (1 - f) + rad[(a_ + 1) % NA] * f; if (R > 0.05 && r > R + 0.014) { const g = (R + 0.014) / r; pos[i * 3] = x * g; pos[i * 3 + 2] = m1 + z * g; } } }
  const yc = cl - (fem ? 0.035 : 0.05) * S, ys = cl + 0.098 * S; let hw = 0.055 * S, zb = -0.02; { const q = []; for (let i = 0; i < nv; i++) if (M[i * 4] === 0 && Math.abs(pos[i * 3 + 1] - ys - 0.012) < 0.014 && pos[i * 3 + 2] < 0.05) q.push(i); if (q.length) { hw = Math.min(0.085 * S, Math.max(...q.map(i => Math.abs(pos[i * 3])))); zb = Math.min(...q.map(i => pos[i * 3 + 2])); } } hw += 0.006;
  const wd = (fem ? 0.047 : 0.043) * S, gap = fem ? 0.034 : 0.006, zs = zb + 0.05, yo = oy1 - 0.02;
  const line = (sg, t) => { // 衿の内がわのふち。t: 0 うなじ → 0.34 首の横 → 1 帯の中
    if (t < 0.34) { const q = t / 0.34, an = Math.PI - q * Math.PI * 0.5; return [sg * Math.sin(an) * hw, ys - (fem ? 0.022 : 0.004) * S * (1 - q) ** 2, zs + Math.cos(an) * (zs - zb + gap), 1]; }
    const q = (t - 0.34) / 0.66, y = lerp(ys, yo, q), k = (ys - y) / (ys - yc), x = hw * (1 - k) * (1 + 0.16 * Math.sin(Math.min(1, k) * Math.PI)); return [sg * Math.max(x, -0.085 * S), y, 0, 0]; };
  const tc = 0.34 + 0.66 * (ys - yc) / (ys - yo), band = (sg, off, inn, w, th, code, end = 1) => A.sheet(34, 6, (u, v) => { u *= end; const L = line(sg, u), e = 0.008, P = line(sg, Math.min(1, u + e)), Q = line(sg, Math.max(0, u - e)), PR = [[0, -0.004], [0, .75], [.12, 1], [.5, 1.06], [.88, 1], [1, .7], [1, -0.004]][Math.round(v * 6)], s = PR[0] * w - inn, h = off + th * PR[1], bl = ss(0.30, 0.44, u);
    const rx = L[0], rz = u < 0.34 ? L[2] - zs : 0, rl = Math.hypot(rx, rz) || 1, dn = 0.80, A1 = [L[0] + rx / rl * (s * 0.62 + h), L[1] - s * dn + h * 0.4, (u < 0.34 ? L[2] : zs) + rz / rl * (s * 0.62 + h)]; // 首のまわり: 外へひらいて下がる
    let tx = P[0] - Q[0], ty = P[1] - Q[1]; const l = Math.hypot(tx, ty) || 1, nx = sg * -ty / l, ny = sg * tx / l, x = L[0] + nx * s, y = L[1] + ny * s, z = front(x, y) + h; if (bl <= 0) return A1; if (bl >= 1) return [x, y, z]; return [lerp(A1[0], x, bl), lerp(A1[1], y, bl), Math.max(lerp(A1[2], z, bl), bl > 0.5 ? z - 0.004 : -9)]; }, code, (u, v) => [v * w, u * 0.7], skin, sg < 0);
  // 前身ごろ: 体に描いてあった古い胸元を、布でおおう
  const panel = (sg, off) => A.sheet(22, 9, (u, v) => { const L = line(sg, 0.40 + 0.60 * u), x = L[0] + sg * lerp(0.012, (0.075 + 0.07 * ss(0, 0.45, u)) * S, v), y = L[1] - 0.03 * v * (1 - u); return [x, y, front(x, y) + lerp(off, 0.0008, v ** 4)]; }, 8, null, skin, sg < 0);
  panel(-1, 0.003); band(-1, 0.001, 0.012, 0.02, 0.002, 9, tc + 0.03); band(-1, 0.007, 0, wd, 0.0035, 8, tc + 0.26); band(1, 0.0105, 0.012, 0.016, 0.0015, 9, tc + 0.015); panel(1, 0.0115); band(1, 0.014, 0, wd, 0.0055, 8);
  // 前の重ね（上前）: 帯の下から裾まで、右前に布の厚みのあるふちが出る
  { const y1 = oy0 + 0.02, y0 = 0.075 * S, E = 0.075 * S; A.sheet(30, 7, (u, v) => { const y = lerp(y1, y0, u), s = [0, 0, .015, .06, .2, .45, .75, 1][Math.round(v * 7)], h = [-0.004, .006, .0105, .011, .0105, .007, .003, -.001][Math.round(v * 7)], x = -E - 0.02 * u + s * 0.2 * S; return [x, y, front(x, y) + h + 0.002]; }, 8, null, skin, false); }
  if (!belt.length) return null;
  // ── 帯まわり ──
  const zc = (Math.max(...belt.map(i => pos[i * 3 + 2])) + Math.min(...belt.map(i => pos[i * 3 + 2]))) / 2, bins = new Float32Array(48); for (const i of belt) { const k = Math.round((Math.atan2(pos[i * 3], pos[i * 3 + 2] - zc) / 6.28318 + 1) * 48) % 48; bins[k] = Math.max(bins[k], Math.hypot(pos[i * 3], pos[i * 3 + 2] - zc)); } for (let r = 0; r < 4; r++) for (let k = 0; k < 48; k++) if (!bins[k]) bins[k] = (bins[(k + 1) % 48] + bins[(k + 47) % 48]) / 2; for (let r = 0; r < 2; r++) { const o = bins.slice(); for (let k = 0; k < 48; k++) bins[k] = Math.max(o[k], (o[(k + 1) % 48] + o[(k + 47) % 48] + o[k] * 2) / 4); }
  const rad = t => { const f = ((t % 1) + 1) % 1 * 48, i = f | 0, u = f - i; return bins[i % 48] * (1 - u) + bins[(i + 1) % 48] * u; }, WB = [[1, 2, 0, 0], [153, 102, 0, 0]], hip = () => WB;
  const ring = (y, h, prof, code, wig = 0) => A.sheet(48, prof.length - 1, (u, v) => { const q = prof[Math.round(v * (prof.length - 1))], a = u * 6.28318, r = rad(u) + q[0]; return [Math.sin(a) * r, y + q[1] * h + wig * Math.cos(a), zc + Math.cos(a) * r]; }, code, (u, v) => [u * 0.95, v * 0.1], hip, true), bz = zc - rad(0.5);
  if (fem) {
    const my = (oy0 + oy1) / 2; ring(my, 0.006 * S, [[-.008, -1.3], [-.001, -1], [.003, 0], [-.001, 1], [-.008, 1.3]], 11); // 帯締め
    A.sheet(8, 6, (u, v) => { const a = (u - .5) * 3.1416, b = v * 6.28318, r = 0.011 * S * Math.cos(a) + .001; return [(u - .5) * 0.052 * S, my + Math.sin(b) * r, zc + rad(0) + 0.008 + Math.cos(b) * r * .8]; }, 11, null, hip, false); // 結び目
    ring(oy1 - 0.004, 0.016 * S, [[-.03, .1], [-.022, .9], [-.012, .9], [-.007, .2], [-.012, -.6]], 11, 0.005); // 帯揚げ
    ring(oy0, 0.055 * S, [[-.004, .3], [.003, 0], [.007, -.5], [.007, -.86], [.002, -1], [-.012, -.96]], 8); // おはしょり
    const w = 0.15 * S, h0 = oy0 + 0.005, h1 = oy1 + 0.045 * S, dp = 0.062 * S, box = (W2, Y0, Y1, D, z, code) => A.sheet(12, 12, (u, v) => { const p = Math.sin((u - .5) * Math.PI) , q = Math.sin((v - .5) * Math.PI), e = Math.sqrt(Math.max(0, 1 - p ** 6)) * Math.sqrt(Math.max(0, 1 - q ** 8)); return [p * W2 * (1 + 0.05 * q), lerp(Y0, Y1, (q + 1) / 2), z + 0.012 - (D + 0.012) * e * (1 + 0.12 * q)]; }, code, (u, v) => [u * .3 + .02, v * .3], hip, true);
    box(w * 0.94, h0 - 0.062 * S, h0 + 0.05, 0.018, bz, 10); box(w, h0, h1, dp, bz, 10);
    A.sheet(14, 4, (u, v) => { const x = (u - .5) * 2 * w * 1.02, b = v * 6.28318, d = (dp + .012) * Math.sqrt(Math.max(0, 1 - Math.abs(x / w / 1.02) ** 6)); return [x, my + Math.sin(b) * .006, bz - d + Math.cos(b) * .005]; }, 11, null, hip, true);
  } else { // 貝の口
    const y = (oy0 + oy1) / 2 + 0.012, sl = (cx, cy, l, w, an, z) => A.sheet(6, 6, (u, v) => { const p = Math.sin((u - .5) * Math.PI), q = Math.sin((v - .5) * Math.PI), e = Math.sqrt(Math.max(0, 1 - p ** 8)) * Math.sqrt(Math.max(0, 1 - q ** 8)), a = p * l, b = q * w; return [cx + a * Math.cos(an) - b * Math.sin(an), cy + a * Math.sin(an) + b * Math.cos(an), z + .008 - .02 * e]; }, 10, (u, v) => [u * .1, v * .1], hip, true); sl(0.01, y - .004, .055 * S, .036 * S, .1, bz); sl(-.02, y + .034, .024 * S, .042 * S, -.62, bz - .008); sl(.032, y + .022, .022 * S, .034 * S, .55, bz - .005);
  }
  // ── たもと ──
  const HG = c.id === 'monA' ? 0.33 : c.id === 'kimD' ? 0.33 : fem ? 0.25 : c.id === 'kimK' ? 0.17 : 0.2;
  for (const sg of [1, -1]) { const o = sg > 0 ? 7 : 16, E = H[o + 2], Wr = H[o + 3], ax = unit([Wr[0] - E[0], Wr[1] - E[1], Wr[2] - E[2]]), L = Math.hypot(Wr[0] - E[0], Wr[1] - E[1], Wr[2] - E[2]), lat = unit(cross(ax, [0, -1, 0]));
    for (const f of [1, -1]) A.sheet(9, 9, (u, v) => { const s = lerp(-0.12, 1.02, u) * L, cor = Math.sqrt(Math.max(0, 1 - Math.max(0, (u - .72) / .28) ** 2 * .75)) * (0.72 + 0.28 * ss(0, .3, u)), th = 0.017 * Math.sqrt(Math.max(0, 1 - (2 * v - 1) ** 4)) * Math.sqrt(Math.max(0.05, 1 - (2 * u - 1) ** 10)) + (v < .2 ? .012 : 0); const p = [0, 1, 2].map(k => E[k] + ax[k] * s + lat[k] * f * th); p[1] -= 0.012; p.push(Math.round(Math.min(HANG, v * HG * S * cor) / HANG * 255)); p.n = 1; return p; }, 12, (u, v) => [u * L * 1.1 + (sg > 0 ? 0 : .4), v * HG], p => [[o + 2, 0, 0, 0], [255, 0, 0, 0]], f * sg > 0);
    const n1 = A.n - 200; for (let i = 0; i < 200; i++) { const f = i < 100 ? 1 : -1, q = (n1 + i - A.n) * 3 + A.nr.length; for (let k = 0; k < 3; k++) A.nr[q + k] = lat[k] * f; } }
  // もとの服についていた、細いひも（小さなひとかたまり）と、丸い帯まくらは使わない
  const up = new Int32Array(nv).map((_, i) => i), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, key = new Map(); for (let i = 0; i < nv; i++) if (M[i * 4] === 1) { const k = [0, 1, 2].map(q => Math.round(pos[i * 3 + q] * 2000)).join(), o = key.get(k); if (o === undefined) key.set(k, i); else up[find(i)] = find(o); } for (let t = 0; t < X.length; t += 3) if (M[X[t] * 4] === 1) { up[find(X[t])] = find(X[t + 1]); up[find(X[t + 1])] = find(X[t + 2]); }
  const box = new Map(); for (let i = 0; i < nv; i++) if (M[i * 4] === 1) { const r = find(i), b = box.get(r) || box.set(r, [0, 9, -9, 0]).get(r); b[0]++; b[1] = Math.min(b[1], pos[i * 3 + 1]); b[2] = Math.max(b[2], pos[i * 3 + 1]); b[3] = Math.max(b[3], Math.abs(pos[i * 3])); }
  if (globalThis.KIMDBG) console.log(c.id, [...box.values()].map(b => b.map(q => +q.toFixed(2)).join('/')).join('  ')); const bad = new Uint8Array(nv); for (let i = 0; i < nv; i++) if (M[i * 4] === 1) { const b = box.get(find(i)); if (b[0] < 800 && b[1] > 0.4 && b[2] < cl) bad[i] = 1; } if (c.hat === 'knot') { for (let i = 0; i < nv; i++) if (M[i * 4] === 6 && M[i * 4 + 2] === 4) bad[i] = 1; topknot(c, A, S); }
  if (obi.length > 400) for (const i of obi.slice(287)) bad[i] = 1; return i => bad[i] === 1;
}

/** 男まげ: 元結でしばり、前へ折った髪の束 */
function topknot(c, A, S) {
  const [cy, cz] = hairAxis(c), P = [[-0.052, .096], [-0.050, .115], [-0.046, .134], [-0.030, .150], [-0.006, .151], [.018, .142], [.034, .131]], R0 = [.019, .0125, .0125, .0165, .0175, .015, .003], HW = [[5, 0, 0, 0], [255, 0, 0, 0]], smp = (L, t) => { const f = Math.min(L.length - 1.001, t * (L.length - 1)), i = f | 0, u = f - i, g = k => L[Math.max(0, Math.min(L.length - 1, k))], h = (a, b, d, e) => b + .5 * u * (d - a + u * (2 * a - 5 * b + 4 * d - e + u * (3 * (b - d) + e - a))); return Array.isArray(L[0]) ? [0, 1].map(k => h(g(i - 1)[k], g(i)[k], g(i + 1)[k], g(i + 2)[k])) : h(g(i - 1), g(i), g(i + 1), g(i + 2)); };
  const tube = (t0, t1, n, k, code, m) => A.sheet(n, 30, (u, v) => { const t = lerp(t0, t1, u), p = smp(P, t), q = smp(P, Math.min(1, t + .02)), o = smp(P, Math.max(0, t - .02)), l = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1, nz = -(q[1] - o[1]) / l, ny = (q[0] - o[0]) / l, a = v * 6.28318, r = (smp(R0, t) + k) * S * (1 + .05 * Math.sin(a * 9)); return [Math.cos(a) * r * 1.12, cy + p[1] * S + Math.sin(a) * r * ny, cz + p[0] * S + Math.sin(a) * r * nz, m]; }, code, (u, v) => [v * .1, u * .1], () => HW, k === 0);
  tube(0, 1, 30, 0, 13, 45); tube(.17, .31, 5, .0016, 9, 0);
}

/** 髪の面から、細い毛を一本ずつのばす。生えぎわ・えりあし・輪郭のほつれになる */
function strands(c, a, X, A, R) {
  const { pos, nor, M, J, W } = a, T = [], cum = []; let s = 0; for (let t = 0; t < X.length; t += 3) { if (M[X[t] * 4] !== 2) continue; const p = [0, 1, 2].map(k => [0, 1, 2].map(q => pos[X[t + k] * 3 + q])), ar = len(cross([p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]])); if (ar > 0.004) continue; s += Math.sqrt(ar) * 0.3 + ar * 60; T.push(t); cum.push(s); }
  if (!T.length) return; const [cy, cz, an] = hairAxis(c), D = [0, Math.cos(an), -Math.sin(an)], N = 1300, NE = 900, afro = /afro/.test(c.hair), up = an > 1 || c.hat === 'knot', short = /short|_02/.test(c.hair);
  // 生えぎわ: 肌のすぐ近くにある髪の面だけを集めておく
  const uv = a.uv, cell = new Set(), ck = (x, y, z) => Math.round(x * 90) + ',' + Math.round(y * 90) + ',' + Math.round(z * 90), T2 = [], cum2 = []; let s2 = 0; for (let i = 0; i < M.length / 4; i++) if (M[i * 4] === 0 && pos[i * 3 + 1] > cy - 0.16) for (const e of [-1, 0, 1]) for (const g of [-1, 0, 1]) cell.add(ck(pos[i * 3] + e * 0.006, pos[i * 3 + 1] + g * 0.006, pos[i * 3 + 2]));
  T.forEach((t, i) => { const p = [0, 1, 2].map(k => (pos[X[t] * 3 + k] + pos[X[t + 1] * 3 + k] + pos[X[t + 2] * 3 + k]) / 3); if (p[2] < cz - 0.06 && p[1] > cy - 0.05 || !cell.has(ck(...p))) return; s2 += cum[i] - (i ? cum[i - 1] : 0); T2.push(t); cum2.push(s2); });
  for (let q = 0; q < N + (T2.length ? NE : 0); q++) {
    const root = q >= N, TT = root ? T2 : T, cum_ = root ? cum2 : cum, r = R() * (root ? s2 : s); let lo = 0, hi = cum_.length - 1; while (lo < hi) { const m = lo + hi >> 1; if (cum_[m] < r) lo = m + 1; else hi = m; } const t = TT[lo]; let u = R(), v = R(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const I = [X[t], X[t + 1], X[t + 2]], w = [1 - u - v, u, v], P = [0, 1, 2].map(k => w[0] * pos[I[0] * 3 + k] + w[1] * pos[I[1] * 3 + k] + w[2] * pos[I[2] * 3 + k]); let n = unit([0, 1, 2].map(k => w[0] * nor[I[0] * 4 + k] + w[1] * nor[I[1] * 4 + k] + w[2] * nor[I[2] * 4 + k])); const o = [P[0], P[1] - cy, P[2] - cz]; if (o[0] * n[0] + o[1] * n[1] + o[2] * n[2] < 0) n = n.map(k => -k);
    const dn = D[0] * n[0] + D[1] * n[1] + D[2] * n[2]; let f = unit([-(D[0] - n[0] * dn), -(D[1] - n[1] * dn), -(D[2] - n[2] * dn)]); if (up !== (root && R() < 0.6)) f = f.map(k => -k); if (root) { const g = cross(n, f), w = (R() - 0.5) * 1.1; f = unit(f.map((k, i) => k + g[i] * w)); } if (!root && P[2] - cz > 0.045 && P[1] < cy + 0.045 && !up) continue; // 顔の前には垂らさない
    const L = root ? (0.004 + 0.009 * R() * R()) * c.top / 1.6 : (0.35 + 0.65 * Math.min(1, Math.hypot(...[0, 1, 2].map(k => D[k] - n[k] * dn)) * 1.4)) * (afro ? 0.012 : short && !up ? 0.007 + 0.012 * R() : 0.02 + 0.03 * R() * R()) * c.top / 1.6, tn = Math.min(1, Math.max(0, (Math.sqrt(Math.max(0, 1 - dn * dn)) - 0.25) * 1.7)), lift = root ? 0.05 + 0.1 * R() : afro ? 0.8 : (up ? 0.02 + 0.12 * R() ** 5 : 0.06 + 0.16 * R() ** 4) * tn, sd = cross(n, f), wv = (R() - .5) * 0.5, wi = root ? 0.00008 + 0.00007 * R() : 0.0001 + 0.00011 * R(), U = (w[0] * uv[I[0] * 2] + w[1] * uv[I[1] * 2] + w[2] * uv[I[2] * 2]) / 65535, V = (w[0] * uv[I[0] * 2 + 1] + w[1] * uv[I[1] * 2 + 1] + w[2] * uv[I[2] * 2 + 1]) / 65535, ti = 40 + R() * 110 | 0, W4 = [[0, 1, 2, 3].map(k => J[I[0] * 4 + k]), [0, 1, 2, 3].map(k => W[I[0] * 4 + k])], b = A.n;
    for (let k = 0; k <= 3; k++) { const e = k / 3, l = L * e, h = (root ? 0.0005 : 0.0012) + l * lift * (0.4 + e * 0.6) - (afro ? 0 : l * l * 4 * 0.5), x = [0, 1, 2].map(g => P[g] + f[g] * l + n[g] * h + sd[g] * wv * l * e), y = wi * (k === 0 ? 0.55 : 1 - e * 0.85); for (const g of k < 3 ? [-1, 1] : [0]) { A.v([x[0] + sd[0] * y * g, x[1] + sd[1] * y * g, x[2] + sd[2] * y * g], n, U, V, 14, ti, W4); A.m[A.m.length - 3] = M[I[0] * 4 + 1]; } }
    A.i.push(b, b + 1, b + 2, b + 2, b + 1, b + 3, b + 2, b + 3, b + 4, b + 4, b + 3, b + 5, b + 4, b + 5, b + 6);
  }
}
