import * as THREE from 'three';
import { GND } from '../world/terrain.js';
import { Mason } from '../arch/builder.js';
import { clamp } from '../core/util.js';
const { PI, cos, sin, min, max, hypot, floor, round, atan2 } = Math, Y = new THREE.Vector3(0, 1, 0);

// Un ouvrage, pierre par pierre : lesquelles, et dans quel ordre. Une pierre posée par le joueur, c'est une pierre de plus dans le mur, à sa place exacte, et rien d'autre.
// Le modèle retient à quelle pierre appartient chaque sommet (Mason.suivi). Ici, on range ces pierres : par étages d'échafaudage, puis lit par lit, en faisant le tour ;
// ensuite les nervures de la voûte, ses voûtains, et les dalles du toit. Ce qui n'est pas une pierre à part (une moulure taillée dans un bloc, le blocage entre deux parements) vient avec sa voisine.

/** Hauteur d'un étage d'échafaudage (works.js). */
export const ETAGE = 1.9;
/** Le plancher de l'étage k ; 0 : le sol. */
export const plancher = k => GND + k * ETAGE;
/** Jusqu'où l'on pose sans monter plus haut : le lit arrive à la poitrine. */
export const portee = k => plancher(k) + 1.4;
/** L'étage le plus haut dont on ait besoin. */
export const HAUT = 5;
export const MUR = 0, NERF = 1, VOUTAIN = 2, TOIT = 3;
/** Ce que l'ordre des pierres occupe dans l'avancement du modèle (0 à 1). */
const TOUT = .98;
/** Une pierre se porte à deux bras : sa plus grande longueur (m), et son volume (m³). Les plus grosses reprennent leur vraie taille en entrant dans le mur. */
const LONG = .80, VOLUME = .070;
/** Ce qu'est une pierre, d'après le moment où le maçon du modèle la pose. */
const famille = (key, t) => /^ambWall/.test(key) || t < 8.99 ? MUR : t < 11.1 ? NERF : t < 15.9 ? VOUTAIN : TOIT;

