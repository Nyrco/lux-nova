import * as THREE from 'three';
import { litMaterial } from '../gfx/pipeline.js';
import { T as TX } from '../gfx/materials.js';
import { Mason, frame } from '../arch/builder.js';
import { WM, pole, ladderGeo } from '../world/works.js';
import { beam } from '../arch/roof.js';
import { Props } from '../world/site.js';
import { freeCraft } from '../world/pool.js';
import { chassis, roue, roule } from '../world/brouette.js';
import { charges } from './charges.js';
import { beastLook } from '../world/people.js';
import { GND, DIG, DIG_GLSL } from '../world/terrain.js';
import { clamp, damp, lerp } from '../core/util.js';
import { profRib } from '../arch/shapes.js';
const { PI, sin, cos, hypot, atan2, max, min, abs, sign, pow, sqrt } = Math;

// Ce que le joueur prend, porte et pose. Chaque chose a une forme, une façon d'être tenue à deux
// mains ou à une,
// et suit le regard quand on la porte.
const fab = (seed, action) => {
  const macon = new Mason(seed);
  macon.f = frame(0, 0, 0);
  macon.fin = 1;
  action(macon);
  return macon.finish();
};

const st = (liste) =>
  liste.map(([r, y], i) => {
    const a = liste[max(0, i - 1)];
    const c = liste[min(liste.length - 1, i + 1)];
    const nx = c[1] - a[1];
    const ny = a[0] - c[0];
    const distance = hypot(nx, ny) || 1;
    return [r, y, nx / distance, ny / distance];
  });
const anse = (macon, rayon, y, h, m = WM.ROPE) => {
  let p = [-rayon, y, 0];
  for (let i = 1; i <= 7; i++) {
    const angle = PI - (i / 7) * PI;
    const q = [cos(angle) * rayon, y + sin(angle) * h, 0];
    pole(macon, p, q, 0.011, 0.011, 1, m, 5);
    p = q;
  }
};

const seau = (macon, plein, mat) => {
  macon.stone(1, WM.OAK);
  macon.tint = 4;
  macon.lathe(
    0,
    0,
    [
      st([ [0.115, 0], [0.128, 0.1], [0.15, 0.26], ]),
      st([ [0.15, 0.26], [0.138, 0.26], [0.112, 0.03], ]),
      [[0.112, 0.03, 0, 1], [0.001, 0.03, 0, 1]], [[0.001, 0.012, 0, -1], [0.117, 0.012, 0, -1]],
    ],
    { n: 22, g: 0 },
  );
  macon.tint = 0;
  for (const y of [0.05, 0.2]) {
    macon.stone(1, WM.IRON);
    const r = 0.118 + y * 0.125;
    macon.lathe(
      0,
      0,
      [st([ [r + 0.004, y - 0.013], [r + 0.006, y + 0.013], ])],
      { n: 22, g: 0 },
    );
  }

  anse(macon, 0.146, 0.25, 0.17);
  if (plein) {
    macon.stone(1, mat);
    if (mat === WM.WATER) {
      macon.lathe(
        0,
        0,
        [[[0.134, 0.215, 0, 1], [0.001, 0.215, 0, 1]]],
        { n: 22, g: 0 },
      );
    } else {
      macon.lathe(
        0,
        0,
        [[[0.138, 0.215, 0.2, 1], [0.08, 0.275, 0.15, 1], [0.001, 0.3, 0, 1]]],
        { n: 12, g: 0 },
      );
    }
  }
};

const plaque = (macon, liste, y0, y1) => {
  for (const s of [-1, 1]) {
    for (let i = 0; i < liste.length - 1; i++) {
      const A = liste[i];
      const B = liste[i + 1];
      macon.quad(A[0], y1, 0, B[0], y1, 0, B[0], y1, B[1] * s, A[0], y1, A[1] * s, 0, 1, 0, 0);
      macon.quad(A[0], y0, 0, B[0], y0, 0, B[0], y0, B[1] * s, A[0], y0, A[1] * s, 0, -1, 0, 0);
      const dx = B[0] - A[0];
      const dz = B[1] - A[1];
      const distance = hypot(dx, dz);
      macon.quad(
        A[0],
        y0,
        A[1] * s,
        B[0],
        y0,
        B[1] * s,
        B[0],
        y1,
        B[1] * s,
        A[0],
        y1,
        A[1] * s,
        -dz / distance,
        0,
        (dx / distance) * s,
        0,
      );
    }
  }

  const E = liste[liste.length - 1];
  macon.quad(E[0], y0, E[1], E[0], y0, -E[1], E[0], y1, -E[1], E[0], y1, E[1], 1, 0, 0, 0);
};

/**
 * Une lame : deux faces un peu creuses qui se rejoignent aux bords. l(y) : demi-largeur ; haut(u),
 * bas(u) : ses deux bouts, u de −1 à 1 ; e : demi-épaisseur au milieu.
 */
const pale = (
  macon,
  mat,
  { l: action, haut, bas = () => 0, e, creux = 0.01, tint = 0, nu = 16, nv = 12 },
) => {
  macon.stone(1, mat);
  macon.tint = tint;
  const P = (u, v, s) => {
    const h = haut(u);
    const o = bas(u);
    const y = o + (h - o) * v;
    const w = action(y);
    const f = min(1, (1 - abs(u)) * 7) ** 0.5;
    const g = min(1, (y - o) / 0.035) ** 0.7;
    const t = max(0.0012, e * (0.35 + 0.65 * f) * (0.1 + 0.9 * g));
    return [u * w, y, creux * u * u + s * t, w, y - o, h - y];
  };

  const U = (i) => {
    const q = (i / nu) * 2 - 1;
    return sign(q) * (1 - (1 - abs(q)) ** 1.35);
  };

  const V = (j) => (j / nv) ** 1.3;
  const bord = [];
  for (const s of [-1, 1]) {
    const liste = [];
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const u = U(i);
        const v = V(j);
        const p = P(u, v, s);
        const d = 1e-3;
        const a = P(max(-1, u - d), v, s);
        const c = P(min(1, u + d), v, s);
        const m = P(u, max(0, v - d), s);
        const n = P(u, min(1, v + d), s);
        const t = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        const q = [n[0] - m[0], n[1] - m[1], n[2] - m[2]];
        const N = [t[1] * q[2] - t[2] * q[1], t[2] * q[0] - t[0] * q[2], t[0] * q[1] - t[1] * q[0]];
        const k = s * (hypot(...N) || 1) * (N[2] < 0 ? -1 : 1);
        liste.push(
          macon.v(
            p[0],
            p[1],
            p[2],
            N[0] / k,
            N[1] / k,
            N[2] / k,
            (u + 1) * p[3],
            p[4],
            (1 - u) * p[3],
            p[5],
          ),
        );
      }
    }

    const w = nu + 1;
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        macon.quadI(
          liste[j * w + i],
          liste[j * w + i + 1],
          liste[(j + 1) * w + i + 1],
          liste[(j + 1) * w + i],
          0,
        );
      }
    }
  }

  for (const [k, nombre, f, N] of [
    [0, nv, (t) => [-1, V(t)], [-1, 0]],
    [1, nv, (t) => [1, V(t)], [1, 0]],
    [2, nu, (t) => [U(t), 0], [0, -1]],
    [3, nu, (t) => [U(t), 1], [0, 1]],
  ]) {
    let p = null;
    for (let i = 0; i <= nombre; i++) {
      const [u, v] = f(i);
      const A = P(u, v, -1);
      const B = P(u, v, 1);
      const liste = [A, B].map((c, z) =>
        macon.v(c[0], c[1], c[2], N[0], N[1], 0, i * 0.02, c[4] + z * 0.003, 0.02, 0.02),
      );
      if (p) {
        macon.quadI(p[0], liste[0], liste[1], p[1], 0);
      }

      p = liste;
    }
  }

  macon.tint = 0;
};

const epaule = (y, y0, h) => (y < y0 ? 1 : sqrt(max(0.02, 1 - ((y - y0) / h) ** 2 * 0.92)));
const rond = (r) => (u) => r * u * u * u * u;
/** Un manche tourné à la plane, un peu renflé là où la main serre, et sa poignée en T. */
const manche = (macon, y0, y1, r0, r1, t) => {
  macon.stone(1, WM.OAK);
  macon.tint = 3;
  macon.lathe(
    0,
    0,
    [
      st(
        Array.from({ length: 9 }, (_, k) => [
          lerp(r0, r1, k / 8) * (1 + 0.06 * sin(k * 1.4) - 0.04 * cos(k * 2.3)),
          lerp(y0, y1, k / 8),
        ]),
      ),
    ],
    { n: 14, g: 0 },
  );
  macon.tint = 0;
  pole(macon, [-t * 0.8, y1, 0], [t * 0.8, y1, 0], 0.0168, 0.0168, 1, WM.OAK, 12, false);
  for (const s of [-1, 1]) {
    pole(macon, [s * t * 0.8, y1, 0], [s * t, y1, 0], 0.0165, 0.0115, 1, WM.OAK, 12);
  }
};

/** Une tête de clou forgé. */
const clou = (macon, x, y, z, s) => {
  pole(macon, [x, y, z - s * 0.002], [x, y, z + s * 0.0022], 0.0062, 0.0042, 1, WM.IRON, 7);
};

/** Le bord roulé d'un panier : des brins tordus qui font le tour. */
const cercle = (macon, rayon, y, e, nombre = 24) => {
  for (let i = 0; i < nombre; i++) {
    const angle = (i / nombre) * 2 * PI;
    const c = ((i + 1) / nombre) * 2 * PI;
    pole(
      macon,
      [cos(angle) * rayon, y, sin(angle) * rayon],
      [cos(c) * rayon, y, sin(c) * rayon],
      e,
      e,
      1,
      WM.WICKER,
      7,
      false,
    );
  }
};

// pierre litée : un cube dont les flancs montrent les feuilles ; y0..y1 : l'épaisseur gardée
const litee = (macon, y0, y1) => {
  const r = 0.23;
  macon.stone(1, WM.CUT);
  macon.tint = 3;
  macon.box(-r, r, y0, y1, -r, r, [0, 0, -1, -1, 0, 0]);
  macon.tint = 4;
  macon.box(-r, r, y0, y1, -r, r, [-1, -1, 0, 0, -1, -1]);
};

const { exp } = Math;
/** Traits gravés dans une face z : L = lignes [[u, v]…], w : demi-largeur. */
const sillons = (macon, L, w, z, k = 1) => {
  macon.stone(1, WM.CUT);
  const ao = macon.ao;
  for (const liste of L) {
    for (let i = 0; i < liste.length - 1; i++) {
      const a = liste[i];
      const c = liste[i + 1];
      const dx = c[0] - a[0];
      const dy = c[1] - a[1];
      const distance = hypot(dx, dy) || 1;
      const nx = (-dy / distance) * w;
      const ny = (dx / distance) * w;
      const ex = (dx / distance) * w;
      const ey = (dy / distance) * w;
      const P = [[a[0] * k - ex, a[1] * k - ey], [c[0] * k + ex, c[1] * k + ey]];
      for (const s of [-1, 1]) {
        macon.ao = 34;
        const o = [
          [P[0][0], P[0][1]], [P[1][0], P[1][1]], [P[1][0] + nx * s, P[1][1] + ny * s],
          [P[0][0] + nx * s, P[0][1] + ny * s],
        ];
        if (s > 0) {
          macon.quad(
            o[0][0],
            o[0][1],
            z,
            o[1][0],
            o[1][1],
            z,
            o[2][0],
            o[2][1],
            z,
            o[3][0],
            o[3][1],
            z,
            0,
            0,
            1,
            0,
          );
        } else {
          macon.quad(
            o[1][0],
            o[1][1],
            z,
            o[0][0],
            o[0][1],
            z,
            o[3][0],
            o[3][1],
            z,
            o[2][0],
            o[2][1],
            z,
            0,
            0,
            1,
            0,
          );
        }
      }
    }
  }

  macon.ao = ao;
};

/** La marque de Jehanne : un seau, avec son anse. */
const SEAU_L = [
  [[-0.075, 0.045], [-0.052, -0.075], [0.052, -0.075], [0.075, 0.045], [-0.075, 0.045]],
  [[-0.075, 0.045], [-0.055, 0.098], [-0.02, 0.122], [0.02, 0.122], [0.055, 0.098], [0.075, 0.045]],
];
/** Flèche d'un arc de rayon R, bombé vers +x, à la cote z de sa corde. */
const arcX = (z, R) => Math.sqrt(R * R - z * z) - R + 0.3;
/** Tronc courbe : axe(t), rayon(t), t de 0 à 1. Le dessus est dressé à plat, on y voit le fil. */
const tronc = (macon, axe, ray, seed = 1, plat = true) => {
  const nombre = 15;
  const m = 22;
  const liste = [];
  const T = (t) => {
    const a = axe(max(0, t - 0.01));
    const c = axe(min(1, t + 0.01));
    const d = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const distance = hypot(...d);
    return d.map((v) => v / distance);
  };

  macon.stone(1, WM.BARK);
  macon.tint = 1;
  let s = 0;
  let q = null;
  for (let j = 0; j <= m; j++) {
    const t = j / m;
    const c = axe(t);
    const u = T(t);
    const r = ray(t);
    if (q) {
      s += hypot(c[0] - q[0], c[1] - q[1], c[2] - q[2]);
    }

    q = c;
    const distance = hypot(u[0], u[2]) || 1;
    const x = [u[2] / distance, 0, -u[0] / distance];
    const y = [x[1] * u[2] - x[2] * u[1], x[2] * u[0] - x[0] * u[2], x[0] * u[1] - x[1] * u[0]];
    const sens = y[1] > 0 ? -1 : 1;
    const liste2 = [];
    for (let i = 0; i <= nombre; i++) {
      const w = (i / nombre) * 2 * PI;
      const k = 1 + 0.035 * sin(w * 3 + seed + t * 4) + 0.02 * sin(w * 5 + t * 9);
      const cosinus = cos(w);
      const sinus = sin(w);
      const N = [0, 1, 2].map((e) => x[e] * cosinus - y[e] * sens * sinus);
      let pt = N.map((v, rang) => c[rang] + v * r * k);
      if (plat && pt[1] > c[1] + r * 0.78) {
        pt[1] = c[1] + r * 0.78;
      }

      liste2.push(macon.v(...pt, ...N, min(3.9, s % 3.8), (w / (2 * PI)) * 2 * r * PI + 0.1, 1, 1));
    }

    liste.push(liste2);
  }

  for (let j = 0; j < m; j++) {
    for (let i = 0; i < nombre; i++) {
      macon.quadI(liste[j][i], liste[j][i + 1], liste[j + 1][i + 1], liste[j + 1][i], 0);
    }
  }

  for (const e of [0, 1]) {
    const c = axe(e);
    const u = T(e).map((v) => v * (e ? 1 : -1));
    const rayon = ray(e) * 0.99;
    const distance = hypot(u[0], u[2]) || 1;
    const x = [u[2] / distance, 0, -u[0] / distance];
    macon.stone(1, WM.OAK);
    macon.tint = 2;
    const o = macon.v(...c, ...u, 0, rayon, 1, 1);
    let p = -1;
    for (let i = 0; i <= nombre; i++) {
      const w = (i / nombre) * 2 * PI;
      const pt = [
        c[0] + x[0] * cos(w) * rayon,
        min(c[1] + rayon * (plat ? 0.78 : 1), c[1] + sin(w) * rayon),
        c[2] + x[2] * cos(w) * rayon,
      ];
      const v = macon.v(...pt, ...u, hypot(pt[0] - c[0], pt[1] - c[1], pt[2] - c[2]), 0, 1, 1);
      if (i) {
        macon.tri(o, p, v, 0);
      }

      p = v;
    }
  }

  macon.tint = 0;
  if (plat) {
    macon.stone(1, WM.OAK);
    let L = null;
    let l = 0;
    q = null;
    for (let j = 0; j <= m; j++) {
      const t = j / m;
      const c = axe(t);
      const u = T(t);
      const r = ray(t) * 0.6;
      const distance = hypot(u[0], u[2]);
      const x = [u[2] / distance, -u[0] / distance];
      if (q) {
        l += hypot(c[0] - q[0], c[2] - q[2]);
      }

      q = c;
      const y = c[1] + ray(t) * 0.785;
      const A = macon.v(c[0] - x[0] * r, y, c[2] - x[1] * r, 0, 1, 0, l % 3.9, 0.03, 2, 0.4);
      const B = macon.v(
        c[0] + x[0] * r,
        y,
        c[2] + x[1] * r,
        0,
        1,
        0,
        l % 3.9,
        0.03 + 2 * r,
        2,
        0.03,
      );
      if (L) {
        macon.quadI(L[0], L[1], B, A, 0);
      }

      L = [A, B];
    }
  }
};

/**
 * Planche courbe posée à plat : p(i) = [x, z, nx, nz] sur l'axe ; w : demi-largeur ; y0..y1 :
 * épaisseur.
 */
const lame = (b, action, nombre, w, y0, y1) => {
  let l = 0;
  for (let i = 0; i < nombre; i++) {
    const A = action(i);
    const B = action(i + 1);
    const distance = hypot(B[0] - A[0], B[1] - A[1]);
    const pt = (q, s, y) => [q[0] + q[2] * w * s, y, q[1] + q[3] * w * s];
    const v = (q, s, y, N, e) => b.v(...pt(q, s, y), ...N, min(3.9, e), w + s * w, 1, w - s * w);
    for (const [y, g] of [[y0, -1], [y1, 1]]) {
      b.quadI(
        v(A, -1, y, [0, g, 0], l),
        v(A, 1, y, [0, g, 0], l),
        v(B, 1, y, [0, g, 0], l + distance),
        v(B, -1, y, [0, g, 0], l + distance),
        0,
      );
    }

    for (const s of [-1, 1]) {
      b.quadI(
        v(A, s, y0, [A[2] * s, 0, A[3] * s], l),
        v(A, s, y1, [A[2] * s, 0, A[3] * s], l),
        v(B, s, y1, [B[2] * s, 0, B[3] * s], l + distance),
        v(B, s, y0, [B[2] * s, 0, B[3] * s], l + distance),
        0,
      );
    }

    l += distance;
  }
};

/** Courbe du grand cintre, rayon 3 m : u de 0 (naissance) à 1 (pointe) ; s : côté ; o : retrait. */
const courbe = (u, s, o = 0) => {
  const angle = u * 1.231;
  const rayon = 3 + o;
  return [s * (cos(angle) * rayon - 1), 6.3 + sin(angle) * rayon];
};

/** Pièce courbe équarrie, de u0 à u1. bris : échardes au bout (1 : en haut, −1 : en bas). */
const madrier = (macon, s, u0, u1, bris = 0) => {
  const nombre = max(4, Math.round((u1 - u0) * 14));
  const w = 0.1;
  const z = 0.085;
  macon.stone(1, WM.OAK);
  let l = 0;
  for (let i = 0; i < nombre; i++) {
    const angle = lerp(u0, u1, i / nombre);
    const c = lerp(u0, u1, (i + 1) / nombre);
    const p = (o) => courbe(angle, s, o);
    const q = (o) => courbe(c, s, o);
    const d = 3.69 * (c - angle);
    const na = [s * cos(angle * 1.231), sin(angle * 1.231)];
    const nc = [s * cos(c * 1.231), sin(c * 1.231)];
    const V = (P, Z, N, e, f) => macon.v(P[0], P[1], Z, ...N, e, f, 2, 0.2 - f);
    for (const g of [-1, 1]) {
      macon.quadI(
        V(p(-w), g * z, [0, 0, g], l, 0.01),
        V(p(w), g * z, [0, 0, g], l, 0.19),
        V(q(w), g * z, [0, 0, g], l + d, 0.19),
        V(q(-w), g * z, [0, 0, g], l + d, 0.01),
        0,
      );
      macon.quadI(
        V(p(w * g), -z, [na[0] * g, na[1] * g, 0], l, 0.01),
        V(p(w * g), z, [na[0] * g, na[1] * g, 0], l, 0.17),
        V(q(w * g), z, [nc[0] * g, nc[1] * g, 0], l + d, 0.17),
        V(q(w * g), -z, [nc[0] * g, nc[1] * g, 0], l + d, 0.01),
        0,
      );
    }

    l += d;
  }

  if (bris) {
    const u = bris > 0 ? u1 : u0;
    for (let i = 0; i < 9; i++) {
      const o = lerp(-0.085, 0.085, i / 8);
      const zz = (((i * 5) % 9) / 8 - 0.5) * 0.14;
      const e = 0.05 + ((i * 7) % 5) * 0.028;
      const p = courbe(u, s, o);
      const q = courbe(u + bris * e, s, o + 0.01);
      beam(macon, [p[0], p[1], zz], [q[0], q[1], zz], 0.024, 0.02, 1);
    }
  }
};

// la potence d'un levage : son bras et ses joues, la roue à gorge entre les joues, l'axe de fer qui
// la tient
const bras = (macon) => {
  beam(macon, [0, 0.1, -0.35], [0, 0.1, 2.0], 0.15, 0.18, 1);
  beam(macon, [0, -1.25, 0.1], [0, 0.02, 1.25], 0.11, 0.13, 1);
  for (const s of [-1, 1]) {
    beam(macon, [s * 0.092, 0.05, 1.86], [s * 0.092, -0.45, 1.86], 0.044, 0.15, 1);
  }

  for (const y of [-1.25, 0.1]) {
    macon.stone(1, WM.IRON);
    macon.lathe(
      0,
      0,
      [st([ [0.165, y - 0.05], [0.175, y], [0.165, y + 0.05], ])],
      { n: 12, g: 0 },
    );
  }
};

