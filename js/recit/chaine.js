import { OEIL } from './marche.js';
import { LIFT } from '../world/works.js';
import { gacher, jeter, maconner, verser } from './metiers.js';
import { Rampe, Tas } from './objets.js';
import { hisse, roue, amene } from './gestes.js';
import { GND } from '../world/terrain.js';
import { clamp, lerp } from '../core/util.js';
const { PI, sin, cos, abs, min, max, hypot, floor } = Math;

// Ce que les ouvrages à faire de ses mains ont en commun : trouver où le mur en est, lever une charge, monter la poser.

/** Milieu de la tranchée à l'abscisse x, près de z0, et son bord du côté du midi. */
export function tranchee(M, x, z0) { const t = M.tr; let b = z0, bd = 1e9; for (let z = 1; z < 23; z += .25) { const d = t.dist(x, z); if (d < -.45) { const e = abs(z - z0); if (e < bd) { bd = e; b = z; } } } let e = b; for (let z = b; z < 26; z += .25) if (t.dist(x, z) < 0) e = z; return { z: b, bord: e }; }

/** Le mur qui monte : l'endroit où l'on pose en ce moment, au plus près de ref. On ne retient que les murs qui ont un échafaudage :
 *  c'est de là qu'on travaille. On y cherche un lit de pierres plat, au bord, que rien ne cache. haut : étage à partir duquel on préfère
 *  aller ailleurs. Rend { it, f: dessus de l'assise, oeil, k: étage, a }. */
