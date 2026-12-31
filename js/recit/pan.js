import { OEIL } from './marche.js';
import { elever, leve, taille } from './chaine.js';
import { GrandeRoue } from './engins.js';
import { Murs, cheville, cintrer, echafaude, frappe, tailler } from './murs.js';
import { Passerelle, en } from './trajet.js';
import { PANS, cadre, lePlusBas, piecesDe } from './pans.js';
import { Carriere, sienne } from './pierres.js';
import { LIFT } from '../world/works.js';
import { clamp } from '../core/util.js';
const { PI, sin, cos, min, max, floor, atan2 } = Math;

// Un pan de grand mur, bâti comme la chapelle (murs.js) : une pierre brute au tréteau, droite,
// posée à côté, reprise, portée à pied, mise à sa place.
// Quand le mur passe au-dessus des bras, on monte l'échafaudage d'un étage ; quand un arc se ferme,
// on dresse son cintre. Rien d'autre ne bouge :
// les autres équipes ont fait leur part avant, et le temps ne passe qu'entre deux scènes. Quelles
// pierres, et d'où : pans.js.

/**
 * Les montages d'un pan. U : ses pierres, dans l'ordre ; F : ses cintres ; k0 : l'étage où l'on
 * arrive. n : combien de gestes ; paie : en deniers.
 */
export function montagesPan(U, F, k0, gages = 1) {
  const h = max(k0, ...U.map((element) => element.etage));
  const liste = [];
  for (let k = k0 + 1; k <= h; k++) {
    liste.push({ g: 'etage', k, r: U.findIndex((element) => element.etage === k), n: 7, paie: 4 });
  }

  for (const f of F) {
    liste.push({
      g: 'cintre',
      f,
      r: f.r,
      genre: f.genre,
      n: f.a > 1.5 ? 4 : 2,
      paie: f.a > 1.5 ? 3 : 1,
    });
  }

  liste.sort((premier, second) => premier.r - second.r);
  if (F.length) {
    liste.push({ g: 'decintre', r: U.length, n: 4, paie: 3 });
  }

  for (const X of liste) {
    X.paie = Math.round(X.paie * gages);
  }

  return liste;
}

/** Où il est le long des planches, sans en tomber. */
const lelong = (travail, c, marge = 0.6) => {
  const q = travail.K.q;
  const u = cos(q.a) * (c[0] - q.x) - sin(q.a) * (c[2] - q.z);
  const l = q.L / 2 - marge;
  return clamp(u, -l, l);
};

