import { GND } from '../world/terrain.js';
import { PART, hold } from '../world/people.js';
import { clamp, lerp } from '../core/util.js';
import { Tableau } from './embauche.js';
import { prises } from './objets.js';
import { PRIX_OUVRIERS, REGLAGES_OUVRIERS, VITESSE_OUVRIERS } from '../reglages-outils.js';
const { hypot, min, max, abs, floor } = Math;

// Le travail payé à la tâche. Entre deux scènes, un ouvrage se fait pour de bon : une chaîne de
// quelques étapes (façonner,
// porter, poser) que le joueur peut toutes faire lui-même. Chaque étape qu'il achève lui est payée.
// Avec ces deniers, il engage
// des gens, un par un, au tableau d'embauche : ils prennent une étape de la chaîne à leur compte.
// Le travail des autres ne lui rapporte rien.
//
// Un geste est court et fait peu à la fois : un appui, un coup. Tant qu'on reste appuyé, il
// recommence ; dès qu'on pousse la manette, on s'en va.
//
// Une tâche (voir travaux.js) :
// n        nombre d'unités (coups de rabot, pierres…) à mettre en place ;  lot : combien d'unités
// font une paie
// pose     (R, T)    remet le monde au point où en est l'ouvrage : date, réserves, personnes,
// joueur
//   avance   (R, k)    l'ouvrage à la part k, de 0 à 1
//   debut    (R, T)    quelques mots avant de commencer ;  fin (R, T) : quelques mots après
//   mots     { rang du lot: [qui, quoi] } : ce qu'on entend en chemin
//   etapes   voir ci-dessous
// aides    gens à engager, dans l'ordre : { id, j: étape, dit, oui } ; leur prix est dans
// js/reglages-outils.js
// tableau  (T) → [x, z, a] : la place du tableau d'embauche ; sinon, près de l'endroit où le joueur
// commence
//   classe   une façon de faire à part (la fouille, dans fouille.js)
// Une étape :
//   nom, ic, but, paie (pour un lot), cap (combien d'unités peuvent attendre après elle)
// par                 combien d'unités un geste prend au plus (1) ;  gr : combien d'unités font un
// objet produit (1)
//   ou(T, j)            où le joueur agit → [x, y, z]
// fait(R, T, j)       son geste, par petits coups : une fonction génératrice asynchrone ; yield 0
// après un coup, yield q quand q unités sont faites
// perche              vrai : il reste en place (échafaudage, roue, corde) jusqu'à ce qu'on marche ;
// nomG, butG : ce qu'on lit alors
//   objet, range(T, n)  ce qu'elle produit, et où on le pose → [x, y, z, a, rx, rz]
// porte               vrai : on prend l'objet précédent (ou charge(q), depuis source(T)) et on le
// porte jusqu'à ou() ; fait(R, T, P, o) : comment on le pose
//   aide                { ou(T, i) → [x, z, vers], geste, outil, s : secondes pour un lot, porte }

/**
 * Les gens qu'on engage tiennent le rythme du joueur : les durées écrites avec chaque étape datent
 * d'un temps où l'on travaillait lentement.
 */
export const RYTHME = (0.42 * 100) / clamp(+VITESSE_OUVRIERS || 100, 20, 500);
/** Ce que rapporte une unité de paie, en deniers. */
const DENIER = 4;
export const gage = (ouvrage, e) =>
  Math.round((e.paie ?? 2) * (ouvrage.gages || 1) * (ouvrage.denier || DENIER));
/** Ce que l'ouvrage entier rapporte à qui fait tout de ses mains. */
export const seul = (ouvrage) =>
  Math.floor(
    (ouvrage.n / (ouvrage.lot || 1)) *
      ouvrage.etapes.reduce((total, valeur) => total + gage(ouvrage, valeur), 0),
  ) + (ouvrage.plus || 0);
/** Ce que coûte quelqu'un, pour un ouvrage : js/reglages-outils.js. */
export const prixDe = (id, qui, table = REGLAGES_OUVRIERS, tous = PRIX_OUVRIERS) =>
  Math.round(clamp(((+table[id]?.[qui] || 1) * tous) / 100, 1, 9999));
/** Le dessin de l'affiche, d'après ce que l'étape demande. */
const image = (e) =>
  e.dessin ||
  { equarrit: 'hache', table: 'verre' }[e.aide.geste] ||
  (/cheviller/.test(e.nom) ? 'marteau' : e.aide.geste) ||
  'porte';
/** Sur l'affiche, le nom est déjà écrit en grand : on ne le répète pas. */
const sansNom = (t, n) => {
  if (!t.startsWith(n + '.') && !t.startsWith(n + ',')) {
    return t;
  }

  const r = t.slice(n.length + 1).trim();
  return r[0].toUpperCase() + r.slice(1);
};

