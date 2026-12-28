import { Tas, prises, quat } from './objets.js';
import { devant, maillet, gache } from './gestes.js';
import { OEIL } from './marche.js';
import { lerp } from '../core/util.js';
const { PI, sin, cos, abs, min, max, random } = Math;

// Les gestes de tous les jours, ceux qu'on refait cent fois sur le chantier : ils durent quelques secondes et trois touchers.
const TERRE = [.30, .22, .13];

/** Vide ce qu'on porte à l'endroit P : on se penche, on verse. o : le panier plein. */
export async function vider(R, o, P, { ton = TERRE, son = 'terre', vide = 'panier', prise = [.215, .19], d = 1.05, fn } = {}) {
  const M = R.M, m = R.Ma, a = Math.atan2(m.x - P[0], m.z - P[2]), q = { a, x: P[0] + sin(a) * d, z: P[2] + cos(a) * d }, p0 = [o.x, o.y, o.z], a0 = o.m.matrixWorld.elements, a1 = Math.atan2(a0[8], a0[0]); R.lache(); m.fige([m.x, m.y + OEIL - .10, m.z], [P[0], P[1] + .15, P[2]], .5); let k = 0, t = 0, ob = o; const L = 1.0, X = [lerp(m.x, P[0], .62), P[1] + .62, lerp(m.z, P[2], .62)], T = o.tenue, s = sin(a), c = cos(a);
  const v = R.chose(vide).montre(false), pr = () => { const [w, y] = prise; return { ouv: 1, d: { g: [w, y, 0], ax: [0, .2, 1], dn: [-1, .1, 0] }, g: { g: [-w, y, 0], ax: [0, .2, 1], dn: [1, .1, 0] } }; };
  R.mainsScene = () => { ob.oriente(lerp(p0[0], X[0], k), lerp(p0[1], X[1], k), lerp(p0[2], X[2], k), quat(-t * 1.9, a, 0)); return prises(ob, pr()); };
  await R.anime(.34, u => { k = u; }); R.J.son(son); const n = R.chaque(() => { if (random() < .6) M.fx.puff(P[0] + (random() - .5) * .3, P[1] + .3, P[2] + (random() - .5) * .3, .45, ton, [0, .1, 0], .9); }); await R.anime(.34, u => { t = u; fn?.(u); }); o.montre(false); v.montre(true); ob = v; n(); await R.attend(.12); R.J.son('sable'); await R.anime(.30, u => { t = 1 - u; k = 1 - .3 * u; }); R.mainsScene = null; R.jette(v); m.defige(m.x, m.z);
}

/** Verse un seau de mortier du bord : on se penche, la pâte tombe jusqu'en bas. */
export const verser = (R, o, P, k = {}) => vider(R, o, P, { ton: [.72, .68, .58], son: 'gachis', vide: 'seau', prise: [.158, .13], ...k });

/** Jette une pierre qu'on porte, depuis le bord : P est l'endroit où elle s'arrête. */
export async function jeter(R, o, P) {
  const M = R.M, m = R.Ma, a = Math.atan2(m.x - P[0], m.z - P[2]), E = o.m.matrixWorld.elements, p0 = [E[12], E[13], E[14]], g = m.y; R.lache(); m.fige([m.x, m.y + OEIL, m.z], [P[0], max(P[1], g - 1.6), P[2]], .45); const s = sin(a), c = cos(a), p1 = [p0[0] - s * .34, g + 1.02, p0[2] - c * .34]; let k = 0, l = 0;
  R.mainsScene = () => { const q = [lerp(p0[0], p1[0], k), lerp(p0[1], p1[1], k), lerp(p0[2], p1[2], k)], w = .24 + l * .12, y = q[1] - .05 + l * .06, h = e => ({ g: [q[0] + c * w * e - s * l * .1, y, q[2] - s * w * e - c * l * .1], ax: [-s, 0, -c], dn: [-c * e, .1, s * e], ouv: 1 }); if (!l) o.pose(q[0], q[1], q[2], a, -.2 * k); return { d: h(1), g: h(-1) }; };
  await R.anime(.34, u => { k = -.4 * sin(u * PI) + u; }); l = .01; R.anime(.3, u => { l = max(.01, sin(u * PI)); }); const T = max(.24, Math.sqrt(2 * max(.05, p1[1] - P[1]) / 9.8)); await R.anime(T, u => { o.pose(lerp(p1[0], P[0], u), lerp(p1[1], P[1], u * u), lerp(p1[2], P[2], u), a + u * .8, -.2 - u * 1.3); }, false); R.J.son('chute'); M.shake = .16; M.fx.puff(P[0], P[1] + .1, P[2], .6, [.60, .55, .45], [0, .3, 0], 1.4); await R.attend(.16); R.mainsScene = null; await R.attend(.14); m.defige(m.x, m.z);
}

