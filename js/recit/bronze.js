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
const { PI, sin, cos, abs, min, max, hypot, atan2, round, floor, exp, sqrt } = Math;
const TAU = PI * 2;

// Le chantier du fondeur : une cloche de terre, puis de suif, puis de bronze, la même forme trois
// fois ;
// la fosse, le four, le bronze qui court, et la cage de bois qui portera le tout sans toucher la
// tour.
const forge = (seed, action) => {
  const macon = new Mason(seed);
  macon.f = frame(0, 0, 0);
  action(macon);
  const g = macon.finish();
  return g.done || g.geo;
};

const st = (liste) =>
  liste.map(([r, y], i) => {
    const a = liste[max(0, i - 1)];
    const c = liste[min(liste.length - 1, i + 1)];
    const nx = c[1] - a[1];
    const ny = a[0] - c[0];
    const distance = hypot(nx, ny) || 1;
    return [r, y, nx / distance, ny / distance];
  });

// ── La forme ─────────────────────────────────────────────────────────────────
/** Profil d'une cloche haute, comme on les faisait alors. Rayon de la bouche = 1. */
const DEHORS = [
  [1, 0], [1, 0.035], [0.985, 0.1], [0.93, 0.2], [0.872, 0.32], [0.805, 0.5], [0.752, 0.75],
  [0.722, 1.0], [0.7, 1.25], [0.682, 1.42], [0.655, 1.56], [0.607, 1.67], [0.525, 1.76],
  [0.41, 1.815], [0.27, 1.845], [0.001, 1.855],
];
const DEDANS = [
  [0.93, 0], [0.85, 0.06], [0.805, 0.18], [0.768, 0.33], [0.722, 0.55], [0.68, 0.9], [0.65, 1.25],
  [0.625, 1.45], [0.575, 1.58], [0.47, 1.69], [0.3, 1.75], [0.001, 1.765],
];
/** Haut du cerveau, haut des anses, axe des tourillons. */
export const HAUT = 1.855;
export const ANSES = 2.22;
export const AXE = 2.12;
/** Courbe lisse qui passe par les points, à pas égaux. */
const lisse = (liste, nombre) => {
  const liste2 = [];
  const q = (i) => liste[clamp(i, 0, liste.length - 1)];
  for (let i = 0; i < liste.length - 1; i++) {
    for (let k = 0; k < 12; k++) {
      const t = k / 12;
      const a = q(i - 1);
      const b = q(i);
      const c = q(i + 1);
      const d = q(i + 2);
      liste2.push(
        [0, 1].map(
          (j) =>
            0.5 *
            (2 * b[j] +
              (c[j] - a[j]) * t +
              (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t +
              (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t),
        ),
      );
    }
  }

  liste2.push(q(liste.length - 1));
  const S = [0];
  for (let i = 1; i < liste2.length; i++) {
    S.push(S[i - 1] + hypot(liste2[i][0] - liste2[i - 1][0], liste2[i][1] - liste2[i - 1][1]));
  }

  const liste3 = [];
  let k = 0;
  for (let i = 0; i < nombre; i++) {
    const s = (S[S.length - 1] * i) / (nombre - 1);
    while (k < liste2.length - 2 && S[k + 1] < s) {
      k++;
    }

    const t = clamp((s - S[k]) / (S[k + 1] - S[k] || 1));
    liste3.push([
      max(0.001, lerp(liste2[k][0], liste2[k + 1][0], t)), lerp(liste2[k][1], liste2[k + 1][1], t),
    ]);
  }

  return liste3;
};

/** Rayon du dehors à une hauteur donnée (rayon de bouche 1). */
export const rayonA = (y) => {
  for (let i = 1; i < DEHORS.length; i++) {
    if (y <= DEHORS[i][1]) {
      const a = DEHORS[i - 1];
      const b = DEHORS[i];
      return lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1] || 1));
    }
  }

  return 0.001;
};

/**
 * Coque de cloche, entière ou en éclat. u0..u1 : part du tour ; v0..v1 : part de la hauteur ;
 * nombre : pans.
 */
function coque({
  n: nombre = 64,
  m = 30,
  q = 16,
  u0 = 0,
  u1 = 1,
  v0 = 0,
  v1 = 1,
  anses = true,
  dent = 0,
} = {}) {
  const liste = [];
  const liste2 = [];
  const liste3 = [];
  const liste4 = [];
  let compte = 0;
  const v = (x, y, z, a, b, c, u, h, k) => {
    liste.push(x, y, z);
    liste2.push(a, b, c);
    liste3.push(u, h, k);
    return compte++;
  };

  const plein = u0 === 0 && u1 === 1;
  const part = (L, c) => {
    const o = lisse(L, 80);
    const i0 = round(v0 * 79);
    const i1 = round(v1 * 79);
    const morceau = o.slice(i0, i1 + 1);
    const r = [];
    for (let i = 0; i < c; i++) {
      const t = (i / (c - 1)) * (morceau.length - 1);
      const a = floor(t);
      const b = min(morceau.length - 1, a + 1);
      r.push([
        lerp(morceau[a][0], morceau[b][0], t - a), lerp(morceau[a][1], morceau[b][1], t - a),
      ]);
    }

    return r;
  };

  const A = part(DEHORS, m);
  const B = part(DEDANS, q);
  const nap = (L, s, k) => {
    const id = [];
    for (let i = 0; i <= nombre; i++) {
      const row = [];
      for (let j = 0; j < L.length; j++) {
        const a = L[max(0, j - 1)];
        const c = L[min(L.length - 1, j + 1)];
        const tr = c[0] - a[0];
        const ty = c[1] - a[1];
        const distance = hypot(tr, ty) || 1;
        const d = dent
          ? (dent *
              (sin(j * 2.1 + i * 9) * 0.5 + sin(j * 5.3) * 0.5) *
              (i === 0 || i === nombre ? 1 : 0)) /
            L.length
          : 0;
        const u = lerp(u0, u1, i / nombre) + d;
        const x = cos(u * TAU);
        const z = sin(u * TAU);
        row.push(
          v(
            x * L[j][0],
            L[j][1],
            z * L[j][0],
            ((x * ty) / distance) * s,
            (-tr / distance) * s,
            ((z * ty) / distance) * s,
            u,
            L[j][1],
            k,
          ),
        );
      }

      id.push(row);
    }

    for (let i = 0; i < nombre; i++) {
      for (let j = 0; j < L.length - 1; j++) {
        const a = id[i][j];
        const b = id[i + 1][j];
        const c = id[i + 1][j + 1];
        const d = id[i][j + 1];
        if (s > 0) {
          liste4.push(a, d, b, b, d, c);
        } else {
          liste4.push(a, b, d, b, c, d);
        }
      }
    }

    return id;
  };

  const a = nap(A, 1, 0);
  const b = nap(B, -1, 1);
  const bord = (p, r, nx, ny, nz) => {
    /* tranche entre dehors et dedans */ const V = (i, x, y, z) =>
      v(
        liste[i * 3],
        liste[i * 3 + 1],
        liste[i * 3 + 2],
        x,
        y,
        z,
        liste3[i * 3],
        liste3[i * 3 + 1],
        3,
      );
    for (let i = 0; i < p.length - 1; i++) {
      const n0 = nx ? [nx, ny, nz] : null;
      const w = n0 || [0, -1, 0];
      const o = [V(p[i], ...w), V(p[i + 1], ...w), V(r[i + 1], ...w), V(r[i], ...w)];
      liste4.push(o[0], o[1], o[2], o[0], o[2], o[3], o[0], o[2], o[1], o[0], o[3], o[2]);
    }
  };

  bord(
    a.map((r) => r[0]),
    b.map((r) => r[0]),
  );
  if (!plein) {
    const re = (L, c) =>
      Array.from({ length: c }, (_, i) => L[round((i / (c - 1)) * (L.length - 1))]);
    const k = 10;
    bord(re(a[0], k), re(b[0], k), sin(u0 * TAU), 0, -cos(u0 * TAU));
    bord(re(a[nombre], k), re(b[nombre], k), -sin(u1 * TAU), 0, cos(u1 * TAU));
    bord(
      a.map((r) => r[r.length - 1]),
      b.map((r) => r[r.length - 1]),
      0,
      1,
      0,
    );
  }

  if (plein && anses) {
    for (let g = 0; g < 3; g++) {
      // la couronne : trois arceaux qui se croisent
      const an = (g / 3) * PI;
      const cosinus = cos(an);
      const cz = sin(an);
      const K = nombre > 40 ? 14 : 8;
      const S = nombre > 40 ? 9 : 6;
      const id = [];
      for (let i = 0; i <= K; i++) {
        const t = (i / K) * PI;
        const r = 0.3 * cos(t);
        const y = 1.8 + 0.36 * sin(t) ** 0.8;
        const dx = -0.3 * sin(t);
        const dy = 0.36 * cos(t);
        const distance = hypot(dx, dy) || 1;
        const ny = -dx / distance;
        const nr = dy / distance;
        const row = [];
        const e = 0.058 + 0.012 * abs(cos(t));
        for (let j = 0; j < S; j++) {
          const p = (j / S) * TAU;
          const a1 = cos(p);
          const b1 = sin(p);
          const X = nr * a1;
          const Y = ny * a1;
          row.push(
            v(
              cosinus * (r + X * e) - cz * b1 * e,
              y + Y * e,
              cz * (r + X * e) + cosinus * b1 * e,
              cosinus * X - cz * b1,
              Y,
              cz * X + cosinus * b1,
              i / K,
              y,
              2,
            ),
          );
        }

        id.push(row);
      }

      for (let i = 0; i < K; i++) {
        for (let j = 0; j < S; j++) {
          const a2 = id[i][j];
          const b2 = id[i][(j + 1) % S];
          const c2 = id[i + 1][(j + 1) % S];
          const d2 = id[i + 1][j];
          liste4.push(a2, b2, c2, a2, c2, d2);
        }
      }
    }
  }

  const geometrie = new THREE.BufferGeometry();
  geometrie.setAttribute('position', new THREE.Float32BufferAttribute(liste, 3));
  geometrie.setAttribute('normal', new THREE.Float32BufferAttribute(liste2, 3));
  geometrie.setAttribute('aU', new THREE.Float32BufferAttribute(liste3, 3));
  geometrie.setIndex(liste4);
  geometrie.computeBoundingSphere();
  geometrie.computeBoundingBox();
  return geometrie;
}

const COQUES = {};
const coqueDe = (n, nu) =>
  (COQUES[n + (nu ? 'n' : '')] ||= coque(n > 40 ? { anses: !nu } : { n, m: 16, q: 8 }));

