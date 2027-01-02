// くまの東京さんぽ: 全体の組み立てと進行
import * as THREE from 'three';
import * as cull from './cull.js';
import './safe.js';
import { Post } from './post.js';
import { SunBounce } from './gi.js';
import { Motes } from './motes.js';
import { LM, LANDMARKS, LINES as RAIL, pathAt, WORLD } from './geo.js';
import { SEATS, collidersNear, pushOut, floorAt, groundY, baseHeight, roadNear, districtAt, landmarkZone, parkAt, waterEdge, addCollider, isWater, waterY, view, rayBlock, moveCircle as moveC } from './field.js';
import { GeoBuilder, farFog } from './gfx.js';
import { makeTextures } from './textures.js';
import { PROFILES } from './profiles.js';
import { World, takePlace } from './world.js';
import { assetImage } from './asset.js';
import { Probe } from './probe.js';
import { Clutter } from './clutter.js';
import { TREES } from './tree.js';
import { env, plainMaterial, stoneMaterial, loadScans } from './surface.js';
import { Sun } from './light.js';
import { buildLandmarks, INFO_BOARDS, bldGap } from './landmarks.js';
import { streetNear } from './real.js';
import { Near } from './near.js';
import { Props, MATERIALS } from './props.js';
import { Bear } from './bear.js';
import { NPCs } from './npc.js';
import { Traffic } from './traffic.js';
import { freeSpot, Player, BEAR_SCALE, EYE, CAM_D } from './player.js';
import { Input, padReport } from './input.js';
import { TouchPad } from './touch.js';
import { UI } from './ui.js';
import { Story, ALL } from './story.js';
import { Net } from './net.js';
import { STAGE_Y } from './past.js';
import { Manners } from './manners.js';
import { Moves } from './moves.js';
import { Nav } from './nav.js';
import { Cockpit, eyeOf } from './cockpit.js';
import { DriveKit, layout } from './drivekit.js';
import { Garage, layoutSites, sites } from './garage.js';
import { VEH } from './traffic.js';
import { Metro } from './metro.js';
import { Shops, bagItem } from './shops.js';
import { trainMats, seatZ } from './train.js';
import { Sound } from './audio.js';
import { LORE, ROAD_LORE, FOODS, DISTRICT_SUB, STORY, GACHA, CAT_LORE, LINES as TALK } from './lore.js';
import { Boats } from './boat.js';
import { G, KT, save, load, wipe, saveData, applyData, freshGame, readSlot, SLOTS, EXTRA } from './state.js';

const $ = id => document.getElementById(id);
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const yen = n => n.toLocaleString('ja-JP') + ' 円';

