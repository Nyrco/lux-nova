import * as THREE from 'three';
import { litMaterial } from '../gfx/pipeline.js';
import { T as TX, S as SAISON } from '../gfx/materials.js';
import { Mason, frame } from '../arch/builder.js';
import { clamp, lerp, rng, noise2 } from '../core/util.js';
import { DIG, GND } from './terrain.js';
import { Pool, VERT as V_LOT, VFREE } from './pool.js';
import { WM } from './works.js';
const { PI, sin, cos, abs, min, max, hypot, floor, ceil, round, sqrt, log, exp, cbrt, atan2 } = Math;

// La terre qu'on creuse à la main. La fosse est découpée en blocs, comme un pain : un coup de bêche en ôte un, net, jusqu'au lit d'en dessous,
// et rien ne traîne derrière. On va lit par lit, jusqu'au gravier. La terre sortie fait un seul tas, rond, qui monte avec elle.
// Tout tient dans deux nombres par endroit : combien de lits on a ôtés, et combien de blocs on a versés sur le tas.
const C = .05;
/** Le contour de la fosse, vu d'en haut (un polygone sans creux), et ses lits. */
export const FOSSE = { B: [[42.1, -4.2], [44.57, -4.2], [46.17, -3.68], [47.82, -1.41], [47.82, 1.41], [46.17, 3.68], [44.57, 4.2], [42.1, 4.2]], x0: 42.1, z0: -4.2, c: .70, nx: 9, nz: 12, lits: 3, h: .36, rampe: { x: 43.15, w: .62, z: 4.2, l: 2.6 }, tas: [46.9, 9.0], pente: .65, foison: .44 };
const F = FOSSE, BORD = F.B.map((p, i) => { const q = F.B[(i + 1) % F.B.length], dx = q[0] - p[0], dz = q[1] - p[1], l = hypot(dx, dz); return [dz / l, -dx / l, -(p[0] * dz - p[1] * dx) / l]; });
/** Distance au bord de la fosse : négative au-dedans. */
export const auBord = (x, z) => { let d = -1e9; for (const b of BORD) d = max(d, b[0] * x + b[1] * z + b[2]); return d; };
/** Les blocs d'un lit : leur centre. */
const CASES = []; const OU = new Int16Array(F.nx * F.nz).fill(-1); for (let j = 0; j < F.nz; j++) for (let i = 0; i < F.nx; i++) { const x = F.x0 + (i + .5) * F.c, z = F.z0 + (j + .5) * F.c; if (auBord(x, z) < -.04) { OU[j * F.nx + i] = CASES.length; CASES.push([x, z, i, j]); } }
const pres = (i, j) => { i = clamp(i, 0, F.nx - 1); j = clamp(j, 0, F.nz - 1); let k = OU[j * F.nx + i]; if (k >= 0) return k; let b = 0, bd = 1e9; const x = F.x0 + (i + .5) * F.c, z = F.z0 + (j + .5) * F.c; CASES.forEach((c, q) => { const d = hypot(c[0] - x, c[1] - z); if (d < bd) { bd = d; b = q; } }); return b; };
const VOIS = CASES.map(([, , i, j]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => i + a < 0 || j + b < 0 || i + a >= F.nx || j + b >= F.nz ? -1 : OU[(j + b) * F.nx + i + a]).filter(k => k >= 0)), BAS = OU[(F.nz - 1) * F.nx + floor((F.rampe.x - F.x0) / F.c)];
/** Nombre de blocs dans toute la fosse, et volume d'un bloc. */
export const BLOCS = CASES.length * F.lits; export const BLOC = F.c * F.c * F.h;

