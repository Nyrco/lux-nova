import * as THREE from 'three';
import { litMaterial } from '../gfx/pipeline.js';
import { T as TX } from '../gfx/materials.js';
import { clamp, lerp } from '../core/util.js';
const { PI, sin, cos, sqrt, abs, min, max, floor, hypot, atan2, random } = Math;

// Un pigeon biset, comme il en niche dans les trous d'échafaudage. Un seul maillage, deux poses (posé, en vol) que l'on mêle ;
// les ailes plient au poignet, la tête tourne par à-coups.
const GRIS = [.300, .318, .362], CLAIR = [.430, .448, .492], SOMBRE = [.092, .092, .108], COL = [.150, .176, .178], PIED = [.52, .13, .10], INCL = .62;
const mel = (a, b, k) => a.map((v, i) => lerp(v, b[i], k)), sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Corps couché, le long de z : recul, hauteur, demi-largeur, demi-hauteur. */
const CORPS = [[-.192, -.004, .034, .0035], [-.150, -.002, .030, .006], [-.108, .002, .025, .013], [-.074, .003, .036, .030], [-.035, .000, .050, .047], [.008, -.003, .0565, .0555], [.046, -.003, .0545, .0555], [.078, .003, .043, .047], [.100, .012, .030, .036], [.116, .022, .012, .016]];
const profil = z => { let i = 0; while (i < CORPS.length - 2 && CORPS[i + 1][0] < z) i++; const a = CORPS[i], b = CORPS[i + 1], k = clamp((z - a[0]) / (b[0] - a[0])); return [1, 2, 3].map(j => lerp(a[j], b[j], k)); };
/** Pose debout : le corps se redresse, les pattes touchent le sol à y = 0. */
const debout = ([x, y, z]) => { const c = cos(INCL), s = sin(INCL); return [x, .112 + y * c + z * s, z * c - y * s]; }, vol = ([x, y, z]) => [x, y + .10, z];

