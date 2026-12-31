import { Mason, frame, MAT } from '../arch/builder.js';
import { Arch } from '../arch/shapes.js';
import { epave } from '../arch/statuaire.js';
import { beam } from '../arch/roof.js';
import { WM, pole } from '../world/works.js';
import { freeStone, vieillePierre } from '../world/pool.js';
import { CHAUMIERE } from '../world/town.js';
import { GND } from '../world/terrain.js';
import { clamp, lerp, smooth } from '../core/util.js';
const { PI, sin, cos, hypot, max, min, abs, random } = Math;

// Ce qui s'en va : le pignon de la vieille église, coupé en trois pour casser en tombant ; le tas
// qu'il devient ; trois pierres
// sauvées de son portail ; et les meubles d'une maison où l'on passe avec une corde.
const forge = (seed, action) => {
  const macon = new Mason(seed);
  macon.f = frame(0, 0, 0);
  action(macon);
  return macon.finish();
};

const profil = (liste) =>
  liste.map(([r, y], i) => {
    const a = liste[max(0, i - 1)];
    const c = liste[min(liste.length - 1, i + 1)];
    const nx = c[1] - a[1];
    const ny = a[0] - c[0];
    const distance = hypot(nx, ny) || 1;
    return [r, y, nx / distance, ny / distance];
  });

/** Le mur : x de son milieu, demi-épaisseur, hauteur où le pied a été mangé, coupes, faîte. */
export const PIGNON = {
  x: -14,
  e: 0.56,
  y0: GND + 1.25,
  coupes: [GND + 1.25, 5.2, 10.6, 15.95],
  haut: 16.5,
};
const demi = (y) => (y < 11.4 ? 9 : 5.6 * (1 - (y - 11.4) / 5.0));

export class Pignon {
  constructor(recit) {
    this.Q = recit;
    const { e, coupes: C, x } = PIGNON;
    const arc = new Arch(0, 0, 5.2, 3.0, 1.001);
    this.p = [0, 1, 2].map((k) => {
      const b = new Mason(641 + k);
      b.f = frame(0, 0, -PI / 2, -C[k]);
      b.wall({
        s0: -5.52,
        s1: 5.52,
        y0: C[k],
        y1: C[k + 1],
        d0: -e,
        d1: e,
        ops: k < 2 ? [arc.hole(0)] : [],
        clip: { s: 0, half: demi },
        t0: 0,
        t1: 1,
        ch: 0.3,
        sl: 0.55,
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
      });
      const g = b.finish();
      const objet = recit.chose(g.done || g.geo, freeStone());
      objet.m.ws.radius += 2;
      return objet;
    });
    // ce qui reste du pied, sous le vide : les deux tiers de l'épaisseur du côté du levant, et le
    // muret qui barrait l'arc
    const macon = new Mason(645);
    macon.f = frame(0, 0, -PI / 2, -GND);
    for (const q of [-1, 1]) {
      macon.wall({
        s0: q < 0 ? -5.52 : 3,
        s1: q < 0 ? -3 : 5.52,
        y0: GND,
        y1: GND + 1.23,
        d0: -e,
        d1: 0.02,
        t0: 0,
        t1: 1,
        ch: 0.3,
        sl: 0.55,
        left: 0,
        right: 0,
        top: 0,
      });
    }

    macon.wall({
      s0: -3,
      s1: 3,
      y0: GND,
      y1: 0,
      d0: -e,
      d1: e,
      t0: 0,
      t1: 1,
      ch: 0.3,
      sl: 0.55,
      left: -1,
      right: -1,
      top: 0,
    });
    const g = macon.finish();
    this.pied = recit.chose(g.done || g.geo, freeStone()).pose(x, GND, 0);
    // quatre étais debout dans la saignée, et la barre qui les tient deux à deux
    this.et = [-4.9, -3.6, 3.6, 4.9].map((z, i) => ({ o: recit.chose('etaiB'), z, a: 0 }));
    this.ba = [-4.25, 4.25].map((z) => ({ o: recit.chose('barreE'), z }));
    this.q = [0, 0, 0];
    this.v = [0, 0, 0];
    this.t = 0;
    this.k = 0;
    this.sol = 0;
    this.tire(0);
    this.place();
  }

