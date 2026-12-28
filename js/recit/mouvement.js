import { OEIL, ecart } from './marche.js';
import { prises } from './objets.js';
import { clamp, lerp } from '../core/util.js';
const { PI, sin, cos, abs, hypot, atan2, min, max } = Math;

// De quoi écrire un geste d'un seul mouvement : la valeur au fil du temps, les pieds, les yeux, et l'outil qui frappe.

/** Une valeur au fil du geste : L, des repères [instant, valeur]. Entre deux, on part et l'on arrive en douceur ; 'i' : on arrive lancé. */
export const fil = (u, L) => { let i = 1; while (i < L.length - 1 && u > L[i][0]) i++; const [a, p] = L[i - 1], [b, q, e] = L[i], k = clamp((u - a) / (b - a)); return lerp(p, q, e === 'i' ? k * k : k * k * (3 - 2 * k)); };
/** Les pieds glissent un peu, pour être à la bonne distance de ce qu'on fait : de d0 à d1. fn(k) à appeler pendant le geste. */
export function recule(m, x, z, d0, d1) { const d = hypot(m.x - x, m.z - z) || 1e-3, D = clamp(d, d0, d1), g = min(.6, abs(D - d)) * Math.sign(D - d) / d, x0 = m.x, z0 = m.z, X = x0 + (x0 - x) * g, Z = z0 + (z0 - z) * g, y = m.hauteur(X, Z); return abs(D - d) < .03 || abs(y - m.hauteur(x0, z0)) > .30 || !m.libre(X, Z, y) ? () => { } : k => { const e = k * k * (3 - 2 * k); m.x = lerp(x0, X, e); m.z = lerp(z0, Z, e); }; }
/** Le regard ne va là que s'il en est loin : tant qu'on voit ce qu'on fait, il appartient au joueur. */
export function voit(m, x, y, z, s = .5) { const d = hypot(x - m.x, z - m.z), a = abs(ecart(m.a, atan2(m.x - x, m.z - z))), p = atan2(y - m.y - OEIL, d); if (a > .30 || abs(p - m.p) > .34) m.regarde(x, y, z, s, 7); }

/** Se place devant son ouvrage : (x, y, z), ce qu'on regarde ; d : à quelle distance ; a : de quel côté (cotes : ou bien du côté opposé, si l'on en est plus près) ; h : hauteur des yeux. */
export async function campe(R, x, y, z, d, { a = null, cotes = 0, h = OEIL, sol = null } = {}) {
  const m = R.Ma, a0 = atan2(m.x - x, m.z - z); if (a == null) a = a0; else if (cotes && abs(ecart(a, a0)) > PI / 2) a += PI; const X = x + sin(a) * d, Z = z + cos(a) * d, g = sol ?? R.M.C.ground(X, Z), t = clamp(hypot(m.x - X, m.z - Z) * .42, .12, .42); m.poste([X, g + h, Z], [x, y, z], t); if (t > .16) await R.attend(t * .55); return { a, x: X, z: Z, g };
}
/** Les mains ne sautent pas d'une prise à l'autre : elles y vont vite. fn(dt) → { d, g } ; v : vivacité. */
export function mains(fn, v = 26) { const P = { d: null, g: null }; return dt => { const r = fn(dt) || {}, k = 1 - Math.exp(-v * dt), o = {}; for (const c of ['d', 'g']) { const q = r[c]; if (!q) { P[c] = null; continue; } const p = P[c]; P[c] = p && q.leste !== 1 ? q.g.map((n, i) => lerp(p[i], n, hypot(q.g[0] - p[0], q.g[1] - p[1], q.g[2] - p[2]) < .10 ? 1 : k)) : q.g.slice(); o[c] = { ...q, g: P[c] }; } return o; }; }
/** Pose un maillet (ou un marteau, une hachette) au-dessus du point P. u : 0 levé, 1 au contact ; q.a : le côté où l'on se tient ; l : de combien il s'écarte à droite quand on le lève, pour laisser voir l'ouvrage. */
export function brandit(o, q, P, u, l = .20) { const a = q.a, fx = -sin(a), fz = -cos(a), rx = cos(a), rz = -sin(a), th = lerp(1.35, -.10, u), h0 = lerp(.40, .33, u), h1 = lerp(.42, .085, u); o.pose(P[0] - fx * h0 + rx * l * (1 - u), P[1] + h1, P[2] - fz * h0 + rz * l * (1 - u), a, -(PI / 2 - th), -.9 * l * (1 - u)); return prises(o).d; }
/** L'élan d'un coup, de 0 à 1 : on lève, on frappe à l'instant h, l'outil rebondit et attend la suite. */
export const elan = (u, h = .50, repos = .42) => fil(u, [[0, repos], [h * .52, -.12], [h, 1, 'i'], [h + .10, .94], [1, repos]]);
