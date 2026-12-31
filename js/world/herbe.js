import * as THREE from 'three';
import { litMaterial } from '../gfx/pipeline.js';
import { NOISE, LIGHT, LIGHT_UNIFORMS, FRAG_HEAD } from '../gfx/glsl.js';
import { T } from '../gfx/materials.js';
import { DIG, DIG_GLSL, USURE, USURE_GLSL, PRE_GLSL, SPLAT, GND, nu } from './terrain.js';
import { rng, clamp } from '../core/util.js';
const { PI, cos, sin, sqrt, hypot, max, min, floor, ceil } = Math;

// La prairie, brin par brin. Chaque brin a sa propre distance d'apparition, tirée au sort : la
// densité baisse sans bord ni palier
// jusqu'à cinquante mètres, où le sol prend le relais dans la même teinte. Les brins sont rangés
// par carreaux ; seuls partent
// à la carte graphique les carreaux que l'on voit, du plus proche au plus lointain.
const PAS = 1.63;
const R0 = 2.7;
const LOTS = [7, 7, 5, 5, 3, 3].map((v, i) => ({ v, a: R0 * PAS ** i, b: R0 * PAS ** (i + 1) }));
const CARREAU = 3.2;
const HAUT = { 7: [0, 0.38, 0.74, 1], 5: [0, 0.52, 1], 3: [0, 1] };

/** Un carreau de n brins : place, distance d'apparition, graine. */
function brins(nombre, v, a, b, action) {
  const liste = [];
  const liste2 = [];
  const liste3 = [];
  const H = HAUT[v];
  for (let i = 0; i < nombre; i++) {
    const u = action();
    const D = 1 / sqrt((1 - u) / (a * a) + u / (b * b));
    const q = [action(), action(), D, action()];
    const k = liste.length / 2;
    for (let j = 0; j < H.length; j++) {
      for (const s of j < H.length - 1 ? [-1, 1] : [0]) {
        liste.push(s, H[j]);
        liste2.push(...q);
      }
    }

    for (let j = 0; j < H.length - 2; j++) {
      const m = k + j * 2;
      liste3.push(m, m + 1, m + 2, m + 2, m + 1, m + 3);
    }

    const m = k + (H.length - 2) * 2;
    liste3.push(m, m + 1, m + 2);
  }

  return geo(liste, 2, liste2, liste3);
}

/**
 * Un carreau de n fleurs : de près, une tige, huit pétales, un cœur ; de loin, une tache de quatre
 * points.
 */
function fleurs(nombre, a, b, action, loin) {
  if (loin) {
    const liste4 = [];
    const B = [];
    const I = [];
    for (let i = 0; i < nombre; i++) {
      const q = [action(), action(), a + (b - a) * action() ** 1.3, action()];
      const k = liste4.length / 3;
      for (const [x, y] of [[-1, 0], [0, -0.8], [1, 0], [0, 0.8]]) {
        liste4.push(x, y, 30);
        B.push(...q);
      }

      I.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }

    return geo(liste4, 3, B, I);
  }

  const liste = [];
  const liste2 = [];
  const liste3 = [];
  for (let i = 0; i < nombre; i++) {
    const q = [action(), action(), a + (b - a) * action() ** 1.2, action()];
    const p = (x, y, z) => {
      liste.push(x, y, z);
      liste2.push(...q);
      return liste.length / 3 - 1;
    };

    {
      const m = p(-1, 0, 0);
      p(1, 0, 0);
      p(0, 1, 0);
      liste3.push(m, m + 1, m + 2);
    }

    for (let j = 0; j < 8; j++) {
      const m = p(0, 0.16, j + 1);
      p(-1, 0.66, j + 1);
      p(1, 0.66, j + 1);
      p(0, 1, j + 1);
      liste3.push(m, m + 1, m + 2, m + 2, m + 1, m + 3);
    }

    const c = p(0, 0, 20);
    for (let j = 0; j < 6; j++) {
      p(j, 1, 20);
    }

    for (let j = 0; j < 6; j++) {
      liste3.push(c, c + 1 + j, c + 1 + ((j + 1) % 6));
    }
  }

  return geo(liste, 3, liste2, liste3);
}

