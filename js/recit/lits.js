import * as THREE from 'three';
import { Mason, frame, MAT } from '../arch/builder.js';
import { Pool, freeStone } from '../world/pool.js';
import { clamp, lerp, noise2, rng, smooth } from '../core/util.js';
import { MOELLON, MOELLONS } from './charges.js';
import { forme, matPate, quat } from './objets.js';
import { ecart } from './marche.js';
const { PI, sin, cos, abs, min, max, hypot, sqrt, round } = Math;

// Remplir une fosse. Chaque seau versé laisse son lit de mortier, chaque pierre jetée va à sa place et y reste : ce qu'on voit au fond,
// c'est exactement ce qu'on y a mis, le joueur comme ceux qu'il a engagés. Rien ne se pose tout seul.
//
// On compte depuis le bord : u le long de la fosse, v en s'en éloignant. Un lit de pierres fait trois rangs de deux lots ; un lot, c'est
// un seau de mortier et les trois pierres qui viennent dessus.
export const PAR = 3, LOTS = 6;

/** Le pan qu'on remplit : sa longueur au bord, sa largeur. */
export const PAN = { L: 2.7, P: 1.65 };
/** Ce qui est déjà bâti, d'un bout E[0] à l'autre E[1] de la fosse et jusqu'à N du bord : à gauche du pan, à droite et derrière. */
export const autour = (E, N, bord = -.24) => [[E[0], -PAN.L / 2, bord, N], [PAN.L / 2, E[1], bord, N], [-PAN.L / 2, PAN.L / 2, PAN.P, N]];

/** Où va chaque chose, toujours pareil : les lots de mortier et les pierres, dans l'ordre où on les met, du fond de la fosse vers le bord. */
export function dispose({ L = PAN.L, P = PAN.P, lits = 3, seed = 7 } = {}) {
  const r = rng(seed), lots = [], pierres = [], J = .030;
  for (let b = 0; b < lits; b++) {
    const c = (b % 2 ? -1 : 1) * (.12 + .10 * r()), E = [P, P * 2 / 3 + (r() - .5) * .08, P / 3 + (r() - .5) * .08, 0]; // les joints d'un lit ne tombent pas sur ceux du lit d'en dessous
    for (let g = 0; g < 3; g++) for (let k = 0; k < 2; k++) {
      const [u0, u1] = (k + g + b) % 2 ? [c, L / 2] : [-L / 2, c], v0 = E[g + 1], v1 = E[g], lot = lots.length; lots.push({ lit: b, u0, u1, v0, v1 }); const w = [0, 1, 2].map(() => 1 + (r() - .5) * .44), s = w[0] + w[1] + w[2]; let u = u0;
      for (let i = 0; i < PAR; i++) { const l = w[i] / s * (u1 - u0); pierres.push({ lit: b, lot, n: (pierres.length * 5 + b * 2 + (r() * 2 | 0)) % MOELLONS, u: u + l / 2, v: (v0 + v1) / 2 + (r() - .5) * .02, l: l - J, p: v1 - v0 - J - .05 * r(), h: .92 + .14 * r(), a: (r() - .5) * .14 + (r() < .5 ? PI : 0) }); u += l; }
    }
  }
  return { lots, pierres };
}

