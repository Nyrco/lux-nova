import { Trace, Corde, Mouille, Marque, Rampe, prises } from '../objets.js';
import { TROU } from '../../world/site.js';
import { pile, croix, VUE } from '../nef.js';
import { devant, enfonce, hisse } from '../gestes.js';
import { PIGNON, Pignon, pierre, meubles, goutte } from '../vieux.js';
import { vitrer } from '../vitrail.js';
import { OEIL } from '../marche.js';
import { GND } from '../../world/terrain.js';
import { clamp, lerp } from '../../core/util.js';
const { PI, sin, cos, atan2, hypot, random, min, max } = Math;
// Chapitre sept. La vieille église laisse la place. Le petit Colin a trente ans et mène le chantier
// ; le maître mesure un mur
// à son ombre, plante un pieu qui compte autant que mille personnes, et confie un jour ses yeux,
// puis son carnet.
const PILES = {
  tendre: ['raoul', -12.5, 6.25],
  debout: ['odon', -12.5, -6.25],
  gel: ['gerbert', -18.75, 6.25],
  bonne: ['bertin', -18.75, -6.25],
};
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
/** La marque de Jehanne : un seau, avec son anse. */
export const SEAUX = [
  [[-0.075, 0.045], [-0.052, -0.075], [0.052, -0.075], [0.075, 0.045], [-0.075, 0.045]],
  [[-0.075, 0.045], [-0.055, 0.098], [-0.02, 0.122], [0.02, 0.122], [0.055, 0.098], [0.075, 0.045]],
];

/** Heure où le soleil se couche dans l'axe de l'église, le même jour qu'au premier trait. */
function couchant(monde) {
  const sky = monde.rendu.sky;
  const hour = sky.hour;
  const j = sky.day;
  let a = 16.4;
  let b = 18.6;
  for (let i = 0; i < 24; i++) {
    const m = (a + b) / 2;
    sky.setTime(m, 92);
    if (sky.sunDir.z > 0) {
      a = m;
    } else {
      b = m;
    }
  }

  const y = sky.sunDir.y;
  sky.setTime(hour ?? a, j ?? 92);
  return { h: a, y };
}

const ZC = 12.5;
const DEVANT = -44.7;
const DERRIERE = -57.0;
const SEAU = [-53.62, 13.52];
const SOL = GND + 0.06;
const JETER = {
  d: { g: [0, 0.415, 0], ax: [1, 0, 0.15], dn: [0, 1, 0] },
  g: { g: [-0.05, 0.02, 0.12], ax: [-1, 0, 0], dn: [0, 0.5, -1] },
};
const BANC = [-7, 17];
const PRES = -24;
const LOIN = -34.5;
const ZP = 2.4;
const PIERRE = { vierge: -24.6, ane: -26.5, saint: -28.3 };
const ZV = 15.6;
/** Le banc d'Oudart, tourné vers un point : place à gauche ou à droite, et devant lui. */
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

