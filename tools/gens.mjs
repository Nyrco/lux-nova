// Sculpte hors ligne les habitants et les animaux par champs de distance signée, puis exporte des
// maillages légers
// avec squelette, matières et occlusion. Usage : node tools/gens.mjs  ->  assets/gens.json
import fs from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';
import { J } from '../js/world/gestes.js';
await MeshoptSimplifier.ready;
const { sin, cos, abs, max, min, hypot, sqrt, PI, exp, floor, ceil, round } = Math;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

const smin = (a, b, k) => {
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - h * h * k * 0.25;
};

const smax = (a, b, k) => -smin(-a, -b, k);
const ell = (p, c, r) => {
  const x = (p[0] - c[0]) / r[0];
  const y = (p[1] - c[1]) / r[1];
  const z = (p[2] - c[2]) / r[2];
  const k0 = hypot(x, y, z);
  const k1 = hypot(x / r[0], y / r[1], z / r[2]);
  return k1 < 1e-9 ? -min(...r) : (k0 * (k0 - 1)) / k1;
};

const sph = (p, c, r) => hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - r;
const cone = (p, a, b, r0, r1) => {
  const bx = b[0] - a[0];
  const by = b[1] - a[1];
  const bz = b[2] - a[2];
  const px = p[0] - a[0];
  const py = p[1] - a[1];
  const pz = p[2] - a[2];
  const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz));
  return hypot(px - bx * t, py - by * t, pz - bz * t) - lerp(r0, r1, t);
};

const box = (p, c, h, r = 0) => {
  const x = abs(p[0] - c[0]) - h[0] + r;
  const y = abs(p[1] - c[1]) - h[1] + r;
  const z = abs(p[2] - c[2]) - h[2] + r;
  return hypot(max(x, 0), max(y, 0), max(z, 0)) + min(max(x, y, z), 0) - r;
};

const mir = (p) => [abs(p[0]), p[1], p[2]];

// ── Squelette humain, pose de repos : bras écartés de 28° ────────────────────

const mx = (p) => [-p[0], p[1], p[2]];
const B = {
  PEL: 0,
  CHE: 1,
  HEA: 2,
  UAL: 3,
  FAL: 4,
  HAL: 5,
  UAR: 6,
  FAR: 7,
  HAR: 8,
  THL: 9,
  SHL: 10,
  FOL: 11,
  THR: 12,
  SHR: 13,
  FOR: 14,
}; // gauche = +x
const MATS = {
  SKIN: 0,
  EYE: 20,
  TOOTH: 21,
  MOUTH: 22,
  TUNIC: 1,
  HOSE: 2,
  SHOE: 3,
  BELT: 4,
  HAIR: 5,
  LINEN: 6,
  HAT: 7,
  APRON: 8,
  STRAW: 9,
  GOLD: 10,
  CAPE: 11,
  WOOD: 12,
  IRON: 13,
  STONE: 14,
  WICKER: 15,
  FLAME: 16,
  HIDE: 17,
  HORN: 18,
  HOOF: 19,
};
// pièces facultatives (bits du masque d'apparence)
const PART = {
  BASE: 0,
  HAIR: 1,
  BEARD: 2,
  COIF: 3,
  HOOD: 4,
  STRAWHAT: 5,
  CAP: 6,
  APRON: 7,
  VEIL: 8,
  MITRE: 9,
  CAPE: 10,
  TONSURE: 11,
  T_MALLET: 12,
  T_TROWEL: 13,
  T_SHOVEL: 14,
  T_AXE: 15,
  T_BASKET: 16,
  T_HAMMER: 17,
  T_HOE: 18,
  T_STAFF: 19,
  T_ROD: 20,
  T_CANDLE: 21,
  T_CROZIER: 22,
  T_BUCKET: 23,
  T_PICK: 24,
  T_SACK: 25,
  T_BEAM: 26,
  T_BOOK: 27,
  GUIMPE: 28,
  TRESSE: 29,
};

// ── Têtes et mains réelles (MakeHuman, CC0) préparées par tools/visages*.py ───
const VIS = JSON.parse(fs.readFileSync('.cache/mh/visages.json'));
const GR = {};
for (const k of ['h', 'f']) {
  const b = fs.readFileSync(`.cache/mh/sdf_${k}.f32`);
  GR[k] = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
}

const champ = (k) => {
  const g = GR[k];
  const {
    lo,
    h,
    dim: [nx, ny, nz],
  } = VIS.sdf;
  const hi = [lo[0] + h * (nx - 1), lo[1] + h * (ny - 1), lo[2] + h * (nz - 1)];
  return (p) => {
    const x = clamp(p[0], lo[0], hi[0] - 1e-6);
    const y = clamp(p[1], lo[1], hi[1] - 1e-6);
    const z = clamp(p[2], lo[2], hi[2] - 1e-6);
    const ex = hypot(p[0] - x, p[1] - y, p[2] - z);
    const a = (x - lo[0]) / h;
    const b = (y - lo[1]) / h;
    const c = (z - lo[2]) / h;
    const i = floor(a);
    const j = floor(b);
    const l = floor(c);
    const u = a - i;
    const v = b - j;
    const w = c - l;
    const q = (i * ny + j) * nz + l;
    const X = ny * nz;
    const f = (o) =>
      lerp(lerp(g[q + o], g[q + o + 1], w), lerp(g[q + o + nz], g[q + o + nz + 1], w), v);
    return lerp(f(0), f(X), u) + ex;
  };
};

const TETE = { h: champ('h'), f: champ('f') };
/** Hauteur limite selon l'angle autour de la tête : [[angle en degrés depuis le visage, y], …]. */
const contour = (pts) => (p) => {
  const a = (Math.atan2(abs(p[0]), p[2] + 0.012) * 180) / PI;
  let i = 0;
  while (i < pts.length - 2 && a > pts[i + 1][0]) {
    i++;
  }

  const [a0, y0] = pts[i];
  const [a1, y1] = pts[i + 1];
  return lerp(y0, y1, ss(a0, a1, a));
};

// ── Maillage : réseaux de surface, puis projection sur l'isosurface ──────────
function grad(f, p, e = 0.0015) {
  const a = f([p[0] + e, p[1], p[2]]) - f([p[0] - e, p[1], p[2]]);
  const b = f([p[0], p[1] + e, p[2]]) - f([p[0], p[1] - e, p[2]]);
  const c = f([p[0], p[1], p[2] + e]) - f([p[0], p[1], p[2] - e]);
  const l = hypot(a, b, c) || 1;
  return [a / l, b / l, c / l, l / (2 * e)];
}

function meshSDF(f, lo, hi, h) {
  const n = [0, 1, 2].map((k) => ceil((hi[k] - lo[k]) / h) + 1);
  const [nx, ny, nz] = n;
  const V = new Float32Array(nx * ny * nz);
  const id = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        V[id(i, j, k)] = f([lo[0] + i * h, lo[1] + j * h, lo[2] + k * h]);
      }
    }
  }

  const idx = new Int32Array(nx * ny * nz).fill(-1);
  const P = [];
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        let c = 0;
        let sx = 0;
        let sy = 0;
        let sz = 0;
        const v = [];
        let m = 0;
        for (let q = 0; q < 8; q++) {
          const a = V[id(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))];
          v.push(a);
          if (a < 0) {
            m |= 1 << q;
          }
        }

        if (m === 0 || m === 255) {
          continue;
        }

        for (const [a, b] of [
          [0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6],
          [3, 7],
        ]) {
          if (v[a] < 0 !== v[b] < 0) {
            const t = v[a] / (v[a] - v[b]);
            sx += lerp(a & 1, b & 1, t);
            sy += lerp((a >> 1) & 1, (b >> 1) & 1, t);
            sz += lerp(a >> 2, b >> 2, t);
            c++;
          }
        }

        idx[id(i, j, k)] = P.length / 3;
        P.push(lo[0] + (i + sx / c) * h, lo[1] + (j + sy / c) * h, lo[2] + (k + sz / c) * h);
      }
    }
  }

  const I = [];
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) {
      return;
    }

    if (flip) {
      I.push(a, c, b, a, d, c);
    } else {
      I.push(a, b, c, a, c, d);
    }
  };

  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const a = V[id(i, j, k)] < 0;
        if (a !== V[id(i + 1, j, k)] < 0) {
          quad(
            idx[id(i, j - 1, k - 1)],
            idx[id(i, j, k - 1)],
            idx[id(i, j, k)],
            idx[id(i, j - 1, k)],
            !a,
          );
        }

        if (a !== V[id(i, j + 1, k)] < 0) {
          quad(
            idx[id(i - 1, j, k - 1)],
            idx[id(i - 1, j, k)],
            idx[id(i, j, k)],
            idx[id(i, j, k - 1)],
            !a,
          );
        }

        if (a !== V[id(i, j, k + 1)] < 0) {
          quad(
            idx[id(i - 1, j - 1, k)],
            idx[id(i, j - 1, k)],
            idx[id(i, j, k)],
            idx[id(i - 1, j, k)],
            !a,
          );
        }
      }
    }
  }

  for (let it = 0; it < 3; it++) {
    for (let i = 0; i < P.length; i += 3) {
      const p = [P[i], P[i + 1], P[i + 2]];
      const d = f(p);
      const g = grad(f, p);
      const s = clamp(d / max(g[3], 0.4), -h * 0.6, h * 0.6);
      P[i] -= g[0] * s;
      P[i + 1] -= g[1] * s;
      P[i + 2] -= g[2] * s;
    }
  }

  return { P: Float32Array.from(P), I: Uint32Array.from(I) };
}

