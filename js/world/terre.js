import * as THREE from 'three';
import { litMaterial } from '../gfx/pipeline.js';
import { T as TX, S as SAISON } from '../gfx/materials.js';
import { Mason, frame } from '../arch/builder.js';
import { clamp, lerp, rng, noise2, smooth } from '../core/util.js';
import { DIG, GND } from './terrain.js';
import { Pool, VERT as V_LOT, VFREE } from './pool.js';
import { WM } from './works.js';
import { MOTTES } from './mottes.js';
const { PI, sin, cos, abs, min, max, hypot, floor, ceil, round, sqrt, log, exp, cbrt, atan2 } =
  Math;

// La terre qu'on creuse à la main. La fosse est faite de mottes, toutes de formes différentes et
// sans une ligne droite (mottes.js) : un coup de bêche
// en ôte une, sur l'épaisseur d'un fer. On va lit par lit, jusqu'au gravier. Entre-temps, le fond
// garde les bosses de la bêche.
// La terre sortie fait un seul tas, rond, qui monte avec elle.
// Tout tient dans deux nombres : combien de lits on a ôtés à chaque endroit, et combien de mottes
// on a versées sur le tas.
const C = 0.05;
/** Le contour de la fosse, vu d'en haut (un polygone sans creux), et ses lits. */
export const FOSSE = {
  B: [
    [42.1, -4.2], [44.57, -4.2], [46.17, -3.68], [47.82, -1.41], [47.82, 1.41], [46.17, 3.68],
    [44.57, 4.2], [42.1, 4.2],
  ],
  x0: 42.1,
  z0: -4.2,
  lits: 4,
  h: 0.27,
  rampe: { x: 43.15, w: 0.62, z: 4.2, l: 2.6 },
  tas: [46.9, 9.0],
  pente: 0.65,
  foison: 0.44,
};
const F = FOSSE;
const BORD = F.B.map((p, i) => {
  const q = F.B[(i + 1) % F.B.length];
  const dx = q[0] - p[0];
  const dz = q[1] - p[1];
  const distance = hypot(dx, dz);
  return [dz / distance, -dx / distance, -(p[0] * dz - p[1] * dx) / distance];
});
/** Distance au bord de la fosse : négative au-dedans. */
export const auBord = (x, z) => {
  let d = -1e9;
  for (const b of BORD) {
    d = max(d, b[0] * x + b[1] * z + b[2]);
  }

  return d;
};

/** Les mottes d'un lit : leur milieu. e : ce qui les sépare, à peu près. */
const CASES = [];
for (let i = 0; i < MOTTES.length; i += 2) {
  CASES.push([42 + MOTTES[i] / 100, MOTTES[i + 1] / 100 - 4.2]);
}

const nombre = CASES.length;
const E = 0.43;
/** La motte la plus proche d'un point, lue dans une table au pas de 6 cm. */
const OX = 100;
const OZ = 146;
const octets = new Uint8Array(OX * OZ);
for (let j = 0; j < OZ; j++) {
  for (let i = 0; i < OX; i++) {
    const x = F.x0 - 0.1 + i * 0.06;
    const z = F.z0 - 0.1 + j * 0.06;
    let b = 0;
    let bd = 1e9;
    for (let k = 0; k < nombre; k++) {
      const c = CASES[k];
      const d = (c[0] - x) ** 2 + (c[1] - z) ** 2;
      if (d < bd) {
        bd = d;
        b = k;
      }
    }

    octets[j * OX + i] = b;
  }
}

const pres = (x, z) =>
  octets[
    clamp(round((z - F.z0 + 0.1) / 0.06), 0, OZ - 1) * OX +
      clamp(round((x - F.x0 + 0.1) / 0.06), 0, OX - 1)
  ];
const VOIS = CASES.map((a, i) =>
  CASES.map((c, rang) => [hypot(c[0] - a[0], c[1] - a[1]), rang])
    .filter(([d, k]) => k !== i && d < 0.6)
    .sort((premier, second) => premier[0] - second[0])
    .map((q) => q[1]),
);
/** Les mottes au débouché de la rampe : elle descend avec elles. */
const BAS = CASES.map((c, rang) => rang).filter(
  (k) => abs(CASES[k][0] - F.rampe.x) < F.rampe.w + 0.1 && CASES[k][1] > F.rampe.z - 0.75,
);
/**
 * Ce que la bêche laisse au fond d'une motte, entre deux lits : plus ou moins profond, et penché
 * d'un côté.
 */
const PENTE = (() => {
  const hasard = rng(90);
  const liste = [];
  for (let i = 0; i < nombre * F.lits; i++) {
    const angle = hasard() * 2 * PI;
    const p = 0.16 + 0.2 * hasard();
    liste.push([(hasard() - 0.5) * 0.085, cos(angle) * p, sin(angle) * p]);
  }

  return liste;
})();
/** Nombre de mottes dans toute la fosse, et volume d'une motte. */
export const NMOTTES = nombre * F.lits;
export const MOTTE = (41.55 / nombre) * F.h;

