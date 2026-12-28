import * as THREE from 'three';
import { loadGens, Folk, dress, hold, PART, beastLook } from './world/people.js';
export default async function ({ P, G }) {
  const t0 = performance.now(), gens = await loadGens(), F = window.F = new Folk(P, gens, 1); console.log('gens', Math.round(performance.now() - t0), 'ms'); G.uSeason.value.set(0, 0, 0, 1);
  const tool = { taille: 'MALLET', pelle: 'SHOVEL', pioche: 'PICK', gache: 'HOE', pose: 'TROWEL', equarrit: 'AXE', forge: 'HAMMER', cheville: 'HAMMER', porte: 'BASKET', seau: 'BUCKET', procession: 'CANDLE', crosse: 'CROZIER', benit: 'CROZIER', toucheur: 'ROD', baton: 'STAFF' };
  window.sheet = (names, n = 6, dx = 1.7, dz = 3) => { const r = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(); window.A = []; names.forEach((c, j) => { for (let i = 0; i < n; i++) { const b = c.includes(':'); const k = b ? beastLook(c.split(':')[0], r) : dress(/crosse|benit/.test(c) ? 'eveque' : c === 'procession' ? 'moine' : i === 0 && /repos|flane|parle|seau|prie/.test(c) ? 'femme' : c === 'montre' ? 'maitre' : 'macon', r); const p = { ...k, x: (i - (n - 1) / 2) * (b ? 3.4 : dx), y: -.9, z: -j * dz, a: 0, clip: c, c1: c, c0: c, t1: i / n, t0: i / n, mix: 1 }; if (!b && !/crosse|benit/.test(c)) hold(p, PART[tool[c]]); A.push(p); } }); };
  window.show = async v => { cam.set(v.cam); cam.update(.001); P.camera.updateMatrixWorld(); F.begin(); for (const p of A) F.put({ ...p, a: (v.turn || 0) }); F.end(); return view(v); };
}