const ch = {
  titre: { rang: 'Chapitre sept', nom: 'Le transept et la nef', image: 'eglise' },
  texte:
    'Août 1184. Depuis un an, on chante dans le chœur neuf. Mais la vieille église est toujours là, juste devant, à la place de la nef.',
  ouvrages: CHOEUR,
  travail: 'facade',
  pose(recit, i) {
    const monde = recit.monde;
    const sauvegarde = recit.sauvegarde;
    const partie = recit.partie;
    const scene = (recit.scene = {});
    partie.prof = 1;
    partie.rude = 0.3;
    partie.bel = 0.7;
    partie.grue = false;
    partie.cour = 0.6;
    sauvegarde.ouvrage('ch-fond', 1, { d: 1 });
    for (const id of ['ch-murs', 'ch-trib', 'ch-haut', 'ch-char', 'ch-arcs']) {
      sauvegarde.ouvrage(id, 1);
    }

    sauvegarde.ouvrage('ch-vbas', 1, { strike: 1 });
    sauvegarde.ouvrage('ch-vout', 1, { strike: 1 });
    sauvegarde.ouvrage('ch-ver', 1, { eq: 0 });
    sauvegarde.ouvrage('ch-sol', 1, { eq: 0 });
    partie.flags.sacre = 2;
    if (i === 1) {
      sauvegarde.ouvrage('tr-fond', 1, { d: 1, eq: 0 });
      sauvegarde.ouvrage('tr-murs', 0.13, { eq: 0 });
    }

    if (i === 2) {
      sauvegarde.ouvrage('tr-fond', 1, { d: 1, eq: 0 });
      sauvegarde.ouvrage('tr-murs', 1, { eq: 0 });
      sauvegarde.ouvrage('tr-haut', 0.35, { eq: 4 });
      sauvegarde.ouvrage('n1-fond', 1, { d: 1, eq: 0 });
      sauvegarde.ouvrage('n1-murs', partie.choix.long ? 0.274 : 0.338, { eq: 0 });
      if (!partie.choix.long) {
        sauvegarde.ouvrage('n2-fond', 1, { d: 1, eq: 0 });
      }

      partie.flags.maison = partie.choix.long ? 0 : 1;
    }

    if (i > 2) {
      for (const id of NEF) {
        sauvegarde.ouvrage(id, 1, {
          eq: 0,
          ...(/fond$/.test(id) ? { d: 1 } : /vout|vbas/.test(id) ? { strike: 1 } : {}),
        });
      }

      if (i === 3) {
        sauvegarde.ouvrage('tr-sol', 0.99);
        partie.flags.mur = 1;
        partie.flags.bouche = 0;
      }

      partie.flags.maison = partie.choix.long ? 0 : 1;
    }

    if (i !== 3) {
      delete partie.flags.mur;
      delete partie.flags.bouche;
    }

    partie.qui = i === 5 ? 'colin' : 0;
    sauvegarde.date(
      [1184, 1186, 1190, 1196, 1196, 1196][i],
      [0.63, 0.282, 0.865, 0.252, 0.252, 0.45][i],
    );
    partie.flags.vieille = [[0.012, 1], [0, 1], [0, 1], [0, 0], [0, 0], [0, 0]][i];
    if (i === 1) {
      partie.flags.portes = [2.1, 2.1];
    } else {
      delete partie.flags.portes;
    }

    sauvegarde.atelier('puits', 'loge', 'forge', 'verrerie');
    sauvegarde.gens({
      tailleurs: 3,
      sculpteurs: 0,
      charpentiers: 2,
      forgerons: 1,
      verriers: 0,
      manoeuvres: 3,
    });
    sauvegarde.reserve({
      pierre: 0.3,
      bois: 0.2,
      chaux: 0.15,
      fer: 0.2,
      plomb: 0.1,
      verre: 0.1,
      taille: 0.2,
    });
    if (i === 1) {
      sauvegarde.gens({
        tailleurs: 0,
        sculpteurs: 0,
        charpentiers: 0,
        forgerons: 0,
        verriers: 0,
        manoeuvres: 0,
      });
    }

    recit.meteo(
      [
        { cover: 0.22, pluie: 0, vent: 0.4 },
        { cover: 0.93, pluie: 0.55, vent: 0.35 },
        { cover: 0.42, pluie: 0, vent: 0.3 },
        { cover: 0.16, pluie: 0, vent: 0.3 },
        { cover: 0.2, pluie: 0, vent: 0.25 },
        { cover: 0.2, pluie: 0, vent: 0.3 },
      ][i],
    );
    if (i > 2) {
      monde.jourFixe = i > 4 ? 164 : 92;
    }

    const soir = i === 4 ? couchant(monde) : null;
    recit.heure([10.05, 9.7, 10.4, 9.2, soir?.h - 0.07, 9.6][i], true);
    recit.vitesseHeure = [0.0006, 0.002, 0.002, 0.002, 0.0004, 0.003][i];
    monde.brasier = null;
    if (i === 0 && monde.yard) {
      monde.yard.vieux('ouest');
    }

    recit.pret();
    scene.ev = vitrer(recit);
    const c = recit.qui('colin', 'colin3');
    const pers = (id, x, z, v, g, o) =>
      recit.qui(id, id === 'thibaud' ? 'thibaud2' : id).pose(x, z, v, g, o);
    if (i === 0) {
      recit.joueur.pose(-0.6, 25.4, [-9.5, 9]);
      scene.pg = new Pignon(recit);
      scene.pg.pied.type = 'pignon';
      const b = (scene.b = assise(...BANC, PIGNON.x, 0));
      recit.chose('banc').pose(b.x, GND, b.z, b.a);
      pers('oudart', ...b.a2(-0.47, -0.03), b.a, 'assis');
      const r = b.a2(0.86, -0.05);
      scene.pi = recit.chose('pige').pose(r[0], GND + 0.452, r[1], b.a + PI);
      c.pose(-18.4, 9.6, [-8, 20]);
      pers('perrin', -27.0, 5.2, [-19, 6]);
      scene.eq = recit.foule(
        [
          ['manoeuvre', -28.6, 3.6, [-27, 5]], ['terrassier', -29.4, 6.4, [-27, 5]],
          ['macon', -26.2, 7.4, [-28, 5]], ['charpentier', -30.4, 4.6, [-27, 5]],
          ['manoeuvre', -28.2, 7.8, [-27, 5]], ['terrassier', -31.2, 6.9, [-27, 5]],
        ],
        null,
        'e',
      );
      scene.st = {};
      for (const cle in PIERRE) {
        const x = PIERRE[cle];
        const hauteurSol = monde.habitants.ground(x, ZV);
        recit.chose('blocD').pose(x, hauteurSol, ZV, 0);
        scene.st[cle] = pierre(recit, cle).pose(x, hauteurSol + 0.4, ZV, 0);
        scene.st[cle].type = 'pierreV';
      }

      pers('thibaud', -22.9, 17.1, [-14, 20]);
      recit.foule(
        [
          ['femme', -1.8, 12.6, [-14, 0]], ['bourgeois', -3.4, 13.4, [-14, 0]],
          ['enfant', -2.4, 14.0, [-14, 0]], ['femme', 0.2, 14.4, [-14, 0]],
          ['manant', -0.4, 12.2, [-14, 0]],
        ],
        [-14, 5, 0],
        'b',
      );
      scene.co = recit.corde(0.021, 20);
      scene.br = [0, 1].map(() => recit.corde(0.019, 10));
      scene.j = [-18.6, GND + 0.1, 0];
      scene.lie = () => {
        for (const u of [0, 1]) {
          scene.br[u].tend(scene.pg.noeud(u), scene.j, 0.02, () => GND);
        }
      };

      scene.lie();
      scene.co.tend(scene.j, [-26.4, GND + 0.03, 3.0], 0.3, () => GND);
    }

    if (i === 1) {
      recit.joueur.pose(-12.4, 1.4, [8, -0.4]);
      pers('thibaud', -7.6, 2.3, [4, 0]);
      pers('perrin', -5.3, 13.3, [-12, 12]);
      c.pose(-7.4, 13.7, [-9, 8]);
      const liste = [
        ['femme', 3.6, -1.6], ['manant', 4.4, 0.9], ['femme', 2.4, 0.4], ['enfant', 2.7, 1.2],
        ['bourgeois', 5.4, -2.4], ['manant', 1.2, -2.2], ['femme', 0.6, 1.9], ['enfant', 0.1, 1.2],
        ['moine', 5.0, 2.6], ['femme', -0.8, -0.6], ['manant', -0.4, -3.1], ['bourgeois', 2.0, 3.6],
        ['femme', -2.0, 2.6], ['manant', -2.4, -1.9], ['enfant', -1.5, 3.2], ['femme', 3.4, 4.4],
        ['manant', -3.6, 0.6], ['femme', 0.9, -4.4], ['manant', 4.0, -4.6], ['femme', -3.1, 4.3],
      ];
      recit.foule(
        liste.map(([n, x, z], j) => [
          n,
          x + random() * 0.3,
          z + random() * 0.3,
          [8.5, 0],
          j % 4 ? 'prie' : 'repos',
        ]),
        [8.5, 1.4, 0],
        'p',
      );
      scene.A = recit.chose('jalon').pose(-6.25, GND, ZC);
      scene.B = recit.chose('pieu').pose(-7.6, GND + 0.05, 12.75, 1.3, PI / 2 - 0.04);
      scene.ab = recit.corde(0.013, 42);
      scene.mou = 0.4;
      scene.bout = () => {
        const o = scene.B;
        const elements = o.m.matrixWorld.elements;
        return o.tenu
          ? [
            elements[12] + 0.6 * elements[4], elements[13] + 0.6 * elements[5],
            elements[14] + 0.6 * elements[6],
          ]
          : [o.x, o.y + 0.6, o.z];
      };

      scene.fil = () => {
        const b = scene.bout();
        const P = [[-6.25, GND + 0.66, ZC]];
        if (b[0] < -49.7) {
          P.push([-49.5, GND + 0.92, ZC]);
        }

        if (b[0] < -54.7) {
          P.push([-54.5, GND + 0.92, ZC]);
        }

        P.push(b);
        scene.ab.file(P, [
          P.length > 2
            ? 0.22
            : clamp(hypot(b[0] + 6.25, b[2] - ZC) * 0.06, 0.05, scene.B.tenu ? 0.5 : scene.mou),
          0.04,
          0.05,
        ]);
      };

      recit.chaque(scene.fil);
      meubles(recit);
      recit.chose('foyer').pose(-50.7, -0.84, 14.62, 0);
      monde.brasier = [[-50.7, -0.75, 14.62, 0.34, 0.8]];
      monde.tf = 0;
      scene.se = recit.chose('seauEau').pose(SEAU[0], SOL, SEAU[1], 0.4);
      scene.stop = goutte(recit, [SEAU[0], GND + 4.5, SEAU[1], SOL + 0.24]);
      pers('ameline', -51.3, 13.75, [-50.7, 14.62], 'table');
      scene.tr = [DEVANT, DERRIERE].map((x) => {
        const t = recit.suit(
          new Trace(
            monde,
            [
              [[x - 0.4, ZC - 0.4], [x + 0.4, ZC + 0.4]],
              [[x - 0.4, ZC + 0.4], [x + 0.4, ZC - 0.4]],
            ],
            0.055,
          ),
        );
        return t;
      });
    }

    if (i === 2) {
      recit.joueur.pose(-23.2, 1.2, [-12, 0]);
      c.pose(-20.4, 0.5, [-23, 1.2]);
      recit.qui('jehanne').pose(-20.0, 1.7, [-23, 1.2]);
      scene.pl = {};
      for (const cle in PILES) {
        const [q, x, z] = PILES[cle];
        scene.pl[cle] = pile(recit, cle).pose(x, 0, z, 0);
        pers(q, x - 1.75, z + 0.9, [x - 1.5, z + 3], 'repos', cle === 'gel' ? 'TROWEL' : 0);
        if (cle === 'gel') {
          recit.chose('auge').pose(x - 1.5, 0, z - 0.9, 0.3);
          if (partie.faits['7gel']) {
            pile(recit, 'paille').pose(x, 1.18, z, 0);
          }
        }
      }

      recit.foule(
        [
          ['manoeuvre', -8.2, 2.6, [-4, 4]], ['macon', -7.6, 3.6, [-9, 2]],
          ['charpentier', -9.0, -8.6, [-6, -10]],
        ],
        null,
        'e',
      );
    }

    if (i > 2) {
      const w = (scene.w = monde.plan.D.xN);
      recit.suit(new Rampe(monde, { x0: w - 3.4, x1: w + 0.1, z0: -1.6, z1: 1.6 }));
    }

    if (i === 3) {
      const w = scene.w;
      recit.joueur.pose(-15.5, 1.3, [8, 2.2]);
      c.pose(4.7, 0.7, [-2, 1]);
      recit.qui('jehanne', 'jehanne2').pose(4.9, 3.5, [2, 2]);
      const b = (scene.b = assise(w + 4.4, 3.5, w + 4.0, 0));
      recit.chose('banc').pose(b.x, 0, b.z, b.a);
      pers('oudart', ...b.a2(-0.3, -0.03), b.a, 'assis');
      pers('thibaud', 8.42, 2.05, [6.4, 2.42]);
      scene.eq = recit.foule(
        [
          ['macon', 5.8, -2.9, [7.4, -2.9], 'repos', 'PICK'],
          ['manoeuvre', 5.5, -4.4, [7.4, -4.2], 'repos', 'PICK'], ['macon', 4.4, -1.9, [6, -2.6]],
          ['manoeuvre', 5.7, -5.5, [7.4, -5.4], 'repos', 'PICK'],
        ],
        null,
        'e',
      );
      scene.pr = recit.chose('premiere').pose(TROU.x - TROU.e + 0.12, TROU.y, TROU.z, -PI / 2);
      scene.cx = recit.suit(
        new Marque(
          monde,
          [[[-0.075, 0.06], [0.075, -0.06]], [[-0.075, -0.06], [0.075, 0.06]]],
          [TROU.x - TROU.e - 0.02, TROU.y, TROU.z],
          [0, 0, 1],
          [-1, 0, 0],
          0.008,
          null,
          true,
        ),
      );
      scene.tas = [-4.3, 4.2].map((z) =>
        recit
          .chose('tasP')
          .pose(5.2, 0, z, PI / 2 + z * 0.02)
          .montre(false),
      );
    }

    if (i === 4) {
      scene.so = soir;
      monde.pose = 0.66;
      recit.joueur.pose(14.2, 1.1, [-20, -0.4]);
      const b = (scene.b = assise(5.3, 3.1, 5.0, 0));
      recit.chose('banc').pose(b.x, 0, b.z, b.a);
      pers('oudart', ...b.a2(-0.34, -0.03), b.a, 'assis');
      c.pose(5.4, -1.9, [9, 0]);
      recit.qui('jehanne', 'jehanne2').pose(11.15, 2.7, [8, 1]);
      pers('thibaud', -3.0, -2.5, [-30, -2]);
      pers('heloise', -4.0, -3.3, [-30, -3]);
      scene.pi = recit
        .chose('jalonH')
        .pose(...((q) => [q[0], 0.1, q[1]])(b.a2(1.1, 0.62)), b.a + PI / 2 - 0.1, PI / 2, 0);
      {
        const q = PI + 0.36;
        const n = [sin(q), 0, cos(q)];
        const d = [cos(q), 0, -sin(q)];
        const x = 10.2;
        const z = 3.1;
        recit.chose('treteau').pose(x, 0, z, q);
        scene.bl = recit.chose('blocD').pose(x, 0.435, z, q);
        scene.n = [n[0], n[2]];
        recit.suit(
          new Marque(
            monde,
            SEAUX.map((liste) => liste.map(([u, v]) => [u * 1.35, v * 1.35])),
            [x + n[0] * 0.28 - d[0] * 0.05, 0.615, z + n[2] * 0.28 - d[2] * 0.05],
            d,
            n,
            0.0115,
          ),
        );
      }
    }
  },
  apres(recit) {
    ch.pose(recit, 5);
    const scene = recit.scene;
    const w = scene.w;
    const b = assise(w + 3.6, 2.5, 6, 0);
    recit.oublie('colin');
    recit.joueur.pose(-6, 0.8, [w, 0]);
    recit.chose('banc').pose(b.x, 0, b.z, b.a);
    recit.qui('oudart').pose(...b.a2(-0.36, -0.03), b.a, 'assis');
    recit.qui('maitre').pose(...b.a2(0.36, -0.03), b.a, 'assis');
    recit.qui('jehanne', 'jehanne2').pose(-14, -2.4, [-10, 0]);
    recit.qui('heloise').pose(w + 9, -3.6, [w - 10, 0]);
    recit.qui('thibaud', 'thibaud2').pose(11.4, -2.2, [8, 0]);
  },
  promenade(recit) {
    recit.but('L’église est à vous. Promenez-vous.');
    recit.cause('jehanne', [
      'Pourquoi les colonnes ont des chapeaux ?', 'J’ai recompté. Ça change tout le temps.',
      'Vous avez l’air d’un maître, de dos.',
    ]);
    recit.cause('oudart', [
      'On garde la place. Au cas où elle partirait.', 'Assis, debout. C’est toujours du chantier.',
    ]);
    recit.cause('maitre', [
      'Raconte-moi la lumière. Je la devine, seulement.', 'Tu marches comme moi. Fais-toi soigner.',
    ]);
    recit.cause('heloise', [
      'Là. Rond. Grand comme ça.', 'J’ai déjà commandé le bleu. Ne le dites pas au chapitre.',
    ]);
    recit.cause('thibaud', ['Les basses vous remercient. Elles s’entendent enfin.']);
  },

  // ── Le pignon ──────────────────────────────────────────────────────────────
  /** Direction des ombres au sol, et leur longueur pour un mètre de haut. */
  ombre(recit) {
    const keyDir = recit.monde.rendu.sky.keyDir;
    const distance = hypot(keyDir.x, keyDir.z);
    return { x: -keyDir.x / distance, z: -keyDir.z / distance, l: distance / max(0.05, keyDir.y) };
  },
  /** Bout de l'ombre du faîte. */
  pointe(Q) {
    const o = ch.ombre(Q);
    return [PIGNON.x + o.x * o.l * PIGNON.haut, GND + 0.05, o.z * o.l * PIGNON.haut];
  },
  /** Trois vieilles pierres, et une place. */
  async garde(recit) {
    const scene = recit.scene;
    const joueur = recit.joueur;
    const table = {};
    await recit.dits(
      ['thibaud', 'Ces trois-là étaient au vieux portail.'],
      ['thibaud', 'Au nouveau, je n’ai gardé qu’une place. Regardez-les bien.'],
    );
    recit.tait();
    const L = {
      vierge: [
        'Regarder la Vierge',
        1.02,
        [
          'Voyez son pied. Il n’a plus d’orteils.',
          'Les femmes grosses viennent le toucher. Depuis trois cents ans.',
        ],
      ],
      ane: [
        'Regarder l’âne',
        1.04,
        [
          'Un âne qui joue de la harpe. Le sculpteur aura mal entendu le psaume.',
          'Petit, Colin lui disait bonjour. Hier encore, d’ailleurs.',
        ],
      ],
      saint: [
        'Regarder le saint', 1.3,
        ['Celui-là a perdu la tête, et son nom avec.', 'Je l’ai prié trente ans. À tout hasard.'],
      ],
    };
    while (Object.keys(table).length < 3) {
      const liste = Object.keys(L).filter((n) => !table[n]);
      const n = await recit.un(
        liste.map((n) => ({ ou: scene.st[n], nom: L[n][0], cle: n, ic: 'oeil', r: 2.2 })),
        'Regardez les trois vieilles pierres.',
        () => {
          const o = scene.st[liste[0]];
          return [o.x, GND + 2.0, o.z];
        },
      );
      table[n] = 1;
      const point = scene.st[n];
      recit.but(null);
      recit.personnages.thibaud.va(point.x + 1.5, ZV + 0.8, { a: [point.x + 0.3, ZV + 1.4] });
      joueur.fige(
        [point.x + 0.42, GND + 1.6, point.z + 1.95],
        [point.x, GND + 0.34 + L[n][1] * 0.78, point.z],
        0.9,
      );
      await recit.attend(0.8);
      for (const t of L[n][2]) {
        await recit.dit('thibaud', t);
      }

      recit.tait();
      joueur.defige(point.x + 0.4, point.z + 1.9);
    }

    const garde = (recit.partie.choix.garde = await recit.un(
      Object.entries({
        vierge: 'Garder la Vierge',
        ane: 'Garder l’âne',
        saint: 'Garder le saint',
      }).map(([n, nom], cle) => ({ ou: scene.st[n], nom, cle, r: 2.2 })),
      'Laquelle garde-t-on ? Allez la toucher.',
    ));
    recit.but(null);
    recit.jeu.son('pose');
    recit.val('coeur', 1);
    await recit.attend(0.5);
    {
      const o = Object.values(scene.st)[garde];
      const t = recit.personnages.thibaud;
      t.va(o.x + 1.5, ZV + 0.8, { a: [joueur.x, joueur.z] });
      await recit.attend(1.0);
    }

    await recit.dits(
      ...[
        [['thibaud', 'Je le dirai en chaire. Qu’elles sachent où retrouver son pied.']],
        [['thibaud', 'Un âne, au-dessus de l’évêque.'], ['thibaud', 'Je le lui annoncerai après le repas.']],
        [['thibaud', 'On ne saura jamais qui c’est.'], ['thibaud', 'Lui le sait. C’est déjà quelqu’un.']],
      ][garde],
      ['thibaud', 'Les deux autres iront dans l’épaisseur d’un mur. Au chaud.'],
    );
    recit.tait();
  },
  /** L'ombre donne la hauteur du mur ; reste à mettre l'équipe au bon endroit. */
  async place(recit) {
    const scene = recit.scene;
    const monde = recit.monde;
    const joueur = recit.joueur;
    const colin = recit.personnages.colin;
    const o = () => ch.ombre(recit);
    await recit.dits(
      ['colin', 'On l’a mangé au pied, côté couchant. Il ne tient plus que sur quatre étais.'],
      ['colin', 'On tire les étais, il se couche. Reste à savoir jusqu’où.'],
    );
    recit.tait();
    recit.crie('oudart', 'L’ombre, petit ! L’ombre !', 3.2);
    await recit.attend(1.7);
    await recit.dit('colin', 'L’ombre. Oui. Maître, trouvez la vôtre.');
    recit.tait();
    const tete = () => {
      const point = o();
      return [joueur.x + point.x * 1.5, GND + 0.06, joueur.z + point.z * 1.5];
    };

    await recit.agit(tete, 'Regarder votre ombre', 'Cherchez votre ombre.', { ic: 'oeil', r: 3 });
    recit.but(null);
    {
      const point = o();
      joueur.fige(
        [joueur.x, joueur.y + OEIL, joueur.z],
        [joueur.x + point.x * 1.05, GND, joueur.z + point.z * 1.05],
        0.8,
      );
    }

    await recit.attend(1.0);
    await recit.dits(
      ['colin', 'À cette heure-ci, une ombre a juste la taille de son homme.'],
      ['colin', 'Alors celle du mur a la taille du mur.'],
    );
    recit.tait();
    recit.apprend('ombre');
    joueur.defige();
    const P = ch.pointe(recit);
    colin.accompagne(true);
    await recit.pres(P[0], P[2], 1.7, 'Allez au bout de l’ombre du mur.');
    recit.but(null);
    joueur.regarde(PIGNON.x, 3, 0, 1.4, 3);
    await recit.attend(0.5);
    await recit.dit('colin', 'Du pied du mur à la pointe : huit toises et demie.');
    await recit.dit('colin', 'Il prendra tout ça en se couchant. À vous de placer l’équipe.');
    recit.tait();
    colin.accompagne(false);
    recit.crie('perrin', 'De près, on tire mieux !', 3);
    scene.tr = [PRES, LOIN].map((x) => {
      const t = recit.suit(
        new Trace(
          monde,
          [
            [[x - 0.45, ZP - 0.45], [x + 0.45, ZP + 0.45]],
            [[x - 0.45, ZP + 0.45], [x + 0.45, ZP - 0.45]],
          ],
          0.055,
        ),
      );
      t.u.value = 99;
      return t;
    });
    recit.tient(recit.chose('pieu'));
    const r = await recit.un(
      [
        [PRES, 'Planter à cinq toises du mur'], [LOIN, 'Planter à dix toises du mur'],
      ].map(([x, nom], cle) => ({ ou: [x, GND + 0.1, ZP], nom, cle, ic: 'pose', r: 1.6 })),
      'Où se mettra l’équipe ? Plantez le pieu.',
      () => [(PRES + LOIN) / 2, GND + 1.6, ZP],
    );
    recit.but(null);
    recit.partie.choix.equipe = r;
    const x = (scene.xs = [PRES, LOIN][r]);
    const pieu = (scene.pieu = recit.tenu);
    recit.lache();
    pieu.pose(x, GND + 0.34, ZP);
    recit.jeu.son('pose');
    await enfonce(recit, pieu, 2, 'Frappez deux fois.');
    ch.range(recit);
    if (!r) {
      recit.crie('perrin', 'Cinq toises ! Voilà un maître qui aime voir les choses !', 3.4);
    } else {
      recit.crie('perrin', 'Dix toises ! On va tirer avec les oreilles !', 3.4);
    }
  },
  /**
   * L'équipe se range le long de la corde, deux hommes devant le maître, les autres derrière. Rend
   * la promesse que tous y sont.
   */
  range(recit) {
    const scene = recit.scene;
    const x = scene.xs;
    const L = [[2.9, -0.42], [1.5, 0.46], [-2.0, -0.42], [-3.3, 0.44], [-4.6, -0.42], [-5.9, 0.44]];
    scene.co.tend(scene.j, [x - 3, GND + 0.03, 0.06], 0.3, () => GND);
    const liste = scene.eq.map((acteur, i) =>
      acteur.va(x + L[i][0], L[i][1], { a: [PIGNON.x, L[i][1]] }),
    );
    liste.push(
      recit.personnages.perrin.va(x - 0.5, 2.0, { a: [PIGNON.x, 0] }),
      recit.personnages.colin.va(x + 0.3, -2.1, { a: [PIGNON.x, 0] }),
    );
    scene.rang = () =>
      scene.eq.forEach((element, i) => {
        element.halte();
        element.pose(x + L[i][0], L[i][1], [PIGNON.x, L[i][1]], 'repos');
      });
    return Promise.all(liste);
  },
  /** Il ne tombe pas. Puis il tombe. */
  async chute(recit) {
    const scene = recit.scene;
    const monde = recit.monde;
    const joueur = recit.joueur;
    const P = scene.pg;
    const x0 = scene.xs - 0.7;
    const loin = scene.xs === LOIN;
    const liste = [...scene.eq, recit.personnages.perrin, recit.personnages.colin];
    const oeil = [x0, GND + OEIL, 0.3];
    const vue = [PIGNON.x, 4.4, 0];
    let fini = 0;
    let voile = 0;
    let v = 0;
    let tv = 0;
    let fuite = 0;
    let ph = 0;
    let bruit = 0;
    joueur.fixe.p = oeil;
    joueur.fixe.v = vue;
    joueur.fixe.d = 0.001;
    await recit.attend(1.3);
    recit.crie('perrin', '… Il ne tombe pas.', 2.6);
    await recit.attend(2.6);
    recit.crie('colin', 'Attendez.', 2.0);
    await recit.attend(1.8);
    recit.jeu.son('fendue');
    for (const z of [-4, 4]) {
      monde.fx.puff(PIGNON.x - 0.5, GND + 1.3, z, 1.2, [0.66, 0.61, 0.52], [-1, 0.6, 0], 3);
    }

    await recit.attend(0.7);
    recit.jeu.son('grince');
    const stop = recit.chaque((dt) => {
      if (!fini) {
        const a0 = P.q[0];
        fini = P.tombe(dt) ? 1 : 0;
        const tete = P.tete;
        const a = P.q[0];
        const part = clamp(a / 0.9);
        const s = 1 - Math.exp(-dt * 5);
        vue[0] += (lerp(PIGNON.x, tete[0], 0.3 + 0.3 * part) - vue[0]) * s;
        vue[1] += (lerp(4.4, tete[1] * 0.62, part) - vue[1]) * s;
        if (a > 0.3 && a0 <= 0.3) {
          recit.jeu.son('chute');
        }

        if (random() < dt * 16 * a) {
          monde.fx.puff(
            lerp(PIGNON.x, tete[0], random()),
            lerp(1, tete[1], random()),
            (random() - 0.5) * 9,
            1.4,
            [0.68, 0.63, 0.54],
            [-1.5, -1, 0],
            2.6,
          );
        }

        if (a > 0.95 && !voile) {
          voile = 1;
        }

        if (a > 1.25 && !bruit) {
          bruit = 1;
          monde.shake = 1.0;
          recit.jeu.son('ecroule');
        }
      }

      if (voile === 1) {
        v = Math.min(1, v + dt / 0.36);
        recit.ui.poudre(v * v * 0.985);
        if (v >= 1 && fini) {
          voile = 2;
        }
      } else if (voile === 2) {
        tv += dt;
        const w = tv < 1.9 ? 1 : max(0, 1 - (tv - 1.9) / 6.5) ** 1.4;
        recit.ui.poudre(w * 0.985);
        if (w <= 0) {
          voile = 3;
        }
      }

      if (fuite) {
        const u = 4.6 * clamp(fuite * 3) * (oeil[0] > -37.4 ? 1 : 0);
        fuite += dt;
        oeil[0] -= u * dt;
        ph += (u * dt) / 0.95;
        oeil[1] = GND + OEIL + 0.06 * Math.abs(sin(ph * PI)) * clamp(u);
        joueur.mu = clamp(u / 2);
        joueur.phasePas = ph;
      }
    });
    if (!loin) {
      await recit.quand(() => P.q[0] > 0.085);
      recit.crie('colin', 'Arrière ! Arrière !', 2.6);
      fuite = 0.01;
      for (const [i, acteur] of liste.entries()) {
        acteur.va(-39 - i * 0.7, acteur.z + (acteur.z > 0 ? 0.8 : -0.8), {
          a: [PIGNON.x, 0],
          vite: 2,
        });
      }
    }

    await recit.quand(() => voile >= 2);
    P.effondre();
    for (const o of [scene.co, ...scene.br]) {
      o.montre(false);
    }

    monde.fx.fall(-22, 2.5, 0, 7.5, 5, GND, 60);
    for (let i = 0; i < 26; i++) {
      monde.fx.puff(
        -15 - random() * 17,
        GND + 0.6 + random() * 2,
        (random() - 0.5) * 12,
        3.2 + random() * 3.4,
        [0.68, 0.63, 0.54],
        [-3 - random() * 4, 1.6 + random() * 2, (random() - 0.5) * 5],
        6 + random() * 4,
      );
    }

    await recit.attend(1.2);
    liste.forEach((element, i) => {
      const x = loin ? scene.xs - 0.5 - i * 1.1 : -36.6 - i * 0.5;
      element.halte();
      element.pose(x, (i % 2 ? 1 : -1) * (1.7 + (i % 3) * 0.5), [-22, 0], 'repos');
      element.vise = [-22, 1, 0];
    });
    monde.shake = 0.3;
    vue[0] = -20;
    vue[1] = 1.4;
    recit.joueur.releve();
    await recit.attend(3.4);
    recit.crie(
      'perrin',
      loin ? 'Kof. Tout le monde a ses deux pieds ?' : 'Kof. Qui a mon chapeau ?',
      3,
    );
    await recit.quand(() => voile === 3);
    stop();
  },

  /**
   * Recevoir une pile : on la regarde de près, on dit bon ou à refaire. Ce qu'on ne voit pas,
   * Jehanne le voit.
   */
  async recoit(recit, n) {
    const scene = recit.scene;
    const monde = recit.monde;
    const joueur = recit.joueur;
    const faits = recit.partie.faits;
    const [qui, x, z] = PILES[n];
    const nombre = Object.keys(PILES).filter((q) => faits['7' + q]).length;
    const v = VUE[n];
    const P = [x + v[0], v[1], z + v[2]];
    const reste = [0, 0.05, 0.11, 0.18][nombre];
    let f = 0.95;
    let but = f;
    joueur.fige(
      [x + 0.02, 1.58, z + 2.05],
      [x + v[0] * 0.35, lerp(0.92, v[1], 0.55), z + 0.6],
      1.0,
    );
    const stop = recit.chaque((dt) => {
      f += (but - f) * (1 - Math.exp(-dt * 2.6));
      recit.ui.flou(f);
    });
    but = reste;
    await recit.attend(1.1);
    const D = {
      tendre: {
        mot: 'Le pied est monté, maître. La jaune se taille comme du beurre.',
        q: 'Je continue ?',
        bon: 1,
        boit: () => {
          const w = recit.suit(
            new Mouille(
              monde,
              x - 0.405,
              0.0,
              z + 0.41,
              0,
              [0.348, 0.346],
              0.31,
              [0.4, 0.29, 0.15],
              true,
            ),
          );
          recit.jeu.son('goutte');
          recit.anime(2.2, (u) => {
            w.jusqua(0.1 + 0.3 * u);
          });
        },
        indice: [
          ['jehanne', 'Elle boit, la jaune. Regardez, l’eau monte.'],
          ['colin', 'Et au premier gel, elle s’ouvre. La petite a raison.'],
        ],
        fin: [
          ['colin', 'Au pied, la jaune boit. Le gel l’ouvrirait.'],
          ['raoul', 'Alors je la garde pour le haut.'], ['colin', 'Là-haut, elle sera au sec.'],
        ],
      },
      debout: {
        mot: 'Voilà, maître. J’ai gagné une demi-journée sur celle du milieu.',
        q: 'Je monte la suite ?',
        bon: 1,
        indice: [
          ['jehanne', 'Pourquoi elle est debout, celle-là ? Les autres sont couchées.'],
          ['colin', '… Parce qu’Odon était pressé.'],
        ],
        fin: [
          ['colin', 'Une pierre a des feuilles, comme un livre. On la couche.'],
          ['odon', 'Et ma demi-journée ?'], ['colin', 'Tu la rends.'],
        ],
      },
      gel: {
        mot: 'Encore un rang, maître ! Il fait doux, autant en profiter.',
        q: 'Encore un rang ?',
        L: ['Encore un rang.', 'On couvre de paille.'],
        bon: 1,
        indice: [
          ['jehanne', 'Ce matin, j’ai cassé la glace de mon seau.'],
          ['colin', 'Et la Toussaint est passée.'],
        ],
        fin: [
          ['gerbert', 'De dix jours. Dix petits jours.'], ['colin', 'Le gel ne sait pas compter.'],
        ],
      },
      bonne: {
        mot: 'C’est ma première pile. J’ai tout vérifié trois fois.',
        q: 'Alors ?',
        bon: 0,
        fin: [['bertin', 'Bon ? Juste… bon ?'], ['colin', 'C’est le plus grand mot qu’il ait.']],
      },
    }[n];
    await recit.dit(qui, D.mot);
    let r = await recit.choix(qui, D.q, D.L || ['C’est bon.', 'À refaire.']);
    if (n === 'bonne' && r) {
      faits['7rate']++;
      await recit.dit(qui, 'Elle est bonne, maître. Mais je peux la refaire en moins bien.');
      r = await recit.choix('colin', 'Il a raison. Regardez ses joints.', [
        'Alors, c’est bon.', 'Vérifie une quatrième fois.',
      ]);
      if (r) {
        await recit.dit(qui, 'Je l’ai fait hier.');
      }
    } else {
      let compte = 0;
      while (r !== D.bon) {
        if (!compte++) {
          faits['7rate']++;
          D.boit?.();
        }

        await recit.dits(...D.indice);
        r = await recit.choix(qui, D.q, D.L || ['C’est bon.', 'À refaire.']);
      }

      if (n === 'gel') {
        recit.tait();
        recit.jeu.son('sable');
        const o = pile(recit, 'paille');
        await recit.anime(0.7, (u) => {
          o.pose(x, 1.18 + 0.7 * (1 - u), z, 0);
        });
      } else if (n !== 'bonne') {
        recit.tait();
        recit.but('Marquez la pierre à la craie.');
        but = 0;
        await croix(recit, P);
        recit.but(null);
        but = reste;
      }

      await recit.dits(...D.fin);
    }

    recit.tait();
    but = 0;
    await recit.anime(0.5, () => {});
    stop();
    recit.ui.flou(0);
    joueur.defige(x + 0.1, z + 2.2);
  },
  /** Jette l'eau du seau devant soi. */
  async jette(recit, x, z) {
    const monde = recit.monde;
    const point = devant(recit, x, GND + 0.52, z, 1.35, { h: 1.62 });
    const tenu = recit.tenu;
    recit.but(null);
    recit.lache();
    const f = recit.suit(new Corde(monde, 0.05, 9, 'eauRonde'));
    const cosinus = cos(point.a);
    const sinus = sin(point.a);
    let avancee = 0;
    let avancee2 = 0;
    f.montre(false);
    recit.mainsScene = () => {
      const Z = 0.96;
      const X = 0.06;
      const bx = x + cosinus * X + sinus * Z;
      const by = GND + 0.5 + 0.05 * avancee;
      const bz = z - sinus * X + cosinus * Z;
      tenu.pose(bx, by, bz, point.a, -avancee);
      if (avancee2) {
        const ly = 0.25 * cos(avancee) - 0.15 * sin(avancee);
        const lz = -0.25 * sin(avancee) - 0.15 * cos(avancee);
        const P = [bx + sinus * lz, by + ly, bz + cosinus * lz];
        f.montre(true);
        f.r = 0.058 * avancee2 + 0.006;
        const L = 0.95 + 0.3 * avancee2;
        f.tend(P, [P[0] - sinus * L, GND + 0.02, P[2] - cosinus * L], -0.17);
        for (let i = 0; i < 2; i++) {
          monde.fx.goutte(
            P[0] - sinus * (L - 0.15 + random() * 0.5) + (random() - 0.5) * 0.5,
            GND + 0.03,
            P[2] - cosinus * (L - 0.15 + random() * 0.5) + (random() - 0.5) * 0.5,
          );
        }
      } else {
        f.montre(false);
      }

      return prises(tenu, JETER);
    };

    await recit.attend(0.5);
    recit.jeu.son('gachis');
    await recit.anime(0.32, (v) => {
      avancee = 1.65 * v;
      avancee2 = v;
    });
    await recit.anime(
      0.7,
      (v) => {
        avancee = 1.65 + 0.3 * v;
        avancee2 = 1 - v * 0.8;
      },
      false,
    );
    avancee2 = 0;
    await recit.anime(0.4, (v) => {
      avancee = 1.95 * (1 - v);
    });
    recit.mainsScene = null;
    recit.jette(tenu);
    recit.jette(f);
    recit.joueur.defige(point.x, point.z);
  },

  scenes: [
    // ── La place ─────────────────────────────────────────────────────────────
    async (recit) => {
      const scene = recit.scene;
      const monde = recit.monde;
      const joueur = recit.joueur;
      const colin = recit.personnages.colin;
      const b = scene.b;
      const partie = recit.partie;
      await recit.attend(1.0);
      await recit.rejoint('oudart', 'Oudart s’est assis. Allez voir ce qu’il a.');
      {
        const p = b.a2(0.55, 1.45);
        const o = recit.personnages.oudart;
        joueur.fige([p[0], GND + 1.52, p[1]], [o.x, GND + 1.12, o.z], 0.9);
      }

      await recit.attend(0.9);
      await recit.dits(
        ['oudart', 'J’ai fait un banc. C’est mon premier ouvrage assis.'],
        ['oudart', 'Mes genoux ne descendent plus dans les fouilles. Ou alors, ils y restent.'],
        ['oudart', 'Portez ma pige au petit. Qu’il mène le chantier, maintenant.'],
      );
      recit.tait();
      joueur.defige(...b.a2(0.75, 1.25));
      joueur.regarde(...[scene.pi.x, scene.pi.y, scene.pi.z], 0.8, 4);
      await recit.prend(scene.pi, 'Prendre la pige', 'Prenez la pige d’Oudart.');
      recit.crie('oudart', 'Le petit a trente ans et une barbe. Mais c’est le petit.', 3.6);
      await recit.rejoint('colin', 'Portez la pige à Colin.');
      await recit.dit('colin', 'La pige d’Oudart. Il est malade ?');
      const r = await recit.choix('colin', 'La pige d’Oudart. Il est malade ?', [
        'Non. Il est assis.', 'Elle est à toi, maintenant.',
      ]);
      recit.jette(recit.tenu);
      colin.fait('repos', 'ROD');
      recit.jeu.son('prend');
      await recit.dits(
        ...(r
          ? [['colin', 'À moi.'], ['colin', 'Elle est plus lourde que je croyais.']]
          : [['colin', 'Assis. Oudart.'], ['colin', 'Alors c’est moi, le parlier.']]),
      );
      recit.tait();
      await recit.dits(
        ['perrin', 'Colin ! On tire quand ?', { loin: 1 }],
        ['colin', 'On dit « parlier », Perrin.'],
        ['perrin', 'On tire quand, petit parlier ?', { loin: 1 }],
      );
      recit.tait();
      await recit.besoins(
        '7',
        [
          {
            k: 'garde',
            qui: 'thibaud',
            nom: 'Parler à Thibaud',
            appel: 'Maître ! Avant que tout tombe !',
            but: 'Thibaud a sauvé trois pierres. Allez les voir.',
            fait: () => ch.garde(recit),
          },
          {
            k: 'ombre',
            qui: 'colin',
            nom: 'Parler à Colin',
            but: 'Colin doit placer son équipe.',
            fait: () => ch.place(recit),
          },
        ],
        { txt: 'Thibaud vous appelle. Colin vous attend.' },
      );
      scene.xs = [PRES, LOIN][partie.choix.equipe || 0];
      const W = ch.range(recit);
      await recit.rejoint('perrin', 'Rejoignez l’équipe, au bout de la corde.');
      await recit.dit('perrin', 'Trois coups, maître. C’est vous qui donnez la voix.');
      recit.tait();
      const liste = scene.eq;
      await Promise.race([W, recit.attend(5)]);
      scene.rang();
      joueur.fige([scene.xs - 0.7, GND + OEIL, 0.3], [PIGNON.x, 3.4, 0], 0.9);
      recit.jeu.son('tendue');
      await recit.anime(0.9, (u) => {
        scene.j[1] = GND + lerp(0.1, scene.xs === LOIN ? 0.34 : 0.54, u);
        scene.lie();
        scene.co.tend(
          scene.j,
          [scene.xs - 3, GND + lerp(0.03, 1.0, u), 0.06],
          0.3 * (1 - u),
          () => GND,
        );
      });
      liste.forEach((acteur) => acteur.fait('hale'));
      const h = await hisse(
        recit,
        scene.co,
        () => scene.j,
        3,
        'Tirez trois fois, tous ensemble.',
        (u) => {
          const v = u < 0.999 ? u * 0.96 : 1;
          scene.pg.tire(v);
          scene.j[0] = -18.6 - (v >= 1 ? 2.6 : v * 0.34);
          if (v >= 1) {
            scene.j[1] = GND + 0.1;
          }

          scene.lie();
        },
        { dit: (i) => recit.crie('colin', ['Ho… hisse !', 'Encore ! Hisse !', 'Hisse !'][i], 1.5) },
      );
      h.fin();
      recit.jeu.son('bois');
      liste.forEach((acteur) => acteur.fait('repos'));
      await ch.chute(recit);
      const loin = scene.xs === LOIN;
      {
        const x = loin ? -36.6 : -38.2;
        joueur.defige(x, 3.4);
        joueur.cap = -PI / 2;
        colin.pose(x + 2.3, 2.3, [x, 3.4]);
        recit.personnages.perrin.pose(x + 2.0, 4.9, [x, 3.4]);
        colin.vise = recit.personnages.perrin.vise = null;
      }

      if (loin) {
        await recit.dits(
          ['colin', 'À une toise de nos pieds. L’ombre n’a pas menti.'],
          ['perrin', 'À cinq toises, je serais du gravier.'],
        );
      } else {
        partie.faits['7chapeau'] = 1;
        await recit.dits(
          ['perrin', 'Mon chapeau est dessous.'],
          ['colin', 'Il tiendra le mur, maintenant. L’ombre l’avait dit : huit toises et demie.'],
        );
      }

      await recit.dit(
        'colin',
        'On garde toutes les pierres. Elles iront dans le ventre des murs neufs.',
      );
      recit.tait();
      colin.va(-19, 12, { a: [-10, 14] });
      await recit.agit(
        [b.a2(0.47)[0], GND + 0.62, b.a2(0.47)[1]],
        'S’asseoir',
        'Oudart vous garde une place sur son banc.',
        { r: 1.9 },
      );
      recit.but(null);
      const p = b.a2(0.8, 0.02);
      const oudart = recit.personnages.oudart;
      joueur.fige([p[0], GND + 1.24, p[1]], [-19, 1.4, 0], 1.3);
      await recit.attend(3.0);
      joueur.fige([p[0], GND + 1.24, p[1]], [oudart.x + 0.1, GND + 1.42, oudart.z - 0.16], 1.6);
      await recit.attend(1.4);
      await recit.dits(['oudart', 'Trois cents ans debout. Trois coups, et par terre.']);
      const q = await recit.choix('oudart', 'La nôtre sera plus têtue, j’espère ?', [
        'Elle le sera.', 'On verra dans trois cents ans.',
      ]);
      await recit.dit(
        'oudart',
        q ? 'Vous viendrez me raconter.' : 'Je vous crois. De toute façon, je suis assis.',
      );
      recit.tait();
      await recit.attend(1.2);
      joueur.defige(...b.a2(0.6, 1.1));
    },

    // ── Le pieu ─────────────────────────────────────────────────────────────
    {
      gratuit: 1,
      ouvrages: ['tr-fond', 'tr-murs'],
      avant:
        'Pâques 1186, sous la pluie. Le chœur est plein comme un œuf. Les autres suivent la messe du dehors, par la porte ouverte, et répondent quand ils entendent.',
      async joue(recit) {
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        const colin = recit.personnages.colin;
        const partie = recit.partie;
        const thibaud = recit.personnages.thibaud;
        const ameline = recit.personnages.ameline;
        await recit.attend(1.2);
        recit.jeu.son('chant');
        await recit.rejoint('thibaud', 'Thibaud est dehors, sous la pluie. Il compte.');
        await recit.dits(
          ['thibaud', 'Huit cent quatre-vingt-dix-neuf. Et vous, neuf cents.'],
          [
            'thibaud',
            'Neuf cents personnes dehors, un jour de Pâques. L’an dernier, il y en avait huit cents.',
          ],
          [
            'thibaud',
            'Six toises de nef, c’est trois cents personnes au sec. J’ai mesuré avec des moines.',
          ],
        );
        recit.tait();
        recit.apprend('compte');
        await recit.attend(0.6);
        await recit.rejoint('colin', 'Colin a sorti le cordeau. Rejoignez-le.');
        await recit.dits(
          ['colin', 'Le cordeau, maître. Comme le premier jour.'],
          [
            'colin',
            'Vous marchez, je compte les têtes. Et vous plantez le pieu là où la nef s’arrête.',
          ],
        );
        recit.tait();
        await recit.prend(scene.B, 'Prendre le pieu', 'Prenez le pieu.');
        recit.crie('perrin', 'Je tiens le bout ! C’est la moitié qui ne bouge pas !', 3.4);
        colin.accompagne(true);
        await recit.pres(-18.75, ZC, 1.6, 'Emmenez le cordeau vers le couchant.');
        recit.crie('colin', 'Trois cents.', 2.2);
        await recit.pres(-31.25, ZC, 1.6, 'Emmenez le cordeau vers le couchant.');
        recit.crie('colin', 'Six cents.', 2.2);
        await recit.pres(-43.4, ZC, 1.5, 'Emmenez le cordeau vers le couchant.');
        recit.but(null);
        colin.accompagne(false);
        await recit.dits(
          ['colin', 'Neuf cents. Ceux d’aujourd’hui sont au sec.'],
          ['colin', 'Après, il y a une porte. Je la connais.'],
        );
        recit.tait();
        const r = await recit.choix('colin', 'C’est la maison de ma mère.', [
          'Viens la saluer.', 'Je la salue pour toi.',
        ]);
        await recit.dit(
          'colin',
          r ? 'Dites-lui que je regarde la corde.' : 'Non, non. Je… je regarde la corde.',
        );
        recit.tait();
        colin.va(-43.2, 14.6, { a: [-6, 12.5] });
        await recit.pres(-50.2, ZC, 1.05, 'Le cordeau continue. Par la porte.');
        recit.but(null);
        ameline.halte();
        ameline.fait('repos');
        ameline.tourne([joueur.x, joueur.z]);
        await recit.dit('ameline', 'Essuyez vos pieds. C’est une maison, pas encore une église.');
        recit.tait();
        await recit.agit(
          () => [joueur.x - sin(joueur.cap) * 0.5, SOL, joueur.z - cos(joueur.cap) * 0.5],
          'S’essuyer les pieds',
          'Essuyez vos pieds.',
          { r: 3, montre: false },
        );
        recit.but(null);
        joueur.regarde(
          joueur.x - sin(joueur.cap) * 0.35,
          GND,
          joueur.z - cos(joueur.cap) * 0.35,
          1.5,
          6,
        );
        for (let i = 0; i < 4; i++) {
          recit.jeu.son('gravier');
          await recit.attend(0.24);
        }

        await recit.rejoint('ameline', 'Parlez à la mère de Colin.');
        await recit.dits(
          ['ameline', 'Votre mur passe entre la soupe et le lit.'],
          ['ameline', 'Et mon fils est resté dehors. À regarder une corde.'],
        );
        const q = await recit.choix('ameline', 'Il a honte, ou il a peur ?', [
          'Il a peur de vous faire de la peine.', 'Il compte les gens.',
        ]);
        await recit.dit(
          'ameline',
          q ? 'Il a toujours compté. Sauf les repas qu’il me doit.' : 'De la peine ? Pour ça ?',
        );
        await recit.dit('ameline', 'Tenez, rendez-vous utile. Le seau est plein.');
        recit.tait();
        {
          const o = scene.B;
          recit.lache();
          o.pose(-54.26, SOL, 13.3, 0, 0, 0.09);
          recit.joueur.releve();
        }

        await recit.prend(scene.se, 'Prendre le seau', 'Videz le seau derrière la maison.');
        scene.stop();
        await recit.agit(
          [-57.4, GND + 0.1, 13.3],
          'Vider le seau',
          'Videz le seau derrière la maison.',
          { r: 0.9 },
        );
        await ch.jette(recit, -57.4, 13.3);
        recit.crie('colin', 'Derrière la maison, ça ferait douze cents !', 3.4);
        const v = recit.chose('seau');
        const dans = () =>
          joueur.x > -54.4 && joueur.x < -49.6 && joueur.z > 11.1 && joueur.z < 16.1;
        recit.tient(v);
        await recit.un(
          [
            {
              ou: [SEAU[0], SOL, SEAU[1]],
              nom: 'Poser le seau',
              cle: 1,
              ic: 'pose',
              r: 1.2,
              si: dans,
            },
          ],
          'Remettez le seau sous la fuite.',
          [SEAU[0], SOL + 0.2, SEAU[1]],
        );
        recit.but(null);
        recit.lache();
        v.pose(SEAU[0], SOL, SEAU[1], 0.4);
        recit.jeu.son('pose');
        scene.stop = goutte(recit, [SEAU[0], GND + 4.5, SEAU[1], SOL + 0.05]);
        ameline.tourne([joueur.x, joueur.z]);
        await recit.dits(
          ['ameline', 'Quand il pleut dehors, il pleut dedans. Vingt ans que je le vide.'],
          [
            'ameline',
            'Le boulanger me prête une chambre, contre son four. Il y fait chaud comme en août.',
          ],
          ['ameline', 'J’ai toujours dit non. Colin croit que j’aime cette maison.'],
        );
        recit.tait();
        const po = recit.cible({
          ou: [-52.18, GND + 1.4, 13.85],
          nom: 'Regarder le poteau',
          ic: 'oeil',
          r: 1.5,
          fn: async () => {
            recit.retire(po);
            joueur.regarde(-52.18, GND + 1.3, 13.8, 2, 5);
            await recit.dit(
              'ameline',
              'Les entailles, c’est Colin. Il a arrêté de grandir le jour où il a commencé à monter.',
              { libre: 1 },
            );
            recit.tait();
          },
        });
        await recit.prend(scene.B, 'Reprendre le pieu', 'Reprenez votre pieu.');
        for (const t of scene.tr) {
          t.u.value = 99;
        }

        const long = (partie.choix.long = await recit.un(
          [
            {
              ou: [DEVANT, GND + 0.1, ZC],
              nom: 'Planter devant la porte',
              cle: 0,
              ic: 'pose',
              r: 1.6,
            },
            {
              ou: [DERRIERE, GND + 0.1, ZC],
              nom: 'Planter derrière la maison',
              cle: 1,
              ic: 'pose',
              r: 1.6,
            },
          ],
          'Où s’arrête la nef ? Plantez le pieu.',
          () => [-52, GND + 2.4, ZC],
        ));
        recit.but(null);
        recit.retire(po);
        const x = long ? DERRIERE : DEVANT;
        const o = scene.B;
        recit.lache();
        o.pose(x, GND + 0.34, ZC);
        recit.jeu.son('pose');
        const liste = [colin.va(x + (long ? -1.5 : 1.9), 14.3, { a: [x, ZC], vite: 1 })];
        await enfonce(recit, o, 3, 'Frappez trois fois.', { y0: 1.12, pas: 0.12 });
        liste.push(
          ameline.va(long ? -55.7 : -48.3, long ? 14.0 : 13.7, { a: [x, ZC], geste: 'repos' }),
        );
        await Promise.race([Promise.all(liste), recit.attend(9)]);
        colin.tourne([joueur.x, joueur.z]);
        ameline.tourne([joueur.x, joueur.z]);
        if (long) {
          await recit.dits(
            ['ameline', 'Bon. Je prends la soupe, et vous prenez le reste.'],
            ['colin', 'Mère… On peut faire plus court.'],
            ['ameline', 'Vingt ans que je vide ce seau, Colin. Le boulanger a un four.'],
          );
          await recit.dits(
            ['colin', 'Tu ne me l’as jamais dit.'],
            ['ameline', 'Tu ne me l’as jamais demandé. Tu comptais.'],
          );
          await recit.dit('colin', '… Je peux garder le poteau ?');
          partie.faits['7poteau'] = 1;
          recit.val('coeur', 1);
        } else {
          await recit.dits(
            ['ameline', 'Vous vous arrêtez à ma porte. C’est gentil.'],
            ['ameline', '… Je vais vider le seau.'],
            ['colin', 'Merci, maître. Elle aurait été malheureuse, ailleurs.'],
          );
        }

        recit.tait();
        await recit.attend(0.4);
        joueur.regarde(-6, 3, 8, 3, 2.4);
        await recit.attend(1.6);
        await recit.dit(
          'colin',
          long
            ? 'Douze cents. Il y aura de la place pour ceux qui ne sont pas nés.'
            : 'Neuf cents. Pile ceux d’aujourd’hui.',
          { libre: 1 },
        );
        recit.tait();
        await recit.attend(0.8);
      },
    },

    // ── L'œil ───────────────────────────────────────────────────────────────
    {
      ouvrages: ['tr-fond', 'tr-murs', 'tr-haut', 'n1-fond', 'n2-fond', 'n1-murs'],
      travail: 'transept',
      avant: (recit) =>
        (recit.partie.choix.long
          ? 'Ameline dort au chaud, contre le four. '
          : 'Ameline vide toujours son seau. ') +
        'Le transept est debout, et la nef sort de terre. En novembre 1190, la Toussaint est passée depuis dix jours, mais il fait doux. Personne n’a envie de rentrer les outils.',
      async fait(recit) {
        const n = recit.partie.choix.long ? 3 : 2;
        if (recit.partie.par.naveD !== n) {
          await recit.jeu.rebatit({ naveD: n });
        }
      },
      async joue(recit) {
        const scene = recit.scene;
        const joueur = recit.joueur;
        const colin = recit.personnages.colin;
        const j = recit.personnages.jehanne;
        const partie = recit.partie;
        await recit.attend(1.0);
        await recit.rejoint(
          'jehanne',
          'Une petite fille vous regarde. Allez la voir.',
          'Lui parler',
        );
        {
          const r = await recit.choix('jehanne', 'C’est vous, le maître ?', [
            'Oui.', 'Ça dépend. Qu’est-ce qui est cassé ?',
          ]);
          await recit.dit(
            'jehanne',
            r
              ? 'Rien. Enfin, pas par moi. Je suis Jehanne.'
              : 'Je suis Jehanne. Je porte l’eau, et je demande pourquoi.',
          );
        }

        await recit.dits(
          ['colin', 'C’est la petite-fille d’Aélis. Pourquoi, pourquoi. Toute la journée.'],
          ['jehanne', 'Pourquoi il dit ça ?'],
        );
        {
          const r = await recit.choix('colin', 'J’étais comme ça, moi ?', [
            'Pire.', 'Tu l’es encore.',
          ]);
          await recit.dit('colin', r ? 'Je demande moins fort.' : 'Je dois des excuses à Oudart.');
        }

        await recit.dit(
          'colin',
          'Quatre piles à recevoir avant l’hiver. Vous regardez, maître. Bon, ou à refaire.',
        );
        recit.tait();
        colin.accompagne(true);
        j.accompagne(true);
        partie.faits['7rate'] ??= 0;
        await recit.besoins(
          '7',
          Object.keys(PILES).map((n) => ({
            k: n,
            qui: PILES[n][0],
            but: 'Il reste une pile à regarder.',
            fait: () => ch.recoit(recit, n),
          })),
          { txt: 'Regardez les quatre piles, une par une.' },
        );
        const z = partie.faits['7rate'];
        await recit.dit(
          'colin',
          z ? 'C’est la petite qui a vu clair, aujourd’hui.' : 'Rien ne vous échappe, maître.',
        );
        const r = await recit.choix('jehanne', 'Pourquoi vous plissez les yeux ?', [
          'C’est le soleil.', 'C’est l’âge.',
        ]);
        await recit.dit(
          'jehanne',
          r
            ? 'Grand-mère aussi, elle plisse. Depuis, elle met trop de chaux.'
            : 'Il n’y a pas de soleil.',
        );
        await recit.dit('colin', '… On rentre les outils. On reprendra aux Rameaux.');
        recit.tait();
        await recit.attend(0.8);
      },
    },

    // ── Le mur ──────────────────────────────────────────────────────────────
    {
      ouvrages: NEF,
      travail: 'nef',
      avant:
        'Avril 1196. La dernière voûte de la nef a quitté ses bois. Entre elle et le chœur, il reste le petit mur qui gardait les chanoines au chaud. Il ne sert plus qu’à cacher l’un à l’autre.',
      async joue(recit) {
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        const partie = recit.partie;
        const colin = recit.personnages.colin;
        const j = recit.personnages.jehanne;
        const oudart = recit.personnages.oudart;
        const w = scene.w;
        const T = TROU;
        await recit.attend(1.2);
        await recit.rejoint('colin', 'Colin est au pied du petit mur. Rejoignez-le.');
        await recit.dits(
          ['jehanne', 'Pourquoi on l’enlève ? Il est encore bon.'],
          ['colin', 'Parce que derrière, avant, c’était dehors.'],
          ['colin', 'La première pierre est pour vous, maître. Celle à la croix.'],
        );
        recit.tait();
        await recit.agit(
          [T.x - T.e, T.y, T.z],
          'Prendre la pierre',
          'Une croix de craie marque la première pierre.',
          { ic: 'main', r: 1.3 },
        );
        recit.but('Tirez la pierre vers vous.');
        joueur.fige([6.36, 1.66, 2.36], [7.4, 1.53, 2.2], 0.8);
        await recit.attend(0.8);
        {
          let u = 0;
          let b = 0;
          const p = scene.pr;
          const x0 = T.x - T.e + 0.12;
          const P = {
            d: { g: [0.186, -0.01, 0.07], ax: [0, 1, 0.1], dn: [-0.25, 0.1, -1] },
            g: { g: [-0.186, -0.01, 0.07], ax: [0, 1, 0.1], dn: [0.25, 0.1, -1] },
          };
          recit.mainsScene = () => prises(p, P);
          await recit.tiens('Tirer', 'main', (dt, on) => {
            if (on) {
              u += dt * 0.52;
              b -= dt;
              if (b < 0) {
                b = 0.42;
                recit.jeu.son('raye');
                monde.fx.puff(
                  T.x - T.e - 0.1,
                  T.y - 0.1,
                  T.z,
                  0.35,
                  [0.72, 0.68, 0.58],
                  [-0.4, -0.2, 0],
                  1.1,
                );
              }
            }

            const part = clamp(u);
            p.pose(x0 - 0.46 * part * part, T.y - 0.012 * sin(part * 9), T.z, -PI / 2);
            scene.cx.montre(part < 0.02);
            return u >= 1;
          });
          recit.mainsScene = null;
          recit.but(null);
          recit.jeu.son('choc');
          recit.tient(p);
          recit.jeu.son('chant');
        }

        joueur.fige([6.42, 1.62, 2.42], [8.4, 1.55, 2.03], 0.7);
        await recit.attend(1.7);
        {
          const r = await recit.choix('thibaud', 'Maître. On chante, de ce côté.', [
            'Et de ce côté, on casse.', 'Plus pour longtemps.',
          ]);
          await recit.dit(
            'thibaud',
            r ? 'C’est ce que dit toujours le chapitre.' : 'Je vais prévenir les basses.',
          );
        }

        recit.tait();
        joueur.defige(5.9, 2.4);
        recit.personnages.thibaud.va(12.5, 4.5);
        await recit.depose(
          [4.0, 0.125, 4.4],
          'Poser la pierre',
          'Posez la première pierre à côté.',
          {
            r: 1.5,
            a: 0.3,
          },
        );
        await recit.dits(
          ['jehanne', 'On la garde ?'],
          ['colin', 'On les garde toutes. Elles iront dans le mur d’en face.'],
        );
        await recit.dit(
          'colin',
          'Le reste est pour nous. Allez au bout de la nef, maître. Et ne vous retournez pas.',
        );
        recit.tait();
        for (const acteur of scene.eq) {
          acteur.fait('pioche', 'PICK');
        }

        colin.va(4.2, -0.6, { a: [7.5, -1] });
        j.va(3.4, 1.7, { a: [7.5, 1] });
        let u = 0;
        let compte = 0;
        let tt = 0;
        let br = 0.4;
        recit.vitesseHeure = 0.06;
        const x0 = 3.2;
        const x1 = w + 7.5;
        const stop = recit.chaque((dt) => {
          u = max(u, clamp((x0 - joueur.x) / (x0 - x1)));
          partie.flags.mur = 1 - u;
          tt -= dt;
          br -= dt;
          const wallP = monde.wallP;
          if (br < 0 && wallP > 0.02) {
            br = 0.35 + random() * 0.8;
            recit.jeu.son(['maillet', 'choc', 'fendue', 'bois', 'pose'][(random() * 5) | 0]);
            const y = clamp(wallP * 1.6) * 11;
            monde.fx.puff(
              7.2,
              y * random(),
              (random() - 0.5) * 9,
              1.8,
              [0.7, 0.66, 0.57],
              [-1.2, -0.4, 0],
              3,
            );
          }

          if (wallP < 0.55) {
            for (const q of scene.tas) {
              q.montre(true);
            }
          }

          if (tt < 0 && compte < 3 && joueur.x < 1.5 && u < 0.97 && -sin(joueur.cap) > 0.45) {
            recit.crie(
              'jehanne',
              ['Vous trichez !', 'Maître ! On a dit non !', 'Colin, il recommence !'][compte++],
              2.6,
            );
            tt = 5;
          }
        });
        await recit.pres(w + 8, 0.6, 2.4, 'Marchez jusqu’au bout de la nef, sans vous retourner.');
        await recit.rejoint('oudart', 'Oudart est déjà au bout. Rejoignez-le.', 'Lui parler');
        await recit.dits(
          ['oudart', 'Je suis parti avant l’aube. Avec mes genoux, c’est plus sûr.'],
          ['oudart', 'Ils n’ont pas fini. On entend encore tomber.'],
        );
        recit.tait();
        recit.vitesseHeure = 0.002;
        await recit.quand(() => monde.wallP <= 0.001);
        await recit.attend(0.8);
        stop();
        for (const acteur of scene.eq) {
          acteur.halte();
          acteur.fait('repos');
          acteur.tourne([w, 0]);
        }

        recit.crie('jehanne', 'C’est bon ! Vous pouvez !', 2.6);
        await recit.attend(1.4);
        recit.but('Retournez-vous.', [10, 6, 0]);
        await recit.quand(() => -sin(joueur.cap) > 0.86);
        recit.but(null);
        recit.jeu.son('accord');
        {
          const x = max(joueur.x, w + 5.4);
          joueur.fige([x, 1.72, 0.25], [30, 6, 0], 1.6);
          await recit.attend(1.8);
          joueur.fige([x + 1.2, 1.76, 0], [22, 17, 0], 4.5);
          await recit.attend(1.6);
          oudart.va(x + 5.3, 1.25, { a: [40, 0], geste: 'repos', outil: 'STAFF' });
          oudart.vu = 0;
          await recit.attend(3.6);
          joueur.fige([x + 2.2, 1.7, 0], [30, 2.6, 0], 3.6);
          await recit.attend(3.0);
        }

        recit.crie('jehanne', 'Pourquoi c’est si loin ?', 3);
        await recit.attend(1.6);
        const va = j.va(w + 11.6, -0.9, { a: [w, 0], vite: 2 });
        colin.va(w + 15, 0.6, { a: [w, 0] });
        await recit.attend(1.4);
        joueur.defige(oudart.x - 1.5, oudart.z - 0.95);
        oudart.vu = 1;
        {
          await recit.dit(
            'oudart',
            'Trente-trois ans que j’en porte des morceaux. Je ne l’avais jamais vue.',
          );
          const r = await recit.choix('oudart', 'Alors ? Vous la trouvez comment ?', [
            'Droite.', 'Longue.',
          ]);
          await recit.dit(
            'oudart',
            r
              ? 'Demandez à mes genoux. Ils ont compté chaque toise.'
              : 'Bien sûr qu’elle est droite. C’est le soleil qui a tenu le cordeau.',
          );
          recit.tait();
        }

        await Promise.race([va, recit.attend(12)]);
        await recit.dit(
          'jehanne',
          partie.choix.long
            ? 'Cent quarante-trois pas ! J’ai compté !'
            : 'Cent dix-huit pas ! J’ai compté !',
        );
        await recit.dit('colin', 'Tu as couru. Ça ne compte pas.', { loin: 1 });
        await recit.dit('jehanne', '… Je recommence.');
        recit.tait();
        j.va(-2, -0.5, { vite: 2 });
        joueur.regarde(0, 3, 0, 2, 2);
        await recit.attend(2.6);
      },
    },

    // ── Les yeux ────────────────────────────────────────────────────────────
    {
      gratuit: 1,
      avant:
        'Ce jour-là, personne n’a plus travaillé. On a marché d’un bout à l’autre en comptant ses pas, et personne n’a trouvé le même nombre. Puis le soir est venu.',
      async joue(recit) {
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        const partie = recit.partie;
        const colin = recit.personnages.colin;
        const j = recit.personnages.jehanne;
        const oudart = recit.personnages.oudart;
        const heloise = recit.personnages.heloise;
        const thibaud = recit.personnages.thibaud;
        let f = 0;
        let but = 0;
        const flou = recit.chaque((dt) => {
          f += (but - f) * (1 - Math.exp(-dt * 1.6));
          recit.ui.flou(f);
        });
        await recit.attend(2.2);
        await recit.rejoint('oudart', 'Le soir tombe. Oudart vous fait signe.');
        await recit.dits(
          ['oudart', 'Le pieu du premier jour. Le bas a pourri, j’ai gardé le haut.'],
          ['oudart', 'Tous les hivers, je dis que je vais le brûler.'],
          ['oudart', 'Remettez-le un peu dans l’axe. Pour voir.'],
        );
        recit.tait();
        await recit.prend(scene.pi, 'Prendre le pieu', 'Prenez le vieux pieu, sur le banc.');
        {
          const tenu = recit.tenu;
          await recit.agit(
            [7.55, 0.1, 0],
            'Planter le pieu',
            'Plantez-le où était le petit mur. Il y manque une dalle.',
            { ic: 'pose', r: 1.3 },
          );
          recit.but(null);
          recit.lache();
          tenu.pose(7.55, 0.02, 0);
          recit.jeu.son('pose');
          monde.fx.puff(7.55, 0.1, 0, 0.5, [0.5, 0.42, 0.3], [0, 0.3, 0], 1.4);
        }

        joueur.fige([6.0, 1.66, -1.05], [17, -0.1, 0.1], 1.6);
        recit.jeu.son('accord');
        await recit.attend(3.0);
        await recit.dits(
          ['colin', 'L’ombre va droit à l’autel.'],
          ['oudart', 'Quel jour on est, petit ?'],
          ['colin', 'Le deux avril.'],
        );
        recit.tait();
        joueur.defige(5.0, -0.9);
        recit.but('Retournez-vous.', [-30, 5, 0]);
        await recit.quand(() => sin(joueur.cap) > 0.82);
        recit.but(null);
        joueur.regarde(-40, 5.2, 0, 2.2, 1.6);
        await recit.attend(2.4);
        await recit.dit('oudart', 'Trente-trois ans, jour pour jour. C’est votre premier trait.', {
          libre: 1,
        });
        await recit.dit(
          'oudart',
          'Le soleil ne patiente pas, je l’ai toujours dit. Mais il repasse.',
          {
            libre: 1,
          },
        );
        recit.tait();
        await recit.rejoint('heloise', 'Héloïse et Thibaud regardent le couchant. Rejoignez-les.');
        await recit.dits(
          ['thibaud', 'Profitez-en. Bientôt, il y aura un mur, au bout.'],
          ['heloise', 'Alors faites-y un trou, dans votre mur. Un très grand.'],
        );
        {
          const r = await recit.choix('heloise', 'Alors faites-y un trou. Un très grand.', [
            'Un trou grand comment ?', 'Un trou rond ?',
          ]);
          await recit.dit(
            'heloise',
            r ? 'Rond, oui. Comme lui, là-bas.' : 'Comme lui, là-bas. Et rond.',
            { montre: [-70, 8, 0] },
          );
          await recit.dit('heloise', 'Vous faites le trou. Moi, je le bouche.');
        }

        recit.tait();
        recit.apprend('rose');
        but = 0.1;
        await recit.attend(0.6);
        recit.crie('jehanne', 'Maître ! Venez voir ma pierre !', 3);
        await recit.rejoint('jehanne', 'Jehanne vous montre sa pierre. Allez voir.');
        await recit.dits(
          ['jehanne', 'C’est la première que je taille. Elle est pour le mur d’en face.'],
          ['jehanne', 'J’ai mis ma marque dessus. Regardez !'],
        );
        recit.tait();
        const B = [scene.bl.x, scene.bl.z];
        const n = scene.n;
        await recit.agit(
          [B[0] + n[0] * 0.3, 0.65, B[1] + n[1] * 0.3],
          'Regarder la marque',
          'Regardez la marque de Jehanne.',
          { ic: 'oeil', r: 1.7 },
        );
        recit.but(null);
        joueur.fige([B[0] + n[0] * 1.22, 1.3, B[1] + n[1] * 1.22], [B[0] + 0.02, 0.6, B[1]], 1.1);
        but = 0.98;
        await recit.attend(2.6);
        {
          await recit.choix('jehanne', 'Alors ? C’est quoi ?', ['Une fleur.', 'Un oiseau.']);
          recit.tait();
          await recit.attend(1.1);
          await recit.dit('jehanne', '… C’est un seau, maître.');
        }

        recit.tait();
        await recit.attend(0.9);
        joueur.defige(B[0] + n[0] * 1.9, B[1] + n[1] * 1.9);
        but = 0.4;
        colin.va(B[0] + n[0] * 2.9, B[1] - 2.9, { a: [joueur.x, joueur.z] });
        await recit.attend(0.8);
        await recit.dit('colin', 'C’est la lumière. Elle est basse, on n’y voit rien.', {
          loin: 1,
        });
        await recit.dit(
          'oudart',
          'Non. Moi, ce sont mes genoux qui ont voté. Vous, ce sont vos yeux.',
          { loin: 1 },
        );
        recit.tait();
        colin.va(2.9, -0.5, { a: [6, 0] });
        recit.ui.livre(false);
        const ca = (scene.ca = recit.chose('carnet'));
        recit.tient(ca);
        recit.jeu.son('page');
        await recit.agit(
          () => [colin.x, 1.25, colin.z],
          'Donner le carnet',
          'Donnez votre carnet à Colin.',
          {
            ic: 'main',
            r: 1.5,
          },
        );
        recit.but(null);
        colin.halte();
        joueur.fige([colin.x + 1.45, 1.62, colin.z + 0.1], [colin.x, 1.5, colin.z], 0.8);
        but = 0.5;
        await recit.attend(0.9);
        await recit.dit('colin', 'Votre carnet ? … Je ne sais toujours pas écrire, maître.');
        {
          const r = await recit.choix('colin', 'Je ne sais toujours pas écrire, maître.', [
            partie.choix.sous === 1 ? 'Fais une croix. Une belle.' : 'Alors dessine.',
            'Jehanne t’apprendra.',
          ]);
          if (r) {
            await recit.dit(
              'jehanne',
              'Thibaud m’apprend. J’en suis à la lettre P. Comme pourquoi.',
              {
                libre: 1,
              },
            );
          } else {
            await recit.dit(
              'colin',
              partie.choix.sous === 1
                ? 'J’en ai déjà fait une. Elle est sous la première pierre.'
                : 'Je dessine mieux que vous, vous savez. Je n’osais pas le dire.',
            );
          }
        }

        recit.tait();
        but = 1.5;
        recit.jeu.son('chant');
        await recit.attend(0.6);
        await recit.anime(2.6, (v) => recit.ui.noir(v));
        recit.jette(ca);
        recit.lache();
        flou();
        recit.ui.flou(0);
        // Le même moment, par les yeux de Colin
        const X = [2.9, -0.5];
        const Y = [4.45, -0.4];
        recit.oublie('colin');
        partie.qui = 'colin';
        joueur.moi = null;
        const ma = recit.qui('maitre').pose(Y[0], Y[1], X, 'repos');
        ma.p.fade = 1;
        ma.pres = 1;
        j.halte();
        j.pose(9.3, 2.0, X);
        oudart.fait('repos', 'STAFF');
        oudart.pose(4.95, 0.42, X, 'repos', 'STAFF');
        oudart.p.fade = 1;
        oudart.pres = 1;
        heloise.pose(-1.6, 3.2, [4, 0]);
        thibaud.pose(-2.3, 3.9, [4, 0]);
        recit.libere();
        joueur.pose(X[0], X[1], Y);
        joueur.fige([X[0], 1.64, X[1]], [Y[0], 1.56, Y[1]], 0.01);
        const objet = recit.chose('carnet');
        recit.tient(objet);
        await recit.attend(1.6);
        await recit.anime(2.4, (v) => recit.ui.noir(1 - v));
        await recit.attend(1.2);
        await recit.dits(
          ['maitre', 'Voilà.'],
          ['maitre', 'Maintenant, c’est toi qu’on va réveiller le matin.'],
        );
        {
          const r = await recit.choix(
            'maitre',
            'Maintenant, c’est toi qu’on va réveiller le matin.',
            ['Et vous, maître ?', 'Je ne sais pas tout, maître.'],
          );
          await recit.dit(
            'maitre',
            r
              ? 'Moi non plus. Personne ne s’en est aperçu.'
              : 'Moi, je vais dormir. J’ai trente-trois ans de retard.',
          );
        }

        recit.tait();
        recit.jette(objet);
        recit.lache();
        recit.ui.livre(true);
        recit.jeu.son('page');
        await recit.attend(0.5);
        joueur.fige([3.0, 1.64, 1.75], [2.4, 1.4, 0], 1.3);
        const L = [
          ma.va(-26, -0.3, { a: -PI / 2 }),
          oudart.va(-26, 0.3, { a: -PI / 2, outil: 'STAFF' }),
        ];
        await recit.attend(1.9);
        joueur.fige([3.1, 1.66, 0.05], [-20, 2.4, 0.05], 3.0);
        await recit.attend(1.8);
        recit.crie('oudart', 'Doucement. J’ai les genoux.', 2.8);
        await recit.attend(3.0);
        recit.crie('maitre', 'Et moi, les yeux.', 2.6);
        await recit.attend(2.8);
        recit.crie('oudart', 'À nous deux, ça fait encore un homme.', 3.4);
        await recit.attend(4.4);
        joueur.defige();
        recit.crie('jehanne', 'Maître ?', 2.4);
        await recit.attend(3.2);
        recit.crie('jehanne', 'Maître ! C’est vous, maintenant !', 3.2);
        await recit.rejoint('jehanne', 'On vous appelle. C’est vous, le maître.', 'Répondre');
        await recit.dits(
          ['jehanne', 'Oudart dit que le soleil ne patiente pas.'],
          ['jehanne', 'Et qu’il manque un mur, là-bas.'],
        );
        while (
          await recit.choix('jehanne', 'On le commence quand, ce mur ?', [
            'Demain matin.', 'Pas encore.',
          ])
        ) {
          await recit.dit('jehanne', 'Je balaie en attendant.');
          recit.tait();
          await recit.attend(1);
          await recit.rejoint('jehanne', 'Jehanne attend votre réponse.', 'Répondre');
        }

        await recit.dit('jehanne', 'Je vous réveillerai, maître.');
        recit.tait();
        await recit.attend(0.8);
        void L;
      },
    },
  ],
  fin: {
    titre: { rang: 'À suivre', nom: 'La façade', image: 'facade' },
    texte:
      'Le maître dort enfin le matin. C’est vous, Colin, qu’on réveille. Il reste un mur à bâtir, et un très grand trou à faire dedans. En attendant, la nef est à vous.',
    seuil: 'La nef est debout. La façade se prépare.',
  },
};
export default ch;
