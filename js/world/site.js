// Le sol du chantier : les fosses, les tas de terre et de pierres, les ateliers et les outils posés
// un peu partout.

import { chassis, roue, ROUE } from './brouette.js';
import * as THREE from 'three';
import { litMaterial, G } from '../gfx/pipeline.js';
import { T, S } from '../gfx/materials.js';
import { Mason, frame, MAT, resserre } from '../arch/builder.js';
import { Arch } from '../arch/shapes.js';
import { beam } from '../arch/roof.js';
import { M, W, R2, GND } from '../arch/cathedral.js';
import { clamp, lerp, smooth, rng, noise2, fbm2 } from '../core/util.js';
import { Pool, layByHeight } from './pool.js';
import { pole, WM } from './works.js';
import {
  slope,
  barn,
  house,
  oldChurch,
  oldRoof,
  TM,
  CHAUMIERE,
  chaumiere,
  battant,
  ECHOPPE,
  taillanderie,
} from './town.js';
import { DIG, DIG_GLSL, height } from './terrain.js';
const { PI, cos, sin, hypot, abs, max, min, floor, ceil, round, atan2, sqrt } = Math;

// ── Fouilles ─────────────────────────────────────────────────────────────────
/**
 * Fosses de fondation : contour calculé d'après l'emprise réelle des libages ; parois de terre
 * stratifiées.
 */
/** Les terres qu'on voit dans une fouille : l'humus, l'argile, le gravier. */
const FOUILLE = /* glsl */ `
in vec3 vP, vN;
uniform sampler2D tNoise;
${DIG_GLSL} void main() {
  if (!dug(vP.xz))discard;
  vec3 V = normalize(cameraPosition-vP), Ng = normalize(vN);
  float up = step(.6, Ng.y);
  float d = ${GND.toFixed(2)}-vP.y;
  vec2 uv = up>.5?vP.xz:vec2(vP.x+vP.z, vP.y);
  vec4 n = texture(tNoise, uv*vec2(.13, .42)), n2 = texture(tNoise, uv*.9);
  Ph g = photo(TERRE, uv*.77);
  float s = d+n.x*.7;
  vec3 a = mix(vec3(.105, .075, .045), vec3(.27, .185, .105), smoothstep(.35, .75, s));
  a = mix(a, vec3(.36, .29, .20), smoothstep(2.35, 2.8, s));
  a = mix(a, vec3(.52, .44, .31), smoothstep(3.95, 4.45, s));
  a = mix(a, vec3(.60, .55, .44), step(.72, n2.x)*(.16*smoothstep(1.2, 3., s)+.5*smoothstep(3.9, 4.5, s)));
  vec2 uf = vec2(uv.x*.80-uv.y*.60, uv.x*.60+uv.y*.80)*1.9;
  Ph f = photo(TERRE, uf);
  f.n = vec2(.80*f.n.x+.60*f.n.y, -.60*f.n.x+.80*f.n.y);
  vec4 ff = texture(tNoise, uv*6.3);
  a *= 1.12*teinte(g, .85)*teinte(f, .40)*(.90+.20*ff.x);
  a = mix(a, a*.5, uSeason.y*.6*up);
  vec3 N = bump(Ng, vP, uv, g.n+f.n*.45+(ff.xz-.5)*.20, .9);
  Surf q;
  q.P = vP;
  q.N = N;
  q.Ng = Ng;
  q.V = V;
  q.alb = a;
  q.rough = mix(.95, .25, uSeason.y*up*step(.5, n.x));
  q.f0 = .03;
  q.metal = 0.;
  q.ao = mix(1., .45, smoothstep(.2, 4.5, d));
  q.trans = 0.;
  q.emis = vec3(0.);
  vec4 c = shade(q);
  c.rgb = applyFog(c.rgb, vP);
  oCol = c;
}
`;
/** La même terre pour un trou à part, dont la forme est toute faite. */
export const terreOuverte = () =>
  litMaterial({
    name: 'fouille2',
    side: THREE.DoubleSide,
    uniforms: { ...DIG, tNoise: T.noise, ...S },
    vert: `
in vec3 position, normal;
out vec3 vP, vN;
void main() {
  vec4 w = modelMatrix*vec4(position, 1.);
  vP = w.xyz;
  vN = mat3(modelMatrix)*normal;
  gl_Position = projectionMatrix*viewMatrix*w;
}
`,
    frag: FOUILLE,
  });
export class Trenches {
  constructor(rendu, B) {
    const dims = (this.D = B.plan.D);
    this.box = [-80, -30, 132, 60];
    // zones, d'est en ouest
    const E = dims.xC + R2 + 6.5;
    this.zones = {
      ch: [E, W],
      tr: [W + 3.4, -W - 3.4],
      n1: [-W, dims.xM],
      n2: [dims.xM, dims.xN],
      fa: [dims.xN + 1.2, dims.xF - 5.5],
    };
    this.ids = Object.keys(this.zones);
    this.Z = this.ids.map((k) => new THREE.Vector4(this.zones[k][0], this.zones[k][1], 0, 0));
    const g = this.trace(B);
    this.ferme();
    const mat = litMaterial({
      name: 'fouille',
      side: THREE.DoubleSide,
      uniforms: { ...DIG, tNoise: T.noise, ...S },
      vert: /* glsl */ `
in vec3 position, normal;
out vec3 vP, vN;
uniform vec4 uDigZ[5];
uniform float uDigP;
void main() {
  vec3 p = position;
  float dp = 0.;
  for (int i = 0; i<5; i++) {
    vec4 z = uDigZ[i];
    if (p.x<=z.x&&p.x>z.y) {
      float k = (z.x-p.x)/(z.x-z.y), L = z.x-z.y;
      dp = max(dp, smoothstep(0., 7.5, (z.z-k)*L)*smoothstep(0., 3., (k-z.w)*L+step(z.w, .0001)*9.));
    }
  }
  p.y = ${GND.toFixed(2)}-position.y*4.65*uDigP*dp;
  vP = p;
  vN = normal;
  gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
}
`,
      depthFrag: `in vec3 vP;${DIG_GLSL}void main(){if(!dug(vP.xz))discard;oCol=vec4(1.);}`,
      frag: FOUILLE,
    });
    const mesh = (this.mesh = new THREE.Mesh(g, mat));
    mesh.matrixAutoUpdate = false;
    mesh.ws = new THREE.Sphere(new THREE.Vector3(-14, -3, 0), 75);
    mesh.visible = false;
    rendu.add(mesh, { shadow: [0, 1] });
    this.mounds = new Pool(rendu, moundGeo(), 60, { shadow: [0, 1] });
    this.st = {};
  }

