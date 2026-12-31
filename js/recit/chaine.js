import { OEIL } from './marche.js';
import { LIFT } from '../world/works.js';
import { coule, gacher, jeter, maconner, tailler, verser } from './metiers.js';
import { Lits, LOTS, PAR, PIED } from './lits.js';
import { HAUT_PLATEAU } from './charges.js';
import { Rampe, Tas } from './objets.js';
import { brassee, tactile } from './gestes.js';
import { GrandeRoue, SOL_ROUE } from './engins.js';
import { GND } from '../world/terrain.js';
import { PART, hold } from '../world/people.js';
import { clamp, lerp } from '../core/util.js';
const { PI, sin, cos, abs, min, max, hypot, floor, atan2 } = Math;

// Ce que les ouvrages à faire de ses mains ont en commun : trouver où le mur en est, lever une charge, monter la poser.

/** Le bord, du côté du midi, de la tranchée qui passe en x au plus près de z0. */
export function tranchee(M, x, z0) { const t = M.tr; let b = z0, bd = 1e9; for (let z = 1; z < 23; z += .25) if (t.dist(x, z) < -.45) { const e = abs(z - z0); if (e < bd) { bd = e; b = z; } } let e = b; for (let z = b; z < 26; z += .25) if (t.dist(x, z) < 0) e = z; return e; }

/** Le mur qui monte : l'endroit où l'on pose en ce moment, au plus près de ref. On ne retient que les murs qui ont un échafaudage :
 *  c'est de là qu'on travaille. On y cherche un lit de pierres plat, au bord, que rien ne cache. haut : étage à partir duquel on préfère
 *  aller ailleurs. Rend { it, f: dessus de l'assise, oeil, k: étage, a }. */
