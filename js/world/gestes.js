// Gestes des bâtisseurs : cinématique inverse et cycles animés, calculés une fois puis rangés dans
// une texture d'os.
// Repère du personnage : +z devant lui, +x à sa gauche, sol à y=0.
const { sin, cos, PI, abs, max, min, floor, hypot, sqrt } = Math;
const TAU = PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0],
];
const len = (a) => hypot(a[0], a[1], a[2]);
const nrm = (a) => {
  const l = len(a) || 1e-9;
  return [a[0] / l, a[1] / l, a[2] / l];
};

const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
// matrices 3×3 en colonnes
const mm = (A, B) => {
  const liste = new Array(9);
  for (let c = 0; c < 3; c++) {
    for (let r = 0; r < 3; r++) {
      liste[c * 3 + r] = A[r] * B[c * 3] + A[3 + r] * B[c * 3 + 1] + A[6 + r] * B[c * 3 + 2];
    }
  }

  return liste;
};

const mv = (A, v) => [
  A[0] * v[0] + A[3] * v[1] + A[6] * v[2], A[1] * v[0] + A[4] * v[1] + A[7] * v[2],
  A[2] * v[0] + A[5] * v[1] + A[8] * v[2],
];
const tr = (A) => [A[0], A[3], A[6], A[1], A[4], A[7], A[2], A[5], A[8]];
const rx = (angle) => {
  const cosinus = cos(angle);
  const sinus = sin(angle);
  return [1, 0, 0, 0, cosinus, sinus, 0, -sinus, cosinus];
};

const ry = (angle) => {
  const cosinus = cos(angle);
  const sinus = sin(angle);
  return [cosinus, 0, -sinus, 0, 1, 0, sinus, 0, cosinus];
};

const rz = (angle) => {
  const cosinus = cos(angle);
  const sinus = sin(angle);
  return [cosinus, sinus, 0, -sinus, cosinus, 0, 0, 0, 1];
};

/** tangage (penché en avant), lacet (tourné à gauche), roulis. */
const eu = (e) =>
  e ? mm(ry(e[1] || 0), mm(rx(e[0] || 0), rz(e[2] || 0))) : [1, 0, 0, 0, 1, 0, 0, 0, 1];
const fr = (d, n) => {
  const q = nrm(sub(n, mul(d, dot(n, d))));
  const normale = cross(d, q);
  return [...d, ...q, ...normale];
};

export const J = {
  pelvis: [0, 0.94, 0],
  spine: [0, 1.08, -0.005],
  neck: [0, 1.465, -0.015],
  sh: [0.17, 1.378, -0.012],
  el: [0.2675, 1.11, -0.018],
  wr: [0.363, 0.874, 0.012],
  hd: [0.396, 0.788, 0.024],
  hip: [0.092, 0.905, 0],
  kn: [0.102, 0.495, 0.012],
  an: [0.108, 0.085, -0.018],
  grip: [0.3845, 0.78, 0.0246],
  toe: [0.118, 0.03, 0.13],
};
const side = (p, s) => [p[0] * s, p[1], p[2]];

/** Membre à deux os : position du coude ou du genou pour atteindre t. */
function ik(a, t, L1, L2, pole) {
  let d = sub(t, a);
  let D = len(d);
  const m = (L1 + L2) * 0.998;
  const lo = abs(L1 - L2) * 1.05 + 0.02;
  const u = nrm(d);
  D = clamp(D, lo, m);
  const x = (L1 * L1 - L2 * L2 + D * D) / (2 * D);
  const racine = sqrt(max(0, L1 * L1 - x * x));
  let b = sub(pole, mul(u, dot(pole, u)));
  b = len(b) < 1e-4 ? [0, 0, 1] : nrm(b);
  return {
    mid: add(a, add(mul(u, x), mul(b, racine))),
    end: add(a, mul(u, D)),
    n: nrm(cross(u, b)),
  };
}

const LA1 = len(sub(J.el, J.sh));
const LA2 = len(sub(J.wr, J.el));
const LL1 = len(sub(J.kn, J.hip));
const LL2 = len(sub(J.an, J.kn));
/** Place de l'épaule (s : 1 gauche, -1 droite) d'un corps dans la pose o, avancée de d. */
export const epaule = (o, s, d = [0, 0, 0]) => {
  const Rp = eu(o.pr);
  const sp = add(o.p || J.pelvis, mv(Rp, sub(J.spine, J.pelvis)));
  return add(sp, mv(mm(Rp, eu(o.s)), sub(add(side(J.sh, s), d), J.spine)));
};

/** Longueur du bras, de l'épaule au poignet. */
export const BRAS = LA1 + LA2;
/**
 * Où doit être le poignet pour que la main (s : 1 gauche, -1 droite) serre g, le manche allant vers
 * ax et l'avant-bras venant à l'opposé de dn.
 */
export const poignet = (g, ax, dn, s) => {
  const a = nrm(ax);
  const y = mul(nrm(sub(dn, mul(a, dot(dn, a)))), -1);
  return sub(g, mv([...cross(y, a), ...y, ...a], sub(side(J.grip, s), side(J.wr, s))));
};

const restN = (a, m, e, pole) =>
  nrm(cross(nrm(sub(e, a)), nrm(sub(pole, mul(nrm(sub(e, a)), dot(pole, nrm(sub(e, a))))))));

/** Résout une pose et écrit les 15 matrices (3 lignes × 4) dans out. */
export function solve(o, out, off = 0) {
  const put = (b, R, pos, rest) => {
    const t = sub(pos, mv(R, rest));
    const k = off + b * 12;
    for (let r = 0; r < 3; r++) {
      out[k + r * 4] = R[r];
      out[k + r * 4 + 1] = R[3 + r];
      out[k + r * 4 + 2] = R[6 + r];
      out[k + r * 4 + 3] = t[r];
    }
  };

  const Rp = eu(o.pr);
  const pp = o.p || J.pelvis;
  put(0, Rp, pp, J.pelvis);
  const sp = add(pp, mv(Rp, sub(J.spine, J.pelvis)));
  const Rc = mm(Rp, eu(o.s));
  put(1, Rc, sp, J.spine);
  const nk = add(sp, mv(Rc, sub(J.neck, J.spine)));
  const Rh = mm(Rc, eu(o.h));
  put(2, Rh, nk, J.neck);
  const toC = (p) => add(sp, mv(Rc, sub(p, J.spine)));
  for (const [s, a, b0] of [[1, o.hl, 3], [-1, o.hr, 6]]) {
    const rs = side(J.sh, s);
    const re = side(J.el, s);
    const rw = side(J.wr, s);
    const rg = side(J.grip, s);
    const rn = restN(rs, re, rw, [0, 0, -1]);
    const S = a.S || toC(add(rs, a.sh || [0, 0, 0]));
    let mid;
    let end;
    let n;
    let Rhand = null;
    if (a.sw !== undefined) {
      const Ru = mm(Rc, mm(rz(s * (a.ab || 0.1)), mm(ry(s * (a.tw || 0)), rx(-a.sw))));
      const u = mv(Ru, [0, -1, 0]);
      const f = mv(mm(Ru, rx(-(a.fx || 0.2))), [0, -1, 0]);
      mid = add(S, mul(u, LA1));
      end = add(mid, mul(f, LA2));
      n = mv(Ru, [1, 0, 0]);
    } else {
      let pole = a.pole || [s * 0.5, -0.55, -0.7];
      const X = (p) => (a.c ? toC(p) : p);
      if (a.c) {
        pole = mv(Rc, pole);
      }

      if (a.w) {
        ({ mid, end, n } = ik(S, X(a.w), LA1, LA2, pole));
      } else {
        const g = X(a.g);
        const ax = nrm(a.c ? mv(Rc, a.ax) : a.ax);
        let dn = a.dn ? (a.c ? mv(Rc, a.dn) : a.dn) : sub(g, S);
        for (let k = 0; k < 4; k++) {
          const y = mul(nrm(sub(dn, mul(ax, dot(dn, ax)))), -1);
          const x = cross(y, ax);
          Rhand = [...x, ...y, ...ax];
          const w = sub(g, mv(Rhand, sub(rg, rw)));
          ({ mid, end, n } = ik(S, w, LA1, LA2, pole));
          if (a.dn) {
            break;
          }

          dn = sub(end, mid);
        }
      }
    }

    const F = nrm(sub(end, mid));
    const U = nrm(sub(mid, S));
    put(b0, mm(fr(U, n), tr(fr(nrm(sub(re, rs)), rn))), S, rs);
    const Rf = mm(fr(F, n), tr(fr(nrm(sub(rw, re)), rn)));
    put(b0 + 1, Rf, mid, re);
    put(b0 + 2, Rhand || mm(Rf, eu(a.wr)), end, rw);
  }

  for (const [s, f, b0] of [[1, o.fl, 9], [-1, o.fr, 12]]) {
    const rh = side(J.hip, s);
    const rk = side(J.kn, s);
    const ra = side(J.an, s);
    const H = add(pp, mv(Rp, sub(rh, J.pelvis)));
    const t = s * (f.t ?? 0.18);
    const pole = f.pole || [sin(t + (o.pr?.[1] || 0) * 0.5) + s * 0.06, 0, cos(t)];
    const rn = restN(rh, rk, ra, [0, 0, 1]);
    const q = ik(H, f.p, LL1, LL2, pole);
    put(b0, mm(fr(nrm(sub(q.mid, H)), q.n), tr(fr(nrm(sub(rk, rh)), rn))), H, rh);
    put(b0 + 1, mm(fr(nrm(sub(q.end, q.mid)), q.n), tr(fr(nrm(sub(ra, rk)), rn))), q.mid, rk);
    put(b0 + 2, mm(ry(t), rx(f.a || 0)), q.end, ra);
  }
}

