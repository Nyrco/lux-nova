// La ville et le village : maisons, chaumières, clôtures, pont, moulin, et l'échoppe du
// taillandier.

import * as THREE from 'three';
import { Mason, frame, MAT, resserre } from '../arch/builder.js';
import { Arch, archRing, profSmall, profArcade, stringCourse } from '../arch/shapes.js';
import { beam } from '../arch/roof.js';
import { instancedCraft } from './instanced.js';
import { Semis } from './semis.js';
import { height, ROADS, GND, WATER, riverZ, riverW } from './terrain.js';
import { rng, lerp, clamp, smooth, pointAlong, polyLen, hash2 } from '../core/util.js';
const { PI, cos, sin, hypot, abs, max, min, round, atan2 } = Math;
export const TM = {
  OAK: 0,
  LEAD: 1,
  TILE: 2,
  IRON: 3,
  THATCH: 6,
  ROPE: 7,
  CLOTH: 8,
  WHITE: 9,
  DAUB: 10,
  DARK: 11,
  WIN: 12,
  STONE: 13,
  DYED: 14,
};

/** Pan de toit découpé en panneaux de moins de 4 m (portée des coordonnées de pierre). */
export function slope(b, A, B, C, E, mat, t = 1, th = 0.16) {
  const distance = hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
  const H = hypot(E[0] - A[0], E[1] - A[1], E[2] - A[2]);
  const nombre = max(1, Math.ceil(distance / 3.6));
  const m = max(1, Math.ceil(H / 3.77));
  const P = (u, v) => [0, 1, 2].map((k) => lerp(lerp(A[k], B[k], u), lerp(E[k], C[k], u), v));
  const liste = [0, 1, 2].map((k) => B[k] - A[k]);
  const ae = [0, 1, 2].map((k) => E[k] - A[k]);
  let N = [
    liste[1] * ae[2] - liste[2] * ae[1], liste[2] * ae[0] - liste[0] * ae[2],
    liste[0] * ae[1] - liste[1] * ae[0],
  ];
  const l = hypot(...N);
  N = N.map((x) => (x / l) * (N[1] < 0 ? -1 : 1));
  b.stone(t, mat);
  const rn = b.rn;
  for (let j = 0; j < m; j++) {
    for (let i = 0; i < nombre; i++) {
      const Q = [
        P(i / nombre, j / m), P((i + 1) / nombre, j / m), P((i + 1) / nombre, (j + 1) / m),
        P(i / nombre, (j + 1) / m),
      ];
      const w = distance / nombre;
      const h = H / m;
      const e = [[0, 0], [w, 0], [w, h], [0, h]];
      b.rn = rn;
      const I = Q.map((p, rang) =>
        b.v(
          p[0] + N[0] * th,
          p[1] + N[1] * th,
          p[2] + N[2] * th,
          N[0],
          N[1],
          N[2],
          e[rang][0],
          e[rang][1],
          w - e[rang][0],
          h - e[rang][1],
        ),
      );
      b.quadI(I[0], I[1], I[2], I[3], 0);
      const J = Q.map((p, rang) =>
        b.v(p[0], p[1], p[2], -N[0], -N[1], -N[2], e[rang][0], e[rang][1], 1, 1),
      );
      if (j === 0 || i === 0 || i === nombre - 1) {
        b.quadI(J[0], J[1], J[2], J[3], 0);
      }
    }
  }

  const edge = (p, q, n) => {
    const tint = b.tint;
    b.tint = 1;
    const a = b.v(p[0], p[1], p[2], ...n, 0, 0.5, 1, 1);
    const c = b.v(q[0], q[1], q[2], ...n, 1, 0.5, 1, 1);
    const d = b.v(q[0] + N[0] * th, q[1] + N[1] * th, q[2] + N[2] * th, ...n, 1, 0.7, 1, 1);
    const e = b.v(p[0] + N[0] * th, p[1] + N[1] * th, p[2] + N[2] * th, ...n, 0, 0.7, 1, 1);
    b.quadI(a, c, d, e, 0);
    b.tint = tint;
  };

  edge(
    A,
    B,
    ae.map((x) => -x / H),
  );
  edge(
    A,
    E,
    liste.map((x) => -x / distance),
  );
  edge(
    B,
    C,
    liste.map((x) => x / distance),
  );
}

/** Modèle de loin : les bois sont peints sur le mur, sans leurs chants de quatre centimètres. */
let PLAT = false;
export const deLoin = (action) => {
  PLAT = true;
  try {
    return action();
  } finally {
    PLAT = false;
  }
};

/** Bois apparent plaqué sur un mur : trois faces suffisent. */
function stud(macon, x0, y0, x1, y1, w, z, t = 1) {
  const distance = hypot(x1 - x0, y1 - y0);
  const ux = (x1 - x0) / distance;
  const uy = (y1 - y0) / distance;
  const nx = (-uy * w) / 2;
  const ny = (ux * w) / 2;
  const d = z + 0.045;
  macon.stone(t, TM.OAK);
  const liste = [
    [x0 + nx, y0 + ny, 0, 0], [x1 + nx, y1 + ny, distance, 0], [x1 - nx, y1 - ny, distance, w],
    [x0 - nx, y0 - ny, 0, w],
  ].map((p) => macon.v(p[0], p[1], d, 0, 0, 1, min(3.9, p[2]), p[3], 1, w - p[3]));
  macon.quadI(liste[0], liste[1], liste[2], liste[3], 0);
  if (PLAT) {
    return;
  }

  for (const s of [-1, 1]) {
    const q = [
      [x0 + nx * s, y0 + ny * s, z - 0.02], [x1 + nx * s, y1 + ny * s, z - 0.02],
      [x1 + nx * s, y1 + ny * s, d], [x0 + nx * s, y0 + ny * s, d],
    ].map((p) => macon.v(p[0], p[1], p[2], nx * s, ny * s, 0, 0.5, 0.05, 1, 1));
    macon.quadI(q[0], q[1], q[2], q[3], 0);
  }
}

function wallQ(macon, x0, x1, y0, y1, z, mat, t = 1) {
  const nombre = max(1, Math.ceil((x1 - x0) / 3.8));
  macon.stone(t, mat);
  const rn = macon.rn;
  for (let i = 0; i < nombre; i++) {
    macon.rn = rn;
    const a = lerp(x0, x1, i / nombre);
    const c = lerp(x0, x1, (i + 1) / nombre);
    macon.quad(a, y0, z, c, y0, z, c, y1, z, a, y1, z, 0, 0, 1, 0);
  }
}

const opening = (macon, x, y, largeur, hauteur, z, mat) => {
  macon.stone(1, mat);
  macon.quad(
    x - largeur / 2,
    y,
    z + 0.015,
    x + largeur / 2,
    y,
    z + 0.015,
    x + largeur / 2,
    y + hauteur,
    z + 0.015,
    x - largeur / 2,
    y + hauteur,
    z + 0.015,
    0,
    0,
    1,
    0,
  );
  stud(
    macon,
    x - largeur / 2 - 0.06,
    y - 0.06,
    x - largeur / 2 - 0.06,
    y + hauteur + 0.06,
    0.12,
    z + 0.02,
  );
  stud(
    macon,
    x + largeur / 2 + 0.06,
    y - 0.06,
    x + largeur / 2 + 0.06,
    y + hauteur + 0.06,
    0.12,
    z + 0.02,
  );
  stud(
    macon,
    x - largeur / 2 - 0.14,
    y + hauteur + 0.05,
    x + largeur / 2 + 0.14,
    y + hauteur + 0.05,
    0.14,
    z + 0.025,
  );
  stud(macon, x - largeur / 2 - 0.14, y - 0.05, x + largeur / 2 + 0.14, y - 0.05, 0.12, z + 0.025);
};