  /**
   * Le tracé des fosses : leur emprise, leurs parois, leur fond, d'après toutes les fondations
   * connues.
   */
  trace(B) {
    const box = this.box;
    const liste = B.items
      .filter((i) => i.p.found)
      .map((i) => {
        const boite = (i.boite ||= i.part.geo.boundingBox.clone());
        const cosinus = cos(i.p.ang);
        const sinus = sin(i.p.ang);
        const mx = (boite.min.x + boite.max.x) / 2;
        const mz = (boite.min.z + boite.max.z) / 2;
        return {
          x: cosinus * mx + sinus * mz + i.p.x,
          z: -sinus * mx + cosinus * mz + i.p.z,
          c: cosinus,
          s: sinus,
          a: (boite.max.x - boite.min.x) / 2 + 0.35,
          b: (boite.max.z - boite.min.z) / 2 + 0.45,
        };
      });
    const nx = 396;
    const nz = 180;
    const nombres = new Float32Array(nx * nz);
    const sx = box[2] / nx;
    const sz = box[3] / nz;
    nombres.fill(9);
    for (const r of liste) {
      const e = hypot(r.a, r.b) + 2;
      const i0 = max(0, floor((r.x - e - box[0]) / sx));
      const i1 = min(nx - 1, ceil((r.x + e - box[0]) / sx));
      const j0 = max(0, floor((r.z - e - box[1]) / sz));
      const j1 = min(nz - 1, ceil((r.z + e - box[1]) / sz));
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const px = box[0] + (i + 0.5) * sx - r.x;
          const pz = box[1] + (j + 0.5) * sz - r.z;
          const u = abs(r.c * px - r.s * pz) - r.a;
          const v = abs(r.s * px + r.c * pz) - r.b;
          const d = hypot(max(u, 0), max(v, 0)) + min(max(u, v), 0);
          const k = j * nx + i;
          if (d < nombres[k]) {
            nombres[k] = d;
          }
        }
      }
    }

    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        nombres[j * nx + i] += noise2(i * 0.21, j * 0.21) * 0.14;
      }
    }

    this.f = nombres;
    this.grid = [box[0], box[1], sx, sz, nx, nz];
    const t = new THREE.DataTexture(nombres, nx, nz, THREE.RedFormat, THREE.FloatType);
    t.minFilter = t.magFilter = THREE.NearestFilter;
    t.needsUpdate = true;
    const entiers = new Uint16Array(nx * nz);
    for (let i = 0; i < nombres.length; i++) {
      entiers[i] = THREE.DataUtils.toHalfFloat(clamp(nombres[i], -9, 9));
    }

    const texture = new THREE.DataTexture(entiers, nx, nz, THREE.RedFormat, THREE.HalfFloatType);
    texture.minFilter = texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    t.dispose();
    if (this.vrai) {
      this.vrai.tex.dispose();
    }

    this.vrai = { tex: texture, box: new THREE.Vector4(...box) };
    if (!this.terre) {
      DIG.tDig.value = texture;
      DIG.uDigBox.value.set(...box);
    }

    // maillage : isoligne extrudée et fond
    const pos = [];
    const nor = [];
    const idx = [];
    const V = (x, v, z, a, b, c) => {
      pos.push(x, v, z);
      nor.push(a, b, c);
      return pos.length / 3 - 1;
    };

    const F = (i, j) => nombres[clamp(j, 0, nz - 1) * nx + clamp(i, 0, nx - 1)];
    const X = (i) => box[0] + (i + 0.5) * sx;
    const Z = (j) => box[1] + (j + 0.5) * sz;
    const rows = [0, 0.34, 0.7, 1];
    const wall = (a, b) => {
      let n = [b[1] - a[1], -(b[0] - a[0])];
      const distance = hypot(n[0], n[1]);
      if (distance < 1e-4) {
        return;
      }

      n = [n[0] / distance, n[1] / distance];
      const mx = (a[0] + b[0]) / 2;
      const mz = (a[1] + b[1]) / 2;
      const q = (x, z) => F(round((x - box[0]) / sx - 0.5), round((z - box[1]) / sz - 0.5));
      if (q(mx + n[0] * 0.7, mz + n[1] * 0.7) > q(mx - n[0] * 0.7, mz - n[1] * 0.7)) {
        n = [-n[0], -n[1]];
      }

      for (const e of [a, b]) {
        const k = cle(e);
        const s = som.get(k) || [0, 0];
        s[0] += n[0];
        s[1] += n[1];
        som.set(k, s);
      }

      segs.push([a, b]);
    };

    const som = new Map();
    const segs = [];
    const cle = (e) => round(e[0] * 500) + '_' + round(e[1] * 500);
    const ourdir = () => {
      for (const [a, b] of segs) {
        const nr = (e) => {
          const s = som.get(cle(e));
          const distance = hypot(s[0], s[1]) || 1;
          return [s[0] / distance, s[1] / distance];
        };

        const A = nr(a);
        const C = nr(b);
        let p = null;
        for (const r of rows) {
          const o = r * 0.22;
          const u = V(a[0] + A[0] * o, r, a[1] + A[1] * o, A[0], 0.25, A[1]);
          const v = V(b[0] + C[0] * o, r, b[1] + C[1] * o, C[0], 0.25, C[1]);
          if (p) {
            idx.push(p[0], p[1], u, u, p[1], v);
          }

          p = [u, v];
        }
      }
    };

    for (let j = 0; j < nz - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const a = F(i, j);
        const b = F(i + 1, j);
        const c = F(i + 1, j + 1);
        const d = F(i, j + 1);
        const m = (a < 0) | ((b < 0) << 1) | ((c < 0) << 2) | ((d < 0) << 3);
        if (!m) {
          continue;
        }

        if (m === 15) {
          if (i % 2 || j % 2) {
          }
        }

        const e0 = [lerp(X(i), X(i + 1), a / (a - b)), Z(j)];
        const e1 = [X(i + 1), lerp(Z(j), Z(j + 1), b / (b - c))];
        const e2 = [lerp(X(i), X(i + 1), d / (d - c)), Z(j + 1)];
        const e3 = [X(i), lerp(Z(j), Z(j + 1), a / (a - d))];
        const T2 = {
          1: [[e3, e0]],
          2: [[e0, e1]],
          3: [[e3, e1]],
          4: [[e1, e2]],
          5: [[e3, e0], [e1, e2]],
          6: [[e0, e2]],
          7: [[e3, e2]],
          8: [[e2, e3]],
          9: [[e2, e0]],
          10: [[e0, e1], [e2, e3]],
          11: [[e2, e1]],
          12: [[e1, e3]],
          13: [[e1, e0]],
          14: [[e0, e3]],
        }[m];
        if (T2) {
          for (const s of T2) {
            wall(s[0], s[1]);
          }
        }

        const o = (i % 3) + j;
        const q = [
          V(X(i), 1, Z(j), 0, 1, 0), V(X(i + 1), 1, Z(j), 0, 1, 0),
          V(X(i + 1), 1, Z(j + 1), 0, 1, 0), V(X(i), 1, Z(j + 1), 0, 1, 0),
        ];
        idx.push(q[0], q[3], q[1], q[1], q[3], q[2]);
      }
    }

    ourdir();
    const geometrie = new THREE.BufferGeometry();
    geometrie.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geometrie.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geometrie.setIndex(idx);
    this.tris = idx.length / 3;
    return geometrie;
  }

  /** Un nouvel ouvrage a ses fondations : on trace sa fosse avec les autres. */
  etend(B) {
    const g = this.trace(B);
    this.mesh.geometry.dispose();
    this.mesh.geometry = g;
    this.dirty = true;
    this.update();
  }

  /**
   * Une terre qu'on creuse à la main (terre.js) prend la place des fosses toutes faites : le pré,
   * l'herbe et les pas suivent sa hauteur.
   */
  ouvre(terre) {
    this.terre = terre;
    DIG.tDig.value = terre.tex;
    DIG.uDigBox.value.copy(terre.box);
    DIG.uDigZ.value = [
      new THREE.Vector4(1e3, -1e3, 1.02, 0),
      ...[1, 2, 3, 4].map(() => new THREE.Vector4(-1e4, -1e4, 0, 0)),
    ];
    DIG.uFo.value = 1;
    this.dirty = true;
    this.update();
  }

  ferme(t) {
    if (t && this.terre !== t) {
      return;
    }

    this.terre = null;
    DIG.tDig.value = this.vrai.tex;
    DIG.uDigBox.value.copy(this.vrai.box);
    DIG.uDigZ.value = this.Z;
    DIG.uFo.value = 0;
    if (this.mounds) {
      this.dirty = true;
      this.update();
    }
  }

  /** Distance signée au bord des fosses (négative à l'intérieur). */
  dist(x, z) {
    const [bx, bz, sx, sz, nx, nz] = this.grid;
    const i = Math.floor((x - bx) / sx);
    const j = Math.floor((z - bz) / sz);
    return i < 0 || j < 0 || i >= nx || j >= nz ? 9 : this.f[j * nx + i];
  }

  /** Profondeur ouverte en un point (0 hors fosse). */
  depth(x, z) {
    if (this.comble) {
      if (this.comble(x, z) < -0.05) {
        return 0.1;
      }

      if (!this.terre) {
        return 0;
      }
    }

    if (this.terre) {
      return -this.terre.pied(x, z);
    }

    if (this.dist(x, z) > -0.05) {
      return 0;
    }

    let d = 0;
    for (const v of this.Z) {
      if (x <= v.x && x > v.y) {
        const L = v.x - v.y;
        const k = (v.x - x) / L;
        d = max(
          d,
          smooth(0, 7.5, (v.z - k) * L) * (v.w > 0.0001 ? smooth(0, 3, (k - v.w) * L) : 1),
        );
      }
    }

    return d * 4.65 * DIG.uDigP.value;
  }

  /** Profondeur de la tranchée à cette abscisse, où qu'on soit en travers. */
  creux(x) {
    if (this.terre || this.comble) {
      return 0;
    }

    let d = 0;
    for (const v of this.Z) {
      if (x <= v.x && x > v.y) {
        const L = v.x - v.y;
        const k = (v.x - x) / L;
        d = max(
          d,
          smooth(0, 7.5, (v.z - k) * L) * (v.w > 0.0001 ? smooth(0, 3, (k - v.w) * L) : 1),
        );
      }
    }

    return d * 4.65 * DIG.uDigP.value;
  }

  /** Part de la pleine profondeur que l'on creuse. */
  prof(p) {
    if (DIG.uDigP.value !== p) {
      DIG.uDigP.value = p;
      this.dirty = true;
    }
  }

  /** dug, fill : 0..1 par zone. */
  set(z, dug, fill) {
    const i = this.ids.indexOf(z);
    const v = this.Z[i];
    const q = this.st[z] || (this.st[z] = [0, 0]);
    if (q[0] === dug && q[1] === fill) {
      return;
    }

    q[0] = dug;
    q[1] = fill;
    v.z = dug * 1.02;
    v.w = fill >= 1 ? 2 : fill;
    this.dirty = true;
  }

  /**
   * La maçonnerie remplit les fosses, à fleur de terre : on n'y tombe plus, on ne marche pas dessus
   * non plus. fn(x, z) : distance au bord, négative au-dedans ; ecarte : [x, z, r], le tas de terre
   * qu'on a emmené parce qu'il gênait. Sans rien : tout redevient comme avant.
   */
  plein(comble = null, ecarte = null) {
    this.comble = comble;
    this.ecarte = ecarte;
    this.dirty = true;
    this.update();
  }

  update() {
    if (!this.dirty) {
      return;
    }

    this.dirty = false;
    const liste = this.Z;
    this.mesh.visible = !this.terre && liste.some((v) => v.z > v.w && v.z > 0);
    const p = this.mounds.begin();
    const hasard = rng(5);
    this.ids.forEach((k, i) => {
      const v = liste[i];
      const L = v.x - v.y;
      const nombre = max(2, round(L / 6.5));
      for (let j = 0; j < nombre; j++) {
        for (const s of [-1, 1]) {
          const u = (j + 0.5) / nombre;
          const x = v.x - L * u;
          const a = hasard();
          const b = hasard();
          const h = hasard();
          const q = clamp((v.z - u) * 3) * clamp(1 - (v.w - u) * 3);
          if (q < 0.03 || x > 34) {
            continue;
          }

          const ecarte = this.ecarte;
          const z = s * (k === 'tr' ? 25.5 + a * 2 : k === 'fa' ? 25 + a * 2 : 19.5 + a * 1.6);
          if (ecarte && hypot(x + b * 2 - ecarte[0], z - ecarte[1]) < ecarte[2]) {
            continue;
          }

          const e = cbrt(q);
          p.put(
            x + b * 2,
            GND - 0.12,
            z,
            h * 6,
            1.1,
            e * (1 + a * 0.4),
            e * (0.8 + b * 0.5),
            e * (0.9 + h * 0.3),
            0.31,
          );
        }
      }
    });
    p.end();
  }
}
const cbrt = Math.cbrt;
export function moundGeo(R = 3.1, H = 1.7, seed = 3, mat = WM.EARTH, n = 18, m = 6) {
  const macon = new Mason(seed);
  macon.f = frame(0, 0, 0);
  macon.stone(1, mat);
  macon.rn = mat === WM.EARTH ? 60 : macon.rn;
  const h = (x, z) => {
    const r = hypot(x, z) / R;
    return r > 1.06
      ? -0.2
      : H * pow(max(0, 1 - r), 0.8) * (1 + 0.3 * noise2(x * 0.9 + seed, z * 0.9)) +
          0.12 * noise2(x * 2.3, z * 2.3 + seed) -
          0.06;
  };

  const ring = [];
  for (let j = 0; j <= m; j++) {
    const row = [];
    for (let i = 0; i <= n; i++) {
      const angle = (i / n) * 2 * PI;
      const rayon =
        ((R * 1.05 * j) / m) * (1 + 0.12 * noise2(cos(angle) * 1.4 + seed, sin(angle) * 1.4));
      const x = cos(angle) * rayon;
      const z = sin(angle) * rayon;
      const e = 0.12;
      const y = h(x, z);
      row.push(
        macon.v(x, y, z, h(x - e, z) - h(x + e, z), 2 * e, h(x, z - e) - h(x, z + e), 1, 1, 1, 1),
      );
    }

    ring.push(row);
  }

  for (let j = 0; j < m; j++) {
    for (let i = 0; i < n; i++) {
      macon.quadI(ring[j][i], ring[j][i + 1], ring[j + 1][i + 1], ring[j + 1][i], 0);
    }
  }

  return macon.finish().geo;
}

const pow = Math.pow;
/** Tas de moellons : blocs bruts jetés sur un cône. */
export function rubbleGeo(n = 90, R = 2.3, H = 1.5, seed = 4) {
  const macon = new Mason(seed);
  const alea = macon.r;
  for (let i = 0; i < n; i++) {
    const angle = alea() * 2 * PI;
    const racine = sqrt(alea());
    const d = racine * R;
    const y = H * (1 - racine) * (0.86 + alea() * 0.1);
    const s = 0.16 + alea() * 0.17;
    macon.f = frame(cos(angle) * d, sin(angle) * d, alea() * 6);
    const liste2 = [];
    const hx = s * (1 + alea() * 0.6);
    const hz = s * (0.8 + alea() * 0.4);
    const hy = s * (0.55 + alea() * 0.4);
    const tl = (alea() - 0.5) * 0.7;
    macon.stone(0.1 + 0.8 * (1 - racine), WM.CUT);
    const liste = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const j = () => 0.78 + alea() * 0.4;
    const lo = liste.map((p) => [p[0] * hx * j(), y - hy * 0.8 + p[0] * tl * hx, p[1] * hz * j()]);
    const hi = liste.map((p) => [
      p[0] * hx * j() * 0.9, y + hy + p[0] * tl * hx, p[1] * hz * j() * 0.9,
    ]);
    const f = (P, N) => {
      const I = P.map((p, rang) =>
        macon.v(
          p[0],
          p[1],
          p[2],
          ...N,
          rang === 1 || rang === 2 ? 0.4 : 0,
          rang > 1 ? 0.4 : 0,
          rang === 1 || rang === 2 ? 0 : 0.4,
          rang > 1 ? 0 : 0.4,
        ),
      );
      macon.quadI(I[0], I[1], I[2], I[3], 0);
    };

    f([hi[3], hi[2], hi[1], hi[0]], [-tl, 1, 0]);
    f([lo[3], lo[2], hi[2], hi[3]], [0, 0.15, 1]);
    f([lo[1], lo[0], hi[0], hi[1]], [0, 0.15, -1]);
    f([lo[2], lo[1], hi[1], hi[2]], [1, 0.15, 0]);
    f([lo[0], lo[3], hi[3], hi[0]], [-1, 0.15, 0]);
  }

  return macon.finish().geo;
}

