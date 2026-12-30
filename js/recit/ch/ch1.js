import { Trace, Fente, Rampe } from '../objets.js';
import { enfonce, sonde, touche, marcher } from '../gestes.js';
import { Chandelles, allume } from '../dedicace.js';
import { GND } from '../../world/terrain.js';
import { clamp } from '../../core/util.js';
const { PI, sin, cos, hypot, atan2, abs, tan, asin } = Math;
// Chapitre premier. Une aube, un pré, deux pieux et une corde. On apprend à marcher, à parler, à regarder,
// et deux choses à savoir. Puis on bâtit un premier bout, petit mais entier, la chapelle de la pointe, et vient la première vraie décision : jusqu'où creuser.
const X = 31.25, R = 12.5, FX = -17, FZ = 10.15;
const rond = (r, n = 48) => Array.from({ length: n + 1 }, (_, i) => { const a = PI / 2 - i / n * PI; return [X + cos(a) * r, sin(a) * r]; });
const CRAQUE = [[[.10, 2.02, .034], [.12, 1.62, .040], [.36, 1.56, .030], [.34, 1.16, .042], [.12, 1.10, .030], [.10, .70, .044], [.40, .64, .032], [.42, .24, .046], [.18, .18, .034], [.20, -.26, .048], [.46, -.32, .036], [.44, -.92, .050]], [[-.06, 4.62, .03], [.02, 4.86, .04], [.16, 4.92, .034], [.14, 5.20, .05]]];
/** Heure où le soleil se lève droit à l'est, et longueur de l'ombre d'une perche. */
function orient(M, h) { const S = M.P.sky, h0 = S.hour, j = S.day; let a = 5.6, b = 7.4; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; S.setTime(m, 92); if (S.sunDir.z < 0) a = m; else b = m; } const alt = asin(S.sunDir.y); S.setTime(h0 ?? a, j ?? 92); return { h: a, L: h / tan(alt) }; }