/**
 * Piste d'animation cyclique : [[instant, valeur, courbe]...] ; courbe i = accéléré (frappe), o =
 * amorti, l = linéaire.
 */
const K = (u, liste) => {
  u -= floor(u);
  let i = liste.length - 1;
  for (let k = 0; k < liste.length; k++) {
    if (u >= liste[k][0]) {
      i = k;
    }
  }

  const a = liste[i];
  const b = liste[(i + 1) % liste.length];
  if (u < liste[0][0]) {
    i = liste.length - 1;
  }

  let t0 = a[0];
  let t1 = b[0];
  let x = u;
  if (t1 <= t0) {
    t1 += 1;
  }

  if (x < t0) {
    x += 1;
  }

  let t = clamp((x - t0) / (t1 - t0));
  const e = b[2];
  t = e === 'i' ? t * t : e === 'o' ? 1 - (1 - t) * (1 - t) : e === 'l' ? t : t * t * (3 - 2 * t);
  return typeof a[1] === 'number'
    ? lerp(a[1], b[1], t)
    : a[1].map((q, rang) => lerp(q, b[1][rang], t));
};

const s1 = (u, p = 0) => sin((u + p) * TAU);
const c1 = (u, p = 0) => cos((u + p) * TAU);
const FL = (x = 0.115, z = 0.03, t = 0.2) => ({ p: [x, 0.085, z], t });
const FR = (x = 0.125, z = -0.05, t = 0.25) => ({ p: [-x, 0.085, z], t });
const hang = (sw = 0.03, fx = 0.28, ab = 0.1) => ({ sw, fx, ab });

/**
 * Le pied incliné de a, la pointe restant où elle est posée : hauteur et avancée de la cheville.
 */
const TALON = 0.085;
const POINTE = 0.148;
const leve = (angle) => [
  TALON * cos(angle) + POINTE * sin(angle), POINTE * (1 - cos(angle)) + TALON * sin(angle),
];
/** Jambes de marche : pied au sol sans glissement, déroulé du talon à l'orteil. */
export function legs(
  u,
  { S = 1.2, st = 0.62, back = 0.58, lift = 0.1, w = 0.088, t = 0.12, up = 0 } = {},
) {
  const foot = (ph, s) => {
    ph -= floor(ph);
    const L = S * st;
    const zf = L * (1 - back);
    const zb = -L * back;
    const k = clamp(S / 1.2, 0.35, 1.2);
    const [y1, z1] = leve(0.72 * k);
    let z;
    let y;
    let a;
    if (ph < st) {
      const q = ph / st;
      const progres = smooth(0.6, 1, q);
      const hs = 1 - smooth(0, 0.16, q);
      const [yl, zl] = leve(0.72 * progres * k);
      z = lerp(zf, zb, q) + zl;
      y = yl + 0.012 * hs * k;
      a = (0.72 * progres - 0.24 * hs) * k;
    } else {
      const q = (ph - st) / (1 - st);
      const e = q * q * (3 - 2 * q);
      z = lerp(zb + z1, zf, e);
      y =
        TALON +
        (y1 - TALON) * (1 - smooth(0, 0.7, q)) +
        lift * sin(PI * min(1, q * 1.05)) +
        0.012 * k * smooth(0.8, 1, q);
      a = lerp(0.72, -0.24, smooth(0, 0.8, q)) * k;
    }

    return { p: [s * w, y + up, z], a, t };
  };

  return { fl: foot(u, 1), fr: foot(u + 0.5, -1) };
}

function gait(u, options = {}) {
  const { lean = 0.05, arms = 0.42, bob = 0.017, sway = 0.02, yaw = 0.11, S = 1.2 } = options;
  const c = c1(u);
  const k = clamp(S / 1.2, 0.3, 1.2);
  const y = 0.905 - 0.02 * k + bob * cos((u - 0.31) * 2 * TAU);
  return {
    p: [sway * c1(u, -0.31), y - (options.drop || 0), -0.01],
    pr: [lean * 0.4, -yaw * c * k, 0.025 * c1(u, -0.31)],
    s: [lean * 0.6, yaw * 1.9 * c * k, -0.03 * c1(u, -0.31)],
    h: [-0.03, -yaw * 0.9 * c * k, 0],
    hl: { sw: 0.05 - arms * c * k, fx: 0.32 + 0.16 * (1 - c) * k, ab: 0.1 },
    hr: { sw: 0.05 + arms * c * k, fx: 0.32 + 0.16 * (1 + c) * k, ab: 0.1 },
    ...legs(u, options),
  };
}

/** Deux paumes ouvertes, droit devant, doigts en l'air. */
const paumes = (y, z) => ({
  hl: { g: [0.165, y, z], ax: [-1, 0, 0], dn: [0, 1, 0.18], pole: [0.8, -0.6, -0.1] },
  hr: { g: [-0.165, y, z], ax: [1, 0, 0], dn: [0, 1, 0.18], pole: [-0.8, -0.6, -0.1] },
});
/**
 * Outil tenu à deux mains : g = prise de la main droite, ax = direction du manche, d2 = écart de la
 * main gauche.
 */
const two = (g, ax, d2, dn, options = {}) => {
  const a = nrm(ax);
  return {
    hr: { g, ax: a, dn, pole: options.pr || [-0.7, -0.6, -0.3] },
    hl: { g: add(g, mul(a, d2)), ax: a, pole: options.pl || [0.7, -0.6, -0.3] },
  };
};

