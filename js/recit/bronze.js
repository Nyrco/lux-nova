import * as THREE from 'three';
import { litMaterial } from '../gfx/pipeline.js';
import { T as TX } from '../gfx/materials.js';
import { Mason, frame } from '../arch/builder.js';
import { beam } from '../arch/roof.js';
import { WM, pole } from '../world/works.js';
import { freeCraft } from '../world/pool.js';
import { DIG, GND } from '../world/terrain.js';
import { terreOuverte } from '../world/site.js';
import { Chose } from './objets.js';
import { clamp, lerp } from '../core/util.js';
const { PI, sin, cos, abs, min, max, hypot, atan2, round, floor, exp, sqrt } = Math, TAU = PI * 2;

// Le chantier du fondeur : une cloche de terre, puis de suif, puis de bronze, la même forme trois fois ;
// la fosse, le four, le bronze qui court, et la cage de bois qui portera le tout sans toucher la tour.
const forge = (seed, f) => { const b = new Mason(seed); b.f = frame(0, 0, 0); f(b); const g = b.finish(); return g.done || g.geo; };
const st = L => L.map(([r, y], i) => { const a = L[max(0, i - 1)], c = L[min(L.length - 1, i + 1)], nx = c[1] - a[1], ny = a[0] - c[0], l = hypot(nx, ny) || 1; return [r, y, nx / l, ny / l]; });

