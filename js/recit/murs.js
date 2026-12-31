import * as THREE from 'three';
import { OEIL } from './marche.js';
import { hold } from '../world/people.js';
import { prises, quat } from './objets.js';
import { RYTHME, Travail } from './travail.js';
import { elever, repos } from './chaine.js';
import { TR, litM } from './metiers.js';
import { brandit, campe, elan, fil, mains } from './mouvement.js';
import { Marque, Pierre, Planches, en, enBras, mene, souleve } from './trajet.js';
import { brassee } from './gestes.js';
import { Carriere, HAUT, TOIT, plancher } from './pierres.js';
import { GND } from '../world/terrain.js';
import { clamp, lerp } from '../core/util.js';
const { PI, sin, cos, abs, min, max, hypot, floor, atan2 } = Math;

// Les murs de la chapelle, pierre par pierre. Chaque pierre du modèle est taillée droite dans une
// pierre brute, posée par terre à côté, reprise à deux mains, portée à pied
// jusqu'à sa place exacte (pierres.js, trajet.js), et posée là : rien ne monte tout seul, et rien
// ne marche à la place du joueur. Au ras du sol, on pose à la main. Quand le mur arrive à la
// poitrine, le joueur bâtit lui-même ce qui lui manque : le sol de la chapelle,
// les planchers, la poulie, puis les cintres sous les arcs et sous la voûte. Ces ouvrages de bois
// sont des « montages » : ils arrivent quand la pierre d'après en a besoin.

/** Combien de pierres : celles du modèle (vérifié par les essais). */
export const PIERRES = 709;
/** Combien peuvent attendre au tas, et là-haut. */
const TAS = 8;
const LAHAUT = 6;
/** Combien on en taille, ou combien on en monte, avant d'aller les poser. */
const FOURNEE = 3;
/**
 * Les montages, dans l'ordre. L'étape des murs où ils arrivent (r : le rang de la pierre qui les
 * attend) se lit dans le modèle ; n : combien de gestes ; paie : en deniers.
 */
export function montages(U, F) {
  const de = (k) => U.findIndex((element) => !element.fam && element.etage === k);
  const liste = [{ g: 'sol', r: de(1), n: 6, paie: 4 }];
  for (let k = 1; k <= HAUT; k++) {
    liste.push({ g: 'etage', k, r: de(k), n: k > 1 ? 15 : 12, paie: 6 });
    if (k === 1) {
      liste.push({ g: 'poulie', r: de(1), n: 15, paie: 8 });
    }
  }

  for (const f of F) {
    liste.push({
      g: 'cintre',
      f,
      r: f.r,
      genre: f.genre,
      n: { baie: 2, arc: 3, voute: 5 }[f.genre],
      paie: { baie: 1, arc: 2, voute: 3 }[f.genre],
    });
  }

  liste.sort((premier, second) => premier.r - second.r);
  liste.push({ g: 'decintre', r: U.length, n: 4, paie: 3 });
  return liste;
}

/** Ce que les montages rapportent, moins les pierres du bas, qu'on n'a pas eu à lever. */
export const PLUS = 3;
const BAIES = [4, 3, 2, 1, 0, 5];
/**
 * Le charpentier a laissé sa potence en morceaux : le bras, couché sur deux tréteaux, sa roue à
 * côté.
 */
const ETABLI = [47.2, 7.7];
const vecteur = new THREE.Vector3();
const matrice = new THREE.Matrix4();
const COUCHE = new THREE.Quaternion().setFromRotationMatrix(
  matrice.makeBasis(
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(1, 0, 0),
  ),
);

export class Murs extends Travail {
  constructor(recit, id, D) {
    super(recit, id, D);
    const t = this.t;
    if (t.v !== 2) {
      /* une partie d'avant : ses murs montaient tout seuls, on les reprend à la première pierre */ Object.assign(
        t,
        { v: 2, m: 0, mi: 0, md: -1, f: [0, 0, 0], moi: [0, 0, 0] },
      );
      this.d = [0, 0, 0];
    }

    this.fini = false;
    this.M = [];
    this.haut = false;
    this.cordee = [];
    this.port = new Set();
    this.finie = this.marque = null;
  }

  /** Prépare les pierres, les échafaudages, la potence en morceaux. */
  installe() {
    const recit = this.recit;
    const echafaudages = recit.monde.echafaudages;
    const C = (this.C = new Carriere(recit.monde, 'cx-murs'));
    const t = this.t;
    this.N = C.N;
    for (const k of ['f', 'moi']) {
      t[k] = t[k].map((v) => min(v, C.N));
    }

    this.d = t.f.slice();
    C.commence(t.f[2]);
    this.M = montages(C.U, C.F);
    t.m = min(t.m, this.M.length);
    this.fini = this.complet;
    const [mur, chap] = [
      C.L.find((i) => /^amb/.test(i.p.key)),
      C.L.find((i) => !/^amb/.test(i.p.key)),
    ];
    this.Q = [...echafaudages.byItem.get(chap), echafaudages.byItem.get(mur)[0]];
    this.pl = new Planches(recit, this.Q, C);
    if (this.B.b) {
      recit.jette(this.B.b);
    }

    this.B.b = null;
    const lache = recit.suit({
      ote: () => {
        C.lache();
        if (recit.joueur.niveau) {
          recit.joueur.change(null);
        }

        this.marque = null;
        for (const q of this.Q) {
          q.main = null;
          q.h = q.tgt = 0;
        }

        echafaudages.dirty = true;
        recit.monde.solCx = null;
        echafaudages.baisse['cx-murs'] = 0;
      },
    });
    this.lache = lache;
    this.piece = {};
    const g = (x, z) => recit.monde.habitants.ground(x, z);
    const [X, Z] = ETABLI;
    const y = (this.ye = g(X + 1.8, Z) + 0.555);
    const piece = this.piece;
    piece.t1 = recit.chose('treteau').pose(X + 0.25, y - 0.555, Z - 0.55, PI / 2);
    piece.t2 = recit.chose('treteau').pose(X + 1.42, y - 0.555, Z - 0.1, PI / 2);
    piece.bras = recit.chose('potenceN').oriente(X, y, Z, COUCHE);
    piece.rea = recit.chose('rea');
    piece.axe = recit.chose('axe');
    piece.mat = recit.chose('matE');
    piece.rouleau = recit.chose('corde').pose(X + 2.6, g(X + 2.6, Z + 0.5), Z + 0.5);
    piece.plat = recit.chose('plvide').pose(X + 3.5, g(X + 3.5, Z - 0.3) + 0.06, Z - 0.3, 0.3);
    piece.bois = [[0, 0], [0.16, 0], [0.32, 0], [0.08, 0.13], [0.24, 0.13]].map(([u, h]) =>
      recit
        .chose('etai')
        .pose(X + 4.6 + u, g(X + 4.6, Z - 2) + 0.07 + h, Z - 1.4 + u * 0.2, PI / 2 + 0.04 * u),
    );
    piece.claies = [0, 1, 2, 3].map((i) =>
      recit
        .chose('claie')
        .pose(X + 5.9, g(X + 5.9, Z - 2) + 0.05 + i * 0.07, Z - 1.5, PI / 2 + 0.1 * (i % 2)),
    );
    this.etat(0);
    C.montre();
  }

  /** Tout est posé, et le dernier bois est ôté. */
  get complet() {
    return this.t.m >= this.M.length && this.t.f[2] >= this.N;
  }

  // ── Ce qui change d'un mur à l'autre (pan.js) ──────────────────────────────
  /**
   * Le bout d'échafaudage où se dresse la potence, et à quelle distance de son milieu ; la hauteur
   * de l'étage k.
   */
  get q0() {
    return this.Q[4];
  }

  get u0() {
    return 0;
  }

  niv(k) {
    return plancher(k);
  }

  /** Les gestes d'un montage, et ce qu'on en dit la première fois. */
  geste_(X) {
    return SUITES[X.g];
  }

  dits_(X) {
    const t = this.t;
    const L = DITS[X.g === 'etage' ? 'etage' + min(X.k, 2) : X.g === 'cintre' ? X.genre : X.g];
    if (!L || (X.genre === 'baie' && t.baie)) {
      return null;
    }

    if (X.genre === 'baie') {
      t.baie = 1;
    }

    return L;
  }

  // ── Où en est le bois ──────────────────────────────────────────────────────
  /** L'étage où l'on travaille ; la poulie est-elle debout ? */
  get etage() {
    let k = 0;
    for (let i = 0; i < this.t.m; i++) {
      if (this.M[i].g === 'etage') {
        k = this.M[i].k;
      }
    }

    return k;
  }

  get levee() {
    return this.t.m > this.M.findIndex((x) => x.g === 'poulie');
  }

  /** Le montage qu'il faut faire maintenant : la pierre suivante l'attend. */
  get mt() {
    const X = this.M[this.t.m];
    return X && this.t.f[2] >= X.r ? X : null;
  }

  /** Jusqu'où l'on peut poser, et jusqu'où l'on peut lever. */
  get borne() {
    return this.M[this.t.m]?.r ?? this.N;
  }

  get plein() {
    const k = this.etage;
    const trouve = this.M.find((x) => x.g === 'etage' && x.k > k);
    return trouve ? trouve.r : this.N;
  }

  /** Dresse le bois tel qu'il est au geste où l'on en est ; k : la part du geste en cours. */
  etat(k = 0) {
    const monde = this.recit.monde;
    const echafaudages = monde.echafaudages;
    const t = this.t;
    const liste = this.Q.map(() => 0);
    let sol = 0;
    let levee = 0;
    let haut = 0;
    let dec = 0;
    this.M.forEach((element, i) => {
      const a = i < t.m ? element.n : i === t.m ? t.mi + k : 0;
      if (element.g === 'sol') {
        sol = a / element.n;
      } else if (element.g === 'etage') {
        BAIES.forEach((b, j) => {
          const u = clamp(a - j * 2, 0, 2);
          if (u > 0) {
            liste[b] = element.k - 1 + (u <= 1 ? u * 0.5 : 0.5 + (u - 1) * 0.5);
          }
        });
        if (a >= 12) {
          haut = element.k;
        }
      } else if (element.g === 'poulie') {
        levee = a;
      } else if (element.g === 'cintre') {
        if (element.f.w) {
          element.f.w.tenu = a / element.n;
        }
      } else {
        dec = a;
      }
    });
    monde.solCx = sol;
    this.Q.forEach((element, i) => {
      element.main = liste[i];
    });
    if (dec) {
      echafaudages.baisse['cx-murs'] = min(dec, 3) * 0.1;
      for (const f of this.C.F) {
        if (f.w) {
          f.w.tenu = 1 - clamp(dec - 3);
        }
      }
    }

    this.debout(levee, haut);
    if (!k) {
      this.pl.dresse(this.etage);
      this.deplace();
    }
  }

