import * as THREE from 'three';
import { M as T, W, R2 } from '../arch/cathedral.js';
import { YARD } from '../world/site.js';
import { GND, riverZ, riverW } from '../world/terrain.js';
import { solve, legs, epaule, poignet, BRAS, CLIPS } from '../world/gestes.js';
import { PART, POING, tMoi } from '../world/people.js';
import { clamp, damp, lerp } from '../core/util.js';
import { calme } from '../ui/dom.js';
const { PI, sin, cos, abs, min, max, hypot, floor, ceil, round, atan2, tan, sqrt } = Math, TAU = 2 * PI;

// Marcher sur le chantier : les commandes (doigt, souris, clavier), les obstacles pris dans les vraies pierres,
// le chemin jusqu'à l'endroit touché, et le corps du joueur (mains, manches, ombre).
const PAS = .2, X0 = -92, Z0 = -46, NX = 800, NZ = 520, HS = [-.3, .1, .5, 1, 1.5], RAY = .34;
export const OEIL = 1.64;
/** De combien l'épaule s'avance pour atteindre une prise, puis de combien on se penche si cela ne suffit pas (m). */
const TEND = .42, PENCHE = .42;
const DISQUE = r => { const o = [], n = ceil(r / PAS); for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) if (hypot(i, j) * PAS <= r + .03) o.push([i, j]); return o; };
const D0 = DISQUE(RAY), SOLIDE = { banc: [.95, 0, .22], pignon: [0, 5.3, .55], pile: .95, eboulis: [7.6, 0, 4.4], pierreV: .42, auge: .5, block: .42, trough: .5, enclume: .3, bille: .4, grume: .5, etabli: .6, treteau: .55, tabouret: .16, brouette: [.8, 0, .26], cart: 1.35, barrel: .34, selle: .42, chene0: [0, 2.6, .36], chene1: [0, 2.4, .30], chene2: [0, 2.3, .34], roueS: [1.8, 0, .95], semelle: [.6, 0, .2], estrade: [1.4, 0, .42], lutrin: .34, caisseV: .5, tableau: [.95, 0, .16] };
/** Écart d'angle ramené entre -π et π. */
export const ecart = (a, b) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; };

/** Segments où des plans horizontaux coupent un maillage (repère de la pièce). */
function coupes(geo, y0, seuil = 2) {
  const P = geo.attributes.position.array, O = geo.attributes.aOrder?.array, I = geo.index.array, n = min(geo.drawRange.count, I.length), s = HS.map(() => []), lo = y0 + HS[0], hi = y0 + HS[4], bb = geo.boundingBox; if (bb && (bb.max.y < lo || bb.min.y > hi)) return s; const lim = seuil * 65535;
  for (let i = 0; i < n; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ya = P[a + 1], yb = P[b + 1], yc = P[c + 1], mn = min(ya, yb, yc), mx = max(ya, yb, yc); if (mx < lo || mn > hi || mx - mn < .02) continue; if (O && O[I[i]] > lim) continue;
    for (let k = 0; k < 5; k++) { const y = y0 + HS[k]; if (y < mn || y > mx) continue; const L = s[k]; let q = 0, x0 = 0, z0 = 0; for (const [u, v, yu, yv] of [[a, b, ya, yb], [b, c, yb, yc], [c, a, yc, ya]]) { if ((yu < y) === (yv < y)) continue; const t = (y - yu) / (yv - yu), x = P[u] + (P[v] - P[u]) * t, z = P[u + 2] + (P[v + 2] - P[u + 2]) * t; if (q++) { L.push(x0, z0, x, z); break; } x0 = x; z0 = z; } }
  }
  return s;
}

const PX = [1, -1, 0, 0, 1, 1, -1, -1], PY = [0, 0, 1, -1, 1, -1, 1, -1]; /* les huit cases voisines */
export class Marche {
  constructor(J) {
    this.J = J; this.x = 0; this.y = 0; this.z = 0; this.a = 0; this.p = 0; this.v = [0, 0]; this.k = new Set(); this.ph = 0; this.mu = 0; this.j = null; this.pts = new Map(); this.libreA = true; this.pen = [0, 0, 0]; this.cache = new Map(); this.bx = []; this.g = new Uint8Array(NX * NZ); this.porte = null; this.f = { x: 0, y: 0, z: 0, half: 17 }; this.chem = null; this.tete = null; this.fixe = null; this.actif = false; this.inc = 0; this.pas = 0; this.sig = -1; this.tg = 9;
    this.buf = new Float32Array(180); this.half = new Uint16Array(180); this.tx = new THREE.DataTexture(this.half, 45, 1, THREE.RGBAFormat, THREE.HalfFloatType); this.clavier();
  }
  get M() { return this.J.M; } get D() { return this.J.M.plan.D; }