// nom : [durée d'un cycle (s), pose(u), vitesse de déplacement (m/s)]
export const CLIPS = {
  joueur: [
    1,
    () => ({
      p: [0, 0.915, 0],
      pr: [0, 0, 0],
      s: [0.03, 0, 0],
      h: [0, 0, 0],
      hl: hang(),
      hr: hang(),
      fl: FL(),
      fr: FR(),
    }),
  ], // réécrit à chaque image par la marche (js/recit/marche.js)
  repos: [
    6.4,
    (u) => ({
      p: [0.022 * s1(u), 0.928 + 0.003 * c1(u * 2), -0.005],
      pr: [0, 0.04 * s1(u, 0.1), 0.02 * s1(u)],
      s: [0.03 + 0.01 * s1(u * 3), 0.03 * s1(u, 0.3), -0.03 * s1(u)],
      h: [
        0.03 + 0.04 * s1(u * 2, 0.2),
        0.34 * K(u, [ [0, -0.2], [0.18, 0.7], [0.42, 0.6], [0.55, -0.8], [0.8, -0.7], ]), 0,
      ],
      hl: hang(0.04 + 0.02 * s1(u), 0.3, 0.12),
      hr: hang(0.02 - 0.02 * s1(u), 0.36, 0.11),
      fl: FL(),
      fr: FR(),
    }),
  ],
  parle: [
    5.2,
    (u) => ({
      p: [-0.02 * s1(u), 0.926, 0],
      pr: [0, 0.06 * s1(u), -0.015 * s1(u)],
      s: [0.05, 0.1 * s1(u, 0.2), 0],
      h: [0.06 * s1(u * 3), 0.12 * s1(u * 2), 0.05 * s1(u)],
      hr: {
        sw: K(u, [[0, 0.35], [0.15, 0.75], [0.28, 0.55], [0.42, 0.9], [0.6, 0.5], [0.8, 0.4]]),
        fx: K(u, [[0, 1.2], [0.15, 1.0], [0.28, 1.45], [0.42, 0.9], [0.6, 1.5], [0.8, 1.3]]),
        ab: 0.22,
        tw: 0.3,
        wr: [0, 0, 0.3 * s1(u * 2)],
      },
      hl: hang(0.12 + 0.1 * s1(u), 0.75 + 0.2 * s1(u, 0.3), 0.14),
      fl: FL(0.12, 0.05),
      fr: FR(0.12, -0.03),
    }),
  ],
  montre: [
    6,
    (u) => {
      const e = K(u, [[0, 0], [0.16, 1], [0.55, 1], [0.72, 0.1], [0.9, 0]]);
      return {
        p: [0.015, 0.926, 0],
        pr: [0, -0.1 * e, 0],
        s: [0.02, -0.18 * e, 0],
        h: [-0.16 * e, -0.12 * e + 0.2 * s1(u) * (1 - e), 0],
        hr: {
          sw: lerp(0.12, 1.95 + 0.08 * s1(u * 3), e),
          fx: lerp(0.5, 0.14, e),
          ab: lerp(0.12, 0.22, e),
        },
        hl: { sw: 0.1, fx: 1.7, ab: 0.5, tw: 0.75 },
        fl: FL(0.13, 0.06),
        fr: FR(0.12, -0.05),
      };
    },
  ],
  marche: [1.08, (u) => gait(u), 1.11],
  flane: [1.3, (u) => gait(u, { S: 0.88, arms: 0.3, lean: 0.02, lift: 0.07, back: 0.55 }), 0.68],
  /** D'un bon pas, pour aller d'un endroit à l'autre. */
  va: [0.98, (u) => gait(u, { S: 1.44, arms: 0.46, lift: 0.11, bob: 0.02, st: 0.6 }), 1.469],
  /** Au petit trot : les deux pieds quittent le sol entre deux appuis. */
  court: [
    0.7,
    (u) => {
      const g = gait(u, {
        S: 2.16,
        st: 0.36,
        back: 0.56,
        arms: 0.62,
        lean: 0.26,
        lift: 0.2,
        yaw: 0.13,
        drop: 0.03,
        bob: 0,
      });
      g.p[1] -= 0.028 * cos((u - 0.18) * 2 * TAU);
      g.hl.fx = 1.25;
      g.hr.fx = 1.25;
      g.hl.sw *= 0.8;
      g.hr.sw *= 0.8;
      return g;
    },
    3.086,
  ],
  /** Des petits pas sur place, pour se tourner. */
  pietine: [
    0.92,
    (u) =>
      gait(u, {
        S: 0.05,
        st: 0.66,
        arms: 0.1,
        yaw: 0.03,
        sway: 0.024,
        bob: 0.006,
        lean: 0.02,
        lift: 0.055,
      }),
    0.054,
  ],
  presse: [0.86, (u) => gait(u, { S: 1.32, arms: 0.6, lean: 0.16, lift: 0.13, drop: 0.015 }), 1.53],
  porte: [
    1.16,
    (u) => {
      const g = gait(u, { S: 1.02, lean: 0.1, arms: 0.3, drop: 0.012 });
      g.s = [0.05, 0.05 * c1(u), 0.06];
      g.h = [0.02, 0.05, 0.1];
      g.hr = { c: 1, w: [-0.3, 1.565, 0.1], pole: [-0.8, -0.6, 0.15] };
      return g;
    },
    0.88,
  ],
  seau: [
    1.12,
    (u) => {
      const g = gait(u, { S: 1.02, lean: 0.05, arms: 0.3 });
      g.s[2] = 0.1;
      g.h[2] = -0.05;
      g.hr = { sw: 0.02 + 0.06 * c1(u), fx: 0.1, ab: 0.16 };
      g.hl = { sw: -0.25 * c1(u), fx: 0.3, ab: 0.42 };
      return g;
    },
    0.91,
  ],
  brouette: [
    1.14,
    (u) => {
      const g = gait(u, { S: 1.05, lean: 0.3, drop: 0.02, sway: 0.015, yaw: 0.06 });
      const y = 0.64 + 0.008 * s1(u * 2);
      g.hl = { g: [0.3, y, 0.2], ax: [0, -0.12, 1], pole: [0.4, 0.1, -1] };
      g.hr = { g: [-0.3, y, 0.2], ax: [0, -0.12, 1], pole: [-0.4, 0.1, -1] };
      g.h = [-0.22, 0, 0];
      return g;
    },
    0.92,
  ],
  bayart: [
    1.18,
    (u) => {
      const g = gait(u, { S: 0.96, lean: 0.07, drop: 0.012, sway: 0.014, yaw: 0.05 });
      const y = 0.7 + 0.008 * s1(u * 2);
      g.hl = { g: [0.29, y, 0.05], ax: [0, 0, 1], pole: [0.5, 0, -1] };
      g.hr = { g: [-0.29, y, 0.05], ax: [0, 0, 1], pole: [-0.5, 0, -1] };
      g.h = [-0.05, 0, 0];
      return g;
    },
    0.81,
  ],
  // Taille de pierre : maillet et ciseau, quatre coups puis un regard
  taille: [
    3.4,
    (u) => {
      const n = u * 5;
      const i = floor(n);
      const f = n - i;
      const hit = i < 4;
      const r = hit
        ? K(f, [[0, 0], [0.52, 1, 'o'], [0.8, 0, 'i']])
        : 0.12;
      const ax = nrm([-0.15, -0.75, 0.62]);
      const g0 = [0.1 + 0.012 * i, 1.085, 0.335];
      const head = add(sub(g0, mul(ax, 0.09)), mul(ax, -0.075 - 0.3 * r));
      const hx = nrm([lerp(0.92, 0.55, r), lerp(0.05, 0.72, r), lerp(0.32, 0.2, r)]);
      const k = hit ? 0 : sin(PI * f);
      return {
        p: [0, 0.895, -0.13],
        pr: [0.17, 0.05, 0],
        s: [0.3 - 0.03 * r + 0.06 * k, 0.08 - 0.12 * r, 0],
        h: [0.22, 0.1, 0.03],
        hl: { g: g0, ax, pole: [0.9, -0.45, -0.2] },
        hr: { g: sub(head, mul(hx, 0.22)), ax: hx, dn: ax, pole: [-0.9, -0.4, -0.3] },
        fl: FL(0.17, 0.1, 0.3),
        fr: FR(0.16, -0.12, 0.4),
      };
    },
  ],
  // Terrassement à la pelle
  pelle: [
    3.2,
    (u) => {
      const g = K(u, [
        [0, [-0.17, 1.0, 0.22]], [0.16, [-0.13, 0.8, 0.4], 'i'], [0.3, [-0.15, 0.6, 0.22]],
        [0.46, [-0.2, 0.92, 0.12]], [0.62, [-0.05, 1.1, 0.26], 'o'], [0.74, [-0.12, 1.06, 0.24]],
      ]);
      const a = K(u, [
        [0, [0.12, -0.76, 0.62]], [0.16, [0.08, -0.74, 0.68], 'i'], [0.3, [0.1, -0.36, 0.92]],
        [0.46, [0.22, -0.12, 0.96]], [0.62, [0.8, 0.14, 0.58], 'o'], [0.74, [0.55, -0.3, 0.72]],
      ]);
      const b = K(u, [
        [0, 0.42], [0.16, 0.62], [0.3, 0.78], [0.46, 0.42], [0.62, 0.26], [0.74, 0.3],
      ]);
      const y = K(u, [[0, 0], [0.16, 0], [0.46, -0.05], [0.62, 0.55], [0.74, 0.4]]);
      return {
        p: [0, 0.9 - 0.09 * smooth(0.35, 0.8, b), -0.1],
        pr: [b * 0.45, y * 0.4, 0],
        s: [b * 0.6, y * 0.6, 0],
        h: [-b * 0.25, -y * 0.2, 0],
        ...two(g, a, 0.44, [0, -1, -0.3], {}),
        fl: FL(0.17, 0.22, 0.25),
        fr: FR(0.17, -0.2, 0.45),
      };
    },
  ],
  // Pioche levée haut puis abattue
  pioche: [
    2.3,
    (u) => {
      const g = K(u, [
        [0, [-0.06, 0.6, 0.46]], [0.12, [-0.08, 0.66, 0.4]], [0.42, [-0.12, 1.52, 0.14]],
        [0.52, [-0.12, 1.55, 0.1]], [0.72, [-0.06, 0.6, 0.46], 'i'], [0.8, [-0.06, 0.6, 0.46]],
      ]);
      const a = K(u, [
        [0, [0.05, -0.84, 0.54]], [0.12, [0.05, -0.7, 0.7]], [0.42, [0.02, 0.82, -0.4]],
        [0.52, [0.02, 0.8, -0.52]], [0.62, [0.03, 0.5, 0.75], 'i'],
        [0.72, [0.05, -0.84, 0.54], 'l'], [0.8, [0.05, -0.84, 0.54]],
      ]);
      const b = K(u, [
        [0, 0.82], [0.12, 0.75], [0.42, 0.0], [0.52, -0.08], [0.72, 0.82, 'i'], [0.8, 0.82],
      ]);
      return {
        p: [0, 0.9 - 0.1 * max(0, b), -0.1 * max(0, b)],
        pr: [b * 0.42, 0, 0],
        s: [b * 0.62, 0, 0],
        h: [-b * 0.3, 0, 0],
        ...two(g, a, 0.2, [0, -1, 0.2]),
        fl: FL(0.19, 0.16, 0.3),
        fr: FR(0.19, -0.1, 0.3),
      };
    },
  ],
  // Gâchage du mortier à la houe
  gache: [
    1.9,
    (u) => {
      const t = 0.5 - 0.5 * c1(u);
      const g = [-0.12, lerp(0.88, 1.02, t), lerp(0.46, 0.12, t)];
      const a = [0.05, lerp(-0.62, -0.7, t), 0.74];
      return {
        p: [0, 0.9, -0.08 - 0.05 * t],
        pr: [0.16 + 0.1 * (1 - t), 0, 0],
        s: [0.2 + 0.18 * (1 - t), 0.05, 0],
        h: [0.12, 0, 0],
        ...two(g, a, 0.44, [0, -1, -0.4]),
        fl: FL(0.15, 0.2, 0.2),
        fr: FR(0.15, -0.18, 0.4),
      };
    },
  ],
  // Pose au mortier : étaler, puis taper la pierre du manche
  pose: [
    5.6,
    (u) => {
      const g = K(u, [
        [0, [-0.34, 0.8, 0.34]], [0.1, [-0.36, 0.7, 0.38]], [0.2, [-0.16, 0.82, 0.48]],
        [0.3, [0.1, 0.8, 0.54]], [0.38, [-0.14, 0.8, 0.52]], [0.46, [0.12, 0.8, 0.55]],
        [0.56, [-0.1, 1.02, 0.42]], [0.62, [-0.08, 0.86, 0.5], 'i'],
        [0.67, [-0.1, 1.02, 0.42], 'o'], [0.73, [-0.08, 0.86, 0.5], 'i'],
        [0.78, [-0.1, 1.02, 0.42], 'o'], [0.84, [-0.08, 0.86, 0.5], 'i'],
        [0.92, [-0.24, 0.92, 0.4]],
      ]);
      const a = K(u, [
        [0, [-0.3, -0.4, 0.86]], [0.1, [-0.25, -0.62, 0.74]], [0.2, [0.3, -0.2, 0.93]],
        [0.3, [0.6, -0.12, 0.79]], [0.38, [0.2, -0.12, 0.97]], [0.46, [0.6, -0.12, 0.79]],
        [0.56, [0.35, 0.75, 0.56]], [0.84, [0.35, 0.75, 0.56]], [0.92, [0, 0, 1]],
      ]);
      const b = 0.74 + 0.05 * s1(u);
      return {
        p: [0, 0.83, -0.17],
        pr: [b * 0.5, 0, 0],
        s: [b * 0.62, 0.05 * s1(u), 0],
        h: [-0.1, 0.05 * s1(u), 0],
        hr: { g, ax: a, pole: [-0.9, -0.1, -0.4] },
        hl: {
          w: K(u, [[0, [0.24, 0.84, 0.46]], [0.5, [0.22, 0.86, 0.48]], [0.8, [0.24, 0.84, 0.5]]]),
          pole: [0.9, 0.2, -0.4],
          wr: [-0.5, 0, 0],
        },
        fl: FL(0.17, 0.12, 0.25),
        fr: FR(0.17, -0.12, 0.35),
      };
    },
  ],
  // Guider une charge suspendue
  guide: [
    4.2,
    (u) => {
      const x = 0.05 * s1(u);
      const z = 0.04 * s1(u, 0.3);
      const y = 1.28 + 0.05 * s1(u * 2);
      return {
        p: [x * 0.4, 0.915, 0.02],
        pr: [0.02, x, 0],
        s: [-0.02, x * 1.6, 0],
        h: [-0.22, 0, 0],
        hl: { w: [0.26 + x, y, 0.42 + z], pole: [0.8, -0.6, 0], wr: [-0.9, 0, 0] },
        hr: { w: [-0.26 + x, y, 0.42 + z], pole: [-0.8, -0.6, 0], wr: [-0.9, 0, 0] },
        fl: FL(0.14, 0.16),
        fr: FR(0.14, -0.18, 0.4),
      };
    },
  ],
  // Scie à refendre : l'homme du dessus, puis celui du dessous
  sciehaut: [
    1.7,
    (u) => {
      const t = 0.5 + 0.5 * c1(u);
      const y = lerp(0.62, 1.18, t);
      return {
        p: [0, 0.895 - 0.03 * (1 - t), -0.1 - 0.05 * (1 - t)],
        pr: [0.42 * (1 - t) + 0.05, 0, 0],
        s: [0.55 * (1 - t) + 0.05, 0, 0],
        h: [0.1, 0, 0],
        hl: { g: [0.17, y, 0.34], ax: [-1, 0, 0], pole: [0.9, -0.2, -0.4] },
        hr: { g: [-0.17, y, 0.34], ax: [1, 0, 0], pole: [-0.9, -0.2, -0.4] },
        fl: FL(0.17, 0.04),
        fr: FR(0.17, -0.06),
      };
    },
  ],
  sciebas: [
    1.7,
    (u) => {
      const t = 0.5 + 0.5 * c1(u);
      const y = lerp(1.05, 1.72, t);
      return {
        p: [0, 0.91 - 0.05 * (1 - t), -0.03],
        pr: [0.05 * (1 - t), 0, 0],
        s: [0.18 * (1 - t) - 0.06, 0, 0],
        h: [-0.35 * t, 0, 0],
        hl: { g: [0.17, y, 0.33], ax: [-1, 0, 0], pole: [0.9, -0.4, 0] },
        hr: { g: [-0.17, y, 0.33], ax: [1, 0, 0], pole: [-0.9, -0.4, 0] },
        fl: FL(0.16, 0.08),
        fr: FR(0.16, -0.1),
      };
    },
  ],
  // Équarrissage à la doloire
  equarrit: [
    1.75,
    (u) => {
      const g = K(u, [
        [0, [-0.1, 0.8, 0.36]], [0.1, [-0.12, 0.84, 0.34]], [0.46, [-0.24, 1.38, 0.12]],
        [0.54, [-0.24, 1.4, 0.1]], [0.78, [-0.1, 0.8, 0.36], 'i'], [0.86, [-0.1, 0.8, 0.36]],
      ]);
      const a = K(u, [
        [0, [0.12, -0.42, 0.9]], [0.1, [0.12, -0.36, 0.93]], [0.46, [-0.1, 0.92, -0.1]],
        [0.54, [-0.1, 0.92, -0.25]], [0.78, [0.12, -0.42, 0.9], 'i'], [0.86, [0.12, -0.42, 0.9]],
      ]);
      const b = K(u, [
        [0, 0.62], [0.1, 0.58], [0.46, 0.06], [0.54, 0.04], [0.78, 0.62, 'i'], [0.86, 0.62],
      ]);
      return {
        p: [0, 0.9 - 0.05 * b, -0.09 * b - 0.04],
        pr: [b * 0.42, 0, 0],
        s: [b * 0.62, -0.1 * (1 - b), 0],
        h: [0, 0, 0],
        ...two(g, a, 0.17, [0, -1, 0]),
        fl: FL(0.19, 0.2, 0.3),
        fr: FR(0.19, -0.12, 0.4),
      };
    },
  ],
  // Forge
  forge: [
    2.0,
    (u) => {
      const f = (u * 2) % 1;
      const r = K(f, [[0, 0], [0.45, 1, 'o'], [0.78, 0, 'i']]);
      const ax = nrm([lerp(0.42, 0.1, r), lerp(-0.08, 0.95, r), lerp(0.9, 0.05, r)]);
      return {
        p: [0, 0.905, -0.05],
        pr: [0.1, 0.06, 0],
        s: [0.24 - 0.1 * r, -0.16 * r, 0],
        h: [0.18, 0.08, 0],
        hr: {
          g: [lerp(-0.14, -0.28, r), lerp(0.94, 1.42, r), lerp(0.4, 0.18, r)],
          ax,
          dn: [lerp(0, 0.1, r), lerp(-1, -0.1, r), lerp(-0.1, 0.9, r)],
          pole: [-0.8, -0.4, -0.4],
        },
        hl: { w: [0.18, 0.93, 0.38], pole: [0.8, -0.4, -0.4] },
        fl: FL(0.15, 0.16),
        fr: FR(0.17, -0.14, 0.4),
      };
    },
  ],
  // Marche dans la grande roue
  roue: [
    1.3,
    (u) => {
      const g = gait(u, { S: 0.82, lean: 0.3, arms: 0, lift: 0.17, back: 0.45, bob: 0.012 });
      g.hl = { w: [0.24, 1.22, 0.4], pole: [0.8, -0.6, -0.2] };
      g.hr = { w: [-0.24, 1.22, 0.4], pole: [-0.8, -0.6, -0.2] };
      g.h = [-0.14, 0, 0];
      return g;
    },
    0.63,
  ],
  // Treuil à bras
  treuil: [
    2.0,
    (u) => {
      const angle = u * TAU;
      const y = 1.02 + 0.33 * sin(angle);
      const z = 0.44 + 0.33 * cos(angle);
      return {
        p: [0, 0.885 + 0.03 * sin(angle), -0.04 + 0.06 * cos(angle)],
        pr: [0.12 - 0.1 * sin(angle), 0, 0],
        s: [0.26 - 0.22 * sin(angle), 0, 0],
        h: [0.02, 0, 0],
        hl: { g: [0.2, y, z], ax: [-1, 0, 0], pole: [0.9, -0.4, -0.2] },
        hr: { g: [-0.2, 2.04 - y, 0.88 - z], ax: [1, 0, 0], pole: [-0.9, -0.4, -0.2] },
        fl: FL(0.15, 0.2),
        fr: FR(0.16, -0.2, 0.4),
      };
    },
  ],
  // Corde de cloche, halage
  corde: [
    2.6,
    (u) => {
      const t = K(u, [[0, 1], [0.4, 0, 'i'], [0.52, 0], [0.95, 1, 'o']]);
      const y = lerp(0.92, 1.84, t);
      return {
        p: [0, 0.925 - 0.12 * (1 - t), -0.02 - 0.04 * (1 - t)],
        pr: [0.1 * (1 - t), 0, 0],
        s: [0.26 * (1 - t) - 0.05 * t, 0, 0],
        h: [-0.3 * t, 0, 0],
        hl: { g: [0.03, y + 0.13, 0.27], ax: [0, 1, 0], pole: [0.9, -0.4, 0] },
        hr: { g: [-0.03, y, 0.27], ax: [0, 1, 0], pole: [-0.9, -0.4, 0] },
        fl: FL(0.13, 0.06),
        fr: FR(0.13, -0.08),
      };
    },
  ],
  // Halage : arc-bouté en arrière, une main après l'autre le long de la corde
  // deux hommes font la voûte, mains contre mains : butte (il tient), cede (il recule), casse (tenu
  // trop bas), nuque (tenu trop haut)
  butte: [
    2.6,
    (u) => ({
      p: [0.006 * s1(u), 0.872 + 0.005 * s1(u * 2), -0.15],
      pr: [0.3, 0.015 * s1(u), 0],
      s: [0.09 + 0.015 * s1(u * 2), 0, 0],
      h: [-0.3, 0.05 * s1(u), 0],
      ...paumes(1.405, 0.6),
      fl: { p: [0.12, 0.085, -0.3], t: 0.15 },
      fr: { p: [-0.13, 0.11, -0.62], t: 0.3, a: 0.42 },
    }),
  ],
  cede: [
    0.92,
    (u) => {
      const g = (q) => {
        q -= floor(q);
        return q < 0.7 ? -0.1 - (0.26 * q) / 0.7 : lerp(-0.36, -0.1, smooth(0, 1, (q - 0.7) / 0.3));
      };

      const l = (q) => {
        q -= floor(q);
        return q < 0.7 ? 0 : 0.05 * sin((PI * (q - 0.7)) / 0.3);
      };

      return {
        p: [0.012 * s1(u), 0.884 + 0.008 * s1(u * 2), -0.12],
        pr: [0.12, 0.05 * s1(u), 0.02 * s1(u)],
        s: [0.02 + 0.03 * s1(u * 2), -0.04 * s1(u), 0],
        h: [-0.16, 0.12 * s1(u), 0],
        ...paumes(1.42, 0.5 + 0.02 * s1(u * 2)),
        fl: { p: [0.12, 0.085 + l(u), g(u) + 0.05], t: 0.15, a: 0.12 },
        fr: { p: [-0.13, 0.085 + l(u + 0.5), g(u + 0.5) - 0.05], t: 0.25, a: 0.16 },
      };
    },
  ],
  casse: [
    1.3,
    (u) => ({
      p: [0.01 * s1(u), 0.865, 0.06],
      pr: [-0.16, 0.03 * s1(u), 0],
      s: [-0.46 + 0.04 * s1(u * 2), 0.05 * s1(u), 0.03 * s1(u)],
      h: [0.4 + 0.05 * s1(u * 2), 0.1 * s1(u), 0],
      ...paumes(1.36, 0.34),
      fl: { p: [0.13, 0.085, 0.02], t: 0.2 },
      fr: { p: [-0.14, 0.1, -0.22], t: 0.3, a: 0.2 },
    }),
  ],
  nuque: [
    1.1,
    (u) => ({
      p: [0.01 * s1(u), 0.876, -0.12],
      pr: [0.08, 0.04 * s1(u), 0],
      s: [-0.1 + 0.03 * s1(u * 2), 0.06 * s1(u), 0.04 * s1(u)],
      h: [0.86 + 0.05 * s1(u * 2), 0.1 * s1(u), 0.12],
      ...paumes(1.4, 0.46),
      fl: { p: [0.12, 0.085, -0.16], t: 0.15 },
      fr: { p: [-0.13, 0.1, -0.44], t: 0.3, a: 0.3 },
    }),
  ],
  pend: [
    1.5,
    (u) => ({
      p: [0.03 * s1(u), 0.94, 0.02 * c1(u)],
      pr: [0.03 * c1(u), 0.06 * s1(u), 0.05 * s1(u)],
      s: [0.1, 0.05 * s1(u), 0.04 * s1(u)],
      h: [-0.8, 0.05 * s1(u), 0],
      hr: {
        g: [-0.13, 1.8 + 0.01 * s1(u * 2), 0.42],
        ax: [0.9, 0, -0.4],
        dn: [0.1, 1, 0.35],
        pole: [-0.9, -0.3, -0.1],
      },
      hl: { g: [0.24, 1.43, 0.43], ax: [-1, 0, 0], dn: [-0.3, 0.02, 1], pole: [0.9, -0.35, -0.2] },
      fl: { p: [0.13, 0.16 + 0.06 * s1(u), 0.04 + 0.1 * s1(u, 0.2)], t: 0.1, a: 0.85 },
      fr: { p: [-0.12, 0.13 - 0.06 * s1(u), 0.02 - 0.1 * s1(u, 0.1)], t: 0.15, a: 0.9 },
    }),
  ],
  hale: [
    1.7,
    (u) => {
      const P = (q) => {
        q -= floor(q);
        return q < 0.55 ? 1 - smooth(0, 1, q / 0.55) : smooth(0, 1, (q - 0.55) / 0.45);
      };

      const o = (q) => {
        q -= floor(q);
        return q < 0.55 ? 0 : 0.05 * sin((PI * (q - 0.55)) / 0.45);
      };

      const a = P(u);
      const b = P(u + 0.5);
      const y = (k) => 1.03 + 0.24 * k;
      const z = (k) => 0.24 + 0.36 * k;
      const ax = [0, 0.55, 0.835];
      return {
        p: [0.012 * s1(u), 0.872 + 0.012 * s1(u * 2), -0.1],
        pr: [-0.15 + 0.04 * s1(u * 2), 0.1 * (a - b), 0],
        s: [0.07 + 0.05 * s1(u * 2, 0.2), 0.22 * (a - b), 0],
        h: [-0.06, -0.22 * (a - b), 0],
        hl: { g: [0.03, y(a) + o(u), z(a)], ax, pole: [0.9, -0.5, -0.2] },
        hr: { g: [-0.03, y(b) + o(u + 0.5), z(b)], ax, pole: [-0.9, -0.5, -0.2] },
        fl: FL(0.13, 0.3, 0.15),
        fr: FR(0.15, -0.2, 0.5),
      };
    },
  ],
  // Échelle : 1 cycle = deux barreaux
  grimpe: [
    1.5,
    (u) => {
      const h = (p) => {
        p -= floor(p);
        return p < 0.62 ? lerp(0.29, -0.07, p / 0.62) : lerp(-0.07, 0.29, smooth(0.62, 1, p));
      };

      const lf = h(u);
      const rf = h(u + 0.5);
      const o = (p) => 0.08 * sin(PI * clamp((p - floor(p) - 0.62) / 0.38));
      return {
        p: [0.025 * s1(u), 0.9, -0.14],
        pr: [0.1, 0.06 * s1(u), 0.04 * s1(u)],
        s: [0.08, -0.06 * s1(u), 0],
        h: [-0.3, 0, 0],
        hl: { g: [0.17, 1.5 + rf, 0.2 - o(u + 0.5)], ax: [-1, 0, 0], pole: [0.9, -0.5, -0.3] },
        hr: { g: [-0.17, 1.5 + lf, 0.2 - o(u)], ax: [1, 0, 0], pole: [-0.9, -0.5, -0.3] },
        fl: { p: [0.1, 0.2 + lf, 0.09 - o(u) * 0.8], a: 0.12, t: 0.1 },
        fr: { p: [-0.1, 0.2 + rf, 0.09 - o(u + 0.5) * 0.8], a: 0.12, t: 0.1 },
      };
    },
    0.36,
  ],
  // À genoux, mains jointes
  prie: [
    7,
    (u) => ({
      p: [0, 0.485 + 0.004 * s1(u), -0.06],
      pr: [0.04, 0, 0],
      s: [0.1 + 0.03 * s1(u), 0, 0],
      h: [0.26 + 0.1 * K(u, [ [0, 0], [0.4, 1], [0.7, 1], [0.9, 0], ]), 0, 0],
      hl: { c: 1, w: [0.035, 1.17, 0.235], pole: [0.85, -0.5, -0.2], wr: [-1.15, 0.2, 0.55] },
      hr: { c: 1, w: [-0.035, 1.17, 0.235], pole: [-0.85, -0.5, -0.2], wr: [-1.15, -0.2, -0.55] },
      fl: { p: [0.11, 0.075, -0.44], a: 1.35, t: 0.05, pole: [0.1, -0.3, 1] },
      fr: { p: [-0.11, 0.075, -0.44], a: 1.35, t: 0.05, pole: [-0.1, -0.3, 1] },
    }),
  ],
  // La même en robe longue : les jambes passent sous le sol, l'étoffe tombe droit jusqu'au dallage
  prieR: [
    7,
    (u) => ({
      p: [0, 0.485 + 0.004 * s1(u), -0.06],
      pr: [0.04, 0, 0],
      s: [0.1 + 0.03 * s1(u), 0, 0],
      h: [0.26 + 0.1 * K(u, [ [0, 0], [0.4, 1], [0.7, 1], [0.9, 0], ]), 0, 0],
      hl: { c: 1, w: [0.035, 1.17, 0.235], pole: [0.85, -0.5, -0.2], wr: [-1.15, 0.2, 0.55] },
      hr: { c: 1, w: [-0.035, 1.17, 0.235], pole: [-0.85, -0.5, -0.2], wr: [-1.15, -0.2, -0.55] },
      fl: { p: [0.1, -0.31, -0.17], a: 0.3, t: 0.05 },
      fr: { p: [-0.1, -0.31, -0.17], a: 0.3, t: 0.05 },
    }),
  ],
  // À genoux, au marteau (charpentiers et couvreurs)
  cheville: [
    2.2,
    (u) => {
      const f = (u * 3) % 1;
      const on = u < 0.67;
      const r = on
        ? K(f, [[0, 0], [0.5, 1, 'o'], [0.8, 0, 'i']])
        : 0.3;
      return {
        p: [0, 0.5, -0.1],
        pr: [0.2, 0, 0],
        s: [0.4 - 0.08 * r, 0.05 - 0.1 * r, 0],
        h: [0.1, 0, 0],
        hr: {
          g: [lerp(-0.1, -0.24, r), lerp(0.36, 0.78, r), lerp(0.4, 0.26, r)],
          ax: nrm([lerp(0.3, 0.1, r), lerp(-0.05, 0.93, r), lerp(0.9, 0.1, r)]),
          dn: [0, lerp(-1, -0.1, r), lerp(-0.1, 0.9, r)],
          pole: [-0.8, -0.3, -0.4],
        },
        hl: { w: [0.2, 0.3, 0.38], pole: [0.8, 0, -0.4], wr: [-0.4, 0, 0] },
        fl: { p: [0.16, 0.085, 0.22], t: 0.3 },
        fr: { p: [-0.12, 0.075, -0.48], a: 1.35, t: 0.05, pole: [-0.1, -0.3, 1] },
      };
    },
  ],
  // Assis : manger, veiller
  assis: [
    6,
    (u) => {
      const m = K(u, [
        [0, 0], [0.12, 1], [0.22, 1], [0.36, 0], [0.62, 0], [0.72, 1], [0.8, 1], [0.94, 0],
      ]);
      return {
        p: [0, 0.53, -0.12],
        pr: [-0.1, 0, 0],
        s: [0.24, 0.06 * s1(u), 0],
        h: [0.1 - 0.06 * m, 0.2 * s1(u) * (1 - m), 0],
        hr: {
          w: mix3([-0.14, 0.72, 0.24], [-0.05, 1.12, 0.2], m),
          pole: [-0.8, -0.6, 0],
          wr: [-0.6 * m, 0, 0],
        },
        hl: { w: [0.15, 0.7, 0.24], pole: [0.8, -0.5, -0.2] },
        fl: { p: [0.14, 0.085, 0.36], t: 0.2 },
        fr: { p: [-0.15, 0.085, 0.3], t: 0.25 },
      };
    },
  ],
  // Assis, les deux mains tendues à qui vous lève ; puis à demi levé, les genoux encore pliés
  tend: [
    5,
    (u) => ({
      p: [0, 0.53, -0.1],
      pr: [-0.02, 0, 0],
      s: [0.3 + 0.02 * s1(u), 0.03 * s1(u), 0],
      h: [-0.16, 0.05 * s1(u), 0],
      hr: {
        g: [-0.13, 0.98 + 0.012 * s1(u), 0.5],
        ax: [-0.35, 0.93, 0.1],
        dn: [0.05, 0.1, 1],
        pole: [-0.8, -0.6, -0.1],
      },
      hl: {
        g: [0.13, 0.97 + 0.012 * s1(u, 0.2), 0.5],
        ax: [0.35, 0.93, 0.1],
        dn: [-0.05, 0.1, 1],
        pole: [0.8, -0.6, -0.1],
      },
      fl: { p: [0.14, 0.085, 0.3], t: 0.2 },
      fr: { p: [-0.15, 0.085, 0.24], t: 0.25 },
    }),
  ],
  hisse: [
    1.6,
    (u) => ({
      p: [0.012 * s1(u), 0.7 + 0.015 * s1(u), 0.08],
      pr: [0.1, 0, 0],
      s: [0.52, 0.05 * s1(u), 0],
      h: [-0.4, 0, 0],
      hr: {
        g: [-0.13, 1.05, 0.62],
        ax: [-0.35, 0.93, 0.1],
        dn: [0.05, 0.1, 1],
        pole: [-0.8, -0.6, -0.1],
      },
      hl: {
        g: [0.13, 1.04, 0.62],
        ax: [0.35, 0.93, 0.1],
        dn: [-0.05, 0.1, 1],
        pole: [0.8, -0.6, -0.1],
      },
      fl: { p: [0.14, 0.085, 0.3], t: 0.2 },
      fr: { p: [-0.15, 0.085, 0.24], t: 0.25 },
    }),
  ],
  // L'évêque écrit dans la cendre du bout de sa crosse, en avançant
  ecrit: [
    1.35,
    (u) => {
      const g = gait(u, { S: 0.74, arms: 0, lean: 0.16, lift: 0.05, back: 0.52, bob: 0.006 });
      const x = 0.035 * s1(u * 2);
      const z = 0.03 * s1(u * 2, 0.25);
      const ax = nrm([-0.1 + x, 0.93, -0.36 - z]);
      g.hl = { g: [0.11 + x, 1.0, 0.36 + z], ax, pole: [0.8, -0.6, -0.2] };
      g.hr = {
        g: [0.11 + x + ax[0] * 0.3, 1.0 + ax[1] * 0.3, 0.36 + z + ax[2] * 0.3],
        ax,
        pole: [-0.9, -0.5, -0.1],
      };
      g.h = [0.3, 0.05 * s1(u), 0];
      return g;
    },
    0.548,
  ],
  // Debout, un cierge à la main
  veille: [
    6,
    (u) => ({
      p: [0.008 * s1(u), 0.932, 0],
      pr: [0, 0.03 * s1(u), 0],
      s: [0.02 + 0.01 * s1(u), 0.02 * s1(u), 0],
      h: [0.05, 0.06 * s1(u, 0.2), 0],
      hr: {
        c: 1,
        g: [-0.07, 1.2 + 0.006 * s1(u), 0.28],
        ax: [0, 1, 0.08],
        pole: [-0.9, -0.6, -0.1],
      },
      hl: { c: 1, w: [0.06, 1.06, 0.22], pole: [0.9, -0.6, -0.1], wr: [-0.3, 0, 0.5] },
      fl: FL(0.11, 0.04),
      fr: FR(0.12, -0.04),
    }),
  ],
  // Debout, la main droite ouverte dans la lumière, paume en haut
  paume: [
    7,
    (u) => ({
      p: [0.006 * s1(u), 0.93, 0],
      pr: [0, 0.04 * s1(u), 0],
      s: [0.06, -0.06 + 0.03 * s1(u), 0],
      h: [0.16 + 0.05 * s1(u, 0.3), -0.1 + 0.05 * s1(u), 0],
      hr: {
        g: [-0.15 + 0.012 * s1(u), 1.07 + 0.014 * s1(u, 0.15), 0.47 + 0.012 * s1(u, 0.4)],
        ax: [-1, 0.16, 0.1],
        dn: [0.06, 0.22, 1],
        pole: [-0.7, -0.8, -0.2],
      },
      hl: { w: [0.12, 0.98, 0.2], pole: [0.9, -0.5, -0.3], wr: [-0.3, 0, 0.4] },
      fl: FL(0.11, 0.04),
      fr: FR(0.12, -0.04),
    }),
  ],
  // Procession : cierge ou bâton tenu droit
  procession: [
    1.55,
    (u) => {
      const g = gait(u, {
        S: 0.74,
        arms: 0,
        lean: 0.0,
        lift: 0.05,
        back: 0.52,
        bob: 0.008,
        sway: 0.024,
      });
      g.hr = { c: 1, g: [-0.07, 1.2, 0.27], ax: [0, 1, 0.08], pole: [-0.9, -0.6, -0.1] };
      g.hl = { c: 1, w: [0.05, 1.08, 0.22], pole: [0.9, -0.6, -0.1], wr: [-0.3, 0, 0.5] };
      g.h = [0.05, 0, 0];
      return g;
    },
    0.48,
  ],
  // Attelé à la corde d'un chariot, penché en avant
  tire: [
    1.3,
    (u) => {
      const g = gait(u, { S: 0.84, lean: 0.34, arms: 0, drop: 0.03, lift: 0.06, back: 0.62 });
      g.hr = { w: [-0.13, 1.02, 0.4], pole: [-0.8, -0.6, -0.2], wr: [-0.4, 0, 0.3] };
      g.hl = { w: [0.1, 0.98, 0.3], pole: [0.8, -0.6, -0.3], wr: [-0.4, 0, -0.3] };
      g.h = [-0.16, 0.06 * s1(u), 0];
      return g;
    },
    0.65,
  ],
  crosse: [
    1.6,
    (u) => {
      const g = gait(u, { S: 0.74, arms: 0.1, lean: 0.0, lift: 0.05, back: 0.52, bob: 0.008 });
      g.hl = { c: 1, g: [0.34, 1.1, 0.26], ax: [0, 1, 0.03], pole: [0.8, -0.7, -0.2] };
      g.hr = { c: 1, w: [-0.12, 1.16, 0.3], pole: [-0.8, -0.7, -0.1], wr: [-0.8, 0, 0] };
      return g;
    },
    0.46,
  ],
  benit: [
    4.6,
    (u) => {
      const e = K(u, [[0, 0], [0.12, 1], [0.88, 1]]);
      return {
        p: [0, 0.928, 0],
        pr: [0, 0.1 * s1(u), 0],
        s: [0.02, 0.12 * s1(u), 0],
        h: [0.05, 0.1 * s1(u), 0],
        hl: { g: [0.36, 1.1, 0.2], ax: [0, 1, 0], pole: [0.8, -0.7, -0.2] },
        hr: {
          c: 1,
          w: [-0.18 + 0.1 * s1(u * 2, 0.25) * e, 1.38 + 0.1 * s1(u * 2) * e, 0.36],
          pole: [-0.8, -0.7, 0],
          wr: [-0.5, 0, 0],
        },
        fl: FL(0.11, 0.03),
        fr: FR(0.12, -0.04),
      };
    },
  ],
  acclame: [
    1.5,
    (u) => {
      const b = abs(s1(u));
      return {
        p: [0, 0.925 - 0.03 * (1 - b), 0],
        pr: [0, 0.08 * s1(u), 0],
        s: [-0.08, 0.1 * s1(u), 0],
        h: [-0.22, 0, 0.05 * s1(u)],
        hl: { sw: 2.6 + 0.22 * s1(u), fx: 0.45 + 0.3 * s1(u, 0.2), ab: 0.35 },
        hr: { sw: 2.7 - 0.22 * s1(u), fx: 0.4 - 0.3 * s1(u, 0.2), ab: 0.35 },
        fl: FL(0.13, 0.02),
        fr: FR(0.13, -0.02),
      };
    },
  ],
  // Carole : ronde chantée, on se tient par la main et l'on va de côté, vers sa gauche
  carole: [
    0.99,
    (u) => {
      const D = 0.5;
      const pied = (a, x0, z) => {
        let q = u - a;
        q -= floor(q);
        if (q < 0.32) {
          const h = sin((PI * q) / 0.32);
          return {
            p: [x0 + lerp(-D * 0.34, D * 0.34, smooth(0, 1, q / 0.32)), 0.085 + 0.1 * h, z],
            t: 0.12,
            a: 0.4 * h,
          };
        }

        return { p: [x0 + D * (0.34 + 0.32 - q), 0.085, z], t: 0.12 };
      };

      const b = abs(s1(u, 0.09));
      const m = (s) => ({ w: [s * 0.5, 1.0 + 0.05 * b, 0.07], pole: [s * 0.3, -1, -0.25] });
      return {
        p: [0.025 * s1(u), 0.9 + 0.024 * b, 0],
        pr: [0, 0.05 * s1(u), 0.03 * s1(u)],
        s: [-0.02, 0, -0.05 * s1(u)],
        h: [-0.05 + 0.03 * s1(u * 2), 0.22 + 0.1 * s1(u), 0],
        hl: m(1),
        hr: m(-1),
        fl: pied(0, 0.115, 0.02),
        fr: pied(0.5, -0.125, -0.05),
      };
    },
    0.505,
  ],
  frappe: [
    0.99,
    (u) => {
      const f = 0.5 + 0.5 * c1(u * 2);
      return {
        p: [0.018 * s1(u), 0.922, -0.01],
        pr: [0, 0.05 * s1(u), 0.02 * s1(u)],
        s: [0.03, 0, -0.03 * s1(u)],
        h: [-0.02, 0.14 * s1(u), 0.03 * s1(u)],
        hl: { w: [0.045 + 0.15 * f, 1.13, 0.33], pole: [0.8, -0.65, -0.15], wr: [-0.75, 0, 0.35] },
        hr: {
          w: [-0.045 - 0.15 * f, 1.13, 0.33],
          pole: [-0.8, -0.65, -0.15],
          wr: [-0.75, 0, -0.35],
        },
        fl: FL(0.12, 0.04),
        fr: FR(0.12, -0.03),
      };
    },
  ],
  chauffe: [
    3,
    (u) => ({
      p: [0.01 * s1(u), 0.92, -0.03],
      pr: [0.05, 0, 0],
      s: [0.16, 0.03 * s1(u), 0],
      h: [0.18, 0.1 * s1(u), 0],
      hl: {
        w: [0.09 + 0.015 * s1(u * 4), 1.05, 0.34],
        pole: [0.8, -0.7, -0.2],
        wr: [-0.7, 0, 0.4],
      },
      hr: {
        w: [-0.09 - 0.015 * s1(u * 4), 1.05, 0.34],
        pole: [-0.8, -0.7, -0.2],
        wr: [-0.7, 0, -0.4],
      },
      fl: FL(0.12, 0.03),
      fr: FR(0.12, -0.03),
    }),
  ],
  // Table de verrier, planche à tracer
  table: [
    4.4,
    (u) => ({
      p: [0, 0.885, -0.14],
      pr: [0.22, 0, 0],
      s: [0.4, 0.06 * s1(u), 0.02 * s1(u)],
      h: [0.18, 0.06 * s1(u), 0],
      hr: {
        w: [-0.1 + 0.12 * s1(u) + 0.02 * s1(u * 5), 0.905, 0.36 + 0.06 * c1(u * 2)],
        pole: [-0.9, -0.1, -0.3],
        wr: [-0.2, 0, 0],
      },
      hl: { w: [0.22, 0.9, 0.34], pole: [0.9, 0.0, -0.3], wr: [-0.6, 0, 0] },
      fl: FL(0.15, 0.12),
      fr: FR(0.15, -0.12),
    }),
  ],
  // Conduite d'un attelage, bâton pointé
  toucheur: [
    1.25,
    (u) => {
      const g = gait(u, { S: 0.92, arms: 0.3, lean: 0.04 });
      g.hr = {
        c: 1,
        g: [-0.24, 1.14, 0.3 + 0.02 * c1(u)],
        ax: [-0.35, 0.55, 0.75],
        pole: [-0.7, -0.7, -0.2],
      };
      return g;
    },
    0.73,
  ],
  baton: [
    1.22,
    (u) => {
      const g = gait(u, { S: 0.95, arms: 0.3, lean: 0.05 });
      const z = K(u + 0.5, [[0, 0.34], [0.62, -0.12, 'l'], [0.8, 0.1], [1, 0.34]]);
      const l = 0.06 * sin(PI * clamp((((u + 0.5) % 1) - 0.62) / 0.38));
      g.hr = {
        g: [-0.3, 1.0 + l, z * 0.7 + 0.12],
        ax: [0, 1, -z * 0.35],
        pole: [-0.7, -0.7, -0.3],
      };
      return g;
    },
    0.78,
  ],
  gisant: [
    4,
    (u) => ({
      p: [0, 0.16, 0],
      pr: [-1.45, 0, 0],
      s: [0.08 + 0.02 * s1(u), 0.1, 0],
      h: [0.05, 0.3, 0],
      hl: { w: [0.45, 0.08, -0.35], pole: [0.5, 1, 0] },
      hr: { w: [-0.1, 0.34, -0.22], pole: [-1, 0.3, 0] },
      fl: { p: [0.16, 0.09, 0.8], a: -1.2, t: 0.4, pole: [0.3, 1, 0] },
      fr: { p: [-0.18, 0.09, 0.62], a: -1.1, t: 0.5, pole: [-0.3, 1, 0] },
    }),
  ],
};

