import * as THREE from 'three';
import { Chose, porter, prises, quat } from './objets.js';
import { mains } from './mouvement.js';
import { TOIT, plancher } from './pierres.js';
import { pierreMain } from '../world/pool.js';
import { ladderGeo } from '../world/works.js';
import { G } from '../gfx/pipeline.js';
import { FRAG_LIT } from '../gfx/glsl.js';
import { clamp, lerp, rng } from '../core/util.js';
const { PI, sin, cos, abs, min, max, hypot, ceil, round, atan2, sign } = Math;

// Le trajet d'une pierre, du tréteau au mur : brute, puis droite, posée par terre, reprise à deux mains, portée à pied, et mise à sa place.
// Ici, la pierre qu'on porte (sa vraie forme), la marque de sa place, et les planches où l'on marche là-haut.

const v0 = new THREE.Vector3(), q0 = new THREE.Quaternion(), UN = new THREE.Vector3(1, 1, 1);

// ── La pierre ────────────────────────────────────────────────────────────────
/** Sort une pierre brute du bloc : F, la pierre à venir (Carriere.porte) ; k : les coups de ciseau déjà donnés. Ce qui n'est pas taillé déborde de travers ; ce qui l'est est droit. */
const RESTE = [1, .34, -.32], TRONCONS = 9, COTES = 16;
export function ebauche(F, k) {
  const [X, Y, Z] = F.demi, r = rng(311 + F.s * 17), h = () => r() - .5, P = [], N = [], E = [], I = [], c = RESTE[k], fin = k ? round((c + 1) / 2 * TRONCONS) : TRONCONS, code = v => clamp(round(v * 16383.75), 0, 65535);
  // une face : trois coins, de quel côté elle regarde, ses distances aux arêtes, et l'ombre de ses creux
  const face = (A, B, C, vers, ar, om) => {
    const u = B.map((v, i) => v - A[i]), w = C.map((v, i) => v - A[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = hypot(...n); if (l < 1e-9) return; const s = n[0] * vers[0] + n[1] * vers[1] + n[2] * vers[2] < 0 ? -1 : 1, V = s > 0 ? [A, B, C] : [A, C, B], a = n.map(abs), d = a[0] > a[1] && a[0] > a[2] ? 0 : a[1] > a[2] ? 1 : 2, i1 = (d + 1) % 3, i2 = (d + 2) % 3;
    for (const p of V) { P.push(...p); for (let i = 0; i < 3; i++) N.push(round(n[i] / l * s * 127)); N.push(0); E.push(...(ar ? ar(p) : [1.6 + p[i1] * 1.5, 1.6 + p[i2] * 1.5, 3.9, 3.9]).map(code)); I.push(F.info[0], F.info[1], om ? clamp(round(om(p)), 40, 255) : F.info[2], F.info[3]); }
  };
  // la peau de carrière : des anneaux de travers, plus larges que la pierre ; de grandes bosses, et des éclats
  const S = [], b = Array.from({ length: 5 }, () => [h() * 2, r() * 2 * PI, .5 + r() * .8, h() * .13]), creux = p => 150 + 520 * (max(abs(p[1]) / Y, abs(p[2]) / Z) - 1.08);
  for (let i = 0; i <= TRONCONS; i++) { const t = i / TRONCONS * 2 - 1, e = 1 - .20 * abs(t) ** 7, L = []; for (let j = 0; j < COTES; j++) { const a = (j + .5 + h() * .55) / COTES * 2 * PI, u = cos(a), v = sin(a), q = (abs(u) ** 5 + abs(v) ** 5) ** (-1 / 5); let g = 1.12 + h() * .085; for (const [x, y, f, w] of b) g += w * cos((a - y) * 2 * f + t * 3) * (1 - .4 * abs(t - x)); g = max(1.03, g) * e; L.push([t * X * 1.05 + h() * (i % TRONCONS ? .055 : .07), v * q * (Y * g + .008), u * q * (Z * g + .008)]); } S.push(L); }
  for (let i = 0; i < fin; i++) for (let j = 0; j < COTES; j++) { const n = (j + 1) % COTES, A = S[i][j], B = S[i][n], C = S[i + 1][n], D = S[i + 1][j], v = [0, A[1] + C[1], A[2] + C[2]]; if (r() < .5) { face(A, B, C, v, null, creux); face(A, C, D, v, null, creux); } else { face(A, B, D, v, null, creux); face(B, C, D, v, null, creux); } }
  for (const [L, s] of [[S[0], -1], [S[fin], 1]]) { const m = [0, 1, 2].map(a => L.reduce((t, q) => t + q[a], 0) / COTES); m[0] += s * .018; for (let j = 0; j < COTES; j++) face(m, L[j], L[(j + 1) % COTES], [s, 0, 0], null, () => 190); }
  // ce que le ciseau a déjà mis droit
  if (k) { const a = S[fin][0][0] - .06, B = [[a, X], [-Y, Y], [-Z, Z]]; for (let d = 0; d < 3; d++) for (const s of [0, 1]) { const u = (d + 1) % 3, v = (d + 2) % 3, q = (i, j) => { const o = []; o[d] = B[d][s]; o[u] = B[u][i]; o[v] = B[v][j]; return o; }, n = [0, 0, 0], loin = (w, p, i) => abs(p[w] - B[w][i]) + (w === 0 && !i ? 1.5 : 0); n[d] = s ? 1 : -1; const ar = p => [loin(u, p, 0), loin(v, p, 0), loin(u, p, 1), loin(v, p, 1)]; face(q(0, 0), q(1, 0), q(1, 1), n, ar); face(q(0, 0), q(1, 1), q(0, 1), n, ar); } }
  const g = new THREE.BufferGeometry(), n = P.length / 3; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(N), 4, true)); g.setAttribute('aEdge', new THREE.BufferAttribute(new Uint16Array(E), 4, true)); g.setAttribute('aInfo', new THREE.BufferAttribute(new Uint8Array(I), 4)); g.setIndex(Array.from({ length: n }, (_, i) => i)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
/** Comment on la tient : par les deux bouts, contre le ventre, assez bas pour voir où l'on marche. */
function tenue([x, y, z]) { const g = s => ({ g: [x * s, -y * .30, z * .25], ax: [0, 0, 1], dn: [-s, .1, 0] }); return { ouv: 1, lourd: 1, p: [0, -.37 - y, max(.54, .40 + z)], r: [.06, 0, 0], d: g(1), g: g(-1) }; }
/** Une pierre qu'on manie. k : les coups de ciseau reçus ; au troisième, c'est elle. */
export class Pierre extends Chose {
  constructor(M, F, k = 3) { super(M, k < 3 ? ebauche(F, k) : F.g, pierreMain(F.graine)); this.F = F; this.s = F.s; this.demi = F.demi; this.coups = k; this.tenue = tenue(F.demi); this.couchee = F.demi[1] > 3 * max(F.demi[0], F.demi[2]); /* une colonnette ne tient pas debout toute seule : on la couche */ }
  /** Sa moitié de hauteur, là où elle repose. */
  get bas() { const b = this.m.geometry.boundingBox.min; return -(this.couchee ? b.x : b.y); }
  get pied() { return -this.m.geometry.boundingBox.min.y; }
  get haute() { return this.demi[this.couchee ? 0 : 1] * 2; }
  pose(x, y, z, a = 0, rx = 0, rz = 0) { return super.pose(x, y, z, a, rx, rz + (this.couchee ? PI / 2 : 0)); }
  /** Comment elle est tournée, là où elle repose. */
  get cap() { return quat(0, this.a, 0).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), this.couchee ? PI / 2 : 0)); }
  ote() { super.ote(); this.m.geometry.dispose(); }
}
/** Du sol aux bras, ou d'une place à une autre : (A, qA, eA) vers (B, qB, eB), k de 0 à 1 ; h : de combien elle passe au-dessus. */
export function mene(o, A, qA, eA, B, qB, eB, k, h = 0) { const e = lerp(eA, eB, k); o.oriente(lerp(A[0], B[0], k), lerp(A[1], B[1], k) + h * sin(k * PI), lerp(A[2], B[2], k), q0.slerpQuaternions(qA, qB, k), v0.set(e, e, e).clone()); return o; }
/** Où la pierre se tient quand on la porte : sa place et son cap, à l'instant. */
export function enBras(m, o, dt = 0) { o.k = 1; porter(m, o, dt); const e = o.m.matrixWorld, p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); e.decompose(p, q, s); return { p: p.toArray(), q }; }
/** On se baisse, on la prend, on se relève. */
export async function souleve(R, o) {
  const m = R.Ma, A = [o.x, o.y, o.z], qA = o.cap; let k = 0; R.J.son('prend'); R.mainsScene = mains(dt => { const H = enBras(m, o, dt); mene(o, A, qA, 1, H.p, H.q, 1, k, .05); return prises(o); });
  try { await R.anime(.36, v => { k = v; }); } finally { R.mainsScene = null; } R.tenu = o; m.porte = o.tenue; o.k = 1;
}

