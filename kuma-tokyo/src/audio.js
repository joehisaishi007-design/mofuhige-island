// 音まわり: Web Audio API だけで全部合成する (音声ファイルなし)
// 単発音は JS で一度だけ波形を焼いて AudioBuffer にし、再生時は 3〜6 ノードで済ませる

const TAU = Math.PI * 2, MAXV = 24, RANGE = 60, REF = 4;
const rnd = Math.random;
const rr = (a, b) => a + rnd() * (b - a);
const pick = a => a[(rnd() * a.length) | 0];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const num = (v, d) => (Number.isFinite(+v) ? +v : d);
const mtof = m => 440 * 2 ** ((m - 69) / 12);
// 種つき乱数 (mulberry32)
const prng = s => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

let ctx = null, master = null, dry = null, send = null, white = null, brown = null;
let vol = 0.8, muted = false, vcount = 0, warmT = 0, warm = [];
const L = { x: 0, y: 0, z: 0, fx: 0, fz: -1 };
const voices = [], lastT = {}, bank = {};
const tune = { sho: 440, tsuchi: 440, piano: 261.63, ep: 196, bellfm: 523.25, marimba: 261.63, pad: 196, bass: 65.41 };  // 楽器の元の高さ

// ---------- 焼き込み用の小さな信号処理 ----------
// 減衰する正弦波 (sweep>0 で打撃直後だけ高い)
function mode(d, sr, f, a, tau, t0 = 0, sweep = 0, sweepT = 0.03, att = 0.0008) {
  const i0 = (t0 * sr) | 0, n = Math.min(d.length, i0 + Math.ceil((tau * 9 + att) * sr));
  let ph = 0;
  for (let i = i0; i < n; i++) {
    const t = (i - i0) / sr;
    ph += (TAU * f * (1 + sweep * Math.exp(-t / sweepT))) / sr;
    d[i] += a * Math.sin(ph) * Math.exp(-t / tau) * Math.min(1, t / att);
  }
}
const mds = (d, sr, f0, list, t0 = 0) => list.forEach(([r, a, tau]) => mode(d, sr, f0 * r, a, tau, t0));

// 双二次フィルタ (RBJ)。配列をその場で書き換える
function biq(w, sr, type, f, q) {
  const w0 = (TAU * Math.min(f, sr * 0.45)) / sr, c = Math.cos(w0), al = Math.sin(w0) / (2 * q);
  const a0 = 1 + al, a1 = -2 * c, a2 = 1 - al;
  let b0, b1, b2;
  if (type === 'lp') { b1 = 1 - c; b0 = b2 = b1 / 2; }
  else if (type === 'hp') { b1 = -(1 + c); b0 = b2 = (1 + c) / 2; }
  else { b0 = al; b1 = 0; b2 = -al; }
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < w.length; i++) {
    const x = w[i], y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y; w[i] = y;
  }
}

// 減衰するノイズ。o = {lp, hp, bp, q, t0, att, grain(粒の長さ秒)}
function nz(d, sr, a, tau, o = {}) {
  const i0 = ((o.t0 || 0) * sr) | 0, att = o.att || 0.0005;
  const n = Math.min(d.length - i0, Math.ceil((tau * 9 + att) * sr));
  if (n <= 0) return;
  const w = new Float32Array(n);
  for (let i = 0; i < n; i++) w[i] = rnd() * 2 - 1;
  if (o.bp) biq(w, sr, 'bp', o.bp, o.q || 1);
  if (o.lp) biq(w, sr, 'lp', o.lp, 0.7);
  if (o.hp) biq(w, sr, 'hp', o.hp, 0.7);
  let gr = 1, gn = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    if (o.grain && --gn <= 0) { gn = (o.grain * sr * rr(0.3, 1.7)) | 0; gr = rnd() ** 2 * 1.6; }
    d[i0 + i] += a * w[i] * gr * Math.exp(-t / tau) * Math.min(1, t / att);
  }
}

// 撥弦 (Karplus-Strong)。実際の高さを tune に記録する
function pluck(d, sr, name, f, g, bright) {
  const N = Math.round(sr / f - 0.5), ex = new Float32Array(N);
  tune[name] = sr / (N + 0.5);
  let m = 0;
  for (let i = 0; i < N; i++) ex[i] = rnd() * 2 - 1;
  biq(ex, sr, 'lp', bright, 0.7);
  for (let i = 0; i < N; i++) m += ex[i] / N;
  for (let i = 0; i < d.length; i++) d[i] = i < N ? ex[i] - m : g * 0.5 * (d[i - N] + (d[i - N - 1] || 0));
}

