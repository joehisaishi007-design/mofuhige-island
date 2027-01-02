// 画像はすべてここで描いて作る（外部の画像ファイルは使わない）。
import * as THREE from 'three';
import { adAtlas } from './ads.js';
import { textCanvas, canvasTex, FONT, FONT_MIN } from './gfx.js';
import { rng } from './field.js';
import { BRANDS, GONE, brandOf } from './brands.js';
import { LOCALS } from './local.js';
import { fam, fascia, fasciaAtlas, vsign, hsign, psign, panel, PC, PR } from './signs.js';

// ───── 店の一覧（1 階の店先の絵と、店の種類） ─────
// type: noren=のれんの和風店 glass=ガラス張り open=店先に品物を並べる bright=明るい看板の店 door=住宅や裏口など
// food があれば食べられる店（foods.js の id）
export const SHOPS = [
  { cat: 'ramen', name: 'らーめん くま屋', type: 'noren', bg: '#7a1f18', fg: '#fff3d6', noren: '#b3261e', food: 'ramen' },
  { cat: 'ramen', name: '中華そば 月の輪', type: 'noren', bg: '#e8dcc0', fg: '#3a2a1c', noren: '#f1ead8', food: 'ramen' },
  { cat: 'izakaya', name: '居酒屋 はちみつ', type: 'noren', bg: '#2e2a26', fg: '#ffd27a', noren: '#3b4a7a', food: 'yakitori' },
  { cat: 'izakaya', name: '大衆酒場 ひぐま', type: 'noren', bg: '#f0e8d0', fg: '#b3261e', noren: '#f7f2e4', food: 'yakitori' },
  { cat: 'yakitori', name: 'やきとり 鳥熊', type: 'noren', bg: '#3a2416', fg: '#ffe9b8', noren: '#8a2d1c', food: 'yakitori' },
  { cat: 'soba', name: '手打そば 熊笹', type: 'noren', bg: '#d9d2bd', fg: '#2b2b2b', noren: '#2f4f6f', food: 'soba' },
  { cat: 'sushi', name: '江戸前 鮨くま', type: 'noren', bg: '#efe9da', fg: '#1d2f4f', noren: '#fbf8ef', food: 'sushi' },
  { cat: 'unagi', name: 'うなぎ 川熊', type: 'noren', bg: '#31403a', fg: '#f4e7c3', noren: '#56401f', food: 'unagi' },
  { cat: 'tempura', name: '天ぷら 熊はし', type: 'noren', bg: '#e4d7b8', fg: '#4a2f17', noren: '#93401f', food: 'tempura' },
  { cat: 'monja', name: 'もんじゃ くまの手', type: 'noren', bg: '#c94a2c', fg: '#fff6df', noren: '#f0e2c0', food: 'monja' },
  { cat: 'chanko', name: 'ちゃんこ 熊ノ海', type: 'noren', bg: '#e9e2cf', fg: '#222', noren: '#5b2a6b', food: 'chanko' },
  { cat: 'curry', name: '欧風カレー ベア', type: 'glass', bg: '#6b3a1f', fg: '#ffd98a', food: 'curry' },
  { cat: 'kissaten', name: '純喫茶 しろくま', type: 'glass', bg: '#4a2f22', fg: '#f3deb0', food: 'coffee' },
  { cat: 'cafe', name: 'KUMA COFFEE', type: 'glass', bg: '#e9e6df', fg: '#2a2a2a', food: 'coffee' },
  { cat: 'bakery', name: 'パン工房 こぐま', type: 'glass', bg: '#f2d9a6', fg: '#6a3a16', food: 'pan' },
  { cat: 'wagashi', name: '御菓子司 熊乃屋', type: 'noren', bg: '#ece6d6', fg: '#5a2d2d', noren: '#6b2f3a', food: 'dango' },
  { cat: 'senbei', name: '手焼せんべい', type: 'open', bg: '#d8c9a3', fg: '#402a14', food: 'senbei' },
  { cat: 'taiyaki', name: 'たい焼き', type: 'open', bg: '#fbe9b0', fg: '#b3261e', food: 'taiyaki' },
  { cat: 'crepe', name: 'CREPE くまクレープ', type: 'bright', bg: '#ff8fb1', fg: '#ffffff', food: 'crepe' },
  { cat: 'ningyoyaki', name: '人形焼', type: 'open', bg: '#b3261e', fg: '#ffe9a8', food: 'ningyoyaki' },
  { cat: 'tsukudani', name: '佃煮 元祖', type: 'noren', bg: '#3d2f24', fg: '#f0deb4', noren: '#2c3b2f', food: 'tsukudani' },
  { cat: 'korean', name: '韓国料理 コムタン', type: 'bright', bg: '#e03a3a', fg: '#fff', food: 'korean' },
  { cat: 'fish', name: '鮮魚 魚熊', type: 'open', bg: '#e9f1f4', fg: '#14457a', food: 'sushi' },
  { cat: 'yaoya', name: '八百屋 やまくま', type: 'open', bg: '#e7efd9', fg: '#2f6b2a' },
  { cat: 'niku', name: '精肉 コロッケ', type: 'open', bg: '#f6e6e0', fg: '#a02020', food: 'korokke' },
  { cat: 'tofu', name: 'とうふ', type: 'open', bg: '#f1f1ea', fg: '#2a4f7a' },
  { cat: 'rice', name: '米・酒 くま商店', type: 'open', bg: '#dccfa8', fg: '#3a2a14' },
  { cat: 'conbini', name: 'くまマート 24', type: 'bright', bg: '#ffffff', fg: '#1f7a4d', stripe: '#f2a100' },
  { cat: 'conbini', name: 'ベアーズストア', type: 'bright', bg: '#ffffff', fg: '#1b4fa0', stripe: '#d83a3a' },
  { cat: 'drug', name: 'くすり くまドラッグ', type: 'bright', bg: '#ffe14a', fg: '#d0202a' },
  { cat: 'book', name: '書店 熊文堂', type: 'glass', bg: '#2d4a3a', fg: '#f3ecd4' },
  { cat: 'usedbook', name: '古書 くま書房', type: 'open', bg: '#5a4630', fg: '#f1e3bf' },
  { cat: 'usedbook', name: '古本買入 山猫堂', type: 'open', bg: '#e6dcc0', fg: '#2f2a22' },
  { cat: 'denki', name: '電子部品 クマ無線', type: 'open', bg: '#ffe85a', fg: '#1a1a1a' },
  { cat: 'denki', name: 'パーツ・ジャンク', type: 'open', bg: '#2a6fd0', fg: '#ffffff' },
  { cat: 'hobby', name: 'ホビー くま模型', type: 'bright', bg: '#f25c2a', fg: '#ffffff' },
  { cat: 'game', name: 'GAME ベアーズ', type: 'bright', bg: '#1c1c3a', fg: '#ff5ad1' },
  { cat: 'karaoke', name: 'カラオケ くまの声', type: 'bright', bg: '#d0206a', fg: '#fff26a' },
  { cat: 'gakki', name: '楽器 くま楽器店', type: 'glass', bg: '#232323', fg: '#f0c24a' },
  { cat: 'record', name: '中古レコード', type: 'glass', bg: '#c9c2b0', fg: '#b3261e' },
  { cat: 'sports', name: 'スポーツ用品', type: 'bright', bg: '#1f5fbf', fg: '#ffffff' },
  { cat: 'fashion', name: 'kuma closet', type: 'glass', bg: '#f4f1ea', fg: '#222' },
  { cat: 'fashion', name: 'USED 古着', type: 'glass', bg: '#3a5f5a', fg: '#f6efd8' },
  { cat: 'luxury', name: 'MAISON OURS', type: 'glass', bg: '#1a1a1a', fg: '#d9c28a' },
  { cat: 'luxury', name: 'GINZA  BÄR', type: 'glass', bg: '#efeae0', fg: '#3a3a3a' },
  { cat: 'kimono', name: '呉服 熊越', type: 'noren', bg: '#e8e0cc', fg: '#3a2a4a', noren: '#3a2a5a' },
  { cat: 'ningyo', name: '人形 熊月', type: 'glass', bg: '#6a1f2a', fg: '#f3d9a0' },
  { cat: 'dogu', name: '料理道具 包丁', type: 'open', bg: '#f1f1f1', fg: '#1f1f1f' },
  { cat: 'tonya', name: '問屋 卸売', type: 'open', bg: '#d5d0c0', fg: '#1f3f7a' },
  { cat: 'fabric', name: '生地・ボタン', type: 'open', bg: '#f0d8e0', fg: '#7a1f4a' },
  { cat: 'sento', name: 'ゆ 熊の湯', type: 'noren', bg: '#e9e3d2', fg: '#1f4f8a', noren: '#1f4f8a' },
  { cat: 'laundry', name: 'コインランドリー', type: 'bright', bg: '#bfe6f5', fg: '#1f5f8a' },
  { cat: 'barber', name: '理容 クマ', type: 'glass', bg: '#f3f3f3', fg: '#2a4fa0', pole: true },
  { cat: 'clinic', name: '歯科・内科', type: 'glass', bg: '#eaf2ee', fg: '#2a7a5a' },
  { cat: 'juku', name: '学習塾 熊ゼミ', type: 'bright', bg: '#1f3f9a', fg: '#ffe24a' },
  { cat: 'fudosan', name: '不動産', type: 'glass', bg: '#2f7a3a', fg: '#ffffff', flyers: true },
  { cat: 'flower', name: '花 くまの花屋', type: 'open', bg: '#e6efe0', fg: '#3a6a3a' },
  { cat: 'bar', name: 'BAR  月', type: 'door', bg: '#1f1f24', fg: '#e8c070' },
  { cat: 'snack', name: 'スナック 小熊', type: 'door', bg: '#4a1f3a', fg: '#ffb8d8' },
  { cat: 'hotel', name: 'ビジネスホテル', type: 'glass', bg: '#5a4a3a', fg: '#f3e6c0' },
  { cat: 'ryokan', name: '旅館 熊野屋', type: 'noren', bg: '#3a2c20', fg: '#f0deb4', noren: '#3f2f24' },
  { cat: 'doya', name: '簡易宿所 一泊', type: 'door', bg: '#cfc8b4', fg: '#2a2a2a' },
  { cat: 'office', name: '', type: 'lobby', bg: '#b8c0c6', fg: '#333' },
  { cat: 'bank', name: 'くま信用金庫', type: 'lobby', bg: '#e6e6e0', fg: '#1f5f3a' },
  { cat: 'mansion', name: '', type: 'entrance', bg: '#c9c0b0', fg: '#444' },
  { cat: 'house', name: '', type: 'house', bg: '#d9d2c0', fg: '#444' },
  { cat: 'house', name: '', type: 'house2', bg: '#5a4636', fg: '#222' },
  { cat: 'back', name: '', type: 'back', bg: '#b9b4a8', fg: '#333' },
  { cat: 'back', name: '', type: 'back2', bg: '#a9a394', fg: '#333' },
  { cat: 'ware', name: '', type: 'shutter', bg: '#b0b4b8', fg: '#333' },
  { cat: 'gov', name: '', type: 'lobby', bg: '#c8c2b4', fg: '#333' },
  { cat: 'temple', name: '', type: 'wall', bg: '#e8e4da', fg: '#333' },
];
for (let i = SHOPS.length; i--;) if (GONE.has(SHOPS[i].name)) SHOPS.splice(i, 1); SHOPS.push(...BRANDS.map(({ cat, name, type, bg, fg, stripe, noren, pole, flyers, food }) => ({ cat, name, type, bg, fg, stripe, noren, pole, flyers, food })));
SHOPS.push(...LOCALS.map(({ sign, ...q }) => q));
SHOPS.forEach((s, i) => s.idx = i);
export const SHOP_COLS = 8, SHOP_ROWS = Math.ceil(SHOPS.length / SHOP_COLS), SHOP_W = 256, SHOP_H = 176;
export const shopsByCat = {};
for (const s of SHOPS) (shopsByCat[s.cat] || (shopsByCat[s.cat] = [])).push(s.idx);