const rea = (macon, y, z) => {
  for (const [x0, x1, r0, r1] of [
    [-0.052, -0.034, 0.146, 0.146], [-0.034, -0.014, 0.146, 0.112], [-0.014, 0.014, 0.112, 0.112],
    [0.014, 0.034, 0.112, 0.146], [0.034, 0.052, 0.146, 0.146],
  ]) {
    macon.stone(1, WM.OAK);
    pole(macon, [x0, y, z], [x1, y, z], r0, r1, 1, WM.OAK, 20, abs(x0 + x1) > 0.08);
  }

  macon.stone(1, WM.IRON);
  pole(macon, [-0.056, y, z], [0.056, y, z], 0.036, 0.036, 1, WM.IRON, 10);
};

const pivot = (macon, y, z) => {
  pole(macon, [-0.15, y, z], [0.15, y, z], 0.016, 0.016, 1, WM.IRON, 8);
  pole(macon, [0.135, y, z], [0.155, y, z], 0.03, 0.03, 1, WM.IRON, 8);
};

const lie = (macon, x, y, z) =>
  pole(macon, [x, y - 0.09, z], [x, y + 0.09, z], 0.092, 0.092, 1, WM.ROPE, 8, false);
export const FORMES = {
  // chez la verrière et dans le chœur : la règle à mesurer, le pupitre et sa chandelle, le fer à
  // fendre, le plomb, l'étain, la caisse garnie de paille
  pige: (macon) => {
    macon.stone(1, WM.OAK);
    macon.box(0, 1.45, -0.017, 0.017, -0.007, 0.007, [0, 0, 0, 0, 0, 0]);
    for (const x of [0.02, 0.5, 0.98, 1.43]) {
      macon.stone(1, WM.ROPE);
      macon.box(x - 0.008, x + 0.008, -0.0195, 0.0195, -0.0095, 0.0095, [0, 0, 0, 0, 0, 0]);
    }
  },
  lutrin: (macon) => {
    beam(macon, [-0.3, 0.03, 0], [0.3, 0.03, 0], 0.08, 0.06, 1);
    beam(macon, [0, 0.03, -0.3], [0, 0.03, 0.3], 0.08, 0.06, 1);
    pole(macon, [0, 0.05, 0], [0, 1.02, 0], 0.034, 0.028, 1, WM.OAK, 9);
    const P = (x, v, e) => [x, 1.1 + v * 0.5 + e * 0.87, v * 0.87 - e * 0.5];
    macon.stone(1, WM.OAK);
    const q = (a, c, d, f, n) => macon.quad(...a, ...c, ...d, ...f, ...n, 0);
    q(P(-0.27, -0.19, 0), P(0.27, -0.19, 0), P(0.27, 0.19, 0), P(-0.27, 0.19, 0), [0, 0.87, -0.5]);
    q(
      P(0.27, -0.19, -0.03),
      P(-0.27, -0.19, -0.03),
      P(-0.27, 0.19, -0.03),
      P(0.27, 0.19, -0.03),
      [0, -0.87, 0.5],
    );
    q(
      P(-0.27, 0.19, 0),
      P(0.27, 0.19, 0),
      P(0.27, 0.19, -0.03),
      P(-0.27, 0.19, -0.03),
      [0, 0.5, 0.87],
    );
    q(
      P(0.27, -0.19, 0),
      P(-0.27, -0.19, 0),
      P(-0.27, -0.19, -0.03),
      P(0.27, -0.19, -0.03),
      [0, -0.5, -0.87],
    );
    for (const s of [-1, 1]) {
      q(
        P(s * 0.27, -0.19, 0),
        P(s * 0.27, 0.19, 0),
        P(s * 0.27, 0.19, -0.03),
        P(s * 0.27, -0.19, -0.03),
        [s, 0, 0],
      );
    }

    macon.stone(1, WM.HIDE);
    q(
      P(-0.21, -0.15, 0.012),
      P(0.21, -0.15, 0.012),
      P(0.21, 0.15, 0.012),
      P(-0.21, 0.15, 0.012),
      [0, 0.87, -0.5],
    );
    macon.stone(1, WM.LIME);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const u0 = (i / 4) * 0.195;
        const u1 = ((i + 1) / 4) * 0.195;
        const h = (u) => 0.016 + 0.022 * sin(min(1, u / 0.195) * PI * 0.9 + 0.25);
        q(
          P(s * u0, -0.138, h(u0)),
          P(s * u1, -0.138, h(u1)),
          P(s * u1, 0.138, h(u1)),
          P(s * u0, 0.138, h(u0)),
          [0, 0.87, -0.5],
        );
      }
    }

    pole(macon, [0.22, 1.12, 0.1], [0.385, 1.15, 0.1], 0.009, 0.008, 1, WM.IRON, 6);
    macon.stone(1, WM.IRON);
    macon.lathe(
      0.385,
      0.1,
      [
        st([ [0.001, 1.146], [0.04, 1.15], [0.044, 1.16], ]),
        st([ [0.044, 1.16], [0.001, 1.157], ]),
      ],
      { n: 12, g: 0 },
    );
  },
  // échafaud bas, devant une fenêtre : cinq planches sur quatre perches
  estrade: (macon) => {
    for (const x of [-1.36, 1.36]) {
      for (const z of [-0.5, 0.5]) {
        pole(macon, [x, 0, z], [x, 2.02 + (x * z > 0 ? 0.22 : 0), z], 0.058, 0.048, 1, WM.BARK, 9);
        lie(macon, x, 1.755, z);
      }

      pole(macon, [x, 1.755, -0.68], [x, 1.755, 0.66], 0.05, 0.045, 1, WM.BARK, 8);
    }

    pole(macon, [-1.36, 0.25, -0.55], [1.36, 1.62, -0.55], 0.036, 0.03, 1, WM.BARK, 7);
    for (let i = 0; i < 5; i++) {
      macon.tint = i === 3 ? 1 : 0;
      beam(
        macon,
        [-1.56 + (i % 2) * 0.06, 1.832, -0.46 + i * 0.232],
        [1.54 - (i % 3) * 0.05, 1.832, -0.46 + i * 0.232],
        0.22,
        0.055,
        1,
      );
    }

    macon.tint = 0;
  },
  chandelle: (macon) => {
    macon.stone(1, WM.IRON);
    macon.lathe(
      0,
      0,
      [
        st([ [0.001, 0], [0.044, 0.004], [0.05, 0.016], ]),
        st([ [0.05, 0.016], [0.042, 0.012], [0.017, 0.01], ]),
      ],
      { n: 14, g: 0 },
    );
    macon.stone(1, WM.CLOTH);
    macon.lathe(
      0,
      0,
      [
        st([ [0.0165, 0.008], [0.015, 0.07], [0.014, 0.128], ]),
        [[0.014, 0.128, 0, 1], [0.001, 0.124, 0, 1]],
      ],
      { n: 11, g: 0 },
    );
    macon.lathe(
      0.01,
      0.009,
      [st([ [0.004, 0.02], [0.0055, 0.07], [0.003, 0.112], ])],
      { n: 6, g: 0 },
    );
    macon.stone(1, WM.HIDE);
    pole(macon, [0, 0.124, 0], [0.002, 0.14, 0], 0.0016, 0.0012, 1, WM.HIDE, 4);
  },
  // fer à fendre le verre : le manche vers soi (+z), la pointe rouge devant (−z)
  ferV: (macon) => {
    pole(macon, [0, 0, 0.13], [0, 0, -0.03], 0.015, 0.013, 1, WM.OAK, 9);
    pole(macon, [0, 0, -0.03], [0, -0.004, -0.31], 0.0065, 0.006, 1, WM.IRON, 7);
    pole(macon, [0, -0.004, -0.31], [0, -0.022, -0.375], 0.006, 0.005, 1, WM.EMBER, 7);
  },
  plombF: (macon) => {
    macon.stone(1, 1);
    macon.lathe(
      0,
      0,
      [st([ [0.004, 0], [0.004, 0.02], ])],
      { n: 6, g: 0 },
    );
  },
  craie: (macon) => {
    macon.stone(1, WM.LIME);
    macon.lathe(
      0,
      0,
      [st([ [0.001, 0], [0.0085, 0.004], [0.01, 0.03], [0.0095, 0.075], [0.001, 0.078], ])],
      { n: 8, g: 0 },
    );
  },
  /**
   * Le même, debout sur le dallage : pour lever à l'intérieur, là où aucun échafaudage ne le tient.
   */
  matH: (macon) => {
    beam(macon, [0, -8.24, -0.02], [0, 0.42, -0.02], 0.2, 0.2, 1);
    for (const s of [-1, 1]) {
      beam(macon, [s * 1.0, -8.18, -0.1], [0, -6.4, -0.1], 0.11, 0.11, 1);
    }

    beam(macon, [-1.15, -8.12, -0.02], [1.15, -8.12, -0.02], 0.16, 0.16, 1);
  },
  /** Le même, debout sur le plancher d'un échafaudage. */
  matE: (macon) => {
    beam(macon, [0, -2.56, -0.02], [0, 0.42, -0.02], 0.2, 0.2, 1);
    for (const s of [-1, 1]) {
      beam(macon, [s * 0.62, -2.42, -0.1], [0, -1.25, -0.1], 0.11, 0.11, 1);
    }

    beam(macon, [-0.78, -2.39, -0.1], [0.78, -2.39, -0.1], 0.13, 0.1, 1);
  },
  mat: (macon) => {
    beam(macon, [0, -3.3, -0.02], [0, 0.42, -0.02], 0.2, 0.2, 1);
    for (const s of [-1, 1]) {
      beam(macon, [s * 0.56, -3.2, -0.1], [0, -1.7, -0.1], 0.11, 0.11, 1);
    }
  },
  /* un bout de cintre sous la grande voûte, avec les voussoirs déjà posés */
  arceau: (macon, H = 4.2) => {
    const y = (x) => -0.02 + 0.1 * x - 0.05 * x * x;
    const nombre = 8;
    for (let i = 0; i < nombre; i++) {
      const a = -1.7 + (3.4 * i) / nombre;
      const c = a + 3.4 / nombre;
      for (const z of [-0.13, 0.13]) {
        beam(macon, [a - 0.01, y(a) - 0.13, z], [c + 0.01, y(c) - 0.13, z], 0.07, 0.26, 1);
      }

      beam(
        macon,
        [(a + c) / 2, y((a + c) / 2) - 0.012, -0.2],
        [(a + c) / 2, y((a + c) / 2) - 0.012, 0.2],
        3.3 / nombre,
        0.025,
        1,
      );
    }

    for (const x of [-1.35, 1.35]) {
      beam(macon, [x, y(x) - 0.2, 0], [x, -H, 0], 0.15, 0.17, 1);
      beam(macon, [x, -1.5, 0.05], [x * 0.35, y(x * 0.35) - 0.26, 0.05], 0.09, 0.11, 1);
    }

    beam(macon, [-1.7, -2.1, 0.12], [1.7, -2.1, 0.12], 0.11, 0.13, 1);
    macon.stone(1, WM.CUT);
    for (let i = 1; i < 4; i++) {
      const x = -0.415 * i;
      const s = 0.1 - 0.1 * x;
      const d = [1 / hypot(1, s), s / hypot(1, s)];
      const q = (u, v) => [x + d[0] * u - d[1] * v, y(x) + 0.012 + d[1] * u + d[0] * v];
      const P = [q(-0.195, 0), q(0.195, 0), q(0.2, 0.26), q(-0.2, 0.26)];
      const Z = 0.135;
      for (const [k, z] of [[1, Z], [-1, -Z]]) {
        const liste = k > 0 ? P : P.slice().reverse();
        macon.quad(...liste.flatMap((p) => [p[0], p[1], z]), 0, 0, k, 0);
      }

      for (let e = 0; e < 4; e++) {
        const A = P[e];
        const B = P[(e + 1) % 4];
        const nx = B[1] - A[1];
        const ny = A[0] - B[0];
        const distance = hypot(nx, ny);
        macon.quad(
          A[0],
          A[1],
          -Z,
          B[0],
          B[1],
          -Z,
          B[0],
          B[1],
          Z,
          A[0],
          A[1],
          Z,
          nx / distance,
          ny / distance,
          0,
          0,
        );
      }
    }
  },
  arceauB: (macon) =>
    FORMES.arceau(macon, 7.62) /* le même, dont les poteaux vont jusqu'au sol du bas-côté */,
  /* le bois : une bille à équarrir, la même équarrie, et deux pièces qui se croisent là-haut */
  bille: (macon) => pole(macon, [-1.15, 0, 0], [1.15, 0, 0], 0.155, 0.145, 1, WM.BARK, 12),
  solive: (macon) => beam(macon, [-1.15, 0, 0], [1.15, 0, 0], 0.22, 0.22, 1),
  noeud: (macon) => {
    beam(macon, [-1.5, 0, 0], [1.5, 0, 0], 0.2, 0.22, 1);
    beam(macon, [-0.1, -1.3, -0.21], [0.16, 0.95, -0.21], 0.19, 0.2, 1);
    beam(macon, [1.05, -1.0, -0.21], [-0.02, 0.02, -0.21], 0.13, 0.15, 1);
  },
  /* le toit : des voliges, et une feuille de plomb à bord roulé */
  voliges: (macon) => {
    for (let i = 0; i < 9; i++) {
      beam(macon, [-1.3, 0, -0.88 + i * 0.225], [1.3, 0, -0.88 + i * 0.225], 0.215, 0.03, 1);
    }
  },
  feuilleP: (macon) => {
    macon.stone(1, WM.IRON);
    macon.tint = 2;
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        const x = -0.46 + i * 0.23;
        const z = -0.42 + j * 0.21;
        const h = (u, v) => 0.012 + 0.006 * sin(u * 9 + v * 5) * cos(v * 11 - u * 3);
        const y = [h(x, z), h(x + 0.23, z), h(x + 0.23, z + 0.21), h(x, z + 0.21)];
        macon.quad(
          x,
          y[3],
          z + 0.21,
          x + 0.23,
          y[2],
          z + 0.21,
          x + 0.23,
          y[1],
          z,
          x,
          y[0],
          z,
          0,
          1,
          0,
          0,
        );
        macon.quad(
          x,
          y[0] - 0.008,
          z,
          x + 0.23,
          y[1] - 0.008,
          z,
          x + 0.23,
          y[2] - 0.008,
          z + 0.21,
          x,
          y[3] - 0.008,
          z + 0.21,
          0,
          -1,
          0,
          0,
        );
      }
    }

    for (const s of [-1, 1]) {
      pole(macon, [s * 0.46, 0.018, -0.42], [s * 0.46, 0.018, 0.42], 0.024, 0.024, 1, WM.IRON, 8);
    }
  },
  clouP: (macon) => {
    pole(macon, [0, 0, 0], [0, 0.06, 0], 0.004, 0.005, 1, WM.IRON, 5);
    pole(macon, [0, 0.058, 0], [0, 0.064, 0], 0.013, 0.012, 1, WM.IRON, 7);
  },
  dalle: (macon) => {
    macon.stone(1, WM.CUT);
    macon.box(-0.29, 0.29, -0.04, 0.04, -0.29, 0.29, [0, 0, 0, 0, 0, 0]);
  },
  voussoir: (macon) => {
    macon.stone(1, WM.CUT);
    macon.box(-0.19, 0.19, -0.13, 0.13, -0.13, 0.13, [0, 0, -1, 0, 0, 0]);
  },
  /* le même, sculpté : un boudin, et trois feuilles qui s'ouvrent */
  /* dans la baie : les barres de fer qui portent les panneaux, et la clavette qui les bloque */
  armature: (macon) => {
    for (let i = -2; i < 3; i++) {
      beam(
        macon,
        [-1.1, -0.395 + i * 0.79, 0],
        [1.1, -0.395 + i * 0.79, 0],
        0.03,
        0.034,
        1,
        WM.IRON,
      );
    }

    for (let i = -1; i < 3; i++) {
      beam(
        macon,
        [-0.355 + i * 0.71 - 0.0, -2.0, 0],
        [-0.355 + i * 0.71 - 0.0, 1.95, 0],
        0.026,
        0.026,
        1,
        WM.IRON,
      );
    }

    for (let i = 0; i < 2; i++) {
      for (const y of [-0.69, 0.1]) {
        beam(
          macon,
          [-0.355 + i * 0.71, y, 0],
          [-0.355 + i * 0.71, y, 0.075],
          0.016,
          0.034,
          1,
          WM.IRON,
        );
      }
    }
  },
  clavette: (macon) => {
    beam(macon, [0, -0.05, 0], [0, 0.06, 0], 0.01, 0.026, 1, WM.IRON);
  },
  tableV: (macon) => {
    for (let i = 0; i < 4; i++) {
      beam(macon, [-0.72, 0.8, -0.36 + i * 0.24], [0.72, 0.8, -0.36 + i * 0.24], 0.232, 0.045, 1);
    }

    for (const s of [-1, 1]) {
      for (const g of [-1, 1]) {
        beam(macon, [s * 0.58, 0, g * 0.34], [s * 0.54, 0.78, g * 0.3], 0.07, 0.07, 1);
      }

      beam(macon, [s * 0.57, 0.22, -0.33], [s * 0.57, 0.22, 0.33], 0.06, 0.05, 1);
    }

    beam(macon, [-0.57, 0.24, 0], [0.57, 0.24, 0], 0.06, 0.05, 1);
  },
  ciseau: (macon) => {
    pole(macon, [0, 0.035, 0], [0, 0.285, 0], 0.0125, 0.0115, 1, WM.IRON, 8);
    macon.stone(1, WM.IRON);
    for (const s of [-1, 1]) {
      macon.quad(
        -0.021,
        0,
        0,
        0.021,
        0,
        0,
        0.012,
        0.045,
        s * 0.0105,
        -0.012,
        0.045,
        s * 0.0105,
        0,
        0.25,
        s,
        0,
      );
    }

    pole(macon, [0, 0.282, 0], [0, 0.298, 0], 0.015, 0.014, 1, WM.IRON, 8);
  },
  burin: (macon) => {
    pole(macon, [0, 0.03, 0], [0, 0.225, 0], 0.0105, 0.0092, 1, WM.IRON, 8);
    macon.stone(1, WM.IRON);
    for (const s of [-1, 1]) {
      macon.quad(
        -0.0135,
        0,
        0,
        0.0135,
        0,
        0,
        0.0095,
        0.036,
        s * 0.0088,
        -0.0095,
        0.036,
        s * 0.0088,
        0,
        0.25,
        s,
        0,
      );
    }

    pole(macon, [0, 0.222, 0], [0, 0.232, 0], 0.0125, 0.0118, 1, WM.IRON, 8);
  },
  selle: (macon) => {
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) {
        beam(macon, [x * 0.29, 0, z * 0.24], [x * 0.2, 0.97, z * 0.16], 0.085, 0.08, 1);
      }
    }

    for (const y of [0.3, 0.7]) {
      const k = 0.29 - (0.09 * y) / 0.97;
      const q = 0.24 - (0.08 * y) / 0.97;
      for (const s of [-1, 1]) {
        beam(macon, [-k, y, s * q], [k, y, s * q], 0.06, 0.038, 1);
        beam(macon, [s * k, y + 0.05, -q], [s * k, y + 0.05, q], 0.06, 0.038, 1);
      }
    }

    macon.tint = 1;
    for (const s of [-1, 1]) {
      beam(macon, [-0.3, 1.005, s * 0.125], [0.3, 1.005, s * 0.125], 0.245, 0.07, 1);
    }

    macon.tint = 0;
  },
  pierreSeau: (macon) => {
    macon.stone(1, WM.CUT);
    macon.box(-0.23, 0.23, -0.13, 0.13, -0.16, 0.16, [0, 0, 0, 0, 0, 0]);
    sillons(macon, SEAU_L, 0.0075, 0.162, 1.15);
  },
  premiere: (macon) => {
    macon.stone(1, WM.CUT);
    macon.tint = 0;
    macon.box(-0.174, 0.174, -0.124, 0.124, -0.14, 0.14, [0, 0, 0, 0, 0, 0]);
  },
  tasP: (macon) => {
    const alea = macon.r;
    for (let l = 0; l < 4; l++) {
      for (let i = 0; i < 5 - l; i++) {
        for (let j = 0; j < 2; j++) {
          const x = (i - (4 - l) / 2) * 0.5 + (alea() - 0.5) * 0.05;
          const z = (j - 0.5) * 0.42 + (alea() - 0.5) * 0.04;
          const y = l * 0.262;
          macon.stone(1, WM.CUT);
          macon.tint = 0;
          macon.box(
            x - 0.2 - alea() * 0.04,
            x + 0.2 + alea() * 0.04,
            y,
            y + 0.25,
            z - 0.19,
            z + 0.17 + alea() * 0.03,
            [0, 0, -1, 0, 0, 0],
          );
        }
      }
    }
  },
  craieF: (macon) => {
    macon.stone(1, WM.LIME);
    macon.lathe(
      0,
      0,
      [st([ [0.002, 0], [0.002, 0.02], ])],
      { n: 6, g: 0 },
    );
  },
  soudure: (macon) => {
    macon.stone(1, 1);
    macon.lathe(
      0,
      0,
      [
        st([ [0.0135, 0], [0.0125, 0.004], [0.007, 0.0072], ]),
        [[0.007, 0.0072, 0.4, 0.9], [0.0005, 0.0082, 0, 1]],
      ],
      { n: 11, g: 0 },
    );
  },
  baguette: (macon) => {
    macon.stone(1, 1);
    pole(macon, [0, 0, 0.16], [0, -0.012, -0.16], 0.0042, 0.0042, 1, 1, 6);
  },
  caisseV: (macon) => {
    const L = 0.48;
    const W = 0.27;
    const H = 0.46;
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        beam(macon, [-L, 0.08 + i * 0.155, s * W], [L, 0.08 + i * 0.155, s * W], 0.024, 0.148, 1);
        beam(macon, [s * L, 0.08 + i * 0.155, -W], [s * L, 0.08 + i * 0.155, W], 0.024, 0.148, 1);
      }

      for (const g of [-1, 1]) {
        beam(
          macon,
          [s * (L - 0.03), 0, g * (W - 0.03)],
          [s * (L - 0.03), H + 0.03, g * (W - 0.03)],
          0.05,
          0.05,
          1,
        );
      }
    }

    macon.stone(1, WM.HAY);
    macon.box(-L + 0.02, L - 0.02, 0.02, 0.37, -W + 0.02, W - 0.02, [-1, -1, -1, 0, -1, -1]);
    for (let i = 0; i < 26; i++) {
      const x = (macon.r() - 0.5) * 0.86;
      const z = (macon.r() - 0.5) * 0.44;
      const angle = macon.r() * 6.28;
      const l = 0.05 + macon.r() * 0.07;
      pole(
        macon,
        [x - cos(angle) * l, 0.368, z - sin(angle) * l],
        [x + cos(angle) * l, 0.372 + macon.r() * 0.06, z + sin(angle) * l],
        0.0024,
        0.002,
        1,
        WM.HAY,
        4,
        false,
      );
    }
  },
  seau: (macon) => seau(macon),
  seauEau: (macon) => seau(macon, 1, WM.WATER),
  seauSable: (macon) => seau(macon, 1, WM.EARTH),
  seauChaux: (macon) => seau(macon, 1, WM.LIME),
  seauMortier: (macon) => seau(macon, 1, WM.LIME),
  pieu: (macon) => {
    pole(macon, [0, -0.3, 0], [0, 0.78, 0], 0.034, 0.038, 1, WM.OAK, 9);
    pole(macon, [0, -0.5, 0], [0, -0.3, 0], 0.004, 0.034, 1, WM.OAK, 9);
    macon.stone(1, WM.ROPE);
    macon.lathe(
      0,
      0,
      [st([ [0.04, 0.57], [0.048, 0.59], [0.048, 0.63], [0.04, 0.65], ])],
      { n: 9, g: 0 },
    );
  },
  barre: (macon) => {
    pole(macon, [0, 0, 0], [0, 1.52, 0], 0.014, 0.017, 1, WM.IRON, 8);
    pole(macon, [0, -0.1, 0], [0, 0, 0], 0.002, 0.014, 1, WM.IRON, 8);
    pole(macon, [-0.24, 1.45, 0], [0.24, 1.45, 0], 0.017, 0.017, 1, WM.OAK, 8);
  },
  // jalon planté : une perche et son linge
  jalonH: (macon) => {
    pole(macon, [0, -0.1, 0], [0, 1.58, 0], 0.082, 0.086, 1, WM.BARK, 12);
    macon.stone(1, WM.ROPE);
    for (let i = 0; i < 4; i++) {
      macon.lathe(
        0,
        0,
        [
          st([ [0.086, 1.02 + i * 0.026], [0.097, 1.033 + i * 0.026], [0.086, 1.046 + i * 0.026], ]),
        ],
        { n: 11, g: 0 },
      );
    }
  },
  jalon: (macon) => {
    pole(macon, [0, -0.5, 0], [0, 2.6, 0], 0.098, 0.088, 1, WM.BARK, 12);
    macon.stone(1, WM.ROPE);
    for (let i = 0; i < 4; i++) {
      macon.lathe(
        0,
        0,
        [st([ [0.096, 0.6 + i * 0.026], [0.108, 0.613 + i * 0.026], [0.096, 0.626 + i * 0.026], ])],
        { n: 11, g: 0 },
      );
    }
  },
  beche: (macon) => {
    manche(macon, 0.24, 1.12, 0.0165, 0.0185, 0.092);
    pale(macon, WM.OAK, {
      l: (y) => 0.1 * epaule(y, 0.3, 0.075),
      haut: (u) => 0.375 - 0.105 * abs(u) ** 2.6,
      e: 0.0115,
      tint: 3,
    });
    pale(macon, WM.IRON, {
      l: (y) => 0.1035,
      haut: (u) => 0.072 + 0.125 * ((abs(u) - 0.7) / 0.3 > 0 ? min(1, (abs(u) - 0.7) / 0.16) : 0),
      bas: rond(0.012),
      e: 0.0145,
      tint: 5,
    });
    for (const s of [-1, 1]) {
      for (const z of [-1, 1]) {
        for (const y of [0.05, 0.165]) {
          clou(macon, s * (y < 0.1 ? 0.045 : 0.09), y, z * 0.0155, z);
        }
      }
    }
  },
  sac: (macon) => {
    macon.stone(1, WM.CLOTH);
    macon.lathe(
      0,
      0,
      [st([ [0.02, -0.02], [0.12, 0.02], [0.15, 0.12], [0.12, 0.24], [0.05, 0.3], [0.07, 0.36], ])],
      { n: 12, g: 0 },
    );
    macon.stone(1, WM.ROPE);
    macon.lathe(
      0,
      0,
      [st([ [0.052, 0.29], [0.06, 0.305], [0.052, 0.32], ])],
      { n: 10, g: 0 },
    );
  },
  maillet: (macon) => {
    pole(macon, [0, -0.12, 0], [0, 0.22, 0], 0.016, 0.015, 1, WM.OAK, 8);
    macon.stone(1, WM.OAK);
    macon.lathe(
      0,
      0,
      [
        st([ [0.05, 0.2], [0.066, 0.23], [0.07, 0.33], [0.058, 0.37], ]),
        [[0.058, 0.37, 0, 1], [0.001, 0.375, 0, 1]], [[0.001, 0.2, 0, -1], [0.05, 0.2, 0, -1]],
      ],
      { n: 12, g: 0 },
    );
  },
  truelle: (macon) => {
    pole(macon, [0, -0.02, 0.12], [0, 0, 0], 0.014, 0.016, 1, WM.OAK, 7);
    macon.stone(1, WM.IRON);
    macon.quad(
      -0.055,
      0.015,
      -0.05,
      0.055,
      0.015,
      -0.05,
      0.008,
      0.012,
      -0.24,
      -0.008,
      0.012,
      -0.24,
      0,
      1,
      0,
      0,
    );
    macon.quad(
      0.055,
      0.008,
      -0.05,
      -0.055,
      0.008,
      -0.05,
      -0.008,
      0.005,
      -0.24,
      0.008,
      0.005,
      -0.24,
      0,
      -1,
      0,
      0,
    );
    pole(macon, [0, 0.0, 0], [0, 0.012, -0.06], 0.008, 0.007, 1, WM.IRON, 6);
  },
  ciseaux: (macon) => {
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 0.026;
      const z = (i % 2) * 0.018;
      macon.stone(1, WM.IRON);
      pole(macon, [x, 0, z], [x * 1.25, 0.27, z], 0.01, 0.009, 1, WM.IRON, 6);
      macon.quad(
        x * 1.25 - 0.016,
        0.27,
        z,
        x * 1.25 + 0.016,
        0.27,
        z,
        x * 1.25 + 0.013,
        0.31,
        z,
        x * 1.25 - 0.013,
        0.31,
        z,
        0,
        0,
        1,
        0,
      );
      macon.quad(
        x * 1.25 + 0.016,
        0.27,
        z,
        x * 1.25 - 0.016,
        0.27,
        z,
        x * 1.25 - 0.013,
        0.31,
        z,
        x * 1.25 + 0.013,
        0.31,
        z,
        0,
        0,
        -1,
        0,
      );
    }

    macon.stone(1, WM.HIDE);
    macon.lathe(
      0,
      0.008,
      [st([ [0.075, 0.1], [0.078, 0.13], [0.074, 0.16], ])],
      { n: 10, g: 0 },
    );
  },
  // ciseau à la forge : le manche vers soi (+z), le bout au feu (−z)
  ferBrut: (macon) => {
    pole(macon, [0, 0, 0.3], [0, 0, -0.18], 0.015, 0.017, 1, WM.IRON, 8);
    macon.stone(1, WM.IRON);
    macon.box(-0.032, 0.032, -0.014, 0.014, -0.4, -0.17, [0, 0, 0, 0, 0, 0]);
  },
  fer: (macon) => {
    pole(macon, [0, 0, 0], [0, 0, -0.42], 0.011, 0.012, 1, WM.IRON, 7);
    macon.stone(1, WM.EMBER);
    macon.box(-0.018, 0.018, -0.01, 0.01, -0.56, -0.42, [0, 0, 0, 0, 0, 0]);
  },
  panier: (macon) => {
    macon.stone(1, WM.WICKER);
    macon.lathe(
      0,
      0,
      [
        st([ [0.165, 0], [0.196, 0.06], [0.215, 0.12], [0.228, 0.19], [0.235, 0.26], ]),
        st([ [0.228, 0.26], [0.205, 0.16], [0.165, 0.015], ]),
        [[0.165, 0.015, 0, 1], [0.001, 0.02, 0, 1]], [[0.001, 0, 0, -1], [0.165, 0, 0, -1]],
      ],
      { n: 24, g: 0 },
    );
    cercle(macon, 0.2315, 0.262, 0.0115);
    anse(macon, 0.22, 0.25, 0.17, WM.WICKER);
  },
  // la grande corbeille, avec ses deux oreilles
  panier1: (macon) => {
    macon.stone(1, WM.WICKER);
    macon.lathe(
      0,
      0,
      [
        st([ [0.225, 0], [0.284, 0.16], [0.312, 0.335], ]),
        st([ [0.312, 0.335], [0.286, 0.335], [0.236, 0.08], [0.215, 0.015], ]),
        [[0.215, 0.015, 0, 1], [0.001, 0.02, 0, 1]], [[0.001, 0, 0, -1], [0.225, 0, 0, -1]],
      ],
      { n: 18, g: 0 },
    );
    macon.lathe(
      0,
      0,
      [st([ [0.3, 0.315], [0.326, 0.33], [0.318, 0.352], [0.286, 0.346], ])],
      { n: 18, g: 0 },
    );
    for (const s of [-1, 1]) {
      let p = [s * 0.305, 0.3, -0.09];
      for (let i = 1; i <= 6; i++) {
        const angle = PI - (i / 6) * PI;
        const q = [s * (0.305 + sin(angle) * 0.075), 0.3 + sin(angle) * 0.05, cos(angle) * 0.09];
        pole(macon, p, q, 0.013, 0.013, 1, WM.WICKER, 6);
        p = q;
      }
    }
  },
  panierT: (macon) => {
    FORMES.panier(macon);
    macon.stone(1, WM.EARTH);
    macon.lathe(
      0,
      0,
      [st([ [0.222, 0.222], [0.17, 0.262], [0.09, 0.3], [0.002, 0.318], ])],
      { n: 14, g: 0, lobe: (angle, v) => 0.012 * sin(angle * 3 + 1) },
    );
    const alea = macon.r;
    for (let i = 0; i < 16; i++) {
      const angle = alea() * 6.28;
      const d = Math.sqrt(alea()) * 0.16;
      const s = 0.016 + alea() * 0.02;
      macon.stone(1, WM.EARTH);
      macon.box(
        cos(angle) * d - s,
        cos(angle) * d + s,
        0.28 - d * 0.3,
        0.3 - d * 0.3 + s,
        sin(angle) * d - s,
        sin(angle) * d + s,
        [0, 0, 0, 0, 0, 0],
      );
    }
  },
  cendre: (macon) => {
    FORMES.panier(macon);
    macon.stone(1, WM.LIME);
    macon.lathe(
      0,
      0,
      [st([ [0.208, 0.188], [0.15, 0.214], [0.08, 0.236], [0.002, 0.246], ])],
      { n: 14, g: 0 },
    );
  },
  charbon: (macon) => {
    FORMES.panier(macon);
    const alea = macon.r;
    for (let i = 0; i < 34; i++) {
      const angle = alea() * 6.28;
      const d = Math.sqrt(alea()) * 0.17;
      const s = 0.022 + alea() * 0.024;
      macon.stone(1, WM.CHAR ?? WM.HIDE);
      macon.box(
        cos(angle) * d - s,
        cos(angle) * d + s,
        0.2 + alea() * 0.05,
        0.235 + alea() * 0.06,
        sin(angle) * d - s,
        sin(angle) * d + s,
        [0, 0, 0, 0, 0, 0],
      );
    }
  },
  brut: (macon) => {
    const alea = macon.r;
    const j = (v, s) => v * (0.92 + alea() * 0.26) + (alea() - 0.5) * 0.03;
    for (const [x0, x1, y0, y1, z] of [
      [-0.27, 0.27, -0.13, 0.15, 0.19], [-0.18, 0.1, 0.1, 0.19, 0.12],
      [0.02, 0.29, -0.12, 0.06, 0.22],
    ]) {
      macon.stone(0.9, WM.CUT);
      const liste = [[x0, z], [x1, z], [x1, -z], [x0, -z]].map(([x, q]) => [j(x), y0, j(q)]);
      const hi = [
        [x0, z], [x1, z], [x1, -z], [x0, -z],
      ].map(([x, q]) => [j(x) * 0.93, j(y1), j(q) * 0.9]);
      const f = (A, B, C, D) => {
        const u = [0, 1, 2].map((i) => B[i] - A[i]);
        const v = [0, 1, 2].map((i) => D[i] - A[i]);
        const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const distance = hypot(...n) || 1;
        macon.quad(...A, ...B, ...C, ...D, n[0] / distance, n[1] / distance, n[2] / distance, 0);
      };

      f(hi[0], hi[1], hi[2], hi[3]);
      for (let i = 0; i < 4; i++) {
        const k = (i + 1) % 4;
        f(liste[i], liste[k], hi[k], hi[i]);
      }
    }
  },
  bloc: (macon) => {
    macon.stone(1, WM.CUT);
    macon.box(-0.23, 0.23, -0.13, 0.13, -0.16, 0.16, [0, 0, -1, 0, 0, 0]);
  },
  blocTendre: (macon) => {
    macon.stone(1, WM.CUT);
    macon.tint = 0;
    macon.box(-0.23, 0.23, -0.13, 0.13, -0.16, 0.16, [0, 0, -1, 0, 0, 0]);
  },
  planche: (macon) => beam(macon, [-1.5, 0, 0], [1.5, 0, 0], 0.24, 0.05, 1),
  etai: (macon) => pole(macon, [-1.2, 0, 0], [1.2, 0, 0], 0.065, 0.055, 1, WM.BARK, 9),
  // étai court sous un mur qu'on a mangé au pied : le haut est à l'origine, une semelle au-dessus ;
  // la barre lie deux pieds
  etaiB: (macon) => {
    pole(macon, [0, -1.23, 0], [0, -0.06, 0], 0.112, 0.102, 1, WM.BARK, 10);
    macon.stone(1, WM.OAK);
    macon.box(-0.16, 0.16, -0.06, 0, -0.24, 0.24, [0, 0, 0, 0, 0, 0]);
  },
  barreE: (macon) => {
    pole(macon, [0, 0, -1.02], [0, 0, 1.02], 0.062, 0.052, 1, WM.BARK, 9);
    for (const z of [-0.65, 0.65]) {
      for (let i = 0; i < 3; i++) {
        pole(
          macon,
          [0, 0, z - 0.06 + i * 0.04],
          [0, 0, z - 0.024 + i * 0.04],
          0.076,
          0.076,
          1,
          WM.ROPE,
          9,
          false,
        );
      }
    }

    for (let i = 0; i < 4; i++) {
      pole(
        macon,
        [0, 0, -0.075 + i * 0.038],
        [0, 0, -0.04 + i * 0.038],
        0.074,
        0.074,
        1,
        WM.ROPE,
        9,
        false,
      );
    }
  },
  larme: (macon) => {
    macon.stone(1, WM.WATER);
    macon.lathe(
      0,
      0,
      [st([ [0.001, -0.01], [0.0065, -0.004], [0.006, 0.002], [0.001, 0.014], ])],
      { n: 7, g: 0 },
    );
  },
  // le banc d'Oudart, le carnet du maître, le chapeau de Perrin
  banc: (macon) => {
    for (const z of [-0.085, 0.085]) {
      macon.tint = z > 0 ? 1 : 0;
      beam(macon, [-0.98, 0.405, z], [0.98, 0.405, z], 0.164, 0.06, 1);
    }

    macon.tint = 0;
    for (const s of [-1, 1]) {
      beam(macon, [s * 0.72, 0.345, -0.15], [s * 0.72, 0.345, 0.15], 0.075, 0.062, 1);
      for (const q of [-1, 1]) {
        beam(macon, [s * 0.8, 0, q * 0.155], [s * 0.7, 0.335, q * 0.085], 0.062, 0.058, 1);
      }
    }

    beam(macon, [-0.72, 0.17, 0], [0.72, 0.17, 0], 0.05, 0.034, 1);
  },
  carnet: (macon) => {
    macon.stone(1, WM.CLOTH);
    macon.box(-0.07, 0.078, -0.0105, 0.0105, -0.1, 0.1, [-1, 0, -1, -1, 0, 0]);
    macon.stone(1, WM.HIDE);
    for (const y of [-1, 1]) {
      macon.box(
        -0.082,
        0.084,
        y * 0.0135 - 0.003,
        y * 0.0135 + 0.003,
        -0.106,
        0.106,
        [0, 0, 0, 0, 0, 0],
      );
    }

    macon.lathe(
      -0.082,
      0,
      [st([ [0.0165, 0], [0.0165, 0.001], ])],
      { n: 5, g: 0 },
    );
    pole(macon, [-0.082, 0, -0.106], [-0.082, 0, 0.106], 0.0162, 0.0162, 1, WM.HIDE, 9);
    for (const z of [-0.055, 0.055]) {
      pole(macon, [-0.082, 0, z - 0.004], [-0.082, 0, z + 0.004], 0.0195, 0.0195, 1, WM.HIDE, 9);
    }

    macon.stone(1, WM.HIDE);
    macon.box(0.03, 0.046, -0.0185, 0.0185, -0.1085, 0.1085, [0, 0, 0, 0, 0, 0]);
    macon.stone(1, WM.IRON);
    macon.box(0.03, 0.046, 0.0185, 0.0215, -0.012, 0.012, [0, 0, 0, 0, 0, 0]);
  },
  chapeau: (macon) => {
    macon.stone(1, WM.WICKER);
    macon.lathe(
      0,
      0,
      [
        st([ [0.205, 0.004], [0.15, 0.022], [0.102, 0.034], [0.094, 0.085], [0.07, 0.118], [0.001, 0.124], ]),
        st([ [0.001, 0.112], [0.066, 0.108], [0.088, 0.08], [0.097, 0.028], [0.205, 0.002], ]),
      ],
      { n: 18, g: 0 },
    );
    macon.stone(1, WM.CLOTH);
    macon.lathe(
      0,
      0,
      [st([ [0.1035, 0.036], [0.0985, 0.058], ])],
      { n: 18, g: 0 },
    );
  },
  cale: (macon) => {
    macon.stone(1, WM.OAK);
    macon.box(-0.05, 0.05, -0.03, 0.03, -0.14, 0.14, [0, 0, 0, 0, 0, 0]);
  },
  pain: (macon) => {
    macon.stone(1, WM.HIDE);
    macon.lathe(
      0,
      0,
      [[[0.13, 0, 0.3, -1], [0.155, 0.04, 1, 0.2], [0.12, 0.085, 0.5, 1], [0.001, 0.1, 0, 1]]],
      { n: 14, g: 0 },
    );
  },
  corde: (macon) => {
    let p = null;
    const n = 5;
    const m = 26;
    for (let i = 0; i <= n * m; i++) {
      const angle = (i / m) * 6.2832;
      const k = i / m;
      const rayon = 0.145 + 0.016 * sin(k * 2.4 + 1) + 0.006 * sin(angle * 3 + k);
      const q = [
        cos(angle) * rayon, k * 0.0125 + 0.01 * abs(sin(k * 1.9 + angle * 0.5)), sin(angle) * rayon,
      ];
      if (p) {
        pole(macon, p, q, 0.0085, 0.0085, 1, WM.ROPE, 6, false);
      }

      p = q;
    }

    for (const t of [0.6, 3.7]) {
      for (let j = 0; j < 3; j++) {
        let u = null;
        for (let i = 0; i <= 8; i++) {
          const angle = (i / 8) * 6.2832;
          const c = cos(angle) * 0.03;
          const s = sin(angle) * 0.036;
          const d = t + j * 0.11;
          const v = [cos(d) * (0.146 + c), 0.032 + s, sin(d) * (0.146 + c)];
          if (u) {
            pole(macon, u, v, 0.0075, 0.0075, 1, WM.ROPE, 5, false);
          }

          u = v;
        }
      }
    }
  },
  equerre: (macon) => {
    beam(macon, [0, 0, 0], [0.42, 0, 0], 0.035, 0.018, 1);
    beam(macon, [0, 0, 0], [0, 0.6, 0], 0.035, 0.018, 1);
    beam(macon, [0.24, 0.0, 0], [0, 0.34, 0], 0.025, 0.012, 1);
  },
  // niveau des maçons : un A de bois et un fil à plomb
  niveau: (macon) => {
    beam(macon, [-0.34, 0, 0], [0, 0.52, 0], 0.036, 0.02, 1);
    beam(macon, [0.34, 0, 0], [0, 0.52, 0], 0.036, 0.02, 1);
    beam(macon, [-0.21, 0.2, 0], [0.21, 0.2, 0], 0.036, 0.016, 1);
    macon.stone(1, WM.IRON);
    macon.box(-0.003, 0.003, 0.188, 0.216, 0.011, 0.013, [0, 0, 0, 0, 0, 0]);
  },
  plomb: (macon) => {
    pole(macon, [0, -0.36, 0], [0, 0, 0], 0.0025, 0.0025, 1, WM.ROPE, 4);
    macon.stone(1, WM.IRON);
    macon.lathe(
      0,
      0,
      [st([ [0.002, -0.425], [0.017, -0.4], [0.019, -0.375], [0.006, -0.355], ])],
      { n: 10, g: 0 },
    );
  },
  // élingue : un anneau et quatre brins autour d'un bloc d'une aune
  elingue: (macon) => {
    for (const x of [-0.4, 0.4]) {
      for (const z of [-0.25, 0.25]) {
        pole(macon, [x, 0, z], [x * 0.12, 0.56, z * 0.12], 0.012, 0.012, 1, WM.ROPE, 5, false);
        pole(macon, [x, -0.02, z], [x, -0.42, z], 0.012, 0.012, 1, WM.ROPE, 5, false);
      }
    }

    for (const x of [-0.4, 0.4]) {
      pole(macon, [x, 0.005, -0.25], [x, 0.005, 0.25], 0.012, 0.012, 1, WM.ROPE, 5, false);
    }

    macon.stone(1, WM.IRON);
    for (let i = 0; i < 9; i++) {
      const angle = (i / 9) * 6.2832;
      const c = ((i + 1) / 9) * 6.2832;
      pole(
        macon,
        [0, 0.62 + cos(angle) * 0.06, sin(angle) * 0.06],
        [0, 0.62 + cos(c) * 0.06, sin(c) * 0.06],
        0.01,
        0.01,
        1,
        WM.IRON,
        5,
        false,
      );
    }
  },
  // poutre jetée en travers de la fosse, avec sa poulie : x = 0 au milieu
  portique: (macon) => {
    beam(macon, [-3.1, 0.16, 0], [3.1, 0.16, 0], 0.26, 0.28, 1);
    for (const s of [-1, 1]) {
      beam(macon, [s * 2.75, -0.04, -0.7], [s * 2.75, -0.04, 0.7], 0.18, 0.12, 1);
    }

    for (const z of [-0.07, 0.07]) {
      beam(macon, [0, 0.05, z], [0, -0.34, z], 0.1, 0.025, 1);
    }

    pole(macon, [0, -0.24, -0.05], [0, -0.24, 0.05], 0.11, 0.11, 1, WM.OAK, 14);
    pole(macon, [0, -0.24, -0.1], [0, -0.24, 0.1], 0.014, 0.014, 1, WM.IRON, 6);
  },
  galette: (macon) => {
    macon.stone(1, WM.LIME);
    macon.lathe(
      0,
      0,
      [
        [[0.125, 0, 0.6, -0.2], [0.135, 0.025, 1, 0.2], [0.12, 0.05, 0.6, 0.8], [0.001, 0.058, 0, 1]],
      ],
      { n: 16, g: 0, lobe: (angle, v) => 0.008 * sin(angle * 3 + 1) },
    );
  },
  galettes: (macon) => {
    const alea = macon.r;
    for (let i = 0; i < 13; i++) {
      const angle = alea() * 6.28;
      const d = Math.sqrt(alea()) * 0.13;
      const s = 0.022 + alea() * 0.034;
      macon.stone(1, WM.LIME);
      macon.box(
        cos(angle) * d - s,
        cos(angle) * d + s,
        0,
        0.018 + alea() * 0.03,
        sin(angle) * d - s * 0.8,
        sin(angle) * d + s * 0.8,
        [0, 0, 0, 0, 0, 0],
      );
    }
  },
  // galette fendue : trois quartiers écartés
  galette1: (macon) => {
    for (const [a0, a1, d] of [[0.2, 2.1, 0.01], [2.1, 4.5, 0.013], [4.5, 6.4832, 0.009]]) {
      const am = (a0 + a1) / 2;
      const ox = cos(am) * d;
      const oz = sin(am) * d;
      const nombre = 7;
      const R = 0.132;
      const h = 0.052;
      const p = (i) => {
        const angle = a0 + ((a1 - a0) * i) / nombre;
        const rayon = R * (1 + 0.03 * sin(angle * 3 + 1));
        return [ox + cos(angle) * rayon, oz + sin(angle) * rayon];
      };

      macon.stone(1, WM.LIME);
      for (let i = 0; i < nombre; i++) {
        const A = p(i);
        const B = p(i + 1);
        const q = a0 + ((a1 - a0) * (i + 0.5)) / nombre;
        macon.quad(
          B[0],
          0,
          B[1],
          A[0],
          0,
          A[1],
          A[0] * 0.95,
          h,
          A[1] * 0.95,
          B[0] * 0.95,
          h,
          B[1] * 0.95,
          cos(q),
          0.2,
          sin(q),
          0,
        );
        macon.quad(
          ox,
          h,
          oz,
          B[0] * 0.95,
          h,
          B[1] * 0.95,
          A[0] * 0.95,
          h,
          A[1] * 0.95,
          ox,
          h,
          oz,
          0,
          1,
          0,
          0,
        );
      }

      for (const [P, s] of [[p(0), -1], [p(nombre), 1]]) {
        const angle = s < 0 ? a0 : a1;
        const nx = -sin(angle) * s;
        const nz = cos(angle) * s;
        macon.quad(ox, 0, oz, P[0], 0, P[1], P[0] * 0.95, h, P[1] * 0.95, ox, h, oz, nx, 0, nz, 0);
      }
    }
  },
  pieuF: (macon) => {
    pole(macon, [0, -0.3, 0], [0, 0.16, 0], 0.105, 0.1, 1, WM.BARK, 11);
  },
  // pierres à essayer : la dure, la tendre ; la litée montre ses feuilles
  blocD: (macon) => {
    macon.stone(1, WM.CUT);
    macon.tint = 1;
    macon.box(-0.45, 0.45, 0, 0.4, -0.28, 0.28, [0, 0, -1, 0, 0, 0]);
  },
  blocM: (macon) => {
    macon.stone(1, WM.CUT);
    macon.tint = 2;
    macon.box(-0.45, 0.45, 0, 0.4, -0.28, 0.28, [0, 0, -1, 0, 0, 0]);
  },
  litee: (macon) => litee(macon, -0.23, 0.23),
  liteeA: (macon) => litee(macon, -0.23, 0),
  liteeB: (macon) => litee(macon, 0, 0.23),
  blocP: (macon) => {
    macon.stone(1, WM.CUT);
    macon.box(-0.22, 0.22, 0, 0.4, -0.16, 0.16, [0, 0, -1, 0, 0, 0]);
  },
  marteau: (macon) => {
    pole(macon, [0, -0.12, 0], [0, 0.27, 0], 0.015, 0.014, 1, WM.OAK, 8);
    macon.stone(1, WM.IRON);
    macon.box(-0.026, 0.026, 0.235, 0.29, -0.085, 0.085, [0, 0, 0, 0, 0, 0]);
  },
  masse: (macon) => {
    pole(macon, [0, -0.12, 0], [0, 0.27, 0], 0.016, 0.015, 1, WM.OAK, 8);
    macon.stone(1, WM.IRON);
    macon.box(-0.034, 0.034, 0.225, 0.295, -0.065, 0.065, [0, 0, 0, 0, 0, 0]);
  },
  brouette: (macon) => chassis(macon),
  roueB: (macon) => roue(macon),
  tabouret: (macon) => {
    macon.tint = 1;
    pole(macon, [0, 0.395, 0], [0, 0.44, 0], 0.172, 0.178, 1, WM.OAK, 18, true);
    macon.tint = 0;
    for (let i = 0; i < 3; i++) {
      const angle = (i / 3) * 6.283 + 0.4;
      const cosinus = cos(angle);
      const sinus = sin(angle);
      pole(
        macon,
        [cosinus * 0.195, 0, sinus * 0.195],
        [cosinus * 0.105, 0.405, sinus * 0.105],
        0.021,
        0.017,
        1,
        WM.OAK,
        7,
        true,
      );
      const e = angle + 2.094;
      pole(
        macon,
        [cosinus * 0.165, 0.14, sinus * 0.165],
        [cos(e) * 0.165, 0.14, sin(e) * 0.165],
        0.011,
        0.011,
        1,
        WM.OAK,
        6,
      );
    }
  },
  /* petit panier de cerises, déjà bien entamé */
  cerises: (macon) => {
    macon.stone(1, WM.WICKER);
    macon.lathe(
      0,
      0,
      [
        st([ [0.085, 0], [0.112, 0.055], [0.122, 0.105], ]),
        st([ [0.122, 0.105], [0.112, 0.105], [0.095, 0.03], ]),
      ],
      { n: 14, g: 0 },
    );
    anse(macon, 0.115, 0.1, 0.11, WM.WICKER);
    const alea = macon.r;
    for (let i = 0; i < 52; i++) {
      const angle = alea() * 6.28;
      const d = Math.sqrt(alea()) * 0.092;
      const y = 0.058 + alea() * 0.018 + (0.092 - d) * 0.2;
      const rayon = 0.01 + alea() * 0.0016;
      const liste = [];
      macon.stone(1, 14);
      macon.tint = 2;
      for (let j = 0; j <= 4; j++) {
        const t = (j / 4) * Math.PI;
        liste.push([max(0.0002, sin(t) * rayon), y - cos(t) * rayon, sin(t), -cos(t)]);
      }

      macon.lathe(cos(angle) * d, sin(angle) * d, [liste], { n: 7, g: 0 });
    }

    macon.tint = 0;
  },
  /* les noyaux de vingt cerises */
  noyaux: (macon) => {
    const alea = macon.r;
    for (let i = 0; i < 20; i++) {
      const angle = alea() * 6.28;
      const d = Math.sqrt(alea()) * 0.085;
      const rayon = 0.0062;
      const liste = [];
      macon.stone(1, WM.STONE);
      for (let j = 0; j <= 4; j++) {
        const t = (j / 4) * Math.PI;
        liste.push([max(0.0002, sin(t) * rayon), rayon - cos(t) * rayon, sin(t), -cos(t)]);
      }

      macon.lathe(cos(angle) * d, sin(angle) * d, [liste], { n: 7, g: 0 });
    }
  },
  /* pinceau : la pointe à l'origine, le manche vers +z */
  pinceau: (macon) => {
    pole(macon, [0, 0, 0], [0, 0, 0.013], 0.0005, 0.0046, 1, WM.IRON, 8);
    pole(macon, [0, 0, 0.013], [0, 0, 0.026], 0.0046, 0.0052, 1, 11, 8);
    pole(macon, [0, 0, 0.023], [0, 0, 0.062], 0.0056, 0.006, 1, WM.LIME, 8, true);
    pole(macon, [0, 0, 0.058], [0, 0, 0.15], 0.005, 0.0062, 1, WM.OAK, 8, true);
    pole(macon, [0, 0, 0.15], [0, 0, 0.262], 0.0062, 0.0026, 1, WM.OAK, 8, true);
  },
  /* une coquille de moule, et du noir dedans */
  moule: (macon) => {
    const A = 0.05;
    const B = 0.023;
    const D = 0.013;
    const p = (r, t, e) => {
      const k = 1 + 0.16 * cos(t);
      return [A * r * cos(t) * k + 0.006, -D * (1 - r * r) - e, B * r * sin(t) * k];
    };

    const nombre = 14;
    const m = 4;
    for (const [e, s, mt] of [[0.0016, -1, WM.IRON], [0, 1, WM.LIME]]) {
      macon.stone(1, mt);
      for (let i = 0; i < m; i++) {
        for (let j = 0; j < nombre; j++) {
          const a = p(i / m, (j / nombre) * 6.2832, e);
          const c = p((i + 1) / m, (j / nombre) * 6.2832, e);
          const d = p((i + 1) / m, ((j + 1) / nombre) * 6.2832, e);
          const f = p(i / m, ((j + 1) / nombre) * 6.2832, e);
          if (s > 0) {
            macon.quad(...a, ...f, ...d, ...c, 0, 1, 0, 0);
          } else {
            macon.quad(...a, ...c, ...d, ...f, 0, -1, 0, 0);
          }
        }
      }
    }

    macon.stone(1, WM.IRON);
    for (let j = 0; j < nombre; j++) {
      const c = p(0.7, (j / nombre) * 6.2832, 0);
      const d = p(0.7, ((j + 1) / nombre) * 6.2832, 0);
      const y = -0.0052;
      macon.quad(0.006, y, 0, 0.006, y, 0, d[0], y, d[2], c[0], y, c[2], 0, 1, 0, 0);
    }
  },
  treteau: (macon) => {
    beam(macon, [-0.55, 0.4, 0], [0.55, 0.4, 0], 0.3, 0.07, 1);
    for (const s of [-1, 1]) {
      for (const q of [-1, 1]) {
        beam(macon, [s * 0.46, 0, q * 0.2], [s * 0.4, 0.38, q * 0.08], 0.07, 0.07, 1);
      }
    }
  },
  braise: (macon) => {
    const alea = macon.r;
    for (let i = 0; i < 96; i++) {
      const angle = alea() * 6.28;
      const d = pow(alea(), 0.62) * 0.43;
      const h = 0.15 * (1 - d / 0.46);
      const s = 0.024 + alea() * 0.026;
      const x = cos(angle) * d;
      const z = sin(angle) * d;
      const y = h + (alea() - 0.5) * 0.03;
      macon.stone(1, alea() < (d < 0.24 ? 0.62 : 0.34) ? WM.EMBER : WM.HIDE);
      macon.box(
        x - s,
        x + s,
        y - s,
        y + s * 0.8,
        z - s * (0.7 + alea() * 0.5),
        z + s * (0.7 + alea() * 0.5),
        [0, 0, 0, 0, 0, 0],
      );
    }
  },
  foyer: (macon) => {
    const alea = macon.r;
    for (let i = 0; i < 11; i++) {
      const angle = (i / 11) * 2 * PI + alea() * 0.2;
      const q = 0.52 + alea() * 0.06;
      const s = 0.09 + alea() * 0.05;
      macon.stone(1, WM.CUT);
      macon.tint = 1;
      macon.box(
        cos(angle) * q - s,
        cos(angle) * q + s,
        -0.03,
        0.07 + alea() * 0.07,
        sin(angle) * q - s * 0.9,
        sin(angle) * q + s * 0.9,
        [0, 0, -1, 0, 0, 0],
      );
    }

    macon.tint = 0;
    for (let i = 0; i < 9; i++) {
      const angle = (i / 9) * 2 * PI + alea() * 0.3;
      const q = 0.34 + alea() * 0.12;
      const e = 0.05 + alea() * 0.06;
      pole(
        macon,
        [cos(angle) * q, 0.05 + (i % 3) * 0.035, sin(angle) * q],
        [-cos(angle) * e, 0.3 + alea() * 0.12, -sin(angle) * e],
        0.04 + alea() * 0.014,
        0.034,
        1,
        i % 3 ? WM.BARK : WM.HIDE,
        7,
        1,
      );
    }

    for (const [x, z, angle] of [[-0.12, 0.05, 0.4], [0.14, -0.06, 1.7]]) {
      pole(
        macon,
        [x + cos(angle) * 0.32, 0.055, z + sin(angle) * 0.32],
        [x - cos(angle) * 0.32, 0.06, z - sin(angle) * 0.32],
        0.055,
        0.05,
        1,
        WM.BARK,
        8,
        1,
      );
    }

    for (let i = 0; i < 26; i++) {
      const angle = alea() * 6.28;
      const d = alea() * 0.27;
      const s = 0.022 + alea() * 0.02;
      macon.stone(1, alea() < 0.6 ? WM.EMBER : WM.HIDE);
      macon.box(
        cos(angle) * d - s,
        cos(angle) * d + s,
        0,
        0.05 + s,
        sin(angle) * d - s,
        sin(angle) * d + s,
        [0, 0, -1, 0, 0, 0],
      );
    }
  },
  eauRonde: (macon) => {
    macon.stone(1, WM.WATER);
    macon.lathe(
      0,
      0,
      [[[0.31, 0, 0, 1], [0.001, 0, 0, 1]]],
      { n: 16, g: 0 },
    );
  },
  souffletB: (macon) => {
    macon.stone(1, WM.OAK);
    const P = [[-0.02, 0.05], [0.12, 0.13], [0.4, 0.21], [0.66, 0.2], [0.76, 0.1]];
    plaque(macon, P, 0, 0.028);
    pole(macon, [-0.3, 0.02, 0], [0, 0.02, 0], 0.016, 0.03, 1, WM.IRON, 8);
  },
  souffletH: (macon) => {
    macon.stone(1, WM.OAK);
    plaque(macon, [[-0.02, 0.05], [0.12, 0.13], [0.4, 0.21], [0.66, 0.2], [0.76, 0.1]], 0, 0.028);
    pole(macon, [0.7, 0.014, 0], [1.02, 0.014, 0], 0.019, 0.017, 1, WM.OAK, 8);
  },
  souffletC: (macon) => {
    const liste = [[-0.02, 0.045], [0.12, 0.12], [0.4, 0.2], [0.66, 0.19], [0.755, 0.09]];
    macon.stone(1, WM.HIDE);
    for (const s of [-1, 1]) {
      for (let i = 0; i < liste.length - 1; i++) {
        const A = liste[i];
        const B = liste[i + 1];
        const dx = B[0] - A[0];
        const dz = B[1] - A[1];
        const distance = hypot(dx, dz);
        macon.quad(
          A[0],
          0,
          A[1] * s,
          B[0],
          0,
          B[1] * s,
          B[0],
          max(0.06, B[0] + 0.02),
          B[1] * s,
          A[0],
          max(0.02, A[0] + 0.02),
          A[1] * s,
          -dz / distance,
          0,
          (dx / distance) * s,
          0,
        );
      }
    }

    macon.quad(0.755, 0, 0.09, 0.755, 0, -0.09, 0.755, 0.78, -0.09, 0.755, 0.78, 0.09, 1, 0, 0, 0);
  },
  caillou: (macon) => {
    macon.stone(1, WM.CUT);
    macon.lathe(
      0,
      0,
      [[[0.02, 0, 0.8, -0.4], [0.03, 0.012, 1, 0], [0.022, 0.024, 0.6, 0.8], [0.001, 0.028, 0, 1]]],
      { n: 8, g: 0 },
    );
  },
  // ── Le bois (chapitre quatre) ──
  // trois chênes couchés selon z, le dessus dressé à la hache : le droit, le courbe, le fourchu
  chene0: (macon) =>
    tronc(
      macon,
      (t) => [0.05 * sin(t * 3), 0.36, lerp(-2.6, 2.6, t)],
      (t) => lerp(0.4, 0.32, t),
    ),
  chene1: (macon) => {
    tronc(
      macon,
      (t) => [arcX(lerp(-2.5, 2.5, t), 3.25), 0.29, lerp(-2.5, 2.5, t)],
      (t) => lerp(0.3, 0.22, t),
    );
    macon.tint = 1;
    pole(
      macon,
      [arcX(0.9, 3.25) - 0.12, 0.34, 0.9],
      [arcX(0.9, 3.25) - 0.46, 0.6, 1.12],
      0.055,
      0.045,
      1,
      WM.BARK,
      7,
    );
    macon.tint = 0;
  },
  chene2: (macon) => {
    tronc(
      macon,
      (t) => [arcX(lerp(-2.4, 2.4, t), 3.4), 0.31, lerp(-2.4, 2.4, t)],
      (t) => lerp(0.32, 0.21, t) + 0.1 * exp(-(((t - 0.52) / 0.1) ** 2)),
      3,
    );
    tronc(
      macon,
      (t) => [arcX(0.05, 3.4) - 0.1 - 1.25 * t, 0.33 + 0.42 * t, 0.15 + 1.15 * t],
      (t) => lerp(0.2, 0.13, t),
      4,
      false,
    );
    const X = arcX(0.05, 3.4) - 0.03;
    const nombre = 18;
    const q = (r, y, e, f) =>
      Array.from({ length: nombre + 1 }, (_, i) => {
        const w = (i / nombre) * 2 * PI;
        const k = r * (1 + 0.1 * sin(w * 2 + 0.6) + 0.05 * sin(w * 5));
        return macon.v(X + cos(w) * k * 0.86, y, 0.1 + sin(w) * k * 1.25, 0, 1, 0, e, f, 1, 1);
      });
    macon.stone(1, WM.OAK);
    macon.tint = 1;
    const A = q(0.185, 0.604, 0.5, 0.2);
    const B = q(0.13, 0.612, 0.5, 0.2);
    for (let i = 0; i < nombre; i++) {
      macon.quadI(A[i], A[i + 1], B[i + 1], B[i], 0);
    }

    macon.stone(1, WM.OAK);
    macon.tint = 2;
    const C = q(0.13, 0.612, 0.13, 0.012);
    const o = macon.v(X, 0.616, 0.1, 0, 1, 0, 0, 0.13, 1, 1);
    for (let i = 0; i < nombre; i++) {
      macon.tri(o, C[i], C[i + 1], 0);
    }

    macon.tint = 0;
  },
  // cale : bout de rondin sous une grume
  rondin: (macon) => {
    macon.tint = 1;
    pole(macon, [-0.62, 0.1, 0], [0.62, 0.1, 0], 0.1, 0.09, 1, WM.BARK, 9);
    macon.tint = 0;
  },
  gabarit: (macon) => {
    const n = 16;
    const h = 0.012;
    const w = 0.055;
    macon.tint = 1;
    macon.stone(1, WM.OAK);
    lame(
      macon,
      (i) => {
        const z = lerp(-1.7, 1.7, i / n);
        const x = arcX(z, 3);
        const distance = hypot(1, z / 3);
        return [x, z, 1 / distance, -(z / 3) / distance];
      },
      n,
      w,
      -h,
      h,
    );
    for (const z of [-1.1, 1.1]) {
      macon.stone(1, WM.OAK);
      macon.box(
        arcX(z, 3) - 0.1,
        arcX(z, 3) + 0.1,
        h,
        h + 0.02,
        z - 0.025,
        z + 0.025,
        [0, 0, 0, 0, 0, 0],
      );
    }
  },
  hachette: (macon) => {
    pole(macon, [0, -0.13, 0], [0, 0.33, 0], 0.016, 0.014, 1, WM.OAK, 8);
    macon.stone(1, WM.IRON);
    const f = [
      [0.05, 0.235, 0.285, 0.013], [-0.03, 0.235, 0.285, 0.013], [-0.075, 0.215, 0.305, 0.008],
      [-0.115, 0.195, 0.325, 0.001],
    ];
    for (let i = 0; i < 3; i++) {
      const [z0, a0, c0, w0] = f[i];
      const [z1, a1, c1, w1] = f[i + 1];
      for (const s of [-1, 1]) {
        macon.quad(s * w0, a0, z0, s * w1, a1, z1, s * w1, c1, z1, s * w0, c0, z0, s, 0, 0, 0);
      }

      macon.quad(-w0, c0, z0, w0, c0, z0, w1, c1, z1, -w1, c1, z1, 0, 1, 0, 0);
      macon.quad(-w0, a0, z0, w0, a0, z0, w1, a1, z1, -w1, a1, z1, 0, -1, 0, 0);
    }

    macon.quad(
      -0.013,
      0.235,
      0.05,
      0.013,
      0.235,
      0.05,
      0.013,
      0.285,
      0.05,
      -0.013,
      0.285,
      0.05,
      0,
      0,
      1,
      0,
    );
  },
  // le grand cintre à dresser : deux jambes et la moitié gauche ; la courbe de droite est à part,
  // pour qu'elle puisse casser
  cintreG: (macon) => {
    for (const s of [-1, 1]) {
      beam(macon, [s * 2, 0, 0], [s * 2, 6.3, 0], 0.18, 0.2, 1);
      beam(macon, [s * 1.92, 4.2, 0.02], [s * 0.9, 6.2, 0.02], 0.12, 0.14, 1);
    }

    for (const y of [0.35, 2.2, 4.2, 6.3]) {
      beam(macon, [-2.2, y, 0.1], [2.2, y, 0.1], 0.13, 0.2, 1);
    }

    beam(macon, [-1.95, 0.5, -0.1], [1.95, 2.1, -0.1], 0.1, 0.13, 1);
    beam(macon, [1.95, 2.4, -0.1], [-1.95, 4.1, -0.1], 0.1, 0.13, 1);
    beam(macon, [0, 6.3, 0], [0, 8.95, 0], 0.16, 0.18, 1);
    for (const s of [-1, 1]) {
      for (const [y, u] of [[6.45, 0.42], [7.15, 0.7]]) {
        const p = courbe(u, s, -0.12);
        beam(macon, [s * 0.06, y, 0], [p[0], p[1], 0], 0.11, 0.12, 1);
      }
    }

    madrier(macon, -1, 0, 1);
    macon.stone(1, WM.ROPE);
    for (let i = 0; i < 4; i++) {
      macon.lathe(
        0,
        0,
        [st([ [0.125, 8.72 + i * 0.03], [0.14, 8.735 + i * 0.03], [0.125, 8.75 + i * 0.03], ])],
        { n: 10, g: 0 },
      );
    }
  },
  courbe: (macon) => madrier(macon, 1, 0, 1),
  courbeA: (macon) => madrier(macon, 1, 0, 0.5, 1),
  courbeB: (macon) => madrier(macon, 1, 0.5, 1, -1),
  // la grande roue : axe selon z, la corde s'enroule du côté +z
  roueT: (macon) => {
    const R = 2.05;
    const w = 0.575;
    const nombre = 24;
    const P = (i, rayon) => {
      const angle = (i / nombre) * 2 * PI;
      return [cos(angle) * rayon, sin(angle) * rayon];
    };

    for (const z of [-w, w]) {
      for (let i = 0; i < nombre; i++) {
        const p = P(i, R + 0.02);
        const q = P(i + 1, R + 0.02);
        beam(macon, [p[0], p[1], z], [q[0], q[1], z], 0.085, 0.2, 1);
      }

      for (let i = 0; i < 4; i++) {
        const p = P(i * 3 + 0.75, R - 0.05);
        const q = P(i * 3 + 12.75, R - 0.05);
        beam(
          macon,
          [p[0], p[1], z + 0.03 * (i % 2 ? 1 : -1)],
          [q[0], q[1], z + 0.03 * (i % 2 ? 1 : -1)],
          0.06,
          0.12,
          1,
        );
      }

      macon.stone(1, WM.IRON);
      for (let i = 0; i < 8; i++) {
        const p = P(i * 3 + 0.75, R - 0.02);
        macon.box(
          p[0] - 0.03,
          p[0] + 0.03,
          p[1] - 0.03,
          p[1] + 0.03,
          z - 0.055,
          z + 0.055,
          [0, 0, 0, 0, 0, 0],
        );
      }
    }

    const m = 42;
    for (let i = 0; i < m; i++) {
      const angle = ((i + 0.5) / m) * 2 * PI;
      const cosinus = cos(angle);
      const sinus = sin(angle);
      const hw = ((PI * R) / m) * 0.84;
      const V = (r, u, z, nx, ny) =>
        macon.v(
          cosinus * r - sinus * u,
          sinus * r + cosinus * u,
          z,
          nx,
          ny,
          0,
          z + w,
          u + hw,
          2,
          1,
        );
      macon.stone(1, WM.OAK);
      for (const [r, g] of [[R - 0.02, -1], [R + 0.02, 1]]) {
        macon.quadI(
          V(r, -hw, -w, cosinus * g, sinus * g),
          V(r, hw, -w, cosinus * g, sinus * g),
          V(r, hw, w, cosinus * g, sinus * g),
          V(r, -hw, w, cosinus * g, sinus * g),
          0,
        );
      }

      for (const g of [-1, 1]) {
        macon.quadI(
          V(R - 0.02, g * hw, -w, -sinus * g, cosinus * g),
          V(R + 0.02, g * hw, -w, -sinus * g, cosinus * g),
          V(R + 0.02, g * hw, w, -sinus * g, cosinus * g),
          V(R - 0.02, g * hw, w, -sinus * g, cosinus * g),
          0,
        );
      }

      const r = R - 0.038;
      const f = 0.022;
      beam(
        macon,
        [cosinus * r - sinus * f, sinus * r + cosinus * f, -w + 0.03],
        [cosinus * r - sinus * f, sinus * r + cosinus * f, w - 0.03],
        0.035,
        0.035,
        1,
      );
    }

    pole(macon, [0, 0, -w - 0.62], [0, 0, w + 1.02], 0.15, 0.15, 1, WM.OAK, 12);
    for (let i = 0; i < 9; i++) {
      macon.stone(1, WM.ROPE);
      const z = w + 0.22 + i * 0.042;
      pole(macon, [0, 0, z], [0, 0, z + 0.04], 0.186, 0.186, 1, WM.ROPE, 14, false);
    }

    for (const z of [-w - 0.5, w + 0.84]) {
      macon.stone(1, WM.IRON);
      pole(macon, [0, 0, z - 0.03], [0, 0, z + 0.03], 0.158, 0.158, 1, WM.IRON, 12);
    }
  },
  roueS: (macon) => {
    const w = 0.575;
    const H = 2.42;
    for (const z of [-w - 0.5, w + 0.84]) {
      beam(macon, [-1.9, 0.12, z], [1.9, 0.12, z], 0.26, 0.24, 1);
      for (const s of [-1, 1]) {
        beam(macon, [s * 1.45, 0.2, z], [s * 0.13, H + 0.05, z], 0.17, 0.19, 1);
      }

      beam(macon, [-0.62, 1.32, z], [0.62, 1.32, z], 0.13, 0.15, 1);
      beam(macon, [-0.34, H - 0.27, z], [0.34, H - 0.27, z], 0.22, 0.2, 1);
      for (const s of [-1, 1]) {
        beam(macon, [s * 0.235, H - 0.12, z], [s * 0.235, H + 0.22, z], 0.14, 0.14, 1);
      }
    }

    for (const s of [-1, 1]) {
      beam(macon, [s * 1.7, 0.3, -w - 0.75], [s * 1.7, 0.3, w + 1.1], 0.2, 0.16, 1);
    }

    macon.stone(1, WM.OAK);
  },
  // plancher haut et son mât : x = 0..2.6, z = −1..1
  hourd: (macon) => {
    for (const x of [0.15, 2.5]) {
      for (const z of [-0.95, 0.95]) {
        pole(macon, [x, 0, z], [x, 5.25, z], 0.075, 0.06, 1, WM.BARK, 8);
        for (const y of [2.1, 4.08]) {
          lie(macon, x, y, z);
        }
      }
    }

    for (const y of [2.1, 4.08]) {
      for (const z of [-0.95, 0.95]) {
        pole(macon, [-0.05, y, z], [2.7, y, z], 0.055, 0.05, 1, WM.BARK, 7);
      }
    }

    for (const x of [0.4, 1.3, 2.25]) {
      pole(macon, [x, 4.18, -1.1], [x, 4.18, 1.1], 0.05, 0.045, 1, WM.BARK, 6);
    }

    for (let i = 0; i < 7; i++) {
      beam(
        macon,
        [-0.1 + (i % 3) * 0.05, 4.26, -0.9 + i * 0.3],
        [2.72 - (i % 2) * 0.08, 4.26, -0.9 + i * 0.3],
        0.27,
        0.05,
        1,
      );
    }

    pole(macon, [0.2, 0.1, 0.98], [2.4, 4.1, 0.98], 0.045, 0.04, 1, WM.BARK, 6);
    pole(macon, [2.45, 0.1, -0.98], [0.25, 4.1, -0.98], 0.045, 0.04, 1, WM.BARK, 6);
    for (const z of [0.95]) {
      pole(macon, [0, 5.12, z], [2.65, 5.12, z], 0.04, 0.035, 1, WM.BARK, 6);
    }

    pole(macon, [2.5, 5.12, -1.05], [2.5, 5.12, 1.05], 0.04, 0.035, 1, WM.BARK, 6);
    beam(macon, [-0.12, 0, 0], [-0.12, 7.7, 0], 0.22, 0.22, 1);
    for (const [x, z] of [[-1.5, 0], [-0.1, 1.5], [-0.1, -1.5]]) {
      beam(macon, [x, 0.06, z], [-0.12, 1.7, 0], 0.12, 0.14, 1);
    }
  },
  // bras tournant du mât : il pointe vers +z
  // la clef de voûte : une rose dessous, le dessus tout nu ; et la louve qui la tient
  clef: (macon) => {
    const G = macon.f;
    const liste = [[0, 1], [0, -1]];
    for (const i of [-1, 1]) {
      for (const j of [-1, 1]) {
        liste.push([i * 0.7597, j * 0.6503]);
      }
    }

    for (const [ux, uz] of liste) {
      macon.f = { ox: 0, oy: 0, oz: 0, sx: ux, sz: uz, dx: -uz, dz: ux };
      macon.stone(1, WM.CUT);
      macon.sweep((f, d) => [f * 0.548, d, 0, 1], 0, 1, 1, profRib(0.34, 0.4), 0.548, {
        g: 1,
        cap1: true,
      });
    }

    macon.f = G;
    macon.stone(1, WM.CUT);
    macon.lathe(
      0,
      0,
      [
        st([
          [0.001, -0.3], [0.275, -0.29], [0.4, -0.22], [0.5, -0.1], [0.5, 0.12], [0.44, 0.17],
          [0.44, 0.405], [0.43, 0.415], [0.001, 0.415],
        ]),
      ],
      { n: 22, g: 1, lobe: (an, v, p) => (p[1] < -0.15 ? 0.028 * cos(an * 8) * (p[0] / 0.5) : 0) },
    );
    for (let i = 0; i < 8; i++) {
      const w = (i / 8) * 2 * PI + 0.39;
      const cosinus = cos(w);
      const sinus = sin(w);
      macon.stone(1, WM.CUT);
      macon.quad(
        cosinus * 0.12 - sinus * 0.05,
        -0.315,
        sinus * 0.12 + cosinus * 0.05,
        cosinus * 0.12 + sinus * 0.05,
        -0.315,
        sinus * 0.12 - cosinus * 0.05,
        cosinus * 0.36 + sinus * 0.075,
        -0.27,
        sinus * 0.36 - cosinus * 0.075,
        cosinus * 0.36 - sinus * 0.075,
        -0.27,
        sinus * 0.36 + cosinus * 0.075,
        0,
        -1,
        0,
        0,
      );
    }
  },
  eclat: (macon) => {
    macon.stone(1, WM.CUT);
    macon.tint = 2;
    macon.lathe(
      0,
      0,
      [st([ [0.001, -0.016], [0.09, -0.01], [0.13, 0.004], [0.085, 0.018], [0.001, 0.022], ])],
      {
        n: 9,
        g: 0,
        lobe: (an, v, p) =>
          0.026 * cos(an * 3 + 1) * (p[0] / 0.13) + 0.014 * cos(an * 5) * (p[0] / 0.13),
      },
    );
    macon.tint = 0;
  },
  louve: (macon) => {
    for (const s of [-1, 1]) {
      pole(macon, [s * 0.05, -0.06, 0], [s * 0.012, 0.4, 0], 0.016, 0.014, 1, WM.IRON, 6);
    }

    pole(macon, [-0.055, 0.02, 0], [0.055, 0.02, 0], 0.012, 0.012, 1, WM.IRON, 6);
    const nombre = 10;
    for (let i = 0; i < nombre; i++) {
      const angle = (i / nombre) * 2 * PI;
      const c = ((i + 1) / nombre) * 2 * PI;
      pole(
        macon,
        [0, 0.47 + 0.075 * cos(angle), 0.075 * sin(angle)],
        [0, 0.47 + 0.075 * cos(c), 0.075 * sin(c)],
        0.013,
        0.013,
        1,
        WM.IRON,
        6,
      );
    }

    pole(macon, [0, 0.54, 0], [0, 0.67, 0], 0.017, 0.017, 1, WM.ROPE, 6);
  },
  cheville: (macon) => {
    pole(macon, [0, 0, 0], [0, 0.36, 0], 0.014, 0.023, 1, WM.OAK, 8, true);
  },
  plombG: (macon) => {
    macon.stone(1, WM.IRON);
    macon.lathe(
      0,
      0,
      [
        st([ [0.002, -0.21], [0.03, -0.165], [0.043, -0.11], [0.036, -0.055], [0.013, -0.03], [0.011, 0], ]),
      ],
      { n: 14, g: 0 },
    );
  },
  // plancher pendu à la charpente par quatre cordes
  passerelle: (macon) => {
    for (const z of [-0.42, 0.42]) {
      beam(macon, [-2.45, -0.13, z], [2.45, -0.13, z], 0.12, 0.14, 1);
    }

    for (let i = 0; i < 17; i++) {
      macon.tint = i % 5 === 2 ? 1 : 0;
      const x = -2.32 + i * 0.29;
      beam(
        macon,
        [x, -0.03, -0.58 - (i % 3) * 0.03],
        [x + 0.01, -0.03, 0.58 + (i % 2) * 0.05],
        0.265,
        0.05,
        1,
      );
    }

    macon.tint = 0;
    for (const x of [-2.2, 2.2]) {
      for (const z of [-0.5, 0.5]) {
        pole(macon, [x, -0.22, z], [x, 2.25, z], 0.013, 0.013, 1, WM.ROPE, 6);
        pole(macon, [x, -0.22, -z], [x, -0.22, z], 0.013, 0.013, 1, WM.ROPE, 6);
      }
    }

    for (const z of [-0.5, 0.5]) {
      pole(macon, [-2.2, 0.95, z], [2.2, 0.95, z], 0.011, 0.011, 1, WM.ROPE, 5);
    }
  },
  potence: (macon) => {
    bras(macon);
    rea(macon, -0.28, 1.86);
    pivot(macon, -0.28, 1.86);
  },
  // la même, en morceaux, telle qu'on l'assemble : le bras tout nu, la roue à gorge, son axe
  potenceN: (macon) => bras(macon),
  rea: (macon) => rea(macon, 0, 0),
  axe: (macon) => pivot(macon, 0, 0),
  // une claie d'osier, et la dame à tasser la terre
  claie: (macon) => {
    for (const z of [-0.33, -0.11, 0.11, 0.33]) {
      pole(macon, [-0.62, 0, z], [0.62, 0, z], 0.02, 0.016, 1, WM.BARK, 6);
    }

    for (let i = 0; i < 30; i++) {
      const x = -0.595 + i * 0.041;
      const sens = i % 2 ? 1 : -1;
      let p = null;
      for (const [z, h] of [
        [-0.38, 0], [-0.33, sens], [-0.11, -sens], [0.11, sens], [0.33, -sens], [0.38, 0],
      ]) {
        const q = [x, h * 0.024, z];
        if (p) {
          pole(macon, p, q, 0.014, 0.014, 1, WM.BARK, 5, false);
        }

        p = q;
      }
    }
  },
  dame: (macon) => {
    pole(macon, [0, 0.3, 0], [0, 0.98, 0], 0.024, 0.021, 1, WM.OAK, 9);
    pole(macon, [-0.19, 0.92, 0], [0.19, 0.92, 0], 0.017, 0.017, 1, WM.OAK, 8);
    macon.stone(1, WM.OAK);
    macon.lathe(
      0,
      0,
      [st([ [0.001, 0], [0.118, 0], [0.128, 0.02], [0.112, 0.3], [0.095, 0.33], [0.001, 0.335], ])],
      { n: 16, g: 0 },
    );
    macon.stone(1, WM.IRON);
    for (const y of [0.05, 0.27]) {
      macon.lathe(
        0,
        0,
        [st([ [0.128, y - 0.02], [0.134, y], [0.124, y + 0.02], ])],
        { n: 16, g: 0 },
      );
    }
  },
  // le pied de l'étai : une semelle, et deux coins opposés
  semelle: (macon) => {
    beam(macon, [-0.68, 0.08, 0], [0.68, 0.08, 0], 0.44, 0.16, 1);
  },
  coin: (macon) => {
    macon.stone(1, WM.OAK);
    const x0 = -0.42;
    const x1 = 0.62;
    const z = 0.15;
    const h0 = 0.165;
    const h1 = 0.035;
    macon.quad(x0, 0, z, x1, 0, z, x1, h1, z, x0, h0, z, 0, 0, 1, 0);
    macon.quad(x0, 0, -z, x1, 0, -z, x1, h1, -z, x0, h0, -z, 0, 0, -1, 0);
    macon.quad(x0, h0, z, x1, h1, z, x1, h1, -z, x0, h0, -z, 0.15, 1, 0, 0);
    macon.quad(x0, 0, z, x1, 0, z, x1, 0, -z, x0, 0, -z, 0, -1, 0, 0);
    macon.quad(x0, 0, -z, x0, 0, z, x0, h0, z, x0, h0, -z, -1, 0, 0, 0);
    macon.quad(x1, 0, -z, x1, 0, z, x1, h1, z, x1, h1, -z, 1, 0, 0, 0);
  },
  auge: (macon) => {
    macon.stone(1, WM.OAK);
    const w = 0.06;
    macon.box(-0.62, 0.62, 0.05, 0.1, -0.34, 0.34, [0, 0, 0, 0, 0, 0]);
    for (const s of [-1, 1]) {
      beam(macon, [-0.7, 0.2, s * 0.36], [0.7, 0.2, s * 0.36], w, 0.28, 1);
      beam(macon, [s * 0.64, 0.2, -0.35], [s * 0.64, 0.2, 0.35], w, 0.28, 1);
    }
  },
  // les bêches du taillandier : plus de fer, et une lame plus large
  beche1: (macon) => {
    manche(macon, 0.26, 1.14, 0.017, 0.019, 0.097);
    pale(macon, WM.OAK, {
      l: (y) => 0.12 * epaule(y, 0.33, 0.07),
      haut: (u) => 0.395 - 0.1 * abs(u) ** 2.6,
      e: 0.0125,
      tint: 3,
    });
    pale(macon, WM.IRON, {
      l: (y) => 0.1245,
      haut: (u) => 0.165 + 0.135 * (abs(u) > 0.74 ? min(1, (abs(u) - 0.74) / 0.14) : 0),
      bas: rond(0.014),
      e: 0.016,
      tint: 5,
    });
    for (const s of [-1, 1]) {
      for (const z of [-1, 1]) {
        for (const [x, y] of [[0.04, 0.142], [0.112, 0.272], [0.112, 0.2]]) {
          clou(macon, s * x, y, z * 0.017, z);
        }
      }
    }
  },
  beche2: (macon) => {
    manche(macon, 0.46, 1.16, 0.017, 0.019, 0.1);
    pale(macon, WM.IRON, {
      l: (y) => 0.138 - 0.03 * max(0, 1 - y / 0.11) ** 2,
      haut: (u) => 0.405 + 0.02 * (1 - abs(u)) ** 2,
      bas: rond(0.03),
      e: 0.007,
      creux: 0.016,
      tint: 5,
    });
    pole(macon, [0, 0.375, 0.003], [0, 0.6, 0], 0.0215, 0.0225, 1, WM.IRON, 12);
    pole(macon, [0, 0.16, 0.001], [0, 0.385, 0.003], 0.003, 0.0205, 1, WM.IRON, 10, false);
    for (const s of [-1, 1]) {
      pole(
        macon,
        [s * 0.03, 0.409, 0.004],
        [s * 0.136, 0.402, 0.014],
        0.0085,
        0.0095,
        1,
        WM.IRON,
        8,
      );
    }

    for (const z of [-1, 1]) {
      clou(macon, 0, 0.555, z * 0.0215, z);
    }
  },
  houe: (macon) => {
    pole(macon, [0, 0.0, 0], [0, 1.42, 0], 0.015, 0.017, 1, WM.OAK, 8);
    macon.stone(1, WM.IRON);
    macon.box(-0.085, 0.085, -0.015, 0.015, -0.02, 0.2, [0, 0, 0, 0, 0, 0]);
    pole(macon, [0, -0.02, 0], [0, 0.08, 0], 0.026, 0.022, 1, WM.IRON, 8);
  },
  gants: (macon) => {
    for (const s of [-1, 1]) {
      macon.stone(1, WM.HIDE);
      macon.box(s * 0.055 - 0.045, s * 0.055 + 0.045, 0, 0.022, -0.1, 0.07, [0, 0, 0, 0, 0, 0]);
      for (let i = 0; i < 4; i++) {
        macon.box(
          s * 0.055 - 0.042 + i * 0.022,
          s * 0.055 - 0.024 + i * 0.022,
          0.002,
          0.018,
          -0.17,
          -0.09,
          [0, 0, 0, 0, 0, 0],
        );
      }
    }
  },
  cle: (macon) => {
    macon.stone(1, WM.CUT);
    macon.lathe(
      0,
      0,
      [
        st([ [0.2, -0.16], [0.3, -0.1], [0.32, 0.06], [0.26, 0.13], ]),
        [[0.26, 0.13, 0, 1], [0.001, 0.13, 0, 1]], [[0.001, -0.16, 0, -1], [0.2, -0.16, 0, -1]],
      ],
      { n: 18, g: 0 },
    );
  },
};
charges(FORMES);
/**
 * Comment on tient les choses : p = place devant l'œil (droite, haut, avant), r = rotations, d/g =
 * prises des mains (repère de l'objet), ax = sens de la poignée.
 */
