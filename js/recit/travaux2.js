import { autour } from './lits.js';
import { Tas } from './objets.js';
import { cheviller, claveler, daller, equarrir, sculpter } from './metiers.js';
import { couper, morceau, sceller, sertir } from './metiers2.js';
import {
  CULEE,
  acote,
  elever,
  finis,
  fonder,
  gacheur,
  interieur,
  leve,
  porteur,
  pose,
  surCintre,
  taille,
} from './chaine.js';
import { famille, vitrer } from './vitrail.js';
import { gestes, pan } from './pan.js';
import { GND } from '../world/terrain.js';
import { lerp } from '../core/util.js';
const { PI, floor } = Math;

// La suite des ouvrages à faire de ses mains : le verre, le sol, le transept, la nef, la façade et
// les tours.
const CHOEUR = [
  'ch-fond', 'ch-murs', 'ch-vbas', 'ch-trib', 'ch-haut', 'ch-char', 'ch-arcs', 'ch-vout',
];
const NEUF = [...CHOEUR, 'ch-ver', 'ch-sol'];
const liste = ['fond', 'murs', 'haut', 'char', 'vout', 'sol', 'ver'].map((k) => 'tr-' + k);
const N = (n) =>
  ['fond', 'murs', 'vbas', 'trib', 'haut', 'char', 'arcs', 'vout', 'ver', 'sol'].map(
    (k) => n + '-' + k,
  );
const EGLISE = [...NEUF, ...liste, ...N('n1'), ...N('n2')];
const TB = [32.6, -0.075, 34.42];
const TS = [29.2, 30.7];
const CAISSES = [[26.3, 31.6], [25.0, 31.9]];
const VERRES = ['bleu', 'rouge', 'jaune', 'bleu', 'rose'];
const teinte = (travail) => floor(travail.n / travail.lot) & 1;
const panneau = (recit, travail) => famille(recit.monde, teinte(travail));
const petit = (recit, travail) => morceau(VERRES[travail.t.f[0] % 5], travail.t.f[0])(recit);
/** Une auge de mortier, prête à gâcher. */
const auge = (recit, travail, x, z) => {
  const monde = recit.monde;
  const A = (travail.A = { x, z, a: 0, y: monde.habitants.ground(x, z) });
  recit.chose('auge').pose(x, A.y, z, 0);
  travail.pate = recit
    .suit(
      new Tas(monde, {
        rx: 0.58,
        rz: 0.3,
        h: 0.2,
        a: [0.44, 0.34, 0.21],
        b: [0.84, 0.81, 0.74],
        carre: 1,
        part: 0.28,
        mele: 1,
        seed: 3,
      }),
    )
    .pose(x, A.y + 0.1, z, 0)
    .haut(0.18);
};

const cote = (dx) => (i) => [dx + (i % 2) * 0.5, -0.6 - floor(i / 2) * 0.5];
/**
 * Une date, de l'été de l'an a à celui de l'an b. tard : deux ans de plus si l'arc de la façade est
 * tombé.
 */
const an =
  (a, b, f0 = 0.3, f1 = 0.75, tard) =>
  (k, recit) => {
    const n = b - a;
    const q = Math.min(n - 1, floor(k * n));
    return [a + q + (tard && recit.partie.choix.casse ? 2 : 0), lerp(f0, f1, Math.min(1, k * n - q))];
  };