/** Gâche une auge de mortier. A : { x, z, a } ; pate : le tas dans l'auge. */
export async function gacher(R, A, pate, n = 3) { const q = devant(R, A.x - sin(A.a) * .30, A.y + .24, A.z - cos(A.a) * .30, 1.62, { a: A.a, h: 1.60, t: .6 }); pate.mele(.28, 0, .95); R.anime(.4, k => pate.haut(.2 + .7 * k)); R.J.son('sable'); await gache(R, A.x, A.y + .06, A.z, q, n, 'Mêlez bien le sable et la chaux.', v => pate.mele(.28, v, .95 - .35 * v)); R.anime(.5, k => pate.haut(.9 - .72 * k)); R.J.son('gachis'); R.Ma.defige(q.x, q.z); }

/** Taille un bloc au ciseau, en n coups. B : { x, y, z, a } : le dessus du tréteau, et le côté où l'on se tient. */
export async function tailler(R, B, n = 3, txt = 'Équarrissez la pierre.', { fini = 'bloc' } = {}) {
  const M = R.M, y = B.y + .13, b = R.chose('brut').pose(B.x, y, B.z, B.a), q = devant(R, B.x, y + .02, B.z, 1.0, { a: B.a, h: 1.52, t: .6 }), c = cos(q.a), s = sin(q.a), W = (x, h, z) => [B.x + c * x + s * z, y + h, B.z - s * x + c * z], ci = R.chose('ciseau'), HT = .30, X = [.17, -.02, -.19, .08]; let k = 0, x0 = X[0], x1 = X[0], v = 1, r = 0;
  const pied = () => W(lerp(x0, x1, v), .125 - r * .02, .135), pose = () => { const p = pied(), t = [.10, -.62]; ci.pose(p[0], p[1], p[2], q.a, -t[1], t[0]); const e = ci.m.matrixWorld.elements; return [p[0] + e[4] * HT, p[1] + e[5] * HT, p[2] + e[6] * HT, e]; };
  const m = maillet(R, q, () => { const t = pose(), e = t[3]; return { g: [ci.x + e[4] * .17, ci.y + e[5] * .17, ci.z + e[6] * .17], ax: [e[4], e[5], e[6]], dn: [c * .8, -.1, -s * .8] }; }); pose(); R.but(txt); m.vers(pose().slice(0, 3));
  for (let i = 0; i < n; i++) { await R.toc('Tailler'); await m.bat(() => { const p = pied(); r = 1; M.fx.puff(p[0], p[1] + .03, p[2], .30, [.80, .75, .64], [0, .5, 0], .7); M.fx.puff(p[0], p[1] - .10, p[2], .22, [.80, .75, .64], [0, -.4, 0], .6); R.anime(.2, u => { r = 1 - u; }); if (i === n - 1) { R.jette(b); k = R.chose(fini).pose(B.x, y, B.z, B.a); R.J.son('fini'); M.fx.puff(B.x, y + .1, B.z, .7, [.80, .75, .64], [0, .3, 0], 1); } }, 'ciseau'); if (i < n - 1) { x0 = X[i]; x1 = X[i + 1]; v = 0; R.anime(.2, u => { v = u; m.vers(pose().slice(0, 3), .001); }); } }
  R.but(null); m.ote(); R.jette(ci); await R.attend(.15); if (k) R.jette(k); R.Ma.defige(q.x, q.z);
}