/** Maison de bourg à pans de bois. Façade vers +z. */
export function house({
  w = 5.4,
  d = 8.5,
  fl = 2,
  jet = 0.38,
  gable = true,
  roof = TM.TILE,
  seed = 1,
  stone = false,
  shop = false,
}) {
  const macon = new Mason(seed);
  const hasard = rng(seed * 7 + 1);
  const h0 = 2.9;
  const h = 2.55;
  macon.o = 1;
  const lev = [];
  let y = 0;
  for (let i = 0; i < fl; i++) {
    const e = i * jet;
    lev.push({ y0: y, y1: y + (i ? h : h0), e });
    y += i ? h : h0;
  }

  const top = y;
  const eT = (fl - 1) * jet;
  const rh = (gable ? w + eT * 1.2 : d) * 0.5 * (roof === TM.THATCH ? 1.12 : 1.18);
  const sides = [
    [0, w, d / 2, 1], [PI / 2, d, w / 2, 0], [PI, w, d / 2, 0], [-PI / 2, d, w / 2, 0],
  ];
  for (const [a, L, off, front] of sides) {
    for (let i = 0; i < fl; i++) {
      const q = lev[i];
      macon.f = frame(0, 0, a);
      const ex = front ? q.e : 0;
      const z = off + ex;
      const x0 = -L / 2 - (a === PI / 2 ? q.e : 0);
      const x1 = L / 2 + (a === -PI / 2 ? q.e : 0);
      const st = stone && i === 0;
      wallQ(macon, x0, x1, q.y0, q.y1, z, st ? TM.STONE : TM.DAUB);
      if (!st) {
        wallQ(macon, x0, x1, q.y0 - 0.02, q.y0 + (i ? 0.0 : 0.45), z + 0.05, i ? TM.OAK : TM.STONE);
      }

      if (!st) {
        stud(macon, x0, q.y1 - 0.1, x1, q.y1 - 0.1, 0.2, z);
        stud(macon, x0, q.y0 + (i ? 0.1 : 0.52), x1, q.y0 + (i ? 0.1 : 0.52), 0.2, z);
        const nombre = max(2, round((x1 - x0) / (front || a === PI ? 1.15 : 1.9)));
        for (let k = 0; k <= nombre; k++) {
          stud(
            macon,
            clamp(lerp(x0, x1, k / nombre), x0 + 0.09, x1 - 0.09),
            q.y0 + 0.1,
            clamp(lerp(x0, x1, k / nombre), x0 + 0.09, x1 - 0.09),
            q.y1 - 0.1,
            0.17,
            z,
          );
        }

        if (front || a === PI) {
          const c = (x1 - x0) / nombre;
          for (const k of [0, nombre - 1]) {
            const u = x0 + k * c + 0.1;
            const v = u + c - 0.2;
            if ((i + seed) % 3 === 0) {
              stud(macon, u, q.y0 + 0.2, v, q.y1 - 0.2, 0.13, z - 0.01);
              stud(macon, u, q.y1 - 0.2, v, q.y0 + 0.2, 0.13, z - 0.012);
            } else {
              stud(macon, k ? v : u, q.y0 + 0.2, k ? u : v, q.y1 - 0.2, 0.14, z - 0.01);
            }
          }

          if (i && front) {
            stud(macon, x0, q.y0 + 1.05, x1, q.y0 + 1.05, 0.13, z - 0.005);
          }
        }
      }

      if (front) {
        if (i === 0) {
          const dx = (hasard() < 0.5 ? -1 : 1) * w * 0.27;
          opening(macon, dx, 0.02, 0.95, 1.95, z, TM.DARK);
          if (shop) {
            opening(macon, -dx * 0.9, 0.95, w * 0.42, 1.15, z, TM.WIN);
            macon.stone(1, TM.OAK);
            macon.box(
              -dx * 0.9 - w * 0.22,
              -dx * 0.9 + w * 0.22,
              0.86,
              0.94,
              z,
              z + 0.75,
              [0, 0, 0, 0, -1, 0],
            );
            slope(
              macon,
              [-dx * 0.9 - w * 0.24, 2.05, z + 0.95],
              [-dx * 0.9 + w * 0.24, 2.05, z + 0.95],
              [-dx * 0.9 + w * 0.24, 2.42, z],
              [-dx * 0.9 - w * 0.24, 2.42, z],
              TM.DYED,
              1,
              0.03,
            );
          } else {
            opening(macon, -dx * 0.9, 1.15, 0.8, 0.85, z, TM.WIN);
          }
        } else {
          const m = w > 5 ? 2 : 1;
          for (let k = 0; k < m; k++) {
            opening(
              macon,
              m === 1 ? 0 : (k ? 1 : -1) * w * 0.2,
              q.y0 + 1.12,
              0.78,
              0.92,
              z,
              TM.WIN,
            );
          }

          for (let k = 0; k < 6; k++) {
            const x = lerp(-w / 2 + 0.15, w / 2 - 0.15, k / 5);
            macon.stone(1, TM.OAK);
            macon.box(
              x - 0.08,
              x + 0.08,
              q.y0 - 0.2,
              q.y0,
              z - jet - 0.05,
              z + 0.05,
              [0, 0, 0, -1, -1, 0],
            );
          }
        }
      } else if (a === PI && i) {
        opening(macon, 0, q.y0 + 1.1, 0.7, 0.8, z, TM.WIN);
      }
    }
  }

  macon.f = frame(0, 0, 0);
  const o = 0.5;
  const zf = d / 2 + eT;
  if (gable) {
    const hw = w / 2;
    const x = hw + 0.45;
    const yb = top - (0.45 * rh) / hw;
    slope(
      macon,
      [x, yb, -d / 2 - 0.3],
      [x, yb, zf + o],
      [0, top + rh, zf + o],
      [0, top + rh, -d / 2 - 0.3],
      roof,
      1,
      roof === TM.THATCH ? 0.34 : 0.12,
    );
    slope(
      macon,
      [-x, yb, zf + o],
      [-x, yb, -d / 2 - 0.3],
      [0, top + rh, -d / 2 - 0.3],
      [0, top + rh, zf + o],
      roof,
      1,
      roof === TM.THATCH ? 0.34 : 0.12,
    );
    for (const [z, s] of [[zf, 1], [-d / 2, -1]]) {
      macon.f = frame(0, 0, s > 0 ? 0 : PI);
      const zz = abs(z);
      macon.stone(1, TM.DAUB);
      const A = macon.v(-hw, top, zz, 0, 0, 1, 0, 0, 1, 1);
      const B = macon.v(hw, top, zz, 0, 0, 1, 3, 0, 1, 1);
      const C = macon.v(0, top + rh, zz, 0, 0, 1, 1.5, 3, 1, 1);
      macon.tri(A, B, C, 0);
      if (s > 0) {
        stud(macon, 0, top, 0, top + rh - 0.2, 0.17, zz);
        stud(macon, -hw * 0.55, top + rh * 0.43, hw * 0.55, top + rh * 0.43, 0.15, zz);
        stud(macon, -hw + 0.1, top + 0.1, -0.05, top + rh - 0.1, 0.16, zz);
        stud(macon, hw - 0.1, top + 0.1, 0.05, top + rh - 0.1, 0.16, zz);
        stud(macon, -hw * 0.5, top, -hw * 0.5, top + rh * 0.45, 0.14, zz);
        stud(macon, hw * 0.5, top, hw * 0.5, top + rh * 0.45, 0.14, zz);
        opening(macon, hw * 0.24, top + 0.5, 0.5, 0.65, zz, TM.WIN);
      }
    }

    macon.f = frame(0, 0, 0);
  } else {
    const hd = (d + eT) / 2;
    const zc = eT / 2;
    const yb = top - (0.45 * rh) / hd;
    const x = w / 2 + 0.35;
    slope(
      macon,
      [-x, yb, zc + hd + 0.45],
      [x, yb, zc + hd + 0.45],
      [x, top + rh, zc],
      [-x, top + rh, zc],
      roof,
      1,
      roof === TM.THATCH ? 0.34 : 0.12,
    );
    slope(
      macon,
      [x, yb, zc - hd - 0.45],
      [-x, yb, zc - hd - 0.45],
      [-x, top + rh, zc],
      [x, top + rh, zc],
      roof,
      1,
      roof === TM.THATCH ? 0.34 : 0.12,
    );
    for (const s of [-1, 1]) {
      macon.stone(1, TM.DAUB);
      const A = macon.v((s * w) / 2, top, -d / 2, s, 0, 0, 0, 0, 1, 1);
      const B = macon.v((s * w) / 2, top, zf, s, 0, 0, 3, 0, 1, 1);
      const C = macon.v((s * w) / 2, top + rh, zc, s, 0, 0, 1.5, 3, 1, 1);
      macon.tri(A, B, C, 0);
    }
  }

  if (hasard() < 0.45) {
    macon.stone(1, TM.STONE);
    const cx = (hasard() < 0.5 ? -1 : 1) * w * 0.2;
    const cz = -d * 0.22;
    macon.box(
      cx - 0.4,
      cx + 0.4,
      top + rh * 0.2,
      top + rh + 0.7,
      cz - 0.4,
      cz + 0.4,
      [0, 0, -1, 0, 0, 0],
    );
  }

  return macon.finish();
}

/**
 * La maison d'Ameline : une pièce, un chaume, deux portes qui se regardent. Repère : faîte le long de x, portes en x = ±2,5
 * à z = PORTE_Z. On y entre pour de bon : les murs ont une épaisseur, le toit se voit d'en dessous.
 */
