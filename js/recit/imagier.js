import * as THREE from 'three';
import { litMaterial } from '../gfx/pipeline.js';
import { T as TX, S as SM } from '../gfx/materials.js';
import { Chose, prises } from './objets.js';
import { Pool, freeStone } from '../world/pool.js';
import { Mason, frame, MAT } from '../arch/builder.js';
import { figure } from '../arch/statuaire.js';
import { GENS } from './acteurs.js';
import { PART } from '../world/people.js';
import { clamp, lerp, rng } from '../core/util.js';
const { PI, sin, cos, atan2, asin, acos, hypot, max, min, abs, exp } = Math;

// L'imagier. Une tête de pierre qui sort de son bloc : la surface est une distance au centre, prise sur le vrai visage de la
// personne choisie. Le ciseau la fait descendre par plans, jusqu'à la peau. On ôte, on ne remet pas.
export const BLOC = { X: .113, y0: 1.424, y1: 1.846, ys: 1.802, av: .085, ar: -.205, fond: -.030 };
const C = [0, 1.592, -.004], DEV = 5e-6, ECH = 1 / 12000, NC = 104, NM = 86, NB = 18;
const COULEURS = { peau: [[.80, .56, .42], [.70, .45, .32], [.72, .50, .38], [.84, .62, .50], [.76, .52, .39], [.74, .50, .38]] };

/** Triangles de la tête d'une personne, visage et coiffure, dans son repère (mètres, visage vers +z). */
function moule(gens, id) {
  const d = GENS[id], l = gens[d.kind][0], V = gens.visages, n = V.n, fem = d.vis > 7, B = V.B, D = V.D, P = l.P, A = l.A, K = l.C, I = l.I, mask = d.mask, coiffe = !!(mask & (1 << PART.STRAWHAT | 1 << PART.CAP));
  const vu = new Map(), pt = i => { let q = vu.get(i); if (q) return q; let x = P[i * 3] * ECH, y = P[i * 3 + 1] * ECH, z = P[i * 3 + 2] * ECH; const bit = A[i * 4 + 1], c = K[i];
    if (c) { const k = (c & 0x7fff) - 1, f = (fem ? n : 0) + k; if (bit === PART.BEARD || bit === PART.HAIR && coiffe) { const g = bit === PART.BEARD ? (d.barbe ?? 1) : lerp(1, .12, clamp((y - 1.655) / .025)), b = [B[f * 3] * ECH, B[f * 3 + 1] * ECH, B[f * 3 + 2] * ECH]; x = b[0] + (x - b[0]) * g; y = b[1] + (y - b[1]) * g; z = b[2] + (z - b[2]) * g; } const e = [[d.vis, 1.32], [13, .10], [14, .10]]; for (const [r, w] of e) { const o = (r * n + k) * 3; x += D[o] * DEV * w; y += D[o + 1] * DEV * w; z += D[o + 2] * DEV * w; } }
    q = [x, y, z, A[i * 4], bit]; vu.set(i, q); return q; };
  const T = []; for (let t = 0; t < I.length; t += 3) { const b = A[I[t] * 4 + 1]; if (!((mask >>> b) & 1) || b >= 12 && b < 28 || b === PART.TRESSE || b === PART.APRON || b === PART.CAPE || b === 0 && A[I[t] * 4] === 1) continue; const a = pt(I[t]), c = pt(I[t + 1]), e = pt(I[t + 2]); if (max(a[1], c[1], e[1]) < (b === PART.VEIL || b === PART.GUIMPE ? 1.488 : BLOC.y0 - .02) || max(abs(a[0]), abs(c[0]), abs(e[0])) > .24) continue; T.push([a, c, e]); }
  return T;
}
/** Où sort un rayon parti du centre : le bord du bloc. */
const bord = (dx, dy, dz) => min(abs(dx) > 1e-6 ? BLOC.X / abs(dx) : 9, dz > 1e-6 ? (BLOC.av - C[2]) / dz : dz < -1e-6 ? (BLOC.ar - C[2]) / dz : 9, dy > 1e-6 ? (BLOC.y1 - C[1]) / dy : dy < -1e-6 ? (BLOC.y0 - C[1]) / dy : 9);
/** Colonnes (azimuts) et rangées : serrées sur le visage, calées sur les arêtes du bloc. */
const AZ = (() => { const L = [], g = acos(0) + atan2(-(BLOC.fond - C[2]), BLOC.X), k = PI / 180; for (let i = 0; i <= NC; i++) { const u = i / NC * 2 - 1; L.push(g * (u * .60 + .40 * u * abs(u))); } const c = atan2(BLOC.X, BLOC.av - C[2]); for (const s of [-1, 1]) { let j = 0; L.forEach((a, i) => { if (abs(a - s * c) < abs(L[j] - s * c)) j = i; }); L[j] = s * c; } const b = atan2(BLOC.X, BLOC.ar - C[2]), e = .35 * k; return [-PI, -b, -(g + b) / 2, -g - e, ...L, g + e, (g + b) / 2, b, PI]; })();
const NA = AZ.length, NR = NB + NM + 5;
const elev = (a, y) => { const s = abs(sin(a)), c = cos(a), h = min(s > 1e-6 ? BLOC.X / s : 9, c > 1e-6 ? (BLOC.av - C[2]) / c : c < -1e-6 ? (BLOC.ar - C[2]) / c : 9); return atan2(y - C[1], h); };
const rangees = AZ.map(a => { const b = elev(a, BLOC.y0), h = elev(a, BLOC.ys), t = elev(a, BLOC.y1), L = []; for (let i = 0; i < NB; i++) L.push(lerp(-PI / 2 + .02, b, i / NB)); for (let i = 0; i <= NM; i++) { const u = i / NM, w = u + .075 * sin(u * 2 * PI) * -1; L.push(lerp(b, h, clamp(w))); } L.push(h + .004, t, lerp(t, PI / 2, .5), PI / 2 - .01); return L; });

