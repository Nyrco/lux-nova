import { MATS } from '../game/data.js';

// L'état du chantier raconté : de simples données, relues à chaque image par le monde (js/game/monde.js) pour montrer
// pierres, réserves, ateliers et ouvriers. Tout ce qu'il faut pour reprendre une partie est ici.
export const PARTI = { H: 30, naveD: 3, fleche: true, fleches: true, verre: 'bleu' };

export const neuf = () => ({
  v: 3, ch: 0, sc: 0, an: 1163, f: .30, bel: 1, rude: .5, par: { ...PARTI, ouvrages: ['ch-fond'] },
  works: {}, flags: {}, stock: {}, shops: {}, staff: {}, tech: { roue: false, brouette: false }, eq: {}, teams: 0, cour: 0, grue: false, fini: 0,
  cx: 1, outils: { beche: 0, panier: 0 }, faits: {}, su: [], choix: {}, bourse: 0, travail: null, val: { solide: 0, lumiere: 0, coeur: 0, temps: 0 }, joue: 0,
});

/** La chapelle de la pointe : le premier bout de l'église, debout dès la fin du premier chapitre. */
export const POINTE = ['cx-fond', 'cx-murs', 'cx-sol'];
/** Une partie d'avant la chapelle : après le premier chapitre, elle est bâtie ; dans le premier, on reprend à sa fosse. */
export function migre(s) {
  if (s.cx) return s; s.cx = 1; s.outils ||= { beche: 0, panier: 0 }; delete s.terre;
  if (s.ch > 0) { for (const id of POINTE) s.works[id] = { p: 1, st: 2, d: 1, prio: 1 }; for (const k of ['fosse', 'socle', 'pointe']) s.faits['t_' + k] = 1; s.flags.pointe = 1.45; }
  else if (s.sc > 3) { s.sc = 4; s.travail = null; const f = s.choix.fond; if (f != null) { s.val.solide -= [-2, -1, 2][f]; s.val.temps -= [1, 0, -1][f]; delete s.choix.fond; delete s.prof; } }
  return s;
}

export class Etat {
  constructor(s) { this.s = s; s.t = s.an + s.f; }
  get alloc() { return this.s.eq; }
  get f() { return this.s.f; }
  get bel() { return this.s.bel; }
  get total() { let n = 0; for (const k in this.s.staff) n += this.s.staff[k]; return n; }
  rude() { return this.s.rude; }
  /** Date du récit : année et moment de l'année (0 = 1er janvier). */
  date(an, f) { const s = this.s; if (an) s.an = an; if (f != null) s.f = f; s.t = s.an + s.f; }
  /** Réserves visibles dans la cour, de 0 à 1. */
  reserve(o) { for (const k in o) this.s.stock[k] = o[k] * MATS[k].max; }
  atelier(...L) { for (const k of L) this.s.shops[k] = 1; }
  gens(o) { Object.assign(this.s.staff, o); }
  /** Avance un ouvrage jusqu'à p (0..1). d : fouille, pour les fondations. eq : ouvriers visibles dessus. */
  ouvrage(id, p, { d, eq, strike } = {}) { const w = this.s.works[id] ||= { p: 0, st: 1, d: 0, prio: 1 }; w.p = p; w.st = p >= 1 ? 2 : 1; if (d != null) w.d = d; if (strike != null) w.strike = strike; if (eq != null) this.s.eq[id] = eq; if (p >= 1) this.s.eq[id] = 0; return w; }
}