// ── La matière : terre qu'on tourne, suif, bronze sous sa croûte ─────────────
const VERT = /* glsl */ `
in vec3 position, normal, aU;
uniform vec4 uA, uB;
uniform sampler2D tNoise, tM;
#ifndef DEPTH_PASS
out vec3 vP, vN, vL;
flat out float vK;
out vec2 vU;
out vec2 vD;
#endif
float boue(vec2 q) {
  return -.012+.150*pow(textureLod(tNoise, vec2(q.x*2., q.y*.62), 0.).x, 2.)+.065*textureLod(tNoise, vec2(q.x*7., q.y*2.3), 0.).x;
}
void main() {
  vec3 p = position, nn = normal;
  float d = 0., br = 0.;
  if (uA.x<.5&&aU.z<.5) {
    float q = uB.x-aU.x, b1 = smoothstep(-.012, .010, q), b2 = smoothstep(-.012, .010, q-1.);
    br = 1.-.74*b1-.26*b2;
    float d0 = boue(aU.xy);
    d = br*d0+.030*exp(-pow((q-.004)*70., 2.))*step(uB.x, 1.02)*step(.001, uB.x)*(1.-.5*b2);
    vec2 e = vec2(.012, .05);
    vec3 tv = normalize(vec3(0., 1., 0.)-nn*nn.y+1e-4), tu = normalize(cross(nn, tv));
    nn = normalize(nn-br*(tu*(boue(aU.xy-vec2(e.x, 0.))-d0)/(e.x*4.6)+tv*(boue(aU.xy+vec2(0., e.y))-d0)/e.y));
  }
  if (uA.x>1.5&&aU.z<.5) {
    float m = textureLod(tM, vec2(aU.x, aU.y/1.9), 0.).r;
    vec4 n = textureLod(tNoise, vec2(aU.x*5., aU.y*1.7), 0.);
    d = smoothstep(.30, .62, m)*(.030+.022*n.x);
  }
  p += normal*d;
  if (uA.x<.5)p.xz *= .945;
  vec4 w = modelMatrix*vec4(p, 1.);
#ifndef DEPTH_PASS
  vP = w.xyz;
  vL = p;
  vN = mat3(modelMatrix)*nn;
  vK = aU.z;
  vU = aU.xy;
  vD = vec2(d, br);
#endif
  gl_Position = projectionMatrix*viewMatrix*w;
}
`;
const FRAG = /* glsl */ `
in vec3 vP, vN, vL;
flat in float vK;
in vec2 vU, vD;
uniform sampler2D tNoise, tNom, tM;
uniform vec4 uA, uB;
uniform vec3 uY;
float anneau(float v, float a, float w) {
  float q = (v-a)/w;
  return exp(-q*q);
}
/** Filets et lettres, en part du rayon. */ float relief(vec2 q, float f) {
  float h = .011*anneau(q.y, .222, .012)+.009*anneau(q.y, .262, .010)+.007*anneau(q.y, .435, .010)+.011*anneau(q.y, 1.292, .013)+.007*anneau(q.y, 1.330, .009)+.007*anneau(q.y, 1.512, .009)+.011*anneau(q.y, 1.552, .013);
  float l = (q.y-1.346)/.150;
  if (l>0.&&l<1.&&uB.y>0.)h += .015*texture(tNom, vec2(1.-q.x, l), f).r;
  return h;
}
void main() {
  vec3 V = normalize(cameraPosition-vP), Ng = normalize(cross(dFdx(vP), dFdy(vP)));
  if (dot(Ng, V)<0.)Ng = -Ng;
  vec3 Nl = normalize(vN);
  if (dot(Nl, V)<-.2)Nl = -Nl;
  float dist = length(cameraPosition-vP), dl = clamp(1.35-dist*.05, 0., 1.);
  vec2 w = vec2(vU.x*4., vU.y);
  vec4 n = texture(tNoise, w*.75), n2 = texture(tNoise, vec2(vU.x*11.+vU.y*.9, vU.y*2.7-vU.x*2.)+.3), n3 = texture(tNoise, vec2(vU.x*23.-vU.y*2.3, vU.y*5.9+vU.x*7.));
  vec3 N = Nl, a;
  float ro = .8, f0 = .04, me = 0., ao = 1., mode = uA.x;
  vec3 em = vec3(0.);
  bool dehors = vK<.5;
  float h0 = 0., L = 0.;
  vec2 gr = vec2(0.);
  if (dehors&&mode>.5) {
    float e = .0035;
    h0 = relief(vU, 0.);
    float hu = relief(vU+vec2(e*.23, 0.), 0.), hv = relief(vU+vec2(0., e), 0.);
    gr = vec2((hu-h0)/(e*.23*6.2832*.69), (hv-h0)/e);
    float l = (vU.y-1.346)/.150;
    L = l>0.&&l<1.&&uB.y>0.?texture(tNom, vec2(1.-vU.x, l)).r:0.;
  }
  vec3 Tv = normalize(uY-Nl*dot(uY, Nl)+1e-4), Tu = cross(Nl, Tv);
  if (mode<.5) { // terre grasse
    float br = dehors?vD.y:0.;
    a = mix(vec3(.335, .238, .146), vec3(.245, .172, .108), n.x)*(.90+.20*n2.x);
    vec2 pq = vec2(vU.x*6.+vU.y*1.1, vU.y*7.3-vU.x*9.);
    float pa = smoothstep(.60, .72, texture(tNoise, pq).x)*smoothstep(.45, .62, texture(tNoise, pq.yx*vec2(.31, .83)).y);
    a = mix(a, vec3(.50, .39, .22), pa*.34);
    vec2 g = (n3.xy-.5)*(.25+1.0*br)+vec2(0., sin(vU.y*170.+n.x*5.)*.16*(1.-br));
    N = normalize(N+(Tu*g.x+Tv*g.y)*.5*dl);
    ro = mix(.52, .93, br);
    f0 = .045;
    ao = mix(1., .55+.60*smoothstep(.0, .12, vD.x), br);
  } else if (mode<1.5) { // suif, lettres de cire
    a = mix(vec3(.88, .835, .715), vec3(.80, .735, .585), n.x)*(.93+.10*n2.x);
    N = normalize(Nl-(Tu*gr.x+Tv*gr.y)*.75*dl+(Tu*(n2.x-.5)+Tv*(n2.y-.5))*.10*dl);
    a = mix(a, vec3(.60, .375, .110), smoothstep(.25, .7, L));
    ro = mix(.40, .34, L);
    f0 = .045;
    em = a*.02;
    ao = 1.-.35*clamp(length(gr)*.5, 0., 1.)*dl;
  } else { // bronze, sous ce qu'il reste de croûte
    float m = dehors?texture(tM, vec2(vU.x, vU.y/1.9)).r:0., cr = smoothstep(.40, .50, m+(n2.x-.5)*.34+(n3.x-.5)*.12);
    vec3 or = vec3(.95, .62, .26), ro1 = vec3(.84, .40, .21), bl = vec3(.83, .80, .75);
    vec3 b = uA.y<0.?mix(or, ro1, -uA.y):mix(or, bl, uA.y);
    float po = uA.z*(dehors?1.:vK>1.5?.75:.15);
    vec3 brut = b*vec3(.40, .34, .30)*(.6+.7*n.x);
    float us = clamp(po*1.25-.25*n2.x*(1.-po)*2., 0., 1.);
    b = mix(brut, b*(.86+.22*n.x), us);
    b = mix(b, b*vec3(.45, .42, .40), (1.-smoothstep(0., .012, h0))*0.);
    float ra = texture(tNoise, vec2(vU.x*3., vU.y*41.)).x-.5;
    N = normalize(Nl-(Tu*gr.x+Tv*gr.y)*.85*dl+(Tu*(n3.x-.5)*.07+Tv*(ra*.10+(n3.y-.5)*.07))*dl*mix(1., .55, us)+(Tu*(n2.x-.5)+Tv*(n2.y-.5))*.12*(1.-us)*dl);
    a = b;
    me = mix(.70, .80, us)*(uA.y>.5?.72:1.);
    f0 = .6;
    ro = mix(.58, .285+.10*n2.x, us);
    ao = 1.-.45*clamp(length(gr)*.55, 0., 1.)*dl;
    if (vK>.5&&vK<1.5)ao *= mix(.35, 1., smoothstep(1.3, 0., vU.y));
    if (vK>2.5) {
      a = mix(vec3(.70, .60, .45), vec3(.86, .80, .70), n3.x)*(.8+.3*n2.x);
      me = .85;
      ro = .62;
      N = normalize(Ng+(n3.xyz-.5)*.9);
    }
    if (uA.w>.01&&vK<1.5) {
      float x = abs(vU.x-uB.z-.010*sin(vU.y*19.)-.006*sin(vU.y*47.+1.)-(n2.x-.5)*.010), lo = uA.w*1.25, k = 1.-smoothstep(.0009, .0024, x/(1.+.6*(lo-vU.y)));
      k *= step(vU.y, lo);
      a = mix(a, vec3(.01), k);
      ro = mix(ro, .9, k);
      me *= 1.-k;
    }
    if (cr>.004) {
      vec3 c = mix(vec3(.50, .385, .275), vec3(.335, .225, .150), n.x)*(.78+.42*n2.x);
      c = mix(c, vec3(.105, .085, .075), smoothstep(.50, .72, n.y*.6+n2.y*.4)*.75);
      float bo = 1.-smoothstep(.0, .34, m+(n2.x-.5)*.34-.40);
      c *= mix(1., .62, bo*.8);
      a = mix(a, c, cr);
      me *= 1.-cr;
      f0 = mix(f0, .03, cr);
      ro = mix(ro, .95, cr);
      N = normalize(mix(N, Ng+(n3.xyz-.5)*.7*dl, cr));
    } else ao *= mix(.45, 1., 1.-smoothstep(.22, .40, m+(n2.x-.5)*.34));
  }
  Surf s;
  s.P = vP;
  s.N = N;
  s.Ng = Ng;
  s.V = V;
  s.alb = a;
  s.rough = ro;
  s.f0 = f0;
  s.metal = me;
  s.ao = ao;
  s.trans = 0.;
  s.emis = em;
  vec4 c = shade(s);
  if (mode>1.5&&me>.01) {
    vec3 k3 = vec3(.30, .59, .11);
    float l = dot(c.rgb, k3);
    c.rgb = mix(c.rgb, a/max(dot(a, k3), 1e-3)*l, .62*clamp(me*1.3, 0., 1.));
  }
  c.rgb = applyFog(c.rgb, vP);
  oCol = c;
}
`;

