// L'église, élément par élément : fondations, murs, piles, tribunes, arcs-boutants, voûtes. Les
// emplacements sont dans plan.js.

import { Mason, frame, frameAB, MAT } from './builder.js';
import {
  Arch,
  Prof,
  profArcade,
  profSmall,
  profWindow,
  profRib,
  profDoubleau,
  archRing,
  stringCourse,
  base,
  capital,
  shaft,
  vault,
  strip,
} from './shapes.js';
import { lerp, clamp, hash2 } from '../core/util.js';
import { relief } from './pleines.js';
const { PI, cos, sin, sqrt, max, min, abs, hypot, atan2 } = Math;

// ─────────────────────────────────────────────────────────────────────────────
// La cathédrale : dimensions et éléments types (une travée est dessinée une fois, posée
// vingt-quatre).
// Repère local d'un mur : +z vers l'intérieur du vaisseau, -z vers l'extérieur, x le long du mur,
// origine au milieu.
// ─────────────────────────────────────────────────────────────────────────────
export const M = 6.25; // module : entraxe des piles
export const W = 6.25; // demi-vaisseau central (axe des piles)
export const R2 = 12.5; // axe des murs extérieurs
export const GND = -0.9; // sol extérieur

export function dims({ H = 30, naveD = 4, choirD = 2, arc = 0, rose: kr = 1 } = {}) {
  const yS = H - 8.84;
  const s = yS / 21.16;
  const D = { H, naveD, choirD, s, yS, kr };
  const q = (D.q = max(0, min(1, (30 - H) / 6))); // vaut 1 à 24 m : la portée des arcs ne change pas, ils se font donc moins aigus et les étages se resserrent
  D.yCap = 6.3 * (0.35 + 0.65 * s) - 0.9 * q;
  D.yT = 10.8 * (0.25 + 0.75 * s) - 0.35 * q;
  D.yF = 16.6 * (0.1 + 0.9 * s) - 0.26 * q;
  D.yC = yS - 1.66 * (0.5 + 0.5 * s) + 0.27 * q;
  D.yE = D.yF - 0.25;
  D.yV = D.yT + 1.5 - 0.4 * q; // naissances basses, tribunes, triforium, claire-voie, égout des tribunes
  D.yW = H + 1.0;
  D.yK = H;
  D.ridge = D.yW + 0.6 + 10.2;
  D.da = arc === 1 ? 3 : -1.2; // da : hauteur où l'arc-boutant épaule le mur ; au tiers de la voûte, ou trop haut quand le maître s'est trompé
  D.xC = W + choirD * 2 * M;
  D.xN = -W - naveD * 2 * M;
  D.xF = D.xN - 12.5; // centre du rond-point, fin de nef, façade
  D.n1 = 2 * Math.ceil(naveD / 2);
  D.n2 = naveD * 2 - D.n1;
  D.xM = -W - D.n1 * M; // la nef en deux campagnes, coupées sur une pile forte : une voûte à six quartiers couvre toujours deux travées entières
  D.hCh = 2 * W * sin(PI / 10);
  D.hR = W * cos(PI / 10);
  D.oCh = 2 * R2 * sin(PI / 10);
  D.oR = R2 * cos(PI / 10); // cordes et apothèmes du chevet à cinq pans
  D.zT = 3 * M; // mur de façade du transept (axe)
  return D;
}

const seg5 = [-72, -36, 0, 36, 72].map((a) => (a * PI) / 180);
const pil5 = [-54, -18, 18, 54].map((a) => (a * PI) / 180);
export const HEMI = { bays: seg5, piers: pil5 };
/** Angle Y d'un élément dont le +z local regarde dans la direction (dx,dz). */
export const facing = (dx, dz) => atan2(dx, dz);

// ── Vaisseau central ─────────────────────────────────────────────────────────
/** Faisceau fort : cinq colonnettes devant le nu du mur (s, saillie, rayon). */
const FORT = [
  [0, 0.8, 0.165], [-0.3, 0.76, 0.115], [0.3, 0.76, 0.115], [-0.54, 0.7, 0.1], [0.54, 0.7, 0.1],
];
/** Cul-de-lampe : cône mouluré engagé dans le mur, sous une colonnette. */
const cul = (macon, x, z, r, y) => {
  macon.stone(0, MAT.MOULD, [x, y, z]);
  macon.lathe(
    x,
    z,
    [
      strip([
        [0.012, y - 0.5], [r * 0.42, y - 0.47], [r * 0.55, y - 0.4], [r * 0.95, y - 0.2],
        [r * 1.4, y - 0.06],
      ]),
      strip([[r * 1.4, y - 0.06], [r * 1.52, y - 0.05], [r * 1.52, y], [r * 0.9, y + 0.005]]),
    ],
    { n: 10, g: 1 },
  );
};

