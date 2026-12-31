import { Trace, Echelle, Rampe, Ecaille, Marque, prises } from '../objets.js';
import { amene, beche, coups, grimpe, hisse, tactile } from '../gestes.js';
import { pierre } from '../vieux.js';
import { vitrer } from '../vitrail.js';
import { Tete, taille, tetes, gisante, yeux, CONSOLES } from '../imagier.js';
import { Aire, Cerceau, rouePosee, bancRond, claveau, chiffon, TROUS, EP } from '../rose.js';
import { Pigeon } from '../pigeon.js';
import { Plateau, Rang, hisserA, rangs, lettres, lien, potence, nacelle } from '../plateau.js';
import { OEIL } from '../marche.js';
import { westRose } from '../../arch/west.js';
import { GND, riverZ } from '../../world/terrain.js';
import { freeCraft } from '../../world/pool.js';
import { clamp, lerp } from '../../core/util.js';
const { PI, sin, cos, atan2, hypot, random, min, max, floor } = Math;
// Chapitre huit. Le joueur est Colin. Une porte avant le mur, des visages pris aux gens d'ici, un
// trou rond où l'on n'a pas le droit
// de se tromper, un banc qui monte jusqu'au ciel, et une lumière rouge qui ne reste pas.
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
const TOUT = [...CHOEUR, ...NEF];
/**
 * Le banc d'Oudart, tourné vers un point : a2(u, d) donne une place, u à gauche ou à droite, d
 * devant.
 */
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

const GARDE = ['vierge', 'ane', 'saint'];
const AGE = {
  thibaud: 'thibaud2',
  perrin: 'perrin2',
  aelis: 'aelis2',
  mahaut: 'mahaut2',
  heloise: 'heloise2',
  ameline: 'ameline2',
  jehanne: 'jehanne2',
};
/** Les scènes, dans l'ordre, et leur moment. */
const SC = ['premiere', 'tetes', 'trou', 'roue', 'degel', 'banc', 'quarante', 'rouge'];
const TEMPS = {
  premiere: { an: 1199, f: 0.29, j: 108, h: 14.6, c: 0.24 },
  tetes: { an: 1203, f: 0.62, j: 226, h: 15.4, c: 0.3 },
  trou: { an: 1207, f: 0.36, j: 131, h: 15.2, c: 0.28 },
  roue: { an: 1208, f: 0.36, j: 131, h: 15.4, c: 0.26 },
  degel: { an: 1209, f: 0.21, j: 76, h: 14.4, c: 0.62, bel: 0.5 },
  banc: { an: 1209, f: 0.955, j: 349, h: 14.7, c: 0.3, bel: 0.1, tard: 1 },
  quarante: { an: 1210, f: 0.215, j: 79, h: 14.6, c: 0.22, tard: 1 },
  rouge: { an: 1215, f: 0.47, j: 172, h: 15.6, c: 0.16, tard: 1 },
};
/** Va s'asseoir : la personne marche jusque devant le siège, se retourne, s'assied. */
const assoit = async (recit, acteur, x, z, angle) => {
  await Promise.race([
    acteur.va(x + sin(angle) * 0.56, z + cos(angle) * 0.56, { a: angle }),
    recit.attend(12),
  ]);
  acteur.halte();
  acteur.tourne(angle);
  acteur.salue = 0;
  await recit.attend(0.55);
  const point = acteur.p;
  const x0 = point.x;
  const z0 = point.z;
  acteur.fait('assis');
  point.a = angle;
  await recit.anime(0.7, (u) => {
    point.x = lerp(x0, x, u);
    point.z = lerp(z0, z, u);
  });
};

/** Se lève : un pas devant le siège. */
const leve = async (recit, acteur) => {
  const point = acteur.p;
  const angle = point.a;
  const x = point.x;
  const z = point.z;
  acteur.vise = null;
  acteur.fait('repos');
  acteur.salue = 1;
  await recit.anime(0.8, (u) => {
    point.x = x + sin(angle) * 0.5 * u;
    point.z = z + cos(angle) * 0.5 * u;
  });
};

/**
 * Où tombe, à l'heure h, le rayon qui entre par le rouge du haut de la rose ; y : à quelle hauteur
 * on le coupe ; q : quelle part du rayon de la rose (.82 : le milieu du médaillon, .91 : son bord
 * rouge).
 */
export const rayon = (monde, h, y = 0, q = 0.82, u = 0) => {
  const dims = monde.plan.D;
  const sky = monde.rendu.sky;
  const hour = sky.hour;
  const day = sky.day;
  const R = westRose(dims);
  sky.setTime(h, 172);
  const sunDir = sky.sunDir;
  const k = R.y + R.r * q - y;
  const o = [dims.xF - (sunDir.x / sunDir.y) * k, u * R.r - (sunDir.z / sunDir.y) * k];
  sky.setTime(hour ?? h, day ?? 172);
  return o;
};

/** La dalle de plâtre du parvis : le centre de la rose qu'on y dessine. */
const dalle = (w) => [w - 12.6, 0];

