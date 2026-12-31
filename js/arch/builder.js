// Le maçon : l'outil qui fabrique toutes les formes de pierre (blocs, prismes, voussoirs, moulures)
// et les réunit en un seul modèle.

import * as THREE from 'three';
import { rng, clamp, lerp, hash2 } from '../core/util.js';
import { bouts, ferme, grain } from './pleines.js';

// ─────────────────────────────────────────────────────────────────────────────
//  Le maçon : fabrique des géométries faites de pierres individuelles.
// Chaque sommet sait à quel moment du chantier sa pierre est posée (aOrder), à quelle distance il
// se trouve des quatre
// joints (aEdge, en mètres) et quelle est la matière (aInfo). Les triangles sont rangés en trois
// groupes :
// 0 = parements visibles, 1 = mouluration fine, 2 = faces cachées une fois l'ouvrage fini (vues
// pendant le chantier).
// Un quatrième groupe reprend les moulures en facettes larges, sur les mêmes sommets : c'est la
// silhouette vue de loin.
// ─────────────────────────────────────────────────────────────────────────────
const { max, min } = Math;
export const MAT = {
  ASHLAR: 0,
  MOULD: 1,
  RUBBLE: 2,
  PAVE: 3,
  PLASTER: 4,
  FOUND: 5,
  PAINT: 6,
  SCULPT: 7,
};
const EM = 4; // portée maximale (m) des distances aux joints
const J = 0.0012; // recouvrement des faces voisines (m)
/** Angle balayé par une bande de profil, d'après ses normales. */
const tour = (liste) => {
  let a = 0;
  for (let j = 1; j < liste.length; j++) {
    a += Math.acos(max(-1, min(1, liste[j][2] * liste[j - 1][2] + liste[j][3] * liste[j - 1][3])));
  }

  return a;
};

class Buf {
  constructor(T, n) {
    this.T = T;
    this.a = new T(n);
    this.n = 0;
  }

  need(k) {
    if (this.n + k > this.a.length) {
      const b = new this.T(Math.max(this.a.length * 2, this.n + k));
      b.set(this.a);
      this.a = b;
    }
  }

  trim() {
    return this.a.slice(0, this.n);
  }
}

/**
 * Repère de mur : origine, direction s (horizontale) ; d = s × y est la normale du parement avant.
 */
export const frame = (ox, oz, ang = 0, oy = 0) => ({
  ox,
  oy,
  oz,
  sx: Math.cos(ang),
  sz: -Math.sin(ang),
  dx: Math.sin(ang),
  dz: Math.cos(ang),
});
export const frameAB = (ax, az, bx, bz) => frame(ax, az, Math.atan2(-(bz - az), bx - ax));

export class Mason {
  constructor(seed = 1) {
    this.r = rng(seed);
    this.pos = new Buf(Float32Array, 6e4);
    this.nor = new Buf(Int8Array, 8e4);
    this.edg = new Buf(Uint16Array, 8e4);
    this.ord = new Buf(Float32Array, 2e4);
    this.inf = new Buf(Uint8Array, 8e4);
    this.idx = [
      new Buf(Uint32Array, 6e4),
      new Buf(Uint32Array, 6e4),
      new Buf(Uint32Array, 6e4),
      new Buf(Uint32Array, 2e4),
      new Buf(Uint32Array, 3e3),
    ];
    this.nv = 0;
    this.t = 0;
    this.tmax = 0;
    this.o = 0;
    this.rn = 0;
    this.mat = 0;
    this.ao = 255;
    this.tint = 0;
    this.fin = 0; // 1 : petite pièce, vue de tout près
    this.log = [];
    this.f = frame(0, 0, 0);
    this.stones = 0;
    this.vol = 0;
    this.panes = [];
    this.forms = [];
    this.sid = Mason.suivi ? [] : null;
    this.loc = this.sid && [];
    this.lie = 0; // 1 : ce relief est taillé dans la pierre d'à côté, il vient avec elle
    this.hote = null; // laquelle, quand on le sait
    this.apres = [];
  }

  /**
   * Vrai : on retient la pierre de chaque sommet (sid) et l'encombrement de chaque pierre dans son
   * propre repère (loc), pour poser le mur pierre par pierre (pierres.js).
   */
  static suivi = false;
  /**
   * Note l'emplacement d'une verrière : A = tracé de la baie, d = plan du vitrage dans le repère
   * courant.
   */
  /**
   * Vitrail. ext : feuillure opaque prise dans la maçonnerie, plus large que la réservation du mur.
   */
  pane(A, d, kind = 'lancette', y0 = A.y0 + 0.3, ext = 0.33) {
    this.panes.push({ A, d, kind, y0, ext, f: { ...this.f } });
  }

  /** Commence une pierre posée à l'instant t. (x,y,z) sert au suivi des poseurs. */
  stone(tmax, mat = this.mat, log = null) {
    this.o = tmax;
    this.mat = mat;
    this.rn = (this.r() * 255) | 0;
    if (tmax > this.tmax) {
      this.tmax = tmax;
    }

    this.stones++;
    if (log) {
      const f = this.f;
      this.log.push(
        tmax,
        f.ox + f.sx * log[0] + f.dx * log[2],
        log[1] + f.oy,
        f.oz + f.sz * log[0] + f.dz * log[2],
      );
    }
  }

  v(s, y, d, ns, ny, nd, e0, e1, e2, e3) {
    const f = this.f;
    const pos = this.pos;
    const nor = this.nor;
    const edg = this.edg;
    const i = this.inf;
    if (this.sid) {
      this.note(s, y, d);
    }

    pos.need(3);
    nor.need(4);
    edg.need(4);
    i.need(4);
    this.ord.need(1);
    pos.a[pos.n++] = f.ox + f.sx * s + f.dx * d;
    pos.a[pos.n++] = f.oy + y;
    pos.a[pos.n++] = f.oz + f.sz * s + f.dz * d;
    const L = 127 / (Math.hypot(ns, ny, nd) || 1);
    nor.a[nor.n++] = (f.sx * ns + f.dx * nd) * L;
    nor.a[nor.n++] = ny * L;
    nor.a[nor.n++] = (f.sz * ns + f.dz * nd) * L;
    nor.a[nor.n++] = this.fin ? 127 : 0;
    const k = 65535 / EM;
    edg.a[edg.n++] = Math.min(65535, Math.max(0, e0 * k));
    edg.a[edg.n++] = Math.min(65535, Math.max(0, e1 * k));
    edg.a[edg.n++] = Math.min(65535, Math.max(0, e2 * k));
    edg.a[edg.n++] = Math.min(65535, Math.max(0, e3 * k));
    this.ord.a[this.ord.n++] = this.o;
    i.a[i.n++] = this.rn;
    i.a[i.n++] = this.mat;
    i.a[i.n++] = this.ao;
    i.a[i.n++] = this.tint;
    return this.nv++;
  }