export const P = {
  pier(D, { r = 0.66, seed = 11 } = {}) {
    const macon = new Mason(seed);
    const yCap = D.yCap;
    const bh = 0.95;
    base(macon, 0, 0, r, 0, bh, { t: 0, n: 24 });
    const y1 = yCap - 0.95;
    const nombre = max(4, Math.round((y1 - bh) / 0.5));
    for (let i = 0; i < nombre; i++) {
      macon.drum(0, 0, r, lerp(bh, y1, i / nombre), lerp(bh, y1, (i + 1) / nombre), {
        t: 1 + i,
        dt: 0.9,
        n: 24,
        parts: 3,
        shift: ((i & 1) * PI) / 3,
      });
    }

    capital(macon, 0, 0, r, y1, 0.95, {
      t: nombre + 1.6,
      n: 24,
      leaves: 12,
      rows: 2,
      ab: 1.6,
      oct: true,
    });
    return macon; // le tailloir déborde de la corbeille et porte les colonnettes
  },
  arcade(D, { L: longueur = M, a = 2.42, lift = 0, seed = 12 } = {}) {
    const macon = new Mason(seed);
    const y0 = D.yCap;
    const top = D.yT;
    const ap = y0 + 3.35 * min(1, D.s * 0.5 + 0.5);
    const k = 1.45 - 0.17 * D.q;
    const rise = a * sqrt(2 * k - 1);
    const ys = max(y0, ap - rise);
    const arc = new Arch(0, y0, ys, a, k);
    archRing(macon, arc, profArcade(1.3), {
      t0: ys > y0 + 0.1 ? 1.2 : 0,
      t1: 5.5,
      n: max(6, Math.round(arc.arcLen() / 0.36)),
      jambs: ys > y0 + 0.1,
      jt0: 0,
      jt1: 1.2,
    });
    macon.wall({
      s0: -longueur / 2,
      s1: longueur / 2,
      y0,
      y1: top,
      d0: -0.65,
      d1: 0.65,
      ops: [arc.hole(0.55)],
      t0: 0.6,
      t1: 9,
      cs: 3,
    });
    stringCourse(macon, -longueur / 2, longueur / 2, top - 0.2, 0.65, {
      t0: 9,
      t1: 10,
      p: 0.13,
      h: 0.2,
    });
    const m = max(2, Math.round(longueur / 1.2));
    for (let i = 0; i < m; i++) {
      const u = lerp(-longueur / 2, longueur / 2, i / m);
      const v = lerp(-longueur / 2, longueur / 2, (i + 1) / m);
      macon.stone(9.2 + (i / m) * 0.8, MAT.ASHLAR, [(u + v) / 2, top, 0]);
      macon.quad(
        u,
        top + 0.004,
        0.655,
        v,
        top + 0.004,
        0.655,
        v,
        top + 0.004,
        -0.655,
        u,
        top + 0.004,
        -0.655,
        0,
        1,
        0,
        0,
      );
    }

    return macon; // dalles d'appui de la tribune
  },
  /** Ordre de tribune : baie géminée sous arc de décharge. */
  tribune(D, { L: longueur = M, a = 1.98, seed = 13 } = {}) {
    const macon = new Mason(seed);
    const q1 = D.q;
    const y0 = D.yT;
    const y1 = D.yF;
    const k = 1.3 - 0.1 * q1;
    a *= 1 - 0.217 * q1;
    const rise = a * sqrt(2 * k - 1);
    const ys = y1 - 0.75 - rise;
    const arc = new Arch(0, y0, ys, a, k);
    const n1 = max(5, Math.round(arc.arcLen() / 0.34));
    const w = profArcade(1.3, 0.42, 0.3, 0.075, 4);
    archRing(macon, arc, w, { t0: 4, t1: 7, n: n1, jambs: true, jt0: 0, jt1: 4 });
    macon.wall({
      s0: -longueur / 2,
      s1: longueur / 2,
      y0,
      y1,
      d0: -0.65,
      d1: 0.65,
      ops: [arc.hole(0.38)],
      t0: 0,
      t1: 10,
      cs: 4,
    });
    // remplage : deux arcs jumeaux sur colonnette, tympan percé d'un petit oculus
    const a2 = a * 0.435;
    const c = a * 0.5;
    const ys2 = ys - 0.25 + 0.08 * q1;
    const k2 = 1.25;
    const oc = { y: ys + rise * (0.36 + 0.08 * q1), r: a * 0.155 };
    const holes = [];
    for (const s of [-c, c]) {
      const q = new Arch(s, y0, ys2, a2, k2);
      holes.push(q.hole(0.18, ys2 - 0.001));
      archRing(macon, q, profSmall(0.42, 0.2, 0.05, 3), { t0: 7.2, t1: 8.4, n: 5, segs: 2 });
    }

    const ring = 14;
    for (let i = 0; i < ring; i++) {
      macon.stone(8.6 + i * 0.02, MAT.MOULD);
      macon.sweep(
        (f, d) => {
          const an = f * 2 * PI;
          const rayon = oc.r + d;
          return [rayon * cos(an), oc.y + rayon * sin(an), cos(an), sin(an)];
        },
        i / ring,
        (i + 1) / ring,
        2,
        profSmall(0.42, 0.14, 0.045, 3),
        (2 * PI * oc.r) / ring,
        { deb: 0.03 },
      );
    }

    const oh = {
      s: 0,
      y0: oc.y - oc.r - 0.13,
      y1: oc.y + oc.r + 0.13,
      half: (y) => sqrt(max(0, (oc.r + 0.13) ** 2 - (y - oc.y) ** 2)),
    }; // presque toute la bague : une assise haute coupe le cercle par sa corde
    macon.wall({
      s0: -a,
      s1: a,
      y0: ys2,
      y1: arc.apex,
      d0: -0.2,
      d1: 0.2,
      ops: [...holes, oh],
      clip: { s: 0, half: (y) => arc.half(y, 0.02) },
      t0: 7.4,
      t1: 9.4,
      ch: 0.28,
      sl: 0.55,
      cs: 8,
    });
    const hb = 0.34 - 0.08 * q1;
    const hc = 0.42 - 0.08 * q1;
    const col = (x, r) => {
      base(macon, x, 0, r, y0, hb, { t: 5, n: 10, sq: 1.5 });
      shaft(macon, x, 0, r, y0 + hb, ys2 - hc, { t0: 5.4, t1: 6.4, n: 10 });
      capital(macon, x, 0, r, ys2 - hc, hc, { t: 6.6, n: 10, leaves: 4, flare: 1.6, ab: 1.95 });
    };

    col(0, 0.125);
    col(-a + 0.13, 0.085);
    col(a - 0.13, 0.085);
    return macon;
  },
  triforium(D, { L: longueur = M, n: nombre = 3, seed = 14 } = {}) {
    const macon = new Mason(seed);
    const q1 = D.q;
    const y0 = D.yF;
    const y1 = D.yC;
    if (q1 > 0.5) {
      nombre += nombre > 2 ? 2 : 1;
    }

    const sp = min(1.36 - 0.41 * q1, (longueur - 1.5) / nombre);
    const a = sp / 2 - 0.1;
    const k = 1.2;
    const rise = a * sqrt(2 * k - 1);
    const ys = y1 - 0.52 + 0.06 * q1 - rise;
    const yb = y0 + 0.34 - 0.14 * q1; // étage bas : des arcs plus petits et plus nombreux
    const liste = Array.from({ length: nombre }, (_, i) => (i - (nombre - 1) / 2) * sp);
    const e = (nombre * sp) / 2;
    macon.wall({
      s0: -longueur / 2,
      s1: longueur / 2,
      y0,
      y1,
      d0: -0.65,
      d1: -0.33,
      t0: 0,
      t1: 5,
      cs: 5,
      mat: MAT.ASHLAR,
      top: 0,
    }); // mur de fond du passage ; il déborde de la claire-voie, son dessus se voit
    const ops = liste.map((s) => new Arch(s, yb, ys, a, k));
    const low = { s: 0, y0: yb, y1: ys, half: (y) => (y <= ys + 1e-3 ? e - 0.06 : 0), vis: 0 };
    macon.wall({
      s0: -longueur / 2,
      s1: longueur / 2,
      y0,
      y1: yb,
      d0: 0.22,
      d1: 0.65,
      t0: 0,
      t1: 1,
      top: 0,
      cs: 5,
    });
    macon.wall({
      s0: -longueur / 2,
      s1: longueur / 2,
      y0: yb,
      y1: ys,
      d0: 0.22,
      d1: 0.65,
      ops: [low],
      t0: 1,
      t1: 5,
      left: -1,
      right: -1,
      cs: 6,
    });
    macon.wall({
      s0: -longueur / 2,
      s1: longueur / 2,
      y0: ys,
      y1,
      d0: 0.22,
      d1: 0.65,
      ops: ops.map((element) => element.hole(0.2, ys - 0.001)),
      t0: 5.6,
      t1: 9,
      cs: 7,
      bottom: 0,
    });
    macon.stone(0.5);
    macon.quad(
      -longueur / 2,
      y0 + 0.02,
      0.22,
      longueur / 2,
      y0 + 0.02,
      0.22,
      longueur / 2,
      y0 + 0.02,
      -0.33,
      -longueur / 2,
      y0 + 0.02,
      -0.33,
      0,
      1,
      0,
      0,
      true,
    );
    macon.stone(9);
    macon.quad(
      -longueur / 2,
      y1 - 0.02,
      -0.33,
      longueur / 2,
      y1 - 0.02,
      -0.33,
      longueur / 2,
      y1 - 0.02,
      0.22,
      -longueur / 2,
      y1 - 0.02,
      0.22,
      0,
      -1,
      0,
      0,
      true,
    );
    const pr = profSmall(0.43, 0.2, 0.05, 3).map((element) =>
      element.map((p) => [p[0], p[1] + 0.435, p[2], p[3]]),
    );
    for (const o of ops) {
      archRing(macon, o, pr, { t0: 5.4, t1: 7.4, n: 4, segs: 2 });
    }

    for (let i = 0; i <= nombre; i++) {
      const x = (i - nombre / 2) * sp;
      const r = 0.082 - 0.014 * q1;
      const hb = 0.26 - 0.08 * q1;
      const hc = 0.32 - 0.08 * q1;
      base(macon, x, 0.435, r, yb, hb, { t: 1.5, n: 8, sq: 1.5 });
      shaft(macon, x, 0.435, r, yb + hb, ys - hc, { t0: 2, t1: 4, n: 8 });
      capital(macon, x, 0.435, r, ys - hc, hc, { t: 4.6, n: 8, leaves: 4, flare: 1.55, ab: 2.0 });
    }

    stringCourse(macon, -longueur / 2, longueur / 2, y0 - 0.06, 0.65, {
      t0: 0,
      t1: 0.4,
      p: 0.11,
      h: 0.18,
    });
    stringCourse(macon, -longueur / 2, longueur / 2, y1 - 0.05, 0.65, {
      t0: 9,
      t1: 10,
      p: 0.11,
      h: 0.18,
    });
    return macon;
  },
  winHigh(D, L = M) {
    const a = L > 5 ? 1.32 : 0.92;
    const y0 = D.yC + 1.15;
    const ap = D.H - 2.75;
    const k = 1.36;
    const rise = a * sqrt(2 * k - 1);
    return new Arch(0, y0, ap - rise, a, k);
  },
  clerestory(D, { L: longueur = M, cx = 0, seed = 15 } = {}) {
    // cx : onglet de la corniche, tangente du demi-angle entre deux pans
    const macon = new Mason(seed);
    const y0 = D.yC;
    const y1 = D.yW;
    const A = P.winHigh(D, longueur);
    const zo = -0.45;
    const zi = 0.65;
    const pr = profWindow(zi, 0.02, zo, 0.34, 0.24);
    const n = max(6, Math.round(A.arcLen() / 0.36));
    macon.wall({
      s0: -longueur / 2,
      s1: longueur / 2,
      y0,
      y1: A.y0,
      d0: zo,
      d1: zi,
      t0: 0,
      t1: 1.6,
      cs: 1,
      top: 0,
    });
    macon.wall({
      s0: -longueur / 2,
      s1: longueur / 2,
      y0: A.y0,
      y1,
      d0: zo,
      d1: zi,
      ops: [A.hole(0.3)],
      t0: 1.6,
      t1: 10,
      cs: 9,
    });
    archRing(macon, A, pr, { t0: 6.2, t1: 8.4, n, jambs: true, jt0: 1.6, jt1: 6.2, segs: 2 });
    sill(macon, A, zi, zo, 0.34, 0.24, 0.02, 1.7);
    macon.pane(A, 0.02, 'haute');
    cornice(macon, -longueur / 2, longueur / 2, y1, zo, 10, 11, -1, cx);
    return macon;
  },
  /** Faisceau de colonnettes montant du tailloir à la naissance de la grande voûte. */
  shafts(D, { strong = true, seed = 16, y0 = D.yCap, y1 = D.yS, out = true, culot = false } = {}) {
    // culot : porté par des culs-de-lampe, faute de pile au-dessous
    const macon = new Mason(seed + (strong ? 0 : 1));
    if (out) {
      const ya = D.yE + 0.3;
      const yb = D.yW - 0.02;
      macon.block({
        s0: -0.46,
        s1: 0.46,
        y0: ya,
        y1: yb - 0.9,
        d0: -0.86,
        d1: -0.36,
        t0: 2.4,
        t1: 9.2,
        sides: [0, 0, 0, 2],
        cs: 29,
        ch: 0.4,
      });
      glacisB(macon, 0.46, yb - 0.9, yb - 0.2, -0.86, -0.44, 9.3);
    }

    const rings = [D.yT + 0.05, D.yF + 0.03, D.yC + 0.04];
    const set = strong
      ? FORT
      : [[0, 0.77, 0.135], [-0.27, 0.72, 0.1], [0.27, 0.72, 0.1]];
    set.forEach(([x, z, r], i) => {
      const up = strong ? i > 2 : i > 0;
      const top = up ? D.yS + 3.2 : y1;
      const a = [0, 2 * PI];
      const cy = up ? top : y1 - 0.5;
      shaft(macon, x, z, r, y0, up ? top - 0.3 : cy, {
        t0: 0,
        t1: 9,
        n: 10,
        rings: [...rings, ...(up ? [D.yS + 0.02] : [])],
      });
      capital(macon, x, z, r, up ? top - 0.3 : cy, up ? 0.3 : 0.5, {
        t: 9.3,
        n: 10,
        leaves: 4,
        flare: 1.55,
        ab: 1.75,
      });
      if (culot) {
        cul(macon, x, z, r, y0);
      }

      base(macon, x, z, r, y0, 0.16, { t: 0, n: 10, plinth: 0 });
    });
    return macon;
  },
  /**
   * Bas du faisceau de colonnettes, du dallage à la hauteur des chapiteaux, là où il n'y a pas de
   * colonne pour le recevoir. pile : massif engagé derrière.
   */
  fut(D, { seed = 36, pile = false } = {}) {
    const macon = new Mason(seed);
    const y1 = D.yCap;
    if (pile) {
      const w = 0.94;
      const d1 = 0.7;
      const q = 0.12;
      macon.block({
        s0: -w - 0.14,
        s1: w + 0.14,
        y0: GND,
        y1: 0.3,
        d0: -0.3,
        d1: d1 + 0.14,
        t0: 0,
        t1: 1,
        cs: 2,
      });
      macon.block({
        s0: -w,
        s1: w,
        y0: 0.3,
        y1: y1 - 0.42,
        d0: -0.3,
        d1,
        t0: 1,
        t1: 8,
        cs: 37,
        ch: 0.42,
        sl: 0.9,
      }); // imposte : elle reçoit la dernière grande arcade
      macon.stone(8.2, MAT.MOULD, [0, y1, d1]);
      const e = [[0, y1 - 0.42], [0.02, y1 - 0.34], [q, y1 - 0.2], [q, y1 - 0.02]];
      const ps = [[-1, 0], [0, 1], [1, 0]];
      for (let i = 0; i < 3; i++) {
        for (let k = 0; k < 3; k++) {
          const [a, ya] = e[k];
          const [c, yc] = e[k + 1];
          const [nx, nz] = ps[i];
          const pt = (o, v) =>
            nz ? [v * (w + o), d1 + o] : [nx * (w + o), nx * v > 0 ? -0.3 : d1 + o];
          const A = pt(a, -1);
          const B = pt(a, 1);
          const C = pt(c, 1);
          const E = pt(c, -1);
          const ny = -(c - a);
          const nn = yc - ya;
          macon.quad(
            A[0],
            ya,
            A[1],
            B[0],
            ya,
            B[1],
            C[0],
            yc,
            C[1],
            E[0],
            yc,
            E[1],
            nx * nn,
            ny,
            nz * nn,
            0,
          );
        }
      }

      macon.quad(
        -w - q,
        y1 - 0.02,
        d1 + q,
        w + q,
        y1 - 0.02,
        d1 + q,
        w + q,
        y1 - 0.02,
        -0.3,
        -w - q,
        y1 - 0.02,
        -0.3,
        0,
        1,
        0,
        0,
      );
    }

    for (const [x, z, r] of FORT) {
      base(macon, x, z, r, 0, 0.5, { t: 1, n: 10, sq: 1.3 });
      shaft(macon, x, z, r, 0.5, y1, { t0: 1.6, t1: 8.4, n: 10, rings: [y1 - 0.1] });
    }

    return macon;
  },
  highVault(D, { seed = 17, mur = false } = {}) {
    // mur : le bout +x s'arrête contre un mur, sur un formeret, au lieu de porter un doubleau
    const macon = new Mason(seed);
    const z = W - 0.9;
    const x = M;
    const xe = mur ? M - 1.1 : M;
    const yf = D.H - 0.95;
    const o = 0.32;
    const C = [
      { x: -x, z: -z },
      { x: 0, z: -z },
      { x: xe, z: -z },
      { x: xe, z },
      { x: 0, z },
      { x: -x, z },
    ];
    const f = (s) => ({
      h: yf,
      kind: 'formeret',
      stilt: 3.0,
      out: [0, s * o],
      prof: profRib(0.2, 0.2, 4),
    });
    const dbl = profDoubleau(0.56, 0.46);
    vault(macon, {
      C,
      ys: D.yS,
      key: { x: 0, z: 0, y: D.H },
      edges: [
        f(-1),
        f(-1),
        mur
          ? { h: D.H - 0.45, kind: 'formeret', out: [0.29, 0], prof: profRib(0.2, 0.2, 4) }
          : { h: D.H - 0.35, kind: 'doubleau' },
        f(1),
        f(1),
        { h: D.H - 0.35, kind: null },
      ],
      tRib: 4,
      tWeb: 9,
      course: 0.33,
      ribP: profRib(0.34, 0.4),
      dblP: dbl,
      camber: 0.22,
      keyR: 0.5,
    });
    return macon;
  },
  hemiVault(D, { seed = 18 } = {}) {
    // origine : centre du rond-point ; +x local = est
    const macon = new Mason(seed);
    const rayon = W - 0.92;
    const liste = [-90, -54, -18, 18, 54, 90].map((angle) => ({
      x: rayon * cos((angle * PI) / 180),
      z: rayon * sin((angle * PI) / 180),
    }));
    liste[0].x = liste[5].x = 0.02;
    const liste2 = [];
    for (let i = 0; i < 5; i++) {
      const angle = seg5[i];
      liste2.push({
        h: D.H - 1.0,
        kind: 'formeret',
        stilt: 4.2,
        out: [cos(angle) * 0.34, sin(angle) * 0.34],
        prof: profRib(0.18, 0.2, 4),
      });
    }

    liste2.push({ h: D.H - 0.35, skip: true });
    vault(macon, {
      C: liste,
      ys: D.yS,
      key: { x: 0.22, z: 0, y: D.H - 0.1 },
      edges: liste2,
      ribSkip: [1, 0, 0, 0, 0, 1],
      tRib: 4,
      tWeb: 7,
      course: 0.33,
      ribP: profRib(0.32, 0.38),
      camber: 0.16,
      keyR: 0.46,
    });
    return macon;
  },
  quadVault(D, { w = 5.2, H = D.H + 0.3, ys = D.yS, seed = 19 } = {}) {
    // ses voûtains entrent dans les arcs de croisée
    const macon = new Mason(seed);
    const C = [
      { x: -w, z: -w },
      { x: w, z: -w },
      { x: w, z: w },
      { x: -w, z: w },
    ];
    const q = W - w - 0.3;
    const liste = [
      [0, -q], [q, 0], [0, q], [-q, 0],
    ].map((out) => ({ h: H - 0.5, kind: null, out }));
    vault(macon, {
      C,
      ys,
      key: { x: 0, z: 0, y: H },
      edges: liste,
      tRib: 4,
      tWeb: 9,
      course: 0.33,
      ribP: profRib(0.38, 0.44),
      camber: 0.25,
      keyR: 0.62,
    });
    return macon;
  },

  // ── Bas-côtés et tribunes ──────────────────────────────────────────────────
  aisleVault(D, { upper = false, dbl = true, seed = 21 } = {}) {
    // origine : milieu du bas-côté ; +z vers le vaisseau
    const macon = new Mason(seed + (upper ? 1 : 0));
    const ys = upper ? D.yV : D.yCap;
    const key = upper ? D.yF - 0.72 : D.yT - 0.62;
    const zi = M / 2 - 0.55;
    const zo = -M / 2 + 0.78;
    const x = M / 2;
    const C = [
      { x: -x, z: zo },
      { x, z: zo },
      { x, z: zi },
      { x: -x, z: zi },
    ];
    vault(macon, {
      C,
      ys,
      key: { x: 0, z: (zi + zo) / 2, y: key },
      edges: [
        { h: key - 0.12, kind: 'formeret', out: [0, -0.2], prof: profRib(0.16, 0.16, 3) },
        { h: key - 0.2, kind: dbl ? 'doubleau' : null },
        { h: key - 0.12, kind: null, out: [0, 0.1] },
        { h: key - 0.2, kind: null },
      ],
      tRib: 3,
      tWeb: 7,
      course: 0.36,
      thick: 0.18,
      ribP: profRib(0.25, 0.28, 5),
      dblP: profDoubleau(0.42, 0.34),
      camber: 0.12,
      keyR: 0.3,
    });
    return macon;
  },
  tribFloor(D, { seed = 23 } = {}) {
    const macon = new Mason(seed);
    const y = D.yT;
    const nombre = 7;
    const m = 6;
    for (let i = 0; i < nombre; i++) {
      for (let j = 0; j < m; j++) {
        macon.stone(i * m + j, MAT.PAVE);
        const x0 = lerp(-M / 2, M / 2, i / nombre);
        const x1 = lerp(-M / 2, M / 2, (i + 1) / nombre);
        const z0 = lerp(-M / 2 + 0.5, M / 2 - 0.65, j / m);
        const z1 = lerp(-M / 2 + 0.5, M / 2 - 0.65, (j + 1) / m);
        macon.quad(x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z0, 0, 1, 0, 0);
      }
    }

    return macon;
  },
  winLow(D) {
    const a = 1.12;
    const k = 1.4;
    const y0 = 2.75;
    const ap = D.yCap + 1.35 + 0.5 * D.q;
    return new Arch(0, y0, ap - a * sqrt(2 * k - 1), a, k);
  },
  aisleWall(D, { L: longueur = M, seed = 24, blind = false } = {}) {
    const macon = new Mason(seed);
    const T = 0.6;
    const y1 = D.yT;
    const A = P.winLow(D);
    plinth(macon, -longueur / 2, longueur / 2, -T, 0, 1);
    macon.wall({
      s0: -longueur / 2,
      s1: longueur / 2,
      y0: GND,
      y1: A.y0,
      d0: -T,
      d1: T,
      t0: 0,
      t1: 2.4,
      cs: 2,
      top: 0,
    });
    macon.wall({
      s0: -longueur / 2,
      s1: longueur / 2,
      y0: A.y0,
      y1,
      d0: -T,
      d1: T,
      ops: blind ? [] : [A.hole(0.378)],
      t0: 2.4,
      t1: 10,
      cs: 21,
      top: 0,
    });
    if (!blind) {
      archRing(macon, A, profWindow(T, -0.12, -T, 0.42, 0.26), {
        t0: 5.4,
        t1: 7,
        n: max(6, Math.round(A.arcLen() / 0.36)),
        jambs: true,
        jt0: 2.4,
        jt1: 5.4,
      });
      sill(macon, A, T, -T, 0.42, 0.26, -0.12, 2.5);
      macon.pane(A, -0.12, 'basse', undefined, 0.42);
      hood(macon, A, 0.62, -T, 7.1);
    }

    stringCourse(macon, -longueur / 2, longueur / 2, A.y0 - 0.24, -T, {
      t0: 2.4,
      t1: 2.8,
      dir: -1,
      h: 0.2,
      p: 0.12,
    });
    stringCourse(macon, -longueur / 2, longueur / 2, A.y0 - 0.22, T, {
      t0: 2.4,
      t1: 2.8,
      h: 0.18,
      p: 0.1,
      ends: true,
    });
    stringCourse(macon, -longueur / 2, longueur / 2, y1 - 0.1, -T, {
      t0: 9.6,
      t1: 10,
      dir: -1,
      h: 0.22,
      p: 0.13,
    });
    return macon;
  },
  winTrib(D) {
    const a = 0.92;
    const k = 1.35;
    const y0 = D.yT + 1.35 - 0.5 * D.q;
    const ap = D.yE - 1.05;
    return new Arch(0, y0, ap - a * sqrt(2 * k - 1), a, k);
  },
  tribWall(D, { L: longueur = M, two = false, seed = 25 } = {}) {
    const macon = new Mason(seed);
    const T = 0.5;
    const y0 = D.yT;
    const y1 = D.yE;
    const A0 = P.winTrib(D);
    const liste = two ? [-longueur * 0.205, longueur * 0.205] : [0];
    const As = liste.map((x) => {
      const arc = new Arch(x, A0.y0, A0.ys, A0.a, A0.k);
      return arc;
    });
    macon.wall({
      s0: -longueur / 2,
      s1: longueur / 2,
      y0,
      y1: A0.y0,
      d0: -T,
      d1: T,
      t0: 0,
      t1: 2.2,
      cs: 26,
      top: 0,
    });
    macon.wall({
      s0: -longueur / 2,
      s1: longueur / 2,
      y0: A0.y0,
      y1,
      d0: -T,
      d1: T,
      ops: As.map((element) => element.hole(0.265)),
      t0: 2.2,
      t1: 10,
      cs: 27,
    });
    for (const A of As) {
      archRing(macon, A, profWindow(T, -0.05, -T, 0.3, 0.2, 0.3, 0.06, 3), {
        t0: 5.4,
        t1: 7,
        n: 5,
        jambs: true,
        jt0: 2.2,
        jt1: 5.4,
      });
      sill(macon, A, T, -T, 0.3, 0.2, -0.05, 2.3);
      macon.pane(A, -0.05, 'tribune');
      hood(macon, A, 0.52, -T, 7.1);
    }

    cornice(macon, -longueur / 2, longueur / 2, y1, -T, 10, 11, -1);
    return macon;
  },
  /**
   * Contrefort, dosseret intérieur et culée ; origine sur l'axe de la pile, z=0 à l'axe du mur
   * extérieur.
   */
  buttress(D, { inner = true, seed = 26, low = false } = {}) {
    const macon = new Mason(seed);
    const T = 0.6;
    const w = 0.66;
    const y1 = D.yCap + 2.2;
    const y2 = D.yE - 1.0;
    plinth(macon, -w, w, -T - 2.35, 0, 1, true);
    macon.block({
      s0: -w,
      s1: w,
      y0: GND,
      y1,
      d0: -T - 2.35,
      d1: -0.2,
      t0: 0,
      t1: 4,
      sides: [0, 0, 0, 2],
      cs: 2,
    });
    macon.f = frame(0, 0, 0);
    glacisB(macon, w, y1, y1 + 0.85, -T - 2.35, -T - 1.75, 4.1);
    macon.block({
      s0: -w,
      s1: w,
      y0: y1,
      y1: y2,
      d0: -T - 1.75,
      d1: -0.2,
      t0: 4.2,
      t1: 7,
      sides: [0, 0, 0, 2],
      cs: 21,
    });
    if (inner) {
      const zs = T + 0.02;
      macon.wall({
        s0: -0.42,
        s1: 0.42,
        y0: 0,
        y1: D.yCap,
        d0: T - 0.1,
        d1: T + 0.12,
        t0: 0,
        t1: 3,
        left: 0,
        right: 0,
        cs: 22,
        ch: 0.4,
      });
      for (const [x, r, z] of [
        [0, 0.15, zs + 0.2], [-0.27, 0.1, zs + 0.16], [0.27, 0.1, zs + 0.16],
      ]) {
        base(macon, x, z, r, 0, 0.5, { t: 0.2, n: 10, sq: 1.35 });
        shaft(macon, x, z, r, 0.5, D.yCap - 0.5, { t0: 0.5, t1: 3, n: 10, rings: [2.6] });
        capital(macon, x, z, r, D.yCap - 0.5, 0.5, {
          t: 3.2,
          n: 10,
          leaves: 4,
          flare: 1.5,
          ab: 1.7,
        });
      }

      const z2 = 0.5;
      macon.wall({
        s0: -0.3,
        s1: 0.3,
        y0: D.yT,
        y1: D.yV,
        d0: z2 - 0.1,
        d1: z2 + 0.14,
        t0: 5,
        t1: 6,
        left: 0,
        right: 0,
        top: 0,
        cs: 22,
      });
      shaft(macon, 0, z2 + 0.2, 0.12, D.yT, D.yV - 0.3, { t0: 5, t1: 6, n: 10 });
      capital(macon, 0, z2 + 0.2, 0.12, D.yV - 0.3, 0.3, { t: 6.1, n: 10, leaves: 4, ab: 1.8 });
    }

    if (low) {
      glacisB(macon, w, y2, y2 + 1.0, -T - 1.75, -T + 0.1, 7.2);
    }

    return macon;
  },
  culee(D, { seed = 27 } = {}) {
    // partie haute du contrefort, au-dessus des tribunes
    const macon = new Mason(seed);
    const w = 0.66;
    const y0 = D.yE - 1.0;
    const y1 = D.yS + 2.0 + D.da;
    const z0 = -2.35;
    const z1 = 0.1;
    macon.block({
      s0: -w,
      s1: w,
      y0,
      y1: y1,
      d0: z0,
      d1: z1,
      t0: 0,
      t1: 8,
      sides: [0, 0, 0, 0],
      cs: 28,
    });
    macon.f = frame(0, 0, 0);
    for (const y of [y0 + (y1 - y0) * 0.5]) {
      stringCourse(macon, -w - 0.02, w + 0.02, y, z0, {
        t0: 4,
        t1: 4.2,
        dir: -1,
        h: 0.16,
        p: 0.1,
        ends: true,
      });
    }

    gablet(macon, w, z0, z1, y1, 1.75, 8.2);
    return macon;
  },
  flyer(D, { seed = 28 } = {}) {
    // z : 0 à l'axe du mur extérieur, W au mur de claire-voie
    const macon = new Mason(seed);
    const zA = 0.1;
    const zB = W - 0.45;
    const yA = D.yS - 0.95 + D.da;
    const yB = D.yS + 3.75 + D.da;
    const L = zB - zA;
    const h = yB - yA;
    const over = 0.42;
    const Le = L + over;
    const R = ((Le * Le + h * h) / (2 * Le)) * 0.985;
    macon.f = { ox: 0, oy: 0, oz: 0, sx: 0, sz: 1, dx: -1, dz: 0 };
    const c = zA + R;
    const yi = (s) => yA + sqrt(max(0, R * R - (c - s) * (c - s)));
    const pe = 0.8;
    const y2A = yA + (R + 0.46) * hypot(1, pe) - pe * R;
    const yt = (s) => y2A + pe * (s - zA);
    const y2B = yt(zB);
    const w = 0.33;
    const nombre = 13; // pe : pente du chaperon, tangent à l'extrados à .46 m au-dessus de l'intrados
    const ring = 0.5;
    for (let i = 0; i < nombre; i++) {
      const a0 = i / nombre;
      const a1 = (i + 1) / nombre;
      const f = (u) => 1 - (1 - u) ** 1.7;
      const s0 = zA + L * a0 ** 1.5;
      const s1 = zA + L * a1 ** 1.5;
      const y00 = yi(s0);
      const y01 = yi(s1);
      const nr = (s) => {
        const x = (s - c) / R;
        const y = sqrt(max(0, 1 - x * x));
        return [x, y];
      };

      const n0 = nr(s0);
      const n1 = nr(s1);
      const e0 = [max(zA, s0 + n0[0] * ring * 0.55), min(yt(s0), y00 + ring * max(n0[1], 0.55))];
      const e1 = [max(zA, s1 + n1[0] * ring * 0.55), min(yt(s1), y01 + ring * max(n1[1], 0.55))];
      macon.stone((i / nombre) * 5, MAT.ASHLAR, [s1, y01 + ring, 0]);
      prism(macon, [[s0, y00], [s1, y01], e1, e0], w, [-(n0[0] + n1[0]) / 2, -(n0[1] + n1[1]) / 2]);
      const d0 = yt(e0[0]) - e0[1];
      const d1 = yt(e1[0]) - e1[1];
      const m = max(1, Math.round((d0 + d1) / 2 / 0.42));
      for (let k = 0; k < m; k++) {
        if (d0 < 0.05 && d1 < 0.05) {
          break;
        }

        const q0 = k / m;
        const q1 = (k + 1) / m;
        macon.stone(5 + ((i + k * 0.6) / nombre) * 3, MAT.ASHLAR, [s1, e1[1] + d1 * q1, 0]);
        prism(
          macon,
          [
            [e0[0], e0[1] + d0 * q0], [e1[0], e1[1] + d1 * q0], [e1[0], e1[1] + d1 * q1],
            [e0[0], e0[1] + d0 * q1],
          ],
          w,
          null,
        );
      }
    }

    const m = 9;
    const distance = hypot(L, y2B - y2A);
    const ux = L / distance;
    const uy = (y2B - y2A) / distance;
    for (let i = 0; i < m; i++) {
      const s0 = lerp(zA - 0.05, zB, i / m);
      const s1 = lerp(zA - 0.05, zB, (i + 1) / m);
      macon.stone(8.4 + i / m, MAT.MOULD, [s1, yt(s1), 0]);
      const q = 0.45;
      const th = 0.17;
      const a = [s0, yt(s0) - 0.02];
      const c1 = [s1, yt(s1) - 0.02];
      for (const sg of [-1, 1]) {
        macon.quad(
          a[0],
          a[1],
          sg * q,
          c1[0],
          c1[1],
          sg * q,
          c1[0] - uy * th * 0.4,
          c1[1] + ux * th * 0.5,
          sg * q,
          a[0] - uy * th * 0.4,
          a[1] + ux * th * 0.5,
          sg * q,
          0,
          0,
          sg,
          0,
        );
        macon.quad(
          a[0],
          a[1] + th * 0.5,
          sg * q,
          c1[0],
          c1[1] + th * 0.5,
          sg * q,
          c1[0],
          c1[1] + th * 1.7,
          0,
          a[0],
          a[1] + th * 1.7,
          0,
          -uy,
          ux,
          sg * 0.5,
          0,
        );
        macon.quad(
          a[0],
          a[1],
          sg * w,
          c1[0],
          c1[1],
          sg * w,
          c1[0],
          c1[1],
          sg * q,
          a[0],
          a[1],
          sg * q,
          0,
          -1,
          0,
          0,
        );
      }
    }

    return macon;
  },

  // ── Chevet ─────────────────────────────────────────────────────────────────
  ambVault(D, { upper = false, seed = 31 } = {}) {
    // origine : centre du rond-point ; travée d'axe +x
    const macon = new Mason(seed + (upper ? 1 : 0));
    const ys = upper ? D.yV : D.yCap;
    const key = upper ? D.yF - 0.72 : D.yT - 0.62;
    const rayon1 = W + 0.55;
    const rayon = R2 - 0.82;
    const angle = PI / 10;
    const C = [
      { x: rayon1 * cos(-angle), z: rayon1 * sin(-angle) },
      { x: rayon * cos(-angle), z: rayon * sin(-angle) },
      { x: rayon * cos(angle), z: rayon * sin(angle) },
      { x: rayon1 * cos(angle), z: rayon1 * sin(angle) },
    ];
    vault(macon, {
      C,
      ys,
      key: { x: ((rayon1 + rayon) / 2) * 0.985, z: 0, y: key },
      edges: [
        { h: key - 0.15, kind: null },
        { h: key - 0.05, kind: 'formeret', out: [0.24, 0], prof: profRib(0.16, 0.16, 3) },
        { h: key - 0.15, kind: 'doubleau' },
        { h: key - 0.35, kind: null, out: [-0.3, 0], stilt: 0.9 },
      ],
      tRib: 3,
      tWeb: 7,
      course: 0.36,
      thick: 0.18,
      ribP: profRib(0.25, 0.28, 5),
      dblP: profDoubleau(0.42, 0.34),
      camber: 0.12,
      keyR: 0.3,
    });
    return macon;
  },
  /** Mur du déambulatoire ouvrant sur une chapelle rayonnante. */
  ambWall(D, { seed = 33, gros = false } = {}) {
    const oCh = D.oCh;
    const macon = new Mason(seed);
    const T = 0.6;
    const G = gros ? { ch: 0.5, sl: 1.35, leaf: 0.5 } : {};
    const ys = D.yCap - 0.2;
    const arc = new Arch(0, 0, ys, 2.35, 1.12);
    macon.wall({
      s0: -oCh / 2,
      s1: oCh / 2,
      y0: GND,
      y1: 0,
      d0: -T,
      d1: T,
      t0: 0,
      t1: 1,
      cs: 2,
      left: 0,
      right: 0,
      ...G,
    });
    macon.wall({
      s0: -oCh / 2,
      s1: oCh / 2,
      y0: 0,
      y1: D.yT,
      d0: -T,
      d1: T,
      ops: [arc.hole(0.52)],
      t0: 1,
      t1: 10,
      cs: 23,
      left: 0,
      right: 0,
      ...G,
    }); // les bouts sont parementés : la chapelle de la pointe reste seule des années
    archRing(macon, arc, profArcade(1.2, 0.55, 0.3, 0.085), {
      t0: 6,
      t1: 8,
      n: gros ? 6 : 10,
      jambs: true,
      jt0: 1,
      jt1: 6,
      ...(gros && { jh: 1.0 }),
    });
    stringCourse(macon, -oCh / 2, oCh / 2, D.yT - 0.1, -T, {
      t0: 9.6,
      t1: 10,
      dir: -1,
      h: 0.22,
      p: 0.13,
    });
    return macon;
  },
  /**
   * Chapelle rayonnante : cinq pans, voûte en éventail d'ogives. Origine : milieu du mur du
   * déambulatoire, -z = dehors.
   */
  chapel(D, { seed = 34, gros = false } = {}) {
    // gros : de plus gros blocs, et un lit sur deux qui traverse ; celle de la pointe se pose à la
    // main, pierre par pierre
    const G = gros ? { ch: 0.5, sl: 1.6, leaf: 0.36, parpaing: true } : {};
    const macon = new Mason(seed);
    const r = 3.15;
    const T = 0.42;
    const y1 = D.yCap + 1.55;
    const zc = -0.35;
    const ex = T * Math.tan(PI / 10); // ex : retour d'angle, pour que deux pans se touchent dehors
    const nombre = 5;
    const an = (i) => PI + (PI * i) / nombre;
    const pt = (i, q = r) => [q * cos(an(i)), zc + q * sin(an(i))];
    const arc = new Arch(0, 2.3 - 0.35 * D.q, D.yCap - 0.85 + 0.25 * D.q, 0.52, 1.45);
    for (let i = 0; i < nombre; i++) {
      const p = pt(i);
      const q = pt(i + 1);
      const distance = hypot(q[0] - p[0], q[1] - p[1]);
      macon.f = frameAB(p[0], p[1], q[0], q[1]);
      const f = macon.f;
      const mx = (p[0] + q[0]) / 2;
      const mz = (p[1] + q[1]) / 2 - zc;
      const inw = -(f.dx * mx + f.dz * mz);
      const sens = inw > 0 ? 1 : -1; // d vers l'intérieur
      macon.f = { ...f, ox: (p[0] + q[0]) / 2, oz: (p[1] + q[1]) / 2 };
      if (sens < 0) {
        macon.f.sx *= -1;
        macon.f.sz *= -1;
        macon.f.dx *= -1;
        macon.f.dz *= -1;
      }

      const o = (i / nombre) * 0.3;
      plinth(macon, -distance / 2 - 0.1, distance / 2 + 0.1, -T, o, 1);
      macon.wall({
        s0: -distance / 2 - ex,
        s1: distance / 2 + ex,
        y0: GND,
        y1: arc.y0,
        d0: -T,
        d1: T,
        t0: o,
        t1: 3,
        cs: 2,
        top: 0,
        ...G,
      });
      macon.wall({
        s0: -distance / 2 - ex,
        s1: distance / 2 + ex,
        y0: arc.y0,
        y1,
        d0: -T,
        d1: T,
        ops: [arc.hole(0.205)],
        t0: 3,
        t1: 8,
        cs: 35,
        ...G,
      });
      archRing(macon, arc, profWindow(T, -0.05, -T, 0.24, 0.16, 0.28, 0.055, 3), {
        t0: 5.6,
        t1: 6.6,
        n: gros ? 3 : 5,
        jambs: true,
        jt0: 3,
        jt1: 5.6,
        ...(gros && { jh: 1.0 }),
      });
      sill(macon, arc, T, -T, 0.24, 0.16, -0.05, 3.1);
      if (gros) {
        macon.forms.push({ kind: 'arc', A: arc, d: 0.04, w: 0.5, f: { ...macon.f } });
      } // un petit cintre par fenêtre

      macon.pane(arc, -0.05, 'chapelle');
      hood(macon, arc, 0.46, -T, 6.7);
      stringCourse(macon, -distance / 2, distance / 2, arc.y0 - 0.2, -T, {
        t0: 3,
        t1: 3.2,
        dir: -1,
        h: 0.17,
        p: 0.1,
      });
      cornice(macon, -distance / 2 - ex, distance / 2 + ex, y1, -T, 8, 8.6, -1, Math.tan(PI / 10));
    }

    macon.f = frame(0, 0, 0);
    for (let i = 1; i < nombre; i++) {
      const angle = an(i);
      const x = cos(angle);
      const z = sin(angle);
      macon.f = { ox: r * x, oy: 0, oz: zc + r * z, sx: -z, sz: x, dx: -x, dz: -z };
      macon.f = { ...macon.f, sx: macon.f.dz, sz: -macon.f.dx };
      macon.block({
        s0: -0.3,
        s1: 0.3,
        y0: GND,
        y1: y1 - 1.5,
        d0: -T - 0.62,
        d1: -T + 0.05,
        t0: 0,
        t1: 6,
        sides: [0, 0, 0, 2],
        cs: 2,
        sl: 0.7,
        ...(gros && { ch: 0.5, seule: true }),
      });
      glacisB(macon, 0.3, y1 - 1.5, y1 - 0.75, -T - 0.62, -T + 0.05, 6.2);
      const q = r - T - 0.12;
      macon.f = frame(0, 0, 0);
      shaft(macon, q * x, zc + q * z, 0.085, 0, D.yCap - 1.5, { t0: 0, t1: 5, n: 8 });
      capital(macon, q * x, zc + q * z, 0.085, D.yCap - 1.5, 0.3, {
        t: 5.2,
        n: 8,
        leaves: 4,
        ab: 1.8,
      });
    }

    macon.f = frame(0, 0, 0);
    const q = r - T - 0.1;
    const C = Array.from({ length: nombre + 1 }, (_, i) => ({
      x: q * cos(an(i)),
      z: zc + q * sin(an(i)),
    }));
    C[0].z = C[nombre].z = -0.5;
    const liste = [];
    for (let i = 0; i < nombre; i++) {
      const angle = an(i + 0.5);
      liste.push({
        h: D.yCap + 1.02,
        kind: 'formeret',
        stilt: 0.5,
        out: [cos(angle) * 0.15, sin(angle) * 0.15],
        prof: profRib(0.13, 0.13, 3),
      });
    }

    liste.push({ h: 1, skip: true });
    vault(macon, {
      C,
      ys: D.yCap - 1.2,
      key: { x: 0, z: -0.6, y: D.yCap + 3.12 - 0.5 * D.q },
      edges: liste,
      ribSkip: [1, 0, 0, 0, 0, 1],
      t0: 9,
      tRib: 2,
      tWeb: 4,
      course: gros ? 0.55 : 0.34,
      ...(gros && { long: 1.3, nerf: 0.95 }),
      thick: 0.16,
      ribP: profRib(0.2, 0.22, 4),
      camber: 0.1,
      keyR: 0.24,
    });
    // glacis de couverture en dalles
    const yb = y1 + 0.32;
    const yt = D.yT - 0.35;
    for (let i = 0; i < nombre; i++) {
      const p = pt(i, r + T + 0.16);
      const q2 = pt(i + 1, r + T + 0.16);
      const m = 7;
      for (let k = 0; k < m; k++) {
        const u0 = k / m;
        const u1 = (k + 1) / m;
        macon.stone(16 + k + i * 0.1, MAT.ASHLAR, [
          lerp(p[0], 0, u1), lerp(yb, yt, u1), lerp(p[1], -0.5, u1),
        ]);
        const A0 = [lerp(p[0], 0, u0), lerp(yb, yt, u0) + 0.06, lerp(p[1], -0.5, u0)];
        const B0 = [lerp(q2[0], 0, u0), A0[1], lerp(q2[1], -0.5, u0)];
        const A1 = [lerp(p[0], 0, u1), lerp(yb, yt, u1), lerp(p[1], -0.5, u1)];
        const B1 = [lerp(q2[0], 0, u1), A1[1], lerp(q2[1], -0.5, u1)];
        const nx = (p[0] + q2[0]) / 2;
        const nz = (p[1] + q2[1]) / 2 + 0.5;
        const h = yt - yb;
        const distance = hypot(nx, nz);
        macon.quad(
          ...A0,
          ...B0,
          ...B1,
          ...A1,
          (nx / distance) * h,
          distance,
          (nz / distance) * h,
          0,
        );
        if (macon.sid && k < m - 1) {
          macon.quad(
            B1[0],
            B1[1] - 0.1,
            B1[2],
            A1[0],
            A1[1] - 0.1,
            A1[2],
            ...A1,
            ...B1,
            -nx,
            0,
            -nz,
            2,
          );
        }

        macon.quad(
          A0[0],
          A0[1] - 0.1,
          A0[2],
          B0[0],
          B0[1] - 0.1,
          B0[2],
          ...B0,
          ...A0,
          nx,
          0,
          nz,
          0,
        );
      }
    }

    return macon;
  },

  // ── Transept ───────────────────────────────────────────────────────────────
  /** Travée extérieure du transept : deux étages de fenêtres, du sol au triforium. */
  transWall(D, { L: longueur = M, seed = 41 } = {}) {
    const macon = new Mason(seed);
    const T = 0.65;
    const y1 = D.yF;
    const k = 1.4;
    const a = 1.15;
    const arc = new Arch(0, 2.75, D.yCap + 0.9 - a * sqrt(2 * k - 1) + 0.6 + 0.5 * D.q, a, k);
    const B = new Arch(0, D.yT + 1.0 - 0.3 * D.q, D.yF - 1.1 - a * sqrt(2 * k - 1), a, k);
    plinth(macon, -longueur / 2, longueur / 2, -T, 0, 1);
    macon.wall({
      s0: -longueur / 2,
      s1: longueur / 2,
      y0: GND,
      y1: arc.y0,
      d0: -T,
      d1: T,
      t0: 0,
      t1: 1.6,
      cs: 2,
      top: 0,
    });
    macon.wall({
      s0: -longueur / 2,
      s1: longueur / 2,
      y0: arc.y0,
      y1: B.y0,
      d0: -T,
      d1: T,
      ops: [arc.hole(0.378)],
      t0: 1.6,
      t1: 6,
      cs: 42,
      top: 0,
    });
    macon.wall({
      s0: -longueur / 2,
      s1: longueur / 2,
      y0: B.y0,
      y1,
      d0: -T,
      d1: T,
      ops: [B.hole(0.378)],
      t0: 6,
      t1: 10,
      cs: 43,
      top: 0,
    });
    let j = [1.6, 3.4, 4.6, 6, 7.8, 9];
    for (const q of [arc, B]) {
      archRing(macon, q, profWindow(T, -0.1, -T, 0.42, 0.28), {
        t0: j[1],
        t1: j[2],
        n: 7,
        jambs: true,
        jt0: j[0],
        jt1: j[1],
      });
      sill(macon, q, T, -T, 0.42, 0.28, -0.1, j[0]);
      macon.pane(q, -0.1, 'basse', undefined, 0.42);
      hood(macon, q, 0.62, -T, j[2]);
      j = j.slice(3);
    }

    for (const [y, t] of [[arc.y0 - 0.24, 1.6], [D.yT - 0.1, 5.6]]) {
      stringCourse(macon, -longueur / 2, longueur / 2, y, -T, {
        t0: t,
        t1: t + 0.3,
        dir: -1,
        h: 0.2,
        p: 0.12,
      });
      stringCourse(macon, -longueur / 2, longueur / 2, y, T, {
        t0: t,
        t1: t + 0.3,
        h: 0.18,
        p: 0.11,
      });
    }

    return macon;
  },
  xPier(D, { seed = 44 } = {}) {
    // pile de croisée
    const macon = new Mason(seed);
    const w = 0.95;
    const y1 = D.yS;
    macon.block({
      s0: -w - 0.25,
      s1: w + 0.25,
      y0: GND,
      y1: 0.35,
      d0: -w - 0.25,
      d1: w + 0.25,
      t0: 0,
      t1: 1,
      cs: 2,
    });
    macon.block({
      s0: -w,
      s1: w,
      y0: 0.35,
      y1: y1,
      d0: -w,
      d1: w,
      t0: 1,
      t1: 12,
      cs: 45,
      ch: 0.42,
      sl: 0.95,
    });
    const rings = [D.yCap, D.yT + 0.05, D.yF + 0.03, D.yC + 0.04];
    for (let q = 0; q < 4; q++) {
      const cosinus = cos((q * PI) / 2);
      const sinus = sin((q * PI) / 2);
      const R = (x, z) => [x * cosinus - z * sinus, x * sinus + z * cosinus];
      for (const [x, z, r] of [
        [0, w + 0.1, 0.21], [-0.42, w + 0.06, 0.15], [0.42, w + 0.06, 0.15],
        [w - 0.02, w - 0.02, 0.17], [-0.72, w + 0.02, 0.1], [0.72, w + 0.02, 0.1],
      ]) {
        const p = R(x, z);
        base(macon, p[0], p[1], r, 0.35, 0.55, { t: 1.2, n: 10, sq: 1.3 });
        shaft(macon, p[0], p[1], r, 0.9, y1 - 0.75, { t0: 1.4, t1: 11, n: 10, rings });
        capital(macon, p[0], p[1], r, y1 - 0.75, 0.75, {
          t: 12,
          n: 10,
          leaves: 4,
          flare: 1.5,
          ab: 1.55,
        });
      }
    }

    return macon;
  },
  xArch(D, { seed = 46, L: longueur = 2 * W } = {}) {
    // arc de croisée, porte le comble
    const macon = new Mason(seed);
    const a = W - 1.12;
    const ap = D.H - 0.55;
    const h = ap - D.yS;
    const k = ((h / a) ** 2 + 1) / 2;
    const arc = new Arch(0, D.yS, D.yS, a, k);
    archRing(macon, arc, profArcade(1.5, 0.8, 0.46, 0.12, 6), { t0: 0, t1: 6, n: 20, segs: 1 });
    macon.wall({
      s0: -longueur / 2,
      s1: longueur / 2,
      y0: D.yS,
      y1: D.yW + 0.5,
      d0: -0.75,
      d1: 0.75,
      ops: [arc.hole(0.74)],
      t0: 1,
      t1: 9,
      cs: 47,
      top: 0,
    });
    return macon;
  },
  /** Façade du transept : portail, lancettes, rose. */
  transEnd(D, { seed = 48 } = {}) {
    const L = 2 * W + 1.3;
    const macon = new Mason(seed);
    const T = 0.8;
    const y1 = D.yW;
    const R = roseSpec(D);
    const k = 1.35;
    const la = 0.82;
    const l0 = D.yT - 1.2 + 1.35 * D.q;
    const l1 = D.yF - 1.0;
    const yp = porteTr(D).ys;
    const liste = [-3.6, -1.2, 1.2, 3.6].map(
      (x) => new Arch(x, l0, l1 - la * sqrt(2 * k - 1), la, k),
    );
    const door = new Arch(0, 0, yp, 1.75, 1.35);
    const side = [-4.55, 4.55].map((x) => new Arch(x, 2.6, 5.0, 0.8, 1.4));
    plinthOp(macon, -L / 2, L / 2, -T, [[-3.2, 3.2]], 0);
    macon.wall({
      s0: -L / 2,
      s1: L / 2,
      y0: GND,
      y1: 0,
      d0: -T,
      d1: T,
      t0: 0,
      t1: 0.6,
      cs: 2,
      top: 0,
    });
    macon.wall({
      s0: -L / 2,
      s1: L / 2,
      y0: 0,
      y1: l0,
      d0: -T,
      d1: T,
      ops: [{ ...door.hole(0.2), vis: 0 }, ...side.map((element) => element.hole(0.268))],
      t0: 0.6,
      t1: 6,
      cs: 49,
      top: 0,
    });
    macon.wall({
      s0: -L / 2,
      s1: L / 2,
      y0: l0,
      y1: R.y - R.r - 0.8,
      d0: -T,
      d1: T,
      ops: liste.map((element) => element.hole(0.268)),
      t0: 6,
      t1: 10,
      cs: 50,
      top: 0,
    });
    const rh = {
      s: 0,
      y0: R.y - R.r - 0.8,
      y1: R.y + R.r + 0.6,
      half: (y) => sqrt(max(0, (R.r + 0.6) ** 2 - (y - R.y) ** 2)),
    };
    macon.wall({
      s0: -L / 2,
      s1: L / 2,
      y0: R.y - R.r - 0.8,
      y1,
      d0: -T,
      d1: T,
      ops: [rh],
      t0: 10,
      t1: 17,
      cs: 51,
      top: 0,
    });
    for (const q of side) {
      archRing(macon, q, profWindow(T, -0.1, -T, 0.3, 0.3), {
        t0: 2.6,
        t1: 3.4,
        n: 6,
        jambs: true,
        jt0: 1.4,
        jt1: 2.6,
      });
      sill(macon, q, T, -T, 0.3, 0.3, -0.1, 1.4);
      macon.pane(q, -0.1, 'tribune');
      hood(macon, q, 0.56, -T, 3.5);
    }

    for (const q of liste) {
      archRing(macon, q, profWindow(T, -0.1, -T, 0.3, 0.3), {
        t0: 8.2,
        t1: 9.4,
        n: 6,
        jambs: true,
        jt0: 6,
        jt1: 8.2,
      });
      sill(macon, q, T, -T, 0.3, 0.3, -0.1, 6);
      macon.pane(q, -0.1, 'lancette');
      hood(macon, q, 0.56, -T, 9.5);
    }

    for (const x of [-4.8, -2.4, 0, 2.4, 4.8]) {
      for (const [z, dn] of [[-T - 0.08, -1], [T + 0.08, 1]]) {
        base(macon, x, z, 0.1, l0, 0.3, { t: 6.2, n: 8, plinth: 0 });
        shaft(macon, x, z, 0.1, l0 + 0.3, l1 - 1.55, { t0: 6.2, t1: 8, n: 8 });
        capital(macon, x, z, 0.1, l1 - 1.55, 0.35, { t: 8.1, n: 8, leaves: 4, ab: 1.8 });
      }
    }

    portal(macon, D, {
      s: 0,
      w: 1.75,
      ys: yp,
      z: -T,
      orders: 3,
      step: 0.32,
      t0: 0.6,
      t1: 6,
      zi: T,
    });
    {
      // avant-corps qui porte les voussures, sous un gâble à rampants
      const arc = new Arch(0, 0, yp, 1.75 + 0.32 * 3, 1.35);
      const zf = -T - 0.36 * 3 + 0.245;
      const w = 3.3;
      const ye = yp + 0.75;
      const ya = yp + 4.85;
      const op = { s: 0, y0: 0, y1: arc.top(0), half: (y) => arc.half(y, 0) };
      const q = { d0: zf, d1: -T + 0.02, front: -1, left: 0, right: 0, ch: 0.4 };
      macon.wall({ ...q, s0: -w, s1: w, y0: GND, y1: 0, t0: 0, t1: 0.5, top: 0, cs: 2 });
      macon.wall({ ...q, s0: -w, s1: w, y0: 0, y1: ye, ops: [op], t0: 0.8, t1: 4.2, cs: 54 });
      macon.wall({
        ...q,
        s0: -w,
        s1: w,
        y0: ye,
        y1: ya,
        ops: [op],
        clip: { s: 0, half: (y) => max(0, w * (1 - (y - ye) / (ya - ye))) },
        t0: 4.2,
        t1: 6.6,
        cs: 57,
      });
      plinth(macon, -w, -2.78, zf, 0.1, 1, -1, -T - zf);
      plinth(macon, 2.78, w, zf, 0.1, 1, 1, -T - zf);
      hood(macon, arc, 0.13, zf, 6.5);
      const F0 = macon.f;
      const dc = (zf - T) / 2;
      const h = (-T - zf) / 2;
      macon.f = { ...F0, ox: F0.ox + F0.dx * dc, oz: F0.oz + F0.dz * dc };
      rake(macon, w, ye, ya, h, 6.7);
      for (const sg of [-1, 1]) {
        macon.stone(6.65, MAT.MOULD);
        macon.box(
          min(sg * (w - 0.3), sg * (w + 0.2)),
          max(sg * (w - 0.3), sg * (w + 0.2)),
          ye - 0.3,
          ye + 0.15,
          -h - 0.13,
          h,
          [0, 0, 0, 0, 0, 2],
        );
      }

      fleuron(macon, 0, ya + 0.28, -h + 0.1, 0.17, 7.8);
      macon.f = F0;
    }

    rose(macon, R, T, { t0: 10.6, t1: 15.4, t2: 17 });
    macon.pane({ s: 0, y: R.y, r: R.r }, -0.02, 'rose', 0);
    for (const [y, t] of [[l0 - 0.22, 6], [R.y - R.r - 1.0, 10], [R.y + R.r + 0.75, 16]]) {
      stringCourse(macon, -L / 2, L / 2, y, -T, { t0: t, t1: t + 0.4, dir: -1, h: 0.24, p: 0.16 });
      if (t < 12) {
        stringCourse(macon, -L / 2, L / 2, y, T, { t0: t, t1: t + 0.4, h: 0.2, p: 0.12 });
      }
    }

    return macon;
  },
  /** Pignon : ferme la charpente. */
  gable(D, { seed = 52, half = W + 0.95 } = {}) {
    const macon = new Mason(seed);
    const T = 0.5;
    const y0 = D.yW;
    const y1 = D.ridge + 0.5;
    const sl = (y1 - y0) / half;
    const cl = { s: 0, half: (y) => max(0, half - (y - y0) / sl) };
    const O = { y: y0 + 3.6, r: 1.15 };
    const oh = {
      s: 0,
      y0: O.y - O.r - 0.3,
      y1: O.y + O.r + 0.3,
      half: (y) => sqrt(max(0, (O.r + 0.3) ** 2 - (y - O.y) ** 2)),
    };
    macon.wall({
      s0: -half,
      s1: half,
      y0,
      y1,
      d0: -T,
      d1: T,
      ops: [oh],
      clip: cl,
      t0: 0,
      t1: 9,
      cs: 53,
    });
    const nombre = 16;
    for (let i = 0; i < nombre; i++) {
      macon.stone(2 + (1 + sin(((i + 0.5) / nombre) * 2 * PI)) * 1.5, MAT.MOULD);
      macon.sweep(
        (f, d) => {
          const angle = f * 2 * PI;
          const rayon = O.r + d;
          return [rayon * cos(angle), O.y + rayon * sin(angle), cos(angle), sin(angle)];
        },
        i / nombre,
        (i + 1) / nombre,
        2,
        profSmall(2 * T, 0.32, 0.09, 4),
        (2 * PI * O.r) / nombre,
        { deb: 0.05 },
      );
    }

    roseBars(macon, { y: O.y, r: O.r }, 0.16, 6, 5.2);
    macon.pane({ s: 0, y: O.y, r: O.r }, 0, 'rose', 0);
    rake(macon, half, y0, y1, T, 9);
    fleuron(macon, 0, y1 + 0.3, 0, 0.34, 10.2);
    return macon;
  },
  turret(D, { seed = 54 } = {}) {
    // contrefort d'angle du transept coiffé d'un pinacle octogonal
    const macon = new Mason(seed);
    const w = 1.15;
    const y1 = D.yC + 1;
    const y2 = D.yW + 1.2;
    plinth4(macon, w, 0);
    macon.block({ s0: -w, s1: w, y0: GND, y1: D.yT, d0: -w, d1: w, t0: 0, t1: 4, cs: 2 });
    stringCourse4(macon, w, D.yT - 0.2, 4);
    const w2 = w - 0.12;
    macon.block({ s0: -w2, s1: w2, y0: D.yT, y1: y1, d0: -w2, d1: w2, t0: 4, t1: 8, cs: 55 });
    stringCourse4(macon, w2, y1 - 0.2, 8);
    const w3 = w2 - 0.12;
    macon.block({ s0: -w3, s1: w3, y0: y1, y1: y2, d0: -w3, d1: w3, t0: 8, t1: 12, cs: 56 });
    stringCourse4(macon, w3, y2 - 0.2, 12);
    octTop(macon, 0, 0, w3 * 0.92, y2 + 0.05, 2.6, 4.6, 12.2, 15);
    return macon;
  },
};

