import * as THREE from 'three';
import { craftMaterial, stoneMaterial, LAY_VERT } from '../gfx/materials.js';

// Objets mobiles du chantier : instances réécrites à la volée. La matrice transporte aussi, dans sa
// dernière ligne,
// une graine, l'avancement du montage (0..1) et un étirement vertical de la partie marquée «
// extensible ».
export const VERT = /* glsl */ `
in vec3 position;
in vec4 normal, aEdge, aInfo;
in float aOrder;
in mat4 instanceMatrix;
#ifndef DEPTH_PASS
out vec3 vP, vN;
out vec4 vE;
flat out vec4 vI;
out float vA;
#endif
void main() {
  mat4 M = instanceMatrix;
  float sd = M[0][3], pr = M[1][3];
  M[0][3] = 0.;
  M[1][3] = 0.;
  M[2][3] = 0.;
  float a = (pr-aOrder)/.05;
  if (a<=0.) {
    gl_Position = vec4(0., 0., 9., 1.);
#ifndef DEPTH_PASS
    vP = vec3(0.);
    vN = vec3(0., 1., 0.);
    vE = vec4(1.);
    vI = vec4(0.);
    vA = 0.;
#endif
    return;
  }
  vec4 w = M*vec4(position, 1.);
  float k = clamp(a, 0., 1.);
  w.y += (1.-k)*(1.-k)*.7;
#ifndef DEPTH_PASS
  vP = w.xyz;
  vN = mat3(M)*(normal.xyz/max(vec3(dot(M[0].xyz, M[0].xyz), dot(M[1].xyz, M[1].xyz), dot(M[2].xyz, M[2].xyz)), 1e-6));
  vE = aEdge*4.;
  vI = aInfo;
  vI.x = fract(aInfo.x/255.+sd*7.137);
  vA = 1.;
#endif
  gl_Position = projectionMatrix*viewMatrix*w;
}
`;
export const VFREE = /* glsl */ `
in vec3 position;
in vec4 normal, aEdge, aInfo;
#ifndef DEPTH_PASS
out vec3 vP, vN, vL;
out vec4 vE;
flat out vec4 vI;
out float vA;
flat out float vF;
#endif
void main() {
  vec4 w = modelMatrix*vec4(position, 1.);
#ifndef DEPTH_PASS
  vP = w.xyz;
  vL = position;
  vF = normal.w;
  vN = mat3(modelMatrix)*normal.xyz;
  vE = aEdge*4.;
  vI = aInfo;
  vI.x = aInfo.x/255.;
  vA = 1.;
#endif
  gl_Position = projectionMatrix*viewMatrix*w;
}
`;
const VPIERRE = /* glsl */ `
in vec3 position;
in vec4 normal, aEdge, aInfo;
#ifndef DEPTH_PASS
out vec3 vP, vN;
out vec4 vE;
flat out vec4 vI;
out float vA, vO;
flat out float vS;
#endif
void main() {
  vec4 w = modelMatrix*vec4(position, 1.);
#ifndef DEPTH_PASS
  vP = w.xyz;
  vN = mat3(modelMatrix)*normal.xyz;
  vE = aEdge*4.;
  vI = aInfo;
  vO = aInfo.z/255.;
  vI.x = aInfo.x/255.;
  vA = 2.;
  vS = .37;
#endif
  gl_Position = projectionMatrix*viewMatrix*w;
}
`;
let mPool = null;
let mFree = null;
let mPierre = null;
let mVieille = null;
const mMain = new Map();
export const poolCraft = () => (mPool ||= craftMaterial({ vert: VERT }));
/** Matériau pour pièces orientées librement (grues, cordages, roues). */
export const freeCraft = () => (mFree ||= craftMaterial({ vert: VFREE, objet: 1 }));
/** Même liberté pour la pierre appareillée : pans de mur qui tombent, sculptures descendues. */
export const freeStone = () => (mPierre ||= stoneMaterial({ vert: VPIERRE }));
/**
 * La pierre qu'on a en main, avant qu'elle n'entre dans le mur : même grain et même teinte que
 * là-bas.
 */