function noise(g, w, h, a, R, n = 900, dark = true) { for (let i = 0; i < n; i++) { g.fillStyle = (dark ? R() < 0.5 : false) ? `rgba(0,0,0,${a * R()})` : `rgba(255,255,255,${a * R()})`; const s = 1 + R() * 2; g.fillRect(R() * w, R() * h, s, s); } }

const hexc = c => '#' + (c & 0xffffff).toString(16).padStart(6, '0');
/** 店先のポスター: 食べもの屋は料理の写真、ほかの店は品物と値段 */
function poster(g, s, x, y, w, h, i, R) {
  const b = brandOf[s.name], m = b && b.menu, it = b && b.goods, pale = ['#fffaf0', '#fff1c8', '#f3f7fa'][i % 3], ac = s.bg.length > 6 && s.bg !== '#ffffff' && s.bg !== '#fbfbf6' && s.bg !== '#fafcfa' ? s.bg : s.fg;
  g.save(); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + 0.8, y + 0.8, w, h); g.fillStyle = pale; g.fillRect(x, y, w, h); g.fillStyle = ac; g.fillRect(x, y, w, h * 0.17); g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(x + w * 0.14, y + h * 0.055, w * 0.72, h * 0.055); const cx = x + w / 2, cy = y + h * 0.43, r = w * 0.36, E = (a, c, p, q, f) => { g.fillStyle = f; g.beginPath(); g.ellipse(a, c, p, q, 0, 0, 7); g.fill(); };
  if (m) { const L = m[i % m.length][1][4], c = Array.isArray(L.c) ? L.c[0] : L.c ?? L.s ?? 0xc87a34; E(cx, cy + 1, r * 1.12, r * 0.86, 'rgba(60,40,20,.25)'); E(cx, cy, r * 1.1, r * 0.82, L.b ? hexc(L.b) : '#ffffff'); if (L.k === 'burger') { E(cx, cy - r * 0.2, r * 0.72, r * 0.45, '#c8843a'); g.fillStyle = '#7ab43c'; g.fillRect(cx - r * 0.76, cy - r * 0.04, r * 1.52, r * 0.14); g.fillStyle = '#5a3020'; g.fillRect(cx - r * 0.7, cy + r * 0.1, r * 1.4, r * 0.2); g.fillStyle = '#c8843a'; g.fillRect(cx - r * 0.68, cy + r * 0.3, r * 1.36, r * 0.2); } else { E(cx, cy, r * 0.86, r * 0.6, hexc(c)); const T = L.k === 'bowl' ? ['#7a4a30', '#8e5a3c', '#e8d2a4', '#7ab04a'] : ['rgba(255,255,255,.5)', 'rgba(120,60,20,.5)', 'rgba(255,220,120,.6)']; for (let k = 0; k < 9; k++) E(cx + (R() - 0.5) * r, cy + (R() - 0.5) * r * 0.6, r * 0.18, r * 0.11, T[k % T.length]); } }
  else { const c = it ? hexc(it[i % it.length][3]) : `hsl(${R() * 360 | 0},52%,52%)`, k = i % 3; if (k === 0) { g.fillStyle = c; g.fillRect(cx - r * 0.5, cy - r * 0.7, r, r * 1.4); g.fillStyle = 'rgba(255,255,255,.8)'; g.fillRect(cx - r * 0.36, cy - r * 0.1, r * 0.72, r * 0.36); } else if (k === 1) { E(cx, cy, r * 0.72, r * 0.72, c); E(cx - r * 0.2, cy - r * 0.24, r * 0.2, r * 0.16, 'rgba(255,255,255,.55)'); } else for (let q = 0; q < 3; q++) { g.fillStyle = q === 1 ? c : 'rgba(90,90,96,.55)'; g.fillRect(cx - r * 0.8 + q * r * 0.56, cy - r * (0.4 + q * 0.12), r * 0.46, r * (1.0 + q * 0.12)); } }
  const p = m ? m[i % m.length][1][2] : it ? it[i % it.length][1] : 100 * (1 + (R() * 9 | 0)) - 2; g.fillStyle = '#4a3a30'; g.fillRect(x + w * 0.12, y + h * 0.7, w * 0.76, h * 0.03); g.fillStyle = '#d8161c'; g.font = `900 ${h * 0.2}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(p || 'ただ'), cx, y + h * 0.86, w * 0.88); g.restore();
}
function drawShop(g, s, x, y, W, H, R, lit) {
  g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, W, H); g.clip();
  const signH = 40;
  if (lit) { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); }
  else { g.fillStyle = s.type === 'house2' ? '#4a3a2c' : '#bdb7aa'; g.fillRect(0, 0, W, H); noise(g, W, H, 0.03, R, 200); }
  const sign = () => { if (!s.name) return; g.save(); if (lit) g.globalAlpha = 0.6; fascia(g, s, 6, 3, W - 12, signH - 5, 'all'); g.restore(); };
  const win = (x0, y0, w, h, col) => { g.fillStyle = lit ? col || '#ffd890' : '#31404a'; g.fillRect(x0, y0, w, h); if (!lit) { g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.moveTo(x0, y0 + h); g.lineTo(x0 + w * 0.5, y0); g.lineTo(x0 + w * 0.75, y0); g.lineTo(x0 + w * 0.25, y0 + h); g.fill(); } };
  const t = s.type;
  if (t === 'noren') {
    if (!lit) { g.fillStyle = '#4a3626'; g.fillRect(0, signH, W, H - signH); for (let i = 0; i < W; i += 9) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(i, signH, 3, H - signH); } }
    sign(s.bg, s.fg, s.name, FONT_MIN, false);
    win(18, signH + 44, 70, 70, '#ffcf80'); if (!lit) for (let i = 22; i < 88; i += 8) { g.fillStyle = '#3a2a1c'; g.fillRect(i, signH + 44, 3, 70); }
    g.fillStyle = lit ? '#ffb860' : '#2a2018'; g.fillRect(110, signH + 12, 96, H - signH - 12);
    if (!lit) for (let i = 0; i < 4; i++) { const x0 = 110 + i * 24, n = parseInt(s.noren.slice(1), 16), dk = (n >> 16 & 255) * 0.3 + (n >> 8 & 255) * 0.59 + (n & 255) * 0.11 < 140, c = [...s.name.replace(/^\S+\s+/, '')].slice(0, 4); // のれん: 布の織り目と、一枚に一字
      g.fillStyle = s.noren; g.fillRect(x0, signH + 10, 23, 48); for (let q = 0; q < 48; q += 1) { g.fillStyle = `rgba(${q % 2 ? '255,255,255' : '0,0,0'},.045)`; g.fillRect(x0, signH + 10 + q, 23, 0.5); } g.fillStyle = dk ? 'rgba(255,250,235,.9)' : 'rgba(30,24,18,.85)'; g.fillRect(x0, signH + 18, 23, 0.8);
      const ch = c.length === 4 ? c[i] : c.length === 3 ? [c[0], c[1], c[2], ''][i] : c.length === 2 ? ['', c[0], c[1], ''][i] : ['', c[0], '', ''][i]; if (ch) { g.font = `21px ${fam('syuku')}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, x0 + 11.5, signH + 38); } }
  } else if (t === 'glass' || t === 'lobby') {
    sign(s.bg, s.fg, s.name);
    if (!lit) { g.fillStyle = t === 'lobby' ? s.bg : '#d8d4ca'; g.fillRect(0, signH, W, H - signH); }
    win(12, signH + 10, 100, H - signH - 22, '#ffe6b0'); win(124, signH + 10, 60, H - signH - 10, '#fff0c8'); win(196, signH + 10, 48, H - signH - 22, '#ffe6b0');
    if (!lit) { g.fillStyle = 'rgba(0,0,0,.16)'; for (let i = 0; i < W; i += 32) g.fillRect(i, signH, 1, H - signH); for (let j = signH; j < H; j += 16) g.fillRect(0, j, W, 1); g.fillStyle = '#7b7e80'; for (const x0 of [12, 196]) { const w0 = x0 === 12 ? 100 : 48; g.fillRect(x0 - 3, signH + 7, w0 + 6, 3); g.fillRect(x0 - 3, H - 12, w0 + 6, 4); g.fillRect(x0 - 3, signH + 7, 3, H - signH - 18); g.fillRect(x0 + w0, signH + 7, 3, H - signH - 18); } g.fillRect(61, signH + 10, 2.5, H - signH - 22); g.fillStyle = '#8f8c84'; g.fillRect(0, H - 8, W, 8);
      if (t === 'glass') { if (brandOf[s.name] && !['luxury', 'hotel', 'fudosan', 'bank'].includes(s.cat)) for (let i = 0; i < 3; i++) poster(g, s, 17 + i * 31, signH + 54 + (i % 2), 26, 50, i, R); else for (let i = 0; i < 3; i++) { g.fillStyle = ['#e9e2d0', '#c8563c', '#4a7a9a', '#e0b84a'][R() * 4 | 0]; const px = 18 + i * 28 + R() * 8, py = signH + 20 + R() * 30; g.fillRect(px, py, 15, 21); g.fillStyle = 'rgba(40,30,20,.6)'; g.fillRect(px + 2, py + 3, 11, 2); g.fillRect(px + 2, py + 7, 8, 1.2); g.fillRect(px + 2, py + 10, 9, 1.2); } }
      g.strokeStyle = '#6a6d70'; g.lineWidth = 3; g.strokeRect(124, signH + 10, 60, H - signH - 10); g.beginPath(); g.moveTo(154, signH + 10); g.lineTo(154, H); g.stroke(); }
    if (s.pole && !lit) { for (let i = 0; i < 7; i++) { g.fillStyle = ['#d0202a', '#fff', '#2a4fa0'][i % 3]; g.fillRect(2, signH + 20 + i * 10, 8, 10); } }
    if (s.flyers && !lit) for (let i = 0; i < 12; i++) { g.fillStyle = '#fff'; g.fillRect(16 + (i % 4) * 24, signH + 16 + (i / 4 | 0) * 30, 18, 24); g.fillStyle = '#c33'; g.fillRect(18 + (i % 4) * 24, signH + 18 + (i / 4 | 0) * 30, 14, 4); }
  } else if (t === 'bright') {
    g.fillStyle = lit ? s.bg : s.bg; g.fillRect(0, 0, W, signH + 6);
    if (s.stripe) { g.fillStyle = s.stripe; g.fillRect(0, signH - 4, W, 5); g.fillStyle = s.fg; g.fillRect(0, signH + 1, W, 5); }
    sign();
    win(8, signH + 12, 150, H - signH - 22, '#fffbe6'); win(166, signH + 12, 82, H - signH - 12, '#fffbe6');
    if (!lit) { for (let i = 0; i < 5; i++) poster(g, s, 13 + i * 28.5, signH + 66 + (i % 2), 25, 48, i, R); g.strokeStyle = '#888'; g.strokeRect(166, signH + 12, 82, H - signH - 12); }
  } else if (t === 'open') {
    sign(s.bg, s.fg, s.name, FONT, false);
    g.fillStyle = lit ? '#ffdfa0' : '#3a352e'; g.fillRect(8, signH + 6, W - 16, H - signH - 6);
    if (!lit) { // テント屋根と、店先の品物
      for (let i = 0; i < W; i += 22) { g.fillStyle = (i / 22) % 2 ? s.bg : '#f4f0e6'; g.fillRect(i, signH, 22, 14); }
      for (let i = 0; i < 10; i++) { const x0 = 12 + (i % 5) * 47, y0 = H - 27 - (i > 4 ? 27 : 0), hu = R() * 360, sa = 34 + R() * 34, li = 42 + R() * 22, rd = R() < 0.5; g.fillStyle = '#5a4630'; g.fillRect(x0, y0, 43, 24); g.fillStyle = '#2c241a'; g.fillRect(x0 + 1.5, y0 + 1, 40, 15); // 木箱に、同じ品がならぶ
        for (let a = 0; a < 2; a++) for (let b = 0; b < 6; b++) { g.fillStyle = `hsl(${hu + R() * 14},${sa}%,${li + R() * 12 - a * 3}%)`; const px = x0 + 3 + b * 6.6, py = y0 + 2 + a * 6.4; if (rd) { g.beginPath(); g.ellipse(px + 2.8, py + 3, 3, 3, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(px + 1.6, py + 1.2, 1.4, 1.2); } else { g.fillRect(px, py, 5.6, 6.4); g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(px + 1, py + 2, 3.6, 1.8); } }
        g.fillStyle = '#7a6040'; g.fillRect(x0, y0 + 16, 43, 8); g.fillStyle = '#fffdf2'; g.fillRect(x0 + 11, y0 + 17, 21, 6); g.fillStyle = '#c8161c'; g.font = `900 6px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(98 + (R() * 9 | 0) * 50), x0 + 21.5, y0 + 20.4); }
      g.fillStyle = '#7a5a36'; g.fillRect(8, H - 4, W - 16, 4);
    }
  } else if (t === 'door') {
    if (!lit) { g.fillStyle = s.bg; g.fillRect(0, 0, W, H); noise(g, W, H, 0.08, R, 200);
      for (let j = 0; j < H; j += 6) for (let i = (j / 6 % 2) * 7; i < W; i += 14) { const v = R(); g.fillStyle = v < 0.5 ? `rgba(0,0,0,${0.05 + v * 0.22})` : `rgba(255,240,225,${(v - 0.5) * 0.2})`; g.fillRect(i, j, 13.2, 5.2); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(i, j + 5.2, 14, 0.8); } // 焼きものタイルの壁
      g.fillStyle = '#6d6a64'; g.fillRect(0, H - 9, W, 9); g.fillStyle = '#8d8a82'; g.fillRect(30, H - 5, 84, 5); // 腰石と踏み石
      g.fillStyle = '#d8d2c4'; g.fillRect(8, 84, 22, 32); g.fillStyle = '#5a4a3a'; for (let q = 0; q < 6; q++) g.fillRect(11, 88 + q * 4.5, 12 + R() * 4, 1.4); // 品書き
      g.fillStyle = '#c8c4ba'; g.fillRect(118, 92, 14, 20); g.fillStyle = '#7d7a72'; g.fillRect(120, 95, 10, 9); }
    g.fillStyle = lit ? s.fg : s.fg; g.font = `bold 22px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = lit ? '#000' : '#0006'; g.fillRect(150, 46, 96, 34); g.fillStyle = s.fg; g.fillText(s.name, 198, 64, 90);
    g.fillStyle = lit ? '#000' : '#2a1c14'; g.fillRect(40, 60, 62, H - 60); if (!lit) { g.strokeStyle = '#8b7355'; g.lineWidth = 3; g.strokeRect(39, 59, 64, H - 58); for (const [a, b2, c2, d2] of [[48, 68, 46, 34], [48, 128, 46, 38]]) { g.fillStyle = '#3a2a1e'; g.fillRect(a, b2, c2, d2); g.strokeStyle = '#1a100a'; g.lineWidth = 1.5; g.strokeRect(a, b2, c2, d2); } g.fillStyle = '#7a4a26'; g.fillRect(54, 74, 34, 22); g.fillStyle = 'rgba(255,220,160,.35)'; g.fillRect(56, 76, 14, 18); g.fillStyle = '#c9a14a'; g.fillRect(92, 112, 4, 20); }
    g.fillStyle = lit ? s.fg : '#fff8'; g.fillRect(56, 44, 30, 8);
  } else if (t === 'entrance') {
    if (!lit) { g.fillStyle = s.bg; g.fillRect(0, 0, W, H); for (let j = 0; j < H; j += 14) for (let i = (j / 14 % 2) * 14; i < W; i += 28) { g.fillStyle = 'rgba(0,0,0,.05)'; g.fillRect(i, j, 27, 13); } }
    win(84, 50, 88, H - 50, '#ffe9bd'); if (!lit) { g.fillStyle = '#888'; g.fillRect(10, 70, 60, 44); for (let i = 0; i < 12; i++) { g.fillStyle = '#ccc'; g.fillRect(13 + (i % 4) * 14, 73 + (i / 4 | 0) * 14, 12, 12); } g.fillStyle = '#3d6b3a'; g.fillRect(190, H - 40, 56, 40); }
  } else if (t === 'house' || t === 'house2') {
    if (!lit) { g.fillStyle = s.bg; g.fillRect(0, 0, W, H); noise(g, W, H, 0.03, R, 260); if (t === 'house2') for (let i = 0; i < W; i += 12) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(i, 0, 2, H); } }
    win(20, 60, 76, 56, '#ffd9a0'); if (!lit) { g.strokeStyle = '#888'; g.lineWidth = 2; g.strokeRect(20, 60, 76, 56); g.beginPath(); g.moveTo(58, 60); g.lineTo(58, 116); g.stroke(); }
    g.fillStyle = lit ? '#000' : (t === 'house2' ? '#3a2a1e' : '#6a5a4a'); g.fillRect(130, 50, 80, H - 50); if (!lit) { for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(134 + i * 13, 56, 9, H - 62); } g.fillStyle = '#eee'; g.fillRect(216, 80, 22, 12); g.fillStyle = '#b33'; g.fillRect(218, 96, 18, 22); }
    if (lit) { g.fillStyle = '#ffcf90'; g.fillRect(160, 40, 20, 6); }
  } else if (t === 'back' || t === 'back2') {
    if (!lit) {
      g.fillStyle = s.bg; g.fillRect(0, 0, W, H); noise(g, W, H, 0.035, R, 320);
      g.fillStyle = '#777'; g.fillRect(100, 0, 5, H); g.fillRect(100, 60, 60, 4); g.fillStyle = '#9a9a92'; g.fillRect(150, 50, 26, 34); // 配管とメーター
      g.fillStyle = '#646567'; g.fillRect(196, 56, 46, H - 56); /* 青みを付けると、ガラスと見分けられてしまう */ g.fillStyle = '#333'; g.fillRect(234, 110, 4, 10);
      g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, H - 8, W, 8);
    } else { g.fillStyle = '#665a40'; g.fillRect(206, 40, 26, 8); }
  } else if (t === 'shutter') {
    if (!lit) { g.fillStyle = s.bg; g.fillRect(0, 0, W, H); for (let j = 30; j < H; j += 7) { g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(14, j, W - 28, 2); } g.fillStyle = '#777'; g.fillRect(8, 24, W - 16, 8); }
  } else if (t === 'wall') {
    if (!lit) { g.fillStyle = s.bg; g.fillRect(0, 0, W, H); g.fillStyle = '#3f4347'; g.fillRect(0, 0, W, 22); g.fillStyle = '#8a8478'; g.fillRect(0, H - 40, W, 40); for (let i = 0; i < W; i += 32) { g.strokeStyle = '#6a655a'; g.strokeRect(i, H - 40, 32, 20); g.strokeRect(i - 16, H - 20, 32, 20); } }
  }
  g.restore();
}

