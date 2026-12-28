import * as THREE from 'three';
import { litMaterial } from '../gfx/pipeline.js';
import { T as TX } from '../gfx/materials.js';
import { Mason, frame } from '../arch/builder.js';
import { beam } from '../arch/roof.js';
import { clamp, lerp, rng } from '../core/util.js';
import { WM, pole } from './works.js';
import { VFREE } from './pool.js';
import { MIETTES, boule } from './terre.js';
const { PI, sin, cos, hypot, atan, max, min, abs, sqrt, exp } = Math;

// La brouette : deux brancards qui portent une caisse de planches évasée, et une roue à rayons entre leurs bouts.
// x va des poignées (−1,34) à la roue (+0,93) ; y = 0 au sol, posée sur ses pieds.
export const ROUE = { x: .93, y: .275, r: .272 };
const PENTE = atan((.59 - ROUE.y) / (ROUE.x + .98)), CP = cos(PENTE), SP = sin(PENTE), Y0 = .59 - .98 * (.59 - ROUE.y) / (ROUE.x + .98);
/** Le brancard : hauteur et écart de son axe en x. */
const by = x => .59 - (x + .98) * (.59 - ROUE.y) / (ROUE.x + .98), bz = x => .295 - .0995 * (x + .98);
/** La caisse : son fond suit les brancards. u le long du fond, h au-dessus de lui ; les quatre côtés s'évasent. */
const CAISSE = { a: -.50, b: .52, h: .245, arr: .24, av: .30, flanc: .40 }, SOL = .058;
const Q = (u, h) => [u * CP + (h + SOL) * SP, Y0 - u * SP + (h + SOL) * CP], demi = (u, h) => lerp(.250, .178, (u - CAISSE.a) / (CAISSE.b - CAISSE.a)) + h * CAISSE.flanc;
const P = (u, h, z) => { const q = Q(u, h); return [q[0], q[1], z]; };

/** Une planche : quatre coins (p0→p1 suit le fil du bois), et son épaisseur vers n. */
function planche(b, p0, p1, p2, p3, n, e, ton = 0, seche = 1) {
  const fin = b.fin; b.stone(1, WM.OAK); b.tint = ton; const D = (a, c) => hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]), dehors = p => [p[0] + n[0] * e, p[1] + n[1] * e, p[2] + n[2] * e], A = [p0, p1, p2, p3], B = A.map(dehors);
  const face = (C, N) => { const l = D(C[0], C[1]), w = D(C[1], C[2]), E = [[0, 0], [l, 0], [l, w], [0, w]], I = C.map((p, k) => b.v(p[0], p[1], p[2], N[0], N[1], N[2], E[k][0], E[k][1], l - E[k][0], w - E[k][1])); b.quadI(I[0], I[1], I[2], I[3], 0); };
  const m = n.map(x => -x), cote = (i, j) => { const u = [0, 1, 2].map(k => A[j][k] - A[i][k]), N = [u[1] * n[2] - u[2] * n[1], u[2] * n[0] - u[0] * n[2], u[0] * n[1] - u[1] * n[0]], c = [0, 1, 2].map(k => (p0[k] + p1[k] + p2[k] + p3[k]) / 4), s = [0, 1, 2].reduce((q, k) => q + N[k] * (A[i][k] - c[k]), 0) < 0 ? -1 : 1, l = hypot(...N) || 1; face([A[i], A[j], B[j], B[i]], N.map(x => x * s / l)); };
  face(A, m); face(B, n); cote(0, 1); cote(2, 3); b.tint = seche ? 3 : ton; cote(1, 2); cote(3, 0); b.tint = 0; b.fin = fin;
}
/** Une pièce ronde ou carrée qui change de section en route. L : [x, y, z, demi-largeur, demi-hauteur, rondeur 0..1]. */
function fuseau(b, L, n = 12) {
  b.stone(1, WM.OAK); const R = L.map(([x, y, z, w, h, k], i) => { let s = 0, l = 0; for (let j = 1; j <= i; j++) s += hypot(L[j][0] - L[j - 1][0], L[j][1] - L[j - 1][1], L[j][2] - L[j - 1][2]); const r = [], a = L[max(0, i - 1)], c = L[min(L.length - 1, i + 1)], tx = c[0] - a[0], ty = c[1] - a[1], q = hypot(tx, ty) || 1; for (let j = 0; j <= n; j++) { const t = (j / n + .5 / n) * 2 * PI, u = cos(t), v = sin(t), m = lerp(1 / max(abs(u), abs(v)), 1, k), py = v * m * h, pz = u * m * w, ny = lerp(abs(v) >= abs(u) ? Math.sign(v) : 0, v, k), nz = lerp(abs(u) > abs(v) ? Math.sign(u) : 0, u, k); l = j / n * PI * (w + h); r.push(b.v(x - ty / q * py, y + tx / q * py, z + pz, -ty / q * ny, tx / q * ny, nz, s, l + .02, 1, 1)); } return r; });
  for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < n; j++) b.quadI(R[i][j], R[i][j + 1], R[i + 1][j + 1], R[i + 1][j], 0);
  for (const [i, s] of [[0, -1], [L.length - 1, 1]]) { const [x, y, z, w, h, k] = L[i], c = b.v(x, y, z, s, 0, 0, .1, .1, 1, 1); let p = -1; for (let j = 0; j <= n; j++) { const t = (j / n + .5 / n) * 2 * PI, u = cos(t), v = sin(t), m = lerp(1 / max(abs(u), abs(v)), 1, k), q = b.v(x, y + v * m * h, z + u * m * w, s, 0, 0, .1 + u * .02, .1 + v * .02, 1, 1); if (p >= 0) b.tri(c, p, q, 0); p = q; } }
}
/** Une tête de clou forgé, posée en p, tournée vers n. */
function clou(b, p, n, r = .0066) { const q = [0, 1, 2].map(k => p[k] - n[k] * .002), c = [0, 1, 2].map(k => p[k] + n[k] * .0034); pole(b, q, c, r, r * .55, 1, WM.IRON, 6, true); }