/** Ruban de lettres autour du col. envers : rang de la lettre posée la tête en bas. */
function ruban() {
  const W = 2048;
  const H = 64;
  const element = document.createElement('canvas');
  element.width = W;
  element.height = H;
  const t = new THREE.CanvasTexture(element);
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  t.flipY = true;
  const ecrit = (txt, env = -1, nombre = 99) => {
    const toile = element.getContext('2d');
    toile.fillStyle = '#000';
    toile.fillRect(0, 0, W, H);
    toile.fillStyle = '#fff';
    toile.font = '400 50px Metamorphous, Georgia, serif';
    toile.textBaseline = 'alphabetic';
    toile.textAlign = 'center';
    const liste = [...txt];
    const w = liste.map((q) =>
      q === ' ' ? 20 : q === '·' ? 26 : q === '+' ? 54 : toile.measureText(q).width + 9,
    );
    const tot = w.reduce((total, valeur) => total + valeur, 0);
    const k = min(1.12, W / tot);
    let x = 0;
    const liste2 = [];
    for (let r = 0; x < W - 40 && r < 6; r++) {
      if (r && x + tot * k > W + 8) {
        break;
      }

      for (let i = 0; i < liste.length; i++) {
        const q = liste[i];
        const xm = x + (w[i] * k) / 2;
        x += w[i] * k;
        if (!r) {
          liste2.push(xm / W);
        }

        if (q === ' ' || r * liste.length + i >= nombre) {
          continue;
        }

        toile.save();
        toile.translate(xm, 32);
        if (i === env) {
          toile.rotate(PI);
        }

        toile.scale(k, 1);
        if (q === '·') {
          toile.beginPath();
          toile.arc(0, 0, 5.5, 0, 7);
          toile.fill();
        } else if (q === '+') {
          for (let j = 0; j < 4; j++) {
            toile.rotate(PI / 2);
            toile.beginPath();
            toile.moveTo(-3, 0);
            toile.lineTo(-11, -23);
            toile.lineTo(11, -23);
            toile.lineTo(3, 0);
            toile.fill();
          }
        } else {
          toile.fillText(q, 0, 18);
        }

        toile.restore();
      }
    }

    t.needsUpdate = true;
    return { L: liste.length, k: (tot * k) / W, X: liste2 };
  };

  return { t, ecrit };
}

export class Cloche extends Chose {
  /**
   * R : rayon de la bouche. options : { n (pans), mode 0 terre 1 suif 2 bronze, poli, croute,
   * alliage }
   */
  constructor(M, R, options = {}) {
    const texture = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    texture.needsUpdate = true;
    const tm = new THREE.DataTexture(
      new Uint8Array(64 * 32).fill(options.croute ? 255 : 0),
      64,
      32,
      THREE.RedFormat,
      THREE.UnsignedByteType,
    );
    tm.wrapS = THREE.RepeatWrapping;
    tm.magFilter = tm.minFilter = THREE.LinearFilter;
    tm.unpackAlignment = 1;
    tm.needsUpdate = true;
    const u = {
      uA: {
        value: new THREE.Vector4(options.mode ?? 2, options.alliage ?? 0, options.poli ?? 1, 0),
      },
      uB: { value: new THREE.Vector4(options.bal ?? 0, 0, 0, 0) },
      uY: { value: new THREE.Vector3(0, 1, 0) },
      tNom: { value: texture },
      tM: { value: tm },
    };
    super(
      M,
      options.geo || coqueDe(options.n ?? 64, options.mode === 0),
      litMaterial({
        name: 'airain',
        side: THREE.DoubleSide,
        uniforms: { tNoise: TX.noise, ...u },
        vert: VERT,
        frag: FRAG,
      }),
    );
    this.R = R;
    this.e = new THREE.Vector3(R, R, R);
    this.u = u;
    this.tm = tm;
    this.type = 'cloche';
    this.m.ws.radius = max(0.6, 2.4 * R);
  }

  pose(x, y, z, a = 0, rx = 0, rz = 0) {
    super.pose(x, y, z, a, rx, rz);
    return this.regle();
  }

  oriente(x, y, z, q) {
    super.oriente(x, y, z, q);
    return this.regle();
  }

  regle() {
    const matrixWorld = this.m.matrixWorld;
    const elements = matrixWorld.elements;
    this.u.uY.value.set(elements[4], elements[5], elements[6]);
    matrixWorld.scale(this.e);
    this.m.ws.center.set(this.x + elements[4], this.y + elements[5], this.z + elements[6]);
    return this;
  }

  /** Le nom, autour du col. */
  nomme(txt, env, n) {
    if (!this.rb) {
      this.rb = ruban();
      this.u.tNom.value = this.rb.t;
    }

    this.u.uB.value.y = 1;
    return this.rb.ecrit(txt, env, n);
  }

  ote() {
    super.ote();
    this.tm.dispose();
    this.rb?.t.dispose();
    this.m.material.dispose?.();
  }

  /** Point de la peau : u, part du tour ; v, hauteur en rayons ; d, à quelle distance. */
  peau(u, v, distance = 0) {
    const rayon = rayonA(v) + distance / this.R;
    const elements = this.m.matrixWorld.elements;
    const p = [cos(u * TAU) * rayon, v, sin(u * TAU) * rayon];
    return [0, 1, 2].map(
      (i) =>
        elements[i] * p[0] + elements[4 + i] * p[1] + elements[8 + i] * p[2] + elements[12 + i],
    );
  }

  /** Un coup sur la croûte : elle tombe autour. Rend la part tombée. */
  ecroute(u, v, r = 0.26) {
    const data = this.tm.image.data;
    let k = 0;
    for (let j = 0; j < 32; j++) {
      for (let i = 0; i < 64; i++) {
        let du = abs(i / 64 - u);
        du = min(du, 1 - du);
        const y = (j / 32) * 1.9;
        const d = hypot(du * TAU * 0.72, y - v) / r;
        const part = clamp((d - 0.72 - 0.3 * sin(i * 2.7 + j * 1.9 + u * 40)) * 3);
        const q = j * 64 + i;
        const w = min(data[q], part * 255);
        k += data[q] - w;
        data[q] = w;
      }
    }

    this.tm.needsUpdate = true;
    return k / (255 * 2048);
  }

  reste() {
    const data = this.tm.image.data;
    let s = 0;
    for (let j = 0; j < 31; j++) {
      for (let i = 0; i < 64; i++) {
        s += data[j * 64 + i];
      }
    }

    return s / (255 * 64 * 31);
  }
}
/** Morceaux d'une cloche cassée : [u0, u1, v0, v1]. */
export const ECLATS = [
  [0.02, 0.2, 0, 0.52], [0.2, 0.37, 0, 0.4], [0.37, 0.58, 0, 0.58], [0.58, 0.78, 0, 0.44],
  [0.78, 1.02, 0, 0.55], [0, 0.34, 0.5, 0.93], [0.34, 0.7, 0.52, 0.94], [0.7, 1, 0.5, 0.93],
];
export const eclat = (M, R, i, options = {}) =>
  new Cloche(M, R, {
    ...options,
    geo: (COQUES['e' + i] ||= coque({
      n: 10,
      m: 10,
      q: 6,
      u0: ECLATS[i][0],
      u1: ECLATS[i][1],
      v0: ECLATS[i][2],
      v1: ECLATS[i][3],
      dent: 0.16,
    })),
  });

// ── Petites pièces du même bronze ────────────────────────────────────────────
/**
 * Géométrie quelconque pour la matière « airain » : f(anneau, bouchon). sorte 2 : métal ; 3 :
 * cassure.
 */
function metal(action) {
  const liste = [];
  const liste2 = [];
  const liste3 = [];
  const liste4 = [];
  let compte = 0;
  const v = (p, n, k) => {
    liste.push(...p);
    liste2.push(...n);
    liste3.push(p[0] * 1.7 + p[2], p[1] * 2.3, k);
    return compte++;
  };

  /* L : anneaux successifs, chacun une liste de points ; les normales viennent des voisins */
  const peau = (L, k = 2, ferme = true) => {
    const nombre = L[0].length;
    const id = L.map((r, i) =>
      r.map((p, j) => {
        const a = r[(j + nombre - 1) % nombre];
        const b = r[(j + 1) % nombre];
        const c = L[max(0, i - 1)][j];
        const d = L[min(L.length - 1, i + 1)][j];
        const A = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const B = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
        const n = [A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]];
        const distance = hypot(...n) || 1;
        return v(
          p,
          n.map((x) => x / distance),
          k,
        );
      }),
    );
    for (let i = 0; i < L.length - 1; i++) {
      for (let j = 0; j < (ferme ? nombre : nombre - 1); j++) {
        const a = id[i][j];
        const b = id[i][(j + 1) % nombre];
        const c = id[i + 1][(j + 1) % nombre];
        const d = id[i + 1][j];
        liste4.push(a, b, c, a, c, d);
      }
    }
  };

  const bout = (r, n, k = 2) => {
    const c = [0, 1, 2].map((i) => r.reduce((total, valeur) => total + valeur[i], 0) / r.length);
    const o = v(c, n, k);
    const q = r.map((p) => v(p, n, k));
    for (let i = 0; i < q.length; i++) {
      liste4.push(o, q[i], q[(i + 1) % q.length], o, q[(i + 1) % q.length], q[i]);
    }
  };

  action(peau, bout);
  const geometrie = new THREE.BufferGeometry();
  geometrie.setAttribute('position', new THREE.Float32BufferAttribute(liste, 3));
  geometrie.setAttribute('normal', new THREE.Float32BufferAttribute(liste2, 3));
  geometrie.setAttribute('aU', new THREE.Float32BufferAttribute(liste3, 3));
  geometrie.setIndex(liste4);
  geometrie.computeBoundingSphere();
  geometrie.computeBoundingBox();
  return geometrie;
}

const rond = (rayon, y, n = 18) =>
  Array.from({ length: n }, (_, i) => [
    cos((-i / n) * TAU) * rayon, y, sin((-i / n) * TAU) * rayon,
  ]);
const carre = (y, a, b, dx = 0) =>
  [[-1, -0.55], [-0.62, -1], [0.62, -1], [1, -0.55], [1, 0.55], [0.62, 1], [-0.62, 1], [-1, 0.55]]
    .reverse()
    .map(([p, q]) => [p * a + dx, y, q * b]);
const GEO = {};
/** Barre d'essai, pendue par le haut. part : 0 entière, 1 le haut, 2 le bas, tombé. */
const barreGeo = (part) =>
  (GEO['b' + part] ||= metal((peau, bout) => {
    const y0 = -0.36;
    const yc = -0.215;
    const a = part === 2 ? y0 : part === 1 ? yc : y0;
    const b = part === 2 ? yc : 0;
    const liste = [];
    for (let i = 0; i <= 8; i++) {
      const y = lerp(a, b, i / 8);
      const k =
        (part === 1 ? 1 : 1 - 0.18 * exp(-(((y - y0) / 0.02) ** 2))) *
        (part === 2 ? 1 : 1 - 0.25 * exp(-((y / 0.02) ** 2)));
      liste.push(carre(y, 0.033 * k, 0.019 * k));
    }

    peau(liste);
    bout(liste[0], [0, -1, 0], part === 1 ? 3 : 2);
    bout(liste[8], [0, 1, 0], part === 2 ? 3 : 2);
  }));
