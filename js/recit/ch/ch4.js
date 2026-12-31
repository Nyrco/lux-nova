import { Quaternion, Vector3 } from 'three';
import { Fente, Echelle, Marque, Rampe, Tas, quat } from '../objets.js';
import { coups, amene, hisse, roue, chasse, grimpe, beche, devant, tactile } from '../gestes.js';
import { GND } from '../../world/terrain.js';
import { GrandeRoue } from '../engins.js';
import { lerp } from '../../core/util.js';
const { PI, sin, cos, random, min } = Math;
// Chapitre quatre. Le bois porte la pierre tant que la pierre ne se porte pas seule. On choisit un
// chêne à son fil,
// on marche dans la grande roue, on apprend qu'un mortier attend la lune, et l'on ôte les cintres
// au bon jour.
const CHENES = [-33, -30.3, -27.6];
const CZ = 30;
const DESSUS = [0.665, 0.515, 0.645];
const BOUT = [[0, 0.615], [-0.558, 0.467], [-0.508, 0.478]];
const TRET = [-25.1, 35.2];
/** Où la corde qui vient de la roue passe sur la potence, tournée vers a. */
const POULIE = (a) => [MAT[0] + Math.sin(a) * 1.75, BRAS - 0.15, MAT[1] + Math.cos(a) * 1.75];
const CINTRE = [7.15, 9.4];
const AXE = [10.6, 2.42, -1.6];
const MAT = [17.08, 3.2];
const BRAS = 6.6;
const PLANCHER = 4.31;
const BANC = [9.4, -6.9];
const PIED = [15.625, 9.375];
const NIV = [0.19, 0.3, 0.41, 0.53];
const ECH = 9.4;
const FISSURE = [15.4, 13.26];
const ETAIS = [18.2, 16.6];
/** Le fond ne porte pas : sol trop tendre, ou poche d'argile oubliée. */
const faible = (s) => ((s.choix.fond ?? 2) < 2 && !s.choix.pieux) || s.choix.poche === 2;
/** Le pouce sur une galette de mortier. fn : ce qu'elle devient. */
const appuie = async (recit, P, a, fn) => {
  const q = devant(recit, P[0], P[1] + 0.05, P[2], 0.74, { a, h: 1.3 });
  const cosinus = cos(q.a);
  const sinus = sin(q.a);
  let avancee = 0;
  let avancee2 = 0;
  await recit.attend(0.55);
  recit.mainsScene = () => {
    const r = 0.115 + 0.34 * (1 - avancee);
    return {
      d: {
        g: [
          P[0] + cosinus * 0.03 + sinus * r, P[1] + 0.085 + 0.24 * (1 - avancee) - 0.035 * avancee2,
          P[2] - sinus * 0.03 + cosinus * r,
        ],
        ax: [-cosinus * 0.3 - sinus * 0.2, 0.2, sinus * 0.3 - cosinus * 0.2],
        dn: [-sinus * 0.85, -0.42, -cosinus * 0.85],
        ouv: 1,
      },
    };
  };

  await recit.anime(0.5, (v) => {
    avancee = v;
  });
  await recit.anime(0.3, (v) => {
    avancee2 = v;
  });
  fn?.();
  await recit.attend(0.55);
  await recit.anime(0.45, (v) => {
    avancee = 1 - v;
    avancee2 = 1 - v;
  });
  recit.mainsScene = null;
  return q;
};

