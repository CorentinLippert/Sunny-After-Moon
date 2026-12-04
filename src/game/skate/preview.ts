// Preview of the 3D skaters for level 3 ("For the People"): all 8 on a festival skate plaza, with trick buttons.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { SKATERS, TRICKS, createSkater, type Trick } from './skaters';
import { part, roundBox, toon } from './toon';

export function startPreview(canvas: HTMLCanvasElement, ui: HTMLElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = skyTexture();
  scene.fog = new THREE.Fog('#f7b866', 22, 60);

  const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 200);
  camera.position.set(0, 2.2, 10);
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 0.9, 0);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minDistance = 2; controls.maxDistance = 22;

  scene.add(new THREE.HemisphereLight('#ffe7b0', '#6a4a8a', 1.4));
  const sun = new THREE.DirectionalLight('#fff2d0', 2.2);
  sun.position.set(-6, 9, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 6, bottom: -4 });
  scene.add(sun);

  buildPlaza(scene);

  const skaters = SKATERS.map((d, i) => {
    const s = createSkater(d);
    s.root.position.set((i - 3.5) * 1.45, 0, i % 2 ? -0.5 : 0.5);
    scene.add(s.root);
    return s;
  });

  // --- UI
  let selected = -1; // -1 = everybody
  let auto = true;
  const focus = new THREE.Vector3(0, 0.9, 0);
  const row = (cls: string) => { const d = document.createElement('div'); d.className = cls; ui.append(d); return d; };
  const btn = (parent: HTMLElement, label: string, on: () => void) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = on; parent.append(b); return b;
  };
  const who = row('row');
  const whoBtns = [btn(who, 'Everybody', () => pick(-1)), ...SKATERS.map((d, i) => btn(who, d.name, () => pick(i)))];
  const tr = row('row');
  const LABEL: Record<Trick, string> = {
    ollie: 'Ollie', kickflip: 'Kickflip', shuvit: '360 Shove-it', spin: '360 Spin', grab: 'Indy grab', manual: 'Manual', grind: 'Grind',
    backflip: 'Backflip', frontflip: 'Frontflip', superman: 'Superman', helicopter: 'Helicopter', handplant: 'Handstand',
    hattrick: 'Board on the head', airguitar: 'Air guitar', bail: 'Bail!', surf: 'Crowdsurf', jam: 'Jam (instrument)',
  };
  for (const t of TRICKS) btn(tr, LABEL[t], () => {
    const now = performance.now() / 1000;
    (selected < 0 ? skaters : [skaters[selected]]).forEach((s, i) => s.play(t, now + (selected < 0 ? i * 0.08 : 0)));
  });
  const autoBtn = btn(tr, 'Auto tricks: on', () => { auto = !auto; autoBtn.textContent = `Auto tricks: ${auto ? 'on' : 'off'}`; });
  function pick(i: number) {
    selected = i;
    whoBtns.forEach((b, j) => b.classList.toggle('on', j === i + 1));
    if (i < 0) focus.set(0, 0.9, 0); else focus.copy(skaters[i].root.position).setY(0.85);
    const off = i < 0 ? new THREE.Vector3(0, 1.4, 9.5) : new THREE.Vector3(0.6, 0.6, 3.6);
    camera.position.copy(focus).add(off);
  }
  pick(-1);

  // tricks fire on the beat (86 BPM half-time), so wait a bit before the first one
  const BEAT = 60 / 86;
  let nextAuto = 1;
  const easy: Trick[] = [...TRICKS, 'kickflip', 'backflip', 'spin'];

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  }

  renderer.setAnimationLoop(() => {
    const now = performance.now() / 1000;
    resize();
    if (auto && now > nextAuto) {
      nextAuto = (Math.floor(now / BEAT) + 2) * BEAT;
      const pool = selected < 0 ? skaters.filter((s) => !s.busy(now)) : [skaters[selected]].filter((s) => !s.busy(now));
      const s = pool[Math.floor(Math.random() * pool.length)];
      if (s) s.play(easy[Math.floor(Math.random() * easy.length)], now);
    }
    controls.target.lerp(focus, 0.08);
    controls.update();
    for (const s of skaters) s.update(now);
    renderer.render(scene, camera);
  });
  return { skaters, scene, camera, renderer };
}

