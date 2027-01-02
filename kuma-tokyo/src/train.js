// 電車の車両。寸法・色・顔は rolling.js の表から作る（床が y=0、前後が z、車体の中心が原点）。
// 近くは中まで作った形、遠くは同じ絵を張った簡単な形。どちらも同じ絵を使うので、切り替わっても色や窓の場所が変わらない
import * as THREE from 'three';
import { GeoBuilder, FineBuilder, textCanvas, canvasTex, FONT } from './gfx.js';
import { patched } from './surface.js';
import { rollOf, sideCanvas, faceCanvas, SY0, SYH, FY0, FYH, hex } from './rolling.js';
export { rollOf, seatZ } from './rolling.js';

const PI = Math.PI, POLE = 0xd8dbdd, DK = 0x2a2c2e;
const vOf = (S, y) => (y - SY0) / SYH(S.H) / 1.02;
/** 外を向いた面に、横の絵を当てる。ほかの面は、絵の上の端の白い所 */
function skinUV(b, S) { const hw = S.W / 2; for (let i = 0; i < b.n; i++) { const x = b.pos[i * 3], y = b.pos[i * 3 + 1], z = b.pos[i * 3 + 2], nx = b.nor[i * 3]; if (nx * Math.sign(x) > 0.5 && Math.abs(x) > hw - 0.012 && y < S.H - 0.07) { b.uv[i * 2] = 0.5 - Math.sign(x) * z / S.L; b.uv[i * 2 + 1] = vOf(S, y); b.col[i * 3] = b.col[i * 3 + 1] = b.col[i * 3 + 2] = 1; } else { b.uv[i * 2] = 0.5; b.uv[i * 2 + 1] = 0.995; } } return b; }
function roof(b, S, n) { const { W, H, L } = S, hw = W / 2, rs = n; for (let i = 0; i < rs; i++) { const p = a => [Math.cos(a) * hw, H - 0.1 + Math.sin(a) * 0.36], A = p(PI * i / rs), B = p(PI * (i + 1) / rs); b.box(Math.hypot(A[0] - B[0], A[1] - B[1]) + 0.02, 0.03, L, (A[0] + B[0]) / 2, (A[1] + B[1]) / 2, 0, S.roof, 0, 0, Math.atan2(B[1] - A[1], B[0] - A[0])); } }
const bogies = S => [-1, 1].map(e => e * (S.L / 2 - 2.55));

