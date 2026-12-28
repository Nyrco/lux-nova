// Banc d'essai du monde relié à la simulation : partie jouée automatiquement jusqu'à une date, puis vue au choix.
import { Monde } from './game/monde.js';
import { Sim } from './game/sim.js';
import { G } from './gfx/pipeline.js';
const q = new URLSearchParams(location.search), M = window.M = new Monde(document.getElementById('c'), q.get('q') || 'essai'); window.G = G;
const par = { H: +(q.get('H') || 30), naveD: +(q.get('n') || 2), fleche: true, fleches: q.has('fleches'), verre: q.get('v') || 'bleu' }; const t0 = performance.now();
await M.init(par, (f, t) => { if (q.has('log')) console.log((f * 100).toFixed(0), t, Math.round(performance.now() - t0)); });
const S = window.S = new Sim({ mode: 'contemplation', seed: +(q.get('g') || 1), par }, M.info); window.P = M.P; window.cam = M.cam;
window.jusqua = t => { S.s.fini = 0; while (S.s.t < t && !S.s.fini) S.step(.02, 1.2); S.s.fini = 0; };
window.pose = (h, o = {}) => { M.h = h; M.lock = h; M.force = { t: 1e9, cover: .35, pluie: 0, vent: .7, ...o }; for (let i = 0; i < 40; i++) M.ciel(.25, S, 1); M.chantier(.05, S, 1, true); };
window.joue = (sec, sp = 1, dt = .05) => { for (let i = 0; i < sec / dt; i++) { S.step(dt * sp / 60, dt); M.ciel(dt, S, sp); M.chantier(dt, S, sp); M.W2(dt); } };
window.vue = async (c, frames = 2) => { if (c) M.cam.set(c); M.focus(); M.P.settle(1); for (let i = 0; i < frames; i++) { M.focus(); M.render(.03); await new Promise(r => requestAnimationFrame(r)); } return M.P.renderer.info.render; };
window.etat = () => { const o = {}; for (const id of S.L) { const w = S.s.works[id]; if (w.st) o[id] = +w.p.toFixed(2); } return { t: S.s.t, bel: S.bel, or: S.s.or, o }; };
console.log('monde prêt', Math.round(performance.now() - t0), 'ms'); window.__ready = true;
