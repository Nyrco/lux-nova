import { Mason, frame, MAT } from './builder.js';
import { M, W, R2, HEMI } from './cathedral.js';
import { TW } from './west.js';
import { beam, RM } from './roof.js';
import { base, capital, shaft, strip } from './shapes.js';
import { assise, pose } from './statuaire.js';
import { lerp, rng } from '../core/util.js';
const { PI, cos, sin, round, max, hypot } = Math;

// Sol, autel, mobilier liturgique.
/**
 * Outils de l'orfèvre : plaque, pièce tournée, disque, figure d'orfèvrerie en demi-relief tournée
 * vers -x (h : hauteur).
 */
function orfevre(macon) {
  const bx = (x0, x1, y0, y1, z0, z1, m, t) => {
    macon.stone(t, m, [x0, y1, z0]);
    macon.box(x0, x1, y0, y1, z0, z1, [0, 0, 0, 0, 0, 0]);
  };

  const rond = (x, z, pts, m, t, n = 8, lobe = null) => {
    macon.stone(t, m);
    macon.lathe(x, z, [strip(pts)], { n, g: 0, lobe });
  };

  const disque = (x, yc, z, rayon, m, t, nombre = 12) => {
    macon.stone(t, m);
    for (let i = 0; i < nombre; i++) {
      const angle = (i / nombre) * 2 * PI;
      const c = ((i + 1) / nombre) * 2 * PI;
      const p = [x, yc + rayon * sin(angle), z + rayon * cos(angle)];
      const q = [x, yc + rayon * sin(c), z + rayon * cos(c)];
      macon.quad(x - 0.006, yc, z, ...q, ...p, ...p, -1, 0, 0, 0);
    }
  };

  const figure = (x, z, y0, h, t) => {
    const k = h / 0.5;
    rond(
      x,
      z,
      [
        [0.08, 0], [0.07, 0.1], [0.071, 0.24], [0.09, 0.33], [0.07, 0.385], [0.031, 0.41],
        [0.031, 0.425],
      ].map((p) => [p[0] * k, y0 + p[1] * k]),
      RM.GOLD,
      t,
      10,
      (angle, v, p) => 0.05 * p[0] * cos(angle * 5),
    );
    rond(
      x,
      z,
      [
        [0.001, 0.415], [0.036, 0.44], [0.043, 0.475], [0.033, 0.515], [0.001, 0.535],
      ].map((p) => [p[0] * k, y0 + p[1] * k]),
      RM.GOLD,
      t + 0.02,
      7,
    );
    disque(x + 0.05 * k, y0 + 0.478 * k, z, 0.08 * k, RM.GOLD, t + 0.03);
  };

  return { bx, rond, disque, figure };
}