export const TENUES = {
  pige: {
    p: [0.3, -1.42, 0.5],
    r: [0.05, -0.35, PI / 2 + 0.05],
    d: { g: [1.02, 0, 0], ax: [1, 0, 0] },
  },
  carnet: {
    p: [0.02, -0.36, 0.46],
    r: [0.55, 0, 0],
    d: { g: [0.076, 0, 0.02], ax: [0, 0.2, -1], dn: [-0.35, 0, -1] },
    g: { g: [-0.086, 0, 0.02], ax: [0, 0.2, -1], dn: [0.35, 0, -1] },
  },
  anse: {
    p: [0.26, -0.62, 0.52],
    r: [0, 0.35, 0],
    d: { g: [0, 0.415, 0], ax: [1, 0, 0.15], dn: [0, 1, 0] },
    bal: 1,
  },
  anse2: {
    p: [0.05, -0.66, 0.56],
    r: [0, 0.2, 0],
    d: { g: [0.1, 0.4, 0], ax: [1, 0, 0], dn: [0, 1, 0] },
    g: { g: [-0.1, 0.4, 0], ax: [-1, 0, 0], dn: [0, 1, 0] },
    bal: 1,
    lourd: 1,
  },
  corbeille: {
    ouv: 1,
    p: [0, -0.8, 0.62],
    r: [0.08, 0, 0],
    d: { g: [0.365, 0.325, 0.01], ax: [0, 0, 1], dn: [-1, 0.1, 0] },
    g: { g: [-0.365, 0.325, 0.01], ax: [0, 0, 1], dn: [1, 0.1, 0] },
    lourd: 1,
  },
  roule: {
    roule: 1,
    p: [0, 0, 0],
    r: [0, 0, 0],
    d: { g: [-1.22, 0.628, 0.303], ax: [1, 0, 0], dn: [0, 1, 0] },
    g: { g: [-1.22, 0.628, -0.303], ax: [1, 0, 0], dn: [0, 1, 0] },
  },
  baton: { p: [0.27, -0.95, 0.5], r: [0.12, 0, 0.04], d: { g: [0, 0.74, 0], ax: [0, 1, 0] } },
  pieu: { p: [0.25, -0.6, 0.56], r: [0.55, 0, -0.28], d: { g: [0, 0.3, 0], ax: [0, 1, 0] } },
  petit: {
    ouv: 1,
    p: [0, -0.37, 0.56],
    r: [0.1, 0, 0],
    d: { g: [0.186, -0.03, 0.03], ax: [0, 0, 1], dn: [-1, 0.1, 0] },
    g: { g: [-0.186, -0.03, 0.03], ax: [0, 0, 1], dn: [1, 0.1, 0] },
    lourd: 1,
  },
  bloc: {
    ouv: 1,
    p: [0, -0.44, 0.6],
    r: [0.1, 0, 0],
    d: { g: [0.24, -0.05, 0.02], ax: [0, 0, 1], dn: [-1, 0.1, 0] },
    g: { g: [-0.24, -0.05, 0.02], ax: [0, 0, 1], dn: [1, 0.1, 0] },
    lourd: 1,
  },
  fut: {
    droit: 1,
    ouv: 1,
    p: [0.24, -1.22, 0.62],
    r: [0.03, 0, -0.04],
    d: { g: [0.1, 0.94, 0.03], ax: [0, 1, 0], dn: [-0.12, 0.15, -1] },
    g: { g: [-0.1, 0.68, 0.03], ax: [0, 1, 0], dn: [0.12, 0.15, -1] },
  },
  long: {
    p: [0.29, -0.5, 0.42],
    r: [0, PI / 2 - 0.12, 0.05],
    d: { g: [0, -0.03, 0], ax: [1, 0, 0], dn: [0, 1, 0] },
    g: { g: [0.42, -0.03, 0], ax: [1, 0, 0], dn: [0, 1, 0] },
  },
  gabarit: {
    p: [-0.05, -0.52, 0.4],
    r: [0, -0.1, 0.05],
    d: { g: [0.3, -0.012, 0.1], ax: [0, 0, -1], dn: [0, 1, 0] },
    g: { g: [0.285, -0.012, -0.36], ax: [0, 0, -1], dn: [0, 1, 0] },
  },
  main: { p: [0.22, -0.34, 0.52], r: [0, 0, 0], d: { g: [0, 0, 0], ax: [0, 1, 0] } },
  siege: {
    ouv: 1,
    p: [0, -0.9, 0.64],
    r: [0.1, 0, 0],
    d: { g: [0.18, 0.405, 0.02], ax: [0, 0, 1], dn: [-1, 0.1, 0] },
    g: { g: [-0.18, 0.405, 0.02], ax: [0, 0, 1], dn: [1, 0.1, 0] },
  },
  pinceau: {
    p: [0.17, -0.33, 0.4],
    r: [0.1, 0.1, 0],
    d: { g: [0, 0, 0.105], ax: [0, 0, -1], dn: [-0.55, -0.75, -0.2] },
  },
  fer: {
    p: [0.17, -0.33, 0.4],
    r: [0.16, 0.16, 0],
    d: { g: [0, 0, 0.12], ax: [0, 0, -1], dn: [-0.55, -0.75, -0.2] },
  },
  ferV: {
    p: [0.17, -0.33, 0.42],
    r: [-0.1, 0.1, 0],
    d: { g: [0, 0, 0.06], ax: [0, 0, -1], dn: [-0.55, -0.75, -0.2] },
  },
  vitre: {
    ouv: 1,
    p: [0, -0.4, 0.52],
    r: [0.22, 0, 0],
    d: { g: [0.165, -0.012, 0.02], ax: [0, 0, -1], dn: [-1, 0.25, -0.1] },
    g: { g: [-0.165, -0.012, 0.02], ax: [0, 0, -1], dn: [1, 0.25, -0.1] },
  },
  marmite: {
    ouv: 1,
    p: [0, -0.56, 0.58],
    r: [0.1, 0.5, 0],
    d: { g: [0.15, 0.17, 0.085], ax: [0, 1, 0], dn: [-0.85, 0.1, -0.5] },
    g: { g: [-0.15, 0.17, 0.085], ax: [0, 1, 0], dn: [0.85, 0.1, -0.5] },
    lourd: 1,
  },
  clochette: {
    p: [0.2, -0.5, 0.5],
    r: [0, 0.3, 0],
    d: { g: [0, 0.182, 0], ax: [1, 0, 0.15], dn: [0, 1, 0] },
    bal: 1,
  },
  plat: {
    ouv: 1,
    p: [0.05, -0.42, 0.54],
    r: [0.15, 0, 0],
    d: { g: [0.13, 0.01, 0], ax: [0, 0, 1], dn: [-0.6, -0.7, 0] },
    g: { g: [-0.13, 0.01, 0], ax: [0, 0, 1], dn: [0.6, -0.7, 0] },
  },
};
const CHOSES = {
  tabouret: 'siege',
  pinceau: 'pinceau',
  jalonH: 'fut',
  premiere: 'petit',
  pierreSeau: 'bloc',
  pige: 'pige',
  carnet: 'carnet',
  jalon: 'baton',
  beche: 'baton',
  sac: 'anse',
  seau: 'anse',
  seauEau: 'anse',
  seauSable: 'anse',
  seauChaux: 'anse',
  seauMortier: 'anse',
  panier: 'anse2',
  panier1: 'corbeille',
  brouette: 'roule',
  panierT: 'anse2',
  cendre: 'anse2',
  charbon: 'anse2',
  pieu: 'pieu',
  barre: 'baton',
  bloc: 'bloc',
  brut: 'bloc',
  moellon0: 'bloc',
  moellon1: 'bloc',
  moellon2: 'bloc',
  moellon3: 'bloc',
  moellon4: 'bloc',
  moellon5: 'bloc',
  voussoir: 'bloc',
  claveau: 'bloc',
  dalle: 'bloc',
  feuilleP: 'plat',
  solive: 'long',
  blocTendre: 'bloc',
  planche: 'long',
  etai: 'long',
  claie: 'plat',
  dame: 'baton',
  gabarit: 'gabarit',
  ciseaux: 'main',
  maillet: 'main',
  truelle: 'main',
  fer: 'main',
  corde: 'plat',
  pain: 'plat',
  gants: 'plat',
  niveau: 'bloc',
  equerre: 'main',
  cle: 'bloc',
  cale: 'main',
  plomb: 'main',
  ferV: 'ferV',
};

