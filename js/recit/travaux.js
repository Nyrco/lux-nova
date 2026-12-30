import { Tas, Trace } from './objets.js';
import { Fouille, LOT, terrain } from './fouille.js';
import { Echoppe } from './echoppe.js';
import { marcher } from './gestes.js';
import { FOSSE, NMOTTES, auBord } from '../world/terre.js';
import { PAR, PIED, autour } from './lits.js';
import { equarrir, cheviller, plomber, tailler, voussoyer } from './metiers.js';
import { murs, poser } from './murs.js';
import { plancher } from './pierres.js';
import { CULEE, assise, banc, enHaut, finis, elever, fonder, gacheur, acote, porteur, surCintre, taille, leve, tirer, pose, interieur, auPied } from './chaine.js';
import { SUITE } from './travaux2.js';
import { GND } from '../world/terrain.js';
import { clamp, lerp } from '../core/util.js';
const { PI, sin, cos, abs, min, max, hypot, floor } = Math;

// Les ouvrages à faire de ses mains, dans l'ordre du chantier. Le fonctionnement est expliqué dans travail.js.
const POINTE = ['cx-fond', 'cx-murs', 'cx-sol'];
const HAUT = ['ch-fond', 'ch-murs', 'ch-vbas', 'ch-trib', 'ch-haut'];