function forme() {
  const P = [], V = [], C = [], S = [], I = []; const pt = (p, v, c, s) => { P.push(...p); V.push(...v); C.push(...c); S.push(...s); return P.length / 3 - 1; };
  /* tube : f(i, j) → [pose debout, pose de vol, couleur, réglages] ; m rangs, n quartiers */
  const tube = (m, n, f, b0 = 0, b1 = 0) => { const o = P.length / 3; for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) pt(...f(i / m, j / n * 2 * PI)); for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) { const a = o + i * (n + 1) + j, b = a + n + 1; I.push(a, a + 1, b, a + 1, b + 1, b); } for (const [k, i] of [[b0, 0], [b1, m]]) if (k) { const q = o + i * (n + 1); for (let j = 1; j < n - 1; j++) I.push(...(i ? [q, q + j, q + j + 1] : [q, q + j + 1, q + j])); } };
  tube(22, 14, (u, a) => { const z = lerp(-.192, .116, u), [y, rx, ry] = profil(z), p = [cos(a) * rx, y + sin(a) * ry, z], h = sin(a); let c = mel(GRIS, CLAIR, .35 * (1 - h) * .5 + (z < -.06 && z > -.10 && h > 0 ? .55 : 0)); c = mel(c, COL, sm(.055, .100, z) * .9); c = mel(c, SOMBRE, sm(-.158, -.168, z) * (1 - sm(-.182, -.190, z)) * .85); return [debout(p), vol(p), c, [0, 0, 0, 0]]; }, 1, 1);
  // cou et crâne
  const E0 = [[.150, .052], [.186, .066], [.214, .074], [.236, .080], [.254, .084], [.268, .084], [.276, .082]], E1 = [[.104, .080], [.119, .106], [.133, .126], [.142, .144], [.148, .158], [.150, .170], [.150, .177]], ER = [.040, .0325, .0245, .0205, .0195, .0130, .0008];
  const ep = (E, u) => { const q = u * 6, i = min(5, floor(q)), k = q - i; return [lerp(E[i][0], E[i + 1][0], k), lerp(E[i][1], E[i + 1][1], k)]; }, rr = u => { const q = u * 6, i = min(5, floor(q)), k = q - i; return lerp(ER[i], ER[i + 1], k); };
  tube(14, 12, (u, a) => { const e = 1e-2, k = rr(u), F = E => { const [y, z] = ep(E, u), A = ep(E, max(0, u - e)), B = ep(E, min(1, u + e)), dy = B[0] - A[0], dz = B[1] - A[1], l = hypot(dy, dz) || 1, ny = -dz / l, nz = dy / l; return [cos(a) * k, y + ny * sin(a) * k * 1.06, z + nz * sin(a) * k * 1.06]; }; const c = mel(COL, GRIS, sm(.34, .52, u)); return [F(E0), F(E1), mel(c, SOMBRE, .12), [0, u < .45 ? 1 - u * 2.2 : 0, sm(.05, .42, u), 0]]; }, 1, 0);
  const H0 = [0, .258, .086], H1 = [0, .148, .160], boule = (r, dx, dy, dz, c, n = 8, k = [1, 1, 1]) => tube(6, n, (u, a) => { const t = u * PI, q = [sin(t) * cos(a) * r * k[0] + dx, cos(t) * r * k[1] + dy, sin(t) * sin(a) * r * k[2] + dz]; return [q.map((v, i) => v + H0[i]), q.map((v, i) => v + H1[i]), c, [0, 0, 1, 0]]; });
  boule(.0212, 0, 0, 0, mel(GRIS, SOMBRE, .15), 12, [.95, .98, 1.14]); boule(.0050, 0, .0045, .0235, [.78, .76, .72], 6); for (const s of [-1, 1]) { boule(.0053, s * .0172, .0032, .0092, [.62, .21, .035], 7, [.55, 1, 1]); boule(.0030, s * .0193, .0032, .0098, [.006, .006, .007], 6, [.55, 1, 1]); }
  tube(4, 6, (u, a) => { const r = lerp(.0052, .0009, u), q = [cos(a) * r, sin(a) * r * .9 - .0015 - .0060 * u * u, .019 + .026 * u]; return [q.map((v, i) => v + H0[i]), q.map((v, i) => v + H1[i]), mel(SOMBRE, [.30, .28, .27], u * .4), [0, 0, 1, 0]]; });
  // pattes : repliées sous le ventre en vol
  for (const s of [-1, 1]) { const os = (a, b, r0, r1) => tube(2, 5, (u, t) => { const r = lerp(r0, r1, u), q = [0, 1, 2].map(i => lerp(a[i], b[i], u)), h = abs(b[1] - a[1]) > .02; const p = [q[0] + cos(t) * r, q[1] + (h ? 0 : sin(t) * r), q[2] + (h ? sin(t) * r : 0)]; return [p, [p[0] * .8, .058 + p[1] * .10, -.03 - p[1] * .5 + p[2] * .3], PIED, [0, 0, 0, 0]]; }); os([s * .022, .078, -.004], [s * .024, .006, .004], .0062, .0036); for (const d of [-.55, 0, .55]) os([s * .024, .0035, .004], [s * .024 + sin(d) * .030, .0025, .004 + cos(d) * .030], .0034, .0018); os([s * .024, .0035, .004], [s * .024, .0025, -.014], .0032, .0016); }
  // ailes : s le long du bras, c du bord d'attaque au bord de fuite
  for (const sd of [-1, 1]) { const o = P.length / 3, m = 14, n = 7; for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) {
    const s = i / m, c = j / n, le = .052 + .030 * sin(min(1, s / .42) * PI) * (s < .42 ? 1 : 0) - .118 * max(0, (s - .42) / .58) ** 1.55, co = (.128 + .012 * sin(s * 5)) * (s < .42 ? 1 : sqrt(max(.0, 1 - ((s - .42) / .60) ** 2.2))), doigt = s > .5 ? .006 * sin(c * 20 + s * 30) * c : 0;
    const v = [sd * (.036 + s * .292), .120 + .010 * sin(c * PI) * (1 - s * .7), le - c * co + doigt]; const z = .062 - s * .212 - c * .022 * (1 - s), [y0, rx, ry] = profil(max(-.10, z)), h = lerp(.80, -.62, c ** .9 * (1 - .75 * s)), hy = lerp(h, .55, sm(.45, 1, s)), x = rx * sqrt(max(.02, 1 - min(.98, abs(hy)) ** 2)) + .0055 + .004 * (1 - s) - .012 * sm(.62, 1, s), p = debout([sd * max(.006, x), y0 + hy * ry + .002, z]);
    const bar = q => sm(q - .055, q - .03, c) * (1 - sm(q + .03, q + .055, c)) * (1 - sm(.40, .52, s)); let k = mel(CLAIR, GRIS, .30 * c); k = mel(k, SOMBRE, max(bar(.60), bar(.86))); k = mel(k, mel(SOMBRE, GRIS, .30), sm(.44, .60, s) * (.55 + .45 * c)); pt(p, v, k, [s, 0, 0, sd]); }
    for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) { const a = o + i * (n + 1) + j, b = a + n + 1; I.push(...(sd > 0 ? [a, a + 1, b, a + 1, b + 1, b] : [a, b, a + 1, a + 1, b, b + 1])); } }
  const N = L => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(L, 3)); g.setIndex(I); g.computeVertexNormals(); return g.attributes.normal; }, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', N(P)); g.setAttribute('aV', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('aM', N(V)); g.setAttribute('aC', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 4)); g.setIndex(I); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .12, 0), .5); return g;
}
let GEO = null;
const VERT = /* glsl */`in vec3 position,normal,aV,aM,aC;in vec4 aS;uniform float uVol,uT;uniform vec2 uF;out vec3 vP,vN,vC,vL;out vec2 vS;
void main(){vec3 q=aV,n=aM,p=position,m=normal;
 if(aS.w!=0.){float L=abs(q.x)-.036,W=.118,a=uF.x,b=uF.x+uF.y,k=smoothstep(W-.03,W+.03,L),t=mix(a,b,k);vec2 e=min(L,W)*vec2(cos(a),sin(a))+max(L-W,0.)*vec2(cos(b),sin(b));q=vec3(aS.w*(.036+e.x),q.y+e.y,q.z-.02*abs(uF.y)*k);n=vec3(n.x*cos(t)-aS.w*n.y*sin(t),n.y*cos(t)+aS.w*n.x*sin(t),n.z);}
 if(aS.z>0.){float a=uT*aS.z,c=cos(a),s=sin(a);p.z-=.074;p.xz=vec2(c*p.x+s*p.z,-s*p.x+c*p.z);p.z+=.074;m.xz=vec2(c*m.x+s*m.z,-s*m.x+c*m.z);}
 vec3 w=mix(p,q,uVol);vL=position;vC=aC;vS=vec2(aS.y,abs(aS.w));vN=mat3(modelMatrix)*normalize(mix(m,n,uVol));vec4 P=modelMatrix*vec4(w,1.);vP=P.xyz;gl_Position=projectionMatrix*viewMatrix*P;}`;