/** Marmite à trois pieds, telle qu'on la coulait alors. */
const marmiteGeo = () =>
  (GEO.m ||= metal((peau, bout) => {
    peau(
      [
        [0.02, 0.055], [0.1, 0.062], [0.155, 0.11], [0.172, 0.18], [0.15, 0.255], [0.118, 0.3],
        [0.14, 0.335], [0.128, 0.335], [0.106, 0.3], [0.138, 0.25], [0.158, 0.18], [0.142, 0.115],
        [0.09, 0.075], [0.01, 0.07],
      ].map(([r, y]) => rond(r, y, 22)),
    );
    for (let i = 0; i < 3; i++) {
      const angle = (i / 3) * TAU + 0.4;
      const liste = [0, 0.5, 1].map((t) =>
        rond(0.018 - 0.004 * t, 0, 7).map(([x, , z]) => [
          cos(angle) * (0.118 + 0.02 * t) + x, 0.09 * (1 - t), sin(angle) * (0.118 + 0.02 * t) + z,
        ]),
      );
      peau(liste.reverse());
    }
  }));
const grelotGeo = () =>
  (GEO.g ||= metal((peau) => {
    peau(
      Array.from({ length: 9 }, (_, i) => {
        const t = -PI / 2 + (i / 8) * PI;
        return rond(0.026 * cos(t) + 0.0005, 0.026 * sin(t) + 0.026, 14);
      }),
    );
    peau(
      Array.from({ length: 9 }, (_, i) => {
        const t = (i / 8) * PI;
        return rond(0.003, 0, 6).map(([x, , z]) => [
          cos(t) * (0.01 + x), 0.05 + sin(t) * (0.01 + x), z,
        ]);
      }),
    );
  }));
const lingotGeo = () =>
  (GEO.l ||= metal((peau, bout) => {
    const L = [[0.066, 0.03], [0.076, 0.026], [0.08, 0.004], [0.08, 0]]
      .map(([a, y]) => carre(y, a, a * 0.42))
      .reverse();
    peau(L);
    bout(L[3], [0, 1, 0]);
  }));
export const barre = (M, part, alliage) =>
  new Cloche(M, 1, { geo: barreGeo(part), alliage, poli: 0.85 });
export const marmite = (M) => new Cloche(M, 1, { geo: marmiteGeo(), alliage: -0.35, poli: 0.3 });
/** Une petite cloche à main, à sa vraie taille. */
export const clochette = (M, R) =>
  new Cloche(M, 1, {
    geo: (GEO['k' + R] ||= (() => {
      const geometrie = coqueDe(28).clone().scale(R, R, R);
      geometrie.computeBoundingSphere();
      geometrie.computeBoundingBox();
      return geometrie;
    })()),
    poli: 0.8,
  });
/** Un pain de métal : cuivre rouge, ou étain blanc. */
export const pain = (M, al = -1) =>
  new Cloche(M, 1, {
    geo: (GEO.pn ||= (() => {
      const geometrie = lingotGeo().clone().scale(1.25, 1.25, 1.25);
      geometrie.computeBoundingSphere();
      geometrie.computeBoundingBox();
      return geometrie;
    })()),
    alliage: al,
    poli: al > 0 ? 0.75 : 0.5,
  });
/** Table du fondeur : trois planches sur deux tréteaux, à hauteur de main. */
export const TABLE = 0.82;
export const table = () =>
  (GEO.ta ||= forge(9119, (macon) => {
    for (let i = 0; i < 3; i++) {
      macon.stone(1, WM.OAK);
      macon.tint = i === 1 ? 1 : 0;
      macon.box(
        -0.88,
        0.88,
        TABLE - 0.045,
        TABLE,
        -0.3 + i * 0.202,
        -0.3 + i * 0.202 + 0.194,
        [0, 0, 0, 0, 0, 0],
      );
    }

    macon.tint = 0;
    for (const x of [-0.62, 0.62]) {
      beam(macon, [x, TABLE - 0.085, -0.32], [x, TABLE - 0.085, 0.32], 0.08, 0.08, 1);
      for (const s of [-1, 1]) {
        for (const q of [-1, 1]) {
          beam(
            macon,
            [x + q * 0.16, 0, s * 0.27],
            [x + q * 0.02, TABLE - 0.1, s * 0.18],
            0.055,
            0.055,
            1,
          );
        }
      }
    }
  }));
export const grelot = (M) => new Cloche(M, 1, { geo: grelotGeo(), poli: 0.9 });
export const lingot = (M) => new Cloche(M, 1, { geo: lingotGeo(), alliage: 1, poli: 0.75 });

// ── Le banc à trousser : un socle, un portique, une planche qui tourne ───────
export class Tour {
  constructor(recit, x, z, R, a = 0, options = {}) {
    Object.assign(this, { x, z, R, a, th: 0 });
    this.rj = R + 0.92;
    const E = this.rj + 0.72;
    const H = max(2.42, 0.16 + 2.12 * R + 0.34);
    const y0 = GND;
    const base = forge(9101, (macon) => {
      macon.stone(1, WM.STONE);
      macon.lathe(
        0,
        0,
        [st([ [1.2 * R, -0.05], [1.18 * R, 0.12], ])],
        { n: 26, g: 0 },
      );
      macon.stone(1, WM.EARTH);
      macon.rn = 60;
      macon.lathe(
        0,
        0,
        [[[1.18 * R, 0.12, 0.2, 1], [1.02 * R, 0.15, 0.1, 1], [0.02, 0.16, 0, 1]]],
        { n: 26, g: 0 },
      );
    });
    const port = forge(9102, (macon) => {
      for (const s of [-1, 1]) {
        pole(macon, [s * E, -0.3, 0], [s * E, H + 0.12, 0], 0.085, 0.072, 1, WM.BARK, 9);
        for (const d of [-1, 1]) {
          pole(macon, [s * E, 0.0, d * 0.72], [s * E, 1.05, d * 0.05], 0.042, 0.036, 1, WM.BARK, 7);
        }

        pole(macon, [s * E, H - 0.62, 0], [s * (E - 0.6), H - 0.02, 0], 0.042, 0.04, 1, WM.OAK, 6);
      }

      macon.stone(1, WM.OAK);
      beam(macon, [-E - 0.25, H, 0], [E + 0.25, H, 0], 0.17, 0.2, 1);
      macon.stone(1, WM.IRON);
      macon.lathe(
        0,
        0,
        [st([ [0.055, H - 0.16], [0.055, H - 0.09], ])],
        { n: 10, g: 0 },
      );
    });
    this.s = recit.chose(base, freeCraft()).pose(x, y0, z, a);
    this.s.d = [(1.17 * R) / 0.8, 0.2, (1.17 * R) / 0.8];
    this.g = recit.chose(port, freeCraft()).pose(x, y0, z, a);
    this.E = E;
    this.H = H;
    this.g.montre(options.portique !== false);
    this.p = recit.chose(
      forge(9103, (macon) => {
        const nombre = 18;
        const X = 0.945 * R;
        const e = 0.016;
        macon.stone(1, WM.OAK);
        const V = Array.from({ length: nombre + 1 }, (_, i) => {
          const y = lerp(0.012, 1.8, i / nombre);
          return [rayonA(y) * X + 0.014, y * R];
        });
        const xo = 1.34 * R;
        for (const s of [-1, 1]) {
          let p = null;
          for (let i = 0; i <= nombre; i++) {
            const [a0, y1] = V[i];
            const q = [
              macon.v(a0, y1, s * e, 0, 0, s, 1 + y1, 1 + a0, 1, 1),
              macon.v(xo, y1, s * e, 0, 0, s, 1 + y1, 1 + xo, 1, 1),
            ];
            if (p) {
              macon.quadI(p[0], p[1], q[1], q[0], 0);
            }

            p = q;
          }
        }

        for (let i = 0; i < nombre; i++) {
          const [a0, y1] = V[i];
          const [a1, y2] = V[i + 1];
          macon.quad(a0, y1, -e, a0, y1, e, a1, y2, e, a1, y2, -e, -1, 0.2, 0, 0, true);
        }

        macon.quad(
          xo,
          V[0][1],
          -e,
          xo,
          V[0][1],
          e,
          xo,
          V[nombre][1],
          e,
          xo,
          V[nombre][1],
          -e,
          1,
          0,
          0,
          0,
        );
        macon.quad(
          V[nombre][0],
          V[nombre][1],
          -e,
          xo,
          V[nombre][1],
          -e,
          xo,
          V[nombre][1],
          e,
          V[nombre][0],
          V[nombre][1],
          e,
          0,
          1,
          0,
          0,
        );
        macon.stone(1, WM.OAK);
        macon.tint = 1;
        for (const y of [0.42 * R, 1.5 * R]) {
          macon.box(1.12 * R, 1.36 * R, y - 0.035, y + 0.035, -e - 0.028, -e, [0, 0, 0, 0, 0, 0]);
        }

        macon.tint = 0;
        const ya = 1.98 * R;
        pole(macon, [0, 1.86 * R, 0], [0, H - 0.16 + 0.1, 0], 0.03, 0.028, 1, WM.OAK, 9);
        beam(macon, [-0.1, ya, -0.045], [1.3 * R, ya, -0.045], 0.055, 0.075, 1);
        macon.stone(1, WM.OAK);
        macon.box(1.16 * R, 1.28 * R, 1.6 * R, ya + 0.04, -e - 0.034, -e, [0, 0, 0, 0, 0, 0]);
        pole(
          macon,
          [1.1 * R, 0.9, -e - 0.045],
          [this.rj + 0.44, 0.9, -e - 0.045],
          0.021,
          0.019,
          1,
          WM.OAK,
          8,
        );
        macon.stone(1, WM.ROPE);
        for (const u of [1.17 * R, 1.29 * R]) {
          pole(
            macon,
            [u, 0.9, -e - 0.045],
            [u + 0.012, 0.9, -e - 0.045],
            0.027,
            0.027,
            1,
            WM.ROPE,
            8,
          );
        }
      }),
      freeCraft(),
    );
    this.c = new Cloche(recit.monde, R, { mode: options.mode ?? 0, bal: options.bal ?? 0 });
    recit.choses.push(this.c);
    this.c.pose(x, y0 + 0.16, z, 0);
    this.c.u.uB.value.w = ((((a + PI / 2 + 1.0) / TAU) % 1) + 1) % 1;
    this.th0 = this.c.u.uB.value.w * TAU;
    this.tourne(0);
    this.planche(options.planche !== false);
  }

  planche(macon) {
    this.p.montre(macon);
    return this;
  }

  /** Part de tour faite depuis le départ. */
  tourne(k) {
    this.k = k;
    const th = (this.th = this.th0 + k * TAU);
    this.c.u.uB.value.x = k;
    this.p.pose(this.x, GND + 0.16, this.z, -th);
    return this;
  }