export const TRAVAUX = {
  // ── La chapelle de la pointe : la fosse ────────────────────────────────────
  // Toute la terre de la chapelle, motte par motte, jusqu'au gravier (fouille.js). C'est ici qu'on apprend à vivre de ses deniers : de meilleurs outils, puis des bras.
  fosse: {
    n: NMOTTES, lot: LOT, denier: 1, classe: Fouille, heure: [7.6, 18.6], ouvrages: POINTE,
    avant: () => null, tableau: () => [52.0, -1.8, -PI / 2],
    avance(R) { R.S.date(1163, .31); },
    pose(R, T) {
      const M = R.M, S = R.S, s = R.s; M.jourFixe = 92; S.atelier('puits'); S.gens({ manoeuvres: 0 }); S.ouvrage('ch-fond', 0, { d: 0 }); s.bel = 1; R.meteo({ cover: .24, pluie: 0, vent: .6 }); R.heure(lerp(7.6, 18.6, T.k), true); R.dh = 0; R.pret();
      terrain(R); const B = FOSSE.B.map(([x, z]) => { const l = hypot(x - 45, z) || 1; return [x + (x - 45) / l * .16, z + z / l * .16]; }); R.suit(new Trace(M, [[...B, B[0]]])).jusqua(999); new Echoppe(R);
      R.Ma.pose(39.9, 1.4, [46, .4]); R.qui('oudart').pose(39.4, 4.9, [39.9, 1.4]); R.qui('colin').pose(40.0, -2.6, [39.9, 1.4]); R.qui('perrin').pose(49.4, -3.2, [44, 0]);
    },
    async debut(R) {
      const p = R.s.flags.passe; await R.attend(.6); if (p) marcher(R); await R.dits(['oudart', p ? 'On commence petit : la chapelle de la pointe. Plus tard, le chœur viendra s’y accrocher.' : 'Couche par couche, sur toute la largeur, jusqu’au gravier.', { montre: [45, GND, 0] }], ['oudart', 'Quatre pelletées, un denier. Et un autre quand elles sont sur le tas. Le chapitre sait compter.'], ['oudart', 'Et si la bêche vous pèse, le taillandier est là-bas, au bord du chemin.', { montre: [59, 1.2, 6.2] }]);
    },
    async fin(R) { await R.dits(['perrin', 'Du gravier, d’un bord à l’autre. Vous avez fait un beau trou, maître.'], ['perrin', 'Ici, il affleure. Pour le chœur, il faudra descendre bien plus bas.']); },
    etapes: [
      { nom: 'Bêcher', ic: 'beche', but: 'Creusez toute la fosse, entre les traits, jusqu’au gravier.', paie: 1, fait: () => { }, ou: () => [45, GND, 0], aide: { geste: 'pelle', outil: 'SHOVEL' } },
      { nom: 'Prendre le panier', nom2: 'Vider le panier', ic: 'main', porte: 1, but: 'Prenez le panier plein.', but2: 'Videz le panier sur le tas de terre.', paie: 1, ou: () => [FOSSE.tas[0], GND, FOSSE.tas[1]], aide: { porte: 'BASKET' } },
    ],
    mots: { 60: ['colin', 'Je vois des vers ! Des gros !'], 130: ['oudart', 'La moitié. Buvez un coup, maître.'], 200: ['perrin', 'Ça sonne clair, là-dessous. On y est presque.'] },
    aides: [
      { id: 'gontier', j: 0, dit: 'Gontier. J’ai une bêche et bon dos. Je creuse jusqu’au bout, et je ne parle pas.', oui: 'Montrez-moi où ça commence.' },
      { id: 'ermengarde', j: 1, dit: 'Ermengarde. J’ai porté six enfants, vos paniers ne me font pas peur.', oui: 'Poussez-vous, je passe !' },
      { id: 'odon', j: 0, dit: 'Odon. J’ai creusé des caves, des puits et des ennuis. Je préfère les caves.', oui: 'À nous deux, Gontier !' },
    ],
  },
  // ── La chapelle de la pointe : le pied des murs ────────────────────────────
  socle: fonder({
    // La fosse est vide, comme on l'a laissée : le mortier et les pierres y font le tour, sous les murs à venir. On finit le premier lit devant la rampe, et on revient.
    id: 'cx-fond', n: PIED.tours * PIED.rangs * PAR * 2, lot: 6, denier: 3, ouvrages: POINTE, A: [38.4, -4.4], seaux: -1,
    pan: { tour: FOSSE.B.slice().reverse(), y: GND - FOSSE.lits * FOSSE.h, k: 0, tient: () => true, dedans: auBord }, tasP: [[38.2, 3.0], [37.9, .4]], date: k => [1163, lerp(.33, .35, k)], tableau: () => [36.0, -1.6, PI / 2],
    avant: () => 'Le gravier est à nu, et la fosse est vide. On n’y pose pas un mur tout sec : il lui faut un pied, large et lourd. Un seau de mortier, trois pierres, et on recommence, tout autour.',
    monde(R) { R.M.jourFixe = null; R.S.atelier('puits'); R.S.gens({ manoeuvres: 0 }); R.S.reserve({ pierre: .05, bois: .03, chaux: .08 }); R.s.cour = .08; terrain(R, 1); },
    place(R) { R.Ma.pose(39.6, -1.4, [44, -.6]); R.qui('oudart').pose(41.0, 1.7, [39.6, -1.4]); R.qui('perrin').pose(39.9, 2.8, [39.6, -1.4]); },
    async debut(R) { await R.dits(['oudart', 'Un beau trou, bien vide. Un lit de mortier, un lit de pierres, et la chapelle tiendra debout.', { montre: [45, GND - 1, -1.2] }], ['perrin', 'Et le chœur, derrière. Alors ne lésinez pas, maître.']); },
    aides: [
      { id: 'baudouin', j: 0, dit: 'Baudouin. Je gâche le mortier et je chante faux. Les deux vont ensemble.', oui: 'Trois de sable, un de chaux !' },
      { id: 'herve', j: 2, dit: 'Hervé. Je porte des pierres depuis que je marche. Avant, je les mangeais.', oui: 'J’en prends deux ?' },
      { id: 'ermengarde', j: 1, dit: 'Ermengarde. Après vos paniers, vos seaux. Un jour, il faudra apprendre à porter tout seul.', oui: 'Un seau ? C’est tout ?' },
    ],
    mots: { 7: ['oudart', 'Le tour est fait. Encore un lit par-dessus, et le mur aura ses pieds.'] },
  }),
  // ── La chapelle de la pointe : les murs ────────────────────────────────────
  // Toutes les pierres du modèle, une par une (murs.js, pierres.js). Le bas se pose à la main ; plus haut, le joueur bâtit ses planchers, sa poulie et ses cintres.
  pointe: murs({
    ref: [46, 4.4], B: [41.9, 7.7, .1], B2: [39.6, 10.4, .2], tableau: () => [37.6, 4.4, PI / 2 + .25], ouvrages: POINTE, date: k => [1163, lerp(.36, .46, k)],
    avant: () => 'Le mortier a pris. On a remis la terre autour des pierres, et on l’a damée. Les murs, eux, viennent du vieux cloître : leurs pierres ont déjà porté un toit, elles en porteront un autre. Il reste à les retailler et à les poser, une par une.',
    monde(R) { R.S.atelier('puits'); finis(R, ['cx-fond']); R.S.reserve({ pierre: .08, bois: .10, chaux: .10 }); R.s.cour = .10; terrain(R, 2); },
    place(R) { R.chose('tasP').sol(38.2, 8.2, .3); R.Ma.pose(42.2, 11.4, [43.6, 3]); R.qui('oudart').pose(44.6, 10.4, [42.2, 11.4]); R.qui('colin').pose(40.9, 9.4, [42.2, 11.4]); },
    async debut(R) { await R.dits(['oudart', 'Le pied du mur se pose à genoux. Pas besoin de corde : ces pierres-là ne vont pas haut.', { montre: [43.6, GND + .4, 3.4] }], ['colin', 'Il y en a sept cent quatre-vingt-quatre. J’ai compté le tas deux fois.'], ['oudart', 'Alors on commence par la première.']); },
    async fin(R) { await R.dits(['oudart', 'Elle tient. Plus de bois dessous, rien que des pierres qui s’appuient les unes sur les autres.'], ['colin', 'Sept cent quatre-vingt-quatre. Il n’en reste pas une.']); },
    mots: { 10: ['colin', 'Quarante ! Ou trente-neuf. Il y en a une qui a bougé.'], 22: ['oudart', 'Regardez le mur de profil, maître. Pas la pierre : le mur.'], 45: ['colin', 'D’ici, on voit la rivière !'], 98: ['colin', 'La moitié ! Pile la moitié ! J’ai recompté.'], 142: ['oudart', 'On voit les fenêtres. Enfin, l’air entre les pierres.'], 166: ['colin', 'Celle-là, c’est moi qui l’ai choisie.'] },
    etapes: [
      { ...taille(), but: 'Taillez des pierres, au tréteau.', paie: 1, fait: (R, T, j) => tailler(R, T, j, { L: ['taille2'], D: .40 }), aide: { ...taille().aide, s: 10 } },
      { ...leve(), but: 'Levez les pierres, à la corde.', paie: 1, objet: 'bloc', fait: tirer({ type: 'bloc', n: T => T.etage < 3 ? 2 : 3 }), aide: { ...leve().aide, s: 10 }, range(T, i) { if (!T.levee) return T.E[0].range(T, i); const q = T.Q[4], c = i % 6, u = -1.0 + (c % 3) * .50, r = .72 + floor(c / 3) * .38, s = sin(q.a), k = cos(q.a); return [q.x + k * u + s * r, plancher(T.etage) + .19 + floor(i / 6) * .27, q.z - s * u + k * r, q.a + (i * 1.7 % 1 - .5) * .2]; } },
      { nom: 'Poser', nomG: 'Poser', ic: 'pose', perche: 1, but: 'Posez les pierres, une par une.', paie: 1, fait: poser, ou(T) { if (!T.etage) return [43.9, GND + .8, 4.8]; const q = T.Q[4], s = sin(q.a), k = cos(q.a); return [q.x - k * .9 + s * 2.3, GND + 1.1, q.z + s * .9 + k * 2.3]; }, aide: { ou: () => [42.0, 5.2, PI], geste: 'pose', outil: 'TROWEL', s: 10 } },
    ],
    aides: [
      { id: 'thierry', j: 0, dit: 'Thierry. Je taille droit, sauf le lundi.', oui: 'Quel jour est-on ?' },
      { id: 'guibert', j: 1, dit: 'Guibert. Je tire. Dites-moi quand arrêter, sinon je continue.', oui: 'Ho… hisse !' },
      { id: 'garin', j: 2, dit: 'Garin, maçon. J’ai deux cousins, mais je les ai laissés chez eux. Vous me remercierez.', oui: 'Une pierre à vous, une pierre à moi.' },
    ],
  }),
  // ── Les fondations ─────────────────────────────────────────────────────────
  fondations: fonder({
    id: 'ch-fond', n: 54, lot: 6, A: [24.5, 19.9], tas: [[1.9, .9], [1.2, 2.0]], tasP: [[20.2, 19.3], [19.7, 21.6]], date: k => [1163, lerp(.72, .83, k)],
    pan: { x: 21.9, z0: 13, y: -1.9, murs: B => autour([-3.13, 3.12], B.z - 11.2), bas: -2.2, k: .667, tient: it => it.p.key === 'fondB' && it.p.z > 0 && abs(it.p.x - 21.9) < 1, degage: [22.5, 21.1, 3] },
    avant: () => 'La première pierre est posée. Depuis, trente hommes remplissent la fosse. Il reste un pan, sous vos pieds : un seau de mortier, trois pierres, et on recommence.',
    monde(R) { R.s.prof ??= 1; R.S.atelier('puits'); R.S.gens({ manoeuvres: 0 }); R.S.reserve({ pierre: .05, bois: .03, chaux: .10 }); R.s.cour = .10; },
    place(R) { R.Ma.pose(22.2, 19.4, [21.9, 14]); R.qui('oudart').pose(20.7, 17.9, [22.2, 19.4]); R.qui('perrin').pose(19.8, 14.1, [21.9, 14.2]); },
    async debut(R) { await R.dits(['oudart', 'Un lit de mortier, un lit de pierres. Et on recommence jusqu’à la Toussaint.'], ['perrin', 'Une pierre, une place. Visez bien, maître : je n’ai pas envie de redescendre.']); },
    aides: [
      { id: 'baudouin', j: 0, dit: 'Baudouin. J’ai appris une autre chanson. Je la chante faux aussi.', oui: 'Trois de sable, un de chaux !' },
      { id: 'herve', j: 2, dit: 'Hervé. La chapelle était petite, ça ouvre l’appétit. Vous avez plus gros ?', oui: 'J’en prends trois ?' },
      { id: 'ysabeau', j: 1, dit: 'Ysabeau. Un seau dans chaque main, et je n’en renverse pas une goutte. Enfin, presque.', oui: 'Attention, ça éclabousse !' },
    ],
  }),

  // ── Le bas des murs ────────────────────────────────────────────────────────
  murs: {
    n: 30, lot: 3, heure: [7.6, 18.2],
    avant: () => 'Oudart a tracé le mur au cordeau. Maintenant, il faut le monter : tailler la pierre, la porter, la poser. Et recommencer.',
    avance(R, k, T) { R.S.ouvrage('ch-murs', lerp(.19, .30, k), { eq: T.eq.filter(q => q.a.j === 2).length * 3 }); R.S.date(1164 + floor(k * 2.99), .34 + (k * 3 % 1) * .30); },
    pose(R, T) {
      const M = R.M, S = R.S, s = R.s; S.atelier('puits', 'loge', 'forge'); S.ouvrage('ch-fond', 1, { d: 1 }); S.gens({ tailleurs: 0, manoeuvres: 0, forgerons: 0 }); S.reserve({ pierre: .1, bois: .05, chaux: .15, fer: .2, taille: .1 }); s.cour = .28; s.bel = 1; s.rude = .3; R.meteo({ cover: .26, pluie: 0, vent: .6 }); R.heure(lerp(7.6, 18.2, T.k), true); R.dh = 0; R.pret();
      T.B = banc(R, 23.4, 22.6, .15); T.B2 = banc(R, 19.6, 23.6, .1); R.chose('tasP').sol(25.6, 24.6, .2); const r = R.qui('renaud'), o = R.qui('oudart'); R.Ma.pose(21.4, 26.4, [24, 14]); r.pose(24.6, 25.4, [21.4, 26.4]); o.pose(20.0, 21.4, [21.4, 26.4]);
    },
    mur(T, neuf) { const M = T.R.M, w = T.R.s.works['ch-murs']?.p; if (neuf && w != null && M.vp['ch-murs'] !== w) { M.vp['ch-murs'] = w; M.B.set('ch-murs', w, 0); } const p = M.vp['ch-murs']; if (T.mu?.p !== p) T.mu = { p, q: assise(T.R, 'ch-murs', [26, 16], { filtre: i => i.p.z > 7 && /Wall|chapel/.test(i.p.key) }) }; return T.mu.q; },
    async debut(R) { await R.dits(['renaud', 'Trois coups par pierre. Pas quatre.'], ['oudart', 'Il est bavard, ce matin.']); },
    etapes: [
      taille(),
      { nom: 'Prendre les pierres', nom2: 'Vider la brouette', ic: 'main', porte: 1, par: 3, charge: { brouette: 'B' }, but: 'Chargez les pierres taillées dans la brouette.', but2: 'Videz-la au pied du mur.', paie: 2, r: 1.7, r2: 2.9, ou: T => { const p = TRAVAUX.murs.pied(T); return [p[0], GND + .3, p[1]]; }, objet: 'bloc', range: (T, i) => { const [x, z] = TRAVAUX.murs.pied(T), q = i % 6, X = x - .5 + (q % 3) * .56, Z = z + floor(q / 3) * .46; return [X, T.R.M.C.ground(X, Z) + .13 + floor(i / 6) * .27, Z, .1 * q]; }, aide: { ou: (T, i) => { const [x, z] = TRAVAUX.murs.pied(T); return [x + .2 + i, z + 2.4, PI]; } } },
      { perche: 1, nom: 'Poser les pierres', nomG: 'Poser', ic: 'pose', but: 'Montez les pierres à leur place.', paie: 3, r: 2.4, ou: T => { const q = TRAVAUX.murs.mur(T), p = TRAVAUX.murs.pied(T); return q ? [p[0] + .9, GND + .9, p[1] - .6] : [p[0], GND, p[1]]; }, fait: enHaut(), aide: { ou: (T, i) => { const p = TRAVAUX.murs.pied(T); return [p[0] + 1.6, p[1] - .4, PI]; }, geste: 'pose', outil: 'TROWEL', s: 13 } },
    ],
    /** Au pied de l'échafaudage. */
    pied(T) { const q = this.mur(T); if (!q) return [22, 16.4]; const x = clamp(q.f.x, 8, 36), M = T.R.M; let z = 14.6; for (; z < 22 && !T.R.Ma.libre(x, z, M.C.ground(x, z)); z += .3); return [x, z + .5]; },
    aides: [
      { id: 'thierry', j: 0, dit: 'Thierry. Je taille toujours droit, et toujours pas le lundi.', oui: 'On est mardi, au moins ?' },
      { id: 'mathilde', j: 1, dit: 'Mathilde. Vos pierres, je les porte, et je ne demande pas où. C’est vous le maître.', oui: 'Au pied du mur, c’est ça ?' },
      { id: 'garin', j: 2, dit: 'Garin. Vous vous souvenez de mes cousins ? Eux, ils se souviennent de vous.', oui: 'Les cousins ! On remonte !' },
    ],
  },

  // ── Plus haut que deux hommes ──────────────────────────────────────────────
  hauts: elever({
    n: 24, lot: 3, L: [['ch-murs', .31, .56]], ref: [23, 16], col: q => q.z > 13, B: [23.4, 22.6, .15], B2: [19.6, 23.6, .1], filtre: i => i.p.z > 7 && /Wall|chapel/.test(i.p.key), date: k => [1167 + floor(k * 1.99), .34 + (k * 2 % 1) * .3], ouvrages: ['ch-fond', 'ch-murs'],
    async fait(R) { const H = R.s.choix.haut || 30; if (R.s.par.H !== H) await R.J.rebatit({ H }); },
    avant: R => `${toise(R)}. Oudart l’a dit aux maçons, et les maçons l’ont dit à leurs fils. À partir d’ici, une pierre ne se porte plus. Elle se tire.`,
    monde(R) { R.S.atelier('puits', 'loge', 'forge'); finis(R, ['ch-fond']); R.S.reserve({ pierre: .1, bois: .15, chaux: .2, fer: .2, taille: .2 }); },
    place(R, T) { R.chose('tasP').sol(25.6, 24.6, .2); R.Ma.pose(21.4, 26.4, [24, 14]); R.qui('renaud').pose(24.6, 25.4, [21.4, 26.4]); R.qui('colin').pose(20.0, 21.4, [21.4, 26.4]); },
    async debut(R) { await R.dits(['renaud', 'La poulie est en haut, la corde est en bas. Entre les deux, il y a vos bras.'], ['colin', 'Et si la pierre retombe ?'], ['renaud', 'On évite d’être dessous.']); },
    mots: { 3: ['colin', 'D’en haut, on voit par-dessus les maisons !'], 6: ['renaud', 'Celle-là penche un peu. Comme moi.'] },
    etapes: [taille(), leve(), pose()],
    aides: [
      { id: 'thierry', j: 0, dit: 'Thierry. Quatre ans de murs, et pas un seul lundi. Je tiens les comptes.', oui: 'Demain, c’est dimanche !' },
      { id: 'guibert', j: 1, dit: 'Guibert. Dites-moi quand m’arrêter. Moi, j’oublie.', oui: 'Ho… hisse !' },
      { id: 'garin', j: 2, eq: 7, dit: 'Les cousins ont des cousins, maintenant. On monte tous, ou personne ne monte.', oui: 'Tout le monde aux échelles !' },
    ],
  }),

  // ── Les voûtes basses ──────────────────────────────────────────────────────
  basses: elever({
    n: 24, lot: 3, nb: 4, L: [['ch-vbas', .53, .9]], cherche: surCintre, bas: 1, places: [[4.9, 7.62, 8.7, -1, 0], [4.9, 7.62, 10.3, -1, 0]], /* l'arc qui ferme le bas-côté : d'ici, on voit les voûtes se finir */ ref: [14, 9], P: [13.2, 4.1, PI, 13.6], W: [9.0, -1.6], date: k => [1170 + floor(k * 1.99), .5 + (k * 2 % 1) * .25], ouvrages: ['ch-fond', 'ch-murs', 'ch-vbas'],
    avant: () => 'Une voûte, c’est un arc de bois qu’on couvre de pierres, et qu’on enlève quand elles se tiennent toutes seules. Il y en a dix-huit à faire. On commence par la première.',
    monde(R) { R.S.atelier('puits', 'loge', 'forge', 'charpente'); finis(R, ['ch-fond', 'ch-murs']); R.S.reserve({ pierre: .1, bois: .4, chaux: .25, fer: .3, taille: .3 }); },
    etat: { strike: 0 },
    place(R, T) { interieur(R); T.tas = [2.0, 5.2]; R.chose('tasP').sol(...T.tas, .3); R.Ma.pose(7.6, .6, [12, 3]); R.qui('renaud').pose(9.6, 3.0, [7.6, .6]); R.qui('colin', 'colin2').pose(12.4, .6, [7.6, .6]); },
    async debut(R) { await R.dits(['renaud', 'Des pierres minces, pour la voûte. Elles ne portent rien, elles ferment.'], ['colin', 'Je vous prête ma roue, maître. Je l’ai graissée ce matin.']); },
    mots: { 3: ['colin', 'Pas trop vite ! Elle prend goût !'], 6: ['renaud', 'Encore deux, et elle se ferme comme une bouche.'] },
    etapes: [
      porteur('V', { but: 'Prenez une brouette de pierres de voûte, dehors.', range: auPied(.95), aide: { ou: T => T.L ? [T.L.x - 2.3, T.L.z - .4, PI / 2] : [10, 3] } }),
      leve({ roue: 1, type: 'voussoir', qui: 'renaud' }), pose({ but: 'Montez poser les pierres sur le cintre.', geste: voussoyer, haut: 1 }),
    ],
    aides: [
      { id: 'mathilde', j: 0, dit: 'Mathilde, encore. Vos pierres ont maigri, maître. Moi aussi, d’ailleurs.', oui: 'Attention la marche !' },
      { id: 'aubry', j: 1, dit: 'Aubry. Je marche dans des roues. On ne va nulle part, mais on dort très bien.', oui: 'Et c’est reparti pour Paris !' },
      { id: 'garin', j: 2, eq: 5, dit: 'Garin. Je compte onze cousins. Il y en a peut-être un qui n’est pas de la famille.', oui: 'Montez, on comptera là-haut !' },
    ],
  }),

  // ── Tribunes et murs hauts ─────────────────────────────────────────────────
  tribunes: elever({
    n: 30, lot: 3, L: [['ch-trib', .128, 1, 4, { eq: 0 }], ['ch-haut', 0, .985, 6, { eq: 0 }]], ref: [20, 16], filtre: i => i.p.z > 0 && i.p.x > 6, P: (T, q) => q.q.z > 12 ? null : CULEE(12.5), W: [28.6, 21.4], B: [21.4, 23.0, .1], B2: [17.6, 23.8, .1], date: k => [1177 + floor(k * .99), .46 + k * .3], ouvrages: ['ch-fond', 'ch-murs', 'ch-vbas', 'ch-trib', 'ch-haut'],
    avant: () => 'Au-dessus des voûtes basses, on élève les tribunes. Et par-dessus les tribunes, les grands murs, avec leurs fenêtres. À la fin, il n’y aura plus rien au-dessus de vous.',
    monde(R) { R.S.atelier('puits', 'loge', 'forge', 'charpente'); finis(R, ['ch-fond', 'ch-murs', 'ch-vbas']); R.S.reserve({ pierre: .1, bois: .4, chaux: .25, fer: .3, taille: .3 }); },
    place(R, T) { R.chose('tasP').sol(23.6, 25.0, .2); R.Ma.pose(24.4, 26.6, [24, 14]); R.qui('renaud').pose(26.4, 24.4, [24.4, 26.6]); R.qui('colin', 'colin2').pose(23.0, 21.0, [24.4, 26.6]); },
    async debut(R) { await R.dits(['colin', 'J’ai démonté la roue, et je l’ai remontée dehors. Il me reste deux chevilles. Je ne sais pas d’où.'], ['renaud', 'Il montera derrière vous, maître. Pas avant.']); },
    mots: { 3: ['colin', 'Les tribunes sont finies ! On pourrait y danser !'], 6: ['renaud', 'Là-haut, on ne parle plus. On garde son souffle.'], 8: ['colin', 'Un corbeau s’est posé sur le mur. Il a l’air d’accord.'] },
    etapes: [taille(), leve({ roue: 1, qui: 'colin' }), pose()],
    aides: [
      { id: 'thierry', j: 0, dit: 'Thierry. J’ai un fils, maintenant. Il taille droit. Sauf le lundi.', oui: 'C’est de famille !' },
      { id: 'pernelle', j: 1, dit: 'Pernelle. Mon mari marche dans la roue du port. Moi, je veux la même, avec une vue.', oui: 'On monte, on monte !' },
      { id: 'garin', j: 2, eq: 8, dit: 'Garin. Les cousins demandent plus : c’est plus haut. Ils ont fait le calcul avec leurs doigts.', oui: 'Et on ne regarde pas en bas !' },
    ],
  }),

  // ── La charpente ───────────────────────────────────────────────────────────
  charpente: elever({
    n: 8, L: [['ch-char', .095, .235]], cherche: acote, dir: [0, 1], ref: [16, 8], filtre: i => /trib/.test(i.p.key) && i.p.z > 0, decale: () => [0, -.75, 2.0], ouvrages: [...HAUT, 'ch-char'], P: CULEE(12.5), W: [22.6, 21.6], B: [17.6, 25.2, .1], B2: [13.4, 25.8, .05], tronc: 1, date: k => [1178, .82 + k * .17],
    async fait(R) { delete R.s.works['ch-vout']; },
    avant: R => (R.s.choix.toit ? 'Renaud a démonté ses pierres mouillées sans dire un mot. ' : '') + 'Mahaut a couché une forêt pendant l’hiver. Ses chênes arrivent un par un, ronds et pleins de mousse. Il faut qu’ils deviennent un toit.',
    monde(R) { R.S.atelier('puits', 'loge', 'forge', 'charpente'); finis(R, HAUT); R.S.reserve({ pierre: .1, bois: .6, chaux: .2, fer: .3, taille: .2 }); },
    place(R, T) { for (const [x, z, a] of [[19.9, 27.6, .08], [20.1, 28.2, .02], [20.0, 28.8, -.05]]) R.chose('bille').sol(x, z, a, .15); R.Ma.pose(16.4, 28.6, [17, 14]); R.qui('mahaut').pose(18.8, 26.6, [16.4, 28.6]); R.qui('colin', 'colin2').pose(21.4, 24.2, [16.4, 28.6]); },
    async debut(R) { await R.dits(['mahaut', 'Un arbre, c’est rond. Une poutre, c’est carré. Entre les deux, il y a la hachette.'], ['colin', 'Et les copeaux ?'], ['mahaut', 'Dans tes chaussures, tu verras. Pendant des mois.']); },
    mots: { 3: ['mahaut', 'Bien. Celle-là, je n’aurai pas à la refaire.'], 6: ['colin', 'Ça sent le bois jusque chez ma mère !'] },
    etapes: [
      taille({ nom: 'Équarrir', but: 'Équarrissez un tronc, sur les tréteaux.', fait: equarrir, objet: 'solive', range: (T, i) => { const x = T.B.x + 2.6 + (i & 1) * .06, z = T.B.z - .7 - i * .3; return [x, T.R.M.C.ground(x, z) + .11, z, .04 * (i % 3)]; }, aide: { ou: (T, i) => [T.B2.x, T.B2.z + .62, PI], geste: 'equarrit', outil: 'AXE', s: 12 } }),
      leve({ roue: 1, type: 'solive', qui: 'mahaut', but: 'Levez la poutre, avec la roue.' }), pose({ nom: 'Monter cheviller', nomG: 'Cheviller', ic: 'frappe', but: 'Montez assembler la poutre.', geste: cheviller, haut: 1 }),
    ],
    aides: [
      { id: 'foulques', j: 0, dit: 'Foulques. J’ai fait des bateaux. Un toit, c’est un bateau à l’envers, avec moins de poissons.', oui: 'Reculez, ça vole !' },
      { id: 'pernelle', j: 1, dit: 'Pernelle. La vue était très bien. J’y retourne quand vous voulez.', oui: 'En avant !' },
      { id: 'anselme', j: 2, eq: 4, dit: 'Anselme. C’est Mahaut qui m’a tout appris, même à me taire. Voilà, j’ai fini de parler.', oui: 'J’y vais.' },
    ],
  }),

  // ── Le plomb ───────────────────────────────────────────────────────────────
  plomb: elever({
    n: 21, lot: 3, L: [['ch-char', .505, 1]], cherche: acote, dir: [0, 1], ref: [16, 9], filtre: i => /tribLead|RoofL/.test(i.p.key) && (i.p.z > 0 || /Roof/.test(i.p.key)), decale: i => /trib/.test(i.p.key) ? [0, -.62, 2.0] : null, ouvrages: [...HAUT, 'ch-char'], P: CULEE(12.5), W: [22.6, 21.6], date: k => [1179, .55 + k * .4],
    avant: () => 'Le plomb est venu d’Angleterre par la rivière. Une feuille pèse autant qu’un moine. Mahaut dit qu’elles sont plus faciles à plier.',
    monde(R) { R.S.atelier('puits', 'loge', 'forge', 'charpente'); finis(R, HAUT); R.S.reserve({ pierre: .1, bois: .3, chaux: .2, fer: .3, plomb: .4, taille: .2 }); },
    place(R, T) { T.tas = [27.0, 25.0]; for (let i = 0; i < 5; i++) R.chose('feuilleP').pose(T.tas[0] + .02 * (i % 2), R.M.C.ground(...T.tas) + .02 + i * .05, T.tas[1], .05 * (i % 3)); R.chose('treteau').sol(T.tas[0] + 1.5, T.tas[1], .4, 0); R.Ma.pose(24.0, 27.4, [24, 14]); R.qui('mahaut').pose(25.2, 24.6, [24.0, 27.4]); R.qui('colin', 'colin2').pose(22.6, 24.0, [24.0, 27.4]); },
    async debut(R) { await R.dits(['mahaut', 'On commence par le bas du toit, et on remonte. Comme des écailles.'], ['colin', 'Et si on commence par le haut ?'], ['mahaut', 'Alors la pluie entre, et elle te remercie.']); },
    mots: { 3: ['mahaut', 'Trois clous. Le plomb bouge, au soleil. Laissez-lui de la place.'], 5: ['colin', 'Il pleut ! Non. C’est Renaud qui se lave.'] },
    etapes: [
      porteur('P', { but: 'Chargez des feuilles de plomb dans la brouette.', range: (T, i) => { const L = T.L || { x: 14.2, z: 16.3 }, x = L.x + 1.5, z = L.z + .4; return [x, T.R.M.C.ground(x, z) + .02 + i * .034, z, .08 * (i % 3)]; }, aide: { ou: T => T.L ? [T.L.x + .4, T.L.z + 2.6, PI] : [14.6, 18.9, PI] } }),
      leve({ roue: 1, type: 'feuilleP', qui: 'mahaut', but: 'Levez le plomb, avec la roue.' }), pose({ nom: 'Monter couvrir', nomG: 'Couvrir', ic: 'frappe', but: 'Montez clouer les feuilles.', geste: plomber, haut: 1 }),
    ],
    aides: [
      { id: 'herve', j: 0, dit: 'Hervé. On m’a dit que vous aviez quelque chose de lourd. J’ai couru.', oui: 'Ah oui. C’est lourd. C’est bien.' },
      { id: 'pernelle', j: 1, dit: 'Pernelle. Mon mari est jaloux de ma roue. Payez-moi bien, que je lui raconte.', oui: 'Et une, et deux !' },
      { id: 'alix', j: 2, eq: 4, dit: 'Alix. Je couvre des toits depuis l’âge de neuf ans. Je ne suis tombée que d’un seul. Il était petit.', oui: 'Je passe par l’échelle !' },
    ],
  }),

  // ── Les ogives ─────────────────────────────────────────────────────────────
  ogives: elever({
    n: 24, lot: 3, nb: 4, L: [['ch-vout', .33, .7265]], cherche: surCintre, places: T => { const y = T.R.M.plan.D.H - 1.7; return [[14.6, y, 2.6, 0, 1], [10.2, y, -2.4, 0, -1], [15.2, y + .3, 1.6, 0, 1], [9.8, y + .3, -1.4, 0, -1]]; }, ref: [13, 1.5], W: [10.6, -2.6], P: (T) => [13.2, .6, PI / 2, T.R.M.plan.D.H + 2, 1], etat: { strike: 0 }, ouvrages: [...HAUT, 'ch-char', 'ch-arcs', 'ch-vout'], date: k => [1180 + floor(k * .99), k < 1 ? .76 + k * .2 : .3],
    avant: () => 'Sous le toit, au sec, les cintres de Mahaut attendent. Il faut maintenant y poser la grande voûte, pierre après pierre, des deux côtés à la fois.',
    monde(R) { const s = R.s, S = R.S; S.atelier('puits', 'loge', 'forge', 'charpente'); finis(R, [...HAUT, 'ch-char', ...(s.choix.arc !== 0 || s.faits['5arc'] ? ['ch-arcs'] : [])]); S.reserve({ pierre: .1, bois: .3, chaux: .3, fer: .3, plomb: .1, taille: .3 }); },
    place(R, T) { interieur(R); const M = R.M, A = T.A = { x: 2.2, z: 4.6, a: 0 }; A.y = M.C.ground(A.x, A.z); R.chose('auge').pose(A.x, A.y, A.z, 0); T.pate = R.suit(new Tas(M, { rx: .58, rz: .30, h: .20, a: [.44, .34, .21], b: [.84, .81, .74], carre: 1, part: .28, mele: 1, seed: 3 })).pose(A.x, A.y + .10, A.z, 0).haut(.18); for (const [x, z, a] of [[14.8, 2.4, .3], [15.5, 1.7, 1.2]]) R.chose('voussoir').pose(x, .13, z, a); R.Ma.pose(7.6, .6, [12, 3]); R.qui('renaud').pose(9.8, 2.8, [7.6, .6]); R.qui('oudart').pose(12.0, 2.6, [7.6, .6]); if (R.s.choix.colin !== 1) R.qui('colin', 'colin2').pose(12.6, -1.4, [7.6, .6]); },
    async debut(R) { await R.dits(['oudart', 'Un côté, puis l’autre. Si un seul côté avance, le bois se tord.'], ['renaud', 'Et on ne lâche rien. En bas, il y a Oudart.']); },
    mots: { 3: ['oudart', 'Je ne regarde pas. Dites-moi quand c’est beau.'], 6: ['renaud', 'Elles se rejoignent presque. On pourrait se serrer la main.'] },
    etapes: [
      gacheur(i => [1.2 + (i % 2) * .5, -.6 - floor(i / 2) * .5]),
      leve({ roue: 1, type: 'mixte', but: 'Levez les pierres et le mortier, avec la roue.' }), pose({ but: 'Montez poser les voussoirs.', geste: voussoyer, haut: 1 }),
    ],
    aides: [
      { id: 'baudouin', j: 0, dit: 'Baudouin. Je chante toujours faux, mais sous une voûte, ça s’entendra mieux.', oui: 'Trois de sable, un de chaux !' },
      { id: 'aubry', j: 1, dit: 'Aubry. J’ai compté mes pas. Je suis allé à Rome, et je n’ai rien vu.', oui: 'Cette fois, Jérusalem !' },
      { id: 'garin', j: 2, eq: 5, dit: 'Garin. Mon plus petit cousin a trente ans. C’est lui qui montera le premier.', oui: 'Allez, le petit !' },
    ],
  }),
};
const toise = R => ({ 24: 'Douze toises', 30: 'Quinze toises', 36: 'Dix-huit toises' })[R.s.choix.haut || 30];
Object.assign(TRAVAUX, SUITE);
