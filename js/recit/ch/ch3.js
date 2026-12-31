import {
  Fente,
  Marque,
  Mouille,
  Epure,
  Rampe,
  FerChaud,
  Soufflet,
  Etincelles,
  char,
} from '../objets.js';
import { coups, arrose, tourne, souffle, tactile } from '../gestes.js';
import { GND } from '../../world/terrain.js';
import { clamp, lerp } from '../../core/util.js';
const { PI, sin, cos, sqrt, random } = Math;
// Chapitre trois. On choisit la pierre à l'oreille, on la pose sur son lit, on trempe les fers, on
// paie à la marque,
// et l'on décide jusqu'où monteront les murs.
const PIERRES = [7.3, 9.0, 10.7];
const PZ = 25.4;
const HP = 0.435;
const CHAR = [9.9, 28.7];
const BOUT = [4.12, 12.35];
const LIT = GND + 0.405;
const ETAL = [-3.2, 27.7];
const FOYER = [22.35, 34.72];
const ENCLUME = [19.7, 33.7];
const CUVE = [18.1, 32.6];
const TOISE = { 24: 'Douze toises', 30: 'Quinze toises', 36: 'Dix-huit toises' };
// marques des tailleurs, vues de face : u vers la droite de celui qui regarde, v vers le haut
const HUGUES = [
  [[0, -0.13], [0, 0.13]], [[-0.062, 0.066], [0, 0.13], [0.062, 0.066]],
  [[-0.055, -0.03], [0.055, -0.03]], [[-0.055, -0.082], [0.055, -0.082]],
];
const MARTIN = [
  [[0, -0.13], [0, 0.13]], [[-0.062, -0.066], [0, -0.13], [0.062, -0.066]],
  [[-0.055, 0.055], [0.055, 0.055]],
];
/** L'ogive du vaisseau telle qu'elle montera : arcs, piles et faîte. */
const ogive = (H) => {
  const liste = [];
  const S = 5.7;
  const rayon = S * 1.62;
  const c = rayon - S;
  const racine = sqrt(rayon * rayon - c * c);
  const y0 = H - racine;
  for (const x of [16.6, 22.9, 29.1]) {
    const liste2 = [];
    for (let y = 0; y < y0; y += 2.2) {
      liste2.push([x, y, -S]);
    }

    for (let i = 0; i <= 9; i++) {
      const angle = (Math.acos(c / rayon) * i) / 9;
      liste2.push([x, y0 + sin(angle) * rayon, -(cos(angle) * rayon - c)]);
    }

    for (let i = 8; i >= 0; i--) {
      const angle = (Math.acos(c / rayon) * i) / 9;
      liste2.push([x, y0 + sin(angle) * rayon, cos(angle) * rayon - c]);
    }

    for (let y = y0 - 0.01; y > 0; y -= 2.2) {
      liste2.push([x, y, S]);
    }

    liste2.push([x, 0, S]);
    liste.push(liste2);
  }

  for (const [y, z] of [[H, 0], [y0, -S], [y0, S]]) {
    liste.push([[16.6, y, z], [22.9, y, z], [29.1, y, z]]);
  }

  return liste;
};

