// 入力。キーボード・マウス・ゲームコントローラー・タッチを、同じ「動作」の名前にそろえる。
// 動作の名前には、もとのキーの名前（KeyE など）をそのまま使う。割り当てを変えても、ゲームの側は変えなくてよい。
// 5 つめは、コントローラーでの場面。'w' 歩き・電車、'd' 運転、'' どちらでも。場面がちがえば、同じボタンを使える
export const ACTIONS = [
  // 動作, 説明, キー, コントローラーのボタン（標準配置の番号。-1 はなし）, 場面
  ['KeyW', '前へ・アクセル', ['KeyW'], 7, 'd'], ['KeyS', 'うしろへ・ブレーキ', ['KeyS'], 6, 'd'], ['KeyA', '左へ', ['KeyA'], -1, ''], ['KeyD', '右へ', ['KeyD'], -1, ''],
  ['ShiftLeft', 'はしる・加速', ['ShiftLeft', 'ShiftRight'], 10, 'w'], ['Space', 'ジャンプ・ハンドブレーキ', ['Space'], 0, 'w'], ['KeyC', 'すわる・電車の内と外・運転の視点', ['KeyC'], 1, 'w'], ['KeyE', 'しらべる・のる・はなす', ['KeyE'], 2, 'w'], ['KeyQ', 'くまを交代', ['KeyQ', 'Tab'], 3, 'w'],
  ['KeyR', 'くまセンス（小さいほうの子）', ['KeyR'], 4, 'w'], ['KeyT', '手をふる', ['KeyT'], 5, 'w'], ['Aim', 'ねらう（ズーム）', [], 6, 'w'], ['KeyF', 'たたく・おす', ['KeyF'], 7, 'w'], ['Melee', 'すばやくたたく', [], 11, 'w'],
  ['KeyH', 'おやつを食べる', ['KeyH'], 12, 'w'], ['KeyL', '電話（人びと）', ['KeyL'], 13, ''], ['KeyJ', '事件帳', ['KeyJ'], 14, ''], ['KeyG', '車をよぶ（長押しで車をえらぶ）', ['KeyG'], 15, 'w'],
  ['DrvHand', 'ハンドブレーキ', [], 0, 'd'], ['DrvExit', 'おりる（長押し）', [], 1, 'd'], ['DrvHorn', 'クラクション', ['KeyX'], 10, 'd'], ['DrvAuto', '自動運転（目的地まで）', ['KeyO'], 15, 'd'], ['DrvView', '運転の視点をかえる', [], 11, 'd'], ['DrvSigL', '左のウインカー（ふだんは自動）', ['Comma'], -1, 'd'], ['DrvSigR', '右のウインカー（ふだんは自動）', ['Period'], -1, 'd'],
  ['Hub', 'ゲームメニュー（地図・事件帳など）', ['KeyI'], 8, ''], ['KeyP', 'メニュー', ['KeyP'], 9, ''], ['KeyM', '地図', ['KeyM'], -1, ''], ['KeyB', '歴史手帳', ['KeyB'], -1, ''], ['KeyK', 'セーブ', ['KeyK'], -1, ''], ['KeyN', '1時間すすめる', ['KeyN'], -1, ''], ['KeyV', '天気をかえる', ['KeyV'], -1, ''],
];
const CTX = Object.fromEntries(ACTIONS.map(a => [a[0], a[4]])), AS = { DrvHand: 'Space', DrvExit: 'KeyE', Melee: 'KeyF' }, INCAR = { Space: 'DrvHand', KeyE: 'DrvExit', KeyF: 'DrvHorn' }, HOLD = 0.4, PADV = 2;
const clash = (a, b) => !CTX[a] || !CTX[b] || CTX[a] === CTX[b];
const IDS = new Set(ACTIONS.map(a => a[0])), STORE = 'kuma-tokyo-input-1';
const defaults = () => ({ keys: Object.fromEntries(ACTIONS.map(a => [a[0], a[2].slice()])), pad: Object.fromEntries(ACTIONS.map(a => [a[0], a[3]])), sens: 1, invY: false, swap: false, rumble: true, padV: PADV });
const KEYN = { ShiftLeft: 'Shift', ShiftRight: '右Shift', ControlLeft: 'Ctrl', ControlRight: '右Ctrl', AltLeft: 'Alt', AltRight: '右Alt', MetaLeft: 'Cmd', MetaRight: '右Cmd', Space: 'Space', Escape: 'Esc', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Enter: 'Enter', Backspace: 'Delete', Minus: '-', Equal: '^', BracketLeft: '@', BracketRight: '[', Semicolon: ';', Quote: ':', Comma: ',', Period: '.', Slash: '/', Backslash: ']', Backquote: '`', IntlRo: 'ろ', IntlYen: '¥' };
const PADN = { sony: ['×', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'CREATE', 'OPTIONS', 'L3', 'R3', '↑', '↓', '←', '→', 'PS', 'パッド'], xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'ビュー', 'メニュー', 'L3', 'R3', '↑', '↓', '←', '→', 'ガイド', '共有'], nin: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '＋', 'L3', 'R3', '↑', '↓', '←', '→', 'HOME', '撮影'] };
const TOUCHN = { KeyE: '「しらべる」', KeyF: '「たたく」', KeyQ: '「交代」', KeyR: '「センス」', KeyM: '「地図」', KeyB: '「メニュー」の歴史手帳', KeyJ: '「事件帳」', KeyP: '「メニュー」', KeyN: '時計のボタン', KeyV: '時計のボタン', KeyG: '「車」', KeyC: '「すわる」', ShiftLeft: '「はやく」', Space: '「ジャンプ」', KeyW: 'アクセル', KeyS: 'ブレーキ', KeyA: '左のスティック', KeyD: '左のスティック', Escape: '「とじる」' };

