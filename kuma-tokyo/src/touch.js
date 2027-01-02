// スマホ・タブレットの画面のボタン。左に歩くスティック、右に動作、上にメニュー類。
const $ = id => document.getElementById(id);
const SETS = {
  walk: [['KeyE', 'しらべる', 'big'], ['KeyF', 'たたく', ''], ['Space', 'ジャンプ', ''], ['ShiftLeft', 'はやく', ''], ['KeyQ', '交代', 'sm'], ['KeyR', 'センス', 'sm'], ['KeyG', '車', 'sm'], ['KeyC', 'すわる', 'sm']],
  boat: [['KeyW', 'すすむ', 'big'], ['KeyS', 'もどる', ''], ['Space', 'とまる', ''], ['KeyF', '汽笛', ''], ['KeyE', '岸へ', 'sm']],
  drive: [['KeyW', 'アクセル', 'big'], ['KeyS', 'ブレーキ', ''], ['Space', 'ハンドブレーキ', ''], ['ShiftLeft', 'もっと加速', ''], ['DrvAuto', '自動運転', 'sm'], ['KeyE', 'おりる', 'sm']],
  train: [['KeyE', 'おりる', 'big'], ['KeyC', '車内・外', ''], ['ShiftLeft', 'はやおくり', '']],
};
export class TouchPad {
  constructor(input) {
    this.in = input; this.mode = ''; this.root = $('touch'); this.on = false; const z = $('tzone'), k = $('tknob'), base = $('tbase'); let id = null, cx = 0, cy = 0; const R = 52;
    const mv = e => { let x = (e.clientX - cx) / R, y = (e.clientY - cy) / R; const l = Math.hypot(x, y), far = l > 1.45; if (l > 1) { x /= l; y /= l; } input.stick = l < 0.14 ? [0, 0] : [x, y]; k.style.transform = `translate(${x * R}px, ${y * R}px)`; base.classList.toggle('far', far && this.mode === 'walk'); if (this.mode === 'walk') { if (far && !this.run) { this.run = true; input.keys.add('ShiftLeft'); } else if (!far && this.run) { this.run = false; if (!input.touchHeld.has('ShiftLeft')) input.keys.delete('ShiftLeft'); } } };
    z.addEventListener('pointerdown', e => { if (id !== null) return; e.preventDefault(); id = e.pointerId; try { z.setPointerCapture(id); } catch (x) { /* なくてもよい */ } const r = z.getBoundingClientRect(); cx = Math.max(r.left + 62, Math.min(r.right - 62, e.clientX)); cy = Math.max(r.top + 62, Math.min(r.bottom - 62, e.clientY)); base.style.left = cx - r.left + 'px'; base.style.top = cy - r.top + 'px'; base.style.bottom = 'auto'; base.classList.add('act'); input.setDevice('touch'); mv(e); });
    z.addEventListener('pointermove', e => { if (e.pointerId === id) mv(e); });
    const up = e => { if (e.pointerId !== id) return; id = null; input.stick = null; k.style.transform = ''; base.classList.remove('act', 'far'); base.style.cssText = ''; if (this.run) { this.run = false; input.keys.delete('ShiftLeft'); } }; for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) z.addEventListener(n, up);
    for (const b of $('tbar').children) this.wire(b, b.dataset.k); this.root.addEventListener('contextmenu', e => e.preventDefault());
  }
  wire(b, code) { b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) { /* なくてもよい */ } b.classList.add('dn'); this.in.hold(code, true); }); const up = () => { if (!b.classList.contains('dn')) return; b.classList.remove('dn'); this.in.hold(code, false); }; for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, up); }
  show(on) { if (on === this.on) return; this.on = on; this.root.classList.toggle('hide', !on); document.body.classList.toggle('touch', on); }
  /** mode: walk / drive / train。act: いま調べられるもの */
  set(mode, act, small) {
    if (mode !== this.mode) { this.mode = mode; const p = $('tbtn'); p.innerHTML = ''; p.className = mode; for (const h of [...this.in.touchHeld]) this.in.hold(h, false); for (const [code, name, c] of SETS[mode]) { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.className = c; b.dataset.k = code; this.wire(b, code); p.appendChild(b); } }
    const e = $('tbtn').querySelector('[data-k=KeyE]'); if (e) { const on = mode !== 'walk' || !!act; if (e.classList.contains('dim') === on) e.classList.toggle('dim', !on); } const r = $('tbtn').querySelector('[data-k=KeyR]'); if (r && r.hidden === small) r.hidden = !small;
  }
}