/** Brancards, pieds, caisse. fin : détail vu de près ; sans lui, une forme simple pour le chantier au loin. */
export function chassis(b, fin = 1) {
  const r = rng(41), j = s => (r() - .5) * s;
  for (const s of [-1, 1]) {
    if (fin) fuseau(b, [[-1.345, .650, s * .3045, .0155, .0155, 1], [-1.335, .648, s * .3045, .0195, .0195, 1], [-1.22, .628, s * .303, .0185, .0185, 1], [-1.12, .613, s * .3015, .0190, .0195, 1], [-1.02, by(-1.02) + .002, s * .298, .0205, .0225, .85], [-.90, by(-.90) + .001, s * bz(-.90), .0232, .0275, .45], [-.76, by(-.76) + .001, s * bz(-.76), .0252, .0312, .06], [-.30, by(-.30) + .003, s * bz(-.30), .0260, .0325, 0], [.45, by(.45), s * bz(.45), .0250, .0320, 0], [1.015, by(1.015), s * bz(1.015), .0235, .0300, 0]]);
    else beam(b, [-1.32, .645, s * .305], [1.0, by(1.0), s * bz(1.0)], .046, .060, 1);
    beam(b, [-.395, by(-.395) + .02, s * (bz(-.395) + .030)], [-.505, 0, s * .335], .040, .056, 1); // le pied, cloué contre le brancard
    beam(b, [-.475, .150, s * .300], [.09, by(.09) - .012, s * (bz(.09) + .002)], .026, .040, 1); // son écharpe
    if (fin) { for (const [u, h] of [[-.385, .008], [-.405, -.014]]) clou(b, [u, by(u) + h, s * (bz(u) + .0505)], [0, 0, s]); b.stone(1, WM.IRON); for (const x of [.875, .985]) beam(b, [x, by(x), s * (bz(x) - .0255)], [x, by(x), s * (bz(x) + .0255)], .018, .066, 1, WM.IRON); /* les frettes qui empêchent le bout de fendre */ }
  }
  beam(b, [-.462, .185, -.332], [-.462, .185, .332], .036, .046, 1); for (const x of [-.44, .40]) beam(b, [x, by(x) + .012, -bz(x) - .036], [x, by(x) + .012, bz(x) + .036], .050, .030, 1); // traverses
  // le fond : quatre planches en long, à peine disjointes
  for (let i = 0; i < 4; i++) { const g = .0016, a0 = lerp(-1, 1, i / 4), a1 = lerp(-1, 1, (i + 1) / 4), z = (u, a, d) => demi(u, 0) * a + d; planche(b, P(CAISSE.a - .012 + j(.01), 0, z(CAISSE.a, a0, g)), P(CAISSE.b + .010 + j(.01), 0, z(CAISSE.b, a0, g)), P(CAISSE.b + .010 + j(.01), 0, z(CAISSE.b, a1, -g)), P(CAISSE.a - .012 + j(.01), 0, z(CAISSE.a, a1, -g)), [-SP, -CP, 0], .024, i % 2 ? 0 : 1); }
  // les flancs : deux planches chacun, évasées, qui dépassent un peu devant et derrière
  const F = hypot(1, CAISSE.flanc), bord = [0, .117, CAISSE.h], bout = (h, av) => av ? CAISSE.b + h * CAISSE.av + .030 : CAISSE.a - h * CAISSE.arr - .030;
  for (const s of [-1, 1]) {
    const N = [-SP * CAISSE.flanc / F, -CP * CAISSE.flanc / F, s / F]; for (let i = 0; i < 2; i++) { const h0 = bord[i] + (i ? .0022 : -.022), h1 = bord[i + 1], c = i ? j(.012) : 0, u0 = bout(h0, 0), u1 = bout(h0, 1), v0 = bout(h1, 0), v1 = bout(h1, 1); planche(b, P(u0, h0, s * demi(u0, h0)), P(u1, h0, s * demi(u1, h0)), P(v1, h1 + c, s * demi(v1, h1)), P(v0, h1 - c, s * demi(v0, h1)), N, .021, i ? 0 : 1); }
    if (fin) for (const u of [-.315, .335]) { // les montants, cloués par-dessus
      const d = .021, o = (h, e) => { const q = P(u, h, s * demi(u, h)); return [q[0] + N[0] * e, q[1] + N[1] * e, q[2] + N[2] * e]; }, w = .023, A = o(-.075, d), B = o(CAISSE.h + .012, d), m = (p, k) => [p[0] + CP * k, p[1] - SP * k, p[2] - s * .0706 * k]; planche(b, m(A, -w), m(B, -w), m(B, w), m(A, w), N, .024, 0); for (const h of [.03, .088, .148, .212]) { const c = o(h + j(.006), d + .0242); clou(b, m(c, j(.018)), N); } }
  }
  // devant, un dossier plus haut ; derrière, une planche plus basse. Ils tiennent entre les flancs.
  for (const av of [1, 0]) {
    const k = av ? CAISSE.av : -CAISSE.arr, u0 = av ? CAISSE.b : CAISSE.a, L = hypot(1, k), N = av ? [(CP - SP * k) / L, (-SP - CP * k) / L, 0] : [(-CP + SP * k) / L, (SP + CP * k) / L, 0], H = av ? [0, .150, .305] : [0, .105, .215];
    for (let i = 0; i < 2; i++) { const h0 = H[i] + (i ? .002 : -.024), h1 = H[i + 1], u = h => u0 + h * k, z = h => demi(u(h), h) - .002; planche(b, P(u(h0), h0, -z(h0)), P(u(h0), h0, z(h0)), P(u(h1), h1 + j(.008), z(h1)), P(u(h1), h1 + j(.008), -z(h1)), N, .021, i ? 1 : 0); }
    if (fin) for (const s of [-1, 1]) { const z = s * (av ? .098 : .130), e = (h, d) => { const q = Q(u0 + h * k, h); return [q[0] + N[0] * d, q[1] + N[1] * d, z]; }, w = .021, A = e(-.075, .021), B = e(H[2] + .010, .021), m = (p, d) => [p[0], p[1], p[2] + d]; planche(b, m(A, -w), m(B, -w), m(B, w), m(A, w), N, .023, 0); for (const h of [.04, H[1] - .035, H[1] + .035, H[2] - .035]) clou(b, m(e(h, .0442), j(.016)), N); }
  }
}
/** La roue seule, son axe en (0, 0) : six rayons, six jantes, un moyeu, un bandage de fer. */
export function roue(b, n = 30, fin = 1) {
  const J = 6, R = ROUE.r - .007, r = R - .047, w = .024, q = b.fin; b.fin = 0; const anneau = (r0, r1, z, mat, ton, k0, k1, jeu = 0) => { // couronne à section carrée, d'une corde à l'autre
    b.stone(1, mat); b.tint = ton; const N = max(2, Math.round(n * (k1 - k0))), a = i => lerp(k0 * 2 * PI + jeu, k1 * 2 * PI - jeu, i / N), l = (k1 - k0) * 2 * PI * r1; for (let i = 0; i < N; i++) { const A = a(i), B = a(i + 1), c = [cos(A), sin(A)], d = [cos(B), sin(B)], s0 = i / N * l, s1 = (i + 1) / N * l, h = r1 - r0;
      for (const s of [-1, 1]) { const V = [[r0, c, s0, 0], [r0, d, s1, 0], [r1, d, s1, h], [r1, c, s0, h]].map(([m, t, e, f]) => b.v(t[0] * m, t[1] * m, s * z, 0, 0, s, e, f, l - e, h - f)); b.quadI(V[0], V[1], V[2], V[3], 0); }
      for (const [m, s] of [[r0, -1], [r1, 1]]) { const V = [[c, -z, s0, 0], [d, -z, s1, 0], [d, z, s1, 2 * z], [c, z, s0, 2 * z]].map(([t, y, e, f]) => b.v(t[0] * m, t[1] * m, y, t[0] * s, t[1] * s, 0, e, f, l - e, 2 * z - f)); b.quadI(V[0], V[1], V[2], V[3], 0); } }
    if (jeu) for (const [A, s] of [[a(0), -1], [a(N), 1]]) { const t = [cos(A), sin(A)], nx = -sin(A) * s, ny = cos(A) * s, h = r1 - r0, V = [[r0, -z, 0, 0], [r1, -z, h, 0], [r1, z, h, 2 * z], [r0, z, 0, 2 * z]].map(([m, y, e, f]) => b.v(t[0] * m, t[1] * m, y, nx, ny, 0, e, f, h - e, 2 * z - f)); b.quadI(V[0], V[1], V[2], V[3], 0); } };
  b.fin = fin; for (let i = 0; i < J; i++) anneau(r, R, w, WM.OAK, 0, i / J, (i + 1) / J, .004); b.tint = 0;
  for (let i = 0; i < J; i++) { const a = (i + .5) / J * 2 * PI, c = cos(a), s = sin(a), t = .019, e = .013, A = [c * .045, s * .045, 0], B = [c * (r + .010), s * (r + .010), 0], m = (p, u, z) => [p[0] - s * u, p[1] + c * u, z]; planche(b, m(A, -t, -e), m(B, -t * .8, -e), m(B, t * .8, -e), m(A, t, -e), [0, 0, 1], e * 2, 0); }
  b.fin = 0; pole(b, [0, 0, -.070], [0, 0, .070], .047, .047, 1, WM.OAK, 14, true); for (const s of [-1, 1]) pole(b, [0, 0, s * .050], [0, 0, s * .064], .0505, .0505, 1, WM.IRON, 14, true);
  b.fin = fin; anneau(R, ROUE.r, w + .002, WM.IRON, 0, 0, 1); pole(b, [0, 0, -.150], [0, 0, .150], .011, .011, 1, WM.IRON, 8, true); b.fin = q; b.tint = 0;
}
const M0 = new THREE.Matrix4(), M1 = new THREE.Matrix4();
/** Tourne la roue avec le chemin parcouru par la brouette, et la met à sa place. e : { m, t, x, z } gardé d'une fois sur l'autre. */
export function roule(roue, W, e) {
  const E = W.elements, x = E[0] * ROUE.x + E[4] * ROUE.y + E[12], z = E[2] * ROUE.x + E[6] * ROUE.y + E[14]; if (e.x != null) { const l = hypot(E[0], E[2]) || 1, d = ((x - e.x) * E[0] + (z - e.z) * E[2]) / l; if (abs(d) < .6) e.t = (e.t - d / ROUE.r) % (2 * PI); } e.x = x; e.z = z;
  roue.matrixWorld.multiplyMatrices(W, M1.makeTranslation(ROUE.x, ROUE.y, 0)).multiply(M0.makeRotationZ(e.t));
}