const moules = new Map();
/** Relevé d'un visage sur la grille : distance de la pierre finie, matière touchée, couleur, creux. */
function releve(gens, id) {
  const cle = id; let g = moules.get(cle); if (g) return g; const T = moule(gens, id), oe = [9, -9, 9, -9]; for (const t of T) for (const p of t) if (p[3] === 20 && p[0] > 0) { oe[0] = min(oe[0], p[0]); oe[1] = max(oe[1], p[0]); oe[2] = min(oe[2], p[1]); oe[3] = max(oe[3], p[1]); } const N = NA * NR, dir = new Float32Array(N * 3), rb = new Float32Array(N), rf = new Float32Array(N), mat = new Int8Array(N).fill(-1), brut = new Uint8Array(N);
  for (let j = 0; j < NA; j++) for (let i = 0; i < NR; i++) { const q = j * NR + i, a = AZ[j], e = rangees[j][i], c = cos(e), d = [sin(a) * c, sin(e), cos(a) * c]; dir.set(d, q * 3); rb[q] = bord(...d); rf[q] = 0; if (i > NB + NM || j < 4 || j > NA - 5) brut[q] = 1; }
  for (const [a, b, c] of T) {
    const az = [a, b, c].map(p => atan2(p[0], p[2] - C[2])), el = [a, b, c].map(p => atan2(p[1] - C[1], hypot(p[0], p[2] - C[2]))); if (max(...az) - min(...az) > PI) continue; const a0 = min(...az) - .002, a1 = max(...az) + .002, e0 = min(...el) - .03, e1 = max(...el) + .03;
    const E = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], F = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], S = [C[0] - a[0], C[1] - a[1], C[2] - a[2]], Q = [S[1] * E[2] - S[2] * E[1], S[2] * E[0] - S[0] * E[2], S[0] * E[1] - S[1] * E[0]], tn = F[0] * Q[0] + F[1] * Q[1] + F[2] * Q[2];
    for (let j = 4; j < NA - 4; j++) { if (AZ[j] < a0) continue; if (AZ[j] > a1) break; const R = rangees[j]; for (let i = 0; i <= NB + NM; i++) { if (R[i] < e0) continue; if (R[i] > e1) break; const q = j * NR + i, x = dir[q * 3], y = dir[q * 3 + 1], z = dir[q * 3 + 2], px = y * F[2] - z * F[1], py = z * F[0] - x * F[2], pz = x * F[1] - y * F[0], det = E[0] * px + E[1] * py + E[2] * pz; if (abs(det) < 1e-12) continue; const u = (S[0] * px + S[1] * py + S[2] * pz) / det; if (u < -.004 || u > 1.004) continue; const v = (x * Q[0] + y * Q[1] + z * Q[2]) / det; if (v < -.004 || u + v > 1.008) continue; const t = tn / det; if (t > rf[q]) { rf[q] = t; mat[q] = a[3]; } } }
  }
  /* le cou, plein, jusqu'au bas du bloc */
  { const zc = -.010 - C[2], rc = GENS[id].vis > 7 ? .049 : .058; for (let q = 0; q < N; q++) { const x = dir[q * 3], y = dir[q * 3 + 1], z = dir[q * 3 + 2]; if (brut[q] || y > -.35) continue; const a = x * x + z * z, b = -z * zc, c = zc * zc - rc * rc, D = b * b - a * c; if (a < 1e-5 || D < 0) continue; const t = (-b + Math.sqrt(D)) / a; if (t > rf[q]) { rf[q] = t; if (mat[q] < 0) mat[q] = 0; } } }
  for (let q = 0; q < N; q++) { if (brut[q]) { rf[q] = rb[q]; continue; } const y = dir[q * 3 + 1], x = abs(dir[q * 3]), m = min(y < -1e-6 ? (BLOC.y0 - C[1]) / y : 9, x > 1e-6 ? BLOC.X / x : 9); if (rf[q] <= 0) rf[q] = rb[q]; else if (rf[q] > m) rf[q] = m; }
  /* trous isolés : on prend la moyenne des voisins */
  for (let k = 0; k < 2; k++) for (let j = 5; j < NA - 5; j++) for (let i = NB; i < NB + NM; i++) { const q = j * NR + i, v = [q - 1, q + 1, q - NR, q + NR].map(p => rf[p]).sort((a, b) => a - b); if (rf[q] > v[3] + .02 || rf[q] < v[0] - .02) rf[q] = (v[1] + v[2]) / 2; }
  for (let k = 0; k < 7; k++) { const s = rf.slice(); for (let j = 5; j < NA - 5; j++) for (let i = 1; i < NB + NM; i++) { const q = j * NR + i, m = mat[q]; if (m !== 5 && m !== 6 && m !== 7 || k > 1 && i > NB + 12 && !(m === 7 && k < 5)) continue; let v = s[q] * 2, w = 2; for (const p of [q - 1, q + 1, q - NR, q + NR]) if (abs(s[p] - s[q]) < (k > 1 && m !== 7 ? .03 : .008)) { v += s[p]; w++; } rf[q] = v / w; } }
  /* le bout du nez */
  let nez = null; for (let q = 0; q < N; q++) { const x = dir[q * 3] * rf[q], y = C[1] + dir[q * 3 + 1] * rf[q], z = C[2] + dir[q * 3 + 2] * rf[q]; if (abs(x) < .012 && y > 1.545 && y < 1.605 && mat[q] === 0 && (!nez || z > nez[2])) nez = [x, y, z]; }
  const libre = new Uint8Array(N); for (let q = 0; q < N; q++) libre[q] = brut[q] || mat[q] < 0 ? 0 : 1;
  g = { id, dir, rb, rf, mat, brut, libre, oeil: [(oe[0] + oe[1]) / 2, (oe[2] + oe[3]) / 2], nez: nez || [0, 1.578, .11], N, fem: GENS[id].vis > 7 }; moules.set(cle, g); return g;
}
const couleur = (h) => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];
/** Couleur peinte de chaque point : chair, poil, coiffe, linge. */
function peinture(g) {
  const d = GENS[g.id], poil = (d.look[1] >>> 24) / 255, H = poil < .45 ? [.26, .17, .11] : poil < .7 ? [.48, .33, .20] : poil < .8 ? [.52, .29, .16] : [.72, .70, .66], S = COULEURS.peau[d.peau] || COULEURS.peau[0], K = { 0: S, 5: H, 6: [.90, .87, .79], 7: couleur(d.look[1]), 9: [.80, .66, .38], 1: couleur(d.look[0]), 20: [.93, .91, .86], 21: [.85, .8, .7], 22: [.55, .2, .17] }, o = new Uint8Array(g.N * 4);
  for (let q = 0; q < g.N; q++) { const m = g.mat[q]; let c = K[m] || [.80, .72, .58]; if (m === 0) { const x = g.dir[q * 3] * g.rf[q], y = C[1] + g.dir[q * 3 + 1] * g.rf[q], z = C[2] + g.dir[q * 3 + 2] * g.rf[q], l = exp(-(((x / .021) ** 2) + ((y - 1.553) / .0075) ** 2) * 1.2) * (z > .07 ? 1 : 0), jo = exp(-(((abs(x) - .042) / .017) ** 2 + ((y - 1.578) / .016) ** 2)); c = [lerp(lerp(c[0], .74, l * .9), .84, jo * .35), lerp(lerp(c[1], .25, l * .9), .42, jo * .35), lerp(lerp(c[2], .22, l * .9), .34, jo * .35)]; } o[q * 4] = c[0] * 255; o[q * 4 + 1] = c[1] * 255; o[q * 4 + 2] = c[2] * 255; o[q * 4 + 3] = m === 20 ? 255 : g.libre[q] ? 128 : 0; }
  return o;
}

