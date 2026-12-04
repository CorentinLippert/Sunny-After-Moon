// Look-and-feel slice of level 3 ("For the People"): a downhill skate track on scaffolding through a big festival,
// a giant launch ramp to the sound tower, cables to the main stage, crowdsurf in front of the stage.
// Four lighting moods follow the song from afternoon to night (sun to moon).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { SKATERS, DUR, createSkater, type Trick } from './skaters';
import { part, roundBox, toon, sphere } from './toon';

// ---------- track profile: height of the track surface along x
const PTS: [number, number][] = [[-20, 15], [0, 14], [20, 12.5], [34, 10], [50, 9.2], [56, 9.4], [70, 7.2], [88, 6.3], [100, 5.2], [106, 5.0]];
export function trackY(x: number) {
  if (x <= PTS[0][0]) return PTS[0][1];
  for (let i = 1; i < PTS.length; i++) {
    const [x0, y0] = PTS[i - 1], [x1, y1] = PTS[i];
    if (x <= x1) { const t = (x - x0) / (x1 - x0); return y0 + (y1 - y0) * (0.5 - 0.5 * Math.cos(Math.PI * t)); }
  }
  return PTS[PTS.length - 1][1];
}
const slope = (x: number) => Math.atan2(trackY(x + 0.2) - trackY(x - 0.2), 0.4);
const TRACK_END = 106;

// ---------- the four moods
interface Mood { name: string; sky: string[]; fog: string; sun: string; sunI: number; hemiTop: string; hemiBot: string; hemiI: number; disc: 'sun' | 'moon'; discY: number; discCol: string; night: number }
export const MOODS: Mood[] = [
  { name: 'Afternoon: the gates open', sky: ['#5aa9e6', '#9fd3f0', '#fff1b8'], fog: '#fde9b0', sun: '#fff3d6', sunI: 2.4, hemiTop: '#ffffff', hemiBot: '#b2cc3c', hemiI: 1.3, disc: 'sun', discY: 60, discCol: '#ffec00', night: 0 },
  { name: 'Golden hour: chorus ramps', sky: ['#3d4fa0', '#e9738a', '#ffc24a'], fog: '#ffb07a', sun: '#ffb46a', sunI: 2.4, hemiTop: '#ffd9a0', hemiBot: '#8a4a6a', hemiI: 1.2, disc: 'sun', discY: 16, discCol: '#fcc400', night: 0.25 },
  { name: 'Dusk: grinding the cables', sky: ['#171a4a', '#6a2f86', '#ee6a4a'], fog: '#5a3176', sun: '#d69aff', sunI: 1.1, hemiTop: '#b48cff', hemiBot: '#3a1a40', hemiI: 0.9, disc: 'sun', discY: 3, discCol: '#ce460a', night: 0.7 },
  { name: 'Night: crowdsurf at the main stage', sky: ['#05071c', '#140f44', '#3a1a5a'], fog: '#1a1244', sun: '#8a9cff', sunI: 0.75, hemiTop: '#6a6cff', hemiBot: '#2a0f2a', hemiI: 0.8, disc: 'moon', discY: 45, discCol: '#fdf3e1', night: 1 },
];