const SUITES = {
  etage: {
    ic: 'pose',
    nom: () => 'Échafauder',
    but: () => 'Montez l’échafaudage d’un étage.',
    ou: (travail) => en(travail.K.q, 0, 0.5, travail.pl.haut() + 1.2),
    pas: (travail, X, i) => {
      if (i >= 4) {
        return cheville(travail, X, i - 4, X.k);
      }

      const q = travail.K.q;
      const bas = travail.pl.haut(X.k - 1);
      const sens = i < 2 ? -1 : 1;
      const u = (sens * q.L) / 4;
      const p = en(q, u - sens * 1.55, 0.62, bas + OEIL);
      const v = en(q, u, 0.66, bas + 1.45);
      return {
        but: SUITES.etage.but(X),
        nom: i % 2 ? 'Poser les claies' : 'Dresser les perches',
        va: () => travail.campe(p, v, { haut: true }),
        fait: () => echafaude(travail, i % 2, p, v, bas),
      };
    },
  },
  cintre: {
    ic: 'pose',
    nom: () => 'Poser le cintre',
    but: (X) =>
      X.genre === 'baie'
        ? 'Posez un petit cintre : la fenêtre va se fermer.'
        : X.f.f.rose
          ? 'Dressez le grand cintre rond, dans la rose.'
          : 'Dressez le cintre, sous l’arc.',
    ou: (travail, X) => en(travail.K.q, lelong(travail, X.f.c), 0.3, travail.pl.haut() + 1.2),
    pas: (travail, X, i) => {
      const q = travail.K.q;
      const h = travail.pl.haut();
      const der = i === X.n - 1;
      const l = min(X.f.a * 0.6, 2.2);
      const u = lelong(travail, X.f.c) + (X.n > 2 ? [-l, l, 0, 0][i] : 0);
      const y = clamp(X.f.c[1] + [0.2, 0.2, 0.9, 0.2][i], h + 0.7, h + 2.2);
      const p = en(q, clamp(u, -q.L / 2 + 0.5, q.L / 2 - 0.5), 0.72, h + OEIL);
      const v = en(q, u, -0.5, y);
      const angle = atan2(p[0] - v[0], p[2] - v[2]);
      const va = () => {
        travail.quoi.a = angle;
        return travail.campe(p, v);
      };

      if (der) {
        const B = [p[0] - sin(angle) * 0.95, p[1] - 0.42, p[2] - cos(angle) * 0.95];
        return {
          but: 'Calez-le, d’un coup de maillet.',
          nom: 'Caler',
          va,
          fait: () =>
            frappe(
              travail,
              () => B,
              (k) => travail.etat(k * 0.999),
            ),
        };
      }

      return {
        but: SUITES.cintre.but(X),
        nom: 'Poser le cintre',
        va,
        fait: () => cintrer(travail, p, v, X.genre === 'baie' ? 0.42 : 0.62),
      };
    },
  },
  decintre: {
    ic: 'frappe',
    nom: () => 'Ôter le cintre',
    but: () => 'Ôtez le bois : la pierre doit se tenir seule.',
    ou: (travail) =>
      en(travail.K.q, lelong(travail, travail.sousArc), 0.3, travail.pl.haut() + 1.1),
    pas: (travail, X, i) => {
      const recit = travail.recit;
      const q = travail.K.q;
      const sousArc = travail.sousArc;
      const k = clamp(floor((sousArc[1] - q.y0) / LIFT), travail.K.k0, travail.etage);
      const h = travail.pl.haut(k); /* à hauteur des coins, deux planchers plus bas peut-être */
      const u = lelong(travail, sousArc);
      const p = en(q, u, 0.6, h + OEIL);
      const v = en(q, u, -0.6, clamp(sousArc[1] + 0.6, h - 0.3, h + 2));
      return {
        but: i < 3 ? 'Chassez les coins, sous le cintre.' : null,
        nom: 'Chasser les coins',
        va: () => {
          travail.quoi.a = q.a;
          return travail.campe(p, v, { haut: k < travail.etage, d: i === 3 ? 0.5 : null });
        },
        async fait() {
          if (i < 3) {
            await frappe(
              travail,
              (k) => [p[0] - sin(q.a) * 0.95, p[1] - 0.45 - 0.03 * (i + k), p[2] - cos(q.a) * 0.95],
              (k) => travail.etat(k * 0.999),
            );
            return;
          }

          travail.quoi.mt?.montre(false);
          recit.mainsScene = null;
          recit.jeu.son('craque');
          await recit.anime(1.1, (avancee) => travail.etat(avancee * 0.999));
          await recit.attend(0.6);
        },
      };
    },
  },
};
/** Une valeur, ou ce qui la calcule d'après le plan. */
const val = (x, recit) => (typeof x === 'function' ? x(recit.monde.plan.D, recit) : x);

export class Pan extends Murs {
  get X() {
    return PANS[this.id];
  }