export function assise(R, id, ref, { filtre, col, haut = 99, creux = 2.7 } = {}) {
  const M = R.M, C = [], voit = (it, f) => { if (filtre && !filtre(it)) return; const L = M.W.byItem.get(it); if (!f || !L?.length) return; for (const q of L) { if (col && !col(q)) continue; const nx = sin(q.a), nz = cos(q.a), tx = nz, tz = -nx, l = q.L * .44, u = clamp((f.x - q.x) * tx + (f.z - q.z) * tz, -l, l); C.push({ s: hypot(q.x + tx * u - ref[0], q.z + tz * u - ref[1]) + (q.sus ? 6 : 0) + (floor((f.y - q.y0) / LIFT) > haut ? 60 : 0), it, q, f, u, l, nx, nz, tx, tz, creux }); } };
  for (const it of M.B.active(id)) voit(it, M.B.front(it));
  // plus de mur en train de monter (on voûte, on couvre) : on arase un mur qui vient de finir
  if (!C.length) for (const it of M.B.by[id] || []) if (it.prog >= 1 && it.p.mat !== 'glass') { const f = M.B.front(it); if (f) f.y = it.p.y + it.part.geo.boundingBox.max.y - .1; voit(it, f); }
  C.sort((a, b) => a.s - b.s); let b = null; for (const c of C.slice(0, 3)) { const e = lit(M, c); if (e && (!b || e.s + c.s < b.s)) b = { ...c, ...e, s: e.s + c.s }; if (b && b.s - b.c0 < 1.2) break; }
  if (!b) return null; const { q, nx, nz } = b, x = q.x + b.tx * b.uu + nx * b.d, z = q.z + b.tz * b.uu + nz * b.d, k = max(0, floor((b.y - q.y0 + .15) / LIFT));
  return { it: b.it, f: { x, y: b.y, z }, front: b.f, q, k, rang: b.rang, a: q.a, oeil: [x + nx * .96, max(q.y0 + k * LIFT + 1.05, b.y + .74), z + nz * .96], s: b.s - b.c0 };
}
/** Relève le dessus des murs devant un échafaudage, case par case, et y choisit un lit de pierres : { uu, d, y, s }. */
const PAS = .12, LONG = .475;
function lit(M, c) {
  const { q, tx, tz, nx, nz, l, u: u0, f } = c, D0 = -c.creux, ND = Math.ceil((c.creux + 1.38) / PAS), nu = Math.ceil(2 * l / PAS) + 1, H = new Float32Array(nu * ND).fill(-99), G = new Float32Array(nu * ND).fill(-99);
  // G : ce qui se dresse (les faces droites, sans dessus : le joint d'une pierre qui attend sa voisine)
  const dresse = (u0, v0, y0, u1, v1, y1) => { const n = Math.ceil(hypot(u1 - u0, v1 - v0)) || 1; for (let i = 0; i <= n; i++) { const t = i / n, u = Math.round(u0 + (u1 - u0) * t), v = Math.round(v0 + (v1 - v0) * t); if (u < 0 || v < 0 || u >= nu || v >= ND) continue; const y = y0 + (y1 - y0) * t, h = v * nu + u; if (y > G[h]) G[h] = y; } };
  for (const id in M.B.by) { if (!(M.vp[id] > 0)) continue; for (const it of M.B.by[id]) {
    if (!(it.prog > 0)) continue; const p = it.p, g = it.part.geo, bb = g.boundingBox; if (p.mat === 'glass' || !bb || p.y + bb.max.y < f.y - 1.4 || p.y + bb.min.y > f.y + 3) continue; const co = cos(p.ang), si = sin(p.ang), R = hypot(max(-bb.min.x, bb.max.x), max(-bb.min.z, bb.max.z)); if (hypot(p.x - q.x, p.z - q.z) > R + l + c.creux) continue;
    // repère de l'échafaudage : a le long du mur, b vers le dehors
    const ax = tx * co - tz * si, az = tx * si + tz * co, bx = nx * co - nz * si, bz = nx * si + nz * co, a0 = (p.x - q.x) * tx + (p.z - q.z) * tz + l, b0 = (p.x - q.x) * nx + (p.z - q.z) * nz - D0, A = g.attributes, P = A.position.array, O = A.aOrder?.array, I = g.index.array, fin = it.prog >= 1 ? 1e9 : it.prog * 65535, n = min(I.length, g.drawRange.count), y0 = f.y - 1.4 - p.y;
    for (let i = 0; i < n; i += 3) {
      const i0 = I[i], i1 = I[i + 1], i2 = I[i + 2]; if (O && O[i0] > fin) continue; const ya = P[i0 * 3 + 1], yb = P[i1 * 3 + 1], yc = P[i2 * 3 + 1]; if (ya < y0 && yb < y0 && yc < y0) continue;
      const xa = P[i0 * 3], za = P[i0 * 3 + 2], xb = P[i1 * 3], zb = P[i1 * 3 + 2], xc = P[i2 * 3], zc = P[i2 * 3 + 2], ua = (xa * ax + za * az + a0) / PAS, va = (xa * bx + za * bz + b0) / PAS, ub = (xb * ax + zb * az + a0) / PAS, vb = (xb * bx + zb * bz + b0) / PAS, uc = (xc * ax + zc * az + a0) / PAS, vc = (xc * bx + zc * bz + b0) / PAS, e = (ub - ua) * (vc - va) - (uc - ua) * (vb - va); if (abs(e) < 1.5) { dresse(ua, va, p.y + ya, ub, vb, p.y + yb); dresse(ub, vb, p.y + yb, uc, vc, p.y + yc); dresse(uc, vc, p.y + yc, ua, va, p.y + ya); if (abs(e) < .02) continue; }
      const U0 = max(0, Math.ceil(min(ua, ub, uc))), U1 = min(nu - 1, floor(max(ua, ub, uc))), V0 = max(0, Math.ceil(min(va, vb, vc))), V1 = min(ND - 1, floor(max(va, vb, vc)));
      for (let u = U0; u <= U1; u++) for (let v = V0; v <= V1; v++) { const w1 = ((u - ua) * (vc - va) - (uc - ua) * (v - va)) / e, w2 = ((ub - ua) * (v - va) - (u - ua) * (vb - va)) / e; if (w1 < -.01 || w2 < -.01 || w1 + w2 > 1.01) continue; const y = p.y + ya + (yb - ya) * w1 + (yc - ya) * w2, h = v * nu + u; if (y > H[h]) H[h] = y; }
    }
  } }
  let b = null; for (let v = 1; v < ND - 9; v++) for (let u = 3; u < nu - 3; u++) {
    const y = H[v * nu + u]; if (y < f.y - 1.4) continue; const uu = u * PAS - l; let s = abs(uu - u0) * .10 + abs(y - f.y) * 1.2 - v * PAS * .30; if (b && s > b.s) continue;
    for (let j = -1; j <= 1; j++) for (let i = -2; i <= 2; i++) { const e = abs(H[(v + j) * nu + u + i] - y); if (e > .05) s += min(e, .5) * 2.2; } if (b && s > b.s) continue;
    for (let j = -1; j <= 10 && v + j < ND; j++) for (let i = -3; i <= 3; i++) { const h = (v + j) * nu + u + i, e = max(j < 2 ? -99 : H[h], G[h]) - y - (j > 5 ? .35 : .08); if (e > 0) s += .4 + min(e, .6) * 2; }
    if (!b || s < b.s) b = { s, uu, d: v * PAS + D0, y, u, v };
  }
  if (b) {
    // de chaque côté, jusqu'où l'on peut poser d'autres pierres sur le même lit
    b.c0 = c.s; const libre = u => { for (let j = -1; j <= 6; j++) for (let i = -2; i <= 2; i++) { const U = u + i, V = b.v + j; if (U < 0 || U >= nu || V >= ND) return false; const h = V * nu + U; if (j < 2 ? abs(H[h] - b.y) > .07 || G[h] > b.y + .10 : max(H[h], G[h]) > b.y + (j > 4 ? .35 : .10)) return false; } return true; }; b.rang = [0];
    for (const e of [1, -1]) for (let i = 1; i < 3 && b.rang.length < 3 && libre(b.u + Math.round(e * i * LONG / PAS)); i++) b.rang.push(e * i * LONG); b.rang.sort((a, c) => a - c);
  } return b;
}
/** Là où il n'y a pas d'échafaudage, toit ou voûte : on travaille à côté de la pièce qui monte, du côté dir. */
export function acote(R, id, ref, { filtre, dir = [0, 1], monte = .85, recul = .95, decale } = {}) { const B = R.M.B; let b = null, bs = 1e9; for (const it of B.active(id)) { if (filtre && !filtre(it)) continue; const f = B.front(it), s = f ? hypot(f.x - ref[0], f.z - ref[1]) : 1e9; if (s < bs) { bs = s; const v = decale?.(it); if (v) { f.x += v[0]; f.y += v[1]; f.z += v[2]; } b = { it, f: { ...f }, front: f, q: null, k: 9, a: Math.atan2(...dir), oeil: [f.x + dir[0] * recul, f.y + monte, f.z + dir[1] * recul] }; } } return b; }
/** Sous le toit, au bord de la grande voûte : une suite de places libres, d'un côté puis de l'autre. nb : combien de pierres à chacune. */
export function surCintre(R, id, ref, { places, nb = 1, bas = 0 }) { const T = R.travail || R.tv, [x, y, z, dx, dz] = places[floor((T?.n || 0) / nb) % places.length]; return { it: null, bas, f: { x, y, z }, front: { x, y, z }, q: null, k: 9, a: Math.atan2(dx, dz), oeil: [x + dx * .98, y + .92, z + dz * .98] }; }
/** Un tréteau, et la pierre brute qui attend dessus. */
export function banc(R, x, z, a, tronc) { const g = R.M.C.ground(x, z), c = cos(a), s = sin(a), o = (tronc ? [-.72, .72] : [0]).map(u => R.chose('treteau').pose(x + c * u, g, z - s * u, a + (tronc ? PI / 2 : 0))), b = R.chose(tronc ? 'bille' : 'brut').pose(x, g + (tronc ? .585 : .565), z, a); return { x, y: g + .435, z, a, o, b }; }

/** Monte poser ce que la corde a levé : on grimpe une fois, on pose tant qu'il y a de quoi, on change de place d'un battement de paupières,
 *  et l'on redescend quand on s'en va. Au ras du sol, on pose sans monter. */