  /**
   * Où se dresse la potence, à l'étage k : la travée du midi, là où l'on arrive avec les pierres.
   */
  place(k) {
    const q = this.q0;
    const u = this.u0;
    const y = this.niv(k);
    const [x, , z] = en(q, u, 2.91, 0);
    const [bx, , bz] = en(q, u, 1.05, 0);
    return {
      x,
      z,
      a: q.a,
      y: y + 2.45,
      g: this.recit.monde.habitants.ground(x, z),
      bx,
      bz,
      sol: y,
    };
  }

  /** La potence, au a-ième geste de sa construction. */
  debout(a, k) {
    const recit = this.recit;
    const piece = this.piece;
    const L = this.place(max(1, k));
    const fini = a >= 15;
    const [X, Z] = ETABLI;
    const y = this.ye;
    for (const n of ['t1', 't2']) {
      piece[n].montre(!fini);
    }

    for (const n of ['rouleau', 'plat']) {
      piece[n].montre(!fini && a < (n === 'plat' ? 13 : 11));
    }

    for (const o of [...piece.bois, ...piece.claies]) {
      o.montre(this.etage < HAUT);
    }

    for (const n of ['bras', 'rea', 'axe', 'mat']) {
      piece[n].montre(!fini);
    }

    if (this.tenu !== 'rea') {
      if (a >= 7) {
        /* tout le bras est là-haut */
      } else if (a >= 1) {
        piece.rea.oriente(X + 1.86, y, Z - 0.28, COUCHE);
      } else {
        piece.rea.oriente(X + 2.35, y - 0.502, Z + 0.42, COUCHE);
      }
    }

    if (a < 7) {
      piece.axe.oriente(
        X + 1.86,
        y + (a < 1 ? -99 : 0.3 * (1 - clamp((a - 1) / 3))),
        Z - 0.28,
        COUCHE,
      );
    }

    if (a < 1) {
      piece.axe.oriente(X + 1.05, y + 0.1, Z - 0.02, quat(0, 0, 0));
    } /* l'axe attend sur le bras */

    if (a < 4) {
      piece.mat.pose(X + 1.2, L.g + 0.13, Z + 1.9, PI / 2, PI / 2, 0);
    } else {
      const w = -1.46 * (1 - clamp((a - 4) / 3));
      const h = 2.45;
      const s = L.a;
      piece.mat.pose(
        L.bx + cos(s) * -sin(w) * h,
        L.sol + cos(w) * h,
        L.bz - sin(s) * -sin(w) * h,
        s,
        0,
        w,
      );
    }

    if (a >= 7 && !fini && this.tenu !== 'bras') {
      const b = a >= 8 ? L : null;
      if (b) {
        this.bras(b.bx, b.y, b.bz, quat(0, b.a, 0));
      }
    }

    if (a >= 8) {
      piece.ch ||= recit.chose('cheville');
      const hauteur = lerp(0.24, -0.06, clamp((a - 8) / 3));
      const c = en(this.Q[4], 0, 1.05 + 0.17, L.y - 1.12 + hauteur);
      piece.ch.montre(true).pose(...c, L.a);
    } else {
      piece.ch?.montre(false);
    }

    if (!fini) {
      this.L = null;
      return;
    }

    this.plante(L);
  }

  /** La potence, toute montée, avec sa corde et son plateau. */
  plante(L) {
    const recit = this.recit;
    if (this.L && abs(this.L.y - L.y) < 0.01) {
      return;
    }

    this.L = L;
    this.pot ||= recit.chose('potence');
    this.mat ||= recit.chose('matE');
    this.cd ||= recit.corde(0.016, 12);
    this.plv ||= recit.chose('plvide');
    this.pot.pose(L.bx, L.y, L.bz, L.a);
    this.mat.pose(L.bx, L.y, L.bz, L.a);
    repos(recit, this);
  }

  /** Le bras et sa poulie, tout montés, avec l'orientation q. */
  bras(x, y, z, q) {
    const piece = this.piece;
    piece.bras.oriente(x, y, z, q);
    vecteur.set(0, -0.28, 1.86).applyQuaternion(q);
    piece.rea.oriente(x + vecteur.x, y + vecteur.y, z + vecteur.z, q);
    piece.axe.oriente(x + vecteur.x, y + vecteur.y, z + vecteur.z, q);
    return piece.bras;
  }

  // ── Les pierres qu'on manie ────────────────────────────────────────────────
  /** Une pierre de rang s, telle qu'on la porte ; k : les coups de ciseau reçus. */
  pierre(s, k = 3) {
    return this.recit.suit(new Pierre(this.recit.monde, this.C.porte(s), k));
  }

  /** Celles qui sont quelque part : aux tas, sur la corde, dans des bras. */
  get prises_() {
    const ensemble = new Set(
      [...this.cordee.flatMap((element) => element.L), ...this.port].map((element) => element.s),
    );
    for (const j of [0, 1]) {
      for (const o of this.st[j]) {
        ensemble.add(o.s);
      }
    }

    return ensemble;
  }

  /**
   * La prochaine à tailler : toujours la première qui manque, dans l'ordre du mur. En revenant dans
   * une partie, les premières sont déjà là-haut (j = 0 : on saute celles-là).
   */
  suivante(j = 1, apres = 0) {
    const C = this.C;
    const P = this.prises_;
    const f = this.t.f;
    for (let p = C.n + (j || !this.levee || this.pret_ ? 0 : f[1] - f[2]); p < C.N; p++) {
      if (!P.has(C.suite[p]) && apres-- < 1) {
        return C.suite[p];
      }
    }

    return -1;
  }

  pose() {
    super.pose();
    this.pret_ = 1;
    if (this.peut(0)) {
      this.brute(this.suivante(), 0);
    }

    this.brute2();
  }

  /**
   * Où se range la i-ième pierre : par terre, à côté du tréteau ; ou là-haut, sur le plancher, près
   * de la poulie.
   */
  coin(bas, i) {
    const S = bas ? 6 : 3;
    const q = i % S;
    const point = this.B;
    if (bas) {
      const x = point.x + 1.42 + (q % 2) * 0.92;
      const z = point.z - 0.3 - floor(q / 2) * 0.66;
      return [x, this.recit.monde.habitants.ground(x, z), z, (((q * 1.7) % 1) - 0.5) * 0.24, S];
    }

    const [b, u] = [[4, -0.7], [4, 0.68], [3, -0.62]][q];
    const w = this.Q[b];
    const p = en(w, u, 0.9, this.pl.haut());
    return [...p, w.a + (((q * 1.7) % 1) - 0.5) * 0.14, S];
  }

  /** Le dessus de ce qui est déjà à cette place. */
  socle(L, i, n, y) {
    const trouve = L.find((element) => element.rang === i - n);
    return trouve ? this.socle(L, i - n, n, y) + trouve.haute : y;
  }

  range(j, o = null) {
    if (j > 1) {
      return null;
    }

    const recit = this.recit;
    const bas = j === 0 || !this.levee;
    const liste = this.st[j];
    const pris = new Set(liste.map((element) => element.rang));
    let i = 0;
    let d = this.depuis?.shift();
    while (pris.has(i)) {
      i++;
    }

    if (!o && j && this.levee && this.montees?.length) {
      o = this.montees.shift();
      if (o.mort) {
        o = this.pierre(o.s);
      } else {
        d = [o.x, o.y, o.z, o.a];
      }
    }

    if (!o && this.finie) {
      o = this.finie;
      this.finie = null;
      if (this.prises_.has(o.s)) {
        recit.jette(o);
        o = null;
      }
    }

    o ||= this.pierre(this.suivante(j));
    const [x, y0, z, a, n] = this.coin(bas, i);
    const y = this.socle(liste, i, n, y0) + o.bas;
    o.montre(true);
    o.pose(x, y, z, a);
    o.rang = i;
    liste.push(o);
    this.sale = 1;
    if (d) {
      recit
        .anime(0.42, (avancee) => {
          if (!o.mort && !o.tenu && o.rang === i && liste.includes(o)) {
            o.pose(
              lerp(d[0], x, avancee),
              lerp(d[1], y, avancee) + 0.24 * sin(avancee * PI),
              lerp(d[2], z, avancee),
              lerp(d[3] ?? a, a, avancee),
            );
          }
        })
        .then(() => {
          if (!o.mort) {
            recit.jeu.son('pose', [x, y, z]);
          }
        })
        .catch(() => {});
    }

    return o;
  }

  /** On a pris une pierre au tas : celle qui était dessus descend d'un rang. */
  tasse(j) {
    const liste = this.st[j];
    const bas = !this.levee;
    for (const o of liste.slice().sort((premier, second) => premier.rang - second.rang)) {
      const [x, y0, z, a, nombre] = this.coin(j === 0 || bas, o.rang);
      if (o.rang >= nombre && !liste.some((element) => element.rang === o.rang - nombre)) {
        o.rang -= nombre;
        const y = this.socle(liste, o.rang, nombre, y0) + o.bas;
        const y1 = o.y;
        this.recit
          .anime(0.16, (avancee) => {
            if (!o.mort && liste.includes(o)) {
              o.pose(x, lerp(y1, y, avancee * avancee), z, a);
            }
          })
          .catch(() => {});
      }
    }
  }

  /** À la corde, on prend d'abord celles dont le mur a besoin d'abord. */
  sors(j) {
    const liste = this.st[j];
    const suite = this.C.suite;
    if (!liste?.length) {
      return null;
    }

    let b = 0;
    liste.forEach((element, i) => {
      if (suite.indexOf(element.s) < suite.indexOf(liste[b].s)) {
        b = i;
      }
    });
    const o = liste.splice(b, 1)[0];
    this.tasse(j);
    return o;
  }

  /**
   * Ce que porte le plateau : les pierres que le joueur a prises (moi), ou celles de qui tire pour
   * lui.
   */
  charges(moi) {
    return this.cordee.findLast((element) => element.moi === moi)?.L || [];
  }

  engage(j, par, x, z, moi = 1) {
    const g = super.engage(j, par, x, z, moi);
    if (g && j === 1) {
      this.cordee.push({ moi, L: g.L });
    }

    return g;
  }

  rend(j) {
    const enj = this.enj;
    if (j === 1 && enj?.j === 1) {
      this.enj = null;
      this.d[1] -= enj.q;
      this.cordee = this.cordee.filter((element) => element.L !== enj.L);
      for (const o of enj.L) {
        this.range(0, o.mort ? this.pierre(o.s) : o);
      }

      return;
    }

    super.rend(j);
  }

  /**
   * La pierre du tas qu'on peut poser maintenant : celles qui la portent sont en place. loin : à
   * l'écart de celles que d'autres posent.
   */
  bonne(loin = false) {
    if (!this.C || this.d[2] >= this.borne) {
      return null;
    }

    const suite = this.C.suite;
    const L = this.st[1]
      .filter((element) => element.s < this.borne && this.C.tient(element.s))
      .sort((premier, second) => suite.indexOf(premier.s) - suite.indexOf(second.s));
    if (!loin) {
      return L[0] || null;
    }

    const U = this.C.U;
    const liste = [...this.port].map((element) => U[element.s].c);
    return (
      L.find((element) => {
        const c = U[element.s].c;
        return liste.every((q) => hypot(c[0] - q[0], c[2] - q[2]) > 1.9);
      }) ||
      (this.port.size > 1 ? null : L[0]) ||
      null
    );
  }

