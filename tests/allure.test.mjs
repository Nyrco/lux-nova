import test from 'node:test';
import assert from 'node:assert/strict';
import { CLIPS, solve, J } from '../js/world/gestes.js';
import { marche, pivote, APLOMB } from '../js/world/allure.js';
const FOND = .38;
/** Le même enchaînement que Folk.animate (people.js), sans l'affichage. */
const anime = (p, dt) => { const q = p.clip, c = CLIPS[q]; if (p.c1 !== q) { p.c0 = p.c1 || q; p.t0 = p.t1 ?? 0; p.c1 = q; p.t1 = !c[2] ? p.ph ?? 0 : CLIPS[p.c0]?.[2] ? p.t0 : p.t0 % 1 < .5 ? APLOMB : APLOMB + .5; p.mix = p.c0 === p.c1 ? 1 : 0; } const r = p.rate || 1; p.t1 = (p.t1 + dt * r / c[0]) % 1; if (p.mix < 1) { p.mix = Math.min(1, p.mix + dt / FOND); p.t0 = (p.t0 + dt * r / CLIPS[p.c0][0]) % 1; } };
const A = new Float64Array(180), B = new Float64Array(180), os = (m, b, v) => [0, 1, 2].map(r => m[b * 12 + r * 4] * v[0] + m[b * 12 + r * 4 + 1] * v[1] + m[b * 12 + r * 4 + 2] * v[2] + m[b * 12 + r * 4 + 3]);
/** Talons et pointes dans le monde. */
const pieds = p => { solve(CLIPS[p.c1][1](p.t1), A); solve(CLIPS[p.c0 || p.c1][1](p.t0 || 0), B); const k = p.mix * p.mix * (3 - 2 * p.mix); return [[11, 1], [14, -1]].flatMap(([b, s]) => [[J.an[0] * s, 0, -.07], [J.toe[0] * s, 0, J.toe[2]]].map(v => { const a = os(A, b, v), c = os(B, b, v), w = a.map((x, i) => (c[i] + (x - c[i]) * k) * p.s); return [w[1], w[2] + p.z]; })); };
const trajet = (hz, D, v, clip) => { const p = { s: .94, clip: 'repos', ph: .3, t1: .3, z: 0, mix: 1 }, dt = 1 / hz; for (let i = 0; i < hz; i++) anime(p, dt); let t = 0, gl = 0, pic = 0, P = pieds(p), V = []; for (; t < 60;) { const r = D - p.z; if (r < .012) break; const d = marche(p, r, v, clip, dt); p.z += d; V.push(d * hz); anime(p, dt); t += dt; const Q = pieds(p); let m = 9; for (let j = 0; j < 4; j++) if (P[j][0] < .012 && Q[j][0] < .012) m = Math.min(m, Math.abs(Q[j][1] - P[j][1])); if (m < 9) { gl += m; pic = Math.max(pic, m * hz); } P = Q; } const pose = Math.abs((((p.t1 - APLOMB) * 2) % 1 + 1.5) % 1 - .5) / 2; return { t, gl, pic, V, z: p.z, pose }; };
test('un pied au moins tient au sol pendant tout le trajet, du départ à l’arrêt', () => {
  for (const hz of [30, 60, 144]) for (const D of [.8, 2.3, 7.1, 12.6]) for (const [clip, v] of [['va', 1.45], ['marche', 1.02], ['porte', 1.0]]) { const r = trajet(hz, D, v, clip); assert.ok(Math.abs(r.z - D) < .013, `${clip} arrive à ${r.z} pour ${D}`); assert.ok(r.gl < .20 + .05 * D, `${clip} ${D} m à ${hz} Hz : glisse de ${(r.gl * 100).toFixed(1)} cm`); }
});
test('le pied à plat ne bouge pas quand on marche droit', () => {
  for (const clip of ['va', 'marche', 'flane', 'porte', 'seau', 'brouette', 'court']) { const [T, f, v] = CLIPS[clip], Z = []; for (let i = 0; i < 200; i++) { const u = i / 200; solve(f(u), A); const h = os(A, 11, [J.an[0], 0, -.07]), t = os(A, 11, [J.toe[0], 0, J.toe[2]]); assert.ok(Math.min(h[1], t[1]) > -.004, `${clip} : le pied entre dans le sol`); if (u < .5 && h[1] < .003 && t[1] < .003) Z.push(t[2] + v * T * u); } assert.ok(Z.length > 8 && Math.max(...Z) - Math.min(...Z) < .012, `${clip} : ${Z.length} ${Math.max(...Z) - Math.min(...Z)}`); }
});
test('on part et on s’arrête en douceur, à la même heure à toutes les cadences', () => {
  const T = [30, 60, 90, 144].map(hz => trajet(hz, 9, 1.45, 'va')); for (const r of T) { assert.ok(Math.abs(r.t - T[1].t) < .06, `${r.t} et ${T[1].t}`); assert.ok(r.V[0] < .6 && r.V.at(-1) < .7 && Math.max(...r.V) > 1.44, `${r.V[0]} ${r.V.at(-1)}`); assert.ok(r.pose < .04, `s’arrête le pied en l’air : ${r.pose}`); }
});
test('se tourner prend de petits pas, et finit en face', () => {
  for (const hz of [30, 144]) { const p = { a: 0 }; let t = 0, n = 0; while (t < 3) { if (pivote(p, 2.6 - p.a, 1 / hz)) n++; t += 1 / hz; } assert.ok(Math.abs(p.a - 2.6) < .03); assert.ok(n / hz > .6 && n / hz < 2); const q = { a: 0 }; assert.equal(pivote(q, .3, 1 / hz), false); }
});
