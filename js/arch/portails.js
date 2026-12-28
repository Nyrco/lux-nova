import { Mason, frame } from './builder.js';
import { Arch } from './shapes.js';
import { beam, RM } from './roof.js';
import { statueColonne, tympan, voussure } from './statuaire.js';
import { lerp } from '../core/util.js';
const { PI, cos, sin, max, abs, round } = Math;

// Décor des portails : tout ce que l'imagier, le charpentier et le forgeron ajoutent une fois les ébrasements montés.
// Mêmes cotes que front0 (west.js) et transEnd (cathedral.js) : w demi-ouverture, ys naissance, orders voussures, z nu intérieur.
export const PORTES = { centre: { w: 1.85, ys: 5.2, orders: 5, z: -.88, step: .37, dep: .37, trumeau: true }, cote: { w: 1.35, ys: 4.3, orders: 4, z: -.88, step: .37, dep: .37, trumeau: false }, transept: { w: 1.75, ys: 4.0, orders: 3, z: -.8, step: .32, dep: .36, trumeau: true } };
/** Programme sculpté de la façade selon le choix du chapitre pour la porte du milieu. */
export const programme = s => ({ centre: s || 'majeste', nord: s === 'enfant' ? 'vierge' : 'enfant', sud: s === 'vierge' || s === 'enfant' ? 'majeste' : 'vierge' });

export const Decor = {
  /** Statues-colonnes des ébrasements et figures des voussures. axe : -1 nord, 0 milieu, 1 sud. */
  statues(P, { axe = 0, seed = 610 } = {}) {
    const b = new Mason(seed + axe), y0 = axe ? 1.25 : 1.4, y1 = P.ys - .54;
    for (let o = 0; o < P.orders; o++) for (const sd of [-1, 1]) { const a = P.w + P.step * o, z0 = P.z - P.dep * (o + 1) + .25; statueColonne(b, sd * (a + .05), z0 - .10, sd, o, o * .5 + (sd > 0 ? .25 : 0), { y0, y1, axe }); }
    if (P.trumeau) statueColonne(b, 0, P.z + .08, 0, 0, 2.6, { y0: 1.4, y1: P.ys - .16, axe, type: 'christ' });
    for (const o of axe ? [1] : [1, 3]) { const A = new Arch(0, 0, P.ys, P.w + P.step * o, 1.35); voussure(b, A, .265, P.z - P.dep * (o + 1) + .235, 3 + o * .2, max(4, round(A.arcLen() / .66)), { seed: 300 + o * 9 + axe * 40, vieillards: o === 3 || axe > 0 }); }
    return b;
  },
  tympan(P, sujet, seed = 620) { const b = new Mason(seed); tympan(b, new Arch(0, P.ys, P.ys, P.w, 1.35), P.z + .22, P.ys + .45, .55, 0, sujet); return b; },
  /** Vantaux de chêne à pentures de fer. ouvert : angle des deux battants (vers l'intérieur). */
  vantaux(P, { ouvert = [0, 0], seed = 630, seul = null } = {}) { // seul : un battant à part, l'origine sur son gond
    const b = new Mason(seed), H = P.ys - .05, z = P.z + .57; b.tint = 1; const L = P.w + .055 - (P.trumeau ? .09 : .006);
    [-1, 1].forEach((sd, k) => { if (seul != null && seul !== k) return; /* sd : côté du gond ; le battant s'étend vers l'axe */
      const u = -sd, F = b.f; b.f = seul != null ? frame(0, 0, 0) : frame(sd * (P.w + .055), z, -u * ouvert[k]); const X = x => u * x, n = max(4, round(L / .26)), pw = L / n;
      for (let i = 0; i < n; i++) beam(b, [X(pw * (i + .5)), .015, 0], [X(pw * (i + .5)), H, 0], pw + .0004, .055, i * .02, RM.OAK, 0, i === 0, (i > 0 ? u > 0 ? 2 : 1 : 0) | (i < n - 1 ? u > 0 ? 1 : 2 : 0));
      const ys = [.42, H * .5, H - .42]; for (const y of ys) { beam(b, [X(.03), y, .052], [X(L - .03), y, .052], .05, .17, .4, RM.OAK, 0); }
      const fer = (pts, h, t) => { for (let i = 1; i < pts.length; i++) beam(b, [X(pts[i - 1][0]), pts[i - 1][1], -.034], [X(pts[i][0]), pts[i][1], -.034], .014, h, t, RM.IRON, 1); };
      const volute = (x, y, r, a0, tours, h, t) => { const m = round(abs(tours) * 11), P = []; for (let i = 0; i <= m; i++) { const f = i / m, q = r * lerp(1, .20, f), a = a0 + tours * 2 * PI * f; P.push([x + q * cos(a), y + q * sin(a)]); } fer(P, h, t); };
      for (const y of ys) { fer([[-.03, y], [L * .5, y], [L * .90, y]], .058, .6); beam(b, [X(-.02), y - .06, -.02], [X(-.02), y + .06, -.02], .05, .05, .6, RM.IRON, 1);
        for (const s of [-1, 1]) { const C = []; for (let i = 0; i <= 9; i++) { const a = lerp(PI * .98, PI * .32, i / 9); C.push([.40 + .37 * cos(a), y + s * .40 * sin(a)]); } fer(C, .036, .7); volute(.40 + .37 * cos(PI * .32) - .035, y + s * (.40 * sin(PI * .32) - .062), .075, s * PI * .3, -s * 1.15, .024, .7); // grands C de part et d'autre du gond
          volute(L * .58, y + s * .135, .118, -s * PI / 2, s * 1.35, .026, .75); volute(L * .90 - .02, y + s * .098, .085, -s * PI / 2, s * 1.35, .024, .8); } }
      for (const y of ys) for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const x = pw * (i + .5), yy = y + s * .062; b.stone(.85, RM.IRON); const e = .013, q = [X(x), yy, -.044]; for (const [ax, ay] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const p1 = [q[0] + (ax - ay) * e, q[1] + (ay + ax) * e], p2 = [q[0] + (ax + ay) * e, q[1] + (ay - ax) * e], I = [b.v(p1[0], p1[1], -.028, ax * .6, ay * .6, -.8, 1, 1, 1, 1), b.v(p2[0], p2[1], -.028, ax * .6, ay * .6, -.8, 1, 1, 1, 1), b.v(q[0], q[1], q[2], 0, 0, -1, 1, 1, 1, 1)]; b.tri(...I, 1); } } // clous
      const an = []; for (let i = 0; i <= 12; i++) { const a = PI / 2 + i / 12 * 2 * PI; an.push([L - .20 + .075 * cos(a), 1.12 + .075 * sin(a)]); } fer(an, .020, .9); beam(b, [X(L - .20), 1.15, -.045], [X(L - .20), 1.25, -.045], .03, .06, .9, RM.IRON, 1); b.f = F; });
    return b;
  },
};