  /** Quelqu'un l'a dans les bras. */
  saisie(o) {
    this.st[1].splice(this.st[1].indexOf(o), 1);
    this.port.add(o);
    this.d[2]++;
    this.tasse(1);
    this.sale = 1;
  }

  posee(o, moi) {
    this.port.delete(o);
    this.C.pose(o.s);
    if (this.pl.relief) {
      this.pl.releve(this.C.n);
    }

    this.C.montre();
    this.passe(2, moi, 1);
  }

  // ── La chaîne ──────────────────────────────────────────────────────────────
  dispo(j) {
    return j === 1
      ? min(this.t.f[0], this.plein) - this.d[1]
      : j
        ? this.t.f[1] - this.d[2]
        : this.N - this.d[0];
  }

  peut(j) {
    const d = this.d;
    if (!this.C || this.fini) {
      return false;
    }

    if (j === 0) {
      return this.levee
        ? d[0] < this.N && d[0] - d[1] < TAS
        : d[0] < (this.M[0]?.r ?? this.N) && d[0] - d[2] < TAS;
    }

    return (
      this.dispo(j) > 0 &&
      (j === 1 ? this.levee && !!this.L && d[1] - d[2] < LAHAUT : d[2] < this.borne)
    );
  }

  passe(j, moi, q) {
    if (j === 0 && !moi) {
      const point = this.B2;
      this.depuis = [[point.x, point.y + 0.2, point.z, point.a]];
      setTimeout(() => this.recit.travail === this && !this.fini && this.brute2(), 0);
    }

    if (j === 0 && !this.levee) {
      /* au ras du sol : du tas, elle ira droit au mur */ if (moi) {
        this.enj = null;
      }

      for (let i = 0; i < q; i++) {
        this.range(1);
      }

      this.depuis = null;
      this.t.f[1] += q;
      this.d[1] += q;
      this.acheve(0, moi, q);
      if (moi) {
        this.paye(0, q);
      }

      return;
    }

    if (j === 1) {
      const trouve = this.cordee.find((element) => element.moi === moi);
      this.cordee = this.cordee.filter((x) => x !== trouve);
      this.montees = trouve?.L.slice();
    }

    super.passe(j, moi, q);
  }

  acheve(j, moi, q) {
    super.acheve(j, moi, q);
    this.fini = this.complet;
    if (this.decide && this.mt !== this.mtVu && !this.main) {
      this.decide(async () => {});
    } // vos gens ont posé la dernière pierre qu'on pouvait : au bois, maintenant
  }

  monte() {
    super.monte();
    this.C?.montre();
  }