const VERT = /* glsl */`in vec3 position;in vec4 normal,aPeint;in vec3 aG;in float aR;uniform float uE;
#ifndef DEPTH_PASS
out vec3 vP,vN,vL;out vec4 vC;out vec3 vK;
#endif
void main(){vec3 l=vec3(${C[0].toFixed(4)},${C[1].toFixed(4)},${C[2].toFixed(4)})+position*aR;vec4 w=modelMatrix*vec4(vec3(l.x,l.y-${BLOC.y0.toFixed(4)},l.z)*uE,1.);
#ifndef DEPTH_PASS
vP=w.xyz;vL=l;vN=mat3(modelMatrix)*normal.xyz;vC=aPeint;vK=vec3(aR-aG.x,aG.y,aG.z);
#endif
gl_Position=projectionMatrix*viewMatrix*w;}`;
const FRAG = /* glsl */`in vec3 vP,vN,vL;in vec4 vC;in vec3 vK;uniform sampler2D tNoise;uniform float uPaint,uAge,uTon;uniform vec4 uOeil,uTeinte;uniform vec3 uYeux;
void main(){vec3 V=normalize(cameraPosition-vP),Ng=normalize(cross(dFdx(vP),dFdy(vP)));if(dot(Ng,V)<0.)Ng=-Ng;vec3 Nl=normalize(vN);if(dot(Nl,V)<-.25)Nl=-Nl;
 float fini=(1.-smoothstep(.0006,.0042,vK.x))*(1.-vK.z);vec3 N=normalize(mix(Ng,Nl,fini));float dist=length(cameraPosition-vP),dl=clamp(1.5-dist*.09,0.,1.);
 vec2 uv=abs(Ng.y)>.75?vL.xz:abs(Ng.x)>.72?vL.zy:vL.xy;uv=uv*1.9+uTon;vec4 tx=grain(PIERRE,uv),nz=texture(tNoise,vL.xy*1.7+vL.z*1.3+uTon),n2=texture(tNoise,vL.xy*7.+vL.zx*5.);
 vec3 a=vec3(.79,.715,.585)*(.92+.16*tx.w)*(.90+.18*uTon)*(.94+.12*nz.x);
 /* coups de ciseau : sillons courts, dont le sens change d'un plan à l'autre */
 float b=(1.-fini)*dl;if(b>.01){float t=fract(dot(floor(N*3.7+.5),vec3(.37,.61,.23))+.17)*3.1416;vec2 d=vec2(cos(t),sin(t));float s=dot(uv,d)*62.+n2.x*1.3,f=fract(s)-.5;vec2 g=d*sign(f)*(.5-abs(f))*2.*(.6+.6*nz.y);N=bump(N,vP,uv,(tx.xy*2.-1.)*.55-g*.62,.55*b);a*=1.+.10*b-(.5-abs(f))*.16*b;}
 else N=bump(N,vP,uv,(tx.xy*2.-1.)*.16,.35*dl);
 if(vK.z>.5)N=bump(N,vP,uv,tx.xy*2.-1.,.35*dl);
 float ao=mix(.86+.14*tx.z,vK.y,fini);
 /* peinture : chair, cheveux, linge ; les yeux viennent en dernier */
 float pe=max(uPaint,uTeinte.w)*smoothstep(.20,.42,vC.a),oe=smoothstep(.74,.92,vC.a);float ro=.84,fw=max(fwidth(vL.y),.0002);
 if(pe>.01){vec3 c=vC.rgb*vC.rgb;c=mix(c,c*(.80+.35*n2.w),.5)*mix(.72,1.,vK.y);c=mix(c,vec3(.80,.77,.69),oe);{vec2 o=vec2(abs(vL.x)-uOeil.x,vL.y-uOeil.y);if(vL.z>.02&&abs(o.x)<.022&&abs(o.y)<.013){float q=vL.x<0.?uYeux.x:uYeux.y,t=o.x/.0168,e=max(0.,1.-t*t),hi=.0084*e+.0006*t,lo=-.0054*e+.0006*t,rr=length(o-vec2(0.,.0011)),ri=.0067*smoothstep(.56,.90,q),rp=.0035*smoothstep(.64,.96,q);
   vec3 bl=vec3(.84,.81,.73)*(.72+.28*smoothstep(0.,.005,hi-o.y)),ir=mix(vec3(.105,.058,.024),vec3(.10,.19,.24),uYeux.z);
   if(ri>.0005){bl=mix(bl,ir*(.8+.5*smoothstep(.2,1.,rr/ri)),1.-smoothstep(ri-fw,ri+fw,rr));bl=mix(bl,vec3(.012),1.-smoothstep(.0004,.0004+1.5*fw,abs(rr-ri)));}
   if(rp>.0004)bl=mix(bl,vec3(.006),1.-smoothstep(rp-fw,rp+fw,rr));bl=mix(bl,vec3(.95),(1.-smoothstep(.0008-fw,.0008+fw,length(o-vec2(vL.x<0.?.0017:-.0017,.0030))))*smoothstep(.95,1.,q));
   c=mix(c,bl,smoothstep(-fw,fw,min(hi-o.y,o.y-lo)));float rv=smoothstep(0.,.10,q*2.3-(t*.5+.5));
   c=mix(c,vec3(.018,.013,.010),rv*step(t,1.24)*step(-1.05,t)*(1.-smoothstep(.0009,.0009+1.6*fw,abs(o.y-hi-.0003))));c=mix(c,vec3(.10,.055,.035),rv*.75*step(abs(t),1.)*(1.-smoothstep(.0003,.0003+1.6*fw,abs(o.y-lo))));}}
  a=mix(a,c,pe*.88);ro=mix(ro,.62,pe);}
 a*=mix(vec3(1.),vec3(.80,.78,.72),uAge*.5*smoothstep(.4,.8,nz.w));float up=N.y;vec4 am=ambientAt(vP,N);float sn=uSeason.x*smoothstep(.55,.85,Ng.y+nz.x*.2-.05)*smoothstep(.45,.75,am.a);a=mix(a,vec3(.86,.89,.94),sn);
 Surf s;s.P=vP;s.N=N;s.Ng=Ng;s.V=V;s.alb=a;s.rough=ro;s.f0=.035;s.metal=0.;s.ao=ao;s.trans=0.;s.emis=vec3(0.);vec4 c=shadeA(s,am);c.rgb=applyFog(c.rgb,vP);oCol=c;}`;

