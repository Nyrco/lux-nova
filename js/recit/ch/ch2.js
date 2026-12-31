import { Tas } from '../objets.js';
import {
  devant,
  sonde,
  touche,
  coups,
  etale,
  niveler,
  verse,
  gache,
  descendre,
  tactile,
} from '../gestes.js';
import { GND } from '../../world/terrain.js';
import { clamp, lerp } from '../../core/util.js';
const { PI, sin, cos, hypot, random } = Math;
// Chapitre deux. La fosse est ouverte : on vérifie ce qu'il y a au fond, on retient la terre, on
// apprend le bon mortier,
// et l'on pose la première pierre.
const POCHE = [25.2, 16.3];
const COIN = [18.9, 16.4];
const PIERRE = [22, 12.6];
const AUGE = [-1.2, 20.2];
const BANC = [1.9, 18.3];
const VUE = 0.95;
const SABLE = [0.44, 0.34, 0.21];
const CHAUX = [0.84, 0.81, 0.74];
const tenir = () => (tactile() ? 'Gardez le doigt appuyé' : 'Gardez la touche E appuyée');

export default {
  titre: { rang: 'Chapitre deux', nom: 'Les fondations', image: 'fouille' },
  texte: (recit) =>
    [
      'Trente hommes creusent depuis la Saint-Jean. Une toise, c’est vite fait : la fosse fait déjà le tour du chevet.',
      'Trente hommes creusent depuis la Saint-Jean. À deux toises, la terre a changé de couleur, et les bêches collent.',
      'Trente hommes creusent depuis la Saint-Jean. À trois toises, il fait frais même à midi, et la terre sent la cave.',
    ][recit.partie.choix.fond ?? 2],
  ouvrages: ['ch-fond'],
  pose(recit, i) {
    const monde = recit.monde;
    const sauvegarde = recit.sauvegarde;
    const partie = recit.partie;
    const scene = (recit.scene = {});
    partie.prof ??= [0.4, 0.74, 1][partie.choix.fond ?? 2];
    partie.cour = 0.1;
    sauvegarde.gens({
      tailleurs: 0,
      sculpteurs: 0,
      charpentiers: 0,
      forgerons: 0,
      verriers: 0,
      manoeuvres: 4,
    });
    sauvegarde.atelier('puits');
    sauvegarde.reserve({ pierre: 0.05, bois: 0.03, chaux: 0.1 });
    const fin = i > 2;
    partie.bel = fin ? 0.12 : 1;
    partie.rude = fin ? 0.8 : 0.4;
    sauvegarde.date(1163, fin ? 0.93 : i > 1 ? 0.72 : 0.62);
    sauvegarde.ouvrage('ch-fond', fin ? 1 : 0, { d: fin ? 1 : i > 1 ? 1 : 0.97 });
    recit.meteo(
      fin
        ? { cover: 0.55, pluie: 0, vent: 0.6 }
        : i === 1
          ? { cover: 0.62, pluie: 0, vent: 0.8 }
          : { cover: 0.28, pluie: 0, vent: 0.6 },
    );
    recit.heure([8.4, 14.2, 10.2, 16.6][i] ?? 16, true);
    recit.vitesseHeure = 0.0032;
    recit.pret();
    const o = recit.qui('oudart');
    const c = recit.qui('colin');
    const p = recit.qui('perrin');
    const a = recit.qui('aelis');
    // les pierres et le bois qui attendent au bord
    if (!fin) {
      if (partie.faits['2mortier'] || i > 1) {
        a.pose(AUGE[0], AUGE[1] - 2.4, AUGE);
      } else {
        a.pose(BANC[0] - 0.15, BANC[1] - 1.0, [BANC[0], 24]);
        this.galettes(recit);
      }

      scene.auge = recit.chose('auge').sol(AUGE[0], AUGE[1], VUE);
      scene.ts = recit.suit(
        new Tas(monde, { rx: 0.62, rz: 0.56, h: 0.46, a: SABLE, part: 0, seed: 2 }),
      );
      scene.tc = recit.suit(
        new Tas(monde, { rx: 0.54, rz: 0.5, h: 0.36, b: CHAUX, part: 1, seed: 5 }),
      );
      const cosinus = cos(VUE);
      const sinus = sin(VUE);
      const pt = (x, z) => [AUGE[0] + cosinus * x + sinus * z, AUGE[1] - sinus * x + cosinus * z];
      scene.S = pt(-0.68, -1.18);
      scene.C = pt(0.66, -1.12);
      scene.ts.pose(scene.S[0], monde.habitants.ground(...scene.S), scene.S[1]);
      scene.tc.pose(scene.C[0], monde.habitants.ground(...scene.C), scene.C[1]);
      scene.pate = recit.suit(
        new Tas(monde, {
          rx: 0.58,
          rz: 0.3,
          h: 0.2,
          a: SABLE,
          b: CHAUX,
          carre: 1,
          part: 0,
          mele: 0,
          seed: 3,
        }),
      );
      scene.pate.pose(AUGE[0], GND + 0.1, AUGE[1], VUE).haut(0);
    }

    if (i === 0) {
      recit.joueur.pose(1.5, 23.5, [9, 14]);
      c.pose(4.2, 19.6, [1.5, 23.5]);
      o.pose(3.6, 14.6, [8, 12.6]);
      p.pose(16.9, 13.4, [12, 12.6]);
    }

    if (i === 1) {
      recit.joueur.pose(3.6, 17.2, [-2, 20]);
      c.pose(4.4, 15.6, [9, 12.6]);
      o.pose(12.7, 19.4, [22, 15]);
      p.pose(COIN[0] - 0.2, 13.9, [14, 12.6]);
    }

    if (i === 1 || i === 2) {
      this.etais(recit, i > 1 || partie.faits['2etai'] ? 2 : 0);
    }

    if (i === 2) {
      recit.joueur.pose(2.8, 15.6, [12, 13]);
      o.pose(4.6, 13.2, [2.8, 15.6]);
      c.pose(PIERRE[0] + 1.9, 13.4, [PIERRE[0], 12.6]);
      a.pose(PIERRE[0] - 1.8, 13.7, [PIERRE[0], 12.6]);
      p.pose(PIERRE[0] + 1.6, 16.1, [PIERRE[0], 12.6], 'corde');
      this.pierre(recit);
    }

    if (fin) {
      recit.chose('foyer').pose(3.6, GND + 0.01, 31.5, 0.4);
      recit.joueur.pose(7.2, 29.2, [3.6, 31.5]);
      o.pose(5.2, 32.2, [3.6, 31.5]);
      a.pose(2.1, 30.6, [3.6, 31.5], 'chauffe');
      c.pose(2.6, 32.6, [3.6, 31.5], 'chauffe');
      p.pose(4.6, 29.9, [3.6, 31.5], 'chauffe');
    }

    if (partie.choix.poche === 1 && !fin) {
      this.pieux(recit);
    }
  },
  galettes(recit) {
    const B = BANC;
    const hauteurSol = recit.monde.habitants.ground(...B);
    recit.scene.G = [['galette1', 1], ['galette', 3], ['galette', 6]].map(([t, nombre], i) => {
      const x = B[0] + (i - 1) * 0.46;
      const z = B[1] + (i - 1) * 0.13;
      const e = recit.chose(t).pose(x, hauteurSol + 0.47, z, i * 2);
      for (let q = 0; q < nombre; q++) {
        recit
          .chose('caillou')
          .pose(x - 0.07 + (q % 3) * 0.07, hauteurSol + 0.465, z + 0.19 + ((q / 3) | 0) * 0.06, q);
      }

      return { e, n: nombre };
    });
    recit.chose('planche').pose(B[0], hauteurSol + 0.44, B[1] + 0.14, -0.27);
    recit.chose('planche').pose(B[0] - 0.06, hauteurSol + 0.44, B[1] - 0.09, -0.27);
    recit.chose('block').pose(B[0] - 1.0, hauteurSol, B[1] - 0.24, 0.2);
    recit.chose('block').pose(B[0] + 1.0, hauteurSol, B[1] + 0.3, 0.1);
  },
  pieux(recit) {
    const hauteurSol = recit.monde.habitants.ground(...POCHE);
    for (let i = 0; i < 12; i++) {
      recit
        .chose('pieuF')
        .pose(
          POCHE[0] - 0.72 + (i % 4) * 0.46 + (i % 3) * 0.04,
          hauteurSol + 0.04 + ((i * 7) % 5) * 0.02,
          POCHE[1] - 0.5 + ((i / 4) | 0) * 0.5,
          i,
          0,
          0,
        );
    }
  },
  etais(recit, nombre) {
    const monde = recit.monde;
    const scene = recit.scene;
    const [x, z] = COIN;
    const hauteurSol = monde.habitants.ground(x, z);
    if (recit.partie.prof < 0.5) {
      return;
    }

    for (const h of HE) {
      for (const s of [-1, 1]) {
        recit.chose('planche').pose(x + s * 1.02, hauteurSol + h, z, PI / 2, PI / 2);
      }
    }

    scene.et = [0, 1].map((i) => {
      const objet = recit.chose('etai');
      if (i < nombre) {
        objet.pose(x, hauteurSol + HE[i], z, 0);
      } else {
        objet.pose(
          13.9 + i * 0.3,
          monde.habitants.ground(13.9, 13.6) + 0.07,
          13.9 - i * 0.2,
          0.5 + i * 0.1,
        );
      }

      return objet;
    });
  },
  pierre(recit) {
    const monde = recit.monde;
    const scene = recit.scene;
    const [x, z] = PIERRE;
    scene.po = recit.chose('portique').pose(x, GND + 0.02, z, PI / 2);
    scene.b = recit.chose('block').pose(x, GND - 1.75, z, 0);
    scene.el = recit.chose('elingue').pose(x, GND - 1.35, z, 0);
    scene.cd = recit.corde(0.016, 12);
    scene.p = [x, GND - 0.33, z];
    scene.cd.tend(scene.p, [x, GND - 1.35 + 0.66, z]);
    scene.c2 = recit
      .corde(0.016, 16)
      .tend([x, GND - 0.24, z + 0.1], [x + 1.45, GND + 1.02, 16.0], 0.05);
    scene.c3 = recit
      .corde(0.016, 10)
      .tend([x + 1.45, GND + 1.02, 16.0], [x + 2.7, GND + 0.9, 17.4], 0.04);
    scene.lit = recit.suit(
      new Tas(monde, {
        rx: 0.5,
        rz: 0.33,
        h: 0.075,
        a: SABLE,
        b: CHAUX,
        carre: 1,
        part: 0.42,
        mele: 0.92,
        seed: 4,
      }),
    );
    scene.lit.pose(x, monde.habitants.ground(x, z), z).haut(0);
    // l'évêque, le chanoine, et ceux qui sont venus voir
    recit.qui('gautier').pose(x - 0.5, 15.75, [x, 12.6]);
    recit.qui('thibaud').pose(x - 1.5, 16.2, [x, 12.6]);
    const V = [x, monde.habitants.ground(x, z) + 1, z];
    recit.foule(
      [
        ['moine', x - 2.0, 15.6, [x, 12]], ['femme', x + 0.35, 15.7, [x, 12]],
        ['manant', x + 0.9, 16.5, [x, 12]], ['enfant', x + 1.0, 15.5, [x, 12]],
        ['macon', x + 2.7, 17.4, [x, 12], 'corde'], ['bourgeois', x - 0.3, 16.9, [x, 12]],
        ['femme', x - 2.2, 16.9, [x, 12]], ['manant', x - 1.2, 17.4, [x, 12]],
      ],
      V,
    );
  },
  scenes: [
    // ── Ce qu'il y a au fond ─────────────────────────────────────────────────
    async (recit) => {
      const partie = recit.partie;
      const joueur = recit.joueur;
      const perrin = recit.personnages.perrin;
      const colin = recit.personnages.colin;
      const scene = recit.scene;
      const fond = partie.choix.fond ?? 2;
      await recit.attend(0.8);
      await recit.dit(
        'colin',
        'Maître ! Perrin vous demande au fond. Il ne veut pas qu’on pose une pierre avant que vous ayez vu.',
      );
      recit.tait();
      colin.accompagne();
      await recit.rejoint('perrin', 'Descendez dans la fosse par la rampe, et trouvez Perrin.');
      await recit.dit(
        'perrin',
        [
          'Voilà le fond, maître. Une toise, comme vous avez dit. Prenez la barre.',
          'Voilà le fond, maître. Deux toises. Prenez la barre.',
          'Voilà le fond, maître. Trois toises, à la corde. Ne me croyez pas sur parole : prenez la barre.',
        ][fond],
      );
      recit.tait();
      const SOL = ['terre', 'argile', 'gravier'][fond];
      await sonde(recit, 15.7, 12.3, SOL, 2, 'Enfoncez la barre au fond de la fosse.', { a: 1.0 });
      const creuse = async (txt) => {
        await recit.ellipse(txt, () => {
          partie.prof = 1;
        });
        recit.val('temps', -1);
      };

      if (fond < 2) {
        await recit.dits(
          fond
            ? ['perrin', 'Elle descend encore. Et regardez : l’eau remonte dans le trou.']
            : ['perrin', 'Elle descend toute seule. C’est la même terre que sous le vieux mur.'],
          [
            'perrin',
            fond
              ? 'L’hiver, cette argile boit. L’été, elle rend. Le mur suivra.'
              : 'Le vieux mur aussi, on l’avait posé vite.',
          ],
        );
        const r = await recit.choix('perrin', 'Rien n’est encore posé. Que fait-on ?', [
          'On creuse encore, jusqu’au gravier',
          fond ? 'On y plante des pieux de chêne' : 'On tasse bien la terre, et on pose',
          'On pose ici, comme prévu',
        ]);
        if (!r) {
          partie.choix.fond = 2;
          recit.val('solide', 2);
          await creuse(
            'On reprend les bêches. ' +
              (fond ? 'Un mois encore' : 'Deux mois encore') +
              ', et l’eau jusqu’aux chevilles. Puis, un matin, le fer se met à chanter.',
          );
          await recit.dit('perrin', 'Vous entendez, maître ? Ça, c’est un fond.');
          recit.tait();
          await sonde(recit, 15.7, 12.3, 'gravier', 1, 'Essayez la barre.', { a: 1.0 });
          await recit.dit(
            'perrin',
            'Du gravier. Maintenant, vous pouvez poser ce que vous voulez dessus.',
          );
        } else if (r === 1 && fond) {
          partie.choix.pieux = 1;
          recit.val('solide', 1);
          await recit.dits(
            ['perrin', 'C’est ce qu’on fait dans les marais. Serrés comme des dents.'],
            [
              'perrin',
              'Sous l’eau, le chêne ne pourrit pas. À l’air, si. Ici, il y a de l’eau. Ça tiendra.',
            ],
          );
          recit.apprend('pieux');
        } else {
          await recit.dit(
            'perrin',
            'Bien, maître. C’est vous qui tenez la règle. Moi, je tiens la bêche.',
          );
        }

        recit.tait();
        return;
      }

      await recit.dits(
        ['perrin', 'Vous entendez ? Il chante. Le mur peut venir.'],
        ['perrin', 'Mais ce n’est pas partout pareil. Suivez-moi.'],
      );
      perrin.va(POCHE[0] - 1.0, 14.3, { a: POCHE, vite: 1 });
      await recit.pres(POCHE[0] - 0.6, 14.6, 2.6, 'Suivez Perrin au fond de la fosse.');
      await recit.dit('perrin', 'Sous ce contrefort. Essayez là.');
      recit.tait();
      await sonde(
        recit,
        POCHE[0],
        POCHE[1] - 0.2,
        'argile',
        2,
        'Enfoncez la barre à cet endroit.',
        {
          a: PI + 0.25,
        },
      );
      await recit.dits(
        ['perrin', 'Une poche d’argile. Et l’eau y monte déjà.'],
        [
          'perrin',
          'On peut creuser encore, dans l’eau. Ou planter des pieux de chêne, bien serrés.',
        ],
        ['perrin', 'Sous l’eau, le chêne ne pourrit pas.'],
      );
      const r = await recit.choix('perrin', 'À vous de dire.', [
        'On creuse, jusqu’au gravier', 'On plante des pieux', 'C’est petit. On passe par-dessus.',
      ]);
      partie.choix.poche = r;
      if (!r) {
        recit.val('temps', -1);
        recit.val('solide', 1);
        await recit.dit(
          'perrin',
          'Dix jours de plus, et les pieds mouillés. Mais on dormira bien.',
        );
      } else if (r === 1) {
        recit.val('solide', 1);
        recit.apprend('pieux');
        await recit.dit('perrin', 'Il me faut douze pieux de ma taille. Je m’en occupe ce soir.');
      } else {
        recit.val('solide', -1);
        await recit.dit('perrin', 'C’est petit, oui. Une dent aussi, c’est petit.');
      }

      recit.tait();
      await recit.attend(0.4);
    },
    // ── Deux besoins : le mortier, et la terre qui glisse ─────────────────────
    {
      avant: 'La nuit suivante, il pleut. Au matin, chacun a trouvé de quoi vous attendre.',
      async joue(recit) {
        const partie = recit.partie;
        const scene = recit.scene;
        const joueur = recit.joueur;
        const monde = recit.monde;
        const aelis = recit.personnages.aelis;
        const perrin = recit.personnages.perrin;
        const liste = [
          {
            k: 'mortier',
            qui: 'aelis',
            nom: 'Parler à Aélis',
            but: 'Allez voir Aélis, à son auge.',
            async fait() {
              const B = BANC;
              const hauteurSol = monde.habitants.ground(...B);
              const G = scene.G;
              await recit.dits(
                [
                  'aelis',
                  'Vous tombez bien. J’ai fait trois galettes de mortier, il y a une lune. Venez les essayer.',
                ],
                [
                  'aelis',
                  'Les cailloux disent le sable : tant de seaux, pour un seul seau de chaux. Appuyez dessus, vous verrez.',
                  { montre: [B[0], hauteurSol + 0.47, B[1]] },
                ],
              );
              recit.tait();
              const DIT = {
                1: 'Trop de chaux. Elle a fendu en séchant.',
                3: 'Celle-là, on bâtirait dessus.',
                6: 'Trop de sable. Elle s’en va en poudre.',
              };
              let morceau = G.slice();
              while (morceau.length) {
                const q = await recit.un(
                  morceau.map((x, i) => ({
                    ou: [x.e.x, x.e.y + 0.05, x.e.z],
                    nom: 'Appuyer dessus',
                    cle: i,
                    r: 1.5,
                  })),
                  'Essayez les trois galettes.',
                  morceau.length === 3
                    ? [B[0], hauteurSol + 0.6, B[1]]
                    : [morceau[0].e.x, hauteurSol + 0.62, morceau[0].e.z],
                );
                const x = morceau.splice(q, 1)[0];
                recit.but(null);
                joueur.fige(
                  [x.e.x + 0.1, hauteurSol + 1.36, x.e.z + 0.66],
                  [x.e.x, x.e.y - 0.02, x.e.z + 0.06],
                  0.5,
                );
                await recit.attend(0.35);
                touche(
                  recit,
                  x.e.x + 0.02,
                  x.e.y + 0.1,
                  x.e.z + 0.05,
                  [-0.1, -1],
                  0.9,
                  [-1, 0, 0],
                ).catch(() => {});
                await recit.attend(1.0);
                if (x.n === 6) {
                  const e = x.e;
                  recit.jeu.son('sable');
                  recit.chose('galettes').pose(e.x, e.y, e.z, 1);
                  e.montre(false);
                  monde.fx.puff(e.x, e.y + 0.05, e.z, 0.3, [0.8, 0.77, 0.69], [0, 0.1, 0], 0.8);
                } else {
                  recit.jeu.son(x.n === 1 ? 'craque' : 'creux');
                }

                await recit.attend(1.3);
                joueur.defige(x.e.x, B[1] + 1.25);
                await recit.dit('aelis', DIT[x.n]);
                recit.tait();
              }

              recit.apprend('mortier');
              await recit.dit('aelis', 'À vous. Faites-moi une bonne gâchée, l’auge est vide.');
              recit.tait();
              aelis.va(AUGE[0], AUGE[1] - 2.4, { a: AUGE });
              const SB = [scene.S[0], GND + 0.42, scene.S[1]];
              const CB = [scene.C[0], GND + 0.34, scene.C[1]];
              const T = [AUGE[0], GND + 0.18, AUGE[1]];
              for (;;) {
                await recit.agit(
                  [AUGE[0], GND + 0.6, AUGE[1]],
                  'Faire une gâchée',
                  'Allez à l’auge d’Aélis.',
                  { r: 1.9 },
                );
                let compte = 0;
                let compte2 = 0;
                const point = devant(
                  recit,
                  AUGE[0] - sin(VUE) * 0.34,
                  GND + 0.3,
                  AUGE[1] - cos(VUE) * 0.34,
                  1.78,
                  { a: VUE, h: 1.62 },
                );
                const MOTS = [
                  '', 'Un.', 'Et de deux.', 'Trois.', 'Quatre.', 'Cinq.', 'Six.', 'Sept.', 'Huit.',
                ];
                scene.pate.mele(0, 0, 0.95);
                for (;;) {
                  const r = await recit.parmi(
                    [
                      { nom: 'Sable', cle: 's' },
                      { nom: 'Chaux', cle: 'c' },
                      { nom: 'Gâcher', cle: 'g', non: !(compte && compte2) },
                    ],
                    'Combien de seaux de sable, combien de chaux ?',
                  );
                  if (r === 'g') {
                    break;
                  }

                  if (compte + compte2 >= 8) {
                    recit.crie('aelis', 'L’auge est pleine, maître !', 2);
                    continue;
                  }

                  const v0 = compte + compte2;
                  if (r === 's') {
                    compte++;
                  } else {
                    compte2++;
                  }

                  await verse(
                    recit,
                    r === 's' ? 'seauSable' : 'seauChaux',
                    r === 's' ? SB : CB,
                    T,
                    point,
                    r === 's' ? [0.42, 0.34, 0.22] : [0.84, 0.81, 0.74],
                    (x) => {
                      scene.pate
                        .haut(lerp(v0, compte + compte2, x) / 7 + 0.16)
                        .mele(clamp((compte2 / (compte + compte2)) * 1.0), 0);
                    },
                  );
                  const n = r === 's' ? compte : compte2;
                  recit.crie(
                    'aelis',
                    (n < 9 ? MOTS[n] : 'Encore ?') +
                      (n === 1 ? (r === 's' ? ' Du sable.' : ' De la chaux.') : ''),
                    1.4,
                  );
                }

                await gache(
                  recit,
                  AUGE[0],
                  GND + 0.06,
                  AUGE[1],
                  point,
                  4,
                  'Mêlez bien le tout.',
                  (v) => scene.pate.mele(compte2 / (compte + compte2), v, 0.95 - 0.35 * v),
                );
                const r = compte / compte2;
                joueur.defige(point.x, point.z);
                if (r >= 2.5 && r <= 3.5) {
                  recit.val('solide', 1);
                  partie.choix.mortier = 'bon';
                  await recit.dits(
                    ['aelis', 'Il tient à la truelle, il ne coule pas. C’est du bon.'],
                    ['aelis', 'J’en ferai cent auges pareilles. Vous pouvez dormir.'],
                  );
                  break;
                }

                const e = await recit.choix(
                  'aelis',
                  r < 2.5
                    ? 'Il est gras. Il fendra en séchant, comme l’autre.'
                    : 'Il est maigre. Il ira en poudre, comme l’autre.',
                  ['On recommence', 'On fera avec'],
                );
                if (e) {
                  recit.val('solide', -1);
                  partie.choix.mortier = r < 2.5 ? 'gras' : 'maigre';
                  await recit.dit('aelis', 'Bien. Je note que c’est vous qui l’avez dit.');
                  break;
                }

                await recit.anime(0.5, (v) => {
                  scene.pate.haut(((compte + compte2) / 7) * (1 - v));
                });
              }

              aelis.accompagne(false);
              aelis.fait('gache', 'HOE');
            },
          },
          {
            k: 'etai',
            qui: 'perrin',
            nom: 'Parler à Perrin',
            appel: 'Maître ! Par ici ! La terre bouge !',
            but: 'Descendez voir Perrin, au fond de la fosse.',
            si: () => partie.prof > 0.5,
            async fait() {
              const [x, z] = COIN;
              const hauteurSol = monde.habitants.ground(x, z);
              const P = [x + 0.8, GND - 1.2, z + 0.4];
              const eb = () => {
                recit.jeu.son('sable');
                for (let i = 0; i < 4; i++) {
                  monde.fx.puff(
                    P[0] + (random() - 0.5) * 0.8,
                    P[1] - i * 0.4,
                    P[2] + (random() - 0.5),
                    0.5,
                    [0.36, 0.27, 0.17],
                    [0, -0.8, 0],
                    1.3,
                  );
                }
              };

              perrin.vise = P;
              joueur.regarde(...P, 2, 3);
              eb();
              await recit.attend(1.1);
              await recit.dits(
                [
                  'perrin',
                  'Écoutez. La pluie de cette nuit est entrée dans le bord. Ça s’émiette.',
                  { vise: P },
                ],
                [
                  'perrin',
                  'Il me faut deux étais en travers, avant qu’elle ne vienne d’un coup. Ils sont là-bas, au pied de la rampe.',
                ],
              );
              recit.tait();
              perrin.vise = null;
              perrin.va(x - 1.6, 13.4, { a: COIN });
              for (let i = 0; i < 2; i++) {
                const e = scene.et[i];
                const h = hauteurSol + HE[i];
                await recit.prend(
                  e,
                  'Prendre l’étai',
                  i ? 'Prenez le deuxième étai.' : 'Prenez un étai au pied de la rampe.',
                );
                if (!i) {
                  recit.crie('perrin', 'Dépêchez-vous, maître. Sans courir.', 2.5);
                }

                await recit.agit(
                  [x, h, z - 0.5],
                  'Caler l’étai',
                  'Portez l’étai à Perrin, entre les planches.',
                  { ic: 'pose', r: 2.0 },
                );
                recit.lache();
                let t = 0.16;
                e.pose(x, h + 0.1, z, 0, 0, t);
                recit.jeu.son('choc');
                await coups(
                  recit,
                  [x + 0.62, h + 0.2, z],
                  3,
                  'Frappez-le jusqu’à ce qu’il soit droit.',
                  {
                    a: PI + 0.1,
                    d: 1.0,
                    h: OEILS[i],
                    fn: () => {
                      t = Math.max(0, t - 0.0534);
                      e.pose(x, h + t * 0.62, z, 0, 0, t);
                      if (t > 0.02) {
                        monde.fx.puff(x + 1, h, z, 0.3, [0.36, 0.27, 0.17], [0, -0.3, 0], 0.8);
                      }
                    },
                  },
                );
                e.pose(x, h, z, 0);
              }

              await recit.attend(0.4);
              await recit.dits(
                ['perrin', 'Écoutez.'],
                ['perrin', 'Elle ne dit plus rien. C’est tout ce qu’on lui demande.'],
              );
              recit.val('coeur', 1);
            },
          },
        ];
        await recit.besoins('2', liste, {
          txt: 'Aélis et Perrin ont besoin de vous.',
          combien: liste.filter((element) => !element.si || element.si()).length,
        });
        await recit.attend(0.5);
      },
    },
    // ── La première pierre ───────────────────────────────────────────────────
    {
      avant:
        'Avant la Saint-Michel, tout est prêt. On a jeté une poutre en travers de la fosse, et une belle pierre y est pendue.',
      async joue(recit) {
        const partie = recit.partie;
        const scene = recit.scene;
        const joueur = recit.joueur;
        const monde = recit.monde;
        const [x, z] = PIERRE;
        const gautier = recit.personnages.gautier;
        const oudart = recit.personnages.oudart;
        const hauteurSol = monde.habitants.ground(x, z);
        await recit.attend(0.9);
        await recit.dits(
          [
            'oudart',
            'L’évêque est au bord de la fosse, avec du monde. Tous veulent voir la première pierre.',
          ],
          ['oudart', 'Ils la verront. Mais c’est vous qui la posez.'],
        );
        recit.tait();
        oudart.accompagne();
        await recit.pres(x - 0.7, 11.9, 2.2, 'Descendez jusqu’à la pierre qui pend.');
        oudart.pose(x - 1.5, 12.4, [x, z]);
        const E = [x + 0.1, hauteurSol + 1.6, z - 1.28];
        joueur.fige(E, [x - 0.5, GND + 1.45, 15.75], 1.4);
        await recit.attend(1.5);
        await recit.dits([
          'gautier',
          'Maître ! Avant que la terre se referme, on glisse toujours quelque chose sous la première pierre.',
          { loin: 1 },
        ]);
        const r = await recit.choix('gautier', 'Que mettrez-vous ?', [
          'Une pièce neuve', 'Le nom de tous ceux qui travaillent ici', 'Rien. La pierre suffit.',
        ]);
        partie.choix.sous = r;
        if (r === 1) {
          recit.val('coeur', 2);
        }

        await recit.dit(
          'gautier',
          [
            'Avec la tête du roi. Il en sera flatté.',
            'Même les porteurs ? Même les enfants ? Bien. Qu’on les écrive.',
            'Voilà un homme simple. Allons.',
          ][r],
          { loin: 1 },
        );
        if (r === 1) {
          await recit.dit(
            'colin',
            'Je ne sais pas écrire mon nom, maître. J’ai fait une croix. Mais une belle.',
          );
        }

        recit.tait();
        joueur.fige(E, [x, hauteurSol + 0.1, z], 1.0);
        await recit.attend(0.9);
        let q = await etale(recit, scene.lit, 3, 'Étalez un lit de mortier.', {
          a: PI + 0.06,
          garde: 1,
        });
        joueur.fige(E, [x, hauteurSol + 1.6, z + 0.3], 0.9);
        await recit.attend(0.6);
        await descendre(
          recit,
          scene.b,
          scene.el,
          scene.cd,
          scene.p,
          hauteurSol + 0.055,
          tenir() + ' pour faire signe de descendre.',
          {},
        );
        scene.lit.haut(0.8, 1.04);
        recit.jette(scene.el);
        scene.cd.montre(false);
        await niveler(recit, scene.b, { e: 0.115, a: PI + 0.06, garde: 1, h: 1.5, d: 1.3 });
        recit.val('solide', 1);
        joueur.fige(E, [x - 0.4, GND + 1.35, 15.75], 1.5);
        gautier.geste = 'benit';
        gautier.prend();
        await recit.attend(1.2);
        recit.jeu.son('chant');
        await recit.attend(3.4);
        await recit.dit('gautier', 'Que cette maison tienne plus longtemps que nous.', { loin: 1 });
        recit.tait();
        await recit.attend(2.2);
      },
    },
    // ── Au coin du feu ───────────────────────────────────────────────────────
    {
      travail: 'fondations',
      avant:
        'À la Toussaint, la fosse est pleine. Un lit de pierres, un lit de mortier, et encore un lit de pierres. Puis vient le premier gel.',
      async joue(recit) {
        const sauvegarde = recit.sauvegarde;
        const oudart = recit.personnages.oudart;
        await recit.rejoint('oudart', 'Rejoignez les autres près du feu.');
        await recit.dits(
          [
            'oudart',
            'Le chœur a ses racines. Elles sont couvertes de paille, et on n’y touche plus.',
          ],
          [
            'oudart',
            'Le gel fait éclater le mortier frais. De la Toussaint aux Rameaux, un maçon se repose ou il gâche son ouvrage.',
          ],
        );
        recit.apprend('gel');
        await recit.dit('aelis', 'Moi, je dis qu’on se repose.', { humeur: 0.7 });
        recit.tait();
        for (let n = 0; ; n++) {
          const r = await recit.choix(
            'oudart',
            n
              ? 'Alors, je les fais venir ?'
              : 'Au printemps, on montera les murs. Il nous faudra des tailleurs de pierre et un forgeron. Je les fais venir ?',
            ['Faites-les venir', 'Pas encore'],
          );
          if (!r) {
            break;
          }

          await recit.dit('oudart', 'Chauffez-vous. Le gel ne presse personne.');
          recit.tait();
          await recit.rejoint('oudart', 'Parlez à Oudart quand vous serez prêt.');
        }

        await recit.dit(
          'oudart',
          'J’en connais un, Renaud. Il parle peu, mais ses pierres parlent pour lui.',
        );
        recit.tait();
        await recit.attend(0.6);
      },
    },
  ],
};
const HE = [0.85, 1.5];
const OEILS = [1.5, 1.75];