export default {
  titre: { rang: 'Chapitre premier', nom: 'Le cordeau', image: 'cordeau' },
  texte: 'L’an 1163, au printemps, on vous confie une cathédrale. Vous n’avez encore qu’un pré, une vieille église fendue et trois personnes pour vous suivre.',
  ouvrages: ['ch-fond'],
  /** L'introduction va jusqu'au premier coup de bêche. Qui la passe a déjà vu le mur et le puits, et descend au gravier, comme ils le conseillent. */
  intro(s) { s.sc = 4; s.flags.passe = 1; for (const k of ['mur', 'puits']) s.faits['1' + k] = 1; for (const k of ['mur', 'gravier']) if (!s.su.includes(k)) s.su.push(k); },
  pose(Q, i) {
    if (i > 3) return this.finie(Q); const M = Q.M, S = Q.S, k = Q.k = {}; M.jourFixe = 92; k.o = orient(M, 2.6); S.date(1163, .30); S.atelier('puits'); Q.meteo({ cover: .20, pluie: 0, vent: .7 }); Q.heure(i < 1 ? k.o.h : i < 2 ? 6.8 : 7.7, true); Q.dh = i < 1 ? .0006 : .0035;
    k.A = Q.chose('jalon').pose(X, GND, 0); k.B = Q.chose('pieu'); k.ab = Q.corde(.012, 30); k.mou = .5; k.T = Q.suit(new Trace(M, [rond(R)])); k.T2 = Q.suit(new Trace(M, [[[X, R], [6.25, R]], [[X, -R], [6.25, -R]], rond(6.25), [[X, 6.25], [6.25, 6.25]], [[X, -6.25], [6.25, -6.25]]])); Q.suit(new Fente(M, CRAQUE, [FX, 0, FZ], [1, 0], [0, 1]));
    k.bout = () => [k.B.x, k.B.y + .60, k.B.z]; Q.chaque(() => { const b = k.B.tenu ? [k.B.m.matrixWorld.elements[12] + .6 * k.B.m.matrixWorld.elements[4], k.B.m.matrixWorld.elements[13] + .6 * k.B.m.matrixWorld.elements[5], k.B.m.matrixWorld.elements[14] + .6 * k.B.m.matrixWorld.elements[6]] : k.bout(); k.ab.tend([X, GND + .66, 0], b, k.B.tenu ? clamp(1.5 - hypot(b[0] - X, b[2]) * .05, .12, 1.4) : k.mou, (x, z) => GND); });
    const o = Q.qui('oudart'), c = Q.qui('colin'), p = Q.qui('perrin'); p.pose(-18.6, 31.4, [-20.5, 30]);
    if (i < 1) { k.B.pose(X - 1.5, GND + .05, 1.5, 1.1, PI / 2 - .04); o.pose(X + 1.1, 1.5, [0, 12]); c.pose(4.4, 11.4, [0, 14]); Q.Ma.pose(0, 14.5, [X, 1]); }
    else { k.mou = .02; k.B.pose(X - k.o.L, GND + .01, 0); o.pose(X - 1.1, 1.6, [0, 10]); c.pose(X - 3.4, 3.0, [0, 10]); Q.Ma.pose(X - 6, 6, [X, 1]); }
    if (i > 1) { k.T.jusqua(99); k.T2.jusqua(999); }
    if (i > 2) { o.pose(40.6, 3.4, [30, 12]); c.pose(27.4, 14.6, [30, 24]); Q.Ma.pose(26, 18, [42, 2]); }
  },
  /** La chapelle, un soir de juin. */
  finie(Q) {
    const M = Q.M, S = Q.S, s = Q.s; Q.k = {}; S.date(1163, .48); S.atelier('puits'); s.bel = 1; s.cour = .08; S.gens({ manoeuvres: 0 }); S.ouvrage('ch-fond', 0, { d: 0 }); S.ouvrage('cx-fond', 1, { d: 1 }); S.ouvrage('cx-murs', 1, { eq: 0 }); S.ouvrage('cx-sol', 1, { eq: 0 }); s.flags.pointe = 0; Q.meteo({ cover: .22, pluie: 0, vent: .4 }); Q.heure(18.6, true); Q.dh = .0012; Q.pret(); Q.suit(new Trace(M, [rond(R), [[X, R], [6.25, R]], [[X, -R], [6.25, -R]]])).jusqua(999);
    Q.suit(new Rampe(M, { x0: 39.6, x1: 42.55, z0: -1.1, z1: 1.1 })); Q.Ma.pose(34.6, 4.2, [44, 0]); Q.qui('oudart').pose(37.4, 2.5, [34.6, 4.2]); Q.qui('colin').pose(37.0, 4.6, [34.6, 4.2]); Q.qui('perrin').pose(38.6, -3.4, [43, 0]);
  },
  scenes: [
    // ── L'axe ────────────────────────────────────────────────────────────────
    async Q => {
      const k = Q.k, M = Q.M, m = Q.Ma, c = Q.P.colin, o = Q.P.oudart, L = k.o.L; await Q.attend(1.1);
      await Q.dits(['colin', 'Maître ! Vous êtes réveillé !'], ['colin', 'Oudart vous attend, là-bas, près du pieu. Il dit que le soleil ne patiente pas, lui.']); c.accompagne();
      marcher(Q);
      await Q.rejoint('oudart', 'Rejoignez Oudart, près du pieu.'); Q.ui.aides.regard = 9;
      await Q.dit('oudart', 'Vous voilà. Regardez l’ombre du pieu.', { vise: [X - 9, GND, 0], montre: [X - 13, GND, 0] });
      await Q.dit('oudart', 'Son ombre nous donne la ligne du chœur. C’est ainsi qu’on tourne une église vers le jour.');
      await Q.dit('oudart', 'Prenez l’autre pieu, je tiens la corde. Allez tout au bout de l’ombre, et plantez-le dans le même trait.'); Q.tait();
      await Q.prend(k.B, 'Prendre le pieu', 'Prenez le pieu couché dans l’herbe.'); const place = () => [m.x - sin(m.a) * .85, GND + .5, m.z - cos(m.a) * .85]; let rate = 0; o.vise = [X - 20, GND, 0]; c.accompagne();
      for (; ;) {
        await Q.un([{ ou: place, nom: 'Planter le pieu ici', ic: 'pose', r: 3, cle: 1, si: () => hypot(m.x - X, m.z) > 9 && m.x < X - 5 }], 'Suivez l’ombre jusqu’au bout, puis plantez le pieu.'); const [x, , z] = place(), d = hypot(x - X, z), e = z;
        if (d < L - 6) { Q.crie('oudart', 'Plus loin ! Au bout de l’ombre !'); continue; } if (d > L + 7) { Q.crie('oudart', 'Trop loin ! Revenez au bout de l’ombre !'); continue; } if (abs(e) > 1.0 + rate * .25) { rate++; Q.crie('oudart', e > 0 ? 'La corde quitte l’ombre. Un pas à droite !' : 'La corde quitte l’ombre. Un pas à gauche !'); continue; } k.px = x; k.pz = z; break;
      }
      Q.lache(); k.B.pose(k.px, GND + .36, k.pz); Q.J.son('pose'); o.vise = null; await enfonce(Q, k.B, 3, 'Frappez trois fois.', { y0: 1.13, pas: .115 }); const z0 = k.pz; Q.J.son('tendue'); await Q.anime(.5, v => { k.mou = .5 - .48 * v; k.B.pose(k.px, k.B.y, z0 * (1 - v)); }); k.mou = .02;
      Q.crie('oudart', 'C’est dans le trait ! Revenez, on va tracer le chevet.', 5); o.pose(X - 1.1, 1.6, [0, 4]); await Q.attend(1.4);
    },
    // ── Le rond du chevet ────────────────────────────────────────────────────
    async Q => {
      const k = Q.k, m = Q.Ma, o = Q.P.oudart, c = Q.P.colin; Q.dh = .0035; c.accompagne(); await Q.rejoint('oudart', 'Retournez près d’Oudart.');
      await Q.dit('oudart', 'Deux deniers pour ce pieu. Le chapitre paie chaque geste, maître. Même les vôtres.');
      await Q.dit('oudart', 'La ligne du chœur est au sol. Tout le reste partira d’elle.');
      await Q.dit('oudart', 'Maintenant, le rond. Tant que la corde est tendue, vous ne pouvez pas vous tromper.'); Q.tait();
      const sac = Q.chose('sac').pose(X + 1.0, GND, 1.3, .4), cd = Q.corde(.011, 22); let fil = Q.chaque(() => { cd.tend([X, GND + .5, 0], sac.tenu ? [m.x + (X - m.x) * .03, GND + .95, m.z - m.z * .03] : [sac.x, GND + .1, sac.z], sac.tenu ? clamp((R - hypot(m.x - X, m.z)) * .16, .01, 1.2) : .3, () => GND); });
      await Q.prend(sac, 'Prendre la chaux', 'Prenez le sac de chaux.'); o.tourne([X + 8, 8]);
      let sens = 0, p = 0, bruit = 0; const pt = s => { const a = (PI / 2 - s) * (sens || 1); return [X + cos(a) * R, GND + .9, sin(a) * R]; };
      const tour = Q.chaque(() => { const dx = m.x - X, dz = m.z, d = hypot(dx, dz); if (d > R) { m.x = X + dx / d * R; m.z = dz / d * R; } if (d < R - 1.3) return; const a = atan2(dz, dx); if (!sens) { if (abs(abs(a) - PI / 2) < .5) { sens = a > 0 ? 1 : -1; k.T.sens?.(sens); } else return; } const s = PI / 2 - a * sens; if (s > p && s < p + .42) { p = Math.min(PI, s); k.T.jusqua(p * R); if (p * R - bruit > 1.1) { bruit = p * R; Q.J.son('sable'); } } });
      Q.but('Allez au bout de la corde, puis tournez autour du pieu en la gardant tendue.', () => sens ? pt(Math.min(PI, p + .30)) : [X, GND + .9, m.z >= 0 ? R : -R]); await Q.quand(() => p > PI - .10); tour(); k.T.jusqua(99); Q.but(null);
      Q.jette(sac); fil(); Q.jette(cd); await Q.dit('oudart', 'Un beau rond, sans reprise. Colin, tire-nous les droites !', { loin: 1 }); Q.tait(); c.va(9, 11.4, { vite: 2 }); await Q.anime(4.2, v => { k.T2.jusqua(v * k.T2.long); }); Q.J.son('fini'); await Q.attend(.6);
    },
    // ── Ce que le sol raconte ────────────────────────────────────────────────
    async Q => {
      const k = Q.k, m = Q.Ma, o = Q.P.oudart, c = Q.P.colin, p = Q.P.perrin; o.va(X - 6, 14.8, { a: [X - 6, 22] }); await Q.rejoint('oudart', 'Parlez à Oudart.');
      await Q.dit('oudart', 'Voilà votre chœur, maître. De la chaux sur de l’herbe.', { montre: [X - 8, GND, 4] });
      await Q.dits(['oudart', 'Avant d’ouvrir la terre, il faut savoir ce qu’il y a dessous.'], ['oudart', 'La vieille église en sait quelque chose. Et Perrin aussi : il a creusé le puits.']); Q.tait();
      c.va(FX + 1.9, FZ + 1.5, { vite: 2, a: [FX, FZ] }); p.pose(-18.6, 31.4, [-14, 26]); const rl = Q.chose('corde').pose(-7.5, GND + .02, 24.5, .3), pq = Q.chose('pieu').pose(-7.5, GND + .02, 24.9);
      await Q.besoins('1', [
        { k: 'mur', qui: 'colin', nom: 'Parler à Colin', but: 'Rejoignez Colin au pied du vieux mur.', async fait() {
          await Q.dits(['colin', 'Regardez, maître. On y passe la main !']); const E = [FX + .7, GND + 1.62, FZ + 1.25]; m.fige(E, [FX + .22, .72, FZ], 1.3); await Q.toc('Toucher la fente', 'main'); await touche(Q, FX + .20, .74, FZ + .02, [0, 1], 1.5);
          await Q.dit('colin', 'Oudart a laissé sa barre au pied du mur. Essayez, vous allez voir.'); Q.tait(); await sonde(Q, FX + 1.05, FZ + .55, 'terre', 2, 'Enfoncez la barre dans la terre.', { a: .25 });
          await Q.dits(['colin', 'Elle entre toute seule ! C’est de la terre brune. L’hiver elle gonfle, au printemps elle redescend.'], ['colin', 'Et le mur descend avec elle.']); Q.apprend('mur'); c.accompagne(); } },
        { k: 'puits', qui: 'perrin', nom: 'Parler à Perrin', but: 'Allez voir Perrin, au puits.', async fait() {
          await Q.dits(['perrin', 'Attention au bord, maître. Je vous ferais bien entendre le fond, mais ma corde est à bout.'], ['perrin', 'J’en ai laissé une neuve à ce piquet, dans l’herbe. Vous me l’apportez ?']); await Q.prend(rl, 'Prendre la corde', 'Apportez à Perrin la corde neuve.'); await Q.rejoint('perrin', 'Rapportez la corde à Perrin.', 'Donner la corde'); Q.jette(rl); Q.J.son('pose');
          await Q.dit('perrin', 'Merci. Je descends la barre. Écoutez bien.'); Q.tait(); p.tourne([-20.5, 30]); m.regarde(-20.5, GND + .3, 30, 2.4, 3); p.fait('corde'); await Q.attend(.7); Q.J.son('fond'); await Q.attend(1.9); p.fait('repos'); p.tourne([m.x, m.z]);
          await Q.dits(['perrin', 'Ça, c’est du gravier. À trois toises, dur comme du pain de carême. Le fer y chante.'], ['perrin', 'Au-dessus, il y a l’argile. Elle colle, elle boit, elle glisse. Je n’y poserais pas une niche.']); Q.apprend('gravier'); } },
      ], { txt: 'Allez voir Colin au vieux mur, et Perrin au puits.' });
      Q.jette(pq); o.pose(12.6, 15.6, [m.x, m.z]);
    },
    // ── Par où commencer ─────────────────────────────────────────────────────
    async Q => {
      const c = Q.P.colin; c.accompagne(); await Q.rejoint('oudart', 'Retrouvez Oudart au bout du tracé.');
      await Q.dits(['oudart', 'On ne bâtit pas une cathédrale d’un coup, maître. On commence par un bout.'], ['oudart', 'Celui-ci : la chapelle de la pointe. Petite, mais entière : un toit, un autel, une porte.', { montre: [45, GND, 0] }], ['oudart', 'Plus tard, le chœur viendra s’y accrocher. Rien ne sera perdu.']);
      for (let n = 0; ; n++) { const r = await Q.choix('oudart', n ? 'Alors, maître ? On ouvre la terre ?' : 'Le trait est au sol. On peut ouvrir la terre, si vous êtes prêt.', ['Commençons par la chapelle', 'Pas encore']); if (!r) break; await Q.dits(['oudart', 'Prenez votre temps. La terre, elle, ne bougera pas. Enfin, presque pas.']); await Q.attend(2); await Q.rejoint('oudart', 'Revenez voir Oudart quand vous serez prêt.'); }
      Q.ui.passer(null); await Q.dits(['oudart', 'À vous le premier coup de bêche. C’est l’usage.']); await Q.attend(.5);
    },
    // ── La chapelle, et la vraie question ────────────────────────────────────
    { travail: ['fosse', 'socle', 'pointe'], ouvrages: ['cx-fond', 'cx-murs', 'cx-sol'], avant: 'On démonte les planches la veille de la Saint-Jean. Une porte, un autel, des fenêtres sans verre. C’est petit. C’est entier.', async joue(Q) {
      const S = Q.S, m = Q.Ma, o = Q.P.oudart, c = Q.P.colin, C = new Chandelles(Q), l = C.sol('autel', 45.05, 0, { y: 1.16, k: 0, f: 1.3 }); l.n = [-1, 0]; let r = 2; await Q.attend(1);
      await Q.dits(['oudart', 'Votre premier morceau de cathédrale, maître. Il manque juste le reste.', { montre: [44, 3.4, 0] }], ['colin', 'J’ai gardé la première chandelle pour vous. Je n’ai presque pas joué avec.']); Q.tait(); C.porte(true);
      await Q.agit([42.7, 1.1, .1], 'Ouvrir la porte', 'Ouvrez la porte de la chapelle.', { r: 2.2 }); Q.but(null); Q.J.son('grince'); await Q.anime(1.5, v => { Q.s.flags.pointe = 1.45 * v; }); Q.garde();
      await Q.agit([45.05, 1.25, 0], 'Allumer la chandelle', 'Allumez la chandelle de l’autel.', { r: 1.6 }); Q.but(null); await allume(Q, C, l); C.porte(false); C.autel = 1; Q.J.son('fini'); m.regarde(45.2, 1.5, 0, 2, 2.4); await Q.attend(1.8); o.pose(41.2, .9, [44, 0]); c.pose(41.0, -.9, [44, 0]);
      await Q.rejoint('oudart', 'Oudart vous attend à la porte.'); await Q.dits(['oudart', 'Le chapitre a vu la chapelle. Il paiera le chœur.'], ['oudart', 'Pour ce trou-là, j’aurai trente paires de bras. Mais il me faut une réponse.']);
      for (let n = 0; ; n++) { r = await Q.choix('oudart', n ? 'Alors, jusqu’où descend-on ?' : 'Autour du chœur, jusqu’où descend-on ?', ['Une toise, dans la terre brune', 'Deux toises, dans l’argile', 'Trois toises, jusqu’au gravier']); if (r) break; const s = await Q.choix('oudart', 'Comme nos pères, alors. Vous avez vu leur mur ?', ['Vous avez raison. Plus bas.', 'Je maintiens. Une toise.']); if (s) break; }
      Q.s.choix.fond = r; Q.s.prof = [.40, .74, 1][r]; Q.val('solide', [-2, -1, 2][r]); Q.val('temps', [1, 0, -1][r]); await Q.dits(['oudart', ['Une toise. C’est vous qui tenez la règle.', 'L’argile boit, maître. Nous verrons bien ce qu’elle nous rend.', 'C’est un hiver de plus. Mais ce qu’on posera là-dessous ne bougera pas.'][r]]); o.humeur = .5; await Q.attend(1.2);
    } },
  ],
};