// ── Petits objets ────────────────────────────────────────────────────────────
/** Brouette du chantier, vue de loin : une pierre calée dans la caisse. */
const brouette = (macon, y) => {
  chassis(macon, 0);
  macon.f = frame(ROUE.x, 0, 0, ROUE.y);
  roue(macon, 18, 0);
  macon.f = frame(0, 0, 0);
  macon.stone(1, WM.CUT);
  macon.box(-0.27, 0.25, 0.5 - y * 0.1, 0.8, -0.19, 0.19, [0, 0, -1, 0, 0, 0]);
};

const obj = (seed, action) => {
  const macon = new Mason(seed);
  macon.f = frame(0, 0, 0);
  action(macon);
  return macon.finish().geo;
};

const st = (pts) =>
  pts.map((p, i) => {
    const a = pts[max(0, i - 1)];
    const c = pts[min(pts.length - 1, i + 1)];
    const dr = c[0] - a[0];
    const dy = c[1] - a[1];
    const distance = hypot(dr, dy) || 1;
    return [p[0], p[1], dy / distance, -dr / distance];
  });
export const Props = {
  block: () =>
    obj(801, (macon) => {
      macon.stone(1, WM.CUT);
      const x = 0.45;
      const y = 0.4;
      const z = 0.28;
      const e = 0.022;
      macon.box(-x, x, 0, y, -z, z, [0, 0, -1, 0, 0, 0]);
    }),
  drumStone: () =>
    obj(802, (b) => {
      b.drum(0, 0, 0.62, 0, 0.5, { t: 1, n: 14, top: 0, mat: WM.CUT, log: false });
    }),
  voussoir: () =>
    obj(803, (macon) => {
      macon.stone(1, WM.CUT);
      for (const [z, s] of [[-0.2, -1], [0.2, 1]]) {
        macon.quad(-0.2, 0, z, 0.2, 0, z, 0.27, 0.5, z, -0.27, 0.5, z, 0, 0, s, 0);
      }

      macon.quad(-0.27, 0.5, 0.2, 0.27, 0.5, 0.2, 0.27, 0.5, -0.2, -0.27, 0.5, -0.2, 0, 1, 0, 0);
      macon.quad(0.2, 0, 0.2, 0.2, 0, -0.2, 0.27, 0.5, -0.2, 0.27, 0.5, 0.2, 1, -0.1, 0, 0);
      macon.quad(-0.2, 0, -0.2, -0.2, 0, 0.2, -0.27, 0.5, 0.2, -0.27, 0.5, -0.2, -1, -0.1, 0, 0);
    }),
  beam: () => obj(804, (macon) => beam(macon, [-3, 0.14, 0], [3, 0.14, 0], 0.28, 0.28, 1)),
  log: () =>
    obj(805, (macon) => pole(macon, [-3.4, 0.22, 0], [3.4, 0.22, 0], 0.24, 0.19, 1, WM.BARK, 9)),
  bucher: () =>
    obj(899, (macon) => {
      for (let i = 0; i < 11; i++) {
        const angle = (i / 11) * 2 * PI + (i % 3) * 0.2;
        const rayon = 0.82 + (i % 4) * 0.07;
        pole(
          macon,
          [cos(angle) * rayon, 0.05, sin(angle) * rayon],
          [-cos(angle) * 0.1, 1.35 + (i % 3) * 0.16, -sin(angle) * 0.1],
          0.075,
          0.05,
          1,
          WM.BARK,
          6,
        );
      }

      for (let i = 0; i < 15; i++) {
        const angle = (i / 15) * 2 * PI;
        const rayon = 1.22 + (i % 3) * 0.05;
        macon.stone(1, WM.CUT);
        const s = 0.15 + (i % 4) * 0.03;
        const x = cos(angle) * rayon;
        const z = sin(angle) * rayon;
        macon.box(
          x - s,
          x + s,
          0,
          0.16 + (i % 3) * 0.05,
          z - s * 0.8,
          z + s * 0.8,
          [0, 0, -1, 0, 0, 0],
        );
      }
    }),
  trait: () =>
    obj(898, (macon) => {
      for (const s of [-1, 1]) {
        let p = [2.1, 0.92, s * 0.42];
        for (const q of [
          [3.4, 0.8, s * 0.3], [6.2, 0.92, s * 0.28], [9.4, 0.97, s * 0.26], [12.4, 1.0, s * 0.26],
        ]) {
          pole(macon, p, q, 0.028, 0.028, 1, WM.ROPE, 6);
          p = q;
        }
      }
    }),
  plank: () => obj(806, (macon) => beam(macon, [-2.2, 0.03, 0], [2.2, 0.03, 0], 0.3, 0.055, 1)),
  barrel: () =>
    obj(807, (macon) => {
      macon.stone(1, WM.OAK);
      macon.lathe(
        0,
        0,
        [st([ [0.27, 0], [0.33, 0.22], [0.345, 0.42], [0.33, 0.62], [0.27, 0.84], ])],
        { n: 12, g: 0 },
      );
      macon.stone(1, WM.OAK);
      macon.lathe(
        0,
        0,
        [[[0.27, 0.8, 0, 1], [0.001, 0.8, 0, 1]]],
        { n: 12, g: 0 },
      );
      for (const y of [0.12, 0.26, 0.58, 0.72]) {
        macon.stone(1, WM.IRON);
        const r = 0.335 - abs(y - 0.42) * 0.12 + 0.008;
        macon.lathe(
          0,
          0,
          [st([ [r, y - 0.022], [r, y + 0.022], ])],
          { n: 12, g: 0 },
        );
      }
    }),
  basket: () =>
    obj(808, (macon) => {
      macon.stone(1, WM.WICKER);
      macon.lathe(
        0,
        0,
        [
          st([ [0.2, 0], [0.27, 0.16], [0.3, 0.34], ]),
          st([ [0.3, 0.34], [0.27, 0.34], [0.24, 0.12], ]),
        ],
        { n: 12, g: 0 },
      );
      macon.stone(1, WM.CUT);
      macon.lathe(
        0,
        0,
        [[[0.27, 0.27, 0.2, 1], [0.1, 0.34, 0.1, 1], [0.001, 0.36, 0, 1]]],
        { n: 7, g: 0 },
      );
    }),
  trough: () =>
    obj(809, (macon) => {
      macon.stone(1, WM.OAK);
      const q = [[-0.6, -0.32], [0.6, -0.32], [0.6, 0.32], [-0.6, 0.32]];
      const w = 0.12;
      macon.box(-0.62, 0.62, 0.08, 0.13, -0.3, 0.3, [0, 0, 0, 0, 0, 0]);
      for (const s of [-1, 1]) {
        beam(macon, [-0.68, 0.25, s * 0.33], [0.68, 0.25, s * 0.33], 0.05, 0.3, 1);
        beam(macon, [s * 0.64, 0.25, -0.32], [s * 0.64, 0.25, 0.32], 0.05, 0.3, 1);
      }

      macon.stone(1, WM.LIME);
      macon.quad(-0.6, 0.3, 0.3, 0.6, 0.3, 0.3, 0.6, 0.3, -0.3, -0.6, 0.3, -0.3, 0, 1, 0, 0);
    }),
  barrow: () => obj(810, (macon) => brouette(macon, 0.12)),
  sled: () =>
    obj(811, (macon) => {
      for (const s of [-1, 1]) {
        beam(macon, [-1.0, 0.1, s * 0.35], [1.1, 0.1, s * 0.35], 0.1, 0.16, 1);
      }

      for (let i = 0; i < 4; i++) {
        beam(macon, [-0.8 + i * 0.5, 0.22, -0.42], [-0.8 + i * 0.5, 0.22, 0.42], 0.12, 0.06, 1);
      }

      macon.stone(1, WM.CUT);
      macon.box(-0.55, 0.5, 0.25, 0.72, -0.32, 0.32, [0, 0, -1, 0, 0, 0]);
    }),
  banker: () =>
    obj(812, (macon) => {
      for (const [x, z] of [[-0.3, -0.25], [0.3, -0.25], [-0.3, 0.25], [0.3, 0.25]]) {
        beam(macon, [x * 1.15, 0, z * 1.15], [x, 0.5, z], 0.1, 0.1, 0.2);
      }

      macon.stone(0.4, WM.OAK);
      macon.box(-0.45, 0.45, 0.48, 0.56, -0.36, 0.36, [0, 0, 0, 0, 0, 0]);
      macon.stone(1, WM.CUT);
      macon.box(-0.38, 0.38, 0.56, 0.96, -0.24, 0.24, [0, 0, -1, 0, 0, 0]);
    }),
  chips: () =>
    obj(813, (macon) => {
      const alea = macon.r;
      for (let i = 0; i < 120; i++) {
        // éclats : petites écailles à trois pans, presque toutes minuscules
        const angle = alea() * 6.28;
        const d = pow(alea(), 0.6) * 1.5;
        const s = 0.01 + 0.034 * pow(alea(), 3);
        const x = cos(angle) * d;
        const z = sin(angle) * d;
        const h = s * (0.35 + 0.5 * alea());
        const t = alea() * 6.28;
        const liste = [0, 1, 2].map((k) => {
          const q = t + k * 2.1 + alea() * 0.7;
          const l = s * (0.7 + 0.9 * alea());
          return [x + cos(q) * l, 0.002, z - sin(q) * l];
        });
        const T = [x + (alea() - 0.5) * s * 0.6, 0.002 + h, z + (alea() - 0.5) * s * 0.6];
        macon.stone(1, WM.CUT);
        for (let k = 0; k < 3; k++) {
          const A = liste[k];
          const B = liste[(k + 1) % 3];
          const mx = (A[0] + B[0]) / 2 - x;
          const mz = (A[2] + B[2]) / 2 - z;
          const distance = hypot(mx, mz) || 1;
          const N = [(mx / distance) * 0.6, 0.8, (mz / distance) * 0.6];
          const I = [A, B, T].map((p, rang) =>
            macon.v(p[0], p[1], p[2], N[0], N[1], N[2], rang * 0.3, 0.2, 0.5, 0.5),
          );
          macon.quadI(I[0], I[1], I[2], I[2], 0);
        }
      }
    }),
  trestle: () =>
    obj(814, (macon) => {
      for (const x of [-1.6, 1.6]) {
        beam(macon, [x, 0.78, -0.45], [x, 0.78, 0.45], 0.12, 0.12, 0.3);
        for (const s of [-1, 1]) {
          for (const q of [-1, 1]) {
            beam(macon, [x + q * 0.22, 0, s * 0.52], [x, 0.78, s * 0.34], 0.07, 0.07, 0.1);
          }
        }
      }

      beam(macon, [-3, 1.0, 0], [3, 1.0, 0], 0.3, 0.3, 1);
    }),
  sawpit: () =>
    obj(815, (macon) => {
      for (const x of [-2, 2]) {
        for (const s of [-1, 1]) {
          beam(macon, [x, 0, s * 0.75], [x, 2.15, s * 0.28], 0.14, 0.14, 0.2);
        }
      }

      for (const x of [-2, 2]) {
        beam(macon, [x, 2.05, -0.6], [x, 2.05, 0.6], 0.16, 0.16, 0.4);
      }

      beam(macon, [-3.4, 2.32, 0], [3.4, 2.32, 0], 0.36, 0.36, 0.8);
      for (const s of [-1, 1]) {
        beam(macon, [-2.6, 2.16, s * 0.42], [2.6, 2.16, s * 0.42], 0.2, 0.05, 0.6);
      }

      macon.stone(1, WM.HAY);
      macon.quad(-1.4, 0.03, 0.5, 1.8, 0.03, 0.5, 1.6, 0.05, -0.5, -1.2, 0.05, -0.5, 0, 1, 0, 0);
    }),
  saw: () =>
    obj(823, (macon) => {
      for (const s of [-1, 1]) {
        macon.stone(1, WM.IRON);
        macon.quad(
          -0.06,
          0.06,
          s * 0.003,
          0.06,
          0.06,
          s * 0.003,
          0.05,
          2.24,
          s * 0.003,
          -0.05,
          2.24,
          s * 0.003,
          0,
          0,
          s,
          0,
        );
      }

      for (const y of [0, 2.3]) {
        pole(macon, [0, y, -0.3], [0, y, 0.3], 0.024, 0.024, 1, WM.OAK, 6);
      }
    }),
  bayart: () =>
    obj(824, (macon) => {
      for (const s of [-1, 1]) {
        pole(macon, [-1.32, 0.7, s * 0.29], [1.32, 0.7, s * 0.29], 0.032, 0.028, 1, WM.OAK, 6);
      }

      for (let i = 0; i < 5; i++) {
        macon.stone(1, WM.OAK);
        macon.box(
          -0.52 + i * 0.21,
          -0.35 + i * 0.21,
          0.715,
          0.745,
          -0.34,
          0.34,
          [0, 0, 0, 0, 0, 0],
        );
      }

      macon.stone(1, WM.CUT);
      macon.box(-0.4, 0.38, 0.75, 1.1, -0.24, 0.24, [0, 0, -1, 0, 0, 0]);
    }),
  bayartV: () =>
    obj(825, (macon) => {
      for (const s of [-1, 1]) {
        pole(macon, [-1.32, 0.7, s * 0.29], [1.32, 0.7, s * 0.29], 0.032, 0.028, 1, WM.OAK, 6);
      }

      for (let i = 0; i < 5; i++) {
        macon.stone(1, WM.OAK);
        macon.box(
          -0.52 + i * 0.21,
          -0.35 + i * 0.21,
          0.715,
          0.745,
          -0.34,
          0.34,
          [0, 0, 0, 0, 0, 0],
        );
      }
    }),
  barrowM: () => obj(826, (macon) => brouette(macon, 0)),
  cart: () =>
    obj(827, (macon) => {
      const y = 0.98;
      for (const s of [-1, 1]) {
        beam(macon, [-1.55, y, s * 0.55], [1.5, y, s * 0.55], 0.1, 0.13, 1);
        for (let i = 0; i < 6; i++) {
          beam(
            macon,
            [-1.4 + i * 0.54, y + 0.06, s * 0.58],
            [-1.4 + i * 0.54, y + 0.62, s * 0.74],
            0.05,
            0.05,
            1,
          );
        }

        for (const h of [0.34, 0.6]) {
          beam(
            macon,
            [-1.5, y + h, s * (0.58 + h * 0.24)],
            [1.45, y + h, s * (0.58 + h * 0.24)],
            0.035,
            0.12,
            1,
          );
        }
      }

      for (let i = 0; i < 12; i++) {
        macon.stone(1, WM.OAK);
        const x = -1.5 + i * 0.25;
        macon.box(x, x + 0.235, y + 0.065, y + 0.1, -0.56, 0.56, [0, 0, 0, 0, 0, 0]);
      }

      beam(macon, [1.3, y - 0.02, 0], [4.35, 1.44, 0], 0.12, 0.13, 1);
      pole(macon, [0, 0.76, -0.86], [0, 0.76, 0.86], 0.055, 0.055, 1, WM.OAK, 8);
      beam(macon, [-0.12, 0.87, -0.5], [-0.12, 0.87, 0.5], 0.16, 0.14, 1);
    }),
  cartWheel: () =>
    obj(828, (macon) => {
      const nombre = 14;
      const rayon = 0.74;
      for (let i = 0; i < nombre; i++) {
        const angle = (i / nombre) * 2 * PI;
        const c = ((i + 1) / nombre) * 2 * PI;
        beam(
          macon,
          [cos(angle) * rayon, sin(angle) * rayon, 0],
          [cos(c) * rayon, sin(c) * rayon, 0],
          0.085,
          0.1,
          1,
        );
      }

      for (let i = 0; i < 10; i++) {
        const angle = (i / 10) * 2 * PI;
        pole(
          macon,
          [cos(angle) * 0.1, sin(angle) * 0.1, 0],
          [cos(angle) * rayon, sin(angle) * rayon, 0],
          0.026,
          0.022,
          1,
          WM.OAK,
          5,
          false,
        );
      }

      pole(macon, [0, 0, -0.16], [0, 0, 0.16], 0.125, 0.115, 1, WM.OAK, 10);
    }),
  cartPierre: () =>
    obj(829, (macon) => {
      let k = 0;
      for (const [x, z, y] of [[-0.95, 0, 0], [0, 0.02, 0], [0.92, 0, 0], [-0.45, 0, 0.42]]) {
        macon.stone(1, WM.CUT);
        macon.box(x - 0.43, x + 0.43, 1.09 + y, 1.49 + y, z - 0.36, z + 0.36, [0, 0, -1, 0, 0, 0]);
        k++;
      }
    }),
  cartBois: () =>
    obj(830, (macon) => {
      for (const [y, z] of [[1.24, -0.32], [1.24, 0], [1.24, 0.32], [1.5, -0.16], [1.5, 0.16]]) {
        beam(macon, [-3.3, y, z], [2.3, y, z], 0.27, 0.25, 1);
      }
    }),
  cartFut: () =>
    obj(831, (macon) => {
      for (const x of [-1.0, 0, 1.0]) {
        pole(macon, [x - 0.4, 1.42, 0], [x + 0.4, 1.42, 0], 0.33, 0.33, 1, WM.OAK, 12);
        for (const e of [-0.28, 0.28]) {
          pole(
            macon,
            [x + e - 0.025, 1.42, 0],
            [x + e + 0.025, 1.42, 0],
            0.34,
            0.34,
            1,
            WM.IRON,
            12,
            false,
          );
        }
      }
    }),
  grind: () =>
    obj(816, (macon) => {
      for (const s of [-1, 1]) {
        for (const q of [-1, 1]) {
          beam(macon, [q * 0.4, 0, s * 0.22], [q * 0.06, 0.72, s * 0.18], 0.07, 0.07, 0.3);
        }
      }

      pole(macon, [0, 0.74, -0.06], [0, 0.74, 0.06], 0.36, 0.36, 1, WM.CUT, 18);
      pole(macon, [0, 0.74, -0.42], [0, 0.74, 0.3], 0.025, 0.025, 1, WM.IRON, 6);
      beam(macon, [0, 0.74, -0.42], [0.18, 0.6, -0.42], 0.03, 0.03, 1, WM.IRON);
      beam(macon, [-0.4, 0.3, 0], [0.4, 0.3, 0], 0.26, 0.12, 0.5);
    }),
  pig: () =>
    obj(817, (macon) => {
      macon.stone(1, 1);
      macon.box(-0.32, 0.32, 0, 0.13, -0.09, 0.09, [0, 0, -1, 0, 0, 0]);
    }),
  bar: () =>
    obj(818, (macon) => beam(macon, [-1.1, 0.03, 0], [1.1, 0.03, 0], 0.05, 0.05, 1, WM.IRON)),
  hay: () =>
    obj(819, (macon) => {
      macon.stone(1, WM.HAY);
      macon.lathe(
        0,
        0,
        [st([ [1.25, 0], [1.35, 0.7], [1.1, 1.5], [0.6, 2.15], [0.05, 2.55], ])],
        { n: 14, g: 0, lobe: (angle, v) => 0.12 * sin(angle * 5 + v * 4) },
      );
    }),
  well: () =>
    obj(820, (macon) => {
      const nombre = 12;
      for (let k = 0; k < 3; k++) {
        for (let i = 0; i < nombre; i++) {
          const a = (i / nombre) * 2 * PI + k * 0.26;
          const c = ((i + 1) / nombre) * 2 * PI + k * 0.26;
          macon.stone(0.1 + k * 0.1, WM.CUT);
          const P = (rayon, t, y) => [cos(t) * rayon, y, sin(t) * rayon];
          const y0 = k * 0.28;
          const y1 = y0 + 0.28;
          const m = (a + c) / 2;
          macon.quad(
            ...P(0.95, c, y0),
            ...P(0.95, a, y0),
            ...P(0.95, a, y1),
            ...P(0.95, c, y1),
            cos(m),
            0,
            sin(m),
            0,
          );
          macon.quad(
            ...P(0.66, a, y0),
            ...P(0.66, c, y0),
            ...P(0.66, c, y1),
            ...P(0.66, a, y1),
            -cos(m),
            0,
            -sin(m),
            0,
          );
          if (k === 2) {
            macon.quad(
              ...P(0.95, a, y1),
              ...P(0.95, c, y1),
              ...P(0.66, c, y1),
              ...P(0.66, a, y1),
              0,
              1,
              0,
              0,
            );
          }
        }
      }

      macon.stone(0.2, WM.WATER);
      macon.lathe(
        0,
        0,
        [[[0.66, 0.15, 0, 1], [0.001, 0.15, 0, 1]]],
        { n: 12, g: 0 },
      );
      for (const s of [-1, 1]) {
        beam(macon, [s * 0.85, 0.8, 0], [s * 0.85, 2.2, 0], 0.12, 0.12, 0.5);
      }

      pole(macon, [-0.95, 1.55, 0], [1.05, 1.55, 0], 0.1, 0.1, 0.7, WM.OAK, 8);
      pole(macon, [-0.2, 1.55, 0], [0.2, 1.55, 0], 0.14, 0.14, 0.7, WM.ROPE, 8);
      slope(
        macon,
        [-1.25, 2.05, 0.8],
        [1.25, 2.05, 0.8],
        [1.25, 2.6, 0],
        [-1.25, 2.6, 0],
        TM.TILE,
        0.9,
        0.06,
      );
      slope(
        macon,
        [1.25, 2.05, -0.8],
        [-1.25, 2.05, -0.8],
        [-1.25, 2.6, 0],
        [1.25, 2.6, 0],
        TM.TILE,
        0.9,
        0.06,
      );
    }),
  cross: () =>
    obj(821, (macon) => {
      for (let i = 0; i < 3; i++) {
        macon.stone(0.1 + i * 0.1, WM.CUT);
        const r = 1.3 - i * 0.35;
        macon.drum(0, 0, r, i * 0.24, (i + 1) * 0.24, {
          t: 0.1 + i * 0.1,
          n: 8,
          top: 0,
          mat: WM.CUT,
          log: false,
        });
      }

      beam(macon, [0, 0.7, 0], [0, 4.2, 0], 0.24, 0.24, 0.7, WM.CUT);
      beam(macon, [-0.75, 3.4, 0], [0.75, 3.4, 0], 0.2, 0.22, 0.9, WM.CUT);
    }),
  tun: () =>
    obj(822, (macon) => {
      macon.stone(1, WM.OAK);
      pole(macon, [-1.05, 0.75, 0], [1.05, 0.75, 0], 0.62, 0.62, 1, WM.OAK, 16);
      for (const x of [-0.8, -0.35, 0.35, 0.8]) {
        pole(macon, [x - 0.03, 0.75, 0], [x + 0.03, 0.75, 0], 0.635, 0.635, 1, WM.IRON, 16, false);
      }

      for (const x of [-0.6, 0.6]) {
        beam(macon, [x, 0.1, -0.6], [x, 0.1, 0.6], 0.2, 0.22, 1);
      }
    }),
};