// ── Détails communs ──────────────────────────────────────────────────────────
export function plinth(b, s0, s1, z, t, dir = 1, wrap = false, prof = 2.4) {
  // soubassement en saillie à glacis, face extérieure (-z) ; wrap : retours des deux côtés, ou d'un
  // seul (-1, 1)
  if (b.sid) {
    relief(b, [[GND, 0], [GND, 0.16], [0.35, 0.16], [0.55, 0]], s0, s1, z, -1, MAT.ASHLAR);
    return;
  }

  b.lie = 1;
  const p = 0.16;
  const y0 = GND;
  const y1 = 0.35;
  const nombre = max(1, Math.round((s1 - s0) / 1.0));
  for (let i = 0; i < nombre; i++) {
    const a = lerp(s0, s1, i / nombre);
    const c = lerp(s0, s1, (i + 1) / nombre);
    for (let k = 0; k < 2; k++) {
      const hauteur = lerp(y0, y1, k / 2);
      const yb = lerp(y0, y1, (k + 1) / 2);
      b.stone(t + (k + i / nombre) * 0.1, MAT.ASHLAR);
      b.quad(c, hauteur, z - p, a, hauteur, z - p, a, yb, z - p, c, yb, z - p, 0, 0, -1, 0);
    }

    b.stone(t + 0.25, MAT.ASHLAR);
    b.quad(c, y1, z - p, a, y1, z - p, a, y1 + 0.2, z, c, y1 + 0.2, z, 0, 0.16, -0.2, 0);
  }

  if (wrap) {
    for (const sg of [-1, 1]) {
      if (wrap !== true && wrap !== sg) {
        continue;
      }

      const s = sg < 0 ? s0 : s1;
      const d1 = z + prof;
      b.stone(t + 0.1, MAT.ASHLAR);
      b.quad(
        s + sg * p,
        y0,
        z - p,
        s + sg * p,
        y0,
        d1,
        s + sg * p,
        y1,
        d1,
        s + sg * p,
        y1,
        z - p,
        sg,
        0,
        0,
        0,
      );
      b.quad(
        s + sg * p,
        y1,
        z - p,
        s + sg * p,
        y1,
        d1,
        s,
        y1 + 0.2,
        d1,
        s,
        y1 + 0.2,
        z,
        sg * 0.2,
        0.16,
        0,
        0,
      );
      b.quad(s, y0, z - p, s + sg * p, y0, z - p, s + sg * p, y1, z - p, s, y1, z - p, 0, 0, -1, 0);
      {
        const V = (q, y, d, n) => b.v(q, y, d, n[0], n[1], n[2], 1, 1, 1, 1);
        const n = [0, 0.16, -0.2];
        const e = [0, 0, 1];
        b.tri(V(s + sg * p, y1, z - p, n), V(s, y1, z - p, n), V(s, y1 + 0.2, z, n), 0);
        b.quadI(
          V(s, y0, d1, e),
          V(s + sg * p, y0, d1, e),
          V(s + sg * p, y1, d1, e),
          V(s, y1 + 0.2, d1, e),
          0,
        );
      }
    }
  }

  b.lie = 0;
}