// ── Animaux : 12 os (corps, encolure, tête, 4 × (haut, bas), queue) ──────────
const AN = {
  boeuf: {
    neck: [0, 1.18, 0.62],
    head: [0, 1.27, 1.06],
    fl: [0.19, 0.86, 0.5],
    fk: [0.2, 0.47, 0.52],
    hl: [0.19, 0.92, -0.56],
    hk: [0.2, 0.52, -0.66],
    tail: [0, 1.22, -0.8],
  },
  cheval: {
    neck: [0, 1.28, 0.52],
    head: [0, 1.74, 0.86],
    fl: [0.15, 0.98, 0.46],
    fk: [0.16, 0.55, 0.5],
    hl: [0.15, 1.02, -0.52],
    hk: [0.16, 0.58, -0.64],
    tail: [0, 1.28, -0.74],
  },
};

function beast(A, o, out, off) {
  const put = (b, R, pos, rest) => {
    const t = sub(pos, mv(R, rest));
    const k = off + b * 12;
    for (let r = 0; r < 3; r++) {
      out[k + r * 4] = R[r];
      out[k + r * 4 + 1] = R[3 + r];
      out[k + r * 4 + 2] = R[6 + r];
      out[k + r * 4 + 3] = t[r];
    }
  };

  const R0 = eu(o.b);
  const p0 = [o.x || 0, 1 + (o.y || 0), 0];
  const c0 = [0, 1, 0];
  const at = (q) => add(p0, mv(R0, sub(q, c0)));
  put(0, R0, p0, c0);
  const Rn = mm(R0, eu(o.n));
  const n = at(A.neck);
  put(1, Rn, n, A.neck);
  const h = add(n, mv(Rn, sub(A.head, A.neck)));
  put(2, mm(Rn, eu(o.h)), h, A.head);
  [[1, 0, 3], [-1, 0, 5], [1, 1, 7], [-1, 1, 9]].forEach(([s, hind, b], i) => {
    const U = side(hind ? A.hl : A.fl, s);
    const L = side(hind ? A.hk : A.fk, s);
    const l = o.l[i];
    const Ru = rx(-l[0]);
    const pu = at(U);
    put(b, Ru, pu, U);
    const pl = add(pu, mv(Ru, sub(L, U)));
    put(b + 1, rx(-l[0] + l[1]), pl, L);
  });
  put(11, mm(R0, eu(o.t)), at(A.tail), A.tail);
}