// ── La forme ─────────────────────────────────────────────────────────────────
/** Profil d'une cloche haute, comme on les faisait alors. Rayon de la bouche = 1. */
const DEHORS = [[1, 0], [1, .035], [.985, .10], [.93, .20], [.872, .32], [.805, .50], [.752, .75], [.722, 1.0], [.700, 1.25], [.682, 1.42], [.655, 1.56], [.607, 1.67], [.525, 1.76], [.41, 1.815], [.27, 1.845], [.001, 1.855]];
const DEDANS = [[.93, 0], [.85, .06], [.805, .18], [.768, .33], [.722, .55], [.680, .9], [.65, 1.25], [.625, 1.45], [.575, 1.58], [.47, 1.69], [.30, 1.75], [.001, 1.765]];
/** Haut du cerveau, haut des anses, axe des tourillons. */
export const HAUT = 1.855, ANSES = 2.22, AXE = 2.12;
/** Courbe lisse qui passe par les points, à pas égaux. */
const lisse = (L, n) => {
  const P = [], q = i => L[clamp(i, 0, L.length - 1)]; for (let i = 0; i < L.length - 1; i++) for (let k = 0; k < 12; k++) { const t = k / 12, a = q(i - 1), b = q(i), c = q(i + 1), d = q(i + 2); P.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t))); } P.push(q(L.length - 1));
  const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const o = []; let k = 0; for (let i = 0; i < n; i++) { const s = S[S.length - 1] * i / (n - 1); while (k < P.length - 2 && S[k + 1] < s) k++; const t = clamp((s - S[k]) / (S[k + 1] - S[k] || 1)); o.push([max(.001, lerp(P[k][0], P[k + 1][0], t)), lerp(P[k][1], P[k + 1][1], t)]); } return o;
};
/** Rayon du dehors à une hauteur donnée (rayon de bouche 1). */
export const rayonA = y => { for (let i = 1; i < DEHORS.length; i++) if (y <= DEHORS[i][1]) { const a = DEHORS[i - 1], b = DEHORS[i]; return lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1] || 1)); } return .001; };
/** Coque de cloche, entière ou en éclat. u0..u1 : part du tour ; v0..v1 : part de la hauteur ; n : pans. */
function coque({ n = 64, m = 30, q = 16, u0 = 0, u1 = 1, v0 = 0, v1 = 1, anses = true, dent = 0 } = {}) {
  const P = [], N = [], U = [], I = []; let nv = 0; const v = (x, y, z, a, b, c, u, h, k) => { P.push(x, y, z); N.push(a, b, c); U.push(u, h, k); return nv++; }, plein = u0 === 0 && u1 === 1, part = (L, c) => { const o = lisse(L, 80), i0 = round(v0 * 79), i1 = round(v1 * 79), w = o.slice(i0, i1 + 1), r = []; for (let i = 0; i < c; i++) { const t = i / (c - 1) * (w.length - 1), a = floor(t), b = min(w.length - 1, a + 1); r.push([lerp(w[a][0], w[b][0], t - a), lerp(w[a][1], w[b][1], t - a)]); } return r; };
  const A = part(DEHORS, m), B = part(DEDANS, q), nap = (L, s, k) => { const id = []; for (let i = 0; i <= n; i++) { const row = []; for (let j = 0; j < L.length; j++) { const a = L[max(0, j - 1)], c = L[min(L.length - 1, j + 1)], tr = c[0] - a[0], ty = c[1] - a[1], l = hypot(tr, ty) || 1, d = dent ? dent * (sin(j * 2.1 + i * 9) * .5 + sin(j * 5.3) * .5) * (i === 0 || i === n ? 1 : 0) / L.length : 0, u = lerp(u0, u1, i / n) + d, x = cos(u * TAU), z = sin(u * TAU); row.push(v(x * L[j][0], L[j][1], z * L[j][0], x * ty / l * s, -tr / l * s, z * ty / l * s, u, L[j][1], k)); } id.push(row); } for (let i = 0; i < n; i++) for (let j = 0; j < L.length - 1; j++) { const a = id[i][j], b = id[i + 1][j], c = id[i + 1][j + 1], d = id[i][j + 1]; if (s > 0) I.push(a, d, b, b, d, c); else I.push(a, b, d, b, c, d); } return id; };
  const a = nap(A, 1, 0), b = nap(B, -1, 1), bord = (p, r, nx, ny, nz) => { /* tranche entre dehors et dedans */ const V = (i, x, y, z) => v(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], x, y, z, U[i * 3], U[i * 3 + 1], 3); for (let i = 0; i < p.length - 1; i++) { const n0 = nx ? [nx, ny, nz] : null, w = n0 || [0, -1, 0], o = [V(p[i], ...w), V(p[i + 1], ...w), V(r[i + 1], ...w), V(r[i], ...w)]; I.push(o[0], o[1], o[2], o[0], o[2], o[3], o[0], o[2], o[1], o[0], o[3], o[2]); } };
  bord(a.map(r => r[0]), b.map(r => r[0])); if (!plein) { const re = (L, c) => Array.from({ length: c }, (_, i) => L[round(i / (c - 1) * (L.length - 1))]), k = 10; bord(re(a[0], k), re(b[0], k), sin(u0 * TAU), 0, -cos(u0 * TAU)); bord(re(a[n], k), re(b[n], k), -sin(u1 * TAU), 0, cos(u1 * TAU)); bord(a.map(r => r[r.length - 1]), b.map(r => r[r.length - 1]), 0, 1, 0); }
  if (plein && anses) for (let g = 0; g < 3; g++) { // la couronne : trois arceaux qui se croisent
    const an = g / 3 * PI, cx = cos(an), cz = sin(an), K = n > 40 ? 14 : 8, S = n > 40 ? 9 : 6, id = []; for (let i = 0; i <= K; i++) { const t = i / K * PI, r = .30 * cos(t), y = 1.80 + .36 * sin(t) ** .8, dx = -.30 * sin(t), dy = .36 * cos(t), l = hypot(dx, dy) || 1, ny = -dx / l, nr = dy / l, row = [], e = .058 + .012 * abs(cos(t)); for (let j = 0; j < S; j++) { const p = j / S * TAU, a1 = cos(p), b1 = sin(p), X = nr * a1, Y = ny * a1; row.push(v(cx * (r + X * e) - cz * b1 * e, y + Y * e, cz * (r + X * e) + cx * b1 * e, cx * X - cz * b1, Y, cz * X + cx * b1, i / K, y, 2)); } id.push(row); } for (let i = 0; i < K; i++) for (let j = 0; j < S; j++) { const a2 = id[i][j], b2 = id[i][(j + 1) % S], c2 = id[i + 1][(j + 1) % S], d2 = id[i + 1][j]; I.push(a2, b2, c2, a2, c2, d2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(U, 3)); g.setIndex(I); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
const COQUES = {}; const coqueDe = (n, nu) => COQUES[n + (nu ? 'n' : '')] ||= coque(n > 40 ? { anses: !nu } : { n, m: 16, q: 8 });

// ── La matière : terre qu'on tourne, suif, bronze sous sa croûte ─────────────
const VERT = /* glsl */`in vec3 position,normal,aU;uniform vec4 uA,uB;uniform sampler2D tNoise,tM;
#ifndef DEPTH_PASS
out vec3 vP,vN,vL;flat out float vK;out vec2 vU;out vec2 vD;
#endif
float boue(vec2 q){return -.012+.150*pow(textureLod(tNoise,vec2(q.x*2.,q.y*.62),0.).x,2.)+.065*textureLod(tNoise,vec2(q.x*7.,q.y*2.3),0.).x;}
void main(){vec3 p=position,nn=normal;float d=0.,br=0.;
 if(uA.x<.5&&aU.z<.5){float q=uB.x-aU.x,b1=smoothstep(-.012,.010,q),b2=smoothstep(-.012,.010,q-1.);br=1.-.74*b1-.26*b2;float d0=boue(aU.xy);d=br*d0+.030*exp(-pow((q-.004)*70.,2.))*step(uB.x,1.02)*step(.001,uB.x)*(1.-.5*b2);vec2 e=vec2(.012,.05);vec3 tv=normalize(vec3(0.,1.,0.)-nn*nn.y+1e-4),tu=normalize(cross(nn,tv));nn=normalize(nn-br*(tu*(boue(aU.xy-vec2(e.x,0.))-d0)/(e.x*4.6)+tv*(boue(aU.xy+vec2(0.,e.y))-d0)/e.y));}
 if(uA.x>1.5&&aU.z<.5){float m=textureLod(tM,vec2(aU.x,aU.y/1.9),0.).r;vec4 n=textureLod(tNoise,vec2(aU.x*5.,aU.y*1.7),0.);d=smoothstep(.30,.62,m)*(.030+.022*n.x);}
 p+=normal*d;if(uA.x<.5)p.xz*=.945;vec4 w=modelMatrix*vec4(p,1.);
#ifndef DEPTH_PASS
 vP=w.xyz;vL=p;vN=mat3(modelMatrix)*nn;vK=aU.z;vU=aU.xy;vD=vec2(d,br);
#endif
 gl_Position=projectionMatrix*viewMatrix*w;}`;
const FRAG = /* glsl */`in vec3 vP,vN,vL;flat in float vK;in vec2 vU,vD;uniform sampler2D tNoise,tNom,tM;uniform vec4 uA,uB;uniform vec3 uY;
float anneau(float v,float a,float w){float q=(v-a)/w;return exp(-q*q);}
/** Filets et lettres, en part du rayon. */
float relief(vec2 q,float f){float h=.011*anneau(q.y,.222,.012)+.009*anneau(q.y,.262,.010)+.007*anneau(q.y,.435,.010)+.011*anneau(q.y,1.292,.013)+.007*anneau(q.y,1.330,.009)+.007*anneau(q.y,1.512,.009)+.011*anneau(q.y,1.552,.013);float l=(q.y-1.346)/.150;if(l>0.&&l<1.&&uB.y>0.)h+=.015*texture(tNom,vec2(1.-q.x,l),f).r;return h;}
void main(){vec3 V=normalize(cameraPosition-vP),Ng=normalize(cross(dFdx(vP),dFdy(vP)));if(dot(Ng,V)<0.)Ng=-Ng;vec3 Nl=normalize(vN);if(dot(Nl,V)<-.2)Nl=-Nl;float dist=length(cameraPosition-vP),dl=clamp(1.35-dist*.05,0.,1.);
 vec2 w=vec2(vU.x*4.,vU.y);vec4 n=texture(tNoise,w*.75),n2=texture(tNoise,vec2(vU.x*11.+vU.y*.9,vU.y*2.7-vU.x*2.)+.3),n3=texture(tNoise,vec2(vU.x*23.-vU.y*2.3,vU.y*5.9+vU.x*7.));vec3 N=Nl,a;float ro=.8,f0=.04,me=0.,ao=1.,mode=uA.x;vec3 em=vec3(0.);
 bool dehors=vK<.5;float h0=0.,L=0.;vec2 gr=vec2(0.);if(dehors&&mode>.5){float e=.0035;h0=relief(vU,0.);float hu=relief(vU+vec2(e*.23,0.),0.),hv=relief(vU+vec2(0.,e),0.);gr=vec2((hu-h0)/(e*.23*6.2832*.69),(hv-h0)/e);float l=(vU.y-1.346)/.150;L=l>0.&&l<1.&&uB.y>0.?texture(tNom,vec2(1.-vU.x,l)).r:0.;}
 vec3 Tv=normalize(uY-Nl*dot(uY,Nl)+1e-4),Tu=cross(Nl,Tv);
 if(mode<.5){ // terre grasse
  float br=dehors?vD.y:0.;a=mix(vec3(.335,.238,.146),vec3(.245,.172,.108),n.x)*(.90+.20*n2.x);vec2 pq=vec2(vU.x*6.+vU.y*1.1,vU.y*7.3-vU.x*9.);float pa=smoothstep(.60,.72,texture(tNoise,pq).x)*smoothstep(.45,.62,texture(tNoise,pq.yx*vec2(.31,.83)).y);a=mix(a,vec3(.50,.39,.22),pa*.34);vec2 g=(n3.xy-.5)*(.25+1.0*br)+vec2(0.,sin(vU.y*170.+n.x*5.)*.16*(1.-br));N=normalize(N+(Tu*g.x+Tv*g.y)*.5*dl);ro=mix(.52,.93,br);f0=.045;ao=mix(1.,.55+.60*smoothstep(.0,.12,vD.x),br);}
 else if(mode<1.5){ // suif, lettres de cire
  a=mix(vec3(.88,.835,.715),vec3(.80,.735,.585),n.x)*(.93+.10*n2.x);N=normalize(Nl-(Tu*gr.x+Tv*gr.y)*.75*dl+(Tu*(n2.x-.5)+Tv*(n2.y-.5))*.10*dl);a=mix(a,vec3(.60,.375,.110),smoothstep(.25,.7,L));ro=mix(.40,.34,L);f0=.045;em=a*.02;ao=1.-.35*clamp(length(gr)*.5,0.,1.)*dl;}
 else{ // bronze, sous ce qu'il reste de croûte
  float m=dehors?texture(tM,vec2(vU.x,vU.y/1.9)).r:0.,cr=smoothstep(.40,.50,m+(n2.x-.5)*.34+(n3.x-.5)*.12);
  vec3 or=vec3(.95,.62,.26),ro1=vec3(.84,.40,.21),bl=vec3(.83,.80,.75);vec3 b=uA.y<0.?mix(or,ro1,-uA.y):mix(or,bl,uA.y);float po=uA.z*(dehors?1.:vK>1.5?.75:.15);vec3 brut=b*vec3(.40,.34,.30)*(.6+.7*n.x);float us=clamp(po*1.25-.25*n2.x*(1.-po)*2.,0.,1.);b=mix(brut,b*(.86+.22*n.x),us);b=mix(b,b*vec3(.45,.42,.40),(1.-smoothstep(0.,.012,h0))*0.);
  float ra=texture(tNoise,vec2(vU.x*3.,vU.y*41.)).x-.5;N=normalize(Nl-(Tu*gr.x+Tv*gr.y)*.85*dl+(Tu*(n3.x-.5)*.07+Tv*(ra*.10+(n3.y-.5)*.07))*dl*mix(1.,.55,us)+(Tu*(n2.x-.5)+Tv*(n2.y-.5))*.12*(1.-us)*dl);
  a=b;me=mix(.70,.80,us)*(uA.y>.5?.72:1.);f0=.6;ro=mix(.58,.285+.10*n2.x,us);ao=1.-.45*clamp(length(gr)*.55,0.,1.)*dl;if(vK>.5&&vK<1.5)ao*=mix(.35,1.,smoothstep(1.3,0.,vU.y));
  if(vK>2.5){a=mix(vec3(.70,.60,.45),vec3(.86,.80,.70),n3.x)*(.8+.3*n2.x);me=.85;ro=.62;N=normalize(Ng+(n3.xyz-.5)*.9);}
  if(uA.w>.01&&vK<1.5){float x=abs(vU.x-uB.z-.010*sin(vU.y*19.)-.006*sin(vU.y*47.+1.)-(n2.x-.5)*.010),lo=uA.w*1.25,k=1.-smoothstep(.0009,.0024,x/(1.+.6*(lo-vU.y)));k*=step(vU.y,lo);a=mix(a,vec3(.01),k);ro=mix(ro,.9,k);me*=1.-k;}
  if(cr>.004){vec3 c=mix(vec3(.50,.385,.275),vec3(.335,.225,.150),n.x)*(.78+.42*n2.x);c=mix(c,vec3(.105,.085,.075),smoothstep(.50,.72,n.y*.6+n2.y*.4)*.75);float bo=1.-smoothstep(.0,.34,m+(n2.x-.5)*.34-.40);c*=mix(1.,.62,bo*.8);a=mix(a,c,cr);me*=1.-cr;f0=mix(f0,.03,cr);ro=mix(ro,.95,cr);N=normalize(mix(N,Ng+(n3.xyz-.5)*.7*dl,cr));}else ao*=mix(.45,1.,1.-smoothstep(.22,.40,m+(n2.x-.5)*.34));
 }
 Surf s;s.P=vP;s.N=N;s.Ng=Ng;s.V=V;s.alb=a;s.rough=ro;s.f0=f0;s.metal=me;s.ao=ao;s.trans=0.;s.emis=em;vec4 c=shade(s);if(mode>1.5&&me>.01){vec3 k3=vec3(.30,.59,.11);float l=dot(c.rgb,k3);c.rgb=mix(c.rgb,a/max(dot(a,k3),1e-3)*l,.62*clamp(me*1.3,0.,1.));}c.rgb=applyFog(c.rgb,vP);oCol=c;}`;

/** Ruban de lettres autour du col. envers : rang de la lettre posée la tête en bas. */
function ruban() {
  const W = 2048, H = 64, c = document.createElement('canvas'); c.width = W; c.height = H; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.flipY = true;
  const ecrit = (txt, env = -1, n = 99) => { const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.font = '400 50px Metamorphous, Georgia, serif'; g.textBaseline = 'alphabetic'; g.textAlign = 'center'; const L = [...txt], w = L.map(q => q === ' ' ? 20 : q === '·' ? 26 : q === '+' ? 54 : g.measureText(q).width + 9), tot = w.reduce((a, b) => a + b, 0), k = min(1.12, W / tot); let x = 0; const X = []; for (let r = 0; x < W - 40 && r < 6; r++) { if (r && x + tot * k > W + 8) break; for (let i = 0; i < L.length; i++) { const q = L[i], xm = x + w[i] * k / 2; x += w[i] * k; if (!r) X.push(xm / W); if (q === ' ' || r * L.length + i >= n) continue; g.save(); g.translate(xm, 32); if (i === env) g.rotate(PI); g.scale(k, 1); if (q === '·') { g.beginPath(); g.arc(0, 0, 5.5, 0, 7); g.fill(); } else if (q === '+') { for (let j = 0; j < 4; j++) { g.rotate(PI / 2); g.beginPath(); g.moveTo(-3, 0); g.lineTo(-11, -23); g.lineTo(11, -23); g.lineTo(3, 0); g.fill(); } } else g.fillText(q, 0, 18); g.restore(); } } t.needsUpdate = true; return { L: L.length, k: tot * k / W, X }; };
  return { t, ecrit };
}

export class Cloche extends Chose {
  /** R : rayon de la bouche. o : { n (pans), mode 0 terre 1 suif 2 bronze, poli, croute, alliage } */
  constructor(M, R, o = {}) {
    const nu = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); nu.needsUpdate = true; const tm = new THREE.DataTexture(new Uint8Array(64 * 32).fill(o.croute ? 255 : 0), 64, 32, THREE.RedFormat, THREE.UnsignedByteType); tm.wrapS = THREE.RepeatWrapping; tm.magFilter = tm.minFilter = THREE.LinearFilter; tm.unpackAlignment = 1; tm.needsUpdate = true;
    const u = { uA: { value: new THREE.Vector4(o.mode ?? 2, o.alliage ?? 0, o.poli ?? 1, 0) }, uB: { value: new THREE.Vector4(o.bal ?? 0, 0, 0, 0) }, uY: { value: new THREE.Vector3(0, 1, 0) }, tNom: { value: nu }, tM: { value: tm } };
    super(M, o.geo || coqueDe(o.n ?? 64, o.mode === 0), litMaterial({ name: 'airain', side: THREE.DoubleSide, uniforms: { tNoise: TX.noise, ...u }, vert: VERT, frag: FRAG })); this.R = R; this.e = new THREE.Vector3(R, R, R); this.u = u; this.tm = tm; this.type = 'cloche'; this.m.ws.radius = max(.6, 2.4 * R);
  }
  pose(x, y, z, a = 0, rx = 0, rz = 0) { super.pose(x, y, z, a, rx, rz); return this.regle(); }
  oriente(x, y, z, q) { super.oriente(x, y, z, q); return this.regle(); }
  regle() { const m = this.m.matrixWorld, e = m.elements; this.u.uY.value.set(e[4], e[5], e[6]); m.scale(this.e); this.m.ws.center.set(this.x + e[4], this.y + e[5], this.z + e[6]); return this; }
  /** Le nom, autour du col. */
  nomme(txt, env, n) { if (!this.rb) { this.rb = ruban(); this.u.tNom.value = this.rb.t; } this.u.uB.value.y = 1; return this.rb.ecrit(txt, env, n); }
  ote() { super.ote(); this.tm.dispose(); this.rb?.t.dispose(); this.m.material.dispose?.(); }
  /** Point de la peau : u, part du tour ; v, hauteur en rayons ; d, à quelle distance. */
  peau(u, v, d = 0) { const r = rayonA(v) + d / this.R, e = this.m.matrixWorld.elements, p = [cos(u * TAU) * r, v, sin(u * TAU) * r]; return [0, 1, 2].map(i => e[i] * p[0] + e[4 + i] * p[1] + e[8 + i] * p[2] + e[12 + i]); }
  /** Un coup sur la croûte : elle tombe autour. Rend la part tombée. */
  ecroute(u, v, r = .26) { const D = this.tm.image.data; let k = 0; for (let j = 0; j < 32; j++) for (let i = 0; i < 64; i++) { let du = abs(i / 64 - u); du = min(du, 1 - du); const y = j / 32 * 1.9, d = hypot(du * TAU * .72, y - v) / r, o = clamp((d - .72 - .3 * sin(i * 2.7 + j * 1.9 + u * 40)) * 3), q = j * 64 + i, w = min(D[q], o * 255); k += D[q] - w; D[q] = w; } this.tm.needsUpdate = true; return k / (255 * 2048); }
  reste() { const D = this.tm.image.data; let s = 0; for (let j = 0; j < 31; j++) for (let i = 0; i < 64; i++) s += D[j * 64 + i]; return s / (255 * 64 * 31); }
}
/** Morceaux d'une cloche cassée : [u0, u1, v0, v1]. */
export const ECLATS = [[.02, .20, 0, .52], [.20, .37, 0, .40], [.37, .58, 0, .58], [.58, .78, 0, .44], [.78, 1.02, 0, .55], [0, .34, .5, .93], [.34, .70, .52, .94], [.70, 1, .5, .93]];
export const eclat = (M, R, i, o = {}) => new Cloche(M, R, { ...o, geo: COQUES['e' + i] ||= coque({ n: 10, m: 10, q: 6, u0: ECLATS[i][0], u1: ECLATS[i][1], v0: ECLATS[i][2], v1: ECLATS[i][3], dent: .16 }) });

// ── Petites pièces du même bronze ────────────────────────────────────────────
/** Géométrie quelconque pour la matière « airain » : f(anneau, bouchon). sorte 2 : métal ; 3 : cassure. */
function metal(f) {
  const P = [], N = [], U = [], I = []; let nv = 0; const v = (p, n, k) => { P.push(...p); N.push(...n); U.push(p[0] * 1.7 + p[2], p[1] * 2.3, k); return nv++; };
  /* L : anneaux successifs, chacun une liste de points ; les normales viennent des voisins */
  const peau = (L, k = 2, ferme = true) => { const m = L[0].length, id = L.map((r, i) => r.map((p, j) => { const a = r[(j + m - 1) % m], b = r[(j + 1) % m], c = L[max(0, i - 1)][j], d = L[min(L.length - 1, i + 1)][j], A = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], B = [d[0] - c[0], d[1] - c[1], d[2] - c[2]], n = [A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]], l = hypot(...n) || 1; return v(p, n.map(x => x / l), k); })); for (let i = 0; i < L.length - 1; i++) for (let j = 0; j < (ferme ? m : m - 1); j++) { const a = id[i][j], b = id[i][(j + 1) % m], c = id[i + 1][(j + 1) % m], d = id[i + 1][j]; I.push(a, b, c, a, c, d); } };
  const bout = (r, n, k = 2) => { const c = [0, 1, 2].map(i => r.reduce((s, p) => s + p[i], 0) / r.length), o = v(c, n, k), q = r.map(p => v(p, n, k)); for (let i = 0; i < q.length; i++) I.push(o, q[i], q[(i + 1) % q.length], o, q[(i + 1) % q.length], q[i]); };
  f(peau, bout); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(U, 3)); g.setIndex(I); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