const ch = {
  titre: { rang: 'Chapitre huit', nom: 'La façade', image: 'facade' },
  texte:
    'Avril 1199. Depuis trois ans, la nef est ouverte au couchant. Les fondations du dernier mur sont pleines. C’est vous le maître, Colin. Vous avez dessiné toute la nuit.',
  ouvrages: [...TOUT, 'fa-fond'],
  travail: ['tours', 'beffroi'],
  pose(recit, i) {
    const monde = recit.monde;
    const sauvegarde = recit.sauvegarde;
    const partie = recit.partie;
    const scene = (recit.scene = {});
    const w = (scene.w = monde.plan.D.xF);
    const n = SC[i];
    const t = TEMPS[n];
    partie.prof = 1;
    partie.rude = 0.2;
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
    for (const f of ['mur', 'bouche', 'portes', 'peint']) {
      delete partie.flags[f];
    }

    sauvegarde.ouvrage('fa-fond', 1, { d: 1, eq: 0 });
    if (n === 'tetes') {
      sauvegarde.ouvrage('fa-port', 0.3, { eq: 3 });
    }

    if (i > 1) {
      sauvegarde.ouvrage('fa-port', 1, { eq: 0 });
    }

    if (i > 1) {
      sauvegarde.ouvrage('fa-rose', { trou: 0.11, roue: 0.16, degel: 0.13 }[n] ?? 1, {
        eq: i < 5 ? 2 : 0,
      });
    }

    sauvegarde.date(t.an + (t.tard && partie.choix.casse ? 2 : 0), t.f);
    sauvegarde.atelier('puits', 'loge', 'forge', 'verrerie', 'traits');
    sauvegarde.gens({
      tailleurs: 2,
      sculpteurs: 0,
      charpentiers: 1,
      forgerons: 1,
      verriers: 0,
      manoeuvres: 2,
    });
    sauvegarde.reserve({
      pierre: 0.35,
      bois: 0.15,
      chaux: 0.15,
      fer: 0.1,
      plomb: 0.05,
      verre: 0.05,
      taille: 0.25,
    });
    recit.meteo({ cover: t.c, pluie: 0, vent: 0.32 });
    monde.jourFixe = t.j;
    recit.heure(t.h, true);
    recit.vitesseHeure = 0.002;
    monde.brasier = null;
    recit.pret();
    scene.ev = vitrer(recit);
    const pers = (id, x, z, v, g, o) =>
      recit.qui(id, id === 'jehanne' && i > 1 ? 'jehanne3' : AGE[id] || id).pose(x, z, v, g, o);
    scene.pers = pers;
    if (n !== 'rouge') {
      recit.suit(new Rampe(monde, { x0: w + 9.1, x1: w + 12.6, z0: -1.6, z1: 1.6 }));
    }

    if (i > 0) {
      recit.chose('pierreSeau').pose(w - 3.02, GND + 0.13, -5.72, -PI / 2);
    }

    if (n === 'premiere') {
      recit.joueur.pose(w + 21, 25.6, [w - 3, 1]);
      pers('jehanne', w + 18.4, 23.6, [w + 21, 25.6]);
      const b = (scene.b = assise(w - 7.4, 5.4, w - 2.5, -5.6));
      recit.chose('banc').pose(b.x, GND, b.z, b.a);
      pers('oudart', ...b.a2(-0.36, -0.03), b.a, 'assis');
      pers('maitre', ...b.a2(0.36, -0.03), b.a, 'assis');
      scene.lit = [w - 3.02, -5.72];
      scene.pi = recit.chose('pierreSeau').pose(w - 6.4, GND + 0.435 + 0.13, -3.4, -PI / 2 - 0.5);
      recit.chose('treteau').pose(w - 6.4, GND, -3.4, -PI / 2 - 0.5);
      recit.chose('auge').pose(w - 4.6, GND, -7.4, 0.4);
      scene.me = recit.chose('blocD').pose(w - 15.2, GND, -10.4, 0.5);
      pers('thibaud', w - 15.2, -10.4, [w - 11, -7]).hy = 0.4;
      recit.personnages.thibaud.p.y = GND + 0.4;
      pers('perrin', w - 13.4, 13.4, [w - 15, 15], 'repos', 'SHOVEL');
      pers('ameline', w - 22.5, 3.2, [w, 0], 'repos');
      scene.se = recit.chose('seauEau').pose(w - 21.9, GND, 2.5, 0.3);
      scene.vi = pierre(recit, GARDE[partie.choix.garde ?? 0]).pose(
        w - 8.8,
        GND + 0.02,
        -7.4,
        -PI / 2 - 0.3,
      );
    }

    if (n === 'tetes') {
      const T = (scene.T = [w - 9.0, -3.4]);
      const a = (scene.ta = -PI / 2 - 0.34);
      recit.joueur.pose(w - 16.5, -0.8, [T[0], T[1]]);
      recit.chose('selle').pose(T[0], GND, T[1], a);
      pers('lambert', w - 10.5, -5.0, [w - 16, -1]);
      const sx = (scene.sx = [w - 11.8, -6.9]);
      recit.chose('selle').pose(sx[0], GND, sx[1], a + 0.3);
      scene.st = new Tete(monde, 'hugues', { fini: 1, nez: 'casse', k: 1.28 });
      recit.choses.push(scene.st);
      scene.st.pose(sx[0], GND + 1.04, sx[1], a + 0.3);
      const b = (scene.b = assise(w - 6.9, -2.3, w - 12, -3.6));
      recit.chose('banc').pose(b.x, GND, b.z, b.a);
      pers('oudart', ...b.a2(-0.36, -0.03), b.a, 'assis');
      pers('maitre', ...b.a2(0.36, -0.03), b.a, 'assis');
      pers('perrin', w - 14.5, 9.4, [w - 12, 7], 'pelle', 'SHOVEL');
      pers('thibaud', w - 4.6, 3.6, [w, 0]);
      pers('jehanne', w - 7.6, -8.4, [w - 9, -9.4], 'taille', 'HAMMER');
      gisante(recit, 'roi', w - 11.0, -10.4, 0.16);
      gisante(recit, 'reine', w - 13.4, -10.0, 0.05);
      gisante(recit, 'prophete', w - 8.7, -10.9, 0.22);
    }

    if (i > 1 && i < 6) {
      const C = (scene.C = dalle(w));
      const A = (scene.A = recit.suit(new Aire(monde, ...C)));
      A.montre(1);
      if (n === 'trou' || n === 'roue') {
        const b = (scene.b = assise(C[0] - 0.4, -8.2, C[0] - 0.6, 0));
        recit.chose('banc').pose(b.x, GND, b.z, b.a);
        pers('oudart', ...b.a2(-0.36, -0.03), b.a, 'assis');
        pers('maitre', ...b.a2(0.36, -0.03), b.a, 'assis');
      }
    }

    if (n === 'trou') {
      const C = scene.C;
      const T = (scene.T = [C[0] - 7.9, 2.5]);
      recit.joueur.pose(C[0] - 11.8, 5.6, [C[0], -1]);
      recit.chose('selle').pose(T[0], GND, T[1], 0.25);
      scene.ce = new Cerceau(recit, T[0], GND + 1.04, T[1], PI / 2 + 0.3);
      scene.ha = recit.chose('hachette').pose(T[0] + 0.02, GND + 1.056, T[1] - 0.02, 1.2, PI / 2);
      pers('jehanne', T[0] + 0.5, T[1] + 1.35, [C[0] - 11.8, 5.6]);
      pers('heloise', C[0] - 0.6, 7.5, [C[0], 0]);
      pers('perrin', C[0] + 5.4, 8.2, [C[0], 0], 'repos', 'SHOVEL');
    }

    if (n === 'roue') {
      const C = scene.C;
      const rose = partie.choix.rose ?? 1;
      const r = (scene.r = rouePosee(recit, scene.A, TROUS[rose]));
      scene.A.montre(1, 1, 1, 1);
      recit.joueur.pose(C[0] - 11.4, 4.6, [C[0], 0]);
      const U = [C[0] - 8.4, 4.4];
      recit.chose('treteau').pose(...[U[0], GND, U[1]], 0.3);
      r.cle.pose(U[0], GND + 0.435 + 0.13, U[1], 0.3);
      pers('jehanne', C[0] - (r.rm + 1.5) * cos(0.6), (r.rm + 1.5) * sin(0.6), [C[0] - 11, 4.6]);
      pers('perrin', C[0] - 7.6, -2.6, [C[0], 0]);
      pers('heloise', C[0] - 1.2, 7.4, [C[0], 0]);
      pers('lambert', C[0] + 3.4, 7.7, [C[0], 0]);
    }

    if (i > 3) {
      const point = (scene.b = assise(w - 17.6, 9.8, w - 5, 4.6));
      (partie.choix.rose === 2 || partie.choix.casse
        ? bancRond(recit)
        : n === 'banc'
          ? { pose() {} }
          : recit.chose('banc')
      ).pose(point.x, GND, point.z, point.a);
    }

    if (n === 'degel') {
      const C = scene.C;
      const T = (scene.T = [C[0] - 7.6, 1.2]);
      const b = scene.b;
      scene.A.montre(1, 1, 1, 1);
      recit.joueur.pose(C[0] - 12.2, 5.0, [C[0], -1.5]);
      recit.chose('selle').pose(T[0], GND, T[1], 0.25);
      scene.ce = new Cerceau(recit, T[0], GND + 1.04, T[1], PI / 2 + 0.3).forme(0, 1);
      pers('jehanne', T[0] + 0.2, T[1] - 1.25, [C[0] - 12, 5]);
      pers('heloise', C[0] - 3.6, 7.6, [C[0], 0]);
      pers('oudart', ...b.a2(-0.36, -0.03), b.a, 'assis');
      pers('maitre', ...b.a2(0.36, -0.03), b.a, 'assis');
      pers('perrin', C[0] + 3.2, -9.0, [C[0] + 3, -12], 'repos');
      for (const [x, z, a, e] of [
        [2.6, -7.6, 0.1, 0], [3.3, -7.7, 0.3, 0], [4.1, -7.6, -0.2, 0], [4.8, -7.8, 0.05, 0],
        [2.9, -8.4, 0.8, 0], [3.0, -7.7, 0.2, 1], [3.8, -7.7, 0.5, 1], [1.2, -8.0, 1.9, 0],
        [0.2, -7.5, 2.6, 0], [5.4, -8.6, 0.7, 0], [-1.2, -8.1, 0.4, 0],
      ]) {
        claveau(recit).pose(C[0] + x, GND + 0.13 + e * 0.265, z, a);
      }
    }

    if (n === 'banc' || n === 'quarante') {
      const R = (scene.rg = rangs(monde.plan.D));
      const q = R[39];
      const x = w - q.x;
      const y = (q.y0 + q.y1) / 2;
      scene.q40 = { x, y, h: q.y1 - q.y0 };
      scene.nid = [x, y - 0.1, 5.62];
      recit.choses.push(new Ecaille(monde, [x, y, 5.62], [0, 1], [-1, 0], 0.095, 0.1, { noir: 1 }));
    }

    if (n === 'quarante') {
      const b = scene.b;
      recit.joueur.pose(w - 26.4, 6.4, [b.x, b.z]);
      pers('maitre', ...b.a2(0.36, -0.03), b.a, 'assis');
      {
        const p = b.a2(-0.42, 0.95);
        const a = b.a + PI / 2;
        scene.pg = recit.chose('pige').pose(p[0], GND + 0.02, p[1], a, 0, 0.47);
      }

      pers('perrin', w - 21.4, 5.6, [w - 26, 6.4], 'repos', 'SHOVEL');
      pers('jehanne', w - 9.0, 10.2, [w - 6, 7]);
      scene.o40 = recit.suit(
        new Ecaille(
          monde,
          [scene.q40.x, scene.q40.y, 6.42],
          [0, 1],
          [-1, 0],
          0.24,
          scene.q40.h / 2 - 0.02,
          {
            noir: 1,
          },
        ),
      );
      scene.p2 = recit.chose(potence(4.95, 34.75), freeCraft()).pose(w - 4.95, 0, 4.16);
      scene.p2.m.ws.radius = 9;
      scene.p2.m.ws.center.set(w - 4.95, 34.75, 4.16);
      scene.na = recit
        .chose(nacelle(), freeCraft())
        .pose(scene.q40.x - 0.46, scene.q40.y - 1.05, 7.7, 0);
      scene.na.m.ws.radius = 20;
      const A = (scene.ma = recit
        .qui('macon', 'macon')
        .pose(scene.q40.x - 0.46, 7.75, PI, 'repos'));
      A.sol = scene.q40.y - 1.05;
      A.salue = 0;
      const T = (scene.T = [w - 15.1, 8.0]);
      recit.chose('treteau').pose(T[0], GND, T[1], 0.5);
      {
        const angle = -PI / 2 + 0.5;
        scene.pr = recit
          .chose('blocP')
          .pose(
            T[0] - sin(angle) * 0.2,
            GND + 0.435 + 0.16,
            T[1] - cos(angle) * 0.2,
            angle,
            PI / 2,
          );
      }

      {
        const B = [w - 13.2, 9.3];
        const angle = atan2(w - 6.87 - B[0], 6.5 - B[1]);
        scene.stb = [B[0] - sin(angle) * 1.22, B[1] - cos(angle) * 1.22, angle];
        scene.br = recit.chose('brouette').pose(B[0], GND, B[1], angle - PI / 2);
      }

      tetes(recit);
    }

    if (n === 'rouge') {
      partie.flags.peint = 1;
      for (const id of ['fa-ver', 'fa-sol']) {
        sauvegarde.ouvrage(id, 1, { eq: 0 });
      }

      scene.t = tetes(recit, { peint: 1, yeux: 0 });
      if (scene.t.reine) {
        scene.t.reine.u.uYeux.value.set(1, 1, scene.t.reine.u.uYeux.value.z);
      }

      recit.joueur.pose(w - 17, -8.6, [w - 3, -3.4]);
      const z = -CONSOLES.z;
      scene.ec = recit.suit(new Echelle(monde, [w - 4.56, GND, z], [w - 2.89, 3.5, z]));
      pers('lambert', w - 6.6, z - 1.9, [w - 17, -8]);
      pers('perrin', w - 9.6, -9.6, [w - 3, -4]);
      pers('jehanne', w - 8.8, 1.6, [w - 3, 0]);
      recit.chose('treteau').pose(w - 6.2, GND, z - 3.0, 0.25);
      [
        [-0.32, 0.02, 'seauChaux'], [0.0, -0.03, 'moule'], [0.16, 0.05, 'moule'],
        [0.34, -0.02, 'moule'],
      ].forEach(([u, v, t], i) =>
        recit.chose(t).pose(w - 6.2 + u, GND + 0.435 + (i ? 0.016 : 0), z - 3.0 + v, i * 1.9),
      );
      const X = (scene.X = w + 40.6);
      const b = (scene.bi = assise(X, 5.35, X, 0));
      recit.chose('banc').pose(b.x, 0, b.z, b.a);
      pers('maitre', ...b.a2(0.4, -0.03), b.a, 'assis');
      scene.tab = recit.chose('tabouret').pose(X - 1.75, 0, 5.1, 0.6);
      scene.cer = recit
        .chose('cerises')
        .pose(...[b.a2(-0.45, 0)].map((q) => [q[0], 0.435, q[1]])[0], 0.4);
      scene.hA = 16.25;
      scene.hB = 16.47;
      scene.hC = 16.65;
      scene.foule = recit.foule(
        [
          ['enfant', w + 34.4, -1.6, [w + 37, -2]], ['enfant', w + 35.2, 0.1, [w + 37, -2]],
          ['femme', w + 32.6, 3.4, [w + 37, -2]], ['bourgeois', w + 31.6, 4.2, [w + 37, -2]],
          ['manant', w + 45.8, -3.4, [w + 37, -2]],
        ],
        [w + 38, 0, -2],
        'v',
      );
    }

    if (n === 'banc') {
      const P = (scene.P = new Plateau(recit, w));
      const X = P.X;
      recit.joueur.pose(w - 15.4, 4.2, [w - 5, 0]);
      scene.A.montre(1, ...[0, 1, 2].map((q) => (q === partie.choix.rose ? 1 : 0)));
      P.dans(pers('perrin', 0, 0, 0));
      P.porte(recit.chose('banc').pose(X, 0, -0.76, 0));
      P.porte(pers('oudart', X + 0.38, -0.79, 0, 'assis'));
      P.porte(pers('maitre', X - 0.38, -0.79, 0, 'assis'));
      pers('jehanne', w - 9.6, 2.6, [w - 15, 4]);
      scene.t = tetes(recit);
      scene.fo = recit.foule(
        [
          ['femme', w - 17.2, -3.4, [w - 5, 0]], ['bourgeois', w - 19.6, 2.2, [w - 5, 0]],
          ['femme', w - 20.4, 1.4, [w - 5, 0]], ['manant', w - 21.8, -6.6, [w - 5, 0]],
          ['femme', w - 17.4, 8.4, [w - 5, 0]], ['enfant', w - 16.6, 7.8, [w - 5, 0]],
          ['macon', w - 12.0, -7.6, [w - 5, 0]],
        ],
        [X, 3, 0],
        'b',
      );
    }
  },
  scenes: [
    // ── La première du mur ──────────────────────────────────────────────────
    async (recit) => {
      const scene = recit.scene;
      const monde = recit.monde;
      const joueur = recit.joueur;
      const partie = recit.partie;
      const w = scene.w;
      const j = recit.personnages.jehanne;
      await recit.attend(1.1);
      await recit.dits(
        ['jehanne', 'Maître ! Vous êtes réveillé !'],
        [
          'jehanne',
          'Oudart vous attend, là-bas, près du mur. Il dit que le soleil a patienté, pour une fois.',
        ],
      );
      j.accompagne(true);
      await recit.rejoint('oudart', 'Rejoignez Oudart, au bout de la nef.', 'Lui parler');
      await recit.dits(
        ['oudart', 'Midi est passé, petit. Tu as dessiné toute la nuit ?'],
        ['maitre', 'Laisse-le. Moi, il fallait m’envoyer un enfant.'],
      );
      j.halte();
      await j.va(w - 7.4, -1.6, { a: [joueur.x, joueur.z], vite: 1 });
      {
        const r = await recit.choix(
          'jehanne',
          'C’est ma pierre, la première ? Vous aviez promis !',
          ['Promis.', 'Elle est droite, au moins ?'],
        );
        await recit.dit(
          'jehanne',
          r
            ? 'Vous pouvez mettre la règle !'
            : 'Alors elle ira tout en bas. Elle portera tout le reste.',
        );
      }

      recit.tait();
      await recit.prend(scene.pi, 'Prendre la pierre', 'Prenez la pierre de Jehanne.');
      recit.crie('jehanne', 'Le seau côté rue ! Côté rue !', 3.4);
      await recit.agit(
        [scene.lit[0], GND + 0.15, scene.lit[1]],
        'Poser la pierre',
        'Posez-la au pied du mur, sur la fondation.',
        { ic: 'pose', r: 1.7 },
      );
      recit.but(null);
      {
        const tenu = recit.tenu;
        recit.lache();
        tenu.pose(scene.lit[0], GND + 0.13, scene.lit[1], -PI / 2);
        recit.jeu.son('pose');
        monde.fx.puff(
          scene.lit[0],
          GND + 0.1,
          scene.lit[1],
          0.5,
          [0.72, 0.68, 0.58],
          [-0.2, 0.1, 0],
          1.2,
        );
        joueur.regarde(scene.lit[0] - 0.2, GND + 0.1, scene.lit[1], 2.2, 4);
      }

      await recit.attend(1.8);
      await recit.dits(
        ['maitre', 'Elle est posée ? Je vois une tache claire.'],
        ['jehanne', 'C’est elle.'],
      );
      const L = recit.qui('lambert').pose(w - 24, -2.0, [w, -1]);
      L.p.fade = 1;
      const va = L.va(joueur.x - 2.6, joueur.z + 2.2, {
        a: [joueur.x, joueur.z],
        vite: 1,
        outil: 'STAFF',
      });
      await Promise.race([va, recit.attend(9)]);
      L.halte();
      L.tourne([joueur.x, joueur.z]);
      recit.jeu.son('appel');
      {
        const r = await recit.choix('lambert', 'On m’a dit qu’il y avait une porte.', [
          'Il n’y a pas encore de mur.', 'Il y a une pierre.',
        ]);
        await recit.dit(
          'lambert',
          r ? 'Une seule ? Alors j’arrive à temps.' : 'Alors j’arrive à temps.',
        );
      }

      await recit.dits(
        ['lambert', 'Je suis imagier. Je taille des saints, des rois, des diables.'],
        ['lambert', 'On les sculpte par terre, avant. Une fois là-haut, c’est trop tard.'],
      );
      recit.apprend('avant');
      await recit.dits(
        ['lambert', 'Au-dessus de votre porte, il y aura une grande pierre. Qui je mets dessus ?'],
        ['jehanne', 'Demandez à ceux qui passeront dessous.'],
      );
      recit.tait();
      L.va(scene.vi.x - 1.3, scene.vi.z + 1.5, { a: [scene.vi.x, scene.vi.z] });
      j.va(w - 6.6, -4.8, { a: [w - 3, -5.6] });
      await recit.besoins(
        '8',
        [
          {
            k: 'juge',
            qui: 'thibaud',
            nom: 'Parler à Thibaud',
            but: 'Thibaud vous attend, monté sur sa pierre.',
            async fait() {
              const t = recit.personnages.thibaud;
              t.tourne([joueur.x, joueur.z]);
              await recit.dit(
                'thibaud',
                'Restez là. Vous êtes un pécheur, et moi, je suis la porte.',
              );
              recit.tait();
              recit.but('Levez les yeux vers Thibaud.', [t.x, GND + 2.3, t.z]);
              await recit.quand(
                () => joueur.inclinaison > 0.02 && hypot(joueur.x - t.x, joueur.z - t.z) < 4,
              );
              recit.but(null);
              t.fait('montre');
              await recit.attend(0.9);
              {
                const r = await recit.choix('thibaud', 'Alors ? Vous vous sentez petit ?', [
                  'Un peu.', 'J’ai surtout mal au cou.',
                ]);
                await recit.dit(
                  'thibaud',
                  r ? 'C’est un début.' : 'Parfait. Et encore, je ne suis qu’en chanoine.',
                );
              }

              await recit.dit(
                'thibaud',
                'Mettez le Jugement. Qu’ils sachent que quelqu’un compte.',
              );
              t.fait('repos');
            },
          },
          {
            k: 'mere',
            qui: 'ameline',
            nom: 'Parler à votre mère',
            but: 'Votre mère vous attend, sur le parvis.',
            async fait() {
              const ameline = recit.personnages.ameline;
              await recit.dit(
                'ameline',
                partie.choix.long
                  ? 'Colin. Tiens-moi ce seau, tu veux ?'
                  : 'Colin. Tu m’as laissé la maison, et tu me prends le soleil. Tiens-moi ce seau.',
              );
              recit.tait();
              await recit.prend(scene.se, 'Prendre le seau', 'Prenez le seau de votre mère.');
              ameline.tourne([joueur.x, joueur.z]);
              ameline.fait('parle');
              await recit.dits(
                [
                  'ameline',
                  'Voilà. Les bras pleins, on pousse la porte avec le dos. On ne regarde rien du tout.',
                ],
                [
                  'ameline',
                  'Mets une mère. Une qui a déjà les bras pris, et qui sourit quand même.',
                ],
              );
              ameline.fait('repos');
              await recit.agit(
                [ameline.x + 0.8, GND + 0.1, ameline.z - 0.5],
                'Poser le seau',
                'Rendez-lui son seau.',
                { ic: 'pose', r: 1.6, montre: true },
              );
              recit.but(null);
              const tenu = recit.tenu;
              recit.lache();
              tenu.pose(ameline.x + 0.8, GND, ameline.z - 0.5, 0.3);
              recit.jeu.son('pose');
              await recit.dit('ameline', 'Merci. Et rase-toi, tu ressembles à ton maître.');
            },
          },
          {
            k: 'mois',
            qui: 'perrin',
            nom: 'Parler à Perrin',
            but: 'Perrin bêche, au bord du parvis.',
            async fait() {
              const perrin = recit.personnages.perrin;
              perrin.fait('repos');
              perrin.tourne([joueur.x, joueur.z]);
              await recit.dits(
                ['perrin', 'Je plante un tilleul. J’ai fait assez de trous pour des pierres.'],
                ['perrin', 'Donnez un coup de bêche, ça vous réveillera.'],
              );
              recit.tait();
              await beche(recit, w - 14.9, 14.7, 'Aidez Perrin à finir son trou.', 2);
              perrin.tourne([joueur.x, joueur.z]);
              await recit.dits(
                ['perrin', 'Mettez-nous, là-haut. Un qui bêche, un qui fauche, un qui dort.'],
                ['perrin', 'Celui qui dort, c’est décembre. C’est moi aussi.'],
              );
            },
          },
        ],
        { txt: 'Demandez aux gens ce qu’ils veulent voir au-dessus de la porte.' },
      );
      const garde = partie.choix.garde ?? 0;
      await recit.rejoint('lambert', 'Retrouvez Lambert, près de la vieille pierre.');
      await recit.dits(
        [
          'lambert',
          [
            'Et cette vieille dame ? Elle attend une place, elle aussi.',
            'Et l’âne ? Personne ne m’a parlé de l’âne.', 'Et lui ? Il cherche sa tête ?',
          ][garde],
          { montre: [scene.vi.x, GND + 0.5, scene.vi.z] },
        ],
        ['jehanne', 'On l’a gardée quand on a cassé la vieille église. Elle porte chance.'],
      );
      recit.tait();
      const porte = (partie.choix.porte = await recit.choix(
        'lambert',
        'Alors ? Qui je mets, au-dessus de la porte ?',
        ['Le Jugement.', 'Une mère.', 'Nous, au travail.'],
      ));
      partie.flags.portail = ['jugement', 'enfant', 'mois'][porte];
      const bien = porte === [1, 2, 0][garde];
      partie.faits['8place'] = bien ? 1 : 0;
      if (bien) {
        await recit.dit(
          'lambert',
          [
            'Alors elle a trouvé sa place. Je la mets au milieu, et je me tais.',
            'Avec l’âne. Il a travaillé plus que nous.',
            'Alors il a une chance. Ce jour-là, on retrouve sa tête.',
          ][garde],
        );
      } else {
        await recit.dit(
          'lambert',
          [
            'Le Jugement. Il me faudra des gens qui ont peur.',
            'Une mère. Il me faudra quelqu’un de fatigué, qui sourit.',
            'Des gens au travail. Je vais devoir me lever tôt.',
          ][porte],
        );
        await recit.dit('lambert', 'La vieille pierre attendra encore. Elle a l’habitude.');
      }

      recit.tait();
      await recit.attend(0.5);
      await recit.rejoint('oudart', 'Oudart a quelque chose à vous dire.');
      await recit.dits(
        ['oudart', 'Une porte, et pas de mur autour. J’aurai tout vu.'],
        ['oudart', 'On commence par les pieds ? Trois portes, d’un coup.'],
      );
      while (
        await recit.choix('oudart', 'On commence ? Trois portes, d’un coup.', [
          'On commence.', 'Pas encore.',
        ])
      ) {
        await recit.dit('oudart', 'Prends ton temps. Je suis assis.');
        recit.tait();
        await recit.attend(1);
        await recit.rejoint('oudart', 'Prévenez Oudart quand vous serez prêt.', 'Lui parler');
      }

      await recit.dit('oudart', 'Bien. Jehanne, réveille les tailleurs.');
      recit.tait();
      await recit.attend(0.8);
    },

    // ── Les têtes ───────────────────────────────────────────────────────────
    {
      ouvrages: ['fa-port'],
      travail: 'portails',
      avant:
        'En 1203, les portes montent. Le matin, on pose des pierres. L’après-midi, on sculpte. Le soir, on se dispute pour savoir quel saint ressemble à qui.',
      async joue(recit) {
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        const partie = recit.partie;
        const w = scene.w;
        const lambert = recit.personnages.lambert;
        const sx = scene.sx;
        await recit.attend(1.2);
        await recit.rejoint('lambert', 'Lambert vous fait signe, devant les portes.');
        await recit.dit('lambert', 'Maître. Venez voir saint Pierre.', {
          montre: [sx[0], GND + 1.3, sx[1]],
        });
        recit.tait();
        await recit.agit(
          [sx[0] - 0.3, GND + 1.3, sx[1] - 0.1],
          'Regarder la tête',
          'Regardez la tête, sur son pied de bois.',
          { ic: 'oeil', r: 1.6 },
        );
        recit.but(null);
        {
          const angle = scene.st.a;
          const f = [sin(angle), cos(angle)];
          joueur.fige(
            [sx[0] + f[0] * 0.95 + 0.1, GND + 1.52, sx[1] + f[1] * 0.95 + 0.2],
            [sx[0], GND + 1.27, sx[1]],
            1.1,
          );
          await recit.attend(1.8);
          lambert.tourne([sx[0], sx[1]]);
          await recit.dits(
            ['lambert', 'Il avait un nez. J’ai voulu l’améliorer.'],
            [
              'lambert',
              'Une pierre, on en ôte, on n’en remet pas. Un nez se laisse toujours un peu trop grand.',
            ],
          );
          recit.tait();
          recit.apprend('nez');
          await recit.attend(0.5);
          joueur.defige(sx[0] - 1.9, sx[1] + 0.8);
          lambert.tourne([joueur.x, joueur.z]);
        }

        await recit.dits(
          ['lambert', 'Les corps, je les fais en rêvant. Les têtes, il me faut quelqu’un.'],
          ['lambert', 'Deux têtes porteront l’arc de la porte. Un prophète, et une reine.'],
          [
            'lambert',
            'Un prophète, c’est quelqu’un qui a toujours raison. Et que ça fatigue. Trouvez-le-moi.',
          ],
        );
        recit.tait();
        const table = {};
        const D = {
          oudart: [
            ['oudart', 'Un prophète ? Non.'],
            ['oudart', 'Je savais que tu viendrais. J’avais dit : il viendra.'],
            ['maitre', 'C’est vrai. Il le dit depuis ce matin.'],
          ],
          thibaud: [
            ['thibaud', 'Un prophète ? Moi ?'], ['thibaud', 'Mon meilleur profil est le gauche.'],
          ],
          perrin: [
            ['perrin', 'Un prophète ? Je creuse des trous.'],
            ['perrin', 'L’avenir, pour moi, c’est toujours de la boue.'],
          ],
        };
        const HOMME = { oudart: 'Oudart', thibaud: 'Thibaud', perrin: 'Perrin' };
        let id = null;
        while (!id) {
          const nombre = Object.keys(table).length;
          const x = await recit.un(
            Object.keys(D).map((q) => ({
              qui: recit.personnages[q],
              nom: 'Parler à ' + HOMME[q],
              ic: 'parle',
              cle: q,
            })),
            nombre
              ? 'Un prophète a toujours raison, et ça le fatigue. Qui est-ce ?'
              : 'Cherchez un visage de prophète sur le chantier.',
          );
          recit.but(null);
          const A = recit.personnages[x];
          A.halte();
          A.tourne([joueur.x, joueur.z]);
          if (!table[x]) {
            await recit.dits(...D[x]);
          }

          table[x] = 1;
          if (
            !(await recit.choix(x, ['Alors ?', 'Tu cherches encore ?'][+(x === 'oudart')], [
              'Venez poser.', 'Je cherche encore.',
            ]))
          ) {
            id = x;
          }
        }

        partie.choix.tete = id;
        await recit.dit(
          id,
          {
            oudart: 'Je le savais.',
            thibaud: 'Je viens. Doucement, pour le menton.',
            perrin: 'Bon. Mais je garde ma coiffe.',
          }[id],
        );
        recit.tait();
        const acteur = recit.personnages[id];
        if (id !== 'oudart') {
          acteur.va(scene.T[0] + 1.75, scene.T[1] + 0.25, {
            a: [scene.T[0] - 3, scene.T[1] - 0.6],
          });
        }

        lambert.va(scene.T[0] - 0.2, scene.T[1] - 1.9, { a: scene.T });
        const T = (scene.te = new Tete(monde, id, { k: 1.34 }));
        recit.choses.push(T);
        T.pose(scene.T[0], GND + 1.04, scene.T[1], scene.ta);
        await recit.rejoint('lambert', 'Le bloc est prêt. Rejoignez Lambert.');
        lambert.tourne([joueur.x, joueur.z]);
        await recit.dits(
          [
            'lambert',
            'J’ai dégrossi. Le visage est dedans, il suffit d’enlever ce qui n’est pas lui.',
          ],
          ['lambert', 'C’est vous qui le connaissez. Allez-y.'],
        );
        recit.tait();
        {
          const f = [sin(scene.ta), cos(scene.ta)];
          const R = {
            oudart: [
              'Tu me fais les oreilles trop grandes.', 'Elles sont comme ça. Je le savais.',
              'J’ai le droit de respirer ?',
            ],
            thibaud: [
              'Un peu moins de menton, je vous prie.', 'Non. Remettez-en.',
              'Comment ça, on ne peut pas ?',
            ],
            perrin: ['C’est long.', 'Un trou, ça va plus vite.', 'Et ça ne ressemble à personne.'],
          }[id];
          let compte = 0;
          const E = await taille(recit, T, {
            oeil: [scene.T[0] + f[0] * 1.02 + 0.05, GND + 1.53, scene.T[1] + f[1] * 1.02],
            vers: [scene.T[0], GND + 1.36, scene.T[1]],
            txt: tactile()
              ? 'Passez le doigt sur la pierre, le visage est dessous.'
              : 'Tenez le clic et visez avec la souris : le visage est dessous.',
            suit: (p) => {
              if (compte < 3 && p < [0.86, 0.6, 0.34][compte]) {
                recit.crie(id, R[compte++], 3.4);
              }
            },
          });
          void E;
        }

        recit.jeu.son('accord');
        await recit.attend(1.6);
        partie.choix.nez = 0;
        const r = await recit.choix('lambert', 'C’est lui. Le nez est trop grand.', [
          'On n’y touche plus.', 'Encore un petit coup.',
        ]);
        recit.tait();
        if (r) {
          partie.choix.nez = 1;
          await recit.toc('Un petit coup');
          recit.jeu.son('ciseau');
          await recit.attend(0.28);
          recit.jeu.son('fendue');
          T.brise();
          monde.fx.puff(...T.versMonde([0, 0, 1]), 0.22, [0.8, 0.74, 0.62], [-0.3, 0.1, 0], 1.2);
          await recit.attend(2.0);
          await recit.dit(
            id,
            {
              oudart: '… Je le savais.',
              thibaud: '… C’était mon bon côté.',
              perrin: 'Tiens. Ça ne fait même pas mal.',
            }[id],
            { loin: 1 },
          );
          await recit.dit('lambert', 'On dira que c’est ancien.');
        } else {
          await recit.dits(
            ['lambert', 'Bien. Il sera là-haut, on le verra d’en bas.'],
            ['lambert', 'De tout en bas, un grand nez devient juste.'],
          );
        }

        recit.tait();
        await recit.attend(0.5);
        joueur.defige(scene.T[0] - 2.3, scene.T[1] + 0.3);
        const q = await recit.choix('lambert', 'Et la reine ? Je la ferai cet hiver. Qui ?', [
          'Mahaut.', 'Aélis.', 'Ma mère.',
        ]);
        partie.choix.reine = ['mahaut2', 'aelis2', 'ameline2'][q];
        await recit.dit(
          'lambert',
          [
            'Mahaut. Elle va me dire que je tiens mal mon maillet.',
            'Aélis. Il faudra la sculpter en train de parler.',
            'Votre mère. … Je ferai attention au nez.',
          ][q],
        );
        while (
          await recit.choix('lambert', 'On monte les portes ?', ['On les monte.', 'Pas encore.'])
        ) {
          await recit.dit('lambert', 'Je lui ferai des sourcils, en attendant.');
          recit.tait();
          await recit.attend(1);
          await recit.rejoint('lambert', 'Dites à Lambert quand monter les portes.', 'Lui parler');
        }

        recit.tait();
        await recit.attend(0.6);
      },
    },

    // ── Le trou ─────────────────────────────────────────────────────────────
    {
      ouvrages: ['fa-rose'],
      travail: 'couchant',
      avant:
        'En 1207, les trois portes sont debout. Au-dessus, le mur continue, et chacun lève la tête en passant : il manque le trou. Jehanne commande le chantier, maintenant. On l’entend de loin.',
      async joue(recit) {
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        const partie = recit.partie;
        const [cx, cz] = scene.C;
        const A = scene.A;
        const T = scene.T;
        const H = scene.ce;
        const j = recit.personnages.jehanne;
        await recit.attend(1.2);
        await recit.rejoint('jehanne', 'Jehanne vous attend, au bord du plâtre.');
        await recit.dits(
          ['jehanne', 'C’est sec, maître. J’ai dormi à côté, à cause des chats.'],
          ['jehanne', 'Il n’en est passé qu’un.', { montre: [cx - 5.5, GND + 0.05, cz + 3.8] }],
        );
        recit.tait();
        await recit.attend(0.5);
        await recit.dits(
          ['heloise', 'Et mon trou, maître ? Vous n’avez pas oublié mon trou ?', { loin: 1 }],
          [
            'jehanne',
            'Avant de percer, venez voir ça. C’est au tonnelier.',
            { montre: [T[0], GND + 1.05, T[1]] },
          ],
        );
        recit.tait();
        j.va(T[0] + 0.55, T[1] - 1.15, { a: [T[0] - 0.5, T[1]] });
        await recit.agit(
          [T[0], GND + 1.05, T[1]],
          'Regarder le cercle',
          'Regardez le cercle de tonneau, sur la selle.',
          { ic: 'oeil', r: 1.3 },
        );
        recit.but(null);
        scene.ha.montre(false);
        const D = [sin(H.an), cos(H.an)];
        const oeil = [T[0] - D[0] * 0.74, GND + 1.7, T[1] - D[1] * 0.74];
        joueur.fige(oeil, [T[0] + D[0] * 0.02, GND + 1.02, T[1] + D[1] * 0.02], 0.9);
        await recit.attend(1);
        // des deux mains : il plie un peu, puis il refuse
        {
          let u = 0;
          let avancee = 0;
          let t = 0;
          let g = 0;
          const main = (s, o = 0.012) => ({
            g: H.pt(s * (H.larg + o), -0.01, 0.02),
            ax: [0, 1, 0],
            dn: [D[0] * 0.9 + cos(H.an) * s * 0.35, -0.12, D[1] * 0.9 - sin(H.an) * s * 0.35],
            ouv: 1,
          });
          recit.mainsScene = () => ({
            d: main(1, 0.012 + 0.05 * (1 - avancee)),
            g: main(-1, 0.012 + 0.05 * (1 - avancee)),
          });
          recit.but('Serrez-le des deux mains.');
          await recit.tiens('Serrer', 'main', (dt, p) => {
            avancee = clamp(avancee + (p ? dt : -dt) * 5);
            u += ((p ? 1 : 0) - u) * min(1, dt * (p ? 5 : 9));
            H.forme(u * (1 + 0.05 * sin(t * 31) * u));
            if (p) {
              t += dt;
              if ((g -= dt) < 0) {
                g = 0.8;
                recit.jeu.son('grince');
              }
            }

            return t > 1.9;
          });
          recit.but(null);
          await recit.anime(0.35, (v) => {
            H.forme(u * (1 - v) * (1 + 0.4 * sin(v * 9)));
            avancee = 1 - v;
          });
          H.forme(0);
        }

        await recit.dit('jehanne', 'Il ne bouge pas. Chaque bout s’appuie sur l’autre.', {
          libre: 1,
        });
        await recit.dit('jehanne', 'Coupez-le. À un seul endroit.', { libre: 1 });
        recit.tait();
        {
          const objet = recit.chose('hachette');
          const P = H.pt(0, -0.33, 0.02);
          let u = 0;
          const a = H.an + PI;
          recit.mainsScene = () => {
            const b = lerp(0.34, 0.05, u);
            const p = [
              P[0] - D[0] * lerp(0.1, 0.02, u), P[1] + b, P[2] - D[1] * lerp(0.1, 0.02, u),
            ];
            objet.pose(
              p[0] - D[0] * 0.24,
              p[1] - 0.02 + 0.1 * (1 - u),
              p[2] - D[1] * 0.24,
              a,
              -lerp(0.35, PI / 2 - 0.06, u),
            );
            return {
              d: prises(objet, { d: { g: [0, -0.02, 0], ax: [0, 1, 0] } }).d,
              g: { g: H.pt(-H.larg, 0.05, 0.02), ax: [0, 0, 1], dn: [D[0], -0.35, D[1]] },
            };
          };

          await recit.toc('Couper');
          await recit.anime(0.16, (v) => {
            u = -0.12 * sin(v * PI);
          });
          await recit.anime(
            0.09,
            (v) => {
              u = v;
            },
            false,
          );
          recit.jeu.son('craque');
          monde.shake = 0.1;
          recit.mainsScene = null;
          recit.jette(objet);
          await recit.anime(
            0.8,
            (v) => {
              const q = 1 - Math.exp(-v * 7) * cos(v * 21);
              H.forme(0, clamp(q, 0, 1.12));
            },
            false,
          );
        }

        await recit.attend(0.5);
        await recit.dits([
          'jehanne',
          'Voilà. Entamé, il s’ouvre. Un trou rond dans un mur, c’est pareil.',
          { libre: 1 },
        ]);
        recit.tait();
        recit.apprend('cercle');
        await recit.attend(0.5);
        joueur.defige(cx - 8.6, 0.6);
        joueur.regarde(cx + 1, GND, cz, 1.6, 3);
        j.va(cx - 3.4, cz - 6.0, { a: [cx, cz] });
        await recit.attend(1.4);
        await recit.dit(
          'jehanne',
          'Le trait noir, c’est l’arc de la voûte. Il passe juste derrière.',
          {
            montre: [cx + 2.6, GND, cz + 3.4],
          },
        );
        await recit.dit('jehanne', 'Et moi, j’ai pensé à trois trous. Regardez.');
        recit.tait();
        for (const nombre of [0, 1, 2]) {
          recit.jeu.son('raye');
          await recit.anime(0.95, (v) => {
            const liste = [0, 1, 2].map((i) => (i < nombre ? 1 : i === nombre ? v : 0));
            A.montre(1, ...liste);
          });
        }

        const NOM = ['Le petit', 'Le moyen', 'Le grand'];
        const lieu = (n) => [cx - 0.1 * n, GND + 0.1, cz + TROUS[n]];
        let c = null;
        while (c == null) {
          const x = await recit.un(
            [0, 1, 2].map((n) => ({ ou: lieu(n), nom: NOM[n], cle: n, ic: 'marche', r: 0.55 })),
            'Marchez sur le dessin. Quel trou percer dans le mur ?',
          );
          recit.but(null);
          recit.jeu.son('pas');
          if (x === 0) {
            await recit.dits(
              ['heloise', 'Le petit ? On y passera la tête.', { loin: 1 }],
              ['jehanne', 'Il est loin de l’arc. Très loin.'],
            );
          }

          if (x === 1) {
            await recit.dits(
              ['jehanne', 'Il passe à une main de l’arc.', { montre: [cx + 2.1, GND, cz + 3.2] }],
              ['heloise', 'J’y mets douze pétales. Et demi.', { loin: 1 }],
            );
          }

          if (x === 2) {
            await recit.dits(
              ['heloise', 'Celui-là ! On verra le soleil en entier !', { loin: 1 }],
              [
                'jehanne',
                'Il passe sur l’arc. Ici. Et là-bas aussi.',
                { montre: [cx + 1.2, GND, cz + 5.0] },
              ],
            );
          }

          recit.tait();
          if (
            !(await recit.choix('jehanne', 'On perce celui-là ?', [
              'Celui-là.', 'Je regarde encore.',
            ]))
          ) {
            c = x;
          }
        }

        partie.choix.rose = c;
        recit.jeu.son('accord');
        await recit.rejoint('oudart', 'Oudart a suivi tout ça, de son banc.');
        await recit.dit(
          'oudart',
          [
            'Petit trou, petit souci. C’est ce qu’on dit.',
            'Une main. C’est ce qu’il faut, pour bien dormir.',
            'On verra bien. C’est ce qu’on dit, quand on ne voit pas.',
          ][c],
        );
        await recit.dit(
          'maitre',
          [
            'Je n’ai entendu personne crier. C’est reposant.',
            'J’ai entendu Héloïse battre des mains.',
            'J’ai entendu Héloïse crier de joie. Et Jehanne se taire.',
          ][c],
        );
        recit.tait();
        await recit.attend(0.6);
      },
    },

    // ── La roue ─────────────────────────────────────────────────────────────
    {
      avant:
        'On taille tout l’hiver. Des pierres courbes, toutes différentes, une marque sur chacune. Au printemps, Jehanne veut voir la roue entière avant de la monter. Par terre, on a le droit de se tromper.',
      async joue(recit) {
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        const partie = recit.partie;
        const [cx, cz] = scene.C;
        const r = scene.r;
        const rose = partie.choix.rose ?? 1;
        const j = recit.personnages.jehanne;
        const perrin = recit.personnages.perrin;
        const maitre = recit.personnages.maitre;
        const sur = (t, q = 0) => [cx - (r.rm + q) * cos(t), cz + (r.rm + q) * sin(t)];
        await recit.attend(1.2);
        await recit.rejoint('jehanne', 'Jehanne vous attend, devant la roue.');
        await recit.dits(
          ['jehanne', 'Elle est toute là, maître. Sauf une.'],
          ['jehanne', 'C’est la dernière qui ferme. Je vous l’ai gardée.'],
        );
        recit.tait();
        await recit.prend(r.cle, 'Prendre la pierre', 'Prenez la dernière pierre, sur le tréteau.');
        await recit.agit(
          [r.place[0] - 0.5, GND + 0.3, r.place[2]],
          'Fermer le cercle',
          'Il reste un vide dans la couronne. Fermez-la.',
          { ic: 'pose', r: 1.2 },
        );
        recit.but(null);
        {
          const tenu = recit.tenu;
          joueur.fige(
            [r.place[0] - 1.02, GND + 1.66, r.place[2] + 0.1],
            [r.place[0] + 0.1, GND + 0.2, r.place[2]],
            0.7,
          );
          recit.lache();
          await amene(recit, tenu, [r.place[0], r.place[1] + 0.28, r.place[2]], -PI / 2, 0.7);
          await recit.anime(
            0.3,
            (v) => {
              tenu.pose(
                r.place[0],
                lerp(r.place[1] + 0.28, r.place[1], v * v),
                r.place[2],
                -PI / 2,
              );
            },
            false,
          );
          recit.jeu.son('fond');
          monde.shake = 0.16;
          monde.fx.puff(
            r.place[0],
            GND + 0.15,
            r.place[2],
            0.5,
            [0.8, 0.77, 0.7],
            [-0.3, 0.1, 0],
            1.2,
          );
          await recit.attend(0.8);
          joueur.defige(r.place[0] - 1.7, r.place[2] + 0.2);
        }

        j.va(...sur(0.55, 0.9), { a: [joueur.x, joueur.z] });
        await recit.dit('jehanne', 'Fermée. Perrin, montez dessus.');
        recit.tait();
        const P = sur(-0.42);
        const v = perrin.va(...P, { a: [joueur.x, joueur.z] });
        joueur.regarde(P[0], GND + 1.4, P[1], 3.5, 2.6);
        await Promise.race([v, recit.attend(6)]);
        perrin.hy = 0.06;
        recit.jeu.son('choc');
        monde.shake = 0.1;
        await recit.attend(0.7);
        await recit.dit('perrin', 'Ça tient. Et je sors de table.');
        recit.tait();
        perrin.hy = 0;
        perrin.va(cx - 7.6, -4.2, { a: [cx, cz] });
        maitre.fait('repos');
        maitre.va(...scene.b.a2(0.42, 0.9), { a: [cx, cz] });
        await recit.rejoint(
          'maitre',
          'Le vieux maître s’est levé. Allez le chercher.',
          'Lui donner le bras',
        );
        await recit.dit('maitre', 'On me dit qu’il y a une roue par terre. Mène-moi au milieu.');
        recit.tait();
        maitre.accompagne(true);
        await recit.pres(cx, cz, 1.0, 'Menez le vieux maître au milieu de la roue.');
        recit.but(null);
        maitre.accompagne(false);
        joueur.vers(cx - 0.55, cz + 0.2);
        await Promise.race([
          maitre.va(cx + 0.75, cz - 0.25, { a: [cx - 0.55, cz + 0.2] }),
          recit.attend(6),
        ]);
        maitre.halte();
        maitre.tourne([joueur.x, joueur.z]);
        await recit.attend(0.3);
        await recit.dit(
          'maitre',
          [
            'J’ai compté : quatre pas, du bord au milieu. C’est un judas.',
            'J’ai compté : six pas, du bord au milieu. Tu es fou, petit. Continue.',
            'J’ai compté : huit pas, du bord au milieu. Et l’arc, il passe où ?',
          ][rose],
        );
        const mot = (partie.choix.mot = await recit.choix(
          'maitre',
          'Dis-moi à quoi elle ressemble.',
          ['À une fleur.', 'À une roue de char.', 'À un soleil.'],
        ));
        await recit.dit(
          'maitre',
          [
            'Une fleur. À mon âge, on m’en apporte de moins lourdes.',
            'Une roue. Alors elle ira quelque part.',
            'Un soleil. Celui-là, je le verrai peut-être.',
          ][mot],
        );
        recit.tait();
        await recit.attend(0.4);
        j.va(cx - 2.4, cz + 1.2, { a: [cx, cz] });
        await recit.rejoint('jehanne', 'Jehanne a une question.');
        while (
          await recit.choix('jehanne', 'On la démonte, et on la remonte là-haut ?', [
            'On la monte.', 'Pas encore.',
          ])
        ) {
          await recit.dit('jehanne', 'On est bien, dedans. Je comprends.');
          recit.tait();
          await recit.attend(1);
          await recit.rejoint('jehanne', 'Dites à Jehanne quand monter la roue.', 'Lui parler');
        }

        await recit.dit('jehanne', 'Toute la roue, là-haut ! Et personne ne court !');
        recit.tait();
        await recit.attend(0.6);
      },
    },

    // ── Le dégel ────────────────────────────────────────────────────────────
    {
      si: (recit) => recit.partie.choix.rose === 2,
      avant:
        'On l’a montée en septembre. En février, au dégel, l’arc s’est ouvert d’une main, et la roue avec. Personne n’était dessous. On a mis six semaines à tout redescendre.',
      async joue(recit) {
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        const partie = recit.partie;
        const [cx, cz] = scene.C;
        const A = scene.A;
        const T = scene.T;
        const j = recit.personnages.jehanne;
        await recit.attend(1.2);
        await recit.rejoint('jehanne', 'Jehanne vous attend, devant le cercle coupé.');
        await recit.dits(
          [
            'jehanne',
            'L’arc passait dedans, maître. Le cercle n’était plus entier.',
            { montre: [T[0], GND + 1.05, T[1]] },
          ],
          ['jehanne', 'Alors il s’est ouvert.'],
        );
        recit.tait();
        await recit.rejoint('heloise', 'Héloïse n’a encore rien dit. Ce n’est pas normal.');
        {
          await recit.dit('heloise', 'C’est ma faute. J’ai applaudi.');
          const r = await recit.choix('heloise', 'Un trou pareil. J’y aurais mis tout le ciel.', [
            'J’ai applaudi aussi.', 'On l’a vue, au moins.',
          ]);
          await recit.dit(
            'heloise',
            r
              ? 'Cinq mois. Même les pigeons avaient peur d’entrer.'
              : 'Alors, cette fois, on sera deux à mesurer.',
          );
        }

        recit.tait();
        await recit.rejoint('oudart', 'Les deux anciens se sont trouvé un banc.', 'Lui parler');
        await recit.dits(
          ['oudart', 'Quand elle s’est ouverte, personne n’a crié. C’était pire.'],
          ['maitre', 'C’est un beau banc, ta grande roue. Un peu dur.'],
        );
        recit.tait();
        // on efface soi-même le grand cercle
        const rayon2 = TROUS[2];
        const t = 0.42;
        const G = [cx - rayon2 * cos(t), cz + rayon2 * sin(t)];
        await recit.agit(
          [G[0], GND + 0.1, G[1]],
          'Effacer le trait',
          'Effacez le grand cercle, sur le plâtre.',
          { r: 1.3 },
        );
        recit.but(null);
        {
          const h = chiffon(recit);
          const D = [cos(t), -sin(t)];
          const N = [sin(t), cos(t)];
          joueur.fige(
            [G[0] - D[0] * 0.78, GND + 1.22, G[1] - D[1] * 0.78],
            [G[0] + D[0] * 0.06, GND + 0.05, G[1] + D[1] * 0.06],
            0.8,
          );
          let u = 0;
          let ph = 0;
          let b = 0;
          let g = 0;
          recit.mainsScene = () => {
            const s = sin(ph) * (0.1 + 0.2 * u);
            const f = 0.05 * cos(ph * 0.5);
            const p = [G[0] + N[0] * s + D[0] * f, GND + EP + 0.002, G[1] + N[1] * s + D[1] * f];
            h.pose(p[0], p[1] + 0.05 * (1 - b), p[2], ph * 0.1);
            return {
              d: {
                g: [p[0] - D[0] * 0.02, p[1] + 0.045 + 0.05 * (1 - b), p[2] - D[1] * 0.02],
                ax: [N[0], 0, N[1]],
                dn: [0, -1, 0],
                ouv: 1,
              },
            };
          };

          await recit.attend(0.7);
          recit.but('Frottez.');
          await recit.tiens('Frotter', 'main', (dt, on) => {
            b += ((on ? 1 : 0) - b) * min(1, dt * 7);
            if (on) {
              ph += dt * 9.5;
              u = min(1, u + dt * 0.34);
              A.gratte(G[0] - cx, G[1] - cz, u * 1.25);
              if ((g -= dt) < 0) {
                g = 0.33;
                recit.jeu.son('toile');
              }
            }

            return u >= 1;
          });
          recit.but(null);
          recit.mainsScene = null;
          recit.jette(h);
          joueur.defige(G[0] - D[0] * 1.5, G[1] - D[1] * 1.5);
          await recit.anime(1.6, (v) => {
            A.gratte(G[0] - cx, G[1] - cz, 1.25 + v * 12);
          });
          A.force(1, 1, 0.16).gratte(0, 0, 0);
        }

        j.va(cx - 3.4, cz - 6.0, { a: [cx, cz] });
        await recit.dit('jehanne', 'Il en reste deux. Et l’arc n’a pas bougé, lui.', {
          loin: 1,
          montre: [cx + 0.6, GND, cz + 2.6],
        });
        recit.tait();
        let c = null;
        while (c == null) {
          const x = await recit.un(
            [0, 1].map((n) => ({
              ou: [cx - 0.1 * n, GND + 0.1, cz + TROUS[n]],
              nom: ['Le petit', 'Le moyen'][n],
              cle: n,
              ic: 'marche',
              r: 0.55,
            })),
            'Marchez sur le dessin. Quel trou percer, cette fois ?',
          );
          recit.but(null);
          recit.jeu.son('pas');
          if (x) {
            await recit.dit('jehanne', 'Il passe à une main de l’arc. J’ai remesuré ce matin.', {
              montre: [cx + 2.1, GND, cz + 3.2],
            });
          } else {
            await recit.dit('jehanne', 'Il est loin de l’arc. Très loin.');
          }

          recit.tait();
          if (
            !(await recit.choix('jehanne', 'On perce celui-là ?', [
              'Celui-là.', 'Je regarde encore.',
            ]))
          ) {
            c = x;
          }
        }

        partie.choix.rose = c;
        partie.choix.casse = 1;
        recit.jeu.son('accord');
        await recit.dit(
          'heloise',
          c
            ? 'Douze pétales. Et demi. Je n’applaudis pas.'
            : 'J’y passerai la tête. Et je n’applaudis pas.',
          { loin: 1 },
        );
        await recit.dit('jehanne', 'On remonte ! Et cette fois, j’appuierai dessus moi-même !');
        recit.tait();
        await recit.attend(0.6);
      },
    },

    // ── Le banc ─────────────────────────────────────────────────────────────
    {
      ouvrages: ['fa-rose'],
      travail: 'rose',
      avant:
        'La roue est en place, et elle tient. En décembre, la neige arrête tout. Oudart voudrait voir la ville d’en haut, mais ses genoux ont encore voté contre. Alors on monte le banc.',
      async fait(recit) {
        const partie = recit.partie;
        const r = partie.choix.rose === 0 ? 0.62 : 1;
        if ((partie.par.rose ?? 1) !== r) {
          await recit.jeu.rebatit({ rose: r });
        }
      },
      async joue(recit) {
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        const partie = recit.partie;
        const w = scene.w;
        const P = scene.P;
        const X = P.X;
        const oudart = recit.personnages.oudart;
        const maitre = recit.personnages.maitre;
        const perrin = recit.personnages.perrin;
        await recit.attend(1.2);
        await recit.rejoint('jehanne', 'Jehanne a fait préparer un drôle de plateau.');
        await recit.dits(
          [
            'jehanne',
            'Perrin marche dans la roue, la corde s’enroule, et vous montez.',
            { montre: [P.W.x, GND + 2.2, P.W.z] },
          ],
          ['jehanne', 'Bras levé, il avance. Bras baissé, il s’arrête.'],
        );
        recit.tait();
        await recit.agit(
          [X - 0.5, P.y + 0.3, 0.9],
          'Monter dessus',
          'Montez sur le plateau, avec les deux anciens.',
          { ic: 'marche', r: 1.7 },
        );
        recit.but(null);
        recit.jeu.son('pasBois');
        joueur.fige([X - 0.15, P.y + OEIL, 0.74], [X, P.y + 1.15, -0.79], 1.0);
        await recit.attend(1.05);
        joueur.defige();
        P.monte(-0.15, 0.74, [X, -0.79]);
        recit.jeu.son('bois');
        const suivre = recit.chaque(() => {
          for (const A of scene.fo) {
            A.vise = [X, P.y + 1.2, 0];
          }

          recit.personnages.jehanne.vise = [X, P.y + 1.2, 0];
        });
        await recit.dits(
          ['oudart', 'Quarante ans que je l’interdis. On ne monte jamais avec la charge.'],
          ['maitre', 'Nous ne sommes pas une charge. Nous sommes un banc.'],
        );
        recit.tait();
        // les têtes de la porte
        await hisserA(recit, P, 3.95, 'Levez le bras. En bas, Perrin marchera.');
        {
          const point = CONSOLES;
          const H = [w - point.x, point.y + 0.28, -point.z];
          oudart.vise = H;
          joueur.regarde(H[0], H[1], H[2], 2.6, 2.6);
          await recit.attend(1.5);
          await recit.dits(
            ...{
              oudart: [
                ['oudart', 'Il a l’air fatigué, celui-là.', { montre: H }],
                ['maitre', 'C’est toi.'],
                ['oudart', partie.choix.nez ? '… On m’a cassé le nez.' : '… Je le savais.'],
              ],
              thibaud: [
                [
                  'oudart',
                  'Le menton de Thibaud. Il doit prendre la pluie en premier.',
                  { montre: H },
                ],
                partie.choix.nez ? ['maitre', 'Et le nez ?'] : ['maitre', 'Il parle, là-haut ?'],
                partie.choix.nez
                  ? ['oudart', 'C’est ancien, il paraît.']
                  : ['oudart', 'Non. C’est le meilleur Thibaud que je connaisse.'],
              ],
              perrin: [
                ['oudart', 'Perrin, en prophète. Il doit voir venir les trous.', { montre: H }],
                ['maitre', 'Il sourit ?'],
                [
                  'oudart',
                  partie.choix.nez
                    ? 'Il n’a plus de nez. Il sourit quand même.'
                    : 'Oui. Il regarde par terre, et il sourit.',
                ],
              ],
            }[partie.choix.tete || 'oudart'],
          );
          oudart.vise = null;
          recit.tait();
        }

        // un locataire
        const nid = scene.nid;
        const G = new Pigeon(recit, [nid[0], nid[1], nid[2]], -PI / 2).montre(false);
        await hisserA(recit, P, scene.nid[1] - 1.5, 'Levez le bras, on continue.');
        {
          const R = [X + 0.98, P.y + 1.065, -1.22];
          oudart.vise = R;
          G.montre(true);
          joueur.regarde(R[0], R[1], R[2], 3.4, 2.6);
          await G.envole([[X + 3.4, P.y + 3.4, 3.0], [X + 2.2, P.y + 2.1, 0.4], R], 1.5);
          G.revient(R, 0.5);
          recit.jeu.son('plume');
          await recit.attend(0.8);
          G.regarde(1);
          recit.jeu.son('roucoule');
          await recit.attend(1.1);
          await recit.dits(
            ['oudart', 'Tiens. Un locataire.', { montre: G.pt() }],
            ['maitre', 'Il paie ?'],
            ['oudart', 'Il roucoule.'],
          );
          recit.tait();
          await recit.attend(0.5);
          oudart.vise = nid;
          joueur.regarde(nid[0], nid[1], nid[2], 3, 3);
          await G.envole(
            [
              [X + 0.2, P.y + 2.3, 0.3], [X - 0.5, P.y + 1.9, 3.4],
              [nid[0] - 0.5, nid[1] + 0.2, nid[2]], [nid[0] + 0.1, nid[1], nid[2]],
            ],
            1.7,
          );
          await recit.attend(0.8);
          await recit.dit('oudart', 'Il habite dans un trou de boulin. Il fallait les reboucher.', {
            libre: 1,
          });
          oudart.vise = null;
          recit.tait();
        }

        // devant le trou
        const D = monde.plan.D;
        const yr = D.yS + 2.6;
        await hisserA(recit, P, yr - 1.75, 'Levez le bras. La roue est juste au-dessus.');
        oudart.vise = [w, yr, 0];
        joueur.regarde(w + 14, yr - 1.2, 0, 3, 2.4);
        await recit.attend(2.6);
        await recit.dits(
          ['maitre', 'L’air a changé. Il sent la cire. On est devant le trou ?'],
          ['oudart', 'Devant. On voit d’un bout à l’autre.', { montre: [w + 14, yr - 1.2, 0] }],
          ['oudart', 'Il a dit qu’il le ferait, et il l’a fait. … Je ne le savais pas.'],
        );
        oudart.vise = null;
        recit.tait();
        // tout en haut
        await hisserA(recit, P, 30.2, 'Levez le bras. Jusqu’en haut.');
        joueur.regarde(w - 60, 14, 4, 3.4, 1.9);
        await recit.attend(3.4);
        oudart.vise = [w - 60, 10, 30];
        maitre.vise = [w - 40, 44, 40];
        await recit.dit(
          'oudart',
          'Quand je suis arrivé ici, il y avait un pré. Et un petit qui courait partout.',
        );
        recit.tait();
        await recit.attend(0.6);
        {
          const L = [
            ['Les toits, sous la neige.', 'Je me disais aussi. Quel silence.', [w - 62, 3, -16]],
            ['Des gens. Ils lèvent la tête.', 'Alors on a réussi.', [w - 29, GND + 1, 4]],
            [
              'La rivière, tout au bout.', 'C’est ce que tu criais, à neuf ans.',
              [w - 74, -2, riverZ(w - 74)],
            ],
          ];
          const reste = [0, 1, 2];
          let q = 'Raconte, petit. Qu’est-ce qu’on voit ?';
          while (reste.length) {
            const i = reste.splice(
              await recit.choix(
                'maitre',
                q,
                reste.map((i) => L[i][0]),
              ),
              1,
            )[0];
            recit.tait();
            joueur.regarde(...L[i][2], 2.8, 2.2);
            await recit.attend(2.3);
            await recit.dit('maitre', L[i][1], { libre: 1 });
            recit.tait();
            q = 'Et puis ?';
          }
        }

        {
          const H = [15.75, 16.45, 17.4];
          const R = [
            ['oudart', 'Il se couche plus tard, vu d’ici. On a gagné un peu de jour.'],
            ['oudart', 'Ils allument. On dirait qu’ils répondent.'],
            ['maitre', 'Il fait nuit, maintenant ?'],
          ];
          let h = TEMPS.banc.h;
          let i = 0;
          while (
            i < 3 &&
            !(await recit.choix('oudart', i ? 'Encore un peu ?' : 'On reste encore un peu ?', [
              'On reste.', 'On redescend.',
            ]))
          ) {
            recit.tait();
            const a = h;
            const b = H[i];
            h = b;
            joueur.regarde(w - 60, i < 2 ? 12 : 26, 34, 4.5, 1.4);
            await recit.anime(5.5, (v) => {
              recit.heure(lerp(a, b, v), true);
              if (i === 2) {
                monde.pose = 1 + 0.7 * v;
              }
            });
            await recit.dit(...R[i], { libre: 1 });
            if (i === 2) {
              await recit.dits(
                ['oudart', 'Oui. On ne voit plus rien.', { libre: 1 }],
                ['maitre', 'Bienvenue.'],
              );
            }

            recit.tait();
            i++;
          }
        }

        await recit.dits(
          [
            'oudart',
            'Compte les assises, un jour, pour voir. Moi, je me trompe toujours vers quarante.',
          ],
          ['oudart', 'Allez. Dis à Perrin de redescendre. Doucement. J’ai tout mon temps.'],
        );
        recit.tait();
        {
          let v = 0;
          const y = P.y;
          recit.jeu.son('grince');
          await recit.anime(
            4.6,
            (u) => {
              v = u * u * (3 - 2 * u);
              P.va(lerp(y, y - 3.2, v), -0.7);
            },
            false,
          );
          P.v = 0;
        }

        suivre();
      },
    },

    // ── Quarante ────────────────────────────────────────────────────────────
    {
      gratuit: 1,
      avant:
        'Oudart s’est endormi sur son banc, un matin de mars, au soleil. On a attendu midi pour le réveiller. Il a fini assis.',
      async joue(recit) {
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        const partie = recit.partie;
        const w = scene.w;
        const b = scene.b;
        const maitre = recit.personnages.maitre;
        const perrin = recit.personnages.perrin;
        const j = recit.personnages.jehanne;
        const ans = lettres((partie.choix.casse ? 1212 : 1210) - 1163);
        await recit.attend(1.6);
        await recit.rejoint('perrin', 'Perrin est là, avec sa pelle.');
        await recit.dit('perrin', 'Je lui ai fait un beau trou. Le plus droit de ma vie.');
        {
          const r = await recit.choix(
            'perrin',
            'J’ai pris mon temps. Il disait toujours que j’allais trop vite.',
            ['Il l’aurait mesuré.', 'Merci, Perrin.'],
          );
          await recit.dit(
            'perrin',
            r ? '… C’est mon métier.' : 'Je l’ai mesuré pour lui. Deux fois.',
          );
        }

        recit.tait();
        await recit.agit(
          [b.a2(-0.36, 0.2)[0], GND + 0.6, b.a2(-0.36, 0.2)[1]],
          'S’asseoir',
          'Le vieux maître est seul sur le banc. Il reste une place.',
          { r: 1.6 },
        );
        recit.but(null);
        {
          const g = scene.pg;
          const P0 = [g.x, g.y, g.z, g.a, g.rz];
          const q = b.a2(-1.12, 0.25);
          await recit.anime(0.8, (v) => {
            g.pose(
              lerp(P0[0], q[0], v),
              lerp(P0[1], GND + 0.01, v) + 0.3 * sin(v * PI),
              lerp(P0[2], q[1], v),
              P0[3],
              0,
              lerp(P0[4], PI / 2 - 0.2, v),
            );
          });
          recit.jeu.son('bois');
        }

        const as = b.a2(-0.36, 0.12);
        const oeil = [as[0], GND + 1.22, as[1]];
        const c40 = [scene.q40.x, scene.q40.y, 6.1];
        joueur.fige(oeil, [w - 3.6, GND + 2.2, 6.0], 1.3);
        await recit.attend(1.8);
        maitre.vise = [w - 8, 9, 4];
        const cote = [maitre.x, GND + 1.18, maitre.z];
        const vers = async (v, s) => {
          const morceau = joueur.fixe.v.slice();
          await recit.anime(s, (u) => {
            joueur.fixe.v = morceau.map((q, i) => lerp(q, v[i], u));
          });
        };

        joueur.fixe.d = 0.001;
        await vers(cote, 0.9);
        await recit.dits(
          ['maitre', 'Il t’a gardé la place. Elle est encore tiède, au soleil.'],
          ['maitre', 'Il recomptait le mur tous les jours. Il se trompait toujours vers quarante.'],
          ['maitre', 'Compte pour moi. Depuis le bas.'],
        );
        recit.tait();
        const R = scene.rg;
        const L = recit.suit(new Rang(monde, w, 6.25, R));
        const G = (scene.pi = new Pigeon(recit, scene.nid, -PI / 2).montre(false));
        const compter = async (L, n0, n1, txt, vit) => {
          const y0 = n0 ? R[n0 - 1].y1 : GND + 1.4;
          let t = n0;
          let der = n0;
          let g = y0;
          await vers([w - 3.6, y0, 6.0], 0.8);
          recit.but(txt);
          await recit.tiens('Compter', 'oeil', (dt, on) => {
            if (on) {
              t += dt * vit * clamp(0.45 + t / 22, 0.45, 1.25);
            }

            const n = min(n1, floor(t));
            if (n !== der) {
              der = n;
              L.sur(n);
              recit.jeu.son('clic');
              if (n) {
                recit.but(lettres(n)[0].toUpperCase() + lettres(n).slice(1) + '…');
              }
            }

            const y = n > n0 ? L.y : y0;
            g += (y - g) * min(1, dt * 4);
            joueur.fixe.v[1] = max(GND + 1.4, g - 0.2);
            return t >= n1 + 0.4;
          });
        };

        // presque quarante
        await compter(L, 0, 39, 'Comptez les assises du contrefort, une par une.', 5.2);
        const part = async (Lq, s) => {
          const st = recit.chaque(() => {
            const fixe = joueur.fixe;
            const distance = hypot(G.p[0] - oeil[0], G.p[2] - oeil[2]);
            if (fixe && G.vol && distance < 13) {
              fixe.v = fixe.v.map((x, i) => x + (G.p[i] - x) * 0.22);
            }
          });
          G.revient(scene.nid, -PI / 2);
          await G.envole(Lq, s);
          st();
        };

        const av = [cos(b.a - 0.3), -sin(b.a - 0.3)];
        const dv = [sin(b.a - 0.3), cos(b.a - 0.3)];
        const pr = (d, u, h) => [
          oeil[0] + dv[0] * d + av[0] * u, oeil[1] + h, oeil[2] + dv[1] * d + av[1] * u,
        ];
        const file = (s) => [
          [w - 6.0, scene.nid[1] + 0.3, 6.0], pr(7.5, -0.9 * s, 5.6), pr(3.6, -0.5 * s, 1.5),
          pr(2.1, 0.5 * s, 0.5), pr(2.5, 2.6 * s, 1.3), pr(4.5, 8 * s, 4.6),
        ];
        recit.but(null);
        L.sur(0);
        monde.shake = 0.12;
        await part(file(1), 2.7);
        await recit.attend(0.5);
        await vers(cote, 0.7);
        {
          const r = await recit.choix('maitre', 'Tu as sursauté. Combien ?', [
            'C’était un pigeon.', 'Quarante. Je crois.',
          ]);
          if (r) {
            await recit.dit(
              'maitre',
              'On ne croit pas, on compte. C’est ce qu’il dirait. … J’ai entendu des ailes.',
            );
          }

          await recit.dits(
            ['maitre', 'Un pigeon. C’était donc ça.'],
            ['maitre', ans[0].toUpperCase() + ans.slice(1) + ' ans qu’il accuse ses yeux.'],
          );
        }

        if (!(await recit.choix('maitre', 'Tu recommences ?', ['Je recommence.', 'Je laisse.']))) {
          recit.tait();
          await compter(L, 24, 39, 'Reprenez à vingt-quatre. Doucement.', 4.4);
          recit.but(null);
          L.sur(0);
          monde.shake = 0.1;
          await part(file(-1), 2.6);
          await recit.attend(0.3);
          await vers(cote, 0.7);
          await recit.dit('maitre', 'Un autre ?');
          await recit.choix('maitre', 'Il avait donc de la famille.', ['Ils sont deux, au moins.']);
        }

        await recit.dit('maitre', 'Laisse. Il faut bien qu’il reste quelque chose à compter.');
        recit.tait();
        L.ote();
        // la pierre de Jehanne
        const v = j.va(scene.T[0] - 0.55, scene.T[1] - 1.05, { a: [b.x, b.z], vite: 1 });
        joueur.defige(...b.a2(-0.5, 1.1));
        await Promise.race([v, recit.attend(7)]);
        j.tourne([joueur.x, joueur.z]);
        await recit.dits(
          [
            'jehanne',
            'Au quarantième rang, il manque une pierre, maître. Je l’ai fait exprès.',
            { montre: [scene.q40.x, scene.q40.y, 6.42] },
          ],
          [
            'jehanne',
            'La voilà. Il n’avait pas de marque. Il disait : un parlier, ça compte, ça ne signe pas.',
          ],
        );
        recit.tait();
        await recit.agit(
          [scene.T[0], GND + 0.8, scene.T[1]],
          'Regarder la pierre',
          'Allez voir la pierre, sur le tréteau.',
          { ic: 'oeil', r: 1.4 },
        );
        recit.but(null);
        partie.choix.marque = await recit.choix(
          'jehanne',
          'Il lui en faut une, cette fois. Laquelle ?',
          ['Sa règle.', 'Son banc.'],
        );
        await recit.dit(
          'jehanne',
          partie.choix.marque
            ? 'Son banc. Son premier ouvrage assis.'
            : 'Sa règle. Avec les encoches.',
        );
        recit.tait();
        const liste = [
          [
            [[-0.13, 0], [0.13, 0]], [[-0.09, 0], [-0.09, 0.035]], [[0, 0], [0, 0.05]],
            [[0.09, 0], [0.09, 0.035]],
          ],
          [
            [[-0.12, 0.04], [0.12, 0.04]], [[-0.08, 0.04], [-0.105, -0.06]],
            [[0.08, 0.04], [0.105, -0.06]],
          ],
        ][partie.choix.marque];
        const P = [scene.T[0], GND + 0.435 + 0.32, scene.T[1]];
        const an = -PI / 2 + 0.5;
        const D1 = [cos(an), 0, -sin(an)];
        const H1 = [-sin(an), 0, -cos(an)];
        const liste2 = [];
        await coups(recit, P, liste.length, 'Gravez sa marque dans la pierre.', {
          nom: 'Graver',
          a: an,
          d: 0.92,
          h: 1.55,
          son: 'ciseau',
          fn: (i) => {
            liste2.push(recit.suit(new Marque(monde, [liste[i]], P, D1, [0, 1, 0], 0.012, H1)));
            monde.fx.puff(P[0], P[1] + 0.03, P[2], 0.12, [0.8, 0.75, 0.64], [0, 0.4, 0], 0.6);
          },
        });
        recit.jeu.son('accord');
        await recit.attend(0.4);
        {
          maitre.fait('repos');
          const zx = [scene.T[0] + 0.72, scene.T[1] - 0.4];
          const z = maitre.va(...zx, { a: scene.T });
          j.va(scene.T[0] + 0.1, scene.T[1] - 1.5, { a: scene.T });
          await Promise.race([z, recit.attend(8)]);
          maitre.halte();
          maitre.tourne(scene.T);
          maitre.fait('table');
          perrin.va(scene.T[0] - 0.55, scene.T[1] + 1.25, { a: scene.T, vite: 1 });
          maitre.vise = [scene.T[0], GND + 0.7, scene.T[1]];
          joueur.regarde(maitre.x, GND + 0.84, maitre.z, 2.6, 3);
          await recit.attend(1.8);
          await recit.dits([
            'maitre',
            partie.choix.marque
              ? 'Des pieds. Une planche. … C’est lui.'
              : 'Une encoche. Une autre. … C’est lui.',
            { libre: 1 },
          ]);
          maitre.fait('repos');
          maitre.vise = null;
          recit.tait();
        }

        // on la monte : Perrin porte, le joueur tire
        const siege = b.a2(-0.36, 0.2);
        const X = w - 4.95;
        const y1 = scene.q40.y - 0.2;
        const o = scene.pr;
        const lent = (cible, v = 3) =>
          recit.chaque((dt) => {
            const fixe = joueur.fixe;
            if (fixe) {
              const c = min(1, dt * v);
              const g = cible();
              fixe.v = fixe.v.map((q, i) => q + (g[i] - q) * c);
            }
          });
        {
          const cd = recit.corde(0.016, 14);
          const co = recit.corde(0.016, 2);
          const ti = [w - 8.6, 3.4];
          const li = recit.chose(lien(), freeCraft()).pose(0, -30, 0);
          const porte = (async () => {
            maitre.va(...b.a2(0.36, 0.66), { a: b.a }).then(async () => {
              await recit.attend(0.5);
              const a0 = [maitre.p.x, maitre.p.z];
              const a1 = b.a2(0.36, -0.03);
              maitre.fait('assis');
              await recit.anime(0.6, (u) => {
                maitre.p.x = lerp(a0[0], a1[0], u);
                maitre.p.z = lerp(a0[1], a1[1], u);
              });
            });
            recit.crie('perrin', 'Moi, le poids. Vous, la corde.', 3);
            const g = scene.br;
            const ici = (x, z, angle) => {
              const u = sin(angle);
              const v = cos(angle);
              g.pose(x + u * 1.22, GND, z + v * 1.22, angle - PI / 2);
              for (const c of [o, li]) {
                c.pose(x + u * 1.1, GND + 0.52, z + v * 1.1, angle - PI / 2);
              }
            };

            const st0 = scene.stb;
            await perrin.va((g.x + scene.T[0]) / 2 + 0.5, (g.z + scene.T[1]) / 2 + 0.5, {
              a: scene.T,
              vite: 1,
            });
            perrin.fait('pose');
            for (const q of liste2) {
              q.ote();
            }

            const a0 = [o.x, o.y, o.z, o.a, o.rx];
            await recit.anime(1.3, (u) => {
              o.pose(
                lerp(a0[0], g.x - sin(st0[2]) * 0.12, u),
                lerp(a0[1], GND + 0.52, u) + 0.35 * sin(PI * u),
                lerp(a0[2], g.z - cos(st0[2]) * 0.12, u),
                lerp(a0[3], st0[2] - PI / 2, u),
                a0[4] * (1 - u),
              );
            });
            perrin.fait('repos');
            await perrin.va(st0[0], st0[1], { a: st0[2] });
            await recit.attend(0.35);
            ici(perrin.p.x, perrin.p.z, perrin.p.a);
            const st = recit.chaque(() => ici(perrin.p.x, perrin.p.z, perrin.p.a));
            await perrin.va(X - 1.92, 6.5, { a: PI / 2, porte: 'BROUETTE' });
            await recit.attend(0.7);
            st();
            ici(X - 1.92, 6.5, PI / 2);
            perrin.va(ti[0] - 1.3, ti[1] + 1.2, { a: [X, 5], vite: 1 });
          })();
          co.tend([X, 34.33, 6.5], [X, GND + 1.0, 6.5]);
          cd.tend([X, 34.33, 4.16], [X - 0.2, GND + 0.05, 4.0]);
          await recit.agit(
            [X - 0.5, GND + 1.0, 4.0],
            'Prendre la corde',
            'Prenez la corde, au pied du mur.',
            { ic: 'corde', r: 2.6 },
          );
          recit.but(null);
          const pos = [X, GND, 6.5];
          const pl = (u) => {
            const q = clamp((u - 0.93) / 0.07);
            const e = clamp(u / 0.07);
            const x = (pos[0] =
              lerp(lerp(X - 0.82, X, e * e * (3 - 2 * e)), scene.q40.x - 0.24, q) +
              0.04 * (1 - u) * sin(u * 21));
            const y = (pos[1] = lerp(GND + 0.52, y1, u));
            const z = (pos[2] = lerp(6.5, 6.52, q));
            for (const c of [o, li]) {
              c.pose(x, y, z, PI / 2 + (e - q) * (0.18 + 0.34 * sin(u * 17 + 1)));
            }

            co.tend([X, 34.33, 6.5], [x, y + 0.47, z]);
          };

          joueur.fige([ti[0], GND + OEIL, ti[1]], [o.x, o.y + 0.3, o.z], 0.8);
          await recit.attend(0.8);
          joueur.fixe.d = 0.001;
          {
            const s0 = lent(() => [o.x, max(o.y + 0.3, GND + 0.8), o.z], 4);
            await Promise.race([porte, recit.attend(14)]);
            s0();
          }

          pl(0);
          j.va(ti[0] - 1.6, ti[1] - 0.7, { a: [X, 5], vite: 1 });
          await recit.attend(0.3);
          const st = lent(() => [pos[0], pos[1] + 0.5, pos[2] - 0.3]);
          const h = await hisse(
            recit,
            cd,
            () => [X, 34.33, 4.16],
            6,
            'Tirez. Perrin et Jehanne tirent avec vous.',
            pl,
            {
              nom: 'Tirer',
              cote: -0.3,
              dit: (i) => {
                if (i === 1) {
                  recit.crie('perrin', 'Je fais la moitié lourde !', 3);
                }

                if (i === 4) {
                  recit.crie('macon', 'Encore un peu ! Je la tiens !', 3);
                }
              },
            },
          );
          scene.ma.fait('pose');
          await recit.anime(1.3, (u) => {
            const x = lerp(scene.q40.x - 0.24, scene.q40.x + 0.154, u);
            const z = lerp(6.52, 6.42, u);
            o.pose(x, y1, z, PI / 2);
            li.pose(x, y1, z, PI / 2);
            co.tend([X, 34.33, 6.5], [x - 0.1, y1 + 0.45, 6.5]);
          });
          recit.jette(li);
          recit.suit(
            new Marque(
              monde,
              liste,
              [scene.q40.x - 0.007, scene.q40.y, 6.42],
              [0, 0, 1],
              [-1, 0, 0],
              0.016,
            ),
          );
          recit.jeu.son('fond');
          scene.o40.montre(false);
          monde.fx.puff(
            scene.q40.x - 0.05,
            scene.q40.y,
            6.42,
            0.4,
            [0.8, 0.76, 0.66],
            [-0.3, 0.1, 0],
            1.2,
          );
          co.montre(false);
          scene.ma.fait('repos');
          st();
          h.fin();
          recit.jette(cd);
          await recit.attend(0.5);
          G.p = [w - 13, 20, 2];
          G.montre(true);
          G.vol = 1;
          const s2 = lent(() => [scene.q40.x, scene.q40.y, 6.0]);
          await G.envole([[w - 8, 18, 4], [w - 4.4, scene.q40.y + 0.5, 5.4], scene.nid], 1.9);
          G.revient(scene.nid, -PI / 2);
          await recit.attend(0.5);
          s2();
        }

        await recit.dits(
          ['jehanne', 'Juste à côté du pigeon.', { libre: 1 }],
          ['perrin', 'Ils vont pouvoir se plaindre ensemble.', { libre: 1 }],
        );
        recit.tait();
        joueur.defige(w - 9.0, 3.2);
        await recit.dit('jehanne', 'Comme ça, celui qui se perd en comptant saura où il en est.');
        recit.tait();
        // quarante
        await recit.agit(
          [siege[0], GND + 0.6, siege[1]],
          'S’asseoir',
          'Retournez au banc. Cette fois, comptez jusqu’au bout.',
          { r: 1.6 },
        );
        recit.but(null);
        recit.jette(scene.na);
        scene.ma.part();
        joueur.fige(oeil, [w - 3.6, R[32].y1, 6.0], 1.3);
        await recit.attend(1.4);
        joueur.fixe.d = 0.001;
        const L2 = recit.suit(new Rang(monde, w, 6.25, R));
        await compter(L2, 32, 40, 'Comptez jusqu’au bout.', 3.2);
        L2.ote();
        recit.but('Quarante.');
        recit.jeu.son('accord');
        const camera = monde.rendu.camera;
        const fov = camera.fov;
        const zoom = async (f, s) => {
          const a = camera.fov;
          await recit.anime(s, (v) => {
            camera.fov = lerp(a, f, v);
            camera.updateProjectionMatrix();
          });
        };

        const s3 = lent(() => [scene.q40.x, scene.q40.y - 0.05, 6.05], 4);
        scene.zoom = 1;
        await zoom(min(fov, 13), 1.8);
        await recit.attend(1.6);
        recit.but(null);
        s3();
        zoom(fov, 1.1);
        await vers(cote, 1.1);
        scene.zoom = 0;
        {
          const r = await recit.choix('maitre', 'Alors ?', [
            'Quarante.', 'Quarante. Et un pigeon.',
          ]);
          await recit.dit(
            'maitre',
            r
              ? 'Le pigeon ne compte pas. … Il faudra que je lui dise.'
              : 'Quarante. … Il faudra que je lui dise.',
          );
        }

        recit.tait();
        joueur.defige(...b.a2(-0.5, 1.1));
        await recit.attend(1.0);
      },
    },

    // ── Rouge ───────────────────────────────────────────────────────────────
    {
      ouvrages: ['fa-ver', 'fa-sol'],
      avant:
        'La rose a son verre depuis Pâques. Cette semaine, Lambert a peint le grand portail, du socle à la pointe. Il ne manque presque rien.',
      async joue(recit) {
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        const partie = recit.partie;
        const w = scene.w;
        const maitre = recit.personnages.maitre;
        const lambert = recit.personnages.lambert;
        const j = recit.personnages.jehanne;
        const tete = scene.t.tete;
        const z = -CONSOLES.z;
        const qui = partie.choix.tete;
        await recit.attend(1.4);
        // les yeux, en dernier
        await recit.rejoint('lambert', 'Lambert a fini de peindre. Enfin, presque.');
        await recit.dit('lambert', 'Il ne manque que les yeux. Je vous les ai laissés.', {
          montre: [tete.x, tete.y + 0.4, tete.z],
        });
        {
          const r = await recit.choix(
            'lambert',
            'On les fait toujours en dernier. Après, ils vous regardent.',
            ['Je n’ai jamais peint un œil.', 'Et s’il me reconnaît ?'],
          );
          await recit.dit(
            'lambert',
            r
              ? {
                  oudart: 'Il comptera jusqu’à deux. Ça, il savait.',
                  perrin: 'Il vous demandera une échelle.',
                }[qui] || 'Il vous dira que c’est de travers.'
              : 'Personne n’a jamais peint un œil. On en peint deux, et on s’excuse.',
          );
        }

        recit.tait();
        await recit.agit(
          [scene.ec.x + 0.2, 0.4, z],
          'Monter',
          'Montez à l’échelle. Le noir est dans la coquille.',
          { r: 1.5 },
        );
        recit.but(null);
        await grimpe(recit, scene.ec, true, { garde: 1 });
        recit.mainsScene = null;
        const O = tete.oeil(-1);
        const E = [w - 3.44, O[1] + 0.03, z];
        joueur.fige(E, [tete.x - 0.2, O[1] - 0.055, z], 0.9);
        await recit.attend(1.0);
        await yeux(recit, tete, E, 'Peignez un œil, puis l’autre.', () =>
          recit.crie('lambert', 'Un seul, c’est pire ! Continuez !', 3),
        );
        partie.faits.yeux = 1;
        recit.jeu.son('accord');
        await recit.attend(1.1);
        await recit.dit(
          ...({
            oudart: ['jehanne', 'Voilà. Il compte de nouveau.', { libre: 1 }],
            perrin: ['perrin', 'Il me regarde ! Dites-lui d’arrêter !', { libre: 1 }],
          }[qui] || ['lambert', 'Voilà. Il surveille la porte. Comme avant.', { libre: 1 }]),
        );
        if (partie.choix.nez) {
          await recit.dit('lambert', 'Et personne ne verra son nez. On ne regarde que les yeux.', {
            libre: 1,
          });
        }

        recit.tait();
        await grimpe(recit, scene.ec, false, { niv: null, x: w - 5.5, z });
        recit.vitesseHeure = 0;
        // elle est par terre
        const A = rayon(monde, scene.hA);
        const A0 = rayon(monde, scene.hA - 0.22);
        const B = rayon(monde, scene.hC, 1.18, 0.905);
        const X = scene.X;
        for (const q of [A0, A]) {
          recit.suit(
            new Marque(
              monde,
              [[[-0.25, -0.25], [0.25, 0.25]], [[-0.25, 0.25], [0.25, -0.25]]],
              [q[0], 0.004, q[1]],
              [1, 0, 0],
              [0, 1, 0],
              0.034,
              [0, 0, -1],
              'noir',
            ),
          );
          recit.chose('noyaux').pose(q[0] + 0.34, 0, q[1] + 0.12, q[0]);
        }

        const v = j.va(w - 5.9, 0.9, { a: [joueur.x, joueur.z], vite: 1 });
        await Promise.race([v, recit.attend(5)]);
        await recit.dit('jehanne', 'Venez voir, maître. Elle est par terre.');
        recit.tait();
        {
          const h0 = recit.horloge;
          const h1 = scene.hA;
          recit.anime(11, (u) => recit.heure(lerp(h0, h1, u), true), false);
        }

        j.va(A[0] - 2.4, 2.6, { a: [A[0], A[1]], vite: 1 });
        joueur.regarde(w, 1.6, 0.4, 1.5, 2);
        await recit.pres(A[0] - 6.4, 1.2, 2.2, 'Entrez, et suivez Jehanne.');
        recit.but(null);
        joueur.regarde(A[0] - 2.2, 0, A[1] + 0.6, 2.4, 2.6);
        recit.jeu.son('accord');
        await recit.attend(2.2);
        recit.crie('v0', 'Je suis bleue ! Non, rouge !', 3);
        await recit.attend(1.2);
        await recit.rejoint('maitre', 'Le vieux maître écoute, sur son banc.');
        await recit.dit(
          'maitre',
          'On me dit que la rose est par terre. D’habitude, c’est mauvais signe.',
        );
        {
          const r = await recit.choix('maitre', 'De quelle couleur est-elle ?', [
            'Bleue, surtout.', 'Rouge, sur le bord.',
          ]);
          await recit.dit(
            'maitre',
            r
              ? 'Du rouge. Celui-là, je crois que je le verrais encore.'
              : 'Le bleu, je ne le vois plus. Mais s’il y avait du rouge…',
          );
        }

        await recit.dit('maitre', 'Mets-moi dedans, petit. Mais doucement. Je ne cours plus.');
        recit.tait();
        {
          const v = j.va(A[0] - 0.9, A[1] + 1.7, { a: A, vite: 1 });
          await Promise.race([v, recit.attend(7)]);
          j.halte();
          j.p.a = atan2(-0.9, 1.7) + PI;
        }

        await recit.rejoint('jehanne', 'Jehanne a fait deux croix sur le dallage.');
        await recit.dits(
          [
            'jehanne',
            'Le rouge était là quand vous êtes monté à l’échelle.',
            { montre: [A0[0], 0, A0[1]] },
          ],
          [
            'jehanne',
            'Il est ici, maintenant. Un pas toutes les vingt cerises. J’ai mesuré.',
            { montre: [A[0], 0, A[1]] },
          ],
        );
        recit.tait();
        recit.apprend('rouge');
        const tab = scene.tab;
        const sieges = [A0, A, B];
        const aW = -PI / 2;
        await recit.prend(tab, 'Prendre le tabouret', 'Prenez le tabouret, à côté du banc.');
        joueur.regarde((A[0] + B[0]) / 2, 0.1, (A[1] + B[1]) / 2, 1.8, 2);
        const c = await recit.un(
          sieges.map((siege, i) => ({
            ou: [siege[0], 0.35, siege[1]],
            nom: ['Sur la première croix', 'Ici, sur le rouge', 'Plus loin'][i],
            cle: i,
            ic: 'pose',
            r: 1.1,
          })),
          'Où sera le rouge, quand il sera assis ?',
          null,
          { montre: 1 },
        );
        recit.but(null);
        recit.lache();
        let P1 = sieges[c];
        tab.pose(P1[0], 0, P1[1], 0.5);
        recit.jeu.son('pose');
        await recit.attend(0.3);
        await recit.rejoint('maitre', 'Allez chercher le vieux maître.', 'Lui donner le bras');
        await leve(recit, maitre);
        const mene = async (P, txt, h0, h1) => {
          maitre.accompagne(true);
          recit.anime(9, (u) => recit.heure(lerp(h0, h1, u), true), false);
          await recit.pres(P[0] - 0.5, P[1] + 0.6, 1.3, txt);
          recit.but(null);
          maitre.accompagne(false);
          const f = recit.anime(1, () => {});
          joueur.vers(P[0] - 1.05, P[1] + 1.15);
          await assoit(recit, maitre, P[0], P[1], aW);
          await f;
          recit.heure(h1, true);
          maitre.vise = [w, 23, 0];
          joueur.fige([P[0] - 1.08, 1.41, P[1] + 0.66], [P[0], 1.08, P[1]], 1.1);
          await recit.attend(1.0);
        };

        j.va(P1[0] + 0.5, P1[1] - 1.9, { a: P1 });
        if (c < 2) {
          scene.hB = 16.33;
        }

        await mene(P1, 'Menez-le jusqu’au tabouret.', scene.hA, scene.hB);
        let h0 = scene.hB;
        if (c < 2) {
          // le rouge est déjà passé
          await recit.dits(
            [
              'maitre',
              c
                ? 'C’est frais. … C’est du bleu, ça.'
                : 'C’est frais, et ça sent la pierre. … Du bleu.',
              { libre: 1 },
            ],
            ['jehanne', 'Le rouge est passé pendant que vous marchiez.', { libre: 1 }],
            [
              'maitre',
              'Le soleil ne patiente pas. Mais il repasse. C’est Oudart qui le disait.',
              { libre: 1 },
            ],
          );
          recit.tait();
          joueur.defige(P1[0] - 1.5, P1[1] + 1.4);
          maitre.vise = null;
          await leve(recit, maitre);
          scene.hC = 16.84;
          P1 = rayon(monde, scene.hC, 1.18, 0.905);
          h0 = 16.64;
          {
            const a = [tab.x, tab.z];
            const d = recit.dit('jehanne', 'Je le mets plus loin. Cette fois, on l’attend.', {
              libre: 1,
            });
            await recit.anime(0.8, (u) =>
              tab.pose(lerp(a[0], P1[0], u), 0.5 * sin(u * PI), lerp(a[1], P1[1], u), 0.5),
            );
            tab.pose(P1[0], 0, P1[1], 0.5);
            await d;
          }

          recit.tait();
          j.va(P1[0] + 0.5, P1[1] - 1.9, { a: P1 });
          await mene(P1, 'Menez-le au tabouret, plus loin.', scene.hB, h0);
        }

        // la lumière monte
        const camera = monde.rendu.camera;
        const fov = camera.fov;
        const zoom = async (f, s) => {
          const a = camera.fov;
          await recit.anime(s, (u) => {
            camera.fov = lerp(a, f, u);
            camera.updateProjectionMatrix();
          });
        };

        const monte = recit.anime(8.5, (u) => recit.heure(lerp(h0, scene.hC, u), true), false);
        await recit.attend(1.4);
        await Promise.race([
          recit.dit('maitre', 'J’ai chaud aux pieds.', { libre: 1 }),
          recit.attend(3),
        ]);
        recit.tait();
        await recit.attend(1.0);
        await Promise.race([
          recit.dit('maitre', 'Aux genoux. Aux mains.', { libre: 1 }),
          recit.attend(3),
        ]);
        recit.tait();
        zoom(min(fov, 44), 2.4);
        joueur.fixe.v = [P1[0], 1.18, P1[1]];
        await monte;
        maitre.humeur = 0.7;
        recit.jeu.son('accord');
        await recit.attend(1.6);
        await recit.dits(
          ['maitre', 'Rouge.', { libre: 1 }],
          ['maitre', 'Rouge cerise. … Je le vois, petit.', { libre: 1 }],
          [
            'maitre',
            [
              'Ta fleur. Elle ne pèse plus rien.',
              'Ta roue. Je disais bien qu’elle irait quelque part.',
              'Ton soleil. Le voilà enfin à ma hauteur.',
            ][partie.choix.mot ?? 0],
            { libre: 1 },
          ],
        );
        recit.tait();
        await recit.attend(1.4);
        {
          const h1 = scene.hC;
          recit.anime(6, (u) => recit.heure(h1 + 0.16 * u, true), false);
        }

        await zoom(fov, 1.4);
        joueur.defige(P1[0] - 1.5, P1[1] + 1.4);
        j.tourne([joueur.x, joueur.z]);
        await recit.dit(
          'jehanne',
          'Il ne lui manque qu’une chose, maître. On la voit de loin. On ne l’entend pas.',
        );
        await recit.dit(
          'maitre',
          'Des cloches. … Celles-là, on n’aura pas besoin de me les raconter.',
        );
        recit.tait();
        await recit.attend(1.4);
      },
    },
  ],
  fin: {
    titre: { rang: 'À suivre', nom: 'Les cloches', image: 'cloche' },
    texte:
      'La façade a ses portes, ses saints et sa rose. On la voit de trois lieues, mais on ne l’entend pas. En attendant les cloches, la nef est à vous.',
    seuil: 'La façade est debout. Les cloches se préparent.',
  },
  /** La promenade : le vieux maître est resté dans le rouge. */
  apres(recit) {
    ch.pose(recit, 7);
    const scene = recit.scene;
    const w = scene.w;
    const monde = recit.monde;
    const h = 16.65;
    const B = rayon(monde, h, 1.18, 0.905);
    const y = scene.t.tete.u.uYeux.value;
    y.x = y.y = 1;
    scene.ec.montre(false);
    recit.heure(h, true);
    recit.vitesseHeure = 0.002;
    scene.tab.pose(B[0], 0, B[1], 0.5);
    recit.personnages.maitre.pose(B[0], B[1], -PI / 2, 'assis').vise = [w, 23, 0];
    recit.personnages.jehanne.pose(B[0] - 3.4, B[1] + 2.4, [w, 0]);
    recit.personnages.lambert.pose(w - 9.4, -3.2, [w - 3, -2]);
    recit.personnages.perrin.pose(w - 13.6, 13.4, [w - 14.9, 14.7]);
    recit.joueur.pose(B[0] + 3.4, B[1] + 2.0, [w, 1]);
  },
  promenade(recit) {
    recit.but('L’église est à vous. Promenez-vous.');
    recit.cause('maitre', [
      'Reviens demain, à la même heure. Moi, j’y serai.', 'Je ne bouge plus. C’est elle qui vient.',
    ]);
    recit.cause('jehanne', [
      'J’ai fini les cerises. Il faudra compter avec autre chose.',
      'Des cloches. Je vous préviens, je ne les porte pas.',
      'Depuis qu’il y a des portes, on demande si on peut entrer.',
    ]);
    recit.cause('lambert', [
      'Un jour, la couleur s’en ira. Il restera les nez.',
      'Ne touchez pas le bleu. Il est encore plus cher que vous.',
    ]);
    recit.cause('perrin', [
      { perrin: 'On me demande si c’est mon frère, sur le mur. Je dis oui.' }[recit.partie.choix.tete] ||
        'J’ai planté un tilleul. Lui, au moins, il pousse tout seul.',
      'Trois ans que je n’ai pas creusé. Je ne sais plus quoi faire de mes bras.',
    ]);
  },
};
void Trace;
void clamp;
void lerp;
void random;
void min;
void max;
export default ch;
