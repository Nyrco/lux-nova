import { Mason, frame, MAT } from '../arch/builder.js';
import { Arch } from '../arch/shapes.js';
import { epave } from '../arch/statuaire.js';
import { beam } from '../arch/roof.js';
import { WM, pole } from '../world/works.js';
import { freeStone, vieillePierre } from '../world/pool.js';
import { CHAUMIERE } from '../world/town.js';
import { GND } from '../world/terrain.js';
import { clamp, lerp, smooth } from '../core/util.js';
const { PI, sin, cos, hypot, max, min, abs, random } = Math;

// Ce qui s'en va : le pignon de la vieille église, coupé en trois pour casser en tombant ; le tas qu'il devient ; trois pierres
// sauvées de son portail ; et les meubles d'une maison où l'on passe avec une corde.
const forge = (seed, f) => { const b = new Mason(seed); b.f = frame(0, 0, 0); f(b); return b.finish(); };
const profil = L => L.map(([r, y], i) => { const a = L[max(0, i - 1)], c = L[min(L.length - 1, i + 1)], nx = c[1] - a[1], ny = a[0] - c[0], l = hypot(nx, ny) || 1; return [r, y, nx / l, ny / l]; });

/** Le mur : x de son milieu, demi-épaisseur, hauteur où le pied a été mangé, coupes, faîte. */
export const PIGNON = { x: -14, e: .56, y0: GND + 1.25, coupes: [GND + 1.25, 5.2, 10.6, 15.95], haut: 16.5 };
const demi = y => y < 11.4 ? 9 : 5.6 * (1 - (y - 11.4) / 5.0);

export class Pignon {
  constructor(Q) {
    this.Q = Q; const { e, coupes: C, x } = PIGNON, A = new Arch(0, 0, 5.2, 3.0, 1.001);
    this.p = [0, 1, 2].map(k => { const b = new Mason(641 + k); b.f = frame(0, 0, -PI / 2, -C[k]); b.wall({ s0: -5.52, s1: 5.52, y0: C[k], y1: C[k + 1], d0: -e, d1: e, ops: k < 2 ? [A.hole(0)] : [], clip: { s: 0, half: demi }, t0: 0, t1: 1, ch: .3, sl: .55, left: 0, right: 0, top: 0, bottom: 0 }); const g = b.finish(), o = Q.chose(g.done || g.geo, freeStone()); o.m.ws.radius += 2; return o; });
    // ce qui reste du pied, sous le vide : les deux tiers de l'épaisseur du côté du levant, et le muret qui barrait l'arc
    const s = new Mason(645); s.f = frame(0, 0, -PI / 2, -GND); for (const q of [-1, 1]) s.wall({ s0: q < 0 ? -5.52 : 3, s1: q < 0 ? -3 : 5.52, y0: GND, y1: GND + 1.23, d0: -e, d1: .02, t0: 0, t1: 1, ch: .3, sl: .55, left: 0, right: 0, top: 0 }); s.wall({ s0: -3, s1: 3, y0: GND, y1: 0, d0: -e, d1: e, t0: 0, t1: 1, ch: .3, sl: .55, left: -1, right: -1, top: 0 }); const g = s.finish(); this.pied = Q.chose(g.done || g.geo, freeStone()).pose(x, GND, 0);
    // quatre étais debout dans la saignée, et la barre qui les tient deux à deux
    this.et = [-4.9, -3.6, 3.6, 4.9].map((z, i) => ({ o: Q.chose('etaiB'), z, a: 0 })); this.ba = [-4.25, 4.25].map(z => ({ o: Q.chose('barreE'), z }));
    this.q = [0, 0, 0]; this.v = [0, 0, 0]; this.t = 0; this.k = 0; this.sol = 0; this.tire(0); this.place();
  }
  /** Où chaque morceau se trouve : le premier tourne sur son pied, les autres sur l'arête de derrière. */
  place() {
    const { x, e, coupes: C } = PIGNON, y0 = PIGNON.y0 - 1.15 * smooth(.25, 1.2, this.q[0]); let px = x - e, py = y0, u = -e;
    for (let k = 0; k < 3; k++) { const a = this.q[k], c = cos(a), s = sin(a), h = C[k + 1] - C[k]; const ox = px - c * u, oy = py - s * u; this.p[k].pose(ox, oy, 0, 0, 0, a); const M = this.p[k].m.ws; M.center.set(ox - s * h / 2, oy + c * h / 2, 0); px = ox + c * e - s * h; py = oy + s * e + c * h; u = e; if (k === 2) this.tete = [ox - s * h, oy + c * h]; }
  }
  /** k : de 0 (debout) à 1 (arrachés). */
  tire(k) { this.k = k; const f = k < 1 ? k * .30 : 1; for (const { o, z } of this.et) k < 1 ? o.pose(PIGNON.x - .34, PIGNON.y0 - .012, z, 0, 0, -f) : o.pose(PIGNON.x - 2.9 - abs(z) * .16, GND + .11, z * .94, z * .05, 0, -PI / 2); const s = 1.14 * sin(f); for (const { o, z } of this.ba) k < 1 ? o.pose(PIGNON.x - .22 - s, GND + .14 + .06 * f, z, 0) : o.pose(PIGNON.x - 3.9, GND + .10, z * .9, .12 * Math.sign(z)); }
  /** Bout de barre où la corde est nouée. */
  noeud(i) { const o = this.ba[i].o; return [o.x - .06, o.y, o.z]; }
  /** Avance la chute ; rend vrai quand tout est à terre. */
  tombe(dt) {
    this.t += dt; const n = 3; for (let j = 0; j < n; j++) { const h = dt / n, ent = this.q[0] < .42; for (let k = 0; k < 3; k++) { const g = ent ? .92 : [1.18, .84, .60][k]; this.v[k] += g * sin(max(.012, this.q[k])) * h; this.q[k] = min(PI / 2 + (k ? .02 : 0), this.q[k] + this.v[k] * h); if (ent) { this.q[k] = this.q[0]; this.v[k] = this.v[0]; } } }
    this.place(); return this.q[0] >= PI / 2 - .01;
  }
  montre(v) { for (const o of this.p) o.montre(v); }
  /** À terre : le mur devient un tas. */
  effondre() { this.montre(false); for (const { o } of this.et) o.montre(false); for (const { o } of this.ba) o.montre(false); const g = forge(647, tas); this.tas = this.Q.chose(g.geo, freeStone()).pose(0, GND, 0); this.tas.type = 'eboulis'; this.tas.m.ws.center.set(-23, GND, 0); return this.tas; }
}

