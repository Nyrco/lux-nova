import { frame } from '../arch/builder.js';
import { beam } from '../arch/roof.js';
import { WM, pole } from '../world/works.js';
import { chassis } from '../world/brouette.js';
import { rng } from '../core/util.js';
const { PI, sin, cos, hypot, min, max, abs } = Math;

// Des choses à moitié faites, et des choses mises ensemble : la pierre que le ciseau dégrossit bout par bout, le tronc à demi équarri,
// la brouette chargée de pierres, le plateau qui monte au bout de la corde.

/** Un pavé posé de travers. C : son milieu ; U, V : ses axes (long, haut) ; h : ses demi-côtés. */
function pave(b, C, U, V, [hx, hy, hz], mat = WM.CUT) {
  const W = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]], P = (i, j, k) => [0, 1, 2].map(q => C[q] + U[q] * hx * i + V[q] * hy * j + W[q] * hz * k); b.stone(1, mat);
  const f = (A, B, D, E, N) => b.quad(...A, ...B, ...D, ...E, N[0], N[1], N[2], 0), n = (v, s) => v.map(x => x * s);
  f(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), V); f(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), n(V, -1)); f(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), W); f(P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1), n(W, -1)); f(P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), U); f(P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), n(U, -1));
}
/** La peau rude d'une pierre sortie de la carrière, de x = a à x = c. On taille de droite à gauche : le ciseau penche du côté du maillet. */
function brute(b, a, c) {
  const r = b.r, j = (v, s = 1) => v * (.92 + r() * .24) + (r() - .5) * .03 * s; for (const [x0, x1, y0, y1, z] of [[-.27, .27, -.13, .15, .19], [-.18, .10, .10, .19, .12], [.02, .29, -.12, .06, .22]]) {
    const u = max(a, x0), v = min(c, x1); if (v - u < .04) continue; b.stone(.9, WM.CUT); const X = x => x === a || x === c ? x : j(x), lo = [[u, z], [v, z], [v, -z], [u, -z]].map(([x, q]) => [X(x), y0, j(q)]), hi = [[u, z], [v, z], [v, -z], [u, -z]].map(([x, q]) => [x === a || x === c ? x : j(x) * .93, j(y1), j(q) * .9]);
    const f = (A, B, C, D) => { const p = [0, 1, 2].map(i => B[i] - A[i]), q = [0, 1, 2].map(i => D[i] - A[i]), n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], l = hypot(...n) || 1; b.quad(...A, ...B, ...C, ...D, n[0] / l, n[1] / l, n[2] / l, 0); }; f(hi[0], hi[1], hi[2], hi[3]); for (let i = 0; i < 4; i++) { const k = (i + 1) % 4; f(lo[i], lo[k], hi[k], hi[i]); }
  }
}
/** Un moellon de fondation : une pierre à peine dégrossie, plate dessus et dessous pour tenir dans son lit. n : laquelle. C : son milieu ; U, V : ses axes (long, haut). */
export const MOELLONS = 6, MOELLON = [.54, .27, .42];
function moellon(b, n, C = [0, 0, 0], U = [1, 0, 0], V = [0, 1, 0]) {
  const r = rng(71 + n * 13), W = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]], [L, H, P] = MOELLON, m = 9 + n % 3, ex = [5, 3, 7, 3.6, 9, 4][n % 6], tw = r() * .5, bosse = Array.from({ length: m }, () => .92 + .15 * r()), biais = [(r() - .5) * .16, (r() - .5) * .16], pente = [(r() - .5) * .07, (r() - .5) * .07];
  const pt = (i, y, e) => { const a = (i + tw + .3 * (r() - .5)) / m * 2 * PI, c = cos(a), s = sin(a), k = (abs(c) ** ex + abs(s) ** ex) ** (-1 / ex) * bosse[i] * e * (.96 + .07 * r()), x = c * k, z = s * k; return [(x + biais[0] * y / H * .5 + biais[1] * z * .5) * L / 2, y + (y > 0 ? pente[0] * x + pente[1] * z : 0) + (r() - .5) * .014, z * P / 2]; };
  const T = [[-.50, .88], [-.28, 1.01], [.20 + .12 * r(), 1], [.50, .87]].map(([y, e]) => Array.from({ length: m }, (_, i) => pt(i, y * H, e))), w = p => [0, 1, 2].map(q => C[q] + U[q] * p[0] + V[q] * p[1] + W[q] * p[2]);
  const f = (plat, ...Q) => { const [A, B, D, E] = Q.map(w), p = [0, 1, 2].map(i => D[i] - A[i]), q = [0, 1, 2].map(i => E[i] - B[i]), o = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], l = hypot(...o) || 1; b.quad(...A, ...B, ...D, ...E, o[0] / l, o[1] / l, o[2] / l, 0, plat); };
  b.stone(1, WM.CUT); for (let j = 0; j < 3; j++) for (let i = 0; i < m; i++) { const k = (i + 1) % m; f(false, T[j][k], T[j][i], T[j + 1][i], T[j + 1][k]); }
  for (const [R, s] of [[T[3], 1], [T[0], 0]]) for (let i = 0; i * 2 + 3 < m + 1; i++) { /* le dessus et le dessous : des bandes d'un bord à l'autre, sans arête */ const q = [i, i + 1, m - 2 - i, m - 1 - i]; if (q[1] > q[2]) break; const Q = q.map(k => R[k]); f(true, ...(s ? Q.reverse() : Q)); }
}
/** Une feuille de pierre : trois lobes qui sortent du bloc. */
function feuille(b, x) { for (const [u, h, w] of [[0, .165, .026], [-.036, .125, .019], [.036, .125, .019]]) { let p = [x, -.055, .100]; for (let j = 1; j <= 4; j++) { const t = j / 4, q = [x + u * 1.25 * sin(t * PI / 2), -.055 + h * t, .100 + .034 * sin(t * PI * .92)]; pole(b, p, q, w * (.55 + .45 * sin((t - .25) * PI)), w * (.55 + .45 * sin(t * PI)), 1, WM.CUT, 7); p = q; } } }
/** Les nombres de coups qu'il faut, et ce qu'on voit entre deux. */
export const ETATS = { bloc: ['brut', 'taille1', 'taille2'], claveau: ['brut', 'claveau0', 'claveau1', 'claveau2'], solive: ['bille', 'bille1', 'bille2', 'bille3', 'bille4', 'bille5'] };
const NB = ETATS.solive.length;
/** Où en est la hachette le long du tronc, après k coups. */
export const auTronc = k => -1.15 + 2.3 * k / NB;