const VERT = /* glsl */`in vec3 position;uniform sampler2D tDig;uniform vec4 uCarre;out vec3 vP;
void main(){float h=texelFetch(tDig,ivec2(position.xy),0).r-.01;vP=vec3(uCarre.x+position.x*uCarre.z,${GND.toFixed(2)}+h-.012,uCarre.y+position.y*uCarre.z);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
const FRAG = /* glsl */`in vec3 vP;uniform highp sampler2D tDig;uniform sampler2D tNoise;uniform vec4 uDigBox;
float H(vec2 p){return textureLod(tDig,(p-uDigBox.xy)/uDigBox.zw,0.).r-.01;}
// Mottes et cailloux posés sur la terre : pente (xy), hauteur, tirage
vec4 miettes(vec2 p,float f,float dens){vec2 q=p*f,ip=floor(q),fp=q-ip;vec4 r=vec4(0.);float ht=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y);float h=hash12(ip+g+f);if(h>dens)continue;vec2 v=fp-g-(hash22(ip+g+11.+f)*.8+.1);float rr=fract(h*37.),an=h*57.,R=mix(.20,.56,rr*rr);vec2 e=mat2(cos(an),-sin(an),sin(an),cos(an))*v*vec2(1.,1.35);float th=atan(e.y,e.x),d=length(e)/(R*(1.+.17*sin(th*3.+h*90.)+.11*sin(th*5.+h*40.)));if(d<1.){float z=sqrt(1.-d*d*.92)*R;if(z>ht){ht=z;r=vec4(v/R*(.35+.95*d*d),z,fract(h*91.));}}}return r;}
void main(){
 vec2 p=vP.xz;float h=H(p),ds=length(cameraPosition-vP);vec3 V=(cameraPosition-vP)/ds;const float e=.032;
 float hx=H(p+vec2(e,0.))-H(p-vec2(e,0.)),hz=H(p+vec2(0.,e))-H(p-vec2(0.,e));vec3 Ng=normalize(vec3(-hx,2.*e,-hz));float raide=smoothstep(.80,.42,Ng.y);
 float m1=.25*(H(p+vec2(.12,.05))+H(p+vec2(-.05,.12))+H(p+vec2(-.12,-.05))+H(p+vec2(.05,-.12))),m2=.25*(H(p+vec2(.36,-.14))+H(p+vec2(.14,.36))+H(p+vec2(-.36,.14))+H(p+vec2(-.14,-.36)));
 float ao=1./(1.+max(0.,m1-h)*5.+max(0.,m2-h)*2.);
 vec2 uv=p+vec2(.83,-.61)*vP.y*raide;vec4 n=texture(tNoise,uv*.47),n2=texture(tNoise,uv*2.1),ff=texture(tNoise,uv*8.3);vec2 uf=vec2(uv.x*.80-uv.y*.60,uv.x*.60+uv.y*.80)*2.1;Ph g=photo(TERRE,uv*.77),f=photo(TERRE,uf);f.n=vec2(.80*f.n.x+.60*f.n.y,-.60*f.n.x+.80*f.n.y);
 float jete=smoothstep(.002,.022,h);
 // les lits : l'humus, la terre brune, l'argile, et le gravier tout au fond
 float s=max(0.,-h)+(n.x-.5)*.05;vec3 hum=vec3(.118,.083,.050),bru=vec3(.265,.180,.102),arg=vec3(.41,.300,.175);vec3 a=mix(hum,bru,smoothstep(.09,.17,s));a=mix(a,arg,smoothstep(.40,.50,s+(n2.y-.5)*.05));a=mix(a,arg*vec3(1.10,1.12,1.16),smoothstep(.76,.84,s));
 float gra=smoothstep(.985,1.03,s+(n2.x-.5)*.03);
 vec3 mel=mix(hum*1.12,bru,clamp(.30+(n.z-.5)*1.5+(n2.x-.5)*.9+h*.5,0.,1.));a=mix(a,mel,jete);
 a*=1.10*teinte(g,mix(.90,.62,raide))*teinte(f,.35)*(.92+.16*ff.x);ao*=mix(1.,.62+.62*g.h,.8);
 // la bêche laisse une coupe lisse, un peu luisante, rayée par la lame ; la terre jetée fait des mottes
 float raie=sin((p.x*.9+p.y*1.1)*52.+n2.x*5.)*.5+.5;a*=1.-.10*raie*raide*(1.-jete);
 vec3 N=bump(Ng,vP,uv,g.n*mix(1.,.62,raide)+f.n*mix(.45,.25,raide)+(ff.xz-.5)*mix(.16,.08,raide),.95);
 float pr=smoothstep(13.,3.,ds);if(pr>.01&&jete+gra>.01){vec4 c1=miettes(uv,mix(13.,17.,gra),mix(.75,.92,gra)*(1.-.6*raide)),c2=miettes(uv+3.7,34.,.78);float on=max(jete,gra),k1=step(.001,c1.z)*pr*on,k2=step(.001,c2.z)*pr*on*(1.-k1*.5);
  N=normalize(N+vec3(c1.x,0.,c1.y)*k1*.95+vec3(c2.x,0.,c2.y)*k2*.62);
  vec3 cai=mix(vec3(.34,.31,.27),vec3(.60,.56,.48),c1.w)*(.85+.3*ff.y);cai=mix(cai,vec3(.46,.33,.22),step(.8,fract(c1.w*7.)));a=mix(a,mix(vec3(.36,.30,.21)*(.8+.4*ff.x),cai,k1),gra);
  a*=mix(1.,.72+.60*c1.w,k1*.8*jete)*mix(1.,.78+.46*c2.w,k2*.7);float cr=1.-.34*on*pr*(1.-k1)*(1.-k2);a*=cr;ao*=mix(1.,cr,.6);}
 a=mix(a,a*.5,uSeason.y*.5*(1.-raide));
 Surf q;q.P=vP;q.N=N;q.Ng=Ng;q.V=V;q.alb=a;q.rough=mix(.96,.74,raide*(1.-jete));q.f0=.03;q.metal=0.;q.ao=ao;q.trans=0.;q.emis=vec3(0.);vec4 c=shade(q);c.rgb=applyFog(c.rgb,vP);oCol=c;}`;

// La même terre, détachée : mottes qui volent, motte sur la bêche, terre d'un panier. vE porte la place dans l'objet, pour que le grain bouge avec lui.
const FRAG_M = /* glsl */`in vec3 vP,vN;in vec4 vE;flat in vec4 vI;in float vA;uniform sampler2D tNoise;
void main(){vec3 V=normalize(cameraPosition-vP),Ng=normalize(vN);vec3 o=vE.xyz+vI.x*3.7;vec2 uv=vec2(o.x+o.y*.7,o.z-o.y*.6)*vE.w*.25;vec4 n=texture(tNoise,uv*.9),f=grain(TERRE,uv*2.2),ff=texture(tNoise,uv*9.);
 vec3 hum=vec3(.118,.083,.050),bru=vec3(.265,.180,.102);vec3 a=mix(hum*1.12,bru,clamp(.34+(n.z-.5)*1.4+(vI.x-.5)*.9,0.,1.));a*=(.30+.78*f.w)*(.78+.36*ff.x);
 vec3 N=normalize(Ng+vec3(ff.x-.5,ff.y-.5,ff.z-.5)*.95+vec3(f.x-.5,0.,f.y-.5)*.55);Surf q;q.P=vP;q.N=N;q.Ng=Ng;q.V=V;q.alb=a;q.rough=.96;q.f0=.03;q.metal=0.;q.ao=.62+.38*smoothstep(-.7,.5,Ng.y);q.trans=0.;q.emis=vec3(0.);vec4 c=shade(q);c.rgb=applyFog(c.rgb,vP);oCol=c;}`;
const matM = vert => litMaterial({ name: 'motte', vert, frag: FRAG_M, uniforms: { tNoise: TX.noise }, side: THREE.DoubleSide });
let mLibre = null; export const terreLibre = () => mLibre ||= matM(VFREE);

/** Ajoute à un maillage une boule de terre cabossée. a, b, c : ses demi-tailles ; gr : grosseur du grain. */
function boule(M, X, Y, Z, a, b, c, seed, n, m, plat = -2, gr = 1) {
  M.stone(1, WM.EARTH); const R = (x, y, z) => .84 + .30 * noise2(x * 1.7 + seed * 3.1, z * 1.7 + y * 2.3) + .16 * noise2(x * 4.1 + y * 3, z * 4.1 + seed), P = (i, j) => { const t = i % n / n * 2 * PI, q = j / m * PI, x = sin(q) * cos(t), y = cos(q), z = sin(q) * sin(t), r = R(x, y, z); return [x * r * a, max(plat, y * r) * b, z * r * c]; };
  const L = []; for (let j = 0; j <= m; j++) { const l = []; for (let i = 0; i <= n; i++) { const p = P(i, j), q = P(i + 1, j), r = P(i, min(m, j + 1)), s = P(i + n - 1, j), t = P(i, max(0, j - 1)), u = [q[0] - s[0], q[1] - s[1], q[2] - s[2]], v = [r[0] - t[0], r[1] - t[1], r[2] - t[2]]; let N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], k = hypot(...N); if (k < 1e-7 || j === 0 || j === m) { N = [0, j ? -1 : 1, 0]; k = 1; } if (N[0] * p[0] + N[1] * p[1] + N[2] * p[2] < 0) k = -k; l.push(M.v(X + p[0], Y + p[1], Z + p[2], N[0] / k, N[1] / k, N[2] / k, clamp(p[0] / a * .9 + 1.6, 0, 3.9), clamp(p[1] / b * .9 + 1.6, 0, 3.9), clamp(p[2] / c * .9 + 1.6, 0, 3.9), gr)); } L.push(l); }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) M.quadI(L[j][i], L[j][i + 1], L[j + 1][i + 1], L[j + 1][i], 0);
}
export function motteGeo(seed = 1, a = 1, b = 1, c = 1, n = 8, m = 5, plat = -2, gr = 1) { const M = new Mason(seed); M.f = frame(0, 0, 0); boule(M, 0, 0, 0, a, b, c, seed, n, m, plat, gr); return M.finish().geo; }
/** La terre d'un panier : un dôme de mottes et de miettes. */
export function combleGeo() { const M = new Mason(12); M.f = frame(0, 0, 0); boule(M, 0, .235, 0, .240, .070, .240, 4, 18, 9, -.1, 3); const r = rng(31); for (let i = 0; i < 34; i++) { const t = r() * 2 * PI, d = sqrt(r()) * .185, s = .013 + .030 * r() ** 1.6; boule(M, cos(t) * d, .292 - d * d * 1.5, sin(t) * d, s * 1.2, s * .8, s, i + 7, 6, 4, -2, .8); } return M.finish().geo; }

/** La chaux du trait qui entoure les blocs visés : un ruban clair, posé sur la terre telle qu'elle est. */
class Cadre {
  constructor(M) {
    this.M = M; const g = this.g = new THREE.BufferGeometry(), I = []; this.P = new Float32Array(N_CAD * 2 * 9 * 3); this.U = new Float32Array(N_CAD * 2 * 9); for (let k = 0; k < N_CAD; k++) for (let i = 0; i < 8; i++) { const a = (k * 9 + i) * 2; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } g.setAttribute('position', new THREE.BufferAttribute(this.P, 3)); for (let i = 0; i < this.U.length; i++) this.U[i] = i % 2 * 2 - 1; g.setAttribute('aU', new THREE.BufferAttribute(this.U, 1)); g.setIndex(I); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    const m = this.m = new THREE.Mesh(g, litMaterial({ name: 'cadre', side: THREE.DoubleSide, uniforms: { tNoise: TX.noise }, vert: 'in vec3 position;in float aU;out vec3 vP;out float vU;void main(){vP=position;vU=aU;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}', frag: /* glsl */`in vec3 vP;in float vU;uniform sampler2D tNoise;void main(){vec4 m=texture(tNoise,vP.xz*5.3+vP.y*2.);if(abs(vU)*.7+m.x*.6>.95)discard;Surf s;s.P=vP;s.N=s.Ng=vec3(0.,1.,0.);s.V=normalize(cameraPosition-vP);s.alb=vec3(.92,.89,.80);s.rough=.95;s.f0=.03;s.metal=0.;s.ao=1.;s.trans=0.;s.emis=vec3(0.);vec4 c=shade(s);c.rgb=applyFog(c.rgb,vP);oCol=c;}` }));
    m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false; m.ws = new THREE.Sphere(new THREE.Vector3(45, GND, 0), 8); m.visible = false; M.P.add(m, {}); this.cle = '';
  }
  /** L : les blocs à entourer, ou rien. Un côté commun à deux blocs n'est pas tracé. */
  met(t, L) {
    if (!L?.length) { this.m.visible = false; this.cle = ''; return; } this.m.visible = true; const cle = L.join() + t.n + (t.enCours ? Math.random() : ''); if (cle === this.cle) return; this.cle = cle; let k = 0; const w = .020, r = F.c / 2, S = new Set(L);
    for (const q of L) { const [x, z, i, j] = CASES[q]; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const o = i + a < 0 || j + b < 0 || i + a >= F.nx || j + b >= F.nz ? -1 : OU[(j + b) * F.nx + i + a]; if (S.has(o) || k >= N_CAD) continue; for (let n = 0; n <= 8; n++) { const u = lerp(-r, r, n / 8); let X = x + a * (r - .03) + b * u, Z = z + b * (r - .03) + a * u; const d = auBord(X, Z) + .06; if (d > 0) { X += (x - X) * min(1, d / .5); Z += (z - Z) * min(1, d / .5); } const y = GND + t.haut(X, Z) + .028; for (const e of [0, 1]) { const v = (k * 9 + n) * 2 + e, s = (e * 2 - 1) * w; this.P[v * 3] = X + a * s; this.P[v * 3 + 1] = y; this.P[v * 3 + 2] = Z + b * s; } } k++; } }
    for (let v = k * 18 * 3; v < this.P.length; v++) this.P[v] = 0; this.g.setDrawRange(0, k * 48); this.g.attributes.position.needsUpdate = true;
  }
  ote() { this.M.P.remove(this.m); this.g.dispose(); this.m.material.dispose(); }
}
const N_CAD = 12;

export class Terre {
  /** lits : un chiffre par endroit, combien de lits on y a ôtés ; verse : combien de blocs sont sur le tas. */
  constructor(M, lits = '', verse = 0) {
    this.M = M; const x0 = this.x0 = 41.2, z0 = this.z0 = -5, w = 9, d = 17.4, nx = this.nx = round(w / C) + 1, nz = this.nz = round(d / C) + 1, n = nx * nz; this.h = new Float32Array(n); this.px = new Uint16Array(n).fill(THREE.DataUtils.toHalfFloat(.01));
    this.L = CASES.map((_, i) => clamp(+(lits[i] || 0) || 0, 0, F.lits)); this.pris = new Uint8Array(CASES.length); this.V = verse; this.bosses = []; this.enCours = 0;
    const t = this.tex = new THREE.DataTexture(this.px, nx, nz, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; this.box = new THREE.Vector4(x0 - C / 2, z0 - C / 2, nx * C, nz * C);
    // ce que chaque point doit aux blocs d'alentour : on ne le calcule qu'une fois
    const jp = this.jp = round((F.rampe.z + F.rampe.l + .3 - z0) / C); this.K = new Int16Array(jp * nx * 4).fill(-1); this.W = new Float32Array(jp * nx * 4); const b = .10 / F.c;
    for (let j = 0; j < jp; j++) for (let i = 0; i < nx; i++) { const x = x0 + i * C, z = z0 + j * C, q = (j * nx + i) * 4, s = auBord(x, z) + noise2(x * 1.9, z * 1.9) * .035; if (s < .05) { const u = (x + noise2(x * 1.7, z * 1.7 + 9) * .04 - F.x0) / F.c - .5, v = (z + noise2(x * 1.7 + 5, z * 1.7) * .04 - F.z0) / F.c - .5, I = floor(u), J = floor(v), a = clamp((u - I - .5) / b + .5), c = clamp((v - J - .5) / b + .5); this.K[q] = pres(I, J); this.K[q + 1] = pres(I + 1, J) * 4 + (a > 0 ? 1 : 0); this.K[q + 2] = pres(I, J + 1); this.K[q + 3] = pres(I + 1, J + 1); this.W[q] = a; this.W[q + 1] = c; this.W[q + 2] = clamp(.5 - s / .10); } const R = F.rampe, k = clamp(.5 - (abs(x - R.x) - R.w + noise2(x * 2, z * 2) * .03) / .10); this.W[q + 3] = z > R.z - .3 && z < R.z + R.l ? k * (1 - max(0, z - R.z) / R.l) : 0; }
    // la maille : fine où l'on creuse, deux fois plus large sous le tas
    const P = new Uint16Array(n * 3), I = []; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = (j * nx + i) * 3; P[k] = i; P[k + 1] = j; } const jf = jp - jp % 2, pan = (i, j, s) => { const a = j * nx + i, b = a + s, c = a + s * nx, e = c + s; I.push(a, c, b, b, c, e); }; for (let j = 0; j < jf; j++) for (let i = 0; i < nx - 1; i++) pan(i, j, 1); for (let j = jf; j + 2 < nz; j += 2) for (let i = 0; i + 2 < nx; i += 2) pan(i, j, 2);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(I), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    const mat = litMaterial({ name: 'terre', side: THREE.DoubleSide, uniforms: { ...DIG, tNoise: TX.noise, ...SAISON, uCarre: { value: new THREE.Vector4(x0, z0, C, 0) } }, vert: VERT, frag: FRAG, depthFrag: 'in vec3 vP;void main(){oCol=vec4(1.);}' });
    const m = this.m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false; m.ws = new THREE.Sphere(new THREE.Vector3(x0 + w / 2, GND, z0 + d / 2), hypot(w, d) / 2 + 1); M.P.add(m, { shadow: [0] });
    // les mottes qui volent : elles tombent, et la terre les reprend
    this.vol = []; this.geoM = motteGeo(5, 1, .8, .9, 7, 4); this.pool = new Pool(M.P, this.geoM, 130, { shadow: [0], material: this.matL = matM(V_LOT) }); this.r = rng(77); this.cadre = new Cadre(M); this.fosse(0, jp - 1, 0, nx - 1); this.monceau(); M.tr.ouvre(this); this.maj(0);
  }
  ote() { this.mort = true; this.M.tr.ferme(this); this.M.P.remove(this.m); this.M.P.remove(this.pool.m); this.cadre.ote(); this.m.geometry.dispose(); this.tex.dispose(); this.geoM.dispose(); this.m.material.dispose(); this.matL.dispose(); this.pool.m.dispose?.(); }

  // ── Les blocs ──────────────────────────────────────────────────────────────
  /** Combien de blocs on a ôtés. */
  get n() { let s = 0; for (const l of this.L) s += l; return s; }
  /** Ce qu'on garde de la fosse dans la partie. */
  get texte() { return this.L.join(''); }
  centre(i) { return CASES[i]; }
  lit(i) { return this.L[i]; }
  /** Peut-on ôter ce bloc ? On élargit avant de descendre : jamais plus d'une marche entre voisins. */
  /** Combien de voisins sont encore au même niveau : 0 pour un bloc qui dépasse, 4 pour un bloc en plein milieu. */
  serre(i) { let n = 0; for (const k of VOIS[i]) if (this.L[k] === this.L[i]) n++; return n; }
  libre(i) { const l = this.L[i]; if (l >= F.lits || this.pris[i]) return false; for (const k of VOIS[i]) if (this.L[k] < l) return false; return true; }
  /** Le bloc qu'on peut ôter le plus près d'un point. sauf : [x, z, rayon] à éviter. */
  bloc(x, z, { sauf = [], loin = 1e9, prix } = {}) { let b = -1, bd = loin; for (let i = 0; i < CASES.length; i++) { if (!this.libre(i)) continue; const c = CASES[i], d = hypot(max(0, abs(c[0] - x) - .3), max(0, abs(c[1] - z) - .3)) + hypot(c[0] - x, c[1] - z) * .15 + (prix?.(c, i) || 0); if (d >= bd || sauf.some(s => hypot(c[0] - s[0], c[1] - s[1]) < s[2])) continue; bd = d; b = i; } return b; }
  /** Avec une meilleure bêche on prend les voisins du même coup : ceux du même lit, les plus proches de qui creuse. */
  groupe(i, n, x, z, sauf = []) { const L = [i], l = this.L[i]; while (L.length < n) { let b = -1, bd = 1e9; for (const q of L) for (const k of VOIS[q]) { if (L.includes(k) || this.L[k] !== l || !this.libre(k)) continue; const c = CASES[k], d = hypot(c[0] - x, c[1] - z) + hypot(c[0] - CASES[i][0], c[1] - CASES[i][1]); if (d < bd && !sauf.some(s => hypot(c[0] - s[0], c[1] - s[1]) < s[2])) { bd = d; b = k; } } if (b < 0) break; L.push(b); } return L; }
  /** Un point du sol où se tenir pour creuser là : au-dehors du bloc, de plain-pied, près de (x, z). */
  dedans(x, z, e = 0) { return auBord(x, z) < e; }
  /** Le trait qui montre ce que la bêche va prendre. */
  montre(L) { this.cadre.met(this, L); }

  /** Un coup de bêche : ôte ces blocs peu à peu. va(k), puis fini(). a : d'où vient la bêche. */
  enleve(L, a = 0) {
    const nx = this.nx, h = this.h, fx = sin(a), fz = cos(a); let i0 = nx, i1 = 0, j0 = this.jp, j1 = 0; for (const q of L) { const c = CASES[q]; i0 = min(i0, floor((c[0] - .5 - this.x0) / C)); i1 = max(i1, ceil((c[0] + .5 - this.x0) / C)); j0 = min(j0, floor((c[1] - .5 - this.z0) / C)); j1 = max(j1, ceil((c[1] + .5 - this.z0) / C)); this.pris[q] = 1; } if (L.includes(BAS)) { j1 = this.jp - 1; i0 = min(i0, floor((F.rampe.x - .85 - this.x0) / C)); i1 = max(i1, ceil((F.rampe.x + .85 - this.x0) / C)); } i0 = max(0, i0); i1 = min(nx - 1, i1); j0 = max(0, j0); j1 = min(this.jp - 1, j1);
    const I = [], A = [], B = [], U = [], [cx, cz] = this.milieu(L), et = .35 + .2 * L.length; for (const q of L) this.L[q]++; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * nx + i, y = this.creux(i, j); if (abs(y - h[k]) < 1e-4) continue; I.push(k); A.push(h[k]); B.push(y); U.push(clamp(.5 - ((this.x0 + i * C - cx) * fx + (this.z0 + j * C - cz) * fz) / (2 * et))); } for (const q of L) this.L[q]--; this.enCours++;
    const op = { x: cx, z: cz, n: L.length, k: 0, va: k => { if (k <= op.k) return; op.k = k; for (let q = 0; q < I.length; q++) { const v = clamp(k * 1.7 - U[q] * .7); h[I[q]] = lerp(A[q], B[q], v * v * (3 - 2 * v)); } this.touche(j0, j1); }, fini: () => { if (op.fait) return op; op.fait = 1; this.enCours--; for (const q of L) { this.L[q]++; this.pris[q] = 0; } this.fosse(j0, j1, i0, i1); return op; } }; return op;
  }
  milieu(L) { let x = 0, z = 0; for (const q of L) { x += CASES[q][0] / L.length; z += CASES[q][1] / L.length; } return [x, z]; }

  // ── Hauteurs ───────────────────────────────────────────────────────────────
  /** Hauteur que la fosse doit avoir en un point de la maille : elle ne dépend que des lits ôtés. */
  creux(i, j) { const q = (j * this.nx + i) * 4, L = this.L, K = this.K, W = this.W; let y = 0; if (K[q] >= 0) { const a = W[q], c = W[q + 1], l = (L[K[q]] * (1 - a) + L[K[q + 1] >> 2] * a) * (1 - c) + (L[K[q + 2]] * (1 - a) + L[K[q + 3]] * a) * c; if (l > 0) y = -(l * F.h + noise2(i * .31, j * .31) * .014 * min(1, l)) * W[q + 2]; } const r = W[q + 3]; if (r > 0) { const d = L[BAS] * F.h; if (d) y = min(y, -d * r); } return y; }
  fosse(j0, j1, i0, i1) { for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) this.h[j * this.nx + i] = this.creux(i, j); this.touche(j0, j1); }
  /** Rayon du tas, au sol, et sa hauteur. */
  get tas() { const v = (this.V + this.bosses.reduce((s, b) => s + b.v * (1 - b.r), 0)) * BLOC * F.foison, H = cbrt(3 * v * F.pente * F.pente / PI); return { H, R: H / F.pente }; }
  /** Le tas : un cône arrondi qui grandit avec ce qu'on y verse, et une bosse là où la terre vient de tomber. */
  monceau() {
    const { H, R } = this.tas, h = this.h, nx = this.nx, j0 = this.jp; if (H < .001 && !this.bosses.length) return; const p = F.pente, a2 = (R * .24) ** 2, top = sqrt(a2) * p, S = this.bosses.filter(b => b.v * b.r > 1e-4).map(b => { const v = b.v * b.r * BLOC * F.foison, s = .30 * cbrt(v / .30) + .10; return [b.x, b.z, v / (2 * PI * s * s), 2 * s * s]; });
    for (let j = j0; j < this.nz; j++) for (let i = 0; i < nx; i++) { const x = this.x0 + i * C, z = this.z0 + j * C, dx = x - F.tas[0], dz = z - F.tas[1]; let y = 0; const r = hypot(dx, dz) * (1 + .10 * noise2(dx * .8 + 3, dz * .8)); if (r < R + .5) { const c = (H + top * .55 - p * sqrt(r * r + a2)) / .045; y = c > 9 ? c * .045 : c < -9 ? 0 : .045 * log(1 + exp(c)); y += .035 * noise2(x * 3.1, z * 3.1) * clamp(y * 6); } for (const b of S) { const e = ((x - b[0]) ** 2 + (z - b[1]) ** 2) / b[3]; if (e < 7) y += b[2] * exp(-e); } h[j * nx + i] = y < .004 ? 0 : y; }
    this.touche(j0, this.nz - 1);
  }
  /** Hauteur vraie en un point, par rapport au pré. */
  haut(x, z) { const u = (x - this.x0) / C, v = (z - this.z0) / C, nx = this.nx; if (u < 0 || v < 0 || u >= nx - 1 || v >= this.nz - 1) return 0; const i = floor(u), j = floor(v), a = u - i, b = v - j, k = j * nx + i, h = this.h; return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + nx] * (1 - a) + h[k + nx + 1] * a) * b; }
  /** Ce que sentent les pieds : le même sol, arrondi à la taille d'un soulier. */
  pied(x, z) { if (x < this.x0 || z < this.z0 || x > this.x0 + this.nx * C || z > this.z0 + this.nz * C) return 0; const r = .13; return (this.haut(x, z) + this.haut(x + r, z) + this.haut(x - r, z) + this.haut(x, z + r) + this.haut(x, z - r)) / 5; }
  /** Un bord trop haut pour une enjambée : on passe par la rampe. */
  mur(x, z) { const R = F.rampe, u = abs(x - R.x); if (z > R.z - .1 && z < R.z + R.l) { const d = this.L[BAS] * F.h * (1 - max(0, z - R.z) / R.l); if (abs(u - R.w) < .16 && d > .5) return true; if (u < R.w) return false; } const s = auBord(x, z); if (s < -.20 || s > .16 || u < R.w - .1 && z > 0) return false; const i = pres(floor((x - F.x0) / F.c), floor((z - F.z0) / F.c)); return this.L[i] > 1; }
  /** Où la vue rencontre la terre : o, l'œil ; d, le regard. */
  rayon(o, d, loin = 5) { for (let t = .3; t < loin; t += .06) { const x = o[0] + d[0] * t, z = o[2] + d[2] * t; if (o[1] + d[1] * t <= GND + this.haut(x, z) + .01) return [x, z, t]; } return null; }

  // ── Verser ─────────────────────────────────────────────────────────────────
  /** n blocs qui tombent en (x, z). va(k) en verse une part ; fini() : la bosse se fond dans le tas. */
  verse(x, z, n) { const b = { x, z, n, v: 0, r: 1 }; this.bosses.push(b); const op = { va: k => { b.v = max(b.v, n * clamp(k)); this.bouge = 1; }, fini: () => { op.va(1); b.fin = 1; return op; } }; return op; }
  /** L'endroit du tas le plus près de quelqu'un : c'est là qu'il versera. */
  flanc(x, z) { const a = atan2(x - F.tas[0], z - F.tas[1]), r = max(0, this.tas.R - .45); return [F.tas[0] + sin(a) * r, F.tas[1] + cos(a) * r, a]; }
  touche(j0 = 0, j1 = this.nz - 1) { this.s0 = min(this.s0 ?? 1e9, j0); this.s1 = max(this.s1 ?? -1, j1); }

  // ── Mottes ─────────────────────────────────────────────────────────────────
  /** Une motte lancée. pot : { x, z, r, y } : le panier où elle disparaît. */
  jette(x, y, z, vx, vy, vz, s, pot = null) { if (this.vol.length > 128) this.vol.shift(); this.vol.push({ x, y, z, vx, vy, vz, a: this.r() * 6.28, w: (this.r() - .5) * 9, s, n: 0, g: this.r(), pot, t: 0 }); }
  maj(dt) {
    // la terre versée se tasse
    for (let i = 0; i < this.bosses.length; i++) { const b = this.bosses[i]; if (!b.fin) continue; b.r = max(0, b.r - dt / 1.6); this.bouge = 1; if (!b.r) { this.V += b.n; this.bosses.splice(i--, 1); } } if (this.bouge) { this.bouge = 0; this.monceau(); }
    let vole = 0; for (let i = 0; i < this.vol.length; i++) { const v = this.vol[i]; vole = 1; if (v.n) { v.n -= dt * 2.4; v.y -= dt * .02; if (v.n <= 0) this.vol.splice(i--, 1); continue; } v.t += dt; v.vy -= 9.8 * dt; v.x += v.vx * dt; v.y += v.vy * dt; v.z += v.vz * dt; v.a += v.w * dt; const p = v.pot; if (p && v.y < p.y + .01 && hypot(v.x - p.x, v.z - p.z) < p.r) { this.vol.splice(i--, 1); continue; } const g = GND + this.haut(v.x, v.z); if (v.y < g + v.s * .3 && v.vy < 0 || v.t > 3) { v.n = 1; v.y = max(v.y, g + v.s * .2); } }
    if (this.s1 >= 0) { const nx = this.nx, h = this.h, p = this.px, f = THREE.DataUtils.toHalfFloat; for (let k = this.s0 * nx, e = (this.s1 + 1) * nx; k < e; k++) p[k] = f(h[k] + .01); this.tex.needsUpdate = true; this.s0 = 1e9; this.s1 = -1; }
    if (!vole && !this.volait) return; this.volait = vole; const q = this.pool.begin(); for (const v of this.vol) { const s = v.s * (v.n ? min(1, v.n) : 1); q.put(v.x, v.y, v.z, v.a, 1.1, s * (1 + .3 * v.g), s, s * (1.25 - .3 * v.g), v.g); } q.end();
  }
}