function gradientTex(cols: string[]) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 512;
  const g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 0, 512);
  cols.forEach((col, i) => gr.addColorStop(i / (cols.length - 1), col));
  g.fillStyle = gr; g.fillRect(0, 0, 4, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function textTex(lines: [string, string, number][], w = 1024, h = 256, bg = '#1b1030') {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.textAlign = 'center'; g.lineJoin = 'round';
  lines.forEach(([txt, col, y], i) => {
    g.font = `900 ${i ? h * 0.2 : h * 0.38}px system-ui, sans-serif`;
    const fit = g.measureText(txt).width; if (fit > w * 0.92) g.font = `900 ${Math.floor((i ? h * 0.2 : h * 0.38) * (w * 0.92) / fit)}px system-ui, sans-serif`;
    g.lineWidth = h * 0.06; g.strokeStyle = '#3a140c'; g.strokeText(txt, w / 2, y * h);
    g.fillStyle = col; g.fillText(txt, w / 2, y * h);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const PAL = ['#ffec00', '#fcc400', '#6cbc92', '#ce460a', '#b2cc3c', '#96261b'];
const rand = (() => { let a = 7; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; })();

const glowMats: THREE.MeshBasicMaterial[] = []; // festoon bulbs, LED, lasers: brighter at night
function glow(color: string, opacity = 1) {
  const m = new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
  glowMats.push(m); return m;
}

function buildWorld(scene: THREE.Scene) {
  const world = new THREE.Group(); scene.add(world);
  const night = new THREE.Group(); world.add(night); // lasers, only at dusk/night

  // festival field
  const field = new THREE.Mesh(new THREE.PlaneGeometry(600, 300), toon('#9fbf3a'));
  field.rotation.x = -Math.PI / 2; field.position.set(90, 0, -60); field.receiveShadow = true; world.add(field);
  for (let i = 0; i < 6; i++) { // mown stripes
    const st = new THREE.Mesh(new THREE.PlaneGeometry(600, 4), toon('#b2cc3c'));
    st.rotation.x = -Math.PI / 2; st.position.set(90, 0.01, 6 - i * 9); world.add(st);
  }
  // far hills
  for (let i = 0; i < 9; i++) {
    const hill = new THREE.Mesh(sphere(40 + rand() * 30, 18), toon(i % 2 ? '#6cbc92' : '#5aa47e'));
    hill.scale.y = 0.35; hill.position.set(-80 + i * 40, -6, -150 - rand() * 30); world.add(hill);
  }

  // ---- the track: concrete ribbon on scaffolding
  const W = 3.2, step = 0.5;
  const top: number[] = [], idx: number[] = [];
  const xs: number[] = []; for (let x = -20; x <= TRACK_END; x += step) xs.push(x);
  xs.forEach((x) => { const y = trackY(x); top.push(x, y, -W / 2, x, y, W / 2, x, y - 0.5, W / 2); });
  for (let i = 0; i < xs.length - 1; i++) {
    const a = i * 3, b = (i + 1) * 3;
    idx.push(a, a + 1, b, b, a + 1, b + 1); // deck
    idx.push(a + 1, a + 2, b + 1, b + 1, a + 2, b + 2); // front side
  }
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(top, 3)); tg.setIndex(idx); tg.computeVertexNormals();
  const deck = new THREE.Mesh(tg, toon('#e6d8bb')); deck.receiveShadow = true; deck.castShadow = true; world.add(deck);
  // painted coping + lane stripes
  const stripe = (z: number, col: string, wdt: number) => {
    const pts = xs.map((x) => new THREE.Vector3(x, trackY(x) + 0.02, z));
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), xs.length, wdt, 4), toon(col)); world.add(m);
  };
  stripe(W / 2, '#ce460a', 0.09); stripe(-W / 2, '#ce460a', 0.09); stripe(0, '#fcc400', 0.03);
  // scaffolding legs
  for (let x = -18; x < TRACK_END; x += 5) {
    const y = trackY(x) - 0.5;
    for (const z of [-1.4, 1.4]) world.add(part(new THREE.CylinderGeometry(0.07, 0.07, y, 6), '#8f959c').translateX(x).translateY(y / 2).translateZ(z));
    for (const by of [y - 0.4, y * 0.5]) { const br = part(new THREE.CylinderGeometry(0.04, 0.04, 2.8, 5), '#8f959c'); br.position.set(x, by, 0); br.rotation.x = Math.PI / 2; world.add(br); }
  }
  // banners hanging under the track
  for (let x = 8; x < 100; x += 22) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.6), new THREE.MeshToonMaterial({ map: textTex([['FOR THE PEOPLE', PAL[(x / 22) % 6 | 0], 0.62]], 1024, 380, '#3a140c') }));
    b.position.set(x, trackY(x) - 1.5, 1.62); world.add(b);
  }

  // entrance arch behind the start, facing the camera
  const gate = new THREE.Group(); gate.position.set(2, 0, -7); world.add(gate);
  for (const x of [-4.5, 4.5]) gate.add(part(roundBox(0.9, 19, 0.9, 0.2), '#96261b').translateX(x).translateY(9.5));
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 2.6), new THREE.MeshToonMaterial({ map: textTex([['FOR THE PEOPLE FEST', '#ffec00', 0.55], ['SUNNY AFTER MOON', '#6cbc92', 0.88]], 1024, 256, '#ce460a') }));
  sign.position.set(0, 18.2, 0.5); gate.add(sign);
  gate.add(part(roundBox(10.5, 0.4, 0.9, 0.1), '#96261b').translateY(19.6));
  for (let i = 0; i < 5; i++) gate.add(new THREE.Mesh(sphere(0.45, 12), toon(PAL[i])).translateX(-4 + i * 2).translateY(20.3));
  // kicker at 56 and grind rail 22-32, mojo barrier "rack" 72-84
  const kick = new THREE.Shape(); kick.moveTo(0, 0); kick.lineTo(3, 0); kick.quadraticCurveTo(3, 0.6, 3, 1.4); kick.quadraticCurveTo(1.2, 0.2, 0, 0);
  const kg = new THREE.ExtrudeGeometry(kick, { depth: 2.6, bevelEnabled: false, curveSegments: 10 }); kg.computeVertexNormals();
  const kicker = part(kg, '#ffec00'); kicker.position.set(53, trackY(53), -1.3); kicker.rotation.z = slope(54); world.add(kicker);
  const railPts = []; for (let x = 20; x <= 33; x += 1) railPts.push(new THREE.Vector3(x, trackY(x) + 0.55, -0.9));
  world.add(part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPts), 30, 0.05, 8), '#ffec00'));
  for (let x = 21; x <= 32; x += 3.5) world.add(part(new THREE.CylinderGeometry(0.04, 0.04, 0.55, 6), '#9aa0a6').translateX(x).translateY(trackY(x) + 0.27).translateZ(-0.9));
  for (let x = 72; x < 86; x += 1.3) {
    const bar = part(roundBox(1.25, 1.0, 0.12, 0.04), '#c7ccd1'); bar.position.set(x, trackY(x) + 0.5, 1.0); bar.rotation.z = slope(x); world.add(bar);
  }
  // giant launch ramp at the end of the track
  const ramp = new THREE.Shape(); ramp.moveTo(0, 0); ramp.lineTo(8, 0); ramp.lineTo(8, 5.5); ramp.quadraticCurveTo(7.5, 0.3, 0, 0);
  const rg = new THREE.ExtrudeGeometry(ramp, { depth: 3.2, bevelEnabled: false, curveSegments: 16 }); rg.computeVertexNormals();
  const launch = part(rg, '#ce460a'); launch.position.set(TRACK_END - 4, trackY(TRACK_END) - 0.02, -1.6); world.add(launch);
  world.add(part(roundBox(8, 0.3, 3.2, 0.05), '#6cbc92').translateX(TRACK_END).translateY(trackY(TRACK_END) - 0.15));

  // ---- sound tower (FOH) with the mixing desk on top
  const TX = 122, TOP = 12.5;
  const tower = new THREE.Group(); tower.position.set(TX, 0, 0); world.add(tower);
  for (const x of [-1.6, 1.6]) for (const z of [-1.6, 1.6]) tower.add(part(new THREE.CylinderGeometry(0.09, 0.09, TOP, 6), '#8f959c').translateX(x).translateY(TOP / 2).translateZ(z));
  for (let y = 1.5; y < TOP; y += 2) {
    for (const z of [-1.6, 1.6]) { const c = part(new THREE.CylinderGeometry(0.05, 0.05, 4.5, 5), '#8f959c'); c.rotation.z = (y % 4 < 2 ? 1 : -1) * 0.78; c.position.set(0, y + 0.8, z); tower.add(c); }
  }
  tower.add(part(roundBox(4, 0.3, 4, 0.08), '#3a2b4a').translateY(TOP));
  tower.add(part(roundBox(2.4, 0.9, 1.2, 0.08), '#2a2a2e').translateY(TOP + 0.6).translateZ(-0.6));
  for (let i = 0; i < 12; i++) tower.add(new THREE.Mesh(sphere(0.04, 6), glow(PAL[i % 6])).translateX(-1 + i * 0.18).translateY(TOP + 1.07).translateZ(-0.3));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.2, 1.8, 4), toon('#fcc400')); roof.rotation.y = Math.PI / 4; roof.position.y = TOP + 3.3; tower.add(roof);
  for (const x of [-1.5, 1.5]) for (const z of [-1.5, 1.5]) tower.add(part(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 5), '#8f959c').translateX(x).translateY(TOP + 1.3).translateZ(z));
  const foh = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.9), new THREE.MeshToonMaterial({ map: textTex([['SOUND FOH', '#ffec00', 0.66]], 512, 160, '#3a140c') }));
  foh.position.set(0, TOP - 0.7, 1.65); tower.add(foh);

  // ---- main stage, turned toward the crowd and the camera
  const SX = 178;
  const stage = new THREE.Group(); stage.position.set(SX, 0, -4); stage.rotation.y = -0.55; world.add(stage);
  stage.add(part(roundBox(20, 2, 10, 0.1), '#2b2140').translateY(1));
  for (const x of [-9.6, 9.6]) stage.add(part(roundBox(0.6, 12, 0.6, 0.08), '#26262b').translateX(x).translateY(6).translateZ(4));
  stage.add(part(roundBox(20, 0.8, 10.5, 0.1), '#26262b').translateY(12.2));
  const led = new THREE.Mesh(new THREE.PlaneGeometry(14, 6.5), new THREE.MeshBasicMaterial({ map: ledTexture() })); led.position.set(0, 6.4, -4.6); stage.add(led);
  for (const x of [-11.2, 11.2]) {
    const stack = new THREE.Group(); stack.position.set(x, 0, 3.5); stage.add(stack);
    for (let i = 0; i < 5; i++) stack.add(part(roundBox(2, 1.4, 1.8, 0.1), '#1d1d22').translateY(0.7 + i * 1.45));
    for (let i = 0; i < 5; i++) stack.add(new THREE.Mesh(new THREE.CircleGeometry(0.45, 18), toon('#3a3a44')).translateY(0.7 + i * 1.45).translateZ(0.91));
  }
  // stage lights on the truss
  const beams: THREE.Mesh[] = [];
  for (let i = 0; i < 9; i++) {
    const x = -8 + i * 2;
    stage.add(new THREE.Mesh(sphere(0.25, 10), glow(PAL[i % 6])).translateX(x).translateY(11.6).translateZ(4.2));
    const beam = new THREE.Mesh(new THREE.ConeGeometry(1.6, 12, 16, 1, true), glow(PAL[i % 6], 0.13));
    beam.position.set(x, 5.6, 6.5); beam.rotation.x = -0.5 + (i % 3) * 0.12; beam.rotation.z = (i - 4) * 0.08;
    night.add(beam); beams.push(beam);
    stage.add(beam);
  }
  // the cables: tower top to the stage roof
  const cableEnd = new THREE.Vector3(); stage.localToWorld(cableEnd.set(-9.6, 12.2, 4));
  const cables: THREE.CatmullRomCurve3[] = [];
  for (const dz of [-0.5, 0, 0.5]) {
    const a = new THREE.Vector3(TX, TOP + 0.4, dz), b = cableEnd.clone().add(new THREE.Vector3(0, 0, dz));
    const pts = []; for (let i = 0; i <= 24; i++) { const t = i / 24; const p = a.clone().lerp(b, t); p.y -= Math.sin(Math.PI * t) * 1.6; pts.push(p); }
    const curve = new THREE.CatmullRomCurve3(pts); cables.push(curve);
    world.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 60, 0.05, 6), toon('#1d1d22')));
  }
  // lasers from the stage over the crowd
  for (let i = 0; i < 10; i++) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 70, 4), glow(i % 2 ? '#6cbc92' : '#ff4fd8', 0.85));
    l.position.set(SX - 2, 11, -4); l.rotation.z = Math.PI / 2 + 0.45 - i * 0.05; l.rotation.y = -0.6 + i * 0.12;
    l.translateY(-35); night.add(l);
  }

  // ---- background layers: tents, food trucks, ferris wheel, balloons
  for (let i = 0; i < 16; i++) {
    const x = -10 + i * 13 + rand() * 4, z = -22 - rand() * 10, r = 3 + rand() * 2.5;
    const col = PAL[i % 6];
    const tent = new THREE.Group(); tent.position.set(x, 0, z); world.add(tent);
    tent.add(part(new THREE.CylinderGeometry(r, r, 2.4, 12), '#fdf3e1').translateY(1.2));
    for (let k = 0; k < 6; k++) { // circus stripes
      const s2 = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.02, r + 0.02, 2.4, 12, 1, true, (k / 6) * Math.PI * 2, Math.PI / 6), toon(col)); s2.position.y = 1.2; tent.add(s2);
    }
    tent.add(part(new THREE.ConeGeometry(r * 1.15, r * 0.9, 12), col).translateY(2.4 + r * 0.45));
    tent.add(new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.8, 3), toon(PAL[(i + 2) % 6])).translateY(2.4 + r * 0.9 + 0.6));
  }
  for (let i = 0; i < 9; i++) {
    const x = 5 + i * 18 + rand() * 6, col = PAL[(i + 3) % 6];
    const truck = new THREE.Group(); truck.position.set(x, 0, -13 - rand() * 2); world.add(truck);
    truck.add(part(roundBox(4.2, 2.4, 2.2, 0.3), col).translateY(1.6));
    truck.add(new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.9), toon('#3a140c')).translateY(1.8).translateZ(1.11));
    truck.add(part(roundBox(2.8, 0.1, 1.0, 0.05), '#fdf3e1').translateY(2.35).translateZ(1.5).rotateX(0.3));
    for (const wx of [-1.4, 1.4]) truck.add(part(new THREE.CylinderGeometry(0.4, 0.4, 2.3, 12), '#2a2a2e').rotateX(Math.PI / 2).translateX(wx).translateY(0.4));
  }
  const wheel = new THREE.Group(); wheel.position.set(70, 17, -55); world.add(wheel);
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(15, 0.35, 8, 48), toon('#fdf3e1')));
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 15, 5), toon('#fdf3e1')); sp.rotation.z = a; sp.position.set(Math.sin(-a) * 7.5, Math.cos(a) * 7.5, 0); wheel.add(sp);
    const gond = part(roundBox(1.6, 1.6, 1.4, 0.3), PAL[i % 6]); gond.position.set(Math.cos(a) * 15, Math.sin(a) * 15 - 1, 0); wheel.add(gond);
    wheel.add(new THREE.Mesh(sphere(0.25, 6), glow('#ffec00')).translateX(Math.cos(a) * 15.3).translateY(Math.sin(a) * 15.3).translateZ(0.4));
  }
  for (const x of [-5, 5]) { const leg = part(new THREE.CylinderGeometry(0.3, 0.3, 20, 6), '#fdf3e1'); leg.position.set(70 + x * 0.6, 8.5, -55); leg.rotation.z = x * 0.03; world.add(leg); }
  const day = new THREE.Group(); world.add(day);
  for (let i = 0; i < 4; i++) {
    const bl = new THREE.Group(); bl.position.set(20 + i * 50 + rand() * 10, 26 + rand() * 12, -70 - rand() * 30); day.add(bl);
    bl.add(at3(part(sphere(4, 18), PAL[i % 6]), 1, 1.2, 1));
    bl.add(part(roundBox(1.4, 1.2, 1.4, 0.2), '#8a5a3a').translateY(-6.4));
  }

  // ---- flags, bunting and festoon lights along the track
  for (let x = -14; x < 200; x += 9) {
    const y0 = x < TRACK_END ? 0 : 0;
    const pole = part(new THREE.CylinderGeometry(0.08, 0.08, 9, 6), '#fdf3e1'); pole.position.set(x, y0 + 4.5, -4.5); world.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.6), toon(PAL[((x + 14) / 9) % 6 | 0])); flag.material.side = THREE.DoubleSide;
    flag.position.set(x + 0.85, 7.6, -4.5); flag.rotation.y = 0.2; world.add(flag);
  }
  for (let x = -14; x < 190; x += 18) { // festoon strings between poles
    const a = new THREE.Vector3(x, 8.6, -4.5), b = new THREE.Vector3(x + 18, 8.6, -4.5);
    for (let i = 0; i <= 18; i++) {
      const t = i / 18; const p = a.clone().lerp(b, t); p.y -= Math.sin(Math.PI * t) * 1.5;
      world.add(new THREE.Mesh(sphere(0.13, 6), glow(i % 3 ? '#ffd76a' : PAL[i % 6])).translateX(p.x).translateY(p.y).translateZ(p.z));
    }
  }

  // ---- the crowd: behind the track, in front of it, and a big field under the cables
  const spots: [number, number][] = [];
  for (let i = 0; i < 900; i++) spots.push([-15 + rand() * 120, -11 + rand() * 6]);
  for (let i = 0; i < 260; i++) spots.push([-15 + rand() * 120, 4 + rand() * 6]);
  for (let i = 0; i < 1500; i++) spots.push([TX + 3 + rand() * 50, -9 + rand() * 18]);
  const tees = [...PAL, '#2b3a78', '#fdf3e1', '#222', '#e0607a'];
  const tones = ['#f0c7a9', '#c9906c', '#8d5a3b', '#e5b08e', '#5e3a24'];
  const n = spots.length;
  const bodies = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.24, 0.6, 3, 8), new THREE.MeshToonMaterial({ color: '#fff' }), n);
  const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshToonMaterial({ color: '#fff' }), n);
  const arms = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.06, 0.55, 2, 6), new THREE.MeshToonMaterial({ color: '#fff' }), n * 2);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(), one = new THREE.Vector3(1, 1, 1);
  spots.forEach(([x, z], i) => {
    const s = 0.9 + rand() * 0.25;
    m.compose(new THREE.Vector3(x, 0.55 * s, z), q.identity(), one.clone().multiplyScalar(s)); bodies.setMatrixAt(i, m); bodies.setColorAt(i, c.set(tees[i % tees.length]));
    const tone = tones[(i * 7) % tones.length];
    m.compose(new THREE.Vector3(x, 1.25 * s, z), q.identity(), one.clone().multiplyScalar(s)); heads.setMatrixAt(i, m); heads.setColorAt(i, c.set(tone));
    for (const side of [-1, 1]) {
      const up = rand() < 0.55; // hands in the air
      const ang = up ? side * (0.15 + rand() * 0.35) : side * 2.8;
      q.setFromEuler(new THREE.Euler(0, 0, ang));
      m.compose(new THREE.Vector3(x + side * 0.28 * s, (up ? 1.45 : 0.6) * s, z), q, one.clone().multiplyScalar(s));
      arms.setMatrixAt(i * 2 + (side > 0 ? 1 : 0), m); arms.setColorAt(i * 2 + (side > 0 ? 1 : 0), c.set(tone));
    }
  });
  bodies.castShadow = true; world.add(bodies, heads, arms);

  // stars + disc (sun or moon)
  const starGeo = new THREE.BufferGeometry(); const sp: number[] = [];
  for (let i = 0; i < 700; i++) sp.push(-200 + rand() * 600, 30 + rand() * 120, -200 - rand() * 20);
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#fdf3e1', size: 0.8, transparent: true, opacity: 0 }));
  world.add(stars);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(14, 40), new THREE.MeshBasicMaterial({ color: '#ffec00', fog: false })); world.add(disc);

  return { night, day, stars, disc, cables, beams };
}

