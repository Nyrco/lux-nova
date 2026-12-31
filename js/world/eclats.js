import * as THREE from 'three';
import { Mason, frame } from '../arch/builder.js';
import { WM } from './works.js';
import { Pool } from './pool.js';
import { rng } from '../core/util.js';
const { hypot } = Math;

// Ce qui saute sous l'outil : éclats de pierre, copeaux de chêne, gouttes de mortier. Chaque
// morceau vole, tombe, reste un moment
// par terre, puis se fait oublier.
const NB = 72;
const geo = (seed, action) => {
  const macon = new Mason(seed);
  macon.f = frame(0, 0, 0);
  macon.fin = 1;
  action(macon);
  return macon.finish().geo;
};

/** Un éclat : quelques faces franches, jamais deux pareilles. */
const facettes = (macon, mat, P, F) => {
  macon.stone(1, mat);
  for (const liste of F) {
    const [A, B, C, D = C] = liste.map((i) => P[i]);
    const u = [0, 1, 2].map((i) => B[i] - A[i]);
    const v = [0, 1, 2].map((i) => C[i] - A[i]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const distance = hypot(...n) || 1;
    macon.quad(...A, ...B, ...C, ...D, n[0] / distance, n[1] / distance, n[2] / distance, 0);
  }
};

const FORMES = {
  pierre: () =>
    geo(3, (macon) =>
      facettes(
        macon,
        WM.CUT,
        [
          [-1, -0.25, -0.55], [0.9, -0.3, -0.7], [1.05, -0.2, 0.5], [-0.7, -0.35, 0.8],
          [-0.15, 0.42, 0.05], [0.55, 0.25, -0.1],
        ],
        [[0, 4, 1], [1, 4, 5], [1, 5, 2], [2, 5, 4], [2, 4, 3], [3, 4, 0], [0, 1, 2, 3]],
      ),
    ),
  bois: () =>
    geo(4, (macon) => {
      macon.stone(1, WM.OAK);
      const y = (x) => 0.55 * x * x - 0.2;
      const w = (x) => 0.42 - 0.16 * x * x;
      for (let i = 0; i < 5; i++) {
        const a = -1 + i * 0.4;
        const c = a + 0.4;
        macon.quad(
          a,
          y(a),
          w(a),
          c,
          y(c),
          w(c),
          c,
          y(c),
          -w(c),
          a,
          y(a),
          -w(a),
          -y(c) + y(a),
          0.4,
          0,
          0,
        );
        macon.quad(
          a,
          y(a) - 0.1,
          -w(a),
          c,
          y(c) - 0.1,
          -w(c),
          c,
          y(c) - 0.1,
          w(c),
          a,
          y(a) - 0.1,
          w(a),
          y(c) - y(a),
          -0.4,
          0,
          0,
        );
      }
    }),
  mortier: () =>
    geo(5, (macon) => {
      macon.stone(1, WM.LIME);
      const liste = [];
      for (let i = 0; i <= 4; i++) {
        const a = -Math.PI / 2 + (i / 4) * Math.PI;
        liste.push([Math.max(0.001, Math.cos(a)), 0.8 * Math.sin(a), Math.cos(a), Math.sin(a)]);
      }

      macon.lathe(0, 0, [liste], { n: 7, g: 0 });
    }) /* une goutte molle, sans arête */,
};
const quaternion = new THREE.Quaternion();
const vecteur = new THREE.Vector3();
const vecteur2 = new THREE.Vector3();
const matrice = new THREE.Matrix4();

export class Eclats {
  constructor(monde) {
    this.monde = monde;
    this.P = {};
    this.L = [];
    this.r = rng(91);
  }

  /**
   * n morceaux partent de (x, y, z). quoi : pierre, bois ou mortier ; v : la direction du coup ;
   * options : dispersion ; t : grosseur, en mètres ; sol : hauteur où ils s'arrêtent ; dure :
   * secondes au sol.
   */
  jette(
    quoi,
    x,
    y,
    z,
    { n: nombre = 6, v = [0, 1.4, 0], e: options = 1.2, t = 0.014, sol = null, dure = 7 } = {},
  ) {
    const alea = this.r;
    const g = sol ?? this.monde.habitants.ground(x, z);
    for (let i = 0; i < nombre; i++) {
      if (this.L.length >= NB * 1.6) {
        this.L.shift();
      }

      const ax = new THREE.Vector3(alea() - 0.5, alea() - 0.5, alea() - 0.5).normalize();
      this.L.push({
        quoi,
        x,
        y,
        z,
        vx: v[0] + (alea() - 0.5) * 2 * options,
        vy: v[1] + alea() * options,
        vz: v[2] + (alea() - 0.5) * 2 * options,
        ax,
        a: alea() * 6.28,
        w: (alea() - 0.5) * 26,
        s: t * (0.45 + alea() ** 1.6 * 1.3),
        g,
        k: 1,
        d: dure * (0.6 + 0.6 * alea()),
        seed: alea(),
      });
    }
  }

  maj(dt) {
    if (!this.L.length && !this.vole) {
      return;
    }

    this.vole = this.L.length;
    const table = {};
    for (let i = 0; i < this.L.length; i++) {
      const o = this.L[i];
      if (o.pose) {
        o.d -= dt;
        if (o.d < 0 && (o.k -= dt * 2) <= 0) {
          this.L.splice(i--, 1);
          continue;
        }
      } else {
        o.vy -= 9.8 * dt;
        o.x += o.vx * dt;
        o.y += o.vy * dt;
        o.z += o.vz * dt;
        o.a += o.w * dt;
        if (o.y < o.g + o.s * 0.3) {
          o.y = o.g + o.s * 0.3;
          if (o.vy < -1.1 && o.quoi !== 'mortier' && !o.saut) {
            o.saut = 1;
            o.vy *= -0.28;
            o.vx *= 0.4;
            o.vz *= 0.4;
            o.w *= 0.4;
          } else {
            o.pose = 1;
            o.ax.set(0, 1, 0);
            if (o.quoi === 'mortier') {
              o.plat = 1;
            }
          }
        }
      }

      (table[o.quoi] ||= []).push(o);
    }

    for (const cle in FORMES) {
      if (!table[cle] && !this.P[cle]) {
        continue;
      }

      const p = (this.P[cle] ||= new Pool(this.monde.rendu, FORMES[cle](), NB, { shadow: [0] }));
      p.begin();
      for (const o of table[cle] || []) {
        if (p.n >= p.cap) {
          break;
        }

        const i = p.n;
        const s = o.s * o.k;
        p.put(o.x, o.y, o.z, 0, 1.1, 1, 1, 1, o.seed);
        matrice.compose(
          vecteur.set(o.x, o.y, o.z),
          quaternion.setFromAxisAngle(o.ax, o.a),
          vecteur2.set(s, s * (o.plat ? 0.3 : 1), s),
        );
        const array = p.m.instanceMatrix.array;
        const elements = matrice.elements;
        const j = i * 16;
        for (const c of [0, 1, 2, 4, 5, 6, 8, 9, 10]) {
          array[j + c] = elements[c];
        }
      }

      p.end();
    }
  }

  ote() {
    for (const cle in this.P) {
      this.monde.rendu.remove(this.P[cle].m);
      this.P[cle].m.dispose?.();
    }

    this.P = {};
    this.L = [];
    this.mort = true;
  }
}
