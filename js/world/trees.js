import * as THREE from 'three';
import { litMaterial } from '../gfx/pipeline.js';
import { T, S } from '../gfx/materials.js';
import { instances } from './instanced.js';
import { Semis } from './semis.js';
import { height, ROADS, riverZ, riverW, QUARRY, WATER } from './terrain.js';
import { inTown } from './town.js';
import { rng, lerp, clamp, noise2, smooth } from '../core/util.js';
const { PI, cos, sin, hypot, abs, max, min, sqrt } = Math;

// Arbres : tronc et maîtresses branches modelés, ramure en cartes de feuillage. Les feuilles
// poussent, roussissent et tombent.
function leafAtlas() {
  // gauche : feuilles ; droite : ramilles nues
  const N = 512;
  const element = document.createElement('canvas');
  element.width = N * 2;
  element.height = N;
  const toile = element.getContext('2d');
  const hasard = rng(9);
  toile.clearRect(0, 0, N * 2, N);
  const twig = (x, y, angle, l, w, d, ox) => {
    if (d < 0 || l < 5) {
      return;
    }

    const x1 = x + cos(angle) * l;
    const y1 = y + sin(angle) * l;
    toile.strokeStyle = `rgba(${(90 + hasard() * 40) | 0},120,0,1)`;
    toile.lineWidth = w;
    toile.lineCap = 'round';
    toile.beginPath();
    toile.moveTo(ox + x, y);
    toile.quadraticCurveTo(
      ox + (x + x1) / 2 + hasard.gauss() * l * 0.06,
      (y + y1) / 2 + hasard.gauss() * l * 0.06,
      ox + x1,
      y1,
    );
    toile.stroke();
    const nombre = d > 2 ? 3 : 2 + (hasard() < 0.6);
    for (let i = 0; i < nombre; i++) {
      twig(
        lerp(x, x1, 0.45 + (0.55 * (i + 1)) / nombre),
        lerp(y, y1, 0.45 + (0.55 * (i + 1)) / nombre),
        angle + (hasard() < 0.5 ? -1 : 1) * (0.35 + hasard() * 0.55),
        l * (0.55 + hasard() * 0.22),
        w * 0.66,
        d - 1,
        ox,
      );
    }
  };

  for (let i = 0; i < 7; i++) {
    twig(
      N / 2 + hasard.gauss() * 16,
      N / 2 + hasard.gauss() * 16,
      (i / 7) * 2 * PI + hasard() * 0.6,
      N * 0.19,
      5,
      4,
      N,
    );
  }

  toile.save();
  toile.beginPath();
  toile.rect(0, 0, N, N);
  toile.clip();
  for (let i = 0; i < 5; i++) {
    twig(N / 2, N / 2, (i / 5) * 2 * PI + hasard(), N * 0.17, 4, 2, 0);
  }

  for (let i = 0; i < 430; i++) {
    const angle = hasard() * 2 * PI;
    const d = sqrt(hasard()) * N * 0.44 * (0.72 + 0.28 * sin(angle * 5 + 1));
    const x = N / 2 + cos(angle) * d;
    const y = N / 2 + sin(angle) * d;
    const s = 9 + hasard() * 12;
    const b = (95 + hasard() * 150) | 0;
    const h = (hasard() * 255) | 0;
    toile.save();
    toile.translate(x, y);
    toile.rotate(hasard() * 7);
    toile.fillStyle = `rgb(${b},${h},255)`;
    toile.beginPath();
    toile.moveTo(-s, 0);
    toile.quadraticCurveTo(-s * 0.2, -s * 0.75, s, 0);
    toile.quadraticCurveTo(-s * 0.2, s * 0.75, -s, 0);
    toile.fill();
    toile.strokeStyle = `rgb(${(b * 0.6) | 0},${h},255)`;
    toile.lineWidth = 1;
    toile.beginPath();
    toile.moveTo(-s, 0);
    toile.lineTo(s, 0);
    toile.stroke();
    toile.restore();
  }

  toile.restore();
  const t = new THREE.CanvasTexture(element);
  t.colorSpace = THREE.NoColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  t.premultiplyAlpha = false;
  return t;
}

