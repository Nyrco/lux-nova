import test from 'node:test';
import assert from 'node:assert/strict';
import { solve, epaule, poignet, BRAS, J } from '../js/world/gestes.js';
// La main du joueur serre vraiment la prise dès qu'elle est à portée de bras.
const paume = (o, s) => { const m = new Float64Array(180); solve(o, m, 0); const k = (s > 0 ? 5 : 8) * 12, v = [J.grip[0] * s, J.grip[1], J.grip[2]]; return [0, 1, 2].map(r => m[k + r * 4] * v[0] + m[k + r * 4 + 1] * v[1] + m[k + r * 4 + 2] * v[2] + m[k + r * 4 + 3]); };
const pose = () => ({ p: [0, .915, -.03], pr: [.02, 0, 0], s: [.08, 0, 0], h: [0, 0, 0], hl: { sw: .06 }, hr: { sw: .06 }, fl: { p: [.115, .085, .03] }, fr: { p: [-.125, .085, -.05] } });
test('la paume arrive sur la prise, l’épaule avancée de ce qu’il faut', () => {
  for (const s of [1, -1]) for (const g of [[.2 * s, 1.0, .45], [.05 * s, .9, .6], [.3 * s, 1.3, .7], [0, .85, .62]]) for (const ax of [[0, 1, 0], [1, 0, 0], [.3, .6, -.7]]) {
    const o = pose(), dn = [.1, -.6, .8], e = epaule(o, s), P = poignet(g, ax, dn, s), v = P.map((p, i) => p - e[i]), L = Math.hypot(...v), t = Math.max(0, L - BRAS * .97); assert.ok(t < .42, `trop loin : ${L}`);
    const H = { g, ax, dn, pole: [.7 * s, -.7, -.25], S: e.map((x, i) => x + v[i] / L * t) }; o[s > 0 ? 'hl' : 'hr'] = H; const q = paume(o, s); assert.ok(Math.hypot(...q.map((x, i) => x - g[i])) < .004, `${s} ${g} ${ax} → ${q.map(x => x.toFixed(3))}`);
  }
});
