import { clamp, lerp, hash2 } from '../core/util.js';
import { MAT, Mason } from './builder.js';
import { moellon, relief, suit } from './pleines.js';
const { sqrt, cos, sin, acos, atan2, hypot, max, min, abs, PI } = Math;

// ── Tracé d'un arc brisé ─────────────────────────────────────────────────────
// a : demi-portée ; k = R/a : 1 = plein cintre, 4/3 = tiers-point, 1.6 = quint-point, 2 = équilatéral.
// Un seul gabarit suffit pour tous les claveaux d'un même rayon : c'est la force du tracé gothique.
export class Arch {
  constructor(s, y0, ys, a, k) { this.s = s; this.y0 = y0; this.ys = ys; this.a = a; this.k = k; this.R = a * k; this.c = this.R - a; this.rise = sqrt(max(0, this.R * this.R - this.c * this.c)); this.apex = ys + this.rise; this.jamb = ys - y0; }
  /** Sommet de l'arc extérieur décalé de δ. */
  top(d = 0) { const r = this.R + d; return this.ys + sqrt(max(0, r * r - this.c * this.c)); }
  half(y, d = 0) { if (y <= this.ys) return this.a + d; const r = this.R + d, h = y - this.ys, q = r * r - h * h; return q <= 0 ? 0 : max(0, sqrt(q) - this.c); }
  /** Ouverture à réserver dans le mur, extrados compris. */
  hole(d = 0, y0 = this.y0) { return { s: this.s, y0, y1: this.top(d), half: y => this.half(y, d) }; }
  /** Position le long d'un demi-arc : f = 0 au sommier, 1 à la clef ; side = ±1. */
  arcPos(side) { return (f, d) => { const r = this.R + d, th = acos(clamp(this.c / r, -1, 1)) * f, x = r * cos(th) - this.c, y = r * sin(th); return [this.s + side * x, this.ys + y, side * cos(th), sin(th)]; }; }
  jambPos(side) { return (y, d) => [this.s + side * (this.a + d), y, side, 0]; }
  arcLen() { return this.R * acos(clamp(this.c / this.R, -1, 1)); }
}

// ── Profils de moulures ──────────────────────────────────────────────────────
// Un profil est tracé de l'avant (z+) vers l'arrière (z-) ; δ croît vers la maçonnerie, 0 = nu du tableau.
export class Prof {
  constructor(d, z) { this.d = d; this.z = z; this.s = []; }
  to(d, z) { const dz = z - this.z, dd = d - this.d, l = hypot(dz, dd) || 1; const nd = dz / l, nz = -dd / l; this.s.push([[this.d, this.z, nd, nz], [d, z, nd, nz]]); this.d = d; this.z = z; return this; }
  /** Dégagement entre deux moulures : sans lui on verrait au travers. Marqué q = 1 (avant la moulure) pour la silhouette simplifiée. */
  joint(d, z) { if (hypot(d - this.d, z - this.z) > 2e-4) { this.to(d, z); this.s[this.s.length - 1].q = 1; } }
  /** Boudin : arc de cercle de centre (dc,zc), de l'angle a0 à a1 (0 = vers +z, π/2 = vers -δ). */
  roll(dc, zc, r, a0, a1, n = 6) { const st = []; for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n), z = cos(a), d = -sin(a); st.push([dc + d * r, zc + z * r, d, z]); } this.joint(st[0][0], st[0][1]); this.s.push(st); const l = st[n]; this.d = l[0]; this.z = l[1]; return this; }
  /** Cavet : arc creux. */
  hollow(dc, zc, r, a0, a1, n = 4) { const st = []; for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n), z = cos(a), d = -sin(a); st.push([dc + d * r, zc + z * r, -d, -z]); } this.joint(st[0][0], st[0][1]); this.s.push(st); const l = st[n]; this.d = l[0]; this.z = l[1]; return this; }
  static mirror(strips) { return strips.map(st => { const m = st.map(p => [p[0], -p[1], p[2], -p[3]]).reverse(); if (st.q) m.q = -st.q; return m; }).reverse(); }
  sym() { return [...this.s, ...Prof.mirror(this.s)]; }
}
/** Archivolte de grande arcade : deux rouleaux, boudins aux arêtes. T = épaisseur du mur, h = hauteur des claveaux. */
export const profArcade = (T, h = .6, w = .4, r = .095, n = 5) => { const p = new Prof(h, T / 2); p.to(h * .56, T / 2); const e = h * .52; p.roll(e + r * .1, T / 2 - r, r, -.25 * PI, 1.05 * PI, n); p.to(e, w + .02); p.to(r * 1.2, w); p.roll(r, w - r * .9, r, -.35 * PI, 1.0 * PI, n); p.to(.03, w - r * 2.1); p.to(.03, 0); return p.sym(); };
/** Encadrement simple : chanfrein + boudin (baies de tribune, de triforium). */
export const profSmall = (T, h = .3, r = .06, n = 4) => { const p = new Prof(h, T / 2 - .01); p.to(h, T / 2 + .02); p.to(r * 1.6, T / 2 + .02); p.roll(r, T / 2 - r * .8, r, -.4 * PI, 1.0 * PI, n); p.to(.0, T / 2 - r * 2.2); p.to(0, 0); return p.sym(); };
/** Cadre : même vu de loin, il reste, sinon le ciel passe entre le mur et le verre. Fenêtre ébrasée, tracée du nu intérieur (z=zi, δ=si) au vitrage (z=zg, δ=0) puis au nu extérieur (z=zo, δ=so). */
export const profWindow = (zi, zg, zo, si, so, h = .34, r = .07, n = 4) => { const p = new Prof(si + h, zi - .01); p.to(si + h, zi + .03);
  p.to(si + r * 1.3, zi + .03); p.roll(si + r * .5, zi + .03 - r, r, -.35 * PI, .85 * PI, n); p.to(.06, zg + .07); p.to(0, zg + .07); p.to(0, zg - .07); p.to(.06, zg - .07);
  p.to(so - r * .3, zo + r * 1.5); p.roll(so + r * .5, zo - .03 + r, r, .15 * PI, 1.35 * PI, n); p.to(so + h, zo - .03); p.to(so + h, zo + .01); p.s.cadre = true; return p.s; };