/** 車体を材質ごとに分けて返す */
export function trainParts(S) {
  const st = new GeoBuilder(true), inn = new GeoBuilder(), fi = new FineBuilder(false, 0.018), gl = new GeoBuilder(), la = new GeoBuilder(), ad = new GeoBuilder(true), sc = new GeoBuilder(true), gang = [new GeoBuilder(), new GeoBuilder()], { L, W, H, D, dw, segs, wins, h0, h1, doorH } = S, hw = W / 2, WALL = S.wall, IN = hw - 0.065;
  const card = (B, r, x, y, z, w, h, nx, nz) => { const c = nz, s = -nx, p = (a, q) => [x + c * a * w / 2, y + q * h / 2, z + s * a * w / 2]; B.quad(p(-1, -1), p(1, -1), p(1, 1), p(-1, 1), 0xffffff, r); }; // (nx,nz) を向く板
  // 床: 通路の色と、扉のまわり
  inn.box(W - 0.1, 0.08, L - 0.1, 0, -0.04, 0, S.floor); st.box(W - 0.02, 0.2, L, 0, -0.2, 0, 0x6b6f71); for (const s of [-1, 1]) inn.box(0.02, 0.006, L - 0.4, s * 0.5, 0.003, 0, 0x5a5b5c);
  for (const d of D) { inn.box(W - 0.5, 0.006, dw + 0.5, 0, 0.0035, d, 0xa49d92); }
  // 天井: 中央の送風の溝、明かり、広告のつり下げ
  inn.box(W - 0.12, 0.05, L - 0.12, 0, H - 0.12, 0, 0xf4f3ee); inn.box(0.34, 0.03, L - 0.3, 0, H - 0.155, 0, 0xdcdbd5); for (let z = -L / 2 + 0.3; z < L / 2 - 0.2; z += 0.14) inn.box(0.26, 0.012, 0.03, 0, H - 0.176, z, 0x6e6f6c);
  for (const s of [-1, 1]) { la.box(0.17, 0.03, L - 1.0, s * 0.66, H - 0.155, 0, 0xffffff); for (const q of [-1, 1]) inn.box(0.02, 0.045, L - 1.0, s * 0.66 + q * 0.1, H - 0.16, 0, 0xc9c8c2); }
  roof(st, S, 11); for (const s of [-1, 1]) st.box(0.05, 0.05, L, s * (hw - 0.02), H - 0.07, 0, S.roof); // 雨どい
  // 屋根の冷房、床下の機器
  for (const z of L > 17 ? [0] : [-3.6, 3.6]) { const l = L > 17 ? 4.6 : 2.6; st.box(1.75, 0.34, l, 0, H + 0.36, z, 0x9ea2a4); for (const e of [-1, 1]) { st.box(1.5, 0.05, 0.05, 0, H + 0.55, z + e * l * 0.46, 0x74787a); for (const q of [-0.42, 0.42]) { st.cyl(0.3, 0.3, 0.04, q, H + 0.545, z + e * l * 0.24, 0x4c5052, 20); st.cyl(0.07, 0.07, 0.06, q, H + 0.55, z + e * l * 0.24, 0x8a8e90, 10); } } for (let k = -6; k <= 6; k++) for (const s of [-1, 1]) st.box(0.02, 0.2, l / 16, s * 0.88, H + 0.36, z + k * l / 14, 0x5c6062); }
  const under = B => { for (const z of bogies(S)) { B.box(1.7, 0.2, 0.5, 0, -0.5, z, 0x1f2022); B.cyl(0.24, 0.26, 0.2, -0.72, -0.36, z, 0x17181a, 16); B.cyl(0.24, 0.26, 0.2, 0.72, -0.36, z, 0x17181a, 16); for (const s of [-1, 1]) { B.box(0.13, 0.2, 2.5, s * 0.98, -0.6, z, 0x2c2e30); B.box(0.13, 0.13, 0.9, s * 0.98, -0.73, z, 0x2c2e30); for (const d of [-1.02, 1.02]) { B.cyl(0.41, 0.41, 0.12, s * 0.56, -0.68, z + d, 0x55565a, 24, 0, 0, PI / 2); B.cyl(0.45, 0.45, 0.03, s * 0.49, -0.68, z + d, 0x6b6c70, 24, 0, 0, PI / 2); B.box(0.17, 0.3, 0.3, s * 0.98, -0.68, z + d, 0x26282a); B.cyl(0.1, 0.1, 0.05, s * 1.08, -0.68, z + d, 0x3d4043, 14, 0, 0, PI / 2); B.cyl(0.06, 0.06, 0.22, s * 0.98, -0.47, z + d, 0x4c4f52, 10); B.box(0.08, 0.26, 0.09, s * 0.6, -0.62, z + d - Math.sign(d) * 0.47, 0x3a2f28); } if (S.rail3) B.box(0.3, 0.05, 0.3, s * 1.25, -0.9, z, 0x5b4a3a); } }
    const a = L / 2 - 4.5; for (const [z, l, w, h, c] of [[-a * 0.62, 1.9, 0.8, 0.5, 0x4a4d4f], [-a * 0.05, 2.2, 0.85, 0.52, 0x55585a], [a * 0.55, 1.2, 0.7, 0.46, 0x3f4244], [a * 0.92, 0.7, 0.6, 0.4, 0x5b5e60]]) for (const s of [-1, 1]) { B.box(w * 0.8, h, l, s * (hw - 0.55), -0.32 - h / 2, z, c); for (let k = 0; k < 5; k++) B.box(0.015, h * 0.6, l * 0.1, s * (hw - 0.55 + w * 0.4), -0.32 - h / 2, z + (k - 2) * l * 0.17, 0x2f3234); B.box(0.02, 0.04, 0.12, s * (hw - 0.54 + w * 0.4), -0.32 - h * 0.85, z + l * 0.4, 0xb9b04a); }
    B.cyl(0.17, 0.17, 1.6, 0.1, -0.52, a * 0.2, 0x33363a, 16, PI / 2); };
  under(inn);
  // 横の壁: 腰板・窓の柱・幕板。扉と窓のところは抜く
  const wall = (s, y0, y1, a, b2) => { if (b2 - a < 0.01 || y1 - y0 < 0.01) return; st.box(0.05, y1 - y0, b2 - a, s * (hw - 0.025), (y0 + y1) / 2, (a + b2) / 2, 0xc9cccb); inn.box(0.02, y1 - y0, b2 - a, s * IN, (y0 + y1) / 2, (a + b2) / 2, WALL); }, top = H - 0.08;
  for (const s of [-1, 1]) {
    for (const [a, b] of segs) { const c = (a + b) / 2, l = b - a, w = wins.find(q => q[0] > a && q[1] < b); st.box(0.05, h0 - SY0, l, s * (hw - 0.025), (h0 + SY0) / 2, c, 0xc9cccb); inn.box(0.02, h0, l, s * IN, h0 / 2, c, WALL); wall(s, h1, top, a, b);
      if (!w) { wall(s, h0, h1, a, b); continue; } wall(s, h0, h1, a, w[0]); wall(s, h0, h1, w[1], b); const ww = w[1] - w[0], wc = (w[0] + w[1]) / 2, hh = h1 - h0, hy = (h0 + h1) / 2;
      gl.box(0.012, hh, ww, s * (hw - 0.02), hy, wc, 0x9fb4b4); if (w[2]) { st.box(0.05, hh, 0.055, s * (hw - 0.03), hy, wc, DK); inn.box(0.03, 0.04, ww / 2, s * (hw - 0.05), h0 + hh * 0.62, wc + ww / 4, 0xb9bcbd); } for (const e of [-1, 1]) { inn.box(0.05, hh, 0.03, s * (hw - 0.07), hy, wc + e * ww / 2, 0xc4c6c5); inn.box(0.05, 0.03, ww + 0.06, s * (hw - 0.07), hy + e * hh / 2, wc, 0xc4c6c5); }
      inn.box(0.06, 0.05, ww - 0.04, s * (hw - 0.09), h1 - 0.05, wc, 0xe6e3da); // 日よけの巻き取り
    }
    // いす: 一人ずつのへこみ、けこみ、仕切り、握り棒、荷物だな、つり革
    S.seats.forEach((q, qi) => { const w = q.l, c = q.z, u = w / q.n, pr = qi === 0 && s > 0 || qi === S.seats.length - 1 && s < 0, col = pr ? S.pri : S.seat, sx = s * (hw - 0.31);
      for (let k = 0; k < q.n; k++) { const z = c + (k - (q.n - 1) / 2) * u; fi.box(0.44, 0.1, u - 0.012, sx, 0.4, z, col, 0, 0, s * 0.06); fi.box(0.075, 0.44, u - 0.012, s * (hw - 0.135), 0.68, z, col, 0, 0, s * -0.12); }
      inn.box(0.36, 0.05, w, s * (hw - 0.26), 0.33, c, 0x8a8c8c); inn.box(0.03, 0.3, w, s * (hw - 0.44), 0.16, c, 0x9b9d9c); for (let k = 0; k < Math.round(w / 0.09); k++) inn.box(0.008, 0.07, 0.05, s * (hw - 0.458), 0.22, c - w / 2 + 0.05 + k * 0.09, 0x5b5d5d); // 暖房の口
      for (const e of [-1, 1]) { const z = c + e * (w / 2 + 0.05), end = Math.abs(z) > L / 2 - 0.3; if (end) continue; fi.box(0.46, 0.92, 0.03, s * (hw - 0.31), 0.72, z, S.endc); gl.box(0.4, 0.42, 0.012, s * (hw - 0.31), 1.36, z, 0xb9cccc); fi.cyl(0.017, 0.017, H - 0.15, s * (hw - 0.56), (H - 0.15) / 2, z, POLE); fi.cyl(0.013, 0.013, 0.44, s * (hw - 0.34), 1.59, z, POLE, 8, 0, 0, PI / 2); }
      if (q.n > 4) for (const e of q.n > 6 ? [-1, 1] : [0]) { const z = c + e * u * 1.5; fi.cyl(0.016, 0.016, 1.2, s * (hw - 0.62), 1.0, z, pr ? 0xe8c23a : POLE); fi.cyl(0.016, 0.016, 0.72, s * (hw - 0.57), 1.93, z, pr ? 0xe8c23a : POLE, 8, 0, 0, s * -0.18); fi.cyl(0.016, 0.016, 0.24, s * (hw - 0.55), 0.38, z, pr ? 0xe8c23a : POLE, 8, 0, 0, s * 0.62); }
      fi.cyl(0.014, 0.014, w + 0.1, s * (hw - 0.5), 1.97, c, POLE, 8, PI / 2); for (let k = 0; k < 4; k++) fi.cyl(0.008, 0.008, w, s * (hw - 0.14 - k * 0.075), 1.82 + k * 0.006, c, POLE, 6, PI / 2); for (const e of [-0.48, 0, 0.48]) fi.box(0.36, 0.03, 0.02, s * (hw - 0.24), 1.83, c + e * w, 0xb9bcbd);
      const m = Math.max(2, Math.round(w / 0.36)); for (let k = 0; k < m; k++) { const z = c - w / 2 + (k + 0.5) * w / m, x = s * (hw - 0.5), y = k % 3 === 1 ? 1.62 : 1.7; inn.box(0.02, 1.95 - y, 0.008, x, (1.95 + y) / 2, z, pr ? 0xe8b23a : 0xd9d6cc); inn.box(0.026, 0.05, 0.03, x, y + 0.03, z, 0x8a8c8c); const t = new THREE.TorusGeometry(0.056, 0.009, 4, S.roundStrap ? 14 : 3); inn.add(t, inn.mat(x, y - 0.045, z, 0, PI / 2, PI / 2), pr ? 0xf0c23a : 0xf4f2ea); }
      const n = Math.max(1, Math.round(w / 0.8)); for (let k = 0; k < n; k++) { const i = (k + qi * 2 + (s > 0 ? 3 : 0)) % 8; card(ad, [i % 4 / 4, 1 - (i < 4 ? 308 : 488) / 1024, (i % 4 + 1) / 4, 1 - (i < 4 ? 128 : 308) / 1024], s * (IN - 0.014), (h1 + top) / 2 + 0.015, c - w / 2 + (k + 0.5) * w / n, 0.62, Math.min(0.42, top - h1 - 0.05), -s, 0); } // 窓の上の広告
      if (pr) card(ad, [0.25, 1 - 552 / 1024, 0.625, 1 - 488 / 1024], s * (IN - 0.016), h1 + 0.035, c, 0.6, 0.1, -s, 0);
    });
    for (const d of D) { // 扉の上: 案内の画面、路線図、握り手、足もとの黄色
      st.box(0.05, top - doorH, dw, s * (hw - 0.025), (top + doorH) / 2, d, 0xc9cccb); inn.box(0.13, top - doorH + 0.02, dw + 0.12, s * (hw - 0.11), (top + doorH) / 2, d, 0xf1f0eb, 0, 0, 0); inn.box(0.24, 0.012, dw, s * (hw - 0.14), 0.006, d, 0xe0b41c); for (let k = 0; k < 9; k++) inn.box(0.2, 0.004, 0.02, s * (hw - 0.14), 0.013, d + (k - 4) * dw / 9, 0xb8921a); inn.box(0.05, 0.03, dw, s * (hw - 0.03), -0.015, d, 0x4b4e50);
      const y = (top + doorH) / 2 + 0.03, x = s * (hw - 0.178), hh = Math.min(0.235, top - doorH - 0.12); inn.box(0.02, hh + 0.04, dw - 0.18, x + s * 0.004, y, d, 0x17191b);
      if (S.lcd > 1) for (const e of [-1, 1]) card(sc, e * s > 0 ? [0, 0.27, 0.41, 1] : [0.415, 0.27, 0.825, 1], x - s * 0.009, y, d + e * (dw / 4 - 0.035), hh * 1.72, hh, -s, 0);
      card(ad, [0, 1 - 126 / 1024, 1, 1], s * (hw - 0.177), doorH + 0.035, d, dw - 0.06, 0.08, -s, 0);
      for (const e of [-1, 1]) { fi.cyl(0.013, 0.013, 0.9, s * (hw - 0.12), 1.2, d + e * (dw / 2 + 0.07), POLE); inn.box(0.05, 0.12, 0.09, s * (hw - 0.1), 1.62, d + e * (dw / 2 + 0.17), e > 0 ? 0xd23a2a : 0xe9e7e0); }
    }
  }
  for (let z = -L / 2 + 1.4; z < L / 2 - 1; z += 2.35) { const i = Math.abs(Math.round(z * 3)) % 8, r = [i % 4 / 4, 1 - (i < 4 ? 308 : 488) / 1024, (i % 4 + 1) / 4, 1 - (i < 4 ? 128 : 308) / 1024]; for (const e of [-1, 1]) for (const q of [-1, 1]) card(ad, r, e * 0.29, H - 0.4, z + q * 0.004, 0.54, 0.38, 0, q); inn.box(1.16, 0.02, 0.02, 0, H - 0.2, z, 0xb9bcbd); } // 中づり
  // 妻面: ガラスの引き戸と、となりへ続くほろ
  for (const e of [-1, 1]) { const z = e * (L / 2 - 0.03), oz = e * (L / 2 + S.gap / 4), gw = 0.92, sw = (W - gw) / 2;
    for (const s of [-1, 1]) { st.box(sw, top - SY0, 0.05, s * (gw + sw) / 2, (top + SY0) / 2, z, 0xb4b8ba); inn.box(sw - 0.05, H - 0.12, 0.02, s * (gw + sw - 0.05) / 2, H / 2 - 0.06, e * (L / 2 - 0.07), S.endc); const ga = gang[e > 0 ? 1 : 0]; ga.box(0.06, 2.0, S.gap / 2 + 0.02, s * (gw / 2 + 0.03), 0.98, oz, 0x3c3e40); for (let k = 0; k < 4; k++) ga.box(0.09, 2.06, 0.03, s * (gw / 2 + 0.05), 0.98, e * (L / 2 + 0.03 + k * 0.07), 0x2a2c2e); inn.box(0.045, 1.96, 0.05, s * (gw / 2 - 0.02), 0.98, e * (L / 2 - 0.09), 0xc4c7c8); }
    st.box(gw, top - 1.98, 0.05, 0, (top + 1.98) / 2, z, 0xb4b8ba); inn.box(gw, H - 2.08, 0.02, 0, (H + 1.96) / 2 - 0.05, e * (L / 2 - 0.07), S.endc); gang[e > 0 ? 1 : 0].box(gw + 0.16, 0.06, S.gap / 2 + 0.02, 0, 2.0, oz, 0x3c3e40); gang[e > 0 ? 1 : 0].box(gw, 0.04, S.gap / 2 + 0.06, 0, -0.02, oz, 0x6b6e70);
    if (e > 0) { gl.box(gw * 0.98, 1.84, 0.012, gw * 0.86, 1.0, e * (L / 2 - 0.1), 0xbfd0d0); inn.box(0.03, 0.4, 0.05, gw * 0.5, 1.0, e * (L / 2 - 0.13), POLE); inn.box(gw, 0.05, 0.03, 0, 0.06, e * (L / 2 - 0.1), 0xb9bcbd); }
    card(ad, [0.625, 1 - 552 / 1024, 0.78, 1 - 488 / 1024], -0.0, 2.13, e * (L / 2 - 0.085), 0.3, 0.12, 0, -e); fi.cyl(0.075, 0.075, 0.44, e * (hw - 0.62), 0.24, e * (L / 2 - 0.2), 0xc22a22); inn.box(0.02, 0.05, 0.05, e * (hw - 0.62), 0.49, e * (L / 2 - 0.2), DK); // 車両の番号、消火器
    }
  // 扉。左右と前後の 4 組（車両ぶんをまとめて、同じ長さだけ動かす）
  const doors = [-1, 1].map(s => [-1, 1].map(q => { const b = new GeoBuilder(true), g = new GeoBuilder(true); for (const d of D) { const w = dw / 2, c = d + q * w / 2, x = s * (hw - 0.0175); b.box(0.035, 0.91, w, x, 0.455, c, S.door); b.box(0.035, doorH - 1.81, w, x, (doorH + 1.81) / 2, c, S.door); for (const e of [-1, 1]) b.box(0.035, 0.9, 0.11, x, 1.36, c + e * (w / 2 - 0.055), S.door); b.box(0.05, doorH - 0.02, 0.014, x - s * 0.004, doorH / 2, d + q * 0.007, 0x222426); b.box(0.012, 0.16, 0.03, x - s * 0.022, 1.0, d + q * 0.1, POLE); g.box(0.01, 0.9, w - 0.2, x, 1.36, c, 0x9fb4b4); }
    return [skinUV(b, S).build(), g.build()]; }));
  return { st: skinUV(st, S).build(), inn: inn.build(), fi: fi.build(), gl: gl.build(), la: la.build(), ad: ad.build(), sc: sc.build(), gang: gang.map(b => b.build()), doors, lo: lowCar(S) };
}
/** 遠くの車両: 同じ絵を張った箱 */
function lowCar(S) {
  const b = new GeoBuilder(true), { L, W, H } = S, hw = W / 2, y1 = H - 0.08; b.box(W, y1 - SY0, L, 0, (y1 + SY0) / 2, 0, 0x8f9496); roof(b, S, 6); b.box(1.75, 0.34, L > 17 ? 4.6 : L * 0.7, 0, H + 0.36, 0, 0x9ea2a4); for (const z of bogies(S)) b.box(2.0, 0.5, 2.7, 0, -0.75, z, 0x242628); for (const s of [-1, 1]) b.box(0.6, 0.5, L - 10, s * (hw - 0.55), -0.58, 0, 0x494c4e);return skinUV(b, S).build();
}
/** 先頭の顔。+z を向く。丸みのある面に、描いた顔を張る */
export function faceParts(S) {
  const fc = new GeoBuilder(true), st = new GeoBuilder(), la = new GeoBuilder(), rd = new GeoBuilder(), led = new GeoBuilder(true), inn = new GeoBuilder(), gl = new GeoBuilder(), sd = new GeoBuilder(true), { W, H, nose: [dep, pw, lean] } = S, hw = W / 2, y0 = FY0, fh = FYH(H), nx = 28, ny = 26, arc = H - 0.1;
  const Z = (u, y) => { const t = Math.max(0, Math.min(1, y / H)); return Math.max(0.02, 0.06 + lean + dep * (1 - Math.pow(Math.abs(u), pw + 1.5)) - lean * t * (1 - 0.2 * Math.abs(u)) - (y > arc ? (y - arc) * 0.35 : 0) - (y < 0 ? -y * 0.08 : 0)); }, wid = y => y > arc ? hw * Math.sqrt(Math.max(0, 1 - ((y - arc) / 0.37) ** 2)) : hw, yt = arc + 0.365;
  const Pt = (i, j) => { const u = i / nx * 2 - 1, v = j / ny, y = y0 + 0.02 + (yt - y0 - 0.02) * v, x = u * wid(y); return [x, y, Z(u, y), x / W + 0.5, (y - y0) / fh]; };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = [Pt(i, j), Pt(i + 1, j), Pt(i + 1, j + 1), Pt(i, j + 1)], base = fc.n; for (const [x, y, z, u, v] of q) { fc.pos.push(x, y, z); fc.nor.push(0, 0, 1); fc.col.push(1, 1, 1); fc.uv.push(u, v); } fc.idx.push(base, base + 1, base + 2, base, base + 2, base + 3); fc.n += 4; }
  // なめらかな向き
  for (let k = 0, q = 0; q < fc.n; q++, k += 3) { const x = fc.pos[k], y = fc.pos[k + 1], w = Math.max(0.05, wid(y)), u = Math.max(-0.999, Math.min(0.999, x / w)), e = 0.02, zx = (Z(Math.min(1, u + e), y) - Z(Math.max(-1, u - e), y)) / (2 * e * w), zy = (Z(u, y + e) - Z(u, y - e)) / (2 * e), l = Math.hypot(zx, zy, 1); fc.nor[k] = -zx / l; fc.nor[k + 1] = -zy / l; fc.nor[k + 2] = 1 / l; }
  // 車体とのあいだの側面（端の絵の色）
  for (const s of [-1, 1]) for (let j = 0; j < ny; j++) { const a = Pt(s > 0 ? nx : 0, j), b = Pt(s > 0 ? nx : 0, j + 1), u = s > 0 ? 0.995 : 0.005, base = fc.n; for (const [p, z] of [[a, a[2]], [a, -0.02], [b, -0.02], [b, b[2]]]) { fc.pos.push(p[0], p[1], z); fc.nor.push(s, 0, 0); fc.col.push(1, 1, 1); fc.uv.push(u, p[4]); } const I = s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]; for (const i of I) fc.idx.push(base + i); fc.n += 4; }
  const zf = (x, y) => Z(x / hw, y);
  for (const s of [-1, 1]) { for (const [x, y, w, h, r] of S.lamps) { const z = zf(x, y); if (r) { la.cyl(w * 0.4, w * 0.4, 0.03, s * x, y, z + 0.004, 0xffffff, 20, PI / 2); st.cyl(w * 0.52, w * 0.56, 0.05, s * x, y, z - 0.012, 0xb9bcbd, 20, PI / 2); } else { la.box(w, h, 0.03, s * x, y, (z + zf(x + w * 0.3, y)) / 2 + 0.002, 0xffffff, s * Math.atan((zf(x - w / 2, y) - zf(x + w / 2, y)) / w)); } }
    for (const [x, y, w, h] of S.tails) rd.box(w, h, 0.03, s * x, y, zf(x, y) + 0.004, 0xffffff, s * Math.atan((zf(x - w / 2, y) - zf(x + w / 2, y)) / w));
    const wx = 0.62; st.box(0.018, 0.62, 0.014, s * wx, 1.22, zf(wx, 1.22) + 0.025, 0x1a1b1c, 0, 0, s * 0.35); st.box(0.3, 0.05, 0.05, s * 0.5, -0.45, zf(0.5, -0.4) + 0.02, 0x55585a); }
  st.box(0.26, 0.24, 0.34, 0, -0.5, dep + 0.12 + lean, 0x3a3c3e); st.box(0.14, 0.16, 0.12, 0, -0.5, dep + 0.34 + lean, 0x55585b); // 連結器
  { const y = H - 0.27, z = zf(0, y) + 0.012, w = 0.98, q = (e, f, u0, u1) => led.quad([-w / 2 + e, y - 0.09, z], [f - w / 2, y - 0.09, z], [f - w / 2, y + 0.09, z - 0.02], [-w / 2 + e, y + 0.09, z - 0.02], 0xffffff, [u0, 0.02, u1, 0.23]); q(0, w, 0, 0.62); } // 行き先
  // 運転室の横: 帯だけの板、小さな窓と乗務員の扉
  { const u = 0.5 + (S.segs[1][0] + 0.17) / S.L, z0 = -1.32, x = hw + 0.007, yy = H - 0.075, v = y => (y - SY0) / SYH(H) / 1.02; for (const s of [-1, 1]) { const q = [[s * x, SY0, s > 0 ? 0.03 : z0], [s * x, SY0, s > 0 ? z0 : 0.03], [s * x, yy, s > 0 ? z0 : 0.03], [s * x, yy, s > 0 ? 0.03 : z0]]; sd.quad(...q, 0xffffff, [u, v(SY0), u + 0.0005, v(yy)]); st.box(0.02, 0.8, 0.44, s * hw, 1.42, -0.92, 0x15181a); gl.box(0.012, 0.72, 0.36, s * (hw + 0.012), 1.42, -0.92, 0x2a363c); st.box(0.02, 0.6, 0.3, s * hw, 1.45, -0.34, 0x15181a); for (const z of [-1.2, -0.64]) st.box(0.012, 1.85, 0.012, s * (hw + 0.004), 0.93, z, 0x3a3f42); st.box(0.05, 0.8, 0.025, s * (hw + 0.035), 1.2, -1.26, 0xb9bcbd); st.box(0.03, 0.03, 0.12, s * (hw + 0.02), 0.95, -0.72, 0xb9bcbd); } }
  // 運転台: 仕切り、机、レバー、画面
  const b0 = -1.35; inn.box(W - 0.16, 0.98, 0.04, 0, 0.49, b0, S.endc); inn.box(W - 0.16, H - 1.95, 0.04, 0, (H + 1.85) / 2 - 0.05, b0, S.endc); for (const x of [-hw + 0.14, -0.42, 0.42, hw - 0.14]) inn.box(0.12, 0.95, 0.04, x, 1.44, b0, S.endc); gl.box(W - 0.3, 0.92, 0.01, 0, 1.44, b0, 0x9fb0b0); inn.box(0.04, 0.14, 0.05, 0.3, 0.98, b0 - 0.03, POLE);
  inn.box(W - 0.3, 0.74, 0.4, 0, 0.42, -0.28, 0x3f4549); inn.box(W - 0.36, 0.05, 0.42, 0, 0.83, -0.36, 0x565d61, 0, 0.35); for (let k = 0; k < 3; k++) inn.box(0.26, 0.17, 0.02, 0.15 + k * 0.3, 0.98, -0.22, 0x0f2a3a, 0, -0.4); inn.cyl(0.018, 0.018, 0.16, 0.35, 0.93, -0.46, 0x1a1c1e, 8); inn.box(0.26, 0.035, 0.035, 0.35, 1.01, -0.46, 0x1a1c1e); inn.box(0.4, 0.1, 0.4, 0.45, 0.5, -0.85, 0x2c4058); inn.box(0.4, 0.5, 0.08, 0.45, 0.8, -1.06, 0x2c4058); inn.cyl(0.05, 0.05, 0.46, 0.45, 0.24, -0.85, 0x55585a, 10);
  return { fc: fc.build(), st: st.build(), la: la.build(), rd: rd.build(), led: led.build(), inn: inn.build(), gl: gl.build(), sd: sd.build() };
}
/** 集電の腕（架線のある路線） */
function panto() { const b = new GeoBuilder(), y = 2.92, P = (x0, y0, z0, x1, y1, z1, r) => { const d = Math.hypot(x1 - x0, y1 - y0, z1 - z0); b.cyl(r, r, d, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0x8b8f91, 8, Math.atan2(z1 - z0, y1 - y0), 0, -Math.atan2(x1 - x0, Math.hypot(y1 - y0, z1 - z0))); }; for (const s of [-1, 1]) { b.box(0.05, 0.05, 1.5, s * 0.5, y, 5.6, 0x6f7375); for (const e of [-0.6, 0.6]) b.cyl(0.05, 0.05, 0.16, s * 0.5, y - 0.1, 5.6 + e, 0x7a3a2a, 8); } P(0, y, 5.0, 0, y + 0.62, 6.25, 0.035); P(0, y + 0.62, 6.25, 0, y + 1.28, 5.3, 0.026); b.box(1.0, 0.05, 0.08, 0, y, 5.0, 0x6f7375); for (const e of [-0.13, 0.13]) { b.box(1.15, 0.035, 0.05, 0, y + 1.32, 5.3 + e, 0x4a4c4e); for (const s of [-1, 1]) b.box(0.3, 0.03, 0.03, s * 0.7, y + 1.25, 5.3 + e, 0x8b8f91, 0, 0, s * -0.5); } return b.build(); }