export class Travail {
  constructor(recit, id, ouvrage) {
    this.recit = recit;
    this.id = id;
    this.D = ouvrage;
    this.N = ouvrage.n;
    const partie = recit.partie;
    let t = partie.travail;
    if (!t || t.id !== id) {
      t = partie.travail = {
        id,
        f: ouvrage.etapes.map(() => 0),
        eq: [],
        moi: ouvrage.etapes.map(() => 0),
        vus: [],
      };
    }

    const lot = (this.lot = ouvrage.lot || 1);
    if (t.l !== lot) {
      /* une partie d'avant les petits gestes comptait par lots entiers */ if (id !== 'fosse') {
        for (const k of ['f', 'moi']) {
          t[k] = t[k].map((v) => min(ouvrage.n, Math.round(v / (t.l || 1)) * lot));
        }
      }

      t.l = lot;
    }

    this.suite = 1; // d'un geste au suivant, la tablette ne bouge pas
    this.t = t;
    this.d = t.f.slice();
    this.st = ouvrage.etapes.map(() => []);
    this.eq = [];
    this.tc = 0;
    this.main = null;
    this.att = 0;
    this.fini =
      this.n >=
      this.N; /* quitté juste après la dernière pierre : en revenant, l'ouvrage est fini */
  }

  /** Ce que vaut une étape : le chapitre paie mieux un maître qui a bâti. */
  gage(e) {
    return gage(this.D, e);
  }

  get n() {
    return this.t.f[this.t.f.length - 1];
  }

  get k() {
    return this.n / this.N;
  }

  get E() {
    return this.D.etapes;
  }

  get der() {
    return this.E.length - 1;
  }

  /**
   * Ce qui attend l'étape j, en unités : seuls comptent les objets finis (un seau plein, pas la
   * moitié d'un).
   */
  dispo(j) {
    if (!j) {
      return this.N - this.d[0];
    }

    const g = this.E[j - 1].gr || 1;
    return floor(this.t.f[j - 1] / g) * g - this.d[j];
  }

  /** Ce qui peut s'entasser après une étape, avant qu'il faille passer à la suivante. */
  cap(e) {
    return e.cap ?? (this.lot > 1 ? 9 : 3);
  }

  /** Y a-t-il de quoi faire l'étape j ? */
  peut(j) {
    const d = this.d;
    const e = this.E[j];
    if (d[j] >= this.N || (e.pret && !e.pret(this))) {
      return false;
    }

    if (this.dispo(j) < (j ? min(e.par || 1, this.E[j - 1].gr || 1) : 1)) {
      return false;
    }

    return j === this.der || d[j] - d[j + 1] < this.cap(e);
  }

  /** Retient ce qu'un geste va faire : q unités, et les objets L qu'il prend. */
  engage(j, par = this.E[j].par || 1, x = this.recit.joueur.x, z = this.recit.joueur.z, moi = 1) {
    if (!this.peut(j)) {
      return null;
    }

    const q = min(par, this.dispo(j));
    const liste = [];
    this.d[j] += q;
    if (j && this.E[j - 1].objet) {
      const g = this.E[j - 1].gr || 1;
      const nombre = Math.ceil((floor(this.t.f[j - 1] / g) * g - this.d[j]) / g);
      while (this.st[j - 1].length > nombre) {
        liste.push(this.sors(j - 1, x, z));
      }
    }

    this.sale = 1;
    const enj = { j, q, L: liste };
    if (moi) {
      this.enj = enj;
    }

    return enj;
  }

  /** On a laissé un geste en plan : ce qu'il avait pris revient à sa place. */
  rend(j) {
    const enj = this.enj;
    this.enj = null;
    if (!enj || enj.j !== j) {
      return;
    }

    this.d[j] -= enj.q;
    for (const o of enj.L) {
      this.range(j - 1, o.mort ? null : o);
    }
  }

  /** q unités de plus sont faites : on range ce qu'elles donnent. */
  passe(j, moi, q) {
    const e = this.E[j];
    const g = e.gr || 1;
    const f0 = this.t.f[j];
    if (moi) {
      this.enj = null;
    }

    if (e.objet) {
      for (let n = floor((f0 + q) / g) - floor(f0 / g); n > 0; n--) {
        this.range(j);
      }
    }

    this.depuis = null;
    this.acheve(j, moi, q);
    if (moi) {
      this.paye(j, q);
    }
  }

  /**
   * Une action que le sceau lance dès qu'on pose le doigt : un geste sur place, pas une chose à
   * prendre.
   */
  direct(c) {
    return !!c && c.j >= 0 && !this.main && !this.E[c.j]?.porte && !!this.acts?.includes(c);
  }

  /** Ce qu'on doit au joueur : sa part du lot à chaque unité, sans jamais rien perdre du reste. */
  paye(j, q) {
    const g = this.gage(this.E[j]) / this.lot;
    const n = this.t.moi[j];
    const k = floor(n * g + 1e-6) - floor((n - q) * g + 1e-6);
    if (k > 0) {
      this.recit.paie(k);
    }
  }

