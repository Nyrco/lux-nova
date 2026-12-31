import { OEIL, ecart } from './marche.js';
import { prises } from './objets.js';
import { clamp, lerp } from '../core/util.js';
const { PI, sin, cos, abs, hypot, atan2, min, max } = Math;

// De quoi écrire un geste d'un seul mouvement : la valeur au fil du temps, les pieds, les yeux, et
// l'outil qui frappe.

/**
 * Une valeur au fil du geste : L, des repères [instant, valeur]. Entre deux, on part et l'on arrive
 * en douceur ; 'i' : on arrive lancé.
 */
export const fil = (u, liste) => {
  let i = 1;
  while (i < liste.length - 1 && u > liste[i][0]) {
    i++;
  }

  const [a, p] = liste[i - 1];
  const [b, q, e] = liste[i];
  const k = clamp((u - a) / (b - a));
  return lerp(p, q, e === 'i' ? k * k : k * k * (3 - 2 * k));
};

/**
 * Les pieds glissent un peu, pour être à la bonne distance de ce qu'on fait : de d0 à d1. fn(k) à
 * appeler pendant le geste.
 */
export function recule(joueur, x, z, d0, d1) {
  const distance = hypot(joueur.x - x, joueur.z - z) || 1e-3;
  const part = clamp(distance, d0, d1);
  const g = (min(0.6, abs(part - distance)) * Math.sign(part - distance)) / distance;
  const x0 = joueur.x;
  const z0 = joueur.z;
  const X = x0 + (x0 - x) * g;
  const Z = z0 + (z0 - z) * g;
  const y = joueur.hauteur(X, Z);
  return abs(part - distance) < 0.03 ||
    abs(y - joueur.hauteur(x0, z0)) > 0.3 ||
    !joueur.libre(X, Z, y)
    ? () => {}
    : (k) => {
        const e = k * k * (3 - 2 * k);
        joueur.x = lerp(x0, X, e);
        joueur.z = lerp(z0, Z, e);
      };
}

/**
 * Le regard ne va là que s'il en est loin : tant qu'on voit ce qu'on fait, il appartient au joueur.
 */
export function voit(joueur, x, y, z, s = 0.5) {
  const distance = hypot(x - joueur.x, z - joueur.z);
  const a = abs(ecart(joueur.cap, atan2(joueur.x - x, joueur.z - z)));
  const angle = atan2(y - joueur.y - OEIL, distance);
  if (a > 0.3 || abs(angle - joueur.inclinaison) > 0.34) {
    joueur.regarde(x, y, z, s, 7);
  }
}

/**
 * Se place devant son ouvrage : (x, y, z), ce qu'on regarde ; d : à quelle distance ; a : de quel
 * côté (cotes : ou bien du côté opposé, si l'on en est plus près) ; h : hauteur des yeux.
 */
export async function campe(R, x, y, z, d, { a = null, cotes = 0, h = OEIL, sol = null } = {}) {
  const joueur = R.joueur;
  const angle = atan2(joueur.x - x, joueur.z - z);
  if (a == null) {
    a = angle;
  } else if (cotes && abs(ecart(a, angle)) > PI / 2) {
    a += PI;
  }

  const X = x + sin(a) * d;
  const Z = z + cos(a) * d;
  const g = sol ?? R.monde.habitants.ground(X, Z);
  const t = clamp(hypot(joueur.x - X, joueur.z - Z) * 0.42, 0.12, 0.42);
  joueur.poste([X, g + h, Z], [x, y, z], t);
  if (t > 0.16) {
    await R.attend(t * 0.55);
  }

  return { a, x: X, z: Z, g };
}

/**
 * Les mains ne sautent pas d'une prise à l'autre : elles y vont vite. fn(dt) → { d, g } ; v :
 * vivacité.
 */
export function mains(fn, v = 26) {
  const P = { d: null, g: null };
  return (dt) => {
    const r = fn(dt) || {};
    const k = 1 - Math.exp(-v * dt);
    const table = {};
    for (const c of ['d', 'g']) {
      const q = r[c];
      if (!q) {
        P[c] = null;
        continue;
      }

      const p = P[c];
      P[c] =
        p && q.leste !== 1
          ? q.g.map((n, i) =>
              lerp(p[i], n, hypot(q.g[0] - p[0], q.g[1] - p[1], q.g[2] - p[2]) < 0.1 ? 1 : k),
            )
          : q.g.slice();
      table[c] = { ...q, g: P[c] };
    }

    return table;
  };
}

/**
 * Pose un maillet (ou un marteau, une hachette) au-dessus du point P. u : 0 levé, 1 au contact ;
 * q.a : le côté où l'on se tient ; l : de combien il s'écarte à droite quand on le lève, pour
 * laisser voir l'ouvrage.
 */
export function brandit(o, q, P, u, l = 0.2) {
  const angle = q.a;
  const fx = -sin(angle);
  const fz = -cos(angle);
  const rx = cos(angle);
  const rz = -sin(angle);
  const th = lerp(1.35, -0.1, u);
  const hauteur = lerp(0.4, 0.33, u);
  const h1 = lerp(0.42, 0.085, u);
  o.pose(
    P[0] - fx * hauteur + rx * l * (1 - u),
    P[1] + h1,
    P[2] - fz * hauteur + rz * l * (1 - u),
    angle,
    -(PI / 2 - th),
    -0.9 * l * (1 - u),
  );
  return prises(o).d;
}

/**
 * L'élan d'un coup, de 0 à 1 : on lève, on frappe à l'instant h, l'outil rebondit et attend la
 * suite.
 */
export const elan = (u, h = 0.5, repos = 0.42) =>
  fil(u, [[0, repos], [h * 0.52, -0.12], [h, 1, 'i'], [h + 0.1, 0.94], [1, repos]]);
