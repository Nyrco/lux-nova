// Planche de contrôle : chaque pierre seule, de deux côtés ; l'envers d'une face est rouge.
import * as THREE from 'three';
import { buildPlan } from './arch/plan.js';
import { Carriere } from './recit/pierres.js';
const plan = buildPlan({});
const L = plan.pieces
  .filter((piece) => piece.o === 'cx-murs')
  .map((piece) => ({
    p: piece,
    part: piece.make().finish(),
    m: { matrixWorld: { elements: new Float32Array(16) } },
  }));
const C = new Carriere(
  { batiment: { by: { x: L }, tiens() {} }, echafaudages: { forms: [] } },
  'x',
);
const q = new URLSearchParams(location.search);
const l = (q.get('s') || '').split(',').filter(Boolean).map(Number);
const W = 1500;
const n = +(q.get('n') || 12);
const c = W / n;
const S = l.length ? l : Array.from({ length: 48 }, (_, i) => +(q.get('de') || 0) + i);
const H = Math.ceil((S.length * 3) / n) * c;
const r = new THREE.WebGLRenderer({
  canvas: document.getElementById('v'),
  antialias: true,
  preserveDrawingBuffer: true,
});
r.setSize(W, H);
r.setScissorTest(true);
r.autoClear = false;
S.forEach((s, i) => {
  const { g } = C.forme(s);
  g.deleteAttribute('aEdge');
  const N = g.attributes.normal;
  const F = new Float32Array(N.count * 3);
  for (let k = 0; k < N.count; k++) {
    for (let j = 0; j < 3; j++) {
      F[k * 3 + j] = N.array[k * 4 + j] / 127;
    }
  }

  g.setAttribute('normal', new THREE.BufferAttribute(F, 3));
  const sc = new THREE.Scene();
  sc.background = new THREE.Color(0x556070);
  sc.add(
    new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0xd8ccb0 })),
    new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xff0000, side: THREE.BackSide })),
    new THREE.HemisphereLight(0xffffff, 0x998877, 1.6),
  );
  const d = new THREE.DirectionalLight(0xffffff, 2);
  sc.add(d);
  const R = g.boundingSphere.radius;
  const o = g.boundingSphere.center;
  [[1, 0.8, 1], [-1, -0.7, -1], [1, -0.8, -0.6]].forEach((v, rang) => {
    const j = i * 3 + rang;
    const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 50);
    const e = new THREE.Vector3(...v).normalize();
    cam.position.copy(o).addScaledVector(e, R * 4.2);
    cam.lookAt(o);
    d.position.copy(e).add(new THREE.Vector3(0.5, 0.6, -0.2));
    const x = (j % n) * c;
    const y = H - (Math.floor(j / n) + 1) * c;
    r.setViewport(x, y, c, c);
    r.setScissor(x, y, c, c);
    r.clear();
    r.render(sc, cam);
  });
});
document.title = S.length + ' pierres';
window.__ready = 1;
