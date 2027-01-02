// 画面の表示: 案内、地図、歴史手帳、店、メニュー
import * as THREE from 'three';
import { WORLD, LANDMARKS, LM, LINES as RAIL, METRO, ROADS, DISTRICTS } from './geo.js';
import { LORE, ROAD_LORE, FOODS, GACHA, STORY } from './lore.js';
import { G, KT } from './state.js';
import { ACTIONS, padReport, navMove } from './input.js';
import { bagItem, DISH, DISH_NAME, AXES } from './shops.js';
import { MapView } from './map.js';
import { savePanel, kanaBoard } from './saves.js';
import { Sound } from './audio.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const esc = s => KT.f(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CATS = { 城: '江戸城と堀', 道: '街道と道', 町: '町のなりたち', 寺: '寺と神社', 橋: '橋と水辺', 鉄: '鉄道', 近: '近代・現代' };
const WEATHER = { clear: 'はれ', cloud: 'くもり', rain: 'あめ', snow: 'ゆき' };
const _v = new THREE.Vector3();

export class UI {
  constructor(world, hooks) {
    this.world = world; this.hooks = hooks; this.open = null; this.bubbles = []; this.toasts = []; this.miniT = 0; this.boards = []; this.target = null;
    this.mini = $('mini').getContext('2d');
    $('pclose').onclick = () => this.close();
    $('panel').addEventListener('mousedown', e => { if (e.target === $('panel')) this.close(); });
    $('clock').onclick = () => { if (!this.open) this.hooks.onSky(); };
    this.keysHint();
  }
  keysHint() {
    const I = this.input, pad = I && I.device === 'pad', L = I && I.drv === 'boat' ? [['KeyW', 'すすむ'], ['KeyS', 'もどる'], [pad ? 'DrvHorn' : 'KeyF', '汽笛'], ['KeyE', '岸に上がる'], ...(pad ? [['Hub', 'ゲームメニュー']] : [['KeyM', '地図']]), ['KeyP', 'メニュー']] : I && I.drv ? [['KeyW', '進む'], ['KeyS', '止まる・バック'], ['Space', 'ハンドブレーキ'], [pad ? 'DrvHorn' : 'KeyF', 'クラクション'], ['DrvAuto', '自動運転'], ...(pad ? [] : [['DrvSigL', '左ウインカー'], ['DrvSigR', '右']]), [pad ? 'DrvView' : 'KeyC', '視点'], ['KeyE', 'おりる'], ...(pad ? [['Hub', 'ゲームメニュー']] : [['KeyM', '地図']]), ['KeyP', 'メニュー']] : pad ? [['KeyE', 'しらべる'], ['KeyF', 'たたく'], ['KeyQ', '交代'], ['KeyR', 'センス'], ['KeyH', 'おやつ'], ['KeyG', '車'], ['KeyJ', '事件帳'], ['Hub', 'ゲームメニュー'], ['KeyP', 'メニュー']] : [['KeyE', 'しらべる'], ['KeyF', 'たたく'], ['KeyQ', '交代'], ['KeyG', '車'], ['KeyM', '地図'], ['KeyJ', '事件帳'], ['KeyV', '天気'], ['KeyN', '時刻'], ['KeyK', 'セーブ'], ['KeyP', 'メニュー']];
    $('keys').innerHTML = L.map(k => `<kbd>${esc('{' + k[0] + '}')}</kbd>${k[1]}`).join('　'); $('tnext').textContent = KT.f('{KeyE} でつづき'); this.pKey = null; }
  // ───── 常に出ている表示 ─────
  place(name, sub) { $('pname').textContent = name; $('psub').textContent = sub || ''; }
  road(name) { $('proad').innerHTML = name ? `<b>${esc(name)}</b>` : ''; }
  toast(title, text, cls = '', ms = 5200) {
    const t = el('div', 'toast ' + cls, (title ? `<b>${esc(title)}</b>` : '') + esc(text || '')); $('toasts').appendChild(t);
    this.toasts.push({ t, life: ms / 1000 }); while (this.toasts.length > 3) this.toasts.shift().t.remove();
  }
  /** 画面の下の、ひとことの説明（作法の順番など） */
  caption(text) { const c = $('cap'); c.textContent = text || ''; c.classList.toggle('hide', !text); }
  prompt(key, text, small) { const p = $('prompt'); if (!text) { p.classList.add('hide'); this.pKey = null; return; } key = key === 'E' ? KT.f('{KeyE}').replace(/[「」]/g, '') : key; const k = key + text + (small || ''); if (this.pKey !== k) { this.pKey = k; p.innerHTML = `<kbd>${esc(key)}</kbd>${esc(text)}${small ? `<small>${esc(small)}</small>` : ''}`; } p.classList.remove('hide'); }
  inspect(name, mat, desc) { const p = $('inspect'); if (!name) { p.classList.add('hide'); this.iKey = null; return; } if (this.iKey !== name + desc) { this.iKey = name + desc; p.innerHTML = `<b>${esc(name)}</b><i>${esc(mat || '')}</i>${desc ? '<br>' + esc(desc) : ''}`; } p.classList.remove('hide'); }
  bubble(obj, text, h = 1.9, ms = 3600) {
    const old = this.bubbles.find(b => b.obj === obj); if (old) { old.e.textContent = text; old.life = ms / 1000; return; }
    const e = el('div'); e.textContent = text; $('bubbles').appendChild(e); this.bubbles.push({ obj, e, h, life: ms / 1000 });
    while (this.bubbles.length > 5) this.bubbles.shift().e.remove();
  }
  ride(t) {
    const r = $('ride'); if (!t) { r.classList.add('hide'); return; } r.classList.remove('hide');
    $('rband').style.background = '#' + t.color.toString(16).padStart(6, '0'); $('rline').textContent = t.line; $('rnext').textContent = t.next; $('rhelp').textContent = KT.f(t.help);
  }
  fade(on) { $('fade').style.opacity = on ? 1 : 0; }
  quest() {
    const e = $('quest'), cq = this.caseQ && this.caseQ(); if (cq) { e.innerHTML = `<b>${esc(cq.t)}</b><span>${esc(cq.d)}</span>`; return; }
    const q = STORY[G.story];
    if (!q) { e.innerHTML = '<b>旅はつづく</b><span>すじ道はおしまい。あとは気のむくままに。地図の「？」をたずねてみよう。</span>'; return; }
    e.innerHTML = `<b>${G.story + 1}. ${esc(q.t)}</b><span>${esc(q.d)}</span>`;
  }
  update(dt, cam, st) {
    // 吹き出しを人の頭の上に
    const w = innerWidth, h = innerHeight;
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i]; b.life -= dt;
      if (b.life <= 0 || b.obj.dead) { b.e.remove(); this.bubbles.splice(i, 1); continue; }
      _v.set(b.obj.x, (b.obj.y || 0) + b.h * (b.obj.H || 1), b.obj.z).project(cam);
      if (_v.z > 1 || Math.abs(_v.x) > 1.1 || Math.abs(_v.y) > 1.1) { b.e.style.display = 'none'; continue; }
      b.e.style.display = ''; b.e.style.left = ((_v.x * 0.5 + 0.5) * w) + 'px'; b.e.style.top = ((-_v.y * 0.5 + 0.5) * h - 8) + 'px';
    }
    for (let i = this.toasts.length - 1; i >= 0; i--) { const t = this.toasts[i]; t.life -= dt; if (t.life <= 0) { t.t.remove(); this.toasts.splice(i, 1); } }
    this.miniT -= dt; if (this.miniT > 0) return; this.miniT = 0.1;
    // 時計とメーター
    const hh = Math.floor(G.time), mm = Math.floor((G.time % 1) * 60);
    $('ctime').textContent = hh + ':' + String(mm).padStart(2, '0'); $('cday').textContent = G.day + '日目・' + WEATHER[G.weather];
    $('mEnergy').firstChild.style.width = Math.round(G.energy) + '%'; $('mNuis').firstChild.style.width = Math.round(Math.min(100, G.nuis)) + '%';
    $('coins').textContent = G.coins.toLocaleString('ja-JP') + ' 円';
    $('wname').textContent = G.names[G.active]; $('wskill').textContent = G.active === 0 ? 'ちからもち' : 'くまセンス';
    this.drawMini(st);
  }
  drawMini(st) {
    const g = this.mini, S = 368, mc = this.world.mapCanvas, sc = mc.sc, zoom = st.zoom || 1.15, span = S / zoom; // 1px = 1/zoom m
    const sx = (st.x - WORLD.minX) * sc - span * sc / 2, sy = (st.z - WORLD.minZ) * sc - span * sc / 2;
    g.fillStyle = '#a9cfe0'; g.fillRect(0, 0, S, S); g.imageSmoothingEnabled = true;
    g.drawImage(mc.canvas, sx, sy, span * sc, span * sc, 0, 0, S, S);
    const P = (x, z) => [(x - st.x) * zoom + S / 2, (z - st.z) * zoom + S / 2];
    // 駅
    for (const s of this.world.stations) { const [x, y] = P(s.x, s.z); if (x < -10 || x > S + 10 || y < -10 || y > S + 10) continue; g.fillStyle = '#fff'; g.strokeStyle = '#15181c'; g.lineWidth = 3; g.fillRect(x - 7, y - 7, 14, 14); g.strokeRect(x - 7, y - 7, 14, 14); }
    if (this.metro) for (const e of this.metro.entrances) { const [x, y] = P(e.x, e.z); if (x < -10 || x > S + 10 || y < -10 || y > S + 10) continue; g.fillStyle = '#' + e.line.color.toString(16).padStart(6, '0'); g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); g.stroke(); }
    // 案内板
    g.font = 'bold 20px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const b of this.boards) { const [x, y] = P(b.x, b.z); if (x < 0 || x > S || y < 0 || y > S) continue; const got = G.codex[b.id]; g.fillStyle = got ? '#7fb51a' : '#c8352b'; g.beginPath(); g.arc(x, y, got ? 6 : 11, 0, 7); g.fill(); if (!got) { g.fillStyle = '#fff'; g.fillText('?', x, y + 1); } }
    if (this.nav_ && this.nav_.on) { const R = this.nav_.on; g.beginPath(); let f = true; for (const q of R.P) { if (q.s < R.s - 40 || q.s > R.s + 900) continue; const [x, y] = P(q.x, q.z); f ? g.moveTo(x, y) : g.lineTo(x, y); f = false; } g.lineJoin = g.lineCap = 'round'; g.lineWidth = 13; g.strokeStyle = '#fff'; g.stroke(); g.lineWidth = 8; g.strokeStyle = '#1f7de0'; g.stroke(); }
    // 目的地
    if (this.target) { let [x, y] = P(this.target.x, this.target.z); const dx = x - S / 2, dy = y - S / 2, d = Math.hypot(dx, dy), m = S / 2 - 16; if (d > m) { x = S / 2 + dx / d * m; y = S / 2 + dy / d * m; } g.fillStyle = '#f2c500'; g.strokeStyle = '#15181c'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y - 13); g.lineTo(x + 11, y); g.lineTo(x, y + 13); g.lineTo(x - 11, y); g.closePath(); g.fill(); g.stroke(); }
    if (st.mate) { const [x, y] = P(st.mate.x, st.mate.z); g.fillStyle = '#b08233'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); g.stroke(); }
    // 自分（向きつき）
    g.save(); g.translate(S / 2, S / 2); g.rotate(-st.yaw + Math.PI); g.fillStyle = '#c8352b'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -15); g.lineTo(10, 11); g.lineTo(0, 5); g.lineTo(-10, 11); g.closePath(); g.fill(); g.stroke(); g.restore();
    g.fillStyle = '#15181c'; g.font = 'bold 18px sans-serif'; g.fillText('北', S - 18, 18);
  }
  // ───── 重ねる画面 ─────
  show(title, info) { $('ptitle').textContent = title; $('pinfo').textContent = KT.f(info || ''); $('panel').classList.remove('hide'); $('body').innerHTML = ''; $('body').style.gridTemplateRows = ''; Sound.ui('open'); this.hooks.onOpen && this.hooks.onOpen(); return $('body'); }
  close() { if (!this.open) return; const f = this.after; this.after = null; this.open = null; $('panel').classList.add('hide'); Sound.ui('close'); this.hooks.onClose && this.hooks.onClose(); if (f) f(); }
  /** 案内板を読んだ直後: その 1 件だけを大きく見せる */
  showEntry(id) {
    const L = LORE[id], lm = LM[id]; if (!L) return;
    this.open = 'entry'; const body = this.show('案内板', '{KeyE} か {Escape} でとじる');
    const r = el('div', 'read', `<span class="cat">${CATS[L[0]]}</span><h3>${esc(lm ? lm.name : id)}</h3><p>${esc(L[1])}</p><p class="note">歴史手帳（${KT.f('{KeyB}')}）にのこりました。　${Object.keys(G.codex).length} / ${Object.keys(LORE).length}</p>`);
    body.appendChild(r);
  }
  codex(tab = '城', sel) {
    this.open = 'codex'; const total = Object.keys(LORE).length, got = Object.keys(G.codex).length;
    const body = this.show('歴史手帳', `案内板 ${got} / ${total}　・　通り ${Object.keys(G.roads).length} / ${Object.keys(ROAD_LORE).length}`);
    body.style.gridTemplateRows = 'auto minmax(0, 1fr)';
    const tabs = el('div', 'tabs'); body.appendChild(tabs);
    const names = { ...CATS, 通: '通りの名前', 食: '食べもの', 名物: '名物', 御朱印: '御朱印帳', 玉: 'カプセル', 駅: '駅のスタンプ' };
    for (const k in names) { const b = el('button', k === tab ? 'on' : '', names[k]); b.type = 'button'; b.onclick = () => { Sound.ui('select'); this.codex(k); }; tabs.appendChild(b); }
    if (CATS[tab]) {
      const cols = el('div', 'cols'), list = el('div', 'list'), read = el('div', 'read'); cols.append(list, read); body.appendChild(cols);
      const ids = Object.keys(LORE).filter(id => LORE[id][0] === tab && LM[id]);
      const showOne = id => { const L = LORE[id]; read.innerHTML = G.codex[id] ? `<span class="cat">${CATS[L[0]]}</span><h3>${esc(LM[id].name)}</h3><p>${esc(L[1])}</p>` : `<h3>？？？</h3><p class="note">まだ読んでいない案内板。${esc(this.hint(id))}</p>`; [...list.children].forEach(c => c.classList.toggle('on', c.dataset.id === id)); };
      for (const id of ids) { const ok = G.codex[id], b = el('button', ok ? '' : 'lock', `<span>${ok ? esc(LM[id].name) : '？？？'}</span><small>${esc(this.hint(id, true))}</small>`); b.type = 'button'; b.dataset.id = id; b.onclick = () => showOne(id); list.appendChild(b); }
      showOne(sel || ids.find(id => G.codex[id]) || ids[0]);
    } else if (tab === '通') {
      const cols = el('div', 'cols'), list = el('div', 'list'), read = el('div', 'read'); cols.append(list, read); body.appendChild(cols);
      for (const r of ROADS) { if (!ROAD_LORE[r.id]) continue; const ok = G.roads[r.id], b = el('button', ok ? '' : 'lock', `<span>${ok ? esc(r.name) : '？？？'}</span>`); b.type = 'button'; b.onclick = () => { read.innerHTML = ok ? `<span class="cat">通り</span><h3>${esc(r.name)}</h3><p>${esc(ROAD_LORE[r.id])}</p>` : '<h3>？？？</h3><p class="note">まだ歩いていない通り。</p>'; }; list.appendChild(b); }
      read.innerHTML = '<p class="note">歩いたことのある通りの名前と由来がのこります。</p>';
    } else if (tab === '食') {
      const g = el('div', 'grid'); body.appendChild(g);
      for (const k in FOODS) { const f = FOODS[k], n = G.foods[k]; g.appendChild(el('div', 'cell' + (n ? '' : ' lock'), n ? `<b>${esc(f[0])}</b>${esc(f[3])}<br><small>${n} 回たべた</small>` : '<b>？？？</b>まだ食べていない')); }
    } else if (tab === '名物') {
      const p = el('div', 'pad meib'); body.appendChild(p); const n = Object.keys(G.tastes).length, all = Object.values(DISH).reduce((a, d) => a + d.length, 0); p.appendChild(el('p', 'note', `${n} / ${all} 品。同じ食べものでも、店ごとに味がちがう。`));
      const has = k => DISH[k].some((d, i) => G.tastes[k + ':' + i]) ? 0 : 1;
      for (const k of Object.keys(DISH).sort((a, b) => has(a) - has(b))) { const got = DISH[k].filter((d, i) => G.tastes[k + ':' + i]).length; p.appendChild(el('h3', '', `${esc(DISH_NAME[k])}　<small>${got} / ${DISH[k].length}</small>`)); const g = el('div', 'grid'); DISH[k].forEach((d, i) => { const t = G.tastes[k + ':' + i]; g.appendChild(el('div', 'cell' + (t ? '' : ' lock'), t ? `<b>${esc(d[0])}</b>${esc(d[1])}<div class="tb">${AXES.map((a, q) => `<span>${a}<i><em style="width:${d[3][q] * 20}%"></em></i></span>`).join('')}</div><small>${esc(t.s)}　${t.n} 回</small>` : '<b>？？？</b>まだ食べていない')); }); p.appendChild(g); }
    } else if (tab === '御朱印') {
      const p = el('div', 'pad'); body.appendChild(p); const all = [...this.manners.names()]; p.appendChild(el('p', 'note', `${all.filter(a => G.goshuin[a[0]]).length} / ${all.length}　お参りすると、ひとつふえます。神社は二礼二拍手一礼。お寺は鈴を鳴らし、しずかに手を合わせて一礼。`)); const g = el('div', 'goshu'); p.appendChild(g);
      for (const [name, jin] of all) { const n = G.goshuin[name]; g.appendChild(el('div', 'gs' + (n ? '' : ' lock'), n ? `<i>奉拝</i><b>${esc(name)}</b><em>${jin ? '神社' : '寺'}</em><small>${n} 回</small>` : `<b>？</b><small>${esc(name)}</small>`)); }
    } else if (tab === '玉') {
      const g = el('div', 'grid'); body.appendChild(g);
      GACHA.forEach((name, i) => { const n = G.gacha[i]; g.appendChild(el('div', 'cell' + (n ? '' : ' lock'), n ? `<b>${esc(name)}</b>${n > 1 ? '× ' + n : ''}` : '<b>？？？</b>')); });
    } else if (tab === '駅') {
      const g = el('div', 'grid'); body.appendChild(g);
      for (const l of [...RAIL, ...METRO]) for (const s of l.stations) { const ok = G.stamps[l.id + ':' + s.id]; g.appendChild(el('div', 'cell st' + (ok ? ' on' : ' lock'), `<b>${esc(s.name)}</b>${esc((l.mark ? l.mark + String(s.no).padStart(2, '0') + '　' : '') + l.name.replace('地下鉄 ', ''))}`)); }
    }
  }
  hint(id, short) { const lm = LM[id]; if (!lm) return ''; let best = null, bd = 1e9; for (const d of DISTRICTS) { const q = Math.hypot(d.x - lm.x, d.z - lm.z); if (q < bd) { bd = q; best = d; } } return short ? best.name : best.name + ' のあたりにある。'; }
  map(st) {
    this.open = 'map'; const body = this.show('地図', this.input.device === 'pad' ? '左スティック: えらぶ　右スティック: 動かす　L2・R2: 大きさ' : this.input.device === 'touch' ? '指2本で大きさを変えられます' : 'ドラッグ: 動かす　ホイール: 大きさ　クリック: えらぶ');
    this.mv = new MapView(this, body, st, { nav: this.nav_, go: d => { const ok = this.hooks.onGo(d); if (ok) this.close(); return ok; }, travel: s => this.hooks.onTravel(s), warp: (...a) => this.hooks.onWarp(...a), places: this.hooks.places });
  }
  shop(shop, why, food, onBuy) {
    this.open = 'shop'; const body = this.show(shop.name, '所持金 ' + G.coins.toLocaleString('ja-JP') + ' 円');
    const p = el('div', 'pad'); body.appendChild(p);
    if (why) p.appendChild(el('p', 'shopline', esc(why)));
    const m = el('div', 'menu'); p.appendChild(m);
    if (food) { const f = FOODS[food]; p.insertBefore(el('p', 'shopline', esc(f[3])), m); const b = el('button', '', `<span>${esc(f[0])}を食べる</span><small>${f[1].toLocaleString('ja-JP')} 円・げんき +${f[2]}</small>`); b.type = 'button'; b.disabled = G.coins < f[1]; b.onclick = () => { this.close(); onBuy(); }; m.appendChild(b); }
    const c = el('button', '', '<span>店を出る</span>'); c.type = 'button'; c.onclick = () => this.close(); m.appendChild(c);
  }
  station(s, dirs, onPick) {
    this.open = 'station'; const body = this.show(s.st.name + ' 駅', s.line.name); const p = el('div', 'pad'), m = el('div', 'menu'); body.appendChild(p); p.appendChild(el('p', 'shopline', 'どちらの電車に乗りますか。ホームに電車が来たら、そのまま乗りこみます。')); p.appendChild(m);
    for (const d of dirs) { const b = el('button', '', `<span>${esc(d.label)}</span><small>つぎは ${esc(d.next)}</small>`); b.type = 'button'; b.onclick = () => { this.close(); onPick(d.dir); }; m.appendChild(b); }
    const c = el('button', '', '<span>やめる</span>'); c.type = 'button'; c.onclick = () => this.close(); m.appendChild(c);
  }
  /** 地下鉄: どこへ出るか、どの路線へ乗りかえるか */
  gates(m, es, fn) {
    this.open = 'station'; const body = this.show(m.st.name + ' 駅', m.line.name), p = el('div', 'pad'), d = el('div', 'menu'); body.appendChild(p); p.appendChild(el('p', 'shopline', '地上へ出るか、ほかの路線に乗りかえるか、えらんでください。')); p.appendChild(d);
    const add = (a, b, f) => { const q = el('button', '', `<span>${esc(a)}</span><small>${esc(b || '')}</small>`); q.type = 'button'; q.onclick = () => { this.close(); f(); }; d.appendChild(q); };
    add('地上へ出る', '', () => fn({ e: m.at })); for (const e of es) if (e.line !== m.line) add(e.line.name + 'に乗りかえる', '', () => fn({ e, go: true })); add('ホームにもどる', '', () => { });
  }
  /** 時刻と天気のつまみ */
  skyCtl(p, h) {
    const hm = t => Math.floor(t) + ':' + String(Math.floor((t % 1) * 60)).padStart(2, '0');
    const tr = el('div', 'row', `<label for="tod">時刻</label><input id="tod" type="range" min="0" max="23.95" step="0.05" value="${G.time}"><b id="todv">${hm(G.time)}</b>`), ts = tr.querySelector('input'), tv = tr.querySelector('b');
    ts.oninput = () => { G.time = +ts.value; tv.textContent = hm(G.time); h.sky(); }; p.appendChild(tr);
    const sg = (label, opts, cur, fn) => { const r = el('div', 'row', `<span>${label}</span>`), g = el('span', 'seg'); r.appendChild(g); for (const [k, n] of opts) { const b = el('button', cur() === k ? 'on' : '', n); b.type = 'button'; b.onclick = () => { fn(k); [...g.children].forEach(c => c.classList.toggle('on', c === b)); Sound.ui('select'); h.sky(); }; g.appendChild(b); } p.appendChild(r); };
    sg('時間帯', [[5.4, '夜明け'], [9, '朝'], [12.5, '昼'], [17.6, '夕方'], [21, '夜']], () => -1, k => { G.time = k; ts.value = k; tv.textContent = hm(k); });
    sg('時間の流れ', [[0, 'とめる'], [1, 'ふつう'], [6, 'はやい']], () => G.flow, k => { G.flow = k; });
    sg('天気', Object.entries(WEATHER), () => G.weather, k => { G.weather = k; G.wLock = true; });
    sg('天気の変化', [[false, '自動で変わる'], [true, 'このまま']], () => G.wLock, k => { G.wLock = k; });
  }
  /** 時計をおすと出る、空と時間だけの画面 */
  /** ゲームメニュー: 地図・事件帳・手帳などの入口 */
  hub(h) {
    this.open = 'hub'; const body = this.show('ゲームメニュー', ''), p = el('div', 'pad'), g = el('div', 'hub'); body.appendChild(p); p.appendChild(g);
    for (const [t, d, f] of [['地図', 'いまの場所と、まだ読んでいない案内板', h.map], ...(G.dev ? [['とぶ', '名所・駅・町の一覧から、すぐに移動（開発者モード）', h.warp]] : []), ['事件帳', '33の物語と、いま調べていること', () => this.hooks.onBook()], ['まなびの旅', '音楽・美術・宗教・芸能の歴史', () => this.hooks.onLearn()], ['歴史手帳', '読んだ案内板、食べた名物、駅のスタンプ', () => this.codex()], ['もちもの', '店で買った品', h.bag], ['車をよぶ', '乗りたい車をえらぶ', h.garage], ['時間と天気', '時刻をすすめる、天気をかえる', h.skyPanel], ['セーブ', '3つまで残せます', h.saves], ['ふたりで遊ぶ', 'ほかの画面と通信して、二ひきで歩く', () => h.net.panel()]]) { const b = el('button', '', `<b>${t}</b><span>${d}</span>`); b.type = 'button'; b.onclick = f; g.appendChild(b); }
    g.firstChild.focus();
  }
  /** 開発者モード: 名所・橋・駅・町の一覧から、すぐにとぶ */
  warp(go) {
    this.open = 'warp'; const body = this.show('とぶ', '行きたい場所をえらぶ。地図の好きな場所をおしても、とべます'), p = el('div', 'pad'), seg = el('div', 'seg'), g = el('div', 'warp'); body.appendChild(p); p.append(seg, g); seg.style.marginBottom = '14px'; seg.style.flexWrap = 'wrap';
    const jr = new Map(), mt = new Map(); for (const s of this.world.stations) if (!jr.has(s.st.name)) jr.set(s.st.name, [s.st.name + '駅', s.line.name, s.x, s.z]); if (this.metro) for (const e of this.metro.entrances) if (!mt.has(e.st.name)) mt.set(e.st.name, [e.st.name + '駅', e.line.name, e.x, e.z]);
    const isB = n => /橋$|ブリッジ$/.test(n), L = LANDMARKS.map(l => { const b = this.boards.find(q => q.id === l.id); return [l.name, '', b ? b.x : l.x, b ? b.z : l.z, l]; });
    const BR = [['清洲橋', 3529, 305, 57, 81], ['新大橋', 3553, -253, 121, 71], ['蔵前橋', 3678, -1746, 65, 62], ['厩橋', 3828, -2131, 61, 62], ['駒形橋', 4034, -2558, 59, 63], ['言問橋', 4584, -3217, 52, 69], ['白鬚橋', 5143, -4748, 81, 78], ['中央大橋', 2858, 1492, 13, 86], ['佃大橋', 2561, 1932, 42, 87], ['築地大橋', 1650, 2902, 41, 73], ['江戸橋', 2183, 99, 6, 32]].map(([n, x, z, a, h]) => { const r = a / 57.3; return [n, n === '江戸橋' ? '日本橋川' : '隅田川', x - Math.sin(r) * (h + 14), z - Math.cos(r) * (h + 14), { x, z }]; });
    const T = [['名所', L.filter(x => !isB(x[0]))], ['橋', [...L.filter(x => isB(x[0])), ...BR]], ['町', DISTRICTS.map(d => [d.name, '', d.x, d.z])], ['JR・私鉄の駅', [...jr.values()]], ['地下鉄の駅', [...mt.values()]]];
    const open = i => { [...seg.children].forEach((b, k) => b.classList.toggle('on', k === i)); g.innerHTML = ''; for (const [n, s, x, z, at] of T[i][1]) { const b = el('button', '', `<b>${esc(n)}</b>${s ? `<span>${esc(s)}</span>` : ''}`); b.type = 'button'; b.onclick = () => { this.close(); go(x, z, n, at || true); }; g.appendChild(b); } };
    T.forEach(([n], i) => { const b = el('button', '', n); b.type = 'button'; b.onclick = () => open(i); seg.appendChild(b); }); open(0); g.firstChild.focus();
  }
  /** 買った品 */
  bag(eat) {
    this.open = 'bag'; const L = G.bag.map(q => [q, bagItem(q)]).filter(x => x[1]), body = this.show('もちもの', L.length ? L.reduce((a, x) => a + x[1].n, 0) + ' 品' : ''), c = el('div', 'cols'), list = el('div', 'list'), read = el('div', 'read'); body.style.gridTemplateRows = 'minmax(0, 1fr)'; body.appendChild(c); c.append(list, read);
    const open = ([q, b]) => { read.innerHTML = `<span class="cat">${esc(q.s || '')}</span><h3>${esc(b.name)}</h3><p>${esc(b.text)}</p><p>${esc(b.touch)}</p>`; if (b.eat) { const m = el('div', 'menu'), e = el('button', '', `<span>食べる</span><small>げんき +${b.eat}</small>`); e.type = 'button'; e.onclick = () => { this.close(); eat(q); }; m.appendChild(e); read.appendChild(m); } };
    for (const x of L) { const b = el('button', '', `<span>${esc(x[1].name)}</span><small>${x[1].n > 1 ? '× ' + x[1].n : ''}</small>`); b.type = 'button'; b.onclick = () => open(x); list.appendChild(b); }
    if (L.length) { open(L[0]); list.firstChild.focus(); } else read.innerHTML = '<p class="note">まだ何も買っていない。店に入って、品物を手に取り、レジでお会計すると、ここに入る。</p>';
  }
  garage(list, call) { this.open = 'garage'; const body = this.show('車をよぶ', 'えらぶと、近くの道ばたに来ます'), p = el('div', 'pad'), m = el('div', 'menu'); body.appendChild(p); p.appendChild(m); for (const [k, n, c, i] of list) { const b = el('button', '', `<span><i class="cdot" style="background:${c}"></i>${esc(n)}</span><small>${i}</small>`); b.type = 'button'; b.onclick = () => { this.close(); call(k); }; m.appendChild(b); } m.firstChild.focus(); }
  sky(h) { this.open = 'sky'; const body = this.show('時間と天気', this.input.device === 'touch' ? '' : '{KeyN} で1時間、{KeyV} で天気がかわる'), p = el('div', 'pad'); body.appendChild(p); this.skyCtl(p, h); const m = el('div', 'menu'), b = el('button', '', '<span>もどる</span>'); b.type = 'button'; b.onclick = () => this.close(); m.appendChild(b); p.appendChild(m); }
  // ───── 操作の割り当て ─────
  binds(kind = this.input.device === 'pad' ? 'pad' : 'keys') {
    const I = this.input, B = I.bind; this.open = 'binds'; const padOn = !!I.pad, body = this.show('そうさの割り当て', kind === 'pad' ? (padOn ? 'つながっています' : 'コントローラーのボタンを何かおすと、つながります') : 'かえたい動作をえらんで、新しいキーをおす'); body.style.gridTemplateRows = 'auto minmax(0, 1fr)';
    const tabs = el('div', 'tabs'); body.appendChild(tabs); for (const [k, n] of [['keys', 'キーボード'], ['pad', 'コントローラー']]) { const b = el('button', k === kind ? 'on' : '', n); b.type = 'button'; b.onclick = () => { I.listen = null; Sound.ui('select'); this.binds(k); }; tabs.appendChild(b); }
    const p = el('div', 'pad'); body.appendChild(p); if (kind === 'pad') { const w = el('p', 'warnline', padReport()); p.appendChild(w); const t = setInterval(() => { if (!w.isConnected) { clearInterval(t); return; } const r = padReport(); if (w.textContent !== r) w.textContent = r; }, 150); }
    const note = el('p', 'note', (kind === 'pad' ? 'サイバーパンク2077の標準の配置にならった割り当てです。歩くときと運転では、同じボタンを別々に使えます。' : '') + '同じキーやボタンを使っていた動作とは、入れかわります。'), g = el('div', 'binds'); p.append(note, g); const name = id => kind === 'keys' ? B.keys[id].map(c => I.keyName(c)).join(' / ') || 'なし' : I.padName(B.pad[id]);
    const rows = ACTIONS.filter(a => kind === 'keys' ? a[2].length : a[0] !== 'KeyA' && a[0] !== 'KeyD').map(a => { const b = el('button', '', `<span>${esc(kind === 'pad' ? { KeyW: '運転: アクセル', KeyS: '運転: ブレーキ・バック', ShiftLeft: 'はしる', Space: 'ジャンプ' }[a[0]] || (a[4] === 'd' ? '運転: ' : '') + a[1] : a[1])}</span><kbd>${esc(name(a[0]))}</kbd>`); b.type = 'button'; b.dataset.id = a[0];
      b.onclick = () => { rows.forEach(r => { r.classList.remove('wait'); r.lastChild.textContent = name(r.dataset.id); }); b.classList.add('wait'); b.lastChild.textContent = kind === 'keys' ? 'キーをおす…' : 'ボタンをおす…'; setTimeout(() => I.capture(kind === 'keys' ? 'key' : 'pad', v => { b.classList.remove('wait'); let o = null; if (v !== null) { o = I.assign(kind, a[0], v); Sound.ui('select'); } rows.forEach(r => { r.lastChild.textContent = name(r.dataset.id); }); note.textContent = v === null ? 'とりけしました。' : o ? `「${a[1]}」にしました。「${ACTIONS.find(q => q[0] === o)[1]}」は ${name(o)} に入れかわりました。` : `「${a[1]}」を ${name(a[0])} にしました。`; this.keysHint(); }), 0); }; g.appendChild(b); return b; });
    const sl = el('div', 'row', `<label for="sens">見まわす速さ</label><input id="sens" type="range" min="0.3" max="2.5" step="0.05" value="${B.sens}"><b>${B.sens.toFixed(2)}</b>`); p.appendChild(sl); sl.querySelector('input').oninput = e => { B.sens = +e.target.value; sl.querySelector('b').textContent = B.sens.toFixed(2); I.save(); };
    const sw = (label, key) => { const r = el('div', 'row', `<span>${label}</span>`), s = el('span', 'seg'); for (const [v, n] of [[false, 'いいえ'], [true, 'はい']]) { const b = el('button', B[key] === v ? 'on' : '', n); b.type = 'button'; b.onclick = () => { B[key] = v; I.save(); [...s.children].forEach(c => c.classList.toggle('on', c === b)); }; s.appendChild(b); } r.appendChild(s); p.appendChild(r); }; sw('上下をさかさまにする', 'invY'); if (kind === 'pad') { sw('左右のスティックを入れかえる', 'swap'); sw('ふるえる', 'rumble'); }
    const m = el('div', 'menu'), r = el('button', '', '<span>はじめの割り当てにもどす</span>'); r.type = 'button'; r.onclick = () => { I.reset(kind); this.keysHint(); Sound.ui('select'); this.binds(kind); }; const q = el('button', '', '<span>もどる</span>'); q.type = 'button'; q.onclick = () => this.close(); m.append(r, q); p.appendChild(m);
  }
  /** コントローラーで画面を動かす */
  nav(n) {
    if (this.open === 'map') { if (this.mv) this.mv.pad(n); return; }
    if (this.osk) { if (n.back) this.osk.del(); else if (n.dx || n.dy) navMove(this.osk.root, n.dx, n.dy); else if (n.ok) { const a = document.activeElement; if (this.osk.root.contains(a)) a.click(); else navMove(this.osk.root, 0, 1); } return; }
    if (this.open === 'hands' && this.hpad) { this.hpad(n); n.ry = 0; if (n.draw) return; }
    if (!this.open && this.shops && this.shops.act) { this.shops.nav(n); return; }
    const root = this.open ? $('sheet') : $('title'); if (n.back) { if (this.open) this.close(); return; }
    if (n.prev || n.next) { const t = [...root.querySelectorAll('.tabs button')], i = t.findIndex(b => b.classList.contains('on')); if (t.length) { t[(i + (n.next ? 1 : -1) + t.length) % t.length].click(); return; } }
    if (n.dx || n.dy) navMove(root, n.dx, n.dy); if (Math.abs(n.ry) > 0.2) { const s = root.querySelector('.read, .pad, .grid, #tbox'); if (s) s.scrollTop += n.ry * 900 * n.dt; }
    if (n.ok) { const a = document.activeElement; if (a && root.contains(a) && a.tagName === 'BUTTON') a.click(); else if (a && root.contains(a) && a.type === 'text') this.osk = kanaBoard(a, () => { this.osk = null; a.focus(); }); else navMove(root, 0, 1); }
  }
  saves(mode, h) { savePanel(this, mode, h); }
  menu(h) {
    this.open = 'menu'; const body = this.show('メニュー', this.input.device === 'touch' ? '' : '{KeyP} か {Escape} でもどる'); const p = el('div', 'pad'); body.appendChild(p);
    const m = el('div', 'menu'); p.appendChild(m);
    const add = (label, small, fn) => { const b = el('button', '', `<span>${label}</span><small>${small || ''}</small>`); b.type = 'button'; b.onclick = fn; m.appendChild(b); return b; };
    add('もどる', '', () => this.close());
    add('セーブ・よみこみ', this.input.device === 'key' ? KT.f('{KeyK}') : '3つまで残せます', () => h.saves());
    add('まなびの旅', '音楽・美術・宗教・芸能の歴史', () => this.hooks.onLearn()); add('事件帳と人びと', KT.f('{KeyJ}'), () => this.hooks.onBook()); add('歴史手帳', KT.f('{KeyB}'), () => this.codex()); add('そうさの割り当て', 'キーボード・コントローラー', () => this.binds()); add('地図', KT.f('{KeyM}'), () => this.map(h.st()));
    if (h.net) add('ふたりで遊ぶ（通信）', h.net.go ? h.net.palName() + 'と通信中' : 'ほかのパソコンやスマホと', () => h.net.panel());
    if (G.dev) add('とぶ（開発者モード）', '名所・橋・町・駅へ', () => h.warp());
    const pick = (label, L, cur, fn) => { const r = el('div', 'row', `<span>${label}</span>`), s = el('span', 'seg'); L.forEach((n, i) => { const b = el('button', cur === i ? 'on' : '', esc(n)); b.type = 'button'; b.onclick = () => { fn(i); [...s.children].forEach(c => c.classList.toggle('on', c === b)); }; s.appendChild(b); }); r.appendChild(s); p.appendChild(r); };
    pick('メインのくま', G.names, G.active, i => h.main(i)); pick('開発者モード（どこへでもとべる）', ['いいえ', 'はい'], G.dev ? 1 : 0, i => { G.dev = !!i; });
    this.skyCtl(p, h);
    const q = el('div', 'row', '<span>画質</span>'), seg = el('span', 'seg'); q.appendChild(seg);
    for (const [k, n] of [['lite', 'とてもかるい'], ['low', 'かるい'], ['mid', 'ふつう'], ['high', 'きれい']]) { const b = el('button', (G.quality === 'low' && G.lite ? 'lite' : G.quality) === k ? 'on' : '', n); b.type = 'button'; b.onclick = () => { G.lite = k === 'lite'; G.quality = G.lite ? 'low' : k; h.quality(); [...seg.children].forEach(c => c.classList.toggle('on', c === b)); }; seg.appendChild(b); }
    { const N = G.nav || (G.nav = { line: true, sign: true, voice: true }), yn = ['出さない', '出す']; pick('案内の線（路面）', yn, +N.line, i => { N.line = !!i; }); pick('案内の標識（左上）', yn, +N.sign, i => { N.sign = !!i; }); pick('案内の声', yn, +N.voice, i => { N.voice = !!i; }); }
    p.appendChild(q); pick('重いときに、自動で軽くする', ['しない', 'する'], G.smooth ? 1 : 0, i => { G.smooth = !!i; h.quality(); });
    pick('絵の仕上げ', ['自然', '映画', 'あざやか'], G.grade ?? 1, i => { G.grade = i; }); pick('動きのぶれ', ['なし', 'あり'], G.blur ?? 1, i => { G.blur = i; });
    const v = el('div', 'row', `<label for="vol">音量</label><input id="vol" type="range" min="0" max="1" step="0.05" value="${G.vol}">`); p.appendChild(v); v.querySelector('input').oninput = e => { G.vol = +e.target.value; Sound.setMaster(G.vol); };
    const lu = el('div', 'row', `<label for="lum">夜と日かげの明るさ</label><input id="lum" type="range" min="0" max="1" step="0.05" value="${G.lum}">`); p.appendChild(lu); lu.querySelector('input').oninput = e => { G.lum = +e.target.value; h.sky(); };
    const m2 = el('div', 'menu'); m2.style.marginTop = '18px'; p.appendChild(m2);
    const r = el('button', '', '<span>はじめからやり直す</span><small>自動の記録を消します。3つのセーブは残ります</small>'); r.type = 'button'; let armed = false; r.onclick = () => { if (!armed) { armed = true; r.firstChild.textContent = 'もう一度おすと、記録を消してはじめから'; } else h.reset(); }; m2.appendChild(r);
  }
}
