// Les grandes formes gothiques : arcs brisés, nervures, voûtes, piles, chapiteaux, contreforts.
// Elles se servent du maçon (builder.js).

import { clamp, lerp, hash2 } from '../core/util.js';
import { MAT, Mason } from './builder.js';
import { moellon, relief, suit } from './pleines.js';
const { sqrt, cos, sin, acos, atan2, hypot, max, min, abs, PI } = Math;

// ── Tracé d'un arc brisé ─────────────────────────────────────────────────────
// a : demi-portée ; k = R/a : 1 = plein cintre, 4/3 = tiers-point, 1.6 = quint-point, 2 =
// équilatéral.
// Un seul gabarit suffit pour tous les claveaux d'un même rayon : c'est la force du tracé gothique.
export class Arch {
  constructor(s, y0, ys, a, k) {
    this.s = s;
    this.y0 = y0;
    this.ys = ys;
    this.a = a;
    this.k = k;
    this.R = a * k;
    this.c = this.R - a;
    this.rise = sqrt(max(0, this.R * this.R - this.c * this.c));
    this.apex = ys + this.rise;
    this.jamb = ys - y0;
  }

  /** Sommet de l'arc extérieur décalé de δ. */
  top(d = 0) {
    const r = this.R + d;
    return this.ys + sqrt(max(0, r * r - this.c * this.c));
  }

  half(y, d = 0) {
    if (y <= this.ys) {
      return this.a + d;
    }

    const r = this.R + d;
    const h = y - this.ys;
    const q = r * r - h * h;
    return q <= 0 ? 0 : max(0, sqrt(q) - this.c);
  }

  /** Ouverture à réserver dans le mur, extrados compris. */
  hole(d = 0, y0 = this.y0) {
    return { s: this.s, y0, y1: this.top(d), half: (y) => this.half(y, d) };
  }

  /** Position le long d'un demi-arc : f = 0 au sommier, 1 à la clef ; side = ±1. */
  arcPos(side) {
    return (f, d) => {
      const rayon = this.R + d;
      const angle = acos(clamp(this.c / rayon, -1, 1)) * f;
      const x = rayon * cos(angle) - this.c;
      const y = rayon * sin(angle);
      return [this.s + side * x, this.ys + y, side * cos(angle), sin(angle)];
    };
  }

  jambPos(side) {
    return (y, d) => [this.s + side * (this.a + d), y, side, 0];
  }

  arcLen() {
    return this.R * acos(clamp(this.c / this.R, -1, 1));
  }
}

// ── Profils de moulures ──────────────────────────────────────────────────────
// Un profil est tracé de l'avant (z+) vers l'arrière (z-) ; δ croît vers la maçonnerie, 0 = nu du
// tableau.
export class Prof {
  constructor(d, z) {
    this.d = d;
    this.z = z;
    this.s = [];
  }

  to(d, z) {
    const dz = z - this.z;
    const dd = d - this.d;
    const distance = hypot(dz, dd) || 1;
    const nd = dz / distance;
    const nz = -dd / distance;
    this.s.push([[this.d, this.z, nd, nz], [d, z, nd, nz]]);
    this.d = d;
    this.z = z;
    return this;
  }

  /**
   * Dégagement entre deux moulures : sans lui on verrait au travers. Marqué q = 1 (avant la
   * moulure) pour la silhouette simplifiée.
   */
  joint(d, z) {
    if (hypot(d - this.d, z - this.z) > 2e-4) {
      this.to(d, z);
      this.s[this.s.length - 1].q = 1;
    }
  }

  /** Boudin : arc de cercle de centre (dc,zc), de l'angle a0 à a1 (0 = vers +z, π/2 = vers -δ). */
  roll(dc, zc, r, a0, a1, nombre = 6) {
    const liste = [];
    for (let i = 0; i <= nombre; i++) {
      const angle = lerp(a0, a1, i / nombre);
      const z = cos(angle);
      const d = -sin(angle);
      liste.push([dc + d * r, zc + z * r, d, z]);
    }

    this.joint(liste[0][0], liste[0][1]);
    this.s.push(liste);
    const l = liste[nombre];
    this.d = l[0];
    this.z = l[1];
    return this;
  }

  /** Cavet : arc creux. */
  hollow(dc, zc, r, a0, a1, nombre = 4) {
    const liste = [];
    for (let i = 0; i <= nombre; i++) {
      const angle = lerp(a0, a1, i / nombre);
      const z = cos(angle);
      const d = -sin(angle);
      liste.push([dc + d * r, zc + z * r, -d, -z]);
    }

    this.joint(liste[0][0], liste[0][1]);
    this.s.push(liste);
    const l = liste[nombre];
    this.d = l[0];
    this.z = l[1];
    return this;
  }

  static mirror(strips) {
    return strips
      .map((liste) => {
        const m = liste.map((p) => [p[0], -p[1], p[2], -p[3]]).reverse();
        if (liste.q) {
          m.q = -liste.q;
        }

        return m;
      })
      .reverse();
  }

  sym() {
    return [...this.s, ...Prof.mirror(this.s)];
  }
}
/**
 * Archivolte de grande arcade : deux rouleaux, boudins aux arêtes. T = épaisseur du mur, h =
 * hauteur des claveaux.
 */