// ── Bâtiments du chantier ────────────────────────────────────────────────────
const chimney = (macon, x, z, y0, y1, w = 0.55) => {
  const nombre = round((y1 - y0) / 0.9);
  for (let i = 0; i < nombre; i++) {
    macon.stone(1, TM.STONE);
    macon.box(
      x - w,
      x + w,
      lerp(y0, y1, i / nombre),
      lerp(y0, y1, (i + 1) / nombre),
      z - w,
      z + w,
      [0, 0, -1, i === nombre - 1 ? 0 : -1, 0, 0],
    );
  }
};

function openShed(largeur, l, hauteur, options = {}) {
  const p = barn({
    w: largeur,
    l,
    h: hauteur,
    open: true,
    posts: options.posts || 4,
    roof: options.roof ?? TM.THATCH,
    seed: options.seed || 31,
  });
  return p;
}

function combine(...parts) {
  return parts;
}

export const YARD = {
  loge: { x: -8, z: 34, a: 0, w: 18, d: 7.4 },
  traits: { x: -31, z: 35, a: PI, w: 9, d: 7 },
  charpente: { x: -51, z: 36, a: 0, w: 16, d: 7.6 },
  forge: { x: 20, z: 33.5, a: PI, w: 8.5, d: 6.4 },
  verrerie: { x: 35, z: 34, a: PI, w: 9, d: 6.4 },
  chaux: { x: 51, z: 41, a: PI, w: 7, d: 7 },
  hotel: { x: 8, z: 45.5, a: 0, w: 15, d: 6.6 },
  etable: { x: 31, z: 46, a: 0, w: 13, d: 6.4 },
  puits: { x: -20.5, z: 30, a: 0.3, w: 2.4, d: 2.4 },
};
const BUILD = {
  loge: () => [openShed(7, 17.5, 2.9, { posts: 5, seed: 31 })],
  charpente: () => [openShed(7.2, 15.5, 3.5, { posts: 4, seed: 33 })],
  traits: () => [
    house({ w: 8.6, d: 6.6, fl: 2, seed: 35, gable: false, jet: 0.3, roof: TM.TILE, stone: true }),
  ],
  hotel: () => [barn({ w: 6.4, l: 14.5, h: 3, seed: 37, roof: TM.THATCH })],
  etable: () => [barn({ w: 6.2, l: 12.5, h: 2.8, seed: 39, roof: TM.THATCH })],
  forge: () => {
    const macon = new Mason(41);
    macon.f = frame(0, 0, 0);
    macon.stone(0.4, TM.STONE);
    macon.box(-3.6, -1.2, 0, 0.85, -2.3, -0.6, [0, 0, -1, 0, 0, 0]);
    macon.tint = 1;
    macon.stone(0.45, TM.STONE);
    macon.box(-3.3, -1.5, 0.85, 2.1, -2.65, -2.25, [0, 0, 0, 0, 0, 0]);
    {
      // la hotte : quatre pans de moellons qui se resserrent vers le conduit
      const R = [[-3.55, -2.7], [-1.25, -2.7], [-1.25, -0.55], [-3.55, -0.55]];
      const S = [[-2.82, -2.62], [-1.98, -2.62], [-1.98, -1.78], [-2.82, -1.78]];
      const N = [[0, -1], [1, 0], [0, 1], [-1, 0]];
      const y0 = 2.05;
      const y1 = 3.35;
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        const A = R[i];
        const B = R[j];
        const C = S[j];
        const E = S[i];
        const n = N[i];
        macon.stone(0.5 + i * 0.03, TM.STONE);
        macon.quad(
          B[0],
          y0,
          B[1],
          A[0],
          y0,
          A[1],
          E[0],
          y1,
          E[1],
          C[0],
          y1,
          C[1],
          n[0] * 0.8,
          0.6,
          n[1] * 0.8,
          0,
        );
        macon.stone(0.52, TM.STONE);
        macon.quad(
          A[0] * 0.97 - 0.07,
          y0 + 0.02,
          A[1] * 0.97 - 0.05,
          B[0] * 0.97 - 0.07,
          y0 + 0.02,
          B[1] * 0.97 - 0.05,
          C[0],
          y1,
          C[1],
          E[0],
          y1,
          E[1],
          -n[0] * 0.8,
          -0.6,
          -n[1] * 0.8,
          0,
        );
      }
    }

    macon.tint = 0;
    for (const [A, B] of [
      [[-3.6, -0.58], [-1.2, -0.58]], [[-1.22, -2.6], [-1.22, -0.5]],
      [[-3.58, -2.6], [-3.58, -0.5]],
    ]) {
      beam(macon, [A[0], 2.0, A[1]], [B[0], 2.0, B[1]], 0.16, 0.16, 0.48);
    }

    for (const x of [-3.52, -1.28]) {
      beam(macon, [x, 0.85, -0.66], [x, 2.0, -0.66], 0.13, 0.13, 0.48);
    }

    macon.tint = 1;
    chimney(macon, -2.4, -2.2, 3.35, 6.5, 0.42);
    macon.tint = 0;
    macon.stone(0.6, WM.EMBER);
    macon.lathe(
      -2.4,
      -1.15,
      [[[0.42, 0.86, 0.3, 1], [0.2, 0.95, 0.2, 1], [0.001, 0.98, 0, 1]]],
      { n: 9, g: 0 },
    );
    pole(macon, [0.3, 0, -0.2], [0.3, 0.62, -0.2], 0.26, 0.24, 0.4, WM.OAK, 9);
    macon.stone(0.8, WM.IRON);
    macon.box(0.02, 0.58, 0.62, 0.8, -0.32, -0.08, [0, 0, 0, 0, 0, 0]);
    macon.stone(0.8, WM.IRON);
    macon.box(0.58, 0.85, 0.7, 0.79, -0.27, -0.13, [0, 0, 0, 0, 0, 0]);
    macon.stone(0.5, WM.OAK);
    macon.lathe(
      1.9,
      0.9,
      [
        st([ [0.33, 0], [0.385, 0.34], [0.365, 0.7], ]),
        st([ [0.365, 0.7], [0.335, 0.7], [0.31, 0.48], ]),
      ],
      { n: 14, g: 0 },
    );
    for (const y of [0.12, 0.56]) {
      macon.stone(0.5, WM.IRON);
      const r = 0.345 + y * 0.05;
      macon.lathe(
        1.9,
        0.9,
        [st([ [r + 0.012, y - 0.022], [r + 0.014, y + 0.022], ])],
        { n: 14, g: 0 },
      );
    }

    macon.stone(0.5, WM.WATER);
    macon.lathe(
      1.9,
      0.9,
      [[[0.33, 0.6, 0, 1], [0.001, 0.6, 0, 1]]],
      { n: 14, g: 0 },
    );
    return [openShed(6, 8.2, 2.8, { posts: 2, roof: TM.TILE, seed: 43 }), macon.finish()];
  },
  verrerie: () => {
    const macon = new Mason(45);
    macon.f = frame(0, 0, 0);
    macon.stone(0.5, TM.STONE);
    macon.lathe(
      -1.6,
      -0.4,
      [st([ [1.35, 0], [1.4, 0.9], [1.15, 1.6], [0.6, 2.1], [0.32, 2.4], [0.3, 4.9], ])],
      { n: 14, g: 0 },
    );
    for (const angle of [0.5, 1.5, 2.5]) {
      macon.stone(0.6, WM.EMBER);
      const cosinus = cos(angle);
      const sinus = sin(angle);
      macon.quad(
        -1.6 + cosinus * 1.42 - sinus * 0.16,
        0.75,
        -0.4 + sinus * 1.42 + cosinus * 0.16,
        -1.6 + cosinus * 1.42 + sinus * 0.16,
        0.75,
        -0.4 + sinus * 1.42 - cosinus * 0.16,
        -1.6 + cosinus * 1.4 + sinus * 0.16,
        1.1,
        -0.4 + sinus * 1.4 - cosinus * 0.16,
        -1.6 + cosinus * 1.4 - sinus * 0.16,
        1.1,
        -0.4 + sinus * 1.4 + cosinus * 0.16,
        cosinus,
        0,
        sinus,
        0,
      );
    }

    macon.stone(0.5, WM.OAK);
    macon.box(1.2, 3.6, 0.74, 0.82, -1.2, 0.1, [0, 0, 0, 0, 0, 0]);
    for (const [x, z] of [[1.3, -1.1], [3.5, -1.1], [1.3, 0], [3.5, 0]]) {
      beam(macon, [x, 0, z], [x, 0.75, z], 0.1, 0.1, 0.4);
    }

    return [openShed(6.2, 8.6, 3.0, { posts: 2, roof: TM.TILE, seed: 47 }), macon.finish()];
  },
  chaux: () => {
    const macon = new Mason(49);
    const nombre = 18;
    const T0 = PI / 2;
    const om = 0.235;
    const W0 = 0.6;
    const R = (y) => 2.7 - (y / 0.48) * 0.1;
    macon.f = frame(0, 0, 0);
    for (let k = 0; k < 9; k++) {
      const y0 = k * 0.48;
      for (let i = 0; i < nombre; i++) {
        let angle = (i / nombre) * 2 * PI + (k & 1) * 0.17;
        let c = angle + (2 * PI) / nombre;
        if (k < 3) {
          const u = angle - T0;
          const v = c - T0;
          if (u >= -om && v <= om) {
            continue;
          }

          if (u < -om && v > -om) {
            c = T0 - om;
          } else if (u < om && v > om) {
            angle = T0 + om;
          }
        }

        const rayon0 = R(y0);
        const rayon1 = rayon0 - 0.1;
        const m = (angle + c) / 2;
        macon.stone(k / 9, TM.STONE);
        macon.tint = k > 7 || (k > 2 && k < 6 && abs(m - T0) < 0.3) ? 1 : 0;
        macon.quad(
          cos(c) * rayon0,
          y0,
          sin(c) * rayon0,
          cos(angle) * rayon0,
          y0,
          sin(angle) * rayon0,
          cos(angle) * rayon1,
          y0 + 0.48,
          sin(angle) * rayon1,
          cos(c) * rayon1,
          y0 + 0.48,
          sin(c) * rayon1,
          cos(m),
          0.2,
          sin(m),
          0,
        );
      }
    }

    // gueule : piédroits et linteau de pierre de taille, passage noirci, lit de braises
    macon.tint = 0;
    for (const s of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        const x0 = s > 0 ? W0 : -W0 - 0.3;
        const e = (k & 1) * 0.05;
        macon.stone(k / 9 + 0.02, WM.CUT);
        macon.box(
          x0 - (s < 0 ? e : 0),
          x0 + 0.3 + (s > 0 ? e : 0),
          k * 0.48,
          k * 0.48 + 0.475,
          2.0,
          2.7 - k * 0.07,
          [0, 0, 0, 0, -1, 0],
        );
      }
    }

    macon.stone(0.36, WM.CUT);
    macon.box(-1.0, 1.0, 1.44, 1.86, 1.9, 2.52, [0, 0, 0, 0, -1, 0]);
    macon.tint = 1;
    for (const s of [-1, 1]) {
      macon.stone(0.3, TM.STONE);
      macon.quad(
        s * W0,
        0,
        s > 0 ? 2.05 : 1.15,
        s * W0,
        0,
        s > 0 ? 1.15 : 2.05,
        s * W0,
        1.46,
        s > 0 ? 1.15 : 2.05,
        s * W0,
        1.46,
        s > 0 ? 2.05 : 1.15,
        -s,
        0,
        0,
        0,
      );
    }

    macon.stone(0.34, 11);
    macon.quad(-W0, 1.44, 1.15, W0, 1.44, 1.15, W0, 1.44, 2.0, -W0, 1.44, 2.0, 0, -1, 0, 0);
    macon.quad(-W0, 0, 1.16, W0, 0, 1.16, W0, 1.46, 1.16, -W0, 1.46, 1.16, 0, 0, 1, 0);
    macon.tint = 0;
    macon.stone(0.4, WM.EMBER);
    macon.quad(
      -W0,
      0.02,
      2.34,
      W0,
      0.02,
      2.34,
      W0 * 0.96,
      0.34,
      1.9,
      -W0 * 0.96,
      0.34,
      1.9,
      0,
      0.8,
      0.6,
      0,
    );
    macon.quad(
      -W0 * 0.96,
      0.34,
      1.9,
      W0 * 0.96,
      0.34,
      1.9,
      W0 * 0.9,
      0.62,
      1.18,
      -W0 * 0.9,
      0.62,
      1.18,
      0,
      0.9,
      0.4,
      0,
    );
    macon.tint = 1;
    macon.stone(0.9, TM.STONE);
    macon.lathe(
      0,
      0,
      [[[1.8, 4.32, 0, 1], [1.25, 4.32, 0, 1]], [[1.25, 4.32, -1, 0], [1.2, 3.7, -1, 0]]],
      { n: 18, g: 0 },
    );
    macon.tint = 0;
    macon.stone(0.9, WM.EMBER);
    macon.lathe(
      0,
      0,
      [[[1.24, 3.75, 0, 1], [0.001, 3.9, 0, 1]]],
      { n: 14, g: 0 },
    );
    return [macon.finish()];
  },
  puits: () => [{ geo: Props.well() }],
};
/** Points d'où sort la fumée. */
export const SMOKES = {
  forge: [2.4, 6.7, 2.2, 0.5],
  verrerie: [1.6, 5.1, 0.4, 0.6],
  chaux: [0, 4.6, 0, 1.2],
};