const INCL = .1626, CI = cos(INCL), SI = sin(INCL), caisse = (u, h, z = 0) => [u * CI + h * SI, .488 - u * SI + h * CI, z], UB = [CI, -SI, 0], VB = [SI, CI, 0];
/** Ce qu'on met dans une brouette, selon le nombre. */
const CHARGE = {
  B(b, n) { const L = [[-.255, .135, .03], [.235, .135, -.02], [-.01, .398, .01]]; for (let i = 0; i < n; i++) { const [u, h, z] = L[i]; pave(b, caisse(u, h, z), UB, VB, [.23, .13, .16]); } },
  M(b, n) { const L = [[-.255, .140, .03], [.235, .140, -.02], [-.01, .405, .01]]; for (let i = 0; i < n; i++) { const [u, h, z] = L[i]; moellon(b, i, caisse(u, h, z), UB, VB); } },
  V(b, n) { const L = [[-.32, .135, .0], [-.02, .135, .03], [.29, .135, -.01]]; for (let i = 0; i < n; i++) { const [u, h, z] = L[i]; pave(b, caisse(u, h, z), [0, 0, 1], VB, [.19, .13, .13]); } },
  P(b, n) { b.tint = 2; for (let i = 0; i < n; i++) pave(b, caisse(.02 + .012 * i, .262 + .026 * i, (i % 2 - .5) * .02), UB, VB, [.46, .010, .40], WM.IRON); b.tint = 0; },
};
/** Le plateau de levage : des planches, quatre cordes, un anneau. */
function plateau(b) { for (let i = 0; i < 4; i++) beam(b, [-.54, .03, -.255 + i * .17], [.54, .03, -.255 + i * .17], .162, .04, 1); for (const s of [-1, 1]) beam(b, [s * .40, -.01, -.33], [s * .40, -.01, .33], .08, .05, 1); for (const s of [-1, 1]) for (const q of [-1, 1]) pole(b, [s * .47, -.01, q * .30], [0, 1.02, 0], .012, .012, 1, WM.ROPE, 6); b.stone(1, WM.IRON); for (let i = 0; i < 10; i++) { const a = i / 10 * 2 * PI, c = (i + 1) / 10 * 2 * PI; pole(b, [0, 1.07 + .055 * cos(a), .055 * sin(a)], [0, 1.07 + .055 * cos(c), .055 * sin(c)], .012, .012, 1, WM.IRON, 6); } }
export const HAUT_PLATEAU = 1.12;

