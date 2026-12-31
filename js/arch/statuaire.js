// Les statues : visages, vêtements à plis, gestes et socles, taillés par le calcul.

import { MAT } from './builder.js';
import { lerp, clamp, hash2 } from '../core/util.js';
const { PI, cos, sin, sqrt, abs, max, min, exp, pow, hypot, round, sign, atan2, asin } = Math;

// ─────────────────────────────────────────────────────────────────────────────
// L'imagier. Statues-colonnes hiératiques, tympans et voussures, d'après Chartres (portail royal),
// Saint-Denis et Senlis :
// corps étirés tenus dans leur bloc, plis serrés, têtes déjà vivantes. Chaque figure est taillée
// d'une pierre et posée d'un coup.
// Repère d'une figure : x vers sa gauche, y vers le haut, z vers le spectateur ; 1 = hauteur
// debout, des pieds au sommet du crâne.
// Les grands volumes sont en géométrie ; les plis fins sont creusés par le matériau « sculpture »,
// à partir de deux valeurs
//  portées par chaque sommet : le rang du pli (phase) et sa profondeur (relief).
// ─────────────────────────────────────────────────────────────────────────────
/**
 * Teintes de la polychromie, visibles quand la cathédrale est peinte (ou toujours, avec b.peint =
 * 16 : statue de bois peint).
 */
const TE = { chair: 1, poil: 2, rouge: 3, bleu: 4, vert: 5, ocre: 6, or: 7, blanc: 8, pourpre: 9 };
const ETOFFES = [3, 4, 5, 6, 9];
const sm = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

const g2 = (x, w) => exp(-(x / w) * (x / w));
const courbe = (pts) => (x) => {
  let i = 1;
  while (i < pts.length - 1 && x > pts[i][0]) {
    i++;
  }

  const liste = pts[i - 1];
  const b = pts[i];
  const t = sm(liste[0], b[0], x);
  return liste.map((v, rang) => lerp(v, b[rang], t));
};

/** Courbe lisse passant par les points (Catmull-Rom), composante par composante. */
const passe = (liste) => (u) => {
  const n = liste.length - 1;
  const x = clamp(u) * n;
  const i = min(n - 1, x | 0);
  const t = x - i;
  const A = liste[max(0, i - 1)];
  const B = liste[i];
  const C = liste[i + 1];
  const D = liste[min(n, i + 2)];
  return B.map(
    (b, rang) =>
      0.5 *
      (2 * b +
        (C[rang] - A[rang]) * t +
        (2 * A[rang] - 5 * b + 4 * C[rang] - D[rang]) * t * t +
        (3 * b - A[rang] - 3 * C[rang] + D[rang]) * t * t * t),
  );
};

/**
 * Place une figure. o : pieds, dans le repère du mur ; z : direction du regard [s, d] ; h : hauteur ;
 * roll : inclinaison dans le plan (voussures) ; plat : aplatissement du relief ; large : carrure.
 */
export function pose(o, z, h, { roll = 0, plat = 1, large = 1 } = {}) {
  const distance = hypot(z[0], z[1]) || 1;
  const liste = [z[0] / distance, 0, z[1] / distance];
  const X0 = [liste[2], 0, -liste[0]];
  const cosinus = cos(roll);
  const sinus = sin(roll);
  const Y = [0, 1, 0].map((v, i) => v * cosinus + X0[i] * sinus);
  const X = X0.map((v, i) => v * cosinus - (i === 1 ? 1 : 0) * sinus);
  return {
    o,
    X: X.map((v) => v * h * large),
    Y: Y.map((v) => v * h),
    Z: liste.map((v) => v * h * plat),
    h,
  };
}

const va = (T, p) => [
  T.o[0] + T.X[0] * p[0] + T.Y[0] * p[1] + T.Z[0] * p[2],
  T.o[1] + T.X[1] * p[0] + T.Y[1] * p[1] + T.Z[1] * p[2],
  T.o[2] + T.X[2] * p[0] + T.Y[2] * p[1] + T.Z[2] * p[2],
];
/**
 * Repère enfant : déplacé en p, tourné autour de la verticale (lacet), couché de côté (penche) ou
 * baissé (incline).
 */
const sous = (T, p, { lacet = 0, k = 1, penche = 0, incline = 0 } = {}) => {
  let { X: liste, Y, Z } = T;
  const R = (A, B, t) => {
    const cosinus = cos(t);
    const sinus = sin(t);
    return [
      A.map((v, i) => v * cosinus + B[i] * sinus),
      B.map((v, i) => v * cosinus - A[i] * sinus),
    ];
  };

  if (lacet) {
    [Z, liste] = R(Z, liste, lacet);
  }

  if (penche) {
    [Y, liste] = R(Y, liste, penche);
  }

  if (incline) {
    [Y, Z] = R(Y, Z, incline);
  }

  const m = (v) => v * k;
  return { o: va(T, p), X: liste.map(m), Y: Y.map(m), Z: Z.map(m), h: T.h * k };
};

/**
 * Surface paramétrée f(u,v) -> [x, y, z, ombre = 1, phase = 0, relief = 0], normales lissées.
 * vers : ce que regarde l'extérieur ('centre' : s'éloigne du barycentre, 'axe' : s'éloigne de la verticale, 'face' : vers le spectateur).
 */
export function nappe(
  b,
  T,
  f,
  nu,
  nv,
  { boucle = false, vers = 'centre', g = 1, mu = 2, mv = 2, ao = 1, teinte = 0 } = {},
) {
  const N = nu + 1;
  const liste = [];
  const liste2 = [];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const p = f(i / nu, j / nv);
      liste.push(va(T, p));
      liste2.push(p);
    }
  }

  const C = [0, 0, 0];
  for (const p of liste) {
    for (let k = 0; k < 3; k++) {
      C[k] += p[k] / liste.length;
    }
  }

  const at = (i, j) => liste[j * N + i];
  const liste3 = [];
  const Y2 = T.Y[0] ** 2 + T.Y[1] ** 2 + T.Y[2] ** 2;
  let sg = 0;
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const i0 = i > 0 ? i - 1 : boucle ? nu - 1 : 0;
      const i1 = i < nu ? i + 1 : boucle ? 1 : nu;
      const a = at(i0, j);
      const c = at(i1, j);
      const d = at(i, max(0, j - 1));
      const e = at(i, min(nv, j + 1));
      const p = at(i, j);
      const ux = c[0] - a[0];
      const uy = c[1] - a[1];
      const uz = c[2] - a[2];
      const vx = e[0] - d[0];
      const vy = e[1] - d[1];
      const vz = e[2] - d[2];
      let nx = uy * vz - uz * vy;
      let ny = uz * vx - ux * vz;
      let nz = ux * vy - uy * vx;
      const distance = hypot(nx, ny, nz);
      let r = [p[0] - C[0], p[1] - C[1], p[2] - C[2]];
      if (distance < 1e-12) {
        const q = hypot(...r) || 1;
        liste3.push([r[0] / q, r[1] / q, r[2] / q, 1]);
        continue;
      }

      nx /= distance;
      ny /= distance;
      nz /= distance;
      if (vers === 'face') {
        r = T.Z;
      } else if (vers === 'axe') {
        r = [p[0] - T.o[0], p[1] - T.o[1], p[2] - T.o[2]];
        const t = (r[0] * T.Y[0] + r[1] * T.Y[1] + r[2] * T.Y[2]) / Y2;
        r = r.map((v, rang) => v - t * T.Y[rang]);
      }

      sg += nx * r[0] + ny * r[1] + nz * r[2];
      liste3.push([nx, ny, nz, 0]);
    }
  }

  const su = [1];
  const sv = [1];
  const jm = nv >> 1;
  const im = nu >> 1;
  const D = (p, q) => hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  for (let i = 1; i <= nu; i++) {
    su.push(su[i - 1] + D(at(i, jm), at(i - 1, jm)));
  }

  for (let j = 1; j <= nv; j++) {
    sv.push(sv[j - 1] + D(at(im, j), at(im, j - 1)));
  }

  const sens = sg < 0 ? -1 : 1;
  const liste4 = [];
  const h = T.h;
  const ka = b.ao;
  const tint = b.tint;
  b.tint = teinte + (b.peint || 0);
  for (let q = 0; q < liste.length; q++) {
    const p = liste[q];
    const n = liste3[q];
    const a = liste2[q];
    const e = n[3] ? 1 : sens;
    b.ao = max(16, min(255, round(255 * (a[3] ?? 1) * ao)));
    liste4.push(
      b.v(
        p[0],
        p[1],
        p[2],
        n[0] * e,
        n[1] * e,
        n[2] * e,
        su[q % N],
        sv[(q / N) | 0],
        ((a[4] || 0) + 16) / 8,
        (a[5] || 0) * h * 100,
      ),
    );
  }

  b.ao = ka;
  b.tint = tint;
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      b.quadI(
        liste4[j * N + i],
        liste4[j * N + i + 1],
        liste4[(j + 1) * N + i + 1],
        liste4[(j + 1) * N + i],
        g,
      );
    }
  }

  if (g === 1 && mu) {
    for (let j = 0; j < nv; j += mv) {
      for (let i = 0; i < nu; i += mu) {
        const i1 = min(nu, i + mu);
        const j1 = min(nv, j + mv);
        b.quadI(liste4[j * N + i], liste4[j * N + i1], liste4[j1 * N + i1], liste4[j1 * N + i], 3);
      }
    }
  }
}

/** Membre : tube de rayon variable le long de points [x,y,z,r]. plis(u,v) -> [phase, relief]. */
function tube(
  macon,
  T,
  pts,
  { n = 8, m = 8, ry = 1, ao = 1, mu = 2, plis = null, teinte = 0, bout = 0.55 } = {},
) {
  const C = passe(pts);
  let R = null;
  const liste = [];
  for (let i = 0; i <= m; i++) {
    const u = i / m;
    const a = C(max(0, u - 0.02));
    const c = C(min(1, u + 0.02));
    const t = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const distance = hypot(...t) || 1;
    t[0] /= distance;
    t[1] /= distance;
    t[2] /= distance;
    let r = R || (abs(t[2]) < 0.8 ? [0, 0, 1] : [1, 0, 0]);
    const q = r[0] * t[0] + r[1] * t[1] + r[2] * t[2];
    r = [r[0] - q * t[0], r[1] - q * t[1], r[2] - q * t[2]];
    const L = hypot(...r) || 1;
    r = r.map((v) => v / L);
    R = r;
    liste.push([
      C(u), r, [t[1] * r[2] - t[2] * r[1], t[2] * r[0] - t[0] * r[2], t[0] * r[1] - t[1] * r[0]],
    ]);
  }

  nappe(
    macon,
    T,
    (u, v) => {
      const [p, r, s] = liste[round(v * m)];
      const angle = u * 2 * PI;
      const k = p[3] * (v === 0 || v === 1 ? bout : 1);
      const c = cos(angle) * k;
      const d = sin(angle) * k * ry;
      const L = plis ? plis(u, v) : [0, 0];
      return [
        p[0] + r[0] * c + s[0] * d, p[1] + r[1] * c + s[1] * d, p[2] + r[2] * c + s[2] * d, 1, L[0],
        L[1],
      ];
    },
    n,
    m,
    { boucle: true, ao, mu, mv: 2, teinte },
  );
}

const boule = (macon, T, c, r, { n = 8, m = 6, ao = 1, mu = 2, teinte = 0 } = {}) =>
  nappe(
    macon,
    T,
    (u, v) => {
      const angle = u * 2 * PI;
      const e = (v - 0.5) * PI;
      return [
        c[0] + r[0] * cos(e) * sin(angle), c[1] + r[1] * sin(e), c[2] + r[2] * cos(e) * cos(angle),
      ];
    },
    n,
    m,
    { boucle: true, ao, mu, mv: 2, teinte },
  );

/** Petit parallélépipède dans le repère de la figure. */
function boite(b, T, c, h, { rx = 0, rz = 0, ao = 0.95, teinte = 0 } = {}) {
  const cosinus = cos(rx);
  const sinus = sin(rx);
  const cosinus2 = cos(rz);
  const sinus2 = sin(rz);
  const P = (x, y, z) => {
    let X = x * h[0];
    let Y = y * h[1];
    let Z = z * h[2];
    [Y, Z] = [Y * cosinus - Z * sinus, Y * sinus + Z * cosinus];
    [X, Y] = [X * cosinus2 - Y * sinus2, X * sinus2 + Y * cosinus2];
    return va(T, [c[0] + X, c[1] + Y, c[2] + Z]);
  };

  const ka = b.ao;
  const tint = b.tint;
  b.ao = round(255 * ao);
  b.tint = teinte + (b.peint || 0);
  for (const [a, u, v] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) {
    for (const s of [-1, 1]) {
      const q = (i, j) => {
        const p = [0, 0, 0];
        p[a] = s;
        p[u] = i;
        p[v] = j;
        return P(...p);
      };

      const liste = [q(-1, -1), q(1, -1), q(1, 1), q(-1, 1)];
      const M = q(0, 0);
      const O = va(T, c);
      const n = [M[0] - O[0], M[1] - O[1], M[2] - O[2]];
      const I = liste.map((p, i) =>
        b.v(
          p[0],
          p[1],
          p[2],
          n[0],
          n[1],
          n[2],
          1 + (i === 1 || i === 2 ? h[u] * 2 * T.h : 0),
          1 + (i > 1 ? h[v] * 2 * T.h : 0),
          2,
          0,
        ),
      );
      b.quadI(...I, 1);
      b.quadI(...I, 3);
    }
  }

  b.ao = ka;
  b.tint = tint;
}

