import * as THREE from 'three';
import { litMaterial } from '../gfx/pipeline.js';
import { LAY_VERT, S, T } from '../gfx/materials.js';
import { rng, lerp, clamp } from '../core/util.js';
const { PI, cos, sin, max, min, abs, hypot, floor, ceil } = Math;

// ─────────────────────────────────────────────────────────────────────────────
//  Les verrières. Les cartons sont dessinés au chargement (médaillons historiés, mosaïque, roses) dans deux atlas ;
//  la bordure et les barlotières sont tracées par le shader pour épouser exactement chaque baie.
// ─────────────────────────────────────────────────────────────────────────────
export const PAL = {
  bleu: { b1: [26, 78, 205], b2: [44, 112, 226], bd: [14, 42, 150], r1: [190, 14, 26], r2: [150, 8, 22], v: [24, 128, 70], j: [240, 184, 46], w: [222, 232, 224], f: [214, 158, 122], p: [118, 46, 104], c: [128, 180, 222], o: [226, 116, 34] },
  rubis: { b1: [120, 14, 40], b2: [186, 22, 34], bd: [92, 6, 26], r1: [30, 84, 205], r2: [20, 52, 160], v: [30, 120, 74], j: [246, 190, 50], w: [228, 230, 216], f: [218, 162, 124], p: [134, 40, 92], c: [226, 140, 110], o: [236, 120, 30] },
  grisaille: { b1: [186, 200, 190], b2: [204, 214, 196], bd: [150, 170, 168], r1: [40, 96, 190], r2: [170, 26, 34], v: [120, 160, 110], j: [238, 200, 96], w: [226, 232, 218], f: [218, 176, 142], p: [150, 110, 140], c: [180, 204, 214], o: [226, 160, 80] }
};
export const LW = 384, LH = 1152, LN = 6, RS = 1024; // un carton de lancette, nombre, côté d'une rose