  // ── Obstacles ──────────────────────────────────────────────────────────────
  tranche(geo, dy, prog) { const fini = prog >= 1, cle = geo.uuid + '|' + dy.toFixed(2); let c = fini && this.cache.get(cle); if (!c) { c = coupes(geo, dy, fini ? 2 : prog); if (fini) this.cache.set(cle, c); } return c; }
  /** Relève les obstacles autour du sol du chantier. */
  releve(base = this.niv?.y ?? 0) {
    const M = this.M, g = this.g; g.fill(0); const mettre = (S, x, z, a) => { const c = cos(a), s = sin(a); for (let k = 0; k < 5; k++) { const L = S[k], bit = 1 << k; for (let i = 0; i < L.length; i += 4) { const ax = c * L[i] + s * L[i + 1] + x, az = -s * L[i] + c * L[i + 1] + z, bx = c * L[i + 2] + s * L[i + 3] + x, bz = -s * L[i + 2] + c * L[i + 3] + z, n = max(1, ceil(hypot(bx - ax, bz - az) / PAS)); for (let q = 0; q <= n; q++) this.disque(lerp(ax, bx, q / n), lerp(az, bz, q / n), D0, bit); } } };
    for (const it of M.B.items) { if (it.prog <= .01 || it.cache || it.p.mat === 'glass' || it.p.found || it.p.enfoui || it.p.flat) continue; if (/Lead|Frame|couronne|beffroi|RoofF|RoofL|Vault|quadV|highV|hemiV|marches/.test(it.p.key)) continue; const w = it.m.ws; if (w.center.y - w.radius > base + 2 || w.center.y + w.radius < base - .4) continue; mettre(this.tranche(it.part.loc ? it.part.geo : it.part.coarse || it.part.geo, base - it.p.y, it.prog), it.p.x, it.p.z, it.p.ang); }
    if (base < 1) {
      const Y = M.yard; for (const m of [Y.old.est.a, Y.old.ouest.a, Y.wall, Y.clos, Y.closP, Y.maison.m, ...Y.maison.p, Y.echoppe]) if (m.visible) { const e = m.matrixWorld.elements; mettre(this.tranche(m.geometry, 0, e[1]), e[12], e[14], atan2(e[8], e[0])); }
      const R = { block: .5, drum: .6, vou: .35, beam: [3, .2], log: [3.4, .25], plank: [2.2, .16], barrel: .32, basket: .24, trough: [.65, .32], barrow: .45, sled: .7, banker: .45, trestle: [2.9, .5], sawpit: [2.6, .8], grind: .45, pig: .3, hay: 1.3, cross: 1.2, tun: .9, rub: 1.7, sand: 1.9, lime: 1.2 }; // mobilier de la cour
      for (const k in R) { const q = Y.p[k], e = q.m.instanceMatrix.array, r = R[k]; for (let i = 0; i < q.n; i++) { const o = i * 16, x = e[o + 12], y = e[o + 13], z = e[o + 14]; if (y > GND + 1.2) continue; if (typeof r === 'number') this.disque(x, z, DISQUE(r + RAY * .7), 6); else { const n = ceil(r[0] / .3), dx = e[o], dz = e[o + 2], l = hypot(dx, dz) || 1, D = this.dq ||= {}, d = D[r[1]] ||= DISQUE(r[1] + RAY * .7); for (let s = -n; s <= n; s++) this.disque(x + dx / l * r[0] * s / n, z + dz / l * r[0] * s / n, d, 6); } } }
      { const q = M.tr.mounds, e = q.m.instanceMatrix.array; for (let i = 0; i < q.n; i++) { const o = i * 16, r = hypot(e[o], e[o + 2]) * 2.5; if (r > .6) this.disque(e[o + 12], e[o + 14], DISQUE(r), 14); } } for (const o of this.J.R?.choses || []) { if (o.murs && !o.mort) mettre(this.tranche(o.m.geometry, 0, 1), o.x, o.z, o.a); const r = SOLIDE[o.type] ?? (o.d ? max(o.d[0], o.d[2]) * .8 : 0); if (!r || o.mort || o.tenu || o.y > (base > -.2 && base < .5 ? .5 : GND + .5)) continue; if (typeof r === 'number') this.disque(o.x, o.z, DISQUE(r + RAY * .6), 6); else { const h = r[0] || r[1], dx = r[0] ? cos(o.a) : sin(o.a), dz = r[0] ? -sin(o.a) : cos(o.a), d = DISQUE(r[2] + RAY * .6); for (let s = -h; s <= h + .01; s += h / ceil(h / .3)) this.disque(o.x + dx * s, o.z + dz * s, d, 6); } }
      for (const q of M.W.cols.values()) if (q.h > .05 && q.y0 < .5) { const c = cos(q.a), s = sin(q.a), d = this.dp ||= DISQUE(.12 + RAY); for (let u = 0; u <= q.n; u++) { const lx = -q.L / 2 + q.L * u / max(1, q.n); this.disque(q.x + c * lx + s * 1.28, q.z - s * lx + c * 1.28, d, 30); } }
    }
    this.bx = this.M.town.placed.map(p => ({ x: p.x, z: p.z, w: p.w / 2 + RAY, d: p.d / 2 + RAY, c: p.ux, s: p.uz })); for (const k of ['traits', 'hotel', 'etable', 'chaux', 'puits']) if (k === 'puits' || this.ouvert(k)) { const y = YARD[k]; this.bx.push({ x: y.x, z: y.z, w: y.w / 2 + .25, d: y.d / 2 + .25, c: cos(y.a), s: -sin(y.a) }); }
    this.memo = null; this.inc++;
  }
  /** fn, comme si l'on était resté en bas : le chemin de ceux qui marchent par terre pendant que le joueur est sur un plancher. */
  auSol(fn) { if (!this.niv || !this.gSol) return fn(); const { niv, g } = this; this.niv = null; this.g = this.gSol; try { return fn(); } finally { this.niv = niv; this.g = g; } }
  /** Monte sur un plancher, ou en redescend (rien) : la grille d'en bas est gardée. */
  change(niv) { if (niv && !this.niv) { this.releve(); this.gSol = this.g.slice(); } this.niv = niv; if (!niv) this.gSol = null; this.releve(); this.sig = -1; }
  disque(x, z, D, bit) { const u = round((x - X0) / PAS), v = round((z - Z0) / PAS), g = this.g; for (const [di, dj] of D) { const I = u + di, J = v + dj; if (I >= 0 && J >= 0 && I < NX && J < NZ) g[J * NX + I] |= bit; } }
  ouvert(s) { return !!this.M.ctx?.has?.[s]; }
  /** Hauteur du pied. relief : (x, z) → ce qu'une chose couchée au sol y ajoute (la roue de pierre). */
  hauteur(x, z) { return this.niv ? this.niv.h?.(x, z) ?? this.niv.y : this.M.C.ground(x, z) + (this.relief?.(x, z) || 0); }
  libre(x, z, y, marge = 0) { /* marge : sur un plancher, le pied va un peu plus près du bord que les chemins qu'on trace ; sinon un chemin qui rase le bord s'y accroche */
    const n = this.niv; if (n && !n.sol(x, z, marge)) return false; if (n?.seul) return true; /* là-haut, sur les murs : le relief dit tout */ const u = round((x - X0) / PAS), v = round((z - Z0) / PAS); if (u >= 0 && v >= 0 && u < NX && v < NZ) { const b = this.g[v * NX + u]; if (b) { const r = n ? 0 : y; for (let k = 0; k < 5; k++) if (b & (1 << k)) { const q = HS[k] - r; if (q > .30 && q < 1.85) return false; } } }
    if (!n) { if (this.M.tr.terre?.mur(x, z) || this.M.tr.comble?.(x, z) < .26) return false; for (const r of this.M.C.rampes) if (x > r.x0 - .1 && x < r.x1 - .12 && (abs(z - r.z0) < .30 || abs(z - r.z1) < .30) && (r.y1 - r.y0) * (x - r.x0) / (r.x1 - r.x0) > .10) return false; const t = this.M.tr; if (t.mesh.visible && x > -80 && x < 52) { const d = t.dist(x, z); if (d > -.42 && d < .26 && t.creux(x) > .28) return false; } if (hypot(x + 10, z) > 190 || abs(z - riverZ(x)) < riverW(x) + 1.5) return false; for (const b of this.bx) { const dx = x - b.x, dz = z - b.z; if (abs(dx) > 14 || abs(dz) > 14) continue; if (abs(dx * b.c + dz * b.s) < b.w && abs(-dx * b.s + dz * b.c) < b.d) return false; } } return true;
  }
  /** Place libre la plus proche de l'endroit voulu. */
  abord(x, z, r0 = 0, r1 = 6) { for (let r = r0; r < r1; r += .3) for (let i = 0; i < (r ? 24 : 1); i++) { const a = i / 24 * TAU, X = x + cos(a) * r, Z = z + sin(a) * r; if (this.libre(X, Z, this.hauteur(X, Z))) return [X, Z]; } return null; }

