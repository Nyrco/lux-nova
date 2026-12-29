import { Chandelles, Traceur, Cendre, Portail, Pouce, dalle, drap, grave, allume, rase, rafale, tireDrap, souffleCierge, verseCendre, ouvrePortail, auDoigt, YC } from '../dedicace.js';
import { perchee, auLoin, axeTour, HAUT, RAYON, NOTE, NOMS } from './ch9.js';
import { rayon } from './ch8.js';
import ch1 from './ch1.js';
import { GENS } from '../acteurs.js';
import { neuf } from '../etat.js';
import { touche } from '../gestes.js';
import { vitrer } from '../vitrail.js';
import { tetes } from '../imagier.js';
import { bancRond } from '../rose.js';
import { OEIL } from '../marche.js';
import { GND } from '../../world/terrain.js';
import { plante } from '../../world/trees.js';
import { clamp, damp, lerp } from '../../core/util.js';
const { PI, sin, cos, atan2, hypot, random, min, max, floor } = Math;
// Chapitre dix, le dernier. Le joueur est Colin, soixante-seize ans. L'église est finie, il ne reste qu'à lui donner un jour.
// Douze croix sur les murs, douze chandelles, une question d'enfant, cinq lettres dans la cendre, et quelqu'un pour s'en souvenir.
const CHOEUR = ['ch-fond', 'ch-murs', 'ch-vbas', 'ch-trib', 'ch-haut', 'ch-char', 'ch-arcs', 'ch-vout', 'ch-ver', 'ch-sol'];
const NEF = ['tr-fond', 'tr-murs', 'tr-haut', 'tr-char', 'tr-vout', 'tr-sol', 'tr-ver', ...['n1', 'n2'].flatMap(n => ['fond', 'murs', 'vbas', 'trib', 'haut', 'char', 'arcs', 'vout', 'ver', 'sol'].map(k => n + '-' + k))];
const FACADE = ['fa-fond', 'fa-port', 'fa-rose', 'fa-tourN', 'fa-tourS', 'fa-ver', 'fa-sol'];
const TOUT = [...CHOEUR, ...NEF, ...FACADE];
const AGE = { jehanne: 'jehanne4', oudin: 'oudin2', perrin: 'perrin3', heloise: 'heloise3', lambert: 'lambert3' };
const assise = (x, z, vx, vz) => { const a = atan2(vx - x, vz - z), s = sin(a), c = cos(a); return { x, z, a, a2: (u, d = 0) => [x + c * u + s * d, z - s * u + c * d] }; };
const SC = ['croix', 'qui', 'frappe', 'lettres', 'colin', 'soir'], TEMPS = {
  croix: { an: 1230, f: .468, j: 171, h: 15.1, c: .12 }, qui: { an: 1230, f: .468, j: 171, h: 22.7, c: .10 }, frappe: { an: 1230, f: .471, j: 172, h: 9.2, c: .14 },
  lettres: { an: 1230, f: .471, j: 172, h: 16.02, c: .08 }, colin: { an: 1236, f: .471, j: 172, h: 16.1, c: .08 }, soir: { an: 1236, f: .471, j: 172, h: 20.6, c: .10 },
};
const fil = f => f().catch(e => { if (!e?.fin) throw e; });
/** Nu des murs bas, vers l'église. */
const MUR = 11.9;
/** Les onze croix déjà peintes : [x, z, nx, nz]. Au midi, celles que Colin allumera ; au nord, celles de Jehanne. Ameline est sous la tour, là où était sa cuisine. */
const onze = (w, long) => { const X = long ? [-40.625, -34.375, -21.875, -9.375] : [-28.125, -28.125, -21.875, -9.375], N = long ? [-28.125, -21.875, -9.375] : [-21.875, -15.625, -9.375]; return { perrin: [w + .9, 3.75, 1, 0], ameline: [w + 6.25, 17.85, 0, -1], aelis: [X[1], MUR, 0, -1], oudart: [X[2], MUR, 0, -1], thibaud: [X[3], MUR, 0, -1], n0: [X[0], -MUR, 0, 1], n1: [N[0], -MUR, 0, 1], n2: [N[1], -MUR, 0, 1], n3: [N[2], -MUR, 0, 1], tn: [4.55, -17.95, 0, 1], ts: [4.55, 17.95, 0, -1] }; };
/** Les trois murs nus où peut venir la douzième : près de la porte, sur la première pierre, dans le coin froid. */
const trois = w => [[w + .9, -3.75, 1, 0], [21.875, MUR, 0, -1], [21.875, -MUR, 0, 1]];
/** La cendre : deux bandes en croix, et toutes les lettres. */
const BANDES = ['ABCDEF  GHIKLM', 'NOPQRS  TVXYZ '];
/** Ce que Jehanne dit des lettres qui ne sont pas la bonne. */
const LETTRES = { A: 'Un A. C’est Aélis.', B: 'Un B. Comme banc.', C: 'La lune. Vous l’avez déjà.', D: 'Un D. Comme demain.', E: 'Un E. Elle est presque partout. Pas chez vous.', F: 'Un F. Comme froid.', G: 'Un G. C’est Gautier. Il signait en grand.', H: 'Un H. C’est Héloïse. On ne l’entend pas. Elle, si.', I: 'Le fil à plomb. Il viendra.', K: 'Un K. Personne ne sait à quoi il sert.', L: 'L’équerre. Elle viendra.', M: 'Un M. C’est Mahaut. Deux pointes, comme elle.', N: 'Presque la même que la première. Attendez.', O: 'Le puits. Il viendra.', P: 'Un P. C’est là que je me suis arrêtée, la première fois.', Q: 'Un Q. C’est un puits, avec le seau tombé à côté.', R: 'Un R. C’est Renaud.', S: 'Un S. Il ne tient pas debout.', T: 'Un T. C’est Thibaud.', V: 'Un V. C’est un compas.', X: 'Un X. C’est votre croix. Elle aussi, c’était une lettre.', Y: 'Un Y. C’est un arbre. Pas vous.', Z: 'Un Z. Après, on recommence.' };