/** Une tête de pierre. o : { fini (déjà taillée), nez: 'fort'|'casse', peint, yeux, brute } */
export class Tete extends Chose {
  constructor(M, id, o = {}) {
    const g = releve(M.gens, id), N = g.N, rf = new Float32Array(g.rf), geo = new THREE.BufferGeometry(), I = [], nz = g.nez, dir = g.dir;
    if (o.nez !== 'juste') for (let q = 0; q < N; q++) if (!g.brut[q]) { const x = dir[q * 3] * rf[q] - nz[0], y = C[1] + dir[q * 3 + 1] * rf[q] - nz[1], z = C[2] + dir[q * 3 + 2] * rf[q]; if (z > nz[2] - .045) rf[q] += .0125 * exp(-((x / .0135) ** 2 + ((y - .004) / .021) ** 2)); }
    for (let j = 0; j < NA - 1; j++) for (let i = 0; i < NR - 1; i++) { const a = j * NR + i, b = a + 1, c = a + NR, d = c + 1; I.push(a, c, b, b, c, d); }
    const R = new Float32Array(N), G2 = new Float32Array(N * 3), at = (n, a, k, nm) => geo.setAttribute(n, new THREE.BufferAttribute(a, k, nm)); at('position', dir, 3); at('normal', new Int8Array(N * 4), 4, true); at('aPeint', peinture(g), 4, true); at('aG', G2, 3); at('aR', R, 1); geo.attributes.aR.setUsage(THREE.DynamicDrawUsage); geo.setIndex(I); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .24, -.03), .36); geo.boundingBox = new THREE.Box3(new THREE.Vector3(-.18, 0, -.24), new THREE.Vector3(.18, .48, .18));
    const u = { uOeil: { value: new THREE.Vector4(g.oeil[0], g.oeil[1], 0, 0) }, uYeux: { value: new THREE.Vector3(o.yeux ?? 0, o.yeux ?? 0, GENS[id].look[1] >>> 24 > 114 ? 1 : 0) }, uE: { value: o.k ?? 1 }, uTeinte: { value: new THREE.Vector4(0, 0, 0, o.peint ?? 0) }, uTon: { value: (id.charCodeAt(0) * 7 + id.length) % 10 / 10 } };
    super(M, geo, litMaterial({ name: 'tete', side: THREE.DoubleSide, uniforms: { tNoise: TX.noise, uPaint: SM.uPaint, uAge: SM.uAge, ...u }, vert: VERT, frag: FRAG })); this.g = g; this.u = u; this.rf = rf; this.R = R; this.casse = 0; this.k = o.k ?? 1; this.m.ws.radius *= this.k; this.nez = nz; this.id = id; this.type = 'tete';
    for (let q = 0; q < N; q++) R[q] = g.rb[q]; if (o.nez === 'casse') this.brise(true); this.fixe(); if (o.fini) this.acheve(); else if (!o.brute) this.degrossit(); this.envoie();
  }
  /** Point de la grille en coordonnées du bloc. */
  pt(q, r = this.R[q]) { const d = this.g.dir; const k = this.k; return [(C[0] + d[q * 3] * r) * k, (C[1] + d[q * 3 + 1] * r - BLOC.y0) * k, (C[2] + d[q * 3 + 2] * r) * k]; }
  /** Un point de l'œil, en coordonnées du monde. s : -1 celui de gauche pour qui la regarde, 1 celui de droite ; u : vers la tempe, v : vers le haut. */
  oeil(s, u = 0, v = 0) { const d = this.g.dir, R = this.R, o = this.u.uOeil.value, X = (o.x + u) * s, Y = o.y + v; let b = 0, bd = 9; for (let q = 0; q < this.g.N; q++) { if (C[2] + d[q * 3 + 2] * R[q] < .02) continue; const e = hypot(C[0] + d[q * 3] * R[q] - X, C[1] + d[q * 3 + 1] * R[q] - Y); if (e < bd) { bd = e; b = q; } } const p = this.pt(b), c = cos(this.a), n = sin(this.a); return [this.x + c * p[0] + n * p[2], this.y + p[1], this.z - n * p[0] + c * p[2]]; }
  /** Normales, creux et réserve de la pierre finie. */
  fixe() {
    const { g, rf } = this, N = g.N, Nm = this.m.geometry.attributes.normal, G2 = this.m.geometry.attributes.aG, p = q => { const d = g.dir; return [d[q * 3] * rf[q], d[q * 3 + 1] * rf[q], d[q * 3 + 2] * rf[q]]; }; const flou = new Float32Array(rf); for (let k = 0; k < 5; k++) { const s = flou.slice(); for (let j = 1; j < NA - 1; j++) for (let i = 1; i < NR - 1; i++) { const q = j * NR + i; flou[q] = (s[q] * 2 + s[q - 1] + s[q + 1] + s[q - NR] + s[q + NR]) / 6; } }
    for (let j = 0; j < NA; j++) for (let i = 0; i < NR; i++) { const q = j * NR + i, a = p(max(0, j - 1) * NR + i), b = p(min(NA - 1, j + 1) * NR + i), c = p(j * NR + max(0, i - 1)), d = p(j * NR + min(NR - 1, i + 1)), U = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], V = [d[0] - c[0], d[1] - c[1], d[2] - c[2]], n = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]], l = hypot(...n) || 1; Nm.array[q * 4] = n[0] / l * 127; Nm.array[q * 4 + 1] = n[1] / l * 127; Nm.array[q * 4 + 2] = n[2] / l * 127; G2.array[q * 3] = rf[q]; G2.array[q * 3 + 1] = clamp(1.02 - (flou[q] - rf[q]) / .0052, .30, 1); G2.array[q * 3 + 2] = this.cas?.[q] ? 1 : g.brut[q]; }
    Nm.needsUpdate = G2.needsUpdate = true;
  }
  envoie() { this.m.geometry.attributes.aR.needsUpdate = true; }
  /** Le bloc arrive épannelé : quelques grands plans autour du visage. */
  degrossit(marge = .010, seed = 5) {
    const { g, R, rf } = this, d = g.dir, r = rng(seed), PL = [[0, 0], [0, -.75], [0, .52], [.62, -.10], [-.62, -.05], [.55, .50], [-.55, .46], [.52, -.72], [-.52, -.76], [1.12, .12], [-1.12, .08], [1.05, -.55], [-1.05, -.58], [1.0, .62], [-1.0, .66], [0, -1.18]].map(([a, e]) => { a += (r() - .5) * .10; e += (r() - .5) * .08; const c = cos(e), n = [sin(a) * c, sin(e), cos(a) * c]; let k = 0; for (let q = 0; q < g.N; q++) { if (!g.libre[q]) continue; const v = (d[q * 3] * n[0] + d[q * 3 + 1] * n[1] + d[q * 3 + 2] * n[2]) * rf[q]; if (v > k) k = v; } return [n, k + marge * (.7 + .8 * r())]; });
    for (let q = 0; q < g.N; q++) { if (!g.libre[q]) continue; let v = min(.30, d[q * 3 + 1] < -.02 ? (BLOC.y0 - C[1]) / d[q * 3 + 1] : 9); for (const [n, k] of PL) { const c = d[q * 3] * n[0] + d[q * 3 + 1] * n[1] + d[q * 3 + 2] * n[2]; if (c > .12) v = min(v, k / c); } R[q] = max(rf[q], v); } return this; }
  acheve() { this.R.set(this.rf); this.envoie(); return this; }
  /** Point de la grille le plus proche d'une direction. */
  proche(u) { const a = atan2(u[0], u[2]), e = asin(clamp(u[1], -1, 1)); let j = 0; while (j < NA - 1 && AZ[j + 1] <= a) j++; const L = rangees[j]; let i = 0; while (i < NR - 1 && L[i + 1] <= e) i++; return j * NR + i; }
  /** Un coup de ciseau dans la direction u : un plan qui descend vers la peau. garde : épaisseur laissée. */
  coup(u, ray = .076, part = .66, garde = 0) {
    const { g, R, rf } = this, N = g.N, q0 = this.proche(u), d = g.dir, r0 = R[q0], s0 = r0 - rf[q0] - garde, P = [d[q0 * 3] * r0, d[q0 * 3 + 1] * r0, d[q0 * 3 + 2] * r0]; if (!g.libre[q0]) return 0; let ote = 0;
    const Nm = this.m.geometry.attributes.normal.array, L = [0, 0, 0]; for (let k = -6; k <= 6; k += 3) for (let i = -6; i <= 6; i += 3) { const q = clamp(q0 + k * NR + i, 0, N - 1) | 0; for (let c = 0; c < 3; c++) L[c] += Nm[q * 4 + c]; } let n = [0, 1, 2].map(c => d[q0 * 3 + c]); const l = hypot(...L) || 1; n = n.map((v, c) => v * .55 + L[c] / l * .55); { const h = hypot(...n) || 1; n = n.map(v => v / h); }
    const fin = s0 < .0105, pas = fin ? 0 : min(.026, s0 * part), pp = [0, 1, 2].map(c => P[c] - d[q0 * 3 + c] * pas), k0 = pp[0] * n[0] + pp[1] * n[1] + pp[2] * n[2], ry = fin ? ray * .92 : ray;
    for (let q = 0; q < N; q++) { if (!g.libre[q]) continue; const b = rf[q] + garde; if (R[q] <= b) continue; const x = d[q * 3], y = d[q * 3 + 1], z = d[q * 3 + 2], e2 = (x * R[q] - P[0]) ** 2 + (y * R[q] - P[1]) ** 2 + (z * R[q] - P[2]) ** 2; if (e2 > ry * ry) continue; const w = 1 - e2 / (ry * ry), av = R[q]; if (fin) { const v = b + (av - b) * (1 - min(1, w * 2.1)); R[q] = v - b < .0009 ? b : v; } else { const dn = x * n[0] + y * n[1] + z * n[2]; if (dn < .25) continue; R[q] = max(b, min(av, k0 / dn + pas * 1.12 * e2 / (ry * ry))); } ote += av - R[q]; }
    return ote;
  }
  /** Part de pierre encore à ôter sur la face visible, de 1 à 0, et l'endroit où il en reste le plus près de u. */
  reste(u = null) { const { g, R, rf } = this, d = g.dir; let s = 0, n = 0, m = 0, best = -1; for (let j = 6; j < NA - 6; j += 2) for (let i = 4; i < NB + NM; i += 2) { const q = j * NR + i; if (!g.libre[q]) continue; const e = R[q] - rf[q], p = u ? d[q * 3] * u[0] + d[q * 3 + 1] * u[1] + d[q * 3 + 2] * u[2] : 0; n++; if (e > .0015) s++; if (u && e > .0015) { const w = (.004 + min(e, .07)) * (.35 + max(0, p) ** 2); if (w > m) { m = w; best = q; } } } return { part: n ? s / n : 0, vers: best < 0 ? null : [d[best * 3], d[best * 3 + 1], d[best * 3 + 2]] }; }
  /** Rencontre d'un rayon du monde avec la pierre : direction depuis le centre, ou null. */
  vise(o, v) { const e = this.m.matrixWorld.elements, inv = (x, y, z, w) => { const X = x - (w ? e[12] : 0), Y = y - (w ? e[13] : 0), Z = z - (w ? e[14] : 0); return [e[0] * X + e[1] * Y + e[2] * Z, e[4] * X + e[5] * Y + e[6] * Z, e[8] * X + e[9] * Y + e[10] * Z]; }, O = inv(...o, 1).map(x => x / this.k), D = inv(...v, 0); O[0] -= C[0]; O[1] -= C[1] - BLOC.y0; O[2] -= C[2]; const l = hypot(...D); for (let c = 0; c < 3; c++) D[c] /= l; let t = max(0, -(O[0] * D[0] + O[1] * D[1] + O[2] * D[2]) - .42); for (let i = 0; i < 90; i++) { const p = [O[0] + D[0] * t, O[1] + D[1] * t, O[2] + D[2] * t], r = hypot(...p), u = p.map(x => x / r), s = this.R[this.proche(u)]; if (r < s + .002) return u; t += max(.004, (r - s) * .6); if (t > 9) break; } return null; }
  /** Direction et normale au point visé, dans le monde. */
  monde(u) { const q = this.proche(u), p = this.pt(q), e = this.m.matrixWorld.elements; return [e[0] * p[0] + e[4] * p[1] + e[8] * p[2] + e[12], e[1] * p[0] + e[5] * p[1] + e[9] * p[2] + e[13], e[2] * p[0] + e[6] * p[1] + e[10] * p[2] + e[14]]; }
  /** Le nez saute : il reste une cassure à peu près plane, au ras des joues. */
  brise(net = false) {
    const { g, rf, R } = this, d = g.dir, nz = this.nez, X0 = nz[0], Y0 = nz[1] + .009, pt = q => [d[q * 3] * rf[q] - X0, C[1] + d[q * 3 + 1] * rf[q] - Y0, C[2] + d[q * 3 + 2] * rf[q]], el = p => (p[0] / .0195) ** 2 + (p[1] / .029) ** 2; this.cas = this.cas || new Uint8Array(g.N);
    /* surface des joues, prolongée sous le nez : z = a + b·y + c·x² */
    const A = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]; for (let q = 0; q < g.N; q++) { if (!g.libre[q] || d[q * 3 + 2] < .3) continue; const p = pt(q), e = el(p); if (e < 1 || e > 1.7) continue; const b = [1, p[1], p[0] * p[0], p[2]]; for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) A[i][k] += b[i] * b[k]; }
    for (let i = 0; i < 3; i++) { const v = A[i][i] || 1; for (let k = i; k < 4; k++) A[i][k] /= v; for (let j = 0; j < 3; j++) if (j !== i) { const f = A[j][i]; for (let k = i; k < 4; k++) A[j][k] -= f * A[i][k]; } }
    for (let q = 0; q < g.N; q++) { if (!g.libre[q] || d[q * 3 + 2] < .3) continue; const p = pt(q), e = el(p); if (e > 1) continue; const z = A[0][3] + A[1][3] * p[1] + A[2][3] * p[0] * p[0] + .0062 * (1 - e) + .0011 * sin(p[0] * 330 + p[1] * 410) * (1 - e); if (p[2] > z) { rf[q] = (z - C[2]) / d[q * 3 + 2]; if (e < .9) this.cas[q] = 1; } }
    if (!net) { R.set(rf); this.envoie(); } this.fixe(); this.casse = 1; return this;
  }
}

