import { Mason, frame } from './builder.js';
import { Arch } from './shapes.js';
import { beam, RM } from './roof.js';
import { statueColonne, tympan, voussure } from './statuaire.js';
import { lerp } from '../core/util.js';
const { PI, cos, sin, max, abs, round } = Math;

// Décor des portails : tout ce que l'imagier, le charpentier et le forgeron ajoutent une fois les
// ébrasements montés.
// Mêmes cotes que front0 (west.js) et transEnd (cathedral.js) : w demi-ouverture, ys naissance,
// orders voussures, z nu intérieur.
export const PORTES = {
  centre: { w: 1.85, ys: 5.2, orders: 5, z: -0.88, step: 0.37, dep: 0.37, trumeau: true },
  cote: { w: 1.35, ys: 4.3, orders: 4, z: -0.88, step: 0.37, dep: 0.37, trumeau: false },
  transept: { w: 1.75, ys: 4.0, orders: 3, z: -0.8, step: 0.32, dep: 0.36, trumeau: true },
};
/** Programme sculpté de la façade selon le choix du chapitre pour la porte du milieu. */
export const programme = (s) => ({
  centre: s || 'majeste',
  nord: s === 'enfant' ? 'vierge' : 'enfant',
  sud: s === 'vierge' || s === 'enfant' ? 'majeste' : 'vierge',
});

