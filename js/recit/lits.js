import * as THREE from 'three';
import { Mason, frame, MAT } from '../arch/builder.js';
import { Pool, freeStone } from '../world/pool.js';
import { clamp, lerp, noise2, rng, smooth } from '../core/util.js';
import { MOELLON, MOELLONS } from './charges.js';
import { forme, matPate, quat } from './objets.js';
import { ecart } from './marche.js';
const { PI, sin, cos, abs, min, max, hypot, sqrt, round, floor, ceil, atan2 } = Math;

// Remplir une fosse. Chaque seau versé laisse son lit de mortier, chaque pierre jetée va à sa place et y reste : ce qu'on voit au fond,
// c'est exactement ce qu'on y a mis, le joueur comme ceux qu'il a engagés. Rien ne se pose tout seul.
//
// On compte depuis le bord : u le long de la fosse, v en s'en éloignant. Deux façons de remplir : un pan droit, dans une fosse que ses gens ont déjà comblée (dispose) ;
// ou le pied d'un mur, tout autour d'une fosse vide (semelle). Un lit de pierres fait trois rangs de deux lots ; un lot, c'est
// un seau de mortier et les trois pierres qui viennent dessus.
export const PAR = 3, LOTS = 6;

/** Le pan qu'on remplit : sa longueur au bord, sa largeur. */
export const PAN = { L: 2.7, P: 1.65 };
/** Ce qui est déjà bâti, d'un bout E[0] à l'autre E[1] de la fosse et jusqu'à N du bord : à gauche du pan, à droite et derrière. */
export const autour = (E, N, bord = -.24) => [[E[0], -PAN.L / 2, bord, N], [PAN.L / 2, E[1], bord, N], [-PAN.L / 2, PAN.L / 2, PAN.P, N]];

/** Où va chaque chose, toujours pareil : les lots de mortier et les pierres, dans l'ordre où on les met, du fond de la fosse vers le bord. */
export function dispose({ L = PAN.L, P = PAN.P, lits = 3, seed = 7 } = {}) {
  const r = rng(seed), lots = [], pierres = [];
  for (let b = 0; b < lits; b++) {
    const c = (b % 2 ? -1 : 1) * (.12 + .10 * r()), E = [P, P * 2 / 3 + (r() - .5) * .08, P / 3 + (r() - .5) * .08, 0]; // les joints d'un lit ne tombent pas sur ceux du lit d'en dessous
    for (let g = 0; g < 3; g++) for (let k = 0; k < 2; k++) {
      const [u0, u1] = (k + g + b) % 2 ? [c, L / 2] : [-L / 2, c], o = { lit: b, u0, u1, v0: E[g + 1], v1: E[g] }; lots.push(o); trois(r, pierres, lots.length - 1, o, .44);
    }
  }
  return { lots, pierres };
}
/** Les trois pierres d'un lot, côte à côte. */
function trois(r, pierres, lot, { lit: b, u0, u1, v0, v1 }, ec) {
  const J = .030, w = [0, 1, 2].map(() => 1 + (r() - .5) * ec), s = w[0] + w[1] + w[2]; let u = u0;
  for (let i = 0; i < PAR; i++) { const l = w[i] / s * (u1 - u0); pierres.push({ lit: b, lot, n: (pierres.length * 5 + b * 2 + (r() * 2 | 0)) % MOELLONS, u: u + l / 2, v: (v0 + v1) / 2 + (r() - .5) * .02, l: l - J, p: v1 - v0 - J - .05 * r(), h: .92 + .14 * r(), a: (r() - .5) * .14 + (r() < .5 ? PI : 0) }); u += l; }
}