const simp = (m, tris, err = 0.05) => {
  const [I] = MeshoptSimplifier.simplify(
    m.I,
    m.P,
    3,
    min(m.I.length, tris * 3),
    err,
    ['LockBorder'].slice(1),
  );
  const map = new Map();
  const P = [];
  const J2 = [];
  for (const i of I) {
    let k = map.get(i);
    if (k === undefined) {
      k = P.length / 3;
      map.set(i, k);
      P.push(m.P[i * 3], m.P[i * 3 + 1], m.P[i * 3 + 2]);
    }

    J2.push(k);
  }

  return { P: Float32Array.from(P), I: Uint32Array.from(J2) };
};

// ── Poids ────────────────────────────────────────────────────────────────────
const segD = (p, a, b) => cone(p, a, b, 0, 0);
const SEG = [
  [B.PEL, [0, 0.9, 0], [0, 1.03, 0]], [B.CHE, [0, 1.16, 0], [0, 1.42, 0]],
  [B.HEA, J.neck, [0, 1.68, 0]], [B.UAL, J.sh, J.el], [B.FAL, J.el, J.wr], [B.HAL, J.wr, J.hd],
  [B.UAR, mx(J.sh), mx(J.el)], [B.FAR, mx(J.el), mx(J.wr)], [B.HAR, mx(J.wr), mx(J.hd)],
  [B.THL, J.hip, J.kn], [B.SHL, J.kn, J.an], [B.FOL, J.an, J.toe], [B.THR, mx(J.hip), mx(J.kn)],
  [B.SHR, mx(J.kn), mx(J.an)], [B.FOR, mx(J.an), mx(J.toe)],
];
const rigid = (b) => () => [[b, 1]];
const near = (list, s) => (p) => {
  const o = list.map((b) => [b, exp(-((segD(p, SEG[b][1], SEG[b][2]) / s) ** 2))]);
  const m = max(...o.map((x) => x[1]));
  return o.map((x) => [x[0], x[1] / (m || 1)]).filter((x) => x[1] > 0.04);
};

const legW = (p) => {
  const L = p[0] > 0;
  const k = ss(0.42, 0.56, p[1]);
  const a = ss(0.05, 0.12, p[1]);
  return [
    [L ? B.THL : B.THR, k],
    [L ? B.SHL : B.SHR, (1 - k) * a],
    [L ? B.FOL : B.FOR, (1 - k) * (1 - a)],
  ];
};

const armW = (p) => {
  const L = p[0] > 0;
  const q = [abs(p[0]), p[1], p[2]];
  const ax = [J.wr[0] - J.sh[0], J.wr[1] - J.sh[1], J.wr[2] - J.sh[2]];
  const l2 = ax[0] ** 2 + ax[1] ** 2 + ax[2] ** 2;
  const t = ((q[0] - J.sh[0]) * ax[0] + (q[1] - J.sh[1]) * ax[1] + (q[2] - J.sh[2]) * ax[2]) / l2;
  const te = 0.52;
  const e = ss(te - 0.1, te + 0.1, t);
  const s = ss(-0.1, 0.16, t);
  return [
    [B.CHE, 1 - s],
    [L ? B.UAL : B.UAR, s * (1 - e)],
    [L ? B.FAL : B.FAR, s * e],
  ];
};

const tunW = (long, fem) => (p) => {
  const bf = bodyF(long, fem);
  const arm2 = ss(-0.022, 0.022, bf(p, 1) - bf(p, 2));
  const t = ss(1.02, 1.26, p[1]);
  let o = [[B.CHE, t], [B.PEL, 1 - t]];
  if (p[1] < 1.02) {
    const th = ss(1.0, 0.74, p[1]) * (long ? 0.72 : 0.84);
    const w = long ? 0.2 : 0.11;
    const l = ss(-w, w, p[0]);
    const sh = long ? ss(0.6, 0.22, p[1]) * 0.62 : 0;
    o = [
      [B.PEL, 1 - th], [B.THL, th * l * (1 - sh)], [B.THR, th * (1 - l) * (1 - sh)],
      [B.SHL, th * l * sh], [B.SHR, th * (1 - l) * sh],
    ];
  }

  if (arm2 > 0) {
    const a = armW(p);
    o = [...o.map((x) => [x[0], x[1] * (1 - arm2)]), ...a.map((x) => [x[0], x[1] * arm2])];
  }

  return o;
};

// ── Sculpture ────────────────────────────────────────────────────────────────
const headF = (fem) => TETE[fem ? 'f' : 'h'];
const skull = (p, o = 0) => ell(p, [0, 1.655, -0.018], [0.079 + o, 0.094 + o, 0.1 + o]);
const meche = (p, k = 1) => {
  const a = Math.atan2(p[0], p[2] + 0.03);
  return (
    k * (0.0016 * sin(a * 46 + p[1] * 26 + 2 * sin(p[1] * 60)) + 0.0011 * sin(a * 83 - p[1] * 44))
  );
};

const LCH = contour([
  [0, 1.68], [34, 1.676], [58, 1.655], [78, 1.612], [100, 1.592], [128, 1.556], [180, 1.53],
]);
const LCF = contour([[0, 1.69], [30, 1.682], [58, 1.65], [80, 1.605], [110, 1.575], [180, 1.545]]);
const hairF = (p) => {
  const h = TETE.h(p);
  let d = h - (0.0105 + 0.006 * ss(1.67, 1.73, p[1]) + 0.006 * ss(0.02, -0.09, p[2])) + meche(p);
  return smax(
    d,
    (LCH(p) +
      0.003 * sin(Math.atan2(p[0], p[2]) * 15) +
      0.0014 * sin(Math.atan2(p[0], p[2]) * 41) -
      p[1]) *
      0.85,
    0.012,
  );
};

const hairW = (p) => {
  const h = TETE.f(p);
  let d =
    h -
    (0.0085 + 0.005 * ss(-0.0, -0.09, p[2])) +
    meche(p, 0.8) +
    0.004 * exp(-((p[0] / 0.003) ** 2)) * ss(1.6, 1.7, p[1]);
  d = smin(d, ell(p, [0, 1.605, -0.115], [0.045, 0.042, 0.034]) + meche(p, 1.2), 0.02);
  return smax(d, (LCF(p) - p[1]) * 0.85, 0.012);
};

// les tresses reposent sur la robe : on relève la poitrine tous les deux centimètres
let SEIN = null;
const sein = (y) => {
  if (!SEIN) {
    const f = bodyF(true, true);
    SEIN = [];
    for (let i = 0; i <= 24; i++) {
      const y = 1.14 + i * 0.02;
      const x = lerp(0.07, 0.088, clamp((1.6 - y) / 0.42));
      let z = 0.26;
      while (z > -0.06 && f([x, y, z]) > 0) {
        z -= 0.001;
      }

      SEIN.push(z);
    }
  }

  const u = clamp((y - 1.14) / 0.02, 0, 23.999);
  const i = u | 0;
  return lerp(SEIN[i], SEIN[i + 1], u - i);
};

const tresseF = (p) => {
  const q = mir(p);
  const t = clamp((1.6 - p[1]) / 0.42);
  const c = [
    lerp(0.07, 0.088, t), 0,
    max(lerp(-0.02, 0.085, ss(0, 0.45, t)), lerp(-1, sein(p[1]) + 0.007, ss(1.5, 1.44, p[1]))),
  ];
  const tw = t * 42;
  let d = 9;
  for (const s of [0, 1]) {
    const a = tw + s * PI;
    d = min(
      d,
      hypot(q[0] - c[0] - 0.0065 * cos(a), q[2] - c[2] - 0.0065 * sin(a)) - 0.0092 * (1 - 0.35 * t),
    );
  }

  return smax(d * 0.8, max(p[1] - 1.6, 1.18 - p[1]), 0.006);
};

const tonsF = (p) =>
  smax(hairF(p), 0.108 - hypot(p[0], (p[1] - 1.795) * 1.05, p[2] + 0.025), 0.008);
const LBH = contour([
  [0, 1.571], [16, 1.571], [30, 1.56], [48, 1.566], [66, 1.59], [84, 1.612], [120, 1.6], [180, 1.6],
]);
const LBB = contour([[0, 1.476], [40, 1.486], [70, 1.52], [84, 1.56], [110, 1.62], [180, 1.7]]);
const beardF = (p) => {
  const h = TETE.h(p);
  const men = exp(-((p[0] * p[0]) / 0.0011)) * ss(1.555, 1.515, p[1]);
  let d =
    h -
    (0.0085 + 0.011 * men + 0.003 * ss(1.56, 1.53, p[1])) +
    0.0014 * sin(p[0] * 520 + p[1] * 90) +
    0.001 * sin(p[0] * 890 - p[1] * 260);
  d = smax(d, (p[1] - LBH(p)) * 0.9, 0.01);
  d = smax(d, (LBB(p) - p[1]) * 0.9, 0.012);
  const m = hypot(p[0] / 0.0225, (p[1] - 1.5525) / 0.0078) - 1;
  return smax(d, -m * 0.0078, 0.004);
};

