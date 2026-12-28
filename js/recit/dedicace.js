import * as THREE from 'three';
import { litMaterial, G } from '../gfx/pipeline.js';
import { T as TX } from '../gfx/materials.js';
import { Mason, frame, MAT } from '../arch/builder.js';
import { Decor, PORTES } from '../arch/portails.js';
import { beam } from '../arch/roof.js';
import { WM, pole } from '../world/works.js';
import { freeCraft, freeStone } from '../world/pool.js';
import { Marque } from './objets.js';
import { devant } from './gestes.js';
import { DOIGT } from './doigt.js';
import { clamp, damp, lerp } from '../core/util.js';
const { PI, sin, cos, hypot, atan2, max, min, abs, floor, random } = Math, TAU = PI * 2;

// Le jour de la dédicace : douze croix rouges et leurs chandelles, deux bandes de cendre où l'évêque écrit toutes
// les lettres, la dalle du vieux maître, et la grande porte qu'on ouvre du dedans.

// ── Les lettres ───────────────────────────────────────────────────────────────
const arc = (cx, cy, rx, ry, a0, a1, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const a = lerp(a0, a1, i / n) * PI / 180; return [cx + rx * cos(a), cy + ry * sin(a)]; });
/** Vingt-trois lettres au trait, comme on les trace du doigt : hauteur 1, axe au milieu. Ni J, ni U, ni W : le siècle s'en passe. */
export const TRAITS = {
  A: [[[-.33, 0], [0, 1]], [[0, 1], [.33, 0]], [[-.21, .35], [.21, .35]]],
  B: [[[-.24, 1], [-.24, 0]], [[-.24, 1], [-.02, 1], ...arc(-.02, .76, .25, .24, 90, -90), [-.24, .52]], [[-.24, .52], [0, .52], ...arc(0, .26, .30, .26, 90, -90), [-.24, 0]]],
  C: [arc(.06, .5, .40, .5, 48, 312, 22)],
  D: [[[-.26, 1], [-.26, 0]], [[-.26, 1], [-.08, 1], ...arc(-.08, .5, .42, .5, 90, -90, 18), [-.26, 0]]],
  E: [[[-.22, 1], [-.22, 0]], [[-.22, 1], [.26, 1]], [[-.22, .52], [.18, .52]], [[-.22, 0], [.28, 0]]],
  F: [[[-.22, 1], [-.22, 0]], [[-.22, 1], [.28, 1]], [[-.22, .52], [.18, .52]]],
  G: [arc(.04, .5, .40, .5, 48, 330, 22), [[.39, .06], [.39, .44], [.12, .44]]],
  H: [[[-.28, 1], [-.28, 0]], [[.28, 1], [.28, 0]], [[-.28, .52], [.28, .52]]],
  I: [[[0, 1], [0, 0]], [[-.10, 1], [.10, 1]], [[-.10, 0], [.10, 0]]],
  K: [[[-.24, 1], [-.24, 0]], [[.28, 1], [-.24, .44]], [[-.08, .60], [.31, 0]]],
  L: [[[-.22, 1], [-.22, 0], [.28, 0]]],
  M: [[[-.36, 0], [-.27, 1]], [[-.27, 1], [0, .22]], [[0, .22], [.27, 1]], [[.27, 1], [.36, 0]]],
  N: [[[-.28, 0], [-.28, 1]], [[-.28, 1], [.28, 0]], [[.28, 0], [.28, 1]]],
  O: [arc(0, .5, .42, .5, 90, 450, 30)],
  P: [[[-.22, 1], [-.22, 0]], [[-.22, 1], [0, 1], ...arc(0, .74, .27, .26, 90, -90), [-.22, .48]]],
  Q: [arc(0, .5, .42, .5, 90, 450, 30), [[.10, .22], [.42, -.08]]],
  R: [[[-.24, 1], [-.24, 0]], [[-.24, 1], [-.02, 1], ...arc(-.02, .75, .26, .25, 90, -90), [-.24, .50]], [[-.02, .50], [.30, 0]]],
  S: [[...arc(0, .75, .25, .25, 30, 270, 16), ...arc(0, .25, .27, .25, 90, -150, 16)]],
  T: [[[-.34, 1], [.34, 1]], [[0, 1], [0, 0]]],
  V: [[[-.33, 1], [0, 0]], [[0, 0], [.33, 1]]],
  X: [[[-.32, 1], [.32, 0]], [[.32, 1], [-.32, 0]]],
  Y: [[[-.33, 1], [0, .48]], [[.33, 1], [0, .48]], [[0, .48], [0, 0]]],
  Z: [[[-.29, 1], [.29, 1], [-.29, 0], [.29, 0]]],
};
export const ALPHABET = Object.keys(TRAITS);
const long = l => { let s = 0; for (let i = 1; i < l.length; i++) s += hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); return s; };
/** Où est le doigt quand la lettre est tracée à la part k ; leve : il passe d'un trait à l'autre. */
export function doigtSur(c, k) {
  const L = TRAITS[c], T = L.map(long), saut = .16, tot = T.reduce((a, b) => a + b, 0) + saut * (L.length - 1); let s = clamp(k) * tot;
  for (let i = 0; i < L.length; i++) { if (s <= T[i] || i === L.length - 1 && s <= T[i] + 1e-6) { let q = min(s, T[i]); for (let j = 1; j < L[i].length; j++) { const a = L[i][j - 1], b = L[i][j], d = hypot(b[0] - a[0], b[1] - a[1]); if (q <= d || j === L[i].length - 1) { const f = d ? min(1, q / d) : 0; return { u: lerp(a[0], b[0], f), v: lerp(a[1], b[1], f), leve: 0 }; } q -= d; } } s -= T[i]; if (s < saut && i < L.length - 1) { const a = L[i][L[i].length - 1], b = L[i + 1][0], f = s / saut; return { u: lerp(a[0], b[0], f), v: lerp(a[1], b[1], f), leve: sin(f * PI) }; } s -= saut; }
  const l = L[L.length - 1], p = l[l.length - 1]; return { u: p[0], v: p[1], leve: 0 };
}
/** Les traits d'un mot couché ou gravé, pour Marque. h : hauteur des lettres ; le mot est centré sur o. */
export function ecrit(mot, h, { pas = .86, x = 0, y = 0 } = {}) { const n = mot.length, L = []; [...mot].forEach((c, i) => { const X = x + (i - (n - 1) / 2) * pas * h; for (const l of TRAITS[c] || []) L.push(l.map(p => [X + p[0] * h, y + p[1] * h])); }); return L; }

// Planche des lettres : dans chaque case, à quel moment le trait passe (rouge) et à quelle distance il est (vert).
const CASE = 96, COL = 6, LIG = 4, PORTE = .20, planches = new WeakMap();
function planche(M) {
  let t = planches.get(M.P); if (t) return t; const W = CASE * COL, H = CASE * LIG, D = new Uint8Array(W * H * 4);
  ALPHABET.forEach((c, n) => {
    const L = TRAITS[c], T = L.map(long), saut = .16, tot = T.reduce((a, b) => a + b, 0) + saut * (L.length - 1), S = []; let s0 = 0; L.forEach((l, i) => { let s = s0; for (let j = 1; j < l.length; j++) { const a = l[j - 1], b = l[j], d = hypot(b[0] - a[0], b[1] - a[1]); S.push([a[0], a[1], b[0] - a[0], b[1] - a[1], d * d || 1e-9, s / tot, d / tot]); s += d; } s0 += T[i] + saut; });
    const cx = n % COL * CASE, cy = floor(n / COL) * CASE;
    for (let y = 0; y < CASE; y++) for (let x = 0; x < CASE; x++) { const u = ((x + .5) / CASE - .5) * 1.4, v = (y + .5) / CASE * 1.4 - .2; let d = 9, k = 1; for (const q of S) { const f = clamp(((u - q[0]) * q[2] + (v - q[1]) * q[3]) / q[4]), e = hypot(u - q[0] - q[2] * f, v - q[1] - q[3] * f); if (e < d) { d = e; k = q[5] + q[6] * f; } } const o = ((cy + y) * W + cx + x) * 4; D[o] = k * 250; D[o + 1] = min(1, d / PORTE) * 255; D[o + 3] = 255; }
  });
  t = new THREE.DataTexture(D, W, H); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; planches.set(M.P, t); return t;
}