const ch = {
  titre: { rang: 'Chapitre quatre', nom: 'Le bois et la pierre', image: 'arc' },
  texte:
    'Avril 1170. Colin a seize ans, et une moustache qu’il est seul à voir. Ce matin, trois chênes entrent sur le chantier. Devant les bœufs marche une femme, une hachette à la ceinture.',
  ouvrages: ['ch-fond', 'ch-murs', 'ch-vbas'],
  travail: 'tribunes',
  pose(recit, i) {
    const monde = recit.monde;
    const sauvegarde = recit.sauvegarde;
    const partie = recit.partie;
    const faits = partie.faits;
    const scene = (recit.scene = {});
    partie.prof = 1;
    partie.bel = 1;
    partie.rude = 0.3;
    sauvegarde.atelier('puits', 'loge', 'forge', 'charpente');
    sauvegarde.ouvrage('ch-fond', 1, { d: 1 });
    sauvegarde.ouvrage('ch-murs', 1, { eq: 0 });
    partie.cour = [0.45, 0.5, 0.5, 0.5, 0.55][i];
    sauvegarde.gens({
      tailleurs: 5,
      sculpteurs: 0,
      charpentiers: [2, 5, 3, 2, 5][i],
      forgerons: 1,
      verriers: 0,
      manoeuvres: [5, 8, 5, 3, 8][i],
    });
    sauvegarde.date([1170, 1170, 1172, 1173, 1177][i], [0.3, 0.48, 0.77, 0.2, 0.42][i]);
    sauvegarde.reserve({
      pierre: 0.4,
      bois: [0.2, 0.45, 0.35, 0.3, 0.4][i],
      chaux: 0.25,
      fer: 0.3,
      taille: 0.3,
    });
    const nombre = ['cintre', 'roue', 'joint'].filter((q) => faits['4' + q]).length;
    sauvegarde.ouvrage('ch-vbas', i === 0 ? 0 : i === 1 ? NIV[nombre] : 1, {
      eq: i === 1 ? 5 : 0,
      strike: i > 2 ? 1 : 0,
    });
    if (i === 4) {
      sauvegarde.ouvrage('ch-trib', 0.001, { eq: 0 });
    }

    recit.meteo(
      [
        { cover: 0.32, pluie: 0, vent: 0.6 },
        { cover: 0.22, pluie: 0, vent: 0.5 },
        { cover: 0.34, pluie: 0, vent: 0.6 },
        { cover: 0.74, pluie: 0, vent: 0.7 },
        { cover: 0.24, pluie: 0, vent: 0.8 },
      ][i],
    );
    recit.heure([8.7, 10.6, 14.2, 10.2, 9.6][i], true);
    recit.vitesseHeure = 0.0032;
    recit.pret();
    recit.suit(new Rampe(monde, { x0: 3.35, x1: 6.55, z0: -1.5, z1: 1.5 }));
    const c = recit.qui('colin', 'colin2');
    if (i === 0) {
      recit.joueur.pose(-29.2, 40.4, [-30.3, 31]);
      c.pose(-27.7, 38.0, [-29.2, 40.4]);
      recit.qui('mahaut').pose(-31.9, 35.0, [-29.5, 39]);
      CHENES.forEach((x, j) => {
        recit.chose(['chene0', 'chene1', 'chene2'][j]).pose(x, GND + 0.17, CZ, 0);
        for (const z of [-1.8, 1.8]) {
          recit.chose('rondin').pose(x + (j ? -0.2 : 0), GND, CZ + z, 0.06 * (j - 1));
        }
      });
      for (const z of [-1.1, 1.1]) {
        recit.chose('treteau').pose(TRET[0], GND, TRET[1] + z, 0);
      }

      scene.g = recit.chose('gabarit').pose(TRET[0] - 0.15, GND + 0.455, TRET[1], 0);
      scene.h = recit
        .chose('hachette')
        .pose(TRET[0] + 0.36, GND + 0.455, TRET[1] + 1.2, 0.3, PI / 2);
    }

    if (i === 1) {
      const tire = faits['4cintre'] ? 'repos' : 'hale';
      recit.joueur.pose(7.5, 3.5, [10.3, -0.6]);
      recit.qui('mahaut').pose(9.3, 7.3, [8, 9.4]);
      recit.qui('perrin').pose(10.3, 8.5, [7.2, 7.4], tire);
      recit.foule(
        [
          ['charpentier', 9.8, 10.4, [7.2, 11.4], tire],
          ['manoeuvre', 8.5, 10.7, [7.2, 11.4], tire],
        ],
        null,
        'p',
      );
      scene.F = [recit.chose('cintreG'), recit.chose('courbe')];
      this.dresse(recit, faits['4cintre'] ? 0 : -1.3);
      scene.cd = recit.corde(0.015, 18);
      if (!faits['4cintre']) {
        for (const x of [-1.2, 2.2]) {
          recit.chose('treteau').pose(x, monde.habitants.ground(x, 9.4), 9.4, PI / 2);
        }

        scene.cd.tend(this.pointe(scene), [12.4, 0.03, 9.4], 0.1);
        this.haleurs(recit);
      } else {
        scene.cd.montre(false);
      }

      this.machine(recit, faits['4roue']);
      c.pose(9.5, 0.9, [8.9, 2]);
      recit.qui('renaud').pose(18.5, 3.5, [17, 1.3]).hy = PLANCHER;
      recit.personnages.renaud.vu = 0;
      recit.qui('aelis').pose(BANC[0] + 0.1, BANC[1] - 1.05, BANC);
      this.banc(recit);
    }

    if (i === 2) {
      recit.joueur.pose(11.2, 9.3, [16, 9.4]);
      recit.qui('thibaud').pose(14.0, 8.2, [11.4, 9.3]);
      recit.qui('mahaut').pose(14.3, 10.8, [11.4, 9.3]);
      recit.qui('oudart').pose(17.4, 8.0, [15.6, 9.4]);
      c.pose(17.6, 10.5, [15.6, 9.4]);
      recit.qui('perrin').pose(18.4, 9.1, [15.6, 9.4]);
      recit.qui('aelis').pose(9.2, 6.9, [10, 9]);
      scene.tem = recit.chose('galette').pose(9.9, 0.43, 7.6, 1);
      recit.chose('block').pose(9.9, 0, 7.6, 0.2);
      this.coins(recit);
    }

    if (i === 3) {
      recit.joueur.pose(12.8, 20.4, [15, 14]);
      recit.qui('perrin').pose(16.6, 15.6, [14, 19]);
      c.pose(13.4, 17.6, [15.4, 13.4]);
      this.fissure(recit);
    }

    if (i === 4) {
      const y = monde.plan.D.yT + 0.05;
      recit.joueur.pose(8.4, 0.6, [9.4, 6]);
      scene.y = y;
      scene.e1 = recit.suit(new Echelle(monde, [ECH, 0, 3.9], [ECH, 3.6, 4.85]));
      scene.e2 = recit.suit(new Echelle(monde, [ECH, y - 2.5, 4.72], [ECH, y, 5.42]));
      for (const z of [4.35, 4.7]) {
        recit.chose('planche').pose(ECH, y - 2.55, z, 0);
      }

      c.pose(10.5, 7.2, [8.4, 0.6]).hy = y;
      c.vu = 1;
    }
  },
  apres(recit) {
    ch.pose(recit, 2);
    recit.sauvegarde.ouvrage('ch-vbas', 1, { strike: 1 });
    recit.sauvegarde.ouvrage('ch-trib', 1);
    recit.sauvegarde.date(1177, 0.45);
    for (const id of ['thibaud', 'perrin', 'aelis']) {
      recit.sort(id);
    }

    for (const o of [...recit.scene.C, recit.scene.sem]) {
      recit.jette(o);
    }

    recit.pret();
    recit.joueur.pose(8.6, 0.4, [20, 2]);
    recit.personnages.colin.pose(10.6, 1.8, [18, 6]);
    recit.personnages.oudart.pose(12.4, -2.2, [9, 0]);
    recit.personnages.mahaut.pose(-52, 31.5, [-50, 36]);
  },
  promenade(Q) {
    Q.cause('oudart', [
      'Écoutez. Rien ne grince. C’est ça, une bonne voûte.',
      'Le toit, maintenant. Il faudra parler du toit.',
    ]);
    Q.cause('colin', [
      'J’ai marché toute la journée dans la roue. Je crois que j’ai fait Paris et retour.',
      'Une voûte, c’est des pierres qui se poussent, et personne ne tombe. Comme à l’auberge.',
    ]);
    Q.cause('mahaut', [
      'Le toit ? J’y pense depuis le premier jour.',
      'Un chêne, ça met cent ans. Alors je mesure deux fois.',
    ]);
  },
  /** Le grand cintre : rx = 0 debout, négatif quand il est couché vers l'ouest. */
  dresse(recit, rx) {
    recit.scene.rx = rx;
    for (const o of recit.scene.F) {
      o.pose(CINTRE[0], 0.02, CINTRE[1], PI / 2, rx);
    }
  },
  pointe: (k) => [CINTRE[0] + 8.8 * sin(k.rx), 8.8 * cos(k.rx) + 0.02, CINTRE[1]],
  /**
   * Chacun sa corde, de l'épaule du cintre aux mains de celui qui hale. Ils ne tirent que quand le
   * cintre bouge.
   */
  haleurs(recit) {
    const scene = recit.scene;
    let r0 = scene.rx;
    scene.hal = [
      ['perrin', 2], ['p0', -2], ['p1', -2],
    ].map(([id, u]) => ({ A: recit.personnages[id], u, c: recit.corde(0.013, 24) }));
    recit.chaque((dt) => {
      if (!scene.hal) {
        return;
      }

      const mv = Math.abs(scene.rx - r0) > 1e-5;
      r0 = scene.rx;
      scene.te = (scene.te ?? 0) + ((mv ? 1 : 0) - (scene.te ?? 0)) * min(1, dt * 9);
      for (const { A: acteur, u, c } of scene.hal) {
        acteur.allure = 1.5 * scene.te;
        const p = acteur.p;
        const sinus = sin(p.a);
        const o = cos(p.a);
        const at = (y, z, x = 0) => [
          p.x + sinus * z + o * x, p.y + y * p.s, p.z + o * z - sinus * x,
        ];
        const T = [CINTRE[0] + 6.3 * sin(scene.rx), 0.02 + 6.3 * cos(scene.rx), CINTRE[1] - u];
        c.file(
          [T, at(1.27, 0.6), at(1.03, 0.24), at(0.03, -0.3, 0.34)],
          [0.22 * (1 - 0.8 * scene.te), 0, 0.05],
        );
      }
    });
  },
  lachent(recit) {
    const scene = recit.scene;
    if (!scene.hal) {
      return;
    }

    for (const { A: acteur, c } of scene.hal) {
      acteur.allure = null;
      acteur.fait('repos');
      recit.jette(c);
    }

    scene.hal = null;
    scene.cd.montre(false);
  },
  /** La courbe se rompt : deux moitiés qui s'ouvrent. */
  rompt(recit, v) {
    const scene = recit.scene;
    const R = quat(scene.rx, PI / 2, 0);
    const quaternion = new Quaternion();
    const vecteur = new Vector3();
    const Z = new Vector3(0, 0, 1);
    [
      [2, 6.3, -2.5 * v * v - 0.16 * sin(v * 9) * v * (1 - v)], [0, 9.0, -0.2 * v],
    ].forEach(([x, y, a], i) => {
      quaternion.setFromAxisAngle(Z, a);
      vecteur
        .set(x, y, 0)
        .applyQuaternion(quaternion)
        .negate()
        .add(new Vector3(x, y, 0))
        .applyQuaternion(R);
      scene.B[i].oriente(
        CINTRE[0] + vecteur.x,
        0.02 + vecteur.y,
        CINTRE[1] + vecteur.z,
        R.clone().multiply(quaternion),
      );
    });
  },
  /** La roue, son mât, et la pierre qu'on lève. */
  machine(recit, fait) {
    const scene = recit.scene;
    scene.r = new GrandeRoue(recit, AXE[0], AXE[2], POULIE(PI), 0);
    recit.chose('hourd').pose(MAT[0] + 0.12, 0, MAT[1], 0);
    scene.bras = recit.chose('potence');
    scene.b = recit.chose('block');
    scene.el = recit.chose('elingue');
    scene.c1 = recit.corde(0.016, 12);
    scene.c2 = recit.corde(0.016, 12);
    for (const [x, z, a] of [[15.2, 0.2, 0.3], [15.9, -0.7, 1.2]]) {
      recit.chose('block').pose(x, 0, z, a);
    }

    this.leve(recit, fait ? PLANCHER : 0, fait ? PI * 0.5 : PI, fait);
  },
  /** Place la pierre à la hauteur y, le bras tourné de a. */
  leve(recit, y, angle, posee) {
    const scene = recit.scene;
    const x = MAT[0] + sin(angle) * 1.86;
    const z = MAT[1] + cos(angle) * 1.86;
    const p = [x, BRAS - 0.41, z];
    scene.hb = y;
    scene.bras.pose(MAT[0], BRAS, MAT[1], angle);
    scene.b.pose(x, y, z, 0);
    scene.el.pose(x, y + 0.4, z, 0).montre(!posee);
    {
      const P = POULIE(angle);
      scene.c1.tend(P, scene.r.brin(P), 0.06);
    }

    scene.c2.tend(p, posee ? [x, p[1] - 0.9, z] : [x, y + 1.06, z], 0);
  },
  banc(recit) {
    const [x, z] = BANC;
    const y = 0.44;
    for (const s of [-1, 1]) {
      recit.chose('block').pose(x + s * 0.72, 0, z, s * 0.06);
    }

    for (const d of [-0.13, 0.12]) {
      recit.chose('planche').pose(x, y, z + d, 0);
    }

    recit.scene.G = [
      recit
        .suit(
          new Tas(recit.monde, {
            rx: 0.15,
            rz: 0.15,
            h: 0.085,
            a: [0.46, 0.41, 0.32],
            b: [0.6, 0.55, 0.45],
            part: 0.4,
            seed: 3,
          }),
        )
        .pose(x - 0.56, y + 0.025, z, 0),
      recit.chose('galette').pose(x, y + 0.025, z, 0.4),
      recit.chose('galette').pose(x + 0.56, y + 0.025, z, 2),
    ];
    recit.scene.G[0].mele(0.4, 0.8, 0.38);
  },
  /** Sous l'étai du milieu : une semelle et deux coins. */
  coins(recit) {
    const scene = recit.scene;
    const [x, z] = PIED;
    scene.sem = recit.chose('semelle').pose(x, 0, z, 0);
    scene.C = [
      recit.chose('coin').pose(x, 0.16, z, 0), recit.chose('coin').pose(x, 0.36, z, PI, 0, 0),
    ];
    const o = scene.C[1];
    o.pose(x, 0.36, z, 0, 0, PI);
    recit.monde.echafaudages.baisse['ch-vbas'] = 0;
  },
  fissure(recit) {
    const scene = recit.scene;
    const [x, z] = FISSURE;
    scene.f = [
      recit.suit(
        new Fente(
          recit.monde,
          [
            [
              [-0.74, 3.16, 0.016], [-0.52, 2.84, 0.024], [-0.56, 2.5, 0.03], [-0.24, 2.08, 0.038],
              [-0.28, 1.54, 0.046],
            ],
            [[-0.26, 2.06, 0.02], [0.12, 1.86, 0.015], [0.38, 1.9, 0.008]],
          ],
          [x, GND, 13.106],
          [1, 0],
          [0, 1],
        ),
      ),
      recit.suit(
        new Fente(
          recit.monde,
          [[[-0.28, 1.5, 0.046], [-0.02, 1.02, 0.056], [-0.08, 0.5, 0.062], [0.12, 0, 0.068]]],
          [x, GND, 13.266],
          [1, 0],
          [0, 1],
        ),
      ),
    ];
    scene.E = [0, 1, 2].map((i) =>
      recit
        .chose('etai')
        .sol(
          ETAIS[0] + (i - 1) * 0.1,
          ETAIS[1] + (i - 1) * 0.24,
          0.1 + i * 0.04,
          0.07 + (i === 1 ? 0.1 : 0),
        ),
    );
    scene.p = [0, 1].map((i) =>
      recit.chose('bloc').sol(13.0 + i * 0.7, 16.9 + i * 0.3, 0.4 + i, 0.13),
    );
  },
  /** La voûte n'était pas prise. */
  async tombe(recit) {
    const monde = recit.monde;
    const joueur = recit.joueur;
    const [x, z] = PIED;
    const y = monde.plan.D.yCap + 2.4;
    recit.scene.chute = 1;
    recit.jeu.son('craque');
    recit.crie('mahaut', 'Dehors ! Tout le monde dehors !', 2.4);
    for (const [id, X] of [['mahaut', 8.6], ['thibaud', 7.6]]) {
      recit.personnages[id].va(X, 8.4, { vite: 2 });
    }

    for (const id of ['oudart', 'colin', 'perrin']) {
      recit.personnages[id].va(24, 9.4, { vite: 2 });
    }

    joueur.fige([x - 5.4, 1.6, z + 0.4], [x, 3.4, z], 0.9);
    const L = Array.from({ length: 11 }, (_, i) => ({
      o: recit.chose(i % 2 ? 'voussoir' : 'bloc').montre(false),
      x: x + (random() - 0.5) * 3,
      y: y + random() * 0.8,
      z: z + (random() - 0.5) * 2.8,
      v: 0,
      t: -0.5 - i * 0.13,
      r: random() * 6,
      w: (random() - 0.5) * 5,
    }));
    const stop = recit.chaque((dt) => {
      for (const q of L) {
        q.t += dt;
        if (q.t < 0 || q.fini) {
          continue;
        }

        q.v += 9.8 * dt;
        q.y -= q.v * dt;
        q.r += q.w * dt;
        if (q.y < 0.13) {
          q.y = 0.13;
          q.fini = 1;
          if (random() < 0.6) {
            recit.jeu.son('chute');
          }

          monde.shake = 0.4;
          for (let j = 0; j < 3; j++) {
            monde.fx.puff(
              q.x,
              0.3,
              q.z,
              0.9 + random() * 0.6,
              [0.72, 0.67, 0.57],
              [(random() - 0.5) * 1.4, 0.5, (random() - 0.5) * 1.4],
              2.6,
            );
          }
        }

        q.o.montre(true).pose(q.x, q.y, q.z, q.r, q.fini ? 0 : q.r * 0.7, q.fini ? 0 : q.r);
      }
    });
    await recit.attend(1.7);
    for (let i = 0; i < 26; i++) {
      monde.fx.puff(
        x - 2.6 + (random() - 0.5) * 3,
        0.4 + random() * 2.4,
        z + (random() - 0.5) * 3,
        1.6 + random(),
        [0.74, 0.69, 0.59],
        [-1.6 - random(), 0.3, (random() - 0.5) * 0.6],
        3,
      );
      if (i % 4 === 0) {
        await recit.attend(0.08);
      }
    }

    await recit.attend(1.0);
    stop();
  },
  scenes: [
    // ── Trois chênes ─────────────────────────────────────────────────────────
    async (recit) => {
      const partie = recit.partie;
      const scene = recit.scene;
      const monde = recit.monde;
      const joueur = recit.joueur;
      const sol = GND;
      await recit.attend(0.7);
      await recit.dit('colin', 'C’est elle, maître. Je l’ai vue porter la poutre. Toute seule.');
      recit.tait();
      recit.personnages.colin.accompagne();
      await recit.rejoint('mahaut', 'Allez voir la charpentière, près de ses chênes.');
      await recit.dits(
        [
          'mahaut',
          'Mahaut. Mon mari tenait la hache, moi les comptes. Depuis qu’il est mort, je tiens les deux.',
        ],
        ['mahaut', 'Une voûte ne tient qu’une fois finie. D’ici là, c’est mon bois qui la porte.'],
        [
          'mahaut',
          'Voilà la courbe qu’il me faut. Essayez-la sur mes trois chênes.',
          { montre: [TRET[0], sol + 0.5, TRET[1]] },
        ],
      );
      recit.tait();
      await recit.prend(scene.g, 'Prendre le gabarit', 'Prenez le gabarit, sur les tréteaux.');
      await recit.dit(
        'mahaut',
        'Le bois a un fil, comme la pierre a ses feuilles. Un fil coupé casse. Un nœud aussi.',
      );
      recit.apprend('fil');
      recit.tait();
      const DIT = [
        'Le plus gros. Regardez où va la courbe, et où va le fil.',
        'Il a poussé dans une pente. Toute sa vie, il a voulu se redresser.',
        'Il suit la courbe, lui aussi. Au milieu, c’est le départ de la branche.',
      ];
      const reste = [0, 1, 2];
      const bout = (j, h = 0.75) => [CHENES[j] + BOUT[j][0], sol + h, CZ + 2.6];
      while (reste.length) {
        const j = await recit.un(
          reste.map((j) => ({ ou: bout(j), nom: 'Poser le gabarit', cle: j, ic: 'pose', r: 1.8 })),
          reste.length === 3
            ? 'Posez le gabarit sur chaque chêne.'
            : 'Essayez-le aussi sur les autres.',
          reste.length === 3 ? bout(1, 1.35) : bout(reste[0], 1.35),
        );
        reste.splice(reste.indexOf(j), 1);
        const x = CHENES[j];
        const tenu = recit.tenu;
        recit.lache();
        recit.but(null);
        joueur.fige([x - 0.1, sol + 1.8, CZ + 4.2], [x - 0.02, sol + 0.38, CZ + 0.3], 0.9);
        await amene(recit, tenu, [x, sol + 0.17 + DESSUS[j], CZ], 0, 0.95, { arc: 0.2 });
        recit.jeu.son('bois');
        await recit.attend(0.9);
        await recit.dit('mahaut', DIT[j]);
        recit.tait();
        joueur.defige(x - 0.1, CZ + 4.1);
        if (reste.length) {
          recit.tient(tenu);
        } else {
          await recit.attend(0.2);
          tenu.pose(TRET[0] - 0.15, sol + 0.455, TRET[1], 0);
        }
      }

      await recit.dit('mahaut', 'Marquez celui que j’équarris. Prenez ma hachette.');
      recit.tait();
      recit.tient(scene.h);
      const j = await recit.un(
        [0, 1, 2].map((j) => ({
          ou: bout(j),
          nom: 'Marquer ce chêne',
          cle: j,
          ic: 'frappe',
          r: 1.8,
        })),
        'Lequel sera notre cintre ? Marquez-le à la hachette.',
      );
      partie.choix.chene = j;
      const [dx, dy] = BOUT[j];
      const P = [CHENES[j] + dx, sol + 0.17 + dy, CZ + 2.18];
      recit.jette(scene.h);
      await coups(recit, P, 2, 'Deux coups croisés.', {
        type: 'hachette',
        nom: 'Marquer',
        a: 0.04,
        d: 1.0,
        h: 1.62,
        son: 'bois',
        fn: (i) => {
          const sens = i ? 1 : -1;
          recit.suit(
            new Marque(
              monde,
              [[[-0.075 * sens, -0.085], [0.075 * sens, 0.085]]],
              [P[0], P[1] + 0.001, P[2]],
              [1, 0, 0],
              [0, 1, 0],
              0.013,
              [0, 0, -1],
            ),
          );
          monde.fx.puff(P[0], P[1] + 0.03, P[2], 0.13, [0.8, 0.62, 0.4], [0, 0.5, 0], 0.5);
        },
      });
      await recit.dit(
        'mahaut',
        [
          'Le gros. Bien. C’est vous le maître.', 'Mon père aurait pris le même.',
          'Le fourchu. C’est vrai qu’il est joli.',
        ][j],
      );
      recit.tait();
      await recit.attend(0.5);
    },
    // ── Trois besoins : dresser le cintre, tourner la roue, toucher le mortier ─
    {
      avant:
        'À la Saint-Jean, la forêt est entrée dans l’église. Il y a des cintres sous les arcs, des étais partout, et une grande roue que Colin garde comme si elle était à lui.',
      async joue(recit) {
        const partie = recit.partie;
        const faits = partie.faits;
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        let fait = ['cintre', 'roue', 'joint'].filter((q) => faits['4' + q]).length;
        const monte = () => {
          fait++;
          joueur.regarde(20, 8, 9.4, 3.2, 2.2);
          return recit.monte('ch-vbas', NIV[fait], 4, { eq: 5 });
        };

        await recit.besoins(
          '4',
          [
            {
              k: 'cintre',
              qui: 'mahaut',
              nom: 'Parler à Mahaut',
              but: 'Allez aider Mahaut à dresser son cintre.',
              async fait() {
                await recit.dit(
                  'mahaut',
                  'Mon cintre est fini, mais il est couché. Venez tirer avec nous.',
                );
                recit.tait();
                await recit.agit(
                  [12.5, 1.0, 9.4],
                  'Prendre la corde',
                  'Prenez la corde, derrière Perrin.',
                  { r: 1.6, ic: 'corde' },
                );
                joueur.fige([12.9, 1.64, 9.45], [7.2, 1.3, 9.4], 0.7);
                await recit.attend(0.7);
                const h = await hisse(
                  recit,
                  scene.cd,
                  () => ch.pointe(scene),
                  6,
                  'Tirez, une brassée après l’autre.',
                  (v) => {
                    ch.dresse(recit, lerp(-1.3, 0, v));
                    if (joueur.fixe) {
                      joueur.fixe.v = [7.2, lerp(1.3, 4.5, v), 9.4];
                    }
                  },
                  {
                    dit: (i) => {
                      if (i < 3) {
                        recit.crie('perrin', i ? 'Et… hisse !' : 'Ho… hisse !', 1);
                      }
                    },
                  },
                );
                recit.jeu.son('choc');
                monde.shake = 0.22;
                for (const z of [7.4, 11.4]) {
                  monde.fx.puff(7.2, 0.12, z, 0.5, [0.72, 0.67, 0.57], [0, 0.3, 0], 1.4);
                }

                await recit.attend(0.5);
                await recit.dit(
                  'mahaut',
                  'Bien. Maintenant, pendez-vous tous à la corde. On va voir s’il pleure.',
                );
                recit.tait();
                recit.but('Tirez de tout votre poids.');
                await recit.toc('Tirer', 'corde');
                recit.but(null);
                recit.jeu.son('grince');
                await recit.anime(0.9, (v) => {
                  ch.dresse(recit, 0.022 * v);
                });
                const bon = partie.choix.chene === 1 || faits.chene2;
                if (!bon) {
                  recit.jeu.son('fendue');
                  recit.jeu.son('craque');
                  monde.shake = 0.3;
                  scene.F[1].montre(false);
                  scene.B = [recit.chose('courbeA'), recit.chose('courbeB')];
                  const b = [7.2, 8.0, 8.0];
                  joueur.fixe.v = [7.2, 5.6, 9.0];
                  for (let i = 0; i < 6; i++) {
                    monde.fx.puff(
                      b[0],
                      b[1],
                      b[2],
                      0.22,
                      [0.78, 0.62, 0.42],
                      [random() - 0.5, 0.2, random() - 0.5],
                      1.1,
                    );
                  }

                  await recit.anime(
                    0.85,
                    (v) => {
                      ch.rompt(recit, v);
                    },
                    false,
                  );
                  recit.jeu.son('choc');
                  await recit.anime(0.5, (v) => {
                    ch.dresse(recit, 0.022 * (1 - v));
                    scene.F[1].montre(false);
                    ch.rompt(recit, 1 - 0.07 * sin(v * PI));
                  });
                  await recit.attend(0.6);
                  recit.val('temps', -1);
                  await recit.dits(
                    [
                      'mahaut',
                      partie.choix.chene
                        ? 'Il a lâché au nœud. Juste là.'
                        : 'Il a lâché où la scie a coupé le fil. Juste là.',
                    ],
                    ['mahaut', 'J’avais gardé le courbe. Donnez-moi deux jours.'],
                  );
                  h.fin();
                  await recit.ellipse(
                    'Deux jours plus tard, le même cintre est debout, taillé dans l’autre chêne. Mahaut n’en a reparlé à personne.',
                    () => {
                      faits.chene2 = 1;
                      for (const o of scene.B) {
                        recit.jette(o);
                      }

                      scene.F[1].montre(true);
                      ch.dresse(recit, 0);
                      ch.lachent(recit);
                      joueur.pose(11.6, 8.6, [7.2, 9.4]);
                    },
                  );
                  await recit.dit(
                    'mahaut',
                    'Perrin s’y est pendu toute la matinée. Il tient. Perrin, moins.',
                  );
                } else {
                  await recit.attend(0.7);
                  await recit.anime(0.5, (v) => {
                    ch.dresse(recit, 0.022 * (1 - v));
                  });
                  recit.val('temps', 1);
                  await recit.dit('mahaut', 'Il n’a même pas grincé.');
                  h.fin();
                  ch.lachent(recit);
                }

                recit.tait();
                joueur.defige(12.3, 9.2);
                await monte();
              },
            },
            {
              k: 'roue',
              qui: 'colin',
              nom: 'Parler à Colin',
              appel: 'Maître ! Il me manque deux jambes !',
              but: 'Colin vous attend, près de la grande roue.',
              async fait() {
                await recit.dits(
                  ['colin', 'Cette pierre pèse comme dix hommes. Dans la roue, il en suffit d’un.'],
                  ['colin', 'Marchez, et arrêtez-vous quand Renaud crie halte. Pas après. Halte.'],
                );
                recit.tait();
                await recit.agit(
                  [AXE[0], 1.2, AXE[2] + 0.5],
                  'Entrer dans la roue',
                  'Entrez dans la grande roue.',
                  { r: 2.3, ic: 'marche' },
                );
                recit.personnages.colin.pose(8.0, 2.3, [9.8, 0.5]);
                const R = ['Elle monte.', 'Encore.', 'Doucement…', 'Halte !', 'J’ai dit halte !'];
                await roue(
                  recit,
                  scene.r,
                  (tactile() ? 'Gardez le doigt appuyé' : 'Gardez la touche E appuyée') +
                    ' pour marcher. Lâchez à « Halte ! »',
                  {
                    long: PLANCHER + 0.12,
                    vise: () => [16.6, scene.hb + 0.45, 0.75],
                    leve: (v) => ch.leve(recit, v * (PLANCHER + 0.12), PI),
                    dit: (j) => recit.crie('renaud', R[j], j > 2 ? 1.6 : 1.2),
                  },
                );
                const y = scene.hb;
                await recit.attend(0.4);
                recit.jeu.son('grince');
                await recit.anime(2.4, (v) => {
                  ch.leve(recit, y, lerp(PI, PI / 2, v));
                  if (joueur.fixe) {
                    joueur.fixe.v = [lerp(16.6, 18.2, v), y + 0.4, lerp(0.75, 2.6, v)];
                  }
                });
                await recit.anime(0.5, (v) => {
                  ch.leve(recit, lerp(y, PLANCHER, v), PI / 2);
                });
                recit.jeu.son('choc');
                ch.leve(recit, PLANCHER, PI / 2, true);
                await recit.dit('renaud', 'Posée.');
                recit.tait();
                joueur.defige(9.8, 0.75);
                await recit.dit('colin', 'Un homme dans la roue en vaut dix. J’ai recompté.');
                recit.apprend('roue');
                recit.tait();
                recit.val('temps', 1);
                await monte();
              },
            },
            {
              k: 'joint',
              qui: 'aelis',
              nom: 'Parler à Aélis',
              but: 'Allez voir Aélis et ses galettes, du côté nord.',
              async fait() {
                const [x, z] = BANC;
                const y = 0.465;
                const D = [
                  'Ce matin. Elle garde la forme de votre pouce.',
                  'Huit jours. Dure dessus, farine dedans.',
                  'Une lune. Là, c’est l’ongle qui casse.',
                ];
                const reste = [0, 1, 2];
                await recit.dit(
                  'aelis',
                  'J’ai gardé une galette de chaque gâchée. Appuyez dessus, avec le pouce.',
                );
                recit.tait();
                while (reste.length) {
                  const j = await recit.un(
                    reste.map((j) => ({
                      ou: [x + (j - 1) * 0.56, y, z],
                      nom: 'Appuyer',
                      cle: j,
                      r: 1.5,
                    })),
                    reste.length === 3
                      ? 'Appuyez sur chacune des trois galettes.'
                      : 'Appuyez sur les autres.',
                    [x + (reste[0] - 1) * 0.56, y + 0.5, z],
                  );
                  reste.splice(reste.indexOf(j), 1);
                  const X = x + (j - 1) * 0.56;
                  const point = await appuie(recit, [X, y, z], 0, () => {
                    if (!j) {
                      recit.jeu.son('gachis');
                      scene.G[0].haut(0.42, 1.16);
                    } else if (j === 1) {
                      recit.jeu.son('mat');
                      scene.G[1].montre(false);
                      recit.chose('galettes').pose(X, y, z, 1);
                      for (let i = 0; i < 4; i++) {
                        monde.fx.puff(X, y + 0.05, z, 0.16, [0.82, 0.79, 0.71], [0, 0.2, 0], 0.9);
                      }
                    } else {
                      recit.jeu.son('clair');
                    }
                  });
                  await recit.dit('aelis', D[j]);
                  recit.tait();
                  joueur.defige(point.x, point.z);
                }

                await recit.dit(
                  'aelis',
                  'Tant que la lune n’a pas fait son tour, la chaux dort. On la croit prête, et elle dort.',
                );
                recit.apprend('lune');
                recit.tait();
                await monte();
              },
            },
          ],
          { txt: 'Trois personnes ont besoin de vous.' },
        );
        await recit.attend(0.5);
      },
    },
    // ── La lune ──────────────────────────────────────────────────────────────
    {
      travail: 'basses',
      avant:
        'Deux étés plus tard, on ferme la première travée. La clef est posée à la Saint-Michel. Pendant huit jours, chacun trouve une raison de ne pas passer dessous.',
      async joue(recit) {
        const partie = recit.partie;
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        const [x, z] = PIED;
        await recit.rejoint('thibaud', 'Le chanoine vous attend sous la première voûte.');
        await recit.dits(
          [
            'thibaud',
            'L’archevêque de Sens passe jeudi. J’aimerais qu’il voie une voûte, et pas une forêt.',
          ],
          ['mahaut', 'Mes cintres s’en vont quand le maître le dit.'],
        );
        recit.tait();
        let r = 2;
        for (let vu = 0; r === 2;) {
          const L = ['Oui, on les ôte jeudi', 'Non, dans une lune'];
          r = await recit.choix(
            'thibaud',
            vu
              ? 'Alors ? Peut-on ôter les bois pour jeudi ?'
              : 'La clef est posée depuis huit jours. Peut-on ôter les bois pour jeudi ?',
            vu ? L : [...L, 'Je vais toucher le mortier'],
          );
          if (r === 2) {
            vu = 1;
            await recit.agit(
              [9.9, 0.5, 7.6],
              'Appuyer',
              'Aélis a gardé une galette du jour de la clef.',
              { r: 1.5 },
            );
            const point = await appuie(recit, [9.9, 0.43, 7.6], 0, () => {
              recit.jeu.son('mat');
              scene.tem.montre(false);
              recit.chose('galettes').pose(9.9, 0.43, 7.6, 1);
              for (let i = 0; i < 4; i++) {
                monde.fx.puff(9.9, 0.5, 7.6, 0.16, [0.82, 0.79, 0.71], [0, 0.2, 0], 0.9);
              }
            });
            joueur.defige(point.x, point.z);
            await recit.dit('aelis', 'Huit jours. Vous avez vu.');
            recit.tait();
            await recit.rejoint('thibaud', 'Donnez votre réponse au chanoine.');
          }
        }

        partie.choix.lune = r;
        const placer = () => {
          joueur.pose(13.2, 9.6, [x, 9.4]);
          recit.personnages.thibaud.pose(12.0, 8.0, [x, z]);
          recit.personnages.mahaut.pose(14.1, 8.0, [x, z]);
          recit.personnages.oudart.pose(17.6, 8.2, [x, z]);
          recit.personnages.colin.pose(17.6, 10.6, [x, z]);
          recit.personnages.perrin.pose(18.6, 9.3, [x, z]);
        };

        const bat = (n, coup) =>
          chasse(
            recit,
            [x, 0, z],
            scene.C,
            n,
            'Chassez les coins : un coup à gauche, un coup à droite.',
            {
              a: 0,
              coup: (i, c) => {
                monde.echafaudages.baisse['ch-vbas'] = i * 0.013;
                for (let j = 0; j < 3; j++) {
                  monde.fx.puff(
                    x + (random() - 0.5) * 2,
                    monde.plan.D.yCap + 2.1,
                    z + (random() - 0.5) * 2,
                    0.1,
                    [0.78, 0.73, 0.63],
                    [0, -1.2, 0],
                    1.3,
                  );
                }

                return coup?.(i, c);
              },
              faux: async (f) => {
                recit.crie(
                  'mahaut',
                  f > 1 ? 'L’autre, maître. L’autre.' : 'L’autre côté ! Il penche !',
                  1.4,
                );
                await recit.attend(0.5);
              },
            },
          );
        if (r) {
          recit.val('temps', -1);
          recit.val('solide', 1);
          await recit.dit('thibaud', 'Une lune. Bien. Je lui montrerai les fondations.');
          await recit.ellipse(
            'L’archevêque passe le jeudi. Il se cogne le front à un étai, et il le bénit. Puis la lune fait son tour.',
            () => {
              placer();
            },
          );
        } else {
          await recit.dit('thibaud', 'Vous me sauvez la face, maître.');
          recit.tait();
          placer();
        }

        await recit.dit(
          'mahaut',
          'Un coup à gauche, un coup à droite. Si un seul côté descend, tout penche.',
          { montre: [x, 0.3, z] },
        );
        recit.tait();
        await recit.agit(
          [x, 0.5, z + 0.3],
          'Prendre le maillet',
          'Mettez-vous devant l’étai du milieu.',
          { r: 1.7, ic: 'frappe' },
        );
        if (!r) {
          await bat(4, (i) => i === 4);
          await ch.tombe(recit);
          recit.val('temps', -2);
          partie.choix.tombe = 1;
          await recit.ellipse(
            'Personne n’est mort. Mahaut avait fait sortir le monde, sans rien dire à personne. Il faut un an pour remonter ce qui est tombé. Puis on attend la lune. Toute la lune.',
            () => {
              S_(recit);
              recit.menage();
              recit.branche();
              ch.pose(recit, 2);
              placer();
            },
          );
          await recit.dit('mahaut', 'Pareil que l’autre fois. Mais cette fois, elle est prise.');
          recit.tait();
          await recit.agit(
            [x, 0.5, z + 0.3],
            'Prendre le maillet',
            'Mettez-vous devant l’étai du milieu.',
            { r: 1.7, ic: 'frappe' },
          );
        }

        const { q } = await bat(6);
        joueur.fige([x + 0.2, 1.62, q.z + 0.15], [x - 0.1, 7.4, z - 0.5], 1.4);
        await recit.attend(1.3);
        recit.jeu.son('grince');
        monde.shake = 0.16;
        for (let i = 0; i < 8; i++) {
          monde.fx.puff(
            x + (random() - 0.5) * 3,
            monde.plan.D.yCap + 2,
            z + (random() - 0.5) * 2.6,
            0.12,
            [0.78, 0.73, 0.63],
            [0, -1.0, 0],
            1.6,
          );
        }

        await recit.attend(1.5);
        await recit.dit('oudart', 'Elle est descendue d’un doigt. Laissez. Elle s’assoit.');
        recit.tait();
        const w = recit.partie.works['ch-vbas'];
        recit.jeu.son('bois');
        await recit.anime(6.5, (v) => {
          w.strike = v * 0.98;
        });
        w.strike = 1;
        monde.echafaudages.baisse['ch-vbas'] = 0;
        for (const o of [...scene.C, scene.sem]) {
          recit.jette(o);
        }

        await recit.attend(0.9);
        joueur.defige(x + 0.2, q.z + 0.1);
        recit.partie.faits['4ote'] = 1;
        await recit.dits(
          ['colin', 'Et maintenant, qu’est-ce qui la tient ?'],
          ['oudart', 'Rien. Chaque pierre a envie de tomber, et ses voisines l’en empêchent.'],
          ['thibaud', 'Je crois que je préférais la forêt.'],
        );
        recit.tait();
        if (!faible(partie)) {
          recit.personnages.perrin.salue = 1;
          await recit.dit(
            'perrin',
            'Tout le poids est au pied, maintenant. J’ai regardé. Le mur n’a pas bougé d’un cheveu.',
          );
          recit.tait();
        }

        await recit.attend(0.5);
      },
    },
    // ── Refaire les pieds du mur ─────────────────────────────────────────────
    {
      si: (recit) => faible(recit.partie),
      avant:
        'L’hiver suivant, il pleut sans arrêt. Au dégel, Perrin vient vous chercher. Il parle tout bas, et ce n’est pas son genre.',
      async joue(recit) {
        const partie = recit.partie;
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        const perrin = recit.personnages.perrin;
        const [x, z] = FISSURE;
        const sol = GND;
        await recit.rejoint('perrin', 'Suivez Perrin au pied du mur sud.');
        await recit.dits(
          [
            'perrin',
            partie.choix.poche === 2
              ? 'Votre petite poche d’argile, maître. Elle a bu tout l’hiver.'
              : 'Le sol a cédé. Un pouce, pas plus. Mais un pouce, ça se voit.',
            { montre: [x, sol + 1.6, z] },
          ],
          ['perrin', 'Il faut lui refaire des pieds. Un morceau à la fois. Jamais tout d’un coup.'],
        );
        recit.tait();
        perrin.va(x - 1.7, z + 2.0, { a: [x, z] });
        const pied = [x + 0.95, sol, z + 1.42];
        const pose = (o, X) =>
          amene(recit, o, [X, sol + 1.02, z + 0.8], PI / 2, 0.9, { rz: 1.02, arc: 0.2 });
        await recit.prend(
          scene.E[2],
          'Prendre un étai',
          'D’abord, on épaule le mur. Prenez un étai.',
        );
        await recit.agit(
          [x + 0.95, sol + 1.0, z + 0.3],
          'Caler l’étai',
          'Appuyez-le contre le mur, à droite de la fissure.',
          { ic: 'pose', r: 2.2 },
        );
        recit.but(null);
        {
          const tenu = recit.tenu;
          recit.lache();
          joueur.fige([x + 1.0, sol + 1.64, z + 3.1], [x + 0.9, sol + 0.9, z + 0.4], 0.7);
          await pose(tenu, x + 0.95);
          recit.jeu.son('bois');
        }

        await coups(
          recit,
          [pied[0], sol + 0.16, pied[2]],
          2,
          'Deux coups au pied, pour le serrer.',
          {
            a: 0.35,
            h: 1.45,
            d: 1.05,
            garde: 1,
          },
        );
        joueur.defige(x + 0.6, z + 2.7);
        pose(scene.E[1], x - 0.85);
        recit.jeu.son('bois');
        await recit.dit('perrin', 'L’autre est calé. Maintenant, on creuse dessous. Pas large.');
        recit.tait();
        await recit.agit(
          [x + 0.1, sol + 0.3, z + 0.3],
          'Creuser',
          'Creusez au pied de la fissure.',
          {
            r: 1.8,
            ic: 'frappe',
          },
        );
        const trou = recit
          .suit(
            new Tas(monde, {
              rx: 0.52,
              rz: 0.3,
              h: 0.05,
              a: [0.1, 0.075, 0.05],
              b: [0.16, 0.12, 0.08],
              part: 0.3,
              seed: 5,
            }),
          )
          .pose(x + 0.1, sol + 0.012, z + 0.3, 0)
          .haut(0.01);
        let compte = 0;
        await beche(recit, x + 0.1, z + 0.36, 'Trois bêchées, pas une de plus.', 3);
        trou.haut(0.5);
        compte++;
        await recit.prend(
          scene.p[0],
          'Prendre la pierre',
          'Prenez une pierre dure, derrière vous.',
        );
        await recit.agit(
          [x + 0.1, sol + 0.3, z + 0.3],
          'Glisser la pierre',
          'Glissez-la sous le mur.',
          {
            r: 1.8,
            ic: 'pose',
          },
        );
        recit.but(null);
        {
          const tenu = recit.tenu;
          recit.lache();
          joueur.fige([x + 0.15, sol + 1.45, z + 1.45], [x + 0.1, sol + 0.05, z + 0.1], 0.6);
          await amene(recit, tenu, [x + 0.1, sol + 0.02, z + 0.1], 0, 0.8, { arc: 0.1 });
          recit.jeu.son('pose');
        }

        await coups(
          recit,
          [x + 0.1, sol + 0.16, z + 0.2],
          3,
          'Bourrez, jusqu’à ce qu’elle ne bouge plus.',
          {
            type: 'masse',
            a: 0,
            h: 1.5,
            d: 1.0,
            son: 'choc',
            fn: (i) => {
              monde.fx.puff(x + 0.1, sol + 0.12, z + 0.3, 0.3, [0.4, 0.31, 0.2], [0, 0.3, 0], 0.9);
            },
          },
        );
        partie.choix.repris = 1;
        recit.val('temps', -2);
        recit.val('solide', 2);
        await recit.dits(
          ['perrin', 'Voilà un pied. Il en manque onze.'],
          ['colin', 'Onze ?'],
          ['perrin', 'Au début, il en fallait un seul. Bien profond.'],
        );
        recit.tait();
        await recit.attend(0.5);
      },
    },
    // ── Au-dessus des voûtes ─────────────────────────────────────────────────
    {
      ouvrages: ['ch-trib'],
      avant: (recit) =>
        (recit.partie.choix.repris
          ? 'Perrin a refait les douze pieds du mur, un par un, en comptant tout haut. '
          : '') +
        'Juin 1177. Les voûtes basses font le tour du chœur, et par-dessus on a posé un plancher de pierre. Colin ne descend plus que pour manger.',
      async joue(recit) {
        const scene = recit.scene;
        const joueur = recit.joueur;
        const monde = recit.monde;
        const y = scene.y;
        const colin = recit.personnages.colin;
        await recit.attend(0.5);
        recit.crie('colin', 'Maître ! Montez ! On voit jusqu’à la rivière !', 3);
        await recit.agit([ECH, 1.3, 4.1], 'Monter', 'Montez rejoindre Colin par l’échelle.', {
          r: 1.7,
          ic: 'main',
        });
        await grimpe(recit, scene.e1, true, { garde: 1 });
        await recit.promesse((fini) => recit.ui.voile(true, fini));
        joueur.niveau = {
          y,
          bois: false,
          sol: (x, z) => x > 6.75 && x < 30 && z > 6.75 && z < 11.7,
        };
        await grimpe(recit, scene.e2, true, {
          niv: joueur.niveau,
          x: ECH,
          z: 7.5,
          pas: 2.0,
          vue: 1,
        });
        const o = recit.qui('oudart').pose(7.6, 10.9, [ECH, 8]);
        o.hy = y;
        o.montre?.(false);
        await recit.dit(
          'colin',
          'Baissez la tête, c’est bas. Ah non. Il n’y a encore rien au-dessus.',
        );
        recit.tait();
        colin.va(7.6, 8.0, { a: [-20, 10] });
        await recit.agit([7.3, y + 1.2, 9.2], 'Regarder', 'Avancez jusqu’au bord, avec Colin.', {
          r: 1.5,
          ic: 'oeil',
        });
        joueur.fige([7.5, y + 1.64, 9.2], [-20, y - 5, 13], 1.2);
        await recit.attend(1.9);
        await recit.dit(
          'colin',
          'Vous voyez, là-bas ? C’est la maison de ma mère. D’ici, elle tiendrait dans ma poche.',
        );
        await recit.dits(
          ['oudart', 'Quarante-quatre barreaux.'],
          ['oudart', 'Avant, je ne les comptais pas.'],
        );
        recit.tait();
        joueur.defige(7.7, 9.2);
        await recit.attend(0.4);
        await recit.dit('oudart', 'Restez là, au milieu. Regardez-la pousser autour de vous.');
        recit.tait();
        joueur.regarde(24, y + 2.2, 9.2, 4, 1.4);
        recit.vitesseHeure = 0.42;
        await recit.monte('ch-trib', 1, 15, { eq: 12 });
        recit.vitesseHeure = 0.0032;
        recit.sauvegarde.date(1177, 0.62);
        joueur.niveau = { ...joueur.niveau };
        joueur.releve(joueur.niveau.y);
        await recit.attend(0.8);
        await recit.dit(
          'oudart',
          'Au-dessus, il n’y a plus que la grande voûte, et le toit. C’est là que les murs se mettent à pousser.',
        );
        recit.tait();
        for (let n = 0; ; n++) {
          const r = await recit.choix(
            'oudart',
            n ? 'Alors, on monte plus haut ?' : 'Personne ici n’a jamais bâti si haut. On y va ?',
            ['On y va', 'Pas encore'],
          );
          if (!r) {
            break;
          }

          await recit.dit('oudart', 'Prenez l’air. Il est bon, ici.');
          recit.tait();
          await recit.rejoint('oudart', 'Parlez à Oudart quand vous serez prêt.');
        }

        await recit.dit('colin', 'Je passe devant.');
        recit.tait();
        await recit.attend(0.5);
      },
    },
  ],
};
/** Remet la voûte sur ses cintres après la chute. */
const S_ = (recit) => {
  recit.sauvegarde.ouvrage('ch-vbas', 1, { strike: 0 });
  recit.partie.faits['4ote'] = 0;
};

export default ch;
