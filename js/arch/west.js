// La façade et ses deux tours.

import { Mason, frame, MAT } from './builder.js';
import {
  Arch,
  Prof,
  profArcade,
  profSmall,
  profWindow,
  archRing,
  stringCourse,
  base,
  capital,
  shaft,
} from './shapes.js';
import {
  M,
  W,
  GND,
  P,
  plinth,
  sill,
  hood,
  cornice,
  glacisB,
  stringCourse4,
  octTop,
  fleuron,
  rose,
  portal,
  gablet,
} from './cathedral.js';
import { lerp, clamp } from '../core/util.js';
const { PI, cos, sin, sqrt, max, min, abs, hypot } = Math;

// Massif occidental : trois portails, rose, galerie, deux tours et leurs flèches de pierre (d'après
// Chartres, Laon, Senlis).
export const TW = 2 * M; // côté des tours (axes)
export const levels = (dims) => ({
  g1: dims.yT + 0.35 * dims.q + 3.4,
  g2: dims.yT + 0.35 * dims.q + 7.6,
  r1: dims.yW + 1.2,
  g3: dims.yW + 7.4,
  b1: dims.yW + 28.5,
});
/**
 * La rose s'inscrit sous la dernière voûte : tangente aux deux arcs du formeret (rayon 9.15 m,
 * centres à 3.9 m de l'axe), et au-dessus de la galerie.
 */
export const westRose = (dims) => {
  const s = levels(dims).g2 + 1.1 - dims.yS + 8.8;
  const dy = max(2.6, s > 0 ? (s * s - 15.2) / (2 * s) : 0);
  return { y: dims.yS + dy, r: (8.8 - sqrt(15.2 + dy * dy)) * (dims.kr || 1) };
};

/** Panneau de mur percé de baies de tous types, avec encadrements, appuis et larmiers. */
/**
 * Réservation dans le mur : au ras de l'ébrasement, pour que rien ne laisse passer le jour derrière
 * les moulures.
 */
const baie = (w) =>
  w.kind === 'open' ? w.h || 0.4 : max((w.si ?? 0.34) - 0.04, (w.so ?? 0.34) - 0.034);
export function panel(
  b,
  {
    s0,
    s1,
    y0,
    y1,
    d0,
    d1,
    wins = [],
    t0 = 0,
    t1 = 10,
    cs = 70,
    left = -1,
    right = -1,
    top = -1,
    bottom = -1,
    ch = 0.38,
  },
) {
  const cuts = [
    y0,
    ...new Set(wins.map((element) => element.A.y0).filter((y) => y > y0 + 0.05 && y < y1 - 0.05)),
  ].sort((premier, second) => premier - second);
  cuts.push(y1);
  const tm = (y) => lerp(t0, t1 * 0.96 + t0 * 0.04, (y - y0) / (y1 - y0));
  for (let i = 0; i < cuts.length - 1; i++) {
    const a = cuts[i];
    const c = cuts[i + 1];
    if (c - a < 0.08) {
      continue;
    }

    b.wall({
      s0,
      s1,
      y0: a,
      y1: c,
      d0,
      d1,
      ops: wins
        .filter((element) => element.A.y0 < c - 0.01 && element.A.top(baie(element)) > a + 0.01)
        .map((element) => ({ ...element.A.hole(baie(element)), y0: Math.max(a, element.A.y0) })),
      t0: tm(a),
      t1: tm(c),
      cs: cs + i,
      left,
      right,
      top: i === cuts.length - 2 ? top : 0,
      bottom: i ? -1 : bottom,
      ch,
      leaf: 0.36,
    });
  }

  for (const w of wins) {
    const A = w.A;
    const si = w.si ?? 0.34;
    const so = w.so ?? 0.34;
    const zg = w.zg ?? (d0 + d1) / 2 - 0.1;
    const n = max(5, Math.round(A.arcLen() / 0.38));
    const tj = tm(A.y0);
    const ts = tm(A.ys);
    const ta = tm(A.apex);
    if (w.kind === 'open') {
      archRing(
        b,
        A,
        w.prof || profArcade(d1 - d0, (w.h || 0.4) + 0.08, (d1 - d0) * 0.28, 0.085, 4),
        { t0: ts, t1: ta, n, jambs: true, jt0: tj, jt1: ts, dOff: (d0 + d1) / 2 },
      );
    } else {
      archRing(
        b,
        A,
        profWindow(d1, zg, d0, si, so, (w.h || 0.4) - max(si, so) + 0.16 > 0.1 ? 0.3 : 0.3),
        { t0: ts, t1: ta, n, jambs: true, jt0: tj, jt1: ts },
      );
      sill(b, A, d1, d0, si, so, zg, tj);
      b.pane(A, zg, w.pk || 'lancette');
    }

    if (w.hood !== false) {
      hood(b, A, (w.so ?? 0.34) + 0.3, d0, ta + 0.05);
    }
  }
}

/** Colonnettes engagées aux piédroits d'une baie. */
function cols(macon, A, z, { r = 0.1, t0, t1, off = 0.0, n = 10, capH = 0.42 } = {}) {
  for (const sd of [-1, 1]) {
    const x = A.s + sd * (A.a + off);
    base(macon, x, z, r, A.y0, 0.36, { t: t0, n, sq: 1.4 });
    shaft(macon, x, z, r, A.y0 + 0.36, A.ys - capH, { t0, t1: lerp(t0, t1, 0.8), n, drum: 2.4 });
    capital(macon, x, z, r, A.ys - capH, capH, {
      t: lerp(t0, t1, 0.9),
      n,
      leaves: 4,
      flare: 1.6,
      ab: 1.9,
    });
  }
}