// ---------- 波形レシピ: 名前 → [長さ秒, 書き込み関数] ----------
const R = {
  // 素材ごとの打撃音
  metal: [2.4, (d, sr) => { mds(d, sr, 540, [[1, 1, 0.7], [2.76, 0.6, 0.5], [5.4, 0.45, 0.3], [8.93, 0.3, 0.18], [13.3, 0.15, 0.1]]); nz(d, sr, 0.7, 0.004, { hp: 2500 }); }],
  can: [0.45, (d, sr) => {
    mds(d, sr, 1650, [[1, 1, 0.06], [1.58, 0.7, 0.05], [2.45, 0.5, 0.035], [3.9, 0.3, 0.02]]); nz(d, sr, 0.8, 0.003, { hp: 3000 });
    for (const t0 of [0.028, 0.052]) { mode(d, sr, 2600, 0.3, 0.03, t0); nz(d, sr, 0.3, 0.002, { hp: 3500, t0 }); }   // カラカラ
  }],
  wood: [0.4, (d, sr) => { mds(d, sr, 230, [[1, 1, 0.04], [2.22, 0.7, 0.028], [3.83, 0.4, 0.015]]); nz(d, sr, 0.9, 0.007, { lp: 2200 }); }],
  glass: [1.0, (d, sr) => { mds(d, sr, 2150, [[1, 1, 0.22], [1.73, 0.7, 0.16], [2.47, 0.5, 0.11], [3.3, 0.3, 0.07]]); nz(d, sr, 0.6, 0.0015, { hp: 5000 }); }],
  ceramic: [0.6, (d, sr) => { mds(d, sr, 1150, [[1, 1, 0.09], [2.16, 0.6, 0.06], [3.57, 0.3, 0.035]]); nz(d, sr, 0.7, 0.003, { lp: 3500, hp: 500 }); }],
  plastic: [0.2, (d, sr) => { mode(d, sr, 430, 0.6, 0.011); mode(d, sr, 1020, 0.4, 0.007); nz(d, sr, 1, 0.009, { bp: 1400, q: 0.8 }); }],
  paper: [0.5, (d, sr) => { nz(d, sr, 1, 0.04, { lp: 450 }); nz(d, sr, 0.5, 0.06, { hp: 3500, grain: 0.002, att: 0.002 }); }],
  cloth: [0.6, (d, sr) => { nz(d, sr, 1, 0.07, { lp: 320, att: 0.015 }); nz(d, sr, 0.12, 0.05, { bp: 1500, q: 0.5, att: 0.02 }); }],
  plush: [0.6, (d, sr) => { nz(d, sr, 1, 0.08, { lp: 200, att: 0.02 }); mode(d, sr, 85, 0.5, 0.05, 0, 0, 0.03, 0.015); }],
  stone: [0.4, (d, sr) => { mode(d, sr, 105, 1, 0.045); mode(d, sr, 190, 0.5, 0.03); nz(d, sr, 0.9, 0.03, { lp: 3000, hp: 500, grain: 0.002 }); nz(d, sr, 0.6, 0.004, { lp: 5000 }); }],
  plant: [0.9, (d, sr) => { nz(d, sr, 1, 0.12, { hp: 2500, grain: 0.005, att: 0.02 }); nz(d, sr, 0.4, 0.08, { bp: 1200, q: 0.6, att: 0.03 }); }],
  rubber: [0.7, (d, sr) => { mode(d, sr, 150, 1, 0.11, 0, 1.3, 0.035); mode(d, sr, 300, 0.3, 0.06, 0, 1.3, 0.035); nz(d, sr, 0.4, 0.008, { lp: 900 }); }],
  // 壊れる音
  x_glass: [1.5, (d, sr) => {
    nz(d, sr, 1, 0.05, { hp: 2200, grain: 0.002 }); nz(d, sr, 0.45, 0.28, { hp: 5000, grain: 0.004 }); mode(d, sr, 320, 0.5, 0.02);
    for (let i = 0; i < 11; i++) { const t0 = 0.02 + rnd() ** 1.5; mode(d, sr, rr(2400, 8200), rr(0.2, 0.55) * (1.2 - t0), rr(0.04, 0.14), t0); nz(d, sr, 0.15, 0.002, { hp: 6000, t0 }); }
  }],
  x_ceramic: [1.1, (d, sr) => {
    nz(d, sr, 1, 0.04, { bp: 2200, q: 0.8, grain: 0.003 }); mode(d, sr, 700, 0.6, 0.04);
    for (let i = 0; i < 7; i++) { const t0 = 0.02 + rnd() ** 1.4 * 0.6; mode(d, sr, rr(1200, 3600), rr(0.25, 0.6) * (1 - t0), rr(0.03, 0.07), t0); nz(d, sr, 0.3, 0.004, { lp: 3000, hp: 400, t0 }); }
  }],
  x_wood: [0.8, (d, sr) => {
    nz(d, sr, 1, 0.012, { lp: 4000 }); mds(d, sr, 220, [[1, 0.8, 0.045], [2.45, 0.6, 0.03], [3.95, 0.4, 0.02]]);
    for (let i = 0; i < 7; i++) { const t0 = 0.03 + rnd() * 0.4; nz(d, sr, rr(0.3, 0.7), 0.006, { bp: rr(1200, 3500), q: 2, t0 }); mode(d, sr, rr(500, 1400), 0.3, 0.012, t0); }
  }],
  x_metal: [1.8, (d, sr) => {
    mds(d, sr, 310, [[1, 1, 0.5], [2.76, 0.7, 0.4], [5.4, 0.5, 0.25], [8.93, 0.3, 0.15]]); mds(d, sr, 470, [[1, 0.4, 0.3], [2.9, 0.3, 0.2]], 0.11);
    nz(d, sr, 0.9, 0.08, { bp: 1800, q: 1, grain: 0.004 }); nz(d, sr, 0.5, 0.004, { hp: 2500, t0: 0.11 });
  }],
  x_plastic: [0.5, (d, sr) => {
    nz(d, sr, 1, 0.006, { bp: 2500, q: 1.2 }); mode(d, sr, 600, 0.6, 0.012); mode(d, sr, 1500, 0.4, 0.008);
    for (const t0 of [0.05, 0.12, 0.21]) { nz(d, sr, 0.4, 0.005, { bp: rr(1500, 3000), q: 1.5, t0 }); mode(d, sr, rr(700, 1100), 0.25, 0.01, t0); }
  }],
  x_paper: [0.9, (d, sr) => { nz(d, sr, 1, 0.16, { hp: 1800, grain: 0.0025, att: 0.02 }); nz(d, sr, 0.6, 0.05, { lp: 400 }); }],
  x_cloth: [0.9, (d, sr) => { nz(d, sr, 0.6, 0.1, { bp: 1400, q: 0.7, grain: 0.0035, att: 0.01 }); nz(d, sr, 1, 0.09, { lp: 260, att: 0.02 }); }],
  x_plush: [0.9, (d, sr) => { nz(d, sr, 1, 0.12, { lp: 200, att: 0.02 }); nz(d, sr, 0.2, 0.09, { bp: 1200, q: 0.7, grain: 0.004, att: 0.02 }); }],
  x_stone: [1.1, (d, sr) => {
    mode(d, sr, 95, 1, 0.06); nz(d, sr, 1, 0.05, { lp: 2500, hp: 300, grain: 0.003 });
    for (let i = 0; i < 8; i++) { const t0 = 0.05 + rnd() * 0.65; nz(d, sr, rr(0.3, 0.7) * (1 - t0), 0.008, { bp: rr(900, 2800), q: 3, t0 }); }
  }],
  x_plant: [1.0, (d, sr) => { nz(d, sr, 0.8, 0.2, { hp: 3000, grain: 0.006, att: 0.03 }); nz(d, sr, 1, 0.004, { bp: 2200, q: 2, t0: 0.04 }); mode(d, sr, 700, 0.5, 0.01, 0.04); }],
  x_can: [0.7, (d, sr) => {
    nz(d, sr, 0.7, 0.1, { bp: 3500, q: 1, grain: 0.002 });
    for (let i = 0; i < 9; i++) { const t0 = rnd() * 0.35; mode(d, sr, rr(1200, 3800), rr(0.3, 0.8), rr(0.012, 0.03), t0); nz(d, sr, 0.4, 0.005, { hp: 3000, t0 }); }
  }],
  x_rubber: [0.6, (d, sr) => { mode(d, sr, 220, 1, 0.08, 0, 2, 0.03); nz(d, sr, 0.7, 0.01, { lp: 3000 }); nz(d, sr, 0.5, 0.06, { lp: 800, att: 0.01, t0: 0.03 }); }],
  // 足音
  st_asphalt: [0.25, (d, sr) => { nz(d, sr, 1, 0.018, { lp: 1400, hp: 150 }); nz(d, sr, 0.25, 0.03, { hp: 2500, grain: 0.002 }); }],
  st_tile: [0.15, (d, sr) => { nz(d, sr, 0.8, 0.006, { hp: 1200, lp: 6000 }); mode(d, sr, 1300, 0.3, 0.008); mode(d, sr, 620, 0.4, 0.012); }],
  st_gravel: [0.4, (d, sr) => {   // 玉砂利: 小石どうしが当たる細かい粒
    for (let i = 0; i < 18; i++) nz(d, sr, rr(0.4, 1), rr(0.003, 0.008), { bp: rr(1400, 5200), q: rr(1.5, 4), t0: rnd() ** 1.3 * 0.17 });
    nz(d, sr, 0.35, 0.06, { hp: 1500, grain: 0.0015 }); nz(d, sr, 0.5, 0.03, { lp: 500 });
  }],
  st_metal: [0.9, (d, sr) => {    // マンホール: 鋳鉄のふたが鳴って少し踊る
    mds(d, sr, 205, [[1, 1, 0.16], [2.3, 0.7, 0.12], [3.9, 0.4, 0.07], [6.1, 0.25, 0.04]]); nz(d, sr, 0.8, 0.006, { lp: 3000 });
    mode(d, sr, 310, 0.3, 0.08, 0.05); nz(d, sr, 0.3, 0.004, { lp: 2500, t0: 0.05 });
  }],
  st_water: [0.7, (d, sr) => {
    nz(d, sr, 1, 0.1, { bp: 1400, q: 0.5, att: 0.008 }); nz(d, sr, 0.5, 0.05, { hp: 3500, grain: 0.004 });
    for (let i = 0; i < 3; i++) mode(d, sr, rr(500, 900), 0.4, 0.02, rr(0.03, 0.15), -0.4, 0.015);
  }],
  st_sand: [0.5, (d, sr) => { nz(d, sr, 1, 0.055, { bp: 1300, q: 0.5, att: 0.012 }); nz(d, sr, 0.3, 0.07, { hp: 3000, grain: 0.003, att: 0.01 }); }],
  // 小物
  coin: [0.5, (d, sr) => { for (const t0 of [0, 0.075]) mds(d, sr, 3900, [[1, 1, 0.07], [1.56, 0.6, 0.05], [2.36, 0.35, 0.03]], t0); nz(d, sr, 0.3, 0.002, { hp: 5000 }); }],
  crunch: [0.3, (d, sr) => { nz(d, sr, 1, 0.05, { lp: 3200, hp: 350, grain: 0.003, att: 0.004 }); nz(d, sr, 0.5, 0.02, { lp: 700 }); }],
  drip: [0.12, (d, sr) => { mode(d, sr, 1700, 1, 0.012, 0, -0.35, 0.01); nz(d, sr, 0.3, 0.003, { hp: 3500 }); }],
  tick: [0.06, (d, sr) => { nz(d, sr, 0.8, 0.002, { hp: 2500 }); mode(d, sr, 2700, 0.5, 0.004); }],
  clack: [0.4, (d, sr) => { mds(d, sr, 165, [[1, 1, 0.05], [2.5, 0.5, 0.035], [5.8, 0.25, 0.02]]); nz(d, sr, 0.8, 0.012, { lp: 2600 }); }],
  thump: [0.5, (d, sr) => { mode(d, sr, 92, 1, 0.1, 0, 0.5, 0.03); nz(d, sr, 0.3, 0.01, { lp: 700 }); }],
  taiko: [1.3, (d, sr) => { mode(d, sr, 78, 1, 0.3, 0, 0.7, 0.04); mode(d, sr, 146, 0.4, 0.12, 0, 0.4, 0.03); nz(d, sr, 0.7, 0.012, { lp: 2800 }); nz(d, sr, 0.3, 0.05, { lp: 500 }); }],
  clap: [0.35, (d, sr) => { for (const t0 of [0, 0.009, 0.019]) nz(d, sr, 0.8, 0.004, { bp: 1300, q: 1.3, t0 }); nz(d, sr, 0.7, 0.045, { bp: 1100, q: 0.9, t0: 0.02 }); }],
  bikebell: [1.3, (d, sr) => { for (const t0 of [0, 0.13]) { mds(d, sr, 2380, [[1, 1, 0.45], [2.1, 0.5, 0.25], [3.3, 0.3, 0.12]], t0); nz(d, sr, 0.4, 0.002, { hp: 5000, t0 }); } }],
  suzu: [1.2, (d, sr) => {        // 鈴: 高い金属粒がばらばらに鳴る
    for (let i = 0; i < 18; i++) { const t0 = rnd() ** 1.4 * 0.8; mode(d, sr, pick([3150, 4700, 6400, 8100]) * rr(0.97, 1.03), rr(0.3, 1) * (1 - t0 * 0.8), rr(0.03, 0.09), t0); nz(d, sr, 0.2, 0.002, { hp: 6000, t0 }); }
  }],
  bell: [8, (d, sr) => {          // 梵鐘: 非整数倍音 + うなり + 撞木の当たり
    for (const [r, a, tau, beat] of [[1, 1, 2.6, 0.55], [2.32, 0.7, 2.0, 0.9], [3.86, 0.45, 1.4, 1.4], [5.12, 0.3, 1.0, 0], [6.63, 0.2, 0.7, 0], [8.5, 0.12, 0.45, 0]]) {
      mode(d, sr, 116 * r, a, tau, 0, 0, 0.03, 0.004); if (beat) mode(d, sr, 116 * r + beat, a * 0.6, tau, 0, 0, 0.03, 0.004);
    }
    nz(d, sr, 0.8, 0.03, { lp: 700 }); mode(d, sr, 58, 0.5, 0.12);
  }],
  // 環境ループ (両端が無音になる形にして継ぎ目を消す)
  cicada: [4, (d, sr) => {
    nz(d, sr, 1, 1e6, { bp: 5300, q: 9 }); nz(d, sr, 0.6, 1e6, { bp: 7400, q: 12 });
    for (let i = 0; i < d.length; i++) { const t = i / sr; d[i] *= (0.5 - 0.5 * Math.cos((TAU * t) / 4)) * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(TAU * 92 * t)) ** 2); }
  }],
  cricket: [3, (d, sr) => {
    const pulse = (t0, f, a, len) => { const i0 = (t0 * sr) | 0, n = (len * sr) | 0; for (let i = 0; i < n && i0 + i < d.length; i++) d[i0 + i] += a * Math.sin((TAU * f * i) / sr) * Math.sin((Math.PI * i) / n) ** 2; };
    for (let k = 0; k < 4; k++) for (let j = 0; j < 4; j++) pulse(0.12 + k * 0.75 + j * 0.021, 4350, 1, 0.014);
    for (let k = 0; k < 3; k++) for (let j = 0; j < 6; j++) pulse(0.5 + k + j * 0.03, 3100, 0.45, 0.02);
  }],
  // 楽器
  koto: [3, (d, sr) => { pluck(d, sr, 'koto', 293.66, 0.9965, 3500); }],
  shami: [1.2, (d, sr) => { pluck(d, sr, 'shami', 220, 0.988, 6000); nz(d, sr, 0.25, 0.015, { lp: 900 }); }],
  biwa: [2.4, (d, sr) => { pluck(d, sr, 'biwa', 110, 0.991, 4200); for (let i = 0; i < d.length; i++) { const t = i / sr; d[i] = Math.tanh(d[i] * 2.2) * 0.7 + 0.12 * Math.sin(TAU * 880 * t) * Math.sin(TAU * 110 * t) * Math.exp(-t / 0.5); } nz(d, sr, 0.5, 0.012, { lp: 1600 }); }],
  piano: [3.4, (d, sr) => { for (let h = 1; h <= 9; h++) { const f = 261.63 * h * Math.sqrt(1 + 0.0004 * h * h); if (f < sr * 0.45) for (const q of [-0.35, 0.3]) mode(d, sr, f + q, 0.6 / h ** 1.15, 1.25 / (1 + h * 0.35), 0, 0, 0.03, 0.003); } nz(d, sr, 0.12, 0.018, { lp: 1200 }); }],
  sho: [4.2, (d, sr) => { for (let h = 1; h <= 9; h++) { const w = TAU * 440 * h / sr, a = [0, 1, 0.55, 0.7, 0.35, 0.4, 0.2, 0.22, 0.1, 0.1][h]; for (let i = 0; i < d.length; i++) d[i] += a * Math.sin(w * i + h); } for (let i = 0; i < d.length; i++) { const t = i / sr, u = clamp(t / 0.7, 0, 1), v = clamp((4.2 - t) / 1.3, 0, 1); d[i] *= u * u * (3 - 2 * u) * v * v * (3 - 2 * v); } }],
  tsuchi: [1.5, (d, sr) => { let ph = 0; for (let i = 0; i < d.length; i++) { const t = i / sr, e = clamp(t / 0.06, 0, 1) * clamp((1.5 - t) / 0.5, 0, 1); ph += TAU * 440 * (1 + 0.006 * Math.sin(TAU * 4.6 * t) * clamp(t * 2, 0, 1) - 0.03 * Math.exp(-t / 0.04)) / sr; d[i] = (Math.sin(ph) + 0.1 * Math.sin(ph * 2) + 0.05 * Math.sin(ph * 3)) * e; } const w = new Float32Array(d.length); nz(w, sr, 0.35, 1e6, { bp: 900, q: 0.8, att: 0.05 }); for (let i = 0; i < d.length; i++) d[i] += w[i] * clamp((1.5 - i / sr) / 0.5, 0, 1) * 0.35; }],
  ep: [3.2, (d, sr) => {          // エレピ: 1:1 FM + 短い金属音
    for (let i = 0; i < d.length; i++) { const t = i / sr, p = TAU * 196 * t; d[i] = Math.sin(p + (1.4 * Math.exp(-t / 0.3) + 0.25) * Math.sin(p)) * Math.exp(-t / 1.1) * Math.min(1, t / 0.004) + 0.1 * Math.sin(p * 14) * Math.exp(-t / 0.05); }
  }],
  bellfm: [2.6, (d, sr) => {      // 鐘ふう FM
    for (let i = 0; i < d.length; i++) { const t = i / sr, p = TAU * 523.25 * t; d[i] = Math.sin(p + (1.1 * Math.exp(-t / 0.25) + 0.1) * Math.sin(p * 3.5)) * Math.exp(-t / 0.8) * Math.min(1, t / 0.003) + 0.3 * Math.sin(p * 2.004) * Math.exp(-t / 0.5); }
  }],
  marimba: [1.4, (d, sr) => { mds(d, sr, 261.63, [[1, 1, 0.3], [4, 0.25, 0.07], [10, 0.08, 0.02]]); nz(d, sr, 0.25, 0.005, { lp: 1800 }); }],
  pad: [5.5, (d, sr) => {         // ゆっくり立ち上がるやわらかい持続音
    for (let h = 1; h <= 4; h++) for (const det of [-1, 1]) {
      const w = (TAU * 196 * h * (1 + det * 0.0017)) / sr, a = 1 / h ** 1.7, ph = rnd() * TAU;
      for (let i = 0; i < d.length; i++) d[i] += a * Math.sin(w * i + ph);
    }
    for (let i = 0; i < d.length; i++) { const t = i / sr, u = clamp(t / 1.3, 0, 1), v = clamp((5.5 - t) / 2.5, 0, 1); d[i] *= u * u * (3 - 2 * u) * v * v * (3 - 2 * v); }
  }],
  bass: [1.8, (d, sr) => { mode(d, sr, 65.41, 1, 0.5, 0, 0, 0.03, 0.006); mode(d, sr, 130.82, 0.35, 0.3, 0, 0, 0.03, 0.006); mode(d, sr, 196.23, 0.1, 0.15, 0, 0, 0.03, 0.006); }],
};