/** Soubassement d'un massif carré isolé, retourné d'onglet sur les quatre faces. */
export function plinth4(b, w, t) {
  const p = 0.16;
  const y0 = GND;
  const y1 = 0.35;
  const F = b.f;
  const q = w + p;
  const ym = (y0 + y1) / 2;
  for (let i = 0; i < 4; i++) {
    const repere = frame(0, 0, (i * PI) / 2);
    b.f = { ...repere, ox: F.ox, oy: F.oy, oz: F.oz };
    for (let k = 0; k < 2; k++) {
      for (let j = 0; j < 2; j++) {
        const a = lerp(-q, q, (j + (j && k ? 0.12 : 0)) / 2);
        const c = lerp(-q, q, (j + 1 + (!j && k ? 0.12 : 0)) / 2);
        const ya = k ? ym : y0;
        const yb = k ? y1 : ym;
        b.stone(t + k * 0.1 + j * 0.02, MAT.ASHLAR);
        b.quad(a, ya, q, c, ya, q, c, yb, q, a, yb, q, 0, 0, 1, 0);
      }
    }

    b.stone(t + 0.25, MAT.ASHLAR);
    b.quad(-q, y1, q, q, y1, q, w, y1 + 0.2, w, -w, y1 + 0.2, w, 0, 0.16, 0.2, 0);
  }

  b.f = F;
}