/** Nervure d'ogive : gros tore dégagé par deux cavets, sur dosseret. δ=0 au nu du tore. */
export const profRib = (w = .30, h = .34, n = 6) => { const r = w * .35, p = new Prof(h, w / 2); p.to(h * .60, w / 2); p.to(h * .52, w / 2 - .015); p.to(r * 1.75, r * .62); p.roll(r, 0, r, .06 * PI, .5 * PI, n); return [...p.sym(), queue(h, w)]; };
export const profDoubleau = (w = .52, h = .42, n = 4) => { const r = w * .21, p = new Prof(h, w / 2); p.to(r * 1.5, w / 2); p.roll(r, w / 2 - r, r, -.12 * PI, .92 * PI, n); p.to(r * .75, 0); return [...p.sym(), queue(h, w)]; };
/** Lit d'attente de la nervure : les voûtains très relevés n'en couvrent qu'une partie, le jour passerait par le reste. */
const queue = (h, w) => [[h, -w / 2, 1, 0], [h, w / 2, 1, 0]];

// ── Poses ────────────────────────────────────────────────────────────────────
/** Anneau de claveaux, monté des deux sommiers vers la clef. */
export function archRing(b, A, strips, { t0, t1, n = 9, segs = 2, dOff = 0, g = 1, mat = MAT.MOULD, jambs = false, jt0 = t0, jt1 = t0, jh = .42, key = true, dz = 0, cintre = true, pied = !jambs } = {}) { // pied : lit de pose des sommiers, qui déborde souvent du tailloir et se voit d'en bas
  if (jambs) { const C = b.courses(A.y0, A.ys, jh, 11), m = C.length - 1; for (let i = 0; i < m; i++) for (const sd of [-1, 1]) { b.stone(lerp(jt0, jt1, (i + (sd > 0 ? .5 : 0)) / m), mat, [A.s + sd * A.a, C[i + 1], dOff]); b.sweep(A.jambPos(sd), C[i], C[i + 1], 1, strips, C[i + 1] - C[i], { g, dOff, cap1: true, deb: .05 }); } }
  if (A.a > .84 && cintre !== false) { let zm = 0; for (const st of strips) for (const p of st) zm = max(zm, abs(p[1])); b.forms.push({ kind: 'arc', A, d: dOff + dz, w: min(zm * 2, 1.6), f: { ...b.f }, t: t0 }); }
  const L = A.arcLen(); for (let i = 0; i < n; i++) for (const sd of [-1, 1]) { const f0 = i / n, f1 = (i + 1) / n; const last = i === n - 1; b.stone(lerp(t0, t1, (last ? .97 : (i + (sd > 0 ? .45 : 0)) / n)), mat, [A.s + sd * A.half(A.ys + A.rise * f0), A.ys + A.rise * f1, dOff]); b.sweep(A.arcPos(sd), f0, f1, segs, strips, L / n, { g, dOff, cap0: pied && !i && g, cap1: !last, deb: .05 }); b.vol += L / n * .3 * .5; }
}
/** Cordon mouluré horizontal (larmier, bandeau). d = nu du mur, saillie p. */
export function stringCourse(b, s0, s1, y, d, { h = .22, p = .14, t0, t1, dir = 1, ends = false, g = 1 } = {}) {
  if (b.sid) { relief(b, [[y, 0], [y, .02], [y + h * .45, p], [y + h * .72, p], [y + h, 0]], s0, s1, d, dir, MAT.MOULD); return; }
  b.lie = 1; const n = max(1, Math.round((s1 - s0) / .95)); const D = z => d + dir * z; for (let i = 0; i < n; i++) { const a = lerp(s0, s1, i / n), c = lerp(s0, s1, (i + 1) / n); b.stone(lerp(t0, t1, i / n), MAT.MOULD, [(a + c) / 2, y + h, d]);
    b.quad(a, y + h * .45, D(p), c, y + h * .45, D(p), c, y + h * .72, D(p), a, y + h * .72, D(p), 0, 0, dir, 0); b.quad(a, y + h * .72, D(p), c, y + h * .72, D(p), c, y + h, D(0), a, y + h, D(0), 0, p, dir * h * .28, 0); b.quad(a, y, D(.02), c, y, D(.02), c, y + h * .45, D(p), a, y + h * .45, D(p), 0, -p, dir * h * .45, 0);
    if (ends) for (const [q, sg] of [[s0, -1], [s1, 1]]) if ((sg < 0 && i === 0) || (sg > 0 && i === n - 1)) { const v = [[y, .0], [y, .02], [y + h * .45, p], [y + h * .72, p], [y + h, 0]].map(([yy, z]) => b.v(q, yy, D(z), sg, 0, 0, 1, 1, 1, 1)); for (let k = 1; k < v.length - 1; k++) b.tri(v[0], v[k], v[k + 1], g); } }
  b.lie = 0;
}
// profils de révolution : [r, y, nr, ny]
export const strip = pts => pts.map((p, i) => { const a = pts[max(0, i - 1)], c = pts[min(pts.length - 1, i + 1)]; const dr = c[0] - a[0], dy = c[1] - a[1], l = hypot(dr, dy) || 1; return [p[0], p[1], dy / l, -dr / l]; });
export const torus = (r, y, q, n = 5, a0 = -.5, a1 = .5) => { const o = []; for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n) * PI; o.push([r + q * cos(a), y + q * sin(a), cos(a), sin(a)]); } return o; };
/** Base attique : plinthe, tore, scotie, tore. */
export function base(b, cs, cd, r, y, h, { t, n = 16, a0 = 0, a1 = 2 * PI, plinth = 1, sq = 1.42, g = 1 } = {}) {
  const ph = plinth ? h * .42 : 0; if (plinth) { const w = r * sq; b.stone(t, MAT.ASHLAR, [cs, y + ph, cd]); b.box(cs - w, cs + w, y, y + ph, cd - w, cd + w, [0, 0, -1, 0, 0, 0]); }
  const H = h - ph, q1 = H * .24, q2 = H * .15; b.stone(t + .3, MAT.MOULD); const y1 = y + ph; b.lathe(cs, cd, [torus(r * 1.12, y1 + q1, q1), strip([[r * 1.12, y1 + q1 * 2], [r * 1.04, y1 + H * .56], [r * 1.06, y1 + H * .68]]), torus(r * 1.02, y1 + H * .82, q2), strip([[r * 1.03, y1 + H * .97], [r, y1 + H]])], { n, a0, a1, g });
  if (plinth) for (let i = 0; i < 4; i++) { const an = PI / 4 + i * PI / 2, x = cos(an), z = sin(an); if (a1 - a0 < 6 && (an < a0 || an > a1)) continue; const p = r * 1.3, w = r * .16; b.lathe(cs + x * p, cd + z * p, [torus(0.001, y1 + w * .5, w, 4, -.2, .5)], { n: 6, g }); } // griffes
}
/** Chapiteau à crochets : corbeille évasée, feuilles recourbées, tailloir. */
export function capital(b, cs, cd, r, y, h, { t, n = 16, leaves = 8, flare = 1.42, ab = 1.62, abH = .26, a0 = 0, a1 = 2 * PI, oct = false, g = 1, rows = 1 } = {}) {
  const H = h * (1 - abH), y1 = y + H, R1 = r * flare; b.stone(t, MAT.MOULD, [cs, y1, cd]);
  b.lathe(cs, cd, [torus(r * 1.02, y + H * .05, H * .055, 5, -.7, .9)], { n, a0, a1, g }); // l'astragale rentre sous la corbeille et sur le fût : pas de fente en haut du fût
  const big = r > .3, m = big ? 7 : 4, prof = [], poly0 = oct ? 8 : 4; const bell = u => lerp(r * .97, R1 * .97, pow(u, 2.4)); for (let i = 0; i <= m; i++) { const u = i / m; prof.push([bell(u), y + H * (.05 + .95 * u)]); }
  b.lathe(cs, cd, [strip(prof)], { n: Math.max(8, n - 2), a0, a1, g });
  if (leaves) { const k = big ? poly0 : poly0; crochets(b, cs, cd, r, y + H * .08, H * .92, bell, { k, off: .5 / k, w: (big ? .80 : .92) * PI / k, top: .97, out: big ? .30 : .42, seg: big ? 9 : r < .115 ? 3 : 4, ac: big ? 5 : r < .115 ? 2 : 3, a0, a1, g }); if (rows > 1 || big) crochets(b, cs, cd, r, y + H * .08, H * .92, bell, { k, off: 0, w: .74 * PI / k, top: .58, out: .22, seg: big ? 7 : 4, ac: big ? 5 : 3, a0, a1, g }); }
  // tailloir mouluré
  const w = r * ab, a = h * abH; b.stone(t + .5, MAT.MOULD, [cs, y + h, cd]); const poly = oct ? 8 : 4, rk = oct ? 1 / cos(PI / 8) : Math.SQRT2; const ring = (k, yy) => { const o = []; for (let i = 0; i < poly; i++) { const an = (i + .5) / poly * 2 * PI; o.push([cs + cos(an) * w * k * rk, yy, cd + sin(an) * w * k * rk]); } return o; };
  const L = [ring(max(.84, R1 / w), y1), ring(1, y1 + a * .42), ring(1, y + h)]; for (let k = 0; k < 2; k++) for (let i = 0; i < poly; i++) { const p = L[k][i], q = L[k][(i + 1) % poly], u = L[k + 1][(i + 1) % poly], v = L[k + 1][i]; const an = (i + 1) / poly * 2 * PI; b.quad(p[0], p[1], p[2], q[0], q[1], q[2], u[0], u[1], u[2], v[0], v[1], v[2], cos(an), k ? 0 : -.55, sin(an), 0); }
  const T = L[2]; for (const [P, ny, gg] of [[T, 1, 0], [L[0], -1, 0]]) { const c = b.v(cs, P[0][1], cd, 0, ny, 0, 1, 1, 1, 1); const id = P.map(p => b.v(p[0], p[1], p[2], 0, ny, 0, 1, 1, 1, 1)); for (let i = 0; i < poly; i++) b.tri(c, id[i], id[(i + 1) % poly], gg); }
}
/** Rangée de crochets : une tige plaquée sur la corbeille qui s'enroule en bourgeon sous le tailloir. */
function crochets(b, cs, cd, r, y, H, bell, { k, off, w, top, out, seg, ac, a0, a1, g }) {
  const gros = r > .3; for (let i = 0; i < k; i++) { const an = (i / k + off) * 2 * PI; if (a1 - a0 < 6.2 && (an < a0 - .01 || an > a1 + .01)) continue; const cx = cos(an), sx = sin(an); const q = out * r * .46, rt = bell(top), U = .66; b.stone(b.o, MAT.MOULD); b.lie = 1;
    const rb = w * r * (gros ? .27 : .34), V = top - .02 - (q * 1.05 + rb) / H, xb = bell(V) + r * .035; // le bourgeon reste sous le tailloir
    const C = u => { if (u < U) { const v = u / U * V; return [bell(v) + r * .035, y + H * v, 1, -.25]; } const a = (u - U) / (1 - U) * .80 * PI; return [xb + q * (1 - cos(a)), y + H * V + q * 1.05 * sin(a), cos(a), -sin(a) * .8]; }; /* la tige garde sa face du même côté quand elle s'enroule */
    const wd = u => u < U ? lerp(w * r * 1.02, w * r * .46, pow(u / U, .75)) : lerp(w * r * .46, rb * 1.5, (u - U) / (1 - U)), th = u => u < U ? r * .05 + .05 * r * u : r * lerp(.08, .10, (u - U) / (1 - U));
    let prev = null, dos = null, s1, s2; for (let j = 0; j <= seg; j++) { const u = j / seg, c = C(u), l = hypot(c[2], c[3]) || 1, nr = c[2] / l, ny = c[3] / l, W = wd(u) / 2, t = th(u); const row = []; for (let e = 0; e <= ac; e++) { const f = e / ac * 2 - 1, up = (1 - f * f) * t - (abs(f) < .12 ? t * .35 : 0); const R = c[0] + nr * up, Y = c[1] + ny * up, S = f * W; const n0 = cos(f * 1.25), s0 = sin(f * 1.25); row.push(b.v(cs + cx * R - sx * S, Y, cd + sx * R + cx * S, cx * nr * n0 - sx * s0, ny * n0, sx * nr * n0 + cx * s0, u, .5, 1, 1)); } if (prev) for (let e = 0; e < ac; e++) s1 = suit(b, prev[e], prev[e + 1], row[e + 1], row[e], g, s1); prev = row; const env = [-W, W].map(S => b.v(cs + cx * c[0] - sx * S, c[1], cd + sx * c[0] + cx * S, -cx * nr, -ny, -sx * nr, u, .5, 1, 1)); if (dos) s2 = suit(b, dos[0], dos[1], env[1], env[0], g, s2); dos = env; }
    const T = C(1), yb = T[1] - rb * .15, xr = T[0] - rb * .1, m = gros ? 4 : 3, P = []; for (let e = 0; e <= m; e++) { const a = (e / m - .5) * PI; P.push([max(.0008, rb * cos(a)), yb + rb * 1.12 * sin(a), cos(a), sin(a)]); } b.lathe(cs + cx * xr, cd + sx * xr, [P], { n: gros ? 8 : 5, g, lobe: gros ? (an2, v, p) => .16 * p[0] * cos(an2 * 4) : null }); b.lie = 0;
  }
}
const pow = Math.pow, exp = Math.exp; const smoothS = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Fût de colonnette en délit, avec bagues. */
export function shaft(b, cs, cd, r, y0, y1, { t0, t1, n = 10, a0 = 0, a1 = 2 * PI, drum = 1.7, rings = [], g = 1 } = {}) {
  const ys = [y0, ...rings.filter(y => y > y0 + .1 && y < y1 - .1), y1]; const tm = y => lerp(t0, t1, (y - y0) / (y1 - y0)); for (let i = 0; i < ys.length - 1; i++) { const m = max(1, Math.round((ys[i + 1] - ys[i]) / drum)); for (let k = 0; k < m; k++) { const a = lerp(ys[i], ys[i + 1], k / m), c = lerp(ys[i], ys[i + 1], (k + 1) / m); b.drum(cs, cd, r, a, c, { t: tm(c), n, a0, a1, g, mat: MAT.MOULD, log: false }); } if (i) { b.stone(tm(ys[i]) + .001, MAT.MOULD); b.lathe(cs, cd, [torus(r * 1.02, ys[i], r * .34, 4)], { n, a0, a1, g }); } }
}