export const Decor = {
  /** Statues-colonnes des ébrasements et figures des voussures. axe : -1 nord, 0 milieu, 1 sud. */
  statues(P, { axe = 0, seed = 610 } = {}) {
    const macon = new Mason(seed + axe);
    const y0 = axe ? 1.25 : 1.4;
    const y1 = P.ys - 0.54;
    for (let o = 0; o < P.orders; o++) {
      for (const sd of [-1, 1]) {
        const a = P.w + P.step * o;
        const z0 = P.z - P.dep * (o + 1) + 0.25;
        statueColonne(macon, sd * (a + 0.05), z0 - 0.1, sd, o, o * 0.5 + (sd > 0 ? 0.25 : 0), {
          y0,
          y1,
          axe,
        });
      }
    }

    if (P.trumeau) {
      statueColonne(macon, 0, P.z + 0.08, 0, 0, 2.6, {
        y0: 1.4,
        y1: P.ys - 0.16,
        axe,
        type: 'christ',
      });
    }

    for (const o of axe ? [1] : [1, 3]) {
      const arc = new Arch(0, 0, P.ys, P.w + P.step * o, 1.35);
      voussure(
        macon,
        arc,
        0.265,
        P.z - P.dep * (o + 1) + 0.235,
        3 + o * 0.2,
        max(4, round(arc.arcLen() / 0.66)),
        { seed: 300 + o * 9 + axe * 40, vieillards: o === 3 || axe > 0 },
      );
    }

    return macon;
  },
  tympan(P, sujet, seed = 620) {
    const macon = new Mason(seed);
    tympan(macon, new Arch(0, P.ys, P.ys, P.w, 1.35), P.z + 0.22, P.ys + 0.45, 0.55, 0, sujet);
    return macon;
  },
  /** Vantaux de chêne à pentures de fer. ouvert : angle des deux battants (vers l'intérieur). */
  vantaux(P, { ouvert = [0, 0], seed = 630, seul = null } = {}) {
    // seul : un battant à part, l'origine sur son gond
    const macon = new Mason(seed);
    const H = P.ys - 0.05;
    const z = P.z + 0.57;
    macon.tint = 1;
    const L = P.w + 0.055 - (P.trumeau ? 0.09 : 0.006);
    [-1, 1].forEach((sd, rang) => {
      if (seul != null && seul !== rang) {
        return;
      } /* sd : côté du gond ; le battant s'étend vers l'axe */

      const u = -sd;
      const F = macon.f;
      macon.f = seul != null ? frame(0, 0, 0) : frame(sd * (P.w + 0.055), z, -u * ouvert[rang]);
      const X = (x) => u * x;
      const nombre = max(4, round(L / 0.26));
      const pw = L / nombre;
      for (let i = 0; i < nombre; i++) {
        beam(
          macon,
          [X(pw * (i + 0.5)), 0.015, 0],
          [X(pw * (i + 0.5)), H, 0],
          pw + 0.0004,
          0.055,
          i * 0.02,
          RM.OAK,
          0,
          i === 0,
          (i > 0 ? (u > 0 ? 2 : 1) : 0) | (i < nombre - 1 ? (u > 0 ? 1 : 2) : 0),
        );
      }

      const ys = [0.42, H * 0.5, H - 0.42];
      for (const y of ys) {
        beam(macon, [X(0.03), y, 0.052], [X(L - 0.03), y, 0.052], 0.05, 0.17, 0.4, RM.OAK, 0);
      }

      const fer = (pts, h, t) => {
        for (let i = 1; i < pts.length; i++) {
          beam(
            macon,
            [X(pts[i - 1][0]), pts[i - 1][1], -0.034],
            [X(pts[i][0]), pts[i][1], -0.034],
            0.014,
            h,
            t,
            RM.IRON,
            1,
          );
        }
      };

      const volute = (x, y, r, a0, tours, h, t) => {
        const m = round(abs(tours) * 11);
        const liste2 = [];
        for (let i = 0; i <= m; i++) {
          const f = i / m;
          const q = r * lerp(1, 0.2, f);
          const angle = a0 + tours * 2 * PI * f;
          liste2.push([x + q * cos(angle), y + q * sin(angle)]);
        }

        fer(liste2, h, t);
      };

      for (const y of ys) {
        fer([[-0.03, y], [L * 0.5, y], [L * 0.9, y]], 0.058, 0.6);
        beam(
          macon,
          [X(-0.02), y - 0.06, -0.02],
          [X(-0.02), y + 0.06, -0.02],
          0.05,
          0.05,
          0.6,
          RM.IRON,
          1,
        );
        for (const s of [-1, 1]) {
          const liste2 = [];
          for (let i = 0; i <= 9; i++) {
            const angle = lerp(PI * 0.98, PI * 0.32, i / 9);
            liste2.push([0.4 + 0.37 * cos(angle), y + s * 0.4 * sin(angle)]);
          }

          fer(liste2, 0.036, 0.7);
          volute(
            0.4 + 0.37 * cos(PI * 0.32) - 0.035,
            y + s * (0.4 * sin(PI * 0.32) - 0.062),
            0.075,
            s * PI * 0.3,
            -s * 1.15,
            0.024,
            0.7,
          ); // grands C de part et d'autre du gond
          volute(L * 0.58, y + s * 0.135, 0.118, (-s * PI) / 2, s * 1.35, 0.026, 0.75);
          volute(L * 0.9 - 0.02, y + s * 0.098, 0.085, (-s * PI) / 2, s * 1.35, 0.024, 0.8);
        }
      }

      for (const y of ys) {
        for (let i = 0; i < nombre; i++) {
          for (const s of [-1, 1]) {
            const x = pw * (i + 0.5);
            const yy = y + s * 0.062;
            macon.stone(0.85, RM.IRON);
            const e = 0.013;
            const q = [X(x), yy, -0.044];
            for (const [ax, ay] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
              const p1 = [q[0] + (ax - ay) * e, q[1] + (ay + ax) * e];
              const p2 = [q[0] + (ax + ay) * e, q[1] + (ay - ax) * e];
              const I = [
                macon.v(p1[0], p1[1], -0.028, ax * 0.6, ay * 0.6, -0.8, 1, 1, 1, 1),
                macon.v(p2[0], p2[1], -0.028, ax * 0.6, ay * 0.6, -0.8, 1, 1, 1, 1),
                macon.v(q[0], q[1], q[2], 0, 0, -1, 1, 1, 1, 1),
              ];
              macon.tri(...I, 1);
            }
          }
        }
      } // clous

      const liste = [];
      for (let i = 0; i <= 12; i++) {
        const angle = PI / 2 + (i / 12) * 2 * PI;
        liste.push([L - 0.2 + 0.075 * cos(angle), 1.12 + 0.075 * sin(angle)]);
      }

      fer(liste, 0.02, 0.9);
      beam(
        macon,
        [X(L - 0.2), 1.15, -0.045],
        [X(L - 0.2), 1.25, -0.045],
        0.03,
        0.06,
        0.9,
        RM.IRON,
        1,
      );
      macon.f = F;
    });
    return macon;
  },
};
