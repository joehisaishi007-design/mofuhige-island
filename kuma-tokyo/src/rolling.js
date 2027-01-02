// 路線ごとの車両。長さ・幅・両数・扉の数と場所・色・顔を、実際の車両の寸法に合わせて決める。会社の印や形式の名前は入れない
import { textCanvas, FONT } from './gfx.js';

const hex = c => '#' + c.toString(16).padStart(6, '0');
const D4 = [-7.23, -2.41, 2.41, 7.23], WIN = '#0d1418', GLOSS = '#0a0c0e';
/** 絵の道具。長さは m、上が +y。w×h m を、px 画素で描く */
function pen(g, W, H, w, y0, h) {
  const sx = W / w, sy = H / h, X = x => (x + w / 2) * sx, Y = y => (y0 + h - y) * sy;
  const P = {
    g, w, y0, h, X, Y, sx, sy,
    rect(x, y, a, b, c) { g.fillStyle = c; g.fillRect(X(x - a / 2), Y(y + b / 2), a * sx, b * sy); return P; },
    rr(x, y, a, b, r, c) { g.fillStyle = c; g.beginPath(); g.roundRect(X(x - a / 2), Y(y + b / 2), a * sx, b * sy, Math.min(r, a / 2, b / 2) * sx); g.fill(); return P; },
    /** 角を丸めた多角形 [[x,y,r?],…] */
    poly(p, c, r = 0.08) { g.fillStyle = c; g.beginPath(); const n = p.length, m = (a, b) => [(X(a[0]) + X(b[0])) / 2, (Y(a[1]) + Y(b[1])) / 2]; g.moveTo(...m(p[n - 1], p[0])); for (let i = 0; i < n; i++) { const q = p[i], t = p[(i + 1) % n]; g.arcTo(X(q[0]), Y(q[1]), X(t[0]), Y(t[1]), (q[2] ?? r) * sx); } g.closePath(); g.fill(); return P; },
    /** 左右対称 */
    sym(p, c, r) { return P.poly([...p, ...p.slice().reverse().map(q => [-q[0], ...q.slice(1)])], c, r); },
    two(f) { f(1); f(-1); return P; },
    text(s, x, y, z, c, max, al = 'center', font = FONT) { g.fillStyle = c; g.textAlign = al; g.textBaseline = 'middle'; g.font = `bold ${z * sy}px ${font}`; g.save(); g.translate(X(x), Y(y)); g.scale(sx / sy, 1); g.fillText(s, 0, 0, max ? max * sy : undefined); g.restore(); return P; },
    line(p, c, t) { g.strokeStyle = c; g.lineWidth = t * sy; g.lineJoin = 'round'; g.beginPath(); p.forEach((q, i) => i ? g.lineTo(X(q[0]), Y(q[1])) : g.moveTo(X(q[0]), Y(q[1]))); g.stroke(); return P; },
    circ(x, y, r, c) { g.fillStyle = c; g.beginPath(); g.ellipse(X(x), Y(y), r * sx, r * sy, 0, 0, 7); g.fill(); return P; },
  };
  return P;
}