/** Pose une pierre sur le mur : un lit de mortier, la pierre, un coup de maillet. F : { x, y, z }, le dessus du mur ; oeil : d'où l'on travaille ; reste : le regard n'est pas rendu. */
export async function maconner(R, F, oeil, { type = 'bloc', ht = .13, reste = 0, txt = 'Étalez le mortier, puis posez la pierre.', t = .6, w = [.25, .17] } = {}) {
  const M = R.M, m = R.Ma, a = Math.atan2(oeil[0] - F.x, oeil[2] - F.z), c = cos(a), s = sin(a), lit = R.suit(new Tas(M, { rx: w[0], rz: w[1], h: .045, a: [.44, .34, .21], b: [.84, .81, .74], carre: 1, part: .42, mele: .92, seed: 4 })); lit.pose(F.x, F.y, F.z, a).haut(0); m.fige(oeil, [F.x, F.y + .02, F.z], t); await R.attend(t * .8); R.but(txt);
  // la truelle
  const tr = R.chose('truelle'); let u = 1, v = 0; const W = (x, y, z) => [F.x + c * x + s * z, F.y + y, F.z - s * x + c * z], TR = { d: { g: [0, .005, .075], ax: [0, 0, -1], dn: [-.55, -.75, -.2] } }; R.mainsScene = () => { const p = W(u * .20, .055 + .13 * (1 - v), .14 + .05 * (1 - v)); tr.pose(p[0], p[1], p[2], a - u * .5, -.22 * (1 - v), -u * .18); return prises(tr, TR); };
  await R.toc('Étaler', 'main'); await R.anime(.14, k => { v = k; }); R.J.son('truelle'); await R.anime(.40, k => { u = 1 - 2 * k; lit.haut(.35 + .65 * k, .5 + .5 * k); }); await R.anime(.12, k => { v = 1 - k; }); R.jette(tr); R.mainsScene = null;
  // la pierre vient d'en bas, à deux mains
  const b = R.chose(type), P0 = W(.30, -.42, .62), P1 = W(0, .05 + ht, .0); let k1 = 0; b.pose(P0[0], P0[1], P0[2], a + .3); R.mainsScene = () => { const x = lerp(P0[0], P1[0], k1), y = lerp(P0[1], P1[1], k1) + .20 * sin(k1 * PI), z = lerp(P0[2], P1[2], k1); b.pose(x, y, z, a + .3 * (1 - k1)); return prises(b, { ouv: 1, d: { g: [.24, -.03, .02], ax: [0, 0, 1], dn: [-1, .1, 0] }, g: { g: [-.24, -.03, .02], ax: [0, 0, 1], dn: [1, .1, 0] } }); };
  await R.anime(.2, k => { k1 = .22 * k; }); await R.toc('Poser', 'pose'); await R.anime(.46, k => { k1 = lerp(.22, 1, k); }); R.J.son('pose'); M.fx.puff(F.x, F.y + .06, F.z, .3, [.80, .76, .66], [0, .1, 0], .7); await R.attend(.1); R.mainsScene = null;
  const q = { a, x: oeil[0], z: oeil[2] }, mt = maillet(R, q); mt.vers(W(.02, .05 + ht * 2, .02)); await R.toc('Frapper'); await mt.bat(() => R.anime(.10, k => b.pose(P1[0], P1[1] - .03 * k, P1[2], a), false)); R.but(null); mt.ote(); if (!reste) { m.defige(oeil[0], oeil[2]); } return { b, lit };
}

// ── Le bois, le plomb, le verre, le sol ──────────────────────────────────────
/** Ce que tiennent deux mains, de part et d'autre d'un objet : l écarte, y monte. */
const deux = (l, y = -.03, z = .02) => ({ ouv: 1, d: { g: [l, y, z], ax: [0, 0, 1], dn: [-1, .1, 0] }, g: { g: [-l, y, z], ax: [0, 0, 1], dn: [1, .1, 0] } });
/** Apporte un objet d'en bas à droite jusqu'à P, tenu à deux mains. */
async function apporte(R, o, P, a, tenue, s = .46, dep = [.30, -.42, .62], rx = 0) { const c = cos(a), n = sin(a), A = [P[0] + c * dep[0] + n * dep[2], P[1] + dep[1], P[2] - n * dep[0] + c * dep[2]]; let k = .2; R.mainsScene = () => { o.pose(lerp(A[0], P[0], k), lerp(A[1], P[1], k) + .16 * sin(k * PI), lerp(A[2], P[2], k), a + .25 * (1 - k), rx * k); return prises(o, tenue); }; return { pret: async nom => { await R.toc(nom, 'pose'); await R.anime(s, u => { k = lerp(.2, 1, u); }); R.mainsScene = null; o.pose(P[0], P[1], P[2], a, rx); } }; }