/**
 * Une bande de cendre sur le dallage. De A vers B, le mot est écrit une lettre par pas, debout pour qui marche de A vers B
 * (ligne : couché en travers, pour qui le lit de face). verse : longueur versée ; k : nombre de lettres écrites.
 */
export class Cendre {
  constructor(M, A, B, mot, { w = 1.32, y = .007, ligne = 0, h = .98, trait = .080, plein = 0 } = {}) {
    const dx = B[0] - A[0], dz = B[1] - A[1], l = this.long = hypot(dx, dz), e = [dx / l, dz / l], n = [e[1], -e[0]], P = [], U = [], I = []; this.A = A; this.e = e; this.n = n; this.mot = mot; this.pas = l / mot.length; this.ligne = ligne; this.h = h; this.y = y; // n : à gauche quand on va de A vers B
    const N = max(1, Math.ceil(l / 2)); for (let i = 0; i <= N; i++) for (const t of [-1, 1]) { const s = i / N * l; P.push(A[0] + e[0] * s + n[0] * t * w / 2, y, A[1] + e[1] * s + n[1] * t * w / 2); U.push(s, t * w / 2); } for (let i = 0; i < N; i++) { const k = i * 2; I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
    const idx = new Float32Array(16).fill(-1); [...mot].slice(0, 16).forEach((c, i) => { idx[i] = ALPHABET.indexOf(c); });
    this.u = { uV: { value: plein ? 1e3 : 0 }, uK: { value: 0 }, uM: { value: new THREE.Vector4(l, w, this.pas, mot.length) }, uH: { value: new THREE.Vector3(h, trait, ligne) }, uI: { value: idx }, uB: { value: new THREE.Vector4(e[0], e[1], n[0], n[1]) }, uS: { value: new THREE.Vector2(-1, 0) } };
    const mat = litMaterial({ name: 'cendre', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6, uniforms: { tNoise: TX.noise, tAlpha: { value: planche(M) }, ...this.u }, vert: 'in vec3 position;in vec2 uv;out vec3 vP;out vec2 vU;void main(){vP=position;vU=uv;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}', frag: /* glsl */`in vec3 vP;in vec2 vU;uniform sampler2D tNoise,tAlpha;uniform float uV,uK,uI[16];uniform vec4 uM,uB;uniform vec3 uH;uniform vec2 uS;
float haut(vec2 s){float e=0.,r=clamp(floor(s.x/uM.z),0.,uM.w-1.);int i=int(r);float g=uI[i];if(g<0.)return 0.;vec2 c=vec2(s.x-(r+.5)*uM.z,s.y);vec2 q=uH.z>.5?vec2(c.x,c.y+uH.x*.5):vec2(-c.y,c.x+uH.x*.5);q/=uH.x;vec2 t=vec2(q.x/1.4+.5,(q.y+.2)/1.4);if(t.x<.01||t.x>.99||t.y<.01||t.y>.99)return 0.;vec4 a=textureLod(tAlpha,(vec2(mod(g,${COL}.),floor(g/${COL}.))+t)/vec2(${COL}.,${LIG}.),0.);if(a.x*1.02>clamp(uK-r,0.,1.)*1.03)return 0.;float d=a.y*${PORTE.toFixed(2)}/uH.y;return d<1.?-1.+d*d*.9:.42*exp(-(d-1.)*(d-1.)*7.);}
void main(){vec4 n=texture(tNoise,vP.xz*.71),m=texture(tNoise,vP.xz*3.9),f=texture(tNoise,vP.xz*13.);float b=abs(vU.y)/(uM.y*.5),j=b+(n.x-.5)*.34+(m.y-.5)*.22;float bo=min(vU.x,uM.x-vU.x)/.22;if(j>.92||bo+(m.x-.5)*.8<.18||(uV<0.?uM.x-vU.x:vU.x)>abs(uV)+(m.x-.5)*.35)discard;float h=haut(vU);if(h<-.50+(f.x-.5)*.34)discard;float mince=smoothstep(.62,.92,j);if(f.y<mince*.62)discard;
vec2 E=vec2(.012,0.);float hx=haut(vU+E.xy)-haut(vU-E.xy),hy=haut(vU+E.yx)-haut(vU-E.yx);vec2 r=vec2(hx,hy)*.42+(m.xy-.5)*.34+(f.xy-.5)*.30;Surf s;s.P=vP;s.Ng=vec3(0.,1.,0.);s.N=normalize(vec3(-r.x*uB.x-r.y*uB.z,1.,-r.x*uB.y-r.y*uB.w));s.V=normalize(cameraPosition-vP);s.alb=mix(vec3(.50,.485,.46),vec3(.80,.785,.755),smoothstep(.22,.62,n.y*.45+m.z*.55))*(.90+.20*f.z)*(1.+.22*max(h,0.))*(1.+uS.y*(1.-smoothstep(.34,.64,abs(vU.x/uM.z-.5-uS.x))));s.rough=.98;s.f0=.02;s.metal=0.;s.ao=1.-.35*smoothstep(0.,-.42,h);s.trans=0.;s.emis=vec3(0.);vec4 c=shade(s);c.rgb=applyFog(c.rgb,vP);oCol=c;}` });
    const o = this.m = new THREE.Mesh(g, mat); o.matrixAutoUpdate = false; o.matrixWorldAutoUpdate = false; g.computeBoundingSphere(); o.ws = g.boundingSphere; M.P.add(o, {}); this.M = M;
  }
  /** Milieu de la i-ème lettre, au sol. */
  lettre(i) { const s = (i + .5) * this.pas; return [this.A[0] + this.e[0] * s, this.A[1] + this.e[1] * s]; }
  /** Un point de la i-ème lettre : u à droite, v vers le haut de la lettre, de 0 à 1. */
  point(i, u, v) { const [x, z] = this.lettre(i), a = u * this.h, b = (v - .5) * this.h, { e, n } = this; return this.ligne ? [x + e[0] * a + n[0] * b, this.y, z + e[1] * a + n[1] * b] : [x + e[0] * b - n[0] * a, this.y, z + e[1] * b - n[1] * a]; }
  /** Longueur versée depuis A ; négative : depuis B. */
  verse(s) { this.u.uV.value = s; return this; }
  lettres(k) { this.u.uK.value = k; return this; }
  /** Éclaircit la lettre qu'on regarde (-1 : aucune). */
  vise(i, v = .5) { this.u.uS.value.set(i, i < 0 ? 0 : v); return this; }
  montre(b) { this.m.visible = b; return this; }
  ote() { this.M.P.remove(this.m); this.m.geometry.dispose(); this.mort = true; }
}

// ── Les croix et leurs chandelles ─────────────────────────────────────────────
/** Rayon du cercle de la croix, hauteur de son milieu, et place de la flamme devant elle. */
export const RC = .27, YC = 1.74, FL = [-.165, .175];
/**
 * Une croix peinte sur son rond de chaux. o : milieu, contre le mur ; n : sens du mur, vers l'église.
 * k : le cercle (0 à 1, puis le second de 1 à 2) ; a : les quatre arcs (0 à 4) ; f : les quatre bras remplis (0 à 4).
 */
export class Croix {
  constructor(M, o, n, { fini = 1, seed = 0 } = {}) {
    const d = [n[1], -n[0]], R = RC * 1.34, P = [], U = []; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(o[0] + d[0] * u * R + n[0] * .006, o[1] + v * R, o[2] + d[1] * u * R + n[1] * .006); U.push(u * 1.34, v * 1.34); } this.o = o; this.n = n; this.d = d;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.u = { uE: { value: new THREE.Vector4(fini ? 2 : 0, fini ? 4 : 0, fini ? 4 : 0, 0) }, uN: { value: new THREE.Vector3(n[0], 0, n[1]) }, uS: { value: seed } };
    const mat = litMaterial({ name: 'croix', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, uniforms: { tNoise: TX.noise, ...this.u }, vert: 'in vec3 position;in vec2 uv;out vec3 vP;out vec2 vU;void main(){vP=position;vU=uv;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}', frag: /* glsl */`in vec3 vP;in vec2 vU;uniform sampler2D tNoise;uniform vec4 uE;uniform vec3 uN;uniform float uS;
void main(){vec2 q=vU,w=q*.27+uS*.37;float r=length(q);vec4 n=texture(tNoise,w*1.9),m=texture(tNoise,w*6.7),g=grain(PIERRE,w*1.6);float bo=1.24+(n.x-.5)*.16+(m.y-.5)*.07;if(r>bo)discard;if(m.z<smoothstep(bo-.16,bo,r)*.62)discard;
float L=.030,li=0.,a=fract(atan(q.x,q.y)/6.2831853+1.);if(a<uE.x)li=1.-smoothstep(L*.55,L,abs(r-1.)+(m.x-.5)*.016);if(a<uE.x-1.)li=max(li,1.-smoothstep(L*.40,L*.8,abs(r-1.125)+(m.x-.5)*.014));
float de=step(r,.985);for(int i=0;i<4;i++){float x=float(i)*1.5707963+.7853982;vec2 c=vec2(sin(x),cos(x)),d=q-c;float l=length(d),t=(atan(-c.x*d.y+c.y*d.x,-dot(c,d))+1.32)/2.64;de*=smoothstep(.612,.628,l+(m.x-.5)*.012);if(r<1.&&t<clamp(uE.y-float(i),0.,1.))li=max(li,1.-smoothstep(L*.5,L*.92,abs(l-.62)+(m.x-.5)*.014));}
int p=abs(q.y)>abs(q.x)?(q.y>0.?0:2):(q.x>0.?1:3);float f=clamp(uE.z-float(p),0.,1.),pe=de*smoothstep(.0,.05,f*1.22-r+(m.w-.5)*.12+(texture(tNoise,(p%2==0?w.yx:w.xy)*vec2(1.5,17.)).x-.5)*.20);
vec3 cx=vec3(.80,.745,.62)*(.84+.26*m.x)*(.9+.2*n.y),ro=vec3(.46,.070,.030)*(.70+.5*m.y)*(.86+.28*g.w);float e=max(li,pe)*(.90+.10*m.z);Surf s;s.P=vP;s.Ng=uN;s.V=normalize(cameraPosition-vP);s.N=normalize(uN+vec3(uN.z,0.,-uN.x)*(m.x-.5)*.22+vec3(0.,1.,0.)*(m.y-.5)*.22);s.alb=mix(cx,ro,e);s.rough=.94;s.f0=.03;s.metal=0.;s.ao=1.;s.trans=0.;float y=q.y+.55;s.emis=s.alb*vec3(1.,.55,.23)*uE.w*1.5/(.42+q.x*q.x+y*y);vec4 c=shade(s);c.rgb=applyFog(c.rgb,vP);oCol=c;}` });
    const m = this.m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false; g.computeBoundingSphere(); m.ws = g.boundingSphere; M.P.add(m, {}); this.M = M;
  }
  cercle(k) { this.u.uE.value.x = k; return this; }
  arcs(k) { this.u.uE.value.y = k; return this; }
  rouge(k) { this.u.uE.value.z = k; return this; }
  lueur(k) { this.u.uE.value.w = k; return this; }
  /** Un point du mur, en rayons de croix. */
  point(u, v, e = 0) { return [this.o[0] + this.d[0] * u * RC + this.n[0] * e, this.o[1] + v * RC, this.o[2] + this.d[1] * u * RC + this.n[1] * e]; }
  montre(b) { this.m.visible = b; return this; }
  ote() { this.M.P.remove(this.m); this.m.geometry.dispose(); this.mort = true; }
}
const st = L => L.map((p, i) => { const a = L[max(0, i - 1)], b = L[min(L.length - 1, i + 1)], x = b[0] - a[0], y = b[1] - a[1], l = hypot(x, y) || 1; return [p[0], p[1], y / l, -x / l]; });
const fait = (seed, f) => { const b = new Mason(seed); b.f = frame(0, 0, 0); f(b); const g = b.finish(); return g.done || g.geo; }, GEO = {};
/** Le bras de fer sous la croix, et sa chandelle neuve. Origine au milieu de la croix, +z vers l'église. */
const bras = () => GEO.b ||= fait(8810, b => {
  const F = WM.IRON; b.stone(1, F); b.box(-.028, .028, -.50, -.385, 0, .010, [0, 0, 0, 0, 0, 0]); const L = [[-.475, .008], [-.470, .060], [-.445, .110], [-.400, .150], [-.345, FL[1]]]; for (let i = 1; i < L.length; i++) pole(b, [0, L[i - 1][0], L[i - 1][1]], [0, L[i][0], L[i][1]], .0085, .0080, 1, F, 6, i === L.length - 1); pole(b, [0, -.400, .008], [0, -.415, .125], .006, .006, 1, F, 5);
  const v = Array.from({ length: 11 }, (_, i) => { const a = -PI / 2 + i / 10 * 1.6 * PI, r = .034 * (1 - i / 14); return [-.440 + r * sin(a) + .02, .050 + r * cos(a)]; }); for (let i = 1; i < v.length; i++) pole(b, [0, v[i - 1][0], v[i - 1][1]], [0, v[i][0], v[i][1]], .0055, .0052, 1, F, 5);
  const q = b.f; b.f = frame(0, FL[1], 0, -.345); b.stone(1, F); b.lathe(0, 0, [st([[.001, 0], [.046, .005], [.053, .019]]), st([[.053, .019], [.044, .013], [.017, .011]])], { n: 14, g: 0 }); b.stone(1, WM.CLOTH); b.lathe(0, 0, [st([[.0180, .010], [.0165, .09], [.0150, .165]]), [[.0150, .165, 0, 1], [.001, .160, 0, 1]]], { n: 11, g: 0 }); b.lathe(.011, .009, [st([[.004, .03], [.0058, .09], [.003, .15]])], { n: 6, g: 0 }); b.stone(1, WM.HIDE); pole(b, [0, .160, 0], [.002, .180, 0], .0016, .0012, 1, WM.HIDE, 4); b.f = q;
});
/** Un chandelier de fer sur pied, sa chandelle à hauteur de visage. */
const PIED = 1.34, pied = () => GEO.p ||= fait(8811, b => {
  const F = WM.IRON; for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + .3, c = cos(a), s = sin(a), L = [[.012, .34], [.075, .25], [.125, .11], [.185, .030], [.225, .012], [.250, .030]]; for (let j = 1; j < L.length; j++) pole(b, [c * L[j - 1][0], L[j - 1][1], s * L[j - 1][0]], [c * L[j][0], L[j][1], s * L[j][0]], .0095, .0090, 1, F, 6, j === L.length - 1); }
  b.stone(1, F); b.lathe(0, 0, [st([[.0125, .30], [.0120, .54], [.0225, .565], [.0225, .585], [.0120, .610], [.0112, .92], [.0205, .945], [.0205, .962], [.0110, .985], [.0105, PIED - .195]]), st([[.0105, PIED - .195], [.056, PIED - .188], [.064, PIED - .170]]), st([[.064, PIED - .170], [.054, PIED - .176], [.018, PIED - .179]])], { n: 12, g: 0 }); b.stone(1, WM.CLOTH); b.lathe(0, 0, [st([[.0200, PIED - .180], [.0180, PIED - .09], [.0165, PIED - .020]]), [[.0165, PIED - .020, 0, 1], [.001, PIED - .026, 0, 1]]], { n: 11, g: 0 }); b.lathe(.012, .010, [st([[.004, PIED - .15], [.0062, PIED - .09], [.003, PIED - .03]])], { n: 6, g: 0 }); b.stone(1, WM.HIDE); pole(b, [0, PIED - .025, 0], [.002, PIED - .004, 0], .0016, .0012, 1, WM.HIDE, 4);
});
/** Un bout de chandelle dans sa coupelle de terre, à poser par terre. */
const LUMIGNON = .135, lumignon = () => GEO.lu ||= fait(8813, b => { b.stone(1, WM.EARTH); b.lathe(0, 0, [st([[.034, 0], [.058, .010], [.066, .028]]), st([[.066, .028], [.058, .024], [.020, .012]])], { n: 14, g: 0 }); b.stone(1, WM.CLOTH); b.lathe(0, 0, [st([[.0190, .012], [.0180, .07], [.0165, LUMIGNON - .018]]), [[.0165, LUMIGNON - .018, 0, 1], [.001, LUMIGNON - .024, 0, 1]]], { n: 10, g: 0 }); b.stone(1, WM.HIDE); pole(b, [0, LUMIGNON - .024, 0], [.0015, LUMIGNON - .003, 0], .0016, .0012, 1, WM.HIDE, 4); });
/** Le cierge qu'on porte à la main. */
const cierge = () => GEO.c ||= fait(8812, b => { b.stone(1, WM.CLOTH); b.lathe(0, 0, [[[.001, -.12, 0, -1], [.0125, -.12, 0, -1]], st([[.0125, -.12], [.0118, .10], [.0100, .30]]), [[.0100, .30, 0, 1], [.001, .296, 0, 1]]], { n: 10, g: 0 }); b.lathe(.0085, .003, [st([[.003, .12], [.0050, .20], [.003, .29]])], { n: 6, g: 0 }); b.stone(1, WM.HIDE); pole(b, [0, .296, 0], [.002, .318, 0], .0016, .0012, 1, WM.HIDE, 4); });
const TENUE_CIERGE = { p: [.20, -.27, .50], r: [.10, 0, -.06], d: { g: [0, -.03, 0], ax: [0, 1, 0] } }, V = new THREE.Vector3();

