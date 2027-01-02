// 看板の設計。店ごとに、作りかた（木彫り・鉄板に箱文字・内照式・塗りの鉄板・石に切り文字・ネオン管）と、書体・組みかた・添え書きを決めて描く。
// 板と文字は別々の絵にして、文字は world.js で本当に浮かせて重ねる。
import { textCanvas, canvasTex } from './gfx.js';
import { BRANDS } from './brands.js';
import { LOCALS } from './local.js';
// 地図のデータより先に読まれるので、field.js（rng）は読みこまずにここで持つ
const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/** 看板用の書体（assets/fonts、SIL Open Font License） */
export const FACES = ['dela', 'rock', 'regg', 'pott', 'syuku', 'boku', 'ship', 'mplus', 'zen', 'kais', 'antq', 'bebas', 'playf'];
const FB = '"Hiragino Sans","Hiragino Kaku Gothic ProN","Yu Gothic","Noto Sans JP","IPAGothic",sans-serif';
export const fam = k => `"KT ${k}",${FB}`;
export async function loadFaces(bytes) {
  await Promise.all(FACES.map(async k => { try { const f = new FontFace('KT ' + k, await bytes(`fonts/${k}.woff2`)); await f.load(); document.fonts.add(f); } catch (e) { console.warn('書体を読めませんでした: ' + k); } }));
}

