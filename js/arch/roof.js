import { Mason, frame, MAT } from './builder.js';
import { M, W, R2, HEMI } from './cathedral.js';
import { TW, levels } from './west.js';
import { lerp, hash2 } from '../core/util.js';
const { PI, cos, sin, tan, hypot, max, min, abs, round } = Math;

// Charpentes de chêne à chevrons-formant-fermes, couverture de plomb en tables, flèche de croisée.
export const RM = {
  OAK: 0,
  LEAD: 1,
  TILE: 2,
  IRON: 3,
  BRONZE: 4,
  GOLD: 5,
  THATCH: 6,
  ROPE: 7,
  CLOTH: 8,
  WHITE: 9,
};
const G0 = () => frame(0, 0, 0);

/**
 * Pièce de bois équarrie entre deux points (axes monde du repère courant), w = largeur horizontale,
 * h = hauteur.
 */
export function beam(b, a, c, w, h, t, mat = RM.OAK, g = 0, log = false, sans = 0) {
  // sans : flancs à omettre (1 : +s, 2 : −s), pour des planches jointives
  const fin = b.fin;
  if (min(w, h) > 0.1) {
    b.fin = 0;
  }

  const dx = c[0] - a[0];
  const dy = c[1] - a[1];
  const dz = c[2] - a[2];
  const distance = hypot(dx, dy, dz) || 1e-3;
  const u = [dx / distance, dy / distance, dz / distance];
  let liste;
  if (abs(u[1]) > 0.97) {
    liste = [1, 0, 0];
  } else {
    const l = hypot(u[0], u[2]);
    liste = [-u[2] / l, 0, u[0] / l];
  } // s : horizontale perpendiculaire

  const q = [
    liste[1] * u[2] - liste[2] * u[1], liste[2] * u[0] - liste[0] * u[2],
    liste[0] * u[1] - liste[1] * u[0],
  ];
  if (q[1] < 0) {
    q[0] = -q[0];
    q[1] = -q[1];
    q[2] = -q[2];
  }

  b.stone(t, mat, log ? [c[0], c[1], c[2]] : null);
  const P = (e, i, j) => {
    const p = e ? c : a;
    return [
      p[0] + ((liste[0] * w) / 2) * i + ((q[0] * h) / 2) * j,
      p[1] + ((liste[1] * w) / 2) * i + ((q[1] * h) / 2) * j,
      p[2] + ((liste[2] * w) / 2) * i + ((q[2] * h) / 2) * j,
    ];
  };

  const F = [[1, 0, w], [-1, 0, w], [0, 1, h], [0, -1, h]];
  const face = (n, C, wd) => {
    const E = [[0, 0], [distance, 0], [distance, wd], [0, wd]];
    const I = C.map((p, rang) =>
      b.v(
        p[0],
        p[1],
        p[2],
        n[0],
        n[1],
        n[2],
        min(E[rang][0], 3.9),
        E[rang][1],
        min(distance - E[rang][0], 3.9),
        wd - E[rang][1],
      ),
    );
    b.quadI(I[0], I[1], I[2], I[3], g);
  };

  if (!(sans & 1)) {
    face(liste, [P(0, 1, -1), P(1, 1, -1), P(1, 1, 1), P(0, 1, 1)], h);
  }

  if (!(sans & 2)) {
    face(
      liste.map((x) => -x),
      [P(0, -1, -1), P(1, -1, -1), P(1, -1, 1), P(0, -1, 1)],
      h,
    );
  }

  face(q, [P(0, -1, 1), P(1, -1, 1), P(1, 1, 1), P(0, 1, 1)], w);
  face(
    q.map((x) => -x),
    [P(0, -1, -1), P(1, -1, -1), P(1, 1, -1), P(0, 1, -1)],
    w,
  );
  const ends = (n, e) => {
    const C = [P(e, -1, -1), P(e, 1, -1), P(e, 1, 1), P(e, -1, 1)];
    const E = [[0, 0], [w, 0], [w, h], [0, h]];
    const I = C.map((p, rang) =>
      b.v(
        p[0],
        p[1],
        p[2],
        n[0],
        n[1],
        n[2],
        E[rang][0],
        E[rang][1],
        w - E[rang][0],
        h - E[rang][1],
      ),
    );
    b.quadI(I[0], I[1], I[2], I[3], g);
  };

  ends(u, 1);
  ends(
    u.map((x) => -x),
    0,
  );
  b.fin = fin;
  b.vol += distance * w * h;
}

export const roofDims = (dims) => ({
  hw: W + 0.92,
  y0: dims.yW + 0.52,
  rg: dims.ridge,
  x0: dims.xF + 2.55,
  x1: dims.xC,
});

/**
 * Une ferme : chevrons, faux-entraits, jambettes ; les fermes maîtresses ont entrait et poinçon.
 * P(s,y) place un point du plan de la ferme.
 */