  /** Objets qui attendent après l'étape j, le plus proche d'abord. */
  sors(j, x, z) {
    const liste = this.st[j];
    if (!liste) {
      return null;
    }

    let b = 0;
    let bd = 1e9;
    for (let i = 0; i < liste.length; i++) {
      const distance = hypot(liste[i].x - x, liste[i].z - z);
      if (distance < bd) {
        bd = distance;
        b = i;
      }
    }

    const o = liste.splice(b, 1)[0];
    if (o) {
      o.libre?.();
    }

    return o;
  }

  /** Un objet neuf : un nom, ou de quoi le fabriquer. */
  objet(x) {
    const o = typeof x === 'function' ? this.recit.suit(x(this.recit, this)) : this.recit.chose(x);
    o.genre = x;
    return o;
  }

  proche(j) {
    const joueur = this.recit.joueur;
    let b = null;
    let bd = 1e9;
    for (const point of this.st[j]) {
      const distance = hypot(point.x - joueur.x, point.z - joueur.z);
      if (distance < bd) {
        bd = distance;
        b = point;
      }
    }

    return b;
  }

  /** Pose un objet façonné dans la réserve de l'étape j. */
  range(j, o = null) {
    const e = this.E[j];
    if (!e.objet) {
      return null;
    }

    const pris = new Set(this.st[j].map((element) => element.rang));
    let i = 0;
    while (pris.has(i)) {
      i++;
    }

    const p = e.range(this, i);
    const d = this.depuis?.shift();
    o ||= this.objet(e.objet);
    o.montre(true);
    o.pose(...p);
    o.rang = i;
    if (d) {
      this.recit
        .anime(0.42, (avancee) => {
          if (!o.mort && !o.tenu && o.rang === i) {
            o.pose(
              lerp(d[0], p[0], avancee),
              lerp(d[1], p[1], avancee) + 0.22 * Math.sin(avancee * Math.PI),
              lerp(d[2], p[2], avancee),
              avancee < 1 ? lerp(d[3] ?? p[3] ?? 0, p[3] || 0, avancee) : p[3] || 0,
              avancee < 1 ? 0 : p[4] || 0,
              avancee < 1 ? 0 : p[5] || 0,
            );
          }
        })
        .catch(() => {});
    }

    this.st[j].push(o);
    this.sale = 1;
    return o;
  }

  /** q unités de plus passent l'étape j. */
  acheve(j, moi, q = 1) {
    const t = this.t;
    const n0 = this.n;
    t.f[j] += q;
    if (moi) {
      t.moi[j] += q;
    }

    if (j === this.der) {
      if (!this.gele) {
        this.monte();
      }

      this.crans();
      if (this.n >= this.N) {
        this.fini = true;
      }

      for (const cle in this.D.mots || {}) {
        if (cle * this.lot > n0 && cle * this.lot <= this.n) {
          const w = this.D.mots[cle];
          if (!this.fini && this.recit.personnages[w[0]]) {
            this.recit.crie(w[0], w[1], 3.4);
          }
        }
      }
    }

    this.vu = null;
  }

  /** La taille, au bord de la tablette : un cran par unité, ou douze pour tout l'ouvrage. */
  crans() {
    const U = this.N / this.lot;
    const N = U > 14 ? 12 : U;
    this.recit.jeu.ui.crans(floor((this.n / this.N) * N + 1e-6), N);
  }

  monte() {
    this.D.avance(this.recit, this.k, this);
    this.D.suit?.(this.recit, this);
  }

  /** Pendant qu'on pose une pierre, le mur ne bouge pas sous la main. */
  gel(oui) {
    this.gele = oui;
    if (!oui) {
      this.monte();
    }
  }

  // ── Dérouler ───────────────────────────────────────────────────────────────
  /** Met tout en place, voile baissé. */
  pose() {
    const recit = this.recit;
    const ouvrage = this.D;
    ouvrage.avance(recit, this.k, this);
    ouvrage.pose(recit, this);
    this.E.forEach((element, j) => {
      if (j < this.der && element.objet) {
        for (
          let g = element.gr || 1,
            i = Math.ceil((floor(this.t.f[j] / g) * g - this.t.f[j + 1]) / g);
          i > 0;
          i--
        ) {
          this.range(j);
        }
      }
    });
    for (const id of this.t.eq) {
      const trouve = ouvrage.aides.find((aide) => aide.id === id);
      if (trouve) {
        this.loge(trouve);
      }
    }
  }

  loge(a) {
    const acteur = this.recit.qui(a.id);
    const e = this.E[a.j];
    const p = e.aide.ou(this, this.eq.filter((element) => element.a.j === a.j).length);
    acteur.la = false;
    acteur.pose(p[0], p[1], p[2] ?? null);
    acteur.salue = 0;
    const point = e.aide.perche?.(this, 0);
    if (point) {
      acteur.sol = point.y;
      acteur.p.x = point.x;
      acteur.p.y = point.y;
      acteur.p.z = point.z;
      acteur.p.a = acteur.a1 = point.a;
    }

    this.eq.push({ a, A: acteur });
    return acteur;
  }