  /** Un point lié à la planche : r, distance à l'axe ; y ; d, devant ou derrière elle. */
  au(r, y, distance = 0) {
    const cosinus = cos(this.th);
    const sinus = sin(this.th);
    return [
      this.x + cosinus * r - sinus * distance, GND + 0.16 + y,
      this.z + sinus * r + cosinus * distance,
    ];
  }
}
/** Le manteau de terre, cerclé de fer, avec son entonnoir et ses deux évents. */
export const hauteurMoule = (R) => 2.26 * R + 0.14;
export const SAILLIE = 0.1;
const profilChape = (R) => {
  const h = hauteurMoule(R);
  const t = 0.06;
  const liste = [
    [1.1, -0.02], [1.1, 0.2], [1.02, 0.4], [0.93, 0.72], [0.86, 1.1], [0.82, 1.46], [0.74, 1.74],
    [0.56, 1.94], [0.36, 2.06], [0.24, 2.16],
  ].map(([r, y]) => [r * R + t * (y < 1.9 ? 1 : 0.6), y * R]);
  liste.push([0.15, h - 0.05], [0.16, h]);
  return liste;
};

const chapeGeo = (R) =>
  (GEO['c' + R] ||= (() => {
    const h = hauteurMoule(R);
    const liste = [];
    const liste2 = [];
    const liste3 = [];
    const liste4 = [];
    let compte = 0;
    const tour = (L, cx, nombre, k) => {
      const id = [];
      for (let i = 0; i <= nombre; i++) {
        const angle = (i / nombre) * TAU;
        const cosinus = cos(angle);
        const sinus = sin(angle);
        const row = [];
        for (let j = 0; j < L.length; j++) {
          const p = L[max(0, j - 1)];
          const q = L[min(L.length - 1, j + 1)];
          const tr = q[0] - p[0];
          const ty = q[1] - p[1];
          const distance = hypot(tr, ty) || 1;
          liste.push(cx + cosinus * L[j][0], L[j][1], sinus * L[j][0]);
          liste2.push((cosinus * ty) / distance, -tr / distance, (sinus * ty) / distance);
          liste3.push(i / nombre, (L[j][1] / h) * 1.8, k);
          row.push(compte++);
        }

        id.push(row);
      }

      for (let i = 0; i < nombre; i++) {
        for (let j = 0; j < L.length - 1; j++) {
          liste4.push(
            id[i][j],
            id[i][j + 1],
            id[i + 1][j],
            id[i + 1][j],
            id[i][j + 1],
            id[i + 1][j + 1],
          );
        }
      }
    };

    const L = lisse(profilChape(R), 30);
    tour(L, 0, 34, 0);
    tour([[0.16, h], [0.19, h + 0.018], [0.14, h + 0.026], [0.112, h]], 0, 20, 0);
    tour([[0.112, h], [0.06, h - 0.13], [0.001, h - 0.13]], 0, 16, 1);
    for (const s of [-1, 1]) {
      const x = s * 0.34 * R;
      tour([[0.052, 1.96 * R], [0.036, h - 0.06], [0.03, h - 0.02]], x, 12, 0);
      tour([[0.056, h + 0.01], [0.026, h + 0.012], [0.024, h - 0.1], [0.001, h - 0.1]], x, 12, 1);
    }

    const geometrie = new THREE.BufferGeometry();
    geometrie.setAttribute('position', new THREE.Float32BufferAttribute(liste, 3));
    geometrie.setAttribute('normal', new THREE.Float32BufferAttribute(liste2, 3));
    geometrie.setAttribute('aU', new THREE.Float32BufferAttribute(liste3, 3));
    geometrie.setIndex(liste4);
    geometrie.computeBoundingSphere();
    geometrie.computeBoundingBox();
    return geometrie;
  })());
const cercles = (R) =>
  (GEO['f' + R] ||= forge(9104, (macon) => {
    const liste = profilChape(R);
    for (const v of [0.16, 0.74, 1.3, 1.76]) {
      macon.stone(1, WM.IRON);
      let r = 0.2;
      for (let i = 1; i < liste.length; i++) {
        if (v * R <= liste[i][1]) {
          r = lerp(
            liste[i - 1][0],
            liste[i][0],
            (v * R - liste[i - 1][1]) / (liste[i][1] - liste[i - 1][1]),
          );
          break;
        }
      }

      r += 0.046;
      macon.lathe(
        0,
        0,
        [st([ [r + 0.006, v * R - 0.024], [r + 0.01, v * R], [r + 0.003, v * R + 0.024], ])],
        { n: 32, g: 0 },
      );
      macon.box(r - 0.02, r + 0.035, v * R - 0.03, v * R + 0.03, -0.05, 0.05, [0, 0, 0, 0, 0, 0]);
    }
  }));
export class Chape {
  constructor(recit, R) {
    this.c = new Cloche(recit.monde, 1, { geo: chapeGeo(R), croute: 1, poli: 0 });
    recit.choses.push(this.c);
    this.f = recit.chose(cercles(R), freeCraft());
    this.h = hauteurMoule(R);
  }

  pose(x, y, z, a = 0) {
    this.c.pose(x, y, z, a);
    this.f.pose(x, y, z, a);
    this.x = x;
    this.y = y;
    this.z = z;
    this.a = a;
    return this;
  }

  montre(macon) {
    this.c.montre(macon);
    this.f.montre(macon);
    return this;
  }
}

// ── La fosse ─────────────────────────────────────────────────────────────────
/** Un puits rond, seul dans le parvis. comble(k) : la terre remonte autour du moule. */
export class Fosse {
  constructor(recit, x, z, r, h) {
    Object.assign(this, { x, z, r, h });
    DIG.uTrou.value.set(x, z, r, 1);
    this.m = recit
      .chose(
        forge(9105, (macon) => {
          macon.stone(1, WM.EARTH);
          macon.rn = 60;
          macon.lathe(
            0,
            0,
            [st([ [r + 0.46, -0.02], [r + 0.24, 0.055], [r + 0.06, 0.045], [r - 0.04, -0.03], ])],
            { n: 34, g: 0, lobe: (angle, k, p) => 0.03 * sin(angle * 5) * (p[1] > 0 ? 1 : 0) },
          );
        }),
        freeCraft(),
      )
      .pose(x, GND, z, 0.4);
    this.p = recit
      .chose(
        forge(9115, (b) => {
          b.lathe(
            0,
            0,
            [st([ [r - 0.02, 0], [r - 0.05, -0.4 * h], [r - 0.04, -0.75 * h], [r - 0.1, -h], ])],
            {
              n: 34,
              g: 0,
              lobe: (angle, k, p) =>
                p[1] < -0.05
                  ? 0.03 * sin(angle * 3 + p[1] * 4) + 0.02 * sin(angle * 8 - p[1] * 9) - 0.03
                  : 0,
            },
          );
          b.lathe(
            0,
            0,
            [[[r - 0.06, -h, 0, 1], [0.001, -h, 0, 1]]],
            { n: 20, g: 0 },
          );
        }),
        terreOuverte(),
      )
      .pose(x, GND, z, 0.4);
    this.t = recit
      .chose(
        forge(9106, (macon) => {
          macon.stone(1, WM.EARTH);
          macon.rn = 60;
          const nombre = 26;
          const m = 7;
          const id = [];
          for (let i = 0; i <= nombre; i++) {
            const angle = (i / nombre) * TAU;
            const row = [];
            for (let j = 0; j <= m; j++) {
              const q = (j / m) * (r + 0.3);
              const y =
                j === m
                  ? -0.05
                  : 0.03 +
                    0.02 * sin(q * 6 + angle * 3) * (j ? 1 : 0) +
                    0.016 * sin(angle * 7 + j * 2) * (j ? 1 : 0);
              row.push(
                macon.v(
                  cos(angle) * q,
                  y,
                  sin(angle) * q,
                  0.1 * cos(angle * 5 + j),
                  1,
                  0.1 * sin(angle * 4 - j),
                  1,
                  1,
                  1,
                  1,
                ),
              );
            }

            id.push(row);
          }

          for (let i = 0; i < nombre; i++) {
            for (let j = 0; j < m; j++) {
              macon.quadI(id[i][j], id[i][j + 1], id[i + 1][j + 1], id[i + 1][j], 0);
            }
          }
        }),
        freeCraft(),
      )
      .montre(false);
    this.k = 0;
    recit.suit(this);
  }

  comble(k) {
    this.k = k;
    this.t.montre(k > 0.02);
    this.t.oriente(
      this.x,
      GND - this.h * (1 - k) + (k >= 1 ? 0.012 : 0),
      this.z,
      quaternion,
      k >= 1 ? vecteur : vecteur2.set(this.r / (this.r + 0.34), 1, this.r / (this.r + 0.34)),
    );
    if (k >= 1) {
      DIG.uTrou.value.w = 0;
    } else {
      DIG.uTrou.value.w = 1;
    }

    return this;
  }

  /** Ce que le sol y perd, pour les pas du joueur. */
  creux(x, z) {
    return hypot(x - this.x, z - this.z) < this.r + 0.12 && this.k < 1 ? -this.h * (1 - this.k) : 0;
  }

  ote() {
    DIG.uTrou.value.w = 0;
    this.mort = true;
  }
}
const quaternion = new THREE.Quaternion();
const vecteur = new THREE.Vector3(1, 1, 1);
const vecteur2 = new THREE.Vector3(1, 1, 1);