// ── Têtes ────────────────────────────────────────────────────────────────────
/** Relief du visage : X, Y de -1 à 1 sur l'ovale. Rend [avancée, ombre]. */
const visage = (X, Y, mince) => {
  const q = abs(X);
  let d = 0;
  let o = 1;
  const ya = 0.245 + 0.08 * (1 - ((q - 0.42) / 0.38) ** 2);
  d += 0.0046 * g2(Y - ya, 0.07) * sm(0.86, 0.66, q) * sm(0.03, 0.16, q);
  d -= 0.0085 * g2(q - 0.4, 0.25) * g2(Y - 0.11, 0.115);
  const el = ((q - 0.4) / 0.205) ** 2;
  const h = 0.078 * pow(max(0, 1 - el), 0.7);
  if (el < 1) {
    const t = (Y - 0.095) / max(h, 0.02);
    if (abs(t) < 1) {
      d += 0.0068 * sqrt(1 - t * t) * sqrt(1 - el);
    }

    d += 0.0016 * g2(Y - 0.1 - h, 0.03) * sm(1, 0.8, el);
    o -=
      0.42 * g2(Y - 0.09 - h, 0.024) * sm(1, 0.7, el) +
      0.2 * g2(Y - 0.095 + h, 0.02) * sm(1, 0.7, el);
  }

  o -= 0.25 * g2(q - 0.16, 0.07) * g2(Y - 0.12, 0.1);
  const n = sm(0.26, -0.2, Y) * sm(-0.345, -0.265, Y);
  const w = lerp(0.085, 0.15, sm(0.2, -0.22, Y));
  d += lerp(0.004, 0.0175, sm(0.22, -0.24, Y)) * n * g2(X, w);
  d += 0.0045 * g2(q - 0.165, 0.06) * g2(Y + 0.232, 0.06);
  o -= 0.4 * g2(Y + 0.345, 0.04) * sm(0.26, 0.1, q);
  d +=
    0.0026 * g2(Y + 0.42, 0.034) * sm(0.42, 0.12, q) +
    0.0032 * g2(Y + 0.55, 0.044) * sm(0.36, 0.1, q) -
    0.0034 * g2(Y + 0.484, 0.022) * sm(0.44, 0.34, q);
  o -=
    0.55 * g2(Y + 0.484, 0.021) * sm(0.39, 0.31, q) + 0.18 * g2(Y + 0.645, 0.04) * sm(0.3, 0.1, q);
  d += 0.0115 * sm(-0.25, -0.86, Y) * sm(0.72, 0.1, q);
  d +=
    0.0036 * g2(q - 0.6, 0.2) * g2(Y + 0.04, 0.16) -
    0.004 * mince * g2(q - 0.56, 0.18) * g2(Y + 0.42, 0.17);
  return [d, o];
};

function tete(
  macon,
  T,
  {
    barbe = 0,
    voile = 0,
    couronne = 0,
    nimbe = 0,
    bonnet = 0,
    long = 0,
    fin = 1,
    seed = 1,
    mince = 0.5,
    dos = false,
  } = {},
) {
  const NU = 2 * round(18 * fin);
  const NV = round(34 * fin);
  const ph = hash2(seed, 5) * 6;
  const meche = 1 + hash2(seed, 6);
  const AM = 2.35;
  nappe(
    macon,
    T,
    (u, v) => {
      const s = u * 2 - 1;
      const angle = AM * (0.42 * s + 0.58 * s * s * s);
      const t = v * 2 - 1;
      const e = (PI / 2) * (0.56 * t + 0.44 * t * t * t);
      const q = abs(angle);
      const cosinus = cos(e);
      const Y = sin(e);
      const X = cosinus * sin(angle);
      let x = 0.0445 * X;
      let y = 0.0625 * Y;
      let z = 0.054 * cos(angle) * pow(max(0, cosinus), 0.78);
      let o = 1;
      let P = 0;
      let L = 0;
      x *= 1 - 0.22 * sm(-0.1, -0.92, Y);
      const face = sm(1.42, 0.95, q) * sm(0.8, 0.62, Y);
      const [d, om] = visage(X, Y, mince);
      z += d * face;
      o = lerp(1, om, face);
      const top =
        max(
          sm(0.62, 0.7, Y + 0.1 * g2(angle, 0.25)),
          sm(1.12, 1.24, q) * sm(long ? -1.1 : -0.55, long ? -0.95 : -0.4, Y),
        ) * (voile || bonnet ? 0 : 1);
      let R = 0;
      if (top > 0) {
        R += top * 0.0085;
        P = q * 4.2 * meche + 2.2 * sin(Y * 2.4 + ph) * clamp(angle / 0.5, -1, 1) + Y * 1.2;
        L = 0.003 * top;
        o -= 0.2 * g2(Y - 0.6, 0.05) * sm(1.1, 0.8, q);
      }

      if (barbe) {
        const k = sm(-0.3, -0.5, Y) * sm(1.62, 1.12, q);
        const j = sm(-0.45, -0.95, Y) * sm(1.25, 0.3, q);
        y -= 0.042 * barbe * j;
        z += (0.0075 * k + 0.01 * j) * min(1, barbe);
        x *= 1 + 0.1 * k;
        const m = max(
          k * (1 - g2(Y + 0.5, 0.1) * sm(0.42, 0.3, q)),
          g2(Y + 0.375, 0.05) * sm(0.62, 0.34, q) * sm(0.03, 0.12, q),
        );
        if (m > 0.02) {
          P =
            angle * 5.2 * meche +
            0.9 * sin(Y * 7 + ph) +
            (Y + 0.38) * 2 * sign(angle) * sm(0.7, 0.2, q);
          L = 0.0034 * m;
          z += 0.0035 * m * face;
          o -= 0.12 * m;
        }
      }

      const k = 1 + R / 0.05;
      return [x * k, y * (1 + R / 0.068), z * k, clamp(o, 0.3, 1), P, L];
    },
    NU,
    NV,
    { mu: 4, mv: 4, teinte: TE.chair },
  );
  if (dos) {
    nappe(
      macon,
      T,
      (u, v) => {
        const angle = lerp(2.2, 2 * PI - 2.2, u);
        const e = (v - 0.5) * PI;
        const cosinus = cos(e);
        return [
          0.053 * cosinus * sin(angle), 0.0685 * sin(e), 0.062 * pow(cosinus, 0.8) * cos(angle),
          0.75, angle * 4.2, 0.0025,
        ];
      },
      6,
      8,
      { vers: 'axe', mu: 6, mv: 4, teinte: voile ? TE.blanc : TE.poil },
    );
  } // nuque

  if (voile) {
    for (const s of [-1, 1]) {
      nappe(
        macon,
        T,
        (u, v) => {
          const y = lerp(-0.1, 0.0712, v);
          const e = asin(clamp(y / 0.0725, -1, 1));
          const o0 = 0.9 * sm(0.056, 0.03, y) + 0.1 * sm(0, -0.09, y);
          const angle = lerp(o0, 2.3, u);
          const ce = y > 0 ? cos(e) : 1;
          const bas = sm(0.01, -0.08, y);
          const W = (0.0515 + 0.012 * bas) * (0.12 + 0.88 * ce);
          const D = 0.0605 * (0.12 + 0.88 * ce) * (1 - 0.22 * bas);
          const w = 0.0022 * cos(u * 14 + y * 40) * bas;
          return [
            s * (W + w) * sin(angle), y,
            (D + w) * cos(angle) + 0.003 * sm(0.06, 0.03, y) * sm(0.3, 0, u),
            0.66 + 0.34 * sm(0, 0.12, u), u * 4.5 + y * 30, 0.0032 * sm(0.03, -0.03, y) + 0.001,
          ];
        },
        12,
        14,
        { vers: 'axe', mu: 4, mv: 7, teinte: TE.blanc },
      );
    }
  }

  if (bonnet) {
    nappe(
      macon,
      T,
      (u, v) => {
        const angle = (u - 0.5) * 4.6;
        const e = lerp(0.6, PI / 2, v);
        return [
          0.0535 * cos(e) * sin(angle), 0.01 + 0.064 * sin(e),
          0.062 * pow(cos(e), 0.9) * cos(angle), 1 - 0.4 * g2(v, 0.08), angle * 2.6,
          0.0035 * sm(1, 0.5, v),
        ];
      },
      18,
      6,
      { mu: 3, mv: 3, teinte: TE.rouge },
    );
  }

  if (long && !voile) {
    for (const s of [-1, 1]) {
      tube(
        macon,
        T,
        [
          [s * 0.041, 0.01, -0.012, 0.014], [s * 0.05, -0.035, -0.006, 0.0165],
          [s * 0.057, -0.082, 0.006, 0.0165], [s * 0.062, -0.125, 0.022, 0.01],
        ],
        { n: 8, m: 7, plis: (u, v) => [u * 5 + v * 2.2, 0.0032], teinte: TE.poil },
      );
    }
  }

  if (couronne) {
    nappe(
      macon,
      T,
      (u, v) => {
        const angle = (u - 0.5) * (dos ? 2 * PI : 5.0);
        const f = abs(((u * 7 + 0.5) % 1) - 0.5) * 2;
        const j = round(v * 5);
        const w = [0, 0.22, 0.22, 0.4, 0.4, 1][j];
        const y =
          j < 5
            ? 0.022 + 0.055 * w * 0.55
            : 0.0355 + 0.023 * (f < 0.72 ? sqrt(1 - (f / 0.72) ** 2) : 0);
        const r = [0.002, 0.0065, 0.0065, 0.005, 0.005, 0.0085][j];
        return [
          (0.053 + r) * sin(angle),
          y,
          (0.061 + r) * cos(angle),
          j === 5 ? 1 : 0.86,
          u * 28 - 14,
          j === 2 || j === 3 ? 0.002 : 0,
        ];
      },
      56,
      5,
      { vers: 'axe', mu: 4, mv: 5, teinte: TE.or },
    );
  }

  if (nimbe) {
    disque(macon, T, [0, 0.006, -0.022], 0.108, 0.01, nimbe === 2);
  }
}

/** Nimbe : disque à bord mouluré, derrière la tête. */
function disque(macon, T, c, r, e, dos = false) {
  const liste = [[0.02, e], [0.8, e], [0.84, e * 1.8], [0.94, e * 1.8], [1, e], [1, -e * 0.4]];
  if (dos) {
    liste.push([0.02, -e * 0.4]);
  }

  const J = liste.length - 1;
  nappe(
    macon,
    T,
    (u, v) => {
      const j = round(v * J);
      const [k, z] = liste[j];
      const angle = u * 2 * PI;
      return [
        c[0] + r * k * sin(angle),
        c[1] + r * k * cos(angle),
        c[2] + z,
        1,
        u * 30 - 15,
        j === 1 ? 0.0022 : 0,
      ];
    },
    30,
    J,
    { boucle: true, vers: 'face', mu: 3, mv: 5, ao: 0.9, teinte: TE.or },
  );
}

// ── Mains ────────────────────────────────────────────────────────────────────
/** Main posée en w, doigts dans la direction u, paume vers p. k : côté. */
function main(macon, T, liste, u, p, k, geste = 'plat', e = 1) {
  const nrm = (v) => {
    const distance = hypot(...v) || 1;
    return v.map((x) => x / distance);
  };

  const U = nrm(u);
  const P0 = nrm(p);
  const q = U[0] * P0[0] + U[1] * P0[1] + U[2] * P0[2];
  const P = nrm(P0.map((v, i) => v - q * U[i]));
  const S = [U[1] * P[2] - U[2] * P[1], U[2] * P[0] - U[0] * P[2], U[0] * P[1] - U[1] * P[0]].map(
    (v) => -v * k,
  );
  const at = (a, c, d) => liste.map((v, i) => v + e * (U[i] * a + S[i] * c + P[i] * d));
  nappe(
    macon,
    T,
    (s, v) => {
      const angle = s * 2 * PI;
      const W = lerp(0.0092, 0.015, sm(0.3, 0.8, v)) * (v === 1 ? 0.8 : 1);
      const D = lerp(0.0085, 0.0055, v) * (v === 1 ? 0.6 : 1);
      return at(v * 0.05 - 0.02, W * cos(angle), D * sin(angle));
    },
    8,
    4,
    { boucle: true, mu: 4, mv: 3, teinte: TE.chair },
  );
  for (let i = 0; i < 4; i++) {
    const c = (1.5 - i) * 0.0072;
    const plie =
      geste === 'benir' && i > 1 ? 1 : geste === 'serre' ? 1 : geste === 'tient' ? 0.45 : 0.12;
    const L = [0.027, 0.031, 0.029, 0.023][i] * (plie > 0.8 ? 0.8 : 1);
    tube(
      macon,
      T,
      [0, 0.5, 1].map((t) => {
        const g = plie * 2.2 * t + 0.001;
        return [
          ...at(0.028 + ((L * sin(g)) / g) * t, c * (1 + 0.22 * t), ((L * (1 - cos(g))) / g) * t),
          (0.0046 - 0.0012 * t) * e,
        ];
      }),
      { n: 5, m: 3, mu: 0, teinte: TE.chair },
    );
  }

  tube(
    macon,
    T,
    [
      [...at(0.006, 0.013, 0.003), 0.0052 * e],
      [...at(0.02, 0.019, 0.007), 0.005 * e],
      [...at(0.031, 0.0165, 0.011), 0.0036 * e],
    ],
    { n: 5, m: 3, mu: 0, teinte: TE.chair },
  );
}