const VERT = /* glsl */ `
in vec3 position;
uniform sampler2D tDig;
uniform vec4 uCarre;
out vec3 vP;
void main() {
  float h = texelFetch(tDig, ivec2(position.xy), 0).r-.01;
  vP = vec3(uCarre.x+position.x*uCarre.z, ${GND.toFixed(2)}+h-.012, uCarre.y+position.y*uCarre.z);
  gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.);
}
`;
/** Mottes et cailloux posés sur la terre : pente (xy), hauteur, tirage. */
export const MIETTES = /* glsl */ `
vec4 miettes(vec2 p, float f, float dens) {
  vec2 q = p*f, ip = floor(q), fp = q-ip;
  vec4 r = vec4(0.);
  float ht = 0.;
  for (int y = -1; y<=1; y++)for(int x = -1; x<=1; x++) {
    vec2 g = vec2(x, y);
    float h = hash12(ip+g+f);
    if (h>dens)continue;
    vec2 v = fp-g-(hash22(ip+g+11.+f)*.8+.1);
    float rr = fract(h*37.), an = h*57., R = mix(.20, .56, rr*rr);
    vec2 e = mat2(cos(an), -sin(an), sin(an), cos(an))*v*vec2(1., 1.35);
    float th = atan(e.y, e.x), d = length(e)/(R*(1.+.17*sin(th*3.+h*90.)+.11*sin(th*5.+h*40.)));
    if (d<1.) {
      float z = sqrt(1.-d*d*.92)*R;
      if (z>ht) {
        ht = z;
        r = vec4(v/R*(.35+.95*d*d), z, fract(h*91.));
      }
    }
  }
  return r;
}
`;
const FRAG = /* glsl */ `
in vec3 vP;
uniform highp sampler2D tDig;
uniform sampler2D tNoise;
uniform vec4 uDigBox;
float H(vec2 p) {
  return textureLod(tDig, (p-uDigBox.xy)/uDigBox.zw, 0.).r-.01;
}
${MIETTES} void main() {
  vec2 p = vP.xz;
  float h = H(p), ds = length(cameraPosition-vP);
  vec3 V = (cameraPosition-vP)/ds;
  const float e = .032;
  float hx = H(p+vec2(e, 0.))-H(p-vec2(e, 0.)), hz = H(p+vec2(0., e))-H(p-vec2(0., e));
  vec3 Ng = normalize(vec3(-hx, 2.*e, -hz));
  float raide = smoothstep(.80, .42, Ng.y);
  float m1 = .25*(H(p+vec2(.12, .05))+H(p+vec2(-.05, .12))+H(p+vec2(-.12, -.05))+H(p+vec2(.05, -.12))), m2 = .25*(H(p+vec2(.36, -.14))+H(p+vec2(.14, .36))+H(p+vec2(-.36, .14))+H(p+vec2(-.14, -.36)));
  float ao = 1./(1.+max(0., m1-h)*5.+max(0., m2-h)*2.);
  // d'en haut pour le fond ; de côté, sur le plan le plus proche, pour les coupes : la terre ne s'étire nulle part
  vec4 n = texture(tNoise, p*.47), n2 = texture(tNoise, p*2.1), ff = texture(tNoise, p*8.3);
  float cote = step(abs(Ng.z), abs(Ng.x)), mur = smoothstep(.32, .68, raide+(n2.x-.5)*.5);
  vec2 uc = mix(p.xy, p.yx, cote);
  uc = vec2(uc.x+cote*3.3, vP.y);
  Ph g = photo(TERRE, p*.77), f = photo(TERRE, vec2(p.x*.80-p.y*.60, p.x*.60+p.y*.80)*2.1);
  f.n = vec2(.80*f.n.x+.60*f.n.y, -.60*f.n.x+.80*f.n.y);
  vec2 uv = p, ux = dFdx(p), uy = dFdy(p), yy = vec2(dFdx(vP.y), dFdy(vP.y));
  if (mur>.01) {
    vec2 cx = mix(ux.xy, ux.yx, cote), cy = mix(uy.xy, uy.yx, cote);
    cx.y = yy.x;
    cy.y = yy.y;
    Ph w = photoG(TERRE, uc*1.15, cx*1.15, cy*1.15);
    g.t = mix(g.t, w.t, mur);
    g.h = mix(g.h, w.h, mur);
    f.t = mix(f.t, vec3(1.), mur);
    if (mur>.5) {
      g.n = w.n*1.25;
      f.n = vec2(0.);
      ff = vec4(.5);
      ux = cx;
      uy = cy;
    }
  }
  float jete = smoothstep(.002, .022, h);
  // les lits : l'humus, la terre brune, l'argile, et le gravier tout au fond
  float s = max(0., -h)+(n.x-.5)*.05;
  vec3 hum = vec3(.118, .083, .050), bru = vec3(.265, .180, .102), arg = vec3(.41, .300, .175);
  vec3 a = mix(hum, bru, smoothstep(.09, .17, s));
  a = mix(a, arg, smoothstep(.40, .50, s+(n2.y-.5)*.05));
  a = mix(a, arg*vec3(1.10, 1.12, 1.16), smoothstep(.76, .84, s));
  float gra = smoothstep(.985, 1.03, s+(n2.x-.5)*.03);
  vec3 mel = mix(hum*1.12, bru, clamp(.30+(n.z-.5)*1.5+(n2.x-.5)*.9+h*.5, 0., 1.));
  a = mix(a, mel, jete);
  a *= 1.10*teinte(g, mix(.90, .62, raide))*teinte(f, .35)*(.92+.16*ff.x);
  ao *= mix(1., .62+.62*g.h, .8);
  // la bêche laisse une coupe lisse, un peu luisante, rayée par la lame ; la terre jetée fait des mottes
  float raie = sin(uc.x*46.+n.z*9.+n2.x*3.)*.5+.5;
  a *= 1.-.10*raie*mur*(1.-jete);
  vec3 N = bumpG(Ng, vP, ux, uy, g.n*mix(1.1, .95, mur)+f.n*.45+(ff.xz-.5)*.16, .95);
  float mie = .85*(1.-jete)*(1.-gra)*smoothstep(.06, .14, -h)*smoothstep(.55, .15, raide)*smoothstep(3.0, 1.9, ds)*smoothstep(.42, .60, n.w+(n2.z-.5)*.4), pr = smoothstep(13., 3., ds);
  if (pr>.01&&jete+gra+mie>.01) {
    vec4 c1 = miettes(p, mix(13., 17., gra), mix(mix(.75, .55, step(.01, mie)), .92, gra)*(1.-.6*raide)), c2 = jete+gra>.01?miettes(p+3.7, 34., .78):vec4(0.);
    float on = max(max(jete, gra), mie), k1 = step(.001, c1.z)*pr*on, k2 = step(.001, c2.z)*pr*on*(1.-k1*.5);
    N = normalize(N+vec3(c1.x, 0., c1.y)*k1*.95+vec3(c2.x, 0., c2.y)*k2*.62);
    vec3 cai = mix(vec3(.34, .31, .27), vec3(.60, .56, .48), c1.w)*(.85+.3*ff.y);
    cai = mix(cai, vec3(.46, .33, .22), step(.8, fract(c1.w*7.)));
    a = mix(a, mix(vec3(.36, .30, .21)*(.8+.4*ff.x), cai, k1), gra);
    a *= mix(1., .72+.60*c1.w, k1*.8*max(jete, mie))*mix(1., .78+.46*c2.w, k2*.7);
    float cr = 1.-.34*on*pr*(1.-k1)*(1.-k2);
    a *= cr;
    ao *= mix(1., cr, .6);
  }
  a = mix(a, a*.5, uSeason.y*.5*(1.-raide));
  Surf q;
  q.P = vP;
  q.N = N;
  q.Ng = Ng;
  q.V = V;
  q.alb = a;
  q.rough = mix(.96, .74, raide*(1.-jete));
  q.f0 = .03;
  q.metal = 0.;
  q.ao = ao;
  q.trans = 0.;
  q.emis = vec3(0.);
  vec4 c = shade(q);
  c.rgb = applyFog(c.rgb, vP);
  oCol = c;
}
`;