  /** Dresse le tableau d'embauche, là où le joueur le voit en commençant. */
  affiche() {
    const recit = this.recit;
    const joueur = recit.joueur;
    if (!this.D.aides.length) {
      return;
    }

    let p = this.D.tableau?.(this);
    if (!p) {
      const x0 = joueur.x;
      const z0 = joueur.z;
      const ous = this.E.map((element) => {
        try {
          return element.ou(this, 0);
        } catch {
          return null;
        }
      }).filter(Boolean);
      let bs = 1e9;
      for (let i = 0; i < 20; i++) {
        for (const r of [3.4, 4.4, 5.6]) {
          const u = joueur.cap + (i / 20 - 0.5) * 2 * Math.PI;
          const x = x0 - Math.sin(u) * r;
          const z = z0 - Math.cos(u) * r;
          const angle = Math.atan2(x0 - x, z0 - z);
          const c = Math.cos(angle);
          const s = Math.sin(angle);
          if (
            ![-0.9, -0.45, 0, 0.45, 0.9].every(
              (k) =>
                joueur.libre(x + c * k, z - s * k, joueur.hauteur(x, z)) &&
                abs(joueur.hauteur(x + c * k, z - s * k) - joueur.hauteur(x0, z0)) < 0.3,
            ) ||
            !joueur.libre(x + s * 1.2, z + c * 1.2, joueur.hauteur(x, z))
          ) {
            continue;
          }

          const w =
            abs(abs(i / 20 - 0.5) - 0.12) * 8 +
            r * 0.2 +
            ous.reduce(
              (total, valeur) => total + max(0, 2.6 - hypot(valeur[0] - x, valeur[2] - z)) * 4,
              0,
            ) +
            Object.values(recit.personnages).reduce(
              (total, point) => total + max(0, 1.6 - hypot(point.x - x, point.z - z)) * 4,
              0,
            );
          if (w < bs) {
            bs = w;
            p = [x, z, angle];
          }
        }
      }
    }

    if (p) {
      this.tb = recit.suit(
        new Tableau(
          recit.monde,
          this.D.aides.map((aide) => ({ id: aide.id, dessin: image(this.E[aide.j]) })),
          ...p,
        ),
      );
      this.tb.maj(this.t.eq);
    }
  }

  async joue() {
    const recit = this.recit;
    const D = this.D;
    const t = this.t;
    recit.travail = this;
    recit.sansPaie = 1;
    if (!t.vu) {
      await D.debut?.(recit, this);
      t.vu = 1;
      recit.tait();
      recit.garde();
    }

    recit.jeu.ui.bourse(recit.partie.bourse, true);
    this.crans();
    for (const q of this.eq) {
      this.vie(q);
    }

    const stop = recit.chaque((dt) => this.tic(dt));
    try {
      while (!this.fini) {
        const c = await this.choisit();
        if (!c) {
          break;
        }

        await c();
        if (!this.fini) {
          recit.garde();
        }
      }
    } finally {
      stop();
      recit.travail = null;
      recit.sansPaie = 0;
      recit.solTouche = null;
      recit.mainsScene = null;
      recit.jeu.ui.crans(0, 0);
    }

    recit.cibles = [];
    recit.signes = null;
    recit.but(null);
    if (this.main) {
      recit.lache();
      this.main = null;
    }

    recit.lache0();
    recit.jeu.son('fini');
    D.avance(recit, 1, this);
    await recit.attend(0.9);
    await D.fin?.(recit, this);
    recit.tait();
    recit.jeu.ui.bourse(recit.partie.bourse, false);
  }

  /**
   * Attend que le joueur se décide ; rend ce qu'il faut faire, ou rien quand l'ouvrage est fini.
   */
  choisit() {
    const recit = this.recit;
    return recit.promesse((action) => {
      const liste = [];
      this.acts = [];
      const clos = () => {
        for (const x of liste) {
          recit.retire(x);
        }

        this.acts = [];
        this.decide = null;
        recit.solTouche = null;
      };

      this.decide = (fn) => {
        clos();
        if (!this.suite) {
          recit.but(null);
        }

        action(fn);
      };

      this.sortie = () => {
        clos();
        action(null);
      };

      const met = (c, j, fn) => {
        const q = recit.cible(c);
        q.j = j;
        q.fn = () => this.decide?.(fn);
        liste.push(q);
        this.acts.push(q);
        return q;
      };

      this.actions(met);
      if (!this.main) {
        this.annexes(met);
      }

      recit.solTouche = (q) => this.touche?.(q) || false;
      this.vu = null;
    });
  }

