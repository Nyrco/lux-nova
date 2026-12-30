import * as THREE from 'three';
import { OEIL } from './marche.js';
import { Chose, prises, quat } from './objets.js';
import { RYTHME, Travail } from './travail.js';
import { elever, repos } from './chaine.js';
import { TR, litM } from './metiers.js';
import { brandit, elan, fil, mains } from './mouvement.js';
import { brassee } from './gestes.js';
import { Carriere, HAUT, TOIT, plancher, poste } from './pierres.js';
import { pierreMain } from '../world/pool.js';
import { GND } from '../world/terrain.js';
import { clamp, lerp } from '../core/util.js';
const { PI, sin, cos, abs, min, max, hypot, floor, atan2 } = Math;

// Les murs de la chapelle, pierre par pierre. Chaque pierre du modèle est taillée, levée s'il le faut, et posée une par une, à sa place exacte (pierres.js) :
// rien ne monte tout seul. Au ras du sol, on pose à la main. Quand le mur arrive à la poitrine, le joueur bâtit lui-même ce qui lui manque : le sol de la chapelle,
// les planchers, la poulie, puis les cintres sous les arcs et sous la voûte. Ces ouvrages de bois sont des « montages » : ils arrivent quand la pierre d'après en a besoin.

/** Combien de pierres : celles du modèle (vérifié par les essais). */
export const PIERRES = 737;
/** Combien peuvent attendre au tas, et là-haut. */
const TAS = 18, LAHAUT = 12;
/** Les montages, dans l'ordre. L'étape des murs où ils arrivent (r : le rang de la pierre qui les attend) se lit dans le modèle ; n : combien de gestes ; paie : en deniers. */
export function montages(U, F) {
  const de = k => U.findIndex(o => !o.fam && o.etage === k), M = [{ g: 'sol', r: de(1), n: 6, paie: 4 }];
  for (let k = 1; k <= HAUT; k++) { M.push({ g: 'etage', k, r: de(k), n: k > 1 ? 15 : 12, paie: 6 }); if (k === 1) M.push({ g: 'poulie', r: de(1), n: 15, paie: 8 }); }
  for (const f of F) M.push({ g: 'cintre', f, r: f.r, genre: f.genre, n: { baie: 2, arc: 3, voute: 5 }[f.genre], paie: { baie: 1, arc: 2, voute: 3 }[f.genre] });
  M.sort((a, b) => a.r - b.r); M.push({ g: 'decintre', r: U.length, n: 4, paie: 3 }); return M;
}
/** Ce que les montages rapportent, moins les pierres du bas, qu'on n'a pas eu à lever. */
export const PLUS = 29;
const BAIES = [4, 3, 2, 1, 0, 5];
/** Un point d'un échafaudage : u le long du mur, r en s'en éloignant. */
const en = (q, u, r, y) => [q.x + cos(q.a) * u + sin(q.a) * r, y, q.z - sin(q.a) * u + cos(q.a) * r];
/** Le charpentier a laissé sa potence en morceaux : le bras, couché sur deux tréteaux, sa roue à côté. */
const ETABLI = [47.2, 7.7], v0 = new THREE.Vector3(), m0 = new THREE.Matrix4(), COUCHE = new THREE.Quaternion().setFromRotationMatrix(m0.makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)));