/** Géométrie d'arbre : h hauteur, w rayon du houppier, n cartes, taille des cartes. */
function treeGeo({
  h: hauteur = 11,
  w: largeur = 4,
  n: nombre = 80,
  cs = 2.6,
  trunk = 0.28,
  seed = 1,
  base = 0.3,
  poplar = false,
  br = 7,
}) {
  const hasard = rng(seed);
  const liste = [];
  const liste2 = [];
  const liste3 = [];
  const liste4 = [];
  const F = [];
  const V = (p, n, u, f) => {
    liste.push(...p);
    liste2.push(...n);
    liste3.push(...u);
    F.push(f[0], f[1]);
    return liste.length / 3 - 1;
  };

  const cy = hauteur * (base + (1 - base) / 2);
  const ry = (hauteur * (1 - base)) / 2;
  const limb = (a, b, r0, r1, s) => {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const distance = hypot(...d);
    const u = d.map((x) => x / distance);
    let e = abs(u[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const c = [u[1] * e[2] - u[2] * e[1], u[2] * e[0] - u[0] * e[2], u[0] * e[1] - u[1] * e[0]];
    const cl = hypot(...c);
    c.forEach((x, i) => (c[i] = x / cl));
    const g = [u[1] * c[2] - u[2] * c[1], u[2] * c[0] - u[0] * c[2], u[0] * c[1] - u[1] * c[0]];
    let pr = null;
    for (let k = 0; k <= 1; k++) {
      const row = [];
      const q = k ? r1 : r0;
      for (let i = 0; i <= s; i++) {
        const t = (i / s) * 2 * PI;
        const x = cos(t);
        const z = sin(t);
        const n = [0, 1, 2].map((j) => c[j] * x + g[j] * z);
        row.push(
          V(
            [0, 1, 2].map((j) => lerp(a[j], b[j], k) + n[j] * q),
            n,
            [i / s, k * distance * 0.3],
            [2, 0],
          ),
        );
      }

      if (pr) {
        for (let i = 0; i < s; i++) {
          liste4.push(pr[i], row[i], pr[i + 1], pr[i + 1], row[i], row[i + 1]);
        }
      }

      pr = row;
    }
  };

  const lean = [hasard.gauss() * 0.3, hasard.gauss() * 0.3];
  const m = [lean[0], hauteur * 0.42, lean[1]];
  limb([0, -0.4, 0], m, trunk, trunk * 0.7, 7);
  limb(m, [lean[0] * 1.6, hauteur * 0.82, lean[1] * 1.6], trunk * 0.7, trunk * 0.15, 6);
  for (let i = 0; i < br; i++) {
    const angle = i * 2.4 + hasard() * 0.5;
    const y = lerp(0.3, 0.66, i / br);
    const q = largeur * lerp(0.85, 0.5, i / br) * (poplar ? 0.8 : 1);
    const o = [lean[0] * y * 2, hauteur * y, lean[1] * y * 2];
    limb(
      o,
      [
        o[0] + cos(angle) * q * 0.8,
        o[1] + hauteur * (poplar ? 0.22 : 0.14) + hasard() * 0.4,
        o[2] + sin(angle) * q * 0.8,
      ],
      trunk * 0.34,
      trunk * 0.07,
      5,
    );
  }

  for (let i = 0; i < nombre; i++) {
    let x;
    let y;
    let z;
    let l;
    do {
      x = hasard() * 2 - 1;
      y = hasard() * 2 - 1;
      z = hasard() * 2 - 1;
      l = hypot(x, y, z);
    } while (l > 1 || l < 0.1);

    const k = lerp(0.52, 0.98, sqrt(hasard())) / l;
    x *= k;
    y *= k;
    z *= k;
    const lump = 0.82 + 0.25 * noise2(x * 2.2 + seed, z * 2.2 + y * 2);
    const px = x * largeur * lump * (1 - max(0, y) * 0.25);
    const py = cy + y * ry * lump;
    const pz = z * largeur * lump * (1 - max(0, y) * 0.25);
    const s = cs * (0.72 + hasard() * 0.5) * 0.5;
    const angle = hasard() * 2 * PI;
    const t = (hasard() - 0.5) * 2.0;
    const ux = [cos(angle), 0, -sin(angle)];
    const vy = [sin(angle) * sin(t), cos(t), cos(angle) * sin(t)];
    const distance = hypot(px / largeur, (py - cy) / ry + 0.25, pz / largeur) || 1;
    const nn = [
      px / largeur / distance, ((py - cy) / ry + 0.25) / distance, pz / largeur / distance,
    ];
    const rn = hasard();
    const q = (hasard() * 4) | 0;
    const c = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const id = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([e, f], j) =>
      V(
        [
          px + (ux[0] * e + vy[0] * f) * s, py + (ux[1] * e + vy[1] * f) * s,
          pz + (ux[2] * e + vy[2] * f) * s,
        ],
        nn,
        c[(j + q) % 4],
        [0, rn],
      ),
    );
    liste4.push(id[0], id[1], id[2], id[0], id[2], id[3]);
  }

  const geometrie = new THREE.BufferGeometry();
  geometrie.setAttribute('position', new THREE.Float32BufferAttribute(liste, 3));
  geometrie.setAttribute('normal', new THREE.Float32BufferAttribute(liste2, 3));
  geometrie.setAttribute('uv', new THREE.Float32BufferAttribute(liste3, 2));
  geometrie.setAttribute('aF', new THREE.Float32BufferAttribute(F, 2));
  geometrie.setIndex(liste4);
  geometrie.computeBoundingSphere();
  geometrie.userData = { cy, ry, w: largeur };
  return geometrie;
}

export function treeMaterial() {
  const t = leafAtlas();
  return litMaterial({
    name: 'arbre',
    side: THREE.DoubleSide,
    uniforms: { tLeaf: { value: t }, tN: T.noise, ...S },
    vert: /* glsl */ `
in vec3 position, normal;
in vec2 uv, aF;
in mat4 instanceMatrix;
uniform vec4 uSeason;
out vec2 vUv;
flat out vec3 vK;
out vec3 vP, vN;
out float vH;
void main() {
  mat4 M = instanceMatrix;
  float sd = M[0][3];
  M[0][3] = 0.;
  vec4 w = M*vec4(position, 1.);
  float hh = position.y;
  vec2 wi = vec2(sin(uTime*1.1+w.x*.12+w.z*.09), cos(uTime*.9+w.z*.13))*.5+vec2(sin(uTime*2.7+w.x*.7+aF.y*9.), cos(uTime*2.3+w.z*.6+aF.y*7.))*.22*step(aF.x, 1.);
  w.xz += wi*.017*hh;
  // proportion de feuilles : printemps et été pleins, automne clairsemé, hiver nu
  float leaves = smoothstep(.02, .45, uSeason.w)*.98+uSeason.z*.55*(1.-smoothstep(.02, .45, uSeason.w));
  float bare = step(leaves, fract(aF.y*7.31+sd*3.7));
  vK = vec3(aF.x>1.5?2.:bare, aF.y, sd);
  vUv = uv;
  vP = w.xyz;
  vN = normalize(mat3(M)*normal);
  vH = hh;
  gl_Position = projectionMatrix*viewMatrix*w;
}
`,
    depthFrag: `
in vec2 vUv;
flat in vec3 vK;
in vec3 vP;
uniform sampler2D tLeaf;
void main() {
  if (vK.x<1.5) {
    float a = texture(tLeaf, vec2(vUv.x*.5+(vK.x>.5?.5:0.), vUv.y)).a;
    if (a<.45)discard;
  }
  oCol = vec4(1.);
}
`,
    frag: /* glsl */ `
in vec2 vUv;
flat in vec3 vK;
in vec3 vP, vN;
in float vH;
uniform sampler2D tLeaf, tN;
uniform float uForces;
void main() {
  vec3 V = normalize(cameraPosition-vP);
  vec3 a;
  float tr = 0., ao = 1.;
  vec3 N = normalize(vN);
  if (vK.x>1.5) {
    vec4 t = grain(BOIS, vec2(vUv.y, vUv.x*2.));
    a = vec3(.17, .135, .10)*(.6+.8*t.w);
    if (!gl_FrontFacing)N = -N;
  } else {
    vec2 u = vec2(vUv.x*.5+(vK.x>.5?.5:0.), vUv.y);
    vec4 t = texture(tLeaf, u);
    vec2 sz = vec2(textureSize(tLeaf, 0));
    vec2 dx = dFdx(u*sz), dy = dFdy(u*sz);
    float mip = max(0., .5*log2(max(dot(dx, dx), dot(dy, dy))));
    float al = t.a*(1.+mip*.22);
    if (al<.42)discard;
    if (vK.x>.5) {
      a = vec3(.20, .165, .125);
      ao = .8;
    } else {
      float h = fract(vK.z*5.3);
      vec3 su = mix(vec3(.085, .150, .030), vec3(.135, .185, .045), h);
      vec3 sp = mix(vec3(.20, .30, .06), vec3(.26, .34, .10), h);
      vec3 au = mix(mix(vec3(.52, .27, .045), vec3(.46, .13, .035), step(.55, h)), vec3(.58, .42, .07), step(.8, h));
      float g = uSeason.w;
      a = mix(sp, su, smoothstep(.55, .95, g));
      a = mix(a, au, sat(uSeason.z*1.25-.12+(t.g-.5)*.5+(vK.y-.5)*.4));
      a *= (.55+.75*t.r)*(.82+.36*vK.y);
      tr = .9;
      ao = .62+.38*smoothstep(-.6, .7, N.y);
    }
  }
  float sn = uSeason.x*smoothstep(.15, .65, N.y)*(vK.x>.5?.55:.8);
  a = mix(a, vec3(.86, .89, .94), sn);
  if (uForces>.01)a = mix(a, vec3(lum(a)), uForces*.7);
  Surf s;
  s.P = vP;
  s.N = N;
  s.Ng = N;
  s.V = V;
  s.alb = a;
  s.rough = .85;
  s.f0 = .03;
  s.metal = 0.;
  s.ao = ao;
  s.trans = tr;
  s.emis = vec3(0.);
  vec4 c = shade(s);
  c.rgb = applyFog(c.rgb, vP);
  oCol = c;
}
`,
  });
}

export class Trees {
  constructor(P, q = 1, blocked = null) {
    const mat = treeMaterial();
    const hasard = rng(31);
    const near = [
      treeGeo({ h: 12, w: 4.6, n: 120, cs: 2.7, trunk: 0.34, seed: 2 }),
      treeGeo({ h: 9, w: 3.6, n: 90, cs: 2.3, trunk: 0.22, seed: 5, base: 0.26 }),
      treeGeo({
        h: 17,
        w: 2.0,
        n: 110,
        cs: 2.1,
        trunk: 0.26,
        seed: 7,
        poplar: true,
        base: 0.12,
        br: 9,
      }),
    ];
    const far = [
      treeGeo({ h: 12, w: 5, n: 26, cs: 5.0, trunk: 0.3, seed: 11, br: 2 }),
      treeGeo({ h: 14, w: 4.4, n: 22, cs: 5.2, trunk: 0.3, seed: 13, br: 2 }),
    ];
    const liste = near.map(() => []);
    const B = far.map(() => []);
    const clear = (x, z, m) => {
      if (x > -80 && x < 64 && z > -34 && z < 66) {
        return false;
      }

      if (abs(z - riverZ(x)) < riverW(x) + 2) {
        return false;
      }

      if (hypot(x - QUARRY.x, z - QUARRY.z) < QUARRY.r + 4) {
        return false;
      }

      for (const [p, w] of ROADS) {
        for (let k = 0; k < p.length - 1; k++) {
          const L2 = (p[k + 1][0] - p[k][0]) ** 2 + (p[k + 1][1] - p[k][1]) ** 2;
          const t = clamp(
            ((x - p[k][0]) * (p[k + 1][0] - p[k][0]) + (z - p[k][1]) * (p[k + 1][1] - p[k][1])) /
              L2,
          );
          if (
            hypot(lerp(p[k][0], p[k + 1][0], t) - x, lerp(p[k][1], p[k + 1][1], t) - z) <
            w / 2 + m
          ) {
            return false;
          }
        }
      }

      if (blocked) {
        for (const b of blocked) {
          if (hypot(b.x - x, b.z - z) < hypot(b.w, b.d) / 2 + m * 0.55) {
            return false;
          }
        }
      }

      return true;
    };

    const add = (L, x, z, s) =>
      L.push({
        x,
        y: height(x, z) - 0.1,
        z,
        a: hasard() * 7,
        s: s * (0.78 + hasard() * 0.5),
        seed: hasard(),
      });
    for (let i = 0; i < 1500 * q && liste[0].length + liste[1].length < 250 * q; i++) {
      const x = -300 + hasard() * 620;
      const z = -300 + hasard() * 590;
      const t = inTown(x, z);
      if (!clear(x, z, 3.6)) {
        continue;
      }

      if (t && hasard() < 0.55) {
        continue;
      }

      add(liste[hasard() < (t ? 0.25 : 0.6) ? 0 : 1], x, z, 1);
    } // jardins, haies

    for (let x = -330; x < 420; x += 15) {
      for (const s of [-1, 1]) {
        if (hasard() < 0.45) {
          continue;
        }

        const z = riverZ(x) + s * (riverW(x) + 7 + hasard() * 8);
        if (x > -80 && x < 110 && s < 0) {
          continue;
        }

        if (clear(x, z, 3)) {
          add(liste[hasard() < 0.6 ? 2 : 1], x + hasard() * 8, z, 1);
        }
      }
    } // peupliers et saules de la rive

    for (let i = 0; i < 9000 * q && B[0].length + B[1].length < 3400 * q; i++) {
      const angle = hasard() * 2 * PI;
      const d = 330 + hasard() ** 1.3 * 1900;
      const x = cos(angle) * d;
      const z = sin(angle) * d;
      const f =
        noise2(x * 0.0032 + 7, z * 0.0032) +
        0.35 * noise2(x * 0.013, z * 0.013) +
        smooth(700, 1800, d) * 0.25;
      if (f < 0.12 && hasard() > 0.02) {
        continue;
      }

      if (d < 700 && !clear(x, z, 4)) {
        continue;
      }

      if (abs(z - riverZ(x)) < 40) {
        continue;
      }

      add(B[hasard() < 0.5 ? 0 : 1], x, z, 1.15 + smooth(500, 2200, d) * 0.9);
    }

    this.sets = [
      ...near.map(
        (g, i) => liste[i].length && new Semis(P, g, liste[i], { shadow: [1, 2], material: mat }),
      ),
      ...far.map((g, i) => B[i].length && new Semis(P, g, B[i], { shadow: [2], material: mat })),
    ].filter(Boolean);
    this.mat = mat;
    this.count = [liste.map((element) => element.length), B.map((element) => element.length)];
  }
}
/** Un arbre seul, planté là où il n'y en avait pas. mat : la matière des autres arbres. */
export const plante = (P, mat, x, z, h, options = {}) =>
  instances(
    P,
    treeGeo({
      h,
      w: h * 0.4,
      n: 74,
      cs: h * 0.23,
      trunk: h * 0.021,
      seed: 23,
      base: 0.25,
      ...options,
    }),
    [{ x, y: height(x, z) - 0.08, z, a: 1.1, s: 1, seed: 0.37 }],
    { shadow: [0, 1, 2], material: mat },
  );