/** Éclats de pierre qui volent sous le ciseau, puis restent par terre. */
export class Eclats {
  constructor(Q, sol = null, n = 46, forme = 'eclat') { const c = new Chose(Q.M, forme); c.ote(); this.Q = Q; this.sol = sol; this.L = []; this.i = 0; this.n = n; this.p = Q.suit(new Pool(Q.M.P, c.m.geometry, n, { shadow: [] })); this.p.ote = () => { Q.M.P.remove(this.p.m); }; this.stop = Q.chaque(dt => this.maj(dt)); }
  jaillit(p, n, k = 3) { for (let i = 0; i < k; i++) { const v = .7 + Math.random() * 1.3, r = () => (Math.random() - .5) * 1.3; this.L[this.i++ % this.n] = { p: [...p], v: [n[0] * v + r(), n[1] * v + .5 + Math.random() * .8, n[2] * v + r()], a: Math.random() * 6, s: .07 + Math.random() ** 2 * .16, w: r() * 9, bas: 0 }; } }
  maj(dt) { const P = this.p.begin(), G = this.sol; for (const e of this.L) { if (!e) continue; if (!e.bas) { e.v[1] -= 9.8 * dt; for (let c = 0; c < 3; c++) e.p[c] += e.v[c] * dt; e.a += e.w * dt; const g = (G ?? this.Q.M.C.ground(e.p[0], e.p[2])) + .006; if (e.p[1] < g) { e.p[1] = g; e.bas = 1; } } P.put(e.p[0], e.p[1], e.p[2], e.a, 1.1, e.s, e.s * 1.3, e.s * .8); } P.end(); }
}