export function painter(ctx, pal, r) {
  const col = (c, j = .16) => { const q = Array.isArray(c) ? c : pal[c]; const k = 1 - j + 2 * j * r(), h = (r() - .5) * 14; return `rgb(${clamp(q[0] * k + h, 0, 255) | 0},${clamp(q[1] * k, 0, 255) | 0},${clamp(q[2] * k - h, 0, 255) | 0})`; };
  const D = { col, lead: 2.6 };
  const stroke = (w = D.lead) => { ctx.lineWidth = w; ctx.strokeStyle = '#000'; ctx.lineJoin = 'round'; ctx.stroke(); };
  D.poly = (p, c, w) => { ctx.beginPath(); p.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath(); ctx.fillStyle = col(c); ctx.fill(); stroke(w); };
  D.blob = (p, c, w) => { ctx.beginPath(); const n = p.length; for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; i ? ctx.quadraticCurveTo(a[0], a[1], m[0], m[1]) : ctx.moveTo(m[0], m[1]); } const a = p[0], b = p[1]; ctx.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); ctx.closePath(); ctx.fillStyle = col(c); ctx.fill(); stroke(w); };
  D.disc = (x, y, q, c, w) => { ctx.beginPath(); ctx.arc(x, y, q, 0, 2 * PI); ctx.fillStyle = col(c); ctx.fill(); if (w !== 0) stroke(w); };
  D.line = (pts, w = 1.4, a = .8) => { ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.lineWidth = w; ctx.strokeStyle = `rgba(20,8,4,${a})`; ctx.lineCap = 'round'; ctx.stroke(); };
  /** Couronne d'éclats : n pièces entre deux rayons. */
  D.ring = (x, y, r0, r1, n, cs, w, a0 = 0) => { for (let i = 0; i < n; i++) { const a = a0 + i / n * 2 * PI, b = a0 + (i + 1) / n * 2 * PI; ctx.beginPath(); ctx.arc(x, y, r1, a, b); ctx.arc(x, y, r0, b, a, true); ctx.closePath(); ctx.fillStyle = col(cs[i % cs.length]); ctx.fill(); stroke(w); } };
  /** Perles blanches peintes sur un filet. */
  D.pearls = (pts, q) => { for (const p of pts) { ctx.beginPath(); ctx.arc(p[0], p[1], q, 0, 2 * PI); ctx.fillStyle = col('w', .1); ctx.fill(); } };
  /** Personnage roman : robe à plis, manteau, nimbe, geste et attribut. */
  D.figure = (x, y, h, o = {}) => {
    const s = h / 100, f = o.flip ? -1 : 1, X = u => x + u * s * f, Y = v => y - v * s; const robe = o.robe || r.pick(['w', 'v', 'j', 'p', 'c']), man = o.mantle || r.pick(['r1', 'v', 'j', 'b2', 'p']); const sit = o.sit ? 16 : 0;
    if (o.wings) for (const g of [-1, 1]) { D.blob([[X(g * 8), Y(70)], [X(g * 34), Y(92)], [X(g * 42), Y(60)], [X(g * 30), Y(26)], [X(g * 14), Y(40)]], g > 0 ? 'j' : 'r1'); for (let i = 0; i < 4; i++) D.line([[X(g * 14), Y(62 - i * 5)], [X(g * (36 - i * 2)), Y(66 - i * 9)]], 1.1 * s + .5); }
    if (o.halo !== false && !o.worker) D.disc(X(1), Y(86), 15 * s, o.halo || 'r1'), D.disc(X(1), Y(86), 11.5 * s, 'j', 1.4);
    D.blob([[X(-9), Y(74 - sit)], [X(9), Y(74 - sit)], [X(15), Y(40)], [X(20 + sit * .4), Y(4)], [X(2), Y(0)], [X(-20), Y(4)], [X(-14), Y(42)]], robe); for (const q of [-11, -5, 1, 7, 13]) D.line([[X(q * .5), Y(46 - sit * .5)], [X(q * .85), Y(24)], [X(q * 1.15), Y(5)]], 1.2 * s + .4, .7);
    D.blob([[X(-11), Y(75 - sit)], [X(4), Y(73 - sit)], [X(13), Y(48)], [X(3), Y(30)], [X(-17), Y(16)], [X(-17), Y(48)]], man); for (let i = 0; i < 4; i++) D.line([[X(-8 + i * 3), Y(70 - sit)], [X(-12 + i * 4.4), Y(44)], [X(-14 + i * 4), Y(24 + i * 3)]], 1.1 * s + .4, .65);
    const ay = o.arm ?? r.pick([72, 58, 80]); D.blob([[X(8), Y(68 - sit)], [X(19), Y(62)], [X(27), Y(ay)], [X(23), Y(ay - 6)], [X(13), Y(52)]], man, 2); D.disc(X(28), Y(ay + 1), 3.6 * s, 'f', 1.5);
    D.disc(X(1), Y(85 - (sit ? 3 : 0)), 7.6 * s, 'f', 1.8); ctx.beginPath(); ctx.arc(X(0), Y(88 - (sit ? 3 : 0)), 8 * s, PI * .95, PI * 2.1); ctx.fillStyle = col(o.hair || r.pick([[120, 70, 30], [150, 110, 40], [90, 60, 40]])); ctx.fill(); D.line([[X(3), Y(86 - (sit ? 3 : 0))], [X(5), Y(86 - (sit ? 3 : 0))]], 1.4, .9); D.line([[X(-2), Y(86 - (sit ? 3 : 0))], [X(0), Y(86 - (sit ? 3 : 0))]], 1.4, .9); D.line([[X(2), Y(82 - (sit ? 3 : 0))], [X(4), Y(81.5 - (sit ? 3 : 0))]], 1.1, .8);
    if (o.beard) D.blob([[X(-4), Y(82)], [X(6), Y(82)], [X(5), Y(74)], [X(1), Y(71)], [X(-3), Y(75)]], [140, 100, 60], 1);
    if (o.crown) D.poly([[X(-7), Y(92)], [X(9), Y(92)], [X(10), Y(100)], [X(5), Y(96)], [X(1), Y(102)], [X(-3), Y(96)], [X(-8), Y(100)]], 'j', 1.6); if (o.mitre) D.poly([[X(-7), Y(91)], [X(9), Y(91)], [X(8), Y(99)], [X(1), Y(107)], [X(-6), Y(99)]], 'w', 1.6), D.poly([[X(30), Y(0)], [X(32), Y(0)], [X(32), Y(96)], [X(30), Y(96)]], 'j', 1.2), D.ring(X(27), Y(98), 3 * s, 6 * s, 6, ['j'], 1.2);
    if (o.book) D.poly([[X(20), Y(ay - 4)], [X(34), Y(ay - 1)], [X(33), Y(ay - 17)], [X(20), Y(ay - 20)]], 'r2', 1.8); if (o.scroll) D.blob([[X(28), Y(ay + 2)], [X(36), Y(ay + 16)], [X(34), Y(ay - 22)], [X(28), Y(ay - 34)], [X(26), Y(ay - 12)]], 'w', 1.8);
    if (o.tool === 'marteau') { D.poly([[X(27), Y(ay - 8)], [X(29.5), Y(ay - 8)], [X(33), Y(ay + 20)], [X(30), Y(ay + 20)]], 'j', 1.3); D.poly([[X(24), Y(ay + 18)], [X(39), Y(ay + 20)], [X(39), Y(ay + 27)], [X(24), Y(ay + 25)]], 'c', 1.6); } if (o.tool === 'compas') { D.poly([[X(28), Y(ay + 14)], [X(30), Y(ay + 14)], [X(24), Y(ay - 18)], [X(22), Y(ay - 18)]], 'j', 1.2); D.poly([[X(28), Y(ay + 14)], [X(30), Y(ay + 14)], [X(38), Y(ay - 17)], [X(36), Y(ay - 18)]], 'j', 1.2); }
  };
  D.tree = (x, y, h) => { D.poly([[x - h * .035, y], [x + h * .035, y], [x + h * .02, y - h * .55], [x - h * .02, y - h * .55]], 'j', 1.6); for (let i = 0; i < 5; i++) { const a = PI * (.1 + .2 * i); D.blob([[x, y - h * .5], [x - cos(a) * h * .3 - h * .06, y - h * .55 - sin(a) * h * .3], [x - cos(a) * h * .42, y - h * .55 - sin(a) * h * .42], [x - cos(a) * h * .28 + h * .07, y - h * .55 - sin(a) * h * .36]], i & 1 ? 'v' : [90, 150, 60], 1.8); } };
  D.wall = (x, y, w, h) => { const n = 5; for (let j = 0; j < n; j++) for (let i = 0; i < 4 - (j > 3 ? 2 : 0); i++) { const e = (j & 1) * .5; D.poly([[x + (i + e) * w / 4, y - j * h / n], [x + (i + 1 + e) * w / 4, y - j * h / n], [x + (i + 1 + e) * w / 4, y - (j + 1) * h / n], [x + (i + e) * w / 4, y - (j + 1) * h / n]], r.pick(['w', 'c', 'w', 'f']), 1.5); } };
  D.arch = (x, y, w, h) => { D.poly([[x - w / 2, y], [x - w / 2 + 6, y], [x - w / 2 + 6, y - h * .7], [x - w / 2, y - h * .7]], 'w', 1.6); D.poly([[x + w / 2, y], [x + w / 2 - 6, y], [x + w / 2 - 6, y - h * .7], [x + w / 2, y - h * .7]], 'w', 1.6); D.poly([[x - w / 2 - 5, y - h * .7], [x + w / 2 + 5, y - h * .7], [x + w / 2 + 5, y - h * .76], [x, y - h], [x - w / 2 - 5, y - h * .76]], 'j', 1.8); D.disc(x, y - h * .82, h * .05, 'r1', 1.4); };
  D.boat = (x, y, w) => { D.blob([[x - w / 2, y - w * .2], [x - w * .3, y - w * .02], [x + w * .3, y - w * .02], [x + w / 2, y - w * .22], [x + w * .2, y - w * .12], [x - w * .2, y - w * .12]], 'j'); for (let i = 0; i < 5; i++) D.blob([[x - w * .55 + i * w * .23, y + 2], [x - w * .44 + i * w * .23, y - w * .06], [x - w * .32 + i * w * .23, y + 2], [x - w * .44 + i * w * .23, y + w * .06]], i & 1 ? 'c' : 'v', 1.6); D.poly([[x - 2, y - w * .12], [x + 2, y - w * .12], [x + 2, y - w * .75], [x - 2, y - w * .75]], 'j', 1.4); D.blob([[x + 3, y - w * .72], [x + w * .34, y - w * .5], [x + w * .26, y - w * .2], [x + 3, y - w * .24]], 'w'); };
  D.horse = (x, y, h, f = 1) => { const X = u => x + u * h * f, Y = v => y - v * h; D.blob([[X(-.42), Y(.56)], [X(0), Y(.62)], [X(.32), Y(.62)], [X(.40), Y(.36)], [X(0), Y(.32)], [X(-.42), Y(.30)]], 'w'); D.blob([[X(.26), Y(.58)], [X(.46), Y(.98)], [X(.62), Y(.94)], [X(.70), Y(.76)], [X(.54), Y(.76)], [X(.42), Y(.44)]], 'w'); for (const q of [-.36, -.24, .22, .34]) D.poly([[X(q - .03), Y(.36)], [X(q + .04), Y(.36)], [X(q + .06), Y(0)], [X(q), Y(0)]], 'w', 1.5); D.blob([[X(-.42), Y(.54)], [X(-.56), Y(.4)], [X(-.52), Y(.16)], [X(-.46), Y(.4)]], 'j', 1.6); };
  D.wheel = (x, y, q) => { D.ring(x, y, q * .8, q, 10, ['j'], 1.5); for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; D.poly([[x + cos(a + .1) * q * .1, y + sin(a + .1) * q * .1], [x + cos(a) * q * .82, y + sin(a) * q * .82], [x + cos(a + .14) * q * .82, y + sin(a + .14) * q * .82]], 'w', 1.2); } D.disc(x, y, q * .16, 'r1', 1.4); };
  D.star = (x, y, q) => D.poly(Array.from({ length: 16 }, (_, i) => { const a = i / 16 * 2 * PI, k = i & 1 ? q * .4 : q; return [x + cos(a) * k, y + sin(a) * k]; }), 'j', 1.6);
  D.ground = (x, y, w) => { for (let i = 0; i < 6; i++) D.blob([[x - w / 2 + i * w / 6 - 3, y + 14], [x - w / 2 + i * w / 6, y - 3 - (i & 1) * 4], [x - w / 2 + (i + 1) * w / 6 - 2, y - 4], [x - w / 2 + (i + 1) * w / 6 + 3, y + 14]], i & 1 ? 'v' : 'j', 1.8); };
  /** Scènes : saintes histoires et métiers donateurs. */
  D.scene = (k, x, y, q) => { // q : rayon du médaillon
    const h = q * 1.22, b = y + q * .64; D.ground(x, b + 4, q * 1.5);
    switch (k % 16) {
      case 0: D.figure(x - q * .34, b, h, { wings: 1, robe: 'w', arm: 80 }); D.figure(x + q * .38, b, h, { flip: 1, robe: 'b2', mantle: 'r1', arm: 58, book: 1 }); D.star(x + 2, y - q * .72, q * .1); break;
      case 1: D.figure(x, b, h * 1.06, { sit: 1, crown: 1, robe: 'c', mantle: 'b2', halo: 'r1', arm: 60 }); D.figure(x + q * .12, b - h * .28, h * .46, { robe: 'j', mantle: 'r1', arm: 78 }); break;
      case 2: D.wall(x - q * .08, b, q * .7, q * .74); D.figure(x - q * .42, b, h * .92, { worker: 1, tool: 'marteau', robe: 'j', mantle: 'r1', arm: 66 }); D.figure(x + q * .5, b - q * .1, h * .6, { flip: 1, worker: 1, robe: 'v', mantle: 'p', arm: 74 }); break;
      case 3: D.boat(x, b - q * .02, q * 1.3); D.figure(x - q * .26, b - q * .18, h * .58, { robe: 'v', arm: 76 }); D.figure(x + q * .36, b - q * .18, h * .52, { flip: 1, robe: 'p' }); break;
      case 4: D.figure(x, b, h * 1.08, { mitre: 1, robe: 'w', mantle: 'v', halo: 'r1', arm: 72 }); D.arch(x, b, q * 1.36, q * 1.62); break;
      case 5: D.horse(x + q * .05, b, h * .74); D.figure(x - q * .02, b - h * .40, h * .66, { crown: 1, robe: 'r1', mantle: 'v', arm: 70 }); D.tree(x - q * .60, b, q * .9); break;
      case 6: D.figure(x - q * .46, b, h * .94, { crown: 1, robe: 'j', mantle: 'r1', arm: 78 }); D.figure(x + .02 * q, b, h * .98, { crown: 1, robe: 'v', mantle: 'p', arm: 74 }); D.figure(x + q * .48, b, h * .92, { crown: 1, robe: 'c', mantle: 'r1', arm: 82 }); D.star(x - q * .1, y - q * .74, q * .12); break;
      case 7: D.figure(x - q * .24, b, h, { worker: 1, tool: 'compas', robe: 'p', mantle: 'j', arm: 60, beard: 1 }); D.arch(x + q * .36, b, q * .56, q * 1.1); break;
      case 8: D.tree(x + q * .5, b, q * 1.2); D.figure(x - q * .3, b, h, { robe: 'w', mantle: 'r1', arm: 80, beard: 1, scroll: 1 }); break;
      case 9: D.wheel(x + q * .34, b - q * .36, q * .34); D.figure(x - q * .3, b, h * .95, { worker: 1, robe: 'v', mantle: 'j', arm: 48 }); break;
      case 10: D.poly([[x - 5, b], [x + 5, b], [x + 5, y - q * .74], [x - 5, y - q * .74]], 'v'); D.poly([[x - q * .46, y - q * .42], [x + q * .46, y - q * .42], [x + q * .46, y - q * .32], [x - q * .46, y - q * .32]], 'v'); D.figure(x, b - q * .14, h * .84, { robe: 'w', mantle: 'w', arm: 78 }); D.figure(x - q * .54, b, h * .74, { robe: 'b2', mantle: 'p', arm: 52 }); D.figure(x + q * .54, b, h * .74, { flip: 1, robe: 'v', mantle: 'r1', book: 1 }); break;
      case 11: D.poly([[x - q * .6, b - q * .36], [x + q * .6, b - q * .36], [x + q * .6, b - q * .22], [x - q * .6, b - q * .22]], 'w'); for (let i = -2; i <= 2; i++) D.figure(x + i * q * .27, b - q * .34, h * .56, { robe: r.pick(['v', 'p', 'j', 'c']), halo: i ? 'r1' : 'v', arm: 60 }); for (let i = -2; i <= 2; i++) D.disc(x + i * q * .22, b - q * .29, q * .05, 'j', 1.3); break;
      case 12: D.figure(x - q * .3, b, h, { worker: 1, robe: 'j', mantle: 'v', arm: 60 }); for (let i = 0; i < 5; i++) D.disc(x + q * (.22 + (i % 3) * .19), b - q * (.12 + floor(i / 3) * .2), q * .1, 'o', 1.6); break;
      case 13: D.figure(x, b, h * 1.1, { sit: 1, halo: 'r1', robe: 'w', mantle: 'r1', arm: 84, book: 1, beard: 1 }); D.star(x - q * .6, y - q * .4, q * .1); D.star(x + q * .62, y - q * .36, q * .1); break;
      case 14: D.figure(x - q * .4, b, h * .94, { robe: 'p', mantle: 'j', arm: 64, beard: 1 }); D.figure(x + q * .3, b, h * .94, { flip: 1, robe: 'w', mantle: 'v', arm: 74 }); break;
      default: D.figure(x - q * .3, b, h, { wings: 1, robe: 'j', mantle: 'w', arm: 84 }); D.tree(x + q * .46, b, q * 1.1);
    }
  };
  return D;
}
/** Trame de losanges rubis et bleu entre les médaillons. */
function mosaic(ctx, D, x0, y0, w, h, c, a, b, d) { const n = ceil(w / c) + 1, m = ceil(h / c) + 1; for (let j = -1; j < m; j++) for (let i = -1; i < n; i++) { const x = x0 + (i + (j & 1) * .5) * c, y = y0 + j * c * .5; D.poly([[x, y - c / 2], [x + c / 2, y], [x, y + c / 2], [x - c / 2, y]], (j & 1) ? a : b, 2.2); D.disc(x, y, c * .10, d, 1.2); } }
const quatre = (ctx, x, y, q) => { ctx.beginPath(); for (let i = 0; i < 4; i++) { const a = i * PI / 2 - PI / 2; ctx.arc(x + cos(a) * q * .5, y + sin(a) * q * .5, q * .56, a - PI * .62, a + PI * .62); } ctx.closePath(); };
const mandorle = (ctx, x, y, w, h) => { ctx.beginPath(); ctx.moveTo(x, y - h); ctx.quadraticCurveTo(x + w * 1.45, y, x, y + h); ctx.quadraticCurveTo(x - w * 1.45, y, x, y - h); ctx.closePath(); };