// 帯: [下の高さ, 太さ, 色]。扉の上も同じ高さで続く
/** L 長さ, W 幅, H 天井の上, n 両数, D 扉の中心, dw 扉の幅, base 車体の色（null = ステンレス）, bands 帯, seat いす, pri 優先席, lamps [x,y,幅,高さ,丸か] 前灯, tail 尾灯, nose [出っぱり, 角の丸さ, 上の傾き] */
export const ROLL = {
  ginza: { L: 15.6, W: 2.55, H: 2.32, n: 6, D: [-5.2, 0, 5.2], dw: 1.36, base: '#f2b211', dcol: '#efae10', roof: 0x7a4a2c, bands: [[-0.2, 0.13, '#6b3d22'], [2.17, 0.16, '#6b3d22']], seat: 0xb0452c, pri: 0x3d5f8f, floor: 0x8a6a48, wall: 0xf0e6d2, endc: 0xb98a58, door: 0xe8dcc4, rail3: true, lcd: 2, nose: [0.30, 3, 0.06], lamps: [[0.86, 0.52, 0.2, 0.2, 1]], tails: [[0.86, 0.29, 0.2, 0.07, 0]], roundStrap: true,
    face(p, S) { p.sym([[1.12, 0.92, 0.12], [1.06, 2.1, 0.2]], GLOSS); p.rect(0, 1.5, 0.66, 1.2, '#14171a').rect(-0.34, 1.5, 0.018, 1.2, '#4a3a10').rect(0.34, 1.5, 0.018, 1.2, '#4a3a10'); p.rect(0, 0.72, 2.6, 0.05, '#d69a0a'); p.two(s => p.circ(s * 0.86, 0.52, 0.14, '#3a2a18')); p.rect(0, 0.08, 2.6, 0.14, '#6b3d22'); p.rect(0, -0.4, 2.6, 0.7, '#4a4b4c'); } },
  marunouchi: { L: 17.5, W: 2.78, H: 2.42, n: 6, D: [-5.95, 0, 5.95], dw: 1.3, base: '#d7101f', dcol: '#d7101f', roof: 0xb00d1a, bands: [], seat: 0xb3202c, pri: 0x4a5f9a, floor: 0x6f6a66, wall: 0xf4f2ee, endc: 0xc8283a, door: 0xf0eeea, rail3: true, lcd: 3, nose: [0.55, 2, 0.12], lamps: [[0.80, 0.80, 0.42, 0.05, 0]], tails: [[0.80, 0.72, 0.42, 0.05, 0]], portholes: true,
    side(p, S) { p.rect(0, 2.02, S.L, 0.2, '#f6f4f0'); for (let k = 0; k < 2; k++) { const q = []; for (let x = -S.L / 2; x <= S.L / 2; x += 0.06) q.push([x, 2.02 + Math.sin(x * 2 * Math.PI / (S.L / 3) + k * Math.PI) * 0.085]); p.line(q, k ? '#c9c4be' : '#2b2b2d', 0.022); } },
    face(p) { p.sym([[1.16, 0.78, 0.3], [1.22, 1.6, 0.4], [0.92, 2.42, 0.4]], '#f6f4f0'); p.sym([[1.10, 0.86, 0.3], [1.15, 1.6, 0.4], [0.86, 2.34, 0.4]], GLOSS); p.rect(0, -0.4, 2.8, 0.6, '#8d0c16'); p.two(s => p.rr(s * 0.8, 0.76, 0.5, 0.2, 0.08, '#15171a')); } },
  hibiya: { L: 19.4, W: 2.78, H: 2.42, n: 7, D: D4, dw: 1.3, base: null, roof: 0xa9adaf, bands: [[0.62, 0.1, '#8b8078'], [0.74, 0.05, '#dcdcd8'], [2.08, 0.11, '#8b8078']], seat: 0x4c5a72, pri: 0x7a4a7a, floor: 0x77787a, wall: 0xf3f3f1, endc: 0x3b3f46, door: 0xeeeeec, lcd: 3, nose: [0.42, 3, 0.16], lamps: [[0.98, 0.72, 0.34, 0.1, 0]], tails: [[0.98, 0.58, 0.34, 0.06, 0]],
    face(p) { p.sym([[1.34, 0.35, 0.1], [1.34, 1.2, 0.1], [1.12, 2.5, 0.2]], '#1a1c1f'); p.sym([[1.0, 1.0, 0.1], [0.94, 2.36, 0.2]], GLOSS); p.two(s => p.poly([[s * 1.38, 0.3], [s * 1.38, 0.95], [s * 0.72, 0.62], [s * 0.72, 0.42]], '#b9bbbb', 0.06)); p.sym([[0.68, 0.36, 0.05], [0.78, 0.92, 0.05]], '#c9cbcb'); p.rect(0, 0.64, 1.36, 0.08, '#8b8078'); p.rect(0, -0.4, 2.8, 0.6, '#54585b'); } },
  tozai: { L: 19.5, W: 2.8, H: 2.42, n: 10, D: D4, dw: 1.6, base: null, roof: 0xa9adaf, bands: [[0.58, 0.07, '#1d3f7a'], [0.65, 0.13, '#22a6d6'], [0.78, 0.05, '#ffffff'], [2.08, 0.1, '#22a6d6']], seat: 0x2f6aa8, pri: 0x6d5aa0, floor: 0x7f8487, wall: 0xf2f2f0, endc: 0xe9e7e2, door: 0xeceae6, lcd: 2, nose: [0.36, 3, 0.34], lamps: [[1.02, 0.66, 0.26, 0.12, 0]], tails: [[0.76, 0.66, 0.2, 0.12, 0]],
    face(p) { p.sym([[1.3, 0.86, 0.1], [1.22, 2.44, 0.22]], GLOSS); p.poly([[0.28, 0.9], [0.95, 0.9], [0.92, 2.34], [0.28, 2.34]], '#14191d', 0.06); p.rect(0, 0.46, 2.8, 0.14, '#22a6d6').rect(0, 0.36, 2.8, 0.06, '#1d3f7a'); p.two(s => p.rr(s * 0.9, 0.66, 0.58, 0.2, 0.06, '#15181b')); p.rect(0, -0.4, 2.8, 0.6, '#5c6063'); } },
  chiyoda: { L: 19.5, W: 2.8, H: 2.42, n: 10, D: D4, dw: 1.3, base: null, roof: 0xa9adaf, bands: [[0.6, 0.12, '#14a070'], [0.72, 0.04, '#1c3f66'], [2.08, 0.1, '#14a070']], seat: 0x2f8a74, pri: 0x6b5aa6, floor: 0x7d8276, wall: 0xf2f3f0, endc: 0xe6e6e0, door: 0xeceeea, lcd: 2, nose: [0.46, 2, 0.2], lamps: [[1.0, 0.62, 0.3, 0.13, 0]], tails: [[1.0, 0.47, 0.3, 0.06, 0]],
    face(p) { p.sym([[1.4, 0.2, 0.1], [1.4, 2.6, 0.2]], '#e9ebec'); p.sym([[1.2, 0.84, 0.32], [1.14, 2.42, 0.36]], GLOSS); p.poly([[0.42, 0.88], [1.02, 0.88], [1.0, 2.3], [0.42, 2.3]], '#161c1f', 0.08); p.sym([[1.4, 0.34, 0.02], [1.4, 0.5, 0.02], [0.4, 0.4, 0.2]], '#14a070'); p.rect(0, -0.4, 2.8, 0.6, '#7c8082'); } },
  yurakucho: { L: 19.5, W: 2.8, H: 2.42, n: 10, D: D4, dw: 1.3, base: null, roof: 0xa9adaf, bands: [[0.6, 0.14, '#c29a4a'], [0.74, 0.03, '#ffffff'], [2.05, 0.13, '#c29a4a']], seat: 0x9a6b3a, pri: 0x5f5f9e, floor: 0x7b7268, wall: 0xf3f1ec, endc: 0xe9e6de, door: 0xeeece6, lcd: 3, nose: [0.42, 3, 0.12], lamps: [[0.93, 0.6, 0.3, 0.3, 1]], tails: [[0.93, 0.36, 0.3, 0.05, 0]],
    face(p) { p.sym([[1.4, 0.0, 0.1], [1.4, 2.6, 0.2]], '#eceae4'); p.sym([[1.2, 0.94, 0.2], [1.16, 2.44, 0.28]], GLOSS); p.rect(0, 0.16, 2.8, 0.1, '#c29a4a').rect(0, 0.86, 2.4, 0.04, '#c29a4a'); p.two(s => p.circ(s * 0.93, 0.6, 0.22, '#1a1c1e')); p.rect(0, -0.4, 2.8, 0.6, '#6b6d6e'); } },
  hanzomon: { L: 19.5, W: 2.8, H: 2.42, n: 10, D: D4, dw: 1.3, base: null, roof: 0xa9adaf, bands: [[0.58, 0.07, '#5a3c93'], [0.65, 0.07, '#8f76d6'], [0.72, 0.07, '#bfb0ea'], [2.08, 0.1, '#8f76d6']], seat: 0x7a5fae, pri: 0x3f7a8a, floor: 0x77757c, wall: 0xf3f2f3, endc: 0x6a5a92, door: 0xeeedef, lcd: 3, nose: [0.44, 3, 0.26], lamps: [[1.0, 0.74, 0.36, 0.07, 0]], tails: [[1.0, 0.64, 0.36, 0.05, 0]],
    face(p) { p.sym([[1.3, 0.56, 0.16], [1.18, 2.46, 0.26]], GLOSS); p.poly([[-0.62, 0.86], [0.0, 0.86], [0.0, 2.34], [-0.6, 2.34]], '#14161c', 0.06); for (let k = 0; k < 3; k++) p.sym([[1.38, 0.2 + k * 0.1, 0.01], [1.38, 0.28 + k * 0.1, 0.01], [0.1, 0.22 + k * 0.05, 0.05]], ['#5a3c93', '#8f76d6', '#bfb0ea'][k]); p.rect(0, -0.4, 2.8, 0.6, '#55585c'); } },
  namboku: { L: 19.5, W: 2.8, H: 2.42, n: 8, D: D4, dw: 1.3, base: null, roof: 0xa9adaf, bands: [[0.6, 0.11, '#00a896'], [0.71, 0.03, '#ffffff'], [0.74, 0.04, '#00a896'], [2.08, 0.1, '#00a896']], seat: 0xb5525c, pri: 0x3f6fa0, floor: 0x86827a, wall: 0xf2f1ed, endc: 0xe8e5dd, door: 0xecebe6, lcd: 2, nose: [0.5, 2, 0.2], lamps: [[0.98, 0.58, 0.28, 0.14, 0]], tails: [[0.72, 0.58, 0.18, 0.14, 0]],
    face(p) { p.sym([[1.4, -0.2, 0.1], [1.4, 2.6, 0.2]], '#eef0ef'); p.sym([[1.28, 0.8, 0.36], [1.12, 2.46, 0.4]], GLOSS); p.rect(0, 0.3, 2.8, 0.12, '#00a896').rect(0, 0.2, 2.8, 0.03, '#00a896'); p.two(s => p.rr(s * 0.87, 0.58, 0.56, 0.2, 0.09, '#15181a')); p.rect(0, -0.45, 2.8, 0.5, '#6d7173'); } },
  fukutoshin: { L: 19.5, W: 2.8, H: 2.42, n: 8, D: D4, dw: 1.3, base: null, roof: 0xa9adaf, bands: [[0.6, 0.14, '#9c5e31'], [0.74, 0.03, '#ffffff'], [0.77, 0.04, '#c29a4a'], [2.05, 0.13, '#9c5e31']], seat: 0xb0523a, pri: 0x5f5f9e, floor: 0x74685e, wall: 0xf3f1ec, endc: 0xe9e2d8, door: 0xeeebe6, lcd: 3, nose: [0.42, 3, 0.12], lamps: [[0.93, 0.6, 0.3, 0.3, 1]], tails: [[0.93, 0.36, 0.3, 0.05, 0]],
    face(p) { p.sym([[1.4, 0.0, 0.1], [1.4, 2.6, 0.2]], '#eceae4'); p.sym([[1.2, 0.94, 0.2], [1.16, 2.44, 0.28]], GLOSS); p.rect(0, 0.16, 2.8, 0.1, '#9c5e31').rect(0, 0.86, 2.4, 0.04, '#9c5e31'); p.two(s => p.circ(s * 0.93, 0.6, 0.22, '#1a1c1e')); p.rect(0, -0.4, 2.8, 0.6, '#6b6d6e'); } },
  asakusa: { L: 17.5, W: 2.78, H: 2.42, n: 8, D: [-5.95, 0, 5.95], dw: 1.3, base: null, roof: 0xa9adaf, bands: [[0.56, 0.2, '#e8557a'], [0.56, 0.04, '#f6b9c8'], [2.08, 0.1, '#e8557a']], seat: 0xc85a6a, pri: 0x4a6a9a, floor: 0x5f6166, wall: 0xf2f0ec, endc: 0xd8c4a0, door: 0xeceae4, lcd: 2, nose: [0.4, 3, 0.22], lamps: [[0.98, 0.78, 0.44, 0.06, 0]], tails: [[0.98, 0.5, 0.34, 0.06, 0]], kumadori: true,
    side(p, S) { for (let z = -S.L / 2 + 0.2; z < S.L / 2; z += 0.42) p.poly([[z, 0.56], [z + 0.12, 0.56], [z + 0.24, 0.76], [z + 0.12, 0.76]], '#f28aa4', 0.01); },
    face(p) { p.sym([[1.4, -0.1, 0.05], [1.4, 2.6, 0.2]], '#e9ebec'); p.sym([[1.34, 0.98, 0.08], [1.12, 2.5, 0.26]], GLOSS); p.two(s => { p.poly([[s * 0.36, 0.2], [s * 0.62, 0.2], [s * 1.38, 0.92], [s * 1.38, 1.18], [s * 1.12, 0.98]], '#101214', 0.03); p.poly([[s * 0.62, 0.3], [s * 0.74, 0.3], [s * 1.38, 0.72], [s * 1.38, 0.84]], '#e8557a', 0.02); p.poly([[s * 1.02, 1.0], [s * 1.36, 1.0], [s * 1.16, 2.3]], '#e8557a', 0.03); }); p.sym([[0.32, 0.0, 0.03], [0.32, 0.86, 0.03]], '#24272a'); p.rect(0, -0.4, 2.8, 0.55, '#3f4245'); } },
  mita: { L: 19.5, W: 2.8, H: 2.42, n: 8, D: D4, dw: 1.3, base: null, roof: 0xa9adaf, bands: [[0.55, 0.26, '#0068b8'], [2.08, 0.1, '#0068b8']], seat: 0x3a66a8, pri: 0x8a5aa0, floor: 0x74797d, wall: 0xf4f4f3, endc: 0xe8eaec, door: 0xeff0f0, lcd: 3, nose: [0.2, 6, 0.05], lamps: [[1.14, 0.8, 0.06, 0.4, 0]], tails: [[1.02, 0.8, 0.05, 0.4, 0]],
    face(p) { p.sym([[1.4, -0.2, 0.05], [1.4, 2.66, 0.1]], '#f1f3f4'); p.sym([[1.26, 0.5, 0.05], [1.26, 2.46, 0.08]], GLOSS); p.rect(0, 0.2, 2.8, 0.22, '#0068b8'); p.rect(0, 0.42, 2.52, 0.05, '#4aa3e0'); p.rect(0, -0.45, 2.8, 0.45, '#5b5f62'); } },
  shinjuku: { L: 19.5, W: 2.8, H: 2.42, n: 10, D: D4, dw: 1.3, base: null, roof: 0xa9adaf, bands: [[0.6, 0.15, '#8cbf3f'], [0.75, 0.04, '#1d3f7a'], [2.08, 0.1, '#8cbf3f']], seat: 0x5f9a3a, pri: 0x4a5fa0, floor: 0x767a72, wall: 0xf2f3ef, endc: 0xe6e8e0, door: 0xeceee9, lcd: 2, nose: [0.34, 3, 0.18], lamps: [[1.04, 0.66, 0.24, 0.14, 0]], tails: [[0.8, 0.66, 0.18, 0.14, 0]],
    face(p) { p.sym([[1.3, 0.5, 0.1], [1.18, 2.48, 0.2]], GLOSS); p.poly([[-0.33, 0.9], [0.33, 0.9], [0.32, 2.3], [-0.32, 2.3]], '#15191c', 0.05); p.rect(0, 0.36, 2.8, 0.16, '#8cbf3f').rect(0, 0.25, 2.8, 0.05, '#1d3f7a'); p.rect(0, -0.4, 2.8, 0.6, '#5d6164'); } },
  oedo: { L: 16.0, W: 2.5, H: 2.2, n: 8, D: [-5.4, 0, 5.4], dw: 1.3, base: null, roof: 0xb4b8ba, bands: [[0.5, 0.05, '#7a1a4a'], [0.55, 0.18, '#cf045b'], [2.0, 0.09, '#cf045b']], seat: 0xc04a78, pri: 0x4a6a9e, floor: 0x7b7478, wall: 0xf4f2f0, endc: 0xe9e2e0, door: 0xeeecea, lcd: 2, nose: [0.24, 5, 0.3], lamps: [[0.9, 0.6, 0.22, 0.12, 0]], tails: [[0.66, 0.6, 0.18, 0.12, 0]], linear: true,
    face(p) { p.sym([[1.3, -0.2, 0.05], [1.3, 2.4, 0.1]], '#efeeea'); p.sym([[1.12, 0.86, 0.1], [1.02, 2.2, 0.16]], GLOSS); p.poly([[0.3, 0.5], [0.96, 0.5], [0.92, 2.12], [0.3, 2.12]], '#16191c', 0.05); p.rect(0, 0.3, 2.6, 0.2, '#cf045b').rect(0, 0.16, 2.6, 0.04, '#7a1a4a'); p.rect(0, -0.4, 2.6, 0.5, '#5d6164'); } },
  yamanote: { L: 19.5, W: 2.95, H: 2.45, n: 11, D: D4, dw: 1.3, base: null, dcol: '#8fc31f', roof: 0xb0b4b6, bands: [[2.06, 0.13, '#8fc31f']], seat: 0x5f9a3c, pri: 0xb0304a, floor: 0x6f7270, wall: 0xf3f4f1, endc: 0xdfe5d8, door: 0xeef0ea, lcd: 3, pan: true, sideLcd: true, nose: [0.12, 8, 0.02], lamps: [[0.98, 2.22, 0.3, 0.1, 0]], tails: [[1.18, 0.62, 0.06, 0.3, 0]],
    face(p) { p.sym([[1.48, -0.3, 0.05], [1.48, 2.66, 0.12]], '#8fc31f'); for (let r = 0; r < 26; r++) for (let k = -24; k <= 24; k++) { const y = 0.02 + r * 0.05, t = 1 - r / 26, q = 0.021 * Math.pow(t, 0.8); if (q > 0.004) p.circ(k * 0.058 + (r & 1) * 0.029, y, q, '#f4f7ee'); } p.sym([[1.3, 0.5, 0.1], [1.3, 2.5, 0.12]], GLOSS); for (let r = 0; r < 12; r++) for (let k = -20; k <= 20; k++) p.circ(k * 0.058, 0.56 + r * 0.04, 0.02 * (1 - r / 12), '#8fc31f'); p.rect(0, -0.5, 3, 0.4, '#6a6e70'); } },
  chuosobu: { L: 19.5, W: 2.95, H: 2.45, n: 10, D: D4, dw: 1.3, base: null, roof: 0xb0b4b6, bands: [[0.6, 0.2, '#ffd400'], [2.06, 0.13, '#ffd400']], seat: 0x3d5fa6, pri: 0xb0304a, floor: 0x77797a, wall: 0xf3f3f0, endc: 0xdedfda, door: 0xeeeeea, lcd: 2, pan: true, nose: [0.16, 6, 0.1], lamps: [[1.12, 2.2, 0.18, 0.13, 0]], tails: [[0.86, 2.2, 0.16, 0.13, 0]],
    face(p) { p.sym([[1.48, -0.3, 0.05], [1.48, 2.66, 0.12]], '#eceeed'); p.sym([[1.3, 0.96, 0.12], [1.26, 2.46, 0.16]], GLOSS); p.rect(0, 0.6, 3, 0.22, '#ffd400'); p.poly([[-0.34, 0.99], [0.34, 0.99], [0.33, 2.02], [-0.33, 2.02]], '#171b1e', 0.05); p.rect(0, 0.16, 3, 0.02, '#b9bcbb'); p.rect(0, -0.45, 3, 0.4, '#6a6e70'); } },
};
for (const [k, S] of Object.entries(ROLL)) { S.id = k; S.h0 = 0.86; S.h1 = S.H < 2.3 ? 1.8 : 1.9; S.gap = 0.55; S.PIT = S.L + S.gap; S.len = S.n * S.PIT - S.gap; S.doorH = Math.min(1.88, S.H - 0.4);
  S.segs = []; { let z = -S.L / 2; for (const d of S.D) { S.segs.push([z, d - S.dw / 2]); z = d + S.dw / 2; } S.segs.push([z, S.L / 2]); }
  /** 窓 [左, 右, 中の柱があるか] */
  S.wins = S.segs.flatMap(([a, b]) => { const l = b - a; return l > 2.4 ? [[a + 0.36, b - 0.36, true]] : l > 0.95 ? [[a + 0.3, b - 0.3, false]] : []; });
  /** いす [壁の側での中心 z, 人数] */
  S.seats = S.segs.map(([a, b]) => { const l = b - a - 0.42; return { z: (a + b) / 2, n: Math.max(0, Math.floor(l / 0.455)), l }; }).filter(q => q.n > 1);
}
export const rollOf = id => ROLL[id] || ROLL.hibiya;
/** すわる場所 [z, …]（左右の壁で同じ） */
export const seatZ = S => S.seats.flatMap(q => Array.from({ length: q.n }, (_, i) => q.z + (i - (q.n - 1) / 2) * q.l / q.n));

