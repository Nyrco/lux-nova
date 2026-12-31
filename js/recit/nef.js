import { Quaternion, Vector3 } from 'three';
import { Mason, frame } from '../arch/builder.js';
import { WM } from '../world/works.js';
import { Marque } from './objets.js';
import { devant } from './gestes.js';
import { clamp, lerp } from '../core/util.js';
const { PI, sin, cos, max, min, random } = Math;

// Les piles de la nef, quand elles n'ont encore que trois assises : c'est là qu'on voit si
// l'ouvrage est bon.
const forge = (seed, action) => {
  const macon = new Mason(seed);
  macon.f = frame(0, 0, 0);
  action(macon);
  return macon.finish().geo;
};

/**
 * Une pierre taillée. teinte : 1 grise et dure, 2 jaune et tendre, 3 litée ; debout : ses feuilles
 * montent au lieu d'être couchées.
 */
function bloc(macon, x0, x1, y0, y1, z0, z1, teinte, debout = 0) {
  macon.stone(1, WM.CUT);
  macon.tint = teinte;
  const w = x1 - x0;
  const h = y1 - y0;
  const l = z1 - z0;
  for (const [n, liste, q] of [
    [[0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], w],
    [[1, 0, 0], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], l],
    [[0, 0, -1], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], w],
    [[-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], l],
  ]) {
    const I = liste.map((p, i) => {
      const u = i === 1 || i === 2 ? 1 : 0;
      const v = i > 1 ? 1 : 0;
      const e = [u * q, v * h, (1 - u) * q, (1 - v) * h];
      return macon.v(...p, ...n, ...(debout ? [e[1], e[0], e[3], e[2]] : e));
    });
    macon.quadI(...I, 0);
  }

  macon.tint = teinte === 3 ? (debout ? 3 : 4) : teinte;
  macon.quadI(
    ...[
      [x0, z1, 0, 0], [x1, z1, 1, 0], [x1, z0, 1, 1], [x0, z0, 0, 1],
    ].map(([x, z, u, v]) => macon.v(x, y1, z, 0, 1, 0, u * w, v * l, (1 - u) * w, (1 - v) * l)),
    0,
  );
  macon.tint = 0;
}

/**
 * Une assise de quatre pierres : j, place du joint ; T, leurs teintes (devant à gauche, devant à
 * droite, derrière).
 */
function assise(b, y0, y1, h, j, T, k = 0) {
  const g = 0.005;
  const m = 0.06 * (j > 0 ? 1 : -1);
  bloc(b, -h, j - g, y0, y1, m + g, h, T[0], k === 1);
  bloc(b, j + g, h, y0, y1, m + g, h, T[1], k === 2);
  bloc(b, -h, -j - g, y0, y1, -h, m - g, T[2]);
  bloc(b, -j + g, h, y0, y1, -h, m - g, T[3] ?? T[2]);
}

/** Lit de paille, avec des brins qui débordent. */
function chaume(macon, y, h) {
  const alea = macon.r;
  macon.stone(1, WM.HAY);
  macon.box(-h, h, y, y + 0.055, -h, h, [0, 0, 0, 0, 0, 0]);
  for (let i = 0; i < 230; i++) {
    const angle = alea() * 6.28;
    const q = 0.16 + alea() * 0.16;
    const w = 0.007 + alea() * 0.006;
    const x = (alea() * 2 - 1) * h;
    const z = (alea() * 2 - 1) * h;
    const cosinus = cos(angle);
    const sinus = sin(angle);
    const y0 = y + 0.058 + alea() * 0.03;
    const y1 = y0 + (alea() - 0.3) * 0.03;
    const d =
      Math.abs(x + cosinus * q) > h || Math.abs(z + sinus * q) > h ? -0.05 - alea() * 0.1 : 0;
    macon.stone(1, WM.HAY);
    macon.quad(
      x - cosinus * q + sinus * w,
      y0,
      z - sinus * q - cosinus * w,
      x - cosinus * q - sinus * w,
      y0,
      z - sinus * q + cosinus * w,
      x + cosinus * q - sinus * w,
      y1 + d,
      z + sinus * q + cosinus * w,
      x + cosinus * q + sinus * w,
      y1 + d,
      z + sinus * q - cosinus * w,
      0,
      1,
      0,
      0,
    );
  }
}