const jugul = (h) => (p) =>
  max(
    abs(h(p) - 0.0034) - 0.004,
    abs(p[2] - (0.012 + (1.588 - p[1]) * 0.44)) - 0.0075,
    p[1] - 1.592,
    -p[2] - 0.02,
  );
const LCO = contour([
  [0, 1.692], [32, 1.686], [54, 1.66], [70, 1.61], [82, 1.57], [100, 1.556], [180, 1.538],
]);
const coifF = (p) => {
  const h = TETE.h(p);
  let d =
    h -
    (0.007 +
      0.004 * ss(-0.02, -0.1, p[2]) +
      0.0012 * sin(p[1] * 130 + p[0] * 60) * ss(0, -0.05, p[2]));
  d = smax(d, (LCO(p) - p[1]) * 0.85, 0.006);
  d = max(d, -h + 0.0005);
  return smin(d, jugul(TETE.h)(p), 0.004);
};

const visage = (p, k = 1) => ell(p, [0, 1.602, 0.118], [0.066 * k, 0.101 * k, 0.09 * k]);
const hoodF = (body) => (p) => {
  let d = min(ell(p, [0, 1.642, -0.03], [0.098, 0.117, 0.115]), TETE.h(p) - 0.011);
  d = smin(d, cone(p, [0, 1.7, -0.09], [0, 1.655, -0.175], 0.045, 0.016), 0.05);
  const t = clamp((1.56 - p[1]) / 0.24);
  const a = lerp(0.088, 0.232, t ** 0.8);
  const b = lerp(0.09, 0.152, t ** 0.8);
  const an = Math.atan2(p[2] / b, p[0] / a);
  let c = (hypot(p[0] / a, (p[2] + 0.018) / b) - 1) * min(a, b) * 0.85 + 0.006 * sin(an * 9) * t;
  c = smax(c, max(p[1] - 1.58, 1.315 - p[1] + 0.012 * sin(an * 9)), 0.012);
  c = smin(
    c,
    smax(body(p) - 0.013, max(p[1] - 1.5, 1.335 - p[1] + 0.012 * sin(an * 9)), 0.012),
    0.02,
  );
  d = smin(d, c, 0.05);
  d += 0.0022 * sin(p[1] * 95 + p[0] * 40) * ss(1.6, 1.52, p[1]);
  return smax(d, -visage(p), 0.01);
};

const strawF = (p) => {
  const r = hypot(p[0], p[2] + 0.012);
  const a = Math.atan2(p[0], p[2]);
  let d = smax(
    abs(p[1] - 1.704 + r * r * 0.62 - 0.012 - 0.004 * sin(a * 3 + 1)) - 0.0055,
    r - 0.205 - 0.006 * sin(a * 5),
    0.006,
  );
  return smin(
    d,
    smax(ell(p, [0, 1.697, -0.014], [0.092, 0.089, 0.101]), 1.694 - p[1], 0.006),
    0.012,
  );
};

const capF = (p) => {
  let d = smax(
    min(ell(p, [0, 1.675, -0.018], [0.092, 0.092, 0.106]), TETE.h(p) - 0.012),
    1.672 - p[1] - 0.01 * sin(Math.atan2(p[2], p[0])),
    0.008,
  );
  d = smin(d, cone(p, [0, 1.758, -0.02], [0, 1.783, -0.03], 0.007, 0.004), 0.012);
  const r = hypot(p[0] / 0.092, (p[2] + 0.018) / 0.106);
  return smin(d, hypot((r - 1) * 0.097, p[1] - 1.676) - 0.0105, 0.006);
};

const veilF = (p) => {
  let d = min(ell(p, [0, 1.65, -0.03], [0.09, 0.1, 0.108]), TETE.f(p) - 0.0125);
  const t = clamp((1.62 - p[1]) / 0.3);
  const a = lerp(0.088, 0.178, t);
  const b = lerp(0.075, 0.1, t);
  const an = Math.atan2(p[2] + 0.07, p[0]);
  let c = (hypot(p[0] / a, (p[2] + 0.055) / b) - 1) * min(a, b) * 0.85 + 0.008 * sin(an * 11) * t;
  c = smax(c, max(p[1] - 1.64, 1.3 - p[1]), 0.015);
  d = smin(d, c, 0.045);
  d += 0.002 * sin(p[1] * 80 + p[0] * 50) * ss(1.66, 1.55, p[1]);
  return smax(d, -ell(p, [0, 1.6, 0.112], [0.06, 0.108, 0.098]), 0.008);
};

const guimpF = (p) => {
  const h = TETE.f(p);
  let d = h - (0.006 + 0.0014 * sin(p[1] * 150 + p[0] * 30) * ss(1.52, 1.47, p[1]));
  d -= 0.012 * ss(1.5, 1.45, p[1]) * (1 + 0.35 * sin(Math.atan2(p[0], p[2]) * 9));
  return smax(
    d,
    max(
      (p[1] -
        contour([[0, 1.512], [30, 1.52], [52, 1.56], [68, 1.62], [84, 1.66], [180, 1.66]])(p)) *
        0.9,
      1.405 - p[1],
    ),
    0.006,
  );
};

const mitreF = (p) => {
  const y = p[1] - 1.69;
  const r = hypot(p[0] / 0.098, (p[2] + 0.012) / 0.104);
  let d = (r - 1) * 0.094;
  d = smax(d, -y, 0.004);
  d = max(d, (y - 0.175 + abs(p[0]) * 1.65) * 0.52);
  return smax(d, -max((r - 0.86) * 0.09, 0.05 - y), 0.004);
};

const armF = (long) => (p) => {
  const q = mir(p);
  const e = J.el;
  const w = J.wr;
  const sh = J.sh;
  const wide = long ? 1 : 0;
  let arm = min(cone(q, sh, e, 0.062, 0.052), cone(q, e, w, 0.052, wide ? 0.066 : 0.041));
  const al = clamp((sh[1] - q[1]) / (sh[1] - w[1]));
  arm += 0.0024 * sin(al * 40 + q[2] * 40 + q[0] * 30) * ss(0.1, 0.45, al);
  if (wide) {
    arm = smin(
      arm,
      cone(
        q,
        [w[0] - 0.015, w[1] + 0.05, w[2] - 0.01],
        [w[0] - 0.01, w[1] - 0.09, w[2] - 0.03],
        0.05,
        0.046,
      ),
      0.04,
    );
  }

  return arm;
};

const bodyF = (long, fem) => (p, o) => {
  const q = mir(p);
  let d = ell(p, [0, 1.275, -0.012], [fem ? 0.152 : 0.172, 0.205, fem ? 0.108 : 0.118]);
  d = smin(
    d,
    cone(q, [0, 1.425, -0.018], [0.142, 1.374, -0.014], 0.058, fem ? 0.046 : 0.054),
    0.065,
  );
  d = smin(d, ell(p, [0, 1.1, 0.004], [fem ? 0.132 : 0.15, 0.15, fem ? 0.104 : 0.114]), 0.07);
  if (fem) {
    d = smin(d, ell(q, [0.062, 1.275, 0.07], [0.056, 0.058, 0.052]), 0.05);
  }

  d = smin(d, cone(p, [0, 1.385, -0.024], [0, 1.425, -0.028], 0.086, fem ? 0.07 : 0.076), 0.03);
  const y1 = long ? 0.035 : 0.505;
  const t = clamp((1.05 - p[1]) / (1.05 - y1));
  const a = lerp(fem ? 0.14 : 0.15, long ? 0.275 : 0.242, t ** (long ? 0.72 : 0.85));
  const b = lerp(fem ? 0.108 : 0.115, long ? 0.235 : 0.192, t ** 0.8);
  const an = Math.atan2(p[2] / b, p[0] / a);
  const amp = t * (long ? 0.02 : 0.015);
  let s = (hypot(p[0] / a, p[2] / b) - 1) * min(a, b) * 0.82;
  s += amp * (sin(an * 9 + 1.2 + t) * 0.6 + sin(an * 14 + p[1] * 5) * 0.5);
  s = smax(s, max(p[1] - 1.07, y1 + 0.01 * sin(an * 9 + 1.2) - p[1]), 0.015);
  d = smin(d, s, 0.035);
  d += 0.01 * exp(-(((p[1] - 1.045) / 0.022) ** 2)); // ceinture
  d += 0.004 * sin(p[1] * 62 + p[0] * 25 + p[2] * 18) * ss(1.3, 1.12, p[1]) * ss(1.02, 1.08, p[1]);
  if (o === 1) {
    return d;
  }

  const arm = armF(long)(p);
  return o === 2 ? arm : smin(d, arm, 0.042);
};

const hoseF = (p) => {
  const q = mir(p);
  let d = cone(q, [0.088, 0.92, 0], [J.kn[0], J.kn[1] + 0.02, 0.008], 0.09, 0.06);
  d = smin(d, cone(q, J.kn, [0.106, 0.36, -0.022], 0.057, 0.055), 0.03);
  d = smin(d, cone(q, [0.106, 0.36, -0.022], [0.108, 0.1, -0.018], 0.053, 0.036), 0.03);
  return d + 0.002 * sin(q[1] * 170) * ss(0.25, 0.12, q[1]);
};