export const enHaut = (geste = maconner, o = {}) => async function* (R, T, j) {
  const m = R.Ma, x0 = m.x, z0 = m.z, a0 = m.a, p0 = m.p; let L = [], haut = false, q = null, G = null; const ote = () => { for (const c of L) R.jette(c); L = []; }; T.gel(true);
  try {
    for (; ;) {
      if (!T.peut(j)) { if (!q) return; yield 0; if (!T.peut(j)) return; }
      const deja = q, va = () => { ote(); if (deja) { T.gel(false); T.gel(true); } q = T.D.mur(T, 1); if (q) { haut ||= q.k > 0 || !!o.haut; m.poste(q.oeil, [q.f.x, q.f.y + .06, q.f.z], .01); m.fixe.vu = 0; m.fixe.main = 0; } };
      const u = deja || T.D.mur(T, 1); if (!u) return; if (deja || u.k > 0 || o.haut) { if (!deja) R.J.son('pasBois'); await R.cligne(va); } else q = u; if (!q) return;
      G = geste(R, T, j, q, { ...o, L, t: haut || deja ? .01 : .3 }); for (; ;) { const r = await G.next(); if (r.done) break; yield r.value; } G = null;
    }
  } finally { if (G) await G.return(); if (haut) await R.cligne(() => { ote(); m.defige(x0, z0); m.a = a0; m.p = p0; T.gel(false); }); else { ote(); m.defige(x0, z0); T.gel(false); } }
};

// ── Lever ────────────────────────────────────────────────────────────────────
/** Ce qui monte sur le plateau, par trois. Le reste (poutre, panneau) pend à la louve, seul. */
const PLATEAU = { bloc: 'bloc', voussoir: 'voussoir', claveau: 'claveau', feuilleP: 'feuilleP', mixte: 'mixte' }, LONGE = .52;
/** La potence debout sur la tête d'un contrefort (elle est à 15,35 m), sa corde devant. x : l'axe du contrefort. */
export const CULEE = x => [x, 16.3, 0, 18.5];
/** La poulie au bout de sa potence, en haut de l'échafaudage, et le sol en dessous. */
export function poulie(T, q) { const M = T.R.M, P = typeof T.D.P === 'function' ? T.D.P(T, q) : T.D.P; if (P) { const [x, z, a, y, nu] = P; return { nu, x, z, a, y, g: M.C.ground(x, z), bx: x - sin(a) * 1.86, bz: z - cos(a) * 1.86 }; } if (!q.q) { const g = M.C.ground(q.f.x, q.f.z + 2.9); /* pas d'échafaudage : le mât est planté en terre */ return { x: q.f.x, z: q.f.z + 2.9, a: 0, y: g + 2.45, g, bx: q.f.x, bz: q.f.z + 1.04 }; } const nx = sin(q.a), nz = cos(q.a), r = q.q.sus && !q.k ? -.85 : 1.05 /* en haut d'une tour, avant le premier plancher : le mât est debout sur la tête du mur */, x = q.q.x + nx * (r + 1.86), z = q.q.z + nz * (r + 1.86); return { x, z, a: q.a, mat: q.k ? 'matE' : 'mat', y: q.q.y0 + q.k * LIFT + 2.45, g: M.C.ground(x, z), bx: q.q.x + nx * r, bz: q.q.z + nz * r }; }
/** Suit le mur : la potence, sa corde, son plateau, et la roue si on en a une. La potence est liée à l'échafaudage : il monte d'abord, elle suit, et il ne redescend pas tant qu'elle y est. */
export function treuil(R, T, W) {
  const q = T.D.mur(T); if (!q || T.leve) return; const L = poulie(T, q), o = T.L; if (o && hypot(o.x - L.x, o.z - L.z) < 2.2 && abs(o.y - L.y) < 1) return; tient(R, T, q); if (q.q && !L.nu && q.q.h < q.k - .05) { if (o) return; q.q.h = q.k; R.M.W.dirty = true; /* on arrive : l'échafaudage est déjà monté */ } if (T.ech && T.ech !== T.vise) T.ech.tient = 0; T.ech = T.vise; T.L = L; T.pot ||= R.chose('potence'); T.cd ||= R.corde(.016, 12); if (PLATEAU[T.E.find(e => e.treuil).type]) T.plv ||= R.chose('plvide'); T.pot.pose(L.bx, L.y, L.bz, L.a).montre(!L.nu); { const n = L.mat || T.D.mat || 'mat'; if (T.matN !== n) { if (T.mat) R.jette(T.mat); T.mat = R.chose(n); T.matN = n; } } T.mat.pose(L.bx, L.y, L.bz, L.a).montre(!L.nu); repos(R, T);
  if (W) { const P = [L.x - sin(L.a) * .11, L.y - .15, L.z - cos(L.a) * .11]; if (!T.W) { T.W = new GrandeRoue(R, W[0], W[1], P, R.M.C.ground(W[0], W[1])); T.c1 = R.corde(.016, 12); } T.c1.tend(P, T.W.vers(P).brin(P), .3); }
}
/** Deux échafaudages comptent : celui où la potence est liée (ech), et celui où elle va (vise). */
const tient = (R, T, q) => { const c = q.q || null; T.lien ||= R.suit({ ote() { for (const e of [T.ech, T.vise]) if (e) e.tient = 0; } }); if (T.vise && T.vise !== c && T.vise !== T.ech) T.vise.tient = 0; T.vise = c; if (c) c.tient = q.k; };
/** La corde au repos ; h : le plateau vide redescend encore. */
export const repos = (R, T, h = 0) => { const L = T.L, p = T.plv; p?.pose(L.x, L.g + .06 + h, L.z, L.a).montre(true); T.cd.tend([L.x, L.y - .41, L.z], [L.x, p ? L.g + .06 + h + HAUT_PLATEAU : L.g + 1.2, L.z], 0); };
/** Une charge pendue à la corde. h : sa hauteur ; q : combien d'objets. */
function charge(R, T, type, q = 1, moi = 0) {
  const L = { ...T.L }, pl = PLATEAU[type], S = T.charges?.(moi) || null, rg = S?.length ? surPlateau(S) : [], b = T.objet(S ? 'plvide' : pl ? 'pl' + pl + q : type), lo = pl ? null : R.chose('louve'), d = b.m.geometry; if (!d.boundingBox) d.computeBoundingBox(); const y0 = pl ? .06 : -d.boundingBox.min.y, y1 = pl ? HAUT_PLATEAU : d.boundingBox.max.y; let t = 0; T.plv?.montre(false);
  const o = { L, H: max(1.2, L.y - L.g - (pl ? 1.7 : 2.2)), h: 0, k: 0, met(h, dt = 0) { t += dt; o.h = h; const y = L.g + y0 + h, a = L.a + .5 * sin(t * .5) * min(1, h * .5); b.pose(L.x, y, L.z, a); if (S) S.forEach((o, i) => { if (!o.mort) o.pose(L.x + cos(a) * rg[i], y + .05 + o.bas, L.z - sin(a) * rg[i], a + PI / 2); }); lo?.pose(L.x, y + y1, L.z, a); T.cd.tend([L.x, L.y - .41, L.z], [L.x, y + y1 + (pl ? 0 : LONGE), L.z], 0); }, ote(vif) { R.jette(b); if (S) for (const o of S) if (!o.mort) o.montre(false); if (lo) R.jette(lo); T.ch = null; if (!T.cd || T.cd.mort) return; if (!vif || !T.plv) return repos(R, T); const h0 = o.h; R.anime(.34, k => { if (!T.ch && !T.cd.mort) repos(R, T, h0 * (1 - k)); }).catch(() => { }); } }; T.ch = o; o.met(0); return o;
}
/** De vraies pierres côte à côte sur le plateau : où va chacune. */
const surPlateau = S => { const W = S.map(o => o.demi[2] * 2 + .03); let u = -W.reduce((a, b) => a + b, 0) / 2; return W.map(w => (u += w) - w / 2); };
/** On met sur le plateau ce qui attendait à côté. */
async function mets(R, T, L) { if (!L.length) return; const P = T.L, c = cos(P.a), s = sin(P.a), V = !!T.charges, rg = V && surPlateau(L), Q = L.map((o, i) => [o, o.x, o.y, o.z, o.a, V ? rg[i] : (i - (L.length - 1) / 2) * .33]); await R.anime(.22, k => { for (const [o, x, y, z, a, u] of Q) o.pose(lerp(x, P.x + c * u, k), lerp(y, V ? P.g + .11 + o.bas : P.g + .22, k) + .26 * sin(k * PI), lerp(z, P.z - s * u, k), lerp(a, P.a + PI / 2, k)); }); R.J.son('pose'); if (!V) for (const o of L) R.jette(o); }

