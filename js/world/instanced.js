import * as THREE from 'three';
import { T, S, LAY_VERT, craftMaterial } from '../gfx/materials.js';

// Répétition de géométries du chantier (maisons, arbres, outils) : une seule commande de dessin par type.
const VERT = /* glsl */`in vec3 position;in vec4 normal,aEdge,aInfo;in mat4 instanceMatrix;
#ifndef DEPTH_PASS
out vec3 vP,vN;out vec4 vE;flat out vec4 vI;out float vA;
#endif
void main(){mat4 M=instanceMatrix;float sd=M[0][3];M[0][3]=0.;vec4 w=M*vec4(position,1.);
#ifndef DEPTH_PASS
 vP=w.xyz;vN=mat3(M)*normal.xyz;vE=aEdge*4.;vI=aInfo;vI.x=fract(aInfo.x/255.+sd*7.137);vA=1.;
#endif
 gl_Position=projectionMatrix*viewMatrix*w;}`;
let mat = null; export const instancedCraft = () => mat ||= craftMaterial({ vert: VERT });
/** Une matrice par objet ; la case 3 transporte une graine, propre à chacun. */
export function matrices(items) { const A = new Float32Array(items.length * 16); items.forEach((o, i) => { const c = Math.cos(o.a || 0), s = Math.sin(o.a || 0), k = o.s ?? 1, sx = k * (o.sx ?? 1), sy = k * (o.sy ?? 1), sz = k * (o.sz ?? 1); A.set([c * sx, 0, -s * sx, (o.seed ?? (i * .618) % 1), 0, sy, 0, 0, s * sz, 0, c * sz, 0, o.x, o.y, o.z, 1], i * 16); }); return A; }
/** Sphère qui contient un objet posé : centre et rayon, au monde. */
export function bornes(geo, o) { const b = geo.boundingSphere, k = o.s ?? 1, sx = k * (o.sx ?? 1), sy = k * (o.sy ?? 1), sz = k * (o.sz ?? 1), c = Math.cos(o.a || 0), s = Math.sin(o.a || 0), x = b.center.x * sx, z = b.center.z * sz; return [o.x + c * x + s * z, o.y + b.center.y * sy, o.z - s * x + c * z, b.radius * Math.max(sx, sy, sz)]; }
/** items : [{x,y,z,a,s?,sx?,sy?,sz?}] */
export function instances(P, geo, items, { shadow = [0, 1, 2], probe = false, material = instancedCraft(), parent = null } = {}) {
  const m = new THREE.InstancedMesh(geo, material, items.length); m.matrixAutoUpdate = false; m.instanceMatrix.array.set(matrices(items));
  // sphère englobante calculée à la main : la matrice transporte aussi une graine
  const b = geo.boundingSphere, box = new THREE.Box3(), v = new THREE.Vector3(); for (const o of items) { const r = (b.radius + b.center.length()) * (o.s ?? 1) * Math.max(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1); box.expandByPoint(v.set(o.x - r, o.y - r, o.z - r)); box.expandByPoint(v.set(o.x + r, o.y + r, o.z + r)); } m.ws = box.getBoundingSphere(new THREE.Sphere()); m.boundingSphere = m.ws; P.add(m, { shadow, probe, parent }); return m;
}
