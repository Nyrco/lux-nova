import { h, put, say, calme, romain } from './dom.js';
import { icone } from './icones.js';
import { M as T, W, R2 } from '../arch/cathedral.js';
import { levels } from '../arch/west.js';
import { LIFT } from '../world/works.js';
import { YARD } from '../world/site.js';
import { GND, riverZ, riverW } from '../world/terrain.js';
import { clamp, damp, lerp } from '../core/util.js';
const { PI, sin, cos, abs, min, max, hypot, floor, ceil, round } = Math;
const Z = () => document.getElementById('scene');
// Grille des obstacles : coupes horizontales des vraies pierres, à cinq hauteurs.
const PAS = .2, X0 = -92, Z0 = -46, NX = 800, NZ = 520, HS = [-.3, .1, .5, 1, 1.5], RAY = .4, OEIL = 1.64;
const DISQUE = (() => { const o = [], r = RAY / PAS; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (hypot(i, j) <= r + .15) o.push([i, j]); return o; })();

/** Segments où des plans horizontaux coupent un maillage (repère de la pièce). */
function coupes(geo, y0, seuil = 2) {
  const P = geo.attributes.position.array, O = geo.attributes.aOrder?.array, I = geo.index.array, n = min(geo.drawRange.count, I.length), s = HS.map(() => []), lo = y0 + HS[0], hi = y0 + HS[4], bb = geo.boundingBox; if (bb && (bb.max.y < lo || bb.min.y > hi)) return s; const lim = seuil * 65535;
  for (let i = 0; i < n; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ya = P[a + 1], yb = P[b + 1], yc = P[c + 1], mn = min(ya, yb, yc), mx = max(ya, yb, yc); if (mx < lo || mn > hi || mx - mn < .02) continue; if (O && O[I[i]] > lim) continue;
    for (let k = 0; k < 5; k++) { const y = y0 + HS[k]; if (y < mn || y > mx) continue; const L = s[k]; let q = 0, x0 = 0, z0 = 0; for (const [u, v, yu, yv] of [[a, b, ya, yb], [b, c, yb, yc], [c, a, yc, ya]]) { if ((yu < y) === (yv < y)) continue; const t = (y - yu) / (yv - yu), x = P[u] + (P[v] - P[u]) * t, z = P[u + 2] + (P[v + 2] - P[u + 2]) * t; if (q++) { L.push(x0, z0, x, z); break; } x0 = x; z0 = z; } } }
  return s;
}