export function paintGlass(theme = 'bleu', seed = 1163) {
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: false })]; };
  const pal = PAL[theme] || PAL.bleu, r = rng(seed); const [c1, x1] = mk(LW * LN, LH), [c2, x2] = mk(RS * 2, RS); let sc = 0;
  for (let n = 0; n < LN; n++) { // six cartons de lancettes
    x1.save(); x1.beginPath(); x1.rect(n * LW, 0, LW, LH); x1.clip(); x1.translate(n * LW, 0); const D = painter(x1, pal, r); x1.fillStyle = '#000'; x1.fillRect(0, 0, LW, LH); const alt = n & 1; mosaic(x1, D, 0, 0, LW, LH, n % 3 === 2 ? 34 : 44, alt ? 'bd' : 'r2', alt ? 'r1' : 'b1', alt ? 'j' : 'c');
    const K = n % 3 === 1 ? 4 : 3, st = LH / K, q = min(LW * .43, st * .44); for (let k = 0; k < K; k++) { const x = LW / 2, y = st * (k + .5); const sh = (n + 0) % 4;
      // petits demi-médaillons d'angle
      for (const g of [-1, 1]) { D.ring(x + g * LW * .5, y + st * .5, 22, 40, 12, ['b2', 'w'], 2); D.disc(x + g * LW * .5, y + st * .5, 22, 'v'); D.disc(x + g * LW * .5, y + st * .5, 9, 'j', 1.6); }
      const shape = e => { if (sh === 0) { x1.beginPath(); x1.arc(x, y, q + e, 0, 2 * PI); } else if (sh === 1) quatre(x1, x, y, (q + e) * .96); else if (sh === 2) mandorle(x1, x, y, (q + e) * .98, (q + e) * 1.18); else { x1.beginPath(); const e2 = q + e; x1.moveTo(x, y - e2 * 1.1); x1.lineTo(x + e2 * 1.02, y); x1.lineTo(x, y + e2 * 1.1); x1.lineTo(x - e2 * 1.02, y); x1.closePath(); } };
      for (const [e, c] of [[12, 'r1'], [5, 'w'], [-1, 'b1']]) { shape(e); x1.fillStyle = D.col(alt && c === 'r1' ? 'b2' : c); x1.fill(); x1.lineWidth = 2.6; x1.strokeStyle = '#000'; x1.stroke(); } x1.save(); shape(-2); x1.clip(); for (let i = 0; i < 26; i++) { const a = r() * 6.28, l = r() * q; D.poly([[x + cos(a) * l, y + sin(a) * l], [x + cos(a + .7) * (l + 40), y + sin(a + .7) * (l + 40)], [x + cos(a + 1.5) * (l + 30), y + sin(a + 1.5) * (l + 30)]], r.pick(['b1', 'b2', 'b1', 'bd']), 2); } D.scene([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15][sc++ % 16], x, y, sh === 1 ? q * .88 : sh === 3 ? q * .74 : q * .84); x1.restore(); }
    x1.restore(); }
  for (let n = 0; n < 2; n++) { // deux roses
    x2.save(); x2.beginPath(); x2.rect(n * RS, 0, RS, RS); x2.clip(); x2.translate(n * RS + RS / 2, RS / 2); const D = painter(x2, pal, r), R = RS / 2, K = 12, r1 = R * .23, r2 = R * .60, ro = R * .82, rr = min(R * sin(PI / K) * .74, R * .2); x2.fillStyle = '#000'; x2.fillRect(-R, -R, RS, RS); for (let j = 0; j < 13; j++) D.ring(0, 0, R * j / 13, R * (j + 1) / 13, 24 + j * 6, j & 1 ? ['bd', 'b1'] : ['r2', 'b1', 'r1'], 2.2, j * .1);
    for (let i = 0; i < K; i++) { const a = i / K * 2 * PI, c = cos(a), s = sin(a), m = (r1 + r2) / 2; const am = a; // pétales : entre deux colonnettes
      for (const [e, cc] of [[46, n ? 'r1' : 'b2'], [38, 'w'], [34, n ? 'b1' : 'r2']]) D.disc(c * m * 1.1, s * m * 1.1, e, cc, 2.4); x2.save(); x2.translate(c * m * 1.1, s * m * 1.1); D.figure(0, 27, 52, { wings: i % 3 === 0, robe: r.pick(['w', 'j', 'v', 'c']), mantle: r.pick(['r1', 'v', 'p', 'b2']) }); x2.restore();
      for (const [e, cc] of [[1.02, 'j'], [.92, n ? 'b1' : 'r1'], [.80, 'w'], [.74, n ? 'r1' : 'b1']]) D.disc(c * ro, s * ro, rr * e, cc, 2.8); x2.save(); x2.translate(c * ro, s * ro); if (i & 1) D.figure(0, rr * .56, rr * 1.12, { crown: i % 4 === 1, robe: r.pick(['v', 'j', 'c', 'w']) }); else { D.ring(0, 0, rr * .22, rr * .66, 8, ['j', 'v', 'w', 'r2'], 2); D.star(0, 0, rr * .3); } x2.restore();
      const b = a + PI / K; for (const [q, e, cc] of [[.93, 26, 'v'], [.93, 14, 'j'], [.66, 20, 'r1'], [.66, 10, 'w']]) D.disc(cos(b) * R * q, sin(b) * R * q, e, cc, 2.4); }
    for (const [e, cc] of [[1.0, 'j'], [.92, 'r1'], [.84, 'w'], [.80, 'b1']]) D.disc(0, 0, r1 * e, cc, 3); if (n) D.figure(0, r1 * .62, r1 * 1.24, { sit: 1, book: 1, beard: 1, robe: 'w', mantle: 'r1', arm: 84 }); else { D.figure(0, r1 * .62, r1 * 1.24, { sit: 1, crown: 1, robe: 'c', mantle: 'b2', arm: 58 }); D.figure(r1 * .1, r1 * .3, r1 * .5, { robe: 'j', mantle: 'r1' }); } x2.restore(); }
  return [c1, c2];
}