  // ── Ce qu'on peut faire ────────────────────────────────────────────────────
  async choisit() {
    const X = this.mt;
    const t = this.t;
    if (X && !this.main && t.md !== t.m) {
      t.md = t.m;
      const liste = this.dits_(X);
      if (liste) {
        await this.recit.dits(...liste.filter((d) => this.recit.personnages[d[0]]));
        this.recit.garde();
      }
    }

    this.mtVu = this.mt;
    return super.choisit();
  }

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
      return (la = point ? [point.x, point.y, point.z] : la); // quelqu'un vient de la prendre : le doigt ne file pas ailleurs
    };

    if (X && (!this.haut || X.g !== 'decintre')) {
      const S = this.geste_(X);
      met(
        {
          ou: () => (this.haut ? en(this.q0, 0.1, 0.45, this.pl.haut() + 1.2) : S.ou(this, X)),
          nom: S.nom(X),
          ic: S.ic || 'frappe',
          r: this.haut ? 1.6 : 2.6,
        },
        9,
        () => this.bati(X, S),
      );
    }

    if (this.haut) {
      const [x, z] = this.pl.arrivee;
      met(
        { ou: prends, nom: 'Prendre une pierre', ic: 'main', r: 1.3, si: () => !!this.bonne() },
        2,
        () => this.prendre(),
      );
      met(
        {
          ou: () => [x - 0.35, this.pl.haut() + 0.7, z + 0.25],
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
      { ou: () => E[0].ou(this), nom: 'Tailler', ic: 'frappe', r: 1.9, si: () => this.peut(0) },
      0,
      () => this.geste(0),
    );
    if (this.levee) {
      met(
        {
          ou: () => E[1].ou(this),
          nom: 'Tirer la corde',
          ic: 'corde',
          r: 2.6,
          si: () => this.peut(1),
        },
        1,
        () => this.geste(1),
      );
    }

    if (this.etage) {
      met(
        {
          ou: () => {
            const [x, z] = this.pl.bas();
            return [x, GND + 1.3, z];
          },
          nom: 'Monter à l’échelle',
          ic: 'marche',
          r: 1.5,
        },
        11,
        () => this.echelle(true),
      );
    } else {
      met(
        { ou: prends, nom: 'Prendre une pierre', ic: 'main', r: 1.3, si: () => !!this.bonne() },
        2,
        () => this.prendre(),
      );
    }
  }

  annexes(met) {
    if (!this.haut) {
      super.annexes(met);
    }
  }

  /**
   * Là-haut aussi, on apprend que la bourse suffit pour engager quelqu'un : on le dit un moment,
   * puis on laisse travailler.
   */
  annonce_() {
    const r = super.annonce_();
    if (r || !this.haut || this.main || this.frais) {
      return r;
    }

    const offre = this.offre;
    const q = offre?.j === -1 && this.acts.find((x) => x.nom === 'Descendre');
    if (!q) {
      return null;
    }

    const ditHaut = (this.ditHaut ||= {});
    const t = this.recit.jeu.temps;
    ditHaut[offre.cle] ??= t;
    if (t - ditHaut[offre.cle] > 14) {
      return null;
    }

    this.dite = offre.cle;
    return [q, 'Vos deniers suffisent pour engager quelqu’un : redescendez.'];
  }

  /**
   * Assez de pierres taillées pour l'instant : on lâche le ciseau, et l'on va les poser, ou les
   * monter.
   */
  annonce() {
    const pris = (j) => this.eq.some((element) => element.a.j === j);
    return (
      super.annonce() ||
      (this.levee
        ? !pris(1) && this.peut(1) && this.dispo(1) >= FOURNEE
        : !pris(2) && this.pretes >= this.assez)
    );
  }

  /**
   * Celles qu'on peut aller poser, et combien on en attend avant d'y aller : la première toute
   * seule, puis trois ; là-haut, de quoi remplir le plancher.
   */
  get pretes() {
    return this.st[1].filter((element) => element.s < this.borne).length;
  }

  get assez() {
    return min(this.etage ? LAHAUT : this.t.f[2] < 1 ? 1 : FOURNEE, this.borne - this.d[2]);
  }

  /**
   * Le bois d'abord, quand la pierre l'attend ; sinon la pierre qu'on a dans les bras ; sinon
   * quelques pierres à tailler, à lever, puis à poser.
   */
  conseil1() {
    const acts = this.acts;
    const de = (j) => acts.find((x) => x.j === j && (!x.si || x.si()));
    const pris = (j) => this.eq.some((element) => element.a.j === j);
    const X = this.mt;
    if (this.main) {
      return [de(2), 'Portez-la jusqu’à sa place, et posez-la.'];
    }

    if (X && de(9)) {
      return [de(9), this.geste_(X).but(X)];
    }

    if (this.haut) {
      if (de(2) && !X) {
        return [de(2), 'Prenez une pierre.'];
      }

      return !X && pris(1) && (this.dispo(1) > 0 || pris(0)) && this.d[2] < this.plein
        ? [null, 'Attendez : d’autres pierres montent.']
        : [de(11), X ? 'Descendez.' : 'Il n’y a plus de pierre ici. Redescendez.'];
    }

    const E = this.E;
    const pret = this.pretes;
    const tas = this.dispo(1);
    const ok = (j) => de(j) && this.peut(j);
    if (!pret) {
      this.plein_ = 0;
    }

    if (pret >= this.assez) {
      this.plein_ = 1;
    }

    const poser = pret &&
      (this.etage ? de(11) : de(2)) && [
        this.etage ? de(11) : de(2),
        this.etage ? 'Montez à l’échelle pour poser les pierres.' : 'Prenez une pierre au tas.',
      ];
    if (
      poser &&
      (this.plein_ || (this.eq.some((element) => element.a.j < 2) && !ok(0) && !ok(1)))
    ) {
      return poser;
    }

    const lever = ok(1) && [de(1), E[1].but];
    const tailler = ok(0) && [de(0), E[0].but];
    if (lever && !pris(1) && (tas >= FOURNEE || !tailler || pris(0))) {
      return lever;
    }

    if (tailler && !pris(0)) {
      return tailler;
    }

    return poser || lever || tailler || null;
  }

  // ── Monter, descendre ──────────────────────────────────────────────────────
  /** Les murs sont montés : on passe sur leur tête, puis sur la voûte. */
  get large() {
    return this.etage === HAUT && !!this.C.U[min(this.t.f[2], this.N - 1)].fam && !this.mt;
  }

  /** Le plancher sous nos pieds est celui de l'étage où en est le chantier. */
  deplace() {
    const joueur = this.recit.joueur;
    const niv = joueur.niveau;
    const large = this.large;
    if (!this.haut || (niv && niv.etage === this.etage && !!niv.large === large)) {
      return;
    }

    if (large) {
      this.pl.releve(this.C.n);
    }

    joueur.change(this.pl.niveau(large));
    if (!joueur.fixe) {
      const p = joueur.abord(joueur.x, joueur.z) || this.pl.arrivee;
      joueur.x = p[0];
      joueur.z = p[1];
      joueur.y = joueur.hauteur(...p);
    }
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
        joueur.pose(...P.arrivee, [44.4, 4.6], joueur.niveau);
      } else {
        joueur.change(null);
        const [x, z] = P.bas();
        joueur.pose(x + P.dir[0] * 0.8, z + P.dir[1] * 0.8, [this.B.x, this.B.z]);
      }

      recit.jeu.son('pasBois');
    });
    this.vu = null;
  }

  // ── Tailler ────────────────────────────────────────────────────────────────
  /** Celle que taille l'ouvrier, sur l'autre tréteau. */
  brute2() {
    const B = this.B2;
    const s = this.eq.some((element) => element.a.j === 0) ? this.suivante(1, 1) : -1;
    if (B.b) {
      this.recit.jette(B.b);
    }

    B.b = null;
    if (s < 0) {
      return;
    }

    const o = (B.b = this.pierre(s, 0));
    o.pose(B.x, B.y + 0.005 + o.bas, B.z, B.a);
  }

  /**
   * La pierre qui attend sur le tréteau, après k coups de ciseau. entre : elle arrive, d'à côté.
   */
  brute(s, k, entre = false) {
    const recit = this.recit;
    const B = this.B;
    if (B.b) {
      recit.jette(B.b);
    }

    const o = (B.b = this.pierre(s, k));
    const y = B.y + 0.005 + o.bas;
    const a = B.s ?? B.a;
    const cosinus = cos(B.a);
    const n = sin(B.a);
    B.k = k;
    o.pose(B.x, y, B.z, a);
    if (entre) {
      recit
        .anime(0.24, (v) => {
          if (B.b !== o || o.mort) {
            return;
          }

          const e = 1 - v;
          o.pose(
            B.x - cosinus * 0.9 * e,
            y - 0.42 * e + 0.3 * sin(v * PI),
            B.z + n * 0.9 * e,
            a + 0.5 * e,
          );
        })
        .catch(() => {});
    }

    return o;
  }

  // ── Prendre, porter, poser ─────────────────────────────────────────────────
  async prendre() {
    const o = this.bonne();
    if (!o) {
      return;
    }

    const recit = this.recit;
    recit.but(null);
    this.occ = true;
    try {
      this.saisie(o);
      await souleve(recit, o);
      this.main = { j: 2, o, q: 1 };
      this.marque = await this.vise(o.s);
      this.t.m0 ??= 0;
    } finally {
      this.occ = false;
      this.vu = null;
    }
  }

  /**
   * Marque la place de la pierre s, et cherche d'où on la pose : le sol libre le plus commode, à un
   * bon pas d'elle.
   */
  async vise(s) {
    const recit = this.recit;
    const joueur = recit.joueur;
    const C = this.C;
    const u = C.U[s];
    const c = u.c;
    const Q = C.poste(u).p;
    const large = !!joueur.niveau?.large;
    const cherche = () => {
      let b = null;
      let bs = 1e9;
      for (const l of [0.9, 1.1, 1.3, 1.5, 1.75, 2, 2.3, 2.7, 3.1]) {
        for (let i = 0; i < 24; i++) {
          const angle = (i / 24) * 2 * PI;
          const x = c[0] + sin(angle) * l;
          const z = c[2] + cos(angle) * l;
          const y = joueur.hauteur(x, z);
          if (!joueur.libre(x, z, y)) {
            continue;
          }

          const w =
            abs(l - 1.15) * 1.4 +
            (large ? abs(y - c[1]) * 0.25 : hypot(x - Q[0], z - Q[2]) * 0.5) +
            hypot(x - joueur.x, z - joueur.z) * 0.02;
          if (w < bs) {
            bs = w;
            b = [x, z, l];
          }
        }
      }

      return b;
    };

    if (large) {
      this.pl.passe(0);
    }

    let b = cherche();
    if (large && (!b || b[2] > 1.6)) {
      const z = c[2] < -0.05 ? -1 : 1;
      this.pl.passe(z, max(0.95, min(1.7, (z > 0 ? u.hi[2] : -u.lo[2]) + 0.05)));
      b = cherche() || b;
    }

    const o = recit.suit(new Marque(recit.monde, C, s));
    o.c = c;
    o.ou = b;
    o.r = clamp((b?.[2] ?? 1.6) - 0.3, 0.85, 2.2);
    return o;
  }

  /**
   * D'où l'on regarde la pierre u entrer dans le mur : de là où l'on est, en se penchant ; si
   * quelque chose la cache, d'un peu plus haut, ou d'un pas de côté.
   */
  /**
   * Du côté du vide, vers la clef : de là on voit descendre la pierre, que la tête du mur
   * cacherait.
   */
  vide(c, l) {
    const k = this.C.F.find((element) => element.genre === 'voute')?.c || [43.49, 0, 0];
    const x = k[0] - c[0];
    const z = k[2] - c[2];
    const distance = hypot(x, z);
    return distance < 0.5 ? [0, 0] : [(x / distance) * l, (z / distance) * l];
  }

  async penche(s, bas) {
    const recit = this.recit;
    const C = this.C;
    const u = C.U[s];
    const c = u.c;
    const joueur = recit.joueur;
    const y0 = joueur.hauteur(joueur.x, joueur.z);
    const distance = hypot(joueur.x - c[0], joueur.z - c[2]) || 0.01;
    const l = distance > 1.35 ? max(1.3, distance - 0.55) : max(distance, 0.88);
    const ux = (joueur.x - c[0]) / distance;
    const uz = (joueur.z - c[2]) / distance;
    const part = clamp(u.hi[1] + 0.66, y0 + 0.98, y0 + 1.8);
    const p = (angle, l, h) => {
      const q = cos(angle);
      const n = sin(angle);
      return [c[0] + (ux * q + uz * n) * l, h, c[2] + (uz * q - ux * n) * l];
    };

    if (bas) {
      /* à genoux au bord, penché au-dessus du vide : on suit la pierre au bout de sa corde */
      let b = null;
      let bs = 1e9;
      for (const [e, l, h, w] of [
        [0.42, 0, 0.8, 0], [0.7, 0, 0.8, 0.1], [0.95, 0, 0.9, 0.3], [0.42, 0.3, 1.1, 0.4],
        [0, 0.34, 0.8, 0.5], [0.42, -0.3, 1.1, 0.6], [0, 0.6, 1.2, 0.9],
      ]) {
        if (w >= bs) {
          break;
        }

        const [x, z] = this.vide(c, e);
        const q = [c[0] + x + ux * l, y0 + h, c[2] + z + uz * l];
        const n = C.gene(q, u, 3) + w;
        if (n < bs) {
          bs = n;
          b = q;
        }

        await recit.attend(0.001);
      }

      return b;
    }

    let b = null;
    let bs = 1e9;
    for (const [a, k, v, w] of [
      [0, 0, 0, 0], [0, 0, 0.35, 0.3], [0.4, 0, 0.1, 0.4], [-0.4, 0, 0.1, 0.4],
      [0, -0.25, 0.6, 0.7], [0, 0, 0.85, 0.9], [0.7, 0, 0.4, 0.9], [-0.7, 0, 0.4, 0.9],
    ]) {
      if (w >= bs) {
        break;
      }

      const q = p(a, max(0.85, l + k), part + v);
      const n = C.gene(q, u, 3) + w;
      if (n < bs) {
        bs = n;
        b = q;
      }

      await recit.attend(0.001);
    }

    return b;
  }

  /**
   * Là où l'on se retrouve, debout : où l'on était ; ou, si la pierre vient d'y prendre place, tout
   * près, là d'où l'on peut encore redescendre.
   */
  debout_(x, z) {
    const joueur = this.recit.joueur;
    const ok = (x, z) => joueur.libre(x, z, joueur.hauteur(x, z));
    if (ok(x, z)) {
      return [x, z];
    }

    const A = joueur.niveau ? this.pl.arrivee : [this.B.x, this.B.z + 1.4];
    for (let rayon = 0.2; rayon < 3; rayon += 0.2) {
      for (let i = 0; i < 16; i++) {
        const X = x + sin((i * PI) / 8) * rayon;
        const Z = z + cos((i * PI) / 8) * rayon;
        if (ok(X, Z) && joueur.chemin(X, Z, ...A)) {
          return [X, Z];
        }
      }
    }

    return A;
  }

  /**
   * On pose : la pierre à ses pieds, le mortier, la pierre à sa place, un coup de maillet. Trop bas
   * pour les bras, on la descend à la corde. On ne bouge que le buste.
   */
  async maconne() {
    const recit = this.recit;
    const monde = recit.monde;
    const joueur = recit.joueur;
    const C = this.C;
    const { o } = this.main;
    const F = o.F;
    const u = C.U[F.s];
    const marque = this.marque;
    const position = monde.rendu.camera.position;
    const tr = recit.chose('truelle').montre(false);
    const mt = recit.chose('maillet').montre(false);
    const li = litM(recit, [0.25, 0.16], 0.035);
    li.haut(0);
    recit.but(null);
    this.occ = true;
    const x0 = joueur.x;
    const z0 = joueur.z;
    const leve = () => joueur.poste([x0, y0 + OEIL, z0], u.c.slice(), 0.26);
    const y0 = joueur.hauteur(joueur.x, joueur.z);
    const bas = y0 - u.c[1] > 0.95;
    const p = await this.penche(F.s, bas);
    const angle = atan2(p[0] - u.c[0], p[2] - u.c[2]);
    const cosinus = cos(angle);
    const sinus = sin(angle);
    const W = (x, y, z) => [u.c[0] + cosinus * x + sinus * z, y, u.c[2] - sinus * x + cosinus * z];
    const liste = [0, 1, 2].map((i) => (u.hi[i] - u.lo[i]) / 2);
    const wx = abs(cosinus) * liste[0] + abs(sinus) * liste[2];
    const wz = abs(sinus) * liste[0] + abs(cosinus) * liste[2];
    const distance = hypot(position.x - p[0], position.y - p[1], position.z - p[2]);
    const pres = (v) => {
      const e = [v[0] - position.x, v[1] - position.y + 0.35, v[2] - position.z];
      const l = hypot(...e);
      const k = min(1, 0.95 / l);
      return [position.x + e[0] * k, position.y - 0.35 + e[1] * k, position.z + e[2] * k];
    };

    const tient = () => {
      const g = prises(o);
      for (const c of ['d', 'g']) {
        if (g[c]) {
          g[c].g = pres(g[c].g);
        }
      }

      return g;
    };

    const pv = bas ? this.vide(u.c, 0.3) : null;
    const H = enBras(joueur, o);
    const un = 1 / F.e;
    let ph = 0;
    let avancee = 0;
    let v = 0;
    let avancee2 = 1;
    let e = 0.42;
    let acteur = H;
    let dit = 0;
    const une = (nombre, action) => {
      if (dit < nombre) {
        dit = nombre;
        action();
      }
    };

    const tour = H.q.clone();
    recit.lache();
    joueur.poste(p, u.c.slice(), clamp(distance * 0.5, 0.16, 0.42));
    let cd = null;
    let corde = null;
    if (bas) {
      cd = recit.corde(0.016, 10);
      corde = () => {
        const q = [o.x, o.y + o.demi[1] * lerp(1, F.e, avancee) + 0.02, o.z];
        const f = [position.x - sinus * 0.42, position.y - 0.52, position.z - cosinus * 0.42];
        cd.tend(f, q, 0);
        return {
          d: { g: f, ax: [0, 1, 0], dn: [-cosinus, 0, sinus] },
          g: { g: [f[0], f[1] - 0.2, f[2]], ax: [0, 1, 0], dn: [cosinus, 0, -sinus] },
        };
      };
    }

    const P0 = [p[0] - sinus * 0.5, y0 + o.pied + 0.02, p[2] - cosinus * 0.5];
    const R0 =
      u.lo[1] > y0 + 0.5
        ? [p[0] - sinus * 0.46, min(u.lo[1] - 0.1, p[1] - 0.62), p[2] - cosinus * 0.46]
        : P0; /* elle repose à ses pieds, ou contre le mur, à hauteur du genou */
    recit.mainsScene = mains(() => {
      if (ph === 0) {
        mene(o, acteur.p, acteur.q, 1, R0, tour, 1, avancee);
        return tient();
      }

      if (ph === 1) {
        const q = W(
          avancee2 * min(wx, 0.3) * 0.8,
          u.lo[1] + 0.055 + 0.13 * (1 - v),
          min(wz, 0.25) * 0.5 + 0.08 + 0.05 * (1 - v),
        );
        tr.pose(...q, angle - avancee2 * 0.5, -0.22 * (1 - v), -avancee2 * 0.18);
        return prises(tr, TR);
      }

      if (ph === 2) {
        mene(o, R0, tour, 1, F.p, F.q, F.e, avancee, 0.16);
        return tient();
      }

      if (ph === 3) {
        return { d: brandit(mt, { a: angle }, W(0, u.hi[1], 0), e) };
      }

      if (ph === 4) {
        const q = avancee < 0.3 ? avancee / 0.3 : 1;
        const h = [F.p[0] + pv[0], y0 + 0.1, F.p[2] + pv[1]];
        if (avancee < 0.3) {
          mene(o, acteur.p, acteur.q, 1, h, tour, 1, q);
        } else {
          mene(o, h, tour, 1, F.p, F.q, F.e, (avancee - 0.3) / 0.7);
        }

        return corde();
      }

      return {};
    });
    try {
      if (bas) {
        ph = 4;
        joueur.auBord = true;
        recit.jeu.son('tendue');
        await recit.anime(1.15, (g) => {
          avancee = g;
          if (g > 0.95) {
            une(1, () => recit.jeu.son('pose'));
          }

          if (g > 0.75) {
            marque.montre(false);
          }
        });
      } else {
        li.pose(...W(0, u.lo[1], 0), angle);
        li.d[0] = min(0.42, wx * 0.9);
        li.d[2] = min(0.2, wz * 0.8);
        const lit = u.fam !== TOIT || u.lo[1] < 9;
        await recit.anime(0.18, (g) => {
          avancee = g;
        });
        recit.jeu.son('pose');
        ph = 1;
        tr.montre(true);
        await recit.anime(
          0.34,
          (g) => {
            v = fil(g, [[0, 0], [0.25, 1], [0.8, 1], [1, 0]]);
            avancee2 = fil(g, [[0, 1], [0.18, 1], [0.85, -1], [1, -1]]);
            const part = clamp((g - 0.15) / 0.65);
            if (lit) {
              li.haut(part ? 0.35 + 0.65 * part : 0, 0.55 + 0.45 * part);
            }

            if (g > 0.15) {
              une(1, () => recit.jeu.son('truelle'));
            }
          },
          false,
        );
        tr.montre(false);
        avancee = 0;
        ph = 2;
        await recit.anime(0.46, (g) => {
          avancee = g;
          if (g > 0.6) {
            marque.montre(false);
          }
        });
        recit.jeu.son('pose');
        const q = W(0, u.lo[1] + 0.02, wz);
        monde.fx.puff(...q, 0.26, [0.8, 0.76, 0.66], [0, 0.1, 0], 0.6);
        recit.eclats('mortier', ...q, {
          n: 4,
          v: [sinus * 0.5, 0.3, cosinus * 0.5],
          e: 0.4,
          t: 0.012,
          sol: q[1] - 0.02,
          dure: 1.5,
        });
      }

      recit.jette(marque);
      this.marque = null;
      this.main = null;
      this.posee(o, 1);
      recit.jette(o);
      if (!bas) {
        ph = 3;
        mt.montre(true);
        li.haut(0.3, 1.02);
        await recit.anime(
          0.28,
          (g) => {
            e = elan(g, 0.55);
            if (g > 0.5) {
              une(4, () => {
                recit.jeu.son('maillet');
                monde.shake = 0.03;
                li.haut(0);
                leve();
              });
            }
          },
          false,
        );
      } else {
        leve();
      }

      await recit.attend(0.12);
    } finally {
      recit.mainsScene = null;
      joueur.auBord = false;
      for (const x of [tr, mt, li, cd]) {
        if (x) {
          recit.jette(x);
        }
      }

      this.deplace();
      joueur.defige(...this.debout_(x0, z0));
      this.occ = false;
      this.vu = null;
    }
  }

  // ── Bâtir le bois ──────────────────────────────────────────────────────────
  /** Un montage, geste par geste : on garde le doigt appuyé, ou l'on touche à chaque fois. */
  async bati(X, S) {
    const recit = this.recit;
    const t = this.t;
    const joueur = recit.joueur;
    const A = { nom: S.nom(X), ic: S.ic || 'frappe' };
    const encore = () => {
      suite = 1;
    };

    let suite = 1;
    let t0 = recit.jeu.temps;
    let dit = null;
    this.seule?.();
    this.occ = true;
    const quoi = (this.quoi = { x0: joueur.x, z0: joueur.z, a0: joueur.cap, haut: false, fin: [] });
    recit.but(null);
    recit.geste = { act: A, agis: encore, touche: encore };
    try {
      while (t.mi < X.n) {
        const i = t.mi;
        const P = S.pas(this, X, i);
        if (P.but && P.but !== dit) {
          dit = P.but;
          recit.but(dit);
        }

        A.nom = P.nom || S.nom(X);
        await P.va?.();
        while (!(suite || (recit.appuie && !recit.marche()))) {
          if (recit.marche() || recit.jeu.temps - t0 > 12) {
            return;
          }

          await recit.attend(0.02);
        }

        suite = 0;
        await P.fait();
        t.mi = i + 1;
        this.etat(0);
        t0 = recit.jeu.temps;
        if (t.mi % 5 === 0) {
          recit.garde();
        }
      }

      t.m++;
      t.mi = 0;
      this.etat(0);
      this.d = this.t.f.map((v, j) => max(v, this.d[j]));
      recit.paie(X.paie);
      recit.jeu.son('fini');
      this.fini = this.complet;
      await recit.attend(0.35);
    } finally {
      recit.geste = null;
      recit.mainsScene = null;
      this.tenu = null;
      for (const f of quoi.fin) {
        f();
      }

      this.etat(0);
      if (quoi.haut) {
        await recit.cligne(() => {
          joueur.defige(quoi.x0, quoi.z0);
          joueur.cap = quoi.a0;
        });
      } else {
        joueur.defige();
      }

      this.occ = false;
      this.vu = null;
    }
  }

  /** Se place : p, l'œil ; v, ce qu'on regarde. De loin, d'un battement de paupières. */
  async campe(p, v, { haut = this.quoi.haut, d = null } = {}) {
    const recit = this.recit;
    const joueur = recit.joueur;
    const position = recit.monde.rendu.camera.position;
    const distance = hypot(position.x - p[0], position.y - p[1], position.z - p[2]);
    if (haut !== this.quoi.haut || distance > 4.2) {
      await recit.cligne(() => {
        if (this.quoi.haut && !haut) {
          joueur.defige();
        }

        this.quoi.haut = haut;
        joueur.poste(p, v, 0.01);
        joueur.fixe.vu = 0;
        joueur.fixe.main = 0;
      });
      return;
    }

    const s = d ?? clamp(distance * 0.16, 0.06, 0.5);
    joueur.poste(p, v, s);
    if (s > 0.12) {
      await recit.attend(s * 0.7);
    }
  }

  // ── Les aides ──────────────────────────────────────────────────────────────
  vie(q) {
    return q.a.j === 2 ? this.macon(q) : super.vie(q);
  }

  /**
   * Il va à sa place : à pied par terre, par le tour du plancher là-haut, et par l'échelle de l'un
   * à l'autre. porte : il a une pierre dans les bras.
   */
  async va(acteur, x, z, a, y, porte = 0) {
    const recit = this.recit;
    const vite = porte ? 1 : 1;
    if (y == null) {
      if (acteur.sol != null) {
        acteur.p.ft = 0;
        await recit.attend(0.5);
        acteur.sol = null;
        const [X, Z] = this.pl.bas();
        acteur.p.x = X + this.pl.dir[0];
        acteur.p.z = Z + this.pl.dir[1];
        acteur.p.y = recit.monde.habitants.ground(acteur.p.x, acteur.p.z);
        acteur.p.ft = 1;
      }

      if (hypot(acteur.x - x, acteur.z - z) < 0.25) {
        if (a != null) {
          acteur.tourne(a);
        }

        return;
      }

      const v = acteur.va(x, z, { a, vite, porte });
      if (porte) {
        hold(acteur.p, 0);
      }

      await v;
      return;
    }

    if (acteur.sol == null || abs(acteur.sol - y) > 0.1) {
      const [X, Z] = this.pl.arrivee;
      acteur.p.ft = 0;
      await recit.attend(0.5);
      acteur.route = null;
      acteur.sol = y;
      acteur.p.x = X;
      acteur.p.y = y;
      acteur.p.z = Z;
      acteur.p.ft = 1;
    }

    if (hypot(acteur.x - x, acteur.z - z) < 0.25) {
      acteur.a1 = a;
      return;
    }

    await new Promise((ok) => {
      acteur.route = { L: this.pl.chemin(acteur.x, acteur.z, x, z), i: 0, a, vite, ok, porte };
    });
  }

  /**
   * Où se tient quelqu'un pour poser la pierre u, ou pour prendre celle qui est en p : au plus
   * près, sur le plancher ou par terre.
   */
  cote(c, haut) {
    const joueur = this.recit.joueur;
    let b = null;
    let bs = 1e9;
    for (const l of [0.8, 1, 1.25, 1.5, 1.8, 2.2, 2.7]) {
      for (let i = 0; i < 20; i++) {
        const angle = (i / 20) * 2 * PI;
        const x = c[0] + sin(angle) * l;
        const z = c[2] + cos(angle) * l;
        if (
          haut
            ? !this.pl.tour(x, z)
            : (hypot(x - 43.49, z) < 3.9 && x > 41.6) ||
              !joueur.auSol(() => joueur.libre(x, z, GND))
        ) {
          continue;
        }

        const w = l + hypot(x - 43.49, z) * -0.02;
        if (w < bs) {
          bs = w;
          b = [x, z];
        }
      }

      if (b) {
        break;
      }
    }

    return b || [c[0], c[2] + 2];
  }

  /**
   * Un maçon engagé : il prend une pierre au tas, la porte à sa place, à l'écart de la vôtre, et la
   * pose.
   */
  async macon({ a, A: acteur }) {
    const recit = this.recit;
    const C = this.C;
    const aide = this.E[2].aide;
    const fin = () => this.fini || recit.travail !== this || recit.personnages[a.id] !== acteur;
    const vers = (x, z, c) => atan2(c[0] - x, c[2] - z);
    try {
      while (!fin()) {
        const o = this.peut(2) ? this.bonne(true) : null;
        if (!o) {
          acteur.fait('repos');
          await recit.attend(0.3);
          continue;
        }

        const k = this.etage;
        const y = k ? this.pl.haut() : null;
        const P = [o.x, o.y, o.z];
        const [x0, z0] = this.cote(P, k);
        this.saisie(o);
        await this.va(acteur, x0, z0, vers(x0, z0, P), y);
        if (fin()) {
          return;
        }

        let e = 0;
        const T = [o.x, o.y, o.z, o.a];
        const suit = recit.chaque((dt) => {
          if (o.mort) {
            return;
          }

          e = min(1, e + dt / 0.3);
          const sinus = sin(acteur.p.a);
          const cosinus = cos(acteur.p.a);
          const v = 0.34 + o.demi[2];
          o.pose(
            lerp(T[0], acteur.x + sinus * v, e),
            lerp(T[1], acteur.y + 0.98 * acteur.p.s, e),
            lerp(T[2], acteur.z + cosinus * v, e),
            lerp(T[3], acteur.p.a, e),
          );
        });
        recit.jeu.son('prend', P);
        await recit.attend(0.3);
        const u = C.U[o.s];
        const [x, z] = this.cote(u.c, k);
        await this.va(acteur, x, z, vers(x, z, u.c), y, 'BEAM');
        suit();
        if (fin()) {
          return;
        }

        acteur.fait('pose', 'TROWEL');
        await recit.attend(((aide.s * RYTHME) / this.lot) * 0.55);
        const p = [o.x, o.y, o.z];
        const cap = o.cap;
        await recit.anime(0.34, (v) => {
          if (!o.mort) {
            mene(o, p, cap, 1, o.F.p, o.F.q, o.F.e, v, 0.12);
          }
        });
        if (fin()) {
          return;
        }

        recit.jette(o);
        this.posee(o, 0);
        await recit.attend(0.18);
      }
    } catch (x) {
      if (!x?.fin) {
        throw x;
      }
    }
  }
}
/**
 * Tailler, au tréteau : une pierre brute, de travers ; trois coups de ciseau, et elle est droite.
 * Elle va alors par terre, à côté, et une autre prend sa place.
 */
