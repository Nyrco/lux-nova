import { Tas, prises, quat } from './objets.js';
import { ETATS, auTronc } from './charges.js';
import { brandit, campe, elan, fil, mains, recule, voit } from './mouvement.js';
import { ecart } from './marche.js';
import { clamp, lerp } from '../core/util.js';
const { PI, sin, cos, abs, min, max, hypot, random, atan2 } = Math;

// Les gestes de tous les jours, ceux qu'on refait cent fois sur le chantier. Chacun est une suite de coups brefs, d'un seul mouvement :
// un appui, un coup ; on reste appuyé, ça continue. « yield 0 » : un coup de plus ; « yield 1 » : une unité est faite (voir travail.js).
const PIERRE = [.80, .75, .64], BOIS = [.72, .56, .34], MORTIER = [.80, .76, .66];
const hasard = q => (random() - .5) * q;

// ── Au tréteau ───────────────────────────────────────────────────────────────
/** Met sur le tréteau la pierre (ou le tronc) telle qu'elle est après k coups. */
function etat(R, B, L, k) { const o = B.b; B.b = R.chose(L[k]).pose(B.x, o ? o.y : B.y + .13, B.z, B.s ?? B.a); B.k = k; if (o) R.jette(o); }
/** Une pierre neuve arrive sur le tréteau, d'à côté. */
function neuf(R, B, L, y, dx = -.9) { etat(R, B, L, 0); const b = B.b, c = cos(B.a), s = sin(B.a); R.anime(.24, k => { if (B.b !== b || b.mort) return; const e = 1 - k; b.pose(B.x + c * dx * e, y - .42 * e + .30 * sin(k * PI), B.z - s * dx * e, (B.s ?? B.a) + .5 * e); }).catch(() => { }); }

/** Taille une pierre au ciseau, bout par bout. fini : ce qu'elle devient (bloc, ou claveau à feuilles). */
export async function* tailler(R, T, j, { fini = 'bloc', D = .40 } = {}) {
  const M = R.M, m = R.Ma, B = T.B, L = ETATS[fini], n = L.length, y = B.y + .13, q = await campe(R, B.x, y + .04, B.z, .92, { a: B.a, cotes: 1, h: 1.56 }), c = cos(q.a), s = sin(q.a), ab = B.a + (abs(ecart(q.a, B.a)) < 1 ? 0 : PI), cb = cos(ab), sb = sin(ab), HT = .30, X = fini === 'bloc' ? [.15, -.01, -.16] : [.10, .13, 0, -.13]; if (B.s !== ab) { B.s = ab; B.b?.pose(B.x, B.b.y, B.z, ab); }
  const ci = R.chose('ciseau'), mt = R.chose('maillet'); let u = .42, r = 0, x = X[B.k || 0];
  const pied = () => { const z = fini === 'bloc' ? .150 : .125; return [B.x + cb * x + sb * z, y + .125 - r * .022, B.z - sb * x + cb * z]; };
  R.mainsScene = mains(() => { const p = pied(); ci.pose(p[0], p[1], p[2], q.a, .42, -.52); const e = ci.m.matrixWorld.elements, h = [p[0] + e[4] * HT, p[1] + e[5] * HT, p[2] + e[6] * HT]; return { d: brandit(mt, q, h, u), g: { g: [p[0] + e[4] * .17, p[1] + e[5] * .17, p[2] + e[6] * .17], ax: [e[4], e[5], e[6]], dn: [c * .8, -.1, -s * .8] } }; });
  try {
    for (; ;) {
      if (!T.engage(j)) return; if (B.k >= n || !L.includes(B.b?.type)) etat(R, B, L, 0);
      while (B.k < n) {
        const k = B.k, x0 = x, x1 = X[k]; let dit = 0;
        await R.anime(D, v => {
          x = lerp(x0, x1, clamp(v * 3)); u = elan(v); r = v < .5 ? 0 : max(0, 1 - (v - .5) * 5);
          if (v >= .5 && !dit) { dit = 1; const p = pied(), w = [s * .9 + hasard(.5), .9, c * .9 + hasard(.5)]; R.J.son('ciseau'); M.shake = .035; R.eclats('pierre', p[0], p[1] + .01, p[2], { n: 7, v: w, e: .9, t: .013, sol: q.g }); M.fx.puff(p[0], p[1] + .03, p[2], .24, PIERRE, [w[0] * .3, .4, w[2] * .3], .7); if (k + 1 < n) etat(R, B, L, k + 1); }
        }, false);
        if (k + 1 < n) yield 0; else break;
      }
      // finie : elle glisse d'elle-même au tas, et une autre prend sa place
      T.depuis = [[B.x, y, B.z, ab]]; R.J.son('fini'); neuf(R, B, L, y, .9); yield 1; await R.attend(.10);
    }
  } finally { R.mainsScene = null; R.jette(mt); R.jette(ci); m.defige(); }
}
/** Sculpte un claveau : la même pierre que les autres, avec des feuilles qui sortent une à une. */
export const sculpter = (R, T, j) => tailler(R, T, j, { fini: 'claveau', D: .42 });