const nrm = v => { const l = hypot(...v) || 1; return v.map(x => x / l); }, X3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], som = (...L) => [0, 1, 2].map(i => L.reduce((s, [v, k]) => s + v[i] * k, 0)), mB = new THREE.Matrix4(), qB = new THREE.Quaternion();
/** Quaternion d'un repère : y donné, z au plus près de la direction voulue. */
const repere = (y, z) => { const x = nrm(X3(y, z)), w = X3(x, y); mB.makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...w)); return qB.setFromRotationMatrix(mB).clone(); };
/** Sculpter : le ciseau suit le doigt (ou la souris) ; sinon il va là où il reste le plus de pierre. suit(part) : ce qui reste, de 1 à 0. */
export async function taille(Q, T, { oeil, vers, txt = 'Passez le doigt sur la pierre.', nom = 'Tailler', suit, cadence = 5.6, t = 1.1 } = {}) {
  const M = Q.M, m = Q.Ma, cam = M.P.camera, ci = Q.chose('burin'), mt = Q.chose('maillet'), E = new Eclats(Q), v3 = new THREE.Vector3(); m.fige(oeil, vers, t); Q.but(txt);
  /* on tourne autour de la pierre, du côté où l'on frappe */
  const cx = vers[0], cz = vers[2], r0 = hypot(oeil[0] - cx, oeil[2] - cz), a0 = atan2(oeil[0] - cx, oeil[2] - cz), oe = oeil.slice(); let tour = 0; m.fixe.p = oe; const place = () => { const a = a0 + tour; oe[0] = cx + sin(a) * r0; oe[2] = cz + cos(a) * r0; };
  let u = nrm([.35, .5, .8]), p = T.monde(u), but = p.slice(), nor = [0, 0, 1], ph = 1, act = 0, fini = false, cur = [innerWidth / 2, innerHeight / 2], libre = false, frappe = 0;
  const axes = () => { const e = cam.matrixWorld.elements; return { R: [e[0], e[1], e[2]], U: [e[4], e[5], e[6]], V: [-e[8], -e[9], -e[10]] }; }, e = T.m.matrixWorld.elements, monde = d => nrm([e[0] * d[0] + e[4] * d[1] + e[8] * d[2], e[1] * d[0] + e[5] * d[1] + e[9] * d[2], e[2] * d[0] + e[6] * d[1] + e[10] * d[2]]);
  const rayon = (x, y) => { const c = m.toile.getBoundingClientRect(); v3.set((x - c.left) / c.width * 2 - 1, 1 - (y - c.top) / c.height * 2, .5).unproject(cam).sub(cam.position).normalize(); return T.vise([cam.position.x, cam.position.y, cam.position.z], [v3.x, v3.y, v3.z]); };
  Q.mainsScene = dt => {
    { const c = clamp(atan2(u[0], max(.25, u[2])) * .62, -.72, .72); tour = lerp(tour, act > .05 ? c : 0, 1 - exp(-dt * (act > .05 ? 1.5 : 1.1))); place(); }
    const k = 1 - exp(-dt * 20); p = p.map((v, i) => lerp(v, but[i], k)); nor = nrm(nor.map((v, i) => lerp(v, monde(u)[i], 1 - exp(-dt * 9)))); const { R, U, V } = axes(), s = act * (ph < .82 ? sin(ph / .82 * PI) : 0), A = nrm(som([nor, .50], [V, -.62], [R, .34], [U, .30]));
    ci.oriente(...som([p, 1], [A, .006 + .010 * (1 - act)]), repere(A, V.map(x => -x))); const bt = som([p, 1], [A, .238]), y = nrm(som([U, .86], [R, -.40], [V, .32])), y1 = nrm(som([y, 1], [A, -(y[0] * A[0] + y[1] * A[1] + y[2] * A[2])])), th = s * .85, y2 = nrm(som([y1, Math.cos(th)], [A, sin(th)])), c = som([bt, 1], [A, .066 + s * .115]); mt.oriente(...som([c, 1], [y2, -.285]), repere(y2, V.map(x => -x)));
    return { d: prises(mt, { d: { g: [0, .02, 0], ax: [0, 1, 0] } }).d, g: { ...prises(ci, { g: { g: [0, .125, 0], ax: [0, 1, 0] } }).g, ep: [-.02, -.24, .02] } };
  };
  const prom = Q.tiens(nom, 'frappe', (dt, on) => {
    const doigt = [...m.pts.values()][0]; if (doigt) { const tac = matchMedia('(pointer: coarse)').matches; cur = [doigt.x, doigt.y - (tac ? 44 : 0)]; libre = true; } act = clamp(act + (on ? dt * 7 : -dt * 4)); if (doigt || libre && on && document.pointerLockElement) { const r = rayon(...cur); if (r) { u = r; but = T.monde(u); } } if (on || ph < 1) ph += dt * cadence;
    if (ph >= 1 && on) { ph -= 1; frappe++; const q = T.coup(u); T.envoie(); but = T.monde(u); Q.J.son('ciseau'); if (q > .02) { const n = nor; E.jaillit(p, n, 2 + (Math.random() * 3 | 0)); if (frappe % 3 === 0) M.fx.puff(p[0] + n[0] * .02, p[1], p[2] + n[2] * .02, .042, [.80, .74, .62], [n[0] * .22, -.10, n[2] * .22], .75); } if (!doigt && !(libre && document.pointerLockElement)) { const r = T.reste(u); if (r.vers) { u = r.vers; but = T.monde(u); } } const part = T.reste().part; suit?.(part); if (part < .10) fini = true; }
    return fini;
  }); if (Q.geste) Q.geste.doigt = 1; if (Q.geste) Q.geste.souris = (dx, dy) => { cur = [clamp(cur[0] + dx, 0, innerWidth), clamp(cur[1] + dy, 0, innerHeight)]; libre = true; const r = rayon(...cur); if (r) { u = r; but = T.monde(u); } };
  await prom; Q.but(null); Q.mainsScene = null; const R0 = T.R.slice(), tour0 = tour; { const v = T.monde([0, 0, 1]); M.fx.puff(v[0], v[1], v[2], .16, [.80, .74, .62], [0, .06, 0], 1.6); } await Q.anime(.9, k => { for (let q = 0; q < R0.length; q++) T.R[q] = lerp(R0[q], T.rf[q], k); T.envoie(); tour = tour0 * (1 - k); place(); }); Q.jette(ci); Q.jette(mt); return E;
}

