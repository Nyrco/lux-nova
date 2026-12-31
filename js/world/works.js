import * as THREE from 'three';
import { Mason, frame, workAt } from '../arch/builder.js';
import { beam } from '../arch/roof.js';
import { M, W, R2, GND, HEMI } from '../arch/cathedral.js';
import { TW, levels } from '../arch/west.js';
import { clamp, lerp, damp, rng, smooth } from '../core/util.js';
import { Pool, freeCraft } from './pool.js';
const { PI, cos, sin, hypot, abs, max, min, floor, ceil, round, atan2, sqrt } = Math;

// Ouvrages provisoires : échafaudages de perches, cintres de charpentier, engins de levage.
export const WM = {
  OAK: 0,
  IRON: 3,
  ROPE: 7,
  CLOTH: 8,
  STONE: 13,
  CUT: 15,
  EARTH: 16,
  HAY: 17,
  BARK: 18,
  EMBER: 19,
  HIDE: 20,
  WATER: 21,
  WICKER: 22,
  LIME: 23,
};
export const LIFT = 1.9;

/** Bois rond entre deux points. */
export function pole(b, a, c, r0, r1, t, mat = WM.BARK, n = 6, caps = true) {
  const fin = b.fin;
  if (max(r0, r1) > 0.05) {
    b.fin = 0;
  }

  const liste = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const distance = hypot(...liste) || 1e-3;
  const u = liste.map((x) => x / distance);
  const e = abs(u[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  let p = [u[1] * e[2] - u[2] * e[1], u[2] * e[0] - u[0] * e[2], u[0] * e[1] - u[1] * e[0]];
  const pl = hypot(...p);
  p = p.map((x) => x / pl);
  const q = [u[1] * p[2] - u[2] * p[1], u[2] * p[0] - u[0] * p[2], u[0] * p[1] - u[1] * p[0]];
  b.stone(t, mat);
  const liste2 = [];
  const liste3 = [];
  for (let i = 0; i <= n; i++) {
    const an = (i / n) * 2 * PI;
    const x = cos(an);
    const y = sin(an);
    const N = [0, 1, 2].map((k) => p[k] * x + q[k] * y);
    const w = (i / n) * 2 * PI * r0;
    liste2.push(b.v(a[0] + N[0] * r0, a[1] + N[1] * r0, a[2] + N[2] * r0, ...N, 0, w + 0.1, 1, 1));
    liste3.push(
      b.v(
        c[0] + N[0] * r1,
        c[1] + N[1] * r1,
        c[2] + N[2] * r1,
        ...N,
        min(3.9, distance),
        w + 0.1,
        1,
        1,
      ),
    );
  }

  for (let i = 0; i < n; i++) {
    b.quadI(liste2[i], liste2[i + 1], liste3[i + 1], liste3[i], 0);
  }

  if (caps) {
    for (const [o, s, r] of [[a, -1, r0], [c, 1, r1]]) {
      const N = u.map((x) => x * s);
      const m = b.v(o[0], o[1], o[2], ...N, 0, 0, 1, 1);
      let pr = -1;
      for (let i = 0; i <= n; i++) {
        const an = (i / n) * 2 * PI;
        const k = [0, 1, 2].map((j) => o[j] + (p[j] * cos(an) + q[j] * sin(an)) * r);
        const v = b.v(k[0], k[1], k[2], ...N, 0.1, 0.1, 1, 1);
        if (i) {
          b.tri(m, pr, v, 0);
        }

        pr = v;
      }
    }
  }

  b.fin = fin;
}

const lash = (macon, x, y, z, ax, t) => {
  const r = 0.085;
  const h = 0.1;
  const d = ax === 'x' ? [h, 0, 0] : ax === 'z' ? [0, 0, h] : [0, h, 0];
  pole(
    macon,
    [x - d[0], y - d[1], z - d[2]],
    [x + d[0], y + d[1], z + d[2]],
    r,
    r,
    t,
    WM.ROPE,
    6,
    false,
  );
};

/**
 * Un étage d'échafaudage : une file de perches, des boulins fichés dans le mur, un plancher de
 * claies. z=0 au mur, +z vers le vide.
 */
function scafGeo(k) {
  const macon = new Mason(700 + k);
  const alea = macon.r;
  const L = M;
  const D = 1.32;
  const H = LIFT;
  const j = (s) => (alea() - 0.5) * s;
  macon.f = frame(0, 0, 0);
  for (const x of [-L / 2 + 0.12, 0]) {
    pole(
      macon,
      [x + j(0.05), -0.12, D + j(0.03)],
      [x + j(0.05), H + 0.28, D + j(0.03)],
      0.066,
      0.056,
      0,
    );
    lash(macon, x, H - 0.02, D, 'y', 0.3);
  }

  pole(
    macon,
    [-L / 2 - 0.1, H - 0.1 + j(0.05), D - 0.1],
    [L / 2 + 0.1, H - 0.1 + j(0.05), D - 0.1],
    0.055,
    0.046,
    0.22,
  );
  for (let i = 0; i < 4; i++) {
    const x = lerp(-L / 2 + 0.3, L / 2 - 0.9, i / 3) + j(0.1);
    pole(
      macon,
      [x, H - 0.03, -0.28],
      [x + j(0.05), H - 0.02, D + 0.22],
      0.05,
      0.045,
      0.34 + i * 0.03,
      WM.BARK,
      5,
    );
  }

  if (k % 2) {
    pole(macon, [-L / 2 + 0.1, 0.1, D + 0.1], [0, H, D + 0.1], 0.045, 0.04, 0.46, WM.BARK, 5);
  } else {
    pole(macon, [L / 2 - 0.1, 0.05, D + 0.1], [0.05, H, D + 0.1], 0.045, 0.04, 0.46, WM.BARK, 5);
  }

  for (let i = 0; i < 3; i++) {
    const x0 = lerp(-L / 2, L / 2, i / 3) + 0.02;
    const x1 = lerp(-L / 2, L / 2, (i + 1) / 3) - 0.02;
    const y = H + 0.02 + j(0.02);
    macon.stone(0.55 + i * 0.1, k === 1 && i === 1 ? WM.OAK : WM.WICKER);
    macon.box(x0, x1, y, y + 0.055, 0.05, D - 0.12, [0, 0, 0, 0, 0, 0]);
  }

  if (k === 0) {
    macon.stone(0.9, WM.OAK);
    macon.box(-L / 2 + 0.2, L / 2 - 0.4, H + 0.08, H + 0.12, D - 0.5, D - 0.28, [0, 0, 0, 0, 0, 0]);
  }

  macon.stone(1, WM.OAK);
  return macon.finish();
}

/** Consoles d'un échafaudage suspendu. */
function brackGeo() {
  const macon = new Mason(710);
  const L = M;
  const D = 1.32;
  macon.f = frame(0, 0, 0);
  for (const x of [-L / 2 + 0.12, 0]) {
    pole(macon, [x, -1.55, -0.2], [x, 0, D + 0.02], 0.07, 0.06, 0);
    pole(macon, [x, -0.02, -0.3], [x, -0.02, D + 0.2], 0.065, 0.055, 0.2);
    lash(macon, x, -0.02, D, 'y', 0.4);
  }

  pole(macon, [-L / 2, -0.02, D - 0.1], [L / 2, -0.02, D - 0.1], 0.05, 0.045, 0.5);
  for (let i = 0; i < 3; i++) {
    macon.stone(0.7 + i * 0.1, WM.WICKER);
    macon.box(
      lerp(-L / 2, L / 2, i / 3) + 0.02,
      lerp(-L / 2, L / 2, (i + 1) / 3) - 0.02,
      0.06,
      0.115,
      0.05,
      D - 0.12,
      [0, 0, 0, 0, 0, 0],
    );
  }

  macon.stone(1, WM.OAK);
  return macon.finish();
}

export function ladderGeo(h = 2.5, w = 0.42) {
  const macon = new Mason(712);
  macon.f = frame(0, 0, 0);
  for (const s of [-1, 1]) {
    pole(macon, [(s * w) / 2, 0, 0], [((s * w) / 2) * 0.86, h, 0], 0.032, 0.026, 0, WM.OAK, 5);
  }

  const nombre = round(h / 0.29);
  for (let i = 1; i < nombre; i++) {
    pole(
      macon,
      [-w / 2, i * 0.29, 0],
      [w / 2, i * 0.29, 0],
      0.018,
      0.018,
      0.3 + i * 0.03,
      WM.OAK,
      4,
      false,
    );
  }

  macon.stone(1, WM.OAK);
  return macon.finish();
}

// Où dresser les échafaudages : s = côté (+1 intérieur, -1 extérieur), d = recul, L = longueur, n =
// nombre de modules, b = pied.
const nave = { s: 1, d: 1.18, L: M, b: 'O' };
const naveH = { s: 1, d: 1.18, L: M, b: 'T', sus: 1 };
const hemi = { s: 1, d: 1.22, L: 3.75, b: 'O' };
const hemiH = { s: 1, d: 1.22, L: 3.75, b: 'T', sus: 1 };
const front = [{ s: -1, d: 4.0, L: TW, n: 2, b: 'G' }];
const SC = {
  aisleWall: [
    { s: -1, d: 0.92, L: 4.7, b: 'G' },
    { s: 1, d: 0.9, L: M, b: 'O' },
  ],
  tribWall: [{ s: -1, d: 0.92, L: 4.7, b: 'G' }],
  ambWall: [{ s: 1, d: 0.95, L: 6.4, b: 'O' }],
  ambWallG: [{ s: 1, d: 0.95, L: 6.4, b: 'G' }],
  tribWallH: [{ s: -1, d: 0.85, L: 5.4, b: 'T', sus: 1 }],
  arcade: [nave],
  pier: [
    { ...nave, x: M / 2 },
    { ...nave, x: -M / 2 },
  ],
  tribune: [nave],
  tri: [naveH],
  cle: [naveH, { s: -1, d: 0.82, L: 5.1, b: 'E' }],
  arcadeH: [hemi],
  tribuneH: [hemi],
  triH: [hemiH],
  cleH: [hemiH, { s: -1, d: 0.85, L: 3.5, b: 'E' }],
  culee: [
    { s: -1, d: 2.62, L: 1.9, b: 'G' },
    { s: -1, d: 0.72, L: 2.0, b: 'E2', side: 1 },
    { s: -1, d: 0.72, L: 2.0, b: 'E2', side: -1 },
  ],
  transWall: [
    { s: -1, d: 1.0, L: 5.0, b: 'G' },
    { s: 1, d: 1.05, L: M, b: 'O' },
  ],
  transEnd: [
    { s: -1, d: 2.3, L: 11.4, n: 2, b: 'G' },
    { s: 1, d: 1.05, L: 11, n: 2, b: 'O' },
  ],
  gable: [{ s: -1, d: 2.3, L: 11.4, n: 2, b: 'G' }],
  front0: front,
  front0s: front,
  gal: front,
  roseWall: front,
  lancWall: front,
  openGal: front,
  openGalT: front,
  towerSide: [{ s: -1, d: 1.2, L: 9.6, n: 2, b: 'G' }],
  openGalS: [{ s: -1, d: 1.2, L: 9.6, n: 2, b: 'G' }],
  xPier: [
    { s: 1, d: 1.25, L: 2.3, b: 'O' },
    { s: -1, d: 1.25, L: 2.3, b: 'O' },
  ],
};
SC.flyer = [1, -1].map((e) => ({
  s: 1,
  side: e,
  dx: 0.38,
  lz: W / 2 - 0.1,
  L: 5.0,
  b: 'F',
  sus: 1,
}));
const bel = [0, 1, 2, 3].map((q) => ({
  s: 1,
  d: 7.45,
  L: 11.4,
  n: 2,
  b: 'V',
  sus: 1,
  rot: (q * PI) / 2,
}));
SC.belfry = bel;
const chap = [0, 1, 2, 3, 4].map((i) => ({
  s: 1,
  d: 4.05,
  L: 2.35,
  b: 'G',
  rot: PI + ((i + 0.5) / 5) * PI,
  fan: true,
}));
SC.chapel = chap;

// ── Cintres ──────────────────────────────────────────────────────────────────
/**
 * Charpente provisoire portant les arcs et les ogives, déduite du tracé même des pierres. floorY :
 * où poser les étais.
 */
export function centering(forms, floorY) {
  const macon = new Mason(720);
  const O = WM.OAK;
  for (const form of forms) {
    macon.f = { ...form.f };
    if (form.kind === 'arc') {
      const { A, d, w } = form;
      const two = w > 0.8;
      const zs = two ? [d - w / 2 + 0.16, d + w / 2 - 0.16] : [d];
      const nombre = max(3, round(A.arcLen() / 0.75));
      const foot = max(floorY ?? -99, A.y0 > floorY + 9 ? A.y0 : (floorY ?? A.y0));
      for (const z of zs) {
        for (const s of [-1, 1]) {
          const P = A.arcPos(s);
          for (let i = 0; i < nombre; i++) {
            const p = P(i / nombre, -0.12);
            const q = P((i + 1) / nombre, -0.12);
            beam(macon, [p[0], p[1], z], [q[0], q[1], z], 0.07, 0.2, 3 + i / nombre, O);
          }

          const x = A.s + s * (A.a - 0.16);
          if (form.rose) {
            const u = form.rose * 0.72;
            const v = Math.sqrt(form.rose * form.rose - u * u) - 0.06;
            beam(
              macon,
              [A.s + s * u, A.ys - v, z],
              [A.s + s * u, A.ys + 0.05, z],
              0.15,
              0.15,
              1,
              O,
            );
            beam(
              macon,
              [A.s + s * 0.12, A.ys - form.rose + 0.1, z],
              [A.s + s * u * 0.96, A.ys - 0.04, z],
              0.12,
              0.12,
              1.4,
              O,
            );
          } else {
            beam(macon, [x, foot, z], [x, A.ys + 0.05, z], 0.15, 0.15, 1, O);
          }

          const h = P(0.5, -0.2);
          beam(macon, [A.s, A.ys + 0.12, z], [h[0], h[1], z], 0.1, 0.1, 2.6, O);
        }

        beam(
          macon,
          [A.s - A.a + 0.08, A.ys + 0.02, z],
          [A.s + A.a - 0.08, A.ys + 0.02, z],
          0.12,
          0.18,
          2,
          O,
        );
        beam(macon, [A.s, A.ys, z], [A.s, A.apex - 0.2, z], 0.12, 0.12, 2.4, O);
      }

      if (two) {
        const k = max(4, round(A.arcLen() / 0.42));
        for (const s of [-1, 1]) {
          for (let i = 0; i < k; i++) {
            const p = A.arcPos(s)((i + 0.6) / k, -0.03);
            beam(
              macon,
              [p[0], p[1], d - w / 2 + 0.04],
              [p[0], p[1], d + w / 2 - 0.04],
              0.13,
              0.05,
              4.2 + (i / k) * 0.6,
              O,
            );
          }
        }
      }
    } else {
      const { rib, half, key, ys, edges, skip } = form;
      const high = ys > 12.5 && floorY < ys - 6;
      const low = (point, ux, uz, y0, cv, st, f, o = 0.14) => {
        const l = f * (st + cv.len);
        if (l < st) {
          return [point.x + ux * o, y0 + l, point.z + uz * o];
        }

        const p = cv((l - st) / cv.len);
        return [
          point.x + ux * (p[0] + p[3] * o), y0 + st + p[1] - p[2] * o,
          point.z + uz * (p[0] + p[3] * o),
        ];
      };

      const yb = ys - 0.15;
      const run = (point, ux, uz, y0, cv, st, longueur, end) => {
        const nombre = max(4, round((cv.len + st) / 1.0));
        let p = low(point, ux, uz, y0, cv, st, 0);
        for (let i = 1; i <= nombre; i++) {
          const q = low(point, ux, uz, y0, cv, st, i / nombre);
          beam(macon, p, q, 0.13, 0.24, 3 + i / nombre, O);
          p = q;
        }

        const e = [point.x + ux * longueur, yb, point.z + uz * longueur];
        if (longueur > 1.4) {
          beam(macon, [point.x + ux * 0.15, yb, point.z + uz * 0.15], e, 0.14, 0.2, 2, O);
          for (const f of [0.45, 0.7, 0.9]) {
            const q = low(point, ux, uz, y0, cv, st, f, 0.26);
            beam(
              macon,
              [lerp(point.x, e[0], f * 0.8), yb, lerp(point.z, e[2], f * 0.8)],
              q,
              0.1,
              0.11,
              2.6,
              O,
            );
          }
        }
      };

      rib.forEach((element, i) => {
        if (!(skip && skip[i])) {
          run(element.c, element.ux, element.uz, element.y0, element.cv, 0, element.L);
        }
      });
      half.forEach(([h0, h1, e]) => {
        if (!e.kind || e.skip) {
          return;
        }

        for (const h of [h0, h1]) {
          run(h.q, h.ux, h.uz, h.y0, h.cv, h.st, h.L);
        }
      });
      beam(
        macon,
        [key.x, high ? yb : floorY, key.z],
        [key.x, key.y - 0.42, key.z],
        0.26,
        0.26,
        1.6,
        O,
      );
      half.forEach((H, i) => {
        if (H[2].skip) {
          return;
        }

        for (let sd = 0; sd < 2; sd++) {
          const h = H[sd];
          const r = rib[(i + sd) % rib.length];
          for (const u of [0.3, 0.45, 0.6, 0.75, 0.88]) {
            const p = h.P(u);
            const q = r.P(u);
            beam(macon, [p[0], p[1] - 0.1, p[2]], [q[0], q[1] - 0.1, q[2]], 0.16, 0.05, 4 + u, O);
          }
        }
      });
      const liste = rib.map((element) => element.c);
      let x0 = 1e9;
      let x1 = -1e9;
      let z0 = 1e9;
      let z1 = -1e9;
      for (const point of liste) {
        x0 = min(x0, point.x);
        x1 = max(x1, point.x);
        z0 = min(z0, point.z);
        z1 = max(z1, point.z);
      }

      if (high) {
        // plancher de travail à la naissance des voûtes, porté par des poutres d'un mur à l'autre
        const span = (z) => {
          let a = 1e9;
          let c = -1e9;
          for (let i = 0; i < liste.length; i++) {
            const point = liste[i];
            const q = liste[(i + 1) % liste.length];
            if ((point.z - z) * (q.z - z) <= 0 && abs(point.z - q.z) > 1e-4) {
              const x = lerp(point.x, q.x, (z - point.z) / (q.z - point.z));
              a = min(a, x);
              c = max(c, x);
            }
          }

          return [a, c];
        };

        const nb = max(3, round((x1 - x0) / 2.6));
        for (let i = 0; i <= nb; i++) {
          const x = lerp(x0 + 0.3, x1 - 0.3, i / nb);
          let a = 1e9;
          let c = -1e9;
          for (let z = z0 + 0.02; z < z1; z += 0.1) {
            const s = span(z);
            if (x > s[0] && x < s[1]) {
              a = min(a, z);
              c = max(c, z);
            }
          }

          if (c > a) {
            beam(
              macon,
              [x, yb - 0.28, a - 0.5],
              [x, yb - 0.28, c + 0.5],
              0.28,
              0.32,
              0.2 + (i / nb) * 0.5,
              O,
            );
          }
        }

        const nz = round((z1 - z0) / 0.42);
        for (let j = 0; j < nz; j++) {
          const z = lerp(z0, z1, (j + 0.5) / nz);
          const [a, c] = span(z);
          if (c - a < 0.5) {
            continue;
          }

          const m = max(1, round((c - a) / 3.7));
          for (let i = 0; i < m; i++) {
            if ((j * 7 + i * 3) % 17 === 5) {
              continue;
            }

            macon.stone(0.8 + (j / nz) * 0.6, O);
            macon.box(
              lerp(a, c, i / m) + 0.01,
              lerp(a, c, (i + 1) / m) - 0.01,
              yb - 0.12,
              yb - 0.07,
              z - 0.19,
              z + 0.19,
              [0, 0, 0, 0, 0, 0],
            );
          }
        }
      } else {
        for (const point of liste) {
          const k = 0.22;
          const dx = key.x - point.x;
          const dz = key.z - point.z;
          const distance = hypot(dx, dz);
          beam(
            macon,
            [point.x + (dx / distance) * k, floorY, point.z + (dz / distance) * k],
            [point.x + (dx / distance) * k, yb + 0.1, point.z + (dz / distance) * k],
            0.16,
            0.16,
            1,
            O,
          );
        }
      }
    }
  }

  macon.stone(5, O);
  return macon.finish();
}

/** Hauteur du sol sous les cintres d'un élément. */
const formFloor = (key, dims) =>
  /U$|tribune|tribWall/i.test(key)
    ? dims.yT
    : /^(arcade|aisleV|ambV|ambWall|chapel|aisleWall|towerInner|towerBack|front0|transEnd|transWall)/.test(
          key,
        )
      ? 0
      : -999;

// ── Engins de levage ─────────────────────────────────────────────────────────
const free = () => freeCraft();

function wheelGeo(R = 2.05, w = 1.15) {
  const macon = new Mason(730);
  macon.f = frame(0, 0, 0);
  const nombre = 16;
  const P = (i, rayon) => {
    const angle = (i / nombre) * 2 * PI;
    return [cos(angle) * rayon, sin(angle) * rayon];
  };

  for (const z of [-w / 2, w / 2]) {
    for (let i = 0; i < nombre; i++) {
      const p = P(i, R);
      const q = P(i + 1, R);
      beam(macon, [p[0], p[1], z], [q[0], q[1], z], 0.09, 0.2, 1);
    }

    for (let i = 0; i < 4; i++) {
      const p = P(i * 2 + 0.5, R - 0.05);
      const q = P(i * 2 + 8.5, R - 0.05);
      beam(
        macon,
        [p[0], p[1], z + 0.02 * (i % 2)],
        [q[0], q[1], z + 0.02 * (i % 2)],
        0.08,
        0.13,
        1,
      );
    }
  }

  const m = 40;
  for (let i = 0; i < m; i++) {
    const angle = (i / m) * 2 * PI;
    const r = R - 0.02;
    macon.stone(1, WM.OAK);
    const cosinus = cos(angle);
    const sinus = sin(angle);
    const hw = ((PI * r) / m) * 0.86;
    const V = (rr, u, z, nx, ny) =>
      macon.v(
        cosinus * rr - sinus * u,
        sinus * rr + cosinus * u,
        z,
        nx,
        ny,
        0,
        u + hw,
        z + w / 2,
        1,
        1,
      );
    for (const [rr, sg] of [[r, -1], [r + 0.035, 1]]) {
      macon.quadI(
        V(rr, -hw, -w / 2, cosinus * sg, sinus * sg),
        V(rr, hw, -w / 2, cosinus * sg, sinus * sg),
        V(rr, hw, w / 2, cosinus * sg, sinus * sg),
        V(rr, -hw, w / 2, cosinus * sg, sinus * sg),
        0,
      );
    }
  }

  pole(macon, [0, 0, -w / 2 - 0.55], [0, 0, w / 2 + 0.95], 0.16, 0.16, 1, WM.OAK, 10);
  pole(macon, [0, 0, w / 2 + 0.15], [0, 0, w / 2 + 0.75], 0.215, 0.215, 1, WM.ROPE, 12);
  return macon.finish();
}

function winchGeo() {
  const macon = new Mason(732);
  macon.f = frame(0, 0, 0);
  pole(macon, [0, 0, -0.85], [0, 0, 0.85], 0.13, 0.13, 1, WM.OAK, 10);
  pole(macon, [0, 0, -0.3], [0, 0, 0.3], 0.175, 0.175, 1, WM.ROPE, 12);
  for (const z of [-0.68, 0.68]) {
    for (const angle of [0, PI / 2]) {
      pole(
        macon,
        [cos(angle) * 0.62, sin(angle) * 0.62, z],
        [-cos(angle) * 0.62, -sin(angle) * 0.62, z],
        0.03,
        0.03,
        1,
        WM.OAK,
        5,
      );
    }
  }

  return macon.finish();
}

function craneBase() {
  const macon = new Mason(734);
  macon.f = frame(0, 0, 0);
  for (const s of [-1, 1]) {
    beam(macon, [-2.3, 0.14, s * 1.5], [2.3, 0.14, s * 1.5], 0.3, 0.28, 1);
    beam(macon, [s * 1.5, 0.36, -2.3], [s * 1.5, 0.36, 2.3], 0.28, 0.22, 1);
  }

  for (let i = 0; i < 11; i++) {
    macon.stone(1, WM.OAK);
    const x = -2.05 + i * 0.41;
    macon.box(x - 0.19, x + 0.19, 0.47, 0.53, -2.1, 2.1, [0, 0, 0, 0, 0, 0]);
  }

  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    beam(macon, [x * 1.5, 0.5, z * 1.5], [x * 0.26, 2.7, z * 0.26], 0.18, 0.2, 1);
  }

  for (const s of [-1, 1]) {
    beam(macon, [-0.4, 2.68, s * 0.33], [0.4, 2.68, s * 0.33], 0.14, 0.22, 1);
    beam(macon, [s * 0.33, 2.68, -0.4], [s * 0.33, 2.68, 0.4], 0.14, 0.22, 1);
  }

  return macon.finish();
}

/**
 * Étage de tour de bois portant une grue (4,4 m de côté, 3,2 m de haut), et plancher posé d'un mur
 * à l'autre.
 */
export const TOWH = 3.2;

function towerGeo() {
  const macon = new Mason(735);
  const H = TOWH;
  const q = 2.05;
  macon.f = frame(0, 0, 0);
  for (const x of [-q, q]) {
    for (const z of [-q, q]) {
      beam(macon, [x, 0, z], [x, H, z], 0.24, 0.24, 0.2);
    }
  }

  for (const s of [-1, 1]) {
    beam(macon, [-q - 0.2, H - 0.16, s * q], [q + 0.2, H - 0.16, s * q], 0.2, 0.22, 0.5);
    beam(macon, [s * q, H - 0.36, -q - 0.2], [s * q, H - 0.36, q + 0.2], 0.2, 0.2, 0.5);
    beam(macon, [-q, 0.15, s * (q + 0.02)], [q, H - 0.4, s * (q + 0.02)], 0.12, 0.14, 0.7);
    beam(macon, [q, 0.15, s * (q - 0.1)], [-q, H - 0.4, s * (q - 0.1)], 0.12, 0.14, 0.7);
    beam(macon, [s * (q + 0.02), 0.15, -q], [s * (q + 0.02), H - 0.4, q], 0.12, 0.14, 0.8);
  }

  return macon.finish();
}

function deckGeo() {
  const macon = new Mason(738);
  macon.f = frame(0, 0, 0);
  for (const x of [-2.2, -0.75, 0.75, 2.2]) {
    beam(macon, [x, -0.16, -6.9], [x, -0.16, 6.9], 0.26, 0.3, 0.3);
  }

  for (let i = 0; i < 34; i++) {
    macon.stone(0.5 + (i / 34) * 0.5, WM.OAK);
    const z = -6.8 + i * 0.41;
    macon.box(-2.7, 2.7, 0.0, 0.06, z - 0.19, z + 0.19, [0, 0, 0, 0, 0, 0]);
  }

  return macon.finish();
}

/** Partie tournante : mât, volée, contrefiche. La volée pointe vers +x. */
function craneTop(wheel) {
  const macon = new Mason(736);
  const J = 5.9;
  const H = 6.6;
  macon.f = frame(0, 0, 0);
  beam(macon, [0, 0.5, 0], [0, H + 0.9, 0], 0.38, 0.38, 1);
  beam(macon, [-1.7, H, 0], [J + 0.25, H + 0.55, 0], 0.24, 0.3, 1);
  beam(macon, [0.1, H - 2.6, 0], [J * 0.62, H + 0.22, 0], 0.18, 0.22, 1);
  for (const s of [-1, 1]) {
    beam(macon, [0.05, H + 0.85, s * 0.12], [J - 0.3, H + 0.62, s * 0.02], 0.05, 0.06, 1, WM.IRON);
  }

  beam(macon, [-1.6, H - 0.02, 0], [-0.05, H - 1.7, 0], 0.15, 0.18, 1);
  for (const [x, y] of [[J, H + 0.34], [0.25, H + 0.86]]) {
    pole(macon, [x, y, -0.07], [x, y, 0.07], 0.19, 0.19, 1, WM.OAK, 12);
    pole(macon, [x, y, -0.16], [x, y, 0.16], 0.03, 0.03, 1, WM.IRON, 6);
    for (const s of [-1, 1]) {
      beam(macon, [x, y - 0.3, s * 0.11], [x, y + 0.3, s * 0.11], 0.1, 0.05, 1);
    }
  }

  if (wheel) {
    const cx = -2.55;
    const cy = 2.95;
    const z = 0.72;
    for (const s of [-1, 1]) {
      beam(macon, [-0.1, 1.1, s * 0.3], [cx - 0.3, 1.0, s * z], 0.16, 0.22, 1);
      beam(macon, [cx, 0.75, s * z * 1.18], [cx, cy + 0.25, s * z * 1.18], 0.2, 0.2, 1);
      beam(macon, [-0.1, 4.5, s * 0.25], [cx, cy + 0.2, s * z * 1.18], 0.14, 0.18, 1);
    }

    beam(macon, [cx, 1.0, -z * 1.3], [cx, 1.0, z * 1.3], 0.2, 0.2, 1);
    pole(macon, [cx + 0.1, cy + 0.2, 0], [0.1, H + 1.02, 0], 0.02, 0.02, 1, WM.ROPE, 5, false);
  } else {
    const cx = -1.05;
    const cy = 1.35;
    for (const s of [-1, 1]) {
      beam(macon, [cx, 0.5, s * 0.52], [cx, cy + 0.2, s * 0.52], 0.14, 0.16, 1);
      beam(macon, [cx, 0.62, s * 0.52], [-0.1, 0.62, s * 0.2], 0.12, 0.14, 1);
      beam(macon, [cx, cy + 0.1, s * 0.52], [-0.1, 2.2, s * 0.2], 0.1, 0.12, 1);
    }

    pole(macon, [cx + 0.1, cy + 0.15, 0], [0.1, H + 1.02, 0], 0.02, 0.02, 1, WM.ROPE, 5, false);
  }

  pole(macon, [0.3, H + 1.04, 0], [J, H + 0.54, 0], 0.02, 0.02, 1, WM.ROPE, 5, false);
  return macon.finish();
}

const ropeGeo = () => {
  const macon = new Mason(738);
  macon.f = frame(0, 0, 0);
  pole(macon, [0, 0, 0], [0, 1, 0], 0.022, 0.022, 1, WM.ROPE, 5, false);
  return macon.finish();
};

export const LOADS = {
  bloc: () => {
    const macon = new Mason(740);
    macon.f = frame(0, 0, 0);
    macon.stone(1, WM.CUT);
    macon.box(-0.46, 0.46, -1.05, -0.6, -0.27, 0.27, [0, 0, 0, 0, 0, 0]);
    for (const s of [-1, 1]) {
      pole(macon, [0, 0, 0], [s * 0.47, -0.6, 0], 0.016, 0.016, 1, WM.ROPE, 4, false);
      pole(macon, [s * 0.47, -0.6, 0], [s * 0.47, -0.92, 0], 0.02, 0.02, 1, WM.IRON, 4, false);
    }

    return macon.finish();
  },
  corbeille: () => {
    const macon = new Mason(741);
    macon.f = frame(0, 0, 0);
    const st = [
      [0.3, -0.95, 0.3, -1], [0.33, -0.92, 1, -0.2], [0.4, -0.52, 1, -0.2], [0.4, -0.5, 0, 1],
      [0.36, -0.52, -1, 0.2],
    ];
    macon.stone(1, WM.WICKER);
    macon.lathe(0, 0, [st], { n: 12, g: 0 });
    macon.stone(1, WM.LIME);
    macon.lathe(
      0,
      0,
      [[[0.36, -0.55, 0.2, 1], [0.001, -0.48, 0, 1]]],
      { n: 10, g: 0 },
    );
    for (let i = 0; i < 3; i++) {
      const angle = i * 2.094;
      pole(
        macon,
        [0, 0, 0],
        [cos(angle) * 0.39, -0.52, sin(angle) * 0.39],
        0.012,
        0.012,
        1,
        WM.ROPE,
        4,
        false,
      );
    }

    return macon.finish();
  },
  bois: () => {
    const macon = new Mason(742);
    macon.f = frame(0, 0, 0);
    for (const [y, z] of [[-0.95, -0.14], [-0.95, 0.14], [-0.7, 0]]) {
      beam(macon, [-2.6, y, z], [2.6, y, z], 0.24, 0.22, 1);
    }

    for (const s of [-1, 1]) {
      pole(macon, [0, 0, 0], [s * 0.8, -0.6, 0], 0.016, 0.016, 1, WM.ROPE, 4, false);
    }

    return macon.finish();
  },
  plomb: () => {
    const macon = new Mason(743);
    macon.f = frame(0, 0, 0);
    for (let i = 0; i < 4; i++) {
      macon.stone(1, 1);
      macon.box(
        -0.5 + (i % 2) * 0.5,
        -0.04 + (i % 2) * 0.5,
        -1.0 + floor(i / 2) * 0.16,
        -0.86 + floor(i / 2) * 0.16,
        -0.2,
        0.2,
        [0, 0, 0, 0, 0, 0],
      );
    }

    beam(macon, [-0.6, -1.06, 0], [0.6, -1.06, 0], 0.6, 0.08, 1);
    for (const s of [-1, 1]) {
      pole(macon, [0, 0, 0], [s * 0.55, -1.02, 0], 0.016, 0.016, 1, WM.ROPE, 4, false);
    }

    return macon.finish();
  },
};
/** Grue : cycle de levage complet, du tas au front de pose. */
export class Crane {
  constructor(W, wheel) {
    this.W = W;
    this.on = false;
    this.th = 0;
    this.hook = 3;
    this.h = 6.94;
    this.spin = 0;
    this.ph = 0;
    this.t = 0;
    this.vis = 0;
    this.load = 'bloc';
    this.has = false;
    this.pos = { x: 0, y: 0, z: 0 };
    this.goal = null;
    this.sway = [0, 0];
    this.sv = [0, 0];
    const geo = W.geo;
    const mk = (geo, sh = [0, 1]) => {
      const maillage = new THREE.Mesh(geo, free());
      maillage.matrixAutoUpdate = false;
      maillage.matrixWorldAutoUpdate = false;
      maillage.ws = new THREE.Sphere(new THREE.Vector3(), geo.boundingSphere.radius + 1);
      maillage.visible = false;
      W.rendu.add(maillage, { shadow: sh });
      return maillage;
    };

    this.base = mk(geo.base);
    this.top = [mk(geo.topW), mk(geo.topR)];
    this.wh = [mk(geo.winch), mk(geo.wheel)];
    this.rope = mk(geo.rope, [0]);
    this.loads = {};
    for (const cle in LOADS) {
      this.loads[cle] = mk(geo.loads[cle]);
    }

    this.setType(wheel);
  }

  setType(w) {
    this.wheel = w ? 1 : 0;
  }

  place(m, x, y, z, angle, sy = 1) {
    const elements = m.matrixWorld.elements;
    const cosinus = cos(angle);
    const sinus = sin(angle);
    elements[0] = cosinus;
    elements[1] = 0;
    elements[2] = -sinus;
    elements[3] = 0;
    elements[4] = 0;
    elements[5] = sy;
    elements[6] = 0;
    elements[7] = 0;
    elements[8] = sinus;
    elements[9] = 0;
    elements[10] = cosinus;
    elements[11] = 0;
    elements[12] = x;
    elements[13] = y;
    elements[14] = z;
    elements[15] = 1;
    m.ws.center.set(x, y + 3, z);
    m.ws.radius = 12;
  }

  /** goal : {x,y,z, pick:[x,y,z], drop:[x,y,z], load} */
  update(dt, goal, rate = 1) {
    const show = !!goal || this.vis > 0.01;
    if (goal) {
      const distance = hypot(goal.x - this.pos.x, goal.y - this.pos.y, goal.z - this.pos.z);
      if (!this.goal || distance > 2.4) {
        this.vis = max(0, this.vis - dt * 2.5);
        if (this.vis <= 0) {
          this.pos = { x: goal.x, y: goal.y, z: goal.z };
          this.goal = goal;
          this.ph = 0;
          this.t = 0;
          this.has = false;
        }
      } else {
        this.goal = goal;
        this.vis = min(1, this.vis + dt * 1.6);
        this.pos.y = damp(this.pos.y, goal.y, 1.5, dt);
      }
    } else {
      this.vis = max(0, this.vis - dt * 1.5);
    }

    const all = [this.base, ...this.top, ...this.wh, this.rope, ...Object.values(this.loads)];
    if (!show || !this.goal) {
      for (const m of all) {
        m.visible = false;
      }

      return;
    }

    const pos = this.pos;
    const g = this.goal;
    const J = 5.9;
    const angTo = (q) => atan2(-(q[2] - pos.z), q[0] - pos.x);
    const topY = pos.y + this.h;
    const reach = (q) => clamp(hypot(q[0] - pos.x, q[2] - pos.z), 2.5, J);
    // phases : 0 descendre, 1 élinguer, 2 lever, 3 tourner, 4 poser, 5 détacher, 6 revenir
    this.t += dt * rate;
    const v = this.wheel ? 1.7 : 0.95;
    const safe = max(g.drop[1] + 1.6, pos.y + 1.4);
    let want = this.hook;
    let ta = this.th;
    const near = (a, b, e) => abs(a - b) < e;
    if (this.ph === 0) {
      ta = angTo(g.pick);
      want = this.dA(ta) < 0.12 ? g.pick[1] + 1.15 : min(topY - 0.6, safe);
      if (this.dA(ta) < 0.12 && near(this.hook, want, 0.08)) {
        this.next();
      }
    } else if (this.ph === 1) {
      ta = angTo(g.pick);
      want = g.pick[1] + 1.15;
      if (this.t > 1.2) {
        this.has = true;
        this.load = g.load || 'bloc';
        this.next();
      }
    } else if (this.ph === 2) {
      ta = angTo(g.pick);
      want = min(topY - 0.6, safe);
      if (near(this.hook, want, 0.15)) {
        this.next();
      }
    } else if (this.ph === 3) {
      ta = angTo(g.drop);
      want = min(topY - 0.6, safe);
      if (this.dA(ta) < 0.06) {
        this.next();
      }
    } else if (this.ph === 4) {
      ta = angTo(g.drop);
      want = g.drop[1] + 1.12;
      if (near(this.hook, want, 0.08)) {
        this.next();
      }
    } else if (this.ph === 5) {
      ta = angTo(g.drop);
      want = g.drop[1] + 1.12;
      if (this.t > 1.4) {
        this.has = false;
        this.delivered = (this.delivered || 0) + 1;
        this.next();
      }
    } else {
      want = min(topY - 0.6, safe);
      ta = angTo(g.drop);
      if (near(this.hook, want, 0.15)) {
        this.ph = 0;
        this.t = 0;
      }
    }

    let da = (ta - this.th) % (2 * PI);
    if (da > PI) {
      da -= 2 * PI;
    }

    if (da < -PI) {
      da += 2 * PI;
    }

    const ma = 0.42 * dt * rate;
    const part = clamp(da, -ma, ma);
    this.th += part;
    const lv = clamp(want - this.hook, -v * 1.7 * dt * rate, v * dt * rate);
    this.hook = clamp(this.hook + lv, pos.y - 60, topY - 0.6);
    this.mv = lv / max(dt, 1e-3);
    this.spin += (lv / (this.wheel ? 0.2 : 0.16)) * 0.32;
    // balancement de la charge
    const L = max(0.8, topY - this.hook);
    const ax = (-part / max(dt, 0.001)) * J * 0.5;
    this.sv[0] += ((-9.8 / L) * this.sway[0] - 0.5 * this.sv[0] + ax * 0.6) * dt;
    this.sway[0] += this.sv[0] * dt;
    const k = smooth(0, 1, this.vis);
    const sy = max(0.02, k);
    this.base.visible = true;
    this.place(this.base, pos.x, pos.y, pos.z, 0, sy);
    for (let i = 0; i < 2; i++) {
      this.top[i].visible = this.wh[i].visible = i === this.wheel;
    }

    this.place(this.top[this.wheel], pos.x, pos.y, pos.z, this.th, sy);
    {
      const m = this.wh[this.wheel];
      const cx = this.wheel ? -2.55 : -1.05;
      const cy = this.wheel ? 2.95 : 1.35;
      const e = m.matrixWorld.elements;
      const cosinus2 = cos(this.th);
      const sinus2 = sin(this.th);
      const cr = cos(this.spin);
      const sr = sin(this.spin); // R = Ry(th) · Rz(spin)
      e[0] = cosinus2 * cr;
      e[1] = sr * sy;
      e[2] = -sinus2 * cr;
      e[3] = 0;
      e[4] = -cosinus2 * sr;
      e[5] = cr * sy;
      e[6] = sinus2 * sr;
      e[7] = 0;
      e[8] = sinus2;
      e[9] = 0;
      e[10] = cosinus2;
      e[11] = 0;
      e[12] = pos.x + cosinus2 * cx;
      e[13] = pos.y + cy * sy;
      e[14] = pos.z - sinus2 * cx;
      e[15] = 1;
      m.ws.center.set(e[12], e[13], e[14]);
      m.ws.radius = 4;
      this.wc = [e[12], pos.y + cy - 1.98, e[14]];
    }

    const cosinus = cos(this.th);
    const sinus = sin(this.th);
    const jx = pos.x + cosinus * J;
    const jz = pos.z - sinus * J;
    const sx = -sinus * this.sway[0];
    const sz = -cosinus * this.sway[0];
    const rl = topY - 0.1 - this.hook;
    const elements = this.rope.matrixWorld.elements;
    this.rope.visible = k > 0.9;
    elements[0] = 1;
    elements[1] = elements[2] = elements[3] = 0;
    elements[4] = sx * -1;
    elements[5] = rl;
    elements[6] = sz * -1;
    elements[7] = 0;
    elements[8] = elements[9] = 0;
    elements[10] = 1;
    elements[11] = 0;
    elements[12] = jx + sx;
    elements[13] = this.hook;
    elements[14] = jz + sz;
    elements[15] = 1;
    this.rope.ws.center.set(jx, this.hook + rl / 2, jz);
    this.rope.ws.radius = rl / 2 + 1;
    this.hookPos = [jx + sx, this.hook, jz + sz];
    for (const cle in this.loads) {
      const m = this.loads[cle];
      m.visible = this.has && cle === this.load && k > 0.9;
      if (m.visible) {
        this.place(m, jx + sx, this.hook, jz + sz, this.th * 0.4 + this.sway[0] * 0.3);
      }
    }
  }

  dA(a) {
    let d = (a - this.th) % (2 * PI);
    if (d > PI) {
      d -= 2 * PI;
    }

    if (d < -PI) {
      d += 2 * PI;
    }

    return abs(d);
  }

  next() {
    this.ph++;
    this.t = 0;
  }
}

// ── Gestion d'ensemble ───────────────────────────────────────────────────────
/**
 * Avancement d'un élément au moment où le mur atteint la naissance de ses arcs : on dresse alors le
 * cintre.
 */
function springAt(part, forms, o = 0.9) {
  const y = min(...forms.map((form) => (form.kind === 'arc' ? form.A.ys : form.ys))) - o;
  let q = 0;
  for (; q < 1; q += 0.02) {
    const w = workAt(part.work, q);
    if (!w || w[1] >= y) {
      break;
    }
  }

  return min(q, 0.9);
}

/** Un cintre par étage : celui de la porte ne se dresse pas en même temps que celui de la rose. */
function formSets(part, key, dims) {
  if (part.formSets) {
    return part.formSets;
  }

  const liste = [];
  for (const f of [...part.forms].sort(
    (premier, second) => (premier.A?.ys ?? premier.ys) - (second.A?.ys ?? second.ys),
  )) {
    const y = f.A?.ys ?? f.ys;
    const g = liste[liste.length - 1];
    if (
      g &&
      y - g.y < 5 &&
      (!part.loc ||
        part.ensemble) /* pierre par pierre : un cintre par arc, qu'on dresse l'un après l'autre */
    ) {
      g.forms.push(f);
    } else {
      liste.push({ y, forms: [f] });
    }
  }

  const fl = formFloor(key, dims);
  for (const g of liste) {
    g.q0 = springAt(part, g.forms, g.forms.some((form) => form.rose) ? 0.35 : 0.9);
    g.dq = g.forms.some((form) => form.rose) ? 0.045 : 0.12;
    g.geo = centering(
      g.forms,
      fl === -999
        ? min(...g.forms.map((form) => (form.kind === 'arc' ? form.A.y0 : form.ys - 0.5)))
        : fl,
    ).geo;
    g.big = g.forms.some((form) => form.kind === 'voute');
    g.une = part.loc && g.forms[0];
  }

  return (part.formSets = liste);
}

export class Works {
  constructor(rendu, batiment, craft) {
    this.rendu = rendu;
    this.batiment = batiment;
    this.craft = craft;
    const dims = (this.D = batiment.plan.D);
    const v = levels(dims);
    this.base = {
      G: GND,
      O: 0,
      T: dims.yT + 0.05,
      E: dims.yE + 0.5,
      E2: dims.yE - 0.6,
      V: v.g3,
      F: dims.yS - 1.3 + dims.da,
    };
    this.cols = new Map();
    this.byItem = new Map();
    this.strike = {};
    this.baisse = {};
    this.forms = [];
    this.cranes = [];
    this.live = {};
    this.wheel = false;
    this.pS = [new Pool(rendu, scafGeo(0).geo, 520), new Pool(rendu, scafGeo(1).geo, 520)];
    this.pB = new Pool(rendu, brackGeo().geo, 120);
    this.pL = new Pool(rendu, ladderGeo(2.35).geo, 260, { shadow: [0] });
    this.pT = new Pool(rendu, towerGeo().geo, 40);
    this.pD = new Pool(rendu, deckGeo().geo, 4);
    this.geo = {
      base: craneBase().geo,
      topW: craneTop(false).geo,
      topR: craneTop(true).geo,
      winch: winchGeo().geo,
      wheel: wheelGeo().geo,
      rope: ropeGeo().geo,
      loads: {},
    };
    for (const cle in LOADS) {
      this.geo.loads[cle] = LOADS[cle]().geo;
    }

    this.ajoute(batiment.items);
  }

  /** Prévoit échafaudages et cintres pour des éléments nouvellement bâtis. */
  ajoute(L) {
    for (const it of L) {
      const S = SC[it.p.sc || it.p.key];
      if (S) {
        for (const s of S) {
          this.addCol(it, s);
        }
      }

      if (it.part.forms?.length) {
        this.addForm(it);
      }
    }

    this.dirty = true;
  }

  addCol(it, s) {
    const p = it.p;
    const angle0 = p.ang + (s.rot || 0);
    const cosinus = cos(angle0);
    const n = sin(angle0);
    let lx = s.x || 0;
    let lz = s.s * s.d;
    let a = angle0 + (s.s < 0 ? PI : 0);
    if (s.fan) {
      lz = -0.35;
    }

    if (s.side) {
      lx = s.side * (s.dx ?? 1.0);
      lz = s.lz ?? -1.2;
      a = angle0 + (s.side > 0 ? PI / 2 : -PI / 2);
    }

    let x = cosinus * lx + n * lz + p.x;
    let z = -n * lx + cosinus * lz + p.z;
    if (s.fan) {
      const rot = s.rot;
      const cosinus2 = cos(p.ang);
      const sinus = sin(p.ang);
      const ux = cos(rot);
      const uz = sin(rot);
      const px = ux * s.d;
      const pz = -0.35 + uz * s.d;
      x = cosinus2 * px + sinus * pz + p.x;
      z = -sinus * px + cosinus2 * pz + p.z;
      const wx = cosinus2 * ux + sinus * uz;
      const wz = -sinus * ux + cosinus2 * uz;
      a = atan2(wx, wz);
    }

    if (s.b === 'O' && p.o.startsWith('ch') === false && abs(z) > 30) {
      return;
    }

    const id = [x.toFixed(1), z.toFixed(1), a.toFixed(1), s.b].join();
    let q = this.cols.get(id);
    if (!q) {
      q = {
        x,
        z,
        a,
        y0: this.base[s.b] ?? 0,
        L: s.L,
        n: s.n || 1,
        sus: s.sus,
        it: [],
        h: 0,
        tgt: 0,
        idle: 99,
        D: 1.32,
      };
      this.cols.set(id, q);
    }

    q.it.push(it);
    let liste = this.byItem.get(it);
    if (!liste) {
      this.byItem.set(it, (liste = []));
    }

    liste.push(q);
  }

  addForm(it) {
    for (const g of formSets(it.part, it.p.key, this.D)) {
      const maillage = new THREE.Mesh(g.geo, this.craft);
      const elements = maillage.matrixWorld.elements;
      const s = it.m.matrixWorld.elements;
      maillage.matrixAutoUpdate = false;
      maillage.matrixWorldAutoUpdate = false;
      for (let i = 0; i < 16; i++) {
        elements[i] = s[i];
      }

      elements[1] = 0;
      elements[5] = 1.02;
      if (!g.geo.boundingSphere) {
        g.geo.computeBoundingSphere();
      }

      maillage.ws = g.geo.boundingSphere.clone().applyMatrix4(maillage.matrixWorld);
      maillage.visible = false;
      this.rendu.add(maillage, { shadow: [0, 1], probe: false, parent: this.batiment.group });
      this.forms.push({
        it,
        m: maillage,
        y0: elements[13],
        c: 0,
        q0: g.q0,
        dq: g.dq,
        big: g.big,
        une: g.une,
      });
    }
  }

  /**
   * Avancement des cintres et des échafaudages. live[id] : ouvrage ouvert ; strike[id] : 0..1
   * décintrement.
   */
  update(dt, speed = 1, craneGoals = []) {
    const batiment = this.batiment;
    for (const form of this.forms) {
      const p = form.it.p;
      const P = batiment.prog[p.o] || 0;
      const d = p.b - p.a;
      const q = (P - p.a) / d;
      let c = P > 0 && P < 1 ? clamp((q - form.q0 + form.dq + 0.01) / form.dq) : P >= 1 ? 1 : 0;
      if (P < 1) {
        c = min(c, 1 - clamp((P - p.b - 0.24) / 0.06));
      } else {
        c = min(c, 1 - clamp(((this.strike[p.o] ?? 1) - p.a * 0.7) / 0.3));
      }

      const old = P >= 1 && P - p.b > 0.24 ? 0 : 1;
      if (P >= 1 && 1 - p.b > 0.3) {
        c = 0;
      }

      if (form.tenu != null) {
        c = form.tenu;
      } // le joueur le dresse et l'ôte lui-même

      form.m.matrixWorld.elements[13] = form.y0 - (form.bas ?? this.baisse[p.o] ?? 0);
      form.c = c;
      const vis = c > 0.001;
      if (form.m.visible !== vis) {
        form.m.visible = vis;
      }

      if (vis) {
        form.m.matrixWorld.elements[1] = c >= 1 ? 2 : c;
      }
    }

    let dirty = this.dirty;
    for (const q of this.cols.values()) {
      let act = false;
      let y = -99;
      let any = false;
      for (const it of q.it) {
        const live = this.live[it.p.o];
        if (it.prog > 0 && it.prog < 1) {
          act = act || live !== false;
          const w = batiment.front(it);
          y = max(y, w ? w.y : q.y0);
          any = true;
        } else if (it.prog >= 1) {
          if (batiment.prog[it.p.o] < 1 || q.idle < 2) {
            y = max(y, it.p.y + it.part.geo.boundingBox.max.y - 0.4);
          }
        }
      }

      if (any) {
        q.idle = 0;
      } else {
        q.idle += dt * speed;
        const N = this.nu;
        if (N && q.h > 0 && q.it.some((i) => i.p.o === N.id)) {
          q.idle = max(q.idle, 20);
          q.vite = N.v;
        }
      }

      const keep = any || q.idle < 9;
      const t = keep ? max(0, floor((min(y, 62) - q.y0 + 0.15) / LIFT)) : 0;
      q.tgt = max(y < -90 ? 0 : t, q.tient || 0);
      if (q.main != null) {
        q.tgt = q.main;
        if (q.h !== q.main) {
          q.h = q.main;
          dirty = true;
        }
      } // main : monté à la main, travée par travée

      /* tient : l'étage où l'on travaille, où la potence est liée */ q.act = act;
      if (q.h <= 0 || any) {
        q.vite = 0;
      }

      const v = (q.tgt > q.h ? 1.5 : q.vite || 1.2) * dt * max(1, speed);
      const h = q.h + clamp(q.tgt - q.h, -v, v);
      if (h !== q.h) {
        q.h = h;
        dirty = true;
      }
    }

    if (dirty) {
      this.dirty = false;
      this.rebuild();
    }

    while (this.cranes.length < craneGoals.length) {
      this.cranes.push(new Crane(this, this.wheel));
    }

    this.cranes.forEach((crane, i) => {
      if (crane.vis <= 0.02) {
        crane.setType(this.wheel);
      }

      crane.update(dt, craneGoals[i] || null, clamp(speed, 0.8, 2.6));
    });
    this.pT.begin();
    this.pD.begin();
    for (const crane of this.cranes) {
      if (crane.goal && crane.vis > 0.01) {
        const pos = crane.pos;
        if (crane.goal.tower) {
          const h = pos.y - GND;
          const nombre = ceil(h / TOWH - 0.05);
          for (let k = 0; k < nombre; k++) {
            this.pT.put(pos.x, pos.y - (k + 1) * TOWH, pos.z, k & 1 ? PI / 2 : 0, crane.vis * 1.12);
          }
        }

        if (crane.goal.deck != null) {
          this.pD.put(pos.x, pos.y - 0.06, pos.z, crane.goal.deck, crane.vis * 1.12);
        }
      }
    }

    this.pT.end();
    this.pD.end();
  }

  rebuild() {
    const [A, C] = this.pS;
    A.begin();
    C.begin();
    this.pB.begin();
    this.pL.begin();
    let k = 0;
    for (const q of this.cols.values()) {
      k++;
      if (q.h <= 0) {
        continue;
      }

      const nombre = ceil(q.h);
      const cosinus = cos(q.a);
      const sinus = sin(q.a);
      const w = q.L / q.n;
      const sx = w / M;
      for (let m = 0; m < q.n; m++) {
        const lx = (m - (q.n - 1) / 2) * w;
        const x = q.x + cosinus * lx;
        const z = q.z - sinus * lx;
        const sd = (k * 0.37 + m * 0.61) % 1;
        if (q.sus) {
          this.pB.put(x, q.y0, z, q.a, clamp(q.h * 2) * 1.1, sx, 1, 1, sd);
        }

        for (let i = 0; i < nombre; i++) {
          ((i + m) % 2 ? C : A).put(
            x,
            q.y0 + i * LIFT,
            z,
            q.a,
            clamp(q.h - i) * 1.1,
            sx,
            1,
            1,
            (sd + i * 0.17) % 1,
          );
        }

        if (m === 0 && w > 2.6) {
          for (let i = 0; i < floor(q.h); i++) {
            const o = (i % 2 ? 0.28 : -0.05) * w;
            this.pL.put(
              x + cosinus * o + sinus * 0.95,
              q.y0 + i * LIFT + (i ? 0.07 : 0),
              z - sinus * o + cosinus * 0.95,
              q.a + (i % 2 ? 0.06 : -0.05),
              1.1,
              1,
              1,
              1,
              sd,
            );
          }
        }
      }
    }

    A.end();
    C.end();
    this.pB.end();
    this.pL.end();
  }

  /** Descend vite les échafaudages d'un ouvrage fini, pour qu'on le voie nu. */
  demonte(id, v = 9) {
    this.nu = { id, v };
  }

  /** Postes de travail sur les planchers de l'ouvrage id. */
  spots(id) {
    const liste = [];
    for (const q of this.cols.values()) {
      if (q.act && q.it.some((i) => i.p.o === id && i.prog > 0 && i.prog < 1)) {
        liste.push(q);
      }
    }

    return liste;
  }
}