  installe() {
    const recit = this.recit;
    const monde = recit.monde;
    const echafaudages = monde.echafaudages;
    const batiment = monde.batiment;
    const X = this.X;
    const D = monde.plan.D;
    const t = this.t;
    const liste = piecesDe(X, batiment.by[X.o], D);
    liste.forEach((element, i) => {
      let A;
      batiment.prete(
        element,
        sienne(element.p, (c, b, q, F) => X.dans(c, b, (A ??= X.arc?.(F)), q, i, D)),
      );
    });
    const K = (this.K = cadre(
      X,
      liste[0].p,
      lePlusBas(liste.map((element) => ({ p: element.p, part: element.part }))),
    ));
    const [s, c] = K.dehors;
    const C = (this.C = new Carriere(monde, X.o, {
      L: liste,
      etage: K.etage,
      depart: K.depart,
      ensemble: X.ensemble,
      tot: X.tot,
      bois: X.bois,
      poste: (o) => ({
        p: [o.c[0] + s * 1.2, o.c[1] + 0.7, o.c[2] + c * 1.2],
        y: K.sol(o.etage),
        v: o.c,
        a: K.q.a,
      }),
    }));
    this.N = C.N;
    for (const k of ['f', 'moi']) {
      t[k] = t[k].map((v) => min(v, C.N));
    }

    this.d = t.f.slice();
    C.commence(t.f[2]);
    this.M = montagesPan(C.U, C.F, K.k0, this.D.gages);
    t.m = min(t.m, this.M.length);
    this.fini = this.complet;
    const der = C.F[C.F.length - 1];
    this.sousArc = der ? der.c : liste[0].p;
    /* les échafaudages d'avant s'en vont, le nôtre les remplace */
    const ensemble = new Set(liste.flatMap((it) => echafaudages.byItem.get(it) || []));
    for (const q of ensemble) {
      q.main = 0;
    }

    if (!X.sol) {
      echafaudages.cols.set('pan', K.q);
    }

    this.pl = new Passerelle(recit, K, X);
    this.piece = {};
    this.lache = recit.suit({
      ote: () => {
        C.lache();
        if (recit.joueur.niveau) {
          recit.joueur.change(null);
        }

        this.marque = null;
        for (const q of ensemble) {
          q.main = null;
          q.h = q.tgt = 0;
        }

        echafaudages.cols.delete('pan');
        echafaudages.dirty = true;
      },
    });
    this.etat(0);
    C.montre();
  }

  get q0() {
    return this.K.q;
  }

  get u0() {
    return this.X.up || 0;
  }

  niv(k) {
    return this.K.sol(k);
  }

  geste_(X) {
    return SUITES[X.g];
  }

  dits_(X) {
    const t = this.t;
    const k = X.g === 'cintre' ? X.genre : X.g;
    const L = this.D.dits?.[k];
    if (!L || (t.dits ||= []).includes(k)) {
      return null;
    }

    t.dits.push(k);
    return L;
  }

  get etage() {
    let k = this.K ? this.K.k0 : 0;
    for (let i = 0; i < this.t.m; i++) {
      if (this.M[i].g === 'etage') {
        k = this.M[i].k;
      }
    }

    return k;
  }

  get levee() {
    return !this.X.sol;
  }

  get large() {
    return false;
  }

  etat(k = 0) {
    const echafaudages = this.recit.monde.echafaudages;
    const t = this.t;
    const q = this.K.q;
    let h = this.K.k0;
    let haut = h;
    let dec = 0;
    this.M.forEach((element, i) => {
      const a = i < t.m ? element.n : i === t.m ? t.mi + k : 0;
      if (element.g === 'etage') {
        if (a > 0) {
          h = element.k - 1 + clamp(a / 4);
        }

        if (a >= 4) {
          haut = element.k;
        }
      } else if (element.g === 'cintre') {
        if (element.f.w) {
          element.f.w.tenu = a / element.n;
        }
      } else {
        dec = a;
      }
    });
    if (q.main !== h) {
      q.main = h;
      echafaudages.dirty = true;
    }

    if (dec) {
      for (const f of this.C.F) {
        if (f.w) {
          f.w.bas = min(dec, 3) * 0.08;
          f.w.tenu = 1 - clamp(dec - 3);
        }
      }
    }

    if (this.levee) {
      const piece = this.piece;
      const L = this.place(haut);
      piece.ch ||= this.recit.chose('cheville');
      piece.ch.pose(...en(q, this.u0, 1.05 + 0.17, L.y - 1.12 - 0.06), L.a);
      this.plante(L);
    }

    if (!k) {
      this.pl.dresse(this.etage);
      this.deplace();
    }
  }