// ── Voûtes ───────────────────────────────────────────────────────────────────
/** Courbe d'ogive en élévation : distance horizontale L, montée H. Retourne f∈[0,1] -> [x,y,tx,ty]. */
export function ribCurve(L, H) {
  if (H >= L * .999) { const R = (L * L + H * H) / (2 * L), th = Math.asin(clamp(H / R, -1, 1)); const T = R - L < 0 ? PI - th : th; return Object.assign(f => { const a = T * f; return [R - R * cos(a), R * sin(a), sin(a), cos(a)]; }, { len: R * T }); }
  let len = 0, px = 0, py = 0; for (let i = 1; i <= 24; i++) { const a = i / 24 * PI / 2, x = L * (1 - cos(a)), y = H * sin(a); len += hypot(x - px, y - py); px = x; py = y; } return Object.assign(f => { const a = f * PI / 2, tx = L * sin(a), ty = H * cos(a), l = hypot(tx, ty) || 1; return [L * (1 - cos(a)), H * sin(a), tx / l, ty / l]; }, { len });
}
/**
 * Voûte d'ogives sur un polygone de n supports.
 * C : [{x,z, y?}] supports (sens direct) ; key : {x,z,y} ; ys : naissance ;
 * edges[i] : arc entre C[i] et C[i+1] : { h: hauteur de clef, stilt, kind: 'doubleau'|'formeret'|null, span? }.
 */
