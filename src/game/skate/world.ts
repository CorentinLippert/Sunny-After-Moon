// The 3D festival for level 3, built from the level data: scaffold track, kickers, rails, obstacles, notes,
// tents and rides in the background, the crowd, the sound tower, the cables, the main stage with the half-pipe.
import * as THREE from 'three';
import { V, type Level } from './level';
import { part, roundBox, toon, sphere, capsule } from './toon';
import { gear } from './instruments';

export const PAL = ['#ffec00', '#fcc400', '#6cbc92', '#ce460a', '#b2cc3c', '#96261b'];
const TEES = [...PAL, '#2b3a78', '#fdf3e1', '#222222', '#e0607a', '#7a4ab8'];
const TONES = ['#f0c7a9', '#c9906c', '#8d5a3b', '#e5b08e', '#5e3a24'];

export interface World {
  group: THREE.Group;
  sky: THREE.Mesh;
  night: THREE.Group; // lasers + beams
  glow: THREE.MeshBasicMaterial[];
  notes: THREE.Object3D[];
  birds: { obj: THREE.Object3D; wings: THREE.Object3D[] }[];
  gear: THREE.Group[]; // staccato obstacles (pulse on the beat)
  pickups: THREE.Group[]; // jam pick-ups
  pickupHalo(): THREE.Object3D;
  crowdHands: THREE.InstancedMesh[];
  /** extra height of the kickers' ramps under the skater (visual only) */
  rampY(x: number): number;
  railZ(x: number): number;
  fireworks: THREE.Points;
  band: THREE.Group;
}