// 名前から AudioBuffer を得る (初回だけ焼く)
function S(name) {
  if (bank[name]) return bank[name];
  const r = R[name], sr = ctx.sampleRate, n = (r[0] * sr) | 0;
  const buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0);
  r[1](d, sr);
  let pk = 1e-6;
  for (let i = 0; i < n; i++) { const a = Math.abs(d[i]); if (a > pk) pk = a; }
  const k = 0.9 / pk, f = Math.min(n, (0.03 * sr) | 0);
  for (let i = 0; i < n; i++) d[i] *= k * Math.min(1, (n - i) / f);   // 正規化と末尾フェード
  return (bank[name] = buf);
}

// ---------- 発音の土台 ----------
function filt(type, f, q) {
  const b = ctx.createBiquadFilter();
  b.type = type; b.frequency.value = f; b.Q.value = q;
  return b;
}
// バッファを鳴らす。gain を渡すと音量ノードを一つ挟む
function play(buf, t, rate, dest, gain) {
  const s = ctx.createBufferSource();
  s.buffer = buf; s.playbackRate.value = rate || 1;
  if (gain != null && gain !== 1) {
    const g = ctx.createGain();
    g.gain.value = gain; s.connect(g); g.connect(dest);
    s.onended = () => { try { g.disconnect(); } catch (e) { /* 無視 */ } };
  } else s.connect(dest);
  s.start(t);
  return s;
}
const pn = (inst, midi, t, dest, vel) => play(S(inst), t, mtof(midi) / tune[inst], dest, vel);
function loopSrc(buf) {
  const s = ctx.createBufferSource();
  s.buffer = buf; s.loop = true; s.start(0, rnd() * buf.duration);
  return s;
}
// 連打よけ: 直前の発音から sec 以内なら true
function lim(key, sec) {
  const t = ctx.currentTime;
  if (t - (lastT[key] ?? -9) < sec) return true;
  lastT[key] = t;
  return false;
}
// 聞き手からの距離で音量、向きで左右を決める。範囲外は null
function pos(x, y, z, v, far = 1) {
  const dx = x - L.x, dy = y - L.y, dz = z - L.z, d = Math.hypot(dx, dy, dz), max = RANGE * far;
  if (!(d < max)) return null;
  const ref = REF * far, h = Math.hypot(dx, dz);
  return {
    d, g: v * (ref / (ref + d)) * (1 - (d / max) ** 2),
    pan: h < 0.05 ? 0 : ((dx * -L.fz + dz * L.fx) / h) * Math.min(1, h / 3) * 0.9,
  };
}
function sweep(t) {
  for (let i = voices.length - 1; i >= 0; i--) {
    if (voices[i].end < t) { try { voices[i].tail.disconnect(); } catch (e) { /* 無視 */ } voices.splice(i, 1); }
  }
}
// 発音枠 (gain → pan → 出力)。枠がいっぱいなら一番小さい音を捨てる。pan=null は定位なし
function vox(level, pan, dur, wet) {
  if (!(level > 0.003)) return null;
  const t = ctx.currentTime;
  if (voices.length >= MAXV) sweep(t);
  if (voices.length >= MAXV) {
    let q = 0;
    for (let i = 1; i < voices.length; i++) if (voices[i].lv < voices[q].lv) q = i;
    if (voices[q].lv >= level) return null;
    const o = voices.splice(q, 1)[0];
    o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0, t, 0.008);
    setTimeout(() => { try { o.tail.disconnect(); } catch (e) { /* 無視 */ } }, 80);
  }
  const g = ctx.createGain();
  let tail = g;
  g.gain.value = level;
  if (pan !== null && ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = clamp(pan, -1, 1); g.connect(p); tail = p;
  }
  tail.connect(dry);
  if (wet) tail.connect(send);
  voices.push({ g, tail, end: t + dur + 0.15, lv: level });
  return g;
}
// オシレータ1本を区間ごとに鳴らす。seg = [開始, 長さ, f0, f1, 音量, 途中の高さ]
function tones(dest, type, segs, t0, a = 0.006, r = 0.03) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  let end = t0;
  o.type = type; g.gain.value = 0;
  for (const [st, du, f0, f1 = f0, amp = 1, fm] of segs) {
    const t = t0 + st, aa = Math.min(a, du * 0.4), rl = Math.min(r, du * 0.5);
    o.frequency.setValueAtTime(f0, t);
    if (fm) o.frequency.exponentialRampToValueAtTime(fm, t + du * 0.35);
    o.frequency.exponentialRampToValueAtTime(f1, t + du);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + aa);
    g.gain.setValueAtTime(amp, t + du - rl); g.gain.linearRampToValueAtTime(0, t + du);
    end = t + du;
  }
  o.connect(g); g.connect(dest); o.start(t0); o.stop(end + 0.02);
  return g;
}