/** Toutes les chandelles de l'église, et le cierge du joueur : les flammes, et la lumière des plus proches. */
export class Chandelles {
  /** nb : combien de flammes éclairent la pierre à la fois ; nuit : l'œil fait au noir voit plus loin (1 à 10). */
  constructor(Q) { this.Q = Q; this.L = []; this.main = null; this.vent = 0; this.arret = Q.chaque(dt => this.pas(dt)); Q.suit(this); }
  /** Une croix finie (ou à peindre) et sa chandelle. mur : [x, z] du milieu, contre le mur ; n : vers l'église. */
  croix(cle, [x, z], n, { fini = 1, bras: b = 1, y = YC, allumee = 0 } = {}) {
    const Q = this.Q, c = Q.suit(new Croix(Q.M, [x, y, z], n, { fini, seed: this.L.length + 1 })), l = { cle, c, x, y, z, n, k: allumee, v: allumee, f: 0, t: random() * 9, p: [x + n[0] * FL[1], y + FL[0], z + n[1] * FL[1]] }; if (b) this.bras(l); this.L.push(l); return l;
  }
  /** Un chandelier sur pied, allumé. f : ce qu'il donne de lumière (davantage en plein jour, où l'œil est moins ouvert). */
  pied(cle, x, z, { f = 1, a = 0, k = 1 } = {}) { const Q = this.Q, o = Q.chose(pied(), freeCraft()).pose(x, 0, z, a), l = { cle, c: { lueur() { } }, o, x, y: PIED, z, n: [0, 0], k, v: k, f: 0, t: random() * 9, p: [x, PIED - .004, z], jamais: 1, e: f }; o.d = [.14, .6, .14]; this.L.push(l); return l; }
  /** Une petite chandelle posée par terre. */
  sol(cle, x, z, { f = 1, k = 1, y = 0 } = {}) { const Q = this.Q, o = Q.chose(lumignon(), freeCraft()).pose(x, y, z, random() * 6), l = { cle, c: { lueur() { } }, o, x, y: y + LUMIGNON, z, n: [0, 0], k, v: 0, f: 0, t: random() * 9, p: [x, y + LUMIGNON, z], jamais: 1, e: f }; this.L.push(l); return l; }
  bras(l) { l.b = this.Q.chose(bras(), freeCraft()).pose(l.x, l.y, l.z, atan2(l.n[0], l.n[1])); return l; }
  de(cle) { return this.L.find(l => l.cle === cle); }
  /** Quelqu'un marche avec un cierge allumé : sa flamme le suit. */
  porteur(A, oui = true) { this.gens = (this.gens || []).filter(q => q !== A); A.outil = oui ? 'CANDLE' : 0; A.geste = oui ? 'veille' : 'repos'; if (!A.route) A.prend(); if (oui) { A.feu ||= { c: { lueur() { } }, p: [0, 0, 0], k: 1, v: 1, f: 0, e: .85 }; this.gens.push(A); } return A; }
  allume(l, k = 1) { l.k = k; return this; }
  tout(k = 1, net = false) { for (const l of this.L) if (!l.jamais) { l.k = k; if (net) l.v = k; } return this; }
  /** Donne au joueur un cierge allumé (ou le lui reprend). */
  porte(b) { const Q = this.Q; if (b) { const c = this.main = Q.chose(cierge(), freeCraft()); c.tenue = TENUE_CIERGE; c.feu = 1; Q.tient(c); } else if (this.main) { if (Q.tenu === this.main) Q.lache(); Q.jette(this.main); this.main = null; } return this.main; }
  /** Où brûle le cierge du joueur. */
  bout(h = .316) { const e = this.main.m.matrixWorld.elements; return [e[4] * h + e[12], e[5] * h + e[13], e[6] * h + e[14]]; }
  pas(dt) {
    const Q = this.Q, M = Q.M, U = G.uBout.value, C = M.P.camera.position, B = [], P = [], N = this.nb || 5, F = this.nuit || 1, fx = -sin(Q.Ma.a), fz = -cos(Q.Ma.a); let n = 0;
    if (this.main && this.main.feu > .02) { const p = this.main.tenu || this.main.libre ? this.bout() : null; if (p) { const k = this.main.feu; U[n++].set(p[0], p[1] + .04, p[2], .95 * k); B.push([p[0] + this.vent * .01, p[1], p[2], .046 * k * (.94 + random() * .12), 0]); } }
    for (const l of this.L) { l.v = damp(l.v, l.k, l.k > l.v ? 3.2 : 5, dt); l.t += dt; if (l.v > .02) { const w = l.vent || 0, k = l.v * (l.gene ?? 1); B.push([l.p[0] + w * .02 * l.n[1], l.p[1] - .002 - abs(w) * .004, l.p[2] - w * .02 * l.n[0], .054 * k * (1 - .4 * abs(w)) * (.95 + random() * .10), 0]); l.d = V.set(...l.p).distanceTo(C); B[B.length - 1][3] *= 1 + max(0, l.d - 5) * .055 * (.6 + .4 * F ** .5); /* de loin, dans le noir, l'œil grossit les flammes */ P.push(l); } else l.f = 0; }
    for (const A of this.gens || []) if (A.p.fade > .3) { const l = A.feu, q = A.p, c = cos(q.a), s = sin(q.a), x = q.x + (.30 * s - .07 * c) * q.s, z = q.z + (.30 * c + .07 * s) * q.s, y = q.y + 1.435 * q.s; l.p[0] = x; l.p[1] = y - .03; l.p[2] = z; l.d = V.set(x, y, z).distanceTo(C); B.push([x, y - .022, z, .046 * (.94 + random() * .12) * (1 + max(0, l.d - 5) * .055), 0]); P.push(l); }
    for (const l of P) if (l.d > 9 && (l.p[0] - C.x) * fx + (l.p[2] - C.z) * fz < 0) l.d *= 2.6; /* loin derrière soi, une flamme n'éclaire rien de ce qu'on voit */ P.sort((a, b) => a.d - b.d); const m = N - n; P.forEach((l, i) => { const v = i < m ? 1 : 0; l.f = damp(l.f, v, v ? 2.6 : 9, dt); l.c.lueur(l.v * (l.gene ?? 1) * (1 - l.f) * .9 * F); }); for (const l of P) { if (n >= N) break; if (l.f > .03) U[n++].set(l.p[0], l.p[1] + .045, l.p[2], 1.05 * F * (l.e || 1) * l.f * l.v * (l.gene ?? 1)); } for (; n < U.length; n++) U[n].w = 0;
    M.brasier = this.autres ? B.concat(this.autres) : B; M.tf = 0;
  }
  ote() { this.arret?.(); for (const b of G.uBout.value) b.w = 0; this.Q.M.brasier = null; this.mort = true; }
}