/** Membre d'un quadrupède au pas : appui rectiligne puis lever replié. */
const pas = (u, amp, st = 0.64, flex = 0.75) => {
  u -= floor(u);
  if (u < st) {
    return [lerp(amp, -amp, u / st), 0];
  }

  const q = (u - st) / (1 - st);
  return [lerp(-amp, amp, smooth(0, 1, q)), flex * sin(PI * q)];
};

const quad = (A, amp, flex) => ({
  marche: (u) => ({
    y: -0.012 + 0.012 * c1(u * 2),
    b: [0.012 * s1(u * 2), 0.012 * s1(u), 0.012 * s1(u)],
    n: [0.05 + 0.05 * s1(u * 2), 0.02 * s1(u), 0],
    h: [0.02 * s1(u * 2, 0.2), 0, 0],
    l: [
      pas(u + 0.25, amp, 0.64, flex), pas(u + 0.75, amp, 0.64, flex), pas(u, amp, 0.64, flex),
      pas(u + 0.5, amp, 0.64, flex),
    ],
    t: [0.06, 0, 0.1 * s1(u)],
  }),
  arret: (u) => {
    const g = K(u, [[0, 0], [0.2, 1], [0.7, 1], [0.88, 0]]);
    return {
      b: [0.004 * s1(u * 3), 0, 0.006 * s1(u)],
      n: [0.62 * g + 0.02 * s1(u * 2), 0.1 * s1(u), 0],
      h: [0.3 * g + 0.04 * s1(u * 6) * g, 0.06 * s1(u), 0],
      l: [[0.02, 0], [-0.05, 0], [0.04, 0], [-0.02, 0.05]],
      t: [0.05, 0, 0.3 * s1(u * 3) * K(u, [ [0, 1], [0.3, 0.2], [0.6, 1], [0.8, 0.1], ])],
    };
  },
  attente: (u) => ({
    b: [0.004 * s1(u * 2), 0, 0.006 * s1(u)],
    n: [0.08 + 0.05 * s1(u), 0.16 * s1(u), 0],
    h: [0.05 * s1(u * 2), 0.1 * s1(u), 0],
    l: [[0.02, 0], [-0.04, 0], [0.05, 0], [-0.03, 0.05]],
    t: [0.05, 0, 0.28 * s1(u * 4) * K(u, [ [0, 1], [0.3, 0.1], [0.6, 0.9], [0.8, 0.1], ])],
  }),
});
export const BEASTS = {
  boeuf: { marche: [1.5, 0.62], arret: [7], attente: [6] },
  cheval: { marche: [1.16, 1.18], arret: [7], attente: [6] },
};

