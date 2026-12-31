import {
  Cloche,
  Tour,
  Fosse,
  Four,
  Chape,
  hauteurMoule,
  SAILLIE,
  PEND,
  portique,
  Brisee,
  Volante,
  cage,
  coinDebout,
  hautAxe,
  CAGE,
  ECART,
  marmite,
  clochette,
  grelot,
  pain,
} from '../bronze.js';
import {
  Brouette,
  Barres,
  Compte,
  Soufflerie,
  Ronde,
  tape,
  trousse,
  lettres,
  danse,
  enfourne,
  coule,
  decroute,
  frappe,
  Levage,
  sonner,
} from '../fondeur.js';
import { devant, verse, gache, touche, beche } from '../gestes.js';
import { vitrer } from '../vitrail.js';
import { TENUES } from '../objets.js';
import { tetes } from '../imagier.js';
import { bancRond } from '../rose.js';
import { OEIL } from '../marche.js';
import { GND } from '../../world/terrain.js';
import { G } from '../../gfx/pipeline.js';
import { moundGeo } from '../../world/site.js';
import { plante } from '../../world/trees.js';
import { freeCraft } from '../../world/pool.js';
import { WM } from '../../world/works.js';
import { clamp, lerp } from '../../core/util.js';
const { PI, sin, cos, atan2, hypot, random, min, max, floor } = Math;
const O = -PI / 2;
// Chapitre neuf. Le joueur est Colin, soixante-cinq ans. Deux tours muettes, un fondeur sourd, sa
// fille qui écoute pour lui.
// Une cloche faite trois fois, en terre, en suif et en bronze, et que chacun dans la ville aura un
// peu nourrie.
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
  thibaud: 'thibaud2',
  perrin: 'perrin2',
  ameline: 'ameline2',
  jehanne: 'jehanne3',
  mahaut: 'mahaut2',
  heloise: 'heloise2',
};
/** Un banc, tourné vers un point : a2(u, d) donne une place, u à gauche ou à droite, d devant. */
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

/** Les scènes, dans l'ordre, et leur moment. */
const SC = ['fondeur', 'terre', 'bronze', 'coulee', 'trois', 'refonte', 'montee', 'branle'];
const TEMPS = {
  fondeur: { an: 1219, f: 0.29, j: 108, h: 14.4, c: 0.24 },
  terre: { an: 1219, f: 0.39, j: 141, h: 14.9, c: 0.26 },
  bronze: { an: 1219, f: 0.53, j: 195, h: 15.2, c: 0.22 },
  coulee: { an: 1219, f: 0.545, j: 200, h: 22.3, c: 0.12 },
  trois: { an: 1219, f: 0.548, j: 201, h: 7.4, c: 0.3 },
  refonte: { an: 1219, f: 0.562, j: 206, h: 15.4, c: 0.34 },
  montee: { an: 1219, f: 0.7, j: 252, h: 14.8, c: 0.26 },
  branle: { an: 1219, f: 0.712, j: 258, h: 16.9, c: 0.22 },
};
/**
 * Une suite d'actions à part, que la scène n'attend pas ; elle tombe sans bruit si la scène
 * s'arrête.
 */
const fil = (action) =>
  action().catch((erreur) => {
    if (!erreur?.fin) {
      throw erreur;
    }
  });
/** La cloche choisie : 0 la grande, 1 la petite. Rayon, note, poids en hommes. */
const RAYON = [0.95, 0.66];
const NOTE = [196, 392];
/** Le nom, le texte coulé dans le bronze, et la lettre qui dort la tête en bas. */
const NOMS = [
  { n: 'Oudarde', t: `OVDARDE`, e: 6 },
  { n: 'Ameline', t: `AMELINE`, e: 5 },
  { n: 'Marie', t: `MARIE`, e: 4 },
];
const devise = (n) => '+ ' + NOMS[n].t + ' · AI · NOM · IOSSE · ME · FIST · ';

/**
 * La cloche pendue à son portique, au pied de la tour : le nom vers le joueur, à l'ouest. options :
 * { croute }
 */
const pendue = (recit, options = {}) => {
  const scene = recit.scene;
  const monde = recit.monde;
  const partie = recit.partie;
  const [tx, tz] = scene.T;
  const nom = partie.choix.nom ?? 0;
  const al = scene.sain ? 0 : [-0.5, 0, 0.55][partie.choix.bronze ?? 1];
  const cloche = new Cloche(monde, scene.R, {
    mode: 2,
    poli: options.croute ? 0.3 : 0.82,
    croute: options.croute,
    alliage: al,
  });
  recit.choses.push(cloche);
  scene.po ||= recit.chose(portique(scene.R), freeCraft()).pose(tx, GND, tz, PI / 2);
  const r = cloche.nomme(devise(nom), partie.choix.lettre ? NOMS[nom].e : -1);
  const u = 1 - (r.X[2] + r.X[1 + NOMS[nom].t.length]) / 2;
  cloche.pose(tx, GND + PEND, tz, u * 2 * PI - PI);
  cloche.face = u;
  scene.c = cloche;
  scene.po.d = [1.35 * scene.R, 2, 1.35 * scene.R];
  return cloche;
};

/** Où le vieux maître va s'asseoir pour l'écouter : au bout du pré, à l'ouest. */
const LOIN = [-98, 5];
/** Le plancher de la cage, dans la tour du midi. */
const HAUT = 41.0;
const axeTour = (w) => [w + 6.25, 12.5];
/** La cloche dans sa cage, là-haut. */
const perchee = (recit, options = {}) => {
  const scene = recit.scene;
  const monde = recit.monde;
  const partie = recit.partie;
  const [x, z] = axeTour(scene.w);
  const nom = partie.choix.nom ?? 0;
  const H = hautAxe(scene.R);
  const cloche = new Cloche(monde, scene.R, { mode: 2, poli: 0.86, n: options.n });
  recit.choses.push(cloche);
  cloche.nomme(devise(nom), partie.choix.lettre ? NOMS[nom].e : -1);
  recit.chose(cage(H), freeCraft()).pose(x, HAUT, z, 0);
  scene.c = cloche;
  scene.v = new Volante(recit, cloche, x, HAUT + H, z, 0, { l: 1.86, bz: 1.68, bras: 1.7 });
  return scene.v;
};

/**
 * Elle sonne toute seule, vue d'en bas, entre les abat-sons. s : durée d'une demi-volée ; dure,
 * repos : on la laisse souffler.
 */
const auLoin = (recit, v = 0.8, { s = 1.24, dure = 1e9, repos = 0 } = {}) => {
  const [x, z] = axeTour(recit.scene.w);
  const V = recit.scene.v;
  let t = 0;
  let i = 0;
  let A = 0.9;
  return recit.chaque((dt) => {
    const u = t % (dure + repos);
    t += dt;
    A += ((u < dure ? 0.9 : 0) - A) * min(1, dt * (u < dure ? 0.5 : 0.28));
    const q = floor(t / s);
    V?.pose(A * Math.cos((t / s) * PI), A * 0.47 * Math.cos((t / s) * PI - 0.3));
    if (q !== i) {
      i = q;
      if (A > 0.42) {
        recit.jeu.son_?.sonne(recit.scene.f, {
          v: v * (i % 2 ? 1 : 0.86) * min(1, A + 0.15),
          long: 0.9,
          ou: [x, HAUT + 3, z],
          portee: 220,
        });
      }
    }
  });
};

/** La voix de la cloche, telle qu'on l'a faite. */
const sorte = (recit) => {
  const choix = recit.partie.choix;
  return recit.scene.sain ? 0 : choix.froid ? 3 : [1, 0, 2][choix.bronze ?? 1];
};

const sonne = (recit, v = 1.2, long = 1.3, st = sorte(recit)) => {
  const point = recit.scene.c;
  recit.jeu.son_?.sonne(recit.scene.f, {
    v,
    long,
    sorte: st,
    ou: [point.x, point.y + 1, point.z],
    portee: 160,
  });
};

/** Elle a sa voix : chacun l'entend à sa façon. */
const juste = async (recit, f) => {
  const partie = recit.partie;
  const claire = partie.choix.voix === 1;
  await recit.attend(1.6);
  if (!claire) {
    recit.crie('maitre', 'Entrez, entrez ! C’est ouvert !', 3.2);
    await recit.attend(2.6);
  } else {
    await recit.attend(1.2);
  }

  f.fin();
  await recit.dit('josse', 'Alors ? Elle tremble bien. Mais comment elle est ?');
  await recit.dit('aude', claire ? 'Elle a ma voix, papa.' : 'Elle a ta voix, papa.');
  await recit.dit('josse', claire ? 'Ah. Alors, c’est comme ça.' : 'Je ne m’en souviens plus.');
  if (!claire) {
    await recit.dit('aude', 'Moi, si.');
  }

  recit.tait();
  await recit.attend(1.0);
};

/** On propose de la monter. */
const monter = async (recit) => {
  await recit.rejoint('gilles', 'Gilles, le charpentier, regarde la tour.');
  while (
    await recit.choix('gilles', 'La cage est prête, là-haut. On monte la cloche en septembre ?', [
      'En septembre.', 'Pas encore.',
    ])
  ) {
    await recit.dit('gilles', 'Elle a attendu quatre-vingts ans. Elle peut attendre le dîner.');
    recit.tait();
    await recit.attend(1);
    await recit.rejoint('gilles', 'Prévenez Gilles quand vous serez prêt.', 'Lui parler');
  }

  recit.tait();
  await recit.attend(0.6);
};