/** Moellon jeté de travers, arêtes rongées. */
function moellon(b, x, y, z, hx, hy, hz, r, m = 1.1) {
  const a = r() * 6.28, p = (r() - .5) * m, q = (r() - .5) * m, ca = cos(a), sa = sin(a), cp = cos(p), sp = sin(p), cq = cos(q), sq = sin(q), R = ([u, v, t]) => { const v1 = v * cp - t * sp, t1 = v * sp + t * cp, u1 = u * cq - v1 * sq, v2 = u * sq + v1 * cq; return [ca * u1 + sa * t1, v2, -sa * u1 + ca * t1]; }, J = () => .84 + r() * .26, S = [-1, 1], C = {};
  for (const i of S) for (const j of S) for (const k of S) C[i + ',' + j + ',' + k] = R([i * hx * J(), j * hy * J(), k * hz * J()]);
  for (const [n, L, w, h] of [[[1, 0, 0], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]], hz, hy], [[-1, 0, 0], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]], hz, hy], [[0, 1, 0], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], hx, hz], [[0, -1, 0], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]], hx, hz], [[0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], hx, hy], [[0, 0, -1], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]], hx, hy]]) {
    const N = R(n), I = L.map((c, e) => { const P = C[c.join()], u = e === 1 || e === 2 ? 1 : 0, v = e > 1 ? 1 : 0; return b.v(x + P[0], y + P[1], z + P[2], ...N, u * 2 * w, v * 2 * h, (1 - u) * 2 * w, (1 - v) * 2 * h); }); b.quadI(I[0], I[1], I[2], I[3], 0);
  }
}
/** Le tas, long comme le mur était haut : un lit de gravats, et les pierres dessus. Repère du monde, sol à 0. */
function tas(b) {
  const r = b.r, X0 = -14.9, X1 = -31.0, large = t => t < .66 ? 5.7 : lerp(5.7, 1.0, (t - .66) / .34), nx = 26, nz = 18, H = (i, j) => { const t = i / nx, v = j / nz * 2 - 1, w = large(t) * 1.12, bord = smooth(0, .10, t) * smooth(1, .90, t) * smooth(1, .62, abs(v)), q = .5 + .5 * sin(i * 1.7 + j * 2.3) * cos(i * .9 - j * 1.1); return [lerp(X0, X1, t), -.05 + bord * (.24 + .50 * q * (t < .2 ? 1.25 : 1)), v * w]; };
  b.stone(0, MAT.RUBBLE); b.ao = 118; const G = []; for (let i = 0; i <= nx; i++) { const L = []; for (let j = 0; j <= nz; j++) { const p = H(i, j), a = H(min(nx, i + 1), j), c = H(max(0, i - 1), j), d = H(i, min(nz, j + 1)), e = H(i, max(0, j - 1)), dx = (a[1] - c[1]) / ((a[0] - c[0]) || -1), dz = (d[1] - e[1]) / ((d[2] - e[2]) || 1), l = hypot(dx, 1, dz); L.push(b.v(p[0], p[1], p[2], -dx / l, 1 / l, -dz / l, 2, 2, 2, 2)); } G.push(L); } for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) b.quadI(G[i][j + 1], G[i][j], G[i + 1][j], G[i + 1][j + 1], 0); b.ao = 255;
  for (let i = 0; i < 420; i++) { const t = r() ** .92, w = large(t), v = (r() * 2 - 1) * (r() < .16 ? 1.24 : 1), x = lerp(X0, X1, t) + (r() - .5), z = v * w, gros = r() < .22, s = gros ? .24 + r() * .10 : .13 + r() * .11, h = H(clamp(Math.round(t * nx), 0, nx), clamp(Math.round((v * .5 / 1.12 + .5) * nz), 0, nz))[1]; b.stone(0, MAT.ASHLAR); moellon(b, x, max(s * .45, h + s * (.25 + r() * .55)), z, s * (1.15 + r() * .75), s * (.52 + r() * .22), s * (.68 + r() * .32), r, 1.5); }
}

