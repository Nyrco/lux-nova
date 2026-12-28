import * as THREE from 'three';
import { ORDER } from './data.js';
// Métré de l'édifice : volume de pierre ou de bois, hauteurs, surface de verre et nombre de pierres, ouvrage par ouvrage.
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
function aire(g) { const p = g.attributes.position, ix = g.index; let s = 0; for (let i = 0; i < ix.count; i += 3) { a.fromBufferAttribute(p, ix.getX(i)); b.fromBufferAttribute(p, ix.getX(i + 1)).sub(a); c.fromBufferAttribute(p, ix.getX(i + 2)).sub(a); s += b.cross(c).length() / 2; } return s; }
export function metre(B) { const o = {}, A = new Map(); for (const id of ORDER) { const L = B.by[id]; if (!L) continue; const r = o[id] = { vol: 0, top: -9, bas: 99, verre: 0, pierres: 0 }; for (const it of L) { const q = it.part, bb = q.geo.boundingBox || (q.geo.computeBoundingBox(), q.geo.boundingBox); r.vol += q.vol; r.pierres += q.stones; r.top = Math.max(r.top, bb.max.y + it.p.y); r.bas = Math.min(r.bas, bb.min.y + it.p.y); if (it.p.mat === 'glass') { if (!A.has(q)) A.set(q, aire(q.geo) / 2); r.verre += A.get(q); } } for (const k in r) r[k] = Math.round(r[k] * 10) / 10; } return o; }