const ch = {
  titre: { rang: 'Chapitre neuf', nom: 'Les cloches', image: 'cloche' },
  texte: (recit) =>
    (recit.partie.choix.casse
      ? 'Avril 1221. Vous avez soixante-sept ans, Colin, et deux tours.'
      : 'Avril 1219. Vous avez soixante-cinq ans, Colin, et deux tours.') +
    ' On les voit à une demi-journée de marche. On ne les entend pas.',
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
    partie.prof = 1;
    partie.rude = 0.1;
    partie.bel = t.bel ?? 0.8;
    partie.grue = false;
    partie.cour = 0.5;
    partie.qui = 'colin';
    for (const id of TOUT) {
      sauvegarde.ouvrage(id, 1, {
        eq: 0,
        ...(/fond$/.test(id) ? { d: 1 } : /vout|vbas/.test(id) ? { strike: 1 } : {}),
      });
    }

    partie.flags.sacre = 2;
    partie.flags.vieille = [0, 0];
    partie.flags.maison = partie.choix.long ? 0 : 1;
    partie.flags.peint = 1;
    for (const f of ['mur', 'bouche', 'portes']) {
      delete partie.flags[f];
    }

    scene.an = t.an + (partie.choix.casse ? 2 : 0) + (i > 5 && partie.faits['9refonte'] ? 1 : 0);
    sauvegarde.date(scene.an, t.f);
    sauvegarde.atelier('puits', 'loge', 'forge');
    sauvegarde.gens({
      tailleurs: 1,
      sculpteurs: 0,
      charpentiers: 1,
      forgerons: 1,
      verriers: 0,
      manoeuvres: 1,
    });
    sauvegarde.reserve({
      pierre: 0.1,
      bois: 0.15,
      chaux: 0.05,
      fer: 0.1,
      plomb: 0,
      verre: 0,
      taille: 0.05,
    });
    recit.meteo({ cover: t.c, pluie: 0, vent: 0.32 });
    monde.jourFixe = t.j;
    recit.heure(t.h, true);
    recit.vitesseHeure = 0.002;
    monde.brasier = null;
    recit.pret();
    scene.ev = vitrer(recit);
    tetes(recit, { peint: 1, yeux: partie.choix.yeux ?? 1 });
    {
      const o = plante(monde.rendu, monde.trees.mat, w - 14.9, 14.7, 7.4);
      recit.suit({
        ote() {
          monde.rendu.remove(o);
        },
      });
    }

    const pers = (id, x, z, v, g, o) => recit.qui(id, AGE[id] || id).pose(x, z, v, g, o);
    scene.pers = pers;
    scene.R = RAYON[voix];
    scene.f = NOTE[voix];
    scene.r = 1.1 * scene.R + 0.37;
    scene.P = [w - 12.5, 8.6];
    scene.T = [w - 8.6, 3.6];
    scene.F = [w - 15.6, 7.4];
    scene.sain = i > 5;
    {
      const point = (scene.b =
        i > 1 ? assise(w - 20.6, 12.4, scene.P[0], scene.P[1]) : assise(w - 17.6, 9.8, w - 5, 4.6));
      (partie.choix.rose === 2 || partie.choix.casse ? bancRond(recit) : recit.chose('banc')).pose(
        point.x,
        GND,
        point.z,
        point.a,
      );
    }

    if (n === 'fondeur') {
      recit.joueur.pose(w - 24, 1.6, [w, 5]);
      recit.joueur.inclinaison = 0.82;
      pers('jehanne', w - 21.7, -0.6, [w - 24, 1.6]);
      scene.br = new Brouette(recit, w - 39.8, 4.0, PI / 2);
      pers('josse', w - 41, 4.0, PI / 2);
      pers('aude', w - 39.6, 1.6, PI / 2);
      recit.personnages.josse.salue = 0;
      pers('maitre', ...scene.b.a2(0.36, -0.03), scene.b.a, 'assis');
      pers('perrin', w - 13.4, 12.9, [w - 18, 6]);
      pers('thibaud', w - 8.2, -5.0, [w, -3]);
    }

    if (n === 'terre') {
      const [tx, tz] = scene.T;
      const [px, pz] = scene.P;
      recit.joueur.pose(w - 18.2, 3.6, [px + 1, pz - 2]);
      scene.t = new Tour(recit, tx, tz, scene.R, 0.5, { bal: 0 });
      scene.fo = new Fosse(recit, px, pz, scene.r, hauteurMoule(scene.R) - SAILLIE);
      recit.joueur.relief = (x, z) => scene.fo.creux(x, z);
      recit.chose(moundGeo(1.35, 0.8, 4), freeCraft()).pose(px + 3.1, GND, pz + 2.4, 0.4);
      pers('perrin', px - 2.0, pz - 1.0, [w - 18, 3.6], 'repos', 'SHOVEL');
      pers('josse', tx - 2.3, tz + 2.2, scene.T);
      recit.personnages.josse.salue = 0;
      const A = (scene.au = [w - 13.9, 1.0]);
      scene.aa = 0.35;
      recit.chose('auge').pose(A[0], GND, A[1], scene.aa);
      pers('aude', A[0] - 0.9, A[1] + 1.5, [w - 18, 3.6]);
      pers('jehanne', w - 11.6, -0.6, scene.T);
      pers('maitre', ...scene.b.a2(0.36, -0.03), scene.b.a, 'assis');
      pers('thibaud', w - 9.0, -7.6, [w - 12, -2]);
      scene.pa = recit
        .chose(moundGeo(0.5, 0.24, 9), freeCraft())
        .pose(A[0], GND + 0.1, A[1], scene.aa);
      scene.cr = [A[0] - 1.25, A[1] - 0.75];
      recit
        .chose(moundGeo(0.66, 0.4, 12), freeCraft())
        .pose(scene.cr[0] - 0.3, GND, scene.cr[1] - 0.3, 1);
      recit
        .chose(moundGeo(0.5, 0.36, 14, WM.HAY), freeCraft())
        .pose(scene.cr[0] - 0.62, GND, scene.cr[1] - 0.62, 2);
    }

    if (n === 'montee') {
      const c = (scene.c = new Cloche(monde, scene.R, { mode: 2, poli: 0.84 }));
      const nom = partie.choix.nom ?? 0;
      const r =
        (recit.choses.push(c), c.nomme(devise(nom), partie.choix.lettre ? NOMS[nom].e : -1));
      const u = 1 - (r.X[2] + r.X[1 + NOMS[nom].t.length]) / 2;
      scene.lv = new Levage(
        recit,
        c,
        [w - 5.4, 43.95, 10.45],
        4.85,
        [[w - 9.4, 23.0], [w - 9.4, 26.3]],
        u * 2 * PI - PI,
      );
      recit.joueur.pose(w - 17.4, 6.2, [w - 6, 12]);
      pers('gilles', w - 14.0, 21.0, [w - 17, 7]);
      pers('josse', w - 8.4, 8.4, [w - 5.4, 10.45]);
      recit.personnages.josse.salue = 0;
      pers('aude', w - 9.4, 7.0, [w - 5.4, 10.45]);
      pers('jehanne', w - 7.6, 6.2, [w - 3, 11]);
      pers('thibaud', w - 11.0, 4.6, [w - 5.4, 10.45]);
      pers('perrin', w - 16.4, 12.6, [w - 8, 16]);
      pers('maitre', ...scene.b.a2(0.36, -0.03), scene.b.a, 'assis');
      pers('oudin', ...scene.b.a2(-1.25, 0.1), scene.b.a);
      scene.eq = recit.foule(
        Array.from({ length: 12 }, (_, j) => [
          ['macon', 'manoeuvre', 'charpentier', 'manoeuvre', 'terrassier', 'macon'][j % 6],
          w - 17.4 + 0.8 * (j % 6), 25.4 + 0.8 * floor(j / 6), [w - 13, 19],
        ]),
        null,
        'eq',
      );
      for (const acteur of scene.eq) {
        acteur.dehors = [acteur.p.x, acteur.p.z];
      }
    }

    if (n === 'branle') {
      const [x, z] = axeTour(w);
      const y = HAUT + 0.01;
      const pl = (a, b) => (Math.abs(a - x) < 5.15 && Math.abs(b - z) < 5.15 ? y : y - 30);
      const ici = (id, a, b, v) => {
        const A = pers(id, x + a, z + b, v);
        A.sol = y;
        return A;
      };

      perchee(recit);
      recit.joueur.pose(x + 4.4, z + 4.0, [x + 1.2, z + 0.4], { y, sol: pl, bois: 1 });
      ici('gilles', 3.7, -3.4, [x + 4, z + 3]);
      ici('josse', 2.4, 3.9, [x + 4, z + 4]);
      ici('aude', 3.6, 2.6, [x + 4.4, z + 4]);
      ici('thibaud', 4.75, -4.7, [x + 4, z + 3]);
      recit.personnages.josse.salue = 0;
    }

    if (n === 'trois' || n === 'refonte') {
      const [px, pz] = scene.P;
      const [tx, tz] = scene.T;
      const [fx, fz] = scene.F;
      scene.fo = new Fosse(recit, px, pz, scene.r, hauteurMoule(scene.R) - SAILLIE);
      recit.joueur.relief = (x, z) => scene.fo.creux(x, z);
      scene.fr = new Four(recit, fx, fz, px, pz, SAILLIE, scene.R);
      scene.fr.am = 0.4;
      scene.fr.r.montre(false);
      recit
        .chose(moundGeo(1.35, 0.8, 4), freeCraft())
        .pose(px + 3.1, GND, pz + 2.4, 0.4)
        .montre(n === 'refonte');
      if (n === 'trois') {
        monde.pose = 0.8;
        scene.fo.comble(1);
        scene.fr.monte(1, 0.015);
        recit.joueur.pose(w - 10.4, 3.4, [px, pz]);
        pers('perrin', px + 0.15, pz + (voix ? 0.62 : 0.8), PI / 2, 'gisant');
        recit.personnages.perrin.salue = 0;
        pers('josse', px + 1.9, pz - 1.3, scene.P);
        recit.personnages.josse.salue = 0;
        pers('aude', px - 0.5, pz - 2.3, scene.P);
        pers('maitre', ...scene.b.a2(0.36, -0.03), scene.b.a, 'assis');
        pers('jehanne', w - 5.6, -2.4, scene.P);
        pers('thibaud', w - 4.8, -1.2, scene.P);
      } else {
        scene.fo.comble(0);
        const c = pendue(recit);
        if (partie.choix.froid) {
          c.u.uA.value.w = 1.05;
        } else if (partie.choix.bronze === 2) {
          c.u.uA.value.w = 1.3;
        }

        c.u.uB.value.z = c.face + 0.035;
        recit.joueur.pose(tx - 4.6, tz + 0.5, scene.T);
        pers('josse', tx - 1.2, tz - 2.1, scene.T);
        recit.personnages.josse.salue = 0;
        pers('aude', tx - 2.6, tz - 2.5, [tx - 4, tz]);
        pers('perrin', tx - 2.0, tz + 2.6, scene.T);
        pers('jehanne', tx - 3.2, tz + 2.2, scene.T);
        pers('thibaud', tx + 1.4, tz + 3.0, scene.T);
        pers('gilles', w - 12.4, -1.6, [w, 9]);
        pers('maitre', ...scene.b.a2(0.36, -0.03), scene.b.a, 'assis');
        pers('oudin', ...scene.b.a2(-1.25, 0.1), scene.b.a);
      }
    }

    if (n === 'bronze' || n === 'coulee') {
      const [px, pz] = scene.P;
      const [fx, fz] = scene.F;
      const nuit = n === 'coulee';
      scene.fo = new Fosse(recit, px, pz, scene.r, hauteurMoule(scene.R) - SAILLIE);
      recit.joueur.relief = (x, z) => scene.fo.creux(x, z);
      scene.mo = new Chape(recit, scene.R).pose(px, GND - scene.fo.h, pz, 0.4);
      scene.fr = new Four(recit, fx, fz, px, pz, SAILLIE, scene.R);
      scene.fr.am = 0.4;
      scene.fr.r.montre(false);
      scene.sf = new Soufflerie(recit, scene.fr);
      scene.tb = new Compte(recit, w - 18.4, 3.9, PI);
      if (!nuit) {
        recit.chose(moundGeo(1.35, 0.8, 4), freeCraft()).pose(px + 3.1, GND, pz + 2.4, 0.4);
      }
    }

    if (n === 'bronze') {
      scene.sf.stop();
      scene.ba = new Barres(recit, w - 11.4, 1.8, O);
      recit.joueur.pose(w - 17.6, 0.6, [w - 10, 2.6]);
      pers('josse', w - 10.4, 0.5, [w - 14, 1.8]);
      recit.personnages.josse.salue = 0;
      pers('aude', w - 10.5, 3.1, [w - 13, 1.8]);
      pers('jehanne', w - 14.4, 3.9, [w - 17, 2]);
      pers('maitre', ...scene.b.a2(0.36, -0.03), scene.b.a, 'assis');
      pers('oudin', ...scene.b.a2(-1.25, 0.1), scene.b.a);
      pers('ameline', w - 20.6, 7.2, [w - 17, 4]);
      scene.pot = recit.suit(marmite(monde)).pose(w - 20.15, GND, 6.75, 0.6);
      scene.pot.tenue = TENUES.marmite;
      pers('thibaud', w - 9.4, -3.6, [w - 14, 0]);
      pers('perrin', w - 13.6, 11.4, scene.P, 'repos', 'SHOVEL');
    }

    if (n === 'coulee') {
      for (const o of scene.tb.cu) {
        o.montre(false);
      }

      scene.et = partie.choix.etain ?? [1, 2, 4][partie.choix.bronze ?? 1];
      scene.tb.et.forEach((element, j) => element.montre(j < scene.et));
      scene.fo.comble(1);
      scene.pn = recit.chose('panier').pose(scene.P[0], GND + 0.47, scene.P[1], 0.7, PI);
      scene.fr.flammes(1);
      G.uFeu.value.set(scene.F[0], GND + 2.0, scene.F[1], 0.55);
      recit.joueur.pose(w - 20.2, 2.6, [w - 14, 7.4]);
      pers('josse', ...[0, 2].map((j) => scene.fr.au(-0.5, 0, -2.1)[j]), [w - 18, 4]);
      recit.personnages.josse.salue = 0;
      scene.sf.monte(pers('thibaud', w - 19, 6, 0));
      pers('maitre', ...scene.b.a2(0.36, -0.03), scene.b.a, 'assis');
      pers('ameline', ...scene.b.a2(-0.36, -0.03), scene.b.a, 'assis');
      const L = [
        pers('perrin', 0, 0, 0),
        pers('aude', 0, 0, 0),
        pers('mahaut', 0, 0, 0),
        pers('jehanne', 0, 0, 0),
        ...(voix ? [] : [pers('oudin', 0, 0, 0), pers('gilles', 0, 0, 0)]),
      ];
      scene.ro = new Ronde(recit, scene.P, scene.r - 0.22, L, -1.85).pose();
      if (voix) {
        pers('oudin', ...scene.b.a2(-1.25, 0.1), scene.b.a);
      }

      recit.foule(
        [
          ['femme', 0.35], ['bourgeois', 0.62], ['manant', 0.9, 1], ['enfant', 1.1],
          ['femme', 1.34, 1], ['moine', 2.25], ['macon', 2.5], ['femme', 2.72, 1],
        ].map(([r, t, q], j) => {
          const d = j < 5 ? 5.4 + 0.5 * (j % 2) : 6.6;
          return [
            r,
            scene.P[0] + cos(t) * d,
            scene.P[1] + sin(t) * d,
            scene.P,
            q ? 'frappe' : 'repos',
          ];
        }),
        [scene.F[0], GND + 1.4, scene.F[1]],
        'nuit',
      );
    }
  },
  scenes: [
    // ── Le fondeur ──────────────────────────────────────────────────────────
    async (recit) => {
      const scene = recit.scene;
      const joueur = recit.joueur;
      const partie = recit.partie;
      const w = scene.w;
      const j = recit.personnages.jehanne;
      const josse = recit.personnages.josse;
      const acteur = recit.personnages.aude;
      const br = scene.br;
      await recit.attend(2.4);
      await recit.dits(
        ['jehanne', 'Maître, vous allez tomber en arrière.'],
        ['jehanne', 'Écoutez, plutôt. Derrière vous.'],
      );
      recit.tait();
      br.suit(josse);
      let la = 0;
      fil(async () => {
        await josse.va(w - 20.6, 4.2, { porte: 'BROUETTE' });
        await josse.va(w - 18.2, 3.0, { porte: 'BROUETTE', a: PI });
        br.suit(null);
        await recit.attend(0.4);
        await josse.va(w - 16.9, 2.6);
        await josse.va(w - 16.8, 1.2, { a: O });
        la = 1;
      });
      acteur.va(joueur.x - 2.3, joueur.z + 0.5, { a: [joueur.x, joueur.z], vite: 1 });
      recit.but('Retournez-vous : quelqu’un arrive par la rue.', acteur);
      {
        let t = 0;
        const f = recit.chaque((dt) => {
          t += dt;
        });
        await recit.quand(() => {
          const x = acteur.x - joueur.x;
          const z = acteur.z - joueur.z;
          const distance = hypot(x, z) || 1;
          return (
            (t > 1.2 && (-sin(joueur.cap) * x - cos(joueur.cap) * z) / distance > 0.72) || t > 9
          );
        });
        f();
      }

      recit.but(null);
      await Promise.race([
        recit.quand(() => hypot(acteur.x - joueur.x, acteur.z - joueur.z) < 3.4),
        recit.attend(7),
      ]);
      acteur.halte();
      acteur.tourne([joueur.x, joueur.z]);
      {
        const r = await recit.choix('aude', 'C’est ici, les deux tours qui ne disent rien ?', [
          'C’est ici.', 'Elles réfléchissent.',
        ]);
        await recit.dit(
          'aude',
          r ? 'Papa aussi. Il fait ça très bien.' : 'Elles sont grandes, pour ne rien dire.',
        );
      }

      await recit.dits(
        ['aude', 'Lui, c’est Josse. Il fait des cloches depuis trente ans. Il n’entend plus rien.'],
        ['aude', 'Parlez bien en face, il lit sur les lèvres. Avec les barbus, il devine.'],
      );
      recit.tait();
      acteur.va(w - 19.0, 3.5, { a: [w - 19.6, 1.4], vite: 1 });
      j.va(w - 19.8, -0.9, { a: [w - 18.2, 1.4] });
      recit.but('Suivez la brouette, jusqu’aux portes.', () => [br.x, GND + 1.5, br.z]);
      await Promise.race([recit.quand(() => la), recit.attend(15)]);
      await recit.rejoint('josse', 'Josse a posé sa brouette, devant les portes.');
      {
        const r = await recit.choix('josse', 'Alors. Quelle voix voulez-vous ?', [
          'Une voix qu’on entende de loin.', 'Comment faites-vous, sans oreilles ?',
        ]);
        if (r) {
          await recit.dit('aude', 'Il pose la main dessus. Moi, j’écoute.');
        }

        await recit.dit(
          'josse',
          r ? 'Alors ? De loin ? Tout dépend par qui.' : 'De loin. Tout dépend par qui.',
        );
      }

      recit.tait();
      josse.tourne(O);
      const lieu = (i) => () => br.pt(i, O);
      const quoi = (i) => ({
        ou: lieu(i),
        nom: i ? 'Frapper la grande' : 'Frapper la petite',
        cle: i,
        ic: 'frappe',
        r: 1.45,
      });
      const coup = (i) =>
        tape(recit, br.pt(i, O), 1, null, {
          a: O,
          tout: 1,
          d: 0.98,
          h: 1.46,
          son: i ? 'grande' : 'petite',
          fn: () => br.pousse(i, 1.7),
          vue: [br.pt(i, O)[0], GND + 1.12, br.pt(i, O)[2]],
        });
      const table = {};
      while (!table[0] || !table[1]) {
        const i = await recit.un(
          [0, 1].filter((q) => !table[q]).map(quoi),
          table[0] || table[1] ? 'Et l’autre ?' : 'Frappez les deux cloches de la brouette.',
          lieu(table[0] ? 1 : 0),
        );
        recit.but(null);
        table[i] = 1;
        const g = coup(i);
        await recit.attend(1.15);
        if (i) {
          recit.crie('maitre', 'Oui ? Entrez !', 2.8);
        }

        await g;
        await recit.attend(0.5);
        await recit.dit('aude', i ? 'Grande, elle parle.' : 'Petite, elle chante.');
        recit.tait();
      }

      await recit.dit(
        'josse',
        'Moi, je fais la voix qu’on me demande. Demandez à ceux qui l’entendront.',
      );
      recit.tait();
      await recit.besoins(
        '9',
        [
          {
            k: 'maitre',
            qui: 'maitre',
            nom: 'Parler au maître',
            but: 'Le maître est sur le banc. Il attend que quelqu’un entre.',
            async fait() {
              const r = await recit.choix('maitre', 'On a frappé, non ? J’ai dit d’entrer.', [
                'C’était une cloche.', 'Je suis entré.',
              ]);
              await recit.dit(
                'maitre',
                r ? 'Bien. Il y a de la place, sur le banc.' : 'Ah. Alors elle est forte.',
              );
              await recit.dit(
                'maitre',
                'Les merles, je ne les entends plus. Les charrettes, encore.',
              );
            },
          },
          {
            k: 'perrin',
            qui: 'perrin',
            nom: 'Parler à Perrin',
            but: 'Perrin regarde pousser son tilleul.',
            async fait() {
              await recit.dits(
                ['perrin', 'De ma vigne, j’entends le tonnerre. Les enfants qui crient, jamais.'],
                ['perrin', 'C’est même pour ça que j’ai pris une vigne.'],
              );
            },
          },
          {
            k: 'thibaud',
            qui: 'thibaud',
            nom: 'Parler à Thibaud',
            but: 'Thibaud vous attend, devant les portes.',
            async fait() {
              await recit.dits(
                ['thibaud', 'Et qui va la sonner, votre cloche ? Moi. Tous les matins.'],
                ['thibaud', 'Une petite, je la sonne seul. Une grande, il faudra être trois.'],
              );
            },
          },
        ],
        { txt: 'Demandez aux gens ce qu’ils entendent encore.' },
      );
      recit.apprend('voix');
      await recit.attend(0.5);
      await recit.rejoint('josse', 'Retournez voir Josse, et ses deux cloches.');
      await recit.dit('josse', 'Alors ? Frappez celle qu’il vous faut.');
      recit.tait();
      let c = null;
      while (c == null) {
        const i = await recit.un(
          [quoi(0), quoi(1)],
          'Quelle voix, pour la tour ? Frappez-la.',
          lieu(1),
        );
        recit.but(null);
        await coup(i);
        await recit.attend(0.4);
        if (
          !(await recit.choix(
            'josse',
            i ? 'La grande. Elle pèsera soixante hommes.' : 'La petite. Elle pèsera vingt hommes.',
            ['Celle-là.', 'Je frappe encore.'],
          ))
        ) {
          c = i;
        }
      }

      partie.choix.voix = c ? 0 : 1;
      await recit.dit('aude', c ? 'Sans compter la corde.' : 'On la montera avant midi.');
      await recit.dit('josse', 'Il me faut un trou, de la terre et du crottin.');
      recit.tait();
      await recit.attend(0.4);
      recit.crie('perrin', 'Un trou ? J’arrive !', 3);
      recit.personnages.perrin.va(w - 14.6, 5.4, { a: [w - 17, 1.3], vite: 1 });
      await recit.attend(2.2);
      await recit.rejoint('jehanne', 'Jehanne attend votre signe pour commencer.');
      while (
        await recit.choix('jehanne', 'On commence, maître ?', ['On commence.', 'Pas encore.'])
      ) {
        await recit.dit('jehanne', 'Prenez votre temps. Perrin a déjà pris sa pelle.');
        recit.tait();
        await recit.attend(1);
        await recit.rejoint('jehanne', 'Prévenez Jehanne quand vous serez prêt.', 'Lui parler');
      }

      recit.tait();
      await recit.attend(0.6);
    },

    // ── La terre ────────────────────────────────────────────────────────────
    {
      avant:
        'Une cloche se fait dehors, au pied de sa tour. Finie, elle est trop lourde pour voyager. En mai, Perrin creuse, Josse pétrit, et Aude commande.',
      async joue(recit) {
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        const partie = recit.partie;
        const w = scene.w;
        const T = scene.t;
        const [tx, tz] = scene.T;
        const [px, pz] = scene.P;
        const josse = recit.personnages.josse;
        const acteur = recit.personnages.aude;
        const [ax, az] = scene.au;
        await recit.attend(1.2);
        await recit.rejoint('perrin', 'Perrin vous appelle, au bord de sa fosse.');
        await recit.dits(
          ['perrin', 'Regardez-moi ça. Rond.', { montre: [px, GND - 0.6, pz] }],
          ['perrin', 'C’est mon dernier trou. Je l’ai soigné.'],
        );
        recit.tait();
        await recit.rejoint('aude', 'Aude vous attend, les mains dans la terre.');
        await recit.dits(
          [
            'aude',
            'Papa fait trois cloches, l’une sur l’autre. Une en terre, une en suif, une en terre.',
          ],
          ['aude', 'Après, on chauffe. Le suif s’en va, et le bronze prend sa place.'],
          [
            'aude',
            'Mais d’abord, il manque le crottin. Ne faites pas cette tête.',
            { montre: [scene.cr[0], GND + 0.3, scene.cr[1]] },
          ],
        );
        recit.tait();
        await recit.agit(
          [ax, GND + 0.35, az],
          'Mêler la terre',
          'Mettez du crottin dans la terre de Josse.',
          { ic: 'main', r: 1.5 },
        );
        recit.but(null);
        const point = devant(recit, ax, GND + 0.3, az, 1.16, { h: 1.52, a: atan2(-1, 0.55) });
        await recit.attend(0.8);
        for (let i = 0; i < 2; i++) {
          await recit.toc(i ? 'Encore' : 'Verser', 'main');
          await verse(
            recit,
            'panier',
            [scene.cr[0], GND + 0.1, scene.cr[1]],
            [ax, GND + 0.16, az],
            point,
            [0.34, 0.27, 0.14],
            (v) => {
              scene.pa.oriente(ax, GND + 0.1, az, scene.pa.m.quaternion, {
                x: 1 + 0.1 * (i + v),
                y: 1 + 0.22 * (i + v),
                z: 1 + 0.1 * (i + v),
              });
            },
          );
          if (!i) {
            recit.personnages.thibaud.va(ax + 2.1, az - 1.5, { a: [ax, az], vite: 1 });
          }
        }

        recit.crie('aude', 'La terre seule se fend en séchant. Avec le crottin, elle respire.', 5);
        await gache(recit, ax, GND + 0.1, az, point, 3, 'Mêlez bien le tout.');
        joueur.defige(point.x, point.z);
        await recit.attend(0.3);
        await recit.dits(
          ['thibaud', 'C’est du crottin ? Dans la cloche de Notre-Dame ?'],
          ['aude', 'Ça brûle avant d’être bénit.'],
        );
        recit.tait();
        recit.personnages.thibaud.va(w - 10.6, -4.6, { a: scene.T });
        await recit.rejoint('josse', 'Josse vous attend, près de sa cloche de terre.');
        josse.tourne([joueur.x, joueur.z]);
        await recit.dits(
          ['josse', 'Mon père tournait ses cloches couchées, comme une broche.'],
          ['josse', 'Moi, je laisse la cloche tranquille. C’est la planche qui tourne. Poussez.'],
        );
        recit.tait();
        josse.va(tx - 3.1, tz + 1.5, { a: scene.T });
        acteur.va(tx - 2.9, tz - 1.9, { a: scene.T, vite: 1 });
        {
          const p = T.au(T.rj, 0.9, -0.1);
          await recit.agit(
            [p[0], p[1], p[2]],
            'Pousser la planche',
            'Prenez la barre de la planche.',
            {
              ic: 'main',
              r: 1.6,
            },
          );
          recit.but(null);
          let compte = 0;
          const D = [
            'Le ventre d’abord. Doucement, il est chatouilleux.',
            'Un tour pour l’ôter, un tour pour lisser.', 'Encore un. Papa regarde.',
          ];
          await trousse(recit, T, 2, 'Poussez la planche, tout autour.', {
            fn: (v) => {
              if (compte < 3 && v > [0.22, 0.85, 1.35][compte]) {
                recit.crie('aude', D[compte++], 3.2);
              }
            },
          });
        }

        await recit.attend(0.4);
        josse.tourne(scene.T);
        await recit.dit('josse', 'Ronde. Je ne l’entends pas, mais je la vois.');
        recit.tait();
        await recit.attend(0.4);
        await recit.ellipse(
          'La terre sèche. Dessus, on met du suif, et on retourne la planche. En trois semaines la cloche est là, toute blanche. Elle sent la chandelle.',
          async () => {
            monde.jourFixe = 163;
            recit.sauvegarde.date(scene.an, 0.45);
            T.planche(false);
            T.c.montre(false);
            scene.c = new Cloche(monde, scene.R, { mode: 1 });
            recit.choses.push(scene.c);
            scene.c.pose(tx, GND + 0.16, tz, 2.3);
            scene.pa.montre(false);
            joueur.pose(tx - 5.6, tz + 1.4, scene.T);
            const pers = scene.pers;
            recit.personnages.josse.p.fade = 0;
            pers('josse', tx - 2.6, tz + 1.8, [tx - 5, tz + 1]);
            pers('aude', tx - 2.7, tz - 1.5, [tx - 5, tz + 1]);
            pers('jehanne', tx - 4.2, tz - 2.4, scene.T);
            pers('thibaud', tx - 1.4, tz - 3.6, scene.T);
            pers('ameline', tx - 2.9, tz - 3.9, scene.T);
            pers('maitre', tx - 5.4, tz - 1.6, scene.T);
            pers('perrin', px - 1.9, pz - 1.4, scene.T);
          },
          { h: 10.9 },
        );
        await recit.rejoint('aude', 'Aude garde la cloche blanche.');
        await recit.dits(
          ['aude', 'Ne respirez pas trop près. Elle fond.'],
          ['jehanne', 'Il lui faut un nom. Sans nom, on ne sait pas qui appelle.'],
          ['ameline', 'Pas le mien. On me crierait dessus tous les matins.'],
        );
        recit.tait();
        await recit.dits(
          ['thibaud', 'Marie. C’est l’usage. J’en connais quarante.'],
          ['maitre', 'Oudarde. Il disait que le soleil repasse.'],
        );
        recit.tait();
        await recit.attend(0.3);
        const nom = (partie.choix.nom = await recit.choix(
          'jehanne',
          'Alors, maître ? Comment on l’appelle ?',
          ['Oudarde.', 'Ameline.', 'Marie.'],
        ));
        await recit.dit(
          ['maitre', 'ameline', 'thibaud'][nom],
          [
            'Elle sera toujours en avance.', 'Colin ! … Bon. Mais pas avant six heures.',
            'Quarante et une.',
          ][nom],
        );
        recit.tait();
        await recit.rejoint('josse', 'Josse a préparé les lettres, en cire.');
        josse.tourne([joueur.x, joueur.z]);
        await recit.dit(
          'josse',
          'Oudarde ai nom, Josse me fit. Posez, moi j’ai de trop gros doigts.'.replace(
            'Oudarde',
            NOMS[nom].n,
          ),
        );
        recit.tait();
        josse.va(tx - 2.2, tz + 2.6, { a: scene.T });
        const tx0 = devise(nom);
        const nombre = NOMS[nom].t.length;
        const fins = [2 + nombre + 2, 2 + nombre + 14, tx0.length];
        await lettres(
          recit,
          scene.c,
          [tx0, NOMS[nom].e],
          fins,
          'Posez les lettres sur le suif, une par une.',
        );
        await recit.attend(0.3);
        {
          const r = scene.c.nomme(tx0, NOMS[nom].e);
          const u = 1 - r.X[NOMS[nom].e];
          const e = scene.c.peau(u, 1.42, 0.55);
          const v = scene.c.peau(u, 1.42, 0);
          joueur.fige([e[0], e[1] + 0.06, e[2]], v, 1.3);
          await recit.attend(1.5);
          recit.jeu.son('appel');
          await recit.dit('aude', 'Il y en a une qui dort la tête en bas.');
          const lettre = (partie.choix.lettre = await recit.choix('aude', 'On la réveille ?', [
            'On la redresse.', 'Qu’elle dorme.',
          ]));
          if (!lettre) {
            recit.jeu.son('pose');
            scene.c.nomme(tx0, -1);
            await recit.attend(0.7);
            await recit.dit('josse', 'Bien. Bien droite.');
          } else {
            await recit.dits(['josse', 'Personne ne la verra, là-haut.'], ['aude', 'Les pigeons.']);
          }

          recit.tait();
          const d = scene.c.peau(u, 1.42, 1.3);
          joueur.defige(d[0], d[2]);
        }

        await recit.attend(0.4);
        await recit.rejoint('josse', 'Josse attend votre signe.');
        josse.tourne([joueur.x, joueur.z]);
        while (
          await recit.choix('josse', 'On l’habille de terre, et on la descend. Prêt ?', [
            'On la descend.', 'Pas encore.',
          ])
        ) {
          await recit.dit('josse', 'Regardez-la bien. Elle ne sera plus jamais blanche.');
          recit.tait();
          await recit.attend(1);
          await recit.rejoint('josse', 'Prévenez Josse quand vous serez prêt.', 'Lui parler');
        }

        recit.tait();
        await recit.attend(0.6);
      },
    },

    // ── Quatre pour un ──────────────────────────────────────────────────────
    {
      avant:
        'Juillet. Le moule est au fond du trou, vidé de son suif. À côté, Josse a bâti un four plus haut que lui. Reste à savoir ce qu’on y met.',
      async joue(recit) {
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        const partie = recit.partie;
        const B = scene.ba;
        const point = scene.fr;
        const josse = recit.personnages.josse;
        const table = {};
        await recit.attend(1.2);
        await recit.rejoint('josse', 'Josse a pendu trois barres. Allez voir.');
        josse.tourne([joueur.x, joueur.z]);
        await recit.dits(
          ['josse', 'Une cloche, c’est du cuivre, et un peu d’étain. Tout est dans le peu.'],
          ['josse', 'J’en ai fondu trois. Frappez. Moi, je regarde votre tête.'],
        );
        recit.tait();
        const NM = ['Frapper la rouge', 'Frapper la dorée', 'Frapper la blanche'];
        const DJ = [
          'Huit parts de cuivre, une part d’étain.', 'Quatre parts de cuivre, une part d’étain.',
          'Deux parts de cuivre, une part d’étain.',
        ];
        const DA = ['Elle tousse.', 'Celle-là, elle chante.', 'Oh ! Elle chante encore plus haut.'];
        const coup = (i, son, fn) =>
          tape(recit, B.pt(i), 1, null, {
            a: B.a,
            tout: 1,
            d: 0.92,
            h: 1.48,
            son,
            fn,
            vue: [B.x, GND + 1.12, B.pt(i)[2] * 0.7 + B.z * 0.3],
          });
        const nb = () => Object.keys(table).length;
        while (nb() < 3) {
          const i = await recit.un(
            [0, 1, 2]
              .filter((q) => !table[q])
              .map((q) => ({ ou: () => B.pt(q), nom: NM[q], cle: q, ic: 'frappe', r: 1.35 })),
            nb() ? 'Et les autres ?' : 'Frappez les trois barres.',
            () => B.pt([0, 1, 2].find((q) => !table[q])),
          );
          recit.but(null);
          table[i] = 1;
          await coup(i, 'barre' + i, () => B.pousse(i, 2.4));
          await recit.attend(0.5);
          await recit.dit('josse', DJ[i]);
          await recit.dit('aude', DA[i]);
          recit.tait();
          if (i === 2) {
            await recit.agit(
              () => B.pt(2),
              'Frapper encore',
              'Encore un coup sur la blanche, pour voir.',
              { ic: 'frappe', r: 1.35 },
            );
            recit.but(null);
            await coup(2, 'casse', () => B.casse());
            await recit.attend(0.6);
            await recit.dits(
              ['aude', 'Elle chantait bien, pourtant.'],
              ['josse', 'Trop d’étain, c’est du verre.'],
            );
            recit.tait();
          }
        }

        recit.apprend('bronze');
        await recit.attend(0.6);
        await recit.rejoint('aude', 'Aude ramasse les morceaux.');
        await recit.dits(
          [
            'aude',
            'L’autre fois, c’était une bonne barre. Il l’a mise chaude dans l’eau, pour aller plus vite. Clac.',
          ],
          ['josse', 'J’étais jeune.'],
          ['aude', 'C’était l’an dernier.'],
        );
        recit.tait();
        recit.apprend('froid');
        await recit.attend(0.5);
        recit.crie('jehanne', 'Maître ! Les gens ont apporté du bronze.', 3.2);
        await recit.attend(1.4);
        const F = () => [point.x, GND + 1.35, point.z];
        const sn = (f, v, l) => recit.jeu.son_?.sonne(f, { v, long: l, ou: F(), portee: 30 });
        const porte = async (o, nom, txt, son) => {
          recit.tient(o);
          await recit.agit(F, nom, txt, { ic: 'pose', r: 2.2 });
          recit.but(null);
          await enfourne(recit, point, o, { froid: son });
        };

        await recit.besoins(
          '9',
          [
            {
              k: 'pot',
              qui: 'ameline',
              nom: 'Parler à Ameline',
              but: 'Ameline a posé sa marmite par terre. Elle ne la quitte pas.',
              async fait() {
                await recit.dit(
                  'ameline',
                  'Elle a fait soixante ans de soupe. Elle peut bien faire une note.',
                );
                recit.tait();
                await porte(
                  scene.pot,
                  'La mettre au four',
                  'Portez la marmite d’Ameline au four.',
                  () => {
                    recit.jeu.son('clair');
                    sn(415, 0.5, 0.5);
                  },
                );
                recit.crie('perrin', 'Et la soupe, ce soir ?', 3);
              },
            },
            {
              k: 'diner',
              qui: 'thibaud',
              nom: 'Parler à Thibaud',
              but: 'Thibaud cache quelque chose dans sa manche.',
              async fait() {
                await recit.dit('thibaud', 'C’est la cloche du dîner. C’est dire si j’y crois.');
                recit.tait();
                const o = recit.suit(clochette(monde, 0.085));
                o.tenue = TENUES.clochette;
                await porte(o, 'La mettre au four', 'Portez la cloche du dîner au four.', () =>
                  sn(1396, 0.7, 0.8),
                );
                recit.crie('thibaud', 'J’ai déjà faim.', 3);
              },
            },
            {
              k: 'grelot',
              qui: 'oudin',
              nom: 'Parler à Oudin',
              but: 'Le fils de Jehanne attend, le poing fermé.',
              async fait() {
                await recit.dit('oudin', 'C’est mon grelot. Tout seul, il ne sonne pas fort.');
                recit.tait();
                await porte(
                  recit.suit(grelot(monde)),
                  'Le mettre au four',
                  'Portez le grelot d’Oudin au four.',
                  () => sn(2637, 0.35, 0.25),
                );
                recit.crie('oudin', 'Maintenant, on va l’entendre.', 3);
              },
            },
          ],
          { txt: 'Des gens ont apporté du bronze pour la cloche.' },
        );
        await recit.attend(0.5);
        josse.va(scene.tb.x - 1.6, scene.tb.z - 0.3, { a: [scene.tb.x, scene.tb.z - 1.2] });
        await recit.rejoint('josse', 'Josse compte le cuivre, sur la table.');
        josse.tourne([joueur.x, joueur.z]);
        await recit.dits(
          ['josse', 'Huit pains de cuivre. L’étain vient d’Angleterre, et il se fait payer.'],
          ['josse', 'Combien de pains d’étain ? C’est vous, le maître.'],
        );
        recit.tait();
        await recit.agit(
          scene.tb.au(0, 0.85, 0.1),
          'Compter l’étain',
          'Comptez l’étain, devant les pains de cuivre.',
          { ic: 'main', r: 1.5 },
        );
        recit.but(null);
        const etain = (partie.choix.etain = await scene.tb.joue(
          'Huit pains de cuivre. Et combien d’étain ?',
        ));
        partie.choix.bronze = etain < 2 ? 0 : etain > 2 ? 2 : 1;
        await recit.dit(
          'josse',
          ['', 'Un pain.', 'Deux pains.', 'Trois pains.', 'Quatre pains.', 'Cinq pains.'][etain] +
            ' Bien. C’est vous qui l’écouterez.',
        );
        recit.tait();
        await recit.attend(0.5);
        await recit.rejoint('jehanne', 'Jehanne attend votre signe.');
        while (
          await recit.choix(
            'jehanne',
            'On allumera la nuit. Josse dit que le feu se lit mieux dans le noir. Prêt ?',
            ['À cette nuit.', 'Pas encore.'],
          )
        ) {
          await recit.dit('jehanne', 'Reposez-vous. La nuit sera longue, et chaude.');
          recit.tait();
          await recit.attend(1);
          await recit.rejoint('jehanne', 'Prévenez Jehanne quand vous serez prêt.', 'Lui parler');
        }

        recit.tait();
        await recit.attend(0.6);
      },
    },

    // ── La coulée ───────────────────────────────────────────────────────────
    {
      avant:
        'La fosse est rebouchée. Depuis midi, le four gronde. La nuit est tombée, et personne en ville n’a envie de dormir.',
      async joue(recit) {
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        const partie = recit.partie;
        const fr = scene.fr;
        const fo = scene.fo;
        const D = scene.ro;
        const josse = recit.personnages.josse;
        const aude = recit.personnages.aude;
        const perrin = recit.personnages.perrin;
        const sol = (q) => fr.au(...q);
        await recit.attend(1.4);
        recit.crie('thibaud', 'Un chanoine, c’est plein d’air !', 3.5);
        await recit.rejoint('josse', 'Josse vous attend, près du four.');
        josse.tourne([joueur.x, joueur.z]);
        await recit.dits(
          ['josse', 'Le feu est presque prêt. La terre, non. Elle est molle.'],
          ['josse', 'Le bronze pousse. Si la terre cède, le moule s’ouvre, et on a une flaque.'],
          ['aude', 'Il faut la tasser. Papa a une méthode.'],
        );
        recit.tait();
        await recit.attend(0.3);
        await recit.dit('perrin', 'C’est mon dernier trou. Je veux bien danser dessus.', {
          loin: 1,
        });
        recit.tait();
        {
          const q = D.place(0);
          await recit.agit(
            [q[0], GND + 0.9, q[1]],
            'Entrer dans la ronde',
            'On vous garde une place, sur la fosse.',
            { ic: 'marche', r: 1.5 },
          );
          recit.but(null);
          let e = 0;
          const b = 0.27 / fo.h;
          await danse(recit, D, 15, 'Dansez. La terre se tasse sous les pieds.', (v) => {
            D.y = -0.27 * v;
            fo.comble(1 - b * v);
            if (!e && v > 0.25) {
              e = 1;
              recit.crie('mahaut', 'Cette fois, on regarde ses pieds.', 3.2);
            } else if (e === 1 && v > 0.62) {
              e = 2;
              recit.crie('aude', 'Papa tape à côté. Il n’entend pas la chanson.', 3.4);
            }
          });
          D.fini();
          await recit.attend(0.4);
          await recit.dit('perrin', 'Un pied de moins. Et moi, vingt ans de moins.');
          recit.tait();
          perrin.fait('pelle', 'SHOVEL');
          for (let i = 0; i < 3; i++) {
            recit.jeu.son('terre');
            for (let j = 0; j < 5; j++) {
              monde.fx.puff(
                scene.P[0] + (random() - 0.5) * 2,
                GND,
                scene.P[1] + (random() - 0.5) * 2,
                0.6,
                [0.42, 0.33, 0.22],
                [0, 0.25, 0],
                1.2,
              );
            }

            await recit.anime(0.8, (v) => {
              fo.comble(1 - b * (1 - (i + v) / 3));
            });
          }

          perrin.fait('repos');
          scene.pn.montre(false);
          fr.r.montre(true);
          recit.jeu.son('argile');
        }

        const va = (acteur, q, v) => {
          const [x, , z] = sol(q);
          return acteur.va(x, z, { a: v || scene.P });
        };

        va(josse, [3.7, 0, -1.35], sol([0, 0, 0]));
        va(aude, [3.6, 0, 0.35], sol([0, 0, 0]));
        va(recit.personnages.jehanne, [1.9, 0, 2.5]);
        perrin.va(scene.P[0] - 0.4, scene.P[1] + 2.9, { a: scene.P });
        recit.personnages.mahaut.va(scene.P[0] + 1.2, scene.P[1] + 2.7, { a: scene.P });
        recit.personnages.gilles?.va(scene.P[0] + 2.2, scene.P[1] + 2.0, { a: scene.P });
        if (partie.choix.voix !== 1) {
          recit.personnages.oudin.va(...scene.b.a2(-1.25, 0.1), { a: scene.b.a });
        }

        {
          await recit.attend(0.6);
          const o = scene.tb.et[0];
          await recit.prend(o, 'Prendre l’étain', 'Prenez l’étain, sur la table.');
          await recit.dits(
            ['aude', 'La flamme est jaune. Quand elle verdit, le cuivre est fondu.', { libre: 1 }],
            ['aude', 'L’étain, c’est à la fin. Il brûle vite.', { libre: 1 }],
          );
          recit.tait();
          let v = 0;
          let t = 0;
          let e = 0;
          const f = recit.chaque((dt) => {
            t += dt;
            const q = t > 11 ? 7 : t > 8 ? 3 : 0;
            if (q !== v) {
              v = q;
              fr.flammes(q > 3 ? 1.15 : 1, q);
            }

            if (e < 1 && t > 22) {
              e = 1;
              recit.crie('aude', 'Elle est verte, non ?', 3);
            }
          });
          for (let i = 0; ; i++) {
            await recit.agit(
              () => [fr.x, GND + 1.35, fr.z],
              'Jeter l’étain',
              'Jetez l’étain quand la flamme sera verte.',
              { ic: 'pose', r: 2.2 },
            );
            if (v > 3) {
              break;
            }

            recit.crie(
              'josse',
              ['Pas encore. Elle est jaune.', 'Patience.', 'Regardez-la bien.'][i % 3],
              2.4,
            );
            await recit.attend(1.5);
          }

          f();
          recit.but(null);
          await enfourne(recit, fr, o, { vif: 1.1 });
          for (let i = 1; i < scene.et; i++) {
            const q = scene.tb.et[i];
            recit.tient(q);
            await recit.toc('Encore un', 'pose');
            await enfourne(recit, fr, q, { vif: 1.1, fort: 1.2 });
          }
        }

        await recit.dit('josse', 'Maintenant ! Percez !', { loin: 1 });
        recit.tait();
        await recit.agit(
          sol([0, 0.42, 0.1]),
          'Prendre la barre',
          'Percez le bouchon du four, vite.',
          {
            ic: 'main',
            r: 1.5,
          },
        );
        recit.but(null);
        const dit = (e) => {
          if (e === 'mi') {
            recit.crie('josse', 'D’un seul trait ! Elle a soif !', 2.8);
          }

          if (e === 'gronde') {
            recit.crie('josse', 'Je l’entends. Par les pieds !', 3);
          }

          if (e === 'plein') {
            recit.crie('aude', 'Elle est pleine ! Lâchez !', 2.4);
          }

          if (e === 'encore') {
            recit.crie('josse', 'Encore ! Elle n’est pas pleine !', 2.4);
          }

          if (e === 'deborde') {
            recit.crie('aude', 'Lâchez ! Elle recrache !', 2.4);
          }
        };

        const r = await coule(
          recit,
          fr,
          3,
          ['Enfoncez le bouchon du four.', 'Tenez : tant que vous tenez, le bronze coule.'],
          dit,
        );
        partie.choix.fossette = r.bave ? 1 : 0;
        const q = sol([-0.1, 0, 1.5]);
        joueur.defige(q[0], q[2]);
        {
          const value = G.uFeu.value;
          const w0 = value.w;
          recit.anime(
            14,
            (v) => {
              value.w = lerp(w0, 0.45, v);
              fr.monte(1, lerp(1, 0.12, v));
            },
            false,
          );
        }

        await recit.attend(0.9);
        await recit.dit('jehanne', 'Regardez les statues. On dirait qu’elles ont chaud.', {
          montre: [scene.w - 1.6, 3.3, 2.0],
        });
        recit.tait();
        await recit.attend(1.6);
        await recit.rejoint('josse', 'Josse a posé la main sur la terre.');
        josse.tourne([joueur.x, joueur.z]);
        await recit.dits(
          ['josse', 'Elle est dedans.'],
          ['aude', 'Il l’a entendue. C’est la première fois depuis longtemps.'],
        );
        recit.tait();
        await recit.attend(0.5);
        await recit.rejoint('jehanne', 'Jehanne reste là, à regarder la terre.');
        while (
          await recit.choix('jehanne', 'Et maintenant ? On va dormir ?', [
            'On va dormir.', 'Je reste encore un peu.',
          ])
        ) {
          await recit.dit('jehanne', 'Moi non plus, je n’ai pas envie de rentrer.');
          recit.tait();
          await recit.attend(1);
          await recit.rejoint(
            'jehanne',
            'Prévenez Jehanne quand vous voudrez dormir.',
            'Lui parler',
          );
        }

        recit.tait();
        await recit.attend(0.6);
      },
    },

    // ── Trois jours ─────────────────────────────────────────────────────────
    {
      avant:
        'Le matin. La ville s’est couchée tard. Au pied de la tour, la terre fume encore un peu.',
      async joue(recit) {
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        const partie = recit.partie;
        const [px, pz] = scene.P;
        const [tx, tz] = scene.T;
        const josse = recit.personnages.josse;
        const aude = recit.personnages.aude;
        const perrin = recit.personnages.perrin;
        await recit.attend(1.4);
        await recit.rejoint('perrin', 'Perrin dort sur la fosse. Allez voir.', 'Réveiller Perrin');
        await recit.dits(
          ['perrin', 'Je ne dors pas. Je surveille.'],
          ['perrin', 'À mon âge, une terre chaude, ça ne se refuse pas.'],
        );
        recit.tait();
        {
          const p = [px - 0.55, GND + 0.02, pz - 0.45];
          await recit.agit(p, 'Toucher la terre', 'Posez la main sur la terre.', { r: 1.7 });
          recit.but(null);
          const angle = atan2(joueur.x - p[0], joueur.z - p[2]);
          joueur.fige([p[0] + sin(angle) * 0.62, GND + 0.98, p[2] + cos(angle) * 0.62], p, 0.7);
          await recit.attend(0.6);
          await touche(recit, p[0], p[1] + 0.02, p[2], [-sin(angle), -cos(angle)], 1.5, [
            -cos(angle), 0.1, sin(angle),
          ]);
          joueur.defige(p[0] + sin(angle) * 1.3, p[2] + cos(angle) * 1.3);
          await recit.dit('aude', 'C’est tiède ? Dessous, elle est encore rouge.');
          recit.tait();
        }

        recit.personnages.jehanne.va(px + 0.9, pz - 3.3, { a: [px, pz - 2], vite: 1 });
        recit.personnages.thibaud.va(px + 2.3, pz - 3.5, { a: [px, pz - 2], vite: 1 });
        await recit.attend(1.2);
        recit.crie('thibaud', 'Maître ! L’évêque !', 2.6);
        await recit.attend(1.6);
        await recit.rejoint('thibaud', 'Thibaud arrive en courant, avec Jehanne.');
        await recit.dits(
          ['thibaud', 'L’évêque passe demain. Il veut l’entendre. Elle est faite, non ?'],
          ['josse', 'On me presse ? Je n’entends pas.'],
          ['perrin', 'Moi, j’ai déjà ma pelle.'],
        );
        recit.tait();
        const froid = (partie.choix.froid = await recit.choix(
          'jehanne',
          'Alors, maître ? On la sort quand ?',
          ['Quand elle sera froide.', 'Ce matin. On creuse.'],
        ));
        recit.tait();
        if (froid) {
          perrin.fait('repos');
          perrin.va(px - 1.5, pz + 1.3, { a: scene.P });
          await recit.dit('perrin', 'Ah. Bon. Je me levais, justement.');
          recit.tait();
          const p = [px + 0.35, pz - 0.55];
          await recit.agit([p[0], GND + 0.3, p[1]], 'Bêcher', 'Aidez Perrin à rouvrir la fosse.', {
            r: 1.7,
          });
          recit.but(null);
          await beche(recit, p[0], p[1], 'Rouvrez la fosse. La terre est chaude, dessous.', 3);
          await recit.attend(0.5);
          recit.jeu.son('clac');
          monde.shake = 0.05;
          for (let i = 0; i < 6; i++) {
            monde.fx.puff(
              px + (random() - 0.5) * 1.6,
              GND,
              pz + (random() - 0.5) * 1.6,
              0.7,
              [0.75, 0.74, 0.7],
              [0, 0.5, 0],
              2.2,
            );
          }

          for (const A of [
            perrin, recit.personnages.jehanne, recit.personnages.thibaud, recit.personnages.aude,
          ]) {
            A.vise = [px, GND, pz];
          }

          await recit.attend(2.6);
          await recit.dit('josse', 'Qu’est-ce que vous avez, tous ?');
          await recit.dit('aude', 'Rien, papa.');
          recit.tait();
          await recit.attend(0.9);
          for (const A of [
            perrin, recit.personnages.jehanne, recit.personnages.thibaud, recit.personnages.aude,
          ]) {
            A.vise = null;
          }
        } else {
          await recit.dit('thibaud', 'Et je lui montre quoi, moi, demain ? Un tas de terre ?');
          recit.tait();
          await recit.attend(0.5);
        }

        await recit.ellipse(
          froid
            ? 'À midi, la cloche est dehors. On la pend au pied de la tour, dans son manteau de terre brûlée. Personne ne dit rien.'
            : 'Trois jours. Perrin a dormi trois nuits sur la fosse. L’évêque est passé, et il a béni un tas de terre. Puis on a sorti la cloche.',
          async () => {
            if (!froid) {
              monde.jourFixe = 204;
            }

            monde.pose = 1;
            scene.fo.comble(0);
            scene.fr.monte(0, 0);
            const o = pendue(recit, { croute: 1 });
            joueur.pose(tx - 5.0, tz + 0.6, scene.T);
            const p = (pers) => recit.personnages[pers];
            josse.p.fade = 0;
            scene.pers('josse', tx - 1.3, tz - 2.2, scene.T);
            scene.pers('aude', tx - 2.7, tz - 2.5, [tx - 5, tz]);
            scene.pers('jehanne', tx - 3.0, tz + 2.5, scene.T);
            scene.pers('perrin', tx - 1.7, tz + 2.8, scene.T);
            scene.pers('thibaud', tx + 1.5, tz + 3.1, scene.T);
            scene.pers('gilles', scene.w - 12.4, -1.6, [scene.w, 9]);
            scene.pers('oudin', ...scene.b.a2(-1.25, 0.1), scene.b.a);
            void o;
            void p;
            recit.foule(
              [
                ['femme', -3.6, 4.2, scene.T], ['bourgeois', -5.2, 4.0, scene.T],
                ['manant', -4.4, -3.6, scene.T], ['femme', -5.8, -2.8, scene.T],
                ['macon', -3.2, -4.6, scene.T], ['enfant', -6.4, 2.8, scene.T],
                ['moine', 2.6, -3.2, scene.T],
              ].map(([r, x, z, a]) => [r, tx + x, tz + z, a]),
              [tx, GND + 1.6, tz],
              'voir',
            );
          },
          { h: 16.6 },
        );
        await recit.rejoint('josse', 'Josse vous attend, près de la cloche.');
        josse.tourne([joueur.x, joueur.z]);
        await recit.dit(
          'josse',
          'Elle a encore son manteau. Ôtez-le-lui. Franchement, elle ne craint rien.',
        );
        recit.tait();
        const o = scene.c;
        const face = o.face;
        const L = [
          [face + 0.1, 0.42], [face + 0.11, 1.22], [face, 1.3], [face - 0.01, 0.5],
          [face - 0.11, 1.25], [face - 0.12, 0.4],
        ];
        await recit.agit(
          () => o.peau(face, 0.8),
          'Casser la croûte',
          'Cassez la terre brûlée, au maillet.',
          { ic: 'frappe', r: 1.7 },
        );
        recit.but(null);
        const e = await decroute(recit, o, L, 'Cassez la terre brûlée, tout autour.', {
          fn: (i) => {
            o.ecroute(face + 0.5 + 0.12 * ((i % 3) - 1), i < 3 ? 0.5 : 1.3, 0.9);
            if (i === 1) {
              recit.crie('perrin', 'De l’or ! … Ah non. Mieux.', 3);
            }

            if (i === 4) {
              recit.crie('aude', 'Les lettres ! Elles sont toutes là.', 3);
            }
          },
        });
        for (let i = 0; i < 60; i++) {
          o.ecroute((i * 0.37) % 1, 0.15 + ((i * 0.61) % 1.7), 0.5);
        }

        await recit.anime(1.6, (v) => {
          o.u.uA.value.z = lerp(0.3, 0.82, v);
        });
        e.fin();
        await recit.attend(0.3);
        josse.va(tx - 1.0, tz - 1.35, { a: scene.T, geste: 'guide' });
        if (partie.choix.fossette) {
          await recit.dits(
            ['aude', 'Elle a une fossette, sur l’épaule.'],
            ['josse', 'Quelqu’un a tenu la barre un peu longtemps.'],
          );
          recit.tait();
        }

        await recit.agit(
          () => o.peau(face, 0.13),
          'La faire sonner',
          'Toute la ville attend. Frappez-la.',
          { ic: 'frappe', r: 1.7 },
        );
        recit.but(null);
        for (const id of ['jehanne', 'perrin', 'thibaud', 'aude']) {
          recit.personnages[id].vise = [tx, GND + 1.4, tz];
        }

        const st = sorte(recit);
        const sn = (i) => {
          if (st === 2 && i) {
            recit.jeu.son('casse');
            o.u.uB.value.z = face + 0.035;
            o.u.uA.value.w = 1.3;
          } else {
            if (st === 3) {
              o.u.uB.value.z = face + 0.035;
              o.u.uA.value.w = 1.05;
            }

            sonne(recit);
          }
        };

        const f = await frappe(recit, o, face, { son: () => sn(0) });
        for (const id of ['jehanne', 'perrin', 'thibaud', 'aude']) {
          recit.personnages[id].vise = null;
        }

        if (st === 0) {
          await juste(recit, f);
          await monter(recit);
          return;
        }

        await recit.attend(1.7);
        f.fin();
        if (st === 1) {
          await recit.dits(
            ['josse', 'Elle tousse. Je le vois à vos têtes.'],
            ['aude', 'Un tout petit peu, papa.'],
            ['josse', 'Huit pour un. Elle a manqué d’étain.'],
          );
        }

        if (st === 3) {
          await recit.dits(
            ['thibaud', 'On dirait ma cloche du dîner.'],
            ['josse', 'Elle a fait clac, n’est-ce pas ? Personne n’osait me le dire.'],
          );
        }

        if (st === 2) {
          await recit.dit('aude', 'Oh ! Elle chante haut !');
          await recit.dit('josse', 'Haut ? Encore un coup. Doucement.');
          recit.tait();
          await recit.agit(
            () => o.peau(face, 0.13),
            'Frapper encore',
            'Encore un coup. Doucement.',
            {
              ic: 'frappe',
              r: 1.7,
            },
          );
          recit.but(null);
          const g = await frappe(recit, o, face, { son: () => sn(1) });
          await recit.attend(1.5);
          g.fin();
          await recit.dits(
            ['aude', 'Elle chantait bien, pourtant.'],
            ['josse', 'Trop d’étain. Du verre.'],
          );
        }

        recit.tait();
        await recit.attend(0.5);
        await recit.rejoint('jehanne', 'Jehanne ne dit rien.');
        await recit.choix('jehanne', 'Et maintenant, maître ?', [
          'On recommence.', 'On la casse, et on recommence.',
        ]);
        recit.tait();
        await recit.attend(0.6);
      },
    },

    // ── La refonte : seulement quand la cloche n'a pas sa voix ──────────────
    {
      si: (recit) => (recit.partie.choix.bronze ?? 1) !== 1 || !!recit.partie.choix.froid,
      fait(recit) {
        recit.partie.faits['9refonte'] = 1;
      },
      avant:
        'Le bronze n’est pas rancunier. Une cloche ratée, on la casse, et on en refait une avec les morceaux.',
      async joue(recit) {
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        const partie = recit.partie;
        const [tx, tz] = scene.T;
        const josse = recit.personnages.josse;
        const o = scene.c;
        const face = o.face;
        await recit.attend(1.2);
        await recit.rejoint('josse', 'Josse a sorti la grosse masse.');
        josse.tourne([joueur.x, joueur.z]);
        await recit.dits(
          [
            'josse',
            'C’est au maître de le faire. Visez la fente, et fermez les yeux.'.replace(
              'Visez la fente',
              partie.choix.froid || partie.choix.bronze === 2 ? 'Visez la fente' : 'Visez le bas',
            ),
          ],
          ['aude', 'Lui aussi, il ferme les yeux. Tout le temps.'],
        );
        recit.tait();
        await recit.agit(() => o.peau(face, 0.3), 'Prendre la masse', 'Cassez la cloche.', {
          ic: 'frappe',
          r: 1.7,
        });
        recit.but(null);
        const brisee = new Brisee(recit, o, { alliage: o.u.uA.value.y, poli: 0.82 });
        const f = await frappe(recit, o, face, {
          v: 0.3,
          type: 'masse',
          n: 3,
          txt: 'Trois coups. Francs.',
          son: (i) => {
            if (i < 2) {
              sonne(recit, 0.9, 0.5, 3);
            } else {
              recit.jeu.son('casse');
              recit.jeu.son('ecroule');
            }
          },
          fn: (i) => {
            o.u.uB.value.z = face + 0.035;
            o.u.uA.value.w = 1.3;
            monde.shake = 0.12;
            if (i === 2) {
              brisee.tombe(0.7);
            }
          },
        });
        await recit.attend(1.4);
        f.fin();
        await recit.dit('thibaud', 'On vient de casser une cloche, et personne n’a crié.');
        recit.tait();
        await recit.attend(0.4);
        if ((partie.choix.bronze ?? 1) !== 1) {
          scene.tb = new Compte(recit, tx - 7.2, tz - 1.6, PI);
          recit.jeu.son('pose');
          await recit.rejoint('josse', 'Josse veut recompter l’étain avec vous.');
          josse.tourne([joueur.x, joueur.z]);
          await recit.dit('josse', 'On recompte. Votre carnet s’en souvient, lui.');
          recit.tait();
          josse.va(scene.tb.x - 1.5, scene.tb.z - 0.4, { a: [scene.tb.x, scene.tb.z - 1] });
          await recit.agit(
            scene.tb.au(0, 0.85, 0.1),
            'Recompter',
            'Huit pains de cuivre, sur la table. Recomptez l’étain.',
            { ic: 'main', r: 1.5 },
          );
          recit.but(null);
          const n = await scene.tb.joue('Huit pains de cuivre. Et combien d’étain ?');
          if (n === 2) {
            await recit.dit('josse', 'Quatre pour un. Celle-là, on ne la cassera pas.');
          } else {
            await recit.dit(
              'josse',
              n < 2
                ? 'Encore un. Quatre pour un. Laissez, je le pose.'
                : 'Moins. Quatre pour un. Laissez, je l’ôte.',
            );
          }

          partie.choix.etain = 2;
          recit.tait();
        } else {
          await recit.rejoint('perrin', 'Perrin a quelque chose à vous dire.');
          await recit.dit(
            'perrin',
            'Cette fois, je dors dessus. Trois nuits. Et personne ne me réveille.',
          );
          recit.tait();
        }

        await recit.attend(0.5);
        await recit.ellipse(
          'Il faut tout refaire : la terre, le suif, les lettres, la danse. Un an. Cette fois, on compte bien, et personne ne presse la terre.',
          async () => {
            scene.sain = 1;
            for (const { e } of brisee.L) {
              e.montre(false);
            }

            for (const t of scene.tb ? [scene.tb.t, ...scene.tb.cu, ...scene.tb.et] : []) {
              t.montre(false);
            }

            if (scene.tb) {
              scene.tb.t.d = null;
              scene.tb.t.murs = false;
            }

            partie.faits['9refonte'] = 1;
            recit.sauvegarde.date(scene.an + 1, 0.56);
            monde.jourFixe = 204;
            pendue(recit);
            joueur.pose(tx - 5.0, tz + 0.6, scene.T);
            josse.p.fade = 0;
            scene.pers('josse', tx - 1.0, tz - 1.35, scene.T, 'guide');
            scene.pers('aude', tx - 2.7, tz - 2.5, [tx - 5, tz]);
            scene.pers('jehanne', tx - 3.0, tz + 2.5, scene.T);
            scene.pers('perrin', tx - 1.7, tz + 2.8, scene.T);
          },
          { h: 16.6 },
        );
        await recit.agit(
          () => scene.c.peau(scene.c.face, 0.13),
          'La faire sonner',
          'Un an plus tard. Frappez-la.',
          { ic: 'frappe', r: 1.7 },
        );
        recit.but(null);
        const g = await frappe(recit, scene.c, scene.c.face, { son: () => sonne(recit) });
        await juste(recit, g);
        await monter(recit);
      },
    },

    // ── La montée ───────────────────────────────────────────────────────────
    {
      avant:
        'Septembre. Gilles a sorti une potence par la baie du beffroi, et monté deux grandes roues au pied de la tour.',
      async joue(recit) {
        const scene = recit.scene;
        const joueur = recit.joueur;
        const partie = recit.partie;
        const w = scene.w;
        const L = scene.lv;
        const josse = recit.personnages.josse;
        const grave = partie.choix.voix !== 1;
        const bon = grave ? 6 : 2;
        await recit.attend(1.4);
        await recit.rejoint('gilles', 'Gilles compte ses hommes, devant les roues.');
        await recit.dit(
          'gilles',
          grave
            ? 'Elle pèse soixante hommes. Et moi, j’en ai douze.'
            : 'Elle pèse vingt hommes. Et moi, j’en ai douze.',
        );
        let liste = grave ? [2, 6, 12] : [1, 2, 6];
        for (const NB = { 1: 'Un seul.', 2: 'Deux.', 6: 'Six.', 12: 'Tous les douze.' }; ;) {
          const r = await recit.choix(
            'gilles',
            liste.length > 2 ? 'Combien j’en mets, dans les roues ?' : 'Alors, combien ?',
            liste.map((n) => NB[n]),
          );
          const n = liste[r];
          recit.tait();
          L.equipe(scene.eq, n);
          await recit.attend(0.4);
          await L.essai(Math.sign(n - bon));
          if (n === bon) {
            break;
          }

          joueur.defige(w - 11.6, 17.2);
          await recit.dit(
            n < bon ? 'perrin' : 'josse',
            n < bon
              ? 'Ce n’est pas elle qui monte. C’est la roue qui descend.'
              : 'Doucement. C’est une cloche, pas un bouchon.',
          );
          await recit.rejoint('gilles', 'Gilles fait redescendre tout le monde.');
          liste = liste.filter((q) => q !== n);
        }

        joueur.defige(w - 11.4, 16.4);
        recit.crie('gilles', 'Elle monte ! Il faut quelqu’un à la corde !', 3.2);
        await recit.attend(0.6);
        const oe = [w - 13.8, GND + OEIL, 7.6];
        await recit.agit(
          [oe[0] + 0.5, GND + 1.0, oe[2] + 0.2],
          'Prendre la corde',
          'Prenez la corde qui la retient.',
          { ic: 'corde', r: 1.6 },
        );
        recit.but(null);
        const nb = await L.guide(oe, 12.5, 'Retenez-la quand elle va vers les statues.', {
          fn: (e, n) => {
            if (e === 'touche') {
              recit.crie(
                'jehanne',
                ['Attention à mes saints !', 'Encore ! Retenez-la !', 'Elle va les décoiffer !'][
                  (n - 1) % 3
                ],
                2.4,
              );
            }

            if (e === 'mi') {
              recit.crie('aude', 'Elle se balance déjà !', 2.6);
            }

            if (e === 'haut') {
              recit.crie('gilles', 'Lâchez ! Elle a passé la porte.', 2.8);
            }
          },
        });
        await L.finit(25, 5.2);
        joueur.defige(oe[0], oe[2]);
        await recit.attend(0.2);
        await recit.dit(
          'jehanne',
          nb
            ? 'Il me manque un doigt, sur un saint. Il ne s’en servait pas.'
            : 'Pas une éraflure. Mes saints vous remercient.',
        );
        recit.tait();
        recit.personnages.gilles.va(w - 13.6, 10.6, { a: [oe[0], oe[2]], vite: 1 });
        await recit.attend(1.2);
        await recit.rejoint('gilles', 'Gilles revient de la roue, en nage.');
        await recit.dits(
          ['gilles', 'Vous l’avez sentie ? Elle pousse à gauche, puis à droite.'],
          ['gilles', 'Là-haut, ce sera tous les jours. Ma cage pliera un peu. C’est fait pour.'],
        );
        recit.tait();
        recit.apprend('branle');
        await recit.attend(0.6);
        await recit.rejoint('thibaud', 'Thibaud regarde la tour, tout là-haut.');
        while (
          await recit.choix(
            'thibaud',
            'Ils l’auront pendue samedi. Il faudra monter la voir. Deux cent trente marches.',
            ['Je monterai.', 'Je souffle d’abord.'],
          )
        ) {
          await recit.dit('thibaud', 'Moi, je souffle depuis ce matin. Et je n’ai rien monté.');
          recit.tait();
          await recit.attend(1);
          await recit.rejoint('thibaud', 'Prévenez Thibaud quand vous serez prêt.', 'Lui parler');
        }

        recit.tait();
        await recit.attend(0.6);
      },
    },

    // ── Le branle ───────────────────────────────────────────────────────────
    {
      gratuit: 1,
      avant:
        'Samedi. La cloche est dans sa cage de chêne, en haut de la tour. Deux cent trente marches. Vous avez soufflé à la centième, et à la deux centième.',
      async joue(recit) {
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        const partie = recit.partie;
        const w = scene.w;
        const [x, z] = axeTour(w);
        const y = HAUT;
        const V = scene.v;
        const f0 = HAUT + 1.62;
        const bout = (s) =>
          joueur.fige(
            [x + CAGE - 0.16, y + 0.98, z + s * (ECART - 0.82)],
            [x + CAGE + 0.03, y + 0.2, z + s * ECART],
            1.0,
          );
        await recit.attend(1.4);
        recit.crie('thibaud', 'J’ai prié à chaque marche.', 3);
        await recit.rejoint('gilles', 'Gilles vous montre sa cage.');
        bout(-1);
        await recit.attend(0.7);
        await recit.dit(
          'gilles',
          'Regardez le bout des poutres. J’ai laissé un doigt de vide, avant le mur.',
          { libre: 1 },
        );
        joueur.defige(x + 4.3, z - 0.2);
        await recit.dit('thibaud', 'Mais ça ne tient à rien ! Il faut la caler, votre cage !');
        const coins = (partie.choix.coins = await recit.choix(
          'gilles',
          'Tout le monde me dit de la caler. Je fais quoi ?',
          ['Laissez le vide.', 'Calez-la contre le mur.'],
        ));
        let co = null;
        if (coins) {
          await recit.dit('gilles', 'Bon. C’est vous, le maître.');
          recit.tait();
          const X = x + CAGE + 0.018;
          co = [-1, 1].map((s) =>
            recit.chose(coinDebout(), freeCraft()).pose(X, y + 0.3, z + s * ECART, 0),
          );
          bout(-1);
          await recit.attend(1.0);
          for (let i = 0; i < 4; i++) {
            recit.jeu.son('maillet');
            monde.shake = 0.05;
            for (const o of co) {
              o.pose(X, y + 0.3 - 0.035 * (i + 1), o.z, 0);
            }

            await recit.attend(0.42);
          }

          joueur.defige(x + 4.3, z - 0.2);
          await recit.dit('thibaud', 'Voilà. Là, ça tient.');
          recit.tait();
        } else {
          await recit.dit('gilles', 'Merci. Vous êtes le premier.');
          recit.tait();
        }

        await recit.attend(0.4);
        await recit.rejoint('josse', 'Josse a accroché la corde.');
        await recit.dits(
          ['josse', 'Tirez quand elle descend. Lâchez quand elle remonte.'],
          ['josse', 'Bouchez-vous les oreilles. Moi, c’est fait.'],
        );
        recit.tait();
        const ma = [x + 2.35, y + 1.42, z + 1.62];
        const P = {
          oeil: [x + 3.05, f0, z + 1.95],
          vise: [x - 0.3, y + 1.98, z - 0.1],
          main: ma,
          voix: (v) =>
            recit.jeu.son_?.sonne(scene.f, { v: 1.1 * v, long: 1, ou: [x, y + 2, z], portee: 90 }),
        };
        await recit.agit(
          [ma[0], ma[1] - 0.2, ma[2]],
          'Prendre la corde',
          'Prenez la corde, et sonnez.',
          { ic: 'corde', r: 1.5 },
        );
        recit.but(null);
        let dl = 0;
        let stop = 0;
        const fn = (e, n) => {
          if (e === 'leve' && !dl) {
            dl = 1;
            recit.crie('aude', 'Lâchez ! Elle vous emmène !', 2.4);
          }

          if (e === 'aide') {
            recit.crie('josse', 'Laissez-moi tirer avec vous.', 3);
          }

          if (e === 'coup' && n === 1) {
            recit.crie('aude', 'Elle parle ! Papa, elle parle !', 2.8);
          }

          if (co && e === 'coup' && n > 1) {
            for (let i = 0; i < 7; i++) {
              monde.fx.puff(
                x + 5.2,
                y + 0.5 + random() * 2.4,
                z + (random() - 0.5) * 5,
                0.7,
                [0.72, 0.68, 0.58],
                [-0.5, -0.5, 0],
                2.2,
              );
            }

            recit.jeu.son('gravier');
            monde.shake = 0.14;
            if (n > 3) {
              stop = 1;
            }
          }

          if (e === 'stop') {
            return !!stop;
          }
        };

        if (co) {
          const r = await sonner(recit, V, {
            ...P,
            txt: 'Tirez quand la corde descend.',
            coups: 30,
            fn,
          });
          r.lache();
          r.laisse(0);
          joueur.defige(x + 4.1, z + 2.6);
          recit.crie('gilles', 'Arrêtez ! C’est le mur qui sonne !', 3);
          recit.jeu.son('ecroule');
          await recit.attend(2.6);
          await recit.dit('thibaud', 'Il pleut du mortier. J’en ai dans le col.');
          await recit.dit('gilles', 'Elle pousse, le mur se fend. Il faut ôter les coins.');
          recit.tait();
          for (let i = 0; i < 2; i++) {
            const o = co[i];
            const p = [x + CAGE - 0.06, y + 0.42, z + (i ? 1 : -1) * ECART];
            await recit.agit(
              p,
              'Ôter le coin',
              i ? 'Et l’autre coin.' : 'Ôtez les deux coins, au bout des poutres.',
              { ic: 'frappe', r: 1.5 },
            );
            recit.but(null);
            await tape(recit, p, 1, null, {
              a: atan2(joueur.x - p[0], joueur.z - p[2]),
              sol: y,
              d: 0.85,
              h: 1.35,
              tout: 1,
              son: 'maillet',
            });
            recit.jeu.son('pose');
            recit.jette(o);
          }

          r.cd.montre(false);
          V.pose(0, 0);
          await recit.dit('gilles', 'Là. Un doigt de vide. Recommencez.');
          recit.tait();
          await recit.agit(
            [ma[0], ma[1] - 0.2, ma[2]],
            'Prendre la corde',
            'Reprenez la corde, et sonnez.',
            { ic: 'corde', r: 1.5 },
          );
          recit.but(null);
          co = null;
        }

        const r = await sonner(recit, V, {
          ...P,
          txt: 'Tirez quand la corde descend, lâchez quand elle remonte.',
          coups: 9,
          fn,
        });
        r.lache();
        r.laisse(14);
        await recit.attend(3.4);
        joueur.defige(x + 4.1, z + 2.6);
        recit.personnages.josse.fait('guide');
        await recit.attend(0.4);
        await recit.dit('aude', 'Toute la ville s’est arrêtée. Même les charrettes.', {
          montre: [x + 0.3, y - 1.4, z + 30],
        });
        await recit.attend(0.4);
        await recit.dit('josse', 'Alors, on nous entend. Moi compris.');
        recit.tait();
        await recit.attend(1.2);
        await recit.ellipse(
          'Vous êtes redescendu. Derrière vous, elle sonne encore.',
          async () => {
            monde.jourFixe = 258;
            const pers = scene.pers;
            const b = scene.b;
            for (const id of ['gilles', 'josse', 'aude', 'thibaud']) {
              recit.sort(id);
            }

            pers('maitre', ...b.a2(0.36, -0.03), b.a, 'assis');
            pers('jehanne', w - 17.0, 11.9, [scene.w, 12]);
            pers('perrin', w - 16.4, 14.4, [scene.w, 12]);
            pers('ameline', w - 20.0, 9.0, [scene.w, 12]);
            joueur.pose(w - 14.6, 8.2, [b.x, b.z]);
            scene.fin = auLoin(recit, 0.8);
          },
          { h: 18.05 },
        );
        const claire = partie.choix.voix === 1;
        const b = scene.b;
        const acteur = recit.personnages.maitre;
        await recit.rejoint('maitre', 'Le maître est resté sur son banc.');
        if (claire) {
          await recit.dit('maitre', 'Il paraît qu’elle sonne. On me l’a dit deux fois.');
          recit.tait();
          const p = [b.a2(-0.3, 0.02)[0], GND + 0.45, b.a2(-0.3, 0.02)[1]];
          await recit.agit(p, 'Lui prendre la main', 'Posez sa main sur le banc, avec la vôtre.', {
            r: 1.7,
          });
          recit.but(null);
          const angle = b.a;
          joueur.fige(
            [p[0] + sin(angle) * 0.72, GND + 1.12, p[2] + cos(angle) * 0.72],
            [p[0], p[1] + 0.1, p[2]],
            0.8,
          );
          await recit.attend(0.7);
          await touche(recit, p[0], p[1], p[2], [-sin(angle), -cos(angle)], 2.6, [
            -cos(angle), 0.1, sin(angle),
          ]);
          joueur.defige(p[0] + sin(angle) * 1.4, p[2] + cos(angle) * 1.4);
          await recit.dit(
            'maitre',
            partie.choix.rose === 2 || partie.choix.casse
              ? 'Ah. La pierre bourdonne. … Oui. Je l’entends.'
              : 'Ah. Le bois bourdonne. … Oui. Je l’entends.',
          );
        } else {
          await recit.dit(
            'maitre',
            'Celle-là, je ne lui ai pas dit d’entrer. Elle est entrée quand même.',
          );
        }

        await recit.dits(
          ['maitre', 'Moi, j’ai toujours dit : demain.'],
          ['maitre', 'Elle, elle dit : maintenant.'],
        );
        recit.tait();
        await recit.attend(1.6);
        await recit.dit('maitre', 'Je vais l’écouter d’un peu plus loin.');
        recit.tait();
        acteur.salue = 0;
        acteur.assis = 0;
        acteur.fait('repos', 'STAFF');
        await recit.attend(0.9);
        acteur.va(...LOIN, { outil: 'STAFF', geste: 'repos', a: -PI / 2 });
        for (let i = 0; i < 26; i++) {
          joueur.regarde(acteur.p.x, GND + 1.25, acteur.p.z, 0.5, 4);
          await recit.attend(0.25);
        }

        await recit.rejoint('jehanne', 'Jehanne le regarde partir.');
        await recit.dit('jehanne', 'Il marche en mesure. Vous avez vu ?');
        while (
          await recit.choix('jehanne', 'On l’attend pour souper ?', [
            'Il connaît le chemin.', 'Restons encore un peu.',
          ])
        ) {
          await recit.dit('jehanne', 'Oui. On est bien, là.');
          recit.tait();
          await recit.attend(2.5);
          await recit.rejoint('jehanne', 'Jehanne écoute la cloche avec vous.', 'Lui parler');
        }

        recit.tait();
        await recit.attend(0.8);
      },
    },
  ],
  fin: {
    titre: { rang: 'À suivre', nom: 'La dédicace', image: 'eglise' },
    texte:
      'Le dernier chapitre s’écrit. Votre partie est gardée, elle reprendra ici. En attendant, l’église est à vous.',
    seuil: 'La cloche est montée. La dédicace se prépare.',
  },
  /**
   * La promenade : le soir du premier samedi. La cloche va et vient dans la baie, le vieux maître
   * écoute au bout du pré.
   */
  apres(recit) {
    ch.pose(recit, 7);
    const scene = recit.scene;
    const w = scene.w;
    const pers = scene.pers;
    for (const id of ['josse', 'aude', 'gilles', 'thibaud']) {
      recit.personnages[id].sol = null;
    }

    recit.heure(17.6, true);
    recit.vitesseHeure = 0.0012;
    recit.joueur.pose(w - 13.4, 7.4, [w - 40, 4]);
    const brouette = new Brouette(recit, w - 26.4, 1.4, -PI / 2);
    pers('josse', w - 25.0, -0.6, [w - 13, 7]);
    pers('aude', w - 26.2, 3.6, [w - 13, 7]);
    void brouette;
    pers('gilles', w - 8.2, 6.4, [w - 14, 7]);
    pers('thibaud', w - 9.0, 3.8, [w - 14, 7]);
    pers('jehanne', w - 17.6, 9.6, LOIN);
    pers('perrin', w - 16.4, 13.4, [w - 14.9, 14.7]);
    recit.chose('blocM').pose(LOIN[0], GND - 0.1, LOIN[1], PI / 2);
    pers('maitre', LOIN[0] + 0.08, LOIN[1], PI / 2, 'assis');
  },
  promenade(recit) {
    const partie = recit.partie;
    auLoin(recit, 0.8, { dure: 34, repos: 70 });
    {
      const [x, z] = axeTour(recit.scene.w);
      if (recit.jeu.son_) {
        recit.jeu.son_.notre = { f: recit.scene.f, ou: [x, HAUT + 3, z] };
      }
    }

    recit.but('L’église est à vous. Promenez-vous.');
    recit.cause('jehanne', [
      'Il s’est assis au bout du pré. Il écoute.',
      'Les lavandières se taisent quand elle sonne. C’est nouveau.',
      partie.choix.lettre
        ? 'Il y a une lettre qui dort la tête en bas. Je la trouve bien, comme ça.'
        : 'On lit son nom d’en bas, le matin. Il faut de bons yeux.',
    ]);
    recit.cause('maitre', [
      'D’ici, elle a la bonne taille.', 'Assieds-toi. Elle recommence toujours.',
      'Elle ne dit qu’un mot. Mais elle le dit bien.',
    ]);
    recit.cause('josse', [
      'Moi, je l’entends avec les pieds. Elle est juste.',
      'On s’en va demain. Une cloche, ça n’a plus besoin de son fondeur.',
    ]);
    recit.cause('aude', [
      'On va à Sens. Il paraît qu’ils sont jaloux.', 'La prochaine, c’est moi qui trace la lettre.',
    ]);
    recit.cause(
      'gilles',
      partie.choix.coins
        ? [
          'J’ai gardé vos deux coins. Ils calent ma table.',
          'Elle pousse, ma cage plie, le mur dort.',
        ]
        : ['J’ai mesuré. La cage plie d’un doigt. Pas deux.', 'Le mur ne s’est aperçu de rien.'],
    );
    recit.cause('thibaud', [
      'Deux cent trente marches. J’y retourne demain. Peut-être.',
      'Maintenant, plus personne n’arrive en retard. Sauf moi.',
    ]);
    recit.cause('perrin', [
      'Mon tilleul fait de l’ombre. Il était temps, je commençais à en chercher.',
      'Un trou, une cloche. C’est le seul que j’aie creusé vers le haut.',
    ]);
  },
};
void clamp;
void pain;
void min;
void max;
void floor;
void OEIL;
export { perchee, auLoin, axeTour, HAUT, RAYON, NOTE, NOMS };
export default ch;