// ── Le four, le chenal, le bronze qui court ──────────────────────────────────
/** Four de pierre et de terre, ouvert en haut. Le trou de coulée regarde +x. */
const fourGeo = () =>
  (GEO.four ||= forge(9107, (macon) => {
    const J = (angle, k, p) => 0.03 * sin(angle * 3 + p[1] * 5) + 0.02 * sin(angle * 7 - p[1] * 8);
    macon.stone(1, WM.STONE);
    macon.tint = 1;
    macon.lathe(
      0,
      0,
      [st([ [1.02, -0.05], [0.99, 0.3], [0.92, 0.72], [0.82, 1.1], [0.72, 1.34], ])],
      { n: 26, g: 0, lobe: J },
    );
    macon.tint = 0;
    macon.stone(1, WM.EARTH);
    macon.rn = 60;
    macon.lathe(
      0,
      0,
      [st([ [0.73, 1.3], [0.75, 1.4], [0.69, 1.5], [0.6, 1.5], [0.55, 1.42], ])],
      { n: 26, g: 0, lobe: J },
    );
    macon.rn = 40;
    macon.lathe(
      0,
      0,
      [st([ [0.55, 1.42], [0.56, 1.2], [0.57, 1.02], ])],
      { n: 22, g: 0 },
    );
    macon.stone(1, WM.EMBER);
    macon.lathe(
      0,
      0,
      [[[0.58, 1.05, 0, 1], [0.34, 1.12, 0.1, 1], [0.001, 1.15, 0, 1]]],
      { n: 16, g: 0 },
    );
    const alea = macon.r;
    for (let i = 0; i < 40; i++) {
      const angle = alea() * TAU;
      const d = sqrt(alea()) * 0.5;
      const s = 0.028 + alea() * 0.03;
      macon.stone(1, alea() < 0.62 ? WM.EMBER : WM.HIDE);
      macon.box(
        cos(angle) * d - s,
        cos(angle) * d + s,
        1.09 + (1 - d) * 0.06,
        1.12 + (1 - d) * 0.06 + s,
        sin(angle) * d - s,
        sin(angle) * d + s,
        [0, 0, -1, 0, 0, 0],
      );
    }

    for (const y of [0.52, 1.02]) {
      macon.stone(1, WM.IRON);
      const q = y < 0.8 ? 0.965 : 0.855;
      macon.lathe(
        0,
        0,
        [st([ [q + 0.028, y - 0.028], [q + 0.036, y], [q + 0.024, y + 0.028], ])],
        { n: 26, g: 0, lobe: J },
      );
    }

    /* le nez de coulée */
    macon.stone(1, WM.EARTH);
    macon.rn = 60;
    const V = [[0.8, 0.16, 0.62, 0.3], [1.13, 0.2, 0.52, 0.2]];
    for (const s of [-1, 1]) {
      macon.quad(
        V[0][0],
        0.1,
        s * V[0][3],
        V[1][0],
        0.1,
        s * V[1][3],
        V[1][0],
        V[1][2],
        s * V[1][3] * 0.8,
        V[0][0],
        V[0][2],
        s * V[0][3] * 0.8,
        0,
        0.2,
        s,
        0,
        true,
      );
    }

    macon.quad(
      V[0][0],
      V[0][2],
      -0.24,
      V[1][0],
      V[1][2],
      -0.16,
      V[1][0],
      V[1][2],
      0.16,
      V[0][0],
      V[0][2],
      0.24,
      0.3,
      1,
      0,
      0,
      true,
    );
    for (const [z0, z1] of [[-0.2, -0.045], [0.045, 0.2]]) {
      macon.quad(
        V[1][0],
        0.1,
        z0,
        V[1][0],
        0.1,
        z1,
        V[1][0],
        0.52,
        z1,
        V[1][0],
        0.52,
        z0,
        1,
        0,
        0,
        0,
        true,
      );
    }

    macon.quad(
      V[1][0],
      0.405,
      -0.05,
      V[1][0],
      0.405,
      0.05,
      V[1][0],
      0.52,
      0.05,
      V[1][0],
      0.52,
      -0.05,
      1,
      0,
      0,
      0,
      true,
    );
    macon.quad(
      V[1][0],
      0.1,
      -0.05,
      V[1][0],
      0.1,
      0.05,
      V[1][0],
      0.315,
      0.05,
      V[1][0],
      0.315,
      -0.05,
      1,
      0,
      0,
      0,
      true,
    );
    /* les gueules des soufflets, à l'opposé */
    for (const s of [-1, 1]) {
      macon.stone(1, WM.EARTH);
      macon.rn = 210;
      pole(macon, [-0.86, 0.36, s * 0.34], [-1.12, 0.4, s * 0.46], 0.12, 0.085, 1, WM.EARTH, 10);
    }
  }));
/** Bouchon d'argile, au bout du nez. */
const bouchonGeo = () =>
  (GEO.bo ||= forge(9108, (macon) => {
    macon.stone(1, WM.EARTH);
    macon.rn = 230;
    pole(macon, [-0.02, 0, 0], [0.045, 0, 0], 0.058, 0.04, 1, WM.EARTH, 10);
  }));
/**
 * Rigole de terre, du nez du four à l'entonnoir. longueur : longueur ; y0, y1 : fond au départ et à
 * l'arrivée.
 */
const rigole = (longueur, y0, y1) =>
  forge(9109, (macon) => {
    macon.stone(1, WM.EARTH);
    macon.rn = 60;
    const nombre = 9;
    const liste = [
      [-0.27, null], [-0.15, 0.075], [-0.078, 0.08], [-0.056, 0], [0.056, 0], [0.078, 0.08],
      [0.15, 0.075], [0.27, null],
    ];
    const P = (i, j) => {
      const u = i / nombre;
      const x = u * longueur;
      const [z, h] = liste[j];
      return [x, h === null ? -0.03 : lerp(y0, y1, u) + h, z * (1 + 0.06 * sin(i * 2.3 + j))];
    };

    for (let i = 0; i < nombre; i++) {
      for (let j = 0; j < liste.length - 1; j++) {
        const p = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)];
        const A = p[1].map((x, rang) => x - p[0][rang]);
        const B = p[3].map((x, rang) => x - p[0][rang]);
        const N = [B[1] * A[2] - B[2] * A[1], B[2] * A[0] - B[0] * A[2], B[0] * A[1] - B[1] * A[0]];
        const sens = N[1] < 0 ? -1 : 1;
        macon.rn = 60;
        macon.quad(
          ...p[0],
          ...p[1],
          ...p[2],
          ...p[3],
          N[0] * sens,
          N[1] * sens,
          N[2] * sens,
          0,
          true,
        );
      }
    }
  });
/** Matière liquide : elle éclaire sans être éclairée. uK : front (0..1) ; uF : force. */
const liquide = (u) =>
  litMaterial({
    name: 'coulee',
    side: THREE.DoubleSide,
    uniforms: { tNoise: TX.noise, ...u },
    vert: /* glsl */ `
in vec3 position, normal;
in vec2 uv;
out vec3 vP, vN;
out vec2 vU;
void main() {
  vec4 w = modelMatrix*vec4(position, 1.);
  vP = w.xyz;
  vN = mat3(modelMatrix)*normal;
  vU = uv;
  gl_Position = projectionMatrix*viewMatrix*w;
}
`,
    depthFrag: `in vec2 vU;uniform vec4 uK;void main(){if(vU.x>uK.x||vU.x<uK.y)discard;oCol=vec4(1.);}`,
    frag: /* glsl */ `
in vec3 vP, vN;
in vec2 vU;
uniform sampler2D tNoise;
uniform vec4 uK;
void main() {
  if (vU.x>uK.x||vU.x<uK.y)discard;
  float t = uTime*uK.w;
  vec4 n = texture(tNoise, vec2(vU.x*1.9-t*.55, vU.y*.35)), m = texture(tNoise, vec2(vU.x*5.3-t*1.1, vU.y*.9+.4));
  float b = abs(vU.y-.5)*2., c = smoothstep(.55, .80, n.x*.7+m.x*.45)*.72+smoothstep(.72, 1., b)*.35, h = clamp(1.05-c, 0., 1.);
  h = mix(h, 1., smoothstep(.10, 0., uK.x-vU.x)*step(uK.x, .999)*.5);
  vec3 e = mix(vec3(.85, .10, .012), mix(vec3(1., .36, .05), vec3(1., .72, .30), smoothstep(.55, 1., h)), smoothstep(.10, .65, h))*mix(.7, 11., h*h)*uK.z;
  e = applyFog(e, vP);
  oCol = vec4(e, 0.);
}
`,
  });
const nappe = (longueur, y) => {
  /* ruban posé au fond de la rigole */ const planeGeometry = new THREE.PlaneGeometry(1, 1, 24, 2);
  const position = planeGeometry.attributes.position;
  const U = planeGeometry.attributes.uv;
  const normal = planeGeometry.attributes.normal;
  for (let i = 0; i < position.count; i++) {
    const u = U.getX(i);
    const v = U.getY(i);
    position.setXYZ(i, u * longueur, y(u) + 0.024 + 0.012 * sin(v * PI), (v - 0.5) * 0.118);
    normal.setXYZ(i, 0, 1, 0);
  }

  planeGeometry.computeBoundingSphere();
  return planeGeometry;
};

const disque = (r) => {
  const circleGeometry = new THREE.CircleGeometry(r, 20);
  circleGeometry.rotateX(-PI / 2);
  const U = circleGeometry.attributes.uv;
  for (let i = 0; i < U.count; i++) {
    U.setX(i, U.getX(i) * 0.5);
  }

  circleGeometry.computeBoundingSphere();
  return circleGeometry;
};

export class Four {
  /** (x, z) : le four ; (px, pz) : l'entonnoir du moule ; y1 : sa hauteur au-dessus du sol. */
  constructor(recit, x, z, px, pz, y1 = SAILLIE, R = 0.95) {
    const angle = (this.a = atan2(-(pz - z), px - x));
    const distance = hypot(px - x, pz - z);
    const L = (this.L = distance - 1.12 - 0.02);
    Object.assign(this, { Q: recit, monde: recit.monde, x, z, px, pz, y1 });
    this.f = recit.chose(fourGeo(), freeCraft()).pose(x, GND, z, angle);
    this.f.d = [1.3, 1, 1.3];
    this.N = [x + cos(angle) * 1.14, GND + 0.36, z - sin(angle) * 1.14];
    this.b = recit.chose(bouchonGeo(), freeCraft()).pose(...this.N, angle);
    this.r = recit
      .chose(rigole(L, 0.29, y1 + 0.05), freeCraft())
      .pose(this.N[0], GND, this.N[2], angle);
    this.uC = { value: new THREE.Vector4(0, 0, 1, 1) };
    this.n = recit
      .chose(
        nappe(L + 0.06, (u) => lerp(0.29, y1 + 0.05, u)),
        liquide({ uK: this.uC }),
      )
      .pose(this.N[0], GND, this.N[2], angle)
      .montre(false);
    this.uJ = { value: new THREE.Vector4(1, 0, 1, 1.6) };
    const j = new THREE.CylinderGeometry(0.034, 0.024, 0.24, 9, 4, true);
    {
      const U = j.attributes.uv;
      for (let i = 0; i < U.count; i++) {
        U.setXY(i, 1 - U.getY(i), U.getX(i));
      }

      j.computeBoundingSphere();
    }

    this.j = recit
      .chose(j, liquide({ uK: this.uJ }))
      .montre(false)
      .pose(px, GND + y1 - 0.05, pz);
    this.uE = { value: new THREE.Vector4(1, 0, 1, 0.12) };
    this.e = [
      recit.chose(disque(0.112), liquide({ uK: this.uE })),
      ...[-1, 1].map(() => recit.chose(disque(0.028), liquide({ uK: this.uE }))),
    ];
    for (const e of this.e) {
      e.montre(false);
    }

    this.R = R;
    this.am = 0;
    this.vert = 0;
    this.feu = 0;
  }

  /** Le feu au gueulard. v : sa vigueur ; vert : combien de flammes ont verdi. */
  flammes(v = 1, vert = 0) {
    const liste = [];
    for (let i = 0; i < 7; i++) {
      const angle = i * 2.4 + 1;
      const rayon = i ? 0.3 : 0;
      liste.push([
        this.x + cos(angle) * rayon,
        GND + 1.2,
        this.z + sin(angle) * rayon,
        (0.36 + 0.17 * ((i * 5) % 3)) * v * (i >= 7 - vert || (vert && i === 0) ? -1 : 1),
        i ? 0 : 6.5 * v,
      ]);
    }

    this.monde.brasier = liste;
    this.monde.tf = 0;
    return this;
  }

  /** Un point près du trou de coulée : u le long de la rigole, y au-dessus du sol, v de côté. */
  au(u, y, v) {
    const cosinus = cos(this.a);
    const sinus = sin(this.a);
    const N = this.N;
    return [N[0] + cosinus * u + sinus * v, GND + y, N[2] - sinus * u + cosinus * v];
  }

