import * as THREE from 'three';
import { LAYER } from '../gfx/shadows.js';
import { bornes, matrices } from './instanced.js';
const { abs, hypot, max, tan, PI } = Math;

// Semis : un objet répété des centaines de fois (maisons, arbres) dont on ne dessine que ce qui se voit. Près, le modèle entier ;
// plus loin, `loin`, sans les épaisseurs qui feraient moins d'un point à l'écran. Chaque ombre a sa propre liste, prise dans le
// champ du soleil et non dans celui de l'œil : une maison dans le dos du joueur garde son ombre devant lui.
const M = new THREE.Matrix4(), PL = new Float32Array(24);
/** Les six plans d'un champ de vision, tournés vers le dedans. */
export function plans(cam, out = PL) {
  const m = M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements;
  for (let i = 0; i < 6; i++) { const k = i >> 1, s = i & 1 ? -1 : 1, a = m[3] + s * m[k], b = m[7] + s * m[4 + k], c = m[11] + s * m[8 + k], d = m[15] + s * m[12 + k], l = hypot(a, b, c); out[i * 4] = a / l; out[i * 4 + 1] = b / l; out[i * 4 + 2] = c / l; out[i * 4 + 3] = d / l; } return out;
}
export const dedans = (p, x, y, z, r) => { for (let i = 0; i < 24; i += 4) if (p[i] * x + p[i + 1] * y + p[i + 2] * z + p[i + 3] < -r) return false; return true; };
/** Distance où un détail de `e` mètres ne fait plus qu'un point, pour une image de h points et un champ de `fov` degrés. */
export const portee = (e, h, fov) => e * h / (2 * tan(fov * PI / 360));

export class Semis {
  /** items : [{x,y,z,a,s…}] ; loin : modèle allégé ; e : le plus gros détail qu'il perd (m) ; shadow : cascades où il porte ombre. */
  constructor(P, geo, items, { loin = null, e = .045, shadow = [], material }) {
    const n = items.length; this.P = P; this.n = n; this.e = e; this.src = matrices(items); this.sph = new Float32Array(n * 4); items.forEach((o, i) => this.sph.set(bornes(geo, o), i * 4));
    const fait = (g, layer) => { const m = new THREE.InstancedMesh(g, material, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.matrixAutoUpdate = false; m.frustumCulled = false; m.count = 0; m.visible = false; P.add(m, { shadow: layer == null ? [] : [layer] }); if (layer != null) m.layers.disable(LAYER.MAIN); return m; };
    this.vue = [fait(geo), loin && fait(loin)].filter(Boolean); this.omb = {}; for (const i of shadow) this.omb[i] = fait(loin || geo, i); this.der = { x: 1e9, y: 0, z: 0, f: new THREE.Vector3(), a: 0, b: 0 }; P.semis.push(this);
  }
  copie(m, i, k) { const a = m.instanceMatrix.array, s = this.src, o = i * 16, q = k * 16; for (let j = 0; j < 16; j++) a[q + j] = s[o + j]; }
  clos(m, k) { m.count = k; m.visible = k > 0; if (!k) return; const a = m.instanceMatrix; a.clearUpdateRanges(); a.addUpdateRange(0, k * 16); a.needsUpdate = true; }
  /** Refait la liste de ce que l'œil peut voir, avec un peu de marge : elle ne change que si l'on avance ou tourne vraiment. */
  vise(cam) {
    const e = cam.matrixWorld.elements, x = e[12], y = e[13], z = e[14], D = this.der, pj = cam.projectionMatrix.elements; if (abs(x - D.x) + abs(y - D.y) + abs(z - D.z) < 1 && D.f.x * -e[8] + D.f.y * -e[9] + D.f.z * -e[10] > .9994 && D.a === pj[0] && D.b === pj[5]) return;
    D.x = x; D.y = y; D.z = z; D.f.set(-e[8], -e[9], -e[10]); D.a = pj[0]; D.b = pj[5]; const p = plans(cam), S = this.sph, V = this.vue, d1 = V[1] ? portee(this.e, this.P.post.h || 900, cam.fov) : 1e9; let a = 0, b = 0;
    for (let i = 0, q = 0; i < this.n; i++, q += 4) { const d = hypot(S[q] - x, S[q + 1] - y, S[q + 2] - z); if (!dedans(p, S[q], S[q + 1], S[q + 2], S[q + 3] + 1.2 + d * .05)) continue; if (d - S[q + 3] > d1) this.copie(V[1], i, b++); else this.copie(V[0], i, a++); }
    this.clos(V[0], a); if (V[1]) this.clos(V[1], b);
  }
  /** Avant de dessiner la cascade i : ce qui porte ombre dans son champ. */
  ombre(i, cam) { const m = this.omb[i]; if (!m) return; const p = plans(cam), S = this.sph; let k = 0; for (let j = 0, q = 0; j < this.n; j++, q += 4) if (dedans(p, S[q], S[q + 1], S[q + 2], S[q + 3])) this.copie(m, j, k++); this.clos(m, k); }
}
