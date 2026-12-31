import * as THREE from 'three';
import { breathe, clamp } from '../core/util.js';
import { workAt, resserre } from './builder.js';
import { paneGeometry } from './glass.js';

// L'édifice : instancie les éléments du plan, partage les géométries identiques, suit l'avancement
// de chaque ouvrage.
// Place prise par les pierres sur la carte graphique. Chaque lot est un ensemble de géométries qui
// partagent leurs sommets.
// On rend les lots qu'on n'a pas dessinés depuis longtemps quand le total dépasse ce que l'appareil
// accorde ; ils reviennent d'eux-mêmes dès qu'on les revoit.
const Place = { n: 0, tot: 0, max: Infinity, la: new Set() };
const lot = (gs) => {
  const l = { gs, oct: 0, la: false, vu: 0 };
  const vus = new Set();
  for (const g of gs) {
    g.lot = l;
    for (const a of [...Object.values(g.attributes), g.index]) {
      if (!vus.has(a)) {
        vus.add(a);
        l.oct += a.array.byteLength;
      }
    }
  }

  return l;
};

const vue = (r, s, c, g) => {
  const l = g.lot;
  if (!l) {
    return;
  }

  l.vu = Place.n;
  if (!l.la) {
    l.la = true;
    Place.la.add(l);
    Place.tot += l.oct;
  }
};

const rends = (l) => {
  if (l.la) {
    l.la = false;
    Place.la.delete(l);
    Place.tot -= l.oct;
  }

  for (const g of l.gs) {
    g.dispose();
  }
};

const NIV = ['geo', 'done', 'coarse', 'mid'];
const zoneGlass = (texte) =>
  (texte.startsWith('fa') ? 'fa' : texte.startsWith('cx') ? 'ch' : texte.slice(0, 2)) + '-ver';
export class Building {
  constructor(rendu, mats, plan) {
    for (const l of [...Place.la]) {
      rends(l);
    }

    Place.max = (rendu.q.pierres || 1e4) * 1048576;
    this.rendu = rendu;
    this.mats = mats;
    this.plan = plan;
    this.cache = new Map();
    this.items = [];
    this.by = {};
    this.group = new THREE.Group();
    this.group.matrixAutoUpdate = false;
    this.group.matrixWorldAutoUpdate = false;
    rendu.scene.add(this.group);
    this.prog = {};
  }

  /**
   * Bâtit les pièces des ouvrages demandés (tous par défaut). Peut être rappelé plus tard pour la
   * suite du chantier ; renvoie les nouveaux éléments.
   */
  async generate(onStep, ids = null) {
    const nombre = this.items.length;
    const pieces = this.plan.pieces.filter(
      (piece) =>
        !this.by[piece.o] && (!ids || ids.includes(piece.o) || ids.includes(zoneGlass(piece.o))),
    );
    const keys = new Set(pieces.map((piece) => piece.key)).size || 1;
    let t = performance.now();
    let compte = 0;
    const glass = {};
    for (const piece of pieces) {
      const vieux = this.cache.get(piece.key);
      if (vieux?.serre) {
        this.refais(vieux, piece);
      }

      if (!vieux) {
        const part = this.taille(piece);
        if (part.panes.length) {
          const g = paneGeometry(part.panes, this.cache.size);
          part.glass = {
            geo: g,
            done: g,
            coarse: g,
            work: new Float32Array(0),
            stones: 0,
            vol: 0,
            tris: [g.index.count / 3, 0, 0],
            verts: g.attributes.position.count,
            panes: [],
          };
        }

        this.cache.set(piece.key, part);
        compte++;
        if (performance.now() - t > 30) {
          onStep?.(compte / keys);
          await breathe();
          t = performance.now();
        }
      }
    }

    for (const piece of pieces) {
      const part = this.cache.get(piece.key);
      this.item(piece, part);
      if (part.glass) {
        (glass[zoneGlass(piece.o)] ||= []).push([piece, part.glass]);
      }
    }

    for (const cle in glass) {
      const liste = glass[cle];
      const m = liste.length;
      liste.sort((premier, second) => premier[0].a - second[0].a);
      liste.forEach(([p, part], i) =>
        this.item(
          {
            ...p,
            o: cle,
            key: p.key + '#v',
            mat: 'glass',
            a: (i / m) * 0.86,
            b: (i / m) * 0.86 + 0.14,
          },
          part,
        ),
      );
    }

    onStep?.(1);
    return this.items.slice(nombre);
  }

  taille(p) {
    const part = p.make().finish(); // les statues n'ont pas de version simple : au loin, on garde la moyenne
    if (p.loin && part.mid) {
      part.coarse = part.mid;
    }

    lot(NIV.map((k) => part[k]).filter(Boolean));
    return part;
  }