export const CHAUMIERE = { x: -52, z: 13.6, L: 2.5, l: 2.6, h: 2.15, porte: -1.1 };
export function chaumiere() {
  const macon = new Mason(701);
  const { L, l, h, porte: dz } = CHAUMIERE;
  const k = 1.06;
  const e = 0.08;
  const w = 0.62;
  const hp = 1.86;
  macon.f = frame(0, 0, 0);
  macon.o = 1;
  const mur = (x0, x1, y0, y1, z0, z1, mat = TM.DAUB) => {
    macon.stone(1, mat);
    macon.box(x0, x1, y0, y1, z0, z1, [0, 0, 0, 0, 0, 0]);
  };

  const bois = (a, c, u, v) => beam(macon, a, c, u, v, 1);
  for (const s of [-1, 1]) {
    const X = s * L;
    for (const [z0, z1, y0, y1] of [
      [-l, dz - w, 0, h], [dz + w, l, 0, h], [dz - w, dz + w, hp, h],
    ]) {
      mur(X - e, X + e, y0, y1, z0, z1);
    }

    for (const [z0, z1] of [[-l - 0.1, dz - w - 0.1], [dz + w + 0.1, l + 0.1]]) {
      mur(X - 0.17, X + 0.17, 0, 0.3, z0, z1, TM.STONE);
    } // pignons

    for (const z of [-l + 0.06, dz - w - 0.07, dz + w + 0.07, 1.02, l - 0.06]) {
      bois([X, 0, z], [X, h, z], 0.15, 0.22);
    }

    bois([X, hp + 0.08, dz - w - 0.15], [X, hp + 0.08, dz + w + 0.15], 0.22, 0.17);
    bois([X, h - 0.02, -l - 0.06], [X, h - 0.02, l + 0.06], 0.22, 0.18);
    bois([X, 1.02, dz + w + 0.07], [X, 1.02, l], 0.2, 0.13);
    bois([X, 0.36, 1.05], [X, 1.98, l - 0.12], 0.19, 0.11);
    bois([X, h, 0], [X, h + l * k - 0.12, 0], 0.2, 0.15);
    for (const q of [-1, 1]) {
      bois([X, h + 0.04, q * 1.55], [X, h + 1.12 * k, q * 1.55 - q * 0.02], 0.19, 0.12);
    }

    for (const q of [-1, 1]) {
      macon.stone(1, TM.DAUB);
      const x = X + q * e;
      const A = macon.v(x, h, -l, q, 0, 0, 0, 0, 1, 1);
      const B = macon.v(x, h, l, q, 0, 0, 3.8, 0, 1, 1);
      const C = macon.v(x, h + l * k, 0, q, 0, 0, 1.9, 2.7, 1, 1);
      macon.tri(A, B, C, 0);
    }
  }

  const f0 = 0.28;
  const f1 = 0.94;
  const y0 = 1.04;
  const y1 = 1.62;
  for (const s of [-1, 1]) {
    const Z = s * l;
    const T = [Z - e, Z + e];
    if (s < 0) {
      for (const [a, c] of [[-L, 0], [0, L]]) {
        mur(a, c, 0, h, ...T);
      }
    } else {
      mur(-L, f0, 0, h, ...T);
      mur(f1, L, 0, h, ...T);
      mur(f0, f1, 0, y0, ...T);
      mur(f0, f1, y1, h, ...T);
    }

    for (const [a, c] of [[-L - 0.1, 0], [0, L + 0.1]]) {
      mur(a, c, 0, 0.3, Z - 0.17, Z + 0.17, TM.STONE);
    }

    for (const x of [-1.25, 0, 1.45]) {
      bois([x, 0, Z], [x, h, Z], 0.22, 0.14);
    }

    for (const [a, c] of [[-L, 0], [0, L]]) {
      bois([a, h - 0.02, Z], [c, h - 0.02, Z], 0.18, 0.22);
    }
  }

  for (const [a, c] of [
    [[f0 - 0.05, y0 - 0.1, l], [f0 - 0.05, y1 + 0.1, l]],
    [[f1 + 0.05, y0 - 0.1, l], [f1 + 0.05, y1 + 0.1, l]],
    [[f0 - 0.1, y0 - 0.04, l], [f1 + 0.1, y0 - 0.04, l]],
    [[f0 - 0.1, y1 + 0.05, l], [f1 + 0.1, y1 + 0.05, l]],
  ]) {
    bois(a, c, 0.2, 0.1);
  }

  for (let i = 0; i < 3; i++) {
    bois(
      [f1 + 0.14 + i * 0.19, y0 - 0.02, l + 0.13],
      [f1 + 0.14 + i * 0.19, y1 + 0.02, l + 0.13],
      0.175,
      0.03,
    );
  } // fenêtre et volet

  const ye = h - 0.52 * k;
  const yr = h + l * k + 0.02;
  const x = L + 0.55;
  const z = l + 0.52;
  for (const s of [1, -1]) {
    slope(
      macon,
      [-x * s, ye, z * s],
      [x * s, ye, z * s],
      [x * s, yr, 0],
      [-x * s, yr, 0],
      TM.THATCH,
      1,
      0.3,
    );
  }

  macon.stone(1, TM.THATCH);
  for (let i = 0; i < 4; i++) {
    macon.box(
      lerp(-x, x, i / 4),
      lerp(-x, x, (i + 1) / 4),
      yr + 0.24,
      yr + 0.4,
      -0.24,
      0.24,
      [0, 0, 0, 0, 0, 0],
    );
  }

  for (const X of [-2.05, -1.02, 0, 1.02, 2.05]) {
    for (const s of [-1, 1]) {
      bois([X, h - 0.02, s * (l - 0.02)], [X, yr - 0.1, 0], 0.09, 0.1);
    }
  }

  for (const X of [-1.02, 1.02]) {
    bois([X, h - 0.02, -l], [X, h - 0.02, l], 0.17, 0.18);
  }

  for (const s of [-1, 1]) {
    for (const [a, c] of [[-L, 0], [0, L]]) {
      bois(
        [a, h + l * k * 0.5 - 0.12, s * l * 0.5],
        [c, h + l * k * 0.5 - 0.12, s * l * 0.5],
        0.1,
        0.11,
      );
    }
  }

  // terre battue, et la jonchée par-dessus
  macon.stone(1, 16);
  macon.box(-L - 0.12, L + 0.12, 0.0, 0.06, -l + 0.05, l - 0.05, [-1, -1, -1, 0, -1, -1]);
  const alea = macon.r;
  for (let i = 0; i < 420; i++) {
    const x = (alea() * 2 - 1) * (L - 0.12);
    const z = (alea() * 2 - 1) * (l - 0.14);
    const angle = alea() * 6.28;
    const q = 0.1 + alea() * 0.15;
    const w = 0.01 + alea() * 0.01;
    const cosinus = cos(angle);
    const sinus = sin(angle);
    const y = 0.063 + alea() * 0.01;
    const h = alea() * 0.014;
    macon.stone(1, 17);
    macon.quad(
      x - cosinus * q + sinus * w,
      y,
      z - sinus * q - cosinus * w,
      x - cosinus * q - sinus * w,
      y,
      z - sinus * q + cosinus * w,
      x + cosinus * q - sinus * w,
      y + h,
      z + sinus * q + cosinus * w,
      x + cosinus * q + sinus * w,
      y + h,
      z + sinus * q - cosinus * w,
      0,
      1,
      0,
      0,
    );
  }

  return macon.finish();
}

/**
 * L'échoppe du taillandier, entre le chantier et le chemin de la ville : une pièce de torchis, un
 * étal sous l'auvent, une bêche de bois pour enseigne. L'étal regarde vers +z.
 */