function plinthOp(macon, s0, s1, z, gaps, t) {
  let a = s0;
  for (const [g0, g1] of gaps) {
    plinth(macon, a, g0, z, t);
    a = g1;
  }

  plinth(macon, a, s1, z, t);
}

/** Appui de fenêtre en glacis, des deux côtés du vitrage. */
export function sill(b, A, zi, zo, si, so, zg, t) {
  b.stone(t, MAT.MOULD, [A.s, A.y0, 0]);
  const y = A.y0;
  const e = 0.006;
  b.quad(
    A.s - A.a - si,
    y - e,
    zi,
    A.s + A.a + si,
    y - e,
    zi,
    A.s + A.a,
    y + 0.34,
    zg + 0.06,
    A.s - A.a,
    y + 0.34,
    zg + 0.06,
    0,
    1,
    0.8,
    0,
  );
  b.quad(
    A.s + A.a + so,
    y - e,
    zo,
    A.s - A.a - so,
    y - e,
    zo,
    A.s - A.a,
    y + 0.34,
    zg - 0.06,
    A.s + A.a,
    y + 0.34,
    zg - 0.06,
    0,
    1,
    -0.8,
    0,
  );
  if (b.sid) {
    b.quad(
      A.s - A.a,
      y + 0.34,
      zg + 0.06,
      A.s + A.a,
      y + 0.34,
      zg + 0.06,
      A.s + A.a,
      y + 0.34,
      zg - 0.06,
      A.s - A.a,
      y + 0.34,
      zg - 0.06,
      0,
      1,
      0,
      2,
    );
  }
}