function start(hot) {
  const fresh = !(hot && applyData(hot)) && !load();
  const hadSave = !fresh && G.started; if (fresh && matchMedia('(pointer: coarse)').matches) G.quality = 'low';
  const canvas = $('c');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; cull.install(renderer);
  const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0xbcd9ee, 90, 1050);
  const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.12, 6000);
  const T = makeTextures(renderer);

  // ───── 光と空 ─────
  const hemi = new THREE.HemisphereLight(0xdde8ff, 0x8a7a60, 1); scene.add(hemi);
  // 夜の街灯と店先の明かり。近いものだけを本物の光にする
  const lampPool = Array.from({ length: 7 }, () => { const l = new THREE.PointLight(0xffd9a0, 0, 19, 1.7); l.key = null; l.k = 0; scene.add(l); return l; }), lampOut = []; let lampT = 0;
  function updateLamps(dt, night) {
    const sg = story && story.stage; if (sg && !sg.under) { const p = player.pos, L = sg.lamps.slice().sort((a, b) => b[4] - a[4] || Math.hypot(a[0] - p.x, a[2] - p.z) - Math.hypot(b[0] - p.x, b[2] - p.z)); lampPool.forEach((l, i) => { const q = L[i]; l.key = l.want = null; l.k = 0; if (!q) { l.intensity = 0; return; } l.position.set(q[0], q[1], q[2]); l.color.setHex(q[3]); l.intensity = q[4] * 46 * (sg.o.fire && i < 6 ? 1.4 : night); }); lampT = 0; return; }
    lampT -= dt; if (lampT <= 0) { lampT = 0.25; const p = player.pos, f = 5; if (sg) { const cx = p.x + Math.sin(player.camYaw) * 2, cz = p.z + Math.cos(player.camYaw) * 2; lampOut.length = 0; for (const l of sg.lamps) lampOut.push([Math.hypot(l[0] - cx, l[2] - cz) / (0.35 + l[5]) + (l[5] ? 0 : 40 - l[4] * 60), l]); lampOut.sort((a, b) => a[0] - b[0]); lampOut.length = Math.min(7, lampOut.length); } else world.lampsNear(p.x + Math.sin(player.camYaw) * f, p.z + Math.cos(player.camYaw) * f, 7, lampOut);
      for (const l of lampPool) if (!lampOut.some(o => o[1] === l.key)) l.want = null; else l.want = l.key;
      for (const o of lampOut) if (!lampPool.some(l => l.want === o[1])) { const l = lampPool.find(q => !q.want); if (l) l.want = o[1]; } }
    for (const l of lampPool) { if (l.want !== l.key) { l.k -= dt * 4; if (l.k <= 0 || dt === 0) { l.k = 0; l.key = l.want; if (l.key) { l.position.set(l.key[0], l.key[1], l.key[2]); l.color.setHex(l.key[3]); } } } else if (l.key) l.k = Math.min(1, l.k + dt * 4); if (sg && l.key) l.position.set(l.key[0], l.key[1], l.key[2]); l.intensity = night * l.k * (l.key ? l.key[4] : 0) * 46; }
  }
  const sunL = new Sun(scene), sun = sunL.near, shC = new THREE.Vector3(), shD = new THREE.Vector3();
  const lamp = new THREE.PointLight(0xffd9a0, 0, 16, 1.6); scene.add(lamp);
  const skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, night: { value: 0 }, cloud: { value: 0.3 }, rot: { value: 0 }, tS: { value: null }, time: { value: 0 }, tH: { value: null }, ibl: { value: 0 }, hw: { value: new THREE.Vector4(1, 0, 0, 0) }, hr: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(5000, 32, 16), new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w * 0.99999; }', // どのカメラでも一番奥に
    fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 sunDir; uniform vec3 sunCol; uniform float night; uniform float cloud; uniform float time; uniform float rot; uniform sampler2D tS, tH; uniform float ibl, hr; uniform vec4 hw; varying vec3 vD;
      vec3 hs(vec2 u, float r){ return (exp2(textureLod(tH, vec2(u.x, 1.0 - (r + clamp(u.y, 0.004, 0.996)) / 4.0), 0.0).rgb * 12.0) - 1.0) / 32.0; }
      float cs(vec2 uv, float r){ return textureLod(tS, vec2(uv.x, 1.0 - (r + clamp(uv.y, 0.002, 0.998)) / 5.0), 0.0).g; }
      float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * n2(p); p *= 2.03; a *= 0.5; } return s; }
      void main(){ vec3 d = normalize(vD); float y = max(d.y, 0.0);
        vec3 c = mix(hor, top, pow(y, 0.55));
        float sd = max(dot(d, sunDir), 0.0); c += sunCol * (pow(sd, 700.0) * 6.0 + pow(sd, 12.0) * 0.28);
        vec3 md = normalize(vec3(-sunDir.x, max(0.25, -sunDir.y), -sunDir.z)); float m = max(dot(d, md), 0.0); c += vec3(0.9, 0.93, 1.0) * night * (smoothstep(0.9996, 0.9998, m) * 1.2 + pow(m, 60.0) * 0.08);
        vec3 q = d * 260.0; vec3 cell = floor(q); float st = step(0.9965, h2(cell.xy + cell.z * 17.0)) * step(0.02, d.y); c += vec3(st) * night * 0.8 * (0.6 + 0.4 * sin(time * 2.0 + cell.x));
        float el_ = clamp(asin(clamp(d.y, 0.0, 1.0)) / 1.5708, 0.0, 0.9995); // 実写の雲: 日の方角に合わせて回す
        if (d.y > 0.0) { vec2 uv = vec2(fract(atan(d.x, -d.z) / 6.28319 + rot), 1.0 - el_); vec4 T1 = vec4(cs(uv, 0.0), cs(uv, 1.0), cs(uv, 2.0), cs(uv, 3.0)); float L3 = cs(uv, 4.0) * 1.35;
          float w2 = smoothstep(0.35, 0.72, cloud), w3 = smoothstep(0.78, 1.0, cloud), hz = smoothstep(0.0, 0.06, d.y); float a_ = mix(T1.x * (0.9 - 0.25 * (1.0 - cloud)), max(T1.z, 0.35 * cloud), w2), l_ = mix(T1.y * T1.y * 2.6 / 1.05, T1.w * T1.w * 1.7, w2);
          a_ = mix(a_, 1.0, w3) * mix(0.55, 1.0, hz); l_ = mix(l_, L3, w3); float nearS = pow(sd, 5.0);
          vec3 lit = (sunCol * 1.05 + hor * 0.35) * (0.62 + 0.38 * nearS) + hor * 0.42, shd = mix(mix(top, hor, 0.75), vec3(dot(hor, vec3(0.333))), 0.45) * 1.02; vec3 cc = mix(shd * (0.72 + 0.28 * min(l_ * 1.5, 1.0)), lit, smoothstep(0.12, 0.72, l_)) * (0.72 + 0.42 * min(l_, 1.6)); cc = mix(cc, hor * l_ * 1.02, w3);
          cc = mix(cc, vec3(0.030, 0.034, 0.05) * (0.35 + l_) + hor * 0.55 * (1.0 - el_), night); c = mix(c, cc, a_); }
        if (ibl > 0.5 && d.y > 0.0) { vec2 u = vec2(fract(atan(d.x, -d.z) / 6.28319 + hr), 1.0 - el_); vec3 h = hs(u, 0.0) * hw.x + hs(u, 1.0) * hw.y + hs(u, 2.0) * hw.z + hs(u, 3.0) * hw.w; c = mix(c, h * dot(mix(hor, top, 0.45), vec3(0.2126, 0.7152, 0.0722)) * 1.12, 0.8) + sunCol * pow(sd, 700.0) * 4.8 * (1.0 - hw.z); } // 本物の空の明るさの分布（HDRI）で、町を照らす
        c = mix(c, hor * 1.02, smoothstep(0.10, 0.0, d.y) * 0.65);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
  // 雨
  const rainN = 2600, rp = new Float32Array(rainN * 6), rs = new Float32Array(rainN * 2);
  for (let i = 0; i < rainN; i++) { const x = (Math.random() - 0.5) * 60, y = Math.random() * 30, z = (Math.random() - 0.5) * 60; rp.set([x, y, z, x, y, z], i * 6); rs[i * 2] = 0; rs[i * 2 + 1] = 1; }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3)); rg.setAttribute('aEnd', new THREE.BufferAttribute(rs, 1));
  const rainU = { t: { value: 0 }, cam: { value: new THREE.Vector3() }, a: { value: 0 }, snow: { value: 0 } };
  const rain = new THREE.LineSegments(rg, new THREE.ShaderMaterial({ uniforms: rainU, transparent: true, depthWrite: false, fog: false,
    vertexShader: 'attribute float aEnd; uniform float t; uniform float snow; uniform vec3 cam; void main(){ vec3 p = position; p.y = mod(p.y - t * mix(26.0, 1.6, snow), 30.0); p.xz += snow * vec2(sin(t * 0.8 + position.x), cos(t * 0.7 + position.z)) * 0.6; p.xz = mod(p.xz - cam.xz + 30.0, 60.0) - 30.0; p += vec3(cam.x, cam.y - 10.0, cam.z); p.y += aEnd * mix(0.75, 0.05, snow); p.x += aEnd * 0.06; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }',
    fragmentShader: 'uniform float a; void main(){ gl_FragColor = vec4(0.82, 0.88, 0.95, a); }' }));
  rain.frustumCulled = false; rain.visible = false; scene.add(rain);

  // ───── 世界 ─────
  let props, traffic;
  layoutSites(); const world = new World(scene, T, { initTexture: t => renderer.initTexture(t), onFull: ch => { props.spawnChunk(ch); traffic.spawnChunk(ch); }, onFree: ch => { props.freeChunk(ch); traffic.freeChunk(ch); } });
  const landmarks = buildLandmarks({ addCollider }); scene.add(landmarks.group);
  for (const o of landmarks.info) for (const c of o.cols) if (c.round) { if (c.hw > 6) takePlace(Array.from({ length: 12 }, (_, i) => [c.x + Math.sin(i * Math.PI / 6) * c.hw, c.z + Math.cos(i * Math.PI / 6) * c.hw])); } else if ( c.hw > 1.2 && c.hd > 1.2 && c.hw * c.hd > 2.25 && c.y1 - c.y0 > 2.4) { const a = c.rot || 0, ca = Math.cos(a), sa = Math.sin(a); takePlace([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [c.x + u * c.hw * ca - v * c.hd * sa, c.z + u * c.hw * sa + v * c.hd * ca])); }
  { // 名所の大きな面にも、街と同じ細かい質感をのせる
    const mk = stoneMaterial(world.D), mm = plainMaterial(world.D, { lm: 1 }), ms = plainMaterial(world.D, { roughness: 0.5, metalness: 0.15, lm: 1 }); mm.polygonOffset = true; mm.polygonOffsetFactor = -1; mm.polygonOffsetUnits = -1;
    for (const m of landmarks.group.children) { if (/^lm_m/.test(m.name)) m.material = mm; else if (/^lm_k/.test(m.name)) m.material = mk; else if (/^lm_s/.test(m.name)) m.material = ms; }
  }
  props = new Props(scene, world); const near = new Near(world);
  traffic = new Traffic(scene, world, 50); const boats = new Boats(scene, world);
  { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); t.needsUpdate = true; skyU.tS.value = t; }
  assetImage('scan/sky.webp').then(i => { const t = new THREE.Texture(i); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true; skyU.tS.value = t; skyNow = true; envT = 0; }).catch(e => console.error(e));
  { const t = new THREE.DataTexture(new Uint8Array([107, 107, 107, 255]), 1, 1); t.needsUpdate = true; skyU.tH.value = t; }
  assetImage('scan/hdri.webp').then(i => { const t = new THREE.Texture(i); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true; skyU.tH.value = t; skyNow = true; envT = 0; }).catch(e => console.error(e));
  assetImage('leaf.webp').then(i => { const t = world.T.leaf; t.dispose(); t.image = i; t.needsUpdate = true; }).catch(e => console.error(e));
  loadScans(renderer, world.D, matchMedia('(pointer: coarse)').matches ? 512 : 1024, assetImage).catch(e => console.error(e));
  const npcs = new NPCs(scene, renderer, 150); npcs.zeb = world.pts.cross; const phone = matchMedia('(pointer: coarse)').matches; let folk = 0;
  npcs.crowd.small = phone; world.noCurb = phone; npcs.crowd.hi = !phone && G.quality === 'high'; npcs.crowd.load(k => { folk = k; }).catch(e => { console.error(e); folk = -1; });
  const clutter = new Clutter(scene, world);
  const input = new Input(canvas);
  const player = new Player(camera, input); let story = null;
  const bears = [new Bear(T, { big: true, gadget: 'wrist' }), new Bear(T, { gadget: 'orb' })];
  for (const b of bears) { b.group.scale.setScalar(BEAR_SCALE); scene.add(b.group); }
  const mate = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, stuck: 0, vx: 0, vz: 0 };
  // 案内板: 名所にあるもの + ないところには立て札を足す
  const boards = INFO_BOARDS.slice();
  { const have = new Set(boards.map(b => b.id)), gb = new GeoBuilder();
    for (const id in LORE) { const lm = LM[id]; if (!lm || have.has(id)) continue; let x = lm.x + Math.max(3, lm.r * 0.5), z = lm.z + Math.max(3, lm.r * 0.5); for (let k = 0; k < 40 && (isWater(x, z) || roadIn(x, z)); k++) { const a = k * 0.8; x = lm.x + Math.cos(a) * (lm.r * 0.6 + 4 + k * 3); z = lm.z + Math.sin(a) * (lm.r * 0.6 + 4 + k * 3); }
      const y = groundY(x, z); gb.box(0.1, 1.5, 0.1, x - 0.45, y + 0.75, z, 0x5a4330); gb.box(0.1, 1.5, 0.1, x + 0.45, y + 0.75, z, 0x5a4330); gb.box(1.2, 0.75, 0.06, x, y + 1.25, z, 0xefe6cf); gb.box(1.3, 0.08, 0.2, x, y + 1.68, z, 0x3f4347); boards.push({ id, x, z, post: true }); addCollider({ x, z, hw: 0.6, hd: 0.08, rot: 0, y0: y, y1: y + 1.7, mat: 'wood', thin: true }); }
    if (!gb.empty) { const m = new THREE.Mesh(gb.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.1 })); m.castShadow = true; scene.add(m); } }
  function roadIn(x, z) { const r = roadNear(x, z, {}); if (r.o && r.d < r.o.half + 0.5) return true; const q = streetNear(x, z, {}, 6) || {}; return q.i >= 0 && q.e < 0.45 || bldGap(x, z) < 0.9; }
  // しらべる対象を示す光の輪
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.7, 28), new THREE.MeshBasicMaterial({ color: 0xf2c500, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false })); ring.rotation.x = -Math.PI / 2; ring.visible = false; scene.add(ring);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 60, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xf2c500, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false })); beam.visible = false; scene.add(beam);

  // ───── 画面 ─────
  let paused = false, playing = false;
  KT.f = s => input.text(s); const skyH = { sky: () => { skyNow = true; } };
  const ui = new UI(world, { onSky: () => { if (playing && !story.talking && !(story.stage && !story.stage.metro)) ui.sky(skyH); }, onOpen: () => { paused = true; input.unlock(); input.enabled = false; }, onClose: () => { paused = false; input.enabled = true; input.clear(); canvas.focus(); }, onWarp: warp, onTravel: s => travel(s), onBook: () => story.book(), onLearn: () => story.book('learn') });
  ui.boards = boards; ui.input = input; input.nav = n => ui.nav(n); const touch = new TouchPad(input);
  input.onDevice = d => { ui.keysHint(); document.body.classList.toggle('pad', d === 'pad'); if (d === 'pad') input.unlock(); if (playing) touch.show(d === 'touch'); };
  input.onPad = (on, id) => { if (!playing) { setTimeout(padState, 60); return; } ui.toast('', on ? 'コントローラーがつながりました。メニューの「そうさの割り当て」で、ボタンをかえられます。' : 'コントローラーがはずれました。', '', 5000); if (ui.open === 'binds') ui.binds('pad'); };
  props.onEvent = (ev, p) => {
    if (ev !== 'break') return; G.stats.broken++;
    const d = Math.hypot(p.x - player.pos.x, p.z - player.pos.z); if (d > 30) return;
    const heavy = p.t.mass > 20 ? 14 : p.t.mass > 3 ? 8 : 3; G.nuis += heavy;
    if (heavy > 3 && npcs.angry(p.x, p.z)) G.nuis += 5;
  };
  // ───── 物語 ─────
  const hidden = [];
  story = new Story({
    world, npcs, ui, player, bears, mate, boards, camera, hint: n => hintBoard(n),
    onQuest: () => { setTarget(); ui.quest(); setTimeout(() => garage.gifts(), 2500); },
    jump: s => { if (player.mode !== 'walk') return; ui.fade(true); setTimeout(() => { const q = freeSpot(s.x, s.z + 3, 0.8); player.place(q.x, q.z, Math.PI); mate.x = player.pos.x + 0.5; mate.z = player.pos.z + 0.2; mate.y = player.pos.y; world.update(player.pos.x, player.pos.z, 60); story.t = 0; ui.fade(false); }, 380); },
    enter: (sg, k) => { // 現代の町をかくして、昔の町を出す
      const keep = new Set([hemi, ...sunL.lights, sky, rain, ring, lamp, ...lampPool, ...bears.map(b => b.group), ...npcs.all]);
      if (!hidden.length) for (const o of scene.children) if (o.visible && !keep.has(o)) { hidden.push(o); }
      scene.add(sg.group); npcs.hold = true; for (const n of npcs.list.slice()) npcs.kill(n); for (const b of ui.bubbles) b.life = 0;
      player.sit = false; player.pos.set(sg.ox, STAGE_Y, sg.oz + 11); player.vel.set(0, 0, 0); player.yaw = player.camYaw = Math.PI; player.camPitch = 0.14; player.snapCam = true; mate.x = sg.ox + 1; mate.z = sg.oz + 11.5; mate.y = STAGE_Y; mate.yaw = Math.PI;
      if (sg.start) { const [x, z, a, b] = sg.start; player.pos.set(sg.ox + x, STAGE_Y, sg.oz + z); player.yaw = player.camYaw = a; if (b !== undefined) player.camPitch = b; mate.x = sg.ox + x + 0.6; mate.z = sg.oz + z + 0.4; mate.yaw = a; }
      if (!sg.metro) { G.time = k.time ?? 23; G.weather = k.w || 'cloud'; G.flow = 0; G.wLock = true; } sky.visible = !sg.metro && !sg.room; if (post) post.scene.old.value = sg.metro || sg.under ? 0 : sg.o.fire ? 0.35 : 0.8; updateSky(0.05, true);
    },
    leave: () => { sky.visible = true; for (const o of hidden) o.visible = true; hidden.length = 0; const b = G.back; G.back = null; npcs.hold = false; Object.assign(G, { time: b.time, weather: b.weather, flow: b.flow, wLock: b.wLock }); lastDist = null; player.place(b.pos.x, b.pos.z, b.pos.yaw); mate.x = player.pos.x + 0.5; mate.z = player.pos.z + 0.2; mate.y = player.pos.y; if (post) post.scene.old.value = 0; first = true; updateSky(0.05, true); },
  });
  const metro = new Metro(scene, world, { story, npcs, ui, player, mate, G, input, enter: story.h.enter, leave: story.h.leave, save: () => save(), stamp: st => { const q = STORY[G.story]; if (q && q.type === 'ride' && q.id === st.id) advance(); } }); ui.metro = metro;
  const shops = new Shops(scene, { renderer, story, npcs, ui, player, mate, G, input, canvas, active: () => active(), other: () => other(), enter: story.h.enter, leave: story.h.leave, save: () => save(), hint: () => { hintOn = null; }, ate: () => { if (STORY[G.story] && STORY[G.story].type === 'eat') advance(); } }); ui.shops = shops;
  const manners = new Manners({ scene, world, player, mate, bears, G, ui, props, story, save: () => save() }); ui.manners = story.h.manners = manners;
  const nav = new Nav({ scene, ui, where: () => ({ x: player.pos.x, z: player.pos.z, yaw: player.mode === 'drive' ? player.vehicle.yaw : player.yaw, v: player.mode === 'drive' ? player.vehicle.v : player.speed, car: player.mode === 'drive' && !onBoat(), stage: !!story.stage }) }); ui.nav_ = nav; ui.hooks.onGo = d => { if (story.stage) { ui.toast('', '外に出てから、えらぼう。', '', 2200); return false; } return nav.go(d); };
  const garage = new Garage({ scene, traffic, player, ui, save, call: r => callCar(r), night: () => night, low: () => { const S = nearSite('gas'); nav.say('ガソリンが、少なくなりました。'); ui.toast('ガソリンが少ない', S ? '地図の「ガソリン」で、近くのスタンドをさがせます。' : '', 'warn', 4200); } }), nearSite = k => { let b = null, bd = 1e9; for (const S of sites) { const d = Math.hypot(S.x - player.pos.x, S.z - player.pos.z); if (S.kind === k && d < bd) { bd = d; b = S; } } return b; }; ui.hooks.places = () => sites.map(S => ({ kind: S.kind, x: S.x, z: S.z, gx: S.gx, gz: S.gz, name: S.kind === 'gas' ? 'くま石油 ' + S.road.name + '店' : 'くまのくるま屋 ' + S.road.name + '店' }));
  const moves = story.h.moves = new Moves({ scene, player, mate, boats, ui, story, npcs, traffic, seatOf: (v, k) => seatOf(v, k) }); story.h.input = input;
  const net = story.h.net = new Net({ player, mate, bears, traffic, boats, ui, story, warp, seatOf: (v, k) => seatOf(v, k), cases: Object.fromEntries(ALL.map(c => [c.id, c])), playing: () => playing, begin: () => begin(hadSave), alive: () => playing && !paused && !story.busy, walkOut: () => passOut(), pad: () => input.device === 'pad', status: () => ({ m: story.stage ? 5 : player.mode === 'train' ? 3 : player.mode === 'pass' ? 4 : player.mode === 'drive' ? onBoat() ? 2 : 1 : 0, paused, talk: !!story.talking }) });
  ui.caseQ = () => story.quest(); npcs.known = id => Object.values(G.people).filter(m => m.life && m.dist === id);
  npcs.onSay = (n, text) => ui.bubble(n, text);
  traffic.onEvent = (ev, a) => {
    if (ev === 'arrive') {
      const t = a; if (t === traffic.riding) { Sound.jingle((t.at.s * 7.3) % 1); if (ride.exit) alight(t); else ui.toast(t.at.name, '{KeyE} で降りる。そのまま乗っていれば次の駅へ。', '', 3500); }
      else if (board && t.line === board.s.line && t.at === board.s.st && t.dir === board.dir) Sound.announce();
    } else if (ev === 'crash') { G.nuis += 6; npcs.scare = 2; input.rumble(1, 260); }
  };

  // ───── 状態 ─────
  const ride = { exit: false, ppl: [], lx: 0, lz: 0, out: false, yaw: null }; let board = null, punchT = -1, senseT = 0, scanT = 0, ambT = 0, saveT = 20, birdT = 6, lastDist = null, lastRoad = null, roadT = 0, lastHigh = null, hillT = 0, first = true, time = 0, target = null, sitOn = null, bellHour = -1, npcTalkT = 0, hintT = 40;
  const spawn = (() => { const lm = LM.nihonbashi, r = roadNear(lm.x, lm.z, {}); if (!r.o) return { x: lm.x + 30, z: lm.z + 30, yaw: 0 }; const P = pathAt(r.o.path, r.s + 46, {}); return { x: P.x - P.dz * (r.o.half + 2.2), z: P.z + P.dx * (r.o.half + 2.2), yaw: Math.atan2(-P.dx, -P.dz) }; })();
  if (G.pos && hadSave) player.place(G.pos.x, G.pos.z, G.pos.yaw || 0); else player.place(spawn.x, spawn.z, spawn.yaw);
  mate.x = player.pos.x + 0.5; mate.z = player.pos.z + 0.2; mate.y = groundY(mate.x, mate.z);
  player.camPitch = 0.16; player.camYaw = player.yaw + Math.PI + 0.5; player.camDist = 1.9;

  const motes = new Motes(scene, world), sunGI = new SunBounce(renderer, scene, () => [sky, bears[0].group, bears[1].group, rain, npcs.crowd.group, traffic.group, clutter.group, motes.group, beam, ring]);
  let resK = 1, resT = 0, qWas = ''; // resK: 描く細かさ。重いときは自動で下げて、なめらかさを守る
  function applyQuality() {
    const q = G.quality, L = q === 'low' && G.lite, dpr = devicePixelRatio || 1; if (qWas !== q + L) { qWas = q + L; resK = 1; resT = 0; }
    const pr = (L ? 0.75 : 1) * (phone ? Math.min(dpr, q === 'low' ? 1 : q === 'mid' ? 1.4 : 2) : q === 'low' ? Math.min(dpr, 0.8) : q === 'mid' ? Math.min(dpr, 1.25) : Math.min(dpr, 2));
    renderer.setPixelRatio(pr * resK * Math.min(1, Math.sqrt((q === 'high' ? 3.6e6 : 2.4e6) / (innerWidth * innerHeight * pr * pr)))); // 細かい画面でも、描く画素の数に上限をもうける
    renderer.shadowMap.enabled = q !== 'low'; sunL.quality(q);
    npcs.crowd.near = q === 'low' ? 5 : q === 'mid' ? 10 : 15; npcs.crowd.mid = q === 'low' ? 20 : q === 'mid' ? 34 : 50; npcs.max = q === 'low' ? 60 : q === 'mid' ? 105 : 150; traffic.max = q === 'low' ? 24 : q === 'mid' ? 38 : 50; if (L) { npcs.crowd.near = 3; npcs.crowd.mid = 12; npcs.max = 34; traffic.max = 14; } world.setFar(L ? 5 : 8);
    if (props) props.quality(phone && q !== 'low' ? 'low' : q); near.quality(phone && q !== 'low' ? 'low' : q, L); TREES.q = phone ? (q === 'low' ? 0.35 : 0.55) : q === 'low' ? (L ? 0.3 : 0.5) : q === 'mid' ? 0.75 : 1;
    resize();
  }
  let post = null;
  function resize() {
    const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    if (G.quality !== 'low') { if (!post) post = new Post(renderer, scene, camera, sunGI.u); post.size(w, h, renderer.getPixelRatio()); }
  }
  addEventListener('resize', () => applyQuality());
  applyQuality();

  // ───── 空と時間 ─────
  const cTop = new THREE.Color(), cHor = new THREE.Color(), cA = new THREE.Color(), cB = new THREE.Color(), sunDir = new THREE.Vector3();
  const SKY = { dayT: 0x3f86d8, dayH: 0xbfdcf0, duskT: 0x41639a, duskH: 0xf4ae76, nightT: 0x0c1630, nightH: 0x2c3a5a, grayT: 0x8f9aa6, grayH: 0xc3c8cc };
  let tk = 0, night = 0, skyNow = false, envT = 0;
  const snowU = { value: 0 }, pmrem = new THREE.PMREMGenerator(renderer), envScene = new THREE.Scene(), envSky = new THREE.Mesh(sky.geometry, sky.material); let envRT = null;
  const envGround = new THREE.Mesh(new THREE.CircleGeometry(400, 24), new THREE.MeshBasicMaterial({ color: 0x55524c, toneMapped: false })); envGround.rotation.x = -Math.PI / 2; envGround.position.y = -12; envScene.add(envGround);
  function bakeEnv() { const keep = sky.parent; envScene.add(envSky); envGround.material.color.copy(cHor).lerp(cA.setHex(0x9a8f80), 0.6).multiplyScalar(0.34); const kt = skyU.top.value.clone(), kh = skyU.hor.value.clone(), gy = v => { const l = v.r * 0.25 + v.g * 0.65 + v.b * 0.1; v.lerp(cA.setRGB(l * 1.04, l, l * 0.95), 0.62); }; gy(skyU.top.value); gy(skyU.hor.value); const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; skyU.ibl.value = 1; const rt = pmrem.fromScene(envScene, 0.02, 1, 6000); skyU.ibl.value = 0; renderer.toneMapping = tm; if (envRT) envRT.dispose(); envRT = rt; scene.environment = rt.texture; skyU.top.value.copy(kt); skyU.hor.value.copy(kh); }
  // 周りの町の映りこみと照り返し（「ふつう」と「きれい」）
  let eye = 1, shade = 0, shadeTo = 0, shadeT = 0; const kT = new THREE.Color(), kH = new THREE.Color();
  const probe = new Probe(renderer, scene, () => [bears[0].group, bears[1].group, rain, npcs.crowd.group, traffic.group, clutter.group, motes.group, beam, ring], on => { skyU.ibl.value = on ? 1 : 0; if (on) { kT.copy(skyU.top.value); kH.copy(skyU.hor.value); grayOut(skyU.top.value); grayOut(skyU.hor.value); } else { skyU.top.value.copy(kT); skyU.hor.value.copy(kH); } });
  const grayOut = v => { const l = v.r * 0.25 + v.g * 0.65 + v.b * 0.1; v.lerp(cA.setRGB(l * 1.02, l, l * 0.98), 0.35); };
  function updateSky(dt, now) {
    const a = (G.time - 6) / 12 * Math.PI, el = Math.sin(a);
    sunDir.set(Math.cos(a) * 0.9, el * 0.86, 0.42).normalize();
    night = sstep(0.1, -0.16, el); const dusk = 1 - sstep(0.02, 0.58, Math.abs(el)), wet = G.weather === 'rain' || G.weather === 'snow' ? 1 : G.weather === 'cloud' ? 0.6 : 0, k2 = now ? 1 : Math.min(1, dt * 0.35);
    env.wet.value += ((G.weather === 'rain' ? 1 : G.weather === 'snow' ? 0.35 : 0) - env.wet.value) * (now ? 1 : Math.min(1, dt * 0.12)); env.time.value = time;
    skyU.cloud.value += ((G.weather === 'clear' ? 0.28 : G.weather === 'cloud' ? 0.78 : 1) - skyU.cloud.value) * k2;
    const gray = clamp((skyU.cloud.value - 0.3) / 0.7, 0, 1);
    cTop.setHex(SKY.dayT).lerp(cA.setHex(SKY.duskT), dusk).lerp(cA.setHex(SKY.grayT), gray * 0.8 * (1 - night)).lerp(cA.setHex(SKY.nightT), night);
    cHor.setHex(SKY.dayH).lerp(cA.setHex(SKY.duskH), dusk * (1 - gray * 0.7)).lerp(cA.setHex(SKY.grayH), gray * 0.8 * (1 - night)).lerp(cA.setHex(SKY.nightH), night);
    skyU.top.value.copy(cTop); skyU.hor.value.copy(cHor); env.skyTop.value.copy(cTop); env.skyHor.value.copy(cHor); skyU.sunDir.value.copy(sunDir); env.sun.value.copy(sunDir); env.sunC.value.copy(skyU.sunCol.value); skyU.night.value = night; skyU.time.value = time; skyU.rot.value = 0.594 - Math.atan2(sunDir.x, -sunDir.z) / 6.28319 + time * 0.00004;
    skyU.hr.value = 0.5 - Math.atan2(sunDir.x, -sunDir.z) / 6.28319; { const d = 1 - night, g = sstep(0.35, 0.9, gray); skyU.hw.value.set(d * (1 - g) * (1 - dusk), d * (1 - g) * dusk, d * g, night); }
    skyU.sunCol.value.setHex(0xfff2d8).lerp(cA.setHex(0xff8a4a), dusk).multiplyScalar((1 - night) * (1 - gray * 0.85));
    scene.fog.color.copy(cHor); scene.fog.near = lerp(110, 40, gray * wet); scene.fog.far = lerp(1050, 560, gray) * (G.quality === 'low' && G.lite ? 0.6 : 1); const sg = story && story.stage; if (sg) { if (sg.tint) { cHor.lerp(cA.setHex(sg.tint), 0.5).multiplyScalar(0.75); cTop.lerp(cA.setHex(0x3a0d06), 0.75); skyU.top.value.copy(cTop); skyU.hor.value.copy(cHor); } scene.fog.color.copy(cHor); if (sg.metro) scene.fog.color.setHex(0x15140f); if (sg.room) scene.fog.color.setHex(sg.room.fog); scene.fog.near = sg.fog[0]; scene.fog.far = sg.fog[1]; } const under = !!(sg && (sg.metro || sg.room)), room = sg && sg.room;
    const dayL = clamp(el * 4.5, 0, 1), lm = clamp(G.lum ?? 0.5, 0, 1), dark = 1 + lm * 3.2; // dark: 夜に目が慣れたときの、月と空の明るさ
    // 日かげに入ったか（くまから太陽の方へ、建物をたどる）。入ったら、目が慣れるように少しずつ明るくする
    shadeT -= dt; if (shadeT <= 0 || now) { shadeT = 0.22; const p = player.pos, y = p.y + 0.6, h = Math.hypot(sunDir.x, sunDir.z), R = Math.min(110, 90 / Math.max(0.12, sunDir.y)) * h, q = R / h; shadeTo = night > 0.5 || under || (sg && sg.metro) ? 0 : rayBlock(p.x, y, p.z, p.x + sunDir.x * q, y + Math.max(0.12, sunDir.y) * q, p.z + sunDir.z * q) < 1 ? 1 : 0; } shade += (shadeTo - shade) * (now ? 1 : Math.min(1, dt * 1.6));
    const sh = shade * (1 - night) * lm * 2;
    sun.color.setHex(0xfff0dd).lerp(cA.setHex(0xff9048), dusk); sun.intensity = under ? 0 : dayL * 5.4 * (1 - gray * 0.85) + night * 0.25 * dark;
    if (night > 0.5) { sun.color.setHex(0x9ab4e8); }
    hemi.color.copy(cTop).lerp(cB.setHex(0xfff6ea), 0.72); hemi.groundColor.setHex(0x8a7a60).lerp(cA.setHex(0x2a2c38), night); hemi.intensity = lerp(0.42 + sh * 0.12, (story && story.stage ? 0.95 : 0.55) * dark, night); if (under) { hemi.color.setHex(0xfff4e2); hemi.groundColor.setHex(0x9a917f); hemi.intensity = 2.1; if (room) { hemi.color.setHex(room.hemi); hemi.groundColor.setHex(room.ground); hemi.intensity = room.k * (0.75 + lm * 0.9); } } trainMats().inside.value = under ? 1 : 0; metro.night(night); updateLamps(dt, under ? 1 : night);
    const px = player.camTarget.x, pz = player.camTarget.z, py = player.camTarget.y;
    if (night > 0.5) shD.set(0.36, 0.88, 0.3); else shD.set(sunDir.x, Math.max(0.12, sunDir.y), sunDir.z);
    // 影の中心は、見ている方へ少しずらす
    { const d = Math.min(9, player.camCur * 1.6 + 2.5), y = Math.atan2(px - camera.position.x, pz - camera.position.z); shC.set(px + Math.sin(y) * d * 0.7, py, pz + Math.cos(y) * d * 0.7); } sunL.place(shD, shC, dt, now);
    lamp.intensity = room ? room.lamp * 0.42 * (sg.flame ? sg.flame[3] : 1) : under ? 0 : night * 14; if (room && sg.flame) lamp.position.set(sg.flame[0], sg.flame[1], sg.flame[2]); else lamp.position.set(px, py + 2.6, pz);
    scene.environmentIntensity = under ? 0.12 : lerp((env.probe.value ? 1.15 : 1.1) * (1 + sh * 0.3), (env.probe.value ? 0.72 : 0.5) * dark, night); envT -= dt; if (post && G.quality !== 'low' && playing) { env.probe.value = 1; probe.size(G.quality === 'high' ? 256 : 128); if (!dbg.mute || now) scene.environment = probe.update(dt, px, py + 1.5, pz, now, G.quality === 'high'); envT = 0; } else { env.probe.value = 0; if (envT <= 0 || now) { envT = 12; bakeEnv(); } }
    if (env.probe.value && probe.lum && !under && night > 0) scene.environmentIntensity = lerp(scene.environmentIntensity, Math.min(scene.environmentIntensity, 0.15 / probe.lum), night); // 夜の明るい店先で、照り返しがふくらんで白く飛ばないように
    { const e = env.probe.value && probe.lum && !under ? lerp(clamp(Math.pow(0.14 / probe.lum, 0.5), 0.85, 1.35), clamp(Math.pow(0.12 / probe.lum, 0.5), 0.66, 1), night) : 1; eye += (e - eye) * (now ? 1 : Math.min(1, dt * 1.2)); renderer.toneMappingExposure = lerp(0.94 * (1 + sh * 0.12), under ? 0.92 : 0.86 + lm * 0.62, night) * eye; }
    world.setNight(night, G.time); traffic.night = night;
    for (const m of landmarks.nightMats) m.emissiveIntensity = night * (m.userData.nightBoost || 1);
    if (post) { post.grade.mood(dusk, night, gray, G.grade ?? 1); post.motion.k = (G.blur ?? 1) ? 1 : 0; post.lamps(lampPool, under ? 0 : night * (0.0011 + 0.0022 * env.wet.value)); if (!dbg.mute || now) sunGI.update(dt, shD, player.camTarget, G.quality !== 'low' && playing && !sg); }
    motes.update({ cam: camera.position, p: player.pos, t: time, dt, sun: sunDir, col: cB.copy(sun.color).multiplyScalar(sun.intensity * 0.32 * (1 - night) * (1 - shade)), amb: cA.copy(cHor).multiplyScalar(lerp(0.42, 0.5, night)), wet: G.weather === 'rain' ? env.wet.value : 0, shade: Math.max(shade, night), H: renderer.domElement.height, off: !!sg, q: G.quality, cars: traffic.driven ? [traffic.driven, ...traffic.cars] : traffic.cars });
    if (post) { post.bloom.strength = lerp(0.1, 0.36, night); post.sun(sunDir, skyU.sunCol.value, 1); const S = post.scene; S.high = G.quality === 'high'; S.shadow = night > 0.5 || under ? null : sunL.far.shadow; S.wet = under ? 1 : env.wet.value; S.haze.value = (1 + dusk * 0.9) * (1 + wet * 0.5); post.dof(story.cam && tk > 0.3 ? (tk - 0.3) / 0.7 : 0, story.cam ? Math.hypot(camera.position.x - story.cam.tx, camera.position.y - story.cam.ty, camera.position.z - story.cam.tz) : 2); }
    rain.visible = !under && rainU.a.value > 0.01; rainU.a.value += ((G.weather === 'rain' ? 0.5 : G.weather === 'snow' ? 0.9 : 0) - rainU.a.value) * (now ? 1 : Math.min(1, dt * 0.5)); rainU.snow.value = G.weather === 'snow' ? 1 : 0; rainU.t.value = time; rainU.cam.value.copy(camera.position);
    Bear.setWind(Math.sin(time * 0.7) * 0.004 * (1 + wet * 2), Math.cos(time * 0.5) * 0.003 * (1 + wet * 2));
  }
  function tick(dt) {
    G.time += dt / 75 * G.flow; if (G.time >= 24) { G.time -= 24; G.day++; }
    if (!G.wLock) G.wT -= dt; if (G.wT <= 0) { G.wT = 200 + Math.random() * 320; const r = Math.random(); const w = r < 0.55 ? 'clear' : r < 0.82 ? 'cloud' : 'rain'; if (w !== G.weather) { G.weather = w; if (playing) ui.toast('', w === 'rain' ? '雨がふってきた。' : w === 'cloud' ? 'くもってきた。' : '晴れてきた。', '', 3000); } }
  }

  // ───── くまの交代・乗り降り ─────
  const active = () => bears[G.active], other = () => bears[1 - G.active];
  function swap() {
    if (player.mode !== 'walk') return; if (net.go) { ui.toast('', '通信中です。くまの交代は「ふたりで遊ぶ」の画面で。', '', 2600); return; }
    const p = player.pos, ox = p.x, oz = p.z, oy = p.y, oyaw = player.yaw;
    player.pos.set(mate.x, mate.y, mate.z); player.yaw = mate.yaw; player.vel.set(0, 0, 0); mate.x = ox; mate.z = oz; mate.y = oy; mate.yaw = oyaw;
    G.active = 1 - G.active; player.power = G.active === 0 ? 1.7 : 1; Sound.ui('select'); Sound.bearVoice('happy'); ui.toast(G.names[G.active], G.active === 0 ? 'ちからもち。重い物も動かせる。' : 'くまセンス。{KeyR} でまわりをしらべられる。', '', 2600);
  }
  function eat(key) {
    const f = FOODS[key]; if (G.coins < f[1]) { Sound.ui('error'); ui.toast('', 'お金がたりない…', 'warn'); return; }
    G.coins -= f[1]; G.energy = Math.min(100, G.energy + f[2]); G.foods[key] = (G.foods[key] || 0) + 1; active().eat(); other().eat(); Sound.eat(); Sound.ui('coin');
    ui.toast(f[0] + 'を食べた', f[3], 'get'); setTimeout(() => Sound.bearVoice('happy'), 900);
    if (STORY[G.story] && STORY[G.story].type === 'eat') advance();
  }
  function advance() { G.story++; G.coins += 300; Sound.ui('questdone'); ui.toast('すじ道をひとつ進んだ', 'ごほうび 300 円', 'get'); setTarget(); ui.quest(); save(); }
  function setTarget() {
    const q = STORY[G.story]; target = null; const ct = story.target(); if (G.cur) { target = ct; ui.target = ct; return; }
    if (q && q.type === 'read') { const b = boards.find(b => b.id === q.id); if (b) target = { x: b.x, z: b.z }; }
    else if (q && q.type === 'ride') { const s = world.stations.find(s => s.st.id === q.id); if (s) target = { x: s.x, z: s.z }; }
    ui.target = target;
  }
  function readBoard(b) {
    const firstTime = !G.codex[b.id]; G.codex[b.id] = 1; if (firstTime) net.found(b.id); Sound.ui('discover'); ui.showEntry(b.id);
    if (firstTime) { G.coins += 100; G.nuis = Math.max(0, G.nuis - 20); }
    const q = STORY[G.story]; if (q && q.type === 'read' && q.id === b.id) advance(); else save();
  }
  function stationDirs(s) {
    const l = s.line, st = l.stations.slice().sort((a, b) => a.s - b.s), i = st.indexOf(s.st), n = st.length, out = [];
    for (const dir of [1, -1]) { const a = l.closed ? st[(i + dir + n) % n] : st[i + dir], b = l.closed ? st[(i + dir * 2 + n * 2) % n] : st[i + dir * 2]; if (!a) continue; out.push({ dir, label: a.name + (b ? '・' + b.name : '') + ' 方面', next: a.name }); }
    return out;
  }
  function startRide(t) { if (moves.on) return; const s = board && board.s; board = null; if (!s) { doRide(t); return; } const a = Math.atan2(s.px - s.x, s.pz - s.z); moves.door_(s.x, s.z, a, () => doRide(t), 'beep'); }
  function doRide(t) {
    ui.fade(true); board = null;
    setTimeout(() => { if (player.vehicle) return; player.mode = 'train'; traffic.riding = t; ride.exit = false; ride.lx = 0.1; ride.lz = 0.6; ride.car = Math.floor(t.cars / 2); ride.yaw = null; ride.out = false; boardRiders(); player.camDist = 2.4; player.camPitch = 0.12; ui.fade(false); G.stats.ride++; Sound.ui('select'); }, 380);
  }
  const RK = ['office', 'office', 'casual', 'student', 'elder', 'fancy', 'casual', 'tourist'];
  function boardRiders() { // 同じ車両に乗りあわせた人たち
    dropRiders(); const t = traffic.riding, R = t.R, Z = seatZ(R), hw = R.W / 2, n = npcs.max < 80 ? 7 : 15, used = new Set(), cars = [0, 0, 0, 1, -1]; for (let i = 0; i < n; i++) { const q = Math.random() < 0.5 ? -1 : 1, car = clamp(ride.car + cars[i % 5], 0, t.cars - 1), sit = i % 4 > 0; let lx, lz, fix; if (sit) { const b = Math.floor(Math.random() * Z.length), k = car + ':' + q + b; if (used.has(k)) continue; used.add(k); lx = q * (hw - 0.4); lz = Z[b]; fix = -q * Math.PI / 2; } else { lx = q * 0.55; lz = (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 5); fix = q * Math.PI / 2; }
      const m = npcs.cast(RK[Math.floor(Math.random() * RK.length)], player.pos.x, player.pos.y, player.pos.z, Math.floor(Math.random() * 1e6)); if (!m) continue; m.rider = true; m.sit = sit ? 1 : 0; m.loc = [lx, lz, fix, car]; ride.ppl.push(m); }
  }
  function dropRiders() { for (const n of ride.ppl) npcs.kill(n); ride.ppl.length = 0; }
  function alight(t) {
    const s = world.stations.find(s => s.line === t.line && s.st === t.at); if (!s) return;
    ui.fade(true);
    setTimeout(() => {
      traffic.riding = null; dropRiders(); player.mode = 'walk'; player.place(s.x, s.z, player.camYaw); mate.x = s.x + 0.8; mate.z = s.z + 0.5; mate.y = groundY(mate.x, mate.z); for (const b of bears) b.group.visible = true; player.camDist = CAM_D; player.camPitch = 0.22; ui.fade(false); ui.ride(null);
      const key = s.line.id + ':' + s.st.id; if (!G.stamps[key]) { G.stamps[key] = 1; Sound.ui('stamp'); ui.toast('駅のスタンプ: ' + s.st.name, s.line.name + '　' + Object.keys(G.stamps).length + ' 駅目', 'get'); }
      const q = STORY[G.story]; if (q && q.type === 'ride' && q.id === s.st.id) advance(); else save();
    }, 380);
  }
  // ───── セーブとよみこみ ─────
  /** いまいる所を、記録用にまとめる。乗り物の中なら、その場所か近くの駅 */
  EXTRA.f = () => {
    const st = story.stage, p = player.pos; if (playing && !st) { if (player.mode === 'train') { let b = null, bd = 1e18; for (const s of world.stations) { const d = (s.x - p.x) ** 2 + (s.z - p.z) ** 2; if (d < bd) { bd = d; b = s; } } if (b) G.pos = { x: b.x, z: b.z, yaw: player.yaw }; } else if (onBoat()) { const q = boats.land || freeSpot(p.x, p.z); G.pos = { x: q.x, z: q.z, yaw: player.yaw }; } else G.pos = { x: p.x, z: p.z, yaw: player.yaw }; }
    return { pos: (G.back || G).pos, inn: playing ? st && !st.metro ? 1 : 0 : G.inn, m: playing ? { at: Date.now(), where: st ? st.o.label : $('pname').textContent } : (readSlot(0) || {}).m };
  };
  /** 画面の小さな写真 */
  function photo() { try { render(); const c = document.createElement('canvas'); c.width = 224; c.height = 126; const g = c.getContext('2d'), a = canvas.width / canvas.height, w = a > 16 / 9 ? canvas.height * 16 / 9 : canvas.width, h = w * 9 / 16; g.drawImage(canvas, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h, 0, 0, 224, 126); return c.toDataURL('image/jpeg', 0.72); } catch (e) { return null; } }
  function openSaves() { const img = photo(); ui.saves('play', { make: () => { const d = saveData(); d.m.img = img; return d; }, load: loadGame }); }
  function loadGame(d) {
    passOut(); moves.cancel(); if (story.talking) story.hush(); if (onBoat()) landAt(boats.land || freeSpot(player.pos.x, player.pos.z)); if (player.mode === 'drive') exitVehicle();
    if (player.mode === 'train') { traffic.riding = null; dropRiders(); player.mode = 'walk'; for (const b of bears) b.group.visible = true; ui.ride(null); }
    if (story.stage) { story.clear(); story.h.leave(); } for (const k of [...story.casts.keys()]) story.drop(k);
    const keep = { quality: G.quality, lite: G.lite, smooth: G.smooth, vol: G.vol, lum: G.lum, grade: G.grade, blur: G.blur }; freshGame(); applyData(JSON.parse(JSON.stringify(d))); Object.assign(G, keep); G.back = null; board = null; punchT = -1; player.sit = false; sitOn = null;
    const q = G.pos || spawn; player.place(q.x, q.z, q.yaw || 0); mate.x = player.pos.x + 0.5; mate.z = player.pos.z + 0.2; mate.y = groundY(mate.x, mate.z); world.update(player.pos.x, player.pos.z, 60); $('n1').value = G.names[0]; $('n2').value = G.names[1]; begin(true); updateSky(0.05, true);
  }
  // ───── 船 ─────
  const onBoat = () => player.mode === 'drive' && player.vehicle && player.vehicle.T.kind === 'boat';
  function boardBoat(v, from) { boats.enter(v, from); player.vehicle = v; player.mode = 'drive'; view.boat = true; view.ceil = boats.ceil; input.drv = 'boat'; ui.keysHint(); player.sit = false; player.camDist = v.T.cam; player.camYaw = v.yaw + dc.yaw; player.camPitch = 0.3; dcStart(v); player.snapCam = true; ui.toast(v.T.jp + 'にのった', input.device === 'pad' ? '{KeyW}: すすむ　{KeyS}: バック　左スティック: かじ　{KeyE}: 岸に上がる' : input.device === 'touch' ? '左のスティックでかじ。右のボタンですすむ・もどる。' : '{KeyW} {KeyS}: すすむ・もどる　{KeyA} {KeyD}: かじ　{KeyE}: 岸に上がる', '', 4200); }
  function callBoat() { const p = player.pos, from = { x: p.x, z: p.z }, v = boats.call(p.x, p.z); if (!v) { ui.toast('', 'ここには船をつけられない。もう少し広い水辺へ行ってみよう。', '', 2600); return; } ui.fade(true); setTimeout(() => { ui.fade(false); if (player.mode === 'walk' && !story.stage) moves.boardBoat(v, from, () => boardBoat(v, from)); }, 380); }
  function offBoat() { const q = boats.bank(); if (!q) { ui.toast('', '岸が遠い。もっと岸に近づけてからおりよう。', '', 2600); return false; } const v = player.vehicle; landAt(q); player.snapCam = false; if (!moves.offBoat(v, { x: q.x, y: q.y, z: q.z }, { x: mate.x, y: mate.y, z: mate.z })) player.snapCam = true; return true; }
  function landAt(q) { const v = boats.exit(); view.boat = false; view.ceil = null; input.drv = false; player.vehicle = null; player.mode = 'walk'; player.pos.set(q.x, q.y, q.z); player.vel.set(0, 0, 0); if (v) player.yaw = player.camYaw = Math.atan2(v.x - q.x, v.z - q.z); const m = freeSpot(q.x + 0.5, q.z + 0.4, 0.2); mate.x = m.x; mate.z = m.z; mate.y = m.y; player.camDist = CAM_D; player.snapCam = true; ui.keysHint(); }
  // ───── 開発者モード: 好きな場所へとぶ ─────
  /** 乗りものからおりて、歩ける状態にもどす */
  /** 相手の車に、いっしょに乗る・おりる */
  function passIn(v) { if (moves.on) return; player.sit = false; sitOn = null; player.mode = 'pass'; player.vehicle = v; player.vel.set(0, 0, 0); setView(v); Sound.impact('metal', 0.3, v.x, v.y + 0.8, v.z, 1); ui.toast('', '{KeyE}: おりる（車がとまっているとき）', '', 3200); }
  function passOut() { if (player.mode !== 'pass') return; const v = player.vehicle, s = Math.sin(v.yaw), c = Math.cos(v.yaw), w = v.T.W / 2 + 0.55; player.vehicle = null; player.mode = 'walk'; const a = v.x - c * w, b = v.z + s * w, q = freeSpot(a, b, 0.2); player.pos.set(q.x, q.y, q.z); player.vel.set(0, 0, 0); player.camDist = CAM_D; player.snapCam = true; }
  function getOff() { passOut(); moves.cancel(); if (story.talking) story.hush(); if (onBoat()) landAt(boats.land || freeSpot(player.pos.x, player.pos.z)); else if (player.mode === 'drive') exitVehicle(); if (player.mode === 'train') { traffic.riding = null; dropRiders(); player.mode = 'walk'; for (const b of bears) b.group.visible = true; ui.ride(null); player.camDist = CAM_D; } board = null; punchT = -1; player.sit = false; sitOn = null; }
  function warp(x, z, name, stand) {
    if (story.stage) { ui.toast('', story.stage.shop ? '店を出てから、えらぼう。' : '昔の町や地下鉄の駅を出てから、えらぼう。', '', 2600); return; } if (story.busy) return;
    x = clamp(x, WORLD.minX + 40, WORLD.maxX - 40); z = clamp(z, WORLD.minZ + 40, WORLD.maxZ - 40); ui.fade(true); const jump = ++warpN;
    setTimeout(() => {
      getOff(); const v = !stand && isWater(x, z) ? boats.call(x, z, 40) : null; if (v) player.pos.set(v.x, v.y, v.z); else player.place(x, z, player.yaw); player.vel.set(0, 0, 0); const p = player.pos; if (stand && !v) { const a = Math.atan2(x - p.x, z - p.z); if (Math.hypot(x - p.x, z - p.z) > 3) player.yaw = player.camYaw = a; }
      mate.x = p.x + 0.6; mate.z = p.z + 0.4; { const m = freeSpot(mate.x, mate.z, 0.2); mate.x = m.x; mate.z = m.z; mate.y = m.y; } if (v) boardBoat(v, null); first = true; let n = 0;
      const go = () => { if (jump !== warpN) return; world.update(p.x, p.z, 45); if (++n < 80 && !world.ready(p.x, p.z)) { setTimeout(go, 16); return; } if (player.mode === 'walk') { const f = freeSpot(p.x, p.z, 0.6); if (Math.hypot(f.x - p.x, f.z - p.z) > 0.3) { player.pos.set(f.x, f.y, f.z); } else p.y = f.y; mate.x = p.x + 0.5; mate.z = p.z + 0.3; mate.y = p.y; } player.snapCam = true; ui.fade(false); if (name) ui.toast(name, 'ここへとんできました。', '', 2600); save(); }; go();
    }, 380);
  }
  let warpN = 0;
  function setMain(i) { if (i === G.active) return; if (net.go) { ui.toast('', '通信中です。くまの交代は「ふたりで遊ぶ」の画面で。', '', 2600); return; } G.active = i; player.power = i === 0 ? 1.7 : 1; Sound.ui('select'); }
  function travel(s) { if (story.stage && story.stage.shop) { ui.toast('', '店を出てから、えらぼう。', '', 2200); return; } if (player.mode !== 'walk' || story.stage) return; ui.fade(true); setTimeout(() => { player.place(s.x, s.z, player.yaw); mate.x = s.x + 0.8; mate.z = s.z + 0.5; mate.y = groundY(mate.x, mate.z); world.update(s.x, s.z, 30); ui.fade(false); }, 380); }
  const noStage = f => () => { if (story.stage) { ui.close(); ui.toast('', story.stage.shop ? '店の中では、つかえない。外へ出よう。' : '昔の町や地下鉄の駅では、つかえない。', '', 2200); } else f(); };
  function openHub() { ui.hub({ net, map: () => { if (story.stage && !story.stage.metro) noStage()(); else ui.map(mapState()); }, bag: () => ui.bag(bagEat), warp: noStage(() => ui.warp(warp)), garage: openGarage, skyPanel: noStage(() => ui.sky(skyH)), saves: () => { ui.close(); openSaves(); } }); }
  const openGarage = noStage(() => { if (player.mode !== 'walk') { ui.close(); ui.toast('', '乗りものをおりてから、よべます。', '', 2200); return; } ui.garage(garage.cars().map(c => [c, VEH[c.t].jp, '#' + VEH[c.t].tint[c.c % VEH[c.t].tint.length].toString(16).padStart(6, '0'), c.t === 'bicycle' ? '' : 'ガソリン ' + Math.round((c.f ?? 1) * 100) + '%']), k => callCar(k)); });
  /** もち歩きのおやつ */
  /** 買っておいた品を食べる */
  function bagEat(q) { const b = bagItem(q); if (!b || !b.eat) return; if (--q.n < 1) G.bag.splice(G.bag.indexOf(q), 1); G.energy = Math.min(100, G.energy + b.eat); active().eat(); other().eat(); Sound.eat(); ui.toast(b.name + 'を食べた', q.s, 'get', 2600); save(); }
  function snack() { const have = G.bag.find(q => { const b = bagItem(q); return b && b.eat; }); if (have && G.energy < 99) { bagEat(have); return; } if (G.energy >= 99) { ui.toast('', 'おなかは、いっぱい。', '', 1600); return; } if (G.coins < 150) { Sound.ui('error'); ui.toast('', 'お金がたりない…', 'warn'); return; } G.coins -= 150; G.energy = Math.min(100, G.energy + 25); active().eat(); Sound.eat(); ui.toast('おにぎりを食べた', '150 円。げんきが出た。', 'get', 2200); }
  function callCar(type) { const L = garage.cars(), rec = typeof type === 'object' ? type : type ? L.find(c => c.t === type) || { t: type, c: 0, f: 1 } : L[G.car] || L[0], v = garage.call(rec); if (v) { Sound.horn(v.x, v.y + 1, v.z, 'car'); const d = Math.hypot(v.x - player.pos.x, v.z - player.pos.z); ui.toast(v.T.jp + 'をよんだ', `${Math.round(d)}m 先の道ばたに来ました。`, '', 3000); } else ui.toast('', 'このあたりには車をとめる道がない。', '', 2200); return v; }
  function enterVehicle(v) { traffic.enter(v); player.vehicle = v; player.mode = 'drive'; input.drv = true; ui.keysHint(); player.sit = false; setView(v); ui.toast(v.T.jp + 'にのった', input.device === 'pad' ? '{KeyW}: アクセル　{KeyS}: ブレーキ　左スティック: まがる　{KeyE}: おりる' : input.device === 'touch' ? '左のスティックでまがる。右のボタンですすむ・とまる。' : '{KeyW} {KeyS}: すすむ・とまる　{KeyA} {KeyD}: まがる　{KeyE}: おりる', '', 3200); }
  /** おりる（動きつき）。壁ぎわなら、空いているほうのドアから */
  function stepOut() { if (onBoat()) { offBoat(); return; } const v = player.vehicle; if (Math.abs(v.v) > 1.5) { ui.toast('', 'とまってから、おりよう。', '', 1800); return; } const seat = [0, 1].map(k => { const q = seatOf(v, k); return [q.x, q.y, q.z]; }), bike = v.T.kind === 'bike'; let A = moves.beside(v, bike ? 1 : -1), B = moves.beside(v, bike ? -1 : 1); exitVehicle(); if (!A.ok && !B.ok) { const p = player.pos; player.place(p.x, p.z, v.yaw); mate.x = p.x + 0.4; mate.z = p.z; mate.y = p.y; return; } if (!A.ok) A = B; else if (bike || !B.ok) B = A; moves.off(v, seat, [A, B], null); }
  const _sv = [{}, {}], _se = new THREE.Euler(), _sp = new THREE.Vector3();
  /** 運転席と、となりの席（世界の位置） */
  function seatOf(v, k) {
    const T = v.T, sy = Math.sin(v.yaw), cy = Math.cos(v.yaw), car = T.kind === 'car', C = car ? layout(T) : null, top = car ? C.sy : T.seat[1]; // 小さいので、外が見える高さのクッションにすわる。運転席は、ハンドルにとどく所まで前へ出す
    const sx = car ? C.sx * (k ? 1 : -1) : 0, sz = (!car ? T.seat[2] : k ? C.old : C.sz) - (k && !car ? 0.3 : 0), o = _sv[k]; if (car) { _se.set(v.pitch || 0, v.yaw, v.roll || 0, 'YXZ'); _sp.set(sx, top, sz).applyEuler(_se); o.x = v.x + _sp.x; o.y = v.y + _sp.y; o.z = v.z + _sp.z; return o; } o.x = v.x + cy * sx + sy * sz; o.y = v.y + top + (k ? 0.03 : 0); o.z = v.z - sy * sx + cy * sz; return o;
  }
  // ───── いす・ベンチにすわる ─────
  const _sq = new THREE.Vector3(); let seatT = 0; // 顔が見えるほうへ、カメラをゆっくり回す残り時間
  /** すわる所: i ひき目の、面の上の点。s は小物（ベンチ・丸いす）か、名所のベンチ */
  function seatSpot(s, i, out = {}) {
    let yaw = s.yaw, y = s.y, prop = !!s.t, wide = !prop || s.type === 'bench'; if (prop) { _sq.set(0, 0, 1).applyQuaternion(s.q); yaw = Math.atan2(_sq.x, _sq.z); y = s.y + (wide ? 0.035 : 0.23); }
    const lx = wide ? (i ? 1 : -1) * 0.25 * (s.side || 1) : 0, lz = wide ? prop ? -0.10 : -0.05 : 0, c = Math.cos(yaw), n = Math.sin(yaw); out.x = s.x + lx * c + lz * n; out.y = y; out.z = s.z - lx * n + lz * c; out.yaw = yaw; out.fx = n; out.fz = c; out.wide = wide; return out;
  }
  const clearAt = (x, z, y, own) => !isWater(x, z) && !(collidersNear(x, z) || []).some(c => c !== own && c.y1 > y + 0.35 && c.y0 < y + 0.5 && pushOut(c, x, z, 0.12, _fp));
  /** 前へ回り、うしろを向いて、よいしょと、とび乗ってすわる。つれも、となりへ */
  function sitDown(s) {
    if (moves.on) return; if (s.t && (s.dead || _sq.set(0, 1, 0).applyQuaternion(s.q).y < 0.9)) { ui.toast('', 'たおれていて、すわれない。', '', 1800); return; }
    const p = player.pos, q = seatSpot(s, 0), wide = q.wide, loc = o => { const dx = o.x - s.x, dz = o.z - s.z; return [dx * q.fz - dz * q.fx, dx * q.fx + dz * q.fz]; }, wld = (x, z) => [s.x + x * q.fz + z * q.fx, p.y, s.z - x * q.fx + z * q.fz]; if (wide) s.side = loc(p)[0] > 0 ? -1 : 1;
    const own = s.col || null, tr = [0, 1].map(i => {
      const o = i ? mate : p, L = [], S = seatSpot(s, i), lie = i && !wide, h = wide ? 0.27 : 0.17, a = loc(o), sx = wide ? (i ? 1 : -1) * 0.25 * s.side : 0, f = lie ? [0.42, 0.12] : [sx, h + 0.24]; let front = wld(...f); const ok = clearAt(front[0], front[2], p.y, own);
      if (i && wide) L.push({ k: 'stay', d: 0.35 }); if (ok) { const e = wide ? 1.08 : 0.42; if (a[1] < h && Math.abs(a[0]) < e) { const b = a[0] > 0 ? e : -e; L.push({ k: 'walk', to: wld(b, a[1]), v: 2, max: 0.7 }); a[0] = b; } if (a[1] < h) L.push({ k: 'walk', to: wld(a[0], f[1]), v: 2, max: 0.8 }); L.push({ k: 'walk', to: front, v: 1.8, max: 1.2 }); }
      L.push({ k: 'stay', d: 0.34 + i * 0.16, yaw: S.yaw }); if (lie) { L.push({ k: 'stay', d: 0.5, yaw: S.yaw, sit: 1, flat: 1 }); return L; }
      const to = () => { const r = seatSpot(s, i); return [r.x, r.y, r.z]; }; L.push({ k: 'hop', d: 0.62, to, yaw: S.yaw, arc: 0.13, sit: 1, done: () => { Sound.impact('plush', 0.18, S.x, S.y, S.z, 0.4); Sound.impact(s.t ? s.t.mat : 'wood', 0.08, S.x, S.y, S.z, 0.8); (i ? other() : active()).land(4); } }, { k: 'stay', d: 0.3, to, yaw: S.yaw, sit: 1 }); return L;
    });
    moves.start(tr, () => { player.sit = true; sitOn = s; seatT = 1.2; const r = seatSpot(s, 0); player.yaw = r.yaw; mate.yaw = r.yaw; Sound.bearVoice('yawn'); });
  }
  /** 前へ、ぴょんとおりる */
  function standUp() {
    if (!sitOn) { player.sit = false; return; } const s = sitOn, y0 = [0, 1].map(i => seatSpot(s, i)), gy = floorAt(s.x + y0[0].fx * 0.55, s.z + y0[0].fz * 0.55, y0[0].y - 0.35, 0.3); sitOn = null; player.sit = false;
    moves.start([0, 1].map(i => { const S = y0[i], o = i ? mate : player.pos; if (i && !S.wide) return [{ k: 'stay', d: 0.3, yaw: S.yaw }]; let x = o.x + S.fx * (S.wide ? 0.5 : 0.38), z = o.z + S.fz * (S.wide ? 0.5 : 0.38); if (!clearAt(x, z, gy, s.col)) { const f = freeSpot(x, z, 0.2); x = f.x; z = f.z; } return [{ k: 'stay', d: 0.12 + i * 0.14, sit: 1, yaw: S.yaw }, { k: 'hop', d: 0.5, to: [x, floorAt(x, z, gy, 0.3), z], yaw: S.yaw, arc: 0.12, done: () => Sound.step(player.surface || 'asphalt', 0.4) }]; }), null);
  }
  function onSeat(dt) {
    const s = sitOn, p = player.pos; if (seatT > 0) { seatT -= dt; let d = player.yaw + Math.PI - 0.7 - player.camYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); player.camYaw += d * Math.min(1, dt * 4); }
    player.update(dt, {}, true); if (s.t && (s.dead || _sq.set(0, 1, 0).applyQuaternion(s.q).y < 0.8)) { sitOn = null; player.sit = false; return; }
    for (let i = 0; i < 2; i++) { const r = seatSpot(s, i), o = i ? mate : p; if (i && !r.wide) continue; o.x = r.x; o.y = r.y; o.z = r.z; o.yaw = r.yaw; if (!i) player.yaw = r.yaw; } mate.vx = mate.vz = mate.speed = 0; player.vel.set(0, 0, 0); player.speed = 0; player.moving = false; player.ground = true;
    G.energy = Math.min(100, G.energy + dt * 0.5); if (!story.talking && !story.busy) { const [x, z] = input.move(); if (Math.hypot(x, z) > 0.4 || input.hit('Space')) standUp(); }
  }
  function exitVehicle() { if (onBoat()) { offBoat(); return; } const v = traffic.exit(); if (!v) return; player.vehicle = null; player.mode = 'walk'; const sy = Math.sin(v.yaw), cy = Math.cos(v.yaw), w = (v.T.W / 2 + 0.6) * (v.T.kind === 'bike' ? 1 : -1); player.pos.set(v.x + cy * w, v.y, v.z - sy * w); player.vel.set(0, 0, 0); player.yaw = v.yaw; mate.x = v.x - cy * w; mate.z = v.z + sy * w; mate.y = groundY(mate.x, mate.z); player.camDist = CAM_D; }

  // ───── しらべる・さわる ─────
  let cand = null;
  function scan() {
    const p = player.pos; cand = null; ring.visible = false;
    if (player.mode === 'train' || story.busy) { ui.prompt('', ''); ui.inspect(''); return; }
    if (player.mode === 'pass') { ui.inspect(''); if (Math.abs(player.vehicle.v) < 1.5) { cand = { k: 'passout' }; ui.prompt('E', 'おりる', ''); } else ui.prompt('', ''); return; }
    if (player.mode === 'drive') { const S = garage.fuel >= 0 && garage.fuel < 0.97 && Math.abs(player.vehicle.v) < 0.8 ? garage.at(p.x, p.z) : null; cand = { k: S && S.kind === 'gas' ? 'fuel' : 'exit' }; if (cand.k === 'fuel') { ui.prompt('E', 'ガソリンを入れる', '　いま ' + Math.round(garage.fuel * 100) + '%'); ui.inspect(''); return; } ui.prompt('E', onBoat() ? '岸に上がる' : 'おりる'); ui.inspect(''); return; }
    if (player.sit) { cand = { k: 'stand' }; ui.prompt('E', '立つ', '　{KeyN}: 時間をすすめる'); ui.inspect(''); return; }
    let best = 1e9; const set = (c, d) => { if (d < best) { best = d; cand = c; } };
    story.cands(set); const past = !!story.stage; if (metro.stage) { if (metro.riding >= 0) { ui.prompt('', ''); ui.inspect(''); } if (metro.exitNear(p)) set({ k: 'up' }, 0.2); } else if (shops.stage) shops.cands(set); else if (!past) { const e = metro.near(p); if (e) set({ k: 'metro', e, x: e.x, z: e.z }, 0.6); }
    if (!past) for (const s of world.stations) { const d = Math.hypot(s.x - p.x, s.z - p.z); if (d < 5.5) set({ k: 'station', s, x: s.x, z: s.z }, d * 0.5); }
    if (!past) for (const b of boards) { const d = Math.hypot(b.x - p.x, b.z - p.z); if (d < 3.4) set({ k: 'board', b, x: b.x, z: b.z }, d * 0.5); }
    const pr = past ? null : props.nearest(p.x, p.y, p.z, G.active === 1 && senseT > 0 ? 5 : 1.5);
    if (pr) { const d = Math.hypot(pr.x - p.x, pr.z - p.z) - pr.t.r; ui.inspect(pr.t.jp, MATERIALS[pr.t.mat] ? MATERIALS[pr.t.mat].jp : '', pr.t.desc || ''); if (d < 1.3 && (pr.t.use || pr.t.pickup || pr.t.sit)) set({ k: 'prop', p: pr, x: pr.x, z: pr.z }, d); } else ui.inspect('');
    const v = past ? null : traffic.nearestParked(p.x, p.z, 1.5); if (v) set({ k: 'veh', v, x: v.x, z: v.z }, Math.hypot(v.x - p.x, v.z - p.z) + 0.3);
    { const S = past ? null : garage.at(p.x, p.z); if (S && S.kind === 'car') set({ k: 'dealer' }, 0.4); }
    const n = shops.stage ? null : npcs.nearest(p.x, p.z, 2.0); if (n) set({ k: 'npc', n }, Math.hypot(n.x - p.x, n.z - p.z) + 0.6);
    if (!past) for (const s of SEATS) { const d = Math.hypot(s.x - p.x, s.z - p.z); if (d < 1.4 && Math.abs(s.y - 0.46 - p.y) < 0.8) set({ k: 'bench', s, x: s.x, z: s.z, y: s.y - 0.46 }, d * 0.6); }
    if (!cand && !past) { const sh = world.shopAt(p.x, p.z); if (sh) cand = { k: 'shop', sh }; }
    if ((!cand || cand.k === 'shop') && !past) { const b = boats.near(p.x, p.z); if (b) cand = { k: 'boat', b }; else { const t = boats.shore(p.x, p.z); if (t) cand = { k: 'boat', t }; } }
    { const v = past ? null : net.canRide(p); if (v) set({ k: 'pass', v, x: v.x, z: v.z }, 0.05); }
    { const r = past ? null : manners.cand(p); if (r) set({ k: 'pray', r, x: r.x, z: r.z, y: r.y }, 0.3); }
    if (!cand) { ui.prompt('', ''); return; }
    if (cand.x !== undefined) { ring.visible = true; ring.position.set(cand.x, (cand.y ?? groundY(cand.x, cand.z)) + 0.06, cand.z); }
    const c = cand;
    if (c.k === 'pass') ui.prompt('E', net.palName() + 'のとなりに乗る', '　' + c.v.T.jp);
    else if (c.k === 'pray') ui.prompt('E', c.r.name + 'にお参りする', c.r.jin ? '　二礼 二拍手 一礼' : '　鈴を鳴らし、手を合わせて、一礼');
    else if (c.k === 'thing') ui.prompt('E', c.t.door ? c.t.go || 'ランプにふれて、昔の町へ' : c.t.name + 'をしらべる', c.t.done ? '　しらべた' : '');
    else if (c.k === 'up') ui.prompt('E', '地上へ出る', '　' + metro.st.name);
    else if (c.k === 'metro') ui.prompt('E', '地下鉄 ' + c.e.st.name + '駅へおりる', '　' + c.e.line.name);
    else if (c.k === 'station') ui.prompt('E', c.s.st.name + '駅から電車にのる', '　' + c.s.line.name);
    else if (c.k === 'board') ui.prompt('E', '案内板を読む', G.codex[c.b.id] ? '　読んだ' : '　あたらしい');
    else if (c.k === 'prop') { const t = c.p.t; ui.prompt('E', t.use === 'vend' ? '飲みものを買う' : t.use === 'gacha' ? 'カプセルをまわす' : t.pickup === 'capsule' ? 'カプセルをあける' : t.pickup ? 'ひろって食べる' : c.p.type === 'bench' ? 'ふたりですわる' : 'すわる', t.use === 'vend' ? '　130 円' : t.use === 'gacha' ? '　300 円' : ''); }
    else if (c.k === 'bench') ui.prompt('E', 'ふたりですわる');
    else if (c.k === 'dealer') ui.prompt('E', '車を見る・買う', '　くまのくるま屋');
    else if (c.k === 'veh') ui.prompt('E', c.v.T.jp + 'にのる');
    else if (c.k === 'boat') ui.prompt('E', c.b ? c.b.T.jp + 'にのる' : c.t === 'yakata' ? '屋形船をよんでのる' : '小舟をよんでのる');
    else if (c.k === 'npc') ui.prompt('E', c.n.title ? c.n.title + 'と話す' : '話しかける', c.n.mark ? '　事件の関係者' : '');
    else if (c.k === 'shop') { const s = c.sh.shop, f = s.food, m = shops.has(s) ? shops.info(c.sh).menu[0] : null; ui.prompt('E', s.name + (shops.has(s) ? 'に入る' : ''), m ? '　名物: ' + m.d[0] : f ? '　' + FOODS[f][0] : ''); }
    else if (shops.stage) { const [a, b] = shops.label(c); ui.prompt('E', a, b); }
  }
  function interact() {
    const c = cand; if (!c) return; const p = player.pos;
    if (c.k === 'exit') { nav.auto = false; stepOut(); }
    else if (c.k === 'pass') passIn(c.v);
    else if (c.k === 'passout') passOut();
    else if (c.k === 'pray') manners.pray(c.r);
    else if (c.k === 'thing') story.thing(c.t);
    else if (c.k === 'stand') standUp();
    else if (c.k === 'bench') sitDown(c.s);
    else if (c.k === 'up') { const es = metro.others(metro.st); if (es.length < 2) metro.leave(); else ui.gates(metro, es, o => o.go ? metro.change(o.e) : metro.leave(o.e)); }
    else if (c.k === 'metro') { const e = c.e, a = Math.atan2(e.cx - p.x, e.cz - p.z); moves.door_(p.x + Math.sin(a) * 0.3, p.z + Math.cos(a) * 0.3, a, () => metro.enter(e), 'cloth'); }
    else if (c.k === 'station') { const dirs = stationDirs(c.s); ui.station(c.s, dirs, dir => { board = { s: c.s, dir, t: traffic.callTrain(c.s.line, c.s.st, dir) }; Sound.announce(); ui.toast('まもなく電車がまいります', '改札のそばで待とう。電車が着いたら乗りこみます。', '', 4500); }); }
    else if (c.k === 'board') readBoard(c.b);
    else if (c.k === 'fuel') garage.fill();
    else if (c.k === 'dealer') garage.dealer();
    else if (c.k === 'veh') moves.board(c.v, () => enterVehicle(c.v));
    else if (c.k === 'boat') { const f = { x: p.x, z: p.z }; if (c.b) moves.boardBoat(c.b, f, () => boardBoat(c.b, f)); else callBoat(); }
    else if (c.k === 'npc') { G.stats.talk++; story.talk(c.n); active().wave(); }
    else if (shops.stage) shops.go(c);
    else if (c.k === 'shop' && shops.has(c.sh.shop)) manners.wipe(() => { const B = c.sh.B, nx = -B.s * B.front, nz = B.c * B.front, lx = (p.x - B.x) * B.c + (p.z - B.z) * B.s, n = B.shopCells.length, w = B.hw * 2 / n, i = B.front > 0 ? c.sh.k : n - 1 - c.sh.k, tx = -B.hw + (i + 0.5) * w, L = clamp(tx, lx - 1.6, lx + 1.6), o = B.hd + 0.5; moves.door_(B.x + L * B.c + nx * o, B.z + L * B.s + nz * o, Math.atan2(-nx, -nz), () => shops.enter(c.sh)); });
    else if (c.k === 'shop') { const s = c.sh.shop; G.shops[s.cat] = 1; ui.shop(s, CAT_LORE[s.cat] || '', s.food, () => eat(s.food)); }
    else if (c.k === 'prop') {
      const pr = c.p, t = pr.t;
      if (t.use === 'vend') { if (G.coins < 130) { Sound.ui('error'); ui.toast('', 'お金がたりない…', 'warn'); return; } G.coins -= 130; Sound.vending(pr.x, pr.y, pr.z); G.energy = Math.min(100, G.energy + 12); G.foods.drink = (G.foods.drink || 0) + 1; setTimeout(() => { props.drop(pr, 'can', 1); active().eat(); }, 700); }
      else if (t.use === 'gacha') { if (G.coins < 300) { Sound.ui('error'); ui.toast('', 'お金がたりない…', 'warn'); return; } G.coins -= 300; Sound.ui('coin'); Sound.impact('plastic', 0.5, pr.x, pr.y, pr.z, 0.5); setTimeout(() => props.drop(pr, 'capsule', 1), 500); }
      else if (t.pickup === 'capsule') { const i = Math.floor(Math.random() * GACHA.length), nw = !G.gacha[i]; G.gacha[i] = (G.gacha[i] || 0) + 1; props.remove(pr); Sound.shatter('plastic', pr.x, pr.y, pr.z, 0.1); Sound.ui(nw ? 'discover' : 'select'); ui.toast(GACHA[i], nw ? 'あたらしいカプセル！　' + Object.keys(G.gacha).length + ' / ' + GACHA.length : 'もう持っている。' + G.gacha[i] + ' こ目', 'get', 3200); active().wave(); }
      else if (t.pickup) { props.remove(pr); G.energy = Math.min(100, G.energy + 6); G.nuis += 6; active().eat(); Sound.eat(); ui.toast('', 'もぐもぐ…（お店のものだったかも）', 'warn', 2400); }
      else if (t.sit) sitDown(pr);
    }
  }
  function hintBoard(n) { let best = null, bd = 420; for (const b of boards) { if (G.codex[b.id]) continue; const d = Math.hypot(b.x - n.x, b.z - n.z); if (d < bd) { bd = d; best = b; } } if (!best || !LM[best.id]) return null; const dx = best.x - n.x, dz = best.z - n.z, dir = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? '東' : '西') : (dz > 0 ? '南' : '北'); return `${LM[best.id].name}なら、ここから${dir}へ${Math.round(bd / 50) * 50 || 50}メートルくらいだよ。`; }
  function doPunch() {
    input.rumble(0.35, 70);
    const r = player.punch({ props }); G.energy = Math.max(0, G.energy - 0.25);
    const p = player.pos, f = player.fwd;
    if (r && r.col && r.col.round && r.col.mat === 'wood') props.puff(r.col.x, p.y + 3.2, r.col.z, 0x5f8a45, 7);
    if (r && r.col && r.col.veh) { Sound.impact('metal', 0.7, r.col.x, p.y + 0.6, r.col.z, 1.5); }
    const n = npcs.nearest(p.x + f.x * 0.8, p.z + f.z * 0.8, 0.9); if (n && n.bump <= 0) { n.bump = 1.5; n.lean = 0.8; n.state = 'stand'; n.wait = 1.6; n.look = 1; ui.bubble(n, TALK.bump[Math.floor(Math.random() * TALK.bump.length)]); Sound.voice(n.seed % 997 / 997, n.x, n.y + 1.5, n.z, 'surprised'); Sound.impact('plush', 0.5, n.x, n.y + 1, n.z, 0.5); G.nuis += 7; }
  }
  npcs.police = false;
  function policeTalk(n) { const fine = Math.min(G.coins, 300 + Math.min(1500, G.stats.broken * 20)); G.coins -= fine; G.nuis = 0; ui.bubble(n, 'こらこら。町のものをこわしちゃだめだよ。', 1.9, 6000); Sound.voice(0.2, n.x, n.y + 1.5, n.z, 'angry'); ui.toast('おまわりさんにしかられた', 'べんしょう代 ' + yen(fine) + '。案内板を読むと、めいわく度が下がる。', 'warn', 6500); player.sit = true; setTimeout(() => { player.sit = false; }, 2600); }

  // ───── 自動運転 ─────
  const robot = { drive: { thr: 0, brk: 0, st: 0 }, device: 'auto', stop: false, down: k => k === 'Space' && robot.stop };
  function setAuto(on) { if (on && !nav.on) { if (target) nav.go({ x: target.x, z: target.z, name: target.name || '物語の場所' }); if (!nav.on) { ui.toast('', '地図で目的地をえらぶと、自動運転が使えます。', '', 2600); return; } } nav.auto = on; nav.stuck = 0; Sound.ui(on ? 'select' : 'close'); ui.toast('', on ? '自動運転を始めます。ハンドルやアクセルをさわると、自分の運転にもどります。' : '自分の運転にもどりました。', '', 2600); }
  function autoDrive(dt) {
    const v = player.vehicle, own = input.down('KeyW') || input.down('KeyS') || input.drive && (input.drive.thr > 0.1 || input.drive.brk > 0.1); if (!nav.auto) { if (robot.rest > 0 && !own) { robot.rest -= dt; robot.stop = Math.abs(v.v) < 0.4; robot.drive = { thr: 0, brk: v.v > 0.2 ? 0.7 : 0, st: 0 }; return robot; } robot.rest = 0; return input; } robot.rest = 3; const A = input.drive || {}; if (input.down('KeyW') || input.down('KeyS') || input.down('KeyA') || input.down('KeyD') || input.down('Space') || Math.abs(A.st || 0) > 0.35 || A.thr > 0.3 || A.brk > 0.3) { robot.rest = 0; setAuto(false); return input; }
    const q = nav.pilot(v, dt, { cars: [...traffic.cars, ...traffic.parked], people: npcs.list, time }); if (!q) { nav.auto = false; nav.say('この先へ進めません。運転を、代わってください。'); ui.toast('', '進めなくなりました。自分で運転してください。', '', 3200); robot.drive = { thr: 0, brk: 1, st: 0 }; return robot; } robot.drive = q; robot.stop = q.hold; return robot;
  }
  // ───── 運転の視点 ─────  0 近い 1 遠い 2 運転席
  // 運転中の視点。自分で動かした向き・高さ・近さは、車に対してそのまま固定する（ひとりでに戻さない。次に乗ったときも同じ）
  const dc = { yaw: 0, pitch: null, zoom: 1, base: 0, last: 0, ease: 0 };
  function dcStart(v) { dc.last = v.yaw; dc.ease = 1.5; dc.base = player.camDist; player.camDist *= dc.zoom; if (dc.pitch !== null) player.camPitch = dc.pitch; }
  function seeCar(dt, v) {
    const wr = a => Math.atan2(Math.sin(a), Math.cos(a)), mine = input.mx || input.my || input.lookOn || input.down('ArrowLeft') || input.down('ArrowRight') || input.down('ArrowUp') || input.down('ArrowDown'); player.camYaw += wr(v.yaw - dc.last); dc.last = v.yaw;
    if (input.wheel && dc.base) dc.zoom = player.camDist / dc.base;
    if (mine) { dc.ease = 0; dc.yaw = wr(player.camYaw - v.yaw); dc.pitch = player.camPitch; } else if (dc.ease > 0) { dc.ease -= dt; const d = wr(v.yaw + dc.yaw - player.camYaw); player.camYaw += dc.ease > 0 ? d * Math.min(1, dt * 5) : d; }
  }
  function setView(v) { const far = G.view === 1; player.camDist = v.T.kind === 'bike' ? far ? 7.5 : 4 : v.T.L * (far ? 1.0 : 0.72) + (far ? 6 : 2.6); player.camPitch = far ? 0.26 : 0.17; if (G.view === 2 && !dc.yaw) player.camYaw = v.yaw; dcStart(v); }
  const cockpit = new Cockpit(scene), kit = new DriveKit(scene);
  function driverCamera(dt) {
    const v = player.vehicle, q = seatOf(v, 0), sy = Math.sin(v.yaw), cy = Math.cos(v.yaw), car = v.T.kind === 'car', sh = car ? layout(v.T).sy : v.T.seat[1], up = eyeOf(v.T, sh) - sh, bob = Math.sin(time * 31) * 0.0012 * Math.min(8, Math.abs(v.v)), a = clamp(v.ac || 0, -9, 9) * -0.006, l = clamp((v.yr || 0) * v.v, -9, 9) * -0.006;
    camera.position.set(q.x + sy * (a - 0.02) + cy * l, q.y + up + bob, q.z + cy * (a - 0.02) - sy * l); let d = player.camYaw - v.yaw; while (d > Math.PI) d -= 6.2832; while (d < -Math.PI) d += 6.2832; d = clamp(d, -2.6, 2.6); const y = v.yaw + d + (v.yr || 0) * 0.10, e = clamp(player.camPitch - 0.13, -0.6, 0.9), c = Math.cos(e);
    camera.lookAt(camera.position.x + Math.sin(y) * c, camera.position.y - Math.sin(e) - (v.pitch || 0), camera.position.z + Math.cos(y) * c); camera.rotateZ(-(v.roll || 0) * 0.7); cockpit.show(v, v.v, garage.fuel); player.camTarget.set(q.x, q.y + 0.4, q.z);
  }
  // ───── 速度計 ─────
  const spd = document.getElementById('spd'); let spdV = -1;
  let fuelV = -2; const fuelE = document.getElementById('fuel');
  function speedo() { { const f = garage.fuel >= 0 ? Math.round(garage.fuel * 100) : -1; if (f !== fuelV) { fuelV = f; fuelE.classList.toggle('hide', f < 0); fuelE.classList.toggle('low', f < 15); fuelE.style.setProperty('--f', Math.max(0, f) / 100); } } const on = player.mode === 'drive' && !story.busy, k = on ? Math.round(Math.abs(player.vehicle.v) * 3.6) : -1; if (k === spdV) return; if ((k < 0) !== (spdV < 0)) spd.classList.toggle('hide', !on); spdV = k; if (on) { spd.firstElementChild.textContent = k; spd.style.setProperty('--k', Math.min(1, k / 120)); } }
  let sigK = ''; const sigE = [spd.querySelector('.sl'), spd.querySelector('.sr')]; function sigLamp() { const v = player.mode === 'drive' && !onBoat() ? player.vehicle : null, k = v && v.blink ? v.sig > 0 ? 'l' : 'r' : ''; if (k !== sigK) { sigK = k; sigE[0].classList.toggle('on', k === 'l'); sigE[1].classList.toggle('on', k === 'r'); } }
  /** 案内の次の角: 1 左 -1 右 */
  function nextTurn() { const R = nav.on, T = R && R.next; if (!T || R.d > 25 || R.nd < -4) return null; return { want: /l/.test(T.type) && T.type !== 'goal' ? 1 : -1, d: Math.max(0, R.nd) }; }
  // ───── 体どうしが重ならないように ─────
  /** 二ひきを、人の体と、おたがいの体の外へ。押された先が壁なら、壁の外へもどす */
  function apartAll() {
    const p = player.pos; if (npcs.touch(p, player.r)) { const q = fieldPush(p); p.x = q.x; p.z = q.z; } if (!net.live && npcs.touch(mate, 0.17)) { const q = fieldPush(mate); mate.x = q.x; mate.z = q.z; }
    const dx = mate.x - p.x, dz = mate.z - p.z, d = Math.hypot(dx, dz), R = 0.33; if (net.live) { if (d < R && d > 1e-3 && net.S.m === 0 && Math.abs(mate.y - p.y) < 0.5) { p.x -= dx / d * (R - d); p.z -= dz / d * (R - d); const q = fieldPush(p); p.x = q.x; p.z = q.z; } return; } if (d < R && Math.abs(mate.y - p.y) < 0.5) { const k = d > 1e-3 ? (R - d) / d : 0; mate.x += d > 1e-3 ? dx * k : R; mate.z += dz * k; const q = fieldPush(mate); mate.x = q.x; mate.z = q.z; }
  }
  /** 話すとき: 相手の正面へ、二、三歩よる */
  function approach(dt) {
    const n = story.talking.ctx.on, p = player.pos; if (!n || !n.K || n.dead) return; const dx = n.x - p.x, dz = n.z - p.z, d = Math.hypot(dx, dz) || 1, R = 0.17 + npcs.rad(n, -dx, -dz) + 0.24, go = d - Math.max(0.72, R); if (Math.abs(go) < 0.04 || d > 3) return; const s = Math.sign(go) * Math.min(Math.abs(go), 1.1 * dt), q = { x: p.x + dx / d * s, y: p.y, z: p.z + dz / d * s }; moveC(q, player.r, player.h, _fr); p.x = q.x; p.z = q.z; player.speed = 0.8; player.moving = Math.abs(go) > 0.08;
  }
  // ───── つれのくま ─────
  const _mp = { x: 0, y: 0, z: 0 }, _mres = {};
  function updateMate(dt) {
    if (net.live) return; // 相手が動かしている
    if (manners.busy) { mate.vx = mate.vz = mate.speed = 0; mate.y += (groundYTop(mate) - mate.y) * Math.min(1, dt * 12); return; }
    const p = player.pos, sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
    const tx = p.x - sy * 0.42 - cy * 0.42, tz = p.z - cy * 0.42 + sy * 0.42; let dx = tx - mate.x, dz = tz - mate.z; const d = Math.hypot(dx, dz);
    let sp = 0;
    if (d > 0.22) { sp = Math.min(7.6, d * 3.4 + 0.35); const ox = mate.x, oz = mate.z; _mp.x = mate.x + dx / d * sp * dt; _mp.z = mate.z + dz / d * sp * dt; _mp.y = mate.y; const fl = fieldMove(_mp); if (_mp.y < 800 && isWater(_mp.x, _mp.z) && fl < groundY(_mp.x, _mp.z) + 0.2) { _mp.x = ox; _mp.z = oz; } mate.vx = (_mp.x - ox) / dt; mate.vz = (_mp.z - oz) / dt; const moved = Math.hypot(_mp.x - ox, _mp.z - oz); mate.x = _mp.x; mate.z = _mp.z; mate.y += (fl - mate.y) * Math.min(1, dt * 12); mate.stuck = moved < sp * dt * 0.3 ? mate.stuck + dt : 0; let a = Math.atan2(dx, dz) - mate.yaw; while (a > Math.PI) a -= 6.2832; while (a < -Math.PI) a += 6.2832; mate.yaw += a * Math.min(1, dt * 9); props.pushBy(mate.x, mate.y, mate.z, 0.18, mate.vx, mate.vz, 7, 0.5); }
    else { mate.vx = mate.vz = 0; let a = player.yaw - mate.yaw; while (a > Math.PI) a -= 6.2832; while (a < -Math.PI) a += 6.2832; mate.yaw += a * Math.min(1, dt * 3); mate.y += (groundYTop(mate) - mate.y) * Math.min(1, dt * 12); }
    if (d > 28 || mate.stuck > 2.2 || Math.abs(mate.y - p.y) > 6) { mate.x = p.x - sy * 0.55; mate.z = p.z - cy * 0.55; mate.y = p.y; mate.stuck = 0; }
    if (p.y < 800 && isWater(mate.x, mate.z) && mate.y < groundY(mate.x, mate.z) + 0.3 && !isWater(p.x, p.z)) { mate.x = p.x - sy * 0.3; mate.z = p.z - cy * 0.3; if (isWater(mate.x, mate.z)) { mate.x = p.x; mate.z = p.z; } mate.y = p.y; }
    mate.speed = sp;
  }
  const _fp = {}, _fr = {}; function fieldPush(o) { _fp.x = o.x; _fp.y = o.y; _fp.z = o.z; moveC(_fp, player.r, player.h, _fr); return _fp; }
  function fieldMove(o) { return moveC(o, 0.17, 0.5, _mres); }
  function groundYTop(o) { _mp.x = o.x; _mp.y = o.y; _mp.z = o.z; return moveC(_mp, 0.05, 0.5, _mres); }

  // ───── 町の音・発見 ─────
  function discover(dt) {
    const p = player.pos;
    const d = districtAt(p.x, p.z), lm = landmarkZone(p.x, p.z), pk = parkAt(p.x, p.z);
    const key = d.id + (lm ? lm.id : '') + (pk ? pk.id || pk.kind : '');
    if (key !== lastDist) { lastDist = key; ui.place(d.name, lm ? lm.name : pk && pk.name ? pk.name : DISTRICT_SUB[d.id] || ''); if (!G.dist[d.id] && playing) { G.dist[d.id] = 1; ui.toast('はじめての町: ' + d.name, DISTRICT_SUB[d.id] || '', '', 4200); Sound.ui('quest'); } }
    const r = roadNear(p.x, p.z, {}), on = r.o && r.d < r.o.half + r.o.walk + 1 ? r.o : null;
    if (on !== lastRoad) { roadT += dt; if (roadT > 0.6 || !on) { lastRoad = on; roadT = 0; ui.road(on ? on.name : ''); if (on && !G.roads[on.id] && ROAD_LORE[on.id] && playing) { G.roads[on.id] = 1; ui.toast(on.name, ROAD_LORE[on.id], 'road', 7000); } } } else roadT = 0;
    // 台地と低地のさかい（坂）
    const h = baseHeight(p.x, p.z), high = h > 9 ? true : h < 3.5 ? false : lastHigh; hillT -= dt;
    if (lastHigh !== null && high !== lastHigh && hillT <= 0 && playing) { hillT = 150; ui.toast(high ? '坂をのぼりきった' : '坂をおりた', high ? 'ここは山の手の台地。江戸のころは武家屋敷や寺が多く、いまも学校や屋敷町が多い。' : 'ここは低地。川や海を埋め立てた土地が多く、町人の町・商いの町として育った。', 'road', 6500); }
    lastHigh = high;
    return { d, lm, pk, road: on };
  }
  function ambient(here, dt) {
    if (shops.stage) { const c = shops.I.cat; Sound.setAmbient({ city: 0.12, crowd: 0.22, nature: 0, water: c === 'sento' ? 0.5 : 0, wind: 0, rain: 0, cicada: 0, night: 0 }); Sound.setMusic(['bar', 'snack', 'kissaten', 'record'].includes(c) || night > 0.6 ? 'night' : 'day', 0.2); Sound.setTrain(0, 0); return; }
    if (metro.stage) { Sound.setAmbient({ city: 0.05, crowd: 0.35, nature: 0, water: 0, wind: 0.05, rain: 0, cicada: 0, night: 0 }); Sound.setMusic('ride', 0.22); Sound.setTrain(metro.snd, metro.spd); return; }
    { const u = story.stage; if (u && u.under) { const r = u.room; Sound.setAmbient(r ? r.amb : { city: 0.2, crowd: 0, nature: 0, water: 0, wind: 0.25, rain: 0.8, cicada: 0, night: 0 }); Sound.setMusic(u.chase ? 'off' : r ? r.music : 'night', r ? r.vol : 0.16); if (u.train) Sound.setTrain(u.train[0] * 0.9, u.train[1]); else Sound.setTrain(0, 0); return; } }
    const p = player.pos, prof = PROFILES[here.d.profile] || PROFILES.mixed, slot = npcs.slot(G.time), amb = prof.amb || {};
    const dens = prof.npc[slot], we = waterEdge(p.x, p.z), rainy = G.weather === 'rain' || G.weather === 'snow';
    Sound.setAmbient({ city: (amb.city || 0.4) * (0.45 + dens * 0.6) * (here.pk ? 0.35 : 1) + traffic.nearCar * 0.25, crowd: (amb.crowd || 0.2) * dens * (here.pk ? 0.4 : 1), nature: (here.pk ? 0.75 : amb.nature || 0) * (1 - night) * (rainy ? 0.3 : 1), water: clamp((we + 40) / 40, 0, 1) * 0.6 + (amb.water || 0) * 0.3, wind: (amb.wind || 0.12) + (p.y > 20 ? 0.3 : 0), rain: G.weather === 'rain' ? 0.8 : 0, cicada: here.pk && !rainy && G.time > 9 && G.time < 17 ? 0.22 : 0, night: night * (here.pk ? 0.7 : 0.3) });
    const mood = player.mode !== 'walk' ? 'ride' : here.pk && (here.pk.kind === 'shrine' || here.pk.kind === 'garden') || (here.lm && /ji$|jingu|myojin|kaneiji|nezu|yasukuni/.test(here.lm.id)) ? 'shrine' : night > 0.6 ? 'night' : prof.music || 'day';
    Sound.setMusic(mood, 0.34);
    Sound.setTrain(player.mode === 'train' ? 0.8 : traffic.nearTrain * 0.7, player.mode === 'train' ? clamp(traffic.riding.v / 23, 0, 1) : 0.6);
    birdT -= dt * 4;
    if (birdT <= 0) { birdT = 6 + Math.random() * 14; const a = Math.random() * 6.28, x = p.x + Math.cos(a) * 18, z = p.z + Math.sin(a) * 18, y = p.y + 8; if (night < 0.3 && !rainy) { if (here.pk || Math.random() < 0.4) Sound.sparrow(x, y, z); else if (G.time < 9 || G.time > 15.5) Sound.crow(x, y + 6, z); } else if (night > 0.6 && Math.random() < 0.3 && /roji|shitamachi|teramachi|residential/.test(prof.id || here.d.profile)) Sound.cat(x, p.y + 0.3, z); }
    // 朝と夕の鐘
    const hr = Math.floor(G.time); if ((hr === 6 || hr === 18) && bellHour !== hr) { bellHour = hr; for (const id of ['sensoji', 'zojoji', 'kaneiji', 'gokokuji']) { const l = LM[id]; if (l && Math.hypot(l.x - p.x, l.z - p.z) < 500) { Sound.bell(l.x, groundY(l.x, l.z) + 6, l.z); break; } } } if (hr !== 6 && hr !== 18) bellHour = -1;
  }

  // ───── 1 コマ ─────
  let lowT = 0;
  const bst = [{}, {}];
  const dbg = { hold: false, mute: !!globalThis.KUMA_MUTE }; // 動作確認用
  function frame(now = performance.now()) { requestAnimationFrame(frame); 
    // 画面の書きかえに合わせた時計を使い、1コマごとのばらつきをならす（車の動きがカクつかないように）
    const raw = Math.min(0.1, Math.max(0.001, (now - (fT ?? now - 16.7)) / 1000)); fT = now; fD += (raw - fD) * (Math.abs(raw - fD) > 0.012 ? 0.5 : 0.15); fAcc += raw - fD; const c = Math.max(-0.002, Math.min(0.002, fAcc * 0.2)); fAcc -= c; if (Math.abs(fAcc) > 0.1) fAcc = 0; pace(raw); if (!dbg.hold) step(Math.min(0.05, Math.max(0.001, fD + c)));
  }
  let fT, fD = 0.0167, fAcc = 0;
  const PT = new Float32Array(120); let pI = 0;
  /** 重いときは描く細かさを下げ、ゆとりがあれば戻す。画質の種類は、それでも足りないときだけ下げる */
  function pace(raw) {
    if (!playing || document.hidden) return; PT[pI++ % 120] = raw; if (pI % 120) return; const s = Array.from(PT).sort((a, b) => a - b), mid = s[60]; if (!G.smooth) return;
    if (mid > 0.0235 && resK > 0.62) { resK = Math.max(0.6, resK * (mid > 0.034 ? 0.78 : 0.88)); resT = 6; applyQuality(); } else if (mid > 0.045 && resK <= 0.62) { if (++lowT >= 3) { lowT = 0; if (G.quality !== 'low') { G.quality = G.quality === 'high' ? 'mid' : 'low'; } else if (!G.lite) G.lite = true; else return; applyQuality(); ui.toast('', '動きが重いので、画質を一段さげました（メニューで変えられます）。', '', 4000); } }
    else { lowT = 0; if (mid < 0.0175 && resK < 1 && --resT <= 0) { resK = Math.min(1, resK * 1.12); resT = 12; applyQuality(); } }
  }
  let hintOn = null;
  /** コントローラーで画面を選んでいるときだけ、下にボタンの案内を出す */
  function padHint() {
    const on = input.device === 'pad' && (!playing || paused || shops.act) ? ui.osk ? 'osk' : ui.open || (shops.act ? 'shopin' : 'title') : ''; if (on === hintOn) return; hintOn = on; const e = $('phint'); e.classList.toggle('hide', !on); if (!on) return; const b = i => `<kbd>${input.padName(i)}</kbd>`;
    e.innerHTML = '<kbd>十字・左スティック</kbd>えらぶ　' + b(0) + 'きめる　' + (on === 'osk' ? b(1) + '1字けす' : on === 'title' ? '名前の所でおすと、文字盤が出ます' : b(1) + 'もどる　' + (on === 'shopin' ? '右スティック まわす' : on === 'hands' ? '' : b(4) + b(5) + 'タブ　右スティック 送る'));
  }
  function padState() { const t = padReport(), e = $('padst'); if (e.textContent !== t) e.textContent = t; }
  setInterval(() => { if (!playing) padState(); }, 150);
  padState();
  function step(dt) {
    net.tick(dt); time += dt; if (playing && !paused) G.play += dt; padHint(); { const d = onBoat() ? 'boat' : player.mode === 'drive'; if (input.drv !== d) { input.drv = d; ui.keysHint(); } } input.poll(dt, !playing || paused || shops.act ? 'menu' : story.talking ? 'talk' : player.mode === 'drive' ? 'drive' : 'play'); if (touch.on) touch.set(onBoat() ? 'boat' : player.mode === 'drive' ? 'drive' : player.mode === 'train' || player.mode === 'pass' ? 'train' : 'walk', cand && cand.k !== 'shop' || cand, G.active === 1);
    if (!playing) { // はじめの画面: くまのまわりをゆっくり回る
      player.camYaw += dt * 0.07; world.update(player.pos.x, player.pos.z, 7);
      if (first && world.ready(player.pos.x, player.pos.z) && (npcs.crowd.ready || folk < 0)) { $('start').disabled = false; $('start').textContent = hadSave ? 'はじめから' : 'はじめる'; if (hadSave) $('cont').classList.remove('hide'); $('load').textContent = ''; }
      else if (first) $('load').textContent = world.ready(player.pos.x, player.pos.z) ? '町の人をよんでいます… ' + Math.round(folk * 100) + '%' : '町をならべています…';
      tick(dt * 0.2); updateSky(dt); props.update(dt, time, player.pos);
      npcs.update(dt, { cam: camera.position, px: player.pos.x, pz: player.pos.z, py: player.pos.y, hour: G.time, rain: false, camYaw: player.camYaw, speed: 0, first: first && world.ready(player.pos.x, player.pos.z) });
      traffic.update(dt, { cam: camera.position, px: player.pos.x, pz: player.pos.z, hour: G.time, time, camYaw: player.camYaw, obstacles: [], first: false });
      if (world.ready(player.pos.x, player.pos.z) && (npcs.crowd.ready || folk < 0)) first = false;
      poseBears(dt); player.updateCamera(dt, player.pos.x, player.pos.y + EYE, player.pos.z); sky.position.copy(camera.position);
      if (ui.open && input.hit('Escape')) ui.close(); render(); input.end(); return;
    }
    if (paused) { if (player.mode === 'pass') { const v = player.vehicle; player.pos.set(v.x, v.y, v.z); } if (skyNow) { skyNow = false; updateSky(0.05, true); } if (input.hit('Escape') || input.hit('KeyP') || (ui.open === 'entry' && input.hit('KeyE')) || (ui.open === 'map' && input.hit('KeyM')) || (ui.open === 'codex' && input.hit('KeyB')) || (ui.open === 'book' && input.hit('KeyJ')) || (ui.open === 'sky' && input.hit('KeyE')) || (ui.open === 'saves' && input.hit('KeyK')) || (ui.open === 'hub' && input.hit('Hub'))) ui.close(); render(); input.end(); return; }
    // キー
    if (shops.act) shops.keys(input, dt); else if ((input.hit('KeyK') || story.talking && input.hit('KeyP')) && !story.busy) { openSaves(); input.end(); return; }
    if (shops.act) punchT = -1; else if (story.talking) { story.keys(input); punchT = -1; } else if (moves.on) { if (input.hit('KeyE') || input.hit('Space')) moves.finish(); punchT = -1; } else if (story.busy) { /* 移動中 */ } else {
    if (input.hit('KeyJ')) { story.book(); input.end(); return; }
    if (input.hit('KeyP') || input.hit('Escape')) { ui.menu({ net, saves: openSaves, sky: () => { skyNow = true; }, st: mapState, main: setMain, warp: noStage(() => ui.warp(warp)), quality: applyQuality, reset: () => { playing = false; wipe(); location.reload(); } }); input.end(); return; }
    if (input.hit('KeyM') && story.stage && !story.stage.metro) ui.toast('', '昔の町では、地図はひらけない。', '', 2000);
    else if (input.hit('KeyM')) { ui.map(mapState()); input.end(); return; }
    if (input.hit('KeyB')) { ui.codex(); input.end(); return; }
    if (input.hit('KeyL')) { story.book('people'); input.end(); return; }
    if (input.hit('Hub')) { openHub(); input.end(); return; }
    if (input.hit('Garage')) { openGarage(); input.end(); return; }
    if (input.hit('KeyH') && player.mode !== 'drive') snack();
    if (player.mode === 'drive' && !onBoat() && (input.hit('KeyC') || input.hit('DrvView'))) { G.view = ((G.view || 0) + 1) % 3; dc.yaw = 0; dc.pitch = null; dc.zoom = 1; setView(player.vehicle); Sound.ui('select'); ui.toast('', ['視点: うしろから（近い）', '視点: うしろから（遠い）', '視点: 運転席'][G.view], '', 1400); }
    if (player.mode === 'drive' && !onBoat() && input.hit('DrvAuto')) setAuto(!nav.auto);
    if (player.mode === 'drive' && !onBoat()) { const s = input.hit('DrvSigL') ? 1 : input.hit('DrvSigR') ? -1 : 0, v = player.vehicle; if (s) { v.sigM = v.sigM === s ? 0 : s; v.sgM = v.sgU = 0; if (!v.sigM) { v.sig = 0; v.sgH = 0; } } }
    if (player.mode === 'drive' && (input.hit('KeyF') || input.hit('DrvHorn'))) { const v = player.vehicle; if (onBoat()) { if (v.type === 'yakata') Sound.taiko && Sound.horn(v.x, v.y + 1, v.z, 'bus'); else Sound.bell && Sound.bell(v.x, v.y + 1, v.z); } else Sound.horn(v.x, v.y + 1, v.z, v.T.kind === 'bike' ? 'scooter' : 'car'); }
    if (input.hit('KeyQ') || input.hit('Tab')) swap();
    if (manners.busy) { if (input.hit('KeyE') || input.hit('Space')) manners.skip(); }
    else if (input.hit('KeyE')) { if (player.mode === 'train') { ride.exit = !ride.exit; Sound.ui('select'); if (ride.exit && traffic.riding.state === 'dwell') alight(traffic.riding); } else interact(); }
    if (input.hit('KeyG') && !story.stage && player.mode === 'walk') callCar();
    if (input.hit('KeyC') && player.mode === 'train') { ride.out = !ride.out; player.camDist = ride.out ? 26 : 2.4; player.camPitch = ride.out ? 0.3 : 0.1; player.snapCam = true; ride.yaw = null; Sound.ui('select'); }
    if (input.hit('KeyC') && player.mode === 'walk') { if (sitOn) standUp(); else player.sit = !player.sit; }
    if (input.hit('KeyT')) { active().wave(); net.cnt.w++; Sound.bearVoice('happy'); const n = npcs.nearest(player.pos.x, player.pos.z, 6); if (n && Math.random() < 0.7) { n.look = 1; n.state = 'stand'; n.wait = 2; ui.bubble(n, ['こんにちは。', 'やあ、くまさん。', '手をふってくれた！', 'かわいい…'][Math.floor(Math.random() * 4)]); } }
    if (input.hit('KeyN') && !story.stage && player.mode === 'walk') { ui.fade(true); setTimeout(() => { G.time = (G.time + 1) % 24; if (G.time < 1) G.day++; G.energy = Math.min(100, G.energy + (player.sit ? 10 : 2)); ui.fade(false); }, 300); }
    if (input.hit('KeyV') && !story.stage) { const k = ['clear', 'cloud', 'rain', 'snow'], i = (k.indexOf(G.weather) + 1) % 4; G.weather = k[i]; G.wLock = true; Sound.ui('select'); ui.toast('', '天気: ' + ['はれ', 'くもり', 'あめ', 'ゆき'][i], '', 1600); }
    if (input.hit('KeyR')) { if (G.active === 1) { senseT = 6; Sound.ui('discover'); } else ui.toast('', 'くまセンスは小さいほうの子（{KeyQ} で交代）がつかえる。', '', 2400); }
    if ((input.hit('KeyF') || input.click) && player.mode === 'walk' && punchT < 0 && !player.sit) { active().punch(); net.cnt.p++; punchT = 0.11; Sound.bearVoice('effort'); }
    }
    if (story.talking && player.mode === 'walk') { const o = story.talking.ctx.on || story.last; if (o && o !== player.pos && o !== mate && o.x !== undefined) { const dx = o.x - player.pos.x, dz = o.z - player.pos.z; if (dx * dx + dz * dz > 0.04) { let d = Math.atan2(dx, dz) - player.yaw; while (d > Math.PI) d -= 6.2832; while (d < -Math.PI) d += 6.2832; player.yaw += d * Math.min(1, dt * 7); } } } // 話す相手の方を向く
    if (punchT >= 0) { punchT -= dt; if (punchT < 0) doPunch(); }
    tick(dt);
    // 動かす
    const here = metro.stage ? { d: metro.district() } : story.stage ? { d: districtAt(player.pos.x, player.pos.z) } : discover(dt); story.update(dt); if (G.cur) { target = story.target(); ui.target = target; }
    scanT -= dt; if (scanT <= 0) { scanT = 0.12; if (story.talking || shops.act || manners.busy || moves.on) { cand = null; ring.visible = false; ui.prompt('', ''); ui.inspect(''); } else scan(); player.surface = world.surfaceAt(player.pos.x, player.pos.z); }
    talkLook(dt); const p = player.pos; let tx, ty, tz;
    { const o = story.talking && story.talking.ctx.on; npcs.talker = o && o.K ? o : null; } npcs.noKneel = !!(story.stage && !story.stage.metro && story.stage.o.fire);
    if (sitOn && (!player.sit || player.mode !== 'walk') && !moves.on) sitOn = null;
    if (player.mode === 'walk' && sitOn && !moves.on) { tx = p.x; ty = p.y + EYE * 0.8; tz = p.z; onSeat(dt); }
    else if (player.mode === 'walk' && moves.on) { player.update(dt, {}, true); moves.update(dt); mate.vx = mate.vz = 0; tx = p.x; ty = p.y + EYE; tz = p.z; }
    else if (player.mode === 'walk') {
      player.update(dt, { props, canMove: !manners.busy && !shops.act && !player.sitLock && !story.talking && !story.busy, energy: G.energy, surface: player.surface, say: t => ui.bubble({ x: p.x, y: p.y, z: p.z }, t, 0.75, 2200) });
      if (player.landed) { active().land(player.landed); if (player.landed > 7) input.rumble(0.4, 90); player.landed = 0; }
      const car = story.stage ? null : traffic.bump(p, player.r); if (car && car.v > 2.5 && player.bumpT <= 0) { player.bumpT = 1.2; input.rumble(0.9, 220); player.vel.x += car.fx * 2.2; player.vel.z += car.fz * 2.2; car.v *= 0.2; Sound.impact('plush', 0.8, p.x, p.y + 0.5, p.z, 1); Sound.bearVoice('grunt'); Sound.horn(car.x, car.y + 1, car.z, 'car'); active().land(5); }
      if (!shops.act && !moves.hd && !player.sit) apartAll();
      if (player.bumpT > 0) player.bumpT -= dt;
      manners.update(dt, !story.stage && !story.talking && !story.busy && !player.sit && player.ground && !metro.stage); updateMate(dt); shops.pin(dt); if (moves.hd) moves.holding(dt); else if (story.talking && !shops.act) approach(dt);
      const run = player.speed > 4; G.energy = Math.max(0, G.energy - dt * (run ? 0.3 : player.moving ? 0.04 : 0) + (player.sit ? dt * 0.5 : 0)); if (G.energy > 100) G.energy = 100;
      G.stats.walk += player.speed * dt;
      tx = p.x; ty = p.y + (player.sit ? EYE * 0.75 : EYE); tz = p.z;
    } else if (player.mode === 'drive') {
      player.update(dt, {}); const bt = onBoat(), v = bt ? boats.drive(dt, input) : traffic.drive(dt, autoDrive(dt), { props, wet: env.wet.value > 0.4, turn: bt ? null : nextTurn(), auto: nav.auto });
seeCar(dt, v); p.set(v.x, v.y, v.z); player.yaw = v.yaw;
      // 人はよける
      if (!bt) { const q = npcs.car(v, dt); if (q) { v.v *= q.k; v.wx *= q.k; v.wz *= q.k; if (q.near && q.near.bump <= 0) { q.near.bump = 2; ui.bubble(q.near, TALK.bump[Math.floor(Math.random() * TALK.bump.length)]); G.nuis += 4; } } }
      tx = v.x; ty = v.y + (bt ? v.T.eye : v.T.H > 2.2 ? v.T.H * 0.7 : 1.15); tz = v.z;
    } else if (player.mode === 'pass') { // 相手の車のとなりの席
      player.update(dt, {}); const v = player.vehicle; if (!net.live || !net.car || net.car !== v || v.left) { passOut(); tx = p.x; ty = p.y + EYE; tz = p.z; } else { p.set(v.x, v.y, v.z); player.yaw = v.yaw; player.moving = false; player.speed = 0; player.ground = true; tx = v.x; ty = v.y + (v.T.H > 2.2 ? v.T.H * 0.7 : 1.15); tz = v.z; }
    } else { // 電車
      player.update(dt, {}); const t = traffic.riding, o = traffic.trainPos(t, ride.car, {}), sy = Math.sin(o.yaw), cy = Math.cos(o.yaw); if (ride.yaw !== null && !ride.out) { let d = o.yaw - ride.yaw; while (d > Math.PI) d -= 6.2832; while (d < -Math.PI) d += 6.2832; player.camYaw += d; player.yaw += d; } else if (!ride.out) { player.camYaw = o.yaw + 0.28; player.yaw = o.yaw - Math.PI / 2; } ride.yaw = o.yaw;
      let ix = 0, iz = 0; if (!ride.out) { const [ax, az] = input.move(); const c = Math.cos(player.camYaw - o.yaw), s = Math.sin(player.camYaw - o.yaw); ix = s * az - c * ax; iz = c * az + s * ax; } const mv = Math.hypot(ix, iz); player.moving = mv > 0.2; player.speed = mv > 0.2 ? 1.9 : 0; if (mv > 0.2) { const hl = t.R.L / 2, gw = Math.abs(ride.lz) > hl - 0.35, fr = ride.car === 0 ? hl - 1.7 : 99, bk = ride.car === t.cars - 1 ? hl - 1.7 : 99; ride.lz = clamp(ride.lz + iz * 1.9 * dt, -bk, fr); if (Math.abs(ride.lz) > hl - 0.35 && !gw && Math.abs(ride.lx) > 0.34) ride.lz = Math.sign(ride.lz) * (hl - 0.36); const wx = gw ? 0.24 : 0.62; ride.lx = clamp(ride.lx + ix * 1.9 * dt, -wx, wx); if (Math.abs(ride.lz) > t.R.PIT / 2) { const d = Math.sign(ride.lz); ride.car -= d; ride.lz -= d * t.R.PIT; } player.yaw = o.yaw + Math.atan2(ix, iz); }
      const sw = Math.sin(time * 2.1) * 0.012 * Math.min(1, t.v / 12); p.set(o.x + cy * (ride.lx + sw) + sy * ride.lz, o.y + 0.02, o.z - sy * (ride.lx + sw) + cy * ride.lz); player.ground = true; player.vel.set(0, 0, 0); mate.x = o.x + cy * -ride.lx * 0.6 + sy * (ride.lz - 0.5); mate.z = o.z + sy * ride.lx * 0.6 + cy * (ride.lz - 0.5); mate.y = p.y; mate.yaw = player.yaw; mate.speed = player.speed;
      for (const n of ride.ppl) { const [lx, lz, fix, car] = n.loc, q = car !== ride.car ? traffic.trainPos(t, car, {}) : o, a = Math.sin(q.yaw), b = Math.cos(q.yaw), l = lz; n.x = n.hx = q.x + b * lx + a * l; n.z = n.hz = q.z - a * lx + b * l; n.y = n.fy = q.y; n.yaw = n.tyaw = n.fix = q.yaw + fix; }
      tx = p.x; ty = p.y + 0.7; tz = p.z; if (ride.out) { tx = o.x; ty = o.y + 2; tz = o.z; }
      ui.ride({ color: t.line.color, line: t.line.name, next: t.state === 'dwell' ? t.at.name : 'つぎは ' + t.next.name, help: (ride.exit ? 'つぎの駅で降ります（{KeyE} でとりけし）' : '{KeyE}: つぎの駅で降りる') + '　{KeyC}: ' + (ride.out ? '車内' : '外から') + '　{ShiftLeft}: はやおくり' });
    }
    // 電車を待つ
    if (board) { const s = board.s, d = Math.hypot(s.x - p.x, s.z - p.z); if (d > 70 || player.mode !== 'walk') board = null; else { const t = traffic.trainAt(s.line, s.st, board.dir); if (t && d < 30) startRide(t); else if (!traffic.trains.some(t => t.line === s.line && t.dir === board.dir && t.next === s.st)) traffic.callTrain(s.line, s.st, board.dir); } }
    if (!story.stage) { world.update(p.x, p.z, player.mode === 'walk' ? 3 : 4); props.update(dt, time, player.pos); }
    speedo(); sigLamp(); nav.update(dt); garage.update(dt, !!story.stage);
    const obstacles = [{ x: p.x, z: p.z, r: player.mode === 'drive' ? 1.4 : 0.5, player: true }]; if (player.mode === 'drive' && !onBoat()) { const v = player.vehicle, e = v.T.L * 0.33; for (const q of [-e, e]) obstacles.push({ x: p.x + Math.sin(v.yaw) * q, z: p.z + Math.cos(v.yaw) * q, r: v.T.W * 0.5, player: true }); } if (!story.stage) for (const n of npcs.list) if (!n.hide && Math.hypot(n.x - p.x, n.z - p.z) < 90) obstacles.push({ x: n.x, z: n.z, r: 0.15 });
    if (player.mode === 'walk' && !moves.on) npcs.bears2 = [p, mate]; else npcs.bears2 = null; props.bodies = npcs.list; npcs.props = props; npcs.cars = traffic;
    npcs.now = time; npcs.update(dt, { bears: npcs.bears2, cover: player.mode === 'walk', aim: story.talking && tk > 0.5 ? tl : null, cam: camera.position, px: p.x, pz: p.z, py: p.y, hour: G.time, rain: G.weather === 'rain', camYaw: player.camYaw, speed: player.speed, first, onBump: () => { G.nuis += 2; }, onPolice: policeTalk });
    if (npcs.bears2 && !shops.act && !moves.hd && !player.sit) apartAll(); // 人が動いたあとにも、もう一度たしかめる
    boats.update(dt, p.x, p.z, env.night.value, !!story.stage);
    if (!story.stage) traffic.update(dt, { cam: camera.position, px: p.x, pz: p.z, hour: G.time, time, camYaw: player.camYaw, obstacles, first, fast: input.down('ShiftLeft') });
    first = false;
    // めいわく度
    G.nuis = Math.max(0, G.nuis - dt * 0.9); if (G.nuis >= 100) { G.nuis = 99; npcs.callPolice(p.x, p.z); }
    senseT = Math.max(0, senseT - dt);
    // 目的地の光の柱
    if (target && Math.hypot(target.x - p.x, target.z - p.z) < 500) { beam.visible = true; beam.position.set(target.x, groundY(target.x, target.z) + 30, target.z); } else beam.visible = false;
    if (story.talking) beam.visible = false;
    for (const o of hidden) o.visible = false; // 昔の町にいるあいだ
    if (senseT > 0) { let nb = null, bd = 400; for (const b of boards) { if (G.codex[b.id]) continue; const d = Math.hypot(b.x - p.x, b.z - p.z); if (d < bd) { bd = d; nb = b; } } if (nb) { beam.visible = true; beam.position.set(nb.x, groundY(nb.x, nb.z) + 30, nb.z); } }
    ring.rotation.z += dt; ring.scale.setScalar(1 + Math.sin(time * 5) * 0.06);
    poseBears(dt);
    { const f = 58 - 26 * (player.mode === 'walk' && !story.talking ? input.aim : 0) - (shops.act ? 14 : 0), n = Math.abs(f - camera.fov) < 0.05 ? f : camera.fov + (f - camera.fov) * Math.min(1, dt * 12); if (n !== camera.fov) { camera.fov = n; camera.updateProjectionMatrix(); } }
    const fp = player.mode === 'drive' && !onBoat() && G.view === 2; if (!fp) cockpit.hide(); if (fp) { driverCamera(dt); sky.position.copy(camera.position); clutter.update(p.x, p.y, p.z, bears, G.quality, !!story.stage); } else { player.updateCamera(dt, tx, ty, tz); shops.room(camera, player.camTarget); if (player.mode === 'train' && !ride.out) cabinCamera(tx, ty, tz); talkCamera(dt); bodies(); keepCamera(tx, ty, tz); sky.position.copy(camera.position); clutter.update(p.x, p.y, p.z, bears, G.quality, !!story.stage || player.mode === 'train'); }
    updateSky(dt); landmarks.update(dt, G.time, camera.position.x, camera.position.z);
    Sound.setListener(camera.position.x, camera.position.y, camera.position.z, Math.sin(player.camYaw), Math.cos(player.camYaw)); Sound.update(dt);
    ambT -= dt; if (ambT <= 0) { ambT = 0.3; ambient(here, 0.3); }
    hintT -= dt; if (hintT <= 0) { hintT = 1e9; if (!Object.keys(G.codex).length) ui.toast('ヒント', '黄色い光の柱が、つぎの目的地。地図の赤い「？」は、まだ読んでいない案内板。', '', 8000); }
    ui.update(dt, camera, mapState());
    saveT -= dt; if (saveT <= 0) { saveT = 20; save(); }
    render(); input.end();
  }
  /** カメラがくまの体にめりこまないようにする */
  const BODY = { hy: 0.06, hr: 0.36, ty: 0.02, tr: 0.34 }, bv = new THREE.Vector3(), bs = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
  function bodies() {
    if (player.mode === 'train' && ride.out) return;
    bears.forEach((b, i) => { b.group.updateMatrixWorld(true); b.head.getWorldPosition(bv); const h = bs[i * 2], t = bs[i * 2 + 1]; h[0] = bv.x; h[1] = bv.y + BODY.hy; h[2] = bv.z; h[3] = BODY.hr; b.torso.getWorldPosition(bv); t[0] = bv.x; t[1] = bv.y + BODY.ty; t[2] = bv.z; t[3] = BODY.tr; });
    if (player.keepOut(bs) && !story.cam) { const T = player.camTarget; camera.lookAt(T.x, T.y + 0.09, T.z); }
  }
  /** カメラは、床の下と、壁の中へは入らない */
  function keepCamera(tx, ty, tz) {
    if (player.mode === 'train') return; const p = player.pos, T = player.camTarget; if (tk > 0.5 && !shops.act) { player.secure(tl.x, tl.y, tl.z, p.y, null); return; } if (shops.act) return;
    _look.set(T.x, T.y + 0.09, T.z); player.secure(tx, ty, tz, p.y, tk > 0 ? null : _look);
  }
  const _look = new THREE.Vector3();
  /** 電車の中: 壁や天井をつきぬけない所まで下がる */
  function cabinCamera(tx, ty, tz) {
    const o = traffic.trainPos(traffic.riding, ride.car, {}), a = player.camYaw - o.yaw, cp = Math.cos(player.camPitch), dx = -Math.sin(a) * cp, dz = -Math.cos(a) * cp, dy = Math.sin(player.camPitch); let k = Math.min(player.camDist, 5);
    if (dx) k = Math.min(k, ((dx > 0 ? 1.18 : -1.18) - ride.lx) / dx); if (dy > 0) k = Math.min(k, 1.15 / dy); else if (dy < 0) k = Math.min(k, 0.75 / -dy); k = Math.max(0.62, k);
    const c = Math.cos(o.yaw), s = Math.sin(o.yaw); camera.position.set(tx + (c * dx + s * dz) * k, ty + dy * k, tz + (-s * dx + c * dz) * k); camera.lookAt(tx, ty + 0.05, tz); player.camCur = k;
  }
  const mapState = () => metro.stage ? { ...metro.where(), yaw: player.camYaw, mate: null, zoom: 0.8 } : ({ x: player.pos.x, z: player.pos.z, yaw: player.mode === 'walk' ? player.yaw : player.camYaw, mate: net.live ? { x: net.S.x, z: net.S.z } : player.mode === 'walk' ? mate : null, zoom: player.mode === 'walk' ? 1.15 : 0.6 });
  // 会話のときは、話し手の顔へ寄る
  const tc = new THREE.Vector3(), tl = new THREE.Vector3(), tv = new THREE.Vector3();
  /** 会話中に自分で動かした視点。pv = まわりを回る中心（相手の顔のあたり） */
  const tf = { on: false, yaw: 0, pitch: 0.1, d: 1.4, pv: new THREE.Vector3(), hint: 0 }, tp = new THREE.Vector3();
  function talkPivot(out) {
    const p = player.pos, o = story.talking && story.talking.ctx.on || null, c = story.cam; if (o && o.b && o.x !== undefined) out.set(o.x + (p.x - o.x) * 0.24, o.y + (o.b.hy || 1.57 * (o.H || 1)) - 0.12, o.z + (p.z - o.z) * 0.24); else if (c && !c.bear) out.set(c.tx, c.ty, c.tz); else out.set(p.x, p.y + 0.42, p.z); return out;
  }
  function talkLook(dt) {
    if (!story.talking || shops.act || player.mode !== 'walk') { if (tf.on) { tf.on = false; if (player.mode === 'walk') { player.camYaw = tf.yaw; player.camPitch = clamp(tf.pitch, 0.05, 0.6); } } return; }
    let mx = input.mx * 0.0026, my = input.my * 0.0026; if (input.down('ArrowLeft')) mx -= dt * 1.9; if (input.down('ArrowRight')) mx += dt * 1.9; const w = input.wheel; input.mx = input.my = input.wheel = 0; // 歩くときの視点は、そのまま残しておく
    if (tf.on && (input.hit('KeyC') || input.hit('TalkCam'))) { tf.on = false; return; }
    if (Math.abs(mx) + Math.abs(my) < 1e-4 && !w) return;
    if (!tf.on) { talkPivot(tf.pv); tv.copy(tf.pv).sub(camera.position); tf.d = clamp(tv.length(), 0.95, 2.6); tf.yaw = Math.atan2(tv.x, tv.z); tf.pitch = clamp(Math.asin(clamp(-tv.y / (tv.length() || 1), -1, 1)), -0.45, 1.1); tf.on = true; }
    tf.yaw -= mx; tf.pitch = clamp(tf.pitch + my, -0.45, 1.1); tf.d = clamp(tf.d + w * 0.16, 0.95, 4);
  }
  function talkCamera(dt) {
    const c = tf.on ? null : story.cam, low = story.talking && story.talking.opts ? (c && c.bear ? 0.1 : 0.26) : 0; /* 選択肢が出ている間は、顔を画面の上へ */ tk += ((c || tf.on ? 1 : 0) - tk) * Math.min(1, dt * (c ? 5 : 7)); if (tk < 0.01) { tk = 0; return; }
    if (c) { tv.set(c.x, c.y, c.z); if (tk < 0.06 || tc.distanceTo(tv) > 1.4) { tc.copy(tv); tl.set(c.tx, c.ty - low, c.tz); } else { tc.lerp(tv, Math.min(1, dt * 4)); tl.lerp(tv.set(c.tx, c.ty - low, c.tz), Math.min(1, dt * 4)); } }
    if (tf.on) { tf.pv.lerp(talkPivot(tp), Math.min(1, dt * 6)); const q = Math.cos(tf.pitch), e = story.talking && story.talking.opts ? 0.16 : 0; tv.set(tf.pv.x - Math.sin(tf.yaw) * q * tf.d, tf.pv.y + Math.sin(tf.pitch) * tf.d, tf.pv.z - Math.cos(tf.yaw) * q * tf.d); tc.lerp(tv, Math.min(1, dt * 22)); tl.lerp(tv.set(tf.pv.x, tf.pv.y - e, tf.pv.z), Math.min(1, dt * 12)); }
    camera.position.lerp(tc, tk); tv.set(player.camTarget.x, player.camTarget.y + 0.15, player.camTarget.z).lerp(tl, tk); camera.lookAt(tv);
  }
  /** 見た目の高さをなめらかにし、左右の足の下の床をしらべる */
  function footing(M, s, x, y, z, yaw, ground, dt) {
    const g = M.group.position; let v = M.vy; if (v === undefined || !ground || Math.abs(y - v) > 0.7 || Math.hypot(g.x - x, g.z - z) > 1.5) v = y; else v += (y - v) * Math.min(1, dt * 16); M.vy = v;
    g.set(x, v, z); M.group.rotation.y = yaw; const f = s.floor || (s.floor = [0, 0]), sy = Math.sin(yaw), cy = Math.cos(yaw), k = BEAR_SCALE;
    for (let i = 0; i < 2; i++) { const lx = (i ? 1 : -1) * 0.13 * k, sw = -Math.sin(M.legs[i].rotation.x) * 0.2; let h = -1e9; for (const lz of [-0.02 + sw, 0.17 + sw]) h = Math.max(h, floorAt(x + cy * lx + sy * lz * k, z - sy * lx + cy * lz * k, y, 0.24)); f[i] = ground && h > -1e8 ? Math.max(-0.3, h - v) / k : 0; }
  }
  /** 相手の顔を見上げる角度 */
  function facePitch(o) { const n = story.talking && story.talking.ctx.on; if (!n || !n.b || !n.b.hy) return -0.42; return -clamp(Math.atan2(n.y + n.b.hy - o.y - 0.34, Math.max(0.3, Math.hypot(n.x - o.x, n.z - o.z))) * 0.8, 0, 0.85); }
  function poseBears(dt) {
    if (player.mode !== 'drive' && player.mode !== 'pass' || onBoat()) { for (const M of bears) { M.group.rotation.x = M.group.rotation.z = 0; M.neck.visible = true; } bst[0].kit = bst[1].kit = null; const D = moves.on && moves.door; if (D) kit.show(D.v, dt); else kit.hide(); } else if (player.vehicle.T.kind !== 'car') kit.hide();
    const A = active(), B = other(), p = player.pos, a = bst[0], b = bst[1];
    let look = player.camYaw - player.yaw; while (look > Math.PI) look -= 6.2832; while (look < -Math.PI) look += 6.2832;
    if (player.mode === 'pass') {
      const v = player.vehicle, q = seatOf(v, 1), car = v.T.kind === 'car'; A.group.scale.setScalar(BEAR_SCALE); B.group.scale.setScalar(BEAR_SCALE); A.neck.visible = B.neck.visible = true; A.group.position.set(q.x, q.y, q.z); A.vy = undefined; A.group.rotation.order = 'YXZ'; A.group.rotation.set(car ? v.pitch || 0 : 0, v.yaw, car ? v.roll || 0 : 0);
      Object.assign(a, { man: null, kit: null, row: undefined, pedal: undefined, lat: 0, acc: 0, steer: 0, brace: true, speed: 0, moving: false, air: false, sit: 1, drive: false, vx: Math.sin(v.yaw) * v.v, vz: Math.cos(v.yaw) * v.v, lookYaw: clamp(look, -1, 1) * 0.7, lookPitch: 0, sense: 0 });
    } else if (onBoat()) {
      const v = player.vehicle, big = v.type === 'yakata'; for (const [M, k, s] of [[A, 0, a], [B, 1, b]]) { M.group.scale.setScalar(BEAR_SCALE); boats.seat(v, k, M.group.position); M.group.rotation.y = v.yaw; s.man = null; s.steer = big && !k ? clamp((v.yr || 0) * 2.2, -1, 1) : 0; s.row = !big && !k ? v.stroke : undefined; s.lat = clamp((v.yr || 0) * v.v * 0.05, -0.6, 0.6); s.brace = false; s.pedal = undefined; s.acc = 0; s.speed = 0; s.moving = false; s.air = false; s.sit = 1; s.drive = k === 0; s.vx = v.wx || 0; s.vz = v.wz || 0; s.lookYaw = k ? Math.sin(time * 0.4) * 0.6 : clamp(look, -1, 1) * 0.6; s.lookPitch = 0; s.sense = 0; }
    } else if (player.mode === 'drive') {
      const v = player.vehicle, sy = Math.sin(v.yaw), cy = Math.cos(v.yaw), car = v.T.kind === 'car', q0 = seatOf(v, 0), q1 = seatOf(v, 1); A.group.scale.setScalar(BEAR_SCALE); B.group.scale.setScalar(BEAR_SCALE);
      A.group.position.set(q0.x, q0.y, q0.z); B.group.position.set(q1.x, q1.y, q1.z); A.group.rotation.y = B.group.rotation.y = v.yaw;
      const lat = clamp((v.yr || 0) * v.v * 0.07, -1, 1); v.ac = (v.ac || 0) + (((v.v - (v.v1 ?? v.v)) / Math.max(dt, 1e-3)) - (v.ac || 0)) * Math.min(1, dt * 5); v.v1 = v.v; a.man = b.man = null; a.steer = clamp(v.steer * 1.7, -1, 1); a.kit = car ? kit.show(v, dt, G.view === 2) : null; b.kit = null; for (const M of [A, B]) { M.group.rotation.order = 'YXZ'; M.group.rotation.x = car ? v.pitch || 0 : 0; M.group.rotation.z = car ? v.roll || 0 : 0; } A.neck.visible = G.view !== 2 || !car; a.lat = car ? lat : -lat * 0.3; b.lat = car ? lat : -lat * 0.3; a.acc = b.acc = clamp(v.ac, -9, 9); a.pedal = v.type === 'bicycle' ? v.spin * 0.45 : undefined; b.pedal = undefined; a.row = b.row = undefined; b.steer = 0; b.brace = true; a.brace = false;
      a.speed = 0; a.moving = false; a.air = false; a.sit = 1; a.drive = true; a.vx = sy * v.v; a.vz = cy * v.v; a.lookYaw = clamp(clamp(look, -1, 1) * 0.6 + v.steer * 0.5, -1, 1); a.lookPitch = 0; a.sense = 0;
      b.speed = 0; b.moving = false; b.air = false; b.sit = 1; b.drive = false; b.vx = a.vx; b.vz = a.vz; b.lookYaw = Math.sin(time * 0.4) * 0.5; b.lookPitch = 0; b.sense = 0;
    } else {
      A.group.scale.setScalar(BEAR_SCALE); B.group.scale.setScalar(BEAR_SCALE); for (const s of bst) { s.row = s.pedal = undefined; s.lat = s.acc = s.steer = 0; s.brace = false; }
      if (moves.on) { bst.forEach((s, i) => { const o = i ? mate : p, M = i ? B : A; if (i && net.live && !net.hide) { net.pose(B, b, footing, dt); return; } Object.assign(s, moves.st[i]); s.vx = s.vz = 0; s.drive = false; s.lookYaw = 0; s.lookPitch = 0; s.sense = 0; footing(M, s, o.x, o.y, o.z, i ? mate.yaw : player.yaw, !s.air && !s.sit && !s.plank, dt); }); if (A.group.visible || B.group.visible) { A.update(dt, a); B.update(dt, b); } return; }
      footing(A, a, p.x, p.y, p.z, player.yaw, player.ground && !sitOn, dt); a.man = moves.hold0 || manners.p[0]; b.man = moves.hold1 || manners.p[1];
      a.speed = player.speed; a.moving = player.moving; a.air = !player.ground; a.vy = player.vel.y; a.sit = player.sit ? 1 : 0; a.drive = false; a.vx = player.vel.x; a.vz = player.vel.z; a.lookYaw = shops.act ? 0 : clamp(look, -1.1, 1.1) * 0.55; a.lookPitch = shops.act ? shops.act.k === 'chat' ? -0.42 : 0.16 : story.talking ? facePitch(p) : clamp(-player.camPitch * 0.4 + 0.08, -0.3, 0.3); a.sense = G.active === 1 ? senseT / 6 : 0;
      footing(B, b, mate.x, mate.y, mate.z, mate.yaw, !sitOn, dt);
      let lb = Math.atan2(p.x - mate.x, p.z - mate.z) - mate.yaw; while (lb > Math.PI) lb -= 6.2832; while (lb < -Math.PI) lb += 6.2832;
      b.speed = mate.speed; b.moving = mate.speed > 0.3; b.air = false; b.sit = player.sit && mate.speed < 0.3 ? 1 : 0; b.drive = false; b.vx = mate.vx; b.vz = mate.vz; b.lookYaw = mate.speed > 0.3 ? 0 : clamp(lb, -1, 1) * 0.7; b.lookPitch = story.talking ? facePitch(mate) : shops.act && shops.act.seat ? 0.16 : 0; if (shops.act && shops.act.seat) b.lookYaw = Math.sin(time * 0.6) * 0.2; if (shops.act && shops.act.k === 'hold') a.drive = true; b.sense = 0;
    }
    if (sitOn) { a.air = b.air = false; a.sit = b.sit = 1; b.lookYaw *= Math.max(0, Math.sin(time * 0.45)); }
    if (net.live && !net.hide && !(net.rider && player.mode === 'drive' && !onBoat())) net.pose(B, b, footing, dt); // 相手の動き
    if (A.group.visible) { A.update(dt, a); B.update(dt, b); }
  }
  let tR = 0; const box = v => ({ id: v, x: v.x, y: v.y + 0.02, z: v.z, yaw: v.yaw, hw: v.T.W / 2 + 0.15, h: v.T.H + 0.25, hl: v.T.L / 2 + 0.2 }); // 動く物の箱（モーションブラー用）
  function render() { if (dbg.mute) return; if (dbg.cam) { const c = dbg.cam; camera.position.set(c[0], c[1], c[2]); camera.lookAt(c[3], c[4], c[5]); if (c[6]) { camera.fov = c[6]; } camera.updateProjectionMatrix(); camera.updateMatrixWorld(true); }
    if (player.mode === 'train' && ride.out) for (const b of bears) { b.group.visible = true; b.lod(camera, renderer.domElement.height); } else for (const b of bears) { const q = b.group.position, c = camera.position; b.group.visible = !(b === other() && (story.solo || net.hide)) && !(b === active() && G.view === 2 && player.mode === 'drive' && !onBoat() && player.vehicle.T.kind !== 'car') && (b === active() && G.view === 2 && player.mode === 'drive' && !onBoat() || Math.hypot(q.x - c.x, q.y + EYE * 0.8 - c.y, q.z - c.z) > 0.24); b.lod(camera, renderer.domElement.height); } /* カメラが体の中に入るときは隠す */
    const inn = !!story.stage, sf = sunL.far.shadow.needsUpdate; if (!inn) near.update(camera.position); cull.begin(renderer, camera, inn ? null : world); world.arrange(sf); props.arrange(sf); npcs.crowd.flush(camera.position, cull.seen); traffic.flush(cull.seen);
    if (post && G.quality !== 'low') { const L = [], D = player.mode === 'drive' ? player.vehicle : null, p = camera.position; if (D && D.T) L.push(box(D)); bears.forEach((b, i) => { if (b.group.visible && !D) { const q = b.group.position; L.push({ id: 'b' + i, x: q.x, y: q.y - 0.02, z: q.z, yaw: 0, hw: 0.36, h: 0.95, hl: 0.36, s: 0.3 }); } }); if (!inn) for (const c of traffic.cars.filter(c => c !== D && Math.abs(c.v || 0) > 0.5).map(c => [Math.hypot(c.x - p.x, c.z - p.z), c]).filter(q => q[0] < 60).sort((a, b) => a[0] - b[0]).slice(0, 6)) L.push(box(c[1])); post.motion.step(camera, L, time - tR); } tR = time;
    env.post.value = post && G.quality !== 'low' ? 1 : 0; if (post && G.quality !== 'low') post.render(); else renderer.render(scene, camera); }

  // ───── はじめる ─────
  function begin(cont) {
    if (!cont) { const who = G.active, dv = G.dev; wipe(); freshGame(); G.active = who; G.dev = dv; player.place(spawn.x, spawn.z, spawn.yaw); mate.x = spawn.x + 0.5; mate.z = spawn.z + 0.2; mate.y = groundY(mate.x, mate.z); }
    G.names = [($('n1').value || 'くまきち').slice(0, 8), ($('n2').value || 'こぐま').slice(0, 8)]; G.started = true; const past = cont && story.mend() && G.inn; G.inn = 0;
    Sound.init(); Sound.setMaster(G.vol);
    $('title').classList.add('hide'); $('hud').classList.remove('hide');
    playing = true; first = true; touch.show(input.device === 'touch'); lastDist = null; player.power = G.active === 0 ? 1.7 : 1; player.camYaw = player.yaw; player.camPitch = 0.22; player.camDist = CAM_D;
    setTarget(); ui.quest(); canvas.focus(); input.lock(); if (past) story.enter(); else save(); if (input.device === 'touch') try { const f = document.documentElement.requestFullscreen; if (f) { const p = f.call(document.documentElement, { navigationUI: 'hide' }); if (p && p.catch) p.catch(() => { }); } } catch (e) { /* 全画面にできなくても遊べる */ }
    if (!cont) setTimeout(() => ui.toast('日本橋', 'ここは日本じゅうの道の起点。{KeyJ} で事件帳をひらくと、歴史の事件や、音楽・美術・宗教・芸能の「まなびの旅」をえらべます。町の人にも話しかけてみよう。', '', 9000), 600);
  }
  $('n1').value = G.names[0]; $('n2').value = G.names[1]; { const bs = [...$('mseg').children], mark = () => bs.forEach((b, i) => b.classList.toggle('on', i === G.active)); bs.forEach((b, i) => { b.onclick = () => { setMain(i); mark(); }; }); mark(); }
  [...$('qseg').children].forEach(b => { b.classList.toggle('on', b.dataset.q === (G.quality === 'low' && G.lite ? 'lite' : G.quality)); b.onclick = () => { G.lite = b.dataset.q === 'lite'; G.quality = G.lite ? 'low' : b.dataset.q; [...$('qseg').children].forEach(c => c.classList.toggle('on', c === b)); applyQuality(); }; });
  const titleH = { load: loadGame, make: () => saveData(), start: () => begin(false) };
  $('start').onclick = () => hadSave ? ui.saves('new', titleH) : begin(false); $('slots').onclick = () => ui.saves('title', titleH); if ([1, 2, 3].some(i => readSlot(i))) $('slots').classList.remove('hide');
  $('cont').onclick = () => begin(true); $('netb').onclick = () => net.panel(); net.invite();
  for (const ev of ['pointerdown', 'keydown', 'touchend']) addEventListener(ev, () => { if (playing) Sound.init(); }); // コントローラーだけで始めたときは、つぎにさわったときに音が出る
  document.addEventListener('visibilitychange', () => { if (document.hidden && playing) save(); });
  try { window.claude?.hot?.snapshot(() => saveData()); } catch (e) { /* なくても動く */ }
  window.KUMA = { get post() { return post; }, sunGI, motes, sunL, near, net, passOut, cull, camera, garage, nav, setAuto, moves, stepOut, manners, shops, openSaves, loadGame, alight, probe, landmarks, enter: enterVehicle, callCar, scene, story, dbg, step, render, LM, sky: () => updateSky(0.05, true), G, player, world, props, npcs, traffic, boats, boardBoat, callBoat, offBoat, warp, setMain, mate, ui, renderer, begin, bears, metro, input, touch, startRide, ride };
  frame();
}

function boot() {
  const go = d => { try { start(d); } catch (e) { console.error(e); const l = document.getElementById('load'); if (l) l.textContent = '起動できませんでした: ' + e.message; } };
  if (window.claude?.hot?.ready) window.claude.hot.ready(go); else go(window.claude?.hot?.data ?? {});
}
boot();