// ── Corps drapés ─────────────────────────────────────────────────────────────
const GAB = courbe(
  [
    [0.03, 0.088, 0.068], [0.1, 0.084, 0.065], [0.3, 0.079, 0.063], [0.5, 0.081, 0.066],
    [0.6, 0.069, 0.056], [0.7, 0.078, 0.061], [0.775, 0.085, 0.058], [0.825, 0.076, 0.049],
    [0.852, 0.048, 0.038], [0.89, 0.03, 0.032],
  ].map((p) => p),
);
const gab = (y) => {
  const t = GAB(y);
  return [t[1], t[2]];
};

const robe = (angle, y, m, r = 0) => {
  const [X, Z] = gab(y);
  const k = lerp(m, 1, sm(0.84, 0.885, y));
  const cosinus = cos(angle);
  const sinus = sin(angle);
  return [
    (X * k + r) * sign(sinus) * pow(abs(sinus), 0.9), y,
    (Z + r) * sign(cosinus) * pow(abs(cosinus), 0.9),
  ];
};

const bras0 = (q, y) => 0.021 * g2(q - 1.52, 0.62) * sm(0.585, 0.665, y) * sm(0.845, 0.775, y); // le bras, serré contre le corps sous le manteau

/**
 * Le corps et son vêtement. style : 'ouvert' (manteau sur la tunique), 'drape' (pallium en
 * travers), 'bliaud' (dame à la taille haute).
 */
function corps(
  macon,
  T,
  {
    maigre = 0.86,
    style = 'ouvert',
    y0 = 0.035,
    dy = 0,
    seed = 1,
    fin = 1,
    C = [3, 4],
    bas = true,
    dos = false,
  } = {},
) {
  const h = (i) => hash2(seed, i);
  const f0 = h(3) * 6.28;
  const m = maigre;
  const F = (v) => max(3, round(v * fin));
  const D = (p) => {
    p[1] += dy;
    return p;
  };

  const dame = style === 'bliaud';
  const Np = dame ? 8.2 : 6.0;
  // jupe de la tunique : plis serrés, tuyaux d'orgue jusqu'aux pieds
  if (bas) {
    nappe(
      macon,
      T,
      (u, v) => {
        const angle = (u - 0.5) * 2.5;
        const q = abs(angle);
        const y = lerp(y0, 0.606, v);
        let r =
          0.005 * sm(0.11, 0.03, y) +
          0.004 * g2(q - 0.42, 0.2) * g2(y - 0.3, 0.07) -
          0.005 * g2(angle, 0.17) * sm(0.5, 0.28, y);
        return D([
          ...robe(angle, y, m, r),
          1 - 0.18 * g2(angle, 0.15) * sm(0.5, 0.3, y),
          angle * Np + 0.34 * sin(angle * 7 + f0) + 0.16 * sin(y * 11 + f0) * sm(0.6, 0.3, y),
          lerp(0.004, 0.002, v),
        ]);
      },
      F(16),
      F(14),
      { vers: 'axe', mu: 4, mv: 7, teinte: C[1] },
    );
  }

  if (bas) {
    nappe(
      macon,
      T,
      (u, v) => {
        const j = round(v * 3);
        const a = (u - 0.5) * 2.5;
        const y = y0 + 0.034 * v;
        const L = [0.0045, 0.0075, 0.0075, 0.0045][j];
        return D([...robe(a, y, m, 0.005 + L), 1, u * 26 - 13, j === 1 || j === 2 ? 0.0016 : 0]);
      },
      F(16),
      3,
      { vers: 'axe', mu: 4, mv: 3, teinte: TE.or },
    );
  } // galon du bas

  // corsage : plis suspendus aux épaules
  nappe(
    macon,
    T,
    (u, v) => {
      const angle = (u - 0.5) * 2.6;
      const q = abs(angle);
      const y = lerp(0.6, 0.884, v);
      const k = sm(0.6, 0.63, y) * sm(0.872, 0.84, y);
      return D([
        ...robe(angle, y, m, dame ? 0.0055 * g2(q - 0.55, 0.3) * g2(y - 0.735, 0.035) : 0),
        1,
        (y - 0.74 - (dame ? 0.022 : 0.115) * q * q + 0.004 * sin(y * 47 + f0 + angle)) *
          (dame ? 58 : 40),
        (dame ? 0.0012 : 0.0015) * k * sm(0.62, 0.7, y),
      ]);
    },
    F(14),
    F(12),
    { vers: 'axe', mu: 7, mv: 6, teinte: C[1] },
  );
  const anneau = (y, r, e, corde) =>
    nappe(
      macon,
      T,
      (u, v) => {
        const a = (u - 0.5) * 3.4;
        const w = v * 2 * PI;
        const p = robe(a, y(a), m, r + e * cos(w));
        p[1] += e * 1.25 * sin(w);
        return D([...p, 1, u * 30 - 15 + v * 0.5, corde ? 0.0016 : 0]);
      },
      F(16),
      6,
      { mu: 4, mv: 3, teinte: TE.or },
    ); // ceintures et col
  anneau(() => 0.607, 0.0015, 0.0062, 1);
  anneau(() => 0.862, 0.0035, 0.0052, 0);
  if (dame) {
    anneau((angle) => 0.56 - 0.04 * cos(angle * 0.95), 0.0025, 0.0058, 1);
    for (const s of [-1, 1]) {
      tube(
        macon,
        T,
        [
          [s * 0.006, 0.522 + dy, 0.069, 0.0055], [s * 0.01, 0.42 + dy, 0.071, 0.0048],
          [s * 0.012, 0.3 + dy, 0.071, 0.005], [s * 0.013, 0.265 + dy, 0.071, 0.0085],
        ],
        { n: 6, m: 8, plis: (u, v) => [u * 2 + v * 14, 0.0014], teinte: TE.or },
      );
    }
  }

  // manteau : deux pans qui tombent des épaules, bord épais, grands plis sur les côtés
  const om = (y) =>
    (dame ? 0.92 : 0.66) +
    0.2 * g2(y - 0.665, 0.06) +
    0.16 * sm(0.45, 0.05, y) +
    0.1 * sm(0.82, 0.87, y);
  const y1 = bas ? 0.076 + 0.03 * h(4) : 0.475;
  const nm = F(14);
  for (const s of [-1, 1]) {
    nappe(
      macon,
      T,
      (u, v) => {
        const y = lerp(y1, 0.872, 1 - pow(1 - v, 1.1));
        const o = om(y);
        const i = round(u * nm);
        const t = max(0, (i - 1) / (nm - 1));
        const q = lerp(o, 2.25, pow(t, 1.1));
        const pl = (q - o) / (2.25 - o);
        const k = sm(0.7, 0.54, y);
        const w = 0.5 + 0.5 * cos((pl * 3.1 + 0.1 * sin(y * 5 + f0 + s)) * 2 * PI);
        let r =
          i === 0
            ? 0.0005
            : 0.0125 * sm(0.888, 0.84, y) +
              0.002 +
              (0.0095 * w - 0.003) * k * sm(0, 0.1, pl) +
              bras0(q, y) +
              0.003 * sm(0.13, 0.07, y) +
              (i === 1 ? 0.0015 : 0);
        return D([
          ...robe(s * q, y, m, r),
          i === 0 ? 0.5 : 1 - 0.34 * (1 - w) * k * sm(0, 0.1, pl),
          pl * 9.3 - 4 + 9 * max(0, y - 0.62) + 30 * max(0, y - 0.62) ** 2 + 0.3 * s,
          sm(0.05, 0.12, pl) * lerp(0.0024, 0.0036, k),
        ]);
      },
      nm,
      F(18),
      { vers: 'axe', mu: 4, mv: 6, teinte: C[0] },
    );
  }

  const nd = F(10);
  if (dos) {
    nappe(
      macon,
      T,
      (u, v) => {
        const q = lerp(2.2, 2 * PI - 2.2, u);
        const y = v === 0 ? y0 : lerp(y1, 0.88, (v * nd - 1) / (nd - 1));
        const k = (2 * u - 1) ** 2;
        return D([
          ...robe(
            q,
            y,
            m,
            v === 0 ? 0.002 : lerp(0.008, 0.0125 * sm(0.888, 0.84, y) + 0.002 + bras0(2.25, y), k),
          ),
          0.7,
          u * 6,
          0,
        ]);
      },
      6,
      nd,
      { vers: 'axe', mu: 6, mv: 4, teinte: C[0] },
    );
  } // revers du manteau, vu de l'intérieur par la porte ouverte

  if (style === 'drape') {
    // pallium : un pan ramené de la hanche droite sur l'avant-bras gauche ; les plis rayonnent de
    // la main
    const A0 = -1.35;
    const A1 = 1.15;
    const nv = F(14);
    const hem = (angle) => 0.205 + 0.055 * sin(angle * 1.6 + 0.8);
    const haut = (angle) => lerp(0.575, 0.69, sm(A0, A1, angle)) - 0.012 * cos(angle * 2);
    nappe(
      macon,
      T,
      (u, v) => {
        const j = round(v * nv);
        const bord = j === 0 || j === nv;
        const a = lerp(A0, A1, u);
        const part = clamp((j - 1) / (nv - 2));
        const y = lerp(hem(a), haut(a), part);
        const dx = (A1 + 0.12 - a) * 0.085;
        const dz = 0.715 - y;
        const angle = atan2(dz, dx);
        const distance = hypot(dx, dz);
        const g = 0.5 + 0.5 * cos(angle * 11 + f0 * 0.2);
        const r = bord
          ? 0.003
          : 0.0155 +
            0.0065 * (g - 0.4) * sm(0.03, 0.16, distance) +
            0.003 * g2(abs(a) - 0.42, 0.22) * g2(y - 0.33, 0.07);
        return D([
          ...robe(a, y, m, r),
          bord ? 0.55 : 1 - 0.3 * (1 - g) * sm(0.03, 0.16, distance),
          angle * 8.5,
          bord ? 0 : 0.004 * sm(0.02, 0.12, distance),
        ]);
      },
      F(20),
      nv,
      { vers: 'axe', mu: 5, mv: 7, teinte: C[0] },
    );
    nappe(
      macon,
      T,
      (u, v) => {
        const x = lerp(0.03, 0.092, u);
        const y = lerp(0.3, 0.665, v);
        const w = 0.5 + 0.5 * cos(u * 3 * 2 * PI);
        return D([
          x * lerp(0.92, 1, v),
          y + (v === 0 ? 0.016 * cos(u * 5 * PI) : 0),
          0.07 + 0.01 * w - 0.03 * u * u + 0.006 * v,
          0.7 + 0.3 * w,
          u * 6,
          0.0035,
        ]);
      },
      F(12),
      F(8),
      { vers: 'face', mu: 3, mv: 4, teinte: C[0] },
    ); // chute de plis sous le poignet
  }

  tube(
    macon,
    T,
    [[0, 0.845 + dy, 0.0, 0.03], [0, 0.88 + dy, 0.004, 0.0265], [0, 0.905 + dy, 0.008, 0.026]],
    { n: 10, m: 3, teinte: TE.chair },
  );
}

