// Page d'essai (dev.html), inutile pour jouer : elle montre un morceau du jeu tout seul. Les
// morceaux sont dans dev_*.js.

import * as THREE from 'three';
import { Pipeline, G, litMaterial } from './gfx/pipeline.js';
import { bakeTextures } from './gfx/textures.js';
import { setTextures, stoneMaterial, S } from './gfx/materials.js';
import { OrbitCam } from './gfx/camera.js';
import { Mason, frame, MAT } from './arch/builder.js';
const q = new URLSearchParams(location.search);
const cv = document.getElementById('c');
const P = new Pipeline(cv, q.get('q') || 'haute');
window.P = P;
window.THREE = THREE;
window.G = G;
window.S = S;
setTextures(bakeTextures(P.renderer, 8));
const stone = stoneMaterial();
const gm = litMaterial({
  name: 'sol',
  vert: `
in vec3 position;
out vec3 vP;
void main() {
  vP = (modelMatrix*vec4(position, 1.)).xyz;
  gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.);
}
`,
  frag: `
in vec3 vP;
void main() {
  Surf s;
  s.P = vP;
  s.N = s.Ng = vec3(0., 1., 0.);
  s.V = normalize(cameraPosition-vP);
  s.alb = mix(vec3(.30, .27, .17), vec3(.20, .26, .09), fbm(vP.xz*.2));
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
});
const gr = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2), gm);
gr.position.y = -0.9;
gr.updateMatrixWorld();
P.add(gr, { shadow: [] });
window.addStone = (part, x = 0, z = 0, ang = 0, prog = 2, y = 0, seed = 0.3) => {
  const m = new THREE.Mesh(prog >= 1 ? part.done : part.geo, stone);
  m.matrixAutoUpdate = false;
  m.matrixWorldAutoUpdate = false;
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  m.matrixWorld.set(c, 0, s, x, prog, 1.01, seed, y, -s, 0, c, z, 0, 0, 0, 1);
  m.matrixWorld.elements[1] = prog;
  m.matrixWorld.elements[9] = seed;
  const b = part.geo.boundingSphere.clone();
  const cx = b.center.x;
  const cz = b.center.z;
  b.center.set(c * cx + s * cz + x, b.center.y + y, -s * cx + c * cz + z);
  m.ws = b;
  P.add(m, { shadow: [0, 1, 2], probe: true });
  return m;
};

const cam = new OrbitCam(P.camera, cv);
window.cam = cam;
P.resize(innerWidth, innerHeight, 1);
window.view = async ({
  hour = 10,
  day = 150,
  cam: c,
  cover,
  frames = 2,
  settle = 1,
  dt = 0.016,
  focus,
} = {}) => {
  P.sky.setTime(hour, day);
  if (cover !== undefined) {
    P.sky.cover = cover;
  }

  if (c) {
    cam.set(c);
  }

  const g = cam.c;
  const h = Math.min(90, Math.max(8, g.d * 0.55));
  P.focus[0] = focus || { x: g.x, y: g.y, z: g.z, half: h };
  if (settle) {
    P.settle(settle);
  }

  for (let i = 0; i < frames; i++) {
    P.render(dt);
    await new Promise((r) => requestAnimationFrame(r));
  }

  return P.renderer.info.render;
};

const mod = q.get('m');
if (mod) {
  const M = await import('./' + mod + '.js');
  await M.default({ P, THREE, G, S, addStone, stone });
} else {
  const b = new Mason(3);
  b.f = frame(-6, 0);
  const a = 1.6;
  const k = 1.6;
  const R = a * k;
  const ys = 3.2;
  const op = {
    s: 6,
    y0: 0,
    y1: ys + Math.sqrt(R * R - (R - a) * (R - a)),
    half: (y) =>
      y <= ys ? a : Math.max(0, Math.sqrt(Math.max(0, R * R - (y - ys) * (y - ys))) - (R - a)),
  };
  b.wall({
    s0: 0,
    s1: 12,
    y0: 0,
    y1: 8,
    d0: -0.6,
    d1: 0.6,
    ops: [op],
    t0: 0,
    t1: 10,
    left: 0,
    right: 0,
    top: 0,
  });
  b.drum(9, 2.5, 0.6, 0, 5, { t: 10, n: 28, parts: 3 });
  const part = b.finish();
  console.log(JSON.stringify([part.stones, part.tris, part.verts]));
  addStone(part, 0, 0, 0, +(q.get('p') || 2));
}

window.__ready = true;