// 店の名前 → [作り, 書体, 添え書き, 絵, 欧文]。 作り: wood=木 dark=こげ茶の木 lamp=内照式 metal=鉄板に箱文字 paint=塗りの鉄板 lux=石に切り文字 neon=ネオン管
const D = {
  'らーめん くま屋': ['dark', 'boku', '自家製麺・鶏がら醤油', 'bowl'], '中華そば 月の輪': ['wood', 'syuku', '昭和の味 支那竹入り', 'bowl'], '居酒屋 はちみつ': ['dark', 'pott', '炭火と煮込み', 'lantern'], '大衆酒場 ひぐま': ['paint', 'regg', 'もつ煮・串揚げ・定食', 'lantern'],
  'やきとり 鳥熊': ['dark', 'boku', '備長炭 炭火焼', 'bird'], '手打そば 熊笹': ['wood', 'boku', '石臼挽き 二八', 'leaf'], '江戸前 鮨くま': ['wood', 'syuku', '', 'seal'], 'うなぎ 川熊': ['dark', 'boku', '蒲焼・白焼', 'seal'], '天ぷら 熊はし': ['wood', 'syuku', '胡麻油 揚げたて', 'seal'],
  'もんじゃ くまの手': ['lamp', 'pott', 'お好み焼・鉄板焼', 'paw'], 'ちゃんこ 熊ノ海': ['wood', 'regg', '相撲部屋の味', 'seal'], '欧風カレー ベア': ['metal', 'kais', 'CURRY & RICE', 'bowl'], '純喫茶 しろくま': ['neon', 'kais', '珈琲・軽食', 'cup'], 'KUMA COFFEE': ['lux', 'bebas', 'ROASTERY  &  STAND', 'cup'],
  'パン工房 こぐま': ['wood', 'mplus', '毎朝 店で焼いています', 'bread'], '御菓子司 熊乃屋': ['wood', 'syuku', '季節の上生菓子', 'seal'], '手焼せんべい': ['wood', 'boku', '一枚ずつ 手焼き', 'seal'], 'たい焼き': ['lamp', 'pott', '羽根つき・天然もの', 'fish'], 'CREPE くまクレープ': ['lamp', 'mplus', 'FRESH CREAM', 'paw'], '人形焼': ['dark', 'boku', '焼きたて 七福神', 'seal'], '佃煮 元祖': ['dark', 'syuku', '江戸の味 量り売り', 'seal'],
  '韓国料理 コムタン': ['lamp', 'dela', '石焼・冷麺・定食', 'bowl'], '鮮魚 魚熊': ['paint', 'boku', '毎朝 市場から', 'fish'], '八百屋 やまくま': ['paint', 'mplus', '野菜・くだもの', 'leaf'], '精肉 コロッケ': ['paint', 'dela', '揚げたて 一個から', 'meat'], 'とうふ': ['paint', 'boku', '豆腐・油揚・がんもどき', 'seal'], '米・酒 くま商店': ['paint', 'zen', '配達いたします', 'seal'],
  'くまマート 24': ['lamp', 'mplus', '24H OPEN', 'paw'], 'ベアーズストア': ['lamp', 'zen', 'OPEN 24 HOURS', 'paw'], 'くすり くまドラッグ': ['lamp', 'dela', '処方せん受付', 'pill'], '書店 熊文堂': ['metal', 'ship', '本・雑誌・文具', 'book'], '古書 くま書房': ['dark', 'syuku', '国文・歴史・美術', 'book'], '古本買入 山猫堂': ['wood', 'antq', '一冊から うかがいます', 'book'],
  '電子部品 クマ無線': ['paint', 'zen', '抵抗・コンデンサ・真空管', 'bolt'], 'パーツ・ジャンク': ['paint', 'dela', '半導体・ケーブル・工具', 'bolt'], 'ホビー くま模型': ['lamp', 'rock', '鉄道・飛行機・工作', 'star'], 'GAME ベアーズ': ['neon', 'rock', 'AMUSEMENT', 'star'], 'カラオケ くまの声': ['neon', 'regg', '全室 最新機種', 'note'], '楽器 くま楽器店': ['metal', 'ship', 'GUITAR・PIANO・修理', 'note'], '中古レコード': ['paint', 'rock', 'JAZZ・歌謡曲・買取', 'disc'],
  'スポーツ用品': ['lamp', 'dela', 'BASEBALL・TENNIS・SKI', 'star'], 'kuma closet': ['lux', 'playf', '', ''], 'USED 古着': ['paint', 'bebas', 'VINTAGE CLOTHING', 'star'], 'MAISON OURS': ['lux', 'playf', '', ''], 'GINZA  BÄR': ['lux', 'playf', 'DEPUIS 1928', ''], '呉服 熊越': ['wood', 'ship', '創業 明治二十年', 'seal'], '人形 熊月': ['dark', 'syuku', '雛人形・五月人形', 'seal'], '料理道具 包丁': ['wood', 'boku', '研ぎ直し 承ります', 'seal'],
  '問屋 卸売': ['paint', 'zen', '現金問屋 小売もいたします', 'seal'], '生地・ボタン': ['paint', 'mplus', '手芸・リボン・型紙', 'star'], 'ゆ 熊の湯': ['wood', 'boku', '薪で沸かしています', 'steam'], 'コインランドリー': ['lamp', 'mplus', '6:00 - 24:00', 'drop'], '理容 クマ': ['metal', 'kais', 'BARBER SHOP', 'sciss'], '歯科・内科': ['lamp', 'zen', '月〜土 9:00 - 18:30', 'tooth'], '学習塾 熊ゼミ': ['lamp', 'zen', '小・中・高 個別指導', 'pen'],
  '不動産': ['lamp', 'zen', '賃貸・売買・管理', 'house'], '花 くまの花屋': ['wood', 'kais', 'fleuriste', 'flower'], 'BAR  月': ['neon', 'playf', '', 'moon'], 'スナック 小熊': ['neon', 'kais', '歌と水割り ソーダも', 'moon'], 'ビジネスホテル': ['metal', 'zen', 'BUSINESS HOTEL 全室禁煙', 'bed'], '旅館 熊野屋': ['dark', 'syuku', '御宿泊・御休憩所', 'seal'], '簡易宿所 一泊': ['paint', 'zen', '全室個室 冷暖房', 'bed'], 'くま信用金庫': ['metal', 'zen', 'KUMA SHINKIN BANK', 'paw'],
};
for (const b of [...BRANDS, ...LOCALS]) D[b.name] = b.sign;
export const signOf = s => D[s.name] || ['lamp', 'zen', '', ''];
const lum = h => { const n = parseInt(h.slice(1).length === 3 ? h.slice(1).replace(/./g, '$&$&') : h.slice(1), 16); return ((n >> 16 & 255) * 0.3 + (n >> 8 & 255) * 0.59 + (n & 255) * 0.11) / 255; };
const mixc = (a, b, t) => { const p = h => { const s = h.length === 4 ? h.slice(1).replace(/./g, '$&$&') : h.slice(1), n = parseInt(s, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }, x = p(a), y = p(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };

/** 文字を枠に入れる。広すぎれば細くし、狭ければ字間を広げる */
function put(g, t, cx, cy, w, size, face, o = {}) {
  g.save(); g.font = `${size}px ${fam(face)}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.letterSpacing = '0px';
  let m = g.measureText(t), W = m.width; const n = [...t].length; let sp = 0; if (o.sp && n > 1) { sp = Math.min(size * o.sp, (w - W) / (n - 1)); if (sp > 0) { g.letterSpacing = sp + 'px'; W += sp * (n - 1); } else sp = 0; }
  const k = Math.min(1, w / W), m2 = g.measureText(t), dy = (m2.actualBoundingBoxAscent - m2.actualBoundingBoxDescent) / 2;
  g.translate(cx + sp * 0.5 * k, cy + dy); g.scale(k, 1); if (o.stroke) { g.lineJoin = 'round'; g.lineWidth = o.lw || size * 0.1; g.strokeStyle = o.stroke; g.strokeText(t, 0, 0); } if (!o.no) g.fillText(t, 0, 0); g.restore(); return W * k;
}
/** 縦書き。のばす棒とかっこは回す */
export function tate(g, t, cx, y0, y1, size, face, o = {}) {
  const a = [...t], n = a.length, st = Math.min(size * (o.lead || 1.08), (y1 - y0) / n), fs = Math.min(size, st * 0.99); g.save(); g.font = `${fs}px ${fam(face)}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  a.forEach((c, i) => { const y = (y0 + y1) / 2 + (i - (n - 1) / 2) * st; g.save(); g.translate(cx, y); if ('ー〜（）-・'.includes(c) && c !== '・') g.rotate(Math.PI / 2); if ('ャュョッァィゥェォ'.includes(c)) g.translate(fs * 0.08, -fs * 0.08); const m = g.measureText(c), dy = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2; g.textBaseline = 'middle'; const yy = c === 'ー' ? 0 : dy; if (o.stroke) { g.lineJoin = 'round'; g.lineWidth = o.lw || fs * 0.12; g.strokeStyle = o.stroke; g.strokeText(c, 0, yy); } if (!o.no) g.fillText(c, 0, yy); g.restore(); }); g.restore();
}
/** しるし。中心と半径で描く */
export function mark(g, k, x, y, r, fg, bg) {
  g.save(); g.translate(x, y); g.scale(r, r); g.fillStyle = g.strokeStyle = fg; g.lineWidth = 0.13; g.lineCap = g.lineJoin = 'round'; const C = (a, b, q, c) => { g.beginPath(); g.arc(a, b, q, 0, 7); if (c) g.fillStyle = c; g.fill(); }, P = (...p) => { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); }, E = (a, b, c, d, t = 0) => { g.beginPath(); g.ellipse(a, b, c, d, t, 0, 7); g.fill(); };
  if (k === 'paw') { E(0, 0.32, 0.56, 0.46); for (const [a, b, t] of [[-0.68, -0.16, -0.5], [-0.27, -0.6, -0.15], [0.27, -0.6, 0.15], [0.68, -0.16, 0.5]]) E(a, b, 0.2, 0.28, t); }
  else if (k === 'bowl') { g.beginPath(); g.arc(0, -0.02, 0.85, 0, Math.PI); g.fill(); g.fillRect(-0.36, 0.72, 0.72, 0.16); g.fillRect(-0.98, -0.12, 1.96, 0.12); for (const a of [-0.4, 0, 0.4]) { g.beginPath(); g.moveTo(a, -0.3); g.bezierCurveTo(a - 0.2, -0.5, a + 0.2, -0.65, a, -0.9); g.stroke(); } }
  else if (k === 'cup') { g.beginPath(); g.roundRect(-0.7, -0.25, 1.15, 0.95, [0.05, 0.05, 0.4, 0.4]); g.fill(); g.beginPath(); g.arc(0.46, 0.14, 0.27, -1.4, 1.4); g.stroke(); g.fillRect(-0.85, 0.8, 1.45, 0.1); for (const a of [-0.35, 0.05]) { g.beginPath(); g.moveTo(a, -0.42); g.bezierCurveTo(a - 0.16, -0.6, a + 0.16, -0.72, a, -0.95); g.stroke(); } }
  else if (k === 'fish') { E(-0.12, 0, 0.75, 0.42); P([0.45, 0], [1, -0.42], [0.88, 0], [1, 0.42]); g.fill(); C(-0.52, -0.1, 0.09, bg); g.strokeStyle = bg; g.lineWidth = 0.07; for (const a of [-0.22, 0.02, 0.26]) { g.beginPath(); g.arc(a - 0.2, 0, 0.3, -0.8, 0.8); g.stroke(); } }
  else if (k === 'bird') { E(0, 0.05, 0.62, 0.5); C(0.55, -0.42, 0.3); P([0.8, -0.5], [1.05, -0.38], [0.8, -0.3]); g.fill(); P([-0.4, -0.1], [-1, -0.5], [-0.85, 0.15]); g.fill(); g.beginPath(); g.moveTo(-0.1, 0.5); g.lineTo(-0.1, 0.9); g.moveTo(0.2, 0.5); g.lineTo(0.2, 0.9); g.stroke(); C(0.62, -0.46, 0.06, bg); }
  else if (k === 'bread') { g.beginPath(); g.roundRect(-0.85, -0.45, 1.7, 1.0, 0.45); g.fill(); g.strokeStyle = bg; for (const a of [-0.4, 0, 0.4]) { g.beginPath(); g.moveTo(a - 0.1, -0.2); g.lineTo(a + 0.1, 0.25); g.stroke(); } }
  else if (k === 'leaf') { for (const a of [-0.7, 0, 0.7]) { g.save(); g.rotate(a); g.beginPath(); g.moveTo(0, 0.8); g.bezierCurveTo(-0.42, 0.1, -0.2, -0.6, 0, -0.95); g.bezierCurveTo(0.2, -0.6, 0.42, 0.1, 0, 0.8); g.fill(); g.restore(); } }
  else if (k === 'pill') { g.rotate(-0.7); g.beginPath(); g.roundRect(-0.95, -0.42, 1.9, 0.84, 0.42); g.fill(); g.fillStyle = bg; g.beginPath(); g.roundRect(0.06, -0.3, 0.76, 0.6, [0.02, 0.3, 0.3, 0.02]); g.fill(); }
  else if (k === 'tooth') { g.beginPath(); g.moveTo(0, -0.62); g.bezierCurveTo(0.4, -0.95, 0.86, -0.72, 0.8, -0.12); g.bezierCurveTo(0.74, 0.35, 0.6, 0.92, 0.4, 0.9); g.bezierCurveTo(0.2, 0.88, 0.26, 0.2, 0, 0.2); g.bezierCurveTo(-0.26, 0.2, -0.2, 0.88, -0.4, 0.9); g.bezierCurveTo(-0.6, 0.92, -0.74, 0.35, -0.8, -0.12); g.bezierCurveTo(-0.86, -0.72, -0.4, -0.95, 0, -0.62); g.fill(); }
  else if (k === 'book') { P([0, -0.45], [-0.9, -0.62], [-0.9, 0.5], [0, 0.72], [0.9, 0.5], [0.9, -0.62]); g.fill(); g.strokeStyle = bg; g.lineWidth = 0.08; P([0, -0.45], [0, 0.7]); g.stroke(); for (const s of [-1, 1]) for (const b of [-0.2, 0.05, 0.3]) { P([s * 0.2, b - 0.02], [s * 0.7, b - 0.12]); g.stroke(); } }
  else if (k === 'bolt') { P([0.2, -0.95], [-0.55, 0.12], [-0.05, 0.12], [-0.25, 0.95], [0.55, -0.2], [0.05, -0.2]); g.fill(); }
  else if (k === 'star') { g.beginPath(); for (let i = 0; i < 10; i++) { const q = i % 2 ? 0.42 : 0.95, a = i * Math.PI / 5 - Math.PI / 2; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } g.fill(); }
  else if (k === 'note') { E(-0.45, 0.6, 0.3, 0.22, -0.4); E(0.5, 0.42, 0.3, 0.22, -0.4); g.fillRect(-0.26, -0.7, 0.12, 1.3); g.fillRect(0.69, -0.88, 0.12, 1.3); P([-0.26, -0.7], [0.81, -0.9], [0.81, -0.55], [-0.26, -0.35]); g.fill(); }
  else if (k === 'disc') { C(0, 0, 0.92); C(0, 0, 0.36, bg); C(0, 0, 0.1, fg); g.strokeStyle = bg; g.lineWidth = 0.03; for (const a of [0.52, 0.64, 0.76]) { g.beginPath(); g.arc(0, 0, a, 0, 7); g.stroke(); } }
  else if (k === 'sciss') { for (const s of [-1, 1]) { g.beginPath(); g.arc(s * 0.36, 0.58, 0.25, 0, 7); g.stroke(); P([s * 0.24, 0.36], [-s * 0.42, -0.9]); g.stroke(); } }
  else if (k === 'pen') { P([-0.85, 0.85], [-0.7, 0.3], [0.5, -0.9], [0.9, -0.5], [-0.3, 0.7]); g.fill(); }
  else if (k === 'house') { P([0, -0.9], [-0.95, -0.05], [-0.7, -0.05], [-0.7, 0.8], [0.7, 0.8], [0.7, -0.05], [0.95, -0.05]); g.fill(); g.fillStyle = bg; g.fillRect(-0.18, 0.2, 0.36, 0.6); }
  else if (k === 'flower') { for (let i = 0; i < 6; i++) E(Math.cos(i * 1.047) * 0.52, Math.sin(i * 1.047) * 0.52, 0.34, 0.34); C(0, 0, 0.28, bg); }
  else if (k === 'moon') { g.beginPath(); g.arc(0, 0, 0.85, 0.7, 5.1); g.arc(0.38, -0.2, 0.66, 4.9, 1.05, true); g.fill(); }
  else if (k === 'bed') { g.fillRect(-0.95, -0.55, 0.14, 1.25); g.fillRect(-0.95, 0.15, 1.9, 0.3); g.fillRect(0.81, 0.15, 0.14, 0.55); g.beginPath(); g.roundRect(-0.7, -0.2, 0.5, 0.28, 0.1); g.fill(); g.beginPath(); g.roundRect(-0.12, -0.24, 1.05, 0.34, 0.12); g.fill(); }
  else if (k === 'drop') { g.beginPath(); g.moveTo(0, -0.95); g.bezierCurveTo(0.7, -0.1, 0.72, 0.85, 0, 0.88); g.bezierCurveTo(-0.72, 0.85, -0.7, -0.1, 0, -0.95); g.fill(); }
  else if (k === 'steam') { g.beginPath(); g.ellipse(0, 0.35, 0.85, 0.42, 0, -0.5, Math.PI + 0.5); g.stroke(); for (const a of [-0.36, 0, 0.36]) { g.beginPath(); g.moveTo(a, 0.4); g.bezierCurveTo(a - 0.28, 0, a + 0.28, -0.4, a, -0.9); g.stroke(); } }
  else if (k === 'lantern') { E(0, 0, 0.62, 0.78); g.fillRect(-0.34, -0.98, 0.68, 0.14); g.fillRect(-0.34, 0.84, 0.68, 0.14); g.strokeStyle = bg; g.lineWidth = 0.05; for (const b of [-0.45, -0.15, 0.15, 0.45]) { g.beginPath(); g.ellipse(0, b, 0.6 * Math.sqrt(1 - b * b * 1.4), 0.07, 0, 0, Math.PI); g.stroke(); } }
  else if (k === 'burger') { g.beginPath(); g.arc(0, -0.12, 0.82, Math.PI, 0); g.fill(); g.beginPath(); g.roundRect(-0.9, 0.0, 1.8, 0.2, 0.1); g.fill(); g.beginPath(); g.roundRect(-0.82, 0.32, 1.64, 0.4, [0.04, 0.04, 0.26, 0.26]); g.fill(); g.fillStyle = bg; for (const [a, b] of [[-0.4, -0.5], [0, -0.66], [0.4, -0.5]]) { g.beginPath(); g.ellipse(a, b, 0.08, 0.05, 0, 0, 7); g.fill(); } }
  else if (k === 'donut') { for (let i = 0; i < 8; i++) C(Math.cos(i * 0.785) * 0.58, Math.sin(i * 0.785) * 0.58, 0.3); C(0, 0, 0.3, bg); }
  else if (k === 'honey') { g.fillRect(-0.5, -0.9, 1.0, 0.22); g.beginPath(); g.moveTo(-0.42, -0.6); g.bezierCurveTo(-1.05, -0.2, -0.95, 0.85, -0.5, 0.9); g.lineTo(0.5, 0.9); g.bezierCurveTo(0.95, 0.85, 1.05, -0.2, 0.42, -0.6); g.fill(); g.fillStyle = bg; g.beginPath(); g.moveTo(-0.5, 0.1); g.quadraticCurveTo(-0.25, 0.5, 0, 0.12); g.quadraticCurveTo(0.25, 0.5, 0.5, 0.1); g.lineTo(0.5, -0.05); g.lineTo(-0.5, -0.05); g.fill(); }
  else if (k === 'crepe') { P([-0.62, -0.25], [0, 0.95], [0.62, -0.25]); g.fill(); C(-0.32, -0.42, 0.34); C(0.32, -0.42, 0.34); C(0, -0.62, 0.32); }
  else if (k === 'meat') { E(-0.1, 0, 0.8, 0.58, -0.25); C(0.28, -0.08, 0.2, bg); g.fillStyle = fg; C(0.28, -0.08, 0.09, fg); }
  g.restore();
}
/** 落款: 朱の四角に白い字 */
const seal = (g, x, y, r, c = '熊') => { g.save(); g.fillStyle = '#b3261e'; g.beginPath(); g.roundRect(x - r, y - r, r * 2, r * 2, r * 0.22); g.fill(); g.fillStyle = '#fbf3e4'; put(g, c, x, y, r * 1.7, r * 1.6, 'syuku'); g.restore(); };

const plank = (g, x, y, w, h, c, R) => { // 木目
  g.fillStyle = c; g.fillRect(x, y, w, h); const dk = lum(c) < 0.4;
  for (let i = 0; i < h * 1.5; i++) { const yy = y + R() * h, a = 0.03 + R() * 0.12; g.strokeStyle = R() < 0.62 ? `rgba(${dk ? '8,4,2' : '92,56,22'},${a})` : `rgba(255,232,190,${a * 0.7})`; g.lineWidth = 0.5 + R() * 1.6; g.beginPath(); g.moveTo(x, yy); let q = yy; for (let k = 1; k <= 8; k++) { const n = yy + Math.sin(k * 0.9 + i) * h * 0.03 * R(); g.quadraticCurveTo(x + w * (k - 0.5) / 8, q, x + w * k / 8, n); q = n; } g.stroke(); }
  for (let i = 0; i < 2 + R() * 2; i++) { const a = x + R() * w, b = y + h * (0.15 + R() * 0.7), r = h * (0.02 + R() * 0.03); for (let k = 5; k > 0; k--) { g.strokeStyle = `rgba(60,32,12,${0.10 + 0.05 * (5 - k)})`; g.lineWidth = 1; g.beginPath(); g.ellipse(a, b, r * k * 1.6, r * k * 0.55, 0, 0, 7); g.stroke(); } }
};
const grime = (g, x, y, w, h, R, a) => { for (let i = 0; i < w / 9; i++) { const xx = x + R() * w, l = h * (0.2 + R() * 0.8), q = g.createLinearGradient(0, y, 0, y + l); q.addColorStop(0, `rgba(40,32,22,${a * R()})`); q.addColorStop(1, 'rgba(40,32,22,0)'); g.fillStyle = q; g.fillRect(xx, y, 1 + R() * 5, l); } };
const rust = (g, x, y, r, R) => { for (let i = 0; i < 16; i++) { g.fillStyle = `rgba(${110 + R() * 50 | 0},${50 + R() * 24 | 0},${18 + R() * 14 | 0},${0.15 + R() * 0.35})`; const a = R() * 6.28, d = R() * r; g.beginPath(); g.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d, r * 0.3 * R() + 0.6, r * 0.22 * R() + 0.6, a, 0, 7); g.fill(); } };

