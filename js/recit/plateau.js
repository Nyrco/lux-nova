import * as THREE from 'three';
import { Mason, frame } from '../arch/builder.js';
import { beam } from '../arch/roof.js';
import { WM, pole } from '../world/works.js';
import { freeCraft } from '../world/pool.js';
import { GND } from '../world/terrain.js';
import { litMaterial } from '../gfx/pipeline.js';
import { levels } from '../arch/west.js';
import { Corde, quat } from './objets.js';
import { tactile } from './gestes.js';
import { clamp, lerp } from '../core/util.js';
const { PI, sin, cos, abs, min, max, floor } = Math;

// Le plateau qui monte le long de la façade : quatre cordes, un cadre, une poulie tout en haut, et Perrin dans la roue, en bas.
const forge = (seed, f) => { const b = new Mason(seed); b.f = frame(0, 0, 0); f(b); const g = b.finish(); return g.done || g.geo; }, GEO = {};
const HX = 1.30, HZ = 1.28, CADRE = 2.56, ANNEAU = 3.42;
/** Le plateau ; l'origine est au-dessus des planches, au milieu. x : vers la façade, z : vers le sud. */
const plateau = () => GEO.p ||= forge(7301, b => {
  for (let i = 0; i < 11; i++) { const x = lerp(-HX + .12, HX - .12, i / 10); b.tint = i % 3 === 1 ? 1 : 0; beam(b, [x, -.024, -HZ - .03 + (i * 7 % 5) * .012], [x, -.024, HZ + .03 - (i * 5 % 4) * .012], .232, .044, 1); } b.tint = 0;
  for (const s of [-1, 1]) { beam(b, [-HX - .16, -.13, s * 1.02], [HX + .16, -.13, s * 1.02], .15, .165, 1); beam(b, [s * (HX - .03), .055, -HZ], [s * (HX - .03), .055, HZ], .045, .11, 1); }
  // garde-corps, côté ville et derrière le banc
  for (const [x, z] of [[-HX + .05, HZ - .06], [-HX + .05, -HZ + .06], [HX - .05, -HZ + .06]]) beam(b, [x, -.10, z], [x, 1.03, z], .075, .075, 1); beam(b, [-HX + .05, 1.03, -HZ], [-HX + .05, 1.03, HZ], .085, .06, 1); beam(b, [-HX + .05, .52, -HZ], [-HX + .05, .52, HZ], .06, .045, 1); beam(b, [-HX, 1.03, -HZ + .06], [HX, 1.03, -HZ + .06], .06, .085, 1); beam(b, [-HX, .52, -HZ + .06], [HX, .52, -HZ + .06], .045, .06, 1);
  // cadre du haut, anneau
  for (const s of [-1, 1]) { beam(b, [-HX - .22, CADRE, s * 1.02], [HX + .22, CADRE, s * 1.02], .11, .13, 1); beam(b, [s * (HX + .12), CADRE + .11, -1.18], [s * (HX + .12), CADRE + .11, 1.18], .11, .11, 1); }
  for (const x of [-1, 1]) for (const z of [-1, 1]) { pole(b, [x * (HX + .12), -.24, z * 1.02], [x * (HX + .12), CADRE, z * 1.02], .017, .017, 1, WM.ROPE, 6); pole(b, [x * (HX + .12), -.21, z * 1.02], [x * (HX + .12), .02, z * 1.02], .034, .034, 1, WM.ROPE, 7); pole(b, [x * (HX + .12), CADRE - .08, z * 1.02], [x * (HX + .12), CADRE + .18, z * 1.02], .034, .034, 1, WM.ROPE, 7); pole(b, [x * (HX + .12), CADRE + .06, z * 1.02], [0, ANNEAU, 0], .017, .017, 1, WM.ROPE, 6); }
  b.stone(1, WM.IRON); { const n = 14, r = .085, c = i => [cos(i / n * 2 * PI) * r, ANNEAU + .06 + sin(i / n * 2 * PI) * r, 0]; for (let i = 0; i < n; i++) pole(b, c(i), c(i + 1), .016, .016, 1, WM.IRON, 5); }
});
/** La potence, sortie de la galerie haute. L'origine est à l'aplomb du plateau, à hauteur du sol nu de la nef. */
export const potence = (X, y) => GEO['q' + y] ||= forge(7302, b => {
  for (const s of [-1, 1]) { beam(b, [-.62, y, s * .17], [X + 2.2, y, s * .17], .19, .24, 1); beam(b, [X - .95, y - 1.35, s * .17], [X - 3.1, y - .08, s * .17], .14, .15, 1); } beam(b, [0, y - .19, -.55], [0, y - .19, 2.62], .16, .15, 1); beam(b, [-.45, y + .18, -.40], [-.45, y + .18, .40], .13, .11, 1); beam(b, [X - 1.4, y + .18, -.8], [X - 1.4, y + .18, .8], .15, .13, 1);
  for (const z of [0, 2.34]) { b.stone(1, WM.OAK); pole(b, [-.001, y - .42, z - .045], [.001, y - .42, z + .045], .17, .17, 1, WM.OAK, 18); pole(b, [0, y - .42, z - .13], [0, y - .42, z + .13], .018, .018, 1, WM.IRON, 6); for (const q of [-1, 1]) beam(b, [0, y - .16, z + q * .09], [0, y - .52, z + q * .09], .11, .035, 1); }
});

