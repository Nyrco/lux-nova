import * as THREE from 'three';
import { T, S, LAY_VERT, craftMaterial } from '../gfx/materials.js';

// Répétition de géométries du chantier (maisons, arbres, outils) : une seule commande de dessin par
// type.
const VERT = /* glsl */ `
in vec3 position;
in vec4 normal, aEdge, aInfo;
in mat4 instanceMatrix;
#ifndef DEPTH_PASS
out vec3 vP, vN;
out vec4 vE;
flat out vec4 vI;
out float vA;
#endif
void main() {
  mat4 M = instanceMatrix;
  float sd = M[0][3];
  M[0][3] = 0.;
  vec4 w = M*vec4(position, 1.);
#ifndef DEPTH_PASS
  vP = w.xyz;
  vN = mat3(M)*normal.xyz;
  vE = aEdge*4.;
  vI = aInfo;
  vI.x = fract(aInfo.x/255.+sd*7.137);
  vA = 1.;
#endif
  gl_Position = projectionMatrix*viewMatrix*w;
}
`;
let mat = null;
export const instancedCraft = () => (mat ||= craftMaterial({ vert: VERT }));
/** Une matrice par objet ; la case 3 transporte une graine, propre à chacun. */
export function matrices(items) {
  const nombres = new Float32Array(items.length * 16);
  items.forEach((item, i) => {
    const c = Math.cos(item.a || 0);
    const s = Math.sin(item.a || 0);
    const k = item.s ?? 1;
    const sx = k * (item.sx ?? 1);
    const sy = k * (item.sy ?? 1);
    const sz = k * (item.sz ?? 1);
    nombres.set(
      [
        c * sx,
        0,
        -s * sx,
        item.seed ?? (i * 0.618) % 1,
        0,
        sy,
        0,
        0,
        s * sz,
        0,
        c * sz,
        0,
        item.x,
        item.y,
        item.z,
        1,
      ],
      i * 16,
    );
  });
  return nombres;
}

/** Sphère qui contient un objet posé : centre et rayon, au monde. */
export function bornes(geo, o) {
  const boundingSphere = geo.boundingSphere;
  const k = o.s ?? 1;
  const sx = k * (o.sx ?? 1);
  const sy = k * (o.sy ?? 1);
  const sz = k * (o.sz ?? 1);
  const c = Math.cos(o.a || 0);
  const s = Math.sin(o.a || 0);
  const x = boundingSphere.center.x * sx;
  const z = boundingSphere.center.z * sz;
  return [
    o.x + c * x + s * z, o.y + boundingSphere.center.y * sy, o.z - s * x + c * z,
    boundingSphere.radius * Math.max(sx, sy, sz),
  ];
}

/** items : [{x,y,z,a,s?,sx?,sy?,sz?}] */
export function instances(
  P,
  geo,
  items,
  { shadow = [0, 1, 2], probe = false, material = instancedCraft(), parent = null } = {},
) {
  const m = new THREE.InstancedMesh(geo, material, items.length);
  m.matrixAutoUpdate = false;
  m.instanceMatrix.array.set(matrices(items));
  // sphère englobante calculée à la main : la matrice transporte aussi une graine
  const boundingSphere = geo.boundingSphere;
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  for (const item of items) {
    const r =
      (boundingSphere.radius + boundingSphere.center.length()) *
      (item.s ?? 1) *
      Math.max(item.sx ?? 1, item.sy ?? 1, item.sz ?? 1);
    box.expandByPoint(v.set(item.x - r, item.y - r, item.z - r));
    box.expandByPoint(v.set(item.x + r, item.y + r, item.z + r));
  }

  m.ws = box.getBoundingSphere(new THREE.Sphere());
  m.boundingSphere = m.ws;
  P.add(m, { shadow, probe, parent });
  return m;
}