  note(s, y, d) {
    const k = this.stones - 1;
    this.sid.push(k);
    const q = (this.loc[k] ||= {
      s0: s,
      s1: s,
      y0: y,
      y1: y,
      d0: d,
      d1: d,
      f: { ...this.f },
      m: this.mat,
      t: this.o,
      lie: this.lie,
      hote: this.hote,
    });
    if (s < q.s0) {
      q.s0 = s;
    }

    if (s > q.s1) {
      q.s1 = s;
    }

    if (y < q.y0) {
      q.y0 = y;
    }

    if (y > q.y1) {
      q.y1 = y;
    }

    if (d < q.d0) {
      q.d0 = d;
    }

    if (d > q.d1) {
      q.d1 = d;
    }
  }

  /** Oriente automatiquement le triangle selon la normale du premier sommet. */
  tri(a, b, c, g = 0) {
    const p = this.pos.a;
    const n = this.nor.a;
    const A = a * 3;
    const B = b * 3;
    const C = c * 3;
    const ux = p[B] - p[A];
    const uy = p[B + 1] - p[A + 1];
    const uz = p[B + 2] - p[A + 2];
    const vx = p[C] - p[A];
    const vy = p[C + 1] - p[A + 1];
    const vz = p[C + 2] - p[A + 2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    if (nx * nx + ny * ny + nz * nz < 1e-14) {
      return;
    }

    const q = n[a * 4] + n[b * 4] + n[c * 4];
    const q1 = n[a * 4 + 1] + n[b * 4 + 1] + n[c * 4 + 1];
    const q2 = n[a * 4 + 2] + n[b * 4 + 2] + n[c * 4 + 2];
    const I = this.idx[g];
    I.need(3);
    if (nx * q + ny * q1 + nz * q2 >= 0) {
      I.a[I.n++] = a;
      I.a[I.n++] = b;
      I.a[I.n++] = c;
    } else {
      I.a[I.n++] = a;
      I.a[I.n++] = c;
      I.a[I.n++] = b;
    }
  }

  quadI(a, b, c, d, g = 0) {
    this.tri(a, b, c, g);
    this.tri(a, c, d, g);
  }

  /**
   * Même chose, orienté par la normale du sommet r : sur une corde de plus d'un demi-tour, celles
   * des bouts tromperaient.
   */
  quadR(a, b, c, d, g, r) {
    if (g === 3 && this.cadre) {
      this.quadR(a, b, c, d, 4, r);
    }

    const p = this.pos.a;
    const n = this.nor.a;
    const I = this.idx[g];
    for (const [u, v, w] of [[a, b, c], [a, c, d]]) {
      const U = u * 3;
      const V = v * 3;
      const W = w * 3;
      const ax = p[V] - p[U];
      const ay = p[V + 1] - p[U + 1];
      const az = p[V + 2] - p[U + 2];
      const bx = p[W] - p[U];
      const by = p[W + 1] - p[U + 1];
      const bz = p[W + 2] - p[U + 2];
      const x = ay * bz - az * by;
      const y = az * bx - ax * bz;
      const z = ax * by - ay * bx;
      if (x * x + y * y + z * z < 1e-14) {
        continue;
      }

      const o = x * n[r * 4] + y * n[r * 4 + 1] + z * n[r * 4 + 2] >= 0;
      I.need(3);
      I.a[I.n++] = u;
      I.a[I.n++] = o ? v : w;
      I.a[I.n++] = o ? w : v;
    }
  }

  /**
   * Quadrilatère plan : p0 bas-gauche, p1 bas-droite, p2 haut-droite, p3 haut-gauche (coordonnées
   * s,y,d).
   */
  quad(s0, y0, d0, s1, y1, d1, s2, y2, d2, s3, y3, d3, ns, ny, nd, g = 0, noEdge = false) {
    const distance = Math.hypot(s1 - s0, y1 - y0, d1 - d0);
    const w1 = Math.hypot(s2 - s3, y2 - y3, d2 - d3);
    const h0 = Math.hypot(s3 - s0, y3 - y0, d3 - d0);
    const h1 = Math.hypot(s2 - s1, y2 - y1, d2 - d1);
    const q = noEdge ? 1 : 0;
    // chaque face déborde d'un millimètre sur ses voisines : sans cela, les joints décalés laissent
    // passer des pixels de lumière
    {
      const U = J / (distance || 1e9);
      const V = J / (w1 || 1e9);
      const P = J / (h0 || 1e9);
      const Q = J / (h1 || 1e9);
      const a = s1 - s0;
      const b = y1 - y0;
      const c = d1 - d0;
      const a2 = s2 - s3;
      const b2 = y2 - y3;
      const c2 = d2 - d3;
      const l = s3 - s0;
      const m = y3 - y0;
      const n = d3 - d0;
      const l2 = s2 - s1;
      const m2 = y2 - y1;
      const n2 = d2 - d1;
      s0 -= a * U + l * P;
      y0 -= b * U + m * P;
      d0 -= c * U + n * P;
      s1 += a * U - l2 * Q;
      y1 += b * U - m2 * Q;
      d1 += c * U - n2 * Q;
      s2 += a2 * V + l2 * Q;
      y2 += b2 * V + m2 * Q;
      d2 += c2 * V + n2 * Q;
      s3 += l * P - a2 * V;
      y3 += m * P - b2 * V;
      d3 += n * P - c2 * V;
    }

    const a = this.v(s0, y0, d0, ns, ny, nd, q, q, distance + q, h0 + q);
    const b = this.v(s1, y1, d1, ns, ny, nd, distance + q, q, q, h1 + q);
    const c = this.v(s2, y2, d2, ns, ny, nd, w1 + q, h1 + q, q, q);
    const e = this.v(s3, y3, d3, ns, ny, nd, q, h0 + q, w1 + q, q);
    this.quadI(a, b, c, e, g);
    if (g === 1 && distance * h0 > 0.1) {
      this.quadI(a, b, c, e, 3);
    }
  }

  /**
   * Quatre points gauches agrandis d'un millimètre vers l'extérieur, pour les pierres posées à la
   * main.
   */
  static large(P) {
    const m = (a, b) => {
      const l = J / (Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1e9);
      return [(b[0] - a[0]) * l, (b[1] - a[1]) * l, (b[2] - a[2]) * l];
    };

    const [liste, b, c, d] = P;
    const u = m(liste, b);
    const v = m(d, c);
    const p = m(liste, d);
    const q = m(b, c);
    return [
      liste.map((x, i) => x - u[i] - p[i]),
      b.map((x, i) => x + u[i] - q[i]),
      c.map((x, i) => x + v[i] + q[i]),
      d.map((x, i) => x - v[i] + p[i]),
    ];
  }

  /**
   * Bloc à six faces dans le repère courant. faces : 6 groupes (gauche, droite, bas, haut, arrière,
   * avant), -1 = absente.
   */
  box(s0, s1, y0, y1, d0, d1, fc = [0, 0, 2, 0, 0, 0]) {
    const fin = this.fin;
    if (fin) {
      const [, m] = [Math.abs(s1 - s0), Math.abs(y1 - y0), Math.abs(d1 - d0)].sort(
        (premier, second) => premier - second,
      );
      if (m > 0.16) {
        this.fin = 0;
      }
    }

    if (fc[5] >= 0) {
      this.quad(s0, y0, d1, s1, y0, d1, s1, y1, d1, s0, y1, d1, 0, 0, 1, fc[5]);
    }

    if (fc[4] >= 0) {
      this.quad(s1, y0, d0, s0, y0, d0, s0, y1, d0, s1, y1, d0, 0, 0, -1, fc[4]);
    }

    if (fc[3] >= 0) {
      this.quad(s0, y1, d1, s1, y1, d1, s1, y1, d0, s0, y1, d0, 0, 1, 0, fc[3]);
    }

    if (fc[2] >= 0) {
      this.quad(s0, y0, d0, s1, y0, d0, s1, y0, d1, s0, y0, d1, 0, -1, 0, fc[2]);
    }

    if (fc[0] >= 0) {
      this.quad(s0, y0, d0, s0, y0, d1, s0, y1, d1, s0, y1, d0, -1, 0, 0, fc[0]);
    }

    if (fc[1] >= 0) {
      this.quad(s1, y0, d1, s1, y0, d0, s1, y1, d0, s1, y1, d1, 1, 0, 0, fc[1]);
    }

    this.fin = fin;
    this.vol += Math.abs((s1 - s0) * (y1 - y0) * (d1 - d0));
  }

  // ── Assises ────────────────────────────────────────────────────────────────
  /**
   * Hauteurs d'assise légèrement irrégulières, identiques d'une travée à l'autre pour une même
   * graine.
   */
  courses(y0, y1, ch = 0.36, seed = 7) {
    const nombre = Math.max(1, Math.round((y1 - y0) / ch));
    const liste = [];
    let s = 0;
    for (let i = 0; i < nombre; i++) {
      const k = 0.84 + 0.32 * hash2(i, seed);
      liste.push(k);
      s += k;
    }

    const out = [y0];
    let y = y0;
    for (let i = 0; i < nombre; i++) {
      y += (liste[i] / s) * (y1 - y0);
      out.push(y);
    }

    out[nombre] = y1;
    return out;
  }

  /**
   * Mur en trois épaisseurs, appareillé assise par assise, percé d'ouvertures.
   * op : { half(y) -> demi-largeur à la hauteur y (0 hors de la baie), s, y0, y1, vis } ; vis : groupe des tableaux de la baie quand aucune moulure ne les couvre
   */
  wall({
    s0,
    s1,
    y0,
    y1,
    d0,
    d1,
    ops = [],
    ch = 0.36,
    sl = 0.8,
    t0 = this.t,
    t1 = this.t + 1,
    front = 0,
    back = 0,
    left = -1,
    right = -1,
    top = -1,
    bottom = -1,
    mat = MAT.ASHLAR,
    leaf = 0.3,
    cs = 7,
    joint = 0,
    batter = 0,
    coreMat = MAT.RUBBLE,
    clip = null,
    parpaing = false,
  }) {
    const liste = this.courses(y0, y1, ch, cs);
    const nombre = liste.length - 1;
    const cale = new Set();
    for (const o of ops) {
      for (const y of [o.y0, o.y1]) {
        if (y > y0 + 0.1 && y < y1 - 0.1 && nombre > 1) {
          let k = 0;
          for (let i = 1; i < nombre; i++) {
            if (!cale.has(i) && (!k || Math.abs(liste[i] - y) < Math.abs(liste[k] - y))) {
              k = i;
            }
          }

          if (
            k &&
            Math.abs(liste[k] - y) < ch * 0.62 &&
            y > liste[k - 1] + 0.1 &&
            y < liste[k + 1] - 0.1
          ) {
            liste[k] = y;
            cale.add(k);
          }
        }
      }
    }

    const T = d1 - d0;
    const dt = (t1 - t0) / nombre;
    for (let k = 0; k < nombre; k++) {
      const ya = liste[k];
      const yb = liste[k + 1];
      let segs = [[s0, s0, s1, s1]];
      if (clip) {
        const ha = clip.half(ya);
        const hb = clip.half(yb);
        if (ha < 0.02) {
          continue;
        }

        segs = [
          [max(s0, clip.s - ha), max(s0, clip.s - hb), min(s1, clip.s + ha), min(s1, clip.s + hb)],
        ];
      }

      for (const o of ops) {
        if (yb <= o.y0 + 1e-4 || ya >= o.y1 - 1e-4) {
          continue;
        }

        const ha = ya < o.y0 ? 0 : o.half(ya);
        const hb = yb > o.y1 ? 0 : o.half(yb);
        let ha2 = ha;
        let hb2 = hb;
        if (ya < o.y0) {
          ha2 = o.half(o.y0 + 0.001);
        }

        for (let i = segs.length - 1; i >= 0; i--) {
          const g = segs[i];
          const m = o.s;
          if (m <= Math.min(g[0], g[1]) - 0.001 && m + Math.max(ha2, hb2) <= Math.min(g[0], g[1])) {
            continue;
          }

          if (m >= Math.max(g[2], g[3]) + 0.001 && m - Math.max(ha2, hb2) >= Math.max(g[2], g[3])) {
            continue;
          }

          segs.splice(i, 1);
          const L = [g[0], g[1], Math.min(g[2], m - ha2), Math.min(g[3], m - hb2), g[4], o.vis];
          const R = [Math.max(g[0], m + ha2), Math.max(g[1], m + hb2), g[2], g[3], o.vis, g[5]];
          for (const q of [L, R]) {
            const u = q[2] - q[0];
            const v = q[3] - q[1];
            if (max(u, v) < 0.015) {
              continue;
            }

            if (u < 0) {
              q[0] = q[2] = lerp(q[0], q[1], u / (u - v));
            } else if (v < 0) {
              q[1] = q[3] = lerp(q[1], q[0], v / (v - u));
            }

            segs.push(q);
          }
        }
      }

      const dir = k & 1 ? -1 : 1;
      const W = s1 - s0;
      const tk = t0 + dt * k;
      const isTop = k === nombre - 1;
      const isBot = k === 0;
      for (const g of segs) {
        const lo = (g[0] + g[1]) / 2;
        const hi = (g[2] + g[3]) / 2;
        const lj = this.sid ? max(g[0], g[1]) : lo;
        const hj = this.sid ? min(g[2], g[3]) : hi;
        /* le long d'un arc, un joint ne coupe pas la coupe : les pierres se tiendraient à l'envers */ const thin =
          T < leaf * 2.2 || (parpaing && (!!(k & 1) || hi - lo < 0.75));
        const lf = thin ? T : leaf; // parpaing : un lit sur deux, et les bouts trop courts : chaque pierre traverse le mur et lie les deux parements
        const liste2 = [];
        for (let side = 0; side < (thin ? 1 : 2); side++) {
          const off = (k & 1 ? 0.5 : 0) + side * 0.27 + joint;
          liste2.length = 0;
          let j = Math.floor(lo / sl - off) - 1;
          for (; ; j++) {
            const x = (j + off + (hash2(j * 3 + side, k * 7 + cs) - 0.5) * 0.42) * sl;
            if (x > hj - 0.2) {
              break;
            }

            if (x > lj + 0.2 && (!liste2.length || x - liste2[liste2.length - 1] > 0.22)) {
              liste2.push(x);
            }
          }

          const da = side ? d0 : d1 - lf;
          const db = side ? d0 + lf : d1;
          const gF = side ? 2 : front;
          const gB = thin ? back : side ? back : 2;
          let xa = g[0];
          let xb = g[1];
          for (let i = 0; i <= liste2.length; i++) {
            const e = i === liste2.length;
            const ya2 = e ? g[2] : liste2[i];
            const yb2 = e ? g[3] : liste2[i];
            const mid = (xa + xb + ya2 + yb2) / 4;
            const u = dir > 0 ? (mid - s0) / W : (s1 - mid) / W;
            this.stone(
              tk + dt * clamp(u * 0.82 + side * 0.06 + 0.02, 0, 0.99),
              mat,
              side ? null : [mid, yb, d1],
            );
            const first = i === 0 && g[0] <= s0 + 1e-3;
            const last = e && g[2] >= s1 - 1e-3;
            if (gF >= 0) {
              this.quad(xa, ya, db, ya2, ya, db, yb2, yb, db, xb, yb, db, 0, 0, 1, gF);
            }

            if (gB >= 0) {
              this.quad(ya2, ya, da, xa, ya, da, xb, yb, da, yb2, yb, da, 0, 0, -1, gB);
            }

            this.quad(
              xb,
              yb,
              db,
              yb2,
              yb,
              db,
              yb2,
              yb,
              da,
              xb,
              yb,
              da,
              0,
              1,
              0,
              isTop && top >= 0 ? top : 2,
            );
            if (isBot && bottom >= 0) {
              this.quad(xa, ya, da, ya2, ya, da, ya2, ya, db, xa, ya, db, 0, -1, 0, bottom);
            }

            this.quad(
              xa,
              ya,
              da,
              xa,
              ya,
              db,
              xb,
              yb,
              db,
              xb,
              yb,
              da,
              -1,
              0,
              0,
              first && left >= 0 ? left : i ? 2 : (g[4] ?? 2),
            );
            this.quad(
              ya2,
              ya,
              db,
              ya2,
              ya,
              da,
              yb2,
              yb,
              da,
              yb2,
              yb,
              db,
              1,
              0,
              0,
              last && right >= 0 ? right : e ? (g[5] ?? 2) : 2,
            );
            this.vol += (ya2 - xa) * (yb - ya) * lf;
            xa = ya2;
            xb = yb2;
          }
        }

        if (!thin) {
          // têtes de mur et tableaux nus : une pierre de liaison ferme le blocage
          if ((g[4] ?? 2) < 2) {
            this.stone(tk + dt * 0.5, mat);
            this.quad(
              g[0],
              ya,
              d0 + lf,
              g[0],
              ya,
              d1 - lf,
              g[1],
              yb,
              d1 - lf,
              g[1],
              yb,
              d0 + lf,
              -1,
              0,
              0,
              g[4],
            );
          }

          if ((g[5] ?? 2) < 2) {
            this.stone(tk + dt * 0.5, mat);
            this.quad(
              g[2],
              ya,
              d1 - lf,
              g[2],
              ya,
              d0 + lf,
              g[3],
              yb,
              d0 + lf,
              g[3],
              yb,
              d1 - lf,
              1,
              0,
              0,
              g[5],
            );
          }

          if (left >= 0 && Math.max(g[0], g[1]) <= s0 + 1e-3) {
            this.stone(tk + dt * 0.5, mat);
            this.quad(
              s0,
              ya,
              d0 + lf,
              s0,
              ya,
              d1 - lf,
              s0,
              yb,
              d1 - lf,
              s0,
              yb,
              d0 + lf,
              -1,
              0,
              0,
              left,
            );
          }

          if (right >= 0 && Math.min(g[2], g[3]) >= s1 - 1e-3) {
            this.stone(tk + dt * 0.5, mat);
            this.quad(
              s1,
              ya,
              d1 - lf,
              s1,
              ya,
              d0 + lf,
              s1,
              yb,
              d0 + lf,
              s1,
              yb,
              d1 - lf,
              1,
              0,
              0,
              right,
            );
          }

          if (isBot && bottom >= 0) {
            this.stone(tk, mat);
            this.quad(
              g[0],
              ya,
              d0 + lf,
              g[2],
              ya,
              d0 + lf,
              g[2],
              ya,
              d1 - lf,
              g[0],
              ya,
              d1 - lf,
              0,
              -1,
              0,
              bottom,
              true,
            );
          }

          const m = Math.max(1, Math.round((hi - lo) / 1.3));
          for (let i = 0; i < m; i++) {
            const a = lerp(g[1], g[3], i / m);
            const b = lerp(g[1], g[3], (i + 1) / m);
            const u = dir > 0 ? ((a + b) / 2 - s0) / W : (s1 - (a + b) / 2) / W;
            this.stone(tk + dt * clamp(u * 0.82 + 0.13, 0, 0.99), coreMat);
            const vu = isTop && top >= 0;
            const creux = 0.035 + 0.05 * this.r();
            const y = vu ? yb : yb - creux;
            this.quad(
              a,
              y,
              d1 - lf,
              b,
              y,
              d1 - lf,
              b,
              y,
              d0 + lf,
              a,
              y,
              d0 + lf,
              0,
              1,
              0,
              vu ? top : 2,
              true,
            );
          }
        } // arase visible : le blocage affleure les parements
      }
    }

    this.t = Math.max(this.t, t1);
    return liste;
  }

  /**
   * Massif rectangulaire (contrefort, culée, souche de tour) parementé sur ses quatre faces. sides
   * : groupes [s-, s+, d-, d+].
   */
  block({
    s0,
    s1,
    y0,
    y1,
    d0,
    d1,
    ch = 0.38,
    sl = 0.8,
    t0 = this.t,
    t1 = this.t + 1,
    sides = [0, 0, 0, 0],
    top = 0,
    mat = MAT.ASHLAR,
    cs = 7,
    core = true,
    seule = false,
  }) {
    const liste = this.courses(y0, y1, ch, cs);
    const nombre = liste.length - 1;
    const dt = (t1 - t0) / nombre;
    const W = s1 - s0;
    const dims = d1 - d0;
    const leafOf = (longueur) => (longueur - 0.64 < 0.16 ? longueur / 2 : 0.32);
    const lf = leafOf(dims);
    const ls = leafOf(W);
    const run = (a, b, k, seed) => {
      const L = b - a;
      const js = [a];
      const m = Math.max(1, Math.round(L / sl));
      for (let i = 1; i < m; i++) {
        js.push(
          a +
            (L *
              (i + (k & 1 ? 0.22 : -0.22) * (m > 1 ? 1 : 0) + (hash2(i + seed, k) - 0.5) * 0.2)) /
              m,
        );
      }

      js.push(b);
      return js;
    };

    for (let k = 0; k < nombre; k++) {
      const ya = liste[k];
      const yb = liste[k + 1];
      const tk = t0 + dt * k;
      const isT = k === nombre - 1;
      let compte = 0;
      const st = (s, d) => {
        this.stone(tk + dt * Math.min(0.97, (compte++ % 24) / 24), mat, [s, yb, d]);
      };

      const long = k & 1;
      if (seule) {
        st((s0 + s1) / 2, d0);
        this.box(s0, s1, ya, yb, d0, d1, [
          sides[0],
          sides[1],
          -1,
          isT && top >= 0 ? top : 2,
          sides[2],
          sides[3],
        ]);
        continue;
      } // une seule pierre par lit

      // assises alternées : une fois les grandes faces passent, une fois les petites (besaces)
      const a0 = long ? s0 : s0 + ls;
      const a1 = long ? s1 : s1 - ls;
      const b0 = long ? d0 + lf : d0;
      const b1 = long ? d1 - lf : d1;
      const js = a1 - a0 > 0.02 ? run(a0, a1, k, 1) : [];
      const jd = b1 - b0 > 0.02 ? run(b0, b1, k, 5) : [];
      for (let i = 0; i < js.length - 1; i++) {
        st((js[i] + js[i + 1]) / 2, d1);
        this.box(js[i], js[i + 1], ya, yb, d1 - lf, d1, [
          i === 0 && long ? sides[0] : 2,
          i === js.length - 2 && long ? sides[1] : 2,
          -1,
          isT && top >= 0 ? top : 2,
          2,
          sides[3],
        ]);
        st((js[i] + js[i + 1]) / 2, d0);
        this.box(js[i], js[i + 1], ya, yb, d0, d0 + lf, [
          i === 0 && long ? sides[0] : 2,
          i === js.length - 2 && long ? sides[1] : 2,
          -1,
          isT && top >= 0 ? top : 2,
          sides[2],
          2,
        ]);
      }

      for (let i = 0; i < jd.length - 1; i++) {
        st(s0, (jd[i] + jd[i + 1]) / 2);
        this.box(s0, s0 + ls, ya, yb, jd[i], jd[i + 1], [
          sides[0],
          2,
          -1,
          isT && top >= 0 ? top : 2,
          i === 0 && !long ? sides[2] : 2,
          i === jd.length - 2 && !long ? sides[3] : 2,
        ]);
        st(s1, (jd[i] + jd[i + 1]) / 2);
        this.box(s1 - ls, s1, ya, yb, jd[i], jd[i + 1], [
          2,
          sides[1],
          -1,
          isT && top >= 0 ? top : 2,
          i === 0 && !long ? sides[2] : 2,
          i === jd.length - 2 && !long ? sides[3] : 2,
        ]);
      }

      if (core && W > ls * 2.1 && dims > lf * 2.1) {
        this.stone(tk + dt * 0.98, MAT.RUBBLE);
        const y = yb - (isT ? 0.0 : 0.05);
        this.quad(
          s0 + ls,
          y,
          d1 - lf,
          s1 - ls,
          y,
          d1 - lf,
          s1 - ls,
          y,
          d0 + lf,
          s0 + ls,
          y,
          d0 + lf,
          0,
          1,
          0,
          isT && top >= 0 ? top : 2,
          true,
        );
      }
    }

    this.t = Math.max(this.t, t1);
    return liste;
  }

  /** Glacis (dessus en pente) : prisme entre deux profondeurs. */
  glacis({ s0, s1, y0, y1, d0, d1, over = 0.05, t, ends = 0 }) {
    // haut contre d0, bas vers d1
    const nombre = Math.max(1, Math.round((s1 - s0) / 0.9));
    for (let i = 0; i < nombre; i++) {
      const a = lerp(s0, s1, i / nombre) - (i === 0 ? over : 0);
      const b = lerp(s0, s1, (i + 1) / nombre) + (i === nombre - 1 ? over : 0);
      this.stone(t + i * 0.01, MAT.ASHLAR, [(a + b) / 2, y1, d1]);
      const distance = Math.hypot(y1 - y0, d1 - d0);
      const ny = (d1 - d0) / distance;
      const nd = (y1 - y0) / distance;
      const e = 0.09;
      const dims = d1 + over;
      this.quad(a, y0 + e, dims, b, y0 + e, dims, b, y1 + e, d0, a, y1 + e, d0, 0, ny, nd, 0);
      this.quad(
        a,
        y0 - 0.03,
        dims,
        b,
        y0 - 0.03,
        dims,
        b,
        y0 + e,
        dims,
        a,
        y0 + e,
        dims,
        0,
        0,
        1,
        0,
      );
      this.quad(
        a,
        y0 - 0.03,
        d1 - 0.02,
        b,
        y0 - 0.03,
        d1 - 0.02,
        b,
        y0 - 0.03,
        dims,
        a,
        y0 - 0.03,
        dims,
        0,
        -1,
        0,
        0,
      );
      if (i === 0) {
        const A = this.v(a, y0 - 0.03, d0, -1, 0, 0, 1, 1, 1, 1);
        const B = this.v(a, y0 - 0.03, dims, -1, 0, 0, 1, 1, 1, 1);
        const C = this.v(a, y0 + e, dims, -1, 0, 0, 1, 1, 1, 1);
        const E = this.v(a, y1 + e, d0, -1, 0, 0, 1, 1, 1, 1);
        this.quadI(A, B, C, E, 0);
      }

      if (i === nombre - 1) {
        const A = this.v(b, y0 - 0.03, d0, 1, 0, 0, 1, 1, 1, 1);
        const B = this.v(b, y0 - 0.03, dims, 1, 0, 0, 1, 1, 1, 1);
        const C = this.v(b, y0 + e, dims, 1, 0, 0, 1, 1, 1, 1);
        const E = this.v(b, y1 + e, d0, 1, 0, 0, 1, 1, 1, 1);
        this.quadI(A, B, C, E, 0);
      }
    }
  }

  // ── Moulures balayées le long d'un tracé ───────────────────────────────────
  /**
   * Pierre moulurée : le profil (liste de bandes lisses [ [δ,z,nδ,nz], ... ]) suit les sections pos(q,δ) -> [s,y,ns,ny].
   * L = longueur développée entre q0 et q1 (pour les joints).
   */
  /**
   * deb : débord de la silhouette simplifiée sous la maçonnerie voisine ; ses cordes plus longues
   * laisseraient sinon passer le jour.
   */
  sweep(
    posF,
    q0,
    q1,
    segs,
    strips,
    longueur,
    { g = 1, dOff = 0, cap0 = false, cap1 = false, deb = 0 } = {},
  ) {
    this.cadre = strips.cadre;
    const fin = strips[strips.length - 1];
    const x0 = strips[0][0][0];
    const x1 = fin[fin.length - 1][0];
    const bord = (p) => deb > 0 && (Math.abs(p[0] - x0) < 1e-4 || Math.abs(p[0] - x1) < 1e-4);
    let acc = 0;
    let av = null;
    const pend = [];
    for (const liste of strips) {
      const nombre = liste.length;
      const base = [];
      let w = 0;
      for (let i = 0; i <= segs; i++) {
        const q =
          q0 +
          (q1 - q0) * (i / segs + ((i === 0 ? -1 : i === segs ? 1 : 0) * J) / max(longueur, 0.02));
        const e = (longueur * i) / segs;
        w = acc;
        for (let j = 0; j < nombre; j++) {
          const p = liste[j];
          if (j) {
            w += Math.hypot(p[0] - liste[j - 1][0], p[1] - liste[j - 1][1]);
          }

          const P = posF(q, p[0]);
          base.push(
            this.v(
              P[0],
              P[1],
              p[1] + dOff,
              P[2] * p[2],
              P[3] * p[2],
              p[3],
              e,
              w + 0.5,
              longueur - e,
              1.2,
            ),
          );
        }
      }

      for (let i = 0; i < segs; i++) {
        for (let j = 0; j < nombre - 1; j++) {
          this.quadI(
            base[i * nombre + j],
            base[i * nombre + j + 1],
            base[(i + 1) * nombre + j + 1],
            base[(i + 1) * nombre + j],
            g,
          );
        }
      }

      acc = w;
      if (g === 1) {
        // silhouette simplifiée : une corde par moulure, dégagements compris
        const shut =
          nombre > 5 &&
          Math.hypot(liste[0][0] - liste[nombre - 1][0], liste[0][1] - liste[nombre - 1][1]) < 1e-3;
        const e = shut
          ? (nombre - 1) >> 2
          : nombre > 3 && tour(liste) > 2.6
            ? nombre >> 1
            : nombre - 1;
        const B = segs * nombre; // plus d'un quart de tour bien passé : deux cordes
        if (deb && !shut) {
          for (const j of [0, nombre - 1]) {
            const p = liste[j];
            if (!bord(p)) {
              continue;
            }

            for (const i of [0, segs]) {
              const P = posF(
                q0 + (q1 - q0) * (i / segs + ((i ? 1 : -1) * J) / max(longueur, 0.02)),
                p[0] + deb,
              );
              base[i * nombre + j] = this.v(
                P[0],
                P[1],
                p[1] + dOff,
                P[2] * p[2],
                P[3] * p[2],
                p[3],
                i ? longueur : 0,
                0.5,
                i ? 0 : longueur,
                1.2,
              );
            }
          }
        }

        if (liste.q === 1) {
          av = [base[0], base[B]];
          continue;
        }

        if (liste.q === -1 && pend.length) {
          const c = pend[pend.length - 1];
          c[1] = base[nombre - 1];
          c[2] = base[B + nombre - 1];
          continue;
        }

        for (let j = 0; j < nombre - 1; j += e) {
          const k = min(j + e, nombre - 1);
          pend.push([base[j], base[k], base[B + k], base[B + j], base[(j + k) >> 1]]);
          if (av) {
            const c = pend[pend.length - 1];
            c[0] = av[0];
            c[3] = av[1];
            av = null;
          }
        }
      }
    }

    for (const c of pend) {
      this.quadR(c[0], c[1], c[2], c[3], 3, c[4]);
    }

    if (this.sid) {
      bouts(this, posF, q0, q1, strips, dOff);
      return;
    }

    for (const [on, q, sgn] of [[cap0, q0, -1], [cap1, q1, 1]]) {
      if (on !== false) {
        // face de joint, visible tant que la pierre suivante manque
        const P0 = posF(q, 0);
        const P1 = posF(q + 1e-3 * (q1 > q0 ? 1 : -1), 0);
        let ts = (P1[0] - P0[0]) * sgn;
        let ty = (P1[1] - P0[1]) * sgn;
        const liste = [];
        let ms = 0;
        let my = 0;
        let md = 0;
        let compte = 0;
        for (const strip of strips) {
          for (const p of strip) {
            const P = posF(q, p[0]);
            liste.push([P[0], P[1], p[1] + dOff]);
            ms += P[0];
            my += P[1];
            md += p[1] + dOff;
            compte++;
          }
        }

        const o = this.v(ms / compte, my / compte, md / compte, ts, ty, 0, 1, 1, 1, 1);
        let pr = null;
        let fi = null;
        for (const p of liste) {
          const i = this.v(p[0], p[1], p[2], ts, ty, 0, 1, 1, 1, 1);
          if (pr !== null) {
            this.tri(o, pr, i, on === true ? 2 : on);
          } else {
            fi = i;
          }

          pr = i;
        }

        this.tri(o, pr, fi, on === true ? 2 : on);
      }
    }
  }

  /** Colonne ou tambour. a0,a1 : secteur (radians, 0 = +s, sens vers +d). */
  drum(
    cs,
    cd,
    r,
    y0,
    y1,
    {
      a0 = 0,
      a1 = Math.PI * 2,
      n = 16,
      parts = 1,
      g = 0,
      top = -1,
      shift = 0,
      r1 = r,
      t,
      dt = 0,
      mat = MAT.ASHLAR,
      log = true,
    } = {},
  ) {
    for (let p = 0; p < parts; p++) {
      const b0 = a0 + ((a1 - a0) * p) / parts + shift;
      const b1 = a0 + ((a1 - a0) * (p + 1)) / parts + shift;
      const m = Math.max(1, Math.round(n / parts));
      const L = r * Math.abs(b1 - b0);
      const full = parts === 1 && Math.abs(a1 - a0) > 6.28;
      this.stone(
        t + (dt * p) / parts,
        mat,
        log ? [cs + Math.cos((b0 + b1) / 2) * r, y1, cd + Math.sin((b0 + b1) / 2) * r] : null,
      );
      let pa = -1;
      let pb = -1;
      let ma = -1;
      let mb = -1;
      const h = y1 - y0;
      const e = full ? 1 : 0;
      const sl = (r - r1) / h;
      const c = this.v(cs, y1, cd, 0, 1, 0, 1, 1, 1, 1);
      let pc = -1;
      for (let i = 0; i <= m; i++) {
        const an = b0 + ((b1 - b0) * i) / m + ((i === 0 ? -1 : i === m ? 1 : 0) * J) / r;
        const x = Math.cos(an);
        const z = Math.sin(an);
        const l = (L * i) / m;
        const a = this.v(cs + x * r, y0 - J, cd + z * r, x, sl, z, l + e, 0, L - l + e, h);
        const b = this.v(cs + x * r1, y1 + J, cd + z * r1, x, sl, z, l + e, h, L - l + e, 0);
        if (i) {
          this.quadI(pa, a, b, pb, g);
        }

        if (g === 1 && (i % 2 === 0 || i === m)) {
          if (i) {
            this.quadI(ma, a, b, mb, 3);
          }

          ma = a;
          mb = b;
        }

        pa = a;
        pb = b;
        const tt = this.v(cs + x * r1, y1, cd + z * r1, 0, 1, 0, 1, 1, 1, 1);
        if (i) {
          this.tri(c, pc, tt, top >= 0 ? top : 2);
        }

        pc = tt;
      }

      this.vol += (h * r * r * Math.abs(b1 - b0)) / 2;
    }
  }

  /** Surface de révolution : prof = bandes lisses de [r,y,nr,ny] ; lobe(φ,k) module le rayon. */
  lathe(
    cs,
    cd,
    strips,
    { a0 = 0, a1 = Math.PI * 2, n: nombre2 = 16, g = 1, lobe = null, sq = 0 } = {},
  ) {
    for (const liste of strips) {
      const nombre = liste.length;
      const base = [];
      const rf = this.fin ? Math.max(...liste.map((p) => p[0])) : 0; // petite pièce : montants et douelles restent droits
      for (let i = 0; i <= nombre2; i++) {
        const an = a0 + ((a1 - a0) * i) / nombre2;
        const x = Math.cos(an);
        const z = Math.sin(an);
        let w = 0;
        for (let j = 0; j < nombre; j++) {
          const p = liste[j];
          if (j) {
            w += Math.hypot(p[0] - liste[j - 1][0], p[1] - liste[j - 1][1]);
          }

          let r = p[0];
          if (lobe) {
            r += lobe(an, j / (nombre - 1), p);
          }

          base.push(
            this.v(
              cs + x * r,
              p[1],
              cd + z * r,
              x * p[2],
              p[3],
              z * p[2],
              1 + (i / nombre2) * (rf || r) * 6.28,
              w + 0.5,
              1,
              1,
            ),
          );
        }
      }

      for (let i = 0; i < nombre2; i++) {
        for (let j = 0; j < nombre - 1; j++) {
          this.quadI(
            base[i * nombre + j],
            base[i * nombre + j + 1],
            base[(i + 1) * nombre + j + 1],
            base[(i + 1) * nombre + j],
            g,
          );
        }
      }

      if (g === 1) {
        const e = nombre > 3 && tour(liste) > 2.6 ? nombre >> 1 : nombre - 1;
        for (let i = 0; i < nombre2; i += 2) {
          const k = min(i + 2, nombre2);
          for (let j = 0; j < nombre - 1; j += e) {
            const l = min(j + e, nombre - 1);
            this.quadR(
              base[i * nombre + j],
              base[i * nombre + l],
              base[k * nombre + l],
              base[k * nombre + j],
              3,
              base[((i + k) >> 1) * nombre + ((j + l) >> 1)],
            );
          }
        }
      }
    }
  }

  /** Maillage quelconque (sculpture) : positions/normales déjà prêtes, placé dans le repère. */
  mesh(liste, N, I, { s = 0, y = 0, d = 0, sc = 1, rot = 0, g = 1, flip = 1, sy = sc } = {}) {
    const c = Math.cos(rot);
    const q = Math.sin(rot);
    const b = this.nv;
    for (let i = 0; i < liste.length; i += 3) {
      const x = liste[i] * sc * flip;
      const z = liste[i + 2] * sc;
      this.v(
        s + c * x + q * z,
        y + liste[i + 1] * sy,
        d - q * x + c * z,
        c * N[i] * flip + q * N[i + 2],
        N[i + 1],
        -q * N[i] * flip + c * N[i + 2],
        1 + liste[i] * sc,
        1 + liste[i + 1] * sc,
        1,
        1,
      );
    }

    for (let i = 0; i < I.length; i += 3) {
      this.tri(b + I[i], b + I[i + 1], b + I[i + 2], g);
    }
  }

  // ── Finition ───────────────────────────────────────────────────────────────
  finish() {
    if (this.sid) {
      for (const apre of this.apres) {
        apre();
      }

      ferme(this);
    } // on les prendra en main une par une : il ne leur manque aucune face

    grain(this);
    const nombre = this.nv;
    const geometrie = new THREE.BufferGeometry();
    const tmax = this.tmax || 1;
    const entiers = new Uint16Array(nombre);
    for (let i = 0; i < nombre; i++) {
      entiers[i] = Math.max(1, Math.min(65535, Math.round((this.ord.a[i] / tmax) * 65000) + 1));
    }

    geometrie.setAttribute('position', new THREE.BufferAttribute(this.pos.trim(), 3));
    geometrie.setAttribute('normal', new THREE.BufferAttribute(this.nor.trim(), 4, true));
    geometrie.setAttribute('aEdge', new THREE.BufferAttribute(this.edg.trim(), 4, true));
    geometrie.setAttribute('aOrder', new THREE.BufferAttribute(entiers, 1, true));
    geometrie.setAttribute('aInfo', new THREE.BufferAttribute(this.inf.trim(), 4, false));
    const [a, b, c, e, f] = this.idx;
    const I = nombre > 65535 ? new Uint32Array(a.n + b.n + c.n) : new Uint16Array(a.n + b.n + c.n);
    I.set(a.a.subarray(0, a.n), 0);
    I.set(b.a.subarray(0, b.n), a.n);
    I.set(c.a.subarray(0, c.n), a.n + b.n);
    const bufferAttribute = new THREE.BufferAttribute(I, 1);
    geometrie.setIndex(bufferAttribute);
    geometrie.computeBoundingSphere();
    geometrie.computeBoundingBox();
    const sub = (k) => {
      const h = new THREE.BufferGeometry();
      for (const cle in geometrie.attributes) {
        h.setAttribute(cle, geometrie.attributes[cle]);
      }

      h.setIndex(bufferAttribute);
      h.setDrawRange(0, k);
      h.boundingSphere = geometrie.boundingSphere;
      h.boundingBox = geometrie.boundingBox;
      return h;
    };

    let mid = null;
    if (e.n) {
      const J = nombre > 65535 ? new Uint32Array(a.n + e.n) : new Uint16Array(a.n + e.n);
      J.set(a.a.subarray(0, a.n), 0);
      J.set(e.a.subarray(0, e.n), a.n);
      mid = sub(Infinity);
      mid.setIndex(new THREE.BufferAttribute(J, 1));
    }

    let loin = sub(a.n);
    if (f.n) {
      const J = nombre > 65535 ? new Uint32Array(a.n + f.n) : new Uint16Array(a.n + f.n);
      J.set(a.a.subarray(0, a.n), 0);
      J.set(f.a.subarray(0, f.n), a.n);
      loin = sub(Infinity);
      loin.setIndex(new THREE.BufferAttribute(J, 1));
    }

    // journal de pose trié : où travaillent les poseurs pour un avancement donné
    const log = this.log;
    const m = log.length / 4;
    const ord = Array.from({ length: m }, (_, i) => i).sort((x, y) => log[x * 4] - log[y * 4]);
    const work = new Float32Array(m * 4);
    ord.forEach((i, rang) => {
      work[rang * 4] = log[i * 4] / tmax;
      work[rang * 4 + 1] = log[i * 4 + 1];
      work[rang * 4 + 2] = log[i * 4 + 2];
      work[rang * 4 + 3] = log[i * 4 + 3];
    });
    return {
      geo: geometrie,
      done: sub(a.n + b.n),
      coarse: loin,
      mid,
      work,
      panes: this.panes,
      forms: this.forms,
      stones: this.stones,
      vol: this.vol,
      sid: this.sid && Uint32Array.from(this.sid),
      loc: this.loc,
      tris: [a.n / 3, b.n / 3, c.n / 3, e.n / 3],
      verts: nombre,
    };
  }
}
/**
 * Copie resserrée d'une géométrie : ses seuls sommets utiles, dans l'ordre des faces. L'original
 * peut alors être rendu.
 */
export function resserre(g) {
  const array = g.index.array;
  const nombre = Math.min(array.length, g.drawRange.count);
  const position = g.attributes.position;
  const liste = new Int32Array(position.count).fill(-1);
  let k = 0;
  for (let i = 0; i < nombre; i++) {
    if (liste[array[i]] < 0) {
      liste[array[i]] = k++;
    }
  }

  const geometrie = new THREE.BufferGeometry();
  const J = k > 65535 ? new Uint32Array(nombre) : new Uint16Array(nombre);
  for (let i = 0; i < nombre; i++) {
    J[i] = liste[array[i]];
  }

  for (const cle in g.attributes) {
    const a = g.attributes[cle];
    const itemSize = a.itemSize;
    const A = a.array;
    const constructor = new A.constructor(k * itemSize);
    for (let i = 0; i < liste.length; i++) {
      const j = liste[i];
      if (j >= 0) {
        for (let c = 0; c < itemSize; c++) {
          constructor[j * itemSize + c] = A[i * itemSize + c];
        }
      }
    }

    geometrie.setAttribute(cle, new THREE.BufferAttribute(constructor, itemSize, a.normalized));
  }

  geometrie.setIndex(new THREE.BufferAttribute(J, 1));
  geometrie.boundingSphere = g.boundingSphere;
  geometrie.boundingBox = g.boundingBox;
  return geometrie;
}

export function workAt(work, p) {
  const n = work.length / 4;
  if (!n) {
    return null;
  }

  let a = 0;
  let b = n - 1;
  while (a < b) {
    const m = (a + b) >> 1;
    if (work[m * 4] < p) {
      a = m + 1;
    } else {
      b = m;
    }
  }

  return [work[a * 4 + 1], work[a * 4 + 2], work[a * 4 + 3]];
}
