import * as THREE from 'three';
import { Pass, rt } from './pass.js';

// Bruits peints par le processeur graphique au chargement. Les matières, elles, sont photographiées
// : gfx/photos.js.
const N = /* glsl */ `
precision highp float;
precision highp int;
in vec2 vUv;
layout(location = 0) out vec4 o;
#define PI 3.14159265
float h1(vec2 p) {
  vec3 q = fract(vec3(p.xyx)*.1031);
  q += dot(q, q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
vec2 h2(vec2 p) {
  vec3 q = fract(vec3(p.xyx)*vec3(.1031, .1030, .0973));
  q += dot(q, q.yzx+33.33);
  return fract((q.xx+q.yz)*q.zy);
}
float vn(vec2 p, vec2 n) {
  vec2 i = floor(p), f = fract(p);
  f = f*f*f*(f*(f*6.-15.)+10.);
  vec2 a = mod(i, n), b = mod(i+1., n);
  return mix(mix(h1(a), h1(vec2(b.x, a.y)), f.x), mix(h1(vec2(a.x, b.y)), h1(b), f.x), f.y);
}
float fb(vec2 u, vec2 n, int k) {
  float a = .5, s = 0.;
  for (int i = 0; i<k; i++) {
    s += a*vn(u*n+float(i)*3., n);
    n *= 2.;
    a *= .5;
  }
  return s;
}
vec3 wor(vec2 u, vec2 n) {
  vec2 p = u*n, i = floor(p), f = fract(p);
  float a = 9., b = 9.;
  float id = 0.;
  for (int y = -1; y<=1; y++)for(int x = -1; x<=1; x++) {
    vec2 g = vec2(x, y);
    vec2 c = mod(i+g, n);
    vec2 r = g+h2(c+7.)-f;
    float d = dot(r, r);
    if (d<a) {
      b = a;
      a = d;
      id = h1(c+3.);
    } else if (d<b)b = d;
  }
  return vec3(sqrt(a), sqrt(b), id);
}
`;
const H = {
  noise: `
void main() {
  vec2 u = vUv;
  float a = fb(u, vec2(4.), 6);
  vec3 w = wor(u, vec2(8.));
  float r = 1.-abs(fb(u+.2, vec2(6.), 5)*2.-1.);
  float st = fb(u, vec2(48., 3.), 4);
  o = vec4(a, w.x, r, st);
}
`,
};

export function bakeTextures(renderer, aniso = 8, size = 512) {
  const n = Math.min(512, size);
  const t = rt(n, n, {
    type: THREE.UnsignedByteType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  t.texture.wrapS = t.texture.wrapT = THREE.RepeatWrapping;
  t.texture.anisotropy = Math.min(aniso, renderer.capabilities.getMaxAnisotropy());
  const pass = new Pass(N + H.noise);
  pass.render(renderer, t);
  pass.material.dispose();
  renderer.setRenderTarget(null);
  return { noise: t.texture };
}