const shoeF = (p) => {
  const q = mir(p);
  let d = cone(q, [0.108, 0.046, -0.045], [0.12, 0.03, 0.12], 0.042, 0.034);
  d = smin(d, cone(q, [0.12, 0.028, 0.11], [0.121, 0.024, 0.165], 0.033, 0.012), 0.02);
  d = smin(d, cone(q, [0.108, 0.05, -0.02], [0.108, 0.125, -0.018], 0.044, 0.043), 0.02);
  return smax(d, 0.004 - p[1], 0.006);
};

const handF = (p) => {
  const q0 = mir(p);
  const q = [q0[0] - J.wr[0] + 0.412, q0[1] - J.wr[1] + 0.945, q0[2] - J.wr[2] + 0.01];
  const a = [0.412, 0.945, 0.01];
  const h = [a[0] + J.hd[0] - J.wr[0], a[1] + J.hd[1] - J.wr[1], a[2] + J.hd[2] - J.wr[2]];
  let d = cone(q, a, [lerp(a[0], h[0], 0.5), lerp(a[1], h[1], 0.5), a[2] + 0.006], 0.026, 0.032);
  d = smin(d, cone(q, [0.43, 0.893, 0.036], [0.44, 0.86, 0.042], 0.021, 0.019), 0.02);
  d = smin(d, cone(q, [0.434, 0.886, 0.002], [0.438, 0.86, 0.012], 0.02, 0.018), 0.02);
  d = smin(d, cone(q, [0.415, 0.915, 0.03], [0.415, 0.878, 0.058], 0.013, 0.011), 0.012);
  return d;
};

const beltF = (p) => {
  const a = 0.16;
  const b = 0.124;
  return max(hypot((hypot(p[0] / a, p[2] / b) - 1) * 0.13, 0) - 0.006, abs(p[1] - 1.045) - 0.018);
};

const apronF = (body) => (p) => {
  const d = body(p);
  const wx =
    p[1] > 1.05
      ? lerp(0.115, 0.1, clamp((p[1] - 1.05) / 0.25))
      : lerp(0.15, 0.19, clamp((1.05 - p[1]) / 0.5));
  return max(abs(d - 0.006) - 0.0055, abs(p[0]) - wx, 0.56 - p[1], p[1] - 1.33, -p[2]);
};

const capeF = (body) => (p) => {
  const t = clamp((1.44 - p[1]) / 1.32);
  const a = lerp(0.13, 0.335, t ** 0.6);
  const b = lerp(0.12, 0.275, t ** 0.6);
  const an = Math.atan2(p[2] / b, p[0] / a);
  let d = (hypot(p[0] / a, (p[2] + 0.02) / b) - 1) * min(a, b) * 0.8 + 0.018 * t * sin(an * 11);
  d = smin(d, cone(mir(p), [0, 1.42, -0.02], [0.17, 1.405, -0.015], 0.072, 0.072), 0.05);
  d = abs(d) - 0.008;
  d = smax(d, max(p[1] - 1.475, 0.1 - p[1]), 0.008);
  return smax(d, -max(abs(p[0]) - lerp(0.03, 0.13, t), -p[2]), 0.012);
};

// Outils : dessinés dans le poing droit ; axe de prise = +z au repos, doigts selon (hd-wr)
const HR = mx(J.grip);
const T = (x, y, z) => [HR[0] + x, HR[1] + y, HR[2] + z];
const HL = mx(HR);
const TL = (x, y, z) => [HL[0] + x, HL[1] + y, HL[2] + z];
const TOOLS = {
  T_MALLET: [
    [
      MATS.WOOD,
      (p) =>
        min(
          cone(p, T(0, 0, -0.06), T(0, 0, 0.17), 0.011, 0.012),
          smax(box(p, T(0, 0, 0.22), [0.045, 0.075, 0.052], 0.018), -9, 0.01),
        ),
      0.1,
    ],
    [MATS.IRON, (p) => cone(p, TL(0, 0, -0.09), TL(0, 0, 0.15), 0.011, 0.008), 0.1, 1],
  ],
  T_TROWEL: [
    [MATS.WOOD, (p) => cone(p, T(0, 0, -0.05), T(0, 0, 0.07), 0.014, 0.012), 0.06],
    [
      MATS.IRON,
      (p) =>
        min(
          cone(p, T(0, 0, 0.07), T(0, -0.03, 0.12), 0.006, 0.006),
          max(
            abs(p[1] - HR[1] + 0.032) - 0.005,
            abs(p[0] - HR[0]) - 0.06 * clamp((HR[2] + 0.32 - p[2]) / 0.2),
            HR[2] + 0.11 - p[2],
            p[2] - HR[2] - 0.31,
          ),
        ),
      0.12,
    ],
  ],
  T_SHOVEL: [
    [
      MATS.WOOD,
      (p) =>
        min(
          cone(p, T(0, 0, -0.42), T(0, 0, 0.72), 0.015, 0.015),
          max(
            abs(p[1] - HR[1]) - 0.012,
            abs(p[0] - HR[0]) - 0.095,
            HR[2] + 0.7 - p[2],
            p[2] - HR[2] - 1.0,
          ),
        ),
      0.3,
    ],
    [
      MATS.IRON,
      (p) =>
        max(
          abs(p[1] - HR[1]) - 0.015,
          abs(p[0] - HR[0]) - 0.1,
          HR[2] + 0.95 - p[2],
          p[2] - HR[2] - 1.03,
        ),
      0.1,
    ],
  ],
  T_AXE: [
    [MATS.WOOD, (p) => cone(p, T(0, 0, -0.12), T(0, 0, 0.5), 0.014, 0.013), 0.16],
    [
      MATS.IRON,
      (p) => {
        const z = p[2] - HR[2] - 0.46;
        const y = -(p[1] - HR[1]);
        return max(
          abs(p[0] - HR[0]) - lerp(0.016, 0.003, clamp((y + 0.02) / 0.14)),
          -y - 0.02,
          y - 0.125,
          abs(z) - lerp(0.028, 0.115, clamp((y - 0.03) / 0.09)),
        );
      },
      0.12,
    ],
  ],
  T_HAMMER: [
    [MATS.WOOD, (p) => cone(p, T(0, 0, -0.08), T(0, 0, 0.26), 0.012, 0.012), 0.1],
    [MATS.IRON, (p) => box(p, T(0, 0, 0.27), [0.024, 0.068, 0.026], 0.006), 0.06],
  ],
  T_HOE: [
    [MATS.WOOD, (p) => cone(p, T(0, 0, -0.55), T(0, 0, 1.0), 0.015, 0.014), 0.3],
    [MATS.IRON, (p) => box(p, T(0, -0.07, 1.0), [0.085, 0.08, 0.01], 0.004), 0.1],
  ],
  T_STAFF: [[MATS.WOOD, (p) => cone(p, T(0, 0, -0.88), T(0, 0, 0.72), 0.014, 0.017), 0.3]],
  T_ROD: [[MATS.WOOD, (p) => cone(p, T(0, 0, -0.88), T(0, 0, 0.5), 0.011, 0.011), 0.3]],
  T_CANDLE: [
    [MATS.LINEN, (p) => cone(p, T(0, 0, -0.06), T(0, 0, 0.2), 0.012, 0.011), 0.08],
    [MATS.FLAME, (p) => ell(p, T(0, 0, 0.235), [0.009, 0.009, 0.026]), 0.03],
  ],
  T_CROZIER: [
    [
      MATS.GOLD,
      (p) => {
        let d = cone(p, TL(0, 0, -0.88), TL(0, 0, 0.78), 0.014, 0.014);
        const y = p[1] - HL[1];
        const z = p[2] - HL[2] - 0.9;
        const r = hypot(y - 0.0, z);
        const a = Math.atan2(z, y);
        const R = 0.115 - 0.055 * clamp((a + PI) / (2 * PI));
        d = min(d, hypot(r - R, p[0] - HL[0]) - 0.013);
        return d;
      },
      0.3,
      1,
    ],
  ],
  T_BUCKET: [
    [
      MATS.WOOD,
      (p) => {
        const y = p[1] - HR[1] + 0.3;
        const r = hypot(p[0] - HR[0], p[2] - HR[2]);
        return max(abs(r - 0.125 - y * 0.12) - 0.01, abs(y) - 0.13);
      },
      0.16,
    ],
    [
      MATS.IRON,
      (p) =>
        min(
          cone(p, T(0, 0, 0), T(0, -0.17, 0.13), 0.005, 0.005),
          cone(p, T(0, 0, 0), T(0, -0.17, -0.13), 0.005, 0.005),
        ),
      0.06,
    ],
  ],
  T_PICK: [
    [MATS.WOOD, (p) => cone(p, T(0, 0, -0.14), T(0, 0, 0.62), 0.016, 0.015), 0.2],
    [
      MATS.IRON,
      (p) => {
        const y = p[1] - HR[1];
        const z = p[2] - HR[2] - 0.62 + y * y * 0.8;
        return (
          hypot(p[0] - HR[0], z) - lerp(0.02, 0.004, clamp(abs(y) / 0.27)) + max(0, abs(y) - 0.27)
        );
      },
      0.14,
    ],
  ],
};
// Fardeaux portés sur l'épaule droite ou dans le dos
const LOADS = {
  T_BASKET: [
    [
      MATS.WICKER,
      (p) => {
        const c = [-0.165, 1.595, -0.1];
        const y = p[1] - c[1];
        const r = hypot(p[0] - c[0], p[2] - c[2]);
        return smax(abs(r - 0.16 - y * 0.22) - 0.012, abs(y) - 0.13, 0.01);
      },
      0.22,
    ],
    [
      MATS.STONE,
      (p) => {
        const c = [-0.165, 1.715, -0.1];
        return smin(
          sph(p, [c[0] - 0.05, c[1], c[2] + 0.03], 0.085),
          min(
            sph(p, [c[0] + 0.07, c[1] - 0.01, c[2] - 0.04], 0.08),
            sph(p, [c[0] - 0.02, c[1] - 0.005, c[2] - 0.09], 0.07),
          ),
          0.015,
        );
      },
      0.12,
    ],
  ],
  T_SACK: [
    [
      MATS.LINEN,
      (p) => {
        const d = ell(p, [-0.165, 1.538, -0.05], [0.13, 0.115, 0.3]);
        return d + 0.01 * sin(p[2] * 38) * sin(p[0] * 30);
      },
      0.3,
    ],
  ],
  T_BEAM: [[MATS.WOOD, (p) => box(p, [-0.18, 1.508, 0.1], [0.055, 0.055, 1.45], 0.008), 0.4]],
};