// ── Sa place ─────────────────────────────────────────────────────────────────
let mMarque = null;
/** La place d'une pierre, marquée dans le mur : sa forme, en clair, qu'on voit de loin. */
const marqueM = () => mMarque ||= new THREE.RawShaderMaterial({
  name: 'marque', glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, side: THREE.FrontSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, uniforms: { ...G },
  vertexShader: 'precision highp float;uniform mat4 modelMatrix,viewMatrix,projectionMatrix;in vec3 position;in vec4 normal,aEdge;out vec3 vP,vN;out vec4 vE;void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vN=mat3(modelMatrix)*normal.xyz;vE=aEdge*4.;gl_Position=projectionMatrix*viewMatrix*w;}',
  fragmentShader: FRAG_LIT + /* glsl */`in vec3 vP,vN;in vec4 vE;void main(){vec3 v=cameraPosition-vP;float l=length(v);vec3 n=normalize(vN);float e=min(min(vE.x,vE.y),min(vE.z,vE.w)),w=max(.014,l*.0035),b=1.-smoothstep(w*.55,w,e);
vec3 c=ambientAt(vP,n).rgb*1.25+uSunCol*sunFast(vP)*(.22+.30*max(dot(n,uSunDir),0.));float a=mix(.30+.06*sin(uTime*2.6),.92,b);oCol=vec4(c*vec3(1.,.95,.82)*a,a);}`,
});
export class Marque {
  constructor(M, C, s) { this.M = M; const F = C.forme(s), m = this.m = new THREE.Mesh(F.g, marqueM()), o = C.U[s]; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.matrixWorld.compose(v0.set(...o.c), quat(0, F.a, 0), UN); m.ws = F.g.boundingSphere.clone().applyMatrix4(m.matrixWorld); m.renderOrder = 55; M.P.add(m); }
  montre(b) { this.m.visible = b; return this; }
  ote() { this.M.P.remove(this.m); this.m.geometry.dispose(); this.mort = true; }
}

