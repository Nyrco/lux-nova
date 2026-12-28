import * as THREE from 'three';
import { Travail } from './travail.js';
import { Terre, FOSSE, BLOCS, auBord, motteGeo, combleGeo, terreLibre } from '../world/terre.js';
import { Chose, prises, quat } from './objets.js';
import { OEIL, ecart } from './marche.js';
import { hold } from '../world/people.js';
import { GND } from '../world/terrain.js';
import { clamp, damp, lerp } from '../core/util.js';
import { REGLAGES_OUTILS } from '../reglages-outils.js';
const { PI, sin, cos, abs, min, max, hypot, atan2, random, floor } = Math;

// Creuser à la main. Un coup de bêche ôte un bloc de terre, net, là où l'on regarde ; la terre va dans le panier, et le panier sur le tas.
// On creuse ainsi toute la fosse de la chapelle, lit par lit. Le métier ne change pas : ce sont les outils qui deviennent meilleurs, puis les bras plus nombreux.

const LETTRES = ['', 'Un', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six', 'Sept', 'Huit', 'Neuf', 'Dix', 'Onze', 'Douze', 'Treize', 'Quatorze', 'Quinze', 'Seize'], blocs = n => `${LETTRES[n] || n} bloc${n > 1 ? 's' : ''}`;
/** Ce que dure un coup de bêche, en secondes, quand rien ne l'accélère (la somme des gestes de coup()). */
const COUP = 3.62;
/** Les outils du taillandier, d'après js/reglages-outils.js. n : blocs par coup de bêche, ou blocs par panier ; v : durée d'un coup, 1 = COUP. */
export function outillage(r) {
  const nb = (v, a, b) => clamp(+v || a, a, b), prix = o => Math.round(nb(o.prix, 1, 9999)), n = (o, m) => Math.round(nb(o.blocs, 1, m)), v = o => nb(o.secondes, 1, 10) / COUP, vite = (o, avant) => v(o) < v(avant) ? ', et plus vite.' : '.';
  const beche = (type, nom, o, avant) => ({ type, n: n(o, 12), v: v(o), prix: prix(o), nom, dit: `${blocs(n(o, 12))} de terre d’un coup${vite(o, avant)}` });
  return {
    beche: [{ type: 'beche', n: n(r.beche, 12), v: v(r.beche) }, beche('beche1', 'Bêche au fer large', r.becheFerLarge, r.beche), beche('beche2', 'Bêche au fer trempé', r.becheFerTrempe, r.becheFerLarge)],
    panier: [{ type: 'panier', n: n(r.panier, 60) }, { type: 'panier1', n: n(r.grandeCorbeille, 60), prix: prix(r.grandeCorbeille), nom: 'Grande corbeille', dit: `${blocs(n(r.grandeCorbeille, 60))} de terre à chaque voyage.` }, { type: 'brouette', n: n(r.brouette, 60), prix: prix(r.brouette), nom: 'Brouette', dit: `${blocs(n(r.brouette, 60))}, et une roue pour les porter.` }],
  };
}
export const OUTILS = outillage(REGLAGES_OUTILS);
export const outil = (R, k) => OUTILS[k][R.s.outils?.[k] || 0];
/** Combien de blocs un gars qu'on engage met dans son panier. */
const PANIER_AIDE = 6;
const BIAIS = .46, POUSSE = [.30, .22, .13], q1 = new THREE.Quaternion(), YY = new THREE.Vector3(0, 1, 0), e1 = new THREE.Vector3();
let gM = null; const gC = {};
/** La terre dans un panier : c, son échelle ; o, sa place ; h, ce dont elle baisse quand il est vide ; r, sa largeur au fond ; bord, la hauteur où elle tombe. */
const DANS = { panier: { c: [1, 1, 1], o: [0, 0, 0], h: .175, r: .80, bord: .25, larg: .20 }, panier1: { c: [1.32, 1.32, 1.32], o: [0, 0, 0], h: .24, r: .80, bord: .33, larg: .28 }, brouette: { c: [2.05, 1.25, 1.10], o: [.02, .30, 0], h: .10, r: .82, bord: .64, larg: .36 } };
const comble = k => gC[k] ||= (() => { const g = combleGeo(), P = g.attributes.position, d = DANS[k]; for (let i = 0; i < P.count; i++) P.setXYZ(i, P.getX(i) * d.c[0] + d.o[0], P.getY(i) * d.c[1] + d.o[1], P.getZ(i) * d.c[2] + d.o[2]); g.computeBoundingSphere(); g.computeBoundingBox(); return g; })();

/** Remet la terre comme on l'a laissée. */
export function terrain(R, plein = 0) { const f = R.s.fosse, t = R.suit(new Terre(R.M, plein ? '9'.repeat(200) : f?.l || '', plein ? BLOCS : f?.v || 0)); R.terre = t; R.chaque(dt => t.maj(min(dt, .05))); return t; }

const PELLE = l => ({ d: { g: [0, 1.12, 0], ax: [1, 0, 0], dn: [.1, -.35, 1] }, g: { g: [0, lerp(.80, .56, l), 0], ax: [0, 1, 0] } });
/** La bêche en main, et la motte qu'elle porte. */
class Beche {
  constructor(R, type, gros = 1) { this.R = R; this.type = type; this.gros = gros; this.o = R.chose(type); this.mo = R.suit(new Chose(R.M, gM ||= motteGeo(9, .116, .066, .130, 14, 9, -.55, 1.6), terreLibre())); this.mo.montre(false); this.x = 0; this.y = 0; this.z = 0; this.a = 0; this.rx = -.3; this.ro = 0; this.l = 0; this.k = 0; this.bas = 1; this.pret = false; }
  /** La pointe en (x, y, z), le manche vers le joueur : a, l'angle ; rx, la pente ; ro, le tour du manche. */
  met(x, y, z, a, rx, ro = 0) { this.x = x; this.y = y; this.z = z; this.a = a; this.rx = rx; this.ro = ro; this.pret = true; }
  pose() { const o = this.o, q = quat(this.rx, this.a + PI, 0).multiply(q1.setFromAxisAngle(YY, this.ro)); o.montre(true).oriente(this.x, this.y, this.z, q); if (this.k > .01) { const e = o.m.matrixWorld.elements, u = .165, v = .062, g = this.k * this.gros; this.mo.montre(true).oriente(e[12] + e[4] * u + e[8] * v, e[13] + e[5] * u + e[9] * v, e[14] + e[6] * u + e[10] * v, q.multiply(q1.setFromAxisAngle(e1.set(1, 0, 0), PI / 2)), e1.set(g, g, g)); } else this.mo.montre(false); return prises(o, PELLE(this.l)); }
  cache() { this.o.montre(false); this.mo.montre(false); this.pret = false; }
  ote() { this.R.jette(this.o); this.R.jette(this.mo); }
}

/** Le panier que l'on remplit : l'osier, ou la brouette, et la terre qui monte dedans. */
class Panier {
  constructor(R, type, e = 0) { this.R = R; this.type = type; this.d = DANS[type]; this.p = R.chose(type); this.t = R.suit(new Chose(R.M, comble(type), terreLibre())); this.e = e; this.x = this.y = this.z = this.a = 0; }
  pose(x, y, z, a = this.a) { this.x = x; this.y = y; this.z = z; this.a = a; return this.oriente(x, y, z, quat(0, a, 0)); }
  oriente(x, y, z, q) { const e = clamp(this.e), d = this.d; this.p.oriente(x, y, z, q); const n = e1.set(0, 1, 0).applyQuaternion(q), b = -(1 - e) * d.h - .012 * (1 - e), l = lerp(d.r, 1, e); this.t.montre(e > .02).oriente(x + n.x * b, y + n.y * b, z + n.z * b, q, e1.set(l, 1, l)); return this; }
  niveau(e) { this.e = e; return this.pose(this.x, this.y, this.z, this.a); }
  get haut() { return this.y + this.d.bord * (.25 + .75 * this.e); }
  ote() { this.R.jette(this.p); this.R.jette(this.t); }
}
/** Un panier plein, qu'on pose, qu'on prend, qu'on porte. q : les blocs qu'il contient. */
class Plein extends Chose { constructor(M, type, q) { super(M, type); this.q = q; this.t = new Chose(M, comble(type), terreLibre()); this.t.m.matrixWorld = this.m.matrixWorld; this.t.m.ws = this.m.ws; } montre(b) { this.t.montre(b); return super.montre(b); } ote() { this.t.ote(); super.ote(); } }

/** Une motte lancée vers un panier : elle y tombe. */
const lance = (t, x, y, z, pan, s, T = .5) => { const a = random() * 6.28, r = random() * pan.d.larg * .6, X = pan.x + cos(a) * r, Z = pan.z + sin(a) * r, Y = pan.haut; t.jette(x, y, z, (X - x) / T, (Y - y) / T + 4.9 * T, (Z - z) / T, s, { x: pan.x, z: pan.z, r: pan.d.larg + .06, y: Y }); };

// ── Un coup de bêche ─────────────────────────────────────────────────────────
/** Ôte les blocs L, du début à la fin. pan : le panier où va la terre, rempli de e0 à e1. */
async function coup(R, B, L, pan, e0, e1_, v) {
  const M = R.M, m = R.Ma, t = R.terre, [cx, cz] = t.centre(L[0]), a0 = atan2(m.x - cx, m.z - cz), d0 = hypot(m.x - cx, m.z - cz), pr = min(.14, max(0, d0 - .8)), x = cx + sin(a0) * pr, z = cz + cos(a0) * pr, a = atan2(m.x - x, m.z - z), D = clamp(hypot(m.x - x, m.z - z), .80, 1.10), g = GND + t.haut(x, z), s = sin(a), c = cos(a);
  let q = { x: x + s * D, z: z + c * D }; if (!m.libre(q.x, q.z, m.hauteur(q.x, q.z))) q = { x: m.x, z: m.z }; const sol = M.C.ground(q.x, q.z), op = t.enleve(L, a), oe = [q.x, sol + OEIL - .08, q.z], vu = [x, g + .06, z]; m.fige(oe, vu, .40 * v);
  const f = m.fixe, regard = (T, p, w) => { const p0 = f.p.slice(), v0 = f.v.slice(); return R.anime(T * v, k => { for (let i = 0; i < 3; i++) { f.p[i] = lerp(p0[i], p[i], k); f.v[i] = lerp(v0[i], w[i], k); } }); };
  const vers = (T, o, fn) => { const d = { x: B.x, y: B.y, z: B.z, a: B.a, rx: B.rx, ro: B.ro, l: B.l }, da = o.a == null ? 0 : ecart(B.a, o.a); return R.anime(T * v, k => { for (const i in o) if (i !== 'a') B[i] = lerp(d[i], o[i], k); B.a = d.a + da * k; fn?.(k); }); };
  try {
    // la lame se pose, et le pied la pousse en deux fois
    await vers(.40, { x: x + s * .06, y: g + .015, z: z + c * .06, a: a + BIAIS, rx: -.38, ro: 0, l: 0 }); R.J.son('lame'); await R.attend(.07 * v); const y0 = B.y; regard(.30, [oe[0] - s * .03, oe[1] - .06, oe[2] - c * .03], vu); await vers(.30, { y: y0 - .10, x: x + s * .045, z: z + c * .045 }); R.J.son('enfonce'); M.shake = .03; await R.attend(.08 * v); await vers(.32, { y: y0 - .21, x: x + s * .02, z: z + c * .02 }); R.J.son('enfonce'); M.shake = .05; await R.attend(.08 * v);
    // on tire le manche à soi : tout le bloc se détache
    let nb = 0; const N = 9 + L.length * 5, eclat = k => { for (const n = k * N; nb < n; nb++) { const [bx, bz] = t.centre(L[nb % L.length]), u = (random() - .5) * .5, w = (random() - .5) * .5; lance(t, bx + u, g + .06, bz + w, pan, .016 + random() * .028, .42 + random() * .16); } }; regard(.55, [oe[0], oe[1], oe[2]], vu); R.J.son('motte'); M.fx.puff(cx, g + .05, cz, .34 + .06 * L.length, POUSSE, [0, .18, 0], 1);
    await vers(.55, { a: a + .10, rx: -.98, y: y0 - .125, x: x - s * .02, z: z - c * .02, l: .55 }, k => { op.va(k * .62); B.k = clamp(k * 1.7 - .1); eclat(clamp(k * 2 - 1) * .4); });
    await vers(.42, { y: g + .40, rx: -1.16, x: x + s * .05, z: z + c * .05, l: 1 }, k => { op.va(.62 + .38 * k); eclat(.4 + .6 * k); }); op.fini();
    // on la porte au-dessus du panier, et elle glisse de la lame
    const P = [pan.x, pan.haut, pan.z], ab = atan2(q.x - P[0], q.z - P[2]), sb = sin(ab), cb = cos(ab); regard(.48, [oe[0], oe[1], oe[2]], [P[0], P[1] + .06, P[2]]); await vers(.48, { x: P[0] - sb * .15, y: P[1] + .30, z: P[2] - cb * .15, a: ab, rx: -1.28 }); R.J.son('versee'); let n2 = 0; const E = () => B.o.m.matrixWorld.elements;
    await vers(.56, { ro: 1.55, y: P[1] + .26 }, k => { const w = clamp(k * 1.35 - .25); B.k = (1 - w) ** .5 * (w < .98 ? 1 : 0); pan.niveau(lerp(e0, e1_, clamp(w * 1.1 - .1))); for (const n = w * 12; n2 < n; n2++) { const e = E(), u = .05 + random() * .24, r = (random() - .5) * .12; lance(t, e[12] + e[4] * u + e[0] * r, e[13] + e[5] * u + .02, e[14] + e[6] * u + e[2] * r, pan, .012 + random() * .022, .26); } }); B.k = 0; pan.niveau(e1_); M.fx.puff(P[0], P[1] + .08, P[2], .30, POUSSE, [0, .10, 0], .9);
    // et l'on revient au trou
    regard(.36, [oe[0], sol + OEIL, oe[2]], [lerp(x, P[0], .12), g - .2, lerp(z, P[2], .12)]); await vers(.36, { x: x + s * .10, y: g + .10, z: z + c * .10, a: a + BIAIS, rx: -.52, ro: 0, l: 0 });
  } finally { op.fini(); }
  const w = f.v.slice(); m.defige(q.x, q.z); m.p = clamp(atan2(w[1] - m.y - OEIL, max(.3, hypot(w[0] - m.x, w[2] - m.z))), -1.1, .9);
}

/** Une place pour le panier : près de soi, sur un sol plat, hors du chemin de la bêche. */
function place(R, x, z, r) { const m = R.Ma, t = R.terre, a = atan2(m.x - x, m.z - z); let b = null, bs = 1e9; for (const u of [-.8, .8, -1.05, 1.05, -1.4, 1.4, -1.8, 1.8]) for (const d of [.80 + r, .95 + r, 1.1 + r]) { const X = m.x - sin(a + u) * d, Z = m.z - cos(a + u) * d, h = t.haut(X, Z), pl = abs(t.haut(X + .2, Z) - t.haut(X - .2, Z)) + abs(t.haut(X, Z + .2) - t.haut(X, Z - .2)), e = r > .1 ? .8 : .55; if (hypot(X - x, Z - z) < e) continue; const s = abs(h - (m.y - GND)) * 1.5 + pl * 4 + abs(u) * .3 + (d - .8) * .5 + (u > 0 ? .06 : 0); if (s < bs) { bs = s; b = [X, GND + h, Z]; } } return b || [m.x + cos(a) * .9, m.y, m.z - sin(a) * .9]; }

// ── Vider ────────────────────────────────────────────────────────────────────
/** Vide un panier, ou une brouette : on penche, et le tas monte sous la terre qui tombe. o : ce qu'on porte. */
async function verser(R, o) {
  const M = R.M, m = R.Ma, t = R.terre, roue = o.type === 'brouette', gr = o.type === 'panier1' ? 1.32 : 1, [hx, hz_, a] = t.flanc(m.x, m.z), s = sin(a), c = cos(a), D = roue ? 1.75 : 1.02, X = hx + s * D, Z = hz_ + c * D, x = hx, z = hz_, n = o.q, E = o.m.matrixWorld.elements, p0 = [E[12], E[13], E[14]], pan = new Panier(R, o.type, 1); R.lache(); R.jette(o);
  const sol = M.C.ground(X, Z), dessus = () => GND + t.haut(x, z), V = roue ? 1.9 : 1.25 + .12 * n; m.fige([X, sol + OEIL - .06, Z], [x, max(dessus(), sol) + (roue ? .35 : .2), z], .55); let k = 0, b = 0, j = 0; const A = a + PI, ax = [cos(A + PI / 2), -sin(A + PI / 2)]; // le joueur regarde vers le tas : son cap est A
  R.mainsScene = roue
    ? () => { const r = .06 + .46 * b + j * .03, w = [X - s * 1.72 - s * .93, sol + .27, Z - c * 1.72 - c * .93], q = quat(0, A + PI / 2, -r), dx = -.93 * cos(r) + -.27 * sin(r), dy = .93 * sin(r) - .27 * cos(r); pan.oriente(w[0] + ax[0] * dx, w[1] + dy, w[2] + ax[1] * dx, q); return prises(pan.p, { d: { g: [-1.22, .628, .303], ax: [1, 0, 0], dn: [0, 1, 0] }, g: { g: [-1.22, .628, -.303], ax: [1, 0, 0], dn: [0, 1, 0] } }); }
    : () => { const u = [x + s * .28, max(dessus() + .32, sol + .80) + j * .03, z + c * .28]; pan.oriente(lerp(p0[0], u[0], k), lerp(p0[1], u[1], k), lerp(p0[2], u[2], k), quat(-b * 2.1, a, 0)); const g = .215 * gr, h = .19 * gr; return prises(pan.p, { ouv: 1, d: { g: [g, h, 0], ax: [0, .2, 1], dn: [-1, .1, 0] }, g: { g: [-g, h, 0], ax: [0, .2, 1], dn: [1, .1, 0] } }); };
  try {
    await R.anime(roue ? .35 : .55, u => { k = u; }); const op = t.verse(x, z, n); let nb = 0, q = 0; const N = 26 + n * 4, levre = () => { const e = pan.p.m.matrixWorld.elements; return roue ? [e[12] + e[0] * .62 + e[4] * .5, e[13] + e[1] * .62 + e[5] * .5, e[14] + e[2] * .62 + e[6] * .5] : [e[12] + e[4] * .26 * gr - s * .10, e[13] + e[5] * .26 * gr - .02, e[14] + e[6] * .26 * gr - c * .10]; };
    R.J.son('versee'); const ch = R.chaque(dt => { if ((q -= dt) < 0 && b > .45 && pan.e > .05) { q = .40; R.J.son('versee'); M.fx.puff(x + (random() - .5) * .3, dessus() + .06, z + (random() - .5) * .3, .24, POUSSE, [0, .10, 0], .8); } });
    await R.anime(V, u => { b = min(1, .5 * min(1, u * 3.2) + .5 * u); const v = clamp((b - .42) / .55); pan.e = 1 - v; op.va(v); for (const n = v * N; nb < n; nb++) { const l = levre(), w = (random() - .5) * .26 * gr; t.jette(l[0] + c * w, l[1], l[2] - s * w, -s * (.25 + random() * .5) + (random() - .5) * .3, -.3 - random() * .5, -c * (.25 + random() * .5) + (random() - .5) * .3, .011 + .030 * random() ** 2); } }, false);
    ch(); await R.anime(.10, u => { j = -u; }); R.J.son('lame'); await R.anime(.12, u => { j = u - 1; }); op.fini(); await R.anime(.35, u => { b = 1 - u; k = 1 - .3 * u; });
  } finally { R.mainsScene = null; } pan.ote(); m.defige(m.x, m.z);
}

// ── La fosse, d'un bout à l'autre ────────────────────────────────────────────
const [TX, TZ] = FOSSE.tas;
export class Fouille extends Travail {
  constructor(R, id, D) { super(R, id, D); this.suite = 1; /* d'un coup de bêche au suivant, la tablette ne bouge pas */ const F = this.F = R.s.fosse ||= { l: '', v: 0, b: 0 }; let n = 0; for (const c of F.l) n += +c || 0; F.v = min(F.v, n); F.b = min(F.b, n - F.v); this.t.f = [n, F.v]; this.d = [n, F.v]; }
  get cap() { return outil(this.R, 'panier').n; }
  /** Combien de blocs attendent, dans des paniers pleins. */
  get pleins() { return this.st[0].reduce((s, o) => s + o.q, 0); }
  peut(j) { if (j) return this.st[0].length > 0; return this.t.f[0] < this.N && this.R.terre.bloc(TX, TZ) >= 0 && this.pleins + this.F.b < max(4 * this.cap, 24); }
  pose() {
    const R = this.R, D = this.D; D.pose(R, this); let q = this.t.f[0] - this.F.v - this.F.b; for (let i = 0; q > 0; i++) { const n = min(q, this.cap), x = 41.3, z = 3.4 - i * .8; q -= n; this.pose1(new Plein(R.M, outil(R, 'panier').type, n), x, z, i); }
    for (const id of this.t.eq) { const a = D.aides.find(q => q.id === id); if (a) this.loge(a); } this.reste();
  }
  pose1(o, x, z, a = 0) { this.R.suit(o); o.pose(x, GND + this.R.terre.haut(x, z), z, a); this.st[0].push(o); this.sale = 1; return o; }
  loge(a) { const A = this.R.qui(a.id), i = this.eq.length, p = a.j ? [TX - 2.2 + i, TZ - 3.4] : [43.6 + i * 1.6, 5.2]; A.la = false; A.pose(p[0], p[1], [45, 0]); A.salue = 0; this.eq.push({ a, A }); return A; }
  /** Ce qui suit le sol : les paniers posés descendent avec lui. */
  suis(dt) { const t = this.R.terre; if (!t || t.mort) return; for (const o of this.st[0]) { const y = GND + t.haut(o.x, o.z); if (abs(y - o.y) > .004) o.pose(o.x, damp(o.y, y, 9, dt), o.z, o.a); } const p = this.pan; if (p && !this.occ) { const y = GND + t.haut(p.x, p.z); if (abs(y - p.y) > .004) p.pose(p.x, damp(p.y, y, 9, dt), p.z); } }

  // ── Ce que le joueur peut faire ────────────────────────────────────────────
  /** Près de la fosse, et les mains libres. */
  get surPlace() { const m = this.R.Ma; return auBord(m.x, m.z) < 1.7; }
  /** Les blocs que la bêche prendrait maintenant : devant soi, à portée. */
  vise(px, pz) {
    const m = this.R.Ma, t = this.R.terre, d = m.dir, l = hypot(d[0], d[2]) || 1e-3; if (px == null) { const r = clamp(d[1] < -.05 ? OEIL / -d[1] * l : 9, .70, 1.15); px = m.x + d[0] / l * r; pz = m.z + d[2] / l * r; } const o = outil(this.R, 'beche'), p = this.pan, G = this.eq.filter(q => !q.a.j && q.c).map(q => [q.c[0], q.c[1], .5]), S = [...(p ? [[p.x, p.z, p.d.larg + .3]] : []), ...this.st[0].map(o => [o.x, o.z, .5]), ...G], prix = c => { const q = hypot(c[0] - m.x, c[1] - m.z); return q > 1.75 ? 99 : q < .5 ? .9 : 0; };
    let sauf = S, b = t.bloc(px, pz, { sauf, prix, loin: 1.5 }); if (b < 0) { sauf = G; b = t.bloc(px, pz, { sauf, prix, loin: 1.5 }); } return b < 0 ? null : t.groupe(b, min(o.n, this.cap - this.F.b), m.x, m.z, sauf);
  }
  /** L'endroit à creuser le plus près d'un point, s'il faut y aller. */
  loin(x, z) { const b = this.R.terre.bloc(x, z); return b < 0 ? null : this.R.terre.centre(b); }
  porteur() { return this.eq.some(q => q.a.j === 1); }
  /** Le panier qu'on vient de remplir, tant qu'on est à côté et que personne ne le porte. */
  get frais() { const o = this.neuf, m = this.R.Ma; return o && !o.mort && this.st[0].includes(o) && !this.porteur() && hypot(o.x - m.x, o.z - m.z) < 2.6 ? o : null; }
  actions(met) {
    const T = this, R = this.R, m = R.Ma, devant = () => { const d = m.dir, l = hypot(d[0], d[2]) || 1; return [m.x + d[0] / l * .9, m.y + .1, m.z + d[2] / l * .9]; };
    if (this.main) { met({ ou: () => { const [x, z] = R.terre.flanc(m.x, m.z); return [x, GND + .35 + R.terre.haut(x, z), z]; }, nom: this.main.o.type === 'brouette' ? 'Vider la brouette' : 'Vider le panier', ic: 'pose', r: this.main.o.type === 'brouette' ? 2.6 : 2.0 }, 1, () => this.vide()); return; }
    met({ ou: () => this.surPlace ? devant() : (this.loin(m.x, m.z) ? [...this.loin(m.x, m.z)].reduce((a, v, i) => i ? [a[0], GND + .2, v] : [v], []) : [0, -99, 0]), nom: 'Bêcher', ic: 'beche', r: 2.4, si: () => this.peut(0) && !this.frais && !this.autre() }, 0, () => this.beche());
    met({ ou: () => { const o = this.frais || this.proche(0); return o ? [o.x, o.y + .2, o.z] : [0, -99, 0]; }, get nom() { return (T.frais || T.proche(0))?.type === 'brouette' ? 'Prendre la brouette' : 'Prendre le panier'; }, ic: 'main', r: 2.0, large: () => !!this.frais, si: () => this.peut(1) }, 1, () => this.saisit());
  }
  /** Regarde-t-on autre chose que la terre : un panier, le tableau, quelqu'un ? */
  autre() { const R = this.R, m = R.Ma, d = m.dir, l = hypot(d[0], d[2]) || 1; for (const c of R.cib) { if (c.j === 0 || c.si && !c.si()) continue; const p = R.centre(c), x = p[0] - m.x, z = p[2] - m.z, h = hypot(x, z); if (h < c.r + .5 && Math.acos(clamp((x * d[0] + z * d[2]) / (h * l || 1), -1, 1)) < .42) return true; } return false; }

  /** Un doigt sur la terre : on y va, et l'on bêche là. */
  touche(q) { if (this.main || auBord(q[0], q[1]) > .3 || !this.peut(0)) return false; const m = this.R.Ma, d = hypot(q[0] - m.x, q[1] - m.z); if (d < 1.5) { this.decide?.(() => this.beche(q)); return true; } const c = this.loin(q[0], q[1]); if (!c) return false; return m.vers(c[0], c[1], { r: 1.0, fin: () => this.decide?.(() => this.beche(c)), vue: 1 }); }
  async beche(ou = null) {
    const R = this.R, m = R.Ma, t = R.terre, F = this.F; let suite = null; if (!ou && !this.vise()) { const d = m.dir, l = hypot(d[0], d[2]) || 1, c = this.loin(m.x + d[0] / l, m.z + d[2] / l); if (!c || !m.vers(c[0], c[1], { r: 1.0 })) return; await R.quand(() => !m.chem); ou = c; }
    R.geste = { act: { nom: 'Bêcher', ic: 'beche' }, agis: () => { suite ||= 1; }, touche: (x, y) => { const p = R.solVise(x, y); if (p && auBord(p[0], p[1]) < .3) suite = p; }}; this.occ = true;
    try {
      for (; ;) {
        const L = ou ? this.vise(ou[0], ou[1]) || this.vise() : this.vise(); ou = null; if (!L?.length) return; t.montre(null); m.arrete(); const o = outil(R, 'beche'), pn = outil(R, 'panier'), c = t.milieu(L), r = pn.type === 'brouette' ? .35 : 0, B = this.B; B.gros = 1 + .16 * (o.n - 1);
        // le panier suit, s'il est resté loin ou s'il gêne
        { const p = this.pan, ici = !p || p.type !== pn.type, d = p ? hypot(p.x - m.x, p.z - m.z) : 9, g = p ? hypot(p.x - c[0], p.z - c[1]) : 9, an = p ? abs(ecart(atan2(m.x - p.x, m.z - p.z), atan2(m.x - c[0], m.z - c[1]))) : 0; if (ici || d > 1.6 + r || d < .5 + r || an > 2.2 || g < p.d.larg + .32) { const b = place(R, c[0], c[1], r), b0 = this.pan; if (ici) { b0?.ote(); this.pan = new Panier(R, pn.type, F.b / pn.n).pose(...b, m.a + .4); } else { const A = [p.x, p.y, p.z]; R.J.son('prend'); R.anime(.5, k => p.pose(lerp(A[0], b[0], k), lerp(A[1], b[1], k) + .16 * sin(k * PI), lerp(A[2], b[2], k))); } } }
        this.d[0] += L.length; await coup(R, B, L, this.pan, F.b / pn.n, (F.b + L.length) / pn.n, o.v); F.b += L.length; F.l = t.texte; this.reste(); this.acheve(0, 1, L.length); R.paie(this.gage(this.E[0]) * L.length); if (F.b >= pn.n) this.ferme(); if (this.fini || !(suite || R.appuie) || !this.peut(0) || this.frais || this.annonce()) return; R.garde(); if (Array.isArray(suite)) ou = suite; suite = null;
      }
    } finally { R.geste = null; this.occ = false; }
  }
  /** Le panier est plein : il attend qu'on le porte. */
  ferme() { const p = this.pan, F = this.F; if (!p || !F.b) return; const o = this.pose1(new Plein(this.R.M, p.type, F.b), p.x, p.z, p.a); F.b = 0; p.ote(); this.pan = null; this.neuf = o; }
  /** Quand il n'y a plus de terre à prendre, un panier à moitié plein part aussi. */
  reste() { const R = this.R; if (this.F.b && this.t.f[0] >= this.N && !this.occ || this.F.b && !this.pan && !this.occ) { const pn = outil(R, 'panier'); if (!this.pan) { const m = R.Ma, z = this.surPlace ? [m.x + .8, m.z] : [41.3, 4.4]; this.pan = new Panier(R, pn.type, this.F.b / pn.n).pose(z[0], GND + R.terre.haut(...z), z[1], .4); } if (this.t.f[0] >= this.N) this.ferme(); } }
  async saisit() { const R = this.R, o0 = this.frais; const o = o0 ? this.st[0].splice(this.st[0].indexOf(o0), 1)[0] : this.sors(0, R.Ma.x, R.Ma.z); if (!o) return; this.neuf = null; this.d[1] += o.q; R.tient(o); this.main = { j: 1, o }; }
  async vide() { const R = this.R, { o } = this.main, q = o.q; this.main = null; await verser(R, o); this.F.v += q; this.acheve(1, 1, q); R.paie(this.gage(this.E[1]) * q); }

  // ── À chaque image ─────────────────────────────────────────────────────────
  tic(dt) {
    super.tic(dt); const R = this.R, m = R.Ma, t = R.terre; if (!t || t.mort || this.fini) { this.B?.cache(); return; } this.suis(dt); this.reste(); const ot = outil(R, 'beche'); if (this.B?.type !== ot.type) { this.B?.ote(); this.B = new Beche(R, ot.type); }
    const B = this.B, sert = this.occ || !this.main && !R.ui.occupe && this.surPlace && this.t.f[0] < this.N; if (!sert) { t.montre(null); if (R.mainsScene === this.mains) R.mainsScene = null; B.cache(); return; } if (!this.occ) t.montre(this.peut(0) && !this.frais && !m.chem ? this.vise() : null);
    this.mains ||= dt => { const B = this.B; if (!this.occ || m.chem || !m.fixe) { const a = m.a, fx = -sin(a), fz = -cos(a), px = m.x + fx * .85, pz = m.z + fz * .85, g = GND + t.haut(px, pz), k = m.mu, y = max(g + .10, m.y + .08) + .22 * k, w = B.pret ? 1 - Math.exp(-14 * dt) : 1; B.met(lerp(B.x, px - fx * (.05 + .12 * k), w), lerp(B.y, y, w), lerp(B.z, pz - fz * (.05 + .12 * k), w), a + BIAIS, damp(B.rx, -.52 - .2 * k, 10, dt), damp(B.ro, 0, 10, dt)); B.l = damp(B.l, .25 * k, 8, dt); B.k = 0; } return B.pose(); }; if (!R.mainsScene) R.mainsScene = this.mains;
  }
  conseil1() {
    const R = this.R, m = R.Ma, A = this.acts, pris = this.porteur(); if (this.main) { const b = this.main.o.type === 'brouette'; return [A[0], b ? 'Videz la brouette sur le tas de terre.' : 'Videz le panier sur le tas de terre.']; }
    const p = A.find(x => x.j === 1); if (this.peut(1) && !pris && (this.frais || !this.peut(0) || this.pleins >= this.cap)) return [p, (this.frais || this.proche(0))?.type === 'brouette' ? 'La brouette est pleine : poussez-la jusqu’au tas.' : 'Le panier est plein : portez-le au tas de terre.'];
    if (this.peut(0)) return [this.surPlace ? 1 : A.find(x => x.j === 0), this.t.f[0] ? 'Creusez toute la fosse, entre les traits, jusqu’au gravier.' : 'Bêchez où vous voulez, entre les traits de chaux.']; if (this.peut(1)) return [p, 'Portez les derniers paniers au tas de terre.']; return null;
  }

  // ── Ceux qu'on engage ──────────────────────────────────────────────────────
  async vie(q) { if (q.a.j) return this.porte(q); return this.creuse(q); }
  /** Une place d'où creuser ce bloc : de plain-pied, à un bon mètre. */
  poste(A, c) { const m = this.R.Ma, t = this.R.terre, h0 = t.haut(c[0], c[1]); let b = null, bs = 1e9; for (let i = 0; i < 16; i++) { const a = i / 16 * 2 * PI, x = c[0] + sin(a) * .98, z = c[1] + cos(a) * .98, y = GND + t.pied(x, z); if (abs(y - GND - h0) > .42 || !m.libre(x, z, y)) continue; const s = hypot(x - A.x, z - A.z) + (hypot(x - m.x, z - m.z) < .8 ? 4 : 0) + this.eq.reduce((s, q) => s + (q.A !== A && hypot(x - q.A.x, z - q.A.z) < .9 ? 4 : 0), 0) + (auBord(x, z) < 0 ? 0 : .3); if (s < bs) { bs = s; b = [x, z]; } } return b; }
  /** Un terrassier : il creuse le lit d'en haut avant de descendre, un bloc à chaque pelletée, et pose ses paniers pleins derrière lui. */
  async creuse(q) {
    const R = this.R, A = q.A, t = R.terre, fin = () => this.fini || R.travail !== this || t.mort || R.P[q.a.id] !== A; let n = 0, pan = null; const range = () => { if (!pan) return; const o = n && this.pose1(new Plein(R.M, 'panier', n), pan.x, pan.z, pan.a); if (o) o.y = pan.y; pan.ote(); pan = null; n = 0; };
    try {
      while (!fin()) {
        const m = R.Ma, sauf = [[m.x, m.z, .75], ...(this.pan ? [[this.pan.x, this.pan.z, .5]] : []), ...(pan ? [[pan.x, pan.z, .4]] : []), ...this.eq.filter(o => o !== q && o.c).map(o => [o.c[0], o.c[1], .8]), ...this.st[0].map(o => [o.x, o.z, .42])], ch = { sauf, prix: (c, i) => t.lit(i) * 5 + t.serre(i) * .45 + max(0, 1.1 - hypot(c[0] - A.x, c[1] - A.z)) * .6 }; let b = this.t.f[0] < this.N ? t.bloc(A.x, A.z, ch) : -1;
        if (b < 0 && this.t.f[0] < this.N && this.t.f[0] > this.N - 14) b = t.bloc(A.x, A.z); if (b < 0 || this.pleins > 60) { q.c = null; if (n && t.bloc(TX, TZ) < 0) range(); if (this.t.f[0] >= this.N) { range(); if (hypot(A.x - 41, A.z - 5.6) > 2 && !A.route) await A.va(40.6, 5.6, { a: [45, 0] }); } A.fait('repos'); await R.attend(.6); continue; }
        const c = q.c = t.centre(b); const d = hypot(c[0] - A.x, c[1] - A.z); if (d < .72 || d > 1.22 || abs(t.pied(A.x, A.z) - t.haut(c[0], c[1])) > .5) { const p = this.poste(A, c); if (!p) { q.c = null; await R.attend(.5); continue; } if (pan && hypot(p[0] - pan.x, p[1] - pan.z) > 2.2) range(); await A.va(p[0], p[1], { a: c }); if (fin()) return; if (!t.libre(b)) continue; }
        A.tourne(c); if (A.p.clip !== 'pelle') { A.fait('pelle', 'SHOVEL'); await R.attend(.25); } if (!pan) { const a = atan2(c[0] - A.x, c[1] - A.z), w = [[.85, 1.05], [.85, -1.05], [.95, 1.7], [.95, -1.7]].map(([r, u]) => [A.x + sin(a + u) * r, A.z + cos(a + u) * r]).sort((u, v) => abs(t.pied(...u) - t.pied(A.x, A.z)) - abs(t.pied(...v) - t.pied(A.x, A.z)))[0]; pan = new Panier(R, 'panier', n / PANIER_AIDE).pose(w[0], GND + t.haut(...w), w[1], a); }
        // la pelle plonge, le bloc part, la terre vole dans le panier
        const u = () => A.p.clip === 'pelle' && A.p.c1 === 'pelle' ? A.p.t1 : 0, pres = () => hypot(R.Ma.x - A.x, R.Ma.z - A.z) < 14; await R.quand(() => fin() || u() < .17); await R.quand(() => fin() || u() >= .17); if (fin()) return; if (!t.libre(b)) continue; this.d[0]++; const op = t.enleve([b], atan2(A.x - c[0], A.z - c[1])); if (pres()) R.J.son('enfonce', [A.x, A.y, A.z]);
        await R.quand(() => { const k = u(); op.va(clamp((k - .17) / .30)); return fin() || k > .60 || k < .17; }); op.fini(); this.F.l = t.texte; if (fin()) return; if (!pan) continue; for (let i = 0; i < 9; i++) t.jette(pan.x + (random() - .5) * .3, pan.haut + .42 + random() * .15, pan.z + (random() - .5) * .3, (random() - .5) * .3, -.3, (random() - .5) * .3, .010 + random() * .018, { x: pan.x, z: pan.z, r: .22, y: pan.haut }); pan.pose(pan.x, GND + t.haut(pan.x, pan.z), pan.z); pan.niveau(++n / PANIER_AIDE); this.acheve(0, 0, 1); if (n >= PANIER_AIDE) range();
      }
    } catch (x) { if (!x?.fin) throw x; }
  }
  /** Quelqu'un qui porte : le panier plein le plus proche, jusqu'au tas, et retour. */
  async porte(q) {
    const R = this.R, A = q.A, t = R.terre, fin = () => this.fini || R.travail !== this || t.mort || R.P[q.a.id] !== A;
    try {
      while (!fin()) {
        if (!this.st[0].length) { const [x, z] = [TX - 2.6, TZ - 2.9]; if (hypot(A.x - x, A.z - z) > 1.5) await A.va(x, z, { a: [45, 0], vite: 1 }); A.fait('repos'); await R.quand(() => fin() || this.st[0].length > 0); await R.attend(.3); continue; }
        const it = this.sors(0, A.x, A.z); this.d[1] += it.q; if (it === this.neuf) this.neuf = null; const b = R.Ma.abord(it.x, it.z, .55, 2.4) || [it.x, it.z]; await A.va(b[0], b[1], { a: [it.x, it.z], vite: 1 }); if (fin()) return; const roue = it.type === 'brouette', [x, z] = t.flanc(A.x, A.z), a = atan2(x - TX, z - TZ), D = roue ? 1.9 : .85, P = R.Ma.abord(x + sin(a) * D, z + cos(a) * D) || [x, z], va = A.va(P[0], P[1], { a: [TX, TZ], porte: roue ? 'BROUETTE' : 'BEAM' }); hold(A.p, 0);
        const suit = R.chaque(() => { const s = sin(A.p.a), c = cos(A.p.a); if (roue) it.pose(A.x + s * 1.5, A.y, A.z + c * 1.5, A.p.a - PI / 2, 0, 0); else it.pose(A.x + s * .38, A.y + .80 * A.p.s, A.z + c * .38, A.p.a); }); await va; suit(); if (fin()) return;
        await this.renverse(A, it); if (fin()) return; this.F.v += it.q; this.acheve(1, 0, it.q);
      }
    } catch (x) { if (!x?.fin) throw x; }
  }
  async renverse(A, it) {
    const R = this.R, t = R.terre, roue = it.type === 'brouette', gr = it.type === 'panier1' ? 1.32 : 1, n = it.q, type = it.type; R.jette(it); const pan = new Panier(R, type, 1), [hx, hz] = t.flanc(A.x, A.z), a = atan2(TX - A.x, TZ - A.z), s = sin(a), c = cos(a), op = t.verse(hx, hz, n); let nb = 0; A.tourne(a); if (!roue) A.fait('pose');
    const mets = b => { const q = A.p.a, S = sin(q), C = cos(q); if (roue) pan.oriente(A.x + S * (1.5 + .1 * b), A.y + .30 * b, A.z + C * (1.5 + .1 * b), quat(0, q - PI / 2, -.42 * b)); else pan.oriente(A.x + S * .44, A.y + .74 * A.p.s, A.z + C * .44, quat(2.15 * b, q, 0)); }; mets(0); await R.anime(.35, k => mets(.4 * k)); if (hypot(R.Ma.x - A.x, R.Ma.z - A.z) < 14) R.J.son('versee', [A.x, A.y, A.z]);
    await R.anime(1.3 + .10 * n, u => { const b = .4 + .6 * u, v = clamp(u * 1.15 - .1); pan.e = 1 - v; mets(b); op.va(v); const e = roue ? [A.x + s * 2.3, A.y + .8, A.z + c * 2.3] : [lerp(A.x, hx, .75), A.y + .74 * gr, lerp(A.z, hz, .75)]; for (const m = v * 34; nb < m; nb++) t.jette(e[0] + (random() - .5) * .22, e[1], e[2] + (random() - .5) * .22, s * .5, -.4, c * .5, .009 + .024 * random() ** 2); }, false); op.fini(); pan.ote();
  }
}