export function glassTextures(renderer, theme, seed, k = 1) { const an = min(8, renderer.capabilities.getMaxAnisotropy()); return paintGlass(theme, seed).map(g => { let c = g; if (k < 1) { c = document.createElement('canvas'); c.width = Math.round(g.width * k); c.height = Math.round(g.height * k); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(g, 0, 0, c.width, c.height); g.width = g.height = 1; } const t = new THREE.CanvasTexture(c); t.onUpdate = () => { t.onUpdate = null; c.width = c.height = 1; }; // une fois sur la carte graphique, la toile ne sert plus
    t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = an; t.flipY = true; return t; }); }

/** Géométrie des vitrages d'un élément : panneaux posés de bas en haut entre les barlotières. */
export function paneGeometry(panes, seed = 1) {
  const pos = [], nor = [], uv = [], win = [], ord = [], idx = []; const r = rng(seed); const N = panes.length;
  panes.forEach((p, w) => { const f = p.f, v = (x, y, o) => { pos.push(f.ox + f.sx * x + f.dx * p.d, f.oy + y, f.oz + f.sz * x + f.dz * p.d); nor.push(f.dx * 127, 0, f.dz * 127, 0); ord.push(clamp(o, .0005, 1) * 65000 | 0); return pos.length / 3 - 1; }; const t = u => (w + u) / N * .97 + .01;
    if (p.kind === 'rose') { const q = p.A, R = q.r + .05, n = 24, id = 10 + (w + seed) % 2; const c = v(q.s, q.y, t(.0)); uv.push(0, 0); win.push(R, 0, 0, id); const rings = [.24, .62, 1]; let pr = null; rings.forEach((k, j) => { const row = []; for (let i = 0; i <= n; i++) { const a = i / n * 2 * PI, x = cos(a) * R * k, y = sin(a) * R * k; row.push(v(q.s + x, q.y + y, t(.1 + j * .3 + i / n * .28))); uv.push(x, y); win.push(R, 0, 0, id); } for (let i = 0; i < n; i++) if (pr) idx.push(pr[i], row[i], row[i + 1], pr[i], row[i + 1], pr[i + 1]); else idx.push(c, row[i], row[i + 1]); pr = row; });
      const ro = []; for (let i = 0; i <= n; i++) { const a = i / n * 2 * PI; for (const k of [R - .01, R + p.ext]) { ro.push(v(q.s + cos(a) * k, q.y + sin(a) * k, t(0))); uv.push(cos(a) * k, sin(a) * k); win.push(R, 0, 0, id); } } for (let i = 0; i < n; i++) idx.push(ro[i * 2], ro[i * 2 + 1], ro[i * 2 + 3], ro[i * 2], ro[i * 2 + 3], ro[i * 2 + 2]); return; }
    const A = p.A, y0 = p.y0, H = A.apex - y0, m = max(2, Math.round(H / .74)), id = floor(r() * LN); for (let j = 0; j < m; j++) { const sub = lerp(y0, A.apex, (j + 1) / m) > A.ys ? 4 : 1; for (let k = 0; k < sub; k++) { const ya = lerp(y0, A.apex, (j + k / sub) / m), yb = lerp(y0, A.apex, (j + (k + 1) / sub) / m), ha = A.half(ya) + .03, hb = max(A.half(yb), 0) + .03, o = t(j / m); const I = [[-ha, ya], [ha, ya], [hb, yb], [-hb, yb]].map(([x, y]) => { const i = v(A.s + x, y, o); uv.push(x, y - y0); win.push(A.a, A.R, A.ys - y0, id); return i; }); idx.push(I[0], I[1], I[2], I[0], I[2], I[3]); } }
    // feuillure : bande opaque prise dans la maçonnerie, tout autour de la baie, qui recouvre le verre d'un centimètre. Sans elle le jour passerait derrière les moulures.
    const o = t(0), pt = (x, y) => { const i = v(x, y, o); uv.push(x - A.s, y - y0); win.push(A.a, A.R, A.ys - y0, id); return i; }; for (const sd of [-1, 1]) { const J = A.jambPos(sd), C = A.arcPos(sd), P = [[J, y0 - .3], [J, A.ys], [C, .25], [C, .5], [C, .75], [C, 1]]; let pr = null; for (const [F, q] of P) { const a = F(q, F === C ? -.012 : .02), b = F(q, p.ext), r = [pt(a[0], a[1]), pt(b[0], b[1])]; if (pr) idx.push(pr[0], pr[1], r[1], pr[0], r[1], r[0]); pr = r; } }
    { const e = A.half(y0) + p.ext, a = pt(A.s - e, y0 - .3), b = pt(A.s + e, y0 - .3), c = pt(A.s + e, y0 + .01), q = pt(A.s - e, y0 + .01); idx.push(a, b, c, a, c, q); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(nor), 4, true)); g.setAttribute('aUv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aWin', new THREE.Float32BufferAttribute(win, 4)); g.setAttribute('aOrder', new THREE.BufferAttribute(new Uint16Array(ord), 1, true)); g.setIndex(idx); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}

/** uCote : couleurs des verrières du nord et du midi, de −1 (bleues) à 1 (rouge et or), 0 mêlées. uFilet : 1 quand un filet blanc garde le bleu chez lui ;
 *  à 0 les rouges qui le touchent virent au violet dès qu'on s'éloigne. uGlow : éclat du verre vu du dedans, où l'œil s'est fait à l'ombre.
 *  uToile : part des baies cachée par des toiles (nord, axe, midi) ; elles tombent par le haut. uTrou : baie laissée à une verrière particulière (centre, rayon). */
export const GL = { tL: { value: null }, tR: { value: null }, uCandle: { value: 0 }, uGlow: { value: .34 }, uCote: { value: new THREE.Vector2(0, 0) }, uFilet: { value: 1 }, uToile: { value: new THREE.Vector3(0, 0, 0) }, uTrou: { value: new THREE.Vector4(0, 0, 0, 0) } };
const TOILE = /* glsl */`uniform vec3 uToile;
// La toile cirée qui pend devant la baie. y : hauteur sur l'appui ; h : hauteur de la baie.
vec3 toile(vec3 c,vec2 p,float h,float nz,inout float lead){
  float k=abs(nz)<.3?uToile.y:nz>0.?uToile.x:uToile.z;if(k<=0.)return c;
  float b=k*(h+.6)-.3+.05*sin(p.x*7.+k*30.),s=smoothstep(.03,-.03,p.y-b);lead*=1.-s;
  return mix(c,vec3(.23,.185,.125)*(1.+.16*sin(p.x*21.+sin(p.y*1.7)*1.5)),s);
}
`;
const TINT = TOILE + /* glsl */`uniform sampler2D tL,tR;uniform vec2 uCote;uniform float uFilet;
// nz : où regarde la baie, vers le dedans ; au nord nz>0, au midi nz<0. fp : étendue du grain, en mètres.
vec3 cote(vec3 c,float nz,float fp){
  float k=smoothstep(.25,.7,abs(nz))*(nz>0.?uCote.x:uCote.y);
  if(k>.01){float q=clamp((c.b-max(c.r*1.05,c.g*.7))*3.4,0.,1.);c=mix(c,vec3(c.b,c.g*.62,c.r*.6),q*k);c*=mix(vec3(1.),vec3(1.22,.80,.40),k*.8);}
  else if(k<-.01){float q=clamp((c.r-max(c.b*1.05,c.g*1.25))*3.4,0.,1.);c=mix(c,vec3(c.b*.6,c.g*1.2,c.r),-q*k);c*=mix(vec3(1.),vec3(.46,.80,1.24),-k*.8);}
  if(uFilet<.99){float q=clamp((c.r-max(c.b,c.g)*1.1)*3.,0.,1.)*(1.-uFilet)*smoothstep(.004,.02,fp);c=mix(c,vec3(c.r*.66,c.g*.9,max(c.b,c.r*.92)),q);}
  return c;
}
// Teinte du verre en un point de la baie. p : mètres depuis l'axe et l'appui ; w : demi-largeur, rayon, hauteur de naissance, carton.
vec3 tint(vec2 p,vec4 w,float lod,float bars,float nz,out float leadK){
  leadK=0.;float fp=lod<0.?0.:max(fwidth(p.x),fwidth(p.y)); // carte du soleil : on moyenne sur l'étendue du grain, sinon un filet blanc de deux centimètres blanchit toute une rangée
  if(lod>=0.)lod=max(lod,log2(max(fp,1e-3)*(w.w>9.5?512.:192.)/w.x)-1.2);
  if(w.w>9.5){if(dot(p,p)>w.x*w.x*1.004){leadK=1.;return vec3(0.);}vec2 u=clamp(p/w.x*.5+.5,.002,.998);u.x=(u.x+w.w-10.)*.5;vec3 c=lod<0.?texture(tR,u).rgb:textureLod(tR,u,lod).rgb;leadK=1.-smoothstep(.02,.09,max(max(c.r,c.g),c.b));c=toile(cote(c,nz,fp),p+vec2(0.,w.x),2.*w.x,nz,leadK);return c*c*1.12;}
  float d=p.y<w.z?w.x-abs(p.x):w.y-length(vec2(abs(p.x)+w.y-w.x,p.y-w.z));if(min(d,p.y)<-.033){leadK=1.;return vec3(0.);}d=min(d,p.y+.02);
  float B=clamp(w.x*.17,.07,.2);vec3 c;
  float af=w.x-B;vec2 q=vec2(p.x/(2.*af)+.5,(p.y-B)/(6.*af));q.x=clamp(q.x,.004,.996);
  vec2 dx=dFdx(q)/vec2(6.,1.),dy=dFdy(q)/vec2(6.,1.);q.y=fract(q.y);vec2 u=vec2((q.x+floor(w.w))/6.,clamp(q.y,.002,.998));
  c=lod<0.?textureGrad(tL,u,dx,dy).rgb:textureLod(tL,u,lod).rgb;
  if(d<B){ // bordure : palmettes et filets
    float s=p.y<w.z?p.y:w.z+atan(p.y-w.z,abs(p.x)+w.y-w.x)*w.y;float per=B*1.25;float t=s/per;float f=fract(t)-.5,i=floor(t);float v=d/B;vec3 blue=vec3(.17,.36,.84),red=vec3(.70,.05,.10),gr=vec3(.12,.50,.28),ye=vec3(.92,.70,.2),wh=vec3(.85,.9,.86);
    float fw=lod<0.?fwidth(s)/per+.02:.3;c=mod(i,2.)<.5?blue:red;float leaf=length(vec2(f*1.5,(v-.52)*1.15));float k=smoothstep(.36+fw,.36-fw,leaf);c=mix(c,mod(i,2.)<.5?gr:ye,k);c=mix(c,wh,smoothstep(.13+fw,.13-fw,length(vec2(f,(v-.55)))));
    float ln=min(min(abs(v-.12),abs(v-.92)),abs(abs(f)-.5)*1.25);float e=.045+fw*.4;c=mix(vec3(0.),c,smoothstep(e*.4,e,ln));if(v<.12)c=wh*.8;c=mix(vec3(0.),c,smoothstep(e*.3,e*.8,abs(leaf-.38)+.0));if(lod>=0.)c=mix(c,vec3(.28,.22,.33),smoothstep(.012,.06,fp));}
  leadK=1.-smoothstep(.02,.09,max(max(c.r,c.g),c.b));
  c=cote(c,nz,fp);
  if(bars>0.){float per=.74;float b=abs(fract(p.y/per)-.5)*per;b=per*.5-b;float vb=w.x>1.0?abs(p.x):9.;float k=min(b,vb);float fw2=max(fwidth(p.y),.001);float m=1.-smoothstep(.014,.014+fw2,k);m*=clamp(.03/fw2,0.,1.);c*=1.-m*bars;leadK=max(leadK,m);}
  c=toile(c,p,w.z+w.y*.96,nz,leadK);return c*c*1.12;
}`;
export function glassMaterials() {
  const vert = d => /* glsl */`in vec3 position;in vec4 normal,aWin;in vec2 aUv;in float aOrder;out vec3 vP,vN;out vec2 vU;flat out vec4 vW;out float vA;${d ? 'out float vZ;' : ''}
${LAY_VERT}
void main(){vec3 prm;mat4 M=objM(prm);vec4 w=M*vec4(position,1.);float a=lay(prm,aOrder,w.xyz,0.);vP=w.xyz;vN=mat3(M)*normal.xyz;vU=aUv;vW=aWin;vW.w=aWin.w>9.5?aWin.w:mod(aWin.w+floor(prm.y*37.),6.);vA=a*prm.z;if(a<=0.){gl_Position=vec4(0.,0.,9.,1.);return;}${d ? `
  { // la feuillure s'élargit sur les cartes à gros grain, où les murs simplifiés sont percés plus large
    float g;vec2 e=vec2(0.);if(aWin.w>9.5){g=aWin.x-length(aUv);if(g<-.2)e=normalize(aUv);}else{vec2 q=aUv.y<aWin.z?vec2(1.,0.):vec2(abs(aUv.x)+aWin.y-aWin.x,aUv.y-aWin.z);g=aUv.y<aWin.z?aWin.x-abs(aUv.x):aWin.y-length(q);if(g<-.2)e=normalize(q)*vec2(sign(aUv.x),1.);if(aUv.y<-.2)e.y=-1.;}
    vec3 n=normalize(vN);w.xyz+=(vec3(n.z,0.,-n.x)*e.x+vec3(0.,e.y,0.))*uBord;}` : ''}
  gl_Position=projectionMatrix*viewMatrix*w;${d ? `
  // carte du soleil : une verrière tournée vers lui passe devant l'embrasure qui la cerne ; sa teinte, puis sa feuillure noire, débordent ainsi
  // sous l'ombre du mur et la pénombre des bords de baie ne blanchit plus la tache de couleur
  vZ=gl_Position.z*.5+.5;if(dot(vN,vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]))<0.)gl_Position.z+=projectionMatrix[2][2]*12.;` : ''}}`;
  return verres('vitrail', TINT, vert, GL, 'if(uTrou.w>0.&&distance(vP,uTrou.xyz)<uTrou.w)discard;', 'vW.w>9.5?3.6:3.2');
}
/** Une verrière à part, peinte sur sa propre toile : tex porte deux images côte à côte, de près puis de loin. baie : [demi-largeur, rayon, naissance, hauteur]. */
export function verriereMaterials(tex, baie) {
  const u = { ...GL, tV: { value: tex }, uLoin: { value: 0 }, uBaie: { value: new THREE.Vector4(...baie) } };
  const T2 = TOILE + /* glsl */`uniform sampler2D tV;uniform float uLoin;uniform vec4 uBaie;
vec3 tint(vec2 p,vec4 w,float lod,float bars,float nz,out float leadK){
  leadK=0.;float d=p.y<uBaie.z?uBaie.x-abs(p.x):uBaie.y-length(vec2(abs(p.x)+uBaie.y-uBaie.x,p.y-uBaie.z));if(min(d,p.y)<-.033){leadK=1.;return vec3(0.);}
  vec2 u=vec2(clamp(p.x/(2.*uBaie.x+.08)+.5,.003,.997)*.5,clamp(p.y/uBaie.w,.002,.998)),v=u+vec2(.5,0.);
  vec3 c=lod<0.?mix(texture(tV,u).rgb,texture(tV,v).rgb,uLoin):textureLod(tV,v,lod).rgb;leadK=1.-smoothstep(.02,.09,max(max(c.r,c.g),c.b));
  if(bars>0.){float b=abs(fract(p.y/.74)-.5)*.74;b=.37-b;float k=min(b,abs(p.x)),f=max(fwidth(p.y),.001),m=(1.-smoothstep(.014,.014+f,k))*clamp(.03/f,0.,1.);c*=1.-m*bars;leadK=max(leadK,m);}
  c=toile(c,p,uBaie.w,nz,leadK);return c*c*1.12;
}`;
  const vert = d => /* glsl */`in vec3 position;in vec2 uv;out vec3 vP,vN;out vec2 vU;flat out vec4 vW;out float vA;${d ? 'out float vZ;' : ''}
void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vN=normalize(mat3(modelMatrix)*vec3(0.,0.,1.));vU=uv;vW=vec4(0.);vA=1.;gl_Position=projectionMatrix*viewMatrix*w;${d ? 'vZ=gl_Position.z*.5+.5;if(dot(vN,vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]))<0.)gl_Position.z+=projectionMatrix[2][2]*12.;' : ''}}`;
  return { ...verres('verriere', T2, vert, u, '', '2.6'), u };
}
function verres(nom, TINT, vert, unis, garde, lod) {
  const main = litMaterial({ name: nom, side: THREE.DoubleSide, uniforms: { ...unis, tNoise: T.noise, ...S }, vert: vert(), frag: /* glsl */`in vec3 vP,vN;in vec2 vU;flat in vec4 vW;in float vA;uniform sampler2D tNoise;uniform float uCandle,uGlow,uForces;uniform vec4 uTrou;
${TINT}
void main(){${garde}
  vec3 V=normalize(cameraPosition-vP),N=normalize(vN);float side=dot(N,V);float lead;vec3 t=tint(vU,vW,-1.,1.,N.z,lead);vec4 nz=texture(tNoise,vU*.9+vW.w*.17);vec4 n2=texture(tNoise,vU*3.7+.3);t*=.72+.6*nz.x;t=max(mix(vec3(dot(t,vec3(.3,.5,.2))),t,1.22),vec3(0.));
  vec3 No=-N;float sl=dot(No,uSunDir);vec3 am=skyIrr(No);vec3 c;
  if(side>0.){ // vu de l'intérieur : le verre s'illumine
    vec3 rd=-V;vec3 sk=textureLod(uSky,hemiOct(normalize(vec3(rd.x,max(rd.y,.04)+.03,rd.z))),3.5).rgb;sk=mix(sk,am*.55,smoothstep(.12,-.12,rd.y));
    vec3 su=sl>0.?uSunCol*sunAt(vP+No*mix(.35,1.1,uIndoor),No)*sl:vec3(0.);float fw=pow(max(dot(rd,uSunDir),0.),14.);
    c=t*(sk*.95+am*.35+su*(.085+.9*fw)*(.7+.6*n2.x))*mix(1.,uGlow,uIndoor);c+=vec3(.012)*ambientAt(vP+N*.3,N).rgb*(1.-lead*.4);
  }else{ // vu du dehors : verre sombre, reflets, réseau de plomb
    vec3 n=normalize(No+(vec3(nz.x,n2.x,nz.y)-.5)*.16);vec3 r=reflect(-V,n);float F=.045+.955*pow(1.-max(dot(n,V),0.),5.);vec3 in_=ambientAt(vP+N*1.2,N).rgb;
    c=t*in_*.55+skyRefl(r,.18)*F*(1.-lead*.6)+mix(vec3(.02,.024,.03),vec3(.10,.105,.11),lead)*(am+max(sl,0.)*uSunCol*sunAt(vP+No*.2,No)/PI)*.9;
    c+=t*uCandle*vec3(1.,.62,.28)*(.55+.45*sin(uTime*1.7+vP.y*.7+vP.x*.3)*.12+.2*nz.x);
  }
  if(uForces>.01)c=mix(c,vec3(lum(c)),uForces*.7);
  c=applyFog(c,vP);oCol=vec4(c,.0);}` });
  const g = new THREE.RawShaderMaterial({ name: 'teinte', glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: main.uniforms, depthWrite: false, depthTest: true, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, blendEquationAlpha: THREE.MinEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: 'precision highp float;precision highp int;uniform mat4 modelMatrix,viewMatrix,projectionMatrix;uniform float uTime,uBord;\n' + vert(true), fragmentShader: `precision highp float;precision highp int;in vec3 vP,vN;in vec2 vU;flat in vec4 vW;in float vA,vZ;layout(location=0) out vec4 oCol;uniform vec4 uTrou;${TINT}
void main(){${garde}float l;vec3 t=tint(vU,vW,${lod},0.,normalize(vN).z,l);float m=max(max(t.r,t.g),t.b);t=mix(vec3(dot(t,vec3(.3,.5,.2))),t,1.18);oCol=vec4(clamp(t*1.55+.015,0.,1.),vZ);}` });
  return { main, tint: g };
}