const rond = (r, y, n = 18) => Array.from({ length: n }, (_, i) => [cos(-i / n * TAU) * r, y, sin(-i / n * TAU) * r]), carre = (y, a, b, dx = 0) => [[-1, -.55], [-.62, -1], [.62, -1], [1, -.55], [1, .55], [.62, 1], [-.62, 1], [-1, .55]].reverse().map(([p, q]) => [p * a + dx, y, q * b]);
const GEO = {};
/** Barre d'essai, pendue par le haut. part : 0 entière, 1 le haut, 2 le bas, tombé. */
const barreGeo = part => GEO['b' + part] ||= metal((peau, bout) => { const y0 = -.36, yc = -.215, a = part === 2 ? y0 : part === 1 ? yc : y0, b = part === 2 ? yc : 0, L = []; for (let i = 0; i <= 8; i++) { const y = lerp(a, b, i / 8), k = (part === 1 ? 1 : 1 - .18 * exp(-(((y - y0) / .02) ** 2))) * (part === 2 ? 1 : 1 - .25 * exp(-((y / .02) ** 2))); L.push(carre(y, .033 * k, .019 * k)); } peau(L); bout(L[0], [0, -1, 0], part === 1 ? 3 : 2); bout(L[8], [0, 1, 0], part === 2 ? 3 : 2); });
/** Marmite à trois pieds, telle qu'on la coulait alors. */
const marmiteGeo = () => GEO.m ||= metal((peau, bout) => { peau([[.02, .055], [.10, .062], [.155, .11], [.172, .18], [.150, .255], [.118, .30], [.140, .335], [.128, .335], [.106, .30], [.138, .25], [.158, .18], [.142, .115], [.09, .075], [.01, .070]].map(([r, y]) => rond(r, y, 22))); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .4, L = [0, .5, 1].map(t => rond(.018 - .004 * t, 0, 7).map(([x, , z]) => [cos(a) * (.118 + .02 * t) + x, .09 * (1 - t), sin(a) * (.118 + .02 * t) + z])); peau(L.reverse()); } });
const grelotGeo = () => GEO.g ||= metal(peau => { peau(Array.from({ length: 9 }, (_, i) => { const t = -PI / 2 + i / 8 * PI; return rond(.026 * cos(t) + .0005, .026 * sin(t) + .026, 14); })); peau(Array.from({ length: 9 }, (_, i) => { const t = i / 8 * PI; return rond(.003, 0, 6).map(([x, , z]) => [cos(t) * (.010 + x), .050 + sin(t) * (.010 + x), z]); })); });
const lingotGeo = () => GEO.l ||= metal((peau, bout) => { const L = [[.066, .030], [.076, .026], [.080, .004], [.080, 0]].map(([a, y]) => carre(y, a, a * .42)).reverse(); peau(L); bout(L[3], [0, 1, 0]); });
export const barre = (M, part, alliage) => new Cloche(M, 1, { geo: barreGeo(part), alliage, poli: .85 });
export const marmite = M => new Cloche(M, 1, { geo: marmiteGeo(), alliage: -.35, poli: .30 });
/** Une petite cloche à main, à sa vraie taille. */
export const clochette = (M, R) => new Cloche(M, 1, { geo: GEO['k' + R] ||= (() => { const g = coqueDe(28).clone().scale(R, R, R); g.computeBoundingSphere(); g.computeBoundingBox(); return g; })(), poli: .8 });
/** Un pain de métal : cuivre rouge, ou étain blanc. */
export const pain = (M, al = -1) => new Cloche(M, 1, { geo: GEO.pn ||= (() => { const g = lingotGeo().clone().scale(1.25, 1.25, 1.25); g.computeBoundingSphere(); g.computeBoundingBox(); return g; })(), alliage: al, poli: al > 0 ? .75 : .5 });
/** Table du fondeur : trois planches sur deux tréteaux, à hauteur de main. */
export const TABLE = .82; export const table = () => GEO.ta ||= forge(9119, b => { for (let i = 0; i < 3; i++) { b.stone(1, WM.OAK); b.tint = i === 1 ? 1 : 0; b.box(-.88, .88, TABLE - .045, TABLE, -.30 + i * .202, -.30 + i * .202 + .194, [0, 0, 0, 0, 0, 0]); } b.tint = 0; for (const x of [-.62, .62]) { beam(b, [x, TABLE - .085, -.32], [x, TABLE - .085, .32], .08, .08, 1); for (const s of [-1, 1]) for (const q of [-1, 1]) beam(b, [x + q * .16, 0, s * .27], [x + q * .02, TABLE - .10, s * .18], .055, .055, 1); } });
export const grelot = M => new Cloche(M, 1, { geo: grelotGeo(), poli: .9 });
export const lingot = M => new Cloche(M, 1, { geo: lingotGeo(), alliage: 1, poli: .75 });