/** Une planche pendue à deux cordes, où se tient un maçon. */
export const nacelle = () => GEO.n ||= forge(7304, b => { for (const x of [-.14, .14]) beam(b, [x, -.026, -.85], [x, -.026, .85], .25, .05, 1); for (const z of [-.66, .66]) { beam(b, [-.30, -.09, z], [.30, -.09, z], .07, .075, 1); for (const x of [-.27, .27]) pole(b, [x, -.10, z], [0, 1.9, z], .012, .012, 1, WM.ROPE, 5); pole(b, [0, 1.9, z], [0, 19, z], .013, .013, 1, WM.ROPE, 5); } beam(b, [-.27, .95, -.70], [-.27, .95, .70], .05, .05, 1); });

/** La corde nouée autour d'une pierre (blocP). */
export const lien = () => GEO.l ||= forge(7305, b => { b.stone(1, WM.OAK); b.tint = 1; for (const [z0, z1] of [[-.235, -.085], [-.075, .075], [.085, .235]]) b.box(-.31, .31, -.060, -.024, z0, z1, [2, 2, 2, 2, 0, 0]); for (const x of [-.2, .2]) b.box(x - .04, x + .04, -.095, -.060, -.23, .23, [2, 2, 2, 2, 0, 0]); b.tint = 0; const r = .0155, X = .236, Z = .176, A = -.014, B = .414; for (const [p, q] of [[[-X, A, 0], [X, A, 0]], [[X, A, 0], [X, B, 0]], [[X, B, 0], [-X, B, 0]], [[-X, B, 0], [-X, A, 0]], [[0, A, -Z], [0, A, Z]], [[0, A, Z], [0, B, Z]], [[0, B, Z], [0, B, -Z]], [[0, B, -Z], [0, A, -Z]]]) pole(b, p, q, r, r, 1, WM.HIDE, 6, true); pole(b, [0, .405, 0], [0, .475, 0], .031, .017, 1, WM.ROPE, 8, true); });