/** Les départs de la voûte sont pris dans le mur : taillés avec lui, on ne les pose pas. Pour chaque pièce, la pierre noyée k et les blocs [pièce, pierre] qui la tiennent : ceux du mur ou, pour un voûtain, ceux des nervures. */
function noyees(L) {
  const X = L.map(it => { const { p, part } = it, P = part.geo.attributes.position.array, I = part.geo.index.array, id = part.sid, co = cos(p.ang), si = sin(p.ang), T = part.loc.map(q => ({ fam: famille(p.key, q.t), t: [], lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }));
    for (let t = 0; t < I.length; t += 3) { const u = T[id[I[t]]], f = []; for (let j = 0; j < 3; j++) { const v = I[t + j] * 3, w = [co * P[v] + si * P[v + 2] + p.x, P[v + 1] + p.y, co * P[v + 2] - si * P[v] + p.z]; f.push(w); for (let a = 0; a < 3; a++) { if (w[a] < u.lo[a]) u.lo[a] = w[a]; if (w[a] > u.hi[a]) u.hi[a] = w[a]; } } u.t.push(f); } return T; });
  const M = X.flatMap((T, i) => T.map((u, k) => ({ i, k, u })).filter(m => m.u.fam <= NERF && m.u.t.length)), D = [.3131, .8123, .4919], vec = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sca = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], moins = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dans = (q, u) => { for (let a = 0; a < 3; a++) if (q[a] < u.lo[a] || q[a] > u.hi[a]) return false; let n = 0; for (const [a, b, c] of u.t) { const A = moins(a, q), e = moins(b, a), g = moins(c, a), h = vec(D, g), d = sca(e, h); if (d > -1e-9 && d < 1e-9) continue; const w = -sca(A, h) / d; if (w < 0 || w > 1) continue; const k = vec(e, A), v = sca(D, k) / d; if (v < 0 || w + v > 1) continue; if (sca(g, k) / d > 0) n++; } return n & 1; };
  return X.map(T => { const N = new Map(); T.forEach((u, k) => { if (u.fam !== NERF && u.fam !== VOUTAIN || !u.t.length) return; let A = 0, B = 0; const qui = new Set(), pres = M.filter(({ u: m }) => m.fam < u.fam && m.lo.every((v, a) => v < u.hi[a] && m.hi[a] > u.lo[a])); for (const [a, b, c] of u.t) { const n = vec(moins(b, a), moins(c, a)), l = hypot(...n); if (l < .004) continue; const q = [0, 1, 2].map(j => (a[j] + b[j] + c[j]) / 3 + n[j] / l * .012), m = pres.filter(m => dans(q, m.u)); A += l; if (m.length) { B += l; for (const x of m) qui.add(x); } } if (A && B > .8 * A) N.set(k, [...qui].map(m => [m.i, m.k])); }); return N; });
}
/** Trop petite, trop mince, ou taillée dans une autre : elle vient avec sa voisine. */
const seule = q => { const d = [q.s1 - q.s0, q.y1 - q.y0, q.d1 - q.d0]; return !q.lie && min(...d) >= .03 && d[0] * d[1] * d[2] >= .009; };
/** Les pierres de chaque pièce, et leur boîte dans le chantier. */
const boites = (L, fam) => L.map(({ p, part }, i) => {
  const P = part.geo.attributes.position.array, id = part.sid, co = cos(p.ang), si = sin(p.ang), Q = part.loc.map((q, k) => ({ i, k, q, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], fam: fam(p.key, q.t), ouest: /^ambWall/.test(p.key) }));
  for (let v = 0; v < id.length; v++) { const o = Q[id[v]], x = P[v * 3], z = P[v * 3 + 2], w = [co * x + si * z + p.x, P[v * 3 + 1] + p.y, co * z - si * x + p.z]; for (let a = 0; a < 3; a++) { if (w[a] < o.lo[a]) o.lo[a] = w[a]; if (w[a] > o.hi[a]) o.hi[a] = w[a]; } }
  for (const o of Q) o.c = o.lo.map((v, a) => (v + o.hi[a]) / 2); return Q;
});
/** Met G à la suite de U : la plus proche d'abord, sans jamais laisser un lit en retard de plus de pas ; on fait le tour, puis on revient par-dessus. */
const enfile = (U, G, pas, der) => { while (G.length) { let bas = 1e9, b = 0, bs = 1e9; for (const o of G) bas = min(bas, o.lo[1]); for (let i = 0; i < G.length; i++) { const o = G[i], h = o.lo[1] - bas; if (h > pas) continue; const s = hypot(o.c[0] - der[0], o.c[2] - der[2]) + h * 3; if (s < bs) { bs = s; b = i; } } const o = G.splice(b, 1)[0]; der = o.c; o.rang = U.length; U.push(o); } return der; };
/** Une moulure vient avec le bloc où elle est taillée ; le blocage, quand tous les parements qui le touchent sont là. Rend de[i][k], le rang de chaque pierre du modèle. */
function attache(L, U, suivent, noyes) {
  const de = L.map(({ part }) => new Int32Array(part.loc.length).fill(-1)); for (const o of U) de[o.i][o.k] = o.rang; const ecart = (a, b) => hypot(...[0, 1, 2].map(v => max(0, a.lo[v] - b.hi[v], b.lo[v] - a.hi[v]))), P = L.map((_, i) => U.filter(o => o.i === i));
  suivent.sort((a, b) => a.fam - b.fam); for (const s of suivent) {
    let r = noyes?.[s.i].get(s.k); if (r) { de[s.i][s.k] = max(...r.map(([i, k]) => de[i][k])); if (de[s.i][s.k] >= 0) continue; }
    if (s.q.hote != null) { const h = P[s.i].find(o => o.k === s.q.hote); if (h) { de[s.i][s.k] = h.rang; continue; } }
    r = -1; if (!s.q.lie) for (const o of P[s.i]) if (o.rang > r && o.fam === s.fam && o.lo[1] < s.hi[1] - .03 && ecart(s, o) < .05) r = o.rang;
    if (r < 0) { let bs = 1e9; for (const o of P[s.i]) { const e = ecart(s, o) * 6 + hypot(o.c[0] - s.c[0], o.c[1] - s.c[1], o.c[2] - s.c[2]) + (o.fam === (s.q.lie === 2 ? NERF : s.fam) ? 0 : 3); if (e < bs) { bs = e; r = o.rang; } } }
    de[s.i][s.k] = r;
  } return de;
}
/** Range les pierres de quelques pièces : L = [{ p: sa place dans le plan, part: sa géométrie suivie }].
 *  Rend U, les pierres à poser dans l'ordre ({ i: pièce, k: pierre, lo, hi, c: son milieu, fam, etage }), et de[i][k], le rang de chaque pierre du modèle. */
export function ranger(L) {
  const noyes = noyees(L), vraies = [], suivent = []; for (const Q of boites(L, famille)) for (const o of Q) (seule(o.q) && !noyes[o.i].has(o.k) ? vraies : suivent).push(o);
  for (const o of vraies) { let k = 0; if (o.fam) k = HAUT; else { while (k < HAUT && o.lo[1] >= portee(k)) k++; const f = o.q.f; if (!o.ouest && !f.ox && !f.oz && f.sx === 1) k = max(k, 1); /* les colonnettes portent sur le sol de la chapelle, qu'on ne dame qu'une fois le premier tour fermé */ } o.etage = k; }
  const U = []; let der = [44, 0, 4.2]; const suite = (G, pas) => { der = enfile(U, G, pas, der); };
  for (let k = 0; k <= HAUT; k++) for (const ouest of k & 1 ? [true, false] : [false, true]) suite(vraies.filter(o => !o.fam && o.etage === k && o.ouest === ouest), .3);
  for (const [fam, pas] of [[NERF, .35], [VOUTAIN, .3], [TOIT, .1]]) suite(vraies.filter(o => o.fam === fam), pas);
  return { U, de: attache(L, U, suivent, noyes), suivent };
}