// ── Le banc à trousser : un socle, un portique, une planche qui tourne ───────
export class Tour {
  constructor(Q, x, z, R, a = 0, o = {}) {
    Object.assign(this, { x, z, R, a, th: 0 }); this.rj = R + .92; const E = this.rj + .72, H = max(2.42, .16 + 2.12 * R + .34), y0 = GND;
    const base = forge(9101, b => { b.stone(1, WM.STONE); b.lathe(0, 0, [st([[1.20 * R, -.05], [1.18 * R, .12]])], { n: 26, g: 0 }); b.stone(1, WM.EARTH); b.rn = 60; b.lathe(0, 0, [[[1.18 * R, .12, .2, 1], [1.02 * R, .15, .1, 1], [.02, .16, 0, 1]]], { n: 26, g: 0 }); }), port = forge(9102, b => { for (const s of [-1, 1]) { pole(b, [s * E, -.3, 0], [s * E, H + .12, 0], .085, .072, 1, WM.BARK, 9); for (const d of [-1, 1]) pole(b, [s * E, .0, d * .72], [s * E, 1.05, d * .05], .042, .036, 1, WM.BARK, 7); pole(b, [s * E, H - .62, 0], [s * (E - .60), H - .02, 0], .042, .040, 1, WM.OAK, 6); } b.stone(1, WM.OAK); beam(b, [-E - .25, H, 0], [E + .25, H, 0], .17, .20, 1); b.stone(1, WM.IRON); b.lathe(0, 0, [st([[.055, H - .16], [.055, H - .09]])], { n: 10, g: 0 }); });
    this.s = Q.chose(base, freeCraft()).pose(x, y0, z, a); this.s.d = [1.17 * R / .8, .2, 1.17 * R / .8]; this.g = Q.chose(port, freeCraft()).pose(x, y0, z, a); this.E = E; this.H = H; this.g.montre(o.portique !== false);
    this.p = Q.chose(forge(9103, b => {
      const n = 18, X = .945 * R, e = .016; b.stone(1, WM.OAK); const V = Array.from({ length: n + 1 }, (_, i) => { const y = lerp(.012, 1.80, i / n); return [rayonA(y) * X + .014, y * R]; }), xo = 1.34 * R; for (const s of [-1, 1]) { let p = null; for (let i = 0; i <= n; i++) { const [a0, y1] = V[i], q = [b.v(a0, y1, s * e, 0, 0, s, 1 + y1, 1 + a0, 1, 1), b.v(xo, y1, s * e, 0, 0, s, 1 + y1, 1 + xo, 1, 1)]; if (p) b.quadI(p[0], p[1], q[1], q[0], 0); p = q; } } for (let i = 0; i < n; i++) { const [a0, y1] = V[i], [a1, y2] = V[i + 1]; b.quad(a0, y1, -e, a0, y1, e, a1, y2, e, a1, y2, -e, -1, .2, 0, 0, true); } b.quad(xo, V[0][1], -e, xo, V[0][1], e, xo, V[n][1], e, xo, V[n][1], -e, 1, 0, 0, 0); b.quad(V[n][0], V[n][1], -e, xo, V[n][1], -e, xo, V[n][1], e, V[n][0], V[n][1], e, 0, 1, 0, 0);
      b.stone(1, WM.OAK); b.tint = 1; for (const y of [.42 * R, 1.50 * R]) b.box(1.12 * R, 1.36 * R, y - .035, y + .035, -e - .028, -e, [0, 0, 0, 0, 0, 0]); b.tint = 0; const ya = 1.98 * R; pole(b, [0, 1.86 * R, 0], [0, H - .16 + .10, 0], .030, .028, 1, WM.OAK, 9); beam(b, [-.10, ya, -.045], [1.30 * R, ya, -.045], .055, .075, 1); b.stone(1, WM.OAK); b.box(1.16 * R, 1.28 * R, 1.60 * R, ya + .04, -e - .034, -e, [0, 0, 0, 0, 0, 0]);
      pole(b, [1.10 * R, .90, -e - .045], [this.rj + .44, .90, -e - .045], .021, .019, 1, WM.OAK, 8); b.stone(1, WM.ROPE); for (const u of [1.17 * R, 1.29 * R]) pole(b, [u, .90, -e - .045], [u + .012, .90, -e - .045], .027, .027, 1, WM.ROPE, 8); }), freeCraft());
    this.c = new Cloche(Q.M, R, { mode: o.mode ?? 0, bal: o.bal ?? 0 }); Q.choses.push(this.c); this.c.pose(x, y0 + .16, z, 0); this.c.u.uB.value.w = ((a + PI / 2 + 1.0) / TAU % 1 + 1) % 1; this.th0 = this.c.u.uB.value.w * TAU; this.tourne(0); this.planche(o.planche !== false);
  }
  planche(b) { this.p.montre(b); return this; }
  /** Part de tour faite depuis le départ. */
  tourne(k) { this.k = k; const th = this.th = this.th0 + k * TAU; this.c.u.uB.value.x = k; this.p.pose(this.x, GND + .16, this.z, -th); return this; }
  /** Un point lié à la planche : r, distance à l'axe ; y ; d, devant ou derrière elle. */
  au(r, y, d = 0) { const c = cos(this.th), s = sin(this.th); return [this.x + c * r - s * d, GND + .16 + y, this.z + s * r + c * d]; }
}
/** Le manteau de terre, cerclé de fer, avec son entonnoir et ses deux évents. */
export const hauteurMoule = R => 2.26 * R + .14, SAILLIE = .10;
const profilChape = R => { const h = hauteurMoule(R), t = .06, L = [[1.10, -.02], [1.10, .20], [1.02, .40], [.93, .72], [.86, 1.10], [.82, 1.46], [.74, 1.74], [.56, 1.94], [.36, 2.06], [.24, 2.16]].map(([r, y]) => [r * R + t * (y < 1.9 ? 1 : .6), y * R]); L.push([.150, h - .05], [.160, h]); return L; };
const chapeGeo = R => GEO['c' + R] ||= (() => {
  const h = hauteurMoule(R), P = [], N = [], U = [], I = []; let nv = 0; const tour = (L, cx, n, k) => { const id = []; for (let i = 0; i <= n; i++) { const a = i / n * TAU, c = cos(a), s = sin(a), row = []; for (let j = 0; j < L.length; j++) { const p = L[max(0, j - 1)], q = L[min(L.length - 1, j + 1)], tr = q[0] - p[0], ty = q[1] - p[1], l = hypot(tr, ty) || 1; P.push(cx + c * L[j][0], L[j][1], s * L[j][0]); N.push(c * ty / l, -tr / l, s * ty / l); U.push(i / n, L[j][1] / h * 1.8, k); row.push(nv++); } id.push(row); } for (let i = 0; i < n; i++) for (let j = 0; j < L.length - 1; j++) I.push(id[i][j], id[i][j + 1], id[i + 1][j], id[i + 1][j], id[i][j + 1], id[i + 1][j + 1]); };
  const L = lisse(profilChape(R), 30); tour(L, 0, 34, 0); tour([[.160, h], [.190, h + .018], [.140, h + .026], [.112, h]], 0, 20, 0); tour([[.112, h], [.060, h - .13], [.001, h - .13]], 0, 16, 1); for (const s of [-1, 1]) { const x = s * .34 * R; tour([[.052, 1.96 * R], [.036, h - .06], [.030, h - .02]], x, 12, 0); tour([[.056, h + .010], [.026, h + .012], [.024, h - .10], [.001, h - .10]], x, 12, 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(U, 3)); g.setIndex(I); g.computeBoundingSphere(); g.computeBoundingBox(); return g; })();
const cercles = R => GEO['f' + R] ||= forge(9104, b => { const L = profilChape(R); for (const v of [.16, .74, 1.30, 1.76]) { b.stone(1, WM.IRON); let r = .2; for (let i = 1; i < L.length; i++) if (v * R <= L[i][1]) { r = lerp(L[i - 1][0], L[i][0], (v * R - L[i - 1][1]) / (L[i][1] - L[i - 1][1])); break; } r += .046; b.lathe(0, 0, [st([[r + .006, v * R - .024], [r + .010, v * R], [r + .003, v * R + .024]])], { n: 32, g: 0 }); b.box(r - .02, r + .035, v * R - .03, v * R + .03, -.05, .05, [0, 0, 0, 0, 0, 0]); } });
export class Chape {
  constructor(Q, R) { this.c = new Cloche(Q.M, 1, { geo: chapeGeo(R), croute: 1, poli: 0 }); Q.choses.push(this.c); this.f = Q.chose(cercles(R), freeCraft()); this.h = hauteurMoule(R); }
  pose(x, y, z, a = 0) { this.c.pose(x, y, z, a); this.f.pose(x, y, z, a); this.x = x; this.y = y; this.z = z; this.a = a; return this; }
  montre(b) { this.c.montre(b); this.f.montre(b); return this; }
}

// ── La fosse ─────────────────────────────────────────────────────────────────
/** Un puits rond, seul dans le parvis. comble(k) : la terre remonte autour du moule. */
export class Fosse {
  constructor(Q, x, z, r, h) {
    Object.assign(this, { x, z, r, h }); DIG.uTrou.value.set(x, z, r, 1); this.m = Q.chose(forge(9105, b => { b.stone(1, WM.EARTH); b.rn = 60; b.lathe(0, 0, [st([[r + .46, -.02], [r + .24, .055], [r + .06, .045], [r - .04, -.03]])], { n: 34, g: 0, lobe: (a, k, p) => .03 * sin(a * 5) * (p[1] > 0 ? 1 : 0) }); }), freeCraft()).pose(x, GND, z, .4);
    this.p = Q.chose(forge(9115, b => { b.lathe(0, 0, [st([[r - .02, 0], [r - .05, -.4 * h], [r - .04, -.75 * h], [r - .10, -h]])], { n: 34, g: 0, lobe: (a, k, p) => (p[1] < -.05 ? .030 * sin(a * 3 + p[1] * 4) + .020 * sin(a * 8 - p[1] * 9) - .03 : 0) }); b.lathe(0, 0, [[[r - .06, -h, 0, 1], [.001, -h, 0, 1]]], { n: 20, g: 0 }); }), terreOuverte()).pose(x, GND, z, .4);
    this.t = Q.chose(forge(9106, b => { b.stone(1, WM.EARTH); b.rn = 60; const n = 26, m = 7, id = []; for (let i = 0; i <= n; i++) { const a = i / n * TAU, row = []; for (let j = 0; j <= m; j++) { const q = j / m * (r + .30), y = j === m ? -.05 : .030 + .020 * sin(q * 6 + a * 3) * (j ? 1 : 0) + .016 * sin(a * 7 + j * 2) * (j ? 1 : 0); row.push(b.v(cos(a) * q, y, sin(a) * q, .10 * cos(a * 5 + j), 1, .10 * sin(a * 4 - j), 1, 1, 1, 1)); } id.push(row); } for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) b.quadI(id[i][j], id[i][j + 1], id[i + 1][j + 1], id[i + 1][j], 0); }), freeCraft()).montre(false); this.k = 0; Q.suit(this);
  }
  comble(k) { this.k = k; this.t.montre(k > .02); this.t.oriente(this.x, GND - this.h * (1 - k) + (k >= 1 ? .012 : 0), this.z, ID, k >= 1 ? UN : E1.set(this.r / (this.r + .34), 1, this.r / (this.r + .34))); if (k >= 1) DIG.uTrou.value.w = 0; else DIG.uTrou.value.w = 1; return this; }
  /** Ce que le sol y perd, pour les pas du joueur. */
  creux(x, z) { return hypot(x - this.x, z - this.z) < this.r + .12 && this.k < 1 ? -this.h * (1 - this.k) : 0; }
  ote() { DIG.uTrou.value.w = 0; this.mort = true; }
}
const ID = new THREE.Quaternion(), UN = new THREE.Vector3(1, 1, 1), E1 = new THREE.Vector3(1, 1, 1);