  // ── Chemins ────────────────────────────────────────────────────────────────
  /** Passage libre en ligne droite ? */
  droit(ax, az, bx, bz) { const n = ceil(hypot(bx - ax, bz - az) / .09); /* pas plus large que le pied, sinon on saute le coin d'une paroi */ let y0 = this.hauteur(ax, az); for (let i = 1; i <= n; i++) { const x = lerp(ax, bx, i / n), z = lerp(az, bz, i / n), y = this.hauteur(x, z); if (abs(y - y0) > .24 || !this.libre(x, z, y)) return false; y0 = y; } return true; }
  /** On est dans un recoin plus étroit que la grille des chemins (entre l'auge et le sable), ou sur le talus de la fouille : on tâtonne par petits pas jusqu'à un endroit
   *  bon(x, z). Renvoie les points, ou null. */
  recoin(ax, az, bon) {
    const C = .13, vu = new Map([['0,0', null]]), F = [[0, 0]]; for (let k = 0; k < F.length && k < 2600; k++) {
      const [i, j] = F[k], x = ax + i * C, z = az + j * C; if (k && bon(x, z)) { const L = []; let q = i + ',' + j; while (q && q !== '0,0') { const [a, b] = q.split(',').map(Number); L.push([ax + a * C, az + b * C]); q = vu.get(q); } L.reverse(); const o = []; let c = [ax, az]; for (let n = 0; n < L.length;) { let m = L.length - 1; while (m > n && !this.droit(c[0], c[1], L[m][0], L[m][1])) m--; o.push(L[m]); c = L[m]; n = m + 1; } return o; }
      const y = this.hauteur(x, z); for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const I = i + di, J = j + dj, c = I + ',' + J; if (vu.has(c) || abs(I) > 30 || abs(J) > 30) continue; const X = ax + I * C, Z = az + J * C, h = this.hauteur(X, Z); if (abs(h - y) > .32 || !this.libre(X, Z, h)) continue; vu.set(c, i + ',' + j); F.push([I, J]); }
    } return null;
  }
  /** Plus court chemin sur une grille de 40 cm, puis lissé. Renvoie une liste de points, ou null. */
  chemin(ax, az, bx, bz, sortie = 0) {
    if (!this.libre(ax, az, this.hauteur(ax, az))) { const q = this.abord(ax, az, .3, 3.4), L = q && this.chemin(q[0], q[1], bx, bz); if (L) return [q, ...L]; } /* pris dans un obstacle apparu sous nos pieds : on en sort d'abord */
    if (this.droit(ax, az, bx, bz)) return [[bx, bz]]; const b = this.abord(bx, bz); if (!b) return null; [bx, bz] = b; if (this.droit(ax, az, bx, bz)) return [[bx, bz]];
    const C = .4, w = 480, h = 300, ox = min(ax, bx) - 40, oz = min(az, bz) - 40, N = w * h, cle = (x, z) => { const i = round((x - ox) / C), j = round((z - oz) / C); return i < 0 || j < 0 || i >= w || j >= h ? -1 : j * w + i; }; const s = cle(ax, az); let t = cle(bx, bz), bout = 0; if (s < 0 || t < 0) return null;
    const cout = new Float32Array(N).fill(1e9), venu = new Int32Array(N).fill(-1), etat = new Uint8Array(N), H = [], est = i => { const dx = abs(i % w - tx), dy = abs((i / w | 0) - ty); return (dx + dy - .586 * min(dx, dy)); }; let tx = t % w, ty = t / w | 0; const yy = new Float32Array(N); const ok = i => { if (!etat[i]) { const x = ox + (i % w) * C, z = oz + (i / w | 0) * C, y = this.hauteur(x, z); yy[i] = y; etat[i] = this.libre(x, z, y) ? 1 : 2; } return etat[i] === 1; };
    const monte = i => { const e = H[i]; while (i) { const p = (i - 1) >> 1; if (H[p][0] <= e[0]) break; H[i] = H[p]; i = p; } H[i] = e; }, tire = () => { const r = H[0], e = H.pop(); if (H.length) { let i = 0; for (; ;) { let c = 2 * i + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[c][0] >= e[0]) break; H[i] = H[c]; i = c; } H[i] = e; } return r; };
    const cen = i => [ox + (i % w) * C, oz + (i / w | 0) * C], S0 = [], passe = (i, n) => { const [x, z] = cen(i), [X, Z] = cen(n), raide = abs(yy[i] - yy[n]) > .2; let y0 = yy[i]; for (const k of [1 / 3, 2 / 3]) { const u = lerp(x, X, k), v = lerp(z, Z, k), y = raide ? this.hauteur(u, v) : lerp(yy[i], yy[n], k); if (abs(y - y0) > .30 || !this.libre(u, v, y)) return false; y0 = y; } return abs(yy[n] - y0) <= .30; };
    { let d = 1e9, T = t; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const n = T + j * w + i; if (n < 0 || n >= N || !ok(n)) continue; const [x, z] = cen(n), e = hypot(x - bx, z - bz); if (e < d && this.droit(x, z, bx, bz)) { d = e; t = n; bout = 1; } } tx = t % w; ty = t / w | 0; } /* la dernière case d'où l'on touche au but tout droit */ for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const n = s + j * w + i; if (n >= 0 && n < N && ok(n) && this.droit(ax, az, ...cen(n))) S0.push(n); }
    if (!S0.length && !sortie) { const Q = this.recoin(ax, az, (x, z) => { const n = cle(x, z); if (n < 0 || !ok(n) || !this.droit(x, z, ...cen(n))) return false; for (const d of [1, -1, w, -w]) if (n + d >= 0 && n + d < N && ok(n + d) && abs(yy[n + d] - yy[n]) < .72 && passe(n, n + d)) return true; return false; }); if (Q) { const e = Q[Q.length - 1], L = this.chemin(e[0], e[1], bx, bz, 1); return L && [...Q, ...L]; } }
    if (!S0.length) { ok(s); etat[s] = 1; S0.push(s); } for (const n of S0) { const [x, z] = cen(n); cout[n] = hypot(x - ax, z - az) / C; H.push([cout[n] + est(n), n]); monte(H.length - 1); } let it = 0, best = S0[0], bd = est(S0[0]); const dep = new Set(S0), fermee = n => !ok(n) && etat[n] !== 3; /* case fermée au passage */ while (H.length && it++ < 60000) {
      const [, i] = tire(); if (etat[i] === 3) continue; if (venu[i] >= 0 && !passe(venu[i], i)) { /* on ne vérifie le pas qu'au moment de s'en servir ; s'il ne passe pas, on y vient peut-être d'une autre case déjà vue */ cout[i] = 1e9; venu[i] = -1; const x = i % w, y = i / w | 0; for (let q = 0; q < 8; q++) { const X = x + PX[q], Y = y + PY[q], n = Y * w + X; if (X < 0 || Y < 0 || X >= w || Y >= h || etat[n] !== 3) continue; const c = cout[n] + (q > 3 ? 1.414 : 1); if (c < cout[i] && abs(yy[n] - yy[i]) <= .72 && !(q > 3 && (fermee(y * w + X) || fermee(Y * w + x))) && passe(n, i)) { cout[i] = c; venu[i] = n; } } if (venu[i] >= 0) { H.push([cout[i] + est(i), i]); monte(H.length - 1); } continue; } if (i === t) { best = t; break; } const e = est(i); if (e < bd) { bd = e; best = i; } const x = i % w, y = i / w | 0; etat[i] = 3; for (let q = 0; q < 8; q++) { const dx = PX[q], dy = PY[q], X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const n = Y * w + X; if (etat[n] === 3 || !ok(n) || abs(yy[n] - yy[i]) > .72) continue; /* une pente se monte ; une marche trop haute, non : passe() regarde entre les deux */ if (q > 3 && (fermee(y * w + X) || fermee(Y * w + x))) continue; const c = cout[i] + (q > 3 ? 1.414 : 1); if (c < cout[n]) { cout[n] = c; venu[n] = i; H.push([c + est(n), n]); monte(H.length - 1); } }
    }
    if (dep.has(best) && best !== t) return null; let L = []; for (let i = best; i >= 0; i = venu[i]) L.push([ox + (i % w) * C, oz + (i / w | 0) * C]); L.reverse(); if (best === t) { if (bout) L.push([bx, bz]); else L[L.length - 1] = [bx, bz]; } const o = []; let c = [ax, az], i = 0; while (i < L.length - 1) { let k = min(L.length - 1, i + 40); while (k > i + 1 && !this.droit(c[0], c[1], L[k][0], L[k][1])) k -= max(1, (k - i) >> 2); if (!i && c !== L[0] && !this.droit(c[0], c[1], L[k][0], L[k][1])) { o.push(c = L[0]); continue; } /* du bord d'une planche, on rejoint d'abord la première case : tout droit, on buterait */ o.push(L[k]); c = L[k]; i = k; } return o.length ? o : [L[L.length - 1]];
  }
  /** Se rend à un endroit ; r : s'arrêter à cette distance ; fin : appelé à l'arrivée. */
  vers(x, z, { r = 0, fin = null, vue = null } = {}) {
    const d = hypot(x - this.x, z - this.z); if (r && d <= r + .25) { this.chem = null; fin?.(); return true; } let L = null; if (r) { for (const q of [0, .5, -.5, 1, -1, 1.6, -1.6, 2.4, -2.4, PI]) { const a = atan2(this.x - x, this.z - z) + q, X = x + sin(a) * r, Z = z + cos(a) * r; if (this.libre(X, Z, this.hauteur(X, Z)) && abs(this.hauteur(X, Z) - this.hauteur(x, z)) < 1.2) { L = this.chemin(this.x, this.z, X, Z); if (L) break; } } } L ||= this.chemin(this.x, this.z, x, z); if (!L) return false; let s = 0, c = [this.x, this.z]; for (const p of L) { s += hypot(p[0] - c[0], p[1] - c[1]); c = p; } this.chem = { L, i: 0, fin, vue, long: s, bloc: 0, t: 0, cible: r ? [x, z, r] : null }; return true;
  }
  arrete() { this.chem = null; this.v = [0, 0]; }

  // ── Placer, orienter ───────────────────────────────────────────────────────
  /** Pose le joueur quelque part, tourné vers un point (ou un angle). */
  pose(x, z, vers, niv = null) { this.niv = niv; this.releve(); const p = this.abord(x, z) || [x, z]; this.x = p[0]; this.z = p[1]; this.y = this.hauteur(this.x, this.z); this.arrete(); this.fixe = null; this.siege = null; this.tete = null; if (Array.isArray(vers)) { this.a = atan2(-(vers[0] - this.x), -(vers[1] - this.z)); this.p = 0; } else if (vers != null) this.a = vers; this.sig = -1; }
  /** Tourne doucement le regard vers un point ; s : durée pendant laquelle on le garde. */
  regarde(x, y, z, s = 1.2, vite = 4.2) { this.tete = { x, y, z, s, vite, t: 0 }; }
  get oeil() { return [this.x, this.y + OEIL, this.z]; }
  /** Vers où regarde le joueur (unitaire). */
  get dir() { const c = cos(this.p); return [-sin(this.a) * c, sin(this.p), -cos(this.a) * c]; }

  // ── Commandes ──────────────────────────────────────────────────────────────
  clavier() {
    addEventListener('keydown', e => { if (!this.actif || e.target.closest?.('input,textarea,select') || e.ctrlKey || e.metaKey || e.altKey) return; this.k.add(e.code); if (/^Arrow/.test(e.code)) e.preventDefault(); if (/^(KeyW|KeyA|KeyS|KeyD|KeyZ|KeyQ|Arrow)/.test(e.code)) { this.chem = null; this.J.ui?.aide?.('marche'); } }); addEventListener('keyup', e => { this.k.delete(e.code); if (/^(Meta|Control|Alt)/.test(e.code)) this.k.clear(); /* tant qu'une de ces touches est tenue, le relâchement des autres n'arrive pas toujours */ }); addEventListener('blur', () => this.relache()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.relache(); });
  }
  /** Lève tous les doigts et toutes les touches : quand on quitte la page ou qu'on change de toile, leur relâchement ne nous parvient plus. */
  relache() { this.k.clear(); this.pts.clear(); this.j = null; this.J.ui?.manette?.(null); this.J.R?.presse?.(false); }
  tourne(dx, dy, k) { if (this.fixe) this.fixe.main = 1.4; this.a += dx * k; this.a = ecart(0, this.a); this.p = clamp(this.p + dy * k * .92, -1.25, 1.3); if (this.tete) this.tete = null; this.J.ui?.aide?.('regard', hypot(dx, dy) * k); }
  /** Branche les doigts et la souris sur la toile. À refaire quand la toile change. */
  ecoute(c) {
    const P = this.pts, on = () => this.actif && !this.fixe?.gele; this.toile = c; this.relache();
    c.addEventListener('pointerdown', e => { if (!this.actif) return; if (e.pointerType === 'mouse' && e.button !== 0) return; const w = innerWidth, h = innerHeight, m = e.pointerType !== 'mouse', gauche = m && e.clientX < w * .46 && e.clientY > h * .42 && !this.j; P.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), gauche, d: 0 }); try { c.setPointerCapture?.(e.pointerId); } catch { } this.J.R?.appui?.(e.clientX, e.clientY, true); });
    c.addEventListener('pointermove', e => {
      if (!this.actif) return; if (document.pointerLockElement === c) { const g = this.J.R?.geste; if (g?.souris) { g.souris(e.movementX, e.movementY); return; } if (on()) this.tourne(-e.movementX, -e.movementY, .0021); return; } const p = P.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.d = max(p.d, hypot(e.clientX - p.x0, e.clientY - p.y0)); p.x = e.clientX; p.y = e.clientY; if (this.J.R?.glisse?.(dx, dy, p)) return; if (!on()) return;
      if (p.gauche && !p.stick && p.d > 12) { p.stick = true; this.j = { id: e.pointerId, x0: p.x0, y0: p.y0, x: 0, y: 0 }; this.chem = null; this.J.ui?.manette?.(p.x0, p.y0); this.J.ui?.aide?.('marche'); } if (p.stick) { const R = 56; let x = (p.x - this.j.x0) / R, y = (p.y - this.j.y0) / R, l = hypot(x, y); if (l > 1) { x /= l; y /= l; } this.j.x = x; this.j.y = y; this.J.ui?.manette?.(this.j.x0, this.j.y0, x * R, y * R); return; }
      if (p.d > 7) this.tourne(dx, dy, e.pointerType === 'mouse' ? .0042 : .0056 * clamp(420 / innerWidth, .55, 1.1));
    });
    const fin = e => { const p = P.get(e.pointerId); if (!p) return; P.delete(e.pointerId); this.J.R?.appui?.(e.clientX, e.clientY, false); if (p.stick) { this.j = null; this.J.ui?.manette?.(null); return; } if (e.type === 'pointerup' && p.d < 11 && performance.now() - p.t < 480) this.J.R?.touche?.(e.clientX, e.clientY, e.pointerType); }; c.addEventListener('pointerup', fin); c.addEventListener('pointercancel', fin); c.addEventListener('contextmenu', e => e.preventDefault());
  }
  /** Bloque la souris au centre de l'image (ordinateur). À n'appeler que depuis un clic. */
  saisit() { const c = this.toile; if (!c || document.pointerLockElement === c || this.sansPrise || !matchMedia('(pointer: fine)').matches) return; try { const q = c.requestPointerLock?.(); q?.catch?.(() => { this.sansPrise = true; }); } catch { this.sansPrise = true; } }
  lache() { if (document.pointerLockElement) document.exitPointerLock(); }

  // ── Chaque image ───────────────────────────────────────────────────────────
  foyer() { const f = this.f, s = sin(this.a), c = cos(this.a); f.x = this.x - s * 7; f.y = this.y + 3; f.z = this.z - c * 7; f.half = 16; return f; }
  maj(dt) {
    const M = this.M, K = this.k, C = M.P.camera; if (this.fixe) { this.camFixe(dt, C); return; } let mx = 0, mz = 0, presse = 1; const bouge = this.libreA && !this.J.ui?.occupe;
    if (bouge) { if (this.j) { const l = hypot(this.j.x, this.j.y), q = l < .16 ? 0 : (l - .16) / .84; mx = this.j.x / (l || 1) * q; mz = -this.j.y / (l || 1) * q; this.plein = q > .93 ? (this.plein || 0) + dt : 0; presse = 1 + .5 * clamp((this.plein - .8) / .6); } if (K.has('KeyW') || K.has('ArrowUp')) mz += 1; if (K.has('KeyS') || K.has('ArrowDown')) mz -= 1; if (K.has('KeyA')) mx -= 1; if (K.has('KeyD')) mx += 1; if (K.has('ArrowLeft')) this.tourne(1.9 * dt, 0, 1); if (K.has('ArrowRight')) this.tourne(-1.9 * dt, 0, 1); if (K.has('ShiftLeft') || K.has('ShiftRight')) presse = 1.6; } else this.chem = null;
    const l = hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; } let s = sin(this.a), c = cos(this.a), vm = 3.2 * presse * (this.porte?.lourd ? .74 : 1), tx = (-s * mz + c * mx) * vm, tz = (-c * mz - s * mx) * vm;
    const q = this.chem; if (q) { let w = q.L[q.i], dx = w[0] - this.x, dz = w[1] - this.z, d = hypot(dx, dz); q.t += dt; while (q.i < q.L.length - 1 && d < .5 && (d < .18 || this.droit(this.x, this.z, q.L[q.i + 1][0], q.L[q.i + 1][1]))) { w = q.L[++q.i]; dx = w[0] - this.x; dz = w[1] - this.z; d = hypot(dx, dz); } const coin = q.i < q.L.length - 1 && d < .5 ? .9 + d * 3 : 9; let r = d; for (let i = q.i + 1; i < q.L.length; i++) r += hypot(q.L[i][0] - q.L[i - 1][0], q.L[i][1] - q.L[i - 1][1]); const but = q.cible, pres = but && hypot(but[0] - this.x, but[1] - this.z) < but[2] + .1; if (r < .22 || pres && r < 1.2 || q.bloc > 1.1 || q.t > q.long / 1.6 + 4) { this.chem = null; this.v = [0, 0]; const ok = q.bloc <= 1.1 && q.t <= q.long / 1.6 + 4 || pres || but && hypot(but[0] - this.x, but[1] - this.z) < but[2] + 1.4; if (ok) q.fin?.(); } else { const v = min(coin, lerp(3.3, 5.6, clamp((q.long - 12) / 30)) * (this.porte?.lourd ? .74 : 1), .9 + r * 2.6); tx = dx / d * v; tz = dz / d * v; if (!this.tete && !this.pts.size) { const a = atan2(-dx, -dz); if (d > .7) { this.a += ecart(this.a, a) * min(1, dt * 2.6); this.p = damp(this.p, -.03, 1.4, dt); } } } }
    const am = this.chem ? 7 : 10; this.v[0] = damp(this.v[0], tx, am, dt); this.v[1] = damp(this.v[1], tz, am, dt); this.avance(dt);
    this.y = this.niv?.colle ? this.niv.y : damp(this.y, this.hauteur(this.x, this.z), 12, dt); const vit = hypot(...this.v), p0 = this.ph; this.ph += vit * dt / (vit > 4 ? .92 : .76); if (floor(this.ph) !== floor(p0) && vit > .5) this.J.son?.(this.solSon()); this.mu = damp(this.mu, clamp(vit / 3.2), 8, dt);
    const t = this.tete; if (t) { t.t += dt; const dx = t.x - this.x, dz = t.z - this.z, a = atan2(-dx, -dz), p = atan2(t.y - this.y - OEIL, hypot(dx, dz)), k = 1 - Math.exp(-t.vite * dt * clamp(t.t * 3, .15, 1)); this.a += ecart(this.a, a) * k; this.p += (clamp(p, -1.2, 1.2) - this.p) * k; if (t.t > t.s) this.tete = null; }
    this.camera(C, dt); if ((this.tg += dt) > 2.5) { this.tg = 0; let z = 0; for (const id of M.ids) z += M.vp[id] || 0; z += (M.yard.wp || 0) + (M.yard.cl || 0); z += (M.old.est + M.old.ouest) * .5; const g = M.yard.sig + z.toFixed(1) + (this.J.R?.choses.length || 0); if (g !== this.sig) { this.sig = g; this.releve(); } }
  }
  solSon() { const M = this.M; return this.niv?.bois ? 'pasBois' : this.niv || this.relief?.(this.x, this.z) || (M.C.inside(this.x, this.z) && (M.vp[M.C.zone(this.x) + '-sol'] || 0) > .9) ? 'pasPierre' : 'pas'; }
  avance(dt) {
    const n = max(1, ceil(hypot(...this.v) * dt / .1)), q = dt / n, x0 = this.x, z0 = this.z, va = (x, z) => { const y = this.hauteur(x, z); return abs(y - this.hauteur(this.x, this.z)) < .34 && this.libre(x, z, y, .08); }, pris = !this.libre(this.x, this.z, this.hauteur(this.x, this.z), .08);
    for (let i = 0; i < n; i++) { const nx = this.x + this.v[0] * q, nz = this.z + this.v[1] * q; if (pris || va(nx, nz)) { this.x = nx; this.z = nz; } else if (va(nx, this.z)) { this.x = nx; this.v[1] *= .5; } else if (va(this.x, nz)) { this.z = nz; this.v[0] *= .5; } else if (this.chem && this.contourne(q, va)) continue; else { this.v = [0, 0]; break; } }
    for (const p of this.J.R?.gens?.() || []) { const dx = this.x - p.x, dz = this.z - p.z, d = hypot(dx, dz), r = p.corps || .52; if (d < r && d > .001 && abs(p.y - this.y) < 1.5) { const X = p.x + dx / d * r, Z = p.z + dz / d * r; if (this.libre(X, Z, this.hauteur(X, Z))) { this.x = X; this.z = Z; } } }
    this.glisse(dt);
    if (this.chem) { const m = hypot(this.x - x0, this.z - z0); if (m < hypot(...this.v) * dt * .3) this.chem.bloc += dt; else this.chem.bloc = max(0, this.chem.bloc - dt * 2); }
  }
  /** En allant quelque part, un coin arrête les pieds : on glisse le long, du côté où ça passe. */
  contourne(q, va) { const [a, b] = this.v, s0 = this.cote || 1; for (const s of [s0, -s0]) for (const t of [.5, 1, 1.5, 1.9]) { const c = cos(t * s), d = sin(t * s), X = this.x + (a * c - b * d) * q * .8, Z = this.z + (a * d + b * c) * q * .8; if (va(X, Z)) { this.x = X; this.z = Z; this.cote = s; return true; } } return false; }
  /** La terre se dérobe (la fouille passe sous nos pieds) : on descend le talus, on n'y reste pas accroché. */
  glisse(dt) {
    if (this.niv || this.relief || !this.M.tr.mesh.visible || this.y > GND + .6) return; const e = .12, h = (x, z) => this.M.C.ground(x, z), gx = (h(this.x + e, this.z) - h(this.x - e, this.z)) / (2 * e), gz = (h(this.x, this.z + e) - h(this.x, this.z - e)) / (2 * e), l = hypot(gx, gz); if (l < 1.7) return;
    const v = min(3, 1 + l * .6) * dt; this.x -= gx / l * v; this.z -= gz / l * v;
  }
  camera(C, dt) {
    const b = calme() ? 0 : this.mu * .020, bx = cos(this.ph * PI) * b * .5, by = abs(sin(this.ph * PI)) * b, s = sin(this.a), c = cos(this.a), cp = cos(this.p), e = this.y + OEIL + by + (this.dy = abs(this.dy || 0) < .002 ? 0 : damp(this.dy, 0, 8, dt)); this.sec = (this.sec || 0) + dt; const i = this.penche(dt); C.position.set(this.x + c * bx + i[0], e + i[1], this.z - s * bx + i[2]); C.lookAt(C.position.x - s * cp, e + sin(this.p), C.position.z - c * cp); C.updateMatrixWorld(); this.orbite();
  }
  /** Garde la caméra d'ensemble d'accord avec nos pas (ombres, sondes, distances en dépendent). */
  orbite() { const g = this.M.cam; g.c.x = g.g.x = this.x; g.c.y = g.g.y = this.y + OEIL; g.c.z = g.g.z = this.z; g.c.d = 12; }
  /** Regard tenu par une scène : { p:[x,y,z], v:[x,y,z], d: durée du mouvement }. */
  fige(p, v, d = 1.2, o = {}) { const C = this.M.P.camera, dir = this.dir, e = this.pen; this.fixe = { p0: [C.position.x - e[0], C.position.y - e[1], C.position.z - e[2]], v0: this.fixe ? this.fixe.v.slice() : [C.position.x + dir[0] * 3, C.position.y + dir[1] * 3, C.position.z + dir[2] * 3], p, v, d: calme() ? .01 : d, t: 0, ...o }; this.arrete(); }
  /** Rend le regard au joueur, là où la scène l'a laissé (ou à la place donnée). */
  defige(x, z) { const f = this.fixe; if (!f) return; this.fixe = null; if (f.libre) { /* le regard est resté au joueur : on se relève sans qu'il bouge */ const e = this.M.P.camera.position; if (x != null || f.p) { let p = this.abord(x ?? f.p[0], z ?? f.p[2]) || [x ?? f.p[0], z ?? f.p[2]]; if (x == null && f.de && !this.chemin(...p, ...f.de)) p = f.de; /* pris derrière un tas : on ressort par où l'on est venu */ this.x = p[0]; this.z = p[1]; this.y = this.hauteur(...p); } this.dy = e.y - this.pen[1] - this.y - OEIL; if (abs(this.dy) > .8) this.dy = 0; this.p = clamp(this.p, -1.25, 1.3); this.tete = null; return; } if (x != null) { const p = this.abord(x, z) || [x, z]; this.x = p[0]; this.z = p[1]; this.y = this.hauteur(...p); } const dx = f.v[0] - this.x, dz = f.v[2] - this.z; if (hypot(dx, dz) > .2) this.a = atan2(-dx, -dz); this.p = clamp(atan2(f.v[1] - this.y - OEIL, max(.3, hypot(dx, dz))), -.9, .9); this.tete = null; }
  /** Le corps tient sa place pour un geste, mais le regard reste au joueur : les yeux suivent l'ouvrage, sauf quand il les tourne lui-même. */
  poste(p, v, d = .4, o = {}) { const f = this.fixe; if (f?.libre && hypot(f.p[0] - p[0], f.p[1] - p[1], f.p[2] - p[2]) < .02) { f.v = v; return; } this.fige(p, v, d, { libre: 1, main: 0, vu: f?.vu || 0, de: f?.libre ? f.de : [this.x, this.z], ...o }); }
  /** Où regardent les yeux pendant un geste libre. */
  suitDesYeux(f, dt) {
    const p = f.p, dx = f.v[0] - p[0], dz = f.v[2] - p[2], a = atan2(-dx, -dz), q = clamp(atan2(f.v[1] - p[1], hypot(dx, dz) || .001), -1.25, 1.3); let da = ecart(this.a, a), dp = q - this.p; if (f.main > 0) { f.vu = 1; if (!this.pts.size) f.main -= dt; return; }
    // une fois que le joueur a regardé ailleurs, on ne ramène ses yeux que s'il ne voit plus ce qu'il fait
    if (f.vu) { const l = innerWidth < innerHeight ? .20 : .42; da = Math.sign(da) * max(0, abs(da) - l); dp = Math.sign(dp) * max(0, abs(dp) - .34); } const k = 1 - Math.exp(-dt * (f.vu ? 3.5 : 9 * clamp(f.t / f.d, .25, 1))); this.a = ecart(0, this.a + da * k); this.p += dp * k;
  }
  /** Penché vers l'ouvrage quand la prise est loin, puis redressé, sans à-coup. */
  penche(dt) { const p = this.pen, w = this.incline; for (let i = 0; i < 3; i++) p[i] = damp(p[i], this.fixe && w ? w[i] : 0, 7, dt); return p; }
  camFixe(dt, C) { const f = this.fixe; f.t += dt; let k = clamp(f.t / f.d); k = k * k * (3 - 2 * k); const m = (a, b) => [0, 1, 2].map(i => lerp(a[i], b[i], k)), p = m(f.p0, f.p), v = m(f.v0, f.v); const r = calme() ? 0 : .004, w = (this.sec = (this.sec || 0) + dt); const e = this.penche(dt); C.position.set(p[0] + sin(w * .9) * r + e[0], p[1] + sin(w * 1.3) * r + e[1], p[2] + e[2]);
    if (f.libre) { this.suitDesYeux(f, dt); const s = sin(this.a), c = cos(this.a), cp = cos(this.p), e = C.position; C.lookAt(e.x - s * cp, e.y + sin(this.p), e.z - c * cp); C.updateMatrixWorld(); if (!f.loin) { this.x = damp(this.x, p[0], 6, dt); this.z = damp(this.z, p[2], 6, dt); } this.mu = f.pas ? this.mu : damp(this.mu, 0, 8, dt); this.orbite(); return; }
    C.lookAt(v[0], v[1], v[2]); C.updateMatrixWorld(); const dx = v[0] - p[0], dz = v[2] - p[2]; this.a = atan2(-dx, -dz); this.p = atan2(v[1] - p[1], hypot(dx, dz) || .001); if (!f.loin) { this.x = damp(this.x, p[0], 6, dt); this.z = damp(this.z, p[2], 6, dt); } this.mu = damp(this.mu, 0, 8, dt); this.orbite(); }

  // ── Corps du joueur ────────────────────────────────────────────────────────
  /** Habille le joueur. L'âge vient avec les années. */
  habille() { const c = { colin: 0x9c7634, jehanne: 0x4c6656 }[this.J.S?.s?.qui]; return this.moi = { kind: 'court', vis: 1, peau: 1, barbe: -1, mask: (1 | 1 << PART.APRON) >>> 0, s: 1, look: [((c || 0x31486e) | 0x60 << 24) >>> 0, (0x4a3426 | 0x50 << 24) >>> 0, 0x5a4a3c], fade: 1, c0: 'joueur', c1: 'joueur', t0: 0, t1: 0, mix: 1, clip: 'joueur', x: 0, y: 0, z: 0, a: 0, ft: 1 }; }
  /** Calcule la pose (bras tendus vers ce qu'on tient) et l'envoie à la carte graphique. */
  corps(dt) {
    const moi = this.moi || this.habille(), C = this.M.P.camera, s = sin(this.a), c = cos(this.a), av = -.07 - .20 * clamp(-this.p * 1.15 - .12) - (this.auBord ? .44 : 0) /* penché au-dessus du vide : les jambes restent en arrière, sur le mur */; if (this.sansCorps) { this.incline = null; return null; } const E = C.position, assis = this.fixe && this.siege; if (assis) { /* assis : on voit ses genoux */ moi.x = E.x + s * this.siege.r; moi.z = E.z + c * this.siege.r; moi.y = this.siege.y; } else { moi.x = E.x - s * av; moi.z = E.z - c * av; moi.y = this.fixe ? E.y - OEIL : this.y; } moi.a = this.a + PI;
    const u = this.ph * .5 + .25, m = this.mu, L = legs(u, { S: 1.15 * m + .02, lift: .10 * m, back: .55 }), b = cos(u * TAU), pr = clamp(-this.p); const o = { p: [0, .915 - .02 * m + .012 * m * cos(2 * u * TAU), -.03], pr: [.02 * m, -.10 * b * m, 0], s: [.03 + .10 * pr + (this.auBord ? .80 : 0), .15 * b * m, 0], h: [0, 0, 0], hl: { sw: .06 - .36 * b * m, fx: .30 + .2 * m, ab: .10 }, hr: { sw: .06 + .36 * b * m, fx: .30 + .2 * m, ab: .10 }, fl: m > .03 ? L.fl : { p: [.115, .085, .03], t: .2 }, fr: m > .03 ? L.fr : { p: [-.125, .085, -.05], t: .25 } }; if (assis) { const A = CLIPS.assis[1](.5); for (const k of ['p', 'pr', 's', 'fl', 'fr']) o[k] = A[k]; o.s = [.10, 0, 0]; o.h = [.2, 0, 0]; }
    // repère du corps → mains voulues dans le monde
    const loc = w => { const dx = w[0] - moi.x, dz = w[2] - moi.z, cs = cos(moi.a), sn = sin(moi.a); return [cs * dx - sn * dz, w[1] - moi.y, sn * dx + cs * dz]; }, vec = d => { const cs = cos(moi.a), sn = sin(moi.a); return [cs * d[0] - sn * d[2], d[1], sn * d[0] + cs * d[2]]; };
    const dehors = d => { const cs = cos(moi.a), sn = sin(moi.a); return [cs * d[0] + sn * d[2], d[1], cs * d[2] - sn * d[0]]; }, pen = this.pen; let veut = [0, 0, 0];
    const mains = this.mains; moi.mask = (moi.mask & 0x3fffffff | (mains?.d?.ax && !mains.d.ouv ? POING.D : 0) | (mains?.g?.ax && !mains.g.ouv ? POING.G : 0)) >>> 0; if (mains) for (const [k, q, sg] of [['hl', mains.g, 1], ['hr', mains.d, -1]]) if (q) { const g = loc(q.g); o[k] = q.ax ? { g, ax: vec(q.ax), dn: q.dn ? vec(q.dn) : undefined, pole: [sg * .7, -.7, -.25] } : { w: g, pole: [sg * .7, -.7, -.25], wr: q.wr || [-.3, 0, 0] }; const e = epaule(o, sg, q.ep), P = q.ax ? poignet(g, o[k].ax, o[k].dn || [g[0] - e[0], g[1] - e[1], g[2] - e[2]], sg) : g, v = [P[0] - e[0], P[1] - e[1], P[2] - e[2]], H = o[k], tout = BRAS * .97 + TEND; let L = hypot(...v) || 1;
      // la main glisse le long du manche plutôt que de le lâcher
      if (q.gl && L > tout) { const A = H.ax, b = v[0] * A[0] + v[1] * A[1] + v[2] * A[2], c = b * b - L * L + tout * tout, u = clamp(c > 0 ? -b - sqrt(c) : -b, 0, q.gl); for (let i = 0; i < 3; i++) { v[i] += A[i] * u; H.g[i] += A[i] * u; } L = hypot(...v) || 1; }
      const t = min(TEND, L - BRAS * .97); H.S = t > 0 ? [e[0] + v[0] / L * t, e[1] + v[1] / L * t, e[2] + v[2] / L * t] : e;
      // trop loin pour le bras : c'est à la tête et au buste de se pencher. On compte depuis la place droite, pour ne pas se courir après.
      if (this.fixe && !assis) { const d = dehors(v), w = [d[0] + pen[0], d[1] + pen[1], d[2] + pen[2]], l = hypot(...w), z = min(PENCHE, l - BRAS * .97 - TEND); if (z > 0 && z > hypot(...veut)) veut = w.map(q => q / l * z); } }
    this.incline = veut;
    solve(o, this.buf, 0); const h = THREE.DataUtils.toHalfFloat; for (let i = 0; i < 180; i++) this.half[i] = h(clamp(this.buf[i], -60, 60)); this.tx.needsUpdate = true; tMoi.value = this.tx; return moi;
  }
}