/** Archivolte extérieure en larmier au-dessus d'une baie. */
export function hood(b, A, d, z, t) {
  b.lie = 1;
  const p = 0.1;
  const liste = [
    [[d, z, 0, -1], [d, z - p, -0.2, -1]], [[d, z - p, -1, -0.3], [d + 0.1, z - p, 0, -1]],
    [[d + 0.1, z - p, 0.7, -0.7], [d + 0.17, z, 0.7, -0.7]],
  ].map((element) => element.map((q) => [q[0], q[1], q[2], q[3]]));
  const L = A.arcLen();
  const nombre = 5;
  for (let i = 0; i < nombre; i++) {
    for (const sd of [-1, 1]) {
      b.stone(t + i * 0.06, MAT.MOULD);
      b.sweep(
        A.arcPos(sd),
        i / nombre,
        (i + 1) / nombre,
        2,
        [
          [[d, z, -1, 0], [d, z - p, -1, 0]], [[d, z - p, 0, -1], [d + 0.09, z - p, 0, -1]],
          [[d + 0.09, z - p, 0.6, -0.8], [d + 0.18, z, 0.6, -0.8]],
        ],
        L / nombre,
        {},
      );
    }
  }

  b.lie = 0;
}

/**
 * Corniche à modillons. dir : côté de la saillie ; mi : onglet aux deux bouts (tangente du
 * demi-angle avec le pan voisin).
 */
export function cornice(b, s0, s1, y, z, t0, t1, dir = -1, mi = 0) {
  const D = (q) => z + dir * q;
  const m = max(1, Math.round((s1 - s0) / 0.95));
  const A = (i, q) => lerp(s0, s1, i / m) - (i ? 0 : mi * q);
  const C = (i, q) => lerp(s0, s1, (i + 1) / m) + (i === m - 1 ? mi * q : 0);
  const bande = (i) => (y0, q0, y1, q1, ny, nd, g) =>
    b.quad(
      A(i, q0),
      y + y0,
      D(q0),
      C(i, q0),
      y + y0,
      D(q0),
      C(i, q1),
      y + y1,
      D(q1),
      A(i, q1),
      y + y1,
      D(q1),
      0,
      ny,
      nd * dir,
      g,
    );
  const lit = [];
  if (b.sid) {
    for (let i = 0; i < m; i++) {
      /* pierre par pierre, le lit des modillons est un vrai lit, qui traverse le mur */ b.stone(
        lerp(t0, t1, (i / m) * 0.4),
        MAT.ASHLAR,
        [(A(i, 0) + C(i, 0)) / 2, y + 0.26, z],
      );
      lit.push(b.stones - 1);
      const f = bande(i);
      f(0, 0, 0.26, 0, 0, 1, 0);
      f(0.26, 0, 0.26, -0.8, 1, 0, 2);
      f(0.26, -0.8, 0, -0.8, 0, -1, 0);
      f(0, -0.8, 0, 0, -1, 0, 2);
    }
  }

  b.lie = 1;
  const nombre = max(2, Math.round((s1 - s0) / 0.52));
  for (let i = 0; i < nombre; i++) {
    const s = lerp(s0, s1, (i + 0.5) / nombre);
    const w = 0.1;
    b.hote = lit[Math.min(m - 1, Math.floor(((i + 0.5) / nombre) * m))] ?? null;
    b.stone(lerp(t0, t1, (i / nombre) * 0.5), MAT.MOULD, [s, y + 0.3, z]);
    const liste = [[0, y - 0.02], [0.1, y + 0.02], [0.24, y + 0.17], [0.26, y + 0.26]];
    for (let k = 0; k < 3; k++) {
      const A = liste[k];
      const B = liste[k + 1];
      const ny = -(B[0] - A[0]);
      const nd = B[1] - A[1];
      b.quad(
        s - w,
        A[1],
        D(A[0]),
        s + w,
        A[1],
        D(A[0]),
        s + w,
        B[1],
        D(B[0]),
        s - w,
        B[1],
        D(B[0]),
        0,
        ny,
        dir * nd,
        1,
      );
    }

    for (const sg of [-1, 1]) {
      const c = b.v(s + sg * w, y + 0.26, D(0), sg, 0, 0, 1, 1, 1, 1);
      const v = liste.map((p) => b.v(s + sg * w, p[1], D(p[0]), sg, 0, 0, 1, 1, 1, 1));
      for (let k = 0; k < 3; k++) {
        b.tri(c, v[k], v[k + 1], 1);
      }
    }
  }

  b.hote = null;
  for (let i = 0; i < m; i++) {
    const f = bande(i);
    if (!b.sid) {
      b.lie = 1;
      b.stone(lerp(t0, t1, (i / m) * 0.5), MAT.ASHLAR);
      f(-0.12, -0.004, 0.27, -0.004, 0, 1, 0);
    }

    b.lie = 0; // le mur monte derrière les modillons
    b.stone(lerp(t0 + (t1 - t0) * 0.5, t1, i / m), MAT.MOULD, [
      (A(i, 0) + C(i, 0)) / 2, y + 0.6, z,
    ]);
    if (b.sid) {
      f(0.26, -0.8, 0.26, 0, -1, 0, 2);
      f(0.62, -0.8, 0.26, -0.8, 0, -1, 2);
    }

    f(0.26, 0, 0.26, 0.3, -1, 0, 0);
    f(0.26, 0.3, 0.36, 0.3, 0, 1, 0);
    f(0.36, 0.3, 0.52, 0.38, -0.3, 1, 0);
    f(0.52, 0.38, 0.6, 0.36, 0.2, 1, 0);
    f(0.6, 0.36, 0.62, -0.8, 1, 0, 0);
  }
}