// ---------- 初期化 ----------
function init() {
  if (ctx) { try { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); } catch (e) { /* 無視 */ } return; }
  try {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return;
    const c = new AC({ latencyHint: 'interactive' }), sr = c.sampleRate, n = (3 * sr) | 0;
    master = c.createGain(); master.gain.value = muted ? 0 : vol;
    const comp = c.createDynamicsCompressor();
    // 打撃の立ち上がりをつぶさないよう、効きは浅く。最後に柔らかく頭を丸めて 1 を超えさせない
    comp.threshold.value = -7; comp.knee.value = 6; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.18;
    master.connect(comp);
    try {
      const ws = c.createWaveShaper(), cv = new Float32Array(1025);
      for (let i = 0; i < 1025; i++) { const x = i / 512 - 1, a = Math.abs(x); cv[i] = Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.38 * Math.tanh((a - 0.6) / 0.38)); }
      ws.curve = cv; comp.connect(ws); ws.connect(c.destination);
    } catch (e) { comp.connect(c.destination); }
    dry = c.createGain(); dry.connect(master);
    send = c.createGain(); send.gain.value = 0.2;
    try {   // 小さな部屋の残響 (減衰ノイズの畳み込み)
      const ir = c.createBuffer(2, (1.5 * sr) | 0, sr);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        let lp = 0;
        for (let i = (0.012 * sr) | 0; i < d.length; i++) { const t = i / sr; lp += (rnd() * 2 - 1 - lp) * (0.55 - 0.27 * t); d[i] = lp * Math.exp(-t / 0.32); }
      }
      const cv = c.createConvolver();
      cv.buffer = ir; send.connect(cv); cv.connect(master);
    } catch (e) {   // 使えなければ遅延のくり返しで代用
      const dl = c.createDelay(0.5), fb = c.createGain();
      dl.delayTime.value = 0.083; fb.gain.value = 0.42;
      send.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(master);
    }
    // 白色ノイズと褐色ノイズ (褐色は両端をつないでループできるようにする)
    white = c.createBuffer(1, n, sr);
    const w = white.getChannelData(0);
    for (let i = 0; i < n; i++) w[i] = rnd() * 2 - 1;
    const fd = (0.2 * sr) | 0, tmp = new Float32Array(n + fd);
    let b = 0, pk = 1e-6;
    for (let i = 0; i < n + fd; i++) { b = (b + 0.02 * (rnd() * 2 - 1)) / 1.02; tmp[i] = b; pk = Math.max(pk, Math.abs(b)); }
    brown = c.createBuffer(1, n, sr);
    const bd = brown.getChannelData(0);
    for (let i = 0; i < n; i++) { const k = i < fd ? i / fd : 1; bd[i] = (tmp[i] * Math.sqrt(k) + (i < fd ? tmp[n + i] * Math.sqrt(1 - k) : 0)) * (0.9 / pk); }
    ctx = c;
    warm = Object.keys(R).reverse();   // update() で少しずつ先に焼く (素材の音が先)
    if (c.state === 'suspended') c.resume().catch(() => {});
  } catch (e) { ctx = null; }
}

// ---------- 物理: 当たる・壊れる・こする ----------
// 素材: [音量, 明るさの上限Hz, 残響に送るか, 壊れたあとに追いかける破片の数]
const MAT = {
  metal: [0.8, 9000, 1, 1], can: [0.55, 12000, 1, 2], wood: [0.9, 4500, 1, 2], glass: [0.6, 15000, 1, 3],
  ceramic: [0.7, 9000, 1, 3], plastic: [0.7, 5000, 0, 1], paper: [0.6, 8000, 0, 0], cloth: [0.7, 1600, 0, 0],
  stone: [0.95, 5000, 1, 2], plant: [0.4, 11000, 0, 1], rubber: [0.8, 2600, 0, 0], plush: [0.6, 900, 0, 0],
};
const sizeRate = size => clamp((0.5 / clamp(num(size, 0.5), 0.1, 3)) ** 0.55, 0.37, 2.4) * rr(0.94, 1.06);

function impact(material, strength, x, y, z, size) {
  const k = MAT[material] ? material : 'plastic', m = MAT[k], s = clamp(num(strength, 0.5), 0, 1.5);
  const p = pos(x, y, z, m[0] * s ** 1.2);
  if (!p || p.g < 0.004 || lim(k, 0.04)) return;
  const rate = sizeRate(size), buf = S(k), v = vox(p.g, p.pan, buf.duration / rate, m[2]);
  if (!v) return;
  // 強いほど明るく、遠いほどこもる
  const f = filt('lowpass', clamp((m[1] * (0.2 + s * 1.1)) / (1 + p.d / 30), 250, 18000), 0.5);
  f.connect(v); play(buf, ctx.currentTime, rate, f);
}

function shatter(material, x, y, z, size) {
  const k = MAT[material] ? material : 'plastic', m = MAT[k];
  const p = pos(x, y, z, m[0] * 1.25, 1.3);
  if (!p || lim('x_' + k, 0.08)) return;
  const rate = clamp(sizeRate(size), 0.55, 1.7), buf = S('x_' + k), t = ctx.currentTime;
  const v = vox(p.g, p.pan, buf.duration / rate + 0.9, m[2]);
  if (!v) return;
  play(buf, t, rate, v);
  if (m[3]) {   // 毎回ちがう破片を少し足す
    const fg = ctx.createGain(), piece = S(k);
    fg.gain.value = 0.3; fg.connect(v);
    for (let i = 0; i < m[3]; i++) play(piece, t + rr(0.08, 0.7), rate * rr(1.3, 2.5), fg);
  }
}

// こする音: [フィルタ, 周波数, Q, 音量]
const SCR = {
  metal: ['bandpass', 3200, 6, 0.5], can: ['bandpass', 4200, 4, 0.35], wood: ['bandpass', 750, 1.5, 0.6], glass: ['bandpass', 5600, 7, 0.3],
  ceramic: ['bandpass', 2600, 4, 0.4], plastic: ['bandpass', 1700, 1.2, 0.45], paper: ['highpass', 2500, 0.7, 0.2], cloth: ['lowpass', 700, 0.7, 0.4],
  stone: ['bandpass', 1100, 0.8, 0.7], plant: ['highpass', 3500, 0.7, 0.15], rubber: ['bandpass', 900, 5, 0.4], plush: ['lowpass', 450, 0.7, 0.3],
};
function scrape(material, speed, x, y, z) {
  const k = SCR[material] ? material : 'plastic', c = SCR[k], sp = clamp(num(speed, 0.5), 0, 1);
  const p = pos(x, y, z, c[3] * (0.4 + 1.1 * sp));
  if (!p || lim('s_' + k, 0.07)) return;
  const t = ctx.currentTime, v = vox(p.g, p.pan, 0.2, 0);
  if (!v) return;
  const f = filt(c[0], c[1] * (0.7 + 0.6 * sp) * rr(0.9, 1.1), c[2]), s = ctx.createBufferSource();
  s.buffer = white; s.loop = true;
  v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(p.g, t + 0.025); v.gain.linearRampToValueAtTime(0, t + 0.16);
  s.connect(f); f.connect(v); s.start(t, rnd() * 2.5); s.stop(t + 0.18);
}

