import * as THREE from 'three';
import { LAYER } from '../gfx/shadows.js';
import { bornes, matrices } from './instanced.js';
const { abs, hypot, max, tan, PI } = Math;

// Semis : un objet répété des centaines de fois (maisons, arbres) dont on ne dessine que ce qui se
// voit. Près, le modèle entier ;
// plus loin, `loin`, sans les épaisseurs qui feraient moins d'un point à l'écran. Chaque ombre a sa
// propre liste, prise dans le
// champ du soleil et non dans celui de l'œil : une maison dans le dos du joueur garde son ombre
// devant lui.
const matrice = new THREE.Matrix4();
const nombres = new Float32Array(24);
/** Les six plans d'un champ de vision, tournés vers le dedans. */
export function plans(cam, out = nombres) {
  const elements = matrice.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements;
  for (let i = 0; i < 6; i++) {
    const k = i >> 1;
    const sens = i & 1 ? -1 : 1;
    const a = elements[3] + sens * elements[k];
    const b = elements[7] + sens * elements[4 + k];
    const c = elements[11] + sens * elements[8 + k];
    const d = elements[15] + sens * elements[12 + k];
    const distance = hypot(a, b, c);
    out[i * 4] = a / distance;
    out[i * 4 + 1] = b / distance;
    out[i * 4 + 2] = c / distance;
    out[i * 4 + 3] = d / distance;
  }

  return out;
}

export const dedans = (p, x, y, z, r) => {
  for (let i = 0; i < 24; i += 4) {
    if (p[i] * x + p[i + 1] * y + p[i + 2] * z + p[i + 3] < -r) {
      return false;
    }
  }

  return true;
};

/**
 * Distance où un détail de `e` mètres ne fait plus qu'un point, pour une image de h points et un
 * champ de `fov` degrés.
 */
export const portee = (e, h, fov) => (e * h) / (2 * tan((fov * PI) / 360));

export class Semis {
  /**
   * items : [{x,y,z,a,s…}] ; loin : modèle allégé ; e : le plus gros détail qu'il perd (m) ; shadow
   * : cascades où il porte ombre.
   */
  constructor(rendu, geo, items, { loin = null, e = 0.045, shadow = [], material }) {
    const nombre = items.length;
    this.rendu = rendu;
    this.n = nombre;
    this.e = e;
    this.src = matrices(items);
    this.sph = new Float32Array(nombre * 4);
    items.forEach((item, i) => this.sph.set(bornes(geo, item), i * 4));
    const fait = (g, layer) => {
      const instances = new THREE.InstancedMesh(g, material, nombre);
      instances.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      instances.matrixAutoUpdate = false;
      instances.frustumCulled = false;
      instances.count = 0;
      instances.visible = false;
      rendu.add(instances, { shadow: layer == null ? [] : [layer] });
      if (layer != null) {
        instances.layers.disable(LAYER.MAIN);
      }

      return instances;
    };

    this.vue = [fait(geo), loin && fait(loin)].filter(Boolean);
    this.omb = {};
    for (const i of shadow) {
      this.omb[i] = fait(loin || geo, i);
    }

    this.der = { x: 1e9, y: 0, z: 0, f: new THREE.Vector3(), a: 0, b: 0 };
    rendu.semis.push(this);
  }

  copie(maillage, i, k) {
    const array = maillage.instanceMatrix.array;
    const src = this.src;
    const o = i * 16;
    const q = k * 16;
    for (let j = 0; j < 16; j++) {
      array[q + j] = src[o + j];
    }
  }

  clos(maillage, k) {
    maillage.count = k;
    maillage.visible = k > 0;
    if (!k) {
      return;
    }

    const instanceMatrix = maillage.instanceMatrix;
    instanceMatrix.clearUpdateRanges();
    instanceMatrix.addUpdateRange(0, k * 16);
    instanceMatrix.needsUpdate = true;
  }

  /**
   * Refait la liste de ce que l'œil peut voir, avec un peu de marge : elle ne change que si l'on
   * avance ou tourne vraiment.
   */
  vise(cam) {
    const elements = cam.matrixWorld.elements;
    const x = elements[12];
    const y = elements[13];
    const z = elements[14];
    const der = this.der;
    const pj = cam.projectionMatrix.elements;
    if (
      abs(x - der.x) + abs(y - der.y) + abs(z - der.z) < 1 &&
      der.f.x * -elements[8] + der.f.y * -elements[9] + der.f.z * -elements[10] > 0.9994 &&
      der.a === pj[0] &&
      der.b === pj[5]
    ) {
      return;
    }

    der.x = x;
    der.y = y;
    der.z = z;
    der.f.set(-elements[8], -elements[9], -elements[10]);
    der.a = pj[0];
    der.b = pj[5];
    const p = plans(cam);
    const sph = this.sph;
    const vue = this.vue;
    const d1 = vue[1] ? portee(this.e, this.rendu.post.h || 900, cam.fov) : 1e9;
    let compte = 0;
    let compte2 = 0;
    for (let i = 0, q = 0; i < this.n; i++, q += 4) {
      const distance = hypot(sph[q] - x, sph[q + 1] - y, sph[q + 2] - z);
      if (!dedans(p, sph[q], sph[q + 1], sph[q + 2], sph[q + 3] + 1.2 + distance * 0.05)) {
        continue;
      }

      if (distance - sph[q + 3] > d1) {
        this.copie(vue[1], i, compte2++);
      } else {
        this.copie(vue[0], i, compte++);
      }
    }

    this.clos(vue[0], compte);
    if (vue[1]) {
      this.clos(vue[1], compte2);
    }
  }

  /** Avant de dessiner la cascade i : ce qui porte ombre dans son champ. */
  ombre(i, cam) {
    const m = this.omb[i];
    if (!m) {
      return;
    }

    const p = plans(cam);
    const sph = this.sph;
    let k = 0;
    for (let j = 0, q = 0; j < this.n; j++, q += 4) {
      if (dedans(p, sph[q], sph[q + 1], sph[q + 2], sph[q + 3])) {
        this.copie(m, j, k++);
      }
    }

    this.clos(m, k);
  }
}