export const ECHOPPE = { x: 60, z: 6.5, a: -PI / 2, L: 2.6, l: 1.9, h: 2.45 };
export function taillanderie() {
  const macon = new Mason(733);
  const { L, l, h } = ECHOPPE;
  const e = 0.08;
  const k = 0.86;
  macon.f = frame(0, 0, 0);
  macon.o = 1;
  const mur = (x0, x1, y0, y1, z0, z1, mat = TM.DAUB) => {
    macon.stone(1, mat);
    macon.box(x0, x1, y0, y1, z0, z1, [0, 0, 0, 0, 0, 0]);
  };

  const bois = (a, c, u, v) => beam(macon, a, c, u, v, 1);
  for (const [a, c] of [[-L, 0], [0, L]]) {
    mur(a, c, 0, h, -l - e, -l + e);
    mur(a - (a ? 0.1 : 0), c + (c ? 0.1 : 0), 0, 0.3, -l - 0.16, -l + 0.16, TM.STONE);
    bois([a, h - 0.02, -l], [c, h - 0.02, -l], 0.18, 0.22);
  }

  for (const s of [-1, 1]) {
    const X = s * L;
    mur(X - e, X + e, 0, h, -l, l);
    mur(X - 0.16, X + 0.16, 0, 0.3, -l - 0.1, l + 0.1, TM.STONE);
    for (const z of [-l + 0.05, -0.6, 0.6, l - 0.05]) {
      bois([X, 0, z], [X, h, z], 0.15, 0.21);
    }

    bois([X, h - 0.02, -l - 0.06], [X, h - 0.02, l + 0.06], 0.22, 0.18);
    bois([X, 1.05, -l], [X, 1.05, l], 0.19, 0.13);
    bois([X, 0.4, -0.5], [X, 2.1, 0.5], 0.19, 0.11);
    bois([X, h, 0], [X, h + l * k - 0.1, 0], 0.2, 0.15);
    for (const q of [-1, 1]) {
      macon.stone(1, TM.DAUB);
      const x = X + q * e;
      const A = macon.v(x, h, -l, q, 0, 0, 0, 0, 1, 1);
      const B = macon.v(x, h, l, q, 0, 0, 3, 0, 1, 1);
      const C = macon.v(x, h + l * k, 0, q, 0, 0, 1.5, 2, 1, 1);
      macon.tri(A, B, C, 0);
    }
  }

  // la façade : un pan de torchis avec sa porte à gauche, et la grande baie de l'étal
  mur(-L, -1.32, 0, h, l - e, l + e);
  for (const x of [-L + 0.05, -1.26, 2.52]) {
    bois([x, 0, l], [x, h, l], 0.17, 0.17);
  }

  bois([-L - 0.06, h - 0.02, l], [L + 0.06, h - 0.02, l], 0.2, 0.2);
  bois([-1.26, 2.14, l], [L, 2.14, l], 0.13, 0.15);
  bois([-2.42, 0.02, l + 0.1], [-2.42, 1.9, l + 0.1], 0.1, 0.07);
  bois([-1.52, 0.02, l + 0.1], [-1.52, 1.9, l + 0.1], 0.1, 0.07);
  bois([-2.5, 1.94, l + 0.1], [-1.44, 1.94, l + 0.1], 0.12, 0.08);
  for (let i = 0; i < 4; i++) {
    macon.tint = i === 1 ? 1 : 0;
    bois([-2.28 + i * 0.205, 0.04, l + 0.11], [-2.28 + i * 0.205, 1.87, l + 0.11], 0.198, 0.04);
  }

  macon.tint = 0;
  for (const y of [0.4, 1.5]) {
    bois([-2.36, y, l + 0.145], [-1.58, y, l + 0.145], 0.09, 0.03);
  }

  for (let i = 0; i < 6; i++) {
    macon.tint = i % 2;
    mur(-1.2 + i * 0.61, -1.2 + i * 0.61 + 0.6, 0.05, 0.88, l - 0.03, l + 0.03, TM.OAK);
  }

  macon.tint = 0;
  bois([-1.24, 0.9, l + 0.16], [2.5, 0.9, l + 0.16], 0.16, 0.72);
  for (const x of [-1.0, 0.65, 2.3]) {
    bois([x, 0.3, l + 0.04], [x, 0.84, l + 0.42], 0.08, 0.08);
  } // l'étal et ses consoles

  // l'auvent et le toit : la pente du devant descend plus loin
  const x = L + 0.42;
  const yr = h + l * k + 0.02;
  const ya = h - 1.42 * 0.52;
  const za = l + 1.42;
  slope(macon, [-x, ya, za], [x, ya, za], [x, h + 0.06, l], [-x, h + 0.06, l], TM.OAK, 1, 0.05);
  slope(
    macon,
    [-x, h - 0.06, l + 0.16],
    [x, h - 0.06, l + 0.16],
    [x, yr, 0],
    [-x, yr, 0],
    TM.THATCH,
    1,
    0.3,
  );
  slope(
    macon,
    [x, h - 0.52 * k, -l - 0.5],
    [-x, h - 0.52 * k, -l - 0.5],
    [-x, yr, 0],
    [x, yr, 0],
    TM.THATCH,
    2,
    0.3,
  );
  for (let i = 0; i < 4; i++) {
    macon.stone(1, TM.THATCH);
    macon.box(
      lerp(-x, x, i / 4),
      lerp(-x, x, (i + 1) / 4),
      yr + 0.22,
      yr + 0.38,
      -0.22,
      0.22,
      [0, 0, 0, 0, 0, 0],
    );
  }

  for (const q of [-L + 0.05, 2.52]) {
    bois([q, 1.35, l + 0.06], [q, ya + 0.14, za - 0.22], 0.1, 0.09);
  }

  bois([-x + 0.05, ya - 0.03, za - 0.06], [x - 0.05, ya - 0.03, za - 0.06], 0.09, 0.1);
  for (const q of [-2.4, -1.2, 0, 1.2, 2.4]) {
    bois([q, h - 0.02, l], [q, ya + 0.01, za], 0.07, 0.07);
  }

  // l'enseigne : une grande bêche de bois, pendue à sa potence
  bois([-L + 0.05, 2.95, l + 0.1], [-L + 0.05, 2.95, l + 1.85], 0.1, 0.1);
  bois([-L + 0.05, 2.35, l + 0.1], [-L + 0.05, 2.92, l + 0.85], 0.08, 0.08);
  {
    const X = -L + 0.05;
    const Z = l + 1.45;
    for (const q of [-0.16, 0.16]) {
      bois([X, 2.92, Z + q], [X, 2.72, Z + q], 0.02, 0.02);
    }

    bois([X, 2.7, Z - 0.22], [X, 2.7, Z + 0.22], 0.07, 0.06);
    bois([X, 2.7, Z], [X, 2.22, Z], 0.06, 0.07);
    macon.tint = 1;
    for (const q of [-0.125, 0, 0.125]) {
      bois([X, 2.24, Z + q], [X, 1.82 - (q ? 0 : 0.1), Z + q], 0.122, 0.05);
    }

    macon.tint = 0;
    macon.stone(1, TM.IRON);
    macon.box(X - 0.035, X + 0.035, 1.7, 1.84, Z - 0.15, Z + 0.15, [0, 0, 0, 0, 0, 0]);
  }

  // dedans : la terre battue, une perche où pendent des fers
  macon.stone(1, 16);
  macon.box(-L, L, 0, 0.05, -l, l, [-1, -1, -1, 0, -1, -1]);
  bois([-1.1, 1.96, -l + 0.22], [2.4, 1.96, -l + 0.22], 0.06, 0.06);
  for (let i = 0; i < 6; i++) {
    const X = -0.8 + i * 0.56;
    const y = 1.18 + ((i * 5) % 3) * 0.06;
    bois([X, 1.94, -l + 0.24], [X, y, -l + 0.24], 0.035, 0.035);
    macon.stone(1, TM.IRON);
    macon.box(X - 0.09, X + 0.09, y - 0.3, y, -l + 0.22, -l + 0.26, [0, 0, 0, 0, 0, 0]);
  }

  return macon.finish();
}

/** Battant de porte, gond en x = 0, planches vers +x. */
export function battant() {
  const macon = new Mason(703);
  macon.f = frame(0, 0, 0);
  for (let i = 0; i < 5; i++) {
    macon.tint = i === 2 ? 1 : 0;
    beam(macon, [0.125 + i * 0.242, 0.05, 0], [0.125 + i * 0.242, 1.84, 0], 0.232, 0.038, 1);
  }

  macon.tint = 0;
  for (const y of [0.36, 1.46]) {
    beam(macon, [0.02, y, 0.035], [1.2, y, 0.035], 0.11, 0.034, 1);
  }

  macon.stone(1, TM.IRON);
  macon.box(1.06, 1.1, 0.92, 1.06, -0.06, -0.02, [0, 0, 0, 0, 0, 0]);
  return macon.finish();
}

/** Grange, halle ou atelier : longue pièce sous un grand toit. */
export function barn({
  w = 9,
  l = 20,
  h = 3.2,
  roof = TM.THATCH,
  seed = 5,
  open = false,
  posts = 6,
  mat = TM.DAUB,
}) {
  const macon = new Mason(seed);
  macon.f = frame(0, 0, 0);
  const rh = w * 0.56;
  if (!open) {
    for (const [a, L, off] of [
      [0, l, w / 2], [PI, l, w / 2], [PI / 2, w, l / 2], [-PI / 2, w, l / 2],
    ]) {
      macon.f = frame(0, 0, a);
      wallQ(macon, -L / 2, L / 2, 0, h, off, mat);
      if (mat === TM.DAUB) {
        const nombre = round(L / 2.2);
        for (let k = 0; k <= nombre; k++) {
          stud(
            macon,
            lerp(-L / 2 + 0.1, L / 2 - 0.1, k / nombre),
            0,
            lerp(-L / 2 + 0.1, L / 2 - 0.1, k / nombre),
            h,
            0.2,
            off,
          );
        }

        stud(macon, -L / 2, h - 0.1, L / 2, h - 0.1, 0.2, off);
        stud(macon, -L / 2, 1.2, L / 2, 1.2, 0.16, off);
      }

      if (a === PI / 2) {
        opening(macon, 0, 0, 2.4, 2.7, off, TM.DARK);
      }
    }
  }

  macon.f = frame(0, 0, 0);
  if (open) {
    for (let i = 0; i <= posts; i++) {
      for (const s of [-1, 1]) {
        const x = lerp(-l / 2 + 0.3, l / 2 - 0.3, i / posts);
        const z = s * (w / 2 - 0.35);
        beam(macon, [x, 0, z], [x, h, z], 0.24, 0.24, 1);
        beam(macon, [x, h - 1.1, z], [x, h, z - s * 1.1], 0.14, 0.14, 1);
        if (s > 0) {
          beam(macon, [x, h, -w / 2 + 0.1], [x, h, w / 2 - 0.1], 0.22, 0.26, 1);
          beam(macon, [x, h, 0], [x, h + rh - 0.2, 0], 0.18, 0.18, 1);
          for (const q of [-1, 1]) {
            beam(macon, [x, h, (q * w) / 2], [x, h + rh - 0.1, 0], 0.16, 0.18, 1);
          }
        }

        if (i < posts) {
          beam(
            macon,
            [x, h, z],
            [lerp(-l / 2 + 0.3, l / 2 - 0.3, (i + 1) / posts), h, z],
            0.2,
            0.22,
            1,
          );
        }
      }
    }
  }

  const z = w / 2 + 0.6;
  const yb = h - (0.6 * rh) / (w / 2);
  const x = l / 2 + 0.45;
  const th = roof === TM.THATCH ? 0.36 : 0.12;
  slope(macon, [-x, yb, z], [x, yb, z], [x, h + rh, 0], [-x, h + rh, 0], roof, 1, th);
  slope(macon, [x, yb, -z], [-x, yb, -z], [-x, h + rh, 0], [x, h + rh, 0], roof, 1, th);
  if (!open) {
    for (const s of [-1, 1]) {
      macon.stone(1, mat);
      const A = macon.v((s * l) / 2, h, -w / 2, s, 0, 0, 0, 0, 1, 1);
      const B = macon.v((s * l) / 2, h, w / 2, s, 0, 0, 3.9, 0, 1, 1);
      const C = macon.v((s * l) / 2, h + rh, 0, s, 0, 0, 2, 3.9, 1, 1);
      macon.tri(A, B, C, 0);
    }
  }

  return macon.finish();
}