const LIEUX = [
  { k: 'autel', t: (x, z, v) => v.D.xC - 1.6 - x < 6 && x > W + T && hypot(x - v.D.xC, z) < 4.6 && v.fini('ch-sol'), d: 'Le maître-autel, sous les fenêtres du rond-point. Au matin, le soleil passe d’abord sur lui, puis descend la nef.' },
  { k: 'deamb', t: (x, z, v) => x > v.D.xC && hypot(x - v.D.xC, z) > W + .8 && v.dedans, d: 'Le déambulatoire. Il fait le tour du chœur, pour que les pèlerins gagnent les reliques sans traverser l’office.' },
  { k: 'choeur', t: (x, z, v) => v.dedans && x > W && abs(z) < W, d: 'Le chœur. On commence par lui : dès qu’il est couvert, la messe peut reprendre pendant que le reste sort de terre.' },
  { k: 'croisee', t: (x, z, v) => v.dedans && abs(x) < W - 1 && abs(z) < W - 1, d: 'La croisée. Quatre grosses piles y portent le croisement des deux vaisseaux.' },
  { k: 'transept', t: (x, z, v) => v.dedans && abs(x) < W && abs(z) > W, d: 'Le bras du transept. À l’aube et au couchant, sa rose colore le sol en travers de la nef.' },
  { k: 'laby', t: (x, z, v) => v.S.s.flags.laby && hypot(x - (-W - T * v.D.naveD), z) < 5.4, d: 'Le labyrinthe. On dit que les fidèles le suivaient à genoux, faute de pouvoir aller à Jérusalem.' },
  { k: 'avantnef', t: (x, z, v) => v.dedans && x < v.D.xN && abs(z) < W, d: 'L’entrée de la nef. Levez les yeux : la rose est derrière vous, et le soir elle allume la voûte.' },
  { k: 'nef', t: (x, z, v) => v.dedans && x < -W && abs(z) < W - .4, d: 'La nef. Une voûte à six branches couvre deux travées ; c’est pourquoi une pile sur deux porte davantage.' },
  { k: 'bascote', t: (x, z, v) => v.dedans && abs(z) > W + .9 && abs(z) < R2, d: 'Le bas-côté. Sa voûte basse épaule la grande arcade. Au-dessus, il y a encore la tribune.' },
  { k: 'portail', t: (x, z, v) => x < v.D.xF + 1 && x > v.D.xF - 9 && abs(z) < 19 && v.fini('fa-port'), d: 'Les trois portails. Les figures étaient peintes. L’or et le bleu sont partis avec les siècles, la pierre est restée.' },
  { k: 'chevet', t: (x, z, v) => x > v.D.xC + 8 && !v.dedans && hypot(x - v.D.xC, z) < 30 && v.prog('ch-murs') > .5, d: 'Le chevet. Cinq pans tournés vers l’orient, et des contreforts plantés comme des proues.' },
  { k: 'fosse', t: (x, z, v) => v.sol < GND - 1.6 && !v.dedansBati, d: 'Le fond de la fouille. On creuse jusqu’au bon sol, puis on empile les plus gros blocs, sans ménager le mortier.' },
  { k: 'loge', t: (x, z) => dans('loge', x, z, 1), d: 'La loge des tailleurs. Chacun signe ses pierres d’une marque : c’est elle que l’on compte le jour de la paye.', si: v => v.ouvert('loge') },
  { k: 'forge', t: (x, z) => dans('forge', x, z, 1.5), d: 'La forge. Un tailleur émousse ses ciseaux plusieurs fois par jour ; le forgeron passe plus de temps à les refaire qu’à tout le reste.', si: v => v.ouvert('forge') },
  { k: 'charpente', t: (x, z) => dans('charpente', x, z, 2), d: 'La charpenterie. On assemble la ferme à plat, on marque chaque joint d’un signe, on démonte, puis on remonte là-haut.', si: v => v.ouvert('charpente') },
  { k: 'traits', t: (x, z) => dans('traits', x, z, 3.5), d: 'La maison des traits. Le maître y dessine les arcs grandeur nature sur le sol de plâtre, puis on en tire les gabarits de bois.', si: v => v.ouvert('traits') },
  { k: 'verrerie', t: (x, z) => dans('verrerie', x, z, 1.5), d: 'L’atelier du verrier. Sable de rivière et cendre de hêtre ; un peu de cobalt pour le bleu, du cuivre pour le rouge.', si: v => v.ouvert('verrerie') },
  { k: 'chaux', t: (x, z) => dans('chaux', x, z, 3), d: 'Le four à chaux. Plusieurs jours de feu, puis on éteint la pierre cuite dans l’eau, et on la laisse mûrir.', si: v => v.ouvert('chaux') },
  { k: 'puits', t: (x, z) => dans('puits', x, z, 2.4), d: 'Le puits. Le mortier boit plus que les hommes.' },
  { k: 'ville', t: (x, z) => x < -92 && abs(z) < 30, d: 'La grand-rue. Les pèlerins logent ici, mangent ici, laissent leur monnaie ici. La cathédrale nourrit déjà la ville.' },
];
const dans = (k, x, z, m) => { const y = YARD[k]; return y && abs(x - y.x) < y.w / 2 + m && abs(z - y.z) < y.d / 2 + m; };

/** Promenade à hauteur d'homme, dans l'édifice tel qu'il est. */
export class Visite {
  constructor(J) { this.J = J; this.cache = new Map(); this.x = this.y = this.z = 0; this.a = 0; this.p = 0; this.v = [0, 0]; this.j = [0, 0]; this.k = new Set(); this.niv = null; this.ph = 0; this.vus = new Set(); this.f = { x: 0, y: 0, z: 0, half: 16 }; this.entree(); }
  get D() { return this.J.M.plan.D; } get S() { return this.J.S; }
  prog(id) { return this.J.M.vp[id] || 0; } fini(id) { return this.prog(id) >= .999; } ouvert(s) { return !!this.J.M.ctx?.has?.[s]; }

