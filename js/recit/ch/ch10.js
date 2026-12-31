import {
  Chandelles,
  Traceur,
  Cendre,
  Portail,
  Pouce,
  dalle,
  drap,
  grave,
  allume,
  rase,
  rafale,
  tireDrap,
  souffleCierge,
  verseCendre,
  ouvrePortail,
  auDoigt,
  YC,
} from '../dedicace.js';
import { perchee, auLoin, axeTour, HAUT, RAYON, NOTE, NOMS } from './ch9.js';
import { rayon } from './ch8.js';
import ch1 from './ch1.js';
import { GENS } from '../acteurs.js';
import { neuf } from '../etat.js';
import { touche } from '../gestes.js';
import { vitrer } from '../vitrail.js';
import { tetes } from '../imagier.js';
import { bancRond } from '../rose.js';
import { OEIL } from '../marche.js';
import { GND } from '../../world/terrain.js';
import { plante } from '../../world/trees.js';
import { clamp, damp, lerp } from '../../core/util.js';
const { PI, sin, cos, atan2, hypot, random, min, max, floor } = Math;
// Chapitre dix, le dernier. Le joueur est Colin, soixante-seize ans. L'église est finie, il ne
// reste qu'à lui donner un jour.
// Douze croix sur les murs, douze chandelles, une question d'enfant, cinq lettres dans la cendre,
// et quelqu'un pour s'en souvenir.
const CHOEUR = [
  'ch-fond', 'ch-murs', 'ch-vbas', 'ch-trib', 'ch-haut', 'ch-char', 'ch-arcs', 'ch-vout', 'ch-ver',
  'ch-sol',
];
const NEF = [
  'tr-fond',
  'tr-murs',
  'tr-haut',
  'tr-char',
  'tr-vout',
  'tr-sol',
  'tr-ver',
  ...['n1', 'n2'].flatMap((n) =>
    ['fond', 'murs', 'vbas', 'trib', 'haut', 'char', 'arcs', 'vout', 'ver', 'sol'].map(
      (k) => n + '-' + k,
    ),
  ),
];
const FACADE = ['fa-fond', 'fa-port', 'fa-rose', 'fa-tourN', 'fa-tourS', 'fa-ver', 'fa-sol'];
const TOUT = [...CHOEUR, ...NEF, ...FACADE];
const AGE = {
  jehanne: 'jehanne4',
  oudin: 'oudin2',
  perrin: 'perrin3',
  heloise: 'heloise3',
  lambert: 'lambert3',
};
const assise = (x, z, vx, vz) => {
  const angle = atan2(vx - x, vz - z);
  const sinus = sin(angle);
  const cosinus = cos(angle);
  return {
    x,
    z,
    a: angle,
    a2: (u, d = 0) => [x + cosinus * u + sinus * d, z - sinus * u + cosinus * d],
  };
};

const SC = ['croix', 'qui', 'frappe', 'lettres', 'colin', 'soir'];
const TEMPS = {
  croix: { an: 1230, f: 0.468, j: 171, h: 15.1, c: 0.12 },
  qui: { an: 1230, f: 0.468, j: 171, h: 22.7, c: 0.1 },
  frappe: { an: 1230, f: 0.471, j: 172, h: 9.2, c: 0.14 },
  lettres: { an: 1230, f: 0.471, j: 172, h: 16.02, c: 0.08 },
  colin: { an: 1236, f: 0.471, j: 172, h: 16.1, c: 0.08 },
  soir: { an: 1236, f: 0.471, j: 172, h: 20.6, c: 0.1 },
};
const fil = (action) =>
  action().catch((erreur) => {
    if (!erreur?.fin) {
      throw erreur;
    }
  });
/** Nu des murs bas, vers l'église. */
const MUR = 11.9;
/**
 * Les onze croix déjà peintes : [x, z, nx, nz]. Au midi, celles que Colin allumera ; au nord,
 * celles de Jehanne. Ameline est sous la tour, là où était sa cuisine.
 */
const onze = (w, long) => {
  const X = long ? [-40.625, -34.375, -21.875, -9.375] : [-28.125, -28.125, -21.875, -9.375];
  const N = long ? [-28.125, -21.875, -9.375] : [-21.875, -15.625, -9.375];
  return {
    perrin: [w + 0.9, 3.75, 1, 0],
    ameline: [w + 6.25, 17.85, 0, -1],
    aelis: [X[1], MUR, 0, -1],
    oudart: [X[2], MUR, 0, -1],
    thibaud: [X[3], MUR, 0, -1],
    n0: [X[0], -MUR, 0, 1],
    n1: [N[0], -MUR, 0, 1],
    n2: [N[1], -MUR, 0, 1],
    n3: [N[2], -MUR, 0, 1],
    tn: [4.55, -17.95, 0, 1],
    ts: [4.55, 17.95, 0, -1],
  };
};

/**
 * Les trois murs nus où peut venir la douzième : près de la porte, sur la première pierre, dans le
 * coin froid.
 */
const trois = (w) => [[w + 0.9, -3.75, 1, 0], [21.875, MUR, 0, -1], [21.875, -MUR, 0, 1]];
/** La cendre : deux bandes en croix, et toutes les lettres. */
const BANDES = ['ABCDEF  GHIKLM', 'NOPQRS  TVXYZ '];
/** Ce que Jehanne dit des lettres qui ne sont pas la bonne. */
const LETTRES = {
  A: 'Un A. C’est Aélis.',
  B: 'Un B. Comme banc.',
  C: 'La lune. Vous l’avez déjà.',
  D: 'Un D. Comme demain.',
  E: 'Un E. Elle est presque partout. Pas chez vous.',
  F: 'Un F. Comme froid.',
  G: 'Un G. C’est Gautier. Il signait en grand.',
  H: 'Un H. C’est Héloïse. On ne l’entend pas. Elle, si.',
  I: 'Le fil à plomb. Il viendra.',
  K: 'Un K. Personne ne sait à quoi il sert.',
  L: 'L’équerre. Elle viendra.',
  M: 'Un M. C’est Mahaut. Deux pointes, comme elle.',
  N: 'Presque la même que la première. Attendez.',
  O: 'Le puits. Il viendra.',
  P: 'Un P. C’est là que je me suis arrêtée, la première fois.',
  Q: 'Un Q. C’est un puits, avec le seau tombé à côté.',
  R: 'Un R. C’est Renaud.',
  S: 'Un S. Il ne tient pas debout.',
  T: 'Un T. C’est Thibaud.',
  V: 'Un V. C’est un compas.',
  X: 'Un X. C’est votre croix. Elle aussi, c’était une lettre.',
  Y: 'Un Y. C’est un arbre. Pas vous.',
  Z: 'Un Z. Après, on recommence.',
};