// ── Aire de chantier : matériaux visibles en proportion des réserves ──────────
export class Yard {
  constructor(rendu, batiment, mats) {
    this.rendu = rendu;
    this.batiment = batiment;
    this.mats = mats;
    this.D = batiment.plan.D;
    this.b = {};
    const mk = (g, c, sh = [0, 1]) => new Pool(rendu, g, c, { shadow: sh });
    for (const cle in BUILD) {
      this.b[cle] = {
        pools: BUILD[cle]().map((p) => mk(layByHeight(p).geo, 1, [0, 1, 2])),
        h: 0,
        on: false,
      };
    }

    this.p = {
      block: mk(Props.block(), 420),
      drum: mk(Props.drumStone(), 40),
      vou: mk(Props.voussoir(), 60),
      beam: mk(Props.beam(), 120),
      log: mk(Props.log(), 60),
      plank: mk(Props.plank(), 60),
      barrel: mk(Props.barrel(), 70),
      basket: mk(Props.basket(), 60, [0]),
      trough: mk(Props.trough(), 14, [0]),
      barrow: mk(Props.barrow(), 24, [0]),
      sled: mk(Props.sled(), 10, [0]),
      banker: mk(Props.banker(), 24, [0]),
      chips: mk(Props.chips(), 40, []),
      trestle: mk(Props.trestle(), 8),
      sawpit: mk(Props.sawpit(), 3),
      grind: mk(Props.grind(), 3, [0]),
      pig: mk(Props.pig(), 90, [0]),
      bar: mk(Props.bar(), 60, [0]),
      hay: mk(Props.hay(), 6),
      cross: mk(Props.cross(), 2),
      tun: mk(Props.tun(), 8),
      rub: mk(rubbleGeo(), 14),
      sand: mk(moundGeo(2.6, 1.5, 7, WM.EARTH), 8),
      lime: mk(moundGeo(1.7, 0.9, 9, WM.LIME, 14, 5), 6),
    };
    this.sig = '';
    {
      const aInfo = this.p.sand.m.geometry.attributes.aInfo;
      for (let i = 0; i < aInfo.count; i++) {
        aInfo.setX(i, 190);
      }

      aInfo.needsUpdate = true;
    }

    // vieille église et clôture provisoire du chœur
    this.old = {};
    for (const [k, x] of [['est', -26], ['ouest', -50]]) {
      const a = this.part({ geo: resserre(oldChurch(k).finish().done) }, 'stone', x);
      const r = this.part(oldRoof(k).finish(), 'craft', x);
      this.old[k] = { a, r, p: 1 };
    }

    this.wall = this.part(tempWall(this.D).finish(), 'stone', 0);
    this.wallC = this.part(tempBoards(this.D).finish(), 'craft', 0);
    this.bouche = this.part(tempBouche().finish(), 'stone', 0);
    this.setPart(this.wall, 0);
    this.setPart(this.wallC, 0);
    this.setPart(this.bouche, 0);
    // la cloison de planches de la chapelle de la pointe, tant que le chœur n'est pas venu s'y
    // appuyer
    {
      const dims = this.D;
      const x = dims.xC + dims.oR + 0.1;
      this.clos = this.part(cloisonPointe(dims).finish(), 'craft', x);
      this.closP = this.part({ geo: battant().geo }, 'craft', x + 0.02, -0.605, -PI / 2);
      this.setPart(this.clos, 0);
      this.setPart(this.closP, 0);
    }

    // la maison de la mère de Colin, contre la vieille église
    {
      const C = CHAUMIERE;
      const pl = (g, x, z, a) => {
        const m = this.part({ geo: g }, 'craft', x, z, a);
        m.matrixWorld.elements[13] = GND;
        m.ws.center.y += GND;
        return m;
      };

      const geo = battant().geo;
      this.maison = {
        m: pl(chaumiere().geo, C.x, C.z, 0),
        p: [
          pl(geo, C.x + C.L, C.z + C.porte - 0.61, 0), pl(geo, C.x - C.L, C.z + C.porte - 0.61, 0),
        ],
        v: null,
      };
      this.setMaison(1);
      this.echoppe = pl(taillanderie().geo, ECHOPPE.x, ECHOPPE.z, ECHOPPE.a);
    }
  }