const near2 = [];
const far2 = [];

function part(name, f, lo, hi, h, mat, bit, W, tn, tf, o = {}) {
  return { name, f, lo, hi, h, mat, bit, W, tn, tf, ...o };
}

const poidsTete = (p) => {
  const t = ss(1.455, 1.535, p[1]);
  return [[B.HEA, t], [B.CHE, 1 - t]];
};

const poidsMain = (p) => {
  const t = ss(J.wr[1] + 0.012, J.wr[1] - 0.022, p[1]);
  return [
    [p[0] > 0 ? B.HAL : B.HAR, t],
    [p[0] > 0 ? B.FAL : B.FAR, 1 - t],
  ];
};

/**
 * Sous-maillage : garde les triangles choisis, renvoie positions, normales, indices et n° de sommet
 * d'origine.
 */
function sous(P, N, T, keep) {
  const mp = new Map();
  const o = { P: [], N: [], I: [], src: [] };
  for (let i = 0; i < T.length; i += 3) {
    if (!keep(T[i], T[i + 1], T[i + 2], i / 3)) {
      continue;
    }

    for (let k = 0; k < 3; k++) {
      const v = T[i + k];
      let q = mp.get(v);
      if (q === undefined) {
        mp.set(v, (q = o.src.length));
        o.src.push(v);
        for (let c = 0; c < 3; c++) {
          o.P.push(P[v * 3 + c]);
          o.N.push(N[v * 3 + c]);
        }
      }

      o.I.push(q);
    }
  }

  return o;
}

function tete(s) {
  const T = VIS.tete;
  const P = T.P[s];
  const N = T.N[s];
  const [nt, nh, nb, nl] = T.part;
  const E = T.E;
  const mats = T.mat;
  const L = [];
  const mk = (name, m, mat, tn, tf, o = {}) =>
    L.push({ name, f: TETE[s], mesh: m, mat, bit: 0, W: poidsTete, tn, tf, ...o });
  const bou = (i) => mats[i] === 1;
  // peau et intérieur de la bouche dans un même maillage : la matière est choisie par sommet
  mk(
    'tete',
    sous(P, N, T.T, (a, b, c, i) => i < nt),
    MATS.SKIN,
    2150,
    300,
    { matV: (v) => (mats[v] === 1 ? MATS.MOUTH : MATS.SKIN), ex: E, err: 0.02 },
  );
  mk(
    'dents',
    sous(P, N, T.T, (a, b, c, i) => i >= nt && i < nt + nh + nb),
    MATS.TOOTH,
    110,
    0,
  );
  mk(
    'langue',
    sous(P, N, T.T, (a, b, c, i) => i >= nt + nh + nb),
    MATS.MOUTH,
    60,
    0,
  );
  const [cx, cy, cz, r] = VIS.yeux[s];
  for (const sg of [1, -1]) {
    const o = { P: [], N: [], I: [], src: [] };
    const na = 12;
    const nr = 6;
    for (let j = 0; j <= nr; j++) {
      for (let i = 0; i < na; i++) {
        const a = (i / na) * 2 * PI;
        const t = (j / nr) * 1.45;
        const n = [sin(t) * cos(a), sin(t) * sin(a), cos(t)];
        o.P.push(cx * sg + n[0] * r, cy + n[1] * r, cz + n[2] * r);
        o.N.push(...n);
        o.src.push(-1);
      }
    }

    for (let j = 0; j < nr; j++) {
      for (let i = 0; i < na; i++) {
        const a = j * na + i;
        const b = j * na + ((i + 1) % na);
        const c = a + na;
        const d = b + na;
        o.I.push(a, c, b, b, c, d);
      }
    }

    mk('oeil' + (sg > 0 ? 'G' : 'D'), o, MATS.EYE, 0, 0, {
      oeil: sg > 0 ? 0 : 1,
      fixe: true,
      pale: [0, 48],
    });
  }

  return L;
}

function mains() {
  const L = [];
  for (const [k, s, bit, fw] of [
    ['mainG', 1, 0, 2], ['mainD', -1, 0, 1], ['mainGp', 1, 31, 0], ['mainDp', -1, 30, 0],
  ]) {
    const M = VIS[{ mainGp: 'poingG', mainDp: 'poingD' }[k] || k];
    const n = M.P.length / 3;
    const P = [];
    const N = [];
    const I = [];
    const dx = 0.011;
    const dy = 0.006;
    for (let i = 0; i < n; i++) {
      P.push(s * (M.P[i * 3] + dx), M.P[i * 3 + 1] + dy, M.P[i * 3 + 2]);
      N.push(s * M.N[i * 3], M.N[i * 3 + 1], M.N[i * 3 + 2]);
    }

    for (let i = 0; i < M.T.length; i += 3) {
      if (s > 0) {
        I.push(M.T[i], M.T[i + 1], M.T[i + 2]);
      } else {
        I.push(M.T[i], M.T[i + 2], M.T[i + 1]);
      }
    }

    L.push({
      name: k,
      f: handF,
      mesh: { P, N, I, src: [] },
      mat: MATS.SKIN,
      bit,
      fw,
      W: poidsMain,
      tn: bit ? 620 : 520,
      tf: bit ? 0 : 44,
      err: bit ? 0.02 : 0.03,
    });
  }

  return L;
}