// ---------- 足音 ----------
// 路面: [波形, 再生速度, 音量]
const STEP = {
  asphalt: ['st_asphalt', 1, 0.6], tile: ['st_tile', 1, 0.7], gravel: ['st_gravel', 1, 0.9], grass: ['plant', 1.2, 0.45], wood: ['wood', 0.7, 0.7],
  metal: ['st_metal', 1, 0.8], stone: ['stone', 1.35, 0.55], water: ['st_water', 1, 0.7], sand: ['st_sand', 1, 0.6],
};
/** ウインカーの、カチ・カチ */
function tick(on) { const v = vox(0.16, null, 0.12, 0.05); if (v) play(S('wood'), ctx.currentTime, on ? 2.5 : 2.0, v, 0.5); }
function step(surface, speed) {
  if (lim('step', 0.05)) return;
  const c = STEP[surface] || STEP.asphalt, sp = clamp(num(speed, 0.5), 0, 1), t = ctx.currentTime;
  const v = vox(0.15 + 0.12 * sp, null, 1, 0);
  if (!v) return;
  // 綿のつまった足の「ぽふ、ぽふ」が主役。路面の音は、毛ごしにこもって、うっすら聞こえるだけ
  const f = filt('lowpass', 900 + 500 * sp, 0.4), g = filt('lowpass', 1500 + 900 * sp, 0.3); f.connect(v); g.connect(v);
  play(S('plush'), t, rr(0.78, 0.92), f, 0.95); play(S('plush'), t + 0.045, rr(1.1, 1.3), f, 0.3);
  play(S(c[0]), t + 0.012, c[1] * rr(0.86, 1.0), g, c[2] * rr(0.2, 0.28));
}
function npcStep(x, y, z) {
  const p = pos(x, y, z, 0.12, 0.3);
  if (!p || lim('npc', 0.06)) return;
  const v = vox(p.g, p.pan, 0.3, 0);
  if (v) play(S('st_asphalt'), ctx.currentTime, rr(0.9, 1.3), v);
}

// ---------- 画面の効果音 ----------
function ui(name) {
  if (lim('ui_' + name, 0.03)) return;
  const t = ctx.currentTime, long = name === 'discover' || name === 'quest' || name === 'questdone';
  const v = vox(0.45, null, long ? 4 : 1.2, 1);
  if (!v) return;
  const N = (inst, m, dt, vel) => pn(inst, m, t + dt, v, vel);
  switch (name) {
    case 'open': N('marimba', 76, 0, 0.35); N('marimba', 81, 0.07, 0.4); break;
    case 'close': N('marimba', 81, 0, 0.35); N('marimba', 76, 0.07, 0.3); break;
    case 'select': N('marimba', 84, 0, 0.6); break;
    case 'discover': [69, 74, 76].forEach((m, i) => N('koto', m, i * 0.16, 0.5 + i * 0.1)); N('pad', 62, 0.1, 0.1); break;   // 箏ふうの三音
    case 'stamp': play(S('wood'), t, 0.55, v, 0.8); play(S('paper'), t + 0.01, 0.8, v, 0.5); break;
    case 'coin': play(S('coin'), t, 1, v, 0.5); play(S('coin'), t + 0.09, 1.33, v, 0.5); break;
    case 'quest': N('bellfm', 67, 0, 0.4); N('bellfm', 72, 0.15, 0.45); N('ep', 60, 0.15, 0.22); break;
    case 'questdone': [72, 76, 79, 84].forEach((m, i) => N('bellfm', m, i * 0.11, 0.38)); [60, 64, 67].forEach(m => N('ep', m, 0.44, 0.2)); break;
    case 'error': N('marimba', 52, 0, 0.5); N('marimba', 51, 0.13, 0.5); break;
    case 'camera': play(S('plastic'), t, 1.9, v, 0.6); play(S('tick'), t + 0.03, 0.8, v, 0.4); play(S('plastic'), t + 0.09, 1.4, v, 0.5); break;
    default: N('marimba', 79, 0, 0.25);
  }
}

// ---------- 声 ----------
const VOW = [[800, 1200], [320, 2300], [360, 1100], [520, 1900], [480, 880]];   // あいうえお
// 気分: [高さ倍率, 一音の長さ, 音量, 一音ごとの上がり下がり(半音)]
const VMOOD = { normal: [1, 0.08, 1, -0.2], surprised: [1.4, 0.07, 1.15, 1.3], angry: [0.78, 0.062, 1.4, -0.8], happy: [1.18, 0.075, 1.1, 0.2] };
function voice(seed, x, y, z, mood) {
  const p = pos(x, y, z, 0.5);
  if (!p || lim('voice', 0.05)) return;
  const sd = clamp(num(seed, 0.5), 0, 1), r = prng(((sd * 9973) | 0) * 131 + vcount++), M = VMOOD[mood] || VMOOD.normal;
  const base = 125 * 2 ** (sd * 1.5) * M[0], n = mood === 'surprised' ? 4 + ((r() * 2) | 0) : 4 + ((r() * 5) | 0);
  const segs = [], vw = [];
  let tt = 0;
  for (let i = 0; i < n; i++) {
    const last = i === n - 1, semi = (r() * 2 - 1) * 2.5 + M[3] * i + (mood === 'happy' ? (i % 2 ? 3 : -1) : 0);
    const f = base * 2 ** (semi / 12), du = M[1] * (0.8 + r() * 0.5) * (last ? 1.5 : 1);
    segs.push([tt, du, f, f * (last ? (mood === 'surprised' ? 1.25 : 0.85) : 1 + (r() - 0.5) * 0.12), i ? 0.75 + r() * 0.25 : 1]);
    vw.push([tt, VOW[(r() * 5) | 0]]);
    tt += du + 0.012 + (r() < 0.15 ? 0.06 : 0);
  }
  const t = ctx.currentTime, v = vox(p.g * M[2], p.pan, tt + 0.1, 0);
  if (!v) return;
  const k = 0.9 + sd * 0.4, b1 = filt('bandpass', 600, 4), b2 = filt('bandpass', 1500, 5);
  for (const [st, [f1, f2]] of vw) { b1.frequency.setValueAtTime(f1 * k, t + st); b2.frequency.setValueAtTime(f2 * k, t + st); }
  tones(b1, 'sawtooth', segs, t, 0.008, 0.025).connect(b2);
  b1.connect(v); b2.connect(v);
}
// くまの声: 低いのこぎり波をローパスで丸める
function bearVoice(kind) {
  const t = ctx.currentTime, j = rr(0.95, 1.06);
  const segs = { grunt: [[0, 0.17, 128, 96]], happy: [[0, 0.12, 130, 168], [0.16, 0.22, 160, 218]], effort: [[0, 0.11, 108, 142], [0.11, 0.24, 142, 98]], yawn: [[0, 1.25, 104, 86, 1, 176]] }[kind] || [[0, 0.17, 128, 96]];
  const v = vox(0.28, null, 1.6, 0);
  if (!v) return;
  const f = filt('lowpass', 480, 2.5);
  if (kind === 'yawn') { f.frequency.setValueAtTime(320, t); f.frequency.linearRampToValueAtTime(950, t + 0.5); f.frequency.linearRampToValueAtTime(300, t + 1.25); }
  f.connect(v);
  tones(f, 'sawtooth', segs.map(s => [s[0], s[1], s[2] * j, s[3] * j, s[4], s[5] && s[5] * j]), t, kind === 'yawn' ? 0.25 : 0.03, kind === 'yawn' ? 0.5 : 0.06);
}