  part(part, mat, x, z = 0, angle = 0) {
    const maillage = new THREE.Mesh(part.geo, this.mats[mat]);
    const elements = maillage.matrixWorld.elements;
    const cosinus = cos(angle);
    const sinus = sin(angle);
    maillage.matrixAutoUpdate = false;
    maillage.matrixWorldAutoUpdate = false;
    elements[0] = cosinus;
    elements[2] = -sinus;
    elements[8] = sinus;
    elements[10] = cosinus;
    elements[12] = x;
    elements[14] = z;
    elements[1] = 2;
    elements[9] = 0.37;
    elements[5] = 1.012;
    maillage.ws = part.geo.boundingSphere.clone();
    maillage.ws.center.set(
      cosinus * maillage.ws.center.x + sinus * maillage.ws.center.z + x,
      maillage.ws.center.y,
      -sinus * maillage.ws.center.x + cosinus * maillage.ws.center.z + z,
    );
    this.rendu.add(maillage, { shadow: [0, 1, 2], probe: true });
    return maillage;
  }

  /** Rend à la vieille église ses faces cachées, le temps de la démolir. */
  vieux(k) {
    const maillage = this.old[k].a;
    if (maillage.userData.plein) {
      return;
    }

    maillage.userData.plein = true;
    const geometry = maillage.geometry;
    maillage.geometry = maillage.userData.full = oldChurch(k).finish().geo;
    geometry.dispose();
  }

  /** La maison d'Ameline : debout ou non, portes ouvertes de a (à l'est) et b (à l'ouest). */
  setMaison(v, a = 0, b = 0) {
    const maison = this.maison;
    const k = [v, a, b].join();
    if (maison.v === k) {
      return;
    }

    maison.v = k;
    maison.m.visible = !!v;
    [a, b].forEach((o, i) => {
      const m = maison.p[i];
      const elements = m.matrixWorld.elements;
      const t = -PI / 2 + (i ? 1 : -1) * o;
      m.visible = !!v;
      elements[0] = cos(t);
      elements[2] = -sin(t);
      elements[8] = sin(t);
      elements[10] = cos(t);
    });
  }

  /** La cloison de la chapelle : posée ou non, porte ouverte de a radians. */
  cloison(v, a = 0) {
    const k = v ? 1 + a : 0;
    if (this.cl === k) {
      return;
    }

    this.cl = k;
    this.setPart(this.clos, v ? 1 : 0);
    this.setPart(this.closP, v ? 1 : 0);
    const elements = this.closP.matrixWorld.elements;
    const t = -PI / 2 + a;
    elements[0] = cos(t);
    elements[2] = -sin(t);
    elements[8] = sin(t);
    elements[10] = cos(t);
  }

  setPart(m, p) {
    m.visible = p > 0.001;
    m.matrixWorld.elements[1] = p >= 1 ? 2 : p;
  }

  setOld(k, p) {
    const o = this.old[k];
    if (o.p === p) {
      return;
    }

    o.p = p;
    this.setPart(o.r, clamp((p - 0.72) / 0.28));
    this.setPart(o.a, clamp(p / 0.8));
    if (p <= 0) {
      o.a.geometry.dispose();
      o.r.geometry.dispose();
    }
  }

  setWall(p, bouche = true) {
    const k = p + (bouche ? 0 : 10);
    if (this.wp === k) {
      return;
    }

    this.wp = k;
    this.setPart(this.wall, clamp(p * 1.6));
    this.setPart(this.wallC, clamp(p * 1.6 - 0.6));
    this.setPart(this.bouche, bouche && p > 0.2 ? 1 : 0);
  }

  /** stock : quantités 0..1 par matériau ; has : bâtiments debout. */
  update(dt, stock, has, front = null) {
    for (const cle in this.b) {
      const b = this.b[cle];
      const t = has[cle] ? 1 : 0;
      if (b.h !== t || !b.init) {
        b.init = true;
        b.h = clamp(b.h + (t - b.h > 0 ? 0.35 : -0.6) * dt, 0, 1);
        if (abs(b.h - t) < 0.01) {
          b.h = t;
        }

        const y = YARD[cle];
        for (const pool of b.pools) {
          pool.begin();
          if (b.h > 0) {
            pool.put(y.x, GND - 0.02, y.z, y.a, b.h * 1.12, 1, 1, 1, 0.4);
          }

          pool.end();
        }
      }
    }

    const q = (k) => round((stock[k] || 0) * 40) / 40;
    const sig =
      ['pierre', 'moellon', 'bois', 'chaux', 'sable', 'fer', 'plomb', 'verre'].map(q).join() +
      Object.keys(this.b)
        .map((k) => (has[k] ? 1 : 0))
        .join('') +
      round((has.cour ?? 1) * 10);
    if (sig === this.sig) {
      return;
    }

    this.sig = sig;
    this.stock(q, has);
  }

