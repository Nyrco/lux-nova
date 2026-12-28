import * as THREE from 'three';
import { litMaterial } from '../gfx/pipeline.js';
import { T as TX } from '../gfx/materials.js';
import { Mason, frame, MAT } from '../arch/builder.js';
import { roseBars } from '../arch/cathedral.js';
import { beam } from '../arch/roof.js';
import { WM, pole } from '../world/works.js';
import { freeStone } from '../world/pool.js';
import { GND } from '../world/terrain.js';
import { Corde, TENUES } from './objets.js';
import { clamp, lerp } from '../core/util.js';
const { PI, sin, cos, abs, min, max, hypot, atan2, sqrt, round } = Math;

// Le trou de la façade : la dalle de plâtre où on le dessine en vraie grandeur, le cercle de tonneau qui l'explique,
// la roue de pierre qu'on monte d'abord par terre, et le plateau qui emporte un banc jusqu'en haut.
const forge = (seed, f) => { const b = new Mason(seed); b.f = frame(0, 0, 0); f(b); const g = b.finish(); return g.done || g.geo; };

/** Rayons des trois trous tracés, et arc de la voûte : naissance sous le centre, écart des compas, rayon, demi-largeur. */
export const TROUS = [2.6, 3.85, 5.45], ARC = { u: -2.6, e: 3.9, R: 8.8, b: 4.9 }, EP = .045;