// ---------- 場所のある単発音 ----------
// 焼いた波形を一つ鳴らすだけのもの
function one(name, x, y, z, v, far, rate, wet, lp) {
  const p = pos(x, y, z, v, far);
  if (!p || lim(name, 0.04)) return null;
  const buf = S(name), g = vox(p.g, p.pan, buf.duration / rate + 0.6, wet);
  if (!g) return null;
  let dest = g;
  if (lp) { dest = filt('lowpass', lp, 0.5); dest.connect(g); }
  play(buf, ctx.currentTime, rate, dest);
  return g;
}
const bell = (x, y, z) => { one('bell', x, y, z, 0.9, 4, rr(0.99, 1.01), 1); };
const suzu = (x, y, z) => { one('suzu', x, y, z, 0.5, 1, rr(0.95, 1.05), 1); };
const bikeBell = (x, y, z) => { one('bikebell', x, y, z, 0.6, 1, rr(0.97, 1.03), 1); };
function clap(x, y, z) {
  const g = one('clap', x, y, z, 0.6, 1, rr(0.95, 1.05), 1);
  if (g) play(S('clap'), ctx.currentTime + 0.42, rr(0.95, 1.05), g);
}
function taiko(x, y, z, strength) {
  const s = clamp(num(strength, 0.8), 0.05, 1.5);
  one('taiko', x, y, z, 0.9 * s, 2.5, rr(0.97, 1.03), 1, 500 + s * 5000);
}
function vending(x, y, z) {
  const g = one('coin', x, y, z, 0.5, 1, 1, 1), t = ctx.currentTime;
  if (!g) return;
  play(S('plastic'), t + 0.55, 0.45, g, 1.2); play(S('can'), t + 0.57, 0.6, g, 0.8); play(S('can'), t + 0.7, 0.7, g, 0.3);   // 缶が落ちる
}
function horn(x, y, z, kind) {
  const c = { car: [420, 1.26, 0.38, 2300, 'sawtooth'], truck: [185, 1.2, 0.75, 1500, 'sawtooth'], scooter: [760, 1.005, 0.24, 2800, 'square'] }[kind] || [420, 1.26, 0.38, 2300, 'sawtooth'];
  const p = pos(x, y, z, 0.35, 2.5);
  if (!p || lim('horn', 0.1)) return;
  const t = ctx.currentTime, v = vox(p.g, p.pan, c[2] + 0.3, 1);
  if (!v) return;
  const f = filt('lowpass', c[3], 1);
  f.connect(v);
  tones(f, c[4], [[0, c[2], c[0]]], t, 0.01, 0.04); tones(f, c[4], [[0, c[2], c[0] * c[1]]], t, 0.01, 0.04);
}
/** タイヤのすべる音 */
function skid(level, x, y, z) {
  const p = pos(x, y, z, 0.22 * level, 3); if (!p || p.g < 0.004) return;
  const t = ctx.currentTime, v = vox(p.g, p.pan, 0.3, 1); if (!v) return;
  const f = filt('bandpass', 1500 + level * 500, 6), a = ctx.createGain(); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(1, t + 0.05); a.gain.linearRampToValueAtTime(0, t + 0.26); a.connect(f); f.connect(v);
  tones(a, 'sawtooth', [[0, 0.26, 690 + rr(-40, 40)]], t, 0.02, 0.05);
}
/** すする・のむ音 */
function slurp(k = 1) {
  const t = ctx.currentTime, v = vox(0.32 * k, null, 1, 0); if (!v) return; const n = k < 1 ? 2 : 3;
  for (let i = 0; i < n; i++) {
    const s = t + i * (k < 1 ? 0.28 : 0.2), len = k < 1 ? 0.09 : 0.17, q = Math.floor(ctx.sampleRate * len), b = ctx.createBuffer(1, q, ctx.sampleRate), d = b.getChannelData(0), o = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    for (let j = 0; j < q; j++) d[j] = (Math.random() * 2 - 1) * Math.sin(j / q * Math.PI) * (0.6 + 0.4 * Math.sin(j * 0.011)); o.buffer = b; f.type = 'bandpass'; f.Q.value = k < 1 ? 5 : 1.6; f.frequency.setValueAtTime(k < 1 ? 520 : 1500, s); f.frequency.linearRampToValueAtTime(k < 1 ? 230 : 3400, s + len); o.connect(f); f.connect(v); o.start(s);
  }
}
function eat() {
  const t = ctx.currentTime, v = vox(0.4, null, 1, 0);
  if (v) for (let i = 0; i < 3; i++) play(S('crunch'), t + i * 0.21 + rr(0, 0.03), rr(0.8, 1.2), v, rr(0.7, 1));
}
// 動物
function crow(x, y, z) {
  const p = pos(x, y, z, 0.5, 2);
  if (!p || lim('crow', 0.3)) return;
  const t = ctx.currentTime, v = vox(p.g, p.pan, 1.4, 1), n = 2 + ((rnd() * 2) | 0), segs = [];
  if (!v) return;
  for (let i = 0; i < n; i++) segs.push([i * 0.38, 0.28, rr(540, 580), rr(400, 440), 1, 600]);
  const f = filt('bandpass', 1500, 1.4), lfo = ctx.createOscillator(), lg = ctx.createGain();
  // がらがら声: フィルタを細かく揺らす
  lfo.frequency.value = 67; lg.gain.value = 520; lfo.connect(lg); lg.connect(f.frequency);
  lfo.start(t); lfo.stop(t + n * 0.38 + 0.1);
  f.connect(v);
  tones(f, 'sawtooth', segs, t, 0.02, 0.08);
}
function cat(x, y, z) {
  const p = pos(x, y, z, 0.6);
  if (!p || lim('cat', 0.3)) return;
  const t = ctx.currentTime, v = vox(p.g, p.pan, 0.9, 0), j = rr(0.9, 1.15);
  if (!v) return;
  const f = filt('bandpass', 1100, 3);
  f.frequency.setValueAtTime(1000, t); f.frequency.linearRampToValueAtTime(2300, t + 0.2); f.frequency.linearRampToValueAtTime(900, t + 0.6);
  f.connect(v);
  tones(f, 'sawtooth', [[0, 0.6, 520 * j, 430 * j, 1, 830 * j]], t, 0.06, 0.2);
}
// 小鳥の声。kind 0=すずめ 1=二音のくり返し 2=長い笛 + 転がし
function chirp(v, t, kind) {
  const segs = [];
  if (kind === 1) { const a = rr(4200, 5200), n = 2 + ((rnd() * 3) | 0); for (let i = 0; i < n; i++) segs.push([i * 0.22, 0.07, a * 1.3, a * 1.28], [i * 0.22 + 0.09, 0.09, a, a * 0.98]); }
  else if (kind === 2) { const a = rr(1500, 1900); segs.push([0, 0.55, a, a * 1.04, 0.7], [0.62, 0.06, a * 1.5, a * 2.1], [0.7, 0.05, a * 2.3, a * 1.7], [0.77, 0.12, a * 1.9, a * 1.2]); }
  else { const n = 2 + ((rnd() * 4) | 0); for (let i = 0; i < n; i++) segs.push([i * 0.1 + rr(0, 0.02), 0.05, rr(5000, 6400), rr(3300, 3900), rr(0.6, 1)]); }
  tones(v, 'sine', segs, t, 0.006, 0.02);
}
function sparrow(x, y, z) {
  const p = pos(x, y, z, 0.22);
  if (!p || lim('sparrow', 0.1)) return;
  const v = vox(p.g, p.pan, 0.8, 1);
  if (v) chirp(v, ctx.currentTime, 0);
}
function crossing(x, y, z) {
  const p = pos(x, y, z, 0.3, 1.2);
  if (!p || lim('crossing', 0.2)) return;
  const v = vox(p.g, p.pan, 0.6, 1);
  if (v) tones(v, 'triangle', [[0, 0.15, 1318.5], [0.2, 0.17, 1046.5]], ctx.currentTime, 0.008, 0.05);   // ピ・ポ
}

// ---------- 駅 ----------
// 発車メロディ: 種から毎回同じ、どの実在の曲とも関係のない旋律を作る
function jingle(seed) {
  if (lim('jingle', 0.5)) return;
  const r = prng(Math.imul(num(seed, 1) | 0, 2654435761) + 7);
  const root = 67 + [0, 2, 3, 5, -2, -4, -5][(r() * 7) | 0], sc = r() < 0.5 ? [0, 2, 4, 7, 9] : [0, 2, 4, 5, 7, 9, 11];
  const n = 6 + ((r() * 4) | 0), len = sc.length, ds = [], du = [];
  let d = [0, 2, len > 5 ? 4 : 3][(r() * 3) | 0], sum = 0;
  for (let i = 0; i < n - 2; i++) {   // 前半は上へ、後半は下へ
    ds.push(d);
    const up = i < (n - 2) / 2, s = [1, 1, 2, -1][(r() * 4) | 0];
    d = clamp(d + (up ? s : -s), -2, len + 2);
  }
  const fin = Math.round(d / len) * len;
  ds.push(fin + (r() < 0.5 ? 1 : -1), fin);   // 隣の音から主音へ
  for (let i = 0; i < n - 1; i++) { du.push(r() < 0.35 ? 2 : 1); sum += du[i]; }
  const unit = clamp(2.7 / sum, 0.16, 0.36), t = ctx.currentTime + 0.02, v = vox(0.32, null, 5, 1);
  if (!v) return;
  const m = k => root + 12 * Math.floor(k / len) + sc[((k % len) + len) % len];
  let tt = 0;
  for (let i = 0; i < n; i++) {
    pn('bellfm', m(ds[i]), t + tt, v, i === n - 1 ? 0.55 : 0.42 + (i % 2 ? 0 : 0.06));
    if (i === 0) pn('bellfm', root - 12, t, v, 0.22);
    if (i === (n >> 1)) pn('bellfm', root - 17, t + tt, v, 0.18);                                         // 属音
    if (i === n - 1) [root - 12, root - 8, root - 5].forEach((q, j) => pn('bellfm', q, t + tt + j * 0.03, v, 0.2));   // 終わりの和音
    tt += (du[i] || 0) * unit;
  }
}
function announce() {
  if (lim('announce', 0.5)) return;
  const t = ctx.currentTime, v = vox(0.4, null, 3.5, 1);
  if (v) { pn('bellfm', 76, t, v, 0.5); pn('bellfm', 72, t + 0.48, v, 0.5); }
}

