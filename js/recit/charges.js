import { frame } from '../arch/builder.js';
import { beam } from '../arch/roof.js';
import { WM, pole } from '../world/works.js';
import { chassis } from '../world/brouette.js';
import { rng } from '../core/util.js';
const { PI, sin, cos, hypot, min, max, abs } = Math;

// Des choses à moitié faites, et des choses mises ensemble : la pierre que le ciseau dégrossit bout
// par bout, le tronc à demi équarri,
// la brouette chargée de pierres, le plateau qui monte au bout de la corde.

/** Un pavé posé de travers. C : son milieu ; U, V : ses axes (long, haut) ; h : ses demi-côtés. */
function pave(macon, C, U, V, [hx, hy, hz], mat = WM.CUT) {
  const W = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]];
  const P = (i, j, k) => [0, 1, 2].map((q) => C[q] + U[q] * hx * i + V[q] * hy * j + W[q] * hz * k);
  macon.stone(1, mat);
  const f = (A, B, D, E, N) => macon.quad(...A, ...B, ...D, ...E, N[0], N[1], N[2], 0);
  const n = (v, s) => v.map((x) => x * s);
  f(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), V);
  f(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), n(V, -1));
  f(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), W);
  f(P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1), n(W, -1));
  f(P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), U);
  f(P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), n(U, -1));
}

/**
 * La peau rude d'une pierre sortie de la carrière, de x = a à x = c. On taille de droite à gauche :
 * le ciseau penche du côté du maillet.
 */
function brute(macon, a, c) {
  const alea = macon.r;
  const j = (v, s = 1) => v * (0.92 + alea() * 0.24) + (alea() - 0.5) * 0.03 * s;
  for (const [x0, x1, y0, y1, z] of [
    [-0.27, 0.27, -0.13, 0.15, 0.19], [-0.18, 0.1, 0.1, 0.19, 0.12],
    [0.02, 0.29, -0.12, 0.06, 0.22],
  ]) {
    const u = max(a, x0);
    const v = min(c, x1);
    if (v - u < 0.04) {
      continue;
    }

    macon.stone(0.9, WM.CUT);
    const X = (x) => (x === a || x === c ? x : j(x));
    const liste = [[u, z], [v, z], [v, -z], [u, -z]].map(([x, q]) => [X(x), y0, j(q)]);
    const hi = [
      [u, z], [v, z], [v, -z], [u, -z],
    ].map(([x, q]) => [x === a || x === c ? x : j(x) * 0.93, j(y1), j(q) * 0.9]);
    const f = (A, B, C, D) => {
      const p = [0, 1, 2].map((i) => B[i] - A[i]);
      const q = [0, 1, 2].map((i) => D[i] - A[i]);
      const n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
      const distance = hypot(...n) || 1;
      macon.quad(...A, ...B, ...C, ...D, n[0] / distance, n[1] / distance, n[2] / distance, 0);
    };

    f(hi[0], hi[1], hi[2], hi[3]);
    for (let i = 0; i < 4; i++) {
      const k = (i + 1) % 4;
      f(liste[i], liste[k], hi[k], hi[i]);
    }
  }
}

/**
 * Un moellon de fondation : une pierre à peine dégrossie, plate dessus et dessous pour tenir dans
 * son lit. n : laquelle. C : son milieu ; U, V : ses axes (long, haut).
 */
export const MOELLONS = 6;
export const MOELLON = [0.54, 0.27, 0.42];

function moellon(macon, n, C = [0, 0, 0], U = [1, 0, 0], V = [0, 1, 0]) {
  const hasard = rng(71 + n * 13);
  const W = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]];
  const [L, H, P] = MOELLON;
  const m = 9 + (n % 3);
  const ex = [5, 3, 7, 3.6, 9, 4][n % 6];
  const tw = hasard() * 0.5;
  const bosse = Array.from({ length: m }, () => 0.92 + 0.15 * hasard());
  const biais = [(hasard() - 0.5) * 0.16, (hasard() - 0.5) * 0.16];
  const pente = [(hasard() - 0.5) * 0.07, (hasard() - 0.5) * 0.07];
  const pt = (i, y, e) => {
    const angle = ((i + tw + 0.3 * (hasard() - 0.5)) / m) * 2 * PI;
    const cosinus = cos(angle);
    const sinus = sin(angle);
    const k =
      (abs(cosinus) ** ex + abs(sinus) ** ex) ** (-1 / ex) *
      bosse[i] *
      e *
      (0.96 + 0.07 * hasard());
    const x = cosinus * k;
    const z = sinus * k;
    return [
      ((x + ((biais[0] * y) / H) * 0.5 + biais[1] * z * 0.5) * L) / 2,
      y + (y > 0 ? pente[0] * x + pente[1] * z : 0) + (hasard() - 0.5) * 0.014,
      (z * P) / 2,
    ];
  };

  const liste = [
    [-0.5, 0.88], [-0.28, 1.01], [0.2 + 0.12 * hasard(), 1], [0.5, 0.87],
  ].map(([y, e]) => Array.from({ length: m }, (_, i) => pt(i, y * H, e)));
  const w = (p) => [0, 1, 2].map((q) => C[q] + U[q] * p[0] + V[q] * p[1] + W[q] * p[2]);
  const f = (plat, ...Q) => {
    const [A, B, D, E] = Q.map(w);
    const p = [0, 1, 2].map((i) => D[i] - A[i]);
    const q = [0, 1, 2].map((i) => E[i] - B[i]);
    const o = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    const distance = hypot(...o) || 1;
    macon.quad(...A, ...B, ...D, ...E, o[0] / distance, o[1] / distance, o[2] / distance, 0, plat);
  };

  macon.stone(1, WM.CUT);
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < m; i++) {
      const k = (i + 1) % m;
      f(false, liste[j][k], liste[j][i], liste[j + 1][i], liste[j + 1][k]);
    }
  }

  for (const [R, s] of [[liste[3], 1], [liste[0], 0]]) {
    for (let i = 0; i * 2 + 3 < m + 1; i++) {
      /* le dessus et le dessous : des bandes d'un bord à l'autre, sans arête */ const q = [
        i, i + 1, m - 2 - i, m - 1 - i,
      ];
      if (q[1] > q[2]) {
        break;
      }

      const Q = q.map((k) => R[k]);
      f(true, ...(s ? Q.reverse() : Q));
    }
  }
}

