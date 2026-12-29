import * as THREE from 'three';
import { prises, quat, Corde } from './objets.js';
import { devant } from './gestes.js';
import { GrandeRoue, SOL_ROUE } from './engins.js';
import { OEIL } from './marche.js';
import { Cloche, gibet, PENDUES, barre, fourches, pain, table, TABLE, bati, plaqueBrulee, potenceB, traineau } from './bronze.js';
import { Etincelles } from './objets.js';
import { Eclats } from './imagier.js';
import { G } from '../gfx/pipeline.js';
import { freeCraft } from '../world/pool.js';
import { GND } from '../world/terrain.js';
import { clamp, lerp } from '../core/util.js';
const { PI, tan, sin, cos, abs, min, max, hypot, atan2, floor, random } = Math, TAU = PI * 2;

// Les gestes du fondeur, vus par les yeux du joueur : frapper le bronze, pousser la planche, poser les lettres,
// danser sur la fosse, percer le four, casser la croûte, tenir une corde qui vous soulève.
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), H = new THREE.Vector3(0, 1, 0), MX = new THREE.Matrix4(), QT = new THREE.Quaternion();
/** Pose un outil par sa tête : tete, où elle est ; w, d'où vient le manche ; l, de la tête à la main. */
const parLaTete = (o, tete, w, l) => { Y.set(-w[0], -w[1], -w[2]).normalize(); X.crossVectors(Y, H).normalize(); Z.crossVectors(X, Y); QT.setFromRotationMatrix(MX.makeBasis(X, Y, Z)); return o.oriente(tete[0] - Y.x * l, tete[1] - Y.y * l, tete[2] - Y.z * l, QT); };

/** n coups de maillet, de côté, sur le flanc de quelque chose qui sonne. P : le point frappé. son : un nom, ou f(i). */
export async function tape(Q, P, n, txt, { nom = 'Frapper', d = .92, h = 1.5, a, sol, son, fn, garde, type = 'maillet', l = .285, r = .072, vue, tout } = {}) {
  const q = devant(Q, ...(vue || P), d, { h, a, sol }), mt = Q.chose(type), c = cos(q.a), s = sin(q.a); let u = 0, k = 0; const pt = (x, y, z) => [P[0] + c * x + s * z, P[1] + y, P[2] - s * x + c * z], di = (x, y, z) => [c * x + s * z, y, -s * x + c * z];
  Q.mainsScene = () => { const v = 1 - u; parLaTete(mt, pt(r + .17 * v + .25 * (1 - k), .05 * v - .35 * (1 - k), .03 + .16 * v + .1 * (1 - k)), di(lerp(.62, .30, v), -.38, .86), l); return { d: prises(mt).d }; }; Q.but(txt); Q.anime(.4, v => { k = v; });
  for (let i = 0; i < n; i++) { if (tout && !i) await Q.attend(d * .55); else await Q.toc(nom); await Q.anime(.09, v => { u = -.16 * sin(v * PI); }); await Q.anime(.09, v => { u = v; }, false); if (typeof son === 'function') son(i); else if (son) Q.J.son(son); Q.M.shake = .05; fn?.(i); await Q.anime(.22, v => { u = 1 - v; }); }
  Q.but(null); await Q.anime(.22, v => { k = 1 - v; }); Q.mainsScene = null; Q.jette(mt); if (!garde) Q.Ma.defige(q.x, q.z); return q;
}

/** Le maillet frappe de face, à plat, ce qui est devant le joueur. v : recul, 0 au contact ; k : 1 quand il est levé. */
const deFace = (mt, P, a, v, k, l = .285) => { const c = cos(a), s = sin(a), pt = (x, y, z) => [P[0] + c * x + s * z, P[1] + y, P[2] - s * x + c * z], di = (x, y, z) => [c * x + s * z, y, -s * x + c * z]; return parLaTete(mt, pt(.10 * v + .15 * (1 - k), .06 * v - .35 * (1 - k), .074 + .26 * v + .15 * (1 - k)), di(lerp(.70, .42, v), lerp(-.42, -.30, v), lerp(.48, .78, v)), l); };
/** On casse la croûte de terre brûlée. L : [[u, v], …], où l'on frappe ; fn(i) après chaque coup. */
export async function decroute(Q, c, L, txt, { fn, type = 'maillet', nom = 'Frapper', d = 1.02 } = {}) {
  const m = Q.Ma, mt = Q.chose(type), ec = new Eclats(Q, null, 60, plaqueBrulee()), pl = (u, v) => { const p = c.peau(u, v), o = c.peau(u, v, 1), a = atan2(o[0] - p[0], o[2] - p[2]); return { p, a, n: [sin(a), 0, cos(a)] }; }, vue = (u, v) => { const e = c.peau(u, 0, 0), q = pl(u, v); return [[e[0] + q.n[0] * d, GND + 1.55, e[2] + q.n[2] * d], [q.p[0], q.p[1] + .10, q.p[2]]]; }; let [U, V] = L[0], u = 0, k = 0; m.fige(...vue(U, V), .8); await Q.attend(.8); Q.but(txt);
  Q.mainsScene = () => { const q = pl(U, V); deFace(mt, q.p, q.a, 1 - u, k); return { d: prises(mt).d }; }; await Q.anime(.35, v => { k = v; });
  for (let i = 0; i < L.length; i++) { const [u1, v1] = L[i]; if (i) { const u0 = U, v0 = V; await Q.anime(.55, q => { U = lerp(u0, u1, q); V = lerp(v0, v1, q); const w = vue(U, V), f = m.fixe; f.p = w[0]; f.v = w[1]; f.d = .001; }); } await Q.toc(nom); await Q.anime(.09, v => { u = -.18 * sin(v * PI); }); await Q.anime(.08, v => { u = v; }, false); Q.J.son('maillet'); Q.J.son('gravier'); Q.M.shake = .07; const q = pl(U, V); c.ecroute(U, V, .66); for (const [du, dv] of [[0, 0], [.03, .12], [-.03, -.1], [.05, -.16], [-.05, .15]]) ec.jaillit(pl(U + du, V + dv).p, [q.n[0] * .6, .1, q.n[2] * .6], 4); Q.M.fx.puff(q.p[0], q.p[1], q.p[2], .5, [.34, .26, .18], [q.n[0] * .4, .1, q.n[2] * .4], 1.2); fn?.(i); await Q.anime(.22, v => { u = 1 - v; }); }
  Q.but(null); await Q.anime(.25, v => { k = 1 - v; }); Q.mainsScene = null; Q.jette(mt); const w = vue(U, V)[0]; return { fin() { m.defige(w[0], w[2]); } };
}
/** Un coup franc sur la pince de la cloche. son() : ce qu'on entend ; après, on reste là, à écouter. */
export async function frappe(Q, c, u, { v = .13, nom = 'Frapper', txt, son, type = 'maillet', d = 1.02, n = 1, fn } = {}) {
  const m = Q.Ma, mt = Q.chose(type), e = c.peau(u, v), o = c.peau(u, v, 1), a = atan2(o[0] - e[0], o[2] - e[2]), P = [e[0] + sin(a) * d, GND + 1.55, e[2] + cos(a) * d]; let w = 0, k = 0; m.fige(P, [e[0], e[1] + .30, e[2]], .7); await Q.attend(.7); if (txt) Q.but(txt); Q.mainsScene = () => { deFace(mt, e, a, 1 - w, k); return { d: prises(mt).d }; }; await Q.anime(.35, q => { k = q; });
  for (let i = 0; i < n; i++) { await Q.toc(nom); await Q.anime(.13, q => { w = -.30 * sin(q * PI); }); await Q.anime(.09, q => { w = q; }, false); son?.(i); Q.M.shake = .06; fn?.(i); await Q.anime(.25, q => { w = 1 - q; }); } Q.but(null); await Q.anime(.3, q => { k = 1 - q; }); Q.mainsScene = null; Q.jette(mt); return { fin() { m.defige(P[0], P[2]); }, P };
}