  // ── Obstacles ──────────────────────────────────────────────────────────────
  /** Coupes d'une pièce, gardées en mémoire quand elle est achevée. */
  tranche(geo, dy, prog) { const fini = prog >= 1, cle = geo.uuid + '|' + dy.toFixed(2); let c = fini && this.cache.get(cle); if (!c) { c = coupes(geo, dy, fini ? 2 : prog); if (fini) this.cache.set(cle, c); } return c; }
  grille(base) {
    const M = this.J.M, g = new Uint8Array(NX * NZ), mettre = (S, x, z, a) => { const c = cos(a), s = sin(a); for (let k = 0; k < 5; k++) { const L = S[k], bit = 1 << k; for (let i = 0; i < L.length; i += 4) { const ax = c * L[i] + s * L[i + 1] + x, az = -s * L[i] + c * L[i + 1] + z, bx = c * L[i + 2] + s * L[i + 3] + x, bz = -s * L[i + 2] + c * L[i + 3] + z, n = max(1, ceil(hypot(bx - ax, bz - az) / PAS)); for (let q = 0; q <= n; q++) { const u = round((lerp(ax, bx, q / n) - X0) / PAS), v = round((lerp(az, bz, q / n) - Z0) / PAS); for (const [di, dj] of DISQUE) { const I = u + di, J = v + dj; if (I >= 0 && J >= 0 && I < NX && J < NZ) g[J * NX + I] |= bit; } } } } };
    for (const it of M.B.items) { if (it.prog <= .01 || it.p.mat === 'glass' || it.p.found || it.p.flat) continue; if (/Lead|Frame|couronne|beffroi|RoofF|RoofL|Vault|quadV|highV|hemiV|marches/.test(it.p.key)) continue; const w = it.m.ws; if (w.center.y - w.radius > base + 2 || w.center.y + w.radius < base - .4) continue; mettre(this.tranche(it.part.coarse || it.part.geo, base - it.p.y, it.prog), it.p.x, it.p.z, it.p.ang); }
    if (base < 1) { const Y = M.yard; for (const m of [Y.old.est.a, Y.old.ouest.a, Y.wall]) if (m.visible) { const e = m.matrixWorld.elements; mettre(this.tranche(m.geometry, 0, e[1]), e[12], e[14], Math.atan2(e[8], e[0])); } }
    return g;
  }
  /** Boîtes orientées : maisons de la ville et bâtiments fermés du chantier. */
  boites() { const L = this.J.M.town.placed.map(p => ({ x: p.x, z: p.z, w: p.w / 2 + RAY, d: p.d / 2 + RAY, c: p.ux, s: p.uz })); for (const k of ['traits', 'hotel', 'etable', 'chaux', 'puits']) if (k === 'puits' || this.ouvert(k)) { const y = YARD[k]; L.push({ x: y.x, z: y.z, w: y.w / 2 + .3, d: y.d / 2 + .3, c: cos(y.a), s: -sin(y.a) }); } return L; }
  libre(x, z, y) {
    const n = this.niv; if (n.sol && !n.sol(x, z)) return false; const u = round((x - X0) / PAS), v = round((z - Z0) / PAS); if (u >= 0 && v >= 0 && u < NX && v < NZ) { const b = this.g[v * NX + u]; if (b) { const r = n.sol ? 0 : y; for (let k = 0; k < 5; k++) if (b & (1 << k)) { const q = HS[k] - r; if (q > .36 && q < 1.8) return false; } } }
    if (!n.sol) { if (hypot(x + 10, z) > 262 || abs(z - riverZ(x)) < riverW(x) + 1.5) return false; for (const b of this.bx) { const dx = x - b.x, dz = z - b.z; if (abs(dx) > 14 || abs(dz) > 14) continue; if (abs(dx * b.c + dz * b.s) < b.w && abs(-dx * b.s + dz * b.c) < b.d) return false; } } return true;
  }
  hauteur(x, z) { return this.niv.sol ? this.niv.y : this.J.M.C.ground(x, z); }