// ---------- 鳴りつづける音: 乗りもの ----------
const eng = { n: null, on: false, sp: 0, kind: 'car', key: '', tick: 0 };
function setEngine(on, speed, kind) {
  eng.on = !!on; eng.sp = clamp(num(speed, 0), 0, 1); eng.kind = kind === 'scooter' || kind === 'bicycle' ? kind : 'car';
  if (!eng.on && !eng.n) return;
  if (!eng.n) {
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = filt('lowpass', 200, 1.2), g = ctx.createGain();
    const nf = filt('bandpass', 500, 0.7), ng = ctx.createGain();
    o1.type = 'sawtooth'; o2.type = 'square'; g.gain.value = 0; ng.gain.value = 0;
    o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(dry);
    loopSrc(brown).connect(nf); nf.connect(ng); ng.connect(dry);
    o1.start(); o2.start();
    eng.n = { o1, o2, lp, g, nf, ng };
  }
  const s = eng.sp, k = eng.kind, key = `${eng.on}${k}${Math.round(s * 100)}`;
  if (key === eng.key) return;
  eng.key = key;
  const n = eng.n, t = ctx.currentTime, sc = k === 'scooter', bike = k === 'bicycle', f = sc ? 72 + s * 130 : 46 + s * 80;
  n.o1.frequency.setTargetAtTime(f, t, 0.08); n.o2.frequency.setTargetAtTime(f * (sc ? 2.01 : 0.502), t, 0.08);
  n.lp.frequency.setTargetAtTime(sc ? 480 + s * 1500 : 240 + s * 620, t, 0.1);
  n.g.gain.setTargetAtTime(eng.on && !bike ? (sc ? 0.035 + s * 0.04 : 0.05 + s * 0.05) : 0, t, 0.12);   // 自転車はエンジンなし
  n.nf.frequency.setTargetAtTime(bike ? 1500 : 380 + s * 900, t, 0.2);
  n.ng.gain.setTargetAtTime(eng.on ? s * (bike ? 0.05 : sc ? 0.06 : 0.11) : 0, t, 0.15);
}
const trn = { n: null, lv: 0, sp: 0, key: '', next: 0 };
function setTrain(level, speed) {
  trn.lv = clamp(num(level, 0), 0, 1); trn.sp = clamp(num(speed, 0), 0, 1);
  if (trn.lv <= 0 && !trn.n) return;
  if (!trn.n) {
    const lp = filt('lowpass', 120, 0.8), g = ctx.createGain(), o = ctx.createOscillator(), wf = filt('lowpass', 1200, 0.7), wg = ctx.createGain();
    g.gain.value = 0; wg.gain.value = 0; o.type = 'triangle';
    loopSrc(brown).connect(lp); lp.connect(g); g.connect(dry);
    o.connect(wf); wf.connect(wg); wg.connect(dry); o.start();
    trn.n = { lp, g, o, wg };
  }
  const key = `${Math.round(trn.lv * 100)}_${Math.round(trn.sp * 100)}`;
  if (key === trn.key) return;
  trn.key = key;
  const n = trn.n, t = ctx.currentTime, s = trn.sp;
  n.lp.frequency.setTargetAtTime(100 + s * 280, t, 0.2); n.g.gain.setTargetAtTime(trn.lv * (0.16 + 0.38 * s), t, 0.3);
  n.o.frequency.setTargetAtTime(170 + s * 520, t, 0.25); n.wg.gain.setTargetAtTime(trn.lv * s * (1 - s * 0.7) * 0.05, t, 0.3);   // モーターのうなり
}
function updVehicles(t) {
  if (trn.lv > 0.01 && trn.sp > 0.02) {   // レールの継ぎ目「ガタン・ゴトン」
    if (trn.next < t) trn.next = t + 0.05;
    if (trn.next < t + 0.15) {
      const per = 0.55 / (0.1 + trn.sp), v = vox(trn.lv * 0.32, null, 0.8, 0);
      if (v) { play(S('clack'), trn.next, rr(0.95, 1.05), v); play(S('clack'), trn.next + Math.min(0.17, per * 0.3), rr(0.85, 0.95), v, 0.8); }
      trn.next += per;
    }
  }
  if (eng.on && eng.kind === 'bicycle' && eng.sp > 0.03 && t >= eng.tick) {   // チェーンの音
    eng.tick = t + 0.085 / (0.15 + eng.sp);
    const v = vox(0.05 + eng.sp * 0.04, null, 0.1, 0);
    if (v) play(S('tick'), t, rr(0.9, 1.2), v);
  }
}

// ---------- 鳴りつづける音: 環境 ----------
const AMBV = { city: 0.28, crowd: 0.3, water: 0.36, wind: 0.42, rain: 0.075, cicada: 0.14, night: 0.15 };
const amb = { tgt: {}, node: {}, last: {}, mul: { crowd: 1, wind: 1 }, tick: 0 };
function ambLayer(k) {
  if (amb.node[k]) return amb.node[k];
  const g = ctx.createGain();
  let f = null;
  g.gain.value = 0; g.connect(dry);
  if (k === 'city') { f = filt('lowpass', 210, 0.7); loopSrc(brown).connect(f); f.connect(g); }                 // 遠い車の低いうなり
  else if (k === 'crowd') { const f2 = filt('lowpass', 1700, 0.7); f = filt('bandpass', 600, 0.9); loopSrc(white).connect(f); f.connect(f2); f2.connect(g); }
  else if (k === 'water') {   // ゆっくり寄せては返す
    const am = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    f = filt('bandpass', 800, 0.6); am.gain.value = 0.55; lfo.frequency.value = 0.27; lg.gain.value = 0.4;
    lfo.connect(lg); lg.connect(am.gain); lfo.start();
    loopSrc(white).connect(f); f.connect(am); am.connect(g);
  }
  else if (k === 'wind') { f = filt('bandpass', 420, 1.4); loopSrc(white).connect(f); f.connect(g); }
  else if (k === 'rain') { f = filt('highpass', 3800, 0.7); loopSrc(white).connect(f); f.connect(g); }
  else loopSrc(S(k === 'cicada' ? 'cicada' : 'cricket')).connect(g);
  return (amb.node[k] = { g, f });
}
function setAmbient(a) {
  for (const k of ['city', 'crowd', 'nature', 'water', 'wind', 'rain', 'cicada', 'night']) amb.tgt[k] = clamp(num(a && a[k], 0), 0, 1);
}
function updAmbient(dt, t) {
  const T = amb.tgt, wob = (amb.tick -= dt) <= 0;
  if (wob) { amb.tick = 0.3; amb.mul.crowd = rr(0.7, 1.25); amb.mul.wind = rr(0.45, 1.3); }
  for (const k in AMBV) {
    const a = T[k] || 0;
    if (a <= 0 && !amb.node[k]) continue;
    const n = ambLayer(k), v = a * AMBV[k] * (amb.mul[k] || 1);
    if (Math.abs(v - (amb.last[k] || 0)) > 0.003) { n.g.gain.setTargetAtTime(v, t, 0.33); amb.last[k] = v; }   // 約1秒でなじむ
    if (wob && a > 0 && k === 'crowd') n.f.frequency.setTargetAtTime(rr(420, 900), t, 0.5);                    // ざわめきのゆらぎ
    if (wob && a > 0 && k === 'wind') n.f.frequency.setTargetAtTime(rr(260, 800), t, 1.2);
  }
  if (T.nature > 0 && rnd() < dt * T.nature * 0.8) {   // 鳥のさえずり
    const v = vox(rr(0.03, 0.09) * Math.sqrt(T.nature), rr(-0.9, 0.9), 1.2, 1);
    if (v) chirp(v, t, (rnd() * 3) | 0);
  }
  if (T.rain > 0 && rnd() < dt * T.rain * 9) {         // 近くの雨つぶ
    const v = vox(rr(0.03, 0.09) * T.rain, rr(-1, 1), 0.2, 0);
    if (v) play(S('drip'), t, rr(0.6, 1.8), v);
  }
}