/** Gestes : coude, poignet, direction des doigts, paume, doigté (côté gauche de la figure). */
const GESTES = {
  livre: [[0.104, 0.655, 0.022], [0.05, 0.682, 0.08], [-0.8, 0.35, 0.25], [0, 0.5, 1], 'tient'],
  benir: [[0.106, 0.66, 0.024], [0.08, 0.752, 0.082], [-0.12, 1, 0.1], [0, 0.1, 1], 'benir'],
  manteau: [[0.103, 0.66, 0.018], [0.046, 0.758, 0.074], [-0.55, 0.8, 0.1], [0, 0, -1], 'serre'],
  bas: [[0.103, 0.652, 0.012], [0.066, 0.592, 0.074], [-0.75, -0.45, 0.15], [0, 0, -1], 'plat'],
  tient: [[0.104, 0.655, 0.022], [0.07, 0.662, 0.084], [-0.35, 0.25, 0.85], [-1, 0.2, 0], 'serre'],
  leve: [[0.128, 0.68, 0.03], [0.176, 0.8, 0.046], [0.12, 1, 0.08], [0, 0, 1], 'plat'],
  prie: [[0.104, 0.655, 0.026], [0.036, 0.728, 0.086], [-0.45, 0.85, 0.15], [-1, -0.1, 0], 'plat'],
  porte: [[0.104, 0.65, 0.02], [0.076, 0.63, 0.09], [-0.8, 0.1, 0.35], [0, 1, 0.2], 'plat'],
};

/** Avant-bras qui sort du manteau, manche plissée et main. k : côté (+1 : gauche de la figure). */
function bras(macon, T, k, geste, { maigre = 0.86, dy = 0, large = 0, teinte = 4 } = {}) {
  const [e0, w0, u0, p0, dg] = GESTES[geste];
  const m = lerp(maigre, 1, 0.35);
  const liste = [k * e0[0] * m, e0[1] + dy, e0[2]];
  const w = [k * w0[0], w0[1] + dy, w0[2]];
  const L = (t, z = 0) => liste.map((v, i) => lerp(v, w[i], t) + (i === 2 ? z : 0));
  tube(
    macon,
    T,
    [
      [k * 0.088 * m, 0.735 + dy, 0.006, 0.024],
      [...liste, 0.0275],
      [...L(0.5, 0.004), 0.0245],
      [...L(0.94), 0.0165],
    ],
    {
      n: 10,
      m: 9,
      plis: (u, v) => [v * 9 + 0.25 * sin(u * 6.28), 0.003 * sm(0, 0.15, v)],
      ao: 0.95,
      teinte,
      bout: 0.8,
    },
  );
  tube(
    macon,
    T,
    [
      [...L(0.88), 0.0175],
      [...L(0.97), 0.0182],
    ],
    { n: 9, m: 2, teinte: TE.or, bout: 0.92 },
  );
  main(macon, T, w, [u0[0] * k, u0[1], u0[2]], [p0[0] * k, p0[1], p0[2]], k, dg);
  if (large) {
    const c = L(0.8);
    nappe(
      macon,
      T,
      (u, v) => {
        const angle = u * 2 * PI;
        const t = pow(v, 0.8);
        const W = lerp(0.022, 0.03, sm(0, 0.3, v)) * lerp(1, 0.72, sm(0.4, 1, v));
        const z = lerp(0.018, 0.01, v);
        return [
          c[0] + k * 0.01 * t + W * cos(angle),
          c[1] - 0.012 - 0.3 * t * large + (v === 1 ? 0.01 * cos(angle * 3) : 0),
          c[2] - 0.012 * t + z * sin(angle),
          0.8 + 0.2 * max(0, sin(angle)),
          u * 9 + 0.2 * sin(v * 6),
          0.0036,
        ];
      },
      12,
      7,
      { boucle: true, mu: 4, mv: 7, teinte },
    );
  }
}

const pieds = (macon, T, { x = 0.034, z = 0.072, y = 0.024, pointe = 0.5 } = {}) => {
  for (const s of [-1, 1]) {
    tube(
      macon,
      T,
      [
        [s * x * 0.9, y + 0.022, z - 0.055, 0.019], [s * x, y + 0.01, z - 0.018, 0.0195],
        [s * x * 1.08, y - 0.006 * pointe, z + 0.012, 0.015],
        [s * x * 1.16, y - 0.022 * pointe, z + 0.03, 0.0085],
      ],
      { n: 8, m: 5, teinte: TE.ocre },
    );
  }
};

const livre = (macon, T, c, k = 1, rz = 0.1) => {
  boite(macon, T, c, [0.031 * k, 0.042 * k, 0.008 * k], { rx: -0.2, rz, teinte: TE.rouge });
  boite(
    macon,
    T,
    [c[0], c[1] + 0.0015 * k, c[2] + 0.0085 * k],
    [0.023 * k, 0.033 * k, 0.0024 * k],
    {
      rx: -0.2,
      rz,
      teinte: TE.or,
    },
  );
  boule(
    macon,
    T,
    [c[0], c[1] + 0.002 * k, c[2] + 0.0105 * k],
    [0.0085 * k, 0.0085 * k, 0.004 * k],
    {
      n: 6,
      m: 4,
      mu: 0,
      teinte: TE.rouge,
    },
  );
};

/** Phylactère : bande de pierre déroulée. */
const rouleau = (macon, T, x, y, z, longueur = 0.3, w = 0.019) =>
  nappe(
    macon,
    T,
    (u, v) => {
      const t = v * 2 - 1;
      const r = sm(0.8, 1, abs(t));
      return [
        x + (u - 0.5) * 2 * w + 0.01 * sin(v * 5),
        y - (t * longueur) / 2 + r * sign(t) * 0.018,
        z - 0.01 * r + 0.004 * sin(v * 10),
        0.94,
        v * 15,
        u > 0.1 && u < 0.9 && r < 0.2 ? 0.0012 : 0,
      ];
    },
    4,
    16,
    { vers: 'face', mu: 4, mv: 8, teinte: TE.blanc },
  );

const HABITS = {
  roi: ['ouvert', [4, 3]],
  reine: ['bliaud', [3, 5]],
  prophete: ['ouvert', [5, 6]],
  apotre: ['drape', [6, 4]],
  christ: ['drape', [4, 3]],
  eveque: ['ouvert', [9, 8]],
  vierge: ['bliaud', [4, 3]],
  ange: ['ouvert', [8, 5]],
};
/** Statue debout. type : roi, reine, prophete, apotre, christ, eveque, vierge, ange. */
export function figure(
  b,
  T,
  type = 'prophete',
  { seed = 1, maigre = 0.86, fin = 1, pied = true, dos = false, casse = false } = {},
) {
  const h = (i) => hash2(seed, i);
  const [style, C0] = HABITS[type];
  const C =
    type === 'christ' || type === 'vierge'
      ? C0
      : [ETOFFES[(h(20) * 5) | 0], ETOFFES[(h(21) * 5) | 0]];
  if (C[0] === C[1]) {
    C[1] = 8;
  }

  corps(b, T, {
    maigre,
    seed,
    fin,
    style: type === 'prophete' && h(22) < 0.45 ? 'drape' : style,
    C,
    dos,
  });
  if (pied) {
    pieds(b, T);
  }

  const K = sous(T, [0, 0.937, 0.008], {
    lacet: (h(11) - 0.5) * 0.34,
    penche: (h(12) - 0.5) * 0.07,
    incline: 0.1,
  });
  const A = (k, g, o) => bras(b, T, k, g, { maigre, teinte: C[1], ...o });
  const R = (o) =>
    casse
      ? (tube(
          b,
          T,
          [[0, 0.845, 0.004, 0.03], [0.001, 0.872, 0.006, 0.0275], [0.002, 0.896, 0.007, 0.0285]],
          { n: 11, m: 4, bout: 1 },
        ),
        nappe(
          b,
          T,
          (u, v) => {
            const angle = u * 2 * PI;
            const rayon = 0.0285 * (1 - v);
            return [
              0.002 + rayon * sin(angle), 0.896 + 0.007 * v * sin(angle * 2 + 1) - 0.004 * v,
              0.007 + rayon * cos(angle), 0.62 + 0.38 * v,
            ];
          },
          11,
          2,
          { boucle: true, vers: 'axe', mu: 0 },
        ),
        disque(b, K, [0, 0.01, -0.024], 0.108, 0.01))
      : tete(b, K, { fin, seed, mince: h(13), dos, ...o });
  if (type === 'roi') {
    R({ barbe: 0.55 + 0.5 * h(6), couronne: 1, long: 1 });
    const lv = h(2) < 0.5;
    A(1, lv ? 'livre' : 'manteau');
    A(-1, 'tient');
    tube(
      b,
      T,
      [[-0.0655, 0.54, 0.108, 0.007], [-0.0665, 0.68, 0.106, 0.0066], [-0.068, 0.865, 0.1, 0.0058]],
      { n: 6, m: 5, teinte: TE.or },
    );
    for (let i = 0; i < 3; i++) {
      boule(
        b,
        T,
        [-0.068 + (i - 1) * 0.013, 0.878 + (i === 1 ? 0.012 : 0), 0.099],
        [0.0085, 0.013, 0.0085],
        { n: 6, m: 4, teinte: TE.or },
      );
    }

    if (lv) {
      livre(b, T, [0.012, 0.722, 0.096]);
    }
  } else if (type === 'reine') {
    const v = h(3) < 0.45;
    R({ couronne: 1, voile: v ? 1 : 0, mince: 0 });
    A(1, 'livre', { large: 1 });
    A(-1, h(4) < 0.5 ? 'manteau' : 'bas', { large: 1 });
    livre(b, T, [0.012, 0.722, 0.096], 0.9);
    if (!v) {
      for (const s of [-1, 1]) {
        tube(
          b,
          T,
          [
            [s * 0.043, 0.945, -0.004, 0.0135], [s * 0.048, 0.87, 0.03, 0.014],
            [s * 0.047, 0.76, 0.072, 0.0135], [s * 0.046, 0.64, 0.078, 0.0125],
            [s * 0.044, 0.5, 0.078, 0.0115], [s * 0.043, 0.425, 0.077, 0.006],
          ],
          {
            n: 8,
            m: 14,
            plis: (u, w) => [w * 15 + abs(((u * 2) % 1) - 0.5) * 1.7, 0.0034],
            teinte: TE.poil,
          },
        );
      }
    }
  } else if (type === 'vierge') {
    R({ voile: 1, couronne: 1, nimbe: 1, mince: 0 });
    A(1, 'porte', { large: 0.8 });
    A(-1, 'benir', { large: 0.8 });
    assise(b, sous(T, [0.062, 0.575, 0.088], { lacet: -0.45, k: 0.36 }), 'enfant', {
      seed: seed + 4,
      fin: 0.55,
      trone: false,
    });
  } else if (type === 'christ') {
    R({ barbe: 0.55, long: 1, nimbe: dos ? 2 : 1 });
    A(1, 'livre');
    A(-1, 'benir');
    livre(b, T, [0.012, 0.724, 0.1], 1.15);
  } else if (type === 'eveque') {
    R({ barbe: 0.35, nimbe: 1 });
    nappe(
      b,
      K,
      (u, v) => {
        const angle = (u - 0.5) * 5;
        const f = abs(sin(angle));
        const w = 1 - 0.5 * v * v;
        return [
          0.052 * w * sin(angle) * (1 + 0.2 * v), 0.03 + 0.074 * v * (1 - 0.52 * pow(f, 1.5)),
          0.06 * (1 - 0.75 * v) * cos(angle), 1, v * 6, 0.0018,
        ];
      },
      24,
      5,
      { vers: 'axe', mu: 4, mv: 5, teinte: TE.blanc },
    );
    A(1, 'tient');
    A(-1, 'benir');
    tube(
      b,
      T,
      [[0.068, 0.05, 0.1, 0.0066], [0.068, 0.4, 0.106, 0.0066], [0.066, 0.86, 0.107, 0.0062]],
      { n: 6, m: 6, teinte: TE.or },
    );
    tube(
      b,
      T,
      [
        [0.066, 0.85, 0.107, 0.0062], [0.064, 0.9, 0.107, 0.0062], [0.074, 0.935, 0.107, 0.0062],
        [0.098, 0.94, 0.107, 0.006], [0.112, 0.915, 0.107, 0.0056], [0.102, 0.89, 0.107, 0.005],
        [0.086, 0.898, 0.107, 0.0042], [0.09, 0.914, 0.107, 0.0042],
      ],
      { n: 6, m: 20, teinte: TE.or },
    );
  } else if (type === 'ange') {
    R({ long: 1, nimbe: 1, mince: 0 });
    A(1, h(5) < 0.5 ? 'livre' : 'manteau');
    A(-1, h(4) < 0.5 ? 'benir' : 'manteau');
    for (const s of [-1, 1]) {
      aile(b, T, s);
    }
  } else {
    const P = type === 'apotre';
    R({
      barbe: h(5) < 0.8 ? 0.45 + 0.9 * h(6) : 0,
      bonnet: !P && h(7) < 0.6 ? 1 : 0,
      long: h(8) < 0.5 ? 1 : 0,
      nimbe: P ? (dos ? 2 : 1) : 0,
    });
    if (h(9) < 0.5) {
      A(1, 'livre');
      A(-1, h(10) < 0.5 ? 'manteau' : 'benir');
      livre(b, T, [0.012, 0.722, 0.097]);
    } else {
      A(1, 'tient');
      A(-1, 'benir');
      rouleau(b, T, 0.06, 0.56, 0.11);
    }
  }
}