function geo(P, k, B, I) {
  const geometrie = new THREE.InstancedBufferGeometry();
  geometrie.setAttribute('position', new THREE.Float32BufferAttribute(P, k));
  geometrie.setAttribute('aB', new THREE.Float32BufferAttribute(B, 4));
  geometrie.setIndex(I);
  geometrie.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  return geometrie;
}

/** Ce que brins et fleurs ont en commun : la place, l'usure du sol, la lumière. */
const COMMUN =
  NOISE +
  LIGHT_UNIFORMS.replace('uniform float uTime;', '') +
  LIGHT.split('// Repère tangent')[0] +
  /* glsl */ `
in vec4 aB, aO;
uniform sampler2D tN, tS;
uniform vec4 uAv;
out vec4 vC;
${DIG_GLSL}${USURE_GLSL}${PRE_GLSL}
#define RIEN {gl_Position=vec4(0.,0.,9.,1.);vC=vec4(0.);return;}
vec2 place() {
  vec2 q = aB.xy;
  float o = aO.z;
  if (o>3.5) {
    q = q.yx;
    o -= 4.;
  }
  if (o>1.5) {
    q.x = 1.-q.x;
    o -= 2.;
  }
  if (o>.5)q.y = 1.-q.y;
  return aO.xy+q*aO.w;
}
// Ce qui reste d'herbe en un point : 1 la prairie, 0 la terre nue
float reste(vec2 w, vec4 n1, vec4 n2) {
  float b = (1.-smoothstep(83., 91., length(w-vec2(-10., 0.))))*uAv.z;
  if (b<=0.)return 0.;
  vec4 y = aire(w);
  float us = max(usure(y.r, (n2.x-.5)*.34+(n1.x-.5)*.16), y.b*smoothstep(.1, .45, uUse)), di = smoothstep(.10, .5, textureLod(tS, w/${SPLAT.toFixed(1)}+.5, 0.).r*1.25+(n2.x-.5)*.4);
  return b*(1.-us)*(1.-di);
}
vec3 jour(vec3 P) {
  if (uSunCol.g<.0005)return vec3(0.);
  return uSunCol*sunFast(P)*cloudShadow(P);
}
// Vent : des risées qui courent sur le pré
float risee(vec2 w, float n) {
  float q = dot(w, vec2(.82, .57));
  return .55*sin(q*.42-uTime*1.35+n*9.)+.3*sin(q*1.1-uTime*2.7+w.x*.4)+.25*sin(uTime*4.1+w.x*2.3+w.y*1.7);
}
`;