  /** Les gestes de l'ouvrage. */
  actions(met) {
    const main = this.main;
    if (main) {
      const e = this.E[main.j];
      met(
        {
          ou: () => e.ou(this, main.j),
          nom: e.nom2 || 'Poser',
          ic: e.ic2 || 'pose',
          r: e.r2 ?? e.r ?? 1.9,
        },
        main.j,
        () => this.arrive(main),
      );
      return;
    }

    this.E.forEach((element, j) => {
      met(
        {
          ou: () => {
            if (element.source) {
              return element.source(this);
            }

            if (element.porte) {
              const point = this.proche(j - 1);
              return point ? [point.x, point.y + 0.2, point.z] : [0, -99, 0];
            }

            return element.ou(this, j);
          },
          nom: element.nom,
          ic: element.ic || 'main',
          r: element.r ?? 1.9,
          si: () => this.peut(j),
        },
        j,
        () => (element.porte ? this.prend(j) : this.geste(j)),
      );
    });
  }

  /**
   * Ce qu'on trouve à côté de l'ouvrage : le tableau d'embauche, et l'échoppe quand elle est
   * ouverte.
   */
  annexes(met) {
    const recit = this.recit;
    const point = this.tb;
    if (point) {
      met(
        {
          ou: () => [point.x, point.y + 1.35, point.z],
          nom: 'Lire les affiches',
          ic: 'affiche',
          r: 2.3,
          si: () => this.libres.length > 0,
        },
        -1,
        () => this.embauche(),
      );
    }

    const echoppe = recit.echoppe;
    if (echoppe) {
      met(
        {
          qui: echoppe.A,
          nom: 'Parler au taillandier',
          ic: 'parle',
          r: 2.8,
          si: () => echoppe.A.la,
        },
        -2,
        () => echoppe.vend(this),
      );
    }
  }

  /**
   * Le joueur fait une étape sur place : un coup par appui, et ça continue tant qu'il reste appuyé.
   */
  async geste(j) {
    const recit = this.recit;
    const e = this.E[j];
    if (!this.peut(j)) {
      return;
    }

    const G = e.fait(recit, this, j);
    let suite = 1;
    let compte = 0;
    let t0 = 0;
    const but =
      e.butG?.() || (e.perche ? 'Restez appuyé, ça continue. Marchez pour vous arrêter.' : null);
    if (but) {
      recit.but(but);
    } else if (recit.butCourant) {
      recit.butCourant.ou = null;
    }

    let part = 0;
    const act = { nom: e.nomG || e.nom, ic: e.ic || 'main' };
    const prend = () => {
      suite = 1;
    };

    recit.geste = { act, agis: prend, touche: prend };
    this.occ = true;
    try {
      for (;;) {
        // entre deux coups : on enchaîne, on attend un peu, ou l'on s'en va
        if (compte && !this.enj && !this.peut(j)) {
          // il n'y a plus rien à prendre : on attend ceux qui l'apportent, s'il y en a
          if (
            !e.perche ||
            this.fini ||
            this.barre?.(j) ||
            !this.eq.some((element) => element.a.j === j - 1)
          ) {
            return;
          }

          recit.but('Attendez la suite, ou redescendez.');
          recit.geste = {
            act: { nom: 'Redescendre', ic: 'marche' },
            agis: () => {
              part = 1;
            },
            touche: () => {},
          };
          await recit.quand(() => part || recit.marche() || this.fini || this.peut(j));
          if (part || recit.marche() || this.fini) {
            return;
          }

          recit.but(but);
          recit.geste = { act, agis: prend, touche: prend };
          suite = 0;
          t0 = recit.jeu.temps;
          continue;
        }

        if (!(suite || (recit.appuie && !recit.marche()))) {
          if (recit.marche() || recit.jeu.temps - t0 > (e.perche ? 9 : 0.7)) {
            return;
          }

          await recit.attend(0.02);
          continue;
        }

        suite = 0;
        const r = await G.next();
        if (r.done) {
          return;
        }

        t0 = recit.jeu.temps;
        if (r.value) {
          this.passe(j, 1, r.value);
          if (this.fini || (!e.perche && this.annonce())) {
            return;
          }
        }

        if (++compte % 8 === 0) {
          recit.garde();
        }
      }
    } finally {
      recit.geste = null;
      this.rend(j);
      try {
        await G.return();
      } finally {
        this.occ = false;
      }
    }
  }

  async prend(j) {
    const recit = this.recit;
    const g = this.engage(j);
    if (!g) {
      return;
    }

    this.enj = null;
    const o = this.charge(j, g);
    recit.tient(o);
    this.main = { j, o, q: g.q };
  }

  /** Ce qu'on porte : l'objet qui attendait, ou plusieurs mis dans une brouette. */
  charge(j, { q, L }) {
    const recit = this.recit;
    const e = this.E[j];
    if (!e.charge) {
      return L[0];
    }

    const p = e.source
      ? e.source(this)
      : [L[0].x, recit.monde.habitants.ground(L[0].x, L[0].z), L[0].z, L[0].a];
    for (const o of L) {
      recit.jette(o);
    }

    return this.objet(e.charge.brouette ? 'brouette' + e.charge.brouette + q : e.charge).pose(...p);
  }