/** Le brin que tient quelqu'un qui hale : de la poulie à ses mains, puis lâche jusqu'à terre. Il reste tendu entre deux charges. */
function brin(R, T, A) {
  const B = T.brins ||= new Map(); if (B.has(A)) return; const cd = R.corde(.016, 16); B.set(A, cd); const st = R.chaque(() => {
    if (cd.mort) { st(); B.delete(A); return; } const L = T.L, va = !!L && A.geste === 'hale' && hypot(A.x - L.x, A.z - L.z) < 6; cd.montre(va); if (!va) return;
    const s = sin(A.p.a), c = cos(A.p.a), h = A.p.s || 1, q = (d, y) => [A.x + s * d, A.y + y * h, A.z + c * d]; cd.file([[L.x + cos(L.a) * .10, L.y - .41, L.z - sin(L.a) * .10], q(.50, 1.21), q(.26, 1.05), q(.34, .03)], [0, 0, .06]);
  });
}
/** Lève à la corde, à la force des bras : une brassée par coup, n brassées par charge. */
export const tirer = ({ type = 'bloc', n: nb = 4 } = {}) => async function* (R, T, j) {
  const m = R.Ma, L = { ...T.L }, d = 3.0, v = h => [L.x, L.g + .5 + h * .92, L.z]; T.seule?.(); T.leve = 1; m.poste([L.x + sin(L.a) * d, L.g + OEIL, L.z + cos(L.a) * d], v(0), .35); R.J.son('clac'); await R.attend(.22); const cd = R.corde(.016, 12), B = brassee(R, cd, () => [L.x + .1, L.y - .41, L.z], .16); let c = null, t = 0; const st = R.chaque(dt => { t = dt; });
  try {
    for (; ;) {
      const g = T.engage(j); if (!g) return; await mets(R, T, g.L); c = charge(R, T, type, g.q, 1); const n = typeof nb === 'function' ? nb(T) : nb;
      for (let i = 0; i < n; i++) { const o = c; await B.coup(k => { o.met(o.H * (i + k) / n, t); if (m.fixe) m.fixe.v = v(o.h); }); if (i < n - 1) yield 0; } R.J.son('choc'); c.ote(1); c = null; if (m.fixe) m.fixe.v = v(0); yield g.q;
    }
  } finally { st(); B.fin(); R.jette(cd); c?.ote(); T.leve = 0; m.defige(); }
};
/** Lève en marchant dans la roue : on garde le doigt appuyé, la charge monte ; en haut, on la décharge, et la suivante part. s : secondes par charge. */
export const marcherRoue = ({ type = 'bloc', s = 2.9, noms = ['Elle monte.', 'Doucement…', 'C’est bon ! Une autre !'], qui } = {}) => async function* (R, T, j) {
  const m = R.Ma, W = T.W, L = T.L, x0 = m.x, z0 = m.z, VM = 1.75, P = [W.x + .30, W.y - SOL_ROUE + OEIL, W.z + .12]; T.seule?.(); T.leve = 1; const la = T.eq.filter(q => q.A.sol != null && hypot(q.A.x - W.x, q.A.z - W.z) < 1.4); for (const q of la) q.A.p.ft = 0; /* la roue n'est pas pour deux */
  let c = null, go = 0, v = 0, ph = 0, der = .6, i = 0, n = 0; const vise = () => [L.x, L.g + .9 + min(c?.h || 0, 9) * .9, L.z], dit = k => { if (n < 1 && qui && R.P[qui]) R.crie(qui, noms[k], 1.2); }; m.poste(P.slice(), vise(), .4, { pas: 1 }); await R.attend(.32);
  const st = R.chaque(dt => {
    go -= dt; v += ((go > 0 ? VM : 0) - v) * min(1, dt * (go > 0 ? 3.2 : 6)); W.tourne(v * dt / SOL_ROUE); const f0 = floor(ph); ph += abs(v) * dt / .72; if (floor(ph) !== f0 && v > .15) R.J.son('pasBois'); if ((der -= dt) < 0 && v > .3) { der = 1.6 + Math.random(); R.J.son('grince'); } m.mu = clamp(v / 1.3); m.ph = ph;
    if (c && c.k < 1) { c.k = min(1, c.k + v * dt / (VM * s)); c.met(c.H * c.k, dt); if (i === 0 && c.k > .03) { i = 1; dit(0); } if (i === 1 && c.k > .74) { i = 2; dit(1); } } const f = m.fixe; if (f) { f.p = [P[0], P[1] + .028 * abs(sin(ph * PI)), P[2] + .012 * cos(ph * PI)]; const V = vise(), k = min(1, dt * 5); f.v = f.v.map((q, j) => q + (V[j] - q) * k); }
  }); R.mainsScene = () => ({});
  try {
    for (; ;) {
      const g = T.engage(j); if (!g) return; go = max(go, .3); await mets(R, T, g.L); c = charge(R, T, type, g.q, 1);
      while (c.k < 1) { go = .36; await R.attend(.30); if (c.k < 1) yield 0; } R.J.son('choc'); dit(2); n++; c.ote(1); c = null; yield g.q;
    }
  } finally { st(); R.mainsScene = null; c?.ote(); T.leve = 0; for (const q of la) q.A.p.ft = 1; await R.cligne(() => m.defige(x0, z0)); }
};
/** Radians par seconde d'un homme qui marche dans la roue sans se presser. */
const PAS_ROUE = .43, ELAN = .12;
/** On prend son élan, on marche d'un pas égal, on ralentit. */
const lance = k => k < ELAN ? k * k / (2 * ELAN * (1 - ELAN)) : k > 1 - ELAN ? 1 - (1 - k) ** 2 / (2 * ELAN * (1 - ELAN)) : (k - ELAN / 2) / (1 - ELAN);
/** La même chose, faite par quelqu'un d'autre : la charge monte pendant s secondes. */
export function monteSeule(R, T, s, type, n) { if (T.leve || !T.L) return; T.leve = 1; const c = charge(R, T, type, n), D = s * .92; let t = 0, k0 = 0; const st = R.chaque(dt => { t += dt; const k = lance(min(1, t / D)); c.met(c.H * k, dt); T.W?.tourne((k - k0) * D * PAS_ROUE); k0 = k; if (t >= D) T.seule?.(); }); T.seule = () => { T.seule = null; st(); c.ote(1); T.leve = 0; }; }