// ── La dalle du vieux maître ──────────────────────────────────────────────────
const pierreDalle = () => GEO.d ||= fait(8820, b => { b.stone(0, MAT.ASHLAR); b.box(-.56, .56, -.03, .012, -1.12, 1.12, [0, 0, 0, 0, 0, 0]); });
/** Posée à plat dans le dallage, elle se lit debout, au bout, en regardant vers a. */
export function dalle(Q, x, z, a = PI / 2) {
  const M = Q.M; Q.chose(pierreDalle(), freeStone()).pose(x, 0, z, a); const h = [sin(a), 0, cos(a)], d = [-cos(a), 0, sin(a)], o = [x, .0135, z], n = [0, 1, 0], L = [];
  for (const e of [.50, .465]) { const f = 1.06 - (.50 - e); L.push([[-e, -f], [e, -f], [e, f], [-e, f], [-e, -f]]); } L.push(...ecrit('ICI·DORT', .125, { y: .80 }), ...ecrit('LE·MAITRE', .125, { y: .60, pas: .80 }), ...ecrit('IL·DISAIT', .105, { y: -.72, pas: .84 }), ...ecrit('DEMAIN', .150, { y: -.96, pas: .86 }));
  { const y = .44; L.push([[0, y], [-.235, -.42]], [[.018, y - .02], [.255, -.42]], arc(0, y + .035, .038, .038, 0, 360, 12), [[-.105, .055], ...arc(0, .44, .40, .40, 254.8, 285.2, 6), [.112, .055]]); } // le compas ouvert
  L.push([[-.36, -.50], [-.36, .30]], [[-.36, -.50], [.36, -.50]], [[-.32, -.46], [-.32, .30], [-.36, .30]], [[-.32, -.46], [.36, -.46], [.36, -.50]]); // l'équerre
  Q.suit(new Marque(M, L, o, d, n, .0085, h)); return { x, z, a };
}
/** Le drap jeté sur la dalle, tant qu'elle n'est pas montrée. */
export const drap = (Q, x, z, a) => Q.chose(GEO.drap ||= fait(8822, b => {
  b.stone(1, WM.CLOTH); const X = .74, Z = 1.32, nx = 22, nz = 34, H = (u, v) => { const e = max(abs(u), abs(v)), pli = .5 + .5 * sin(u * 7 + sin(v * 3.1) * 1.6) * sin(v * 5.3 + u * 2), bo = max(0, 1 - max(0, e - .80) / .20); return .006 + bo * .020 + pli * .016 * (.35 + .65 * bo) + .010 * sin(u * 23 + v * 9) * (1 - bo); }, G = [];
  for (let i = 0; i <= nx; i++) { const L = []; for (let j = 0; j <= nz; j++) { const u = i / nx * 2 - 1, v = j / nz * 2 - 1, e = .02, y = H(u, v), hx = (H(u + e, v) - H(u - e, v)) / (2 * e * X), hz = (H(u, v + e) - H(u, v - e)) / (2 * e * Z), l = hypot(hx, 1, hz), w = 1 + .03 * sin(v * 9 + 2) * abs(u) + .02 * sin(u * 11) * abs(v); L.push(b.v(u * X * w, y, v * Z * w, -hx / l, 1 / l, -hz / l, 1, 1, u * X, v * Z)); } G.push(L); }
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { b.tri(G[i][j], G[i][j + 1], G[i + 1][j], 0); b.tri(G[i + 1][j], G[i][j + 1], G[i + 1][j + 1], 0); }
}), freeCraft()).pose(x, .012, z, a);
/** Un mot gravé dans le dallage, à la place de la cendre. */
export const grave = (Q, C) => { const L = []; [...C.mot].forEach((c, i) => { for (const l of TRAITS[c]) L.push(l.map(p => { const q = C.point(i, p[0], p[1]); return [q[0] - C.A[0], q[2] - C.A[1]]; })); }); return Q.suit(new Marque(Q.M, L, [C.A[0], .0045, C.A[1]], [1, 0, 0], [0, 1, 0], .012, [0, 0, 1])); };