/** Mortier frais étalé, bosselé. */
function mortier(macon, x0, x1, z0, z1, y) {
  const nombre = 9;
  const m = 9;
  const liste = [];
  const alea = macon.r;
  macon.stone(1, WM.LIME);
  for (let i = 0; i <= nombre; i++) {
    for (let j = 0; j <= m; j++) {
      const u = i / nombre;
      const v = j / m;
      const e = min(1, min(u, 1 - u, v, 1 - v) * 9);
      liste.push(
        macon.v(
          lerp(x0, x1, u) + (alea() - 0.5) * 0.02,
          y + e * (0.022 + 0.016 * alea()),
          lerp(z0, z1, v) + (alea() - 0.5) * 0.02,
          (alea() - 0.5) * 0.3,
          1,
          (alea() - 0.5) * 0.3,
          1,
          1,
          1,
          1,
        ),
      );
    }
  }

  for (let i = 0; i < nombre; i++) {
    for (let j = 0; j < m; j++) {
      const a = i * (m + 1) + j;
      macon.quadI(liste[a], liste[a + 1], liste[a + m + 2], liste[a + m + 1], 0);
    }
  }
}

const H = 0.62;
const Y = [0.42, 0.78, 1.14, 1.5];
const PILES = {};
const FORMES = {
  tendre: (b) => {
    socle(b, 2);
    assise(b, Y[0], Y[1], H, 0.13, [1, 1, 1]);
    assise(b, Y[1], Y[2], H, -0.16, [1, 1, 1]);
    assise(b, Y[2], Y[3], H, 0.1, [1, 1, 1]);
  },
  debout: (b) => {
    socle(b, 1);
    assise(b, Y[0], Y[1], H, 0.13, [3, 3, 3]);
    assise(b, Y[1], Y[2], H, -0.12, [3, 3, 3], 2);
    assise(b, Y[2], Y[3], H, 0.1, [3, 3, 3]);
  },
  gel: (b) => {
    socle(b, 1);
    assise(b, Y[0], Y[1], H, 0.13, [1, 1, 1]);
    assise(b, Y[1], Y[2], H, -0.16, [1, 1, 1]);
    mortier(b, -H + 0.01, H - 0.01, -H + 0.01, H - 0.01, Y[2] - 0.004);
    bloc(b, 0.08, H, Y[2] + 0.02, Y[3] + 0.02, 0.02, H, 1);
  },
  bonne: (b) => {
    socle(b, 1);
    assise(b, Y[0], Y[1], H, 0.13, [1, 1, 1]);
    assise(b, Y[1], Y[2], H, -0.16, [1, 1, 1]);
    assise(b, Y[2], Y[3], H, 0.1, [1, 1, 1]);
    chaume(b, Y[3], H + 0.02);
  },
  paille: (b) => chaume(b, 0, H + 0.02),
};

/**
 * Le socle : une pierre large, son chanfrein, et le mortier qui se voit aux joints. a : teinte de
 * la pierre de devant, à gauche.
 */