function at3<T extends THREE.Object3D>(o: T, sx: number, sy: number, sz: number) { o.scale.set(sx, sy, sz); return o; }

function ledTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 476;
  const g = c.getContext('2d')!;
  g.fillStyle = '#140c2a'; g.fillRect(0, 0, 1024, 476);
  g.beginPath(); g.arc(512, 520, 300, Math.PI, 0); g.fillStyle = '#fcc400'; g.fill();
  g.beginPath(); g.arc(780, 120, 70, 0, Math.PI * 2); g.fillStyle = '#fdf3e1'; g.fill();
  g.beginPath(); g.arc(808, 104, 62, 0, Math.PI * 2); g.fillStyle = '#140c2a'; g.fill();
  g.font = '900 104px system-ui, sans-serif'; g.textAlign = 'center'; g.lineWidth = 18; g.strokeStyle = '#3a140c';
  g.strokeText('FOR THE PEOPLE', 512, 250); g.fillStyle = '#ffec00'; g.fillText('FOR THE PEOPLE', 512, 250);
  g.font = '900 60px system-ui, sans-serif'; g.strokeText('SUNNY AFTER MOON', 512, 340); g.fillStyle = '#6cbc92'; g.fillText('SUNNY AFTER MOON', 512, 340);
  for (let x = 0; x < 1024; x += 6) for (let y = 0; y < 476; y += 6) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + 4, y, 2, 6); g.fillRect(x, y + 4, 6, 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------- the four shots: who does what where, and the camera
interface Shot { mood: number; cam: [number, number, number]; look: [number, number, number]; fov: number; riders: { who: string; trick: Trick | null; k: number; x: number; y?: number; z?: number; tilt?: number; cable?: number }[] }
export const SHOTS: Shot[] = [
  { mood: 0, cam: [12.5, 15.4, 8.5], look: [8.5, 14.2, -1], fov: 52, riders: [
    { who: 'sam', trick: 'ollie', k: 0.45, x: 9 }, { who: 'yorick', trick: 'kickflip', k: 0.5, x: 14 }, { who: 'tomas', trick: 'manual', k: 0.5, x: 3.5 } ] },
  { mood: 1, cam: [58, 12.2, 11.5], look: [57, 12, -1], fov: 56, riders: [
    { who: 'corentin', trick: 'backflip', k: 0.5, x: 58.5, y: 5.2 }, { who: 'wim', trick: 'grab', k: 0.5, x: 63 }, { who: 'simon', trick: 'superman', k: 0.5, x: 50 } ] },
  { mood: 2, cam: [133.5, 10.2, 6.5], look: [136.5, 11.3, 0], fov: 62, riders: [
    { who: 'hans', trick: 'grind', k: 0.5, x: 0, cable: 0.32 }, { who: 'tijl', trick: 'airguitar', k: 0.5, x: 0, cable: 0.47, y: 0.9 } ] },
  { mood: 3, cam: [151.5, 3.6, 6.8], look: [160, 3.6, -3], fov: 55, riders: [
    { who: 'tijl', trick: 'surf', k: 0.5, x: 156, y: 1.05, z: 1 }, { who: 'sam', trick: 'helicopter', k: 0.45, x: 163, y: 4.5, z: -1 } ] },
];

export function startVibe(canvas: HTMLCanvasElement, opts: { shot?: number; onMood?: (name: string) => void }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 900);
  const controls = new OrbitControls(camera, canvas); controls.enableDamping = true;
  const hemi = new THREE.HemisphereLight('#fff', '#888', 1); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff', 2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 25, bottom: -25, far: 200 });
  scene.add(sun, sun.target);
  const w = buildWorld(scene);
  scene.fog = new THREE.Fog('#fff', 60, 260);

  const cast = SKATERS.map((d) => { const s = createSkater(d); s.root.visible = false; scene.add(s.root); return s; });
  const extra: ReturnType<typeof createSkater>[] = [];

  function setShot(i: number) {
    const shot = SHOTS[i], mood = MOODS[shot.mood];
    scene.background = gradientTex(mood.sky);
    (scene.fog as THREE.Fog).color.set(mood.fog);
    hemi.color.set(mood.hemiTop); hemi.groundColor.set(mood.hemiBot); hemi.intensity = mood.hemiI;
    sun.color.set(mood.sun); sun.intensity = mood.sunI;
    const [lx, ly, lz] = shot.look;
    sun.position.set(lx - 20, ly + 30, lz + 25); sun.target.position.set(lx, ly - 3, lz);
    w.night.visible = mood.night > 0.5;
    w.day.visible = mood.night < 0.9;
    w.beams.forEach((b) => (b.visible = mood.night > 0.5));
    (w.stars.material as THREE.PointsMaterial).opacity = mood.night;
    (w.disc.material as THREE.MeshBasicMaterial).color.set(mood.discCol);
    w.disc.position.set(lx + (mood.disc === 'moon' ? 40 : -30), mood.discY, -230);
    w.disc.scale.setScalar(mood.disc === 'moon' ? 0.8 : 1.4);
    camera.position.set(...shot.cam); camera.fov = shot.fov; camera.updateProjectionMatrix();
    controls.target.set(lx, ly, lz);
    cast.forEach((s) => (s.root.visible = false));
    extra.forEach((s) => scene.remove(s.root)); extra.length = 0;
    const used = new Set<string>();
    for (const r of shot.riders) {
      let s = cast.find((c) => c.def.id === r.who)!;
      if (used.has(r.who)) { s = createSkater(s.def); scene.add(s.root); extra.push(s); }
      used.add(r.who);
      s.root.visible = true;
      if (r.cable !== undefined) {
        const p = w.cables[1].getPointAt(r.cable), t = w.cables[1].getTangentAt(r.cable);
        s.root.position.set(p.x, p.y - 0.06 + (r.y ?? 0), p.z);
        s.root.rotation.set(0, 0, Math.atan2(t.y, t.x));
      } else {
        s.root.position.set(r.x, r.y !== undefined && r.x > TRACK_END ? r.y : trackY(r.x) + (r.y ?? 0), r.z ?? 0);
        s.root.rotation.set(0, 0, r.x > TRACK_END ? 0 : slope(r.x) * 0.9);
      }
      (s as any).freeze = r;
    }
    opts.onMood?.(`${i + 1}/4 · ${mood.name}`);
    shotIdx = i;
  }

  let shotIdx = 0;
  setShot(opts.shot ?? 0);
  const all = () => [...cast, ...extra];
  renderer.setAnimationLoop(() => {
    const W2 = canvas.clientWidth, H2 = canvas.clientHeight;
    if (canvas.width !== Math.round(W2 * renderer.getPixelRatio())) { renderer.setSize(W2, H2, false); camera.aspect = W2 / H2; camera.updateProjectionMatrix(); }
    const now = performance.now() / 1000;
    for (const s of all()) {
      const r = (s as any).freeze;
      if (!s.root.visible || !r) continue;
      if (r.trick) {
        // loop the trick slowly around the frozen key pose, or hold the pose for screenshots
        const k = opts.shot !== undefined ? r.k : (r.k + Math.sin(now * 0.8) * 0.25 + 1) % 1;
        s.play(r.trick, 0); s.update(k * DUR[r.trick as Trick]);
      } else s.update(now);
      if (r.cable !== undefined) s.rail.visible = false;
    }
    controls.update();
    renderer.render(scene, camera);
  });
  return { setShot: (i: number) => setShot(i), get shot() { return shotIdx; }, camera, scene };
}