export const profArcade = (T, hauteur = 0.6, largeur = 0.4, r = 0.095, n = 5) => {
  const prof = new Prof(hauteur, T / 2);
  prof.to(hauteur * 0.56, T / 2);
  const e = hauteur * 0.52;
  prof.roll(e + r * 0.1, T / 2 - r, r, -0.25 * PI, 1.05 * PI, n);
  prof.to(e, largeur + 0.02);
  prof.to(r * 1.2, largeur);
  prof.roll(r, largeur - r * 0.9, r, -0.35 * PI, 1.0 * PI, n);
  prof.to(0.03, largeur - r * 2.1);
  prof.to(0.03, 0);
  return prof.sym();
};

/** Encadrement simple : chanfrein + boudin (baies de tribune, de triforium). */
export const profSmall = (T, h = 0.3, r = 0.06, n = 4) => {
  const prof = new Prof(h, T / 2 - 0.01);
  prof.to(h, T / 2 + 0.02);
  prof.to(r * 1.6, T / 2 + 0.02);
  prof.roll(r, T / 2 - r * 0.8, r, -0.4 * PI, 1.0 * PI, n);
  prof.to(0.0, T / 2 - r * 2.2);
  prof.to(0, 0);
  return prof.sym();
};

/**
 * Cadre : même vu de loin, il reste, sinon le ciel passe entre le mur et le verre. Fenêtre ébrasée,
 * tracée du nu intérieur (z=zi, δ=si) au vitrage (z=zg, δ=0) puis au nu extérieur (z=zo, δ=so).
 */
export const profWindow = (zi, zg, zo, si, so, h = 0.34, r = 0.07, n = 4) => {
  const prof = new Prof(si + h, zi - 0.01);
  prof.to(si + h, zi + 0.03);
  prof.to(si + r * 1.3, zi + 0.03);
  prof.roll(si + r * 0.5, zi + 0.03 - r, r, -0.35 * PI, 0.85 * PI, n);
  prof.to(0.06, zg + 0.07);
  prof.to(0, zg + 0.07);
  prof.to(0, zg - 0.07);
  prof.to(0.06, zg - 0.07);
  prof.to(so - r * 0.3, zo + r * 1.5);
  prof.roll(so + r * 0.5, zo - 0.03 + r, r, 0.15 * PI, 1.35 * PI, n);
  prof.to(so + h, zo - 0.03);
  prof.to(so + h, zo + 0.01);
  prof.s.cadre = true;
  return prof.s;
};

/** Nervure d'ogive : gros tore dégagé par deux cavets, sur dosseret. δ=0 au nu du tore. */
export const profRib = (largeur = 0.3, hauteur = 0.34, n = 6) => {
  const r = largeur * 0.35;
  const prof = new Prof(hauteur, largeur / 2);
  prof.to(hauteur * 0.6, largeur / 2);
  prof.to(hauteur * 0.52, largeur / 2 - 0.015);
  prof.to(r * 1.75, r * 0.62);
  prof.roll(r, 0, r, 0.06 * PI, 0.5 * PI, n);
  return [...prof.sym(), queue(hauteur, largeur)];
};

export const profDoubleau = (largeur = 0.52, hauteur = 0.42, n = 4) => {
  const r = largeur * 0.21;
  const prof = new Prof(hauteur, largeur / 2);
  prof.to(r * 1.5, largeur / 2);
  prof.roll(r, largeur / 2 - r, r, -0.12 * PI, 0.92 * PI, n);
  prof.to(r * 0.75, 0);
  return [...prof.sym(), queue(hauteur, largeur)];
};

/**
 * Lit d'attente de la nervure : les voûtains très relevés n'en couvrent qu'une partie, le jour
 * passerait par le reste.
 */
const queue = (hauteur, largeur) => [[hauteur, -largeur / 2, 1, 0], [hauteur, largeur / 2, 1, 0]];

// ── Poses ────────────────────────────────────────────────────────────────────
/** Anneau de claveaux, monté des deux sommiers vers la clef. */
export function archRing(
  b,
  A,
  strips,
  {
    t0,
    t1,
    n = 9,
    segs = 2,
    dOff = 0,
    g = 1,
    mat = MAT.MOULD,
    jambs = false,
    jt0 = t0,
    jt1 = t0,
    jh = 0.42,
    key = true,
    dz = 0,
    cintre = true,
    pied = !jambs,
  } = {},
) {
  // pied : lit de pose des sommiers, qui déborde souvent du tailloir et se voit d'en bas
  if (jambs) {
    const liste = b.courses(A.y0, A.ys, jh, 11);
    const m = liste.length - 1;
    for (let i = 0; i < m; i++) {
      for (const sd of [-1, 1]) {
        b.stone(lerp(jt0, jt1, (i + (sd > 0 ? 0.5 : 0)) / m), mat, [
          A.s + sd * A.a, liste[i + 1], dOff,
        ]);
        b.sweep(A.jambPos(sd), liste[i], liste[i + 1], 1, strips, liste[i + 1] - liste[i], {
          g,
          dOff,
          cap1: true,
          deb: 0.05,
        });
      }
    }
  }

  if (A.a > 0.84 && cintre !== false) {
    let zm = 0;
    for (const strip2 of strips) {
      for (const p of strip2) {
        zm = max(zm, abs(p[1]));
      }
    }

    b.forms.push({ kind: 'arc', A, d: dOff + dz, w: min(zm * 2, 1.6), f: { ...b.f }, t: t0 });
  }

  const L = A.arcLen();
  for (let i = 0; i < n; i++) {
    for (const sd of [-1, 1]) {
      const f0 = i / n;
      const f1 = (i + 1) / n;
      const last = i === n - 1;
      b.stone(lerp(t0, t1, last ? 0.97 : (i + (sd > 0 ? 0.45 : 0)) / n), mat, [
        A.s + sd * A.half(A.ys + A.rise * f0), A.ys + A.rise * f1, dOff,
      ]);
      b.sweep(A.arcPos(sd), f0, f1, segs, strips, L / n, {
        g,
        dOff,
        cap0: pied && !i && g,
        cap1: !last,
        deb: 0.05,
      });
      b.vol += (L / n) * 0.3 * 0.5;
    }
  }
}