/** Dalle de plâtre. (cx, cz) : centre de la rose ; le haut du dessin regarde la façade (+x). */
export class Aire {
  constructor(M, cx, cz) {
    const L = 6.75, W = 6.35, N = 88, P = [0, EP, 0], Q = [0, 1, 0], I = []; let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; let j = 0;
    for (let i = 0; i < N; i++) { const a = i / N * 2 * PI, c = cos(a), q = sin(a), k = 1 / ((abs(c) ** 14 + abs(q) ** 14) ** (1 / 14)); j = j * .55 + (r() - .5) * .10; const x = c * k * (L + j), z = q * k * (W + j); P.push(x, EP, z, x, EP, z, x * 1.004, -.04, z * 1.004); Q.push(0, 1, 0, c, .35, q, c, .35, q); const n = (i + 1) % N, A = 1 + i * 3, B = 1 + n * 3; I.push(0, B, A, A + 1, B + 1, A + 2, A + 2, B + 1, B + 2); }
    const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Q, 3)); g.setIndex(I); this.cx = cx; this.cz = cz; this.L = L; this.W = W;
    this.u = { uC: { value: new THREE.Vector2(cx, cz) }, uK: { value: new THREE.Vector4(0, 0, 0, 0) }, uF: { value: new THREE.Vector3(1, 1, 1) }, uN: { value: 0 }, uG: { value: new THREE.Vector3(0, 0, 0) } };
    const mat = litMaterial({ name: 'platre', uniforms: { tNoise: TX.noise, ...this.u }, vert: 'in vec3 position,normal;uniform vec2 uC;out vec3 vP,vN;void main(){vP=position+vec3(uC.x,' + GND.toFixed(3) + ',uC.y);vN=normal;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}', frag: /* glsl */`in vec3 vP,vN;uniform sampler2D tNoise;uniform vec2 uC;uniform vec4 uK;uniform vec3 uF,uG;uniform float uN;
float trait(float d,float w){float a=fwidth(d);float v=max(w,a*.62);return (1.-smoothstep(v-a*.55,v+a*.55,abs(d)))*min(1.,w/(a*.62)+.35);}
/** Pattes de chat : quatre doigts et un coussinet, à la file, le long d'une ligne. */
float patte(vec2 q){vec2 A=vec2(-6.75,2.35),D=normalize(vec2(.66,.75)),e=q-A;float t=dot(e,D),l=dot(e,vec2(-D.y,D.x));if(t<0.||t>5.4)return 0.;l+=.10*sin(t*1.4);float k=floor(t/.17),s=mod(k,2.)*2.-1.;vec2 p=vec2(t-(k+.5)*.17,l-s*.045);p.x+=.02*sin(k*7.);float d=length(p*vec2(1.,.82))-.0155;for(int i=0;i<4;i++){float a=(float(i)-1.5)*.42;d=min(d,length(p-vec2(cos(a),sin(a))*.0285)-.0072);}return 1.-smoothstep(-.002,.003,d);}
void main(){vec2 q=vP.xz-uC;vec3 V=normalize(cameraPosition-vP),Ng=normalize(vN);vec4 n=texture(tNoise,vP.xz*.23),m=texture(tNoise,vP.xz*1.9+.3),f=texture(tNoise,vP.xz*8.7);
 float e=max(abs(q.x)/${L.toFixed(2)},abs(q.y)/${W.toFixed(2)});vec3 al=vec3(.80,.775,.705)*(.88+.16*n.x+.10*(m.y-.5)+.05*(f.x-.5));
 // passes de truelle : de grands arcs à peine visibles
 vec2 g=fract(q*.55+n.zw*.35)-.5;float tw=sin(length(g+vec2(.7,.2))*58.+n.x*9.);al*=1.+.018*tw;
 // terre ramenée par les pieds, au bord
 al=mix(al,vec3(.40,.31,.20)*(.8+.4*m.x),smoothstep(.84,1.02,e+(n.y-.5)*.22+(m.x-.5)*.10)*.75);
 float grain=.50+.50*smoothstep(.30,.62,m.z*.55+f.y*.45),r=length(q),an=atan(q.y,-q.x)/(2.*PI)+.5;
 // axes, à la pointe
 float ax=max(trait(q.y,.006)*step(abs(q.x),6.),trait(q.x-(${ARC.u.toFixed(2)}),.006)*step(abs(q.y),5.6));al=mix(al,vec3(.38,.36,.33),ax*.55*uK.x);
 // l'arc de la voûte, au charbon
 float sg=q.y<0.?-1.:1.,da=q.x>${ARC.u.toFixed(2)}?length(q-vec2(${ARC.u.toFixed(2)},-sg*${ARC.e.toFixed(2)}))-${ARC.R.toFixed(2)}:abs(q.y)-${ARC.b.toFixed(2)};float ka=trait(da,.040)*step(-6.05,q.x)*step(q.x,-6.2+uK.x*12.);al=mix(al,vec3(.060,.056,.052),ka*grain*.95);
 // les trois trous, à la sanguine
 vec3 R=vec3(${TROUS.map(v => v.toFixed(2)).join(',')});for(int i=0;i<3;i++){float k=trait(r-R[i],.036)*step(an,uK[i+1]);if(i==2&&uG.z>0.)k*=smoothstep(uG.z-.16,uG.z+.14,length(q-uG.xy)+(m.x-.5)*.22);al=mix(al,vec3(.40,.085,.040),k*(.35+.65*grain)*uF[i]);}
 al=mix(al,vec3(.20,.17,.14),1.-smoothstep(.014,.022,r));
 float pc=patte(q);al*=1.-.42*pc;
 vec3 N=normalize(Ng+vec3(m.x-.5,0.,m.z-.5)*.10+vec3(f.x-.5,0.,f.z-.5)*.06);
 float ne=uSeason.x*smoothstep(.60,.90,e+(n.x-.5)*.5+(m.x-.5)*.12-uN)*step(.5,Ng.y);al=mix(al,vec3(.86,.89,.94),ne);al*=1.-.30*uSeason.y;
 Surf s;s.P=vP;s.N=N;s.Ng=Ng;s.V=V;s.alb=al;s.rough=mix(.82,.42,uSeason.y);s.f0=.035;s.metal=0.;s.ao=1.-.35*pc;s.trans=0.;s.emis=vec3(0.);vec4 c=shade(s);c.rgb=applyFog(c.rgb,vP);oCol=c;}` });
    const o = this.m = new THREE.Mesh(g, mat); o.matrixAutoUpdate = false; o.matrixWorldAutoUpdate = false; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 10); o.ws = new THREE.Sphere(new THREE.Vector3(cx, GND, cz), 9.6); M.P.add(o, {}); this.M = M;
  }
  /** Traits montrés, de 0 à 1 : l'arc, puis les trois trous. */
  montre(a, p = 0, m = 0, g = 0) { this.u.uK.value.set(a, p, m, g); return this; }
  /** Force de chaque trou : 1 net, .2 gratté. */
  force(p, m, g) { this.u.uF.value.set(p, m, g); return this; }
  /** Frotte le grand trait autour d'un point (u, v : depuis le centre), sur un rayon r. */
  gratte(u, v, r) { this.u.uG.value.set(u, v, r); return this; }
  ote() { this.M.P.remove(this.m); this.g.dispose(); this.mort = true; }
}