// ── La grande porte ───────────────────────────────────────────────────────────
/** Les deux battants du portail du milieu, et le fléau qui les tient : une barre sur son pivot, qu'on fait tourner d'un quart de tour. ouvre(k) : 0 fermé, 1 grand ouvert. */
export class Portail {
  constructor(Q, { barre = 1, ouvert = 0 } = {}) {
    const M = Q.M, C = PORTES.centre, w = M.plan.D.xF; this.Q = Q; this.x = w + C.z + .57; this.w = w; this.kb = 0; this.cache = (M.B.by['fa-port'] || []).filter(i => i.p.key === 'vantC'); for (const i of this.cache) { i.m.visible = false; i.cache = 1; }
    this.V = [0, 1].map(k => { const g = GEO['v' + k] ||= (q => q.done || q.geo)(Decor.vantaux(C, { seul: k }).finish()), o = Q.chose(g, freeCraft()); o.k = k; o.murs = true; return o; }); this.garde = Q.chaque(() => { for (const i of this.cache) if (i.m.visible) i.m.visible = false; });
    if (barre) {
      this.b = Q.chose(GEO.fleau ||= fait(8830, b => { beam(b, [-1.06, 0, 0], [1.06, 0, 0], .128, .100, 1, WM.OAK); pole(b, [0, 0, -.13], [0, 0, .066], .022, .022, 1, WM.IRON, 10, true); b.stone(1, WM.IRON); b.box(-.055, .055, -.070, .070, .050, .057, [0, 0, 0, 0, 0, 0]); for (const x of [-.98, .98]) { b.stone(1, WM.IRON); b.box(x - .022, x + .022, -.067, .067, -.053, .053, [0, 0, 0, 0, 0, 0]); } }), freeCraft());
      this.cr = [0, 1].map(() => Q.chose(GEO.cran ||= fait(8831, b => { const F = WM.IRON, q = [0, 0, 0, 0, 0, 0]; b.stone(1, F); b.box(-.03, .03, -.17, .10, .027, .036, q); b.stone(1, F); b.box(-.03, .03, -.086, -.069, .030, .224, q); b.stone(1, F); b.box(-.03, .03, -.086, .020, .207, .224, q); }), freeCraft()));
    } this.ouvre(ouvert); Q.suit(this);
  }
  /** Un point du battant j : à lx de son gond, à e devant le bois. Il tourne avec lui. */
  sur(j, lx, y, e = 0) { const o = this.V[j], x = j ? -lx : lx, c = cos(o.aa), s = sin(o.aa); return [this.x + x * c + e * s, y, o.zz - x * s + e * c]; }
  /** Un battant ne s'ouvre pas tout à fait comme l'autre. */
  ouvre(k, j = null) { this.V.forEach((o, i) => { if (j != null && j !== i) return; const s = i ? 1 : -1, C = PORTES.centre; o.ouv = k; o.aa = PI / 2 + s * k * (i ? 1.44 : 1.40); o.zz = -s * (C.w + .055); o.pose(this.x, 0, o.zz, o.aa); }); return this.barre(this.kb); }
  /** Le fléau : 0 en travers des deux battants, 1 debout contre celui du midi. */
  barre(k) { this.kb = k; if (!this.b) return this; const a = this.V[0].aa; this.b.pose(...this.sur(0, 1.685, 1.25, .150), a, 0, k * PI / 2); this.cr[0].pose(...this.sur(1, 1.205, 1.25), this.V[1].aa); this.cr[1].pose(...this.sur(0, .765, 1.25), a, 0, PI); return this; }
  /** Un coup frappé du dehors : la porte sonne, tremble, et lâche sa poussière. */
  heurt(v = 1) { const Q = this.Q, F = Q.M.fx; Q.J.son('heurt'); let t = 0; const f = Q.chaque(dt => { t += dt; if (!this.V[0].ouv0) this.ouvre(max(0, .006 * v * Math.exp(-t * 6) * sin(t * 44))); if (t > .8) { f(); this.ouvre(0); } }); for (let i = 0; i < 3; i++) F.puff(this.x + .5, 4.3 + random() * .7, (i - 1) * 1.1, .75, [.20, .18, .15], [.10, -.75, 0], 2.6); }
  ote() { this.garde?.(); for (const i of this.cache) { i.m.visible = true; i.cache = 0; } this.mort = true; }
}
/** Faire tourner le fléau, puis tirer le battant du midi. fn(k) suit le battant, de 0 à 1. */
export async function ouvrePortail(Q, po, { barre, tire, fn } = {}) {
  const m = Q.Ma; let b = 0, v = 0, k = 0, phase = 0, son = 0; m.fige([po.x + 1.02, 1.60, -.04], [po.x, 1.36, -.04], .9);
  Q.mainsScene = () => {
    if (!phase) { const a = b * PI / 2, s = sin(a), c = cos(a), o = po.sur(0, 1.685, 1.25, .150), g = (r, d) => [o[0] + .055, o[1] + r * s - d * c, o[2] - r * c - d * s]; return { d: { g: g(.60, .012), ax: [0, -s, c], dn: [-.25, c * .97, s * .97] }, g: { g: g(-.44, .012), ax: [0, s, -c], dn: [-.25, c * .97, s * .97] } }; }
    const a = po.V[0].aa - PI / 2, f = [-cos(a), 0, sin(a)], o = po.sur(0, 1.685, 0, .165); return { d: { g: [o[0], 1.50, o[2]], ax: [0, 1, 0], dn: f }, g: { g: [o[0], 1.16, o[2]], ax: [0, 1, 0], dn: f } };
  };
  await Q.attend(1.0); Q.but(barre); await Q.tiens('Tourner', 'main', (dt, on) => { v = damp(v, on ? .62 : b > .02 && b < .75 ? -.35 : 0, 5, dt); b = clamp(b + v * dt); if (b > .08 && !son) { son = 1; Q.J.son('bois'); } po.barre(b); return b >= .999; }); Q.but(null); Q.J.son('choc'); po.barre(1); await Q.attend(.5);
  phase = 1; v = 0; son = 0; await Q.attend(.4); Q.but(tire); await Q.tiens('Tirer', 'main', (dt, on) => { v = damp(v, on ? .40 : 0, 3.2, dt); k = min(1, k + v * dt); if (k - son > .24) { son = k; Q.J.son('grince'); } po.ouvre(k, 0); const e = k * k * (3 - 2 * k); m.fixe.d = .001; m.fixe.p = [po.x + 1.02 + 1.95 * e, 1.60 + .02 * e, -.04 - .10 * e]; m.fixe.v = [po.x - .4 * e, 1.36 + .16 * e, -.04 + .92 * e]; fn?.(k); return k >= 1; }); Q.but(null); Q.J.son('choc'); po.V[0].ouv0 = 1;
  Q.mainsScene = null;
}