/** Ajoute ces formes à toutes les autres. */
export function charges(F) {
  F.taille1 = b => { b.stone(1, WM.CUT); b.box(.07, .23, -.13, .13, -.16, .16, [0, 0, -1, 0, 0, 0]); brute(b, -.30, .075); }; F.taille2 = b => { b.stone(1, WM.CUT); b.box(-.09, .23, -.13, .13, -.16, .16, [0, 0, -1, 0, 0, 0]); brute(b, -.30, -.085); };
  const clav = n => b => { b.stone(1, WM.CUT); b.box(-.19, .19, -.13, .13, -.13, .10, [0, 0, -1, 0, 0, 0]); pole(b, [-.19, -.095, .108], [.19, -.095, .108], .032, .032, 1, WM.CUT, 9); for (let i = 0; i < n; i++) feuille(b, (1 - i) * .125); if (n < 3) { const x = .19 - n * .127; b.stone(.9, WM.CUT); b.box(-.185, x, -.055, .125, .095, .128, [0, 0, 0, 0, 0, 0]); } }; for (let i = 0; i < 3; i++) F['claveau' + i] = clav(i); F.claveau = clav(3);
  for (let n = 0; n < MOELLONS; n++) F['moellon' + n] = b => moellon(b, n);
  for (let k = 1; k < NB; k++) F['bille' + k] = b => { const x = auTronc(k); beam(b, [-1.15, 0, 0], [x, 0, 0], .22, .22, 1); pole(b, [x - .02, 0, 0], [1.15, 0, 0], .153, .145, 1, WM.BARK, 12); };
  for (const g in CHARGE) for (let n = 1; n <= 3; n++) F['brouette' + g + n] = b => { chassis(b); CHARGE[g](b, n); };
  const mets = (type, x, y, z, a) => b => { const f = b.f; b.f = frame(x, z, a, y); F[type](b); b.f = f; }, sur = (nom, L) => { for (let n = 1; n <= L.length; n++) F['pl' + nom + n] = b => { plateau(b); for (let i = 0; i < n; i++) L[i](b); }; };
  const y = .05; sur('bloc', [[0, .02], [-.345, 0], [.345, -.02]].map(([x, z], i) => mets('bloc', x, y + .13, z, PI / 2 + .04 * (i - 1)))); sur('voussoir', [[0, .02], [-.29, 0], [.29, -.02]].map(([x, z], i) => mets('voussoir', x, y + .13, z, PI / 2 + .05 * (i - 1)))); sur('claveau', [[0, .02], [-.29, 0], [.29, -.02]].map(([x, z], i) => mets('claveau', x, y + .13, z, PI / 2 + .05 * (i - 1))));
  F.plvide = plateau; F.pileD = b => { for (let i = 0; i < 4; i++) mets('dalle', .012 * (i % 2), i * .082, .01 * (i % 3), .05 * (i % 3 - 1))(b); };
  sur('mixte', [mets('seauMortier', .33, y, .02, .6), mets('bloc', -.02, y + .13, 0, PI / 2 + .03), mets('bloc', -.37, y + .13, .02, PI / 2 - .04)]); sur('feuilleP', [0, 1, 2].map(i => mets('feuilleP', .008 * i, y + .002 + i * .034, .006 * i, .03 * (i - 1))));
}