/** 店の看板。part: 'board'=板 'type'=浮かせる文字 'all'=両方（遠くから見る絵）。どれも同じ組みかたになる */
export function fascia(g, s, X, Y, W, H, part) {
  if (!s.name) return; const [mk, face, sub, ic] = signOf(s), R = rng(s.idx * 77 + 5), B = part !== 'type', T = part !== 'board'; g.save(); g.translate(X, Y); g.beginPath(); g.rect(0, 0, W, H); g.clip();
  const ns = s.name.trim().split(/\s+/), lead = ns.length > 1 ? ns[0] : '', main = ns.length > 1 ? ns.slice(1).join(' ') : ns[0]; let bg = s.bg, fg = s.fg;
  if (mk === 'wood') { bg = ['#c79a62', '#b98a55', '#d3ab74', '#a87a48'][s.idx % 4]; fg = '#17110c'; } if (mk === 'dark') { bg = ['#35210f', '#2a1a10', '#40281a'][s.idx % 3]; fg = lum(s.fg) > 0.55 ? s.fg : '#e9cf96'; }
  if (mk === 'neon') { bg = lum(s.bg) < 0.3 ? mixc(s.bg, '#0c0c12', 0.55) : '#14121a'; } const L = lum(bg), ink2 = L > 0.45 ? mixc(fg, '#000000', 0.25) : mixc(fg, bg, 0.18);
  if (B) {
    if (mk === 'wood' || mk === 'dark') { plank(g, 0, 0, W, H, bg, R); const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, 'rgba(0,0,0,.28)'); q.addColorStop(0.16, 'rgba(0,0,0,0)'); q.addColorStop(0.86, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(0,0,0,.24)'); g.fillStyle = q; g.fillRect(0, 0, W, H); grime(g, 0, 0, W, H, R, 0.28); }
    else if (mk === 'metal') { g.fillStyle = bg; g.fillRect(0, 0, W, H); for (let i = 0; i < H * 2; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},${0.05 * R()})`; g.fillRect(0, R() * H, W, 0.7); } g.fillStyle = 'rgba(0,0,0,.42)'; for (const k of [0.25, 0.5, 0.75]) g.fillRect(W * k, 0, 1.2, H); g.fillStyle = 'rgba(255,255,255,.14)'; for (const k of [0.25, 0.5, 0.75]) g.fillRect(W * k + 1.2, 0, 1, H); g.fillStyle = mixc(bg, fg, 0.7); g.fillRect(0, H * 0.92, W, H * 0.022); }
    else if (mk === 'lux') { g.fillStyle = bg; g.fillRect(0, 0, W, H); for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(${L > 0.5 ? '120,110,96' : '210,200,184'},${0.04 + R() * 0.12})`; g.lineWidth = 0.5 + R() * 2.2; g.beginPath(); let a = R() * W, b = -5; g.moveTo(a, b); while (b < H + 5) { a += (R() - 0.35) * H * 0.4; b += H * 0.16; g.lineTo(a, b); } g.stroke(); } }
    else if (mk === 'neon') { g.fillStyle = bg; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(255,255,255,.035)'; for (let i = 0; i < W; i += H * 0.09) g.fillRect(i, 0, H * 0.045, H); g.strokeStyle = mixc(fg, '#ffffff', 0.15); g.lineWidth = H * 0.022; g.beginPath(); g.roundRect(H * 0.09, H * 0.09, W - H * 0.18, H * 0.82, H * 0.14); g.stroke(); g.globalAlpha = 0.4; g.lineWidth = H * 0.012; g.beginPath(); g.roundRect(H * 0.15, H * 0.15, W - H * 0.3, H * 0.7, H * 0.1); g.stroke(); g.globalAlpha = 1; }
    else if (mk === 'paint') { g.fillStyle = mixc(bg, '#8a8272', 0.14); g.fillRect(0, 0, W, H); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${R() < 0.6 ? '255,250,235' : '60,50,38'},${0.07 * R()})`; g.beginPath(); g.ellipse(R() * W, R() * H, R() * H * 0.3, R() * H * 0.12, R() * 3, 0, 7); g.fill(); } g.strokeStyle = fg; g.globalAlpha = 0.75; g.lineWidth = H * 0.028; g.strokeRect(H * 0.09, H * 0.1, W - H * 0.18, H * 0.8); g.globalAlpha = 1; }
    else { const q = g.createLinearGradient(0, 0, 0, H), li = mixc(bg, '#ffffff', 0.10), sh = mixc(bg, '#000000', 0.10); q.addColorStop(0, sh); q.addColorStop(0.24, li); q.addColorStop(0.5, bg); q.addColorStop(0.76, li); q.addColorStop(1, sh); g.fillStyle = q; g.fillRect(0, 0, W, H); const c2 = s.stripe || mixc(fg, bg, 0.1); g.fillStyle = c2; g.fillRect(0, H * 0.86, W, H * 0.14); if (s.stripe) { g.fillStyle = fg; g.fillRect(0, H * 0.78, W, H * 0.08); } else { g.fillStyle = c2; g.fillRect(0, 0, W, H * 0.05); } g.fillStyle = 'rgba(0,0,0,.16)'; for (const k of [1 / 3, 2 / 3]) g.fillRect(W * k, 0, 1, H); }
  }
  // 組みかた: 左にしるしか落款、上に小さく業種、中央に大きく店の名、右か下に添え書き
  const pad = H * 0.24 , fr = mk === 'neon' ? 0.13 : mk === 'paint' ? 0.09 : 0, top = mk === 'lamp' ? H * 0.05 : H * fr, bot = mk === 'lamp' ? H * (s.stripe ? 0.78 : 0.86) : H * (mk === 'metal' ? 0.93 : 1 - fr), cy = (top + bot) / 2, h = bot - top, printed = mk === 'paint', gd = part === 'all' || (printed ? B : T), flat = part === 'all' || B; let x0 = pad, x1 = W - pad;
  const wa = ['boku', 'syuku', 'regg', 'ship', 'antq'].includes(face), jp = /[ぁ-ん一-龥ァ-ヶ]/.test(main);
  if (ic && ic !== 'seal') { const r = h * 0.30; if (gd) { if (mk === 'lamp') { g.fillStyle = fg; g.beginPath(); g.arc(x0 + r, cy, r * 1.12, 0, 7); g.fill(); mark(g, ic, x0 + r, cy, r * 0.70, bg, fg); } else mark(g, ic, x0 + r, cy, r * 0.92, mk === 'neon' ? mixc(fg, '#ffffff', 0.4) : ic === 'lantern' ? '#c23a22' : fg, bg); } x0 += r * 2.5; }
  if (ic === 'seal') { const r = h * 0.15; if (flat) seal(g, x1 - r, bot - r - h * 0.17, r, main.includes('熊') ? '熊' : 'くま'[s.idx % 2]); x1 -= r * 2.6; }
  if (lead && jp && [...lead].length <= 4 && wa) { const w = h * ([...lead].length < 2 ? 0.62 : [...lead].length < 3 ? 0.34 : 0.25); if (flat) { g.fillStyle = mk === 'wood' ? '#5a2018' : ink2; tate(g, lead, x0 + w * 0.5, top + h * 0.1, bot - h * 0.1, w, face); } x0 += w * 1.35; }
  const small = sub && [...sub].length, up = lead && !(jp && [...lead].length <= 4 && wa), dn = !!small && mk !== 'dark'; let y = cy, fs = h * (up || dn ? 0.62 : 0.74);
  if (up) { y += h * 0.09; if (flat) { g.fillStyle = ink2; put(g, lead, (x0 + x1) / 2, top + h * 0.17, (x1 - x0) * 0.9, h * 0.17, /[a-z]/i.test(lead) ? 'bebas' : 'zen', { sp: 0.35 }); } if (dn) fs = h * 0.5; else fs = h * 0.64; }
  if (dn) { y -= h * (up ? 0.03 : 0.10); if (flat) { g.fillStyle = ink2; const lat = !/[ぁ-ん一-龥ァ-ヶ]/.test(sub); put(g, sub, (x0 + x1) / 2, bot - h * 0.145, (x1 - x0) * 0.94, h * 0.145, lat ? (mk === 'lux' ? 'playf' : 'bebas') : wa ? 'ship' : 'zen', { sp: 0.28 }); } }
  if (small && mk === 'dark') { const w = h * 0.17, cs = sub.split(/[ ・]/); if (flat) { g.fillStyle = ink2; cs.slice(0, 2).forEach((c, i) => tate(g, c, x1 - w * (0.5 + i * 1.25), top + h * 0.12, bot - h * 0.12, h * 0.155, 'ship')); } x1 -= w * (1.25 * Math.min(2, cs.length) + 0.3); }
  if (gd) { const cx = (x0 + x1) / 2, w = x1 - x0, o = { sp: mk === 'lux' ? 0.32 : jp ? 0.12 : 0.05 };
    if (mk === 'neon') { g.fillStyle = mixc(fg, '#ffffff', 0.55); put(g, main, cx, y, w, fs, face, { ...o, stroke: fg, lw: fs * 0.09 }); }
    else if (mk === 'dark') { const q = g.createLinearGradient(0, y - fs / 2, 0, y + fs / 2); q.addColorStop(0, mixc(fg, '#ffffff', 0.25)); q.addColorStop(1, mixc(fg, '#6a4a14', 0.25)); g.fillStyle = q; put(g, main, cx, y, w, fs, face, o); }
    else if (mk === 'lamp' && L < 0.75 && lum(fg) > 0.6) { g.fillStyle = fg; put(g, main, cx, y, w, fs, face, { ...o, stroke: mixc(bg, '#000000', 0.45), lw: fs * 0.13 }); g.fillStyle = fg; put(g, main, cx, y, w, fs, face, o); }
    else { g.fillStyle = fg; put(g, main, cx, y, w, mk === 'lux' ? fs * 0.8 : fs, face, o); } }
  if (B && printed) { grime(g, 0, 0, W, H, R, 0.4); for (const a of [0.02, 0.34, 0.66, 0.98]) for (const b of [0.06, 0.94]) rust(g, W * a, H * b, H * 0.05, R); for (let i = 0; i < 4; i++) rust(g, R() * W, H * (0.9 + 0.1 * R()), H * 0.08 * R() + 1, R); }
  g.restore();
}
/** 光りかた: [板, 文字]（夜に自分で光る強さ） */
export const glowOf = s => ({ wood: [0.16, 0.16], dark: [0.14, 0.3], lamp: [0.95, 0.95], metal: [0.05, 1.0], paint: [0.14, 0.14], lux: [0.07, 0.8], neon: [0.35, 1.9] })[signOf(s)[0]];
export const typeRaised = s => signOf(s)[0] !== 'paint';

export const FC = 6, FW = 680, FH = 154;
/** 看板の板（上半分）と、浮かせる文字（下半分、まわりは透明） */
export function fasciaAtlas(shops, k, aniso) {
  const rows = Math.ceil(shops.length / FC), lim = matchMedia('(pointer: coarse)').matches ? 16e6 : 33e6; k = Math.min(k, Math.sqrt(lim / (4096 * rows * (FH + 4) * 2)), 8192 / (rows * (FH + 4) * 2)); const c = textCanvas(4096 * k, rows * (FH + 4) * 2 * k, g => { g.scale(k, k); shops.forEach((s, i) => { const x = (i % FC) * (FW + 2), y = (i / FC | 0) * (FH + 4); if (!s.name) return; fascia(g, s, x, y, FW, FH, 'board'); if (typeRaised(s)) fascia(g, s, x, y + rows * (FH + 4), FW, FH, 'type'); }); });
  const t = canvasTex(c, false, aniso); t.premultiplyAlpha = false; return { t, rows };
}
/** 絵の中の場所 [u0,v0,u1,v1] */
export const fasciaUV = (i, rows, type) => { const w = 4096, h = rows * (FH + 4) * 2, x = (i % FC) * (FW + 2), y = (i / FC | 0) * (FH + 4) + (type ? rows * (FH + 4) : 0); return [(x + 1) / w, 1 - (y + FH - 1) / h, (x + FW - 1) / w, 1 - (y + 1) / h]; };

// ───── ビルの袖看板・壁の看板・屋上の広告 ─────
const VD = { 居酒屋: ['boku', '#8c1c13', '#fbeed0'], カラオケ: ['regg', '#3b1466', '#ffe14d'], ラーメン: ['pott', '#c41e1e', '#fff7df'], 麻雀: ['zen', '#0f5a3c', '#f6f1dd'], 質: ['ship', '#123a7a', '#ffffff'], 焼肉: ['boku', '#1a1210', '#ff5a36'], 薬: ['zen', '#ffffff', '#0b7a4b'], 歯科: ['mplus', '#f4fbff', '#1a7fb5'], 学習塾: ['zen', '#ffd400', '#12307a'], 不動産: ['zen', '#0d6b3c', '#ffffff'], 喫茶: ['kais', '#3a2217', '#f1d9a4'], 'ＢＡＲ': ['playf', '#121216', '#d9b36a'], サウナ: ['dela', '#e8590c', '#ffffff'], ホテル: ['zen', '#0e2747', '#e9d8a6'], 寿司: ['boku', '#f3ead3', '#10264a'], そば: ['boku', '#efe5cb', '#1d1a16'], 古本: ['syuku', '#e9dfc4', '#5a1f14'], 電子部品: ['zen', '#ffe600', '#1a1a1a'], 無線: ['zen', '#0a4fa3', '#ffffff'], 模型: ['rock', '#f06a1e', '#ffffff'], 人形: ['syuku', '#5e1523', '#f4d9a2'], 楽器: ['ship', '#1c1c1e', '#e7c15a'], カレー: ['dela', '#f2a900', '#5a1a08'], 囲碁将棋: ['syuku', '#d7b070', '#1b120a'], 碁会所: ['syuku', '#d7b070', '#1b120a'], 鍼灸: ['zen', '#ffffff', '#2a6e4f'], 整骨院: ['mplus', '#e9f7ef', '#13804f'], 美容室: ['kais', '#f7eef1', '#8a2f57'], 酒: ['boku', '#f4ecd8', '#7a1420'], 定食: ['pott', '#fff4d6', '#b3261e'], 中華: ['regg', '#d11f1f', '#ffe259'], うなぎ: ['boku', '#2b3a2e', '#f3e2b3'], 天ぷら: ['syuku', '#efe2c4', '#7a3512'], もんじゃ: ['pott', '#e4572e', '#fff6df'], 甘味: ['syuku', '#f6dfe3', '#6b1f3a'], 写真館: ['kais', '#18181a', '#e9e4d8'], 印刷: ['zen', '#ffffff', '#1c1c1c'], 画材: ['rock', '#1c5fa8', '#ffffff'], 占い: ['antq', '#2b1650', '#f0c85a'], 古着: ['dela', '#1f4d46', '#f4e9cc'], ゲーム: ['rock', '#141433', '#5af0ff'], まんが: ['rock', '#ffde21', '#d0202a'], 雀荘: ['zen', '#214a2b', '#f6e9b8'], スナック: ['kais', '#4a1238', '#ffb3d6'], 焼鳥: ['boku', '#2a1510', '#ffd889'], おでん: ['boku', '#efe3c8', '#8a2415'], 銭湯: ['boku', '#eaf4f7', '#154a80'] };
const VI = { カラオケ: 'note', ラーメン: 'bowl', 薬: 'pill', 歯科: 'tooth', 学習塾: 'pen', 不動産: 'house', 喫茶: 'cup', 'ＢＡＲ': 'moon', ホテル: 'bed', 古本: 'book', 電子部品: 'bolt', 無線: 'bolt', 模型: 'star', 楽器: 'note', カレー: 'bowl', 整骨院: 'paw', 美容室: 'sciss', 酒: 'lantern', 居酒屋: 'lantern', 定食: 'bowl', 中華: 'bowl', 古着: 'star', ゲーム: 'star', まんが: 'book', 銭湯: 'steam', サウナ: 'steam', スナック: 'moon', 焼鳥: 'bird', 花: 'flower' };
export function vsign(g, t, x, y, w, h, i) { // 縦の袖看板
  const [f, bg, fg] = VD[t] || ['zen', '#ffffff', '#222222'], R = rng(i * 13 + 3), lay = i % 4, ic = VI[t], acc = lum(bg) > 0.5 ? fg : mixc(bg, '#000000', 0.35), on = lum(bg) > 0.5 ? bg : fg; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip();
  const q = g.createLinearGradient(0, 0, w, 0); q.addColorStop(0, mixc(bg, '#000000', 0.12)); q.addColorStop(0.3, mixc(bg, '#ffffff', 0.07)); q.addColorStop(0.7, bg); q.addColorStop(1, mixc(bg, '#000000', 0.12)); g.fillStyle = q; g.fillRect(0, 0, w, h); let a = h * 0.05, b = h * 0.95; const n = [...t].length;
  if (lay === 0 || lay === 2) { const k = w * 0.78; g.fillStyle = acc; g.fillRect(0, h - k, w, k); g.fillStyle = on; put(g, `${2 + i % 6}F`, w / 2, h - k * 0.58, w * 0.7, k * 0.62, 'bebas'); put(g, ['年中無休', '予約承ります', '営業中', 'エレベーター有'][i >> 2 & 3], w / 2, h - k * 0.15, w * 0.86, k * 0.17, 'zen'); b = h - k - h * 0.02; }
  if (ic && (lay !== 1 || n < 4)) { const r = w * 0.27; if (lay === 2) { g.fillStyle = fg; g.fillRect(0, 0, w, w * 0.86); mark(g, ic, w / 2, w * 0.43, r, bg, fg); } else mark(g, ic, w / 2, w * 0.45, r, fg, bg); a = w * 0.9; }
  if (lay === 1) { g.strokeStyle = fg; g.lineWidth = w * 0.03; g.strokeRect(w * 0.07, w * 0.07, w * 0.86, h - w * 0.14); a = Math.max(a, h * 0.06); b = Math.min(b, h * 0.94); } if (lay === 3) { g.fillStyle = fg; g.fillRect(w * 0.1, h - w * 0.36, w * 0.8, w * 0.05); put(g, 'KUMA BLDG.', w / 2, h - w * 0.17, w * 0.8, w * 0.17, 'bebas', { sp: 0.1 }); b = h - w * 0.44; }
  g.fillStyle = fg; tate(g, t, w / 2, a, b, w * (n < 3 ? 0.84 : 0.76), f, { lead: n < 3 ? 1.35 : 1.06 }); grime(g, 0, 0, w, h, R, 0.16); g.restore();
}
/** 雑居ビルの看板の列にはめる、1 軒ぶんの板（横 1.1m・縦 0.78m） */
export function panel(g, s, x, y, W, H) {
  const [mk, face, sub, ic] = signOf(s), R = rng(s.idx * 31 + 11), lay = s.idx % 5, ns = s.name.trim().split(/\s+/), lead = ns.length > 1 ? ns[0] : '', main = ns.length > 1 ? ns.slice(1).join(' ') : ns[0], dk = mk === 'wood' ? ['#f3ead6', '#1d140c'] : mk === 'dark' || mk === 'lux' ? [lum(s.bg) > 0.4 ? '#1b1613' : s.bg, lum(s.fg) > 0.5 ? s.fg : '#f0dca8'] : [s.bg, s.fg]; let [bg, fg] = dk; if (lay === 3) [bg, fg] = [fg, bg];
  g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, W, H); g.clip(); g.fillStyle = bg; g.fillRect(0, 0, W, H); const jp = /[ぁ-ん一-龥ァ-ヶ]/.test(main), n = [...main].length, kind = sub || lead, ink = lum(bg) > 0.45 ? mixc(fg, '#000000', 0.2) : fg; let top = H * 0.08, bot = H * 0.94, x0 = W * 0.06, x1 = W * 0.94;
  if (kind && lay !== 4) { const h = H * 0.23, up = lay === 1 || lay === 2; g.fillStyle = fg; g.fillRect(0, up ? 0 : H - h, W, h); g.fillStyle = bg; put(g, kind, W / 2, up ? h * 0.54 : H - h * 0.46, W * 0.88, h * 0.66, /[ぁ-ん一-龥ァ-ヶ]/.test(kind) ? 'zen' : 'bebas', { sp: 0.1 }); if (up) top = h + H * 0.05; else bot = H - h - H * 0.04; }
  if (lead && lead !== kind) { g.fillStyle = ink; put(g, lead, W / 2, top + H * 0.07, W * 0.8, H * 0.13, /[ぁ-ん一-龥ァ-ヶ]/.test(lead) ? 'zen' : 'bebas', { sp: 0.2 }); top += H * 0.16; }
  const m = (top + bot) / 2; if (ic && ic !== 'seal' && n <= 4) { const r = Math.min(W * 0.14, (bot - top) * 0.36); mark(g, ic, x0 + r, m, r, fg, bg); x0 += r * 2.3; }
  g.fillStyle = fg; if (n > 5 && jp && !main.includes(' ')) { const c = Math.ceil(n / 2), a = [...main]; put(g, a.slice(0, c).join(''), (x0 + x1) / 2, m - (bot - top) * 0.23, x1 - x0, (bot - top) * 0.45, face); put(g, a.slice(c).join(''), (x0 + x1) / 2, m + (bot - top) * 0.25, x1 - x0, (bot - top) * 0.45, face); } else put(g, main, (x0 + x1) / 2, m, x1 - x0, (bot - top) * 0.82, face);
  grime(g, 0, 0, W, H, R, 0.14); g.restore();
}
export const PC = 12, PR = 17;
/** 看板の絵（右半分）の中の、板の場所 */
export const panelUV = k => { const a = 1024 / PC, b = 1024 / PR, x = 1024 + (k % PC) * a, y = (k / PC | 0) * b; return [(x + 0.5) / 2048, 1 - (y + b - 0.5) / 1024, (x + a - 0.5) / 2048, 1 - (y + 0.5) / 1024]; };
export function psign(g, t, x, y, w, h, i) { // 壁の四角い看板
  const [f, bg, fg] = VD[t] || ['zen', '#ffffff', '#222222'], ic = VI[t]; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, mixc(bg, '#ffffff', 0.08)); q.addColorStop(1, mixc(bg, '#000000', 0.12)); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.fillStyle = lum(bg) > 0.5 ? fg : mixc(bg, '#000000', 0.4); g.fillRect(0, h * 0.78, w, h * 0.22); g.fillStyle = lum(bg) > 0.5 ? bg : fg; put(g, ['この階段を上がって', '本日 営業中', 'ご自由に お入りください', '見学歓迎'][i % 4], w / 2, h * 0.89, w * 0.86, h * 0.12, 'zen'); const n = [...t].length; let cx = w / 2, ww = w * 0.86; if (ic && n < 4) { mark(g, ic, w * 0.2, h * 0.39, h * 0.22, fg, bg); cx = w * 0.63; ww = w * 0.6; } g.fillStyle = fg; put(g, t, cx, h * 0.39, ww, h * 0.5, f, { sp: 0.06 }); g.restore();
}
const AD = [['dela', '#0a2f6b', '#ffffff', '#f2b632', 'のどに、東京の夏。', 'lantern'], ['mplus', '#ffcf3f', '#6a2c0c', '#ffffff', 'ひとくちで、しあわせ。', 'flower'], ['bebas', '#101418', '#ffffff', '#e4572e', 'WALK THE CITY', 'paw'], ['zen', '#e9ecef', '#123a6b', '#e08a00', 'まちの骨組みを、つくる。', 'house'], ['mplus', '#2aa7a0', '#ffffff', '#ffe27a', 'となりにいる、という保険。', 'paw'], ['bebas', '#0c1c3c', '#e8f1ff', '#39c0ff', 'POWER FOR SMALL PAWS', 'bolt'], ['ship', '#10243e', '#f3e6c0', '#c9a13b', '三日月と、ともに百年。', 'moon'], ['rock', '#fff27a', '#e23b2e', '#3aa655', 'すっぱい。あまい。まぶしい。', 'drop'], ['mplus', '#ffffff', '#0b7a4b', '#7ac36a', '夜の咳に、しずかな一包。', 'pill'], ['ship', '#f4f1e8', '#1a1a1a', '#b3261e', 'けさの東京を、けさのうちに。', 'book'], ['dela', '#b3141c', '#ffffff', '#ffffff', '坂の多い町に、強い。', 'star'], ['rock', '#dff3fb', '#17557f', '#5ab4dc', '冷やす技術、しろくま印。', 'drop'], ['boku', '#eaf4f7', '#154a80', '#c23a22', '薪で沸かした、熱い湯。', 'steam'], ['bebas', '#1b1b1d', '#f2f2ee', '#e23b2e', 'SEE WHAT BEARS SEE', 'disc'], ['syuku', '#efe2c4', '#3a1a0c', '#b3261e', '杉樽で、ひと夏ふた冬。', 'seal'], ['kais', '#1f7a8c', '#ffffff', '#ffd166', 'きょうは、どこの駅で降りよう。', 'star']];
export function hsign(g, t, x, y, w, h, i) { // 屋上の広告
  const [f, bg, fg, ac, cp, ic] = AD[i % AD.length], R = rng(i * 31 + 9); g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); const q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, mixc(bg, '#ffffff', 0.10)); q.addColorStop(1, mixc(bg, '#000000', 0.18)); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.fillStyle = ac; g.globalAlpha = 0.92; const v = i % 3; g.beginPath(); if (v === 0) g.arc(w * 0.86, h * 0.5, h * 0.62, 0, 7); else if (v === 1) { g.moveTo(w * 0.74, 0); g.lineTo(w, 0); g.lineTo(w, h); g.lineTo(w * 0.66, h); } else { g.rect(0, h * 0.84, w, h * 0.16); } g.fill(); g.globalAlpha = 1;
  const mx = v === 2 ? w * 0.88 : w * 0.86; if (ic === 'seal') seal(g, mx, h * 0.45, h * 0.26); else mark(g, ic, mx, h * (v === 2 ? 0.42 : 0.5), h * 0.33, v === 2 ? ac : bg, v === 2 ? bg : ac);
  g.fillStyle = fg; g.globalAlpha = 0.9; put(g, cp, w * 0.35, h * 0.2, w * 0.6, h * 0.14, /[A-Z]/.test(cp) ? 'bebas' : 'ship', { sp: 0.18 }); g.globalAlpha = 1; put(g, t, w * 0.35, h * 0.55, w * 0.6, h * 0.46, f, { sp: 0.08 }); g.fillStyle = v === 2 ? bg : fg; g.globalAlpha = 0.75; put(g, 'KUMA TOKYO  AD SPACE No.' + (101 + i), w * 0.35, h * 0.92, w * 0.5, h * 0.08, 'bebas', { sp: 0.2 }); g.globalAlpha = 1; grime(g, 0, 0, w, h, R, 0.12); g.restore();
}