// ---------- 自動で続く音楽 ----------
const PENTA = [0, 2, 4, 7, 9], INSEN = [0, 1, 5, 7, 8], MINYO = [0, 3, 5, 7, 10];
const deg = (sc, root, d) => root + 12 * Math.floor(d / 5) + sc[((d % 5) + 5) % 5];
const mus = { mood: 'off', vol: 0, bus: {}, out: null, dest: null, next: 0, step: 0, A: null, B: null, d: 0, ph: 0, mel: 76 };
// 2小節ぶんの動機 (音階の何番目か、休みは null)
function motif(dens, lo, hi) {
  const m = [];
  let d = (lo + hi) >> 1;
  for (let i = 0; i < 16; i++) m.push(rnd() < dens * (i % 2 ? 0.55 : 1) ? (d = clamp(d + pick([-2, -1, -1, 1, 1, 2]), lo, hi)) : null);
  return m;
}
// A A' B A の形で動機を返す
function phrase(bar, st, dens, lo, hi) {
  if (!mus.A || (bar % 8 === 0 && st === 0)) { mus.A = motif(dens, lo, hi); mus.B = motif(dens * 0.8, lo + 1, hi + 1); }
  const b = bar % 8;
  return (b === 4 || b === 5 ? mus.B : mus.A)[(bar % 2) * 8 + st];
}
function note(inst, midi, t, vel) {
  const buf = S(inst);
  play(buf, t + rnd() * 0.006, midi ? mtof(midi) / tune[inst] : 1, mus.dest, vel * rr(0.85, 1.1));
}
// 夜: [低音, 根音なしの和音, 上で使う色の音]。隣の和音と共通音を保つ
const NIGHT = [
  [38, [53, 57, 60, 64], [76, 81, 72, 77]], [43, [53, 57, 59, 64], [81, 76, 74, 71]], [36, [52, 55, 59, 62], [74, 76, 79, 71]], [45, [52, 55, 59, 60], [71, 72, 76, 79]],
  [41, [52, 55, 57, 60], [76, 79, 81, 72]], [40, [52, 55, 59, 62], [74, 79, 71, 76]], [38, [53, 57, 60, 64], [76, 81, 72, 77]], [43, [53, 57, 60, 62], [81, 72, 74, 77]],
];
const RIDE = [[45, [57, 61, 64, 68]], [42, [57, 61, 64, 66]], [38, [57, 61, 62, 66]], [40, [56, 59, 61, 64]]];
const MOOD = {
  day: { bpm: 92, sw: 0.14, seq(st, bar, t) {       // 明るいペンタトニックのマリンバ
    const c = bar % 4, m = phrase(bar, st, 0.5, -3, 3);
    if (st === 0) [[55, 60, 64], [57, 60, 64], [57, 60, 65], [55, 59, 62]][c].forEach(n => note('pad', n, t, 0.14));
    if (st === 0 || st === 3 || st === 6) note('bass', [48, 45, 41, 43][c] + (st === 3 ? 7 : 0), t, st ? 0.17 : 0.26);
    if (m !== null) note('marimba', deg(PENTA, 72, c === 3 && ((m % 5) + 5) % 5 === 0 ? m + 1 : m), t, st % 2 ? 0.3 : 0.42);   // G の上では C を避ける
  } },
  night: { bpm: 66, sw: 0.1, seq(st, bar, t) {      // エレピの 7th コード
    const [b, ch, col] = NIGHT[bar % 8];
    if (st === 0) { note('bass', b, t, 0.32); ch.forEach((n, i) => note('ep', n, t + i * 0.03, 0.24)); }
    if (st === 5 && rnd() < 0.5) ch.slice(1).forEach((n, i) => note('ep', n, t + i * 0.02, 0.14));
    if (st === 3 && rnd() < 0.3) note('bass', b + 7, t, 0.18);
    if (st > 0 && rnd() < (st % 2 ? 0.1 : 0.22)) {   // 前の音に近い色の音を選ぶ
      const near = col.slice().sort((p, q) => Math.abs(p - mus.mel) - Math.abs(q - mus.mel));
      mus.mel = near[rnd() < 0.55 ? 1 : rnd() < 0.5 ? 0 : 2];
      note('bellfm', mus.mel, t, 0.17);
    }
  } },
  shrine: { bpm: 52, seq(st, bar, t) {              // 持続音の上に箏がぽつぽつ
    if (st === 0) { note('pad', 50, t, bar % 2 ? 0.13 : 0.2); note('pad', bar % 2 ? 55 : 57, t, bar % 2 ? 0.1 : 0.15); }   // D+A と D+G を交互に
    if ((st === 0 || st === 4) && mus.ph === 0 && rnd() < 0.6) { mus.ph = 2 + ((rnd() * 4) | 0); if (rnd() < 0.4) note('koto', 50, t, 0.4); }
    if (mus.ph > 0 && (st % 2 === 0 || rnd() < 0.3)) {
      mus.d = clamp(mus.d + pick([-2, -1, -1, 1, 1, 2]), -3, 6);
      if (mus.ph === 1) mus.d = pick([0, 3, 5, -2].slice().sort((p, q) => Math.abs(p - mus.d) - Math.abs(q - mus.d)).slice(0, 2));   // 句の終わりは主音か五度
      if (rnd() < 0.2) note('koto', deg(INSEN, 62, mus.d + 1), t - 0.07, 0.22);   // 前打音
      note('koto', deg(INSEN, 62, mus.d), t, 0.5);
      mus.ph--;
    }
  } },
  market: { bpm: 112, sw: 0.08, seq(st, bar, t) {   // 三味線ふうの撥弦と軽い太鼓
    const m = phrase(bar, st, 0.7, -2, 6);
    if (st === 0 || st === 3 || st === 6) note('thump', 0, t, st ? 0.2 : 0.3);
    if (st === 2 || st === 4 || st === 7) note('wood', 0, t, 0.1);
    if (st === 0 || st === 4) note('bass', [50, 50, 55, 57][bar % 4], t, 0.22);
    if (m !== null) note('shami', deg(MINYO, 62, m), t, st % 2 ? 0.26 : 0.36);
  } },
  ride: { bpm: 104, seq(st, bar, t) {               // 流れる分散和音
    const [b, ch] = RIDE[bar % 4], m = phrase(bar, st, 0.28, 0, 5);
    if (st === 0) { note('pad', ch[0], t, 0.12); note('pad', ch[2], t, 0.1); }
    note('ep', ch[[0, 1, 2, 3, 2, 1, 2, 3][st]] + (st === 3 && bar % 2 ? 12 : 0), t, st % 4 ? 0.17 : 0.26);
    if (st === 0 || st === 3 || st === 6) note('bass', b, t, st ? 0.2 : 0.28);
    if (m !== null && st % 2 === 0) note('marimba', deg(PENTA, 69, m), t, 0.26);
  } },
};
function setMusic(mood, volume) {
  const m = MOOD[mood] ? mood : 'off';
  mus.vol = clamp(num(volume, 0.5), 0, 1);
  if (m === mus.mood) return;
  mus.mood = m; mus.step = 0; mus.A = null; mus.ph = 0; mus.d = 0; mus.next = (ctx ? ctx.currentTime : 0) + 0.4;
}
function updMusic(t) {
  const cur = mus.mood;
  for (const k in mus.bus) {   // 気分ごとの音量を約3秒で入れ替える
    const b = mus.bus[k], tg = k === cur ? mus.vol * 0.4 : 0;
    if (Math.abs(tg - b.last) > 0.002) { b.g.gain.setTargetAtTime(tg, t, 1); b.last = tg; }
  }
  if (cur === 'off' || mus.vol <= 0) return;
  if (!mus.out) {   // 全体をローパスで丸め、残響にも送る
    const sd = ctx.createGain();
    mus.out = filt('lowpass', 4600, 0.5); sd.gain.value = 1.6;
    mus.out.connect(dry); mus.out.connect(sd); sd.connect(send);
  }
  if (!mus.bus[cur]) { const g = ctx.createGain(); g.gain.value = 0; g.connect(mus.out); mus.bus[cur] = { g, last: 0 }; }
  const m = MOOD[cur], d = 30 / m.bpm;
  if (mus.next < t) mus.next = t + 0.1;   // 止まっていた間のぶんは鳴らさない
  mus.dest = mus.bus[cur].g;
  while (mus.next < t + 0.25) {
    const st = mus.step % 8;
    m.seq(st, (mus.step / 8) | 0, mus.next + (st % 2 ? (m.sw || 0) * d : 0) + 0.08);
    mus.next += d; mus.step++;
  }
}

// ---------- 毎フレーム ----------
function update(dt) {
  dt = clamp(num(dt, 0.016), 0, 0.1);
  const t = ctx.currentTime;
  sweep(t);
  if (warm.length && (warmT -= dt) <= 0) { warmT = 0.1; S(warm.pop()); }
  updAmbient(dt, t); updVehicles(t); updMusic(t);
}
function setListener(x, y, z, fx, fz) {
  L.x = num(x, L.x); L.y = num(y, L.y); L.z = num(z, L.z);
  const h = Math.hypot(num(fx, 0), num(fz, 0));
  if (h > 1e-4) { L.fx = fx / h; L.fz = fz / h; }
}
function applyMaster() {
  if (!ctx) return;
  try { master.gain.setTargetAtTime(muted ? 0 : vol, ctx.currentTime, 0.03); } catch (e) { /* 無視 */ }
}

// init 前は何もしない・例外を外へ出さない (pre は init 前でも値だけ覚える)
const safe = fn => (...a) => { if (!ctx) return; try { fn(...a); } catch (e) { /* 無視 */ } };
const pre = fn => (...a) => { try { fn(...a); } catch (e) { /* 無視 */ } };
const wrap = (o, w) => Object.fromEntries(Object.entries(o).map(([k, f]) => [k, w(f)]));

/** まなびの旅で楽器を鳴らす。midi が 0 なら、もとの高さのまま */
function play1(inst, midi, vel, delay) { const t = ctx.currentTime + 0.005 + Math.max(0, num(delay, 0)), b = S(inst), r = midi ? mtof(midi) / (tune[inst] || 440) : 1; play(b, t, r, dry, vel); if (send) play(b, t, r, send, vel * 0.3); }

export const Sound = {
  init,
  get ready() { return !!ctx; },
  setMaster(v) { vol = clamp(num(v, vol), 0, 1); applyMaster(); },
  setMuted(b) { muted = !!b; applyMaster(); },
  ...wrap({ setListener, setAmbient, setMusic }, pre),
  ...wrap({ tick,
    play1, update, skid, impact, shatter, scrape, step, npcStep, ui, voice, bearVoice, bell, suzu, clap, taiko, horn, bikeBell,
    eat, slurp, vending, crow, cat, sparrow, crossing, jingle, announce, setEngine, setTrain,
  }, safe),
};