/** Aile à rémiges, repliée derrière l'épaule : petites plumes en écailles, puis longues pennes. */
const AILE = [
  [[0.04, 0.8], [0.09, 0.93], [0.165, 0.96], [0.215, 0.87], [0.225, 0.68], [0.195, 0.42]],
  [[0.04, 0.74], [0.075, 0.77], [0.098, 0.725], [0.11, 0.61], [0.138, 0.5], [0.186, 0.405]],
].map(passe);
const AILE_BETE = [
  [[0.2, 0.6], [0.17, 0.82], [0.04, 0.97], [-0.16, 0.99], [-0.36, 0.9], [-0.52, 0.76]],
  [[0.18, 0.5], [0.08, 0.56], [-0.03, 0.61], [-0.16, 0.65], [-0.31, 0.69], [-0.5, 0.73]],
].map(passe);

function aile(macon, T, s, { k = 1, o: options = [0, 0, 0], F = AILE } = {}) {
  const [O, I] = F;
  nappe(
    macon,
    T,
    (u, v) => {
      const a = O(u);
      const c = I(u);
      const P = u < 0.3 ? 0 : 1;
      const f = abs(((v * 5 + 0.001) % 1) - 0.5) * 2;
      return [
        options[0] + s * k * lerp(c[0], a[0], v),
        options[1] + k * lerp(c[1], a[1], v),
        options[2] -
          0.04 * k +
          k * (0.024 * sin(v * PI) + 0.004 * sm(0.34, 0.3, u) + 0.003 * P * f),
        0.84 + 0.16 * sin(v * PI),
        v * 5.5 + (P ? 0 : u * 9),
        0.0042,
      ];
    },
    20,
    10,
    { vers: 'face', mu: 5, mv: 5, teinte: TE.or },
  );
}

/** Figure assise en majesté : drapé tendu sur les genoux, plis en cuiller entre les jambes. */
export function assise(b, T, type = 'christ', { seed = 1, fin = 1, trone = true } = {}) {
  const dy = -0.125;
  const m = 1;
  const ch = type === 'christ' || type === 'juge';
  const C =
    ch || type === 'mere' || type === 'marie' ? [4, 3] : type === 'enfant' ? [6, 8] : [3, 4];
  corps(b, T, { maigre: m, dy, seed, fin: fin * 0.9, bas: false, C });
  nappe(
    b,
    T,
    (u, v) => {
      const s = u * 2 - 1;
      const q = abs(s);
      const k = g2(q - 0.56, 0.27);
      const L =
        v < 0.36
          ? [lerp(0.5, 0.352, pow(v / 0.36, 0.8)), lerp(0.066, 0.176, sin(((v / 0.36) * PI) / 2))]
          : v < 0.47
            ? [
              0.352 - 0.038 * (1 - cos((((v - 0.36) / 0.11) * PI) / 2)),
              0.176 + 0.012 * sin(((v - 0.36) / 0.11) * PI),
            ]
            : [lerp(0.314, 0.03, (v - 0.47) / 0.53), lerp(0.178, 0.152, (v - 0.47) / 0.53)];
      const w = lerp(0.095, 0.142, sm(0, 0.4, v)) + 0.014 * sm(0.5, 1, v);
      const dj = sm(0.12, 0.42, v);
      let z = L[1] - 0.05 * (1 - k) * dj * (1 - 0.45 * sm(0.5, 1, v)) * (q < 0.56 ? 1 : 0.3);
      const y = L[0] + 0.018 * k * sm(0.1, 0.36, v) * sm(0.62, 0.4, v);
      z -= 0.14 * pow(sm(0.74, 1, q), 1.6) * (0.4 + 0.6 * dj);
      const it = sm(0.6, 0.34, q);
      const t = sm(0.3, 0.5, v);
      const creux = v * 5.6 - (1 - min(1, q / 0.56) ** 2) * 1.25;
      const c = 0.5 + 0.5 * cos(creux * 2 * PI);
      z += 0.012 * c * it * t;
      const o = 1 - (0.3 * (1 - k) * dj + 0.3 * (1 - c) * it * t) * (q < 0.6 ? 1 : 0.3);
      return [
        s * w,
        y + (v > 0.98 ? 0.008 * cos(s * 40) : 0),
        z,
        clamp(o, 0.25, 1),
        lerp(q * 5 + v * 7, lerp(q * 11 + 0.4 * sin(v * 5), creux * 1.9, it), t),
        0.0044 * lerp(0.6, 1, t),
      ];
    },
    2 * round(17 * fin),
    round(28 * fin),
    { vers: 'face', mu: 5, mv: 4, teinte: C[0] },
  );
  pieds(b, T, { x: 0.07, z: 0.16, y: 0.016, pointe: 0.3 });
  if (trone) {
    boite(b, T, [0, 0.165, -0.03], [0.17, 0.165, 0.075]);
    boite(b, T, [0, 0.312, -0.024], [0.182, 0.014, 0.084]);
    boite(b, T, [0, 0.016, -0.02], [0.186, 0.016, 0.09]);
    tube(
      b,
      T,
      [[-0.205, 0.35, -0.02, 0.028], [0, 0.352, -0.02, 0.034], [0.205, 0.35, -0.02, 0.028]],
      { n: 10, m: 6, plis: (u) => [u * 6, 0.003], teinte: TE.rouge },
    );
    for (const s of [-1, 1]) {
      tube(
        b,
        T,
        [[s * 0.178, 0.03, 0.058, 0.013], [s * 0.178, 0.28, 0.058, 0.013]],
        { n: 8, m: 2, bout: 1 },
      );
      boule(b, T, [s * 0.178, 0.365, 0.05], [0.018, 0.024, 0.018], { teinte: TE.or });
    }
  }

  const K = sous(T, [0, 0.937 + dy, 0.01], {
    lacet: type === 'marie' ? 0.5 : type === 'roi' ? -0.4 : 0,
    penche: type === 'marie' ? 0.16 : 0,
    incline: type === 'enfant' ? 0 : 0.12,
  });
  const A = (k, g, o) => bras(b, T, k, g, { maigre: m, dy, teinte: C[1], ...o });
  const R = (o) => tete(b, K, { fin, seed, mince: 0.3, ...o });
  if (type === 'christ') {
    R({ barbe: 0.55, long: 1, nimbe: 1 });
    A(1, 'livre');
    A(-1, 'benir');
    livre(b, T, [0.012, 0.598, 0.106], 1.2);
  } else if (type === 'juge') {
    R({ barbe: 0.55, long: 1, nimbe: 1 });
    A(1, 'leve');
    A(-1, 'leve');
  } else if (type === 'marie') {
    R({ voile: 1, couronne: 1, mince: 0 });
    A(1, 'prie', { large: 0.6 });
    A(-1, 'prie', { large: 0.6 });
  } else if (type === 'roi') {
    R({ barbe: 0.55, couronne: 1, long: 1, nimbe: 1 });
    A(1, 'livre');
    A(-1, 'benir');
    livre(b, T, [0.012, 0.598, 0.106], 1.1);
  } else if (type === 'enfant') {
    R({ nimbe: 1, mince: 0 });
    A(1, 'livre');
    A(-1, 'benir');
  } else {
    R({ voile: 1, couronne: 1, nimbe: 1, mince: 0 });
    A(1, 'porte', { large: 0.6 });
    A(-1, 'porte', { large: 0.6 });
    assise(b, sous(T, [0, 0.345, 0.135], { k: 0.47 }), 'enfant', {
      seed: seed + 3,
      fin: 0.6,
      trone: false,
    });
  }
}

/** Petite figure de voussure ou de linteau. */
export function menue(b, T, { seed = 1, couronne = 0, nimbe = 0, ailes = 0, geste = 0 } = {}) {
  const h = (i) => hash2(seed, i);
  const C = [ETOFFES[(h(20) * 5) | 0], ETOFFES[(h(21) * 5) | 0]];
  const f0 = h(2) * 6;
  nappe(
    b,
    T,
    (u, v) => {
      const angle = (u - 0.5) * 4.4;
      const q = abs(angle);
      const y = lerp(0.02, 0.888, v);
      const [X, Z] = gab(y);
      const w = 0.5 + 0.5 * cos(angle * 5 + f0);
      const k = sm(0.72, 0.5, y);
      const r = 0.01 + 0.008 * (w - 0.4) * k + bras0(q, y) * 0.8;
      return [
        (X * 1.08 + r) * sin(angle), y, (Z * 1.18 + r) * cos(angle), 1 - 0.35 * (1 - w) * k,
        angle * 3.2 + max(0, y - 0.62) * 14 * q, 0.008 * sm(0.89, 0.8, y),
      ];
    },
    14,
    9,
    { vers: 'axe', mu: 4, mv: 3, teinte: C[0] },
  );
  const K = sous(T, [0, 0.95, 0.016], { lacet: (h(4) - 0.5) * 0.7, k: 1.22, incline: 0.1 });
  nappe(
    b,
    K,
    (u, v) => {
      const angle = (u - 0.5) * 4.6;
      const e = (v - 0.5) * PI;
      const X = cos(e) * sin(angle);
      const Y = sin(e);
      const q = abs(angle);
      const p = max(sm(0.7, 0.8, Y), sm(1.05, 1.25, q));
      const br = h(5) < 0.6 ? sm(-0.35, -0.6, Y) * sm(1.4, 1, q) : 0;
      const n =
        0.014 * g2(X, 0.16) * sm(0.25, -0.2, Y) * sm(-0.36, -0.26, Y) -
        0.007 * g2(abs(X) - 0.43, 0.22) * g2(Y - 0.11, 0.11) +
        0.01 * sm(-0.25, -0.86, Y) * sm(0.7, 0.1, abs(X));
      return [
        0.0445 * X * (1 + 0.17 * p),
        0.0625 * Y * (1 + 0.1 * p) - 0.025 * br,
        (0.054 * pow(max(0, cos(e)), 0.8) * cos(angle) + n) * (1 + 0.15 * p) + 0.006 * br,
        1 -
          0.6 * g2(abs(X) - 0.41, 0.19) * g2(Y - 0.1, 0.1) -
          0.35 * g2(Y + 0.48, 0.06) * sm(0.4, 0.3, abs(X)),
        angle * 4.5 + Y * 2,
        0.0036 * max(p, br),
      ];
    },
    14,
    12,
    { mu: 4, mv: 4, teinte: TE.chair },
  );
  if (couronne) {
    nappe(
      b,
      K,
      (u, v) => {
        const angle = (u - 0.5) * 5;
        const f = abs(((u * 5 + 0.5) % 1) - 0.5) * 2;
        return [
          (0.054 + 0.004 * v) * sin(angle),
          0.022 + 0.018 * v + (v === 1 ? 0.022 * (1 - f) : 0),
          (0.062 + 0.004 * v) * cos(angle),
        ];
      },
      20,
      2,
      { vers: 'axe', mu: 4, mv: 2, teinte: TE.or },
    );
  }

  if (nimbe) {
    disque(b, K, [0, 0, -0.026], 0.1, 0.01);
  }

  const S = geste % 3;
  for (const s of [-1, 1]) {
    const w =
      S === 0
        ? [0.026, 0.69, 0.104]
        : S === 1
          ? [0.075 + 0.02 * s, 0.74 + 0.08 * s, 0.095]
          : [0.012, 0.765, 0.11];
    tube(
      b,
      T,
      [
        [s * 0.088, 0.74, 0.02, 0.024], [s * 0.112, 0.665, 0.038, 0.028],
        [s * lerp(0.112, w[0], 0.6), lerp(0.665, w[1], 0.6), lerp(0.038, w[2], 0.6), 0.023],
        [s * w[0], w[1], w[2], 0.013],
      ],
      { n: 7, m: 5, mu: 3, plis: (u, v) => [v * 6, 0.005], teinte: C[1] },
    );
  }

  if (S === 0) {
    livre(b, T, [0, 0.715, 0.112], 1.05);
  }

  if (S === 1) {
    rouleau(b, T, 0.05, 0.6, 0.115, 0.26, 0.02);
  }

  if (ailes) {
    for (const s of [-1, 1]) {
      aile(b, T, s, { k: 1, o: [0, 0, 0.01] });
    }
  }

  for (const s of [-1, 1]) {
    tube(
      b,
      T,
      [[s * 0.032, 0.035, 0.05, 0.019], [s * 0.036, 0.015, 0.105, 0.012]],
      { n: 6, m: 2, mu: 0, teinte: TE.ocre },
    );
  }
}