export class Herbe {
  constructor(rendu, splat, q) {
    this.rendu = rendu;
    const leger = rendu.q.leger;
    const K = (this.K = leger ? (q < 0.15 ? 4600 : 9200) : 7000 + 9000 * q);
    const hasard = rng(12);
    this.plein = this.part = leger && q >= 0.15 ? 0.62 : 1;
    this.u = { uAv: { value: new THREE.Vector4(0, 100, 1, 0.0006) } };
    const U = { tN: T.noise, tS: { value: splat }, ...DIG, ...USURE, ...this.u };
    const brin = litMaterial({
      name: 'herbe',
      side: THREE.DoubleSide,
      uniforms: U,
      head: FRAG_HEAD,
      frag: 'in vec4 vC;void main(){oCol=vC;}',
      vert:
        COMMUN +
        /* glsl */ `
in vec2 position;
void main() {
  vec2 w = place();
  float d = length(w-cameraPosition.xz), g = smoothstep(aB.z, aB.z*.76, d);
  if (g<=0.)RIEN vec4 n1 = textureLod(tN, w*.0093+.2, 0.), n2 = textureLod(tN, w*.071, 0.), n3 = textureLod(tN, w*.37+.4, 0.);
  float s = reste(w, n1, n2)-(n3.x-.5)*.35*step(.001, uUse), sd = aB.w, s2 = fract(sd*17.31), s3 = fract(sd*131.7);
  if (s<.05||s2>smoothstep(.10, .72, s)||s3*17.-floor(s3*17.)<uSeason.x*(.80+d*.022)||dug(w)||couvert(w))RIEN s = min(s, 1.);
  float t = position.y, ve = verdure(), to = touffe(n2, n3);
  float H = (.052+.090*sd*sd)*mix(.62, 1.75, to)*(.5+.5*s)*(.66+.34*ve)*(1.-.55*uSeason.x)*g;
  float epi = step(.988, s3)*step(.6, ve)*step(d, 26.);
  H *= 1.+epi*1.1;
  float an = n3.x*7.+sd*5.4+s3*2.;
  vec2 di = vec2(cos(an), sin(an));
  float be = mix(.25, 1.15, s2)*(1.-.75*epi);
  vec2 v = vec2(.82, .57)*(.10+.22*risee(w, n1.x));
  vec2 ec = w-cameraPosition.xz;
  float pi = smoothstep(.62, .16, length(ec))*uAv.x;
  vec2 pl = di*be+v*(1.+.5*s2)+normalize(ec+1e-4)*pi*1.6;
  float lp = length(pl);
  vec3 p = vec3(w.x, ${GND.toFixed(2)}-.008, w.y);
  p.xz += pl*H*t*t;
  p.y += H*(t-min(.62, .24*lp)*t*t)*(1.-.45*pi);
  vec2 sd2 = vec2(-di.y, di.x), cr = vec2(viewMatrix[0][0], viewMatrix[2][0]);
  sd2 = normalize(mix(sd2, cr*(dot(sd2, cr)<0.?-1.:1.), .62));
  float e = max(.0031+.0016*s3, uAv.w*d)*(1.-epi*.5)*mix(1., epi>.5?1.2:0., t*t)*(.55+.45*g);
  if (epi>.5&&t>.6)e *= 1.5;
  p.xz += sd2*position.x*e;
  vec3 V = normalize(cameraPosition-p), N = normalize(vec3(pl.x*t*.55+sd2.x*position.x*.42, 1., pl.y*t*.55+sd2.y*position.x*.42));
  vec3 a = pre(w, n1, n2, ve);
  a = mix(a, a*vec3(1.28, 1.12, .62), smoothstep(.55, 1., s2)*.6);
  a = mix(a, vec3(.30, .25, .115), step(.90+.07*ve, s3)*.75);
  a = mix(a, vec3(.27, .235, .115), (1.-s)*.55);
  if (epi>.5)a = mix(a, vec3(.34, .27, .13), t);
  float loin = smoothstep(7., 30., d), oc = mix(mix(.30, 1.18, pow(t, .8)), mix(.80, 1.16, to)*mix(.90, 1.06, t), loin);
  a *= oc*mix(.82+.36*sd, .93+.14*sd, loin);
  a = mix(a, vec3(.86, .89, .94), uSeason.x*.8*smoothstep(.2, .8, t));
  float nl = dot(N, uSunDir), ct = pow(sat(dot(-V, uSunDir)), 3.);
  vec3 so = jour(p+vec3(0., .03, 0.)), am = ambientAt(p, vec3(0., 1., 0.)).rgb;
  vec3 c = a*so*(sat(nl)*.92+.34*sat(.35-.6*nl))/PI+a*vec3(1.35, 1.2, .42)*so*ct*.55*t/PI+a*am*(.55+.45*t);
  if (loin>0.) {
    float ns = sat(uSunDir.y);
    c = mix(c, a*so*(ns+(.34+2.2*ct)*sat(.2-.8*ns))/PI+a*am*.9, loin);
  }
  c += so*pow(sat(dot(normalize(V+uSunDir), N)), 24.)*.030*t*(1.-loin);
  vC = vec4(applyFog(c, p), 0.);
  gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
}
`,
    });
    const fleur = litMaterial({
      name: 'fleurs',
      side: THREE.DoubleSide,
      uniforms: U,
      head: FRAG_HEAD,
      frag: 'in vec4 vC;void main(){oCol=vC;}',
      vert:
        COMMUN +
        /* glsl */ `
in vec3 position;
void main() {
  vec2 w = place();
  float d = length(w-cameraPosition.xz), g = smoothstep(aB.z, aB.z*.72, d), ve = verdure();
  if (g<=0.||ve<.55||uSeason.z>.3||uSeason.x>.05)RIEN vec4 n1 = textureLod(tN, w*.0093+.2, 0.), n2 = textureLod(tN, w*.071, 0.), q = textureLod(tN, w*.023+.63, 0.);
  float po = position.z;
  float s = reste(w, n1, n2), sd = aB.w, s2 = fract(sd*17.31), s3 = fract(sd*131.7);
  if (s<.5||dug(w)||couvert(w))RIEN  // colonies : pâquerettes, pissenlits, cardamines ; coquelicots l'été
  float j = uAv.y, k = q.x+(s2-.5)*.10;
  float sp = k>.505?0.:k<.45?1.:q.z>.5&&s3<.18?2.:3.;
  if (sp<.5&&s3>.16+6.*(k-.505))RIEN if(sp>.5&&sp<1.5&&s3>.05+2.2*(.45-k))RIEN if(sp>2.5) {
    if (j<140.||j>225.||s3>.07)RIEN
  } else if (sp>.5&&sp<1.5&&(j<84.||j>172.)&&s3>.05)RIEN float ha = (sp<.5?.075:sp<1.5?.085:sp<2.5?.155:.21)*(.75+.5*s2)*g, ra = (sp<.5?.0135:sp<1.5?.0185:sp<2.5?.0120:.033)*(.85+.3*s3)*g;
  ra = max(ra, d*.0019*g);
  float an = sd*40.;
  vec2 di = vec2(cos(an), sin(an))*(.10+.25*s2)+vec2(.82, .57)*(.10+.24*risee(w, n1.x));
  vec3 b = vec3(w.x, ${GND.toFixed(2)}, w.y), h = b+vec3(di.x*ha, ha, di.y*ha), p, a;
  vec3 A = normalize(vec3(di.x*1.1, 1., di.y*1.1)+normalize(cameraPosition-h)*.35), X = normalize(cross(A, vec3(.3, .1, 1.))), Y = cross(X, A);
  if (po<.5) {
    vec2 cr = vec2(viewMatrix[0][0], viewMatrix[2][0]);
    p = mix(b, h, position.y);
    p.xz += cr*position.x*max(.0011, d*.0003);
    a = vec3(.13, .19, .05);
  } else if (po<19.) {
    float i = po-1., n = sp<1.5?8.:sp<2.5?4.:5.;
    if (i>=n)RIEN float l = sp<1.5?.30:sp<2.5?.62:.80, z = (i+position.x*l)*2.*PI/n+sd*9., cu = sp<.5?.18:sp<1.5?.30:sp<2.5?.25:.75;
    float R = ra*position.y;
    p = h+(X*cos(z)+Y*sin(z))*R+A*R*cu*position.y;
    a = sp<.5?mix(vec3(.80, .80, .76), vec3(.80, .62, .66), step(.9, position.y)*.4):sp<1.5?mix(vec3(.78, .42, .01), vec3(.86, .62, .02), position.y):sp<2.5?vec3(.60, .47, .70):mix(vec3(.10, .01, .01), vec3(.74, .055, .025), smoothstep(.1, .5, position.y));
  } else if (po>25.) {
    vec2 cr = vec2(viewMatrix[0][0], viewMatrix[2][0]);
    float R = ra*.92;
    p = h;
    p.xz += cr*position.x*R;
    p.y += position.y*R*.75;
    a = sp<.5?vec3(.80, .77, .68):sp<1.5?vec3(.82, .55, .02):sp<2.5?vec3(.60, .47, .70):vec3(.70, .05, .025);
  } else {
    float z = position.x*PI/3., R = ra*(sp<.5?.34:sp<1.5?.30:.20)*position.y;
    p = h+(X*cos(z)+Y*sin(z))*R+A*ra*(.10-.05*position.y);
    a = sp<1.5?vec3(.80, .50, .015):sp<2.5?vec3(.62, .58, .14):vec3(.02, .02, .02);
  }
  float nl = dot(A, uSunDir), ct = pow(sat(dot(-normalize(cameraPosition-p), uSunDir)), 2.);
  vec3 so = jour(p+vec3(0., .03, 0.)), am = ambientAt(p, vec3(0., 1., 0.)).rgb;
  vec3 c = a*so*(sat(nl*.8+.2)+.35*ct)/PI+a*am;
  vC = vec4(applyFog(c, p), 0.);
  gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
}
`,
    });
    this.lots = LOTS.map((element, i) => {
      const t = element.b / CARREAU;
      const n = Math.round(K * (1 / element.a ** 2 - 1 / element.b ** 2) * t * t);
      return this.lot(
        brins(n, element.v, element.a, element.b, hasard),
        brin,
        element.b,
        t,
        (element.v - 2) * 3 * n,
        i,
      );
    });
    this.fl = [
      this.lot(fleurs(Math.round((leger ? 26 : 34) * 4), 2.6, 8.5, hasard), fleur, 8.5, 2, 0, 6),
      this.lot(fleurs(Math.round((leger ? 10 : 15) * 25), 8, 30, hasard, 1), fleur, 30, 5, 0, 7),
    ];
    this.regle(this.part);
    this.fr = new THREE.Frustum();
    this.mx = new THREE.Matrix4();
    this.sp = new THREE.Sphere();
  }