/** Équarrit une bille à la hachette, face par face. B : { x, y, z, a }, le dessus des tréteaux. */
export async function equarrir(R, B, n = 4) {
  const M = R.M, y = B.y + .15, b = R.chose('bille').pose(B.x, y, B.z, B.a), q = devant(R, B.x, y + .08, B.z, 1.05, { a: B.a, h: 1.56, t: .6 }), c = cos(q.a), s = sin(q.a), m = maillet(R, q, null, 'hachette'), at = i => { const u = (i - (n - 1) / 2) * .34; return [B.x + c * u + s * .10, y + .13, B.z - s * u + c * .10]; }; R.but('Équarrissez le tronc, d’un bout à l’autre.'); m.vers(at(0));
  for (let i = 0; i < n; i++) { await R.toc('Équarrir', 'frappe'); await m.bat(() => { const p = at(i); for (let j = 0; j < 3; j++) M.fx.puff(p[0] + (random() - .5) * .2, p[1] - .06 * j, p[2], .22, [.72, .56, .34], [(random() - .5) * .8, .5, s * .3], .7); if (i === n - 1) { R.jette(b); const o = R.chose('solive').pose(B.x, y - .02, B.z, B.a); q.o = o; R.J.son('fini'); } }, 'bois'); if (i < n - 1) m.vers(at(i + 1)); }
  R.but(null); m.ote(); await R.attend(.25); R.jette(q.o); R.Ma.defige(q.x, q.z);
}
/** Là-haut : deux pièces de bois se croisent, on y chasse la cheville. */
export async function cheviller(R, F, oeil, { t = .6, n = 3 } = {}) {
  const m = R.Ma, a = Math.atan2(oeil[0] - F.x, oeil[2] - F.z), c = cos(a), s = sin(a), o = R.chose('noeud').pose(F.x, F.y, F.z, a), W = (x, y, z) => [F.x + c * x + s * z, F.y + y, F.z - s * x + c * z], ch = R.chose('cheville'), P = W(.03, .11, 0); m.fige(oeil, [F.x, F.y + .10, F.z], t); await R.attend(t * .8); R.but('Mettez la cheville, puis trois coups.'); let h = 0;
  const T = { d: { g: [0, .22, 0], ax: [0, 1, 0], dn: [-.8, 0, -.3] } }; R.mainsScene = () => { ch.pose(P[0], lerp(P[1] + .26, P[1] - .06, h), P[2], a); return prises(ch, T); }; await R.toc('Mettre la cheville', 'pose'); await R.anime(.3, k => { h = k; }); R.J.son('pose'); R.mainsScene = null;
  const mt = maillet(R, { a, x: oeil[0], z: oeil[2] }); mt.vers(W(.03, .41, 0)); for (let i = 0; i < n; i++) { await R.toc('Frapper'); await mt.bat(() => { const y = P[1] - .06 - .085 * (i + 1); ch.pose(P[0], y, P[2], a); mt.vers(W(.03, y + .36 - F.y, 0), .01); }, 'bois'); } R.but(null); mt.ote(); return { o, ch };
}
/** Pose une feuille de plomb sur les voliges, et la cloue. */
export async function plomber(R, F, oeil, { t = .6, n = 3 } = {}) {
  const m = R.Ma, a = Math.atan2(oeil[0] - F.x, oeil[2] - F.z), c = cos(a), s = sin(a), rx = .30, W = (x, z, h = 0) => [F.x + c * x + s * z * cos(rx) + s * h * sin(rx), F.y - z * sin(rx) + h * cos(rx), F.z - s * x + c * z * cos(rx) + c * h * sin(rx)], v = R.chose('voliges').pose(F.x, F.y - .02, F.z, a, rx), C = []; m.fige(oeil, [F.x, F.y + .02, F.z], t); await R.attend(t * .8); R.but('Posez la feuille de plomb, puis clouez-la.'); for (const u of [-.94, .94]) R_(C, R.chose('feuilleP'), W(u, 0, .0), a, rx);
  const f = R.chose('feuilleP'), g = await apporte(R, f, W(0, 0, .004), a, deux(.40, .02, .10), .5, [.2, -.45, .7], rx); await g.pret('Poser'); R.J.son('mat'); C.push(f); const mt = maillet(R, { a, x: oeil[0], z: oeil[2] }, null, 'marteau');
  for (let i = 0; i < n; i++) { const p = W((i - 1) * .30, -.20, .012), cl = R.chose('clouP').pose(p[0], p[1] + .02, p[2], a, rx); C.push(cl); mt.vers([p[0], p[1] + .08, p[2]]); await R.toc('Clouer', 'frappe'); await mt.bat(() => cl.pose(p[0], p[1] - .045, p[2], a, rx), 'clair'); } R.but(null); mt.ote(); return Object.fromEntries([v, ...C].map((o, i) => ['o' + i, o]));
}
const R_ = (C, o, p, a, rx) => { C.push(o.pose(p[0], p[1], p[2], a, rx)); };
/** Pose une dalle : un lit de mortier, la dalle, deux coups de maillet. P : [x, y, z], le sol. */
export async function daller(R, P, a) {
  const M = R.M, q = devant(R, P[0], P[1] + .04, P[2], .92, { a, h: 1.12, t: .6 }), c = cos(q.a), s = sin(q.a), lit = R.suit(new Tas(M, { rx: .27, rz: .27, h: .04, a: [.44, .34, .21], b: [.84, .81, .74], carre: 1, part: .42, mele: .92, seed: 4 })).pose(P[0], P[1], P[2], q.a).haut(0), tr = R.chose('truelle'); let u = 1, v = 0; R.but('Étalez le mortier, puis posez la dalle.');
  const TR = { d: { g: [0, .005, .075], ax: [0, 0, -1], dn: [-.55, -.75, -.2] } }; R.mainsScene = () => { const x = u * .22, z = .16 + .05 * (1 - v), y = .055 + .13 * (1 - v); tr.pose(P[0] + c * x + s * z, P[1] + y, P[2] - s * x + c * z, q.a - u * .5, -.22 * (1 - v), -u * .18); return prises(tr, TR); }; await R.toc('Étaler', 'main'); await R.anime(.14, k => { v = k; }); R.J.son('truelle'); await R.anime(.42, k => { u = 1 - 2 * k; lit.haut(.35 + .65 * k, .5 + .5 * k); }); await R.anime(.12, k => { v = 1 - k; }); R.jette(tr);
  const d = R.chose('dalle'), g = await apporte(R, d, [P[0], P[1] + .075, P[2]], q.a, deux(.30, 0, .04), .5, [.1, .32, .62]); await g.pret('Poser la dalle'); R.J.son('pose'); M.fx.puff(P[0], P[1] + .05, P[2], .4, [.80, .76, .66], [0, .1, 0], .7);
  const mt = maillet(R, q); for (let i = 0; i < 2; i++) { const x = i ? .16 : -.16; mt.vers([P[0] + c * x, P[1] + .12 - i * .02, P[2] - s * x]); await R.toc('Frapper'); await mt.bat(() => d.pose(P[0], P[1] + .055 - i * .02, P[2], q.a), 'maillet'); } R.but(null); mt.ote(); await R.attend(.15); R.jette(lit); R.Ma.defige(q.x, q.z); return d;
}
/** Sous la grande voûte : un bout de cintre, quelques voussoirs déjà posés, et le suivant à mettre. */
export async function voussoyer(R, F, oeil, o = {}) { const a = Math.atan2(oeil[0] - F.x, oeil[2] - F.z), c = R.chose('arceau').pose(F.x, F.y, F.z, a), r = await maconner(R, F, oeil, { ...o, type: 'voussoir', w: [.19, .13] }); return { ...r, c }; }
