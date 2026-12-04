// The 8 band members as silly big-head 3D skaters, built from simple shapes (no model files).
// Board points along x (direction of travel), the rider stands sideways on it and faces +z (the camera).
import * as THREE from 'three';
import { part, sphere, capsule, at, roundBox, INK } from './toon';
import { instrument, INSTRUMENT } from './instruments';

type Hair = 'dreads' | 'quiff' | 'wavy' | 'mohawk' | 'bigcurls' | 'short' | 'longcurls' | 'curlyshort';
type Beard = 'full' | 'short' | 'chin' | 'goatee' | 'stubble' | 'light';
type Mouth = 'smile' | 'grin' | 'open' | 'flat' | 'beam';

export interface SkaterDef {
  id: string; name: string;
  skin: string; hair: string; hairStyle: Hair; beard: string; beardStyle: Beard[];
  mouth: Mouth; tee: string; collar?: string; pants: string; shoes: string;
  deck: string; wheels: string;
}

// Looks from the 2023 photo shoot (Monia: silly snowboard-game characters, based on the musicians).
export const SKATERS: SkaterDef[] = [
  { id: 'sam', name: 'Sam', skin: '#c9906c', hair: '#3b2a1c', hairStyle: 'dreads', beard: '#3b2a1c', beardStyle: ['full'], mouth: 'smile', tee: '#262626', pants: '#5b6b3a', shoes: '#ce460a', deck: '#ffec00', wheels: '#ce460a' },
  { id: 'yorick', name: 'Yorick', skin: '#ebb792', hair: '#9a7444', hairStyle: 'quiff', beard: '#80603a', beardStyle: ['short'], mouth: 'grin', tee: '#30302e', pants: '#3d5a80', shoes: '#fdf3e1', deck: '#6cbc92', wheels: '#ffec00' },
  { id: 'corentin', name: 'Corentin', skin: '#ecba98', hair: '#7a6656', hairStyle: 'wavy', beard: '#5e4433', beardStyle: ['full'], mouth: 'grin', tee: '#2fb06c', pants: '#2b2b33', shoes: '#ffec00', deck: '#ce460a', wheels: '#6cbc92' },
  { id: 'hans', name: 'Hans', skin: '#dba381', hair: '#151313', hairStyle: 'mohawk', beard: '#251b15', beardStyle: ['short'], mouth: 'flat', tee: '#6f5848', pants: '#1f1f22', shoes: '#96261b', deck: '#b2cc3c', wheels: '#96261b' },
  { id: 'tijl', name: 'Tijl', skin: '#e5b08e', hair: '#6e4a2e', hairStyle: 'bigcurls', beard: '#6a4a32', beardStyle: ['light'], mouth: 'beam', tee: '#dcd0b6', pants: '#4a6a8c', shoes: '#6cbc92', deck: '#fcc400', wheels: '#fdf3e1' },
  { id: 'wim', name: 'Wim', skin: '#d99f7b', hair: '#4b3627', hairStyle: 'short', beard: '#7a6c60', beardStyle: ['stubble'], mouth: 'smile', tee: '#26374d', collar: '#3fae6a', pants: '#56483c', shoes: '#fcc400', deck: '#96261b', wheels: '#ffec00' },
  { id: 'simon', name: 'Simon', skin: '#dca886', hair: '#5c3f28', hairStyle: 'longcurls', beard: '#3a2a1e', beardStyle: ['goatee'], mouth: 'flat', tee: '#181818', pants: '#7a3b2a', shoes: '#b2cc3c', deck: '#6cbc92', wheels: '#ce460a' },
  { id: 'tomas', name: 'Tomas', skin: '#f0c7a9', hair: '#2d2823', hairStyle: 'curlyshort', beard: '#2d2823', beardStyle: ['chin'], mouth: 'open', tee: '#222222', pants: '#3b4f45', shoes: '#ce460a', deck: '#ffec00', wheels: '#6cbc92' },
];

export const TRICKS = [
  'ollie', 'kickflip', 'shuvit', 'spin', 'grab', 'manual', 'grind', 'backflip', 'frontflip',
  'superman', 'helicopter', 'handplant', 'hattrick', 'airguitar', 'bail', 'surf', 'jam',
] as const;
export type Trick = (typeof TRICKS)[number];
export const DUR: Record<Trick, number> = {
  ollie: 0.8, kickflip: 0.95, shuvit: 0.95, spin: 1.15, grab: 1.25, manual: 1.6, grind: 2.2, backflip: 1.35, frontflip: 1.35,
  superman: 1.5, helicopter: 1.8, handplant: 2.0, hattrick: 1.7, airguitar: 1.8, bail: 2.8, surf: 4.4, jam: 2.8,
};