  // ── Étages où l'on peut monter ─────────────────────────────────────────────
  niveaux() {
    const M = this.J.M, D = this.D, L = [{ id: 'sol', nom: 'Au sol' }]; const z0 = W + .75, z1 = R2 - .8, ok = ['ch', 'n1', 'n2'].map(z => this.fini(z + '-vbas')); const xm = D.xM;
    if (ok.some(Boolean)) { const sol = (x, z) => { const q = abs(z); if (x > D.xC) { const r = hypot(x - D.xC, z); return ok[0] && r > z0 && r < z1; } if (q < z0 || q > z1) return false; return x > W + .5 ? ok[0] : x < -W - .5 && x > xm ? ok[1] : x <= xm && x > D.xN + .7 ? ok[2] : false; }; const c = ok[0] ? [W + 4.2, W + 1.5, PI * .94] : [-W - 4.2, W + 1.5, PI * .06]; L.push({ id: 'trib', nom: 'Aux tribunes', y: D.yT + .02, sol, dep: [c[0], c[1], ok[0] ? .55 : -.5], txt: 'La tribune. Avant que l’on ose les arcs-boutants, c’était elle qui retenait les murs hauts.' }); }
    const ec = this.echafaud(); if (ec) L.push(ec);
    if (this.fini('fa-rose')) { const y = levels(D).g3 + .5; L.push({ id: 'gal', nom: 'À la galerie haute', y, sol: (x, z) => x > D.xF - .35 && x < D.xF + 1.1 && abs(z) < 5.2, dep: [D.xF + .1, 0, PI / 2], txt: 'La galerie haute, entre les tours. Un guetteur voit d’ici les voyageurs une demi-journée avant qu’ils ne frappent à la porte.' }); }
    return L;
  }
  /** Plus haute plate-forme d'échafaudage où l'on pose en ce moment. */
  echafaud() { const M = this.J.M; let b = null, h0 = 2.5; for (const id of M.actifs || []) for (const q of M.W.spots(id)) { const k = floor(q.h + .001), y = k > 0 ? q.y0 + k * LIFT + .08 : q.sus ? q.y0 + .12 : 0; if (y > h0) { h0 = y; b = { q, y }; } } if (!b) return null; const { q, y } = b, c = cos(q.a), s = sin(q.a), at = (lx, lz) => [q.x + c * lx + s * lz, q.z - s * lx + c * lz], [x, z] = at(0, .75); return { id: 'ech', nom: 'Sur l’échafaud', y, q, sol: (X, Z) => { const dx = X - q.x, dz = Z - q.z, lx = c * dx - s * dz, lz = s * dx + c * dz; return abs(lx) < q.L / 2 - .25 && lz > .3 && lz < 1.05; }, dep: [x, z, q.a + PI * .72], txt: 'Le boulin est planté dans le mur même : quand on démonte, il reste un trou carré, et les hirondelles s’y installent.' }; }
  monte(n, at) { const J = this.J; J.voile(true); setTimeout(() => { this.place(n, at); J.voile(false); }, calme() ? 40 : 480); }
  place(n, at) { this.niv = n; this.g = this.grille(n.sol ? n.y : 0); const d = at || n.dep || this.depart(); this.x = d[0]; this.z = d[1]; this.a = d[2]; this.p = n.sol ? -.06 : .06; this.y = this.hauteur(this.x, this.z); this.v = [0, 0]; if (!this.libre(this.x, this.z, this.y)) this.degage(); if (n.txt) this.dit(n.txt, n.id); this.barre(); this.J.M.P.settle(1); }
  /** Cherche la place libre la plus proche. */
  degage() { for (let r = .4; r < 14; r += .4) for (let i = 0; i < 20; i++) { const a = i / 20 * 2 * PI, x = this.x + cos(a) * r, z = this.z + sin(a) * r, y = this.hauteur(x, z); if (this.libre(x, z, y)) { this.x = x; this.z = z; this.y = y; return; } } }
  depart() { const D = this.D, f = i => this.fini(i); if (f('fa-port')) return [D.xF - 15, 1.2, -PI / 2]; if (f('n1-murs') && f('n1-sol')) return [D.xM + 2, 0, -PI / 2]; if (f('ch-murs') && !this.J.M.yard.wall.visible) return [2, 0, -PI / 2]; return [-2, 27.4, .12]; }