export class Murs extends Travail {
  constructor(R, id, D) { super(R, id, D); const t = this.t; if (t.v !== 2) { /* une partie d'avant : ses murs montaient tout seuls, on les reprend à la première pierre */ Object.assign(t, { v: 2, m: 0, mi: 0, md: -1, f: [0, 0, 0], moi: [0, 0, 0] }); this.d = [0, 0, 0]; } this.fini = false; this.M = []; }
  /** Prépare les pierres, les échafaudages, la potence en morceaux. */
  installe() {
    const R = this.R, W = R.M.W, C = this.C = new Carriere(R.M, 'cx-murs'), t = this.t; this.N = C.N; for (const k of ['f', 'moi']) t[k] = t[k].map(v => min(v, C.N)); this.d = t.f.slice(); C.n = t.f[2]; this.M = montages(C.U, C.F); t.m = min(t.m, this.M.length); this.fini = t.m >= this.M.length;
    const [mur, chap] = [C.L.find(i => /^amb/.test(i.p.key)), C.L.find(i => !/^amb/.test(i.p.key))]; this.Q = [...W.byItem.get(chap), W.byItem.get(mur)[0]]; const lache = R.suit({ ote: () => { C.lache(); for (const q of this.Q) { q.main = null; q.h = q.tgt = 0; } W.dirty = true; R.M.solCx = null; W.baisse['cx-murs'] = 0; } }); this.lache = lache;
    this.piece = {}; const g = (x, z) => R.M.C.ground(x, z), [X, Z] = ETABLI, y = this.ye = g(X + 1.8, Z) + .555, P = this.piece; P.t1 = R.chose('treteau').pose(X + .25, y - .555, Z - .55, PI / 2); P.t2 = R.chose('treteau').pose(X + 1.42, y - .555, Z - .1, PI / 2); P.bras = R.chose('potenceN').oriente(X, y, Z, COUCHE); P.rea = R.chose('rea'); P.axe = R.chose('axe');
    P.mat = R.chose('matE'); P.rouleau = R.chose('corde').pose(X + 2.6, g(X + 2.6, Z + .5), Z + .5); P.plat = R.chose('plvide').pose(X + 3.5, g(X + 3.5, Z - .3) + .06, Z - .3, .3);
    P.bois = [[0, 0], [.16, 0], [.32, 0], [.08, .13], [.24, .13]].map(([u, h]) => R.chose('etai').pose(X + 4.6 + u, g(X + 4.6, Z - 2) + .07 + h, Z - 1.4 + u * .2, PI / 2 + .04 * u)); P.claies = [0, 1, 2, 3].map(i => R.chose('claie').pose(X + 5.9, g(X + 5.9, Z - 2) + .05 + i * .07, Z - 1.5, PI / 2 + .1 * (i % 2))); this.etat(0); C.montre();
  }
  // ── Où en est le bois ──────────────────────────────────────────────────────
  /** L'étage où l'on travaille ; la poulie est-elle debout ? */
  get etage() { let k = 0; for (let i = 0; i < this.t.m; i++) if (this.M[i].g === 'etage') k = this.M[i].k; return k; }
  get levee() { return this.t.m > this.M.findIndex(x => x.g === 'poulie'); }
  /** Le montage qu'il faut faire maintenant : la pierre suivante l'attend. */
  get mt() { const X = this.M[this.t.m]; return X && this.t.f[2] >= X.r ? X : null; }
  /** Jusqu'où l'on peut poser, et jusqu'où l'on peut lever. */
  get borne() { return this.M[this.t.m]?.r ?? this.N; }
  get plein() { const k = this.etage, X = this.M.find(x => x.g === 'etage' && x.k > k); return X ? X.r : this.N; }
  /** Dresse le bois tel qu'il est au geste où l'on en est ; k : la part du geste en cours. */
  etat(k = 0) {
    const M = this.R.M, W = M.W, t = this.t, H = this.Q.map(() => 0); let sol = 0, levee = 0, haut = 0, dec = 0;
    this.M.forEach((X, i) => {
      const a = i < t.m ? X.n : i === t.m ? t.mi + k : 0;
      if (X.g === 'sol') sol = a / X.n; else if (X.g === 'etage') { BAIES.forEach((b, j) => { const u = clamp(a - j * 2, 0, 2); if (u > 0) H[b] = X.k - 1 + (u <= 1 ? u * .5 : .5 + (u - 1) * .5); }); if (a >= 12) haut = X.k; } else if (X.g === 'poulie') levee = a; else if (X.g === 'cintre') { if (X.f.w) X.f.w.tenu = a / X.n; } else dec = a;
    });
    M.solCx = sol; this.Q.forEach((q, i) => { q.main = H[i]; }); if (dec) { W.baisse['cx-murs'] = min(dec, 3) * .10; for (const f of this.C.F) if (f.w) f.w.tenu = 1 - clamp(dec - 3); }
    this.debout(levee, haut);
  }
  /** Où se dresse la potence, à l'étage k : la travée du midi, là où l'on arrive avec les pierres. */
  place(k) { const q = this.Q[4], y = plancher(k), [x, , z] = en(q, 0, 2.91, 0), [bx, , bz] = en(q, 0, 1.05, 0); return { x, z, a: q.a, y: y + 2.45, g: this.R.M.C.ground(x, z), bx, bz, sol: y }; }
  /** La potence, au a-ième geste de sa construction. */
  debout(a, k) {
    const R = this.R, P = this.piece, L = this.place(max(1, k)), fini = a >= 15, [X, Z] = ETABLI, y = this.ye;
    for (const n of ['t1', 't2']) P[n].montre(!fini); for (const n of ['rouleau', 'plat']) P[n].montre(!fini && a < (n === 'plat' ? 13 : 11)); for (const o of [...P.bois, ...P.claies]) o.montre(this.etage < HAUT);
    for (const n of ['bras', 'rea', 'axe', 'mat']) P[n].montre(!fini); if (this.tenu !== 'rea') { if (a >= 7) { /* tout le bras est là-haut */ } else if (a >= 1) P.rea.oriente(X + 1.86, y, Z - .28, COUCHE); else P.rea.oriente(X + 2.35, y - .502, Z + .42, COUCHE); } if (a < 7) P.axe.oriente(X + 1.86, y + (a < 1 ? -99 : .30 * (1 - clamp((a - 1) / 3))), Z - .28, COUCHE); if (a < 1) P.axe.oriente(X + 1.05, y + .10, Z - .02, quat(0, 0, 0)); /* l'axe attend sur le bras */
    if (a < 4) P.mat.pose(X + 1.2, L.g + .13, Z + 1.9, PI / 2, PI / 2, 0); else { const w = -1.46 * (1 - clamp((a - 4) / 3)), h = 2.45, s = L.a; P.mat.pose(L.bx + cos(s) * -sin(w) * h, L.sol + cos(w) * h, L.bz - sin(s) * -sin(w) * h, s, 0, w); }
    if (a >= 7 && !fini && this.tenu !== 'bras') { const b = a >= 8 ? L : null; if (b) this.bras(b.bx, b.y, b.bz, quat(0, b.a, 0)); }
    if (a >= 8) { P.ch ||= R.chose('cheville'); const h = lerp(.24, -.06, clamp((a - 8) / 3)), c = en(this.Q[4], 0, 1.05 + .17, L.y - 1.12 + h); P.ch.montre(true).pose(...c, L.a); } else P.ch?.montre(false);
    if (!fini) { this.L = null; return; }
    if (this.L && abs(this.L.y - L.y) < .01) return; this.L = L; this.pot ||= R.chose('potence'); this.mat ||= R.chose('matE'); this.cd ||= R.corde(.016, 12); this.plv ||= R.chose('plvide'); this.pot.pose(L.bx, L.y, L.bz, L.a); this.mat.pose(L.bx, L.y, L.bz, L.a); repos(R, this);
  }
  /** Le bras et sa poulie, tout montés, avec l'orientation q. */
  bras(x, y, z, q) { const P = this.piece; P.bras.oriente(x, y, z, q); v0.set(0, -.28, 1.86).applyQuaternion(q); P.rea.oriente(x + v0.x, y + v0.y, z + v0.z, q); P.axe.oriente(x + v0.x, y + v0.y, z + v0.z, q); return P.bras; }

  // ── La chaîne ──────────────────────────────────────────────────────────────
  dispo(j) { return j === 1 ? min(this.t.f[0], this.plein) - this.d[1] : j ? this.t.f[1] - this.d[2] : this.N - this.d[0]; }
  peut(j) {
    const d = this.d; if (!this.M.length || this.fini) return false; if (j === 0) return this.levee ? d[0] < this.N && d[0] - d[1] < TAS : d[0] < this.M[0].r && d[0] - d[2] < TAS;
    return this.dispo(j) > 0 && (j === 1 ? this.levee && !!this.L && d[1] - d[2] < LAHAUT : d[2] < this.borne);
  }
  /** Rien ne sert d'attendre une pierre : c'est du bois qu'il faut. */
  barre(j) { return j === 2 && this.d[2] >= this.borne; }
  passe(j, moi, q) {
    if (j === 0 && !this.levee) { /* au ras du sol : du tas, elle ira droit au mur */ if (moi) this.enj = null; for (let i = 0; i < q; i++) this.range(1); this.depuis = null; this.t.f[1] += q; this.d[1] += q; this.acheve(0, moi, q); if (moi) this.paye(0, q); return; }
    super.passe(j, moi, q);
  }
  /** Au tas, on prend par le dessus. */
  sors(j) { const L = this.st[j]; if (!L?.length) return null; let b = 0; L.forEach((o, i) => { if (o.rang > L[b].rang) b = i; }); return L.splice(b, 1)[0]; }
  acheve(j, moi, q) { super.acheve(j, moi, q); this.fini = this.t.m >= this.M.length; if (this.decide && this.mt !== this.mtVu) this.decide(async () => { }); /* vos gens ont posé la dernière pierre qu'on pouvait : au bois, maintenant */ }
  monte() { super.monte(); this.C?.montre(); }