export const SY0 = -0.34, SYH = H => H - 0.08 - SY0;
/** 車体の横の絵。上の端の 1% は白（ほかの部材が、頂点の色だけで描けるように） */
export function sideCanvas(S, line, W = 2048, H = 320) {
  return textCanvas(W, H, g => {
    const h = SYH(S.H), P = pen(g, W, H / 1.02, S.L, SY0, h); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.save(); g.translate(0, H * 0.02); const st = !S.base, B = S.base || '#c4c8ca', R = i => (Math.sin(i * 127.1 + S.L) * 43758.5453 % 1 + 1) % 1;
    P.rect(0, SY0 + h / 2, S.L, h, B); if (st) { for (let i = 0; i < H; i += 2) { g.fillStyle = R(i) < 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(40,50,56,.05)'; g.fillRect(0, i, W, 1); } for (const y of [0.1, 0.2, 0.3, 0.4]) { P.rect(0, y, S.L, 0.012, 'rgba(60,68,72,.35)'); P.rect(0, y + 0.012, S.L, 0.01, 'rgba(255,255,255,.4)'); } }
    for (const [y, t, c] of S.bands) P.rect(0, y + t / 2, S.L, t, c); if (S.side) S.side(P, S); // 帯
    P.rect(0, SY0 + 0.05, S.L, 0.1, 'rgba(20,16,12,.28)'); P.rect(0, SY0 + 0.14, S.L, 0.08, 'rgba(20,16,12,.12)'); for (let i = 0; i < 60; i++) { const x = (R(i) - 0.5) * S.L, l = 0.15 + R(i + 9) * 0.5; g.fillStyle = 'rgba(50,42,34,.05)'; g.fillRect(P.X(x), P.Y(S.h0 - 0.02), 2 + R(i + 5) * 3, l * P.sy); } // 走ってついた汚れ
    for (const [a, b] of S.segs) for (const z of [a, b]) if (Math.abs(z) < S.L / 2 - 0.1) P.rect(z, 1.2, 0.012, 2.8, 'rgba(30,34,36,.5)');
    for (const [a, b, m] of S.wins) { const c = (a + b) / 2, w = b - a; P.rr(c, (S.h0 + S.h1) / 2, w + 0.09, S.h1 - S.h0 + 0.09, 0.1, '#2a2e30'); P.rr(c, (S.h0 + S.h1) / 2, w, S.h1 - S.h0, 0.07, WIN); if (m) P.rect(c, (S.h0 + S.h1) / 2, 0.06, S.h1 - S.h0, '#2a2e30'); }
    if (S.portholes) for (const e of [-1, 1]) { const x = e * (S.L / 2 - 0.62); P.rr(x, 1.4, 0.9, 1.2, 0.02, B); P.circ(x, 1.45, 0.3, '#2a2e30'); P.circ(x, 1.45, 0.25, WIN); }
    for (const d of S.D) { // 扉
      const y = S.doorH; if (S.dcol) P.rect(d, y / 2, S.dw, y, S.dcol); P.rect(d, y / 2, 0.022, y, '#1b1e20'); for (const e of [-1, 1]) { P.rect(d + e * S.dw / 2, y / 2, 0.02, y, '#33383a'); const x = d + e * S.dw / 4; P.rr(x, 1.36, S.dw / 2 - 0.1, 0.98, 0.1, '#2a2e30'); P.rr(x, 1.36, S.dw / 2 - 0.2, 0.9, 0.05, WIN); P.rr(x + e * 0.02, 1.0, 0.1, 0.07, 0.01, '#f2c500'); } P.rect(d, y + 0.012, S.dw, 0.024, '#33383a'); P.rect(d, 0.01, S.dw + 0.2, 0.04, '#6d7274');
    }
    { const s = S.segs[1], z = s[0] + 0.62, y = 2.08 + 0.02; P.rr(z + 0.42, S.h1 + 0.13, 0.92, 0.17, 0.02, '#15181a'); P.text(line ? line.name.replace('地下鉄 ', '') : '', z + 0.42, S.h1 + 0.13, 0.13, '#ffb340', 0.86); void y; } // 横の行き先表示
    P.text((S.id.charCodeAt(0) % 9 + 1) + '' + (100 + S.id.length * 7) + '-3', S.L / 2 - 1.0, 0.34, 0.1, S.base ? '#fff' : '#33383a', 0.8); // 車両の番号
    for (const [x, t, c] of [[S.D[0] + S.dw / 2 + 0.2, '♿', '#1a5fa8'], [S.D[S.D.length - 1] - S.dw / 2 - 0.2, '優', '#1a5fa8']]) { P.rr(x, S.h1 + 0.12, 0.17, 0.17, 0.02, c); P.text(t, x, S.h1 + 0.12, 0.12, '#fff'); }
    g.restore(); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H * 0.02);
  });
}
export const FY0 = -0.7, FYH = H => H + 0.3 - FY0;
export function faceCanvas(S, W = 768, H = 896) { return textCanvas(W, H, g => { const P = pen(g, W, H, S.W, FY0, FYH(S.H)); P.rect(0, 1, S.W, 6, S.base || '#c4c8ca'); S.face(P, S); P.sym([[S.W / 2 - 0.2, FY0, 0.02], [S.W / 2 - 0.12, -0.36, 0.05]], '#3f4346'); P.rect(0, -0.5, 0.5, 0.24, '#1a1c1e'); for (const e of [-1, 1]) P.rect(e * 0.8, -0.52, 0.3, 0.05, '#2a2d2f'); }); }
export { pen, hex };
