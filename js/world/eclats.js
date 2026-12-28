import * as THREE from 'three';
import { Mason, frame } from '../arch/builder.js';
import { WM } from './works.js';
import { Pool } from './pool.js';
import { rng } from '../core/util.js';
const { hypot } = Math;

// Ce qui saute sous l'outil : éclats de pierre, copeaux de chêne, gouttes de mortier. Chaque morceau vole, tombe, reste un moment
// par terre, puis se fait oublier.
const NB = 72, geo = (seed, f) => { const b = new Mason(seed); b.f = frame(0, 0, 0); b.fin = 1; f(b); return b.finish().geo; };
/** Un éclat : quelques faces franches, jamais deux pareilles. */
const facettes = (b, mat, P, F) => { b.stone(1, mat); for (const f of F) { const [A, B, C, D = C] = f.map(i => P[i]), u = [0, 1, 2].map(i => B[i] - A[i]), v = [0, 1, 2].map(i => C[i] - A[i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = hypot(...n) || 1; b.quad(...A, ...B, ...C, ...D, n[0] / l, n[1] / l, n[2] / l, 0); } };
const FORMES = {
  pierre: () => geo(3, b => facettes(b, WM.CUT, [[-1, -.25, -.55], [.9, -.3, -.7], [1.05, -.2, .5], [-.7, -.35, .8], [-.15, .42, .05], [.55, .25, -.1]], [[0, 4, 1], [1, 4, 5], [1, 5, 2], [2, 5, 4], [2, 4, 3], [3, 4, 0], [0, 1, 2, 3]])),
  bois: () => geo(4, b => { b.stone(1, WM.OAK); const y = x => .55 * x * x - .2, w = x => .42 - .16 * x * x; for (let i = 0; i < 5; i++) { const a = -1 + i * .4, c = a + .4; b.quad(a, y(a), w(a), c, y(c), w(c), c, y(c), -w(c), a, y(a), -w(a), -y(c) + y(a), .4, 0, 0); b.quad(a, y(a) - .10, -w(a), c, y(c) - .10, -w(c), c, y(c) - .10, w(c), a, y(a) - .10, w(a), y(c) - y(a), -.4, 0, 0); } }),
  mortier: () => geo(5, b => { b.stone(1, WM.LIME); const S = []; for (let i = 0; i <= 4; i++) { const a = -Math.PI / 2 + i / 4 * Math.PI; S.push([Math.max(.001, Math.cos(a)), .8 * Math.sin(a), Math.cos(a), Math.sin(a)]); } b.lathe(0, 0, [S], { n: 7, g: 0 }); }), /* une goutte molle, sans arête */
};
const q0 = new THREE.Quaternion(), v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), m0 = new THREE.Matrix4();

export class Eclats {
  constructor(M) { this.M = M; this.P = {}; this.L = []; this.r = rng(91); }
  /** n morceaux partent de (x, y, z). quoi : pierre, bois ou mortier ; v : la direction du coup ; e : dispersion ; t : grosseur, en mètres ; sol : hauteur où ils s'arrêtent ; dure : secondes au sol. */
  jette(quoi, x, y, z, { n = 6, v = [0, 1.4, 0], e = 1.2, t = .014, sol = null, dure = 7 } = {}) {
    const r = this.r, g = sol ?? this.M.C.ground(x, z); for (let i = 0; i < n; i++) { if (this.L.length >= NB * 1.6) this.L.shift(); const ax = new THREE.Vector3(r() - .5, r() - .5, r() - .5).normalize(); this.L.push({ quoi, x, y, z, vx: v[0] + (r() - .5) * 2 * e, vy: v[1] + r() * e, vz: v[2] + (r() - .5) * 2 * e, ax, a: r() * 6.28, w: (r() - .5) * 26, s: t * (.45 + r() ** 1.6 * 1.3), g, k: 1, d: dure * (.6 + .6 * r()), seed: r() }); }
  }
  maj(dt) {
    if (!this.L.length && !this.vole) return; this.vole = this.L.length; const V = {};
    for (let i = 0; i < this.L.length; i++) { const o = this.L[i]; if (o.pose) { o.d -= dt; if (o.d < 0 && (o.k -= dt * 2) <= 0) { this.L.splice(i--, 1); continue; } } else { o.vy -= 9.8 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.a += o.w * dt; if (o.y < o.g + o.s * .3) { o.y = o.g + o.s * .3; if (o.vy < -1.1 && o.quoi !== 'mortier' && !o.saut) { o.saut = 1; o.vy *= -.28; o.vx *= .4; o.vz *= .4; o.w *= .4; } else { o.pose = 1; o.ax.set(0, 1, 0); if (o.quoi === 'mortier') o.plat = 1; } } } (V[o.quoi] ||= []).push(o); }
    for (const k in FORMES) { if (!V[k] && !this.P[k]) continue; const p = this.P[k] ||= new Pool(this.M.P, FORMES[k](), NB, { shadow: [0] }); p.begin(); for (const o of V[k] || []) { if (p.n >= p.cap) break; const i = p.n, s = o.s * o.k; p.put(o.x, o.y, o.z, 0, 1.1, 1, 1, 1, o.seed); m0.compose(v0.set(o.x, o.y, o.z), q0.setFromAxisAngle(o.ax, o.a), v1.set(s, s * (o.plat ? .3 : 1), s)); const E = p.m.instanceMatrix.array, e = m0.elements, j = i * 16; for (const c of [0, 1, 2, 4, 5, 6, 8, 9, 10]) E[j + c] = e[c]; } p.end(); }
  }
  ote() { for (const k in this.P) { this.M.P.remove(this.P[k].m); this.P[k].m.dispose?.(); } this.P = {}; this.L = []; this.mort = true; }
}