  async arrive({ j, o, q }) {
    const recit = this.recit;
    const e = this.E[j];
    this.main = null;
    if (e.fait) {
      await e.fait(recit, this, e.ou(this, j), o, q);
    } else if (o.roue) {
      await decharge(recit, this, o, q);
    } else {
      recit.lache();
      const elements = o.m.matrixWorld.elements;
      this.depuis = [[elements[12], elements[13], elements[14]]];
      recit.jeu.son('pose');
    }

    recit.jette(o);
    this.passe(j, 1, q);
  }

  // ── À chaque image ─────────────────────────────────────────────────────────
  tic(dt) {
    const recit = this.recit;
    const D = this.D;
    if (this.fini && this.acts?.length) {
      this.sortie();
      return;
    }

    if (D.heure) {
      const hauteur = lerp(D.heure[0], D.heure[1], this.k);
      if (recit.horloge < hauteur) {
        recit.horloge += min(hauteur - recit.horloge, dt * 0.05);
      }
    }

    if ((this.tc -= dt) > 0 && this.vu) {
      return;
    }

    this.tc = 0.3;
    D.tic?.(recit, this);
    if (!this.acts?.length || recit.geste) {
      return;
    }

    this.conseille();
  }

  /** Montre l'action la plus utile. */
  conseille() {
    const recit = this.recit;
    const [q, txt] = this.annonce_() ||
      this.conseil1() || [
        null,
        this.D.attend || 'Laissez faire vos gens, ou regardez monter l’ouvrage.',
      ];
    this.conseil = q?.fn ? q : null;
    const ou = q?.fn ? q.qui || q.ou : null;
    if (this.vu !== (q || 1) || recit.butCourant?.txt !== txt) {
      this.vu = q || 1;
      recit.but(txt, ou);
    }
  }

  /** Ce qu'il y a de mieux à faire de ses mains : [l'action, la phrase]. */
  conseil1() {
    const acts = this.acts;
    const pris = (j) => this.eq.some((element) => element.a.j === j);
    if (this.main) {
      return [acts[0], this.E[this.main.j].but2];
    }

    let q = null;
    let bs = -1e9;
    for (const x of acts) {
      if (x.j < 0 || !this.peut(x.j)) {
        continue;
      }

      const n = this.dispo(x.j);
      const g = max(this.E[x.j].par || 1, this.lot);
      const s =
        x.j * 2 -
        (pris(x.j) ? 9 : 0) +
        (x.j ? min(3, n / g) : 0) * 0.8 -
        (x.j && n < min(g, this.N - this.d[x.j]) ? 5 : 0) -
        (this.E[x.j].perche &&
        this.peut(x.j - 1) &&
        !pris(x.j - 1) &&
        n < min(this.cap(this.E[x.j - 1]), this.N - this.d[x.j])
          ? 4
          : 0); // on attend d'avoir de quoi remplir la brouette ou le plateau, et l'on ne grimpe pas pour trois pierres
      if (s > bs) {
        bs = s;
        q = x;
      }
    }

    return q && [q, this.E[q.j].but];
  }

  // ── Dépenser ───────────────────────────────────────────────────────────────
  /** Les gens qu'on peut encore engager. */
  get libres() {
    return this.D.aides.filter((aide) => !this.t.eq.includes(aide.id));
  }

  /**
   * Ce que la bourse permet, et qu'on n'a pas encore refusé : d'abord les outils, puis les bras.
   */
  get offre() {
    const recit = this.recit;
    const bourse = recit.partie.bourse;
    const vus = (this.t.vus ||= []);
    const o = recit.echoppe?.offre(bourse, vus);
    if (o) {
      return o;
    }

    const a =
      this.n < this.N - 2 * this.lot &&
      this.tb &&
      this.libres.find((libre) => prixDe(this.id, libre.id) <= bourse && !vus.includes(libre.id));
    return a
      ? {
          j: -1,
          cle: a.id,
          txt: 'Vos deniers suffisent pour engager quelqu’un : allez au tableau.',
        }
      : null;
  }

  /** Une nouvelle chose à acheter : de quoi lâcher un instant son ouvrage. */
  annonce() {
    const offre = this.offre;
    if (!offre || this.dite === offre.cle) {
      return false;
    }

    this.dite = offre.cle;
    return true;
  }

  annonce_() {
    if (this.main || this.frais) {
      return null;
    }

    const offre = this.offre;
    const q = offre && this.acts.find((x) => x.j === offre.j && (!x.si || x.si()));
    if (!q) {
      return null;
    }

    this.dite = offre.cle;
    return [q, offre.txt];
  }