/** Cercle de tonneau posé à plat : une branche fendue, liée d'osier. serre : 0..1 ; ouvre : 0..1, une fois coupé. an : cap du joueur. */
export class Cerceau {
  constructor(Q, x, y, z, an, r = .33) { this.x = x; this.y = y; this.z = z; this.an = an; this.r = r; this.c = Q.suit(new Corde(Q.M, .0165, 48, 'rondin')); this.l = Q.suit(new Corde(Q.M, .023, 4, 'chapeau')); this.forme(0, 0); }
  /** u : vers la droite du joueur, v : vers le fond. */
  pt(u, v, h = 0) { const c = cos(this.an), s = sin(this.an); return [this.x - c * u + s * v, this.y + h, this.z + s * u + c * v]; }
  forme(serre = 0, ouvre = 0) {
    const r = this.r, k = 1 - .60 * ouvre, T = 2 * PI * k, R = r / k, L = [], f = t => { const a = -PI / 2 + PI + (t - .5) * T; return [cos(a) * R * (1 - .11 * serre), (r - R + sin(a) * R) * (1 + .085 * serre), .0165 + .010 * sin(a * 2 + 1) * ouvre]; }; for (let i = 0; i <= 48; i++) L.push(this.pt(...f(i / 48))); this.c.file(L); this.l.file([.845, .853, .861, .869].map(t => this.pt(...f(t)))); this.larg = R * (1 - .11 * serre); return this;
  }
  montre(b) { this.c.montre(b); this.l.montre(b); return this; }
}