/** Équarrit un tronc à la hachette, d'un bout à l'autre, en marchant le long. */
export async function* equarrir(R, T, j) {
  const M = R.M, m = R.Ma, B = T.B, L = ETATS.solive, n = L.length, y = B.y + .15, a0 = atan2(m.x - B.x, m.z - B.z), cote = abs(ecart(B.a, a0)) > PI / 2 ? -1 : 1, a = B.a + (cote < 0 ? PI : 0), cb = cos(B.a), sb = sin(B.a), at = k => { const x = auTronc(k) + .24, z = .10 * cote; return [B.x + cb * x + sb * z, y + .12, B.z - sb * x + cb * z]; }, ou = k => { const x = (auTronc(k) + .24) * .82; return [B.x + cb * x, y + .02, B.z - sb * x]; };
  const h = R.chose('hachette'); let q = await campe(R, ...ou(B.k || 0), 1.0, { a, h: 1.56 }), u = .42, P = at(B.k || 0); const gauche = () => ({ g: [P[0] - cos(a) * .34 + sin(a) * .10, y + .10, P[2] + sin(a) * .34 + cos(a) * .10], ax: [cos(a), 0, -sin(a)], dn: [0, -1, 0], ouv: 1 });
  R.mainsScene = mains(() => ({ d: brandit(h, q, P, u), g: gauche() }));
  try {
    for (; ;) {
      if (!T.engage(j)) return; if (B.k >= n || !L.includes(B.b?.type)) etat(R, B, L, 0);
      while (B.k < n) {
        const k = B.k, P0 = P, P1 = at(k); let dit = 0; if (k || hypot(P1[0] - P0[0], P1[2] - P0[2]) > .1) q = await campe(R, ...ou(k), 1.0, { a, h: 1.56 });
        await R.anime(.44, v => {
          const e = clamp(v * 2.4); P = P0.map((p, i) => lerp(p, P1[i], e)); u = elan(v);
          if (v >= .5 && !dit) { dit = 1; R.J.son('bois'); M.shake = .05; R.eclats('bois', P[0], P[1] - .03, P[2], { n: 8, v: [sin(a) * 1.1, 1.0, cos(a) * 1.1], e: 1.0, t: .030, sol: q.g, dure: 12 }); M.fx.puff(P[0], P[1] - .05, P[2], .20, BOIS, [sin(a) * .4, .4, cos(a) * .4], .6); if (k + 1 < n) etat(R, B, L, k + 1); }
        }, false); if (k + 1 < n) yield 0; else break;
      }
      T.depuis = [[B.x, y, B.z, B.a]]; R.J.son('fini'); neuf(R, B, L, y, 0); yield 1; await R.attend(.14);
    }
  } finally { R.mainsScene = null; R.jette(h); m.defige(); }
}