/** La brouette du fondeur : ses deux cloches d'essai balancent aux cahots. */
export class Brouette {
  constructor(Q, x, z, a) { this.Q = Q; this.b = Q.chose('brouette'); this.g = Q.chose(gibet(), freeCraft()); this.c = PENDUES.map(([, , r]) => { const c = new Cloche(Q.M, r, { n: 28 }); Q.choses.push(c); return c; }); this.th = [[0, 0, 0, 0], [0, 0, 0, 0]]; this.A = null; this.tin = 0; this.pose(x, z, a); this.stop = Q.chaque(dt => this.maj(dt)); }
  /** a : cap de la brouette, la roue devant. */
  pose(x, z, a) { this.x = x; this.z = z; this.a = a; const o = a - PI / 2; this.b.pose(x, GND, z, o); this.g.pose(x, GND, z, o); const c = cos(o), s = sin(o); this.c.forEach((b, i) => { const [u, y, r] = PENDUES[i], t = this.th[i], q = quat(t[0], o, t[2]), l = 2.14 * r, v = new THREE.Vector3(0, -l, 0).applyQuaternion(q); b.oriente(x + c * u + v.x, GND + y + l + v.y, z - s * u + v.z, q); }); return this; }
  /** Où frapper la cloche i, du côté (sin b, cos b). */
  pt(i, b) { const o = this.a - PI / 2, [u, y, r] = PENDUES[i]; return [this.x + cos(o) * u + sin(b) * r * .93, GND + y + r * .16, this.z - sin(o) * u + cos(b) * r * .93]; }
  /** Elle suit celui qui la pousse, ou reste où il la laisse. */
  suit(A) { this.A = A; if (!A) for (const t of this.th) t[3] += .4; return this; }
  pousse(i, v) { this.th[i][1] += v; }
  maj(dt) {
    const A = this.A, r = A?.route; if (A) { const a = A.p.a, u = sin(a), v = cos(a); this.pose(A.x + u * 1.22, A.z + v * 1.22, a); } if (r && (this.tin -= dt) < 0) { this.tin = .24 + random() * .42; const i = random() < .5 ? 0 : 1; this.th[i][1] += (random() - .5) * 1.5; this.th[i][3] += (random() - .5) * 2.4; this.Q.J.son_?.sonne(i ? 523.3 : 1174.7, { v: .20 + random() * .2, long: .22, ou: [this.x, GND + 1, this.z], portee: 26 }); }
    let vif = A; this.th.forEach((t, i) => { const w = 9.8 / (2.0 * PENDUES[i][2]); for (const j of [0, 2]) { t[j + 1] += (-w * sin(t[j]) - t[j + 1] * 1.5) * dt; t[j] = clamp(t[j] + t[j + 1] * dt, -.55, .55); if (abs(t[j]) > .002) vif = 1; } }); if (vif) this.pose(this.x, this.z, this.a);
  }
}

