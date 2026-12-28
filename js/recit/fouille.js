import * as THREE from 'three';
import { Travail } from './travail.js';
import { Terre, FOSSE, NMOTTES, auBord, motteGeo, combleGeo, terreLibre } from '../world/terre.js';
import { Chose, prises, quat } from './objets.js';
import { OEIL, ecart } from './marche.js';
import { hold } from '../world/people.js';
import { GND } from '../world/terrain.js';
import { clamp, damp, lerp } from '../core/util.js';
import { REGLAGES_OUTILS } from '../reglages-outils.js';
const { PI, sin, cos, abs, min, max, hypot, atan2, random, floor } = Math;

// Creuser à la main. Un coup de bêche ôte une motte de terre, là où l'on regarde ; elle vole dans le panier, et le panier se vide sur le tas.
// Chaque coup prend peu, mais vite, et le regard reste libre : on garde le bouton appuyé, et l'on creuse où l'on pose les yeux.
// On ouvre ainsi toute la fosse de la chapelle, lit par lit. Le métier ne change pas : ce sont les outils qui deviennent meilleurs, puis les bras plus nombreux.

const LETTRES = ['', '', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six', 'Sept', 'Huit', 'Neuf', 'Dix', 'Onze', 'Douze', 'Treize', 'Quatorze', 'Quinze', 'Seize'], mottes = n => `${n === 1 ? 'Une' : LETTRES[n] || n} motte${n > 1 ? 's' : ''}`;
/** Ce que dure un coup de bêche, en secondes, quand rien ne l'accélère. */
const COUP = .95;
/** Combien de mottes font un denier : quatre creusées, ou quatre versées. */
export const LOT = 4;
/** Les outils du taillandier, d'après js/reglages-outils.js. n : mottes par coup de bêche, ou mottes par panier ; v : durée d'un coup, 1 = COUP. */
export function outillage(r) {
  const nb = (v, a, b) => clamp(+v || a, a, b), prix = o => Math.round(nb(o.prix, 1, 9999)), n = (o, m) => Math.round(nb(o.mottes, 1, m)), v = o => nb(o.secondes, .5, 10) / COUP, vite = (o, avant) => v(o) < v(avant) ? ', et plus vite.' : '.';
  const beche = (type, nom, o, avant) => ({ type, n: n(o, 12), v: v(o), prix: prix(o), nom, dit: `${mottes(n(o, 12))} de terre d’un coup${vite(o, avant)}` });
  return {
    beche: [{ type: 'beche', n: n(r.beche, 12), v: v(r.beche) }, beche('beche1', 'Bêche au fer large', r.becheFerLarge, r.beche), beche('beche2', 'Bêche au fer trempé', r.becheFerTrempe, r.becheFerLarge)],
    panier: [{ type: 'panier', n: n(r.panier, 200) }, { type: 'panier1', n: n(r.grandeCorbeille, 200), prix: prix(r.grandeCorbeille), nom: 'Grande corbeille', dit: `${mottes(n(r.grandeCorbeille, 200))} de terre à chaque voyage.` }, { type: 'brouette', n: n(r.brouette, 200), prix: prix(r.brouette), nom: 'Brouette', dit: `${mottes(n(r.brouette, 200))}, et une roue pour les porter.` }],
  };
}
export const OUTILS = outillage(REGLAGES_OUTILS);
export const outil = (R, k) => OUTILS[k][R.s.outils?.[k] || 0];
/** Ceux qu'on engage : ce qu'ils mettent dans leur panier, ce qu'ils ôtent d'une pelletée, et leur entrain. */
const AIDE = { panier: 24, coup: 3, vite: 1.35 };
const BIAIS = .46, POUSSE = [.30, .22, .13], q1 = new THREE.Quaternion(), YY = new THREE.Vector3(0, 1, 0), e1 = new THREE.Vector3();
let gM = null; const gC = {};
/** La terre dans un panier : c, son échelle ; o, sa place ; h, ce dont elle baisse quand il est vide ; r, sa largeur au fond ; bord, la hauteur où elle tombe. */
const DANS = { panier: { c: [1, 1, 1], o: [0, 0, 0], h: .175, r: .80, bord: .25, larg: .20 }, panier1: { c: [1.32, 1.32, 1.32], o: [0, 0, 0], h: .24, r: .80, bord: .33, larg: .28 }, brouette: { c: [2.05, 1.25, 1.10], o: [.02, .30, 0], h: .10, r: .82, bord: .64, larg: .36 } };
const comble = k => gC[k] ||= (() => { const g = combleGeo(), P = g.attributes.position, d = DANS[k]; for (let i = 0; i < P.count; i++) P.setXYZ(i, P.getX(i) * d.c[0] + d.o[0], P.getY(i) * d.c[1] + d.o[1], P.getZ(i) * d.c[2] + d.o[2]); g.computeBoundingSphere(); g.computeBoundingBox(); return g; })();

/** Remet la terre comme on l'a laissée. */
export function terrain(R, plein = 0) { const f = R.s.fosse, t = R.suit(new Terre(R.M, plein ? '9'.repeat(999) : f?.l || '', plein ? NMOTTES : f?.v || 0)); R.terre = t; R.chaque(dt => t.maj(min(dt, .05))); return t; }

const PELLE = l => ({ d: { g: [0, 1.12, 0], ax: [1, 0, 0], dn: [.1, -.35, 1] }, g: { g: [0, lerp(.80, .56, l), 0], ax: [0, 1, 0] } });
/** La bêche en main, et la motte qu'elle porte. */
class Beche {
  constructor(R, type, gros = 1) { this.R = R; this.type = type; this.gros = gros; this.o = R.chose(type); this.mo = R.suit(new Chose(R.M, gM ||= motteGeo(9, .116, .066, .130, 14, 9, -.55, 1.6), terreLibre())); this.mo.montre(false); this.x = 0; this.y = 0; this.z = 0; this.a = 0; this.rx = -.3; this.ro = 0; this.l = 0; this.k = 0; this.bas = 1; this.pret = false; this.sert = 0; }
  /** La pointe en (x, y, z), le manche vers le joueur : a, l'angle ; rx, la pente ; ro, le tour du manche. */
  met(x, y, z, a, rx, ro = 0) { this.x = x; this.y = y; this.z = z; this.a = a; this.rx = rx; this.ro = ro; this.pret = true; }
  pose() { const o = this.o, q = quat(this.rx, this.a + PI, 0).multiply(q1.setFromAxisAngle(YY, this.ro)); o.montre(true).oriente(this.x, this.y, this.z, q); if (this.k > .01) { const e = o.m.matrixWorld.elements, u = .165, v = .062, g = this.k * this.gros; this.mo.montre(true).oriente(e[12] + e[4] * u + e[8] * v, e[13] + e[5] * u + e[9] * v, e[14] + e[6] * u + e[10] * v, q.multiply(q1.setFromAxisAngle(e1.set(1, 0, 0), PI / 2)), e1.set(g, g, g)); } else this.mo.montre(false); return prises(o, PELLE(this.l)); }
  cache() { this.o.montre(false); this.mo.montre(false); this.pret = false; this.sert = 0; }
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
/** Un panier plein, qu'on pose, qu'on prend, qu'on porte. q : les mottes qu'il contient. */
class Plein extends Chose { constructor(M, type, q) { super(M, type); this.q = q; this.t = new Chose(M, comble(type), terreLibre()); this.t.m.matrixWorld = this.m.matrixWorld; this.t.m.ws = this.m.ws; } montre(b) { this.t.montre(b); return super.montre(b); } ote() { this.t.ote(); super.ote(); } }

/** Une motte lancée vers un panier : elle y tombe. */
const lance = (t, x, y, z, pan, s, T = .5) => { const a = random() * 6.28, r = random() * pan.d.larg * .6, X = pan.x + cos(a) * r, Z = pan.z + sin(a) * r, Y = pan.haut; t.jette(x, y, z, (X - x) / T, (Y - y) / T + 4.9 * T, (Z - z) / T, s, { x: pan.x, z: pan.z, r: pan.d.larg + .06, y: Y }); };

// ── Un coup de bêche ─────────────────────────────────────────────────────────
/** Une valeur au fil du geste : L, des repères [instant, valeur]. Entre deux, on part et l'on arrive en douceur ; 'i' : on arrive lancé. */
const fil = (u, L) => { let i = 1; while (i < L.length - 1 && u > L[i][0]) i++; const [a, p] = L[i - 1], [b, q, e] = L[i], k = clamp((u - a) / (b - a)); return lerp(p, q, e === 'i' ? k * k : k * k * (3 - 2 * k)); };
/** Les pieds glissent un peu, pour être à la bonne distance de ce qu'on fait : de d0 à d1. fn(k) à appeler pendant le geste. */
function recule(m, x, z, d0, d1) { const d = hypot(m.x - x, m.z - z) || 1e-3, D = clamp(d, d0, d1), g = min(.6, abs(D - d)) * Math.sign(D - d) / d, x0 = m.x, z0 = m.z, X = x0 + (x0 - x) * g, Z = z0 + (z0 - z) * g, y = m.hauteur(X, Z); return abs(D - d) < .03 || abs(y - m.hauteur(x0, z0)) > .30 || !m.libre(X, Z, y) ? () => { } : k => { const e = k * k * (3 - 2 * k); m.x = lerp(x0, X, e); m.z = lerp(z0, Z, e); }; }
/** Le regard ne va là que s'il en est loin : tant qu'on voit ce qu'on fait, il appartient au joueur. */
function voit(m, x, y, z, s = .5) { const d = hypot(x - m.x, z - m.z), a = abs(ecart(m.a, atan2(m.x - x, m.z - z))), p = atan2(y - m.y - OEIL, d); if (a > .30 || abs(p - m.p) > .34) m.regarde(x, y, z, s, 7); }
/** Ôte les mottes L d'un seul geste : la lame entre, on tire le manche, et la terre part vers le panier. pan : ce panier, rempli de e0 à e1. */
async function coup(R, B, L, pan, e0, e1_, v) {
  const M = R.M, m = R.Ma, t = R.terre, [x, z] = t.milieu(L), g = GND + t.haut(x, z), a = atan2(m.x - x, m.z - z), s = sin(a), c = cos(a), op = t.enleve(L, a), pas = recule(m, x, z, .78, 1.15), T = COUP * v; voit(m, x, g, z);
  const o = { x: B.x, y: B.y, z: B.z, rx: B.rx, ro: B.ro, l: B.l }, a0 = B.a, a1 = a0 + ecart(a0, a + BIAIS), P = [pan.x, pan.haut, pan.z], ab = atan2(m.x - P[0], m.z - P[2]), a2 = a1 + clamp(ecart(a1, ab), -.75, .75), gx = lerp(x, P[0], .42), gz = lerp(z, P[2], .42), dit = [0, 0, 0], fait = (i, u, w, fn) => { if (!dit[i] && u >= w) { dit[i] = 1; fn(); } }; let nb = 0;
  m.libreA = false; m.v = [0, 0]; B.sert = 1;
  try {
    await R.anime(T, u => {
      pas(min(1, u * 3)); B.a = fil(u, [[0, a0], [.20, a1], [.52, a1 + .10], [.86, a2], [1, a2]]);
      B.x = fil(u, [[0, o.x], [.20, x + s * .07], [.38, x + s * .03], [.60, x + s * .04], [.88, gx], [1, gx]]); B.z = fil(u, [[0, o.z], [.20, z + c * .07], [.38, z + c * .03], [.60, z + c * .04], [.88, gz], [1, gz]]);
      B.y = fil(u, [[0, o.y], [.10, max(o.y, g + .10)], [.22, g + .02], [.38, g - .19, 'i'], [.56, g - .08], [.80, max(g, P[1]) + .30], [1, max(g, P[1]) + .22]]);
      B.rx = fil(u, [[0, o.rx], [.22, -.36], [.38, -.44], [.58, -1.02], [.80, -1.22], [1, -1.05]]); B.ro = fil(u, [[0, o.ro], [.20, 0], [.74, 0], [.92, 1.25], [1, 1.25]]); B.l = fil(u, [[0, o.l], [.22, 0], [.40, .1], [.72, 1], [1, .6]]);
      fait(0, u, .24, () => { R.J.son('enfonce'); M.shake = .014; }); fait(1, u, .42, () => { R.J.son('motte'); M.fx.puff(x, g + .04, z, .26 + .04 * L.length, POUSSE, [0, .14, 0], .8); });
      op.va(clamp((u - .34) / .36)); B.k = clamp((u - .40) * 9) * (1 - clamp((u - .78) * 9));
      // la motte se défait en l'air, et tombe dans le panier
      if (u > .74) { const e = B.o.m.matrixWorld.elements; for (const n = clamp((u - .74) / .16) * (9 + L.length * 4); nb < n; nb++) { const w = .04 + random() * .24, r = (random() - .5) * .14; lance(t, e[12] + e[4] * w + e[0] * r, e[13] + e[5] * w + .03, e[14] + e[6] * w + e[2] * r, pan, .014 + random() ** 1.5 * .034, .20 + random() * .08); } }
      if (u > .86) pan.niveau(lerp(e0, e1_, clamp((u - .86) / .14))); fait(2, u, .90, () => R.J.son('jetee'));
    }, false);
  } finally { op.fini(); B.k = 0; B.sert = 0; pan.niveau(e1_); m.libreA = true; }
}

/** Une place pour le panier : près de soi, sur un sol plat, hors du chemin de la bêche. */
function place(R, x, z, r) { const m = R.Ma, t = R.terre, a = atan2(m.x - x, m.z - z); let b = null, bs = 1e9; for (const u of [-.8, .8, -1.05, 1.05, -1.4, 1.4, -1.8, 1.8]) for (const d of [.80 + r, .95 + r, 1.1 + r]) { const X = m.x - sin(a + u) * d, Z = m.z - cos(a + u) * d, h = t.haut(X, Z), pl = abs(t.haut(X + .2, Z) - t.haut(X - .2, Z)) + abs(t.haut(X, Z + .2) - t.haut(X, Z - .2)), e = r > .1 ? .8 : .55; if (hypot(X - x, Z - z) < e) continue; const s = abs(h - (m.y - GND)) * 1.5 + pl * 4 + abs(u) * .3 + (d - .8) * .5 + (u > 0 ? .06 : 0); if (s < bs) { bs = s; b = [X, GND + h, Z]; } } return b || [m.x + cos(a) * .9, m.y, m.z - sin(a) * .9]; }

// ── Vider ────────────────────────────────────────────────────────────────────
/** Vide un panier, ou une brouette, d'un seul geste, sans bouger de là : le tas monte pendant qu'on s'en retourne. o : ce qu'on porte. */
async function verser(R, o) {
  const M = R.M, m = R.Ma, t = R.terre, roue = o.type === 'brouette', gr = o.type === 'panier1' ? 1.32 : 1, [x, z] = t.flanc(m.x, m.z), n = o.q, E = o.m.matrixWorld.elements, p0 = [E[12], E[13], E[14]], pan = new Panier(R, o.type, 1), pas = recule(m, x, z, roue ? 2.2 : .8, roue ? 2.7 : 1.4), dessus = GND + t.haut(x, z); R.lache(); R.jette(o); voit(m, x, dessus + .3, z, .35);
  let b = 0, k = 0, nb = 0; const cap = () => atan2(m.x - x, m.z - z);
  R.mainsScene = roue
    ? () => { const a = cap(), s = sin(a), c = cos(a), r = .06 + .34 * b, sol = m.y, w = [m.x - s * 2.65, sol + .27, m.z - c * 2.65], dx = -.93 * cos(r) + -.27 * sin(r), dy = .93 * sin(r) - .27 * cos(r); pan.oriente(w[0] - s * dx, w[1] + dy, w[2] - c * dx, quat(0, a + PI / 2, -r)); /* elle bascule sur sa roue */ return prises(pan.p, { d: { g: [-1.22, .628, .303], ax: [1, 0, 0], dn: [0, 1, 0] }, g: { g: [-1.22, .628, -.303], ax: [1, 0, 0], dn: [0, 1, 0] } }); }
    : () => { const a = cap(), s = sin(a), c = cos(a), u = [m.x - s * .56, m.y + .98, m.z - c * .56]; pan.oriente(lerp(p0[0], u[0], k), lerp(p0[1], u[1], k), lerp(p0[2], u[2], k), quat(-b * 2.0, a, 0)); const g = .215 * gr, h = .19 * gr; return prises(pan.p, { ouv: 1, d: { g: [g, h, 0], ax: [0, .2, 1], dn: [-1, .1, 0] }, g: { g: [-g, h, 0], ax: [0, .2, 1], dn: [1, .1, 0] } }); };
  const op = t.verse(x, z, n), N = 34; m.v = [0, 0]; R.J.son('versee');
  try {
    await R.anime(.34, u => {
      pas(min(1, u * 1.6)); k = min(1, u * 3); b = fil(u, [[0, 0], [.55, 1], [1, .9]]); const v = clamp((u - .22) / .50); pan.e = 1 - v; op.va(v);
      if (v > 0) { const e = pan.p.m.matrixWorld.elements, l = roue ? [e[12] + e[0] * .62 + e[4] * .5, e[13] + e[1] * .62 + e[5] * .5, e[14] + e[2] * .62 + e[6] * .5] : [e[12] + e[4] * .24 * gr, e[13] + e[5] * .24 * gr, e[14] + e[6] * .24 * gr]; for (const q = v * N; nb < q; nb++) { const T = .20 + random() * .12, X = x + (random() - .5) * .5, Z = z + (random() - .5) * .5, w = .22 * gr; t.jette(l[0] + (random() - .5) * w, l[1] + (random() - .5) * .1, l[2] + (random() - .5) * w, (X - l[0]) / T, (dessus + .05 - l[1]) / T + 4.9 * T, (Z - l[2]) / T, .014 + .036 * random() ** 2); } }
    }, false); M.fx.puff(x, dessus + .10, z, .42, POUSSE, [0, .16, 0], 1);
  } finally { op.fini(); R.mainsScene = null; pan.ote(); }
}

// ── La fosse, d'un bout à l'autre ────────────────────────────────────────────
const [TX, TZ] = FOSSE.tas;
export class Fouille extends Travail {
  constructor(R, id, D) { super(R, id, D); this.suite = 1; /* d'un coup de bêche au suivant, la tablette ne bouge pas */ const F = this.F = R.s.fosse ||= { l: '', v: 0, b: 0 }; let n = 0; for (const c of F.l) n += +c || 0; F.v = min(F.v, n); F.b = min(F.b, n - F.v); this.t.f = [n, F.v]; this.d = [n, F.v]; }
  get cap() { return outil(this.R, 'panier').n; }
  /** Combien de mottes attendent, dans des paniers pleins. */
  get pleins() { return this.st[0].reduce((s, o) => s + o.q, 0); }
  peut(j) { if (j) return this.st[0].length > 0; return this.t.f[0] < this.N && this.R.terre.bloc(TX, TZ) >= 0 && this.pleins + this.F.b < max(4 * this.cap, 96); }
  /** Ce qu'on doit au joueur : un denier dès que quatre mottes sont faites, sans jamais rien perdre du reste. */
  paye(j, q) { const n = this.t.moi[j], k = floor(n / LOT) - floor((n - q) / LOT); if (k > 0) this.R.paie(this.gage(this.E[j]) * k); }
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
  /** Les mottes que la bêche prendrait maintenant : devant soi, à portée. */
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
    const R = this.R, m = R.Ma, t = R.terre, F = this.F; let suite = null, n = 0; const marche = () => m.j || ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown'].some(k => m.k.has(k));
    R.geste = { act: { nom: 'Bêcher', ic: 'beche' }, agis: () => { suite ||= 1; }, touche: (x, y) => { const p = R.solVise(x, y); if (p && auBord(p[0], p[1]) < .3) suite = p; }}; this.occ = true;
    try {
      for (; ;) {
        let L = ou ? this.vise(ou[0], ou[1]) || this.vise() : this.vise(); ou = null;
        // plus rien à portée : on fait les quelques pas qui manquent
        if (!L?.length) { const d = m.dir, l = hypot(d[0], d[2]) || 1, c = this.loin(m.x + d[0] / l, m.z + d[2] / l); if (!c || !m.vers(c[0], c[1], { r: 1.0 })) return; await R.quand(() => !m.chem); L = this.vise(c[0], c[1]) || this.vise(); if (!L?.length) return; }
        t.montre(null); m.arrete(); const o = outil(R, 'beche'), pn = outil(R, 'panier'), c = t.milieu(L), r = pn.type === 'brouette' ? .35 : 0, B = this.B; B.gros = 1 + .16 * (o.n - 1);
        // le panier suit, s'il est resté loin ou s'il gêne
        { const p = this.pan, ici = !p || p.type !== pn.type, d = p ? hypot(p.x - m.x, p.z - m.z) : 9, g = p ? hypot(p.x - c[0], p.z - c[1]) : 9, an = p ? abs(ecart(atan2(m.x - p.x, m.z - p.z), atan2(m.x - c[0], m.z - c[1]))) : 0; if (ici || d > 1.6 + r || d < .5 + r || an > 2.2 || g < p.d.larg + .30) { const b = place(R, c[0], c[1], r), b0 = this.pan; if (ici) { b0?.ote(); this.pan = new Panier(R, pn.type, F.b / pn.n).pose(...b, m.a + .4); } else { const A = [p.x, p.y, p.z]; R.anime(.28, k => p.pose(lerp(A[0], b[0], k), lerp(A[1], b[1], k) + .16 * sin(k * PI), lerp(A[2], b[2], k))); } } }
        this.d[0] += L.length; await coup(R, B, L, this.pan, F.b / pn.n, (F.b + L.length) / pn.n, o.v); F.b += L.length; F.l = t.texte; this.reste(); this.acheve(0, 1, L.length); this.paye(0, L.length); if (F.b >= pn.n) this.ferme(); if (this.fini || !(suite || R.appuie && !marche()) || !this.peut(0) || this.frais || this.annonce()) return; if (++n % 6 === 0) R.garde(); if (Array.isArray(suite)) ou = suite; suite = null;
      }
    } finally { R.geste = null; this.occ = false; }
  }
  /** Le panier est plein : il attend qu'on le porte. */
  ferme() { const p = this.pan, F = this.F; if (!p || !F.b) return; const o = this.pose1(new Plein(this.R.M, p.type, F.b), p.x, p.z, p.a); F.b = 0; p.ote(); this.pan = null; this.neuf = o; }
  /** Quand il n'y a plus de terre à prendre, un panier à moitié plein part aussi. */
  reste() { const R = this.R; if (this.F.b && this.t.f[0] >= this.N && !this.occ || this.F.b && !this.pan && !this.occ) { const pn = outil(R, 'panier'); if (!this.pan) { const m = R.Ma, z = this.surPlace ? [m.x + .8, m.z] : [41.3, 4.4]; this.pan = new Panier(R, pn.type, this.F.b / pn.n).pose(z[0], GND + R.terre.haut(...z), z[1], .4); } if (this.t.f[0] >= this.N) this.ferme(); } }
  async saisit() { const R = this.R, o0 = this.frais; const o = o0 ? this.st[0].splice(this.st[0].indexOf(o0), 1)[0] : this.sors(0, R.Ma.x, R.Ma.z); if (!o) return; this.neuf = null; this.d[1] += o.q; R.tient(o); this.main = { j: 1, o }; }
  async vide() { const R = this.R, { o } = this.main, q = o.q; this.main = null; await verser(R, o); this.F.v += q; this.acheve(1, 1, q); this.paye(1, q); }

  // ── À chaque image ─────────────────────────────────────────────────────────
  tic(dt) {
    super.tic(dt); const R = this.R, m = R.Ma, t = R.terre; if (!t || t.mort || this.fini) { this.B?.cache(); return; } this.suis(dt); this.reste(); const ot = outil(R, 'beche'); if (this.B?.type !== ot.type) { this.B?.ote(); this.B = new Beche(R, ot.type); }
    const B = this.B, sert = this.occ || !this.main && !R.ui.occupe && this.surPlace && this.t.f[0] < this.N; if (!sert) { t.montre(null); if (R.mainsScene === this.mains) R.mainsScene = null; B.cache(); return; } if (!this.occ) t.montre(this.peut(0) && !this.frais && !m.chem ? this.vise() : null);
    this.mains ||= dt => { const B = this.B; if (!B.sert) { const a = m.a, fx = -sin(a), fz = -cos(a), px = m.x + fx * .85, pz = m.z + fz * .85, g = GND + t.haut(px, pz), k = m.mu, y = max(g + .10, m.y + .08) + .22 * k, w = B.pret ? 1 - Math.exp(-14 * dt) : 1; B.met(lerp(B.x, px - fx * (.05 + .12 * k), w), lerp(B.y, y, w), lerp(B.z, pz - fz * (.05 + .12 * k), w), a + BIAIS, damp(B.rx, -.52 - .2 * k, 10, dt), damp(B.ro, 0, 10, dt)); B.l = damp(B.l, .25 * k, 8, dt); B.k = 0; } return B.pose(); }; if (!R.mainsScene) R.mainsScene = this.mains;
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
  /** Un terrassier : il creuse le lit d'en haut avant de descendre, quelques mottes à chaque pelletée, et pose ses paniers pleins derrière lui. */
  async creuse(q) {
    const R = this.R, A = q.A, t = R.terre, fin = () => this.fini || R.travail !== this || t.mort || R.P[q.a.id] !== A; let n = 0, pan = null; const range = () => { if (!pan) return; const o = n && this.pose1(new Plein(R.M, 'panier', n), pan.x, pan.z, pan.a); if (o) o.y = pan.y; pan.ote(); pan = null; n = 0; };
    try {
      while (!fin()) {
        const m = R.Ma, sauf = [[m.x, m.z, .75], ...(this.pan ? [[this.pan.x, this.pan.z, .5]] : []), ...(pan ? [[pan.x, pan.z, .4]] : []), ...this.eq.filter(o => o !== q && o.c).map(o => [o.c[0], o.c[1], .8]), ...this.st[0].map(o => [o.x, o.z, .42])], ch = { sauf, prix: (c, i) => t.lit(i) * 5 + t.serre(i) * .30 + max(0, 1.1 - hypot(c[0] - A.x, c[1] - A.z)) * .6 }; let b = this.t.f[0] < this.N ? t.bloc(A.x, A.z, ch) : -1;
        if (b < 0 && this.t.f[0] < this.N && this.t.f[0] > this.N - 56) b = t.bloc(A.x, A.z); if (b < 0 || this.pleins > 240) { q.c = null; if (n && t.bloc(TX, TZ) < 0) range(); if (this.t.f[0] >= this.N) { range(); if (hypot(A.x - 41, A.z - 5.6) > 2 && !A.route) await A.va(40.6, 5.6, { a: [45, 0] }); } A.allure = 1; A.fait('repos'); await R.attend(.6); continue; }
        const c = q.c = t.centre(b); const d = hypot(c[0] - A.x, c[1] - A.z); if (d < .72 || d > 1.22 || abs(t.pied(A.x, A.z) - t.haut(c[0], c[1])) > .5) { const p = this.poste(A, c); if (!p) { q.c = null; await R.attend(.5); continue; } if (pan && hypot(p[0] - pan.x, p[1] - pan.z) > 2.2) range(); await A.va(p[0], p[1], { a: c }); if (fin()) return; if (!t.libre(b)) continue; }
        A.tourne(c); A.allure = AIDE.vite; if (A.p.clip !== 'pelle') { A.fait('pelle', 'SHOVEL'); await R.attend(.25); } if (!pan) { const a = atan2(c[0] - A.x, c[1] - A.z), w = [[.85, 1.05], [.85, -1.05], [.95, 1.7], [.95, -1.7]].map(([r, u]) => [A.x + sin(a + u) * r, A.z + cos(a + u) * r]).sort((u, v) => abs(t.pied(...u) - t.pied(A.x, A.z)) - abs(t.pied(...v) - t.pied(A.x, A.z)))[0]; pan = new Panier(R, 'panier', n / AIDE.panier).pose(w[0], GND + t.haut(...w), w[1], a); }
        // la pelle plonge, la motte part, la terre vole dans le panier
        const u = () => A.p.clip === 'pelle' && A.p.c1 === 'pelle' ? A.p.t1 : 0, pres = () => hypot(R.Ma.x - A.x, R.Ma.z - A.z) < 14; await R.quand(() => fin() || u() < .17); await R.quand(() => fin() || u() >= .17); if (fin()) return; if (!t.libre(b)) continue; const L = t.groupe(b, min(AIDE.coup, AIDE.panier - n), A.x, A.z, sauf); this.d[0] += L.length; const op = t.enleve(L, atan2(A.x - c[0], A.z - c[1])); if (pres()) R.J.son('enfonce', [A.x, A.y, A.z]);
        await R.quand(() => { const k = u(); op.va(clamp((k - .17) / .30)); return fin() || k > .60 || k < .17; }); op.fini(); this.F.l = t.texte; if (fin()) return; if (!pan) continue; for (let i = 0; i < 9; i++) t.jette(pan.x + (random() - .5) * .3, pan.haut + .42 + random() * .15, pan.z + (random() - .5) * .3, (random() - .5) * .3, -.3, (random() - .5) * .3, .010 + random() * .018, { x: pan.x, z: pan.z, r: .22, y: pan.haut }); pan.pose(pan.x, GND + t.haut(pan.x, pan.z), pan.z); pan.niveau((n += L.length) / AIDE.panier); this.acheve(0, 0, L.length); if (n >= AIDE.panier) range();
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
    const mets = b => { const q = A.p.a, S = sin(q), C = cos(q); if (roue) pan.oriente(A.x + S * (1.5 + .1 * b), A.y + .30 * b, A.z + C * (1.5 + .1 * b), quat(0, q - PI / 2, -.42 * b)); else pan.oriente(A.x + S * .44, A.y + .74 * A.p.s, A.z + C * .44, quat(2.15 * b, q, 0)); }; mets(0); await R.anime(.25, k => mets(.4 * k)); if (hypot(R.Ma.x - A.x, R.Ma.z - A.z) < 14) R.J.son('versee', [A.x, A.y, A.z]);
    await R.anime(.60, u => { const b = .4 + .6 * u, v = clamp(u * 1.15 - .1); pan.e = 1 - v; mets(b); op.va(v); const e = roue ? [A.x + s * 2.3, A.y + .8, A.z + c * 2.3] : [lerp(A.x, hx, .75), A.y + .74 * gr, lerp(A.z, hz, .75)]; for (const m = v * 34; nb < m; nb++) t.jette(e[0] + (random() - .5) * .22, e[1], e[2] + (random() - .5) * .22, s * .5, -.4, c * .5, .009 + .024 * random() ** 2); }, false); op.fini(); pan.ote();
  }
}