// ── Le four, le chenal, le bronze qui court ──────────────────────────────────
/** Four de pierre et de terre, ouvert en haut. Le trou de coulée regarde +x. */
const fourGeo = () => GEO.four ||= forge(9107, b => {
  const J = (a, k, p) => .030 * sin(a * 3 + p[1] * 5) + .020 * sin(a * 7 - p[1] * 8); b.stone(1, WM.STONE); b.tint = 1; b.lathe(0, 0, [st([[1.02, -.05], [.99, .30], [.92, .72], [.82, 1.10], [.72, 1.34]])], { n: 26, g: 0, lobe: J }); b.tint = 0; b.stone(1, WM.EARTH); b.rn = 60; b.lathe(0, 0, [st([[.73, 1.30], [.75, 1.40], [.69, 1.50], [.60, 1.50], [.55, 1.42]])], { n: 26, g: 0, lobe: J }); b.rn = 40; b.lathe(0, 0, [st([[.55, 1.42], [.56, 1.20], [.57, 1.02]])], { n: 22, g: 0 });
  b.stone(1, WM.EMBER); b.lathe(0, 0, [[[.58, 1.05, 0, 1], [.34, 1.12, .1, 1], [.001, 1.15, 0, 1]]], { n: 16, g: 0 }); const r = b.r; for (let i = 0; i < 40; i++) { const a = r() * TAU, d = sqrt(r()) * .50, s = .028 + r() * .03; b.stone(1, r() < .62 ? WM.EMBER : WM.HIDE); b.box(cos(a) * d - s, cos(a) * d + s, 1.09 + (1 - d) * .06, 1.12 + (1 - d) * .06 + s, sin(a) * d - s, sin(a) * d + s, [0, 0, -1, 0, 0, 0]); }
  for (const y of [.52, 1.02]) { b.stone(1, WM.IRON); const q = y < .8 ? .965 : .855; b.lathe(0, 0, [st([[q + .028, y - .028], [q + .036, y], [q + .024, y + .028]])], { n: 26, g: 0, lobe: J }); }
  /* le nez de coulée */ b.stone(1, WM.EARTH); b.rn = 60; const V = [[.80, .16, .62, .30], [1.13, .20, .52, .20]]; for (const s of [-1, 1]) b.quad(V[0][0], .10, s * V[0][3], V[1][0], .10, s * V[1][3], V[1][0], V[1][2], s * V[1][3] * .8, V[0][0], V[0][2], s * V[0][3] * .8, 0, .2, s, 0, true); b.quad(V[0][0], V[0][2], -.24, V[1][0], V[1][2], -.16, V[1][0], V[1][2], .16, V[0][0], V[0][2], .24, .3, 1, 0, 0, true); for (const [z0, z1] of [[-.20, -.045], [.045, .20]]) b.quad(V[1][0], .10, z0, V[1][0], .10, z1, V[1][0], .52, z1, V[1][0], .52, z0, 1, 0, 0, 0, true); b.quad(V[1][0], .405, -.05, V[1][0], .405, .05, V[1][0], .52, .05, V[1][0], .52, -.05, 1, 0, 0, 0, true); b.quad(V[1][0], .10, -.05, V[1][0], .10, .05, V[1][0], .315, .05, V[1][0], .315, -.05, 1, 0, 0, 0, true);
  /* les gueules des soufflets, à l'opposé */ for (const s of [-1, 1]) { b.stone(1, WM.EARTH); b.rn = 210; pole(b, [-.86, .36, s * .34], [-1.12, .40, s * .46], .12, .085, 1, WM.EARTH, 10); } });