function truss(macon, action, hw, y0, rg, t, main, dt = 0.8) {
  const H = rg - 0.32 - y0;
  const yb = y0 - 0.18;
  const at = (v) => (hw - 0.35) * (1 - v);
  const y = (v) => yb + 0.1 + H * v;
  const T = (k) => t + dt * k;
  if (main) {
    beam(macon, action(-hw + 0.15, yb), action(hw - 0.15, yb), 0.26, 0.3, T(0), RM.OAK, 0, true);
  } else {
    for (const s of [-1, 1]) {
      beam(macon, action(s * (hw - 0.15), yb), action(s * (hw - 1.9), yb), 0.2, 0.2, T(0));
    }
  }

  for (const s of [-1, 1]) {
    beam(
      macon,
      action(s * at(0), y(0)),
      action(s * 0.06, y(1)),
      0.17,
      0.2,
      T(0.3),
      RM.OAK,
      0,
      s > 0,
    );
    beam(
      macon,
      action(s * (hw - 1.75), yb + 0.1),
      action(s * at(0.215), y(0.215) - 0.1),
      0.14,
      0.15,
      T(0.45),
      RM.OAK,
      1,
    );
  }

  for (const v of [0.36, 0.66]) {
    beam(macon, action(-at(v) + 0.1, y(v)), action(at(v) - 0.1, y(v)), 0.15, 0.18, T(0.6));
  }

  for (const s of [-1, 1]) {
    beam(
      macon,
      action(s * at(0.18), y(0.18)),
      action(s * at(0.36) * 0.56, y(0.36)),
      0.13,
      0.14,
      T(0.7),
      RM.OAK,
      1,
    );
    beam(
      macon,
      action(s * at(0.5), y(0.5)),
      action(s * at(0.66) * 0.45, y(0.66)),
      0.12,
      0.13,
      T(0.7),
      RM.OAK,
      1,
    );
  }

  if (main) {
    beam(macon, action(0, yb), action(0, y(1) + 0.1), 0.23, 0.23, T(0.2));
  }
}

/**
 * Couverture d'un pan : tables de plomb à ourlets. A,B égout ; C,E faîte (points 3D), n colonnes, m
 * rangs.
 */
function sheet(
  macon,
  A,
  B,
  C,
  E,
  t0,
  t1,
  { w = 0.66, l = 2.25, mat = RM.LEAD, out = [0, 1, 0], roll = true, g = 0 } = {},
) {
  const distance = hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
  const L1 = hypot(C[0] - E[0], C[1] - E[1], C[2] - E[2]);
  const H = hypot(
    (A[0] + B[0] - C[0] - E[0]) / 2,
    (A[1] + B[1] - C[1] - E[1]) / 2,
    (A[2] + B[2] - C[2] - E[2]) / 2,
  );
  const nombre = max(1, round(max(distance, L1) / w));
  const m = max(1, round(H / l));
  const S = (u, v, o = 0) =>
    [0, 1, 2].map((k) => lerp(lerp(A[k], B[k], u), lerp(E[k], C[k], u), v) + liste[k] * o);
  const ab = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
  const ae = [E[0] - A[0], E[1] - A[1], E[2] - A[2]];
  if (distance < 0.01) {
    ab[0] = C[0] - E[0];
    ab[1] = C[1] - E[1];
    ab[2] = C[2] - E[2];
  }

  let liste = [
    ab[1] * ae[2] - ab[2] * ae[1], ab[2] * ae[0] - ab[0] * ae[2], ab[0] * ae[1] - ab[1] * ae[0],
  ];
  const nl = hypot(...liste);
  liste = liste.map((x) => x / nl);
  if (liste[0] * out[0] + liste[1] * out[1] + liste[2] * out[2] < 0) {
    liste = liste.map((x) => -x);
  }

  const al = [0, 1, 2].map((k) => ab[k] / (hypot(...ab) || 1));
  for (let j = 0; j < m; j++) {
    for (let i = 0; i < nombre; i++) {
      const u0 = i / nombre;
      const u1 = (i + 1) / nombre;
      const v0 = j / m;
      const v1 = (j + 1) / m;
      macon.stone(
        lerp(t0, t1, (j + (i / nombre) * 0.93) / m),
        mat,
        j % 2 ? null : S((u0 + u1) / 2, v1),
      );
      const ww = lerp(distance, L1, (v0 + v1) / 2) / nombre;
      if (ww < 0.02) {
        continue;
      }

      const hh = H / m;
      const o0 = 0.035;
      const o1 = 0.012; // la table du dessus recouvre celle du dessous
      const Q = [S(u0, v0, o0), S(u1, v0, o0), S(u1, v1, o1), S(u0, v1, o1)];
      const e = [[0, 0], [ww, 0], [ww, hh], [0, hh]];
      const I = Q.map((p, rang) =>
        macon.v(
          p[0],
          p[1],
          p[2],
          liste[0],
          liste[1],
          liste[2],
          e[rang][0],
          e[rang][1],
          ww - e[rang][0],
          hh - e[rang][1],
        ),
      );
      macon.quadI(I[0], I[1], I[2], I[3], g);
      const dn = [-ae[0], -ae[1], -ae[2]];
      const dl = hypot(...dn);
      {
        const oz = j ? 0 : -0.016;
        const q = [S(u0, v0, oz), S(u1, v0, oz), S(u1, v0, o0), S(u0, v0, o0)];
        const J = q.map((p) =>
          macon.v(p[0], p[1], p[2], dn[0] / dl, dn[1] / dl, dn[2] / dl, 1, 1, 1, 1),
        );
        macon.quadI(J[0], J[1], J[2], J[3], j ? 1 : 0);
      }

      if (roll && ww > 0.12) {
        const r = 0.035;
        const c0 = S(u1, v0, o0);
        const c1 = S(u1, v1, o1);
        const pts = [-1, 0, 1].map((k) => [k * r, k ? 0 : r * 1.35]);
        const row = (c) =>
          pts.map(([a, h], rang) => [
            c[0] + al[0] * a + liste[0] * h, c[1] + al[1] * a + liste[1] * h,
            c[2] + al[2] * a + liste[2] * h, al[0] * (rang - 1) * 0.8 + liste[0],
            al[1] * (rang - 1) * 0.8 + liste[1], al[2] * (rang - 1) * 0.8 + liste[2],
          ]);
        const a = row(c0);
        const c = row(c1);
        for (let k = 0; k < 2; k++) {
          const v = (p, x, y) => macon.v(p[0], p[1], p[2], p[3], p[4], p[5], x, y, 1, 1);
          macon.quadI(v(a[k], 1, 0), v(a[k + 1], 1, 0), v(c[k + 1], 1, hh), v(c[k], 1, hh), 1);
        }

        if (!j) {
          const E = a.map((p) =>
            macon.v(p[0], p[1], p[2], dn[0] / dl, dn[1] / dl, dn[2] / dl, 1, 1, 1, 1),
          );
          macon.tri(E[0], E[1], E[2], 1);
        }
      }
    }
  }

  macon.stone(t1, mat);
  for (const u of [0, 1]) {
    for (let j = 0; j < m; j++) {
      const sens = u ? 1 : -1;
      const q = [
        S(u, j / m, -0.016), S(u, (j + 1) / m, -0.016), S(u, (j + 1) / m, 0.012),
        S(u, j / m, 0.035),
      ].map((p) => macon.v(p[0], p[1], p[2], al[0] * sens, al[1] * sens, al[2] * sens, 1, 1, 1, 1));
      macon.quadI(q[0], q[1], q[2], q[3], 1);
    }
  } // rives

  {
    const K = max(1, round(H / 0.3));
    const w = H / K;
    for (let k = 0; k < K; k++) {
      const v0 = k / K;
      const v1 = (k + 1) / K;
      const l0 = lerp(distance, L1, v0);
      const l1 = lerp(distance, L1, v1);
      if (l0 < 0.05) {
        continue;
      }

      macon.stone(lerp(t0, t1, v0 * 0.9), RM.OAK);
      const V = (u, v, x, y, l) => {
        const p = S(u, v, -0.016);
        return macon.v(
          p[0],
          p[1],
          p[2],
          -liste[0],
          -liste[1],
          -liste[2],
          min(x, 3.9),
          y,
          min(l - x, 3.9),
          w - y,
        );
      };

      macon.quadI(
        V(0, v0, 0, 0, l0),
        V(1, v0, l0, 0, l0),
        V(1, v1, l1, w, l1),
        V(0, v1, 0, w, l1),
        0,
      );
    }
  } // voliges clouées sur les chevrons

  return liste;
}