/** Trois barres d'essai pendues à un portique : la rouge, la dorée, la blanche. Le joueur se tient du côté (sin a, cos a). */
export class Barres {
  constructor(Q, x, z, a) { Object.assign(this, { Q, x, z, a }); Q.chose(fourches(), freeCraft()).pose(x, GND, z, a); this.b = [-1, 0, 1].map(al => Q.suit(barre(Q.M, 0, al))); this.t = [[.02, 0], [-.015, 0], [.01, 0]]; this.pose(); this.stop = Q.chaque(dt => this.maj(dt)); }
  at(i) { const u = (i - 1) * .4; return [this.x + cos(this.a) * u, GND + 1.28, this.z - sin(this.a) * u]; }
  pt(i) { const p = this.at(i); return [p[0] + sin(this.a) * .02, p[1] - .20, p[2] + cos(this.a) * .02]; }
  pousse(i, v) { this.t[i][1] += v; }
  pose() { this.b.forEach((o, i) => { const p = this.at(i); o.pose(p[0], p[1], p[2], this.a, this.t[i][0]); }); }
  maj(dt) { let vif = 0; for (const t of this.t) { t[1] += (-46 * sin(t[0]) - t[1] * 1.3) * dt; t[0] = clamp(t[0] + t[1] * dt, -.5, .5); if (abs(t[0]) > .001 || abs(t[1]) > .01) vif = 1; } if (vif) this.pose(); }
  /** La blanche casse : le haut reste pendu, le bas tombe. */
  casse() {
    const Q = this.Q, M = Q.M, [x, , z] = this.at(2), s = sin(this.a), c = cos(this.a); this.b[2].montre(false); this.b[2] = Q.suit(barre(M, 1, 1)); this.pose(); this.pousse(2, 3); const o = this.bas = Q.suit(barre(M, 2, 1)), y0 = GND + 1.28 - .29; let son = 0;
    Q.anime(.42, k => { const r = PI / 2 * k, y = lerp(y0, GND + .025, k * k), d = .30 * k + .29 * sin(r); o.pose(x - s * .30 * k + s * .29 * sin(r) * 1, y + .29 * cos(r), z - c * .30 * k + c * .29 * sin(r) * 1, this.a, r); void d; if (k > .97 && !son) { son = 1; Q.J.son('clair'); } }, false); return o;
  }
}

/** Compte à la table : huit pains de cuivre en deux rangs de quatre, et l'étain qu'on pose devant. T : { x, z, a }. Rend le nombre de pains d'étain. */
export class Compte {
  constructor(Q, x, z, a) { Object.assign(this, { Q, x, z, a, n: 0 }); this.t = Q.chose(table(), freeCraft()).pose(x, GND, z, a); this.t.d = [.95, .8, .35]; this.cu = Array.from({ length: 8 }, (_, i) => Q.suit(pain(Q.M)).pose(...this.au(...this.cuivre(i)), a + PI / 2 + .05 * sin(i * 5))); this.et = Array.from({ length: 5 }, (_, i) => Q.suit(pain(Q.M, 1)).pose(...this.au(...this.tas(i)), a + .06 * sin(i * 7))); }
  au(u, y, v) { const c = cos(this.a), s = sin(this.a); return [this.x + c * u + s * v, GND + y, this.z - s * u + c * v]; }
  cuivre(i) { return [(i - 3.5) * .096 + (i < 4 ? -.03 : .03), TABLE + .002, -.02]; }
  tas(i) { return i < 2 ? [-.115 + .23 * i, TABLE + .040, -.215] : [-.23 + .23 * (i - 2), TABLE + .002, -.215]; }
  devant(i) { return [[-.174, .174, -.174, .174, 0][i], TABLE + (i === 4 ? .042 : .002), [.15, .15, .243, .243, .196][i]]; }
  async joue(txt) {
    const { Q, a } = this, m = Q.Ma, c = cos(a), s = sin(a), E = this.au(0, OEIL - .04, .66); let g = null, k0 = 0; m.fige(E, this.au(0, TABLE - .04, 0), .9); await Q.attend(.9); Q.mainsScene = () => g ? { d: { g: [g[0], g[1] + .05 + .3 * (1 - k0), g[2]], ax: [-c, 0, s], dn: [-s, -.55, -c], ep: .05 } } : {};
    const va = async (o, P) => { g = [o.x, o.y, o.z]; await Q.anime(.22, v => { k0 = v; }); const p0 = [...g]; Q.J.son('prend'); await Q.anime(.5, v => { g = p0.map((q, i) => lerp(q, P[i], v) + (i === 1 ? .13 * sin(v * PI) : 0)); o.pose(...g, a); }); Q.J.son('clair'); await Q.anime(.2, v => { k0 = 1 - v; }); g = null; };
    for (; ;) { const n = this.n, L = [n < 5 && { nom: n ? 'Encore un' : 'Poser un pain', cle: 1 }, n && { nom: 'En ôter un', cle: -1 }, n && { nom: 'C’est assez', cle: 0 }].filter(Boolean); if (n < 2) Q.bonRang = 0; else Q.bonRang = L.length - 1; const r = n ? await Q.parmi(L, txt) : (Q.but(txt), await Q.toc('Poser un pain', 'pose'), 1); if (!r) break; if (r > 0) { await va(this.et[this.rang(n)], this.au(...this.devant(n))); this.n++; } else { this.n--; await va(this.et[this.rang(n - 1)], this.au(...this.tas(this.rang(n - 1)))); } }
    Q.bonRang = null; Q.but(null); await Q.attend(.3); Q.mainsScene = null; m.defige(...[0, 2].map(i => this.au(0, 0, .95)[i])); return this.n;
  }
  /** Quel pain du tas on prend le n-ième : d'abord ceux du dessus. */
  rang(n) { return [1, 0, 4, 2, 3][n]; }
}

/** Deux grands soufflets derrière le four ; un homme debout dessus passe d'un pied sur l'autre. */
export class Soufflerie {
  constructor(Q, fr) { this.Q = Q; this.fr = fr; this.a = fr.a + PI; const p = fr.au(-2.24, 0, 0); Q.chose(bati(), freeCraft()).pose(p[0], GND, p[2], this.a).d = [1.7, 1.2, 1.0]; this.s = [-1, 1].map(s => ['souffletB', 'souffletH', 'souffletC'].map(t => { const o = Q.chose(t, freeCraft()); o.p0 = fr.au(-2.82, .42, s * .42); return o; })); this.e = new THREE.Vector3(2.1, 1.8, 1.7); this.f = new THREE.Vector3(2.1, 1, 1.7); this.ph = 0; this.son = 0; this.pied = fr.au(-2.82 - 1.12, 0, 0); this.pose(); this.stop = Q.chaque(dt => { const p0 = floor(this.ph / PI); this.ph += dt * 2.5; if (floor(this.ph / PI) !== p0 && hypot(Q.Ma.x - this.pied[0], Q.Ma.z - this.pied[2]) < 9) Q.J.son('soufflet'); this.pose(); }); }
  pose() { this.s.forEach(([b, h, c], i) => { const k = .08 + .20 * (.5 + .5 * (i ? 1 : -1) * cos(this.ph)), [x, y, z] = b.p0; if (!this.fixe) b.oriente(x, y - .03, z, quat(0, this.a, 0), this.e); h.oriente(x, y + .02, z, quat(0, this.a, k), this.e); this.f.y = tan(k) * 2.1; c.oriente(x, y + .01, z, quat(0, this.a, 0), this.f); }); }
  /** Celui qui foule les soufflets. */
  monte(A) { A.pose(this.pied[0], this.pied[2], this.fr.a, 'roue'); A.sol = GND + .60; A.salue = 0; A.allure = .52; return A; }
}

