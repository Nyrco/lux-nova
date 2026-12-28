import { Corde, Tas, prises, TENUES } from './objets.js';
import { TONS, Vitre, eclat, famille } from './vitrail.js';
import { devant, maillet } from './gestes.js';
import { maconner, tailler } from './metiers.js';
import { lerp, rng } from '../core/util.js';
const { PI, sin, cos, min, floor } = Math;

// Les gestes du verre et de la pierre sculptée, à refaire autant de fois qu'il faut.

/** La feuille de verre : le trait de craie qui la partage, et ses coins. u vers la droite, v vers le fond de la table. */
const trait = t => [-.20 + .40 * t, .030 + .032 * sin((t - .12) * 5.4)], TRAIT = Array.from({ length: 25 }, (_, i) => trait(i / 24)), COINS = [[-.20, -.24], [.20, -.24], [.20, .25], [-.20, .25]];
const place = (B, a) => { const c = cos(a), s = sin(a); return (u, v, h = 0) => [B.x + c * u - s * v, B.y + h, B.z - s * u - c * v]; };

/** Coupe une feuille de verre : le fer rouge suit la craie, une goutte d'eau, et le verre s'ouvre. B : { x, y, z, a }, la table. */
export async function couper(R, B, ton = 'bleu') {
  const M = R.M, a = B.a, W = place(B, a), r = rng(31), q = devant(R, B.x, B.y, B.z, .70, { a, h: 1.5, t: .6 }), v = P => R.suit(new Vitre(M, eclat(P, r, .005), TONS[ton])).pose(B.x, B.y, B.z, a), A = v([COINS[0], COINS[1], ...TRAIT.slice().reverse()]), D = v([COINS[2], COINS[3], ...TRAIT]);
  const cr = R.suit(new Corde(M, .0024, 24, 'craieF')), fe = R.suit(new Corde(M, .0010, 24, 'craieF')).montre(false), sur = L => L.map(([x, y]) => W(x, y, .007)); cr.file(sur(TRAIT), 0); const fer = R.chose('ferV'); let t = 0, h = 1;
  R.mainsScene = () => { const p = W(...trait(t), .006 + .16 * h), i = .46, y = -.022 * cos(i) - .375 * sin(i), z = .022 * sin(i) - .375 * cos(i), b = a + .95 - .35 * t; fer.pose(p[0] - sin(b) * z, p[1] - y, p[2] - cos(b) * z, b, -i); return { d: prises(fer, TENUES.ferV).d }; };
  R.but('Suivez la craie avec le fer rouge.'); await R.toc('Suivre la craie', 'main'); await R.anime(.18, k => { h = 1 - k; }); R.J.son('raye'); let sn = 0;
  await R.anime(1.25, k => { t = k; const n = min(23, floor(t * 24)); cr.file(sur(TRAIT.slice(n)), 0); if (n > 1) fe.montre(true).file(sur(TRAIT.slice(0, n + 1)), 0); if (k > .5 && !sn) { sn = 1; R.J.son('raye'); } }); cr.montre(false); await R.anime(.2, k => { h = k; }); R.jette(fer); R.mainsScene = null;
  let g = 0; R.mainsScene = () => { const p = W(-.19, .005, .075 + .16 * (1 - g)), s = sin(a), c = cos(a), e = .14 + .12 * (1 - g); return { d: { g: [p[0] + s * e, p[1], p[2] + c * e], ax: [.3, .75, .3], dn: [-s * .12, -.62, -c] } }; };
  R.but('Une goutte d’eau, une seule.'); await R.toc('Une goutte d’eau', 'main'); await R.anime(.2, k => { g = k; }); R.J.son('eau'); await R.anime(.2, k => { g = 1 - k; }); R.mainsScene = null; R.but(null); R.J.son('craque'); R.J.son('verre'); fe.montre(false); await R.anime(.2, k => { const p = W(0, .036 * k); D.pose(p[0], p[1], p[2], a + .018 * k); }); await R.attend(.4);
  for (const o of [A, D, cr, fe]) R.jette(o); R.Ma.defige(q.x, q.z);
}
/** Un morceau de verre coupé, tel qu'on le range. */
export const morceau = (ton, i = 0) => R => new Vitre(R.M, eclat([[-.10, -.07], [.09, -.09], [.11, .06], [-.07, .08]], rng(40 + i)), TONS[ton]);