/** Les assises d'un contrefort de la façade, du sol vers le haut : { y0, y1, x : saillie depuis l'axe du mur }. Un glacis compte pour une. */
export const rangs = D => { const b = new Mason(1), v = levels(D), R = []; for (const [i, [y0, y1, d]] of [[GND, v.g1, 3.0], [v.g1, v.g2, 2.5], [v.g2, v.r1, 1.95]].entries()) { const C = b.courses(y0, y1 - .7, .42, 84 + i); for (let k = 0; k < C.length - 1; k++) R.push({ y0: C[k], y1: C[k + 1], x: d + .6 + (C[k] < 1.2 && !i ? .17 : 0) }); R.push({ y0: y1 - .7, y1, x: d + .55 }); } return R; };
/** Lueur posée sur l'assise que l'on compte. */
export class Rang {
  constructor(M, w, z, L) { this.w = w; this.L = L; this.z = z; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -1, 0, 0, 1, 0, 1, 1, 0, 1, -1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 60); this.u = { uR: { value: new THREE.Vector4(0, 0, 0, 0) }, uZ: { value: new THREE.Vector2(z, 1.17) } };
    const mat = litMaterial({ name: 'rang', side: THREE.DoubleSide, uniforms: this.u, vert: 'in vec3 position;uniform vec4 uR;uniform vec2 uZ;out vec2 vU;void main(){vU=vec2(position.z*uZ.y,mix(uR.x,uR.y,position.y));gl_Position=projectionMatrix*viewMatrix*vec4(uR.z,vU.y,uZ.x+vU.x,1.);}', frag: /* glsl */`in vec2 vU;uniform vec4 uR;uniform vec2 uZ;void main(){float b=min(min(vU.y-uR.x,uR.y-vU.y),uZ.y-abs(vU.x)),e=fwidth(vU.y);bool bord=b<max(.040,e*1.3);if(uR.w<=0.||!bord&&mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.)>.5)discard;vec3 P=vec3(uR.z,vU.y,uZ.x+vU.x);Surf s;s.P=P;s.N=s.Ng=vec3(-1.,0.,0.);s.V=normalize(cameraPosition-P);s.alb=bord?vec3(.40,.075,.030):vec3(.62,.19,.075);s.rough=.95;s.f0=.02;s.metal=0.;s.ao=1.;s.trans=0.;s.emis=vec3(0.);vec4 c=shade(s);c.rgb=applyFog(c.rgb,P);oCol=vec4(c.rgb,0.);}` });
    const m = this.m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false; m.ws = g.boundingSphere; M.P.add(m, {}); this.M = M; }
  /** n : rang compté depuis 1 ; 0 : rien. */
  sur(n) { const q = this.L[n - 1]; if (!q) { this.u.uR.value.w = 0; return this; } this.u.uR.value.set(q.y0 + .012, q.y1 - .012, this.w - q.x - .035, 1); this.y = (q.y0 + q.y1) / 2; return this; }
  ote() { this.M.P.remove(this.m); this.m.geometry.dispose(); this.mort = true; }
}
const UN = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'], DIZ = ['', '', 'vingt', 'trente', 'quarante', 'cinquante'];
/** Un nombre en toutes lettres, jusqu'à cinquante-neuf. */
export const lettres = n => n < 20 ? UN[n] : DIZ[floor(n / 10)] + (n % 10 === 1 ? ' et un' : n % 10 ? '-' + UN[n % 10] : '');

