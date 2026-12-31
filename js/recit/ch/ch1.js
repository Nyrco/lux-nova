import { Trace, Fente, Rampe } from '../objets.js';
import { enfonce, sonde, touche, marcher } from '../gestes.js';
import { Chandelles, allume } from '../dedicace.js';
import { GND } from '../../world/terrain.js';
import { clamp } from '../../core/util.js';
const { PI, sin, cos, hypot, atan2, abs, tan, asin } = Math;
// Chapitre premier. Une aube, un pré, deux pieux et une corde. On apprend à marcher, à parler, à
// regarder,
// et deux choses à savoir. Puis on bâtit un premier bout, petit mais entier, la chapelle de la
// pointe, et vient la première vraie décision : jusqu'où creuser.
const X = 31.25;
const rayon = 12.5;
const FX = -17;
const FZ = 10.15;
const rond = (rayon2, n = 48) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const angle = PI / 2 - (i / n) * PI;
    return [X + cos(angle) * rayon2, sin(angle) * rayon2];
  });
const CRAQUE = [
  [
    [0.1, 2.02, 0.034], [0.12, 1.62, 0.04], [0.36, 1.56, 0.03], [0.34, 1.16, 0.042],
    [0.12, 1.1, 0.03], [0.1, 0.7, 0.044], [0.4, 0.64, 0.032], [0.42, 0.24, 0.046],
    [0.18, 0.18, 0.034], [0.2, -0.26, 0.048], [0.46, -0.32, 0.036], [0.44, -0.92, 0.05],
  ],
  [[-0.06, 4.62, 0.03], [0.02, 4.86, 0.04], [0.16, 4.92, 0.034], [0.14, 5.2, 0.05]],
];

/** Heure où le soleil se lève droit à l'est, et longueur de l'ombre d'une perche. */
function orient(monde, h) {
  const sky = monde.rendu.sky;
  const hour = sky.hour;
  const j = sky.day;
  let a = 5.6;
  let b = 7.4;
  for (let i = 0; i < 24; i++) {
    const m = (a + b) / 2;
    sky.setTime(m, 92);
    if (sky.sunDir.z < 0) {
      a = m;
    } else {
      b = m;
    }
  }

  const alt = asin(sky.sunDir.y);
  sky.setTime(hour ?? a, j ?? 92);
  return { h: a, L: h / tan(alt) };
}

