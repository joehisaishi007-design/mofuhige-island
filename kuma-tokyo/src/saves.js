// セーブ画面。手動の 3 つの枠と、自動の記録をならべる。
import { Sound } from './audio.js';
import { SLOTS, readSlot, writeSlot, delSlot } from './state.js';
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const p2 = n => String(n).padStart(2, '0');
const when = t => { const d = new Date(t); return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
const long = s => { s = Math.floor(s / 60); return s < 60 ? `${s}分` : `${Math.floor(s / 60)}時間${s % 60}分`; };
/** 記録のあらまし */
function lines(d) {
  const m = d.m || {}, C = d.cases || {}, solved = Object.keys(C).filter(k => !k.startsWith('learn_') && C[k].end).length, eras = Object.keys(C).filter(k => k.startsWith('learn_')).reduce((a, k) => a + Object.keys(C[k].v || {}).length, 0);
  return [`${(d.names || []).join('と')}　${m.where || '東京'}`, `${d.day || 1}日目 ${Math.floor(d.time || 0)}:${p2(Math.floor((d.time || 0) % 1 * 60))}　${(d.coins || 0).toLocaleString('ja-JP')} 円　解決 ${solved}　まなび ${eras}/24`, (m.at ? when(m.at) : '日時の記録なし') + (d.play ? `　遊んだ時間 ${long(d.play)}` : '')];
}
/** mode: 'play' 遊んでいる途中 / 'title' はじめの画面 / 'new' はじめからの前。h: { make() 今の記録, load(d), start() } */
export function savePanel(ui, mode, h, msg = '') {
  ui.open = 'saves'; const body = ui.show(mode === 'new' ? 'はじめからの前に' : mode === 'title' ? 'セーブデータ' : 'セーブ', mode === 'play' ? 'いつでも残せます' : ''), p = el('div', 'pad saves'); body.appendChild(p);
  const note = el('p', 'snote', msg || (mode === 'new' ? '「はじめから」を始めると、いまの「つづき」（自動の記録）は新しい記録に変わります。残したいときは、先に下の枠へ残してください。' : mode === 'play' ? '3つまで残せます。自動の記録は、これとは別に、いつもつづいています。' : '')); note.setAttribute('role', 'status'); p.appendChild(note);
  const again = s => savePanel(ui, mode, h, s); let armed = null;
  /** 消えるものがあるときは、2 回おしてもらう */
  const twice = (b, text, fn) => () => { if (armed === b) { fn(); return; } if (armed) armed.textContent = armed._t; armed = b; b._t = b.textContent; b.textContent = text; Sound.ui('select'); };
  const button = (box, text, cls) => { const b = el('button', cls || '', text); b.type = 'button'; box.appendChild(b); return b; };
  if (mode === 'new') { const m = el('div', 'hrow'), b = button(m, '残さずに、はじめる'); b.onclick = twice(b, 'もう一度おすと、はじめます', () => { ui.close(); h.start(); }); p.appendChild(m); }
  let first = null;
  for (let i = 1; i <= SLOTS + 1; i++) {
    const auto = i > SLOTS; if (auto && mode === 'new') break; const n = auto ? 0 : i, d = readSlot(n), r = el('div', 'slot'), im = el('div', 'simg'), t = el('div', 'stx'), a = el('div', 'hrow'); r.append(im, t, a); if (auto && !d) break;
    if (d && d.m && typeof d.m.img === 'string' && d.m.img.startsWith('data:image/jpeg')) { const g = el('img'); g.src = d.m.img; g.alt = ''; im.appendChild(g); } else im.textContent = auto ? '自動' : String(n);
    t.appendChild(el('b', '', auto ? '自動の記録' : `セーブ ${n}`)); if (d) for (const l of lines(d)) t.appendChild(el('span', '', l)); else t.appendChild(el('span', '', 'まだ、なにもありません'));
    if (!auto && mode !== 'title') {
      const b = button(a, mode === 'new' ? 'ここに残して、はじめる' : 'ここにセーブ', 'main'); first = first || b;
      const go = () => { const ok = writeSlot(n, h.make()); Sound.ui(ok ? 'quest' : 'error'); if (!ok) { again('残せませんでした。このブラウザーでは、記録をしまう場所が使えないか、いっぱいです。'); return; } if (mode === 'new') { ui.close(); h.start(); } else again(`「セーブ ${n}」に残しました。`); };
      b.onclick = d ? twice(b, 'もう一度おすと、上書き', go) : go;
    }
    if (d && mode !== 'new') { const b = button(a, auto && mode === 'title' ? 'つづきから' : 'よみこむ'), go = () => { ui.close(); h.load(d); }; b.onclick = mode === 'play' ? twice(b, 'もう一度おすと、ここへもどる', go) : go; if (mode === 'title') first = first || b; }
    if (d && !auto && mode !== 'new') { const b = button(a, 'けす'); b.onclick = twice(b, 'もう一度おすと、けす', () => { delSlot(n); again(`「セーブ ${n}」をけしました。`); }); }
    p.appendChild(r);
  }
  const m = el('div', 'hrow'); button(m, 'もどる').onclick = () => ui.close(); p.appendChild(m); if (first) first.focus({ preventScroll: true });
}

// ───── コントローラーで名前を入れる文字盤 ─────
const KANA = ['あいうえお', 'かきくけこ', 'さしすせそ', 'たちつてと', 'なにぬねの', 'はひふへほ', 'まみむめも', 'や ゆ よ', 'らりるれろ', 'わをんー ・'.replace(' ', '')];
const VAR = ['かが', 'きぎ', 'くぐ', 'けげ', 'こご', 'さざ', 'しじ', 'すず', 'せぜ', 'そぞ', 'ただ', 'ちぢ', 'つっづ', 'てで', 'とど', 'はばぱ', 'ひびぴ', 'ふぶぷ', 'へべぺ', 'ほぼぽ', 'あぁ', 'いぃ', 'うぅ', 'えぇ', 'おぉ', 'やゃ', 'ゆゅ', 'よょ'];
const kata = s => s.replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60)), hira = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
export function kanaBoard(input, done) {
  const root = el('div'), box = el('div', 'obox'), out = el('p', 'oout'), g = el('div', 'ogrid'), row = el('div', 'hrow'); root.id = 'osk'; let v = input.value, k = /[ァ-ヶ]/.test(v); const max = input.maxLength > 0 ? input.maxLength : 8;
  const show = () => { out.textContent = v || '　'; }, cells = []; const label = document.querySelector(`label[for="${input.id}"]`); box.append(el('h3', '', (label ? label.textContent : '') + 'の名前'), out, g, row); root.appendChild(box);
  KANA.forEach((col, x) => [...col].forEach((c, y) => { if (c === ' ') return; const b = el('button', '', c); b.type = 'button'; b.style.gridColumn = x + 1; b.style.gridRow = y + 1; b.onclick = () => { if (v.length < max) { v += b.textContent; Sound.ui('select'); } else Sound.ui('error'); show(); }; cells.push([b, c]); g.appendChild(b); }));
  const add = (t, f, cls) => { const b = el('button', cls || '', t); b.type = 'button'; b.onclick = f; row.appendChild(b); return b; }, paintK = () => cells.forEach(([b, c]) => { b.textContent = k ? kata(c) : c; });
  const close = () => { root.remove(); done && done(); }, api = { root, del: () => { if (v) { v = v.slice(0, -1); show(); Sound.ui('select'); } else close(); } };
  const kb = add('カタカナ', () => { k = !k; kb.textContent = k ? 'ひらがな' : 'カタカナ'; paintK(); }); kb.textContent = k ? 'ひらがな' : 'カタカナ'; paintK();
  add('゛゜小', () => { const c = v.slice(-1), h = hira(c), s = VAR.find(q => q.includes(h)); if (!h || !s) return; const n = s[(s.indexOf(h) + 1) % s.length]; v = v.slice(0, -1) + (h !== c ? kata(n) : n); show(); });
  add('1字けす', () => { if (v) { v = v.slice(0, -1); show(); } }); add('やめる', close); add('きめる', () => { if (v.trim()) input.value = v.trim(); Sound.ui('quest'); close(); }, 'main');
  show(); document.body.appendChild(root); cells[0][0].focus(); return api;
}