/** Les deux têtes qui portent l'arc de la porte : { id, nez, yeux } de part et d'autre, à la naissance de la voussure. */
export const CONSOLES = { z: 4.26, y: 4.60, x: 2.64, k: 1.55 };
export function tetes(Q, o = {}) { const s = Q.s, S = s.choix, L = [[S.tete, -1, S.nez ? 'casse' : 'fort'], [S.reine, 1, 'fort']], w = Q.M.plan.D.xF, r = {}; L.forEach(([id, sd, nez], i) => { if (!id) return; const t = new Tete(Q.M, id, { fini: 1, nez, k: CONSOLES.k, yeux: s.faits.yeux ? 1 : 0, ...o }); Q.choses.push(t); t.pose(w - CONSOLES.x, CONSOLES.y, sd * CONSOLES.z, -PI / 2); r[i ? 'reine' : 'tete'] = t; }); return r; }

const gis = new Map();
/** Statue-colonne couchée sur deux tréteaux, encore sans tête. */
export function gisante(Q, type, x, z, a = 0) { const G = Q.M.C.ground(x, z), h = 2.36; let g = gis.get(type); if (!g) { const b = new Mason(300 + type.length); b.f = frame(0, 0, 0); b.stone(0, MAT.SCULPT); figure(b, { o: [0, 0, 0], X: [h, 0, 0], Y: [0, h, 0], Z: [0, 0, h], h }, type, { seed: 7 + type.length, fin: .6, casse: true }); b.stone(0, MAT.ASHLAR); b.box(-.17, .17, h * .885, h * .885 + .34, -.15, .17, [0, 0, 0, 0, 0, 0]); b.box(-.19, .19, 0, h * .97, -.26, -.10, [0, 0, 0, 0, 0, 0]); b.box(-.19, .19, -.16, .02, -.24, .24, [0, 0, 0, 0, 0, 0]); const f = b.finish(); g = f.done || f.geo; gis.set(type, g); }
  const o = Q.chose(g, freeStone()), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-PI / 2, a, 0, 'YXZ')); for (const u of [.45, 1.72]) Q.chose('treteau').pose(x - sin(a) * u, G, z - Math.cos(a) * u, a); o.oriente(x, G + .435 + .262, z, q); o.d = null; return o; }
