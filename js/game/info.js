import * as THREE from 'three';
import { ORDER } from './data.js';
// Métré de l'édifice : volume de pierre ou de bois, hauteurs, surface de verre et nombre de
// pierres, ouvrage par ouvrage.
const vecteur = new THREE.Vector3();
const vecteur2 = new THREE.Vector3();
const vecteur3 = new THREE.Vector3();

function aire(g) {
  const position = g.attributes.position;
  const index = g.index;
  let s = 0;
  for (let i = 0; i < index.count; i += 3) {
    vecteur.fromBufferAttribute(position, index.getX(i));
    vecteur2.fromBufferAttribute(position, index.getX(i + 1)).sub(vecteur);
    vecteur3.fromBufferAttribute(position, index.getX(i + 2)).sub(vecteur);
    s += vecteur2.cross(vecteur3).length() / 2;
  }

  return s;
}

export function metre(B) {
  const table = {};
  const A = new Map();
  for (const id of ORDER) {
    const L = B.by[id];
    if (!L) {
      continue;
    }

    const r = (table[id] = { vol: 0, top: -9, bas: 99, verre: 0, pierres: 0 });
    for (const it of L) {
      const part = it.part;
      const boundingBox =
        part.geo.boundingBox || (part.geo.computeBoundingBox(), part.geo.boundingBox);
      r.vol += part.vol;
      r.pierres += part.stones;
      r.top = Math.max(r.top, boundingBox.max.y + it.p.y);
      r.bas = Math.min(r.bas, boundingBox.min.y + it.p.y);
      if (it.p.mat === 'glass') {
        if (!A.has(part)) {
          A.set(part, aire(part.geo) / 2);
        }

        r.verre += A.get(part);
      }
    }

    for (const cle in r) {
      r[cle] = Math.round(r[cle] * 10) / 10;
    }
  }

  return table;
}
