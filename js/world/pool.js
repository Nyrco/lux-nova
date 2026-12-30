import * as THREE from 'three';
import { craftMaterial, stoneMaterial, LAY_VERT } from '../gfx/materials.js';

// Objets mobiles du chantier : instances réécrites à la volée. La matrice transporte aussi, dans sa dernière ligne,
// une graine, l'avancement du montage (0..1) et un étirement vertical de la partie marquée « extensible ».
export const VERT = /* glsl */`in vec3 position;in vec4 normal,aEdge,aInfo;in float aOrder;in mat4 instanceMatrix;
#ifndef DEPTH_PASS
out vec3 vP,vN;out vec4 vE;flat out vec4 vI;out float vA;
#endif
void main(){mat4 M=instanceMatrix;float sd=M[0][3],pr=M[1][3];M[0][3]=0.;M[1][3]=0.;M[2][3]=0.;float a=(pr-aOrder)/.05;
 if(a<=0.){gl_Position=vec4(0.,0.,9.,1.);
#ifndef DEPTH_PASS
 vP=vec3(0.);vN=vec3(0.,1.,0.);vE=vec4(1.);vI=vec4(0.);vA=0.;
#endif
 return;}
 vec4 w=M*vec4(position,1.);float k=clamp(a,0.,1.);w.y+=(1.-k)*(1.-k)*.7;
#ifndef DEPTH_PASS
 vP=w.xyz;vN=mat3(M)*(normal.xyz/max(vec3(dot(M[0].xyz,M[0].xyz),dot(M[1].xyz,M[1].xyz),dot(M[2].xyz,M[2].xyz)),1e-6));vE=aEdge*4.;vI=aInfo;vI.x=fract(aInfo.x/255.+sd*7.137);vA=1.;
#endif
 gl_Position=projectionMatrix*viewMatrix*w;}`;
export const VFREE = /* glsl */`in vec3 position;in vec4 normal,aEdge,aInfo;
#ifndef DEPTH_PASS
out vec3 vP,vN,vL;out vec4 vE;flat out vec4 vI;out float vA;flat out float vF;
#endif
void main(){vec4 w=modelMatrix*vec4(position,1.);
#ifndef DEPTH_PASS
 vP=w.xyz;vL=position;vF=normal.w;vN=mat3(modelMatrix)*normal.xyz;vE=aEdge*4.;vI=aInfo;vI.x=aInfo.x/255.;vA=1.;
#endif
 gl_Position=projectionMatrix*viewMatrix*w;}`;
const VPIERRE = /* glsl */`in vec3 position;in vec4 normal,aEdge,aInfo;
#ifndef DEPTH_PASS
out vec3 vP,vN;out vec4 vE;flat out vec4 vI;out float vA,vO;flat out float vS;
#endif
void main(){vec4 w=modelMatrix*vec4(position,1.);
#ifndef DEPTH_PASS
 vP=w.xyz;vN=mat3(modelMatrix)*normal.xyz;vE=aEdge*4.;vI=aInfo;vO=aInfo.z/255.;vI.x=aInfo.x/255.;vA=2.;vS=.37;
#endif
 gl_Position=projectionMatrix*viewMatrix*w;}`;
let mPool = null, mFree = null, mPierre = null, mVieille = null; const mMain = new Map();
export const poolCraft = () => mPool ||= craftMaterial({ vert: VERT });
/** Matériau pour pièces orientées librement (grues, cordages, roues). */
export const freeCraft = () => mFree ||= craftMaterial({ vert: VFREE, objet: 1 });
/** Même liberté pour la pierre appareillée : pans de mur qui tombent, sculptures descendues. */
export const freeStone = () => mPierre ||= stoneMaterial({ vert: VPIERRE });
/** La pierre qu'on a en main, avant qu'elle n'entre dans le mur : même grain et même teinte que là-bas. */
export const pierreMain = graine => { let m = mMain.get(graine); if (!m) mMain.set(graine, m = stoneMaterial({ vert: VPIERRE.replace('vA=2.;vS=.37;', 'vA=.002;vS=uGr;').replace('in vec3 position;', 'uniform float uGr;in vec3 position;'), uniforms: { uGr: { value: graine } } })); return m; };
/** Pierre de trois cents ans : crasse, lichen, et un reste de couleur. */
export const vieillePierre = () => mVieille ||= stoneMaterial({ vert: VPIERRE, uniforms: { uUsure: { value: .9 }, uPaint: { value: .30 } } });

export class Pool {
  constructor(P, geo, cap = 64, { shadow = [0, 1], material = null, parent = null } = {}) {
    const m = this.m = new THREE.InstancedMesh(geo, material || poolCraft(), cap); m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; this.cap = cap; this.n = 0; this.r = geo.boundingSphere.radius + geo.boundingSphere.center.length(); m.ws = new THREE.Sphere(new THREE.Vector3(), 1); m.boundingSphere = m.ws; m.visible = false; P.add(m, { shadow, parent }); this.lo = [0, 0, 0]; this.hi = [0, 0, 0];
  }
  begin() { this.n = 0; this.lo.fill(1e9); this.hi.fill(-1e9); return this; }
  put(x, y, z, a = 0, lay = 1.1, sx = 1, sy = 1, sz = 1, seed = null) {
    if (this.n >= this.cap) return; const i = this.n++, q = i * 16, e = this.m.instanceMatrix.array, c = Math.cos(a), s = Math.sin(a); e[q] = c * sx; e[q + 1] = 0; e[q + 2] = -s * sx; e[q + 3] = seed ?? (i * .618034) % 1; e[q + 4] = 0; e[q + 5] = sy; e[q + 6] = 0; e[q + 7] = lay; e[q + 8] = s * sz; e[q + 9] = 0; e[q + 10] = c * sz; e[q + 11] = 0; e[q + 12] = x; e[q + 13] = y; e[q + 14] = z; e[q + 15] = 1;
    const L = this.lo, H = this.hi; if (x < L[0]) L[0] = x; if (y < L[1]) L[1] = y; if (z < L[2]) L[2] = z; if (x > H[0]) H[0] = x; if (y > H[1]) H[1] = y; if (z > H[2]) H[2] = z;
  }
  end() { const m = this.m; m.count = this.n; m.visible = this.n > 0; if (!this.n) return; const b = m.instanceMatrix; b.clearUpdateRanges(); b.addUpdateRange(0, this.n * 16); b.needsUpdate = true; const L = this.lo, H = this.hi; m.ws.center.set((L[0] + H[0]) / 2, (L[1] + H[1]) / 2, (L[2] + H[2]) / 2); m.ws.radius = Math.hypot(H[0] - L[0], H[1] - L[1], H[2] - L[2]) / 2 + this.r * 1.6; }
}
/** Range l'ordre de montage d'une géométrie du bas vers le haut (bâtiments légers qui « poussent »). */
export function layByHeight(part, k = .9) { const g = part.geo || part, p = g.attributes.position, o = g.attributes.aOrder, b = g.boundingBox, H = b.max.y - b.min.y || 1; for (let i = 0; i < p.count; i++) o.array[i] = Math.max(1, Math.round((p.getY(i) - b.min.y) / H * k * 65000)); o.needsUpdate = true; return part; }