const geos = new Map();
export const forme = (k) => {
  let g = geos.get(k);
  if (!g) {
    geos.set(
      k,
      (g =
        Props[k] && !FORMES[k]
          ? ((q) => q.geo || q)(Props[k]())
          : fab(900 + k.length * 7 + k.charCodeAt(0), FORMES[k]).geo),
    );
  }

  return g;
};

export const quat = (x, y, z) =>
  new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
const euler = new THREE.Euler();
const quaternion = new THREE.Quaternion();
const vecteur = new THREE.Vector3(1, 1, 1);
const vecteur2 = new THREE.Vector3();
const matrice = new THREE.Matrix4();
const m1 = new THREE.Matrix4();

export class Chose {
  /** type : nom d'une forme, ou géométrie faite à part (avec son matériau). */
  constructor(monde, type, mat = null) {
    this.monde = monde;
    this.type = type;
    this.tenue = TENUES[CHOSES[type] || (/^brouette/.test(type) ? 'roule' : 'main')];
    const maillage = (this.m = new THREE.Mesh(
      type.isBufferGeometry ? type : forme(type),
      mat || freeCraft(),
    ));
    maillage.matrixAutoUpdate = false;
    maillage.matrixWorldAutoUpdate = false;
    {
      const boundingSphere = maillage.geometry.boundingSphere;
      const r = boundingSphere.center.length() + boundingSphere.radius;
      maillage.ws = new THREE.Sphere(new THREE.Vector3(), max(1.4, r));
      maillage.visible = true;
      monde.rendu.add(maillage, { shadow: r > 2.2 ? [0, 1] : [0] });
    }

    if (/^brouette/.test(type)) {
      /* sa roue tourne à part */ const r = (this.roue = new THREE.Mesh(
        forme('roueB'),
        mat || freeCraft(),
      ));
      r.matrixAutoUpdate = r.matrixWorldAutoUpdate = false;
      r.ws = maillage.ws;
      r.tour = { t: 0 };
      monde.rendu.add(r, { shadow: [0] });
    }

    this.x = this.y = this.z = this.a = 0;
    this.rx = this.rz = 0;
    this.tenu = false;
  }

