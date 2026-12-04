// Level 3 "For the People": the playable skate level (three.js). Song clock -> fixed-step simulation -> 3D + HUD.
import * as THREE from 'three';
import { buildLevel, V, type Level, type SongMap } from './level';
import { createSim, STEP, MAX_MULT, TRICK, SIGNATURE, type Key, type Sim } from './sim';
import { botKeys } from './bot';
import { buildWorld, type World } from './world';
import { SKATERS, createSkater, type Skater, type Trick } from './skaters';
import { MOODS } from './vibe';

export interface SkateOpts { musician?: string; autoplay?: boolean; rate?: number; from?: number; nosound?: boolean; onEnd?: (s: Sim) => void }

const KEYMAP: Record<string, Key> = {
  Space: 'jump', KeyJ: 'jump',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowDown: 'down', KeyS: 'down', ArrowUp: 'up', KeyW: 'up',
  KeyE: 'special', ShiftLeft: 'special', ShiftRight: 'special', KeyK: 'special',
  KeyQ: 'hype', Enter: 'hype', KeyH: 'hype',
};
const MOOD_T = [0, 92, 178, 232];

export async function startSkate(host: HTMLElement, opts: SkateOpts = {}) {
  const map: SongMap = await (await fetch('/game/levels/for-the-people.json')).json();
  const L = buildLevel(map);
  const lite = matchMedia('(pointer: coarse)').matches || innerWidth < 700;

  // ---- DOM
  host.classList.add('skate-host');
  host.innerHTML = `
    <canvas class="sk-canvas"></canvas>
    <div class="sk-hud">
      <div class="sk-top"><div class="sk-score">0</div><div class="sk-prog"><i></i><b>☀</b><b>☾</b></div><div class="sk-mult"></div></div>
      <div class="sk-combo"></div>
      <div class="sk-pops"></div>
      <div class="sk-hint"></div>
      <div class="sk-lane"><canvas width="360" height="44"></canvas></div>
      <div class="sk-hype"><i></i><span>FOR THE PEOPLE</span></div>
      <div class="sk-legend">
        <div class="lg-row" data-k="jump"><kbd>SPACE</kbd><span>Jump, on the beat</span></div>
        <div class="lg-title">In the air</div>
        <div class="lg-row" data-k="left"><kbd>←</kbd><span>Kickflip</span></div>
        <div class="lg-row" data-k="right"><kbd>→</kbd><span>360 Shove-it</span></div>
        <div class="lg-row" data-k="down"><kbd>↓</kbd><span>Grab (hold)</span></div>
        <div class="lg-row" data-k="up"><kbd>↑</kbd><span>Back/Frontflip (big air)</span></div>
        <div class="lg-row" data-k="special"><kbd>E</kbd><span class="sig-name">Signature</span></div>
        <div class="lg-row" data-k="hype"><kbd>Q</kbd><span>FOR THE PEOPLE ×2</span></div>
      </div>
      <div class="sk-touch">
        <div class="sk-tl"><button data-k="left">←<small>Kickflip</small></button><button data-k="up">↑<small>Flip</small></button><button data-k="right">→<small>Shove-it</small></button><button data-k="down">↓<small>Grab</small></button><button data-k="special">★<small class="sig-name">Special</small></button><button data-k="hype">⚡<small>Mode</small></button></div>
        <button class="sk-jump" data-k="jump">JUMP</button>
      </div>
    </div>
    <div class="sk-start">
      <h2>FOR THE PEOPLE</h2>
      <p>Skate down the festival on the beat. Jump on the beat, do tricks in the air, chain them into combos.</p>
      <div class="sk-pick"></div>
      <button class="sk-go">START</button>
      <div class="sk-keys">
        <div><kbd>SPACE</kbd> or tap: jump, on the beat</div>
        <div><b>In the air</b> (finish the trick before you land, or you bail!)</div>
        <div><kbd>←</kbd> Kickflip <kbd>→</kbd> 360 Shove-it <kbd>↓</kbd> Grab (hold)</div>
        <div><kbd>↑</kbd> Backflip / Frontflip: only in big airs (kickers) <kbd>E</kbd> <span class="sig-name">signature trick</span>: big airs</div>
        <div><kbd>Q</kbd> when the meter is full: FOR THE PEOPLE mode, points ×2</div>
        <div>The keys light up green when the trick still fits before landing.</div>
      </div>
    </div>
    <div class="sk-end" hidden></div>`;
  const canvas = host.querySelector('.sk-canvas') as HTMLCanvasElement;
  const $ = (q: string) => host.querySelector(q) as HTMLElement;
  const scoreEl = $('.sk-score'), multEl = $('.sk-mult'), comboEl = $('.sk-combo'), popsEl = $('.sk-pops'), hintEl = $('.sk-hint');
  const progEl = $('.sk-prog i'), hypeEl = $('.sk-hype i'), hypeBox = $('.sk-hype');
  const lane = ($('.sk-lane canvas') as HTMLCanvasElement).getContext('2d')!;

  let musician = opts.musician && SKATERS.some((s) => s.id === opts.musician) ? opts.musician : 'corentin';
  const setSig = () => host.querySelectorAll('.sig-name').forEach((el) => (el.textContent = (el.closest('.sk-touch') ? '' : '') + SIGNATURE[musician].name));
  const pick = $('.sk-pick');
  for (const d of SKATERS) {
    const b = document.createElement('button'); b.textContent = d.name; b.dataset.id = d.id;
    b.onclick = () => { musician = d.id; pick.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); setSig(); };
    if (d.id === musician) b.classList.add('on');
    pick.append(b);
  }

  setSig();
  const legendRows = [...host.querySelectorAll<HTMLElement>('.sk-legend .lg-row, .sk-touch [data-k]')];
  const flash = new Map<string, number>();
  // ---- three.js
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !lite, preserveDrawingBuffer: !!opts.autoplay });
  renderer.setPixelRatio(Math.min(lite ? 1.5 : 2, devicePixelRatio));
  renderer.shadowMap.enabled = !lite;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#fde9b0', 70, 330);
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 1400);
  const hemi = new THREE.HemisphereLight('#fff', '#888', 1.2); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff', 2); sun.castShadow = !lite; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 12, bottom: -10, far: 80 });
  scene.add(sun, sun.target);
  const W: World = buildWorld(L, scene, lite);

  let player: Skater = createSkater(SKATERS.find((d) => d.id === musician)!);
  scene.add(player.root);
  // the rest of the band plays on the stage
  let band: Skater[] = [];
  const placeBand = () => {
    band.forEach((b) => W.band.remove(b.root));
    band = SKATERS.filter((d) => d.id !== musician).map((d, i) => {
      const s = createSkater(d); s.board.visible = false;
      s.root.position.set(-9 + i * 3, 0, (i % 2) * 0.8); W.band.add(s.root); return s;
    });
  };

  // ---- state
  let sim: Sim = createSim(L, musician);
  let evIdx = 0;
  let running = false, ended = false;
  const audio = new Audio('/game/audio/for-the-people.mp3'); audio.preload = 'auto';
  const virtual = !!opts.autoplay || !!opts.nosound;
  const rate = opts.rate ?? 1;
  let clock0 = 0, lastA = -1, lastAPerf = 0;
  const queue: { k: Key; t: number }[] = [];
  const inputs: [number, Key][] = []; // for replays: [step index, key]
  let stepN = 0;

  const songTime = () => {
    if (virtual) return (performance.now() - clock0) / 1000 * rate;
    const a = audio.currentTime;
    if (a !== lastA) { lastA = a; lastAPerf = performance.now(); return a; }
    return audio.paused ? a : a + (performance.now() - lastAPerf) / 1000;
  };
  const press = (k: Key) => { if (running) { queue.push({ k, t: songTime() }); flash.set(k, performance.now()); } };
  const onKey = (e: KeyboardEvent, down: boolean) => {
    const k = KEYMAP[e.code]; if (!k) return;
    if (running) e.preventDefault();
    if (e.repeat) return;
    if (down) press(k); else if (k === 'down') press('downUp');
  };
  const kd = (e: KeyboardEvent) => onKey(e, true), ku = (e: KeyboardEvent) => onKey(e, false);
  addEventListener('keydown', kd); addEventListener('keyup', ku);
  host.querySelectorAll<HTMLButtonElement>('.sk-touch [data-k]').forEach((b) => {
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); press(b.dataset.k as Key); });
    if (b.dataset.k === 'down') b.addEventListener('pointerup', () => press('downUp'));
  });
  canvas.addEventListener('pointerdown', () => press('jump'));

  function start() {
    scene.remove(player.root);
    player = createSkater(SKATERS.find((d) => d.id === musician)!); scene.add(player.root);
    placeBand();
    sim = createSim(L, musician); evIdx = 0; queue.length = 0; inputs.length = 0; stepN = 0; ended = false;
    popsEl.innerHTML = '';
    W.notes.forEach((n) => (n.visible = true));
    $('.sk-start').hidden = true; ($('.sk-end') as HTMLElement).hidden = true;
    const from = opts.from ?? 0;
    // fast-forward (testing): the bot plays up to `from`
    while (sim.t < from) { sim.step(botKeys(L, sim, musician)); stepN++; }
    evIdx = sim.events.length;
    if (virtual) clock0 = performance.now() - (from / rate) * 1000;
    else { audio.currentTime = from; audio.play().catch(() => {}); }
    running = true;
  }
  ($('.sk-go') as HTMLButtonElement).onclick = start;
  if (opts.autoplay) start();

  // ---- HUD helpers
  const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
  const pop = (text: string, cls: string, life = 1100) => {
    const d = document.createElement('div'); d.className = `sk-pop ${cls}`; d.textContent = text; popsEl.append(d);
    setTimeout(() => d.remove(), life);
    while (popsEl.children.length > 6) popsEl.firstChild!.remove();
  };
  const HINTS: [number, number, string][] = [
    [1, 9, 'Get ready: it starts on the beat…'],
    [9.5, 20, 'SPACE / tap: jump over the crates ON THE BEAT'],
    [20.5, 32, 'Kickers! In the air: ← kickflip  → shove-it  ↓ grab  ↑ flip  E signature'],
    [32, 42, 'Land the trick before you touch down, or you bail!'],
    [44, 52, 'Staccato! Hop the beer cups on every stab, some sit on the half-beat (pink dots)'],
    [60, 66, 'Jump onto the rails and barriers to grind'],
    [88.5, 96, 'Chorus: big airs! Flips fit in the big ones'],
    [L.T.launch - 3, L.T.launch + 0.5, 'Hold on: TO THE TOWER!'],
    [L.T.cables, L.T.cables + 6, 'Grind the cables over the crowd! Jump the seagulls'],
    [L.T.crowd, L.T.crowd + 5, 'Wheels off: CROWDSURF! Mind the security'],
    [L.T.pipe, L.T.pipe + 6, 'Half-pipe! Jump at the top of each wall ON THE BEAT'],
  ];

  function handleEvents() {
    for (; evIdx < sim.events.length; evIdx++) {
      const e = sim.events[evIdx];
      if (e.type === 'judge') pop(e.text, e.text === 'PERFECT' ? 'perfect' : 'good', 700);
      else if (e.type === 'bank' && e.value) pop(`+${fmt(e.value)}`, 'bank', 1500);
      else if (e.type === 'bail') pop(e.text, 'bail', 1300);
      else if (e.type === 'lost') pop(`Combo lost (${fmt(e.value ?? 0)})`, 'lost', 1300);
      else if (e.type === 'launch' || e.type === 'hype' || e.type === 'wheels') pop(e.text, 'big', 2200);
      else if (e.type === 'bank' && !e.value) pop(e.text, 'big', 4000);
    }
  }

  function drawLane(t: number) {
    const c = lane, w = 360, h = 44; c.clearRect(0, 0, w, h);
    c.fillStyle = 'rgba(27,16,48,0.55)'; c.beginPath(); c.roundRect(0, 0, w, h, 22); c.fill();
    const ahead = 4 * L.B, px = (w - 40) / ahead, x0 = 30;
    const nb = L.nearestBeat(t);
    for (let i = nb.i - 1; i < nb.i + 7; i++) {
      const bt = L.beatAt(i); const x = x0 + (bt - t) * px; if (x < 10 || x > w - 6) continue;
      c.fillStyle = 'rgba(253,243,225,0.45)'; c.fillRect(x - 1, 12, 2, 20);
      const xh = x + ((L.beatAt(i + 1) - bt) / 2) * px; if (xh < w - 6) { c.fillStyle = 'rgba(253,243,225,0.2)'; c.fillRect(xh - 1, 17, 2, 10); }
    }
    for (const cue of L.cues) {
      if (cue.t < t - 0.3 || cue.t > t + ahead) continue;
      const x = x0 + (cue.t - t) * px; if (x < 10) continue;
      const big = cue.kind === 'kicker' || cue.kind === 'mega' || cue.kind === 'launch';
      const opt = cue.kind === 'rail' || cue.kind === 'rack';
      const hop = cue.kind === 'hop';
      c.fillStyle = big ? '#6cbc92' : opt ? '#fcc400' : hop ? '#ff4fd8' : '#ce460a';
      c.beginPath(); c.arc(x, h / 2, big ? 9 : hop ? 5.5 : 7, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#3a140c'; c.lineWidth = 2; c.stroke();
    }
    const pulse = Math.max(0, 1 - Math.abs(nb.d) / 0.12);
    c.strokeStyle = '#ffec00'; c.lineWidth = 3 + 3 * pulse; c.beginPath(); c.arc(x0, h / 2, 12 + 3 * pulse, 0, Math.PI * 2); c.stroke();
  }

  // ---- moods (sky, light, fog) along the song
  const tmpA = new THREE.Color(), tmpB = new THREE.Color();
  const mix = (a: string, b: string, u: number) => tmpA.set(a).lerp(tmpB.set(b), u).clone();
  function setMood(t: number) {
    let k = 0; while (k < MOOD_T.length - 1 && t >= MOOD_T[k + 1]) k++;
    const a = MOODS[k], b = MOODS[Math.min(MOODS.length - 1, k + 1)];
    const span = k < MOOD_T.length - 1 ? MOOD_T[k + 1] - MOOD_T[k] : 1;
    const u = k < MOOD_T.length - 1 ? Math.max(0, Math.min(1, (t - MOOD_T[k] - span * 0.55) / (span * 0.45))) : 0;
    const sm = (W.sky.material as THREE.ShaderMaterial).uniforms;
    sm.top.value.copy(mix(a.sky[0], b.sky[0], u)); sm.mid.value.copy(mix(a.sky[1], b.sky[1], u)); sm.bot.value.copy(mix(a.sky[2], b.sky[2], u));
    (scene.fog as THREE.Fog).color.copy(mix(a.fog, b.fog, u));
    hemi.color.copy(mix(a.hemiTop, b.hemiTop, u)); hemi.groundColor.copy(mix(a.hemiBot, b.hemiBot, u)); hemi.intensity = a.hemiI + (b.hemiI - a.hemiI) * u;
    sun.color.copy(mix(a.sun, b.sun, u)); sun.intensity = a.sunI + (b.sunI - a.sunI) * u;
    const nightness = a.night + (b.night - a.night) * u;
    W.night.visible = nightness > 0.6;
  }

  // ---- camera
  const camPos = new THREE.Vector3(0, 70, 14), camLook = new THREE.Vector3();
  let camY = 0;
  function placeCamera(t: number, dt: number) {
    const sec = L.section(t);
    let target: THREE.Vector3, look: THREE.Vector3;
    if (t >= L.T.pipe - 0.4) {
      const P = L.pipe;
      const lift = Math.max(0, sim.y - P.y - 5) * 0.6;
      target = new THREE.Vector3(P.x + (sim.x - P.x) * 0.35, P.y + 4 + lift, 15.5); look = new THREE.Vector3(P.x + (sim.x - P.x) * 0.3, P.y + 3.6 + lift, -2);
    } else {
      const gy = L.groundAt(sim.x, t) ?? sim.y;
      const air = Math.max(0, sim.y - gy);
      camY += ((sim.y - air * 0.45) - camY) * Math.min(1, dt * 4);
      const zoom = Math.min(7, air * 0.45);
      const z = sec === 'cables' ? 15 : sec === 'crowdsurf' ? 11 : 13.5;
      const yOff = sec === 'cables' ? 1.2 : 3;
      target = new THREE.Vector3(sim.x + 5, camY + yOff + zoom * 0.6, z + zoom);
      look = new THREE.Vector3(sim.x + 4, camY + 1.3 + air * 0.5, 0);
    }
    const k = Math.min(1, dt * 5);
    camPos.lerp(target, k); camLook.lerp(look, k);
    camera.position.copy(camPos); camera.lookAt(camLook);
    sky.position.copy(camera.position);
    sun.position.set(sim.x - 15, sim.y + 25, 20); sun.target.position.set(sim.x, sim.y, 0);
  }
  const sky = W.sky;

  // ---- skater pose from the simulation
  function poseSkater(t: number) {
    const s = sim, B = L.B;
    let tr: Trick | null = null, k = 0;
    if (s.mode === 'end') { tr = 'airguitar'; k = 0.2 + ((t * 0.6) % 0.6); }
    else if (s.mode === 'bail') { tr = 'bail'; k = Math.min(0.95, 0.08 + (t - s.bailT) / (2 * B) * 0.85); }
    else if (s.trick) { tr = s.trick.def.anim as Trick; const p = Math.min(1, (t - s.trick.t0) / s.trick.dur); k = s.trick.def.anim === 'grab' && s.grabbing ? 0.2 + Math.min(0.3, p * 0.3) : 0.12 + 0.76 * p; }
    else if (s.mode === 'air' || (s.mode === 'pipe' && s.airA > 0 && t - s.airT0 < s.airA)) { tr = 'ollie'; k = 0.15 + 0.7 * Math.min(1, s.airA ? (t - s.airT0) / s.airA : 0.5); }
    else if (s.mode === 'grind') { tr = 'grind'; k = 0.5; }
    else if (L.section(t) === 'cables' && s.mode === 'ride') { tr = 'grind'; k = 0.5; }
    else if (s.wheelsOff && s.mode === 'ride' && t < L.T.pipe) { tr = 'surf'; k = 0.5; }
    player.pose(tr, k, t);
    player.rail.visible = false;
    const onRamp = s.mode === 'ride' ? W.rampY(s.x) : 0;
    const zTarget = s.mode === 'grind' ? W.railZ(s.x) : 0;
    player.root.position.set(s.x, s.y + onRamp, player.root.position.z + (zTarget - player.root.position.z) * 0.25);
    player.root.rotation.set(0, s.facing < 0 ? Math.PI : 0, (s.facing < 0 ? -1 : 1) * (s.angle + (onRamp ? 0.35 : 0)));
    if (s.wheelsOff && t < L.T.pipe) { /* surf pose hides the wheels itself */ }
  }

  // ---- loop
  let lastPerf = performance.now();
  let fwT = -1;
  renderer.setAnimationLoop(() => {
    const now = performance.now(), dt = Math.min(0.1, (now - lastPerf) / 1000); lastPerf = now;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    let t = running ? songTime() : 0;
    if (running) {
      let guard = 0;
      while (sim.t + STEP <= t && guard++ < 2000) {
        const keys: Key[] = [];
        while (queue.length && queue[0].t <= sim.t + STEP) keys.push(queue.shift()!.k);
        if (opts.autoplay) keys.push(...botKeys(L, sim, musician));
        for (const k of keys) inputs.push([stepN, k]);
        sim.step(keys); stepN++;
      }
      t = sim.t;
      handleEvents();
      if (sim.mode === 'end' && !ended) { ended = true; fwT = t; showEnd(); }
    }
    setMood(t);
    poseSkater(t);
    placeCamera(t, dt);
    // notes, birds, band, fireworks
    W.notes.forEach((n, i) => { n.visible = !sim.taken.has(i); n.rotation.y = t * 3 + i; });
    W.birds.forEach((b, i) => b.wings.forEach((wg, j) => (wg.rotation.x = (j ? 1 : -1) * Math.sin(t * 14 + i) * 0.7)));
    band.forEach((b, i) => b.pose(i % 2 ? 'airguitar' : null, 0.2 + ((t * 0.7 + i * 0.13) % 0.6), t));
    if (fwT > 0) fireworks(t - fwT);
    // HUD: which tricks still fit before landing
    {
      const inAir = sim.mode === 'air' || (sim.mode === 'pipe' && sim.airA > 0 && t - sim.airT0 < sim.airA);
      const left = inAir ? sim.airT0 + sim.airA - t : 0;
      const fits: Record<string, boolean> = {
        jump: sim.mode === 'ride' || sim.mode === 'grind' || (sim.mode === 'pipe' && !inAir),
        left: inAir && !sim.trick && left > TRICK.left.beats * L.B, right: inAir && !sim.trick && left > TRICK.right.beats * L.B,
        down: inAir && !sim.trick && left > 0.25 * L.B, up: inAir && !sim.trick && left > TRICK.up.beats * L.B,
        special: inAir && !sim.trick && left > SIGNATURE[musician].beats * L.B, hype: sim.hype >= 1,
      };
      const nowP = performance.now();
      for (const r of legendRows) {
        const k = r.dataset.k!;
        r.classList.toggle('fit', !!fits[k]);
        r.classList.toggle('hit', nowP - (flash.get(k) ?? -1e9) < 180);
      }
    }
    scoreEl.textContent = fmt(sim.score);
    progEl.style.width = `${Math.min(100, (t / L.T.end) * 100)}%`;
    const c = sim.combo;
    comboEl.innerHTML = c.names.length ? `<span>${c.names.slice(-5).join(' + ')}</span><b>${fmt(c.pot)} × ${Math.min(MAX_MULT, Math.max(1, c.mult))}</b>` : '';
    multEl.textContent = sim.t < sim.hypeUntil ? 'FOR THE PEOPLE ×2' : '';
    hypeEl.style.width = `${sim.hype * 100}%`; hypeBox.classList.toggle('full', sim.hype >= 1); hypeBox.classList.toggle('on', sim.t < sim.hypeUntil);
    const hint = HINTS.find(([a, b]) => t >= a && t < b);
    hintEl.textContent = running && hint ? hint[2] : ''; hintEl.classList.toggle('show', !!(running && hint));
    if (running) drawLane(t);
    renderer.render(scene, camera);
  });

  function fireworks(dt: number) {
    const pts = W.fireworks; const pos = pts.geometry.attributes.position as THREE.BufferAttribute;
    const P = L.pipe; (pts.material as THREE.PointsMaterial).opacity = 1;
    for (let i = 0; i < pos.count; i++) {
      const burst = i % 10, life = (dt * 0.9 + burst * 0.37) % 2.2;
      const a = i * 2.399, e = (i * 0.7) % 3.14 - 1.57, r = life * 9;
      const cx = P.x - 14 + burst * 3, cy = P.y + 16 + (burst % 3) * 4;
      pos.setXYZ(i, cx + Math.cos(a) * Math.cos(e) * r, cy + Math.sin(e) * r - life * life * 2, -12 + Math.sin(a) * Math.cos(e) * r);
    }
    pos.needsUpdate = true;
  }

  function showEnd() {
    const end = $('.sk-end'); end.hidden = false;
    end.innerHTML = `<h2>FOR THE PEOPLE!</h2>
      <p class="sk-big">${fmt(sim.score)}</p>
      <p>Best combo ${fmt(sim.best)} · Notes ${sim.notes}/${L.notes.length} · Perfect jumps ${sim.perfects} · Bails ${sim.bails}</p>
      <button class="sk-again">PLAY AGAIN</button>`;
    ($('.sk-again') as HTMLButtonElement).onclick = () => { audio.pause(); start(); };
    opts.onEnd?.(sim);
    (window as any).skateResult = { score: sim.score, bails: sim.bails, notes: sim.notes, perfects: sim.perfects, inputs: inputs.length };
  }

  return { get sim() { return sim; }, L, inputs, stop: () => { renderer.setAnimationLoop(null); audio.pause(); removeEventListener('keydown', kd); removeEventListener('keyup', ku); } };
}

export type { Level };
void V;