const ADS = [['はちみつ銀行', 'こつこつ、あまい暮らし。', '#f2b21e', '#4a2c10'], ['もふもふ温泉郷', '新緑の朝風呂へ', '#2f7a5a', '#fff'], ['週刊どんぐり', '特集 森の名店二十選', '#fff', '#c8322a'], ['くまの水ぞくかん', 'ペンギン、増えました。', '#1f6aa8', '#fff'], ['ことのは学園', '学ぶ人は、うつくしい。', '#f4efe2', '#24386a'], ['みつばち引越便', '夕方までに、運びます', '#e8e23a', '#24386a'], ['東京くま博', '春の夜、灯りの庭園', '#24203f', '#f6c86a'], ['まんまる珈琲', 'ひと駅、手前で降りよう', '#5a3a26', '#f4e6cc']];
/** 車内の印刷物: 路線図、広告、優先席の札 */
function adCanvas(S, line) {
  return textCanvas(1024, 1024, g => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, 1024, 1024); const T = (s, x, y, z, c, max, al = 'center') => { g.font = `bold ${z}px ${FONT}`; g.fillStyle = c; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(s, x, y, max); }, col = hex(line.color), st = line.stations.slice().sort((a, b) => a.s - b.s), n = st.length;
    g.fillStyle = '#fbfbf9'; g.fillRect(0, 0, 1024, 126); g.fillStyle = col; g.fillRect(24, 34, 976, 12); st.forEach((q, i) => { const x = 40 + i * 944 / Math.max(1, n - 1); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, 40, 9, 0, 7); g.fill(); g.lineWidth = 4; g.strokeStyle = col; g.stroke(); const z = Math.min(17, 900 / n * 0.62), m = q.name; g.save(); g.translate(x, 56); [...m].slice(0, 7).forEach((c, k) => T(c, 0, 8 + k * Math.min(z, 66 / Math.min(7, m.length)), Math.min(z, 66 / Math.min(7, m.length)), '#23262a')); g.restore(); });
    ADS.forEach(([a, b, c, d], i) => { const x = i % 4 * 256, y = i < 4 ? 128 : 308; g.save(); g.beginPath(); g.rect(x, y, 256, 180); g.clip(); g.fillStyle = c; g.fillRect(x, y, 256, 180); g.globalAlpha = 0.22; g.fillStyle = d; for (let k = 0; k < 9; k++) { g.beginPath(); g.arc(x + 128 + Math.cos(k * 2.1 + i) * (30 + k * 13), y + 95 + Math.sin(k * 1.7 + i) * (20 + k * 9), 9 + (k * 7 + i * 5) % 26, 0, 7); g.fill(); } g.globalAlpha = 1; T(a, x + 128, y + 66, 38, d, 236); T(b, x + 128, y + 116, 19, d, 236); g.fillStyle = d; g.fillRect(x + 20, y + 146, 216, 2); T('くま広告 ' + (i + 1), x + 238, y + 163, 11, d, 90, 'right'); g.restore(); });
    g.fillStyle = '#1f5fa8'; g.fillRect(256, 488, 384, 64); T('ゆずりあいの席', 390, 520, 32, '#fff'); [['♿', 520], ['♥', 560], ['杖', 600]].forEach(([c, x]) => T(c, x, 520, 28, '#fff')); g.fillStyle = '#f4f4f0'; g.fillRect(640, 488, 160, 64); T('3 号車', 720, 520, 34, '#23262a');
  });
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _v = new THREE.Vector3(), _o = new THREE.Vector3(1, 1, 1), _z = new THREE.Matrix4().makeScale(0, 0, 0);
let M = null; const inside = { value: 0 }, OP = { vhead: 'varying vec3 vOP;\n', vertex: 'vOP = position;' };
export function trainMats() {
  if (M) return M;
  const inn = patched({ vertexColors: true, roughness: 0.55, metalness: 0 }, { uIn: inside }, { ...OP, head: 'uniform float uIn; varying vec3 vOP; float sat_;\n', color: 'sat_ = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)); vec3 an_ = abs(vWN); float nr_ = 1.0 - smoothstep(0.25, 0.7, length(fwidth(vOP)) * 45.0); { float fl_ = step(0.7, vWN.y) * step(vOP.y, 0.02) * step(-0.05, vOP.y); diffuseColor.rgb *= 1.0 + fl_ * nr_ * (h21(floor(vOP.xz * 90.0)) - 0.5) * 0.22; diffuseColor.rgb *= mix(1.0, smoothstep(-0.05, 0.5, vOP.y + 0.32), 0.35 * step(-0.05, vOP.y)); }', emissive: 'totalEmissiveRadiance += diffuseColor.rgb * (0.10 * uDay + max(0.42 * uNight, 0.2 * uIn));' }, 'tinn2');
  const cloth = patched({ vertexColors: true, roughness: 0.62, metalness: 0 }, { uIn: inside }, { ...OP, head: 'uniform float uIn; varying vec3 vOP; float ms_;\n', color: '{ float mx_ = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), mn_ = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)); ms_ = smoothstep(0.06, 0.16, mx_ - mn_) * step(vOP.y, 0.95) * step(0.34, vOP.y); vec2 c_ = vec2(vOP.z, vOP.x + vOP.y) * 22.0; float nr_ = 1.0 - smoothstep(0.2, 0.7, length(fwidth(c_))); vec2 f_ = abs(fract(c_ + vec2(0.0, 0.5 * mod(floor(c_.x), 2.0))) - 0.5); float d_ = 1.0 - smoothstep(0.12, 0.2, f_.x + f_.y); diffuseColor.rgb *= 1.0 + ms_ * (nr_ * (d_ * 0.5 - 0.12) + nr_ * (h21(floor(c_ * 9.0)) - 0.5) * 0.2); }', rough: 'roughnessFactor = mix(0.32, 0.95, ms_);', emissive: 'totalEmissiveRadiance += diffuseColor.rgb * (0.10 * uDay + max(0.38 * uNight, 0.16 * uIn));' }, 'tseat');
  const glass = patched({ vertexColors: true, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.28, depthWrite: false }, {}, { emissive: 'totalEmissiveRadiance += vec3(0.16, 0.15, 0.12) * uNight;' }, 'tglass');
  M = { inn, cloth, glass, lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.45, 1.32) }), red: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.08, 0.05) }), dark: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.4 }), inside };
  return M;
}
/** 絵を張った外板。色のうすい所は磨いた金属、濃い所は塗装、黒い所はガラス */
function skinMat(map, lo) { return patched({ vertexColors: true, map, roughness: 0.34, metalness: 0.5, envMapIntensity: 1.1 }, { uIn: inside }, { local: true, head: 'uniform float uIn; float mx_, st_, bk_;\n', color: 'mx_ = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)); st_ = smoothstep(0.03, 0.12, mx_ - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b))); bk_ = 1.0 - smoothstep(0.008, 0.016, mx_);', rough: 'roughnessFactor = mix(mix(0.36, 0.3, st_), 0.06, bk_);', metal: 'metalnessFactor = mix(0.5, 0.03, max(st_, bk_));', emissive: lo ? 'totalEmissiveRadiance += vec3(0.62, 0.58, 0.48) * bk_ * step(0.8, abs(vWN.x) + abs(vWN.z)) * max(uNight * 0.8, uIn * 0.8);' : '' }, 'tskin' + (lo ? 'L' : '')); }
const cache = new Map();
function kit(S, line) { let k = cache.get(S.id); if (k) return k; const t = canvasTex(sideCanvas(S, line), false, 8), f = canvasTex(faceCanvas(S), false, 8), a = canvasTex(adCanvas(S, line), false, 8); const inn = new THREE.MeshStandardMaterial({ map: a, roughness: 0.5, emissive: 0xffffff, emissiveMap: a, emissiveIntensity: 0.22 }); k = { P: trainParts(S), F: faceParts(S), skin: skinMat(t, false), low: skinMat(t, true), face: skinMat(f, false), ad: inn, pan: S.pan ? panto() : null }; cache.set(S.id, k); return k; }

