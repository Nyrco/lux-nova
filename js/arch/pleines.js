import * as THREE from 'three';
import { MAT } from './builder.js';
const { hypot, max, min, abs } = Math;

// Une pierre qu'on prend dans ses mains se voit de tous les côtés. Or le modèle ne dessine que ce qui se voit d'un mur fini : le lit de dessous, les joints, le bout
// d'une moulure manquent presque toujours. Ici on referme chaque pierre : on suit le bord de ce qui manque, et l'on y met des faces planes.

const PRES = .0045, G = 1 / PRES;
const nor = (a, b, c) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; };
const sca = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Les points confondus, à quelques millimètres près : chaque face déborde un peu sur ses voisines. */
function soude(P, V) {
  const N = new Map(), Q = [], de = new Map(); for (const v of V) {
    const p = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], [x, y, z] = p.map(q => Math.floor(q * G)); let k = -1; for (let i = x - 1; i <= x + 1 && k < 0; i++) for (let j = y - 1; j <= y + 1 && k < 0; j++) for (let l = z - 1; l <= z + 1 && k < 0; l++) for (const c of N.get(i + ',' + j + ',' + l) || []) if (hypot(Q[c][0] - p[0], Q[c][1] - p[1], Q[c][2] - p[2]) < PRES) { k = c; break; }
    if (k < 0) { k = Q.length; Q.push(p); const c = x + ',' + y + ',' + z; N.get(c)?.push(k) || N.set(c, [k]); } de.set(v, k);
  } return { Q, de };
}
/** Les contours de ce qui manque, dans le sens où il faut les remplir. */
export function contours(T) {
  const A = new Map(), cle = (a, b) => a * 65536 + b; for (const [a, b, c] of T) for (const [u, v] of [[a, b], [b, c], [c, a]]) { const r = A.get(cle(v, u)); if (r) r > 1 ? A.set(cle(v, u), r - 1) : A.delete(cle(v, u)); else A.set(cle(u, v), (A.get(cle(u, v)) || 0) + 1); }
  const S = new Map(); for (const [k, n] of A) { const u = floor65(k), v = k - u * 65536; for (let i = 0; i < n; i++) S.get(v)?.push(u) || S.set(v, [u]); }
  const L = []; for (; ;) { let d = -1; for (const [v, q] of S) if (q.length) { d = v; break; } if (d < 0) return L; const C = [d], rang = new Map([[d, 0]]); let v = d; for (; ;) { const q = S.get(v); if (!q?.length) break; v = q.pop(); if (rang.has(v)) { const i = rang.get(v), B = C.splice(i); for (const w of B) rang.delete(w); if (B.length > 2) L.push(B); } rang.set(v, C.length); C.push(v); } }
}
const floor65 = k => Math.floor(k / 65536);
/** Un contour plat se découpe comme une feuille ; un contour qui tourne un angle (deux faces voisines qui manquent), par les plus grands volumes, sans jamais se recouvrir. */
function remplit(C, Q) {
  const P = C.map(k => Q[k]), n = P.length, m = [0, 1, 2].map(i => P.reduce((s, p) => s + p[i], 0) / n), N = [0, 0, 0]; for (let i = 0; i < n; i++) { const c = nor(m, P[i], P[(i + 1) % n]); for (let j = 0; j < 3; j++) N[j] += c[j]; } const l = hypot(...N), plat = l > 1e-6 && P.every(p => abs(sca([p[0] - m[0], p[1] - m[1], p[2] - m[2]], N)) < .012 * l);
  if (n === 3) return { F: [[0, 1, 2]], plat, N, l };
  if (plat) { const w = N.map(v => v / l), a = abs(w[0]) < .8 ? [1, 0, 0] : [0, 1, 0], u = [a[1] * w[2] - a[2] * w[1], a[2] * w[0] - a[0] * w[2], a[0] * w[1] - a[1] * w[0]], lu = hypot(...u), U = u.map(v => v / lu), V = [w[1] * U[2] - w[2] * U[1], w[2] * U[0] - w[0] * U[2], w[0] * U[1] - w[1] * U[0]]; return { F: THREE.ShapeUtils.triangulateShape(P.map(p => new THREE.Vector2(sca(p, U), sca(p, V))), []), plat, N, l }; }
  if (n > 72) return { F: Array.from({ length: n - 2 }, (_, i) => [0, i + 1, i + 2]), plat, N, l };
  const W = Array.from({ length: n }, () => new Float64Array(n)), K = Array.from({ length: n }, () => new Int16Array(n)); for (let e = 2; e < n; e++) for (let i = 0; i + e < n; i++) { const j = i + e; let b = -1e9, bk = i + 1; for (let k = i + 1; k < j; k++) { const c = nor(P[i], P[k], P[j]), v = sca(c, [P[i][0] - m[0], P[i][1] - m[1], P[i][2] - m[2]]) / 6 - .006 * hypot(...c) + W[i][k] + W[k][j]; if (v > b) { b = v; bk = k; } } W[i][j] = b; K[i][j] = bk; }
  const F = [], va = (i, j) => { if (j < i + 2) return; const k = K[i][j]; F.push([i, k, j]); va(i, k); va(k, j); }; va(0, n - 1); return { F, plat, N, l };
}
/** Les deux bouts d'une pierre moulurée : son profil, plein. */
export function bouts(b, posF, q0, q1, strips, dOff) {
  const L = strips.flat().filter((p, i, A) => !i || hypot(p[0] - A[i - 1][0], p[1] - A[i - 1][1]) > 1e-4); if (hypot(L[0][0] - L[L.length - 1][0], L[0][1] - L[L.length - 1][1]) < 1e-4) L.pop(); const F = THREE.ShapeUtils.triangulateShape(L.map(p => new THREE.Vector2(p[0], p[1])), []);
  for (const [q, s] of [[q0, -1], [q1, 1]]) { const e = 1e-3 * (q1 > q0 ? 1 : -1), A = posF(q - (s > 0 ? e : 0), 0), B = posF(q + (s > 0 ? 0 : e), 0), ts = (B[0] - A[0]) * s, ty = (B[1] - A[1]) * s, V = L.map(p => { const P = posF(q, p[0]); return b.v(P[0], P[1], p[1] + dOff, ts, ty, 0, 1, 1, 1, 1); }); for (const [i, j, k] of F) b.tri(V[i], V[j], V[k], 2); }
}
/** Une face d'une bande qui s'enroule (tige d'un crochet) : la première se tourne d'après ses normales, les autres suivent son sens. Rend ce sens. */
export function suit(b, i, j, k, l, g, sens) {
  const I = b.idx[g]; if (sens === undefined) { const n = I.n; b.quadI(i, j, k, l, g); return I.n > n ? I.a[n + 1] === j : undefined; } I.need(6); for (const v of sens ? [i, j, k, i, k, l] : [i, k, j, i, l, k]) I.a[I.n++] = v; return sens;
}
/** Un moellon de voûte, gauchi : P, les coins de sa face vue ; N, ses normales ; D, le sens de son épaisseur ; E, son appareil ; ez, son épaisseur ; on, ceux de ses chants qu'on dessine. Le sens des faces vient du voûtain entier (endroit), jamais d'une normale : là où il se vrille, elle tromperait. */
export function moellon(b, P, N, D, E, ez, endroit, on) {
  if (b.sid) { /* un bout si vrillé qu'aucune diagonale ne le garde à l'endroit s'épaissit dans son propre sens */
    const n = [[1, 2, 3], [3, 0, 1]].map(([i, j, k]) => { const q = nor(P[i], P[j], P[k]), l = hypot(...q) || 1; return q.map(x => x / l); }), u = n.map(q => sca(q, D[1])); if (abs(u[0]) > .05 && (u[0] * u[1] < 0 || abs(u[1]) < .2)) { const s = n[0].map((x, k) => (x + n[1][k]) * Math.sign(u[0])), l = hypot(...s); if (l > .4) D = P.map(() => s.map(x => x / l)); }
  }
  const O = P.map((p, i) => p.map((x, k) => x - D[i][k] * ez[i])), plis = [[0, 1, 2, 3], [1, 2, 3, 0]].map(([i, j, k, l]) => { const a = nor(P[i], P[j], P[k]), c = nor(P[i], P[k], P[l]), u = sca(a, D[j]) / (hypot(...a) || 1), v = sca(c, D[l]) / (hypot(...c) || 1); return u * v > 0 ? min(abs(u), abs(v)) : -1; });
  const R = plis[1] > plis[0] + .05 ? 1 : 0, tour = [R, R + 1, R + 2, R, R + 2, (R + 3) % 4]; /* un carreau gauchi se plie selon la diagonale qui ne le retourne pas, la même devant et derrière */
  const f = (V, g, T = [0, 1, 2, 0, 2, 3]) => { const I = b.idx[g]; I.need(6); for (const k of endroit ? [0, 1, 2, 3, 4, 5] : [0, 2, 1, 3, 5, 4]) I.a[I.n++] = V[T[k]]; };
  if (b.sid) { /* pris en main, chaque bout de moellon est un volume à lui seul : à la naissance, où le voûtain se replie, on le retourne */ const vol = (a, c, e) => sca([a[0] - P[0][0], a[1] - P[0][1], a[2] - P[0][2]], nor([0, 0, 0], [c[0] - P[0][0], c[1] - P[0][1], c[2] - P[0][2]], [e[0] - P[0][0], e[1] - P[0][1], e[2] - P[0][2]])); let v = 0; for (const t of [0, 3]) { const [i, j, k] = tour.slice(t, t + 3); v += vol(P[i], P[j], P[k]) - vol(O[i], O[j], O[k]); } for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; v += vol(P[j], P[i], O[i]) + vol(P[j], O[i], O[j]); } endroit = v > 0; on = [1, 1, 1, 1]; }
  f(P.map((p, i) => b.v(...p, ...N[i], ...E[i])), 0, tour); const m = b.mat; b.mat = MAT.RUBBLE; f([0, 3, 2, 1].map(i => b.v(...O[i], -N[i][0], -N[i][1], -N[i][2], ...E[i])), 0, tour); b.mat = m;
  for (let i = 0; i < 4; i++) if (on[i]) { const j = (i + 1) % 4, q = [P[j], P[i], O[i], O[j]], h = nor(q[0], q[1], q[2]), g = nor(q[0], q[2], q[3]), l = (endroit ? 1 : -1) * (hypot(h[0] + g[0], h[1] + g[1], h[2] + g[2]) || 1); f(q.map(x => b.v(...x, (h[0] + g[0]) / l, (h[1] + g[1]) / l, (h[2] + g[2]) / l, 1, 1, 1, 1)), 2); }
}
/** Un relief taillé dans le parement d'un mur (soubassement, bandeau) : chaque pierre du mur en porte sa part, coupée à ses joints. C : son profil [y, saillie], de bas en haut ; d : le nu du mur, dir : le côté de la saillie. */
export function relief(b, C, s0, s1, d, dir, mat) {
  const f = { ...b.f }; b.apres.push(() => {
    const g = b.f; b.f = f; b.lie = 1; const H = b.loc.map((q, k) => ({ q, k })).filter(({ q }) => q && !q.lie && q.f.ox === f.ox && q.f.oz === f.oz && q.f.sx === f.sx && abs((dir < 0 ? q.d0 : q.d1) - d) < .02 && q.s1 > s0 + .02 && q.s0 < s1 - .02 && q.y1 > C[0][0] - .5 && q.y0 < C[C.length - 1][0]), haut = max(...H.map(h => h.q.y1)), bas = min(...H.map(h => h.q.y0));
    for (const { q, k } of H) {
      const y0 = q.y0 < bas + .02 ? -99 : q.y0, y1 = q.y1 > haut - .02 ? 99 : q.y1, a = max(s0, q.s0), c = min(s1, q.s1); let P = C.map(p => p.slice()); for (const [y, sg] of [[y0, 1], [y1, -1]]) { const N = []; P.forEach((p, i) => { const r = P[(i + 1) % P.length], u = (p[0] - y) * sg, v = (r[0] - y) * sg; if (u >= 0) N.push(p); if (u * v < 0) N.push([y, p[1] + (r[1] - p[1]) * u / (u - v)]); }); P = N; } if (P.length < 3 || c - a < .02) continue;
      b.hote = k; b.stone(q.t + 1e-4, mat); P.forEach((p, i) => { const r = P[(i + 1) % P.length], dy = r[0] - p[0], dz = r[1] - p[1]; if (p[1] < 1e-4 && r[1] < 1e-4 || hypot(dy, dz) < 1e-4) return; b.quad(a, p[0], d + dir * p[1], c, p[0], d + dir * p[1], c, r[0], d + dir * r[1], a, r[0], d + dir * r[1], 0, -dz, dir * dy, 0); });
    }
    b.f = g; b.lie = 0; b.hote = null;
  });
}
/** Les faces à qui personne n'a donné de place dans la matière (bouts de moulure, joints, dessus de chapiteau) étaient lisses comme du savon : on y déroule la pierre à plat, à l'échelle. Une face mesure moins de 4 m, ou bien on l'agrandit. */
const UN = 16384, sage = v => abs(v - UN) < 2;
export function grain(b) {
  const E = b.edg.a, P = b.pos.a, N = b.nor.a, M = b.inf.a, n = b.nv, pere = new Int32Array(n).fill(-1); let k = 0; for (let i = 0; i < n; i++) { const e = i * 4; if (M[e + 1] <= MAT.SCULPT && sage(E[e]) && sage(E[e + 1]) && sage(E[e + 2]) && sage(E[e + 3])) { pere[i] = i; k++; } } if (!k) return 0;
  const chef = i => { while (pere[i] !== i) i = pere[i] = pere[pere[i]]; return i; }, non = new Set(); for (const { a, n: m } of b.idx) for (let t = 0; t < m; t += 3) { const [x, y, z] = [a[t], a[t + 1], a[t + 2]], s = (pere[x] >= 0) + (pere[y] >= 0) + (pere[z] >= 0); if (!s) continue; if (s < 3) { for (const v of [x, y, z]) if (pere[v] >= 0) non.add(v); continue; } const r = chef(x); pere[chef(y)] = r; pere[chef(z)] = r; }
  const G = new Map(), hors = new Set([...non].map(chef)); for (let i = 0; i < n; i++) if (pere[i] >= 0) { const r = chef(i); if (!hors.has(r)) G.get(r)?.push(i) || G.set(r, [i]); }
  for (const V of G.values()) {
    const m = [0, 0, 0]; for (const i of V) for (let j = 0; j < 3; j++) m[j] += N[i * 4 + j]; const l = hypot(...m) || 1, w = m.map(v => v / l), a = abs(w[1]) < .8 ? [0, 1, 0] : [1, 0, 0], u = [a[1] * w[2] - a[2] * w[1], a[2] * w[0] - a[0] * w[2], a[0] * w[1] - a[1] * w[0]], lu = hypot(...u) || 1, U = u.map(v => v / lu), W = [w[1] * U[2] - w[2] * U[1], w[2] * U[0] - w[0] * U[2], w[0] * U[1] - w[1] * U[0]];
    const q = V.map(i => { const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; return [sca(p, U), sca(p, W)]; }), x0 = min(...q.map(p => p[0])), y0 = min(...q.map(p => p[1])), e = max(...q.map(p => max(p[0] - x0, p[1] - y0))), z = min(1, 3.5 / (e || 1)); V.forEach((i, j) => { E[i * 4] = (q[j][0] - x0) * z * UN + .42 * UN; E[i * 4 + 1] = (q[j][1] - y0) * z * UN + .42 * UN; });
  } return G.size;
}
/** Referme les pierres d'un maçon qui les suit une à une (Mason.suivi). Les faces ajoutées vont avec celles qu'on ne voit que pendant le chantier. */
export function ferme(b) {
  const P = b.pos.a, T = new Map(), sid = b.sid; for (const g of [0, 1, 2]) { const I = b.idx[g]; for (let i = 0; i < I.n; i += 3) { const k = sid[I.a[i]]; T.get(k)?.push([I.a[i], I.a[i + 1], I.a[i + 2]]) || T.set(k, [[I.a[i], I.a[i + 1], I.a[i + 2]]]); } }
  const neuf = []; for (const [k, L] of T) {
    const q = b.loc[k]; if (min(q.s1 - q.s0, q.y1 - q.y0, q.d1 - q.d0) < .03) continue; const { Q, de } = soude(P, new Set(L.flat())), t = L.map(f => f.map(v => de.get(v))).filter(([a, b, c]) => a !== b && b !== c && c !== a), v0 = L[0][0];
    for (const C of contours(t)) { const R = remplit(C, Q), X = C.map(c => Q[c]); neuf.push({ k, v0, X, ...R }); }
  }
  const { f, sid: s0, o } = b; b.f = { ox: 0, oy: 0, oz: 0, sx: 1, sz: 0, dx: 0, dz: 1 }; b.sid = null; const inf = [b.rn, b.mat, b.ao, b.tint];
  for (const { k, v0, X, F, plat, N, l } of neuf) {
    b.o = b.ord.a[v0]; [b.rn, b.mat, b.ao, b.tint] = b.inf.a.subarray(v0 * 4, v0 * 4 + 4); const I = b.idx[2], n0 = b.nv, met = (i, j, m) => { I.need(3); I.a[I.n++] = i; I.a[I.n++] = j; I.a[I.n++] = m; };
    if (plat) { if (l < 1e-4) continue; const w = N.map(v => v / l); let E = X.map(() => [1, 1, 1, 1]); if (X.length === 4) { const e = (i, j) => hypot(X[i][0] - X[j][0], X[i][1] - X[j][1], X[i][2] - X[j][2]), w0 = e(0, 1), h1 = e(1, 2), w1 = e(2, 3), h0 = e(3, 0); E = [[0, 0, w0, h0], [w0, 0, 0, h1], [w1, h1, 0, 0], [0, h0, w1, 0]]; } const V = X.map((p, i) => b.v(p[0], p[1], p[2], w[0], w[1], w[2], ...E[i])); for (const [i, j, m] of F) { const c = nor(X[i], X[j], X[m]); if (hypot(...c) < 1e-7) continue; sca(c, w) > 0 ? met(V[i], V[j], V[m]) : met(V[i], V[m], V[j]); } } else for (const t of F) { const c = nor(...t.map(i => X[i])), a = hypot(...c); if (a < 1e-5) continue; const V = t.map(i => b.v(...X[i], c[0] / a, c[1] / a, c[2] / a, 1, 1, 1, 1)); met(...V); }
    for (let i = n0; i < b.nv; i++) sid.push(k);
  }
  b.f = f; b.sid = s0; b.o = o; [b.rn, b.mat, b.ao, b.tint] = inf; return neuf.length;
}
