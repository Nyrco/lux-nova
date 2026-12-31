import { Ecaille, Echelle, Epure, Marque, Rampe, Tas } from '../objets.js';
import { amene, coups, descendre, eboule, grimpe, touche } from '../gestes.js';
import { OEIL } from '../marche.js';
import { GND } from '../../world/terrain.js';
import { clamp, lerp } from '../../core/util.js';
const { PI, sin, cos, sqrt, acos, random, min, max } = Math;
// Chapitre cinq. Il pleut dans l'église : le mortier frais ne tient pas sans toit. Le toit posé, on
// apprend qu'une voûte
// pousse, et qu'on retient un mur à l'épaule. La clef entre à trente mètres du sol, puis on ôte les
// bois en regardant un fil.
const SOCLE = [15.6, 0.2];
const ECH = 9.4;
const CLEF = 12.5;
const PIED = [21.7, 13.262];
const FIL = [12.5, 4.92];
const BOUT = [11.9, 5.95];
const OGIVES = 0.7265;
const POSEE = 0.7385;
const HT = 0.415; // la grande voûte : ogives montées sans leur clef, puis avec ; dessus de la clef
const BARREAUX = { 24: 'Cent un', 30: 'Cent vingt-cinq', 36: 'Cent cinquante' };
/** La voûte en coupe, telle qu'on la voit du bout ouvert du chœur. */
const coupe = (D) => {
  const S = 5.3;
  const h = D.H - 0.5 - D.yS;
  const rayon = (S * S + h * h) / (2 * S);
  const a1 = acos((rayon - S) / rayon);
  const liste = [];
  for (let i = 0; i <= 14; i++) {
    const angle = (a1 * i) / 14;
    liste.push([5.6, D.yS + sin(angle) * rayon, S - rayon + cos(angle) * rayon]);
  }

  return [liste, liste.map(([x, y, z]) => [x, y, -z])];
};

/**
 * Les arcs qui retiennent les murs : 0 sous le toit des tribunes, 1 à l'épaule, 2 sous la
 * gouttière.
 */
const arcs = (dims, j) => {
  const y0 = [dims.yF - 1.9, dims.yS - 2.15, dims.yS + 2.05][j];
  const dy = j ? 4.7 : 2.9;
  const liste = [];
  for (const s of [-1, 1]) {
    const liste2 = [];
    for (let i = 0; i <= 10; i++) {
      const angle = (1.13 * i) / 10;
      liste2.push([
        5.6, y0 + (dy * sin(angle)) / sin(1.13),
        s * (12.4 - (5.6 * (1 - cos(angle))) / (1 - cos(1.13))),
      ]);
    }

    liste.push(liste2, [
      [5.6, y0, s * 12.4],
      [5.6, y0 + (j ? 2.1 : 1), s * 12.4],
      [5.6, y0 + dy + (j ? 2.7 : 1.1), s * 6.8],
      [5.6, y0 + dy, s * 6.8],
    ]);
  }

  return liste;
};

/** Les arcs tiennent-ils les murs où il faut ? */
const tenus = (s) => (s.choix.arc ?? 1) === 1 || !!s.faits['5arc'];
// ce qu'on grave sur le dessus de la clef : traits dans un carré d'un mètre
const rond = (x, y, rayon, n = 10, a0 = 0, a1 = 2 * PI) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const angle = a0 + ((a1 - a0) * i) / n;
    return [x + rayon * cos(angle), y + rayon * sin(angle)];
  });
const GRAVES = [
  [
    [[-0.05, 0], [0.05, 0]], [[0, -0.07], [0, 0.07]], [[-0.3, 0.16], [-0.2, 0.16]],
    [[-0.3, 0.12], [-0.2, 0.12]], [[-0.25, 0.09], [-0.25, 0.22], [-0.28, 0.18]],
    [[-0.25, 0.22], [-0.22, 0.18]], [[0.2, 0.1], [0.3, 0.1]], [[0.2, 0.16], [0.3, 0.16]],
    rond(0.25, 0.22, 0.025, 7), rond(-0.24, -0.18, 0.055), [[-0.24, -0.24], [-0.24, -0.12]],
    [[0.18, -0.12], [0.32, -0.12], [0.25, -0.24], [0.18, -0.12]], [[-0.04, 0.26], [0.04, 0.3]],
    [[-0.04, 0.3], [0.04, 0.26]], [[-0.05, -0.3], [0, -0.24], [0.05, -0.3]],
  ],
  [
    rond(0, -0.06, 0.17, 14, -2.2, 5.35), rond(-0.075, 0.11, 0.065), rond(0.075, 0.11, 0.065),
    rond(-0.075, 0.11, 0.016, 6), rond(0.075, 0.11, 0.016, 6),
    [[-0.02, 0.06], [0, 0.02], [0.02, 0.06]],
    [[-0.15, 0.19], [-0.1, 0.24], [-0.06, 0.18], [0.06, 0.18], [0.1, 0.24], [0.15, 0.19]],
    [[-0.06, -0.24], [-0.06, -0.3]], [[0.06, -0.24], [0.06, -0.3]], [[-0.22, -0.31], [0.22, -0.31]],
    [[-0.06, -0.08], [0, -0.12], [0.06, -0.08]], [[-0.08, -0.02], [0, -0.06], [0.08, -0.02]],
  ],
];