const ch = {
  gratuit: 1,
  titre: { rang: 'Chapitre dix', nom: 'La dédicace', image: 'eglise' },
  texte: (Q) =>
    ch.annee(Q) +
    ' Plus d’échafaudages, plus de grues. On entend de nouveau les oiseaux. Demain, l’évêque vient donner un jour à l’église.',
  annee: (Q) => `Juin ${1230 + ch.retard(Q)}.`,
  retard: (recit) => (recit.partie.choix.casse ? 2 : 0) + (recit.partie.faits['9refonte'] ? 1 : 0),
  ouvrages: TOUT,
  pose(recit, i) {
    const monde = recit.monde;
    const sauvegarde = recit.sauvegarde;
    const partie = recit.partie;
    const scene = (recit.scene = {});
    const w = (scene.w = monde.plan.D.xF);
    const n = SC[i];
    const t = TEMPS[n];
    const voix = partie.choix.voix ?? 0;
    const nuit = n === 'qui' || n === 'soir';
    partie.prof = 1;
    partie.rude = 0.1;
    partie.bel = 1;
    partie.grue = false;
    partie.cour = 0.1;
    partie.qui = i < 4 ? 'colin' : 'jehanne';
    for (const id of TOUT) {
      sauvegarde.ouvrage(id, 1, {
        eq: 0,
        ...(/fond$/.test(id) ? { d: 1 } : /vout|vbas/.test(id) ? { strike: 1 } : {}),
      });
    }

    partie.flags.sacre = nuit ? 0 : 2;
    partie.flags.vieille = [0, 0];
    partie.flags.maison = partie.choix.long ? 0 : 1;
    partie.flags.peint = 1;
    for (const f of ['mur', 'bouche', 'portes']) {
      delete partie.flags[f];
    }

    sauvegarde.date(t.an + ch.retard(recit), t.f);
    sauvegarde.atelier('puits', 'loge');
    sauvegarde.gens({
      tailleurs: 0,
      sculpteurs: 0,
      charpentiers: 0,
      forgerons: 0,
      verriers: 0,
      manoeuvres: 0,
    });
    sauvegarde.reserve({ pierre: 0, bois: 0, chaux: 0, fer: 0, plomb: 0, verre: 0, taille: 0 });
    recit.meteo({ cover: t.c, pluie: 0, vent: 0.2 });
    monde.jourFixe = t.j;
    recit.heure(t.h, true);
    recit.vitesseHeure = 0;
    monde.brasier = null;
    recit.pret();
    scene.ev = vitrer(recit);
    tetes(recit, { peint: 1, yeux: partie.choix.yeux ?? 1 });
    {
      const o = plante(monde.rendu, monde.trees.mat, w - 14.9, 14.7, 10.4);
      recit.suit({
        ote() {
          monde.rendu.remove(o);
        },
      });
    }

    const pers = (scene.pers = (id, x, z, v, g, o) =>
      recit.qui(id, AGE[id] || id).pose(x, z, v, g, o));
    scene.R = RAYON[voix];
    scene.f = NOTE[voix];
    {
      const [x, z] = axeTour(w);
      if (recit.jeu.son_) {
        recit.jeu.son_.notre = { f: scene.f, ou: [x, HAUT + 3, z] };
      }
    }

    {
      const point = (scene.b = assise(w - 17.6, 9.8, w - 5, 4.6));
      (partie.choix.rose === 2 || partie.choix.casse ? bancRond(recit) : recit.chose('banc')).pose(
        point.x,
        GND,
        point.z,
        point.a,
      );
    }

    // les croix, leurs bras de fer, et la dalle là où le rouge est passé
    const C = (scene.C = new Chandelles(recit));
    const O = onze(w, partie.choix.long);
    for (const id in O) {
      const q = O[id];
      const fini = !(n === 'croix' && id === 'n0');
      C.croix(id, q, [q[2], q[3]], { fini, bras: fini, allumee: i > 1 ? 1 : 0 });
    }

    if (n === 'croix') {
      C.de('n0').c.cercle(2).arcs(4).rouge(3.35);
    }

    const B = (scene.B = rayon(monde, 16.65, 1.18, 0.905));
    const D = (scene.D = dalle(recit, B[0], B[1], PI / 2));
    void D;
    scene.mot = B[0] - 1.12 - 0.46;
    scene.T3 = trois(w);
    if (i) {
      const q = scene.T3[partie.choix.croix ?? 0];
      scene.l12 = C.croix('colin', q, [q[2], q[3]]);
      scene.l12.jamais = 1;
      if (n === 'soir') {
        scene.l12.k = scene.l12.v = 1;
      }
    }

    const xc = (scene.xc = B[0] - 2.7 - 9.05);
    scene.X = [[[xc - 9.05, -4.6], [xc + 9.05, 4.6]], [[xc - 9.05, 4.6], [xc + 9.05, -4.6]]];
    if (n === 'croix') {
      const b = scene.b;
      recit.joueur.pose(...b.a2(0, 1.1), [w - 2, 2]);
      recit.joueur.inclinaison = 0.25;
      pers('oudin', ...b.a2(0.35, 2.5), b.a2(0, 1.1));
      const N = O.n0;
      pers('jehanne', N[0] - 0.55, N[1] + 0.95, [N[0], N[1]]);
      recit.chose('seauChaux').pose(N[0] - 0.25, 0, N[1] + 0.52, 1);
      C.pied('pied', N[0] + 0.52, N[1] + 0.46, { f: 2.4 });
      scene.po = new Portail(recit, { barre: 0 }).ouvre(1, 0);
      const q = (scene.bp = assise(w + 1.42, 3.75, w + 6, 3.75));
      recit.chose('banc').pose(q.x, 0, q.z, q.a);
      pers('perrin', ...q.a2(0.1, -0.03), q.a, 'assis');
      {
        const R = rayon(monde, 15.1, 1.02, 0.388, 0.673);
        const angle = atan2(w - R[0], 3 - R[1]);
        const sinus = sin(angle);
        const cosinus = cos(angle);
        scene.H = { a: angle, main: R };
        pers(
          'heloise',
          R[0] - sinus * 0.43 + cosinus * 0.14,
          R[1] - cosinus * 0.43 - sinus * 0.14,
          angle,
          'paume',
        );
        recit.personnages.heloise.salue = 0;
      }

      const L = scene.T3[1];
      recit.chose('tabouret').pose(L[0] + 1.1, 0, L[1] - 0.55, PI);
      pers('lambert', L[0] + 1.1, L[1] - 0.58, PI, 'assis');
      scene.drap = drap(recit, B[0], B[1], PI / 2);
    }

    if (n === 'qui') {
      recit.joueur.pose(w + 5.6, 1.2, [w + 1, 3.6]);
      const q = (scene.bp = assise(w + 1.42, 3.75, w + 6, 3.75));
      recit.chose('banc').pose(q.x, 0, q.z, q.a);
      pers('perrin', ...q.a2(-0.62, -0.03), q.a, 'assis');
      recit.personnages.perrin.vu = 0;
      pers('oudin', w + 6.7, -0.9, [w + 5.6, 1.2]);
      C.porteur(pers('jehanne', w + 4.9, -0.4, [w + 5.6, 1.2]));
      scene.po = new Portail(recit);
      C.porte(1);
      scene.drap = drap(recit, B[0], B[1], PI / 2);
      {
        const l = C.de('aelis');
        scene.pouce = [l.x - 0.41, 1.252, l.z];
        recit.suit(new Pouce(monde, scene.pouce, l.n));
      }
    }

    if (i === 2 || i === 3) {
      scene.A = scene.X.map((q, j) =>
        recit
          .suit(new Cendre(monde, q[0], q[1], BANDES[j], { plein: i > 2 ? 1 : 0 }))
          .lettres(i > 2 ? 14 : 0),
      );
    }

    if (i > 1) {
      scene.W = xc - 9.05;
    }

    if (i > 2) {
      scene.N = recit.suit(
        new Cendre(monde, [scene.mot, -0.1], [scene.mot, 1.9], `COLIN`, {
          w: 0.68,
          ligne: 1,
          h: 0.36,
          trait: 0.046,
          plein: i === 3 ? 1 : 0,
        }),
      );
    }

    if (i > 3) {
      grave(recit, scene.N);
    }

    if (n === 'frappe') {
      const W = scene.W;
      const dehors = [w, 1.6, 0.8];
      recit.joueur.pose(W - 2.4, -1.5, [W + 4, -2.6]);
      pers('jehanne', W + 0.1, -3.0, [W - 2.4, -1.5]);
      scene.pa = recit.chose('cendre').pose(W - 0.55, 0, -3.55, 0.6);
      scene.po = new Portail(recit);
      C.pied('seuil', scene.po.x + 2.55, -1.65, { f: 3 });
      const q = (scene.bp = assise(w - 6.1, 2.75, w, 1.0));
      recit.chose('banc').pose(q.x, GND, q.z, q.a);
      pers('perrin', ...q.a2(0.1, -0.03), q.a, 'assis');
      pers('eveque', w - 1.9, 1.02, [w + 2, 1.0], 'crosse');
      pers('oudin', w - 1.8, -1.15, [w + 2, -1]);
      pers('heloise', w - 6.6, 1.7, [w, 1]);
      pers('lambert', w - 6.0, -0.9, [w, 1]);
      scene.fo = recit.foule(
        [
          ['moine', w - 3.2, 2.1], ['moine', w - 3.4, -0.1], ['femme', w - 7.4, 3.6],
          ['bourgeois', w - 7.9, 2.7], ['enfant', w - 5.0, 1.0], ['manant', w - 6.2, 0.5],
          ['femme', w - 7.6, -0.4], ['macon', w - 9.2, 2.1], ['charpentier', w - 8.6, 0.9],
          ['enfant', w - 5.0, -1.4], ['femme', w - 8.4, 3.0],
        ].map(([r, x, z], j) => [r, x, z, [w, 0.8 + (j % 3) * 0.2]]),
        dehors,
        'f',
      );
    }

    if (n === 'lettres') {
      const W = scene.W;
      recit.joueur.pose(W - 5.6, 0.5, [W + 4, 0.2]);
      pers('jehanne', W - 0.9, -0.7, [W - 5, 0.4]);
      C.pied('t1', W + 1.0, -2.3, { f: 2.2 });
      C.pied('t2', W + 1.0, 2.3, { f: 2.2 });
      C.sol('n0', scene.mot + 0.1, -0.42, { f: 1.7 });
      C.sol('n1', scene.mot + 0.1, 2.22, { f: 1.7 });
      scene.tab = recit.chose('tabouret').pose(B[0] + 0.1, 0.012, B[1] + 1.35, 0.4);
    }

    if (i > 3) {
      const q = (scene.bp = assise(w + 1.42, 3.75, w + 6, 3.75));
      recit.chose('banc').pose(q.x, 0, q.z, q.a);
      pers('perrin', ...q.a2(0.1, -0.03), q.a, 'assis');
      scene.po = new Portail(recit, { barre: 0 }).ouvre(1, 0).ouvre(1, 1);
    }

    if (n === 'colin') {
      const b = scene.b;
      const q = b.a2(-0.2, -0.02);
      const pr = !(partie.choix.croix ?? 0);
      const point = C.de('thibaud');
      recit.joueur.pose(...b.a2(-0.2, 1.0), b.a);
      scene.oeil = [q[0], GND + 1.19, q[1]];
      pers('coline', ...b.a2(-0.16, 1.12), b.a + PI);
      recit.ui.paupieres(1, 1);
      C.porteur(
        pr
          ? pers('oudin', point.x - 1.1, point.z - 1.5, [point.x - 6, point.z - 5])
          : pers('oudin', w + 3.6, 1.7, [w - 2, 1.6]),
      );
    }

    if (n === 'soir') {
      const V = partie.choix.long ? [3, 1] : [9.8, -3.7];
      recit.joueur.pose(...V, [V[0] - 30, V[1] + (partie.choix.long ? 0.4 : 1.6)]);
      recit.joueur.inclinaison = 0.05;
      pers('coline', scene.mot + 0.1, 2.75, [scene.mot, 1.2]);
      pers('oudin', w + 3.6, 1.7, [w - 2, 1.6]);
      C.nb = 8;
      C.nuit = 10;
      monde.pose = 2.6;
    }
  },
  scenes: [
    // ── La douzième croix ────────────────────────────────────────────────────
    async (recit) => {
      const scene = recit.scene;
      const monde = recit.monde;
      const joueur = recit.joueur;
      const partie = recit.partie;
      const w = scene.w;
      const C = scene.C;
      const oudin = recit.personnages.oudin;
      const faits = partie.faits;
      await recit.attend(1.1);
      await recit.dits(
        ['oudin', 'Maître ! Vous êtes réveillé !'],
        [
          'oudin',
          'Ma mère vous attend, là-bas, près du mur. Elle dit que l’évêque n’a pas de patience, lui.',
        ],
      );
      oudin.accompagne(true);
      fil(async () => {
        await recit.quand(() => joueur.x > w + 1.5);
        recit.anime(3, (z) => {
          monde.pose = lerp(1, 1.5, z);
        });
        await recit.attend(1.8);
        recit.crie('oudin', 'Moi, je regarde toujours en l’air. Et puis je me cogne.', 3.6);
      });
      await recit.rejoint('jehanne', 'Entrez dans l’église, et trouvez Jehanne.');
      await recit.dits(
        [
          'jehanne',
          'Il faut douze croix aux murs, une par apôtre. Demain, l’évêque les bénit.',
          { montre: [C.de('n0').x, YC, C.de('n0').z] },
        ],
        ['jehanne', 'Et chaque année, au même jour, on allumera leurs douze chandelles.'],
      );
      {
        const r = await recit.choix(
          'jehanne',
          'J’en ai peint onze. La douzième est pour vous, maître.',
          ['Je ne sais pas écrire.', 'Où la voulez-vous ?'],
        );
        await recit.dit(
          'jehanne',
          r
            ? 'C’est vous qui la regarderez. Moi, j’en ai déjà onze.'
            : 'Une croix, vous savez. Vous en avez signé toute la maison.',
        );
      }

      await recit.dit('jehanne', 'Il reste trois murs nus. Demandez à ceux qui habitent dessous.');
      recit.tait();
      recit.apprend('croix');
      const perrin = recit.personnages.perrin;
      const heloise = recit.personnages.heloise;
      const lambert = recit.personnages.lambert;
      const sous = partie.choix.sous ?? 0;
      await recit.besoins(
        '10',
        [
          {
            k: 'porte',
            qui: 'perrin',
            nom: 'Parler à Perrin',
            appel: 'Par ici ! Je me lèverais bien, mais j’ai essayé hier.',
            but: 'Perrin est assis près de la grande porte.',
            async fait() {
              await recit.dits(
                [
                  'perrin',
                  'Le mur d’en face ? Il est bien. On voit entrer les gens avant qu’ils vous voient.',
                  { montre: [scene.T3[0][0], YC, scene.T3[0][1]] },
                ],
                [
                  'perrin',
                  'Mais quand la porte s’ouvre, ça souffle. Mon bonnet est déjà parti deux fois.',
                ],
              );
              recit.tait();
              await recit.attend(0.3);
              await recit.dit('perrin', 'Aidez-moi à me lever, pour voir.');
              recit.tait();
              const angle = scene.bp.a;
              const sinus = sin(angle);
              const cosinus = cos(angle);
              const X = scene.bp.a2(0.1, 1.2);
              const Y = scene.bp.a2(0.1, 1.5);
              const p0 = [perrin.x, perrin.z];
              let u = 0;
              let v = 0;
              perrin.fait('tend');
              joueur.fige([X[0], 1.5, X[1]], [perrin.x, 1.04, perrin.z], 0.8);
              const main = (g) => {
                const y = lerp(0.93, 1.02, v);
                const d = lerp(0.49, 0.6, v);
                const l = 0.155 * g;
                return {
                  g: [perrin.x + sinus * d + cosinus * l, y, perrin.z + cosinus * d - sinus * l],
                  ax: [cosinus * g * 0.35, 0.93, -sinus * g * 0.35],
                  dn: [-sinus, -0.12, -cosinus],
                };
              };

              recit.mainsScene = () => ({ d: main(1), g: main(-1) });
              await recit.attend(0.7);
              recit.but('Tirez Perrin par les mains.');
              await recit.tiens('Tirer', 'main', (dt, on) => {
                u = clamp(u + (on ? dt / 1.8 : -dt * 0.7));
                const g = u > (perrin.geste === 'hisse' ? 0.3 : 0.55) ? 'hisse' : 'tend';
                if (g !== perrin.geste) {
                  perrin.fait(g);
                  recit.jeu.son(g === 'hisse' ? 'grince' : 'bois');
                }

                v = damp(v, g === 'hisse' ? 1 : 0, 9, dt);
                return u >= 1;
              });
              recit.but(null);
              perrin.fait('repos');
              recit.mainsScene = null;
              await recit.anime(0.8, (z) => {
                perrin.p.x = p0[0] + sinus * 0.24 * z;
                perrin.p.z = p0[1] + cosinus * 0.24 * z;
                joueur.fixe.p = [lerp(X[0], Y[0], z), lerp(1.5, 1.6, z), lerp(X[1], Y[1], z)];
                joueur.fixe.v = [perrin.x, lerp(1.04, 1.42, z), perrin.z];
              });
              await recit.attend(0.9);
              await recit.dit('perrin', 'Voilà. … On était mieux assis.', { libre: 1 });
              recit.tait();
              await recit.toc('Le rasseoir', 'main');
              perrin.fait('hisse');
              await recit.anime(0.7, (z) => {
                perrin.p.x = p0[0] + sinus * 0.24 * (1 - z);
                perrin.p.z = p0[1] + cosinus * 0.24 * (1 - z);
                joueur.fixe.v = [perrin.x, lerp(1.42, 1.04, z), perrin.z];
              });
              perrin.fait('assis');
              recit.jeu.son('bois');
              await recit.attend(0.6);
              joueur.defige(...scene.bp.a2(0.5, 1.7));
              recit.garde();
            },
          },
          {
            k: 'froid',
            qui: 'heloise',
            nom: 'Parler à Héloïse',
            appel: 'Qui passe devant mon bleu ?',
            but: 'Héloïse se tient dans la lumière de la rose.',
            async fait() {
              heloise.salue = 1;
              await recit.dits(
                [
                  'heloise',
                  'C’est vous, Colin ? Je ne vois plus que les couleurs. Ça tombe bien, c’est mon métier.',
                ],
                [
                  'heloise',
                  'Alors je suis la rose. Toute la journée, elle traverse l’église. Moi aussi.',
                ],
              );
              recit.tait();
              heloise.salue = 0;
              heloise.vu = 0;
              const { a: angle, main: R } = scene.H;
              const sinus = sin(angle);
              const cosinus = cos(angle);
              joueur.fige(
                [R[0] + sinus * 0.6 + cosinus * 0.1, 1.58, R[1] + cosinus * 0.6 - sinus * 0.1],
                [R[0] - sinus * 0.1 + cosinus * 0.06, 1.0, R[1] - cosinus * 0.1 - sinus * 0.06],
                1.1,
              );
              await recit.attend(1.2);
              const r = await recit.choix('heloise', 'Dites-moi ce que j’ai dans la main.', [
                'Du rouge.', 'Du bleu.',
              ]);
              await recit.dit(
                'heloise',
                r
                  ? 'Non. Il fait chaud. C’est du rouge. … Vous vieillissez, Colin.'
                  : 'Je sais. Il chauffe. Je voulais voir si vous, vous le voyiez encore.',
              );
              heloise.vu = 1;
              heloise.salue = 1;
              joueur.defige(R[0] + sinus * 1.0, R[1] + cosinus * 1.0);
              await recit.dit(
                'heloise',
                'Mettez-la au fond, à gauche. Le soleil n’y va jamais. Une flamme, là, on la verrait de partout.',
                { montre: [12, 3, -9] },
              );
              recit.tait();
            },
          },
          {
            k: 'pierre',
            qui: 'lambert',
            nom: 'Parler à Lambert',
            appel: 'Au fond, à droite ! Je garde votre pierre !',
            but: 'Lambert est assis au bout du chœur, à droite.',
            async fait() {
              await recit.dit(
                'lambert',
                'Vous savez ce qu’il y a là-dessous ? Votre première pierre.',
                { montre: [scene.T3[1][0], 0.1, scene.T3[1][1]] },
              );
              await recit.dit(
                'lambert',
                [
                  'Avec une pièce neuve. Elle a soixante-six ans. Elle n’a rien acheté.',
                  'Avec tous les noms. Et une croix. La vôtre. La première que vous ayez faite.',
                  'Il n’y a rien avec. La pierre suffisait.',
                ][sous],
              );
              await recit.dit(
                'lambert',
                'Pas de vent, pas de froid. C’est un bon mur. Sage. Vous n’aimerez pas.',
              );
              recit.tait();
            },
          },
        ],
        { txt: 'Trois murs sont encore nus. Demandez autour.' },
      );
      // le choix, puis le tracé
      oudin.accompagne(true);
      await Promise.race([recit.quand(() => oudin.dist() < 3.4), recit.attend(7)]);
      const croix = (partie.choix.croix = await recit.choix(
        'oudin',
        'J’ai le clou, la corde et le rouge. On la met où, la douzième ?',
        [
          'Près de la porte. On voit entrer les gens.', 'Sur la première pierre.',
          'Dans le coin où il fait froid.',
        ],
      ));
      await recit.dit(
        'oudin',
        [
          'Avec le vent ? … Bon. C’est vous qui choisissez.',
          'Dessus ? Alors il ne faut pas la rater.', 'Il va falloir que je mette mon bonnet.',
        ][croix],
      );
      recit.tait();
      const q = scene.T3[croix];
      const n = [q[2], q[3]];
      await recit.ellipse(null, async () => {
        const l = (scene.l12 = C.croix('colin', q, n, { fini: 0, bras: 0 }));
        l.jamais = 1;
        if (croix) {
          C.pied('trace', q[0] - n[1] * 0.8 + n[0] * 0.6, q[1] + n[0] * 0.8 + n[1] * 0.6, {
            f: 1.7,
          });
        }

        for (const id of ['heloise', 'lambert', 'perrin']) {
          recit.personnages[id].halte();
        }

        joueur.pose(q[0] + n[0] * 1.9, q[1] + n[1] * 1.9, [q[0], q[1]]);
        oudin.suis = 0;
        oudin.la = false;
        oudin.halte();
        oudin.pose(q[0] + n[0] * 0.62 - n[1] * 0.86, q[1] + n[1] * 0.62 + n[0] * 0.86, [
          q[0], q[1],
        ]);
      });
      monde.pose = 1.35;
      await recit.attend(0.5);
      const traceur = new Traceur(recit, scene.l12);
      await recit.attend(1.1);
      {
        const r = await recit.choix(
          'oudin',
          'Voilà le clou, au milieu. Et si vous vous trompez ?',
          ['Corde tendue, on ne peut pas se tromper.', 'Alors on recommencera.'],
        );
        recit.tait();
        await traceur.cercle('Tournez autour du clou, la corde tendue.');
        await recit.attend(0.5);
        await recit.dit(
          'oudin',
          r
            ? 'Il est rond ! Ma mère dit : tant que la corde est tendue, on ne peut pas se tromper.'
            : 'Il est rond ! Ma mère dit ça aussi, pour la corde. Avec la même voix que vous.',
          { libre: 1 },
        );
        await recit.choix('oudin', 'C’est de vous ?', [
          'Non. C’est d’Oudart.', 'C’était d’Oudart, ça.',
        ]);
      }

      await recit.attend(1.0);
      await recit.dit('oudin', 'C’est qui, Oudart ?', { libre: 1 });
      recit.tait();
      await recit.attend(1.5);
      await traceur.arcs('Quatre fois le clou, quatre traits de corde.');
      await recit.attend(0.3);
      await traceur.rouge('Le rouge, maintenant. Un bras après l’autre.');
      recit.jeu.son('accord');
      await recit.attend(1.2);
      traceur.fin();
      await recit.rejoint('oudin', 'Oudin attend toujours sa réponse.', 'Lui répondre');
      await recit.choix('oudin', 'Alors ? C’est qui, Oudart ?', [
        'Viens cette nuit. Je te montrerai.', 'Cette nuit. Apporte un cierge.',
      ]);
      await recit.dit('oudin', 'La nuit ? Mais on n’y voit rien !');
      recit.tait();
      await recit.attend(0.9);
      void faits;
    },
    // ── Pour qui ? ───────────────────────────────────────────────────────────
    {
      avant:
        'La nuit tombe. Dehors, sous une tente, les chanoines veillent près des reliques. Dedans, il n’y a personne. Ou presque.',
      async joue(recit) {
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        const partie = recit.partie;
        const w = scene.w;
        const C = scene.C;
        const oudin = recit.personnages.oudin;
        const j = recit.personnages.jehanne;
        const perrin = recit.personnages.perrin;
        const D = (partie.choix.dit = []);
        const long = partie.choix.long;
        // Jehanne fait l'autre côté, une flamme à la main, sans prendre d'avance
        let faits = 0;
        let parti = 0;
        let stop = 0;
        const nord = () => {
          faits++;
        };

        const _ = fil(async () => {
          const liste = ['n0', 'n1', 'n2', 'n3', 'ts', 'tn'];
          await recit.quand(() => parti);
          for (let i = 0; i < liste.length; i++) {
            const l = C.de(liste[i]);
            await recit.quand(() => stop || faits >= min(i, 5));
            if (stop) {
              return;
            }

            await j.va(l.x + l.n[0] * 0.95, l.z + l.n[1] * 0.95, {
              a: [l.x, l.z],
              porte: 'CANDLE',
            });
            if (stop) {
              return;
            }

            await recit.attend(0.9);
            C.allume(l);
            await recit.attend(0.9);
          }
        });
        /** Une chandelle : on s'approche, Oudin demande pour qui, on répond, on allume. */
        const pour = async (i, id, txt, q, L, dit) => {
          const l = C.de(id);
          const [a, b] = l.n;
          const X = l.x + a * 1.7;
          const Z = l.z + b * 1.7;
          const L0 = [l.x + a * 0.92 - b * 1.12, l.z + b * 0.92 - a * 1.12];
          oudin.suis = 0;
          const P0 = oudin.va(...L0, { vite: 1, a: [l.x + a * 2, l.z + b * 2] });
          recit.but(txt, [l.p[0], l.p[1] + 0.26, l.p[2]]);
          await recit.quand(() => hypot(joueur.x - X, joueur.z - Z) < 1.5);
          recit.but(null);
          await Promise.race([P0, recit.attend(7)]);
          const r = (D[i] = await recit.choix('oudin', q, L));
          await dit?.(r, l);
          recit.tait();
          await recit.agit([l.x, l.y - 0.1, l.z], 'Allumer', null, { ic: 'feu', r: 2.6 });
          await allume(recit, C, l);
          return r;
        };

        await recit.attend(1);
        await recit.dits(
          ['jehanne', 'Vous, ce mur-là. Moi, l’autre. Et on ne court pas avec une flamme.'],
          ['oudin', 'Il fait noir. Vous deviez me montrer quelqu’un.'],
        );
        recit.tait();
        parti = 1;
        oudin.accompagne(true);
        // Perrin, qui n'est pas mort
        {
          const r = await pour(
            0,
            'perrin',
            'Commencez par la chandelle de la porte.',
            'Elle est pour qui, celle-là ?',
            ['Pour Perrin. Il a creusé là-dessous.', 'Pour Perrin. Il dort beaucoup.'],
            async () => {
              await recit.dit('perrin', 'Je ne suis pas mort. Je suis assis.');
            },
          );
          perrin.vu = 1;
          await recit.dit(
            'perrin',
            r
              ? 'Et je ne dors pas. Je surveille.'
              : 'J’ai creusé tout ça. Personne ne le voit. C’est bon signe.',
          );
          recit.tait();
          nord();
        }

        // Ameline, dans sa cuisine
        {
          await pour(
            1,
            'ameline',
            'Une autre attend sous la tour, à droite.',
            'Et celle-là ?',
            [
              'Pour ma mère. Elle vidait un seau.',
              long
                ? 'Pour ma mère. On est dans sa cuisine.'
                : 'Pour ma mère. Sa maison est juste dehors.',
            ],
            async (r) => {
              await recit.dit(
                'oudin',
                r
                  ? long
                    ? 'Ici ? … Et le feu, il était où ?'
                    : 'La maison basse ? J’y habite, maître. Elle fuit.'
                  : 'Un seau ? C’est la marque de ma mère, ça.',
              );
            },
          );
          if (D[1] && long) {
            await recit.dit('oudin', 'Ah. Là.');
          }

          recit.tait();
          nord();
        }

        // Aélis, dans le joint
        await pour(
          2,
          'aelis',
          'Suivez le mur jusqu’à la suivante.',
          'Et ici ?',
          ['Pour Aélis. Regarde bien le joint.', 'Pour Aélis. Elle laissait dormir la chaux.'],
          async (r, l) => {
            if (r) {
              await recit.dit('oudin', 'Un mois entier ? Ma mère ne me laisse pas une heure.');
              return;
            }

            const pouce = scene.pouce;
            recit.tait();
            await recit.agit(
              [pouce[0], pouce[1], pouce[2]],
              'Regarder',
              'Approchez la flamme du mur.',
              {
                ic: 'oeil',
                r: 1.3,
              },
            );
            const fin = await rase(recit, C, pouce, l.n);
            await recit.attend(0.9);
            await recit.dit('oudin', 'Un pouce ! … Il est plus petit que le mien.', { libre: 1 });
            recit.tait();
            await fin();
          },
        );
        nord();
        // Oudart, qui comptait
        await pour(
          3,
          'oudart',
          'Continuez. La suivante est un peu plus loin.',
          'Et là, c’est lui ? C’est Oudart ?',
          ['Oui. Il tenait la corde.', 'Oui. Il comptait les assises.'],
          async (r, point) => {
            if (!r) {
              await recit.dit(
                'oudin',
                'Corde tendue, on ne se trompe pas. Ma mère le dit en dormant.',
              );
              return;
            }

            let h = 0;
            joueur.fige([point.x + 1.3, OEIL, point.z - 2.1], [point.x + 2.0, 1.3, point.z], 0.9);
            const f = recit.chaque((dt) => {
              h = min(1, h + dt / 5);
              if (joueur.fixe) {
                joueur.fixe.v = [point.x + 2.0, lerp(1.3, 5.2, h), point.z];
              }
            });
            await recit.attend(1.2);
            await recit.dit(
              'oudin',
              'Trente-huit, trente-neuf, quarante… … Attendez. Je recommence.',
              {
                libre: 1,
              },
            );
            f();
            recit.tait();
            joueur.defige(point.x + 0.3, point.z - 1.9);
          },
        );
        // Thibaud : la porte, et le feu qu'on emprunte
        nord();
        {
          const l = C.de('thibaud');
          recit.but('Il en reste une, de ce côté.', [l.p[0], l.p[1] + 0.26, l.p[2]]);
          await recit.quand(() => joueur.x > C.de('oudart').x + 5.4);
          recit.but(null);
          await rafale(recit, C);
          await recit.attend(0.4);
          await recit.dit(
            'oudin',
            'La porte ! … Ce sont les chanoines. Ils viennent voir si on dort.',
          );
          recit.tait();
          const point = C.de('oudart');
          await recit.agit(
            [point.x, point.y - 0.1, point.z],
            'Reprendre du feu',
            'Reprenez du feu à la chandelle d’Oudart.',
            { ic: 'feu', r: 2.6 },
          );
          await allume(recit, C, point, { prend: 1 });
          await recit.dit('oudin', 'C’est gentil de sa part.');
          recit.tait();
        }

        await pour(
          4,
          'thibaud',
          'Allumez la dernière, de ce côté.',
          'Et le dernier ?',
          [
            'Thibaud. Il comptait les heures en chandelles.',
            'Thibaud. Il a appris à lire à ta mère.',
          ],
          async (r) => {
            await recit.dit(
              'oudin',
              r
                ? 'C’est à cause de lui qu’elle me reprend tout le temps ?'
                : 'Et là, il est quelle heure ?',
            );
          },
        );
        if (!D[4]) {
          await recit.dit('oudin', 'Cinq chandelles. … Il est tard.');
        }

        recit.tait();
        nord();
        // la dalle
        const B = scene.B;
        await recit.agit(
          [B[0] - 1.1, 0.1, B[1]],
          'Ôter le drap',
          'Venez au milieu. Il y a un drap par terre.',
          { ic: 'main', r: 2.2 },
        );
        oudin.suis = 0;
        fil(() => oudin.va(B[0] + 0.3, B[1] - 1.5, { a: [B[0] - 1.6, B[1]] }));
        await tireDrap(recit, scene.drap, 'Tirez le drap vers vous.');
        await recit.attend(1.4);
        await recit.choix('oudin', '« Il disait : demain. » … Il n’y a pas son nom.', [
          'On l’appelait maître.', 'Personne n’a pensé à demander.',
        ]);
        await recit.choix('oudin', 'Et lui, il n’a pas de chandelle ?', [
          'Lui, il a la lumière rouge. Elle passe ici.', 'Lui, il a le soleil.',
        ]);
        await recit.dit('oudin', 'Je ne l’ai jamais vue, moi.', { libre: 1 });
        recit.tait();
        joueur.defige(B[0] - 1.75, B[1]);
        stop = 1;
        for (const id of ['n0', 'n1', 'n2', 'n3', 'ts', 'tn']) {
          C.allume(C.de(id));
        }

        {
          const X = B[0] + 5.6;
          const Z = B[1] - 2.2;
          if (j.dist() > 9) {
            j.la = false;
            j.halte();
            j.pose(X, Z, [B[0], B[1]]);
            C.porteur(j);
          } else {
            j.va(X, Z, { a: [B[0], B[1]], porte: 'CANDLE' });
          }
        }

        await recit.dit('jehanne', 'Tu regardes toujours en l’air.', { loin: 1 });
        recit.tait();
        const V = long ? [3, 1, 0.8] : [9.8, -3.7, 3];
        fil(() => j.va(V[0] + 1.5, V[1] - 1.9, { a: [V[0], V[1]], porte: 'CANDLE' }));
        await recit.attend(1.0);
        await recit.dit(
          'oudin',
          'Ma femme attend un petit pour la Saint-Michel. On cherche un nom.',
        );
        await recit.choix('oudin', 'Et vous, le vôtre, vous l’écrivez comment ?', [
          'Je ne l’écris pas.', 'Avec une croix.',
        ]);
        await recit.dit('oudin', 'Moi non plus. Mais moi, j’ai le temps.');
        recit.tait();
        await recit.attend(0.6);
        await recit.dit('oudin', 'Il en reste une. La vôtre.', {
          montre: [scene.l12.x, scene.l12.y, scene.l12.z],
        });
        await recit.choix('oudin', 'On l’allume ?', ['Pas encore.', 'Elle peut attendre.']);
        await recit.dit('oudin', '… Oui. Bien sûr. Elle peut attendre.');
        recit.tait();
        // onze flammes, vues de la croisée
        oudin.va(V[0] + 2.2, V[1] + 1.4, { a: [V[0], V[1]] });
        recit.crie('jehanne', 'Onze ! Venez les voir d’ici.', 4);
        await recit.pres(V[0], V[1], 1.5, 'Rejoignez Jehanne, plus loin.');
        recit.but(null);
        joueur.fige([V[0], 1.62, V[1]], [V[0] - 30, 2.6, V[1] + 30 * Math.tan(V[2] / 57.3)], 1.6);
        await recit.attend(1.8);
        await recit.dit('jehanne', 'Soufflez votre cierge, maître. Pour voir.', { libre: 1 });
        recit.tait();
        C.porteur(j, false);
        await souffleCierge(recit, C, 'Soufflez votre cierge.');
        C.nb = 8;
        recit.anime(6.5, (z) => {
          C.nuit = 1 + 9 * z * z;
          monde.pose = lerp(1, 2.6, z);
        });
        recit.jeu.son('chant');
        await recit.attend(6);
        await recit.dit('oudin', 'On dirait qu’ils sont tous là.', { libre: 1 });
        recit.tait();
        await recit.attend(1.2);
        recit.crie('perrin', 'Moi, j’y suis vraiment !', 4);
        await recit.attend(5);
      },
    },
    // ── On frappe ────────────────────────────────────────────────────────────
    {
      avant:
        'Au matin, toute la ville attend dehors. Dedans, on a balayé le dallage. Il ne manque que la cendre.',
      async joue(recit) {
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        const partie = recit.partie;
        const w = scene.w;
        const W = scene.W;
        const po = scene.po;
        const j = recit.personnages.jehanne;
        const eveque = recit.personnages.eveque;
        const oudin = recit.personnages.oudin;
        const C = scene.C;
        const [A, B] = scene.A;
        monde.pose = 1.35;
        await recit.attend(1.1);
        await recit.dits(
          ['jehanne', 'Deux bandes de cendre, d’un coin à l’autre. L’évêque écrira dedans.'],
          [
            'jehanne',
            'Comme la chaux du premier jour : on marche, et on laisse tomber. Vous me l’avez assez raconté.',
          ],
        );
        recit.tait();
        await recit.prend(scene.pa, 'Prendre le panier', 'Prenez le panier de cendre.');
        fil(() => j.va(W - 2.6, 0.3, { a: [W + 8, 0] }));
        await verseCendre(recit, A, 'Versez la cendre en marchant.');
        await verseCendre(recit, B, 'Revenez par l’autre coin.', { rev: 1 });
        joueur.regarde(scene.xc - 2, 0, 0, 1.6, 2);
        await recit.attend(2.0);
        await recit.rejoint('jehanne', 'Rendez le panier à Jehanne.', 'Rendre le panier');
        recit.jette(scene.pa);
        recit.jeu.son('prend');
        j.halte();
        j.outil = 'BASKET';
        j.prend();
        await recit.dits(
          [
            'jehanne',
            'Maintenant, tout le monde sort. Il faut quelqu’un dedans, pour répondre quand on frappe.',
          ],
          ['jehanne', 'C’est au plus vieux de le faire. Perrin a dit qu’il entendait mal.'],
          [
            'jehanne',
            'Trois coups. N’ouvrez pas tout de suite, maître. Demandez d’abord qui c’est.',
          ],
        );
        recit.tait();
        fil(async () => {
          await j.va(w + 2.2, 14.6, { vite: 1, porte: 'BASKET' });
          recit.jeu.son('grince');
          recit.oublie('jehanne');
          await recit.attend(0.6);
          recit.jeu.son('choc');
          scene.pers('jehanne', w - 2.9, 0.55, [w, 1]).vise = [w, 1.6, 0.8];
          scene.dehors = 1;
        });
        // trois coups
        recit.jeu.son('silence');
        const ici = [po.x + 0.3, 1.3, 0];
        recit.but('Allez attendre derrière la grande porte.', ici);
        await recit.quand(() => joueur.x < w + 12.5 && scene.dehors);
        po.heurt(0.9);
        recit.but('Un coup.', ici);
        await Promise.all([recit.attend(2.2), recit.quand(() => joueur.x < w + 4.4)]);
        po.heurt(1);
        recit.but('Deux.', ici);
        await Promise.all([
          recit.attend(1.6),
          recit.quand(() => hypot(joueur.x - w - 1.6, joueur.z) < 1.6),
        ]);
        joueur.fige([po.x + 2.1, 1.62, -0.05], [po.x, 1.52, -0.05], 1.0);
        await recit.attend(1.2);
        po.heurt(1.3);
        recit.but('Trois.');
        await recit.attend(1.5);
        recit.but(null);
        const entrez = (partie.choix.entrez = await recit.choix('eveque', 'Ouvrez cette porte !', [
          'Qui est là ?', 'Entrez, entrez ! C’est ouvert !',
        ]));
        recit.tait();
        if (entrez) {
          await recit.attend(0.7);
          po.heurt(0.5);
          await recit.attend(1.3);
          await recit.dit('jehanne', 'Maître… C’est fermé. Et il faut d’abord demander.', {
            libre: 1,
          });
          recit.tait();
          await recit.toc('Qui est là ?', 'parle');
        }

        await recit.attend(0.5);
        await recit.dits(
          ['eveque', 'Le roi de gloire !', { libre: 1 }],
          ['perrin', 'Qui ça ?', { libre: 1 }],
          ['oudin', 'Et nous, maître !', { libre: 1 }],
        );
        recit.tait();
        await ouvrePortail(recit, po, {
          barre: 'Ouvrez-leur. La barre d’abord.',
          tire: 'Tirez le battant vers vous.',
        });
        joueur.releve();
        recit.jeu.son('chant');
        fil(() => recit.anime(2.4, (z) => po.ouvre(z * z * (3 - 2 * z), 1)));
        recit.jeu.son('grince');
        await recit.attend(0.6);
        const e0 = eveque.va(w + 0.75, 1.0, { a: [w + 3, 0.2], porte: 'CROZIER' });
        await Promise.race([e0, recit.attend(5)]);
        eveque.geste = 'crosse';
        eveque.prend();
        {
          const c = await recit.choix('eveque', 'Vous avez mis le temps.', [
            'Soixante-sept ans.', 'Elle est lourde.',
          ]);
          await recit.dit('eveque', c ? 'Elle restera ouverte, maintenant.' : 'Alors finissons.', {
            libre: 1,
          });
        }

        recit.tait();
        // l'alphabet
        const { e, n } = A;
        const au = (s, d) => [A.A[0] + e[0] * s + n[0] * d, A.A[1] + e[1] * s + n[1] * d];
        const jehanne = recit.personnages.jehanne;
        const EV = (s) => {
          const q = au(s - 0.4, -0.68);
          eveque.p.x = q[0];
          eveque.p.z = q[1];
          eveque.a1 = atan2(e[0] * 0.4 + n[0] * 0.68, e[1] * 0.4 + n[1] * 0.68);
        };

        await recit.ellipse(null, async () => {
          const pl = (P, s, d, v = [1.4, 0]) => {
            P.la = false;
            P.halte();
            P.pose(...au(s, d), au(...v));
            P.vise = null;
            return P;
          };

          joueur.defige(...au(-1.5, 0.28));
          pl(eveque, 0.3, -0.68);
          eveque.geste = 'ecrit';
          eveque.prend();
          EV(0.7);
          eveque.p.a = eveque.a1;
          eveque.salue = 0;
          eveque.vu = 0;
          eveque.allure = 0;
          pl(jehanne, 0.1, 1.35, [1.0, -0.2]);
          pl(oudin, 1.5, 1.65);
          [
            [1.7, -2.1], [3.7, 1.8], [2.6, 3.2], [4.9, 2.9], [5.6, 2.0], [6.4, 2.8], [4.8, -2.6],
            [6.2, -2.4], [3.4, -3.2], [7.2, 2.2], [7.4, -2.7],
          ].forEach((q, i) => pl(scene.fo[i], ...q, [2.4, 0]));
          pl(recit.personnages.heloise, 8.2, 2.6, [2, 0]);
          pl(recit.personnages.lambert, 8.6, -2.4, [2, 0]);
          for (const q of [0, 1]) {
            C.porteur(scene.fo[q]);
            scene.fo[q].feu.e = 2.4;
            scene.fo[q].vu = 0;
          }
        });
        joueur.fige(
          [au(-1.5, 0.28)[0], 1.62, au(-1.5, 0.28)[1]],
          [au(1.5, 0.1)[0], 0.25, au(1.5, 0.1)[1]],
          0.01,
        );
        let s = 0;
        let but = 0;
        const pas = A.pas;
        recit.chaque((dt) => {
          const d = max(0, min(but - s, dt * 0.62));
          const v = d > 1e-4 ? d / dt : 0;
          s += d;
          eveque.allure = v / 0.548;
          EV(max(0.7, s));
          A.lettres(s / pas);
          if (v && (scene.br = (scene.br || 0) - dt) < 0) {
            scene.br = 0.42;
            recit.jeu.son('raclage');
          }
        });
        const lettre = async (i) => {
          but = pas * i;
          const v = au(pas * (i - 0.4), 0.05);
          joueur.fige(
            [au(-1.5 + (i - 1) * 0.55, 0.28)[0], 1.62, au(-1.5 + (i - 1) * 0.55, 0.28)[1]],
            [v[0], 0.22, v[1]],
            2.2,
          );
          await recit.quand(() => s >= but - 0.01);
        };

        await recit.attend(0.8);
        await lettre(1);
        await recit.dits(
          ['oudin', 'C’est quoi, celle-là ?', { libre: 1 }],
          ['jehanne', 'Un A. Comme Aélis.', { libre: 1 }],
        );
        recit.tait();
        await lettre(2);
        await recit.dits(
          ['oudin', 'Et celle-là ?', { libre: 1 }],
          ['jehanne', 'Un B. Comme banc.', { libre: 1 }],
        );
        recit.tait();
        await lettre(3);
        {
          const c = (partie.choix.lune10 = await recit.choix('oudin', 'Et celle-là, maître ?', [
            'Je ne sais pas.', 'Une lune. Une jeune.',
          ]));
          but = pas * 14;
          joueur.fige(
            [au(-0.4, 0.28)[0], 1.62, au(-0.4, 0.28)[1]],
            [jehanne.x, 1.45, jehanne.z],
            1.1,
          );
          jehanne.vu = 1;
          jehanne.salue = 1;
          await recit.dit(
            'jehanne',
            c
              ? 'C’est ce que je me suis dit, moi aussi. La première fois.'
              : 'Moi, je sais. Mais je ne dis rien.',
            { libre: 1 },
          );
        }

        recit.apprend('cendre');
        await recit.dit('jehanne', 'Revenez ce soir, maître. Il n’y aura plus personne.', {
          libre: 1,
        });
        recit.tait();
        await recit.attend(2.5);
      },
    },
    // ── Cinq lettres ─────────────────────────────────────────────────────────
    {
      avant:
        'Le soir, on mange dehors, tous ensemble. La grande porte est restée ouverte. Dans l’église, il n’y a que la lumière.',
      async joue(recit) {
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        const partie = recit.partie;
        const C = scene.C;
        const w = scene.w;
        const W = scene.W;
        const j = recit.personnages.jehanne;
        const B = scene.B;
        const dit = async (...L) => {
          await recit.dits(...L);
          recit.tait();
        };

        monde.pose = 1.4;
        await recit.attend(1.1);
        await recit.rejoint('jehanne', 'Jehanne vous attend devant les lettres.');
        await dit(
          ['jehanne', 'Elles y sont toutes. Vingt-trois. Avec ça, on écrit tous les noms.'],
          ['jehanne', 'Même ceux qu’on a perdus.'],
        );
        {
          const r = await recit.choix('jehanne', 'Même le vôtre, maître.', [
            'Moi, j’ai une croix.', 'Il est où, le mien ?',
          ]);
          await dit(
            [
              'jehanne',
              r
                ? 'En morceaux. Il y en a cinq. Vous les trouverez bien.'
                : 'Une belle. Mais il y a cinq lettres, dessous.',
            ],
            [
              'jehanne',
              partie.choix.lune10
                ? 'La première, vous l’avez dite ce matin. Une lune. Une jeune.'
                : 'La première, c’est une lune. Une jeune.',
            ],
          );
        }

        // chercher les cinq lettres dans la cendre
        const liste = [];
        for (const A of scene.A) {
          [...A.mot].forEach((c, i) => {
            if (c === ' ') {
              return;
            }

            const [x, z] = A.lettre(i);
            liste.push({ A, i, c, ou: [x, 0.12, z], cle: c, nom: 'Celle-ci', ic: 'oeil', r: 0.75 });
          });
        }

        const mot = `COLIN`;
        const D = [
          'Cherchez une lune, toute jeune.', 'La suivante est ronde, comme la bouche d’un puits.',
          'La troisième est une équerre.', 'La quatrième se tient droite. C’est un fil à plomb.',
          'La dernière : deux piliers, et un étai en travers.',
        ];
        const vise = recit.chaque(() => {
          const v = recit.visee;
          const q = v && liste.find((element) => element.ou === v.ou);
          for (const A of scene.A) {
            A.vise(q && q.A === A ? q.i : -1);
          }
        });
        let compte = 0;
        scene.dit = 0;
        for (let i = 0; i < 5; i++) {
          for (recit.bonRang = null; ;) {
            recit.bonne = liste.find((element) => element.c === mot[i]);
            const c = await recit.un(liste, D[i], null);
            if (c === mot[i]) {
              const { ou, A } = recit.bonne;
              const d = A.h * 0.5 + 0.3;
              const x = ou[0] + A.n[0] * d;
              const z = ou[2] + A.n[1] * d;
              recit.but(null);
              recit.jeu.son('pose');
              C.sol('l' + i, x, z, { f: 1.5 });
              await recit.attend(0.5);
              recit.jeu.son('accord');
              compte++;
              await recit.attend(0.7);
              if (i < 4) {
                recit.crie(
                  'jehanne',
                  [
                    'Oui. En voilà une.', 'Oui. Comme la rose, aussi.',
                    'Celle-là, vous l’avez tenue toute votre vie.', 'Oui. Plus qu’une.',
                  ][i],
                  3.4,
                );
              }

              break;
            }

            recit.jeu.son('page');
            recit.crie(
              'jehanne',
              c === mot[i - 1] || (compte && mot.slice(0, i).includes(c))
                ? 'Celle-là, vous l’avez déjà.'
                : LETTRES[c],
              4.2,
            );
            await recit.attend(0.6);
          }
        }

        vise();
        recit.bonne = null;
        for (const A of scene.A) {
          A.vise(-1);
        }

        {
          const p = j.va(scene.mot - 1.0, -1.0, { a: [scene.mot, 0.9], vite: 1 });
          await recit.attend(1.2);
          await recit.dit('jehanne', 'Cinq. Maintenant, venez. J’en ai gardé un peu, là-bas.', {
            libre: 1,
          });
          recit.tait();
          void p;
        }

        // l'écrire
        const N = scene.N;
        const h0 = recit.horloge;
        recit.anime(12, (z) => recit.heure(lerp(h0, 16.37, z), true), false);
        await recit.agit(
          [scene.mot, 0.1, 0.9],
          'S’agenouiller',
          'Il reste un peu de cendre, au pied de la dalle.',
          { ic: 'main', r: 1.3 },
        );
        recit.but(null);
        j.la = false;
        j.halte();
        j.pose(scene.mot - 0.55, -0.95, [scene.mot, 0.5]);
        j.vise = [scene.mot, 0, 0.9];
        joueur.fige([scene.mot - 0.85, 0.98, 0.9], [scene.mot + 0.1, 0, 0.9], 1.5);
        await recit.attend(1.8);
        await recit.dit('jehanne', 'Avec le doigt. On appuie, et on n’a pas peur.', { libre: 1 });
        recit.tait();
        let av = 0;
        recit.anime(1, () => {});
        const jour = recit.chaque((dt) => {
          const c = N.u.uK.value / 5;
          av = min(c, av + dt * 0.12);
          recit.heure(lerp(16.37, 16.505, av), true);
        });
        await auDoigt(recit, N, {
          txt: (i) =>
            [
              'La lune, d’abord.', 'Le puits.', 'L’équerre.', 'Le fil à plomb.',
              'Deux piliers, et l’étai.',
            ][i],
          fn: (i) => (i === 4 ? 0 : recit.attend(0.15)),
        });
        joueur.fige([scene.mot - 1.95, 1.6, 0.9], [scene.mot + 0.3, 0, 0.9], 2.2);
        await recit.quand(() => av > 0.99);
        jour();
        recit.jeu.son('accord');
        await recit.attend(2.0);
        await dit(['jehanne', 'Co… lin.', { libre: 1 }], ['jehanne', 'Colin.', { libre: 1 }]);
        {
          const r = await recit.choix('jehanne', 'C’est bien écrit.', [
            'C’est tout petit.', 'Soixante-sept ans pour cinq lettres.',
          ]);
          await dit([
            'jehanne',
            r ? 'Moi, j’ai mis six ans pour arriver à la lettre P.' : 'On le lit très bien.',
            { libre: 1 },
          ]);
        }

        // le carnet, et la place du vieux maître
        joueur.defige(scene.mot - 1.55, 0.75);
        fil(() => j.va(scene.mot - 0.55, -1.15, { a: [joueur.x, joueur.z] }));
        await recit.attend(0.5);
        recit.ui.livre(false);
        const objet = recit.chose('carnet');
        recit.tient(objet);
        recit.jeu.son('page');
        await recit.agit(
          () => [j.x, 1.25, j.z],
          'Donner le carnet',
          'Donnez votre carnet à Jehanne.',
          {
            ic: 'main',
            r: 1.5,
          },
        );
        recit.but(null);
        j.halte();
        j.vise = null;
        recit.jette(objet);
        recit.jeu.son('prend');
        {
          const r = await recit.choix('jehanne', 'Votre carnet ? Et j’en fais quoi ?', [
            'Il reste des pages.', 'Demain, tu verras.',
          ]);
          await dit([
            'jehanne',
            r ? 'Demain. … Ça y est. Vous parlez comme lui.' : 'Alors j’écrirai petit.',
          ]);
        }

        {
          const r = await recit.choix('jehanne', 'Asseyez-vous, maître. Le rouge arrive.', [
            'C’est sa place, ici.', 'Je ne suis pas fatigué.',
          ]);
          await dit(['jehanne', r ? 'Perrin non plus. Et il dort.' : 'Il vous la prête.']);
        }

        const quand = (x, y) => {
          let a = 16.2;
          let b = 17.2;
          for (let i = 0; i < 22; i++) {
            const c = (a + b) / 2;
            if (rayon(monde, c, y, 0.905)[0] < x) {
              a = c;
            } else {
              b = c;
            }
          }

          return a;
        };

        const hP = quand(B[0] - 0.55, 0.15);
        const hM = quand(B[0] - 0.34, 0.64);
        const hV = quand(B[0] + 0.04, 1.16);
        const tab = scene.tab;
        await recit.agit(tab, 'S’asseoir', 'Asseyez-vous là où il s’est assis.', {
          ic: 'main',
          r: 1.4,
        });
        recit.but(null);
        {
          const p = [tab.x, tab.z];
          await recit.anime(0.7, (z) =>
            tab.pose(lerp(p[0], B[0], z), 0.012 + 0.22 * sin(z * PI), lerp(p[1], B[1], z), 0.4),
          );
          tab.pose(B[0], 0.012, B[1], 0.4);
          recit.jeu.son('bois');
        }

        const X = B[0] - 0.16;
        const Z = B[1];
        joueur.siege = { y: 0.012, r: 0.17 };
        joueur.fige([X, 1.2, Z], [w, 9, 0.4], 1.7);
        const mains = { v: 0 };
        const sg = (u, y, d) => [X - d, y, Z - u];
        recit.mainsScene = () => {
          const v = mains.v;
          return {
            g: {
              g: sg(-0.13, 0.665, 0.33),
              ax: [0.35, -0.1, -0.95],
              dn: [-0.93, -0.3, 0.1],
              ouv: 1,
            },
            d: {
              g: sg(0.13, lerp(0.665, 0.76, v), lerp(0.33, 0.37, v)),
              ax: [lerp(0.35, -0.05, v), lerp(-0.1, 0.12, v), lerp(0.95, -0.98, v)],
              dn: [-0.95, lerp(-0.3, 0.12, v), lerp(-0.1, 0.06, v)],
              ouv: 1,
            },
          };
        };

        {
          const h1 = recit.horloge;
          recit.anime(9, (z) => recit.heure(lerp(h1, hP, z), true), false);
        }

        await recit.attend(2.0);
        await recit.dit('jehanne', 'Ne bougez pas. Je viendrai vous réveiller.', { libre: 1 });
        recit.tait();
        fil(() => j.va(w + 1.2, 0.9));
        await recit.attend(5.2);
        joueur.fige([X, 1.2, Z], [X - 0.8, 0.18, Z], 2.6);
        await recit.attend(2.4);
        await recit.anime(6, (z) => recit.heure(lerp(hP, hM, z), true));
        await recit.toc('Ouvrir la main', 'main');
        joueur.fige([X, 1.2, Z], [X - 0.46, 0.62, Z - 0.06], 1.6);
        await recit.anime(1.6, (z) => {
          mains.v = z * z * (3 - 2 * z);
        });
        recit.jeu.son('accord');
        await recit.attend(3.2);
        joueur.fige([X, 1.2, Z], [w, 20, 0.2], 6);
        await recit.anime(7, (z) => recit.heure(lerp(hM, hV, z), true));
        await recit.toc('Fermer les yeux', 'oeil');
        recit.jeu.son('silence');
        await recit.anime(2.6, (z) => recit.ui.paupieres(z * z * (3 - 2 * z), 1));
        await recit.attend(1.6);
        await recit.anime(3.4, (z) => recit.ui.paupieres(1, 1 - z));
        await recit.attend(1.2);
      },
    },
    // ── C'est qui, Colin ? ───────────────────────────────────────────────────
    {
      avant:
        'Six ans plus tard. Chaque année, au même jour, on rallume les chandelles. Cette année, il y en a une de plus.',
      async joue(recit) {
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        const partie = recit.partie;
        const w = scene.w;
        const C = scene.C;
        const b = scene.b;
        const oudin = recit.personnages.oudin;
        const coline = recit.personnages.coline;
        const dit = partie.choix.dit || [];
        const lieu = partie.choix.croix ?? 0;
        const long = partie.choix.long;
        const l = scene.l12;
        const N = scene.N;
        // réveillée à son tour, sur le même banc
        recit.ui.livre(false);
        joueur.siege = { y: GND, r: 0.17 };
        joueur.fige(scene.oeil, [coline.x, coline.tete + 0.02, coline.z], 0.01);
        await recit.attend(0.9);
        recit.crie('coline', 'Grand-mère !', 1.6);
        await recit.attend(1.5);
        await recit.anime(1.5, (z) => recit.ui.paupieres(1 - z, 1));
        recit.ui.livre(true);
        await recit.attend(0.5);
        await recit.dits(
          ['coline', 'Grand-mère ! Vous êtes réveillée !'],
          [
            'coline',
            lieu
              ? 'Papa vous attend, là-bas, près de la porte. Il dit que les chandelles n’ont pas de patience, elles.'
              : 'Papa vous attend, là-bas, au fond. Il dit que les chandelles n’ont pas de patience, elles.',
          ],
        );
        await coline.va(...b.a2(1.5, 2.1), { a: [b.x, b.z] });
        joueur.siege = null;
        joueur.defige(...b.a2(-0.1, 0.95));
        coline.accompagne(true);
        fil(async () => {
          await recit.quand(() => joueur.x > w + 1.2);
          recit.anime(3, (z) => {
            monde.pose = lerp(1, 1.5, z);
          });
        });
        await recit.rejoint(
          'oudin',
          lieu ? 'Rejoignez Oudin, à la grande porte.' : 'Rejoignez Oudin, au fond de l’église.',
        );
        await recit.dits(
          ['oudin', 'Voilà du feu, mère. Les onze brûlent. J’ai gardé la dernière pour vous.'],
          ['oudin', 'Suivez la petite. Elle sait tout par cœur.'],
        );
        await recit.agit(() => [oudin.x, 1.3, oudin.z], 'Prendre le cierge', 'Prenez le cierge.', {
          ic: 'feu',
          r: 1.7,
        });
        recit.but(null);
        oudin.halte();
        C.porteur(oudin, false);
        C.porte(1);
        recit.jeu.son('prend');
        // elle récite, chandelle après chandelle, ce qu'on a répondu cette nuit-là
        const mots = {
          perrin: [
            'Ça, c’est Perrin. Il a creusé là-dessous.', 'Ça, c’est Perrin. Il dort beaucoup.',
          ][dit[0] || 0],
          ameline: [
            'Là, c’est Ameline. Elle vidait un seau.',
            long
              ? 'Là, c’est Ameline. C’était sa cuisine.'
              : 'Là, c’est Ameline. Sa maison est juste dehors.',
          ][dit[1] || 0],
          aelis: [
            'Aélis. Il faut bien regarder le joint.', 'Aélis. Elle laissait dormir la chaux.',
          ][dit[2] || 0],
          oudart: ['Oudart. Il tenait la corde.', 'Oudart. Il comptait les assises.'][dit[3] || 0],
          thibaud: [
            'Thibaud. Il comptait les heures en chandelles.', 'Thibaud. Il vous a appris à lire.',
          ][dit[4] || 0],
        };
        const tour = ['perrin', 'ameline', 'aelis', 'oudart', 'thibaud'];
        if (!lieu) {
          tour.reverse();
        }

        coline.accompagne(false);
        for (const id of tour) {
          const q = C.de(id);
          const [a, c] = q.n;
          const sens = lieu ? 1 : -1;
          const X = q.x + a * 1.3 - c * 0.8 * sens;
          const Z = q.z + c * 1.3 + (id === 'perrin' ? 1.1 : 0);
          const P = coline.va(X, Z, { vite: 2, a: [q.x + a * 5, q.z + c * 5] });
          recit.but('Suivez la petite.', coline);
          await P;
          await recit.quand(() => coline.dist() < 5.4);
          recit.crie('coline', mots[id], 3.2);
          await recit.attend(id === 'perrin' ? 2.6 : 2.0);
          if (id === 'perrin') {
            recit.crie('perrin', 'Et je suis toujours assis.', 3);
            await recit.attend(1.4);
          }
        }

        // la douzième
        {
          const [a, c] = l.n;
          const X = l.x + a * 1.7;
          const Z = l.z + c * 1.7;
          const P = coline.va(l.x + a * 0.95 - c * 1.05, l.z + c * 0.95 - a * 1.05, {
            vite: 2,
            a: [l.x + a * 2, l.z + c * 2],
          });
          recit.but('La douzième n’a jamais brûlé.', [l.p[0], l.p[1] + 0.26, l.p[2]]);
          await recit.quand(() => hypot(joueur.x - X, joueur.z - Z) < 1.5);
          recit.but(null);
          await Promise.race([P, recit.attend(6)]);
          await recit.choix('coline', 'Elle est pour qui, celle-là ?', [
            'Pour Colin.', 'Pour mon maître. Pour Colin.',
          ]);
          await recit.dit('coline', 'C’est qui, Colin ?');
          recit.tait();
          await recit.agit([l.x, l.y - 0.1, l.z], 'Allumer', 'Allumez-la d’abord.', {
            ic: 'feu',
            r: 2.6,
          });
          l.e = 1.8;
          const main = C.main;
          await allume(recit, C, l, {
            avant: lieu
              ? null
              : async (bouge) => {
                  await bouge.va(0.42, 0.6);
                  // près de la porte, ça souffle : l'autre main fait un mur
                  recit.jeu.son('rafale');
                  let v = 1;
                  let avancee = 0;
                  const mainsScene = recit.mainsScene;
                  const arr = recit.chaque(() => {
                    main.feu =
                      0.38 + 0.62 * max(avancee, 1 - v) - 0.1 * v * (1 - avancee) * random();
                    C.vent = 5 * v * (1 - avancee);
                  });
                  const r = [0, -1];
                  recit.mainsScene = (dt) => {
                    const q = C.bout();
                    const h = mainsScene(dt);
                    return {
                      ...h,
                      g: {
                        g: [
                          q[0] + 0.05, q[1] - 0.055 - 0.26 * (1 - avancee),
                          q[2] - r[1] * (0.085 + 0.16 * (1 - avancee)),
                        ],
                        ax: [0.1, 0.3, -0.95 * r[1] * -1],
                        dn: [-0.55, 0.8, r[1] * 0.25],
                        ouv: 1,
                      },
                    };
                  };

                  recit.but('Abritez la flamme avec la main.');
                  await recit.toc('Abriter', 'main');
                  recit.but(null);
                  await recit.anime(0.6, (z) => {
                    avancee = z;
                  });
                  await recit.attend(0.5);
                  arr();
                  C.vent = 0;
                  main.feu = 1;
                  recit.anime(1.2, (z) => {
                    v = 1 - z;
                  });
                  recit.mainsScene = mainsScene;
                },
          });
          recit.jeu.son('accord');
          joueur.fige([l.x + l.n[0] * 1.5, 1.62, l.z + l.n[1] * 1.5], [l.x, l.y - 0.06, l.z], 1.4);
          await recit.attend(1.7);
          await recit.dit(
            'coline',
            lieu === 2
              ? 'Il fait moins froid, là.'
              : lieu
                ? [
                  'Il y a une pièce, là-dessous. Papa dit qu’elle n’a rien acheté.',
                  'Il y a tous les noms, là-dessous. Papa me l’a dit.',
                  'Dessous, c’est la première pierre. Elle ne voit jamais personne.',
                ][partie.choix.sous ?? 0]
                : 'Elle tient !',
            { libre: 1 },
          );
          joueur.defige(l.x + l.n[0] * 1.5, l.z + l.n[1] * 1.5);
          await recit.attend(0.4);
          await recit.choix('coline', 'Alors ? C’est qui ?', [
            'Tu sais lire, maintenant. Viens.', 'Viens. Je vais te montrer.',
          ]);
        }

        // jusqu'aux lettres, avec le soleil
        {
          recit.jeu.son('soufflet');
          const main = C.main;
          const p = C.bout();
          await recit.anime(0.3, (z) => {
            main.feu = 1 - z;
          });
          monde.fx.puff(p[0], p[1], p[2], 0.05, [0.42, 0.42, 0.44], [0, 0.25, 0], 1.6);
          recit.crie('coline', 'J’ai soufflé la vôtre !', 2);
          await recit.attend(0.5);
          C.porte(0);
        }

        coline.accompagne(true);
        const X = scene.mot + 0.08;
        const haut = coline.p.s * 1.5;
        const hR = (() => {
          let a = 16.2;
          let b = 17.2;
          for (let i = 0; i < 22; i++) {
            const c = (a + b) / 2;
            if (rayon(monde, c, haut, 0.905)[0] < X) {
              a = c;
            } else {
              b = c;
            }
          }

          return a;
        })();
        const zR = rayon(monde, hR, haut, 0.905)[1];
        const L0 = [scene.mot - 1.25, 0.9];
        const d0 = hypot(joueur.x - L0[0], joueur.z - L0[1]) + 1;
        const h0 = recit.horloge;
        const soleil = recit.chaque(() => {
          const z = clamp(1 - hypot(joueur.x - L0[0], joueur.z - L0[1]) / d0);
          recit.heure(max(recit.horloge, lerp(h0, 16.44, z)), true);
        });
        fil(async () => {
          await recit.quand(() => hypot(joueur.x - L0[0], joueur.z - L0[1]) < 9);
          coline.suis = 0;
          await coline.va(X, zR, { vite: 2, a: [scene.mot - 0.6, 0.5] });
        });
        await recit.pres(L0[0], L0[1], 1.5, 'Emmenez-la dans la lumière, au milieu.');
        recit.but(null);
        soleil();
        const h1 = recit.horloge;
        recit.anime(15, (z) => recit.heure(lerp(h1, hR - 0.02, z), true), false);
        await auDoigt(recit, N, {
          nom: 'Suivre',
          s: 1.25,
          txt: (i) => (i ? null : 'Suivez les lettres du doigt.'),
          fn: async (i) => {
            recit.crie(
              'coline',
              [
                'La lune… C.', 'Le puits… O.', 'L’équerre… L.', 'Le fil à plomb… I.',
                'Deux piliers, et l’étai… N.',
              ][i],
              1.8,
            );
            await recit.attend(0.5);
          },
        });
        const vue = [scene.mot - 0.92, 1.1, 0.58];
        const v0 = [coline.x, coline.tete - 0.03, coline.z];
        {
          const h2 = recit.horloge;
          recit.anime(5, (z) => recit.heure(lerp(h2, hR, z), true));
        }

        joueur.fige(vue, v0, 1.8);
        await recit.attend(2.6);
        await recit.dit('coline', 'Mais… c’est mon nom !');
        await recit.choix('coline', 'Il manque un E.', [
          'C’est lui qui te l’a prêté.', 'Il n’avait plus de cendre.',
        ]);
        await recit.attend(0.9);
        // deux questions, et une seule réponse à chaque fois
        await recit.choix('coline', 'Alors, c’est qui, Colin ?', ['Il y avait un pré, ici.']);
        await recit.attend(0.5);
        await recit.choix('coline', 'Dans l’église ?', ['Et un petit qui courait partout.']);
        await recit.attend(0.6);
        // le pré, le premier matin
        const garde = JSON.stringify(partie);
        await recit.ellipse(
          null,
          async () => {
            recit.menage();
            recit.branche();
            const { choix, faits, su, par, ch: n, sc, val, joue } = partie;
            Object.assign(partie, neuf(), { choix, faits, su, par, ch: n, sc, val, joue });
            delete partie.qui;
            joueur.moi = null;
            ch1.pose(recit, 0);
            const c = recit.personnages.colin;
            c.la = false;
            c.halte();
            c.pose(8.5, 19.5, [13, 8]);
            c.salue = 0;
            c.vu = 0;
          },
          { clair: 1 },
        );
        const colin = recit.personnages.colin;
        for (const [x, z] of [[13, 8], [18.5, 10.5], [10.5, 13.5], [14, 7]]) {
          await colin.va(x, z, { vite: 2 });
        }

        const dir = joueur.dir;
        const p = [joueur.x + dir[0] * 1.35, joueur.z + dir[2] * 1.35];
        await colin.va(p[0], p[1], { vite: 2, a: [joueur.x, joueur.z] });
        colin.vu = 1;
        await recit.dit('colin', 'Maître ! Vous êtes réveillé !');
        recit.tait();
        await recit.attend(0.3);
        await recit.promesse((fini) => recit.ui.voile(true, fini, 1));
        Object.assign(partie, JSON.parse(garde));
      },
    },
  ],
  // ── La dernière page ───────────────────────────────────────────────────────
  fin: {
    titre: { rang: 'Ici finit', nom: 'Lux Nova', image: 'eglise' },
    seuil: 'Les douze chandelles brûlent. L’église est à vous.',
    texte: (recit) => {
      const choix = recit.partie.choix;
      const nom = NOMS[choix.nom ?? 0].n;
      const liste = [
        'On n’a jamais tout à fait fini.',
        'Perrin a dormi jusqu’à cent ans.',
        'Coline a bâti un pont, et l’a signé. Avec un E.',
        `${nom} sonne toujours${choix.voix ? ', un peu claire' : ', un peu grave'}.`,
        choix.nez
          ? 'Il manque un nez au portail. On dit que c’est ancien.'
          : 'Au portail, un prophète a le nez trop grand. D’en bas, il est juste.',
      ];
      if (choix.clef === 1) {
        liste.push('Sous la voûte, une chouette attend qu’on la voie.');
      }

      return [
        liste.join(' '),
        'Huit siècles ont passé. Un soir de juin, quelqu’un entre. Il lève la tête, comme tout le monde. Il ne connaît aucun nom. Mais le soleil baisse, et une tache rouge vient se poser par terre, sur cinq lettres. Et il y a toujours un enfant pour demander : « C’est qui, Colin ? »',
        {
          titre: { rang: 'Ont prêté la main', nom: 'Merci' },
          txt: '',
          petit: [
            { t: 'Visages et mains', p: 'MakeHuman, domaine public' },
            { t: 'Moteur', p: 'three.js, licence MIT' },
            { t: 'Lettres', p: 'Metamorphous et Alegreya, licence OFL' },
            {
              t: 'Pierre, terre, bois et fer',
              p: 'photographiés par Rob Tuytel, Amal Kumar, Dimitrios Savva et Rico Cilliers, Poly Haven, domaine public',
            },
            {
              t: 'Nuages de beau temps',
              p: 'photographiés par Greg Zaal, préparés par Jarod Guest, Poly Haven, domaine public',
            },
            { t: 'Lumière et musique', p: 'écrites ligne à ligne, comme on monte un mur' },
            { t: 'Et vous', p: 'qui avez tenu la corde' },
          ],
        },
      ];
    },
  },
  /** La promenade : le soir de la dédicace. Chaque chandelle a gardé une voix. */
  apres(Q) {
    ch.pose(Q, 5);
  },
  promenade(recit) {
    const scene = recit.scene;
    const C = scene.C;
    const partie = recit.partie;
    const coline = recit.personnages.coline;
    auLoin(recit, 0.8, { dure: 34, repos: 80 });
    recit.but('Chaque chandelle a gardé une voix. Approchez-vous.');
    for (const id in VOIX) {
      const l =
        id === 'maitre' ? { x: scene.B[0] - 0.55, y: 0.22, z: scene.B[1], maitre: 1 } : C.de(id);
      if (!l) {
        continue;
      }

      const [look, txt] = VOIX[id];
      const G = GENS[look] || { nom: look, voix: 112 };
      const c = recit.cible({
        ou: [l.x, l.y - 0.1, l.z],
        nom: 'Écouter',
        ic: 'parle',
        r: l.maitre ? 1.7 : 2.3,
        fn: async () => {
          recit.retire(c);
          recit.but(null);
          try {
            recit.jeu.voix?.({ def: G, x: l.x, tete: l.y, z: l.z }, txt);
            await recit.promesse((fini) => recit.ui.dire(G.nom, txt, fini));
            recit.jeu.voix?.(null);
            recit.tait();
            recit.cibles.push(c);
          } catch (erreur) {
            if (!erreur?.fin) {
              throw erreur;
            }
          }
        },
      });
    }

    recit.cause('coline', [
      'Papa dit que je cours partout.', 'J’ai demandé un E à l’évêque. Il a dit : demain.',
      'Il y en a quarante. J’ai compté deux fois.',
    ]);
    void coline;
    void partie;
    recit.cause('perrin', [
      'Quatre-vingt-seize ans. Et je suis encore assis.', 'Il fait bon. Ne fermez pas la porte.',
      'Je ne dors pas. Je surveille.',
    ]);
    recit.cause('oudin', [
      'Elle m’a demandé qui était Oudart. Deux fois.',
      'Demain, il y a une gouttière à refaire. Après-demain aussi.', 'Je me suis encore cogné.',
    ]);
  },
};
/** Ce que chaque chandelle a retenu : [qui, quoi]. */
const VOIX = {
  perrin: ['perrin3', 'Ne la soufflez pas. J’en ai encore besoin.'],
  ameline: ['ameline', 'Quand il pleut dehors, il pleut dedans. Vingt ans que je le vide.'],
  aelis: ['aelis', 'Tant que la lune n’a pas fait son tour, la chaux dort.'],
  oudart: ['oudart', 'Tant que la corde est tendue, vous ne pouvez pas vous tromper.'],
  thibaud: ['thibaud', 'J’en suis à ma neuvième chandelle, et au premier psaume.'],
  n0: ['mahaut', 'Ici, on regarde ses mains. Jamais ses pieds.'],
  n1: ['guerin', 'Rouge cerise, maître. Pas plus.'],
  n2: ['renaud', 'Une pierre a des feuilles, comme un livre.'],
  n3: ['gautier', 'Que cette maison tienne plus longtemps que nous.'],
  tn: ['heloise', 'Je ne vends pas du verre. Je vends ce qui passe au travers.'],
  ts: ['Quelqu’un', 'On a oublié mon nom. Pas mon mur.'],
  colin: ['colin', 'Je ne sais pas écrire mon nom, maître. J’ai fait une croix. Mais une belle.'],
  maitre: ['maitre', 'Moi, j’ai toujours dit : demain.'],
};
export default ch;
