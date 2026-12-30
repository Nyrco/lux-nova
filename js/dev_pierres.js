// Planche de contrôle : chaque pierre seule, de deux côtés ; l'envers d'une face est rouge.
import * as THREE from 'three';
import { buildPlan } from './arch/plan.js';
import { Carriere } from './recit/pierres.js';
const plan = buildPlan({}), L = plan.pieces.filter(p => p.o === 'cx-murs').map(p => ({ p, part: p.make().finish(), m: { matrixWorld: { elements: new Float32Array(16) } } })), C = new Carriere({ B: { by: { x: L }, tiens() { } }, W: { forms: [] } }, 'x');
const q = new URLSearchParams(location.search), l = (q.get('s') || '').split(',').filter(Boolean).map(Number), W = 1500, n = +(q.get("n") || 12), c = W / n, S = l.length ? l : Array.from({ length: 48 }, (_, i) => +(q.get('de') || 0) + i), H = Math.ceil(S.length * 3 / n) * c;
const r = new THREE.WebGLRenderer({ canvas: document.getElementById('v'), antialias: true, preserveDrawingBuffer: true }); r.setSize(W, H); r.setScissorTest(true); r.autoClear = false;
S.forEach((s, i) => { const { g } = C.forme(s); g.deleteAttribute('aEdge'); const N = g.attributes.normal, F = new Float32Array(N.count * 3); for (let k = 0; k < N.count; k++) for (let j = 0; j < 3; j++) F[k * 3 + j] = N.array[k * 4 + j] / 127; g.setAttribute('normal', new THREE.BufferAttribute(F, 3));
  const sc = new THREE.Scene(); sc.background = new THREE.Color(0x556070); sc.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0xd8ccb0 })), new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xff0000, side: THREE.BackSide })), new THREE.HemisphereLight(0xffffff, 0x998877, 1.6)); const d = new THREE.DirectionalLight(0xffffff, 2); sc.add(d); const R = g.boundingSphere.radius, o = g.boundingSphere.center;
  [[1, .8, 1], [-1, -.7, -1], [1, -.8, -.6]].forEach((v, k) => { const j = i * 3 + k, cam = new THREE.PerspectiveCamera(30, 1, .01, 50), e = new THREE.Vector3(...v).normalize(); cam.position.copy(o).addScaledVector(e, R * 4.2); cam.lookAt(o); d.position.copy(e).add(new THREE.Vector3(.5, .6, -.2)); const x = j % n * c, y = H - (Math.floor(j / n) + 1) * c; r.setViewport(x, y, c, c); r.setScissor(x, y, c, c); r.clear(); r.render(sc, cam); }); });
document.title = S.length + ' pierres'; window.__ready = 1;