  /** La corde va de la potence à la grande roue, s'il y en a une. */
  plante(point) {
    const v = this.L;
    super.plante(point);
    if (this.L === v || !this.D.W) {
      return;
    }

    const recit = this.recit;
    const P = [point.x - sin(point.a) * 0.11, point.y - 0.15, point.z - cos(point.a) * 0.11];
    const [x, z] = val(this.D.W, recit);
    if (!this.W) {
      this.W = new GrandeRoue(recit, x, z, P, recit.monde.habitants.ground(x, z));
      this.c1 = recit.corde(0.016, 12);
    }

    this.c1.tend(P, this.W.vers(P).brin(P), 0.3);
  }

  coin(bas, i) {
    if (bas) {
      const p = super.coin(true, i);
      if (this.D.gauche) {
        p[0] = 2 * this.B.x - p[0];
        p[1] = this.recit.monde.habitants.ground(p[0], p[2]);
      }

      return p;
    }

    const S = 3;
    const q = i % S;
    const u = this.u0 + this.pl.s * (0.8 + q * 0.78);
    const p = en(this.K.q, u, 0.92, this.pl.haut());
    return [...p, this.K.q.a + (((q * 1.7) % 1) - 0.5) * 0.14, S];
  }

  vide(c, l) {
    const [s, k] = this.K.dehors;
    return [s * l, k * l];
  }

  // ── Ce qu'on peut faire ────────────────────────────────────────────────────
  actions(met) {
    const E = this.E;
    const X = this.mt;
    const marque = this.marque;
    if (this.main) {
      met({ ou: () => marque.c, nom: 'Poser la pierre', ic: 'pose', r: marque.r }, 2, () =>
        this.maconne(),
      );
      return;
    }

    let la = [0, -99, 0];
    const prends = () => {
      const point = this.bonne();
      return (la = point ? [point.x, point.y, point.z] : la);
    };

    const prendre = () =>
      met(
        { ou: prends, nom: 'Prendre une pierre', ic: 'main', r: 1.3, si: () => !!this.bonne() },
        2,
        () => this.prendre(),
      );
    if (X && (this.haut || !this.etage)) {
      const S = this.geste_(X);
      met({ ou: () => S.ou(this, X), nom: S.nom(X), ic: S.ic, r: 2.4 }, 9, () => this.bati(X, S));
    }

    if (this.haut) {
      prendre();
      met(
        {
          ou: () => en(this.K.q, this.pl.ue, 1.15, this.pl.haut() + 0.7),
          nom: 'Descendre',
          ic: 'marche',
          r: 1.1,
        },
        11,
        () => this.echelle(false),
      );
      return;
    }

    met(
      { ou: () => E[0].ou(this), nom: E[0].nom, ic: 'frappe', r: 1.9, si: () => this.peut(0) },
      0,
      () => this.geste(0),
    );
    if (!this.etage) {
      prendre();
      return;
    }

    met(
      { ou: () => E[1].ou(this), nom: E[1].nom, ic: E[1].ic, r: E[1].r, si: () => this.peut(1) },
      1,
      () => this.geste(1),
    );
    met(
      {
        ou: () => {
          const [x, z] = this.pl.bas();
          return [x, this.pl.sol(x, z) + 1.3, z];
        },
        nom: 'Monter à l’échelle',
        ic: 'marche',
        r: 1.7,
      },
      11,
      () => this.echelle(true),
    );
  }

  conseil1() {
    const X = this.mt;
    if (X && !this.haut && this.etage && !this.main) {
      return [
        this.acts.find((x) => x.j === 11),
        X.g === 'decintre'
          ? 'Remontez ôter le bois.'
          : 'Montez à l’échelle : le mur attend son bois.',
      ];
    }

    return super.conseil1();
  }

  async echelle(haut) {
    const recit = this.recit;
    const joueur = recit.joueur;
    const P = this.pl;
    recit.but(null);
    recit.jeu.son('pasBois');
    await recit.cligne(() => {
      this.haut = haut;
      if (haut) {
        this.deplace();
        const p = en(this.K.q, this.u0 * 0.2, -0.4, 0);
        joueur.pose(...P.arrivee, [p[0], p[2]], joueur.niveau);
      } else {
        joueur.change(null);
        const [x, z] = P.bas();
        joueur.pose(x + P.dir[0] * 0.8, z + P.dir[1] * 0.8, [this.B.x, this.B.z]);
      }

      recit.jeu.son('pasBois');
    });
    this.vu = null;
  }