// ───── 看板（縦書きの袖看板と、屋上の横長看板） ─────
export const PANELS = SHOPS.filter(s => s.name).map(s => s.idx), panelAt = {}; PANELS.forEach((i, k) => { panelAt[i] = k; });
export const VSIGNS = ['居酒屋', 'カラオケ', 'ラーメン', '麻雀', '質', '焼肉', '薬', '歯科', '学習塾', '不動産', '喫茶', 'ＢＡＲ', 'サウナ', 'ホテル', '寿司', 'そば', '古本', '電子部品', '無線', '模型', '人形', '楽器', 'カレー', '囲碁将棋', '碁会所', '鍼灸', '整骨院', '美容室', '酒', '定食', '中華', 'うなぎ', '天ぷら', 'もんじゃ', '甘味', '写真館', '印刷', '画材', '占い', '古着', 'ゲーム', 'まんが', '雀荘', '居酒屋', 'スナック', '焼鳥', 'おでん', '銭湯'];
export const HSIGNS = ['くまビール', 'ハチミツ製菓', 'BEAR TOKYO', '熊野建設', 'くま生命', 'KUMA ELECTRIC', '月の輪銀行', 'はちみつレモン', 'こぐま製薬', '東京くま新聞', 'ベア自動車', 'しろくま冷機', 'くまの湯', 'KUMA CAMERA', '熊印しょうゆ', 'くま旅行'];
const SIGN_COLS = ['#d0202a', '#1f4fa0', '#f2c200', '#1f7a4d', '#ffffff', '#111111', '#e05a00', '#7a1f8a', '#00a0c0', '#f06292'];