// Band logo for the shirts, loaded once.
let logoTex: THREE.Texture | null = null;
function logo() {
  if (!logoTex) { logoTex = new THREE.TextureLoader().load('/images/logo-640.webp'); logoTex.colorSpace = THREE.SRGBColorSpace; }
  return logoTex;
}

const BEAT = 60 / 86; // "For the People" half-time beat
const BOARD_TOP = 0.165;

const smooth = (x: number) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const hop = (k: number, a: number, b: number, h: number) => (k <= a || k >= b ? 0 : h * 4 * ((k - a) / (b - a)) * (1 - (k - a) / (b - a)));


/** Point a capsule (built along y) from a to b, stretching it to fit. */
const UP = new THREE.Vector3(0, 1, 0);
function limb(m: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, rest: number) {
  const d = new THREE.Vector3().subVectors(b, a);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(UP, d.clone().normalize());
  m.scale.set(1, d.length() / rest, 1);
}

function buildHair(d: SkaterDef, head: THREE.Group) {
  const c = d.hair;
  const cap = (theta: number, r = 0.312) => {
    const m = part(new THREE.SphereGeometry(r, 24, 14, 0, Math.PI * 2, 0, theta), c);
    m.rotation.x = -0.35;
    m.scale.set(1.02, 1.12, 1.02);
    head.add(m);
    return m;
  };
  const blob = (r: number, x: number, y: number, z: number, sx = 1, sy = sx, sz = sx) => head.add(at(part(sphere(r, 14), c), x, y, z, sx, sy, sz));
  const rnd = mulberry(d.id.length * 97 + d.id.charCodeAt(0));
  switch (d.hairStyle) {
    case 'dreads': {
      cap(1.45);
      for (let i = 0; i < 24; i++) {
        const a = Math.PI * (0.38 + 1.24 * (i / 23)); // 0 = the face: only the sides and the back
        const len = 0.5 + rnd() * 0.3;
        const m = part(capsule(0.038, len), c);
        const x = Math.sin(a) * 0.31, z = Math.cos(a) * 0.31;
        m.position.set(x, 0.1 - len / 2, z - 0.02);
        m.rotation.set(-z * 0.6, 0, x * 0.6);
        head.add(m);
      }
      break;
    }
    case 'quiff':
      cap(1.2, 0.308);
      blob(0.17, 0.0, 0.28, 0.06, 1.1, 0.85, 1.55);
      blob(0.1, 0.02, 0.33, 0.24, 1.2, 0.8, 1);
      break;
    case 'wavy':
      cap(1.5);
      blob(0.14, -0.27, 0.08, -0.03, 0.9, 1.2, 1.3);
      blob(0.14, 0.27, 0.08, -0.03, 0.9, 1.2, 1.3);
      blob(0.16, 0.05, 0.26, 0.1, 1.7, 0.7, 1.3);
      blob(0.18, 0, 0.05, -0.18, 1.5, 1.3, 1);
      break;
    case 'mohawk':
      cap(1.3, 0.306);
      blob(0.15, 0, 0.34, 0.04, 0.65, 1.35, 1.7);
      blob(0.1, 0, 0.42, 0.2, 0.7, 1, 1);
      break;
    case 'bigcurls':
      cap(1.4, 0.32);
      for (let i = 0; i < 20; i++) {
        const a = rnd() * Math.PI * 2, e = 0.15 + rnd() * 1.2;
        if (Math.cos(a) > 0.6 && e < 0.7) continue; // keep the face free
        blob(0.11 + rnd() * 0.04, Math.sin(a) * Math.cos(e) * 0.32, 0.06 + Math.sin(e) * 0.32, Math.cos(a) * Math.cos(e) * 0.32 - 0.03);
      }
      break;
    case 'short':
      cap(1.25);
      blob(0.12, 0.02, 0.27, 0.12, 1.6, 0.6, 1);
      break;
    case 'longcurls':
      cap(1.45);
      for (const s of [-1, 1]) for (let i = 0; i < 6; i++) blob(0.085, s * (0.29 + i * 0.012), 0.12 - i * 0.12, -0.04 - i * 0.012, 1, 1, 1);
      for (let i = 0; i < 6; i++) for (const x of [-0.16, 0, 0.16]) blob(0.09, x, 0.1 - i * 0.12, -0.27);
      break;
    case 'curlyshort':
      cap(1.3);
      for (let i = 0; i < 14; i++) {
        const a = rnd() * Math.PI * 2, e = 0.5 + rnd() * 1;
        blob(0.075, Math.sin(a) * Math.cos(e) * 0.31, 0.05 + Math.sin(e) * 0.31, Math.cos(a) * Math.cos(e) * 0.3 - 0.06);
      }
      break;
  }
}