/** Cordon mouluré horizontal (larmier, bandeau). d = nu du mur, saillie p. */
export function stringCourse(
  b,
  s0,
  s1,
  y,
  d,
  { h = 0.22, p = 0.14, t0, t1, dir = 1, ends = false, g = 1 } = {},
) {
  if (b.sid) {
    relief(
      b,
      [[y, 0], [y, 0.02], [y + h * 0.45, p], [y + h * 0.72, p], [y + h, 0]],
      s0,
      s1,
      d,
      dir,
      MAT.MOULD,
    );
    return;
  }

  b.lie = 1;
  const nombre = max(1, Math.round((s1 - s0) / 0.95));
  const D = (z) => d + dir * z;
  for (let i = 0; i < nombre; i++) {
    const a = lerp(s0, s1, i / nombre);
    const c = lerp(s0, s1, (i + 1) / nombre);
    b.stone(lerp(t0, t1, i / nombre), MAT.MOULD, [(a + c) / 2, y + h, d]);
    b.quad(
      a,
      y + h * 0.45,
      D(p),
      c,
      y + h * 0.45,
      D(p),
      c,
      y + h * 0.72,
      D(p),
      a,
      y + h * 0.72,
      D(p),
      0,
      0,
      dir,
      0,
    );
    b.quad(
      a,
      y + h * 0.72,
      D(p),
      c,
      y + h * 0.72,
      D(p),
      c,
      y + h,
      D(0),
      a,
      y + h,
      D(0),
      0,
      p,
      dir * h * 0.28,
      0,
    );
    b.quad(
      a,
      y,
      D(0.02),
      c,
      y,
      D(0.02),
      c,
      y + h * 0.45,
      D(p),
      a,
      y + h * 0.45,
      D(p),
      0,
      -p,
      dir * h * 0.45,
      0,
    );
    if (ends) {
      for (const [q, sg] of [[s0, -1], [s1, 1]]) {
        if ((sg < 0 && i === 0) || (sg > 0 && i === nombre - 1)) {
          const v = [
            [y, 0.0], [y, 0.02], [y + h * 0.45, p], [y + h * 0.72, p], [y + h, 0],
          ].map(([yy, z]) => b.v(q, yy, D(z), sg, 0, 0, 1, 1, 1, 1));
          for (let k = 1; k < v.length - 1; k++) {
            b.tri(v[0], v[k], v[k + 1], g);
          }
        }
      }
    }
  }

  b.lie = 0;
}

// profils de révolution : [r, y, nr, ny]
export const strip = (pts) =>
  pts.map((p, i) => {
    const a = pts[max(0, i - 1)];
    const c = pts[min(pts.length - 1, i + 1)];
    const dr = c[0] - a[0];
    const dy = c[1] - a[1];
    const distance = hypot(dr, dy) || 1;
    return [p[0], p[1], dy / distance, -dr / distance];
  });
export const torus = (r, y, q, nombre = 5, a0 = -0.5, a1 = 0.5) => {
  const liste = [];
  for (let i = 0; i <= nombre; i++) {
    const angle = lerp(a0, a1, i / nombre) * PI;
    liste.push([r + q * cos(angle), y + q * sin(angle), cos(angle), sin(angle)]);
  }

  return liste;
};

/** Base attique : plinthe, tore, scotie, tore. */
export function base(
  b,
  cs,
  cd,
  r,
  y,
  h,
  { t, n = 16, a0 = 0, a1 = 2 * PI, plinth = 1, sq = 1.42, g = 1 } = {},
) {
  const ph = plinth ? h * 0.42 : 0;
  if (plinth) {
    const w = r * sq;
    b.stone(t, MAT.ASHLAR, [cs, y + ph, cd]);
    b.box(cs - w, cs + w, y, y + ph, cd - w, cd + w, [0, 0, -1, 0, 0, 0]);
  }

  const H = h - ph;
  const q1 = H * 0.24;
  const q2 = H * 0.15;
  b.stone(t + 0.3, MAT.MOULD);
  const y1 = y + ph;
  b.lathe(
    cs,
    cd,
    [
      torus(r * 1.12, y1 + q1, q1),
      strip([ [r * 1.12, y1 + q1 * 2], [r * 1.04, y1 + H * 0.56], [r * 1.06, y1 + H * 0.68], ]),
      torus(r * 1.02, y1 + H * 0.82, q2), strip([ [r * 1.03, y1 + H * 0.97], [r, y1 + H], ]),
    ],
    { n, a0, a1, g },
  );
  if (plinth) {
    for (let i = 0; i < 4; i++) {
      const an = PI / 4 + (i * PI) / 2;
      const x = cos(an);
      const z = sin(an);
      if (a1 - a0 < 6 && (an < a0 || an > a1)) {
        continue;
      }

      const p = r * 1.3;
      const w = r * 0.16;
      b.lathe(cs + x * p, cd + z * p, [torus(0.001, y1 + w * 0.5, w, 4, -0.2, 0.5)], { n: 6, g });
    }
  } // griffes
}