// ── Les gestes ────────────────────────────────────────────────────────────────
const brosse = () => GEO.br ||= fait(8840, b => { b.stone(1, WM.HAY); b.tint = 1; pole(b, [0, 0, .004], [0, 0, .042], .0075, .0125, 1, WM.HIDE, 9, true); b.tint = 0; pole(b, [0, 0, .038], [0, 0, .070], .0125, .0118, 1, WM.ROPE, 9, true); pole(b, [0, 0, .062], [0, 0, .290], .0085, .0070, 1, WM.OAK, 9, true); }), clou = () => GEO.cl ||= fait(8841, b => { pole(b, [0, 0, -.03], [0, 0, .055], .003, .0042, 1, WM.IRON, 6); pole(b, [0, 0, .052], [0, 0, .060], .010, .008, 1, WM.IRON, 7, true); });
const norme = h => { const l = hypot(...h) || 1; return h.map(v => v / l); };
/** Tracer une croix au clou et à la corde : le cercle, quatre arcs, puis le rouge. Le regard reste au mur d'un geste à l'autre. */
export class Traceur {
  constructor(Q, l) {
    const c = this.c = l.c, a = this.a = atan2(l.n[0], l.n[1]); this.Q = Q; this.l = l; this.q = devant(Q, l.x, l.y + .02, l.z, .84, { a, h: 1.62, sol: 0, t: 1.0 }); const r = this.r = [cos(a), 0, -sin(a)], f = this.f = [-sin(a), 0, -cos(a)], dir = (u, v, w) => norme([f[0] * w + r[0] * u, v, f[2] * w + r[2] * u]);
    this.H = dir(.50, -.42, -.76); this.doigts = dir(-.35, .72, .60); this.o = Q.chose(brosse(), freeCraft()); this.cl = Q.chose(clou(), freeCraft()); this.cd = Q.corde(.0026, 12); this.P = c.point(1.6, -2.6, .10); this.C = [0, 0]; this.mou = .10; this.lien = 1; this.t = 0;
    Q.mainsScene = dt => { this.t += dt; const { P, H, o } = this; o.pose(P[0], P[1], P[2], atan2(H[0], H[2]), Math.asin(-H[1])); const n = c.point(this.C[0], this.C[1], .010); this.cl.pose(n[0], n[1], n[2], a); this.cl.montre(this.lien > 0); this.cd.montre(this.lien > 0); if (this.lien) this.cd.tend(c.point(this.C[0], this.C[1], .040), P.map((v, i) => v + H[i] * .055), this.mou, () => 0); return { d: { g: P.map((v, i) => v + H[i] * .165), ax: H.map(v => -v), dn: this.doigts } }; };
  }
  /** Mène la brosse vers un point du mur (en rayons), en s secondes. */
  async va(u, v, s = .4, e = .006, arc = .05) { const p0 = this.P.slice(), p1 = this.c.point(u, v, e); await this.Q.anime(s, k => { const h = arc * sin(k * PI); this.P = p0.map((q, i) => lerp(q, p1[i], k) - this.f[i] * h); }); }
  /** Le cercle : on avance tant qu'on tient. fn(k) à chaque pas. */
  async cercle(txt, { s = 5.6, fn } = {}) {
    const Q = this.Q, c = this.c; let k = 0, b = 0; await this.va(0, 1, .7); Q.but(txt); await Q.tiens('Tracer', 'corde', (dt, on) => { this.mou = damp(this.mou, on ? .0012 : .05, 9, dt); if (on) { k = min(1, k + dt / s); if (k - b > .055) { b = k; Q.J.son('plume'); } } const t = k * TAU, w = on ? 0 : .006 * sin(this.t * 2); this.P = c.point(sin(t), cos(t), .006 + w); c.cercle(k); fn?.(k); return k >= 1; }); Q.but(null); c.cercle(1); this.mou = .03; Q.J.son('fini');
  }
  /** Les quatre arcs : le clou passe d'un quart à l'autre. */
  async arcs(txt) {
    const Q = this.Q, c = this.c, A = 1.256; for (let i = 0; i < 4; i++) {
      const x = i * PI / 2 + PI / 4, C = [sin(x), cos(x)], pt = t => { const g = lerp(-A, A, t), d = [-C[0], -C[1]]; return [C[0] + .62 * (d[0] * cos(g) - d[1] * sin(g)), C[1] + .62 * (d[0] * sin(g) + d[1] * cos(g))]; }, C0 = this.C.slice(), p = pt(0); this.va(p[0], p[1], .55, .006, .06); await Q.anime(.5, k => { this.C = [lerp(C0[0], C[0], k), lerp(C0[1], C[1], k)]; }); Q.J.son('pose');
      await Q.attend(.1); if (!i) Q.but(txt); await Q.toc('Tracer', 'corde'); Q.but(null); this.mou = .001; Q.J.son('plume'); await Q.anime(.95, k => { const q = pt(k); this.P = c.point(q[0], q[1], .006); c.arcs(i + k); }, false); c.arcs(i + 1); this.mou = .03;
    } this.lien = 0; await this.va(1.5, -1.1, .4, .08);
  }
  /** Le rouge : un bras de la croix à chaque fois. */
  async rouge(txt) {
    const Q = this.Q, c = this.c; for (let i = 0; i < 4; i++) { const D = [[0, 1], [1, 0], [0, -1], [-1, 0]][i]; if (!i) Q.but(txt); await Q.toc('Peindre', 'main'); Q.but(null); await this.va(D[0] * .1, D[1] * .1, .28); Q.J.son('plume'); let b = 0; await Q.anime(1.0, k => { const z = sin(k * PI * 7) * (.10 + .34 * k), s = .10 + .82 * k; this.P = c.point(D[0] * s + D[1] * z, D[1] * s + D[0] * z, .006); c.rouge(i + k); if (floor(k * 3) !== b) { b = floor(k * 3); Q.J.son('plume'); } }, false); c.rouge(i + 1); }
    this.va(1.7, -2.4, .5, .10, .02); await Q.anime(.9, k => c.cercle(1 + k), false);
  }
  fin(garde) { const Q = this.Q; Q.mainsScene = null; Q.jette(this.o); Q.jette(this.cl); Q.jette(this.cd); if (!garde) Q.Ma.defige(this.q.x + sin(this.a) * .5, this.q.z + cos(this.a) * .5); }
}

