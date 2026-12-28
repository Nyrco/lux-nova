import * as THREE from 'three';
import { S } from './materials.js';
// La marque du tailleur : quelques traits de ciseau, gardés comme des lignes brisées (0..1, y vers le bas).
export const MARQUES = {
  croix: [[[.5, .16], [.5, .84]], [[.24, .42], [.76, .42]]],
  fleche: [[[.5, .86], [.5, .16]], [[.28, .40], [.5, .16], [.72, .40]]],
  equerre: [[[.26, .18], [.26, .80], [.78, .80]], [[.26, .52], [.54, .80]]],
  etoile: [[[.5, .14], [.72, .84], [.14, .40], [.86, .40], [.28, .84], [.5, .14]]],
};
/** Dessine la marque : traits noirs francs, sans effet, pour servir de masque. */
export function trace(ctx, m, w, h, ep, col = '#fff') { ctx.lineCap = ctx.lineJoin = 'round'; ctx.lineWidth = ep; ctx.strokeStyle = col; for (const l of m || []) { if (!l.length) continue; ctx.beginPath(); l.forEach((p, i) => i ? ctx.lineTo(p[0] * w, p[1] * h) : ctx.moveTo(p[0] * w, p[1] * h)); if (l.length === 1) ctx.lineTo(l[0][0] * w + .1, l[0][1] * h); ctx.stroke(); } }
/** Pierre de démonstration gravée, dans une toile 2D. */
export function pierre(cv, m) {
  const c = cv.getContext('2d'), w = cv.width, h = cv.height, r = (() => { let a = 91; return () => (a = Math.imul(a ^ a >>> 13, 0x5bd1e995) + 0x3c6ef35 >>> 0) / 4294967296; })(); const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#e4d6b4'); g.addColorStop(1, '#c4b186'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) { c.fillStyle = r() < .5 ? `rgba(255,248,226,${.10 + r() * .16})` : `rgba(92,74,42,${.05 + r() * .12})`; const s = .8 + r() * 2.6; c.fillRect(r() * w, r() * h, s, s); } c.strokeStyle = 'rgba(98,80,48,.13)'; c.lineWidth = 1.4; for (let i = 0; i < 46; i++) { const x = (i / 46) * w * 1.3 - w * .1; c.beginPath(); c.moveTo(x, 0); c.lineTo(x - h * .22 + r() * 5, h); c.stroke(); }
  const s = h, dx = (w - s) / 2, q = (m || []).map(l => l.map(p => [p[0], p[1]])), e = h * .046; c.save(); c.translate(dx, 0); c.translate(e * .34, e * .34); trace(c, q, s, s, e * 1.12, 'rgba(255,250,232,.95)'); c.translate(-e * .5, -e * .5); trace(c, q, s, s, e * 1.05, 'rgba(70,52,26,.92)'); c.translate(e * .2, e * .2); trace(c, q, s, s, e * .62, 'rgba(116,92,54,.95)'); c.restore();
}
let cv = null, tx = null;
/** Installe la marque du joueur sur les pierres de l'édifice. */
export function graver(m) { if (!cv) { cv = document.createElement('canvas'); cv.width = cv.height = 128; tx = new THREE.CanvasTexture(cv); tx.generateMipmaps = true; tx.minFilter = THREE.LinearMipmapLinearFilter; tx.anisotropy = 4; } const c = cv.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, 128, 128); trace(c, m, 128, 128, 11, '#666'); trace(c, m, 128, 128, 7, '#fff'); tx.needsUpdate = true; S.uMark.value = tx; }