/** Crête de faîtage : plomb roulé et épis. */
function crest(macon, a, c, t0, t1, orn = true) {
  const distance = hypot(c[0] - a[0], c[2] - a[2]);
  const nombre = max(1, round(distance / 1.1));
  const ux = (c[0] - a[0]) / distance;
  const uz = (c[2] - a[2]) / distance;
  for (let i = 0; i < nombre; i++) {
    const liste = [0, 1, 2].map((k) => lerp(a[k], c[k], i / nombre));
    const q = [0, 1, 2].map((k) => lerp(a[k], c[k], (i + 1) / nombre));
    beam(
      macon,
      [liste[0], liste[1] + 0.04, liste[2]],
      [q[0], q[1] + 0.04, q[2]],
      0.2,
      0.16,
      lerp(t0, t1, i / nombre),
      RM.LEAD,
      0,
    );
    if (orn) {
      const o = [(liste[0] + q[0]) / 2, liste[1] + 0.1, (liste[2] + q[2]) / 2];
      macon.stone(lerp(t0, t1, i / nombre) + 0.01, RM.LEAD);
      leaf(macon, o, ux, uz, 0.42);
    }
  }
}

function leaf(macon, o, ux, uz, h) {
  const liste = [
    [-0.1, 0], [0.1, 0], [0.05, 0.22], [0.17, 0.42], [0.13, 0.62], [0.05, 0.66], [0.0, 1],
    [-0.05, 0.66], [-0.13, 0.62], [-0.17, 0.42], [-0.05, 0.22],
  ];
  for (const s of [-1, 1]) {
    const nx = -uz * s;
    const nz = ux * s;
    const I = liste.map((p) =>
      macon.v(
        o[0] + ux * p[0] * h * 1.4 + nx * 0.012,
        o[1] + p[1] * h,
        o[2] + uz * p[0] * h * 1.4 + nz * 0.012,
        nx,
        0.1,
        nz,
        1,
        1,
        1,
        1,
      ),
    );
    for (let i = 1; i < liste.length - 1; i++) {
      macon.tri(I[0], I[i], I[i + 1], 1);
    }
  }
}