export const FRAMES = 32;
/** Calcule tous les gestes : données flottantes (45 × lignes), et table {ligne, durée, vitesse}. */
export function bakeClips() {
  const names = Object.keys(CLIPS);
  const liste = Object.entries(BEASTS).flatMap(([k, v]) => Object.keys(v).map((c) => [k, c]));
  const rows = (names.length + liste.length) * (FRAMES + 1);
  const W = 45;
  const nombres = new Float32Array(W * rows * 4);
  const idx = {};
  let r = 0;
  for (const name of names) {
    const [T, f, v] = CLIPS[name];
    idx[name] = { r, T, v: v || 0 };
    for (let i = 0; i <= FRAMES; i++) {
      solve(f((i % FRAMES) / FRAMES), nombres, (r + i) * W * 4);
    }

    r += FRAMES + 1;
  }

  for (const [k, c] of liste) {
    const f = quad(AN[k], k === 'boeuf' ? 0.33 : 0.44, k === 'boeuf' ? 0.7 : 0.85)[c];
    const [T, v] = BEASTS[k][c];
    idx[k + ':' + c] = { r, T, v: v || 0 };
    for (let i = 0; i <= FRAMES; i++) {
      beast(AN[k], f((i % FRAMES) / FRAMES), nombres, (r + i) * W * 4);
    }

    r += FRAMES + 1;
  }

  return { data: nombres, w: W, h: rows, idx };
}