// ── À l'auge ─────────────────────────────────────────────────────────────────
const HOUER = { d: { g: [0, .74, 0], ax: [0, 1, 0] }, g: { g: [0, 1.12, 0], ax: [0, 1, 0] } };
/** Gâche le mortier : un va-et-vient du rabot par coup ; au bout de trois, un seau est plein. */
export async function* gacher(R, T, j) {
  const M = R.M, m = R.Ma, A = T.A, pate = T.pate, gr = T.E[j].gr || 1, q = await campe(R, A.x - sin(A.a) * .30, A.y + .24, A.z - cos(A.a) * .30, 1.62, { a: A.a, h: 1.60 }), h = R.chose('houe'), c = cos(q.a), s = sin(q.a); let u = 1, l = .3;
  R.mainsScene = mains(() => { const lz = lerp(-.24, .20, u); h.pose(A.x + s * lz, A.y + .16 + l * .16, A.z + c * lz, q.a + .44, .92 + .14 * (1 - u)); return prises(h, HOUER); });
  try {
    for (; ;) {
      if (!T.engage(j)) return; const k = T.mel || 0; if (!k) { pate.mele(.28, 0, .95); R.anime(.22, v => pate.haut(.3 + .6 * v)).catch(() => { }); R.J.son('sable'); M.fx.puff(A.x, A.y + .3, A.z, .5, [.78, .72, .60], [0, .2, 0], .9); } let dit = 0;
      await R.anime(.52, v => {
        u = fil(v, [[0, 1], [.38, 0], [.92, 1], [1, 1]]); l = fil(v, [[0, .3], [.08, .9], [.36, .9], [.46, 0], [.90, 0], [1, .3]]); pate.mele(.28, (k + v) / gr, .95 - .35 * (k + v) / gr);
        if (v > .46 && !dit) { dit = 1; R.J.son('gachis'); R.eclats('mortier', A.x - s * .05, A.y + .28, A.z - c * .05, { n: 4, v: [s * .7, .9, c * .7], e: .5, t: .010, sol: A.y + .22, dure: 1 }); }
      }, false);
      if ((T.mel = (k + 1) % gr) === 0) { T.depuis = [[A.x, A.y + .3, A.z, 0]]; R.J.son('pose'); R.anime(.2, v => pate.haut(.9 - .72 * v)).catch(() => { }); } yield 1;
    }
  } finally { R.mainsScene = null; R.jette(h); m.defige(); }
}
/** Verse un seau de mortier du bord, sans s'arrêter de regarder : on penche, la pâte tombe d'un paquet. sol : où elle arrive. */
export async function verser(R, o, P, { sol = P[1] } = {}) {
  const M = R.M, m = R.Ma, E = o.m.matrixWorld.elements, p0 = [E[12], E[13], E[14]], pas = recule(m, P[0], P[2], .75, 1.35), v = R.chose('seau').montre(false); R.lache(); voit(m, P[0], P[1] + .1, P[2], .4); let b = 0, k = 0, ob = o, nb = 0; const fl = litM(R, [.46, .36], .085, 0).pose(P[0], sol, P[2], m.a).haut(0), cap = () => atan2(m.x - P[0], m.z - P[2]), T = { ouv: 1, d: { g: [.158, .13, 0], ax: [0, .2, 1], dn: [-1, .1, 0] }, g: { g: [-.158, .13, 0], ax: [0, .2, 1], dn: [1, .1, 0] } };
  R.mainsScene = mains(() => { const a = cap(), X = [m.x - sin(a) * .62, m.y + .86, m.z - cos(a) * .62]; ob.oriente(lerp(p0[0], X[0], k), lerp(p0[1], X[1], k), lerp(p0[2], X[2], k), quat(-b * 2.0, a, 0)); return prises(ob, T); }); m.libreA = false; m.v = [0, 0];
  try {
    await R.anime(.40, u => {
      pas(min(1, u * 1.6)); k = min(1, u * 2.6); b = fil(u, [[0, 0], [.18, 0], [.62, 1], [1, .8]]); if (u > .34) { if (!nb) R.J.son('gachis'); const a = cap(), e = ob.m.matrixWorld.elements, L = [e[12] + e[4] * .26, e[13] + e[5] * .26, e[14] + e[6] * .26]; for (const q = clamp((u - .34) / .42) * 26; nb < q; nb++) R.eclats('mortier', L[0] + hasard(.12), L[1] + hasard(.06), L[2] + hasard(.12), { n: 1, v: [-sin(a) * .9, -.8, -cos(a) * .9], e: .35, t: .042, sol, dure: 2 }); }
      if (u > .62 && ob === o) { o.montre(false); v.montre(true); ob = v; }
      if (u > .46) fl.haut(clamp((u - .46) / .5), .45 + .55 * clamp((u - .46) / .54));
    }, false); M.fx.puff(P[0], sol + .2, P[2], .55, MORTIER, [0, .2, 0], .9); R.attend(3).then(() => R.anime(1.2, k => fl.haut(1 - k))).then(() => R.jette(fl)).catch(() => { }); /* la flaque s'enfonce entre les cailloux */
  } finally { R.mainsScene = null; m.libreA = true; R.jette(v); }
}