  // ── Ce qu'on peut faire ────────────────────────────────────────────────────
  async choisit() { const X = this.mt, t = this.t; if (X && t.md !== t.m) { t.md = t.m; const L = DITS[X.g === 'etage' ? 'etage' + min(X.k, 2) : X.g === 'cintre' ? X.genre : X.g]; if (L && (X.genre !== 'baie' || !t.baie)) { if (X.genre === 'baie') t.baie = 1; await this.R.dits(...L.filter(d => this.R.P[d[0]])); this.R.garde(); } } this.mtVu = this.mt; return super.choisit(); }
  actions(met) {
    const E = this.E, X = this.mt; met({ ou: () => E[0].ou(this), nom: 'Tailler', ic: 'frappe', r: 1.9, si: () => this.peut(0) }, 0, () => this.geste(0));
    if (this.levee) met({ ou: () => E[1].ou(this), nom: 'Tirer la corde', ic: 'corde', r: 2.6, si: () => this.peut(1) }, 1, () => this.geste(1));
    met({ ou: () => E[2].ou(this), nom: this.etage ? 'Monter poser' : 'Poser', ic: 'pose', r: 2.4, si: () => this.peut(2) }, 2, () => this.geste(2));
    if (X) { const S = SUITES[X.g]; met({ ou: () => S.ou(this, X), nom: S.nom(X), ic: S.ic || 'frappe', r: 2.6 }, 9, () => this.bati(X, S)); }
  }
  /** Le bois d'abord, quand la pierre l'attend ; sinon poser, dès qu'il y a de quoi ; sinon lever ; sinon tailler. */
  conseil1() {
    const A = this.acts, de = j => A.find(x => x.j === j), X = this.mt; if (X && de(9)) return [de(9), SUITES[X.g].but(X)]; const pris = j => this.eq.some(q => q.a.j === j), ok = (j, n) => de(j) && this.peut(j) && this.dispo(j) >= n, d = this.d;
    const L = [[2, min(8, this.borne - d[2])], [1, min(6, this.plein - d[1])], [0, 1], [2, 1], [1, 1]]; const c = L.find(([j, n]) => !pris(j) && ok(j, n)) || (this.eq.length > 2 || !L.some(([j]) => !pris(j)) ? null : L.find(([j, n]) => ok(j, n))); if (!c) return null;
    return [de(c[0]), c[0] === 0 ? this.E[0].but : c[0] === 1 ? this.E[1].but : this.etage ? 'Montez poser les pierres, une par une.' : 'Posez les pierres au pied du mur, une par une.'];
  }
  // ── Bâtir le bois ──────────────────────────────────────────────────────────
  /** Un montage, geste par geste : on garde le doigt appuyé, ou l'on touche à chaque fois. */
  async bati(X, S) {
    const R = this.R, t = this.t, m = R.Ma, A = { nom: S.nom(X), ic: S.ic || 'frappe' }, encore = () => { suite = 1; }; let suite = 1, t0 = R.J.t, dit = null; this.seule?.(); this.occ = true; const Q = this.quoi = { x0: m.x, z0: m.z, a0: m.a, haut: false, fin: [] }; R.but(null); R.geste = { act: A, agis: encore, touche: encore };
    try {
      while (t.mi < X.n) {
        const i = t.mi, P = S.pas(this, X, i); if (P.but && P.but !== dit) { dit = P.but; R.but(dit); } A.nom = P.nom || S.nom(X); await P.va?.();
        while (!(suite || R.appuie && !R.marche())) { if (R.marche() || R.J.t - t0 > 12) return; await R.attend(.02); }
        suite = 0; await P.fait(); t.mi = i + 1; this.etat(0); t0 = R.J.t; if (t.mi % 5 === 0) R.garde();
      }
      t.m++; t.mi = 0; this.etat(0); this.d = this.t.f.map((v, j) => max(v, this.d[j])); R.paie(X.paie); R.J.son('fini'); if (this.t.m >= this.M.length) this.fini = true; await R.attend(.35);
    } finally { R.geste = null; R.mainsScene = null; this.tenu = null; for (const f of Q.fin) f(); this.etat(0); if (Q.haut) await R.cligne(() => { m.defige(Q.x0, Q.z0); m.a = Q.a0; }); else m.defige(); this.occ = false; this.vu = null; }
  }
  /** Se place : p, l'œil ; v, ce qu'on regarde. De loin, d'un battement de paupières. */
  async campe(p, v, { haut = this.quoi.haut, d = null } = {}) { const R = this.R, m = R.Ma, E = R.M.P.camera.position, l = hypot(E.x - p[0], E.y - p[1], E.z - p[2]); if (haut !== this.quoi.haut || l > 4.2) { await R.cligne(() => { if (this.quoi.haut && !haut) { m.defige(); } this.quoi.haut = haut; m.poste(p, v, .01); m.fixe.vu = 0; m.fixe.main = 0; }); return; } const s = d ?? clamp(l * .16, .06, .5); m.poste(p, v, s); if (s > .12) await R.attend(s * .7); }