// ── Édifices de pierre (appareillés comme la cathédrale) ─────────────────────
const winR = (macon, s, y0, h, a, T, t = 5) => {
  const arc = new Arch(s, y0, y0 + h - a, a, 1.001);
  archRing(macon, arc, profSmall(2 * T, 0.24, 0.07, 3), {
    t0: t,
    t1: t + 0.5,
    n: 5,
    jambs: true,
    jt0: t - 0.5,
    jt1: t,
  });
  macon.stone(t, MAT.ASHLAR);
  return arc;
};

function longWall(macon, longueur, y0, y1, T, liste, wy, wh, wa, t0, t1, options = {}) {
  const As = liste.map((x) => winR(macon, x, wy, wh, wa, T, lerp(t0, t1, 0.6)));
  macon.wall({
    s0: -longueur / 2,
    s1: longueur / 2,
    y0,
    y1,
    d0: -T,
    d1: T,
    ops: As.map((element) => element.hole(0.2)),
    t0,
    t1,
    ch: 0.3,
    sl: 0.55,
    left: 0,
    right: 0,
    top: 0,
    cs: options.cs || 31,
    ...options,
  });
}

/**
 * Vieille église romane, en deux moitiés que l'on démolira. x local : longueur ; part = 'est' |
 * 'ouest'.
 */
export function oldChurch(part) {
  const macon = new Mason(part === 'est' ? 601 : 603);
  const L = 24;
  const T = 0.55;
  const sol = GND;
  const E = part === 'est';
  const set = (ox, oz, a) => {
    macon.f = frame(ox, oz, a);
  };

  for (const s of [-1, 1]) {
    set(0, s * 9.6, s > 0 ? PI : 0);
    longWall(macon, L, sol, 5.2, T, [-9, -4.5, 0, 4.5, 9], 2.0, 2.2, 0.42, 0, 4);
    for (let i = -2; i <= 2; i++) {
      macon.block({
        s0: i * 4.5 + 2.0,
        s1: i * 4.5 + 2.7,
        y0: sol,
        y1: 4.4,
        d0: -T - 0.42,
        d1: -T + 0.02,
        t0: 0,
        t1: 3.4,
        ch: 0.3,
        sl: 0.6,
      });
    }

    set(0, s * 5.0, s > 0 ? PI : 0);
    longWall(macon, L, sol, 11.4, T, [-9, -4.5, 0, 4.5, 9], 7.8, 2.0, 0.42, 0, 7);
  }

  if (E) {
    set(L / 2, 0, -PI / 2);
    const arc = new Arch(0, 0, 5.2, 3.0, 1.001);
    macon.wall({
      s0: -5.5,
      s1: 5.5,
      y0: sol,
      y1: 15.6,
      d0: -T,
      d1: T,
      ops: [arc.hole(0)],
      clip: { s: 0, half: (y) => (y < 11.4 ? 9 : 5.6 * (1 - (y - 11.4) / 5.0)) },
      t0: 0,
      t1: 8,
      ch: 0.3,
      sl: 0.55,
      left: 0,
      right: 0,
    });
    const nombre = 7;
    const rayon = 4.0;
    for (let i = 0; i < nombre; i++) {
      const angle = -PI / 2 + ((i + 0.5) / nombre) * PI;
      const w = 2 * rayon * Math.tan(PI / nombre / 2) + 0.2;
      macon.f = frame(
        L / 2 + cos(angle) * rayon,
        sin(angle) * rayon,
        atan2(-cos(angle), -sin(angle)),
      );
      const liste = i % 2 ? [winR(macon, 0, 2.6, 2.2, 0.4, 0.5, 4)] : [];
      macon.wall({
        s0: -w / 2,
        s1: w / 2,
        y0: sol,
        y1: 7.4,
        d0: -0.5,
        d1: 0.5,
        ops: liste.map((element) => element.hole(0.2)),
        t0: 0,
        t1: 6,
        ch: 0.3,
        sl: 0.5,
        top: 0,
        left: 0,
        right: 0,
      });
    }
  } else {
    // clocher-porche
    for (let q = 0; q < 4; q++) {
      macon.f = frame(0, 0, (q * PI) / 2);
      const f = macon.f;
      macon.f = { ...f, ox: -L / 2 - 2.6 - f.dx * 3.4, oz: -f.dz * 3.4 };
      const lo = q === 3 || q === 1;
      const A = lo ? new Arch(0, 0, 3.2, 1.5, 1.001) : null;
      const liste = [-1.3, 1.3].map((x) => winR(macon, x, 15.2, 3.0, 0.62, 0.6, 9));
      macon.wall({
        s0: -4.0,
        s1: 4.0,
        y0: sol,
        y1: 20.5,
        d0: -0.65,
        d1: 0.65,
        ops: [...(A ? [A.hole(0.02)] : []), ...liste.map((element) => element.hole(0.2))],
        t0: 0,
        t1: 12,
        ch: 0.32,
        sl: 0.6,
        left: 0,
        right: 0,
        top: 0,
      });
      for (const y of [7.4, 14.2, 20.3]) {
        stringCourse(macon, -4.1, 4.1, y, -0.65, {
          t0: y * 0.58,
          t1: y * 0.58 + 0.1,
          dir: -1,
          h: 0.22,
          p: 0.14,
        });
      }
    }
  }

  return macon;
}

export function oldRoof(part) {
  const macon = new Mason(part === 'est' ? 611 : 613);
  const L = 24;
  macon.f = frame(0, 0, 0);
  const nombre = 6;
  for (let i = 0; i < nombre; i++) {
    const a = lerp(-L / 2 - 0.3, L / 2 + 0.3, i / nombre);
    const c = lerp(-L / 2 - 0.3, L / 2 + 0.3, (i + 1) / nombre);
    for (const s of [-1, 1]) {
      slope(
        macon,
        [a, 11.3, s * 6.1],
        [c, 11.3, s * 6.1],
        [c, 16.6, 0],
        [a, 16.6, 0],
        TM.TILE,
        1 + i,
        0.12,
      );
      slope(
        macon,
        [a, 5.0, s * 10.8],
        [c, 5.0, s * 10.8],
        [c, 7.5, s * 5.4],
        [a, 7.5, s * 5.4],
        TM.TILE,
        0.5 + i,
        0.12,
      );
    }
  }

  if (part === 'est') {
    const nombre2 = 8;
    const rayon = 4.9;
    for (let i = 0; i < nombre2; i++) {
      const angle = -PI / 2 + (i / nombre2) * PI;
      const c = -PI / 2 + ((i + 1) / nombre2) * PI;
      slope(
        macon,
        [L / 2 + rayon * cos(angle), 7.4, rayon * sin(angle)],
        [L / 2 + rayon * cos(c), 7.4, rayon * sin(c)],
        [L / 2 + 0.1, 10.6, 0.02],
        [L / 2 + 0.1, 10.6, -0.02],
        TM.TILE,
        2,
        0.1,
      );
    }
  } else {
    for (let i = 0; i < 4; i++) {
      const angle = ((i - 0.5) * PI) / 2;
      const c = ((i + 0.5) * PI) / 2;
      const rayon = 6.2;
      const x = -L / 2 - 2.6;
      slope(
        macon,
        [x + rayon * cos(angle), 20.6, rayon * sin(angle)],
        [x + rayon * cos(c), 20.6, rayon * sin(c)],
        [x + 0.02, 28.5, 0],
        [x - 0.02, 28.5, 0],
        TM.TILE,
        7,
        0.1,
      );
    }
  }

  return macon;
}

