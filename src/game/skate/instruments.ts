// The band's instruments, toon style: held by the skaters when they jam (the "super coin" pick-up),
// floating as pick-ups, and as gear lying on the track (the staccato obstacles).
import * as THREE from 'three';
import { part, sphere, capsule, at, roundBox } from './toon';

export { INSTRUMENT, INSTRUMENT_NAME } from './sim';

const GOLD = '#e8b923';

/** a handheld instrument, about 0.8 m long, lying along +x (neck to the right), facing +z */
export function instrument(kind: string, color = '#ce460a'): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'guitar' || kind === 'bass') {
    const long = kind === 'bass' ? 1.25 : 1;
    g.add(at(part(sphere(0.16, 16), color), -0.18, 0, 0, 1, 0.95, 0.35));
    g.add(at(part(sphere(0.12, 16), color), 0.0, 0.02, 0, 1, 0.85, 0.35));
    g.add(at(new THREE.Mesh(new THREE.CircleGeometry(0.045, 14), new THREE.MeshBasicMaterial({ color: '#1d1d22' })), -0.08, 0.01, 0.06));
    g.add(at(part(roundBox(0.5 * long, 0.05, 0.035, 0.012), '#6b3a1a'), 0.08 + 0.25 * long, 0.01, 0));
    g.add(at(part(roundBox(0.11, 0.08, 0.035, 0.015), '#3a2a1e'), 0.08 + 0.5 * long + 0.05, 0.01, 0));
    g.add(at(part(roundBox(0.08, 0.02, 0.04, 0.008), '#c7ccd1'), -0.24, 0, 0.05));
  } else if (kind === 'sax') {
    const body = part(new THREE.CylinderGeometry(0.05, 0.075, 0.55, 14), GOLD); body.rotation.z = -0.2; g.add(at(body, 0, 0.05, 0));
    const bow = part(new THREE.TorusGeometry(0.08, 0.06, 10, 16, Math.PI), GOLD); bow.rotation.z = Math.PI; g.add(at(bow, -0.02, -0.25, 0));
    const bell = part(new THREE.CylinderGeometry(0.12, 0.06, 0.18, 16, 1, true), GOLD); bell.rotation.z = -0.5; g.add(at(bell, -0.13, -0.12, 0));
    const neck = part(new THREE.CylinderGeometry(0.02, 0.03, 0.2, 8), GOLD); neck.rotation.z = 1.1; g.add(at(neck, 0.12, 0.34, 0));
    g.add(at(part(capsule(0.018, 0.06), '#1d1d22'), 0.22, 0.38, 0).rotateZ(1.3));
    for (let i = 0; i < 4; i++) g.add(at(part(sphere(0.022, 8), '#fdf3e1', false), 0.02 - i * 0.025, 0.2 - i * 0.11, 0.06));
  } else if (kind === 'keytar') {
    g.add(at(part(roundBox(0.62, 0.05, 0.16, 0.03), color), 0, 0, 0));
    g.add(at(part(roundBox(0.3, 0.04, 0.06, 0.015), color), 0.42, 0.04, 0));
    for (let i = 0; i < 9; i++) g.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.012, 0.09), new THREE.MeshBasicMaterial({ color: '#fdf3e1' })), -0.24 + i * 0.052, 0.03, 0.02));
    for (let i = 0; i < 8; i++) if (i % 7 !== 2 && i % 7 !== 6) g.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.016, 0.05), new THREE.MeshBasicMaterial({ color: '#1d1d22' })), -0.215 + i * 0.052, 0.035, 0));
  } else if (kind === 'mic') {
    g.add(at(part(capsule(0.025, 0.2), '#1d1d22'), 0, 0, 0).rotateZ(Math.PI / 2));
    g.add(at(part(sphere(0.055, 12), '#c7ccd1'), 0.17, 0, 0));
  } else if (kind === 'snare') {
    const d = part(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 20), color); g.add(d);
    g.add(at(part(new THREE.CylinderGeometry(0.181, 0.181, 0.02, 20), '#fdf3e1', false), 0, 0.065, 0));
    for (const s of [-1, 1]) { const st = part(capsule(0.012, 0.36), '#e6d8bb'); st.rotation.z = s * 0.9; g.add(at(st, s * 0.12, 0.18, 0.1)); }
  } else if (kind === 'djembe') {
    g.add(at(part(new THREE.CylinderGeometry(0.17, 0.1, 0.24, 16), '#8b5a2b'), 0, 0.12, 0));
    g.add(at(part(new THREE.CylinderGeometry(0.08, 0.14, 0.2, 16), '#8b5a2b'), 0, -0.1, 0));
    g.add(at(part(new THREE.CylinderGeometry(0.175, 0.175, 0.02, 16), '#f1dfb8', false), 0, 0.245, 0));
    for (let i = 0; i < 6; i++) { const r = part(new THREE.CylinderGeometry(0.006, 0.006, 0.24, 4), '#ce460a', false); const a = (i / 6) * Math.PI * 2; r.position.set(Math.cos(a) * 0.15, 0.12, Math.sin(a) * 0.15); g.add(r); }
  }
  return g;
}