const UP = new THREE.Vector3(0, 1, 0), DV = new THREE.Vector3(), QV = new THREE.Quaternion();
/** Mène le cierge à la main : W, l'endroit où porter la flamme ; H, comment il penche (vers la flamme). k va de 0 (tenu devant soi) à 1 (la flamme en W). */
function mene(Q, C, q, a, W, H) {
  const c = C.main, r = [cos(a), -sin(a)], f = [-sin(a), -cos(a)], b = W.map((v, i) => v - H[i] * .325), q1 = QV.setFromUnitVectors(UP, DV.set(...H)).clone(), q2 = new THREE.Quaternion(), qk = new THREE.Quaternion(), rep = [q.x + r[0] * .21 + f[0] * .50, 1.33, q.z + r[1] * .21 + f[1] * .50], o = { k: 0, t: 0 }; c.libre = 1;
  Q.mainsScene = dt => { o.t += dt; const p = [0, 1, 2].map(i => lerp(rep[i], b[i], o.k) + (i === 1 ? .05 * sin(o.k * PI) + .002 * sin(o.t * 1.9) : 0)); qk.slerpQuaternions(q2, q1, o.k); c.oriente(p[0], p[1], p[2], qk); return { d: prisesCierge(c) }; };
  o.va = (k, s) => { const k0 = o.k; return Q.anime(s, v => { o.k = lerp(k0, k, v); }); }; o.fin = (x, z) => { Q.mainsScene = null; c.libre = 0; if (x != null) Q.Ma.defige(x, z); }; return o;
}
/** Passe la flamme du cierge à une chandelle ; prend : c'est la chandelle qui rallume le cierge. d : recul de l'œil. */
export async function allume(Q, C, l, { d = 1.12, h = 1.60, garde = 0, prend = 0, avant } = {}) {
  const a = atan2(l.n[0], l.n[1]), q = devant(Q, l.x, l.y - .04, l.z, d, { a, h, sol: 0, t: .8 }), r = [cos(a), -sin(a)], f = [-sin(a), -cos(a)], H = norme([-r[0] * .42 + f[0] * .30, .80, -r[1] * .42 + f[1] * .30]), o = mene(Q, C, q, a, [l.p[0] + r[0] * .006, l.p[1] + (prend ? .030 : .006), l.p[2] + r[1] * .006], H);
  await Q.attend(.75); await avant?.(o); await o.va(1, .62); await Q.attend(.28); if (prend) Q.anime(.5, k => { C.main.feu = k; }); else C.allume(l); Q.J.son('flambe'); await Q.attend(.6); await o.va(0, .5); if (garde) return { q, o }; o.fin(q.x + sin(a) * .25, q.z + cos(a) * .25); return q;
}
/** Approche la flamme d'un détail du mur, à la lumière rasante. p : le détail ; n : vers l'église. Renvoie de quoi se relever. */
export async function rase(Q, C, p, n, { d = .42, h = p[1] + .16 } = {}) {
  const a = atan2(n[0], n[1]), q = devant(Q, p[0], p[1], p[2], d, { a, h, sol: 0, t: 1.0 }), r = [cos(a), -sin(a)], f = [-sin(a), -cos(a)], o = mene(Q, C, q, a, [p[0] + r[0] * .125 + n[0] * .085, p[1] + .055, p[2] + r[1] * .125 + n[1] * .085], norme([-r[0] * .30 + f[0] * .12, .92, -r[1] * .30 + f[1] * .12]));
  await Q.attend(.5); await o.va(1, 1.1); return async () => { await o.va(0, .5); o.fin(q.x + n[0] * .5, q.z + n[1] * .5); };
}
/** Un coup de vent par la porte : les flammes se couchent, celle qu'on porte s'éteint. */
export async function rafale(Q, C, { main = 1 } = {}) { Q.J.son('rafale'); const c = C.main; await Q.anime(1.5, k => { const v = sin(k * PI); C.vent = 5 * v; for (const l of C.L) { l.vent = v * (.8 + .3 * sin(k * 40 + l.x)); l.gene = 1 - .55 * v; } if (main && c) c.feu = min(c.feu, 1 - clamp((k - .22) / .22)); }, false); C.vent = 0; for (const l of C.L) l.vent = 0; }
/** Le pouce de quelqu'un, dans un joint. o : au milieu, contre le mur ; n : vers l'église. */
export class Pouce {
  constructor(M, o, n) {
    const d = [n[1], 0, -n[0]], W = .062, H = .044, P = [], K = []; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(o[0] + d[0] * u * W + n[0] * .004, o[1] + v * H, o[2] + d[2] * u * W + n[1] * .004); K.push(u * W, v * H); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(K, 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const mat = litMaterial({ name: 'pouce', side: THREE.DoubleSide, uniforms: { tNoise: TX.noise, uN: { value: new THREE.Vector3(n[0], 0, n[1]) } }, vert: 'in vec3 position;in vec2 uv;out vec3 vP;out vec2 vU;void main(){vP=position;vU=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', frag: /* glsl */`in vec3 vP;in vec2 vU;uniform vec3 uN;uniform sampler2D tNoise;
float bord(vec2 p){return length(p/vec2(.052,.034))+(texture(tNoise,p*5.3).x-.5)*.55+(texture(tNoise,p*17.).y-.5)*.16;}
float haut(vec2 p){vec2 q=p-vec2(.004,-.001);q=vec2(q.x*.94+q.y*.34,q.y*.94-q.x*.34);float e=length(q/vec2(.0098,.0132)),c=1.-smoothstep(.45,1.08,e),r=smoothstep(.95,1.12,e)*(1.-smoothstep(1.12,1.55,e));return .0050*(1.-smoothstep(.55,1.,bord(p)))-.0062*c+.0012*r+c*.00030*sin(length(q-vec2(0.,-.006))*5200.)+.0008*(texture(tNoise,p*23.).y-.5);}
void main(){float b=bord(vU);if(b>1.)discard;const float e=.0004;float h=haut(vU);vec2 g=vec2(haut(vU+vec2(e,0.))-h,haut(vU+vec2(0.,e))-h)/e;vec3 T=vec3(uN.z,0.,-uN.x);Surf s;s.P=vP;s.Ng=uN;s.V=normalize(cameraPosition-vP);s.N=normalize(uN-T*g.x-vec3(0.,1.,0.)*g.y);vec4 m=texture(tNoise,vU*9.);s.alb=vec3(.66,.61,.50)*(.86+.22*m.x)*(.65+.35*smoothstep(-.006,-.001,h-.0045));s.rough=.92;s.f0=.03;s.metal=0.;s.ao=1.-.45*(1.-smoothstep(-.0005,.0035,h))*(1.-smoothstep(.3,.6,b));s.trans=0.;s.emis=vec3(0.);vec4 c=shade(s);c.rgb=applyFog(c.rgb,vP);oCol=c;}` });
    const m = this.m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false; g.computeBoundingSphere(); m.ws = g.boundingSphere; M.P.add(m, {}); this.M = M;
  }
  ote() { this.M.P.remove(this.m); this.m.geometry.dispose(); this.mort = true; }
}
/** Tire vers soi le drap posé sur la dalle : il se ramasse en plis, puis tombe aux pieds. */
export async function tireDrap(Q, dr, txt) {
  const m = Q.Ma, x0 = dr.x - 1.32, z = dr.z, qd = new THREE.Quaternion().setFromAxisAngle(UP, PI / 2), e = new THREE.Vector3(); let u = 0, v = 0; m.fige([x0 - .66, 1.18, z], [x0 + .75, 0, z], 1.0); const pose = () => { const s = 1 - .90 * u, x = x0 - .34 * v; e.set(1 - .12 * u, 1 + 5 * u, s); dr.oriente(x + 1.32 * s, .012 + .16 * v, z, qd, e); };
  Q.mainsScene = () => { const g = s => ({ g: [x0 - .34 * v - .015, .075 + .20 * v, z + .27 * s], ax: [.2, .25, -s], dn: [.88, -.44, -.10 * s] }); return { d: g(1), g: g(-1) }; }; await Q.attend(1.0); Q.but(txt); let b = 0; await Q.tiens('Tirer', 'main', (dt, on) => { if (on) u = min(1, u + dt / 1.5); if (u - b > .16) { b = u; Q.J.son('toile'); } pose(); return u >= 1; }); Q.but(null); await Q.anime(.5, k => { v = k; pose(); }); Q.mainsScene = null; Q.jette(dr); Q.J.son('toile');
}
const prisesCierge = c => { const e = c.m.matrixWorld.elements, g = -.03; return { g: [e[4] * g + e[12], e[5] * g + e[13], e[6] * g + e[14]], ax: [e[4], e[5], e[6]] }; };
/** Souffle le cierge qu'on porte. */
export async function souffleCierge(Q, C, txt) {
  const m = Q.Ma, c = C.main, a = m.a, f = [-sin(a), -cos(a)], E = m.fixe ? m.fixe.p : [m.x, m.y + 1.6, m.z], o = mene(Q, C, { x: E[0], z: E[2] }, a, [E[0] + f[0] * .46 + cos(a) * .03, E[1] - .13, E[2] + f[1] * .46 - sin(a) * .03], norme([f[0] * .10 - cos(a) * .10, 1, f[1] * .10 + sin(a) * .10]));
  await o.va(1, .8); if (txt) Q.but(txt); await Q.toc('Souffler', 'feu'); Q.but(null); Q.J.son('soufflet'); await Q.anime(.30, k => { c.feu = 1 - k; }); const p = C.bout(); Q.M.fx.puff(p[0], p[1], p[2], .05, [.42, .42, .44], [0, .25, 0], 1.6); await Q.attend(.5); await o.va(0, .6); o.fin(); C.porte(0);
}

/** Le joueur verse la cendre en marchant le long d'une bande, d'un bout à l'autre ; rev : en partant de l'autre bout. */
export async function verseCendre(Q, C, txt, { rev = 0, nom = 'Verser' } = {}) {
  const m = Q.Ma, L = C.long, A = rev ? [C.A[0] + C.e[0] * L, C.A[1] + C.e[1] * L] : C.A, e = rev ? [-C.e[0], -C.e[1]] : C.e, ou = d => [A[0] + e[0] * d, .5, A[1] + e[1] * d]; let s = 0, b = 0, va = 0; Q.but(txt, () => s > L - .5 ? null : ou(min(L, s + (s > .1 ? 3.4 : .2)))); void nom;
  const stop = Q.chaque(() => { const dx = m.x - A[0], dz = m.z - A[1], t = dx * e[0] + dz * e[1], x = abs(dx * e[1] - dz * e[0]); if (!va) { if (hypot(dx, dz) < 1.3) { va = 1; Q.J.son('gravier'); } else return; } if (x > 1.35 || t < s - .5 || t > s + 1.5) return; const u = min(L, t + .30); if (u <= s) return; s = u; C.verse((rev ? -1 : 1) * (s >= L - .5 ? 1e3 : s)); if (s - b > .5) { b = s; Q.J.son('sable'); const p = ou(s); Q.M.fx.puff(p[0], .14, p[2], .30, [.62, .60, .57], [0, .10, 0], 1.0); } });
  await Q.quand(() => s >= L - .5); stop(); C.verse(1e3); Q.but(null); Q.J.son('fini');
}

/** La main droite du joueur tend l'index (ou se rouvre) : on déplace ses sommets dans le maillage de près. */
function tendIndex(M, oui) {
  const { position: P, normal: N } = M.folk.lots.court[0].g.attributes, { d, n } = DOIGT, dec = (s, T) => new T(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer); DOIGT.p ||= dec(DOIGT.P, Int16Array); DOIGT.nn ||= dec(DOIGT.N, Int8Array); DOIGT.p0 ||= P.array.slice(d * 3, (d + n) * 3); DOIGT.n0 ||= N.array.slice(d * 4, (d + n) * 4);
  P.array.set(oui ? DOIGT.p : DOIGT.p0, d * 3); for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) N.array[(d + i) * 4 + j] = oui ? DOIGT.nn[i * 3 + j] : DOIGT.n0[i * 4 + j]; for (const [q, k] of [[P, 3], [N, 4]]) { q.clearUpdateRanges(); q.addUpdateRange(d * k, n * k); q.needsUpdate = true; }
}
/** Écrire du doigt dans la cendre, lettre après lettre : le doigt suit le trait tant qu'on tient. fn(i) après chaque lettre. */
export async function auDoigt(Q, C, { h = .92, d = .60, s = 2.3, nom = 'Écrire', txt, fn, vue = 0 } = {}) {
  const m = Q.Ma, { e, n } = C, N = C.mot.length; let P = null, lev = 1; const oeil = i => { const [x, z] = C.lettre(i); return [[x - n[0] * (C.h * .5 + d) , h, z - n[1] * (C.h * .5 + d)], [x + n[0] * (.05 + vue), 0, z + n[1] * (.05 + vue)]]; };
  const [E0, V0] = oeil(0); m.fige(E0, V0, 1.2); const E = E0.slice(), V1 = V0.slice(), au = (i, k) => { const q = doigtSur(C.mot[i], k), p = C.point(i, q.u, q.v); lev = q.leve; return p; }; const rep = i => { const p = C.point(i, .62, .25); return [p[0], .20, p[2]]; }; P = rep(0);
  // la main : à plat au-dessus de la cendre, un peu tournée vers la gauche, l'index qui descend jusqu'au trait
  const ta = .40, ya = .42, hd = [n[0] * cos(ya) - e[0] * sin(ya), n[1] * cos(ya) - e[1] * sin(ya)], ax = [-e[0] * cos(ya) - n[0] * sin(ya), 0, -e[1] * cos(ya) - n[1] * sin(ya)], dn = [hd[0] * cos(ta), -sin(ta), hd[1] * cos(ta)], pa = [-hd[0] * sin(ta), -cos(ta), -hd[1] * sin(ta)], T = [0, 1, 2].map(j => .0667 * dn[j] + .0309 * ax[j] + .0653 * pa[j]);
  tendIndex(Q.M, true); const rend = { ote() { if (rend.f) return; rend.f = 1; tendIndex(Q.M, false); } }; Q.suit(rend); Q.mainsScene = () => ({ d: { g: [P[0] - T[0], P[1] + lev * .05 - T[1], P[2] - T[2]], ax, dn, ouv: 1 } });
  await Q.attend(1.2);
  for (let i = 0; i < N; i++) {
    const [E1, V2] = oeil(i), a = E.slice(), b = V1.slice(), p0 = P.slice(), p1 = au(i, 0); lev = 0; await Q.anime(i ? .55 : .5, k => { for (let j = 0; j < 3; j++) { E[j] = lerp(a[j], E1[j], k); V1[j] = lerp(b[j], V2[j], k); P[j] = lerp(p0[j], p1[j], k) + (j === 1 ? .07 * sin(k * PI) : 0); } if (i) { m.fixe.p = E.slice(); m.fixe.v = V1.slice(); m.fixe.d = .001; } });
    let k = 0, br = 0; if (txt) Q.but(typeof txt === 'function' ? txt(i) : txt); await Q.tiens(nom, 'main', (dt, on) => { if (on) { k = min(1, k + dt / s); br += dt; if (br > .32) { br = 0; Q.J.son('raclage'); } } const q = au(i, k); P = [q[0], q[1] - .002, q[2]]; C.lettres(i + k); return k >= 1; }); C.lettres(i + 1); lev = 0; Q.but(null); await fn?.(i);
  }
  const p0 = P.slice(); await Q.anime(.5, k => { P = [p0[0] - n[0] * .3 * k, p0[1] + .25 * k, p0[2] - n[1] * .3 * k]; }); Q.mainsScene = null; rend.ote(); return oeil;
}