const PIERRES = {};
/** Une des trois pierres du vieux portail : vierge, ane, saint. */
export const pierre = (Q, nom) => Q.chose((PIERRES[nom] ||= (g => g.done || g.geo)(forge(77, b => epave(b, nom)))), vieillePierre());

/** Meubles de la maison d'Ameline, dans le repère de la maison. */
let MEUBLES = null;
export function meubles(Q) {
  const g = MEUBLES ||= forge(711, b => {
    const B = (a, c, u, v) => beam(b, a, c, u, v, 1), P = (a, c, r0, r1 = r0, m = WM.OAK, n = 8) => pole(b, a, c, r0, r1, 1, m, n), tour = (x, z, y, L, m, n = 14, t = 0) => { b.stone(1, m); b.tint = t; b.lathe(x, z, [profil(L.map(([r, h]) => [r, h + y]))], { n, g: 0 }); b.tint = 0; }, r = b.r;
    // la table contre le mur du nord : deux planches, deux tréteaux, deux écuelles, une cruche, un pain entamé
    for (const z of [-2.29, -2.02]) B([-1.10, .725, z], [.78, .725, z], .262, .042); for (const x of [-.82, .50]) { B([x, .675, -2.41], [x, .675, -1.90], .07, .06); for (const s of [-1, 1]) B([x, 0, -2.155 + s * .23], [x, .65, -2.155 + s * .09], .055, .055); }
    const T = .746, ec = (x, z) => { tour(x, z, T, [[.045, 0], [.062, .012], [.098, .052]], WM.OAK, 14, 1); tour(x, z, T, [[.098, .052], [.090, .050], [.055, .018]], WM.OAK, 14); tour(x, z, T, [[.080, .036], [.001, .036]], WM.HIDE, 14); }; ec(-.42, -2.02); ec(.24, -2.05); for (const [x, z, a] of [[-.42, -1.99, .3], [.24, -2.02, -.5]]) P([x, T + .045, z], [x + sin(a) * .16, T + .085, z + cos(a) * .10], .006, .005, WM.OAK, 5);
    tour(-.12, -2.27, T, [[.05, 0], [.085, .03], [.10, .11], [.072, .19], [.045, .225], [.056, .262]], WM.HIDE); tour(-.12, -2.27, T, [[.056, .262], [.046, .255], [.040, .20]], WM.HIDE); P([-.12 + .085, T + .20, -2.27], [-.12 + .13, T + .13, -2.27], .011, .011, WM.HIDE, 6); P([-.12 + .13, T + .13, -2.27], [-.12 + .095, T + .06, -2.27], .011, .011, WM.HIDE, 6);
    b.stone(1, WM.HIDE); b.lathe(.60, -2.17, [profil([[.02, T], [.125, T + .012], [.138, T + .045], [.105, T + .085], [.001, T + .098]])], { n: 14, g: 0 });
    // le lit clos par trois planches, au coin du sud et du couchant
    for (const x of [-2.36, -.42]) { B([x, .28, 1.52], [x, .28, 2.46], .09, .24); for (const z of [1.54, 2.44]) B([x, 0, z], [x, x < -1 ? .98 : .56, z], .075, .075); } for (const z of [1.52, 2.46]) B([-2.36, .30, z], [-.42, .30, z], .045, .20); B([-2.36, .80, 1.54], [-2.36, .80, 2.44], .045, .24);
    b.stone(1, WM.HAY); b.box(-2.31, -.47, .24, .43, 1.555, 2.425, [0, 0, -1, 0, 0, 0]); b.stone(1, 14); b.tint = 2; const nx = 14, nz = 7, L = []; for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { const u = i / nx, v = j / nz, e = v < .09 ? 1 : 0, y = .455 + .030 * sin(u * 7 + v * 3) * sin(v * PI) + .05 * sin(v * PI) - .20 * e; L.push(b.v(lerp(-1.82, -.45, u), y, lerp(1.50, 2.44, v), .12 * cos(u * 7), e ? .2 : 1, e ? -1 : .05, u * 1.4, v, 2, 2)); } for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const o = i * (nz + 1) + j; b.quadI(L[o + 1], L[o + nz + 2], L[o + nz + 1], L[o], 0); } b.tint = 0;
    b.stone(1, WM.CLOTH); b.lathe(-2.08, 1.99, [profil([[.02, .43], [.17, .455], [.20, .50], [.13, .555], [.001, .57]])], { n: 14, g: 0 });
    // le coffre, l'étagère et ses pots, l'escabeau, la quenouille
    for (let i = 0; i < 3; i++) B([2.20, .06 + i * .15, 1.30], [2.20, .06 + i * .15, 2.30], .42, .142); B([2.19, .485, 1.27], [2.19, .485, 2.33], .46, .04); for (const z of [1.45, 2.15]) { b.stone(1, WM.IRON); b.box(1.976, 1.988, .05, .50, z - .02, z + .02, [0, 0, 0, 0, 0, 0]); }
    B([2.28, 1.42, 1.18], [2.28, 1.42, 2.42], .24, .032); for (const z of [1.32, 2.26]) B([2.36, 1.20, z], [2.24, 1.40, z], .035, .035); tour(2.28, 1.36, 1.437, [[.045, 0], [.07, .05], [.066, .12], [.045, .15]], WM.HIDE); tour(2.28, 1.62, 1.437, [[.06, 0], [.085, .06], [.07, .13], [.05, .15]], WM.WICKER); tour(2.28, 2.10, 1.437, [[.05, 0], [.052, .09]], WM.OAK, 12, 1); tour(2.28, 1.86, 1.437, [[.055, 0], [.075, .035], [.05, .085]], WM.HIDE);
    tour(.46, .98, 0, [[.001, .405], [.165, .405], [.170, .385], [.165, .362], [.001, .362]], WM.OAK, 14); for (let i = 0; i < 3; i++) { const a = i * 2.094 + .4; P([.46 + cos(a) * .17, 0, .98 + sin(a) * .17], [.46 + cos(a) * .09, .37, .98 + sin(a) * .09], .020, .017, WM.OAK, 6); }
    P([-.36, .0, 2.32], [-.30, 1.46, 2.47], .010, .010, WM.OAK, 6); tour(-.306, 2.462, 0, [[.012, 1.20], [.055, 1.27], [.060, 1.36], [.020, 1.47]], WM.CLOTH, 10);
    // le balai de genêt derrière la porte, l'ail et les oignons à la poutre
    P([-2.33, .30, -.18], [-2.40, 1.48, -.06], .013, .012, WM.OAK, 6); for (let i = 0; i < 26; i++) { const a = r() * 6.28, q = r() * .085; P([-2.33 + cos(a) * .022, .36, -.18 + sin(a) * .022], [-2.31 + cos(a) * q, .02, -.19 + sin(a) * q * 1.4], .0035, .002, WM.WICKER, 4); }
    for (const [z, n, m] of [[.62, 8, WM.HIDE], [.98, 7, WM.CLOTH], [1.90, 6, WM.HIDE]]) { P([-1.02, 2.06, z], [-1.02, 2.06 - n * .062, z], .008, .008, WM.HAY, 5); for (let i = 0; i < n; i++) { const a = i * 2.4; tour(-1.02 + cos(a) * .042, z + sin(a) * .042, 1.99 - i * .060, [[.003, -.030], [.034, -.012], [.036, .010], [.014, .032], [.003, .050]], m, 8); } }
    // l'âtre : la crémaillère et son pot
    P([1.30, 2.14, 1.02], [1.30, 1.10, 1.02], .009, .009, WM.IRON, 5); for (let i = 0; i < 9; i++) P([1.285, 1.16 + i * .10, 1.02], [1.318, 1.16 + i * .10, 1.02], .012, .012, WM.IRON, 5); for (const s of [-1, 1]) P([1.30 + s * .155, .80, 1.02], [1.30, 1.11, 1.02], .006, .006, WM.IRON, 5); tour(1.30, 1.02, .50, [[.001, 0], [.11, .012], [.175, .10], [.172, .19], [.150, .262], [.165, .305]], WM.IRON, 16); tour(1.30, 1.02, .50, [[.165, .305], [.148, .295], [.150, .20]], WM.IRON, 16); tour(1.30, 1.02, .50, [[.150, .232], [.001, .236]], WM.HIDE, 16);
    // le poteau du milieu, et la taille d'un enfant, d'année en année
    B([-.18, 0, .30], [-.18, 2.06, .30], .17, .17); B([-.18, 2.24, .30], [-.18, 4.66, .05], .15, .15); for (const [y, l] of [[.93, .070], [1.06, .058], [1.17, .066], [1.245, .060], [1.40, .072], [1.53, .062], [1.625, .068], [1.665, .060]]) { b.stone(1, 11); b.box(-.18 - l * .72, -.18 + l * .6, y - .0045, y + .0045, .2125, .2160, [0, 0, 0, 0, 0, 0]); }
  }).geo; const o = Q.chose(g); o.pose(CHAUMIERE.x, GND + .06, CHAUMIERE.z, 0); o.m.ws.radius += .5; o.murs = true; return o;
}
/** Une goutte qui tombe du chaume dans un seau : elle grossit, lâche, sonne. ou : [x, y du chaume, z, y de l'eau]. */
export function goutte(Q, [x, y1, z, y0]) { const o = Q.chose('larme'); let t = random(); o.montre(false); return Q.chaque(dt => { const a = t; t += dt; const T = 1.55, ch = Math.sqrt(2 * (y1 - y0) / 9.81); if (t < T) { o.montre(t > T - .5); o.pose(x, y1 - .012 * clamp((t - T + .5) / .5), z); } else if (t < T + ch) { const d = t - T; o.montre(true).pose(x, y1 - .012 - 4.905 * d * d, z); } else { if (a < T + ch) { Q.J.son('goutte'); Q.M.fx.goutte?.(x, y0, z); } t = 0; o.montre(false); } }); }
