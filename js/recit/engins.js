import { GND } from '../world/terrain.js';
const { PI, hypot, abs, max, min, sign } = Math;

// La grande roue : l'homme qui marche dedans, la roue qu'il fait tourner et la corde qu'elle
// enroule vont ensemble.
// Cotes de la forme « roueT » (objets.js) : plancher et tasseaux, tambour de corde, demi-largeur.
/** Rayon où l'on pose le pied. */
export const SOL_ROUE = 2.0;
/** Hauteur de l'axe au-dessus du sol. */
export const AXE_ROUE = 2.42;
const TAMBOUR = 0.186;
const ZT = 0.97;
const BORD = 2.17;
const LARGE = 0.63;
/** Deux pas de celui qui y marche (geste « roue »), pour quelqu'un d'un mètre soixante-dix. */
const FOULEE = 0.82;

/**
 * Point du tambour d'où part la corde vers P : là où elle est tangente, du côté qui l'enroule quand
 * on lève. s : de quel côté est le tambour.
 */
export function brin(x, y, z, s, P) {
  const dx = P[0] - x;
  const dy = P[1] - y;
  const distance = hypot(dx, dy) || 1;
  return [x + (TAMBOUR * dy) / distance, y - (TAMBOUR * dx) / distance, z + s * ZT];
}

/** Au plus près, de combien la corde passe à côté de la roue ; négatif : elle la traverse. */
export function passe(x, y, z, s, P) {
  const A = brin(x, y, z, s, P);
  let m = 1e9;
  for (let i = 0; i <= 400; i++) {
    const t = i / 400;
    const dx = A[0] + (P[0] - A[0]) * t - x;
    const dy = A[1] + (P[1] - A[1]) * t - y;
    const dz = A[2] + (P[2] - A[2]) * t - z;
    m = min(m, max(abs(dz) - LARGE, hypot(dx, dy) - BORD));
  }

  return m;
}

export class GrandeRoue {
  /**
   * x, z : où ; g : le sol ; P : la poulie où monte la corde. Le tambour se met du côté où la corde
   * passe au large de la roue.
   */
  constructor(recit, x, z, P, g = GND) {
    this.x = x;
    this.y = g + AXE_ROUE;
    this.z = z;
    this.g = g;
    this.th = 0;
    this.s = 0;
    this.pied = recit.chose('roueS');
    this.t = recit.chose('roueT');
    this.vers(P);
  }

  /** La poulie a bougé : on retourne la roue si la corde devait la frôler. */
  vers(P) {
    const { x, y, z } = this;
    const a = passe(x, y, z, 1, P);
    const b = passe(x, y, z, -1, P);
    const s = abs(a - b) > 0.1 ? (a > b ? 1 : -1) : this.s || sign(P[2] - z) || 1;
    if (s !== this.s) {
      this.s = s;
      this.a = s > 0 ? 0 : PI;
      this.pied.pose(x, this.g, z, this.a);
      this.tourne(0);
    }

    return this;
  }

  /** Avance de d radians ; positif : on lève. */
  tourne(d) {
    this.th += d;
    this.t.pose(this.x, this.y, this.z, this.a, 0, this.s * (0.3 - this.th));
    return this;
  }

  /** D'où part la corde qui monte vers P. */
  brin(P) {
    return brin(this.x, this.y, this.z, this.s, P);
  }

  /**
   * Quelqu'un marche dedans : ses pieds suivent le plancher, dans les deux sens. f : où il en est
   * de son pas.
   */
  marcheur(acteur, f = 0) {
    acteur.cale = () => f + (this.th * SOL_ROUE) / (FOULEE * (acteur.p.s || 1));
    return acteur;
  }
}