// La même terre, détachée : mottes qui volent, motte sur la bêche, terre d'un panier. vE porte la
// place dans l'objet, pour que le grain bouge avec lui.
const FRAG_M = /* glsl */ `
in vec3 vP, vN;
in vec4 vE;
flat in vec4 vI;
in float vA;
uniform sampler2D tNoise;
void main() {
  vec3 V = normalize(cameraPosition-vP), Ng = normalize(vN);
  vec3 o = vE.xyz+vI.x*3.7;
  vec2 uv = vec2(o.x+o.y*.7, o.z-o.y*.6)*vE.w*.25;
  vec4 n = texture(tNoise, uv*.9), f = grain(TERRE, uv*2.2), ff = texture(tNoise, uv*9.);
  vec3 hum = vec3(.118, .083, .050), bru = vec3(.265, .180, .102);
  vec3 a = mix(hum*1.12, bru, clamp(.34+(n.z-.5)*1.4+(vI.x-.5)*.9, 0., 1.));
  a *= (.30+.78*f.w)*(.78+.36*ff.x);
  vec3 N = normalize(Ng+vec3(ff.x-.5, ff.y-.5, ff.z-.5)*.95+vec3(f.x-.5, 0., f.y-.5)*.55);
  Surf q;
  q.P = vP;
  q.N = N;
  q.Ng = Ng;
  q.V = V;
  q.alb = a;
  q.rough = .96;
  q.f0 = .03;
  q.metal = 0.;
  q.ao = .62+.38*smoothstep(-.7, .5, Ng.y);
  q.trans = 0.;
  q.emis = vec3(0.);
  vec4 c = shade(q);
  c.rgb = applyFog(c.rgb, vP);
  oCol = c;
}
`;
const matM = (vert) =>
  litMaterial({
    name: 'motte',
    vert,
    frag: FRAG_M,
    uniforms: { tNoise: TX.noise },
    side: THREE.DoubleSide,
  });
let mLibre = null;
export const terreLibre = () => (mLibre ||= matM(VFREE));

/**
 * Ajoute à un maillage une boule de terre cabossée. a, b, c : ses demi-tailles ; gr : grosseur du
 * grain.
 */
export function boule(M, X, Y, Z, a, b, c, seed, n, m, plat = -2, gr = 1) {
  M.stone(1, WM.EARTH);
  const R = (x, y, z) =>
    0.84 +
    0.3 * noise2(x * 1.7 + seed * 3.1, z * 1.7 + y * 2.3) +
    0.16 * noise2(x * 4.1 + y * 3, z * 4.1 + seed);
  const P = (i, j) => {
    const t = ((i % n) / n) * 2 * PI;
    const q = (j / m) * PI;
    const x = sin(q) * cos(t);
    const y = cos(q);
    const z = sin(q) * sin(t);
    const r = R(x, y, z);
    return [x * r * a, max(plat, y * r) * b, z * r * c];
  };

  const liste = [];
  for (let j = 0; j <= m; j++) {
    const liste2 = [];
    for (let i = 0; i <= n; i++) {
      const p = P(i, j);
      const q = P(i + 1, j);
      const r = P(i, min(m, j + 1));
      const s = P(i + n - 1, j);
      const t = P(i, max(0, j - 1));
      const u = [q[0] - s[0], q[1] - s[1], q[2] - s[2]];
      const v = [r[0] - t[0], r[1] - t[1], r[2] - t[2]];
      let N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      let k = hypot(...N);
      if (k < 1e-7 || j === 0 || j === m) {
        N = [0, j ? -1 : 1, 0];
        k = 1;
      }

      if (N[0] * p[0] + N[1] * p[1] + N[2] * p[2] < 0) {
        k = -k;
      }

      liste2.push(
        M.v(
          X + p[0],
          Y + p[1],
          Z + p[2],
          N[0] / k,
          N[1] / k,
          N[2] / k,
          clamp((p[0] / a) * 0.9 + 1.6, 0, 3.9),
          clamp((p[1] / b) * 0.9 + 1.6, 0, 3.9),
          clamp((p[2] / c) * 0.9 + 1.6, 0, 3.9),
          gr,
        ),
      );
    }

    liste.push(liste2);
  }

  for (let j = 0; j < m; j++) {
    for (let i = 0; i < n; i++) {
      M.quadI(liste[j][i], liste[j][i + 1], liste[j + 1][i + 1], liste[j + 1][i], 0);
    }
  }
}

export function motteGeo(seed = 1, a = 1, b = 1, c = 1, n = 8, m = 5, plat = -2, gr = 1) {
  const macon = new Mason(seed);
  macon.f = frame(0, 0, 0);
  boule(macon, 0, 0, 0, a, b, c, seed, n, m, plat, gr);
  return macon.finish().geo;
}

