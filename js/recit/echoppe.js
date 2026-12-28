import { OUTILS } from './fouille.js';
import { ECHOPPE } from '../world/town.js';
import { GND } from '../world/terrain.js';
const { sin, cos, PI } = Math;

// L'échoppe du taillandier, au bord du chemin de la ville. On y va à pied, avec ses deniers, changer de bêche ou de panier.
// Ce qui est à vendre est posé là, pour de bon : ce qu'on achète s'en va de l'étal.
const RANGS = ['beche', 'panier'];
/** Un point de l'échoppe : u le long de l'étal, v devant lui. */
export const devant = (u, v) => { const E = ECHOPPE, c = cos(E.a), s = sin(E.a); return [E.x + c * u + s * v, E.z - s * u + c * v]; };
export class Echoppe {
  constructor(R) {
    this.R = R; const E = ECHOPPE, p = (t, u, v, y, a = 0, rx = 0, rz = 0) => { const [x, z] = devant(u, v); return R.chose(t).pose(x, GND + y, z, E.a + a, rx, rz); };
    this.v = { beche1: p('beche1', 1.92, E.l + .56, 0, .1, -.20), beche2: p('beche2', 1.55, E.l + .56, 0, -.1, -.20), panier1: p('panier1', -.55, E.l + .16, .98, .3), brouette: p('brouette', -2.15, E.l + 1.25, 0, PI / 2 + .3) };
    const [x, z] = devant(.45, E.l - .62), q = devant(.45, E.l + 3); const A = this.A = R.qui('basile'); A.pose(x, z, q); A.salue = 0; this.maj(); R.echoppe = this;
  }
  niv(k) { return this.R.s.outils?.[k] || 0; }
  /** Ce qui est encore à vendre. */
  maj() { for (const k of RANGS) OUTILS[k].forEach((o, i) => { const c = this.v[o.type]; if (i && c && this.niv(k) >= i) { this.R.jette(c); this.v[o.type] = null; } }); }
  /** L'outil suivant, le moins cher d'abord, si la bourse suffit et qu'on ne l'a pas déjà laissé sur l'étal. */
  offre(b, vu) {
    const L = RANGS.map(k => ({ k, o: OUTILS[k][this.niv(k) + 1] })).filter(q => q.o && q.o.prix <= b && !vu.includes(q.o.type)).sort((a, b) => a.o.prix - b.o.prix), q = L[0];
    return q ? { j: -2, cle: q.o.type, txt: `Vos deniers suffisent pour ${{ beche1: 'une meilleure bêche', beche2: 'une meilleure bêche', panier1: 'une grande corbeille', brouette: 'une brouette' }[q.o.type]} : allez chez le taillandier.` } : null;
  }
  async vend(T) {
    const R = this.R, s = R.s; if (!s.flags.basile) { s.flags.basile = 1; await R.dits(['basile', 'Basile, taillandier. Je fais le fer qui entre dans la terre, et l’osier qui l’en sort.'], ['basile', 'J’ai regardé votre bêche, de loin. Elle m’a fait de la peine.']); }
    const L = RANGS.map(k => { const n = this.niv(k), o = OUTILS[k][n + 1]; return o ? { cle: k, dessin: o.type, nom: o.nom, dit: o.dit, prix: o.prix } : { cle: k, dessin: OUTILS[k][n].type, nom: OUTILS[k][n].nom, dit: 'Il n’y a pas mieux, d’ici à Paris.', fait: 'Il est à vous' }; });
    const i = await R.p(ok => R.ui.etal({ titre: 'Chez le taillandier', L, faire: 'Acheter' }, ok)); R.tait(); if (i < 0) { for (const k of RANGS) { const o = OUTILS[k][this.niv(k) + 1]; if (o && o.prix <= s.bourse && !T.t.vus.includes(o.type)) T.t.vus.push(o.type); } return; }
    const k = RANGS[i], o = OUTILS[k][this.niv(k) + 1]; (s.outils ||= { beche: 0, panier: 0 })[k] = this.niv(k) + 1; R.paie(-o.prix); R.J.son('prend'); this.maj(); R.crie('basile', { beche1: 'Avec celle-là, la terre s’écarte toute seule. Presque.', beche2: 'Trempé trois fois. Ne la prêtez à personne.', panier1: 'Tenez-la bien par les oreilles.', brouette: 'Une roue devant, vous derrière. Pas l’inverse.' }[o.type], 3);
  }
}
