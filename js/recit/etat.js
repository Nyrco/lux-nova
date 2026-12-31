import { MATS } from '../game/data.js';
import { MOTTES } from '../world/mottes.js';

// L'état du chantier raconté : de simples données, relues à chaque image par le monde
// (js/game/monde.js) pour montrer
// pierres, réserves, ateliers et ouvriers. Tout ce qu'il faut pour reprendre une partie est ici.
export const PARTI = { H: 30, naveD: 3, fleche: true, fleches: true, verre: 'bleu' };

export const neuf = () => ({
  v: 3,
  ch: 0,
  sc: 0,
  an: 1163,
  f: 0.3,
  bel: 1,
  rude: 0.5,
  par: { ...PARTI, ouvrages: ['ch-fond'] },
  works: {},
  flags: {},
  stock: {},
  shops: {},
  staff: {},
  tech: { roue: false, brouette: false },
  eq: {},
  teams: 0,
  cour: 0,
  grue: false,
  fini: 0,
  cx: 1,
  outils: { beche: 0, panier: 0 },
  faits: {},
  su: [],
  choix: {},
  bourse: 0,
  travail: null,
  val: { solide: 0, lumiere: 0, coeur: 0, temps: 0 },
  joue: 0,
});

/**
 * La chapelle de la pointe : le premier bout de l'église, debout dès la fin du premier chapitre.
 */
export const POINTE = ['cx-fond', 'cx-murs', 'cx-sol'];
/**
 * Une fosse commencée quand la terre était en carrés (84 endroits, trois lits) : on la retrouve
 * aussi creuse, en mottes (252 endroits, quatre lits).
 */
export function enMottes(s) {
  const fosse = s.fosse;
  const liste = fosse?.l || '';
  if (liste.length !== 84) {
    return s;
  }

  const bord = (x, z) =>
    Math.max(
      42.1 - x,
      x - 47.82,
      Math.abs(z) - 4.2,
      (Math.abs(z) - 4.2) * 0.951 + (x - 44.57) * 0.309,
      (Math.abs(z) - 3.68) * 0.588 + (x - 46.17) * 0.809,
    );
  const liste2 = [];
  for (let j = 0; j < 12; j++) {
    for (let i = 0; i < 9; i++) {
      const x = 42.45 + i * 0.7;
      const z = -3.85 + j * 0.7;
      if (bord(x, z) < -0.04) {
        liste2.push([x, z]);
      }
    }
  }

  const liste3 = [];
  for (let i = 0; i < MOTTES.length; i += 2) {
    liste3.push([42 + MOTTES[i] / 100, MOTTES[i + 1] / 100 - 4.2]);
  }

  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const n0 = [...liste].reduce((total, valeur) => total + +valeur, 0);
  const L = liste3.map((p) => {
    let b = 0;
    liste2.forEach((c, rang) => {
      if (d(c, p) < d(liste2[b], p)) {
        b = rang;
      }
    });
    return Math.round((+liste[b] * 4) / 3);
  });
  for (let m = 1; m;) {
    m = 0;
    L.forEach((v, i) =>
      liste3.forEach((p, rang) => {
        if (rang !== i && L[i] > L[rang] + 1 && d(liste3[i], p) < 0.6) {
          L[i] = L[rang] + 1;
          m = 1;
        }
      }),
    );
  }

  const n = L.reduce((total, valeur) => total + valeur, 0);
  const v = Math.max(0, n - Math.round((n0 - Math.min(n0, fosse.v || 0)) * 4));
  s.fosse = { l: L.join(''), v, b: 0 };
  if (s.travail?.id === 'fosse') {
    s.travail.f = [n, v];
    s.travail.moi = (s.travail.moi || [0, 0]).map((q) => q * 4);
  }

  return s;
}

/**
 * Une partie d'avant la chapelle : après le premier chapitre, elle est bâtie ; dans le premier, on
 * reprend à sa fosse.
 */
export function migre(s) {
  enMottes(s);
  if (s.cx) {
    return s;
  }

  s.cx = 1;
  s.outils ||= { beche: 0, panier: 0 };
  delete s.terre;
  if (s.ch > 0) {
    for (const id of POINTE) {
      s.works[id] = { p: 1, st: 2, d: 1, prio: 1 };
    }

    for (const k of ['fosse', 'socle', 'pointe']) {
      s.faits['t_' + k] = 1;
    }

    s.flags.pointe = 1.45;
  } else if (s.sc > 3) {
    s.sc = 4;
    s.travail = null;
    const fond = s.choix.fond;
    if (fond != null) {
      s.val.solide -= [-2, -1, 2][fond];
      s.val.temps -= [1, 0, -1][fond];
      delete s.choix.fond;
      delete s.prof;
    }
  }

  return s;
}

export class Etat {
  constructor(s) {
    this.s = s;
    s.t = s.an + s.f;
  }

  get alloc() {
    return this.s.eq;
  }

  get f() {
    return this.s.f;
  }

  get bel() {
    return this.s.bel;
  }

  get total() {
    let n = 0;
    for (const cle in this.s.staff) {
      n += this.s.staff[cle];
    }

    return n;
  }

  rude() {
    return this.s.rude;
  }

  /** Date du récit : année et moment de l'année (0 = 1er janvier). */
  date(an, f) {
    const s = this.s;
    if (an) {
      s.an = an;
    }

    if (f != null) {
      s.f = f;
    }

    s.t = s.an + s.f;
  }

  /** Réserves visibles dans la cour, de 0 à 1. */
  reserve(o) {
    for (const cle in o) {
      this.s.stock[cle] = o[cle] * MATS[cle].max;
    }
  }

  atelier(...L) {
    for (const k of L) {
      this.s.shops[k] = 1;
    }
  }

  gens(o) {
    Object.assign(this.s.staff, o);
  }

  /**
   * Avance un ouvrage jusqu'à p (0..1). d : fouille, pour les fondations. eq : ouvriers visibles
   * dessus.
   */
  ouvrage(id, p, { d, eq, strike } = {}) {
    const w = (this.s.works[id] ||= { p: 0, st: 1, d: 0, prio: 1 });
    w.p = p;
    w.st = p >= 1 ? 2 : 1;
    if (d != null) {
      w.d = d;
    }

    if (strike != null) {
      w.strike = strike;
    }

    if (eq != null) {
      this.s.eq[id] = eq;
    }

    if (p >= 1) {
      this.s.eq[id] = 0;
    }

    return w;
  }
}
