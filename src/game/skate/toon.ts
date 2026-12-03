// Toon look for the skate level: flat 3-step shading plus a thick ink outline on every part.
import * as THREE from 'three';

export const INK = '#3a140c';

const ramp = new THREE.DataTexture(new Uint8Array([90, 90, 90, 255, 190, 190, 190, 255, 255, 255, 255, 255]), 3, 1);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
ramp.needsUpdate = true;

const mats = new Map<string, THREE.MeshToonMaterial>();
export function toon(color: string): THREE.MeshToonMaterial {
  let m = mats.get(color);
  if (!m) mats.set(color, (m = new THREE.MeshToonMaterial({ color, gradientMap: ramp })));
  return m;
}

// Inverted hull: the back faces, pushed out along the normals, drawn in ink.
export const outlineMat = new THREE.ShaderMaterial({
  uniforms: { thick: { value: 0.014 }, color: { value: new THREE.Color(INK) } },
  vertexShader: `uniform float thick;
    void main() {
      vec3 p = position + normalize(normal) * thick;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }`,
  fragmentShader: `uniform vec3 color; void main() { gl_FragColor = vec4(color, 1.0); }`,
  side: THREE.BackSide,
});

/** A toon mesh with its outline as a child. */
export function part(geo: THREE.BufferGeometry, color: string, outline = true): THREE.Mesh {
  const m = new THREE.Mesh(geo, toon(color));
  m.castShadow = true;
  if (outline) m.add(new THREE.Mesh(geo, outlineMat));
  return m;
}

export const sphere = (r: number, seg = 20) => new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75));
export const capsule = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 6, 14);

export function at<T extends THREE.Object3D>(o: T, x: number, y: number, z: number, sx = 1, sy = sx, sz = sx): T {
  o.position.set(x, y, z);
  o.scale.set(sx, sy, sz);
  return o;
}

/** Rounded box: a box with bevelled edges, so the outline has no gaps at the corners. */
export function roundBox(w: number, h: number, d: number, r: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const x = -w / 2, y = -d / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 4 });
  g.rotateX(Math.PI / 2);
  g.translate(0, h / 2, 0);
  g.computeVertexNormals();
  return g;
}