export const Roof = {
  /** Charpente d'un vaisseau droit, de x0 à x1 (repère local : x le long du faîte). */
  frame(dims, x0, x1, { seed = 401, dir = 1, half = 0 } = {}) {
    const macon = new Mason(seed);
    const R = roofDims(dims);
    macon.f = G0();
    const L = x1 - x0;
    const nombre = max(1, round(L / 0.8));
    for (const s of [-1, 1]) {
      for (const q of [R.hw - 0.45, R.hw - 1.25]) {
        const m = max(1, round(L / 5));
        for (let i = 0; i < m; i++) {
          beam(
            macon,
            [lerp(x0, x1, i / m), R.y0 - 0.42, s * q],
            [lerp(x0, x1, (i + 1) / m), R.y0 - 0.42, s * q],
            0.24,
            0.2,
            (i / m) * 0.6,
            RM.OAK,
            0,
            true,
          );
        }
      }
    }

    for (let i = 0; i <= nombre; i++) {
      const k = dir > 0 ? i : nombre - i;
      const x = lerp(x0, x1, k / nombre);
      truss(macon, (s, y) => [x, y, s], R.hw, R.y0, R.rg, 0.7 + (i / nombre) * 9, i % 5 === 0);
    }

    for (const s of [-1, 1]) {
      const m = max(1, round(L / 4));
      for (let i = 0; i < m; i++) {
        const xa = lerp(x0, x1, i / m);
        const xb = lerp(x0, x1, (i + 1) / m);
        beam(
          macon,
          [xa, R.y0 + (R.rg - R.y0) * 0.36 + 0.12, 0],
          [xb, R.y0 + (R.rg - R.y0) * 0.36 + 0.12, 0],
          0.16,
          0.18,
          1.5 + ((dir > 0 ? i : m - i) / m) * 8.4,
          RM.OAK,
          1,
        );
      }
    }

    return macon;
  },
  /** Couverture de plomb d'un vaisseau droit. */
  lead(dims, x0, x1, { seed = 405, dir = 1 } = {}) {
    const macon = new Mason(seed);
    const R = roofDims(dims);
    macon.f = G0();
    const p = dir > 0 ? [x0, x1] : [x1, x0];
    for (const s of [-1, 1]) {
      sheet(
        macon,
        [p[0], R.y0 - 0.03, s * (R.hw + 0.24)],
        [p[1], R.y0 - 0.03, s * (R.hw + 0.24)],
        [p[1], R.rg, 0],
        [p[0], R.rg, 0],
        s > 0 ? 0 : 0.25,
        s > 0 ? 9.5 : 9.75,
        { out: [0, 1, s * 1.5] },
      );
    }

    crest(macon, [p[0], R.rg, 0], [p[1], R.rg, 0], 9.6, 10.6);
    return macon;
  },
  /** Croupe polygonale du chevet. Origine au centre du rond-point. */
  apseFrame(dims, { seed = 409 } = {}) {
    const macon = new Mason(seed);
    const R = roofDims(dims);
    macon.f = G0();
    const rayon = R.hw;
    beam(macon, [0, R.y0 - 0.2, 0], [0, R.rg - 0.1, 0], 0.34, 0.34, 0, RM.OAK, 0, true);
    for (let i = 0; i < 5; i++) {
      const angle0 = HEMI.bays[i] - PI / 10;
      const angle1 = HEMI.bays[i] + PI / 10;
      const p = [rayon * cos(angle0), rayon * sin(angle0)];
      const q = [rayon * cos(angle1), rayon * sin(angle1)];
      beam(
        macon,
        [p[0] * 0.93, R.y0 - 0.42, p[1] * 0.93],
        [q[0] * 0.93, R.y0 - 0.42, q[1] * 0.93],
        0.24,
        0.2,
        0.2 + i * 0.1,
        RM.OAK,
        0,
        true,
      );
      const m = 6;
      for (let k = 0; k < m + (i === 4 ? 1 : 0); k++) {
        const x = lerp(p[0], q[0], k / m) * 0.97;
        const z = lerp(p[1], q[1], k / m) * 0.97;
        const main = k === 0 || k === m;
        const t = 1 + ((i + k / m) / 5) * 7;
        const top = main ? 1 : k === 3 ? 0.92 : k % 2 ? 0.52 : 0.74;
        beam(
          macon,
          [x, R.y0 - 0.05, z],
          [x * (1 - top) + (main ? 0 : 0.02), lerp(R.y0 - 0.05, R.rg - 0.35, top), z * (1 - top)],
          main ? 0.2 : 0.15,
          main ? 0.22 : 0.18,
          t,
          RM.OAK,
          0,
          k % 3 === 0,
        );
        if (main) {
          beam(macon, [x * 0.98, R.y0 - 0.2, z * 0.98], [0, R.y0 - 0.2, 0], 0.22, 0.26, t - 0.3);
          for (const v of [0.36, 0.66]) {
            beam(
              macon,
              [x * (1 - v), lerp(R.y0, R.rg - 0.35, v), z * (1 - v)],
              [0, lerp(R.y0, R.rg - 0.35, v), 0],
              0.14,
              0.16,
              t + 0.3,
            );
          }
        }
      }
    }

    return macon;
  },
  apseLead(dims, { seed = 411 } = {}) {
    const macon = new Mason(seed);
    const R = roofDims(dims);
    macon.f = G0();
    const rayon = R.hw + 0.24;
    for (let i = 0; i < 5; i++) {
      const angle0 = HEMI.bays[i] - PI / 10;
      const angle1 = HEMI.bays[i] + PI / 10;
      sheet(
        macon,
        [rayon * cos(angle0), R.y0 - 0.03, rayon * sin(angle0)],
        [rayon * cos(angle1), R.y0 - 0.03, rayon * sin(angle1)],
        [0, R.rg, 0.001],
        [0, R.rg, 0],
        i * 0.3,
        7 + i * 0.3,
        { w: 0.72, out: [cos(HEMI.bays[i]), 1, sin(HEMI.bays[i])] },
      );
      beam(
        macon,
        [rayon * cos(angle0), R.y0, rayon * sin(angle0)],
        [0, R.rg + 0.02, 0],
        0.13,
        0.12,
        8 + i * 0.1,
        RM.LEAD,
        0,
      );
      if (i === 4) {
        beam(
          macon,
          [rayon * cos(angle1), R.y0, rayon * sin(angle1)],
          [0, R.rg + 0.02, 0],
          0.13,
          0.12,
          8.5,
          RM.LEAD,
          0,
        );
      }
    }

    // épi de faîtage : croix de fer et boule dorée
    macon.stone(9, RM.LEAD);
    macon.lathe(
      0,
      0,
      [
        [[0.001, R.rg - 0.1, 0, -1], [0.34, R.rg - 0.1, 0, -1]],
        [
          [0.34, R.rg - 0.1, 0.8, 0.3], [0.22, R.rg + 0.5, 0.9, 0.3], [0.12, R.rg + 1.2, 1, 0.1],
          [0.17, R.rg + 1.35, 1, 0], [0.08, R.rg + 1.5, 0.8, 0.6],
        ],
      ],
      { n: 10 },
    );
    macon.stone(9.3, RM.GOLD);
    macon.lathe(
      0,
      0,
      [
        [
          ...Array.from({ length: 7 }, (_, i) => {
            const angle = -PI / 2 + (i / 6) * PI;
            return [
              0.2 * cos(angle) + 0.001, R.rg + 1.68 + 0.2 * sin(angle), cos(angle), sin(angle),
            ];
          }),
        ],
      ],
      { n: 12 },
    );
    beam(macon, [0, R.rg + 1.8, 0], [0, R.rg + 3.7, 0], 0.06, 0.06, 9.6, RM.GOLD);
    beam(macon, [0, R.rg + 3.0, -0.55], [0, R.rg + 3.0, 0.55], 0.06, 0.06, 9.7, RM.GOLD);
    return macon;
  },
  /** Appentis des tribunes : une travée. Origine au milieu du bas-côté, +z vers le vaisseau. */
  tribFrame(dims, { seed = 415 } = {}) {
    const macon = new Mason(seed);
    macon.f = G0();
    const zo = -M / 2 - 0.55;
    const zi = M / 2 - 0.7;
    const y0 = dims.yE + 0.55;
    const y1 = dims.yC + 0.32;
    const nombre = 8;
    beam(
      macon,
      [-M / 2, y0 - 0.02, zo + 0.5],
      [M / 2, y0 - 0.02, zo + 0.5],
      0.22,
      0.2,
      0,
      RM.OAK,
      0,
      true,
    );
    beam(macon, [-M / 2, y1 - 0.3, zi - 0.06], [M / 2, y1 - 0.3, zi - 0.06], 0.18, 0.2, 0.3);
    const ym = lerp(y0, y1, 0.5) - 0.16;
    beam(
      macon,
      [-M / 2, ym - 0.08, (zo + zi) / 2],
      [M / 2, ym - 0.08, (zo + zi) / 2],
      0.2,
      0.22,
      0.6,
    );
    for (let i = 0; i <= nombre; i++) {
      const x = lerp(-M / 2 + 0.05, M / 2 - 0.05, i / nombre);
      beam(
        macon,
        [x, y0 + 0.06, zo + 0.1],
        [x, y1 - 0.1, zi],
        0.13,
        0.16,
        1 + (i / nombre) * 4,
        RM.OAK,
        0,
        i % 2 === 0,
      );
      if (i % 4 === 0) {
        beam(
          macon,
          [x, dims.yE - 0.1, zo + 0.9],
          [x, dims.yE - 0.1, zi],
          0.2,
          0.24,
          0.8 + (i / nombre) * 4,
        );
        beam(
          macon,
          [x, dims.yE, (zo + zi) / 2],
          [x, ym - 0.1, (zo + zi) / 2],
          0.16,
          0.16,
          0.9 + (i / nombre) * 4,
        );
      }
    }

    return macon;
  },
  tribLead(dims, { seed = 417 } = {}) {
    const macon = new Mason(seed);
    macon.f = G0();
    const zo = -M / 2 - 0.93;
    const zi = M / 2 - 0.62;
    const y0 = dims.yE + 0.6;
    const y1 = dims.yC + 0.42;
    sheet(macon, [-M / 2, y0, zo], [M / 2, y0, zo], [M / 2, y1, zi], [-M / 2, y1, zi], 0, 4, {
      out: [0, 1, 0],
      l: 2.1,
    });
    beam(
      macon,
      [-M / 2, y1 + 0.02, zi - 0.02],
      [M / 2, y1 + 0.02, zi - 0.02],
      0.22,
      0.1,
      4.2,
      RM.LEAD,
      0,
    );
    return macon;
  },
  ambFrame(dims, { seed = 419 } = {}) {
    const macon = new Mason(seed);
    macon.f = G0();
    const a = PI / 10;
    const ro = dims.oR + 0.45;
    const ri = dims.hR + 0.7;
    const y0 = dims.yE + 0.55;
    const y1 = dims.yC + 0.32;
    const nombre = 8;
    const pt = (r, u) => [r, u * r * tan(a)];
    const o0 = pt(ro - 0.5, -1);
    const o1 = pt(ro - 0.5, 1);
    beam(
      macon,
      [o0[0], y0 - 0.02, o0[1]],
      [o1[0], y0 - 0.02, o1[1]],
      0.22,
      0.2,
      0,
      RM.OAK,
      0,
      true,
    );
    const i0 = pt(ri + 0.06, -1);
    const i1 = pt(ri + 0.06, 1);
    beam(macon, [i0[0], y1 - 0.3, i0[1]], [i1[0], y1 - 0.3, i1[1]], 0.18, 0.2, 0.3);
    for (let i = 0; i <= nombre; i++) {
      const u = lerp(-0.97, 0.97, i / nombre);
      const p = pt(ro, u);
      const q = pt(ri, u);
      beam(
        macon,
        [p[0], y0 + 0.06, p[1]],
        [q[0], y1 - 0.1, q[1]],
        0.13,
        0.16,
        1 + (i / nombre) * 4,
        RM.OAK,
        0,
        i % 2 === 0,
      );
    }

    return macon;
  },
  ambLead(dims, { seed = 421 } = {}) {
    const macon = new Mason(seed);
    macon.f = G0();
    const a = PI / 10;
    const ro = dims.oR + 0.93;
    const ri = dims.hR + 0.62;
    const y0 = dims.yE + 0.6;
    const y1 = dims.yC + 0.42;
    const k = tan(a);
    sheet(macon, [ro, y0, -ro * k], [ro, y0, ro * k], [ri, y1, ri * k], [ri, y1, -ri * k], 0, 4, {
      out: [0, 1, 0],
      l: 2.1,
    });
    beam(macon, [ri, y1 + 0.02, -ri * k], [ri, y1 + 0.02, ri * k], 0.22, 0.1, 4.2, RM.LEAD, 0);
    return macon;
  },
  /**
   * Terrasse de plomb d'une tour, presque plate : elle couvre la chambre des cloches, avec ou sans
   * flèche par-dessus.
   */
  towerCap(dims, { seed = 423 } = {}) {
    const macon = new Mason(seed);
    const v = levels(dims);
    const h = TW / 2 - 0.23;
    const y0 = v.b1 + 0.38;
    const y1 = y0 + 0.09;
    macon.f = G0();
    const nombre = 14;
    const w = h - 0.4;
    for (let i = 0; i < 5; i++) {
      const z = lerp(-w + 0.6, w - 0.6, i / 4);
      beam(macon, [-w, y0 - 0.28, z], [w, y0 - 0.28, z], 0.26, 0.3, i * 0.1, RM.OAK, 0, true);
    }

    for (let i = 0; i < nombre; i++) {
      const x = lerp(-w, w, (i + 0.5) / nombre);
      beam(
        macon,
        [x, y0 - 0.09, -w],
        [x, y0 - 0.09, w],
        (2 * w) / nombre + 0.004,
        0.06,
        0.6 + i * 0.04,
        RM.OAK,
        0,
      );
    }

    for (let i = 0; i < 4; i++) {
      const angle = (i * PI) / 2;
      const cosinus = cos(angle);
      const sinus = sin(angle);
      const R = (x, z) => [x * cosinus - z * sinus, x * sinus + z * cosinus];
      const p = R(h, -h);
      const q = R(h, h);
      sheet(
        macon,
        [p[0], y0, p[1]],
        [q[0], y0, q[1]],
        [0, y1, 0.001],
        [0, y1, 0],
        1.4 + i * 0.2,
        3 + i * 0.2,
        { w: 0.8, out: [cosinus, 9, sinus] },
      );
      macon.stone(3.4 + i * 0.1, RM.LEAD);
      const V = (g, y) => macon.v(g[0], y, g[1], -cosinus, 0.1, -sinus, 1, 1, 1, 1);
      macon.quadI(V(p, y0 - 0.02), V(q, y0 - 0.02), V(q, v.b1 + 0.525), V(p, v.b1 + 0.525), 0);
    }

    return macon;
  }, // solin contre la corniche
  /** Flèche de croisée : charpente à enrayures. Origine : croisée. */
  fleche(dims, { seed = 425 } = {}) {
    const macon = new Mason(seed);
    const R = roofDims(dims);
    macon.f = G0();
    const y0 = R.rg - 5.5;
    const y1 = R.rg + 1.6;
    const y2 = y1 + 5.2;
    const y3 = y2 + 19;
    const r = 2.15;
    const nombre = 8;
    beam(macon, [0, R.y0 - 0.1, 0], [0, y3 - 1, 0], 0.42, 0.42, 0.2, RM.OAK, 0, true);
    for (const q of [[1, 0], [0, 1], [0.707, 0.707], [0.707, -0.707]]) {
      for (const s of [-1, 1]) {
        beam(
          macon,
          [s * q[0] * (W - 0.4), R.y0 - 0.1, s * q[1] * (W - 0.4)],
          [0, R.y0 - 0.1, 0],
          0.3,
          0.34,
          0,
        );
        beam(
          macon,
          [s * q[0] * (W - 1), R.y0, s * q[1] * (W - 1)],
          [s * q[0] * 0.3, y0 + 2, s * q[1] * 0.3],
          0.24,
          0.26,
          1,
        );
      }
    }

    for (let i = 0; i < nombre; i++) {
      const angle = ((i + 0.5) / nombre) * 2 * PI;
      const cosinus = cos(angle);
      const sinus = sin(angle);
      const angle2 = ((i + 1.5) / nombre) * 2 * PI;
      const cosinus2 = cos(angle2);
      const sinus2 = sin(angle2);
      beam(
        macon,
        [cosinus * r, y0, sinus * r],
        [cosinus * r, y2, sinus * r],
        0.22,
        0.22,
        2 + i * 0.1,
        RM.OAK,
        0,
        true,
      );
      for (const y of [y0 + 0.3, R.rg + 0.5, y1, y2]) {
        beam(
          macon,
          [cosinus * r, y, sinus * r],
          [cosinus2 * r, y, sinus2 * r],
          0.16,
          0.2,
          2.6 + (y - y0) / 12 + i * 0.02,
        );
        beam(macon, [cosinus * r, y, sinus * r], [0, y, 0], 0.14, 0.18, 2.7 + (y - y0) / 12);
      }

      beam(
        macon,
        [cosinus * r * 0.96, y2, sinus * r * 0.96],
        [cosinus * 0.1, y3, sinus * 0.1],
        0.18,
        0.2,
        5 + i * 0.08,
        RM.OAK,
        0,
        true,
      );
      for (let k = 1; k < 6; k++) {
        const u = k / 6;
        const q = r * 0.94 * (1 - u);
        beam(
          macon,
          [cosinus * q, lerp(y2, y3, u), sinus * q],
          [cosinus2 * q, lerp(y2, y3, u), sinus2 * q],
          0.11,
          0.13,
          6 + k * 0.3,
        );
      }
    }

    return macon;
  },
  flecheLead(dims, { seed = 427 } = {}) {
    const macon = new Mason(seed);
    const R = roofDims(dims);
    macon.f = G0();
    const y1 = R.rg + 1.6;
    const y2 = y1 + 5.2;
    const y3 = y2 + 19;
    const rayon = 2.3;
    const nombre = 8;
    for (let i = 0; i < nombre; i++) {
      const angle = ((i + 0.5) / nombre) * 2 * PI;
      const cosinus = cos(angle);
      const sinus = sin(angle);
      const angle2 = ((i + 1.5) / nombre) * 2 * PI;
      const cosinus2 = cos(angle2);
      const sinus2 = sin(angle2);
      const am = ((i + 1) / nombre) * 2 * PI;
      const o = [cos(am), 0.15, sin(am)];
      sheet(
        macon,
        [cosinus * rayon, R.rg - 3.4, sinus * rayon],
        [cosinus2 * rayon, R.rg - 3.4, sinus2 * rayon],
        [cosinus2 * rayon, y1, sinus2 * rayon],
        [cosinus * rayon, y1, sinus * rayon],
        i * 0.05,
        2,
        { w: 0.85, l: 1.7, out: o },
      );
      beam(
        macon,
        [cosinus * rayon, y1, sinus * rayon],
        [cosinus * rayon, y2 + 0.1, sinus * rayon],
        0.26,
        0.26,
        2 + i * 0.05,
        RM.LEAD,
        0,
      );
      beam(
        macon,
        [cosinus * rayon, y1 + 0.05, sinus * rayon],
        [cosinus2 * rayon, y1 + 0.05, sinus2 * rayon],
        0.3,
        0.2,
        2.1,
        RM.LEAD,
        0,
      );
      beam(
        macon,
        [cosinus * rayon, y2 + 0.05, sinus * rayon],
        [cosinus2 * rayon, y2 + 0.05, sinus2 * rayon],
        0.34,
        0.3,
        2.6,
        RM.LEAD,
        0,
      );
      // arcatures ajourées et gâblets de plomb
      const mx = ((cosinus + cosinus2) / 2) * rayon;
      const mz = ((sinus + sinus2) / 2) * rayon;
      const tx = -sin(am);
      const tz = cos(am);
      const hw = rayon * sin(PI / 8) - 0.1;
      let pv = null;
      for (let k = 0; k <= 8; k++) {
        const q = (k / 8) * PI;
        const p = [
          mx + tx * cos(q) * hw * 0.92, y2 - 1.35 + sin(q) * 0.95, mz + tz * cos(q) * hw * 0.92,
        ];
        if (pv) {
          beam(macon, pv, p, 0.16, 0.14, 2.5, RM.LEAD, 1);
        }

        pv = p;
      }

      macon.stone(3, RM.LEAD);
      {
        const liste = [[-hw - 0.1, y2 + 0.15], [hw + 0.1, y2 + 0.15], [0, y2 + 2.3]].map(([u, y]) =>
          macon.v(mx * 1.05 + tx * u, y, mz * 1.05 + tz * u, cos(am), 0.1, sin(am), 1, 1, 1, 1),
        );
        macon.tri(liste[0], liste[1], liste[2], 0);
      }

      for (const sg of [-1, 1]) {
        beam(
          macon,
          [mx * 1.06 + tx * sg * (hw + 0.12), y2 + 0.12, mz * 1.06 + tz * sg * (hw + 0.12)],
          [mx * 1.06, y2 + 2.4, mz * 1.06],
          0.12,
          0.12,
          3.1,
          RM.LEAD,
          1,
        );
      }

      sheet(
        macon,
        [cosinus * rayon * 0.97, y2 + 0.1, sinus * rayon * 0.97],
        [cosinus2 * rayon * 0.97, y2 + 0.1, sinus2 * rayon * 0.97],
        [cosinus2 * 0.09, y3, sinus2 * 0.09],
        [cosinus * 0.09, y3, sinus * 0.09],
        3.2 + i * 0.06,
        8,
        { w: 0.75, l: 1.9, out: o, roll: false },
      );
      {
        const V = (cc, ss, q, Y, n, x, y) =>
          macon.v(cc * q, Y, ss * q, n[0], n[1], n[2], x, y, 1, 1);
        macon.stone(2.2 + i * 0.02, RM.LEAD);
        const up = [0, 1, 0];
        macon.tri(
          V(cosinus, sinus, rayon, y1 + 0.12, up, 0, 0),
          V(cosinus2, sinus2, rayon, y1 + 0.12, up, 1.7, 0),
          V(cosinus, sinus, 0.02, y1 + 0.2, up, 0.9, 2.2),
          0,
        );
      }

      const m = 9;
      for (let k = 0; k < m; k++) {
        const u0 = k / m;
        const u1 = (k + 1) / m;
        const q = (u) => lerp(rayon * 0.99, 0.1, u);
        const Y = (u) => lerp(y2 + 0.1, y3, u);
        beam(
          macon,
          [cosinus * q(u0), Y(u0), sinus * q(u0)],
          [cosinus * q(u1), Y(u1), sinus * q(u1)],
          0.13,
          0.13,
          4 + u0 * 4.4,
          RM.LEAD,
          1,
        );
        if (k < m - 1) {
          const u = u1;
          const p = [cosinus * (q(u) + 0.05), Y(u), sinus * (q(u) + 0.05)];
          beam(
            macon,
            p,
            [p[0] + cosinus * 0.28, p[1] + 0.22, p[2] + sinus * 0.28],
            0.12,
            0.1,
            4.1 + u0 * 4.4,
            RM.LEAD,
            1,
          );
        }
      }
    }

    macon.stone(8.6, RM.GOLD);
    macon.lathe(
      0,
      0,
      [
        [
          ...Array.from({ length: 7 }, (_, i) => {
            const angle = -PI / 2 + (i / 6) * PI;
            return [
              0.26 * cos(angle) + 0.001, y3 + 0.35 + 0.26 * sin(angle), cos(angle), sin(angle),
            ];
          }),
        ],
      ],
      { n: 12 },
    );
    beam(macon, [0, y3 - 0.2, 0], [0, y3 + 3.0, 0], 0.08, 0.08, 8.8, RM.GOLD);
    beam(macon, [-0.6, y3 + 2.0, 0], [0.6, y3 + 2.0, 0], 0.08, 0.08, 9, RM.GOLD);
    macon.stone(9.2, RM.GOLD);
    {
      const y = y3 + 3.0;
      const liste = [
        [-0.5, 0], [-0.32, 0.28], [0.12, 0.2], [0.3, 0.42], [0.42, 0.34], [0.36, 0.2], [0.2, 0],
        [-0.1, -0.1],
      ];
      for (const s of [-1, 1]) {
        const I = liste.map((p) => macon.v(p[0], y + p[1] + 0.1, s * 0.015, 0, 0, s, 1, 1, 1, 1));
        for (let k = 1; k < liste.length - 1; k++) {
          macon.tri(I[0], I[k], I[k + 1], 0);
        }
      }
    }

    return macon;
  },
  /** Planchers d'une tour : solives et madriers à chaque étage donné. */
  planchers(dims, { ys: liste, w = 5.6, seed = 441 } = {}) {
    const macon = new Mason(seed);
    macon.f = G0();
    liste.forEach((y, rang) => {
      if (y > dims.yT + 1) {
        for (let i = 0; i < 6; i++) {
          const z = lerp(-w + 0.5, w - 0.5, i / 5);
          beam(
            macon,
            [-w, y - 0.23, z],
            [w, y - 0.23, z],
            0.28,
            0.3,
            rang * 2 + i * 0.1,
            RM.OAK,
            0,
            true,
          );
        }
      }

      const nombre = 24;
      for (let i = 0; i < nombre; i++) {
        const x = lerp(-w, w, (i + 0.5) / nombre);
        beam(
          macon,
          [x, y - 0.04, -w],
          [x, y - 0.04, w],
          (2 * w) / nombre - 0.012,
          0.075,
          rang * 2 + 0.8 + i * 0.04,
          RM.OAK,
          0,
        );
      }
    });
    return macon;
  },
  /** Beffroi de charpente et cloches, dans une tour. */
  bells(dims, { seed = 431, k = 1 } = {}) {
    const macon = new Mason(seed);
    const v = levels(dims);
    const y0 = v.g3 + 1.4;
    const w = 3.6;
    macon.f = G0();
    for (const x of [-w, 0, w]) {
      for (const z of [-w, w]) {
        beam(
          macon,
          [x, y0, z],
          [x * 0.94, y0 + 12.5, z * 0.94],
          0.34,
          0.34,
          0.2 + (x + w) * 0.05,
          RM.OAK,
          0,
          true,
        );
      }
    }

    for (const y of [y0, y0 + 4.2, y0 + 8.4, y0 + 12.3]) {
      for (const z of [-w, w]) {
        beam(
          macon,
          [-w - 0.3, y, z * 0.97],
          [w + 0.3, y, z * 0.97],
          0.3,
          0.34,
          1 + (y - y0) * 0.1,
          RM.OAK,
          0,
          true,
        );
      }

      for (const x of [-w, 0, w]) {
        beam(
          macon,
          [x * 0.97, y, -w - 0.3],
          [x * 0.97, y, w + 0.3],
          0.3,
          0.34,
          1.2 + (y - y0) * 0.1,
        );
      }
    }

    for (const z of [-w, w]) {
      for (const s of [-1, 1]) {
        for (const l of [0, 4.2, 8.4]) {
          beam(
            macon,
            [s * w, y0 + l, z * 0.97],
            [0, y0 + l + 4.2, z * 0.97],
            0.2,
            0.22,
            2.4 + l * 0.1,
            RM.OAK,
            1,
          );
        }
      }
    }

    const bell = (x, y, z, r, t) => {
      macon.stone(t, RM.BRONZE, [x, y, z]);
      const liste = [
        [0.02, 1.02], [0.42, 0.98], [0.52, 0.86], [0.57, 0.62], [0.64, 0.36], [0.78, 0.16], [1, 0],
        [0.96, -0.03],
      ].map((p) => [p[0] * r, y + p[1] * r * 1.55]);
      const st = liste.map((p, i) => {
        const a = liste[max(0, i - 1)];
        const c = liste[min(liste.length - 1, i + 1)];
        const dr = c[0] - a[0];
        const dy = c[1] - a[1];
        const distance = hypot(dr, dy);
        return [p[0], p[1], -dy / distance, dr / distance];
      });
      macon.lathe(x, z, [st], { n: 24, g: 0 });
      macon.lathe(x, z, [st.map((p) => [p[0] * 0.93, p[1] - 0.02, -p[2], -p[3]])], { n: 20, g: 1 });
      beam(
        macon,
        [x - r * 1.5, y + r * 1.72, z],
        [x + r * 1.5, y + r * 1.72, z],
        r * 0.34,
        r * 0.4,
        t - 0.3,
        RM.OAK,
      );
      beam(macon, [x, y + r * 1.5, z], [x, y - r * 0.12, z], 0.07, 0.07, t + 0.1, RM.IRON);
    };

    bell(-1.8, y0 + 5.0, 0, 1.12 * k, 5);
    bell(1.8, y0 + 5.0, 0, 0.96 * k, 6);
    bell(-1.8, y0 + 9.1, 0, 0.72 * k, 7);
    bell(1.8, y0 + 9.1, 0, 0.62 * k, 8);
    return macon;
  },
};