  lot(g, mat, b, t, tri, i) {
    const R = b / t + 0.75;
    const liste = [];
    for (let x = -ceil(R); x <= ceil(R); x++) {
      for (let z = -ceil(R); z <= ceil(R); z++) {
        liste.push([x, z, hypot(x, z)]);
      }
    }

    liste.sort((premier, second) => premier[2] - second[2]);
    const V = liste.filter((p) => p[2] < R + 0.72);
    const instancedBufferAttribute = new THREE.InstancedBufferAttribute(
      new Float32Array(V.length * 4),
      4,
    );
    instancedBufferAttribute.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aO', instancedBufferAttribute);
    g.instanceCount = 0;
    const maillage = new THREE.Mesh(g, mat);
    maillage.frustumCulled = false;
    maillage.matrixAutoUpdate = false;
    maillage.renderOrder = 1;
    this.rendu.add(maillage, { shadow: [] });
    return { g, m: maillage, A: instancedBufferAttribute, V, b, t, tri, i };
  }

  /** Part des brins que l'on dessine, de 0 à 1 : moins nombreux, ils s'élargissent un peu. */
  regle(part) {
    this.part = part;
    for (const o of this.lots) {
      o.g.setDrawRange(0, floor((o.tri * part) / 9) * 9);
    }

    this.u.uAv.value.w = 0.00052 * sqrt(9200 / (this.K * part)) ** 0.8;
  }