function skyTexture() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#2b3a78'); gr.addColorStop(0.45, '#ce6a8a'); gr.addColorStop(0.75, '#fcb045'); gr.addColorStop(1, '#ffec00');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function ledTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 384;
  const g = c.getContext('2d')!;
  g.fillStyle = '#1b1030'; g.fillRect(0, 0, 1024, 384);
  for (let x = 0; x < 1024; x += 8) for (let y = 0; y < 384; y += 8) { g.fillStyle = `rgba(255,236,0,${0.04 + 0.04 * Math.sin(x * 0.02 + y * 0.03)})`; g.fillRect(x, y, 6, 6); }
  g.beginPath(); g.arc(512, 400, 230, Math.PI, 0); g.fillStyle = '#fcc400'; g.fill();
  g.font = '900 120px system-ui, sans-serif'; g.textAlign = 'center';
  g.lineWidth = 16; g.strokeStyle = '#3a140c'; g.strokeText('FOR THE PEOPLE', 512, 170); g.fillStyle = '#ffec00'; g.fillText('FOR THE PEOPLE', 512, 170);
  g.font = '800 54px system-ui, sans-serif'; g.fillStyle = '#6cbc92'; g.strokeText('SUNNY AFTER MOON', 512, 250); g.fillText('SUNNY AFTER MOON', 512, 250);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildPlaza(scene: THREE.Scene) {
  // concrete plaza on festival grass
  const grass = new THREE.Mesh(new THREE.CircleGeometry(80, 48), toon('#9fbf3a'));
  grass.rotation.x = -Math.PI / 2; grass.receiveShadow = true; scene.add(grass);
  const plaza = new THREE.Mesh(new THREE.PlaneGeometry(18, 7), toon('#d9cbb0'));
  plaza.rotation.x = -Math.PI / 2; plaza.position.y = 0.005; plaza.receiveShadow = true; scene.add(plaza);
  for (let x = -9; x <= 9; x += 1.5) {
    const l = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 7), toon('#b8a98d'));
    l.rotation.x = -Math.PI / 2; l.position.set(x, 0.008, 0); scene.add(l);
  }
  // quarter pipes left and right
  for (const s of [-1, 1]) {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0); shape.lineTo(1.6, 0); shape.lineTo(1.6, 1.4); shape.quadraticCurveTo(1.6, 0, 0, 0);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 5, bevelEnabled: false, curveSegments: 12 });
    geo.computeVertexNormals();
    const q = part(geo, s < 0 ? '#ce460a' : '#6cbc92');
    q.position.set(s * 9 + (s < 0 ? 0 : 0), 0, -2.5);
    if (s < 0) { q.scale.x = -1; }
    q.receiveShadow = true; scene.add(q);
    const rail = part(new THREE.CylinderGeometry(0.04, 0.04, 5, 8), '#9aa0a6');
    rail.rotation.x = Math.PI / 2; rail.position.set(s * 10.6, 1.42, 0); scene.add(rail);
  }
  // grind rail in front
  const rail = part(new THREE.CylinderGeometry(0.035, 0.035, 5, 8), '#ffec00');
  rail.rotation.z = Math.PI / 2; rail.position.set(0, 0.35, 2.4); scene.add(rail);
  for (const x of [-2.2, 2.2]) scene.add(part(new THREE.CylinderGeometry(0.03, 0.03, 0.35, 8), '#9aa0a6').translateX(x).translateY(0.17).translateZ(2.4));
  // festival stage with an LED wall
  const stage = part(roundBox(12, 1.4, 4, 0.1), '#3a2b4a'); stage.position.set(0, 0.7, -9); scene.add(stage);
  const led = new THREE.Mesh(new THREE.PlaneGeometry(10, 3.75), new THREE.MeshBasicMaterial({ map: ledTexture() }));
  led.position.set(0, 3.4, -10.6); scene.add(led);
  for (const x of [-5.6, 5.6]) { const p = part(roundBox(0.3, 6, 0.3, 0.05), '#2a2a2e'); p.position.set(x, 3, -10.5); scene.add(p); }
  const truss = part(roundBox(11.6, 0.3, 0.3, 0.05), '#2a2a2e'); truss.position.set(0, 6, -10.5); scene.add(truss);
  // bunting
  const cols = ['#ffec00', '#ce460a', '#6cbc92', '#96261b', '#b2cc3c', '#fcc400'];
  for (let i = 0; i < 30; i++) {
    const x = -11 + i * 0.76;
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.36, 3), toon(cols[i % cols.length]));
    f.rotation.z = Math.PI; f.position.set(x, 4.6 - 0.5 * Math.sin((i / 29) * Math.PI), -6); scene.add(f);
  }
  // a simple crowd at the back
  const tones = ['#f0c7a9', '#c9906c', '#8d5a3b', '#e5b08e', '#5e3a24'];
  const tees = ['#ffec00', '#ce460a', '#6cbc92', '#96261b', '#b2cc3c', '#2b3a78', '#fdf3e1'];
  const body = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.22, 0.5, 4, 8), new THREE.MeshToonMaterial({ color: '#ffffff' }), 140);
  const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshToonMaterial({ color: '#ffffff' }), 140);
  const m = new THREE.Matrix4(), c = new THREE.Color();
  for (let i = 0; i < 140; i++) {
    const x = -12 + (i % 35) * 0.7 + Math.random() * 0.3, z = -4.6 - Math.floor(i / 35) * 0.7 - Math.random() * 0.2;
    m.makeTranslation(x, 0.5, z); body.setMatrixAt(i, m); body.setColorAt(i, c.set(tees[i % tees.length]));
    m.makeTranslation(x, 1.08, z); heads.setMatrixAt(i, m); heads.setColorAt(i, c.set(tones[i % tones.length]));
  }
  scene.add(body, heads);
}