  /**
   * Où chaque morceau se trouve : le premier tourne sur son pied, les autres sur l'arête de
   * derrière.
   */
  place() {
    const { x, e, coupes: C } = PIGNON;
    const y0 = PIGNON.y0 - 1.15 * smooth(0.25, 1.2, this.q[0]);
    let px = x - e;
    let py = y0;
    let u = -e;
    for (let k = 0; k < 3; k++) {
      const angle = this.q[k];
      const cosinus = cos(angle);
      const sinus = sin(angle);
      const h = C[k + 1] - C[k];
      const ox = px - cosinus * u;
      const oy = py - sinus * u;
      this.p[k].pose(ox, oy, 0, 0, 0, angle);
      const M = this.p[k].m.ws;
      M.center.set(ox - (sinus * h) / 2, oy + (cosinus * h) / 2, 0);
      px = ox + cosinus * e - sinus * h;
      py = oy + sinus * e + cosinus * h;
      u = e;
      if (k === 2) {
        this.tete = [ox - sinus * h, oy + cosinus * h];
      }
    }
  }

  /** k : de 0 (debout) à 1 (arrachés). */
  tire(k) {
    this.k = k;
    const f = k < 1 ? k * 0.3 : 1;
    for (const { o, z } of this.et) {
      if (k < 1) {
        o.pose(PIGNON.x - 0.34, PIGNON.y0 - 0.012, z, 0, 0, -f);
      } else {
        o.pose(PIGNON.x - 2.9 - abs(z) * 0.16, GND + 0.11, z * 0.94, z * 0.05, 0, -PI / 2);
      }
    }

    const s = 1.14 * sin(f);
    for (const { o, z } of this.ba) {
      if (k < 1) {
        o.pose(PIGNON.x - 0.22 - s, GND + 0.14 + 0.06 * f, z, 0);
      } else {
        o.pose(PIGNON.x - 3.9, GND + 0.1, z * 0.9, 0.12 * Math.sign(z));
      }
    }
  }

  /** Bout de barre où la corde est nouée. */
  noeud(i) {
    const point = this.ba[i].o;
    return [point.x - 0.06, point.y, point.z];
  }

  /** Avance la chute ; rend vrai quand tout est à terre. */
  tombe(dt) {
    this.t += dt;
    const nombre = 3;
    for (let j = 0; j < nombre; j++) {
      const h = dt / nombre;
      const ent = this.q[0] < 0.42;
      for (let k = 0; k < 3; k++) {
        const g = ent ? 0.92 : [1.18, 0.84, 0.6][k];
        this.v[k] += g * sin(max(0.012, this.q[k])) * h;
        this.q[k] = min(PI / 2 + (k ? 0.02 : 0), this.q[k] + this.v[k] * h);
        if (ent) {
          this.q[k] = this.q[0];
          this.v[k] = this.v[0];
        }
      }
    }

    this.place();
    return this.q[0] >= PI / 2 - 0.01;
  }

  montre(v) {
    for (const o of this.p) {
      o.montre(v);
    }
  }

  /** À terre : le mur devient un tas. */
  effondre() {
    this.montre(false);
    for (const { o } of this.et) {
      o.montre(false);
    }

    for (const { o } of this.ba) {
      o.montre(false);
    }

    const g = forge(647, tas);
    this.tas = this.Q.chose(g.geo, freeStone()).pose(0, GND, 0);
    this.tas.type = 'eboulis';
    this.tas.m.ws.center.set(-23, GND, 0);
    return this.tas;
  }
}