// ── La terre dans la caisse ──────────────────────────────────────────────────
// Elle touche les planches partout, monte avec elles, et bombe au milieu. Des mottes roulent dessus.
const NU = 40, NV = 24, NM = 84;
const FRAG_T = /* glsl */`in vec3 vP,vN,vL;in vec4 vE;flat in vec4 vI;in float vA;flat in float vF;uniform sampler2D tNoise;
${MIETTES}
void main(){vec3 Ng=normalize(vN),V=normalize(cameraPosition-vP);float ds=length(cameraPosition-vP),mot=step(.5,vF);vec2 p=vL.xz+vec2(vL.y*.35,vL.y*.6)*mot+vI.x*mot*5.,ux=dFdx(p),uy=dFdy(p);
 vec4 n=texture(tNoise,p*.9+.3),n2=texture(tNoise,p*3.1),ff=texture(tNoise,p*8.3);Ph g=photo(TERRE,p*.92+.2),f=photo(TERRE,vec2(p.x*.80-p.y*.60,p.x*.60+p.y*.80)*2.3);
 vec3 hum=vec3(.118,.083,.050),bru=vec3(.265,.180,.102);vec3 a=mix(hum*1.12,bru,clamp(.34+(n.z-.5)*1.5+(n2.x-.5)*.9+(vI.x-.5)*.5*mot,0.,1.));a*=1.10*teinte(g,.9)*teinte(f,.4)*(.90+.20*ff.x);
 vec3 N=bumpG(Ng,vP,ux,uy,g.n*1.15+f.n*.5+(ff.xz-.5)*.18,.95);float ao=vI.z/255.*mix(1.,.62+.62*g.h,.8);
 float pr=smoothstep(9.,2.5,ds)*(1.-mot);if(pr>.01){vec4 c1=miettes(p,14.,.52),c2=miettes(p+3.7,34.,.78);float k1=step(.001,c1.z)*pr,k2=step(.001,c2.z)*pr*(1.-k1*.5);N=normalize(N+vec3(c1.x,0.,c1.y)*k1*.70+vec3(c2.x,0.,c2.y)*k2*.55);
  a*=mix(1.,.80+.40*c1.w,k1*.8)*mix(1.,.82+.36*c2.w,k2*.7);float cr=1.-.26*pr*(1.-k1)*(1.-k2);a*=cr;ao*=mix(1.,cr,.6);}
 a=mix(a,a*.5,uSeason.y*.4);
 Surf q;q.P=vP;q.N=N;q.Ng=Ng;q.V=V;q.alb=a;q.rough=.96;q.f0=.03;q.metal=0.;q.ao=ao;q.trans=0.;q.emis=vec3(0.);vec4 c=shade(q);c.rgb=applyFog(c.rgb,vP);oCol=c;}`;
