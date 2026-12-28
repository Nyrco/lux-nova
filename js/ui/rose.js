import { h, say, romain, cap } from './dom.js';
import { MOIS } from '../game/data.js';
// La rose des mois : douze pétales de verre, celui du mois en cours s'allume. Au centre, la marche et l'arrêt du temps.
const { PI, cos, sin, floor } = Math;
const TEINTE = ['#cfe4ff', '#a9cbf5', '#79c79b', '#46b277', '#2f9e63', '#f0cf57', '#f3bd3a', '#ef9f2f', '#dd6a34', '#c93a2f', '#a8243f', '#b7cdf0'];
const P = (r, a) => [(r * sin(a)).toFixed(2), (-r * cos(a)).toFixed(2)];
/** Pétale en arc brisé entre deux rayons. */
export const petale = (i, r0 = 35, r1 = 78, n = 12, m = .032) => { const a = i / n * 2 * PI, d = PI / n - m, A = P(r0, a - d * .94), B = P(r0, a + d * .94), C = P(r1 - 15, a - d), D = P(r1 - 15, a + d), T = P(r1, a), q1 = P(r1 - 4, a - d * .82), q2 = P(r1 - 4, a + d * .82); return `M${A}L${C}Q${q1} ${T}Q${q2} ${D}L${B}A${r0} ${r0} 0 0 0 ${A}Z`; };
export function rose({ oncentre, taille = 104 } = {}) {
  const pet = MOIS.map((m, i) => h('path', { d: petale(i + .5), fill: TEINTE[i], 'fill-opacity': .26, stroke: '#070a12', 'stroke-width': 2.4 })), ocu = MOIS.map((_, i) => { const [x, y] = P(82, i / 12 * 2 * PI); return h('circle', { cx: x, cy: y, r: 6.2, fill: i % 2 ? '#b3142c' : '#2f6fce', 'fill-opacity': .8, stroke: '#070a12', 'stroke-width': 2 }); });
  const aig = h('circle', { r: 4.4, fill: '#fff', stroke: '#070a12', 'stroke-width': 1.6 }), prog = h('circle', { r: 92.5, fill: 'none', stroke: '#cfe4ff', 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-dasharray': '0 999', transform: 'rotate(-90)' });
  const pl = h('path', { fill: '#fff' }); const ce = h('g.coeur', { role: 'button', tabindex: 0, 'aria-label': 'Arrêter ou reprendre le temps', onclick: e => oncentre?.(e), onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); oncentre?.(e); } } }, h('circle', { r: 31, fill: '#0d2d70', stroke: '#070a12', 'stroke-width': 2.6 }), h('circle', { r: 26, fill: '#b3142c', stroke: '#070a12', 'stroke-width': 1.6 }), pl);
  const el = h('svg.rose', { viewBox: '-100 -100 200 200', width: taille, height: taille }, h('circle', { r: 97, fill: '#070a12' }), h('circle', { r: 91, fill: '#123a86' }), prog, ocu, pet, aig, ce); let mo = -1, et = null;
  return { el, set(f, marche) { const m = floor(f * 12) % 12; if (m !== mo) { mo = m; pet.forEach((p, i) => { p.setAttribute('fill-opacity', i === m ? 1 : i === (m + 11) % 12 || i === (m + 1) % 12 ? .42 : .24); }); } const [x, y] = P(91.5, f * 2 * PI); aig.setAttribute('cx', x); aig.setAttribute('cy', y); if (et !== marche) { et = marche; pl.setAttribute('d', marche ? 'M-9-11h6v22h-6ZM3-11h6v22H3Z' : 'M-7-12 13 0-7 12Z'); } }, avance(v) { prog.setAttribute('stroke-dasharray', `${(v * 581).toFixed(1)} 999`); }, charge(v) { pet.forEach((p, i) => p.setAttribute('fill-opacity', v * 12 >= i + 1 ? .95 : .14 + .8 * Math.max(0, v * 12 - i))); } };
}
export const teinteMois = f => TEINTE[floor(f * 12) % 12];
/** Date en toutes lettres : « mai 1163 ». */
export const dateTxt = S => { const d = S.date(); return `${cap(d.mois)} ${d.an}`; };
export { romain };