  stock(action, has) {
    const p = this.p;
    const hasard = rng(21);
    const sol = GND;
    for (const cle in p) {
      p[cle].begin();
    }

    const Y = YARD;
    // pierres taillées, rangées par assises en piles basses
    let nombre = round(action('pierre') * 400);
    const piles = [
      [14, 23.5, 0], [19.5, 23.5, 0], [25, 23.5, 0], [-15, 23.5, 0], [-20.5, 24.5, 0],
      [-26, 23.5, 0], [30.5, 24.5, 0], [14, 26.8, 0], [25, 27, 0], [-15, 27, 0],
    ];
    for (const [x, z] of piles) {
      for (let l = 0; l < 4 && nombre > 0; l++) {
        for (let i = 0; i < 4 && nombre > 0; i++) {
          for (let j = 0; j < 3 - (l > 2) && nombre > 0; j++, nombre--) {
            p.block.put(
              x + (i - 1.5) * 1.0 + (l & 1) * 0.22 + hasard() * 0.06,
              sol + l * 0.41,
              z + (j - 1) * 0.66 + hasard() * 0.05,
              (hasard() - 0.5) * 0.08,
              1.1,
              0.92 + hasard() * 0.14,
              0.94 + hasard() * 0.1,
              0.95 + hasard() * 0.12,
            );
          }
        }
      }
    }

    nombre = round(action('pierre') * 26);
    for (let i = 0; i < nombre; i++) {
      p.drum.put(
        -31 + (i % 5) * 1.5,
        sol,
        24 + floor((i / 5) % 3) * 1.5,
        hasard() * 6,
        1.1,
        0.95 + hasard() * 0.1,
        1,
        0.95 + hasard() * 0.1,
      );
      if (i < 40) {
        p.vou.put(33 + (i % 7) * 0.75, sol, 28 + floor(i / 7) * 0.8, hasard() * 0.4, 1.1);
      }
    }

    nombre = ceil(action('moellon') * 9);
    for (let i = 0; i < nombre; i++) {
      const k = i === nombre - 1 ? 0.55 + 0.45 * (action('moellon') * 9 - i) : 1;
      p.rub.put(
        38 + (i % 3) * 3.7 + hasard(),
        sol - 0.12,
        21 + floor(i / 3) * 3.6 + hasard() * 0.6,
        hasard() * 6,
        1.1,
        k * (0.9 + hasard() * 0.3),
        k,
        k * (0.9 + hasard() * 0.3),
      );
    }

    nombre = ceil(action('sable') * 4);
    for (let i = 0; i < nombre; i++) {
      p.sand.put(
        43 + i * 3.6,
        sol - 0.12,
        33 - (i % 2) * 1.4,
        hasard() * 6,
        1.1,
        0.9 + hasard() * 0.3,
        0.9 + hasard() * 0.3,
        0.9 + hasard() * 0.3,
        0,
      );
    }

    nombre = ceil(action('chaux') * 3);
    for (let i = 0; i < nombre; i++) {
      p.lime.put(
        46.6 + i * 2.6,
        sol - 0.1,
        36.2,
        hasard() * 6,
        1.1,
        0.8 + hasard() * 0.3,
        0.9,
        0.8 + hasard() * 0.3,
      );
    }

    nombre = round(action('chaux') * 20);
    for (let i = 0; i < nombre; i++) {
      p.barrel.put(
        55 + (i % 4) * 0.78,
        sol + (i > 11 ? 0.84 : 0),
        35.5 + floor((i % 12) / 4) * 0.78,
        hasard() * 6,
        1.1,
      );
    }

    // bois : grumes au pied de la charpenterie, pièces équarries empilées
    nombre = round(action('bois') * 100);
    for (let i = 0; i < nombre; i++) {
      const s = floor(i / 34);
      const k = i % 34;
      const l = k < 9 ? 0 : k < 18 ? 1 : k < 26 ? 2 : 3;
      const j = [k, k - 9, k - 18, k - 26][l];
      p.beam.put(
        -45 - s * 8 + hasard() * 0.4,
        sol + l * 0.31,
        25.0 + j * 0.36 + hasard() * 0.03 + l * 0.1,
        (hasard() - 0.5) * 0.02,
        1.1,
        0.9 + hasard() * 0.25,
        1,
        1,
      );
    }

    nombre = round(action('bois') * 40);
    for (let i = 0; i < nombre; i++) {
      const s = i < 20 ? 0 : 1;
      const k = i % 20;
      const l = k < 8 ? 0 : k < 15 ? 1 : 2;
      const j = [k, k - 8, k - 15][l];
      p.log.put(
        -66 + hasard() * 0.6,
        sol + l * 0.38,
        27.5 + s * 6 + j * 0.47 + l * 0.23,
        (hasard() - 0.5) * 0.03,
        1.1,
        0.85 + hasard() * 0.3,
        0.9 + hasard() * 0.25,
        0.9 + hasard() * 0.25,
      );
    }

    nombre = round(action('fer') * 50);
    for (let i = 0; i < nombre; i++) {
      p.bar.put(
        25.6 + hasard() * 0.1,
        sol + floor(i / 12) * 0.055 + 0.1,
        30.4 + (i % 12) * 0.07,
        (hasard() - 0.5) * 0.08,
        1.1,
      );
    }

    nombre = round(action('plomb') * 80);
    for (let i = 0; i < nombre; i++) {
      p.pig.put(
        27.3 + floor((i % 16) / 8) * 0.7,
        sol + floor(i / 16) * 0.14,
        34 + (i % 8) * 0.22,
        (hasard() - 0.5) * 0.06,
        1.1,
      );
    }

    nombre = round(action('verre') * 16);
    for (let i = 0; i < nombre; i++) {
      p.barrel.put(
        39.6 + (i % 4) * 0.7,
        sol + (i > 7 ? 0.6 : 0),
        36.4 + floor((i % 8) / 4) * 0.7,
        hasard() * 6,
        1.1,
        0.75,
        0.72,
        0.75,
      );
    }

    // mobilier des ateliers
    if (has.loge) {
      for (let i = 0; i < 12; i++) {
        const x = Y.loge.x - 7.2 + (i % 6) * 2.9;
        const z = Y.loge.z + (i < 6 ? -1.7 : 1.6);
        p.banker.put(x, sol, z, hasard() * 0.5 - 0.25, 1.1);
        p.chips.put(x + 0.2, sol + 0.01, z + 0.1, hasard() * 6, 1.1);
      }

      for (let i = 0; i < 9; i++) {
        p.block.put(Y.loge.x - 8 + i * 2, sol, Y.loge.z - 4.9 + hasard() * 0.4, hasard() * 2, 1.1);
      }

      p.grind.put(Y.loge.x + 9.9, sol, Y.loge.z + 1, 0.8, 1.1);
      for (let i = 0; i < 5; i++) {
        p.chips.put(Y.loge.x - 8 + i * 4, sol + 0.01, Y.loge.z - 4.4, hasard() * 6, 1.1, 1.3, 1, 1);
      }
    }

    if (has.charpente) {
      for (let i = 0; i < 4; i++) {
        p.trestle.put(
          Y.charpente.x - 5.4 + (i % 2) * 7.6,
          sol,
          Y.charpente.z - 1.7 + floor(i / 2) * 3.2,
          (hasard() - 0.5) * 0.1,
          1.1,
        );
      }

      p.sawpit.put(-39.5, sol, 33, PI / 2 + 0.1, 1.1);
      for (let i = 0; i < 26; i++) {
        p.plank.put(
          -58 + hasard() * 0.3,
          sol + floor(i / 6) * 0.06,
          30.4 + (i % 6) * 0.32,
          (hasard() - 0.5) * 0.03,
          1.1,
        );
      }
    }

    if (has.etable) {
      for (const [x, z] of [[39.5, 46.5], [41.5, 44.2], [40.8, 48.6]]) {
        p.hay.put(
          x,
          sol - 0.1,
          z,
          hasard() * 6,
          1.1,
          0.8 + hasard() * 0.4,
          0.8 + hasard() * 0.4,
          0.8 + hasard() * 0.4,
        );
      }
    }

    if (has.hotel) {
      for (let i = 0; i < 4; i++) {
        p.tun.put(17.4, sol, 43.2 + i * 1.45, 0, 1.1, 0.8, 0.8, 0.8);
      }

      for (let i = 0; i < 6; i++) {
        p.barrel.put(-0.9 - (i % 3) * 0.75, sol, 43 + floor(i / 3) * 0.8, hasard() * 6, 1.1);
      }
    }

    p.cross.put(-84, sol, -17, PI / 2, 1.1);
    const cour = has.cour ?? 1;
    const nk = (n) => round(n * cour);
    for (let i = 0; i < nk(9); i++) {
      p.barrow.put(-3 + hasard() * 40 - 12, sol, 28.6 + hasard() * 1.6, hasard() * 6, 1.1);
    }

    for (let i = 0; i < nk(3); i++) {
      p.sled.put(10 + i * 4.2, sol, 30.4 - i * 0.7, 0.3 + hasard(), 1.1);
    }

    for (let i = 0; i < nk(18); i++) {
      p.basket.put(34 + hasard() * 14, sol, 26 + hasard() * 5, hasard() * 6, 1.1);
    }

    for (let i = 0; i < nk(4); i++) {
      p.trough.put(33.5 + i * 2.2, sol, 24.6 + (i % 2) * 1.3, hasard() * 0.6, 1.1);
    }

    for (const cle in p) {
      p[cle].end();
    }
  }
}

/** Planches debout sous l'arc de la chapelle de la pointe, avec une porte basse au milieu. */
function cloisonPointe(dims) {
  const macon = new Mason(869);
  macon.f = { ox: 0, oy: 0, oz: 0, sx: 0, sz: 1, dx: -1, dz: 0 };
  const arc = new Arch(0, 0, dims.yCap - 0.2, 2.35, 1.12);
  const w = 2.33;
  const haut = (s) => {
    let y = arc.apex;
    while (arc.half(y) < abs(s) && y > 1) {
      y -= 0.05;
    }

    return y - 0.03;
  };

  const nombre = 18;
  for (let i = 0; i < nombre; i++) {
    const s = lerp(-w, w, (i + 0.5) / nombre);
    const top = min(haut(s - 0.11), haut(s + 0.11));
    const y0 = abs(s) < 0.66 ? 1.93 : 0.02;
    macon.tint = (i * 7) % 3 === 0 ? 1 : 0;
    beam(macon, [s, y0, 0], [s, top, 0], 0.252, 0.034, 1);
  }

  macon.tint = 0;
  for (const s of [-0.7, 0.7]) {
    beam(macon, [s, 0, 0.075], [s, 3.2, 0.075], 0.13, 0.12, 1);
  }

  beam(macon, [-0.76, 1.98, 0.08], [0.76, 1.98, 0.08], 0.13, 0.14, 1);
  for (const y of [0.42, 1.62]) {
    for (const s of [-1, 1]) {
      beam(macon, [s * 0.77, y, 0.07], [s * 2.31, y, 0.07], 0.1, 0.12, 1);
    }
  }

  for (const y of [3.2, 4.4, 5.4]) {
    const h = min(2.31, arc.half(y) - 0.03);
    if (h > 0.3) {
      beam(macon, [-h, y, 0.07], [h, y, 0.07], 0.1, 0.12, 1);
    }
  }

  return macon;
}

/** Mur de clôture provisoire à l'ouest du chœur, pour y célébrer avant que la nef existe. */
/** La première pierre qu'on ôtera du petit mur, à hauteur d'œil, à droite de la porte. */
export const TROU = { x: W + 1.3, y: 1.58, z: 2.2, w: 0.18, h: 0.13, e: 0.28 };

function tempBouche() {
  const macon = new Mason(865);
  const q = TROU;
  macon.f = { ox: q.x, oy: 0, oz: 0, sx: 0, sz: 1, dx: -1, dz: 0 };
  macon.stone(0, MAT.RUBBLE);
  macon.box(
    q.z - q.w + 0.006,
    q.z + q.w - 0.006,
    q.y - q.h + 0.006,
    q.y + q.h - 0.006,
    -q.e,
    q.e,
    [0, 0, 0, 0, 0, 0],
  );
  return macon;
}