/** Bouchon d'argile, au bout du nez. */
const bouchonGeo = () => GEO.bo ||= forge(9108, b => { b.stone(1, WM.EARTH); b.rn = 230; pole(b, [-.02, 0, 0], [.045, 0, 0], .058, .040, 1, WM.EARTH, 10); });
/** Rigole de terre, du nez du four à l'entonnoir. L : longueur ; y0, y1 : fond au départ et à l'arrivée. */
const rigole = (L, y0, y1) => forge(9109, b => { b.stone(1, WM.EARTH); b.rn = 60; const n = 9, S = [[-.27, null], [-.15, .075], [-.078, .080], [-.056, 0], [.056, 0], [.078, .080], [.15, .075], [.27, null]]; const P = (i, j) => { const u = i / n, x = u * L, [z, h] = S[j]; return [x, h === null ? -.03 : lerp(y0, y1, u) + h, z * (1 + .06 * sin(i * 2.3 + j))]; }; for (let i = 0; i < n; i++) for (let j = 0; j < S.length - 1; j++) { const p = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], A = p[1].map((x, k) => x - p[0][k]), B = p[3].map((x, k) => x - p[0][k]), N = [B[1] * A[2] - B[2] * A[1], B[2] * A[0] - B[0] * A[2], B[0] * A[1] - B[1] * A[0]], s = N[1] < 0 ? -1 : 1; b.rn = 60; b.quad(...p[0], ...p[1], ...p[2], ...p[3], N[0] * s, N[1] * s, N[2] * s, 0, true); } });
/** Matière liquide : elle éclaire sans être éclairée. uK : front (0..1) ; uF : force. */
const liquide = u => litMaterial({ name: 'coulee', side: THREE.DoubleSide, uniforms: { tNoise: TX.noise, ...u }, vert: /* glsl */`in vec3 position,normal;in vec2 uv;out vec3 vP,vN;out vec2 vU;void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vN=mat3(modelMatrix)*normal;vU=uv;gl_Position=projectionMatrix*viewMatrix*w;}`, depthFrag: `in vec2 vU;uniform vec4 uK;void main(){if(vU.x>uK.x||vU.x<uK.y)discard;oCol=vec4(1.);}`,
  frag: /* glsl */`in vec3 vP,vN;in vec2 vU;uniform sampler2D tNoise;uniform vec4 uK;void main(){if(vU.x>uK.x||vU.x<uK.y)discard;float t=uTime*uK.w;vec4 n=texture(tNoise,vec2(vU.x*1.9-t*.55,vU.y*.35)),m=texture(tNoise,vec2(vU.x*5.3-t*1.1,vU.y*.9+.4));float b=abs(vU.y-.5)*2.,c=smoothstep(.55,.80,n.x*.7+m.x*.45)*.72+smoothstep(.72,1.,b)*.35,h=clamp(1.05-c,0.,1.);h=mix(h,1.,smoothstep(.10,0.,uK.x-vU.x)*step(uK.x,.999)*.5);vec3 e=mix(vec3(.85,.10,.012),mix(vec3(1.,.36,.05),vec3(1.,.72,.30),smoothstep(.55,1.,h)),smoothstep(.10,.65,h))*mix(.7,11.,h*h)*uK.z;e=applyFog(e,vP);oCol=vec4(e,0.);}` });