/** On pousse la planche à trousser autour de la cloche de terre. tours : jusqu'où ; fn(k) : tours faits. */
export async function trousse(Q, T, tours, txt, { fn, vite = 1.9 } = {}) {
  const m = Q.Ma, E = GND + OEIL; let k = T.k || 0, v = 0, ph = 0, ra = 0; const cam = () => { const p = T.au(T.rj + .06, 0, -.82), q = T.au(T.rj - .72, .95, .20); return [[p[0], E + .022 * abs(sin(ph * PI)), p[2]], [q[0], GND + 1.06, q[2]]]; }, c0 = cam(); m.fige(...c0, .9); await Q.attend(.95); Q.but(txt); let on = 0;
  Q.mainsScene = dt => { on = min(1, on + dt * 4); const r = [cos(T.th), 0, sin(T.th)], t = [-r[2], -.42, r[0]], y = .935 - .4 * (1 - on); m.mu = clamp(v / 1.3); m.ph = ph; return { d: { g: T.au(T.rj - .20, y, -.090), ax: r, dn: t }, g: { g: T.au(T.rj + .19, y, -.090), ax: r.map(q => -q), dn: t } }; }; Q.bonTenu = () => true;
  await Q.tiens('Pousser', 'marche', (dt, p) => { v += ((p ? vite : 0) - v) * min(1, dt * (p ? 1.9 : 4)); k = min(tours, k + v * dt / (T.rj * TAU)); T.tourne(k); const p0 = floor(ph); ph += v * dt / .74; if (floor(ph) !== p0 && v > .3) Q.J.son('pas'); if (v > .45 && (ra -= dt) < 0) { ra = .52; Q.J.son('raclage'); } const c = cam(), f = m.fixe; f.p = c[0]; f.v = c[1]; f.d = .001; fn?.(k); return k >= tours; });
  Q.bonTenu = null; Q.but(null); await Q.attend(.2); Q.mainsScene = null; const p = T.au(T.rj + .35, 0, -.9); m.defige(p[0], p[2]);
}

/** On appuie des lettres de cire sur le col de la cloche. L : [texte, rang de la lettre à l'envers] ; G : rangs où finit chaque groupe. */
export async function lettres(Q, c, L, G, txt, { dit } = {}) {
  const m = Q.Ma, r = c.nomme(L[0], L[1], 0), au = q => 1 - q, V = 1.415; let u0 = null, on = 0, ap = 0, P = 0; const vue = (u, d) => { const p = c.peau(u, V, d); return [p[0], p[1] + .13, p[2]]; };
  Q.mainsScene = () => { const p = c.peau(P, V - .035, lerp(.20, .030, ap) + .3 * (1 - on)), n = c.peau(P, V, 0), o = c.peau(P, V, 1), nx = o[0] - n[0], nz = o[2] - n[2], l = hypot(nx, nz); /* la paume vers la cloche, les doigts en l'air */ return { d: { g: [p[0], p[1] - .10 - .25 * (1 - on), p[2]], ax: [-nz / l, .15, nx / l], dn: [-nx / l * .35, 1, -nz / l * .35], ouv: 1 } }; };
  for (let i = 0; i < G.length; i++) { const a = i ? G[i - 1] : 0, b = G[i], q = (r.X[a] + r.X[Math.min(b, r.X.length) - 1]) / 2, u = au(q); if (u0 == null) { m.fige(vue(u, .70), c.peau(u, V, 0), .9); P = u; await Q.attend(.9); } else { const s0 = u0; await Q.anime(.9, k => { const w = lerp(s0, u, k); m.fixe.p = vue(w, .70); m.fixe.v = c.peau(w, V, 0); m.fixe.d = .001; P = w; }); } u0 = u; if (!i) Q.but(txt); await Q.anime(.25, k => { on = k; });
    await Q.toc('Appuyer', 'main'); const n = b - a; Q.J.son('prend'); await Q.anime(min(1.5, .16 * n), k => { const j = a + Math.ceil(n * k - 1e-6), x = au(r.X[clamp(j - 1, a, b - 1)]); if (j !== r.n) { r.n = j; c.nomme(L[0], L[1], j); if (L[0][j - 1] !== ' ') Q.J.son('pose'); } P += (x - P) * .4; ap = .5 + .5 * abs(sin(k * n * PI)); }, false); await Q.anime(.25, k => { ap = 1 - k; on = 1 - k; }); await dit?.(i); }
  Q.but(null); Q.mainsScene = null; return u0;
}