/** Moellon jeté de travers, arêtes rongées. */
function moellon(b, x, y, z, hx, hy, hz, action, m = 1.1) {
  const angle = action() * 6.28;
  const p = (action() - 0.5) * m;
  const q = (action() - 0.5) * m;
  const cosinus = cos(angle);
  const sinus = sin(angle);
  const cosinus2 = cos(p);
  const sinus2 = sin(p);
  const cq = cos(q);
  const sq = sin(q);
  const R = ([u, v, t]) => {
    const v1 = v * cosinus2 - t * sinus2;
    const t1 = v * sinus2 + t * cosinus2;
    const u1 = u * cq - v1 * sq;
    const v2 = u * sq + v1 * cq;
    return [cosinus * u1 + sinus * t1, v2, -sinus * u1 + cosinus * t1];
  };

  const J = () => 0.84 + action() * 0.26;
  const S = [-1, 1];
  const table = {};
  for (const i of S) {
    for (const j of S) {
      for (const k of S) {
        table[i + ',' + j + ',' + k] = R([i * hx * J(), j * hy * J(), k * hz * J()]);
      }
    }
  }

  for (const [n, liste, w, h] of [
    [[1, 0, 0], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]], hz, hy],
    [[-1, 0, 0], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]], hz, hy],
    [[0, 1, 0], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], hx, hz],
    [[0, -1, 0], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]], hx, hz],
    [[0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], hx, hy],
    [[0, 0, -1], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]], hx, hy],
  ]) {
    const N = R(n);
    const I = liste.map((element, rang) => {
      const P = table[element.join()];
      const u = rang === 1 || rang === 2 ? 1 : 0;
      const v = rang > 1 ? 1 : 0;
      return b.v(
        x + P[0],
        y + P[1],
        z + P[2],
        ...N,
        u * 2 * w,
        v * 2 * h,
        (1 - u) * 2 * w,
        (1 - v) * 2 * h,
      );
    });
    b.quadI(I[0], I[1], I[2], I[3], 0);
  }
}

/**
 * Le tas, long comme le mur était haut : un lit de gravats, et les pierres dessus. Repère du monde,
 * sol à 0.
 */
function tas(macon) {
  const alea = macon.r;
  const X0 = -14.9;
  const X1 = -31.0;
  const large = (t) => (t < 0.66 ? 5.7 : lerp(5.7, 1.0, (t - 0.66) / 0.34));
  const nx = 26;
  const nz = 18;
  const H = (i, j) => {
    const t = i / nx;
    const v = (j / nz) * 2 - 1;
    const w = large(t) * 1.12;
    const bord = smooth(0, 0.1, t) * smooth(1, 0.9, t) * smooth(1, 0.62, abs(v));
    const q = 0.5 + 0.5 * sin(i * 1.7 + j * 2.3) * cos(i * 0.9 - j * 1.1);
    return [lerp(X0, X1, t), -0.05 + bord * (0.24 + 0.5 * q * (t < 0.2 ? 1.25 : 1)), v * w];
  };

  macon.stone(0, MAT.RUBBLE);
  macon.ao = 118;
  const liste = [];
  for (let i = 0; i <= nx; i++) {
    const liste2 = [];
    for (let j = 0; j <= nz; j++) {
      const p = H(i, j);
      const a = H(min(nx, i + 1), j);
      const c = H(max(0, i - 1), j);
      const d = H(i, min(nz, j + 1));
      const e = H(i, max(0, j - 1));
      const dx = (a[1] - c[1]) / (a[0] - c[0] || -1);
      const dz = (d[1] - e[1]) / (d[2] - e[2] || 1);
      const distance = hypot(dx, 1, dz);
      liste2.push(
        macon.v(p[0], p[1], p[2], -dx / distance, 1 / distance, -dz / distance, 2, 2, 2, 2),
      );
    }

    liste.push(liste2);
  }

  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      macon.quadI(liste[i][j + 1], liste[i][j], liste[i + 1][j], liste[i + 1][j + 1], 0);
    }
  }

  macon.ao = 255;
  for (let i = 0; i < 420; i++) {
    const t = alea() ** 0.92;
    const w = large(t);
    const v = (alea() * 2 - 1) * (alea() < 0.16 ? 1.24 : 1);
    const x = lerp(X0, X1, t) + (alea() - 0.5);
    const z = v * w;
    const gros = alea() < 0.22;
    const s = gros ? 0.24 + alea() * 0.1 : 0.13 + alea() * 0.11;
    const h = H(
      clamp(Math.round(t * nx), 0, nx),
      clamp(Math.round(((v * 0.5) / 1.12 + 0.5) * nz), 0, nz),
    )[1];
    macon.stone(0, MAT.ASHLAR);
    moellon(
      macon,
      x,
      max(s * 0.45, h + s * (0.25 + alea() * 0.55)),
      z,
      s * (1.15 + alea() * 0.75),
      s * (0.52 + alea() * 0.22),
      s * (0.68 + alea() * 0.32),
      alea,
      1.5,
    );
  }
}