export function makeTextures(renderer) {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const R = rng(20240);
  const T = {};

  // 外壁: 8 種類を縦に並べる。1 種類 = 幅 2048（8 スパン）× 高さ 512（4 階）。色・高さ・ざらつき・種別（1=窓ガラス 0.5=光る看板）を同時に描く
  const FW = 2048, FH = 512, NS = 8, bay = 256, fl = 128;
  const cC = document.createElement('canvas'), cH = document.createElement('canvas'), cK = document.createElement('canvas'); for (const c of [cC, cH, cK]) { c.width = FW; c.height = FH * NS; }
  const gC = cC.getContext('2d'), gH = cH.getContext('2d', { willReadFrequently: true }), gK = cK.getContext('2d', { willReadFrequently: true });
  gH.fillStyle = 'rgb(128,128,128)'; gH.fillRect(0, 0, FW, FH * NS); gK.fillStyle = 'rgb(220,0,0)'; gK.fillRect(0, 0, FW, FH * NS);
  /** 板を 1 枚置く: 色, 高さ 0..255（128 が壁の面）, ざらつき 0..1, 種別 */
  const pl = (x, y, w, h, col, hg, ro, kind) => { if (col) { gC.fillStyle = col; gC.fillRect(x, y, w, h); } if (hg !== undefined) { gH.fillStyle = `rgb(${hg},${hg},${hg})`; gH.fillRect(x, y, w, h); } if (ro !== undefined) { gK.fillStyle = `rgb(${ro * 255 | 0},${(kind || 0) * 255 | 0},0)`; gK.fillRect(x, y, w, h); } };
  /** くぼみの内側と、出っぱりの下に落ちるやわらかい影 */
  const soft = (x, y, w, h, a, up) => { const q = gC.createLinearGradient(0, y, 0, y + h); q.addColorStop(up ? 1 : 0, `rgba(20,18,16,${a})`); q.addColorStop(up ? 0 : 1, 'rgba(20,18,16,0)'); gC.fillStyle = q; gC.fillRect(x, y, w, h); };
  const drip = (x, y, w, h, RR, a = 0.16) => { for (let k = 0; k < w / 14; k++) { const xx = x + RR() * w, l = h * (0.3 + RR() * 0.7), ww = 2 + RR() * 7, q = gC.createLinearGradient(0, y, 0, y + l); q.addColorStop(0, `rgba(45,40,32,${a * RR()})`); q.addColorStop(1, 'rgba(45,40,32,0)'); gC.fillStyle = q; gC.fillRect(xx, y, ww, l); } };
  /** アルミサッシの窓: 枠・召し合わせ・水切り */
  const sash = (x, y, w, h, n, frame, RR) => {
    pl(x - 5, y - 5, w + 10, h + 10, null, 90); pl(x, y, w, h, '#20282e', 40, 0.05, 1);
    const f = (a, b, c, d) => pl(a, b, c, d, frame, 86, 0.38, 0); f(x, y, w, 5); f(x, y + h - 6, w, 6); f(x, y, 5, h); f(x + w - 5, y, 5, h); for (let k = 1; k < n; k++) f(x + w * k / n - 3, y, 6, h);
    soft(x - 5, y - 5, w + 10, 12, 0.5); pl(x - 9, y + h + 4, w + 18, 6, '#a9a79f', 178, 0.5, 0); soft(x - 6, y + h + 10, w + 12, 16, 0.38); if (RR) drip(x - 4, y + h + 10, w + 8, 30, RR);
  };
  T.win3 = []; T.wac = {}; // 窓の幅と、描いた室外機の場所（near.js が、近くで本物の形を重ねる）
  for (let s = 0; s < NS; s++) {
    const y0 = s * FH, RR = rng(77 + s);
    for (const g of [gC, gH, gK]) { g.save(); g.beginPath(); g.rect(0, y0, FW, FH); g.clip(); }
    pl(0, y0, FW, FH, ['#7f8a90', '#cfcac0', '#d6cfc0', '#bdb5a5', '#5f4a38', '#dcd3c0', '#b9ab95', '#9aa1a5'][s], 128, [0.35, 0.8, 0.88, 0.5, 0.85, 0.95, 0.8, 0.5][s], 0);
    for (let i = 0; i < 9000; i++) { const v = RR() < 0.5 ? 0 : 255; gC.fillStyle = `rgba(${v},${v},${v},${0.05 * RR()})`; const q = 1 + RR() * 5; gC.fillRect(RR() * FW, y0 + RR() * FH, q, q); }
    if (s === 6) for (let j = 0; j < FH; j += 32) for (let i = 0; i < FW; i += 64) { const xx = i + (j / 32 % 2) * 32, v = RR(); gC.fillStyle = v < 0.5 ? `rgba(40,25,10,${v * 0.22})` : `rgba(255,245,225,${(v - 0.5) * 0.24})`; gC.fillRect(xx, y0 + j, 64, 32); gH.fillStyle = 'rgb(84,84,84)'; gH.fillRect(xx, y0 + j, 3, 32); gH.fillRect(i, y0 + j, 64, 3); gC.fillStyle = 'rgba(30,24,16,.35)'; gC.fillRect(xx, y0 + j, 2, 32); gC.fillRect(i, y0 + j, 64, 2); }
    if (s === 4) for (let k = 0; k < FW; k += 24) { const v = RR(); gC.fillStyle = `rgba(${v < 0.5 ? '15,8,2' : '190,150,110'},${0.08 + RR() * 0.2})`; gC.fillRect(k, y0, 23, FH); for (let q = 0; q < 9; q++) { gC.fillStyle = `rgba(20,10,4,${0.1 + RR() * 0.18})`; gC.fillRect(k + RR() * 22, y0, 1, FH); } gH.fillStyle = 'rgb(70,70,70)'; gH.fillRect(k + 22, y0, 2, FH); gH.fillStyle = 'rgb(168,168,168)'; gH.fillRect(k, y0, 3, FH); gC.fillStyle = 'rgba(8,4,0,.55)'; gC.fillRect(k + 22, y0, 2, FH); }
    for (let f = 0; f < 4; f++) for (let b = 0; b < 8; b++) {
      const x = b * bay, y = y0 + f * fl;
      if (s === 0) { // ガラスのカーテンウォール
        pl(x, y, bay, fl, '#56626a', 150, 0.3, 0); pl(x + 5, y + 5, 118, 92, '#26343c', 118, 0.04, 1); pl(x + 133, y + 5, 118, 92, '#26343c', 118, 0.04, 1); pl(x + 5, y + 102, 118, 22, '#46545c', 122, 0.12, 0); pl(x + 133, y + 102, 118, 22, '#46545c', 122, 0.12, 0); soft(x + 5, y + 5, 246, 7, 0.35);
      } else if (s === 1) { // 事務所ビル（横連窓）
        sash(x + 4, y + 26, bay - 8, 62, 3, '#8d9294', RR); pl(x, y + fl - 5, bay, 5, '#a7a297', 92); if (b % 4 === 0) { pl(x - 5, y, 14, fl, '#c2bcae', 176); }
      } else if (s === 2) { // マンション（掃き出し窓。ベランダは立体で付ける）
        sash(x + 18, y + 18, 148, 92, 2, '#dcdad2'); if (RR() < 0.75) { T.wac[s * 32 + f * 8 + b] = [184, 84, 50, 34]; pl(x + 184, y + 84, 50, 34, '#d9d8d0', 190, 0.6, 0); gC.fillStyle = '#5c5f60'; gC.beginPath(); gC.arc(x + 203, y + 101, 13, 0, 7); gC.fill(); for (let q = 0; q < 6; q++) pl(x + 190, y + 90 + q * 4, 26, 1, '#b7b6ae', 160); pl(x + 226, y + 20, 5, 66, '#c9c5b8', 182); }
        soft(x, y, bay, 22, 0.42); if (RR() < 0.2) for (let k = 0; k < 6; k++) pl(x + 26 + k * 22, y + 26, 17, 26 + RR() * 16, `hsl(${RR() * 360 | 0},${20 + RR() * 35}%,${62 + RR() * 28}%)`, 200, 0.95, 0);
      } else if (s === 3) { // 雑居ビル
        const ww = 96 + (RR() * 3 | 0) * 28; T.win3[f * 8 + b] = ww;
        if (RR() < 0.24) { T.win3[f * 8 + b] = -ww; const c = SIGN_COLS[RR() * SIGN_COLS.length | 0]; pl(x + 14, y + 20, ww + 12, 76, '#777a7a', 176, 0.4, 0); pl(x + 18, y + 24, ww + 4, 68, c, 186, 0.35, 0.5); { const q = RR() * VSIGNS.length | 0; psign(gC, VSIGNS[q], x + 18, y + 24, ww + 4, 68, q); } soft(x + 14, y + 96, ww + 12, 16, 0.4); }
        else { sash(x + 20, y + 24, ww, 66, ww > 130 ? 3 : 2, '#9a9d9c', RR); if (RR() < 0.3) { gC.fillStyle = 'rgba(240,240,235,.85)'; gC.font = `bold 26px ${FONT}`; gC.textAlign = 'left'; gC.textBaseline = 'middle'; gC.fillText(VSIGNS[RR() * VSIGNS.length | 0], x + 28, y + 76, ww - 16); } }
        if (RR() < 0.45) { T.wac[s * 32 + f * 8 + b] = [ww + 38, 74, 40, 30]; pl(x + ww + 38, y + 74, 40, 30, '#cfcec6', 196, 0.6, 0); gC.fillStyle = '#54585a'; gC.beginPath(); gC.arc(x + ww + 53, y + 89, 11, 0, 7); gC.fill(); soft(x + ww + 38, y + 104, 40, 18, 0.45); } if (b % 2 === 0) { pl(x + bay - 9, y, 6, fl, '#8a867b', 190, 0.5, 0); soft(x, y + fl - 3, bay, 3, 0.3); }
      } else if (s === 4) { // 木造（障子ごしの明かりと格子）
        sash(x + 40, y + 24, 176, 74, 2, '#3a2a1e'); for (let k = 0; k < 176; k += 11) pl(x + 40 + k, y + 24, 5, 74, '#33241a', 172, 0.8, 0); pl(x + 34, y + 58, 188, 5, '#33241a', 178, 0.8, 0); pl(x + 30, y + 16, 196, 7, '#2b1e15', 196, 0.8, 0); soft(x + 30, y + 23, 196, 12, 0.5); pl(x, y + fl - 12, bay, 12, '#2d2017', 190, 0.8, 0); soft(x, y, bay, 14, 0.5);
      } else if (s === 5) { // モルタルの家
        sash(x + 56, y + 26, 134, 70, 2, '#d8d6cd', RR); pl(x + 46, y + 14, 154, 6, '#9c988d', 196, 0.5, 0); soft(x + 46, y + 20, 154, 10, 0.4); if (RR() < 0.35) { T.wac[s * 32 + f * 8 + b] = [204, 66, 42, 30]; pl(x + 204, y + 66, 42, 30, '#d6d5cd', 196, 0.6, 0); gC.fillStyle = '#54585a'; gC.beginPath(); gC.arc(x + 220, y + 81, 11, 0, 7); gC.fill(); soft(x + 204, y + 96, 42, 20, 0.45); } if (RR() < 0.25) { gC.strokeStyle = 'rgba(50,45,38,.4)'; gC.lineWidth = 1; gC.beginPath(); let cx = x + RR() * bay, cy = y; gC.moveTo(cx, cy); while (cy < y + fl) { cx += (RR() - 0.5) * 12; cy += 6 + RR() * 9; gC.lineTo(cx, cy); } gC.stroke(); }
      } else if (s === 6) { // 石造り（アーチ窓）
        const ar = (g, q, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(x + 84 - q, y + 104); g.lineTo(x + 84 - q, y + 52); g.arc(x + 128, y + 52, 44 + q, Math.PI, 0); g.lineTo(x + 172 + q, y + 104); g.fill(); };
        ar(gC, 13, '#d2c6ae'); ar(gH, 13, 'rgb(178,178,178)'); ar(gC, 3, '#5a4e3e'); ar(gH, 3, 'rgb(90,90,90)'); ar(gC, 0, '#1f272c'); ar(gH, 0, 'rgb(36,36,36)'); ar(gK, 0, 'rgb(12,255,0)');
        pl(x + 125, y + 8, 6, 96, '#4a4238', 80, 0.5, 0); pl(x + 84, y + 52, 88, 5, '#4a4238', 80, 0.5, 0); pl(x + 66, y + 104, 124, 9, '#d8ccb4', 205, 0.8, 0); soft(x + 66, y + 113, 124, 13, 0.45); drip(x + 66, y + 113, 124, 15, RR, 0.3);
      } else if (f === 1 && b % 3 === 0) sash(x + 60, y + 34, 130, 46, 3, '#8a8f90', RR);
      if (s === 7 && RR() < 0.3) { const xx = x + RR() * 220, q = gC.createLinearGradient(0, y, 0, y + fl); q.addColorStop(0, 'rgba(120,62,28,.5)'); q.addColorStop(1, 'rgba(120,62,28,0)'); gC.fillStyle = q; gC.fillRect(xx, y, 10 + RR() * 16, fl); }
    }
    for (const g of [gC, gH, gK]) g.restore();
  }
  T.facade = canvasTex(cC, false, aniso); T.facade.wrapS = THREE.RepeatWrapping; T.facadeRows = NS;
  { // 高さ → 法線、ざらつきと種別も詰める
    const W = FW, HH = FH * NS, h = gH.getImageData(0, 0, W, HH).data, k = gK.getImageData(0, 0, W, HH).data, d = new Uint8Array(W * HH * 4);
    for (let y = 0; y < HH; y++) { const yo = HH - 1 - y, up = Math.max(0, y - 1) * W, dn = Math.min(HH - 1, y + 1) * W, r0 = y * W; for (let x = 0; x < W; x++) { const xl = (x - 1 + W) % W, xr = (x + 1) % W, dx = (h[(r0 + xr) * 4] - h[(r0 + xl) * 4]) * 0.028, dy = (h[(up + x) * 4] - h[(dn + x) * 4]) * 0.028, l = 1 / Math.hypot(dx, dy, 1), o = (yo * W + x) * 4; d[o] = 127.5 - dx * l * 127.5; d[o + 1] = 127.5 - dy * l * 127.5; d[o + 2] = k[(r0 + x) * 4]; d[o + 3] = k[(r0 + x) * 4 + 1]; } }
    const t = T.facadeN = new THREE.DataTexture(d, W, HH, THREE.RGBAFormat); t.wrapS = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true;
  }

  // 葉の束（切り抜き）: 左から 広葉・桜・松・イチョウ。写真から作った絵が読めるまでは、かんたんな絵を使う
  T.leaf = canvasTex(textCanvas(512, 256, g => { const r = rng(61); g.fillStyle = '#999'; for (let k = 0; k < 8; k++) for (let i = 0; i < 90; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 52; g.beginPath(); g.ellipse((k % 4) * 128 + 64 + Math.cos(a) * d, (k >> 2) * 128 + 64 + Math.sin(a) * d, 8, 4, a, 0, 7); g.fill(); } }), false, 4);

  // 店先の画像
  const big = Math.min(2, Math.sqrt((matchMedia('(pointer: coarse)').matches ? 16e6 : 34e6) / (SHOP_COLS * SHOP_W * SHOP_ROWS * SHOP_H)), 8192 / (SHOP_ROWS * SHOP_H)); // iPhone は 1677 万画素をこえる絵を作れない
  const drawShops = lit => textCanvas(SHOP_COLS * SHOP_W * (lit ? 1 : big) | 0, SHOP_ROWS * SHOP_H * (lit ? 1 : big) | 0, g => { if (!lit) g.scale(big, big);
    g.fillStyle = lit ? '#000' : '#bbb'; g.fillRect(0, 0, SHOP_COLS * SHOP_W, SHOP_ROWS * SHOP_H);
    SHOPS.forEach((s, i) => drawShop(g, s, (i % SHOP_COLS) * SHOP_W, (i / SHOP_COLS | 0) * SHOP_H, SHOP_W, SHOP_H, rng(500 + i), lit));
  });
  T.shop = canvasTex(drawShops(false), false, aniso); T.shopLit = canvasTex(drawShops(true), false, 2);

  // 看板の画像: 上半分に縦看板 48 枚（各 64×256 を 16 列 ×3 段）、下に横看板 16 枚（各 256×64 を 4 列 ×4 段）
  const coarse = matchMedia('(pointer: coarse)').matches, sk = coarse ? 1.5 : 2.75;
  const signC = textCanvas(2048 * sk, 1024 * sk, g => { g.scale(sk, sk);
    g.fillStyle = '#000'; g.fillRect(0, 0, 2048, 1024); PANELS.forEach((i, k) => { if (k < PC * PR) panel(g, SHOPS[i], 1024 + (k % PC) * 1024 / PC, (k / PC | 0) * 1024 / PR, 1024 / PC, 1024 / PR); }); // 右半分: 店ごとの小さな板
    VSIGNS.forEach((txt, i) => vsign(g, txt, (i % 16) * 64, (i / 16 | 0) * 256, 64, 256, i));
    HSIGNS.forEach((txt, i) => hsign(g, txt, (i % 4) * 256, 768 + (i / 4 | 0) * 64, 256, 64, i));
    g.fillStyle = '#fff1d0'; g.fillRect(992, 992, 32, 32); // 街灯の明かり用の白
  });
  T.sign = canvasTex(signC, false, aniso); T.ads = adAtlas(coarse ? 0.5 : 1, aniso);
  { const f = fasciaAtlas(SHOPS, coarse ? 0.5 : 0.75, aniso); T.fascia = f.t; T.fasciaRows = f.rows; }

  // 地面用の細かい模様（canvas の createPattern で使う）
  const pat = (size, base, fn) => textCanvas(size, size, g => { g.fillStyle = base; g.fillRect(0, 0, size, size); fn(g, size); });
  const mott = (base, a) => (g, S) => { const r = rng(base.charCodeAt(3) * 31); for (let i = 0; i < 90; i++) { const v = r() < 0.5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${a * r()})`; g.beginPath(); g.ellipse(r() * S, r() * S, 4 + r() * 16, 3 + r() * 10, r() * 3, 0, 7); g.fill(); } };
  T.pat = {}; for (const [k, c, a] of [['asphalt', '#58595b', 0.03], ['alley', '#626261', 0.03], ['walk', '#b0aea8', 0.02], ['lot', '#97958f', 0.03], ['grass', '#5a7a3e', 0.06], ['gravel', '#bdb49c', 0.03], ['soil', '#8a7452', 0.05], ['water', '#3f6f7c', 0], ['stone', '#abaaa4', 0.02], ['sand', '#c9b78c', 0.04]]) T.pat[k] = pat(128, c, mott(c, a));

  // 水面（うねりの法線の代わりに明暗の模様を流す）
  T.water = canvasTex(textCanvas(256, 256, g => {
    g.fillStyle = '#3d6c7a'; g.fillRect(0, 0, 256, 256); const r = rng(11);
    for (let i = 0; i < 700; i++) { const a = 0.04 + r() * 0.12; g.fillStyle = r() < 0.5 ? `rgba(200,235,245,${a})` : `rgba(10,40,60,${a})`; const w = 8 + r() * 40; g.beginPath(); g.ellipse(r() * 256, r() * 256, w, 1 + r() * 2, 0, 0, 7); g.fill(); }
  }), true, aniso);

  // ぬいぐるみの毛並み（明暗のむら）
  T.fur = canvasTex(textCanvas(256, 256, g => {
    g.fillStyle = '#8a8a8a'; g.fillRect(0, 0, 256, 256); const r = rng(12);
    for (let i = 0; i < 9000; i++) { const v = 70 + r() * 150 | 0; g.strokeStyle = `rgba(${v},${v},${v},.55)`; g.lineWidth = 1 + r(); const x = r() * 256, y = r() * 256, a = r() * 6.28, l = 3 + r() * 6; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 2, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  }), true, aniso);
  T.fur.colorSpace = THREE.NoColorSpace;
  return T;
}