const ch = {
  gratuit: 1, titre: { rang: 'Chapitre dix', nom: 'La dédicace', image: 'eglise' },
  texte: Q => ch.annee(Q) + ' Plus d’échafaudages, plus de grues. On entend de nouveau les oiseaux. Demain, l’évêque vient donner un jour à l’église.',
  annee: Q => `Juin ${1230 + ch.retard(Q)}.`, retard: Q => (Q.s.choix.casse ? 2 : 0) + (Q.s.faits['9refonte'] ? 1 : 0),
  ouvrages: TOUT,
  pose(Q, i) {
    const M = Q.M, S = Q.S, s = Q.s, k = Q.k = {}, w = k.w = M.plan.D.xF, n = SC[i], t = TEMPS[n], voix = s.choix.voix ?? 0, nuit = n === 'qui' || n === 'soir'; s.prof = 1; s.rude = .1; s.bel = 1; s.grue = false; s.cour = .1; s.qui = i < 4 ? 'colin' : 'jehanne'; for (const id of TOUT) S.ouvrage(id, 1, { eq: 0, ...(/fond$/.test(id) ? { d: 1 } : /vout|vbas/.test(id) ? { strike: 1 } : {}) });
    s.flags.sacre = nuit ? 0 : 2; s.flags.vieille = [0, 0]; s.flags.maison = s.choix.long ? 0 : 1; s.flags.peint = 1; for (const f of ['mur', 'bouche', 'portes']) delete s.flags[f];
    S.date(t.an + ch.retard(Q), t.f); S.atelier('puits', 'loge'); S.gens({ tailleurs: 0, sculpteurs: 0, charpentiers: 0, forgerons: 0, verriers: 0, manoeuvres: 0 }); S.reserve({ pierre: 0, bois: 0, chaux: 0, fer: 0, plomb: 0, verre: 0, taille: 0 });
    Q.meteo({ cover: t.c, pluie: 0, vent: .2 }); M.jourFixe = t.j; Q.heure(t.h, true); Q.dh = 0; M.brasier = null; Q.pret(); k.ev = vitrer(Q); tetes(Q, { peint: 1, yeux: s.choix.yeux ?? 1 }); { const o = plante(M.P, M.trees.mat, w - 14.9, 14.7, 10.4); Q.suit({ ote() { M.P.remove(o); } }); }
    const pers = k.pers = (id, x, z, v, g, o) => Q.qui(id, AGE[id] || id).pose(x, z, v, g, o); k.R = RAYON[voix]; k.f = NOTE[voix]; { const [x, z] = axeTour(w); if (Q.J.son_) Q.J.son_.notre = { f: k.f, ou: [x, HAUT + 3, z] }; }
    { const b = k.b = assise(w - 17.6, 9.8, w - 5, 4.6); (s.choix.rose === 2 || s.choix.casse ? bancRond(Q) : Q.chose('banc')).pose(b.x, GND, b.z, b.a); }
    // les croix, leurs bras de fer, et la dalle là où le rouge est passé
    const C = k.C = new Chandelles(Q), O = onze(w, s.choix.long); for (const id in O) { const q = O[id], fini = !(n === 'croix' && id === 'n0'); C.croix(id, q, [q[2], q[3]], { fini, bras: fini, allumee: i > 1 ? 1 : 0 }); } if (n === 'croix') C.de('n0').c.cercle(2).arcs(4).rouge(3.35);
    const B = k.B = rayon(M, 16.65, 1.18, .905), D = k.D = dalle(Q, B[0], B[1], PI / 2); void D; k.mot = B[0] - 1.12 - .46; k.T3 = trois(w);
    if (i) { const q = k.T3[s.choix.croix ?? 0]; k.l12 = C.croix('colin', q, [q[2], q[3]]); k.l12.jamais = 1; if (n === 'soir') k.l12.k = k.l12.v = 1; }
    const xc = k.xc = B[0] - 2.7 - 9.05; k.X = [[[xc - 9.05, -4.6], [xc + 9.05, 4.6]], [[xc - 9.05, 4.6], [xc + 9.05, -4.6]]];
    if (n === 'croix') {
      const b = k.b; Q.Ma.pose(...b.a2(0, 1.1), [w - 2, 2]); Q.Ma.p = .25; pers('oudin', ...b.a2(.35, 2.5), b.a2(0, 1.1)); const N = O.n0; pers('jehanne', N[0] - .55, N[1] + .95, [N[0], N[1]]); Q.chose('seauChaux').pose(N[0] - .25, 0, N[1] + .52, 1); C.pied('pied', N[0] + .52, N[1] + .46, { f: 2.4 });
      k.po = new Portail(Q, { barre: 0 }).ouvre(1, 0); const q = k.bp = assise(w + 1.42, 3.75, w + 6, 3.75); Q.chose('banc').pose(q.x, 0, q.z, q.a); pers('perrin', ...q.a2(.1, -.03), q.a, 'assis'); { const R = rayon(M, 15.1, 1.02, .388, .673), a = atan2(w - R[0], 3 - R[1]), s = sin(a), c = cos(a); k.H = { a, main: R }; pers('heloise', R[0] - s * .43 + c * .14, R[1] - c * .43 - s * .14, a, 'paume'); Q.P.heloise.salue = 0; } const L = k.T3[1]; Q.chose('tabouret').pose(L[0] + 1.1, 0, L[1] - .55, PI); pers('lambert', L[0] + 1.1, L[1] - .58, PI, 'assis');
      k.drap = drap(Q, B[0], B[1], PI / 2);
    }
    if (n === 'qui') {
      Q.Ma.pose(w + 5.6, 1.2, [w + 1, 3.6]); const q = k.bp = assise(w + 1.42, 3.75, w + 6, 3.75); Q.chose('banc').pose(q.x, 0, q.z, q.a); pers('perrin', ...q.a2(-.62, -.03), q.a, 'assis'); Q.P.perrin.vu = 0; pers('oudin', w + 6.7, -.9, [w + 5.6, 1.2]); C.porteur(pers('jehanne', w + 4.9, -.4, [w + 5.6, 1.2])); k.po = new Portail(Q); C.porte(1);
      k.drap = drap(Q, B[0], B[1], PI / 2); { const l = C.de('aelis'); k.pouce = [l.x - .41, 1.252, l.z]; Q.suit(new Pouce(M, k.pouce, l.n)); }
    }
    if (i === 2 || i === 3) k.A = k.X.map((q, j) => Q.suit(new Cendre(M, q[0], q[1], BANDES[j], { plein: i > 2 ? 1 : 0 })).lettres(i > 2 ? 14 : 0));
    if (i > 1) k.W = xc - 9.05; if (i > 2) k.N = Q.suit(new Cendre(M, [k.mot, -.10], [k.mot, 1.90], `COLIN`, { w: .68, ligne: 1, h: .36, trait: .046, plein: i === 3 ? 1 : 0 })); if (i > 3) grave(Q, k.N);
    if (n === 'frappe') {
      const W = k.W, dehors = [w, 1.6, .8]; Q.Ma.pose(W - 2.4, -1.5, [W + 4, -2.6]); pers('jehanne', W + .1, -3.0, [W - 2.4, -1.5]); k.pa = Q.chose('cendre').pose(W - .55, 0, -3.55, .6); k.po = new Portail(Q); C.pied('seuil', k.po.x + 2.55, -1.65, { f: 3 });
      const q = k.bp = assise(w - 6.1, 2.75, w, 1.0); Q.chose('banc').pose(q.x, GND, q.z, q.a); pers('perrin', ...q.a2(.1, -.03), q.a, 'assis'); pers('eveque', w - 1.9, 1.02, [w + 2, 1.0], 'crosse'); pers('oudin', w - 1.8, -1.15, [w + 2, -1]); pers('heloise', w - 6.6, 1.7, [w, 1]); pers('lambert', w - 6.0, -.9, [w, 1]);
      k.fo = Q.foule([['moine', w - 3.2, 2.1], ['moine', w - 3.4, -.1], ['femme', w - 7.4, 3.6], ['bourgeois', w - 7.9, 2.7], ['enfant', w - 5.0, 1.0], ['manant', w - 6.2, .5], ['femme', w - 7.6, -.4], ['macon', w - 9.2, 2.1], ['charpentier', w - 8.6, .9], ['enfant', w - 5.0, -1.4], ['femme', w - 8.4, 3.0]].map(([r, x, z], j) => [r, x, z, [w, .8 + (j % 3) * .2]]), dehors, 'f');
    }
    if (n === 'lettres') { const W = k.W; Q.Ma.pose(W - 5.6, .5, [W + 4, .2]); pers('jehanne', W - .9, -.7, [W - 5, .4]); C.pied('t1', W + 1.0, -2.3, { f: 2.2 }); C.pied('t2', W + 1.0, 2.3, { f: 2.2 }); C.sol('n0', k.mot + .10, -.42, { f: 1.7 }); C.sol('n1', k.mot + .10, 2.22, { f: 1.7 }); k.tab = Q.chose('tabouret').pose(B[0] + .1, .012, B[1] + 1.35, .4); }
    if (i > 3) { const q = k.bp = assise(w + 1.42, 3.75, w + 6, 3.75); Q.chose('banc').pose(q.x, 0, q.z, q.a); pers('perrin', ...q.a2(.1, -.03), q.a, 'assis'); k.po = new Portail(Q, { barre: 0 }).ouvre(1, 0).ouvre(1, 1); }
    if (n === 'colin') {
      const b = k.b, q = b.a2(-.2, -.02), pr = !(s.choix.croix ?? 0), l = C.de('thibaud'); Q.Ma.pose(...b.a2(-.2, 1.0), b.a); k.oeil = [q[0], GND + 1.19, q[1]]; pers('coline', ...b.a2(-.16, 1.12), b.a + PI); Q.ui.paupieres(1, 1);
      C.porteur(pr ? pers('oudin', l.x - 1.1, l.z - 1.5, [l.x - 6, l.z - 5]) : pers('oudin', w + 3.6, 1.7, [w - 2, 1.6]));
    }
    if (n === 'soir') { const V = s.choix.long ? [3, 1] : [9.8, -3.7]; Q.Ma.pose(...V, [V[0] - 30, V[1] + (s.choix.long ? .4 : 1.6)]); Q.Ma.p = .05; pers('coline', k.mot + .1, 2.75, [k.mot, 1.2]); pers('oudin', w + 3.6, 1.7, [w - 2, 1.6]); C.nb = 8; C.nuit = 10; M.pose = 2.6; }
  },
  scenes: [
    // ── La douzième croix ────────────────────────────────────────────────────
    async Q => {
      const k = Q.k, M = Q.M, m = Q.Ma, S = Q.s, w = k.w, C = k.C, o = Q.P.oudin, F = S.faits; await Q.attend(1.1);
      await Q.dits(['oudin', 'Maître ! Vous êtes réveillé !'], ['oudin', 'Ma mère vous attend, là-bas, près du mur. Elle dit que l’évêque n’a pas de patience, lui.']); o.accompagne(true);
      fil(async () => { await Q.quand(() => m.x > w + 1.5); Q.anime(3, z => { M.pose = lerp(1, 1.5, z); }); await Q.attend(1.8); Q.crie('oudin', 'Moi, je regarde toujours en l’air. Et puis je me cogne.', 3.6); });
      await Q.rejoint('jehanne', 'Entrez dans l’église, et trouvez Jehanne.'); await Q.dits(['jehanne', 'Il faut douze croix aux murs, une par apôtre. Demain, l’évêque les bénit.', { montre: [C.de('n0').x, YC, C.de('n0').z] }], ['jehanne', 'Et chaque année, au même jour, on allumera leurs douze chandelles.']);
      { const r = await Q.choix('jehanne', 'J’en ai peint onze. La douzième est pour vous, maître.', ['Je ne sais pas écrire.', 'Où la voulez-vous ?']); await Q.dit('jehanne', r ? 'C’est vous qui la regarderez. Moi, j’en ai déjà onze.' : 'Une croix, vous savez. Vous en avez signé toute la maison.'); } await Q.dit('jehanne', 'Il reste trois murs nus. Demandez à ceux qui habitent dessous.'); Q.tait(); Q.apprend('croix');
      const P = Q.P.perrin, H = Q.P.heloise, L = Q.P.lambert, sous = S.choix.sous ?? 0;
      await Q.besoins('10', [
        { k: 'porte', qui: 'perrin', nom: 'Parler à Perrin', appel: 'Par ici ! Je me lèverais bien, mais j’ai essayé hier.', but: 'Perrin est assis près de la grande porte.', async fait() {
          await Q.dits(['perrin', 'Le mur d’en face ? Il est bien. On voit entrer les gens avant qu’ils vous voient.', { montre: [k.T3[0][0], YC, k.T3[0][1]] }], ['perrin', 'Mais quand la porte s’ouvre, ça souffle. Mon bonnet est déjà parti deux fois.']); Q.tait(); await Q.attend(.3); await Q.dit('perrin', 'Aidez-moi à me lever, pour voir.'); Q.tait();
          const a = k.bp.a, s = sin(a), c = cos(a), X = k.bp.a2(.1, 1.20), Y = k.bp.a2(.1, 1.50), p0 = [P.x, P.z]; let u = 0, v = 0; P.fait('tend'); m.fige([X[0], 1.50, X[1]], [P.x, 1.04, P.z], .8);
          const main = g => { const y = lerp(.93, 1.02, v), d = lerp(.49, .60, v), l = .155 * g; return { g: [P.x + s * d + c * l, y, P.z + c * d - s * l], ax: [c * g * .35, .93, -s * g * .35], dn: [-s, -.12, -c] }; }; Q.mainsScene = () => ({ d: main(1), g: main(-1) }); await Q.attend(.7);
          Q.but('Tirez Perrin par les mains.'); await Q.tiens('Tirer', 'main', (dt, on) => { u = clamp(u + (on ? dt / 1.8 : -dt * .7)); const g = u > (P.geste === 'hisse' ? .30 : .55) ? 'hisse' : 'tend'; if (g !== P.geste) { P.fait(g); Q.J.son(g === 'hisse' ? 'grince' : 'bois'); } v = damp(v, g === 'hisse' ? 1 : 0, 9, dt); return u >= 1; }); Q.but(null);
          P.fait('repos'); Q.mainsScene = null; await Q.anime(.8, z => { P.p.x = p0[0] + s * .24 * z; P.p.z = p0[1] + c * .24 * z; m.fixe.p = [lerp(X[0], Y[0], z), lerp(1.50, 1.60, z), lerp(X[1], Y[1], z)]; m.fixe.v = [P.x, lerp(1.04, 1.42, z), P.z]; }); await Q.attend(.9); await Q.dit('perrin', 'Voilà. … On était mieux assis.', { libre: 1 }); Q.tait(); await Q.toc('Le rasseoir', 'main');
          P.fait('hisse'); await Q.anime(.7, z => { P.p.x = p0[0] + s * .24 * (1 - z); P.p.z = p0[1] + c * .24 * (1 - z); m.fixe.v = [P.x, lerp(1.42, 1.04, z), P.z]; }); P.fait('assis'); Q.J.son('bois'); await Q.attend(.6); m.defige(...k.bp.a2(.5, 1.7)); Q.garde();
        } },
        { k: 'froid', qui: 'heloise', nom: 'Parler à Héloïse', appel: 'Qui passe devant mon bleu ?', but: 'Héloïse se tient dans la lumière de la rose.', async fait() {
          H.salue = 1; await Q.dits(['heloise', 'C’est vous, Colin ? Je ne vois plus que les couleurs. Ça tombe bien, c’est mon métier.'], ['heloise', 'Alors je suis la rose. Toute la journée, elle traverse l’église. Moi aussi.']); Q.tait(); H.salue = 0; H.vu = 0;
          const { a, main: R } = k.H, s = sin(a), c = cos(a); m.fige([R[0] + s * .60 + c * .10, 1.58, R[1] + c * .60 - s * .10], [R[0] - s * .10 + c * .06, 1.0, R[1] - c * .10 - s * .06], 1.1); await Q.attend(1.2); const r = await Q.choix('heloise', 'Dites-moi ce que j’ai dans la main.', ['Du rouge.', 'Du bleu.']); await Q.dit('heloise', r ? 'Non. Il fait chaud. C’est du rouge. … Vous vieillissez, Colin.' : 'Je sais. Il chauffe. Je voulais voir si vous, vous le voyiez encore.'); H.vu = 1; H.salue = 1; m.defige(R[0] + s * 1.0, R[1] + c * 1.0);
          await Q.dit('heloise', 'Mettez-la au fond, à gauche. Le soleil n’y va jamais. Une flamme, là, on la verrait de partout.', { montre: [12, 3, -9] }); Q.tait();
        } },
        { k: 'pierre', qui: 'lambert', nom: 'Parler à Lambert', appel: 'Au fond, à droite ! Je garde votre pierre !', but: 'Lambert est assis au bout du chœur, à droite.', async fait() {
          await Q.dit('lambert', 'Vous savez ce qu’il y a là-dessous ? Votre première pierre.', { montre: [k.T3[1][0], .1, k.T3[1][1]] }); await Q.dit('lambert', ['Avec une pièce neuve. Elle a soixante-six ans. Elle n’a rien acheté.', 'Avec tous les noms. Et une croix. La vôtre. La première que vous ayez faite.', 'Il n’y a rien avec. La pierre suffisait.'][sous]); await Q.dit('lambert', 'Pas de vent, pas de froid. C’est un bon mur. Sage. Vous n’aimerez pas.'); Q.tait();
        } },
      ], { txt: 'Trois murs sont encore nus. Demandez autour.' });
      // le choix, puis le tracé
      o.accompagne(true); await Promise.race([Q.quand(() => o.dist() < 3.4), Q.attend(7)]); const c = S.choix.croix = await Q.choix('oudin', 'J’ai le clou, la corde et le rouge. On la met où, la douzième ?', ['Près de la porte. On voit entrer les gens.', 'Sur la première pierre.', 'Dans le coin où il fait froid.']); await Q.dit('oudin', ['Avec le vent ? … Bon. C’est vous qui choisissez.', 'Dessus ? Alors il ne faut pas la rater.', 'Il va falloir que je mette mon bonnet.'][c]); Q.tait();
      const q = k.T3[c], n = [q[2], q[3]]; await Q.ellipse(null, async () => { const l = k.l12 = C.croix('colin', q, n, { fini: 0, bras: 0 }); l.jamais = 1; if (c) C.pied('trace', q[0] - n[1] * .80 + n[0] * .60, q[1] + n[0] * .80 + n[1] * .60, { f: 1.7 }); for (const id of ['heloise', 'lambert', 'perrin']) Q.P[id].halte(); m.pose(q[0] + n[0] * 1.9, q[1] + n[1] * 1.9, [q[0], q[1]]); o.suis = 0; o.la = false; o.halte(); o.pose(q[0] + n[0] * .62 - n[1] * .86, q[1] + n[1] * .62 + n[0] * .86, [q[0], q[1]]); });
      M.pose = 1.35; await Q.attend(.5); const T = new Traceur(Q, k.l12); await Q.attend(1.1); { const r = await Q.choix('oudin', 'Voilà le clou, au milieu. Et si vous vous trompez ?', ['Corde tendue, on ne peut pas se tromper.', 'Alors on recommencera.']); Q.tait(); await T.cercle('Tournez autour du clou, la corde tendue.'); await Q.attend(.5); await Q.dit('oudin', r ? 'Il est rond ! Ma mère dit : tant que la corde est tendue, on ne peut pas se tromper.' : 'Il est rond ! Ma mère dit ça aussi, pour la corde. Avec la même voix que vous.', { libre: 1 }); await Q.choix('oudin', 'C’est de vous ?', ['Non. C’est d’Oudart.', 'C’était d’Oudart, ça.']); }
      await Q.attend(1.0); await Q.dit('oudin', 'C’est qui, Oudart ?', { libre: 1 }); Q.tait(); await Q.attend(1.5); await T.arcs('Quatre fois le clou, quatre traits de corde.'); await Q.attend(.3); await T.rouge('Le rouge, maintenant. Un bras après l’autre.'); Q.J.son('accord'); await Q.attend(1.2); T.fin();
      await Q.rejoint('oudin', 'Oudin attend toujours sa réponse.', 'Lui répondre'); await Q.choix('oudin', 'Alors ? C’est qui, Oudart ?', ['Viens cette nuit. Je te montrerai.', 'Cette nuit. Apporte un cierge.']); await Q.dit('oudin', 'La nuit ? Mais on n’y voit rien !'); Q.tait(); await Q.attend(.9); void F;
    },
    // ── Pour qui ? ───────────────────────────────────────────────────────────
    {
      avant: 'La nuit tombe. Dehors, sous une tente, les chanoines veillent près des reliques. Dedans, il n’y a personne. Ou presque.',
      async joue(Q) {
        const k = Q.k, M = Q.M, m = Q.Ma, S = Q.s, w = k.w, C = k.C, o = Q.P.oudin, j = Q.P.jehanne, P = Q.P.perrin, D = S.choix.dit = [], long = S.choix.long;
        // Jehanne fait l'autre côté, une flamme à la main, sans prendre d'avance
        let faits = 0, parti = 0, stop = 0; const nord = () => { faits++; }, _ = fil(async () => { const L = ['n0', 'n1', 'n2', 'n3', 'ts', 'tn']; await Q.quand(() => parti); for (let i = 0; i < L.length; i++) { const l = C.de(L[i]); await Q.quand(() => stop || faits >= min(i, 5)); if (stop) return; await j.va(l.x + l.n[0] * .95, l.z + l.n[1] * .95, { a: [l.x, l.z], porte: 'CANDLE' }); if (stop) return; await Q.attend(.9); C.allume(l); await Q.attend(.9); } });
        /** Une chandelle : on s'approche, Oudin demande pour qui, on répond, on allume. */
        const pour = async (i, id, txt, q, L, dit) => { const l = C.de(id), [a, b] = l.n, X = l.x + a * 1.7, Z = l.z + b * 1.7, L0 = [l.x + a * .92 - b * 1.12, l.z + b * .92 - a * 1.12]; o.suis = 0; const P0 = o.va(...L0, { vite: 1, a: [l.x + a * 2, l.z + b * 2] }); Q.but(txt, [l.p[0], l.p[1] + .26, l.p[2]]); await Q.quand(() => hypot(m.x - X, m.z - Z) < 1.5); Q.but(null); await Promise.race([P0, Q.attend(7)]); const r = D[i] = await Q.choix('oudin', q, L); await dit?.(r, l); Q.tait(); await Q.agit([l.x, l.y - .1, l.z], 'Allumer', null, { ic: 'feu', r: 2.6 }); await allume(Q, C, l); return r; };
        await Q.attend(1); await Q.dits(['jehanne', 'Vous, ce mur-là. Moi, l’autre. Et on ne court pas avec une flamme.'], ['oudin', 'Il fait noir. Vous deviez me montrer quelqu’un.']); Q.tait(); parti = 1; o.accompagne(true);
        // Perrin, qui n'est pas mort
        { const r = await pour(0, 'perrin', 'Commencez par la chandelle de la porte.', 'Elle est pour qui, celle-là ?', ['Pour Perrin. Il a creusé là-dessous.', 'Pour Perrin. Il dort beaucoup.'], async () => { await Q.dit('perrin', 'Je ne suis pas mort. Je suis assis.'); }); P.vu = 1; await Q.dit('perrin', r ? 'Et je ne dors pas. Je surveille.' : 'J’ai creusé tout ça. Personne ne le voit. C’est bon signe.'); Q.tait(); nord(); }
        // Ameline, dans sa cuisine
        { await pour(1, 'ameline', 'Une autre attend sous la tour, à droite.', 'Et celle-là ?', ['Pour ma mère. Elle vidait un seau.', long ? 'Pour ma mère. On est dans sa cuisine.' : 'Pour ma mère. Sa maison est juste dehors.'], async r => { await Q.dit('oudin', r ? long ? 'Ici ? … Et le feu, il était où ?' : 'La maison basse ? J’y habite, maître. Elle fuit.' : 'Un seau ? C’est la marque de ma mère, ça.'); }); if (D[1] && long) await Q.dit('oudin', 'Ah. Là.'); Q.tait(); nord(); }
        // Aélis, dans le joint
        await pour(2, 'aelis', 'Suivez le mur jusqu’à la suivante.', 'Et ici ?', ['Pour Aélis. Regarde bien le joint.', 'Pour Aélis. Elle laissait dormir la chaux.'], async (r, l) => {
          if (r) { await Q.dit('oudin', 'Un mois entier ? Ma mère ne me laisse pas une heure.'); return; } const p = k.pouce; Q.tait(); await Q.agit([p[0], p[1], p[2]], 'Regarder', 'Approchez la flamme du mur.', { ic: 'oeil', r: 1.3 }); const fin = await rase(Q, C, p, l.n); await Q.attend(.9); await Q.dit('oudin', 'Un pouce ! … Il est plus petit que le mien.', { libre: 1 }); Q.tait(); await fin(); });
        nord();
        // Oudart, qui comptait
        await pour(3, 'oudart', 'Continuez. La suivante est un peu plus loin.', 'Et là, c’est lui ? C’est Oudart ?', ['Oui. Il tenait la corde.', 'Oui. Il comptait les assises.'], async (r, l) => {
          if (!r) { await Q.dit('oudin', 'Corde tendue, on ne se trompe pas. Ma mère le dit en dormant.'); return; } let h = 0; m.fige([l.x + 1.3, OEIL, l.z - 2.1], [l.x + 2.0, 1.3, l.z], .9); const f = Q.chaque(dt => { h = min(1, h + dt / 5); if (m.fixe) m.fixe.v = [l.x + 2.0, lerp(1.3, 5.2, h), l.z]; }); await Q.attend(1.2); await Q.dit('oudin', 'Trente-huit, trente-neuf, quarante… … Attendez. Je recommence.', { libre: 1 }); f(); Q.tait(); m.defige(l.x + .3, l.z - 1.9); });
        // Thibaud : la porte, et le feu qu'on emprunte
        nord(); { const l = C.de('thibaud'); Q.but('Il en reste une, de ce côté.', [l.p[0], l.p[1] + .26, l.p[2]]); await Q.quand(() => m.x > C.de('oudart').x + 5.4); Q.but(null); await rafale(Q, C); await Q.attend(.4); await Q.dit('oudin', 'La porte ! … Ce sont les chanoines. Ils viennent voir si on dort.'); Q.tait(); const a = C.de('oudart'); await Q.agit([a.x, a.y - .1, a.z], 'Reprendre du feu', 'Reprenez du feu à la chandelle d’Oudart.', { ic: 'feu', r: 2.6 }); await allume(Q, C, a, { prend: 1 }); await Q.dit('oudin', 'C’est gentil de sa part.'); Q.tait(); }
        await pour(4, 'thibaud', 'Allumez la dernière, de ce côté.', 'Et le dernier ?', ['Thibaud. Il comptait les heures en chandelles.', 'Thibaud. Il a appris à lire à ta mère.'], async r => { await Q.dit('oudin', r ? 'C’est à cause de lui qu’elle me reprend tout le temps ?' : 'Et là, il est quelle heure ?'); }); if (!D[4]) await Q.dit('oudin', 'Cinq chandelles. … Il est tard.'); Q.tait(); nord();
        // la dalle
        const B = k.B; await Q.agit([B[0] - 1.1, .1, B[1]], 'Ôter le drap', 'Venez au milieu. Il y a un drap par terre.', { ic: 'main', r: 2.2 }); o.suis = 0; fil(() => o.va(B[0] + .3, B[1] - 1.5, { a: [B[0] - 1.6, B[1]] })); await tireDrap(Q, k.drap, 'Tirez le drap vers vous.'); await Q.attend(1.4);
        await Q.choix('oudin', '« Il disait : demain. » … Il n’y a pas son nom.', ['On l’appelait maître.', 'Personne n’a pensé à demander.']); await Q.choix('oudin', 'Et lui, il n’a pas de chandelle ?', ['Lui, il a la lumière rouge. Elle passe ici.', 'Lui, il a le soleil.']); await Q.dit('oudin', 'Je ne l’ai jamais vue, moi.', { libre: 1 }); Q.tait();
        m.defige(B[0] - 1.75, B[1]); stop = 1; for (const id of ['n0', 'n1', 'n2', 'n3', 'ts', 'tn']) C.allume(C.de(id)); { const X = B[0] + 5.6, Z = B[1] - 2.2; if (j.dist() > 9) { j.la = false; j.halte(); j.pose(X, Z, [B[0], B[1]]); C.porteur(j); } else j.va(X, Z, { a: [B[0], B[1]], porte: 'CANDLE' }); }
        await Q.dit('jehanne', 'Tu regardes toujours en l’air.', { loin: 1 }); Q.tait(); const V = long ? [3, 1, .8] : [9.8, -3.7, 3]; fil(() => j.va(V[0] + 1.5, V[1] - 1.9, { a: [V[0], V[1]], porte: 'CANDLE' })); await Q.attend(1.0);
        await Q.dit('oudin', 'Ma femme attend un petit pour la Saint-Michel. On cherche un nom.'); await Q.choix('oudin', 'Et vous, le vôtre, vous l’écrivez comment ?', ['Je ne l’écris pas.', 'Avec une croix.']); await Q.dit('oudin', 'Moi non plus. Mais moi, j’ai le temps.'); Q.tait(); await Q.attend(.6);
        await Q.dit('oudin', 'Il en reste une. La vôtre.', { montre: [k.l12.x, k.l12.y, k.l12.z] }); await Q.choix('oudin', 'On l’allume ?', ['Pas encore.', 'Elle peut attendre.']); await Q.dit('oudin', '… Oui. Bien sûr. Elle peut attendre.'); Q.tait();
        // onze flammes, vues de la croisée
        o.va(V[0] + 2.2, V[1] + 1.4, { a: [V[0], V[1]] }); Q.crie('jehanne', 'Onze ! Venez les voir d’ici.', 4); await Q.pres(V[0], V[1], 1.5, 'Rejoignez Jehanne, plus loin.'); Q.but(null); m.fige([V[0], 1.62, V[1]], [V[0] - 30, 2.6, V[1] + 30 * Math.tan(V[2] / 57.3)], 1.6); await Q.attend(1.8); await Q.dit('jehanne', 'Soufflez votre cierge, maître. Pour voir.', { libre: 1 }); Q.tait(); C.porteur(j, false);
        await souffleCierge(Q, C, 'Soufflez votre cierge.'); C.nb = 8; Q.anime(6.5, z => { C.nuit = 1 + 9 * z * z; M.pose = lerp(1, 2.6, z); }); Q.J.son('chant'); await Q.attend(6); await Q.dit('oudin', 'On dirait qu’ils sont tous là.', { libre: 1 }); Q.tait(); await Q.attend(1.2); Q.crie('perrin', 'Moi, j’y suis vraiment !', 4); await Q.attend(5);
      },
    },
    // ── On frappe ────────────────────────────────────────────────────────────
    {
      avant: 'Au matin, toute la ville attend dehors. Dedans, on a balayé le dallage. Il ne manque que la cendre.',
      async joue(Q) {
        const k = Q.k, M = Q.M, m = Q.Ma, S = Q.s, w = k.w, W = k.W, po = k.po, j = Q.P.jehanne, ev = Q.P.eveque, o = Q.P.oudin, C = k.C, [A, B] = k.A; M.pose = 1.35; await Q.attend(1.1);
        await Q.dits(['jehanne', 'Deux bandes de cendre, d’un coin à l’autre. L’évêque écrira dedans.'], ['jehanne', 'Comme la chaux du premier jour : on marche, et on laisse tomber. Vous me l’avez assez raconté.']); Q.tait();
        await Q.prend(k.pa, 'Prendre le panier', 'Prenez le panier de cendre.'); fil(() => j.va(W - 2.6, .3, { a: [W + 8, 0] })); await verseCendre(Q, A, 'Versez la cendre en marchant.'); await verseCendre(Q, B, 'Revenez par l’autre coin.', { rev: 1 }); m.regarde(k.xc - 2, 0, 0, 1.6, 2); await Q.attend(2.0);
        await Q.rejoint('jehanne', 'Rendez le panier à Jehanne.', 'Rendre le panier'); Q.jette(k.pa); Q.J.son('prend'); j.halte(); j.outil = 'BASKET'; j.prend(); await Q.dits(['jehanne', 'Maintenant, tout le monde sort. Il faut quelqu’un dedans, pour répondre quand on frappe.'], ['jehanne', 'C’est au plus vieux de le faire. Perrin a dit qu’il entendait mal.'], ['jehanne', 'Trois coups. N’ouvrez pas tout de suite, maître. Demandez d’abord qui c’est.']); Q.tait();
        fil(async () => { await j.va(w + 2.2, 14.6, { vite: 1, porte: 'BASKET' }); Q.J.son('grince'); Q.oublie('jehanne'); await Q.attend(.6); Q.J.son('choc'); k.pers('jehanne', w - 2.9, .55, [w, 1]).vise = [w, 1.6, .8]; k.dehors = 1; });
        // trois coups
        Q.J.son('silence'); const ici = [po.x + .3, 1.3, 0]; Q.but('Allez attendre derrière la grande porte.', ici); await Q.quand(() => m.x < w + 12.5 && k.dehors); po.heurt(.9); Q.but('Un coup.', ici); await Promise.all([Q.attend(2.2), Q.quand(() => m.x < w + 4.4)]); po.heurt(1); Q.but('Deux.', ici); await Promise.all([Q.attend(1.6), Q.quand(() => hypot(m.x - w - 1.6, m.z) < 1.6)]); m.fige([po.x + 2.1, 1.62, -.05], [po.x, 1.52, -.05], 1.0); await Q.attend(1.2); po.heurt(1.3); Q.but('Trois.'); await Q.attend(1.5); Q.but(null);
        const r = S.choix.entrez = await Q.choix('eveque', 'Ouvrez cette porte !', ['Qui est là ?', 'Entrez, entrez ! C’est ouvert !']); Q.tait(); if (r) { await Q.attend(.7); po.heurt(.5); await Q.attend(1.3); await Q.dit('jehanne', 'Maître… C’est fermé. Et il faut d’abord demander.', { libre: 1 }); Q.tait(); await Q.toc('Qui est là ?', 'parle'); } await Q.attend(.5);
        await Q.dits(['eveque', 'Le roi de gloire !', { libre: 1 }], ['perrin', 'Qui ça ?', { libre: 1 }], ['oudin', 'Et nous, maître !', { libre: 1 }]); Q.tait(); await ouvrePortail(Q, po, { barre: 'Ouvrez-leur. La barre d’abord.', tire: 'Tirez le battant vers vous.' }); m.releve();
        Q.J.son('chant'); fil(() => Q.anime(2.4, z => po.ouvre(z * z * (3 - 2 * z), 1))); Q.J.son('grince'); await Q.attend(.6); const e0 = ev.va(w + .75, 1.0, { a: [w + 3, .2], porte: 'CROZIER' }); await Promise.race([e0, Q.attend(5)]); ev.geste = 'crosse'; ev.prend(); { const c = await Q.choix('eveque', 'Vous avez mis le temps.', ['Soixante-sept ans.', 'Elle est lourde.']); await Q.dit('eveque', c ? 'Elle restera ouverte, maintenant.' : 'Alors finissons.', { libre: 1 }); } Q.tait();
        // l'alphabet
        const { e, n } = A, au = (s, d) => [A.A[0] + e[0] * s + n[0] * d, A.A[1] + e[1] * s + n[1] * d], J = Q.P.jehanne, EV = s => { const q = au(s - .40, -.68); ev.p.x = q[0]; ev.p.z = q[1]; ev.a1 = atan2(e[0] * .40 + n[0] * .68, e[1] * .40 + n[1] * .68); };
        await Q.ellipse(null, async () => {
          const pl = (P, s, d, v = [1.4, 0]) => { P.la = false; P.halte(); P.pose(...au(s, d), au(...v)); P.vise = null; return P; }; m.defige(...au(-1.5, .28)); pl(ev, .3, -.68); ev.geste = 'ecrit'; ev.prend(); EV(.7); ev.p.a = ev.a1; ev.salue = 0; ev.vu = 0; ev.allure = 0; pl(J, .1, 1.35, [1.0, -.2]); pl(o, 1.5, 1.65);
          [[1.7, -2.1], [3.7, 1.8], [2.6, 3.2], [4.9, 2.9], [5.6, 2.0], [6.4, 2.8], [4.8, -2.6], [6.2, -2.4], [3.4, -3.2], [7.2, 2.2], [7.4, -2.7]].forEach((q, i) => pl(k.fo[i], ...q, [2.4, 0])); pl(Q.P.heloise, 8.2, 2.6, [2, 0]); pl(Q.P.lambert, 8.6, -2.4, [2, 0]); for (const q of [0, 1]) { C.porteur(k.fo[q]); k.fo[q].feu.e = 2.4; k.fo[q].vu = 0; }
        });
        m.fige([au(-1.5, .28)[0], 1.62, au(-1.5, .28)[1]], [au(1.5, .1)[0], .25, au(1.5, .1)[1]], .01); let s = 0, but = 0; const pas = A.pas; Q.chaque(dt => { const d = max(0, min(but - s, dt * .62)), v = d > 1e-4 ? d / dt : 0; s += d; ev.allure = v / .548; EV(max(.7, s)); A.lettres(s / pas); if (v && (k.br = (k.br || 0) - dt) < 0) { k.br = .42; Q.J.son('raclage'); } }); const lettre = async i => { but = pas * i; const v = au(pas * (i - .4), .05); m.fige([au(-1.5 + (i - 1) * .55, .28)[0], 1.62, au(-1.5 + (i - 1) * .55, .28)[1]], [v[0], .22, v[1]], 2.2); await Q.quand(() => s >= but - .01); };
        await Q.attend(.8); await lettre(1); await Q.dits(['oudin', 'C’est quoi, celle-là ?', { libre: 1 }], ['jehanne', 'Un A. Comme Aélis.', { libre: 1 }]); Q.tait(); await lettre(2); await Q.dits(['oudin', 'Et celle-là ?', { libre: 1 }], ['jehanne', 'Un B. Comme banc.', { libre: 1 }]); Q.tait(); await lettre(3);
        { const c = S.choix.lune10 = await Q.choix('oudin', 'Et celle-là, maître ?', ['Je ne sais pas.', 'Une lune. Une jeune.']); but = pas * 14; m.fige([au(-.4, .28)[0], 1.62, au(-.4, .28)[1]], [J.x, 1.45, J.z], 1.1); J.vu = 1; J.salue = 1; await Q.dit('jehanne', c ? 'C’est ce que je me suis dit, moi aussi. La première fois.' : 'Moi, je sais. Mais je ne dis rien.', { libre: 1 }); } Q.apprend('cendre'); await Q.dit('jehanne', 'Revenez ce soir, maître. Il n’y aura plus personne.', { libre: 1 }); Q.tait(); await Q.attend(2.5);
      },
    },
    // ── Cinq lettres ─────────────────────────────────────────────────────────
    {
      avant: 'Le soir, on mange dehors, tous ensemble. La grande porte est restée ouverte. Dans l’église, il n’y a que la lumière.',
      async joue(Q) {
        const k = Q.k, M = Q.M, m = Q.Ma, S = Q.s, C = k.C, w = k.w, W = k.W, j = Q.P.jehanne, B = k.B, dit = async (...L) => { await Q.dits(...L); Q.tait(); }; M.pose = 1.4; await Q.attend(1.1);
        await Q.rejoint('jehanne', 'Jehanne vous attend devant les lettres.'); await dit(['jehanne', 'Elles y sont toutes. Vingt-trois. Avec ça, on écrit tous les noms.'], ['jehanne', 'Même ceux qu’on a perdus.']);
        { const r = await Q.choix('jehanne', 'Même le vôtre, maître.', ['Moi, j’ai une croix.', 'Il est où, le mien ?']); await dit(['jehanne', r ? 'En morceaux. Il y en a cinq. Vous les trouverez bien.' : 'Une belle. Mais il y a cinq lettres, dessous.'], ['jehanne', S.choix.lune10 ? 'La première, vous l’avez dite ce matin. Une lune. Une jeune.' : 'La première, c’est une lune. Une jeune.']); }
        // chercher les cinq lettres dans la cendre
        const T = []; for (const A of k.A) [...A.mot].forEach((c, i) => { if (c === ' ') return; const [x, z] = A.lettre(i); T.push({ A, i, c, ou: [x, .12, z], cle: c, nom: 'Celle-ci', ic: 'oeil', r: .75 }); });
        const mot = `COLIN`, D = ['Cherchez une lune, toute jeune.', 'La suivante est ronde, comme la bouche d’un puits.', 'La troisième est une équerre.', 'La quatrième se tient droite. C’est un fil à plomb.', 'La dernière : deux piliers, et un étai en travers.'];
        const vise = Q.chaque(() => { const v = Q.visee, q = v && T.find(q => q.ou === v.ou); for (const A of k.A) A.vise(q && q.A === A ? q.i : -1); }); let nf = 0; k.dit = 0;
        for (let i = 0; i < 5; i++) for (Q.bonRang = null; ;) {
          Q.bonne = T.find(q => q.c === mot[i]); const c = await Q.un(T, D[i], null); if (c === mot[i]) { const { ou, A } = Q.bonne, d = A.h * .5 + .30, x = ou[0] + A.n[0] * d, z = ou[2] + A.n[1] * d; Q.but(null); Q.J.son('pose'); C.sol('l' + i, x, z, { f: 1.5 }); await Q.attend(.5); Q.J.son('accord'); nf++; await Q.attend(.7); if (i < 4) Q.crie('jehanne', ['Oui. En voilà une.', 'Oui. Comme la rose, aussi.', 'Celle-là, vous l’avez tenue toute votre vie.', 'Oui. Plus qu’une.'][i], 3.4); break; }
          Q.J.son('page'); Q.crie('jehanne', c === mot[i - 1] || nf && mot.slice(0, i).includes(c) ? 'Celle-là, vous l’avez déjà.' : LETTRES[c], 4.2); await Q.attend(.6);
        }
        vise(); Q.bonne = null; for (const A of k.A) A.vise(-1); { const p = j.va(k.mot - 1.0, -1.0, { a: [k.mot, .9], vite: 1 }); await Q.attend(1.2); await Q.dit('jehanne', 'Cinq. Maintenant, venez. J’en ai gardé un peu, là-bas.', { libre: 1 }); Q.tait(); void p; }
        // l'écrire
        const N = k.N, h0 = Q.h; Q.anime(12, z => Q.heure(lerp(h0, 16.37, z), true), false); await Q.agit([k.mot, .1, .9], 'S’agenouiller', 'Il reste un peu de cendre, au pied de la dalle.', { ic: 'main', r: 1.3 }); Q.but(null); j.la = false; j.halte(); j.pose(k.mot - .55, -.95, [k.mot, .5]); j.vise = [k.mot, 0, .9]; m.fige([k.mot - .85, .98, .9], [k.mot + .1, 0, .9], 1.5); await Q.attend(1.8); await Q.dit('jehanne', 'Avec le doigt. On appuie, et on n’a pas peur.', { libre: 1 }); Q.tait();
        let av = 0; Q.anime(1, () => { }); const jour = Q.chaque(dt => { const c = N.u.uK.value / 5; av = min(c, av + dt * .12); Q.heure(lerp(16.37, 16.505, av), true); }); await auDoigt(Q, N, { txt: i => ['La lune, d’abord.', 'Le puits.', 'L’équerre.', 'Le fil à plomb.', 'Deux piliers, et l’étai.'][i], fn: i => i === 4 ? 0 : Q.attend(.15) });
        m.fige([k.mot - 1.95, 1.60, .9], [k.mot + .30, 0, .9], 2.2); await Q.quand(() => av > .99); jour(); Q.J.son('accord'); await Q.attend(2.0); await dit(['jehanne', 'Co… lin.', { libre: 1 }], ['jehanne', 'Colin.', { libre: 1 }]); { const r = await Q.choix('jehanne', 'C’est bien écrit.', ['C’est tout petit.', 'Soixante-sept ans pour cinq lettres.']); await dit(['jehanne', r ? 'Moi, j’ai mis six ans pour arriver à la lettre P.' : 'On le lit très bien.', { libre: 1 }]); }
        // le carnet, et la place du vieux maître
        m.defige(k.mot - 1.55, .75); fil(() => j.va(k.mot - .55, -1.15, { a: [m.x, m.z] })); await Q.attend(.5); Q.ui.livre(false); const ca = Q.chose('carnet'); Q.tient(ca); Q.J.son('page'); await Q.agit(() => [j.x, 1.25, j.z], 'Donner le carnet', 'Donnez votre carnet à Jehanne.', { ic: 'main', r: 1.5 }); Q.but(null); j.halte(); j.vise = null; Q.jette(ca); Q.J.son('prend');
        { const r = await Q.choix('jehanne', 'Votre carnet ? Et j’en fais quoi ?', ['Il reste des pages.', 'Demain, tu verras.']); await dit(['jehanne', r ? 'Demain. … Ça y est. Vous parlez comme lui.' : 'Alors j’écrirai petit.']); }
        { const r = await Q.choix('jehanne', 'Asseyez-vous, maître. Le rouge arrive.', ['C’est sa place, ici.', 'Je ne suis pas fatigué.']); await dit(['jehanne', r ? 'Perrin non plus. Et il dort.' : 'Il vous la prête.']); }
        const quand = (x, y) => { let a = 16.2, b = 17.2; for (let i = 0; i < 22; i++) { const c = (a + b) / 2; if (rayon(M, c, y, .905)[0] < x) a = c; else b = c; } return a; }, hP = quand(B[0] - .55, .15), hM = quand(B[0] - .34, .64), hV = quand(B[0] + .04, 1.16), o = k.tab;
        await Q.agit(o, 'S’asseoir', 'Asseyez-vous là où il s’est assis.', { ic: 'main', r: 1.4 }); Q.but(null); { const p = [o.x, o.z]; await Q.anime(.7, z => o.pose(lerp(p[0], B[0], z), .012 + .22 * sin(z * PI), lerp(p[1], B[1], z), .4)); o.pose(B[0], .012, B[1], .4); Q.J.son('bois'); }
        const X = B[0] - .16, Z = B[1]; m.siege = { y: .012, r: .17 }; m.fige([X, 1.20, Z], [w, 9, .4], 1.7); const mains = { v: 0 }, sg = (u, y, d) => [X - d, y, Z - u]; Q.mainsScene = () => { const v = mains.v; return { g: { g: sg(-.13, .665, .33), ax: [.35, -.1, -.95], dn: [-.93, -.30, .10], ouv: 1 }, d: { g: sg(.13, lerp(.665, .76, v), lerp(.33, .37, v)), ax: [lerp(.35, -.05, v), lerp(-.1, .12, v), lerp(.95, -.98, v)], dn: [-.95, lerp(-.30, .12, v), lerp(-.10, .06, v)], ouv: 1 } }; };
        { const h1 = Q.h; Q.anime(9, z => Q.heure(lerp(h1, hP, z), true), false); } await Q.attend(2.0); await Q.dit('jehanne', 'Ne bougez pas. Je viendrai vous réveiller.', { libre: 1 }); Q.tait(); fil(() => j.va(w + 1.2, .9)); await Q.attend(5.2);
        m.fige([X, 1.20, Z], [X - .80, .18, Z], 2.6); await Q.attend(2.4); await Q.anime(6, z => Q.heure(lerp(hP, hM, z), true)); await Q.toc('Ouvrir la main', 'main'); m.fige([X, 1.20, Z], [X - .46, .62, Z - .06], 1.6); await Q.anime(1.6, z => { mains.v = z * z * (3 - 2 * z); }); Q.J.son('accord'); await Q.attend(3.2);
        m.fige([X, 1.20, Z], [w, 20, .2], 6); await Q.anime(7, z => Q.heure(lerp(hM, hV, z), true)); await Q.toc('Fermer les yeux', 'oeil'); Q.J.son('silence'); await Q.anime(2.6, z => Q.ui.paupieres(z * z * (3 - 2 * z), 1)); await Q.attend(1.6); await Q.anime(3.4, z => Q.ui.paupieres(1, 1 - z)); await Q.attend(1.2);
      },
    },
    // ── C'est qui, Colin ? ───────────────────────────────────────────────────
    {
      avant: 'Six ans plus tard. Chaque année, au même jour, on rallume les chandelles. Cette année, il y en a une de plus.',
      async joue(Q) {
        const k = Q.k, M = Q.M, m = Q.Ma, S = Q.s, w = k.w, C = k.C, b = k.b, o = Q.P.oudin, e = Q.P.coline, D = S.choix.dit || [], lieu = S.choix.croix ?? 0, long = S.choix.long, l = k.l12, N = k.N;
        // réveillée à son tour, sur le même banc
        Q.ui.livre(false); m.siege = { y: GND, r: .17 }; m.fige(k.oeil, [e.x, e.tete + .02, e.z], .01); await Q.attend(.9); Q.crie('coline', 'Grand-mère !', 1.6); await Q.attend(1.5); await Q.anime(1.5, z => Q.ui.paupieres(1 - z, 1)); Q.ui.livre(true); await Q.attend(.5); await Q.dits(['coline', 'Grand-mère ! Vous êtes réveillée !'], ['coline', lieu ? 'Papa vous attend, là-bas, près de la porte. Il dit que les chandelles n’ont pas de patience, elles.' : 'Papa vous attend, là-bas, au fond. Il dit que les chandelles n’ont pas de patience, elles.']);
        await e.va(...b.a2(1.5, 2.1), { a: [b.x, b.z] }); m.siege = null; m.defige(...b.a2(-.1, .95)); e.accompagne(true); fil(async () => { await Q.quand(() => m.x > w + 1.2); Q.anime(3, z => { M.pose = lerp(1, 1.5, z); }); });
        await Q.rejoint('oudin', lieu ? 'Rejoignez Oudin, à la grande porte.' : 'Rejoignez Oudin, au fond de l’église.'); await Q.dits(['oudin', 'Voilà du feu, mère. Les onze brûlent. J’ai gardé la dernière pour vous.'], ['oudin', 'Suivez la petite. Elle sait tout par cœur.']); await Q.agit(() => [o.x, 1.3, o.z], 'Prendre le cierge', 'Prenez le cierge.', { ic: 'feu', r: 1.7 }); Q.but(null); o.halte(); C.porteur(o, false); C.porte(1); Q.J.son('prend');
        // elle récite, chandelle après chandelle, ce qu'on a répondu cette nuit-là
        const mots = { perrin: ['Ça, c’est Perrin. Il a creusé là-dessous.', 'Ça, c’est Perrin. Il dort beaucoup.'][D[0] || 0], ameline: ['Là, c’est Ameline. Elle vidait un seau.', long ? 'Là, c’est Ameline. C’était sa cuisine.' : 'Là, c’est Ameline. Sa maison est juste dehors.'][D[1] || 0], aelis: ['Aélis. Il faut bien regarder le joint.', 'Aélis. Elle laissait dormir la chaux.'][D[2] || 0], oudart: ['Oudart. Il tenait la corde.', 'Oudart. Il comptait les assises.'][D[3] || 0], thibaud: ['Thibaud. Il comptait les heures en chandelles.', 'Thibaud. Il vous a appris à lire.'][D[4] || 0] }, tour = ['perrin', 'ameline', 'aelis', 'oudart', 'thibaud']; if (!lieu) tour.reverse(); e.accompagne(false);
        for (const id of tour) { const q = C.de(id), [a, c] = q.n, sg = lieu ? 1 : -1, X = q.x + a * 1.3 - c * .8 * sg, Z = q.z + c * 1.3 + (id === 'perrin' ? 1.1 : 0); const P = e.va(X, Z, { vite: 2, a: [q.x + a * 5, q.z + c * 5] }); Q.but('Suivez la petite.', e); await P; await Q.quand(() => e.dist() < 5.4); Q.crie('coline', mots[id], 3.2); await Q.attend(id === 'perrin' ? 2.6 : 2.0); if (id === 'perrin') { Q.crie('perrin', 'Et je suis toujours assis.', 3); await Q.attend(1.4); } }
        // la douzième
        { const [a, c] = l.n, X = l.x + a * 1.7, Z = l.z + c * 1.7, P = e.va(l.x + a * .95 - c * 1.05, l.z + c * .95 - a * 1.05, { vite: 2, a: [l.x + a * 2, l.z + c * 2] }); Q.but('La douzième n’a jamais brûlé.', [l.p[0], l.p[1] + .26, l.p[2]]); await Q.quand(() => hypot(m.x - X, m.z - Z) < 1.5); Q.but(null); await Promise.race([P, Q.attend(6)]);
          await Q.choix('coline', 'Elle est pour qui, celle-là ?', ['Pour Colin.', 'Pour mon maître. Pour Colin.']); await Q.dit('coline', 'C’est qui, Colin ?'); Q.tait(); await Q.agit([l.x, l.y - .1, l.z], 'Allumer', 'Allumez-la d’abord.', { ic: 'feu', r: 2.6 });
          l.e = 1.8; const main = C.main; await allume(Q, C, l, { avant: lieu ? null : async bouge => {
            await bouge.va(.42, .6);
            // près de la porte, ça souffle : l'autre main fait un mur
            Q.J.son('rafale'); let v = 1, g = 0; const f0 = Q.mainsScene, arr = Q.chaque(() => { main.feu = .38 + .62 * max(g, 1 - v) - .10 * v * (1 - g) * random(); C.vent = 5 * v * (1 - g); }), r = [0, -1]; Q.mainsScene = dt => { const q = C.bout(), h = f0(dt); return { ...h, g: { g: [q[0] + .05, q[1] - .055 - .26 * (1 - g), q[2] - r[1] * (.085 + .16 * (1 - g))], ax: [.10, .30, -.95 * r[1] * -1], dn: [-.55, .80, r[1] * .25], ouv: 1 } }; };
            Q.but('Abritez la flamme avec la main.'); await Q.toc('Abriter', 'main'); Q.but(null); await Q.anime(.6, z => { g = z; }); await Q.attend(.5); arr(); C.vent = 0; main.feu = 1; Q.anime(1.2, z => { v = 1 - z; }); Q.mainsScene = f0;
          } }); Q.J.son('accord'); m.fige([l.x + l.n[0] * 1.5, 1.62, l.z + l.n[1] * 1.5], [l.x, l.y - .06, l.z], 1.4); await Q.attend(1.7); await Q.dit('coline', lieu === 2 ? 'Il fait moins froid, là.' : lieu ? ['Il y a une pièce, là-dessous. Papa dit qu’elle n’a rien acheté.', 'Il y a tous les noms, là-dessous. Papa me l’a dit.', 'Dessous, c’est la première pierre. Elle ne voit jamais personne.'][S.choix.sous ?? 0] : 'Elle tient !', { libre: 1 }); m.defige(l.x + l.n[0] * 1.5, l.z + l.n[1] * 1.5); await Q.attend(.4); await Q.choix('coline', 'Alors ? C’est qui ?', ['Tu sais lire, maintenant. Viens.', 'Viens. Je vais te montrer.']); }
        // jusqu'aux lettres, avec le soleil
        { Q.J.son('soufflet'); const c = C.main, p = C.bout(); await Q.anime(.3, z => { c.feu = 1 - z; }); M.fx.puff(p[0], p[1], p[2], .05, [.42, .42, .44], [0, .25, 0], 1.6); Q.crie('coline', 'J’ai soufflé la vôtre !', 2); await Q.attend(.5); C.porte(0); } e.accompagne(true);
        const X = k.mot + .08, haut = e.p.s * 1.50, hR = (() => { let a = 16.2, b = 17.2; for (let i = 0; i < 22; i++) { const c = (a + b) / 2; if (rayon(M, c, haut, .905)[0] < X) a = c; else b = c; } return a; })(), zR = rayon(M, hR, haut, .905)[1];
        const L0 = [k.mot - 1.25, .9], d0 = hypot(m.x - L0[0], m.z - L0[1]) + 1, h0 = Q.h, soleil = Q.chaque(() => { const z = clamp(1 - hypot(m.x - L0[0], m.z - L0[1]) / d0); Q.heure(max(Q.h, lerp(h0, 16.44, z)), true); }); fil(async () => { await Q.quand(() => hypot(m.x - L0[0], m.z - L0[1]) < 9); e.suis = 0; await e.va(X, zR, { vite: 2, a: [k.mot - .6, .5] }); }); await Q.pres(L0[0], L0[1], 1.5, 'Emmenez-la dans la lumière, au milieu.'); Q.but(null); soleil();
        const h1 = Q.h; Q.anime(15, z => Q.heure(lerp(h1, hR - .02, z), true), false); await auDoigt(Q, N, { nom: 'Suivre', s: 1.25, txt: i => i ? null : 'Suivez les lettres du doigt.', fn: async i => { Q.crie('coline', ['La lune… C.', 'Le puits… O.', 'L’équerre… L.', 'Le fil à plomb… I.', 'Deux piliers, et l’étai… N.'][i], 1.8); await Q.attend(.5); } });
        const vue = [k.mot - .92, 1.10, .58], v0 = [e.x, e.tete - .03, e.z]; { const h2 = Q.h; Q.anime(5, z => Q.heure(lerp(h2, hR, z), true)); } m.fige(vue, v0, 1.8); await Q.attend(2.6); await Q.dit('coline', 'Mais… c’est mon nom !'); await Q.choix('coline', 'Il manque un E.', ['C’est lui qui te l’a prêté.', 'Il n’avait plus de cendre.']); await Q.attend(.9); 
        // deux questions, et une seule réponse à chaque fois
        await Q.choix('coline', 'Alors, c’est qui, Colin ?', ['Il y avait un pré, ici.']); await Q.attend(.5); await Q.choix('coline', 'Dans l’église ?', ['Et un petit qui courait partout.']); await Q.attend(.6);
        // le pré, le premier matin
        const garde = JSON.stringify(S); await Q.ellipse(null, async () => {
          Q.menage(); Q.branche(); const { choix, faits, su, par, ch: n, sc, val, joue } = S; Object.assign(S, neuf(), { choix, faits, su, par, ch: n, sc, val, joue }); delete S.qui; m.moi = null; ch1.pose(Q, 0); const c = Q.P.colin; c.la = false; c.halte(); c.pose(8.5, 19.5, [13, 8]); c.salue = 0; c.vu = 0;
        }, { clair: 1 });
        const c = Q.P.colin; for (const [x, z] of [[13, 8], [18.5, 10.5], [10.5, 13.5], [14, 7]]) await c.va(x, z, { vite: 2 }); const dv = m.dir, p = [m.x + dv[0] * 1.35, m.z + dv[2] * 1.35]; await c.va(p[0], p[1], { vite: 2, a: [m.x, m.z] }); c.vu = 1; await Q.dit('colin', 'Maître ! Vous êtes réveillé !'); Q.tait(); await Q.attend(.3); await Q.p(ok => Q.ui.voile(true, ok, 1)); Object.assign(S, JSON.parse(garde));
      },
    },
  ],
  // ── La dernière page ───────────────────────────────────────────────────────
  fin: {
    titre: { rang: 'Ici finit', nom: 'Lux Nova', image: 'eglise' }, seuil: 'Les douze chandelles brûlent. L’église est à vous.',
    texte: Q => {
      const c = Q.s.choix, nom = NOMS[c.nom ?? 0].n, L = ['On n’a jamais tout à fait fini.', 'Perrin a dormi jusqu’à cent ans.', 'Coline a bâti un pont, et l’a signé. Avec un E.', `${nom} sonne toujours${c.voix ? ', un peu claire' : ', un peu grave'}.`, c.nez ? 'Il manque un nez au portail. On dit que c’est ancien.' : 'Au portail, un prophète a le nez trop grand. D’en bas, il est juste.']; if (c.clef === 1) L.push('Sous la voûte, une chouette attend qu’on la voie.');
      return [L.join(' '), 'Huit siècles ont passé. Un soir de juin, quelqu’un entre. Il lève la tête, comme tout le monde. Il ne connaît aucun nom. Mais le soleil baisse, et une tache rouge vient se poser par terre, sur cinq lettres. Et il y a toujours un enfant pour demander : « C’est qui, Colin ? »',
        { titre: { rang: 'Ont prêté la main', nom: 'Merci' }, txt: '', petit: [{ t: 'Visages et mains', p: 'MakeHuman, domaine public' }, { t: 'Moteur', p: 'three.js, licence MIT' }, { t: 'Lettres', p: 'Metamorphous et Alegreya, licence OFL' }, { t: 'Pierre, terre, bois et fer', p: 'photographiés par Rob Tuytel, Amal Kumar, Dimitrios Savva et Rico Cilliers, Poly Haven, domaine public' }, { t: 'Nuages de beau temps', p: 'photographiés par Greg Zaal, préparés par Jarod Guest, Poly Haven, domaine public' }, { t: 'Lumière et musique', p: 'écrites ligne à ligne, comme on monte un mur' }, { t: 'Et vous', p: 'qui avez tenu la corde' }] }];
    },
  },
  /** La promenade : le soir de la dédicace. Chaque chandelle a gardé une voix. */
  apres(Q) { ch.pose(Q, 5); },
  promenade(Q) {
    const k = Q.k, C = k.C, S = Q.s, e = Q.P.coline; auLoin(Q, .8, { dure: 34, repos: 80 }); Q.but('Chaque chandelle a gardé une voix. Approchez-vous.');
    for (const id in VOIX) { const l = id === 'maitre' ? { x: k.B[0] - .55, y: .22, z: k.B[1], maitre: 1 } : C.de(id); if (!l) continue; const [look, txt] = VOIX[id], G = GENS[look] || { nom: look, voix: 112 }, c = Q.cible({ ou: [l.x, l.y - .1, l.z], nom: 'Écouter', ic: 'parle', r: l.maitre ? 1.7 : 2.3, fn: async () => { Q.retire(c); Q.but(null); try { Q.J.voix?.({ def: G, x: l.x, tete: l.y, z: l.z }, txt); await Q.p(ok => Q.ui.dire(G.nom, txt, ok)); Q.J.voix?.(null); Q.tait(); Q.cib.push(c); } catch (q) { if (!q?.fin) throw q; } } }); }
    Q.cause('coline', ['Papa dit que je cours partout.', 'J’ai demandé un E à l’évêque. Il a dit : demain.', 'Il y en a quarante. J’ai compté deux fois.']); void e; void S;
    Q.cause('perrin', ['Quatre-vingt-seize ans. Et je suis encore assis.', 'Il fait bon. Ne fermez pas la porte.', 'Je ne dors pas. Je surveille.']);
    Q.cause('oudin', ['Elle m’a demandé qui était Oudart. Deux fois.', 'Demain, il y a une gouttière à refaire. Après-demain aussi.', 'Je me suis encore cogné.']);
  },
};
/** Ce que chaque chandelle a retenu : [qui, quoi]. */
const VOIX = {
  perrin: ['perrin3', 'Ne la soufflez pas. J’en ai encore besoin.'], ameline: ['ameline', 'Quand il pleut dehors, il pleut dedans. Vingt ans que je le vide.'], aelis: ['aelis', 'Tant que la lune n’a pas fait son tour, la chaux dort.'],
  oudart: ['oudart', 'Tant que la corde est tendue, vous ne pouvez pas vous tromper.'], thibaud: ['thibaud', 'J’en suis à ma neuvième chandelle, et au premier psaume.'], n0: ['mahaut', 'Ici, on regarde ses mains. Jamais ses pieds.'], n1: ['guerin', 'Rouge cerise, maître. Pas plus.'],
  n2: ['renaud', 'Une pierre a des feuilles, comme un livre.'], n3: ['gautier', 'Que cette maison tienne plus longtemps que nous.'], tn: ['heloise', 'Je ne vends pas du verre. Je vends ce qui passe au travers.'], ts: ['Quelqu’un', 'On a oublié mon nom. Pas mon mur.'],
  colin: ['colin', 'Je ne sais pas écrire mon nom, maître. J’ai fait une croix. Mais une belle.'], maitre: ['maitre', 'Moi, j’ai toujours dit : demain.'],
};
export default ch;