function human(kind) {
  const long = kind !== 'court';
  const fem = kind === 'femme';
  const body = bodyF(long, fem);
  const L = [];
  L.push(...tete(fem ? 'f' : 'h'), ...mains());
  L.push(
    part(
      'robe',
      body,
      [-0.5, long ? 0.0 : 0.47, -0.32],
      [0.5, 1.5, 0.32],
      0.0095,
      MATS.TUNIC,
      PART.BASE,
      tunW(long, fem),
      long ? 2200 : 2100,
      long ? 200 : 180,
    ),
  );
  L.push(
    part(
      'ceinture',
      beltF,
      [-0.19, 1.01, -0.16],
      [0.19, 1.08, 0.16],
      0.006,
      MATS.BELT,
      PART.BASE,
      (p) => {
        const t = ss(1.02, 1.26, p[1]);
        return [[B.CHE, t], [B.PEL, 1 - t]];
      },
      130,
      16,
    ),
  );
  if (!long) {
    L.push(
      part(
        'chausses',
        hoseF,
        [-0.21, 0.06, -0.11],
        [0.21, 0.82, 0.11],
        0.0085,
        MATS.HOSE,
        PART.BASE,
        legW,
        330,
        48,
      ),
    );
  }

  L.push(
    part(
      'souliers',
      shoeF,
      [-0.18, -0.01, -0.1],
      [0.18, 0.14, 0.2],
      0.006,
      MATS.SHOE,
      PART.BASE,
      (p) => {
        const a = ss(0.07, 0.13, p[1]);
        const l = p[0] > 0;
        return [
          [l ? B.FOL : B.FOR, 1 - a],
          [l ? B.SHL : B.SHR, a],
        ];
      },
      230,
      30,
    ),
  );
  const hd = rigid(B.HEA);
  const hb = [-0.12, 1.5, -0.16];
  const ht = [0.12, 1.8, 0.13];
  if (!fem) {
    L.push(
      part('cheveux', hairF, hb, ht, 0.0045, MATS.HAIR, PART.HAIR, hd, 1000, 44, { suit: true }),
    );
    L.push(
      part(
        'barbe',
        beardF,
        [-0.095, 1.44, -0.03],
        [0.095, 1.64, 0.135],
        0.0036,
        MATS.HAIR,
        PART.BEARD,
        hd,
        420,
        24,
        { suit: true },
      ),
    );
  } else {
    L.push(
      part(
        'cheveuxF',
        hairW,
        [-0.12, 1.5, -0.17],
        [0.12, 1.78, 0.12],
        0.0045,
        MATS.HAIR,
        PART.HAIR,
        hd,
        800,
        44,
        { suit: true },
      ),
    );
    L.push(
      part(
        'tresses',
        tresseF,
        [-0.13, 1.15, -0.06],
        [0.13, 1.63, 0.19],
        0.0045,
        MATS.HAIR,
        PART.TRESSE,
        (p) => {
          const t = ss(1.4, 1.56, p[1]);
          return [[B.HEA, t], [B.CHE, 1 - t]];
        },
        420,
        40,
      ),
    );
    L.push(
      part(
        'guimpe',
        guimpF,
        [-0.14, 1.36, -0.13],
        [0.14, 1.68, 0.135],
        0.005,
        MATS.LINEN,
        PART.GUIMPE,
        (p) => {
          const t = ss(1.44, 1.53, p[1]);
          return [[B.HEA, t], [B.CHE, 1 - t]];
        },
        420,
        40,
        { suit: true },
      ),
    );
  }

  if (!long) {
    L.push(
      part('coiffe', coifF, [-0.12, 1.46, -0.16], ht, 0.0042, MATS.LINEN, PART.COIF, hd, 560, 40, {
        suit: true,
      }),
    );
    L.push(
      part(
        'chaperon',
        hoodF((p) => body(p, 0)),
        [-0.29, 1.28, -0.22],
        [0.29, 1.79, 0.19],
        0.007,
        MATS.HAT,
        PART.HOOD,
        (p) => {
          const t = ss(1.44, 1.56, p[1]);
          return [[B.HEA, t], [B.CHE, 1 - t]];
        },
        640,
        60,
        { suit: true },
      ),
    );
    L.push(
      part(
        'chapeau',
        strawF,
        [-0.23, 1.64, -0.24],
        [0.23, 1.82, 0.22],
        0.0065,
        MATS.STRAW,
        PART.STRAWHAT,
        hd,
        300,
        40,
        { suit: true },
      ),
    );
    L.push(part('bonnet', capF, hb, ht, 0.005, MATS.HAT, PART.CAP, hd, 260, 28, { suit: true }));
    L.push(
      part(
        'tablier',
        apronF(body),
        [-0.22, 0.54, 0],
        [0.22, 1.35, 0.3],
        0.006,
        MATS.APRON,
        PART.APRON,
        tunW(false),
        260,
        36,
      ),
    );
  } else if (fem) {
    L.push(
      part(
        'voile',
        veilF,
        [-0.2, 1.27, -0.2],
        [0.2, 1.78, 0.12],
        0.0075,
        MATS.LINEN,
        PART.VEIL,
        (p) => {
          const t = ss(1.44, 1.56, p[1]);
          return [[B.HEA, t], [B.CHE, 1 - t]];
        },
        620,
        64,
        { suit: true },
      ),
    );
  } else {
    L.push(
      part('tonsure', tonsF, hb, ht, 0.0045, MATS.HAIR, PART.TONSURE, hd, 460, 40, { suit: true }),
    );
    L.push(
      part(
        'mitre',
        mitreF,
        [-0.12, 1.67, -0.13],
        [0.12, 1.88, 0.11],
        0.006,
        MATS.GOLD,
        PART.MITRE,
        hd,
        170,
        30,
        { suit: true },
      ),
    );
    L.push(
      part(
        'chape',
        capeF(body),
        [-0.36, 0.08, -0.32],
        [0.36, 1.5, 0.28],
        0.0105,
        MATS.CAPE,
        PART.CAPE,
        tunW(true),
        900,
        130,
      ),
    );
    L.push(
      part(
        'capuche',
        hoodF((p) => body(p, 0)),
        [-0.29, 1.28, -0.22],
        [0.29, 1.79, 0.19],
        0.007,
        MATS.TUNIC,
        PART.HOOD,
        (p) => {
          const t = ss(1.44, 1.56, p[1]);
          return [[B.HEA, t], [B.CHE, 1 - t]];
        },
        600,
        56,
        { suit: true },
      ),
    );
  }

  const tl =
    kind === 'court'
      ? [
        'T_MALLET', 'T_TROWEL', 'T_SHOVEL', 'T_AXE', 'T_HAMMER', 'T_HOE', 'T_STAFF', 'T_ROD',
        'T_BUCKET', 'T_PICK',
      ]
      : fem
        ? ['T_BUCKET', 'T_CANDLE', 'T_STAFF']
        : ['T_STAFF', 'T_ROD', 'T_CANDLE', 'T_CROZIER'];
  for (const k of tl) {
    for (const [mat, f, big, left] of TOOLS[k]) {
      const H = left ? HL : HR;
      L.push(
        part(
          k,
          f,
          [H[0] - 0.16, H[1] - 0.48, H[2] - 0.92],
          [H[0] + 0.16, H[1] + 0.3, H[2] + 1.12],
          big > 0.15 ? 0.0105 : 0.0075,
          mat,
          PART[k],
          rigid(left ? B.HAL : B.HAR),
          mat === MATS.WOOD ? 70 : 90,
          mat === MATS.WOOD ? 12 : 14,
          { auto: true },
        ),
      );
    }
  }

  for (const k of kind === 'court' ? ['T_BASKET', 'T_SACK', 'T_BEAM'] : fem ? ['T_BASKET'] : []) {
    for (const [mat, f] of LOADS[k]) {
      L.push(
        part(
          k,
          f,
          [-0.5, 1.38, k === 'T_BEAM' ? -1.4 : -0.42],
          [0.12, 1.88, k === 'T_BEAM' ? 1.6 : 0.32],
          0.012,
          mat,
          PART[k],
          rigid(B.CHE),
          110,
          22,
          { auto: true },
        ),
      );
    }
  }

  return L;
}

// ── Bœuf ─────────────────────────────────────────────────────────────────────
const OX = {
  by: 1.02,
  fl: [0.19, 0.86, 0.5],
  fk: [0.2, 0.47, 0.52],
  ff: [0.2, 0.06, 0.53],
  hl: [0.19, 0.92, -0.56],
  hk: [0.2, 0.52, -0.66],
  hf: [0.2, 0.06, -0.6],
};

function ox() {
  const f = (p) => {
    const q = mir(p);
    let d = ell(p, [0, 1.05, -0.02], [0.335, 0.36, 0.72]);
    d = smin(d, ell(p, [0, 1.12, 0.46], [0.27, 0.36, 0.32]), 0.16);
    d = smin(d, ell(p, [0, 1.12, -0.55], [0.29, 0.3, 0.28]), 0.14);
    d = smin(d, cone(p, [0, 1.17, 0.62], [0, 1.24, 1.08], 0.235, 0.15), 0.12);
    d = smin(d, ell(p, [0, 0.86, 0.66], [0.1, 0.2, 0.26]), 0.12);
    d = smin(d, cone(p, [0, 1.29, 1.1], [0, 1.02, 1.42], 0.135, 0.09), 0.08);
    d = smin(d, ell(p, [0, 1.0, 1.45], [0.095, 0.075, 0.085]), 0.04);
    d = smin(d, cone(q, [0.1, 1.33, 1.08], [0.245, 1.31, 1.02], 0.032, 0.016), 0.03);
    d = smin(d, cone(q, OX.fl, OX.fk, 0.125, 0.07), 0.08);
    d = smin(d, cone(q, OX.fk, OX.ff, 0.062, 0.048), 0.03);
    d = smin(d, cone(q, OX.hl, OX.hk, 0.165, 0.078), 0.09);
    d = smin(d, cone(q, OX.hk, OX.hf, 0.064, 0.048), 0.035);
    d = smin(d, cone(p, [0, 1.22, -0.8], [0, 0.62, -0.92], 0.03, 0.018), 0.03);
    d = smin(d, ell(p, [0, 0.52, -0.93], [0.035, 0.09, 0.035]), 0.02);
    return d;
  };

  const horn = (p) => {
    const q = mir(p);
    return min(
      cone(q, [0.07, 1.38, 1.09], [0.25, 1.44, 1.1], 0.034, 0.025),
      cone(q, [0.25, 1.44, 1.1], [0.34, 1.62, 1.16], 0.025, 0.006),
    );
  };

  const hoof = (p) => {
    const q = mir(p);
    return min(
      max(cone(q, OX.ff, [0.2, 0.0, 0.55], 0.054, 0.068), p[1] - 0.075, 0.0 - p[1]),
      max(cone(q, OX.hf, [0.2, 0.0, -0.58], 0.054, 0.068), p[1] - 0.075, 0.0 - p[1]),
    );
  };

  const yoke = (p) =>
    min(
      box(p, [0, 1.47, 0.84], [0.52, 0.055, 0.075], 0.03),
      box(mir(p), [0.0, 1.42, 0.84], [0.16, 0.05, 0.06], 0.02),
    );
  const lw = (p, up, lo) => {
    const k = ss(up[2] > 0 ? 0.4 : 0.44, up[2] > 0 ? 0.56 : 0.62, p[1]);
    return k;
  };

  const W = (p) => {
    const L = p[0] > 0;
    let o = [[0, 1]];
    const fr = p[2] > 0;
    const k = lw(p, fr ? OX.fl : OX.hl);
    const t =
      ss(0.95, 0.72, p[1]) *
      (fr
        ? ss(0.24, 0.36, p[2]) * ss(0.86, 0.72, p[2])
        : ss(-0.24, -0.36, p[2]) * ss(-0.88, -0.8, p[2]));
    if (p[2] < -0.78 && p[1] < 1.2 && abs(p[0]) < 0.06) {
      return [[11, 1]];
    }

    if (p[2] > 0.7) {
      const n = ss(0.7, 0.92, p[2]);
      const h = ss(1.02, 1.14, p[2]);
      return [[0, 1 - n], [1, n * (1 - h)], [2, n * h]];
    }

    if (t > 0) {
      const u = fr ? (L ? 3 : 5) : L ? 7 : 9;
      o = [[0, 1 - t], [u, t * k], [u + 1, t * (1 - k)]];
    }

    return o;
  };

  return [
    part('corps', f, [-0.42, 0, -1.02], [0.42, 1.5, 1.6], 0.017, MATS.HIDE, 0, W, 1500, 220),
    part(
      'cornes',
      horn,
      [-0.4, 1.3, 1.0],
      [0.4, 1.66, 1.22],
      0.009,
      MATS.HORN,
      0,
      rigid(2),
      130,
      26,
    ),
    part(
      'sabots',
      hoof,
      [-0.3, -0.02, -0.72],
      [0.3, 0.1, 0.66],
      0.011,
      MATS.HOOF,
      0,
      (p) => [[p[2] > 0 ? (p[0] > 0 ? 4 : 6) : p[0] > 0 ? 8 : 10, 1]],
      120,
      24,
    ),
    part(
      'joug',
      yoke,
      [-0.56, 1.3, 0.7],
      [0.56, 1.56, 0.98],
      0.013,
      MATS.WOOD,
      1,
      rigid(1),
      90,
      26,
    ),
  ];
}

