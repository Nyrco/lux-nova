import * as THREE from 'three';
import { rt } from './pass.js';

// Cascades d'ombres. Chaque cascade stocke la profondeur des objets opaques ET, en couleur, la teinte cumulée des
// vitraux traversés par le soleil : c'est ce qui projette les couleurs des verrières sur le dallage.
export const LAYER = { MAIN: 0, SH0: 1, SH1: 2, SH2: 3, GLASS: 4, PROBE: 5 };

// Les maillages du chantier cachent des paramètres dans la 4e ligne de leur matrice : on teste donc une sphère monde fixe.
const orig = THREE.Frustum.prototype.intersectsObject;
THREE.Frustum.prototype.intersectsObject = function (o) { return o.ws ? this.intersectsSphere(o.ws) : orig.call(this, o); };

const B = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);

export class Cascades {
  constructor(renderer, res = [2048, 2048, 1024], leger = false) {
    this.renderer = renderer; this.res = res;
    this.t = res.map((r, i) => {
      const d = new THREE.DepthTexture(r, r, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter;
      return rt(r, r, { depthTexture: d, depthBuffer: true, type: i < 2 && !leger ? THREE.HalfFloatType : THREE.UnsignedByteType });
    });
    this.cams = res.map((_, i) => { const c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); c.layers.set(LAYER.SH0 + i); return c; });
    this.mats = res.map(() => new THREE.Matrix4()); this.half = [30, 95, 420]; this.range = [340, 420, 1300]; this.last = res.map(() => ({ x: 1e9, y: 0, z: 0, s: 0, dx: 0, dy: 0, dz: 0, f: -999 }));
    this.frame = 0; this.dirty = true;
  }
  place(i, cx, cy, cz, half, dir) {
    const c = this.cams[i], R = this.range[i]; this.half[i] = half;
    c.left = -half; c.right = half; c.top = half; c.bottom = -half; c.near = 0; c.far = R;
    c.position.set(cx + dir.x * R * .5, cy + dir.y * R * .5, cz + dir.z * R * .5); c.up.set(Math.abs(dir.y) > .99 ? 1 : 0, Math.abs(dir.y) > .99 ? 0 : 1, 0); c.lookAt(cx, cy, cz); c.updateMatrixWorld(true);
    // accrochage au texel pour éviter le scintillement
    const tx = 2 * half / this.res[i], e = c.matrixWorld.elements, p = c.position; const rx = e[0] * p.x + e[1] * p.y + e[2] * p.z, uy = e[4] * p.x + e[5] * p.y + e[6] * p.z; const ox = Math.round(rx / tx) * tx - rx, oy = Math.round(uy / tx) * tx - uy;
    p.x += e[0] * ox + e[4] * oy; p.y += e[1] * ox + e[5] * oy; p.z += e[2] * ox + e[6] * oy; c.updateMatrixWorld(true); c.updateProjectionMatrix();
    this.mats[i].copy(B).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
  }
  /** `swap(on)` échange les matériaux des objets projetant une ombre. */
  render(scene, i, swap) {
    const r = this.renderer, c = this.cams[i];
    r.setRenderTarget(this.t[i]); r.setClearColor(0xffffff, 1); r.clear(true, true, false);
    swap(true, i > 0); c.layers.set(LAYER.SH0 + i); for (const s of this.semis || []) s.ombre(i, c); r.render(scene, c);
    // cartes lointaines : second passage décalé d'un tiers de grain, pour fermer les fentes que l'arrondi des sommets laisse entre deux pierres
    if (i > 0) { const p = c.projectionMatrix.elements, x = p[12], y = p[13]; for (const [u, v] of [[.36, .22], [-.24, .34]].slice(0, 3 - i)) { p[12] = x + 2 * u / this.res[i]; p[13] = y + 2 * v / this.res[i]; r.render(scene, c); } p[12] = x; p[13] = y; }
    swap(false);
    if (i < 2) { c.layers.set(LAYER.GLASS); swap('glass', i ? .3 : .05); r.render(scene, c); swap(false); c.layers.set(LAYER.SH0 + i); }
  }
  update(scene, dir, foci, swap, force = false) {
    this.frame++;
    for (let i = 0; i < 3; i++) {
      const f = foci[i], L = this.last[i]; const moved = Math.hypot(f.x - L.x, f.y - L.y, f.z - L.z) > f.half * .04 || Math.abs(f.half - L.s) > .5; const turned = Math.abs(dir.x - L.dx) + Math.abs(dir.y - L.dy) + Math.abs(dir.z - L.dz) > [.0006, .0025, .006][i];
      const due = this.frame - L.f >= [2, 6, 24][i]; const need = force || moved || (i === 0 && due) || (turned && due) || (due && this.frame - L.f > [1, 12, 90][i]);
      if (!need) continue; if (!force && i === 2 && (this.frame & 1)) continue;
      this.place(i, f.x, f.y, f.z, f.half, dir); this.render(scene, i, swap); Object.assign(L, { x: f.x, y: f.y, z: f.z, s: f.half, dx: dir.x, dy: dir.y, dz: dir.z, f: this.frame });
    }
  }
}
