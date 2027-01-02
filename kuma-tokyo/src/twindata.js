// 実測の区画（PLATEAU LOD3）。assets/twin.bin を開き、路面の高さと、差しかえる建物の番号を答える。作り方は dev/twin/、根拠は docs/twin-ledger.md
const buf = globalThis.KUMA_CITY && globalThis.KUMA_CITY.twin;
const off = !(globalThis.location && /[?&]twin=1/.test(location.search)); // 作りかけなので、?twin=1 のときだけ出す
const open = () => {
  const dv = new DataView(buf), n = dv.getUint32(4, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), S = H.sec;
  const get = (k, T) => new T(buf, 8 + n + S[k][0], S[k][1] / T.BYTES_PER_ELEMENT), un = (k, T, m, w) => { const b = get(k, T), o = new Float32Array(m * w), I = new Int16Array(1); for (let c = 0; c < w; c++) { let v = 0; for (let i = 0; i < m; i++) { I[0] = v + b[c * m + i]; v = I[0]; o[i * w + c] = v; } } return o; };
  const il = (k, T, m, w) => { const b = get(k, T), o = new T(m * w); for (let c = 0; c < w; c++) for (let i = 0; i < m; i++) o[i * w + c] = b[c * m + i]; return o; }, ix = k => { const b = get(k, Int32Array), o = new Uint32Array(b.length); let v = 0; for (let i = 0; i < b.length; i++) o[i] = v += b[i]; return o; };
  return { H, get, un, il, ix };
};
export const TWIN = buf && !off ? (() => { try { return open(); } catch (e) { console.warn('実測の区画', e); return null; } })() : null;
export const TWIN_IDS = new Map(TWIN ? TWIN.H.ids.map((id, i) => [id, i]) : []);
const M = TWIN && TWIN.H.sec.meta, HG = TWIN && TWIN.get('hg', Int16Array), B = M ? M.box : [1e9, 1e9, -1e9, -1e9], ED = 14;
const cell = (x, z) => { const i = Math.floor((x - B[0]) * M.s), j = Math.floor((z - B[1]) * M.s); return i < 0 || j < 0 || i >= M.gw || j >= M.gh ? -32768 : HG[j * M.gw + i]; };
export const inTwin = (x, z, m = 0) => x > B[0] - m && x < B[2] + m && z > B[1] - m && z < B[3] + m;
/** 実測の路面か（ふちの 1.5m は、まわりの道につなぐので数えない） */
export const onTwin = (x, z) => inTwin(x, z, -1.5) && cell(x, z) > -32768;
/** 区画のふち 14m で、まわりの地形へなめらかに戻す割合 */
export const twinMix = (x, z) => { const d = Math.min(x - B[0], B[2] - x, z - B[1], B[3] - z) / ED; return d <= 0 ? 0 : d >= 1 ? 1 : d * d * (3 - 2 * d); };
/** 実測の路面の高さ（標高 m）。ない所は null */
export function twinY(x, z) {
  if (!inTwin(x, z)) return null; const fx = (x - B[0]) * M.s - 0.5, fz = (z - B[1]) * M.s - 0.5, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j; let s = 0, w = 0;
  for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { const I = i + a, J = j + b; if (I < 0 || J < 0 || I >= M.gw || J >= M.gh) continue; const h = HG[J * M.gw + I]; if (h === -32768) continue; const k = (a ? u : 1 - u) * (b ? v : 1 - v) + 1e-6; s += h * k; w += k; }
  return w < 0.02 ? null : s / w / 1000;
}
// 4m ごとの下地: 実測の路面のすぐ下。敷地の中は、まわりの路面からの距離で割りあてる
const G = 4, gx0 = Math.floor(B[0] / G), gz0 = Math.floor(B[1] / G), gn = M ? Math.ceil(B[2] / G) - gx0 + 1 : 0, gm = M ? Math.ceil(B[3] / G) - gz0 + 1 : 0, BASE = new Float32Array(gn * gm);
if (M) { const P = []; for (let j = 0; j < gm; j++) for (let i = 0; i < gn; i++) { const x = (gx0 + i) * G, z = (gz0 + j) * G; let lo = 1e9; for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) { const h = cell(x + a, z + b); if (h > -32768) lo = Math.min(lo, h); } BASE[j * gn + i] = lo < 1e9 ? lo / 1000 - 0.07 : NaN; if (lo < 1e9) P.push([x, z, lo / 1000]); }
  for (let j = 0; j < gm; j++) for (let i = 0; i < gn; i++) if (BASE[j * gn + i] !== BASE[j * gn + i]) { const x = (gx0 + i) * G, z = (gz0 + j) * G; let s = 0, w = 0; for (const p of P) { const k = 1 / ((p[0] - x) ** 2 + (p[1] - z) ** 2) ** 1.5; s += p[2] * k; w += k; } BASE[j * gn + i] = s / w - 0.03; } }
/** 下地の高さを、実測に合わせる */
export function twinBase(x, z, h) { const k = twinMix(x, z); if (!k) return h; let fx = x / G - gx0, fz = z / G - gz0; const i = Math.min(gn - 2, Math.max(0, Math.floor(fx))), j = Math.min(gm - 2, Math.max(0, Math.floor(fz))), u = fx - i, v = fz - j, q = j * gn + i; return h + ((BASE[q] * (1 - u) + BASE[q + 1] * u) * (1 - v) + (BASE[q + gn] * (1 - u) + BASE[q + gn + 1] * u) * v - h) * k; }