export async function* tailler(R, T, j) {
  const monde = R.monde;
  const joueur = R.joueur;
  const B = T.B;
  const D = 0.4;
  const q = await campe(R, B.x, B.y + 0.17, B.z, 0.98, { a: B.a, cotes: 1, h: 1.6 });
  const cosinus = cos(q.a);
  const sinus = sin(q.a);
  const ab = B.a + (cos(q.a - B.a) > 0 ? 0 : PI);
  const cosinus2 = cos(ab);
  const sinus2 = sin(ab);
  const HT = 0.3;
  const objet = R.chose('ciseau');
  const mt = R.chose('maillet');
  let u = 0.42;
  let avancee = 0;
  let X = [0.62, -0.05, -0.66];
  let x = X[B.k || 0];
  let o = B.b;
  B.s = ab;
  if (o) {
    o.pose(B.x, o.y, B.z, ab);
  }

  const pied = () => {
    const [a, b, d] = o.demi;
    return [
      B.x + cosinus2 * x * a + sinus2 * d * 0.92, B.y + b * 2 + 0.015 - avancee * 0.022,
      B.z - sinus2 * x * a + cosinus2 * d * 0.92,
    ];
  };

  R.mainsScene = mains(() => {
    if (!o || o.mort) {
      return {};
    }

    const p = pied();
    objet.pose(p[0], p[1], p[2], q.a, 0.42, -0.52);
    const elements = objet.m.matrixWorld.elements;
    const h = [p[0] + elements[4] * HT, p[1] + elements[5] * HT, p[2] + elements[6] * HT];
    return {
      d: brandit(mt, q, h, u),
      g: {
        g: [p[0] + elements[4] * 0.17, p[1] + elements[5] * 0.17, p[2] + elements[6] * 0.17],
        ax: [elements[4], elements[5], elements[6]],
        dn: [cosinus * 0.8, -0.1, -sinus * 0.8],
      },
    };
  });
  try {
    for (;;) {
      if (!T.engage(j)) {
        return;
      }

      const n = T.suivante();
      if (!o || o.mort || o.s !== n) {
        o = T.brute(n, B.k || 0);
      }

      while (B.k < 3) {
        const k = B.k;
        const x0 = x;
        const x1 = X[k];
        let dit = 0;
        await R.anime(
          D,
          (v) => {
            x = lerp(x0, x1, clamp(v * 3));
            u = elan(v);
            avancee = v < 0.5 ? 0 : max(0, 1 - (v - 0.5) * 5);
            if (v >= 0.5 && !dit) {
              dit = 1;
              const p = pied();
              const w = [
                sinus * 0.9 + (Math.random() - 0.5) * 0.5, 0.9,
                cosinus * 0.9 + (Math.random() - 0.5) * 0.5,
              ];
              R.jeu.son('ciseau');
              monde.shake = 0.035;
              R.eclats('pierre', p[0], p[1] + 0.01, p[2], {
                n: 9,
                v: w,
                e: 0.9,
                t: 0.016,
                sol: q.g,
              });
              monde.fx.puff(
                p[0],
                p[1] + 0.03,
                p[2],
                0.26,
                [0.8, 0.75, 0.64],
                [w[0] * 0.3, 0.4, w[2] * 0.3],
                0.7,
              );
              o = T.brute(T.suivante(), k + 1);
            }
          },
          false,
        );
        if (k < 2) {
          yield 0;
        }
      }

      // droite : on la voit un instant, puis elle va par terre, à côté
      R.jeu.son('fini');
      await R.attend(0.16);
      T.finie = o;
      T.depuis = [[o.x, o.y, o.z, o.a]];
      B.b = null;
      B.k = 0;
      x = X[0];
      yield 1;
      const v = T.peut(0) ? T.suivante() : -1;
      if (v < 0) {
        o = null;
        return;
      }

      o = T.brute(v, 0, true);
      await R.attend(0.14);
    }
  } finally {
    R.mainsScene = null;
    R.jette(mt);
    R.jette(objet);
    joueur.defige();
    if (!B.b && T.B === B && !T.fini && T.peut(0)) {
      T.brute(T.suivante(), 0, true);
    }
  }
}