export class Plateau {
  /** w : nu de la façade ; roue : [x, z] de la grande roue ; h : hauteur de la potence. */
  constructor(Q, w, { h = 34.75, roue = [w - 9.2, 7.1] } = {}) {
    this.Q = Q; this.X = w - 4.95; this.h = h; this.bas = GND + .24; this.v = 0; this.th = 0; const M = Q.M; this.p = Q.chose(plateau(), freeCraft()); this.p.type = 'plateau'; this.p.m.ws.radius = 4; this.q = Q.chose(potence(4.95, h), freeCraft()); this.q.pose(this.X, 0, 0); this.q.m.ws.radius = 9; this.q.m.ws.center.set(this.X, h, 0);
    const W = this.W = { x: roue[0], y: GND + 2.42, z: roue[1] }; Q.chose('roueS').pose(W.x, GND, W.z, 0); W.t = Q.chose('roueT').pose(W.x, W.y, W.z, 0, 0, .3); this.c = Q.suit(new Corde(M, .021, 2)); this.r = Q.suit(new Corde(M, .021, 30)); const y = h - .25; this.r.file([[this.X, y, .02], [this.X, y, 1.2], [this.X, y - .02, 2.30], [this.X - .02, y - .34, 2.50], ...[.25, .5, .75, 1].map(k => [lerp(this.X, W.x + .16, k), lerp(y - .34, W.y, k), lerp(2.50, W.z - .72, k)])]);
    this.gens = []; this.va(this.bas); this.stop = Q.chaque(dt => { this.th += this.v * dt * .62; W.t.pose(W.x, W.y, W.z, 0, 0, .3 - this.th); const A = this.marcheur; if (A) { const b = abs(this.v) > .06; A.fait(b ? 'marche' : 'repos'); A.allure = b ? clamp(abs(this.v) * .95, .4, 1.3) : 1; } });
  }
  /** Quelqu'un dans la roue. */
  dans(A) { this.marcheur = A; const W = this.W; A.pose(W.x, W.z + .12, PI / 2, 'repos'); A.hy = W.y - 2.05 + .05 - GND; A.p.y = GND + A.hy; A.a1 = PI / 2; A.salue = 0; return this; }
  /** Ce qui monte avec lui : objets et gens, posés par rapport au plateau. */
  porte(A, dy = 0) { this.gens.push([A, dy]); this.va(this.y); return this; }
  va(y, v = 0) { this.y = y; this.v = v; const X = this.X; this.p.pose(X, y, 0); this.c.tend([X, y + ANNEAU + .12, 0], [X, this.h - .42, 0]); for (const [A, dy] of this.gens) if (A.p) A.sol = y + dy; else A.pose(A.x, y + dy, A.z, A.a); if (this.niv) this.niv.y = y; return this; }
  /** Le joueur est dessus. */
  monte(x, z, vers) { const X = this.X; this.niv = { y: this.y, bois: 1, colle: 1, sol: (x, z) => x > X - HX + .26 && x < X + HX - .12 && z > -.30 && z < HZ - .10 }; this.Q.Ma.pose(X + x, z, vers, this.niv); }
  descend(x, z, vers) { this.niv = null; this.Q.Ma.pose(x, z, vers); }
}
/** Bras levé : on monte ; bras baissé : tout s'arrête. Le regard reste libre. */
export async function hisserA(Q, P, y1, txt, { nom = 'Lever le bras', vm = 1.35, fn } = {}) {
  const m = Q.Ma, M = Q.M; let v = P.v, br = 0, g = 1.2; Q.but(txt); const s0 = y1 > P.y ? 1 : -1;
  Q.mainsScene = () => { if (br < .02) return {}; const s = sin(m.a), c = cos(m.a), E = M.P.camera.position, f = lerp(.30, .46, br), r = lerp(.30, .25, br), u = lerp(-.62, .02, br); return { d: { g: [E.x - s * f + c * r, E.y + u, E.z - c * f - s * r], ax: [c * .25, 1, -s * .25], dn: [-s, .1, -c], ouv: 1 } }; };
  await Q.tiens(nom, 'main', (dt, on) => { br += ((on ? 1 : 0) - br) * min(1, dt * 6); const r = abs(y1 - P.y), c = on ? min(vm, .16 + r * .9) : 0; v += (c - v) * min(1, dt * (on ? 1.5 : 3.2)); P.va(P.y + s0 * min(v * dt, r), v); if (v > .2 && (g -= dt) < 0) { g = 1.7 + Math.random() * 1.4; Q.J.son('grince'); } fn?.(P.y); return r < .012; }, { seul: 1 });
  Q.but(null); P.v = 0; const b0 = br; await Q.anime(.25, k => { br = b0 * (1 - k); }); Q.mainsScene = null; void tactile; void floor; void max;
}