// ── Un mur, de la pierre brute à l'assise ────────────────────────────────────
/** Des ouvrages déjà finis, tels qu'on les laisse derrière soi. */
export function finis(R, ids) { for (const id of ids) R.S.ouvrage(id, 1, { eq: 0, ...(/fond$/.test(id) ? { d: 1 } : /vout|vbas/.test(id) ? { strike: 1 } : {}) }); }
/** Fait monter une suite d'ouvrages [id, de, à] l'un après l'autre. */
export function suite(R, L, k, o) { let n = 0; const vu = new Set(); const w = L.map(q => q[3] ?? 1), W = w.reduce((a, b) => a + b, 0); L.forEach(([id, a, b, , c], i) => { const u = clamp((k * W - n) / w[i]); n += w[i]; if (!u && vu.has(id)) return; vu.add(id); R.S.ouvrage(id, lerp(a, b, u), { ...o, ...c }); }); }
/** L'ouvrage qui est en train de monter. */
export function enCours(L, k) { let n = 0; const W = L.reduce((a, q) => a + (q[3] ?? 1), 0); for (const q of L) { n += q[3] ?? 1; if (k * W < n - 1e-6) return q; } return L[L.length - 1]; }

/** Des pierres rangées près du tréteau : par rangs de trois, puis les unes sur les autres. */
const empile = (i, dx = .60, dz = .5, h = .27) => { const q = i % 6; return [(q % 3) * dx + (i > 5 ? .12 : 0), floor(q / 3) * dz, floor(i / 6) * h]; };
export const taille = (o = {}) => ({ nom: 'Tailler', ic: 'frappe', but: 'Taillez des pierres, au tréteau.', paie: 3, objet: 'bloc', ou: T => [T.B.x, T.B.y + .3, T.B.z], fait: tailler, range: (T, i) => { const B = T.B, [u, v, h] = empile(i), x = B.x + (o.cote || 1) * (1.45 + u), z = B.z - .55 - v; return [x, T.R.M.C.ground(x, z) + .13 + h, z, (i * 1.7 % 1 - .5) * .3]; }, aide: { ou: (T, i) => [T.B2.x + sin(T.B2.a) * .72, T.B2.z + cos(T.B2.a) * .72, T.B2.a + PI], geste: 'taille', outil: 'MALLET', s: 12 }, ...o });
const tenez = () => tactile() ? 'Gardez le doigt appuyé' : 'Gardez la touche E appuyée';
export const leve = (o = {}) => { const type = o.type || 'bloc', par = PLATEAU[type] ? 3 : 1, q = { ...o, type }; return o.roue
  ? { treuil: 1, perche: 1, par, pret: T => T.L && T.W, nom: 'Entrer dans la roue', nomG: 'Marcher', butG: () => tenez() + ' : la charge monte tant que vous marchez.', ic: 'marche', but: 'Levez les pierres, avec la grande roue.', paie: 4, r: 2.4, ou: T => T.W ? [T.W.x, T.W.g + 1.2, T.W.z + .5] : [0, -99, 0], fait: marcherRoue(q), aide: { ou: (T, i) => T.W ? [T.W.x + 1.2 + i, T.W.z + 1.7, PI] : ici(T), perche: (T, i) => T.W && { x: T.W.x, y: T.W.y - SOL_ROUE, z: T.W.z + .12 + i * .3, a: PI / 2 }, geste: 'roue', s: 11, debut: (R, T, A, n, s) => { T.W.marcheur(A, A.p.ph || 0); monteSeule(R, T, s - .4, type, n); } }, ...q }
  : { treuil: 1, perche: 1, par, pret: T => T.L, nom: 'Tirer la corde', nomG: 'Tirer', ic: 'corde', but: 'Levez les pierres, à la corde.', paie: 3, r: 2.6, ou: T => T.L ? [T.L.x, T.L.g + 1.1, T.L.z] : [0, -99, 0], fait: tirer(q), aide: { ou: (T, i) => T.L ? [T.L.x + sin(T.L.a) * 2.3 + cos(T.L.a) * (1.1 + i), T.L.z + cos(T.L.a) * 2.3 - sin(T.L.a) * (1.1 + i), T.L.a + PI] : ici(T), geste: 'hale', s: 10, debut: (R, T, A, n, s) => { brin(R, T, A); monteSeule(R, T, s - .4, type, n); } }, ...q }; };