export const pierreMain = (graine) => {
  let m = mMain.get(graine);
  if (!m) {
    mMain.set(
      graine,
      (m = stoneMaterial({
        vert: VPIERRE.replace('vA = 2.;\n  vS = .37;', 'vA=.002;vS=uGr;').replace(
          'in vec3 position;',
          'uniform float uGr;in vec3 position;',
        ),
        uniforms: { uGr: { value: graine } },
      })),
    );
  }

  return m;
};

/** Pierre de trois cents ans : crasse, lichen, et un reste de couleur. */
export const vieillePierre = () =>
  (mVieille ||= stoneMaterial({
    vert: VPIERRE,
    uniforms: { uUsure: { value: 0.9 }, uPaint: { value: 0.3 } },
  }));

export class Pool {
  constructor(rendu, geo, cap = 64, { shadow = [0, 1], material = null, parent = null } = {}) {
    const maillage = (this.m = new THREE.InstancedMesh(geo, material || poolCraft(), cap));
    maillage.matrixAutoUpdate = false;
    maillage.matrixWorldAutoUpdate = false;
    maillage.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    maillage.count = 0;
    this.cap = cap;
    this.n = 0;
    this.r = geo.boundingSphere.radius + geo.boundingSphere.center.length();
    maillage.ws = new THREE.Sphere(new THREE.Vector3(), 1);
    maillage.boundingSphere = maillage.ws;
    maillage.visible = false;
    rendu.add(maillage, { shadow, parent });
    this.lo = [0, 0, 0];
    this.hi = [0, 0, 0];
  }

  begin() {
    this.n = 0;
    this.lo.fill(1e9);
    this.hi.fill(-1e9);
    return this;
  }

  put(x, y, z, a = 0, lay = 1.1, sx = 1, sy = 1, sz = 1, seed = null) {
    if (this.n >= this.cap) {
      return;
    }

    const i = this.n++;
    const q = i * 16;
    const array = this.m.instanceMatrix.array;
    const c = Math.cos(a);
    const s = Math.sin(a);
    array[q] = c * sx;
    array[q + 1] = 0;
    array[q + 2] = -s * sx;
    array[q + 3] = seed ?? (i * 0.618034) % 1;
    array[q + 4] = 0;
    array[q + 5] = sy;
    array[q + 6] = 0;
    array[q + 7] = lay;
    array[q + 8] = s * sz;
    array[q + 9] = 0;
    array[q + 10] = c * sz;
    array[q + 11] = 0;
    array[q + 12] = x;
    array[q + 13] = y;
    array[q + 14] = z;
    array[q + 15] = 1;
    const L = this.lo;
    const H = this.hi;
    if (x < L[0]) {
      L[0] = x;
    }

    if (y < L[1]) {
      L[1] = y;
    }

    if (z < L[2]) {
      L[2] = z;
    }

    if (x > H[0]) {
      H[0] = x;
    }

    if (y > H[1]) {
      H[1] = y;
    }

    if (z > H[2]) {
      H[2] = z;
    }
  }

  end() {
    const maillage = this.m;
    maillage.count = this.n;
    maillage.visible = this.n > 0;
    if (!this.n) {
      return;
    }

    const instanceMatrix = maillage.instanceMatrix;
    instanceMatrix.clearUpdateRanges();
    instanceMatrix.addUpdateRange(0, this.n * 16);
    instanceMatrix.needsUpdate = true;
    const L = this.lo;
    const H = this.hi;
    maillage.ws.center.set((L[0] + H[0]) / 2, (L[1] + H[1]) / 2, (L[2] + H[2]) / 2);
    maillage.ws.radius = Math.hypot(H[0] - L[0], H[1] - L[1], H[2] - L[2]) / 2 + this.r * 1.6;
  }
}
/**
 * Range l'ordre de montage d'une géométrie du bas vers le haut (bâtiments légers qui « poussent »).
 */
export function layByHeight(part, k = 0.9) {
  const geo = part.geo || part;
  const position = geo.attributes.position;
  const aOrder = geo.attributes.aOrder;
  const boundingBox = geo.boundingBox;
  const H = boundingBox.max.y - boundingBox.min.y || 1;
  for (let i = 0; i < position.count; i++) {
    aOrder.array[i] = Math.max(
      1,
      Math.round(((position.getY(i) - boundingBox.min.y) / H) * k * 65000),
    );
  }

  aOrder.needsUpdate = true;
  return part;
}
