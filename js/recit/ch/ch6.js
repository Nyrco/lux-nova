import { Corde, Echelle, Rampe, TENUES, char, prises } from '../objets.js';
import { grimpe, hisse } from '../gestes.js';
import { Panneau, SUD, TONS, Verriere, Vitre, eclat, famille, vitrer } from '../vitrail.js';
import { GL } from '../../arch/glass.js';
import { OEIL } from '../marche.js';
import { GND } from '../../world/terrain.js';
import { clamp, lerp, rng } from '../../core/util.js';
const { PI, sin, cos, asin, atan2, random, min, max, floor } = Math;
// Chapitre six. Quarante fenêtres et du vent. Une verrière apprend au maître ce que fait le verre :
// le bleu déborde, un filet
// blanc le retient, le rouge réchauffe et le bleu rafraîchit. Puis les toiles tombent, et l'évêque
// se cherche dans sa fenêtre.
const BX = SUD[0];
const EST = 1.86;
const FER = [35.35, -0.17, 33.72];
const TB = [32.6, -0.075, 34.42];
const OEV = [32.6, 0.6, 33.74];
const JOUR = [30.2, 29.0];
const LUT = [21.9, -10.65];
const CH = [22.285, -10.55];
const REGLE = 1.45;
const JAMBE = 14.515;
/**
 * La feuille de verre bleu, et le trait de craie qui la partage. u vers la droite du joueur, v vers
 * le fond de la table.
 */
const trait = (t) => [-0.2 + 0.4 * t, 0.03 + 0.032 * sin((t - 0.12) * 5.4)];
const TRAIT = Array.from({ length: 25 }, (_, i) => trait(i / 24));
const COINS = [[-0.2, -0.24], [0.2, -0.24], [0.2, 0.25], [-0.2, 0.25]];
const surTable = (u, v, y = 0) => [TB[0] - u, TB[1] + y, TB[2] + v];
/** Une chandelle : la flamme se couche quand le vent la trouve. */
const flamme = (recit, x, y, z, k, w = 0) => {
  recit.monde.brasier =
    k > 0.02
      ? [
        [x + w * 0.022, y - w * 0.006, z, 0.062 * k * (1 - 0.45 * w) * (0.94 + random() * 0.12), 0],
      ]
      : null;
  recit.monde.tf = 0;
};

/** Les yeux du joueur : place, cap, inclinaison. */
const oeil = (recit) => {
  const camera = recit.monde.rendu.camera;
  const elements = camera.matrixWorld.elements;
  return {
    x: camera.position.x,
    y: camera.position.y,
    z: camera.position.z,
    a: atan2(elements[8], elements[10]),
    p: asin(clamp(-elements[9], -1, 1)),
  };
};