function textTex(lines: [string, string][], w = 1024, h = 256, bg = '#3a140c') {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.lineJoin = 'round';
  lines.forEach(([txt, col], i) => {
    let size = i ? h * 0.22 : h * 0.42;
    g.font = `900 ${size}px system-ui, sans-serif`;
    const wd = g.measureText(txt).width; if (wd > w * 0.92) { size *= (w * 0.92) / wd; g.font = `900 ${size}px system-ui, sans-serif`; }
    const y = lines.length === 1 ? h * 0.66 : i ? h * 0.86 : h * 0.5;
    g.lineWidth = h * 0.05; g.strokeStyle = '#1b0a06'; g.strokeText(txt, w / 2, y); g.fillStyle = col; g.fillText(txt, w / 2, y);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function ledTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 476;
  const g = c.getContext('2d')!;
  g.fillStyle = '#140c2a'; g.fillRect(0, 0, 1024, 476);
  g.beginPath(); g.arc(512, 520, 300, Math.PI, 0); g.fillStyle = '#fcc400'; g.fill();
  g.beginPath(); g.arc(800, 110, 66, 0, Math.PI * 2); g.fillStyle = '#fdf3e1'; g.fill();
  g.beginPath(); g.arc(826, 96, 58, 0, Math.PI * 2); g.fillStyle = '#140c2a'; g.fill();
  g.textAlign = 'center'; g.lineWidth = 16; g.strokeStyle = '#3a140c';
  g.font = '900 100px system-ui, sans-serif'; g.strokeText('FOR THE PEOPLE', 512, 250); g.fillStyle = '#ffec00'; g.fillText('FOR THE PEOPLE', 512, 250);
  g.font = '900 58px system-ui, sans-serif'; g.strokeText('SUNNY AFTER MOON', 512, 340); g.fillStyle = '#6cbc92'; g.fillText('SUNNY AFTER MOON', 512, 340);
  for (let x = 0; x < 1024; x += 6) for (let y = 0; y < 476; y += 6) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + 4, y, 2, 6); g.fillRect(x, y + 4, 6, 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function buildWorld(L: Level, scene: THREE.Scene, lite: boolean): World {
  const group = new THREE.Group(); scene.add(group);
  const night = new THREE.Group(); group.add(night);
  const glowMats: THREE.MeshBasicMaterial[] = [];
  const glow = (color: string, opacity = 1) => { const m = new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 }); glowMats.push(m); return m; };
  let seed = 11; const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  const T = L.T, XL = V * T.launch + 4, xc0 = V * T.cables, xcw = V * T.catwalk, xc1 = V * T.crowd, P = L.pipe;
  const XEND = P.x + 70, XSTART = -80;

  // ---- sky dome (gradient set per frame by the mood)
  const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color('#5aa9e6') }, mid: { value: new THREE.Color('#9fd3f0') }, bot: { value: new THREE.Color('#fff1b8') } },
    vertexShader: 'varying vec3 vp; void main(){ vp = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying vec3 vp;
      void main(){ float h = clamp(vp.y * 1.6, -0.2, 1.0); vec3 c = h < 0.25 ? mix(bot, mid, smoothstep(-0.05, 0.25, h)) : mix(mid, top, smoothstep(0.25, 0.9, h)); gl_FragColor = vec4(c, 1.0); }`,
  }));
  sky.renderOrder = -1; scene.add(sky);

  // ---- ground: a wide strip following the terrain, with mown bands for the sense of speed
  {
    const pos: number[] = [], col: number[] = [], idx: number[] = [];
    const zs = [80, 12, -6, -40, -160, -420];
    const cA = new THREE.Color('#9fbf3a'), cB = new THREE.Color('#b2cc3c'), cFar = new THREE.Color('#6cbc92');
    let row = 0;
    for (let x = XSTART - 200; x <= XEND + 200; x += 4, row++) {
      zs.forEach((z, j) => {
        const far = j >= 4;
        pos.push(x, L.terrainY(x) + (far ? (j === 5 ? 40 : 8) * (0.6 + 0.4 * Math.sin(x * 0.01 + j)) : 0), z);
        const c = far ? cFar : Math.floor(x / 12) % 2 ? cA : cB;
        col.push(c.r, c.g, c.b);
      });
      if (row > 0) {
        const a = (row - 1) * zs.length, b = row * zs.length;
        for (let j = 0; j < zs.length - 1; j++) idx.push(a + j, a + j + 1, b + j, b + j, a + j + 1, b + j + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshToonMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.receiveShadow = true; group.add(m);
  }

  // ---- the track deck (with holes for the gaps) + front skirt + stripes
  {
    const W = 3.4;
    const pieces: [number, number][] = [];
    let a = XSTART;
    for (const [g0, g1] of L.gaps) if (g1 < XL) { pieces.push([a, g0]); a = g1; }
    pieces.push([a, XL]);
    const deckMat = toon('#e6d8bb'), skirtMat = toon('#ce460a');
    for (const [x0, x1] of pieces) {
      const pos: number[] = [], idx: number[] = [], sk: number[] = [], sidx: number[] = [];
      let k = 0;
      for (let x = x0; x <= x1 + 1e-6; x += Math.min(0.5, Math.max(0.05, x1 - x)) || 0.5, k++) {
        const y = L.trackY(x);
        pos.push(x, y, -W / 2, x, y, W / 2);
        sk.push(x, y, W / 2, x, y - 0.6, W / 2);
        if (k > 0) { const p = (k - 1) * 2, q = k * 2; idx.push(p, p + 1, q, q, p + 1, q + 1); sidx.push(p, p + 1, q, q, p + 1, q + 1); }
        if (x >= x1) break;
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      const deck = new THREE.Mesh(g, deckMat); deck.receiveShadow = true; group.add(deck);
      const gs = new THREE.BufferGeometry(); gs.setAttribute('position', new THREE.Float32BufferAttribute(sk, 3)); gs.setIndex(sidx); gs.computeVertexNormals();
      group.add(new THREE.Mesh(gs, skirtMat));
    }
    // dashes along the middle, every 4 m (speed)
    const n = Math.floor((XL - XSTART) / 4);
    const dash = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 0.02, 0.12), toon('#fcc400'), n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < n; i++) {
      const x = XSTART + i * 4 + 1; const inGap = L.gaps.some(([g0, g1]) => x > g0 - 1 && x < g1 + 1);
      e.set(0, 0, Math.atan2(L.trackY(x + 0.8) - L.trackY(x - 0.8), 1.6)); q.setFromEuler(e);
      m.compose(new THREE.Vector3(x, L.trackY(x) + 0.015, 0), q, inGap ? new THREE.Vector3(0, 0, 0) : one); dash.setMatrixAt(i, m);
    }
    group.add(dash);
    // scaffolding legs + cross bars
    const legs: THREE.Matrix4[] = [];
    for (let x = XSTART + 2; x < XL; x += 4) {
      const top = L.trackY(x) - 0.5, bot = L.terrainY(x), h = top - bot;
      if (h <= 0.2) continue;
      for (const z of [-1.5, 1.5]) legs.push(new THREE.Matrix4().compose(new THREE.Vector3(x, bot + h / 2, z), new THREE.Quaternion(), new THREE.Vector3(1, h, 1)));
      const qb = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
      for (const yy of [top - 0.3, bot + h * 0.5]) legs.push(new THREE.Matrix4().compose(new THREE.Vector3(x, yy, 0), qb, new THREE.Vector3(0.7, 3, 0.7)));
    }
    const legMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.07, 1, 6), toon('#8f959c'), legs.length);
    legs.forEach((mm, i) => legMesh.setMatrixAt(i, mm)); group.add(legMesh);
    // banners under the deck
    const words = ['FOR THE PEOPLE', 'SUNNY AFTER MOON', 'CRAZY BAND FOR CRAZY PEOPLE', 'LEUVEN', 'FOR THE PEOPLE'];
    for (let x = 30, i = 0; x < XL - 20; x += 70, i++) {
      const b = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.5), new THREE.MeshToonMaterial({ map: textTex([[words[i % words.length], PAL[i % 6]]], 1024, 300) }));
      b.position.set(x, L.trackY(x) - 1.4, 1.72); b.rotation.z = Math.atan2(L.trackY(x + 2) - L.trackY(x - 2), 4); group.add(b);
    }
    // warning cones at the gaps
    for (const [g0, g1] of L.gaps) for (const x of [g0 - 0.3, g1 + 0.3]) for (const z of [-1.3, 1.3]) {
      const c = part(new THREE.ConeGeometry(0.16, 0.45, 10), '#ce460a'); c.position.set(x, L.trackY(x) + 0.22, z); group.add(c);
    }
  }

  // ---- kickers, the giant launch ramp, rails, racks
  const ramps: { x0: number; x1: number; h: number }[] = [];
  const rails: [number, number][] = [];
  for (const c of L.cues) {
    const x = V * c.t;
    if (c.kind === 'kicker' || c.kind === 'mega' || c.kind === 'launch') {
      const len = c.kind === 'launch' ? 9 : c.kind === 'mega' ? 4 : 3, h = c.kind === 'launch' ? 5.5 : c.kind === 'mega' ? 1.6 : 1.0;
      const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(len, 0); sh.lineTo(len, h); sh.quadraticCurveTo(len * 0.75, 0.05, 0, 0);
      const geo = new THREE.ExtrudeGeometry(sh, { depth: 3, bevelEnabled: false, curveSegments: 12 }); geo.computeVertexNormals();
      const k = part(geo, c.kind === 'launch' ? '#ce460a' : c.kind === 'mega' ? '#6cbc92' : '#ffec00');
      k.position.set(x - len, L.deckY(x - len), -1.5); k.rotation.z = Math.atan2(L.deckY(x) - L.deckY(x - len), len); group.add(k);
      ramps.push({ x0: x - len, x1: x, h });
      if (c.kind === 'launch') {
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.6), new THREE.MeshToonMaterial({ map: textTex([['TO THE TOWER!', '#ffec00']], 1024, 280, '#96261b') }));
        sign.position.set(x - 4, L.deckY(x) + 7.5, -1.6); group.add(sign);
      }
    }
    if (c.kind === 'rail' || c.kind === 'rack') {
      const xa = V * (c.t + c.air * 0.5) - 1, xb = V * c.t1! + 0.5, h = c.kind === 'rack' ? 1.1 : 0.6;
      rails.push([xa, xb]);
      const pts: THREE.Vector3[] = []; for (let xx = xa; xx <= xb; xx += 1) pts.push(new THREE.Vector3(xx, L.deckY(xx) + h, -0.9));
      if (c.kind === 'rail') {
        group.add(part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 0.05, 8), '#ffec00'));
        for (let xx = xa + 0.5; xx < xb; xx += 3) group.add(part(new THREE.CylinderGeometry(0.035, 0.035, h, 6), '#9aa0a6').translateX(xx).translateY(L.deckY(xx) + h / 2).translateZ(-0.9));
      } else {
        for (let xx = xa; xx < xb; xx += 1.25) {
          const bar = part(roundBox(1.2, 1.1, 0.16, 0.04), '#c7ccd1'); bar.position.set(xx + 0.6, L.deckY(xx + 0.6) + 0.55, -0.9);
          bar.rotation.z = Math.atan2(L.deckY(xx + 1.2) - L.deckY(xx), 1.2); group.add(bar);
        }
      }
    }
  }
  const rampY = (x: number) => { for (const r of ramps) if (x > r.x0 && x <= r.x1) { const u = (x - r.x0) / (r.x1 - r.x0); return r.h * u * u; } return 0; };
  const railZ = (x: number) => { for (const [a, b] of rails) if (x > a - 2 && x < b + 2) return -0.9; return 0; };

  // ---- obstacles
  const birds: World['birds'] = [];
  const gearList: THREE.Group[] = []; let gearN = 0;
  for (const c of L.cues) {
    if (c.x === undefined || c.kind === 'gap') continue;
    const x = c.x;
    if (c.kind === 'hop') {
      const g = gear(c.h!, gearN++); g.position.set(x, L.deckY(x, c.t + c.air / 2), 0); g.rotation.z = Math.atan2(L.deckY(x + 1) - L.deckY(x - 1), 2); group.add(g); gearList.push(g);
    } else if (c.kind === 'crate') {
      const g = new THREE.Group(); g.position.set(x, L.deckY(x), 0); g.rotation.z = Math.atan2(L.deckY(x + 1) - L.deckY(x - 1), 2); group.add(g);
      const col = PAL[(Math.round(x) % 3) + 2];
      g.add(part(roundBox(0.7, 0.4, 0.5, 0.05), col).translateY(0.2)); g.add(part(roundBox(0.7, 0.4, 0.5, 0.05), col).translateY(0.6).rotateY(0.2));
      for (let i = 0; i < 6; i++) g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 8), toon('#6b3a1a')).translateX(-0.2 + (i % 3) * 0.2).translateY(0.85).translateZ(i < 3 ? -0.1 : 0.1));
    } else if (c.kind === 'barrier') {
      const g = new THREE.Group(); g.position.set(x, L.deckY(x), 0); group.add(g);
      g.add(part(roundBox(0.25, 1.1, 3, 0.05), '#c7ccd1').translateY(0.55));
      g.add(part(roundBox(0.28, 0.25, 3.05, 0.05), '#ffec00').translateY(1.0));
      g.add(new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.4), new THREE.MeshToonMaterial({ map: textTex([['CREW ONLY', '#ffec00']], 512, 100, '#96261b') })).translateY(0.55).translateZ(0).rotateY(Math.PI / 2).translateZ(0.13));
    } else if (c.kind === 'bird') {
      const g = new THREE.Group(); g.position.set(x, L.cableY(x) + c.h! * 0.75, 0); group.add(g);
      const body = part(sphere(0.22, 12), '#ffffff'); body.scale.set(1.5, 0.9, 0.9); g.add(body);
      g.add(part(sphere(0.12, 10), '#ffffff').translateX(-0.3).translateY(0.15));
      g.add(part(new THREE.ConeGeometry(0.05, 0.18, 6), '#fcc400').rotateZ(Math.PI / 2).translateY(0.42).translateX(0.15));
      const wings = [-1, 1].map((s) => { const w = part(roundBox(0.5, 0.04, 0.35, 0.1), '#c7ccd1'); w.position.set(0, 0.1, s * 0.25); g.add(w); return w; });
      birds.push({ obj: g, wings });
    } else if (c.kind === 'guard') {
      const g = new THREE.Group(); g.position.set(x, L.crowdY(x, c.t + c.air / 2) - 0.3, 0); group.add(g);
      g.add(part(capsule(0.28, 0.6), '#ffec00').translateY(0.6));
      g.add(new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.16), new THREE.MeshBasicMaterial({ map: textTex([['SECURITY', '#3a140c']], 512, 160, '#ffec00') })).translateY(0.7).translateZ(0.25));
      g.add(part(sphere(0.25, 14), '#c9906c').translateY(1.3));
      g.add(part(roundBox(0.5, 0.05, 0.18, 0.02), '#111').translateY(1.36).translateZ(0.2));
      g.add(part(capsule(0.07, 0.5), '#c9906c').translateX(0.35).translateY(1.25).rotateZ(-0.4));
    } else if (c.kind === 'floatie') {
      const g = new THREE.Group(); g.position.set(x, L.crowdY(x, c.t + c.air / 2) + 0.1, 0); group.add(g);
      const pink = '#ff7ab8';
      g.add(part(new THREE.TorusGeometry(0.45, 0.2, 10, 20), pink).rotateX(Math.PI / 2));
      g.add(part(capsule(0.1, 0.7), pink).translateY(0.55).translateX(-0.3).rotateZ(0.2));
      g.add(part(sphere(0.16, 12), pink).translateY(0.95).translateX(-0.4));
      g.add(part(new THREE.ConeGeometry(0.06, 0.2, 6), '#222').rotateZ(Math.PI / 2).translateY(1.0).translateX(-0.58));
    }
  }

  // ---- notes to collect
  const noteMat = glow('#ffec00');
  const notes = L.notes.map((n) => {
    const g = new THREE.Group(); g.position.set(n.x, n.y, 0);
    const head = new THREE.Mesh(sphere(0.18, 12), noteMat); head.scale.set(1.3, 1, 0.6); g.add(head);
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.05), noteMat).translateX(0.2).translateY(0.25));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.05), noteMat).translateX(0.29).translateY(0.48).rotateZ(-0.4));
    group.add(g); return g as THREE.Object3D;
  });

  // ---- festival background along the whole level
  const yAt = (x: number) => L.terrainY(x);
  for (let x = XSTART, i = 0; x < XEND; x += 16 + rand() * 14, i++) {
    const z = -22 - rand() * 26, r = 3 + rand() * 2.5, col = PAL[i % 6];
    const tent = new THREE.Group(); tent.position.set(x, yAt(x), z); group.add(tent);
    tent.add(part(new THREE.CylinderGeometry(r, r, 2.4, 12), '#fdf3e1').translateY(1.2));
    for (let k = 0; k < 6; k++) { const st = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.02, r + 0.02, 2.4, 12, 1, true, (k / 6) * Math.PI * 2, Math.PI / 6), toon(col)); st.position.y = 1.2; tent.add(st); }
    tent.add(part(new THREE.ConeGeometry(r * 1.15, r * 0.9, 12), col).translateY(2.4 + r * 0.45));
    tent.add(new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.8, 3), toon(PAL[(i + 2) % 6])).translateY(2.4 + r * 0.9 + 0.6));
    if (i % 2 === 0) {
      const fx = x + 8, fcol = PAL[(i + 3) % 6];
      const truck = new THREE.Group(); truck.position.set(fx, yAt(fx), -14 - rand() * 3); group.add(truck);
      truck.add(part(roundBox(4.2, 2.4, 2.2, 0.3), fcol).translateY(1.6));
      truck.add(new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.9), toon('#3a140c')).translateY(1.8).translateZ(1.11));
      truck.add(new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.5), new THREE.MeshToonMaterial({ map: textTex([[['FRIES', 'PINTS', 'FALAFEL', 'WAFFLES', 'ICE TEA'][i % 5], '#ffec00']], 512, 100, '#96261b') })).translateY(3.05).translateZ(1.12));
      for (const wx of [-1.4, 1.4]) truck.add(part(new THREE.CylinderGeometry(0.4, 0.4, 2.3, 12), '#2a2a2e').rotateX(Math.PI / 2).translateX(wx).translateY(0.4));
    }
  }
  // flags + festoon lights behind the track
  for (let x = XSTART; x < XEND; x += 10) {
    const base = x < XL ? L.trackY(x) - 1 : yAt(x);
    const pole = part(new THREE.CylinderGeometry(0.08, 0.08, 7, 6), '#fdf3e1'); pole.position.set(x, base + 3.5, -4.5); group.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.2), toon(PAL[Math.abs(Math.round(x / 10)) % 6])); (flag.material as THREE.Material).side = THREE.DoubleSide;
    flag.position.set(x + 0.75, base + 5.6, -4.5); flag.rotation.y = 0.2; group.add(flag);
    const nx = x + 10, nb = nx < XL ? L.trackY(nx) - 1 : yAt(nx);
    for (let i = 0; i <= 10; i++) {
      const u = i / 10; const y0 = base + 6.6 + (nb - base) * u - Math.sin(Math.PI * u) * 1.1;
      group.add(new THREE.Mesh(sphere(0.12, 6), glow(i % 3 ? '#ffd76a' : PAL[i % 6])).translateX(x + 10 * u).translateY(y0).translateZ(-4.5));
    }
  }
  // ferris wheels + balloons far away
  for (const [fx, fz] of [[160, -70], [900, -80], [1650, -75]] as [number, number][]) {
    const wheel = new THREE.Group(); wheel.position.set(fx, yAt(fx) + 17, fz); group.add(wheel);
    wheel.add(new THREE.Mesh(new THREE.TorusGeometry(15, 0.35, 8, 48), toon('#fdf3e1')));
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 15, 5), toon('#fdf3e1')); sp.rotation.z = a; sp.position.set(Math.sin(-a) * 7.5, Math.cos(a) * 7.5, 0); wheel.add(sp);
      wheel.add(part(roundBox(1.6, 1.6, 1.4, 0.3), PAL[i % 6]).translateX(Math.cos(a) * 15).translateY(Math.sin(a) * 15 - 1));
      wheel.add(new THREE.Mesh(sphere(0.25, 6), glow('#ffec00')).translateX(Math.cos(a) * 15.3).translateY(Math.sin(a) * 15.3).translateZ(0.4));
    }
    for (const s of [-3, 3]) { const leg = part(new THREE.CylinderGeometry(0.3, 0.3, 20, 6), '#fdf3e1'); leg.position.set(fx + s, yAt(fx) + 8.5, fz); group.add(leg); }
  }
  for (let i = 0; i < 10; i++) {
    const bx = XSTART + rand() * (XL - XSTART);
    const bl = new THREE.Group(); bl.position.set(bx, L.trackY(Math.min(bx, XL - 1)) + 22 + rand() * 18, -60 - rand() * 50); group.add(bl);
    const env = part(sphere(4, 18), PAL[i % 6]); env.scale.y = 1.2; bl.add(env);
    bl.add(part(roundBox(1.4, 1.2, 1.4, 0.2), '#8a5a3a').translateY(-6.4));
  }

  // ---- the crowd (instanced per stretch so the far parts are culled)
  const crowdHands: THREE.InstancedMesh[] = [];
  const addCrowd = (spots: [number, number, number][]) => {
    const n = spots.length; if (!n) return;
    const bodies = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.24, 0.6, 3, 8), new THREE.MeshToonMaterial({ color: '#fff' }), n);
    const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshToonMaterial({ color: '#fff' }), n);
    const arms = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.06, 0.55, 2, 6), new THREE.MeshToonMaterial({ color: '#fff' }), n * 2);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(), one = new THREE.Vector3(1, 1, 1);
    spots.forEach(([x, y, z], i) => {
      const s = 0.9 + rand() * 0.25;
      m.compose(new THREE.Vector3(x, y + 0.55 * s, z), q.identity(), one.clone().multiplyScalar(s)); bodies.setMatrixAt(i, m); bodies.setColorAt(i, c.set(TEES[Math.floor(rand() * TEES.length)]));
      const tone = TONES[Math.floor(rand() * TONES.length)];
      m.compose(new THREE.Vector3(x, y + 1.25 * s, z), q.identity(), one.clone().multiplyScalar(s)); heads.setMatrixAt(i, m); heads.setColorAt(i, c.set(tone));
      for (const side of [-1, 1]) {
        const up = rand() < 0.6;
        q.setFromEuler(new THREE.Euler(0, 0, up ? side * (0.1 + rand() * 0.35) : side * 2.8));
        m.compose(new THREE.Vector3(x + side * 0.28 * s, y + (up ? 1.45 : 0.6) * s, z), q, one.clone().multiplyScalar(s));
        arms.setMatrixAt(i * 2 + (side > 0 ? 1 : 0), m); arms.setColorAt(i * 2 + (side > 0 ? 1 : 0), c.set(tone));
      }
    });
    for (const im of [bodies, heads, arms]) { im.computeBoundingSphere(); group.add(im); }
    crowdHands.push(arms);
  };
  const dens = lite ? 0.45 : 1;
  for (let x0 = XSTART; x0 < XEND; x0 += 60) {
    const spots: [number, number, number][] = [];
    const inField = x0 + 60 > xc0 - 20; // under the cables and at the stage: a packed field
    const count = Math.round((inField ? 700 : 160) * dens);
    for (let i = 0; i < count; i++) {
      const x = x0 + rand() * 60;
      const z = inField ? -12 + rand() * 20 : rand() < 0.8 ? -6 - rand() * 9 : 5 + rand() * 4;
      if (x > P.x - 14 && x < P.x + 14 && z > -9) continue; // the stage
      spots.push([x, yAt(x), z]);
    }
    addCrowd(spots);
  }

  // ---- sound tower (FOH) where the launch lands
  const towerTop = L.cableY(xc0);
  const tower = new THREE.Group(); tower.position.set(xc0, yAt(xc0), 0); group.add(tower);
  const TH = towerTop - yAt(xc0) - 0.3;
  for (const x of [-2, 2]) for (const z of [-1.8, 1.8]) tower.add(part(new THREE.CylinderGeometry(0.1, 0.1, TH, 6), '#8f959c').translateX(x).translateY(TH / 2).translateZ(z));
  for (let y = 1.5; y < TH; y += 2.2) for (const z of [-1.8, 1.8]) { const c = part(new THREE.CylinderGeometry(0.05, 0.05, 5, 5), '#8f959c'); c.rotation.z = (Math.round(y) % 2 ? 1 : -1) * 0.75; c.position.set(0, y + 0.8, z); tower.add(c); }
  tower.add(part(roundBox(5, 0.3, 4, 0.08), '#3a2b4a').translateY(TH));
  tower.add(part(roundBox(2.4, 0.9, 1.2, 0.08), '#2a2a2e').translateY(TH + 0.6).translateZ(-1.2));
  for (let i = 0; i < 12; i++) tower.add(new THREE.Mesh(sphere(0.04, 6), glow(PAL[i % 6])).translateX(-1 + i * 0.18).translateY(TH + 1.07).translateZ(-0.9));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.6, 1.8, 4), toon('#fcc400')); roof.rotation.y = Math.PI / 4; roof.position.y = TH + 3.6; tower.add(roof);
  for (const x of [-1.8, 1.8]) for (const z of [-1.6, 1.6]) tower.add(part(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 5), '#8f959c').translateX(x).translateY(TH + 1.4).translateZ(z));
  tower.add(new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1), new THREE.MeshToonMaterial({ map: textTex([['SOUND FOH', '#ffec00']], 512, 150) })).translateY(TH - 0.8).translateZ(1.85));

  // ---- light towers + the cables
  for (const px of L.pylons.slice(1)) {
    const top = L.cableY(px) + 0.1, base = yAt(px), h = top - base;
    const pt = new THREE.Group(); pt.position.set(px, base, 0); group.add(pt);
    for (const z of [-0.8, 0.8]) pt.add(part(new THREE.CylinderGeometry(0.1, 0.12, h + 2.5, 6), '#26262b').translateY((h + 2.5) / 2).translateZ(z));
    pt.add(part(roundBox(0.5, 0.3, 2.2, 0.05), '#26262b').translateY(h));
    for (let i = 0; i < 4; i++) pt.add(new THREE.Mesh(sphere(0.22, 10), glow(PAL[i % 6])).translateY(h + 2.2).translateZ(-0.75 + i * 0.5));
  }
  for (const dz of [-0.55, 0, 0.55]) {
    const pts: THREE.Vector3[] = []; for (let x = xc0 - 2; x <= xcw + 3; x += 1) pts.push(new THREE.Vector3(x, L.cableY(x) - 0.04, dz));
    group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length, 0.045, 5), toon('#1d1d22')));
  }

  // ---- the catwalk: from the delay tower over the crowd to the front of the stage
  {
    const Wc = 2.6, pos: number[] = [], idx: number[] = [], sk: number[] = [];
    let k = 0;
    for (let x = xcw - 1; x <= xc1 + 1; x += 0.5, k++) {
      const y = L.catY(Math.min(Math.max(x, xcw), xc1));
      pos.push(x, y, -Wc / 2, x, y, Wc / 2); sk.push(x, y, Wc / 2, x, y - 0.5, Wc / 2);
      if (k > 0) { const p = (k - 1) * 2, q = k * 2; idx.push(p, p + 1, q, q, p + 1, q + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    group.add(new THREE.Mesh(g, toon('#e6d8bb')));
    const gs = new THREE.BufferGeometry(); gs.setAttribute('position', new THREE.Float32BufferAttribute(sk, 3)); gs.setIndex(idx); gs.computeVertexNormals();
    group.add(new THREE.Mesh(gs, toon('#6a2f86')));
    for (let x = xcw + 2; x < xc1; x += 4) {
      const top = L.catY(x) - 0.4, bot = yAt(x);
      for (const z of [-1.1, 1.1]) group.add(part(new THREE.CylinderGeometry(0.06, 0.06, top - bot, 5), '#8f959c', false).translateX(x).translateY((top + bot) / 2).translateZ(z));
      group.add(new THREE.Mesh(sphere(0.1, 6), glow(PAL[Math.round(x / 4) % 6])).translateX(x).translateY(L.catY(x) + 0.05).translateZ(1.35));
    }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.6), new THREE.MeshToonMaterial({ map: textTex([['CATWALK TO THE STAGE', '#ffec00']], 1024, 230, '#6a2f86') }));
    sign.position.set(xcw + 8, L.catY(xcw + 8) + 5.5, -1.6); group.add(sign);
    for (const z of [-1.6, 1.6]) group.add(part(new THREE.CylinderGeometry(0.1, 0.1, 5.5, 6), '#26262b').translateX(xcw + 8).translateY(L.catY(xcw + 8) + 2.75).translateZ(z * 1.2));
  }

  // ---- jam pick-ups: filled with the player's instrument by play.ts
  const pickups = L.pickups.map((p) => { const g = new THREE.Group(); g.position.set(p.x, p.y, 0); group.add(g); return g; });
  const pickupHalo = () => {
    const h = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.07, 8, 32), glow('#ffec00')); h.add(ring);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; h.add(new THREE.Mesh(sphere(0.09, 8), glow(PAL[i % 6])).translateX(Math.cos(a) * 1.25).translateY(Math.sin(a) * 1.25)); }
    return h;
  };

  // ---- main stage with the half-pipe, LED wall, speakers, the band
  const stage = new THREE.Group(); stage.position.set(P.x, 0, 0); group.add(stage);
  const floor = P.y;
  stage.add(part(roundBox(P.half * 2 + 12, floor - yAt(P.x), 12, 0.1), '#2b2140').translateY(yAt(P.x) + (floor - yAt(P.x)) / 2).translateZ(-3));
  {
    // pipe surface: y = h |u|^6 extruded along z
    const shape = new THREE.Shape(); const N = 40;
    shape.moveTo(-P.half - 0.6, 0); shape.lineTo(-P.half - 0.6, P.h + 0.15);
    for (let i = 0; i <= N; i++) { const u = -1 + (2 * i) / N; shape.lineTo(u * P.half, P.h * Math.pow(Math.abs(u), 6)); }
    shape.lineTo(P.half + 0.6, P.h + 0.15); shape.lineTo(P.half + 0.6, 0); shape.lineTo(-P.half - 0.6, 0);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 6, bevelEnabled: false, curveSegments: 4 }); geo.computeVertexNormals();
    const pipe = new THREE.Mesh(geo, toon('#ffec00')); pipe.position.set(0, floor, -3); pipe.receiveShadow = true; stage.add(pipe);
    for (const s of [-1, 1]) stage.add(part(new THREE.CylinderGeometry(0.07, 0.07, 6, 8), '#c7ccd1').rotateX(Math.PI / 2).translateX(s * P.half).translateY(floor + P.h + 0.12));
    const sideTex = new THREE.Mesh(new THREE.PlaneGeometry(P.half * 1.4, 1.2), new THREE.MeshToonMaterial({ map: textTex([['SUNNY AFTER MOON', '#96261b']], 1024, 200, '#ffec00') }));
    sideTex.position.set(0, floor + 0.7, 3.01); stage.add(sideTex);
  }
  for (const x of [-P.half - 6, P.half + 6]) stage.add(part(roundBox(0.6, 13, 0.6, 0.08), '#26262b').translateX(x).translateY(floor + 6.5).translateZ(-6));
  stage.add(part(roundBox(P.half * 2 + 13, 0.8, 0.8, 0.1), '#26262b').translateY(floor + 13).translateZ(-6));
  const led = new THREE.Mesh(new THREE.PlaneGeometry(18, 8.3), new THREE.MeshBasicMaterial({ map: ledTexture() })); led.position.set(0, floor + 7.5, -8.9); stage.add(led);
  stage.add(part(roundBox(P.half * 2 + 12, 10, 0.4, 0.05), '#140c2a').translateY(floor + 5).translateZ(-9.3));
  for (const x of [-P.half - 4, P.half + 4]) for (let i = 0; i < 5; i++) {
    stage.add(part(roundBox(2, 1.4, 1.8, 0.1), '#1d1d22').translateX(x).translateY(floor + 0.7 + i * 1.45).translateZ(-1));
    stage.add(new THREE.Mesh(new THREE.CircleGeometry(0.45, 18), toon('#3a3a44')).translateX(x).translateY(floor + 0.7 + i * 1.45).translateZ(-0.09));
  }
  for (let i = 0; i < 11; i++) {
    const x = -P.half - 4 + i * ((P.half * 2 + 8) / 10);
    stage.add(new THREE.Mesh(sphere(0.25, 10), glow(PAL[i % 6])).translateX(x).translateY(floor + 12.5).translateZ(-5.6));
    const beam = new THREE.Mesh(new THREE.ConeGeometry(1.8, 13, 16, 1, true), glow(PAL[i % 6], 0.12));
    beam.position.set(x, floor + 6, -2.5); beam.rotation.x = -0.45 + (i % 3) * 0.12; beam.rotation.z = (i - 5) * 0.06; night.add(beam);
    beam.position.x += P.x;
  }
  for (let i = 0; i < 12; i++) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 140, 4), glow(i % 2 ? '#6cbc92' : '#ff4fd8', 0.85));
    l.position.set(P.x, floor + 12, -7); l.rotation.z = Math.PI / 2 + 0.35 - i * 0.04; l.rotation.y = -0.5 + i * 0.09; l.translateY(-70); night.add(l);
  }
  const band = new THREE.Group(); stage.add(band); band.position.set(0, floor, -7);

  // fireworks for the end
  const fw: number[] = []; for (let i = 0; i < 1500; i++) fw.push(0, 0, 0);
  const fwg = new THREE.BufferGeometry(); fwg.setAttribute('position', new THREE.Float32BufferAttribute(fw, 3));
  const fwc: number[] = []; const cc = new THREE.Color(); for (let i = 0; i < 1500; i++) { cc.set(PAL[i % 6]); fwc.push(cc.r, cc.g, cc.b); }
  fwg.setAttribute('color', new THREE.Float32BufferAttribute(fwc, 3));
  const fireworks = new THREE.Points(fwg, new THREE.PointsMaterial({ size: 0.35, vertexColors: true, transparent: true, opacity: 0, depthWrite: false }));
  fireworks.frustumCulled = false; group.add(fireworks);

  return { group, sky, night, glow: glowMats, notes, birds, crowdHands, rampY, railZ, fireworks, band, gear: gearList, pickups, pickupHalo };
}
