// Level 3 "For the People": the playable skate level (three.js). Song clock -> fixed-step simulation -> 3D + HUD.
import * as THREE from 'three';
import { buildLevel, V, type Level, type SongMap } from './level';
import { createSim, STEP, MAX_MULT, SIGNATURE, MOVES, DIRS, INSTRUMENT, INSTRUMENT_NAME, moveDef, type Key, type Sim, type Btn, type Dir, type Move } from './sim';
import { instrument } from './instruments';
import { botKeys } from './bot';
import { buildWorld, type World } from './world';
import { SKATERS, createSkater, type Skater, type Trick } from './skaters';
import { MOODS } from './vibe';

export interface SkateOpts { musician?: string; autoplay?: boolean; rate?: number; from?: number; nosound?: boolean; onEnd?: (s: Sim) => void }

// four buttons in a diamond like a PlayStation pad (I △ / J □ / L ○ / K ✕), directions on WASD or the arrows
type Btn4 = 'jump' | Btn;
const BTNMAP: Record<string, Btn4> = {
  Space: 'jump', KeyK: 'jump', KeyX: 'jump',
  KeyJ: 'flip', KeyZ: 'flip',
  KeyL: 'grab', KeyC: 'grab',
  KeyI: 'spec', KeyV: 'spec', KeyE: 'spec',
};
const DIRMAP: Record<string, Exclude<Dir, ''>> = {
  ArrowLeft: 'L', KeyA: 'L', ArrowRight: 'R', KeyD: 'R', ArrowUp: 'U', KeyW: 'U', ArrowDown: 'D', KeyS: 'D',
};
const DIR_ARROW: Record<string, string> = { '': '—', L: '←', R: '→', U: '↑', D: '↓' };
const MOOD_T = [0, 90, 141, 230];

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
        <div class="lg-row" data-b="jump"><i class="ps px">✕</i><kbd>K</kbd><span>Jump, on the beat</span></div>
        <div class="lg-title">In the air: hold <b class="lg-dirs"><u data-d="L">←</u><u data-d="U">↑</u><u data-d="R">→</u><u data-d="D">↓</u></b> for other tricks</div>
        <div class="lg-row" data-b="flip"><i class="ps psq">□</i><kbd>J</kbd><span class="lg-name">Kickflip</span></div>
        <div class="lg-row" data-b="grab"><i class="ps pci">○</i><kbd>L</kbd><span class="lg-name">Indy Grab</span></div>
        <div class="lg-row" data-b="spec"><i class="ps ptr">△</i><kbd>I</kbd><span class="lg-name">Signature</span></div>
      </div>
      <div class="sk-touch">
        <div class="sk-pad"><i></i><span>←↑→↓<br>hold</span></div>
        <div class="sk-btns">
          <button data-b="spec" class="ptr">△<small class="lg-name">Special</small></button>
          <button data-b="flip" class="psq">□<small class="lg-name">Flip</small></button>
          <button data-b="grab" class="pci">○<small class="lg-name">Grab</small></button>
          <button data-b="jump" class="px">✕<small>Jump</small></button>
        </div>
      </div>
    </div>
    <div class="sk-start">
      <h2>FOR THE PEOPLE</h2>
      <p>Skate down the festival on the beat. Jump on the beat, do tricks in the air, chain them into combos.</p>
      <div class="sk-pick"></div>
      <button class="sk-go">START</button>
      <div class="sk-keys">
        <div class="touch-only">Phone: <b>tap anywhere or <i class="ps px">✕</i> to jump, on the beat</b>. In the air tap <i class="ps psq">□</i> flip, <i class="ps pci">○</i> grab (hold), <i class="ps ptr">△</i> special, while your left thumb holds a direction on the pad for other tricks.</div>
        <div class="kb-only"><i class="ps px">✕</i> <kbd>K</kbd> or <kbd>SPACE</kbd>: <b>jump, on the beat</b></div>
        <div class="kb-only">In the air: <i class="ps psq">□</i> <kbd>J</kbd> flip trick, <i class="ps pci">○</i> <kbd>L</kbd> grab trick (hold), <i class="ps ptr">△</i> <kbd>I</kbd> special. Hold a direction (<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrows) for other tricks.</div>
        <table class="sk-cat"><thead><tr><th></th><th>—</th><th>←</th><th>→</th><th>↑</th><th>↓</th></tr></thead><tbody></tbody></table>
        <div>Finish the trick before you land (or it gets sloppy, or you bail). Grab your <b class="inst-name">instrument</b> in the air and jam for 8 beats: points on every beat! <i class="ps ptr">△</i> on the ground when the meter is full: FOR THE PEOPLE mode, points ×2. A PlayStation / Xbox pad works too.</div>
      </div>
    </div>
    <div class="sk-end" hidden></div>`;
  const canvas = host.querySelector('.sk-canvas') as HTMLCanvasElement;
  const $ = (q: string) => host.querySelector(q) as HTMLElement;
  const scoreEl = $('.sk-score'), multEl = $('.sk-mult'), comboEl = $('.sk-combo'), popsEl = $('.sk-pops'), hintEl = $('.sk-hint');
  const progEl = $('.sk-prog i'), hypeEl = $('.sk-hype i'), hypeBox = $('.sk-hype');
  const lane = ($('.sk-lane canvas') as HTMLCanvasElement).getContext('2d')!;

  let musician = opts.musician && SKATERS.some((s) => s.id === opts.musician) ? opts.musician : 'corentin';
  const setSig = () => {
    host.querySelectorAll('.inst-name').forEach((el) => (el.textContent = INSTRUMENT_NAME[INSTRUMENT[musician]]));
    const rows = (['flip', 'grab', 'spec'] as Btn[]).map((b) => `<tr><th><i class="ps ${b === 'flip' ? 'psq' : b === 'grab' ? 'pci' : 'ptr'}">${b === 'flip' ? '□' : b === 'grab' ? '○' : '△'}</i></th>${DIRS.map((d) => { const m = moveDef(`${b}${d}` as Move, musician); return `<td>${m.name}<small>${m.pts}${m.hold ? '+' : ''}</small></td>`; }).join('')}</tr>`);
    $('.sk-cat tbody').innerHTML = rows.join('');
  };
  const pick = $('.sk-pick');
  for (const d of SKATERS) {
    const b = document.createElement('button'); b.textContent = d.name; b.dataset.id = d.id;
    b.onclick = () => { musician = d.id; pick.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); setSig(); };
    if (d.id === musician) b.classList.add('on');
    pick.append(b);
  }

  setSig();
  const legendRows = [...host.querySelectorAll<HTMLElement>('.sk-legend .lg-row, .sk-touch [data-b]')];
  const dirMarks = [...host.querySelectorAll<HTMLElement>('.lg-dirs u')];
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
  const press = (k: Key) => { if (running) { queue.push({ k, t: songTime() }); } };
  // direction: the last one pressed that is still held (keyboard, touch pad, gamepad)
  const held: Exclude<Dir, ''>[] = [];
  let padDir: Dir = '', gpDir: Dir = '';
  const curDir = (): Dir => padDir || gpDir || held[held.length - 1] || '';
  const button = (b: Btn4, down: boolean) => {
    if (down) flash.set(b, performance.now());
    if (b === 'jump') { if (down) press('jump'); return; }
    if (down) press(`${b}${curDir()}` as Key);
    else if (b === 'grab') press('grabUp');
  };
  const onKey = (e: KeyboardEvent, down: boolean) => {
    const d = DIRMAP[e.code];
    if (d) {
      if (running) e.preventDefault();
      const i = held.indexOf(d); if (i >= 0) held.splice(i, 1);
      if (down) held.push(d);
      return;
    }
    const b = BTNMAP[e.code]; if (!b) return;
    if (running) e.preventDefault();
    if (e.repeat) return;
    button(b, down);
  };
  const kd = (e: KeyboardEvent) => onKey(e, true), ku = (e: KeyboardEvent) => onKey(e, false);
  addEventListener('keydown', kd); addEventListener('keyup', ku);
  addEventListener('blur', () => (held.length = 0));
  // touch: a thumb pad for the direction (slide around it), four buttons in a diamond
  host.querySelectorAll<HTMLButtonElement>('.sk-touch [data-b]').forEach((el) => {
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); button(el.dataset.b as Btn4, true); });
    el.addEventListener('pointerup', (e) => { e.preventDefault(); button(el.dataset.b as Btn4, false); });
    el.addEventListener('pointercancel', () => button(el.dataset.b as Btn4, false));
  });
  {
    const padEl = $('.sk-pad'), knob = $('.sk-pad i');
    let padId = -1;
    const padMove = (e: PointerEvent) => {
      const r = padEl.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const len = Math.hypot(dx, dy), max = r.width * 0.32;
      padDir = len < r.width * 0.14 ? '' : Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'L' : 'R') : dy < 0 ? 'U' : 'D';
      const k = Math.min(1, max / Math.max(len, 1e-6));
      knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    };
    padEl.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); padId = e.pointerId; padEl.setPointerCapture(e.pointerId); padMove(e); });
    padEl.addEventListener('pointermove', (e) => { if (e.pointerId === padId) padMove(e); });
    const padUp = (e: PointerEvent) => { if (e.pointerId !== padId) return; padId = -1; padDir = ''; knob.style.transform = ''; };
    padEl.addEventListener('pointerup', padUp); padEl.addEventListener('pointercancel', padUp);
  }
  canvas.addEventListener('pointerdown', () => { flash.set('jump', performance.now()); press('jump'); });
  // gamepad (PlayStation / Xbox layout): ✕/A jump, □/X flip, ○/B grab, △/Y special; d-pad or left stick
  const gpPrev: boolean[] = [];
  function pollPad() {
    const gp = navigator.getGamepads?.().find((g) => g && g.connected); if (!gp) return;
    const bt = (i: number) => !!gp.buttons[i]?.pressed;
    const ax = gp.axes[0] ?? 0, ay = gp.axes[1] ?? 0;
    gpDir = bt(14) ? 'L' : bt(15) ? 'R' : bt(12) ? 'U' : bt(13) ? 'D' : Math.hypot(ax, ay) < 0.5 ? '' : Math.abs(ax) > Math.abs(ay) ? (ax < 0 ? 'L' : 'R') : ay < 0 ? 'U' : 'D';
    ([[0, 'jump'], [2, 'flip'], [1, 'grab'], [3, 'spec']] as [number, Btn4][]).forEach(([i, b]) => {
      const now = bt(i); if (now !== !!gpPrev[i]) button(b, now); gpPrev[i] = now;
    });
  }

  function start() {
    scene.remove(player.root);
    player = createSkater(SKATERS.find((d) => d.id === musician)!); scene.add(player.root);
    placeBand();
    W.pickups.forEach((p) => { p.clear(); const ins = instrument(INSTRUMENT[musician], SKATERS.find((d) => d.id === musician)!.deck); ins.scale.setScalar(1.8); p.add(ins); p.add(W.pickupHalo()); });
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
  const instName = () => INSTRUMENT_NAME[INSTRUMENT[musician]];
  const HINTS: [number, number, string | (() => string)][] = [
    [1, 9, 'Get ready: it starts on the beat…'],
    [9.5, 20, '✕ (K / SPACE / tap): jump over the crates ON THE BEAT'],
    [20.5, 26.5, 'Kickers! In the air: □ flip  ○ grab  △ special. Hold a direction for other tricks'],
    [26.5, 30, () => `Grab your ${instName()} up there: JAM for 8 beats!`],
    [32, 42, 'Finish the trick before you land, or you bail!'],
    [44, 52, 'Staccato! Hop the band gear on every stab, some on the half-beat (pink dots)'],
    [60, 66, 'Jump onto the rails and barriers to grind'],
    [88.5, 96, 'Chorus: big airs! ↑□ frontflip, ↓□ backflip fit in the big ones'],
    [L.T.launch - 3, L.T.launch + 0.5, 'Hold on: TO THE TOWER!'],
    [L.T.cables, L.T.cables + 6, 'SAX SOLO! Grind the cables over the crowd, jump the seagulls'],
    [L.T.catwalk, L.T.catwalk + 5, 'Down the catwalk to the stage!'],
    [L.T.crowd, L.T.crowd + 5, 'Wheels off: CROWDSURF! Mind the security'],
    [L.T.pipe, L.T.pipe + 6, 'Half-pipe! Jump at the top of each wall ON THE BEAT'],
  ];

  function handleEvents() {
    for (; evIdx < sim.events.length; evIdx++) {
      const e = sim.events[evIdx];
      if (e.type === 'judge') pop(e.text, e.text === 'PERFECT' ? 'perfect' : e.text === 'SLOPPY' ? 'lost' : 'good', 700);
      else if (e.type === 'bank' && e.value) pop(`+${fmt(e.value)}`, 'bank', 1500);
      else if (e.type === 'bail') pop(e.text, 'bail', 1300);
      else if (e.type === 'lost') pop(`Combo lost (${fmt(e.value ?? 0)})`, 'lost', 1300);
      else if (e.type === 'launch' || e.type === 'hype' || e.type === 'wheels') pop(e.text, 'big', 2200);
      else if (e.type === 'jam') pop(e.text, e.value ? 'jam' : 'big', e.value ? 700 : 2200);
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
    else if (!s.trick && t < s.jamUntil && s.mode !== 'pipe') { tr = 'jam'; k = 0.5; }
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
    {
      const beatK = Math.max(0, 1 - Math.abs(L.nearestBeat(t).d) / 0.12);
      W.pickups.forEach((p, i) => { p.visible = !sim.pickups.has(i); p.rotation.y = t * 2.5; p.scale.setScalar(1 + 0.15 * beatK); });
      for (const g of W.gear) { g.scale.y = 1 + 0.08 * beatK; const r = g.getObjectByName('ring') as THREE.Mesh; if (r) (r.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.6 * beatK; }
    }
    W.birds.forEach((b, i) => b.wings.forEach((wg, j) => (wg.rotation.x = (j ? 1 : -1) * Math.sin(t * 14 + i) * 0.7)));
    band.forEach((b, i) => b.pose(i % 2 ? 'airguitar' : null, 0.2 + ((t * 0.7 + i * 0.13) % 0.6), t));
    if (fwT > 0) fireworks(t - fwT);
    // HUD: the trick each button gives with the direction held now, green when it still fits before landing
    pollPad();
    {
      const inAir = sim.mode === 'air' || (sim.mode === 'pipe' && sim.airA > 0 && t - sim.airT0 < sim.airA);
      const left = inAir ? sim.airT0 + sim.airA - t : 0;
      const dir = curDir();
      const nowP = performance.now();
      for (const r of legendRows) {
        const b = r.dataset.b as Btn4;
        let fit: boolean;
        if (b === 'jump') fit = sim.mode === 'ride' || sim.mode === 'grind' || (sim.mode === 'pipe' && !inAir);
        else {
          const def = moveDef(`${b}${dir}` as Move, musician);
          fit = inAir && !sim.trick && left > (def.hold ? 0.25 : def.beats) * L.B;
          if (b === 'spec' && !inAir && sim.hype >= 1 && sim.t >= sim.hypeUntil) fit = true;
          const name = b === 'spec' && !inAir && sim.hype >= 1 ? 'FOR THE PEOPLE ×2' : def.name;
          const nameEl = r.querySelector('.lg-name'); if (nameEl && nameEl.textContent !== name) nameEl.textContent = name;
        }
        r.classList.toggle('fit', fit);
        r.classList.toggle('hit', nowP - (flash.get(b) ?? -1e9) < 180);
      }
      for (const u of dirMarks) u.classList.toggle('on', u.dataset.d === dir);
    }
    scoreEl.textContent = fmt(sim.score);
    progEl.style.width = `${Math.min(100, (t / L.T.end) * 100)}%`;
    const c = sim.combo;
    comboEl.innerHTML = c.names.length ? `<span>${c.names.slice(-5).join(' + ')}</span><b>${fmt(c.pot)} × ${Math.min(MAX_MULT, Math.max(1, c.mult))}</b>` : '';
    multEl.textContent = sim.t < sim.hypeUntil ? 'FOR THE PEOPLE ×2' : '';
    hypeEl.style.width = `${sim.hype * 100}%`; hypeBox.classList.toggle('full', sim.hype >= 1); hypeBox.classList.toggle('on', sim.t < sim.hypeUntil);
    const hint = HINTS.find(([a, b]) => t >= a && t < b);
    hintEl.textContent = running && hint ? (typeof hint[2] === 'function' ? hint[2]() : hint[2]) : ''; hintEl.classList.toggle('show', !!(running && hint));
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
