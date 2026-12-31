import { Tas, Trace } from './objets.js';
import { Fouille, LOT, terrain } from './fouille.js';
import { Echoppe } from './echoppe.js';
import { marcher } from './gestes.js';
import { FOSSE, NMOTTES, auBord } from '../world/terre.js';
import { PAR, PIED, autour } from './lits.js';
import { equarrir, cheviller, plomber, voussoyer } from './metiers.js';
import { murs, tailler } from './murs.js';
import { gestes, pan } from './pan.js';
import {
  CULEE,
  assise,
  banc,
  enHaut,
  finis,
  elever,
  fonder,
  gacheur,
  acote,
  porteur,
  surCintre,
  taille,
  leve,
  tirer,
  pose,
  interieur,
  auPied,
} from './chaine.js';
import { SUITE } from './travaux2.js';
import { GND } from '../world/terrain.js';
import { clamp, lerp } from '../core/util.js';
const { PI, sin, cos, abs, min, max, hypot, floor } = Math;

// Les ouvrages à faire de ses mains, dans l'ordre du chantier. Le fonctionnement est expliqué dans
// travail.js.
const POINTE = ['cx-fond', 'cx-murs', 'cx-sol'];
const HAUT = ['ch-fond', 'ch-murs', 'ch-vbas', 'ch-trib', 'ch-haut'];