  /**
   * Avance du bronze : k le long de la rigole (0..1), q sa queue ; jet : il tombe ; force : sa
   * lumière.
   */
  coule(k, q = 0, jet = 0, force = 1) {
    this.uC.value.set(k, q, force, 1);
    this.n.montre(k > q);
    this.j.montre(jet > 0.5);
    this.uJ.value.z = force;
    return this;
  }

  /**
   * Le métal qui remonte dans l'entonnoir et les évents. h : 0 au fond, 1 à ras. am : angle du
   * moule.
   */
  monte(h, force = 1) {
    const s = this.R * 0.34;
    const cosinus = cos(this.am);
    const n = sin(this.am);
    this.e.forEach((element, i) => {
      const x = i === 0 ? 0 : i === 1 ? -s : s;
      element
        .montre(h > 0.02)
        .pose(
          this.px + cosinus * x,
          GND + this.y1 - (i ? 0.09 : 0.13) * (1 - h) + 0.004,
          this.pz - n * x,
        );
    });
    this.uE.value.z = force;
    return this;
  }
}
/** Portique à deux fourches, pour pendre les trois barres. */
export const fourches = (l = 1.3, h = 1.34) =>
  forge(9110, (macon) => {
    for (const s of [-1, 1]) {
      pole(
        macon,
        [(s * l) / 2, -0.12, 0],
        [(s * l) / 2 - s * 0.02, h, 0],
        0.024,
        0.019,
        1,
        WM.BARK,
        7,
      );
      pole(
        macon,
        [(s * l) / 2 - s * 0.015, h - 0.1, 0],
        [(s * l) / 2 + s * 0.06, h + 0.1, 0.015],
        0.014,
        0.009,
        1,
        WM.BARK,
        6,
      );
      pole(
        macon,
        [(s * l) / 2 - s * 0.02, h - 0.06, 0],
        [(s * l) / 2 - s * 0.09, h + 0.09, -0.01],
        0.013,
        0.008,
        1,
        WM.BARK,
        6,
      );
      pole(
        macon,
        [(s * l) / 2, 0.0, 0.3],
        [(s * l) / 2 - s * 0.01, h * 0.62, 0.02],
        0.017,
        0.013,
        1,
        WM.BARK,
        6,
      );
    }

    pole(
      macon,
      [-l / 2 - 0.16, h + 0.022, 0],
      [l / 2 + 0.2, h + 0.01, 0],
      0.018,
      0.014,
      1,
      WM.BARK,
      7,
    );
    for (const x of [-0.4, 0, 0.4]) {
      pole(macon, [x, h + 0.03, 0.017], [x, h - 0.1, 0.004], 0.0045, 0.0045, 1, WM.ROPE, 5);
      pole(macon, [x, h + 0.03, -0.017], [x, h - 0.1, -0.004], 0.0045, 0.0045, 1, WM.ROPE, 5);
    }
  });
/**
 * Le bâti d'une paire de grands soufflets : deux semelles, quatre pieds, et la perche où se tient
 * l'homme. L'origine est au bout du four, +x s'en éloigne.
 */
export const bati = () =>
  (GEO.bt ||= forge(9120, (macon) => {
    for (const x of [0.3, 1.42]) {
      beam(macon, [x, 0.33, -0.86], [x, 0.33, 0.86], 0.11, 0.1, 1);
      for (const s of [-1, 1]) {
        beam(macon, [x, -0.02, s * 0.7], [x, 0.3, s * 0.7], 0.1, 0.1, 1);
      }
    }

    for (const s of [-1, 1]) {
      pole(macon, [0.76, -0.05, s * 0.94], [0.74, 1.98, s * 0.9], 0.045, 0.036, 1, WM.BARK, 8);
      pole(macon, [0.2, -0.05, s * 0.94], [0.74, 1.4, s * 0.92], 0.03, 0.026, 1, WM.BARK, 7);
    }

    pole(macon, [0.74, 1.8, -1.06], [0.74, 1.8, 1.06], 0.034, 0.03, 1, WM.BARK, 8);
  }));
/**
 * Portique de levage : deux chevalets, une poutre, et les fers qui tiennent la cloche par ses
 * anses. La bouche pend à `PEND` du sol ; la poutre est le long de x.
 */
export const PEND = 0.62;
export const portique = (R) =>
  (GEO['po' + R] ||= forge(9121, (macon) => {
    const H = PEND + 2.22 * R + 0.16;
    const W = 1.12 * R + 0.52;
    for (const s of [-1, 1]) {
      for (const q of [-1, 1]) {
        beam(macon, [s * W, -0.05, q * 0.98], [s * (W - 0.06), H + 0.02, q * 0.07], 0.15, 0.15, 1);
      }

      beam(
        macon,
        [s * (W - 0.02), H * 0.38, -0.66],
        [s * (W - 0.02), H * 0.38, 0.66],
        0.09,
        0.11,
        1,
      );
      beam(macon, [s * W, H * 0.62, 0], [s * (W - 0.85), H + 0.02, 0], 0.09, 0.09, 1);
    }

    beam(macon, [-W - 0.34, H + 0.1, 0], [W + 0.34, H + 0.1, 0], 0.22, 0.2, 1);
    for (const q of [-1, 1]) {
      macon.stone(1, WM.IRON);
      macon.box(
        -0.028,
        0.028,
        PEND + 2.02 * R,
        H + 0.22,
        q * 0.115 - 0.01,
        q * 0.115 + 0.01,
        [0, 0, 0, 0, 0, 0],
      );
    }

    macon.stone(1, WM.IRON);
    macon.box(-0.028, 0.028, H + 0.205, H + 0.225, -0.125, 0.125, [0, 0, 0, 0, 0, 0]);
    pole(
      macon,
      [0, PEND + 2.05 * R, -0.17],
      [0, PEND + 2.05 * R, 0.17],
      0.022,
      0.022,
      1,
      WM.IRON,
      8,
    );
  }));
/** Une plaque de terre brûlée, de taille un. */
export const plaqueBrulee = () =>
  (GEO.pb ||= forge(9122, (macon) => {
    macon.stone(1, WM.EARTH);
    macon.rn = 24;
    macon.box(-0.5, 0.42, 0, 0.16, -0.38, 0.5, [0, 0, 0, 0, 0, 0]);
  }));
/** La cloche brisée : huit morceaux qui tombent chacun de leur côté. */
export class Brisee {
  constructor(recit, c, options = {}) {
    this.Q = recit;
    this.c = c;
    const R = c.R;
    this.L = ECLATS.map(([u0, u1, v0, v1], i) => {
      const e = recit.suit(eclat(recit.monde, R, i, options));
      const u = (u0 + u1) / 2;
      const haut = i > 4;
      return {
        e,
        u,
        vm: (v0 + v1) / 2,
        haut,
        d: (haut ? 0.25 : 0.55) + (0.25 * ((i * 7) % 5)) / 5,
        sp: [0.9, -0.6, 1.4, -1.1, 0.5, 2.2, -1.8, 1.2][i],
      };
    });
    for (const { e } of this.L) {
      e.montre(false);
    }
  }

  tombe(s = 0.75) {
    const { Q: recit, c } = this;
    const R = c.R;
    const p0 = [c.x, c.y, c.z];
    const a = c.a;
    c.montre(false);
    const vecteur3 = new THREE.Vector3();
    const q0 = new THREE.Quaternion();
    const qr = new THREE.Quaternion();
    const vecteur4 = new THREE.Vector3();
    return recit.anime(
      s,
      (avancee) => {
        for (const { e, u, vm, haut, d, sp } of this.L) {
          const angle = u * TAU - a;
          const cosinus = cos(angle);
          const cz = sin(angle);
          const h = vm * 1.8 * R;
          const rayon0 = rayonA(vm * 1.8) * R;
          const y0 = p0[1] + h;
          const y1 = GND + (haut ? 0.2 : 0.12) + 0.05;
          const t = min(1, avancee * (1 + 0.25 * (1 - vm)));
          const y = lerp(y0, y1, t * t);
          const rr = rayon0 + d * avancee;
          const an = (((haut ? 1.35 : 1.15) * PI) / 2) * t;
          vecteur4.set(-cz, 0, cosinus); // il bascule vers le dehors
          qr.setFromAxisAngle(vecteur4, -an);
          q0.setFromAxisAngle(HAUTE, -0 + a + sp * 0.25 * t);
          q0.premultiply(qr);
          vecteur3.set(cos(u * TAU) * rayon0, h, sin(u * TAU) * rayon0).applyQuaternion(q0);
          e.montre(true).oriente(
            p0[0] + cosinus * rr - vecteur3.x,
            y - vecteur3.y,
            p0[2] + cz * rr - vecteur3.z,
            q0,
          );
        }
      },
      false,
    );
  }
}
const HAUTE = new THREE.Vector3(0, 1, 0);
/** Traîneau de chêne qui porte la cloche. */
export const traineau = (R) =>
  forge(9111, (macon) => {
    for (const s of [-1, 1]) {
      macon.stone(1, WM.OAK);
      beam(macon, [-1.55 * R, 0.1, s * 0.58 * R], [1.75 * R, 0.1, s * 0.58 * R], 0.16, 0.2, 1);
      beam(macon, [1.75 * R, 0.1, s * 0.58 * R], [2.05 * R, 0.3, s * 0.58 * R], 0.15, 0.17, 1);
    }

    for (const x of [-1.2, -0.45, 0.45, 1.2]) {
      macon.stone(1, WM.OAK);
      beam(macon, [x * R, 0.245, -0.92 * R], [x * R, 0.245, 0.92 * R], 0.17, 0.1, 1);
    }
  });
/**
 * Le joug : une grosse bille de chêne sanglée sur les anses, et ses deux tourillons. L'axe est à
 * l'origine, le long de z.
 */
export const joug = (R, l) =>
  forge(9112, (macon) => {
    macon.stone(1, WM.OAK);
    const w = 1.02 * R;
    const y0 = -0.06 * R;
    const y1 = 0.42 * R;
    const d = 0.19 * R;
    macon.box(-d, d, y0, y1, -w, w, [0, 0, 0, 0, 0, 0]);
    for (const s of [-1, 1]) {
      macon.stone(1, WM.OAK);
      macon.box(
        -d * 0.8,
        d * 0.8,
        y1,
        y1 + 0.16 * R,
        s > 0 ? 0.18 * R : -0.62 * R,
        s > 0 ? 0.62 * R : -0.18 * R,
        [0, 0, 0, 0, 0, 0],
      );
      pole(macon, [0, 0, s * w * 0.92], [0, 0, s * l], 0.04, 0.034, 1, WM.IRON, 10);
      macon.stone(1, WM.IRON);
      macon.box(
        -d - 0.012,
        d + 0.012,
        y0 - 0.012,
        y1 + 0.012,
        s * w * 0.9 - 0.035,
        s * w * 0.9 + 0.035,
        [0, 0, 0, 0, 0, 0],
      );
      for (const z of [0.24 * R, 0.1 * R]) {
        macon.stone(1, WM.IRON);
        macon.box(
          -d - 0.014,
          d + 0.014,
          -0.3 * R,
          y1 + 0.014,
          s * z - 0.02,
          s * z + 0.02,
          [0, 0, 0, 0, 0, 0],
        );
      }
    }
  });
