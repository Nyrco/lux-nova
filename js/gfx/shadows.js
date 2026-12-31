import * as THREE from 'three';
import { rt } from './pass.js';

// Cascades d'ombres. Chaque cascade stocke la profondeur des objets opaques ET, en couleur, la
// teinte cumulée des
// vitraux traversés par le soleil : c'est ce qui projette les couleurs des verrières sur le
// dallage.
export const LAYER = { MAIN: 0, SH0: 1, SH1: 2, SH2: 3, GLASS: 4, PROBE: 5 };

// Les maillages du chantier cachent des paramètres dans la 4e ligne de leur matrice : on teste donc
// une sphère monde fixe.
const orig = THREE.Frustum.prototype.intersectsObject;
THREE.Frustum.prototype.intersectsObject = function (o) {
  return o.ws ? this.intersectsSphere(o.ws) : orig.call(this, o);
};

const B = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

export class Cascades {
  constructor(renderer, res = [2048, 2048, 1024], leger = false) {
    this.renderer = renderer;
    this.res = res;
    this.t = res.map((r, i) => {
      const depthTexture = new THREE.DepthTexture(r, r, THREE.UnsignedIntType);
      depthTexture.compareFunction = THREE.LessEqualCompare;
      depthTexture.minFilter = depthTexture.magFilter = THREE.LinearFilter;
      return rt(r, r, {
        depthTexture: depthTexture,
        depthBuffer: true,
        type: i < 2 && !leger ? THREE.HalfFloatType : THREE.UnsignedByteType,
      });
    });
    this.cams = res.map((_, i) => {
      const orthographicCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      orthographicCamera.layers.set(LAYER.SH0 + i);
      return orthographicCamera;
    });
    this.mats = res.map(() => new THREE.Matrix4());
    this.half = [30, 95, 420];
    this.range = [340, 420, 1300];
    this.last = res.map(() => ({ x: 1e9, y: 0, z: 0, s: 0, dx: 0, dy: 0, dz: 0, f: -999 }));
    this.frame = 0;
    this.dirty = true;
  }

  place(i, cx, cy, cz, half, dir) {
    const c = this.cams[i];
    const R = this.range[i];
    this.half[i] = half;
    c.left = -half;
    c.right = half;
    c.top = half;
    c.bottom = -half;
    c.near = 0;
    c.far = R;
    c.position.set(cx + dir.x * R * 0.5, cy + dir.y * R * 0.5, cz + dir.z * R * 0.5);
    c.up.set(Math.abs(dir.y) > 0.99 ? 1 : 0, Math.abs(dir.y) > 0.99 ? 0 : 1, 0);
    c.lookAt(cx, cy, cz);
    c.updateMatrixWorld(true);
    // accrochage au texel pour éviter le scintillement
    const tx = (2 * half) / this.res[i];
    const elements = c.matrixWorld.elements;
    const position = c.position;
    const rx = elements[0] * position.x + elements[1] * position.y + elements[2] * position.z;
    const uy = elements[4] * position.x + elements[5] * position.y + elements[6] * position.z;
    const ox = Math.round(rx / tx) * tx - rx;
    const oy = Math.round(uy / tx) * tx - uy;
    position.x += elements[0] * ox + elements[4] * oy;
    position.y += elements[1] * ox + elements[5] * oy;
    position.z += elements[2] * ox + elements[6] * oy;
    c.updateMatrixWorld(true);
    c.updateProjectionMatrix();
    this.mats[i].copy(B).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
  }

  /** `swap(on)` échange les matériaux des objets projetant une ombre. */
  render(scene, i, swap) {
    const renderer = this.renderer;
    const c = this.cams[i];
    renderer.setRenderTarget(this.t[i]);
    renderer.setClearColor(0xffffff, 1);
    renderer.clear(true, true, false);
    swap(true, i > 0);
    c.layers.set(LAYER.SH0 + i);
    for (const s of this.semis || []) {
      s.ombre(i, c);
    }

    renderer.render(scene, c);
    // cartes lointaines : second passage décalé d'un tiers de grain, pour fermer les fentes que
    // l'arrondi des sommets laisse entre deux pierres
    if (i > 0) {
      const elements = c.projectionMatrix.elements;
      const x = elements[12];
      const y = elements[13];
      for (const [u, v] of [[0.36, 0.22], [-0.24, 0.34]].slice(0, 3 - i)) {
        elements[12] = x + (2 * u) / this.res[i];
        elements[13] = y + (2 * v) / this.res[i];
        renderer.render(scene, c);
      }

      elements[12] = x;
      elements[13] = y;
    }

    swap(false);
    if (i < 2) {
      c.layers.set(LAYER.GLASS);
      swap('glass', i ? 0.3 : 0.05);
      renderer.render(scene, c);
      swap(false);
      c.layers.set(LAYER.SH0 + i);
    }
  }

  update(scene, dir, foci, swap, force = false) {
    this.frame++;
    for (let i = 0; i < 3; i++) {
      const f = foci[i];
      const L = this.last[i];
      const moved =
        Math.hypot(f.x - L.x, f.y - L.y, f.z - L.z) > f.half * 0.04 || Math.abs(f.half - L.s) > 0.5;
      const turned =
        Math.abs(dir.x - L.dx) + Math.abs(dir.y - L.dy) + Math.abs(dir.z - L.dz) >
        [0.0006, 0.0025, 0.006][i];
      const due = this.frame - L.f >= [2, 6, 24][i];
      const need =
        force ||
        moved ||
        (i === 0 && due) ||
        (turned && due) ||
        (due && this.frame - L.f > [1, 12, 90][i]);
      if (!need) {
        continue;
      }

      if (!force && i === 2 && this.frame & 1) {
        continue;
      }

      this.place(i, f.x, f.y, f.z, f.half, dir);
      this.render(scene, i, swap);
      Object.assign(L, {
        x: f.x,
        y: f.y,
        z: f.z,
        s: f.half,
        dx: dir.x,
        dy: dir.y,
        dz: dir.z,
        f: this.frame,
      });
    }
  }
}