const nappe = (L, y) => { /* ruban posé au fond de la rigole */ const g = new THREE.PlaneGeometry(1, 1, 24, 2), P = g.attributes.position, U = g.attributes.uv, N = g.attributes.normal; for (let i = 0; i < P.count; i++) { const u = U.getX(i), v = U.getY(i); P.setXYZ(i, u * L, y(u) + .024 + .012 * sin(v * PI), (v - .5) * .118); N.setXYZ(i, 0, 1, 0); } g.computeBoundingSphere(); return g; };
const disque = r => { const g = new THREE.CircleGeometry(r, 20); g.rotateX(-PI / 2); const U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setX(i, U.getX(i) * .5); g.computeBoundingSphere(); return g; };
export class Four {
  /** (x, z) : le four ; (px, pz) : l'entonnoir du moule ; y1 : sa hauteur au-dessus du sol. */
  constructor(Q, x, z, px, pz, y1 = SAILLIE, R = .95) {
    const a = this.a = atan2(-(pz - z), px - x), d = hypot(px - x, pz - z), L = this.L = d - 1.12 - .02; Object.assign(this, { Q, M: Q.M, x, z, px, pz, y1 }); this.f = Q.chose(fourGeo(), freeCraft()).pose(x, GND, z, a); this.f.d = [1.3, 1, 1.3]; this.N = [x + cos(a) * 1.14, GND + .36, z - sin(a) * 1.14]; this.b = Q.chose(bouchonGeo(), freeCraft()).pose(...this.N, a);
    this.r = Q.chose(rigole(L, .29, y1 + .05), freeCraft()).pose(this.N[0], GND, this.N[2], a); this.uC = { value: new THREE.Vector4(0, 0, 1, 1) }; this.n = Q.chose(nappe(L + .06, u => lerp(.29, y1 + .05, u)), liquide({ uK: this.uC })).pose(this.N[0], GND, this.N[2], a).montre(false);
    this.uJ = { value: new THREE.Vector4(1, 0, 1, 1.6) }; const j = new THREE.CylinderGeometry(.034, .024, .24, 9, 4, true); { const U = j.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, 1 - U.getY(i), U.getX(i)); j.computeBoundingSphere(); } this.j = Q.chose(j, liquide({ uK: this.uJ })).montre(false).pose(px, GND + y1 - .05, pz); this.uE = { value: new THREE.Vector4(1, 0, 1, .12) }; this.e = [Q.chose(disque(.112), liquide({ uK: this.uE })), ...[-1, 1].map(() => Q.chose(disque(.028), liquide({ uK: this.uE })))]; for (const e of this.e) e.montre(false); this.R = R; this.am = 0; this.vert = 0; this.feu = 0;
  }
  /** Le feu au gueulard. v : sa vigueur ; vert : combien de flammes ont verdi. */
  flammes(v = 1, vert = 0) { const L = []; for (let i = 0; i < 7; i++) { const a = i * 2.4 + 1, r = i ? .30 : 0; L.push([this.x + cos(a) * r, GND + 1.20, this.z + sin(a) * r, (.36 + .17 * ((i * 5) % 3)) * v * (i >= 7 - vert || vert && i === 0 ? -1 : 1), i ? 0 : 6.5 * v]); } this.M.brasier = L; this.M.tf = 0; return this; }
  /** Un point près du trou de coulée : u le long de la rigole, y au-dessus du sol, v de côté. */
  au(u, y, v) { const c = cos(this.a), s = sin(this.a), N = this.N; return [N[0] + c * u + s * v, GND + y, N[2] - s * u + c * v]; }
  /** Avance du bronze : k le long de la rigole (0..1), q sa queue ; jet : il tombe ; force : sa lumière. */
  coule(k, q = 0, jet = 0, force = 1) { this.uC.value.set(k, q, force, 1); this.n.montre(k > q); this.j.montre(jet > .5); this.uJ.value.z = force; return this; }
  /** Le métal qui remonte dans l'entonnoir et les évents. h : 0 au fond, 1 à ras. am : angle du moule. */
  monte(h, force = 1) { const s = this.R * .34, c = cos(this.am), n = sin(this.am); this.e.forEach((e, i) => { const x = i === 0 ? 0 : i === 1 ? -s : s; e.montre(h > .02).pose(this.px + c * x, GND + this.y1 - (i ? .09 : .13) * (1 - h) + .004, this.pz - n * x); }); this.uE.value.z = force; return this; }
}
/** Portique à deux fourches, pour pendre les trois barres. */
export const fourches = (l = 1.3, h = 1.34) => forge(9110, b => { for (const s of [-1, 1]) { pole(b, [s * l / 2, -.12, 0], [s * l / 2 - s * .02, h, 0], .024, .019, 1, WM.BARK, 7); pole(b, [s * l / 2 - s * .015, h - .10, 0], [s * l / 2 + s * .06, h + .10, .015], .014, .009, 1, WM.BARK, 6); pole(b, [s * l / 2 - s * .02, h - .06, 0], [s * l / 2 - s * .09, h + .09, -.01], .013, .008, 1, WM.BARK, 6); pole(b, [s * l / 2, .0, .30], [s * l / 2 - s * .01, h * .62, .02], .017, .013, 1, WM.BARK, 6); } pole(b, [-l / 2 - .16, h + .022, 0], [l / 2 + .20, h + .010, 0], .018, .014, 1, WM.BARK, 7); for (const x of [-.4, 0, .4]) { pole(b, [x, h + .03, .017], [x, h - .10, .004], .0045, .0045, 1, WM.ROPE, 5); pole(b, [x, h + .03, -.017], [x, h - .10, -.004], .0045, .0045, 1, WM.ROPE, 5); } });
/** Le bâti d'une paire de grands soufflets : deux semelles, quatre pieds, et la perche où se tient l'homme. L'origine est au bout du four, +x s'en éloigne. */
export const bati = () => GEO.bt ||= forge(9120, b => { for (const x of [.30, 1.42]) { beam(b, [x, .33, -.86], [x, .33, .86], .11, .10, 1); for (const s of [-1, 1]) beam(b, [x, -.02, s * .70], [x, .30, s * .70], .10, .10, 1); } for (const s of [-1, 1]) { pole(b, [.76, -.05, s * .94], [.74, 1.98, s * .90], .045, .036, 1, WM.BARK, 8); pole(b, [.20, -.05, s * .94], [.74, 1.40, s * .92], .030, .026, 1, WM.BARK, 7); } pole(b, [.74, 1.80, -1.06], [.74, 1.80, 1.06], .034, .030, 1, WM.BARK, 8); });
/** Portique de levage : deux chevalets, une poutre, et les fers qui tiennent la cloche par ses anses. La bouche pend à `PEND` du sol ; la poutre est le long de x. */
export const PEND = .62; export const portique = R => GEO['po' + R] ||= forge(9121, b => { const H = PEND + 2.22 * R + .16, W = 1.12 * R + .52; for (const s of [-1, 1]) { for (const q of [-1, 1]) beam(b, [s * W, -.05, q * .98], [s * (W - .06), H + .02, q * .07], .15, .15, 1); beam(b, [s * (W - .02), H * .38, -.66], [s * (W - .02), H * .38, .66], .09, .11, 1); beam(b, [s * W, H * .62, 0], [s * (W - .85), H + .02, 0], .09, .09, 1); } beam(b, [-W - .34, H + .10, 0], [W + .34, H + .10, 0], .22, .20, 1); for (const q of [-1, 1]) { b.stone(1, WM.IRON); b.box(-.028, .028, PEND + 2.02 * R, H + .22, q * .115 - .010, q * .115 + .010, [0, 0, 0, 0, 0, 0]); } b.stone(1, WM.IRON); b.box(-.028, .028, H + .205, H + .225, -.125, .125, [0, 0, 0, 0, 0, 0]); pole(b, [0, PEND + 2.05 * R, -.17], [0, PEND + 2.05 * R, .17], .022, .022, 1, WM.IRON, 8); });
/** Une plaque de terre brûlée, de taille un. */
export const plaqueBrulee = () => GEO.pb ||= forge(9122, b => { b.stone(1, WM.EARTH); b.rn = 24; b.box(-.5, .42, 0, .16, -.38, .5, [0, 0, 0, 0, 0, 0]); });
/** La cloche brisée : huit morceaux qui tombent chacun de leur côté. */
export class Brisee {
  constructor(Q, c, o = {}) { this.Q = Q; this.c = c; const R = c.R; this.L = ECLATS.map(([u0, u1, v0, v1], i) => { const e = Q.suit(eclat(Q.M, R, i, o)), u = (u0 + u1) / 2, haut = i > 4; return { e, u, vm: (v0 + v1) / 2, haut, d: (haut ? .25 : .55) + .25 * ((i * 7) % 5) / 5, sp: [.9, -.6, 1.4, -1.1, .5, 2.2, -1.8, 1.2][i] }; }); for (const { e } of this.L) e.montre(false); }
  tombe(s = .75) {
    const { Q, c } = this, R = c.R, p0 = [c.x, c.y, c.z], a = c.a; c.montre(false); const pv = new THREE.Vector3(), q0 = new THREE.Quaternion(), qr = new THREE.Quaternion(), ax = new THREE.Vector3();
    return Q.anime(s, k => { for (const { e, u, vm, haut, d, sp } of this.L) { const th = u * TAU - a, cx = cos(th), cz = sin(th), h = vm * 1.8 * R, r0 = rayonA(vm * 1.8) * R, y0 = p0[1] + h, y1 = GND + (haut ? .20 : .12) + .05, t = min(1, k * (1 + .25 * (1 - vm))), y = lerp(y0, y1, t * t), rr = r0 + d * k, an = (haut ? 1.35 : 1.15) * PI / 2 * t; ax.set(-cz, 0, cx); /* il bascule vers le dehors */ qr.setFromAxisAngle(ax, -an); q0.setFromAxisAngle(HAUTE, -0 + a + sp * .25 * t); q0.premultiply(qr); pv.set(cos(u * TAU) * r0, h, sin(u * TAU) * r0).applyQuaternion(q0); e.montre(true).oriente(p0[0] + cx * rr - pv.x, y - pv.y, p0[2] + cz * rr - pv.z, q0); } }, false);
  }
}
const HAUTE = new THREE.Vector3(0, 1, 0);
/** Traîneau de chêne qui porte la cloche. */
export const traineau = R => forge(9111, b => { for (const s of [-1, 1]) { b.stone(1, WM.OAK); beam(b, [-1.55 * R, .10, s * .58 * R], [1.75 * R, .10, s * .58 * R], .16, .20, 1); beam(b, [1.75 * R, .10, s * .58 * R], [2.05 * R, .30, s * .58 * R], .15, .17, 1); } for (const x of [-1.2, -.45, .45, 1.2]) { b.stone(1, WM.OAK); beam(b, [x * R, .245, -.92 * R], [x * R, .245, .92 * R], .17, .10, 1); } });
/** Le joug : une grosse bille de chêne sanglée sur les anses, et ses deux tourillons. L'axe est à l'origine, le long de z. */
export const joug = (R, l) => forge(9112, b => { b.stone(1, WM.OAK); const w = 1.02 * R, y0 = -.06 * R, y1 = .42 * R, d = .19 * R; b.box(-d, d, y0, y1, -w, w, [0, 0, 0, 0, 0, 0]); for (const s of [-1, 1]) { b.stone(1, WM.OAK); b.box(-d * .8, d * .8, y1, y1 + .16 * R, s > 0 ? .18 * R : -.62 * R, s > 0 ? .62 * R : -.18 * R, [0, 0, 0, 0, 0, 0]); pole(b, [0, 0, s * w * .92], [0, 0, s * l], .040, .034, 1, WM.IRON, 10); b.stone(1, WM.IRON); b.box(-d - .012, d + .012, y0 - .012, y1 + .012, s * w * .9 - .035, s * w * .9 + .035, [0, 0, 0, 0, 0, 0]); for (const z of [.24 * R, .10 * R]) { b.stone(1, WM.IRON); b.box(-d - .014, d + .014, -.30 * R, y1 + .014, s * z - .020, s * z + .020, [0, 0, 0, 0, 0, 0]); } } });
/** Bras de sonnerie : un long levier de frêne au bout du joug, où s'attache la corde. */
export const bras = (R, z, l) => forge(9113, b => { beam(b, [-.30, .10 * R, z], [l, .10 * R, z], .075, .10, 1); beam(b, [.30, .12 * R, z], [0, .52 * R, z], .06, .07, 1); });
/** Battant de fer, pendu sous l'axe : l, longueur. */
export const battant = (R, l) => forge(9114, b => { pole(b, [0, 0, 0], [0, -l + .10 * R, 0], .020 * R + .008, .034 * R + .008, 1, WM.IRON, 9); b.stone(1, WM.IRON); b.lathe(0, 0, [st([[.02 * R, -l - .20 * R], [.045 * R, -l - .13 * R], [.050 * R, -l - .08 * R], [.105 * R, -l], [.085 * R, -l + .09 * R], [.036 * R, -l + .15 * R]])], { n: 14, g: 0 }); });
/** Cloche dans son joug : elle balance avec lui, le battant suit à son heure. */
export class Volante {
  /** (x, y, z) : l'axe ; a : cap (l'axe des tourillons est le long du z local). */
  constructor(Q, c, x, y, z, a = 0, o = {}) { const R = c.R; Object.assign(this, { c, x, y, z, a, R, th: 0, tb: 0 }); this.j = Q.chose(joug(R, o.l ?? 1.4 * R), freeCraft()); this.l = 1.52 * R; this.b = Q.chose(battant(R, this.l), freeCraft()); if (o.bras) this.k = Q.chose(bras(R, o.bz ?? 1.18 * R, o.bras), freeCraft()); this.bz = o.bz ?? 1.18 * R; this.bl = o.bras || 0; this.pose(0, 0); }
  /** th : angle de la cloche ; tb : angle du battant, dans le monde. */
  pose(th, tb = th) { this.th = th; this.tb = tb; const { x, y, z, a, R } = this, ca = cos(a), sa = sin(a), s = sin(th), c = cos(th), at = (u, v) => [x + ca * u, y + v, z - sa * u]; this.j.pose(x, y, z, a, 0, th); this.k?.pose(x, y, z, a, 0, th); const o = at(s * AXE * R, -c * AXE * R); this.c.pose(...o, a, 0, th); const p = at(s * (AXE - 1.66) * R, -c * (AXE - 1.66) * R); this.b.pose(...p, a, 0, tb); return this; }
  /** Bout du levier, où tire la corde. */
  bout() { const { x, y, z, a, th, bl, bz, R } = this, u = cos(th) * bl - sin(th) * .10 * R, v = sin(th) * bl + cos(th) * .10 * R; return [x + cos(a) * u + sin(a) * bz, y + v, z - sin(a) * u + cos(a) * bz]; }
}
/** Petit gibet dressé sur la brouette du fondeur : deux cloches d'essai y pendent. */
export const gibet = () => GEO.gi ||= forge(9117, b => { for (const x of [-.36, .52]) { b.stone(1, WM.OAK); beam(b, [x, .46, 0], [x, 1.30, 0], .055, .055, 1); for (const s of [-1, 1]) beam(b, [x, .50, s * .24], [x, .84, s * .02], .034, .034, 1); } beam(b, [-.46, 1.32, 0], [.62, 1.32, 0], .065, .060, 1); b.stone(1, WM.IRON); for (const [x, r] of [[-.16, .11], [.20, .19]]) { b.box(x - .030, x + .030, 1.285, 1.360, -.040, .040, [0, 0, 0, 0, 0, 0]); pole(b, [x, 1.29, 0], [x, 1.29 - .05 - .20 * r, 0], .007, .007, 1, WM.IRON, 6); } });
/** Où pendent les deux cloches du gibet : [x le long de la brouette, hauteur de la bouche, rayon]. */
export const PENDUES = [.11, .19].map((r, i) => [i ? .20 : -.16, 1.29 - .05 - 2.14 * r, r]);