const ch = {
  titre: { rang: 'Chapitre cinq', nom: 'Le toit et la voûte', image: 'voute' },
  texte:
    'Octobre 1178. Les murs ont fini de monter. Entre eux, il n’y a que le ciel. Ce matin, le ciel est descendu dans l’église.',
  ouvrages: ['ch-fond', 'ch-murs', 'ch-vbas', 'ch-trib', 'ch-haut'],
  pose(recit, i) {
    const monde = recit.monde;
    const sauvegarde = recit.sauvegarde;
    const partie = recit.partie;
    const faits = partie.faits;
    const dims = monde.plan.D;
    const scene = (recit.scene = {});
    partie.prof = 1;
    partie.rude = 0.3;
    partie.bel = i === 2 ? 0.45 : 1;
    sauvegarde.atelier('puits', 'loge', 'forge', 'charpente');
    sauvegarde.ouvrage('ch-fond', 1, { d: 1 });
    for (const id of ['ch-murs', 'ch-trib', 'ch-haut']) {
      sauvegarde.ouvrage(id, 1);
    }

    sauvegarde.ouvrage('ch-vbas', 1, { strike: 1 });
    partie.cour = [0.5, 0.55, 0.5, 0.5, 0.55, 0.55][i];
    sauvegarde.gens({
      tailleurs: [4, 5, 5, 5, 6, 6][i],
      sculpteurs: 0,
      charpentiers: [2, 6, 2, 3, 5, 5][i],
      forgerons: 1,
      verriers: 0,
      manoeuvres: [3, 6, 5, 6, 6, 5][i],
    });
    sauvegarde.date([1178, 1179, 1180, 1180, 1181, 1181][i], [0.8, 0.36, 0.17, 0.31, 0.4, 0.79][i]);
    sauvegarde.reserve({
      pierre: 0.4,
      bois: [0.35, 0.5, 0.3, 0.2, 0.3, 0.2][i],
      chaux: 0.25,
      fer: 0.3,
      plomb: i > 1 ? 0.2 : 0,
      taille: 0.3,
    });
    if (i === 1) {
      sauvegarde.ouvrage('ch-char', 0.2, { eq: 6 });
    }

    if (i > 1) {
      sauvegarde.ouvrage('ch-char', 1);
    }

    if (i > 3 && (partie.choix.arc !== 0 || faits['5arc'])) {
      sauvegarde.ouvrage('ch-arcs', 1);
    }

    if (i === 4) {
      sauvegarde.ouvrage('ch-vout', OGIVES, { eq: 0, strike: 0 });
    }

    if (i === 5) {
      sauvegarde.ouvrage('ch-vout', 1, { eq: 0, strike: 0 });
    }

    recit.meteo(
      [
        { cover: 1, pluie: 1, vent: 0.5 },
        { cover: 0.26, pluie: 0, vent: 0.8 },
        { cover: 0.62, pluie: 0, vent: 0.6 },
        { cover: 1, pluie: 0.85, vent: 0.5 },
        { cover: 0.24, pluie: 0, vent: 0.5 },
        { cover: 0.3, pluie: 0, vent: 0.4 },
      ][i],
    );
    recit.heure([10.5, 9.3, 10.8, 13.6, 9.8, 11.2][i], true);
    recit.vitesseHeure = 0.0032;
    recit.pret();
    recit.suit(new Rampe(monde, { x0: 3.35, x1: 6.55, z0: -1.5, z1: 1.5 }));
    const c = recit.qui('colin', 'colin2');
    const pers = (id, x, z, v, g) => recit.qui(id).pose(x, z, v, g);
    scene.H = dims.H;
    scene.y = dims.yW;
    scene.p = dims.H - 0.62;
    scene.pou = dims.yW + 0.5 + (dims.ridge - dims.yW - 0.52) * 0.36;
    if (i === 0) {
      recit.joueur.pose(8.6, -0.4, [15.6, 6]);
      c.pose(14.7, 8.0, [9, 0]);
      pers('mahaut', 17.5, 8.9, [13, 2]);
      pers('renaud', 14.1, 9.8, [13, 2]);
      pers('oudart', 16.0, 10.3, [14, 6]);
      this.socle(recit);
    }

    if (i === 1) {
      this.haut(recit);
      recit.joueur.pose(8.0, 0.5, [9.4, 6]);
      pers('oudart', 10.3, 2.3, [8, 0.5]);
      pers('mahaut', 7.4, 6.35, [12, 6.3]).hy = scene.y;
      c.pose(10.4, 6.35, [7, 6.3]).hy = scene.y;
      c.vu = 1;
      recit.foule(
        [['charpentier', 12.2, -6.3, [20, -6.3]], ['charpentier', 11.0, -6.3, [20, -6.3]]],
        null,
        'h',
      );
      for (const id of ['h0', 'h1']) {
        recit.personnages[id].hy = scene.y;
      }
    }

    if (i === 2) {
      const sol = GND;
      const [x, z] = PIED;
      recit.joueur.pose(17.4, 19.6, [21, 14]);
      pers('renaud', x - 1.6, z + 1.1, [x, z]);
      scene.ec = [
        [0, 0.74, 0.62, 0.34, 0], [-0.95, 0.42, 0.4, 0.26, 0.3], [0.86, 0.36, 0.46, 0.24, 0.7],
        [0.5, 1.36, 0.34, 0.2, 0.5],
      ].map(([u, y, largeur, hauteur, e]) =>
        recit.suit(
          new Ecaille(
            monde,
            [x + u, sol + y, z + (y > 1.3 ? -0.15 : 0.004)],
            [1, 0],
            [0, 1],
            largeur,
            hauteur,
            {
              seed: e,
            },
          ),
        ),
      );
      scene.tr = recit
        .suit(
          new Ecaille(monde, [x, sol + 0.62, z + 0.008], [1, 0], [0, 1], 0.245, 0.145, { noir: 1 }),
        )
        .montre(false);
      scene.mi = recit
        .suit(
          new Tas(monde, {
            rx: 0.62,
            rz: 0.2,
            h: 0.09,
            a: [0.5, 0.4, 0.24],
            b: [0.72, 0.6, 0.38],
            part: 0.7,
            seed: 4,
          }),
        )
        .pose(x - 0.1, sol + 0.005, z + 0.22, 0);
      for (const [u, v, a, e] of [
        [-0.55, 0.42, 0.3, 0], [-0.2, 0.52, 1.4, 0.1], [0.28, 0.44, 2.3, -0.1],
        [0.62, 0.3, 0.9, 0.06], [-0.85, 0.26, 2.9, 0],
      ]) {
        recit.chose('eclat').pose(x + u, sol + 0.02, z + v, a, e, e);
      }

      scene.b = recit.chose('bloc').sol(x + 1.9, z + 2.1, 0.3, 0.13);
      scene.t = recit.chose('blocTendre').sol(x + 2.7, z + 2.3, -0.2, 0.13);
    }

    if (i === 3) {
      recit.joueur.pose(9.4, 0.3, [14, 0]);
      pers('oudart', 13.3, 0.55, [10, 0.4]);
      pers('perrin', 16.8, 1.0, [13, 0]);
      c.pose(15.2, -1.2, [13, 0]);
      pers('thibaud', 18.0, -2.4, [14, 0]);
    }

    if (i === 4) {
      this.haut(recit);
      const y = scene.p;
      recit.joueur.pose(8.2, -0.6, [12, -2.4]);
      pers('oudart', 8.6, 2.6, [9.4, 0]);
      pers('renaud', 13.9, -2.9, [12, -2]);
      if (partie.choix.colin !== 1) {
        c.pose(10.3, 3.2, [8.6, 1]);
      }

      for (const x of [9.35, 15.65]) {
        recit.chose('passerelle').pose(x, y, 0, 0);
      }

      scene.e3 = recit.suit(new Echelle(monde, [8.3, y - 2.6, 1.75], [8.3, y, 0.72]));
      scene.pl = [CLEF, scene.pou, 0];
      scene.cd = recit.corde(0.016, 10);
      scene.cd2 = recit.corde(0.016, 10);
      scene.lo = recit.chose('louve');
      scene.b = recit.chose('clef');
      if (faits['5clef']) {
        this.pend(recit);
      } else {
        for (const z of [-2.75, -1.95]) {
          recit.chose('rondin').pose(CLEF, 0, z, PI / 2);
        }

        this.repose(recit);
      }

      scene.gr = faits['5clef'] ? this.grave(recit, partie.choix.clef, dims.H + 1.25) : [];
      this.la(recit);
    }

    if (i === 5) {
      recit.joueur.pose(8.8, 1.4, [12.5, 4.6]);
      c.pose(13.4, 4.0, [12.4, 4.9]);
      pers('oudart', 13.3, -0.5, [9, 1]);
      pers('thibaud', 6.9, 2.4, [12, 2]);
      pers('mahaut', 14.6, 0, [12, 0]).hy = scene.p;
      pers('renaud', 7.9, -2.6, [12, 0]);
      pers('perrin', 9.0, -3.7, [12, 0]);
      recit.foule(
        [
          ['macon', 7.0, -1.2, [12, 0]], ['manoeuvre', 6.9, 4.3, [12, 0]],
          ['tailleur', 7.8, 5.2, [12, 0]], ['femme', 7.2, -4.4, [12, 0]],
        ],
        null,
        'f',
      );
      this.fil(recit);
    }
  },
  apres(recit) {
    const partie = recit.partie;
    if (!tenus(partie)) {
      partie.faits['5arc'] = 1;
    }

    ch.pose(recit, 5);
    recit.sauvegarde.ouvrage('ch-vout', 1, { strike: 1 });
    recit.scene.cache?.();
    recit.joueur.pose(8.4, 0.4, [22, 4]);
    recit.personnages.mahaut.pose(9.6, -2.2, [14, 0]);
    recit.personnages.mahaut.hy = 0;
    recit.personnages.oudart.pose(13.2, 1.4, [9, 0]);
  },
  promenade(recit) {
    recit.cause('oudart', [
      'Restez dessous tant que vous voulez. Elle est payée.',
      'Je ne suis pas monté. Mais c’est mon mortier, là-haut.',
    ]);
    recit.cause('mahaut', [
      'D’ici, personne ne verra mon toit. C’est très bien. Il est fait pour ça.',
    ]);
    recit.cause('thibaud', [
      'Depuis qu’il ne pleut plus ici, je prie beaucoup mieux.',
      'Quarante fenêtres, et du vent dans toutes. Il faudra y penser.',
    ]);
    recit.cause(
      'colin',
      recit.partie.choix.colin === 1
        ? ['La clef, je l’ai tenue. De mes mains. Je les ai regardées tout le temps.']
        : ['Un jour, je remonterai. J’ai le temps.'],
    );
  },

  // ── Mises en place ─────────────────────────────────────────────────────────
  /** Le socle de l'autel, monté du matin, et son mortier qui coule. */
  socle(recit) {
    const [x, z] = SOCLE;
    const scene = recit.scene;
    recit
      .suit(
        new Tas(recit.monde, {
          rx: 1.5,
          rz: 1.0,
          h: 0.016,
          a: [0.62, 0.6, 0.54],
          b: [0.8, 0.78, 0.72],
          part: 0.2,
          seed: 9,
        }),
      )
      .pose(x + 0.1, 0.004, z + 0.15, 0);
    for (let i = 0; i < 4; i++) {
      for (const e of [-1, 1]) {
        recit.chose('bloc').pose(x + (i - 1.5) * 0.485, 0.13, z + e * 0.175, 0);
      }
    }

    for (let i = 0; i < 3; i++) {
      for (const e of [-1, 1]) {
        const o = recit.chose('bloc').pose(x + (i - 1) * 0.485, 0.405, z + e * 0.175, 0);
        if (i === 0 && e > 0) {
          scene.s = o;
        }
      }
    }
  },
  /** L'échelle d'en bas, celle d'en haut, et leur palier. */
  haut(recit) {
    const scene = recit.scene;
    const monde = recit.monde;
    scene.e1 = recit.suit(new Echelle(monde, [ECH, 0, 3.9], [ECH, 3.6, 4.85]));
    if (recit.partie.sc === 1) {
      scene.e2 = recit.suit(new Echelle(monde, [ECH, scene.y - 2.6, 4.5], [ECH, scene.y, 5.3]));
      for (const z of [4.15, 4.5]) {
        recit.chose('planche').pose(ECH, scene.y - 2.65, z, 0);
      }
    }
  },
  /** La clef sur ses rondins, puis pendue au-dessus de son trou. */
  repose(recit) {
    const scene = recit.scene;
    scene.b.pose(CLEF, 0.5, -2.35, 0);
    for (const q of [scene.lo, scene.cd, scene.cd2]) {
      q.montre(false);
    }
  },
  pend(recit) {
    const scene = recit.scene;
    const y = scene.H + 1.25;
    scene.b.pose(CLEF, y, 0, 0);
    scene.lo.montre(true).pose(CLEF, y + HT + 0.01, 0, 0);
    scene.cd.montre(true).tend(scene.pl, [CLEF, y + HT + 0.67, 0], 0);
    scene.cd2.montre(true).tend(scene.pl, [19.4, scene.H + 0.7, -1.4], 0);
  },
  /** Grave le dessus de la clef. y : hauteur de la pierre si elle est pendue. */
  grave(recit, j, y = 0) {
    const liste = GRAVES[j];
    if (!liste) {
      return [];
    }

    const o = y ? [CLEF, recit.scene.H + HT + 0.001, 0] : [CLEF, 0.5 + HT + 0.001, -2.35];
    const a = y ? [0, 0, 1] : [-1, 0, 0];
    const h = y ? [1, 0, 0] : [0, 0, 1];
    return liste.map((l) => {
      const m = recit.suit(new Marque(recit.monde, [l], o, a, [0, 1, 0], 0.009, h));
      if (y) {
        m.decale(0, y - recit.scene.H, 0);
      }

      return m;
    });
  },
  /** Qui attend là-haut, de l'autre côté du trou. */
  la(recit) {
    const scene = recit.scene;
    const colin = recit.partie.choix.colin;
    if (colin == null) {
      return;
    }

    const A = (scene.A = colin === 1 ? recit.personnages.colin : recit.qui('hugues'));
    A.hy = scene.p;
    A.pose(13.85, 0, -PI / 2);
    A.salue = 0;
  },
  /** Le fil à plomb pendu le long de la pile, et la croix qu'il touche. k.ec : où il va. */
  fil(recit) {
    const scene = recit.scene;
    const D = recit.monde.plan.D;
    const [x, z] = FIL;
    recit.suit(
      new Marque(
        recit.monde,
        [[[-0.075, 0], [0.075, 0]], [[0, -0.075], [0, 0.075]]],
        [x, 0.002, z],
        [1, 0, 0],
        [0, 1, 0],
        0.007,
        [0, 0, 1],
      ),
    );
    scene.bob = recit.chose('plombG');
    scene.cd = recit.corde(0.004, 4);
    Object.assign(scene, { e: 0, ec: 0, am: 0, tf: 0 });
    const met = (dt) => {
      scene.tf += dt;
      scene.e += (scene.ec - scene.e) * min(1, dt * 1.3);
      scene.am *= 1 - min(1, dt * 0.55);
      const q = scene.e + scene.am * sin(scene.tf * 2.6);
      scene.bob.pose(x, 0.243, z + q, 0);
      scene.cd.tend([x, D.yS - 0.5, z], [x, 0.243, z + q], 0);
    };

    met(0);
    recit.chaque(met);
    scene.cache = () => {
      scene.bob.montre(false);
      scene.cd.montre(false);
    };
  },
  /**
   * Les mains du maître sur Colin : 0 à la ceinture, 1 aux épaules, 2 à la tête. v : de 0 (loin) à
   * 1 (posées).
   */
  tient(recit, j, v) {
    const point = recit.personnages.colin.p;
    const y = [0.99, 1.31, 1.57][j];
    const e = [0.185, 0.155, 0.075][j];
    const b = [0.1, 0.155, 0.16][j];
    const X = point.x - b - 0.34 * (1 - v);
    const Y = y - 0.3 * (1 - v);
    const dn = j ? [0.45, 1, 0] : [1, 0.15, 0];
    const ax = j ? 1 : 0;
    return {
      d: { g: [X, Y, point.z + e], ax: ax ? [0, 0, -1] : [0, 1, 0], dn, ouv: 1 },
      g: { g: [X, Y, point.z - e], ax: ax ? [0, 0, 1] : [0, 1, 0], dn, ouv: 1 },
    };
  },
  /** Colin glisse du bord du mur, et le maître le rattrape. */
  async rattrape(recit) {
    const scene = recit.scene;
    const colin = recit.personnages.colin;
    const joueur = recit.joueur;
    const y = scene.y;
    const x = colin.x;
    const z0 = colin.z;
    colin.pres = true;
    colin.vu = 0;
    colin.salue = 0;
    recit.but(null);
    recit.jeu.son('gravier');
    joueur.fige([x - 0.15, y + 1.4, 6.4], [x + 0.02, y + 0.18, 7.62], 0.4);
    colin.fait('pend');
    colin.p.a = colin.a1 = PI;
    colin.humeur = -0.9;
    colin.vise = [x - 0.1, y + 1.4, 6.4];
    await recit.anime(
      0.36,
      (v) => {
        colin.p.z = lerp(z0, 7.55, min(1, v * 1.5));
        colin.hy = lerp(y + 0.2, y - 1.02, v * v);
      },
      false,
    );
    recit.jeu.son('choc');
    recit.monde.shake = 0.3;
    recit.crie('colin', 'Maître !', 1.8);
    await recit.attend(0.35);
    await recit.toc('Le retenir', 'main');
    let v = 0;
    let u = 0;
    const mains = () => {
      const X = colin.p.x + 0.13;
      const Y = colin.p.y + 1.74;
      const Z = colin.p.z - 0.42;
      const r = 1 - v;
      return {
        g: {
          g: [X + 0.04 * r, Y - 0.06 + 0.22 * r, Z - 0.42 * r],
          ax: [0, 0.9, -0.4],
          dn: [0, -0.4, 1],
        },
        d: {
          g: [X - 0.05, Y - 0.19 + 0.34 * r, Z - 0.02 - 0.46 * r],
          ax: [0, 0.8, -0.5],
          dn: [0.35, -0.4, 1],
        },
      };
    };

    recit.mainsScene = mains;
    await recit.anime(0.22, (avancee) => {
      v = avancee;
    });
    recit.jeu.son('prend');
    recit.monde.shake = 0.12;
    await recit.attend(0.25);
    await recit.tiens('Le remonter', 'main', (dt, p) => {
      const a = u;
      u = clamp(u + dt * (p ? 0.46 : -0.1));
      colin.hy = lerp(y - 1.02, y - 0.3, u);
      colin.p.z = lerp(7.55, 7.36, u);
      if (Math.floor(u * 3) > Math.floor(a * 3)) {
        recit.jeu.son('grince');
      }

      return u >= 1;
    });
    joueur.fige([x - 1.15, y + 1.5, 6.25], [x + 0.1, y + 0.75, 6.6], 0.7);
    const h0 = colin.hy;
    await recit.attend(0.2);
    colin.fait('prie');
    await recit.anime(0.5, (avancee) => {
      colin.hy = lerp(h0, y, avancee);
      colin.p.z = lerp(7.36, 6.62, avancee);
      v = 1 - avancee;
    });
    recit.mainsScene = null;
    colin.vise = null;
    colin.humeur = 0;
    colin.p.a = colin.a1 = PI + 0.5;
    await recit.attend(1.2);
  },
  /** Les coups des charpentiers, tout là-haut, puis la poussière qui descend. */
  async coins(recit, a, b, nombre = 4) {
    const w = recit.partie.works['ch-vout'];
    const monde = recit.monde;
    const H = recit.scene.H;
    for (let i = 0; i < nombre; i++) {
      recit.jeu.son('maillet');
      const strike = w.strike;
      recit.anime(0.3, (v) => {
        w.strike = lerp(strike, lerp(a, b, (i + 1) / nombre), v);
      });
      for (let j = 0; j < 5; j++) {
        monde.fx.puff(
          CLEF + (random() - 0.5) * 7,
          H - 1.2 - random() * 3,
          (random() - 0.5) * 7,
          0.16,
          [0.78, 0.73, 0.63],
          [0, -1.4, 0],
          2.4,
        );
      }

      await recit.attend(0.55);
    }
  },
  scenes: [
    // ── Il pleut dans l'église ───────────────────────────────────────────────
    async (recit) => {
      const partie = recit.partie;
      const scene = recit.scene;
      const monde = recit.monde;
      const joueur = recit.joueur;
      const [x, z] = SOCLE;
      await recit.attend(1.0);
      recit.crie('colin', 'Par ici, maître ! Sous la petite voûte, il fait sec !', 3.4);
      await recit.rejoint('colin', 'Courez vous mettre à l’abri avec les autres.');
      await recit.dits(
        ['colin', 'Il pleut dans l’église. Le chanoine dit que c’est un signe.'],
        ['mahaut', 'Oui. C’est signe qu’il manque un toit.'],
        [
          'renaud',
          'J’ai posé le socle de l’autel ce matin. Venez voir ce qu’il en reste.',
          { montre: [x, 0.5, z] },
        ],
      );
      recit.tait();
      recit.personnages.renaud.va(x - 1.7, z + 1.2, { a: [x, z + 0.4], vite: 1 });
      await recit.prend(
        scene.s,
        'Soulever la pierre',
        'Allez sous la pluie, et soulevez la pierre du bord.',
      );
      recit.jeu.son('sable');
      for (let i = 0; i < 4; i++) {
        monde.fx.puff(x - 0.48, 0.3, z + 0.2, 0.1, [0.88, 0.86, 0.8], [0, -0.5, 0], 0.8);
      }

      await recit.dits(
        ['renaud', 'Elle devrait être prise. Elle vient toute seule.'],
        [
          'renaud',
          'La pluie a bu le mortier avant qu’il durcisse. Le blanc, par terre, c’est lui.',
        ],
      );
      recit.apprend('pluie');
      recit.tait();
      await recit.depose(
        [x - 0.485, 0.405, z + 0.175],
        'Reposer la pierre',
        'Reposez-la. Demain, il faudra tout refaire.',
        { r: 1.9 },
      );
      recit.personnages.renaud.va(14.1, 9.5, { a: [15, 4], vite: 1 });
      await recit.rejoint('oudart', 'Retournez vous abriter. Oudart a une question.');
      await recit.dits(
        [
          'oudart',
          'Il nous faut une voûte, et il nous faut un toit. Dans quel ordre, c’est à vous de le dire.',
        ],
        ['renaud', 'Une voûte, c’est de la pierre. La pluie ne passe pas au travers.'],
        ['mahaut', 'Dans un toit, il n’y a que du bois et du plomb. Pas de mortier.'],
      );
      recit.tait();
      const r = await recit.un(
        [
          { qui: recit.personnages.mahaut, nom: 'Le toit d’abord', cle: 0, ic: 'parle' },
          { qui: recit.personnages.renaud, nom: 'La voûte d’abord', cle: 1, ic: 'parle' },
        ],
        'Toit ou voûte ? Dites-le à qui doit commencer.',
      );
      recit.but(null);
      partie.choix.toit = r;
      if (!r) {
        recit.val('temps', 1);
        await recit.dits(
          ['mahaut', 'Alors donnez-moi l’hiver. Le bois se coupe quand il dort.'],
          ['renaud', 'Et moi, j’attendrai au sec. Ça me changera.'],
        );
        recit.tait();
        await recit.attend(0.4);
        return;
      }

      recit.val('temps', -2);
      await recit.dit('renaud', 'Bien. On va voir qui commande, ici.');
      await recit.ellipse(
        'Au printemps, Renaud commence par le fond du chœur. Il pleut tout le mois d’avril, et la moitié de mai.',
        async () => {
          await recit.jeu.prepare(['ch-vout']);
          recit.sauvegarde.date(1179, 0.37);
          recit.sauvegarde.ouvrage('ch-vout', 0.16, { eq: 0, strike: 0 });
          recit.pret();
          joueur.pose(17.2, 1.0, [27, 0]);
          recit.personnages.renaud.pose(20.2, 1.5, [27, 0]);
          recit.personnages.mahaut.pose(18.7, -2.2, [27, 0]);
          for (const id of ['colin', 'oudart']) {
            recit.sort(id);
          }

          for (const [a, b, c] of [
            [25.6, 0.9, 0.3], [26.8, -1.2, 1.4], [28.2, 0.4, 2.2], [24.9, -0.6, 0.8],
          ]) {
            recit.chose('voussoir').sol(a, b, c, 0.13);
          }
        },
      );
      joueur.fige([17.2, OEIL, 1.0], [27, 7.5, 0], 1.2);
      await recit.attend(1.1);
      recit.jeu.son('craque');
      const chute = eboule(recit, [27.4, scene.H - 5, 0.2], [1.2, 1.4], 4, 0.5);
      await recit.attend(3.6);
      chute();
      joueur.defige(17.2, 1.0);
      await recit.dits(
        ['renaud', 'Le jour, je la monte. La nuit, la pluie la descend.'],
        ['mahaut', 'Prêtez-moi vos murs une saison. Je vous les rendrai secs.'],
      );
      recit.tait();
      await recit.attend(0.4);
    },
    // ── Tout en haut du mur ──────────────────────────────────────────────────
    {
      ouvrages: ['ch-char'],
      travail: 'charpente',
      avant:
        'Au printemps, les grands triangles de chêne montent un par un. À Cantorbéry, dit-on, le maître Guillaume est tombé de sa voûte. Mahaut a fait doubler toutes les cordes.',
      async fait(recit) {
        delete recit.partie.works['ch-vout'];
      },
      async joue(recit) {
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        const y = scene.y;
        const colin = recit.personnages.colin;
        await recit.attend(0.5);
        await recit.dit('oudart', 'Mahaut vous attend là-haut. Moi, mes genoux ont voté contre.');
        recit.tait();
        await recit.agit([ECH, 1.3, 4.1], 'Monter', 'Montez rejoindre Mahaut par l’échelle.', {
          r: 1.7,
        });
        await grimpe(recit, scene.e1, true, { garde: 1 });
        await recit.promesse((fini) => recit.ui.voile(true, fini));
        joueur.niveau = {
          y,
          bois: true,
          sol: (X, Z) => X > 6.95 && X < 11.4 && Z > 5.72 && Z < 6.98,
        };
        joueur.releve(y);
        await grimpe(recit, scene.e2, true, {
          niv: joueur.niveau,
          x: 8.9,
          z: 6.3,
          pas: 0.98,
          vue: 1,
        });
        joueur.regarde(20, y + 1.2, 6.2, 1.6, 2);
        await recit.dit('mahaut', 'Ici, on regarde ses mains. Jamais ses pieds.');
        recit.apprend('mains');
        await recit.dit(
          'colin',
          BARREAUX[scene.H] + ' barreaux ! Je l’avais dit, maître, que je monterais tout en haut.',
        );
        await recit.dit('mahaut', 'Restez contre moi. Mes triangles arrivent par l’autre bout.');
        recit.tait();
        joueur.fige([7.5, y + OEIL, 6.3], [22, y + 2.3, 3.2], 1.2);
        colin.pose(8.6, 6.8, [20, 6]);
        recit.vitesseHeure = 0.42;
        await recit.monte('ch-char', 0.505, 13, { eq: 8 });
        recit.vitesseHeure = 0.0032;
        recit.sauvegarde.date(1179, 0.52);
        await recit.attend(0.5);
        joueur.defige(8.3, 6.3);
        const [X, Z] = BOUT;
        const ch0 = recit.chose('cheville').pose(X, y + 0.42, Z, 0);
        await recit.dit('mahaut', 'Le dernier attend sa cheville. À vous, maître.', {
          montre: [X, y + 0.7, Z],
        });
        recit.tait();
        await recit.agit(
          [X - 0.3, y + 0.7, Z + 0.1],
          'Prendre le maillet',
          'Enfoncez la cheville du dernier triangle.',
          { r: 1.9, ic: 'frappe' },
        );
        await coups(recit, [X, y + 0.78, Z], 3, 'Trois coups, bien droits.', {
          sol: y,
          a: -PI / 2 + 0.25,
          d: 0.92,
          h: 1.6,
          fn: (j) => {
            ch0.pose(X, y + 0.42 - 0.095 * (j + 1), Z, 0);
          },
        });
        await recit.dits(
          ['colin', 'Celle-là ne bougera plus de trois cents ans.'],
          ['mahaut', 'Quatre cents.'],
        );
        recit.tait();
        colin.va(10.3, 6.92, { a: 0 });
        await recit.dit(
          'colin',
          'Là, en bas, c’est ma mère ! Elle me fait signe. Attendez, je lui réponds.',
          { vise: [11, GND, 60] },
        );
        recit.tait();
        colin.fait('acclame');
        colin.vu = 0;
        await recit.attend(1.5);
        await ch.rattrape(recit);
        await recit.dits(
          ['colin', 'J’ai regardé mes pieds.'],
          ['mahaut', 'Et alors ?'],
          ['colin', 'Ils étaient très loin.'],
        );
        recit.tait();
        await recit.attend(0.6);
      },
    },
    // ── La pierre tendre s'ouvre ─────────────────────────────────────────────
    {
      si: (recit) => recit.partie.choix.pierre === 0,
      avant:
        'Dix hivers ont passé sur le pied des murs. Un matin de dégel, Renaud longe le chœur en laissant traîner sa main sur la pierre, comme on flatte un vieux cheval.',
      async joue(recit) {
        const partie = recit.partie;
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        const [x, z] = PIED;
        const sol = GND;
        await recit.rejoint('renaud', 'Rejoignez Renaud, au pied du mur sud.');
        await recit.dit('renaud', 'Passez la main là, maître. Sans appuyer.', {
          montre: [x, sol + 0.8, z],
        });
        recit.tait();
        await recit.agit([x, sol + 0.8, z + 0.3], 'Toucher la pierre', 'Touchez le bas du mur.', {
          r: 1.8,
        });
        recit.but(null);
        joueur.fige([x + 0.05, sol + 1.36, z + 1.05], [x, sol + 0.66, z], 0.7);
        await recit.attend(0.6);
        const e = recit
          .chose('eclat')
          .pose(x + 0.02, sol + 0.76, z + 0.02, 0, PI / 2, 0)
          .montre(false);
        touche(recit, x + 0.02, sol + 0.78, z + 0.06, [0, -1], 0.7);
        await recit.attend(0.95);
        e.montre(true);
        recit.jeu.son('gravier');
        let v = 0;
        let Y = sol + 0.76;
        const st = recit.chaque((dt) => {
          v += 9.8 * dt;
          Y = max(sol + 0.05, Y - v * dt);
          e.pose(
            x + 0.04,
            Y,
            z + 0.05 + (sol + 0.76 - Y) * 0.35,
            0.6,
            ((PI / 2) * (Y - sol)) / 0.76,
            0,
          );
        });
        for (let i = 0; i < 5; i++) {
          monde.fx.puff(
            x + (random() - 0.5) * 0.3,
            sol + 0.6,
            z + 0.08,
            0.12,
            [0.74, 0.64, 0.46],
            [0, -0.4, 0.2],
            0.9,
          );
        }

        await recit.attend(1.4);
        st();
        joueur.defige(x + 0.05, z + 1.5);
        await recit.dits(
          [
            'renaud',
            'C’est de la tendre. Elle a les pieds dans l’eau, et le gel l’ouvre comme une noix.',
          ],
          [
            'renaud',
            'On change tout le bas du mur, bloc par bloc. Choisissez-moi le premier.',
            { montre: [x + 2.3, sol + 0.3, z + 2.2] },
          ],
        );
        recit.tait();
        scene.tr.montre(true);
        scene.ec[0].montre(false);
        for (;;) {
          const r = await recit.un(
            [
              { ou: scene.b, nom: 'Prendre la blanche', cle: 1 },
              { ou: scene.t, nom: 'Prendre la jaune', cle: 0 },
            ],
            'Quelle pierre mettez-vous au pied du mur ?',
            [x + 2.3, sol + 0.9, z + 2.2],
          );
          if (r) {
            break;
          }

          recit.jeu.son('mat');
          await recit.dit(
            'renaud',
            'Celle-là ? C’est la sœur de l’autre. Elle aussi, elle a soif.',
          );
          recit.tait();
        }

        recit.but(null);
        recit.jeu.son('clair');
        recit.tient(scene.b);
        await recit.agit(
          [x, sol + 0.62, z + 0.3],
          'Poser la pierre',
          'Glissez-la dans le trou du mur.',
          {
            r: 1.8,
            ic: 'pose',
          },
        );
        recit.but(null);
        recit.lache();
        joueur.fige([x + 0.05, sol + 1.4, z + 1.2], [x, sol + 0.6, z], 0.6);
        await amene(recit, scene.b, [x, sol + 0.62, z + 0.12], 0, 0.8, { arc: 0.06 });
        await coups(
          recit,
          [x, sol + 0.64, z + 0.3],
          2,
          'Deux coups, pour la mettre au nu du mur.',
          {
            a: 0,
            h: 1.34,
            d: 0.95,
            fn: (i) => {
              scene.b.pose(x, sol + 0.62, z + 0.12 - 0.115 * (i + 1), 0);
            },
          },
        );
        scene.tr.montre(false);
        partie.choix.pied = 1;
        recit.val('temps', -1);
        recit.val('solide', 1);
        await recit.dit('renaud', 'Celle-ci, vos petits-enfants s’assoiront dessus.');
        recit.tait();
        await recit.attend(0.5);
      },
    },
    // ── L'épaule ─────────────────────────────────────────────────────────────
    {
      ouvrages: ['ch-char', 'ch-arcs'],
      travail: 'plomb',
      avant:
        'Le toit est couvert jusqu’au dernier clou. Depuis Pâques, il pleut tous les jours, et personne ne s’en plaint : il pleut dehors.',
      async joue(recit) {
        const partie = recit.partie;
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        const dims = monde.plan.D;
        const colin = recit.personnages.colin;
        const perrin = recit.personnages.perrin;
        await recit.attend(0.9);
        await recit.rejoint('oudart', 'Oudart vous attend au milieu du chœur.');
        await recit.dits(
          ['oudart', 'Écoutez-la. Elle cherche par où entrer.'],
          [
            'oudart',
            'Avant de monter la grande voûte, je veux vous montrer ce qu’elle va nous faire.',
          ],
          ['oudart', 'Perrin, Colin. Faites la voûte.'],
        );
        recit.tait();
        recit.personnages.oudart.va(15.25, -2.0, { a: 0 });
        colin.salue = perrin.salue = 0;
        colin.vu = perrin.vu = 0;
        colin.va(14.55, 0, { a: PI / 2, geste: 'butte' });
        joueur.fige([14.9, 1.5, 3.1], [15.15, 1.05, 0], 1.1);
        await perrin.va(15.8, 0, { a: -PI / 2, geste: 'butte' });
        await recit.attend(0.5);
        await recit.dit('perrin', 'Je fais la moitié lourde.');
        await recit.dit(
          'oudart',
          'Deux moitiés qui tombent l’une sur l’autre. Elles se tiennent, et elles poussent.',
        );
        recit.tait();
        let gl = 1;
        recit.chaque((dt) => {
          if (gl && colin.p.x > 13.95 && colin.geste === 'cede') {
            const d = dt * 0.1;
            colin.p.x -= d;
            perrin.p.x -= d;
          }
        });
        colin.fait('cede');
        colin.humeur = -0.3;
        recit.crie('colin', 'Je glisse !', 2.2);
        await recit.attend(1.3);
        joueur.defige(13.0, 2.3);
        await recit.un(
          [{ qui: colin, nom: 'Tenir Colin', cle: 1, ic: 'main', r: 2.1 }],
          'Colin recule. Passez derrière lui et tenez-le.',
          colin,
        );
        recit.but(null);
        colin.pres = true;
        gl = 0;
        const cx = colin.p.x;
        const px = cx + 1.24;
        joueur.fige([cx - 1.05, 1.68, 0.5], [cx + 0.42, 1.2, -0.07], 0.7);
        await recit.attend(0.6);
        const DIT = ['Pas là ! Je casse en deux !', null, 'Pas la tête ! Elle me sert !'];
        const TENU = ['casse', 'butte', 'nuque'];
        const AV = [0.2, 0, 0.12];
        for (;;) {
          recit.bonRang = 1;
          const j = await recit.parmi(
            [
              { nom: 'La ceinture', cle: 0 },
              { nom: 'Les épaules', cle: 1 },
              { nom: 'La tête', cle: 2 },
            ],
            'Où posez-vous les mains ?',
          );
          recit.bonRang = null;
          recit.but(null);
          let v = 0;
          recit.mainsScene = () => ch.tient(recit, j, v);
          await recit.anime(0.38, (avancee) => {
            v = avancee;
          });
          recit.jeu.son('prend');
          colin.fait(TENU[j]);
          const x0 = perrin.p.x;
          await recit.anime(0.35, (avancee) => {
            perrin.p.x = lerp(x0, px - AV[j], avancee);
          });
          if (j === 1) {
            colin.humeur = 0.5;
            await recit.attend(0.9);
            await recit.dits(
              ['perrin', 'Je pousse, pourtant.'],
              ['oudart', 'À l’épaule, là où le bras commence. Ni plus bas, ni plus haut.'],
            );
            recit.apprend('poussee');
            await recit.dit('colin', 'Je peux arrêter d’être une voûte ?');
            recit.tait();
            await recit.anime(0.35, (avancee) => {
              v = 1 - avancee;
            });
            recit.mainsScene = null;
            break;
          }

          await recit.dit('colin', DIT[j]);
          recit.tait();
          await recit.anime(0.35, (avancee) => {
            v = 1 - avancee;
          });
          recit.mainsScene = null;
          colin.fait('cede');
          await recit.anime(0.3, (avancee) => {
            perrin.p.x = lerp(px - AV[j], px, avancee);
          });
        }

        for (const acteur of [colin, perrin]) {
          acteur.pres = false;
          acteur.salue = 1;
          acteur.vu = 1;
          acteur.fait('repos');
        }

        colin.va(14.2, -1.6);
        perrin.va(16.4, 1.0);
        joueur.defige(cx - 1.0, 0.6);
        recit.meteo({ cover: 0.66, pluie: 0, vent: 0.5 });
        await recit.dit(
          'oudart',
          'Venez dehors, maître. Les murs, c’est Colin. Et personne ne les tient.',
        );
        recit.tait();
        const e = dims.H / 30;
        const W = [6.25 - 23.2 * e, 14.2 + max(0, dims.H - 30) * 0.5];
        const V = [9, 17.6 * e, 4.2];
        const pl = (u, v) => [W[0] + 0.93 * u + 0.36 * v, W[1] - 0.36 * u + 0.93 * v];
        const OU = pl(1.7, 1.6);
        const TH = pl(2.9, 1.9);
        recit.personnages.oudart.accompagne();
        recit.personnages.thibaud.va(...TH, { a: W, vite: 1 });
        await recit.agit(
          [W[0], GND + 1.3, W[1]],
          'Regarder le chœur',
          'Sortez, et regardez le chœur depuis la vieille église.',
          { r: 2.0, ic: 'oeil' },
        );
        recit.but(null);
        recit.personnages.oudart.va(...OU, { a: W, vite: 1 });
        const eV = recit.suit(new Epure(monde, coupe(dims), 0.1));
        joueur.fige([W[0], GND + OEIL, W[1]], V, 1.3);
        await recit.attend(1.0);
        recit.anime(2.2, (v) => {
          eV.jusqua(lerp(dims.yS / (dims.H + 0.3), 1, v));
        });
        await recit.dit('oudart', 'Le chœur, coupé comme un pain. La voûte ira là, sous le toit.', {
          libre: 1,
        });
        await recit.dit(
          'oudart',
          'Elle poussera les deux murs dehors. Où est-ce qu’on les retient ?',
          {
            libre: 1,
          },
        );
        recit.tait();
        const liste = [];
        const table = {};
        let J = -1;
        for (;;) {
          recit.bonRang = 1;
          const j = await recit.parmi(
            [
              { nom: 'En bas', cle: 0 },
              { nom: 'Au milieu', cle: 1 },
              { nom: 'Tout en haut', cle: 2 },
            ],
            'Où l’arc appuie-t-il le mur ?',
          );
          recit.bonRang = null;
          recit.but(null);
          if (j !== J) {
            const o = liste[J];
            if (o) {
              recit.anime(0.5, (v) => {
                o.jusqua(1, 1 - v);
              });
            }

            J = j;
            const n = (liste[j] ||= recit.suit(new Epure(monde, arcs(dims, j), 0.1)));
            const y0 = [dims.yF - 1.9, dims.yS - 2.15, dims.yS + 2.05][j];
            recit.jeu.son('silence');
            await recit.anime(1.4, (v) => {
              n.jusqua(lerp(y0 / (n.hi + 0.3), 1, v));
            });
            if (!table[j]) {
              table[j] = 1;
              await recit.dit(
                j === 1 ? 'oudart' : 'thibaud',
                [
                  'Cachés sous le petit toit ? Personne ne les verra. Le chapitre va adorer.',
                  'Des arcs en l’air, par-dessus le petit toit. Personne ici n’a jamais fait ça.',
                  'Si haut ? On dirait qu’on tient le mur par son chapeau.',
                ][j],
                { libre: 1 },
              );
              recit.tait();
            }
          }

          const r = await recit.choix(
            null,
            ['En bas', 'Au milieu', 'Tout en haut'][j] + '. On bâtit les arcs là ?',
            ['Oui, on appuie là', 'Je regarde encore'],
          );
          if (!r) {
            break;
          }
        }

        partie.choix.arc = J;
        recit.anime(0.8, (v) => {
          eV.jusqua(1, 1 - v);
          liste[J].jusqua(1, 1 - v);
        });
        await recit.attend(0.9);
        const la = () => {
          for (const [id, q] of [['oudart', OU], ['thibaud', TH]]) {
            const A = recit.personnages[id];
            A.route = null;
            A.pose(...q, W);
          }

          joueur.pose(W[0], W[1], [6, 6]);
          recit.meteo({ cover: 0.3, pluie: 0, vent: 0.5 });
          recit.sauvegarde.date(1180, 0.74);
        };

        if (J === 1) {
          recit.val('solide', 2);
          recit.val('lumiere', 1);
          recit.meteo({ cover: 0.3, pluie: 0, vent: 0.5 });
          recit.vitesseHeure = 0.22;
          await recit.monte('ch-arcs', 1, 13, { eq: 10 });
          recit.vitesseHeure = 0.0032;
          recit.sauvegarde.date(1180, 0.74);
          await recit.attend(0.3);
          monde.echafaudages.demonte('ch-arcs');
          await recit.attend(3.4);
          joueur.defige(W[0], W[1]);
          await recit.dits(
            ['thibaud', 'On dirait des béquilles.'],
            ['oudart', 'Ce sont des béquilles.'],
            ['thibaud', 'Alors elles sont très belles.'],
          );
        } else if (J === 2) {
          recit.val('solide', -1);
          recit.val('temps', -1);
          await recit.ellipse(
            'Il faut hisser chaque pierre jusque sous la gouttière. Mahaut trouve que ces arcs font de l’ombre à son toit.',
            async () => {
              await recit.jeu.rebatit({ arc: 1 });
              recit.menage();
              recit.branche();
              ch.pose(recit, 3);
              recit.sauvegarde.ouvrage('ch-arcs', 1);
              recit.pret();
              la();
            },
          );
          joueur.fige([W[0], GND + OEIL, W[1]], V, 1);
          await recit.attend(1.6);
          joueur.defige(W[0], W[1]);
          await recit.dits(
            ['thibaud', 'C’est très haut.'],
            ['oudart', 'Oui. On verra ce que le mur en pense.'],
          );
        } else {
          recit.val('solide', -1);
          await recit.ellipse(
            'Les arcs se cachent sous le toit des tribunes. Dehors, on ne voit rien. Le chapitre est ravi.',
            async () => {
              recit.menage();
              recit.branche();
              ch.pose(recit, 3);
              la();
              recit.pret();
            },
          );
          await recit.dits(
            ['thibaud', 'Des murs tout lisses. C’est très beau.'],
            ['oudart', 'Oui. C’est très lisse.'],
          );
        }

        recit.tait();
        for (let n = 0; ; n++) {
          const r = await recit.choix(
            'oudart',
            n
              ? 'Alors, on monte la voûte ?'
              : 'Le toit tient, et Renaud a déjà choisi sa plus belle pierre. On monte la voûte ?',
            ['On la monte', 'Pas encore'],
          );
          if (!r) {
            break;
          }

          await recit.dit('oudart', 'Rien ne presse. Elle attend depuis dix-sept ans.');
          recit.tait();
          await recit.rejoint('oudart', 'Parlez à Oudart quand vous serez prêt.');
        }

        await recit.attend(0.4);
      },
    },
    // ── La clef ──────────────────────────────────────────────────────────────
    {
      ouvrages: ['ch-arcs', 'ch-vout'],
      travail: 'ogives',
      avant:
        'Un an de cintres et de pierres minces. À la Pentecôte 1181, il n’en manque plus qu’une : celle du milieu.',
      async joue(recit) {
        const partie = recit.partie;
        const faits = partie.faits;
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        const H = scene.H;
        const y = scene.p;
        const colin = recit.personnages.colin;
        await recit.attend(0.5);
        await recit.besoins(
          '5',
          [
            {
              k: 'clef',
              qui: 'renaud',
              nom: 'Parler à Renaud',
              but: 'Allez voir la clef de voûte de Renaud.',
              async fait() {
                await recit.dit(
                  'renaud',
                  'Dessous, j’ai mis une rose. D’en bas, on la verra grande comme un sou.',
                  { montre: [CLEF, 0.7, -2.35] },
                );
                const j = await recit.choix(
                  'renaud',
                  'Dessus, c’est pour les hiboux. Je vous y grave quelque chose ?',
                  ['Vos marques, à tous', 'Un hibou, alors', 'Rien du tout'],
                );
                partie.choix.clef = j;
                if (j < 2) {
                  joueur.fige([CLEF, 1.66, -1.36], [CLEF, 0.9, -2.38], 0.8);
                  await recit.attend(0.7);
                  scene.gr = ch.grave(recit, j);
                  for (const q of scene.gr) {
                    q.montre(false);
                  }

                  for (let i = 0; i < scene.gr.length; i++) {
                    if (i % 2 === 0) {
                      recit.jeu.son('ciseau');
                    }

                    scene.gr[i].montre(true);
                    monde.fx.puff(CLEF, 0.93, -2.35, 0.05, [0.8, 0.76, 0.66], [0, 0.3, 0], 0.6);
                    await recit.attend(0.13);
                  }

                  await recit.attend(0.5);
                  joueur.defige(CLEF, -1.1);
                  recit.val('coeur', 1);
                }

                await recit.dit(
                  'renaud',
                  [
                    'La croix du petit est au milieu. Il a dit : une belle.',
                    'Un hibou pour les hiboux. C’est juste.', 'Rien. Les hiboux s’en remettront.',
                  ][j],
                );
                recit.tait();
              },
            },
            {
              k: 'colin',
              qui: 'colin',
              nom: 'Parler à Colin',
              but: 'Colin attend, au pied de l’échelle.',
              async fait() {
                await recit.dits(
                  ['colin', 'Montez sans moi, maître. Je garde l’échelle.'],
                  [
                    'colin',
                    'Depuis l’autre jour, mes jambes ne veulent plus. Elles regardent en bas toutes seules.',
                  ],
                );
                let liste = ['Alors regarde tes mains', 'N’aie pas peur', 'Garde l’échelle'];
                let r;
                for (;;) {
                  r =
                    liste[
                      await recit.choix('colin', 'Qu’est-ce que je leur dis, à mes jambes ?', liste)
                    ];
                  if (r !== 'N’aie pas peur') {
                    break;
                  }

                  await recit.dit('colin', 'C’est ce que je leur dis. Elles n’écoutent pas.');
                  liste = liste.filter((q) => q !== r);
                }

                if (/mains/.test(r)) {
                  partie.choix.colin = 1;
                  recit.val('coeur', 1);
                  await recit.dits(
                    ['colin', 'Mes mains…'],
                    ['colin', 'Elles, elles veulent bien.'],
                  );
                  recit.tait();
                  colin.accompagne(false);
                  colin.va(ECH + 0.9, 3.0, { a: PI });
                } else {
                  partie.choix.colin = 0;
                  await recit.dit('colin', 'Merci, maître. Je la garderai bien.');
                  recit.tait();
                }
              },
            },
          ],
          { txt: 'Deux personnes ont besoin de vous avant la pose.' },
        );
        await recit.dit('oudart', 'Allez-y. Moi, je la regarderai entrer d’ici.');
        recit.tait();
        await recit.agit([ECH, 1.3, 4.1], 'Monter', 'Montez jusqu’à la voûte.', { r: 1.7 });
        await grimpe(recit, scene.e1, true, { garde: 1 });
        await recit.promesse((fini) => recit.ui.voile(true, fini));
        joueur.niveau = {
          y,
          bois: true,
          sol: (X, Z) => X > 7.1 && X < 11.55 && Z > -0.46 && Z < 0.46,
        };
        joueur.releve(y);
        ch.pend(recit);
        for (const q of scene.gr) {
          q.ote();
        }

        scene.gr = ch.grave(recit, partie.choix.clef, H + 1.25);
        if (partie.choix.colin === 1) {
          colin.part();
        }

        ch.la(recit);
        await grimpe(recit, scene.e3, true, { niv: joueur.niveau, x: 8.4, z: 0, pas: 0.8, vue: 1 });
        joueur.regarde(CLEF, H + 0.5, 0, 1.6, 2.4);
        await recit.attend(0.9);
        const A = scene.A;
        const col = partie.choix.colin === 1;
        if (col) {
          await recit.dits(
            ['colin', 'Baissez la tête, c’est bas. Cette fois, c’est vrai.'],
            ['colin', 'Je regarde mes mains. Elles vont très bien.'],
          );
        } else {
          await recit.dit('hugues', 'Baissez la tête, maître. C’est bas.');
        }

        recit.tait();
        await recit.agit([CLEF, H + 1.0, 0], 'Guider la clef', 'Avancez jusqu’à la clef.', {
          r: 1.75,
        });
        joueur.fige([11.44, y + OEIL, 0], [CLEF + 0.1, H + 1.3, 0], 0.8);
        await recit.attend(0.7);
        const suit = recit.chaque(() => {
          for (const q of scene.gr) {
            q.decale(scene.b.x - CLEF, scene.b.y - H, scene.b.z);
          }
        });
        await descendre(
          recit,
          scene.b,
          scene.lo,
          scene.cd,
          scene.pl,
          H,
          'Faites-la descendre dans son trou. Doucement.',
          { ht: HT + 0.01, demi: 0.27, av: 0.3, plat: 1, v: 0.36 },
        );
        suit();
        for (const q of [scene.lo, scene.cd, scene.cd2]) {
          q.montre(false);
        }

        for (const q of scene.gr) {
          q.decale(0, 0.001, 0);
        }

        await coups(recit, [CLEF - 0.2, H + HT, 0], 2, 'Deux coups, pour qu’elle s’assoie.', {
          sol: y,
          a: -PI / 2,
          d: 0.86,
          h: 1.6,
          garde: 1,
        });
        joueur.fige([11.3, y + OEIL, 0], [CLEF + 0.7, H + 0.62, 0], 1);
        recit.jeu.son('silence');
        await recit.attend(1.6);
        if (col) {
          await recit.dit('colin', 'Elle est entrée.');
          recit.crie('renaud', 'Alors ?', 1.6);
          await recit.attend(1.5);
          A.humeur = 0.8;
          recit.val('coeur', 1);
          await recit.dit('colin', 'J’y suis, maître. Tout en haut. Et debout.');
        } else {
          await recit.dits(
            ['hugues', 'Elle est entrée.'],
            ['hugues', 'Colin voudra savoir comment c’était. Je lui dirai que c’était haut.'],
          );
        }

        recit.tait();
        await recit.attend(0.4);
        await recit.ellipse(null, () => {
          joueur.niveau = null;
          recit.jette(scene.b);
          for (const q of scene.gr) {
            q.ote();
          }

          scene.gr = [];
          recit.sauvegarde.ouvrage('ch-vout', POSEE, { strike: 0 });
          joueur.pose(8.8, 0.5, [20, 0]);
          recit.personnages.oudart.pose(10.4, -1.2, [16, 0]);
          recit.personnages.renaud.pose(12.6, 2.4, [16, 0]);
          if (A) {
            A.part();
          }
        });
        await recit.dit('oudart', 'Maintenant, on la ferme. Levez les yeux.');
        recit.tait();
        joueur.regarde(20, H - 6, 0, 3, 1.2);
        recit.vitesseHeure = 0.42;
        await recit.monte('ch-vout', 1, 12, { eq: 10, strike: 0 });
        recit.vitesseHeure = 0.0032;
        recit.sauvegarde.date(1181, 0.62);
        await recit.attend(0.6);
        await recit.dit('oudart', 'On dirait une main qui se ferme.');
        recit.tait();
        await recit.attend(0.6);
      },
    },
    // ── Le fil ───────────────────────────────────────────────────────────────
    {
      ouvrages: ['ch-arcs', 'ch-vout'],
      avant:
        'Puis on attend que la lune fasse son tour. Cette fois, personne ne demande pourquoi. Même le chanoine compte les nuits.',
      async joue(recit) {
        const partie = recit.partie;
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        const H = scene.H;
        const [x, z] = FIL;
        const w = () => partie.works['ch-vout'];
        await recit.attend(0.5);
        await recit.rejoint('colin', 'Colin a pendu un fil le long du mur. Allez le voir.');
        joueur.fige([x - 0.98, 1.02, z - 0.22], [x + 0.02, 0.17, z + 0.02], 0.9);
        await recit.attend(0.6);
        await recit.dits(
          ['colin', 'Il descend de tout en haut. Si le mur bouge, la pointe quitte la croix.'],
          ['colin', 'Un doigt, la voûte s’assoit. Une main, elle s’en va.'],
        );
        recit.tait();
        joueur.defige(x - 1.2, z - 0.5);
        recit.crie('oudart', 'Venez, maître !', 2);
        await recit.agit(
          [CLEF, 1.2, 0],
          'Se placer',
          'Mettez-vous sous la clef, à côté d’Oudart.',
          {
            r: 1.1,
            ic: 'marche',
          },
        );
        recit.but(null);
        await recit.dit(
          'oudart',
          'Le maître se met dessous. C’est l’usage. Comme ça, on n’a pas à le chercher.',
        );
        recit.tait();
        for (;;) {
          const bon = tenus(partie);
          recit.crie('mahaut', 'On est prêts, là-haut !', 2.4);
          joueur.regarde(CLEF + 3, H - 4, 0, 2.2, 1.6);
          recit.but('C’est à vous de donner l’ordre.');
          await recit.toc('Ôtez les coins !', 'corde');
          recit.but(null);
          await ch.coins(recit, 0, 0.3);
          await recit.attend(0.5);
          recit.jeu.son('craque');
          monde.shake = 0.25;
          scene.ec = bon ? 0.019 : 0.045;
          scene.am = 0.012;
          await recit.attend(0.9);
          recit.crie('colin', 'Le fil ! Venez voir le fil !', 3);
          await recit.agit([x, 0.5, z], 'Regarder le fil', 'Allez voir le fil, près de Colin.', {
            r: 1.9,
            ic: 'oeil',
          });
          recit.but(null);
          joueur.fige([x - 0.98, 1.02, z - 0.22], [x + 0.02, 0.17, z + 0.02], 0.8);
          const stop = bon
            ? null
            : recit.chaque((dt) => {
                scene.ec = min(0.115, scene.ec + dt * 0.009);
              });
          await recit.attend(1.5);
          await recit.dit(
            'colin',
            bon ? 'Un doigt. Et il ne bouge plus.' : 'Un doigt. Deux. Trois. Il ne s’arrête pas !',
          );
          let r;
          for (;;) {
            r = await recit.choix('oudart', 'C’est vous qui décidez, maître.', [
              'Continuez, ôtez tout', 'Remettez les coins',
            ]);
            if (!bon || !r) {
              break;
            }

            await recit.dit(
              'oudart',
              'Pour un doigt ? La petite voûte a fait pareil. Elle s’assoit.',
            );
          }

          recit.tait();
          stop?.();
          if (bon) {
            break;
          }

          if (r) {
            recit.crie('oudart', 'Remettez les bois !', 2);
            await ch.coins(recit, 0.3, 0, 3);
            scene.ec = 0.075;
            await recit.attend(0.8);
            recit.val('temps', -1);
          } else {
            recit.val('temps', -2);
            scene.ec = 0.16;
            await ch.coins(recit, 0.3, 0.55, 2);
            recit.jeu.son('fendue');
            recit.crie('oudart', 'Dehors ! Tout le monde dehors !', 2.2);
            recit.personnages.oudart.va(8.4, 4.6, { vite: 2 });
            joueur.fige([x - 2.2, 1.5, z + 0.3], [CLEF + 1.5, 4.2, -0.4], 0.8);
            const st = eboule(recit, [CLEF + 0.8, H - 2, -0.4], [2.4, 2.4], 12, 0.3);
            await recit.attend(4.2);
            st();
          }

          joueur.defige(x - 1.4, z - 0.4);
          await recit.dits(
            ['oudart', 'La voûte pousse, et personne ne tient les murs à l’épaule.'],
            ['colin', 'Je connais.'],
          );
          recit.tait();
          await recit.ellipse(
            (r
              ? 'La voûte reste sur ses bois un an de plus.'
              : 'Il n’y a personne dessous. Il faut deux ans pour tout remonter.') +
              ' On refait les arcs, par-dessus le petit toit, et ils prennent le mur à l’épaule. Colin a tenu à montrer l’endroit lui-même.',
            async () => {
              partie.faits['5arc'] = 1;
              if (partie.par.arc) {
                await recit.jeu.rebatit({ arc: 0 });
              }

              recit.menage();
              recit.branche();
              ch.pose(recit, 5);
              recit.sauvegarde.ouvrage('ch-vout', 1, { strike: 0 });
              recit.pret();
              joueur.pose(CLEF - 0.6, 0.3, [CLEF + 1, 0]);
              Object.assign(scene, recit.scene);
              recit.scene = scene;
            },
          );
          recit.garde();
          await recit.dit('oudart', 'On recommence. Et je me remets dessous.');
          recit.tait();
        }

        recit.crie('oudart', 'Continuez !', 1.6);
        joueur.fige([9.4, OEIL, 2.4], [16.5, H - 6.5, -0.6], 1.6);
        await recit.attend(1.0);
        await ch.coins(recit, 0.3, 0.45, 2);
        recit.jeu.son('bois');
        const strike = w().strike;
        await recit.anime(6.5, (v) => {
          w().strike = lerp(strike, 0.995, v);
        });
        w().strike = 1;
        recit.jeu.son('silence');
        await recit.attend(1.8);
        scene.cache();
        joueur.defige(9.4, 1.6);
        for (const id of ['f0', 'f1', 'f2', 'f3', 'perrin', 'colin']) {
          recit.personnages[id]?.fait('acclame');
        }

        recit.jeu.son('chant');
        await recit.rejoint('oudart', 'Allez retrouver Oudart. Il n’a pas bougé.');
        await recit.dits(
          ['oudart', 'Elle tient.'],
          ['oudart', 'Je n’ai pas eu peur. J’ai fermé les yeux, c’est tout.'],
        );
        recit.tait();
        for (const id of ['f0', 'f1', 'f2', 'f3', 'perrin', 'colin']) {
          recit.personnages[id]?.fait('repos');
        }

        recit.personnages.thibaud.va(CLEF - 1.6, 1.6, { a: [CLEF, 0] });
        await recit.rejoint('thibaud', 'Le chanoine a l’air d’avoir froid.');
        for (let n = 0; ; n++) {
          const r = await recit.choix(
            'thibaud',
            n
              ? 'Alors, j’écris à cette Héloïse ?'
              : 'Quarante fenêtres, et du vent dans toutes. On m’a parlé d’une verrière, Héloïse. Je lui écris ?',
            ['Écrivez-lui', 'Pas encore'],
          );
          if (!r) {
            break;
          }

          await recit.dit('thibaud', 'Je garde mon manteau, alors.');
          recit.tait();
          await recit.rejoint('thibaud', 'Parlez à Thibaud quand vous serez prêt.');
        }

        await recit.dit('thibaud', 'On dit qu’elle range la lumière dans du plomb.');
        recit.tait();
        await recit.attend(0.5);
      },
    },
  ],
};
export default ch;