const FRAG = /* glsl */`in vec3 vP,vN,vC,vL;in vec2 vS;uniform sampler2D tNoise;void main(){vec3 V=normalize(cameraPosition-vP),N=normalize(vN);if(dot(N,V)<0.)N=-N;vec4 n=texture(tNoise,vL.zy*7.),f=texture(tNoise,vL.zx*vec2(23.,41.));vec3 a=vC*(.84+.26*n.x+.16*(f.y-.5));float F=pow(1.-max(0.,dot(N,V)),2.);a=mix(a,mix(vec3(.10,.19,.15),vec3(.23,.13,.22),smoothstep(.12,.62,F+.5*(n.y-.5)+.25*sin(vL.y*90.))),vS.x*.62);Surf s;s.P=vP;s.N=normalize(N+(f.xyz-.5)*.18);s.Ng=N;s.V=V;s.alb=a;s.rough=.62-.18*vS.x;s.f0=.045;s.metal=0.;s.ao=1.;s.trans=.10*vS.y;s.emis=vec3(0.);vec4 c=shade(s);c.rgb=applyFog(c.rgb,vP);oCol=c;}`;

const e0 = new THREE.Euler(), q0 = new THREE.Quaternion(), v0 = new THREE.Vector3(), v1 = new THREE.Vector3();
export class Pigeon {
  /** p : où il est posé (sous ses pattes) ; a : vers où il regarde. */
  constructor(Q, p, a) {
    this.Q = Q; this.p = [...p]; this.a = a; this.k = 1.12; this.vol = 0; this.v = 0; this.ph = 0; this.tl = 0; this.tv = 0; this.n = .6; this.tg = 0; this.rl = 0; this.u = { uVol: { value: 0 }, uT: { value: 0 }, uF: { value: new THREE.Vector2() } };
    const o = this.m = new THREE.Mesh(GEO ||= forme(), litMaterial({ name: 'pigeon', side: THREE.DoubleSide, uniforms: { tNoise: TX.noise, ...this.u }, vert: VERT, frag: FRAG })); o.matrixAutoUpdate = false; o.matrixWorldAutoUpdate = false; o.ws = new THREE.Sphere(new THREE.Vector3(), .8); Q.M.P.add(o, { shadow: [0] }); Q.choses.push(this); this.stop = Q.chaque(dt => this.maj(dt)); this.maj(0);
  }
  pt() { return [this.p[0], this.p[1] + .20 * this.k, this.p[2]]; }
  /** Tourne la tête (radians). */
  regarde(v) { this.tv = v; this.n = 1.2; return this; }
  maj(dt) {
    if (this.mort) return; this.v = clamp(this.v + (this.vol ? dt * 9 : -dt * 5)); if ((this.n -= dt) < 0 && !this.vol) { this.n = .45 + random() * 1.5; this.tv = (random() - .5) * 2.3; } this.tl += clamp((this.vol ? 0 : this.tv) - this.tl, -dt * 11, dt * 11); if (this.vol) this.ph += dt * 52;
    this.u.uVol.value = this.v * this.v * (3 - 2 * this.v); this.u.uT.value = this.tl; this.u.uF.value.set(.18 + .92 * sin(this.ph), -.10 - .95 * max(0, cos(this.ph))); const w = this.v; e0.set(-this.tg * w, this.a, -this.rl * w, 'YXZ'); this.m.matrixWorld.compose(v0.set(this.p[0], this.p[1] - (.02 * sin(this.ph) + .03) * w, this.p[2]), q0.setFromEuler(e0), v1.set(this.k, this.k, this.k)); this.m.ws.center.set(...this.p);
  }
  montre(b) { this.m.visible = b; return this; }
  /** S'envole le long d'une ligne de points, en s secondes. */
  async envole(L, s = 1.7) {
    this.vol = 1; this.Q.J.son('ailes'); const P = [[...this.p], ...L], n = P.length - 1; let t0 = 0;
    await this.Q.anime(s, u => { const q = u * n, i = min(n - 1, floor(q)), f = q - i, A = P[max(0, i - 1)], B = P[i], C = P[i + 1], D = P[min(n, i + 2)], h = j => .5 * (2 * B[j] + (C[j] - A[j]) * f + (2 * A[j] - 5 * B[j] + 4 * C[j] - D[j]) * f * f + (3 * B[j] - A[j] - 3 * C[j] + D[j]) * f * f * f), N = [0, 1, 2].map(h), dx = N[0] - this.p[0], dy = N[1] - this.p[1], dz = N[2] - this.p[2], l = hypot(dx, dz), dt = max(1e-3, (u - t0) * s); t0 = u; if (l > .002) { const a = atan2(dx, dz), e = ((a - this.a + PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI; this.a += e * min(1, dt * 12); this.rl = lerp(this.rl, clamp(-e / dt * .10, -.9, .9), .15); this.tg = lerp(this.tg, clamp(atan2(dy, l), -.8, .8) * .7, .2); } this.p = N; }, false);
    this.montre(false); this.vol = 0; return this;
  }
  /** Le voilà posé quelque part. */
  revient(p, a) { this.p = [...p]; if (a != null) this.a = a; this.vol = 0; this.montre(true); return this; }
  ote() { this.Q.M.P.remove(this.m); this.stop(); this.mort = true; }
}