export const F = {
  /**
   * Mur du portail central (side=false) ou latéral. Origine : milieu, à l'axe du mur ; -z = parvis
   * (ouest).
   */
  front0(dims, { side = false, statues = null, tymp = null, seed = 71 } = {}) {
    const macon = new Mason(seed + (side ? 1 : 0));
    const v = levels(dims);
    const T = 0.9;
    const L = TW;
    const w = side ? 1.35 : 1.85;
    const ys = side ? 4.3 : 5.2;
    const ord = side ? 4 : 5;
    const st = 0.37;
    const a = w + st * ord;
    const arc = new Arch(0, 0, ys, a, 1.35);
    const k = arc.top(0.1);
    const S = 1.15; // demi-largeur prise par les contreforts
    macon.wall({
      s0: -L / 2,
      s1: L / 2,
      y0: GND,
      y1: 0,
      d0: -T,
      d1: T,
      t0: 0,
      t1: 0.5,
      cs: 2,
      top: 0,
    });
    macon.wall({
      s0: -L / 2,
      s1: L / 2,
      y0: 0,
      y1: v.g1,
      d0: -T,
      d1: T,
      ops: [{ ...new Arch(0, 0, ys, w, 1.35).hole(0.06), vis: 0 }],
      t0: 0.5,
      t1: 9.4,
      cs: 73,
      ch: 0.42,
      sl: 0.9,
      front: 0,
      back: 0,
      top: 0,
    });
    portal(macon, dims, {
      s: 0,
      w,
      ys,
      z: -T + 0.02,
      orders: ord,
      step: st,
      dep: 0.37,
      t0: 0.6,
      t1: 8,
      statues,
      trumeau: !side,
      zi: T,
    });
    // massif saillant qui porte les voussures, sous gâble
    const zf = -T - 0.37 * ord + 0.27;
    const x1 = L / 2 - S + 0.1;
    const yTop = k + 0.55;
    const op = { s: 0, y0: 0, y1: arc.top(0), half: (y) => arc.half(y, 0) };
    macon.wall({
      s0: -x1,
      s1: x1,
      y0: GND,
      y1: 0,
      d0: zf,
      d1: -T,
      t0: 0,
      t1: 0.5,
      top: 0,
      cs: 2,
      back: 0,
      left: 0,
      right: 0,
    });
    macon.wall({
      s0: -x1,
      s1: x1,
      y0: 0,
      y1: yTop,
      d0: zf,
      d1: zf + 0.42,
      ops: [op],
      t0: 0.8,
      t1: 8.4,
      cs: 74,
      left: 0,
      right: 0,
      top: 0,
      ch: 0.4,
    });
    for (const sg of [-1, 1]) {
      macon.wall;
    }

    macon.stone(8.5);
    macon.quad(-x1, yTop, -T, x1, yTop, -T, x1, yTop, zf, -x1, yTop, zf, 0, 1, 0, 0, true);
    hood(macon, arc, 0.14, zf, 8.4);
    stringCourse(macon, -x1, x1, yTop - 0.04, zf, {
      t0: 8.5,
      t1: 8.8,
      dir: -1,
      h: 0.26,
      p: 0.16,
      ends: true,
    });
    if (tymp) {
      tymp(macon, new Arch(0, ys, ys, w, 1.35), -T + 0.24, 9.6, side);
    }

    stringCourse(macon, -L / 2, L / 2, v.g1 - 0.1, -T, {
      t0: 9.5,
      t1: 10,
      dir: -1,
      h: 0.3,
      p: 0.2,
    });
    return macon;
  },
  /** Arcature aveugle entre portails et rose. */
  gallery(dims, { seed = 75 } = {}) {
    const macon = new Mason(seed);
    const v = levels(dims);
    const T = 0.85;
    const L = TW;
    const y0 = v.g1;
    const y1 = v.g2;
    macon.wall({
      s0: -L / 2,
      s1: L / 2,
      y0,
      y1,
      d0: -T + 0.45,
      d1: T,
      t0: 0,
      t1: 6,
      cs: 76,
      ch: 0.42,
    });
    const x = L / 2 - 1.15;
    const nombre = 7;
    const sp = (2 * x) / nombre;
    const a = sp / 2 - 0.12;
    const ys = y1 - 0.95 - a * 1.1;
    const liste = Array.from(
      { length: nombre },
      (_, i) => new Arch(-x + sp * (i + 0.5), y0 + 0.3, ys, a, 1.25),
    );
    macon.wall({
      s0: -L / 2,
      s1: L / 2,
      y0: ys,
      y1,
      d0: -T,
      d1: -T + 0.45,
      ops: liste.map((element) => element.hole(0.18, ys - 0.001)),
      t0: 4,
      t1: 8,
      cs: 77,
      ch: 0.36,
      bottom: 0,
    });
    macon.wall({
      s0: -L / 2,
      s1: L / 2,
      y0,
      y1: y0 + 0.3,
      d0: -T,
      d1: -T + 0.45,
      t0: 0,
      t1: 0.5,
      cs: 78,
      top: 0,
    });
    for (const q of liste) {
      archRing(
        macon,
        q,
        profSmall(0.45, 0.2, 0.06, 3).map((element) =>
          element.map((p) => [p[0], p[1] - T + 0.225, p[2], p[3]]),
        ),
        { t0: 3.6, t1: 5, n: 5 },
      );
    }

    for (let i = 0; i <= nombre; i++) {
      const c = -x + sp * i;
      base(macon, c, -T + 0.2, 0.1, y0 + 0.3, 0.32, { t: 0.6, n: 10 });
      shaft(macon, c, -T + 0.2, 0.1, y0 + 0.62, ys - 0.4, { t0: 0.8, t1: 3, n: 10, drum: 3 });
      capital(macon, c, -T + 0.2, 0.1, ys - 0.4, 0.4, {
        t: 3.4,
        n: 10,
        leaves: 4,
        flare: 1.6,
        ab: 1.9,
      });
    }

    cornice(macon, -L / 2, L / 2, y1 - 0.1, -T, 8, 9, -1);
    return macon;
  },
  roseWall(dims, { seed = 79 } = {}) {
    const macon = new Mason(seed);
    const v = levels(dims);
    const T = 0.85;
    const L = TW;
    const R = westRose(dims);
    const op = {
      s: 0,
      y0: R.y - R.r - 0.6,
      y1: R.y + R.r + 0.6,
      half: (y) => sqrt(max(0, (R.r + 0.6) ** 2 - (y - R.y) ** 2)),
    };
    macon.wall({
      s0: -L / 2,
      s1: L / 2,
      y0: v.g2,
      y1: v.r1,
      d0: -T,
      d1: T,
      ops: [op],
      t0: 0,
      t1: 10,
      cs: 80,
      ch: 0.4,
      top: 0,
    });
    {
      const q = (y) => ((y - v.g2) / (v.r1 - v.g2)) * 10;
      rose(macon, R, T, { t0: q(R.y - R.r), t1: q(R.y + R.r), t2: 10.4 });
    }

    macon.pane({ s: 0, y: R.y, r: R.r }, -0.02, 'rose', 0);
    // grand arc de décharge au-dessus de la rose
    const arc = new Arch(0, v.g2 + 0.4, R.y + 0.3, R.r + 0.84, 1.14);
    archRing(
      macon,
      arc,
      [
        [[0.0, -T, -1, 0], [0.0, -T - 0.26, -1, 0]],
        [[0.0, -T - 0.26, 0, -1], [0.32, -T - 0.26, 0, -1]],
        [[0.32, -T - 0.26, 1, -0.4], [0.42, -T, 1, -0.4]],
      ],
      { t0: 7, t1: 9, n: 14, jambs: true, jt0: 1, jt1: 6 },
    );
    stringCourse(macon, -L / 2, L / 2, v.r1 - 0.12, -T, {
      t0: 9.6,
      t1: 10,
      dir: -1,
      h: 0.32,
      p: 0.22,
    });
    // terrasse dallée entre la galerie haute et le pignon
    for (let i = 0; i < 9; i++) {
      for (let j = 0; j < 2; j++) {
        macon.stone(10 + (i + j * 0.5) * 0.05, MAT.PAVE);
        const x = (k) => lerp(-5.5, 5.5, k / 9);
        const z = (k) => lerp(-0.24, 1.95, k / 2);
        const y = v.r1 + 0.03;
        macon.quad(
          x(i),
          y,
          z(j + 1),
          x(i + 1),
          y,
          z(j + 1),
          x(i + 1),
          y,
          z(j),
          x(i),
          y,
          z(j),
          0,
          1,
          0,
          0,
        );
      }
    }

    return macon;
  },
  lancWall(dims, { seed = 81 } = {}) {
    const macon = new Mason(seed);
    const v = levels(dims);
    const T = 0.85;
    const L = TW;
    const a = 1.0;
    const k = 1.4;
    const ap = v.r1 - 1.9;
    const liste = [-1.55, 1.55].map(
      (x) => new Arch(x, v.g2 + 1.1, ap - 1.1 - a * sqrt(2 * k - 1), a, k),
    );
    panel(macon, {
      s0: -L / 2,
      s1: L / 2,
      y0: v.g2,
      y1: v.r1,
      d0: -T,
      d1: T,
      wins: liste.map((A) => ({ A, h: 0.5, hood: false })),
      cs: 82,
      t1: 9,
      top: 0,
    });
    const arc = new Arch(0, v.g2 + 1.1, ap - 1.1 - a * sqrt(2 * k - 1) - 0.3, 3.1, 1.25);
    archRing(
      macon,
      arc,
      [
        [[0, -T, -1, 0], [0, -T - 0.24, -1, 0]], [[0, -T - 0.24, 0, -1], [0.3, -T - 0.24, 0, -1]],
        [[0.3, -T - 0.24, 1, -0.4], [0.4, -T, 1, -0.4]],
      ],
      { t0: 7, t1: 8.6, n: 11, jambs: true, jt0: 1, jt1: 6 },
    );
    stringCourse(macon, -L / 2, L / 2, v.g2 + 0.91, -T, {
      t0: 0.9,
      t1: 1,
      dir: -1,
      h: 0.26,
      p: 0.28,
    });
    for (const A of liste) {
      cols(macon, A, -T - 0.1, { t0: 1, t1: 5, off: 0.42 });
    }

    stringCourse(macon, -L / 2, L / 2, v.r1 - 0.12, -T, {
      t0: 9.6,
      t1: 10,
      dir: -1,
      h: 0.32,
      p: 0.22,
    });
    return macon;
  },
  /** Contrefort de façade, sur toute la hauteur, en quatre retraites. */
  frontButt(dims, { seed = 83, corner = false } = {}) {
    const macon = new Mason(seed);
    const v = levels(dims);
    const w = 1.15;
    const z1 = -0.6;
    const st = [
      [GND, v.g1, 3.0, 0, 4], [v.g1, v.g2, 2.5, 4, 5.4], [v.g2, v.r1, 1.95, 5.4, 10],
      [v.r1, v.g3, 1.4, 10, 12],
    ];
    plinth(macon, -w, w, z1 - 3.0, 0, 1, true, 2.95);
    let i = 0;
    for (const [y0, y1, d, t0, t1] of st) {
      const q = w - i * 0.05;
      macon.block({
        s0: -q,
        s1: q,
        y0,
        y1: y1 - (i < 3 ? 0.7 : 0),
        d0: z1 - d,
        d1: z1 + 0.1,
        t0,
        t1,
        sides: [0, 0, 0, 2],
        cs: 84 + i,
        ch: 0.42,
        sl: 0.95,
      });
      if (i < 3) {
        glacisB(macon, q, y1 - 0.7, y1, z1 - d, z1 - st[i + 1][2] + 0.06, t1);
        if (y1 - 0.7 < y1) {
          macon.block({
            s0: -q + 0.05,
            s1: q - 0.05,
            y0: y1 - 0.7,
            y1,
            d0: z1 - st[i + 1][2],
            d1: z1 + 0.1,
            t0: t1,
            t1: t1 + 0.1,
            sides: [0, 0, 0, 2],
            cs: 88,
          });
        }
      }

      i++;
    } // niche à colonnettes sur la face

    return macon;
  },
  /** Mur latéral extérieur d'une tour, du sol à la galerie haute. */
  towerSide(dims, { seed = 90, back = false, dec = 0 } = {}) {
    // dec : axe du bas-côté, à gauche ou à droite de celui de la tour
    const macon = new Mason(seed + (back ? 1 : 0));
    const v = levels(dims);
    const T = 0.9;
    const L = TW;
    const y0 = GND;
    const a = 1.0;
    const k = 1.4;
    const q = sqrt(2 * k - 1) * a;
    const wins = [];
    const mk = (x, lo, hi) => wins.push({ A: new Arch(x, lo, hi - q, a, k), h: 0.5 });
    if (!back) {
      mk(0, 3.4, dims.yT - 1.6);
    }

    mk(-1.9, dims.yT + 2.4, v.g2 - 0.8);
    mk(1.9, dims.yT + 2.4, v.g2 - 0.8);
    mk(-1.9, v.g2 + 2.0, v.r1 - 2.6);
    mk(1.9, v.g2 + 2.0, v.r1 - 2.6);
    if (back) {
      wins.length = 0;
      const arc = new Arch(dec, 0, dims.yCap - 0.3, 2.05, 1.3);
      const q2 = 0.8 * sqrt(1.6);
      wins.push({ A: arc, h: 0.5, kind: 'open', hood: false });
      wins.push({
        A: new Arch(dec, dims.yT + 0.12, dims.yT + 2.95 - q2, 0.8, 1.3),
        h: 0.35,
        kind: 'open',
        hood: false,
      });
      mk(-1.9, v.g2 + 2.6, v.r1 - 2.6);
      mk(1.9, v.g2 + 2.6, v.r1 - 2.6);
    }

    const e = back ? 0 : T;
    if (!back) {
      plinth(macon, -L / 2 - e, L / 2 + e, -T, 0, 1);
    } else if (dec < 0) {
      plinth(macon, 0.6, L / 2, -T, 0, 1);
    } else {
      plinth(macon, -L / 2, -0.6, -T, 0, 1);
    }

    panel(macon, {
      s0: -L / 2 - e,
      s1: L / 2 + e,
      y0,
      y1: v.r1,
      d0: -T,
      d1: T,
      wins,
      cs: 92,
      t1: 12,
      ch: 0.42,
      left: back ? -1 : 0,
      right: back ? -1 : 0,
      top: 0,
    });
    for (const y of [v.g1, v.g2, v.r1]) {
      stringCourse(macon, -L / 2 - e, L / 2 + e, y - 0.1, -T, {
        ends: !back,
        t0: (12 * (y - y0)) / (v.r1 - y0) - 0.2,
        t1: (12 * (y - y0)) / (v.r1 - y0),
        dir: -1,
        h: 0.28,
        p: 0.18,
      });
    }

    return macon;
  },
  /**
   * Mur séparant la tour du vaisseau central. +z vers le vaisseau. Ses têtes se voient du bout du
   * triforium.
   */
  towerInner(dims, { seed = 94 } = {}) {
    const macon = new Mason(seed);
    const T = 0.9;
    const L = TW;
    const v = levels(dims);
    const arc = new Arch(0, 0, dims.yT - 1.3 - 3.7 * sqrt(1.3), 3.7, 1.15);
    const t = 1.25;
    const liste = [-3.6, 0, 3.6].map(
      (x) => new Arch(x, dims.yT + 0.1, dims.yF - 1.1 - t * sqrt(1.6), t, 1.3),
    );
    panel(macon, {
      s0: -L / 2,
      s1: L / 2,
      y0: 0,
      y1: v.r1,
      d0: -T,
      d1: 0.65,
      wins: [
        { A: arc, h: 0.5, kind: 'open', hood: false },
        ...liste.map((A) => ({ A, h: 0.4, kind: 'open', hood: false })),
      ],
      cs: 95,
      t1: 12,
      ch: 0.42,
      left: 0,
      right: 0,
      top: 0,
    });
    for (const y of [dims.yT - 0.02, dims.yF, dims.yC]) {
      stringCourse(macon, -L / 2, L / 2, y - 0.06, 0.65, {
        t0: (12 * y) / v.r1,
        t1: (12 * y) / v.r1 + 0.2,
        h: 0.18,
        p: 0.12,
      });
    }

    return macon;
  },
  /** Voûte du rez-de-chaussée d'une tour, sur quatre colonnettes d'angle. */
  towerVault(dims) {
    const ys = dims.yCap - 0.3;
    const b = P.quadVault(dims, { w: 5.2, H: dims.yT - 0.8, ys, seed: 321 });
    for (const x of [-5.2, 5.2]) {
      for (const z of [-5.2, 5.2]) {
        base(b, x, z, 0.17, 0, 0.5, { t: 0, n: 10, sq: 1.3 });
        shaft(b, x, z, 0.17, 0.5, ys - 0.55, { t0: 0.1, t1: 1.6, n: 10 });
        capital(b, x, z, 0.17, ys - 0.55, 0.55, { t: 1.7, n: 10, leaves: 4, flare: 1.5, ab: 1.6 });
      }
    }

    return b;
  },
  /** Galerie haute à claire-voie reliant les tours (ou ceinturant une tour). */
  openGallery(dims, { seed = 96, L: longueur = TW, solid = false } = {}) {
    // solid : le mur de la tour continue derrière la claire-voie et porte le beffroi
    const macon = new Mason(seed);
    const v = levels(dims);
    const T = 0.8;
    const y0 = v.r1;
    const y1 = v.g3;
    const x = longueur / 2 - 1.05;
    const nombre = 5;
    const sp = (2 * x) / nombre;
    const a = sp / 2 - 0.15;
    const ys = y1 - 1.35 - a * 1.2;
    const liste = Array.from(
      { length: nombre },
      (_, i) => new Arch(-x + sp * (i + 0.5), y0 + 0.9, ys, a, 1.3),
    );
    macon.wall({
      s0: -longueur / 2,
      s1: longueur / 2,
      y0,
      y1: y0 + 0.9,
      d0: -T,
      d1: -T + 0.6,
      t0: 0,
      t1: 1,
      cs: 97,
      top: 0,
    });
    const low = {
      s: 0,
      y0: y0 + 0.9,
      y1: ys,
      half: (y) => (y <= ys + 1e-3 ? x - 0.02 : 0),
      vis: 0,
    };
    macon.wall({
      s0: -longueur / 2,
      s1: longueur / 2,
      y0: y0 + 0.9,
      y1: ys,
      d0: -T,
      d1: -T + 0.6,
      ops: [low],
      t0: 1,
      t1: 4,
      cs: 98,
    });
    macon.wall({
      s0: -longueur / 2,
      s1: longueur / 2,
      y0: ys,
      y1,
      d0: -T,
      d1: -T + 0.6,
      ops: liste.map((element) => element.hole(0.24, ys - 0.001)),
      t0: 4.6,
      t1: 8,
      cs: 99,
      bottom: 0,
      top: 0,
    });
    for (const q of liste) {
      archRing(
        macon,
        q,
        profSmall(0.6, 0.26, 0.075, 3).map((element) =>
          element.map((p) => [p[0], p[1] - T + 0.3, p[2], p[3]]),
        ),
        { t0: 4.4, t1: 6, n: 5 },
      );
    }

    for (let i = 0; i <= nombre; i++) {
      for (const z of [-T + 0.15, -T + 0.45]) {
        const c = -x + sp * i;
        base(macon, c, z, 0.11, y0 + 0.9, 0.32, { t: 1.2, n: 10 });
        shaft(macon, c, z, 0.11, y0 + 1.22, ys - 0.4, { t0: 1.4, t1: 3.6, n: 10, drum: 3 });
        capital(macon, c, z, 0.11, ys - 0.4, 0.4, { t: 4, n: 10, leaves: 4, flare: 1.6, ab: 1.7 });
      }
    }

    if (solid) {
      macon.wall({
        s0: -longueur / 2,
        s1: longueur / 2,
        y0,
        y1,
        d0: T - 0.7,
        d1: T,
        t0: 0,
        t1: 7,
        cs: 100,
        top: 0,
      });
    }

    cornice(macon, -longueur / 2, longueur / 2, y1 - 0.1, -T, 8, 9, -1);
    // garde-corps
    const y2 = y1 + 0.5;
    for (let i = 0; i < 12; i++) {
      const c = lerp(-longueur / 2, longueur / 2, (i + 0.5) / 12);
      macon.stone(9.2 + i * 0.02, MAT.MOULD);
      macon.box(c - 0.11, c + 0.11, y2, y2 + 0.75, -T - 0.12, -T + 0.1, [1, 1, -1, -1, 1, 1]);
    }

    macon.stone(9.6, MAT.MOULD);
    for (let i = 0; i < 6; i++) {
      macon.box(
        lerp(-longueur / 2, longueur / 2, i / 6),
        lerp(-longueur / 2, longueur / 2, (i + 1) / 6),
        y2 + 0.75,
        y2 + 0.95,
        -T - 0.18,
        -T + 0.16,
        [2, 2, 0, 0, 0, 0],
      );
    }

    return macon;
  },
  /**
   * Piles d'angle : elles ferment les quatre coins d'une tour entre deux murs de la galerie haute.
   */
  galCoins(dims, { seed = 98 } = {}) {
    const macon = new Mason(seed);
    const v = levels(dims);
    const c = TW / 2 + 0.4;
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      macon.f = { ox: x * c, oy: 0, oz: z * c, sx: 1, sz: 0, dx: 0, dz: 1 };
      macon.block({
        s0: -0.4,
        s1: 0.4,
        y0: v.r1,
        y1: v.g3 + 0.1,
        d0: -0.4,
        d1: 0.4,
        t0: 0,
        t1: 8,
        cs: 97,
        ch: 0.42,
      });
    }

    macon.f = frame(0, 0, 0);
    return macon;
  },
  /**
   * Beffroi : étage des cloches, deux hautes baies par face, angles à colonnettes, d'une seule
   * pièce.
   */
  belfry(dims, { seed = 101 } = {}) {
    const macon = new Mason(seed);
    const v = levels(dims);
    const y0 = v.g3;
    const y1 = v.b1;
    const h = TW / 2 + 0.55;
    const T = 1.35;
    const n = 4;
    const hauteur = lerp(y0, y1, 0.13);
    const as = 1.32;
    const k = 1.4;
    const ap = y1 - 2.3;
    for (let q = 0; q < 4; q++) {
      const repere = frame(0, 0, (q * PI) / 2);
      macon.f = {
        ox: -repere.dx * h * -1 * -1,
        oy: 0,
        oz: -repere.dz * h * -1 * -1,
        sx: repere.sx,
        sz: repere.sz,
        dx: repere.dx,
        dz: repere.dz,
      };
      macon.f.ox = -repere.dx * (h - T / 2);
      macon.f.oz = -repere.dz * (h - T / 2); // -d vers l'extérieur
      const liste = [-2.05, 2.05].map(
        (x) => new Arch(x, hauteur + 0.6, ap - as * sqrt(2 * k - 1), as, k),
      );
      const L = 2 * h - T;
      panel(macon, {
        s0: -L / 2 - (T / 2) * (q & 1 ? 1 : -1) * 1,
        s1: L / 2 + (T / 2) * (q & 1 ? 1 : -1),
        y0,
        y1: y1 + 0.3,
        d0: -T / 2,
        d1: T / 2,
        wins: liste.map((A) => ({
          A,
          h: 0.62,
          kind: 'open',
          prof: profArcade(T, 0.68, 0.3, 0.11, 5),
          hood: true,
          so: 0.4,
        })),
        cs: 102,
        t1: 12,
        ch: 0.42,
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
      });
      for (const A of liste) {
        cols(macon, A, -T / 2 - 0.12, { t0: 2, t1: 8, off: 0.55, r: 0.13 });
        cols(macon, A, -T / 2 + 0.25, { t0: 2, t1: 8, off: 0.08, r: 0.11 });
      }

      cols(
        macon,
        new Arch(0, hauteur + 0.6, ap - as * sqrt(2 * k - 1), 0.001, 1.4),
        -T / 2 - 0.12,
        {
          t0: 2,
          t1: 8,
          off: 0.16,
          r: 0.13,
        },
      );
      stringCourse(macon, -h, h, hauteur + 0.41, -T / 2, {
        t0: 1.8,
        t1: 2,
        dir: -1,
        h: 0.26,
        p: 0.33,
      });
      cornice(macon, -h, h, y1 - 0.1, -T / 2, 12, 13, -1);
    }

    macon.f = frame(0, 0, 0); // contreforts d'angle à colonnettes superposées
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const c = h - 0.15;
      macon.f = { ox: x * c, oy: 0, oz: z * c, sx: 1, sz: 0, dx: 0, dz: 1 };
      macon.block({
        s0: -1.05,
        s1: 1.05,
        y0,
        y1: hauteur,
        d0: -1.05,
        d1: 1.05,
        t0: 0.4,
        t1: 2,
        cs: 104,
        ch: 0.42,
      });
      for (let k = 0; k < 4; k++) {
        const e = 1.05 - k * 0.17;
        const ya = y0 - k * 0.36;
        macon.stone(0.3 - k * 0.1, MAT.ASHLAR);
        macon.quad(-e, ya, -e, e, ya, -e, e, ya, e, -e, ya, e, 0, -1, 0, 0);
        if (k < 3) {
          macon.block({
            s0: -e + 0.17,
            s1: e - 0.17,
            y0: ya - 0.36,
            y1: ya,
            d0: -e + 0.17,
            d1: e - 0.17,
            t0: 0.2 - k * 0.1,
            t1: 0.3 - k * 0.1,
            cs: 109 + k,
            ch: 0.36,
            core: false,
          });
        }
      } // trois assises en encorbellement sous les angles

      glCap(macon, 1.05, hauteur, 2);
      macon.block({
        s0: -0.8,
        s1: 0.8,
        y0: hauteur,
        y1: y1 + 0.3,
        d0: -0.8,
        d1: 0.8,
        t0: 2,
        t1: 12,
        cs: 105,
        ch: 0.42,
      });
      for (let i = 0; i < 8; i++) {
        const angle = ((i + 0.5) / 8) * 2 * PI;
        const rr = 1.02;
        const X = cos(angle) * rr;
        const Z = sin(angle) * rr;
        if (X * -x > 0.5 && Z * -z > 0.5) {
          continue;
        }

        const e = Math.max(abs(X), abs(Z));
        const px = (X / e) * 0.88;
        const pz = (Z / e) * 0.88;
        let y = hauteur + 0.1;
        for (let k = 0; k < 3; k++) {
          const yb = lerp(hauteur + 0.1, y1 + 0.1, (k + 1) / 3);
          base(macon, px, pz, 0.1, y, 0.3, { t: 2.2 + k * 3, n: 8, plinth: 0 });
          shaft(macon, px, pz, 0.1, y + 0.3, yb - 0.4, {
            t0: 2.4 + k * 3,
            t1: 5 + k * 3,
            n: 8,
            drum: 3,
          });
          capital(macon, px, pz, 0.1, yb - 0.4, 0.4, {
            t: 5.2 + k * 3,
            n: 8,
            leaves: 4,
            ab: 1.8,
            flare: 1.6,
          });
          y = yb;
        }
      }

      for (let k = 1; k < 3; k++) {
        stringCourse4(macon, 0.8, lerp(hauteur + 0.1, y1 + 0.1, k / 3) - 0.1, 2 + k * 3, 0.19);
      }

      stringCourse4(macon, 0.8, y1 + 0.12, 12.4, 0.19);
    }

    macon.f = frame(0, 0, 0);
    return macon;
  },
  /** Flèche octogonale de pierre, d'après le clocher vieux de Chartres (vers 1165). */
  spire(dims, { seed = 106, hs = 35 } = {}) {
    const macon = new Mason(seed);
    const v = levels(dims);
    const y0 = v.b1 + 0.5;
    const R = TW / 2 + 0.15;
    const nombre = 8;
    const ap = R * 0.98;
    const F0 = macon.f;
    const y1 = y0 + 5.2;
    // souche octogonale à gâbles
    for (let i = 0; i < nombre; i++) {
      const angle = (i / nombre) * 2 * PI;
      const x = cos(angle);
      const z = sin(angle);
      const L = 2 * ap * Math.tan(PI / 8);
      macon.f = { ox: x * ap, oy: 0, oz: z * ap, dx: x, dz: z, sx: z, sz: -x };
      const arc = new Arch(0, y0 + 0.5, y0 + 2.9, 1.05, 1.4);
      const diag = i & 1;
      macon.wall({
        s0: -L / 2,
        s1: L / 2,
        y0: v.b1,
        y1: y1,
        d0: -0.75,
        d1: 0,
        ops: [arc.hole(0.02)],
        t0: 0,
        t1: 3,
        cs: 107,
        ch: 0.42,
        bottom: diag ? 0 : -1,
      });
      archRing(
        macon,
        arc,
        profSmall(0.75, 0.3, 0.08, 4).map((liste) =>
          liste.map((p) => [p[0], p[1] - 0.375, p[2], p[3]]),
        ),
        { t0: 1.6, t1: 2.4, n: 6, jambs: true, jt0: 0.2, jt1: 1.6 },
      );
      const g = 3.4;
      const hw = (L / 2) * 0.92; // gâble
      macon.wall({
        s0: -hw,
        s1: hw,
        y0: y1,
        y1: y1 + g,
        d0: -0.42,
        d1: 0.08,
        clip: { s: 0, half: (y) => max(0, hw * (1 - (y - y1) / g)) },
        t0: 3,
        t1: 4.4,
        cs: 108,
      });
      for (const sg of [-1, 1]) {
        for (let k = 0; k < 4; k++) {
          macon.stone(4.4 + k * 0.05, MAT.MOULD);
          const u0 = k / 4;
          const u1 = (k + 1) / 4;
          macon.quad(
            sg * hw * (1 - u0),
            y1 + g * u0 + 0.12,
            0.2,
            sg * hw * (1 - u0),
            y1 + g * u0 + 0.12,
            -0.5,
            sg * hw * (1 - u1),
            y1 + g * u1 + 0.12,
            -0.5,
            sg * hw * (1 - u1),
            y1 + g * u1 + 0.12,
            0.2,
            sg * g,
            hw,
            0,
            0,
          );
          macon.quad(
            sg * hw * (1 - u0),
            y1 + g * u0 - 0.08,
            0.2,
            sg * hw * (1 - u1),
            y1 + g * u1 - 0.08,
            0.2,
            sg * hw * (1 - u1),
            y1 + g * u1 + 0.12,
            0.2,
            sg * hw * (1 - u0),
            y1 + g * u0 + 0.12,
            0.2,
            0,
            0,
            1,
            1,
          );
          macon.quad(
            sg * hw * (1 - u0),
            y1 + g * u0 - 0.08,
            -0.5,
            sg * hw * (1 - u1),
            y1 + g * u1 - 0.08,
            -0.5,
            sg * hw * (1 - u1),
            y1 + g * u1 + 0.12,
            -0.5,
            sg * hw * (1 - u0),
            y1 + g * u0 + 0.12,
            -0.5,
            0,
            0,
            -1,
            1,
          );
          macon.quad(
            sg * hw * (1 - u0),
            y1 + g * u0 - 0.08,
            0.2,
            sg * hw * (1 - u0),
            y1 + g * u0 - 0.08,
            -0.5,
            sg * hw * (1 - u1),
            y1 + g * u1 - 0.08,
            -0.5,
            sg * hw * (1 - u1),
            y1 + g * u1 - 0.08,
            0.2,
            -sg * g,
            -hw,
            0,
            1,
          );
        }
      }

      fleuron(macon, 0, y1 + g, -0.1, 0.2, 4.7);
      stringCourse(macon, -L / 2, L / 2, y1 - 0.1, 0, { t0: 3, t1: 3.1, h: 0.22, p: 0.14 });
      // pan de flèche : assises de pierre taillées en écailles
      const m = Math.round(hs / 0.46);
      const ent = (u) => 1 - pow(u, 0.985);
      for (let k = 0; k < m; k++) {
        const u0 = k / m;
        const u1 = (k + 1) / m;
        const r0 = ap * ent(u0) - 0.28 * (1 - u0);
        const r1 = ap * ent(u1) - 0.28 * (1 - u1);
        const w0 = r0 * Math.tan(PI / 8);
        const w1 = r1 * Math.tan(PI / 8);
        const Y0 = y1 + hs * u0;
        const Y1 = y1 + hs * u1;
        const q = max(1, Math.round((2 * w0) / 0.62));
        for (let j = 0; j < q; j++) {
          const e0 = (j + (k & 1 && j ? 0.5 : 0)) / q;
          const e1 = j === q - 1 ? 1 : (j + 1 + (k & 1 ? 0.5 : 0)) / q;
          if (e0 >= e1) {
            continue;
          }

          macon.stone(
            5 + u0 * 9 + (i * 0.11 + (j / q) * 0.1) * 0.1,
            MAT.ASHLAR,
            j ? null : [0, Y1, r1 - ap],
          );
          macon.quad(
            lerp(-w0, w0, e0),
            Y0,
            r0 - ap + 0.05,
            lerp(-w0, w0, e1),
            Y0,
            r0 - ap + 0.05,
            lerp(-w1, w1, e1),
            Y1,
            r1 - ap,
            lerp(-w1, w1, e0),
            Y1,
            r1 - ap,
            0,
            ap,
            hs,
            0,
          );
          macon.quad(
            lerp(-w0, w0, e0),
            Y0,
            r0 - ap - 0.02,
            lerp(-w0, w0, e1),
            Y0,
            r0 - ap - 0.02,
            lerp(-w0, w0, e1),
            Y0,
            r0 - ap + 0.05,
            lerp(-w0, w0, e0),
            Y0,
            r0 - ap + 0.05,
            0,
            -1,
            0,
            1,
          );
        }

        if (k % 12 === 11) {
          macon.stone(5 + u0 * 9 + 0.1, MAT.MOULD);
        }
      }

      // arêtiers : tore sur chaque angle
      const ea = ((i + 0.5) / nombre) * 2 * PI;
      const ex = cos(ea);
      const ez = sin(ea);
      const er = ap / cos(PI / 8);
      macon.f = { ox: 0, oy: 0, oz: 0, sx: 1, sz: 0, dx: 0, dz: 1 };
      const sg = 14;
      for (let k = 0; k < sg; k++) {
        const u0 = k / sg;
        const u1 = (k + 1) / sg;
        macon.stone(5 + u0 * 9 + 0.2, MAT.MOULD);
        const ra = er * ent(u0) - 0.3 * (1 - u0);
        const rb = er * ent(u1) - 0.3 * (1 - u1);
        const c = lerp(0.16, 0.07, u0);
        const c2 = lerp(0.16, 0.07, u1);
        const ring = (r, y, rr) =>
          Array.from({ length: 5 }, (_, j) => {
            const angle2 = -PI / 2 + (j / 4) * PI;
            const o = cos(angle2) * rr;
            const s = sin(angle2) * rr;
            return [
              ex * (r + o) - ez * s, y, ez * (r + o) + ex * s, ex * cos(angle2) - ez * sin(angle2),
              ez * cos(angle2) + ex * sin(angle2),
            ];
          });
        const A = ring(ra, y1 + hs * u0, c);
        const B = ring(rb, y1 + hs * u1, c2);
        for (let j = 0; j < 4; j++) {
          const v = (p, e) =>
            macon.v(p[0], p[1], p[2], p[3], 0.15, p[4], e ? 1 : 0, 1, e ? 0 : 1, 1);
          macon.quadI(v(A[j]), v(A[j + 1]), v(B[j + 1], 1), v(B[j], 1), 1);
        }
      }
    }

    // revers des pans, vu par les lucarnes
    macon.f = F0;
    for (let i = 0; i < nombre; i++) {
      const angle0 = ((i - 0.5) / nombre) * 2 * PI;
      const angle1 = ((i + 0.5) / nombre) * 2 * PI;
      const am = (i / nombre) * 2 * PI;
      const sg = 6;
      for (let k = 0; k < sg; k++) {
        const r = (u) => ((ap - 0.62) / cos(PI / 8)) * (1 - u) + 0.02;
        const u0 = k / sg;
        const u1 = (k + 1) / sg;
        const rayon0 = r(u0);
        const rayon1 = r(u1);
        const Y0 = lerp(y1 - 0.15, y1 + hs - 0.6, u0);
        const Y1 = lerp(y1 - 0.15, y1 + hs - 0.6, u1);
        macon.stone(5.3 + u1 * 9, MAT.RUBBLE);
        macon.quad(
          rayon0 * cos(angle0),
          Y0,
          rayon0 * sin(angle0),
          rayon0 * cos(angle1),
          Y0,
          rayon0 * sin(angle1),
          rayon1 * cos(angle1),
          Y1,
          rayon1 * sin(angle1),
          rayon1 * cos(angle0),
          Y1,
          rayon1 * sin(angle0),
          -cos(am),
          -0.2,
          -sin(am),
          0,
          true,
        );
      }
    }

    // platelage des angles, entre l'octogone et le carré
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      macon.stone(0.3, MAT.ASHLAR);
      const V = (x, z) => macon.v(sx * x, y0 + 0.01, sz * z, 0, 1, 0, 1, 1, 1, 1);
      macon.tri(V(6.3, 1.9), V(1.9, 6.3), V(6.3, 6.3), 0);
    }

    fleuron(macon, 0, y1 + hs - 0.35, 0, 0.36, 14.6);
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      octTop(macon, x * (TW / 2 + 0.35), z * (TW / 2 + 0.35), 0.95, v.b1 + 0.35, 4.4, 6.2, 0.5, 5);
    }

    return macon;
  },
  /** Souche de la charpente au revers de la façade : pignon ouest. */
};
const pow = Math.pow;

function glCap(macon, w, y, t) {
  for (let i = 0; i < 4; i++) {
    const F0 = macon.f;
    const repere = frame(0, 0, (i * PI) / 2);
    const g = {
      ox: F0.ox,
      oy: F0.oy,
      oz: F0.oz,
      sx: repere.sx,
      sz: repere.sz,
      dx: repere.dx,
      dz: repere.dz,
    };
    macon.f = g;
    macon.stone(t, MAT.ASHLAR);
    const o = w + 0.05;
    const q = w - 0.28;
    macon.quad(-o, y, o, o, y, o, q, y + 0.42, q, -q, y + 0.42, q, 0, 1, 0.8, 0);
    macon.quad(-o, y - 0.1, o, o, y - 0.1, o, o, y, o, -o, y, o, 0, 0, 1, 0);
    macon.quad(
      -o,
      y - 0.1,
      w - 0.02,
      o,
      y - 0.1,
      w - 0.02,
      o,
      y - 0.1,
      o,
      -o,
      y - 0.1,
      o,
      0,
      -1,
      0,
      0,
      true,
    );
    macon.f = F0;
  }
}