// ── Au bord de la fosse ──────────────────────────────────────────────────────
/** Jette les pierres dans la fosse, l'une après l'autre : on se penche vers le tas, on lance. */
export async function* jeter(R, T, j) {
  const M = R.M, m = R.Ma, V = T.D.jet(T), q = await campe(R, V.vise[0], V.vise[1], V.vise[2], V.d, { a: V.a, sol: V.g }), c = cos(q.a), s = sin(q.a), cote = V.cote, W = (x, y, z) => [q.x + c * x + s * z, q.g + y, q.z - s * x + c * z]; let o = null, k = 0, l = 0; const jetees = T.jetees ||= [];
  R.mainsScene = mains(() => { const y = lerp(.70, 1.20, k), P = W(lerp(cote * .78, 0, k), y - .06 * l, lerp(.30, -.50 - .28 * l, k)); if (o && !l) o.pose(P[0], P[1], P[2], q.a + (1 - k) * .6, -.25 * k); const w = .24 + l * .10, h = e => ({ g: [P[0] + c * w * e, P[1] - .05 + l * .12, P[2] - s * w * e], ax: [-s, 0, -c], dn: [-c * e, .1, s * e], ouv: 1 }); return { d: h(1), g: h(-1) }; });
  try {
    for (; ;) {
      if (!T.engage(j)) return; o = R.chose('bloc'); k = 0; l = 0; let parti = 0; const b = o, B = V.tombe(); V.prend();
      await R.anime(.60, v => {
        k = fil(v, [[0, 0], [.10, 0], [.56, 1], [1, 1]]); if (v > .60 && !parti) { parti = 1; const A = [b.x, b.y, b.z], a = b.a, t = max(.26, Math.sqrt(2 * max(.1, A[1] - B[1]) / 9.8)); o = null; R.anime(t, w => { if (!b.mort) b.pose(lerp(A[0], B[0], w), lerp(A[1], B[1], w * w) + .10 * sin(min(1, w * 1.4) * PI), lerp(A[2], B[2], w), a + w * B[3], -.25 - w * B[4]); }, false).then(() => { if (b.mort) return; b.pose(B[0], B[1], B[2], a + B[3], 0, hasard(.2)); R.J.son('chute'); M.shake = .10; M.fx.puff(B[0], B[1] + .1, B[2], .6, [.60, .55, .45], [0, .3, 0], 1.3); R.eclats('mortier', B[0], B[1], B[2], { n: 6, v: [0, 1.3, 0], e: .9, t: .020, sol: B[1] - .10, dure: 3 }); }).catch(() => { }); }
        l = v < .56 ? 0 : max(.01, sin(clamp((v - .56) / .44) * PI));
      }, false); jetees.push(b); while (jetees.length > 7) R.jette(jetees.shift()); yield 1;
    }
  } finally { R.mainsScene = null; if (o) R.jette(o); m.defige(); }
}

// ── Là-haut ──────────────────────────────────────────────────────────────────
const TR = { d: { g: [0, .005, .075], ax: [0, 0, -1], dn: [-.55, -.75, -.2] } }, deux = (l, y = -.03, z = .02) => ({ ouv: 1, d: { g: [l, y, z], ax: [0, 0, 1], dn: [-1, .1, 0] }, g: { g: [-l, y, z], ax: [0, 0, 1], dn: [1, .1, 0] } });
/** Un lit de mortier frais, prêt à recevoir une pierre. */
const litM = (R, w, h = .045, carre = 1) => R.suit(new Tas(R.M, { rx: w[0], rz: w[1], h, a: [.44, .34, .21], b: [.84, .81, .74], carre, part: .42, mele: .92, seed: 4 }));

/** Pose des pierres l'une à côté de l'autre, puis un rang par-dessus : la truelle étale, la pierre vient, un coup de maillet. Tout d'un même élan.
 *  q : l'endroit ({ f, oeil, rang }) ; place(i) → { x, y, rz } : la place de la i-ième pierre, si ce n'est pas le long d'un mur droit ; L : où l'on garde ce qu'on a posé. */
