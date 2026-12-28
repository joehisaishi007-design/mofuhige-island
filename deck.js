"use strict";
/* 展望台の つくりこみ: 天井・まど・てすり・夜の あかり。上から 下の デッキと 塔ぜんたいが 見える */
{
  const HP = Math.PI / 2, HC = 2.6;
  // k: 塔を 何ばいで えがくか, cut: ここから 上は デッキに おきかえ (もとの 模型の 高さ), y: デッキの 高さ, hole: 模型から ぬく 高さ
  const C = {
    tokyotower: { lift: 1, k: 2.05, y: [9, 15.1], hole: [[4.25, 5.75], [7.1, 8.6]], post: "tube", roof: "flat", rc: 0xfbf6ee },
    skytree: { lift: 1, k: 1.9, y: [15.2, 20.2], hole: [[7.35, 9.5], [10.2, 12]], post: "tube", roof: "round", rc: 0xdfe8ee, bowl: 1.5 },
    tsuten: { lift: 1, k: 1.5, y: [12.8, 16.6], hole: [[8.3, 10.35], [10.4, 12.6]], post: "tube", roof: "flat", rc: 0xe8b83c, top: "gold" },
    eiffel: { lift: 1, k: 2, y: [9, 22], hole: [[4.35, 5.85], [10.8, 12.4]], post: "iron", roof: "flat", rc: 0xb88a5c },
    shinjutou: { lift: 1, k: 1.9, y: [6.4, 17.8], hole: [[2.3, 5.4], [8.4, 11.4]], post: "tube", roof: "dome", rc: 0xe0508a, bowl: 1.7 },
    pagoda: { k: 2, y: [12.9], cut: 6.42, post: "wood", roof: "eave", rc: 0x7c828c, wood: 0xb5523c },
    windmill: { k: 1.8, y: [9.4], cut: 5.1, post: "wood", roof: "cap", rc: 0x6a4a34, wood: 0xf6efe2 },
    tokeidai: { k: 1.7, y: [8.6], cut: 5, post: "wood", roof: "cone4", rc: 0xb8503f, wood: 0xfbf9f4 },
    akatou: { k: 1.6, y: [11.5], cut: 7.1, post: "arch", roof: "spire", rc: 0x3f7a5c, stone: 0xf6ede0, star: 0xf04a3a },
    jiyuu: { lift: 1, k: 1.9, y: [16.3], cut: 8.5, post: "arch", roof: "crown", rc: 0x86bca4, stone: 0x86bca4, mid: 1 },
    kukul: { k: 1.35, y: [8.35], cut: 6.1, post: "arch", roof: "temple", rc: 0xc79a5e, stone: 0xe8cfa0 },
    pisa: { k: 1.8, y: [15.6], cut: 8.6, post: "arch", roof: "flat", rc: 0xf4ecdc, stone: 0xfaf4e6 },
    indomon: { k: 1.4, y: [9], cut: 6.3, post: "arch", roof: "dome", rc: 0xe8b878, stone: 0xecc890, chat: 1 },
    shimatou: { k: 1.9, y: [13.2], cut: 6.9, post: "tube", roof: "dome", rc: 0xd84a3a, beam: 1 },
    koelndom: { k: 1.35, y: [11.4], cut: 8.4, post: "arch", roof: "gothic", rc: 0x8f8b86, stone: 0xb8b0a4 },
    sorafune: { lift: 1, k: 1.15, y: [12.7], cut: 10.9, post: "tube", roof: "garden", rc: 0xf2f6f8, mid: 1 },
  };
  const cf = Land.cf = d => C[d.id.slice(d.isle.length + 1)];
  for (const d of Land.D) { const c = cf(d); if (!c || d.hall) continue; d.F.forEach((f, i) => { const o = f.y; f.y = c.y[i]; const t = f.target; f.target = function (p) { const r = t.call(this, p); if (r && r.y) r.y += f.y - o; return r; }; }); }
  const at = (a, y, e) => [Math.sin(a) * e, y, Math.cos(a) * e];
  /* 塔の 本体を 大きく えがきなおす。デッキの 所は ぬき、いまの 階より 上は べつに する */
  const cache = {};
  function tower(d, c, f) {
    const o = Land.find(d); if (!o) return null; const me = o.isMesh ? o : o.userData.body, g = me.geometry, k = c.k, p = g.attributes.position, ix = g.index, cut = c.cut || 1e9, lim = f.y / k + 0.2; let sx = 0, sz = 0;
    if (c.cut && !c.mid) { let a = 1e9, b = -1e9, e = 1e9, h0 = -1e9; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > cut - 0.8 && y < cut) { a = Math.min(a, p.getX(i)); b = Math.max(b, p.getX(i)); e = Math.min(e, p.getZ(i)); h0 = Math.max(h0, p.getZ(i)); } } if (b > a) { sx = -(a + b) / 2 * k; sz = -(e + h0) / 2 * k; } }
    const lo = [], up = []; for (let i = 0; i < ix.count; i += 3) { const v = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)], y = v.map(q => p.getY(q)), a = Math.min(...y), b = Math.max(...y); if (a > cut - 0.02 || (c.hole || []).some(h => b > h[0] && a < h[1])) continue; (a > lim ? up : lo).push(...v); }
    const mk = L => { if (!L.length) return null; const e = new T.BufferGeometry(); for (const n of ["position", "normal", "color"]) e.setAttribute(n, g.attributes[n]); e.setIndex(L); const m = new T.Mesh(e, me.userData.lit || MAT.flat); m.scale.setScalar(k); m.position.set(d.X + sx, 0, d.Z + sz); m.receiveShadow = !0; return m; };
    return { lo: mk(lo), up: mk(up), sx, sz, o, me };
  }
  /* デッキの 外がわ。shell = 1 なら ほかの 階として ながめる だけの もの */
  function hull(f, c, shell) {
    const d = f.d, R = d.R, W = d.W, r = f.r + 0.35, n = 16, q = [], stone = c.stone || c.wood || W, ph = c.post, pn = ph === "arch" ? 8 : n, wd = ph === "wood";
    // ゆか と 下がわ
    q.push(P("cyl", 0xd8c4a4, { p: [0, -0.12, 0], s: [r, 0.24, r], ao: 0.1 }), P("cyl", R, { p: [0, -0.16, 0], s: [r + 0.07, 0.16, r + 0.07], ao: 0 }));
    const b = c.bowl || 0.9, bt = c.bowl ? 0.42 : c.cut ? 0.5 : 0.36; q.push(P(turnGeo(profile([[0, 0], [r * bt, 0], [r * (c.bowl ? 0.82 : 0.7), b * (c.bowl ? 0.42 : 0.6)], [r * 0.98, b], [0, b]]), { nu: 32, nv: 12 }), c.stone || c.rc || W, { p: [0, -b - 0.18, 0], ao: 0.15 }));
    for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * TAU; q.push(stick(TUBE, R, at(a, -b - 0.1, r * bt), at(a, -0.24, r * 0.97), 0.06)); }
    // こしかべ・手すり・はしら
    for (let k = 0; k < n; k++) {
      const a = k / n * TAU, e = (k + 1) / n * TAU, m = (a + e) / 2, x = r - 0.1, len = 2 * x * Math.sin(Math.PI / n);
      if (ph === "iron") { q.push(stick(TUBE, R, at(a, 0.05, x), at(e, 0.62, x), 0.026), stick(TUBE, R, at(e, 0.05, x), at(a, 0.62, x), 0.026), stick(TUBE, R, at(m, 0.05, x), at(m, 0.62, x), 0.022)); }
      else if (wd) { for (const u of [0.25, 0.5, 0.75]) q.push(stick(TUBE, c.wood, at(a + (e - a) * u, 0, x), at(a + (e - a) * u, 0.62, x), 0.026)); q.push(stick(BAR, c.wood, at(a, 0.3, x), at(e, 0.3, x), 0.05, 0.06)); }
      else q.push(P("box", stone, { p: at(m, 0.3, x * Math.cos(Math.PI / n)), s: [len + 0.03, 0.58, 0.09], r: [0, m, 0], ao: 0.1 }));
      q.push(stick(TUBE, ph === "arch" ? stone : R, at(a, 0.66, x), at(e, 0.66, x), 0.055), P("box", c.rc === W ? R : W, { p: at(m, HC, x * Math.cos(Math.PI / n)), s: [len + 0.05, 0.22, 0.14], r: [0, m, 0], ao: 0 }), P("box", R, { p: at(m, HC + 0.16, (x + 0.05) * Math.cos(Math.PI / n)), s: [len + 0.08, 0.1, 0.22], r: [0, m, 0], ao: 0 }));
      if (ph !== "arch") q.push(stick(TUBE, wd ? c.wood : W, at(a, 0, x), at(a, HC, x), wd ? 0.07 : 0.04));
      if (wd) q.push(stick(TUBE, c.wood, at(a, HC - 0.42, x), at(a + 0.13, HC - 0.1, x), 0.03), stick(TUBE, c.wood, at(a, HC - 0.42, x), at(a - 0.13, HC - 0.1, x), 0.03));
      if (ph === "tube" && !shell) q.push(stick(TUBE, W, at(a, 1.85, x), at(e, 1.85, x), 0.022));
    }
    if (ph === "arch") for (let k = 0; k < pn; k++) { const a = (k + 0.5) / pn * TAU, x = r - 0.12, w = Math.PI / pn - 0.05; q.push(P("cyl", stone, { p: at(a, 1.25, x), s: [0.12, 2.5, 0.12] }), P("box", stone, { p: at(a, 1.86, x), s: [0.34, 0.12, 0.3], r: [0, a, 0], ao: 0 }), P("box", stone, { p: at(a, 0.62, x), s: [0.32, 0.12, 0.3], r: [0, a, 0], ao: 0 })); let l = null; for (let i = 0; i <= 8; i++) { const u = i / 8 * Math.PI, o = at(a + Math.PI / pn - Math.cos(u) * w, 1.9 + Math.sin(u) * 0.62, x); if (l) q.push(stick(BAR, i % 2 ? stone : c.rc, l, o, 0.13, 0.17)); l = o; } }
    // 天井の はり
    for (let k = 0; k < 8; k++) { const a = (k + (ph === "arch" ? 0.5 : 0)) / 8 * TAU; q.push(stick(BAR, wd ? c.wood : W, at(a, HC - 0.02, 0.6), at(a, HC - 0.02, r - 0.12), 0.07, 0.09)); }
    return q;
  }
  function roof(f, c) {
    const r = f.r + 0.35, q = [], R = f.d.R, y = HC + 0.2, rc = c.rc, add = (...x) => q.push(...x), turn = (pts, col, o = {}) => P(turnGeo(profile(pts), { nu: 36, nv: 12, ...(o.g || {}) }), col, { p: [0, y, 0], ao: 0.12, r: o.r });
    add(P("cyl", 0xf4e8d2, { p: [0, HC + 0.08, 0], s: [r - 0.05, 0.06, r - 0.05], ao: 0 })); for (const e of [0.35, 0.62, 0.88]) add(P(RING, 0xd8c09a, { p: [0, HC + 0.05, 0], s: [r * e, r * e, 0.12], r: [HP, 0, 0], ao: 0 }));
    const poly = (N, H, over, col, up = 0) => { const e = r * over, g = new T.ConeGeometry(1, 1, N, 1); add(P(g, col, { p: [0, y + H / 2, 0], s: [e, H, e], r: [0, Math.PI / N, 0], ao: 0.12 })); for (let k = 0; k < N; k++) { const a = (k + 0.5) / N * TAU + (N === 4 ? 0 : 0), p = N === 4 ? k / 4 * TAU + Math.PI / 4 : a; add(stick(TUBE, up || col, at(p, y + 0.04, e * 1.0), at(p, y + H, 0.02), 0.07)); if (c.roof === "eave") add(stick("sphereLo", 0xe8b83c, at(p, y + 0.04, e), at(p, y + 0.34, e + 0.24), 0.08, 0.04)); } };
    const pole = (h0, H, s = 0.08, col = R) => add(stick(TUBE, col, [0, h0, 0], [0, h0 + H, 0], s));
    switch (c.roof) {
      case "flat": add(P("cyl", rc, { p: [0, y + 0.05, 0], s: [r + 0.12, 0.18, r + 0.12], ao: 0 }), P("cyl", c.rc, { p: [0, y + 0.3, 0], s: [r * 0.72, 0.36, r * 0.72] }), P("cyl", R, { p: [0, y + 0.5, 0], s: [r * 0.76, 0.08, r * 0.76], ao: 0 })); if (c.top === "gold" && f.i) add(P("sphere", 0xf6c83c, { p: [0, y + 0.5, 0], s: [r * 0.6, 0.9, r * 0.6] })), pole(y + 1.2, 2.4, 0.09, 0xe0503c), add(P("sphere", 0xe0503c, { p: [0, y + 3.7, 0], s: 0.2, ao: 0 })); if (c.stone) { for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; add(P("sphere", rc, { p: at(a, y + 0.25, r - 0.05), s: [0.13, 0.18, 0.13], ao: 0 })); } pole(y + 0.5, 1.6, 0.04, 0xf4ecdc); add(P("box", 0x3fa860, { p: [0.18, y + 1.9, 0], s: [0.24, 0.42, 0.03], ao: 0 }), P("box", 0xfafaf4, { p: [0.42, y + 1.9, 0], s: [0.24, 0.42, 0.03], ao: 0 }), P("box", 0xe04a3c, { p: [0.66, y + 1.9, 0], s: [0.24, 0.42, 0.03], ao: 0 })); } break;
      case "round": add(turn([[0, 0], [1, 0], [0.96, 0.4], [0.5, 0.75], [0, 0.8]].map(p => [p[0] * (r + 0.1), p[1]]), rc)); break;
      case "dome": add(turn([[0, 0], [1.03, 0], [1.0, 0.35], [0.82, 1], [0.45, 1.45], [0, 1.6]].map(p => [p[0] * r, p[1] * (c.beam ? 1.05 : 1)]), rc), P(RING, W2(f), { p: [0, y + 0.05, 0], s: [r * 1.03, r * 1.03, 0.6], r: [HP, 0, 0], ao: 0 })); if (c.beam) { pole(y + 1.6, 0.9, 0.06, 0x4a4a50); add(P("sphere", 0xf6cc50, { p: [0, y + 2.5, 0], s: 0.13, ao: 0 })); } if (c.chat) { for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + Math.PI / 4, m = at(a, 0, r * 0.98); for (const u of [-1, 1]) for (const v of [-1, 1]) add(stick(TUBE, 0xf6e6c4, [m[0] + u * 0.2, y, m[2] + v * 0.2], [m[0] + u * 0.2, y + 0.6, m[2] + v * 0.2], 0.05)); add(P("sphere", rc, { p: [m[0], y + 0.66, m[2]], s: [0.4, 0.36, 0.4] }), P("cone", 0xe8b83c, { p: [m[0], y + 1.12, m[2]], s: [0.05, 0.26, 0.05], ao: 0 })); } add(P("cone", 0xe8b83c, { p: [0, y + 1.85, 0], s: [0.12, 0.6, 0.12], ao: 0 })); } break;
      case "eave": poly(8, 1.7, 1.32, rc, 0x6a707a); pole(y + 1.6, 2.6, 0.06, 0xc89a3c); for (let i = 0; i < 9; i++) add(P(RING, 0xe0b048, { p: [0, y + 2.1 + i * 0.2, 0], s: [0.3 - i * 0.018, 0.3 - i * 0.018, 0.2], r: [HP, 0, 0], ao: 0 })); add(P("sphere", 0xf0c45a, { p: [0, y + 4.3, 0], s: [0.13, 0.2, 0.13], ao: 0 })); break;
      case "cap": add(turn([[0, 0], [1.12, 0], [1.08, 0.2], [0.78, 1.1], [0.4, 1.6], [0, 1.75]].map(p => [p[0] * r, p[1]]), rc)); for (let k = 1; k < 4; k++) add(P(RING, 0x543826, { p: [0, y + k * 0.36, 0], s: [r * (1.1 - k * 0.11), r * (1.1 - k * 0.11), 0.4], r: [HP, 0, 0], ao: 0 })); add(P("sphere", 0xf6d25a, { p: [0, y + 1.85, 0], s: 0.17, ao: 0 })); break;
      case "cone4": poly(4, 2.1, 1.45, rc, 0x9a4034); pole(y + 2, 0.9, 0.05, 0xe8b83c); add(P("sphere", 0xe8b83c, { p: [0, y + 2.9, 0], s: 0.15, ao: 0 })); break;
      case "spire": poly(8, 3.6, 1.12, rc, 0xe8b83c); pole(y + 3.4, 0.6, 0.07, 0xe8b83c); for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; add(P("cone", c.star, { p: [Math.sin(a) * 0.2, y + 4.3 + Math.cos(a) * 0.2, 0], s: [0.13, 0.36, 0.07], r: [0, 0, -a], ao: 0 })); } add(P("sphere", c.star, { p: [0, y + 4.3, 0], s: [0.18, 0.18, 0.07], ao: 0 })); break;
      case "crown": add(turn([[0, 0], [1.06, 0], [1.02, 0.3], [0.7, 0.8], [0, 1.0]].map(p => [p[0] * r, p[1]]), rc)); for (let k = 0; k < 7; k++) { const a = (k - 3) * 0.42; add(stick("sphereLo", rc, at(a, y + 0.1, r), at(a, y + 1.7, r + 1.7), 0.2, 0.03)); } break;
      case "temple": add(P("box", rc, { p: [0, y + 0.1, 0], s: [r * 2.05, 0.3, r * 2.05] }), P("box", 0xe8cfa0, { p: [0, y + 0.42, 0], s: [r * 1.7, 0.36, r * 1.7] }), P("box", rc, { p: [0, y + 0.76, 0], s: [r * 1.35, 0.32, r * 1.35] })); for (let k = 0; k < 4; k++) for (let i = -2; i <= 2; i++) { const a = k * HP, c0 = Math.cos(a), s0 = Math.sin(a), u = i * r * 0.36, v = r * 1.03; add(P("box", i % 2 ? 0xd86a3c : 0x3fa08a, { p: [u * c0 + v * s0, y + 0.1, -u * s0 + v * c0], s: [0.4, 0.2, 0.06], r: [0, a, 0], ao: 0 })); } add(P("cyl", 0xe8b83c, { p: [0, y + 1.3, 0], s: [0.6, 0.1, 0.6], r: [HP, 0, 0], ao: 0 })); for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; add(P("cone", 0xf0c45a, { p: [Math.sin(a) * 0.75, y + 1.3 + Math.cos(a) * 0.75, 0], s: [0.12, 0.34, 0.06], r: [0, 0, -a], ao: 0 })); } break;
      case "gothic": poly(8, 3.4, 0.98, rc, 0xa8a298); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; add(P("box", 0xb8b0a4, { p: at(a, y + 0.3, r), s: [0.3, 0.7, 0.3], r: [0, a, 0] }), P("cone", rc, { p: at(a, y + 1.1, r), s: [0.2, 0.95, 0.2] }), P("sphere", 0xe8b83c, { p: at(a, y + 1.62, r), s: 0.06, ao: 0 })); } add(stick(BAR, 0xe8b83c, [0, y + 3.3, 0], [0, y + 4.2, 0], 0.08, 0.08), stick(BAR, 0xe8b83c, [-0.25, y + 3.9, 0], [0.25, y + 3.9, 0], 0.08, 0.08)); break;
      case "garden": add(P("cyl", 0xf2f6f8, { p: [0, y + 0.04, 0], s: [r + 0.15, 0.14, r + 0.15], ao: 0 })); for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; add(P("sphere", [0x5fae5a, 0x7cc06a, 0x4a9a58][k % 3], { p: at(a, y + 0.25, r - 0.3), s: [0.5, 0.3, 0.42] }), P("sphere", [0xf47ab0, 0xf6d25a, 0xffffff][k % 3], { p: at(a + 0.1, y + 0.52, r - 0.25), s: 0.09, ao: 0 })); } break;
    }
    return q;
  }
  const W2 = f => f.d.W;
  Land.deck = function (f) {
    const d = f.d, c = cf(d), R = d.R, W = d.W, r = f.r + 0.35, all = new T.Group(), g = new T.Group(), q = hull(f, c), inn = [];
    q.push(P("cyl", 0x9c7a58, { p: [0, 0.005, 0], s: [r - 0.5, 0.03, r - 0.5], ao: 0 }), P("cyl", 0xe8d8b8, { p: [0, 0.015, 0], s: [1.45, 0.03, 1.45], ao: 0 })); for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; q.push(stick(BAR, 0x866646, at(a, 0.022, 1.5), at(a, 0.022, r - 0.55), 0.035, 0.012, 0)); }
    // まん中: エレベーター (とびらが 開く) か 階段の おり口
    if (c.lift) {
      q.push(P("box", 0xf6efe2, { p: [0, HC / 2 - 0.03, -0.04], s: [1.15, HC - 0.06, 1.07] }), P("box", R, { p: [0, 2.0, 0], s: [1.24, 0.1, 1.24], ao: 0 }), P("box", 0x3a4048, { p: [0, 0.76, 0.5], s: [0.92, 1.54, 0.06], ao: 0 }), ...[-1, 1].map(s => P("box", 0xd8dde2, { p: [s * 0.45, 0.78, 0.56], s: [0.08, 1.56, 0.1], ao: 0 })), P("box", 0xd8dde2, { p: [0, 1.52, 0.56], s: [0.98, 0.08, 0.1], ao: 0 }), P("box", 0x3a4048, { p: [0.54, 0.8, 0.52], s: [0.07, 0.2, 0.05], ao: 0 }), P("sphere", 0xffd05a, { p: [0.54, 0.84, 0.55], s: 0.022, ao: 0 }), ...[-1, 1].map(s => P("box", W, { p: [s * 0.585, 1.05, 0], s: [0.03, 0.9, 0.7], ao: 0 })), ...[-1, 1].map(s => P("box", [0x8ac0d8, 0xf2b8a0][(s + 1) / 2], { p: [s * 0.605, 1.05, 0], s: [0.02, 0.74, 0.56], ao: 0 })));
    } else {
      const sc = c.stone || c.wood || W; for (let k = 0; k < 6; k++) q.push(P("box", mulHex(sc, 0.92 - k * 0.15), { p: [0, 0.03 - k * 0.004, 0.42 - k * 0.17], s: [0.86, 0.03, 0.17], ao: 0 })); for (const s of [-1, 1]) q.push(P("box", sc, { p: [s * 0.52, 0.4, -0.02], s: [0.12, 0.8, 1.14] }), P("box", R, { p: [s * 0.52, 0.82, -0.02], s: [0.18, 0.07, 1.2], ao: 0 }), P("sphere", 0xe8b83c, { p: [s * 0.52, 0.93, 0.52], s: 0.08, ao: 0 })); q.push(P("box", sc, { p: [0, 0.4, -0.55], s: [1.16, 0.8, 0.12] }), P("box", R, { p: [0, 0.82, -0.55], s: [1.22, 0.07, 0.18], ao: 0 }), stick(TUBE, 0xe8b83c, [0, 0.8, -0.55], [0, 1.4, -0.55], 0.03));
    }
    if (f.i === 0) { const x = -f.r * 0.47, z = -f.r * 0.4; q.push(P("cyl", 0x6a4a34, { p: [x, 0.4, z], s: [0.3, 0.06, 0.3], ao: 0 }), stick(TUBE, 0x6a4a34, [x, 0, z], [x, 0.4, z], 0.05), P("cyl", 0xfaf6ee, { p: [x, 0.48, z], s: [0.07, 0.1, 0.07], ao: 0 })); for (const s of [-1, 1]) q.push(P("cyl", 0xd86a4a, { p: [x + s * 0.5, 0.16, z + s * 0.1], s: [0.18, 0.32, 0.18] })); }
    for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + Math.PI / 4, x = Math.sin(a) * (f.r - 0.35), z = Math.cos(a) * (f.r - 0.35); inn.push(stick(TUBE, 0x5a6a7a, [x, 0, z], [x, 0.78, z], 0.06), stick(TUBE, 0x3f7fb0, [x - Math.sin(a) * 0.2, 0.9, z - Math.cos(a) * 0.2], [x + Math.sin(a) * 0.26, 0.96, z + Math.cos(a) * 0.26], 0.12), P("sphere", 0xf6d25a, { p: [x, 0.8, z], s: 0.1, ao: 0 })); }
    if (c.roof === "garden") for (let k = 0; k < 6; k++) { const a = (k + 0.5) / 6 * TAU, p = at(a, 0, r - 0.42); if (Math.abs(p[0]) > 2.2 && Math.abs(p[2]) < 1.2) continue; inn.push(P("cyl", 0xe8e0d0, { p: [p[0], 0.16, p[2]], s: [0.22, 0.32, 0.22] }), ...[0, 1, 2, 3, 4].map(i => stick("sphereLo", i % 2 ? 0x5fae5a : 0x4a9a58, [p[0], 0.3, p[2]], [p[0] + Math.sin(i * 1.26) * 0.26, 0.72, p[2] + Math.cos(i * 1.26) * 0.26], 0.05, 0.03, 0))); }
    if (c.roof === "spire" || c.roof === "gothic" || c.stone === 0xfaf4e6) for (const s of [-1, 1]) inn.push(stick(BAR, 0x6a4a34, [s * 1.7, HC - 0.1, -0.7], [s * 1.7, HC - 0.1, 0.7], 0.1, 0.1), P("cone", 0xd89a3c, { p: [s * 1.7, 2.05, 0], s: [0.34, 0.62, 0.34] }), P("cyl", 0xc8882c, { p: [s * 1.7, 1.74, 0], s: [0.37, 0.07, 0.37], ao: 0 }), P("sphere", 0x8a5a24, { p: [s * 1.7, 1.68, 0], s: 0.08, ao: 0 }), stick(TUBE, 0x6a4a34, [s * 1.7, 2.3, 0], [s * 1.7, HC - 0.1, 0], 0.05));
    const lit = Night.mat("deck", 0xfff0dc, 0.5, 1, 1, 3), m1 = bake(G(q), MAT.flat, { receive: !0 }), m2 = bake(G(inn), MAT.flat); m1.material = m2.material = lit; g.add(m1, m2, label(`${f.name} ${f.m}m`, 1.06, 0.24, "#" + R.toString(16).padStart(6, "0"), "#fff6e2", { p: [0, 1.72, c.lift ? 0.6 : -0.5], line: "#fbf6ee" }));
    if (c.lift) { const mk = x => { const m = bake(G([P("box", 0xc4ced6, { p: [0, 0.74, 0], s: [0.42, 1.46, 0.04], ao: 0.05 }), P("box", 0x9fb4c0, { p: [0, 0.98, 0.022], s: [0.2, 0.6, 0.01], ao: 0 })]), MAT.flat); m.material = lit; m.position.set(x, 0, 0.575); g.add(m); return m; }; f.dr = { L: mk(-0.21), R: mk(0.21), x0: -0.21, x1: 0.21, w: 0.16, k: 0 }; }
    if (c.post === "tube") { const gl = new T.Mesh(new T.CylinderGeometry(r - 0.1, r - 0.1, 1.85, 16, 1, !0), new T.MeshBasicMaterial({ color: 0xbfe6f2, transparent: !0, opacity: 0.1, side: T.DoubleSide, depthWrite: !1 })); gl.position.y = 1.6; g.add(gl); }
    // 天井: 上から 見る ときは すける
    const cm = clayify(new T.MeshLambertMaterial({ vertexColors: !0, transparent: !0, emissive: 0x000000 })), cl = bake(G(roof(f, c)), MAT.flat); cl.material = cm; cl.renderOrder = 3; cl.castShadow = !1; g.add(cl); f.cl = cl;
    // あかり
    f.lp = []; f.gl = []; const lm = this.lm || (this.lm = new T.MeshBasicMaterial({ color: 0xfff2d8 })); for (let k = 0; k < 8; k++) { const a = (k + (c.post === "arch" ? 0.5 : 0)) / 8 * TAU, p = at(a, HC - 0.13, r * 0.68), b = new T.Mesh(GEO.sphere, lm); b.scale.set(0.12, 0.06, 0.12); b.position.set(...p); g.add(b); const h0 = glowSprite(0xffd9a0, 0.85, 0); h0.position.set(p[0], p[1] - 0.05, p[2]); g.add(h0); f.lp.push([h0, 0.75]); }
    const pool = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: glowTex, color: 0xffb870, transparent: !0, opacity: 0, depthWrite: !1, blending: T.AdditiveBlending })); pool.rotation.x = -HP; pool.position.y = 0.04; pool.scale.setScalar(r * 2.5); g.add(pool); f.lp.push([{ material: pool.material }, 0.3]);
    g.position.set(d.X, f.y, d.Z); all.add(g); f.body = g;
    // 塔の 本体と、ほかの 階
    const up = new T.Group(); all.add(up); f.up = up; const t = c && tower(d, c, f); if (t) { t.lo && all.add(t.lo); t.up && up.add(t.up); }
    if (t && t.o.userData.rotor) { const w = t.o.userData.rotor.clone(!0), s = c.k * 0.5; w.scale.setScalar(s); w.position.set(d.X, f.y - 4.3, d.Z + c.k * 1.45); all.add(w); f.rot = w; }
    for (const o of d.F) if (o !== f) { const s = new T.Group(), a = bake(G([...hull(o, c, 1), ...roof(o, c), P("cyl", 0xffe0a0, { p: [0, 1.45, 0], s: [o.r - 0.25, 1.9, o.r - 0.25], ao: 0 })]), MAT.flat); a.material = Night.mat("shell", 0xffc070, 0.9, 1, 1, 3); s.add(a); s.position.set(d.X, o.y, d.Z); (o.y > f.y ? up : all).add(s); }
    if (c.beam) Night.beam(g, HC + 2.6, 34, -0.02);
    if (c.roof === "crown") { const a = bake(G([stick("sphere", c.rc, [-3.6, -2.4, 0.4], [-4.7, 1.2, 0.3], 0.62, 0.42), P("sphere", c.rc, { p: [-4.75, 1.4, 0.3], s: 0.5 }), stick(TUBE, 0xd8b04a, [-4.75, 1.5, 0.3], [-4.85, 2.5, 0.3], 0.16), P("cyl", 0xe8c05a, { p: [-4.86, 2.6, 0.3], s: [0.5, 0.16, 0.5] }), P("sphere", 0xffb43c, { p: [-4.86, 3.05, 0.3], s: [0.34, 0.55, 0.34], ao: 0 })]), MAT.flat); a.material = Night.mat("jiyuu"); g.add(a); const h0 = glowSprite(0xffb040, 3, 0); h0.position.set(-4.86, 3.1, 0.3); g.add(h0); f.lp.push([h0, 0.9]); }
    if (d.F.length > 1 && f.i === d.F.length - 1 || d.legs && t && t.up) Night.beacon(up, d.X, c.k * 12.4, d.Z, 1.2);
    World.group.add(all); this.air(f); return all;
  };
  Land.air = function (f) { const e = !!Game.eye; f.cl.material.opacity = e ? 1 : 0.17; f.cl.material.depthWrite = e; f.cl.material.transparent = !e; if (f._e !== e) { f._e = e; f.cl.material.needsUpdate = !0; } f.cl.material.emissive.setRGB(World.night * 0.22, World.night * 0.15, World.night * 0.08); f.up.visible = e; const n = World.night; for (const [s, k] of f.lp) { s.visible = n > 0.02; s.material.opacity = n * k; } };
  for (const d of Land.D) for (const f of d.F || []) {
    const s0 = f.show, h0 = f.hide; if (d.hall || !cf(d)) continue; d.legs = 1; f.cover = 1;
    f.show = function () { const L = World.lands[d.isle]; if (L && !L.done) World.finishLand(d.isle); if (L) Night.land(d.isle); s0.call(this); if (!this.gw && this.body) this.gw = [[1.6, 1.2], [-1.6, 1.2], [0, -1.8]].map(([x, z]) => { const g = World.addGlow(this.body, { p: [x, 2.3, z], color: 0xffc98a, size: 0.01 }, !0, d.X + x, f.y + 2.2, d.Z + z); g.nd = !0; return g; }); World.nearT = 0; };
    f.hide = function () { if (this.gw) { for (const g of this.gw) this.body.remove(g.sprite); World.glows = World.glows.filter(g => !this.gw.includes(g)); this.gw = null; World.nearT = 0; } h0.call(this); };
  }
  wrapFn(Night, "tick", function (f, [dt]) { f(); const p = Place.on; if (p && p.cl) { Land.air(p); if (p.rot) p.rot.rotation.z = -this.t.value * 0.5; } });
}