// ── Bestiaire des évangélistes ───────────────────────────────────────────────
function bete(macon, T, k, boeuf) {
  // corps de profil, tête retournée vers le Christ ; k : sens
  const X = (p) => [k * p[0], p[1], p[2], p[3]];
  const te = { teinte: boeuf ? TE.ocre : TE.or };
  const t = (liste, o) => tube(macon, T, liste.map(X), { ...te, ...o });
  t(
    [
      [-0.4, 0.47, 0, 0.1], [-0.3, 0.5, 0.01, 0.155], [-0.02, 0.5, 0.02, 0.14],
      [0.22, 0.55, 0.03, 0.165], [0.34, 0.68, 0.05, 0.125], [0.37, 0.8, 0.07, 0.095],
    ],
    {
      n: 14,
      m: 16,
      plis: (u, v) => [u * 9 + v * 6, boeuf ? 0.003 * sm(0.55, 0.75, v) : 0.01 * sm(0.5, 0.75, v)],
    },
  );
  for (const [x, z] of [[-0.36, -0.03], [-0.24, 0.1]]) {
    t(
      [
        [x, 0.46, z, 0.115], [x - 0.05, 0.3, z, 0.072], [x + 0.02, 0.17, z, 0.048],
        [x + 0.01, 0.06, z, 0.05], [x + 0.08, 0.035, z, 0.04],
      ],
      { n: 8, m: 9 },
    );
  }

  for (const [x, z] of [[0.17, -0.03], [0.29, 0.1]]) {
    t(
      [
        [x, 0.5, z, 0.095], [x + 0.03, 0.29, z, 0.06], [x + 0.01, 0.15, z, 0.047],
        [x + 0.02, 0.06, z, 0.05], [x + 0.09, 0.035, z, 0.04],
      ],
      { n: 8, m: 9 },
    );
  }

  t(
    [
      [-0.42, 0.52, 0, 0.03], [-0.54, 0.58, 0.02, 0.024], [-0.6, 0.74, 0.03, 0.02],
      [-0.52, 0.86, 0.04, 0.018], [-0.44, 0.84, 0.05, 0.034], [-0.4, 0.8, 0.05, 0.01],
    ],
    { n: 7, m: 14, plis: (u, v) => [u * 4 + v * 3, 0.006 * sm(0.6, 0.8, v)] },
  );
  const K = sous(T, X([0.37, 0.86, 0.13]), { lacet: k * -0.35, k: 1.28 });
  boule(macon, K, [0, 0, 0], [0.085, 0.092, 0.09], { n: 14, m: 10, ...te });
  tube(
    macon,
    K,
    [
      [0, -0.01, 0.05, 0.062],
      [0, -0.03, 0.11, boeuf ? 0.056 : 0.05],
      [0, -0.035, 0.15, boeuf ? 0.052 : 0.04],
    ],
    { n: 10, m: 5, ...te },
  );
  for (const s of [-1, 1]) {
    boule(macon, K, [s * 0.036, 0.026, 0.078], [0.013, 0.011, 0.011], { n: 7, m: 5, mu: 0 });
    tube(
      macon,
      K,
      [[s * 0.008, 0.055, 0.082, 0.01], [s * 0.055, 0.058, 0.068, 0.009]],
      { n: 5, m: 2, mu: 0, ...te },
    );
    if (boeuf) {
      tube(
        macon,
        K,
        [
          [s * 0.05, 0.07, 0.02, 0.022], [s * 0.115, 0.105, 0.03, 0.017],
          [s * 0.12, 0.17, 0.04, 0.008],
        ],
        { n: 7, m: 6, teinte: TE.blanc },
      );
      tube(
        macon,
        K,
        [
          [s * 0.07, 0.04, 0.01, 0.018], [s * 0.14, 0.03, 0.01, 0.024],
          [s * 0.17, 0.01, 0.01, 0.006],
        ],
        { n: 7, m: 4, ...te },
      );
    } else {
      boule(macon, K, [s * 0.055, 0.085, 0.0], [0.022, 0.026, 0.014], { n: 7, m: 5, ...te });
    }
  }

  if (!boeuf) {
    nappe(
      macon,
      K,
      (u, v) => {
        const angle = u * 2 * PI;
        const rayon = lerp(0.075, 0.16, v);
        const w = 0.5 + 0.5 * cos(angle * 11 + v * 3);
        return [
          rayon * sin(angle) * (1 + 0.06 * w * v), rayon * cos(angle) * 1.02 - 0.012 - 0.02 * v,
          0.045 - 0.115 * v * v + 0.018 * w * v, 0.7 + 0.3 * w, u * 22 - 11 + v * 1.5, 0.009,
        ];
      },
      44,
      5,
      { boucle: true, vers: 'face', mu: 4, mv: 5, ...te },
    );
  }

  disque(macon, K, [0, 0.01, -0.06 - (boeuf ? 0 : 0.03)], 0.19, 0.012);
  aile(macon, T, k, { o: [0, -0.02, 0.19], F: AILE_BETE });
  boite(macon, T, X([0.36, 0.1, 0.12]), [0.085, 0.055, 0.02], { rz: k * 0.1, teinte: TE.rouge });
}

/** L'Agneau à la croix, toison bouclée. */
function agneau(macon, T) {
  const t = (P, o) => tube(macon, T, P, { teinte: TE.blanc, ...o });
  const laine = (u, v) => [v * 11 + 0.5 * cos(u * 6.28 * 5), 0.012];
  t(
    [
      [-0.36, 0.46, 0, 0.09], [-0.26, 0.5, 0.01, 0.155], [0.02, 0.5, 0.02, 0.15],
      [0.22, 0.54, 0.03, 0.145], [0.32, 0.66, 0.04, 0.095], [0.36, 0.76, 0.05, 0.075],
    ],
    { n: 14, m: 16, plis: laine },
  );
  for (const [x, z] of [[-0.28, -0.04], [-0.2, 0.08], [0.16, -0.04]]) {
    t(
      [
        [x, 0.44, z, 0.06], [x - 0.02, 0.24, z, 0.032], [x, 0.1, z, 0.024],
        [x + 0.02, 0.03, z, 0.03],
      ],
      { n: 7, m: 6 },
    );
  }

  t(
    [
      [0.24, 0.46, 0.08, 0.055], [0.36, 0.4, 0.1, 0.034], [0.3, 0.26, 0.11, 0.026],
      [0.26, 0.22, 0.11, 0.028],
    ],
    { n: 7, m: 8 },
  );
  t(
    [[-0.38, 0.52, 0, 0.045], [-0.47, 0.44, 0.02, 0.04], [-0.48, 0.3, 0.02, 0.018]],
    { n: 7, m: 6, plis: laine },
  );
  const K = sous(T, [0.37, 0.82, 0.06], { lacet: -0.5 });
  boule(macon, K, [0, 0, 0], [0.066, 0.07, 0.075], { n: 12, m: 8, teinte: TE.blanc });
  t(
    [[0.36, 0.81, 0.11, 0.05], [0.33, 0.775, 0.17, 0.034]],
    { n: 8, m: 3 },
  );
  for (const s of [-1, 1]) {
    boule(macon, K, [s * 0.034, 0.012, 0.06], [0.01, 0.01, 0.01], { n: 6, m: 4, mu: 0 });
    tube(
      macon,
      K,
      [[s * 0.05, 0.03, 0.0, 0.02], [s * 0.11, 0.0, 0.0, 0.022], [s * 0.125, -0.04, 0.0, 0.008]],
      { n: 6, m: 5, teinte: TE.blanc },
    );
  }

  disque(macon, K, [0, 0.01, -0.05], 0.165, 0.012);
  tube(
    macon,
    T,
    [[0.3, 0.1, 0.13, 0.014], [0.1, 0.62, 0.14, 0.014], [-0.08, 1.08, 0.13, 0.014]],
    { n: 6, m: 4, teinte: TE.or },
  );
  tube(
    macon,
    T,
    [[-0.15, 0.92, 0.135, 0.015], [0.09, 1.0, 0.135, 0.015]],
    { n: 6, m: 2, teinte: TE.or },
  );
}

function aigle(macon, T, k) {
  tube(
    macon,
    T,
    [
      [0, 0.08, 0, 0.03], [0, 0.26, 0.02, 0.085], [0, 0.46, 0.05, 0.135], [0, 0.64, 0.05, 0.11],
      [0, 0.76, 0.06, 0.078], [k * 0.01, 0.84, 0.07, 0.07],
    ],
    { n: 14, m: 14, plis: (u, v) => [v * 9 + abs(((u * 7) % 1) - 0.5) * 1.4, 0.01], teinte: TE.or },
  );
  const K = sous(T, [k * 0.012, 0.87, 0.08], { lacet: k * 0.9 });
  boule(macon, K, [0, 0, 0], [0.062, 0.066, 0.072], { n: 12, m: 8, teinte: TE.or });
  tube(
    macon,
    K,
    [[0, 0.0, 0.05, 0.034], [0, -0.006, 0.105, 0.022], [0, -0.045, 0.128, 0.006]],
    { n: 8, m: 6, teinte: TE.ocre },
  );
  for (const s of [-1, 1]) {
    boule(macon, K, [s * 0.038, 0.018, 0.045], [0.01, 0.01, 0.01], { n: 6, m: 4, mu: 0 });
    aile(macon, T, s, { k: 1.15, o: [s * 0.03, -0.26, 0.06] });
    tube(
      macon,
      T,
      [[s * 0.05, 0.2, 0.04, 0.04], [s * 0.065, 0.1, 0.06, 0.024], [s * 0.07, 0.04, 0.1, 0.018]],
      { n: 7, m: 5, teinte: TE.ocre },
    );
  }

  disque(macon, K, [0, 0.01, -0.05], 0.15, 0.012);
  rouleau(macon, { ...T, X: T.Y, Y: T.X }, 0.03, 0, 0.115, 0.46, 0.028);
}