/** Une ronde autour d'un point. L : les danseurs, dans l'ordre ; le joueur tient la place zéro tant que moi est vrai. */
export class Ronde {
  constructor(Q, C, r, L, th = 0) { Object.assign(this, { Q, C, r, L, n: L.length + 1, th, v: 0, y: 0, moi: 1, on: 0 }); this.stop = Q.chaque(dt => this.maj(dt)); }
  place(i) { const a = this.th + i / this.n * TAU; return [this.C[0] + cos(a) * this.r, this.C[1] + sin(a) * this.r, a]; }
  /** Chacun gagne sa place, tourné vers le milieu. */
  pose() { this.L.forEach((A, i) => { const [x, z] = this.place(i + 1); A.pose(x, z, this.C); }); return this; }
  part() { this.on = 1; for (const A of this.L) { A.halte(); A.salue = 0; A.fait('carole'); } return this; }
  fini() { this.on = 0; for (const A of this.L) { A.sol = null; A.allure = undefined; A.salue = 1; A.fait('repos'); } this.stop(); }
  maj(dt) { if (!this.on) return; this.th += this.v * dt / this.r; this.L.forEach((A, i) => { const [x, z, a] = this.place(i + 1), p = A.p, k = min(1, dt * 7); p.x += (x - p.x) * k + 0; p.z += (z - p.z) * k; p.a = A.a1 = atan2(-cos(a), -sin(a)); A.sol = GND + this.y; A.allure = max(.05, this.v / .505 / p.s); }); }
}
/** On danse sur la fosse : la terre descend sous les pieds. s : secondes de danse ; fn(k). */
export async function danse(Q, D, s, txt, fn) {
  const m = Q.Ma, E = GND + OEIL; let t = 0, ph = 0, w = 0; const cam = () => { const [x, z, a] = D.place(0), b = a + PI + .42 + .10 * sin(ph * PI), l = 1.6; return [[x, E + D.y + .045 * abs(sin(ph * PI)), z], [x + cos(b) * l, E + D.y - .34, z + sin(b) * l]]; }; m.fige(...cam(), .8); await Q.attend(.8); D.part(); Q.but(txt); Q.bonTenu = () => true; let son = 0; const [gx, gz] = [0, 0];
  Q.mainsScene = () => { const a = D.place(0)[2], [x, z] = D.place(0), T = [-sin(a), cos(a)], N = [-cos(a), -sin(a)], h = q => ({ g: [x + T[0] * .46 * q + N[0] * .20, GND + D.y + 1.06 + .03 * sin(ph * PI), z + T[1] * .46 * q + N[1] * .20], ax: [N[0], .3, N[1]], dn: [T[0] * q, -.15, T[1] * q] }); return { d: h(-1), g: h(1) }; };
  await Q.tiens('Danser', 'marche', (dt, p) => { if (p && !son) { son = 1; Q.J.son('carole'); } w += ((p ? 1.02 : .0) - w) * min(1, dt * (p ? 1.6 : 2.2)); D.v = w; if (w > .2) t += dt; const p0 = floor(ph); ph += w * dt / .86; if (floor(ph) !== p0 && w > .3) { Q.M.shake = .045; const q = D.place(random() * D.n | 0); Q.M.fx.puff(q[0], GND + .05, q[1], .5, [.42, .33, .22], [0, .25, 0], 1.0); } const c = cam(), f = m.fixe; f.p = c[0]; f.v = c[1]; f.d = .001; fn?.(clamp(t / s)); return t >= s; });
  Q.bonTenu = null; Q.but(null); Q.mainsScene = null; const [x, z, a] = D.place(0); D.moi = 0; m.defige(x + cos(a) * 1.15, z + sin(a) * 1.15); void gx; void gz;
}

/** Pose une barre par sa pointe : p, la pointe ; w, de la pointe vers les mains. */
const parLaPointe = (o, p, w) => { Y.set(w[0], w[1], w[2]).normalize(); X.crossVectors(Y, H).normalize(); Z.crossVectors(X, Y); QT.setFromRotationMatrix(MX.makeBasis(X, Y, Z)); return o.oriente(p[0], p[1], p[2], QT); };
const PERCER = { d: { g: [0, .98, 0], ax: [0, 1, 0] }, g: { g: [0, .64, 0], ax: [0, 1, 0] } };
/** Jette une chose dans le four : elle bascule par-dessus le bord, et le feu répond. */
export async function enfourne(Q, fr, o, { vif = 1, fort = 1, froid } = {}) { const E = Q.M.P.camera.position, p0 = [o.x, o.y, o.z], P = [fr.x, GND + 1.62, fr.z]; Q.lache(); let k = 0; Q.mainsScene = () => k < .55 ? { d: { g: [o.x + .10, o.y, o.z], ax: [0, 1, 0], dn: [P[0] - E.x, 0, P[2] - E.z], ouv: 1 } } : {}; await Q.anime(.55, v => { k = v; o.pose(lerp(p0[0], P[0], v), lerp(p0[1], P[1], v) + .30 * sin(v * PI), lerp(p0[2], P[2], v), o.a + v * 2, v * 1.6); }); Q.mainsScene = null; await Q.anime(.18, v => { o.pose(P[0], P[1] - .45 * v, P[2], o.a + 2, 1.6 + v); }, false); Q.jette(o); if (froid) { froid(); return Q.attend(.5); } Q.J.son('flambe'); Q.M.shake = .06; await Q.anime(1.0, v => { fr.flammes(vif * (1 + .9 * fort * sin(PI * min(1, v * 1.4)) * (1 - v))); }, false); fr.flammes(vif); }