/** Bras de sonnerie : un long levier de frêne au bout du joug, où s'attache la corde. */
export const bras = (R, z, l) =>
  forge(9113, (macon) => {
    beam(macon, [-0.3, 0.1 * R, z], [l, 0.1 * R, z], 0.075, 0.1, 1);
    beam(macon, [0.3, 0.12 * R, z], [0, 0.52 * R, z], 0.06, 0.07, 1);
  });
/** Battant de fer, pendu sous l'axe : l, longueur. */
export const battant = (R, l) =>
  forge(9114, (macon) => {
    pole(
      macon,
      [0, 0, 0],
      [0, -l + 0.1 * R, 0],
      0.02 * R + 0.008,
      0.034 * R + 0.008,
      1,
      WM.IRON,
      9,
    );
    macon.stone(1, WM.IRON);
    macon.lathe(
      0,
      0,
      [
        st([
          [0.02 * R, -l - 0.2 * R], [0.045 * R, -l - 0.13 * R], [0.05 * R, -l - 0.08 * R],
          [0.105 * R, -l], [0.085 * R, -l + 0.09 * R], [0.036 * R, -l + 0.15 * R],
        ]),
      ],
      { n: 14, g: 0 },
    );
  });
/** Cloche dans son joug : elle balance avec lui, le battant suit à son heure. */
export class Volante {
  /** (x, y, z) : l'axe ; a : cap (l'axe des tourillons est le long du z local). */
  constructor(recit, c, x, y, z, a = 0, options = {}) {
    const R = c.R;
    Object.assign(this, { c, x, y, z, a, R, th: 0, tb: 0 });
    this.j = recit.chose(joug(R, options.l ?? 1.4 * R), freeCraft());
    this.l = 1.52 * R;
    this.b = recit.chose(battant(R, this.l), freeCraft());
    if (options.bras) {
      this.k = recit.chose(bras(R, options.bz ?? 1.18 * R, options.bras), freeCraft());
    }

    this.bz = options.bz ?? 1.18 * R;
    this.bl = options.bras || 0;
    this.pose(0, 0);
  }

  /** angle : angle de la cloche ; tb : angle du battant, dans le monde. */
  pose(angle, tb = angle) {
    this.th = angle;
    this.tb = tb;
    const { x, y, z, a: angle2, R } = this;
    const cosinus = cos(angle2);
    const sinus = sin(angle2);
    const sinus2 = sin(angle);
    const cosinus2 = cos(angle);
    const at = (u, v) => [x + cosinus * u, y + v, z - sinus * u];
    this.j.pose(x, y, z, angle2, 0, angle);
    this.k?.pose(x, y, z, angle2, 0, angle);
    const o = at(sinus2 * AXE * R, -cosinus2 * AXE * R);
    this.c.pose(...o, angle2, 0, angle);
    const p = at(sinus2 * (AXE - 1.66) * R, -cosinus2 * (AXE - 1.66) * R);
    this.b.pose(...p, angle2, 0, tb);
    return this;
  }

  /** Bout du levier, où tire la corde. */
  bout() {
    const { x, y, z, a: angle, th: angle2, bl, bz, R } = this;
    const u = cos(angle2) * bl - sin(angle2) * 0.1 * R;
    const v = sin(angle2) * bl + cos(angle2) * 0.1 * R;
    return [x + cos(angle) * u + sin(angle) * bz, y + v, z - sin(angle) * u + cos(angle) * bz];
  }
}
/** Petit gibet dressé sur la brouette du fondeur : deux cloches d'essai y pendent. */
export const gibet = () =>
  (GEO.gi ||= forge(9117, (macon) => {
    for (const x of [-0.36, 0.52]) {
      macon.stone(1, WM.OAK);
      beam(macon, [x, 0.46, 0], [x, 1.3, 0], 0.055, 0.055, 1);
      for (const s of [-1, 1]) {
        beam(macon, [x, 0.5, s * 0.24], [x, 0.84, s * 0.02], 0.034, 0.034, 1);
      }
    }

    beam(macon, [-0.46, 1.32, 0], [0.62, 1.32, 0], 0.065, 0.06, 1);
    macon.stone(1, WM.IRON);
    for (const [x, r] of [[-0.16, 0.11], [0.2, 0.19]]) {
      macon.box(x - 0.03, x + 0.03, 1.285, 1.36, -0.04, 0.04, [0, 0, 0, 0, 0, 0]);
      pole(macon, [x, 1.29, 0], [x, 1.29 - 0.05 - 0.2 * r, 0], 0.007, 0.007, 1, WM.IRON, 6);
    }
  }));
/**
 * Où pendent les deux cloches du gibet : [x le long de la brouette, hauteur de la bouche, rayon].
 */
export const PENDUES = [0.11, 0.19].map((r, i) => [i ? 0.2 : -0.16, 1.29 - 0.05 - 2.14 * r, r]);

// ── La cage de bois, dans la tour ────────────────────────────────────────────
/** Demi-longueur des sablières (il reste un doigt jusqu'au mur), demi-écart des deux chevalets. */
export const CAGE = 5.413;
export const ECART = 1.36;
export const hautAxe = (R) => 1.06 + 2.12 * R;
/**
 * Un coin de chêne, la pointe en bas : il entre entre la poutre et le mur. Origine : la pointe, au
 * milieu.
 */
export const coinDebout = () =>
  (GEO.cd9 ||= forge(9117, (macon) => {
    macon.stone(1, WM.OAK);
    const w = 0.085;
    const h = 0.36;
    const a = 0.01;
    const c = 0.038;
    macon.quad(-a, 0, w, a, 0, w, c, h, w, -c, h, w, 0, 0, 1, 0);
    macon.quad(a, 0, -w, -a, 0, -w, -c, h, -w, c, h, -w, 0, 0, -1, 0);
    macon.quad(a, 0, w, a, 0, -w, c, h, -w, c, h, w, 1, -0.08, 0, 0);
    macon.quad(-a, 0, -w, -a, 0, w, -c, h, w, -c, h, -w, -1, -0.08, 0, 0);
    macon.tint = 2;
    macon.quad(-c, h, w, c, h, w, c, h, -w, -c, h, -w, 0, 1, 0, 0);
    macon.tint = 0;
  }));
/**
 * H : hauteur de l'axe au-dessus du plancher. Origine : l'axe de la tour, au niveau du plancher.
 */
export const cage = (H) =>
  (GEO['cg' + H] ||= forge(9116, (macon) => {
    const X = 5.34;
    const nombre = 34;
    const w = (2 * X) / nombre;
    for (let i = 0; i < nombre; i++) {
      macon.stone(1, WM.OAK);
      macon.tint = i % 4 === 1 ? 1 : 0;
      const x = -X + i * w;
      macon.box(x + 0.007, x + w - 0.007, -0.08, ((i * 7) % 5) * 0.0025, -X, X, [0, 0, 0, 0, 0, 0]);
    }

    macon.tint = 0;
    for (const z of [-ECART, ECART]) {
      const sens = z > 0 ? 1 : -1;
      beam(macon, [-CAGE, 0.16, z], [CAGE, 0.16, z], 0.3, 0.32, 1);
      for (const s of [-1, 1]) {
        beam(macon, [s * 2.35, 0.28, z], [s * 0.19, H - 0.3, z], 0.22, 0.24, 1);
        beam(macon, [s * 3.6, 0.28, z], [s * 1.02, H * 0.6, z], 0.15, 0.17, 1);
      }

      beam(
        macon,
        [-1.62, 0.28 + (H - 0.58) * 0.36, z],
        [1.62, 0.28 + (H - 0.58) * 0.36, z],
        0.16,
        0.2,
        1,
      );
      beam(macon, [-0.52, H - 0.19, z], [0.52, H - 0.19, z], 0.3, 0.26, 1);
      beam(macon, [0, 0.3, z], [0, H - 0.3, z], 0.17, 0.2, 1);
      for (const s of [-1, 1]) {
        beam(
          macon,
          [s * 0.34, 0.26, z + sens * 1.75],
          [s * 0.3, H - 0.36, z + sens * 0.12],
          0.15,
          0.15,
          1,
        );
      }

      macon.stone(1, WM.IRON);
      macon.box(-0.1, 0.1, H - 0.065, H - 0.034, z - 0.1, z + 0.1, [0, 0, 0, 0, 0, 0]);
      for (const s of [-1, 1]) {
        macon.stone(1, WM.IRON);
        macon.box(
          s * 0.075 - 0.02,
          s * 0.075 + 0.02,
          H - 0.06,
          H + 0.055,
          z - 0.085,
          z + 0.085,
          [0, 0, 0, 0, 0, 0],
        );
      }
    }

    for (const x of [-4.55, 4.55]) {
      beam(macon, [x, 0.15, -CAGE], [x, 0.15, CAGE], 0.26, 0.28, 1);
    }

    for (const s of [-1, 1]) {
      beam(macon, [-1.4, 0.13, s * (ECART + 1.8)], [1.4, 0.13, s * (ECART + 1.8)], 0.24, 0.26, 1);
    }
  }));
/**
 * La potence du beffroi : deux poutres sorties par la baie, et la poulie au bout. longueur : de
 * l'axe de la corde au nu du mur.
 */
export const potenceB = (longueur) =>
  (GEO['pb' + longueur] ||= forge(9118, (macon) => {
    for (const s of [-1, 1]) {
      beam(macon, [-0.55, 0, s * 0.24], [longueur + 4.2, 0, s * 0.24], 0.2, 0.28, 1);
      beam(
        macon,
        [longueur * 0.42, -0.1, s * 0.24],
        [longueur + 0.35, -2.05, s * 0.24],
        0.15,
        0.17,
        1,
      );
    }

    beam(macon, [-0.34, 0.2, -0.42], [-0.34, 0.2, 0.42], 0.14, 0.12, 1);
    beam(macon, [longueur + 0.45, -2.12, -1.05], [longueur + 0.45, -2.12, 1.05], 0.2, 0.18, 1);
    beam(macon, [longueur + 1.6, 0.22, -1.9], [longueur + 1.6, 0.22, 1.9], 0.18, 0.16, 1);
    macon.stone(1, WM.OAK);
    pole(macon, [0, -0.12, -0.05], [0, -0.12, 0.05], 0.24, 0.24, 1, WM.OAK, 20);
    pole(macon, [0, -0.12, -0.3], [0, -0.12, 0.3], 0.026, 0.026, 1, WM.IRON, 7);
  }));
void abs;
void round;
void eclat;