export function glacisB(b, w, y0, y1, zLow, zHigh, t) {
  // retraite de contrefort : bas vers -z
  if (b.sid) {
    const W = w + 0.03;
    const z0 = zLow - 0.05;
    for (let i = 0; i < 2; i++) {
      const za = lerp(z0, zHigh, i / 2);
      const zb = lerp(z0, zHigh, (i + 1) / 2);
      const ya = lerp(y0, y1, i / 2) + 0.05;
      const yb = lerp(y0, y1, (i + 1) / 2) + 0.05;
      const y = y0 - 0.03;
      b.stone(t + i * 0.05, MAT.ASHLAR);
      b.quad(W, ya, za, -W, ya, za, -W, yb, zb, W, yb, zb, 0, zHigh - zLow, -(y1 - y0), 0);
      b.quad(W, y, za, -W, y, za, -W, ya, za, W, ya, za, 0, 0, -1, 0);
      b.quad(-W, y, zb, W, y, zb, W, yb, zb, -W, yb, zb, 0, 0, 1, 2);
    }

    return;
  }

  b.stone(t, MAT.ASHLAR, [0, y1, zLow]);
  const o = 0.05;
  const W = w + 0.03;
  const nombre = 2;
  for (let i = 0; i < nombre; i++) {
    const u0 = i / nombre;
    const u1 = (i + 1) / nombre;
    b.stone(t + i * 0.05, MAT.ASHLAR);
    const za = lerp(zLow - o, zHigh, u0);
    const zb = lerp(zLow - o, zHigh, u1);
    const ya = lerp(y0, y1, u0) + 0.05;
    const yb = lerp(y0, y1, u1) + 0.05;
    b.quad(W, ya, za, -W, ya, za, -W, yb, zb, W, yb, zb, 0, zHigh - zLow, -(y1 - y0), 0);
  }

  b.quad(
    W,
    y0 - 0.08,
    zLow - o,
    -W,
    y0 - 0.08,
    zLow - o,
    -W,
    y0 + 0.05,
    zLow - o,
    W,
    y0 + 0.05,
    zLow - o,
    0,
    0,
    -1,
    0,
  );
  b.quad(
    -W,
    y0 - 0.08,
    zLow - o,
    W,
    y0 - 0.08,
    zLow - o,
    W,
    y0 - 0.08,
    zLow + 0.06,
    -W,
    y0 - 0.08,
    zLow + 0.06,
    0,
    -1,
    0,
    0,
    true,
  );
  const L = zHigh - zLow + o;
  const H = y1 - y0 + 0.13;
  for (const sg of [-1, 1]) {
    const V = (y, z, u, v) => b.v(sg * W, y, z, sg, 0, 0, u, v, L - u, 9);
    const A = V(y0 - 0.08, zLow - o, 0, 0);
    const B = V(y0 + 0.05, zLow - o, 0, 0.13);
    const C = V(y1 + 0.05, zHigh, L, H);
    const E = V(y0 - 0.08, zHigh, L, 0);
    b.quadI(A, B, C, E, 0);
  }
}

/** Petit pignon à deux pentes coiffant une culée, faîte selon z. */
export function gablet(b, w, z0, z1, y, h, t) {
  const o = 0.1;
  const W = w + o;
  const Z0 = z0 - o;
  const Z1 = z1 + o;
  b.stone(t, MAT.MOULD);
  b.box(-W, W, y, y + 0.16, Z0, Z1, [0, 0, 0, 0, 0, 0]);
  const nombre = 4;
  for (let i = 0; i < nombre; i++) {
    for (const sg of [-1, 1]) {
      const u0 = i / nombre;
      const u1 = (i + 1) / nombre;
      b.stone(t + 0.2 + i * 0.1, MAT.ASHLAR, [0, y + h * u1, z0]);
      const xa = sg * W * (1 - u0);
      const xb = sg * W * (1 - u1);
      const ya = y + 0.16 + h * u0;
      const yb = y + 0.16 + h * u1;
      b.quad(xa, ya + 0.05, Z1, xa, ya + 0.05, Z0, xb, yb, Z0, xb, yb, Z1, sg * h, W, 0, 0);
      b.quad(xa, ya, Z0, xa, ya, Z1, xa, ya + 0.05, Z1, xa, ya + 0.05, Z0, sg, 0, 0, 0);
    }
  }

  for (let i = 0; i < nombre; i++) {
    for (const [z, d] of [[Z0, -1], [Z1, 1]]) {
      const u0 = i / nombre;
      const u1 = (i + 1) / nombre;
      const xa = W * (1 - u0);
      const xb = W * (1 - u1);
      const ya = y + 0.16 + h * u0;
      const yb = y + 0.16 + h * u1;
      b.stone(t + 0.15 + i * 0.1, MAT.ASHLAR);
      b.quad(-xa, ya + 0.05, z, xa, ya + 0.05, z, xb, yb, z, -xb, yb, z, 0, 0, d, 0);
      b.quad(-xa, ya, z, xa, ya, z, xa, ya + 0.05, z, -xa, ya + 0.05, z, 0, 0, d, 0, true);
    }
  }

  fleuron(b, 0, y + h + 0.1, z0 + 0.05, 0.2, t + 0.8);
}

export function fleuron(b, s, y, z, r, t) {
  b.stone(t, MAT.MOULD, [s, y, z]);
  const st = (pts) => [
    pts.map((p, i) => {
      const a = pts[max(0, i - 1)];
      const c = pts[min(pts.length - 1, i + 1)];
      const dr = c[0] - a[0];
      const dy = c[1] - a[1];
      const distance = hypot(dr, dy) || 1;
      return [p[0] * r, y + p[1] * r, dy / distance, -dr / distance];
    }),
  ];
  b.lathe(
    s,
    z,
    st([
      [0.001, -0.5], [0.52, -0.42], [0.55, 0], [0.42, 0.5], [0.38, 1.0], [0.75, 1.25], [1.0, 1.6],
      [0.95, 1.95], [0.5, 2.15], [0.4, 2.4], [0.55, 2.7], [0.45, 3.05], [0.001, 3.3],
    ]),
    {
      n: 8,
      g: 1,
      lobe: (angle, v, p) =>
        p[1] > y + r * 1.2 && p[1] < y + r * 2.1 ? 0.28 * r * cos(angle * 4) : 0,
    },
  );
}

export function stringCourse4(b, w, y, t, p = 0.12) {
  const F = b.f;
  for (let i = 0; i < 4; i++) {
    const repere = frame(0, 0, (i * PI) / 2);
    b.f = { ...repere, ox: F.ox, oy: F.oy, oz: F.oz };
    stringCourse(b, -w - p + 0.01, w + p - 0.01, y, w, {
      t0: t,
      t1: t + 0.1,
      h: 0.2,
      p,
      ends: true,
    });
  }

  b.f = F;
}

/** Rampants d'un pignon : dalles inclinées et crochets. */
export function rake(b, half, y0, y1, T, t) {
  const distance = hypot(half, y1 - y0);
  const nombre = Math.round(distance / 0.9);
  const ux = half / distance;
  const uy = (y1 - y0) / distance;
  for (const sg of [-1, 1]) {
    for (let i = 0; i < nombre; i++) {
      const u0 = i / nombre;
      const u1 = (i + 1) / nombre;
      b.stone(t + u0, MAT.MOULD, [sg * half * (1 - u1), lerp(y0, y1, u1), 0]);
      const x0 = sg * half * (1 - u0);
      const x1 = sg * half * (1 - u1);
      const a = lerp(y0, y1, u0);
      const c = lerp(y0, y1, u1);
      const z = T + 0.12;
      const th = 0.2;
      const nx = sg * uy;
      const ny = ux;
      const fin = i === nombre - 1;
      const H = fin ? [0, y1 + th / ux] : [x1 + nx * th, c + ny * th];
      const G = fin ? [0, y1 - 0.06 / ux] : [x1 - nx * 0.06, c - ny * 0.06];
      b.quad(
        x0 + nx * th,
        a + ny * th,
        z,
        x0 + nx * th,
        a + ny * th,
        -z,
        H[0],
        H[1],
        -z,
        H[0],
        H[1],
        z,
        nx,
        ny,
        0,
        0,
      );
      for (const s of [-1, 1]) {
        b.quad(
          x0 - nx * 0.06,
          a - ny * 0.06,
          s * z,
          G[0],
          G[1],
          s * z,
          H[0],
          H[1],
          s * z,
          x0 + nx * th,
          a + ny * th,
          s * z,
          0,
          0,
          s,
          0,
        );
        b.quad(
          x0 - nx * 0.06,
          a - ny * 0.06,
          s * T,
          G[0],
          G[1],
          s * T,
          G[0],
          G[1],
          s * z,
          x0 - nx * 0.06,
          a - ny * 0.06,
          s * z,
          -nx,
          -ny,
          0,
          0,
        );
      }

      if (!i) {
        b.quad(
          x0 - nx * 0.06,
          a - ny * 0.06,
          -z,
          x0 - nx * 0.06,
          a - ny * 0.06,
          z,
          x0 + nx * th,
          a + ny * th,
          z,
          x0 + nx * th,
          a + ny * th,
          -z,
          sg * ux,
          -uy,
          0,
          0,
        );
      }

      if (i % 2 === 1) {
        b.stone(t + u0 + 0.1, MAT.MOULD);
        const cx = (x0 + x1) / 2 + nx * th;
        const cy = (a + c) / 2 + ny * th;
        crocket(b, cx, cy, 0, nx, ny, 0.3);
      }
    }
  }
}

function crocket(macon, x, y, z, nx, ny, r) {
  const m = 5;
  for (const s of [-1, 1]) {
    for (let i = 0; i < m; i++) {
      const f = (u) => {
        const angle = u * 2.3;
        return [
          x + nx * sin(angle) * r * 0.8 - ny * (1 - cos(angle)) * r * 0.45,
          y + ny * sin(angle) * r * 0.8 + nx * (1 - cos(angle)) * r * 0.45,
          r * 0.32 * (1 - u * 0.45),
        ];
      };

      const A = f(i / m);
      const B = f((i + 1) / m);
      macon.quad(
        A[0],
        A[1],
        s * A[2],
        B[0],
        B[1],
        s * B[2],
        B[0] - nx * 0.06,
        B[1] - ny * 0.06,
        s * B[2] * 0.2,
        A[0] - nx * 0.06,
        A[1] - ny * 0.06,
        s * A[2] * 0.2,
        0,
        0,
        s,
        1,
      );
      macon.quad(
        A[0],
        A[1],
        -A[2],
        A[0],
        A[1],
        A[2],
        B[0],
        B[1],
        B[2],
        B[0],
        B[1],
        -B[2],
        -(B[1] - A[1]) * s,
        (B[0] - A[0]) * s,
        0,
        1,
      );
    }
  }
}