function buildFace(d: SkaterDef, head: THREE.Group) {
  const eyes: THREE.Object3D[] = [];
  head.add(at(part(sphere(0.3, 28), d.skin), 0, 0, 0, 1, 1.08, 1));
  for (const s of [-1, 1]) head.add(at(part(sphere(0.07, 12), d.skin), s * 0.3, -0.01, 0, 0.6, 1, 1));
  // big silly eyes, one a bit bigger
  for (const s of [-1, 1]) {
    const g = new THREE.Group();
    g.add(at(part(sphere(s < 0 ? 0.088 : 0.098, 18), '#ffffff'), 0, 0, 0, 1, 1.1, 0.7));
    g.add(at(part(sphere(0.036, 12), INK, false), s * -0.008, 0, 0.06));
    head.add(at(g, s * 0.105, 0.075, 0.25));
    eyes.push(g);
    const brow = part(capsule(0.018, 0.09), d.hair);
    const happy = d.mouth === 'beam';
    brow.position.set(s * 0.11, happy ? 0.215 : 0.2, 0.27);
    brow.rotation.z = Math.PI / 2 + s * (happy ? -0.18 : 0.2);
    head.add(brow);
  }
  // beard first, so nose and mouth sit on top of it
  for (const b of d.beardStyle) {
    if (b === 'full') head.add(at(part(sphere(0.29, 20), d.beard), 0, -0.19, 0.06, 1.0, 0.78, 0.88));
    if (b === 'short') head.add(at(part(sphere(0.29, 20), d.beard), 0, -0.15, 0.03, 1.0, 0.66, 0.92));
    if (b === 'stubble') head.add(at(part(sphere(0.3, 20), d.beard), 0, -0.13, 0.015, 1.0, 0.62, 0.96));
    if (b === 'light') {
      // short trimmed beard along the jaw
      head.add(at(part(sphere(0.28, 20), d.beard), 0, -0.24, 0.0, 0.88, 0.46, 0.92));
    }
    if (b === 'chin') head.add(at(part(sphere(0.12, 14), d.beard), 0, -0.32, 0.17, 1.2, 1.2, 0.8));
    if (b === 'goatee') {
      head.add(at(part(sphere(0.06, 12), d.beard), 0, -0.32, 0.22, 1, 1.9, 0.8));
      for (const s of [-1, 1]) {
        const m = part(capsule(0.022, 0.11), d.beard);
        m.position.set(s * 0.07, -0.17, 0.27);
        m.rotation.z = Math.PI / 2 + s * 0.55;
        head.add(m);
      }
    }
  }
  head.add(at(part(sphere(0.075, 14), d.skin), 0, -0.04, 0.3, 1, 0.9, 1.1));
  const mz = d.beardStyle.includes('full') ? 0.3 : 0.27;
  if (d.mouth === 'smile' || d.mouth === 'flat') {
    const m = part(new THREE.TorusGeometry(0.075, 0.016, 6, 16, d.mouth === 'smile' ? Math.PI : 0.6), INK, false);
    m.rotation.z = d.mouth === 'smile' ? Math.PI : Math.PI * 1.5 - 0.3;
    m.position.set(0, d.mouth === 'smile' ? -0.12 : -0.19, mz);
    head.add(m);
  } else if (d.mouth === 'beam') {
    // wide open warm smile with teeth, and rosy cheeks
    const half = (r: number) => new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
    const g = new THREE.Group();
    g.add(at(part(half(0.1), INK, false), 0, 0, 0, 1.45, 1.0, 0.4));
    g.add(at(part(half(0.1), '#ffffff', false), 0, 0.0, 0.006, 1.3, 0.32, 0.4));
    g.add(at(part(sphere(0.05, 12), '#e0607a', false), 0, -0.07, 0.004, 1.3, 0.45, 0.4));
    head.add(at(g, 0, -0.15, 0.285));
    for (const s of [-1, 1]) head.add(at(part(sphere(0.06, 12), '#f0a08c', false), s * 0.17, -0.07, 0.23, 1.2, 0.8, 0.6));
  } else {
    const big = d.mouth === 'grin';
    const g = new THREE.Group();
    g.add(at(part(sphere(0.1, 16), INK, false), 0, 0, 0, big ? 1.2 : 0.7, big ? 0.55 : 0.7, 0.3));
    if (big) g.add(at(part(sphere(0.1, 16), '#ffffff', false), 0, 0.025, 0.012, 1.0, 0.25, 0.3));
    head.add(at(g, 0, -0.17, mz));
  }
  return eyes;
}