export default {
  titre: { rang: 'Chapitre premier', nom: 'Le cordeau', image: 'cordeau' },
  texte:
    'L’an 1163, au printemps, on vous confie une cathédrale. Vous n’avez encore qu’un pré, une vieille église fendue et trois personnes pour vous suivre.',
  ouvrages: ['ch-fond'],
  /**
   * L'introduction va jusqu'au premier coup de bêche. Qui la passe a déjà vu le mur et le puits, et
   * descend au gravier, comme ils le conseillent.
   */
  intro(s) {
    s.sc = 4;
    s.flags.passe = 1;
    for (const k of ['mur', 'puits']) {
      s.faits['1' + k] = 1;
    }

    for (const k of ['mur', 'gravier']) {
      if (!s.su.includes(k)) {
        s.su.push(k);
      }
    }
  },
  pose(recit, i) {
    if (i > 3) {
      return this.finie(recit);
    }

    const monde = recit.monde;
    const sauvegarde = recit.sauvegarde;
    const scene = (recit.scene = {});
    monde.jourFixe = 92;
    scene.o = orient(monde, 2.6);
    sauvegarde.date(1163, 0.3);
    sauvegarde.atelier('puits');
    recit.meteo({ cover: 0.2, pluie: 0, vent: 0.7 });
    recit.heure(i < 1 ? scene.o.h : i < 2 ? 6.8 : 7.7, true);
    recit.vitesseHeure = i < 1 ? 0.0006 : 0.0035;
    scene.A = recit.chose('jalon').pose(X, GND, 0);
    scene.B = recit.chose('pieu');
    scene.ab = recit.corde(0.012, 30);
    scene.mou = 0.5;
    scene.T = recit.suit(new Trace(monde, [rond(rayon)]));
    scene.T2 = recit.suit(
      new Trace(monde, [
        [[X, rayon], [6.25, rayon]], [[X, -rayon], [6.25, -rayon]], rond(6.25),
        [[X, 6.25], [6.25, 6.25]], [[X, -6.25], [6.25, -6.25]],
      ]),
    );
    recit.suit(new Fente(monde, CRAQUE, [FX, 0, FZ], [1, 0], [0, 1]));
    scene.bout = () => [scene.B.x, scene.B.y + 0.6, scene.B.z];
    recit.chaque(() => {
      const b = scene.B.tenu
        ? [
          scene.B.m.matrixWorld.elements[12] + 0.6 * scene.B.m.matrixWorld.elements[4],
          scene.B.m.matrixWorld.elements[13] + 0.6 * scene.B.m.matrixWorld.elements[5],
          scene.B.m.matrixWorld.elements[14] + 0.6 * scene.B.m.matrixWorld.elements[6],
        ]
        : scene.bout();
      scene.ab.tend(
        [X, GND + 0.66, 0],
        b,
        scene.B.tenu ? clamp(1.5 - hypot(b[0] - X, b[2]) * 0.05, 0.12, 1.4) : scene.mou,
        (x, z) => GND,
      );
    });
    const o = recit.qui('oudart');
    const c = recit.qui('colin');
    const p = recit.qui('perrin');
    p.pose(-18.6, 31.4, [-20.5, 30]);
    if (i < 1) {
      scene.B.pose(X - 1.5, GND + 0.05, 1.5, 1.1, PI / 2 - 0.04);
      o.pose(X + 1.1, 1.5, [0, 12]);
      c.pose(4.4, 11.4, [0, 14]);
      recit.joueur.pose(0, 14.5, [X, 1]);
    } else {
      scene.mou = 0.02;
      scene.B.pose(X - scene.o.L, GND + 0.01, 0);
      o.pose(X - 1.1, 1.6, [0, 10]);
      c.pose(X - 3.4, 3.0, [0, 10]);
      recit.joueur.pose(X - 6, 6, [X, 1]);
    }

    if (i > 1) {
      scene.T.jusqua(99);
      scene.T2.jusqua(999);
    }

    if (i > 2) {
      o.pose(40.6, 3.4, [30, 12]);
      c.pose(27.4, 14.6, [30, 24]);
      recit.joueur.pose(26, 18, [42, 2]);
    }
  },
  /** La chapelle, un soir de juin. */
  finie(recit) {
    const monde = recit.monde;
    const sauvegarde = recit.sauvegarde;
    const partie = recit.partie;
    recit.scene = {};
    sauvegarde.date(1163, 0.48);
    sauvegarde.atelier('puits');
    partie.bel = 1;
    partie.cour = 0.08;
    sauvegarde.gens({ manoeuvres: 0 });
    sauvegarde.ouvrage('ch-fond', 0, { d: 0 });
    sauvegarde.ouvrage('cx-fond', 1, { d: 1 });
    sauvegarde.ouvrage('cx-murs', 1, { eq: 0 });
    sauvegarde.ouvrage('cx-sol', 1, { eq: 0 });
    partie.flags.pointe = 0;
    recit.meteo({ cover: 0.22, pluie: 0, vent: 0.4 });
    recit.heure(18.6, true);
    recit.vitesseHeure = 0.0012;
    recit.pret();
    recit
      .suit(
        new Trace(monde, [rond(rayon), [[X, rayon], [6.25, rayon]], [[X, -rayon], [6.25, -rayon]]]),
      )
      .jusqua(999);
    recit.suit(new Rampe(monde, { x0: 39.6, x1: 42.55, z0: -1.1, z1: 1.1 }));
    recit.joueur.pose(34.6, 4.2, [44, 0]);
    recit.qui('oudart').pose(37.4, 2.5, [34.6, 4.2]);
    recit.qui('colin').pose(37.0, 4.6, [34.6, 4.2]);
    recit.qui('perrin').pose(38.6, -3.4, [43, 0]);
  },
  scenes: [
    // ── L'axe ────────────────────────────────────────────────────────────────
    async (recit) => {
      const scene = recit.scene;
      const monde = recit.monde;
      const joueur = recit.joueur;
      const colin = recit.personnages.colin;
      const oudart = recit.personnages.oudart;
      const L = scene.o.L;
      await recit.attend(1.1);
      await recit.dits(
        ['colin', 'Maître ! Vous êtes réveillé !'],
        [
          'colin',
          'Oudart vous attend, là-bas, près du pieu. Il dit que le soleil ne patiente pas, lui.',
        ],
      );
      colin.accompagne();
      marcher(recit);
      await recit.rejoint('oudart', 'Rejoignez Oudart, près du pieu.');
      recit.ui.aides.regard = 9;
      await recit.dit('oudart', 'Vous voilà. Regardez l’ombre du pieu.', {
        vise: [X - 9, GND, 0],
        montre: [X - 13, GND, 0],
      });
      await recit.dit(
        'oudart',
        'Son ombre nous donne la ligne du chœur. C’est ainsi qu’on tourne une église vers le jour.',
      );
      await recit.dit(
        'oudart',
        'Prenez l’autre pieu, je tiens la corde. Allez tout au bout de l’ombre, et plantez-le dans le même trait.',
      );
      recit.tait();
      await recit.prend(scene.B, 'Prendre le pieu', 'Prenez le pieu couché dans l’herbe.');
      const place = () => [
        joueur.x - sin(joueur.cap) * 0.85, GND + 0.5, joueur.z - cos(joueur.cap) * 0.85,
      ];
      let rate = 0;
      oudart.vise = [X - 20, GND, 0];
      colin.accompagne();
      for (;;) {
        await recit.un(
          [
            {
              ou: place,
              nom: 'Planter le pieu ici',
              ic: 'pose',
              r: 3,
              cle: 1,
              si: () => hypot(joueur.x - X, joueur.z) > 9 && joueur.x < X - 5,
            },
          ],
          'Suivez l’ombre jusqu’au bout, puis plantez le pieu.',
        );
        const [x, , z] = place();
        const distance = hypot(x - X, z);
        const e = z;
        if (distance < L - 6) {
          recit.crie('oudart', 'Plus loin ! Au bout de l’ombre !');
          continue;
        }

        if (distance > L + 7) {
          recit.crie('oudart', 'Trop loin ! Revenez au bout de l’ombre !');
          continue;
        }

        if (abs(e) > 1.0 + rate * 0.25) {
          rate++;
          recit.crie(
            'oudart',
            e > 0
              ? 'La corde quitte l’ombre. Un pas à droite !'
              : 'La corde quitte l’ombre. Un pas à gauche !',
          );
          continue;
        }

        scene.px = x;
        scene.pz = z;
        break;
      }

      recit.lache();
      scene.B.pose(scene.px, GND + 0.36, scene.pz);
      recit.jeu.son('pose');
      oudart.vise = null;
      await enfonce(recit, scene.B, 3, 'Frappez trois fois.', { y0: 1.13, pas: 0.115 });
      const z0 = scene.pz;
      recit.jeu.son('tendue');
      await recit.anime(0.5, (v) => {
        scene.mou = 0.5 - 0.48 * v;
        scene.B.pose(scene.px, scene.B.y, z0 * (1 - v));
      });
      scene.mou = 0.02;
      recit.crie('oudart', 'C’est dans le trait ! Revenez, on va tracer le chevet.', 5);
      oudart.pose(X - 1.1, 1.6, [0, 4]);
      await recit.attend(1.4);
    },
    // ── Le rond du chevet ────────────────────────────────────────────────────
    async (recit) => {
      const scene = recit.scene;
      const joueur = recit.joueur;
      const oudart = recit.personnages.oudart;
      const colin = recit.personnages.colin;
      recit.vitesseHeure = 0.0035;
      colin.accompagne();
      await recit.rejoint('oudart', 'Retournez près d’Oudart.');
      await recit.dit(
        'oudart',
        'Deux deniers pour ce pieu. Le chapitre paie chaque geste, maître. Même les vôtres.',
      );
      await recit.dit('oudart', 'La ligne du chœur est au sol. Tout le reste partira d’elle.');
      await recit.dit(
        'oudart',
        'Maintenant, le rond. Tant que la corde est tendue, vous ne pouvez pas vous tromper.',
      );
      recit.tait();
      const sac = recit.chose('sac').pose(X + 1.0, GND, 1.3, 0.4);
      const cd = recit.corde(0.011, 22);
      let fil = recit.chaque(() => {
        cd.tend(
          [X, GND + 0.5, 0],
          sac.tenu
            ? [joueur.x + (X - joueur.x) * 0.03, GND + 0.95, joueur.z - joueur.z * 0.03]
            : [sac.x, GND + 0.1, sac.z],
          sac.tenu ? clamp((rayon - hypot(joueur.x - X, joueur.z)) * 0.16, 0.01, 1.2) : 0.3,
          () => GND,
        );
      });
      await recit.prend(sac, 'Prendre la chaux', 'Prenez le sac de chaux.');
      oudart.tourne([X + 8, 8]);
      let sens = 0;
      let p = 0;
      let bruit = 0;
      const pt = (s) => {
        const angle = (PI / 2 - s) * (sens || 1);
        return [X + cos(angle) * rayon, GND + 0.9, sin(angle) * rayon];
      };

      const tour = recit.chaque(() => {
        const dx = joueur.x - X;
        const dz = joueur.z;
        const distance = hypot(dx, dz);
        if (distance > rayon) {
          joueur.x = X + (dx / distance) * rayon;
          joueur.z = (dz / distance) * rayon;
        }

        if (distance < rayon - 1.3) {
          return;
        }

        const angle = atan2(dz, dx);
        if (!sens) {
          if (abs(abs(angle) - PI / 2) < 0.5) {
            sens = angle > 0 ? 1 : -1;
            scene.T.sens?.(sens);
          } else {
            return;
          }
        }

        const s = PI / 2 - angle * sens;
        if (s > p && s < p + 0.42) {
          p = Math.min(PI, s);
          scene.T.jusqua(p * rayon);
          if (p * rayon - bruit > 1.1) {
            bruit = p * rayon;
            recit.jeu.son('sable');
          }
        }
      });
      recit.but(
        'Allez au bout de la corde, puis tournez autour du pieu en la gardant tendue.',
        () => (sens ? pt(Math.min(PI, p + 0.3)) : [X, GND + 0.9, joueur.z >= 0 ? rayon : -rayon]),
      );
      await recit.quand(() => p > PI - 0.1);
      tour();
      scene.T.jusqua(99);
      recit.but(null);
      recit.jette(sac);
      fil();
      recit.jette(cd);
      await recit.dit('oudart', 'Un beau rond, sans reprise. Colin, tire-nous les droites !', {
        loin: 1,
      });
      recit.tait();
      colin.va(9, 11.4, { vite: 2 });
      await recit.anime(4.2, (v) => {
        scene.T2.jusqua(v * scene.T2.long);
      });
      recit.jeu.son('fini');
      await recit.attend(0.6);
    },
    // ── Ce que le sol raconte ────────────────────────────────────────────────
    async (recit) => {
      const scene = recit.scene;
      const joueur = recit.joueur;
      const oudart = recit.personnages.oudart;
      const colin = recit.personnages.colin;
      const perrin = recit.personnages.perrin;
      oudart.va(X - 6, 14.8, { a: [X - 6, 22] });
      await recit.rejoint('oudart', 'Parlez à Oudart.');
      await recit.dit('oudart', 'Voilà votre chœur, maître. De la chaux sur de l’herbe.', {
        montre: [X - 8, GND, 4],
      });
      await recit.dits(
        ['oudart', 'Avant d’ouvrir la terre, il faut savoir ce qu’il y a dessous.'],
        [
          'oudart',
          'La vieille église en sait quelque chose. Et Perrin aussi : il a creusé le puits.',
        ],
      );
      recit.tait();
      colin.va(FX + 1.9, FZ + 1.5, { vite: 2, a: [FX, FZ] });
      perrin.pose(-18.6, 31.4, [-14, 26]);
      const rl = recit.chose('corde').pose(-7.5, GND + 0.02, 24.5, 0.3);
      const pq = recit.chose('pieu').pose(-7.5, GND + 0.02, 24.9);
      await recit.besoins(
        '1',
        [
          {
            k: 'mur',
            qui: 'colin',
            nom: 'Parler à Colin',
            but: 'Rejoignez Colin au pied du vieux mur.',
            async fait() {
              await recit.dits(['colin', 'Regardez, maître. On y passe la main !']);
              const E = [FX + 0.7, GND + 1.62, FZ + 1.25];
              joueur.fige(E, [FX + 0.22, 0.72, FZ], 1.3);
              await recit.toc('Toucher la fente', 'main');
              await touche(recit, FX + 0.2, 0.74, FZ + 0.02, [0, 1], 1.5);
              await recit.dit(
                'colin',
                'Oudart a laissé sa barre au pied du mur. Essayez, vous allez voir.',
              );
              recit.tait();
              await sonde(
                recit,
                FX + 1.05,
                FZ + 0.55,
                'terre',
                2,
                'Enfoncez la barre dans la terre.',
                {
                  a: 0.25,
                },
              );
              await recit.dits(
                [
                  'colin',
                  'Elle entre toute seule ! C’est de la terre brune. L’hiver elle gonfle, au printemps elle redescend.',
                ],
                ['colin', 'Et le mur descend avec elle.'],
              );
              recit.apprend('mur');
              colin.accompagne();
            },
          },
          {
            k: 'puits',
            qui: 'perrin',
            nom: 'Parler à Perrin',
            but: 'Allez voir Perrin, au puits.',
            async fait() {
              await recit.dits(
                [
                  'perrin',
                  'Attention au bord, maître. Je vous ferais bien entendre le fond, mais ma corde est à bout.',
                ],
                [
                  'perrin',
                  'J’en ai laissé une neuve à ce piquet, dans l’herbe. Vous me l’apportez ?',
                ],
              );
              await recit.prend(rl, 'Prendre la corde', 'Apportez à Perrin la corde neuve.');
              await recit.rejoint('perrin', 'Rapportez la corde à Perrin.', 'Donner la corde');
              recit.jette(rl);
              recit.jeu.son('pose');
              await recit.dit('perrin', 'Merci. Je descends la barre. Écoutez bien.');
              recit.tait();
              perrin.tourne([-20.5, 30]);
              joueur.regarde(-20.5, GND + 0.3, 30, 2.4, 3);
              perrin.fait('corde');
              await recit.attend(0.7);
              recit.jeu.son('fond');
              await recit.attend(1.9);
              perrin.fait('repos');
              perrin.tourne([joueur.x, joueur.z]);
              await recit.dits(
                [
                  'perrin',
                  'Ça, c’est du gravier. À trois toises, dur comme du pain de carême. Le fer y chante.',
                ],
                [
                  'perrin',
                  'Au-dessus, il y a l’argile. Elle colle, elle boit, elle glisse. Je n’y poserais pas une niche.',
                ],
              );
              recit.apprend('gravier');
            },
          },
        ],
        { txt: 'Allez voir Colin au vieux mur, et Perrin au puits.' },
      );
      recit.jette(pq);
      oudart.pose(12.6, 15.6, [joueur.x, joueur.z]);
    },
    // ── Par où commencer ─────────────────────────────────────────────────────
    async (recit) => {
      const colin = recit.personnages.colin;
      colin.accompagne();
      await recit.rejoint('oudart', 'Retrouvez Oudart au bout du tracé.');
      await recit.dits(
        ['oudart', 'On ne bâtit pas une cathédrale d’un coup, maître. On commence par un bout.'],
        [
          'oudart',
          'Celui-ci : la chapelle de la pointe. Petite, mais entière : un toit, un autel, une porte.',
          { montre: [45, GND, 0] },
        ],
        ['oudart', 'Plus tard, le chœur viendra s’y accrocher. Rien ne sera perdu.'],
      );
      for (let n = 0; ; n++) {
        const r = await recit.choix(
          'oudart',
          n
            ? 'Alors, maître ? On ouvre la terre ?'
            : 'Le trait est au sol. On peut ouvrir la terre, si vous êtes prêt.',
          ['Commençons par la chapelle', 'Pas encore'],
        );
        if (!r) {
          break;
        }

        await recit.dits([
          'oudart', 'Prenez votre temps. La terre, elle, ne bougera pas. Enfin, presque pas.',
        ]);
        await recit.attend(2);
        await recit.rejoint('oudart', 'Revenez voir Oudart quand vous serez prêt.');
      }

      recit.ui.passer(null);
      await recit.dits(['oudart', 'À vous le premier coup de bêche. C’est l’usage.']);
      await recit.attend(0.5);
    },
    // ── La chapelle, et la vraie question ────────────────────────────────────
    {
      travail: ['fosse', 'socle', 'pointe'],
      ouvrages: ['cx-fond', 'cx-murs', 'cx-sol'],
      avant:
        'On démonte les planches la veille de la Saint-Jean. Une porte, un autel, des fenêtres sans verre. C’est petit. C’est entier.',
      async joue(recit) {
        const sauvegarde = recit.sauvegarde;
        const joueur = recit.joueur;
        const oudart = recit.personnages.oudart;
        const colin = recit.personnages.colin;
        const chandelles = new Chandelles(recit);
        const l = chandelles.sol('autel', 45.05, 0, { y: 1.16, k: 0, f: 1.3 });
        l.n = [-1, 0];
        let r = 2;
        await recit.attend(1);
        await recit.dits(
          [
            'oudart',
            'Votre premier morceau de cathédrale, maître. Il manque juste le reste.',
            { montre: [44, 3.4, 0] },
          ],
          ['colin', 'J’ai gardé la première chandelle pour vous. Je n’ai presque pas joué avec.'],
        );
        recit.tait();
        chandelles.porte(true);
        await recit.agit([42.7, 1.1, 0.1], 'Ouvrir la porte', 'Ouvrez la porte de la chapelle.', {
          r: 2.2,
        });
        recit.but(null);
        recit.jeu.son('grince');
        await recit.anime(1.5, (v) => {
          recit.partie.flags.pointe = 1.45 * v;
        });
        recit.garde();
        await recit.agit(
          [45.05, 1.25, 0],
          'Allumer la chandelle',
          'Allumez la chandelle de l’autel.',
          {
            r: 1.6,
          },
        );
        recit.but(null);
        await allume(recit, chandelles, l);
        chandelles.porte(false);
        chandelles.autel = 1;
        recit.jeu.son('fini');
        joueur.regarde(45.2, 1.5, 0, 2, 2.4);
        await recit.attend(1.8);
        oudart.pose(41.2, 0.9, [44, 0]);
        colin.pose(41.0, -0.9, [44, 0]);
        await recit.rejoint('oudart', 'Oudart vous attend à la porte.');
        await recit.dits(
          ['oudart', 'Le chapitre a vu la chapelle. Il paiera le chœur.'],
          [
            'oudart',
            'Pour ce trou-là, j’aurai trente paires de bras. Mais il me faut une réponse.',
          ],
        );
        for (let n = 0; ; n++) {
          r = await recit.choix(
            'oudart',
            n ? 'Alors, jusqu’où descend-on ?' : 'Autour du chœur, jusqu’où descend-on ?',
            [
              'Une toise, dans la terre brune', 'Deux toises, dans l’argile',
              'Trois toises, jusqu’au gravier',
            ],
          );
          if (r) {
            break;
          }

          const s = await recit.choix('oudart', 'Comme nos pères, alors. Vous avez vu leur mur ?', [
            'Vous avez raison. Plus bas.', 'Je maintiens. Une toise.',
          ]);
          if (s) {
            break;
          }
        }

        recit.partie.choix.fond = r;
        recit.partie.prof = [0.4, 0.74, 1][r];
        recit.val('solide', [-2, -1, 2][r]);
        recit.val('temps', [1, 0, -1][r]);
        await recit.dits([
          'oudart',
          [
            'Une toise. C’est vous qui tenez la règle.',
            'L’argile boit, maître. Nous verrons bien ce qu’elle nous rend.',
            'C’est un hiver de plus. Mais ce qu’on posera là-dessous ne bougera pas.',
          ][r],
        ]);
        oudart.humeur = 0.5;
        await recit.attend(1.2);
      },
    },
  ],
};