/** Une feuille de pierre : trois lobes qui sortent du bloc. */
function feuille(b, x) {
  for (const [u, h, w] of [[0, 0.165, 0.026], [-0.036, 0.125, 0.019], [0.036, 0.125, 0.019]]) {
    let p = [x, -0.055, 0.1];
    for (let j = 1; j <= 4; j++) {
      const t = j / 4;
      const q = [
        x + u * 1.25 * sin((t * PI) / 2), -0.055 + h * t, 0.1 + 0.034 * sin(t * PI * 0.92),
      ];
      pole(
        b,
        p,
        q,
        w * (0.55 + 0.45 * sin((t - 0.25) * PI)),
        w * (0.55 + 0.45 * sin(t * PI)),
        1,
        WM.CUT,
        7,
      );
      p = q;
    }
  }
}

/** Les nombres de coups qu'il faut, et ce qu'on voit entre deux. */
export const ETATS = {
  bloc: ['brut', 'taille1', 'taille2'],
  claveau: ['brut', 'claveau0', 'claveau1', 'claveau2'],
  solive: ['bille', 'bille1', 'bille2', 'bille3', 'bille4', 'bille5'],
};
const nombre = ETATS.solive.length;
/** Où en est la hachette le long du tronc, après k coups. */
export const auTronc = (k) => -1.15 + (2.3 * k) / nombre;

const INCL = 0.1626;
const CI = cos(INCL);
const SI = sin(INCL);
const caisse = (u, h, z = 0) => [u * CI + h * SI, 0.488 - u * SI + h * CI, z];
const UB = [CI, -SI, 0];
const VB = [SI, CI, 0];
/** Ce qu'on met dans une brouette, selon le nombre. */
const CHARGE = {
  B(b, nombre2) {
    const L = [[-0.255, 0.135, 0.03], [0.235, 0.135, -0.02], [-0.01, 0.398, 0.01]];
    for (let i = 0; i < nombre2; i++) {
      const [u, h, z] = L[i];
      pave(b, caisse(u, h, z), UB, VB, [0.23, 0.13, 0.16]);
    }
  },
  M(b, nombre2) {
    const L = [[-0.255, 0.14, 0.03], [0.235, 0.14, -0.02], [-0.01, 0.405, 0.01]];
    for (let i = 0; i < nombre2; i++) {
      const [u, h, z] = L[i];
      moellon(b, i, caisse(u, h, z), UB, VB);
    }
  },
  V(b, nombre2) {
    const L = [[-0.32, 0.135, 0.0], [-0.02, 0.135, 0.03], [0.29, 0.135, -0.01]];
    for (let i = 0; i < nombre2; i++) {
      const [u, h, z] = L[i];
      pave(b, caisse(u, h, z), [0, 0, 1], VB, [0.19, 0.13, 0.13]);
    }
  },
  P(b, nombre2) {
    b.tint = 2;
    for (let i = 0; i < nombre2; i++) {
      pave(
        b,
        caisse(0.02 + 0.012 * i, 0.262 + 0.026 * i, ((i % 2) - 0.5) * 0.02),
        UB,
        VB,
        [0.46, 0.01, 0.4],
        WM.IRON,
      );
    }

    b.tint = 0;
  },
};