/** Assemble un panneau : le dernier verre, le plomb autour, deux clous pour le tenir. k : 0 rouges, 1 bleus. */
export async function sertir(R, B, k = 0) {
  const M = R.M, a = B.a, W = place(B, a), q = devant(R, B.x, B.y, B.z, .74, { a, h: 1.52, t: .6 }), rond = (r, n = 22) => Array.from({ length: n }, (_, i) => [cos(i / n * 2 * PI) * r, sin(i / n * 2 * PI) * r]), C = [], pose = (o, u, v, h, w = 0) => o.pose(...W(u, v, h), a + w), p = famille(M, k); R.suit(p).pose(...W(0, 0, .006), a, -PI / 2);
  const trou = pose(R.suit(new Vitre(M, rond(.092), [.86, .80, .66], .003)), 0, 0, .006), v = R.suit(new Vitre(M, rond(.082), TONS[k ? 'blanc' : 'rouge'])), pb = R.suit(new Corde(M, .0052, 28, 'plombF')).montre(false); C.push(p, trou, v, pb); let g = 0; R.mainsScene = () => { pose(v, lerp(.32, 0, g), lerp(-.42, 0, g), .012 + .16 * sin((.25 + .75 * g) * PI), .5 * (1 - g)); const P = [v.x, v.y, v.z], s = sin(a), c = cos(a); return { d: { g: [P[0] + c * .07 + s * .05, P[1] + .03, P[2] - s * .07 + c * .05], ax: [.2, .5, .3], dn: [-c * .5, -.6, s * .5] } }; };
  R.but('Il manque le verre du milieu.'); await R.toc('Poser le verre', 'pose'); await R.anime(.42, u => { g = u; }); R.J.son('verre'); R.mainsScene = null; pose(v, 0, 0, .010); R.but('Entourez-le de plomb.'); let t = 0;
  R.mainsScene = () => { const w = -PI / 2 + t * 2 * PI, P = W(cos(w) * .088, sin(w) * .088, .05), s = sin(a), c = cos(a); return { d: { g: [P[0] + s * .06 + c * .03, P[1] + .02, P[2] + c * .06 - s * .03], ax: [.2, .6, .3], dn: [-s * .4, -.8, -c * .4] } }; };
  await R.toc('Glisser le plomb', 'main'); pb.montre(true); R.J.son('raclage'); await R.anime(.95, u => { t = u; const n = Math.max(2, Math.round(28 * u)); pb.file(Array.from({ length: n + 1 }, (_, i) => { const w = -PI / 2 + i / n * u * 2 * PI; return W(cos(w) * .088, sin(w) * .088, .017); }), 0); }); R.mainsScene = null;
  const mt = maillet(R, q, null, 'marteau'); R.but('Un clou de chaque côté, pour que rien ne bouge.'); for (const u of [.35, -.35]) { const P = W(u, .02, .005), c = R.chose('clouP').pose(P[0], P[1] + .012, P[2], a); C.push(c); mt.vers([P[0], P[1] + .09, P[2]]); await R.toc('Clouer', 'frappe'); await mt.bat(() => c.pose(P[0], P[1] - .028, P[2], a), 'clair'); }
  R.but(null); mt.ote(); R.J.son('fini'); await R.attend(.3); for (const o of C) R.jette(o); R.Ma.defige(q.x, q.z);
}

/** Là-haut, dans la baie : un panneau de verre entre les barres de fer, et deux clavettes pour le tenir. */
export async function sceller(R, F, oeil, { t = .6, k = 0 } = {}) {
  const M = R.M, m = R.Ma, a = Math.atan2(oeil[0] - F.x, oeil[2] - F.z), c = cos(a), s = sin(a), W = (x, y, z) => [F.x + c * x + s * z, F.y + y, F.z - s * x + c * z], C = [R.chose('armature').pose(F.x, F.y, F.z, a)], met = (x, y, j) => { const o = R.suit(famille(M, j)).pose(...W(x, y, .022), a); C.push(o); return o; }; met(0, -.79, 1 - k); met(-.71, -.79, k); met(.71, -.79, k); met(-.71, 0, 1 - k); m.fige(oeil, [F.x, F.y - .02, F.z], t); await R.attend(t * .8);
  const p = R.suit(famille(M, k)); C.push(p); let g = 0; const T = p.tenue; R.mainsScene = () => { p.pose(...W(lerp(.10, 0, g), lerp(-.62, 0, g), lerp(.42, .022, g)), a, -.5 * (1 - g)); return prises(p, T); }; R.but('Posez le panneau entre les barres.'); await R.anime(.25, u => { g = .16 * u; }); await R.toc('Poser le panneau', 'pose'); await R.anime(.55, u => { g = lerp(.16, 1, u); }); R.J.son('verre'); R.mainsScene = null; await R.attend(.1);
  const mt = maillet(R, { a, x: oeil[0], z: oeil[2] }, null, 'marteau'); R.but('Bloquez-le avec deux clavettes.'); for (const u of [.355, -.355]) { const P = W(u, .10, .055), o = R.chose('clavette').pose(P[0], P[1] + .05, P[2], a); C.push(o); mt.vers([P[0], P[1] + .13, P[2]]); await R.toc('Enfoncer', 'frappe'); await mt.bat(() => o.pose(P[0], P[1] - .01, P[2], a), 'clair'); } R.but(null); mt.ote(); return Object.fromEntries(C.map((o, i) => ['o' + i, o]));
}

/** Sculpte un claveau : la même pierre que les autres, avec des feuilles. */
export const sculpter = (R, B, n = 4) => tailler(R, B, n, 'Faites sortir les feuilles de la pierre.', { fini: 'claveau' });
/** Pose un claveau sculpté sur un cintre. */
export async function claveler(R, F, oeil, o = {}) { const a = Math.atan2(oeil[0] - F.x, oeil[2] - F.z), c = R.chose('arceau').pose(F.x, F.y, F.z, a), r = await maconner(R, F, oeil, { ...o, type: 'claveau', w: [.19, .13] }); return { ...r, c }; }