  /**
   * Resserre les pièces dont tout est fini : on ne garde que les faces qu'on verra, et chaque degré
   * de détail prend sa place à part.
   */
  serre() {
    const table = new Map();
    for (const item of this.items) {
      if (item.p.mat !== 'glass') {
        table.set(item.part, (table.get(item.part) ?? true) && item.prog >= 1.5);
      }
    }

    for (const [part, fini] of table) {
      if (fini && !part.serre) {
        rends(part.geo.lot);
        const d = resserre(part.done);
        const m = part.mid && resserre(part.mid);
        const c =
          part.coarse === part.done ? d : part.coarse === part.mid ? m : resserre(part.coarse);
        this.pose(part, { geo: d, done: d, mid: m, coarse: c, serre: true });
        for (const g of new Set([d, m, c])) {
          if (g) {
            lot([g]);
          }
        }
      }
    }
  }

  /** Retaille en entier une pièce resserrée, quand on se remet à y bâtir. */
  refais(part, p) {
    for (const k of NIV) {
      if (part[k]) {
        rends(part[k].lot);
      }
    }

    const n = this.taille(p);
    this.pose(part, { geo: n.geo, done: n.done, mid: n.mid, coarse: n.coarse, serre: false });
  }

  pose(part, n) {
    Object.assign(part, n);
    for (const item of this.items) {
      if (item.part === part && item.base) {
        this.habille(item);
      }
    }
  }

  /**
   * Donne sa géométrie à un élément. Au premier regard, on part du plus simple : le degré de détail
   * suit dès l'image d'après.
   */
  habille(it) {
    const part = it.part;
    const u = it.m.userData;
    const done = it.prog >= 1.5;
    const loin = done && (!it.base || part.serre);
    const g = loin ? part.coarse : done ? part.done : part.geo;
    it.base = done ? part.done : part.geo;
    it.m.geometry = g;
    u.full = g;
    u.far = loin ? 2 : 0;
    u.coarse = done && part.coarse !== part.done ? part.coarse : null;
  }

  /** À chaque image : rend ce qui dort si la place manque. */
  range(age = 90) {
    if (++Place.n % 30 && age) {
      return;
    }

    if (Place.tot > Place.max) {
      for (const l of [...Place.la].sort((premier, second) => premier.vu - second.vu)) {
        if (Place.tot <= Place.max || Place.n - l.vu < age) {
          break;
        }

        rends(l);
      }
    }
  }

  get place() {
    return Place;
  }

  item(p, part) {
    const maillage = new THREE.Mesh(part.geo, this.mats[p.mat || 'stone']);
    const i = this.items.length;
    maillage.matrixAutoUpdate = false;
    maillage.matrixWorldAutoUpdate = false;
    if (part.geo.lot) {
      maillage.onBeforeRender = vue;
    }

    const c = Math.cos(p.ang);
    const s = Math.sin(p.ang);
    const elements = maillage.matrixWorld.elements;
    elements[0] = c;
    elements[2] = -s;
    elements[8] = s;
    elements[10] = c;
    elements[12] = p.x;
    elements[13] = p.y;
    elements[14] = p.z;
    elements[1] = 0;
    elements[9] = (i * 0.6180339) % 1;
    elements[5] = 1.01;
    const k = part.geo.boundingSphere.center;
    maillage.ws = new THREE.Sphere(
      new THREE.Vector3(c * k.x + s * k.z + p.x, k.y + p.y, -s * k.x + c * k.z + p.z),
      part.geo.boundingSphere.radius + 0.8,
    );
    maillage.visible = false;
    if (p.mat === 'glass') {
      this.rendu.addGlass(maillage, this.mats.tint, this.group);
    } else {
      this.rendu.add(maillage, {
        shadow: p.found || p.enfoui || p.flat || p.noShadow ? [] : [0, 1, 2],
        probe: !p.found && !p.enfoui && !p.flat && !p.noShadow,
        parent: this.group,
      });
    }

    const it = { p, part, m: maillage, prog: 0, i };
    maillage.userData.item = it;
    this.items.push(it);
    (this.by[p.o] ||= []).push(it);
    return it;
  }