  /** Pose l'objet : place, cap, inclinaisons. */
  pose(x, y, z, a = 0, rx = 0, rz = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.a = a;
    this.rx = rx;
    this.rz = rz;
    this.tenu = false;
    euler.set(rx, a, rz, 'YXZ');
    this.m.matrixWorld.compose(vecteur2.set(x, y, z), quaternion.setFromEuler(euler), vecteur);
    this.m.ws.center.set(x, y, z);
    return this.tourne();
  }

  /** La roue d'une brouette suit la caisse, et tourne de ce qu'on a roulé. */
  tourne() {
    if (this.roue) {
      roule(this.roue, this.m.matrixWorld, this.roue.tour);
    }

    return this;
  }

  /** Pose l'objet avec une orientation libre. */
  oriente(x, y, z, q, e = vecteur) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.tenu = false;
    this.m.matrixWorld.compose(vecteur2.set(x, y, z), q, e);
    this.m.ws.center.set(x, y, z);
    return this.tourne();
  }

  sol(x, z, a = 0, dy = 0) {
    return this.pose(x, this.monde.habitants.ground(x, z) + dy, z, a);
  }

  montre(b) {
    this.m.visible = b;
    if (this.roue) {
      this.roue.visible = b;
    }

    return this;
  }

  ote() {
    this.monde.rendu.remove(this.m);
    if (this.roue) {
      this.monde.rendu.remove(this.roue);
    }

    this.mort = true;
  }
}