const ch = {
  titre: { rang: 'Chapitre trois', nom: 'Les murs', image: 'mur' },
  texte:
    'Avril 1164. On a retiré la paille des fondations. Il y a maintenant une loge pour les tailleurs, et une forge pour Guérin. On n’attend plus que la pierre.',
  ouvrages: ['ch-fond', 'ch-murs'],
  pose(recit, i) {
    const monde = recit.monde;
    const sauvegarde = recit.sauvegarde;
    const partie = recit.partie;
    const faits = partie.faits;
    const scene = (recit.scene = {});
    partie.prof ??= 1;
    partie.bel = 1;
    partie.rude = 0.3;
    sauvegarde.atelier('puits', 'loge', 'forge');
    sauvegarde.ouvrage('ch-fond', 1, { d: 1 });
    partie.cour = [0.12, 0.22, 0.34, 0.45][i];
    sauvegarde.gens({
      tailleurs: [1, 1, 4, 5][i],
      sculpteurs: 0,
      charpentiers: 0,
      forgerons: i > 1 ? 1 : 0,
      verriers: 0,
      manoeuvres: [2, 3, 5, 6][i],
    });
    sauvegarde.date([1164, 1164, 1167, 1169][i], [0.3, 0.48, 0.42, 0.45][i]);
    sauvegarde.reserve(
      [
        { pierre: 0, bois: 0.03, chaux: 0.1, fer: 0.1, taille: 0 },
        { pierre: 0.12, bois: 0.05, chaux: 0.15, fer: 0.2, taille: 0.08 },
        { pierre: 0.3, bois: 0.1, chaux: 0.2, fer: 0.3, taille: 0.2 },
        { pierre: 0.4, bois: 0.15, chaux: 0.25, fer: 0.3, taille: 0.3 },
      ][i],
    );
    const nombre = ['lit', 'fer', 'paie'].filter((q) => faits['3' + q]).length;
    if (!i) {
      sauvegarde.ouvrage('ch-murs', 0.004, { eq: 1 });
    } else {
      sauvegarde.ouvrage('ch-murs', i === 1 ? NIV[nombre] : i === 2 ? 0.3 : 0.31, {
        eq: [0, 3, 6, 12][i],
      });
    }

    recit.meteo(
      [
        { cover: 0.34, pluie: 0, vent: 0.6 },
        { cover: 0.22, pluie: 0, vent: 0.5 },
        { cover: 0.3, pluie: 0, vent: 0.6 },
        { cover: 0.25, pluie: 0, vent: 0.6 },
      ][i],
    );
    recit.heure([8.6, 9.6, 10.4, 8.0][i], true);
    recit.vitesseHeure = 0.0032;
    recit.pret();
    const o = recit.qui('oudart');
    const c = recit.qui('colin');
    const r = recit.qui('renaud');
    if (i === 0) {
      const hauteurSol = monde.habitants.ground(PIERRES[1], PZ);
      recit.joueur.pose(3.4, 20.4, [8.6, 27]);
      c.pose(5.0, 22.6, [3.4, 20.4]);
      o.pose(-1.2, 24.4, [2, 26]);
      r.pose(12.5, 24.4, [9, 25.4]);
      recit.qui('gobert').pose(9.7, 26.9, [6, 23]);
      char(recit, ...CHAR, -PI / 2 - 0.1);
      scene.P = PIERRES.map((x, j) => {
        recit.chose('treteau').pose(x, hauteurSol, PZ, 0);
        return recit
          .chose(j === 1 ? 'blocM' : 'blocD')
          .pose(x, hauteurSol + HP, PZ, PI + [0.05, -0.04, 0.03][j]);
      });
      scene.sc = recit.chose('seauEau').sol(12.0, 23.9, 0.4);
    }

    if (i === 1) {
      recit.joueur.pose(8.8, 21.4, [6, 14]);
      c.pose(10.4, 20.3, [8, 21.4]);
      for (const x of [2.65, 3.58, 4.51]) {
        recit.chose('block').pose(x, GND, BOUT[1], 0);
      }

      recit.chose('block').pose(2.86, LIT, BOUT[1], 0);
      if (faits['3lit']) {
        r.pose(-3.6, 32.96, PI, 'taille', 'MALLET');
        recit.chose('litee').oriente(3.52, LIT + 0.2, BOUT[1], TETE(), EQ());
      } else {
        r.pose(5.5, 13.5, [8.8, 21]);
      }

      this.forge(recit);
      recit.qui('guerin').pose(20.6, 34.95, [22.4, 34.7]);
      if (faits['3paie']) {
        o.pose(1.6, 24.6, [6, 16]);
      } else {
        o.pose(ETAL[0] + 2.0, 28.4, [ETAL[0], 24]);
      }

      this.etal(recit, !faits['3paie']);
    }

    if (i > 1) {
      recit.suit(new Rampe(monde, { x0: 3.35, x1: 6.55, z0: -1.5, z1: 1.5 }));
      if (i === 2) {
        recit.joueur.pose(-0.6, 3.4, [8, 0]);
        c.pose(0.9, 1.6, [6, 0]);
        o.pose(9.5, 1.7, [6, 0.4]);
        recit.qui('thibaud').pose(10.4, 0.3, [6, 0]);
        recit.qui('perrin').pose(9.3, -1.3, [6, 0]);
        r.pose(11.3, -1.7, [8, -0.6]);
      } else {
        recit.joueur.pose(9.2, 0.2, [20, 0]);
        o.pose(11.0, 1.7, [16, 0]);
        c.pose(10.6, -1.3, [16, 0]);
        r.pose(13.4, -2.6, [18, -4]);
      }
    }
  },
  /** Le chantier tel qu'on le laisse au bout du chapitre, pour s'y promener. */
  apres(recit) {
    ch.pose(recit, 3);
    recit.sauvegarde.date(1170, 0.4);
    recit.sauvegarde.ouvrage('ch-murs', 0.97, { eq: 10 });
    recit.pret();
    recit.personnages.oudart.pose(12.2, 2.4, [9, 0.2]);
    recit.personnages.colin.pose(16.5, -2.2, [22, -4]);
    recit.personnages.renaud.pose(-3.6, 32.96, PI, 'taille', 'MALLET');
    ch.forge(recit);
    recit.qui('guerin').pose(20.6, 34.95, [22.4, 34.7]);
  },
  promenade(Q) {
    Q.cause('oudart', [
      'Il y a des jours où je monte juste pour regarder.', 'Mahaut ne devrait plus tarder.',
      'Vous avez vu, maître ? Pas une fissure.',
    ]);
    Q.cause('colin', [
      'Je compte les assises. Je me trompe toujours vers quarante.',
      'Un jour, je monterai tout en haut.',
      'Oudart dit que je pose trop de questions. Et vous, qu’est-ce que vous en dites ?',
    ]);
    Q.cause('renaud', ['Hm.', 'La pierre est bonne.']);
    Q.cause('guerin', [
      'Ma main va mieux. Merci pour l’autre jour.', 'Tant que le fer chante, je ne me plains pas.',
    ]);
  },
  forge(recit) {
    const scene = recit.scene;
    const sol = GND;
    recit.chose('braise').pose(FOYER[0], sol + 0.86, FOYER[1], 1);
    for (const y of [0, 0.4]) {
      recit.chose('block').pose(FOYER[0] - 0.09, sol + y, 33.72, PI / 2 + y * 0.1);
    }

    scene.sou = new Soufflet(recit, FOYER[0] - 0.1, sol + 0.83, 34.22, PI / 2);
    this.feu(recit, 0);
    scene.cis = recit
      .chose('ciseaux')
      .pose(CUVE[0] - 0.5, sol + 0.02, CUVE[1] + 0.3, 0.4, PI / 2 - 0.05);
  },
  /** Des flammes courtes sur la braise ; b : le vent du soufflet. */
  feu(recit, b) {
    const y = GND + 0.97;
    recit.monde.brasier = [
      [-0.2, 0.16, 0.17, 0], [0.04, 0.24, 0.22, 3 + 4 * b], [0.24, 0.13, 0.16, 0],
      [-0.06, 0.05, 0.12, 0], [0.14, 0.02, 0.11, 0],
    ].map(([x, z, t, l]) => [FOYER[0] + x, y, FOYER[1] + z, t * (1 + 0.7 * b), l]);
  },
  /**
   * Trois pierres sur leurs tréteaux : celle de Hugues, celle qu'on se dispute, celle de Martin.
   */
  etal(recit, dispute) {
    const monde = recit.monde;
    const [x, z] = ETAL;
    const hauteurSol = monde.habitants.ground(x, z);
    const y = hauteurSol + HP + 0.2;
    const m = (X, liste, tourne) =>
      recit.suit(
        new Marque(
          monde,
          tourne ? liste.map((element) => element.map(([u, v]) => [-u, -v])) : liste,
          [X, y, z - 0.162],
          [-1, 0, 0],
          [0, 0, -1],
        ),
      );
    for (const e of [-0.56, 0.56]) {
      recit.chose('treteau').pose(x + e, hauteurSol, z, 0);
    }

    recit.scene.E = [0.74, 0, -0.74].map((e) =>
      recit.chose('blocP').pose(x + e, hauteurSol + HP, z, 0),
    );
    m(x + 0.74, HUGUES);
    m(x - 0.74, MARTIN);
    recit.scene.mq = m(x, HUGUES, dispute);
    if (dispute) {
      recit.qui('hugues').pose(x + 1.35, 28.7, [x + 0.4, 24]);
      recit.qui('martin').pose(x - 1.35, 28.7, [x - 0.4, 24]);
    }
  },
  scenes: [
    // ── La pierre de Gobert ──────────────────────────────────────────────────
    async (recit) => {
      const partie = recit.partie;
      const scene = recit.scene;
      const monde = recit.monde;
      const joueur = recit.joueur;
      const hauteurSol = monde.habitants.ground(PIERRES[1], PZ);
      const y = hauteurSol + HP + 0.4;
      await recit.attend(0.7);
      await recit.dit(
        'colin',
        'Maître ! La pierre est arrivée ! Et les bœufs, vous avez vu les bœufs ?',
      );
      recit.tait();
      recit.personnages.colin.accompagne();
      await recit.rejoint('gobert', 'Allez voir le carrier, près de son char.');
      await recit.dits(
        ['gobert', 'Gobert, carrier. J’ai mis trois pierres de côté pour vous.'],
        ['gobert', 'Frappez avant d’acheter. Une pierre saine chante.'],
      );
      recit.tait();
      const DIT = [
        'Banc du fond. Elle use mes fers, alors elle coûte le double.',
        'Banc du haut. Tendre comme du pain. On la taille en chantant.',
        'Ah. Elle a un fil dans le ventre. Celle-là, je la remporte.',
      ];
      const SON = ['clair', 'mat', 'fendue'];
      const reste = [0, 1, 2];
      while (reste.length) {
        const j = await recit.un(
          reste.map((j) => ({
            ou: [PIERRES[j], y - 0.1, PZ - 0.1],
            nom: 'Frapper la pierre',
            cle: j,
            ic: 'frappe',
            r: 1.7,
          })),
          'Frappez les trois pierres, et écoutez.',
          reste.length === 3 ? [PIERRES[1], y + 0.35, PZ] : [PIERRES[reste[0]], y + 0.35, PZ],
        );
        reste.splice(reste.indexOf(j), 1);
        const x = PIERRES[j];
        await coups(recit, [x + 0.04, y + 0.01, PZ - 0.04], 2, 'Écoutez-la.', {
          type: 'marteau',
          a: PI + 0.12,
          h: 1.5,
          son: SON[j],
          fn: (n) => {
            monde.fx.puff(x, y + 0.03, PZ, 0.2, [0.8, 0.78, 0.7], [0, 0.3, 0], 0.7);
            if (j === 2 && n) {
              recit.suit(
                new Fente(
                  monde,
                  [
                    [
                      [0.1, 0.39, 0.013], [0.03, 0.28, 0.017], [-0.05, 0.17, 0.014],
                      [-0.02, 0.05, 0.011], [-0.09, -0.0, 0.006],
                    ],
                  ],
                  [x, hauteurSol + HP, PZ - 0.279],
                  [-1, 0],
                  [0, -1],
                ),
              );
            }
          },
        });
        await recit.attend(0.25);
        await recit.dit('gobert', DIT[j]);
        recit.tait();
      }

      recit.personnages.renaud.salue = 1;
      await recit.dit('renaud', 'Donnez-leur à boire.');
      recit.tait();
      await recit.prend(scene.sc, 'Prendre le seau', 'Prenez le seau d’eau, près de Renaud.');
      const deux = [0, 1];
      while (deux.length) {
        const j = await recit.un(
          deux.map((j) => ({
            ou: [PIERRES[j], y - 0.1, PZ - 0.1],
            nom: 'Verser de l’eau',
            cle: j,
            r: 1.8,
          })),
          deux.length === 2
            ? 'Versez de l’eau sur les deux bonnes pierres.'
            : 'Versez de l’eau sur l’autre.',
          deux.length === 2
            ? [(PIERRES[0] + PIERRES[1]) / 2, y + 0.35, PZ]
            : [PIERRES[deux[0]], y + 0.35, PZ],
        );
        deux.splice(deux.indexOf(j), 1);
        const x = PIERRES[j];
        const b = scene.P[j];
        const w = recit.suit(
          new Mouille(
            monde,
            x,
            hauteurSol + HP,
            PZ,
            b.a,
            [0.45, 0.28],
            0.4,
            j ? [0.33, 0.245, 0.135] : [0.37, 0.36, 0.335],
          ),
        );
        recit.tenu?.montre(false);
        const t = recit.tenu;
        recit.lache();
        w.brille(j ? 0.62 : 0.14);
        await arrose(recit, x, y, PZ, 'Regardez ce que l’eau devient.', {
          a: PI + 0.1,
          suit: (v) => {
            w.jusqua(j ? 0.1 + 0.62 * v : 0.12 + 0.55 * v);
          },
        });
        if (j) {
          await recit.anime(1.4, (v) => {
            w.jusqua(0.72 + 0.34 * v);
          });
          w.brille(0.9);
        } else {
          await recit.anime(1.4, (v) => {
            w.jusqua(0.67 * (1 - 0.86 * v));
          });
        }

        joueur.defige(x + 0.1, PZ - 1.35);
        if (deux.length) {
          t.montre(true);
          recit.tient(t);
        } else {
          recit.jette(t);
        }

        await recit.attend(0.3);
      }

      joueur.regarde(PIERRES[1], y, PZ, 1.6);
      await recit.attend(0.5);
      await recit.dit(
        'renaud',
        'La tendre boit. L’hiver, l’eau gèle dedans, et la pierre s’ouvre.',
        {
          montre: [PIERRES[1], y, PZ],
        },
      );
      recit.apprend('dure');
      await recit.dits(
        ['colin', 'C’est pour ça que le bas du vieux mur s’en va en farine ?'],
        ['renaud', 'Le bas a toujours les pieds dans l’eau. Le haut, jamais.'],
      );
      recit.tait();
      const r = await recit.choix('gobert', 'Alors, maître ? Qu’est-ce que je charge ?', [
        'De la tendre partout, c’est moins cher', 'La dure en bas, la tendre en haut',
        'De la dure partout',
      ]);
      partie.choix.pierre = r;
      if (r === 1) {
        recit.val('solide', 1);
      }

      if (r === 0) {
        recit.val('solide', -1);
        recit.val('temps', 1);
      }

      if (r === 2) {
        recit.val('solide', 1);
        recit.val('temps', -1);
      }

      await recit.dit(
        'gobert',
        [
          'Vous l’aurez avant la Saint-Jean. Pour ce prix-là, je vous mets même la fendue.',
          'On m’avait dit que vous étiez jeune. On ne m’avait pas dit que vous écoutiez.',
          'Alors comptez deux fois plus de bœufs, et deux fois plus de temps.',
        ][r],
      );
      if (!r) {
        await recit.dit('renaud', 'Hm.');
      }

      recit.tait();
      await recit.attend(0.5);
    },
    // ── Trois besoins : la pierre debout, le fer, la paie ─────────────────────
    {
      avant:
        'À la Saint-Jean, les premières pierres sortent de terre. Il y a plus de monde au chantier, et vous ne savez plus tous les noms.',
      async joue(recit) {
        const partie = recit.partie;
        const faits = partie.faits;
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        const renaud = recit.personnages.renaud;
        const guerin = recit.personnages.guerin;
        const oudart = recit.personnages.oudart;
        let fait = ['lit', 'fer', 'paie'].filter((q) => faits['3' + q]).length;
        const monte = () => {
          fait++;
          joueur.regarde(19, 2, 9, 3, 2.4);
          return recit.monte('ch-murs', NIV[fait], 3.6, { eq: 3 });
        };

        const L = [
          {
            k: 'lit',
            qui: 'renaud',
            nom: 'Parler à Renaud',
            but: 'Allez aider Renaud, au bout du mur.',
            async fait() {
              await recit.dits(
                ['renaud', 'Une pierre a des feuilles, comme un livre. Regardez son flanc.'],
                ['renaud', 'Dans la carrière, elle dormait à plat. Posez-la comme elle dormait.'],
              );
              recit.tait();
              renaud.va(BOUT[0] - 0.15, 11.3, { a: 0 });
              for (let essai = 0; ; essai++) {
                const objet = recit.chose('litee');
                const p = await tourne(
                  recit,
                  objet,
                  BOUT[0],
                  LIT,
                  BOUT[1],
                  'Tournez la pierre. Posez-la quand ses feuilles sont à plat.',
                  { a: 0.06, depart: essai ? 1 : 0 },
                );
                const x1 = 3.52;
                joueur.fige([p.q.x, p.q.g + 1.52, p.q.z], [x1 + 0.25, LIT + 0.2, BOUT[1]], 0.6);
                await recit.anime(0.7, (v) => {
                  objet.oriente(
                    lerp(BOUT[0], x1, v),
                    LIT + p.r + 0.01 * sin(v * PI),
                    BOUT[1],
                    p.Q,
                    p.E,
                  );
                });
                recit.jeu.son('choc');
                const top = [x1, LIT + p.r * 2 + 0.01, BOUT[1] + 0.02];
                if (p.n === 2) {
                  await coups(recit, top, 2, 'Deux coups de maillet, pour l’asseoir.', {
                    a: 0.1,
                    h: 1.55,
                    d: 1.0,
                  });
                  await recit.dit('renaud', 'Elle ne bougera plus.');
                  break;
                }

                await coups(recit, top, 2, 'Deux coups de maillet, pour l’asseoir.', {
                  a: 0.1,
                  h: 1.55,
                  d: 1.0,
                  garde: 1,
                  fn: (n) => {
                    if (!n) {
                      return;
                    }

                    recit.jeu.son('craque');
                    objet.montre(false);
                    const liste = [recit.chose('liteeA'), recit.chose('liteeB')];
                    const c = p.n ? [0, 1] : [1, 0];
                    recit.anime(
                      0.5,
                      (v) => {
                        liste.forEach((element, i) => {
                          const e = (i ? 1 : -1) * (p.n ? 1 : -1) * 0.055 * v;
                          element.oriente(
                            x1 + c[0] * e,
                            LIT + p.r - 0.012 * v,
                            BOUT[1] + c[1] * e,
                            p.Q,
                            p.E,
                          );
                        });
                      },
                      false,
                    );
                    for (let i = 0; i < 5; i++) {
                      monde.fx.puff(
                        x1 + (random() - 0.5) * 0.3,
                        LIT + 0.4,
                        BOUT[1],
                        0.3,
                        [0.8, 0.74, 0.6],
                        [0, 0.3, 0],
                        1,
                      );
                    }

                    scene.cassee = liste;
                  },
                });
                await recit.attend(0.5);
                joueur.defige(BOUT[0], BOUT[1] + 1.4);
                await recit.dit(
                  'renaud',
                  essai
                    ? 'Debout, le livre s’ouvre. Encore une.'
                    : 'Vous voyez. Debout, le livre s’ouvre. J’en ai une autre.',
                  { montre: [x1, LIT + 0.1, BOUT[1]] },
                );
                recit.tait();
                for (const q of scene.cassee) {
                  recit.jette(q);
                }

                recit.jette(objet);
              }

              recit.apprend('lit');
              recit.tait();
              await monte();
              renaud.va(-3.6, 32.96, { a: PI, geste: 'taille', outil: 'MALLET' });
            },
          },
          {
            k: 'fer',
            qui: 'guerin',
            nom: 'Parler à Guérin',
            appel: 'Maître ! Une main, par ici !',
            but: 'Allez voir Guérin, à la forge.',
            async fait() {
              await recit.dits(
                ['guerin', 'Mon aide s’est brûlé la main. Vous savez tenir un soufflet ?'],
                ['guerin', 'Rouge cerise, maître. Pas plus. Le fer blanc brûle comme du bois.'],
              );
              recit.tait();
              let dit = 0;
              const f = recit.suit(new FerChaud(monde));
              const sol = GND;
              const tir = () => {
                f.chauffe(0.0).montre(true);
                f.pose(FOYER[0] + 0.27, sol + 1.075, FOYER[1] - 0.2, 2.29, -0.08);
                dit = 0;
              };

              tir();
              await recit.agit(
                [FOYER[0], sol + 0.95, 33.35],
                'Prendre le soufflet',
                'Prenez le manche du soufflet.',
                { r: 1.5 },
              );
              joueur.fige(
                [FOYER[0] + 0.1, sol + 1.63, 32.8],
                [FOYER[0] + 0.03, sol + 0.88, 34.55],
                0.8,
              );
              await recit.attend(0.8);
              let v = 0;
              for (;;) {
                const ok = await souffle(
                  recit,
                  scene.sou,
                  f,
                  (tactile() ? 'Gardez le doigt appuyé' : 'Gardez la touche E appuyée') +
                    ' pour souffler. Lâchez au rouge cerise.',
                  {
                    feu: (b, t) => {
                      v = clamp(v + (b ? 0.08 : -0.05));
                      ch.feu(recit, v);
                      if (t > 0.34 && !dit) {
                        dit = 1;
                        recit.crie('guerin', 'Il rougit.', 1.2);
                      }

                      if (t > 0.7 && dit < 2) {
                        dit = 2;
                        recit.crie('guerin', 'Lâchez, lâchez !', 1.2);
                      }
                    },
                  },
                );
                if (ok) {
                  break;
                }

                new Etincelles(recit).jaillit(FOYER[0], sol + 1.06, FOYER[1]);
                recit.jeu.son('trempe');
                await recit.attend(0.6);
                await recit.dit(
                  'guerin',
                  'Trop blanc. Il est mort, celui-là. On en prend un autre.',
                  {
                    libre: 1,
                  },
                );
                recit.tait();
                tir();
              }

              ch.feu(recit, 0);
              joueur.defige(22.0, 32.6);
              guerin.pose(ENCLUME[0] + 0.02, 34.75, PI);
              f.pose(ENCLUME[0], sol + 0.845, ENCLUME[1] + 0.28, 0, -0.03);
              const t0 = f.t;
              const etincelles = new Etincelles(recit);
              await recit.dit('guerin', 'À vous la masse. Trois coups, tant qu’il est rouge.');
              recit.tait();
              await recit.agit(
                [...ENCLUME.slice(0, 1), sol + 0.95, ENCLUME[1]],
                'Prendre la masse',
                'Allez à l’enclume.',
                { r: 1.6, ic: 'frappe' },
              );
              await coups(
                recit,
                [ENCLUME[0], sol + 0.855, ENCLUME[1] - 0.03],
                3,
                'Frappez le fer pendant qu’il est rouge.',
                {
                  type: 'masse',
                  a: PI - 0.1,
                  h: 1.55,
                  son: 'enclume',
                  fn: (i) => {
                    f.chauffe(t0 - 0.07 * (i + 1));
                    etincelles.jaillit(ENCLUME[0], sol + 0.87, ENCLUME[1] - 0.03);
                  },
                },
              );
              recit.tient(f.c);
              await recit.depose(
                [CUVE[0], sol + 0.8, CUVE[1]],
                'Tremper le fer',
                'Trempez le fer dans la cuve, d’un coup.',
                { garde: false, r: 1.5 },
              );
              recit.jeu.son('trempe');
              for (let i = 0; i < 9; i++) {
                monde.fx.puff(
                  CUVE[0] + (random() - 0.5) * 0.3,
                  sol + 0.85 + i * 0.06,
                  CUVE[1] + (random() - 0.5) * 0.3,
                  0.5 + random() * 0.4,
                  [0.86, 0.88, 0.9],
                  [0, 0.9 + random() * 0.6, 0],
                  1.6,
                );
              }

              await recit.attend(1.1);
              await recit.dit(
                'guerin',
                'Vous l’entendez ? Il est dur, maintenant. Portez ceux-là à Renaud.',
              );
              recit.tait();
              await recit.prend(
                scene.cis,
                'Prendre les ciseaux',
                'Prenez les ciseaux trempés, au pied de la cuve.',
              );
              await recit.rejoint('renaud', 'Portez les ciseaux à Renaud.', 'Donner les ciseaux');
              recit.jette(scene.cis);
              recit.jeu.son('pieces');
              await recit.dit('renaud', 'Enfin.');
              recit.tait();
              recit.val('temps', 1);
              await monte();
            },
          },
          {
            k: 'paie',
            qui: 'oudart',
            nom: 'Parler à Oudart',
            but: 'Oudart vous attend devant la loge.',
            async fait() {
              const [x, z] = ETAL;
              const hauteurSol = monde.habitants.ground(x, z);
              const P = [x, hauteurSol + HP + 0.22, z];
              await recit.dits(
                [
                  'oudart',
                  'C’est samedi, on paie à la pierre. Hugues et Martin veulent tous les deux celle du milieu.',
                  { montre: P },
                ],
                [
                  'oudart',
                  'Chacun grave sa marque. Regardez bien : une pierre, ça se retourne.',
                  { montre: P },
                ],
              );
              recit.tait();
              await recit.agit(
                P,
                'Regarder',
                'Regardez les marques gravées sur les trois pierres.',
                {
                  ic: 'oeil',
                  r: 3.2,
                },
              );
              joueur.fige([x, hauteurSol + 1.42, z - 2.45], [x, hauteurSol + HP + 0.24, z], 0.9);
              await recit.attend(2.0);
              for (;;) {
                const q = await recit.choix(
                  'oudart',
                  'À gauche, celle de Hugues. À droite, celle de Martin. Qui a taillé celle du milieu ?',
                  ['Martin', 'Hugues', 'Je regarde encore'],
                );
                if (q === 2) {
                  await recit.toc('J’ai vu', 'oeil');
                  continue;
                }

                const b = scene.E[1];
                const tourner = async () => {
                  scene.mq.montre(false);
                  const y0 = hauteurSol + HP;
                  recit.jeu.son('grince');
                  await recit.anime(0.9, (v) => {
                    const angle = PI * v;
                    const H = 0.22 * Math.abs(sin(angle)) + 0.2 * Math.abs(cos(angle));
                    b.pose(x + sin(angle) * 0.2, y0 + H - 0.2 * cos(angle), z, 0, 0, angle);
                  });
                  recit.jeu.son('choc');
                  b.pose(x, y0, z, 0);
                  scene.mq = recit.suit(
                    new Marque(monde, HUGUES, [x, y0 + 0.2, z - 0.162], [-1, 0, 0], [0, 0, -1]),
                  );
                  await recit.attend(0.9);
                };

                if (q === 1) {
                  recit.val('coeur', 1);
                  await tourner();
                  await recit.dits(
                    ['hugues', 'Deux barres et une flèche. C’est bien moi. Merci, maître.'],
                    ['oudart', 'Vous avez l’œil. Le chantier le saura avant ce soir.'],
                  );
                } else {
                  await recit.dit('hugues', 'Maître, retournez-la.');
                  await tourner();
                  await recit.dit(
                    'oudart',
                    'Deux barres. On paiera les deux hommes. Regarder coûte moins cher.',
                  );
                }

                break;
              }

              recit.tait();
              joueur.defige(x, z - 2.6);
              recit.personnages.hugues.va(-9.6, 32.96, { a: PI, geste: 'taille', outil: 'MALLET' });
              recit.personnages.martin.va(-12.5, 32.96, {
                a: PI,
                geste: 'taille',
                outil: 'MALLET',
              });
              await monte();
            },
          },
        ];
        await recit.besoins('3', L, { txt: 'Trois personnes ont besoin de vous.' });
        await recit.attend(0.5);
      },
    },
    // ── Jusqu'où monter ──────────────────────────────────────────────────────
    {
      travail: 'murs',
      avant:
        'Trois étés ont passé. Les murs dépassent les hommes, et le sol du chœur est remblayé. On se met à lever la tête.',
      async joue(recit) {
        const partie = recit.partie;
        const scene = recit.scene;
        const joueur = recit.joueur;
        const sur = (partie.choix.fond ?? 2) > 1 || partie.choix.pieux;
        await recit.rejoint('oudart', 'Montez dans le chœur par la rampe. On vous y attend.');
        await recit.dits(
          [
            'thibaud',
            'À Sens, la voûte est à douze toises. Le chapitre aimerait qu’on parle un peu moins de Sens.',
          ],
          ['oudart', 'C’est vous qui dites la hauteur, maître. Choisissez-la avec vos yeux.'],
        );
        recit.tait();
        let H = 0;
        const table = {};
        const voir = (h) => {
          joueur.fige([8.3, OEIL_, 0.2], [22, { 24: 9.6, 30: 12.4, 36: 15.6 }[h], 0], 1.0);
        };

        for (;;) {
          const h = await recit.parmi(
            [
              { nom: 'Douze', cle: 24 },
              { nom: 'Quinze', cle: 30 },
              { nom: 'Dix-huit', cle: 36 },
            ],
            'Combien de toises, du sol à la voûte ?',
          );
          recit.but(null);
          if (h !== H) {
            const v = table[H];
            if (v) {
              recit.anime(0.6, (avancee) => v.jusqua(1, 1 - avancee));
            }

            H = h;
            voir(h);
            const e = (table[h] ||= recit.suit(new Epure(recit.monde, ogive(h))));
            recit.jeu.son('silence');
            await recit.anime(2.6, (avancee) => e.jusqua(avancee));
            await recit.attend(0.5);
            if (!scene['v' + h]) {
              scene['v' + h] = 1;
              await (h === 24
                ? recit.dit(
                    'oudart',
                    'Comme à Sens. Des hommes l’ont déjà fait, et ils sont vivants.',
                    { libre: 1 },
                  )
                : h === 30
                  ? recit.dit('renaud', 'C’est haut. La pierre suivra, si le pied tient.', {
                      libre: 1,
                    })
                  : recit.dit(
                      'perrin',
                      sur
                        ? 'Tout ce poids descend au pied. Heureusement, au pied, c’est solide.'
                        : 'Tout ce poids descend au pied, maître. Et vous savez ce qu’il y a au pied.',
                      { libre: 1 },
                    ));
              recit.tait();
            }
          }

          const r = await recit.choix(null, TOISE[h] + '. On bâtit à cette hauteur ?', [
            'Oui, on monte jusque-là', 'Je regarde encore',
          ]);
          if (!r) {
            break;
          }
        }

        partie.choix.haut = H;
        if (H === 24) {
          recit.val('temps', 1);
          recit.val('lumiere', -1);
        }

        if (H === 30) {
          recit.val('lumiere', 1);
        }

        if (H === 36) {
          recit.val('lumiere', 2);
          recit.val('temps', -1);
          recit.val('solide', sur ? 0 : -2);
        }

        joueur.defige(8.3, 0.2);
        await recit.dit(
          'thibaud',
          H === 24
            ? 'Comme à Sens, donc. Le chapitre dira que c’est sage.'
            : H === 30
              ? 'Trois toises de plus que Sens. Je vais avoir du plaisir à leur écrire.'
              : 'Dix-huit. Même le roi n’a rien d’aussi haut.',
        );
        recit.tait();
        await recit.attend(0.3);
      },
    },
    // ── Les murs montent ─────────────────────────────────────────────────────
    {
      travail: 'hauts',
      avant:
        'Les murs du tour ont leur hauteur. Ce matin, on monte les dernières pierres des grandes piles. Tout le chantier s’est arrêté pour regarder.',
      async fait(recit) {
        const haut = recit.partie.choix.haut || 30;
        if (recit.partie.par.H !== haut) {
          await recit.jeu.rebatit({ H: haut });
        }
      },
      async joue(recit) {
        const oudart = recit.personnages.oudart;
        const joueur = recit.joueur;
        await recit.attend(0.8);
        await recit.dit('oudart', 'Restez là un moment, maître. D’ici, on les voit pousser.');
        recit.tait();
        recit.vitesseHeure = 0.62;
        joueur.regarde(20, 6.5, 0, 3, 1.2);
        await recit.monte('ch-murs', 0.97, 15, { eq: 14 });
        recit.vitesseHeure = 0.0032;
        recit.sauvegarde.date(1170, 0.4);
        await recit.attend(0.8);
        await recit.dit('oudart', 'Six ans, maître. Colin me dépasse presque l’épaule.');
        recit.tait();
        await recit.attend(0.3);
        for (let n = 0; ; n++) {
          const r = await recit.choix(
            'oudart',
            n
              ? 'Alors, j’envoie chercher Mahaut ?'
              : 'Pour aller plus haut, il faut du bois, beaucoup de bois. Je connais une charpentière, Mahaut. Je la fais venir ?',
            ['Faites-la venir', 'Pas encore'],
          );
          if (!r) {
            break;
          }

          await recit.dit('oudart', 'Promenez-vous. Un mur neuf, ça se regarde.');
          recit.tait();
          await recit.rejoint('oudart', 'Parlez à Oudart quand vous serez prêt.');
        }

        await recit.dit('colin', 'Une femme charpentière ?');
        await recit.dit('oudart', 'Attends de la voir porter une poutre.');
        recit.tait();
        await recit.attend(0.5);
      },
    },
  ],
};
export default ch;
const NIV = [0.03, 0.08, 0.13, 0.19];
const OEIL_ = 1.64;
import { Quaternion, Vector3 } from 'three';
const TETE = () => new Quaternion();
const EQ = () => new Vector3(0.87, 0.87, 0.87);