// ── Les montages ─────────────────────────────────────────────────────────────
const MARTEAU = 0.4;
/** Un coup de maillet vertical sur le point P(k) ; fn(k) : ce qu'il enfonce. */
export async function frappe(T, P, fn, son = 'bois') {
  const recit = T.recit;
  const quoi = T.quoi;
  const mt = (quoi.mt ||= (quoi.fin.push(() => recit.jette(quoi.mt)), recit.chose('maillet')));
  const q = { a: quoi.a };
  let avancee = 0.42;
  let avancee2 = 0;
  let dit = 0;
  mt.montre(true);
  recit.mainsScene = quoi.mains =
    quoi.mains && quoi.genre === 'mt' ? quoi.mains : mains(() => quoi.tape?.());
  quoi.genre = 'mt';
  quoi.tape = () => ({ d: brandit(mt, q, P(avancee2), avancee) });
  await recit.anime(
    MARTEAU,
    (v) => {
      avancee = elan(v);
      if (v >= 0.5 && !dit) {
        dit = 1;
        recit.jeu.son(son);
        recit.monde.shake = 0.045;
      }

      if (v >= 0.46) {
        avancee2 = clamp((v - 0.46) * 9);
        fn(avancee2);
      }
    },
    false,
  );
}

/** Un geste où l'on tient une chose à deux mains : tiens(k) la place et rend les prises. */
export async function porte(T, s, tiens, fn, doux = false) {
  const recit = T.recit;
  const quoi = T.quoi;
  quoi.mt?.montre(false);
  let avancee = 0;
  quoi.genre = 'porte';
  recit.mainsScene = mains(() => tiens(avancee));
  await recit.anime(
    s,
    (v) => {
      avancee = v;
      fn?.(v);
    },
    doux,
  );
  recit.mainsScene = null;
}

/**
 * On dresse des perches, ou l'on pose des claies (pose), en regardant v depuis p ; bas : le
 * plancher où l'on se tient.
 */
export async function echafaude(T, pose, p, v, bas) {
  const recit = T.recit;
  const objet = recit.chose(pose ? 'claie' : 'etai');
  const angle = atan2(p[0] - v[0], p[2] - v[2]);
  const cosinus = cos(angle);
  const sinus = sin(angle);
  let dit = 0;
  T.quoi.fin.push(() => {
    if (!objet.mort) {
      recit.jette(objet);
    }
  });
  await porte(
    T,
    0.5,
    (k0) => {
      if (!pose) {
        const u = fil(k0, [[0, 0], [0.62, 1], [1, 1]]);
        const w = fil(k0, [[0.55, 0], [1, 1]]);
        const d = lerp(0.62, 1.5, w);
        const x = p[0] - sinus * d;
        const z = p[2] - cosinus * d;
        const y = bas + lerp(0.95, 1.22, u);
        objet.oriente(x, y, z, quat(0, angle, lerp(0.12, PI / 2, u)));
        return k0 > 0.82
          ? {}
          : prises(objet, {
              d: { g: [0.22, 0, 0], ax: [1, 0, 0], dn: [0, 0, -1] },
              g: { g: [-0.24, 0, 0], ax: [1, 0, 0], dn: [0, 0, -1] },
            });
      }

      const u = fil(k0, [[0, 0], [1, 1]]);
      const d = lerp(0.6, 1.6, u);
      objet.oriente(
        p[0] - sinus * d,
        bas + lerp(1.02, 1.86, u),
        p[2] - cosinus * d,
        quat(lerp(0.35, 0, u), angle, 0),
      );
      return k0 > 0.72
        ? {}
        : prises(objet, {
            d: { g: [0.4, 0, 0.36], ax: [1, 0, 0], dn: [0, 0.3, -1], ouv: 1 },
            g: { g: [-0.4, 0, 0.36], ax: [1, 0, 0], dn: [0, 0.3, -1], ouv: 1 },
          });
    },
    (k0) => {
      T.etat(clamp((k0 - 0.45) / 0.55) * 0.999);
      if (k0 > 0.55 && !dit) {
        dit = 1;
        recit.jeu.son(pose ? 'bois' : 'mat');
        recit.monde.shake = 0.03;
      }
    },
  );
  recit.jette(objet);
}

/** On lève un bout de cintre vers v, depuis p. t : sa longueur. */
export async function cintrer(T, p, v, t) {
  const recit = T.recit;
  const objet = recit.chose('solive');
  const angle = atan2(p[0] - v[0], p[2] - v[2]);
  const cosinus = cos(angle);
  const sinus = sin(angle);
  let dit = 0;
  T.quoi.fin.push(() => {
    if (!objet.mort) {
      recit.jette(objet);
    }
  });
  await porte(
    T,
    0.52,
    (k) => {
      const u = fil(k, [[0, 0], [1, 1]]);
      const d = lerp(0.66, 1.35, u);
      objet.oriente(
        p[0] - sinus * d,
        lerp(p[1] - 0.62, v[1], u),
        p[2] - cosinus * d,
        quat(0, angle + 0.25 * (1 - u), 0.3 * u),
        vecteur.set(t, 0.8, 0.8).clone(),
      );
      return k > 0.8
        ? {}
        : prises(objet, {
            d: { g: [0.36, -0.02, 0.05], ax: [1, 0, 0], dn: [0, 0.3, -1], ouv: 1 },
            g: { g: [-0.36, -0.02, 0.05], ax: [1, 0, 0], dn: [0, 0.3, -1], ouv: 1 },
          });
    },
    (k) => {
      T.etat(clamp((k - 0.4) / 0.6) * 0.999);
      if (k > 0.6 && !dit) {
        dit = 1;
        recit.jeu.son('bois');
      }
    },
  );
  recit.jette(objet);
}