/** La roue de pierre, couchée. R : rayon du trou. Rend la roue, le claveau qui manque, et leurs mesures. */
const RONDES = new Map();
export function roue(R) {
  let G = RONDES.get(R); if (G) return G; const n = round(2 * PI * (R + .18) / .43), w = 2 * PI / n, r0 = R - .01, r1 = R + .35, h = .13, g = .006;
  const cl = (b, a0, a1, o = [0, 0], rot = 0) => { const p = (a, r) => { const x = cos(a) * r - o[0], y = sin(a) * r - o[1]; return rot ? [cos(rot) * x + sin(rot) * y, -sin(rot) * x + cos(rot) * y] : [x, y]; }; const A = p(a0, r0), B = p(a1, r0), C = p(a1, r1), D = p(a0, r1), am = (a0 + a1) / 2 - rot, nr = [cos(am), sin(am)], nt = [-sin(am), cos(am)]; b.quad(...A, h, ...D, h, ...C, h, ...B, h, 0, 0, 1, 0); b.quad(...B, -h, ...C, -h, ...D, -h, ...A, -h, 0, 0, -1, 0); b.quad(...A, -h, ...A, h, ...B, h, ...B, -h, -nr[0], -nr[1], 0, 0); b.quad(...D, h, ...D, -h, ...C, -h, ...C, h, nr[0], nr[1], 0, 0); b.quad(...A, h, ...A, -h, ...D, -h, ...D, h, -nt[0], -nt[1], 0, 0); b.quad(...B, -h, ...B, h, ...C, h, ...C, -h, nt[0], nt[1], 0, 0); };
  const m0 = -PI / 2, geo = forge(9100 + n, b => { roseBars(b, { y: 0, r: R }, .2, 12, 0, .5); for (let i = 1; i < n; i++) { b.stone(.5, MAT.ASHLAR); cl(b, m0 + (i - .5) * w + g / R, m0 + (i + .5) * w - g / R); } });
  // le claveau qui ferme : son milieu à l'origine, le dehors de la roue vers +z, le dessus vers +y
  const cle = forge(9101, b => { b.stone(.5, MAT.ASHLAR); const Z = sin(w / 2 - g / R), a = r0 * Z, c = r1 * Z, z = (r1 - r0) / 2; b.quad(-a, h, -z, -c, h, z, c, h, z, a, h, -z, 0, 1, 0, 0); b.quad(a, -h, -z, c, -h, z, -c, -h, z, -a, -h, -z, 0, -1, 0, 0); b.quad(-a, -h, -z, -a, h, -z, a, h, -z, a, -h, -z, 0, 0, -1, 0); b.quad(-c, h, z, -c, -h, z, c, -h, z, c, h, z, 0, 0, 1, 0); b.quad(-a, h, -z, -a, -h, -z, -c, -h, z, -c, h, z, -1, 0, 0, 0); b.quad(a, -h, -z, a, h, -z, c, h, z, c, -h, z, 1, 0, 0, 0); });
  G = { geo, cle, R, rm: (r0 + r1) / 2, h, n, bord: r1 }; RONDES.set(R, G); return G;
}
const COUCHE = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)));
/** Ce que la roue couchée ajoute sous le pied : on marche sur les pierres, et entre elles sur le plâtre. */
const marches = (cx, cz, R, k = 12, H = .235) => { const r1 = R * .23, r2 = R * .60, ro = (r2 + R) / 2 + .02 * R, rr = min(R * sin(PI / k) * .74, (R - r2) * .5), pas = 2 * PI / k; return (x, z) => { const dx = x - cx, dz = z - cz, r = hypot(dx, dz); if (r > R + .36 || r < r1 - .11) return 0; if (r > R - .02 || abs(r - r1) < .11 || abs(r - r2) < .08) return H; const a = atan2(dx, dz); if (r < r2) { const e = a / pas - .5; return abs(e - round(e)) * pas * r < .13 ? H : 0; } const i = round(a / pas) * pas, q = hypot(dz - cos(i) * ro, dx - sin(i) * ro); return abs(q - rr) < .08 ? H : 0; }; };
/** Pose la roue sur la dalle, le trou du claveau vers le parvis. Rend { roue, cle, place, bord }. */
export function rouePosee(Q, A, R, manque = true) { const G = roue(R), y = GND + EP + G.h + .004, o = Q.chose(G.geo, freeStone()).oriente(A.cx, y, A.cz, COUCHE), c = Q.chose(G.cle, freeStone()); o.type = 'rouePierre'; o.m.ws.radius = R + 1; c.tenue = { ...TENUES.bloc, p: [0, -.60, .64], r: [.20, 0, 0] }; Q.Ma.relief = marches(A.cx, A.cz, R); const place = [A.cx - G.rm, y, A.cz]; if (!manque) c.pose(...place, -PI / 2); return { o, cle: c, place, R, rm: G.rm, bord: G.bord }; }
/** Banc rond : les claveaux du trop grand trou, sur deux rangs. L'arc s'ouvre devant (+z), l'origine est au milieu, au sol. */
let BR = null; export const bancRond = Q => { BR ||= forge(9150, b => { const R = TROUS[2] + .17, n = 84, w = 2 * PI / n, h = .13, zi = .18; const rang = (k, y, d) => { for (let i = -k; i <= k; i++) { const t = (i + d) * w, X = R * sin(t), Z = R - R * cos(t); b.f = frame(X, Z, PI - t, y); b.stone(.5, MAT.ASHLAR); const Zs = sin(w / 2 - .004), a = (R - zi) * Zs, c = (R + zi) * Zs; b.quad(-a, h, -zi, -c, h, zi, c, h, zi, a, h, -zi, 0, 1, 0, 0); b.quad(-a, -h, -zi, -a, h, -zi, a, h, -zi, a, -h, -zi, 0, 0, -1, 0); b.quad(-c, h, zi, -c, -h, zi, c, -h, zi, c, h, zi, 0, 0, 1, 0); b.quad(-a, h, -zi, -a, -h, -zi, -c, -h, zi, -c, h, zi, -1, 0, 0, 0); b.quad(a, -h, -zi, a, h, -zi, c, h, zi, c, -h, zi, 1, 0, 0, 0); } }; rang(5, .045, .5); rang(5, .305, 0); b.f = frame(0, 0, 0); }); const o = Q.chose(BR, freeStone()); o.type = 'bancRond'; o.murs = true; return o; };
/** Un claveau de la grande roue, seul. */
export const claveau = (Q, R = TROUS[2]) => Q.chose(roue(R).cle, freeStone());
/** Chiffon mouillé, roulé en boule sous la main. */
let CH = null; export const chiffon = Q => Q.chose(CH ||= forge(9160, b => { b.stone(1, WM.CLOTH); for (const [x, z, r, h] of [[0, 0, .085, .034], [.055, .03, .055, .026], [-.05, .035, .06, .024], [.01, -.055, .055, .022]]) b.lathe(x, z, [[[r, 0, .6, .4], [r * .92, h * .55, .8, .6], [r * .55, h * .95, .3, 1], [.001, h, 0, 1]]], { n: 9, g: 0 }); }));
void clamp; void lerp; void sqrt; void beam; void pole;