/** Le pied d'un mur : une bande large de P qui suit le bord d'une fosse vide. À chaque lit, deux rangs de sept lots ; on fait le tour, puis on revient en sens inverse. */
export const PIED = { P: .96, tours: 7, rangs: 2 };
export const semelle = ({ L, P = PIED.P, lits = 2, seed = 11 }) => {
  const r = rng(seed), lots = [], pierres = [], { tours: K, rangs: G } = PIED;
  for (let b = 0; b < lits; b++) {
    const E = Array.from({ length: G }, (_, g) => Array.from({ length: K + 1 }, (_, k) => !k ? 0 : k === K ? L : L * k / K + (r() - .5) * .30 + (b % 2 ? .24 : -.24) + (g ? .16 : -.16))), m = P / 2 + (b % 2 ? .03 : -.03); // ni les joints d'un rang en face de ceux de l'autre, ni ceux d'un lit sur ceux du lit d'en dessous
    for (let k = 0; k < K; k++) { const q = b % 2 ? k : K - 1 - k; for (let g = 0; g < G; g++) { const o = { lit: b, u0: E[g][q], u1: E[g][q + 1], v0: g ? 0 : m, v1: g ? m : P }; lots.push(o); trois(r, pierres, lots.length - 1, o, .30); } }
  }
  return { lots, pierres, long: 1 };
};
/** Suit un bord fait de segments : pts, ses coins, la fosse à gauche quand on avance (le dehors du côté de n). u se mesure au milieu de la bande, v en rentrant dans la fosse. */
export function bord(pts, P = PIED.P) {
  const N = [], n = pts.length; for (let i = 0; i < n - 1; i++) { const [x, z] = pts[i], [X, Z] = pts[i + 1], l = hypot(X - x, Z - z); N.push([-(Z - z) / l, (X - x) / l]); }
  const M = pts.map((_, i) => { const a = N[max(0, i - 1)], b = N[min(n - 2, i)], k = 1 + a[0] * b[0] + a[1] * b[1]; return [(a[0] + b[0]) / k, (a[1] + b[1]) / k]; }), C = (i, v) => [pts[i][0] - M[i][0] * v, pts[i][1] - M[i][1] * v], S = [0]; for (let i = 0; i < n - 1; i++) { const a = C(i, P / 2), b = C(i + 1, P / 2); S.push(S[i] + hypot(b[0] - a[0], b[1] - a[1])); }
  const seg = u => { let i = 0; while (i < n - 2 && u > S[i + 1]) i++; return i; };
  return { L: S[n - 1], en(u, v) { const i = seg(u), f = (u - S[i]) / (S[i + 1] - S[i]), a = C(i, v), b = C(i + 1, v); return [lerp(a[0], b[0], f), lerp(a[1], b[1], f)]; }, cap: u => { const [x, z] = N[seg(u)]; return atan2(x, z); } };
}