export function vault(b, { C, key, ys, edges, ribs = null, t0 = 0, tRib = 3, tWeb = 10, thick = .2, course = .30, camber = .16, long = .62, nerf = .55, ribP, dblP, ribR = .17, webMat = MAT.ASHLAR, keyR = .42, ribSkip = null, dome = .0, cintre = true }) {
  const n = C.length, F = b.f, rp = ribP || profRib(), dp = dblP || profDoubleau(); const save = b.f; b.f = { ox: F.ox, oy: F.oy, oz: F.oz, sx: F.sx, sz: F.sz, dx: F.dx, dz: F.dz };
  // courbes : ogives (support -> clef) et demi-arcs de rive
  const rib = C.map(c => { const dx = key.x - c.x, dz = key.z - c.z, L = hypot(dx, dz), y0 = c.y ?? ys, cv = ribCurve(L, key.y - y0); return { c, ux: dx / L, uz: dz / L, L, y0, cv, len: cv.len, P: f => { const p = cv(f); return [c.x + dx / L * p[0], y0 + p[1], c.z + dz / L * p[0]]; } }; });
  const half = []; for (let i = 0; i < n; i++) { const a = C[i], c = C[(i + 1) % n], e = edges[i]; const o = e.out || [0, 0], mx = (a.x + c.x) / 2 + o[0], mz = (a.z + c.z) / 2 + o[1]; const mk = q0 => { const q = { x: q0.x + o[0], z: q0.z + o[1], y: q0.y }; const dx = mx - q.x, dz = mz - q.z, L = hypot(dx, dz), st = e.stilt || 0, y0 = q.y ?? ys, cv = ribCurve(L, e.h - y0 - st), tot = st + cv.len; return { q, ux: dx / L, uz: dz / L, L, y0, st, cv, len: tot, P: f => { const l = f * tot; if (l < st) return [q.x, y0 + l, q.z]; const p = cv((l - st) / cv.len); return [q.x + dx / L * p[0], y0 + st + p[1], q.z + dz / L * p[0]]; }, T: f => { const l = f * tot; if (l < st) return [0, 1]; const p = cv((l - st) / cv.len); return [p[2], p[3]]; } }; }; half.push([mk(a), mk(c), e]); }
  const frameOf = (ux, uz) => ({ ox: F.ox, oy: F.oy, oz: F.oz, sx: F.sx, sz: F.sz, dx: F.dx, dz: F.dz });
  // balayage d'une nervure dans le plan vertical (u,y) ; last : demi-arc de rive, coupé d'aplomb à la clef pour que les deux moitiés se touchent sur toute leur hauteur
  const runRib = (cx, cz, ux, uz, curveP, curveT, len, strips, tA, tB, last, dn) => { const m = max(nerf > .6 ? 2 : 3, Math.round(len / nerf)); const G0 = b.f; b.f = { ox: F.ox + F.sx * cx + F.dx * cz, oy: F.oy, oz: F.oz + F.sz * cx + F.dz * cz, sx: F.sx * ux + F.dx * uz, sz: F.sz * ux + F.dz * uz, dx: 0, dz: 0 }; b.f.dx = -b.f.sz; b.f.dz = b.f.sx; for (let i = 0; i < m; i++) { b.stone(lerp(tA, tB, i / m), MAT.MOULD, [curveP((i + 1) / m)[0], curveP((i + 1) / m)[1], 0]); b.sweep((f, d) => { const p = curveP(f), t = curveT(f); if (last && f > .9999) return [p[0], p[1] + d / max(t[0], .4), -t[1], t[0]]; return [p[0] - t[1] * d, p[1] + t[0] * d, -t[1], t[0]]; }, i / m, (i + 1) / m, 2, strips, len / m, { g: 1, cap1: i < m - 1 || !last, deb: .04 }); } b.f = G0; };
  if (cintre) b.forms.push({ kind: 'voute', rib, half, key, ys, edges, skip: ribSkip, f: { ...F }, t: t0 });
  const RT0 = t0, RT1 = t0 + tRib;
  // les profils de nervure ont leur nu (δ=0) côté vaisseau : l'extrados reçoit la voûtaine
  rib.forEach((r, i) => { if (ribSkip && ribSkip[i]) return; runRib(r.c.x, r.c.z, r.ux, r.uz, f => { const p = r.cv(f); return [p[0], r.y0 + p[1]]; }, f => { const p = r.cv(f); return [p[2], p[3]]; }, r.len, rp, RT0, RT1 - .1, false); });
  half.forEach(([h0, h1, e]) => { if (!e.kind || e.skip) return; const st = e.kind === 'doubleau' ? dp : (e.prof || rp); for (const h of [h0, h1]) runRib(h.q.x, h.q.z, h.ux, h.uz, f => { const l = f * h.len; if (l < h.st) return [0, h.y0 + l]; const p = h.cv((l - h.st) / h.cv.len); return [p[0], h.y0 + h.st + p[1]]; }, h.T, h.len, st, RT0, RT1 - .15, true); });
  // clef
  b.f = save; const G0 = b.f; b.stone(RT1, MAT.MOULD, [key.x, key.y, key.z]); const kr = keyR; const K = [key.x, key.z]; b.f = { ...F }; const kb = (r, y, ny) => { }; b.lathe(key.x, key.z, [strip([[.001, key.y - .30], [kr * .55, key.y - .29], [kr * .8, key.y - .22], [kr, key.y - .10], [kr, key.y + .12], [.001, key.y + .13]]).map(p => [p[0], p[1], p[2], p[3]])], { n: 14, g: 1, lobe: (an, v, p) => p[1] < key.y - .15 ? .05 * kr * cos(an * 8) * (p[0] / kr) : 0 });
  // voûtains : bandes de pierres maigres tendues de la rive à l'ogive
  const W0 = RT1 + .3, W1 = RT1 + tWeb; let cell = 0; const cells = n * 2;
  const offR = .30; // la voûtaine repose sur le dos des nervures
  for (let i = 0; i < n; i++) if (!edges[i].skip) for (let sd = 0; sd < 2; sd++) {
    const h = half[i][sd], r = rib[(i + sd) % n], Lm = (h.len + r.len) / 2, m = max(4, Math.round(Lm / course)); const dir = (q, u) => { const t = q.T ? q.T(u) : (() => { const p = q.cv(u); return [p[2], p[3]]; })(); const k = 1 - smoothS(.72, 1, u); let w = offR * smoothS(0, .10, u), h_ = -t[1] * k, v_ = lerp(1, t[0], k); const l = hypot(h_, v_) || 1, o = q.c || q.q, p = q.P(u); if (h_ < 0) w = min(w, .92 * hypot(p[0] - o.x, p[2] - o.z) * l / -h_); /* tant que la nervure monte droit, le voûtain s'attache à son flanc : reculé d'autant, il passerait derrière la pile et se retournerait */ h_ *= w / l; v_ *= w / l; return [h_ * q.ux, v_, h_ * q.uz]; };
    const BK = [0, .25, .5, .75, 1], bow = v => { const x = v * 4, i = min(3, x | 0), g = q => 4 * q * (1 - q); return lerp(g(BK[i]), g(BK[i + 1]), x - i); };
    const S = (u, v) => { const A = h.P(u), B = r.P(u), oa = dir(h, u), ob = dir(r, u); const e = bow(v) * camber * min(1, u * 3) + dome * v * sin(u * PI * .5); return [lerp(A[0] + oa[0], B[0] + ob[0], v), lerp(A[1] + oa[1], B[1] + ob[1], v) + e, lerp(A[2] + oa[2], B[2] + ob[2], v)]; };
    const yi = ys + .35 * (key.y - ys); const nrm0 = (u, v) => { const e = .012, a = S(clamp(u - e), v), c = S(clamp(u + e), v), d = S(u, clamp(v - e)), g = S(u, clamp(v + e)); const ax = c[0] - a[0], ay = c[1] - a[1], az = c[2] - a[2], bx = g[0] - d[0], by = g[1] - d[1], bz = g[2] - d[2]; let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = hypot(nx, ny, nz); if (l < 1e-9) return [0, -1, 0]; return [nx / l, ny / l, nz / l]; };
    // le côté du vaisseau se décide une fois par voûtain, en son milieu : près des nervures le test serait ambigu
    const nm = nrm0(.62, .5), qm = S(.62, .5), sg = nm[0] * (key.x - qm[0]) + nm[1] * (yi - qm[1]) + nm[2] * (key.z - qm[2]) < 0 ? -1 : 1, nrm = (u, v) => { const n = nrm0(max(u, .6 / m), v); // à la naissance la voûtaine finit en pointe
      return [n[0] * sg, n[1] * sg, n[2] * sg]; };
    // tout en bas, deux voûtains voisins se touchent presque : le dos de l'un s'arrête au milieu de la nervure (ou de l'arc), sans traverser la face de l'autre
    const PL = [[r.c, r.ux, r.uz, .03], ...(edges[i].kind === 'doubleau' ? [[h.q, h.ux, h.uz, .09]] : [])].map(([c, x, z, e]) => { const s = (qm[0] - c.x) * -z + (qm[2] - c.z) * x < 0 ? -1 : 1; return { c, x: -z * s, z: x * s, e }; });
    const mince = (p, d, ez) => { for (const q of PL) { const c = d[0] * q.x + d[2] * q.z; if (c > .5) ez = min(ez, max(.03, (max(0, (p[0] - q.c.x) * q.x + (p[2] - q.c.z) * q.z) + lerp(.2, q.e, smoothS(.5, .68, c))) / c)); } return ez; };
    for (let k = 0; k < m; k++) {
      const u0 = k / m, u1 = (k + 1) / m, um = (u0 + u1) / 2; const a0 = S(um, 0), a1 = S(um, 1), Lw = hypot(a1[0] - a0[0], a1[1] - a0[1], a1[2] - a0[2]); if (Lw < .05) continue; const q = max(1, Math.round(Lw / long)), hh = Lm / m;
      for (let j = 0; j < q; j++) { let v0 = (j + (j ? ((k & 1) ? .25 : -.2) : 0)) / q, v1 = j === q - 1 ? 1 : (j + 1 + ((k & 1) ? .25 : -.2)) / q; b.stone(lerp(W0, W1, (k + (j + cell / cells) / q * .9) / m), webMat, j ? null : [a0[0], a0[1], a0[2]]);
        const w = Lw / q, vs = [v0, ...BK.filter(x => x > v0 + .02 && x < v1 - .02), v1], moy = [0, 0, 0], av = []; let vrille = false; if (b.sid) { for (let i = 0; i < vs.length - 1; i++) { const [A, B, C, D] = [S(u0, vs[i]), S(u0, vs[i + 1]), S(u1, vs[i + 1]), S(u1, vs[i])], p = C.map((x, k) => x - A[k]), r = D.map((x, k) => (x - B[k]) * -sg), n = [p[1] * r[2] - p[2] * r[1], p[2] * r[0] - p[0] * r[2], p[0] * r[1] - p[1] * r[0]]; av.push(n); n.forEach((x, k) => moy[k] += x); }
          { const l = hypot(...moy); vrille = vs.some(v => [u0, u1].some(u => { const q = nrm(u, v); return q[0] * moy[0] + q[1] * moy[1] + q[2] * moy[2] < .8 * l; })); }
          b.lie = k < m / 2 && (hypot(a1[0] - a0[0], a1[2] - a0[2]) < .6 || av.some(n => n[0] * moy[0] + n[1] * moy[1] + n[2] * moy[2] < .3 * hypot(...n) * hypot(...moy))) ? 2 : 0; } /* à la naissance, où le voûtain n’est encore qu’une lame, voûtain et nervure sont d'un seul bloc : le tas-de-charge */
        for (let z0 = 0; z0 < vs.length - 1; z0++) { const va = vs[z0], vb = vs[z0 + 1], ea = (va - v0) / (v1 - v0) * w, eb = (vb - v0) / (v1 - v0) * w; const P = Mason.large([S(u0, va), S(u0, vb), S(u1, vb), S(u1, va)]), N = [nrm(u0, va), nrm(u0, vb), nrm(u1, vb), nrm(u1, va)], ep3 = N.map(q => { const l = hypot(...moy); return vrille ? moy.map(x => x / l) : q; }); /* là où le voûtain se vrille, toute l'épaisseur du moellon va du même côté */ const E = [[ea, 0, w - ea, hh], [eb, 0, w - eb, hh], [eb, hh, w - eb, 0], [ea, hh, w - ea, 0]];
          const ep = (u, v) => thick * min(1, (b.sid ? .12 : .04) + u * 7) * min(1, .5 + 4 * min(v, 1 - v)), ez = [ep(u0, va), ep(u0, vb), ep(u1, vb), ep(u1, va)].map((e, i) => mince(P[i], ep3[i], e)); // le dos s'amincit à la naissance, noyée dans la pile, et sur les nervures, qu'un voûtain raide déborderait
          moellon(b, P, N, ep3, E, ez, sg < 0, b.sid ? [1, z0 === vs.length - 2, 1, !z0] : [0, 0, 1, 0]); }
        b.vol += w * hh * thick; }
    }
    cell++; b.lie = 0;
  }
  b.f = save; b.t = max(b.t, W1); return { rib, half, ribEnd: RT1 };
}