export function assise(R, id, ref, { filtre, col, haut = 99, creux = 2.7 } = {}) {
  const M = R.M, C = [], voit = (it, f) => { if (filtre && !filtre(it)) return; const L = M.W.byItem.get(it); if (!f || !L?.length) return; for (const q of L) { if (col && !col(q)) continue; const nx = sin(q.a), nz = cos(q.a), tx = nz, tz = -nx, l = q.L * .44, u = clamp((f.x - q.x) * tx + (f.z - q.z) * tz, -l, l); C.push({ s: hypot(q.x + tx * u - ref[0], q.z + tz * u - ref[1]) + (q.sus ? 6 : 0) + (floor((f.y - q.y0) / LIFT) > haut ? 60 : 0), it, q, f, u, l, nx, nz, tx, tz, creux }); } };
  for (const it of M.B.active(id)) voit(it, M.B.front(it));
  // plus de mur en train de monter (on voûte, on couvre) : on arase un mur qui vient de finir
  if (!C.length) for (const it of M.B.by[id] || []) if (it.prog >= 1 && it.part.geo.boundingBox) { const f = M.B.front(it); if (f) f.y = it.p.y + it.part.geo.boundingBox.max.y - .1; voit(it, f); }
  C.sort((a, b) => a.s - b.s); let b = null; for (const c of C.slice(0, 3)) { const e = lit(M, c); if (e && (!b || e.s + c.s < b.s)) b = { ...c, ...e, s: e.s + c.s }; if (b && b.s - b.c0 < 1.2) break; }
  if (!b) return null; const { q, nx, nz } = b, x = q.x + b.tx * b.uu + nx * b.d, z = q.z + b.tz * b.uu + nz * b.d, k = max(0, floor((b.y - q.y0 + .15) / LIFT));
  return { it: b.it, f: { x, y: b.y, z }, front: b.f, q, k, a: q.a, oeil: [x + nx * .96, max(q.y0 + k * LIFT + 1.05, b.y + .74), z + nz * .96], s: b.s - b.c0 };
}
/** Relève le dessus des murs devant un échafaudage, case par case, et y choisit un lit de pierres : { uu, d, y, s }. */
const PAS = .12;
function lit(M, c) {
  const { q, tx, tz, nx, nz, l, u: u0, f } = c, D0 = -c.creux, ND = Math.ceil((c.creux + 1.38) / PAS), nu = Math.ceil(2 * l / PAS) + 1, H = new Float32Array(nu * ND).fill(-99), G = new Float32Array(nu * ND).fill(-99);
  // G : ce qui se dresse (les faces droites, sans dessus : le joint d'une pierre qui attend sa voisine)
  const dresse = (u0, v0, y0, u1, v1, y1) => { const n = Math.ceil(hypot(u1 - u0, v1 - v0)) || 1; for (let i = 0; i <= n; i++) { const t = i / n, u = Math.round(u0 + (u1 - u0) * t), v = Math.round(v0 + (v1 - v0) * t); if (u < 0 || v < 0 || u >= nu || v >= ND) continue; const y = y0 + (y1 - y0) * t, h = v * nu + u; if (y > G[h]) G[h] = y; } };
  for (const id in M.B.by) { if (!(M.vp[id] > 0)) continue; for (const it of M.B.by[id]) {
    if (!(it.prog > 0)) continue; const p = it.p, g = it.part.geo, bb = g.boundingBox; if (!bb || p.y + bb.max.y < f.y - 1.4 || p.y + bb.min.y > f.y + 3) continue; const co = cos(p.ang), si = sin(p.ang), R = hypot(max(-bb.min.x, bb.max.x), max(-bb.min.z, bb.max.z)); if (hypot(p.x - q.x, p.z - q.z) > R + l + c.creux) continue;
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
    if (!b || s < b.s) b = { s, uu, d: v * PAS + D0, y };
  }
  if (b) b.c0 = c.s; return b;
}
/** Au fond d'une fosse : la pierre qu'on pose en ce moment, au plus près de ref. */
export function auFond(R, id, ref, filtre) { const B = R.M.B; let b = null, bs = 1e9; for (const it of B.active(id)) { if (filtre && !filtre(it)) continue; const f = B.front(it), s = f ? hypot(f.x - ref[0], f.z - ref[1]) : 1e9; if (s < bs) { bs = s; b = f; } } return b; }
/** Là où il n'y a pas d'échafaudage, toit ou voûte : on travaille à côté de la pièce qui monte, du côté dir. */
export function acote(R, id, ref, { filtre, dir = [0, 1], monte = .85, recul = .95, decale } = {}) { const B = R.M.B; let b = null, bs = 1e9; for (const it of B.active(id)) { if (filtre && !filtre(it)) continue; const f = B.front(it), s = f ? hypot(f.x - ref[0], f.z - ref[1]) : 1e9; if (s < bs) { bs = s; const v = decale?.(it); if (v) { f.x += v[0]; f.y += v[1]; f.z += v[2]; } b = { it, f: { ...f }, front: f, q: null, k: 9, a: Math.atan2(...dir), oeil: [f.x + dir[0] * recul, f.y + monte, f.z + dir[1] * recul] }; } } return b; }
/** Sous le toit, au bord de la grande voûte : une suite de places libres, d'un côté puis de l'autre. */
export function surCintre(R, id, ref, { places }) { const T = R.travail || R.tv, [x, y, z, dx, dz] = places[(T?.n || 0) % places.length]; return { it: null, f: { x, y, z }, front: { x, y, z }, q: null, k: 9, a: Math.atan2(dx, dz), oeil: [x + dx * .98, y + .92, z + dz * .98] }; }
/** Un tréteau, et la pierre brute qui attend dessus. */
export function banc(R, x, z, a, tronc) { const g = R.M.C.ground(x, z), c = cos(a), s = sin(a), o = (tronc ? [-.72, .72] : [0]).map(u => R.chose('treteau').pose(x + c * u, g, z - s * u, a + (tronc ? PI / 2 : 0))), b = R.chose(tronc ? 'bille' : 'brut').pose(x, g + (tronc ? .585 : .565), z, a); return { x, y: g + .435, z, a, o, b }; }

/** Monte la pierre à l'étage où le mur en est, la pose, et redescend. Au ras du sol, on la pose sans monter. */
export async function enHaut(R, T, q, o = {}) {
  const m = R.Ma, x0 = m.x, z0 = m.z, a0 = m.a; if (!q) return; T.gel(true);
  try {
    const haut = q.k > 0 || o.haut; if (haut) { R.but(null); R.J.son('pasBois'); await R.p(ok => R.ui.voile(true, ok)); m.fige(q.oeil, [q.f.x, q.f.y + .1, q.f.z], .01); await R.attend(.12); R.ui.voile(false); }
    const r = await (o.geste || maconner)(R, { ...q.f }, q.oeil, { reste: 1, t: haut ? .3 : .6, ...o }); if (haut) { await R.attend(.25); await R.p(ok => R.ui.voile(true, ok)); } for (const c of Object.values(r || {})) R.jette(c); m.defige(x0, z0); if (haut) { m.a = a0; await R.attend(.1); R.ui.voile(false); }
  } finally { T.gel(false); }
}

// ── Lever ────────────────────────────────────────────────────────────────────
const LOUVE = .13;
/** La poulie au bout de sa potence, en haut de l'échafaudage, et le sol en dessous. */
function poulie(T, q) { const M = T.R.M, P = typeof T.D.P === 'function' ? T.D.P(T, q) : T.D.P; if (P) { const [x, z, a, y, nu] = P; return { nu, x, z, a, y, g: M.C.ground(x, z), bx: x - sin(a) * 1.86, bz: z - cos(a) * 1.86 }; } if (!q.q) return { x: q.f.x, z: q.f.z + 2.9, a: 0, y: q.f.y + 6, g: M.C.ground(q.f.x, q.f.z + 2.9), bx: q.f.x, bz: q.f.z + 1.04 }; const nx = sin(q.a), nz = cos(q.a), r = 1.05, x = q.q.x + nx * (r + 1.86), z = q.q.z + nz * (r + 1.86); return { x, z, a: q.a, y: q.q.y0 + q.k * LIFT + 2.45, g: M.C.ground(x, z), bx: q.q.x + nx * r, bz: q.q.z + nz * r }; }
/** Suit le mur : la potence, sa corde, et la roue si on en a une. */
export function treuil(R, T, W) {
  const q = T.D.mur(T); if (!q || T.leve) return; const L = poulie(T, q), o = T.L; if (o && hypot(o.x - L.x, o.z - L.z) < 2.2 && abs(o.y - L.y) < 1) return; T.L = L; T.pot ||= R.chose('potence'); T.cd ||= R.corde(.016, 12); T.pot.pose(L.bx, L.y, L.bz, L.a).montre(!L.nu); T.mat ||= R.chose('mat'); T.mat.pose(L.bx, L.y, L.bz, L.a).montre(!L.nu); repos(R, T);
  if (W) { if (!T.r) { const g = R.M.C.ground(W[0], W[1]); T.W = { x: W[0], y: g + 2.42, z: W[1], g }; R.chose('roueS').pose(W[0], g, W[1], 0); T.r = T.W.t = R.chose('roueT').pose(W[0], g + 2.42, W[1], 0); T.c1 = R.corde(.016, 12); } T.c1.tend([L.x - sin(L.a) * .11, L.y - .15, L.z - cos(L.a) * .11], [T.W.x, T.W.y - .19, T.W.z + .97], .3); }
}
const repos = (R, T) => { const L = T.L; T.cd.tend([L.x, L.y - .41, L.z], [L.x, L.g + 1.2, L.z], 0); };
/** Une charge pendue à la corde : h, sa hauteur. */
function charge(R, T, type) { const L = { ...T.L }, b = T.objet(type), lo = R.chose('louve'), d = b.m.geometry; if (!d.boundingBox) d.computeBoundingBox(); const y0 = -d.boundingBox.min.y, y1 = d.boundingBox.max.y; let t = 0; const o = { L, H: max(1.2, L.y - L.g - 2.2), h: 0, met(h, dt = 0) { t += dt; o.h = h; const y = L.g + y0 + h, a = L.a + .5 * sin(t * .5) * min(1, h); b.pose(L.x, y, L.z, a); lo.pose(L.x, y + y1, L.z, a); T.cd.tend([L.x, L.y - .41, L.z], [L.x, y + y1 + .52, L.z], 0); }, ote() { R.jette(b); R.jette(lo); if (T.cd && !T.cd.mort) repos(R, T); } }; o.met(0); return o; }

/** Lève une charge à la corde, à la force des bras. */
export async function tirer(R, T, { type = 'bloc', n = 3, txt = 'Tirez, une brassée après l’autre.', dit } = {}) {
  const m = R.Ma, x0 = m.x, z0 = m.z; T.leve = 1; const c = charge(R, T, type), L = c.L, d = 3.0, P = [L.x + sin(L.a) * d, L.g + OEIL, L.z + cos(L.a) * d], v = h => [L.x, L.g + .5 + h * .92, L.z]; m.fige(P, v(0), .6); R.J.son('clac'); await R.attend(.45); const cd = R.corde(.016, 12); let t = 0; const st = R.chaque(dt => { t = dt; });
  const h = await hisse(R, cd, () => [L.x + .1, L.y - .41, L.z], n, txt, k => { c.met(c.H * k, t); if (m.fixe) m.fixe.v = v(c.h); }, { cote: .16, dit }); st(); R.J.son('choc'); await R.attend(.25); h.fin(); R.jette(cd); c.ote(); T.leve = 0; m.defige(x0, z0);
}
/** Lève une charge en marchant dans la roue. */
export async function marcherRoue(R, T, { type = 'block', long = 2.5, noms = ['Elle monte.', 'Encore.', 'Doucement…', 'Halte !', 'J’ai dit halte !'], qui } = {}) {
  const m = R.Ma, W = T.W, x0 = m.x, z0 = m.z; T.leve = 1; const la = T.eq.filter(q => q.A.sol != null && hypot(q.A.x - W.x, q.A.z - W.z) < 1.4); for (const q of la) q.A.p.ft = 0; /* la roue n'est pas pour deux */ const c = charge(R, T, type), L = c.L; W.t.pose(W.x, W.y, W.z, 0, 0, 0); const txt = (matchMedia('(pointer: coarse)').matches ? 'Gardez le doigt appuyé' : 'Gardez la touche E appuyée') + ' pour marcher. Lâchez à « Halte ! »';
  await roue(R, W, txt, { long, vise: () => [L.x, L.g + .7 + min(c.h, 9) * .9, L.z], leve: v => c.met(max(0, v) * c.H, .016), dit: j => { if (qui && R.P[qui]) R.crie(qui, noms[j], j > 2 ? 1.6 : 1.1); } }); R.J.son('choc'); await R.attend(.2); c.ote(); T.leve = 0; for (const q of la) q.A.p.ft = 1; m.defige(x0, z0);
}
/** La même chose, faite par quelqu'un d'autre : la charge monte pendant s secondes. */
export function monteSeule(R, T, s, type) { if (T.leve || !T.L) return; T.leve = 1; const c = charge(R, T, type); let t = 0, st; st = R.chaque(dt => { t += dt; const k = min(1, t / (s * .92)), W = T.W; c.met(c.H * k * k * (3 - 2 * k), dt); if (W) W.t.pose(W.x, W.y, W.z, 0, 0, -t * .62); if (k >= 1) { st(); c.ote(); T.leve = 0; } }); }

// ── Un mur, de la pierre brute à l'assise ────────────────────────────────────
/** Des ouvrages déjà finis, tels qu'on les laisse derrière soi. */
export function finis(R, ids) { for (const id of ids) R.S.ouvrage(id, 1, { eq: 0, ...(/fond$/.test(id) ? { d: 1 } : /vout|vbas/.test(id) ? { strike: 1 } : {}) }); }
/** Fait monter une suite d'ouvrages [id, de, à] l'un après l'autre. */
export function suite(R, L, k, o) { let n = 0; const vu = new Set(); const w = L.map(q => q[3] ?? 1), W = w.reduce((a, b) => a + b, 0); L.forEach(([id, a, b, , c], i) => { const u = clamp((k * W - n) / w[i]); n += w[i]; if (!u && vu.has(id)) return; vu.add(id); R.S.ouvrage(id, lerp(a, b, u), { ...o, ...c }); }); }
/** L'ouvrage qui est en train de monter. */
export function enCours(L, k) { let n = 0; const W = L.reduce((a, q) => a + (q[3] ?? 1), 0); for (const q of L) { n += q[3] ?? 1; if (k * W < n - 1e-6) return q; } return L[L.length - 1]; }

export const taille = o => ({ nom: 'Tailler', ic: 'frappe', but: 'Taillez une pierre, au tréteau.', paie: 3, cap: 5, objet: 'bloc', ou: T => [T.B.x, T.B.y + .3, T.B.z], fait: async (R, T) => { T.B.b.montre(false); await o.geste(R, T.B, 3); T.B.b.montre(true); }, range: (T, i) => { const B = T.B, s = o.cote || 1, u = 1.45 + (i % 3) * .60, v = .55 + floor(i / 3) * .5, x = B.x + s * u, z = B.z - v; return [x, T.R.M.C.ground(x, z) + .13, z, i * .2]; }, aide: { ou: (T, i) => [T.B2.x + sin(T.B2.a) * .72, T.B2.z + cos(T.B2.a) * .72, T.B2.a + PI], geste: 'taille', outil: 'MALLET', s: 12 }, ...o });
export const leve = o => o.roue
  ? { treuil: 1, pret: T => T.L && T.W, nom: 'Entrer dans la roue', ic: 'marche', but: 'Levez une pierre, avec la grande roue.', paie: 4, cap: 4, r: 2.4, ou: T => T.W ? [T.W.x, T.W.g + 1.2, T.W.z + .5] : [0, -99, 0], fait: (R, T) => marcherRoue(R, T, o), aide: { ou: (T, i) => T.W ? [T.W.x + 1.2 + i, T.W.z + 1.7, PI] : ici(T), perche: (T, i) => T.W && { x: T.W.x + .25, y: T.W.g + .42, z: T.W.z + .12 + i * .3, a: PI / 2 }, geste: 'roue', s: 11, debut: (R, T) => monteSeule(R, T, 10.5, o.type || 'block') }, ...o }
  : { treuil: 1, pret: T => T.L, nom: 'Tirer la corde', ic: 'corde', but: 'Levez une pierre, à la corde.', paie: 3, cap: 4, r: 2.6, ou: T => T.L ? [T.L.x, T.L.g + 1.1, T.L.z] : [0, -99, 0], fait: (R, T) => tirer(R, T, o), aide: { ou: (T, i) => T.L ? [T.L.x + sin(T.L.a) * 2.3 + cos(T.L.a) * (1.1 + i), T.L.z + cos(T.L.a) * 2.3 - sin(T.L.a) * (1.1 + i), T.L.a + PI] : ici(T), geste: 'hale', s: 10, debut: (R, T) => monteSeule(R, T, 9.5, o.type || 'bloc') }, ...o };
/** Près de l'endroit où l'on travaille, quand la potence n'est pas encore dressée. */
const ici = T => T.ref ? [T.ref[0] + 1.4, T.ref[1] + 4.6, PI] : [20, 24, PI];
export const pose = o => ({ pret: T => T.L && T.D.mur(T), nom: 'Monter poser', ic: 'pose', but: 'Montez poser la pierre.', paie: 3, r: 2.3, ou: T => { const L = T.L; return L ? [L.x + cos(L.a) * 2.2 - sin(L.a) * .7, L.g + .9, L.z - sin(L.a) * 2.2 - cos(L.a) * .7] : [0, -99, 0]; }, fait: (R, T) => enHaut(R, T, T.D.mur(T, 1), o), aide: { ou: (T, i) => { const L = T.L; return L ? [L.x + cos(L.a) * (2.4 + i * .8), L.z - sin(L.a) * (2.4 + i * .8), L.a + PI] : ici(T); }, perche: (T, i) => { const q = T.D.mur(T); if (!q || q.k < 1 || !q.q) return null; const nx = sin(q.a), nz = cos(q.a), u = i ? -1.1 : 1.1; return { x: q.f.x + nx * 1.02 + nz * u, y: q.q.y0 + q.k * LIFT + .06, z: q.f.z + nz * 1.02 - nx * u, a: q.a + PI }; }, geste: 'pose', outil: 'TROWEL', s: 13 }, ...o });

/** On travaille dans l'église : la rampe pour y entrer. */
export const interieur = R => R.suit(new Rampe(R.M, { x0: 3.35, x1: 6.55, z0: -1.5, z1: 1.5 }));
/** Range de petites pierres au pied de la poulie. */
export const auPied = (d = 1) => (T, i) => { const L = T.L || { x: T.ref[0], z: T.ref[1], a: 0 }, u = d + (i % 2) * .5, v = (floor(i / 2) - .5) * .46, x = L.x + cos(L.a) * u + sin(L.a) * v, z = L.z - sin(L.a) * u + cos(L.a) * v; return [x, T.R.M.C.ground(x, z) + .13, z, L.a + i * .2]; };

/** Si le mur ne montre aucune place où travailler, on pose au pied, pour ne jamais rester bloqué. */
const secours = T => { const [x, z] = T.ref, y = T.R.M.C.ground(x, z) + .9; return { it: null, f: { x, y, z }, front: { x, y, z }, q: null, k: 0, a: 0, oeil: [x, y + .74, z + .96] }; };
/** Une valeur, ou ce qui la calcule d'après le plan. */
const val = (x, R) => typeof x === 'function' ? x(R.M.plan.D, R) : x;
/** Une tâche entière. o.L : ouvrages à monter ; o.B, o.B2 : tréteaux [x, z, a] ; o.W : la roue [x, z] ; o.ref : le coin où l'on travaille. */
export function elever(o) {
  const D = {
    heure: [7.6, 18.2], ...o, avance(R, k, T) { suite(R, o.L, k, { eq: T.eq.filter(q => q.a.eq).reduce((a, q) => a + q.a.eq, 0), ...o.etat }); for (const [id, a, b, k0 = 0, k1 = 1, c] of o.loin || []) if (k >= k0) R.S.ouvrage(id, lerp(a, b, clamp((k - k0) / (k1 - k0))), { eq: 0, ...(/fond$/.test(id) ? { d: 1 } : 0), ...c }); o.suitk?.(R, k, T); if (o.date) R.S.date(...o.date(k, R)); },
    mur(T, neuf) { const [id] = enCours(o.L, T.k), M = T.R.M, w = T.R.s.works[id]?.p; if (neuf && w != null && M.vp[id] !== w) { M.vp[id] = w; M.B.set(id, w, 0); } const p = M.vp[id], t = T.R.J.t, u = T.mu; if (u?.q && (u.p === p || !neuf && (u.n === T.n || abs(p - (T.R.s.works[id]?.p ?? p)) > 1e-3))) return u.q; if (u && !neuf && t < u.t + .25) return u.q; const q = (o.cherche || assise)(T.R, id, T.ref ||= val(o.ref, T.R), { places: typeof o.places === 'function' ? o.places(T) : o.places, filtre: o.filtre, col: o.col, creux: o.creux, dir: o.dir, monte: o.oeilH, recul: o.recul, decale: o.decale }); T.mu = { p, t, n: T.n, q: q || T.mu?.q || null }; if (!T.mu.q && (T.vain = (T.vain || 0) + 1) > 12) T.mu.q = secours(T); return T.mu.q; },
    tic(R, T) { if (T.E.some(e => e.treuil)) treuil(R, T, T.wh ||= val(o.W, R)); },
    pose(R, T) { const S = R.S, s = R.s; s.cour = .3; s.bel = 1; s.rude = .3; s.grue = false; S.gens({}); o.monde?.(R, T); R.meteo({ cover: .28, pluie: 0, vent: .6, ...o.ciel }); R.heure(lerp(...D.heure, T.k), true); R.dh = 0; R.pret(); T.ref = val(o.ref, R); if (o.B) T.B = banc(R, ...val(o.B, R), o.tronc); if (o.B2) T.B2 = banc(R, ...val(o.B2, R), o.tronc); o.place?.(R, T); },
  }; return D;
}

/** Remplir une fosse de fondation : le mortier, les pierres, et on recommence. o.A : l'auge ; o.tasP : les tas de pierres ; o.x : [de, à], où l'on longe la fosse ; o.ref, o.filtre : les pierres qu'on suit. */
export function fonder(o) {
  const v = (x, R) => val(x, R), g = (T, x, z) => T.R.M.C.ground(x, z);
  /** Le bord de la fosse, devant les pierres qu'on pose en ce moment. */
  const bord = o.bord ? T => { const b = o.bord(T), n = [sin(b.a), cos(b.a)], t = [cos(b.a), -sin(b.a)]; return { ...b, n, t }; } : T => { const M = T.R.M, X = v(o.x, T.R), q = auFond(T.R, o.id, v(o.ref, T.R), o.filtre), x = clamp(q ? q.x : (X[0] + X[1]) / 2, ...X), t = tranchee(M, x, o.z0 || 13); return { x, z: t.bord, y: q ? q.y : -3, n: [0, 1], t: [1, 0] }; };
  /** Un point près du bord : u le long de la fosse, v en s'en éloignant. */
  const pres = (T, u, v) => { const b = bord(T); return [b.x + b.t[0] * u + b.n[0] * v, b.z + b.t[1] * u + b.n[1] * v]; }, visee = T => { const p = pres(T, 0, -.5); return [p[0], GND + .3, p[1]]; };
  return {
    heure: [8.4, 17.2], ...o, bord, avance(R, k, T) { R.S.ouvrage(o.id, lerp(.02, 1, k), { d: 1, eq: 0 }); R.S.date(...o.date(k, R)); },
    pose(R, T) {
      const M = R.M, s = R.s; s.bel = 1; o.monde(R, T); R.meteo({ cover: .32, pluie: 0, vent: .6, ...o.ciel }); R.heure(lerp(8.4, 17.2, T.k), true); R.dh = 0; R.pret(); const [x, z] = v(o.A, R), A = T.A = { x, z, a: 0, y: M.C.ground(x, z) }; R.chose('auge').pose(x, A.y, z, 0); T.pate = R.suit(new Tas(M, { rx: .58, rz: .30, h: .20, a: [.44, .34, .21], b: [.84, .81, .74], carre: 1, part: .28, mele: 1, seed: 3 })); T.pate.pose(x, A.y + .10, z, 0).haut(.18);
      R.suit(new Tas(M, { rx: .72, rz: .64, h: .52, a: [.44, .34, .21], b: [.44, .34, .21], seed: 2 })).pose(x - 2.3, A.y, z - .3); R.suit(new Tas(M, { rx: .56, rz: .52, h: .38, a: [.84, .81, .74], b: [.84, .81, .74], part: 1, seed: 5 })).pose(x + 2.2, A.y, z - .2); T.P = v(o.tasP, R).map(([u, w], i) => { const h = M.C.ground(u, w); R.chose('tasP').pose(u, h, w, .1 * i); return [u, h + .8, w]; }); o.place(R, T);
    },
    etapes: [
      { nom: 'Gâcher', ic: 'main', but: 'Gâchez du mortier, dans l’auge.', paie: 3, cap: 4, ou: T => [T.A.x, T.A.y + .5, T.A.z], fait: (R, T) => gacher(R, T.A, T.pate, 3), objet: 'seauMortier', range: (T, i) => { const x = T.A.x - 1.1 + (i % 4) * .52, z = T.A.z - 1.25 - floor(i / 4) * .5; return [x, g(T, x, z), z, i]; }, aide: { ou: (T, i) => [T.A.x + .1 + i, T.A.z - .95, 0], geste: 'gache', outil: 'HOE', s: 10 } },
      { nom: 'Prendre le seau', nom2: 'Verser', ic: 'main', porte: 1, but: 'Prenez un seau de mortier.', but2: 'Versez-le dans la fosse.', paie: 2, cap: 3, r: 1.7, r2: 2.1, ou: visee, fait: (R, T, P, q) => verser(R, q, P), aide: { ou: T => [...pres(T, -1.2, .75), pres(T, -1.2, -3)], porte: 'BUCKET', pose: (R, T, A) => { const p = pres(T, -1.2, -.5); R.M.fx.puff(p[0], GND, p[1], .5, [.72, .68, .58], [0, -.6, 0], .9); } } },
      { nom: 'Prendre une pierre', nom2: 'Jeter la pierre', ic: 'main', porte: 1, charge: 'bloc', source: T => { const b = bord(T); let q = T.P[0], e = 1e9; for (const p of T.P) { const d = hypot(p[0] - b.x, p[2] - b.z); if (d < e) { e = d; q = p; } } return q; }, but: 'Le mortier attend ses pierres. Prenez-en une.', but2: 'Jetez-la sur le mortier.', paie: 2, r: 1.8, ou: visee, fait: (R, T, P, q) => { const p = pres(T, 0, -1.2); return jeter(R, q, [p[0], max(-4.6, bord(T).y), p[1]]); }, aide: { ou: T => [...pres(T, 1.2, .75), pres(T, 1.2, -3)], pose: (R, T, A) => { const p = pres(T, 1.2, -1); if (hypot(R.Ma.x - A.x, R.Ma.z - A.z) < 14) R.J.son('chute'); R.M.fx.puff(p[0], bord(T).y + .3, p[1], .7, [.60, .55, .45], [0, .3, 0], 1.4); } } },
    ],
  };
}