  // ── Entrer, sortir ─────────────────────────────────────────────────────────
  async entre() {
    const J = this.J, M = J.M; if (J.etat !== 'jeu' || J.bloque) return; J.outil?.(); if (J.P.nom) J.panneau(null); J.etat = 'visite'; document.body.classList.add('muet-ui'); M.ghost(null); M.cam.enabled = false; this.v0 = J.v; if (J.v > 1) J.vitesse(1); J.voile(true); await new Promise(r => setTimeout(r, calme() ? 40 : 620)); const C = M.P.camera; this.fov = C.fov; C.fov = innerWidth < innerHeight ? 74 : 64; C.updateProjectionMatrix(); this.cam0 = { ...M.cam.g }; this.bx = this.boites(); this.vus.clear(); this.rep = null; this.tr = 9; this.sig = -1;
    const st = h('i'), mn = this.mn = h('div.manette', { 'aria-hidden': 'true' }, st); this.el = h('div.barre-visite'); put(Z(), mn, this.el); let id = null; const pos = e => { const r = mn.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1, l = max(1, hypot(x, y)); this.j = [x / l, y / l]; st.style.transform = `translate(${x / l * 40}px, ${y / l * 40}px)`; }; mn.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; mn.setPointerCapture?.(id); pos(e); }); mn.addEventListener('pointermove', e => { if (e.pointerId === id) pos(e); }); for (const k of ['pointerup', 'pointercancel']) mn.addEventListener(k, () => { id = null; this.j = [0, 0]; st.style.transform = ''; });
    this.place({ id: 'sol', nom: 'Au sol' }); this.maj(.01); this.dit(matchMedia('(pointer: coarse)').matches ? 'Le rond de gauche pour marcher, un doigt ailleurs pour regarder.' : 'ZQSD ou flèches pour marcher, Maj pour presser le pas, souris pour regarder.', 'aide'); J.voile(false);
  }
  barre() { const J = this.J; put(this.el, this.niveaux().map(n => h('button.b.p' + (n.id === this.niv.id ? '' : '.n'), { type: 'button', 'aria-pressed': n.id === this.niv.id, onclick: () => { if (n.id === this.niv.id) return; J.son('clic'); this.monte(n, n.id === 'sol' ? this.retour : null); if (this.niv.id === 'sol') this.retour = [this.x, this.z, this.a]; } }, n.nom)), h('button.b.p.r', { type: 'button', onclick: () => this.sort() }, icone('fermer'), 'Quitter')); this.nn = this.niveaux().length; }
  sort() { const J = this.J, M = J.M; if (J.etat !== 'visite') return; document.exitPointerLock?.(); J.voile(true); J.etat = 'quitte'; setTimeout(() => { put(Z()); const C = M.P.camera; C.fov = this.fov; C.updateProjectionMatrix(); document.body.classList.remove('muet-ui'); J.etat = 'jeu'; M.cam.enabled = true; const c = { ...this.cam0, x: clamp(this.x, -90, 60), z: clamp(this.z, -40, 60) * .5 }; M.cam.set({ ...c, d: c.d * .8 }); M.cam.g.d = c.d; if (this.v0 > 1) J.vitesse(this.v0); J.cle = null; J.maj(true); M.P.settle(1); J.voile(false); }, calme() ? 40 : 480); }
  dit(t, k) { if (this.vus.has(k)) return; this.vus.add(k); this.rep?.remove(); const e = this.rep = h('p.reperes.verre', { role: 'status' }, t); Z().append(e); this.tr = 0; setTimeout(() => { if (this.rep === e) { e.remove(); this.rep = null; } }, 5200 + t.length * 42); }

  // ── Commandes ──────────────────────────────────────────────────────────────
  entree() {
    const c = document.getElementById('c'), on = () => this.J.etat === 'visite'; let p = null; const tourne = (dx, dy, k) => { this.a += dx * k; this.p = clamp(this.p + dy * k * .9, -1.35, 1.45); };
    c.addEventListener('pointerdown', e => { if (!on()) return; p = { id: e.pointerId, x: e.clientX, y: e.clientY }; c.setPointerCapture?.(e.pointerId); if (e.pointerType === 'mouse' && e.button === 0 && !document.pointerLockElement) { try { c.requestPointerLock?.()?.catch?.(() => { }); } catch { } } });
    c.addEventListener('pointermove', e => { if (!on()) return; if (document.pointerLockElement === c) { tourne(-e.movementX, -e.movementY, .0022); return; } if (!p || e.pointerId !== p.id) return; tourne(e.clientX - p.x, e.clientY - p.y, .0045); p.x = e.clientX; p.y = e.clientY; }); for (const k of ['pointerup', 'pointercancel']) c.addEventListener(k, () => { p = null; });
    addEventListener('keydown', e => { if (!on() || e.target.closest?.('input,textarea')) return; this.k.add(e.code); if (/^(Arrow|Space)/.test(e.code)) { if (e.code === 'Space') { if (e.target.closest?.('button')) return; this.J.basculer(); } e.preventDefault(); } if (/^(Digit|Numpad)[1-3]$/.test(e.code)) this.J.vitesse(+e.code.slice(-1)); }); addEventListener('keyup', e => this.k.delete(e.code)); addEventListener('blur', () => this.k.clear());
  }
  foyer() { const f = this.f, s = sin(this.a), c = cos(this.a); f.x = this.x - s * 7; f.y = this.y + 4; f.z = this.z - c * 7; f.half = this.niv?.sol ? 20 : 17; return f; }
  maj(dt) {
    const J = this.J, M = J.M, K = this.k, on = !J.fenetre; if (!on && document.pointerLockElement) document.exitPointerLock(); let mx = this.j[0], mz = -this.j[1]; if (on) { if (K.has('KeyW') || K.has('ArrowUp')) mz += 1; if (K.has('KeyS') || K.has('ArrowDown')) mz -= 1; if (K.has('KeyA')) mx -= 1; if (K.has('KeyD')) mx += 1; if (K.has('ArrowLeft')) this.a += 1.7 * dt; if (K.has('ArrowRight')) this.a -= 1.7 * dt; } else mx = mz = 0; const l = hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
    const vite = K.has('ShiftLeft') || K.has('ShiftRight') ? 6.4 : this.niv.sol ? 2.2 : 3.3, s = sin(this.a), c = cos(this.a), tx = (-s * mz + c * mx) * vite, tz = (-c * mz - s * mx) * vite; this.v[0] = damp(this.v[0], tx, 9, dt); this.v[1] = damp(this.v[1], tz, 9, dt); const n = max(1, ceil(hypot(...this.v) * dt / .12)), q = dt / n; const va = (x, z) => { const y = this.hauteur(x, z); return abs(y - this.hauteur(this.x, this.z)) < .34 && this.libre(x, z, y); }; const pris = !this.libre(this.x, this.z, this.hauteur(this.x, this.z)); for (let i = 0; i < n; i++) { const nx = this.x + this.v[0] * q, nz = this.z + this.v[1] * q; if (pris || va(nx, nz)) { this.x = nx; this.z = nz; } else if (va(nx, this.z)) { this.x = nx; this.v[1] *= .5; } else if (va(this.x, nz)) { this.z = nz; this.v[0] *= .5; } else { this.v = [0, 0]; break; } }
    this.y = damp(this.y, this.hauteur(this.x, this.z), 11, dt); const vit = hypot(...this.v), p0 = this.ph; this.ph += vit * dt / .74; if (floor(this.ph) !== floor(p0) && vit > .5) J.son(this.niv.id === 'ech' ? 'pasBois' : this.niv.sol || (M.C.inside(this.x, this.z) && this.fini(M.C.zone(this.x) + '-sol')) ? 'pasPierre' : 'pas'); const b = calme() ? 0 : min(1, vit / 3) * .022;
    const C = M.P.camera, cp = cos(this.p); C.position.set(this.x, this.y + OEIL + abs(sin(this.ph * PI)) * b, this.z); C.lookAt(this.x - s * cp, C.position.y + sin(this.p), this.z - c * cp); C.updateMatrixWorld(); const g = M.cam; g.c.x = g.g.x = this.x; g.c.y = g.g.y = this.y + OEIL; g.c.z = g.g.z = this.z; g.c.d = 12;
    this.tr += dt; if (this.tr > 1.1 && !this.rep) { this.tr = 0; this.regarde(); } this.tg = (this.tg || 0) + dt; if (this.tg > 5) { this.tg = 0; let z = 0; for (const id of M.ids) z += M.vp[id] || 0; z += M.yard.wp || 0; if (abs(z - this.sig) > .02) { this.sig = z; this.g = this.grille(this.niv.sol ? this.niv.y : 0); this.bx = this.boites(); if (this.niveaux().length !== this.nn) this.barre(); } }
  }
  /** Dit, une seule fois, où l'on se trouve. */
  regarde() { if (this.niv.sol) return; const x = this.x, z = this.z; this.sol = this.y; const zn = this.J.M.C.zone(x), id = zn + '-murs'; this.dedansBati = this.J.M.C.inside(x, z) && this.fini(id); this.dedans = this.dedansBati; for (const L of LIEUX) if (!this.vus.has(L.k) && (!L.si || L.si(this)) && L.t(x, z, this)) { this.dit(L.d, L.k); return; } }
}
