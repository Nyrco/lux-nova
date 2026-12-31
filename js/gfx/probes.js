import * as THREE from 'three';
import { Pass, rt } from './pass.js';
import { NOISE, LIGHT_UNIFORMS, LIGHT } from './glsl.js';
import { LAYER } from './shadows.js';

// Volume de sondes d'ambiante. À chaque pas on regarde l'édifice depuis une direction du ciel
// (profondeur + couleur des
// vitraux) et chaque sonde accumule la lumière qui lui parvient vraiment. L'intérieur s'assombrit
// donc à mesure que les
// voûtes se ferment, puis se colore quand les verrières sont posées.
export class Probes {
  constructor(renderer, G, { min, max, step = 1.4, dirs = 128, res = 640 }) {
    this.renderer = renderer;
    this.G = G;
    this.step = step;
    this.dirs = dirs;
    const nx = Math.ceil((max.x - min.x) / step);
    const ny = Math.ceil((max.y - min.y) / step);
    const nz = Math.ceil((max.z - min.z) / step);
    this.n = [nx, ny, nz];
    this.min = min;
    const cols = Math.max(1, Math.floor(1024 / nx));
    const rows = Math.ceil(ny / cols);
    const w = cols * nx;
    const h = rows * nz;
    this.w = w;
    this.h = h;
    const mk = () => rt(w, h, { count: 3 });
    this.acc = mk();
    this.fil = mk();
    this.av = mk();
    this.ap = mk();
    this.disp = mk(); // tour en cours, filtre, moyenne avant et après, atlas affiché
    const depthTexture = new THREE.DepthTexture(res, res, THREE.UnsignedIntType);
    depthTexture.minFilter = depthTexture.magFilter = THREE.NearestFilter;
    this.map = rt(res, res, { depthTexture: depthTexture, depthBuffer: true });
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.center = new THREE.Vector3((min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2);
    this.R = Math.hypot(max.x - min.x, max.y - min.y, max.z - min.z) / 2;
    G.uPrMin.value.set(min.x, min.y, min.z, step);
    G.uPrN.value.set(nx, ny, nz, 0);
    G.uPrAtl.value.set(cols, rows, 1 / w, 1 / h);
    this.mat = new THREE.Matrix4();
    this.bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this.accPass = new Pass(
      `
precision highp float;
precision highp int;
precision highp sampler3D;
in vec2 vUv;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
layout(location = 2) out vec4 o2;
${NOISE}${LIGHT_UNIFORMS}${LIGHT} uniform highp sampler2D uDep;
uniform sampler2D uCol;
uniform mat4 uM;
uniform vec3 uW;
uniform float uInv, uAlb;
// Sonde prise dans l'épaisseur d'un mur : le biais de profondeur la croirait dehors, et le jour baverait sur les voûtes.
// On l'éteint ; le filtre lui rend ensuite la clarté du côté le plus sombre.
bool mur(vec3 P) {
  if (P.y<-.4||P.y>uPlan[1].z||P.x<uPlan[0].x-1.02)return false;
  float ax = abs(P.x), az = abs(P.z);
  bool bas = P.y<uPlan[0].y;
  vec2 c = P.xz-vec2(31.25, 0.);
  if (c.x>0.) {
    float a = atan(c.y, c.x), k = clamp(floor(a/.628319+.5), -2., 2.)*.628319, r = length(c), u = r*cos(a-k);
    if (!bas)return u>5.2&&u<6.65;
    if (abs(r-6.25)<.9&&abs(fract(a/.628319)-.5)*.628319*r<.9)return true;
    if (u>11.2&&u<12.55)return true;
    float d = length(c-12.24*vec2(cos(k), sin(k)));
    return u>11.2&&d>2.65&&d<3.65&&P.y<uPlan[1].x;
  }
  // piles : la sonde prise dedans s'éteindrait peu à peu, et noircirait les gens qui passent auprès
  if (bas&&ax>5.3&&abs(az-6.25)<.95&&abs(fract(ax/6.25+.5)-.5)*6.25<.95)return true;
  if (P.x<uPlan[0].x+.93)return az<19.7; // façade
  if (P.x<uPlan[0].w+.9&&az>(bas?13.1:6.8))return az>17.8&&az<19.7||P.x>uPlan[0].w-.9; // tours
  if (ax<6.95&&az>(bas?13.1:6.8))return az>17.9&&az<19.6||ax>5.55; // bras du transept
  if (bas)return az>11.85&&az<13.15;
  return ax>5.55&&az>5.55&&az<6.75;
}
void main() {
  vec2 px = gl_FragCoord.xy-.5;
  vec2 t = floor(px/uPrN.xz);
  vec2 c = px-t*uPrN.xz;
  float s = t.x+t.y*uPrAtl.x;
  vec3 P = uPrMin.xyz+(vec3(c.x, s, c.y)+.5)*uPrMin.w;
  vec3 q = (uM*vec4(P, 1.)).xyz;
  float dz = texture(uDep, q.xy).r;
  vec4 g = texture(uCol, q.xy);
  vec4 a, b, e;
  prFetch(vec3(c.x+.5, 0., c.y+.5), s, a, b, e);
  vec3 prev = vec3(a.x, b.x, e.x);
  vec3 L;
  float vis = step(q.z-.0022, dz);
  vec3 tint = g.a<q.z-.0015?mix(vec3(lum(g.rgb)), g.rgb, .68)*1.6:vec3(1.);
  if (vis>.5) {
    if (uW.y>0.) {
      L = textureLod(uSky, hemiOct(uW), 4.).rgb;
      L = mix(vec3(lum(L)), L, .62)*1.12*tint;
    } else {
      float gy = -.3;
      float tt = (gy-P.y)/min(uW.y, -.02);
      vec3 H = P+uW*max(tt, 0.);
      vec3 hq = (H-uPrMin.xyz)/uPrMin.w;
      vec3 ir;
      if (hq.x>1.&&hq.z>1.&&hq.x<uPrN.x-1.&&hq.z<uPrN.z-1.) {
        vec4 a3, b3, c3;
        prFetch(vec3(hq.x, 0., hq.z), 1., a3, b3, c3);
        ir = max(vec3(a3.x+a3.z, b3.x+b3.z, c3.x+c3.z), vec3(0.));
      } else ir = skyIrr(vec3(0, 1, 0));
      float fin = step(abs(H.z), 12.)*step(-68., H.x)*step(H.x, 44.);
      vec3 ga = mix(mix(vec3(.23, .215, .13), vec3(.80, .83, .88), uSeason.x*.8), vec3(.50, .45, .36), fin);
      L = ga*(ir+uSunCol*sunFast(H+vec3(0., .35, 0.))*max(uSunDir.y, 0.)/PI)*tint;
    }
  } else L = prev*uAlb;
  if (mur(P))L = vec3(0.);
  L *= uInv;
  o0 = vec4(L.r, L.r*uW);
  o1 = vec4(L.g, L.g*uW);
  o2 = vec4(L.b, L.b*uW);
}
`,
      {
        ...G,
        uDep: { value: depthTexture },
        uCol: { value: this.map.texture },
        uM: { value: this.mat },
        uW: { value: new THREE.Vector3() },
        uInv: { value: 1 },
        uAlb: { value: 0.5 },
      },
      {
        blending: THREE.CustomBlending,
        blendEquation: THREE.AddEquation,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        blendSrcAlpha: THREE.OneFactor,
        blendDstAlpha: THREE.OneFactor,
        transparent: true,
      },
    );
    this.accPass.u.uPrN = { value: G.uPrN.value }; // l'accumulation lit toujours l'atlas
    const U = () => ({
      a: { value: null },
      b: { value: null },
      c: { value: null },
      d: { value: null },
      e: { value: null },
      f: { value: null },
      k: { value: 1 },
    });
    const T3 = `
precision highp float;
precision highp int;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
layout(location = 2) out vec4 o2;
uniform highp sampler2D a, b, c, d, e, f;
uniform float k;
`;
    this.mix = new Pass(
      T3 +
        `
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  o0 = mix(texelFetch(a, p, 0), texelFetch(d, p, 0), k);
  o1 = mix(texelFetch(b, p, 0), texelFetch(e, p, 0), k);
  o2 = mix(texelFetch(c, p, 0), texelFetch(f, p, 0), k);
}
`,
      U(),
      { blending: THREE.NoBlending },
    );
    // chaque sonde ne voit les vitraux que dans quelques directions : on la moyenne avec ses
    // voisines de même clarté, jamais du
    // dehors vers le dedans. Une sonde noyée dans la maçonnerie (noire) prend la clarté du côté le
    // plus sombre.
    this.flou = new Pass(
      T3 +
        `
const ivec3 N = ivec3(${nx}, ${ny}, ${nz});
const int C = ${cols};
float lu(vec4 x, vec4 y, vec4 z) {
  return dot(vec3(x.x, y.x, z.x), vec3(.2126, .7152, .0722));
}
bool ici(ivec2 q, int s, int m, int n, int j, out ivec2 o) {
  int h = s+j;
  ivec2 g = q+ivec2(m, n);
  if (h<0||h>=N.y||g.x<0||g.y<0||g.x>=N.x||g.y>=N.z)return false;
  o = ivec2(h%C, h/C)*N.xz+g;
  return true;
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), t = p/N.xz, q = p-t*N.xz, o;
  int s = t.x+t.y*C;
  vec4 A = texelFetch(a, p, 0), B = texelFetch(b, p, 0), E = texelFetch(c, p, 0);
  float l0 = lu(A, B, E), W = 0., bas = 1e9;
  const float VIDE = 2e-4;
  if (l0<VIDE) {
    for (int j = -1; j<2; j++)for(int n = -1; n<2; n++)for(int m = -1; m<2; m++) {
      if (!ici(q, s, m, n, j, o))continue;
      float l = lu(texelFetch(a, o, 0), texelFetch(b, o, 0), texelFetch(c, o, 0));
      if (l>VIDE)bas = min(bas, l);
    }
    l0 = bas<1e8?bas*1.4:0.;
  }
  vec4 x = vec4(0.), y = x, r = x;
  if (l0>0.)for(int j = -1; j<2; j++)for(int n = -1; n<2; n++)for(int m = -1; m<2; m++) {
    if (!ici(q, s, m, n, j, o))continue;
    vec4 u = texelFetch(a, o, 0), v = texelFetch(b, o, 0), w = texelFetch(c, o, 0);
    float l = lu(u, v, w);
    if (l<VIDE)continue;
    float M = max(l, l0), i = max(smoothstep(3.2, 1.5, M/min(l, l0)), smoothstep(.10, .045, M))*float((2-abs(j))*(2-abs(n))*(2-abs(m)));
    x += u*i;
    y += v*i;
    r += w*i;
    W += i;
  }
  if (W<=0.) {
    x = A;
    y = B;
    r = E;
    W = 1.;
  }
  o0 = mix(texelFetch(d, p, 0), x/W, k);
  o1 = mix(texelFetch(e, p, 0), y/W, k);
  o2 = mix(texelFetch(f, p, 0), r/W, k);
}
`,
      U(),
      { blending: THREE.NoBlending },
    );
    this.i = 0;
    this.cycle = 0;
    this.off = 0;
    this.k = 1;
    this.nt = 0;
    const r = renderer;
    r.setClearColor(0, 0);
    for (const t of [this.acc, this.fil, this.av, this.ap, this.disp]) {
      r.setRenderTarget(t);
      r.clear();
    }

    r.setRenderTarget(null);
    G.uPr0.value = this.disp.textures[0];
    G.uPr1.value = this.disp.textures[1];
    G.uPr2.value = this.disp.textures[2];
  }

  /** Direction n° i d'une suite de Fibonacci sphérique, décalée à chaque cycle. */
  dir(i) {
    const dirs = this.dirs;
    const y = 1 - (2 * (i + ((0.5 + this.cycle * 0.6180339) % 1))) / dirs;
    const racine = Math.sqrt(1 - y * y);
    const p = i * 2.399963 + this.off;
    return new THREE.Vector3(Math.cos(p) * racine, y, Math.sin(p) * racine);
  }

  stepOnce(scene, swap) {
    const renderer = this.renderer;
    const dirs = this.dirs;
    const idx = (this.i * 37) % dirs;
    const point = this.dir(idx);
    const cam = this.cam;
    const R = this.R;
    const center = this.center;
    cam.left = cam.bottom = -R;
    cam.right = cam.top = R;
    cam.near = 0;
    cam.far = 2 * R;
    cam.position.set(center.x + point.x * R, center.y + point.y * R, center.z + point.z * R);
    cam.up.set(Math.abs(point.y) > 0.95 ? 1 : 0, Math.abs(point.y) > 0.95 ? 0 : 1, 0);
    cam.lookAt(center);
    cam.updateMatrixWorld(true);
    cam.updateProjectionMatrix();
    this.mat.copy(this.bias).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    renderer.setRenderTarget(this.map);
    renderer.setClearColor(0xffffff, 1);
    renderer.clear(true, true, false);
    cam.layers.set(LAYER.PROBE);
    swap(true, true);
    renderer.render(scene, cam);
    swap(false);
    cam.layers.set(LAYER.GLASS);
    swap('glass', 0.3);
    renderer.render(scene, cam);
    swap(false);
    const u = this.accPass.u;
    u.uW.value.copy(point);
    u.uInv.value = 1 / dirs / this.G.uPrY.value;
    this.accPass.render(renderer, this.acc); // rapporté à la clarté du ciel du moment
    if (++this.i >= dirs) {
      this.i = 0;
      this.cycle++;
      this.off += 1.7;
      this.nt++;
      this.passe(this.flou, this.acc, this.av, 1, this.fil);
      const t = this.av;
      this.av = this.ap;
      this.ap = t;
      this.passe(this.flou, this.fil, this.av, this.k, this.ap);
      renderer.setRenderTarget(this.acc);
      renderer.setClearColor(0, 0);
      renderer.clear(true, false, false);
      this.G.uPrN.value.w = 1;
    }
  }

  /** flou : s -> dst, mêlé à v ; mix : fondu de v (k = 0) vers s (k = 1). */
  passe(p, s, v, k, dst) {
    const u = p.u;
    const textures = s.textures;
    const B = v.textures;
    const [x, y] = p === this.flou ? [textures, B] : [B, textures];
    u.a.value = x[0];
    u.b.value = x[1];
    u.c.value = x[2];
    u.d.value = y[0];
    u.e.value = y[1];
    u.f.value = y[2];
    u.k.value = k;
    p.render(this.renderer, dst);
  }

  /**
   * Rend toute la mémoire graphique : sans cela chaque édifice reconstruit laisse la sienne
   * derrière lui.
   */
  dispose() {
    for (const t of [this.acc, this.fil, this.av, this.ap, this.disp, this.map]) {
      t.depthTexture?.dispose();
      t.dispose();
    }

    for (const maillage of [this.accPass, this.mix, this.flou]) {
      maillage.material.dispose();
    }

    for (const k of ['uPr0', 'uPr1', 'uPr2']) {
      this.G[k].value = null;
    }
  }

  montre(t) {
    this.passe(this.mix, this.ap, this.av, t, this.disp);
  }

  /** Convergence complète (chargement, saut dans le temps). */
  bake(scene, swap, cycles = 1) {
    const renderer = this.renderer;
    const autoClear = renderer.autoClear;
    const dirs = this.dirs;
    renderer.autoClear = false;
    renderer.setClearColor(0, 0);
    // on repart du noir : deux tours rapides donnent les rebonds, puis un tour complet. Partir de
    // l'état précédent laisserait un voile de ciel dans la nef.
    for (const t of [this.acc, this.disp]) {
      renderer.setRenderTarget(t);
      renderer.clear(true, false, false);
    }

    const tour = (nombre, k) => {
      this.dirs = nombre;
      this.i = 0;
      this.k = k;
      for (let i = 0; i < nombre; i++) {
        this.stepOnce(scene, swap);
      }

      this.montre(1);
    };

    const vif = dirs > 60 ? 32 : 14;
    tour(vif, 1);
    tour(vif, 1);
    for (let c = 0; c < cycles; c++) {
      tour(dirs, 1 / (c + 1));
    }

    this.dirs = dirs;
    this.nt = 0;
    this.moy = cycles;
    renderer.autoClear = autoClear;
  }

  update(scene, swap, nombre = 1) {
    const autoClear = this.renderer.autoClear;
    this.renderer.autoClear = false;
    this.k = Math.max(0.2, 1 / (this.nt + (this.moy || 0) + 1));
    for (let i = 0; i < nombre; i++) {
      this.stepOnce(scene, swap);
    }

    if (this.cycle > 0) {
      this.montre(this.nt ? (this.i + 1) / this.dirs : 1);
    }

    this.renderer.autoClear = autoClear;
  }
}