/** La terre d'un panier : un dôme de mottes et de miettes. */
export function combleGeo() {
  const macon = new Mason(12);
  macon.f = frame(0, 0, 0);
  boule(macon, 0, 0.235, 0, 0.24, 0.07, 0.24, 4, 18, 9, -0.1, 3);
  const hasard = rng(31);
  for (let i = 0; i < 34; i++) {
    const t = hasard() * 2 * PI;
    const d = sqrt(hasard()) * 0.185;
    const s = 0.013 + 0.03 * hasard() ** 1.6;
    boule(
      macon,
      cos(t) * d,
      0.292 - d * d * 1.5,
      sin(t) * d,
      s * 1.2,
      s * 0.8,
      s,
      i + 7,
      6,
      4,
      -2,
      0.8,
    );
  }

  return macon.finish().geo;
}

/**
 * La chaux du trait qui entoure les mottes visées : un ruban clair, posé sur la terre telle qu'elle
 * est.
 */
class Cadre {
  constructor(monde) {
    this.monde = monde;
    const geometrie = (this.g = new THREE.BufferGeometry());
    const liste = [];
    this.P = new Float32Array(N_CAD * 4 * 3);
    this.U = new Float32Array(N_CAD * 4);
    for (let k = 0; k < N_CAD; k++) {
      const a = k * 4;
      liste.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }

    geometrie.setAttribute('position', new THREE.BufferAttribute(this.P, 3));
    for (let i = 0; i < this.U.length; i++) {
      this.U[i] = (i % 2) * 2 - 1;
    }

    geometrie.setAttribute('aU', new THREE.BufferAttribute(this.U, 1));
    geometrie.setIndex(liste);
    geometrie.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    const m = (this.m = new THREE.Mesh(
      geometrie,
      litMaterial({
        name: 'cadre',
        side: THREE.DoubleSide,
        uniforms: { tNoise: TX.noise },
        vert: `
in vec3 position;
in float aU;
out vec3 vP;
out float vU;
void main() {
  vP = position;
  vU = aU;
  gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.);
}
`,
        frag: /* glsl */ `
in vec3 vP;
in float vU;
uniform sampler2D tNoise;
void main() {
  vec4 m = texture(tNoise, vP.xz*5.3+vP.y*2.);
  if (abs(vU)*.7+m.x*.6>.95)discard;
  Surf s;
  s.P = vP;
  s.N = s.Ng = vec3(0., 1., 0.);
  s.V = normalize(cameraPosition-vP);
  s.alb = vec3(.92, .89, .80);
  s.rough = .95;
  s.f0 = .03;
  s.metal = 0.;
  s.ao = 1.;
  s.trans = 0.;
  s.emis = vec3(0.);
  vec4 c = shade(s);
  c.rgb = applyFog(c.rgb, vP);
  oCol = c;
}
`,
      }),
    ));
    m.matrixAutoUpdate = false;
    m.matrixWorldAutoUpdate = false;
    m.ws = new THREE.Sphere(new THREE.Vector3(45, GND, 0), 8);
    m.visible = false;
    monde.rendu.add(m, {});
    this.cle = '';
  }

  /**
   * L : les mottes à entourer, ou rien. On suit la ligne où elles ont juste la moitié de la terre.
   */
  met(t, liste) {
    if (!liste?.length) {
      this.m.visible = false;
      this.cle = '';
      return;
    }

    this.m.visible = true;
    const cle = liste.join() + ':' + t.n + (t.enCours ? Math.random() : '');
    if (cle === this.cle) {
      return;
    }

    this.cle = cle;
    const ensemble = new Set(liste);
    const w = 0.014;
    const P = this.P;
    let k = 0;
    let i0 = 1e9;
    let i1 = 0;
    let j0 = 1e9;
    let j1 = 0;
    for (const q of liste) {
      const [x, z] = CASES[q];
      const i = round((x - t.x0) / C);
      const j = round((z - t.z0) / C);
      i0 = min(i0, i - 10);
      i1 = max(i1, i + 10);
      j0 = min(j0, j - 10);
      j1 = max(j1, j + 10);
    }

    const n = i1 - i0 + 1;
    const nombres = new Float32Array(n * (j1 - j0 + 1));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        nombres[(j - j0) * n + i - i0] = t.part(i, j, ensemble);
      }
    }

    for (let j = j0; j < j1; j++) {
      for (let i = i0; i < i1; i++) {
        const o = (j - j0) * n + i - i0;
        const a = nombres[o];
        const b = nombres[o + 1];
        const c = nombres[o + n + 1];
        const d = nombres[o + n];
        const liste2 = [];
        const croise = (u, v, p, q) => {
          if (u > 0.5 !== v > 0.5) {
            const e = (0.5 - u) / (v - u);
            liste2.push([lerp(p[0], q[0], e), lerp(p[1], q[1], e)]);
          }
        };

        croise(a, b, [i, j], [i + 1, j]);
        croise(b, c, [i + 1, j], [i + 1, j + 1]);
        croise(c, d, [i + 1, j + 1], [i, j + 1]);
        croise(d, a, [i, j + 1], [i, j]);
        for (let e = 0; e + 1 < liste2.length && k < N_CAD; e += 2, k++) {
          const A = [t.x0 + liste2[e][0] * C, t.z0 + liste2[e][1] * C];
          const B = [t.x0 + liste2[e + 1][0] * C, t.z0 + liste2[e + 1][1] * C];
          const dx = B[0] - A[0];
          const dz = B[1] - A[1];
          const distance = hypot(dx, dz) || 1;
          [A, B].forEach((p, rang) => {
            const q = (rang * 2 - 1) * 0.006;
            const X = p[0] + (dx / distance) * q;
            const Z = p[1] + (dz / distance) * q;
            const y =
              GND +
              max(
                t.haut(X, Z),
                t.haut(X - (dz / distance) * w, Z + (dx / distance) * w),
                t.haut(X + (dz / distance) * w, Z - (dx / distance) * w),
              ) +
              0.014;
            for (const u of [0, 1]) {
              const v = (k * 4 + rang * 2 + u) * 3;
              const g = (u * 2 - 1) * w;
              P[v] = X - (dz / distance) * g;
              P[v + 1] = y;
              P[v + 2] = Z + (dx / distance) * g;
            }
          });
        }
      }
    }

    this.g.setDrawRange(0, k * 6);
    this.g.attributes.position.needsUpdate = true;
  }

  ote() {
    this.monde.rendu.remove(this.m);
    this.g.dispose();
    this.m.material.dispose();
  }
}