/** Chapiteau à crochets : corbeille évasée, feuilles recourbées, tailloir. */
export function capital(
  b,
  cs,
  cd,
  r,
  y,
  h,
  {
    t,
    n = 16,
    leaves = 8,
    flare = 1.42,
    ab = 1.62,
    abH = 0.26,
    a0 = 0,
    a1 = 2 * PI,
    oct = false,
    g = 1,
    rows = 1,
  } = {},
) {
  const H = h * (1 - abH);
  const y1 = y + H;
  const R1 = r * flare;
  b.stone(t, MAT.MOULD, [cs, y1, cd]);
  b.lathe(cs, cd, [torus(r * 1.02, y + H * 0.05, H * 0.055, 5, -0.7, 0.9)], { n, a0, a1, g }); // l'astragale rentre sous la corbeille et sur le fût : pas de fente en haut du fût
  const big = r > 0.3;
  const m = big ? 7 : 4;
  const prof = [];
  const poly0 = oct ? 8 : 4;
  const bell = (u) => lerp(r * 0.97, R1 * 0.97, pow(u, 2.4));
  for (let i = 0; i <= m; i++) {
    const u = i / m;
    prof.push([bell(u), y + H * (0.05 + 0.95 * u)]);
  }

  b.lathe(cs, cd, [strip(prof)], { n: Math.max(8, n - 2), a0, a1, g });
  if (leaves) {
    const k = big ? poly0 : poly0;
    crochets(b, cs, cd, r, y + H * 0.08, H * 0.92, bell, {
      k,
      off: 0.5 / k,
      w: ((big ? 0.8 : 0.92) * PI) / k,
      top: 0.97,
      out: big ? 0.3 : 0.42,
      seg: big ? 9 : r < 0.115 ? 3 : 4,
      ac: big ? 5 : r < 0.115 ? 2 : 3,
      a0,
      a1,
      g,
    });
    if (rows > 1 || big) {
      crochets(b, cs, cd, r, y + H * 0.08, H * 0.92, bell, {
        k,
        off: 0,
        w: (0.74 * PI) / k,
        top: 0.58,
        out: 0.22,
        seg: big ? 7 : 4,
        ac: big ? 5 : 3,
        a0,
        a1,
        g,
      });
    }
  }

  // tailloir mouluré
  const w = r * ab;
  const a = h * abH;
  b.stone(t + 0.5, MAT.MOULD, [cs, y + h, cd]);
  const poly = oct ? 8 : 4;
  const rk = oct ? 1 / cos(PI / 8) : Math.SQRT2;
  const ring = (k, yy) => {
    const liste = [];
    for (let i = 0; i < poly; i++) {
      const an = ((i + 0.5) / poly) * 2 * PI;
      liste.push([cs + cos(an) * w * k * rk, yy, cd + sin(an) * w * k * rk]);
    }

    return liste;
  };

  const L = [ring(max(0.84, R1 / w), y1), ring(1, y1 + a * 0.42), ring(1, y + h)];
  for (let k = 0; k < 2; k++) {
    for (let i = 0; i < poly; i++) {
      const p = L[k][i];
      const q = L[k][(i + 1) % poly];
      const u = L[k + 1][(i + 1) % poly];
      const v = L[k + 1][i];
      const an = ((i + 1) / poly) * 2 * PI;
      b.quad(
        p[0],
        p[1],
        p[2],
        q[0],
        q[1],
        q[2],
        u[0],
        u[1],
        u[2],
        v[0],
        v[1],
        v[2],
        cos(an),
        k ? 0 : -0.55,
        sin(an),
        0,
      );
    }
  }

  const T = L[2];
  for (const [liste, ny, gg] of [[T, 1, 0], [L[0], -1, 0]]) {
    const c = b.v(cs, liste[0][1], cd, 0, ny, 0, 1, 1, 1, 1);
    const id = liste.map((p) => b.v(p[0], p[1], p[2], 0, ny, 0, 1, 1, 1, 1));
    for (let i = 0; i < poly; i++) {
      b.tri(c, id[i], id[(i + 1) % poly], gg);
    }
  }
}

/**
 * Rangée de crochets : une tige plaquée sur la corbeille qui s'enroule en bourgeon sous le
 * tailloir.
 */