/** Palais épiscopal et cloître. */
function palace() {
  const macon = new Mason(621);
  const sol = GND;
  const T = 0.6;
  const hall = (ox, oz, longueur, largeur, hauteur, wn) => {
    for (const s of [-1, 1]) {
      macon.f = frame(ox, oz + (s * largeur) / 2, s > 0 ? PI : 0);
      const xs = Array.from({ length: wn }, (_, i) => ((i - (wn - 1) / 2) * longueur) / wn);
      longWall(macon, longueur, sol, hauteur, T, xs, hauteur * 0.52, 2.4, 0.5, 0, 5);
      for (const x of xs) {
        macon.block({
          s0: x + longueur / wn / 2 - 0.4,
          s1: x + longueur / wn / 2 + 0.4,
          y0: sol,
          y1: hauteur - 1.2,
          d0: -T - 0.5,
          d1: -T + 0.02,
          t0: 0,
          t1: 4,
          ch: 0.32,
        });
      }
    }

    for (const s of [-1, 1]) {
      macon.f = frame(ox + (s * longueur) / 2, oz, s > 0 ? -PI / 2 : PI / 2);
      const A = s < 0 ? new Arch(0, sol + 0.1, 2, 1.1, 1.3) : null;
      macon.wall({
        s0: -largeur / 2,
        s1: largeur / 2,
        y0: sol,
        y1: hauteur + largeur * 0.62,
        d0: -T,
        d1: T,
        ops: [
          ...(A ? [A.hole(0.02)] : []),
          winR(macon, 0, hauteur * 0.6, 2.6, 0.55, T, 4).hole(0.2),
        ],
        clip: {
          s: 0,
          half: (y) =>
            y < hauteur ? 99 : (largeur / 2) * 1.02 * (1 - (y - hauteur) / (largeur * 0.62)),
        },
        t0: 0,
        t1: 6,
        ch: 0.32,
        sl: 0.6,
        left: 0,
        right: 0,
      });
    }
  };

  hall(14, -52, 30, 11, 9, 6);
  hall(38, -46, 14, 9, 7, 3);
  for (let q = 0; q < 4; q++) {
    const repere = frame(0, 0, (q * PI) / 2);
    macon.f = { ...repere, ox: -6 - repere.dx * 3, oz: -50 - repere.dz * 3 };
    macon.wall({
      s0: -3.5,
      s1: 3.5,
      y0: sol,
      y1: 17,
      d0: -0.6,
      d1: 0.6,
      ops: [winR(macon, 0, 12.5, 2.2, 0.5, 0.6, 8).hole(0.2)],
      t0: 0,
      t1: 9,
      ch: 0.32,
      left: 0,
      right: 0,
      top: 0,
    });
    for (let i = 0; i < 4; i++) {
      macon.block({
        s0: -3.6 + i * 2.05,
        s1: -2.6 + i * 2.05,
        y0: 17,
        y1: 18.2,
        d0: -0.6,
        d1: -0.1,
        t0: 9,
        t1: 9.4,
        ch: 0.4,
      });
    }
  }

  const cx = -34;
  const cz = -44;
  const r = 13;
  for (let q = 0; q < 4; q++) {
    const repere = frame(0, 0, (q * PI) / 2);
    macon.f = { ...repere, ox: cx - repere.dx * r, oz: cz - repere.dz * r };
    macon.wall({
      s0: -r - 0.3,
      s1: r + 0.3,
      y0: sol,
      y1: 5.6,
      d0: -0.4,
      d1: 0.4,
      t0: 0,
      t1: 3,
      ch: 0.32,
      left: 0,
      right: 0,
      top: 0,
    });
    for (let i = 0; i < 9; i++) {
      const m = (2 * r + 1) / 9;
      const u = -r - 0.5 + i * m;
      macon.block({
        s0: u + 0.004,
        s1: u + m - 0.004,
        y0: 5.6,
        y1: 5.74,
        d0: -0.5,
        d1: 0.5,
        t0: 3,
        t1: 3.2,
        ch: 0.32,
      });
    }

    macon.f = { ...repere, ox: cx - repere.dx * (r - 4), oz: cz - repere.dz * (r - 4) };
    const n = 7;
    const sp = (2 * (r - 4)) / n;
    const liste = Array.from(
      { length: n },
      (_, i) => new Arch((i - 3) * sp, 0.5, 1.9, sp / 2 - 0.22, 1.001),
    );
    macon.wall({
      s0: -r + 4,
      s1: r - 4,
      y0: sol,
      y1: 0.5,
      d0: -0.28,
      d1: 0.28,
      t0: 0,
      t1: 1,
      top: 0,
      ch: 0.3,
    });
    macon.wall({
      s0: -r + 4,
      s1: r - 4,
      y0: 0.5,
      y1: 3.4,
      d0: -0.28,
      d1: 0.28,
      ops: liste.map((element) => element.hole(0.0)),
      t0: 1,
      t1: 3,
      ch: 0.28,
      sl: 0.5,
    });
    for (const A of liste) {
      archRing(macon, A, profSmall(0.56, 0.2, 0.05, 3), {
        t0: 2,
        t1: 2.4,
        n: 4,
        jambs: true,
        jt0: 1,
        jt1: 2,
      });
    }
  }

  return macon;
}

function palaceRoof() {
  const macon = new Mason(623);
  macon.f = frame(0, 0, 0);
  const hall = (ox, oz, longueur, largeur, hauteur, m = TM.TILE) => {
    const x0 = ox - longueur / 2 - 0.3;
    const x1 = ox + longueur / 2 + 0.3;
    for (const s of [-1, 1]) {
      slope(
        macon,
        [x0, hauteur - 0.3, oz + s * (largeur / 2 + 0.9)],
        [x1, hauteur - 0.3, oz + s * (largeur / 2 + 0.9)],
        [x1, hauteur + largeur * 0.6, oz],
        [x0, hauteur + largeur * 0.6, oz],
        m,
        1,
        0.12,
      );
    }
  };

  hall(14, -52, 28.6, 11, 9);
  hall(38, -46, 12.6, 9, 7);
  const cx = -34;
  const cz = -44;
  const r = 13;
  for (let q = 0; q < 4; q++) {
    const repere = frame(0, 0, (q * PI) / 2);
    const P = (s, y, d) => [
      cx + repere.sx * s + repere.dx * d, y, cz + repere.sz * s + repere.dz * d,
    ];
    slope(
      macon,
      P(-r + 0.3, 5.3, -r + 0.3),
      P(r - 0.3, 5.3, -r + 0.3),
      P(r - 3.7, 3.3, -r + 3.7),
      P(-r + 3.7, 3.3, -r + 3.7),
      TM.TILE,
      1,
      0.12,
    );
  }

  return macon;
}

/** Enceinte de la ville : courtine, tours, portes. */
export const WALLS = [
  [-60, -318], [-190, -300], [-292, -210], [-330, -70], [-318, 60], [-262, 150], [-205, 196],
  [-120, 208],
]
  .map((p) => [p[0] * 0.86 - 6, p[1] * 0.86])
  .concat(
    [
      [118, 176], [150, 96], [168, -20], [146, -140], [70, -230], [-60, -274],
    ].map((p) => [p[0], p[1]]),
  );

function ramparts() {
  const macon = new Mason(631);
  const pts = WALLS.slice(0, -1);
  const H = 7.2;
  const closed = false;
  const seg = (a, c) => {
    const distance = hypot(c[0] - a[0], c[1] - a[1]);
    const nombre = max(1, round(distance / 11));
    for (let i = 0; i < nombre; i++) {
      const p = [lerp(a[0], c[0], i / nombre), lerp(a[1], c[1], i / nombre)];
      const q = [lerp(a[0], c[0], (i + 1) / nombre), lerp(a[1], c[1], (i + 1) / nombre)];
      const mx = (p[0] + q[0]) / 2;
      const mz = (p[1] + q[1]) / 2;
      let gate = false;
      for (const [liste] of ROADS) {
        for (let k = 0; k < liste.length - 1; k++) {
          for (let t = 0; t <= 1; t += 0.05) {
            if (
              hypot(
                lerp(liste[k][0], liste[k + 1][0], t) - mx,
                lerp(liste[k][1], liste[k + 1][1], t) - mz,
              ) < 5.5
            ) {
              gate = true;
            }
          }
        }
      }

      const g = min(height(p[0], p[1]), height(q[0], q[1])) - 0.6;
      const w = distance / nombre;
      macon.f = {
        ox: mx,
        oy: g,
        oz: mz,
        sx: (q[0] - p[0]) / w,
        sz: (q[1] - p[1]) / w,
        dx: 0,
        dz: 0,
      };
      macon.f.dx = -macon.f.sz;
      macon.f.dz = macon.f.sx;
      macon.stone(1, TM.STONE);
      const y = H + 0.6;
      const box = (s0, s1, y0, y1, d0, d1) => {
        const m = max(1, Math.ceil((s1 - s0) / 3.8));
        const k2 = max(1, Math.ceil((y1 - y0) / 3.8));
        for (let u = 0; u < m; u++) {
          for (let v = 0; v < k2; v++) {
            macon.box(
              lerp(s0, s1, u / m),
              lerp(s0, s1, (u + 1) / m),
              lerp(y0, y1, v / k2),
              lerp(y0, y1, (v + 1) / k2),
              d0,
              d1,
              [u ? -1 : 0, u < m - 1 ? -1 : 0, -1, v === k2 - 1 ? 0 : -1, 0, 0],
            );
          }
        }
      };

      if (gate) {
        for (const s of [-1, 1]) {
          box(s * 5 - 2.4, s * 5 + 2.4, -0.5, 13, -3, 3);
          for (let e = 0; e < 3; e++) {
            box(s * 5 - 2.4 + e * 1.8, s * 5 - 1.3 + e * 1.8, 13, 14, -3, -2.4);
            box(s * 5 - 2.4 + e * 1.8, s * 5 - 1.3 + e * 1.8, 13, 14, 2.4, 3);
          }
        }

        box(-2.6, 2.6, 5.2, 10.5, -2, 2);
        for (let e = 0; e < 3; e++) {
          box(-2.3 + e * 1.8, -1.2 + e * 1.8, 10.5, 11.5, 1.4, 2);
        }
      } else {
        box(-w / 2 - 0.2, w / 2 + 0.2, -0.5, y, -0.9, 0.9);
        for (let e = 0; e < 5; e++) {
          box(-w / 2 + ((e + 0.25) * w) / 5, -w / 2 + ((e + 0.75) * w) / 5, y, y + 1, 0.35, 0.9);
        }
      }
    }
  };

  for (let i = 0; i < pts.length - 1; i++) {
    if (i === 7) {
      continue;
    }

    seg(pts[i], pts[i + 1]);
  }

  for (const p of pts) {
    const g = height(p[0], p[1]) - 1;
    macon.f = { ox: p[0], oy: g, oz: p[1], sx: 1, sz: 0, dx: 0, dz: 1 };
    const nombre = 12;
    const rayon = 4.0;
    for (let i = 0; i < nombre; i++) {
      const angle = (i / nombre) * 2 * PI;
      const c = ((i + 1) / nombre) * 2 * PI;
      for (let v = 0; v < 4; v++) {
        macon.stone(1, TM.STONE);
        macon.quad(
          cos(c) * rayon,
          v * 3.2,
          sin(c) * rayon,
          cos(angle) * rayon,
          v * 3.2,
          sin(angle) * rayon,
          cos(angle) * rayon,
          v * 3.2 + 3.2,
          sin(angle) * rayon,
          cos(c) * rayon,
          v * 3.2 + 3.2,
          sin(c) * rayon,
          cos((angle + c) / 2),
          0,
          sin((angle + c) / 2),
          0,
        );
      }

      slope(
        macon,
        [cos(angle) * rayon * 1.16, 12.6, sin(angle) * rayon * 1.16],
        [cos(c) * rayon * 1.16, 12.6, sin(c) * rayon * 1.16],
        [0.01, 18, 0.01],
        [-0.01, 18, 0],
        TM.TILE,
        1,
        0.08,
      );
    }
  }

  return macon.finish();
}