/** Peint les deux yeux d'une tête de pierre, un par toucher : le trait de la paupière, puis la prunelle. Le joueur est fixé devant elle, en E. entre(i) : ce qui se dit après le premier. */
export async function yeux(Q, T, E, txt, entre) {
  const a = T.a, f = [-sin(a), 0, -cos(a)], r = [cos(a), 0, -sin(a)], at = (u, v, w) => [E[0] + f[0] * w + r[0] * u, E[1] + v, E[2] + f[2] * w + r[2] * u], nor = h => { const l = hypot(...h); return h.map(v => v / l); }, dir = (u, v, w) => nor([f[0] * w + r[0] * u, v, f[2] * w + r[2] * u]), pi = Q.chose('pinceau'), mo = Q.chose('moule');
  const peint = dir(.62, -.35, -.70), trempe = dir(.55, .15, -.80), doigts = dir(-.2, .8, .45), S = at(-.105, -.170, .40), rep = at(.045, -.095, .37), noir = [S[0], S[1] + .006, S[2]]; let p = rep.slice(), h = 1, n = 0, k = 0;
  const paume = { g: at(-.105, -.186, .413), ax: dir(-.9, 0, .3), dn: dir(.30, .62, .62), ouv: .8 };
  Q.mainsScene = dt => { n += dt; const H = nor(peint.map((v, i) => lerp(v, trempe[i], h))), q = [p[0] + r[0] * .0012 * sin(n * 1.7), p[1] + .0016 * sin(n * 1.3), p[2] + r[2] * .0012 * sin(n * 1.7)]; pi.pose(q[0], q[1], q[2], atan2(H[0], H[2]), asin(-H[1])); mo.pose(S[0], S[1], S[2], a + .35, .72, 0); return { d: { g: q.map((v, i) => v + H[i] * .160), ax: H.map(v => -v), dn: doigts }, g: paume }; };
  const va = (b, s, w, arc = 0) => { const c = p.slice(), h0 = h; return Q.anime(s, u => { h = lerp(h0, w, u); p = c.map((v, i) => lerp(v, b[i], u) - f[i] * arc * sin(PI * u) + (i === 1 ? arc * .4 * sin(PI * u) : 0)); }); }, sort = o => [o[0] - f[0] * .003, o[1], o[2] - f[2] * .003];
  Q.but(txt); for (const s of [-1, 1]) {
    await Q.toc('Peindre', 'main'); Q.but(null); await va(noir, .40, 1, .03); await Q.attend(.16);
    const L = [-1, -.5, 0, .5, 1.05].map(t => sort(T.oeil(s, t * .0168, .0084 * max(0, 1 - t * t)))), O = sort(T.oeil(s, 0, .001)), Y = T.u.uYeux.value, c = s < 0 ? 'x' : 'y'; await va(L[0], .50, 0, .05); Q.J.son('plume'); let dit = 0;
    await Q.anime(2.1, u => {
      Y[c] = u; if (u < .46) { const t = u / .46 * 4, i = min(3, Math.floor(t)), e = t - i; p = L[i].map((v, j) => lerp(v, L[i + 1][j], e)); }
      else if (u < .58) { const e = (u - .46) / .12; p = L[4].map((v, j) => lerp(v, O[j], e) - f[j] * .012 * sin(PI * e)); if (!dit++) Q.J.son('plume'); }
      else { const e = (u - .58) / .42, t = e * 11, R = .0046 * T.k * (1 - e * .6); p = [O[0] + r[0] * cos(t) * R, O[1] + sin(t) * R, O[2] + r[2] * cos(t) * R]; }
    }, false); await va(rep, .45, 1, .03); if (!k++) entre?.();
  }
  await Q.anime(.4, u => { p = rep.map((v, i) => v - (i === 1 ? .5 * u * u : 0)); }); Q.mainsScene = null; Q.jette(pi); Q.jette(mo);
}