const PIERRES = {};
/** Une des trois pierres du vieux portail : vierge, ane, saint. */
export const pierre = (recit, nom) =>
  recit.chose(
    (PIERRES[nom] ||= ((g) => g.done || g.geo)(forge(77, (b) => epave(b, nom)))),
    vieillePierre(),
  );

/** Meubles de la maison d'Ameline, dans le repère de la maison. */
let MEUBLES = null;
export function meubles(Q) {
  const g = (MEUBLES ||= forge(711, (macon) => {
    const B = (a, c, u, v) => beam(macon, a, c, u, v, 1);
    const P = (a, c, r0, r1 = r0, m = WM.OAK, n = 8) => pole(macon, a, c, r0, r1, 1, m, n);
    const tour = (x, z, y, L, m, n = 14, t = 0) => {
      macon.stone(1, m);
      macon.tint = t;
      macon.lathe(x, z, [profil(L.map(([r, h]) => [r, h + y]))], { n, g: 0 });
      macon.tint = 0;
    };

    const alea = macon.r;
    // la table contre le mur du nord : deux planches, deux tréteaux, deux écuelles, une cruche, un
    // pain entamé
    for (const z of [-2.29, -2.02]) {
      B([-1.1, 0.725, z], [0.78, 0.725, z], 0.262, 0.042);
    }

    for (const x of [-0.82, 0.5]) {
      B([x, 0.675, -2.41], [x, 0.675, -1.9], 0.07, 0.06);
      for (const s of [-1, 1]) {
        B([x, 0, -2.155 + s * 0.23], [x, 0.65, -2.155 + s * 0.09], 0.055, 0.055);
      }
    }

    const T = 0.746;
    const ec = (x, z) => {
      tour(x, z, T, [[0.045, 0], [0.062, 0.012], [0.098, 0.052]], WM.OAK, 14, 1);
      tour(x, z, T, [[0.098, 0.052], [0.09, 0.05], [0.055, 0.018]], WM.OAK, 14);
      tour(x, z, T, [[0.08, 0.036], [0.001, 0.036]], WM.HIDE, 14);
    };

    ec(-0.42, -2.02);
    ec(0.24, -2.05);
    for (const [x, z, angle] of [[-0.42, -1.99, 0.3], [0.24, -2.02, -0.5]]) {
      P(
        [x, T + 0.045, z],
        [x + sin(angle) * 0.16, T + 0.085, z + cos(angle) * 0.1],
        0.006,
        0.005,
        WM.OAK,
        5,
      );
    }

    tour(
      -0.12,
      -2.27,
      T,
      [[0.05, 0], [0.085, 0.03], [0.1, 0.11], [0.072, 0.19], [0.045, 0.225], [0.056, 0.262]],
      WM.HIDE,
    );
    tour(-0.12, -2.27, T, [[0.056, 0.262], [0.046, 0.255], [0.04, 0.2]], WM.HIDE);
    P([-0.12 + 0.085, T + 0.2, -2.27], [-0.12 + 0.13, T + 0.13, -2.27], 0.011, 0.011, WM.HIDE, 6);
    P([-0.12 + 0.13, T + 0.13, -2.27], [-0.12 + 0.095, T + 0.06, -2.27], 0.011, 0.011, WM.HIDE, 6);
    macon.stone(1, WM.HIDE);
    macon.lathe(
      0.6,
      -2.17,
      [
        profil([
          [0.02, T], [0.125, T + 0.012], [0.138, T + 0.045], [0.105, T + 0.085], [0.001, T + 0.098],
        ]),
      ],
      { n: 14, g: 0 },
    );
    // le lit clos par trois planches, au coin du sud et du couchant
    for (const x of [-2.36, -0.42]) {
      B([x, 0.28, 1.52], [x, 0.28, 2.46], 0.09, 0.24);
      for (const z of [1.54, 2.44]) {
        B([x, 0, z], [x, x < -1 ? 0.98 : 0.56, z], 0.075, 0.075);
      }
    }

    for (const z of [1.52, 2.46]) {
      B([-2.36, 0.3, z], [-0.42, 0.3, z], 0.045, 0.2);
    }

    B([-2.36, 0.8, 1.54], [-2.36, 0.8, 2.44], 0.045, 0.24);
    macon.stone(1, WM.HAY);
    macon.box(-2.31, -0.47, 0.24, 0.43, 1.555, 2.425, [0, 0, -1, 0, 0, 0]);
    macon.stone(1, 14);
    macon.tint = 2;
    const nx = 14;
    const nz = 7;
    const liste = [];
    for (let i = 0; i <= nx; i++) {
      for (let j = 0; j <= nz; j++) {
        const u = i / nx;
        const v = j / nz;
        const e = v < 0.09 ? 1 : 0;
        const y = 0.455 + 0.03 * sin(u * 7 + v * 3) * sin(v * PI) + 0.05 * sin(v * PI) - 0.2 * e;
        liste.push(
          macon.v(
            lerp(-1.82, -0.45, u),
            y,
            lerp(1.5, 2.44, v),
            0.12 * cos(u * 7),
            e ? 0.2 : 1,
            e ? -1 : 0.05,
            u * 1.4,
            v,
            2,
            2,
          ),
        );
      }
    }

    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < nz; j++) {
        const o = i * (nz + 1) + j;
        macon.quadI(liste[o + 1], liste[o + nz + 2], liste[o + nz + 1], liste[o], 0);
      }
    }

    macon.tint = 0;
    macon.stone(1, WM.CLOTH);
    macon.lathe(
      -2.08,
      1.99,
      [profil([ [0.02, 0.43], [0.17, 0.455], [0.2, 0.5], [0.13, 0.555], [0.001, 0.57], ])],
      { n: 14, g: 0 },
    );
    // le coffre, l'étagère et ses pots, l'escabeau, la quenouille
    for (let i = 0; i < 3; i++) {
      B([2.2, 0.06 + i * 0.15, 1.3], [2.2, 0.06 + i * 0.15, 2.3], 0.42, 0.142);
    }

    B([2.19, 0.485, 1.27], [2.19, 0.485, 2.33], 0.46, 0.04);
    for (const z of [1.45, 2.15]) {
      macon.stone(1, WM.IRON);
      macon.box(1.976, 1.988, 0.05, 0.5, z - 0.02, z + 0.02, [0, 0, 0, 0, 0, 0]);
    }

    B([2.28, 1.42, 1.18], [2.28, 1.42, 2.42], 0.24, 0.032);
    for (const z of [1.32, 2.26]) {
      B([2.36, 1.2, z], [2.24, 1.4, z], 0.035, 0.035);
    }

    tour(2.28, 1.36, 1.437, [[0.045, 0], [0.07, 0.05], [0.066, 0.12], [0.045, 0.15]], WM.HIDE);
    tour(2.28, 1.62, 1.437, [[0.06, 0], [0.085, 0.06], [0.07, 0.13], [0.05, 0.15]], WM.WICKER);
    tour(2.28, 2.1, 1.437, [[0.05, 0], [0.052, 0.09]], WM.OAK, 12, 1);
    tour(2.28, 1.86, 1.437, [[0.055, 0], [0.075, 0.035], [0.05, 0.085]], WM.HIDE);
    tour(
      0.46,
      0.98,
      0,
      [[0.001, 0.405], [0.165, 0.405], [0.17, 0.385], [0.165, 0.362], [0.001, 0.362]],
      WM.OAK,
      14,
    );
    for (let i = 0; i < 3; i++) {
      const angle = i * 2.094 + 0.4;
      P(
        [0.46 + cos(angle) * 0.17, 0, 0.98 + sin(angle) * 0.17],
        [0.46 + cos(angle) * 0.09, 0.37, 0.98 + sin(angle) * 0.09],
        0.02,
        0.017,
        WM.OAK,
        6,
      );
    }

    P([-0.36, 0.0, 2.32], [-0.3, 1.46, 2.47], 0.01, 0.01, WM.OAK, 6);
    tour(-0.306, 2.462, 0, [[0.012, 1.2], [0.055, 1.27], [0.06, 1.36], [0.02, 1.47]], WM.CLOTH, 10);
    // le balai de genêt derrière la porte, l'ail et les oignons à la poutre
    P([-2.33, 0.3, -0.18], [-2.4, 1.48, -0.06], 0.013, 0.012, WM.OAK, 6);
    for (let i = 0; i < 26; i++) {
      const angle = alea() * 6.28;
      const q = alea() * 0.085;
      P(
        [-2.33 + cos(angle) * 0.022, 0.36, -0.18 + sin(angle) * 0.022],
        [-2.31 + cos(angle) * q, 0.02, -0.19 + sin(angle) * q * 1.4],
        0.0035,
        0.002,
        WM.WICKER,
        4,
      );
    }

    for (const [z, nombre, m] of [[0.62, 8, WM.HIDE], [0.98, 7, WM.CLOTH], [1.9, 6, WM.HIDE]]) {
      P([-1.02, 2.06, z], [-1.02, 2.06 - nombre * 0.062, z], 0.008, 0.008, WM.HAY, 5);
      for (let i = 0; i < nombre; i++) {
        const angle = i * 2.4;
        tour(
          -1.02 + cos(angle) * 0.042,
          z + sin(angle) * 0.042,
          1.99 - i * 0.06,
          [[0.003, -0.03], [0.034, -0.012], [0.036, 0.01], [0.014, 0.032], [0.003, 0.05]],
          m,
          8,
        );
      }
    }

    // l'âtre : la crémaillère et son pot
    P([1.3, 2.14, 1.02], [1.3, 1.1, 1.02], 0.009, 0.009, WM.IRON, 5);
    for (let i = 0; i < 9; i++) {
      P([1.285, 1.16 + i * 0.1, 1.02], [1.318, 1.16 + i * 0.1, 1.02], 0.012, 0.012, WM.IRON, 5);
    }

    for (const s of [-1, 1]) {
      P([1.3 + s * 0.155, 0.8, 1.02], [1.3, 1.11, 1.02], 0.006, 0.006, WM.IRON, 5);
    }

    tour(
      1.3,
      1.02,
      0.5,
      [[0.001, 0], [0.11, 0.012], [0.175, 0.1], [0.172, 0.19], [0.15, 0.262], [0.165, 0.305]],
      WM.IRON,
      16,
    );
    tour(1.3, 1.02, 0.5, [[0.165, 0.305], [0.148, 0.295], [0.15, 0.2]], WM.IRON, 16);
    tour(1.3, 1.02, 0.5, [[0.15, 0.232], [0.001, 0.236]], WM.HIDE, 16);
    // le poteau du milieu, et la taille d'un enfant, d'année en année
    B([-0.18, 0, 0.3], [-0.18, 2.06, 0.3], 0.17, 0.17);
    B([-0.18, 2.24, 0.3], [-0.18, 4.66, 0.05], 0.15, 0.15);
    for (const [y, l] of [
      [0.93, 0.07], [1.06, 0.058], [1.17, 0.066], [1.245, 0.06], [1.4, 0.072], [1.53, 0.062],
      [1.625, 0.068], [1.665, 0.06],
    ]) {
      macon.stone(1, 11);
      macon.box(
        -0.18 - l * 0.72,
        -0.18 + l * 0.6,
        y - 0.0045,
        y + 0.0045,
        0.2125,
        0.216,
        [0, 0, 0, 0, 0, 0],
      );
    }
  }).geo);
  const objet = Q.chose(g);
  objet.pose(CHAUMIERE.x, GND + 0.06, CHAUMIERE.z, 0);
  objet.m.ws.radius += 0.5;
  objet.murs = true;
  return objet;
}

/**
 * Une goutte qui tombe du chaume dans un seau : elle grossit, lâche, sonne. ou : [x, y du chaume,
 * z, y de l'eau].
 */
export function goutte(Q, [x, y1, z, y0]) {
  const objet = Q.chose('larme');
  let t = random();
  objet.montre(false);
  return Q.chaque((dt) => {
    const a = t;
    t += dt;
    const T = 1.55;
    const racine = Math.sqrt((2 * (y1 - y0)) / 9.81);
    if (t < T) {
      objet.montre(t > T - 0.5);
      objet.pose(x, y1 - 0.012 * clamp((t - T + 0.5) / 0.5), z);
    } else if (t < T + racine) {
      const d = t - T;
      objet.montre(true).pose(x, y1 - 0.012 - 4.905 * d * d, z);
    } else {
      if (a < T + racine) {
        Q.jeu.son('goutte');
        Q.monde.fx.goutte?.(x, y0, z);
      }

      t = 0;
      objet.montre(false);
    }
  });
}