function crochets(macon, cs, cd, r, y, H, bell, { k, off, w, top, out, seg, ac, a0, a1, g }) {
  const gros = r > 0.3;
  for (let i = 0; i < k; i++) {
    const an = (i / k + off) * 2 * PI;
    if (a1 - a0 < 6.2 && (an < a0 - 0.01 || an > a1 + 0.01)) {
      continue;
    }

    const cosinus = cos(an);
    const sinus = sin(an);
    const q = out * r * 0.46;
    const rt = bell(top);
    const U = 0.66;
    macon.stone(macon.o, MAT.MOULD);
    macon.lie = 1;
    const rb = w * r * (gros ? 0.27 : 0.34);
    const V = top - 0.02 - (q * 1.05 + rb) / H;
    const xb = bell(V) + r * 0.035; // le bourgeon reste sous le tailloir
    const C = (u) => {
      if (u < U) {
        const v = (u / U) * V;
        return [bell(v) + r * 0.035, y + H * v, 1, -0.25];
      }

      const angle = ((u - U) / (1 - U)) * 0.8 * PI;
      return [
        xb + q * (1 - cos(angle)), y + H * V + q * 1.05 * sin(angle), cos(angle), -sin(angle) * 0.8,
      ];
    }; /* la tige garde sa face du même côté quand elle s'enroule */

    const wd = (u) =>
      u < U
        ? lerp(w * r * 1.02, w * r * 0.46, pow(u / U, 0.75))
        : lerp(w * r * 0.46, rb * 1.5, (u - U) / (1 - U));
    const th = (u) => (u < U ? r * 0.05 + 0.05 * r * u : r * lerp(0.08, 0.1, (u - U) / (1 - U)));
    let prev = null;
    let dos = null;
    let s1;
    let s2;
    for (let j = 0; j <= seg; j++) {
      const u = j / seg;
      const c = C(u);
      const distance = hypot(c[2], c[3]) || 1;
      const nr = c[2] / distance;
      const ny = c[3] / distance;
      const W = wd(u) / 2;
      const t = th(u);
      const row = [];
      for (let e = 0; e <= ac; e++) {
        const f = (e / ac) * 2 - 1;
        const up = (1 - f * f) * t - (abs(f) < 0.12 ? t * 0.35 : 0);
        const R = c[0] + nr * up;
        const Y = c[1] + ny * up;
        const S = f * W;
        const n0 = cos(f * 1.25);
        const sinus2 = sin(f * 1.25);
        row.push(
          macon.v(
            cs + cosinus * R - sinus * S,
            Y,
            cd + sinus * R + cosinus * S,
            cosinus * nr * n0 - sinus * sinus2,
            ny * n0,
            sinus * nr * n0 + cosinus * sinus2,
            u,
            0.5,
            1,
            1,
          ),
        );
      }

      if (prev) {
        for (let e = 0; e < ac; e++) {
          s1 = suit(macon, prev[e], prev[e + 1], row[e + 1], row[e], g, s1);
        }
      }

      prev = row;
      const env = [-W, W].map((S) =>
        macon.v(
          cs + cosinus * c[0] - sinus * S,
          c[1],
          cd + sinus * c[0] + cosinus * S,
          -cosinus * nr,
          -ny,
          -sinus * nr,
          u,
          0.5,
          1,
          1,
        ),
      );
      if (dos) {
        s2 = suit(macon, dos[0], dos[1], env[1], env[0], g, s2);
      }

      dos = env;
    }

    const T = C(1);
    const yb = T[1] - rb * 0.15;
    const xr = T[0] - rb * 0.1;
    const m = gros ? 4 : 3;
    const liste = [];
    for (let e = 0; e <= m; e++) {
      const angle = (e / m - 0.5) * PI;
      liste.push([
        max(0.0008, rb * cos(angle)), yb + rb * 1.12 * sin(angle), cos(angle), sin(angle),
      ]);
    }

    macon.lathe(cs + cosinus * xr, cd + sinus * xr, [liste], {
      n: gros ? 8 : 5,
      g,
      lobe: gros ? (an2, v, p) => 0.16 * p[0] * cos(an2 * 4) : null,
    });
    macon.lie = 0;
  }
}

const pow = Math.pow;
const exp = Math.exp;
const smoothS = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Fût de colonnette en délit, avec bagues. */
export function shaft(
  b,
  cs,
  cd,
  r,
  y0,
  y1,
  { t0, t1, n = 10, a0 = 0, a1 = 2 * PI, drum = 1.7, rings = [], g = 1 } = {},
) {
  const liste = [y0, ...rings.filter((y) => y > y0 + 0.1 && y < y1 - 0.1), y1];
  const tm = (y) => lerp(t0, t1, (y - y0) / (y1 - y0));
  for (let i = 0; i < liste.length - 1; i++) {
    const m = max(1, Math.round((liste[i + 1] - liste[i]) / drum));
    for (let k = 0; k < m; k++) {
      const a = lerp(liste[i], liste[i + 1], k / m);
      const c = lerp(liste[i], liste[i + 1], (k + 1) / m);
      b.drum(cs, cd, r, a, c, { t: tm(c), n, a0, a1, g, mat: MAT.MOULD, log: false });
    }

    if (i) {
      b.stone(tm(liste[i]) + 0.001, MAT.MOULD);
      b.lathe(cs, cd, [torus(r * 1.02, liste[i], r * 0.34, 4)], { n, a0, a1, g });
    }
  }
}

// ── Voûtes ───────────────────────────────────────────────────────────────────
/**
 * Courbe d'ogive en élévation : distance horizontale L, montée H. Retourne f∈[0,1] -> [x,y,tx,ty].
 */
export function ribCurve(L, H) {
  if (H >= L * 0.999) {
    const rayon = (L * L + H * H) / (2 * L);
    const th = Math.asin(clamp(H / rayon, -1, 1));
    const T = rayon - L < 0 ? PI - th : th;
    return Object.assign(
      (f) => {
        const angle = T * f;
        return [rayon - rayon * cos(angle), rayon * sin(angle), sin(angle), cos(angle)];
      },
      { len: rayon * T },
    );
  }

  let len = 0;
  let px = 0;
  let py = 0;
  for (let i = 1; i <= 24; i++) {
    const angle = ((i / 24) * PI) / 2;
    const x = L * (1 - cos(angle));
    const y = H * sin(angle);
    len += hypot(x - px, y - py);
    px = x;
    py = y;
  }

  return Object.assign(
    (f) => {
      const angle = (f * PI) / 2;
      const tx = L * sin(angle);
      const ty = H * cos(angle);
      const distance = hypot(tx, ty) || 1;
      return [L * (1 - cos(angle)), H * sin(angle), tx / distance, ty / distance];
    },
    { len },
  );
}