  /** Refait la géométrie d'un élément (décor choisi en cours de partie). */
  remplace(it) {
    const old = it.part;
    const part = (it.part = this.taille(it.p));
    const maillage = it.m;
    const k = part.geo.boundingSphere.center;
    const c = Math.cos(it.p.ang);
    const s = Math.sin(it.p.ang);
    this.cache.set(it.p.key, part);
    it.base = null;
    maillage.geometry = maillage.userData.full = part.geo;
    maillage.userData.coarse = null;
    maillage.userData.far = 0;
    maillage.ws.center.set(c * k.x + s * k.z + it.p.x, k.y + it.p.y, -s * k.x + c * k.z + it.p.z);
    maillage.ws.radius = part.geo.boundingSphere.radius + 0.8;
    for (const k of NIV) {
      if (old[k]) {
        rends(old[k].lot);
      }
    }
  }

  /**
   * Prête à un élément une géométrie à lui seul, le temps que le joueur y bâtisse ; rien : il
   * reprend celle qu'il partage avec les autres.
   */
  prete(it, part = null) {
    const a = it.part;
    if (part) {
      it.commune ||= a;
      lot([part.geo]);
      it.part = part;
    } else if (it.commune) {
      it.part = it.commune;
      delete it.commune;
      rends(a.geo.lot);
    } else {
      return;
    }

    it.base = null;
    this.habille(it);
  }

  /** Avancement 0..1 d'un ouvrage ; dp = avancement par seconde (règle la chute des pierres). */
  set(id, p, dp = 0) {
    this.prog[id] = p;
    const L = this.by[id];
    if (!L) {
      return;
    }

    for (const it of L) {
      const tenu = it.tenu ?? (p - it.p.a) / (it.p.b - it.p.a);
      const q = it.tenu ?? (p >= 1 ? 2 : clamp(tenu, 0, 1));
      const elements = it.m.matrixWorld.elements;
      it.prog = q;
      const vis = q > 0;
      if (it.m.visible !== vis) {
        it.m.visible = vis;
      }

      if (!vis) {
        continue;
      }

      const done = q >= 1.5;
      if (!done && it.part.serre) {
        this.refais(it.part, it.p);
      }

      const g = done ? it.part.done : it.part.geo;
      if (it.base !== g) {
        this.habille(it);
      }

      elements[1] = done ? 2 : clamp(tenu, 0, 1.45);
      elements[5] =
        1 +
        (it.tenu != null
          ? it.pas || 1e-5
          : Math.max(dp > 0 ? 0.0015 : 1e-5, (dp / (it.p.b - it.p.a)) * 0.55));
    }
  }

  /**
   * Tient chaque pièce d'un ouvrage là où on le dit, quel que soit son avancement. fn(it) : 0 à 1,
   * 2 quand elle est finie ; rien : on lâche tout.
   */
  tiens(id, action = null) {
    for (const it of this.by[id] || []) {
      if (action) {
        it.tenu = action(it);
      } else {
        delete it.tenu;
      }
    }

    this.set(id, this.prog[id] || 0);
  }

  /**
   * Rend à la carte graphique la place des pièces qu'on ne voit pas ; elles y retourneront
   * d'elles-mêmes le moment venu.
   */
  allege() {
    const vues = new Set(this.items.filter((i) => i.m.visible).map((i) => i.part));
    for (const part of this.cache.values()) {
      if (part.glass && !vues.has(part.glass)) {
        part.glass.geo.dispose();
      }

      if (!vues.has(part)) {
        for (const k of NIV) {
          if (part[k]) {
            rends(part[k].lot);
          }
        }
      }
    }
  }

  /** Position du front de pose d'un élément en cours (coordonnées monde). */
  front(it) {
    const w = workAt(it.part.work, it.prog);
    if (!w) {
      return null;
    }

    const c = Math.cos(it.p.ang);
    const s = Math.sin(it.p.ang);
    return { x: c * w[0] + s * w[2] + it.p.x, y: w[1] + it.p.y, z: -s * w[0] + c * w[2] + it.p.z };
  }

  active(id) {
    return (this.by[id] || []).filter((i) => i.prog > 0 && i.prog < 1);
  }

  stats() {
    let stones = 0;
    let t0 = 0;
    let t1 = 0;
    let vol = 0;
    const table = {};
    for (const item of this.items) {
      stones += item.part.stones;
      t0 += item.part.tris[0];
      t1 += item.part.tris[1];
      vol += item.part.vol;
      const k = item.p.key;
      table[k] = (table[k] || 0) + item.part.tris[0] + item.part.tris[1];
    }

    let v = 0;
    for (const c of this.cache.values()) {
      v += c.verts;
    }

    return {
      pieces: this.items.length,
      types: this.cache.size,
      stones,
      faces: t0,
      moulures: t1,
      vol: Math.round(vol),
      verts: v,
      top: Object.entries(table)
        .sort((premier, second) => second[1] - premier[1])
        .slice(0, 14)
        .map((liste) => liste.join(' '))
        .join(', '),
    };
  }
}