// ── Les planches ─────────────────────────────────────────────────────────────
/** Le tour de l'échafaudage, travée par travée, du midi au couchant en passant par le levant. */
const TOUR = [4, 3, 2, 1, 0, 5], PLUS = .07, BORD = 1.2;
/** Un point d'une travée : u le long du mur, r en s'en éloignant. */
export const en = (q, u, r, y) => [q.x + cos(q.a) * u + sin(q.a) * r, y, q.z - sin(q.a) * u + cos(q.a) * r];
const seg = (x, z, A, B) => { const dx = B[0] - A[0], dz = B[1] - A[1], k = clamp(((x - A[0]) * dx + (z - A[1]) * dz) / (dx * dx + dz * dz || 1)); return hypot(x - A[0] - dx * k, z - A[1] - dz * k); };
/** Les planchers de la chapelle : où l'on marche, à l'étage k, et le chemin d'un point à un autre. */
export class Planches {
  constructor(R, Q, C) {
    this.R = R; this.Q = Q; this.C = C; this.k = 0; this.L = []; const n = TOUR.length, xz = (q, u, r) => { const p = en(q, u, r, 0); return [p[0], p[2]]; };
    // d'une travée à l'autre : tout droit devant un contrefort, et par un coin autour du bout du mur
    this.liens = TOUR.map((b, i) => { const q = Q[b], s = Q[TOUR[(i + 1) % n]], A = xz(q, q.L / 2 - .10, .62), B = xz(s, -s.L / 2 + .10, .62), west = b === 5 || TOUR[(i + 1) % n] === 5; if (!west) return [A, B]; const z = sign((b === 5 ? B : A)[1]); return [A, [42.08, z * 4.66], B]; });
    this.fil = TOUR.flatMap((b, i) => { const q = Q[b]; return [xz(q, -q.L / 2 + .3, .60), xz(q, q.L / 2 - .3, .60), ...this.liens[i].slice(1, -1)]; }); const W = this.fil, S = this.cum = [0]; for (let i = 0; i < W.length; i++) S.push(S[i] + hypot(W[(i + 1) % W.length][0] - W[i][0], W[(i + 1) % W.length][1] - W[i][1]));
    this.pied = [42.08 - .38, 4.66 + .30]; this.dir = [-.80, .60];
  }
  /** Le dessus du plancher de l'étage k. */
  haut(k = this.k) { return plancher(k) + PLUS; }
  /** Sur les planches ? j : d'un pas, on enjambe le jour qui les sépare du mur. */
  tour(x, z, j = 0, m = 0) { for (const b of TOUR) { const q = this.Q[b], dx = x - q.x, dz = z - q.z, c = cos(q.a), s = sin(q.a), u = c * dx - s * dz, r = s * dx + c * dz; if (abs(u) < q.L / 2 + .05 + m && r > .02 - m - (b === 5 ? 0 : j) && r < BORD + m) return true; } for (const L of this.liens) { for (let i = 1; i < L.length; i++) if (seg(x, z, L[i - 1], L[i]) < .40 + m) return true; for (const p of [L[0], L[L.length - 1]]) if (hypot(x - p[0], z - p[1]) < .66 + m) return true; /* on coupe un peu le coin */ } return false; }
  /** L'étage k est monté : ses passerelles entre les travées, et l'échelle. */
  dresse(k) {
    if (k === this.k && this.L.length) return; const R = this.R; for (const o of this.L) R.jette(o); this.L = []; this.k = k; if (!k) return; const y = this.haut(k) - .05;
    for (const l of this.liens) for (let i = 1; i < l.length; i++) { const [A, B] = [l[i - 1], l[i]], d = hypot(B[0] - A[0], B[1] - A[1]), a = atan2(-(B[1] - A[1]), B[0] - A[0]), n = max(1, ceil((d + .1) / 1.24)), e = (d + .16) / n; for (let j = 0; j < n; j++) { const u = (j + .5) / n; this.L.push(R.chose('claie').oriente(lerp(A[0], B[0], u), y + .008 * (i + j), lerp(A[1], B[1], u), quat(0, a, 0), new THREE.Vector3(max(.55, e / 1.20), 1, 1.02))); } }
    const h = this.haut(k) - this.sol(...this.bas(k)) , l = h + 1.0, o = R.suit(new Chose(R.M, ladderGeo(l / cos(.22), .46).geo)), [x, z] = this.bas(k); o.oriente(x, this.sol(x, z) - .04, z, quat(.22, atan2(-this.dir[0], -this.dir[1]), 0)); this.L.push(o);
  }
  sol(x, z) { return this.R.M.C.ground(x, z); }
  /** Le pied de l'échelle, et là où l'on arrive. */
  bas(k = this.k) { const d = .224 * (plancher(k) - plancher(0) + PLUS); return [this.pied[0] + this.dir[0] * d, this.pied[1] + this.dir[1] * d]; }
  get arrivee() { return [42.35, 4.55]; }
  /** Le tour du mur, d'un point du plancher à un autre, par le plus court. */
  chemin(x, z, X, Z) {
    const W = this.fil, n = W.length, S = this.cum, T = S[n], pr = (x, z) => { let b = 0, bs = 1e9; for (let i = 0; i < n; i++) { const A = W[i], B = W[(i + 1) % n], dx = B[0] - A[0], dz = B[1] - A[1], k = clamp(((x - A[0]) * dx + (z - A[1]) * dz) / (dx * dx + dz * dz)), d = hypot(x - A[0] - dx * k, z - A[1] - dz * k); if (d < bs) { bs = d; b = S[i] + k * (S[i + 1] - S[i]); } } return b; };
    const a = pr(x, z), b = pr(X, Z); let d = (b - a + T) % T, s = 1; if (d > T / 2) { d = T - d; s = -1; } const L = []; for (let i = 0; i < n; i++) { const u = ((S[i] - a) * s + 2 * T) % T; if (u > .05 && u < d - .05) L.push([u, W[i]]); } L.sort((p, q) => p[0] - q[0]); return [...L.map(p => p[1]), [X, Z]];
  }
  // ── Sur la tête des murs, la voûte et le toit ─────────────────────────────
  /** Le relief de ce qui est déjà bâti là-haut : le dessus des murs, le bois du cintre, les voûtains, les dalles. */
  releve(n) {
    const C = this.C; if (this.nr !== n) this.doux = null; if (this.relief && this.nr <= n) { for (; this.nr < n; this.nr++) this.couvre(C.suite[this.nr]); return; }
    this.relief = new Float32Array(NX * NZ).fill(-9); this.nr = 0; for (const f of C.F) if (f.w && f.genre === 'voute' && f.w.tenu > .5) this.trace(f.w.m.geometry, C.L[f.i].p, null); this.releve(n);
  }
  couvre(s) { const C = this.C, u = C.U[s]; if (u.hi[1] > 8) this.trace(C.L[u.i].part.geo, C.L[u.i].p, C.T[s]); }
  trace(geo, p, T) {
    const H = this.relief, A = geo.attributes.position.array, I = geo.index.array, co = cos(p.ang), si = sin(p.ang), w = v => [co * A[v * 3] + si * A[v * 3 + 2] + p.x, A[v * 3 + 1] + p.y, co * A[v * 3 + 2] - si * A[v * 3] + p.z], n = T ? T.length : I.length / 3;
    for (let t = 0; t < n; t++) { const o = T ? T[t] : t * 3, a = w(I[o]), b = w(I[o + 1]), c = w(I[o + 2]); if (max(a[1], b[1], c[1]) < 6) continue; const D = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (abs(D) < 1e-9) continue; const i1 = min(NX - 1, (max(a[0], b[0], c[0]) - X0) / PAS), j0 = max(0, ceil((min(a[2], b[2], c[2]) - Z0) / PAS)), j1 = min(NZ - 1, (max(a[2], b[2], c[2]) - Z0) / PAS);
      for (let i = max(0, ceil((min(a[0], b[0], c[0]) - X0) / PAS)); i <= i1; i++) for (let j = j0; j <= j1; j++) { const x = X0 + i * PAS, z = Z0 + j * PAS, u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / D, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / D; if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue; const y = u * a[1] + v * b[1] + (1 - u - v) * c[1]; if (y > H[j * NX + i]) H[j * NX + i] = y; } }
  }
  /** Ce que sentent les pieds : le même relief, adouci. D'un voûtain à l'autre il y a des marches d'une demi-coudée où l'on resterait pris. */
  adoucit() {
    const H = this.relief, D = this.doux = new Float32Array(H); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const h = H[j * NX + i]; if (h < 8 || h > 10.6) continue; let s = 0, n = 0; for (let b = max(0, j - 2); b <= min(NZ - 1, j + 2); b++) for (let a = max(0, i - 2); a <= min(NX - 1, i + 2); a++) { const v = H[b * NX + a]; if (v > 8 && v < 10.6) { s += v; n++; } } D[j * NX + i] = s / n; } return D;
  }
  dessus(x, z, H = this.relief) { const i = clamp((x - X0) / PAS, 0, NX - 1.001), j = clamp((z - Z0) / PAS, 0, NZ - 1.001), a = i | 0, b = j | 0, u = i - a, v = j - b, q = [H[b * NX + a], H[b * NX + a + 1], H[(b + 1) * NX + a], H[(b + 1) * NX + a + 1]], m = max(...q); if (m < 0) return -9; const [p, r, s, t] = q.map(h => h < m - .5 ? m : h); return lerp(lerp(p, r, u), lerp(s, t, u), v); }
  /** La planche qui mène de la tête du mur au sommet de la voûte, du côté c (1 : le midi, -1 : le nord, 0 : aucune). */
  passe(c, fin = .95) { this.pl = c ? { c, z1: fin } : null; for (const o of this.P || []) this.R.jette(o); this.P = []; if (!c) return; const a = 2.78, n = 2, e = (a - fin) / n, t = atan2(this.rampe(fin) - this.rampe(a), a - fin); for (let i = 0; i < n; i++) { const z = a - (i + .5) * e; this.P.push(this.R.chose('claie').oriente(RAMPE, this.rampe(z) - .04, c * z, new THREE.Quaternion().setFromEuler(new THREE.Euler(c * t, 0, 0)).multiply(quat(0, PI / 2, 0)), new THREE.Vector3((e + .1) / 1.24, 1, 1.05))); } }
  rampe(z) { return lerp(8.56, 9.20, clamp((2.70 - z) / 1.75)); }
  /** Le sol de là-haut, tel que marche.js le connaît (Ma.niv). large : on sort de l'échafaudage, sur les murs et la voûte. */
  niveau(large = false) {
    const y = this.haut(); if (!large) return { y, bois: 1, etage: this.k, sol: (x, z, m = 0) => this.tour(x, z, 0, m) }; const surPl = (x, z, m = 0) => this.pl && abs(x - RAMPE) < .36 + m && z * this.pl.c > this.pl.z1 - .02 && z * this.pl.c < 2.85;
    return { y, bois: 1, seul: 1, large: 1, etage: this.k, sol: (x, z, m = 0) => { if (this.tour(x, z, 0, m) || surPl(x, z, m)) return true; if (this.tour(x, z, .55)) return this.dessus(x, z) < 9; if (x < 43.98) return false; const h = this.dessus(x, z); return h > 8.3 && h < 10.6; }, h: (x, z) => surPl(x, z, .09) ? this.rampe(z * this.pl.c) : this.tour(x, z, 0, .09) ? max(y, min(this.dessus(x, z, this.doux || this.adoucit()), y + .1)) : max(this.dessus(x, z, this.doux || this.adoucit()), this.tour(x, z, .55) ? 8.47 : -9) };
  }
  ote() { for (const o of [...this.L, ...this.P || []]) if (!o.mort) this.R.jette(o); this.L = []; this.P = []; }
}
/** Un échafaudage tout droit, devant un seul pan de mur (pans.js). q : son bout d'échafaudage ; sol(k) : la hauteur de l'étage k ; up : où est la potence ; acces : là où commencent les échelles, quand c'est trop haut pour une seule. */
export class Passerelle {
  constructor(R, { q, sol }, { up = 0, acces = null }) { this.R = R; this.q = q; this.niv = sol; this.s = up < 0 ? 1 : -1; this.acces = acces; this.k = 0; this.L = []; this.ue = this.s * (q.L / 2 - .42); this.dir = [sin(q.a), cos(q.a)]; }
  haut(k = this.k) { return this.niv(k) + PLUS; }
  tour(x, z, j = 0, m = 0) { const q = this.q, dx = x - q.x, dz = z - q.z, c = cos(q.a), s = sin(q.a), u = c * dx - s * dz, r = s * dx + c * dz; return abs(u) < q.L / 2 + .05 + m && r > .02 - m - j && r < BORD + m; }
  sol(x, z) { return this.R.M.C.ground(x, z); }
  /** L'échelle : sa hauteur, son pied, et là où l'on arrive. */
  get monte() { return this.acces ? this.acces[2] : this.haut() - this.sol(...this.tete) + 1; }
  get tete() { const p = en(this.q, this.acces ? this.acces[0] : this.ue, this.acces ? this.acces[1] : BORD + .05, 0); return [p[0], p[2]]; }
  bas() { const [x, z] = this.tete, d = .224 * (this.acces ? this.monte : this.haut() - this.sol(x, z)); return [x + this.dir[0] * d, z + this.dir[1] * d]; }
  get arrivee() { const p = en(this.q, this.ue, .72, 0); return [p[0], p[2]]; }
  chemin(x, z, X, Z) { return [[X, Z]]; }
  dresse(k) {
    if (k === this.k && this.L.length) return; const R = this.R; this.ote(); this.k = k; if (!k) return; const t = atan2(-this.dir[0], -this.dir[1]), met = (x, y, z, l) => this.L.push(R.suit(new Chose(R.M, ladderGeo(l / cos(.22), .46).geo)).oriente(x, y, z, quat(.22, t, 0)));
    const [x, z] = this.bas(); met(x, this.sol(x, z) - .04, z, this.monte); if (!this.acces) return; const p = en(this.q, this.ue, BORD + .05 + .224 * 2.6, this.haut() - 2.6); met(...p, 3.6); /* la dernière, celle par où l'on arrive */
  }
  niveau() { const y = this.haut(); return { y, bois: 1, etage: this.k, sol: (x, z, m = 0) => this.tour(x, z, 0, m) }; }
  ote() { for (const o of this.L) if (!o.mort) this.R.jette(o); this.L = []; }
}
const X0 = 42.4, Z0 = -4.65, PAS = .15, NX = 37, NZ = 63, RAMPE = 44.32;