// ── Cheval ───────────────────────────────────────────────────────────────────
const HO = {
  fl: [0.15, 0.98, 0.46],
  fk: [0.16, 0.55, 0.5],
  ff: [0.16, 0.06, 0.5],
  hl: [0.15, 1.02, -0.52],
  hk: [0.16, 0.58, -0.64],
  hf: [0.16, 0.06, -0.6],
};

function horse() {
  const f = (p) => {
    const q = mir(p);
    let d = ell(p, [0, 1.15, -0.02], [0.265, 0.29, 0.66]);
    d = smin(d, ell(p, [0, 1.17, 0.42], [0.22, 0.3, 0.27]), 0.14);
    d = smin(d, ell(p, [0, 1.2, -0.48], [0.25, 0.27, 0.27]), 0.14);
    d = smin(d, cone(p, [0, 1.27, 0.52], [0, 1.72, 0.86], 0.2, 0.105), 0.12);
    d = smin(d, cone(p, [0, 1.76, 0.88], [0, 1.44, 1.22], 0.105, 0.062), 0.06);
    d = smin(d, ell(p, [0, 1.42, 1.24], [0.06, 0.058, 0.065]), 0.04);
    d = smin(d, cone(q, [0.045, 1.83, 0.86], [0.055, 1.94, 0.87], 0.026, 0.008), 0.02);
    d = smin(d, cone(q, HO.fl, HO.fk, 0.105, 0.055), 0.08);
    d = smin(d, cone(q, HO.fk, HO.ff, 0.048, 0.038), 0.025);
    d = smin(d, cone(q, HO.hl, HO.hk, 0.145, 0.062), 0.09);
    d = smin(d, cone(q, HO.hk, HO.hf, 0.052, 0.038), 0.03);
    return d;
  };

  const mane = (p) => {
    let d = max(
      cone(p, [0, 1.42, 0.44], [0, 1.86, 0.8], 0.125, 0.085),
      abs(p[0]) - 0.035 - 0.01 * sin(p[1] * 60),
    );
    d = min(d, cone(p, [0, 1.3, -0.72], [0, 0.55, -0.92], 0.055, 0.045) + 0.008 * sin(p[0] * 120));
    return smin(d, ell(p, [0, 1.8, 0.94], [0.03, 0.07, 0.05]), 0.02);
  };

  const hoof = (p) => {
    const q = mir(p);
    return min(
      max(cone(q, HO.ff, [0.16, 0.0, 0.52], 0.046, 0.062), p[1] - 0.085, 0.0 - p[1]),
      max(cone(q, HO.hf, [0.16, 0.0, -0.58], 0.046, 0.062), p[1] - 0.085, 0.0 - p[1]),
    );
  };

  const W = (p) => {
    const L = p[0] > 0;
    const fr = p[2] > 0;
    const up = fr ? HO.fl : HO.hl;
    const k = ss(fr ? 0.48 : 0.5, fr ? 0.64 : 0.68, p[1]);
    const t =
      ss(1.05, 0.84, p[1]) *
      (fr ? ss(0.22, 0.34, p[2]) * ss(0.8, 0.68, p[2]) : ss(-0.22, -0.34, p[2]));
    if (
      p[2] < -0.7 &&
      abs(p[0]) < 0.07 &&
      p[1] < 1.4 &&
      p[1] > 0.4 &&
      hypot(p[0], p[2] + 0.8) < 0.16
    ) {
      return [[11, 1]];
    }

    if (p[2] > 0.5 && p[1] > 1.2) {
      const n = ss(0.5, 0.74, p[2]);
      const h = ss(0.86, 0.98, p[2]);
      return [[0, 1 - n], [1, n * (1 - h)], [2, n * h]];
    }

    if (t > 0) {
      const u = fr ? (L ? 3 : 5) : L ? 7 : 9;
      return [[0, 1 - t], [u, t * k], [u + 1, t * (1 - k)]];
    }

    return [[0, 1]];
  };

  return [
    part('corps', f, [-0.36, 0, -0.9], [0.36, 2.0, 1.4], 0.016, MATS.HIDE, 0, W, 1450, 210),
    part(
      'crins',
      mane,
      [-0.16, 0.4, -1.02],
      [0.16, 2.0, 1.1],
      0.0125,
      MATS.HAIR,
      0,
      (p) =>
        p[2] < -0.3
          ? [[11, 1]]
          : p[2] > 0.84
            ? [[2, 1]]
            : (() => {
                const n = ss(0.42, 0.7, p[2]);
                return [[0, 1 - n], [1, n]];
              })(),
      260,
      50,
    ),
    part(
      'sabots',
      hoof,
      [-0.26, -0.02, -0.72],
      [0.26, 0.11, 0.66],
      0.0105,
      MATS.HOOF,
      0,
      (p) => [[p[2] > 0 ? (p[0] > 0 ? 4 : 6) : p[0] > 0 ? 8 : 10, 1]],
      110,
      22,
    ),
  ];
}

// ── Décimation des maillages réels et colonnes de la table des visages ───────
/**
 * Réduit un maillage en gardant les zones qui bougent (mâchoire, paupières) ; rend les indices
 * d'origine.
 */
function reduit(m, tris, ex, err) {
  const n = m.src.length;
  const P = Float32Array.from(m.P);
  const I = Uint32Array.from(m.I);
  if (m.I.length <= tris * 3) {
    return I;
  }

  const na = 3 + (ex ? 6 : 0);
  const A = new Float32Array(n * na);
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 3; c++) {
      A[i * na + c] = m.N[i * 3 + c];
    }

    if (ex) {
      for (let c = 0; c < 3; c++) {
        A[i * na + 3 + c] = ex[0][m.src[i] * 3 + c];
        A[i * na + 6 + c] = ex[1][m.src[i] * 3 + c];
      }
    }
  }

  const w = [0.03, 0.03, 0.03, ...(ex ? [5, 5, 5, 9, 9, 9] : [])];
  const [o] = MeshoptSimplifier.simplifyWithAttributes(I, P, 3, A, na, w, null, tris * 3, err, []);
  return o;
}

let COL = null;
const proche = (list, P, p) => {
  let b = 0;
  let d = 1e9;
  for (const [c, v] of list) {
    const x = P[v * 3] - p[0];
    const y = P[v * 3 + 1] - p[1];
    const z = P[v * 3 + 2] - p[2];
    const q = x * x + y * y + z * z;
    if (q < d) {
      d = q;
      b = c;
    }
  }

  return b;
};

/**
 * Table commune : une colonne par sommet de la tête la plus fine, calculée sur la tête d'homme pour
 * les deux.
 */
function colonnes() {
  if (COL) {
    return COL;
  }

  const map = new Map();
  const src = [];
  for (const q of tete('h')) {
    if (q.oeil != null) {
      continue;
    }

    const I = reduit(q.mesh, q.tn, q.ex, 0.02);
    for (const i of I) {
      const v = q.mesh.src[i];
      if (!map.has(v)) {
        map.set(v, src.length);
        src.push(v);
      }
    }
  }

  COL = { map, src, n: src.length + 2, oeil: [src.length, src.length + 1] };
  COL.peau = src.map((v, c) => [c, v]).filter(([c, v]) => VIS.tete.mat[v] === 0);
  return COL;
}