export class Input {
  constructor(dom) {
    this.dom = dom; this.keys = new Set(); this.pressed = new Set(); this.phys = new Map(); this.mx = 0; this.my = 0; this.wheel = 0; this.locked = false; this.drag = false; this.click = false; this.enabled = true; this.touch = matchMedia('(pointer: coarse)').matches; this.device = this.touch ? 'touch' : 'key'; this.padHeld = new Set(); this.touchHeld = new Set(); this.stick = null; this.drive = null; this.lookOn = false; this.padId = ''; this.pad = null; this.prev = []; this.listen = null; this.onDevice = null; this.rep = 0; this.pl = [0, 0]; this.nav = null; this.drv = false; this.run = false; this.aim = 0; this.held = {};
    this.bind = defaults(); this.load(); this.remap();
    const block = new Set(['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
    addEventListener('keydown', e => {
      if (this.listen && this.listen.kind === 'key') { e.preventDefault(); e.stopPropagation(); const f = this.listen; this.listen = null; f.done(e.code === 'Escape' ? null : e.code); return; }
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (block.has(e.code) && this.enabled) e.preventDefault(); this.setDevice('key'); if (e.metaKey && e.code !== 'MetaLeft' && e.code !== 'MetaRight') return; // Cmd+R などはブラウザーにまかせる
      const c = this.map.get(e.code) || (IDS.has(e.code) || e.code === 'ShiftRight' || e.code === 'Tab' ? null : e.code); if (!c) return; if (!e.repeat) this.pressed.add(c); this.keys.add(c); this.phys.set(e.code, c);
    });
    addEventListener('keyup', e => { const c = this.phys.get(e.code); this.phys.delete(e.code); if (c && ![...this.phys.values()].includes(c)) this.keys.delete(c); if (e.key === 'Meta') { this.keys.clear(); this.phys.clear(); } });
    addEventListener('blur', () => this.clear());
    dom.addEventListener('mousedown', e => { if (!this.enabled) return; this.setDevice('key'); if (e.button === 0) { if (this.locked) this.click = true; else { this.drag = true; this.dragMoved = 0; this.wantLock = true; } } if (e.button === 2) this.drag = true; });
    addEventListener('mouseup', e => { if (this.drag && e.button === 0 && this.wantLock && this.dragMoved < 4 && this.enabled) this.lock(); this.drag = false; this.wantLock = false; }); // クリックだけなら視点を固定
    addEventListener('mousemove', e => { if (this.locked || this.drag) { const k = this.bind.sens; this.mx += (e.movementX || 0) * k; this.my += (e.movementY || 0) * k * (this.bind.invY ? -1 : 1); this.dragMoved = (this.dragMoved || 0) + Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0); } });
    dom.addEventListener('wheel', e => { this.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
    dom.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === dom; }); document.addEventListener('pointerlockerror', () => { this.locked = false; });
    addEventListener('gamepadconnected', e => { this.padId = e.gamepad.id; this.onPad && this.onPad(true, e.gamepad.id); }); addEventListener('gamepaddisconnected', () => { this.pad = null; this.padHeld.clear(); this.drive = null; this.pl = [0, 0]; if (this.device === 'pad') this.setDevice(this.touch ? 'touch' : 'key'); this.onPad && this.onPad(false, ''); });
    // 指で見まわす・つまんで寄り引き
    const F = this.fingers = new Map(); let pinch = 0;
    dom.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; e.preventDefault(); this.touch = true; this.setDevice('touch'); try { dom.setPointerCapture(e.pointerId); } catch (x) { /* なくてもよい */ } F.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; });
    dom.addEventListener('pointermove', e => { const f = F.get(e.pointerId); if (!f) return; const dx = e.clientX - f[0], dy = e.clientY - f[1]; f[0] = e.clientX; f[1] = e.clientY; if (F.size === 1) { const k = 1.9 * this.bind.sens; this.mx += dx * k; this.my += dy * k * (this.bind.invY ? -1 : 1); } else { const [a, b] = [...F.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) this.wheel += (pinch - d) / 28; pinch = d; } });
    for (const n of ['pointerup', 'pointercancel']) dom.addEventListener(n, e => { F.delete(e.pointerId); pinch = 0; });
  }
  // ───── 割り当て ─────
  load() { try { const d = JSON.parse(localStorage.getItem(STORE)); if (d) { for (const k of ['sens', 'invY', 'swap', 'rumble']) if (typeof d[k] === typeof this.bind[k]) this.bind[k] = d[k]; for (const id of IDS) { if (d.keys && Array.isArray(d.keys[id])) this.bind.keys[id] = d.keys[id].filter(c => typeof c === 'string'); if (d.padV === PADV && d.pad && Number.isInteger(d.pad[id])) this.bind.pad[id] = d.pad[id]; } if (d.keys) for (const id of IDS) if (!d.keys[id]) this.bind.keys[id] = this.bind.keys[id].filter(c => ![...IDS].some(o => o !== id && d.keys[o] && this.bind.keys[o].includes(c))); /* あとから足した動作は、もう使われているキーをとらない */ } } catch (e) { /* はじめの割り当てで遊べる */ } }
  save() { this.remap(); try { localStorage.setItem(STORE, JSON.stringify(this.bind)); } catch (e) { /* 残せなくても、この回は効く */ } }
  reset(kind) { const d = defaults(); if (kind) this.bind[kind] = d[kind]; else this.bind = d; this.save(); }
  remap() { this.map = new Map(); for (const id of IDS) for (const c of this.bind.keys[id]) this.map.set(c, id); }
  /** 割り当てる。同じキーやボタンを使っていた動作とは、入れかえる。入れかえた相手の名前を返す */
  assign(kind, id, v) {
    const B = this.bind[kind]; let other = null;
    if (kind === 'keys') { const old = B[id][0]; for (const k of IDS) if (k !== id && B[k].includes(v)) { other = k; B[k] = B[k].filter(c => c !== v); if (!B[k].length && old) B[k] = [old]; } B[id] = [v]; }
    else { const old = B[id]; for (const k of IDS) if (k !== id && v >= 0 && B[k] === v && clash(k, id)) { other = k; B[k] = old; } B[id] = v; }
    this.save(); return other;
  }
  capture(kind, done) { this.listen = { kind, done, t: 0 }; }
  keyName(c) { return KEYN[c] || c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'テンキー'); }
  padName(i) { if (i < 0) return 'なし'; const s = /054c|sony|dualsense|dualshock|playstation/i.test(this.padId) ? 'sony' : /057e|0f0d|nintendo|switch|joy-con|pro controller|horipad/i.test(this.padId) ? 'nin' : 'xbox'; return PADN[s][i] || 'ボタン' + i; }
  /** いま使っている機器での呼び名 */
  label(id) { if (this.device === 'touch') return TOUCHN[id] || ''; if (id === 'Escape') return this.device === 'pad' ? this.padName(1) : 'Esc'; if (this.device === 'pad' && this.drv && INCAR[id]) { const q = INCAR[id]; if (this.bind.pad[q] >= 0) return this.padName(this.bind.pad[q]) + (q === 'DrvExit' ? ' 長押し' : ''); } if (this.device === 'pad' && this.bind.pad[id] >= 0) return this.padName(this.bind.pad[id]); return this.bind.keys[id] && this.bind.keys[id].length ? this.keyName(this.bind.keys[id][0]) : '（なし）'; }
  text(s) { return String(s).replace(/\{(\w+)\}/g, (m, id) => IDS.has(id) || id === 'Escape' ? this.label(id) : m); }
  setDevice(d) { if (this.device === d) return; this.device = d; this.onDevice && this.onDevice(d); }
  // ───── 毎コマ ─────
  /** mode: 'play' 歩く / 'drive' 運転 / 'talk' 会話 / 'menu' 画面を開いている */
  poll(dt, mode) {
    this.lookOn = this.fingers.size > 0; let P = null; try { const L = navigator.getGamepads ? navigator.getGamepads() : []; for (const g of L) if (g && g.connected !== false && (!P || g.timestamp > P.timestamp)) P = g; } catch (e) { P = null; }
    const T = this.stick; this.drive = mode === 'drive' && (T || this.touchHeld.size) ? { thr: this.touchHeld.has('KeyW') ? 1 : 0, brk: this.touchHeld.has('KeyS') ? 1 : 0, st: T ? T[0] : 0 } : null;
    if (!P) { this.pl = [0, 0]; return; } P = norm(P); this.pad = P; if (this.padId !== P.id) this.padId = P.id;
    const btn = P.buttons.map(b => b.value > 0.35 || b.pressed), was = this.prev, ax = (i, j) => { let x = P.axes[i] || 0, y = P.axes[j] || 0; const l = Math.hypot(x, y), z = 0.16; if (l < z) return [0, 0]; const k = Math.min(1, (l - z) / (1 - z - 0.04)) / l; return [x * k, y * k]; };
    let L = ax(0, 1), R = ax(2, 3); if (this.bind.swap) [L, R] = [R, L]; const edge = btn.map((b, i) => b && !was[i]); this.prev = btn;
    if (edge.some(Boolean) || Math.hypot(...L) > 0.3 || Math.hypot(...R) > 0.3) this.setDevice('pad');
    if (this.listen) { if (this.listen.kind === 'pad') { const i = edge.indexOf(true); if (i >= 0) { const f = this.listen; this.listen = null; f.done(i); } } return; }
    if (mode === 'menu' || mode === 'talk') { // 画面の中を動く
      for (const id of this.padHeld) this.keys.delete(id); this.padHeld.clear(); this.run = false; this.aim = 0; this.held = {}; this.pl = [0, 0]; let dx = (btn[15] ? 1 : 0) - (btn[14] ? 1 : 0) || (Math.abs(L[0]) > 0.55 ? Math.sign(L[0]) : 0), dy = (btn[13] ? 1 : 0) - (btn[12] ? 1 : 0) || (Math.abs(L[1]) > 0.55 ? Math.sign(L[1]) : 0); if (dx && dy) dx = 0;
      const k = dx + dy * 3; if (this.fresh) { this.fresh = false; this.lastNav = k; this.rep = 9; } this.rep -= dt; let mv = false; if (k && (k !== this.lastNav || this.rep <= 0)) { mv = true; this.rep = k !== this.lastNav ? 0.38 : 0.11; } this.lastNav = k;
      if (mode === 'talk') { if (mv && dy) this.pressed.add(dy > 0 ? 'ArrowDown' : 'ArrowUp'); if (edge[0] || edge[this.bind.pad.KeyE]) this.pressed.add('Enter'); else if (edge[1]) this.pressed.add('Skip'); if (edge[11]) this.pressed.add('TalkCam'); const rt = 980 * dt * this.bind.sens, cv = v => v * (0.45 + 0.55 * Math.abs(v)); this.mx += cv(R[0]) * rt; this.my += cv(R[1]) * rt * 0.72 * (this.bind.invY ? -1 : 1); if (edge[this.bind.pad.KeyP]) this.pressed.add('KeyP'); }
      else if (this.nav) this.nav({ dx: mv ? dx : 0, dy: mv ? dy : 0, lx: L[0], ly: L[1], rx: R[0], ry: R[1], draw: btn[7] || btn[6], zin: btn[7], zout: btn[6], ok: edge[0], back: edge[1] || edge[this.bind.pad.KeyP] && !edge[0], prev: edge[4], next: edge[5], dt });
      return;
    }
    this.fresh = true; this.pl = [L[0], -L[1]]; const rate = 980 * dt * this.bind.sens * (1 - this.aim * 0.5), cv = v => v * (0.45 + 0.55 * Math.abs(v)); this.mx += cv(R[0]) * rate; this.my += cv(R[1]) * rate * 0.72 * (this.bind.invY ? -1 : 1); if (R[0] || R[1]) this.lookOn = true;
    const B = this.bind.pad, here = mode === 'drive' ? 'd' : 'w', want = new Set(), at = id => B[id] >= 0 && btn[B[id]], hit = id => B[id] >= 0 && edge[B[id]]; this.aim = here === 'w' && B.Aim >= 0 && P.buttons[B.Aim] ? P.buttons[B.Aim].value || (P.buttons[B.Aim].pressed ? 1 : 0) : 0; if (this.aim < 0.12) this.aim = 0;
    for (const id of IDS) {
      if (B[id] < 0 || CTX[id] && CTX[id] !== here || id === 'KeyW' || id === 'KeyS' || id === 'Aim') continue; const out = AS[id] || id;
      if (id === 'KeyG' || id === 'DrvExit') { // 短くおす・長くおす
        if (hit(id)) this.held[id] = 0; if (this.held[id] === undefined) continue; if (at(id)) { this.held[id] += dt; if (this.held[id] >= HOLD) { delete this.held[id]; this.pressed.add(id === 'KeyG' ? 'Garage' : out); } } else { delete this.held[id]; if (id === 'KeyG') this.pressed.add(id); } continue; }
      if (id === 'ShiftLeft') { if (hit(id)) this.run = !this.run; const go = Math.hypot(L[0], L[1]) > 0.2; if (!go && !at(id)) this.run = false; if (at(id) || this.run) want.add(out); continue; } // 一度おすと、スティックをはなすまで走る
      if (hit(id)) this.pressed.add(out); if (at(id)) want.add(out);
    }
    for (const c of this.padHeld) if (!want.has(c)) this.keys.delete(c); for (const c of want) this.keys.add(c); this.padHeld = want;
    if (mode === 'drive') { const v = i => i >= 0 && P.buttons[i] ? P.buttons[i].value || (P.buttons[i].pressed ? 1 : 0) : 0, d = this.drive || { thr: 0, brk: 0, st: 0 }; this.drive = { thr: Math.max(d.thr, v(B.KeyW)), brk: Math.max(d.brk, v(B.KeyS)), st: Math.abs(L[0]) > Math.abs(d.st) ? L[0] : d.st }; }
  }
  rumble(s = 0.5, ms = 120) { if (!this.bind.rumble || this.device !== 'pad' || !this.pad) return; try { const a = this.pad.vibrationActuator; if (a && a.playEffect) { const p = a.playEffect('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, s), weakMagnitude: Math.min(1, s * 0.7) }); if (p && p.catch) p.catch(() => { }); } } catch (e) { /* ふるえなくても遊べる */ } }
  /** 画面のボタン */
  hold(id, on) { if (on) { this.setDevice('touch'); this.pressed.add(id); this.keys.add(id); this.touchHeld.add(id); } else { this.keys.delete(id); this.touchHeld.delete(id); } }
  tap(id) { this.setDevice('touch'); this.pressed.add(id); }
  /** 歩く向き [右+, 前+] 長さ 0〜1 */
  move() { let x = 0, z = 0; if (this.keys.has('KeyW')) z += 1; if (this.keys.has('KeyS')) z -= 1; if (this.keys.has('KeyA')) x -= 1; if (this.keys.has('KeyD')) x += 1; x += this.pl[0] + (this.stick ? this.stick[0] : 0); z += this.pl[1] + (this.stick ? -this.stick[1] : 0); const l = Math.hypot(x, z); return l > 1 ? [x / l, z / l] : [x, z]; }
  lock() { if (this.touch && this.device === 'touch') return; try { const p = this.dom.requestPointerLock && this.dom.requestPointerLock(); if (p && p.catch) p.catch(() => { }); } catch (e) { /* 固定できなくてもドラッグで見回せる */ } }
  unlock() { try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* 無視 */ } }
  down(c) { return this.keys.has(c); }
  hit(c) { return this.pressed.has(c); }
  clear() { this.keys.clear(); this.phys.clear(); this.padHeld.clear(); this.touchHeld.clear(); this.stick = null; this.drive = null; }
  end() { this.pressed.clear(); this.mx = 0; this.my = 0; this.wheel = 0; this.click = false; }
}
/** 標準の並びで届かないコントローラー（スイッチ用・PlayStation など）を、標準の並びに直す。どちらも下・右・左・上のボタンが 1・2・0・3 番で届く */
const NONE = { pressed: false, value: 0 }, ON = { pressed: true, value: 1 };
function norm(P) {
  if (P.mapping === 'standard' || P.buttons.length < 10 || /xbox|045e|xinput/i.test(P.id)) return P;
  const b = i => P.buttons[i] || NONE, A = P.axes, n = A.length, sony = /054c/i.test(P.id), hi = n >= 10 ? 9 : n === 5 ? 4 : -1, ry = n >= 6 ? 5 : 3, h = hi < 0 ? 9 : A[hi];
  // 十字は、8 方向の値（-1〜1、はなすと範囲の外か 0 ちょうど）、または 12〜15 番より後ろのボタンで届く
  const k = h > 1.05 || h < -1.05 || h === 0 ? -1 : Math.round((h + 1) * 3.5), more = P.buttons.length >= 18 ? 14 : -1, d = (q, ...l) => l.includes(k) || more > 0 && b(more + q).pressed ? ON : NONE;
  return { id: P.id, index: P.index, mapping: P.mapping, timestamp: P.timestamp, connected: true, vibrationActuator: P.vibrationActuator, axes: [A[0] || 0, A[1] || 0, A[2] || 0, A[ry] || 0], buttons: [b(1), b(2), b(0), b(3), b(4), b(5), b(6), b(7), b(8), b(9), b(10), b(11), d(0, 7, 0, 1), d(1, 3, 4, 5), d(2, 5, 6, 7), d(3, 1, 2, 3), b(12), sony ? NONE : b(13)] };
}
/** いまコントローラーがどう見えているかを、ことばで返す */
export function padReport() {
  const safari = /^((?!chrome|chromium|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent); let framed = false; try { framed = self !== top; } catch (e) { framed = true; }
  if (!navigator.getGamepads) return 'このブラウザーは、コントローラーに対応していません。Chrome で開いてください。';
  if (!padAllowed()) return 'この開き方では、ブラウザーがコントローラーを止めています。1ファイル版（kuma-tokyo.html）を保存して、Chrome で開いてください。';
  let L = []; try { L = [...navigator.getGamepads()].filter(g => g && g.connected !== false); } catch (e) { /* 下の案内を出す */ }
  if (!L.length) return 'コントローラーはまだ見えていません。画面を一度クリックしてから、ボタンを何かおしてください。' + (framed ? '出ないときは、1ファイル版（kuma-tokyo.html）を保存して、Chrome で開いてください。' : safari ? '出ないときは、Chrome で開いてください。' : document.hasFocus() ? '' : '（いま、この画面が選ばれていません）');
  return 'つながっています: ' + L.map(g => { const on = []; g.buttons.forEach((b, i) => { if (b.pressed || b.value > 0.35) on.push(i); }); return g.id.replace(/\s*\(.*$/, '').slice(0, 40) + (g.mapping === 'standard' ? '' : '（標準でない並び）') + (on.length ? '　おしたボタン ' + on.join('・') : '') + (() => { const m = []; g.axes.forEach((v, i) => { if (Math.abs(v) > 0.5 && Math.abs(v) < 1.05) m.push(i + ':' + v.toFixed(1)); }); return m.length ? '　スティック ' + m.join('・') : ''; })(); }).join(' / ');
}
/** このページでコントローラーが使えるか（埋めこみ先が止めていることがある） */
export function padAllowed() { try { if (!navigator.getGamepads) return false; navigator.getGamepads(); const p = document.featurePolicy || document.permissionsPolicy; return !(p && p.allowsFeature && !p.allowsFeature('gamepad')); } catch (e) { return false; } }

// ───── コントローラーで画面のボタンを選ぶ ─────
const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
export function navMove(root, dx, dy) {
  const all = [...root.querySelectorAll('button:not(:disabled), input[type=range], input[type=text]')].filter(vis); if (!all.length) return null; const cur = document.activeElement;
  if (!root.contains(cur) || !all.includes(cur)) { const f = all.find(e => e.classList.contains('on') && e.closest('.list')) || all.find(e => e.id === 'start' || e.id === 'cont') || all.find(e => e.id !== 'pclose') || all[0]; f.focus(); return f; }
  if (cur.type === 'range' && dx) { cur.value = +cur.value + dx * (cur.max - cur.min) / 40; cur.dispatchEvent(new Event('input', { bubbles: true })); return cur; }
  const a = cur.getBoundingClientRect(), ax = (a.left + a.right) / 2, ay = (a.top + a.bottom) / 2; let best = null, bd = 1e9;
  for (const e of all) { if (e === cur) continue; const b = e.getBoundingClientRect(), x = (b.left + b.right) / 2 - ax, y = (b.top + b.bottom) / 2 - ay, gx = Math.max(0, b.left - a.right, a.left - b.right), gy = Math.max(0, b.top - a.bottom, a.top - b.bottom); let f, s; if (dx) { f = x * dx; s = gy * 4 + Math.abs(y) * 0.3 + (a.top < b.bottom - 3 && b.top < a.bottom - 3 ? 0 : 400); if (f < 4 || gy > 60) continue; } else { f = y * dy; s = gx * 2 + Math.abs(x) * 0.12; if (f < 4) continue; } const d = f + s; if (d < bd) { bd = d; best = e; } }
  if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); } return best || cur;
}