const PAS = .045, HL = .30, MORT = .05;
export class Lits {
  /** B : le bord { x, z, a } où l'on se tient, a : vers où l'on tourne le dos à la fosse ; y : hauteur du premier lit ; L, P : longueur et profondeur ; lits : combien ; cadre : la maçonnerie déjà faite autour. */
  constructor(R, { B, y, L = PAN.L, P = PAN.P, lits = 3, seed = 7, cadre = null }) {
    this.R = R; this.B = B; this.n = [sin(B.a), cos(B.a)]; this.t = [cos(B.a), -sin(B.a)]; this.y = y; this.L = L; this.P = P; this.D = dispose({ L, P, lits: lits + 1, seed }); /* le lit du dessous est déjà là quand on arrive */ this.b0 = LOTS; this.p0 = LOTS * PAR; this.nl = this.np = 0; this.la = new Set(); this.act = new Map();
    this.pools = Array.from({ length: MOELLONS }, (_, i) => new Pool(R.M.P, forme('moellon' + i), this.D.pierres.length, { shadow: [0, 1] }));
    const nu = this.nu = round((L + .06) / PAS) + 1, nv = this.nv = round((P + .24) / PAS) + 1, N = nu * nv, I = []; this.U = new Float32Array(N); this.V = new Float32Array(N); this.H = new Float32Array(N); this.Y = new Float32Array(N); this.pos = new Float32Array(N * 3); this.nor = new Float32Array(N * 3);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = j * nu + i, u = this.U[q] = -L / 2 - .03 + (L + .06) * i / (nu - 1), v = this.V[q] = -.22 + (P + .24) * j / (nv - 1), [x, z] = this.en(u, v); this.pos[q * 3] = x; this.pos[q * 3 + 2] = z; this.H[q] = y - HL - .06; if (i && j) I.push(q, q - 1, q - nu, q - 1, q - nu - 1, q - nu); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(I); const [cx, cz] = this.en(0, P / 2), o = this.m = new THREE.Mesh(g, matPate({ part: .42, mele: .90, mouille: .82 })); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, y, cz), hypot(L, P)); o.ws = g.boundingSphere; o.matrixAutoUpdate = false; o.matrixWorldAutoUpdate = false; R.M.P.add(o, { shadow: [0] });
    if (cadre) { this.k = new THREE.Mesh(encadre(B, cadre), freeStone()); this.k.matrixAutoUpdate = false; this.k.matrixWorldAutoUpdate = false; this.k.geometry.computeBoundingSphere(); this.k.ws = this.k.geometry.boundingSphere; R.M.P.add(this.k, { shadow: [0, 1] }); }
    for (let i = 0; i < LOTS; i++) this.fond(this.lot_(i)); for (let i = 0; i < this.p0; i++) { this.la.add(i); this.fond(this.serre_(i)); } this.maj(); this.range();
  }
  /** Du repère du bord à celui du monde. */
  en(u, v) { const { B, t, n } = this; return [B.x + t[0] * u - n[0] * v, B.z + t[1] * u - n[1] * v]; }
  /** Remet au fond ce qui y était : tant de seaux, tant de pierres. */
  pose(seaux, pierres) { for (; this.nl < seaux; this.nl++) this.fond(this.lot_(this.b0 + this.nl)); for (; this.np < pierres; this.np++) { const i = this.p0 + this.np; this.la.add(i); this.fond(this.serre_(i)); } this.maj(); this.range(); return this; }

  // ── Le mortier ─────────────────────────────────────────────────────────────
  /** Le bas d'un lit. */
  bas(lit) { return this.y + (lit - 1) * HL; }
  /** Là où ira le prochain seau. */
  get suivant() { return this.centre(min(this.nl, this.D.lots.length - this.b0 - 1)); }
  centre(j) { const o = this.D.lots[this.b0 + j], [x, z] = this.en((o.u0 + o.u1) / 2, (o.v0 + o.v1) / 2); return [x, this.bas(o.lit) + MORT, z]; }
  /** On verse un seau : lequel est-ce ? */
  seau() { return this.nl++; }
  /** Une nappe de plus, sur une part de la surface : quels points, jusqu'où, et dans quel ordre. */
  lot_(k) {
    const o = this.D.lots[k], y = this.bas(o.lit), cu = (o.u0 + o.u1) / 2, cv = (o.v0 + o.v1) / 2, R0 = hypot(o.u1 - o.u0, o.v1 - o.v0) / 2, I = [], T = [], W = [], v0 = o.v0 < .01 ? -.3 : o.v0;
    for (let q = 0; q < this.U.length; q++) { const u = this.U[q], v = this.V[q], f = noise2(u * 5 + k, v * 5), d = max(o.u0 - u, u - o.u1, v0 - v, v - o.v1) - .02 + f * .05; if (d > .10) continue; I.push(q); T.push(y + MORT * (1 - smooth(-.03, .07, d)) - .035 * smooth(.04, .10, d) + .012 * noise2(u * 13, v * 13 + k) + (v < 0 && d < .02 ? .17 * smooth(0, .10, -v) : 0)); W.push(min(1, hypot(u - cu, v - cv) / R0)); }
    return { I, T, W };
  }
  /** Sous une pierre qu'on pose, le mortier remonte dans les joints. */
  serre_(i) {
    const o = this.D.pierres[i], y = this.bas(o.lit), I = [], T = [], W = []; for (let q = 0; q < this.U.length; q++) { const d = max(abs(this.U[q] - o.u) - o.l / 2, abs(this.V[q] - o.v) - o.p / 2); if (d > .09) continue; I.push(q); T.push(y + MORT + (d < 0 ? .06 : .135 * (1 - d / .09)) + .014 * noise2(this.U[q] * 11, this.V[q] * 11)); W.push(0); } return { I, T, W };
  }
  /** k : 0 → 1, à mesure que la nappe s'étale. */
  part({ I, T, W }, k, but) { const { H } = this; for (let j = 0; j < I.length; j++) { const q = I[j], w = clamp((k * 1.35 - W[j]) / .35), y = H[q] + (T[j] - H[q]) * w * w * (3 - 2 * w) + (k < 1 ? .07 * max(0, 1 - W[j] / (.3 + k)) * (1 - k) * min(1, k * 5) : 0); if (T[j] > H[q] && y > but[q]) but[q] = y; } }
  fond(e) { this.part(e, 1, this.H); }
  anime(cle, e, k) { if (k >= 1) { this.act.delete(cle); this.fond(e); } else this.act.set(cle, { e, k }); this.maj(); }
  etale(j, k) { const c = 'l' + j; this.anime(c, this.act.get(c)?.e || this.lot_(this.b0 + j), k); }
  maj() {
    const { H, Y, pos, nor, nu, nv, n, t } = this; Y.set(H); for (const { e, k } of this.act.values()) this.part(e, k, Y); const du = (this.L + .06) / (nu - 1), dv = (this.P + .24) / (nv - 1);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = j * nu + i, a = i ? q - 1 : q, b = i < nu - 1 ? q + 1 : q, c = j ? q - nu : q, d = j < nv - 1 ? q + nu : q, hu = (Y[b] - Y[a]) / ((b - a) * du), hv = (Y[d] - Y[c]) / ((d - c) / nu * dv), x = -hu * t[0] + hv * n[0], z = -hu * t[1] + hv * n[1], l = 1 / sqrt(1 + x * x + z * z); pos[q * 3 + 1] = Y[q]; nor[q * 3] = x * l; nor[q * 3 + 1] = l; nor[q * 3 + 2] = z * l; }
    const A = this.m.geometry.attributes; A.position.needsUpdate = true; A.normal.needsUpdate = true;
  }

  // ── Les pierres ────────────────────────────────────────────────────────────
  /** La place de la prochaine pierre. */
  prend() { if (this.libre?.length) return this.libre.shift(); return this.np++; }
  /** Une pierre qu'on n'a pas lancée, finalement. */
  rend(j) { (this.libre ||= []).push(j); this.libre.sort((a, b) => a - b); }
  /** La pierre j : sa forme, sa place, son cap et sa taille. */
  ou(j) { return this.ou_(this.p0 + j); }
  ou_(i) { const o = this.D.pierres[i], [x, z] = this.en(o.u, o.v); return { type: 'moellon' + o.n, n: o.n, p: [x, this.bas(o.lit) + .03 + MOELLON[1] / 2 * o.h, z], a: this.B.a - PI / 2 + o.a, e: [o.p / MOELLON[0], o.h, o.l / MOELLON[2]] }; }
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