/** L'âne qui joue de la harpe, assis comme un homme. Il lui manque un bout d'oreille. */
export function ane(b, T) {
  const te = { teinte: TE.ocre };
  const t = (P, o) => tube(b, T, P, { ...te, ...o });
  const poil = (u, v) => [u * 14 + v * 9, 0.0035];
  t(
    [
      [-0.2, 0.17, 0, 0.135], [-0.17, 0.24, 0.01, 0.168], [-0.11, 0.4, 0.02, 0.15],
      [-0.05, 0.53, 0.03, 0.14], [0.01, 0.64, 0.03, 0.108], [0.07, 0.74, 0.03, 0.08],
      [0.11, 0.82, 0.03, 0.066],
    ],
    { n: 16, m: 18, plis: poil },
  ); // le dos rond, l'encolure
  for (const [z, x] of [[0.14, 0], [-0.07, 0.05]]) {
    t(
      [
        [-0.19 + x, 0.2, z, 0.1], [-0.05 + x, 0.27, z + 0.02, 0.088],
        [0.09 + x, 0.3, z + 0.03, 0.06], [0.15 + x, 0.27, z + 0.03, 0.05],
      ],
      { n: 10, m: 9, plis: poil },
    );
    t(
      [
        [0.145 + x, 0.285, z + 0.03, 0.05], [0.15 + x, 0.19, z + 0.03, 0.034],
        [0.135 + x, 0.09, z + 0.03, 0.03], [0.15 + x, 0.045, z + 0.035, 0.036],
      ],
      { n: 8, m: 8 },
    );
    t(
      [
        [0.135 + x, 0.04, z + 0.035, 0.04], [0.2 + x, 0.028, z + 0.045, 0.036],
        [0.235 + x, 0.018, z + 0.05, 0.02],
      ],
      { n: 8, m: 4, teinte: TE.poil },
    );
  }

  boite(b, T, [-0.185, 0.03, 0.02], [0.15, 0.032, 0.125]);
  boite(b, T, [-0.185, 0.072, 0.02], [0.125, 0.012, 0.105]);
  // la harpe, appuyée sur le genou
  const H = (x, y, r, z = 0.115) => [x, y, z, r];
  t(
    [H(0.235, 0.335, 0.03), H(0.205, 0.45, 0.027), H(0.175, 0.585, 0.022), H(0.165, 0.665, 0.018)],
    { n: 8, m: 8, teinte: TE.or },
  );
  t([H(0.235, 0.335, 0.022), H(0.35, 0.46, 0.017), H(0.425, 0.6, 0.017), H(0.455, 0.745, 0.02)], {
    n: 7,
    m: 9,
    teinte: TE.or,
  });
  t([H(0.16, 0.665, 0.018), H(0.235, 0.715, 0.019), H(0.335, 0.7, 0.018), H(0.455, 0.755, 0.022)], {
    n: 7,
    m: 9,
    teinte: TE.or,
  });
  for (let i = 0; i < 7; i++) {
    const k = (i + 0.7) / 7.4;
    const x = lerp(0.18, 0.43, k);
    const y1 = lerp(0.685, 0.735, k) - 0.015 * sin(k * PI);
    const y0 = lerp(0.6, 0.6, k) - 0.2 * (1 - k) * 0.3 + 0.02 * k;
    tube(
      b,
      T,
      [[lerp(0.185, 0.345, k), lerp(0.5, 0.455, k), 0.115, 0.0038], [x, y1, 0.115, 0.0038]],
      { n: 4, m: 1, mu: 0, teinte: TE.blanc },
    );
    void y0;
  }

  // les pattes de devant sur les cordes
  t(
    [
      [-0.03, 0.56, 0.115, 0.066], [0.06, 0.47, 0.165, 0.052], [0.135, 0.475, 0.18, 0.04],
      [0.215, 0.555, 0.17, 0.032],
    ],
    { n: 9, m: 10, plis: poil },
  );
  t(
    [[0.205, 0.545, 0.17, 0.034], [0.25, 0.59, 0.165, 0.036], [0.268, 0.612, 0.16, 0.026]],
    { n: 8, m: 3, teinte: TE.poil },
  );
  t(
    [
      [0.02, 0.55, -0.02, 0.06], [0.12, 0.52, 0.03, 0.045], [0.24, 0.555, 0.055, 0.034],
      [0.325, 0.585, 0.075, 0.03],
    ],
    { n: 8, m: 9 },
  );
  t(
    [[0.315, 0.58, 0.075, 0.033], [0.365, 0.6, 0.085, 0.032], [0.385, 0.605, 0.09, 0.02]],
    { n: 8, m: 3, teinte: TE.poil },
  );
  // la tête, qui chante
  const K = sous(T, [0.135, 0.865, 0.055], { lacet: 0.92, incline: -0.1 });
  boule(b, K, [0, 0.01, -0.005], [0.066, 0.076, 0.086], { n: 14, m: 10, ...te });
  tube(
    b,
    K,
    [
      [0, 0.012, 0.045, 0.062], [0, -0.006, 0.11, 0.05], [0, -0.018, 0.165, 0.044],
      [0, -0.022, 0.205, 0.046], [0, -0.026, 0.226, 0.034],
    ],
    { n: 12, m: 10, ry: 0.92, plis: (u, v) => [u * 10 + v * 8, 0.0025], ...te },
  );
  tube(
    b,
    K,
    [
      [0, -0.04, 0.05, 0.04], [0, -0.074, 0.11, 0.027], [0, -0.094, 0.16, 0.024],
      [0, -0.099, 0.186, 0.016],
    ],
    { n: 9, m: 6, ...te },
  );
  for (const s of [-1, 1]) {
    boule(b, K, [s * 0.053, 0.03, 0.058], [0.013, 0.014, 0.018], { n: 8, m: 6, mu: 0 });
    tube(
      b,
      K,
      [
        [s * 0.03, 0.05, 0.072, 0.01], [s * 0.058, 0.05, 0.06, 0.011],
        [s * 0.062, 0.04, 0.036, 0.008],
      ],
      { n: 5, m: 4, mu: 0, ...te },
    );
    boule(b, K, [s * 0.023, -0.01, 0.238], [0.009, 0.008, 0.007], { n: 6, m: 4, mu: 0, ao: 0.5 });
  }

  tube(
    b,
    K,
    [
      [0.04, 0.062, -0.018, 0.022], [0.062, 0.13, -0.035, 0.031], [0.082, 0.215, -0.045, 0.028],
      [0.095, 0.285, -0.04, 0.008],
    ],
    { n: 9, m: 9, ry: 0.55, ...te },
  );
  tube(
    b,
    K,
    [[-0.04, 0.062, -0.018, 0.022], [-0.06, 0.12, -0.035, 0.03], [-0.07, 0.165, -0.044, 0.025]],
    { n: 9, m: 6, ry: 0.6, bout: 0.9, ...te },
  );
  nappe(
    b,
    K,
    (u, v) => {
      const angle = lerp(-0.2, 2.3, v);
      const w = (u - 0.5) * 2;
      return [
        w * 0.016 * (1 - 0.3 * v), 0.072 * cos(angle * 0.72) + 0.012 + 0.01 * abs(sin(v * 22)),
        -0.02 - 0.085 * sin(angle * 0.72) + 0.03 * (1 - v), 1, v * 14, 0.004,
      ];
    },
    4,
    14,
    { vers: 'centre', teinte: TE.poil },
  ); // crinière en brosse
  t(
    [
      [-0.3, 0.14, 0.02, 0.026], [-0.385, 0.1, 0.05, 0.02], [-0.4, 0.2, 0.08, 0.017],
      [-0.345, 0.265, 0.1, 0.02], [-0.3, 0.23, 0.115, 0.024], [-0.305, 0.175, 0.12, 0.008],
    ],
    { n: 7, m: 14, plis: (u, v) => [u * 5 + v * 4, 0.005 * sm(0.5, 0.8, v)] },
  );
}

/**
 * Vieille sculpture descendue de son mur : la figure et la dalle où elle est prise. sujet : vierge,
 * ane, saint.
 */
export function epave(b, sujet) {
  const g = (z = 1) => ({ o: [0, 0.055, 0], X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, z], h: 1 });
  const k = { vierge: 1.02, ane: 0.98, saint: 1.34 }[sujet];
  const T = {
    o: [sujet === 'ane' ? -0.06 : 0, 0.055, 0.02],
    X: [k, 0, 0],
    Y: [0, k, 0],
    Z: [0, 0, k * (sujet === 'ane' ? 0.86 : 0.95)],
    h: k,
  };
  b.stone(0, MAT.SCULPT);
  void g;
  if (sujet === 'vierge') {
    assise(b, T, 'mere', { seed: 15, fin: 1 });
  } else if (sujet === 'ane') {
    ane(b, T);
  } else {
    figure(b, T, 'apotre', { seed: 23, fin: 1, casse: true });
  }

  const L = {
    vierge: [-0.27, 0.27, 1.06, -0.2],
    ane: [-0.44, 0.44, 1.2, -0.2],
    saint: [-0.2, 0.2, 1.24, -0.16],
  }[sujet];
  b.stone(0, MAT.ASHLAR);
  b.box(L[0] - 0.03, L[1] + 0.03, 0, 0.058, L[3] - 0.06, 0.3, [0, 0, 0, 0, 0, 0]);
  b.stone(0, MAT.ASHLAR);
  // dalle de fond, arrondie en haut et ébréchée
  const nombre = 14;
  const w = (L[1] - L[0]) / 2;
  const c = (L[0] + L[1]) / 2;
  const liste = [];
  for (let i = 0; i <= nombre; i++) {
    const angle = (PI * i) / nombre;
    const e = 1 - 0.05 * abs(sin(i * 2.7 + (sujet === 'ane' ? 1 : 3)));
    liste.push([c - w * cos(angle) * e, L[2] - w * 0.55 + w * 0.55 * sin(angle) * e]);
  }

  const Q = [[L[0], 0.05], ...liste, [L[1], 0.05]];
  const zf = L[3] + 0.035;
  const zb = L[3] - 0.1;
  for (const [z, N] of [[zf, 1], [zb, -1]]) {
    const o = b.v(c, 0.5, z, 0, 0, N, 0.5, 0.5, 2, 2);
    let p = -1;
    for (const q of Q) {
      const v = b.v(q[0], q[1], z, 0, 0, N, q[0] - L[0] + 0.02, q[1], L[1] - q[0] + 0.02, 1);
      if (p >= 0) {
        b.tri(o, p, v, 0);
      }

      p = v;
    }
  }

  for (let i = 0; i < Q.length - 1; i++) {
    const A = Q[i];
    const B = Q[i + 1];
    const d = [B[0] - A[0], B[1] - A[1]];
    const distance = hypot(...d);
    b.quad(
      A[0],
      A[1],
      zb,
      B[0],
      B[1],
      zb,
      B[0],
      B[1],
      zf,
      A[0],
      A[1],
      zf,
      -d[1] / distance,
      d[0] / distance,
      0,
      0,
    );
  }
}

// ── Mise en place ────────────────────────────────────────────────────────────
const REP = (x, y, d) => ({ o: [x, y, d], X: [-1, 0, 0], Y: [0, 1, 0], Z: [0, 0, -1], h: 1 });

/** Mandorle : amande moulurée autour du Christ. */
function mandorle(macon, s, y, d, largeur, hauteur, t) {
  macon.stone(t, MAT.SCULPT);
  nappe(
    macon,
    REP(s, y, d),
    (u, v) => {
      const q = u * 2 * PI;
      const angle = v * 2 * PI;
      const X = largeur * sign(cos(q)) * pow(abs(cos(q)), 1.25);
      const Y = hauteur * sin(q);
      const j = round(v * 7);
      return [
        X * (1 + (0.052 * cos(angle)) / max(largeur, 0.2)),
        Y * (1 + (0.045 * cos(angle)) / max(hauteur, 0.2)),
        0.035 + 0.045 * sin(angle),
        0.6 + 0.4 * max(0, sin(angle)),
        u * 30 - 15,
        j === 2 ? 0.004 : 0,
      ];
    },
    48,
    7,
    { boucle: true, vers: 'face', mu: 4, mv: 7, teinte: TE.or },
  );
}

/** Arcature de linteau : petits arcs sur colonnettes, une figure sous chacun. */
function frise(macon, s0, s1, y, h, d, t, nombre, seed, opt = () => ({})) {
  const p = (s1 - s0) / nombre;
  for (let i = 0; i < nombre; i++) {
    const c = s0 + p * (i + 0.5);
    macon.stone(t + i * 0.004, MAT.SCULPT, i ? null : [c, y, d]);
    menue(
      macon,
      pose([c, y + 0.012, d - 0.03], [0, -1], h * 0.86, {
        plat: 1.1,
        large: min(1.6, max(1.1, (p / h) * 2.4)),
      }),
      { seed: seed + i, geste: i, ...opt(i, nombre) },
    );
  }

  for (let i = 0; i <= nombre; i++) {
    macon.stone(t, MAT.MOULD);
    macon.drum(s0 + p * i, d - 0.035, 0.016, y, y + h * 0.74, {
      t,
      n: 6,
      g: 1,
      mat: MAT.MOULD,
      log: false,
    });
  }

  for (let i = 0; i < nombre; i++) {
    const c = s0 + p * (i + 0.5);
    const a = p / 2 - 0.012;
    macon.stone(t, MAT.MOULD);
    macon.sweep(
      (f, q) => {
        const an = PI * f;
        const rayon = a + q;
        return [c - rayon * cos(an), y + h * 0.74 + rayon * 0.82 * sin(an), -cos(an), sin(an)];
      },
      0,
      1,
      8,
      [[[0, d - 0.055, 0, -1], [0.028, d - 0.055, 0, -1]]],
      p * 1.5,
      {},
    );
  }
}

/**
 * Tympan sculpté. A : tracé de l'arc intérieur ; d : nu du tympan ; yl : dessus du linteau, hl : sa
 * hauteur.
 */
