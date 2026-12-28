import { Corde, prises, TENUES } from './objets.js';
import { TONS, Vitre, eclat, famille } from './vitrail.js';
import { brandit, campe, elan, fil, mains } from './mouvement.js';
import { clamp, lerp, rng } from '../core/util.js';
const { PI, sin, cos, min, max, floor, hypot, atan2 } = Math;

// Les gestes du verre, à refaire autant de fois qu'il faut. Même façon de faire que dans metiers.js : des coups brefs, qui s'enchaînent.

/** La feuille de verre : le trait de craie qui la partage, et ses coins. u vers la droite, v vers le fond de la table. */
const trait = t => [-.20 + .40 * t, .030 + .032 * sin((t - .12) * 5.4)], TRAIT = Array.from({ length: 25 }, (_, i) => trait(i / 24)), COINS = [[-.20, -.24], [.20, -.24], [.20, .25], [-.20, .25]];
const place = (B, a) => { const c = cos(a), s = sin(a); return (u, v, h = 0) => [B.x + c * u - s * v, B.y + h, B.z - s * u - c * v]; };

/** Coupe le verre : le fer rouge suit la craie d'un trait, une goutte d'eau, et la feuille s'ouvre. ton(T) : la couleur du morceau. */
export const couper = ton => async function* (R, T, j) {
  const M = R.M, B = T.B, a = B.a, W = place(B, a), s = sin(a), c = cos(a), sur = L => L.map(([x, y]) => W(x, y, .007)), fer = R.chose('ferV'); let L = [], t = 0, h = 1, g = 0, ph = 0; const ote = () => { for (const o of L) R.jette(o); L = []; };
  await campe(R, B.x, B.y, B.z, .70, { a, h: 1.5 });
  R.mainsScene = mains(() => {
    if (ph) { const p = W(-.19, .005, .075 + .16 * (1 - g)), e = .14 + .12 * (1 - g); return { d: { g: [p[0] + s * e, p[1], p[2] + c * e], ax: [.3, .75, .3], dn: [-s * .12, -.62, -c] } }; }
    const p = W(...trait(t), .006 + .16 * h), i = .46, y = -.022 * cos(i) - .375 * sin(i), z = .022 * sin(i) - .375 * cos(i), b = a + .95 - .35 * t; fer.pose(p[0] - sin(b) * z, p[1] - y, p[2] - cos(b) * z, b, -i); return { d: prises(fer, TENUES.ferV).d };
  });
  try {
    for (; ;) {
      if (!T.engage(j)) return; const teinte = TONS[ton(T)], r = rng(31 + T.d[j]), v = P => R.suit(new Vitre(M, eclat(P, r, .005), teinte)), A = v([COINS[0], COINS[1], ...TRAIT.slice().reverse()]), D = v([COINS[2], COINS[3], ...TRAIT]), cr = R.suit(new Corde(M, .0024, 24, 'craieF')), fe = R.suit(new Corde(M, .0010, 24, 'craieF')).montre(false); L = [A, D, cr, fe];
      ph = 0; t = 0; h = 1; g = 0; fer.montre(true); let dit = 0; const met = (o, k) => { const p = W(0, .30 * (1 - k)); o.pose(p[0], p[1], p[2], a); }; cr.file(sur(TRAIT), 0).montre(false);
      await R.anime(1.30, k => {
        const une = (n, at, f) => { if (dit < n && k >= at) { dit = n; f(); } }, e = fil(k, [[0, 0], [.13, 1], [1, 1]]); if (e < 1 || dit < 1) { met(A, e); met(D, e); }
        une(1, .13, () => { met(A, 1); met(D, 1); cr.montre(true); R.J.son('raye'); }); h = fil(k, [[0, 1], [.15, 0], [.60, 0], [.70, 1]]); t = clamp((k - .15) / .45);
        if (dit === 1 && t > 0) { const n = min(23, floor(t * 24)); cr.file(sur(TRAIT.slice(n)), 0); if (n > 1) fe.montre(true).file(sur(TRAIT.slice(0, n + 1)), 0); } une(2, .60, () => { cr.montre(false); }); une(3, .66, () => { ph = 1; fer.montre(false); });
        if (ph) g = fil(k, [[.66, 0], [.78, 1], [.90, .2]]); une(4, .78, () => R.J.son('eau')); une(5, .84, () => { R.J.son('craque'); R.J.son('verre'); fe.montre(false); }); if (dit === 5) { const q = fil(k, [[.84, 0], [.95, 1]]), p = W(0, .036 * q); D.pose(p[0], p[1], p[2], a + .018 * q); }
      }, false); T.depuis = [[...W(0, .15), a]]; ote(); yield 1;
    }
  } finally { R.mainsScene = null; ote(); R.jette(fer); R.Ma.defige(); }
};
/** Un morceau de verre coupé, tel qu'on le range. */
export const morceau = (ton, i = 0) => R => new Vitre(R.M, eclat([[-.10, -.07], [.09, -.09], [.11, .06], [-.07, .08]], rng(40 + i)), TONS[ton]);