/** gear lying on the track for the staccato hops: low (h about 0.4) or high (h about 0.8), all with a glow ring so you see them coming */
export function gear(h: number, i: number): THREE.Group {
  const g = new THREE.Group();
  const low = h < 0.6;
  const pick = i % (low ? 3 : 4);
  if (low && pick === 0) {
    // floor monitor wedge
    const sh = new THREE.Shape(); sh.moveTo(-0.35, 0); sh.lineTo(0.35, 0); sh.lineTo(0.2, h); sh.lineTo(-0.3, h * 0.55); sh.lineTo(-0.35, 0);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.7, bevelEnabled: false }); geo.translate(0, 0, -0.35); geo.computeVertexNormals();
    g.add(part(geo, '#26262b'));
    const grille = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.6), new THREE.MeshToonMaterial({ color: '#3a3a44' })); grille.rotation.set(0, -Math.PI / 2, 0); grille.rotation.order = 'YXZ'; g.add(at(grille, -0.05, h * 0.78, 0));
  } else if (low && pick === 1) {
    g.add(at(instrument('djembe'), 0, 0.2, 0, 1.25));
  } else if (low) {
    const sn = instrument('snare', '#ce460a'); g.add(at(sn, 0, h - 0.13, 0, 1.3));
    for (const a of [0, 2.1, 4.2]) { const leg = part(new THREE.CylinderGeometry(0.012, 0.012, h, 5), '#9aa0a6'); leg.position.set(Math.cos(a) * 0.15, h / 2 - 0.08, Math.sin(a) * 0.15); g.add(leg); }
  } else if (pick === 0) {
    // kick drum on its side, logo skin facing the camera
    const k = part(new THREE.CylinderGeometry(h / 2, h / 2, 0.45, 24), '#96261b'); k.rotation.x = Math.PI / 2; g.add(at(k, 0, h / 2, 0));
    g.add(at(new THREE.Mesh(new THREE.CircleGeometry(h / 2 - 0.04, 24), new THREE.MeshToonMaterial({ color: '#ffec00' })), 0, h / 2, 0.23));
    g.add(at(new THREE.Mesh(new THREE.RingGeometry(h / 2 - 0.18, h / 2 - 0.12, 24), new THREE.MeshBasicMaterial({ color: '#ce460a' })), 0, h / 2, 0.235));
  } else if (pick === 1) {
    // guitar amp combo
    g.add(at(part(roundBox(0.7, h, 0.4, 0.06), '#1d1d22'), 0, h / 2, 0));
    g.add(at(new THREE.Mesh(new THREE.PlaneGeometry(0.58, h * 0.58), new THREE.MeshToonMaterial({ color: '#c9b58a' })), 0, h * 0.42, 0.205));
    g.add(at(new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.1), new THREE.MeshBasicMaterial({ color: '#ffec00' })), 0, h * 0.86, 0.205));
  } else if (pick === 2) {
    // keyboard on an X stand
    for (const s of [-1, 1]) { const l = part(new THREE.CylinderGeometry(0.02, 0.02, h * 1.15, 6), '#9aa0a6'); l.rotation.x = s * 0.55; g.add(at(l, 0, h / 2 - 0.05, 0)); }
    const kb = instrument('keytar', '#6cbc92'); kb.scale.set(1.3, 1.6, 1.6); g.add(at(kb, 0, h - 0.03, 0, 1.3, 1.6, 1.6));
  } else {
    // guitar on a stand, flight case behind it
    g.add(at(part(roundBox(0.8, h * 0.7, 0.35, 0.04), '#26262b'), 0, h * 0.35, -0.3));
    const gt = instrument('guitar', '#ffec00'); gt.rotation.z = Math.PI / 2 - 0.15; g.add(at(gt, 0, h * 0.42, 0.1, 0.9));
  }
  // glow ring on the deck: pulses on the beat (play.ts)
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.55, 28), new THREE.MeshBasicMaterial({ color: '#ff4fd8', transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; ring.name = 'ring'; g.add(ring);
  return g;
}