// ── Un pan dans un grand mur ─────────────────────────────────────────────────
/** Taille une pièce du plan pour le joueur seul, pierre par pierre. dans(c, b, q, F) : la pierre est déjà là (-1), à poser (0), ou pour plus tard (1), et alors on ne la garde pas. cl : ce qu'on a répondu pour chacune. */
export function sienne(p, dans) {
  const a = Mason.suivi; Mason.suivi = true; let part; try { part = p.make().finish(); } finally { Mason.suivi = a; } const { geo, sid, loc } = part, P = geo.attributes.position.array, I = geo.index.array, B = loc.map(() => [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]);
  for (let v = 0; v < sid.length; v++) { const b = B[sid[v]]; for (let a = 0; a < 3; a++) { const w = P[v * 3 + a]; if (w < b[a]) b[a] = w; if (w > b[a + 3]) b[a + 3] = w; } }
  const cl = loc.map((q, k) => { if (!q || B[k][0] > 1e8) return 1; const h = q.hote != null && loc[q.hote] ? q.hote : k, b = B[h]; return dans([0, 1, 2].map(a => (b[a] + b[a + 3]) / 2), b, loc[h], part.forms); }), rg = new Int32Array(loc.length).fill(-1), L = []; cl.forEach((c, k) => { if (c < 1) { rg[k] = L.length; L.push({ ...loc[k], cl: c }); } }); for (const q of L) if (q.hote != null) q.hote = rg[q.hote] < 0 ? null : rg[q.hote];
  // seulement les sommets et les faces des pierres qu'on garde
  const m = new Int32Array(sid.length).fill(-1); let n = 0; for (let v = 0; v < sid.length; v++) if (rg[sid[v]] >= 0) m[v] = n++; const J = []; for (let t = 0; t < I.length; t += 3) if (m[I[t]] >= 0) J.push(m[I[t]], m[I[t + 1]], m[I[t + 2]]);
  const g = new THREE.BufferGeometry(), id = new Uint32Array(n); for (let v = 0; v < m.length; v++) if (m[v] >= 0) id[m[v]] = rg[sid[v]]; for (const k in geo.attributes) { const a = geo.attributes[k], s = a.itemSize, T = new a.array.constructor(n * s); for (let v = 0; v < m.length; v++) if (m[v] >= 0) for (let c = 0; c < s; c++) T[m[v] * s + c] = a.array[v * s + c]; g.setAttribute(k, new THREE.BufferAttribute(T, s, a.normalized)); }
  g.setIndex(new THREE.BufferAttribute(n > 65535 ? Uint32Array.from(J) : Uint16Array.from(J), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return { ...part, geo: g, done: g, coarse: g, mid: null, panes: [], sid: id, loc: L };
}
/** Range les pierres d'un pan. etage(o) : d'où on la pose ; depart : le point d'où l'on commence. vieux : celles qui sont déjà là. */
export function rangerPan(L, { etage, depart }) {
  const vraies = [], suivent = [], vieux = []; for (const Q of boites(L, () => MUR)) for (const o of Q) (o.q.cl < 0 ? vieux : seule(o.q) ? vraies : suivent).push(o); let der = depart, h = 0; for (const o of vraies) h = max(h, o.etage = etage(o));
  const U = []; for (let k = 0; k <= h; k++) der = enfile(U, vraies.filter(o => o.etage === k), .3, der); return { U, de: attache(L, U, suivent), suivent, vieux };
}

/** Le milieu de la chapelle, et la ligne des échafaudages : de là partent les rayons où l'on se tient. */
const MILIEU = [43.49, 0], ANNEAU = 4.17, COUCHANT = 42.08;
/** Autour d'une pierre de voûte : reculs et hauteurs de l'œil essayés, du plus commode au moins commode. */
const AUTOUR = [[.95, 1.2], [.95, 1.55], [.95, .9], [.6, 1.35], [1.05, .5], [.6, 1.8], [1.3, 1.6], [1.15, .1], [.35, 1.5], [1.4, .8], [1.1, -.3]], PRES = .32;
/** Carré de la distance de l'origine à la face posée en a, de côtés b et e. */
function loin(ax, ay, az, bx, by, bz, ex, ey, ez) {
  const bb = bx * bx + by * by + bz * bz, be = bx * ex + by * ey + bz * ez, ee = ex * ex + ey * ey + ez * ez, ab = ax * bx + ay * by + az * bz, ae = ax * ex + ay * ey + az * ez, D = bb * ee - be * be, d2 = (u, v) => { const x = ax + u * bx + v * ex, y = ay + u * by + v * ey, z = az + u * bz + v * ez; return x * x + y * y + z * z; };
  if (D > 1e-12) { const u = (be * ae - ee * ab) / D, v = (be * ab - bb * ae) / D; if (u >= 0 && v >= 0 && u + v <= 1) return d2(u, v); }
  const c = bb - 2 * be + ee, w = c > 0 ? clamp((ab + bb - ae - be) / c, 0, 1) : 0; return min(d2(bb > 0 ? clamp(-ab / bb, 0, 1) : 0, 0), d2(0, ee > 0 ? clamp(-ae / ee, 0, 1) : 0), d2(1 - w, w));
}
/** D'où l'on pose la pierre o : l'œil (p), un bon mètre devant elle, du côté du vide, les pieds sur le plancher de son étage (y).
 *  Pour la voûte, on est dessus, debout sur le cintre ; pour le toit, sur les dalles déjà posées. */
export function poste(o) {
  const [x, y, z] = o.c, dx = x - MILIEU[0], dz = z - MILIEU[1], d = hypot(dx, dz), a = d > .25 ? atan2(dx, dz) : 1.57, ux = sin(a), uz = cos(a), en = (e, h, s = 1) => { const p = [x + ux * e * s, y + h, z + uz * e * s]; return { p, y: p[1] - 1.6, v: [x, y, z], a: atan2(p[0] - x, p[2] - z) }; };
  if (o.fam === TOIT) return en(.95, 1.25); if (o.fam) return en(.85, 1.2, -1);
  const s = plancher(o.etage), h = clamp(o.hi[1] + .72, s + 1.10, s + (o.etage === HAUT ? 2.7 : 1.75)); if (o.ouest) return { p: [min(x - 1.25, COUCHANT) - (o.etage ? 0 : .3), h, z], y: s, v: [x, y, z], a: -Math.PI / 2 };
  const g = max(o.hi[0] - o.lo[0], o.hi[1] - o.lo[1], o.hi[2] - o.lo[2]), r = clamp(d + 1.15 + .4 * max(0, g - .6), ANNEAU, o.etage ? 5.2 : 5.8); /* les grosses, on les pose de plus loin */ return { p: [MILIEU[0] + ux * r, h, MILIEU[1] + uz * r], y: s, v: [x, y, z], a };
}

/** Les cintres dont ces pierres ont besoin : pour chaque arc du modèle, le rang de la première pierre qui passe sa naissance. */
export function cintres(L, U) {
  return L.flatMap(({ p, part }, i) => part.forms.map(f => {
    const q = o => o.i === i && (f.kind === 'voute' ? o.fam === NERF : !o.fam && o.q.f.ox === f.f.ox && o.q.f.oz === f.f.oz && o.q.f.sx === f.f.sx && o.q.s1 > f.A.s - f.A.a - .5 && o.q.s0 < f.A.s + f.A.a + .5 && o.q.y1 > f.A.ys + .05 && o.q.y0 < f.A.apex + .7), r = U.findIndex(q);
    const co = cos(p.ang), si = sin(p.ang), [x, y, z] = f.kind === 'voute' ? [f.key.x, f.ys + 1, f.key.z] : [f.f.ox + f.f.sx * f.A.s, f.A.ys, f.f.oz + f.f.sz * f.A.s]; return { f, i, r, genre: f.kind === 'voute' ? 'voute' : f.A.a > 1 ? 'arc' : 'baie', c: [co * x + si * z + p.x, y + p.y, co * z - si * x + p.z], a: f.kind === 'voute' ? 0 : f.A.a };
  })).sort((a, b) => a.r - b.r);
}

/** Les pierres d'un ouvrage du monde : on en prend une, on la pose, et elle se voit. */
export class Carriere {
  /** o : un pan de mur (pan.js) : ses pièces L, déjà taillées pour lui, d'où l'on pose (poste), et ce qu'il faut pour ranger. Rien : tout l'ouvrage id. */
  constructor(M, id, o = null) {
    this.M = M; this.id = id; const B = M.B, L = this.L = o ? o.L : B.by[id]; if (!o) for (const it of L) if (it.part.serre) B.refais(it.part, it.p); /* une pièce resserrée se retaille */
    const { U, de, suivent, vieux = [] } = o ? rangerPan(L, o) : ranger(L), N = this.N = U.length; this.poste = o?.poste || poste; this.U = U; this.suite = U.map((_, i) => i); this.n = 0; this.pris = new Set(); this.la = new Uint8Array(N);
    this.F = cintres(L, U); if (o) this.F = this.boise(o); for (const c of this.F) c.w = M.W.forms.find(f => f.it === L[c.i] && f.une === c.f);
    // à chaque pierre ses sommets et ses faces
    /* en main : la pierre et ses moulures ; le blocage qu'elle enferme se met en place avec elle, mais ne se porte pas */ const enMain = L.map(it => new Uint8Array(it.part.loc.length)); for (const o of U) enMain[o.i][o.k] = 1; for (const s of suivent) { const o = U[de[s.i][s.k]]; if (o.i !== s.i || o.fam !== s.fam || min(s.q.s1 - s.q.s0, s.q.y1 - s.q.y0, s.q.d1 - s.q.d0) < .03) continue; if (s.q.hote === o.k || s.lo.every((v, a) => v > o.lo[a] - .09 && s.hi[a] < o.hi[a] + .09)) enMain[s.i][s.k] = 1; }
    const V0 = []; this.V = U.map(() => []); this.T = U.map(() => []); this.tM = U.map(() => []); L.forEach((it, i) => { const g = it.part.geo, id = it.part.sid, I = g.index.array; for (let v = 0; v < id.length; v++) { const s = de[i][id[v]]; if (s < 0) g.attributes.aOrder.array[v] = 1; /* déjà là */ else this.V[s].push(i, v); } for (let t = 0; t < I.length; t += 3) { const k = id[I[t]], s = de[i][k]; if (s < 0) { (V0[i] ||= new Map()).has(k) ? V0[i].get(k).push(t) : V0[i].set(k, [t]); continue; } if (U[s].i !== i) continue; this.T[s].push(t); if (enMain[i][k]) this.tM[s].push(t); } }); this.ordonne(0, N - 1);
    /* celles d'avant, tout autour : elles peuvent cacher la vue */ this.vieux = vieux.filter(q => U.some(u => q.lo.every((v, a) => v < u.hi[a] + 1.6 && q.hi[a] > u.lo[a] - 1.6))).map(q => ({ i: q.i, lo: q.lo, hi: q.hi, T: V0[q.i]?.get(q.k) || [] })); this.fond = vieux.length > 0;
  }
  /** Dresse les cintres d'un pan, à la place de ceux de l'ouvrage : un par arc que le joueur ferme ; ensemble : un seul pour des arcs l'un dans l'autre ; tot : avant la première pierre. */
  boise({ ensemble, tot, bois }) {
    const W = this.M.W; let F = this.F.filter(f => f.r >= 0 && (!bois || bois(f.f))); this.autres = W.forms.filter(f => this.L.includes(f.it)); for (const f of this.autres) f.tenu = 0; const n = W.forms.length; this.L.forEach((it, i) => { const G = F.filter(f => f.i === i).map(f => f.f); it.part.forms = ensemble ? G.sort((a, b) => a.A.a - b.A.a) : G; it.part.ensemble = !!ensemble; if (G.length) W.addForm(it); }); this.miens = W.forms.slice(n);
    if (ensemble && F.length) F = [{ ...F.find(f => f.f === this.L[F[0].i].part.forms[0]), r: min(...F.map(f => f.r)), a: max(...F.map(f => f.a)), genre: 'arc' }]; if (tot) for (const f of F) f.r = 0; return F;
  }
  /** Écrit dans le modèle la place des pierres de rang a à b. */
  ordonne(a, b) { const vu = new Set(); for (let r = a; r <= b; r++) { const V = this.V[this.suite[r]], o = round((r + .5) / this.N * TOUT * 65535); for (let q = 0; q < V.length; q += 2) { this.L[V[q]].part.geo.attributes.aOrder.array[V[q + 1]] = o; vu.add(V[q]); } } for (const i of vu) this.L[i].part.geo.attributes.aOrder.needsUpdate = true; }
  /** Ce qui porte la pierre s : celles de dessous. */
  dessous(s) { const o = this.U[s]; if (!o.sous) { o.sous = []; for (let u = 0; u < s; u++) { const q = this.U[u]; if (q.hi[0] > o.lo[0] + .02 && q.lo[0] < o.hi[0] - .02 && q.hi[2] > o.lo[2] + .02 && q.lo[2] < o.hi[2] - .02 && q.lo[1] < o.lo[1] && q.hi[1] > o.lo[1] - .12) o.sous.push(u); } } return o.sous; }
  /** Les n premières sont déjà en place. */
  commence(n) { this.n = n; for (let p = 0; p < n; p++) this.la[this.suite[p]] = 1; }
  /** Peut-on poser la pierre s : ce qui la porte est-il là ? */
  tient(s) { return this.dessous(s).every(u => this.la[u]); }
  /** Prend la prochaine pierre à poser, avant le rang fin. loin : [x, z], là où quelqu'un travaille déjà ; on en choisit une un peu plus loin. */
  prend(fin, loin = null) {
    const S = this.suite, libre = p => !this.pris.has(S[p]), porte = p => { const D = this.dessous(S[p]); for (let q = this.n; q < p; q++) if (D.includes(S[q])) return false; return true; }; let b = -1;
    for (let p = this.n; p < min(fin, this.n + (loin ? 22 : 5)); p++) if (libre(p) && porte(p)) { if (b < 0) b = p; const c = this.U[S[p]].c; if (!loin || hypot(c[0] - loin[0], c[2] - loin[1]) > 1.9) { b = p; break; } }
    if (b < 0) for (let p = this.n; p < fin && b < 0; p++) if (libre(p)) b = p; if (b < 0) return -1; this.pris.add(S[b]); return S[b];
  }
  rend(s) { this.pris.delete(s); }
  /** D'où l'on pose la pierre s : là où rien ne la cache, ni un mur, ni le bois d'un cintre, au plus près de la place der qu'on quitte. */
  oeil(s, der = null) { const G = this.cherche(s, der); for (; ;) { const r = G.next(); if (r.done) return r.value; } }
  /** La même chose, une place à la fois : entre deux, on rend la main. */
  *cherche(s, der = null) {
    const o = this.U[s], Q = this.poste(o), [x, y, z] = o.c, E = [Q.p], sol = o.fam ? 0 : Q.y, d = hypot(Q.p[0] - x, Q.p[2] - z), a0 = Q.a, tour = (a, l, h) => E.push([x + sin(a) * l, y + h, z + cos(a) * l]);
    if (o.fam) for (const [l, h] of AUTOUR) for (const a of [0, .8, -.8, 1.57, -1.57, 2.4, -2.4, 3.14]) tour(a0 + a, l, h); else for (const [a, h] of [[.45, 0], [-.45, 0], [0, .35], [.45, .35], [-.45, .35], [.9, .1], [-.9, .1], [0, .7], [.9, .5], [-.9, .5]]) tour(a0 + a, d, min(Q.p[1] - y + h, sol + 2.75 - y));
    let b = Q.p, bs = 1e9; const W = E.map((p, i) => [p, i * .04 + (der ? min(3, hypot(p[0] - der[0], p[1] - der[1], p[2] - der[2])) * .35 : 0)]).sort((a, b) => a[1] - b[1]); for (const [p, l] of W) { if (l >= bs) break; const n = this.gene(p, o, (bs - l) / 3); if (l + n * 3 < bs) { bs = l + n * 3; b = p; } yield; } return b === Q.p ? Q : { ...Q, p: b, a: atan2(b[0] - x, b[2] - z) };
  }
  /** Les faces d'une pierre, dans le chantier : centre, normale, aire ; les plus grandes d'abord. */
  faces(s) {
    if (this.fs === s) return this.fF; const it = this.L[this.U[s].i], g = it.part.geo, P = g.attributes.position.array, I = g.index.array, co = cos(it.p.ang), si = sin(it.p.ang), M = v => [co * v[0] + si * v[2], v[1], co * v[2] - si * v[0]], F = [];
    for (const t of this.T[s]) { const [a, b, c] = [0, 1, 2].map(k => { const v = I[t + k] * 3; return [P[v], P[v + 1], P[v + 2]]; }), u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = hypot(...n); if (l < .004) continue; const m = M([0, 1, 2].map(i => (a[i] + b[i] + c[i]) / 3)); F.push({ c: [m[0] + it.p.x, m[1] + it.p.y, m[2] + it.p.z], n: M(n.map(v => v / l)), a: l / 2 }); }
    this.fs = s; return this.fF = F.sort((a, b) => b.a - a.a).slice(0, 24);
  }
  /** Ce qui est à portée de regard autour de la pierre o : les pierres déjà posées, et du bois des cintres les seules faces proches. */
  autour(o) {
    if (this.as === o.rang && this.an === this.n) return this.aL; const R = 2.2, A = []; for (let r = 0; r < this.n; r++) { const u = this.U[this.suite[r]]; if (o.c.every((v, i) => u.lo[i] < v + R && u.hi[i] > v - R)) A.push({ u, geo: this.L[u.i].part.geo, T: this.T[this.suite[r]] }); } for (const u of this.vieux) if (o.c.every((v, i) => u.lo[i] < v + R && u.hi[i] > v - R)) A.push({ u, geo: this.L[u.i].part.geo, T: u.T });
    for (const f of this.F) if (f.w?.tenu > .01) { const { p } = this.L[f.i], co = cos(p.ang), si = sin(p.ang), geo = f.w.m.geometry, P = geo.attributes.position.array, I = geo.index.array, dx = o.c[0] - p.x, dz = o.c[2] - p.z, q = [co * dx - si * dz, o.c[1] - p.y, co * dz + si * dx], T = []; T.i = f.i; for (let t = 0; t < I.length; t += 3) { let ok = 1; for (let a = 0; a < 3 && ok; a++) { const x = P[I[t] * 3 + a], y = P[I[t + 1] * 3 + a], z = P[I[t + 2] * 3 + a]; if (min(x, y, z) > q[a] + R || max(x, y, z) < q[a] - R) ok = 0; } if (ok) T.push(t); } if (T.length) A.push({ geo, T }); }
    this.as = o.rang; this.an = this.n; return this.aL = A;
  }
  /** Ce qui gêne la vue de p vers la pierre o : jusqu'à 3 selon la part cachée des faces qu'elle nous tourne, 2 par chose collée au visage. On s'arrête à assez. */
  gene(p, o, assez = 1e9) {
    const B = this.faces(o.rang).filter(f => (p[0] - f.c[0]) * f.n[0] + (p[1] - f.c[1]) * f.n[1] + (p[2] - f.c[2]) * f.n[2] > .25 * hypot(p[0] - f.c[0], p[1] - f.c[1], p[2] - f.c[2])).slice(0, 6).map(f => f.c), pas = 3 / B.length; if (!B.length) return 3;
    const lo = [0, 1, 2].map(i => min(p[i], ...B.map(b => b[i]))), hi = [0, 1, 2].map(i => max(p[i], ...B.map(b => b[i]))), vu = B.map(() => 0); let n = 0;
    const V = this.L.map(it => { const co = cos(it.p.ang), si = sin(it.p.ang), v = (x, y, z) => [co * x - si * z, y, co * z + si * x]; return { q: v(p[0] - it.p.x, p[1] - it.p.y, p[2] - it.p.z), D: B.map(b => v(b[0] - p[0], b[1] - p[1], b[2] - p[2])) }; });
    /** Un solide, donné par ses faces : touche-t-il l'œil ? coupe-t-il les regards ? */
    const solide = (geo, T, { q, D }) => { const P = geo.attributes.position.array, I = geo.index.array, N = T ? T.length : I.length / 3; let pres = 0;
      for (let u = 0; u < N; u++) { const t = T ? T[u] : u * 3, a = I[t] * 3, b = I[t + 1] * 3, e = I[t + 2] * 3, ax = P[a] - q[0], ay = P[a + 1] - q[1], az = P[a + 2] - q[2], bx = P[b] - P[a], by = P[b + 1] - P[a + 1], bz = P[b + 2] - P[a + 2], ex = P[e] - P[a], ey = P[e + 1] - P[a + 1], ez = P[e + 2] - P[a + 2];
        if (!pres && loin(ax, ay, az, bx, by, bz, ex, ey, ez) < PRES * PRES) { pres = 1; n += 2; }
        for (let j = 0; j < D.length; j++) if (!vu[j]) { const [dx, dy, dz] = D[j], hx = dy * ez - dz * ey, hy = dz * ex - dx * ez, hz = dx * ey - dy * ex, det = bx * hx + by * hy + bz * hz; if (det > -1e-9 && det < 1e-9) continue; const f = 1 / det, w = -(ax * hx + ay * hy + az * hz) * f; if (w < 0 || w > 1) continue; const gx = az * by - ay * bz, gy = ax * bz - az * bx, gz = ay * bx - ax * by, v = (dx * gx + dy * gy + dz * gz) * f; if (v < 0 || w + v > 1) continue; const l = (ex * gx + ey * gy + ez * gz) * f; if (l > 0 && l < .96) { vu[j] = 1; n += pas; } }
        if (n >= assez) return; } };
    for (const { u, geo, T } of this.autour(o)) { if (n >= assez) break; let ok = 1; if (u) for (let i = 0; i < 3; i++) if (u.lo[i] > hi[i] + PRES || u.hi[i] < lo[i] - PRES) ok = 0; if (ok) solide(geo, T, V[u ? u.i : T.i]); } return n;
  }
  /** La pierre s est à sa place. */
  pose(s) { const p = this.suite.indexOf(s); this.pris.delete(s); this.la[s] = 1; if (p > this.n) { this.suite.splice(p, 1); this.suite.splice(this.n, 0, s); this.ordonne(this.n, p); } this.n++; }
  /** Montre ce qui est posé ; k < 1 : la dernière descend encore à sa place. */
  montre(k = 1) { const N = this.N, v = (this.n - (1 - k) * .5) / N * TOUT; for (const it of this.L) it.pas = k < 1 ? .5 / N * TOUT : 1e-5; this.M.B.tiens(this.id, it => this.L.includes(it) ? this.n ? v : this.fond ? .2 / N * TOUT : 0 : undefined); }
  /** La pierre s toute seule, autour de son milieu, pour la tenir en main ; a : le cap de sa pièce. */
  forme(s) {
    const o = this.U[s], it = this.L[o.i], g = it.part.geo, I = g.index.array, m = new Map(), J = []; for (const t of this.tM[s]) for (let k = 0; k < 3; k++) { const v = I[t + k]; let j = m.get(v); if (j == null) m.set(v, j = m.size); J.push(j); }
    const h = new THREE.BufferGeometry(), V = [...m.keys()]; for (const q of ['position', 'normal', 'aEdge', 'aInfo']) { const a = g.attributes[q], n = a.itemSize, B = new a.array.constructor(V.length * n); V.forEach((v, j) => { for (let c = 0; c < n; c++) B[j * n + c] = a.array[v * n + c]; }); h.setAttribute(q, new THREE.BufferAttribute(B, n, a.normalized)); }
    const p = it.p, co = cos(p.ang), si = sin(p.ang), X = o.c[0] - p.x, Z = o.c[2] - p.z, c = [co * X - si * Z, o.c[1] - p.y, co * Z + si * X], P = h.attributes.position.array, gr = it.m.matrixWorld.elements[9]; for (let i = 0; i < P.length; i++) P[i] -= c[i % 3];
    { const a = h.attributes.aInfo; for (let i = 0; i < V.length; i++) a.array[i * a.itemSize] = floor((a.array[i * a.itemSize] / 255 + gr * 7.137) % 1 * 255); } /* la même teinte que dans le mur */ h.setIndex(J); h.computeBoundingSphere(); h.computeBoundingBox(); return { g: h, a: p.ang, graine: gr };
  }
  /** La pierre s comme on la porte : bien d'aplomb, en long devant soi, pas plus grosse que deux bras n'en tiennent. demi : ses demi-côtés ; q, p, e : le cap, la place et l'agrandissement qui la remettent dans le mur. */
  porte(s) {
    const o = this.U[s], F = this.forme(s), g = F.g, P = g.attributes.position, N = g.attributes.normal, ang = new THREE.Quaternion().setFromAxisAngle(Y, F.a), T = ang.clone(), v = new THREE.Vector3();
    if (o.fam) { /* un voûtain, une dalle : on les porte à plat */ const L = this.faces(s), r = L[0].n, n = new THREE.Vector3(); for (const f of L) if (f.n[0] * r[0] + f.n[1] * r[1] + f.n[2] * r[2] > .7) n.add(v.set(...f.n).multiplyScalar(f.a)); n.normalize(); if (n.y < 0) n.negate(); T.premultiply(new THREE.Quaternion().setFromUnitVectors(n, Y)); }
    const V = []; for (let i = 0; i < P.count; i++) V.push(v.fromBufferAttribute(P, i).applyQuaternion(T).toArray()); let b = null, bs = 1e9;
    for (let k = 0; k < 60; k++) { const t = k * PI / 60, c = cos(t), i = sin(t), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const [x, y, z] of V) { const w = [c * x + i * z, y, c * z - i * x]; for (let a = 0; a < 3; a++) { if (w[a] < lo[a]) lo[a] = w[a]; if (w[a] > hi[a]) hi[a] = w[a]; } } const A = (hi[0] - lo[0]) * (hi[2] - lo[2]); if (A < bs - 1e-6) { bs = A; b = { t, lo, hi }; } }
    if (b.hi[0] - b.lo[0] < b.hi[2] - b.lo[2]) { const { t, lo, hi } = b; b = { t: t + PI / 2, lo: [lo[2], lo[1], -hi[0]], hi: [hi[2], hi[1], -lo[0]] }; }
    const B = new THREE.Quaternion().setFromAxisAngle(Y, b.t).multiply(T), D = [0, 1, 2].map(a => b.hi[a] - b.lo[a]), c = new THREE.Vector3(...[0, 1, 2].map(a => (b.hi[a] + b.lo[a]) / 2)), e = min(1, LONG / max(...D), Math.cbrt(VOLUME / (D[0] * D[1] * D[2])));
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyQuaternion(B).sub(c).multiplyScalar(e); P.setXYZ(i, v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyQuaternion(B); N.setXYZ(i, v.x, v.y, v.z); }
    g.computeBoundingSphere(); g.computeBoundingBox(); const q = ang.multiply(B.clone().invert()); return { s, g, graine: F.graine, info: [...g.attributes.aInfo.array.slice(0, 4)], demi: D.map(d => d * e / 2), q, p: c.applyQuaternion(q).add(v.set(...o.c)).toArray(), e: 1 / e };
  }
  /** On rend tout au chantier. */
  lache() { const { W, B, P } = this.M; for (const it of this.L) delete it.pas; for (const f of this.F) if (f.w) f.w.tenu = null; if (this.miens) { for (const f of this.miens) P.remove(f.m); W.forms = W.forms.filter(f => !this.miens.includes(f)); for (const f of this.autres) f.tenu = null; } B.tiens(this.id, null); if (this.miens) for (const it of this.L) B.prete(it); }
}