/** Pont de pierre et moulin. */
function bridge() {
  const macon = new Mason(641);
  const x = -47.5;
  const z0 = riverZ(x);
  const nombre = 5;
  const sp = 11;
  const L = nombre * sp;
  const y = -7.6;
  macon.f = { ox: x, oy: 0, oz: z0, sx: 0, sz: 1, dx: -1, dz: 0 };
  const liste = Array.from(
    { length: nombre },
    (_, i) => new Arch((i - 2) * sp, WATER - 3, WATER + 0.5, 4.1, 1.02),
  );
  for (const s of [-1, 1]) {
    macon.f = { ox: x + s * 2.9, oy: 0, oz: z0, sx: 0, sz: s, dx: -s, dz: 0 };
    macon.f.dx = -macon.f.sz * 1;
    macon.f.dz = 0;
    const As2 = liste.map(
      (element) => new Arch(element.s, element.y0, element.ys, element.a, 1.02),
    );
    macon.wall({
      s0: -L / 2 - 14,
      s1: L / 2 + 14,
      y0: WATER - 3,
      y1: y + 1,
      d0: -0.35,
      d1: 0.35,
      ops: As2.map((element) => element.hole(0.42)),
      t0: 0,
      t1: 1,
      ch: 0.45,
      sl: 0.9,
      front: 0,
      back: 0,
      top: 0,
    });
    for (const A of As2) {
      archRing(macon, A, profSmall(0.74, 0.5, 0.05, 2), { t0: 0, t1: 0.5, n: 9, segs: 1 });
    }
  }

  macon.f = { ox: x, oy: 0, oz: z0, sx: 0, sz: 1, dx: -1, dz: 0 };
  for (let i = 0; i <= nombre; i++) {
    const s = (i - nombre / 2) * sp;
    macon.block({
      s0: s - 1.3,
      s1: s + 1.3,
      y0: WATER - 3,
      y1: WATER + 1.6,
      d0: -4.6,
      d1: 4.6,
      t0: 0,
      t1: 0.6,
      ch: 0.5,
      sl: 1,
    });
  }

  macon.stone(1, MAT.PAVE);
  for (let i = 0; i < 24; i++) {
    macon.quad(
      lerp(-L / 2 - 14, L / 2 + 14, i / 24),
      y,
      2.7,
      lerp(-L / 2 - 14, L / 2 + 14, (i + 1) / 24),
      y,
      2.7,
      lerp(-L / 2 - 14, L / 2 + 14, (i + 1) / 24),
      y,
      -2.7,
      lerp(-L / 2 - 14, L / 2 + 14, i / 24),
      y,
      -2.7,
      0,
      1,
      0,
      0,
    );
  }

  for (const A of liste) {
    const m = 8;
    for (let k = 0; k < m; k++) {
      const angle = (PI * k) / m;
      const c = (PI * (k + 1)) / m;
      macon.stone(1, MAT.ASHLAR);
      macon.quad(
        A.s + cos(angle) * 4.1,
        A.ys + sin(angle) * 4.1,
        2.8,
        A.s + cos(c) * 4.1,
        A.ys + sin(c) * 4.1,
        2.8,
        A.s + cos(c) * 4.1,
        A.ys + sin(c) * 4.1,
        -2.8,
        A.s + cos(angle) * 4.1,
        A.ys + sin(angle) * 4.1,
        -2.8,
        -cos((angle + c) / 2),
        -sin((angle + c) / 2),
        0,
        0,
      );
    }
  }

  return macon.finish();
}

/** Petite église paroissiale. */
function parish(seed) {
  const macon = new Mason(seed);
  const g = -0.6;
  const T = 0.5;
  for (const s of [-1, 1]) {
    macon.f = frame(0, s * 4, s > 0 ? PI : 0);
    longWall(macon, 18, g, 7, T, [-6, -2, 2, 6], 3.6, 2, 0.4, 0, 4);
  }

  for (const s of [-1, 1]) {
    macon.f = frame(s * 9, 0, s > 0 ? -PI / 2 : PI / 2);
    const A = s < 0 ? new Arch(0, g + 0.1, 2, 1, 1.001) : null;
    macon.wall({
      s0: -4.4,
      s1: 4.4,
      y0: g,
      y1: 12,
      d0: -T,
      d1: T,
      ops: A ? [A.hole(0.02)] : [],
      clip: { s: 0, half: (y) => (y < 7 ? 9 : 4.6 * (1 - (y - 7) / 5)) },
      t0: 0,
      t1: 5,
      ch: 0.32,
      left: 0,
      right: 0,
    });
  }

  for (let q = 0; q < 4; q++) {
    const repere = frame(0, 0, (q * PI) / 2);
    macon.f = { ...repere, ox: 5 - repere.dx * 2.3, oz: -repere.dz * 2.3 };
    macon.wall({
      s0: -2.8,
      s1: 2.8,
      y0: 6,
      y1: 16,
      d0: -0.45,
      d1: 0.45,
      ops: [winR(macon, 0, 12.4, 2.2, 0.55, 0.45, 6).hole(0.2)],
      t0: 4,
      t1: 8,
      ch: 0.32,
      left: 0,
      right: 0,
      top: 0,
    });
  }

  return macon.finish();
}

function parishRoof(seed) {
  const macon = new Mason(seed);
  macon.f = frame(0, 0, 0);
  for (const s of [-1, 1]) {
    slope(
      macon,
      [-9.2, 6.8, s * 5.1],
      [9.2, 6.8, s * 5.1],
      [9.2, 12.2, 0],
      [-9.2, 12.2, 0],
      TM.TILE,
      1,
      0.12,
    );
  }

  for (let i = 0; i < 4; i++) {
    const angle = ((i - 0.5) * PI) / 2;
    const c = ((i + 0.5) * PI) / 2;
    const rayon = 4.5;
    slope(
      macon,
      [5 + rayon * cos(angle), 16, rayon * sin(angle)],
      [5 + rayon * cos(c), 16, rayon * sin(c)],
      [5.02, 25, 0],
      [4.98, 25, 0],
      TM.LEAD,
      1,
      0.08,
    );
  }

  return macon.finish();
}

const inPoly = (x, z, liste) => {
  let c = false;
  for (let i = 0, j = liste.length - 1; i < liste.length; j = i++) {
    if (
      liste[i][1] > z !== liste[j][1] > z &&
      x <
        ((liste[j][0] - liste[i][0]) * (z - liste[i][1])) / (liste[j][1] - liste[i][1]) +
          liste[i][0]
    ) {
      c = !c;
    }
  }

  return c;
};

