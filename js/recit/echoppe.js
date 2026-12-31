import { OUTILS } from './fouille.js';
import { ECHOPPE } from '../world/town.js';
import { GND } from '../world/terrain.js';
const { sin, cos, PI } = Math;

// L'échoppe du taillandier, au bord du chemin de la ville. On y va à pied, avec ses deniers,
// changer de bêche ou de panier.
// Ce qui est à vendre est posé là, pour de bon : ce qu'on achète s'en va de l'étal.
const RANGS = ['beche', 'panier'];
/** Un point de l'échoppe : u le long de l'étal, v devant lui. */
export const devant = (u, v) => {
  const point = ECHOPPE;
  const cosinus = cos(point.a);
  const sinus = sin(point.a);
  return [point.x + cosinus * u + sinus * v, point.z - sinus * u + cosinus * v];
};

export class Echoppe {
  constructor(recit) {
    this.recit = recit;
    const E = ECHOPPE;
    const p = (t, u, v, y, a = 0, rx = 0, rz = 0) => {
      const [x, z] = devant(u, v);
      return recit.chose(t).pose(x, GND + y, z, E.a + a, rx, rz);
    };

    this.v = {
      beche1: p('beche1', 1.92, E.l + 0.56, 0, 0.1, -0.2),
      beche2: p('beche2', 1.55, E.l + 0.56, 0, -0.1, -0.2),
      panier1: p('panier1', -0.55, E.l + 0.16, 0.98, 0.3),
      brouette: p('brouette', -2.15, E.l + 1.25, 0, PI / 2 + 0.3),
    };
    const [x, z] = devant(0.45, E.l - 0.62);
    const q = devant(0.45, E.l + 3);
    const A = (this.A = recit.qui('basile'));
    A.pose(x, z, q);
    A.salue = 0;
    this.maj();
    recit.echoppe = this;
  }

  niv(k) {
    return this.recit.partie.outils?.[k] || 0;
  }

  /** Ce qui est encore à vendre. */
  maj() {
    for (const k of RANGS) {
      OUTILS[k].forEach((element, i) => {
        const c = this.v[element.type];
        if (i && c && this.niv(k) >= i) {
          this.recit.jette(c);
          this.v[element.type] = null;
        }
      });
    }
  }

  /**
   * L'outil suivant, le moins cher d'abord, si la bourse suffit et qu'on ne l'a pas déjà laissé sur
   * l'étal.
   */
  offre(b, vu) {
    const L = RANGS.map((k) => ({ k, o: OUTILS[k][this.niv(k) + 1] }))
      .filter((element) => element.o && element.o.prix <= b && !vu.includes(element.o.type))
      .sort((premier, second) => premier.o.prix - second.o.prix);
    const q = L[0];
    return q
      ? {
          j: -2,
          cle: q.o.type,
          txt: `Vos deniers suffisent pour ${{ beche1: 'une meilleure bêche', beche2: 'une meilleure bêche', panier1: 'une grande corbeille', brouette: 'une brouette' }[q.o.type]} : allez chez le taillandier.`,
        }
      : null;
  }

  async vend(travail) {
    const recit = this.recit;
    const partie = recit.partie;
    if (!partie.flags.basile) {
      partie.flags.basile = 1;
      await recit.dits(
        [
          'basile',
          'Basile, taillandier. Je fais le fer qui entre dans la terre, et l’osier qui l’en sort.',
        ],
        ['basile', 'J’ai regardé votre bêche, de loin. Elle m’a fait de la peine.'],
      );
    }

    const liste = RANGS.map((k) => {
      const n = this.niv(k);
      const o = OUTILS[k][n + 1];
      return o
        ? { cle: k, dessin: o.type, nom: o.nom, dit: o.dit, prix: o.prix }
        : {
            cle: k,
            dessin: OUTILS[k][n].type,
            nom: OUTILS[k][n].nom,
            dit: 'Il n’y a pas mieux, d’ici à Paris.',
            fait: 'Il est à vous',
          };
    });
    const i = await recit.promesse((fini) =>
      recit.ui.etal({ titre: 'Chez le taillandier', L: liste, faire: 'Acheter' }, fini),
    );
    recit.tait();
    if (i < 0) {
      for (const k of RANGS) {
        const o = OUTILS[k][this.niv(k) + 1];
        if (o && o.prix <= partie.bourse && !travail.t.vus.includes(o.type)) {
          travail.t.vus.push(o.type);
        }
      }

      return;
    }

    const k = RANGS[i];
    const o = OUTILS[k][this.niv(k) + 1];
    (partie.outils ||= { beche: 0, panier: 0 })[k] = this.niv(k) + 1;
    recit.paie(-o.prix);
    recit.jeu.son('prend');
    this.maj();
    recit.crie(
      'basile',
      {
        beche1: 'Avec celle-là, la terre s’écarte toute seule. Presque.',
        beche2: 'Trempé trois fois. Ne la prêtez à personne.',
        panier1: 'Tenez-la bien par les oreilles.',
        brouette: 'Une roue devant, vous derrière. Pas l’inverse.',
      }[o.type],
      3,
    );
  }
}
