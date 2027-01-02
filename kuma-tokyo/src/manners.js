// 作法: 足のほこりを払う、門や鳥居の前で一礼、神社とお寺の参拝。ふたりの体の動きと、場面の進行
import * as THREE from 'three';
import { SACRED } from './landmarks.js';
import { Sound } from './audio.js';
const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
/** 上がって、止まって、もどる */
const hump = (t, a, b) => ease(t / a) * (1 - ease((t - b) / (1 - b)));
const WISH = ['町のみんなが、きょうも元気でありますように。', 'おいしいものに、また会えますように。', 'ずっと、ふたりで歩けますように。', '迷子の子が、ちゃんと家に帰れますように。', 'あしたも、いい天気でありますように。', 'いままで生きてきた人たちに、ありがとう。'];
export class Manners {
  /** h: {scene, player, mate, bears, active, other, G, ui, props, story, save} */
  constructor(h) {
    this.h = h; this.q = null; this.near = []; this.t = 0; this.clock = 0; this.wiped = -99; this.cool = new Map(); this.p = [{}, {}];
    const g = this.rope = new THREE.Group(), m = [0xb3312a, 0xf1ead8, 0x5a2f7a].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 }));
    for (let k = 0; k < 3; k++) { const pts = []; for (let i = 0; i <= 40; i++) { const a = i * 0.62 + k * 2.094; pts.push(new THREE.Vector3(Math.cos(a) * 0.02, -i / 40, Math.sin(a) * 0.02)); } const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.021, 6), m[k]); t.castShadow = true; g.add(t); }
    g.visible = false; h.scene.add(g); this.hall = null; this.swing = 0;
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d'), gr = c.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(214,198,168,1)'); gr.addColorStop(0.5, 'rgba(208,192,162,.45)'); gr.addColorStop(1, 'rgba(208,192,162,0)'); c.fillStyle = gr; c.fillRect(0, 0, 64, 64); const tx = new THREE.CanvasTexture(cv); this.di = 0; this.dust = Array.from({ length: 30 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; h.scene.add(s); return s; });
  }
  rustle() { const p = this.h.player.pos; Sound.impact('plush', 0.12, p.x, p.y + 0.3, p.z, 0.3); }
  /** ふわっとしたほこり */
  puff(x, y, z) { for (let k = 0; k < 5; k++) { const d = this.dust[this.di = (this.di + 1) % this.dust.length], a = Math.random() * 6.28; d.position.set(x, y, z); d.visible = true; d.userData = { t: 0, vx: Math.cos(a) * 0.22, vy: 0.08 + Math.random() * 0.16, vz: Math.sin(a) * 0.22, s: 0.05 + Math.random() * 0.06 }; } }
  dusts(dt) { for (const d of this.dust) if (d.visible) { const u = d.userData; u.t += dt / 0.9; if (u.t >= 1) { d.visible = false; continue; } const k = Math.exp(-dt * 2.5); u.vx *= k; u.vz *= k; d.position.x += u.vx * dt; d.position.y += u.vy * dt; d.position.z += u.vz * dt; d.scale.setScalar(u.s * (1 + u.t * 1.8)); d.material.opacity = 0.34 * (1 - u.t); } }
  get busy() { return !!this.q; }
  /** 動きの列を始める。steps: [秒, 姿勢(t,くまの番号), 始まりに一度だけ] */
  start(steps, done, o = {}) { this.q = { steps, i: 0, t: 0, done, o, on: false }; this.h.player.vel.set(0, 0, 0); this.h.player.speed = 0; this.h.player.moving = false; }
  skip() { if (!this.q) return; const d = this.q.done; this.q = null; this.h.player.vel.set(0, 0, 0); if (d) d(); }
  bow(deep = 0.72, s = 1.45, snd = true) { return [s, t => ({ bow: deep * hump(t, 0.3, 0.68) }), snd ? () => this.rustle() : null]; }
  /** 足のほこりを払う。建物に入る前、一段上がる前に */
  wipe(done, o) {
    if (done && this.clock - this.wiped < 15) { done(); return; } this.wiped = this.clock; // 段で払ったばかりなら、戸口ではくり返さない
    const h = this.h, puff = () => { for (const q of [h.player.pos, h.mate]) this.puff(q.x + Math.sin(h.player.yaw) * 0.15, q.y + 0.08, q.z + Math.cos(h.player.yaw) * 0.15); };
    const leg = i => [0.8, t => ({ wipe: hump(t, 0.22, 0.8), leg: i, pat: t }), () => { let n = 0; const f = () => { if (n++ > 2) return; Sound.impact('plush', 0.32, h.player.pos.x, h.player.pos.y + 0.1, h.player.pos.z, 0.25); puff(); setTimeout(f, 190); }; setTimeout(f, 170); }];
    this.start([leg(0), leg(1)], done, o);
  }
  /** お参り。jin: 神社（二礼二拍手一礼） / お寺（鈴を鳴らし、手を合わせて、一礼） */
  pray(r) {
    const h = this.h, p = h.player.pos, G = h.G, yaw = Math.atan2(-r.nx, -r.nz), sx = Math.cos(yaw), sz = -Math.sin(yaw);
    p.x = r.x + sx * -0.24; p.z = r.z + sz * -0.24; h.player.yaw = yaw; h.mate.x = r.x + sx * 0.28; h.mate.z = r.z + sz * 0.28; h.mate.y = p.y; h.mate.yaw = yaw; h.mate.vx = h.mate.vz = 0; h.player.camYaw = yaw + 0.55; h.player.camPitch = 0.2; h.player.camDist = 1.75;
    const coin = G.coins >= 5, at = f => f(p.x, p.y + 0.4, p.z), toss = [0.9, (t, i) => ({ toss: hump(t, 0.35, 0.55) * (i ? 0.95 : 1) }), () => { if (coin) G.coins -= 5; setTimeout(() => { for (let k = 0; k < 3; k++) setTimeout(() => Sound.impact(k ? 'wood' : 'metal', 0.35 - k * 0.08, r.x - r.nx * 0.5, p.y + 0.3, r.z - r.nz * 0.5, 0.12), k * 110); }, 420); }];
    const say = s => () => h.ui.caption(s), clap = [0.55, t => ({ join: 1 - 0.62 * Math.max(0, Math.sin(Math.min(1, t * 1.6) * Math.PI)) }), () => setTimeout(() => at(Sound.clap), 330)], B = (s, c) => { const b = this.bow(1.2, 1.5); b[2] = () => { say(c)(); this.rustle(); }; return b; };
    const wish = [2.6, () => ({ join: 1, bow: 0.12, shut: 1 }), null], rest = [0.35, () => ({}), null]; let steps;
    if (r.jin) { const c2 = [clap[0], clap[1], clap[2]]; steps = [toss, rest, B('一礼', '二礼 ― いちど'), B('', '二礼 ― にど'), [0.4, t => ({ join: ease(t) }), say('二拍手')], clap, c2, [wish[0], wish[1], say('手を合わせて、ねがいごとを')], [0.3, t => ({ join: 1 - ease(t) }), null], B('', '一礼'), rest]; toss[2] = (f => () => { f(); say('おさい銭を、そっと入れる')(); })(toss[2]); }
    else { const ring = [1.7, t => ({ ring: hump(t, 0.2, 0.85), pull: Math.sin(t * 18) }), () => { say('鈴を鳴らす')(); for (const d of [330, 760, 1130]) setTimeout(() => { Sound.suzu(r.x, r.y + r.rope, r.z); this.swing = 1; }, d); }]; steps = [toss, rest, ring, rest, [0.5, t => ({ join: ease(t) }), say('しずかに手を合わせる（お寺では、手はたたかない）')], [3.4, () => ({ join: 1, bow: 0.16, shut: 1 }), null], [1.6, t => ({ join: 1, bow: 0.16 + 0.5 * hump(t, 0.3, 0.68) }), say('礼をして、おわり')], [0.35, t => ({ join: 1 - ease(t) }), null]]; toss[2] = (f => () => { f(); say('おさい銭を、そっと入れる')(); })(toss[2]); }
    this.start(steps, () => { h.ui.caption(''); const nw = !G.goshuin[r.name]; G.goshuin[r.name] = (G.goshuin[r.name] || 0) + 1; h.mate.x = p.x + sx * 0.52; h.ui.bubble({ get x() { return h.mate.x; }, get y() { return h.mate.y; }, get z() { return h.mate.z; } }, WISH[(G.goshuin[r.name] + r.name.length) % WISH.length], 0.75, 4200); if (nw) { Sound.ui('stamp'); h.ui.toast('御朱印: ' + r.name, `御朱印帳に、ひとつふえた。${Object.keys(G.goshuin).length} / ${this.total()}`, 'gold', 5200); } h.save(); });
  }
  /** 物語の中での、おじぎと、かしわ手 */
  act(k) { const at = f => { const p = this.h.player.pos; f(p.x, p.y + 0.4, p.z); }, cl = () => [0.6, t => ({ join: 1 - 0.62 * Math.max(0, Math.sin(Math.min(1, t * 1.6) * Math.PI)) }), () => setTimeout(() => at(Sound.clap), 360)]; this.start(k === 'bow' ? [this.bow()] : [this.bow(1.15), this.bow(1.15), [0.3, t => ({ join: ease(t) }), null], cl(), cl(), [2.4, () => ({ join: 1, bow: 0.1 }), null], this.bow(1.15)], null); }
  total() { return new Set(SACRED.filter(r => r.k === 'hall').map(r => r.name)).size; }
  names() { const m = new Map(); for (const r of SACRED) if (r.k === 'hall') m.set(r.name, r.jin); return m; }
  /** いま、お参りできる所 */
  cand(p) { for (const r of this.near) if (r.k === 'hall' && Math.abs(p.y - r.y) < 0.5 && Math.hypot(p.x - r.x, p.z - r.z) < 1.5) return r; return null; }
  update(dt, free) {
    const h = this.h, p = h.player.pos, q = this.q; this.t -= dt; this.clock += dt; this.dusts(dt);
    if (this.t <= 0) {
      this.t = 0.4; this.near = p.y > 800 ? [] : SACRED.filter(r => Math.abs(r.x - p.x) < 60 && Math.abs(r.z - p.z) < 60); if (p.y < 800) for (const ch of h.world.chunks.values()) if (ch.steps && p.x > ch.x0 - 8 && p.x < ch.x0 + 136 && p.z > ch.z0 - 8 && p.z < ch.z0 + 136) for (const r of ch.steps) if (Math.abs(r.x - p.x) < 7 && Math.abs(r.z - p.z) < 7) this.near.push(r); for (const [r] of this.cool) if (Math.hypot(r.x - p.x, r.z - p.z) > 70) this.cool.delete(r);
      const hl = this.near.filter(r => r.k === 'hall').sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0] || null; if (hl !== this.hall) { this.hall = hl; this.rope.visible = !!hl; if (hl) { this.rope.position.set(hl.x - hl.nx * 0.41, hl.y + hl.rope, hl.z - hl.nz * 0.41); this.rope.scale.set(1, hl.rope - 0.36, 1); } }
    }
    if (this.swing > 0.01 || this.rope.visible) { this.swing *= Math.exp(-dt * 1.4); const a = Math.sin(performance.now() * 0.009) * this.swing * 0.09; this.rope.rotation.set(a, 0, a * 0.6); }
    for (const o of this.p) for (const k in o) delete o[k];
    if (q) {
      const s = q.steps[q.i]; if (!q.on) { q.on = true; if (s[2]) s[2](); } q.t += dt; for (let i = 0; i < 2; i++) Object.assign(this.p[i], s[1](Math.min(1, Math.max(0, q.t - i * 0.1) / s[0]), i));
      if (q.t >= s[0]) { q.t = 0; q.on = false; if (++q.i >= q.steps.length) { this.q = null; if (q.done) q.done(); } } return;
    }
    if (!free || h.player.mode !== 'walk') return; const v = h.player.vel;
    for (const r of this.near) {
      const dx = p.x - r.x, dz = p.z - r.z, out = dx * r.nx + dz * r.nz, side = Math.abs(dx * r.nz - dz * r.nx), vn = v.x * r.nx + v.z * r.nz, st = this.cool.get(r);
      if (r.k === 'gate') { // 門と鳥居: くぐる前に、また、出たあとにふり返って、一礼
        if (side > r.w / 2 + 0.2 || Math.abs(p.y - r.y) > 3) continue;
        if (!st && out > 0 && out < 1.3 && vn < -0.3) { this.cool.set(r, 'in'); this.face(-r.nx, -r.nz); this.start([this.bow()], null); this.tell(r); return; }
        if (!st && out < -0.2 && out > -4) this.cool.set(r, 'in');
        if (st === 'in' && out > 0.9 && out < 3 && vn > 0.3) { this.cool.set(r, 'out'); this.face(-r.nx, -r.nz); this.start([[0.3, () => ({}), null], this.bow()], null); return; }
        if (st === 'out' && out > 6) this.cool.delete(r);
      } else if (r.k === 'step') { // ふつうの建物の入口の段: まっすぐ上がろうとしたときだけ、手前で足のほこりを払う
        if (!st && side < r.w / 2 && out > r.step + 0.1 && out < r.step + 0.6 && p.y < r.y - 0.06 && r.y - p.y < 3 && vn < -0.3 && -vn > 0.75 * Math.hypot(v.x, v.z)) { this.cool.set(r, 'up'); if (this.clock - this.wiped < 15) continue; this.face(-r.nx, -r.nz); this.wipe(null); return; }
        if (st && out > r.step + 4) this.cool.delete(r);
      } else { // お堂の段の手前: 足のほこりを払ってから上がる
        if (!st && side < r.w / 2 + 0.3 && out > r.step + 0.1 && out < r.step + 0.75 && vn < -0.3) { this.cool.set(r, 'up'); this.face(-r.nx, -r.nz); this.wipe(null); return; }
        if (st && out > r.step + 5) this.cool.delete(r);
      }
    }
  }
  face(x, z) { this.h.player.yaw = Math.atan2(x, z); this.h.mate.yaw = this.h.player.yaw; }
  tell(r) { if (this.told) return; this.told = true; this.h.ui.toast(r.torii ? '鳥居の前で、一礼' : '門の前で、一礼', '神さまや仏さまの場所に入る前の、ごあいさつ。参道は、まん中を少しよけて歩こう。', '', 5200); }
}