const N_CAD = 400;

export class Terre {
  /**
   * lits : un chiffre par endroit, combien de lits on y a ôtés ; verse : combien de blocs sont sur
   * le tas.
   */
  constructor(monde, lits = '', verse = 0) {
    this.monde = monde;
    const x0 = (this.x0 = 41.2);
    const z0 = (this.z0 = -5);
    const w = 9;
    const d = 17.4;
    const nx = (this.nx = round(w / C) + 1);
    const nz = (this.nz = round(d / C) + 1);
    const n = nx * nz;
    this.h = new Float32Array(n);
    this.px = new Uint16Array(n).fill(THREE.DataUtils.toHalfFloat(0.01));
    this.L = CASES.map((_, i) => clamp(+(lits[i] || 0) || 0, 0, F.lits));
    this.pris = new Uint8Array(nombre);
    this.V = verse;
    this.bosses = [];
    this.enCours = 0;
    const tex = (this.tex = new THREE.DataTexture(
      this.px,
      nx,
      nz,
      THREE.RedFormat,
      THREE.HalfFloatType,
    ));
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    this.box = new THREE.Vector4(x0 - C / 2, z0 - C / 2, nx * C, nz * C);
    // ce que chaque point doit aux mottes d'alentour (quatre au plus), au bord et à la rampe : on
    // ne le calcule qu'une fois
    const jp = (this.jp = round((F.rampe.z + F.rampe.l + 0.3 - z0) / C));
    this.K = new Int16Array(jp * nx * 4).fill(-1);
    this.W = new Float32Array(jp * nx * 4);
    this.R = new Float32Array(jp * nx * 2);
    const b = 0.12;
    for (let j = 0; j < jp; j++) {
      for (let i = 0; i < nx; i++) {
        const x = x0 + i * C;
        const z = z0 + j * C;
        const m = j * nx + i;
        const q = m * 4;
        const s = auBord(x, z) + noise2(x * 1.9, z * 1.9) * 0.035;
        if (s < 0.05) {
          const X = x + noise2(x * 2.1, z * 2.1 + 9) * 0.085 + noise2(x * 6.3, z * 6.3 + 4) * 0.035;
          const Z = z + noise2(x * 2.1 + 5, z * 2.1) * 0.085 + noise2(x * 6.3 + 7, z * 6.3) * 0.035;
          const n = pres(X, Z);
          const morceau = [n, ...VOIS[n]]
            .map((k) => [hypot(CASES[k][0] - X, CASES[k][1] - Z), k])
            .sort((premier, second) => premier[0] - second[0])
            .slice(0, 4);
          let t = 0;
          morceau.forEach(([d, k], rang) => {
            const w = max(0, 1 - (d - morceau[0][0]) / b) ** 2;
            if (!w) {
              return;
            }

            this.K[q + rang] = k;
            this.W[q + rang] = w;
            t += w;
          });
          for (let e = 0; e < 4; e++) {
            this.W[q + e] /= t;
          }

          this.R[m * 2] = clamp(0.5 - s / 0.1);
        }

        const rampe = F.rampe;
        const k = clamp(0.5 - (abs(x - rampe.x) - rampe.w + noise2(x * 2, z * 2) * 0.05) / 0.14);
        this.R[m * 2 + 1] =
          z > rampe.z - 0.3 && z < rampe.z + rampe.l ? k * (1 - max(0, z - rampe.z) / rampe.l) : 0;
      }
    }

    // la maille : fine où l'on creuse, deux fois plus large sous le tas
    const entiers = new Uint16Array(n * 3);
    const liste = [];
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const k = (j * nx + i) * 3;
        entiers[k] = i;
        entiers[k + 1] = j;
      }
    }

    const jf = jp - (jp % 2);
    const pan = (i, j, s) => {
      const a = j * nx + i;
      const b = a + s;
      const c = a + s * nx;
      const e = c + s;
      liste.push(a, c, b, b, c, e);
    };

    for (let j = 0; j < jf; j++) {
      for (let i = 0; i < nx - 1; i++) {
        pan(i, j, 1);
      }
    }

    for (let j = jf; j + 2 < nz; j += 2) {
      for (let i = 0; i + 2 < nx; i += 2) {
        pan(i, j, 2);
      }
    }

    const geometrie = new THREE.BufferGeometry();
    geometrie.setAttribute('position', new THREE.BufferAttribute(entiers, 3));
    geometrie.setIndex(new THREE.BufferAttribute(new Uint16Array(liste), 1));
    geometrie.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    const mat = litMaterial({
      name: 'terre',
      side: THREE.DoubleSide,
      uniforms: {
        ...DIG,
        tNoise: TX.noise,
        ...SAISON,
        uCarre: { value: new THREE.Vector4(x0, z0, C, 0) },
      },
      vert: VERT,
      frag: FRAG,
      depthFrag: 'in vec3 vP;void main(){oCol=vec4(1.);}',
    });
    const m = (this.m = new THREE.Mesh(geometrie, mat));
    m.matrixAutoUpdate = false;
    m.matrixWorldAutoUpdate = false;
    m.ws = new THREE.Sphere(new THREE.Vector3(x0 + w / 2, GND, z0 + d / 2), hypot(w, d) / 2 + 1);
    monde.rendu.add(m, { shadow: [0] });
    // les mottes qui volent : elles tombent, et la terre les reprend
    this.vol = [];
    this.geoM = motteGeo(5, 1, 0.8, 0.9, 7, 4);
    this.pool = new Pool(monde.rendu, this.geoM, 130, {
      shadow: [0],
      material: (this.matL = matM(V_LOT)),
    });
    this.r = rng(77);
    this.cadre = new Cadre(monde);
    this.fosse(0, jp - 1, 0, nx - 1);
    this.monceau();
    monde.fouilles.ouvre(this);
    this.maj(0);
  }

  ote() {
    this.mort = true;
    this.monde.fouilles.ferme(this);
    this.monde.rendu.remove(this.m);
    this.monde.rendu.remove(this.pool.m);
    this.cadre.ote();
    this.m.geometry.dispose();
    this.tex.dispose();
    this.geoM.dispose();
    this.m.material.dispose();
    this.matL.dispose();
    this.pool.m.dispose?.();
  }

  // ── Les mottes ─────────────────────────────────────────────────────────────
  /** Combien de mottes on a ôtées. */
  get n() {
    let s = 0;
    for (const l of this.L) {
      s += l;
    }

    return s;
  }

  /** Ce qu'on garde de la fosse dans la partie. */
  get texte() {
    return this.L.join('');
  }

  centre(i) {
    return CASES[i];
  }

  lit(i) {
    return this.L[i];
  }

  /**
   * Combien de voisines sont encore au même niveau : 0 pour une motte qui dépasse, six pour une
   * motte en plein milieu.
   */
  serre(i) {
    let compte = 0;
    for (const k of VOIS[i]) {
      if (this.L[k] === this.L[i]) {
        compte++;
      }
    }

    return compte;
  }

  /**
   * Peut-on ôter cette motte ? On élargit avant de descendre : jamais plus d'une marche entre
   * voisines.
   */
  libre(i) {
    const l = this.L[i];
    if (l >= F.lits || this.pris[i]) {
      return false;
    }

    for (const k of VOIS[i]) {
      if (this.L[k] < l) {
        return false;
      }
    }

    return true;
  }

  /** La motte qu'on peut ôter le plus près d'un point. sauf : [x, z, rayon] à éviter. */
  bloc(x, z, { sauf = [], loin = 1e9, prix } = {}) {
    let b = -1;
    let bd = loin;
    for (let i = 0; i < nombre; i++) {
      if (!this.libre(i)) {
        continue;
      }

      const c = CASES[i];
      const d = hypot(c[0] - x, c[1] - z) + (prix?.(c, i) || 0);
      if (d >= bd || sauf.some((s) => hypot(c[0] - s[0], c[1] - s[1]) < s[2])) {
        continue;
      }

      bd = d;
      b = i;
    }

    return b;
  }

  /**
   * Avec une meilleure bêche on prend les voisines du même coup : celles du même lit, les plus
   * proches de qui creuse.
   */
  groupe(i, nombre2, x, z, sauf = []) {
    const liste = [i];
    const l = this.L[i];
    while (liste.length < nombre2) {
      let b = -1;
      let bd = 1e9;
      for (const q of liste) {
        for (const k of VOIS[q]) {
          if (liste.includes(k) || this.L[k] !== l || !this.libre(k)) {
            continue;
          }

          const c = CASES[k];
          const d = hypot(c[0] - x, c[1] - z) + hypot(c[0] - CASES[i][0], c[1] - CASES[i][1]) * 1.5;
          if (d < bd && !sauf.some((s) => hypot(c[0] - s[0], c[1] - s[1]) < s[2])) {
            bd = d;
            b = k;
          }
        }
      }

      if (b < 0) {
        break;
      }

      liste.push(b);
    }

    return liste;
  }

  /**
   * Un point du sol où se tenir pour creuser là : au-dehors du bloc, de plain-pied, près de (x, z).
   */
  dedans(x, z, e = 0) {
    return auBord(x, z) < e;
  }

  /** Le trait qui montre ce que la bêche va prendre. */
  montre(L) {
    this.cadre.met(this, L);
  }

  /**
   * Un coup de bêche : ôte ces mottes peu à peu. va(k), puis fini(). angle : d'où vient la bêche.
   */
  enleve(liste, angle = 0) {
    const nx = this.nx;
    const h = this.h;
    const fx = sin(angle);
    const fz = cos(angle);
    let i0 = nx;
    let i1 = 0;
    let j0 = this.jp;
    let j1 = 0;
    const prend = (x0, x1, z0, z1) => {
      i0 = min(i0, floor((x0 - this.x0) / C));
      i1 = max(i1, ceil((x1 - this.x0) / C));
      j0 = min(j0, floor((z0 - this.z0) / C));
      j1 = max(j1, ceil((z1 - this.z0) / C));
    };

    for (const q of liste) {
      const c = CASES[q];
      prend(c[0] - 0.6, c[0] + 0.6, c[1] - 0.6, c[1] + 0.6);
      this.pris[q] = 1;
    }

    if (liste.some((q) => BAS.includes(q))) {
      prend(F.rampe.x - 0.9, F.rampe.x + 0.9, F.rampe.z - 0.4, 99);
    }

    i0 = max(0, i0);
    i1 = min(nx - 1, i1);
    j0 = max(0, j0);
    j1 = min(this.jp - 1, j1);
    const liste2 = [];
    const liste3 = [];
    const liste4 = [];
    const U = [];
    const [cx, cz] = this.milieu(liste);
    const et = 0.22 + 0.09 * liste.length;
    for (const q of liste) {
      this.L[q]++;
    }

    const bas = this.bas;
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const k = j * nx + i;
        const y = this.creux(i, j, bas);
        if (abs(y - h[k]) < 1e-4) {
          continue;
        }

        liste2.push(k);
        liste3.push(h[k]);
        liste4.push(y);
        U.push(clamp(0.5 - ((this.x0 + i * C - cx) * fx + (this.z0 + j * C - cz) * fz) / (2 * et)));
      }
    }

    for (const q of liste) {
      this.L[q]--;
    }

    this.enCours++;
    const op = {
      x: cx,
      z: cz,
      n: liste.length,
      k: 0,
      va: (k) => {
        if (k <= op.k) {
          return;
        }

        op.k = k;
        for (let q = 0; q < liste2.length; q++) {
          const v = clamp(k * 1.7 - U[q] * 0.7);
          h[liste2[q]] = lerp(liste3[q], liste4[q], v * v * (3 - 2 * v));
        }

        this.touche(j0, j1);
      },
      fini: () => {
        if (op.fait) {
          return op;
        }

        op.fait = 1;
        this.enCours--;
        for (const q of liste) {
          this.L[q]++;
          this.pris[q] = 0;
        }

        this.fosse(j0, j1, i0, i1);
        return op;
      },
    };
    return op;
  }

  milieu(L) {
    let x = 0;
    let z = 0;
    for (const q of L) {
      x += CASES[q][0] / L.length;
      z += CASES[q][1] / L.length;
    }

    return [x, z];
  }

  // ── Hauteurs ───────────────────────────────────────────────────────────────
  /** De combien la rampe est descendue, à son débouché. */
  get bas() {
    let s = 0;
    for (const k of BAS) {
      s += this.L[k];
    }

    return (s / BAS.length) * F.h;
  }

  /**
   * La part qu'ont ces mottes à un point de la maille, de 0 à 1 : c'est elle qui dessine leur
   * contour.
   */
  part(i, j, S) {
    if (i < 0 || j < 0 || i >= this.nx || j >= this.jp) {
      return 0;
    }

    const m = j * this.nx + i;
    const q = m * 4;
    let s = 0;
    for (let e = 0; e < 4; e++) {
      if (this.K[q + e] >= 0 && S.has(this.K[q + e])) {
        s += this.W[q + e];
      }
    }

    return s * this.R[m * 2];
  }

  /**
   * Hauteur que la fosse doit avoir en un point de la maille : elle ne dépend que des lits ôtés. r
   * : la rampe, au débouché.
   */
  creux(i, j, r) {
    const m = j * this.nx + i;
    const q = m * 4;
    const L = this.L;
    const K = this.K;
    const W = this.W;
    const x = this.x0 + i * C;
    const z = this.z0 + j * C;
    const b = this.R[m * 2];
    let y = 0;
    if (b > 0) {
      let l = 0;
      for (let e = 0; e < 4; e++) {
        const k = K[q + e];
        const n = k < 0 ? 0 : L[k];
        if (!n) {
          continue;
        }

        l += n * W[q + e];
        let d = n * F.h;
        if (n < F.lits) {
          const p = PENTE[k * F.lits + n];
          const c = CASES[k];
          d += p[0] + clamp((x - c[0]) * p[1] + (z - c[1]) * p[2], -0.07, 0.07);
        }

        y -= d * W[q + e];
      }

      if (l > 0) {
        y -= (noise2(i * 0.31, j * 0.31) * 0.016 + noise2(i * 0.8, j * 0.8) * 0.01) * min(1, l);
      }

      y = min(0, y) * b;
    }

    const w = this.R[m * 2 + 1];
    return w > 0 && r > 0 ? min(y, -r * w) : y;
  }

  fosse(j0, j1, i0, i1) {
    const bas = this.bas;
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        this.h[j * this.nx + i] = this.creux(i, j, bas);
      }
    }

    this.touche(j0, j1);
  }

  /**
   * La terre est remise dans la fosse et damée : elle affleure, un peu bombée, sans un brin
   * d'herbe.
   */
  remet() {
    const nx = this.nx;
    const h = this.h;
    for (let m = 0; m < this.jp * nx; m++) {
      const i = m % nx;
      const j = (m - i) / nx;
      const a = max(this.R[m * 2], this.R[m * 2 + 1] > 0.02 ? 1 : 0);
      h[m] =
        a > 0
          ? smooth(0, 1, a) *
            (0.036 + noise2(i * 0.16, j * 0.16) * 0.008 + noise2(i * 0.7, j * 0.7) * 0.004)
          : 0;
    }

    this.touche(0, this.jp - 1);
    this.maj(0);
  }

  /** Rayon du tas, au sol, et sa hauteur. */
  get tas() {
    const v =
      (this.V + this.bosses.reduce((total, valeur) => total + valeur.v * (1 - valeur.r), 0)) *
      MOTTE *
      F.foison;
    const H = cbrt((3 * v * F.pente * F.pente) / PI);
    return { H, R: H / F.pente };
  }

  /**
   * Le tas : un cône arrondi qui grandit avec ce qu'on y verse, et une bosse là où la terre vient
   * de tomber.
   */
  monceau() {
    const { H, R } = this.tas;
    const h = this.h;
    const nx = this.nx;
    const j0 = this.jp;
    if (H < 0.001 && !this.bosses.length) {
      return;
    }

    const pente = F.pente;
    const a2 = (R * 0.24) ** 2;
    const top = sqrt(a2) * pente;
    const liste = this.bosses
      .filter((bosse) => bosse.v * bosse.r > 1e-4)
      .map((bosse) => {
        const v = bosse.v * bosse.r * MOTTE * F.foison;
        const s = 0.3 * cbrt(v / 0.3) + 0.1;
        return [bosse.x, bosse.z, v / (2 * PI * s * s), 2 * s * s];
      });
    for (let j = j0; j < this.nz; j++) {
      for (let i = 0; i < nx; i++) {
        const x = this.x0 + i * C;
        const z = this.z0 + j * C;
        const dx = x - F.tas[0];
        const dz = z - F.tas[1];
        let y = 0;
        const r = hypot(dx, dz) * (1 + 0.1 * noise2(dx * 0.8 + 3, dz * 0.8));
        if (r < R + 0.5) {
          const c = (H + top * 0.55 - pente * sqrt(r * r + a2)) / 0.045;
          y = c > 9 ? c * 0.045 : c < -9 ? 0 : 0.045 * log(1 + exp(c));
          y += 0.035 * noise2(x * 3.1, z * 3.1) * clamp(y * 6);
        }

        for (const b of liste) {
          const e = ((x - b[0]) ** 2 + (z - b[1]) ** 2) / b[3];
          if (e < 7) {
            y += b[2] * exp(-e);
          }
        }

        h[j * nx + i] = y < 0.004 ? 0 : y;
      }
    }

    this.touche(j0, this.nz - 1);
  }

  /** Hauteur vraie en un point, par rapport au pré. */
  haut(x, z) {
    const u = (x - this.x0) / C;
    const v = (z - this.z0) / C;
    const nx = this.nx;
    if (u < 0 || v < 0 || u >= nx - 1 || v >= this.nz - 1) {
      return 0;
    }

    const i = floor(u);
    const j = floor(v);
    const a = u - i;
    const b = v - j;
    const k = j * nx + i;
    const h = this.h;
    return (
      (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + nx] * (1 - a) + h[k + nx + 1] * a) * b
    );
  }

  /** Ce que sentent les pieds : le même sol, arrondi à la taille d'un soulier. */
  pied(x, z) {
    if (x < this.x0 || z < this.z0 || x > this.x0 + this.nx * C || z > this.z0 + this.nz * C) {
      return 0;
    }

    const r = 0.13;
    return (
      (this.haut(x, z) +
        this.haut(x + r, z) +
        this.haut(x - r, z) +
        this.haut(x, z + r) +
        this.haut(x, z - r)) /
      5
    );
  }

  /** Un bord trop haut pour une enjambée : on passe par la rampe. */
  mur(x, z) {
    const rampe = F.rampe;
    const u = abs(x - rampe.x);
    if (z > rampe.z - 0.1 && z < rampe.z + rampe.l) {
      const d = this.bas * (1 - max(0, z - rampe.z) / rampe.l);
      if (abs(u - rampe.w) < 0.16 && d > 0.5) {
        return true;
      }

      if (u < rampe.w) {
        return false;
      }
    }

    const s = auBord(x, z);
    if (s < -0.2 || s > 0.16 || (u < rampe.w - 0.1 && z > 0)) {
      return false;
    }

    return this.L[pres(x, z)] * F.h > 0.5;
  }

  /** Où la vue rencontre la terre : o, l'œil ; d, le regard. */
  rayon(o, d, loin = 5) {
    for (let t = 0.3; t < loin; t += 0.06) {
      const x = o[0] + d[0] * t;
      const z = o[2] + d[2] * t;
      if (o[1] + d[1] * t <= GND + this.haut(x, z) + 0.01) {
        return [x, z, t];
      }
    }

    return null;
  }

  // ── Verser ─────────────────────────────────────────────────────────────────
  /**
   * n mottes qui tombent en (x, z). va(k) en verse une part ; fini() : la bosse se fond dans le
   * tas.
   */
  verse(x, z, n) {
    const b = { x, z, n, v: 0, r: 1 };
    this.bosses.push(b);
    const op = {
      va: (k) => {
        b.v = max(b.v, n * clamp(k));
        this.bouge = 1;
      },
      fini: () => {
        op.va(1);
        b.fin = 1;
        return op;
      },
    };
    return op;
  }

  /** L'endroit du tas le plus près de quelqu'un : c'est là qu'il versera. */
  flanc(x, z) {
    const angle = atan2(x - F.tas[0], z - F.tas[1]);
    const rayon = max(0, this.tas.R - 0.45);
    return [F.tas[0] + sin(angle) * rayon, F.tas[1] + cos(angle) * rayon, angle];
  }

  touche(j0 = 0, j1 = this.nz - 1) {
    this.s0 = min(this.s0 ?? 1e9, j0);
    this.s1 = max(this.s1 ?? -1, j1);
  }

  // ── Mottes ─────────────────────────────────────────────────────────────────
  /** Une motte lancée. pot : { x, z, r, y } : le panier où elle disparaît. */
  jette(x, y, z, vx, vy, vz, s, pot = null) {
    if (this.vol.length > 128) {
      this.vol.shift();
    }

    this.vol.push({
      x,
      y,
      z,
      vx,
      vy,
      vz,
      a: this.r() * 6.28,
      w: (this.r() - 0.5) * 9,
      s,
      n: 0,
      g: this.r(),
      pot,
      t: 0,
    });
  }

  maj(dt) {
    // la terre versée se tasse
    for (let i = 0; i < this.bosses.length; i++) {
      const b = this.bosses[i];
      if (!b.fin) {
        continue;
      }

      b.r = max(0, b.r - dt / 1.6);
      this.bouge = 1;
      if (!b.r) {
        this.V += b.n;
        this.bosses.splice(i--, 1);
      }
    }

    if (this.bouge) {
      this.bouge = 0;
      this.monceau();
    }

    let vole = 0;
    for (let i = 0; i < this.vol.length; i++) {
      const v = this.vol[i];
      vole = 1;
      if (v.n) {
        v.n -= dt * 2.4;
        v.y -= dt * 0.02;
        if (v.n <= 0) {
          this.vol.splice(i--, 1);
        }

        continue;
      }

      v.t += dt;
      v.vy -= 9.8 * dt;
      v.x += v.vx * dt;
      v.y += v.vy * dt;
      v.z += v.vz * dt;
      v.a += v.w * dt;
      const pot = v.pot;
      if (pot && v.y < pot.y + 0.01 && hypot(v.x - pot.x, v.z - pot.z) < pot.r) {
        this.vol.splice(i--, 1);
        continue;
      }

      const g = GND + this.haut(v.x, v.z);
      if ((v.y < g + v.s * 0.3 && v.vy < 0) || v.t > 3) {
        v.n = 1;
        v.y = max(v.y, g + v.s * 0.2);
      }
    }

    if (this.s1 >= 0) {
      const nx = this.nx;
      const h = this.h;
      const p = this.px;
      const toHalfFloat = THREE.DataUtils.toHalfFloat;
      for (let k = this.s0 * nx, e = (this.s1 + 1) * nx; k < e; k++) {
        p[k] = toHalfFloat(h[k] + 0.01);
      }

      this.tex.needsUpdate = true;
      this.s0 = 1e9;
      this.s1 = -1;
    }

    if (!vole && !this.volait) {
      return;
    }

    this.volait = vole;
    const q = this.pool.begin();
    for (const v of this.vol) {
      const s = v.s * (v.n ? min(1, v.n) : 1);
      q.put(v.x, v.y, v.z, v.a, 1.1, s * (1 + 0.3 * v.g), s, s * (1.25 - 0.3 * v.g), v.g);
    }

    q.end();
  }
}