  /** Au tableau : on lit les affiches, et l'on engage si la bourse le permet. */
  async embauche() {
    const recit = this.recit;
    const t = this.t;
    const ouvrage = this.D;
    if (!recit.partie.flags.affiches) {
      recit.partie.flags.affiches = 1;
      const q = recit.personnages.colin ? 'colin' : null;
      if (q && recit.personnages[q].dist() < 12) {
        await recit.dits([q, 'Personne ne sait lire, ici. Alors ils ont dessiné.']);
      }
    }

    const liste = ouvrage.aides.map((aide) => ({
      cle: aide.id,
      dessin: image(this.E[aide.j]),
      nom: recit.nomDe(aide.id),
      dit: sansNom(aide.dit, recit.nomDe(aide.id)),
      prix: prixDe(this.id, aide.id),
      fait: t.eq.includes(aide.id) && 'Engagé',
    }));
    const i = await recit.promesse((fini) =>
      recit.ui.etal({ titre: 'On cherche de l’ouvrage', L: liste, faire: 'Engager' }, fini),
    );
    recit.tait();
    if (i < 0) {
      for (const libre of this.libres) {
        if (prixDe(this.id, libre.id) <= recit.partie.bourse) {
          t.vus.push(libre.id);
        }
      }

      return;
    }

    const a = ouvrage.aides[i];
    recit.paie(-prixDe(this.id, a.id));
    t.eq.push(a.id);
    this.tb.maj(this.t.eq);
    const point = this.tb;
    const acteur = recit.qui(a.id);
    const s = Math.sin(point.a);
    const c = Math.cos(point.a);
    const p = recit.joueur.abord(point.x - s * 1.6 + c * 1.5, point.z - c * 1.6 - s * 1.5) || [
      point.x, point.z,
    ];
    acteur.la = false;
    acteur.pose(p[0], p[1], [recit.joueur.x, recit.joueur.z]);
    acteur.p.fade = 0;
    acteur.salue = 0;
    const q = { a, A: acteur };
    this.eq.push(q);
    if (a.oui) {
      recit.crie(a.id, a.oui, 2.6);
    }

    await recit.attend(1.2);
    this.vie(q);
  }

  /**
   * Fait monter quelqu'un à son poste : il s'en va au pied de l'échelle, et on le retrouve là-haut.
   */
  async juche(acteur, point, pied) {
    if (
      !point ||
      (acteur.sol != null &&
        hypot(acteur.x - point.x, acteur.z - point.z) < 1 &&
        abs(acteur.sol - point.y) < 0.3)
    ) {
      return;
    }

    if (acteur.sol == null && hypot(acteur.x - pied[0], acteur.z - pied[1]) > 1) {
      await acteur.va(pied[0], pied[1], { a: pied[2] ?? null });
    }

    acteur.p.ft = 0;
    await this.recit.attend(0.55);
    acteur.sol = point.y;
    acteur.p.x = point.x;
    acteur.p.y = point.y;
    acteur.p.z = point.z;
    acteur.p.a = acteur.a1 = point.a;
    acteur.p.ft = 1;
  }