export async function* maconner(R, T, j, q, { type = 'bloc', ht = .13, w = [.25, .17], pas = .475, place = null, max: nm = 5, L = [], t = .3 } = {}) {
  const M = R.M, m = R.Ma, F = q.f, a = atan2(q.oeil[0] - F.x, q.oeil[2] - F.z), c = cos(a), s = sin(a), rg = q.rang?.length ? q.rang : [0], S = []; if (place) for (let i = 0; i < nm; i++) { const p = place(i); if (p) S.push(p); } else { for (const x of rg) S.push({ x, y: 0 }); for (let i = 0; i < rg.length - 1; i++) S.push({ x: (rg[i] + rg[i + 1]) / 2, y: ht * 2 + .018 }); if (rg.length === 1) S.push({ x: 0, y: ht * 2 + .018 }); S.length = min(S.length, nm); }
  const sg = cos(a - q.a) < 0 ? -1 : 1, W = (x, y, z) => [F.x + c * x + s * z, F.y + y, F.z - s * x + c * z], va = (p, d = .30) => { const e = clamp(p.x, -1.4, 1.4) * .85; m.poste([q.oeil[0] + c * e, q.oeil[1] + (p.y || 0) * .7, q.oeil[2] - s * e], W(p.x, (p.y || 0) + .06, 0), d); }; va({ ...S[0], x: S[0].x * sg }, t); if (t > .05) await R.attend(t * .8);
  const tr = R.chose('truelle'), mt = R.chose('maillet').montre(false); let b = null, u = 1, v = 0, k1 = 0, e = .42, ph = 0, P = S[0], y1 = 0;
  R.mainsScene = mains(() => {
    if (ph === 0) { const p = W(P.x + u * w[0] * .8, (P.y || 0) + .055 + .13 * (1 - v), .14 + .05 * (1 - v)); tr.pose(p[0], p[1], p[2], a - u * .5, -.22 * (1 - v), -u * .18); return prises(tr, TR); }
    if (ph === 1) { const A = W(P.x + .30, (P.y || 0) - .42, .62), B = W(P.x, (P.y || 0) + .05 + ht, 0); b.pose(lerp(A[0], B[0], k1), lerp(A[1], B[1], k1) + .20 * sin(k1 * PI), lerp(A[2], B[2], k1), a + .3 * (1 - k1), 0, (P.rz || 0) * k1); return prises(b, deux(w[0] - .01)); }
    return { d: brandit(mt, { a }, W(P.x + .02, y1 + ht, .02), e) };
  });
  try {
    for (let i = 0; i < S.length; i++) {
      if (!T.engage(j)) return; P = { ...S[i], x: S[i].x * sg }; const li = litM(R, w); li.pose(...W(P.x, P.y || 0, 0), a).haut(0); L.push(li); if (i) va(P); ph = 0; u = 1; v = 0; k1 = 0; e = .42; tr.montre(true); let dit = 0;
      await R.anime(1.08, g => {
        const une = (n, at, f) => { if (dit < n && g >= at) { dit = n; f(); } };
        if (g < .34) { v = fil(g, [[0, 0], [.07, 1], [.28, 1], [.34, 0]]); u = fil(g, [[0, 1], [.06, 1], [.29, -1], [.34, -1]]); const h = clamp((g - .06) / .23); li.haut(h ? .35 + .65 * h : 0, .5 + .5 * h); }
        une(1, .06, () => R.J.son('truelle')); une(2, .34, () => { tr.montre(false); b = R.chose(type); L.push(b); ph = 1; });
        if (ph === 1) k1 = fil(g, [[.34, 0], [.68, 1]]); une(3, .68, () => { R.J.son('pose'); const p = W(P.x, (P.y || 0) + .06, 0); M.fx.puff(p[0], p[1], p[2], .28, MORTIER, [0, .1, 0], .6); R.eclats('mortier', ...W(P.x, (P.y || 0) + .05, w[1]), { n: 4, v: [s * .5, .3, c * .5], e: .4, t: .012, sol: F.y - .02, dure: 2 }); }); une(4, .72, () => { ph = 2; mt.montre(true); });
        if (ph === 2) { e = elan(clamp((g - .72) / .28), .55); y1 = (P.y || 0) + .05 + ht - (g > .874 ? .03 : 0); b.pose(...W(P.x, y1, 0), a, 0, P.rz || 0); li.haut(g > .874 ? .55 : 1, g > .874 ? 1.04 : 1); } une(5, .874, () => { R.J.son('maillet'); M.shake = .03; });
      }, false); mt.montre(false); yield 1;
    }
  } finally { R.mainsScene = null; R.jette(tr); R.jette(mt); }
}
/** Là-haut : deux pièces de bois se croisent, on y met la cheville, puis on la chasse en trois coups. */
export async function* cheviller(R, T, j, q, { t = .3, L = [] } = {}) {
  const m = R.Ma, F = q.f, a = atan2(q.oeil[0] - F.x, q.oeil[2] - F.z), c = cos(a), s = sin(a), W = (x, y, z) => [F.x + c * x + s * z, F.y + y, F.z - s * x + c * z], ch = R.chose('cheville'), mt = R.chose('maillet').montre(false), P = W(.03, .11, 0); if (!T.engage(j)) return; L.push(R.chose('noeud').pose(F.x, F.y, F.z, a), ch); m.poste(q.oeil, [F.x, F.y + .12, F.z], t); let h = .26, e = .42, ph = 0;
  R.mainsScene = mains(() => { ch.pose(P[0], P[1] + h, P[2], a); return ph ? { d: brandit(mt, { a }, [P[0], P[1] + h + .36, P[2]], e) } : prises(ch, { d: { g: [0, .22, 0], ax: [0, 1, 0], dn: [-.8, 0, -.3] } }); });
  try {
    for (let i = 0; i < 3; i++) {
      const h0 = i ? -.03 - .085 * i : .26, h1 = -.03 - .085 * (i + 1); let dit = 0; if (!i) { ph = 0; await R.anime(.26, k => { h = lerp(.26, -.03, k); }); R.J.son('pose'); mt.montre(true); ph = 1; }
      await R.anime(.38, v => { e = elan(v); if (v >= .5 && !dit) { dit = 1; R.J.son('bois'); R.M.shake = .05; } if (v >= .46) h = lerp(i ? h0 : -.03, h1, clamp((v - .46) * 9)); }, false); yield i < 2 ? 0 : 1;
    }
  } finally { R.mainsScene = null; R.jette(mt); }
}
/** Couvre de plomb : une feuille, deux clous, la suivante. */
export async function* plomber(R, T, j, q, { t = .3, L = [] } = {}) {
  const m = R.Ma, F = q.f, a = atan2(q.oeil[0] - F.x, q.oeil[2] - F.z), c = cos(a), s = sin(a), rx = .30, W = (x, z, h = 0) => [F.x + c * x + s * z * cos(rx) + s * h * sin(rx), F.y - z * sin(rx) + h * cos(rx), F.z - s * x + c * z * cos(rx) + c * h * sin(rx)], mt = R.chose('marteau').montre(false); m.poste(q.oeil, [F.x, F.y + .02, F.z], t); L.push(R.chose('voliges').pose(...W(.9, 0, -.02), a, rx), R.chose('feuilleP').pose(...W(-.94, 0), a, rx)); let f = null, k = 0, ph = 0, e = .42, P = W(0, 0), X = 0;
  R.mainsScene = mains(() => { if (ph) return { d: brandit(mt, { a }, P, e) }; if (!f) return {}; const A = W(X + .2, .9, -.35), B = W(X, 0, .004); f.pose(lerp(A[0], B[0], k), lerp(A[1], B[1], k) + .16 * sin(k * PI), lerp(A[2], B[2], k), a + .2 * (1 - k), rx * k); return prises(f, deux(.40, .02, .10)); });
  try {
    for (let i = 0; i < 3; i++) {
      if (!T.engage(j)) return; X = i * .93; if (i) m.poste([q.oeil[0] + c * X * .9, q.oeil[1], q.oeil[2] - s * X * .9], W(X, 0, .02), .3); ph = 0; k = 0; f = R.chose('feuilleP'); L.push(f); await R.anime(.40, v => { k = v; }); R.J.son('mat'); R.M.fx.puff(...W(X, 0, .03), .4, [.6, .6, .6], [0, .1, 0], .5); yield 0;
      for (const u of [-.26, .26]) { const p = W(X + u, -.20, .012), cl = R.chose('clouP').pose(p[0], p[1] + .02, p[2], a, rx); L.push(cl); P = [p[0], p[1] + .08, p[2]]; ph = 1; mt.montre(true); let dit = 0; await R.anime(.34, v => { e = elan(v); if (v >= .5 && !dit) { dit = 1; R.J.son('clair'); cl.pose(p[0], p[1] - .045, p[2], a, rx); } }, false); yield u < 0 ? 0 : 1; }
      mt.montre(false);
    }
  } finally { R.mainsScene = null; R.jette(mt); }
}
/** Sous la grande voûte, sur le cintre : le dos de l'arc, et la place de chaque voussoir. */
const dos = x => -.02 + .10 * x - .05 * x * x, siege = i => { const x = .415 * i, s = .10 - .10 * x, l = hypot(1, s); return i < 4 ? { x: x - s / l * .13, y: dos(x) + .012 + .13 / l - .18 + .0, rz: Math.atan(s) } : null; };
const surArc = type => async function* (R, T, j, q, o = {}) { const a = atan2(q.oeil[0] - q.f.x, q.oeil[2] - q.f.z); (o.L ||= []).push(R.chose(q.bas ? 'arceauB' : 'arceau').pose(q.f.x, q.f.y, q.f.z, a)); yield* maconner(R, T, j, { ...q, a }, { ...o, type, w: [.19, .13], place: siege, max: 4 }); };
export const voussoyer = surArc('voussoir'), claveler = surArc('claveau');

