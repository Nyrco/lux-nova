import * as THREE from 'three';
import { Pass, rt } from './pass.js';
import { NOISE, LIGHT_UNIFORMS, LIGHT } from './glsl.js';

// Chaîne de post-traitement : occlusion ambiante, rayons volumétriques, bloom, adaptation de l'œil,
// rendu photographique.
const DEPTH = /* glsl */ `
uniform highp sampler2D uDepth;
uniform vec4 uProj;
uniform vec2 uNF;
float lin(float d) {
  float z = d*2.-1.;
  return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x));
}
vec3 vpos(vec2 uv) {
  float z = lin(textureLod(uDepth, uv, 0.).r);
  return vec3(((uv*2.-1.)*uProj.xy+uProj.zw)*z, -z);
}
`;

export class Post {
  constructor(renderer, G, q) {
    this.renderer = renderer;
    this.G = G;
    this.q = q;
    const V2 = () => new THREE.Vector2();
    const D = {
      uDepth: { value: null },
      uProj: { value: new THREE.Vector4() },
      uNF: { value: V2() },
    };
    this.D = D;
    const H = `
precision highp float;
precision highp int;
precision highp sampler3D;
in vec2 vUv;
layout(location = 0) out vec4 o;
`;
    this.ao = new Pass(
      `
${H}${NOISE}${DEPTH}uniform vec2 uPx;
uniform float uRad;
void main() {
  float d0 = textureLod(uDepth, vUv, 0.).r;
  if (d0>=1.) {
    o = vec4(1.);
    return;
  }
  vec3 p = vpos(vUv);
  vec3 l = p-vpos(vUv-vec2(uPx.x, 0.)), r = vpos(vUv+vec2(uPx.x, 0.))-p, b = p-vpos(vUv-vec2(0., uPx.y)), t = vpos(vUv+vec2(0., uPx.y))-p;
  vec3 dx = abs(l.z)<abs(r.z)?l:r, dy = abs(b.z)<abs(t.z)?b:t;
  vec3 n = normalize(cross(dx, dy));
  float a = 0.;
  vec2 px = floor(gl_FragCoord.xy);
  float rot = fract(52.9829189*fract(dot(mod(px, 4.)*7.3+3.1, vec2(.06711056, .00583715))))*6.2832;
  rot = (mod(px.x, 4.)+mod(px.y, 4.)*4.)/16.*6.2832;
  float R = uRad*clamp(.6-p.z*.02, .7, 3.2);
  float sr = R/(-p.z*uProj.y*2.);
  sr = clamp(sr, uPx.y*3., .22);
  R = sr*(-p.z*uProj.y*2.);
  const int N = 14;
  float asp = uProj.y/uProj.x;
  for (int i = 0; i<N; i++) {
    float f = (float(i)+.5+hash12(mod(px, 4.))*.6)/float(N);
    float an = rot+f*6.2832*2.4;
    vec2 o2 = vec2(cos(an)*asp, sin(an))*sr*f*f*.98+vec2(0.);
    vec3 v = vpos(vUv+o2)-p;
    float vv = dot(v, v);
    float vn = dot(v, n)/sqrt(vv+1e-5);
    float fall = sat(1.-vv/(R*R));
    a += max(0., vn-.06-.002*-p.z/max(sqrt(vv), .02)*.15)*fall;
  }
  float ao = 1.-a/float(N)*2.6;
  o = vec4(pow(sat(ao), 1.35), -p.z, 0., 1.);
}
`,
      { ...D, uPx: { value: V2() }, uRad: { value: 1.6 } },
    );
    this.blur = new Pass(
      `
${H}uniform sampler2D uT;
uniform vec2 uPx;
uniform int uCh;
void main() {
  vec4 c = textureLod(uT, vUv, 0.);
  float z = uCh==0?c.g:c.a;
  vec4 s = vec4(0.);
  float w = 0.;
  for (int y = -2; y<2; y++)for(int x = -2; x<2; x++) {
    vec4 t = textureLod(uT, vUv+(vec2(x, y)+.5)*uPx, 0.);
    float tz = uCh==0?t.g:t.a;
    float k = exp(-abs(tz-z)/(.02*z+.05));
    s += t*k;
    w += k;
  }
  o = s/max(w, 1e-4);
  if (uCh==0)o.g = z;
  else o.a = z;
}
`,
      { uT: { value: null }, uPx: { value: V2() }, uCh: { value: 0 } },
    );
    // Rayons volumétriques : poussière et encens à l'intérieur, brume légère dehors
    this.vol = new Pass(
      `
${H}${NOISE}${LIGHT_UNIFORMS}${LIGHT}${DEPTH}uniform mat4 uCamW;
uniform vec4 uVol;
uniform float uFr;
void main() {
  vec3 vp = vpos(vUv);
  float L = length(vp);
  vec3 rd = (uCamW*vec4(vp/L, 0.)).xyz;
  vec3 ro = cameraPosition;
  float M = min(L, uVol.x);
  const int N = 26;
  float j = fract(52.9829189*fract(dot(gl_FragCoord.xy+uFr*5.588, vec2(.06711056, .00583715))));
  float mu = dot(rd, uSunDir);
  float ph = mix((1.-.49)/pow(1.49-1.4*mu, 1.5), 1., .35)/(4.*PI);
  vec3 s = vec3(0.);
  float pt = 0.;
  for (int i = 0; i<N; i++) {
    float x = (float(i)+j)/float(N);
    float t = M*x*x*.55+M*x*.45;
    float dt = t-pt;
    pt = t;
    vec3 P = ro+rd*t;
    float ind = 0.;
    vec3 g = (P-uPrMin.xyz)/uPrMin.w;
    if (uPrN.w>.5&&g.x>1.&&g.z>1.&&g.x<uPrN.x-1.&&g.z<uPrN.z-1.&&g.y>0.&&g.y<uPrN.y-1.) {
      vec4 a, b, c;
      prFetch(g, floor(g.y), a, b, c);
      ind = 1.-smoothstep(.10, .34, b.x/max(uSH[0].y*.282, 1e-4));
    }
    float den = mix(uVol.z*exp(-max(P.y, 0.)/18.), uVol.y, ind);
    if (den<1e-5)continue;
    vec3 S = sunFast(P)*uSunCol*ph;
    s += S*den*dt;
  }
  o = vec4(s, -vp.z);
}
`,
      {
        ...G,
        ...D,
        uCamW: { value: new THREE.Matrix4() },
        uVol: { value: new THREE.Vector4(120, 0.0075, 0.0006, 0) },
        uFr: { value: 0 },
      },
    );
    // Les cartes à demi-résolution sont remises à l'échelle en respectant la profondeur : pas de
    // liseré clair ou sombre aux silhouettes.
    this.comp = new Pass(
      `
${H}${DEPTH}uniform sampler2D uC, uA, uV;
uniform vec2 uOn;
float lm(vec3 c) {
  return dot(c, vec3(.3, .59, .11));
}
vec4 monte(sampler2D t, float z, bool g) {
  vec2 n = vec2(textureSize(t, 0)), q = vUv*n-.5;
  ivec2 b = ivec2(floor(q)), m = ivec2(n)-1;
  vec2 f = q-vec2(b);
  vec4 s = vec4(0.);
  float w = 0.;
  for (int i = 0; i<4; i++) {
    ivec2 d = ivec2(i&1, i>>1);
    vec4 c = texelFetch(t, clamp(b+d, ivec2(0), m), 0);
    float k = ((d.x==1?f.x:1.-f.x)*(d.y==1?f.y:1.-f.y)+.03)/(.04+abs((g?c.g:c.a)-z)/(.012*z+.02));
    s += c*k;
    w += k;
  }
  return s/w;
}
void main() {
  vec4 c = textureLod(uC, vUv, 0.);
  vec3 k = c.rgb;
  {
    ivec2 p = ivec2(gl_FragCoord.xy);
    vec4 n[8];
    n[0] = texelFetch(uC, p+ivec2(1, 0), 0);
    n[1] = texelFetch(uC, p+ivec2(-1, 0), 0);
    n[2] = texelFetch(uC, p+ivec2(0, 1), 0);
    n[3] = texelFetch(uC, p+ivec2(0, -1), 0);
    n[4] = texelFetch(uC, p+ivec2(1, 1), 0);
    n[5] = texelFetch(uC, p+ivec2(-1, 1), 0);
    n[6] = texelFetch(uC, p+ivec2(1, -1), 0);
    n[7] = texelFetch(uC, p+ivec2(-1, -1), 0);
    float a = 0., b = 0., d = 0., al = 0.;
    for (int i = 0; i<8; i++) {
      float l = lm(n[i].rgb);
      al += n[i].a;
      if (l>a) {
        d = b;
        b = a;
        a = l;
      } else if (l>b) {
        d = b;
        b = l;
      } else if (l>d)d = l;
    }
    float l = lm(k);
    if (al>.3&&l>d*1.35+.004)k *= (d*1.35+.004)/l;
  }
  if (uOn.x+uOn.y>.5) {
    float z = lin(textureLod(uDepth, vUv, 0.).r);
    if (uOn.x>.5) {
      float a = monte(uA, z, true).r;
      k *= mix(1., a, clamp(c.a, 0., 1.)*.95+.05);
    }
    if (uOn.y>.5)k += max(monte(uV, z, false).rgb, vec3(0.));
  }
  k = min(max(k, vec3(0.)), vec3(60.));
  if (!(k.r<1e3))k = vec3(0.);
  o = vec4(k, 1.);
}
`,
      { ...D, uC: { value: null }, uA: { value: null }, uV: { value: null }, uOn: { value: V2() } },
    );
    this.down = new Pass(
      `
${H}uniform sampler2D uT;
uniform vec2 uPx;
uniform float uF;
void main() {
  vec3 s = vec3(0.);
  float w = 0.;
#define T(x,y,k) {vec3 c=textureLod(uT,vUv+vec2(x,y)*uPx,0.).rgb;float q=(k)/(1.+uF*max(max(c.r,c.g),c.b));s+=c*q;w+=q;}
  T(0, 0, .125)T(-1, -1, .125)T(1, -1, .125)T(-1, 1, .125)T(1, 1, .125)T(-2, 0, .0625)T(2, 0, .0625)T(0, -2, .0625)T(0, 2, .0625)T(-2, -2, .03125)T(2, -2, .03125)T(-2, 2, .03125)T(2, 2, .03125) o = vec4(s/w, 1.);
}
`,
      { uT: { value: null }, uPx: { value: V2() }, uF: { value: 0 } },
    );
    this.up = new Pass(
      `
${H}uniform sampler2D uT;
uniform vec2 uPx;
uniform float uK;
void main() {
  vec3 s = textureLod(uT, vUv, 0.).rgb*4.;
  for (int i = 0; i<4; i++) {
    vec2 d = vec2(i<2?-1.:1., (i&1)==0?-1.:1.);
    s += textureLod(uT, vUv+d*uPx, 0.).rgb;
  }
  s += 2.*(textureLod(uT, vUv+vec2(uPx.x, 0.), 0.).rgb+textureLod(uT, vUv-vec2(uPx.x, 0.), 0.).rgb+textureLod(uT, vUv+vec2(0., uPx.y), 0.).rgb+textureLod(uT, vUv-vec2(0., uPx.y), 0.).rgb);
  o = vec4(s/16.*uK, 1.);
}
`,
      { uT: { value: null }, uPx: { value: V2() }, uK: { value: 1 } },
      {
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        transparent: true,
      },
    );
    this.expo = new Pass(
      `
${H}uniform sampler2D uT, uP;
uniform float uK;
uniform vec3 uE;
void main() {
  float s = 0., w = 0.;
  for (int y = 0; y<6; y++)for(int x = 0; x<8; x++) {
    vec2 p = (vec2(x, y)+.5)/vec2(8., 6.);
    vec3 c = textureLod(uT, p, 0.).rgb;
    float k = exp(-dot(p-.5, p-.5)*3.5);
    s += log(max(dot(c, vec3(.2126, .7152, .0722)), 1e-4))*k;
    w += k;
  }
  float l = exp(s/w);
  float e = clamp(uE.x/pow(l, .80), uE.y, uE.z);
  float pr = texture(uP, vec2(.5)).r;
  o = vec4(uK>=1.||!(pr>0.)?e:mix(pr, e, uK), 0., 0., 1.);
}
`,
      {
        uT: { value: null },
        uP: { value: null },
        uK: { value: 1 },
        uE: { value: new THREE.Vector3(0.36, 0.2, 7.0) },
      },
    );
    this.final = new Pass(
      `
${H}${NOISE}uniform sampler2D uC, uB, uX;
uniform vec2 uRes, uSrc;
uniform vec4 uGr;
uniform float uFr, uSharp, uFx, uFade;
uniform vec3 uWb;
vec3 agx(vec3 v) {
  const mat3 a = mat3(.842479062253094, .0423282422610123, .0423756549057051, .0784335999999992, .878468636469772, .0784336, .0792237451477643, .0791661274605434, .879142973793104);
  const float mn = -12.47393, mx = 4.026069;
  v = a*v;
  v = clamp(log2(max(v, 1e-10)), mn, mx);
  v = (v-mn)/(mx-mn);
  vec3 x2 = v*v, x4 = x2*x2;
  return 15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232;
}
vec3 agxE(vec3 v) {
  const mat3 a = mat3(1.19687900512017, -.0528968517574562, -.0529716355144438, -.0980208811401368, 1.15190312990417, -.0980434501171241, -.0990297440797205, -.0989611768448433, 1.15107367264116);
  return a*v;
}
vec3 fx(vec2 uv) {
  vec2 p = 1./uSrc;
  vec3 m = textureLod(uC, uv, 0.).rgb;
  if (uFx>.5) {
    vec3 lm = vec3(.299, .587, .114);
#define TL(v) dot(v/(1.+v),lm)
    vec3 a = textureLod(uC, uv+vec2(-1, -1)*p, 0.).rgb, b = textureLod(uC, uv+vec2(1, -1)*p, 0.).rgb, c = textureLod(uC, uv+vec2(-1, 1)*p, 0.).rgb, d = textureLod(uC, uv+vec2(1, 1)*p, 0.).rgb;
    float A = TL(a), B = TL(b), C = TL(c), D = TL(d), M = TL(m);
    vec2 g = vec2(-((A+B)-(C+D)), ((A+C)-(B+D)));
    float r = max((A+B+C+D)*.03125, .0078);
    float k = 1./(min(abs(g.x), abs(g.y))+r);
    g = clamp(g*k, -8., 8.)*p;
    vec3 e = .5*(textureLod(uC, uv+g*(1./3.-.5), 0.).rgb+textureLod(uC, uv+g*(2./3.-.5), 0.).rgb);
    vec3 f = e*.5+.25*(textureLod(uC, uv-g*.5, 0.).rgb+textureLod(uC, uv+g*.5, 0.).rgb);
    float F = TL(f);
    float lo = min(M, min(min(A, B), min(C, D))), hi = max(M, max(max(A, B), max(C, D)));
    m = (F<lo||F>hi)?e:f;
  }
  if (uSharp>0.) {
    vec3 n = textureLod(uC, uv+vec2(0, p.y), 0.).rgb, s = textureLod(uC, uv-vec2(0, p.y), 0.).rgb, e = textureLod(uC, uv+vec2(p.x, 0), 0.).rgb, w = textureLod(uC, uv-vec2(p.x, 0), 0.).rgb;
    vec3 av = (n+s+e+w)*.25;
    vec3 q = m+(m-av)*uSharp;
    m = clamp(q, min(m, min(min(n, s), min(e, w)))*.85, max(m, max(max(n, s), max(e, w)))*1.15);
  }
  return m;
}
void main() {
  vec3 c = fx(vUv);
  float e = texture(uX, vec2(.5)).r;
  vec3 b = texture(uB, vUv).rgb;
  c = mix(c, b*.304, uGr.x);
  c *= e*uWb;
  vec2 q = vUv-.5;
  float v = 1.-dot(q, q)*uGr.y;
  c *= v*v;
  c = agx(c);
  // étalonnage : ombres légèrement bleues, hautes lumières miel
  float l = dot(c, vec3(.2126, .7152, .0722));
  c = pow(max(c, 0.), vec3(1.12+uGr.w));
  c = l*0.+mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, uGr.z);
  c += mix(vec3(-.006, .0, .012), vec3(.012, .004, -.012), smoothstep(.1, .8, l));
  c = agxE(c);
  c = clamp(c, 0., 1.);
  c += (hash12(gl_FragCoord.xy+fract(uFr*.137)*311.)-.5)*(.012+.01*(1.-l));
  o = vec4(c*uFade, 1.);
}
`,
      {
        uC: { value: null },
        uB: { value: null },
        uX: { value: null },
        uRes: { value: V2() },
        uSrc: { value: V2() },
        uGr: { value: new THREE.Vector4(0.05, 0.4, 1.34, 0.24) },
        uFr: { value: 0 },
        uSharp: { value: 0.25 },
        uFx: { value: 0 },
        uFade: { value: 1 },
        uWb: { value: new THREE.Vector3(1, 1, 1) },
      },
    );
    this.ex = [0, 1].map(() =>
      rt(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }),
    );
    this.exi = 0;
    this.first = true;
    this.fr = 0;
  }

  resize(largeur, hauteur) {
    for (const k of ['main', 'aoA', 'aoB', 'vA', 'vB', 'hdr']) {
      this[k]?.dispose();
    }

    this.bl?.forEach((b) => b.dispose());
    this.w = largeur;
    this.h = hauteur;
    const q = this.q;
    const depthTexture = new THREE.DepthTexture(largeur, hauteur, THREE.UnsignedIntType);
    depthTexture.minFilter = depthTexture.magFilter = THREE.NearestFilter;
    this.main = rt(largeur, hauteur, {
      samples: q.msaa,
      depthTexture: depthTexture,
      depthBuffer: true,
    });
    const hw = Math.max(2, largeur >> 1);
    const hh = Math.max(2, hauteur >> 1);
    if (q.ao) {
      this.aoA = rt(hw, hh);
      this.aoB = rt(hw, hh);
    }

    if (q.vol) {
      this.vA = rt(hw, hh);
      this.vB = rt(hw, hh);
    }

    this.hdr = rt(largeur, hauteur);
    this.bl = [];
    let bw = largeur;
    let bh = hauteur;
    for (let i = 0; i < 6; i++) {
      bw = Math.max(2, bw >> 1);
      bh = Math.max(2, bh >> 1);
      this.bl.push(rt(bw, bh));
    }
  }

  render(camera, dt, target = null) {
    const renderer = this.renderer;
    const D = this.D;
    const q = this.q;
    const hw = this.w >> 1;
    const hh = this.h >> 1;
    this.fr++;
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    D.uDepth.value = this.main.depthTexture;
    const elements = camera.projectionMatrix.elements;
    D.uProj.value.set(
      1 / elements[0],
      1 / elements[5],
      elements[8] / elements[0],
      elements[9] / elements[5],
    );
    D.uNF.value.set(camera.near, camera.far);
    if (q.ao) {
      this.ao.u.uPx.value.set(1 / this.w, 1 / this.h);
      this.ao.render(renderer, this.aoA);
      this.blur.u.uT.value = this.aoA.texture;
      this.blur.u.uPx.value.set(1 / hw, 1 / hh);
      this.blur.u.uCh.value = 0;
      this.blur.render(renderer, this.aoB);
    }

    if (q.vol) {
      this.vol.u.uCamW.value.copy(camera.matrixWorld);
      this.vol.u.uFr.value = 0;
      this.vol.material.uniforms.cameraPosition = { value: camera.position };
      this.vol.render(renderer, this.vA);
      this.blur.u.uT.value = this.vA.texture;
      this.blur.u.uPx.value.set(1 / hw, 1 / hh);
      this.blur.u.uCh.value = 1;
      this.blur.render(renderer, this.vB);
    }

    const c = this.comp.u;
    c.uC.value = this.main.texture;
    c.uA.value = q.ao ? this.aoB.texture : null;
    c.uV.value = q.vol ? this.vB.texture : null;
    c.uOn.value.set(q.ao ? 1 : 0, q.vol ? 1 : 0);
    this.comp.render(renderer, this.hdr);
    let src = this.hdr;
    this.bl.forEach((b, i) => {
      this.down.u.uT.value = src.texture;
      this.down.u.uPx.value.set(1 / src.width, 1 / src.height);
      this.down.u.uF.value = i === 0 ? 0.25 : 0;
      this.down.render(renderer, b);
      src = b;
    });
    const last = this.bl[this.bl.length - 1];
    const e = this.expo.u;
    e.uT.value = last.texture;
    e.uP.value = this.ex[this.exi].texture;
    e.uK.value = this.first ? 1 : 1 - Math.exp(-dt * 1.6);
    this.expo.render(renderer, this.ex[1 - this.exi]);
    this.exi = 1 - this.exi;
    this.first = false;
    for (let i = this.bl.length - 1; i > 0; i--) {
      this.up.u.uT.value = this.bl[i].texture;
      this.up.u.uPx.value.set(1 / this.bl[i].width, 1 / this.bl[i].height);
      this.up.u.uK.value = 0.75;
      this.up.render(renderer, this.bl[i - 1]);
    }

    const f = this.final.u;
    f.uC.value = this.hdr.texture;
    f.uB.value = this.bl[0].texture;
    f.uX.value = this.ex[this.exi].texture;
    f.uSrc.value.set(this.w, this.h);
    f.uFr.value = this.fr % 1000;
    f.uFx.value = q.fxaa ? 1 : 0;
    this.final.render(renderer, target);
    renderer.autoClear = autoClear;
  }
}