/**
 * Voûte d'ogives sur un polygone de n supports.
 * C : [{x,z, y?}] supports (sens direct) ; key : {x,z,y} ; ys : naissance ;
 * edges[i] : arc entre C[i] et C[i+1] : { h: hauteur de clef, stilt, kind: 'doubleau'|'formeret'|null, span? }.
 */
export function vault(
  b,
  {
    C,
    key,
    ys,
    edges,
    ribs = null,
    t0 = 0,
    tRib = 3,
    tWeb = 10,
    thick = 0.2,
    course = 0.3,
    camber = 0.16,
    long = 0.62,
    nerf = 0.55,
    ribP,
    dblP,
    ribR = 0.17,
    webMat = MAT.ASHLAR,
    keyR = 0.42,
    ribSkip = null,
    dome = 0.0,
    cintre = true,
  },
) {
  const nombre = C.length;
  const F = b.f;
  const rp = ribP || profRib();
  const dp = dblP || profDoubleau();
  const save = b.f;
  b.f = { ox: F.ox, oy: F.oy, oz: F.oz, sx: F.sx, sz: F.sz, dx: F.dx, dz: F.dz };
  // courbes : ogives (support -> clef) et demi-arcs de rive
  const rib = C.map((point) => {
    const dx = key.x - point.x;
    const dz = key.z - point.z;
    const distance = hypot(dx, dz);
    const y0 = point.y ?? ys;
    const cv = ribCurve(distance, key.y - y0);
    return {
      c: point,
      ux: dx / distance,
      uz: dz / distance,
      L: distance,
      y0,
      cv,
      len: cv.len,
      P: (f) => {
        const p = cv(f);
        return [point.x + (dx / distance) * p[0], y0 + p[1], point.z + (dz / distance) * p[0]];
      },
    };
  });
  const half = [];
  for (let i = 0; i < nombre; i++) {
    const point = C[i];
    const c = C[(i + 1) % nombre];
    const e = edges[i];
    const out = e.out || [0, 0];
    const mx = (point.x + c.x) / 2 + out[0];
    const mz = (point.z + c.z) / 2 + out[1];
    const mk = (q0) => {
      const q = { x: q0.x + out[0], z: q0.z + out[1], y: q0.y };
      const dx = mx - q.x;
      const dz = mz - q.z;
      const distance = hypot(dx, dz);
      const stilt = e.stilt || 0;
      const y0 = q.y ?? ys;
      const cv = ribCurve(distance, e.h - y0 - stilt);
      const tot = stilt + cv.len;
      return {
        q,
        ux: dx / distance,
        uz: dz / distance,
        L: distance,
        y0,
        st: stilt,
        cv,
        len: tot,
        P: (f) => {
          const l = f * tot;
          if (l < stilt) {
            return [q.x, y0 + l, q.z];
          }

          const p = cv((l - stilt) / cv.len);
          return [q.x + (dx / distance) * p[0], y0 + stilt + p[1], q.z + (dz / distance) * p[0]];
        },
        T: (f) => {
          const l = f * tot;
          if (l < stilt) {
            return [0, 1];
          }

          const p = cv((l - stilt) / cv.len);
          return [p[2], p[3]];
        },
      };
    };

    half.push([mk(point), mk(c), e]);
  }

  const frameOf = (ux, uz) => ({
    ox: F.ox,
    oy: F.oy,
    oz: F.oz,
    sx: F.sx,
    sz: F.sz,
    dx: F.dx,
    dz: F.dz,
  });
  // balayage d'une nervure dans le plan vertical (u,y) ; last : demi-arc de rive, coupé d'aplomb à
  // la clef pour que les deux moitiés se touchent sur toute leur hauteur
  const runRib = (cx, cz, ux, uz, curveP, curveT, len, strips, tA, tB, last, dn) => {
    const m = max(nerf > 0.6 ? 2 : 3, Math.round(len / nerf));
    const G0 = b.f;
    b.f = {
      ox: F.ox + F.sx * cx + F.dx * cz,
      oy: F.oy,
      oz: F.oz + F.sz * cx + F.dz * cz,
      sx: F.sx * ux + F.dx * uz,
      sz: F.sz * ux + F.dz * uz,
      dx: 0,
      dz: 0,
    };
    b.f.dx = -b.f.sz;
    b.f.dz = b.f.sx;
    for (let i = 0; i < m; i++) {
      b.stone(lerp(tA, tB, i / m), MAT.MOULD, [curveP((i + 1) / m)[0], curveP((i + 1) / m)[1], 0]);
      b.sweep(
        (f, d) => {
          const p = curveP(f);
          const t = curveT(f);
          if (last && f > 0.9999) {
            return [p[0], p[1] + d / max(t[0], 0.4), -t[1], t[0]];
          }

          return [p[0] - t[1] * d, p[1] + t[0] * d, -t[1], t[0]];
        },
        i / m,
        (i + 1) / m,
        2,
        strips,
        len / m,
        { g: 1, cap1: i < m - 1 || !last, deb: 0.04 },
      );
    }

    b.f = G0;
  };

  if (cintre) {
    b.forms.push({ kind: 'voute', rib, half, key, ys, edges, skip: ribSkip, f: { ...F }, t: t0 });
  }

  const RT0 = t0;
  const RT1 = t0 + tRib;
  // les profils de nervure ont leur nu (δ=0) côté vaisseau : l'extrados reçoit la voûtaine
  rib.forEach((element, i) => {
    if (ribSkip && ribSkip[i]) {
      return;
    }

    runRib(
      element.c.x,
      element.c.z,
      element.ux,
      element.uz,
      (f) => {
        const p = element.cv(f);
        return [p[0], element.y0 + p[1]];
      },
      (f) => {
        const p = element.cv(f);
        return [p[2], p[3]];
      },
      element.len,
      rp,
      RT0,
      RT1 - 0.1,
      false,
    );
  });
  half.forEach(([h0, h1, e]) => {
    if (!e.kind || e.skip) {
      return;
    }

    const st = e.kind === 'doubleau' ? dp : e.prof || rp;
    for (const h of [h0, h1]) {
      runRib(
        h.q.x,
        h.q.z,
        h.ux,
        h.uz,
        (f) => {
          const l = f * h.len;
          if (l < h.st) {
            return [0, h.y0 + l];
          }

          const p = h.cv((l - h.st) / h.cv.len);
          return [p[0], h.y0 + h.st + p[1]];
        },
        h.T,
        h.len,
        st,
        RT0,
        RT1 - 0.15,
        true,
      );
    }
  });
  // clef
  b.f = save;
  const G0 = b.f;
  b.stone(RT1, MAT.MOULD, [key.x, key.y, key.z]);
  const kr = keyR;
  const K = [key.x, key.z];
  b.f = { ...F };
  const kb = (r, y, ny) => {};
  b.lathe(
    key.x,
    key.z,
    [
      strip([
        [0.001, key.y - 0.3], [kr * 0.55, key.y - 0.29], [kr * 0.8, key.y - 0.22],
        [kr, key.y - 0.1], [kr, key.y + 0.12], [0.001, key.y + 0.13],
      ]).map((p) => [p[0], p[1], p[2], p[3]]),
    ],
    {
      n: 14,
      g: 1,
      lobe: (an, v, p) => (p[1] < key.y - 0.15 ? 0.05 * kr * cos(an * 8) * (p[0] / kr) : 0),
    },
  );
  // voûtains : bandes de pierres maigres tendues de la rive à l'ogive
  const W0 = RT1 + 0.3;
  const W1 = RT1 + tWeb;
  let cell = 0;
  const cells = nombre * 2;
  const offR = 0.3; // la voûtaine repose sur le dos des nervures
  for (let i = 0; i < nombre; i++) {
    if (!edges[i].skip) {
      for (let sd = 0; sd < 2; sd++) {
        const h = half[i][sd];
        const r = rib[(i + sd) % nombre];
        const Lm = (h.len + r.len) / 2;
        const m = max(4, Math.round(Lm / course));
        const dir = (q, u) => {
          const t = q.T
            ? q.T(u)
            : (() => {
                const p = q.cv(u);
                return [p[2], p[3]];
              })();
          const k = 1 - smoothS(0.72, 1, u);
          let w = offR * smoothS(0, 0.1, u);
          let h_ = -t[1] * k;
          let v_ = lerp(1, t[0], k);
          const distance = hypot(h_, v_) || 1;
          const point = q.c || q.q;
          const p = q.P(u);
          if (h_ < 0) {
            w = min(w, (0.92 * hypot(p[0] - point.x, p[2] - point.z) * distance) / -h_);
          } // tant que la nervure monte droit, le voûtain s'attache à son flanc : reculé d'autant, il passerait derrière la pile et se retournerait

          h_ *= w / distance;
          v_ *= w / distance;
          return [h_ * q.ux, v_, h_ * q.uz];
        };

        const liste = [0, 0.25, 0.5, 0.75, 1];
        const bow = (v) => {
          const x = v * 4;
          const i = min(3, x | 0);
          const g = (q) => 4 * q * (1 - q);
          return lerp(g(liste[i]), g(liste[i + 1]), x - i);
        };

        const S = (u, v) => {
          const A = h.P(u);
          const B = r.P(u);
          const oa = dir(h, u);
          const ob = dir(r, u);
          const e = bow(v) * camber * min(1, u * 3) + dome * v * sin(u * PI * 0.5);
          return [
            lerp(A[0] + oa[0], B[0] + ob[0], v), lerp(A[1] + oa[1], B[1] + ob[1], v) + e,
            lerp(A[2] + oa[2], B[2] + ob[2], v),
          ];
        };

        const yi = ys + 0.35 * (key.y - ys);
        const nrm0 = (u, v) => {
          const e = 0.012;
          const a = S(clamp(u - e), v);
          const c = S(clamp(u + e), v);
          const d = S(u, clamp(v - e));
          const g = S(u, clamp(v + e));
          const ax = c[0] - a[0];
          const ay = c[1] - a[1];
          const az = c[2] - a[2];
          const bx = g[0] - d[0];
          const by = g[1] - d[1];
          const bz = g[2] - d[2];
          let nx = ay * bz - az * by;
          let ny = az * bx - ax * bz;
          let nz = ax * by - ay * bx;
          const distance = hypot(nx, ny, nz);
          if (distance < 1e-9) {
            return [0, -1, 0];
          }

          return [nx / distance, ny / distance, nz / distance];
        };

        // le côté du vaisseau se décide une fois par voûtain, en son milieu : près des nervures le
        // test serait ambigu
        const nm = nrm0(0.62, 0.5);
        const qm = S(0.62, 0.5);
        const sens =
          nm[0] * (key.x - qm[0]) + nm[1] * (yi - qm[1]) + nm[2] * (key.z - qm[2]) < 0 ? -1 : 1;
        const nrm = (u, v) => {
          const n = nrm0(max(u, 0.6 / m), v); // à la naissance la voûtaine finit en pointe
          return [n[0] * sens, n[1] * sens, n[2] * sens];
        };

        // tout en bas, deux voûtains voisins se touchent presque : le dos de l'un s'arrête au
        // milieu de la nervure (ou de l'arc), sans traverser la face de l'autre
        const PL = [
          [r.c, r.ux, r.uz, 0.03],
          ...(edges[i].kind === 'doubleau' ? [[h.q, h.ux, h.uz, 0.09]] : []),
        ].map(([point, x, z, e]) => {
          const cote = (qm[0] - point.x) * -z + (qm[2] - point.z) * x < 0 ? -1 : 1;
          return { c: point, x: -z * cote, z: x * cote, e };
        });
        const mince = (p, d, ez) => {
          for (const q of PL) {
            const c = d[0] * q.x + d[2] * q.z;
            if (c > 0.5) {
              ez = min(
                ez,
                max(
                  0.03,
                  (max(0, (p[0] - q.c.x) * q.x + (p[2] - q.c.z) * q.z) +
                    lerp(0.2, q.e, smoothS(0.5, 0.68, c))) /
                    c,
                ),
              );
            }
          }

          return ez;
        };

        for (let k = 0; k < m; k++) {
          const u0 = k / m;
          const u1 = (k + 1) / m;
          const um = (u0 + u1) / 2;
          const a0 = S(um, 0);
          const a1 = S(um, 1);
          const distance = hypot(a1[0] - a0[0], a1[1] - a0[1], a1[2] - a0[2]);
          if (distance < 0.05) {
            continue;
          }

          const q = max(1, Math.round(distance / long));
          const hh = Lm / m;
          for (let j = 0; j < q; j++) {
            let v0 = (j + (j ? (k & 1 ? 0.25 : -0.2) : 0)) / q;
            let v1 = j === q - 1 ? 1 : (j + 1 + (k & 1 ? 0.25 : -0.2)) / q;
            b.stone(
              lerp(W0, W1, (k + ((j + cell / cells) / q) * 0.9) / m),
              webMat,
              j ? null : [a0[0], a0[1], a0[2]],
            );
            const w = distance / q;
            const vs = [v0, ...liste.filter((x) => x > v0 + 0.02 && x < v1 - 0.02), v1];
            const moy = [0, 0, 0];
            const liste2 = [];
            let vrille = false;
            if (b.sid) {
              for (let i = 0; i < vs.length - 1; i++) {
                const [A, B, C, dims] = [
                  S(u0, vs[i]), S(u0, vs[i + 1]), S(u1, vs[i + 1]), S(u1, vs[i]),
                ];
                const p = C.map((x, rang) => x - A[rang]);
                const r = dims.map((x, rang) => (x - B[rang]) * -sens);
                const n = [
                  p[1] * r[2] - p[2] * r[1], p[2] * r[0] - p[0] * r[2], p[0] * r[1] - p[1] * r[0],
                ];
                liste2.push(n);
                n.forEach((x, rang) => (moy[rang] += x));
              }

              {
                const l = hypot(...moy);
                vrille = vs.some((v) =>
                  [u0, u1].some((u) => {
                    const q = nrm(u, v);
                    return q[0] * moy[0] + q[1] * moy[1] + q[2] * moy[2] < 0.8 * l;
                  }),
                );
              }

              b.lie =
                k < m / 2 &&
                (hypot(a1[0] - a0[0], a1[2] - a0[2]) < 0.6 ||
                  liste2.some(
                    (n) =>
                      n[0] * moy[0] + n[1] * moy[1] + n[2] * moy[2] <
                      0.3 * hypot(...n) * hypot(...moy),
                  ))
                  ? 2
                  : 0;
            } /* à la naissance, où le voûtain n’est encore qu’une lame, voûtain et nervure sont d'un seul bloc : le tas-de-charge */

            for (let z0 = 0; z0 < vs.length - 1; z0++) {
              const va = vs[z0];
              const vb = vs[z0 + 1];
              const ea = ((va - v0) / (v1 - v0)) * w;
              const eb = ((vb - v0) / (v1 - v0)) * w;
              const P = Mason.large([S(u0, va), S(u0, vb), S(u1, vb), S(u1, va)]);
              const N = [nrm(u0, va), nrm(u0, vb), nrm(u1, vb), nrm(u1, va)];
              const ep3 = N.map((q) => {
                const l = hypot(...moy);
                return vrille ? moy.map((x) => x / l) : q;
              }); // là où le voûtain se vrille, toute l'épaisseur du moellon va du même côté
              const E = [
                [ea, 0, w - ea, hh], [eb, 0, w - eb, hh], [eb, hh, w - eb, 0], [ea, hh, w - ea, 0],
              ];
              const ep = (u, v) =>
                thick * min(1, (b.sid ? 0.12 : 0.04) + u * 7) * min(1, 0.5 + 4 * min(v, 1 - v));
              const ez = [ep(u0, va), ep(u0, vb), ep(u1, vb), ep(u1, va)].map((e, i) =>
                mince(P[i], ep3[i], e),
              ); // le dos s'amincit à la naissance, noyée dans la pile, et sur les nervures, qu'un voûtain raide déborderait
              moellon(
                b,
                P,
                N,
                ep3,
                E,
                ez,
                sens < 0,
                b.sid ? [1, z0 === vs.length - 2, 1, !z0] : [0, 0, 1, 0],
              );
            }

            b.vol += w * hh * thick;
          }
        }

        cell++;
        b.lie = 0;
      }
    }
  }

  b.f = save;
  b.t = max(b.t, W1);
  return { rib, half, ribEnd: RT1 };
}