let mT = null; const matT = () => mT ||= litMaterial({ name: 'charge', vert: VFREE, frag: FRAG_T, uniforms: { tNoise: TX.noise }, side: THREE.DoubleSide });
// Ce que chaque pelletée a laissé : des bosses de toutes tailles, un peu carrées, l'une sur l'autre.
const BOSSES = (() => { const r = rng(52), L = []; for (let i = 0; i < 74; i++) { const q = r(), a = r() * PI; L.push([(r() * 2 - 1) * .52, (r() * 2 - 1) * .30, lerp(.026, .105, q * q), lerp(.006, .024, q) * (r() < .22 ? -.8 : 1), cos(a), sin(a), .55 + .6 * r()]); } return L; })();
const relief = (u, v) => { const x = u * .5, z = v * .28; let s = 0; for (const [X, Z, R, h, c, d, k] of BOSSES) { const p = ((x - X) * c + (z - Z) * d) / R, q = ((z - Z) * c - (x - X) * d) / (R * k), m = p * p * p * p + q * q * q * q; if (m < 5) s = h > 0 ? max(s, s * .55 + h * exp(-m)) : s + h * exp(-m); } return s - .010; };
/** Le dessus de la terre au-dessus du fond. e : 0 vide, 1 comble ; t : elle glisse vers la roue ; u, v : de −1 à 1. */
const dessus = (e, t, u, v, b) => { const c = e ** .8, d = .040 + .110 * c, U = u - .10, V = v + .07, m = 1 - (.92 * U * U + .74 * V * V) + .12 * u * u * v * v; return -.060 + .250 * c + d * m + b * (.45 + .55 * c) + t * (u * .13 - .05); };
const place = (e, t, u, v, k = 0) => { const h = max(-.015, dessus(e, t, u, v, k)), a = CAISSE.a - h * CAISSE.arr, b = CAISSE.b + h * CAISSE.av, x = lerp(a, b, u * .5 + .5), q = Q(x, h); return [q[0], q[1], (demi(x, h) + .003) * v, h]; };
let modele = null;
function gabarit() {
  if (modele) return modele; const M = new Mason(77), r = rng(19), C = []; M.f = frame(0, 0, 0); M.fin = 0; M.stone(1, WM.EARTH); M.ao = 255; for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { const u = i / NU * 2 - 1, v = j / NV * 2 - 1, k = max(abs(u) ** 6, abs(v) ** 6); M.ao = 255 * (1 - .50 * k); M.v(u, 0, v, 0, 1, 0, 1, 1, 1, 1); } M.ao = 255;
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i; M.quadI(a, a + 1, a + NU + 2, a + NU + 1, 0); }
  M.fin = 1; for (let i = 0; i < NM; i++) { const s = i < 7 ? .034 + .016 * r() : .007 + .022 * r() ** 2.4, u = (r() * 2 - 1) * (i < 7 ? .70 : .94), v = (r() * 2 - 1) * (i < 7 ? .62 : .92), n0 = M.nv; boule(M, 0, 0, 0, s * (1 + .5 * r()), s * (.62 + .25 * r()), s, i + 7, s > .03 ? 11 : s > .017 ? 8 : 6, s > .03 ? 7 : s > .017 ? 5 : 4, -2, .8); C.push({ a: n0, b: M.nv, u, v, s, h: relief(u, v), e: r() * .5 }); }
  const g = M.finish().geo; const L = new Float32Array((NU + 1) * (NV + 1)); for (let j = 0, k = 0; j <= NV; j++) for (let i = 0; i <= NU; i++, k++) L[k] = relief(i / NU * 2 - 1, j / NV * 2 - 1); return modele = { g, C, L, P0: g.attributes.position.array.slice() };
}
/** La terre d'une brouette. mise(e, t) refait son dessus. */
export class Charge {
  constructor(e = 1) { const m = gabarit(), g = this.geo = new THREE.BufferGeometry(); for (const k in m.g.attributes) { const a = m.g.attributes[k]; g.setAttribute(k, k === 'position' || k === 'normal' ? new THREE.BufferAttribute(a.array.slice(), a.itemSize, a.normalized) : a); } g.setIndex(m.g.index); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(.05, .55, 0), .8); this.mat = matT(); this.e = -1; this.mise(e); }
  mise(e, t = 0) {
    e = clamp(e); if (abs(e - this.e) < .0005 && t === this.t) return this; this.e = e; this.t = t; const m = gabarit(), p = this.geo.attributes.position, n = this.geo.attributes.normal, A = p.array, N = n.array, W = NU + 1;
    for (let j = 0, k = 0; j <= NV; j++) for (let i = 0; i <= NU; i++, k++) { const q = place(e, t, i / NU * 2 - 1, j / NV * 2 - 1, m.L[k]); A[k * 3] = q[0]; A[k * 3 + 1] = q[1]; A[k * 3 + 2] = q[2]; }
    for (let j = 0, k = 0; j <= NV; j++) for (let i = 0; i <= NU; i++, k++) { const a = (j * W + max(0, i - 1)) * 3, b = (j * W + min(NU, i + 1)) * 3, c = (max(0, j - 1) * W + i) * 3, d = (min(NV, j + 1) * W + i) * 3, ux = A[b] - A[a], uy = A[b + 1] - A[a + 1], uz = A[b + 2] - A[a + 2], vx = A[d] - A[c], vy = A[d + 1] - A[c + 1], vz = A[d + 2] - A[c + 2], x = uz * vy - uy * vz, y = ux * vz - uz * vx, z = uy * vx - ux * vy, l = 127 / (sqrt(x * x + y * y + z * z) || 1); N[k * 4] = x * l; N[k * 4 + 1] = y * l; N[k * 4 + 2] = z * l; }
    for (const c of m.C) { const q = place(e, t, c.u, c.v, c.h), on = q[3] > .012 && e > c.e * .5, k = on ? 1 : 0; for (let i = c.a; i < c.b; i++) { A[i * 3] = q[0] + m.P0[i * 3] * k; A[i * 3 + 1] = q[1] + c.s * .18 * k + m.P0[i * 3 + 1] * k - (1 - k) * .05; A[i * 3 + 2] = q[2] + m.P0[i * 3 + 2] * k; } }
    p.needsUpdate = true; n.needsUpdate = true; return this;
  }
  /** Rend sa mémoire à la carte graphique (les attributs partagés restent). */
  ote() { this.geo.dispose(); }
}
/** Hauteur du dessus de la terre, au milieu, dans le repère de la brouette. */
export const hautCharge = e => place(e, 0, 0, 0)[1];