/** Tient une chose devant le joueur et donne la place de ses mains. */
export function porter(joueur, ch, dt) {
  if (ch.tenue.roule) {
    return pousse(joueur, ch, dt);
  }

  const tenue = ch.tenue;
  const camera = joueur.monde.rendu.camera;
  const position = camera.position;
  const angle = joueur.cap;
  const p = tenue.droit ? 0 : clamp(joueur.inclinaison * 0.55, -0.42, 0.3);
  const cosinus = cos(angle);
  const sinus = sin(angle);
  const et = innerWidth < innerHeight ? 0.8 : 1;
  const [ox, oy, oz] = tenue.p;
  const k = joueur.mu;
  const b = Math.sin(joueur.phasePas * PI);
  const b2 = abs(Math.cos(joueur.phasePas * PI));
  ch.k = damp(ch.k ?? 0, 1, 7, dt);
  const g = 1 - ch.k;
  const X = ox * et + b * 0.012 * k;
  const Y = oy - g * 0.5 + b2 * 0.012 * k;
  const Z = oz;
  const y = Y * cos(p) + Z * sin(p);
  const z = Z * cos(p) - Y * sin(p); // z : vers l'avant
  const wx = position.x + cosinus * X - sinus * z;
  const wy = position.y + y;
  const wz = position.z - sinus * X - cosinus * z;
  ch.bal = damp(ch.bal || 0, tenue.bal ? hypot(...joueur.vitesse) * 0.035 : 0, 4, dt);
  euler.set(
    tenue.r[0] - p * 0.5 + (tenue.bal ? ch.bal * Math.sin(joueur.phasePas * PI) * 0.9 : 0),
    angle + tenue.r[1],
    tenue.r[2] + b * 0.02 * k,
    'YXZ',
  );
  ch.m.matrixWorld.compose(vecteur2.set(wx, wy, wz), quaternion.setFromEuler(euler), vecteur);
  ch.m.ws.center.set(wx, wy, wz);
  ch.x = wx;
  ch.y = wy;
  ch.z = wz;
  ch.tenu = true;
  return prises(ch);
}

/**
 * Une brouette se pousse : la roue suit le sol devant soi, les brancards restent dans les mains.
 */
function pousse(joueur, ch, dt) {
  const monde = joueur.monde;
  const angle = joueur.cap;
  const s = -sin(angle);
  const c = -cos(angle);
  const x = joueur.x + s * 1.66;
  const z = joueur.z + c * 1.66;
  const w = 0.93;
  const hauteurSol = monde.habitants.ground(x + s * w, z + c * w);
  const k = (ch.k = damp(ch.k ?? 0, 1, 7, dt));
  ch.sol_ = damp(ch.sol_ ?? hauteurSol, hauteurSol, 14, dt);
  const b = abs(Math.sin(joueur.phasePas * PI)) * 0.01 * joueur.mu;
  const h = joueur.y + 0.64 + 0.13 * k + b;
  const y0 = ch.sol_;
  const L = 2.15;
  const r = Math.asin(clamp((h - y0 - 0.64) / L, -0.6, 0.6));
  const dx = -w * cos(r) - 0.27 * sin(r);
  const dy = w * sin(r) - 0.27 * cos(r);
  const W = [x + s * w, y0 + 0.27, z + c * w];
  euler.set(0, angle + PI / 2, -r, 'YXZ');
  ch.m.matrixWorld.compose(
    vecteur2.set(W[0] + s * dx, W[1] + dy, W[2] + c * dx),
    quaternion.setFromEuler(euler),
    vecteur,
  );
  ch.m.ws.center.set(x, y0 + 0.5, z);
  ch.x = x;
  ch.y = y0;
  ch.z = z;
  ch.a = angle + PI / 2;
  ch.tenu = true;
  ch.tourne();
  return prises(ch);
}

/** Prises des mains, en repère du monde. */
export function prises(ch, T = ch.tenue) {
  const elements = ch.m.matrixWorld.elements;
  const P = (v) => [
    elements[0] * v[0] + elements[4] * v[1] + elements[8] * v[2] + elements[12],
    elements[1] * v[0] + elements[5] * v[1] + elements[9] * v[2] + elements[13],
    elements[2] * v[0] + elements[6] * v[1] + elements[10] * v[2] + elements[14],
  ];
  const V = (v) => [
    elements[0] * v[0] + elements[4] * v[1] + elements[8] * v[2],
    elements[1] * v[0] + elements[5] * v[1] + elements[9] * v[2],
    elements[2] * v[0] + elements[6] * v[1] + elements[10] * v[2],
  ];
  const q = (h) =>
    h && { g: P(h.g), ax: V(h.ax), dn: h.dn && V(h.dn), ouv: T.ouv || h.ouv, gl: h.gl };
  return { d: q(T.d), g: q(T.g) };
}

/** Corde souple entre deux points. */
export class Corde {
  constructor(monde, r = 0.012, nombre = 22, mat = 'corde') {
    this.n = nombre;
    const nombre2 = 6;
    const nombres = new Float32Array((nombre + 1) * nombre2 * 3);
    const liste = [];
    for (let i = 0; i < nombre; i++) {
      for (let j = 0; j < nombre2; j++) {
        const a = i * nombre2 + j;
        const b = i * nombre2 + ((j + 1) % nombre2);
        liste.push(a, b, a + nombre2, b, b + nombre2, a + nombre2);
      }
    }

    const src = forme(mat);
    const geometrie = (this.g = new THREE.BufferGeometry());
    const attributes = src.attributes;
    const nv = (nombre + 1) * nombre2;
    geometrie.setAttribute('position', new THREE.BufferAttribute(nombres, 3));
    geometrie.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(nv * 4), 4, true));
    for (const k of ['aEdge', 'aInfo', 'aOrder']) {
      if (attributes[k]) {
        const constructor = attributes[k].array.constructor;
        const itemSize = attributes[k].itemSize;
        const o = new constructor(nv * itemSize);
        for (let i = 0; i < nv; i++) {
          for (let c = 0; c < itemSize; c++) {
            o[i * itemSize + c] = attributes[k].array[c];
          }
        }

        geometrie.setAttribute(k, new THREE.BufferAttribute(o, itemSize, attributes[k].normalized));
      }
    }

    geometrie.setIndex(liste);
    geometrie.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    geometrie.boundingBox = new THREE.Box3(
      new THREE.Vector3(-1e3, -1e3, -1e3),
      new THREE.Vector3(1e3, 1e3, 1e3),
    );
    const m = (this.m = new THREE.Mesh(geometrie, freeCraft()));
    m.matrixAutoUpdate = false;
    m.matrixWorldAutoUpdate = false;
    m.ws = new THREE.Sphere(new THREE.Vector3(), 1e3);
    monde.rendu.add(m, { shadow: [0] });
    this.monde = monde;
    this.r = r;
  }

  /** mou : flèche au milieu, en mètres ; sol : ne pas passer sous terre. */
  tend(a, b, mou = 0, sol = null) {
    const nombre = 6;
    const array = this.g.attributes.position.array;
    const Q = this.g.attributes.normal.array;
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const distance = hypot(...d) || 1;
    const h = hypot(d[0], d[2]);
    const dr = h < 0.02 * distance;
    const px = dr ? 1 : -d[2] / h;
    const pz = dr ? 0 : d[0] / h;
    const ux = (-d[1] * pz) / distance;
    const uy = (d[0] * pz - d[2] * px) / distance;
    const uz = (d[1] * px) / distance;
    const us = dr ? 1 : sign(uy) || 1;
    for (let i = 0; i <= this.n; i++) {
      const t = i / this.n;
      const x = a[0] + d[0] * t;
      const z = a[2] + d[2] * t;
      let y = a[1] + d[1] * t - mou * 4 * t * (1 - t);
      if (sol) {
        y = max(y, sol(x, z) + this.r);
      }

      for (let j = 0; j < nombre; j++) {
        const q = (j / nombre) * 2 * PI;
        const cosinus = cos(q);
        const sinus = sin(q);
        const k = i * nombre + j;
        const nx = px * cosinus + ux * us * sinus;
        const ny = uy * us * sinus;
        const nz = pz * cosinus + uz * us * sinus;
        array[k * 3] = x + nx * this.r;
        array[k * 3 + 1] = y + ny * this.r;
        array[k * 3 + 2] = z + nz * this.r;
        Q[k * 4] = nx * 127;
        Q[k * 4 + 1] = ny * 127;
        Q[k * 4 + 2] = nz * 127;
      }
    }

    this.g.attributes.position.needsUpdate = true;
    this.g.attributes.normal.needsUpdate = true;
    return this;
  }

  /** Corde qui passe par plusieurs points (poulies, mains). mou : flèche de chaque brin. */
  file(liste, mou = []) {
    const nombre = 6;
    const array = this.g.attributes.position.array;
    const Q = this.g.attributes.normal.array;
    const m = liste.length - 1;
    const nombre2 = this.n;
    const liste2 = [];
    for (let i = 0; i <= nombre2; i++) {
      const q = (i / nombre2) * m;
      const j = min(m - 1, Math.floor(q));
      const t = q - j;
      const a = liste[j];
      const b = liste[j + 1];
      liste2.push([
        lerp(a[0], b[0], t),
        lerp(a[1], b[1], t) - (mou[j] || 0) * 4 * t * (1 - t),
        lerp(a[2], b[2], t),
      ]);
    }

    for (let i = 0; i <= nombre2; i++) {
      const a = liste2[max(0, i - 1)];
      const b = liste2[min(nombre2, i + 1)];
      const c = liste2[i];
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const distance = hypot(...d) || 1;
      const h = hypot(d[0], d[2]);
      const dr = h < 0.02 * distance;
      const px = dr ? 1 : -d[2] / h;
      const pz = dr ? 0 : d[0] / h;
      const ux = (-d[1] * pz) / distance;
      const uy = (d[0] * pz - d[2] * px) / distance;
      const uz = (d[1] * px) / distance;
      for (let j = 0; j < nombre; j++) {
        const w = (j / nombre) * 2 * PI;
        const cosinus = cos(w);
        const sinus = sin(w);
        const k = i * nombre + j;
        const nx = px * cosinus + ux * sinus;
        const ny = uy * sinus;
        const nz = pz * cosinus + uz * sinus;
        array[k * 3] = c[0] + nx * this.r;
        array[k * 3 + 1] = c[1] + ny * this.r;
        array[k * 3 + 2] = c[2] + nz * this.r;
        Q[k * 4] = nx * 127;
        Q[k * 4 + 1] = ny * 127;
        Q[k * 4 + 2] = nz * 127;
      }
    }

    this.g.attributes.position.needsUpdate = true;
    this.g.attributes.normal.needsUpdate = true;
    return this;
  }

  montre(b) {
    this.m.visible = b;
    return this;
  }

  ote() {
    this.monde.rendu.remove(this.m);
    this.g.dispose();
    this.mort = true;
  }
}