const ch = {
  titre: { rang: 'Chapitre six', nom: 'La lumière', image: 'verre' },
  texte:
    'Novembre 1181. La voûte tient, le toit aussi. Il reste quarante fenêtres, et le vent les connaît toutes.',
  ouvrages: [
    'ch-fond', 'ch-murs', 'ch-vbas', 'ch-trib', 'ch-haut', 'ch-char', 'ch-arcs', 'ch-vout',
  ],
  pose(recit, i) {
    const monde = recit.monde;
    const sauvegarde = recit.sauvegarde;
    const partie = recit.partie;
    const scene = (recit.scene = {});
    partie.prof = 1;
    partie.rude = 0.3;
    partie.bel = [0.45, 0.32, 0.8, 0.6, 0.8, 1][i];
    sauvegarde.atelier('puits', 'loge', 'forge', ...(i ? ['verrerie'] : []));
    sauvegarde.ouvrage('ch-fond', 1, { d: 1 });
    for (const id of ['ch-murs', 'ch-trib', 'ch-haut', 'ch-char', 'ch-arcs']) {
      sauvegarde.ouvrage(id, 1);
    }

    sauvegarde.ouvrage('ch-vbas', 1, { strike: 1 });
    sauvegarde.ouvrage('ch-vout', 1, { strike: 1 });
    partie.cour = 0.55;
    partie.grue = false;
    sauvegarde.gens({
      tailleurs: [2, 2, 3, 3, 3, 2][i],
      sculpteurs: 0,
      charpentiers: 1,
      forgerons: 1,
      verriers: [0, 0, 2, 0, 3, 3][i],
      manoeuvres: [2, 1, 3, 3, 4, 2][i],
    });
    sauvegarde.date(
      [1181, 1182, 1182, 1182, 1183, 1183][i],
      [0.86, 0.11, 0.31, 0.76, 0.22, 0.427][i],
    );
    sauvegarde.reserve({
      pierre: 0.2,
      bois: 0.1,
      chaux: 0.15,
      fer: 0.2,
      plomb: i ? 0.4 : 0.1,
      verre: i ? 0.6 : 0,
      taille: 0.1,
    });
    delete partie.flags.sacre;
    if (i < 5) {
      delete partie.works['ch-ver'];
      delete partie.works['ch-sol'];
      GL.uToile.value.set(0, 0, 0);
    }

    recit.meteo(
      [
        { cover: 0.22, pluie: 0, vent: 1.0 },
        { cover: 0.16, pluie: 0, vent: 0.3 },
        { cover: 0.2, pluie: 0, vent: 0.4 },
        { cover: 0.34, pluie: 0, vent: 0.4 },
        { cover: 0.16, pluie: 0, vent: 0.3 },
        { cover: 0.1, pluie: 0, vent: 0.2 },
      ][i],
    );
    recit.heure([11.2, 10.4, 10.6, 10.3, 11.4, 10.0][i], true);
    recit.vitesseHeure = 0.0032;
    monde.brasier = null;
    if (i === 5) {
      this.vitre(recit, 1);
    }

    recit.pret();
    recit.suit(new Rampe(monde, { x0: 3.35, x1: 6.55, z0: -1.5, z1: 1.5 }));
    const c = recit.qui('colin', 'colin2');
    const pers = (id, x, z, v, g) => recit.qui(id).pose(x, z, v, g);
    if (i === 0) {
      recit.joueur.pose(8.3, 0.5, [16, 1]);
      pers('oudart', 10.2, -0.9, [8.3, 0.4]);
      recit.chose('estrade').pose(BX, 0, 11.22, 0);
      scene.e1 = recit.suit(new Echelle(monde, [14.75, 0, 9.86], [14.75, EST, 10.62]));
      c.pose(16.5, 11.36, [15.4, 12.5]).hy = EST;
      c.pres = true;
      scene.r1 = recit.chose('pige');
      scene.r2 = recit.chose('pige').pose(16.735, 3.076, 12.532, PI);
      this.regle(recit, 0.34);
      recit.chose('lutrin').pose(LUT[0], 0, LUT[1], 0);
      scene.ch = recit.chose('chandelle').pose(CH[0], 1.158, CH[1], 0);
      pers('thibaud', LUT[0], -11.24, [LUT[0], -8]);
      scene.fl = 1;
      scene.w = 0;
      recit.chaque(() => flamme(recit, CH[0], 1.322, CH[1], scene.fl, scene.w));
      char(recit, -3.4, 1.2, -PI / 2, null);
      for (const [x, z, a] of [[-2.55, 1.0, 0], [-3.6, 1.25, 0.05], [-4.5, 1.05, 0]]) {
        recit.chose('caisseV').pose(x, GND + 1.08, z, a + PI / 2);
      }

      pers('heloise', -0.35, 2.0, [4, 1]);
    }

    if (i === 1 || i === 3) {
      recit.chose('caisseV').pose(30.7, GND, 35.6, 0.2);
      pers('heloise', 32.6, 35.86, PI);
      if (i === 1) {
        recit.joueur.pose(29.8, 28.6, [32.4, 34]);
        c.pose(34.1, 32.6, [32, 33.6]);
        scene.fer = recit
          .chose('ferV')
          .pose(FER[0] - 0.13, FER[1], FER[2] - 0.08, atan2(-0.85, -0.52), 0.06);
        this.feuille(recit);
      } else {
        recit.joueur.pose(32.5, 29.8, [32.6, 34]);
        this.table(recit);
        c.pose(30.9, 33.4, [32.4, 34.4]);
      }
    }

    if (i === 2) {
      scene.ve = recit.suit(new Verriere(monde, 'rois', SUD, PI));
      recit.chaque(() => {
        if (!scene.ve.mort) {
          scene.ve.suit();
        }
      });
      recit.joueur.pose(14.2, 6.0, [15.6, 12]);
      pers('heloise', 17.0, 9.7, [15, 8]);
      pers('thibaud', 13.9, 10.0, [15.6, 8]);
      c.pose(18.0, 8.6, [15.6, 11]);
    }

    if (i === 4) {
      recit.joueur.pose(8.2, 0.5, [12, 0.4]);
      pers('heloise', 11.5, -1.15, [8.4, 0.4]);
      this.deux(recit);
    }

    if (i === 5) {
      recit.joueur.pose(8.2, 0.3, [16, 0]);
      pers('heloise', 10.7, 1.25, [8.4, 0.4]);
      c.pose(10.4, -1.7, [8.4, 0.2]);
      pers('oudart', 9.0, -2.4, [12, 0]);
      pers('thibaud', 13.4, -3.2, [9, 0]);
      scene.co = recit.corde(0.013, 16);
      scene.co.tend(this.haut, [10.62, 0.95, 0.55], 0.05);
    }
  },
  apres(recit) {
    ch.pose(recit, 5);
    recit.scene.co.montre(false);
    GL.uToile.value.set(0, 0, 0);
    recit.joueur.pose(8.8, 0.5, [20, 3]);
    recit.personnages.thibaud.pose(15.2, -9.6, [15.6, -4]);
    recit.personnages.colin.pose(16.4, 9.0, [15, 4]);
    recit.personnages.oudart.pose(12.2, -1.5, [9, 0]);
  },
  promenade(recit) {
    const inv = recit.partie.choix.cote === 1 && !recit.partie.faits['6cote'];
    recit.cause('heloise', [
      'Revenez ce soir. Le couchant fait des choses, ici, que je n’ai pas prévues.',
      'Dix mille morceaux. J’en ai coupé un de travers. Je ne vous dirai pas lequel.',
    ]);
    recit.cause('oudart', ['Je suis bleu, puis je suis rouge. À mon âge, c’est du mouvement.']);
    recit.cause(
      'thibaud',
      inv
        ? ['Je lis en bleu. Je grelotte en bleu.']
        : ['J’ai chaud aux pieds. Je n’en ai encore rien dit au chapitre.'],
    );
    recit.cause(
      'colin',
      inv
        ? ['Ici, à midi, c’est la forge de Guérin.']
        : ['À midi, je viens ici compter les pierres. On les voit toutes.'],
    );
  },

  // ── Mises en place ─────────────────────────────────────────────────────────
  haut: [16.2, 17.5, 0],
  /** Les verrières du chœur, cachées ou non. */
  vitre(recit, voile) {
    const sauvegarde = recit.sauvegarde;
    sauvegarde.ouvrage('ch-ver', 1, { eq: 0 });
    sauvegarde.ouvrage('ch-sol', 1, { eq: 0 });
    recit.partie.flags.sacre = 2;
    recit.scene.ev = vitrer(recit, { voile });
  },
  /** La règle du joueur : g, ce qui la sépare de la pierre. */
  regle(recit, g) {
    const x = JAMBE + REGLE + g;
    recit.scene.r1.pose(x, 3.074, 12.505, PI);
    return x - REGLE;
  },
  /** La feuille bleue en deux morceaux qui se touchent, et la craie par-dessus. */
  feuille(recit) {
    const monde = recit.monde;
    const scene = recit.scene;
    const hasard = rng(31);
    const bosse = (liste) =>
      liste.flatMap((a, i) => {
        const b = liste[i + 1];
        if (!b) {
          return [a];
        }

        return Array.from({ length: 7 }, (_, j) => [
          a[0] + ((b[0] - a[0]) * j) / 7 + (j ? (hasard() - 0.5) * 0.006 : 0),
          a[1] + ((b[1] - a[1]) * j) / 7 + (j ? (hasard() - 0.5) * 0.006 : 0),
        ]);
      });
    const g = TRAIT[0];
    const d = TRAIT[24];
    const A = [...bosse([g, COINS[0], COINS[1], d]), ...TRAIT.slice(1, 24).reverse()];
    const B = [...bosse([d, COINS[2], COINS[3], g]), ...TRAIT.slice(1, 24)];
    scene.A = recit.suit(new Vitre(monde, A, TONS.bleu));
    scene.B = recit.suit(new Vitre(monde, B, TONS.bleu));
    for (const o of [scene.A, scene.B]) {
      o.pose(...TB, PI);
    }

    scene.cr = recit.suit(new Corde(monde, 0.0024, 24, 'craieF'));
    scene.cr.file(
      TRAIT.map(([u, v]) => surTable(u, v, 0.007)),
      0,
    );
    scene.fe = recit.suit(new Corde(monde, 0.001, 24, 'craieF')).montre(false);
    scene.R = recit
      .suit(
        new Vitre(
          monde,
          eclat([[-0.2, -0.14], [0.2, -0.14], [0.195, 0.13], [-0.2, 0.14]], rng(8)),
          TONS.rouge,
        ),
      )
      .pose(TB[0] + 0.47, TB[1], TB[2] + 0.02, PI - 0.22);
  },
  /** Le portrait de l'évêque sur la table, et trois morceaux de verre posés dessus. */
  table(recit) {
    const monde = recit.monde;
    const scene = recit.scene;
    scene.pa = recit.suit(new Panneau(monde, TB[0], TB[1] + 0.004, TB[2] + 0.06, PI));
    scene.mo = [
      ['rouge', 0.27, [[-0.11, -0.09], [0.1, -0.1], [0.12, 0.08], [-0.08, 0.1]]],
      ['rose', -0.01, [[-0.08, -0.08], [0.09, -0.07], [0.07, 0.09], [-0.09, 0.07]]],
      ['bleu', -0.29, [[-0.1, -0.08], [0.09, -0.1], [0.11, 0.07], [-0.07, 0.1]]],
    ].map(([t, u, P], j) => {
      const q = scene.pa.au(u, scene.pa.bas + 0.22, 0.005);
      return recit
        .suit(new Vitre(monde, eclat(P, rng(40 + j)), TONS[t]))
        .pose(q[0], q[1], q[2], PI + (j - 1) * 0.25);
    });
  },
  /** Les deux familles de panneaux, adossées à leur caisse, et ceux qui les attendent. */
  deux(recit) {
    const monde = recit.monde;
    const scene = recit.scene;
    recit.chose('caisseV').pose(11.35, 0, 0.55, PI / 2);
    scene.ro = recit.suit(famille(monde, 0)).pose(10.88, 0.375, 0.16, -PI / 2 + 0.06, -0.17);
    scene.bl = recit.suit(famille(monde, 1)).pose(10.9, 0.375, 0.96, -PI / 2 - 0.05, -0.17);
    if (!recit.personnages.thibaud) {
      recit.qui('thibaud');
    }

    recit.personnages.thibaud.pose(17.3, -10.5, [15, -7]);
    recit.chose('lutrin').pose(17.3, 0, -9.9, 0);
    recit.chose('chandelle').pose(17.685, 1.158, -9.8, 0);
    recit.chaque(() => flamme(recit, 17.685, 1.322, -9.8, 1, 0));
    recit.personnages.colin.pose(17.4, 10.3, [15, 7]);
  },
  /** Un verre qu'on lève devant ses yeux. v : 0 porté à plat, 1 devant le jour. */
  leve(Q, o, v) {
    const e = oeil(Q);
    const sinus = sin(e.a);
    const cosinus = cos(e.a);
    const f = 0.5;
    const d = [-sinus * cos(e.p), sin(e.p), -cosinus * cos(e.p)];
    const mix = (p, q) => lerp(p, q, v);
    o.pose(
      mix(e.x - sinus * 0.52, e.x + d[0] * f),
      mix(e.y - 0.4, e.y + d[1] * f - 0.012),
      mix(e.z - cosinus * 0.52, e.z + d[2] * f),
      e.a,
      mix(0.22, PI / 2 + e.p),
    );
    return prises(o, TENUES.vitre);
  },
  /**
   * Le fer, tenu à droite, la pointe sur P. a : cap du joueur ; largeur : de biais ; hauteur :
   * au-dessus du verre.
   */
  fer(o, P, a = PI, largeur = 0, hauteur = 0) {
    const t = 0.46;
    const y = -0.022 * cos(t) - 0.375 * sin(t);
    const z = 0.022 * sin(t) - 0.375 * cos(t);
    const b = a + largeur;
    return o.pose(P[0] - sin(b) * z, P[1] - y + hauteur, P[2] - cos(b) * z, b, -t);
  },

  scenes: [
    // ── Quarante courants d'air ──────────────────────────────────────────────
    async (recit) => {
      const scene = recit.scene;
      const monde = recit.monde;
      const joueur = recit.joueur;
      const colin = recit.personnages.colin;
      await recit.attend(0.9);
      recit.jeu.son('rafale');
      await recit.rejoint('oudart', 'Rejoignez Oudart, à l’abri du vent. S’il y en a un.');
      await recit.dit('oudart', 'On a un toit, une voûte, et quarante courants d’air.');
      recit.tait();
      await recit.besoins(
        '6',
        [
          {
            k: 'sud',
            qui: 'colin',
            nom: 'Parler à Colin',
            but: 'Colin se bat avec sa règle, au midi.',
            async fait() {
              await recit.dits(
                ['colin', 'Je mesure les fenêtres, pour le verre.'],
                ['colin', 'Seulement, la règle est longue, et je n’ai que deux bras.'],
              );
              recit.tait();
              await recit.agit([14.75, 1.3, 10.0], 'Monter', 'Montez l’aider.', { r: 1.7 });
              const niv = {
                y: EST,
                bois: true,
                sol: (x, z) => x > 14.2 && x < 17.0 && z > 10.74 && z < 11.8,
              };
              await grimpe(recit, scene.e1, true, { niv, x: 15.0, z: 11.3, pas: 0.55 });
              joueur.fige([15.32, 3.55, 11.62], [14.83, 3.02, 12.5], 0.9);
              await recit.attend(0.9);
              recit.tait();
              let g = 0.34;
              let tr = 0;
              let la = 0;
              let rec = 0;
              let dit = 0;
              let touche = 0;
              let av = 0;
              recit.but('Poussez votre règle jusqu’à la pierre.');
              let avancee = 0;
              recit.anime(0.5, (v) => {
                avancee = v;
              });
              const main = (x, s) => ({
                g: [x, 3.1 - 0.3 * (1 - avancee), 12.49 - 0.3 * (1 - avancee)],
                ax: [s, 0, 0],
                dn: [0, -0.35, 1],
              });
              recit.mainsScene = () => {
                const x = JAMBE + g;
                return { d: main(x + 0.19, 1), g: main(x + 0.66, -1) };
              };

              recit.bonTenu = () => g > 0.001;
              await recit.tiens('Pousser', 'main', (dt, p) => {
                if (rec > 0) {
                  rec -= dt;
                  g = min(0.16, g + dt * 0.55);
                  ch.regle(recit, g);
                  return false;
                }

                if (p) {
                  la = 0;
                  av = 1;
                  if (g > 0) {
                    g = max(0, g - dt * (g < 0.07 ? 0.07 : 0.19));
                    if (floor(g * 14) !== floor((g + dt * 0.19) * 14)) {
                      recit.jeu.son('grince');
                    }

                    if (g <= 0) {
                      touche = 1;
                      tr = 0;
                      recit.jeu.son('bois');
                      monde.shake = 0.06;
                    }
                  } else if ((tr += dt) > 0.75) {
                    tr = 0;
                    rec = 0.3;
                    recit.jeu.son('choc');
                    recit.crie('colin', 'Doucement ! Le mur est neuf.', 2.2);
                  }
                } else {
                  la += dt;
                  tr = 0;
                  if (g <= 0 && la > 0.22) {
                    return true;
                  }

                  if (av && g > 0 && la > 1.5 && !dit) {
                    dit = 1;
                    recit.crie('colin', 'Encore un pouce. Sinon, le vent passera par là.', 2.6);
                  }
                }

                ch.regle(recit, g);
                return false;
              });
              recit.bonTenu = null;
              recit.but(null);
              await recit.anime(0.3, (v) => {
                avancee = 1 - v;
              });
              recit.mainsScene = null;
              void touche;
              await recit.dit('colin', 'Juste. Plus que trente-neuf.');
              joueur.fige([15.3, 3.55, 11.55], [15.75, 6.2, 17], 1.2);
              await recit.dit(
                'colin',
                'Le soleil me tape dans l’œil. De ce côté, à midi, on ne voit plus les murs.',
                { libre: 1 },
              );
              recit.tait();
              await grimpe(recit, scene.e1, false, { niv: null, x: 14.6, z: 9.0 });
            },
          },
          {
            k: 'nord',
            qui: 'thibaud',
            nom: 'Parler à Thibaud',
            but: 'Le chanoine se bat avec sa chandelle, au nord.',
            async fait() {
              await recit.dit(
                'thibaud',
                'J’en suis à ma neuvième chandelle, et au premier psaume.',
              );
              recit.tait();
              joueur.fige([22.15, 1.57, -9.7], [22.19, 1.27, -10.6], 0.9);
              await recit.attend(0.9);
              await recit.dit(
                'thibaud',
                'Quand le vent arrive, cachez la flamme. Sinon, laissez-moi la lumière.',
                { libre: 1 },
              );
              recit.tait();
              let t = 0;
              let tv = 1.5;
              let v = 0;
              let w = 0;
              let lu = 0;
              let avancee = 0;
              let mort = 0;
              let nu = 0;
              let cache = 0;
              let j = 0;
              let dit = 0;
              const DUR = 1.5;
              const L = [
                [0.02, 'Lux fulgebit hodie…'], [0.36, '…super nos…'],
                [0.68, '…quia natus est nobis…'],
              ];
              recit.but('Cachez la flamme quand le vent souffle.');
              recit.bonTenu = () => v > 0 && v < DUR - 0.2;
              recit.mainsScene = () => {
                const e = 1 - avancee;
                const x = CH[0];
                const y = 1.315 - 0.16 * e;
                const z = CH[1] + 0.05 + 0.1 * e;
                return {
                  d: {
                    g: [x + 0.062 + 0.11 * e, y, z],
                    ax: [0, 1, 0],
                    dn: [-0.42, 0.1, -1],
                    ouv: 1,
                  },
                  g: {
                    g: [x - 0.062 - 0.11 * e, y, z],
                    ax: [0, 1, 0],
                    dn: [0.42, 0.1, -1],
                    ouv: 1,
                  },
                };
              };

              await recit.tiens('Cacher la flamme', 'main', (dt, p) => {
                t += dt;
                avancee = clamp(avancee + (p ? dt : -dt) * 6);
                if (t > tv && !v) {
                  v = 1e-3;
                  recit.jeu.son('rafale');
                }

                if (v) {
                  v += dt;
                  if (v > DUR) {
                    v = 0;
                    tv = t + 1.7 + random() * 0.7;
                  }
                }

                w = v ? clamp(min(v / 0.45, (DUR - v) / 0.3)) : 0;
                scene.w = w * (1 - avancee);
                if (mort > 0) {
                  mort -= dt;
                  if (mort <= 0) {
                    recit.jeu.son('verre');
                    recit.anime(0.4, (avancee2) => {
                      scene.fl = avancee2;
                    });
                    tv = t + 1.6;
                    v = 0;
                  }

                  return false;
                }

                nu = scene.w > 0.55 ? nu + dt : 0;
                if (nu > 0.42) {
                  nu = 0;
                  mort = 1.7;
                  scene.fl = 0;
                  monde.fx.puff(CH[0], 1.33, CH[1], 0.05, [0.62, 0.62, 0.62], [0.05, 0.25, 0], 1.6);
                  recit.crie('thibaud', 'Et la lumière ne fut pas.', 1.9);
                  return false;
                }

                if (avancee < 0.5) {
                  cache = 0;
                  lu += dt / 6.2;
                  if (j < 3 && lu > L[j][0]) {
                    recit.crie('thibaud', L[j][1], 1.9);
                    j++;
                  }
                } else if (!w && (cache += dt) > 2.0 && !dit) {
                  dit = 1;
                  recit.crie('thibaud', 'Là, je lis vos mains.', 2);
                }

                return lu >= 1;
              });
              recit.bonTenu = null;
              recit.but(null);
              await recit.anime(0.3, () => {
                avancee *= 0.8;
              });
              recit.mainsScene = null;
              scene.w = 0;
              await recit.dits(
                ['thibaud', 'Amen. C’est la première fois que j’arrive à la fin.', { libre: 1 }],
                [
                  'thibaud',
                  'Ici, le soleil ne vient jamais. Même en juin, j’ai les pieds en novembre.',
                  { libre: 1 },
                ],
              );
              recit.tait();
            },
          },
        ],
        { txt: 'Colin et Thibaud se battent avec le vent.' },
      );
      recit.apprend('cotes');
      await recit.attend(0.5);
      recit.crie('oudart', 'Maître ! Il y a une dame dehors. Elle regarde nos trous.', 4);
      await recit.rejoint('heloise', 'Allez voir la dame à la charrette.');
      await recit.dits(
        ['heloise', 'Vous avez fait de très beaux trous.'],
        ['heloise', 'Je suis Héloïse. Moi, je les bouche avec de la lumière.'],
      );
      for (let n = 0; ; n++) {
        const r = await recit.choix(
          'heloise',
          n ? 'Alors, je décharge ?' : 'Il me faut un four, une table, et du temps. On commence ?',
          ['Installez-vous', 'Pas encore'],
        );
        if (!r) {
          break;
        }

        await recit.dit('heloise', 'Prenez votre temps. Le vent prend bien le sien.');
        recit.tait();
        await recit.rejoint('heloise', 'Parlez à Héloïse quand vous serez prêt.');
      }

      recit.tait();
      void colin;
      await recit.attend(0.4);
    },
    // ── Un morceau de ciel ───────────────────────────────────────────────────
    {
      avant:
        'Héloïse a pris l’atelier au bord du pré. Ses feuilles de verre voyagent dans la paille, comme des œufs. Personne n’a le droit de courir.',
      async joue(recit) {
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        await recit.attend(0.6);
        await recit.rejoint('heloise', 'Entrez dans l’atelier de la verrière.');
        await recit.dits(
          ['heloise', 'Je ne vends pas du verre. Je vends ce qui passe au travers.'],
          [
            'heloise',
            'Cette feuille vient de très loin. Elle a coûté un cheval.',
            { montre: surTable(0, 0) },
          ],
          ['heloise', 'C’est vous qui la coupez.'],
        );
        recit.tait();
        await recit.prend(scene.fer, 'Prendre le fer', 'Prenez le fer qui chauffe dans le four.');
        recit.jeu.son('soufflet');
        await recit.agit(
          surTable(0, -0.1, 0.1),
          'Couper le verre',
          'Revenez à la table avec le fer.',
          {
            r: 1.9,
          },
        );
        recit.but(null);
        recit.lache();
        joueur.fige(OEV, surTable(0, -0.02), 0.9);
        let avancee = 1;
        let t = 0;
        let bout = surTable(...trait(0), 0.006);
        let w = 0.95;
        const pointe = () => {
          ch.fer(scene.fer, bout, PI, w, 0.16 * avancee);
          return { d: prises(scene.fer, TENUES.ferV).d };
        };

        recit.mainsScene = pointe;
        await recit.attend(0.9);
        await recit.dit(
          'heloise',
          'Suivez mon trait, sans vous arrêter. Le verre s’ouvre derrière le fer.',
          { libre: 1 },
        );
        recit.tait();
        recit.but('Suivez le trait de craie.');
        let dit = 0;
        let ar = 0;
        let sn = 0;
        recit.bonTenu = () => true;
        await recit.tiens('Suivre le trait', 'main', (dt, p) => {
          avancee = clamp(avancee + (p ? -dt : dt) * 5, 0, 0.5);
          if (p && avancee < 0.1) {
            ar = 0;
            t = min(1, t + dt / 3.6);
            if ((sn -= dt) < 0) {
              sn = 0.42;
              recit.jeu.son('raye');
            }

            const n = min(23, floor(t * 24));
            scene.cr.file(
              TRAIT.slice(n).map(([u, v]) => surTable(u, v, 0.007)),
              0,
            );
            if (n > 1) {
              scene.fe.montre(true).file(
                TRAIT.slice(0, n + 1).map(([u, v]) => surTable(u, v, 0.0056)),
                0,
              );
            }
          } else if (t > 0.05 && (ar += dt) > 0.9 && !dit) {
            dit = 1;
            recit.crie('heloise', 'Ne vous arrêtez pas. Le verre écoute.', 2.4);
          }

          bout = surTable(...trait(t), 0.006);
          w = 0.95 - 0.35 * t;
          return t >= 1;
        });
        recit.bonTenu = null;
        recit.but(null);
        scene.cr.montre(false);
        await recit.anime(0.4, (v) => {
          avancee = v * 0.8;
        });
        recit.mainsScene = null;
        scene.fer.pose(TB[0] - 0.66, TB[1] + 0.03, TB[2] - 0.05, PI - 0.5);
        await recit.dit('heloise', 'Maintenant, une goutte d’eau. Une seule.', { libre: 1 });
        recit.tait();
        let avancee2 = 0;
        const G0 = surTable(0.19, 0.005);
        recit.mainsScene = () => ({
          d: {
            g: [
              G0[0] - 0.02, G0[1] + 0.075 + 0.16 * (1 - avancee2),
              G0[2] - 0.14 - 0.12 * (1 - avancee2),
            ],
            ax: [0.3, 0.75, 0.3],
            dn: [0.12, -0.62, 1],
          },
        });
        await recit.toc('Une goutte d’eau', 'main');
        await recit.anime(0.35, (v) => {
          avancee2 = v;
        });
        recit.jeu.son('eau');
        await recit.anime(0.3, (v) => {
          avancee2 = 1 - v;
        });
        recit.mainsScene = null;
        await recit.attend(0.35);
        recit.jeu.son('craque');
        recit.jeu.son('verre');
        monde.shake = 0.05;
        scene.fe.montre(false);
        await recit.anime(0.22, (v) => {
          scene.B.pose(TB[0] + 0.004 * v, TB[1], TB[2] + 0.034 * v, PI + 0.018 * v);
        });
        await recit.attend(0.5);
        await recit.dit('heloise', 'Voilà. Un morceau de ciel.', { libre: 1 });
        recit.tait();
        scene.A.leve(true);
        recit.tient(scene.A);
        joueur.defige(32.0, 32.6);
        await recit.dit('heloise', 'Emportez-le dehors, au jour. Et ne courez pas.');
        recit.tait();
        recit.personnages.heloise.accompagne();
        recit.personnages.colin.accompagne();
        await recit.agit(
          [JOUR[0], 0.9, JOUR[1]],
          'Lever le verre',
          'Emportez le verre au jour, devant l’atelier.',
          { r: 1.5, ic: 'oeil' },
        );
        recit.but(null);
        const V = [19.5, 9.2, 8];
        recit.lache();
        let v = 0;
        let o = scene.A;
        recit.mainsScene = () => ch.leve(recit, o, v);
        joueur.fige([JOUR[0], GND + OEIL, JOUR[1]], V, 1.1);
        await recit.attend(0.4);
        await recit.anime(1.0, (q) => {
          v = q;
        });
        recit.jeu.son('silence');
        await recit.attend(1.8);
        await recit.dits(
          ['heloise', 'C’est la même église. Elle a seulement changé d’humeur.', { libre: 1 }],
          ['colin', 'Tout ce bleu, ça me donne froid.', { libre: 1 }],
        );
        recit.tait();
        await recit.toc('Essayer le rouge', 'oeil');
        await recit.anime(0.5, (q) => {
          v = 1 - q;
        });
        scene.A.leve(false)
          .pose(JOUR[0], GND - 1, JOUR[1], 0)
          .montre(false);
        o = scene.R;
        scene.R.montre(true).leve(true);
        recit.jeu.son('verre');
        await recit.anime(0.8, (q) => {
          v = q;
        });
        await recit.attend(1.6);
        await recit.dit('colin', 'Et là, on dirait qu’on a rallumé la forge.', { libre: 1 });
        recit.tait();
        recit.apprend('verres');
        await recit.attend(0.7);
        await recit.anime(0.5, (q) => {
          v = 1 - q;
        });
        recit.mainsScene = null;
        recit.jette(scene.R);
        joueur.defige(...JOUR);
        await recit.dit('heloise', 'Avant d’en faire quarante, j’en fais une. Revenez à Pâques.');
        recit.tait();
        await recit.attend(0.4);
      },
    },
    // ── Les deux rois ────────────────────────────────────────────────────────
    {
      avant: 'Pâques 1182. Une fenêtre sur quarante a son verre. Les autres gardent leur vent.',
      async joue(recit) {
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        const camera = monde.rendu.camera;
        await recit.attend(0.7);
        await recit.rejoint('heloise', 'Allez voir la première fenêtre.');
        joueur.regarde(BX, 5.0, 12.4, 1.6, 3);
        await recit.dits(
          [
            'heloise',
            'Deux rois. Le même rouge, le même jour, le même four.',
            { montre: [BX, 5.0, 12.4] },
          ],
          ['thibaud', 'Deux jumeaux. On dirait qu’ils attendent le barbier.'],
          ['heloise', 'De près, tout le monde se ressemble. Allez les voir de l’autre côté.'],
        );
        recit.tait();
        recit.personnages.heloise.accompagne();
        recit.personnages.thibaud.accompagne();
        await recit.agit(
          [BX, 1.45, -10.9],
          'Plisser les yeux',
          'Traversez le chœur, et regardez la fenêtre de là-bas.',
          { r: 1.5, ic: 'oeil' },
        );
        recit.but(null);
        joueur.fige([BX, OEIL, -11.0], [BX, 4.9, 12.6], 1.0);
        await recit.attend(0.5);
        const fov = camera.fov;
        const zoom = async (f, s) => {
          const a = camera.fov;
          await recit.anime(s, (v) => {
            camera.fov = lerp(a, f, v);
            camera.updateProjectionMatrix();
          });
        };

        scene.zoom = 1;
        await zoom(min(fov, 34), 1.5);
        await recit.attend(0.6);
        for (;;) {
          const r = await recit.choix(null, 'De quelle couleur est la robe du roi de gauche ?', [
            'Rouge', 'Violette',
          ]);
          if (r) {
            break;
          }

          await recit.dit('thibaud', 'Rouge ? Regardez mieux, maître.', { libre: 1 });
          recit.tait();
          await zoom(24, 1.2);
          await recit.attend(0.5);
        }

        await recit.dits(
          ['thibaud', 'Violette ! Tout à l’heure, elle était rouge.', { libre: 1 }],
          ['heloise', 'Le bleu déborde. De loin, il prend tout ce qui le touche.', { libre: 1 }],
          [
            'heloise',
            'L’autre roi a un filet blanc autour de lui. Le blanc garde chacun chez soi.',
            { libre: 1 },
          ],
        );
        recit.tait();
        recit.apprend('filet');
        await zoom(fov, 0.8);
        recit.jeu.champ();
        joueur.defige(BX, -10.8);
        await recit.dit(
          'thibaud',
          'Un roi violet. C’est la couleur du carême. Il a l’air d’avoir faim.',
        );
        recit.tait();
        await recit.attend(0.4);
      },
    },
    // ── La robe de l'évêque ──────────────────────────────────────────────────
    {
      avant:
        'Quarante fenêtres, c’est dix mille morceaux. L’évêque Gautier a écrit : il veut être dans une fenêtre. Tout petit, dit-il. Huit pieds de haut.',
      async joue(recit) {
        const partie = recit.partie;
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        const pa = scene.pa;
        await recit.attend(0.6);
        await recit.rejoint('heloise', 'Héloïse a besoin d’une main, à l’atelier.');
        joueur.fige([TB[0], 0.92, TB[2] - 1.12], surTable(0, 0.1), 1.0);
        await recit.attend(0.8);
        await recit.dits(['heloise', 'Voilà Monseigneur. Il lui manque sa robe.', { libre: 1 }]);
        recit.tait();
        for (
          const DIT = [
            null, 'Ça, c’est le nez de Monseigneur.', 'Ça, c’est son ciel. Il vient après.',
          ];
          ;
        ) {
          recit.bonRang = 0;
          const j = await recit.parmi(
            [
              { nom: 'Le rouge', cle: 0 },
              { nom: 'Le rose', cle: 1 },
              { nom: 'Le bleu', cle: 2 },
            ],
            'Quel verre pour la robe de l’évêque ?',
          );
          recit.bonRang = null;
          recit.but(null);
          const o = scene.mo[j];
          const y0 = o.y;
          recit.jeu.son('verre');
          await recit.anime(0.3, (v) => {
            o.pose(o.x, y0 + 0.07 * v, o.z, o.a);
          });
          if (!j) {
            for (const q of scene.mo.slice(1)) {
              q.montre(false);
            }

            await recit.anime(0.35, (v) => {
              o.pose(o.x, y0 + 0.07 * (1 - v), o.z, o.a);
            });
            o.montre(false);
            pa.met({ robe: 1 });
            recit.jeu.son('verre');
            break;
          }

          await recit.dit('heloise', DIT[j], { libre: 1 });
          recit.tait();
          await recit.anime(0.25, (v) => {
            o.pose(o.x, y0 + 0.07 * (1 - v), o.z, o.a);
          });
        }

        await recit.attend(0.5);
        const f = await recit.choix(
          'heloise',
          'Sa robe va toucher le ciel. Qu’est-ce que je mets entre les deux ?',
          ['Un filet blanc', 'Un filet jaune', 'Rien, le plomb suffit'],
        );
        partie.choix.filet = f;
        if (f < 2) {
          pa.met({ filet: ['blanc', 'jaune'][f], dit: 1 });
          for (let i = 0; i < 3; i++) {
            recit.jeu.son('verre');
            await recit.attend(0.16);
          }
        } else {
          pa.met({ dit: 1 });
        }

        await recit.dit(
          'heloise',
          [
            'Un filet blanc. Il aura l’air bordé dans son lit.',
            'Un filet jaune. Pourquoi pas. C’est vous le maître.',
            'Comme vous voulez. Le plomb, lui, n’a pas d’avis.',
          ][f],
          { libre: 1 },
        );
        recit.tait();
        const liste = pa.ligne(f < 2 ? 0.066 : 0.001);
        const pl = recit.suit(new Corde(monde, 0.0052, 28, 'plombF'));
        let u = 0;
        let avancee = 0;
        let sn = 0;
        const pt = (q) => {
          const i = clamp(q) * (liste.length - 1);
          const j = min(liste.length - 2, floor(i));
          const r = i - j;
          return [0, 1, 2].map((n) => lerp(liste[j][n], liste[j + 1][n], r));
        };

        const brin = (q) => {
          const n = max(2, Math.ceil(q * 28));
          pl.file(
            Array.from({ length: n }, (_, i) => pt((q * i) / (n - 1))),
            0,
          );
        };

        brin(0.02);
        recit.anime(0.4, (v) => {
          avancee = v;
        });
        recit.mainsScene = () => {
          const p = pt(max(0.02, u));
          const q = pt(max(0, u - 0.28));
          const e = 1 - avancee;
          return {
            d: {
              g: [p[0] - 0.012, p[1] + 0.04 + 0.2 * e, p[2] - 0.075 - 0.2 * e],
              ax: [0.35, 0.8, 0.3],
              dn: [0.1, -0.55, 1],
            },
            g: {
              g: [q[0] + 0.03, q[1] + 0.036 + 0.2 * e, q[2] - 0.085 - 0.2 * e],
              ax: [-0.35, 0.8, 0.3],
              dn: [-0.16, -0.55, 1],
            },
          };
        };

        recit.but('Glissez le plomb le long de la robe.');
        recit.bonTenu = () => true;
        await recit.tiens('Glisser le plomb', 'main', (dt, p) => {
          if (p) {
            u = min(1, u + dt / 3.4);
            brin(max(0.02, u));
            if ((sn -= dt) < 0) {
              sn = 0.6;
              recit.jeu.son('mat');
            }
          }

          return u >= 1;
        });
        recit.bonTenu = null;
        recit.but(null);
        await recit.anime(0.3, (v) => {
          avancee = 1 - v;
        });
        recit.mainsScene = null;
        pa.met({ ciel: 1 });
        for (let i = 0; i < 3; i++) {
          recit.jeu.son('verre');
          await recit.attend(0.14);
        }

        await recit.dit(
          'heloise',
          'Le ciel est en place. Trois points d’étain, et il tiendra debout.',
          { libre: 1 },
        );
        recit.tait();
        const objet = recit.chose('ferV');
        const ba = recit.chose('baguette');
        let P = pt(0.12);
        let avancee2 = 1;
        recit.mainsScene = () => {
          ch.fer(objet, [P[0], P[1] + 0.008, P[2]], PI, 0.72, 0.1 * avancee2);
          const b = [P[0] + 0.055, P[1] + 0.03 + 0.07 * avancee2, P[2] - 0.13];
          ba.pose(b[0], b[1], b[2], PI + 0.38, -0.22);
          return {
            d: prises(objet, TENUES.ferV).d,
            g: {
              g: [b[0] + 0.055, b[1] + 0.03, b[2] - 0.125],
              ax: [0.4, 0.2, -1],
              dn: [-0.5, -0.7, 0.35],
            },
          };
        };

        recit.but('Soudez les joints, en trois points.');
        for (const q of [0.12, 0.52, 0.9]) {
          const p0 = P;
          const p1 = pt(q);
          await recit.anime(0.3, (v) => {
            P = [0, 1, 2].map((i) => lerp(p0[i], p1[i], v));
          });
          await recit.toc('Souder', 'main');
          await recit.anime(0.16, (v) => {
            avancee2 = 1 - v;
          });
          recit.jeu.son('trempe');
          recit.chose('soudure').pose(p1[0], p1[1] + 0.002, p1[2], q * 7);
          for (let i = 0; i < 4; i++) {
            monde.fx.puff(
              p1[0],
              p1[1] + 0.02,
              p1[2],
              0.035 + i * 0.012,
              [0.86, 0.86, 0.84],
              [0.02, 0.22 + i * 0.05, -0.02],
              0.9 + i * 0.15,
            );
          }

          await recit.attend(0.28);
          await recit.anime(0.22, (v) => {
            avancee2 = v;
          });
        }

        recit.but(null);
        recit.mainsScene = null;
        recit.jette(objet);
        recit.jette(ba);
        joueur.fige([TB[0], 1.02, TB[2] - 0.95], surTable(0, 0.1), 0.9);
        await recit.attend(1.1);
        await recit.dit(
          'heloise',
          'Laissez-le refroidir. Et ne le saluez pas, il est encore fragile.',
          { libre: 1 },
        );
        recit.tait();
        joueur.defige(31.6, 32.4);
        await recit.attend(0.4);
      },
    },
    // ── Les deux familles ────────────────────────────────────────────────────
    {
      travail: 'verre',
      avant:
        'Mars 1183. Trente-neuf fenêtres attendent dans la paille. Elles sont prêtes. Il reste à savoir où les mettre.',
      async joue(recit) {
        const partie = recit.partie;
        const scene = recit.scene;
        const joueur = recit.joueur;
        await recit.attend(0.6);
        await recit.rejoint('heloise', 'Héloïse vous attend avec ses panneaux.');
        await recit.dits(
          [
            'heloise',
            'J’ai deux familles. Les rouges avec les ors, et puis les bleus.',
            { montre: [10.9, 0.5, 0.55] },
          ],
          [
            'heloise',
            'Une pour le nord, une pour le midi. C’est votre église, c’est vous qui dites.',
          ],
        );
        recit.tait();
        recit.cause('thibaud', ['Je ne me plains pas. J’ai mis deux manteaux.']);
        recit.cause('colin', [
          'Je ferme les yeux, maître. Il y a trop de soleil, ici, pour les ouvrir.',
        ]);
        await recit.prend(scene.ro, 'Prendre les rouges', 'Prenez le panneau rouge.');
        recit.personnages.heloise.accompagne();
        const r = await recit.un(
          [
            { ou: [BX, 1.0, -11.3], nom: 'Les rouges au nord', cle: 0, ic: 'pose', r: 1.9 },
            { ou: [BX, 1.0, 11.3], nom: 'Les rouges au midi', cle: 1, ic: 'pose', r: 1.9 },
          ],
          'Au nord, chez Thibaud, ou au midi, chez Colin ?',
        );
        recit.but(null);
        partie.choix.cote = r;
        recit.lache();
        scene.ro.pose(BX, 0.385, r ? 11.62 : -11.62, r ? PI : 0, -0.16);
        recit.jeu.son('verre');
        joueur.regarde(BX, 0.5, r ? 11.6 : -11.6, 1.0, 3);
        if (!r) {
          recit.val('lumiere', 2);
          recit.val('coeur', 1);
        }

        await recit.attend(0.5);
        await recit.dit(
          r ? 'colin' : 'thibaud',
          r
            ? 'Du rouge en plein soleil. Bon. J’apporte les saucisses.'
            : 'Pour moi ? On dirait un feu, mais en silence.',
        );
        await recit.dit(
          'heloise',
          'Alors les bleus iront en face. On monte tout, et personne ne regarde avant la fin.',
        );
        recit.tait();
        await recit.attend(0.5);
      },
    },
    // ── Les toiles tombent ───────────────────────────────────────────────────
    {
      gratuit: 1,
      ouvrages: ['ch-ver', 'ch-sol'],
      travail: ['vitraux', 'dallage'],
      avant:
        'Pentecôte 1183. Depuis deux mois, des toiles cachent toutes les fenêtres. Personne ne doit regarder. Thibaud a regardé. Depuis, il ne dit plus rien.',
      async joue(recit) {
        const partie = recit.partie;
        const faits = partie.faits;
        const scene = recit.scene;
        const monde = recit.monde;
        const joueur = recit.joueur;
        const value = GL.uToile.value;
        await recit.attend(1.0);
        await recit.rejoint('heloise', 'Rejoignez Héloïse, près de la corde.');
        await recit.dits(
          ['heloise', 'Quarante fenêtres, une seule corde. Elle est pour vous.'],
          ['heloise', 'Tirez en trois fois. Si elle casse, on dira que c’était l’usage.'],
        );
        recit.tait();
        await recit.agit([10.62, 1.1, 0.55], 'Prendre la corde', 'Prenez la corde.', {
          r: 1.7,
          ic: 'corde',
        });
        recit.but(null);
        joueur.fige([9.9, OEIL, 0], [22, 8.4, 0], 1.1);
        await recit.attend(1.0);
        const H = await hisse(
          recit,
          scene.co,
          () => ch.haut,
          3,
          'Tirez la corde.',
          (q) => {
            value.z = 1 - clamp(q * 3);
            value.x = 1 - clamp(q * 3 - 1);
            value.y = 1 - clamp(q * 3 - 2);
          },
          { nom: 'Tirer', dit: () => recit.jeu.son('toile') },
        );
        value.set(0, 0, 0);
        H.fin();
        scene.co.montre(false);
        recit.jeu.son('silence');
        joueur.fige([9.9, OEIL, 0], [24, 12.5, 0], 2.4);
        await recit.attend(3.2);
        recit.jeu.son('chant');
        joueur.defige(9.9, 0);
        for (const id of ['oudart', 'thibaud', 'colin', 'heloise']) {
          recit.personnages[id].vise = [22, 14, 0];
        }

        await recit.attend(2.6);
        for (const id of ['oudart', 'thibaud', 'colin', 'heloise']) {
          recit.personnages[id].vise = null;
        }

        await recit.dits(
          ['colin', 'Maître, vous êtes bleu.'],
          ['oudart', 'Toi aussi, petit. Et je ne te parle pas de Thibaud.'],
        );
        recit.tait();
        const inv = () => partie.choix.cote === 1 && !faits['6cote'];
        const place = () => {
          recit.personnages.thibaud.va(15.6, -9.7, { a: [15.6, -4], vite: 1 });
          recit.personnages.colin.va(16.6, 9.3, { a: [15.6, 4], vite: 1 });
        };

        place();
        const cote = (p) =>
          recit.besoins(
            p,
            [
              {
                k: 'n',
                qui: 'thibaud',
                nom: 'Parler à Thibaud',
                but: 'Allez voir Thibaud, au nord.',
                async fait() {
                  await recit.dit(
                    'thibaud',
                    inv()
                      ? 'Je suis bleu de froid. Vraiment bleu.'
                      : 'J’ai chaud aux pieds. C’est un miracle, ou c’est du verre ?',
                  );
                  recit.tait();
                },
              },
              {
                k: 's',
                qui: 'colin',
                nom: 'Parler à Colin',
                but: 'Allez voir Colin, au midi.',
                async fait() {
                  await recit.dit(
                    'colin',
                    inv()
                      ? 'Du soleil et du rouge. C’est la forge de Guérin, ici. Je fonds.'
                      : 'On voit les murs, maître. En plein midi !',
                  );
                  recit.tait();
                },
              },
            ],
            { txt: 'Le nord et le midi ont changé. Allez voir comment on s’y trouve.' },
          );
        await cote('6v');
        if (inv()) {
          const r = await recit.choix(
            'colin',
            'On pourrait échanger les deux côtés. Héloïse va adorer.',
            ['On échange', 'On laisse comme ça'],
          );
          if (!r) {
            faits['6cote'] = 1;
            recit.val('temps', -1);
            recit.val('lumiere', 1);
            await recit.ellipse(
              'On démonte, on échange, on remonte. Héloïse n’a rien dit. Elle a compté les heures, à voix haute.',
              async () => {
                recit.menage();
                recit.branche();
                ch.pose(recit, 5);
                recit.sauvegarde.date(1183, 0.62);
                value.set(0, 0, 0);
                recit.scene.co.montre(false);
                Object.assign(scene, recit.scene);
                recit.scene = scene;
                recit.pret();
                joueur.pose(13.2, -5.4, [15.6, -10]);
                recit.personnages.thibaud.pose(15.6, -9.7, [14, -6]);
                recit.personnages.colin.pose(16.6, 9.3, [15.6, 4]);
              },
            );
            recit.garde();
            await recit.dits([
              'thibaud', 'J’ai chaud aux pieds. Je retire ce que j’ai dit. Je n’avais rien dit.',
            ]);
            recit.tait();
          } else {
            await recit.dit('colin', 'Bon. On dira que c’est voulu.');
            recit.tait();
          }
        }

        await ch.messe(recit);
      },
    },
  ],
  /** La première messe : l'évêque se cherche dans sa fenêtre, puis on choisit où l'on se tient. */
  async messe(recit) {
    const partie = recit.partie;
    const faits = partie.faits;
    const scene = recit.scene;
    const joueur = recit.joueur;
    const value = GL.uToile.value;
    const B = [BX - 0.5, 8.7];
    const entre = async (neuf) => {
      recit.menage();
      recit.branche();
      ch.pose(recit, 5);
      value.set(0, 0, 0);
      partie.flags.sacre = 1;
      Object.assign(scene, recit.scene);
      recit.scene = scene;
      scene.co.montre(false);
      if (neuf) {
        recit.sauvegarde.date(1183, 0.62);
      }

      recit.heure(10.3, true);
      recit.pret();
      recit.qui('gautier').pose(...B, [BX, 12.6]);
      recit.personnages.heloise.pose(BX + 1.3, 9.2, [BX, 7]);
      recit.personnages.colin.pose(9.4, -1.9, [20, 0]);
      recit.personnages.oudart.pose(8.7, 1.8, [20, 0]);
      recit.personnages.thibaud.pose(18.5, -1.2, [24, 0]);
      recit.personnages.gautier.salue = 0;
    };

    await recit.ellipse(
      'Le lendemain, on ouvre la porte. Toute la ville entre, et toute la ville se tait. C’est la première messe.',
      async () => {
        await entre();
        joueur.pose(9.6, 0.5, [15, 7]);
      },
    );
    await recit.attend(0.8);
    await recit.rejoint('gautier', 'L’évêque se cherche dans une fenêtre. Rejoignez-le.');
    const f = () => (faits['6filet'] ? 0 : (partie.choix.filet ?? 0));
    const voir = { montre: [BX, 5.4, 12.5] };
    if (!f()) {
      await recit.dits(
        ['gautier', 'C’est moi ?', voir],
        ['heloise', 'Tout petit, comme vous l’avez demandé.'],
        ['gautier', 'Je me croyais plus grand.'],
      );
    } else {
      if (f() === 2) {
        await recit.dits(
          ['gautier', 'De l’autel, je suis violet. Pourquoi suis-je violet ?', voir],
          ['heloise', 'Le bleu déborde. Il n’y a rien pour l’arrêter.'],
          ['gautier', 'Un évêque en violet. Personne ne voudra jamais porter ça.'],
        );
      } else {
        await recit.dits(
          ['gautier', 'De l’autel, j’ai de l’herbe sur ma robe. Pourquoi ?', voir],
          [
            'heloise',
            'Un filet jaune, un ciel bleu. De loin, ils se marient, et cela fait du vert.',
          ],
        );
      }

      const r = await recit.choix(
        'heloise',
        'Je peux tout redessertir, et mettre un filet blanc.',
        ['Mettez le filet blanc', 'On le garde ainsi'],
      );
      if (!r) {
        faits['6filet'] = 1;
        recit.val('temps', -1);
        recit.val('lumiere', 1);
        await recit.ellipse(
          'Héloïse couche Monseigneur sur sa table, lui retire son plomb, et le borde de blanc. Il a patienté trois semaines.',
          async () => {
            await entre(1);
            joueur.pose(...[BX - 0.9, 6.2], [BX, 12]);
          },
        );
        recit.garde();
        await recit.rejoint('gautier', 'L’évêque est revenu voir l’évêque.');
        await recit.dit('gautier', 'Voilà. Rouge. Et bien bordé.', voir);
      } else {
        await recit.dit(
          'gautier',
          f() === 2 ? 'Soit. Je dirai que c’est de l’humilité.' : 'Soit. On dira que je jardine.',
        );
      }
    }

    recit.tait();
    const r = await recit.choix(
      'oudart',
      'La messe va commencer, maître. Où voulez-vous vous mettre ?',
      ['Devant, près de l’autel', 'Au fond, avec les ouvriers'],
    );
    partie.choix.place = r;
    if (r) {
      recit.val('coeur', 1);
    }

    await recit.ellipse(null, async () => {
      for (const id of ['gautier', 'heloise']) {
        recit.sort(id);
      }

      joueur.pose(r ? 8.4 : 21.4, r ? 0.2 : 0.5, [30, 0]);
      recit.personnages.colin.pose(r ? 9.3 : 9.4, r ? -1.0 : -1.9, [20, 0]);
      recit.personnages.oudart.pose(r ? 9.2 : 8.7, r ? 1.35 : 1.8, [20, 0]);
      for (const id of ['colin', 'oudart']) {
        recit.personnages[id].salue = 0;
      }
    });
    const p = r ? [8.4, OEIL, 0.2] : [21.4, OEIL, 0.5];
    joueur.fige(p, [30, 2.4, 0], 0.1);
    await recit.attend(0.6);
    recit.jeu.son('chant');
    joueur.fige(p, r ? [22, 10.5, 0] : [28, 13, 0], 6.5);
    await recit.attend(7.2);
    joueur.fige(p, [30, 3.0, 0], 2.6);
    await recit.attend(2.8);
    joueur.defige(p[0], p[2]);
    if (r) {
      await recit.dits(
        ['oudart', 'D’ici, on voit tout ce qu’on a raté.'],
        ['oudart', 'C’est beau quand même.'],
      );
    } else {
      recit.personnages.thibaud.pose(20.2, -0.8, [21.4, 0.5]);
      await recit.dits(
        ['thibaud', 'Vous n’avez pas chanté.'],
        ['thibaud', 'Moi non plus. Je regardais.'],
      );
    }

    recit.tait();
    const id = r ? 'oudart' : 'thibaud';
    recit.personnages[id].salue = 1;
    for (let n = 0; ; n++) {
      const q = await recit.choix(
        id,
        n
          ? 'Alors, cette vieille église ?'
          : 'La vieille église est juste derrière le mur. Elle a l’air toute petite, tout à coup.',
        ['On la remplace', 'Pas encore'],
      );
      if (!q) {
        break;
      }

      await recit.dit(id, 'Elle a tenu trois cents ans. Elle attendra bien ce soir.');
      recit.tait();
      await recit.rejoint(id, `Parlez à ${recit.personnages[id].nom} quand vous serez prêt.`);
    }

    recit.tait();
    await recit.attend(0.6);
  },
};
export default ch;