/** On perce le four, puis on laisse courir le bronze. n : coups pour ouvrir. dit(etape) : 'coule', 'mi', 'gronde', 'plein', 'encore', 'deborde'. Rend { bave }. */
export async function coule(Q, fr, n, T, dit) {
  const m = Q.Ma, ba = Q.chose('barre'), W = fr.au(1, 1, 1).map((v, i) => v - fr.au(0, 0, 0)[i]), dir = (u, y, v) => { const a = fr.au(0, 0, 0), b = fr.au(u, y, v); return [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; }, V = dir(.62, .62, .62); void W; const vl = hypot(...V), VV = V.map(q => q / vl); let r = .5, on = 0; m.fige(fr.au(.36, OEIL, 1.02), fr.au(.12, .46, 0), .9);
  Q.mainsScene = () => { parLaPointe(ba, fr.N.map((q, i) => q + VV[i] * r * .34), VV); return prises(ba, PERCER); }; await Q.attend(.9); Q.but(T[0]);
  for (let i = 0; i < n; i++) { await Q.toc('Percer'); await Q.anime(.16, v => { r = .5 + .35 * sin(v * PI / 2); }); await Q.anime(.08, v => { r = .85 * (1 - v); }, false); Q.J.son(i < n - 1 ? 'pose' : 'craque'); Q.M.shake = .10; Q.M.fx.puff(fr.N[0], fr.N[1], fr.N[2], .35, [.5, .4, .3], [0, .3, 0], .9); if (i < n - 1) await Q.anime(.3, v => { r = .5 * v; }); }
  // il court : tant qu'on tient la barre en arrière, le trou reste ouvert
  Q.but(null); const J = Q.suit(new Etincelles(Q)); J.jaillit(...fr.N); fr.b.montre(false); let F = 0, k = 0, q = 0, ouv = 1, son = 0, g = 0, e = 0, bave = 0, fin = 0, w = .7, et = 0; const L = fr.au(1.0, .75, 0), U = G.uFeu.value; dit?.('coule'); m.fige(fr.au(-.06, OEIL, 1.02), fr.au(1.55, .86, -.02), 1.3); Q.anime(.3, v => { r = .75 * v; }); Q.but(T[1]); Q.bonTenu = () => F < 1; let pris = 0, seul = 1.6;
  await Q.tiens('Tenir la barre', 'main', (dt, p) => {
    seul -= dt; if (p) pris = 1; const veut = p || seul > 0 && !pris; ouv = veut && !fin ? 1 : 0; r += ((ouv ? .75 : .04) - r) * min(1, dt * 9); if (ouv) { if (q > 0 && q >= k) { k = q = 0; } k = min(1, k + dt * 1.1); q = 0; } else if (k > 0) q = min(k, q + dt * 1.5); const jet = k >= 1 && q < 1 ? 1 : 0; fr.coule(k, q, jet, 1); if (k <= q) fr.coule(0, 0, 0, 1);
    if (jet) { F += dt * .105; if ((son -= dt) < 0) { son = .50; Q.J.son('coule'); } if (F > .55 && (g -= dt) < 0) { g = 1.15 - .45 * F; Q.J.son('gronde'); Q.M.shake = .05 + .06 * F; } } w += ((k > q ? 2.1 : .55 + .5 * min(1, F)) - w) * min(1, dt * 3); U.set(L[0], L[1], L[2], w); fr.monte(clamp((F - .84) / .16), .5 + .5 * min(1, F)); fr.flammes(1 - .55 * min(1, F)); for (const [s, f] of [['mi', .22], ['gronde', .60], ['plein', 1]]) if (F >= f && e < f) { e = f; dit?.(s); }
    if (F > 1.0 && ouv && (et -= dt) < 0) { et = .28; J.jaillit(fr.px, GND + fr.y1, fr.pz); } if (F > 1.17 && !fin) { fin = 1; bave = 1; dit?.('deborde'); Q.J.son('flambe'); } if (!ouv && F > .25 && F < .94 && !on && k <= q) { on = 1; dit?.('encore'); } if (ouv) on = 0; return (F >= .94 || fin) && k <= q;
  }); Q.bonTenu = null; Q.but(null); fr.b.montre(true).pose(...fr.N, fr.a); Q.J.son('pose'); await Q.anime(.5, v => { r = v; }); Q.mainsScene = null; Q.jette(ba); return { bave };
}

/** La montée : une potence sortie du beffroi, deux grandes roues au pied de la tour, et la cloche au bout de la corde. */
export class Levage {
  /** c : la cloche ; P : la poulie ; L : du fil à plomb au mur ; W : [[x, z], [x, z]], les roues ; face : cap de la cloche. */
  constructor(Q, c, P, L, W, face) {
    Object.assign(this, { Q, c, P, face, h: 0, s: 0, vs: 0, th: 0, on: 0, hommes: [] }); const M = Q.M, R = c.R; Q.chose(potenceB(L), freeCraft()).pose(P[0], P[1], P[2], 0); this.tr = Q.chose(traineau(R), freeCraft()).pose(P[0], GND, P[2], 0); this.tr.d = [1.7 * R, 1, 1.1 * R];
    this.W = W.map(([x, z], i) => { const w = new GrandeRoue(Q, x, z, this.poulie(i)); w.tourne(i * .4); w.pied.d = [2.0, 3, 1.5]; w.c = Q.suit(new Corde(M, .020, 3)); return w; }); this.b = [-1, 1].map(s => { const b = Q.suit(new Corde(M, .022, 3)); b.s = s; return b; }); this.g = Q.suit(new Corde(M, .014, 16)); this.g.montre(false); this.pose();
  }
  /** Où la corde de chaque roue passe sur la poulie. */
  poulie(i) { const P = this.P; return [P[0] + (i ? .24 : -.24), P[1] - .02, P[2] + .08 * (i * 2 - 1)]; }
  /** Où elle est : le milieu de la cloche. */
  milieu(k = .9) { return [this.P[0] + this.s, GND + .30 + this.h + k * this.c.R, this.P[2]]; }
  pose() {
    const { c, P, h, s, W } = this, y = GND + .30 + h, R = c.R, X = P[0] + s, t = -s / max(4, P[1] - y); c.pose(X, y, P[2], this.face, 0, 0); c.pose(X + sin(t) * 0, y, P[2], this.face); for (const b of this.b) b.tend([P[0] + b.s * .22, P[1] - .16, P[2]], [X + b.s * .05 * R, y + 2.18 * R, P[2] + b.s * .02], h > .02 ? 0 : .02);
    W.forEach((w, i) => { const p = this.poulie(i); w.c.tend(w.brin(p), p, h > .02 ? .25 : .9); }); return this;
  }
  /** n hommes montent dans les roues. */
  equipe(L, n) { const W = this.W; this.hommes = L.slice(0, n); L.forEach((A, i) => { const dans = i < n; if (!dans && !A.dedans) return; A.la = false; A.halte(); A.dedans = dans; if (!dans) { A.pose(...A.dehors, [W[0].x, W[0].z]); A.sol = null; return; } const w = W[i % 2], j = floor(i / 2), m = Math.ceil(n / 2), rang = min(3, m), x = rang < 2 ? 0 : rang < 3 ? [-.34, .34][j % 2] : [0, -.62, .62][j % 3], z = m > 3 ? (j < 3 ? -.26 : .26) : 0; A.pose(w.x + x, w.z + .06 + z, PI / 2, 'roue'); A.sol = w.y - Math.sqrt(SOL_ROUE ** 2 - x * x); A.salue = 0; w.marcheur(A, i * .37); }); this.marche(0); return this; }
  /** Les roues tournent à v radians par seconde ; les hommes marchent au même pas. */
  marche(v) { this.v = v; }
  tourne(dt) { for (const w of this.W) w.tourne(this.v * dt); }
  /** On regarde les roues, puis la cloche. juste : -1 trop peu, 0 ce qu'il faut, 1 trop. */
  async essai(juste) {
    const Q = this.Q, m = Q.Ma, W = this.W, r0 = this.h; let gr = 0; const f = Q.chaque(dt => { this.tourne(dt); if (abs(this.v) > .05 && (gr -= dt * abs(this.v)) < 0) { gr = .55; Q.J.son('grince'); } this.pose(); }), [bx, by, bz] = this.milieu(1.2), oeil = [m.x, GND + OEIL, m.z], fx = W[0].x - 1.5, fz = W[0].z - 5.7; void oeil;
    m.fige([fx, GND + OEIL, fz], [W[0].x - .1, GND + 1.55, W[0].z], 1.0); await Q.attend(1.1); this.marche(.55); await Q.attend(1.5);
    if (juste < 0) { this.marche(0); await Q.attend(.5); Q.crie('gilles', 'Elle ne bouge pas. … Ah si. Nous.', 2.8); this.marche(-1.3); Q.J.son('grince'); Q.anime(1.4, v => { this.h = r0 + .22 * (1 - v); }); await Q.attend(1.5); this.marche(-.6); Q.J.son('choc'); Q.M.shake = .12; await Q.attend(.5); this.marche(0); await Q.attend(.6); }
    else if (juste > 0) { this.marche(1.4); await Q.attend(.5); m.fige([fx, GND + OEIL, fz], [bx, by + 1.2, bz], .5); Q.J.son('tendue'); await Q.anime(.7, v => { this.h = r0 + 2.6 * v; this.s = -.5 * v; }); Q.M.shake = .16; Q.J.son('choc'); for (let i = 0; i < 3; i++) await Q.anime(.8, v => { this.s = -.5 * (1 - i / 3) * Math.cos(v * PI) * (i % 2 ? -1 : 1); }); this.marche(-.8); await Q.anime(2.0, v => { this.h = r0 + 2.6 * (1 - v); this.s *= .96; }); this.s = 0; this.marche(0); Q.J.son('choc'); }
    else { m.fige([fx, GND + OEIL, fz], [bx, by, bz], 1.2); await Q.anime(1.6, v => { this.h = r0 + .45 * v; }); this.marche(0); this.tr.montre(false); this.tr.d = null; await Q.attend(.3); } f(); this.pose();
  }
  /** On retient la cloche au bout d'une corde pendant qu'elle monte. haut : jusqu'où ; garde : à combien du mur elle touche. fn(quoi). Rend le nombre de fois où elle a touché. */
  async guide(oeil, haut, txt, { garde = 1.7, vite = .74, fn } = {}) {
    const Q = this.Q, m = Q.Ma, R = this.c.R, w = 2 * PI / 4.4; let t = 0, u = 0, n = 0, e = 0, son = 0; const vue = () => { const p = this.milieu(.7); return [p[0], p[1], p[2]]; }, att = () => { const p = this.milieu(0); return [p[0] - R * .93, p[1] + .06, p[2] - .12]; }; this.g.montre(true); m.fige(oeil, vue(), 1.0); await Q.attend(1.0); Q.but(txt); this.vs = .10; this.marche(.48); Q.bonTenu = () => this.vs > .04;
    Q.mainsScene = () => { const D = att(), a = atan2(oeil[0] - D[0], oeil[2] - D[2]), c = cos(a), s = sin(a), z = lerp(.52, .30, u), P = q => [oeil[0] - s * q + c * .10, oeil[1] - .50 - .10 * u + (q - .4) * .30, oeil[2] - c * q - s * .10], A = P(z + .10), B = P(z - .20), d = [D[0] - A[0], D[1] - A[1], D[2] - A[2]], l = hypot(...d), ax = d.map(v => v / l), h = (p, k) => ({ g: p, ax, dn: [-c * k * .85 - s * .3, .25, s * k * .85 - c * .3] }); this.g.tend(D, A, .25 + (1 - u) * l * .05); return { d: h(A, 1), g: h(B, -1) }; };
    await Q.tiens('Retenir', 'corde', (dt, p) => {
      t += dt; u += ((p ? 1 : 0) - u) * min(1, dt * 7); if (p && !son) { son = 1; Q.J.son('tendue'); } if (!p) son = 0; const A = Math.min(1, t / 3) * .62; this.vs += (-w * w * this.s + A * Math.sign(this.vs || 1) * .55 - (p ? 1.15 : 0)) * dt; this.s += this.vs * dt; const lim = garde * 1.02; if (this.s > garde && this.vs > 0) { this.vs *= -.45; this.s = garde; n++; Q.J.son('choc'); Q.J.son_?.sonne(Q.k.f, { v: .4, long: .3, ou: this.milieu(), portee: 80 }); Q.M.shake = .12; fn?.('touche', n); } this.s = clamp(this.s, -lim, lim); this.tourne(dt); this.h = min(haut, this.h + vite * dt); this.pose(); const V = vue(), f = m.fixe; if (f) { const k = min(1, dt * 4); f.v = f.v.map((q, j) => q + (V[j] - q) * k); f.p = oeil; f.d = .001; } for (const [s, q] of [['part', .5], ['mi', haut * .45], ['haut', haut * .85]]) if (this.h > q && !(e & (s === 'part' ? 1 : s === 'mi' ? 2 : 4))) { e |= s === 'part' ? 1 : s === 'mi' ? 2 : 4; fn?.(s, n); } return this.h >= haut;
    }); Q.bonTenu = null; Q.but(null); return n;
  }
  /** Plus personne ne la tient : elle finit seule, et on la suit des yeux. */
  async finit(haut, s) { const Q = this.Q, m = Q.Ma, h0 = this.h, x0 = this.s; Q.mainsScene = null; this.g.montre(false); let t0 = 0; await Q.anime(s, v => { const dt = v * s - t0; t0 = v * s; this.h = lerp(h0, haut, v); this.s = x0 * Math.cos(v * s * 1.4) * (1 - v); this.tourne(dt); this.pose(); const f = m.fixe; if (f) { const p = this.milieu(.7), k = min(1, dt * 3); f.v = f.v.map((q, j) => q + (p[j] - q) * k); f.d = .001; } }, false); this.marche(0); }
}

/** On sonne : on tire quand la corde descend, on lâche quand elle remonte. V : la cloche dans son joug ; oeil, vise : d'où, vers quoi on regarde ; main : où la corde arrive. */
export async function sonner(Q, V, { oeil, vise, main, sol, txt, coups = 6, voix, fn, k = 6.6 } = {}) {
  const m = Q.Ma, cd = Q.suit(new Corde(Q.M, .013, 18)); let th = V.th, v = 0, u = 0, on = 0, lift = 0, n = 0, dir = 0, tb = 0, fini = 0, amp = 0, temps = 0, josse = 0, y0 = main[1]; m.fige(oeil, vise, .9); await Q.attend(.9); Q.but(txt); Q.bonTenu = () => v < -.02 || abs(v) < .02 && th > -.02;
  const bas = V.bout()[1]; Q.mainsScene = dt => { on = min(1, on + dt * 3); const B = V.bout(), dy = clamp((B[1] - bas) * .62, -.62, .55), y = y0 + (u > .5 ? dy : dy * .35) - .5 * (1 - on), A = [main[0], y, main[2]], C = [main[0] + .015, y - .24, main[2] + .01], a = m.a, c = cos(a), s = sin(a), dn = q => [-c * q * .8 - s * .5, .1, s * q * .8 - c * .5]; cd.tend(B, C, .03 + .10 * (1 - u)); return { d: { g: [A[0], A[1] + lift, A[2]], ax: [0, 1, 0], dn: dn(1) }, g: { g: [C[0], C[1] + lift, C[2]], ax: [0, 1, 0], dn: dn(-1) } }; };
  await Q.tiens('Tirer', 'corde', (dt, p) => {
    temps += dt; const aide = temps > 20 && n < 4 || temps > 44; if (temps > 34 && n < 4 && !josse) { josse = 1; fn?.('aide', n); } /* qui ne trouve pas la mesure finit par être porté par elle */
    for (let i = 0; i < 2; i++) { const d = dt / 2, bon = v < -.02 || abs(v) <= .02 && th > -.02; v += (-k * sin(th) - .035 * v - (josse ? (bon ? .55 : 0) : !p ? 0 : aide ? (bon ? .62 : 0) : v <= .02 ? .62 : 1.0)) * d; th += v * d; } th = clamp(th, -1.25, 1.25); u += ((p ? 1 : 0) - u) * min(1, dt * 9); const monte = p && v > .5 && th > -.1; lift += ((monte ? min(.75, .55 * v) : 0) - lift) * min(1, dt * (monte ? 3 : 5)); if (monte && lift > .22) fn?.('leve', n);
    const d1 = Math.sign(v); if (dir && d1 && d1 !== dir) { amp = abs(th); if (amp > .46) { n++; voix(min(1, .35 + .75 * (amp - .4)), n); Q.M.shake = .05 + .05 * amp; fn?.('coup', n, amp); if (n >= coups && amp > .8) fini = 1; } else if (p || amp > .12) Q.J.son('grince'); } if (d1) dir = d1;
    const cible = th * .47; tb += (cible - tb) * min(1, dt * 9); V.pose(th, tb); const f = m.fixe; if (f) { f.p = [oeil[0], oeil[1] + lift, oeil[2]]; f.v = [vise[0], vise[1] + .16 * sin(th) + lift * .7, vise[2]]; f.d = .001; } return fini || fn?.('stop', n) === true;
  }); Q.bonTenu = null; Q.but(null);
  /* on lâche : elle balance encore, de moins en moins */ return { cd, n, lache() { Q.mainsScene = null; cd.tend(V.bout(), [main[0], y0 - .9, main[2]], .05); }, laisse(sec, fin) { let t = 0, d0 = dir; const s = Q.chaque(dt => { t += dt; for (let i = 0; i < 2; i++) { const d = dt / 2; v += (-k * sin(th) - (t > sec ? .75 : .02) * v) * d; th += v * d; } const d1 = Math.sign(v); if (d0 && d1 && d1 !== d0 && abs(th) > .46) voix(min(1, .35 + .75 * (abs(th) - .4)), ++n); if (d1) d0 = d1; tb += (th * .47 - tb) * min(1, dt * 9); V.pose(th, tb); cd.tend(V.bout(), [main[0], y0 - .9, main[2]], .05); if (t > sec && abs(th) < .03 && abs(v) < .05) { s(); fin?.(); } }); return s; } };
}