/** 同じ路線の車両をまとめて描く。cars = 車両の数、trains = 編成の数 */
export class TrainSet {
  constructor(parent, line, cars, trains) {
    const S = this.S = rollOf(line.id), K = kit(S, line), P = K.P, F = K.F, N = trainMats(); this.cars = cars; this.group = new THREE.Group(); parent.add(this.group); this.eye = null; this.far = 58;
    const I = (g, m, n, shadow, order) => { const q = new THREE.InstancedMesh(g, m, n); q.frustumCulled = false; q.castShadow = !!shadow; q.receiveShadow = !!shadow; for (let i = 0; i < n; i++) q.setMatrixAt(i, _z); if (order) q.renderOrder = order; this.group.add(q); return q; };
    this.led = document.createElement('canvas'); this.led.width = 1024; this.led.height = 330; this.ledT = canvasTex(this.led, false, 4); this.ledM = new THREE.MeshBasicMaterial({ map: this.ledT });
    this.body = [I(P.st, K.skin, cars, true), I(P.inn, N.inn, cars), I(P.fi, N.cloth, cars), I(P.la, N.lamp, cars), I(P.ad, K.ad, cars), I(P.sc, this.ledM, cars), I(P.gl, N.glass, cars, false, 4)];
    this.per = cars / trains; this.gang = P.gang.map(g => I(g, N.inn, cars)); this.lo = I(P.lo, K.low, cars, true); this.door = P.doors.map(s => s.map(([a, b]) => [I(a, K.skin, cars), I(b, N.glass, cars, false, 4)])); this.pan = K.pan ? I(K.pan, N.dark, cars) : null;
    this.face = [I(F.fc, K.face, trains * 2, true), I(F.sd, K.skin, trains * 2), I(F.st, N.dark, trains * 2), I(F.led, this.ledM, trains * 2), I(F.inn, N.inn, trains * 2), I(F.gl, N.glass, trains * 2, false, 4)]; this.fl = I(F.la, N.lamp, trains * 2); this.fr = I(F.rd, N.red, trains * 2); this.screen('', '', '');
  }
  /** 案内の画面。big = 大きい字、small = 上の小さい字、dest = 正面の行き先 */
  screen(big, small, dest, list = [], at = 0) {
    const key = big + '|' + small + '|' + dest + '|' + at; if (key === this.key) return; this.key = key; const g = this.led.getContext('2d'), S = this.S, col = S.base || S.bands[0][2], T = (s, x, y, z, c, max, al = 'left') => { g.font = `bold ${z}px ${FONT}`; g.fillStyle = c; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(s, x, y, max); };
    g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 330); const A = ADS[(S.id.length * 3 + at) % 8]; g.fillStyle = A[2]; g.fillRect(0, 0, 420, 240); T(A[0], 210, 100, 52, A[3], 390, 'center'); T(A[1], 210, 168, 26, A[3], 390, 'center');
    g.fillStyle = '#f6f7f7'; g.fillRect(425, 0, 420, 240); g.fillStyle = '#23282c'; g.fillRect(425, 0, 420, 58); T(small, 440, 30, 26, '#fff', 260); T(dest ? dest + '行' : '', 832, 30, 24, '#ffd36a', 150, 'right'); T(big, 635, 108, 68, '#15181c', 400, 'center'); g.fillStyle = col; g.fillRect(440, 178, 390, 12); list.slice(0, 6).forEach((n, i) => { const x = 460 + i * 70; g.fillStyle = i ? '#fff' : '#e8322a'; g.beginPath(); g.arc(x, 184, 11, 0, 7); g.fill(); g.lineWidth = 4; g.strokeStyle = '#23282c'; g.stroke(); T(n, x, 216, 17, '#23282c', 66, 'center'); });
    g.fillStyle = '#0b0c0d'; g.fillRect(0, 254, 635, 76); T(dest || '', 317, 293, 56, '#ffb02e', 600, 'center'); this.ledT.needsUpdate = true;
  }
  /** 置きなおしの始まり。このあと put と ends で、見える車両だけをつめて並べる */
  begin() { this.nh = this.nl = this.np = this.ne = this.nf = 0; this.ng = [0, 0]; }
  /** 車両を置く。open=開いている割合、side=開く側（車両から見た x の符号）、cap=となりの車両がない端（1: 後ろ、2: 前）、k=何両目か */
  put(x, y, z, yaw, open = 0, side = 0, cap = 0, k = 0) {
    const S = this.S, E = this.eye, hi = !E || Math.hypot(E.x - x, E.z - z) < this.far; _e.set(0, yaw, 0); _q.setFromEuler(_e); _m.compose(_v.set(x, y, z), _q, _o); if (this.pan && k % 4 === 1) this.pan.setMatrixAt(this.np++, _m);
    if (!hi) { this.lo.setMatrixAt(this.nl++, _m); return; } const i = this.nh++; for (const m of this.body) m.setMatrixAt(i, _m); this.gang.forEach((m, j) => { if (!(cap & (j + 1))) m.setMatrixAt(this.ng[j]++, _m); }); const sy = Math.sin(yaw), cy = Math.cos(yaw);
    for (let s = 0; s < 2; s++) { const o = (s ? 1 : -1) === side ? open * S.dw * 0.48 : 0, dx = o ? (s ? -0.02 : 0.02) : 0; for (let h = 0; h < 2; h++) { const lz = h ? o : -o; _m.compose(_v.set(x + sy * lz + cy * dx, y, z + cy * lz - sy * dx), _q, _o); for (const m of this.door[s][h]) m.setMatrixAt(i, _m); } }
  }
  /** 先頭と最後の顔 */
  ends(a, b, yaw, yaw1 = yaw) { const S = this.S; [a, b].forEach((p, j) => { const w = j ? yaw1 + PI : yaw; _e.set(0, w, 0); _q.setFromEuler(_e); _m.compose(_v.set(p.x + Math.sin(w) * S.L / 2, p.y, p.z + Math.cos(w) * S.L / 2), _q, _o); for (const m of this.face) m.setMatrixAt(this.nf, _m); this.nf++; (j ? this.fr : this.fl).setMatrixAt(this.ne, _m); }); this.ne++; }
  done() { const set = (m, n) => { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; }; for (const m of [...this.body, ...this.door.flat(2)]) set(m, this.nh); this.gang.forEach((m, j) => set(m, this.ng[j])); set(this.lo, this.nl); if (this.pan) set(this.pan, this.np); for (const m of this.face) set(m, this.nf); set(this.fl, this.ne); set(this.fr, this.ne); }
  dispose() { this.group.parent && this.group.parent.remove(this.group); this.ledT.dispose(); this.ledM.dispose(); for (const m of this.group.children) m.dispose && m.dispose(); }
}