  /** Suit l'observateur ; s'efface quand on prend de la hauteur. jour : quantième de l'année. */
  update(jour = 100, aPied = 1) {
    const camera = this.rendu.camera;
    const y = camera.position.y - GND;
    const k = 1 - clamp((y - 13) / 9);
    const on = k > 0.02 && hypot(camera.position.x + 10, camera.position.z) < 145;
    for (const o of [...this.lots, ...this.fl]) {
      o.m.visible = on;
    }

    if (!on) {
      return;
    }

    const u = this.u.uAv.value;
    u.x = aPied && y < 2.6 ? 1 : 0;
    u.y = jour;
    u.z = k;
    this.fr.setFromProjectionMatrix(
      this.mx.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    const S = this.sp;
    const cx = camera.position.x;
    const cz = camera.position.z;
    for (const o of [...this.lots, ...this.fl]) {
      this.carreaux(o, cx, cz, S);
    }
  }

  carreaux(o, cx, cz, S) {
    const t = o.t;
    const ix = floor(cx / t);
    const iz = floor(cz / t);
    const array = o.A.array;
    let compte = 0;
    S.radius = t * 0.72 + 0.25;
    for (const [i, j] of o.V) {
      const x = (ix + i) * t;
      const z = (iz + j) * t;
      const mx = x + t / 2;
      const mz = z + t / 2;
      if (
        hypot(max(0, Math.abs(mx - cx) - t / 2), max(0, Math.abs(mz - cz) - t / 2)) > o.b ||
        hypot(mx + 10, mz) > 91 + t
      ) {
        continue;
      }

      S.center.set(mx, GND + 0.12, mz);
      if (!this.fr.intersectsSphere(S) || nu(x, z, t)) {
        continue;
      }

      const h = (((ix + i) * 73856093) ^ ((iz + j) * 19349663) ^ (o.i * 83492791)) >>> 0;
      array[compte * 4] = x;
      array[compte * 4 + 1] = z;
      array[compte * 4 + 2] = (h >>> 5) % 8;
      array[compte * 4 + 3] = t;
      compte++;
    }

    o.g.instanceCount = compte;
    o.m.visible = compte > 0;
    o.A.needsUpdate = true;
  }
}
void PI;
void min;