const rond = (r, n = 22) => Array.from({ length: n }, (_, i) => [cos(i / n * 2 * PI) * r, sin(i / n * 2 * PI) * r]);
/** Assemble un panneau, en trois temps : le dernier verre, le plomb autour, deux clous. Il reste sur la table comme on l'a laissé. teinte(T) : 0 rouges, 1 bleus. */
export const sertir = teinte => async function* (R, T, j) {
  const M = R.M, B = T.C, a = B.a, W = place(B, a), s = sin(a), c = cos(a), pose = (o, u, v, h, w = 0) => o.pose(...W(u, v, h), a + w); let ph = 0, g = 0, t = 0, u = .42, P = [0, 0, 0];
  const mt = R.chose('marteau').montre(false), file = k => { const n = max(2, Math.round(28 * k)); S.pb.montre(true).file(Array.from({ length: n + 1 }, (_, i) => { const w = -PI / 2 + i / n * k * 2 * PI; return W(cos(w) * .088, sin(w) * .088, .017); }), 0); }; let S = T.pn;
  const neuf = () => { const k = teinte(T); S = T.pn = { k: 0, p: R.suit(famille(M, k)).pose(...W(0, 0, .006), a, -PI / 2), trou: pose(R.suit(new Vitre(M, rond(.092), [.86, .80, .66], .003)), 0, 0, .006), v: R.suit(new Vitre(M, rond(.082), TONS[k ? 'blanc' : 'rouge'])).montre(false), pb: R.suit(new Corde(M, .0052, 28, 'plombF')).montre(false), cl: [] }; if (T.t.f[j] % 3) { S.k = 1; pose(S.v.montre(true), 0, 0, .010); } if (T.t.f[j] % 3 > 1) { S.k = 2; file(1); } }, ote = () => { for (const o of [S.p, S.trou, S.v, S.pb, ...S.cl]) R.jette(o); T.pn = null; };
  await campe(R, B.x, B.y, B.z, .74, { a, h: 1.52 });
  R.mainsScene = mains(() => {
    if (ph === 3) return { d: brandit(mt, { a }, P, u) }; if (ph === 1) { const v = S.v; pose(v, lerp(.32, 0, g), lerp(-.42, 0, g), .012 + .16 * sin((.25 + .75 * g) * PI), .5 * (1 - g)); return { d: { g: [v.x + c * .07 + s * .05, v.y + .03, v.z - s * .07 + c * .05], ax: [.2, .5, .3], dn: [-c * .5, -.6, s * .5] } }; }
    if (ph === 2) { const w = -PI / 2 + t * 2 * PI, p = W(cos(w) * .088, sin(w) * .088, .05); return { d: { g: [p[0] + s * .06 + c * .03, p[1] + .02, p[2] + c * .06 - s * .03], ax: [.2, .6, .3], dn: [-s * .4, -.8, -c * .4] } }; } return {};
  });
  try {
    for (; ;) {
      if (!T.engage(j)) return; if (!S || S.p.mort) neuf();
      if (S.k === 0) { ph = 1; g = 0; S.v.montre(true); await R.anime(.42, k => { g = k; }); R.J.son('verre'); pose(S.v, 0, 0, .010); S.k = 1; ph = 2; t = 0; yield 1; }
      else if (S.k === 1) { ph = 2; t = 0; R.J.son('raclage'); await R.anime(.66, k => { t = k; file(max(.05, k)); }); S.k = 2; yield 1; }
      else {
        for (const x of [.35, -.35]) { const q = W(x, .02, .005), o = R.chose('clouP').pose(q[0], q[1] + .012, q[2], a); S.cl.push(o); P = [q[0], q[1] + .09, q[2]]; ph = 3; mt.montre(true); let dit = 0; await R.anime(.34, k => { u = elan(k); if (k >= .5 && !dit) { dit = 1; R.J.son('clair'); o.pose(q[0], q[1] - .028, q[2], a); } }, false); if (x > 0) yield 0; }
        mt.montre(false); ph = 0; R.J.son('fini'); T.depuis = [[...W(0, 0, .02), a]]; ote(); yield 1; if (T.peut(j)) neuf();
      }
    }
  } finally { R.mainsScene = null; R.jette(mt); if (S && S.k === 0 && !S.p.mort) S.v.montre(false); R.Ma.defige(); }
};

/** Là-haut, dans la baie : un panneau de verre entre les barres de fer, et deux clavettes pour le tenir. */
export async function* sceller(R, T, j, q, { t = .3, L = [] } = {}) {
  const M = R.M, m = R.Ma, F = q.f, k = floor(T.n / T.lot) & 1, a = atan2(q.oeil[0] - F.x, q.oeil[2] - F.z), c = cos(a), s = sin(a), W = (x, y, z) => [F.x + c * x + s * z, F.y + y, F.z - s * x + c * z], met = (x, y, i) => L.push(R.suit(famille(M, i)).pose(...W(x, y, .022), a)); L.push(R.chose('armature').pose(F.x, F.y, F.z, a)); met(0, -.79, 1 - k); met(-.71, -.79, k); met(.71, -.79, k); met(-.71, 0, 1 - k); if (!T.engage(j)) return; m.poste(q.oeil, [F.x, F.y - .02, F.z], t);
  const p = R.suit(famille(M, k)), mt = R.chose('marteau').montre(false); L.push(p); let g = 0, ph = 0, u = .42, P = null; R.mainsScene = mains(() => { if (ph) return { d: brandit(mt, { a }, P, u) }; p.pose(...W(lerp(.10, 0, g), lerp(-.62, 0, g), lerp(.42, .022, g)), a, -.5 * (1 - g)); return prises(p, p.tenue); });
  try {
    await R.anime(.52, e => { g = e; }); R.J.son('verre'); yield 0;
    for (const x of [.355, -.355]) { const w = W(x, .10, .055), o = R.chose('clavette').pose(w[0], w[1] + .05, w[2], a); L.push(o); P = [w[0], w[1] + .13, w[2]]; ph = 1; mt.montre(true); let dit = 0; await R.anime(.36, e => { u = elan(e); if (e >= .5 && !dit) { dit = 1; R.J.son('clair'); o.pose(w[0], w[1] - .01, w[2], a); } }, false); yield x > 0 ? 0 : 1; }
  } finally { R.mainsScene = null; R.jette(mt); }
}