function tempWall(dims) {
  const macon = new Mason(861);
  const x = W + 1.3;
  macon.f = { ox: x, oy: 0, oz: 0, sx: 0, sz: 1, dx: -1, dz: 0 };
  const arc = new Arch(0, 0, 2.6, 1.2, 1.001);
  const T = TROU;
  const O = [arc.hole(0.02), { s: T.z, y0: T.y - T.h, y1: T.y + T.h, half: () => T.w, vis: 0 }];
  macon.wall({
    s0: -W + 0.5,
    s1: W - 0.5,
    y0: GND,
    y1: dims.yT + 1,
    d0: -0.28,
    d1: 0.28,
    ops: O,
    t0: 0,
    t1: 6,
    ch: 0.3,
    sl: 0.5,
    left: 0,
    right: 0,
    top: 0,
    mat: MAT.RUBBLE,
  });
  macon.stone(3, MAT.RUBBLE);
  macon.quad(
    T.z - T.w,
    T.y + T.h,
    -T.e,
    T.z + T.w,
    T.y + T.h,
    -T.e,
    T.z + T.w,
    T.y + T.h,
    T.e,
    T.z - T.w,
    T.y + T.h,
    T.e,
    0,
    -1,
    0,
    0,
  );
  for (const s of [-1, 1]) {
    macon.wall({
      s0: s * 9.4 - 2.7,
      s1: s * 9.4 + 2.7,
      y0: GND,
      y1: dims.yT - 0.7,
      d0: -0.25,
      d1: 0.25,
      t0: 0,
      t1: 5,
      ch: 0.3,
      sl: 0.5,
      left: 0,
      right: 0,
      top: 0,
      mat: MAT.RUBBLE,
    });
  }

  return macon;
}

function tempBoards(dims) {
  const macon = new Mason(863);
  const x = W + 1.3;
  macon.f = { ox: x, oy: 0, oz: 0, sx: 0, sz: 1, dx: -1, dz: 0 };
  const y0 = dims.yT + 1;
  const hw = W - 0.75;
  const half = (y) =>
    y < dims.yS ? hw : hw * sqrt(max(0, 1 - ((y - dims.yS) / (dims.H - dims.yS)) ** 2));
  for (const s of [-hw + 0.1, -hw / 2, 0, hw / 2, hw - 0.1]) {
    let top = dims.H - 0.3;
    while (half(top) < abs(s) && top > y0 + 1) {
      top -= 0.2;
    }

    beam(macon, [s, y0 - 0.5, 0.12], [s, top, 0.12], 0.2, 0.2, 0.2);
  }

  const nombre = 30;
  for (let i = 0; i < nombre; i++) {
    const s = lerp(-hw, hw, (i + 0.5) / nombre);
    let top = dims.H - 0.2;
    while (half(top) < abs(s) && top > y0 + 1) {
      top -= 0.15;
    }

    const m = ceil((top - y0) / 3.8);
    for (let k = 0; k < m; k++) {
      beam(
        macon,
        [s, lerp(y0, top, k / m), 0],
        [s, lerp(y0, top, (k + 1) / m), 0],
        0.38,
        0.05,
        0.3 + (k / m) * 0.6,
      );
    }
  }

  for (let k = 0; k < 6; k++) {
    const y = lerp(y0 + 0.6, dims.yS, k / 5);
    beam(macon, [-hw, y, 0.1], [hw, y, 0.1], 0.12, 0.16, 0.25);
  }

  return macon;
}

// ── Remblai intérieur : le sol monte jusqu'au niveau du dallage ──────────────
/**
 * Bord d'une nappe de terre : un talus raide et damé qui descend jusqu'à l'herbe. Il tient dans
 * l'épaisseur des murs : une fois bâtis, ils le cachent.
 */
export function talus(pts) {
  const nombre = pts.length;
  const aire =
    pts.reduce((total, valeur, i) => {
      const q = pts[(i + 1) % nombre];
      return total + valeur[0] * q[1] - q[0] * valeur[1];
    }, 0) > 0
      ? 1
      : -1;
  const nor = (p, q) => {
    const x = q[0] - p[0];
    const z = q[1] - p[1];
    const distance = Math.hypot(x, z) || 1;
    return [(z / distance) * aire, (-x / distance) * aire];
  };

  const liste = [];
  for (let i = 0; i < nombre; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % nombre];
    const v = nor(pts[(i + nombre - 1) % nombre], p);
    const u = nor(p, q);
    const k = min(1.5, 2 / max(0.4, (v[0] + u[0]) ** 2 + (v[1] + u[1]) ** 2));
    liste.push([p[0], p[1], (v[0] + u[0]) * k, (v[1] + u[1]) * k]);
    const distance = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const m = max(1, round(distance / 0.6));
    for (let j = 1; j < m; j++) {
      liste.push([lerp(p[0], q[0], j / m), lerp(p[1], q[1], j / m), u[0], u[1]]);
    }
  }

  const R = [[0, 0, 0.25], [0.07, -0.035, 0.8], [0.27, -0.42, 0.9], [0.46, -0.88, 0.9]];
  const pos = [];
  const liste2 = [];
  const id = [];
  const nombre2 = liste.length;
  const w = R.length;
  for (const [x, z, a, b] of liste) {
    for (const [e, y, h] of R) {
      const g = e * (1 + (noise2(x * 1.3 + 7, z * 1.3) - 0.5) * 0.34 * (e > 0.1 ? 1 : 0));
      const distance = Math.hypot(a, b) || 1;
      const racine = sqrt(max(0, 1 - h * h));
      pos.push(x + a * g, y, z + b * g);
      liste2.push((a / distance) * h, racine, (b / distance) * h);
    }
  }

  for (let i = 0; i < nombre2; i++) {
    for (let k = 0; k < w - 1; k++) {
      const a = i * w + k;
      const b = ((i + 1) % nombre2) * w + k;
      if (aire > 0) {
        id.push(a, b, a + 1, b, b + 1, a + 1);
      } else {
        id.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  }

  return { pos, no: liste2, id };
}

export class Fill {
  constructor(rendu, dims) {
    this.y = {};
    this.m = {};
    const mat = litMaterial({
      name: 'remblai',
      uniforms: { tNoise: T.noise, uFillY: { value: 0 }, ...S },
      vert: `
in vec3 position;
in vec3 normal;
out vec3 vP, vN;
void main() {
  vN = normal;
  vP = (modelMatrix*vec4(position, 1.)).xyz;
  gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.);
}
`,
      frag: /* glsl */ `
in vec3 vP, vN;
uniform sampler2D tNoise;
void main() {
  vec3 V = normalize(cameraPosition-vP), Ng = normalize(vN);
  vec2 q = vP.xz-Ng.xz*vP.y;
  vec4 n = texture(tNoise, q*.21);
  vec2 pr = vec2(q.x*.891-q.y*.454, q.x*.454+q.y*.891);
  Ph t = photo(CHEMIN, q*.55), t_ = photo(TERRE, pr*.62+.37);
  t_.n = vec2(.891*t_.n.x+.454*t_.n.y, -.454*t_.n.x+.891*t_.n.y);
  t = mele(t, t_, smoothstep(.40, .60, texture(tNoise, q*.057+.3).x+(t_.h-t.h)*.2));
  vec3 a = mix(vec3(.40, .32, .21), vec3(.56, .49, .37), smoothstep(.35, .7, n.x))*teinte(t, .9)*(.86+.28*texture(tNoise, q*1.7).x);
  vec3 N = bump(Ng, vP, q, t.n, .9);
  Surf s;
  s.P = vP;
  s.N = N;
  s.Ng = Ng;
  s.V = V;
  s.alb = a*mix(1., .62, uSeason.y*(1.-uIndoor)*.7);
  s.rough = .95;
  s.f0 = .03;
  s.metal = 0.;
  s.ao = .7+.3*t.h;
  s.trans = 0.;
  s.emis = vec3(0.);
  vec4 am = ambientAt(vP, N);
  s.alb = mix(s.alb, vec3(.86, .89, .94), uSeason.x*smoothstep(.45, .75, am.a)*smoothstep(.3, .6, t.h+n.x*.4));
  vec4 c = shadeA(s, am);
  c.rgb = applyFog(c.rgb, vP);
  oCol = c;
}
`,
    });
    const mk = (k, pts) => {
      const shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], -p[1])));
      const shapeGeometry = new THREE.ShapeGeometry(shape);
      shapeGeometry.rotateX(-PI / 2);
      if (k !== 'cx') {
        const t = talus(pts);
        const count = shapeGeometry.attributes.position.count;
        shapeGeometry.setAttribute(
          'position',
          new THREE.Float32BufferAttribute(
            [...shapeGeometry.attributes.position.array, ...t.pos],
            3,
          ),
        );
        shapeGeometry.setAttribute(
          'normal',
          new THREE.Float32BufferAttribute([...shapeGeometry.attributes.normal.array, ...t.no], 3),
        );
        shapeGeometry.deleteAttribute('uv');
        shapeGeometry.setIndex([...shapeGeometry.index.array, ...t.id.map((i) => i + count)]);
      }

      const maillage = new THREE.Mesh(shapeGeometry, mat);
      maillage.matrixAutoUpdate = false;
      maillage.matrixWorldAutoUpdate = false;
      shapeGeometry.computeBoundingSphere();
      maillage.ws = shapeGeometry.boundingSphere;
      maillage.visible = false;
      rendu.add(maillage, {});
      this.m[k] = maillage;
      this.y[k] = 0;
    };

    const apse = [];
    const rayon = R2 + 0.2;
    for (let i = 0; i <= 5; i++) {
      const angle = -PI / 2 + (i * PI) / 5;
      apse.push([dims.xC + cos(angle) * rayon, sin(angle) * rayon]);
      if (i < 5) {
        const c = angle + PI / 10;
        const q = dims.oR + 3.2;
        for (const e of [-0.18, -0.07, 0.07, 0.18]) {
          apse.push([dims.xC + cos(c + e) * (q - abs(e) * 4), sin(c + e) * (q - abs(e) * 4)]);
        }
      }
    }

    const w = R2 + 0.1;
    mk('ch', [[W, -w], ...apse, [W, w]]);
    mk('tr', [[-W, -dims.zT], [W, -dims.zT], [W, dims.zT], [-W, dims.zT]]);
    const x1 = dims.xM;
    mk('n1', [[x1, -w], [-W, -w], [-W, w], [x1, w]]);
    mk('n2', [[dims.xN, -w], [x1, -w], [x1, w], [dims.xN, w]]);
    mk('fa', [[dims.xF, -R2 - M], [dims.xN, -R2 - M], [dims.xN, R2 + M], [dims.xF, R2 + M]]);
    {
      const x = dims.xC + dims.oR;
      const liste = [[x - 0.56, 2.34], [x - 0.56, -2.34], [x + 0.35, -2.95]];
      for (let i = 1; i < 6; i++) {
        const angle = -PI / 2 + (i * PI) / 6;
        liste.push([x + 0.35 + cos(angle) * 2.95, sin(angle) * 2.95]);
      }

      liste.push([x + 0.35, 2.95]);
      mk('cx', liste);
    }
  }

  set(k, p) {
    const m = this.m[k];
    if (this.y[k] === p) {
      return;
    }

    this.y[k] = p;
    m.visible = p > 0.01;
    m.matrixWorld.elements[13] = lerp(GND - 0.02, -0.07, smooth(0, 1, p));
  }
}
