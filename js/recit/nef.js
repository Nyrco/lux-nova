import { Quaternion, Vector3 } from 'three';
import { Mason, frame } from '../arch/builder.js';
import { WM } from '../world/works.js';
import { Marque } from './objets.js';
import { devant } from './gestes.js';
import { clamp, lerp } from '../core/util.js';
const { PI, sin, cos, max, min, random } = Math;

// Les piles de la nef, quand elles n'ont encore que trois assises : c'est là qu'on voit si l'ouvrage est bon.
const forge = (seed, f) => { const b = new Mason(seed); b.f = frame(0, 0, 0); f(b); return b.finish().geo; };
/** Une pierre taillée. teinte : 1 grise et dure, 2 jaune et tendre, 3 litée ; debout : ses feuilles montent au lieu d'être couchées. */
function bloc(b, x0, x1, y0, y1, z0, z1, teinte, debout = 0) {
  b.stone(1, WM.CUT); b.tint = teinte; const w = x1 - x0, h = y1 - y0, l = z1 - z0;
  for (const [n, P, q] of [[[0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], w], [[1, 0, 0], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], l], [[0, 0, -1], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], w], [[-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], l]]) { const I = P.map((p, i) => { const u = i === 1 || i === 2 ? 1 : 0, v = i > 1 ? 1 : 0, e = [u * q, v * h, (1 - u) * q, (1 - v) * h]; return b.v(...p, ...n, ...(debout ? [e[1], e[0], e[3], e[2]] : e)); }); b.quadI(...I, 0); }
  b.tint = teinte === 3 ? (debout ? 3 : 4) : teinte; b.quadI(...[[x0, z1, 0, 0], [x1, z1, 1, 0], [x1, z0, 1, 1], [x0, z0, 0, 1]].map(([x, z, u, v]) => b.v(x, y1, z, 0, 1, 0, u * w, v * l, (1 - u) * w, (1 - v) * l)), 0); b.tint = 0;
}
/** Une assise de quatre pierres : j, place du joint ; T, leurs teintes (devant à gauche, devant à droite, derrière). */
function assise(b, y0, y1, h, j, T, k = 0) { const g = .005, m = .06 * (j > 0 ? 1 : -1); bloc(b, -h, j - g, y0, y1, m + g, h, T[0], k === 1); bloc(b, j + g, h, y0, y1, m + g, h, T[1], k === 2); bloc(b, -h, -j - g, y0, y1, -h, m - g, T[2]); bloc(b, -j + g, h, y0, y1, -h, m - g, T[3] ?? T[2]); }
/** Lit de paille, avec des brins qui débordent. */
function chaume(b, y, h) { const r = b.r; b.stone(1, WM.HAY); b.box(-h, h, y, y + .055, -h, h, [0, 0, 0, 0, 0, 0]); for (let i = 0; i < 230; i++) { const a = r() * 6.28, q = .16 + r() * .16, w = .007 + r() * .006, x = (r() * 2 - 1) * h, z = (r() * 2 - 1) * h, c = cos(a), s = sin(a), y0 = y + .058 + r() * .03, y1 = y0 + (r() - .3) * .03, d = Math.abs(x + c * q) > h || Math.abs(z + s * q) > h ? -.05 - r() * .10 : 0; b.stone(1, WM.HAY); b.quad(x - c * q + s * w, y0, z - s * q - c * w, x - c * q - s * w, y0, z - s * q + c * w, x + c * q - s * w, y1 + d, z + s * q + c * w, x + c * q + s * w, y1 + d, z + s * q - c * w, 0, 1, 0, 0); } }
/** Mortier frais étalé, bosselé. */
function mortier(b, x0, x1, z0, z1, y) { const n = 9, m = 9, L = [], r = b.r; b.stone(1, WM.LIME); for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const u = i / n, v = j / m, e = min(1, min(u, 1 - u, v, 1 - v) * 9); L.push(b.v(lerp(x0, x1, u) + (r() - .5) * .02, y + e * (.022 + .016 * r()), lerp(z0, z1, v) + (r() - .5) * .02, (r() - .5) * .3, 1, (r() - .5) * .3, 1, 1, 1, 1)); } for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j; b.quadI(L[a], L[a + 1], L[a + m + 2], L[a + m + 1], 0); } }
const H = .62, Y = [.42, .78, 1.14, 1.50], PILES = {}, FORMES = {
  tendre: b => { socle(b, 2); assise(b, Y[0], Y[1], H, .13, [1, 1, 1]); assise(b, Y[1], Y[2], H, -.16, [1, 1, 1]); assise(b, Y[2], Y[3], H, .10, [1, 1, 1]); },
  debout: b => { socle(b, 1); assise(b, Y[0], Y[1], H, .13, [3, 3, 3]); assise(b, Y[1], Y[2], H, -.12, [3, 3, 3], 2); assise(b, Y[2], Y[3], H, .10, [3, 3, 3]); },
  gel: b => { socle(b, 1); assise(b, Y[0], Y[1], H, .13, [1, 1, 1]); assise(b, Y[1], Y[2], H, -.16, [1, 1, 1]); mortier(b, -H + .01, H - .01, -H + .01, H - .01, Y[2] - .004); bloc(b, .08, H, Y[2] + .02, Y[3] + .02, .02, H, 1); },
  bonne: b => { socle(b, 1); assise(b, Y[0], Y[1], H, .13, [1, 1, 1]); assise(b, Y[1], Y[2], H, -.16, [1, 1, 1]); assise(b, Y[2], Y[3], H, .10, [1, 1, 1]); chaume(b, Y[3], H + .02); },
  paille: b => chaume(b, 0, H + .02),
};
/** Le socle : une pierre large, son chanfrein, et le mortier qui se voit aux joints. a : teinte de la pierre de devant, à gauche. */
function socle(b, a) {
  const h = .76; assise(b, 0, .31, h, -.05, [a, 1, 1]); { const r = b.r, R = [.70, 1.05, 1.45, 1.95], n = 40, L = []; b.stone(1, WM.EARTH); for (let i = 0; i <= n; i++) { const t = i / n * 2 * PI, c = cos(t), s = sin(t), q = 1 / max(Math.abs(c), Math.abs(s)); L.push(R.map((d, j) => { const e = d * (j < 3 ? q : (q + 1) / 2 + .1) + (i % n && j ? (r() - .5) * .10 : 0); return b.v(c * e, [.045, .038, .026, -.05][j] + (i % n && j < 3 ? r() * .022 : 0), s * e, c * .12, 1, s * .12, 1, 1, 1, 1); })); } for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) b.quadI(L[i][j], L[i + 1][j], L[i + 1][j + 1], L[i][j + 1], 0); } b.stone(1, WM.LIME); b.box(-H + .009, H - .009, .30, 1.13, -H + .009, H - .009, [0, 0, -1, 0, 0, 0]); b.stone(1, WM.CUT); b.tint = 1; const q = H + .012;
  for (let i = 0; i < 4; i++) { const c = cos(i * PI / 2), s = sin(i * PI / 2), R = (x, y, z) => [c * x + s * z, y, -s * x + c * z], A = R(-h, .31, h), B = R(h, .31, h), C = R(q, Y[0] - .008, q), D = R(-q, Y[0] - .008, q), n = R(0, .78, .62); b.quad(...A, ...B, ...C, ...D, ...n, 0); } b.tint = 0;
}
/** Pile en chantier, à poser au sol : sorte = tendre, debout, gel, bonne ; ou la paille seule. */
export function pile(Q, sorte) { const o = Q.chose(PILES[sorte] ||= forge(811 + sorte.length * 7, FORMES[sorte])); o.type = sorte === 'paille' ? 'paille' : 'pile'; o.m.ws.radius += .4; return o; }
/** La pierre à regarder : milieu de sa face, dans le repère de la pile. */
export const VUE = { tendre: [-.42, .17, .77], debout: [.24, .96, .63], gel: [-.16, 1.16, .30], bonne: [0, 1.0, .63] };
/** Une croix de craie, deux traits, un par toucher. P : milieu de la face ; la face regarde le joueur (+z du monde). */
export async function croix(Q, P, t = .13) {
  let p = [P[0] + .1, P[1] - .3, P[2] + .3], cible = p; const stop = Q.chaque(dt => { const k = 1 - Math.exp(-dt * 14); p = p.map((v, i) => v + (cible[i] - v) * k); });
  const ba = Q.chose('craie'), dir = new Vector3(.45, -.62, .64).normalize(), qa = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir), un = new Vector3(1, 1, 1);
  Q.mainsScene = () => (ba.oriente(p[0], p[1], p[2] + .004, qa, un), { d: { g: [p[0] + .035, p[1] - .045, p[2] + .055], ax: [-.35, .75, .3], dn: [-.25, .35, -1] } }); await Q.attend(.3);
  for (const s of [-1, 1]) { const A = [P[0] - s * t, P[1] + t, P[2] + .012], B = [P[0] + s * t, P[1] - t, P[2] + .012]; cible = A; await Q.toc('Marquer'); Q.J.son('raye'); const L = [[[-s * t, t], [s * t, -t]]], q = Q.suit(new Marque(Q.M, L, P, [1, 0, 0], [0, 0, 1], .011, null, true)); q.montre(false); await Q.anime(.26, v => { cible = p = A.map((a, i) => lerp(a, B[i], v)); }); q.montre(true); cible = [B[0], B[1] - .05, B[2] + .10]; await Q.attend(.12); }
  await Q.anime(.35, v => { cible = [P[0] + .2, P[1] - .5 * v, P[2] + .3]; }); stop(); Q.mainsScene = null; Q.jette(ba);
}