export const SUITE = {
  // ── Le verre ───────────────────────────────────────────────────────────────
  verre: {
    n: 21,
    lot: 3,
    heure: [9.0, 17.4],
    gages: 1.5,
    avant: () =>
      'Dix mille morceaux. Héloïse en coupe vingt par jour. Elle a fait le compte, elle l’a refait, et puis elle vous a tendu le fer.',
    avance(recit, k) {
      recit.sauvegarde.date(1182, lerp(0.79, 0.99, k));
    },
    pose(recit, travail) {
      const monde = recit.monde;
      const sauvegarde = recit.sauvegarde;
      const partie = recit.partie;
      const g = (x, z) => monde.habitants.ground(x, z);
      sauvegarde.atelier('puits', 'loge', 'forge', 'verrerie');
      finis(recit, CHOEUR);
      for (const w of ['ch-ver', 'ch-sol']) {
        delete partie.works[w];
      }

      sauvegarde.gens({ verriers: 0, tailleurs: 1, manoeuvres: 1, charpentiers: 0 });
      sauvegarde.reserve({
        pierre: 0.2,
        bois: 0.1,
        chaux: 0.15,
        fer: 0.2,
        plomb: 0.4,
        verre: 0.6,
        taille: 0.1,
      });
      partie.cour = 0.5;
      partie.bel = 0.8;
      partie.grue = false;
      recit.meteo({ cover: 0.26, pluie: 0, vent: 0.4 });
      recit.heure(lerp(9.0, 17.4, travail.k), true);
      recit.vitesseHeure = 0;
      recit.pret();
      travail.B = { x: TB[0], y: TB[1], z: TB[2], a: PI };
      recit.chose('tableV').pose(TS[0], g(...TS), TS[1], 0);
      travail.C = { x: TS[0], y: g(...TS) + 0.826, z: TS[1], a: 0 };
      for (const [x, z] of CAISSES) {
        recit.chose('caisseV').pose(x, g(x, z), z, 0.1);
      }

      travail.mis = [];
      this.suit(recit, travail);
      recit.joueur.pose(29.8, 27.6, [31.4, 33]);
      recit.qui('heloise').pose(31.2, 32.0, [29.8, 27.6]);
    },
    /** Les panneaux déjà rangés, debout dans la paille. */
    suit(recit, travail) {
      while (travail.mis.length < floor(travail.n / 3)) {
        const i = travail.mis.length;
        const [x, z] = CAISSES[floor(i / 4)];
        const hauteurSol = recit.monde.habitants.ground(x, z);
        travail.mis.push(
          recit
            .suit(famille(recit.monde, i & 1))
            .pose(x - 0.02, hauteurSol + 0.5, z - 0.16 + (i % 4) * 0.11, 0.1, 0.06),
        );
      }
    },
    async debut(recit) {
      await recit.dits(
        [
          'heloise',
          'Je coupe, je plombe, je range. C’est tout. Il faut seulement le faire dix mille fois.',
        ],
        [
          'heloise',
          'Mes gens cherchent de l’ouvrage. Mais ils sont comme mon verre : ils coûtent.',
        ],
      );
    },
    mots: {
      3: ['heloise', 'Pas mal. Vous avez encore vos dix doigts ?'],
      5: ['heloise', 'Celui-là, je le mettrai du côté du soleil.'],
    },
    etapes: [
      {
        nom: 'Couper le verre',
        ic: 'main',
        but: 'Coupez des morceaux de verre, à la table.',
        paie: 3,
        r: 2.0,
        ou: () => [TB[0], TB[1] + 0.1, TB[2] - 0.1],
        fait: couper((travail) => VERRES[travail.t.f[0] % 5]),
        objet: petit,
        range: (travail, i) => [
          TB[0] + 0.44 + (i % 2) * 0.22, TB[1] + 0.002 + floor(i / 4) * 0.006,
          TB[2] - 0.16 + (floor(i / 2) % 2) * 0.22, i,
        ],
        aide: { ou: () => [TB[0] - 0.5, TB[2] + 0.74, PI], geste: 'table', s: 12 },
      },
      {
        nom: 'Mettre en plomb',
        ic: 'frappe',
        but: 'Assemblez un panneau, dehors.',
        paie: 3,
        gr: 3,
        cap: 9,
        ou: (travail) => [travail.C.x, travail.C.y, travail.C.z],
        fait: sertir((travail) => floor(travail.t.f[1] / 3) & 1),
        objet: (recit, travail) => famille(recit.monde, floor(travail.t.f[1] / 3) & 1),
        range: (travail, i) => [
          TS[0] - 0.98 - i * 0.13,
          travail.recit.monde.habitants.ground(...TS) + 0.385,
          TS[1] + 0.1,
          -PI / 2,
          -0.2,
        ],
        aide: { ou: () => [TS[0], TS[1] - 0.76, 0], geste: 'table', s: 13 },
      },
      {
        nom: 'Prendre le panneau',
        nom2: 'Ranger dans la paille',
        ic: 'main',
        porte: 1,
        par: 3,
        but: 'Prenez le panneau, à deux mains.',
        but2: 'Rangez-le dans la caisse. Sans courir.',
        paie: 2,
        r: 1.7,
        ou: (travail) => {
          const [x, z] = CAISSES[Math.min(1, floor(travail.n / 12))];
          return [x, GND + 0.5, z];
        },
        fait: async (recit, travail, P, o) => {
          const elements = o.m.matrixWorld.elements;
          const A = [elements[12], elements[13], elements[14]];
          const a = o.a;
          recit.lache();
          await recit.anime(0.24, (avancee) =>
            o.pose(
              lerp(A[0], P[0], avancee),
              lerp(A[1], P[1], avancee) + 0.2 * Math.sin(avancee * PI),
              lerp(A[2], P[2], avancee),
              a * (1 - avancee) + 0.1 * avancee,
            ),
          );
          recit.jeu.son('mat');
        },
        aide: {
          ou: (travail) => {
            const [x, z] = CAISSES[Math.min(1, floor(travail.n / 12))];
            return [x + 0.1, z - 0.95, 0];
          },
          charge: [1.02, 0.4],
          pose: (recit, travail, point) => {
            if (Math.hypot(recit.joueur.x - point.x, recit.joueur.z - point.z) < 9) {
              recit.jeu.son('mat');
            }
          },
        },
      },
    ],
    aides: [
      {
        id: 'clemence',
        j: 0,
        dit: 'Clémence. Je coupe le verre depuis vingt ans. Comptez mes doigts : ils y sont tous.',
        oui: 'Passez-moi le bleu, je suis d’humeur.',
      },
      {
        id: 'robin',
        j: 1,
        dit: 'Robin. J’ai appris chez Héloïse. Elle dit que je suis lent. Elle ne dit pas que c’est mal fait.',
        oui: 'Doucement, doucement.',
      },
      {
        id: 'ysabeau',
        j: 2,
        dit: 'Ysabeau. J’ai porté de l’eau toute ma vie. Le verre, c’est pareil : on ne court pas.',
        oui: 'Je marche sur des œufs.',
      },
    ],
  },

  // ── Les vitraux en place ───────────────────────────────────────────────────
  vitraux: elever({
    n: 6,
    gages: 1.5,
    L: [['ch-ver', 0, 1]],
    ref: [21.9, 12],
    P: [21.9, 9.2, PI, 8.2],
    mat: 'matH',
    cherche: surCintre,
    places: [
      [21.875, 4.35, 12.46, 0, -1], [28.125, 4.35, 12.46, 0, -1], [21.875, 5.2, 12.46, 0, -1],
      [28.125, 5.2, 12.46, 0, -1],
    ],
    ouvrages: [...CHOEUR, 'ch-ver'],
    date: (k) => [1183, lerp(0.24, 0.33, k)],
    avant: () =>
      'On tend des toiles devant chaque fenêtre. Derrière, on monte le verre. Personne ne doit rien voir avant la Pentecôte. Même pas vous.',
    monde(recit) {
      recit.sauvegarde.atelier('puits', 'loge', 'forge', 'verrerie');
      finis(recit, CHOEUR);
      delete recit.partie.works['ch-sol'];
      recit.sauvegarde.reserve({
        pierre: 0.2,
        bois: 0.1,
        chaux: 0.15,
        fer: 0.2,
        plomb: 0.4,
        verre: 0.6,
        taille: 0.1,
      });
    },
    place(recit, travail) {
      interieur(recit);
      vitrer(recit, { eveque: false, voile: 1 });
      travail.pile = [11.6, 1.4];
      recit.chose('caisseV').pose(12.1, 0, 1.4, PI / 2);
      for (let i = 0; i < 3; i++) {
        recit.suit(famille(recit.monde, i & 1)).pose(11.62 - i * 0.06, 0.375, 1.4, -PI / 2, -0.17);
      }

      recit.joueur.pose(8.2, 0.5, [14, 3]);
      recit.qui('heloise').pose(10.4, 2.2, [8.2, 0.5]);
      recit.qui('colin', 'colin2').pose(18.6, 7.2, [12, 2]);
    },
    async debut(recit) {
      await recit.dits(
        ['heloise', 'Un panneau, deux clavettes. Le fer porte tout, le mur ne sent rien.'],
        ['colin', 'Et la toile ? On peut soulever un coin ?'],
        ['heloise', 'Non.'],
      );
    },
    mots: {
      2: ['colin', 'J’ai vu du rouge ! Par terre ! Je n’ai pas fait exprès !'],
      4: ['heloise', 'Encore deux, et je dors jusqu’à la Pentecôte.'],
    },
    etapes: [
      {
        nom: 'Prendre un panneau',
        nom2: 'Déposer',
        ic: 'main',
        porte: 1,
        charge: panneau,
        source: (travail) => [travail.pile[0], 0.42, travail.pile[1], -PI / 2],
        but: 'Prenez un panneau de verre.',
        but2: 'Portez-le sous la poulie.',
        paie: 2,
        cap: 3,
        r: 1.9,
        ou: (travail) => (travail.L ? [travail.L.x, 0.3, travail.L.z] : [22, 0.3, 9]),
        objet: panneau,
        range: (travail, i) => [20.3, 0.375, 8.9 - i * 0.5, PI / 2 + 0.1, -0.17],
        aide: { ou: () => [20.6, 7.6, PI / 2], charge: [1.02, 0.4] },
      },
      leve({ type: panneau, but: 'Levez le panneau, à la corde.' }),
      pose({
        nom: 'Monter le sceller',
        ic: 'frappe',
        but: 'Montez le poser dans la fenêtre.',
        nomG: 'Sceller',
        geste: sceller,
        haut: 1,
      }),
    ],
    aides: [
      {
        id: 'mathilde',
        j: 0,
        dit: 'Mathilde. Avec moi, une pierre n’est jamais tombée. Un verre non plus. Il n’y en a pas eu.',
        oui: 'Écartez-vous, c’est la reine !',
      },
      {
        id: 'guibert',
        j: 1,
        dit: 'Guibert. Je tire. On m’a dit que c’était fragile, alors je tirerai en silence.',
        oui: '…',
      },
      {
        id: 'clemence',
        j: 2,
        eq: 3,
        dit: 'Clémence. J’ai deux filles et une échelle. On fait les quarante, et on ne raconte rien.',
        oui: 'Les filles, on ne regarde pas en bas !',
      },
    ],
  }),

  // ── Le dallage ─────────────────────────────────────────────────────────────
  dallage: elever({
    n: 24,
    lot: 4,
    gages: 1.5,
    L: [['ch-sol', 0, 0.97]],
    ref: [14, 0],
    ouvrages: [...CHOEUR, 'ch-ver', 'ch-sol'],
    date: (k) => [1183, lerp(0.34, 0.41, k)],
    avant: () =>
      'Un évêque ne marche pas dans la terre. Avant la Pentecôte, il faut un sol. Thibaud a choisi des dalles bien plates : il lit en marchant.',
    monde(recit) {
      recit.sauvegarde.atelier('puits', 'loge', 'forge', 'verrerie');
      finis(recit, [...CHOEUR, 'ch-ver']);
      recit.sauvegarde.reserve({
        pierre: 0.2,
        bois: 0.1,
        chaux: 0.25,
        fer: 0.2,
        plomb: 0.2,
        verre: 0.1,
        taille: 0.3,
      });
    },
    place(recit, travail) {
      interieur(recit);
      vitrer(recit, { eveque: false, voile: 1 });
      auge(recit, travail, 9.6, 3.4);
      travail.pile = [9.4, -3.2];
      for (let i = 0; i < 6; i++) {
        recit
          .chose('dalle')
          .pose(
            travail.pile[0] + (i % 2) * 0.62,
            0.04 + floor(i / 2) * 0.082,
            travail.pile[1],
            0.03 * (i % 3),
          );
      }

      travail.pris = new Set();
      for (let i = 0; i < travail.n; i++) {
        travail.pris.add(i);
        this.dalle(recit, i);
      }

      this.pile(recit, travail);
      recit.joueur.pose(8.0, 0.4, [14, 0]);
      recit.qui('thibaud').pose(10.4, -1.2, [8.0, 0.4]);
      recit.qui('oudart').pose(17.2, 2.6, [13, 0]);
    },
    ici: (i) => [13.6 + floor(i / 3) * 0.59, -0.035, -0.59 + (i % 3) * 0.59],
    /** La première place libre, et la petite pile de dalles qui avance avec le carrelage. */
    libre: (travail) => {
      let i = 0;
      while (travail.pris.has(i)) {
        i++;
      }

      return i;
    },
    prend(travail) {
      const i = this.libre(travail);
      travail.pris.add(i);
      return i;
    },
    pile(recit, travail) {
      const x = this.ici(this.libre(travail))[0] - 0.2;
      const stock = travail.stock;
      if (!stock) {
        travail.stock = { x, z: 1.5, o: recit.chose('pileD').pose(x, 0.04, 1.5, 0) };
        return;
      }

      if (Math.abs(stock.x - x) < 0.3) {
        return;
      }

      const X = stock.x;
      stock.x = x;
      recit
        .anime(0.3, (avancee) => stock.o.mort || stock.o.pose(lerp(X, x, avancee), 0.04, 1.5, 0))
        .catch(() => {});
    },
    dalle(recit, i) {
      const P = this.ici(i);
      recit.chose('dalle').pose(P[0], P[1] + 0.035, P[2], -PI / 2);
    },
    async debut(recit) {
      await recit.dits(
        ['thibaud', 'Le chapitre paie chaque dalle. J’ai demandé qu’elles soient petites.'],
        ['oudart', 'Il a demandé ça ?'],
        ['thibaud', 'Pour vos genoux.'],
      );
    },
    mots: {
      2: ['oudart', 'Celle-là sonne plein. Marchez dessus, pour voir.'],
      4: ['thibaud', 'J’ai marché dix pas sans regarder mes pieds !'],
    },
    etapes: [
      gacheur(cote(1.2)),
      {
        nom: 'Poser les dalles',
        nomG: 'Poser',
        ic: 'pose',
        but: 'Posez les dalles, à la suite des autres.',
        paie: 4,
        r: 2.0,
        ou: (travail) => travail.D.ici(Math.min(23, travail.D.libre(travail))),
        fait: daller,
        aide: {
          par: 3,
          source: (travail) => [travail.pile[0] + 0.3, 0.5, travail.pile[1]],
          charge_: () => 'dalle',
          ou: (travail) => {
            const P = travail.D.ici(Math.min(23, travail.D.libre(travail)));
            return [P[0] + 0.3, P[2] - 1.5, 0];
          },
          charge: [0.95, 0.38],
          pose: (recit, travail, A, q) => {
            for (let i = 0; i < q; i++) {
              travail.D.dalle(recit, travail.D.prend(travail));
            }

            travail.D.pile(recit, travail);
            if (Math.hypot(recit.joueur.x - 14, recit.joueur.z) < 9) {
              recit.jeu.son('pose');
            }
          },
        },
      },
    ],
    aides: [
      {
        id: 'baudouin',
        j: 0,
        dit: 'Baudouin. J’ai chanté sous votre voûte, maître. Elle a répondu. Plus juste que moi.',
        oui: 'Trois de sable, un de chaux !',
      },
      {
        id: 'herve',
        j: 1,
        eq: 4,
        dit: 'Hervé. J’amène mes frères. À quatre, on dallerait la rivière.',
        oui: 'Où est-ce que je la pose ?',
      },
    ],
  }),

  // ── Le transept ────────────────────────────────────────────────────────────
  transept: pan({
    n: 97,
    gages: 2,
    plus: 28,
    la: [['tr-murs', 0.93]],
    ref: [1.5, 22],
    W: [8.8, 25.0],
    B: [0.4, 25.6, 0.1],
    B2: [-3.6, 26.8, 0.1],
    ouvrages: [...NEUF, 'tr-fond', 'tr-murs'],
    date: an(1186, 1187, 0.3, 0.7),
    avant: () =>
      'Les gens attendent sous la pluie. On ferme la porte du chœur, et on bâtit les deux bras de la croix. Au bout du bras, une rose. Colin l’a tracée. Il a vingt ans de métier, et il court encore.',
    monde(recit) {
      const partie = recit.partie;
      recit.sauvegarde.atelier('puits', 'loge', 'forge', 'charpente');
      finis(recit, [...NEUF, 'tr-fond']);
      partie.flags.vieille = [0, 1];
      partie.flags.sacre = 2;
      delete partie.flags.portes;
      recit.sauvegarde.reserve({
        pierre: 0.2,
        bois: 0.3,
        chaux: 0.25,
        fer: 0.3,
        plomb: 0.1,
        verre: 0.1,
        taille: 0.3,
      });
    },
    place(recit, travail) {
      vitrer(recit);
      recit.chose('tasP').sol(-0.8, 28.4, 0.2);
      recit.joueur.pose(2.4, 28.8, [1, 20]);
      recit.qui('perrin').pose(4.8, 27.2, [2.4, 28.8]);
      recit.qui('colin', 'colin3').pose(-1.6, 24.6, [2.4, 28.8]);
    },
    async debut(recit) {
      await recit.dits(
        ['colin', 'J’ai compté les pierres du mur, maître. J’ai arrêté à midi.'],
        ['perrin', 'Moi, je compte les jours de paie. C’est plus court.'],
      );
    },
    dits: {
      arc: [
        ['colin', 'La rose se ferme par le haut. Le cintre est rond, comme une roue. J’ai mesuré deux fois.'],
      ],
      etage: [['perrin', 'Encore plus haut ? Moi, je vous aide d’ici. Je regarde.']],
      decintre: [['colin', 'On ôte le bois. C’est le moment où personne ne parle.']],
    },
    mots: {
      8: ['colin', 'On voit la rivière, d’ici ! Et ma mère qui fait signe !'],
      17: ['perrin', 'Il monte plus vite que mes trous ne descendent.'],
    },
    etapes: gestes({ roue: 1, qui: 'colin' }),
    aides: [
      {
        id: 'colas',
        j: 0,
        dit: 'Colas, fils de Thierry. Mon père taillait droit, sauf le lundi. Moi, c’est le mardi.',
        oui: 'Quel jour on est ?',
      },
      {
        id: 'pernelle',
        j: 1,
        dit: 'Pernelle. Ma fille marche avec moi, maintenant. À deux, on irait à Rome. On ira juste en haut.',
        oui: 'Allez, ma grande !',
      },
      {
        id: 'martin',
        j: 2,
        dit: 'Martin. Je suis le petit cousin de Garin. Oui, celui-là. J’ai grandi. Et j’ai des cousins.',
        oui: 'Les cousins ! On monte !',
      },
    ],
  }),

  // ── La nef ─────────────────────────────────────────────────────────────────
  nef: pan({
    n: 127,
    gages: 2,
    plus: 28,
    la: [['tr-haut', 1], ['tr-char', 1], ['n2-fond', 1], ['n2-murs', 0.3], ['n1-murs', 0.72]],
    ref: [-15.6, 1],
    W: [-22.8, -1.4],
    B: [-14.4, -0.2, 0.1],
    B2: [-10.8, -2.6, 0.1],
    gauche: 1,
    ouvrages: EGLISE,
    date: an(1190, 1191, 0.3, 0.7),
    avant: () =>
      'Un bas-côté, puis l’autre. Une travée, puis la suivante. Dans chacune, une grande arcade. Celle-ci est pour vous, de la première pierre à la clef.',
    monde(recit) {
      const partie = recit.partie;
      recit.sauvegarde.atelier('puits', 'loge', 'forge', 'charpente');
      finis(recit, [...NEUF, 'tr-fond', 'tr-murs', 'n1-fond']);
      partie.flags.sacre = 2;
      partie.flags.maison = partie.choix.long ? 0 : 1;
      partie.flags.vieille = [0, 0];
      partie.flags.mur = 1;
      partie.flags.bouche = 0;
      recit.sauvegarde.gens({ tailleurs: 4, charpentiers: 2, forgerons: 1, manoeuvres: 4 });
      recit.sauvegarde.reserve({
        pierre: 0.3,
        bois: 0.4,
        chaux: 0.35,
        fer: 0.3,
        plomb: 0.3,
        verre: 0.1,
        taille: 0.4,
      });
    },
    place(recit, travail) {
      vitrer(recit);
      recit.chose('tasP').sol(-8.8, 0.4, 0.2);
      recit.joueur.pose(-15.6, -3.8, [-15.6, 5]);
      recit.qui('perrin').pose(-12.8, -4.0, [-15.6, -3.8]);
      recit.qui('colin', 'colin3').pose(-18.6, -3.0, [-15.6, -3.8]);
    },
    async debut(recit) {
      await recit.dits(
        ['colin', 'Le plus long, c’est la nef. Après, il ne restera que la porte.'],
        ['perrin', 'Et le trou devant la porte. C’est toujours moi, le trou.'],
      );
    },
    dits: {
      arc: [
        ['colin', 'Le cintre d’abord. Les pierres ensuite, des deux côtés à la fois. La clef en dernier.'],
      ],
      etage: [['perrin', 'Montez les planches, maître. Moi, je tiens la terre.']],
      decintre: [['colin', 'Si l’arc descend d’un doigt, c’est normal. De deux doigts, courez.']],
    },
    mots: {
      8: ['colin', 'On ne porte plus rien jusqu’en haut : tout monte par la roue !'],
      16: ['perrin', 'Je vois le chœur, par-dessus le petit mur. Il nous attend.'],
      24: ['colin', 'De près, c’est un mur. De loin, c’est une église.'],
    },
    etapes: gestes({ roue: 1, qui: 'colin' }),
    aides: [
      {
        id: 'bastien',
        j: 0,
        dit: 'Bastien, fils de Baudouin. Je taille, et je chante juste. On ne sait pas d’où ça vient.',
        oui: 'Une pierre par couplet !',
      },
      {
        id: 'agnes',
        j: 1,
        dit: 'Agnès, fille de Pernelle. J’ai appris à marcher dans une roue. Je ne sais toujours pas tourner.',
        oui: 'Tout droit, donc !',
      },
      {
        id: 'martin',
        j: 2,
        dit: 'Martin. On est trente-deux, maintenant. Le dimanche, on fait la messe entre nous.',
        oui: 'Chacun son échelle !',
      },
    ],
  }),

  // ── La fosse de la façade ──────────────────────────────────────────────────
  facade: fonder({
    id: 'fa-fond',
    n: 36,
    lot: 6,
    gages: 2,
    A: (dims) => [dims.xF + 9.8, 26.5],
    tas: [[1.9, 0.9], [1.2, 2.0]],
    tasP: (dims) => [[dims.xF + 5.5, 25.9], [dims.xF + 5.0, 28.2]],
    pan: {
      x: (dims) => dims.xF + 7.2,
      z0: 18.8,
      y: -1.6,
      murs: (B) => autour([-8.2, 6.3], B.z - 17.05),
      bas: -2.2,
      k: 0.667,
      tient: (it) => it.p.key === 'fondW2' && it.p.z > 15,
      degage: (dims) => [dims.xF + 8.1, 25.5, 4.6],
    },
    ouvrages: [...EGLISE, 'fa-fond'],
    date: an(1196, 1199, 0.4, 0.8),
    avant: () =>
      'Un an plus tôt, c’était un trou de Perrin. Aujourd’hui, c’est une fosse, longue comme la façade, et presque pleine. Il reste un pan à remplir avant d’y poser une porte.',
    monde(recit) {
      const partie = recit.partie;
      recit.sauvegarde.atelier('puits', 'loge', 'forge', 'verrerie');
      finis(recit, EGLISE);
      partie.flags.sacre = 2;
      partie.flags.vieille = [0, 0];
      for (const f of ['mur', 'bouche', 'portes']) {
        delete partie.flags[f];
      }

      partie.flags.maison = partie.choix.long ? 0 : 1;
      partie.qui = 'colin';
      partie.cour = 0.5;
      partie.grue = false;
      recit.sauvegarde.gens({
        tailleurs: 1,
        sculpteurs: 0,
        charpentiers: 0,
        forgerons: 1,
        verriers: 0,
        manoeuvres: 0,
      });
      recit.sauvegarde.reserve({
        pierre: 0.3,
        bois: 0,
        chaux: 0.2,
        fer: 0.1,
        plomb: 0.05,
        verre: 0.05,
        taille: 0.2,
      });
    },
    place(recit) {
      const w = recit.monde.plan.D.xF;
      vitrer(recit);
      recit.joueur.pose(w + 7.5, 26.1, [w + 7.2, 20.6]);
      recit.qui('perrin', 'perrin2').pose(w + 5.1, 20.7, [w + 7.2, 20.8]);
      recit.qui('jehanne').pose(w + 6.0, 24.6, [w + 7.5, 26.1]);
    },
    async debut(recit) {
      await recit.dits(
        ['perrin', 'Mon dernier trou, Colin. Je l’ai fait beau. Dommage de le reboucher.'],
        ['jehanne', 'Moi, je compte les pierres. Une sur deux, sinon je m’embrouille.'],
      );
    },
    mots: { 3: ['jehanne', 'Ça fait vingt ! Ou quarante !'] },
    aides: [
      {
        id: 'bastien',
        j: 0,
        dit: 'Bastien. Le mortier, je connais. Le chef, je le connais aussi : il était plus petit que moi.',
        oui: 'Pour toi, Colin, trois et demi de sable !',
      },
      {
        id: 'odette',
        j: 2,
        dit: 'Odette, fille de Mathilde. Ma mère portait et ne demandait pas où. Moi, je demande.',
        oui: 'Là ? Dans le trou ? Bon.',
      },
      {
        id: 'agnes',
        j: 1,
        dit: 'Agnès. Sans roue, je m’ennuie. Donnez-moi deux seaux, que je marche tout droit.',
        oui: 'Attention devant !',
      },
    ],
  }),

  // ── Les portes ─────────────────────────────────────────────────────────────
  portails: pan({
    n: 199,
    gages: 2.5,
    plus: 36,
    la: [['fa-port', 0.3]],
    ref: (dims) => [dims.xF - 5, 11.5],
    W: (dims) => [dims.xF - 13.6, 7.6],
    B: (dims) => [dims.xF - 9.4, 19.0, 0.1],
    B2: (dims) => [dims.xF - 13.0, 20.0, 0.1],
    ouvrages: [...EGLISE, 'fa-fond', 'fa-port'],
    date: an(1199, 1200, 0.35, 0.6),
    avant: () =>
      'Trois portes, et autour de chacune, des arcs l’un dans l’autre. Chaque pierre a ses feuilles. La porte du midi est pour vous. Lambert veut que personne ne trouve deux fois la même feuille.',
    monde(recit) {
      ouest(recit);
    },
    place(recit, travail) {
      const w = recit.monde.plan.D.xF;
      vitrer(recit);
      recit.chose('tasP').sol(w - 9.6, 21.6, 0.2);
      recit.joueur.pose(w - 13.4, 15.4, [w, 9]);
      recit.qui('lambert').pose(w - 10.6, 16.6, [w - 13.4, 15.4]);
      recit.qui('jehanne', 'jehanne2').pose(w - 11.0, 13.4, [w - 13.4, 15.4]);
    },
    async debut(recit) {
      await recit.dits(
        [
          'lambert',
          'Quatre coups, et la feuille sort. Elle était dedans. Vous enlevez ce qui la gêne.',
        ],
        ['jehanne', 'Il m’a dit la même chose. J’ai enlevé la feuille aussi.'],
      );
    },
    dits: {
      arc: [
        ['lambert', 'Trois arcs l’un dans l’autre, et un seul bois pour les tenir. Le petit d’abord.'],
      ],
      etage: [['jehanne', 'On monte les planches. Lambert dit qu’il ne regarde pas. Il regarde.']],
      decintre: [['lambert', 'Doucement. Mes feuilles n’ont pas l’habitude du vide.']],
    },
    mots: {
      12: ['lambert', 'Celle-là pousse vraiment. Arrosez-la.'],
      32: ['jehanne', 'Maître ! On passe déjà dessous sans se baisser !'],
    },
    etapes: gestes({
      roue: 1,
      qui: 'jehanne',
      taille: { nom: 'Sculpter', but: 'Sculptez une pierre, au tréteau.', paie: 3 },
    }),
    aides: [
      {
        id: 'colas',
        j: 0,
        dit: 'Colas. Le mardi, mes feuilles sont un peu molles. Lambert dit que c’est l’automne.',
        oui: 'On est jeudi, ça ira !',
      },
      {
        id: 'agnes',
        j: 1,
        dit: 'Agnès. J’ai mis des clous neufs sous mes sabots. Les vôtres glissent, je les ai entendus.',
        oui: 'Tout droit !',
      },
      {
        id: 'martin',
        j: 2,
        dit: 'Martin. On a perdu un cousin, dans la nef. Il s’est marié. On est trente et un.',
        oui: 'À la mémoire du cousin !',
      },
    ],
  }),
  /** Le reste du mur, jusqu'au pied de la rose. */
  couchant: pan({
    n: 95,
    gages: 2.5,
    plus: 24,
    la: [['fa-port', 0.6]],
    ref: (dims) => [dims.xF + 6.4, 22],
    W: (dims) => [dims.xF + 14.0, 25.4],
    B: (dims) => [dims.xF + 5.6, 25.8, 0.1],
    B2: (dims) => [dims.xF + 1.4, 27.0, 0.1],
    ouvrages: [...EGLISE, 'fa-fond', 'fa-port'],
    date: an(1203, 1204, 0.3, 0.7),
    avant: () =>
      'Au-dessus des portes, il y a encore cent pieds de mur. Et deux tours, une à chaque bout, qui commencent tout doucement, comme si de rien n’était. À vous les deux premières fenêtres.',
    monde(recit) {
      ouest(recit);
    },
    place(recit, travail) {
      const w = recit.monde.plan.D.xF;
      vitrer(recit);
      recit.chose('tasP').sol(w + 4.4, 28.6, 0.2);
      recit.joueur.pose(w + 7.6, 29.4, [w + 6, 20]);
      recit.qui('jehanne', 'jehanne2').pose(w + 3.6, 24.4, [w + 7.6, 29.4]);
      recit.qui('lambert').pose(w + 9.8, 27.6, [w + 7.6, 29.4]);
    },
    async debut(recit) {
      await recit.dits(
        ['jehanne', 'Ici, pas de feuilles. Des pierres droites, et beaucoup.'],
        ['lambert', 'Quel dommage.'],
        ['jehanne', 'On ira plus vite.'],
      );
    },
    dits: {
      baie: [['jehanne', 'Deux petites fenêtres, côte à côte. Un petit cintre pour chacune.']],
      etage: [['jehanne', 'Vous êtes trop bas, maître. On monte les planches.']],
      decintre: [['jehanne', 'On ôte le bois. Elles tiendront : c’est moi qui ai compté.']],
    },
    mots: {
      8: ['jehanne', 'Le banc d’Oudart est à l’ombre, maintenant. Il râle.'],
      16: ['lambert', 'D’en bas, on ne verra jamais mes feuilles. Dieu, si.'],
    },
    etapes: gestes({ roue: 1, qui: 'jehanne' }),
    aides: [
      {
        id: 'lucie',
        j: 0,
        dit: 'Lucie. Je taille des visages. Mais un mur, ça se paie au même prix, et ça ne se plaint pas.',
        oui: 'Je ferai une pierre qui sourit.',
      },
      {
        id: 'renart',
        j: 1,
        dit: 'Renart. J’ai marché dans la roue de Chartres et celle de Reims. La vôtre grince mieux.',
        oui: 'En route !',
      },
      {
        id: 'martin',
        j: 2,
        dit: 'Martin. Trente-trois : le cousin est revenu, avec sa femme. Elle pose mieux que lui.',
        oui: 'Madame d’abord !',
      },
    ],
  }),

  // ── La rose ────────────────────────────────────────────────────────────────
  rose: pan({
    n: 146,
    gages: 2.5,
    plus: 56,
    la: [['fa-rose', 0.57]],
    ref: (dims) => [dims.xF - 4, 3],
    W: (dims) => [dims.xF - 13.8, -5.6],
    B: (dims) => [dims.xF - 8.4, 6.8, 0.1],
    B2: (dims) => [dims.xF - 12.6, 7.6, 0.1],
    ouvrages: [...EGLISE, 'fa-fond', 'fa-port', 'fa-rose'],
    date: an(1208, 1209, 0.45, 0.7, 1),
    async fait(recit) {
      const partie = recit.partie;
      const r = partie.choix.rose === 0 ? 0.62 : 1;
      if ((partie.par.rose ?? 1) !== r) {
        await recit.jeu.rebatit({ rose: r });
      }
    },
    avant: (recit) =>
      (recit.partie.choix.rose === 2
        ? 'On redescend la roue, on la remonte, et cette fois on la monte juste. '
        : 'La roue a tenu par terre. Il reste à la faire tenir debout. ') +
      'Chaque pierre porte sa marque, et chaque marque a sa place sur le grand cintre rond.',
    monde(recit) {
      ouest(recit);
      finis(recit, ['fa-port']);
    },
    place(recit, travail) {
      const w = recit.monde.plan.D.xF;
      vitrer(recit);
      recit.chose('tasP').sol(w - 10.4, 10.0, 0.2);
      recit.joueur.pose(w - 15.0, 2.4, [w, 0]);
      recit.qui('jehanne', 'jehanne3').pose(w - 12.4, 0.4, [w - 15, 2.4]);
      recit.qui('lambert').pose(w - 12.0, 4.0, [w - 15, 2.4]);
    },
    async debut(recit) {
      await recit.dits(
        [
          'jehanne',
          'On commence par le bas, et on tourne des deux côtés. La dernière entre en haut, ou elle n’entre pas.',
        ],
        ['lambert', 'Et si elle n’entre pas ?'],
        ['jehanne', 'On ne dit pas ces choses-là.'],
      );
    },
    dits: {
      arc: [
        ['jehanne', 'Le bois d’abord, rond comme la roue. La pierre après. Toujours dans cet ordre.'],
      ],
      etage: [['lambert', 'Encore un étage. Je ne regarde plus en bas. Ni en haut.']],
      decintre: [['jehanne', 'On ôte le bois. Reculez tous. Non, pas vous, maître.']],
    },
    mots: {
      16: ['jehanne', 'La moitié ! On dirait un sourire !'],
      26: ['lambert', 'Le soir passe déjà au travers. Regardez par terre.'],
    },
    etapes: gestes({
      roue: 1,
      qui: 'jehanne',
      taille: { nom: 'Sculpter', but: 'Taillez une pierre de la rose.', paie: 3 },
    }),
    aides: [
      {
        id: 'lucie',
        j: 0,
        dit: 'Lucie. Une roue de pierre avec des fleurs dedans ? J’aurais payé pour la faire. Trop tard.',
        oui: 'La plus belle, je la mets en haut.',
      },
      {
        id: 'renart',
        j: 1,
        dit: 'Renart. Une roue pour monter une roue. Je n’ai pas tout compris, mais je marche.',
        oui: 'Et ça tourne !',
      },
      {
        id: 'martin',
        j: 2,
        dit: 'Martin. Pour la rose, les cousins viennent se peigner. Je ne les ai jamais vus comme ça.',
        oui: 'Pas touche, vos mains !',
      },
    ],
  }),

  // ── Les tours ──────────────────────────────────────────────────────────────
  tours: pan({
    n: 71,
    gages: 3,
    plus: 39,
    la: [['fa-tourS', 0.8], ['fa-tourN', 0.9]],
    ref: (dims) => [dims.xF + 6.4, 22],
    W: (dims) => [dims.xF + 14.0, 25.4],
    B: (dims) => [dims.xF + 5.6, 25.8, 0.1],
    B2: (dims) => [dims.xF + 1.4, 27.0, 0.1],
    ouvrages: [
      ...EGLISE,
      'fa-fond',
      'fa-port',
      'fa-rose',
      'fa-ver',
      'fa-sol',
      'fa-tourN',
      'fa-tourS',
    ],
    date: an(1215, 1216, 0.5, 0.7, 1),
    avant: () =>
      'Oudart disait qu’une église sans tours ressemble à un homme sans chapeau. Il n’en a jamais porté. Il manque une ouverture, tout en haut, pour laisser sortir les cloches. Elle est pour vous.',
    monde(recit) {
      ouest(recit);
      finis(recit, ['fa-port', 'fa-rose', 'fa-ver', 'fa-sol']);
    },
    place(recit, travail) {
      const w = recit.monde.plan.D.xF;
      vitrer(recit);
      recit.chose('tasP').sol(w + 4.4, 28.6, 0.2);
      recit.chose('tasP').sol(w + 2.0, 29.6, 1.1);
      recit.joueur.pose(w + 7.6, 29.4, [w + 6, 20]);
      recit.qui('jehanne', 'jehanne3').pose(w + 9.8, 27.6, [w + 7.6, 29.4]);
      recit.qui('perrin', 'perrin2').pose(w + 3.6, 24.4, [w + 7.6, 29.4]);
    },
    async debut(recit) {
      await recit.dits(
        [
          'jehanne',
          'Deux cents pieds. Le temps qu’une pierre arrive en haut, on a oublié pourquoi on l’a envoyée.',
        ],
        ['perrin', 'Moi, je reste en bas. J’ai une réputation.'],
      );
    },
    dits: {
      arc: [['jehanne', 'Même ici, il faut du bois sous l’arc. Le vent n’aide pas. Il pousse.']],
      etage: [['perrin', 'Encore plus haut ? Je vous garde de la soupe.']],
      decintre: [['jehanne', 'On ôte le bois, et on écoute. Si rien ne craque, c’est fini.']],
    },
    mots: {
      6: ['jehanne', 'Les corbeaux nous regardent de travers. On est chez eux.'],
      12: ['perrin', 'On voit la tour depuis chez ma sœur ! Elle habite loin !'],
    },
    etapes: gestes({ roue: 1, qui: 'jehanne' }),
    aides: [
      {
        id: 'odette',
        j: 0,
        dit: 'Odette. J’ai porté des pierres vingt ans. Un matin, j’ai pris le ciseau. C’est moins lourd.',
        oui: 'Je taille assise, hein.',
      },
      {
        id: 'agnes',
        j: 1,
        dit: 'Agnès. J’ai fait le compte avec ma mère : à nous deux, on a marché jusqu’à la lune.',
        oui: 'On n’y a vu personne !',
      },
      {
        id: 'martin',
        j: 2,
        dit: 'Martin. Le plus petit cousin a dix ans. Il monte en premier, il n’a peur de rien. Moi, si.',
        oui: 'Attendez-moi, là-haut !',
      },
    ],
  }),
  /** La cage de chêne où pendront les cloches. */
  beffroi: elever({
    n: 6,
    gages: 3,
    L: [['cloches', 0.26, 1]],
    cherche: acote,
    dir: [0, 1],
    recul: 0.95,
    oeilH: 0.62,
    ref: (dims) => [dims.xF + 6, 14],
    filtre: (i) => /beffroi2/.test(i.p.key),
    P: (travail) => [
      travail.recit.monde.plan.D.xF + 6.25, 21.5, 0, 42.1,
    ] /* debout sur le rebord de la tour, au pied du beffroi */,
    W: (dims) => [dims.xF + 14.0, 25.0],
    B: (dims) => [dims.xF + 0.8, 27.2, 0.1],
    B2: (dims) => [dims.xF - 3.6, 27.8, 0.05],
    tronc: 1,
    ouvrages: [
      ...EGLISE,
      'fa-fond',
      'fa-port',
      'fa-rose',
      'fa-ver',
      'fa-sol',
      'fa-tourN',
      'fa-tourS',
      'cloches',
    ],
    date: an(1218, 1219, 0.72, 0.95, 1),
    avant: () =>
      'Une tour ne porte pas une cloche. Elle porte une cage de chêne, et la cage porte la cloche. Sinon, au premier coup, tout le monde redescend.',
    monde(recit) {
      ouest(recit);
      finis(recit, ['fa-port', 'fa-rose', 'fa-ver', 'fa-sol', 'fa-tourN', 'fa-tourS']);
    },
    place(recit, travail) {
      const w = recit.monde.plan.D.xF;
      vitrer(recit);
      for (const [x, z, a] of [[3.6, 29.4, 0.08], [3.9, 30.0, 0.02]]) {
        recit.chose('bille').sol(w + x, z, a, 0.15);
      }

      recit.joueur.pose(w + 6.6, 29.4, [w + 6, 20]);
      recit.qui('mahaut', 'mahaut2').pose(w + 4.6, 27.0, [w + 6.6, 29.4]);
      recit.qui('jehanne', 'jehanne3').pose(w + 8.8, 27.4, [w + 6.6, 29.4]);
    },
    async debut(recit) {
      await recit.dits(
        [
          'mahaut',
          'Du chêne, des chevilles, et pas un clou. Le fer chante faux quand la cloche sonne.',
        ],
        ['jehanne', 'Et le bois ?'],
        ['mahaut', 'Le bois écoute.'],
      );
    },
    mots: {
      2: ['mahaut', 'La première croix est debout. Je peux m’asseoir.'],
      4: ['jehanne', 'Il y a déjà un pigeon dedans. Il attend la cloche.'],
    },
    etapes: [
      taille({
        nom: 'Équarrir',
        but: 'Équarrissez un tronc, sur les tréteaux.',
        fait: equarrir,
        objet: 'solive',
        range: (travail, i) => {
          const x = travail.B.x + 2.6 + (i & 1) * 0.06;
          const z = travail.B.z - 0.7 - i * 0.3;
          return [x, travail.recit.monde.habitants.ground(x, z) + 0.11, z, 0.04 * (i % 3)];
        },
        aide: {
          ou: (travail) => [travail.B2.x, travail.B2.z + 0.62, PI],
          geste: 'equarrit',
          outil: 'AXE',
          s: 12,
        },
      }),
      leve({ roue: 1, type: 'solive', qui: 'mahaut', but: 'Levez la poutre, avec la roue.' }),
      pose({
        nom: 'Monter cheviller',
        nomG: 'Cheviller',
        ic: 'frappe',
        but: 'Montez assembler la poutre.',
        geste: cheviller,
        haut: 1,
      }),
    ],
    aides: [
      {
        id: 'tiphaine',
        j: 0,
        dit: 'Tiphaine. J’ai fait trois moulins et un berceau. Le berceau grinçait. Les moulins aussi.',
        oui: 'Attention aux copeaux !',
      },
      {
        id: 'renart',
        j: 1,
        dit: 'Renart. Mes sabots sont morts dans votre roue. Je leur ai fait une croix. Je continue pieds nus.',
        oui: 'C’est plus doux, en fait.',
      },
      {
        id: 'gilles',
        j: 2,
        eq: 3,
        dit: 'Gilles. C’est Mahaut qui m’a tout appris. Elle dit qu’il me reste la moitié.',
        oui: 'J’y vais, et je regarde la cheville.',
      },
    ],
  }),
};

/** Tout est debout, sauf le couchant. */
function ouest(recit) {
  const partie = recit.partie;
  recit.sauvegarde.atelier('puits', 'loge', 'forge', 'verrerie', 'traits');
  finis(recit, [...EGLISE, 'fa-fond']);
  partie.flags.sacre = 2;
  partie.flags.vieille = [0, 0];
  for (const f of ['mur', 'bouche', 'portes', 'peint']) {
    delete partie.flags[f];
  }

  partie.flags.maison = partie.choix.long ? 0 : 1;
  partie.qui = 'colin';
  recit.sauvegarde.reserve({
    pierre: 0.3,
    bois: 0.2,
    chaux: 0.2,
    fer: 0.2,
    plomb: 0.1,
    verre: 0.05,
    taille: 0.3,
  });
}
