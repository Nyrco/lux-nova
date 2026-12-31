import * as THREE from 'three';
import { breathe, clamp } from '../core/util.js';
import { workAt, resserre } from './builder.js';
import { paneGeometry } from './glass.js';

// L'édifice : instancie les éléments du plan, partage les géométries identiques, suit l'avancement de chaque ouvrage.
// Place prise par les pierres sur la carte graphique. Chaque lot est un ensemble de géométries qui partagent leurs sommets.
// On rend les lots qu'on n'a pas dessinés depuis longtemps quand le total dépasse ce que l'appareil accorde ; ils reviennent d'eux-mêmes dès qu'on les revoit.
const Place = { n: 0, tot: 0, max: Infinity, la: new Set() };
const lot = gs => { const l = { gs, oct: 0, la: false, vu: 0 }, vus = new Set(); for (const g of gs) { g.lot = l; for (const a of [...Object.values(g.attributes), g.index]) if (!vus.has(a)) { vus.add(a); l.oct += a.array.byteLength; } } return l; };
const vue = (r, s, c, g) => { const l = g.lot; if (!l) return; l.vu = Place.n; if (!l.la) { l.la = true; Place.la.add(l); Place.tot += l.oct; } };
const rends = l => { if (l.la) { l.la = false; Place.la.delete(l); Place.tot -= l.oct; } for (const g of l.gs) g.dispose(); };
const NIV = ['geo', 'done', 'coarse', 'mid'];
const zoneGlass = o => (o.startsWith('fa') ? 'fa' : o.startsWith('cx') ? 'ch' : o.slice(0, 2)) + '-ver';
export class Building {
  constructor(P, mats, plan) { for (const l of [...Place.la]) rends(l); Place.max = (P.q.pierres || 1e4) * 1048576; this.P = P; this.mats = mats; this.plan = plan; this.cache = new Map(); this.items = []; this.by = {}; this.group = new THREE.Group(); this.group.matrixAutoUpdate = false; this.group.matrixWorldAutoUpdate = false; P.scene.add(this.group); this.prog = {}; }
  /** Bâtit les pièces des ouvrages demandés (tous par défaut). Peut être rappelé plus tard pour la suite du chantier ; renvoie les nouveaux éléments. */
  async generate(onStep, ids = null) {
    const L0 = this.items.length, pieces = this.plan.pieces.filter(p => !this.by[p.o] && (!ids || ids.includes(p.o) || ids.includes(zoneGlass(p.o)))), keys = new Set(pieces.map(p => p.key)).size || 1; let t = performance.now(), n = 0; const glass = {};
    for (const p of pieces) { const vieux = this.cache.get(p.key); if (vieux?.serre) this.refais(vieux, p); if (!vieux) { const part = this.taille(p); if (part.panes.length) { const g = paneGeometry(part.panes, this.cache.size); part.glass = { geo: g, done: g, coarse: g, work: new Float32Array(0), stones: 0, vol: 0, tris: [g.index.count / 3, 0, 0], verts: g.attributes.position.count, panes: [] }; } this.cache.set(p.key, part); n++; if (performance.now() - t > 30) { onStep?.(n / keys); await breathe(); t = performance.now(); } } }
    for (const p of pieces) { const part = this.cache.get(p.key); this.item(p, part); if (part.glass) (glass[zoneGlass(p.o)] ||= []).push([p, part.glass]); }
    for (const o in glass) { const L = glass[o], m = L.length; L.sort((a, b) => a[0].a - b[0].a); L.forEach(([p, part], i) => this.item({ ...p, o, key: p.key + '#v', mat: 'glass', a: i / m * .86, b: i / m * .86 + .14 }, part)); }
    onStep?.(1); return this.items.slice(L0);
  }
  taille(p) { const part = p.make().finish(); /* les statues n'ont pas de version simple : au loin, on garde la moyenne */ if (p.loin && part.mid) part.coarse = part.mid; lot(NIV.map(k => part[k]).filter(Boolean)); return part; }
  /** Resserre les pièces dont tout est fini : on ne garde que les faces qu'on verra, et chaque degré de détail prend sa place à part. */
  serre() {
    const L = new Map(); for (const it of this.items) if (it.p.mat !== 'glass') L.set(it.part, (L.get(it.part) ?? true) && it.prog >= 1.5);
    for (const [part, fini] of L) if (fini && !part.serre) { rends(part.geo.lot); const d = resserre(part.done), m = part.mid && resserre(part.mid), c = part.coarse === part.done ? d : part.coarse === part.mid ? m : resserre(part.coarse); this.pose(part, { geo: d, done: d, mid: m, coarse: c, serre: true }); for (const g of new Set([d, m, c])) if (g) lot([g]); }
  }
  /** Retaille en entier une pièce resserrée, quand on se remet à y bâtir. */
  refais(part, p) { for (const k of NIV) if (part[k]) rends(part[k].lot); const n = this.taille(p); this.pose(part, { geo: n.geo, done: n.done, mid: n.mid, coarse: n.coarse, serre: false }); }
  pose(part, n) { Object.assign(part, n); for (const it of this.items) if (it.part === part && it.base) this.habille(it); }
  /** Donne sa géométrie à un élément. Au premier regard, on part du plus simple : le degré de détail suit dès l'image d'après. */
  habille(it) { const q = it.part, u = it.m.userData, done = it.prog >= 1.5, loin = done && (!it.base || q.serre), g = loin ? q.coarse : done ? q.done : q.geo; it.base = done ? q.done : q.geo; it.m.geometry = g; u.full = g; u.far = loin ? 2 : 0; u.coarse = done && q.coarse !== q.done ? q.coarse : null; }
  /** À chaque image : rend ce qui dort si la place manque. */
  range(age = 90) { if (++Place.n % 30 && age) return; if (Place.tot > Place.max) for (const l of [...Place.la].sort((a, b) => a.vu - b.vu)) { if (Place.tot <= Place.max || Place.n - l.vu < age) break; rends(l); } }
  get place() { return Place; }
  item(p, part) {
    const m = new THREE.Mesh(part.geo, this.mats[p.mat || 'stone']), i = this.items.length; m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false; if (part.geo.lot) m.onBeforeRender = vue; const c = Math.cos(p.ang), s = Math.sin(p.ang), e = m.matrixWorld.elements; e[0] = c; e[2] = -s; e[8] = s; e[10] = c; e[12] = p.x; e[13] = p.y; e[14] = p.z; e[1] = 0; e[9] = (i * .6180339) % 1; e[5] = 1.01;
    const k = part.geo.boundingSphere.center; m.ws = new THREE.Sphere(new THREE.Vector3(c * k.x + s * k.z + p.x, k.y + p.y, -s * k.x + c * k.z + p.z), part.geo.boundingSphere.radius + .8); m.visible = false;
    if (p.mat === 'glass') this.P.addGlass(m, this.mats.tint, this.group); else this.P.add(m, { shadow: p.found || p.enfoui || p.flat || p.noShadow ? [] : [0, 1, 2], probe: !p.found && !p.enfoui && !p.flat && !p.noShadow, parent: this.group });
    const it = { p, part, m, prog: 0, i }; m.userData.item = it; this.items.push(it); (this.by[p.o] ||= []).push(it); return it;
  }
  /** Refait la géométrie d'un élément (décor choisi en cours de partie). */
  remplace(it) { const old = it.part, part = it.part = this.taille(it.p), m = it.m, k = part.geo.boundingSphere.center, c = Math.cos(it.p.ang), s = Math.sin(it.p.ang); this.cache.set(it.p.key, part); it.base = null; m.geometry = m.userData.full = part.geo; m.userData.coarse = null; m.userData.far = 0; m.ws.center.set(c * k.x + s * k.z + it.p.x, k.y + it.p.y, -s * k.x + c * k.z + it.p.z); m.ws.radius = part.geo.boundingSphere.radius + .8; for (const k of NIV) if (old[k]) rends(old[k].lot); }
  /** Prête à un élément une géométrie à lui seul, le temps que le joueur y bâtisse ; rien : il reprend celle qu'il partage avec les autres. */
  prete(it, part = null) { const a = it.part; if (part) { it.commune ||= a; lot([part.geo]); it.part = part; } else if (it.commune) { it.part = it.commune; delete it.commune; rends(a.geo.lot); } else return; it.base = null; this.habille(it); }
  /** Avancement 0..1 d'un ouvrage ; dp = avancement par seconde (règle la chute des pierres). */
  set(id, p, dp = 0) {
    this.prog[id] = p; const L = this.by[id]; if (!L) return; for (const it of L) { const r = it.tenu ?? (p - it.p.a) / (it.p.b - it.p.a), q = it.tenu ?? (p >= 1 ? 2 : clamp(r, 0, 1)), e = it.m.matrixWorld.elements; it.prog = q; const vis = q > 0; if (it.m.visible !== vis) it.m.visible = vis; if (!vis) continue; const done = q >= 1.5; if (!done && it.part.serre) this.refais(it.part, it.p); const g = done ? it.part.done : it.part.geo; if (it.base !== g) this.habille(it); e[1] = done ? 2 : clamp(r, 0, 1.45); e[5] = 1 + (it.tenu != null ? it.pas || 1e-5 : Math.max(dp > 0 ? .0015 : 1e-5, dp / (it.p.b - it.p.a) * .55)); }
  }
  /** Tient chaque pièce d'un ouvrage là où on le dit, quel que soit son avancement. fn(it) : 0 à 1, 2 quand elle est finie ; rien : on lâche tout. */
  tiens(id, fn = null) { for (const it of this.by[id] || []) if (fn) it.tenu = fn(it); else delete it.tenu; this.set(id, this.prog[id] || 0); }
  /** Rend à la carte graphique la place des pièces qu'on ne voit pas ; elles y retourneront d'elles-mêmes le moment venu. */
  allege() { const vues = new Set(this.items.filter(i => i.m.visible).map(i => i.part)); for (const part of this.cache.values()) { if (part.glass && !vues.has(part.glass)) part.glass.geo.dispose(); if (!vues.has(part)) for (const k of NIV) if (part[k]) rends(part[k].lot); } }
  /** Position du front de pose d'un élément en cours (coordonnées monde). */
  front(it) { const w = workAt(it.part.work, it.prog); if (!w) return null; const c = Math.cos(it.p.ang), s = Math.sin(it.p.ang); return { x: c * w[0] + s * w[2] + it.p.x, y: w[1] + it.p.y, z: -s * w[0] + c * w[2] + it.p.z }; }
  active(id) { return (this.by[id] || []).filter(i => i.prog > 0 && i.prog < 1); }
  stats() { let stones = 0, t0 = 0, t1 = 0, vol = 0; const o = {}; for (const it of this.items) { stones += it.part.stones; t0 += it.part.tris[0]; t1 += it.part.tris[1]; vol += it.part.vol; const k = it.p.key; o[k] = (o[k] || 0) + it.part.tris[0] + it.part.tris[1]; } let v = 0; for (const c of this.cache.values()) v += c.verts; return { pieces: this.items.length, types: this.cache.size, stones, faces: t0, moulures: t1, vol: Math.round(vol), verts: v, top: Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 14).map(e => e.join(' ')).join(', ') }; }
}