/** Dalle le sol, à genoux : le mortier, la dalle, un coup de maillet. */
export async function* daller(R, T, j) {
  const M = R.M, m = R.Ma, a = -PI / 2, c = cos(a), s = sin(a), tr = R.chose('truelle'), mt = R.chose('maillet').montre(false); let P = T.D.ici(T.D.libre(T)), u = 1, v = 0, k1 = 0, e = .42, ph = 0, d = null, li = null, cote = 1, y = 0, i = -1; const vue = () => campe(R, P[0], P[1] + .04, P[2], .88, { a, h: 1.16 }), W = (x, h, z) => [P[0] + c * x + s * z, P[1] + h, P[2] - s * x + c * z]; await vue();
  R.mainsScene = mains(() => {
    if (ph === 0) { const p = W(u * .22, .055 + .13 * (1 - v), .16 + .05 * (1 - v)); tr.pose(p[0], p[1], p[2], a - u * .5, -.22 * (1 - v), -u * .18); return prises(tr, TR); }
    if (ph === 1) { const A = W(cote * .75, .12, .52), B = W(0, .075, 0); d.pose(lerp(A[0], B[0], k1), lerp(A[1], B[1], k1) + .16 * sin(k1 * PI), lerp(A[2], B[2], k1), a + .5 * (1 - k1)); return prises(d, deux(.30, 0, .04)); }
    return { d: brandit(mt, { a }, W(.10, y + .04, .06), e) };
  });
  try {
    for (; ;) {
      if (!T.engage(j)) return; i = T.D.prend(T); T.D.pile(R, T); P = T.D.ici(i); cote = T.stock && (T.stock.x - P[0]) * c - (T.stock.z - P[2]) * s < 0 ? -1 : 1; vue(); li = litM(R, [.27, .27], .04).pose(P[0], P[1], P[2], a).haut(0); ph = 0; u = 1; v = 0; k1 = 0; e = .42; tr.montre(true); let dit = 0;
      await R.anime(1.05, g => {
        const une = (n, at, f) => { if (dit < n && g >= at) { dit = n; f(); } };
        if (g < .34) { v = fil(g, [[0, 0], [.07, 1], [.28, 1], [.34, 0]]); u = fil(g, [[0, 1], [.06, 1], [.29, -1], [.34, -1]]); const h = clamp((g - .06) / .23); li.haut(h ? .35 + .65 * h : 0, .5 + .5 * h); }
        une(1, .06, () => R.J.son('truelle')); une(2, .34, () => { tr.montre(false); d = R.chose('dalle'); ph = 1; }); if (ph === 1) k1 = fil(g, [[.34, 0], [.68, 1]]); une(3, .68, () => { R.J.son('pose'); M.fx.puff(P[0], P[1] + .05, P[2], .34, MORTIER, [0, .1, 0], .6); }); une(4, .72, () => { ph = 2; mt.montre(true); });
        if (ph === 2) { e = elan(clamp((g - .72) / .28), .55); y = g > .874 ? .035 : .075; d.pose(P[0], P[1] + y, P[2], a); } une(5, .874, () => { R.J.son('maillet'); M.shake = .03; });
      }, false); mt.montre(false); R.jette(d); R.jette(li); d = li = null; T.D.dalle(R, i); i = -1; yield 1;
    }
  } finally { R.mainsScene = null; if (i >= 0) T.pris.delete(i); for (const o of [tr, mt, d, li]) if (o) R.jette(o); m.defige(); }
}