/** Prisme de pierre défini par un quadrilatère dans le plan (s,y), épaisseur ±w. */
export function prism(b, q, w, nIn) {
  for (const s of [-1, 1]) {
    b.quad(
      q[0][0],
      q[0][1],
      s * w,
      q[1][0],
      q[1][1],
      s * w,
      q[2][0],
      q[2][1],
      s * w,
      q[3][0],
      q[3][1],
      s * w,
      0,
      0,
      s,
      0,
    );
  }

  const e = (a, c, g) => {
    const dx = c[0] - a[0];
    const dy = c[1] - a[1];
    let nx = dy;
    let ny = -dx;
    const mx = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4 - (a[0] + c[0]) / 2;
    const my = (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4 - (a[1] + c[1]) / 2;
    if (nx * mx + ny * my > 0) {
      nx = -nx;
      ny = -ny;
    }

    b.quad(a[0], a[1], -w, c[0], c[1], -w, c[0], c[1], w, a[0], a[1], w, nx, ny, 0, g);
  };

  e(q[0], q[1], nIn ? 0 : 2);
  e(q[1], q[2], 2);
  e(q[2], q[3], 2);
  e(q[3], q[0], 2);
  b.vol += 0.3;
}

/** Tourelle octogonale à baies, coiffée d'une flèche de pierre à écailles. */
export function octTop(b, cs, cd, r, y, h, hs, t0, t1, open = true) {
  const F = b.f;
  const nombre = 8;
  const ap = r * cos(PI / 8);
  const L = 2 * r * sin(PI / 8);
  const tm = (u) => lerp(t0, t1, u);
  for (let i = 0; i < nombre; i++) {
    const angle = ((i + 0.5) / nombre) * 2 * PI + (PI / 8) * 0;
    const x = cos(angle);
    const z = sin(angle);
    b.f = {
      ox: F.ox + F.sx * (cs + x * ap) + F.dx * (cd + z * ap),
      oy: F.oy,
      oz: F.oz + F.sz * (cs + x * ap) + F.dz * (cd + z * ap),
      dx: F.sx * x + F.dx * z,
      dz: F.sz * x + F.dz * z,
      sx: 0,
      sz: 0,
    };
    b.f.sx = b.f.dz;
    b.f.sz = -b.f.dx;
    const arc = new Arch(0, y + 0.3, y + h * 0.62, L * 0.27, 1.5);
    const th = min(0.22, r * 0.22);
    const ev = (L / 2) * 1.12;
    b.wall({
      s0: -L / 2,
      s1: L / 2,
      y0: y,
      y1: y + h,
      d0: -th,
      d1: 0,
      ops: open ? [arc.hole(0.05)] : [],
      t0: tm(i * 0.01),
      t1: tm(0.5),
      cs: 58,
      ch: 0.34,
      sl: 0.5,
    });
    if (open) {
      archRing(
        b,
        arc,
        profSmall(th, 0.13, 0.032, 2).map((liste) =>
          liste.map((p) => [p[0], p[1] - th / 2, p[2], p[3]]),
        ),
        {
          t0: tm(0.3),
          t1: tm(0.42),
          n: 3,
          segs: 1,
          jambs: true,
          jt0: tm(0.05),
          jt1: tm(0.3),
          jh: 0.6,
        },
      );
    }

    if (open) {
      const q = arc.a + 0.06;
      b.stone(tm(0.05), MAT.ASHLAR);
      b.quad(
        -q,
        arc.y0 + 0.004,
        0.01,
        q,
        arc.y0 + 0.004,
        0.01,
        q,
        arc.y0 + 0.004,
        -th - 0.01,
        -q,
        arc.y0 + 0.004,
        -th - 0.01,
        0,
        1,
        0,
        0,
      );
    }

    b.stone(tm(0.53), MAT.ASHLAR);
    {
      const yb = y + h + 0.115;
      const V = (s, d) => b.v(s, yb, d, 0, -1, 0, 1, 1, 1, 1);
      b.tri(V(-ev, 0.1), V(ev, 0.1), V(0, -ap), 0);
    } // dessous de la flèche : débord et plafond de la lanterne

    stringCourse(b, -L / 2 - 0.046, L / 2 + 0.046, y + h - 0.06, 0, {
      t0: tm(0.5),
      t1: tm(0.52),
      h: 0.18,
      p: 0.11,
    });
    const m = max(4, Math.round(hs / 0.42));
    for (let k = 0; k < m; k++) {
      const u0 = k / m;
      const u1 = (k + 1) / m;
      const w0 = (L / 2) * (1 - u0) * 1.12;
      const w1 = (L / 2) * (1 - u1) * 1.12;
      const d0 = -ap * u0 + 0.1 * (1 - u0);
      const d1 = -ap * u1 + 0.1 * (1 - u1);
      b.stone(tm(0.54 + 0.44 * u0 + i * 0.001), MAT.ASHLAR, [0, y + h + 0.12 + hs * u1, d1]);
      b.quad(
        -w0,
        y + h + 0.12 + hs * u0,
        d0,
        w0,
        y + h + 0.12 + hs * u0,
        d0,
        w1,
        y + h + 0.12 + hs * u1,
        d1,
        -w1,
        y + h + 0.12 + hs * u1,
        d1,
        0,
        ap,
        hs,
        0,
      );
    }
  }

  b.f = F;
  fleuron(b, cs, y + h + hs - 0.1, cd, max(0.12, r * 0.16), t1);
}

export const roseSpec = (D) => ({ y: D.H - 5.6, r: 3.75 });
/** Porte du transept : plus basse à 24 m, pour que son gâble reste sous les lancettes. */
export const porteTr = (D) => ({ ys: 4 - 0.95 * D.q });
/** Remplage rayonnant d'une rose : moyeu, colonnettes, arcs trilobés et cercles, en pierre. */
export function rose(b, R, T, { t0, t1, t2 = t1 + (t1 - t0) * 0.4, spokes = 12 } = {}) {
  // le grand cercle monte avec le mur qui l'enserre, puis repose sur un cintre ; le remplage vient
  // après
  const nombre = 28;
  const st = profWindow(T, 0, -T, 0.35, 0.5, 0.5, 0.1, 5);
  for (let i = 0; i < nombre; i++) {
    const m = ((i + 0.5) / nombre) * 2 * PI - PI / 2;
    b.stone(lerp(t0, t1, (1 + sin(m)) / 2), MAT.MOULD, [R.r * cos(m), R.y + R.r * sin(m), 0]);
    b.sweep(
      (g, d) => {
        const angle = g * 2 * PI - PI / 2;
        const rayon = R.r + d;
        return [rayon * cos(angle), R.y + rayon * sin(angle), cos(angle), sin(angle)];
      },
      i / nombre,
      (i + 1) / nombre,
      2,
      st,
      (2 * PI * R.r) / nombre,
      { deb: 0.05 },
    );
  }

  b.forms.push({
    kind: 'arc',
    rose: R.r,
    A: new Arch(0, R.y, R.y, R.r - 0.06, 1.001),
    d: 0,
    w: 1.3,
    f: { ...b.f },
    t: lerp(t0, t1, 0.5),
  });
  roseBars(b, R, 0.2, spokes, t1 + 0.05, max(0.3, t2 - t1 - 0.1));
}

export function roseBars(b, R, w, k, t, dt = 1) {
  const bar = (r0) => {
    const h = r0;
    return [[[h * 0.0, 0.0, -1, 0]]];
  };

  const p = profBar(w, w * 0.8);
  const ringS = (cx, cy, r0, q, tt, pr = p) => {
    for (let i = 0; i < q; i++) {
      b.stone(tt + (i / q) * 0.1 * dt, MAT.MOULD);
      b.sweep(
        (g, d) => {
          const angle = g * 2 * PI;
          const rayon = r0 + d;
          return [cx + rayon * cos(angle), cy + rayon * sin(angle), cos(angle), sin(angle)];
        },
        i / q,
        (i + 1) / q,
        2,
        pr,
        (2 * PI * r0) / q,
        {},
      );
    }
  };

  const r1 = R.r * 0.23;
  const r2 = R.r * 0.6;
  ringS(0, R.y, r1, 12, t);
  for (let i = 0; i < k; i++) {
    const angle = ((i + 0.5) / k) * 2 * PI;
    const cosinus = cos(angle);
    const sinus = sin(angle);
    b.stone(t + dt * (0.2 + (0.2 * i) / k), MAT.MOULD);
    b.sweep(
      (f, d) => {
        const r = lerp(r1 + w * 0.3, r2, f);
        return [cosinus * r - sinus * d, R.y + sinus * r + cosinus * d, -sinus, cosinus];
      },
      0,
      1,
      1,
      profBar2(w * 0.62),
      r2 - r1,
      {},
    );
    const am = (i / k) * 2 * PI;
    const ro = (r2 + R.r) / 2 + 0.02 * R.r;
    const rr = min(R.r * sin(PI / k) * 0.74, (R.r - r2) * 0.5);
    ringS(
      cos(am) * ro,
      R.y + sin(am) * ro,
      rr,
      10,
      t + dt * (0.5 + (0.4 * i) / k),
      profBar(w * 0.7, w * 0.6),
    );
    const L = 2 * r2 * sin(PI / k) * 0.5;
  }

  ringS(0, R.y, r2, k * 2, t + dt * 0.4, profBar(w * 0.7, w * 0.7));
}

const profBar = (largeur, hauteur) => {
  const z = largeur / 2;
  const prof = new Prof(hauteur / 2, z);
  prof.to(-hauteur * 0.2, z);
  prof.to(-hauteur / 2, z * 0.35);
  prof.to(-hauteur / 2, -z * 0.35);
  prof.to(-hauteur * 0.2, -z);
  prof.to(hauteur / 2, -z);
  const q = new Prof(hauteur / 2, -z);
  q.to(hauteur * 0.5, -z);
  const back = [[hauteur / 2, -z, 1, 0], [hauteur / 2, z, 1, 0]];
  return [...prof.s, back];
};

const profBar2 = (w) => {
  const liste = [];
  const nombre = 8;
  for (let i = 0; i <= nombre; i++) {
    const angle = (i / nombre) * 2 * PI;
    liste.push([-sin(angle) * w, cos(angle) * w, -sin(angle), cos(angle)]);
  }

  return [liste];
};

/**
 * Portail ébrasé : colonnes et voussures en retraits successifs, tympan, linteau, trumeau. z = nu
 * extérieur du mur (regarde vers -z).
 */
export function portal(
  b,
  D,
  {
    s = 0,
    w = 1.75,
    ys = 4,
    z = -0.8,
    orders = 4,
    t0 = 0,
    t1 = 6,
    step = 0.36,
    dep = 0.36,
    trumeau = true,
    statues = null,
    k = 1.35,
    zi = null,
  },
) {
  const F = b.f;
  const dt = (t1 - t0) / 10;
  const zf = z - dep * orders + 0.3; // le massif du portail avance devant le mur
  for (let o = 0; o < orders; o++) {
    const a = w + step * o;
    const z1 = z - dep * o + 0.25;
    const z0 = z1 - dep;
    const A = new Arch(s, 0, ys, a, k);
    const r = 0.11;
    const pr = [[[step, z1, 0, 1], [step, z1, 0, 1]]];
    const prof = new Prof(0.006, z1 + 0.15);
    prof.to(0.006, z0 + r * 1.536);
    prof.roll(r * 0.9, z0 + r, r, 0.32 * PI, 1.2 * PI, 5);
    if (o < orders - 1) {
      prof.to(step + 0.02, z0);
    } else {
      prof.to(step + 0.15, z0 - 0.012);
      prof.to(step + 0.15, z0 + 0.04);
    }

    archRing(b, A, prof.s, {
      t0: t0 + dt * (5 + o * 0.5),
      t1: t0 + dt * (8 + o * 0.5),
      n: 9 + o,
      segs: 2,
    });
    for (const sd of [-1, 1]) {
      const x = s + sd * (a + step * 0.5);
      const zc = z0 + 0.02 + dep * 0.42; // redents et colonnes
      const liste = b.courses(0, ys, 0.5, 60 + o);
      const zb = !o && zi != null ? z + 0.44 : z1 + 0.1;
      for (let i = 0; i < liste.length - 1; i++) {
        b.stone(t0 + dt * ((i / liste.length) * 4 + o * 0.1), MAT.ASHLAR, [
          s + sd * a, liste[i + 1], z0,
        ]);
        b.quad(
          s + sd * a,
          liste[i],
          zb,
          s + sd * a,
          liste[i],
          z0,
          s + sd * a,
          liste[i + 1],
          z0,
          s + sd * a,
          liste[i + 1],
          zb,
          -sd,
          0,
          0,
          0,
        );
        if (zb > z1 + 0.11) {
          b.quad(
            s + sd * a,
            liste[i],
            zb,
            s + sd * (a + 0.07),
            liste[i],
            zb,
            s + sd * (a + 0.07),
            liste[i + 1],
            zb,
            s + sd * a,
            liste[i + 1],
            zb,
            0,
            0,
            1,
            0,
          );
        }

        b.quad(
          s + sd * a,
          liste[i],
          z0,
          s + sd * (a + step + 0.02),
          liste[i],
          z0,
          s + sd * (a + step + 0.02),
          liste[i + 1],
          z0,
          s + sd * a,
          liste[i + 1],
          z0,
          0,
          0,
          -1,
          0,
        );
      }

      const cx = s + sd * (a + 0.05);
      const cz = z0 - 0.1;
      base(b, cx, cz, 0.1, 0.35, 0.4, { t: t0 + dt, n: 10, sq: 1.5 });
      b.stone(t0 + dt * 0.8, MAT.ASHLAR);
      b.box(cx - 0.2, cx + 0.2, GND, 0.35, cz - 0.2, cz + 0.2, [0, 0, -1, 0, 0, 0]);
      shaft(b, cx, cz, 0.1, 0.75, ys - 0.5, { t0: t0 + dt * 2, t1: t0 + dt * 4, n: 10, drum: 3 });
      capital(b, cx, cz, 0.1, ys - 0.5, 0.5, {
        t: t0 + dt * 4.6,
        n: 10,
        leaves: 4,
        flare: 1.7,
        ab: 2.1,
      });
      if (statues && o < orders) {
        statues(b, cx, cz, sd, o, t0 + dt * 9);
      }
    }
  }

  // face du massif au-delà du dernier rouleau
  // tympan et linteau
  const arc = new Arch(s, 0, ys, w, k);
  const zt = z + 0.12;
  b.stone(t0 + dt * 8, MAT.MOULD, [s, ys, zt]);
  const lt = 0.55;
  b.tint = 3;
  b.box(s - w - 0.07, s + w + 0.07, ys - 0.1, ys - 0.1 + lt, zt, zt + 0.4, [2, 2, 0, 0, 0, 0]);
  const m = 10;
  b.stone(t0 + dt * 8.6, MAT.PLASTER, [s, ys + 1, zt]);
  b.tint = 4;
  for (let i = 0; i < m; i++) {
    const hauteur = lerp(ys - 0.1 + lt, arc.apex, i / m);
    const yb = lerp(ys - 0.1 + lt, arc.apex, (i + 1) / m);
    const ha = arc.half(hauteur) + 0.07;
    const hb = arc.half(yb) + 0.07;
    for (const [zz, d] of [[zt + 0.1, -1], [zt + 0.4, 1]]) {
      b.quad(
        s - ha,
        hauteur,
        zz,
        s + ha,
        hauteur,
        zz,
        s + hb,
        yb,
        zz,
        s - hb,
        yb,
        zz,
        0,
        0,
        d,
        0,
        true,
      );
    }
  }

  b.tint = 0;
  if (trumeau) {
    b.stone(t0 + dt * 5, MAT.ASHLAR, [s, 2, zt]);
    b.box(s - 0.17, s + 0.17, 0, ys - 0.1, zt - 0.02, zt + 0.34, [0, 0, -1, -1, 0, 0]);
    if (statues) {
      statues(b, s, zt - 0.12, 0, -1, t0 + dt * 9.4);
    }
  }

  // embrasure intérieure, derrière les vantaux : piédroits et arc jusqu'au nu de la nef
  if (zi != null) {
    archRing(
      b,
      new Arch(s, 0, ys, w + 0.058, k),
      [
        [[0, zi + 0.012, -1, 0], [0, zt + 0.3, -1, 0]],
        [[0.26, zi + 0.012, 0, 1], [0, zi + 0.012, 0, 1]],
      ],
      {
        t0: t0 + dt * 5,
        t1: t0 + dt * 8,
        n: 8,
        segs: 2,
        jambs: true,
        jt0: t0 + dt,
        jt1: t0 + dt * 5,
        cintre: false,
      },
    );
  }

  b.f = F;
  return { A: arc, zf };
}