const PAS = .045, HL = .30, MORT = .05;
export class Lits {
  /** B : le bord { x, z, a } où l'on se tient, a : vers où l'on tourne le dos à la fosse ; y : hauteur du premier lit ; L, P : longueur et profondeur ; lits : combien ; cadre : la maçonnerie déjà faite autour.
   *  tour : ou bien les coins du bord dont on fait le tour (bord), dans une fosse vide. */
  constructor(R, { B = null, tour = null, y, L = PAN.L, P = PAN.P, lits = 3, seed = 7, cadre = null }) {
    this.R = R; this.B = B; const T = this.T = tour && bord(tour); if (T) { L = T.L; P = PIED.P; } else { this.n = [sin(B.a), cos(B.a)]; this.t = [cos(B.a), -sin(B.a)]; } this.y = y; this.L = L; this.P = P; this.D = T ? semelle({ L, P, lits }) : dispose({ L, P, lits: lits + 1, seed }); /* dans un pan, le lit du dessous est déjà là quand on arrive ; une fosse vide n'a que son gravier */ this.b0 = T ? 0 : LOTS; this.p0 = this.b0 * PAR; this.nl = this.np = 0; this.la = new Set(); this.act = new Map();
    this.pools = Array.from({ length: MOELLONS }, (_, i) => new Pool(R.M.P, forme('moellon' + i), this.D.pierres.length, { shadow: [0, 1] }));
    const e = this.e = T ? .14 : .03, nu = this.nu = round((L + 2 * e) / PAS) + 1, nv = this.nv = round((P + .24) / PAS) + 1, N = nu * nv, I = []; this.du = (L + 2 * e) / (nu - 1); this.U = new Float32Array(N); this.V = new Float32Array(N); this.H = new Float32Array(N); this.Y = new Float32Array(N); this.pos = new Float32Array(N * 3); this.nor = new Float32Array(N * 3);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = j * nu + i, u = this.U[q] = this.u0 + this.du * i, v = this.V[q] = -.22 + (P + .24) * j / (nv - 1), [x, z] = this.en(u, v); this.pos[q * 3] = x; this.pos[q * 3 + 2] = z; this.H[q] = y - HL - .06; if (i && j) I.push(q, q - 1, q - nu, q - 1, q - nu - 1, q - nu); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(I); const o = this.m = new THREE.Mesh(g, matPate({ part: .42, mele: .90, mouille: .82 })); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let q = 0; q < N * 3; q += 3) { x0 = min(x0, this.pos[q]); x1 = max(x1, this.pos[q]); z0 = min(z0, this.pos[q + 2]); z1 = max(z1, this.pos[q + 2]); } g.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, y, (z0 + z1) / 2), hypot(x1 - x0, z1 - z0) / 2 + .8); o.ws = g.boundingSphere; o.matrixAutoUpdate = false; o.matrixWorldAutoUpdate = false; R.M.P.add(o, { shadow: [0] });
    if (cadre) { this.k = new THREE.Mesh(encadre(B, cadre), freeStone()); this.k.matrixAutoUpdate = false; this.k.matrixWorldAutoUpdate = false; this.k.geometry.computeBoundingSphere(); this.k.ws = this.k.geometry.boundingSphere; R.M.P.add(this.k, { shadow: [0, 1] }); }
    for (let i = 0; i < this.b0; i++) this.fond(this.lot_(i)); for (let i = 0; i < this.p0; i++) { this.la.add(i); this.fond(this.serre_(i)); } this.maj(); this.range();
  }
  /** Du repère du bord à celui du monde. */
  get u0() { return (this.T ? 0 : -this.L / 2) - this.e; }
  en(u, v) { if (this.T) return this.T.en(u, v); const { B, t, n } = this; return [B.x + t[0] * u - n[0] * v, B.z + t[1] * u - n[1] * v]; }
  /** Remet au fond ce qui y était : tant de seaux, tant de pierres. */
  pose(seaux, pierres) { for (; this.nl < seaux; this.nl++) this.fond(this.lot_(this.b0 + this.nl)); for (; this.np < pierres; this.np++) { const i = this.p0 + this.np; this.la.add(i); this.fond(this.serre_(i)); } this.maj(); this.range(); return this; }

  // ── Le mortier ─────────────────────────────────────────────────────────────
  /** Le bas d'un lit. */
  bas(lit) { return this.y + (lit - (this.T ? 0 : 1)) * HL; }
  /** Où en est l'ouvrage le long du bord : le lot du prochain seau (j = 1), ou celui de la prochaine pierre (j = 2). Un pan droit tient tout entier devant soi. */
  lot(j) { const { lots, pierres } = this.D; return j === 2 ? pierres[min(this.p0 + (this.libre?.[0] ?? this.np), pierres.length - 1)].lot : min(this.b0 + this.nl, lots.length - 1); }
  ici(j) { if (!this.T) return 0; const o = this.D.lots[this.lot(j)]; return (o.u0 + o.u1) / 2; }
  /** Là où ira le prochain seau. */
  get suivant() { return this.centre(min(this.nl, this.D.lots.length - this.b0 - 1)); }
  centre(j) { return this.milieu(this.b0 + j); }
  milieu(k) { const o = this.D.lots[k], [x, z] = this.en((o.u0 + o.u1) / 2, (o.v0 + o.v1) / 2); return [x, this.bas(o.lit) + MORT, z]; }
  /** On verse un seau : lequel est-ce ? */
  seau() { return this.nl++; }
  /** Une nappe de plus, sur une part de la surface : quels points, jusqu'où, et dans quel ordre. */
  lot_(k) {
    const o = this.D.lots[k], y = this.bas(o.lit), cu = (o.u0 + o.u1) / 2, cv = (o.v0 + o.v1) / 2, R0 = hypot(o.u1 - o.u0, o.v1 - o.v0) / 2, I = [], T = [], W = [], v0 = o.v0 < .01 ? this.T ? -.02 : -.3 : o.v0, u0 = this.T && o.u0 < .01 ? -1 : o.u0, u1 = this.T && o.u1 > this.L - .01 ? this.L + 1 : o.u1, face = this.face(o.lit);
    for (const q of this.dans(o.u0 - .2, o.u1 + .2, face)) { const u = this.U[q], v = this.V[q], f = noise2(u * 5 + k, v * 5), d = max(u0 - u, u - u1, v0 - v, v - o.v1) - .02 + f * .05; if (d > .10) continue; I.push(q); T.push(y + MORT * (1 - smooth(-.03, .07, d)) - .035 * smooth(.04, .10, d) + .012 * noise2(u * 13, v * 13 + k) + (!this.T && v < 0 && d < .02 ? .17 * smooth(0, .10, -v) : 0)); W.push(min(1, hypot(u - cu, v - cv) / R0)); }
    return { I, T, W };
  }
  /** Sous une pierre qu'on pose, le mortier remonte dans les joints. */
  serre_(i) {
    const o = this.D.pierres[i], y = this.bas(o.lit), I = [], T = [], W = []; for (const q of this.dans(o.u - o.l / 2 - .1, o.u + o.l / 2 + .1, this.face(o.lit))) { const d = max(abs(this.U[q] - o.u) - o.l / 2, abs(this.V[q] - o.v) - o.p / 2); if (d > .09) continue; I.push(q); T.push(this.T && this.V[q] > this.P - .04 ? y - .02 + .10 * (1 - max(0, d) / .09) + .03 * noise2(this.U[q] * 4, 7) : y + MORT + (d < 0 ? .06 : .135 * (1 - d / .09)) + .014 * noise2(this.U[q] * 11, this.V[q] * 11)); W.push(0); } return { I, T, W };
  }
  /** k : 0 → 1, à mesure que la nappe s'étale. */
  part({ I, T, W }, k, but) { const { H } = this; for (let j = 0; j < I.length; j++) { const q = I[j], w = clamp((k * 1.35 - W[j]) / .35), y = H[q] + (T[j] - H[q]) * w * w * (3 - 2 * w) + (k < 1 ? .07 * max(0, 1 - W[j] / (.3 + k)) * (1 - k) * min(1, k * 5) : 0); if (T[j] > H[q] && y > but[q]) but[q] = y; } }
  /** Autour d'une fosse vide, le devant du pied se voit : à partir du deuxième lit, le mortier s'arrête en retrait, et les pierres d'en dessous gardent leur face. */
  face(lit) { return this.T && lit ? this.P - .09 : 9; }
  /** Les points de la nappe, d'un bout à l'autre de cette longueur. */
  *dans(u0, u1, v1) { const { nu, nv, du } = this, i0 = max(0, floor((u0 - this.u0) / du)), i1 = min(nu - 1, ceil((u1 - this.u0) / du)); for (let j = 0; j < nv; j++) { if (this.V[j * nu] > v1) break; for (let i = i0; i <= i1; i++) yield j * nu + i; } }
  fond(e) { this.part(e, 1, this.H); }
  anime(cle, e, k) { if (k >= 1) { this.act.delete(cle); this.fond(e); } else this.act.set(cle, { e, k }); this.maj(e.I); }
  etale(j, k) { const c = 'l' + j; this.anime(c, this.act.get(c)?.e || this.lot_(this.b0 + j), k); }
  /** I : les points qui ont bougé ; sinon, tous. */
  maj(I = null) {
    const { H, Y, pos, nor, nu, nv } = this; let i0 = 0, i1 = nu - 1; if (I?.length) { i0 = nu; i1 = 0; for (const q of I) { const i = q % nu; if (i < i0) i0 = i; if (i > i1) i1 = i; } i0 = max(0, i0 - 1); i1 = min(nu - 1, i1 + 1); }
    for (let j = 0; j < nv; j++) for (let i = i0; i <= i1; i++) Y[j * nu + i] = H[j * nu + i]; for (const { e, k } of this.act.values()) this.part(e, k, Y);
    for (let j = 0; j < nv; j++) for (let i = i0; i <= i1; i++) {
      const q = j * nu + i, a = (i ? q - 1 : q) * 3, b = (i < nu - 1 ? q + 1 : q) * 3, c = (j ? q - nu : q) * 3, d = (j < nv - 1 ? q + nu : q) * 3, ux = pos[b] - pos[a], uz = pos[b + 2] - pos[a + 2], uy = Y[b / 3] - Y[a / 3], vx = pos[d] - pos[c], vz = pos[d + 2] - pos[c + 2], vy = Y[d / 3] - Y[c / 3];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = (y < 0 ? -1 : 1) / (hypot(x, y, z) || 1); pos[q * 3 + 1] = Y[q]; nor[q * 3] = x * l; nor[q * 3 + 1] = y * l; nor[q * 3 + 2] = z * l;
    }
    const A = this.m.geometry.attributes; A.position.needsUpdate = true; A.normal.needsUpdate = true;
  }

  // ── Les pierres ────────────────────────────────────────────────────────────
  /** La place de la prochaine pierre. */
  prend() { if (this.libre?.length) return this.libre.shift(); return this.np++; }
  /** Une pierre qu'on n'a pas lancée, finalement. */
  rend(j) { (this.libre ||= []).push(j); this.libre.sort((a, b) => a - b); }
  /** La pierre j : sa forme, sa place, son cap et sa taille. */
  ou(j) { return this.ou_(this.p0 + j); }
  ou_(i) {
    const o = this.D.pierres[i], [x, z] = this.en(o.u, o.v), p = [x, this.bas(o.lit) + .03 + MOELLON[1] / 2 * o.h, z], q = { type: 'moellon' + o.n, n: o.n, p }; if (!this.T) return { ...q, a: this.B.a - PI / 2 + o.a, e: [o.p / MOELLON[0], o.h, o.l / MOELLON[2]] };
    const a = this.en(o.u - o.l / 2, o.v), b = this.en(o.u + o.l / 2, o.v); return { ...q, a: atan2(a[1] - b[1], b[0] - a[0]) + o.a, e: [hypot(b[0] - a[0], b[1] - a[1]) / MOELLON[0], o.h, o.p / MOELLON[2]] }; // elle suit le tour, sa longueur le long du mur
  }
  /** Dessine les pierres qui sont à leur place, toutes d'un coup. */
  range() { for (const p of this.pools) p.begin(); for (const i of this.la) { const q = this.ou_(i); this.pools[q.n].put(...q.p, q.a, 1.1, ...q.e, 0); } for (const p of this.pools) p.end(); }
  /** La pierre j part de A : elle vole, tombe à sa place, et y reste. o : celle qu'on avait en main. */
  lance(j, A, { o = null, a = 0, rx = 0, saut = .10, fort = 1 } = {}) {
    const R = this.R, q = this.ou(j), b = o || R.chose(q.type).pose(...A, a, rx), P = q.p, T = max(.26, sqrt(2 * max(.1, A[1] - P[1]) / 9.8)), da = ecart(q.a, a), e = new THREE.Vector3();
    return R.anime(T, w => { if (b.mort) return; const f = 1 - w; b.oriente(lerp(A[0], P[0], w), lerp(A[1], P[1], w * w) + saut * sin(min(1, w * 1.4) * PI), lerp(A[2], P[2], w), quat(rx * f - .9 * sin(w * PI) * fort, a + da * w, .25 * sin(w * PI) * fort), e.set(lerp(1, q.e[0], w), lerp(1, q.e[1], w), lerp(1, q.e[2], w))); }, false).then(() => {
      if (!b.mort) R.jette(b); if (this.mort) return; const i = this.p0 + j, c = 's' + j, s = this.serre_(i); this.la.add(i); this.range(); R.J.son('chute', P); R.M.fx.puff(P[0], P[1], P[2], .34, [.72, .67, .57], [0, .25, 0], .9); R.eclats('mortier', P[0], P[1] - .06, P[2], { n: 5, v: [0, 1.2, 0], e: .8, t: .016, sol: P[1] - .10, dure: 1.2 }); return R.anime(.22, k => { if (!this.mort) this.anime(c, s, k); }, false);
    }).catch(() => { });
  }
  ote() { const P = this.R.M.P; for (const p of this.pools) { P.remove(p.m); p.m.dispose(); } P.remove(this.m); this.m.geometry.dispose(); if (this.k) { P.remove(this.k); this.k.geometry.dispose(); } this.mort = true; }
}

/** La maçonnerie qui tient déjà, autour du pan qui reste. murs : [u0, u1, v0, v1], comptés depuis le bord ; haut, bas : ses arases. */
function encadre(B, { murs, haut, bas }) {
  const b = new Mason(233); b.f = frame(B.x, B.z, B.a); const o = { y0: bas, y1: haut, ch: .5, sl: 1.15, mat: MAT.FOUND, cs: 202, leaf: .5, left: 0, right: 0, top: 0, front: 0, back: 0 };
  murs.forEach(([u0, u1, v0, v1], i) => b.wall({ ...o, s0: u0, s1: u1, d0: -v1, d1: -v0, joint: i * .15 })); return b.finish().done;
}