export const inTown = (x, z) => inPoly(x, z, WALLS);
export class Town {
  constructor(rendu, mats, q = 1) {
    this.rendu = rendu;
    this.mats = mats;
    this.houses = [];
    /** Édifices de pierre de la ville, avec leurs modèles simplifiés (Monde.lod). */ this.pieces =
      [];
    this.q = q;
  }

  *build() {
    const rendu = this.rendu;
    const hasard = rng(77);
    const types = () => [
      // types de maisons
      house({ w: 5.2, d: 8.6, fl: 2, seed: 1, shop: true }),
      house({ w: 4.6, d: 9.4, fl: 3, seed: 2, jet: 0.34 }),
      house({ w: 6.4, d: 7.6, fl: 2, seed: 3, gable: false, stone: true }),
      house({ w: 5.8, d: 7.2, fl: 1, seed: 4, gable: false, roof: TM.THATCH }),
      house({ w: 5.4, d: 8.2, fl: 2, seed: 6, roof: TM.THATCH }),
      house({ w: 5.0, d: 9.0, fl: 3, seed: 8, stone: true, shop: true }),
    ];
    const liste = types();
    const L = deLoin(types);
    const D = [[5.2, 9.4], [4.6, 10.4], [6.4, 8.2], [5.8, 7.6], [5.4, 8.8], [5, 10]];
    yield;
    const lists = liste.map(() => []);
    const placed = [];
    const free = (x, z, w, d, ux, uz) => {
      for (const p of placed) {
        const dx = p.x - x;
        const dz = p.z - z;
        const R = (hypot(w, d) + hypot(p.w, p.d)) / 2;
        if (dx * dx + dz * dz > R * R) {
          continue;
        }

        let sep = false;
        for (const [ax, az] of [[ux, uz], [-uz, ux], [p.ux, p.uz], [-p.uz, p.ux]]) {
          const a = (abs(ux * ax + uz * az) * w) / 2 + (abs(-uz * ax + ux * az) * d) / 2;
          const b =
            (abs(p.ux * ax + p.uz * az) * p.w) / 2 + (abs(-p.uz * ax + p.ux * az) * p.d) / 2;
          if (abs(dx * ax + dz * az) > a + b - 0.15) {
            sep = true;
            break;
          }
        }

        if (!sep) {
          return false;
        }
      }

      return true;
    };

    const ok = (x, z) => {
      if (x > -84 && x < 88 && z > -72 && z < 82) {
        return false;
      }

      if (hypot(x + 92, z) < 24) {
        return false;
      }

      const dr = abs(z - riverZ(x));
      if (dr < riverW(x) + 13) {
        return false;
      }

      for (const [p, w] of ROADS) {
        for (let k = 0; k < p.length - 1; k++) {
          const distance = hypot(p[k + 1][0] - p[k][0], p[k + 1][1] - p[k][1]);
          const t = clamp(
            ((x - p[k][0]) * (p[k + 1][0] - p[k][0]) + (z - p[k][1]) * (p[k + 1][1] - p[k][1])) /
              (distance * distance),
          );
          if (
            hypot(lerp(p[k][0], p[k + 1][0], t) - x, lerp(p[k][1], p[k + 1][1], t) - z) <
            w / 2 + 3.2
          ) {
            return false;
          }
        }
      }

      return true;
    };

    for (const [pts, w, type] of ROADS) {
      const L = polyLen(pts);
      for (const side of [-1, 1]) {
        let s = 4 + hasard() * 4;
        while (s < L - 4) {
          const v = hasard() < 0.72 ? hasard.int(0, 5) : 0;
          const [hw, hd] = D[v];
          const p = pointAlong(pts, s + hw / 2);
          const town = inTown(p.x, p.z);
          const off = w / 2 + hd / 2 + 0.5 + hasard() * 0.7;
          const nx = -p.dz * side;
          const nz = p.dx * side;
          const x = p.x + nx * off;
          const z = p.z + nz * off;
          const far = hypot(x + 60, z);
          const pr = town
            ? 0.97
            : type
              ? clamp(0.75 - (far - 200) / 300)
              : clamp(0.4 - (far - 200) / 260);
          if (hasard() < pr && ok(x, z) && free(x, z, hw + 0.12, hd, p.dx, p.dz) && far < 620) {
            const angle = atan2(-nx, -nz);
            const y =
              min(
                height(x + (p.dx * hw) / 2, z + (p.dz * hw) / 2),
                height(x - (p.dx * hw) / 2, z - (p.dz * hw) / 2),
                height(x + (nx * hd) / 2, z + (nz * hd) / 2),
                height(x, z),
              ) - 0.12;
            const vv = town ? v : hasard() < 0.6 ? 3 : 4;
            lists[vv].push({ x, y, z, a: angle, sy: 0.94 + hasard() * 0.16, sx: 1, sz: 1 });
            placed.push({
              x,
              z,
              w: hw,
              d: hd,
              ux: p.dx,
              uz: p.dz,
              top: y + (liste[vv].geo.boundingBox?.max.y ?? 9),
            });
            s += hw + 0.15 + (town ? (hasard() < 0.12 ? 3 : 0) : hasard() * 14);
          } else {
            s += 2.5;
          }
        }
      }

      yield;
    }

    // arrière-cours : granges et appentis
    const cours = () => [
      barn({ w: 6.5, l: 11, seed: 11 }),
      barn({ w: 5, l: 8, seed: 12, roof: TM.TILE }),
    ];
    const bn = cours();
    const bl2 = deLoin(cours);
    const bl = [[], []];
    for (let i = 0; i < 620 && bl[0].length + bl[1].length < 95; i++) {
      const x = -290 + hasard() * 470;
      const z = -290 + hasard() * 480;
      if (!inTown(x, z) && hasard() < 0.7) {
        continue;
      }

      const k = hasard() < 0.4 ? 0 : 1;
      const w = k ? 8 : 11;
      const d = k ? 5 : 6.5;
      const angle = hasard() * PI;
      const ux = cos(angle);
      const uz = -sin(angle);
      if (
        !ok(x, z) ||
        !ok(x + 6, z) ||
        !ok(x - 6, z) ||
        !free(x, z, w + 2, d + 2, ux, uz) ||
        abs(z - riverZ(x)) < 34
      ) {
        continue;
      }

      bl[k].push({ x, y: height(x, z) - 0.2, z, a: angle });
      placed.push({ x, z, w, d, ux, uz });
    }

    this.placed = placed;
    lists.forEach((list, i) => {
      if (list.length) {
        this.houses.push(
          new Semis(rendu, liste[i].geo, list, {
            loin: L[i].geo,
            shadow: [1, 2],
            material: instancedCraft(),
          }),
        );
      }
    });
    bl.forEach((element, i) => {
      if (element.length) {
        new Semis(rendu, bn[i].geo, element, {
          loin: bl2[i].geo,
          shadow: [2],
          material: instancedCraft(),
        });
      }
    });
    this.count = placed.length;
    yield;
    const leger = rendu.q.leger;
    const st = (part, x, z, a, mat, y = 0, sh = [1, 2]) => {
      if (leger && mat === 'stone') {
        const g = resserre(part.coarse);
        for (const k of ['geo', 'done', 'coarse', 'mid']) {
          part[k]?.dispose();
        }

        part = { ...part, geo: g, done: g, coarse: g, mid: null };
      }

      const maillage = new THREE.Mesh(part.geo, this.mats[mat]);
      this.fix(maillage, part, x, y, z, a, 2);
      rendu.add(maillage, { shadow: sh });
      if (mat === 'stone' && part.coarse !== part.geo) {
        maillage.userData.full = part.geo;
        maillage.userData.coarse = part.coarse;
        this.pieces.push({ m: maillage, part, prog: 2, p: { mat } });
      }

      return maillage;
    };

    st(ramparts(), 0, 0, 0, 'craft', 0, [2]);
    yield;
    st(palace().finish(), 0, 0, 0, 'stone');
    st(palaceRoof().finish(), 0, 0, 0, 'craft');
    yield;
    st(bridge(), 0, 0, 0, 'stone', 0, [2]);
    for (const [x, z, a, s] of [[-178, 86, 0.3, 651], [-60, -190, -0.4, 653]]) {
      const y = height(x, z);
      st(parish(s), x, z, a, 'stone', y, [2]);
      st(parishRoof(s + 1), x, z, a, 'craft', y, [2]);
    }

    yield;
  }

  fix(m, part, x, y, z, angle, prog, seed = 0.37) {
    m.matrixAutoUpdate = false;
    m.matrixWorldAutoUpdate = false;
    const cosinus = cos(angle);
    const sinus = sin(angle);
    const elements = m.matrixWorld.elements;
    elements[0] = cosinus;
    elements[2] = -sinus;
    elements[8] = sinus;
    elements[10] = cosinus;
    elements[12] = x;
    elements[13] = y;
    elements[14] = z;
    elements[1] = prog;
    elements[9] = seed;
    elements[5] = 1.02;
    const k = part.geo.boundingSphere.center;
    m.ws = new THREE.Sphere(
      new THREE.Vector3(cosinus * k.x + sinus * k.z + x, k.y + y, -sinus * k.x + cosinus * k.z + z),
      part.geo.boundingSphere.radius + 1,
    );
  }
}