  // ── Les aides ──────────────────────────────────────────────────────────────
  vie(q) { return q.a.j === 2 ? this.macon(q) : super.vie(q); }
  /** Il va à sa place : à pied par terre, le long du plancher là-haut, et par l'échelle de l'un à l'autre. */
  async rejoint(A, x, z, a, y) {
    if (y == null) { if (A.sol != null) { A.p.ft = 0; await this.R.attend(.5); A.sol = null; const p = this.R.Ma.abord(x, z) || [x, z]; A.p.x = p[0]; A.p.z = p[1]; A.p.y = this.R.M.C.ground(...p); A.p.ft = 1; } await A.va(x, z, { a }); return; }
    if (A.sol == null || abs(A.sol - y) > .1 || hypot(A.x - x, A.z - z) > 3.4) { A.p.ft = 0; await this.R.attend(.5); A.route = null; A.sol = y; A.p.x = x; A.p.y = y; A.p.z = z; A.p.a = A.a1 = a; A.p.ft = 1; return; }
    if (hypot(A.x - x, A.z - z) < .25) { A.a1 = a; return; } await new Promise(ok => { A.route = { L: [[x, z]], i: 0, a, vite: 0, ok, porte: 0 }; });
  }
  /** Un maçon engagé : il prend une pierre un peu plus loin que la vôtre, et la pose. */
  async macon({ a, A }) {
    const R = this.R, C = this.C, h = this.E[2].aide, fin = () => this.fini || R.travail !== this || R.P[a.id] !== A;
    try {
      while (!fin()) {
        if (!this.peut(2)) { A.fait('repos'); await R.quand(() => fin() || this.peut(2)); await R.attend(.3); continue; }
        const m = R.Ma, moi = m.fixe?.p, s = C.prend(this.borne, moi ? [moi[0], moi[2]] : [m.x, m.z]); if (s < 0) { await R.attend(.4); continue; } const g = this.engage(2, 1, A.x, A.z, 0); if (!g) { C.rend(s); continue; } for (const o of g.L) R.jette(o);
        const o = C.U[s], Q = poste(o), k = this.etage, t0 = R.J.t, ang = atan2(Q.p[0] - 43.49, Q.p[2]), x = o.fam ? 43.49 + sin(ang) * 4.5 : Q.p[0], z = o.fam ? cos(ang) * 4.5 : Q.p[2]; await this.rejoint(A, x, z, atan2(o.c[0] - x, o.c[2] - z), k ? plancher(k) + .06 : null); if (fin()) return; A.fait('pose', 'TROWEL'); await R.attend(max(.35, h.s * RYTHME / this.lot - (R.J.t - t0))); if (fin()) return;
        C.pose(s); this.passe(2, 0, 1); R.anime(.26, q => { if (this.C === C && !this.fini && C.n === this.t.f[2]) C.montre(q); }).catch(() => { });
      }
    } catch (x) { if (!x?.fin) throw x; }
  }
}

// ── Poser une pierre ─────────────────────────────────────────────────────────
/** Mène une recherche à son terme, quatre millièmes de seconde par image : le regard ne saute pas. */
async function sansHate(R, G) { for (; ;) { const t = performance.now(); let r; do r = G.next(); while (!r.done && performance.now() - t < 4); if (r.done) return r.value; await R.attend(.001); } }
/** La truelle étale le mortier, la pierre vient à sa place, un coup de maillet ; et la suivante. Au-dessus du sol, on est monté sur le plancher. */
export async function* poser(R, T, j) {
  const M = R.M, m = R.Ma, C = T.C, E = M.P.camera.position, x0 = m.x, z0 = m.z, a0 = m.a, p0 = m.p, tr = R.chose('truelle').montre(false), mt = R.chose('maillet').montre(false), li = litM(R, [.25, .16], .035); li.haut(0); let b = null, s = -1, haut = false, der = null, ph = -1, k1 = 0, u = 1, v = 0, e = .42, o = null, a = 0, F = null, A = null, B = null, ech = 1, B1 = 0, demi = [.2, .1, .15];
  const pr = (p, x, y, z) => { const c = cos(a), q = sin(a); return [p[0] + c * x + q * z, p[1] + y, p[2] - q * x + c * z]; }, ou = k => [0, 1, 2].map(i => lerp(A[i], B[i], k) + (i === 1 ? .16 * sin(k * PI) : 0)), taille = k => lerp(ech, 1, k * k);
  const met = k => { const p = ou(k), g = taille(k); b.oriente(p[0], p[1] - B1, p[2], quat(0, F.a + .22 * (1 - k), 0), v0.set(g, g, g).clone()); return p; };
  /** Une prise reste à portée de bras. */
  const pres = p => { const d = [p[0] - E.x, p[1] - E.y + .35, p[2] - E.z], l = hypot(...d), k = min(1, .92 / l); return [E.x + d[0] * k, E.y - .35 + d[1] * k, E.z + d[2] * k]; };
  R.mainsScene = mains(() => {
    if (ph === 0) { const w = demi[0] * .8, p = pr(o.c, u * w, -demi[1] + .055 + .13 * (1 - v), demi[2] * .5 + .08 + .05 * (1 - v)); tr.pose(p[0], p[1], p[2], a - u * .5, -.22 * (1 - v), -u * .18); return prises(tr, TR); }
    if (ph === 1) { const p = met(k1), g = taille(k1), l = demi[0] * g > .33, w = l ? .27 : demi[0] * g, c = cos(a), q = sin(a), h = l ? -demi[1] * g * .85 : -min(.10, demi[1] * g * .5), z = l ? demi[2] * g : min(.12, demi[2] * g * .5); /* une longue pierre se prend par-devant, une petite par les côtés */ return { d: { ouv: 1, g: pres(pr(p, w, h, z)), ax: [q, 0, c], dn: [-c, .1, q] }, g: { ouv: 1, g: pres(pr(p, -w, h, z)), ax: [q, 0, c], dn: [c, .1, -q] } }; }
    if (ph === 2) return { d: brandit(mt, { a }, [o.c[0], o.hi[1] - B1, o.c[2]], e) }; return {};
  });
  const jette = () => { if (b) { R.jette(b); F.g.dispose(); b = null; } };
  try {
    for (; ;) {
      if (!T.peut(j)) { ph = -1; tr.montre(false); mt.montre(false); if (der) yield 0; if (!T.peut(j)) return; }
      s = C.prend(T.borne); if (s < 0) return; if (!T.engage(j)) return; o = C.U[s]; const Q = await sansHate(R, C.cherche(s, der)), l = der ? hypot(Q.p[0] - der[0], Q.p[1] - der[1], Q.p[2] - der[2]) : 99, k = T.etage; a = Q.a;
      demi = [0, 1, 2].map(i => (o.hi[i] - o.lo[i]) / 2); { const c = abs(cos(a)), q = abs(sin(a)); demi = [c * demi[0] + q * demi[2], demi[1], q * demi[0] + c * demi[2]]; }
      if (k && !haut || l > 2.9 && (der || hypot(m.x - Q.p[0], m.z - Q.p[2]) > 3)) { ph = -1; tr.montre(false); if (k && !haut) R.J.son('pasBois'); await R.cligne(() => { haut ||= k > 0; m.poste(Q.p, Q.v, .01); m.fixe.vu = 0; m.fixe.main = 0; }); } else { m.poste(Q.p, Q.v, der ? clamp(l * .22, .10, .34) : .34); if (!der) await R.attend(.24); } der = Q.p;
      F = C.forme(s); const g = max(...demi) * 2; ech = min(1, .52 / g); b = R.suit(new Chose(M, F.g, pierreMain(F.graine))); b.montre(false); B = o.c; A = [Q.p[0] - sin(a) * .58 + cos(a) * .10, Q.p[1] - .52, Q.p[2] - cos(a) * .58 - sin(a) * .10]; k1 = 0; u = 1; v = 0; e = .42; B1 = 0; const lit = o.fam !== TOIT || o.lo[1] < 9; ph = 0; tr.montre(true); let dit = 0; const une = (n, f) => { if (dit < n) { dit = n; f(); } };
      li.pose(...pr(o.c, 0, -demi[1], 0), a); li.d[0] = min(.42, demi[0] * .9); li.d[2] = min(.20, demi[2] * .8);
      await R.anime(.62, g => {
        if (g < .28) { v = fil(g, [[0, 0], [.07, 1], [.22, 1], [.28, 0]]); u = fil(g, [[0, 1], [.05, 1], [.23, -1], [.28, -1]]); const h = clamp((g - .05) / .18); if (lit) li.haut(h ? .35 + .65 * h : 0, .55 + .45 * h); if (g >= .05) une(1, () => R.J.son('truelle')); return; }
        une(2, () => { tr.montre(false); ph = 1; b.montre(true); }); if (ph === 1) k1 = fil(g, [[.28, 0], [.70, 1]]);
        if (g >= .70) une(3, () => { met(1); ph = 2; mt.montre(true); R.J.son('pose'); const p = pr(o.c, 0, -demi[1] + .02, demi[2]); M.fx.puff(p[0], p[1], p[2], .26, [.80, .76, .66], [0, .1, 0], .6); R.eclats('mortier', ...p, { n: 4, v: [sin(a) * .5, .3, cos(a) * .5], e: .4, t: .012, sol: p[1] - .02, dure: 1.5 }); li.haut(.3, 1.02); });
        if (ph === 2) { e = elan(clamp((g - .70) / .30), .55); if (g >= .865) une(4, () => { R.J.son('maillet'); M.shake = .03; li.haut(0); }); }
      }, false);
      li.haut(0); C.pose(s); s = -1; C.montre(); jette(); mt.montre(false); ph = -1; yield 1;
    }
  } finally {
    R.mainsScene = null; if (s >= 0) C.rend(s); const range = () => { jette(); R.jette(tr); R.jette(mt); R.jette(li); };
    if (haut) await R.cligne(() => { range(); m.defige(x0, z0); m.a = a0; m.p = p0; }); else { range(); if (der) m.defige(); }
  }
}