// ── La cage de bois, dans la tour ────────────────────────────────────────────
/** Demi-longueur des sablières (il reste un doigt jusqu'au mur), demi-écart des deux chevalets. */
export const CAGE = 5.413, ECART = 1.36, hautAxe = R => 1.06 + 2.12 * R;
/** Un coin de chêne, la pointe en bas : il entre entre la poutre et le mur. Origine : la pointe, au milieu. */
export const coinDebout = () => GEO.cd9 ||= forge(9117, b => { b.stone(1, WM.OAK); const w = .085, h = .36, a = .010, c = .038; b.quad(-a, 0, w, a, 0, w, c, h, w, -c, h, w, 0, 0, 1, 0); b.quad(a, 0, -w, -a, 0, -w, -c, h, -w, c, h, -w, 0, 0, -1, 0); b.quad(a, 0, w, a, 0, -w, c, h, -w, c, h, w, 1, -.08, 0, 0); b.quad(-a, 0, -w, -a, 0, w, -c, h, w, -c, h, -w, -1, -.08, 0, 0); b.tint = 2; b.quad(-c, h, w, c, h, w, c, h, -w, -c, h, -w, 0, 1, 0, 0); b.tint = 0; });
/** H : hauteur de l'axe au-dessus du plancher. Origine : l'axe de la tour, au niveau du plancher. */
export const cage = H => GEO['cg' + H] ||= forge(9116, b => {
  const X = 5.34, n = 34, w = 2 * X / n; for (let i = 0; i < n; i++) { b.stone(1, WM.OAK); b.tint = i % 4 === 1 ? 1 : 0; const x = -X + i * w; b.box(x + .007, x + w - .007, -.08, ((i * 7) % 5) * .0025, -X, X, [0, 0, 0, 0, 0, 0]); } b.tint = 0;
  for (const z of [-ECART, ECART]) { const s2 = z > 0 ? 1 : -1; beam(b, [-CAGE, .16, z], [CAGE, .16, z], .30, .32, 1); for (const s of [-1, 1]) { beam(b, [s * 2.35, .28, z], [s * .19, H - .30, z], .22, .24, 1); beam(b, [s * 3.6, .28, z], [s * 1.02, H * .60, z], .15, .17, 1); } beam(b, [-1.62, .28 + (H - .58) * .36, z], [1.62, .28 + (H - .58) * .36, z], .16, .20, 1); beam(b, [-.52, H - .19, z], [.52, H - .19, z], .30, .26, 1); beam(b, [0, .30, z], [0, H - .30, z], .17, .20, 1);
    for (const s of [-1, 1]) beam(b, [s * .34, .26, z + s2 * 1.75], [s * .30, H - .36, z + s2 * .12], .15, .15, 1); b.stone(1, WM.IRON); b.box(-.10, .10, H - .065, H - .034, z - .10, z + .10, [0, 0, 0, 0, 0, 0]); for (const s of [-1, 1]) { b.stone(1, WM.IRON); b.box(s * .075 - .02, s * .075 + .02, H - .06, H + .055, z - .085, z + .085, [0, 0, 0, 0, 0, 0]); } }
  for (const x of [-4.55, 4.55]) beam(b, [x, .15, -CAGE], [x, .15, CAGE], .26, .28, 1); for (const s of [-1, 1]) beam(b, [-1.4, .13, s * (ECART + 1.80)], [1.4, .13, s * (ECART + 1.80)], .24, .26, 1);
});
/** La potence du beffroi : deux poutres sorties par la baie, et la poulie au bout. L : de l'axe de la corde au nu du mur. */
export const potenceB = L => GEO['pb' + L] ||= forge(9118, b => { for (const s of [-1, 1]) { beam(b, [-.55, 0, s * .24], [L + 4.2, 0, s * .24], .20, .28, 1); beam(b, [L * .42, -.10, s * .24], [L + .35, -2.05, s * .24], .15, .17, 1); } beam(b, [-.34, .20, -.42], [-.34, .20, .42], .14, .12, 1); beam(b, [L + .45, -2.12, -1.05], [L + .45, -2.12, 1.05], .20, .18, 1); beam(b, [L + 1.6, .22, -1.9], [L + 1.6, .22, 1.9], .18, .16, 1); b.stone(1, WM.OAK); pole(b, [0, -.12, -.05], [0, -.12, .05], .24, .24, 1, WM.OAK, 20); pole(b, [0, -.12, -.30], [0, -.12, .30], .026, .026, 1, WM.IRON, 7); });
void abs; void round; void eclat;