export function table() {
  const C = colonnes();
  const n = C.n;
  const T = VIS.tete;
  const nv = VIS.vars.length;
  const ne = VIS.expr.length;
  const D = new Int16Array((nv + ne) * n * 3);
  const N = new Int8Array(nv * n * 3);
  const Bs = new Int16Array(2 * n * 3);
  const i16 = (x) => max(-32767, min(32767, round(x)));
  for (let c = 0; c < C.src.length; c++) {
    for (let k = 0; k < 3; k++) {
      const v = C.src[c] * 3 + k;
      for (let i = 0; i < nv; i++) {
        D[(i * n + c) * 3 + k] = i16(T.V[i][v] * 2e5);
        N[(i * n + c) * 3 + k] = round(T.VN[i][v] * 127);
      }

      for (let e = 0; e < ne; e++) {
        D[((nv + e) * n + c) * 3 + k] = i16(T.E[e][v] * 2e5);
      }

      Bs[c * 3 + k] = i16(T.P.h[v] * 12000);
      Bs[(n + c) * 3 + k] = i16(T.P.f[v] * 12000);
    }
  }

  for (let o = 0; o < 2; o++) {
    for (let k = 0; k < 3; k++) {
      const c = C.oeil[o];
      const sg = o && !k ? -1 : 1;
      for (let i = 0; i < nv; i++) {
        const b = VIS.yeux[VIS.vars[i][1] === 'male' ? 'h' : 'f'];
        D[(i * n + c) * 3 + k] = i16((VIS.yeuxv[i][o][k] - b[k] * sg) * 2e5);
        N[(i * n + c) * 3 + 2] = 127;
      }

      Bs[c * 3 + k] = i16(VIS.yeux.h[k] * sg * 12000);
      Bs[(n + c) * 3 + k] = i16(VIS.yeux.f[k] * sg * 12000);
    }
  }

  const b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
  return { n, vars: VIS.vars, expr: VIS.expr, yeux: VIS.yeux, D: b64(D), N: b64(N), B: b64(Bs) };
}

// ── Assemblage ───────────────────────────────────────────────────────────────
function build(list, sexe) {
  const out = [[], [], []];
  const occ = list
    .filter((q) => q.bit === 0 && q.f && q.oeil == null && !/^(dents|langue|main)/.test(q.name))
    .map((q) => q.f);
  const AO = (p, n, self) => {
    let o = 0;
    for (const h of [0.02, 0.05, 0.1, 0.18]) {
      const q = [p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h];
      let d = self ? self(q) : 9;
      for (const f of occ) {
        d = min(d, f(q));
      }

      o += max(0, h - max(d, -0.02)) / h;
    }

    return clamp(1 - o * 0.22);
  };

  const C = sexe ? colonnes() : null;
  const PS = sexe && VIS.tete.P[sexe];
  for (const q of list) {
    if (q.mesh) {
      [q.tn, q.tf, q.oeil != null || /^(dents|langue|main)/.test(q.name) ? 0 : 26].forEach(
        (t, l) => {
          let I;
          if (q.oeil != null) {
            if (l > 1) {
              return;
            }

            I = Uint32Array.from(q.mesh.I);
            if (l === 1) {
              I = reduit(q.mesh, 24, null, 0.4);
            }
          } else {
            if (!t) {
              return;
            }

            if (/^(tete|dents|langue)$/.test(q.name)) {
              const h = tete('h').find((x) => x.name === q.name);
              I = reduit(h.mesh, t, q.ex, [q.err || 0.03, 0.3, 1][l]);
            } else {
              if (!q.mesh.src.length) {
                q.mesh.src = Array.from({ length: q.mesh.P.length / 3 }, (_, i) => -1 - i);
              }

              I = reduit(q.mesh, t, null, [q.err || 0.03, 0.3, 1][l]);
            }
          }

          const map = new Map();
          const P = [];
          const N = [];
          const J2 = [];
          const src = [];
          for (const i of I) {
            let k = map.get(i);
            if (k === undefined) {
              map.set(i, (k = src.length));
              src.push(q.mesh.src[i]);
              for (let c = 0; c < 3; c++) {
                P.push(q.mesh.P[i * 3 + c]);
                N.push(q.mesh.N[i * 3 + c]);
              }
            }

            J2.push(k);
          }

          out[l].push({ q, P: Float32Array.from(P), N, I: Uint32Array.from(J2), src, l });
        },
      );
      continue;
    }

    let lo = q.lo;
    let hi = q.hi;
    if (q.auto) {
      let a = [9, 9, 9];
      let b = [-9, -9, -9];
      const s = 0.02;
      for (let x = lo[0]; x < hi[0]; x += s) {
        for (let y = lo[1]; y < hi[1]; y += s) {
          for (let z = lo[2]; z < hi[2]; z += s) {
            if (q.f([x, y, z]) < s) {
              a = [min(a[0], x), min(a[1], y), min(a[2], z)];
              b = [max(b[0], x), max(b[1], y), max(b[2], z)];
            }
          }
        }
      }

      lo = a.map((x) => x - s * 1.6);
      hi = b.map((x) => x + s * 1.6);
    }

    const m = meshSDF(q.f, lo, hi, q.h);
    [q.tn, q.tf, max(4, round(q.tf * 0.27))].forEach((t, l) => {
      if (l === 2 && /^(ceinture|T_CANDLE|T_BUCKET|barbe|tresses|guimpe)$/.test(q.name)) {
        return;
      }

      const s = simp(m, t, [0.05, 0.4, 1][l]);
      if (s.I.length) {
        out[l].push({ q, ...s, l });
      }
    });
  }

  return out.map((parts) => {
    let nv = 0;
    let ni = 0;
    for (const s of parts) {
      nv += s.P.length / 3;
      ni += s.I.length;
    }

    const P = new Int16Array(nv * 3);
    const N = new Int8Array(nv * 4);
    const A = new Uint8Array(nv * 4);
    const W = new Uint8Array(nv * 8);
    const CO = new Uint16Array(nv);
    const I = new Uint16Array(ni);
    let v = 0;
    let k = 0;
    const info = {};
    for (const s of parts) {
      const v0 = v;
      for (let i = 0; i < s.P.length; i += 3) {
        const p = [s.P[i], s.P[i + 1], s.P[i + 2]];
        const n = s.N ? [s.N[i], s.N[i + 1], s.N[i + 2]] : grad(s.q.f, p, 0.003);
        const id = s.src ? s.src[i / 3] : -1;
        for (let j = 0; j < 3; j++) {
          P[v * 3 + j] = round(p[j] * 12000);
          N[v * 4 + j] = round(clamp(n[j], -1, 1) * 127);
        }

        A[v * 4] = s.q.matV ? s.q.matV(id) : s.q.mat;
        A[v * 4 + 1] = s.q.bit;
        A[v * 4 + 3] = s.l ? 0 : s.q.fw || 0;
        A[v * 4 + 2] = round(
          255 *
            (s.q.oeil != null || /^(dents|langue)$/.test(s.q.name)
              ? 0.8
              : AO(p, n, /^main/.test(s.q.name) ? null : s.q.f)),
        );
        if (C && s.l < 2) {
          if (s.q.oeil != null) {
            CO[v] = (C.oeil[s.q.oeil] + 1) | 0x8000;
          } else if (s.src && id >= 0) {
            CO[v] = C.map.has(id) ? C.map.get(id) + 1 : (proche(C.peau, PS, p) + 1) | 0x8000;
          } else if (s.q.suit) {
            CO[v] = (proche(C.peau, PS, p) + 1) | 0x8000;
          }
        }

        let w = s.q
          .W(p)
          .filter((x) => x[1] > 0.01)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 4);
        const t = w.reduce((a, x) => a + x[1], 0) || 1;
        let left = 255;
        w.forEach((x, j) => {
          const q = j === w.length - 1 ? left : round((x[1] / t) * 255);
          left -= q;
          W[v * 8 + j] = x[0];
          W[v * 8 + 4 + j] = q;
        });
        v++;
      }

      for (const i of s.I) {
        I[k++] = v0 + i;
      }

      info[s.q.name] = (info[s.q.name] || 0) + s.I.length / 3;
    }

    const b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
    return { nv, ni, info, P: b64(P), N: b64(N), A: b64(A), W: b64(W), C: b64(CO), I: b64(I) };
  });
}

const t0 = Date.now();
const only = process.argv[2];
const res = { J, PART, MATS };
const defs = {
  court: () => human('court'),
  long: () => human('long'),
  femme: () => human('femme'),
  boeuf: ox,
  cheval: horse,
};
if (only) {
  res[only] =
    only === 'visages'
      ? [table()]
      : build(defs[only](), { court: 'h', long: 'h', femme: 'f' }[only]);
  fs.mkdirSync('.cache', { recursive: true });
  fs.writeFileSync(`.cache/gens_${only}.json`, JSON.stringify(res[only]));
  console.log(
    only,
    Date.now() - t0,
    'ms',
    only === 'visages'
      ? res[only][0].n + ' colonnes'
      : JSON.stringify(res[only].map((l) => [l.nv, l.ni / 3])),
    JSON.stringify(res[only][0].info || ''),
    JSON.stringify(res[only][1]?.info || ''),
  );
} else {
  for (const k in defs) {
    res[k] = JSON.parse(fs.readFileSync(`.cache/gens_${k}.json`));
  }

  fs.mkdirSync('assets', { recursive: true });
  for (const k in defs) {
    for (const l of res[k]) {
      delete l.info;
    }
  }

  res.visages = JSON.parse(fs.readFileSync('.cache/gens_visages.json'))[0];
  delete res.J;
  fs.writeFileSync('assets/gens.json', JSON.stringify(res));
  console.log('assets/gens.json', (fs.statSync('assets/gens.json').size / 1024) | 0, 'Ko');
}