export const Floor = {
  /** Emmarchement : n degrés descendant vers -z, du sol intérieur au parvis. */
  steps(longueur, nombre, g) {
    const macon = new Mason(541);
    const h = -g / nombre;
    const tr = 0.38;
    for (let i = 0; i < nombre; i++) {
      const y1 = -i * h;
      const z0 = -(i + 1) * tr;
      const w = longueur / 2 + i * 0.1;
      const m = Math.round(longueur / 1.3);
      for (let k = 0; k < m; k++) {
        macon.stone(
          nombre - i + (k / m) * 0.8,
          MAT.PAVE,
          k % 3 ? null : [lerp(-w, w, (k + 0.5) / m), y1, z0],
        );
        macon.box(
          lerp(-w, w, k / m),
          lerp(-w, w, (k + 1) / m),
          y1 - h - 0.05,
          y1,
          z0,
          i === 0 ? 1.2 : z0 + tr + 0.04,
          [k ? 2 : 0, k < m - 1 ? 2 : 0, -1, 0, 0, 2],
        );
      }
    }

    return macon;
  },
  /** Dallage rectangulaire, posé en diagonale ou en damier. */
  slabs(x0, x1, z0, z1, { y = 0, s = 0.62, seed = 501, diag = false } = {}) {
    const macon = new Mason(seed);
    macon.f = frame(0, 0, 0);
    const nombre = max(1, round((x1 - x0) / s));
    const m = max(1, round((z1 - z0) / s));
    for (let i = 0; i < nombre; i++) {
      for (let j = 0; j < m; j++) {
        macon.stone(
          ((i + (j / m) * 0.9) / nombre) * 10,
          MAT.PAVE,
          (i + j) % 3 ? null : [lerp(x0, x1, i / nombre), y, lerp(z0, z1, j / m)],
        );
        const a = lerp(x0, x1, i / nombre);
        const c = lerp(x0, x1, (i + 1) / nombre);
        const d = lerp(z0, z1, j / m);
        const e = lerp(z0, z1, (j + 1) / m);
        macon.quad(a, y, e, c, y, e, c, y, d, a, y, d, 0, 1, 0, 0);
      }
    }

    return macon;
  },
  /** Dallage du rond-point et du déambulatoire. */
  ambulatory(dims, { seed = 503 } = {}) {
    const macon = new Mason(seed);
    macon.f = frame(0, 0, 0);
    const liste = [0, 1.1, 2.2, 3.3, 4.4, 5.5, 6.6, 7.7, 8.8, 9.9, 11, 12.3];
    for (let k = 0; k < liste.length - 1; k++) {
      const rayon0 = liste[k];
      const rayon1 = liste[k + 1];
      const nombre = max(4, round((((rayon0 + rayon1) / 2) * PI) / 0.9));
      for (let i = 0; i < nombre; i++) {
        const angle = -PI / 2 + (i / nombre) * PI;
        const c = -PI / 2 + ((i + 1) / nombre) * PI;
        macon.stone(
          liste.length - 2 - k + (i / nombre) * 0.9,
          MAT.PAVE,
          i % 3 ? null : [rayon1 * cos(angle), 0, rayon1 * sin(angle)],
        );
        macon.quad(
          rayon0 * cos(c),
          0,
          rayon0 * sin(c),
          rayon1 * cos(c),
          0,
          rayon1 * sin(c),
          rayon1 * cos(angle),
          0,
          rayon1 * sin(angle),
          rayon0 * cos(angle) + 0.001,
          0,
          rayon0 * sin(angle),
          0,
          1,
          0,
          0,
        );
      }
    }

    for (const angle of HEMI.bays) {
      const cosinus = cos(angle);
      const sinus = sin(angle);
      const hw = (u) =>
        u * 3.7 < 0.9 ? 2.45 : Math.sqrt(max(0.05, 2.75 * 2.75 - (u * 3.7 - 0.85) ** 2));
      for (let i = 0; i < 5; i++) {
        for (let j = 0; j < 5; j++) {
          macon.stone(1 + i * 0.1, MAT.PAVE);
          const P = (u, v) => {
            u *= 0.97;
            const h = hw(u) * (v * 2 - 1);
            return [
              (dims.oR - 0.5 + u * 3.7) * cosinus - h * sinus,
              (dims.oR - 0.5 + u * 3.7) * sinus + h * cosinus,
            ];
          };

          const p = P(i / 5, j / 5);
          const q = P((i + 1) / 5, j / 5);
          const r = P((i + 1) / 5, (j + 1) / 5);
          const t = P(i / 5, (j + 1) / 5);
          macon.quad(
            p[0],
            0.003,
            p[1],
            q[0],
            0.003,
            q[1],
            r[0],
            0.003,
            r[1],
            t[0],
            0.003,
            t[1],
            0,
            1,
            0,
            0,
          );
        }
      }
    }

    return macon;
  },
  /**
   * Maître-autel sur ses degrés, retable d'orfèvrerie, ciborium. Origine au centre de l'autel, -x
   * vers la nef.
   */
  altar(D, { seed = 505 } = {}) {
    const macon = new Mason(seed);
    macon.f = frame(0, 0, 0);
    const liste = [[3.4, 3.6], [2.7, 3.0], [2.0, 2.4]];
    liste.forEach(([hx, hz], i) => {
      const nombre = 6;
      for (let k = 0; k < nombre; k++) {
        macon.stone(i + k * 0.1, MAT.PAVE, [-hx, i * 0.16, 0]);
        macon.box(
          lerp(-hx, hx, k / nombre),
          lerp(-hx, hx, (k + 1) / nombre),
          i * 0.16,
          (i + 1) * 0.16,
          -hz,
          hz,
          [k ? -1 : 0, k === nombre - 1 ? 0 : -1, -1, 0, 0, 0],
        );
      }
    });
    const y = 0.48;
    macon.stone(3.4, MAT.ASHLAR);
    macon.box(-0.55, 0.55, y, y + 0.82, -1.45, 1.45, [0, 0, -1, -1, 0, 0]);
    macon.stone(3.8, MAT.ASHLAR, [0, y + 1, 0]);
    macon.box(-0.68, 0.68, y + 0.82, y + 0.98, -1.6, 1.6, [0, 0, 0, 0, 0, 0]);
    for (let i = 0; i < 5; i++) {
      const z = -1.2 + i * 0.6;
      base(macon, -0.6, z, 0.05, y, 0.12, { t: 3.5, n: 8, plinth: 0 });
      shaft(macon, -0.6, z, 0.05, y + 0.12, y + 0.66, { t0: 3.5, t1: 3.6, n: 8 });
      capital(macon, -0.6, z, 0.05, y + 0.66, 0.16, { t: 3.7, n: 8, leaves: 4 });
    }

    return macon;
  },
  altarGold({ seed = 507 } = {}) {
    const macon = new Mason(seed);
    macon.f = frame(0, 0, 0);
    const y = 1.46;
    const CUT = 15;
    const { bx, rond, disque, figure } = orfevre(macon);
    const croix = (x, yc, z, R, t) => {
      macon.stone(t, RM.GOLD);
      for (let i = 0; i < 4; i++) {
        const angle = (i * PI) / 2;
        const cosinus = cos(angle);
        const sinus = sin(angle);
        const L = i === 3 ? R * 1.25 : R;
        const p = (u, v) => [yc + sinus * u + cosinus * v, z + cosinus * u - sinus * v];
        const e = [p(0, -0.022), p(L, -0.062), p(L, 0.062), p(0, 0.022)];
        for (const d of [-0.014, 0.014]) {
          const o = d < 0 ? e : [...e].reverse();
          macon.quad(
            x + d,
            ...o[0],
            x + d,
            ...o[1],
            x + d,
            ...o[2],
            x + d,
            ...o[3],
            Math.sign(d),
            0,
            0,
            0,
          );
        }

        for (const [m, n] of [[0, 1], [1, 2], [2, 3]]) {
          macon.quad(
            x - 0.014,
            ...e[m],
            x + 0.014,
            ...e[m],
            x + 0.014,
            ...e[n],
            x - 0.014,
            ...e[n],
            0,
            sinus,
            cosinus,
            0,
          );
        }
      }

      disque(x - 0.018, yc, z, 0.052, RM.BRONZE, t + 0.02, 10);
    };

    // nappe de lin, retombant devant et sur les côtés
    bx(-0.7, 0.7, y, y + 0.025, -1.62, 1.62, RM.WHITE, 0);
    bx(-0.705, -0.69, y - 0.3, y + 0.02, -1.62, 1.62, RM.WHITE, 0.1);
    for (const s of [-1, 1]) {
      bx(-0.7, 0.7, y - 0.7, y + 0.02, s * 1.63 - 0.008, s * 1.63 + 0.008, RM.WHITE, 0.1);
    }

    // retable bas d'orfèvrerie : le Christ en gloire au milieu, six apôtres sous leurs arcs
    bx(0.42, 0.5, y + 0.02, y + 0.7, -1.2, 1.2, RM.GOLD, 1);
    bx(0.42, 0.5, y + 0.7, y + 0.96, -0.25, 0.25, RM.GOLD, 1.05);
    bx(0.3, 0.52, y + 0.025, y + 0.065, -1.22, 1.22, RM.GOLD, 1.1);
    bx(0.36, 0.52, y + 0.68, y + 0.72, -1.22, 1.22, RM.GOLD, 1.1);
    bx(0.36, 0.52, y + 0.94, y + 0.98, -0.28, 0.28, RM.GOLD, 1.12);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const z = s * (0.28 + i * 0.29);
        rond(
          0.37,
          z,
          [[0.022, y + 0.065], [0.013, y + 0.09], [0.013, y + 0.43], [0.024, y + 0.46]],
          RM.GOLD,
          1.2,
          6,
        );
      }

      for (let i = 0; i < 3; i++) {
        const z = s * (0.425 + i * 0.29);
        figure(0.385, z, y + 0.07, 0.44, 1.3 + i * 0.05);
        for (let k = 0; k < 6; k++) {
          const angle = (k / 6) * PI;
          const c = ((k + 1) / 6) * PI;
          beam(
            macon,
            [0.37, y + 0.46 + 0.145 * sin(angle), z + 0.145 * cos(angle)],
            [0.37, y + 0.46 + 0.145 * sin(c), z + 0.145 * cos(c)],
            0.035,
            0.026,
            1.25,
            RM.GOLD,
          );
        }
      }
    }

    figure(0.375, 0, y + 0.16, 0.6, 1.5);
    for (let k = 0; k < 14; k++) {
      const m = (angle) => [
        0.385, y + 0.5 + 0.4 * sin(angle), 0.205 * cos(angle) * (1 - 0.12 * Math.abs(sin(angle))),
      ];
      const a = (k / 14) * 2 * PI;
      const c = ((k + 1) / 14) * 2 * PI;
      beam(macon, m(a), m(c), 0.03, 0.026, 1.55, RM.GOLD);
    }

    croix(0.46, y + 1.33, 0, 0.24, 1.8);
    // deux chandeliers sur l'autel, quatre au sol
    const cire = (x, z, y0, y1, r, t) =>
      rond(x, z, [[r, y0], [r * 0.96, y1 - 0.01], [0.001, y1]], RM.WHITE, t, 8);
    for (const s of [-1, 1]) {
      rond(
        -0.2,
        s * 1.12,
        [
          [0.13, y + 0.025], [0.12, y + 0.05], [0.045, y + 0.11], [0.026, y + 0.16],
          [0.026, y + 0.24], [0.046, y + 0.28], [0.026, y + 0.32], [0.024, y + 0.48],
          [0.075, y + 0.53], [0.078, y + 0.55], [0.001, y + 0.55],
        ],
        RM.GOLD,
        2.4,
        12,
      );
      cire(-0.2, s * 1.12, y + 0.54, y + 0.92, 0.021, 2.5);
      for (const [x, z] of [[-3.7, 2.2], [-6, 2.6]]) {
        rond(
          x,
          s * z,
          [
            [0.23, 0], [0.21, 0.035], [0.07, 0.12], [0.028, 0.2], [0.024, 0.56], [0.052, 0.62],
            [0.024, 0.68], [0.022, 1.04], [0.048, 1.09], [0.022, 1.14], [0.022, 1.28], [0.12, 1.35],
            [0.125, 1.375], [0.001, 1.375],
          ],
          RM.BRONZE,
          2.6,
          12,
        );
        cire(x, s * z, 1.36, 1.72, 0.033, 2.7);
      }
    }

    // derrière l'autel, la châsse des reliques sur ses colonnettes
    for (const x of [1.02, 1.5]) {
      for (const s of [-1, 1]) {
        rond(
          x,
          s * 0.62,
          [[0.1, 0.48], [0.1, 0.56], [0.058, 0.62], [0.055, 1.86], [0.1, 2.02], [0.11, 2.08]],
          CUT,
          1.2,
          10,
        );
      }
    }

    bx(0.9, 1.62, 2.08, 2.17, -0.78, 0.78, CUT, 1.4);
    bx(1.06, 1.46, 2.17, 2.62, -0.62, 0.62, RM.GOLD, 2);
    bx(1.02, 1.5, 2.17, 2.22, -0.66, 0.66, RM.GOLD, 2);
    bx(1.02, 1.5, 2.59, 2.64, -0.66, 0.66, RM.GOLD, 2.05);
    macon.stone(2.1, RM.GOLD);
    for (const s of [-1, 1]) {
      const o = s < 0 ? [[-0.64], [0.64]] : [[0.64], [-0.64]];
      macon.quad(
        1.26 + s * 0.23,
        2.64,
        o[0][0],
        1.26 + s * 0.23,
        2.64,
        o[1][0],
        1.26,
        2.96,
        o[1][0],
        1.26,
        2.96,
        o[0][0],
        s * 0.8,
        0.6,
        0,
        0,
      );
      macon.quad(
        1.03,
        2.64,
        s * 0.637,
        1.49,
        2.64,
        s * 0.637,
        1.26,
        2.957,
        s * 0.637,
        1.26,
        2.957,
        s * 0.637,
        0,
        0,
        s,
        0,
      );
    }

    beam(macon, [1.26, 2.97, -0.66], [1.26, 2.97, 0.66], 0.03, 0.04, 2.2, RM.GOLD);
    for (const z of [-0.62, 0, 0.62]) {
      rond(
        1.26,
        z,
        [[0.001, 2.97], [0.022, 2.99], [0.042, 3.04], [0.022, 3.09], [0.001, 3.11]],
        RM.GOLD,
        2.3,
        8,
      );
    }

    for (let i = 0; i < 5; i++) {
      figure(1.045, -0.46 + i * 0.23, 2.225, 0.34, 2.4 + i * 0.02);
    }

    return macon;
  },
  /**
   * Autel d'une chapelle rayonnante : un degré, un massif maçonné, une table chanfreinée. Repère de
   * la chapelle : -z vers le mur du fond.
   */
  chapelAltar({ seed = 513 } = {}) {
    const macon = new Mason(seed);
    macon.f = frame(0, 0, 0);
    const h = (k) => (k ? 2 : 0);
    for (let k = 0; k < 4; k++) {
      macon.stone(k * 0.1, MAT.PAVE, [0, 0.16, -1.2]);
      macon.box(lerp(-1.15, 1.15, k / 4), lerp(-1.15, 1.15, (k + 1) / 4), 0, 0.16, -2.62, -1.15, [
        h(k), h(k < 3), -1, 0, 0, 0,
      ]);
    }

    for (let r = 0; r < 2; r++) {
      const nombre = 3 - r;
      for (let k = 0; k < nombre; k++) {
        macon.stone(0.5 + r * 0.3 + k * 0.08, MAT.ASHLAR, [0, 1, -1.9]);
        macon.box(
          lerp(-0.74, 0.74, k / nombre),
          lerp(-0.74, 0.74, (k + 1) / nombre),
          0.16 + r * 0.42,
          0.58 + r * 0.42,
          -2.42,
          -1.82,
          [h(k), h(k < nombre - 1), -1, -1, 0, 0],
        );
      }
    }

    macon.stone(1.2, MAT.ASHLAR, [0, 1.1, -1.8]);
    const c = [[-0.74, -1.82], [0.74, -1.82], [0.74, -2.42], [-0.74, -2.42]];
    const g = [[-0.84, -1.72], [0.84, -1.72], [0.84, -2.52], [-0.84, -2.52]];
    const N = [[0, 1], [1, 0], [0, -1], [-1, 0]];
    for (let i = 0; i < 4; i++) {
      const p = c[i];
      const q = c[(i + 1) % 4];
      const u = g[i];
      const v = g[(i + 1) % 4];
      macon.quad(
        p[0],
        1,
        p[1],
        q[0],
        1,
        q[1],
        v[0],
        1.06,
        v[1],
        u[0],
        1.06,
        u[1],
        N[i][0] * 0.5,
        -0.85,
        N[i][1] * 0.5,
        0,
      );
    }

    macon.box(-0.84, 0.84, 1.06, 1.16, -2.52, -1.72, [0, 0, -1, 0, 0, 0]);
    return macon;
  },
  /**
   * Parure d'un autel de chapelle : soie bordée d'orfroi, nappe de lin, deux chandeliers, puis une
   * croix ou une châsse d'émail.
   */
  chapelOr(genre, { seed = 515 } = {}) {
    const macon = new Mason(seed);
    macon.f = frame(0, 0, 0);
    const y = 1.16;
    const SOIE = 14;
    const { bx, rond } = orfevre(macon);
    macon.tint = genre === 'chasse' ? 2 : genre === 'vierge' ? 3 : 4;
    bx(-0.71, 0.71, 0.18, 0.99, -1.812, -1.795, SOIE, 0.1);
    macon.tint = 0;
    bx(-0.72, 0.72, 0.86, 0.985, -1.8, -1.788, RM.GOLD, 0.15);
    for (const x of [-0.36, 0.36]) {
      bx(x - 0.022, x + 0.022, 0.18, 0.87, -1.8, -1.789, RM.GOLD, 0.15);
    }

    bx(-0.86, 0.86, y, y + 0.012, -2.53, -1.7, RM.WHITE, 0.3);
    bx(-0.86, 0.86, y - 0.15, y + 0.01, -1.712, -1.698, RM.WHITE, 0.3);
    for (const s of [-1, 1]) {
      bx(s * 0.855 - 0.007, s * 0.855 + 0.007, y - 0.52, y + 0.01, -2.5, -1.72, RM.WHITE, 0.3);
    }

    for (const s of [-1, 1]) {
      const o = y + 0.012;
      rond(
        s * 0.62,
        -2.12,
        [
          [0.085, o], [0.08, o + 0.02], [0.03, o + 0.06], [0.016, o + 0.1], [0.016, o + 0.15],
          [0.032, o + 0.18], [0.016, o + 0.21], [0.015, o + 0.29], [0.052, o + 0.325],
          [0.054, o + 0.34], [0.001, o + 0.34],
        ],
        RM.BRONZE,
        0.5,
        12,
      );
      rond(
        s * 0.62,
        -2.12,
        [[0.0155, o + 0.335], [0.015, o + 0.605], [0.001, o + 0.615]],
        RM.WHITE,
        0.6,
        8,
      );
    }

    const z = -2.3;
    const o = y + 0.012;
    if (genre === 'croix') {
      // croix de laiton doré, bras évasés, sur son pied
      rond(
        0,
        z,
        [
          [0.1, o], [0.095, o + 0.02], [0.035, o + 0.05], [0.018, o + 0.09], [0.03, o + 0.125],
          [0.014, o + 0.15], [0.014, o + 0.2],
        ],
        RM.GOLD,
        0.7,
        12,
      );
      const c = o + 0.52;
      const F = [[0, -1, 0.32], [0, 1, 0.24], [-1, 0, 0.2], [1, 0, 0.2]];
      macon.stone(0.75, RM.GOLD);
      for (const [u, v, l] of F) {
        const P = (k, w) => [u * k - v * w, c + v * k + u * w];
        const e = [P(0, -0.017), P(l, -0.04), P(l, 0.04), P(0, 0.017)];
        for (const s of [-1, 1]) {
          const q = s > 0 ? e : [...e].reverse();
          macon.quad(
            ...q[0],
            z + s * 0.009,
            ...q[1],
            z + s * 0.009,
            ...q[2],
            z + s * 0.009,
            ...q[3],
            z + s * 0.009,
            0,
            0,
            s,
            0,
          );
        }

        for (const [m, n, t] of [[0, 1, -1], [1, 2, 0], [2, 3, 1]]) {
          macon.quad(
            ...e[m],
            z - 0.009,
            ...e[m],
            z + 0.009,
            ...e[n],
            z + 0.009,
            ...e[n],
            z - 0.009,
            t ? -v * t : u,
            t ? u * t : v,
            0,
            0,
          );
        }
      }

      macon.stone(0.8, RM.BRONZE);
      for (let i = 0; i < 12; i++) {
        const angle = (i / 6) * PI;
        const d = ((i + 1) / 6) * PI;
        macon.quad(
          0,
          c,
          z + 0.018,
          0.046 * cos(angle),
          c + 0.046 * sin(angle),
          z + 0.011,
          0.046 * cos(d),
          c + 0.046 * sin(d),
          z + 0.011,
          0,
          c,
          z + 0.018,
          0,
          0,
          1,
          0,
        );
      }
    } else if (genre === 'chasse') {
      // châsse en forme de maison : âme de bois, plaques de cuivre émaillé, crête à trois boutons
      const X = 0.25;
      const Z = 0.095;
      const y0 = o + 0.05;
      const y1 = o + 0.27;
      const yt = o + 0.42;
      for (const s of [-1, 1]) {
        for (const q of [-1, 1]) {
          bx(
            s * (X - 0.018) - 0.018,
            s * (X - 0.018) + 0.018,
            o,
            y0 + 0.01,
            z + q * (Z - 0.018) - 0.018,
            z + q * (Z - 0.018) + 0.018,
            RM.GOLD,
            0.7,
          );
        }
      }

      macon.tint = 1;
      bx(-X, X, y0, y1, z - Z, z + Z, SOIE, 0.75);
      macon.stone(0.78, SOIE);
      for (const s of [-1, 1]) {
        const e = [[-X, y1, z + s * Z], [X, y1, z + s * Z], [X, yt, z], [-X, yt, z]];
        const q = s > 0 ? e : [e[1], e[0], e[3], e[2]];
        macon.quad(...q[0], ...q[1], ...q[2], ...q[3], 0, Z, s * (yt - y1), 0);
        macon.quad(
          s * X,
          y1,
          z + s * Z,
          s * X,
          y1,
          z - s * Z,
          s * X,
          yt,
          z,
          s * X,
          yt,
          z,
          s,
          0,
          0,
          0,
        );
      }

      macon.tint = 0;
      for (const s of [-1, 1]) {
        for (const h of [y0 + 0.008, y1 - 0.004]) {
          beam(
            macon,
            [-X, h, z + s * (Z + 0.002)],
            [X, h, z + s * (Z + 0.002)],
            0.01,
            0.016,
            0.82,
            RM.GOLD,
          );
        }

        for (const x of [-X, -X / 3, X / 3, X]) {
          beam(
            macon,
            [x, y0, z + s * (Z + 0.002)],
            [x, y1, z + s * (Z + 0.002)],
            0.014,
            0.01,
            0.83,
            RM.GOLD,
          );
        }

        for (const x of [-X, X]) {
          beam(macon, [x, y1, z + s * Z], [x, yt, z], 0.012, 0.012, 0.83, RM.GOLD);
        }

        for (let i = 0; i < 3; i++) {
          const x = ((i - 1) * X * 2) / 3;
          rond(
            x,
            z + s * (Z + 0.004),
            [
              [0.026, y0 + 0.02], [0.021, y0 + 0.07], [0.027, y0 + 0.115], [0.01, y0 + 0.13],
              [0.018, y0 + 0.15], [0.001, y0 + 0.172],
            ],
            RM.GOLD,
            0.85,
            8,
          );
        }
      }

      beam(
        macon,
        [-X - 0.01, yt + 0.006, z],
        [X + 0.01, yt + 0.006, z],
        0.014,
        0.022,
        0.88,
        RM.GOLD,
      );
      for (const x of [-X * 0.8, 0, X * 0.8]) {
        rond(
          x,
          z,
          [
            [0.001, yt + 0.012], [0.01, yt + 0.018], [0.019, yt + 0.038], [0.01, yt + 0.058],
            [0.001, yt + 0.064],
          ],
          RM.GOLD,
          0.9,
          8,
        );
      }
    }

    return macon;
  },
  /**
   * Vierge en majesté, bois peint : l'Enfant sur les genoux, au-dessus de l'autel de la chapelle
   * d'axe.
   */
  vierge({ seed = 517 } = {}) {
    const macon = new Mason(seed);
    const z = -2.27;
    macon.f = frame(0, 0, 0);
    macon.peint = 16;
    macon.tint = 16;
    macon.stone(0, MAT.SCULPT, [0, 1.6, z]);
    macon.box(-0.2, 0.2, 1.172, 1.25, z - 0.13, z + 0.16, [0, 0, -1, 0, 0, 0]);
    macon.tint = 0;
    assise(macon, pose([0, 1.25, z], [0, 1], 0.92), 'mere', { seed: 23 });
    return macon;
  },
  /** Stalles du chœur, un côté. Origine au milieu ; +z = dos contre les piles. */
  stalls(longueur, { seed = 509 } = {}) {
    const macon = new Mason(seed);
    macon.f = frame(0, 0, 0);
    const B = (x0, x1, y0, y1, z0, z1, t) =>
      beam(
        macon,
        [x0, (y0 + y1) / 2, (z0 + z1) / 2],
        [x1, (y0 + y1) / 2, (z0 + z1) / 2],
        z1 - z0,
        y1 - y0,
        t,
      );
    const nombre = round(longueur / 0.72);
    B(-longueur / 2, longueur / 2, 0, 0.16, -0.9, 0.5, 0);
    B(-longueur / 2, longueur / 2, 0.16, 2.7, 0.42, 0.5, 1);
    B(-longueur / 2, longueur / 2, 2.6, 2.8, 0.1, 0.55, 3);
    B(-longueur / 2, longueur / 2, 0.16, 1.0, -0.95, -0.88, 3.4);
    B(-longueur / 2, longueur / 2, 1.0, 1.08, -1.08, -0.8, 3.6);
    for (let i = 0; i <= nombre; i++) {
      const x = lerp(-longueur / 2, longueur / 2, i / nombre);
      const t = 1.2 + (i / nombre) * 2;
      beam(macon, [x, 0.16, 0.2], [x, 1.25, 0.2], 0.5, 0.07, t, RM.OAK);
      beam(macon, [x, 1.28, -0.1], [x, 1.28, 0.45], 0.1, 0.07, t + 0.1);
      beam(macon, [x, 1.3, 0.36], [x, 2.62, 0.36], 0.08, 0.08, t + 0.1);
      if (i < nombre) {
        const c = lerp(-longueur / 2, longueur / 2, (i + 0.5) / nombre);
        beam(macon, [c, 0.62, -0.02], [c, 0.62, 0.42], 0.58, 0.06, t + 0.2);
      }
    }

    return macon;
  },
  /** Lustre-couronne de lumière (fer et or), suspendu. */
  corona({ r = 1.7, y = 8, top = 29, seed = 511 } = {}) {
    // la Jérusalem céleste : une enceinte, ses tours, ses feux
    const macon = new Mason(seed);
    macon.f = frame(0, 0, 0);
    const nombre = 24;
    const P = (i, q, h) => {
      const angle = (i / nombre) * 2 * PI;
      return [q * cos(angle), y + h, q * sin(angle)];
    };

    for (let i = 0; i < nombre; i++) {
      beam(macon, P(i, r, 0), P(i + 1, r, 0), 0.018, 0.19, i * 0.02, RM.GOLD);
      for (const h of [-0.1, 0.1]) {
        beam(macon, P(i, r, h), P(i + 1, r, h), 0.05, 0.028, i * 0.02 + 0.01, RM.GOLD);
      }

      const c = P(i, r, 0);
      if (i % 3 === 0) {
        macon.stone(0.9, RM.GOLD);
        macon.lathe(
          c[0],
          c[2],
          [
            strip([
              [0.001, y - 0.22], [0.05, y - 0.19], [0.105, y - 0.13], [0.105, y + 0.2],
              [0.135, y + 0.23], [0.135, y + 0.27], [0.11, y + 0.28], [0.04, y + 0.43],
              [0.018, y + 0.46], [0.03, y + 0.49], [0.001, y + 0.52],
            ]),
          ],
          { n: 8, g: 0 },
        );
      } else {
        macon.stone(1, RM.GOLD);
        macon.lathe(
          c[0],
          c[2],
          [strip([ [0.018, y + 0.1], [0.05, y + 0.145], [0.001, y + 0.145], ])],
          { n: 6, g: 0 },
        );
        macon.stone(1.1, RM.WHITE);
        macon.lathe(
          c[0],
          c[2],
          [strip([ [0.021, y + 0.14], [0.02, y + 0.4], [0.001, y + 0.41], ])],
          { n: 6, g: 0 },
        );
      }

      if (i % 6 === 0) {
        beam(macon, P(i, r, 0.5), [0, y + 3, 0], 0.02, 0.02, 0.5, RM.IRON, 1);
      }
    }

    macon.stone(0.5, RM.GOLD);
    macon.lathe(
      0,
      0,
      [
        strip([ [0.001, y + 2.82], [0.09, y + 2.9], [0.12, y + 3], [0.09, y + 3.1], [0.001, y + 3.18], ]),
      ],
      { n: 10, g: 0 },
    );
    beam(macon, [0, y + 3.1, 0], [0, top, 0], 0.03, 0.03, 0.6, RM.IRON, 1);
    return macon;
  },
};