/** Près de l'endroit où l'on travaille, quand la potence n'est pas encore dressée. */
const ici = T => T.ref ? [T.ref[0] + 1.4, T.ref[1] + 4.6, PI] : [20, 24, PI];
export const pose = (o = {}) => ({ perche: 1, pret: T => T.L && T.D.mur(T), nom: 'Monter poser', nomG: 'Poser', ic: 'pose', but: 'Montez poser les pierres.', paie: 3, r: 2.3, ou: T => { const L = T.L; return L ? [L.x + cos(L.a) * 2.2 - sin(L.a) * .7, L.g + .9, L.z - sin(L.a) * 2.2 - cos(L.a) * .7] : [0, -99, 0]; }, fait: enHaut(o.geste, o), aide: { ou: (T, i) => { const L = T.L; return L ? [L.x + cos(L.a) * (2.4 + i * .8), L.z - sin(L.a) * (2.4 + i * .8), L.a + PI] : ici(T); }, perche: (T, i) => { const q = T.D.mur(T); if (!q || q.k < 1 || !q.q) return null; const nx = sin(q.a), nz = cos(q.a), u = i ? -1.1 : 1.1; return { x: q.f.x + nx * 1.02 + nz * u, y: q.q.y0 + q.k * LIFT + .06, z: q.f.z + nz * 1.02 - nx * u, a: q.a + PI }; }, geste: 'pose', outil: 'TROWEL', s: 13 }, ...o });
/** Gâcher : trois coups de rabot font un seau, qu'on range à côté de l'auge. */
export const gacheur = (range, o = {}) => ({ nom: 'Gâcher', ic: 'main', but: 'Gâchez du mortier, dans l’auge.', paie: 3, gr: 3, ou: T => [T.A.x, T.A.y + .5, T.A.z], fait: gacher, objet: 'seauMortier', range: (T, i) => { const [u, v] = range(i), x = T.A.x + u, z = T.A.z + v; return [x, T.R.M.C.ground(x, z), z, i]; }, aide: { ou: (T, i) => [T.A.x + .1 + i, T.A.z - .95, 0], geste: 'gache', outil: 'HOE', s: 10 }, ...o });
/** Trois pierres (ou voussoirs, ou feuilles) à la fois, dans la brouette, du tas jusque sous la poulie. g : ce qu'on y met. */
export const porteur = (g = 'B', o = {}) => ({ nom: 'Prendre la brouette', nom2: 'Vider la brouette', ic: 'main', porte: 1, par: 3, charge: { brouette: g }, source: T => [T.tas[0], T.R.M.C.ground(...T.tas) + .8, T.tas[1]], but: 'Prenez une brouette de pierres, au tas.', but2: 'Videz-la sous la poulie.', paie: 2, r: 1.9, r2: 2.9, ou: T => T.L ? [T.L.x, T.L.g + .3, T.L.z] : [T.ref[0], GND, T.ref[1]], objet: { B: 'bloc', V: 'voussoir', P: 'feuilleP' }[g], range: auPied(1.0), aide: { ou: T => T.L ? [T.L.x + sin(T.L.a) * 2.3, T.L.z + cos(T.L.a) * 2.3, T.L.a + PI] : T.ref }, ...o });

/** On travaille dans l'église : la rampe pour y entrer. */
export const interieur = R => R.suit(new Rampe(R.M, { x0: 3.35, x1: 6.55, z0: -1.5, z1: 1.5 }));
/** Range de petites pierres au pied de la poulie. */
export const auPied = (d = 1) => (T, i) => { const L = T.L || { x: T.ref[0], z: T.ref[1], a: 0 }, q = i % 6, u = d + (q % 2) * .5, v = (floor(q / 2) - 1) * .44, x = L.x + cos(L.a) * u + sin(L.a) * v, z = L.z - sin(L.a) * u + cos(L.a) * v; return [x, T.R.M.C.ground(x, z) + .13 + floor(i / 6) * .27, z, L.a + (i * 1.7 % 1 - .5) * .4]; };

/** Si le mur ne montre aucune place où travailler, on pose au pied, pour ne jamais rester bloqué. */
/** Rien n'est encore bâti : la première pierre se pose par terre, là où passera le mur, devant l'échafaudage à venir le plus proche. */
function premier(T, id, { filtre, col } = {}) {
  const M = T.R.M; let b = null, bs = 1e9; for (const it of M.B.by[id] || []) if (!filtre || filtre(it)) for (const q of M.W.byItem.get(it) || []) { const s = hypot(q.x - T.ref[0], q.z - T.ref[1]); if (!q.sus && s < bs && (!col || col(q))) { bs = s; b = { it, q }; } }
  if (!b) return null; const { it, q } = b, nx = sin(q.a), nz = cos(q.a), x = q.x - nx * .62, z = q.z - nz * .62, y = max(M.C.ground(x, z), q.y0) + .02; return { it, f: { x, y, z }, front: { x, y, z }, q, k: 0, a: q.a, rang: [-.475, 0, .475], oeil: [x + nx * .96, y + 1.03, z + nz * .96] };
}
const secours = T => { const [x, z] = T.ref, y = T.R.M.C.ground(x, z) + .9; return { it: null, f: { x, y, z }, front: { x, y, z }, q: null, k: 0, a: 0, oeil: [x, y + .74, z + .96] }; };
/** Une valeur, ou ce qui la calcule d'après le plan. */
const val = (x, R) => typeof x === 'function' ? x(R.M.plan.D, R) : x;
/** Une tâche entière. o.L : ouvrages à monter ; o.B, o.B2 : tréteaux [x, z, a] ; o.W : la roue [x, z] ; o.ref : le coin où l'on travaille. */
export function elever(o) {
  const D = {
    heure: [7.6, 18.2], ...o, avance(R, k, T) { suite(R, o.L, k, { eq: T.eq.filter(q => q.a.eq).reduce((a, q) => a + q.a.eq, 0), ...o.etat }); for (const [id, a, b, k0 = 0, k1 = 1, c] of o.loin || []) if (k >= k0) R.S.ouvrage(id, lerp(a, b, clamp((k - k0) / (k1 - k0))), { eq: 0, ...(/fond$/.test(id) ? { d: 1 } : 0), ...c }); o.suitk?.(R, k, T); if (o.date) R.S.date(...o.date(k, R)); },
    mur(T, neuf) { const [id] = enCours(o.L, T.k), M = T.R.M, w = T.R.s.works[id]?.p; if (neuf && w != null && M.vp[id] !== w) { M.vp[id] = w; M.B.set(id, w, 0); } const p = M.vp[id], t = T.R.J.t, u = T.mu; if (u?.q && (u.p === p || !neuf && (u.n === T.n || abs(p - (T.R.s.works[id]?.p ?? p)) > 1e-3))) return u.q; if (u && !neuf && t < u.t + .25) return u.q; const q = (o.cherche || assise)(T.R, id, T.ref ||= val(o.ref, T.R), { places: typeof o.places === 'function' ? o.places(T) : o.places, nb: o.nb, filtre: o.filtre, col: o.col, creux: o.creux, dir: o.dir, monte: o.oeilH, recul: o.recul, decale: o.decale }); T.mu = { p, t, n: T.n, q: q || T.mu?.q || null }; if (!T.mu.q && !(p > 0)) T.mu.q = premier(T, id, o); if (!T.mu.q && (T.vain = (T.vain || 0) + 1) > 12) T.mu.q = secours(T); return T.mu.q; },
    tic(R, T) { if (T.E.some(e => e.treuil)) treuil(R, T, T.wh ||= val(o.W, R)); },
    pose(R, T) { const S = R.S, s = R.s; s.cour = .3; s.bel = 1; s.rude = .3; s.grue = false; S.gens({}); o.monde?.(R, T); R.meteo({ cover: .28, pluie: 0, vent: .6, ...o.ciel }); R.heure(lerp(...D.heure, T.k), true); R.dh = 0; R.pret(); T.ref = val(o.ref, R); if (o.B) T.B = banc(R, ...val(o.B, R), o.tronc); if (o.B2) T.B2 = banc(R, ...val(o.B2, R), o.tronc); o.place?.(R, T); },
  }; return D;
}