export function tympan(b, A, d, yl, hl, t, sujet) {
  const a = A.a;
  const H = A.apex - yl;
  const P = (x, y, h, options = {}) =>
    pose([x, yl + y, d - 0.03], [options.z ?? 0, -1], h, { plat: 1.05, ...options });
  const st = (i) => b.stone(t + i * 0.02, MAT.SCULPT, [A.s, yl + H / 2, d]);
  const y0 = yl - hl;
  const F = (i, x, y, h, type, options = {}) => {
    st(i);
    figure(b, P(x, y, h, options), type, {
      seed: 9 + i * 3 + (x > 0 ? 1 : 0),
      maigre: 1,
      fin: 0.7,
    });
  };

  if (sujet === 'majeste') {
    st(0);
    const h = H * 0.9;
    assise(b, P(0, 0.055 * H, h), 'christ', { seed: 3 });
    mandorle(b, 0, yl + 0.045 * H + h * 0.445, d, h * 0.36, h * 0.53, t);
    const k = H * 0.45;
    st(1);
    bete(b, P(-a * 0.6, 0.02 * H, k), -1, false);
    st(2);
    bete(b, P(a * 0.6, 0.02 * H, k), 1, true);
    st(3);
    aigle(b, P(a * 0.42, H * 0.44, k * 0.82), -1);
    F(4, -a * 0.42, H * 0.44, k * 0.88, 'ange', { large: 1.15 });
    frise(b, -a * 0.97, a * 0.97, y0, hl, d - 0.11, t + 0.1, 12, 40, () => ({ nimbe: 1 }));
  } else if (sujet === 'enfant') {
    st(0);
    assise(b, P(0, 0.03 * H, H * 0.92), 'mere', { seed: 5 });
    for (const s of [-1, 1]) {
      F(1, s * a * 0.5, 0.02 * H, H * 0.66, 'ange', { z: -s * 0.5 });
    }

    frise(b, -a * 0.97, a * 0.97, y0, hl, d - 0.11, t + 0.1, 10, 70, (i) => ({
      couronne: i > 1 && i < 5 ? 1 : 0,
      nimbe: i === 6 || i === 7 ? 1 : 0,
      ailes: i === 0 ? 1 : 0,
    }));
  } else if (sujet === 'agneau') {
    // tympan modeste du transept : l'Agneau dans un clipeus porté par deux anges
    st(0);
    const R = H * 0.3;
    const y = H * 0.4;
    const T = P(0, y - R * 0.86, R * 1.62);
    agneau(b, T);
    st(0);
    nappe(
      b,
      REP(0, yl + y, d),
      (u, v) => {
        const n = u * 2 * PI;
        const q = v * 2 * PI;
        const j = round(v * 7);
        const rayon = R + 0.05 * cos(q);
        return [
          rayon * sin(n),
          rayon * cos(n),
          0.035 + 0.045 * sin(q),
          0.6 + 0.4 * max(0, sin(q)),
          u * 30 - 15,
          j === 2 ? 0.004 : 0,
        ];
      },
      40,
      7,
      { boucle: true, vers: 'face', mu: 4, mv: 7, teinte: TE.or },
    );
    for (const s of [-1, 1]) {
      F(1, s * a * 0.56, 0.02 * H, H * 0.6, 'ange', { z: -s * 0.55 });
    }

    return;
  } else if (sujet === 'vierge') {
    // Couronnement de la Vierge, comme à Senlis ; au linteau, sa Dormition
    for (const s of [-1, 1]) {
      st(s < 0 ? 0 : 1);
      assise(
        b,
        P(s * a * 0.245, 0.03 * H, H * 0.84, { z: -s * 0.38, large: 0.92 }),
        s > 0 ? 'marie' : 'roi',
        { seed: 21 + s },
      );
      F(2, s * a * 0.66, 0.02 * H, H * 0.5, 'ange', { z: -s * 0.6 });
    }

    b.stone(t + 0.1, MAT.SCULPT);
    const L = a * 1.0;
    const G = {
      o: [L * 0.47, y0 + hl * 0.4, d - 0.2],
      X: [0, L * 0.9, 0],
      Y: [-L, 0, 0],
      Z: [0, 0, -L * 0.9],
      h: L,
    };
    corps(b, G, { maigre: 0.9, seed: 5, fin: 0.8, C: [4, 3] });
    tete(b, sous(G, [0, 0.937, 0.008]), { voile: 1, fin: 0.7, mince: 0 });
    for (const s of [-1, 1]) {
      bras(b, G, s, 'prie', {});
    }

    b.stone(t + 0.1, MAT.SCULPT);
    boite(b, REP(0, y0 + hl * 0.11, d - 0.2), [0, 0, 0], [a * 0.72, hl * 0.1, 0.11]);
    frise(b, -a * 0.97, a * 0.97, y0 + hl * 0.3, hl * 0.69, d - 0.11, t + 0.1, 12, 90, () => ({
      nimbe: 1,
      geste: 2,
    }));
  } else if (sujet === 'mois') {
    st(0);
    assise(b, P(0, 0.05 * H, H * 0.72), 'roi', { seed: 44 }); // l'Année au milieu de ses travaux
    const nombre = 8;
    for (let i = 0; i < nombre; i++) {
      const angle = lerp(0.08, PI - 0.08, (i + 0.5) / nombre);
      const x = -a * 0.68 * cos(angle);
      const y = 0.19 * H + H * 0.59 * sin(angle);
      const R = a * 0.15;
      b.stone(t + 0.03 + i * 0.01, MAT.SCULPT);
      nappe(
        b,
        P(x, y, 1),
        (u, v) => {
          const an = u * 2 * PI;
          const q = v * 2 * PI;
          const rayon = R + 0.022 * cos(q);
          return [
            rayon * sin(an), rayon * cos(an), 0.022 + 0.022 * sin(q), 0.7 + 0.3 * max(0, sin(q)),
          ];
        },
        24,
        6,
        { boucle: true, vers: 'face', mu: 4, mv: 6 },
      );
      metier(b, P(x, y - R * 0.84, R * 1.7), i);
    }

    const m = 4;
    const p = (a * 1.94) / m;
    for (let i = 0; i < m; i++) {
      const c = -a * 0.97 + p * (i + 0.5);
      b.stone(t + 0.12 + i * 0.01, MAT.SCULPT);
      for (const q of [-1, 1]) {
        menue(
          b,
          pose([c + q * p * 0.24, y0 + 0.012, d - 0.13], [-q * 0.6, -1], hl * 0.84, { plat: 0.9 }),
          { seed: 60 + i * 2 + q, geste: i + q + 1 },
        );
      }

      boite(b, REP(c + p / 2, y0 + hl / 2, d - 0.1), [0, 0, 0], [0.012, hl / 2, 0.055]);
    }
  } else {
    // Jugement dernier : le Christ montre ses plaies, deux anges sonnent de l'olifant, l'archange
    // pèse les âmes
    st(0);
    assise(b, P(0, 0.16 * H, H * 0.8), 'juge', { seed: 2 });
    for (const s of [-1, 1]) {
      F(1, s * a * 0.52, 0.02 * H, H * 0.6, 'ange', { z: -s * 0.45 });
      st(1);
      tube(
        b,
        P(s * a * 0.52, 0.02 * H, H * 0.6, { z: -s * 0.45 }),
        [
          [-s * 0.02, 0.915, 0.1, 0.01], [-s * 0.1, 0.93, 0.14, 0.012],
          [-s * 0.2, 0.98, 0.16, 0.017], [-s * 0.26, 1.02, 0.16, 0.032],
        ],
        { n: 8, m: 7, teinte: TE.or },
      );
      st(2);
      menue(b, P(s * a * 0.8, 0, H * 0.3, { z: -s * 0.5 }), { seed: 38 + s, geste: 2, nimbe: 1 });
    }

    const nombre = 13;
    for (let i = 0; i < nombre; i++) {
      const c = lerp(-a * 0.97, a * 0.97, (i + 0.5) / nombre);
      const dam = i > 6;
      b.stone(t + 0.1 + i * 0.006, MAT.SCULPT);
      if (i === 6) {
        const T = pose([c, y0 + 0.012, d - 0.13], [0, -1], hl * 0.96, { plat: 0.9 });
        figure(b, T, 'ange', { seed: 50, maigre: 1.05, fin: 0.5 });
        tube(
          b,
          T,
          [[-0.16, 0.85, 0.16, 0.008], [0.16, 0.79, 0.16, 0.008]],
          { n: 5, m: 2 },
        );
        for (const s of [-1, 1]) {
          const y = 0.82 - s * 0.03;
          boule(b, T, [s * 0.16, y - 0.21, 0.16], [0.05, 0.022, 0.04], { n: 8, m: 4 });
          tube(
            b,
            T,
            [[s * 0.16, y, 0.16, 0.004], [s * 0.16, y - 0.2, 0.16, 0.004]],
            { n: 4, m: 1, mu: 0 },
          );
        }
      } else {
        menue(
          b,
          pose(
            [c, y0 + 0.012 + (dam ? 0.01 * (i % 2) : 0), d - 0.12],
            [0.5, -1],
            hl * (dam ? 0.8 : 0.84),
            { plat: 0.9, roll: dam ? (i % 2 ? 0.16 : -0.1) : 0 },
          ),
          { seed: 52 + i, geste: dam ? 1 : 2, couronne: i === 3 || i === 9 ? 1 : 0 },
        );
      }
    }
  }

  b.stone(t + 0.16, MAT.MOULD);
  b.box(-a, a, yl - 0.035, yl + 0.02, d - 0.17, d + 0.02, [2, 2, 1, 1, 0, 2]);
  b.box(-a, a, y0 - 0.045, y0 + 0.002, d - 0.24, d - 0.04, [2, 2, 1, 1, 0, 2]); // bandeau entre linteau et tympan, tablette sous les figures du linteau
}

/** Petit travailleur d'un mois : faux, serpe, tonneau, fagot, bêche. */
function metier(macon, T, i) {
  menue(macon, T, { seed: 80 + i, geste: 2 });
  const liste = [
    [[0.1, 0.8, 0.12], [0.22, 0.18, 0.12]], [[-0.16, 0.62, 0.12], [0.2, 0.3, 0.13]],
    [[0.14, 1.02, 0.1], [0.14, 0.06, 0.12]], [[-0.2, 0.92, 0.1], [0.06, 0.4, 0.13]],
  ][i % 4];
  tube(
    macon,
    T,
    liste.map((p) => [...p, 0.018]),
    { n: 6, m: 2 },
  );
  if (i % 4 === 0) {
    tube(
      macon,
      T,
      [[0.22, 0.18, 0.12, 0.018], [0.1, 0.1, 0.14, 0.02], [-0.06, 0.1, 0.14, 0.008]],
      { n: 6, m: 5 },
    );
  }

  if (i % 4 === 1) {
    boule(macon, T, [0.24, 0.16, 0.06], [0.1, 0.12, 0.09], { n: 10, m: 7 });
  }

  if (i % 4 === 2) {
    boite(macon, T, [0.14, 0.06, 0.12], [0.045, 0.06, 0.012]);
  }
}

/**
 * Statue-colonne sur son socle, sous un dais. (cs,cd) : axe de la colonne ; sd : côté du portail (0
 * : trumeau).
 */
export function statueColonne(
  b,
  cs,
  cd,
  sd,
  i,
  t,
  { y0 = 1.5, y1 = 4.6, axe = 0, type = null } = {},
) {
  const TY =
    type ||
    [
      ['roi', 'reine', 'prophete', 'roi', 'apotre'],
      ['reine', 'prophete', 'roi', 'apotre', 'reine'],
    ][sd > 0 ? 0 : 1][i % 5];
  const z = sd ? [-sd * 0.5, -0.87] : [0, -1];
  const c = [cs + z[0] * 0.17, cd + z[1] * 0.17];
  const seed = 100 + i * 7 + (sd > 0 ? 50 : 0) + axe * 31;
  const socle = 0.3;
  const dais = 0.38;
  const h = y1 - y0 - socle - dais - 0.06;
  const yb = y0 + socle;
  b.stone(t + i * 0.03, MAT.MOULD, [cs, yb + h, cd]);
  const keep = b.ao;
  b.ao = 215; // console : tronc de pyramide sous les pieds
  b.lathe(
    c[0],
    c[1],
    [
      [[0.05, y0, 0.8, -0.6], [0.075, y0 + socle * 0.35, 0.8, -0.6], [0.15, y0 + socle * 0.84, 0.8, -0.6]],
      [[0.15, y0 + socle * 0.84, 1, 0], [0.15, yb, 1, 0]], [[0.15, yb, 0, 1], [0.001, yb, 0, 1]],
    ],
    { n: 8 },
  );
  b.ao = keep;
  b.stone(t + i * 0.03, MAT.SCULPT);
  figure(b, pose([c[0], yb + 0.02, c[1]], z, h, { large: 0.98 }), TY, {
    seed,
    maigre: 0.8,
    dos: true,
  });
  const Y = y1 - dais;
  b.stone(t + i * 0.03 + 0.02, MAT.MOULD); // dais : petite Jérusalem à arcatures
  b.lathe(
    c[0],
    c[1],
    [
      [[0.001, Y + 0.02, 0, -1], [0.165, Y, 0, -1]],
      [[0.165, Y, 1, 0], [0.165, Y + dais * 0.42, 1, 0]],
      [[0.165, Y + dais * 0.42, 0.3, 0.95], [0.12, Y + dais * 0.48, 0.3, 0.95]],
      [[0.12, Y + dais * 0.48, 1, 0], [0.12, Y + dais * 0.74, 1, 0]],
      [[0.12, Y + dais * 0.74, 0.6, 0.8], [0.03, y1, 0.6, 0.8]],
    ],
    { n: 8 },
  );
  for (let k = 0; k < 8; k++) {
    const angle = ((k + 0.5) / 8) * 2 * PI;
    const X = cos(angle);
    const Z = sin(angle);
    b.lathe(
      c[0] + X * 0.16,
      c[1] + Z * 0.16,
      [
        [[0.022, Y - 0.035, 1, 0], [0.022, Y + dais * 0.46, 1, 0]],
        [[0.022, Y + dais * 0.46, 0.8, 0.6], [0.001, Y + dais * 0.64, 0.8, 0.6]],
      ],
      { n: 5 },
    );
  }
}

/** Voussures : une rangée de petites figures couchées le long de l'arc, tête vers la clef. */
export function voussure(b, A, r, d, t, n, { seed = 1, vieillards = true } = {}) {
  const L = A.arcLen();
  for (const s of [-1, 1]) {
    const P = A.arcPos(s);
    for (let i = 0; i < n; i++) {
      const f = ((i + 0.5) / n) * 0.93 + 0.02;
      const p = P(f, r);
      const q = P(min(1, f + 0.01), r);
      const angle = atan2(q[0] - p[0], q[1] - p[1]);
      const h = ((L / n) * 0.86 * (A.R + r)) / A.R;
      b.stone(t + f * 0.5, MAT.SCULPT);
      menue(
        b,
        sous(
          pose([p[0] - sin(angle) * h * 0.5, p[1] - cos(angle) * h * 0.5, d], [0, -1], h, {
            roll: -angle,
            large: 1.12,
            plat: 1.25,
          }),
          [0, 0, 0],
          { lacet: s * 0.45 },
        ),
        {
          seed: seed + i * 3 + (s > 0 ? 40 : 0),
          couronne: vieillards ? 1 : 0,
          nimbe: vieillards ? 0 : 1,
          ailes: vieillards ? 0 : 1,
          geste: i,
        },
      );
    }
  }
}
