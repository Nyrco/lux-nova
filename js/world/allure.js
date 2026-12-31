import { CLIPS } from './gestes.js';
const { abs, floor, max, min, round, sqrt } = Math;

// L'allure des gens qui vont quelque part. Le pied posé ne glisse pas : le rythme des jambes suit
// toujours le chemin fait.
// On part le corps au-dessus d'un pied, on prend de la vitesse, on freine, et les derniers pas se
// règlent pour s'arrêter de même.
const ACC = 3.2;
const FREIN = 2.4;
const LENT = 0.34;
/**
 * Moment du pas où le corps passe au-dessus du pied posé (l'autre jambe en est au même point un
 * demi-tour plus tard).
 */
export const APLOMB = 0.26;
const frac = (x) => x - floor(x);
/**
 * Une image de marche. p : le personnage ; reste : mètres jusqu'à l'arrivée ; v1 : l'allure voulue
 * (m/s) ; clip : sa marche. Rend les mètres à faire.
 */
export function marche(p, reste, v1, clip, dt) {
  const [T, , v] = CLIPS[clip];
  const v0 = v * p.s;
  const demi = (v0 * T) / 2;
  if (dt <= 0) {
    return 0;
  }

  const part = p.clip !== clip && !CLIPS[p.clip]?.[2];
  if (part) {
    p.vm = LENT;
  }

  p.vm = min(v1, (p.vm || LENT) + ACC * dt, sqrt(2 * FREIN * reste) + LENT);
  const d = min(reste, p.vm * dt);
  let k = 1;
  const n = reste / demi;
  if (n < 6) {
    const h = (part ? APLOMB : p.t1) * 2;
    const m = frac(APLOMB * 2 - h);
    const t = m + max(0, round(n - m));
    k = min(1.3, max(0.75, t / n));
  }

  p.clip = clip;
  p.rate = (d / dt / v0) * k;
  return d;
}

/**
 * Se tourner sur place : on piétine, au lieu de pivoter comme sur un plateau. e : l'écart d'angle.
 * Vrai tant qu'on tourne.
 */
export function pivote(p, e, dt, vite = 3.6, vmax = 3.4) {
  const a = abs(e);
  if (a > 0.5) {
    p.piv = 1;
  } else if (a < 0.07) {
    p.piv = 0;
  }

  const m = e * min(1, dt * vite);
  const l = vmax * dt;
  p.a += m > l ? l : m < -l ? -l : m;
  return !!p.piv;
}