const PRES = [[-0.7, 0.3], [0.75, -0.5], [-0.1, 1.0], [0.5, 0.9], [-0.8, -0.9], [0.3, -0.1]];
export const SUITES = {
  // le sol de la chapelle : on rejette la terre dedans, et on la dame, couche par couche
  sol: {
    ic: 'frappe',
    nom: () => 'Damer',
    but: () => 'Remettez la terre dans la chapelle, et damez-la.',
    ou: () => [43.7, GND + 0.9, 4.5],
    pas: (travail, X, i) => {
      const recit = travail.recit;
      const c = PRES[i % 6];
      const x = 44.6 + c[0];
      const z = c[1];
      const y = (k) => GND + (0.9 * (i + k)) / 6;
      const angle = Math.atan2(43.6 - x, -0.2 - z) + 0.3;
      return {
        but: 'Remettez la terre dans la chapelle, et damez-la.',
        va: () =>
          travail.campe(
            [x + sin(angle) * 1.02, y(0) + OEIL, z + cos(angle) * 1.02],
            [x, y(0) + 0.45, z],
            {
              haut: true,
            },
          ),
        async fait() {
          const quoi = travail.quoi;
          const d = (quoi.d ||= (quoi.fin.push(() => recit.jette(quoi.d)), recit.chose('dame')));
          let dit = 0;
          let h = 0.1;
          const joueur = recit.joueur;
          if (!i) {
            recit.jeu.son('versee');
          }

          await porte(
            travail,
            0.56,
            (k) => {
              const u = min(1, k / 0.55);
              h = k < 0.55 ? 0.26 * sin(u * PI * 0.5) : 0.26 * max(0, 1 - ((k - 0.55) / 0.17) ** 2);
              const g = y(min(1, k / 0.55));
              d.pose(x, g + h, z, angle, 0, 0.04 * sin(k * 6));
              return prises(d, {
                d: { g: [0.11, 0.92, 0], ax: [1, 0, 0], dn: [0, -0.6, -0.8] },
                g: { g: [-0.11, 0.92, 0], ax: [1, 0, 0], dn: [0, -0.6, -0.8] },
              });
            },
            (k) => {
              const u = min(1, k / 0.55);
              travail.etat(u * 0.999);
              const fixe = joueur.fixe;
              if (fixe) {
                fixe.p = [x + sin(angle) * 1.02, y(u) + OEIL, z + cos(angle) * 1.02];
                fixe.v = [x, y(u) + 0.45, z];
              }

              if (k > 0.72 && !dit) {
                dit = 1;
                recit.jeu.son('enfonce');
                recit.monde.shake = 0.06;
                recit.monde.fx.puff(x, y(1) + 0.05, z, 0.55, [0.46, 0.37, 0.26], [0, 0.25, 0], 1);
              }
            },
          );
        },
      };
    },
  },
  // un étage de plancher, travée par travée : les perches, puis les claies
  etage: {
    ic: 'pose',
    nom: () => 'Échafauder',
    but: (X) =>
      X.k > 1 ? 'Montez l’échafaudage d’un étage.' : 'Dressez l’échafaudage autour du mur.',
    ou: (travail) => {
      const q = travail.Q[4];
      return en(q, -0.9, 2.3, GND + 1.1);
    },
    pas: (travail, X, i) => {
      const recit = travail.recit;
      const k = X.k;
      const bas = plancher(k - 1);
      if (i >= 12) {
        return cheville(travail, X, i - 12, k);
      }

      const b = BAIES[floor(i / 2)];
      const q = travail.Q[b];
      const pose = i % 2;
      const o6 = b === 5;
      let p;
      let v;
      if (o6) {
        p = [q.x - 2.7, bas + OEIL, 1.6];
        v = [q.x - 0.4, bas + 1.35, 0];
        if (k > 1) {
          p = [q.x - 0.8, bas + OEIL, 2.7];
          v = [q.x - 0.7, bas + 1.4, 0];
        }
      } else if (k === 1) {
        p = en(q, 0.5, 3.9, bas + OEIL);
        v = en(q, 0, 0.8, bas + 1.2);
      } else {
        const sens = b ? 1 : -1;
        const angle = q.a + 0.62 * sens;
        p = [43.49 + sin(angle) * 4.75, bas + OEIL, cos(angle) * 4.75];
        v = en(q, 0, 0.75, bas + 1.45);
      }

      return {
        but: SUITES.etage.but(X),
        nom: pose ? 'Poser les claies' : 'Dresser les perches',
        va: () => travail.campe(p, v, { haut: k > 1 }),
        fait: () => echafaude(travail, pose, p, v, bas),
      };
    },
  },
  // la poulie : on l'assemble au sol, on la monte, on y passe la corde
  poulie: {
    ic: 'main',
    nom: () => 'Monter la poulie',
    but: () => 'Montez la poulie : ses morceaux sont sur les tréteaux.',
    ou: () => [ETABLI[0] + 1.7, GND + 1.0, ETABLI[1]],
    pas: (travail, X, i) => {
      const recit = travail.recit;
      const piece = travail.piece;
      const [EX, EZ] = ETABLI;
      const y = travail.ye;
      const W = [EX + 1.86, y, EZ - 0.28];
      const q = travail.Q[4];
      const L = travail.place(1);
      const sol = L.sol;
      const e = (u, r, h) => en(q, u, r, sol + h);
      if (i < 4) {
        // au tréteau
        const va = () => {
          travail.quoi.a = 0;
          return travail.campe(
            [W[0] - 0.05, y + 0.8, W[2] + 0.8],
            [W[0] - 0.02, y + 0.02, W[2] + 0.04],
            {
              haut: false,
            },
          );
        };

        if (!i) {
          return {
            but: 'Glissez la roue entre les deux joues.',
            nom: 'Placer la roue',
            va,
            async fait() {
              travail.tenu = 'rea';
              const A = [EX + 2.35, y - 0.3, EZ + 0.36];
              await porte(travail, 0.6, (k) => {
                const u = fil(k, [[0, 0], [0.55, 0.62], [1, 1]]);
                const p =
                  u < 0.62
                    ? [
                      lerp(A[0], W[0] + 0.36, u / 0.62),
                      lerp(A[1], y, u / 0.62) + 0.1 * sin((u / 0.62) * PI),
                      lerp(A[2], W[2], u / 0.62),
                    ]
                    : [lerp(W[0] + 0.36, W[0], (u - 0.62) / 0.38), y, W[2]];
                piece.rea.oriente(...p, COUCHE);
                return {
                  d: {
                    ouv: 1,
                    g: [p[0] + 0.15, p[1] + 0.01, p[2] + 0.06],
                    ax: [0, 0, 1],
                    dn: [-1, 0, 0],
                  },
                  g:
                    u > 0.7
                      ? null
                      : {
                          ouv: 1,
                          g: [p[0] - 0.1, p[1] + 0.01, p[2] + 0.12],
                          ax: [1, 0, 0],
                          dn: [0, 0, -1],
                        },
                };
              });
              travail.tenu = null;
              recit.jeu.son('pose');
            },
          };
        }

        return {
          but: 'Chassez l’axe de fer, à coups de maillet.',
          nom: 'Frapper',
          va,
          fait: () =>
            frappe(
              travail,
              (k) => [W[0], y + 0.155 + 0.3 * (1 - (i - 1 + k) / 3), W[2]],
              (k) => travail.etat(k * 0.999),
              'clair',
            ),
        };
      }

      if (i < 7) {
        return {
          but: 'Là-haut, dressez le mât en tirant dessus.',
          nom: 'Tirer',
          va: () =>
            travail.campe(e(-1.3, 0.55, 1.62), e(0.35, 1.0, lerp(0.7, 1.9, (i - 4) / 2)), {
              haut: true,
            }),
          async fait() {
            const quoi = travail.quoi;
            const cd = (quoi.cd ||=
              (quoi.fin.push(() => {
                quoi.B?.fin();
                recit.jette(quoi.cd);
              }),
              recit.corde(0.014, 12)));
            const B = (quoi.B ||= brassee(
              recit,
              cd,
              () => {
                const w = -1.46 * (1 - clamp((quoi.am - 4) / 3));
                const h = 2.75;
                return e(-sin(w) * h, 1.05, cos(w) * h);
              },
              0.1,
            ));
            quoi.am = i;
            await B.coup((k) => {
              quoi.am = i + k;
              travail.etat(k * 0.999);
              const fixe = recit.joueur.fixe;
              if (fixe) {
                fixe.v = e(0.35 * (1 - (i - 4 + k) / 3), 1.0, lerp(0.7, 2.0, (i - 4 + k) / 3));
              }
            }, 0.56);
            if (i === 6) {
              recit.jeu.son('choc');
              recit.monde.shake = 0.05;
              B.fin();
              quoi.B = null;
              cd.montre(false);
            }
          },
        };
      }

      if (i === 7) {
        return {
          but: 'Posez le bras sur le mât, puis chassez la cheville.',
          nom: 'Poser le bras',
          va: () => travail.campe(e(-0.95, 0.3, 1.62), e(0.05, 1.35, 1.65)),
          async fait() {
            travail.tenu = 'bras';
            const A = e(-0.55, 0.72, 1.75);
            const B = [L.bx, L.y, L.bz];
            await porte(travail, 0.68, (k) => {
              const u = fil(k, [[0, 0], [1, 1]]);
              const r = quat(0, L.a - 0.9 * (1 - u), 0.5 * (1 - u));
              travail.bras(
                ...[0, 1, 2].map((n) => lerp(A[n], B[n], u) + (n === 1 ? 0.22 * sin(u * PI) : 0)),
                r,
              );
              return prises(piece.bras, {
                d: { g: [0, -0.62, 0.7], ax: [0, 0.7, 0.7], dn: [-1, 0, 0] },
                g: { g: [0, -1.02, 0.32], ax: [0, 0.7, 0.7], dn: [1, 0, 0] },
              });
            });
            travail.tenu = null;
            recit.jeu.son('mat');
            recit.monde.shake = 0.05;
          },
        };
      }

      if (i < 11) {
        return cheville(
          travail,
          X,
          i - 8,
          1,
          'Posez le bras sur le mât, puis chassez la cheville.',
        );
      }

      if (i < 13) {
        return {
          but: 'Passez la corde dans la gorge de la poulie.',
          nom: 'Passer la corde',
          va: () => travail.campe(e(-0.72, 0.72, 1.66), e(-0.02, 2.75, 2.0)),
          async fait() {
            const quoi = travail.quoi;
            const cd = (quoi.cr ||=
              (quoi.fin.push(() => recit.jette(quoi.cr)), recit.corde(0.016, 30)));
            quoi.mt?.montre(false);
            cd.montre(true);
            const yw = L.y - 0.28;
            const rayon = 0.118;
            const tour = [PI, PI * 0.75, PI / 2, PI / 4, 0].map((t) => [t, rayon]);
            const position = recit.monde.rendu.camera.position;
            let avancee = 0;
            recit.jeu.son('tendue');
            const w = (z, h) => en(q, 0, 1.05 + 1.86 + z, yw + h);
            const main = (f) => e(-0.42 + 0.06 * sin(f * 9), 1.12, 1.18 + 0.1 * sin(f * 7));
            recit.mainsScene = mains(() => {
              const h = main(avancee);
              const h2 = [h[0], h[1] - 0.22, h[2]];
              const p = (i - 11 + avancee) / 2;
              const jet = clamp(p / 0.3);
              const bout = lerp(0, yw - L.g - 0.35, clamp((p - 0.3) / 0.7));
              const liste = [h2, h];
              if (jet < 1) {
                const c = w(0, 0.2);
                const f = [0, 1, 2].map(
                  (n) => lerp(h[n], c[n], jet) + (n === 1 ? 0.35 * sin(jet * PI) : 0),
                );
                liste.push(f);
              } else {
                for (const [t] of tour) {
                  liste.push(w(cos(t) * rayon, sin(t) * rayon));
                }

                liste.push(w(rayon, -max(0.02, bout)));
              }

              cd.file(liste, [0, 0.05]);
              const ax = [0, 1, 0];
              return { d: { g: h, ax, dn: [-0.6, 0, -0.4] }, g: { g: h2, ax, dn: [0.6, 0, -0.4] } };
            });
            await recit.anime(
              0.62,
              (v) => {
                avancee = v;
                if (v > 0.3 && v < 0.34) {
                  recit.jeu.son('grince');
                }
              },
              false,
            );
          },
        };
      }

      const av = L.a;
      const pied = [L.x, L.g + 0.06, L.z];
      return {
        but: 'En bas, nouez la corde au plateau.',
        nom: 'Nouer',
        va: () => {
          travail.quoi.a = av;
          return travail.campe(
            [
              L.x + sin(av) * 1.15 - cos(av) * 0.1, L.g + 1.62,
              L.z + cos(av) * 1.15 + sin(av) * 0.1,
            ],
            [L.x, L.g + 0.95, L.z],
            { haut: false },
          );
        },
        async fait() {
          const quoi = travail.quoi;
          const cd = (quoi.cr ||=
            (quoi.fin.push(() => recit.jette(quoi.cr)), recit.corde(0.016, 30)));
          piece.plat.montre(true);
          const n = i - 13;
          const cosinus = cos(av);
          const sinus = sin(av);
          const top = L.y - 0.41;
          await porte(travail, 0.6, (k) => {
            const h = n
              ? 0.05 *
                fil(k, [[0, 0], [0.6, 0], [0.8, 1], [1, 0.2]])
              : 0;
            piece.plat.pose(pied[0], pied[1] + h, pied[2], av);
            const y = pied[1] + 1.12 + h;
            const w = (n + k) * 5.5;
            const g = (f) => [
              pied[0] + cosinus * f * (0.09 + 0.05 * cos(w)) + sinus * 0.06,
              y + 0.1 + 0.07 * sin(w) * f,
              pied[2] - sinus * f * (0.09 + 0.05 * cos(w)) + cosinus * 0.06,
            ];
            cd.montre(true).tend(
              [L.x, top, L.z],
              [pied[0], lerp(y + (n ? 0 : 0.22), y, k), pied[2]],
              n ? 0 : 0.1 * (1 - k),
            );
            return {
              d: { g: g(1), ax: [cosinus, 0.2, -sinus], dn: [-0.4 * cosinus, -0.3, -0.8] },
              g: { g: g(-1), ax: [cosinus, -0.2, -sinus], dn: [0.4 * cosinus, -0.3, -0.8] },
            };
          });
          recit.jeu.son(n ? 'clac' : 'tendue');
        },
      };
    },
  },
  // un cintre de bois sous un arc, une fenêtre, la voûte
  cintre: {
    ic: 'pose',
    nom: () => 'Poser le cintre',
    but: (X) =>
      ({
        baie: 'Posez un petit cintre : la fenêtre va se fermer.',
        arc: 'Dressez le grand cintre, sous l’arc.',
        voute: 'Dressez le cintre de la voûte.',
      })[X.genre],
    ou: (travail) => SUITES.etage.ou(travail),
    pas: (travail, X, i) => {
      const recit = travail.recit;
      const F = X.f;
      const s = plancher(travail.etage);
      const dx = F.c[0] - 43.49;
      const angle2 = X.genre === 'arc' ? -PI / 2 : X.genre === 'voute' ? 0.31 : atan2(dx, F.c[2]);
      const der = i === X.n - 1;
      let p;
      let v;
      if (X.genre === 'voute') {
        p = [43.49 + sin(0.62) * 3.6, 10.7, cos(0.62) * 3.6];
        v = [F.c[0], 8.2 + i * 0.3, F.c[2]];
      } else if (X.genre === 'arc') {
        const z = [1.1, -1.1, 1.5][i];
        p = [41.0, s + OEIL + 0.1, z];
        v = [43.1, F.c[1] + [-0.5, 0, -0.1][i], z * (i > 1 ? 1.1 : 0.5)];
      } else {
        p = [43.49 + sin(angle2) * 4.75, s + OEIL, cos(angle2) * 4.75];
        v = [F.c[0], F.c[1] + 0.35, F.c[2]];
      }

      const angle = atan2(p[0] - v[0], p[2] - v[2]);
      const cosinus = cos(angle);
      const sinus = sin(angle);
      const va = () => {
        travail.quoi.a = angle;
        return travail.campe(p, v, { haut: true });
      };

      if (der) {
        const l = X.genre === 'voute' ? 1.0 : 0.95;
        const B = [p[0] - sinus * l, p[1] - 0.42, p[2] - cosinus * l];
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
  // tout est fermé : on fait tomber les coins, le bois descend, et la pierre se tient seule
  decintre: {
    ic: 'frappe',
    nom: () => 'Ôter les cintres',
    but: () => 'Entrez ôter le bois, sous la voûte.',
    ou: () => [40.6, GND + 1.1, 0],
    pas: (travail, X, i) => {
      const recit = travail.recit;
      const p = [42.6, OEIL, 0.9];
      const v = [44.4, i < 3 ? 1.3 : 6.6, -0.4];
      return {
        but: i < 3 ? 'Chassez les coins, sous le cintre.' : null,
        nom: 'Chasser les coins',
        va: () => {
          travail.quoi.a = atan2(p[0] - v[0], p[2] - v[2]);
          return travail.campe(p, v, { haut: true, d: i === 3 ? 0.7 : null });
        },
        async fait() {
          if (i < 3) {
            const angle = travail.quoi.a;
            await frappe(
              travail,
              (k) => [
                p[0] - sin(angle) * 0.95, p[1] - 0.45 - 0.03 * (i + k), p[2] - cos(angle) * 0.95,
              ],
              (k) => travail.etat(k * 0.999),
            );
            recit.monde.fx.puff(44.2, 6.2, 0, 1.0, [0.7, 0.66, 0.58], [0, -0.4, 0], 1.4);
            return;
          }

          travail.quoi.mt?.montre(false);
          recit.mainsScene = null;
          recit.jeu.son('craque');
          await recit.anime(1.1, (avancee) => travail.etat(avancee * 0.999));
          await recit.attend(0.9);
        },
      };
    },
  },
};
/**
 * La cheville qui lie le bras de la potence à son mât, à l'étage k : trois coups. Quand on a monté
 * d'un étage, la potence vient d'y être hissée.
 */
export function cheville(T, X, i, k, but = 'Remontez la poulie, et chevillez-la.') {
  const piece = T.piece;
  const q = T.q0;
  const u0 = T.u0;
  const L = T.place(k);
  const h = (u) => L.y - 1.12 + 0.36 + lerp(0.24, -0.06, (i + u) / 3);
  const c = (r) => en(q, u0, 1.05 + 0.17, r);
  return {
    but,
    nom: 'Cheviller',
    va: () => {
      const p = en(q, u0 > 0.1 ? u0 - 0.92 : u0 < -0.1 ? u0 + 0.92 : -0.92, 1.28, L.sol + 1.66);
      const v = c(L.sol + 1.5); // de côté : le mât ne cache pas la cheville
      T.quoi.a = atan2(p[0] - v[0], p[2] - v[2]);
      return T.campe(p, v, { haut: true });
    },
    fait: () =>
      frappe(
        T,
        (u) => c(h(u)),
        (u) => {
          T.etat(u * 0.999);
          if (piece.ch) {
            piece.ch.montre(true).pose(...en(q, u0, 1.05 + 0.17, h(u) - 0.36), L.a);
          }
        },
      ),
  };
}

/** Ce qu'on entend quand la pierre attend le bois. */
const DITS = {
  sol: [
    ['oudart', 'Le tour est fermé, et il tient. Remettez la terre dedans, et damez-la : ce sera votre sol.'],
  ],
  etage1: [
    ['oudart', 'Le mur vous arrive à la poitrine. Plus haut, il vous faut des planches sous les pieds.'],
  ],
  poulie: [
    ['colin', 'Et les pierres ? Elles montent l’échelle toutes seules ?'],
    [
      'oudart',
      'Elles montent à la corde. Le charpentier a laissé un mât, un bras, une roue. Le reste, c’est vous.',
      { montre: [ETABLI[0] + 1.6, GND + 0.6, ETABLI[1]] },
    ],
  ],
  arc: [['oudart', 'Un arc ne tient qu’une fois fermé. D’ici là, c’est le bois qui le porte.']],
  baie: [['oudart', 'Une fenêtre, c’est un petit arc. Même règle : le bois d’abord.']],
  voute: [
    [
      'oudart',
      'La voûte, maintenant. Le bois, les nervures, les panneaux. Dans cet ordre, sinon c’est votre tête.',
    ],
  ],
  decintre: [
    ['oudart', 'La dernière dalle. Entrez, et faites tomber les coins. C’est là qu’on sait.'],
  ],
};

/** Des murs à bâtir pierre par pierre. o : comme pour elever() (chaine.js). */
export const murs = (o) => {
  const D = elever({ L: [['cx-murs', 0, 0.985]], n: PIERRES, lot: 4, denier: 1, plus: PLUS, ...o });
  const pose = D.pose;
  return Object.assign(D, {
    classe: Murs,
    mur: () => null,
    tic: () => {},
    pose(recit, travail) {
      pose(recit, travail);
      travail.installe();
    },
  });
};