export interface Skater {
  def: SkaterDef;
  root: THREE.Group;
  /** the pop-up grind rail, so a level can hide it and grind on its own rails */
  rail: THREE.Object3D;
  board: THREE.Object3D;
  /** pose the skater at a fixed phase of a trick, with the height left to the caller */
  pose(trick: Trick | null, k: number, now: number): void;
  play(trick: Trick, now: number): void;
  update(now: number): void;
  busy(now: number): boolean;
}

export function createSkater(d: SkaterDef): Skater {
  const root = new THREE.Group();
  const air = new THREE.Group(); root.add(air);
  // flips turn around the middle of the body, not the feet
  const FLIP_Y = 0.75;
  const flip = new THREE.Group(); flip.position.y = FLIP_Y; air.add(flip);
  const body = new THREE.Group(); body.position.y = -FLIP_Y; flip.add(body);

  // --- board
  const board = new THREE.Group(); board.position.y = 0.12; body.add(board);
  const deck = part(roundBox(0.82, 0.035, 0.25, 0.11), d.deck); deck.position.y = 0.02; board.add(deck);
  for (const s of [-1, 1]) {
    const tail = part(roundBox(0.18, 0.035, 0.25, 0.1), d.deck);
    tail.position.set(s * 0.47, 0.045, 0); tail.rotation.z = s * 0.32; board.add(tail);
  }
  const wheels: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    const truck = new THREE.Group(); truck.position.set(s * 0.28, -0.025, 0);
    truck.add(at(part(roundBox(0.06, 0.04, 0.24, 0.02), '#9aa0a6'), 0, 0, 0));
    for (const z of [-1, 1]) {
      const w = part(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 16), d.wheels);
      w.rotation.x = Math.PI / 2; w.position.set(0, -0.025, z * 0.135); truck.add(w);
    }
    board.add(truck); wheels.push(truck);
  }

  // --- rider
  const rider = new THREE.Group(); rider.position.y = BOARD_TOP; body.add(rider);
  const upper = new THREE.Group(); rider.add(upper);
  upper.add(at(part(sphere(0.17, 18), d.pants), 0, 0.5, 0, 1.15, 0.8, 0.85));
  upper.add(at(part(capsule(0.19, 0.2), d.tee), 0, 0.72, 0, 1, 1, 0.78));
  const print = new THREE.Mesh(
    new THREE.CylinderGeometry(0.193, 0.193, 0.2, 16, 1, true, -0.62, 1.24),
    new THREE.MeshToonMaterial({ map: logo(), transparent: true, alphaTest: 0.4 }),
  );
  upper.add(at(print, 0, 0.71, 0.002, 1, 1, 0.8));
  if (d.collar) upper.add(at(part(new THREE.TorusGeometry(0.09, 0.025, 8, 20), d.collar), 0, 0.92, 0.02, 1, 1, 1).rotateX(Math.PI / 2 - 0.25));
  upper.add(at(part(capsule(0.06, 0.06), d.skin), 0, 0.94, 0));
  const head = new THREE.Group(); head.position.set(0, 1.2, 0); upper.add(head);
  const eyes = buildFace(d, head);
  buildHair(d, head);

  // the musician's own instrument, shown while jamming (pick-up)
  const ikind = INSTRUMENT[d.id] ?? 'guitar';
  const inst = instrument(ikind, d.deck); upper.add(inst); inst.visible = false;

  const SH = [new THREE.Vector3(-0.2, 0.84, 0), new THREE.Vector3(0.2, 0.84, 0)];
  const arms = [0, 1].map((i) => {
    const sleeve = at(part(sphere(0.085, 12), d.tee), SH[i].x * 1.05, SH[i].y, 0); upper.add(sleeve);
    const arm = part(capsule(0.055, 0.3), d.skin); upper.add(arm);
    const hand = part(sphere(0.07, 12), d.skin); upper.add(hand);
    return { arm, hand };
  });
  const FOOT = [new THREE.Vector3(-0.22, 0.04, 0.02), new THREE.Vector3(0.22, 0.04, 0.02)];
  const legs = [0, 1].map((i) => {
    const leg = part(capsule(0.08, 0.34), d.pants); rider.add(leg);
    rider.add(at(part(sphere(0.085, 14), d.shoes), FOOT[i].x + (i ? 0.03 : -0.03), 0.04, 0.04, 1.5, 0.6, 1.1));
    return leg;
  });

  // --- crowd hands for the crowdsurf (hidden under the ground until needed)
  const crowd = new THREE.Group(); root.add(crowd);
  const tones = ['#f0c7a9', '#c9906c', '#8d5a3b', '#e5b08e', '#5e3a24', '#dca886'];
  for (let i = 0; i < 12; i++) {
    const g = new THREE.Group();
    const tone = tones[i % tones.length];
    g.add(at(part(capsule(0.05, 0.55), tone), 0, 0.3, 0));
    g.add(at(part(sphere(0.075, 10), tone), 0, 0.62, 0, 1.1, 1, 0.6));
    g.position.set(-0.55 + (i % 6) * 0.22, 0, i < 6 ? 0.16 : -0.16);
    crowd.add(g);
  }
  crowd.visible = false;

  // a rail that pops out of the ground for the grind, with sparks
  const rail = new THREE.Group(); root.add(rail);
  const bar = part(new THREE.CylinderGeometry(0.035, 0.035, 1.8, 10), '#ffec00'); bar.rotation.z = Math.PI / 2; bar.position.y = 0.35; rail.add(bar);
  for (const x of [-0.75, 0.75]) rail.add(at(part(new THREE.CylinderGeometry(0.03, 0.03, 0.35, 8), '#9aa0a6'), x, 0.17, 0));
  rail.visible = false;
  const sparks = [...Array(10)].map(() => { const m = new THREE.Mesh(sphere(0.022, 6), new THREE.MeshBasicMaterial({ color: '#ffb000' })); root.add(m); m.visible = false; return m; });

  let trick: Trick | null = null, t0 = 0;
  const blinkAt = 1 + Math.random() * 3;
  const hipY = 0.52;
  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();

  function update(now: number) {
    const b = Math.sin((now / BEAT) * Math.PI * 2);
    let crouch = 0.12 + 0.06 * (0.5 + 0.5 * Math.sin((now / BEAT) * Math.PI * 4));
    let y = 0, spin = 0, lean = 0, pitchF = 0, bob = b * 0.06;
    const hands = [new THREE.Vector3(-0.5, 0.66 + 0.05 * b, 0.08), new THREE.Vector3(0.5, 0.66 - 0.05 * b, 0.08)];
    let boardRot = new THREE.Euler(0, 0, 0), boardOff = new THREE.Vector3(0, 0.12, 0);
    let riderRot = new THREE.Euler(0, 0, 0), riderOff = new THREE.Vector3(0, BOARD_TOP, 0);
    let jamOn = false;
    let wheelOut = 0, crowdUp = 0, headSpin = 0, flipX = 0, flipZ = 0, railUp = 0, grinding = false, headBang = 0;

    let k = trick ? (now - t0) / DUR[trick] : 1;
    if (trick && k >= 1) { trick = null; k = 1; }
    const tuck = (a: number, b2: number, depth: number) => {
      crouch += k < a ? smooth(k / a) * 0.5 : k < b2 ? depth : Math.max(0, 0.55 * (1 - (k - b2) / (1 - b2)));
    };
    switch (trick) {
      case 'ollie': case 'kickflip': case 'shuvit':
        tuck(0.15, 0.82, 0.35);
        y = hop(k, 0.15, 0.85, 0.55);
        boardRot.z = k > 0.12 && k < 0.3 ? Math.sin(((k - 0.12) / 0.18) * Math.PI) * 0.45 : 0;
        if (trick === 'kickflip') boardRot.x = Math.PI * 2 * smooth((k - 0.2) / 0.5);
        if (trick === 'shuvit') boardRot.y = Math.PI * 2 * smooth((k - 0.2) / 0.5);
        if (trick !== 'ollie') { hands[0].y += 0.2 * hop(k, 0.15, 0.85, 1); hands[1].y += 0.2 * hop(k, 0.15, 0.85, 1); }
        break;
      case 'spin':
        tuck(0.15, 0.85, 0.3);
        y = hop(k, 0.15, 0.88, 0.7);
        spin = Math.PI * 2 * smooth((k - 0.18) / 0.62);
        hands[0].set(-0.3, 0.95, 0.15); hands[1].set(0.35, 0.95, -0.1);
        break;
      case 'grab': {
        tuck(0.12, 0.85, 0.75);
        y = hop(k, 0.12, 0.9, 0.95);
        const g = hop(k, 0.2, 0.8, 1);
        lean = -0.25 * g;
        boardRot.x = -0.45 * g;
        hands[1].lerp(new THREE.Vector3(0.12, 0.08, 0.16), Math.min(1, g * 1.6));
        hands[0].set(-0.55, 1.05, 0.05);
        break;
      }
      case 'manual': {
        const m = smooth(k / 0.15) * (1 - smooth((k - 0.85) / 0.15));
        boardRot.z = 0.3 * m; boardOff.x = -0.0; boardOff.y = 0.12 + 0.12 * m;
        riderOff.y = BOARD_TOP + 0.13 * m; riderOff.x = -0.05 * m;
        lean = 0.18 * m;
        hands[0].set(-0.55, 0.95 + 0.12 * Math.sin(now * 14), 0.1); hands[1].set(0.55, 0.95 - 0.12 * Math.sin(now * 14), 0.1);
        bob = 0;
        break;
      }
      case 'bail': {
        // pop, the board shoots out, the rider flops on the floor, gets dizzy, gets up
        y = hop(k, 0.05, 0.22, 0.45);
        const fly = smooth((k - 0.1) / 0.15) * (1 - smooth((k - 0.78) / 0.15));
        boardOff.set(1.6 * fly, 0.12 + 0.3 * hop(k, 0.1, 0.3, 1), 0);
        boardRot.set(0, 0, 0); boardRot.z = -Math.PI * 4 * smooth((k - 0.1) / 0.25) * (1 - smooth((k - 0.78) / 0.15));
        const fall = smooth((k - 0.18) / 0.1) * (1 - smooth((k - 0.75) / 0.15));
        const bounce = Math.abs(Math.sin(Math.min(1, Math.max(0, (k - 0.28) / 0.2)) * Math.PI * 2)) * 0.15 * (1 - Math.min(1, Math.max(0, (k - 0.28) / 0.2)));
        riderRot.z = -1.5 * fall; riderOff.set(-0.55 * fall, BOARD_TOP * (1 - fall) + 0.15 * fall + bounce, 0);
        const flail = fall * (k < 0.45 ? 1 : 0.2);
        hands[0].set(-0.45, 0.8 + 0.35 * Math.sin(now * 25) * flail, 0.25); hands[1].set(0.45, 0.8 + 0.35 * Math.cos(now * 23) * flail, 0.25);
        headSpin = k > 0.45 && k < 0.75 ? Math.sin(now * 9) * 0.4 : 0;
        crouch += 0.3 * fall;
        break;
      }
      case 'backflip': case 'frontflip':
        tuck(0.12, 0.85, 0.85);
        y = hop(k, 0.12, 0.9, 1.25);
        flipX = (trick === 'backflip' ? -1 : 1) * Math.PI * 2 * smooth((k - 0.17) / 0.62);
        hands[0].set(-0.18, 0.35, 0.2); hands[1].set(0.18, 0.35, 0.2);
        break;
      case 'grind': {
        // hop onto the rail, slide with sparks, hop off
        railUp = smooth(k / 0.1) * (1 - smooth((k - 0.9) / 0.1));
        const on = k > 0.22 && k < 0.78;
        y = k < 0.22 ? 0.35 * smooth((k - 0.08) / 0.14) + hop(k, 0.08, 0.22, 0.35)
          : on ? 0.35 - 0.12 : 0.23 * (1 - smooth((k - 0.78) / 0.12)) + hop(k, 0.78, 0.92, 0.3);
        grinding = on;
        boardRot.y = on ? 0.12 * Math.sin(now * 3) : 0;
        lean = on ? 0.2 * Math.sin(now * 5) : 0;
        crouch += on ? 0.35 : 0.2;
        hands[0].set(-0.6, 0.8 + 0.2 * Math.sin(now * 6), 0.1); hands[1].set(0.6, 0.8 - 0.2 * Math.sin(now * 6), 0.1);
        break;
      }
      case 'superman': {
        // let go of the board and fly flat over it, arms forward
        y = hop(k, 0.1, 0.9, 1.15);
        const f = smooth((k - 0.22) / 0.15) * (1 - smooth((k - 0.68) / 0.15));
        riderRot.z = -1.45 * f; riderOff.set(0.1 * f, BOARD_TOP + 0.55 * f, 0);
        hands[0].set(-0.1, 1.15 + 0.1 * f, 0.15); hands[1].set(0.1, 1.15 + 0.1 * f, 0.15);
        if (f < 0.2) { hands[0].set(-0.5, 0.7, 0.1); hands[1].set(0.5, 0.7, 0.1); }
        break;
      }
      case 'helicopter': {
        // lie flat in the air and spin like a rotor
        y = hop(k, 0.1, 0.9, 1.05);
        const f = smooth((k - 0.15) / 0.12) * (1 - smooth((k - 0.72) / 0.12));
        riderRot.x = -1.5 * f; riderOff.y = BOARD_TOP + 0.75 * f;
        spin = Math.PI * 6 * smooth((k - 0.15) / 0.62);
        hands[0].set(-0.75, 0.85, 0); hands[1].set(0.75, 0.85, 0);
        break;
      }
      case 'handplant': {
        // upside down on the board, legs kicking
        const f = smooth((k - 0.1) / 0.2) * (1 - smooth((k - 0.75) / 0.2));
        riderRot.z = Math.PI * f;
        riderOff.y = BOARD_TOP + 1.47 * f + hop(k, 0.08, 0.32, 0.5) + hop(k, 0.72, 0.95, 0.5);
        hands[0].set(-0.22, 1.3, 0.05); hands[1].set(0.22, 1.3, 0.05);
        if (f < 0.4) { hands[0].set(-0.5, 0.7, 0.1); hands[1].set(0.5, 0.7, 0.1); }
        crouch = 0.1 + 0.4 * Math.abs(Math.sin(now * 8)) * f;
        break;
      }
      case 'hattrick': {
        // kick the board up, it lands on the head, then back under the feet
        y = hop(k, 0.08, 0.9, 0.95);
        const up = smooth((k - 0.15) / 0.17) * (1 - smooth((k - 0.66) / 0.14));
        boardOff.y = 0.12 + 1.73 * up + hop(k, 0.15, 0.32, 0.6) + hop(k, 0.66, 0.8, 0.4);
        boardRot.x = Math.PI * 2 * smooth((k - 0.15) / 0.17);
        hands[0].set(-0.32, 1.25 * up + 0.7 * (1 - up), 0.1); hands[1].set(0.32, 1.25 * up + 0.7 * (1 - up), 0.1);
        break;
      }
      case 'jam': {
        // playing the real instrument while riding, grooving on the beat
        const groove = Math.sin((now / BEAT) * Math.PI * 2);
        headBang = 0.25 * Math.max(0, groove);
        crouch = 0.15 + 0.1 * Math.abs(groove);
        lean = -0.05;
        jamOn = true;
        const fast = Math.sin(now * 30);
        if (ikind === 'guitar' || ikind === 'bass') {
          inst.position.set(0.02, 0.62, 0.2); inst.rotation.set(0, 0, 0.45);
          hands[1].set(0.32, 0.86, 0.24); hands[0].set(-0.06, 0.58 + 0.06 * fast, 0.3);
        } else if (ikind === 'keytar') {
          inst.position.set(0.0, 0.62, 0.22); inst.rotation.set(0.9, 0, 0.3);
          hands[1].set(0.3, 0.76, 0.24); hands[0].set(-0.12 + 0.08 * Math.sin(now * 9), 0.6, 0.32);
        } else if (ikind === 'sax') {
          inst.position.set(0.06, 0.72, 0.24); inst.rotation.set(0, 0, 0.15);
          hands[0].set(-0.02, 0.84, 0.3); hands[1].set(0.05, 0.6, 0.3);
          headBang = 0.15 * groove;
        } else if (ikind === 'mic') {
          inst.position.set(0.05, 1.05, 0.26); inst.rotation.set(0, 0, 1.9);
          hands[1].set(0.1, 0.98, 0.28); hands[0].set(-0.5, 1.15 + 0.1 * groove, 0.1);
        } else if (ikind === 'snare') {
          inst.position.set(0, 0.42, 0.32); inst.rotation.set(0.3, 0, 0);
          hands[0].set(-0.1, 0.62 + 0.1 * Math.max(0, fast), 0.34); hands[1].set(0.1, 0.62 + 0.1 * Math.max(0, -fast), 0.34);
        } else {
          inst.position.set(0, 0.46, 0.28); inst.rotation.set(0.25, 0, 0);
          hands[0].set(-0.1, 0.78 + 0.08 * Math.max(0, fast), 0.3); hands[1].set(0.1, 0.78 + 0.08 * Math.max(0, -fast), 0.3);
        }
        break;
      }
      case 'airguitar':
        tuck(0.12, 0.85, 0.3);
        y = hop(k, 0.1, 0.9, 1.0);
        hands[0].set(-0.42, 0.8, 0.28);
        hands[1].set(0.08, 0.55 + 0.14 * Math.sin(now * 32), 0.3);
        headBang = 0.45 * Math.sin(now * 16) * hop(k, 0.1, 0.9, 1);
        lean = -0.15;
        break;
      case 'surf': {
        // wheels come off, the crowd lifts the board, surf stance on the hands
        wheelOut = smooth(k / 0.12) * (1 - smooth((k - 0.88) / 0.1));
        crowdUp = smooth((k - 0.08) / 0.12) * (1 - smooth((k - 0.86) / 0.1));
        y = 0.55 * crowdUp + crowdUp * 0.06 * Math.sin((now / BEAT) * Math.PI * 2);
        lean = 0.12 * Math.sin((now / BEAT) * Math.PI);
        boardRot.z = 0.08 * Math.sin((now / BEAT) * Math.PI);
        hands[0].set(-0.6, 1.0 + 0.1 * b, 0.1); hands[1].set(0.6, 1.0 - 0.1 * b, 0.1);
        crouch = 0.3;
        break;
      }
    }
    crouch = Math.min(1, crouch);
    inst.visible = jamOn;

    air.position.y = y; air.rotation.y = spin;
    flip.rotation.set(flipX, 0, flipZ);
    rail.visible = railUp > 0.001;
    rail.position.y = -0.4 * (1 - railUp);
    sparks.forEach((sp, i) => {
      sp.visible = grinding;
      if (grinding) {
        const ph = (now * 3 + i / sparks.length) % 1;
        sp.position.set(-0.05 + (i % 2 ? 1 : -1) * ph * 0.5, 0.3 + ph * 0.25 - ph * ph * 0.4, 0.05 * (i % 3 - 1));
      }
    });
    board.position.copy(boardOff); board.rotation.copy(boardRot);
    rider.position.copy(riderOff); rider.rotation.copy(riderRot);
    for (const [i, w] of wheels.entries()) {
      const s = i ? 1 : -1;
      w.position.set(s * (0.28 + wheelOut * 0.6), -0.025 - wheelOut * 0.9, wheelOut * 0.5);
      w.rotation.z = wheelOut * 5 * s;
      w.visible = wheelOut < 0.98;
    }
    crowd.visible = crowdUp > 0.001;
    crowd.children.forEach((g, i) => {
      g.position.y = -0.75 + crowdUp * (0.72 + 0.07 * Math.sin((now / BEAT) * Math.PI * 2 + i));
      g.rotation.z = 0.15 * Math.sin(now * 3 + i * 1.7);
    });

    const drop = crouch * 0.3;
    upper.position.set(0, -drop + bob * 0.3, 0);
    upper.rotation.set(crouch * 0.25, 0, lean);
    head.rotation.set(0.12 * b * (trick ? 0.3 : 1) + headBang, 0.25 * Math.sin(now * 0.7) + headSpin, headSpin * 0.5);
    for (const [i, a] of arms.entries()) {
      const target = hands[i].clone().sub(upper.position);
      limb(a.arm, SH[i], target, 0.3 + 0.11);
      a.hand.position.copy(target);
    }
    for (const [i, leg] of legs.entries()) {
      tmpA.copy(FOOT[i]); tmpA.y += 0.06;
      tmpB.set(FOOT[i].x * 0.5, hipY - drop + bob * 0.3, 0);
      limb(leg, tmpA, tmpB, 0.34 + 0.16);
    }
    const blink = ((now + blinkAt) % 4) < 0.12 ? 0.15 : 1;
    for (const e of eyes) e.scale.y = blink;
  }

  update(0);
  return {
    def: d, root, rail, board,
    pose(tr, k, now) {
      if (tr) { trick = tr; t0 = now - k * DUR[tr]; } else trick = null;
      update(now);
      air.position.y = 0;
    },
    play(tr, now) { trick = tr; t0 = now; },
    update,
    busy: (now) => !!trick && now - t0 < DUR[trick],
  };
}

function mulberry(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