// ── Les montages ─────────────────────────────────────────────────────────────
const MARTEAU = .40;
/** Un coup de maillet vertical sur le point P(k) ; fn(k) : ce qu'il enfonce. */
async function frappe(T, P, fn, son = 'bois') { const R = T.R, Q = T.quoi, mt = Q.mt ||= (Q.fin.push(() => R.jette(Q.mt)), R.chose('maillet')), q = { a: Q.a }; let e = .42, k = 0, dit = 0; mt.montre(true); R.mainsScene = Q.mains = Q.mains && Q.genre === 'mt' ? Q.mains : mains(() => Q.tape?.()); Q.genre = 'mt'; Q.tape = () => ({ d: brandit(mt, q, P(k), e) }); await R.anime(MARTEAU, v => { e = elan(v); if (v >= .5 && !dit) { dit = 1; R.J.son(son); R.M.shake = .045; } if (v >= .46) { k = clamp((v - .46) * 9); fn(k); } }, false); }
/** Un geste où l'on tient une chose à deux mains : tiens(k) la place et rend les prises. */
async function porte(T, s, tiens, fn, doux = false) { const R = T.R, Q = T.quoi; Q.mt?.montre(false); let k = 0; Q.genre = 'porte'; R.mainsScene = mains(() => tiens(k)); await R.anime(s, v => { k = v; fn?.(v); }, doux); R.mainsScene = null; }
const G2 = (o, l, y = 0, z = 0, ax = [1, 0, 0]) => prises(o, { d: { g: [l, y, z], ax, dn: [0, -.3, -1] }, g: { g: [-l, y, z], ax, dn: [0, -.3, -1] } });
const PRES = [[-.7, .3], [.75, -.5], [-.1, 1.0], [.5, .9], [-.8, -.9], [.3, -.1]];
export const SUITES = {
  // le sol de la chapelle : on rejette la terre dedans, et on la dame, couche par couche
  sol: {
    ic: 'frappe', nom: () => 'Damer', but: () => 'Remettez la terre dans la chapelle, et damez-la.', ou: () => [43.7, GND + .9, 4.5],
    pas: (T, X, i) => {
      const R = T.R, c = PRES[i % 6], x = 44.6 + c[0], z = c[1], y = k => GND + .9 * (i + k) / 6, a = Math.atan2(43.6 - x, -.2 - z) + .3; return {
        but: 'Remettez la terre dans la chapelle, et damez-la.', va: () => T.campe([x + sin(a) * 1.02, y(0) + OEIL, z + cos(a) * 1.02], [x, y(0) + .45, z], { haut: true }), async fait() {
          const Q = T.quoi, d = Q.d ||= (Q.fin.push(() => R.jette(Q.d)), R.chose('dame')); let dit = 0, h = .1; const m = R.Ma; if (!i) R.J.son('versee');
          await porte(T, .56, k => { const u = min(1, k / .55); h = k < .55 ? .26 * sin(u * PI * .5) : .26 * max(0, 1 - ((k - .55) / .17) ** 2); const g = y(min(1, k / .55)); d.pose(x, g + h, z, a, 0, .04 * sin(k * 6)); return prises(d, { d: { g: [.11, .92, 0], ax: [1, 0, 0], dn: [0, -.6, -.8] }, g: { g: [-.11, .92, 0], ax: [1, 0, 0], dn: [0, -.6, -.8] } }); }, k => { const u = min(1, k / .55); T.etat(u * .999); const f = m.fixe; if (f) { f.p = [x + sin(a) * 1.02, y(u) + OEIL, z + cos(a) * 1.02]; f.v = [x, y(u) + .45, z]; } if (k > .72 && !dit) { dit = 1; R.J.son('enfonce'); R.M.shake = .06; R.M.fx.puff(x, y(1) + .05, z, .55, [.46, .37, .26], [0, .25, 0], 1); } });
        }
      };
    },
  },
  // un étage de plancher, travée par travée : les perches, puis les claies
  etage: {
    ic: 'pose', nom: () => 'Échafauder', but: X => X.k > 1 ? 'Montez l’échafaudage d’un étage.' : 'Dressez l’échafaudage autour du mur.', ou: T => { const q = T.Q[4]; return en(q, -.9, 2.3, GND + 1.1); },
    pas: (T, X, i) => {
      const R = T.R, k = X.k, bas = plancher(k - 1); if (i >= 12) return cheville(T, X, i - 12, k); const b = BAIES[floor(i / 2)], q = T.Q[b], pose = i % 2, o6 = b === 5; let p, v;
      if (o6) { p = [q.x - 2.7, bas + OEIL, 1.6]; v = [q.x - .4, bas + 1.35, 0]; if (k > 1) { p = [q.x - .8, bas + OEIL, 2.7]; v = [q.x - .7, bas + 1.4, 0]; } } else if (k === 1) { p = en(q, .5, 3.9, bas + OEIL); v = en(q, 0, .8, bas + 1.2); } else { const s = b ? 1 : -1, a = q.a + .62 * s; p = [43.49 + sin(a) * 4.75, bas + OEIL, cos(a) * 4.75]; v = en(q, 0, .75, bas + 1.45); }
      const a = atan2(p[0] - v[0], p[2] - v[2]), c = cos(a), s = sin(a); return {
        but: SUITES.etage.but(X), nom: pose ? 'Poser les claies' : 'Dresser les perches', va: () => T.campe(p, v, { haut: k > 1 }), async fait() {
          const o = R.chose(pose ? 'claie' : 'etai'); let dit = 0; T.quoi.fin.push(() => { if (!o.mort) R.jette(o); });
          await porte(T, .50, k0 => {
            if (!pose) { const u = fil(k0, [[0, 0], [.62, 1], [1, 1]]), w = fil(k0, [[.55, 0], [1, 1]]), d = lerp(.62, 1.5, w), x = p[0] - s * d, z = p[2] - c * d, y = bas + lerp(.95, 1.22, u); o.oriente(x, y, z, quat(0, a, lerp(.12, PI / 2, u))); return k0 > .82 ? {} : prises(o, { d: { g: [.22, 0, 0], ax: [1, 0, 0], dn: [0, 0, -1] }, g: { g: [-.24, 0, 0], ax: [1, 0, 0], dn: [0, 0, -1] } }); }
            const u = fil(k0, [[0, 0], [1, 1]]), d = lerp(.60, 1.6, u); o.oriente(p[0] - s * d, bas + lerp(1.02, 1.86, u), p[2] - c * d, quat(lerp(.35, 0, u), a, 0)); return k0 > .72 ? {} : prises(o, { d: { g: [.40, 0, .36], ax: [1, 0, 0], dn: [0, .3, -1], ouv: 1 }, g: { g: [-.40, 0, .36], ax: [1, 0, 0], dn: [0, .3, -1], ouv: 1 } });
          }, k0 => { T.etat(clamp((k0 - .45) / .55) * .999); if (k0 > .55 && !dit) { dit = 1; R.J.son(pose ? 'bois' : 'mat'); R.M.shake = .03; } }); R.jette(o);
        }
      };
    },
  },
  // la poulie : on l'assemble au sol, on la monte, on y passe la corde
  poulie: {
    ic: 'main', nom: () => 'Monter la poulie', but: () => 'Montez la poulie : ses morceaux sont sur les tréteaux.', ou: () => [ETABLI[0] + 1.7, GND + 1.0, ETABLI[1]],
    pas: (T, X, i) => {
      const R = T.R, P = T.piece, [EX, EZ] = ETABLI, y = T.ye, W = [EX + 1.86, y, EZ - .28], q = T.Q[4], L = T.place(1), s = L.sol, e = (u, r, h) => en(q, u, r, s + h);
      if (i < 4) { // au tréteau
        const va = () => { T.quoi.a = 0; return T.campe([W[0] - .05, y + .80, W[2] + .80], [W[0] - .02, y + .02, W[2] + .04], { haut: false }); };
        if (!i) return { but: 'Glissez la roue entre les deux joues.', nom: 'Placer la roue', va, async fait() { T.tenu = 'rea'; const A = [EX + 2.35, y - .30, EZ + .36]; await porte(T, .60, k => { const u = fil(k, [[0, 0], [.55, .62], [1, 1]]), p = u < .62 ? [lerp(A[0], W[0] + .36, u / .62), lerp(A[1], y, u / .62) + .10 * sin(u / .62 * PI), lerp(A[2], W[2], u / .62)] : [lerp(W[0] + .36, W[0], (u - .62) / .38), y, W[2]]; P.rea.oriente(...p, COUCHE); return { d: { ouv: 1, g: [p[0] + .15, p[1] + .01, p[2] + .06], ax: [0, 0, 1], dn: [-1, 0, 0] }, g: u > .7 ? null : { ouv: 1, g: [p[0] - .10, p[1] + .01, p[2] + .12], ax: [1, 0, 0], dn: [0, 0, -1] } }; }); T.tenu = null; R.J.son('pose'); } };
        return { but: 'Chassez l’axe de fer, à coups de maillet.', nom: 'Frapper', va, fait: () => frappe(T, k => [W[0], y + .155 + .30 * (1 - (i - 1 + k) / 3), W[2]], k => T.etat(k * .999), 'clair') };
      }
      if (i < 7) return { but: 'Là-haut, dressez le mât en tirant dessus.', nom: 'Tirer', va: () => T.campe(e(-1.30, .55, 1.62), e(.35, 1.0, lerp(.7, 1.9, (i - 4) / 2)), { haut: true }), async fait() { const Q = T.quoi, cd = Q.cd ||= (Q.fin.push(() => { Q.B?.fin(); R.jette(Q.cd); }), R.corde(.014, 12)), B = Q.B ||= brassee(R, cd, () => { const w = -1.46 * (1 - clamp((Q.am - 4) / 3)), h = 2.75; return e(-sin(w) * h, 1.05, cos(w) * h); }, .10); Q.am = i; await B.coup(k => { Q.am = i + k; T.etat(k * .999); const f = R.Ma.fixe; if (f) f.v = e(.35 * (1 - (i - 4 + k) / 3), 1.0, lerp(.7, 2.0, (i - 4 + k) / 3)); }, .56); if (i === 6) { R.J.son('choc'); R.M.shake = .05; B.fin(); Q.B = null; cd.montre(false); } } };
      if (i === 7) return { but: 'Posez le bras sur le mât, puis chassez la cheville.', nom: 'Poser le bras', va: () => T.campe(e(-.95, .30, 1.62), e(.05, 1.35, 1.65)), async fait() { T.tenu = 'bras'; const A = e(-.55, .72, 1.75), B = [L.bx, L.y, L.bz]; await porte(T, .68, k => { const u = fil(k, [[0, 0], [1, 1]]), r = quat(0, L.a - .9 * (1 - u), .5 * (1 - u)); T.bras(...[0, 1, 2].map(n => lerp(A[n], B[n], u) + (n === 1 ? .22 * sin(u * PI) : 0)), r); return prises(P.bras, { d: { g: [0, -.62, .70], ax: [0, .7, .7], dn: [-1, 0, 0] }, g: { g: [0, -1.02, .32], ax: [0, .7, .7], dn: [1, 0, 0] } }); }); T.tenu = null; R.J.son('mat'); R.M.shake = .05; } };
      if (i < 11) return cheville(T, X, i - 8, 1, 'Posez le bras sur le mât, puis chassez la cheville.');
      if (i < 13) return { but: 'Passez la corde dans la gorge de la poulie.', nom: 'Passer la corde', va: () => T.campe(e(-.72, .72, 1.66), e(-.02, 2.75, 2.0)), async fait() {
        const Q = T.quoi, cd = Q.cr ||= (Q.fin.push(() => R.jette(Q.cr)), R.corde(.016, 30)); Q.mt?.montre(false); cd.montre(true); const yw = L.y - .28, r = .118, tour = [PI, PI * .75, PI / 2, PI / 4, 0].map(t => [t, r]), E = R.M.P.camera.position; let k = 0; R.J.son('tendue');
        const w = (z, h) => en(q, 0, 1.05 + 1.86 + z, yw + h), main = f => e(-.42 + .06 * sin(f * 9), 1.12, 1.18 + .10 * sin(f * 7)); R.mainsScene = mains(() => { const h = main(k), h2 = [h[0], h[1] - .22, h[2]], p = (i - 11 + k) / 2, jet = clamp(p / .30), bout = lerp(0, yw - L.g - .35, clamp((p - .30) / .70)), L1 = [h2, h]; if (jet < 1) { const c = w(0, .20), f = [0, 1, 2].map(n => lerp(h[n], c[n], jet) + (n === 1 ? .35 * sin(jet * PI) : 0)); L1.push(f); } else { for (const [t] of tour) L1.push(w(cos(t) * r, sin(t) * r)); L1.push(w(r, -max(.02, bout))); } cd.file(L1, [0, .05]); const ax = [0, 1, 0]; return { d: { g: h, ax, dn: [-.6, 0, -.4] }, g: { g: h2, ax, dn: [.6, 0, -.4] } }; }); await R.anime(.62, v => { k = v; if (v > .3 && v < .34) R.J.son('grince'); }, false);
      } };
      const av = L.a, pied = [L.x, L.g + .06, L.z]; return { but: 'En bas, nouez la corde au plateau.', nom: 'Nouer', va: () => { T.quoi.a = av; return T.campe([L.x + sin(av) * 1.15 - cos(av) * .1, L.g + 1.62, L.z + cos(av) * 1.15 + sin(av) * .1], [L.x, L.g + .95, L.z], { haut: false }); }, async fait() {
        const Q = T.quoi, cd = Q.cr ||= (Q.fin.push(() => R.jette(Q.cr)), R.corde(.016, 30)); P.plat.montre(true); const n = i - 13, c = cos(av), sn = sin(av), top = L.y - .41; await porte(T, .60, k => { const h = n ? .05 * fil(k, [[0, 0], [.6, 0], [.8, 1], [1, .2]]) : 0; P.plat.pose(pied[0], pied[1] + h, pied[2], av); const y = pied[1] + 1.12 + h, w = (n + k) * 5.5, g = f => [pied[0] + c * f * (.09 + .05 * cos(w)) + sn * .06, y + .10 + .07 * sin(w) * f, pied[2] - sn * f * (.09 + .05 * cos(w)) + c * .06]; cd.montre(true).tend([L.x, top, L.z], [pied[0], lerp(y + (n ? 0 : .22), y, k), pied[2]], n ? 0 : .10 * (1 - k)); return { d: { g: g(1), ax: [c, .2, -sn], dn: [-.4 * c, -.3, -.8] }, g: { g: g(-1), ax: [c, -.2, -sn], dn: [.4 * c, -.3, -.8] } }; }); R.J.son(n ? 'clac' : 'tendue');
      } };
    },
  },
  // un cintre de bois sous un arc, une fenêtre, la voûte
  cintre: {
    ic: 'pose', nom: () => 'Poser le cintre', but: X => ({ baie: 'Posez un petit cintre : la fenêtre va se fermer.', arc: 'Dressez le grand cintre, sous l’arc.', voute: 'Dressez le cintre de la voûte.' }[X.genre]), ou: T => SUITES.etage.ou(T),
    pas: (T, X, i) => {
      const R = T.R, F = X.f, s = plancher(T.etage), dx = F.c[0] - 43.49, a = X.genre === 'arc' ? -PI / 2 : X.genre === 'voute' ? .31 : atan2(dx, F.c[2]), der = i === X.n - 1; let p, v;
      if (X.genre === 'voute') { p = [43.49 + sin(.62) * 3.6, 10.7, cos(.62) * 3.6]; v = [F.c[0], 8.2 + i * .3, F.c[2]]; } else if (X.genre === 'arc') { const z = [1.1, -1.1, 1.5][i]; p = [41.0, s + OEIL + .1, z]; v = [43.1, F.c[1] + [-.5, 0, -.1][i], z * (i > 1 ? 1.1 : .5)]; } else { p = [43.49 + sin(a) * 4.75, s + OEIL, cos(a) * 4.75]; v = [F.c[0], F.c[1] + .35, F.c[2]]; }
      const w = atan2(p[0] - v[0], p[2] - v[2]), c = cos(w), sn = sin(w), va = () => { T.quoi.a = w; return T.campe(p, v, { haut: true }); };
      if (der) { const l = X.genre === 'voute' ? 1.0 : .95, B = [p[0] - sn * l, p[1] - .42, p[2] - c * l]; return { but: 'Calez-le, d’un coup de maillet.', nom: 'Caler', va, fait: () => frappe(T, () => B, k => T.etat(k * .999)) }; }
      return { but: SUITES.cintre.but(X), nom: 'Poser le cintre', va, async fait() { const o = R.chose('solive'); let dit = 0; T.quoi.fin.push(() => { if (!o.mort) R.jette(o); }); await porte(T, .52, k => { const u = fil(k, [[0, 0], [1, 1]]), d = lerp(.66, 1.35, u), t = X.genre === 'baie' ? .42 : .62; o.oriente(p[0] - sn * d, lerp(p[1] - .62, v[1], u), p[2] - c * d, quat(0, w + .25 * (1 - u), .30 * u), v0.set(t, .8, .8).clone()); return k > .8 ? {} : prises(o, { d: { g: [.36, -.02, .05], ax: [1, 0, 0], dn: [0, .3, -1], ouv: 1 }, g: { g: [-.36, -.02, .05], ax: [1, 0, 0], dn: [0, .3, -1], ouv: 1 } }); }, k => { T.etat(clamp((k - .4) / .6) * .999); if (k > .6 && !dit) { dit = 1; R.J.son('bois'); } }); R.jette(o); } };
    },
  },
  // tout est fermé : on fait tomber les coins, le bois descend, et la pierre se tient seule
  decintre: {
    ic: 'frappe', nom: () => 'Ôter les cintres', but: () => 'Entrez ôter le bois, sous la voûte.', ou: () => [40.6, GND + 1.1, 0],
    pas: (T, X, i) => { const R = T.R, p = [42.6, OEIL, .9], v = [44.4, i < 3 ? 1.3 : 6.6, -.4]; return { but: i < 3 ? 'Chassez les coins, sous le cintre.' : null, nom: 'Chasser les coins', va: () => { T.quoi.a = atan2(p[0] - v[0], p[2] - v[2]); return T.campe(p, v, { haut: true, d: i === 3 ? .7 : null }); }, async fait() { if (i < 3) { const a = T.quoi.a; await frappe(T, k => [p[0] - sin(a) * .95, p[1] - .45 - .03 * (i + k), p[2] - cos(a) * .95], k => T.etat(k * .999)); R.M.fx.puff(44.2, 6.2, 0, 1.0, [.7, .66, .58], [0, -.4, 0], 1.4); return; } T.quoi.mt?.montre(false); R.mainsScene = null; R.J.son('craque'); await R.anime(1.1, k => T.etat(k * .999)); await R.attend(.9); } }; },
  },
};
/** La cheville qui lie le bras de la potence à son mât, à l'étage k : trois coups. Quand on a monté d'un étage, la potence vient d'y être hissée. */
function cheville(T, X, i, k, but = 'Remontez la poulie, et chevillez-la.') {
  const R = T.R, P = T.piece, q = T.Q[4], L = T.place(k), h = u => L.y - 1.12 + .36 + lerp(.24, -.06, (i + u) / 3), c = r => en(q, 0, 1.05 + .17, r); return { but, nom: 'Cheviller', va: () => { const p = en(q, -.92, 1.28, L.sol + 1.66), v = c(L.sol + 1.50); /* de côté : le mât ne cache pas la cheville */ T.quoi.a = atan2(p[0] - v[0], p[2] - v[2]); return T.campe(p, v, { haut: true }); }, fait: () => frappe(T, u => c(h(u)), u => { T.etat(u * .999); if (P.ch) P.ch.montre(true).pose(...en(q, 0, 1.05 + .17, h(u) - .36), L.a); }) };
}
/** Ce qu'on entend quand la pierre attend le bois. */
const DITS = {
  sol: [['oudart', 'Le tour est fermé, et il tient. Remettez la terre dedans, et damez-la : ce sera votre sol.']],
  etage1: [['oudart', 'Le mur vous arrive à la poitrine. Plus haut, il vous faut des planches sous les pieds.']],
  poulie: [['colin', 'Et les pierres ? Elles montent l’échelle toutes seules ?'], ['oudart', 'Elles montent à la corde. Le charpentier a laissé un mât, un bras, une roue. Le reste, c’est vous.', { montre: [ETABLI[0] + 1.6, GND + .6, ETABLI[1]] }]],
  arc: [['oudart', 'Un arc ne tient qu’une fois fermé. D’ici là, c’est le bois qui le porte.']],
  baie: [['oudart', 'Une fenêtre, c’est un petit arc. Même règle : le bois d’abord.']],
  voute: [['oudart', 'La voûte, maintenant. Le bois, les nervures, les panneaux. Dans cet ordre, sinon c’est votre tête.']],
  decintre: [['oudart', 'La dernière dalle. Entrez, et faites tomber les coins. C’est là qu’on sait.']],
};

/** Des murs à bâtir pierre par pierre. o : comme pour elever() (chaine.js). */
export const murs = o => {
  const D = elever({ L: [['cx-murs', 0, .985]], n: PIERRES, lot: 4, denier: 1, plus: PLUS, ...o }), pose = D.pose; return Object.assign(D, { classe: Murs, mur: () => null, tic: () => { }, pose(R, T) { pose(R, T); T.installe(); } });
};