/** Le plateau de levage : des planches, quatre cordes, un anneau. */
function plateau(macon) {
  for (let i = 0; i < 4; i++) {
    beam(macon, [-0.54, 0.03, -0.255 + i * 0.17], [0.54, 0.03, -0.255 + i * 0.17], 0.162, 0.04, 1);
  }

  for (const s of [-1, 1]) {
    beam(macon, [s * 0.4, -0.01, -0.33], [s * 0.4, -0.01, 0.33], 0.08, 0.05, 1);
  }

  for (const s of [-1, 1]) {
    for (const q of [-1, 1]) {
      pole(macon, [s * 0.47, -0.01, q * 0.3], [0, 1.02, 0], 0.012, 0.012, 1, WM.ROPE, 6);
    }
  }

  macon.stone(1, WM.IRON);
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * 2 * PI;
    const c = ((i + 1) / 10) * 2 * PI;
    pole(
      macon,
      [0, 1.07 + 0.055 * cos(angle), 0.055 * sin(angle)],
      [0, 1.07 + 0.055 * cos(c), 0.055 * sin(c)],
      0.012,
      0.012,
      1,
      WM.IRON,
      6,
    );
  }
}

export const HAUT_PLATEAU = 1.12;

/** Ajoute ces formes à toutes les autres. */
export function charges(F) {
  F.taille1 = (macon) => {
    macon.stone(1, WM.CUT);
    macon.box(0.07, 0.23, -0.13, 0.13, -0.16, 0.16, [0, 0, -1, 0, 0, 0]);
    brute(macon, -0.3, 0.075);
  };

  F.taille2 = (macon) => {
    macon.stone(1, WM.CUT);
    macon.box(-0.09, 0.23, -0.13, 0.13, -0.16, 0.16, [0, 0, -1, 0, 0, 0]);
    brute(macon, -0.3, -0.085);
  };

  const clav = (nombre2) => (macon) => {
    macon.stone(1, WM.CUT);
    macon.box(-0.19, 0.19, -0.13, 0.13, -0.13, 0.1, [0, 0, -1, 0, 0, 0]);
    pole(macon, [-0.19, -0.095, 0.108], [0.19, -0.095, 0.108], 0.032, 0.032, 1, WM.CUT, 9);
    for (let i = 0; i < nombre2; i++) {
      feuille(macon, (1 - i) * 0.125);
    }

    if (nombre2 < 3) {
      const x = 0.19 - nombre2 * 0.127;
      macon.stone(0.9, WM.CUT);
      macon.box(-0.185, x, -0.055, 0.125, 0.095, 0.128, [0, 0, 0, 0, 0, 0]);
    }
  };

  for (let i = 0; i < 3; i++) {
    F['claveau' + i] = clav(i);
  }

  F.claveau = clav(3);
  for (let n = 0; n < MOELLONS; n++) {
    F['moellon' + n] = (b) => moellon(b, n);
  }

  for (let k = 1; k < nombre; k++) {
    F['bille' + k] = (b) => {
      const x = auTronc(k);
      beam(b, [-1.15, 0, 0], [x, 0, 0], 0.22, 0.22, 1);
      pole(b, [x - 0.02, 0, 0], [1.15, 0, 0], 0.153, 0.145, 1, WM.BARK, 12);
    };
  }

  for (const cle in CHARGE) {
    for (let n = 1; n <= 3; n++) {
      F['brouette' + cle + n] = (b) => {
        chassis(b);
        CHARGE[cle](b, n);
      };
    }
  }

  const mets = (type, x, y, z, a) => (b) => {
    const f = b.f;
    b.f = frame(x, z, a, y);
    F[type](b);
    b.f = f;
  };

  const sur = (nom, liste) => {
    for (let nombre2 = 1; nombre2 <= liste.length; nombre2++) {
      F['pl' + nom + nombre2] = (b) => {
        plateau(b);
        for (let i = 0; i < nombre2; i++) {
          liste[i](b);
        }
      };
    }
  };

  const y = 0.05;
  sur(
    'bloc',
    [
      [0, 0.02], [-0.345, 0], [0.345, -0.02],
    ].map(([x, z], i) => mets('bloc', x, y + 0.13, z, PI / 2 + 0.04 * (i - 1))),
  );
  sur(
    'voussoir',
    [
      [0, 0.02], [-0.29, 0], [0.29, -0.02],
    ].map(([x, z], i) => mets('voussoir', x, y + 0.13, z, PI / 2 + 0.05 * (i - 1))),
  );
  sur(
    'claveau',
    [
      [0, 0.02], [-0.29, 0], [0.29, -0.02],
    ].map(([x, z], i) => mets('claveau', x, y + 0.13, z, PI / 2 + 0.05 * (i - 1))),
  );
  F.plvide = plateau;
  F.pileD = (b) => {
    for (let i = 0; i < 4; i++) {
      mets('dalle', 0.012 * (i % 2), i * 0.082, 0.01 * (i % 3), 0.05 * ((i % 3) - 1))(b);
    }
  };

  sur('mixte', [
    mets('seauMortier', 0.33, y, 0.02, 0.6), mets('bloc', -0.02, y + 0.13, 0, PI / 2 + 0.03),
    mets('bloc', -0.37, y + 0.13, 0.02, PI / 2 - 0.04),
  ]);
  sur(
    'feuilleP',
    [0, 1, 2].map((i) =>
      mets('feuilleP', 0.008 * i, y + 0.002 + i * 0.034, 0.006 * i, 0.03 * (i - 1)),
    ),
  );
}