  /** Ce que fait quelqu'un qu'on a engagé : son étape, encore et encore, tant qu'il y a de quoi. */
  async vie({ a, A: acteur }) {
    const recit = this.recit;
    const j = a.j;
    const e = this.E[j];
    const aide = e.aide;
    const i = this.eq
      .filter((element) => element.a.j === j)
      .findIndex((element) => element.A === acteur);
    const fin = () => this.fini || recit.travail !== this || recit.personnages[a.id] !== acteur;
    try {
      for (let vite = a.vite || 1; !fin();) {
        if (!this.peut(j)) {
          const p = acteur.sol != null ? [acteur.x, acteur.z] : aide.ou(this, i);
          if (hypot(acteur.x - p[0], acteur.z - p[1]) > 1.2) {
            await acteur.va(p[0], p[1], { a: p[2] ?? null });
          }

          acteur.fait('repos');
          await recit.quand(() => fin() || this.peut(j));
          await recit.attend(0.3);
          continue;
        }

        if (aide.perche) {
          await this.juche(acteur, aide.perche(this, i), aide.ou(this, i));
        }

        if (fin()) {
          return;
        }

        const g = this.engage(j, aide.par || e.par || 1, acteur.x, acteur.z, 0);
        if (!g) {
          continue;
        }

        const { q, L } = g;
        const s = ((((aide.s || 9) * RYTHME) / vite) * q) / this.lot;
        if (e.porte || aide.source) {
          const src = aide.source || e.source;
          const p0 = src ? src(this) : [L[0].x, L[0].y, L[0].z];
          const b = recit.joueur.abord(p0[0], p0[2], 0.55, 2.2) || [p0[0], p0[2]];
          await acteur.va(b[0], b[1], { a: [p0[0], p0[2]], vite: 1 });
          if (fin()) {
            return;
          }

          if (aide.charge_) {
            for (const o of L) {
              recit.jette(o);
            }
          }

          const it = aide.charge_ ? this.objet(aide.charge_(q)).pose(...p0) : this.charge(j, g);
          const roue = !!it.roue;
          const p = aide.ou(this, i);
          const va = acteur.va(p[0], p[1], {
            a: p[2] ?? null,
            porte: roue ? 'BROUETTE' : aide.porte || 'BEAM',
          });
          if (!aide.porte) {
            hold(acteur.p, 0);
          }

          const [dy, dv] = aide.charge || [0.98, 0.4];
          const suit = recit.chaque(() => {
            const s = Math.sin(acteur.p.a);
            const c = Math.cos(acteur.p.a);
            if (roue) {
              it.pose(acteur.x + s * 1.5, acteur.y, acteur.z + c * 1.5, acteur.p.a - Math.PI / 2);
            } else {
              it.pose(acteur.x + s * dv, acteur.y + dy * acteur.p.s, acteur.z + c * dv, acteur.p.a);
            }
          });
          await va;
          suit();
          if (fin()) {
            return;
          }

          if (roue) {
            await decharge(recit, this, it, q, acteur);
          } else if (e.objet) {
            this.depuis = [[it.x, it.y, it.z, it.a]];
          }

          recit.jette(it);
          hold(acteur.p, 0);
          aide.pose?.(recit, this, acteur, q, it);
          this.passe(j, 0, q);
          await recit.attend(0.4);
        } else {
          const p = acteur.sol != null ? [acteur.x, acteur.z, null] : aide.ou(this, i);
          if (hypot(acteur.x - p[0], acteur.z - p[1]) > 0.5) {
            await acteur.va(p[0], p[1], { a: p[2] ?? null });
          } else if (p[2] != null) {
            acteur.tourne(p[2]);
          }

          acteur.fait(aide.geste, aide.outil || 0);
          aide.debut?.(recit, this, acteur, q, s);
          await recit.attend(s);
          for (const o of L) {
            recit.jette(o);
          }

          aide.pose?.(recit, this, acteur, q);
          if (fin()) {
            return;
          }

          this.passe(j, 0, q);
        }
      }
    } catch (x) {
      if (!x?.fin) {
        throw x;
      }
    }
  }
}

/**
 * Bascule une brouette : ses pierres glissent d'un coup là où on les range. acteur : celui qui la
 * pousse, si ce n'est pas le joueur.
 */
async function decharge(recit, travail, o, q, acteur = null) {
  const joueur = recit.joueur;
  const a = acteur ? acteur.p.a : joueur.cap + Math.PI;
  const s = Math.sin(a);
  const c = Math.cos(a);
  const y = acteur ? acteur.y : joueur.y;
  const X = (acteur || joueur).x + s * 2.6;
  const Z = (acteur || joueur).z + c * 2.6;
  const type = o.type;
  if (!acteur) {
    recit.lache();
  }

  let avancee = 0;
  const mets = () => {
    const r = 0.06 + 0.36 * avancee;
    const dx = -0.93 * Math.cos(r) - 0.27 * Math.sin(r);
    const dy = 0.93 * Math.sin(r) - 0.27 * Math.cos(r);
    o.pose(X + s * dx, y + 0.27 + dy, Z + c * dx, a - Math.PI / 2, 0, -r);
  };

  if (!acteur) {
    recit.mainsScene = () => {
      mets();
      return prises(o);
    };
  }

  try {
    await recit.anime(0.2, (avancee2) => {
      avancee = avancee2;
      if (acteur) {
        mets();
      }
    });
    travail.depuis = Array.from({ length: q }, (_, i) => [
      X + (i - 1) * 0.1, y + 0.55 + i * 0.12, Z, o.a,
    ]);
    recit.jeu.son('chute', acteur ? [acteur.x, acteur.y, acteur.z] : undefined);
    recit.monde.fx.puff(X, y + 0.15, Z, 0.5, [0.72, 0.67, 0.57], [0, 0.3, 0], 1.2);
    if (!acteur) {
      const v = recit.chose('brouette');
      const vide = () => {
        mets();
        v.pose(o.x, o.y, o.z, o.a, 0, o.rz);
        return prises(v);
      };

      recit.mainsScene = vide;
      recit
        .anime(0.24, (avancee2) => {
          avancee = 1 - 0.8 * avancee2;
        })
        .then(() => {
          if (recit.mainsScene === vide) {
            recit.mainsScene = null;
          }

          recit.jette(v);
        })
        .catch(() => {});
    }
  } catch (x) {
    recit.mainsScene = null;
    throw x;
  }
}

/**
 * Une place pour ranger des objets côte à côte : n par rang, écart e, depuis (x, z), le long de
 * l'angle a.
 */
export const rang =
  (x, z, a, n = 3, e = 0.62, f = 0.62) =>
  (i) => {
    const u = (i % n) * e;
    const v = floor(i / n) * f;
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [x + c * u + s * v, z - s * u + c * v];
  };