export const TRAVAUX = {
  // ── La chapelle de la pointe : la fosse ────────────────────────────────────
  // Toute la terre de la chapelle, motte par motte, jusqu'au gravier (fouille.js). C'est ici qu'on
  // apprend à vivre de ses deniers : de meilleurs outils, puis des bras.
  fosse: {
    n: NMOTTES,
    lot: LOT,
    denier: 1,
    classe: Fouille,
    heure: [7.6, 18.6],
    ouvrages: POINTE,
    avant: () => null,
    tableau: () => [52.0, -1.8, -PI / 2],
    avance(recit) {
      recit.sauvegarde.date(1163, 0.31);
    },
    pose(recit, travail) {
      const monde = recit.monde;
      const sauvegarde = recit.sauvegarde;
      const partie = recit.partie;
      monde.jourFixe = 92;
      sauvegarde.atelier('puits');
      sauvegarde.gens({ manoeuvres: 0 });
      sauvegarde.ouvrage('ch-fond', 0, { d: 0 });
      partie.bel = 1;
      recit.meteo({ cover: 0.24, pluie: 0, vent: 0.6 });
      recit.heure(lerp(7.6, 18.6, travail.k), true);
      recit.vitesseHeure = 0;
      recit.pret();
      terrain(recit);
      const liste = FOSSE.B.map(([x, z]) => {
        const distance = hypot(x - 45, z) || 1;
        return [x + ((x - 45) / distance) * 0.16, z + (z / distance) * 0.16];
      });
      recit.suit(new Trace(monde, [[...liste, liste[0]]])).jusqua(999);
      new Echoppe(recit);
      recit.joueur.pose(39.9, 1.4, [46, 0.4]);
      recit.qui('oudart').pose(39.4, 4.9, [39.9, 1.4]);
      recit.qui('colin').pose(40.0, -2.6, [39.9, 1.4]);
      recit.qui('perrin').pose(49.4, -3.2, [44, 0]);
    },
    async debut(recit) {
      const passe = recit.partie.flags.passe;
      await recit.attend(0.6);
      if (passe) {
        marcher(recit);
      }

      await recit.dits(
        [
          'oudart',
          passe
            ? 'On commence petit : la chapelle de la pointe. Plus tard, le chœur viendra s’y accrocher.'
            : 'Couche par couche, sur toute la largeur, jusqu’au gravier.',
          { montre: [45, GND, 0] },
        ],
        [
          'oudart',
          'Quatre pelletées, un denier. Et un autre quand elles sont sur le tas. Le chapitre sait compter.',
        ],
        [
          'oudart',
          'Et si la bêche vous pèse, le taillandier est là-bas, au bord du chemin.',
          { montre: [59, 1.2, 6.2] },
        ],
      );
    },
    async fin(recit) {
      await recit.dits(
        ['perrin', 'Du gravier, d’un bord à l’autre. Vous avez fait un beau trou, maître.'],
        ['perrin', 'Ici, il affleure. Pour le chœur, il faudra descendre bien plus bas.'],
      );
    },
    etapes: [
      {
        nom: 'Bêcher',
        ic: 'beche',
        but: 'Creusez toute la fosse, entre les traits, jusqu’au gravier.',
        paie: 1,
        fait: () => {},
        ou: () => [45, GND, 0],
        aide: { geste: 'pelle', outil: 'SHOVEL' },
      },
      {
        nom: 'Prendre le panier',
        nom2: 'Vider le panier',
        ic: 'main',
        porte: 1,
        but: 'Prenez le panier plein.',
        but2: 'Videz le panier sur le tas de terre.',
        paie: 1,
        ou: () => [FOSSE.tas[0], GND, FOSSE.tas[1]],
        aide: { porte: 'BASKET' },
      },
    ],
    mots: {
      60: ['colin', 'Je vois des vers ! Des gros !'],
      130: ['oudart', 'La moitié. Buvez un coup, maître.'],
      200: ['perrin', 'Ça sonne clair, là-dessous. On y est presque.'],
    },
    aides: [
      {
        id: 'gontier',
        j: 0,
        dit: 'Gontier. J’ai une bêche et bon dos. Je creuse jusqu’au bout, et je ne parle pas.',
        oui: 'Montrez-moi où ça commence.',
      },
      {
        id: 'ermengarde',
        j: 1,
        dit: 'Ermengarde. J’ai porté six enfants, vos paniers ne me font pas peur.',
        oui: 'Poussez-vous, je passe !',
      },
      {
        id: 'odon',
        j: 0,
        dit: 'Odon. J’ai creusé des caves, des puits et des ennuis. Je préfère les caves.',
        oui: 'À nous deux, Gontier !',
      },
    ],
  },
  // ── La chapelle de la pointe : le pied des murs ────────────────────────────
  socle: fonder({
    // La fosse est vide, comme on l'a laissée : le mortier et les pierres y font le tour, sous les
    // murs à venir. On finit le premier lit devant la rampe, et on revient.
    id: 'cx-fond',
    n: PIED.tours * PIED.rangs * PAR * 2,
    lot: 6,
    denier: 3,
    ouvrages: POINTE,
    A: [38.4, -4.4],
    seaux: -1,
    pan: {
      tour: FOSSE.B.slice().reverse(),
      y: GND - FOSSE.lits * FOSSE.h,
      k: 0,
      tient: () => true,
      dedans: auBord,
    },
    tasP: [[38.2, 3.0], [37.9, 0.4]],
    date: (k) => [1163, lerp(0.33, 0.35, k)],
    tableau: () => [36.0, -1.6, PI / 2],
    avant: () =>
      'Le gravier est à nu, et la fosse est vide. On n’y pose pas un mur tout sec : il lui faut un pied, large et lourd. Un seau de mortier, trois pierres, et on recommence, tout autour.',
    monde(recit) {
      recit.monde.jourFixe = null;
      recit.sauvegarde.atelier('puits');
      recit.sauvegarde.gens({ manoeuvres: 0 });
      recit.sauvegarde.reserve({ pierre: 0.05, bois: 0.03, chaux: 0.08 });
      recit.partie.cour = 0.08;
      terrain(recit, 1);
    },
    place(recit) {
      recit.joueur.pose(39.6, -1.4, [44, -0.6]);
      recit.qui('oudart').pose(41.0, 1.7, [39.6, -1.4]);
      recit.qui('perrin').pose(39.9, 2.8, [39.6, -1.4]);
    },
    async debut(recit) {
      await recit.dits(
        [
          'oudart',
          'Un beau trou, bien vide. Un lit de mortier, un lit de pierres, et la chapelle tiendra debout.',
          { montre: [45, GND - 1, -1.2] },
        ],
        ['perrin', 'Et le chœur, derrière. Alors ne lésinez pas, maître.'],
      );
    },
    aides: [
      {
        id: 'baudouin',
        j: 0,
        dit: 'Baudouin. Je gâche le mortier et je chante faux. Les deux vont ensemble.',
        oui: 'Trois de sable, un de chaux !',
      },
      {
        id: 'herve',
        j: 2,
        dit: 'Hervé. Je porte des pierres depuis que je marche. Avant, je les mangeais.',
        oui: 'J’en prends deux ?',
      },
      {
        id: 'ermengarde',
        j: 1,
        dit: 'Ermengarde. Après vos paniers, vos seaux. Un jour, il faudra apprendre à porter tout seul.',
        oui: 'Un seau ? C’est tout ?',
      },
    ],
    mots: {
      7: ['oudart', 'Le tour est fait. Encore un lit par-dessus, et le mur aura ses pieds.'],
    },
  }),
  // ── La chapelle de la pointe : les murs ────────────────────────────────────
  // Toutes les pierres du modèle, une par une (murs.js, pierres.js). Le bas se pose à la main ;
  // plus haut, le joueur bâtit ses planchers, sa poulie et ses cintres.
  pointe: murs({
    ref: [46, 4.4],
    B: [41.9, 7.7, 0.1],
    B2: [39.6, 10.4, 0.2],
    tableau: () => [37.6, 4.4, PI / 2 + 0.25],
    ouvrages: POINTE,
    date: (k) => [1163, lerp(0.36, 0.46, k)],
    avant: () =>
      'Le mortier a pris. On a remis la terre autour des pierres, et on l’a damée. Les murs, eux, viennent du vieux cloître : leurs pierres ont déjà porté un toit, elles en porteront un autre. Il reste à les retailler et à les poser, une par une.',
    monde(recit) {
      recit.sauvegarde.atelier('puits');
      finis(recit, ['cx-fond']);
      recit.sauvegarde.reserve({ pierre: 0.08, bois: 0.1, chaux: 0.1 });
      recit.partie.cour = 0.1;
      terrain(recit, 2);
    },
    place(recit) {
      recit.chose('tasP').sol(38.2, 8.2, 0.3);
      recit.joueur.pose(42.2, 11.4, [43.6, 3]);
      recit.qui('oudart').pose(44.6, 10.4, [42.2, 11.4]);
      recit.qui('colin').pose(40.9, 9.4, [42.2, 11.4]);
    },
    async debut(recit) {
      await recit.dits(
        [
          'oudart',
          'Le pied du mur se pose à genoux. Pas besoin de corde : ces pierres-là ne vont pas haut.',
          { montre: [43.6, GND + 0.4, 3.4] },
        ],
        ['colin', 'Il y en a sept cent quatre-vingt-quatre. J’ai compté le tas deux fois.'],
        ['oudart', 'Alors on commence par la première.'],
      );
    },
    async fin(recit) {
      await recit.dits(
        [
          'oudart',
          'Elle tient. Plus de bois dessous, rien que des pierres qui s’appuient les unes sur les autres.',
        ],
        ['colin', 'Sept cent quatre-vingt-quatre. Il n’en reste pas une.'],
      );
    },
    mots: {
      10: ['colin', 'Quarante ! Ou trente-neuf. Il y en a une qui a bougé.'],
      22: ['oudart', 'Regardez le mur de profil, maître. Pas la pierre : le mur.'],
      45: ['colin', 'D’ici, on voit la rivière !'],
      98: ['colin', 'La moitié ! Pile la moitié ! J’ai recompté.'],
      142: ['oudart', 'On voit les fenêtres. Enfin, l’air entre les pierres.'],
      166: ['colin', 'Celle-là, c’est moi qui l’ai choisie.'],
    },
    etapes: [
      {
        ...taille(),
        but: 'Taillez une pierre, au tréteau.',
        paie: 2,
        fait: tailler,
        aide: { ...taille().aide, s: 10 },
      },
      {
        ...leve(),
        but: 'Montez les pierres, à la corde.',
        paie: 2,
        objet: 'bloc',
        fait: tirer({ type: 'bloc', n: (travail) => (travail.etage < 3 ? 2 : 3) }),
        aide: { ...leve().aide, s: 10 },
      },
      {
        nom: 'Poser',
        ic: 'pose',
        but: 'Prenez une pierre, et portez-la à sa place.',
        paie: 10,
        dessin: 'pose',
        ou: () => [43.9, GND + 0.8, 4.8],
        fait: () => {},
        aide: { ou: () => [42.0, 5.2, PI], geste: 'pose', outil: 'TROWEL', s: 10 },
      },
    ],
    aides: [
      {
        id: 'thierry',
        j: 0,
        dit: 'Thierry. Je taille droit, sauf le lundi.',
        oui: 'Quel jour est-on ?',
      },
      {
        id: 'guibert',
        j: 1,
        dit: 'Guibert. Je tire. Dites-moi quand arrêter, sinon je continue.',
        oui: 'Ho… hisse !',
      },
      {
        id: 'garin',
        j: 2,
        dit: 'Garin, maçon. J’ai deux cousins, mais je les ai laissés chez eux. Vous me remercierez.',
        oui: 'Une pierre à vous, une pierre à moi.',
      },
      {
        id: 'gaucher',
        j: 2,
        dit: 'Gaucher. Garin m’a dit de rester à la maison. J’ai compris de venir.',
        oui: 'Il ne m’a pas vu. Pas un mot.',
      },
      {
        id: 'landry',
        j: 2,
        dit: 'Landry, l’autre cousin. À la maison, il n’y avait plus personne à qui parler.',
        oui: 'Tiens, Garin ! Quelle surprise.',
      },
    ],
  }),
  // ── Les fondations ─────────────────────────────────────────────────────────
  fondations: fonder({
    id: 'ch-fond',
    n: 54,
    lot: 6,
    A: [24.5, 19.9],
    tas: [[1.9, 0.9], [1.2, 2.0]],
    tasP: [[20.2, 19.3], [19.7, 21.6]],
    date: (k) => [1163, lerp(0.72, 0.83, k)],
    pan: {
      x: 21.9,
      z0: 13,
      y: -1.9,
      murs: (B) => autour([-3.13, 3.12], B.z - 11.2),
      bas: -2.2,
      k: 0.667,
      tient: (it) => it.p.key === 'fondB' && it.p.z > 0 && abs(it.p.x - 21.9) < 1,
      degage: [22.5, 21.1, 3],
    },
    avant: () =>
      'La première pierre est posée. Depuis, trente hommes remplissent la fosse. Il reste un pan, sous vos pieds : un seau de mortier, trois pierres, et on recommence.',
    monde(recit) {
      recit.partie.prof ??= 1;
      recit.sauvegarde.atelier('puits');
      recit.sauvegarde.gens({ manoeuvres: 0 });
      recit.sauvegarde.reserve({ pierre: 0.05, bois: 0.03, chaux: 0.1 });
      recit.partie.cour = 0.1;
    },
    place(recit) {
      recit.joueur.pose(22.2, 19.4, [21.9, 14]);
      recit.qui('oudart').pose(20.7, 17.9, [22.2, 19.4]);
      recit.qui('perrin').pose(19.8, 14.1, [21.9, 14.2]);
    },
    async debut(recit) {
      await recit.dits(
        ['oudart', 'Un lit de mortier, un lit de pierres. Et on recommence jusqu’à la Toussaint.'],
        ['perrin', 'Une pierre, une place. Visez bien, maître : je n’ai pas envie de redescendre.'],
      );
    },
    aides: [
      {
        id: 'baudouin',
        j: 0,
        dit: 'Baudouin. J’ai appris une autre chanson. Je la chante faux aussi.',
        oui: 'Trois de sable, un de chaux !',
      },
      {
        id: 'herve',
        j: 2,
        dit: 'Hervé. La chapelle était petite, ça ouvre l’appétit. Vous avez plus gros ?',
        oui: 'J’en prends trois ?',
      },
      {
        id: 'ysabeau',
        j: 1,
        dit: 'Ysabeau. Un seau dans chaque main, et je n’en renverse pas une goutte. Enfin, presque.',
        oui: 'Attention, ça éclabousse !',
      },
    ],
  }),

  // ── Le bas des murs ────────────────────────────────────────────────────────
  murs: pan({
    n: 156,
    la: [['ch-murs', 0.19]],
    ref: [21.9, 16],
    B: [20.2, 18.8, 0.15],
    B2: [16.4, 19.6, 0.1],
    ouvrages: ['ch-fond', 'ch-murs'],
    date: (k) => [1164, 0.34 + k * 0.3],
    avant: () =>
      'Oudart a tracé le mur au cordeau. Chaque équipe a son morceau. Le vôtre est là : une travée, et ses deux contreforts. Tailler la pierre, la porter, la poser. Et recommencer.',
    monde(recit) {
      recit.sauvegarde.atelier('puits', 'loge', 'forge');
      finis(recit, ['ch-fond']);
      recit.sauvegarde.reserve({ pierre: 0.1, bois: 0.05, chaux: 0.15, fer: 0.2, taille: 0.1 });
    },
    place(recit, travail) {
      recit.chose('tasP').sol(18.4, 21.8, 0.2);
      recit.joueur.pose(21.2, 21.6, [21.9, 13]);
      recit.qui('renaud').pose(23.8, 20.4, [21.2, 21.6]);
      recit.qui('oudart').pose(23.0, 23.2, [21.2, 21.6]);
    },
    async debut(recit) {
      await recit.dits(
        ['renaud', 'Trois coups par pierre. Pas quatre.'],
        ['oudart', 'Il est bavard, ce matin.'],
      );
    },
    mots: {
      10: ['renaud', 'Le premier rang est droit. Les autres vont faire comme lui.'],
      25: ['oudart', 'On ne voit plus vos genoux ! Le mur avance !'],
    },
    etapes: gestes({ sol: 1 }),
    aides: [
      {
        id: 'thierry',
        j: 0,
        dit: 'Thierry. Je taille toujours droit, et toujours pas le lundi.',
        oui: 'On est mardi, au moins ?',
      },
      {
        id: 'mathilde',
        j: 2,
        dit: 'Mathilde. Je porte la pierre, et je la pose. Je ne demande pas où : c’est tracé par terre.',
        oui: 'Contre le contrefort, c’est ça ?',
      },
      {
        id: 'garin',
        j: 2,
        dit: 'Garin. Vous vous souvenez de mes cousins ? Eux, ils se souviennent de vous.',
        oui: 'Les cousins ! On remonte !',
      },
    ],
  }),

  // ── Plus haut que deux hommes ──────────────────────────────────────────────
  hauts: pan({
    n: 102,
    plus: 8,
    la: [['ch-murs', 0.45]],
    ref: [23, 16],
    B: [28.0, 19.2, 0.15],
    B2: [21.0, 22.4, 0.1],
    gauche: 1,
    ouvrages: ['ch-fond', 'ch-murs'],
    date: (k) => [1167, 0.34 + k * 0.3],
    async fait(recit) {
      const haut = recit.partie.choix.haut || 30;
      if (recit.partie.par.H !== haut) {
        await recit.jeu.rebatit({ H: haut });
      }
    },
    avant: (recit) =>
      `${toise(recit)}. Oudart l’a dit aux maçons, et les maçons l’ont dit à leurs fils. À partir d’ici, une pierre se tire avant de se porter.`,
    monde(recit) {
      recit.sauvegarde.atelier('puits', 'loge', 'forge');
      finis(recit, ['ch-fond']);
      recit.sauvegarde.reserve({ pierre: 0.1, bois: 0.15, chaux: 0.2, fer: 0.2, taille: 0.2 });
    },
    place(recit, travail) {
      recit.chose('tasP').sol(29.6, 21.6, 0.2);
      recit.joueur.pose(24.4, 23.6, [22, 14]);
      recit.qui('renaud').pose(27.0, 22.4, [24.4, 23.6]);
      recit.qui('colin').pose(22.8, 20.6, [24.4, 23.6]);
    },
    async debut(recit) {
      await recit.dits(
        ['renaud', 'La poulie est en haut, la corde est en bas. Entre les deux, il y a vos bras.'],
        ['colin', 'Et si la pierre retombe ?'],
        ['renaud', 'On évite d’être dessous.'],
      );
    },
    dits: {
      arc: [
        ['renaud', 'La fenêtre se ferme. Des pierres penchées ne tiennent pas seules : le bois d’abord.'],
      ],
      etage: [['colin', 'Vous posez à bout de bras ! On monte les planches ?']],
      decintre: [
        ['colin', 'Et si on laissait le bois ?'],
        ['renaud', 'Alors ce serait une fenêtre en bois.'],
      ],
    },
    mots: {
      8: ['colin', 'D’en haut, on voit par-dessus les maisons !'],
      18: ['renaud', 'Celle-là penche un peu. Comme moi.'],
    },
    etapes: gestes(),
    aides: [
      {
        id: 'thierry',
        j: 0,
        dit: 'Thierry. Quatre ans de murs, et pas un seul lundi. Je tiens les comptes.',
        oui: 'Demain, c’est dimanche !',
      },
      {
        id: 'guibert',
        j: 1,
        dit: 'Guibert. Dites-moi quand m’arrêter. Moi, j’oublie.',
        oui: 'Ho… hisse !',
      },
      {
        id: 'garin',
        j: 2,
        dit: 'Les cousins ont des cousins, maintenant. On monte tous, ou personne ne monte.',
        oui: 'Tout le monde aux échelles !',
      },
    ],
  }),

  // ── Les voûtes basses ──────────────────────────────────────────────────────
  basses: elever({
    n: 24,
    lot: 3,
    nb: 4,
    L: [['ch-vbas', 0.53, 0.9]],
    cherche: surCintre,
    bas: 1,
    places: [[4.9, 7.62, 8.7, -1, 0], [4.9, 7.62, 10.3, -1, 0]],
    /* l'arc qui ferme le bas-côté : d'ici, on voit les voûtes se finir */ ref: [14, 9],
    P: [13.2, 4.1, PI, 13.6],
    W: [9.0, -1.6],
    date: (k) => [1170 + floor(k * 1.99), 0.5 + ((k * 2) % 1) * 0.25],
    ouvrages: ['ch-fond', 'ch-murs', 'ch-vbas'],
    avant: () =>
      'Une voûte, c’est un arc de bois qu’on couvre de pierres, et qu’on enlève quand elles se tiennent toutes seules. Il y en a dix-huit à faire. On commence par la première.',
    monde(recit) {
      recit.sauvegarde.atelier('puits', 'loge', 'forge', 'charpente');
      finis(recit, ['ch-fond', 'ch-murs']);
      recit.sauvegarde.reserve({ pierre: 0.1, bois: 0.4, chaux: 0.25, fer: 0.3, taille: 0.3 });
    },
    etat: { strike: 0 },
    place(recit, travail) {
      interieur(recit);
      travail.tas = [2.0, 5.2];
      recit.chose('tasP').sol(...travail.tas, 0.3);
      recit.joueur.pose(7.6, 0.6, [12, 3]);
      recit.qui('renaud').pose(9.6, 3.0, [7.6, 0.6]);
      recit.qui('colin', 'colin2').pose(12.4, 0.6, [7.6, 0.6]);
    },
    async debut(recit) {
      await recit.dits(
        ['renaud', 'Des pierres minces, pour la voûte. Elles ne portent rien, elles ferment.'],
        ['colin', 'Je vous prête ma roue, maître. Je l’ai graissée ce matin.'],
      );
    },
    mots: {
      3: ['colin', 'Pas trop vite ! Elle prend goût !'],
      6: ['renaud', 'Encore deux, et elle se ferme comme une bouche.'],
    },
    etapes: [
      porteur('V', {
        but: 'Prenez une brouette de pierres de voûte, dehors.',
        range: auPied(0.95),
        aide: {
          ou: (travail) => (travail.L ? [travail.L.x - 2.3, travail.L.z - 0.4, PI / 2] : [10, 3]),
        },
      }),
      leve({ roue: 1, type: 'voussoir', qui: 'renaud' }),
      pose({ but: 'Montez poser les pierres sur le cintre.', geste: voussoyer, haut: 1 }),
    ],
    aides: [
      {
        id: 'mathilde',
        j: 0,
        dit: 'Mathilde, encore. Vos pierres ont maigri, maître. Moi aussi, d’ailleurs.',
        oui: 'Attention la marche !',
      },
      {
        id: 'aubry',
        j: 1,
        dit: 'Aubry. Je marche dans des roues. On ne va nulle part, mais on dort très bien.',
        oui: 'Et c’est reparti pour Paris !',
      },
      {
        id: 'garin',
        j: 2,
        eq: 5,
        dit: 'Garin. Je compte onze cousins. Il y en a peut-être un qui n’est pas de la famille.',
        oui: 'Montez, on comptera là-haut !',
      },
    ],
  }),

  // ── Tribunes et murs hauts ─────────────────────────────────────────────────
  tribunes: pan({
    n: 130,
    plus: 8,
    la: [['ch-trib', 1], ['ch-haut', 0.8]],
    ref: [15.6, 1],
    W: [8.4, -1.4],
    B: [17.0, 0.4, 0.1],
    B2: [20.8, -2.6, 0.1],
    gauche: 1,
    ouvrages: ['ch-fond', 'ch-murs', 'ch-vbas', 'ch-trib', 'ch-haut'],
    date: (k) => [1177, 0.46 + k * 0.22],
    avant: () =>
      'Au-dessus des voûtes basses, on élève les tribunes. Et par-dessus les tribunes, les grands murs. Il vous reste le dernier morceau, tout en haut. Après, il n’y aura plus rien au-dessus de vous.',
    monde(recit) {
      recit.sauvegarde.atelier('puits', 'loge', 'forge', 'charpente');
      finis(recit, ['ch-fond', 'ch-murs', 'ch-vbas']);
      interieur(recit);
      recit.sauvegarde.reserve({ pierre: 0.1, bois: 0.4, chaux: 0.25, fer: 0.3, taille: 0.3 });
    },
    place(recit, travail) {
      recit.chose('tasP').sol(23.4, 0.6, 0.2);
      recit.joueur.pose(15.6, -3.6, [15.6, 5]);
      recit.qui('renaud').pose(18.4, -3.2, [15.6, -3.6]);
      recit.qui('colin', 'colin2').pose(12.6, -2.6, [15.6, -3.6]);
    },
    async debut(recit) {
      await recit.dits(
        [
          'colin',
          'J’ai démonté la roue, et je l’ai remontée ici. Il me reste deux chevilles. Je ne sais pas d’où.',
        ],
        ['renaud', 'Il montera derrière vous, maître. Pas avant.'],
      );
    },
    dits: { etage: [['colin', 'Le mur vous dépasse, maître. On monte les planches avec lui.']] },
    mots: {
      8: ['colin', 'Vous êtes plus haut que les cloches de Saint-Loup !'],
      17: ['renaud', 'Là-haut, on ne parle plus. On garde son souffle.'],
      26: ['colin', 'Un corbeau s’est posé sur le mur. Il a l’air d’accord.'],
    },
    etapes: gestes({ roue: 1, qui: 'colin' }),
    aides: [
      {
        id: 'thierry',
        j: 0,
        dit: 'Thierry. J’ai un fils, maintenant. Il taille droit. Sauf le lundi.',
        oui: 'C’est de famille !',
      },
      {
        id: 'pernelle',
        j: 1,
        dit: 'Pernelle. Mon mari marche dans la roue du port. Moi, je veux la même, avec une vue.',
        oui: 'On monte, on monte !',
      },
      {
        id: 'garin',
        j: 2,
        dit: 'Garin. Les cousins demandent plus : c’est plus haut. Ils ont fait le calcul avec leurs doigts.',
        oui: 'Et on ne regarde pas en bas !',
      },
    ],
  }),

  // ── La charpente ───────────────────────────────────────────────────────────
  charpente: elever({
    n: 8,
    L: [['ch-char', 0.095, 0.235]],
    cherche: acote,
    dir: [0, 1],
    ref: [16, 8],
    filtre: (i) => /trib/.test(i.p.key) && i.p.z > 0,
    decale: () => [0, -0.75, 2.0],
    ouvrages: [...HAUT, 'ch-char'],
    P: CULEE(12.5),
    W: [22.6, 21.6],
    B: [17.6, 25.2, 0.1],
    B2: [13.4, 25.8, 0.05],
    tronc: 1,
    date: (k) => [1178, 0.82 + k * 0.17],
    async fait(recit) {
      delete recit.partie.works['ch-vout'];
    },
    avant: (recit) =>
      (recit.partie.choix.toit ? 'Renaud a démonté ses pierres mouillées sans dire un mot. ' : '') +
      'Mahaut a couché une forêt pendant l’hiver. Ses chênes arrivent un par un, ronds et pleins de mousse. Il faut qu’ils deviennent un toit.',
    monde(recit) {
      recit.sauvegarde.atelier('puits', 'loge', 'forge', 'charpente');
      finis(recit, HAUT);
      recit.sauvegarde.reserve({ pierre: 0.1, bois: 0.6, chaux: 0.2, fer: 0.3, taille: 0.2 });
    },
    place(recit, travail) {
      for (const [x, z, a] of [[19.9, 27.6, 0.08], [20.1, 28.2, 0.02], [20.0, 28.8, -0.05]]) {
        recit.chose('bille').sol(x, z, a, 0.15);
      }

      recit.joueur.pose(16.4, 28.6, [17, 14]);
      recit.qui('mahaut').pose(18.8, 26.6, [16.4, 28.6]);
      recit.qui('colin', 'colin2').pose(21.4, 24.2, [16.4, 28.6]);
    },
    async debut(recit) {
      await recit.dits(
        [
          'mahaut',
          'Un arbre, c’est rond. Une poutre, c’est carré. Entre les deux, il y a la hachette.',
        ],
        ['colin', 'Et les copeaux ?'],
        ['mahaut', 'Dans tes chaussures, tu verras. Pendant des mois.'],
      );
    },
    mots: {
      3: ['mahaut', 'Bien. Celle-là, je n’aurai pas à la refaire.'],
      6: ['colin', 'Ça sent le bois jusque chez ma mère !'],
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
          ou: (travail, i) => [travail.B2.x, travail.B2.z + 0.62, PI],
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
        id: 'foulques',
        j: 0,
        dit: 'Foulques. J’ai fait des bateaux. Un toit, c’est un bateau à l’envers, avec moins de poissons.',
        oui: 'Reculez, ça vole !',
      },
      {
        id: 'pernelle',
        j: 1,
        dit: 'Pernelle. La vue était très bien. J’y retourne quand vous voulez.',
        oui: 'En avant !',
      },
      {
        id: 'anselme',
        j: 2,
        eq: 4,
        dit: 'Anselme. C’est Mahaut qui m’a tout appris, même à me taire. Voilà, j’ai fini de parler.',
        oui: 'J’y vais.',
      },
    ],
  }),

  // ── Le plomb ───────────────────────────────────────────────────────────────
  plomb: elever({
    n: 21,
    lot: 3,
    L: [['ch-char', 0.505, 1]],
    cherche: acote,
    dir: [0, 1],
    ref: [16, 9],
    filtre: (i) => /tribLead|RoofL/.test(i.p.key) && (i.p.z > 0 || /Roof/.test(i.p.key)),
    decale: (i) => (/trib/.test(i.p.key) ? [0, -0.62, 2.0] : null),
    ouvrages: [...HAUT, 'ch-char'],
    P: CULEE(12.5),
    W: [22.6, 21.6],
    date: (k) => [1179, 0.55 + k * 0.4],
    avant: () =>
      'Le plomb est venu d’Angleterre par la rivière. Une feuille pèse autant qu’un moine. Mahaut dit qu’elles sont plus faciles à plier.',
    monde(recit) {
      recit.sauvegarde.atelier('puits', 'loge', 'forge', 'charpente');
      finis(recit, HAUT);
      recit.sauvegarde.reserve({
        pierre: 0.1,
        bois: 0.3,
        chaux: 0.2,
        fer: 0.3,
        plomb: 0.4,
        taille: 0.2,
      });
    },
    place(recit, travail) {
      travail.tas = [27.0, 25.0];
      for (let i = 0; i < 5; i++) {
        recit
          .chose('feuilleP')
          .pose(
            travail.tas[0] + 0.02 * (i % 2),
            recit.monde.habitants.ground(...travail.tas) + 0.02 + i * 0.05,
            travail.tas[1],
            0.05 * (i % 3),
          );
      }

      recit.chose('treteau').sol(travail.tas[0] + 1.5, travail.tas[1], 0.4, 0);
      recit.joueur.pose(24.0, 27.4, [24, 14]);
      recit.qui('mahaut').pose(25.2, 24.6, [24.0, 27.4]);
      recit.qui('colin', 'colin2').pose(22.6, 24.0, [24.0, 27.4]);
    },
    async debut(recit) {
      await recit.dits(
        ['mahaut', 'On commence par le bas du toit, et on remonte. Comme des écailles.'],
        ['colin', 'Et si on commence par le haut ?'],
        ['mahaut', 'Alors la pluie entre, et elle te remercie.'],
      );
    },
    mots: {
      3: ['mahaut', 'Trois clous. Le plomb bouge, au soleil. Laissez-lui de la place.'],
      5: ['colin', 'Il pleut ! Non. C’est Renaud qui se lave.'],
    },
    etapes: [
      porteur('P', {
        but: 'Chargez des feuilles de plomb dans la brouette.',
        range: (travail, i) => {
          const point = travail.L || { x: 14.2, z: 16.3 };
          const x = point.x + 1.5;
          const z = point.z + 0.4;
          return [
            x, travail.recit.monde.habitants.ground(x, z) + 0.02 + i * 0.034, z, 0.08 * (i % 3),
          ];
        },
        aide: {
          ou: (travail) =>
            travail.L ? [travail.L.x + 0.4, travail.L.z + 2.6, PI] : [14.6, 18.9, PI],
        },
      }),
      leve({ roue: 1, type: 'feuilleP', qui: 'mahaut', but: 'Levez le plomb, avec la roue.' }),
      pose({
        nom: 'Monter couvrir',
        nomG: 'Couvrir',
        ic: 'frappe',
        but: 'Montez clouer les feuilles.',
        geste: plomber,
        haut: 1,
      }),
    ],
    aides: [
      {
        id: 'herve',
        j: 0,
        dit: 'Hervé. On m’a dit que vous aviez quelque chose de lourd. J’ai couru.',
        oui: 'Ah oui. C’est lourd. C’est bien.',
      },
      {
        id: 'pernelle',
        j: 1,
        dit: 'Pernelle. Mon mari est jaloux de ma roue. Payez-moi bien, que je lui raconte.',
        oui: 'Et une, et deux !',
      },
      {
        id: 'alix',
        j: 2,
        eq: 4,
        dit: 'Alix. Je couvre des toits depuis l’âge de neuf ans. Je ne suis tombée que d’un seul. Il était petit.',
        oui: 'Je passe par l’échelle !',
      },
    ],
  }),

  // ── Les ogives ─────────────────────────────────────────────────────────────
  ogives: elever({
    n: 24,
    lot: 3,
    nb: 4,
    L: [['ch-vout', 0.33, 0.7265]],
    cherche: surCintre,
    places: (travail) => {
      const y = travail.recit.monde.plan.D.H - 1.7;
      return [
        [14.6, y, 2.6, 0, 1], [10.2, y, -2.4, 0, -1], [15.2, y + 0.3, 1.6, 0, 1],
        [9.8, y + 0.3, -1.4, 0, -1],
      ];
    },
    ref: [13, 1.5],
    W: [10.6, -2.6],
    P: (travail) => [13.2, 0.6, PI / 2, travail.recit.monde.plan.D.H + 2, 1],
    etat: { strike: 0 },
    ouvrages: [...HAUT, 'ch-char', 'ch-arcs', 'ch-vout'],
    date: (k) => [1180 + floor(k * 0.99), k < 1 ? 0.76 + k * 0.2 : 0.3],
    avant: () =>
      'Sous le toit, au sec, les cintres de Mahaut attendent. Il faut maintenant y poser la grande voûte, pierre après pierre, des deux côtés à la fois.',
    monde(recit) {
      const partie = recit.partie;
      const sauvegarde = recit.sauvegarde;
      sauvegarde.atelier('puits', 'loge', 'forge', 'charpente');
      finis(recit, [
        ...HAUT,
        'ch-char',
        ...(partie.choix.arc !== 0 || partie.faits['5arc'] ? ['ch-arcs'] : []),
      ]);
      sauvegarde.reserve({ pierre: 0.1, bois: 0.3, chaux: 0.3, fer: 0.3, plomb: 0.1, taille: 0.3 });
    },
    place(recit, travail) {
      interieur(recit);
      const monde = recit.monde;
      const point = (travail.A = { x: 2.2, z: 4.6, a: 0 });
      point.y = monde.habitants.ground(point.x, point.z);
      recit.chose('auge').pose(point.x, point.y, point.z, 0);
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
        .pose(point.x, point.y + 0.1, point.z, 0)
        .haut(0.18);
      for (const [x, z, a] of [[14.8, 2.4, 0.3], [15.5, 1.7, 1.2]]) {
        recit.chose('voussoir').pose(x, 0.13, z, a);
      }

      recit.joueur.pose(7.6, 0.6, [12, 3]);
      recit.qui('renaud').pose(9.8, 2.8, [7.6, 0.6]);
      recit.qui('oudart').pose(12.0, 2.6, [7.6, 0.6]);
      if (recit.partie.choix.colin !== 1) {
        recit.qui('colin', 'colin2').pose(12.6, -1.4, [7.6, 0.6]);
      }
    },
    async debut(recit) {
      await recit.dits(
        ['oudart', 'Un côté, puis l’autre. Si un seul côté avance, le bois se tord.'],
        ['renaud', 'Et on ne lâche rien. En bas, il y a Oudart.'],
      );
    },
    mots: {
      3: ['oudart', 'Je ne regarde pas. Dites-moi quand c’est beau.'],
      6: ['renaud', 'Elles se rejoignent presque. On pourrait se serrer la main.'],
    },
    etapes: [
      gacheur((i) => [1.2 + (i % 2) * 0.5, -0.6 - floor(i / 2) * 0.5]),
      leve({ roue: 1, type: 'mixte', but: 'Levez les pierres et le mortier, avec la roue.' }),
      pose({ but: 'Montez poser les voussoirs.', geste: voussoyer, haut: 1 }),
    ],
    aides: [
      {
        id: 'baudouin',
        j: 0,
        dit: 'Baudouin. Je chante toujours faux, mais sous une voûte, ça s’entendra mieux.',
        oui: 'Trois de sable, un de chaux !',
      },
      {
        id: 'aubry',
        j: 1,
        dit: 'Aubry. J’ai compté mes pas. Je suis allé à Rome, et je n’ai rien vu.',
        oui: 'Cette fois, Jérusalem !',
      },
      {
        id: 'garin',
        j: 2,
        eq: 5,
        dit: 'Garin. Mon plus petit cousin a trente ans. C’est lui qui montera le premier.',
        oui: 'Allez, le petit !',
      },
    ],
  }),
};
const toise = (recit) =>
  ({ 24: 'Douze toises', 30: 'Quinze toises', 36: 'Dix-huit toises' })[recit.partie.choix.haut || 30];
Object.assign(TRAVAUX, SUITE);