/** Remplir une fosse de fondation : le mortier, les pierres, et on recommence. Ses gens ont rempli le reste ; il garde un pan, devant lui, où chaque seau et chaque pierre va à sa place et y reste (lits.js).
 *  o.A : l'auge ; o.tas : le sable et la chaux, comptés depuis l'auge ; o.tasP : les tas de pierres ; o.pan : ce pan. x et z0, où trouver le bord de la fosse qui regarde le midi, ou B, ce bord { x, z, a } ;
 *  y : le bas du premier lit ; murs(B) : ce qui est déjà bâti autour, bas : jusqu'où ; k et tient(it) : la pièce de l'ouvrage qu'on arrête à k pour laisser la place, les autres sont finies ;
 *  dedans(x, z) : la fosse, si ce n'est pas une tranchée ; degage : [x, z, r], le tas de terre qu'on a emmené.
 *  Ou bien la fosse est vide, et l'on y bâtit le pied des murs : pan.tour, les coins du bord dont on fait le tour ; pan.y, le gravier. On avance avec l'ouvrage. */
export function fonder(o) {
  const v = (x, R) => val(x, R), g = (T, x, z) => T.R.M.C.ground(x, z), p = o.pan;
  /** Un point près du bord : u le long de la fosse, w en s'en éloignant ; j : là où en sont les seaux (1) ou les pierres (2). */
  const pres = (T, u, w, j = 1) => T.L.en(T.L.ici(j) + u, -w), visee = (T, j) => { const q = pres(T, 0, -.5, j); return [q[0], GND, q[1]]; };
  /** Sur le tour d'une fosse, la place n'est pas toujours libre devant l'ouvrage (une rampe, un coin, un tas) : on prend la plus proche. L : des [u, w], du meilleur au moins bon. */
  const place = (T, L, j) => { const m = T.R.Ma; for (const [u, w] of L) { const q = pres(T, u, w, j); if (m.libre(...q, g(T, ...q)) && hypot(q[0] - m.x, q[1] - m.z) > .95) return q; } return pres(T, ...L[0], j); };
  const COTES = [0, .6, -.6, 1.2, -1.2, 1.8, -1.8, 2.4, -2.4], pan = [0, .5, -.5, 1, -1, 1.5, -1.5];
  /** Sur le tour : d'où jeter la prochaine pierre, au plus près de là où l'on est. */
  const poste = T => {
    const m = T.R.Ma, [cx, , cz] = T.L.milieu(T.L.lot(2)), b = { s: 1e9 }; let loin = 0; const essaie = (x, z, moi) => { const d = hypot(x - cx, z - cz), y = g(T, x, z), s = abs(d - 1.15) * 1.4 + hypot(x - m.x, z - m.z) * .5; if (d < .75 || d > 2.4 || s >= b.s || !moi && !(m.libre(x, z, y) && (loin || m.droit(m.x, m.z, x, z)))) return; Object.assign(b, { s, P: [x, z], d }); };
    essaie(m.x, m.z, 1); const bords = () => { for (const u of pan) for (const w of [.45, .8]) essaie(...pres(T, u, w, 2)); }; bords(); if (!b.P) { loin = 1; bords(); loin = 0; } /* il est encore loin : la brouette l'attend là-bas */ for (let i = 0; i < 16; i++) essaie(m.x + cos(i * PI / 8) * .6, m.z + sin(i * PI / 8) * .6); const P = b.P || [m.x, m.z]; return { P, but: [cx, cz], a: atan2(P[0] - cx, P[1] - cz), d: hypot(P[0] - cx, P[1] - cz) };
  };
  /** D'où l'on jette, et la brouette de pierres qui attend à côté, la roue vers la fosse. */
  const jet = T => {
    const R = T.R, m = R.Ma, ok = u => { const P = pres(T, u, .5), y = g(T, ...P); return m.libre(...P, y) && m.droit(m.x, m.z, ...P); }, U = p.tour ? 0 : pan.find(ok) || 0, lot = T.L.lot(2), S = p.tour ? poste(T) : { P: pres(T, U, .5), but: pres(T, U, -.95), a: T.L.B.a, d: 1.5 }, { P, a, but } = S, n = [sin(a), cos(a)], t = [cos(a), -sin(a)], h = g(T, ...P), Q = c => [P[0] + t[0] * c * .95 + n[0] * .45, P[1] + t[1] * c * .95 + n[1] * .45], cote = T.bq && hypot(T.bq.x - Q(-1)[0], T.bq.z - Q(-1)[1]) < .3 ? -1 : [1, -1].find(c => m.libre(...Q(c), h)) || 1, [x, z] = Q(cote), w = a + PI / 2;
    const B = T.bq ||= { q: 3, o: R.chose('brouetteM3').pose(x, h, z, w), x, z }; if (hypot(B.x - x, B.z - z) > .5) { const o = B.o, X = B.x, Z = B.z; B.x = x; B.z = z; R.anime(.3, k => { if (!o.mort) o.pose(lerp(X, x, k), h, lerp(Z, z, k), w); }).catch(() => { }); }
    return { vise: [but[0], (p.tour ? T.L.bas(T.L.D.lots[lot].lit) + .05 : T.L.suivant[1]) + .10, but[1]], d: S.d, a, g: h, cote,
      /** La prochaine pierre va plus loin : on fait un pas de côté. */
      loin: () => !!p.tour && T.L.lot(2) !== lot,
      /** On prend une pierre dans la brouette. Vide, une autre arrive. */
      prend() { B.q--; const v = B.o; B.o = R.chose(B.q ? 'brouetteM' + B.q : 'brouette').pose(x, h, z, w); R.jette(v); if (B.q) return; B.q = 3; const o = B.o, N = R.chose('brouetteM3').montre(false); B.o = N; R.attend(.25).then(() => R.anime(.36, k => { if (N.mort) return; const e = 1.7 * (1 - k); N.montre(true).pose(x + n[0] * e, h, z + n[1] * e, w); if (!o.mort) o.pose(x + t[0] * cote * 1.3 * k, h, z + t[1] * cote * 1.3 * k, w); })).then(() => R.jette(o)).catch(() => { }); } };
  };
  return {
    heure: [8.4, 17.2], tableau: T => [...pres(T, 4, 3.55), T.L.B.a - 1.28], ...o, jet, avance(R, k, T) { R.S.ouvrage(o.id, lerp(.95, .99, k), { d: 1, eq: 0 }); R.S.date(...o.date(k, R)); },
    pose(R, T) {
      const M = R.M, s = R.s; s.bel = 1; o.monde(R, T); R.meteo({ cover: .32, pluie: 0, vent: .6, ...o.ciel }); R.heure(lerp(8.4, 17.2, T.k), true); R.dh = 0; M.tr.plein(p.dedans || ((x, z) => M.tr.dist(x, z)), v(p.degage, R)); R.pret();
      const X = v(p.x, R), B = p.tour ? null : p.B || { x: X, z: tranchee(M, X, p.z0), a: 0 }; M.B.tiens(o.id, it => p.tient(it) ? p.k : 2); R.suit({ ote() { M.B.tiens(o.id); M.tr.plein(); this.mort = true; } }); T.L = R.suit(new Lits(R, { B, tour: p.tour, y: p.y, lits: o.n / (PAR * (p.tour ? PIED.tours * PIED.rangs : LOTS)), cadre: p.tour ? null : { murs: p.murs(B), haut: GND - .1, bas: p.bas } })).pose(floor(T.t.f[1] / PAR), T.t.f[2]);
      const [x, z] = v(o.A, R), A = T.A = { x, z, a: 0, y: M.C.ground(x, z) }, [[sx, sz], [cx, cz]] = o.tas || [[-2.3, -.3], [2.2, -.2]]; R.chose('auge').pose(x, A.y, z, 0); T.pate = R.suit(new Tas(M, { rx: .58, rz: .30, h: .20, a: [.44, .34, .21], b: [.84, .81, .74], carre: 1, part: .28, mele: 1, seed: 3 })); T.pate.pose(x, A.y + .10, z, 0).haut(.18);
      R.suit(new Tas(M, { rx: .72, rz: .64, h: .52, a: [.44, .34, .21], b: [.44, .34, .21], seed: 2 })).pose(x + sx, A.y, z + sz); R.suit(new Tas(M, { rx: .56, rz: .52, h: .38, a: [.84, .81, .74], b: [.84, .81, .74], part: 1, seed: 5 })).pose(x + cx, A.y, z + cz); T.P = v(o.tasP, R).map(([u, w], i) => { const h = M.C.ground(u, w); R.chose('tasP').pose(u, h, w, .1 * i); return [u, h + .8, w]; }); o.place(R, T); T.n < T.N && jet(T);
    },
    etapes: [
      gacheur(i => [-1.1 + (i % 4) * .52, (-1.25 - floor(i / 4) * .5) * (o.seaux || 1)]),
      { nom: 'Prendre le seau', nom2: 'Verser', ic: 'main', porte: 1, par: PAR, but: 'Prenez un seau de mortier.', but2: 'Versez-le dans la fosse.', paie: 2, r: 1.7, r2: 2.1, ou: visee, fait: (R, T, P, q) => verser(R, q, T.L), aide: { ou: T => p.tour ? [...place(T, COTES.map(u => [u + .5, .6]), 1), pres(T, 0, -.5)] : [...pres(T, 1.78, -.25), pres(T, 0, -.9)], porte: 'BUCKET', pose(R, T, A) { hold(A.p, PART.BUCKET); R.attend(.38).then(() => hold(A.p, 0)).catch(() => { }); coule(R, T.L, T.L.seau(), [A.x + sin(A.p.a) * .55, A.y + .95, A.z + cos(A.p.a) * .55]); } } },
      { nom: 'Jeter une pierre', nomG: 'Jeter', ic: 'main', but: 'Le mortier attend ses pierres. Jetez-les dans la fosse.', paie: 2, r: 2.1, ou: visee, fait: jeter, aide: {
        par: PAR, source: T => { const [x, z] = pres(T, 0, 0, 2); let q = T.P[0], e = 1e9; for (const p of T.P) { const d = hypot(p[0] - x, p[2] - z); if (d < e) { e = d; q = p; } } return q; }, charge_: q => 'brouetteM' + q, ou: T => { if (!p.tour) return [...pres(T, -1.0, 2.7), pres(T, -1.0, -3)]; const q = place(T, COTES.flatMap(u => [[u - 1, 2.8], [u - 1, 3.4]]), 2); return [...q, pres(T, 0, -.4, 2)]; },
        /** La brouette bascule : ses pierres roulent l'une après l'autre, chacune à sa place. */
        pose(R, T, A, q, it) {
          const b = R.chose('brouette').pose(it.x, it.y, it.z, it.a, 0, it.rz), r = it.rz, s = sin(A.p.a), c = cos(A.p.a); R.attend(.22).then(() => R.anime(.3, k => { if (!b.mort) b.pose(it.x, lerp(it.y, A.y, k), it.z, it.a, 0, r * (1 - k)); })).then(() => R.jette(b)).catch(() => { });
          for (let i = 0; i < q; i++) { const j = T.L.prend(), e = (i - (q - 1) / 2) * .22, P = [A.x + s * 2.5 + c * e, A.y + .50 + i * .10, A.z + c * 2.5 - s * e]; R.attend(i * .13).then(() => T.L.lance(j, P, { a: A.p.a + i, saut: .16 })).catch(() => { }); }
        } } },
    ],
  };
}