/**
 * Trait de chaux sur l'herbe : des lignes blanches qui se révèlent au fil des pas. L : lignes de
 * points [x, z].
 */
export class Trace {
  constructor(monde, L, w = 0.075) {
    const liste = [];
    const liste2 = [];
    const liste3 = [];
    let long = 0;
    for (const l of L) {
      const n0 = liste.length / 3;
      let s = 0;
      for (let i = 0; i < l.length; i++) {
        const a = l[max(0, i - 1)];
        const c = l[min(l.length - 1, i + 1)];
        const dx = c[0] - a[0];
        const dz = c[1] - a[1];
        const distance = hypot(dx, dz) || 1;
        const nx = -dz / distance;
        const nz = dx / distance;
        if (i) {
          s += hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]);
        }

        for (const e of [-1, 1]) {
          liste.push(l[i][0] + nx * w * e * 1.7, GND + 0.022, l[i][1] + nz * w * e * 1.7);
          liste2.push(long + s, e * 1.7);
        }

        if (i) {
          const k = n0 + (i - 1) * 2;
          liste3.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
        }
      }

      long += s;
    }

    this.long = long;
    const geometrie = new THREE.BufferGeometry();
    geometrie.setAttribute('position', new THREE.Float32BufferAttribute(liste, 3));
    geometrie.setAttribute('uv', new THREE.Float32BufferAttribute(liste2, 2));
    geometrie.setIndex(liste3);
    this.u = { value: 0 };
    const mat = litMaterial({
      name: 'chaux',
      side: THREE.DoubleSide,
      uniforms: { ...DIG, tNoise: TX.noise, uK: this.u, uE: (this.e = { value: 0 }) },
      vert: `
in vec3 position;
in vec2 uv;
out vec3 vP;
out vec2 vU;
void main() {
  vP = position;
  vU = uv;
  gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.);
}
`,
      frag: /* glsl */ `
in vec3 vP;
in vec2 vU;
uniform sampler2D tNoise;
uniform float uK, uE;
${DIG_GLSL}void main() {
  if ((uE>0.?uE-vU.x:vU.x)>uK||dug(vP.xz)||couvert(vP.xz))discard;
  vec4 n = texture(tNoise, vP.xz*.83), m = texture(tNoise, vP.xz*4.7);
  float b = abs(vU.y), k = n.x*.8+m.y*.75-b*.72;
  if (k<.10)discard;
  Surf s;
  s.P = vP;
  s.N = normalize(vec3((m.x-.5)*.5, 1., (m.y-.5)*.5));
  s.Ng = vec3(0., 1., 0.);
  s.V = normalize(cameraPosition-vP);
  s.alb = mix(vec3(.50, .47, .36), vec3(.86, .83, .75), smoothstep(.08, .34, k));
  s.rough = .95;
  s.f0 = .03;
  s.metal = 0.;
  s.ao = 1.;
  s.trans = 0.;
  s.emis = vec3(0.);
  vec4 c = shade(s);
  c.rgb = applyFog(c.rgb, vP);
  oCol = c;
}
`,
    });
    const m = (this.m = new THREE.Mesh(geometrie, mat));
    m.matrixAutoUpdate = false;
    m.matrixWorldAutoUpdate = false;
    geometrie.computeBoundingSphere();
    m.ws = geometrie.boundingSphere;
    monde.rendu.add(m, {});
    this.monde = monde;
  }

  /** Longueur tracée, en mètres. */
  jusqua(s) {
    this.u.value = s;
    return this;
  }

  /** -1 : le trait part de l'autre bout. */
  sens(s) {
    this.e.value = s < 0 ? this.long : 0;
  }

  ote() {
    this.monde.rendu.remove(this.m);
    this.m.geometry.dispose();
  }
}
/**
 * Fissure dans un mur : L = lignes [[s, y, largeur]…] dans un plan donné par une origine, une
 * direction et une normale.
 */
export class Fente {
  constructor(monde, L, o, d, n) {
    const liste = [];
    const liste2 = [];
    const liste3 = [];
    let g0 = 7;
    const al = () => (g0 = (g0 * 16807) % 2147483647) / 2147483647;
    for (const l of L) {
      const pts = [];
      for (let i = 0; i < l.length - 1; i++) {
        const a = l[i];
        const b = l[i + 1];
        const q = max(1, Math.round(hypot(b[0] - a[0], b[1] - a[1]) / 0.07));
        for (let k = 0; k < q; k++) {
          const t = k / q;
          pts.push([
            lerp(a[0], b[0], t) + (al() - 0.5) * 0.035, lerp(a[1], b[1], t),
            lerp(a[2], b[2], t) * (0.26 + al() * 0.42),
          ]);
        }
      }

      pts.push(l[l.length - 1]);
      const n0 = liste.length / 3;
      pts.forEach((p, i) => {
        const a = pts[max(0, i - 1)];
        const c = pts[min(pts.length - 1, i + 1)];
        const dx = c[0] - a[0];
        const dy = c[1] - a[1];
        const distance = hypot(dx, dy) || 1;
        for (const e of [-1, 0, 1]) {
          const w = p[2] * e * 1.6;
          const s = p[0] - (dy / distance) * w;
          const y = p[1] + (dx / distance) * w;
          liste.push(o[0] + d[0] * s + n[0] * 0.008, o[1] + y, o[2] + d[1] * s + n[1] * 0.008);
          liste2.push(e, p[2]);
        }

        if (i) {
          const k = n0 + (i - 1) * 3;
          for (const j of [0, 1]) {
            liste3.push(k + j, k + j + 1, k + j + 3, k + j + 1, k + j + 4, k + j + 3);
          }
        }
      });
    }

    const geometrie = new THREE.BufferGeometry();
    geometrie.setAttribute('position', new THREE.Float32BufferAttribute(liste, 3));
    geometrie.setAttribute('uv', new THREE.Float32BufferAttribute(liste2, 2));
    geometrie.setIndex(liste3);
    const N = `vec3(${n[0].toFixed(3)},0.,${n[1].toFixed(3)})`;
    const mat = litMaterial({
      name: 'fente',
      side: THREE.DoubleSide,
      uniforms: { tNoise: TX.noise },
      vert: `
in vec3 position;
in vec2 uv;
out vec3 vP;
out vec2 vU;
void main() {
  vP = position;
  vU = uv;
  gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.);
}
`,
      frag: /* glsl */ `
in vec3 vP;
in vec2 vU;
uniform sampler2D tNoise;
void main() {
  vec2 q = vec2(vP.x+vP.z, vP.y);
  vec4 n = texture(tNoise, q*2.3), m = texture(tNoise, q*7.1);
  float b = abs(vU.x)*1.6+(n.x-.5)*1.1+(m.y-.5)*.9;
  if (b>1.36)discard;
  float k = smoothstep(.48, 1.10, b);
  Surf s;
  s.P = vP;
  s.Ng = ${N};
  s.N = normalize(s.Ng+vec3(sign(vU.x)*(1.-k)*-.5, (m.x-.5)*.6, sign(vU.x)*(1.-k)*.5));
  s.V = normalize(cameraPosition-vP);
  s.alb = mix(vec3(.010, .008, .006), vec3(.50, .45, .35)*(.7+.5*m.x), k);
  s.rough = .98;
  s.f0 = .02;
  s.metal = 0.;
  s.ao = mix(.03, .8, k);
  s.trans = 0.;
  s.emis = vec3(0.);
  vec4 c = shade(s);
  c.rgb = applyFog(c.rgb, vP);
  oCol = c;
}
`,
    });
    const m = (this.m = new THREE.Mesh(geometrie, mat));
    m.matrixAutoUpdate = false;
    m.matrixWorldAutoUpdate = false;
    geometrie.computeBoundingSphere();
    m.ws = geometrie.boundingSphere;
    monde.rendu.add(m, {});
    this.monde = monde;
  }

  ote() {
    this.monde.rendu.remove(this.m);
    this.m.geometry.dispose();
  }
}

/**
 * La matière des tas et des lits : sable, chaux, mortier. a, b : les deux couleurs ; part de b 0..1
 * ; mele : à quel point tout est mêlé ; mouille : rugosité.
 */
export const matPate = (
  { a = [0.44, 0.34, 0.21], b = [0.84, 0.81, 0.74], part = 0, mele = 1, mouille = 0.9 } = {},
  u = {
    uA: { value: new THREE.Vector3(...a) },
    uB: { value: new THREE.Vector3(...b) },
    uM: { value: new THREE.Vector3(part, mele, mouille) },
  },
) =>
  litMaterial({
    name: 'tas',
    side: THREE.DoubleSide,
    uniforms: { tNoise: TX.noise, ...u },
    vert: `
in vec3 position, normal;
out vec3 vP, vN;
void main() {
  vec4 w = modelMatrix*vec4(position, 1.);
  vP = w.xyz;
  mat3 R = mat3(modelMatrix);
  vN = vec3(dot(R[0], R[0]), dot(R[1], R[1]), dot(R[2], R[2]));
  vN = R*(normal/vN);
  gl_Position = projectionMatrix*viewMatrix*w;
}
`,
    depthFrag: 'in vec3 vP;void main(){oCol=vec4(1.);}',
    frag: /* glsl */ `
in vec3 vP, vN;
uniform sampler2D tNoise;
uniform vec3 uA, uB, uM;
void main() {
  vec4 n = texture(tNoise, vP.xz*1.9), m = texture(tNoise, vP.xz*9.);
  float s = smoothstep(.36, .64, n.x+(uM.x-.5)*1.5);
  vec3 c = mix(mix(uA, uB, s), mix(uA, uB, uM.x), uM.y);
  c *= .80+.42*m.x*n.y+.10*m.z;
  Surf q;
  q.P = vP;
  q.Ng = normalize(vN);
  q.N = normalize(q.Ng+vec3(m.x-.5, 0., m.y-.5)*.55);
  q.V = normalize(cameraPosition-vP);
  q.alb = c;
  q.rough = uM.z;
  q.f0 = .03;
  q.metal = 0.;
  q.ao = 1.;
  q.trans = 0.;
  q.emis = vec3(0.);
  vec4 o = shade(q);
  o.rgb = applyFog(o.rgb, vP);
  oCol = o;
}
`,
  });
/**
 * Un tas ou un lit de matière souple : sable, chaux, mortier. rx, rz : demi-tailles ; h : hauteur ;
 * carre : bords d'auge.
 */
export class Tas {
  constructor(
    monde,
    {
      rx = 0.5,
      rz = 0.5,
      h = 0.3,
      a = [0.42, 0.33, 0.21],
      b = [0.8, 0.77, 0.69],
      part = 0,
      mele = 1,
      carre = 0,
      seed = 1,
    } = {},
  ) {
    const nombre = 26;
    const m = 8;
    const liste = [];
    const liste2 = [];
    const liste3 = [];
    const liste4 = [];
    const al = (x, z) =>
      0.5 +
      0.5 * sin(x * 7.3 + seed * 2.1) * cos(z * 6.1 + seed) +
      0.25 * sin(x * 17 + z * 13 + seed);
    const y = (r, x, z) =>
      carre
        ? (1 - r ** 6) * (0.82 + 0.18 * al(x, z))
        : Math.pow(max(0, 1 - r), 0.78) * (0.82 + 0.26 * al(x * 0.7, z * 0.7));
    for (let j = 0; j <= m; j++) {
      for (let i = 0; i <= nombre; i++) {
        const t = (i / nombre) * 2 * PI;
        const r = j / m;
        let cosinus = cos(t);
        let sinus = sin(t);
        if (carre) {
          const q = 1 / max(abs(cosinus), abs(sinus));
          cosinus *= lerp(1, q, 0.94);
          sinus *= lerp(1, q, 0.94);
        } else {
          const q = 1 + 0.1 * sin(t * 3 + seed) + 0.05 * sin(t * 5 + seed * 2);
          cosinus *= q;
          sinus *= q;
        }

        liste.push(cosinus * r, y(r, cosinus * r, sinus * r), sinus * r);
      }
    }

    for (let j = 0; j < m; j++) {
      for (let i = 0; i < nombre; i++) {
        const a = j * (nombre + 1) + i;
        liste3.push(a, a + 1, a + nombre + 1, a + 1, a + nombre + 2, a + nombre + 1);
      }
    }

    const geometrie = new THREE.BufferGeometry();
    geometrie.setAttribute('position', new THREE.Float32BufferAttribute(liste, 3));
    geometrie.setIndex(liste3);
    geometrie.computeVertexNormals();
    geometrie.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);
    this.u = {
      uA: { value: new THREE.Vector3(...a) },
      uB: { value: new THREE.Vector3(...b) },
      uM: { value: new THREE.Vector3(part, mele, 0.9) },
    };
    const mat = matPate({}, this.u);
    const o = (this.m = new THREE.Mesh(geometrie, mat));
    o.matrixAutoUpdate = false;
    o.matrixWorldAutoUpdate = false;
    o.ws = new THREE.Sphere(new THREE.Vector3(), max(rx, rz) * 1.3);
    monde.rendu.add(o, { shadow: [0] });
    this.monde = monde;
    this.d = [rx, h, rz];
    this.k = 1;
    this.x = this.y = this.z = this.a = 0;
  }

  pose(x, y, z, a = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.a = a;
    return this.haut(this.k);
  }

  /** k : hauteur, l : largeur, par rapport au tas plein. */
  haut(k, l = 1) {
    this.k = k;
    euler.set(0, this.a, 0, 'YXZ');
    this.m.visible = k > 0.001;
    this.m.matrixWorld.compose(
      vecteur2.set(this.x, this.y, this.z),
      quaternion.setFromEuler(euler),
      vecteur3.set(this.d[0] * l, this.d[1] * max(0.001, k), this.d[2] * l),
    );
    this.m.ws.center.set(this.x, this.y, this.z);
    return this;
  }

  /** part de chaux 0..1, et point auquel tout est mêlé. */
  mele(part, k, mouille = null) {
    const value = this.u.uM.value;
    value.x = part;
    value.y = k;
    if (mouille != null) {
      value.z = mouille;
    }

    return this;
  }

  montre(b) {
    this.m.visible = b;
    return this;
  }

  ote() {
    this.monde.rendu.remove(this.m);
    this.m.geometry.dispose();
    this.mort = true;
  }
}
const vecteur3 = new THREE.Vector3();
/** Échelle appuyée : pied et point d'appui du haut, en repère du monde. */
export class Echelle {
  constructor(monde, bas, haut) {
    const d = [haut[0] - bas[0], haut[1] - bas[1], haut[2] - bas[2]];
    const distance = hypot(d[0], d[2]) || 0.01;
    const L = hypot(distance, d[1]);
    this.bas = bas;
    this.haut = haut;
    this.dir = [d[0] / distance, d[2] / distance];
    this.L = L;
    const m = (this.m = new THREE.Mesh(ladderGeo(L + 1.0, 0.46).geo, freeCraft()));
    m.matrixAutoUpdate = false;
    m.matrixWorldAutoUpdate = false;
    euler.set(atan2(distance, d[1]), atan2(d[0], d[2]), 0, 'YXZ');
    m.matrixWorld.compose(vecteur2.set(...bas), quaternion.setFromEuler(euler), vecteur);
    m.ws = new THREE.Sphere(
      new THREE.Vector3((bas[0] + haut[0]) / 2, (bas[1] + haut[1]) / 2, (bas[2] + haut[2]) / 2),
      L / 2 + 1.2,
    );
    monde.rendu.add(m, { shadow: [0, 1] });
    this.monde = monde;
  }

  get x() {
    return this.bas[0];
  }

  get y() {
    return this.bas[1];
  }

  get z() {
    return this.bas[2];
  }

  /** Point de l'échelle à une hauteur donnée. */
  au(y) {
    const t = (y - this.bas[1]) / (this.haut[1] - this.bas[1]);
    return [lerp(this.bas[0], this.haut[0], t), y, lerp(this.bas[2], this.haut[2], t)];
  }

  montre(b) {
    this.m.visible = b;
    return this;
  }

  ote() {
    this.monde.rendu.remove(this.m);
    this.m.geometry.dispose();
    this.mort = true;
  }
}

/** Rampe de terre battue et de planches entre deux niveaux : on y marche, et la foule aussi. */
export class Rampe {
  constructor(monde, { x0, x1, z0, z1, y0 = GND, y1 = 0 }) {
    this.r = { x0, x1, z0, z1, y0, y1 };
    const L = x1 - x0;
    const W = z1 - z0;
    const zm = (z0 + z1) / 2;
    const H = y1 - y0;
    const nombre = Math.round(W / 0.3);
    this.geo = fab(977, (macon) => {
      macon.stone(0.1, WM.EARTH);
      const t = 0.35;
      macon.quad(0, 0, W / 2, L, H, W / 2, L, H, -W / 2, 0, 0, -W / 2, -H / L, 1, 0, 0);
      for (const s of [-1, 1]) {
        macon.quad(
          0,
          0,
          (s * W) / 2,
          L,
          H,
          (s * W) / 2,
          L + 0.02,
          -0.05,
          s * (W / 2 + t),
          0,
          -0.05,
          s * (W / 2 + 0.02),
          0,
          0.5,
          s,
          0,
        );
      }

      for (let i = 0; i < nombre; i++) {
        const z = -W / 2 + 0.16 + (i * (W - 0.32)) / (nombre - 1);
        const u = ((i * 7) % 5) * 0.02;
        beam(macon, [-0.1 + u, 0.035 - 0.02, z], [L - 0.03 + u * 0.5, H + 0.022, z], 0.27, 0.05, 1);
      }

      for (let i = 1; i < 7; i++) {
        const u = i / 7;
        beam(
          macon,
          [L * u, H * u + 0.055, -W / 2 + 0.1],
          [L * u, H * u + 0.055, W / 2 - 0.1],
          0.06,
          0.045,
          1,
        );
      }
    }).geo;
    const m = (this.m = new THREE.Mesh(this.geo, freeCraft()));
    m.matrixAutoUpdate = false;
    m.matrixWorldAutoUpdate = false;
    m.matrixWorld.makeTranslation(x0, y0, zm);
    m.ws = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, y0, zm), L);
    monde.rendu.add(m, { shadow: [0] });
    this.monde = monde;
    monde.habitants.rampes.push(this.r);
  }

  ote() {
    this.monde.rendu.remove(this.m);
    this.geo.dispose();
    const rampes = this.monde.habitants.rampes;
    const i = rampes.indexOf(this.r);
    if (i >= 0) {
      rampes.splice(i, 1);
    }

    this.mort = true;
  }
}
/**
 * Marque gravée au ciseau dans une face : L = lignes [[u, v]…] en mètres, dans un plan (origine,
 * direction, normale, haut).
 */
export class Marque {
  constructor(monde, L, o, d, liste, largeur = 0.012, hauteur = null, craie = false) {
    const liste2 = [];
    const liste3 = [];
    const liste4 = [];
    const H = hauteur || [0, 1, 0];
    for (const l of L) {
      for (let i = 0; i < l.length - 1; i++) {
        const a = l[i];
        const c = l[i + 1];
        const dx = c[0] - a[0];
        const dy = c[1] - a[1];
        const distance = hypot(dx, dy) || 1;
        const ux = dx / distance;
        const uy = dy / distance;
        const k = liste2.length / 3;
        for (const [t, e] of [[-0.4, -1], [-0.4, 1], [1, -1], [1, 1]]) {
          const u =
            (t < 0 ? a[0] - ux * largeur * 0.4 : c[0] + ux * largeur * 0.4) - uy * largeur * e;
          const v =
            (t < 0 ? a[1] - uy * largeur * 0.4 : c[1] + uy * largeur * 0.4) + ux * largeur * e;
          liste2.push(
            o[0] + d[0] * u + H[0] * v + liste[0] * 0.003,
            o[1] + d[1] * u + H[1] * v + liste[1] * 0.003,
            o[2] + d[2] * u + H[2] * v + liste[2] * 0.003,
          );
          liste3.push(e, (ux + uy) * e);
        }

        liste4.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      }
    }

    const geometrie = new THREE.BufferGeometry();
    geometrie.setAttribute('position', new THREE.Float32BufferAttribute(liste2, 3));
    geometrie.setAttribute('uv', new THREE.Float32BufferAttribute(liste3, 2));
    geometrie.setIndex(liste4);
    const N = `vec3(${liste.map((v) => v.toFixed(3)).join(',')})`;
    const mat = litMaterial({
      name: 'marque',
      side: THREE.DoubleSide,
      uniforms: { tNoise: TX.noise, uO: (this.o = { value: new THREE.Vector3() }) },
      vert: `
in vec3 position;
in vec2 uv;
uniform vec3 uO;
out vec3 vP;
out vec2 vU;
void main() {
  vP = position+uO;
  vU = uv;
  gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.);
}
`,
      frag: /* glsl */ `
in vec3 vP;
in vec2 vU;
uniform vec3 uO;
uniform sampler2D tNoise;
void main() {
  vec4 m = texture(tNoise, (vP.xy-uO.xy+vP.zx-uO.zx)*6.1);
  float b = abs(vU.x)+(m.x-.5)*.5;
  if (b>.98)discard;
  float k = smoothstep(.15, .85, b);
  Surf s;
  s.P = vP;
  s.Ng = ${N};
  s.N = normalize(s.Ng+vec3(m.y-.5, vU.x*(1.-k)*.9, m.x-.5)*.6);
  s.V = normalize(cameraPosition-vP);
  ${craie ? 'if(m.y<.22+.5*abs(vU.x)*abs(vU.x))discard;s.N=s.Ng;s.alb=' + (craie === 'noir' ? 'vec3(.022,.020,.019)' : 'vec3(.93,.92,.87)') + ';' : 's.alb=mix(vec3(.13,.105,.075),vec3(.52,.46,.36),k*k)*(.8+.4*m.y);'}s.rough = .95;
  s.f0 = .02;
  s.metal = 0.;
  s.ao = ${craie ? '1.' : 'mix(.35,1.,k)'};
  s.trans = 0.;
  s.emis = vec3(0.);
  vec4 c = shade(s);
  c.rgb = applyFog(c.rgb, vP);
  oCol = c;
}
`,
    });
    const m = (this.m = new THREE.Mesh(geometrie, mat));
    m.matrixAutoUpdate = false;
    m.matrixWorldAutoUpdate = false;
    geometrie.computeBoundingSphere();
    m.ws = geometrie.boundingSphere;
    monde.rendu.add(m, {});
    this.monde = monde;
  }