  /**
   * Où se tient quelqu'un pour poser, ou pour prendre : sur les planches, ou par terre du côté où
   * l'on travaille.
   */
  cote(c, haut) {
    const joueur = this.recit.joueur;
    const [s, k] = this.K.dehors;
    let b = null;
    let bs = 1e9;
    for (const l of [0.8, 1, 1.25, 1.5, 1.8, 2.2, 2.7, 3.2]) {
      for (let i = 0; i < 20; i++) {
        const angle = (i / 20) * 2 * PI;
        const x = c[0] + sin(angle) * l;
        const z = c[2] + cos(angle) * l;
        if (
          haut ? !this.pl.tour(x, z) : !joueur.auSol(() => joueur.libre(x, z, joueur.hauteur(x, z)))
        ) {
          continue;
        }

        const w = l - (((x - c[0]) * s + (z - c[2]) * k) / l) * 0.5;
        if (w < bs) {
          bs = w;
          b = [x, z];
        }
      }

      if (b) {
        break;
      }
    }

    return b || (haut ? this.pl.arrivee : [c[0] + s * 1.4, c[2] + k * 1.4]);
  }
}

/**
 * Les trois gestes d'un pan : tailler, lever, poser. o.taille : ce qui change ; o.roue : on lève en
 * marchant dans la roue, et o.qui le commente ; o.sol : on ne lève rien, le mur se bâtit par terre.
 */
export const gestes = (options = {}) => {
  const travail = taille();
  const L = leve({ roue: options.roue, ...(options.roue ? {} : { n: 3 }), qui: options.qui });
  return [
    {
      ...travail,
      but: 'Taillez une pierre, au tréteau.',
      paie: 2,
      fait: tailler,
      ...options.taille,
      aide: { ...travail.aide, s: 10, ...options.taille?.aide },
    },
    {
      ...L,
      but: options.roue
        ? 'Montez les pierres, avec la grande roue.'
        : 'Montez les pierres, à la corde.',
      paie: options.sol ? 0.4 : 2 /* rien à gagner à un geste qu'on ne fait pas */,
      objet: 'bloc',
      aide: { ...L.aide, s: 10 },
    },
    {
      nom: 'Poser',
      ic: 'pose',
      but: 'Prenez une pierre, et portez-la à sa place.',
      paie: 10,
      dessin: 'pose',
      ou: (T) => {
        const [x, z] = T.pl.bas();
        return [x, T.pl.sol(x, z) + 0.8, z];
      },
      fait: () => {},
      aide: {
        ou: (T, i = 0) => {
          const [x, z] = T.pl.bas();
          const [s, c] = T.K.dehors;
          return [
            x + s * 1.2 + c * (i + 0.2) * 0.9, z + c * 1.2 - s * (i + 0.2) * 0.9, atan2(-s, -c),
          ];
        },
        geste: 'pose',
        outil: 'TROWEL',
        s: 10,
      },
    },
  ];
};

/**
 * Un pan à bâtir pierre par pierre. o : comme pour elever() (chaine.js) ; o.la : ce que les autres
 * ont déjà bâti, [ouvrage, jusqu'où], et qui ne bouge plus ; o.plus : ce que rapportent les
 * montages.
 */
export const pan = (o) => {
  const D = elever({
    L: [],
    lot: 4,
    denier: 1,
    heure: [7.6, 17] /* le bois s'ôte après la dernière pierre, et il fait encore jour */,
    ...o,
  });
  const pose = D.pose;
  return Object.assign(D, {
    classe: Pan,
    mur: () => null,
    tic: () => {},
    avance(recit, k) {
      for (const [id, p] of o.la) {
        recit.sauvegarde.ouvrage(id, p, { eq: 0 });
      }

      if (o.date) {
        recit.sauvegarde.date(...o.date(k, recit));
      }
    },
    pose(recit, travail) {
      pose(recit, travail);
      travail.installe();
    },
  });
};