function socle(macon, a) {
  const h = 0.76;
  assise(macon, 0, 0.31, h, -0.05, [a, 1, 1]);
  {
    const alea = macon.r;
    const liste = [0.7, 1.05, 1.45, 1.95];
    const nombre = 40;
    const liste2 = [];
    macon.stone(1, WM.EARTH);
    for (let i = 0; i <= nombre; i++) {
      const t = (i / nombre) * 2 * PI;
      const cosinus = cos(t);
      const sinus = sin(t);
      const q = 1 / max(Math.abs(cosinus), Math.abs(sinus));
      liste2.push(
        liste.map((d, j) => {
          const e =
            d * (j < 3 ? q : (q + 1) / 2 + 0.1) + (i % nombre && j ? (alea() - 0.5) * 0.1 : 0);
          return macon.v(
            cosinus * e,
            [0.045, 0.038, 0.026, -0.05][j] + (i % nombre && j < 3 ? alea() * 0.022 : 0),
            sinus * e,
            cosinus * 0.12,
            1,
            sinus * 0.12,
            1,
            1,
            1,
            1,
          );
        }),
      );
    }

    for (let i = 0; i < nombre; i++) {
      for (let j = 0; j < 3; j++) {
        macon.quadI(liste2[i][j], liste2[i + 1][j], liste2[i + 1][j + 1], liste2[i][j + 1], 0);
      }
    }
  }

  macon.stone(1, WM.LIME);
  macon.box(-H + 0.009, H - 0.009, 0.3, 1.13, -H + 0.009, H - 0.009, [0, 0, -1, 0, 0, 0]);
  macon.stone(1, WM.CUT);
  macon.tint = 1;
  const q = H + 0.012;
  for (let i = 0; i < 4; i++) {
    const cosinus = cos((i * PI) / 2);
    const sinus = sin((i * PI) / 2);
    const R = (x, y, z) => [cosinus * x + sinus * z, y, -sinus * x + cosinus * z];
    const A = R(-h, 0.31, h);
    const B = R(h, 0.31, h);
    const C = R(q, Y[0] - 0.008, q);
    const D = R(-q, Y[0] - 0.008, q);
    const n = R(0, 0.78, 0.62);
    macon.quad(...A, ...B, ...C, ...D, ...n, 0);
  }

  macon.tint = 0;
}

/** Pile en chantier, à poser au sol : sorte = tendre, debout, gel, bonne ; ou la paille seule. */
export function pile(Q, sorte) {
  const objet = Q.chose((PILES[sorte] ||= forge(811 + sorte.length * 7, FORMES[sorte])));
  objet.type = sorte === 'paille' ? 'paille' : 'pile';
  objet.m.ws.radius += 0.4;
  return objet;
}

/** La pierre à regarder : milieu de sa face, dans le repère de la pile. */
export const VUE = {
  tendre: [-0.42, 0.17, 0.77],
  debout: [0.24, 0.96, 0.63],
  gel: [-0.16, 1.16, 0.3],
  bonne: [0, 1.0, 0.63],
};
/**
 * Une croix de craie, deux traits, un par toucher. P : milieu de la face ; la face regarde le
 * joueur (+z du monde).
 */
export async function croix(Q, P, t = 0.13) {
  let liste = [P[0] + 0.1, P[1] - 0.3, P[2] + 0.3];
  let cible = liste;
  const stop = Q.chaque((dt) => {
    const k = 1 - Math.exp(-dt * 14);
    liste = liste.map((v, i) => v + (cible[i] - v) * k);
  });
  const objet = Q.chose('craie');
  const dir = new Vector3(0.45, -0.62, 0.64).normalize();
  const qa = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir);
  const vecteur = new Vector3(1, 1, 1);
  Q.mainsScene = () => (
    objet.oriente(liste[0], liste[1], liste[2] + 0.004, qa, vecteur),
    {
      d: {
        g: [liste[0] + 0.035, liste[1] - 0.045, liste[2] + 0.055],
        ax: [-0.35, 0.75, 0.3],
        dn: [-0.25, 0.35, -1],
      },
    }
  );
  await Q.attend(0.3);
  for (const s of [-1, 1]) {
    const A = [P[0] - s * t, P[1] + t, P[2] + 0.012];
    const B = [P[0] + s * t, P[1] - t, P[2] + 0.012];
    cible = A;
    await Q.toc('Marquer');
    Q.jeu.son('raye');
    const L = [[[-s * t, t], [s * t, -t]]];
    const q = Q.suit(new Marque(Q.monde, L, P, [1, 0, 0], [0, 0, 1], 0.011, null, true));
    q.montre(false);
    await Q.anime(0.26, (v) => {
      cible = liste = A.map((a, i) => lerp(a, B[i], v));
    });
    q.montre(true);
    cible = [B[0], B[1] - 0.05, B[2] + 0.1];
    await Q.attend(0.12);
  }

  await Q.anime(0.35, (v) => {
    cible = [P[0] + 0.2, P[1] - 0.5 * v, P[2] + 0.3];
  });
  stop();
  Q.mainsScene = null;
  Q.jette(objet);
}