  /** La marque suit la pierre qui bouge. */
  decale(x, y, z) {
    this.o.value.set(x, y, z);
    return this;
  }

  montre(b) {
    this.m.visible = b;
    return this;
  }

  ote() {
    this.monde.rendu.remove(this.m);
    this.m.geometry.dispose();
    this.mort = true;
  }
}
/**
 * Lignes tendues dans l'air : l'ouvrage tel que le maître l'imagine. L = lignes [[x, y, z]…] ;
 * jusqua(k) les fait monter.
 */
export class Epure {
  constructor(monde, L, r = 0.065) {
    const liste = [];
    const liste2 = [];
    const liste3 = [];
    const nombre = 5;
    let hi = 0;
    for (const l of L) {
      const k0 = liste.length / 3;
      l.forEach((p, i) => {
        hi = max(hi, p[1]);
        const a = l[max(0, i - 1)];
        const c = l[min(l.length - 1, i + 1)];
        const d = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        const distance = hypot(...d) || 1;
        const u = d.map((v) => v / distance);
        const e = abs(u[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
        let s = [u[1] * e[2] - u[2] * e[1], u[2] * e[0] - u[0] * e[2], u[0] * e[1] - u[1] * e[0]];
        const sl = hypot(...s);
        s = s.map((v) => v / sl);
        const t = [u[1] * s[2] - u[2] * s[1], u[2] * s[0] - u[0] * s[2], u[0] * s[1] - u[1] * s[0]];
        for (let j = 0; j < nombre; j++) {
          const w = (j / nombre) * 2 * PI;
          const m = [0, 1, 2].map((k) => s[k] * cos(w) + t[k] * sin(w));
          liste.push(p[0] + m[0] * r, p[1] + m[1] * r, p[2] + m[2] * r);
        }

        if (i) {
          for (let j = 0; j < nombre; j++) {
            const A = k0 + (i - 1) * nombre + j;
            const B = k0 + (i - 1) * nombre + ((j + 1) % nombre);
            liste3.push(A, B, A + nombre, B, B + nombre, A + nombre);
          }
        }
      });
    }

    const geometrie = new THREE.BufferGeometry();
    geometrie.setAttribute('position', new THREE.Float32BufferAttribute(liste, 3));
    geometrie.setIndex(liste3);
    this.u = { uK: { value: 0 }, uF: { value: 1 }, uF1: { value: 15 } };
    this.hi = hi;
    const mat = litMaterial({
      name: 'epure',
      side: THREE.DoubleSide,
      uniforms: { tNoise: TX.noise, ...this.u },
      vert: `
in vec3 position;
out vec3 vP;
void main() {
  vP = position;
  gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.);
}
`,
      frag: /* glsl */ `
in vec3 vP;
uniform sampler2D tNoise;
uniform float uK, uF, uF1;
void main() {
  float n = texture(tNoise, vP.zy*.7+vP.x).x;
  if (vP.y>uK||uF<.999&&hash12(gl_FragCoord.xy)>uF)discard;
  float b = smoothstep(1.4, 0., uK-vP.y);
  vec3 c = mix(vec3(1., .70, .25)*(.8+.5*n), vec3(1.5, 1.2, .7), b);
  oCol = vec4(c*uF1, 0.);
}
`,
    });
    const m = (this.m = new THREE.Mesh(geometrie, mat));
    m.matrixAutoUpdate = false;
    m.matrixWorldAutoUpdate = false;
    geometrie.computeBoundingSphere();
    m.ws = geometrie.boundingSphere;
    monde.rendu.add(m, {});
    this.monde = monde;
    this.jusqua(0);
  }

  /** Hauteur atteinte, de 0 à 1 ; f : force du trait. */
  jusqua(k, f = 1) {
    this.u.uK.value = k * (this.hi + 0.3);
    this.u.uF.value = f;
    this.m.visible = k > 0 && f > 0.01;
    return this;
  }

  ote() {
    this.monde.rendu.remove(this.m);
    this.m.geometry.dispose();
    this.mort = true;
  }
}
/**
 * Tache d'eau sur une pierre : elle gagne, ou elle se retire. d : demi-tailles de la face du
 * dessus.
 */
export class Mouille {
  constructor(
    monde,
    x,
    y,
    z,
    a,
    d = [0.45, 0.28],
    h = 0.4,
    ton = [0.34, 0.265, 0.16],
    bas = false,
  ) {
    const liste = [];
    const liste2 = [];
    const liste3 = [];
    const q = (p, n) => {
      const k = liste.length / 3;
      for (const v of p) {
        liste.push(...v);
        liste2.push(...n);
      }

      liste3.push(k, k + 1, k + 2, k, k + 2, k + 3);
    };

    const [w, t] = d;
    const e = bas ? 0.016 : 0.004;
    q([[-w, h + e, t], [w, h + e, t], [w, h + e, -t], [-w, h + e, -t]], [0, 1, 0]);
    q([[-w, 0, t + e], [w, 0, t + e], [w, h, t + e], [-w, h, t + e]], [0, 0, 1]);
    const geometrie = new THREE.BufferGeometry();
    geometrie.setAttribute('position', new THREE.Float32BufferAttribute(liste, 3));
    geometrie.setAttribute('normal', new THREE.Float32BufferAttribute(liste2, 3));
    geometrie.setIndex(liste3);
    this.u = { uK: { value: 0 }, uT: { value: new THREE.Vector3(...ton) }, uB: { value: 0.55 } };
    const mat = litMaterial({
      name: 'mouille',
      uniforms: { tNoise: TX.noise, ...this.u },
      vert: `
in vec3 position, normal;
out vec3 vP, vN, vL;
void main() {
  vL = position;
  vec4 w = modelMatrix*vec4(position, 1.);
  vP = w.xyz;
  vN = mat3(modelMatrix)*normal;
  gl_Position = projectionMatrix*viewMatrix*w;
}
`,
      frag: /* glsl */ `
in vec3 vP, vN, vL;
uniform sampler2D tNoise;
uniform float uK, uB;
uniform vec3 uT;
void main() {
  vec2 q = vL.xz+vec2(0., -vL.y);
  vec4 n = texture(tNoise, q*1.7+.3), m = texture(tNoise, q*6.);
  vec4 t = grain(PIERRE, q*1.1);
  float r = ${bas ? 'vL.y*1.15+.10' : `length(vL.xz*vec2(1.,1.25))+max(0.,${h.toFixed(3)}-vL.y)*(1.05-.5*n.y)*step(.1,abs(vN.z)+abs(vN.x)-vN.y)`};
  r += (n.x-.5)*.26+(m.x-.5)*.05;
  if (r>uK)discard;
  Surf s;
  s.P = vP;
  s.Ng = normalize(vN);
  s.N = normalize(s.Ng+vec3(m.x-.5, 0., m.y-.5)*.12);
  s.V = normalize(cameraPosition-vP);
  s.alb = uT*(.75+.5*t.w);
  s.rough = uB;
  s.f0 = .035;
  s.metal = 0.;
  s.ao = 1.;
  s.trans = 0.;
  s.emis = vec3(0.);
  vec4 c = shade(s);
  c.rgb = applyFog(c.rgb, vP);
  oCol = c;
}
`,
    });
    const m = (this.m = new THREE.Mesh(geometrie, mat));
    m.matrixAutoUpdate = false;
    m.matrixWorldAutoUpdate = false;
    m.matrixWorld.makeRotationY(a).setPosition(x, y, z);
    m.ws = new THREE.Sphere(new THREE.Vector3(x, y, z), 1);
    monde.rendu.add(m, {});
    this.monde = monde;
    this.jusqua(0);
  }

  jusqua(k) {
    this.u.uK.value = k;
    this.m.visible = k > 0.01;
    return this;
  }

  brille(b) {
    this.u.uB.value = b;
    return this;
  }

  ote() {
    this.monde.rendu.remove(this.m);
    this.m.geometry.dispose();
    this.mort = true;
  }
}
/**
 * Pierre qui s'écaille : la peau du mur est partie par plaques. liste : centre ; d : sens de la
 * largeur ; n : vers dehors ; noir : un trou.
 */
export class Ecaille {
  constructor(monde, liste, d, n, w, h, { noir = 0, seed = 0 } = {}) {
    const liste2 = [];
    const liste3 = [];
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      liste2.push(
        liste[0] + d[0] * u * w + n[0] * 0.006,
        liste[1] + v * h,
        liste[2] + d[1] * u * w + n[1] * 0.006,
      );
      liste3.push(u, v);
    }

    const geometrie = new THREE.BufferGeometry();
    geometrie.setAttribute('position', new THREE.Float32BufferAttribute(liste2, 3));
    geometrie.setAttribute('uv', new THREE.Float32BufferAttribute(liste3, 2));
    geometrie.setIndex([0, 1, 2, 0, 2, 3]);
    this.u = { uK: { value: 1 } };
    const mat = litMaterial({
      name: 'ecaille' + (noir ? 'N' : '') + liste.join() + w + h,
      side: THREE.DoubleSide,
      uniforms: { tNoise: TX.noise, uS: { value: seed }, ...this.u },
      vert: `
in vec3 position;
in vec2 uv;
out vec3 vP;
out vec2 vU;
void main() {
  vP = position;
  vU = uv;
  gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.);
}
`,
      frag: /* glsl */ `
in vec3 vP;
in vec2 vU;
uniform sampler2D tNoise;
uniform float uK, uS;
float ha(vec2 q) {
  vec2 e = (q-vec2(${(liste[0] + liste[2]).toFixed(3)}, ${liste[1].toFixed(3)}))/vec2(${w.toFixed(3)}, ${h.toFixed(3)});
  float r = max(abs(e.x), abs(e.y));
  return textureLod(tNoise, q*.42+uS, 3.).x*.86+textureLod(tNoise, q*1.3-uS, 3.).y*.20+texture(tNoise, q*5.).x*.045+(1.-r*r)*.44-.44-(1.-uK)*.5;
}
float te(vec2 q) {
  float l = ha(q)*7., s = fract(l);
  return (floor(l)+smoothstep(.0, .16, s)*.8+s*.2)/7.;
}
void main() {
  vec2 q = vec2(vP.x+vP.z, vP.y);
  float e = max(abs(vU.x), abs(vU.y));
  ${noir ? 'if(e>.97)discard;float b=smoothstep(.97,.80,e);vec3 al=vec3(.030,.024,.018);float ao=.12;vec3 gr=vec3(0.);' : 'float m=ha(q);if(m<.20)discard;float b=smoothstep(.20,.25,m),l=texture(tNoise,q*vec2(3.,9.)).x,g=grain(PIERRE,q*1.3).w;vec2 E=vec2(.007,0.);vec3 gr=vec3(te(q+E)-te(q-E),te(q+E.yx)-te(q-E.yx),0.)*6.;float k=fract(m*7.),om=smoothstep(.17,.23,ha(q+vec2(0.,.022)));vec3 al=mix(vec3(.50,.37,.20),vec3(.70,.56,.34),l*.6+g*.4)*(.72+.38*g)*mix(.55,1.,smoothstep(0.,.18,k));float ao=mix(.40,1.,b)*mix(.62,1.,smoothstep(0.,.25,k))*mix(.30,1.,om);'}Surf s;
  s.P = vP;
  s.Ng = vec3(${n[0].toFixed(3)}, 0., ${n[1].toFixed(3)});
  s.N = normalize(s.Ng+vec3(gr.x*${d[0].toFixed(3)}, gr.y, gr.x*${d[1].toFixed(3)})*.6);
  s.V = normalize(cameraPosition-vP);
  s.alb = al;
  s.rough = .97;
  s.f0 = .02;
  s.metal = 0.;
  s.ao = ao;
  s.trans = 0.;
  s.emis = vec3(0.);
  vec4 c = shade(s);
  c.rgb = applyFog(c.rgb, vP);
  oCol = c;
}
`,
    });
    const m = (this.m = new THREE.Mesh(geometrie, mat));
    m.matrixAutoUpdate = false;
    m.matrixWorldAutoUpdate = false;
    geometrie.computeBoundingSphere();
    m.ws = geometrie.boundingSphere;
    monde.rendu.add(m, {});
    this.monde = monde;
  }

  montre(b) {
    this.m.visible = b;
    return this;
  }

  ote() {
    this.monde.rendu.remove(this.m);
    this.m.geometry.dispose();
    this.mort = true;
  }
}
/** Fer de forge : une barre dont le bout chauffe. t : de 0 (froid) à 1 (blanc). */
export class FerChaud {
  constructor(M) {
    this.c = new Chose(
      M,
      'ferBrut',
      litMaterial({
        name: 'fer',
        uniforms: { tNoise: TX.noise, ...(this.u = { uT: { value: 0 } }) },
        vert: `
in vec3 position;
in vec4 normal;
out vec3 vP, vN, vL;
void main() {
  vL = position;
  vec4 w = modelMatrix*vec4(position, 1.);
  vP = w.xyz;
  vN = mat3(modelMatrix)*normal.xyz;
  gl_Position = projectionMatrix*viewMatrix*w;
}
`,
        depthFrag: 'in vec3 vP;void main(){oCol=vec4(1.);}',
        frag: /* glsl */ `
in vec3 vP, vN, vL;
uniform sampler2D tNoise;
uniform float uT;
void main() {
  vec4 n = texture(tNoise, vL.zy*9.+vL.x*5.);
  float t = uT*smoothstep(.02, -.20, vL.z)+(n.x-.5)*.05*uT;
  vec3 e = t<.35?vec3(.10, .0, .0)*smoothstep(.2, .35, t):t<.62?mix(vec3(.10, .0, .0), vec3(2.1, .16, .03), (t-.35)/.27):t<.82?mix(vec3(2.1, .16, .03), vec3(6., 1.7, .18), (t-.62)/.20):mix(vec3(6., 1.7, .18), vec3(12., 9.4, 5.6), sat((t-.82)/.18));
  Surf s;
  s.P = vP;
  s.Ng = normalize(vN);
  s.N = s.Ng;
  s.V = normalize(cameraPosition-vP);
  s.alb = vec3(.13, .12, .115)*(.7+.6*n.y);
  s.rough = .6;
  s.f0 = .2;
  s.metal = .4;
  s.ao = 1.;
  s.trans = 0.;
  s.emis = e;
  vec4 c = shade(s);
  c.rgb = applyFog(c.rgb, vP);
  oCol = c;
}
`,
      }),
    );
    this.c.tenue = TENUES.fer;
    this.t = 0;
  }

  chauffe(t) {
    this.t = t;
    this.u.uT.value = t;
    return this;
  }

  pose(...a) {
    this.c.pose(...a);
    return this;
  }

  montre(macon) {
    this.c.montre(macon);
    return this;
  }

  ote() {
    this.c.ote();
    this.mort = true;
  }
}

/** Char à bœufs à l'arrêt, attelé et chargé. an : son cap. */
export function char(Q, x, z, an, charge = 'cartPierre') {
  const monde = Q.monde;
  const hauteurSol = monde.habitants.ground(x, z);
  const sx = cos(an);
  const sz = -sin(an);
  const bx = x + sin(an) * 3.5;
  const bz = z + cos(an) * 3.5;
  for (const t of ['cart', charge]) {
    if (t) {
      Q.chose(t).pose(x, hauteurSol, z, an - PI / 2);
    }
  }

  for (const s of [-1, 1]) {
    Q.chose('cartWheel').pose(
      x + sx * s * 0.74,
      hauteurSol + 0.76,
      z + sz * s * 0.74,
      an - PI / 2,
      0,
      0.3 * s,
    );
  }

  let n = 7;
  const alea = () => (n = (n * 16807) % 2147483647) / 2147483647;
  for (const s of [-1, 1]) {
    const X = bx + sx * s * 0.43;
    const Z = bz + sz * s * 0.43;
    Q.personnages['boeuf' + s] = {
      p: {
        ...beastLook('boeuf', alea),
        fade: 1,
        ft: 1,
        rate: 0.9 + alea() * 0.2,
        clip: 'boeuf:attente',
        ph: alea(),
        t1: alea(),
        x: X,
        y: monde.habitants.ground(X, Z),
        z: Z,
        a: an,
        corps: 0.95,
      },
      tic() {},
      id: 'boeuf',
    };
  }

  monde.habitants.perso = Object.values(Q.personnages);
}

/** Soufflet de forge : S.ouvre(angle) écarte ses deux ais. Le bec va vers −x, le manche vers +x. */
export class Soufflet {
  constructor(recit, x, y, z, a) {
    Object.assign(this, { x, y, z, a });
    this.b = recit.chose('souffletB').pose(x, y, z, a);
    this.h = recit.chose('souffletH');
    this.c = recit.chose('souffletC');
    this.q = quat(0, a, 0);
    this.e = new THREE.Vector3(1, 1, 1);
    this.ouvre(0.38);
  }

  ouvre(k) {
    this.k = k;
    this.h.pose(this.x, this.y + 0.03, this.z, this.a, 0, k);
    this.e.y = Math.tan(k) * 0.97;
    this.c.oriente(this.x, this.y + 0.028, this.z, this.q, this.e);
    return this;
  }

  /** Bout du manche, en repère du monde. */
  bout(l = 0.9) {
    const c = cos(this.k) * l;
    return [this.x + cos(this.a) * c, this.y + 0.045 + sin(this.k) * l, this.z - sin(this.a) * c];
  }
}

/** Gerbe d'étincelles : jaillit à chaque coup sur le fer rouge. */
export class Etincelles {
  constructor(recit, nombre = 54) {
    const liste = [];
    const liste2 = [];
    const liste3 = [];
    let s = 11;
    const alea = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < nombre; i++) {
      const angle = alea() * 2 * PI;
      const e = -0.1 + alea() * 1.25;
      const v = 0.9 + 3.2 * alea() * alea();
      const l = 0.16 + 0.5 * alea() * alea();
      const k = liste.length / 3;
      for (const [x, y] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) {
        liste.push(x, y, l);
        liste2.push(cos(angle) * cos(e) * v, sin(e) * v + 0.3, sin(angle) * cos(e) * v);
      }

      liste3.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }

    const geometrie = new THREE.BufferGeometry();
    geometrie.setAttribute('position', new THREE.Float32BufferAttribute(liste, 3));
    geometrie.setAttribute('normal', new THREE.Float32BufferAttribute(liste2, 3));
    geometrie.setIndex(liste3);
    this.u = { uT: { value: 9 }, uO: { value: new THREE.Vector3() } };
    const m = (this.m = new THREE.Mesh(
      geometrie,
      litMaterial({
        name: 'etincelles',
        side: THREE.DoubleSide,
        uniforms: this.u,
        vert: `
in vec3 position, normal;
uniform float uT;
uniform vec3 uO, cameraPosition;
out float vK;
void main() {
  float k = uT/position.z;
  vK = k;
  vec3 v = normal+vec3(0., -6.*uT, 0.), p = uO+normal*uT+vec3(0., -3.*uT*uT, 0.), w = normalize(v), s = normalize(cross(w, cameraPosition-p));
  p += s*position.x*.0032*(1.-.6*k)+w*position.y*(.012+.016*length(v));
  if (k>1.)p = vec3(0., -99., 0.);
  gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
}
`,
        frag: 'in float vK;void main(){oCol=vec4(mix(vec3(14.,8.,2.8),vec3(5.,.9,.10),vK),0.);}',
      }),
    ));
    m.matrixAutoUpdate = false;
    m.matrixWorldAutoUpdate = false;
    m.ws = new THREE.Sphere(new THREE.Vector3(), 3);
    m.visible = false;
    recit.monde.rendu.add(m, {});
    this.monde = recit.monde;
    this.stop = recit.chaque((dt) => {
      if (m.visible) {
        this.u.uT.value += dt;
        if (this.u.uT.value > 0.75) {
          m.visible = false;
        }
      }
    });
    recit.suit(this);
  }

  jaillit(x, y, z) {
    this.u.uO.value.set(x, y, z);
    this.u.uT.value = 0;
    this.m.ws.center.set(x, y, z);
    this.m.visible = true;
  }

  ote() {
    this.stop();
    this.monde.rendu.remove(this.m);
    this.m.geometry.dispose();
    this.mort = true;
  }
}
