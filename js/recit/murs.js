import * as THREE from 'three';
import { OEIL } from './marche.js';
import { hold } from '../world/people.js';
import { prises, quat } from './objets.js';
import { RYTHME, Travail } from './travail.js';
import { elever, repos } from './chaine.js';
import { TR, litM } from './metiers.js';
import { brandit, campe, elan, fil, mains } from './mouvement.js';
import { Marque, Pierre, Planches, en, enBras, mene, souleve } from './trajet.js';
import { brassee } from './gestes.js';
import { Carriere, HAUT, TOIT, plancher } from './pierres.js';
import { GND } from '../world/terrain.js';
import { clamp, lerp } from '../core/util.js';
const { PI, sin, cos, abs, min, max, hypot, floor, atan2 } = Math;

// Les murs de la chapelle, pierre par pierre. Chaque pierre du modèle est taillée droite dans une pierre brute, posée par terre à côté, reprise à deux mains, portée à pied
// jusqu'à sa place exacte (pierres.js, trajet.js), et posée là : rien ne monte tout seul, et rien ne marche à la place du joueur. Au ras du sol, on pose à la main. Quand le mur arrive à la poitrine, le joueur bâtit lui-même ce qui lui manque : le sol de la chapelle,
// les planchers, la poulie, puis les cintres sous les arcs et sous la voûte. Ces ouvrages de bois sont des « montages » : ils arrivent quand la pierre d'après en a besoin.

/** Combien de pierres : celles du modèle (vérifié par les essais). */
export const PIERRES = 709;
/** Combien peuvent attendre au tas, et là-haut. */
const TAS = 8, LAHAUT = 6;
/** Combien on en taille, ou combien on en monte, avant d'aller les poser. */
const FOURNEE = 3;
/** Les montages, dans l'ordre. L'étape des murs où ils arrivent (r : le rang de la pierre qui les attend) se lit dans le modèle ; n : combien de gestes ; paie : en deniers. */
export function montages(U, F) {
  const de = k => U.findIndex(o => !o.fam && o.etage === k), M = [{ g: 'sol', r: de(1), n: 6, paie: 4 }];
  for (let k = 1; k <= HAUT; k++) { M.push({ g: 'etage', k, r: de(k), n: k > 1 ? 15 : 12, paie: 6 }); if (k === 1) M.push({ g: 'poulie', r: de(1), n: 15, paie: 8 }); }
  for (const f of F) M.push({ g: 'cintre', f, r: f.r, genre: f.genre, n: { baie: 2, arc: 3, voute: 5 }[f.genre], paie: { baie: 1, arc: 2, voute: 3 }[f.genre] });
  M.sort((a, b) => a.r - b.r); M.push({ g: 'decintre', r: U.length, n: 4, paie: 3 }); return M;
}
/** Ce que les montages rapportent, moins les pierres du bas, qu'on n'a pas eu à lever. */
export const PLUS = 3;
const BAIES = [4, 3, 2, 1, 0, 5];
/** Le charpentier a laissé sa potence en morceaux : le bras, couché sur deux tréteaux, sa roue à côté. */
const ETABLI = [47.2, 7.7], v0 = new THREE.Vector3(), m0 = new THREE.Matrix4(), COUCHE = new THREE.Quaternion().setFromRotationMatrix(m0.makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)));

export class Murs extends Travail {
  constructor(R, id, D) { super(R, id, D); const t = this.t; if (t.v !== 2) { /* une partie d'avant : ses murs montaient tout seuls, on les reprend à la première pierre */ Object.assign(t, { v: 2, m: 0, mi: 0, md: -1, f: [0, 0, 0], moi: [0, 0, 0] }); this.d = [0, 0, 0]; } this.fini = false; this.M = []; this.haut = false; this.cordee = []; this.port = new Set(); this.finie = this.marque = null; }
  /** Prépare les pierres, les échafaudages, la potence en morceaux. */
  installe() {
    const R = this.R, W = R.M.W, C = this.C = new Carriere(R.M, 'cx-murs'), t = this.t; this.N = C.N; for (const k of ['f', 'moi']) t[k] = t[k].map(v => min(v, C.N)); this.d = t.f.slice(); C.commence(t.f[2]); this.M = montages(C.U, C.F); t.m = min(t.m, this.M.length); this.fini = this.complet;
    const [mur, chap] = [C.L.find(i => /^amb/.test(i.p.key)), C.L.find(i => !/^amb/.test(i.p.key))]; this.Q = [...W.byItem.get(chap), W.byItem.get(mur)[0]]; this.pl = new Planches(R, this.Q, C); this.B.b && R.jette(this.B.b); this.B.b = null; const lache = R.suit({ ote: () => { C.lache(); if (R.Ma.niv) R.Ma.change(null); this.marque = null; for (const q of this.Q) { q.main = null; q.h = q.tgt = 0; } W.dirty = true; R.M.solCx = null; W.baisse['cx-murs'] = 0; } }); this.lache = lache;
    this.piece = {}; const g = (x, z) => R.M.C.ground(x, z), [X, Z] = ETABLI, y = this.ye = g(X + 1.8, Z) + .555, P = this.piece; P.t1 = R.chose('treteau').pose(X + .25, y - .555, Z - .55, PI / 2); P.t2 = R.chose('treteau').pose(X + 1.42, y - .555, Z - .1, PI / 2); P.bras = R.chose('potenceN').oriente(X, y, Z, COUCHE); P.rea = R.chose('rea'); P.axe = R.chose('axe');
    P.mat = R.chose('matE'); P.rouleau = R.chose('corde').pose(X + 2.6, g(X + 2.6, Z + .5), Z + .5); P.plat = R.chose('plvide').pose(X + 3.5, g(X + 3.5, Z - .3) + .06, Z - .3, .3);
    P.bois = [[0, 0], [.16, 0], [.32, 0], [.08, .13], [.24, .13]].map(([u, h]) => R.chose('etai').pose(X + 4.6 + u, g(X + 4.6, Z - 2) + .07 + h, Z - 1.4 + u * .2, PI / 2 + .04 * u)); P.claies = [0, 1, 2, 3].map(i => R.chose('claie').pose(X + 5.9, g(X + 5.9, Z - 2) + .05 + i * .07, Z - 1.5, PI / 2 + .1 * (i % 2))); this.etat(0); C.montre();
  }
  /** Tout est posé, et le dernier bois est ôté. */
  get complet() { return this.t.m >= this.M.length && this.t.f[2] >= this.N; }
  // ── Ce qui change d'un mur à l'autre (pan.js) ──────────────────────────────
  /** Le bout d'échafaudage où se dresse la potence, et à quelle distance de son milieu ; la hauteur de l'étage k. */
  get q0() { return this.Q[4]; }
  get u0() { return 0; }
  niv(k) { return plancher(k); }
  /** Les gestes d'un montage, et ce qu'on en dit la première fois. */
  geste_(X) { return SUITES[X.g]; }
  dits_(X) { const t = this.t, L = DITS[X.g === 'etage' ? 'etage' + min(X.k, 2) : X.g === 'cintre' ? X.genre : X.g]; if (!L || X.genre === 'baie' && t.baie) return null; if (X.genre === 'baie') t.baie = 1; return L; }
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
    this.debout(levee, haut); if (!k) { this.pl.dresse(this.etage); this.deplace(); }
  }
  /** Où se dresse la potence, à l'étage k : la travée du midi, là où l'on arrive avec les pierres. */
  place(k) { const q = this.q0, u = this.u0, y = this.niv(k), [x, , z] = en(q, u, 2.91, 0), [bx, , bz] = en(q, u, 1.05, 0); return { x, z, a: q.a, y: y + 2.45, g: this.R.M.C.ground(x, z), bx, bz, sol: y }; }
  /** La potence, au a-ième geste de sa construction. */
  debout(a, k) {
    const R = this.R, P = this.piece, L = this.place(max(1, k)), fini = a >= 15, [X, Z] = ETABLI, y = this.ye;
    for (const n of ['t1', 't2']) P[n].montre(!fini); for (const n of ['rouleau', 'plat']) P[n].montre(!fini && a < (n === 'plat' ? 13 : 11)); for (const o of [...P.bois, ...P.claies]) o.montre(this.etage < HAUT);
    for (const n of ['bras', 'rea', 'axe', 'mat']) P[n].montre(!fini); if (this.tenu !== 'rea') { if (a >= 7) { /* tout le bras est là-haut */ } else if (a >= 1) P.rea.oriente(X + 1.86, y, Z - .28, COUCHE); else P.rea.oriente(X + 2.35, y - .502, Z + .42, COUCHE); } if (a < 7) P.axe.oriente(X + 1.86, y + (a < 1 ? -99 : .30 * (1 - clamp((a - 1) / 3))), Z - .28, COUCHE); if (a < 1) P.axe.oriente(X + 1.05, y + .10, Z - .02, quat(0, 0, 0)); /* l'axe attend sur le bras */
    if (a < 4) P.mat.pose(X + 1.2, L.g + .13, Z + 1.9, PI / 2, PI / 2, 0); else { const w = -1.46 * (1 - clamp((a - 4) / 3)), h = 2.45, s = L.a; P.mat.pose(L.bx + cos(s) * -sin(w) * h, L.sol + cos(w) * h, L.bz - sin(s) * -sin(w) * h, s, 0, w); }
    if (a >= 7 && !fini && this.tenu !== 'bras') { const b = a >= 8 ? L : null; if (b) this.bras(b.bx, b.y, b.bz, quat(0, b.a, 0)); }
    if (a >= 8) { P.ch ||= R.chose('cheville'); const h = lerp(.24, -.06, clamp((a - 8) / 3)), c = en(this.Q[4], 0, 1.05 + .17, L.y - 1.12 + h); P.ch.montre(true).pose(...c, L.a); } else P.ch?.montre(false);
    if (!fini) { this.L = null; return; }
    this.plante(L);
  }
  /** La potence, toute montée, avec sa corde et son plateau. */
  plante(L) {
    const R = this.R; if (this.L && abs(this.L.y - L.y) < .01) return; this.L = L; this.pot ||= R.chose('potence'); this.mat ||= R.chose('matE'); this.cd ||= R.corde(.016, 12); this.plv ||= R.chose('plvide'); this.pot.pose(L.bx, L.y, L.bz, L.a); this.mat.pose(L.bx, L.y, L.bz, L.a); repos(R, this);
  }
  /** Le bras et sa poulie, tout montés, avec l'orientation q. */
  bras(x, y, z, q) { const P = this.piece; P.bras.oriente(x, y, z, q); v0.set(0, -.28, 1.86).applyQuaternion(q); P.rea.oriente(x + v0.x, y + v0.y, z + v0.z, q); P.axe.oriente(x + v0.x, y + v0.y, z + v0.z, q); return P.bras; }

  // ── Les pierres qu'on manie ────────────────────────────────────────────────
  /** Une pierre de rang s, telle qu'on la porte ; k : les coups de ciseau reçus. */
  pierre(s, k = 3) { return this.R.suit(new Pierre(this.R.M, this.C.porte(s), k)); }
  /** Celles qui sont quelque part : aux tas, sur la corde, dans des bras. */
  get prises_() { const L = new Set([...this.cordee.flatMap(c => c.L), ...this.port].map(o => o.s)); for (const j of [0, 1]) for (const o of this.st[j]) L.add(o.s); return L; }
  /** La prochaine à tailler : toujours la première qui manque, dans l'ordre du mur. En revenant dans une partie, les premières sont déjà là-haut (j = 0 : on saute celles-là). */
  suivante(j = 1, apres = 0) { const C = this.C, P = this.prises_, f = this.t.f; for (let p = C.n + (j || !this.levee || this.pret_ ? 0 : f[1] - f[2]); p < C.N; p++) if (!P.has(C.suite[p]) && apres-- < 1) return C.suite[p]; return -1; }
  pose() { super.pose(); this.pret_ = 1; if (this.peut(0)) this.brute(this.suivante(), 0); this.brute2(); }
  /** Où se range la i-ième pierre : par terre, à côté du tréteau ; ou là-haut, sur le plancher, près de la poulie. */
  coin(bas, i) {
    const S = bas ? 6 : 3, q = i % S, B = this.B; if (bas) { const x = B.x + 1.42 + (q % 2) * .92, z = B.z - .30 - floor(q / 2) * .66; return [x, this.R.M.C.ground(x, z), z, (q * 1.7 % 1 - .5) * .24, S]; }
    const [b, u] = [[4, -.70], [4, .68], [3, -.62]][q], w = this.Q[b], p = en(w, u, .90, this.pl.haut()); return [...p, w.a + (q * 1.7 % 1 - .5) * .14, S];
  }
  /** Le dessus de ce qui est déjà à cette place. */
  socle(L, i, n, y) { const o = L.find(o => o.rang === i - n); return o ? this.socle(L, i - n, n, y) + o.haute : y; }
  range(j, o = null) {
    if (j > 1) return null; const R = this.R, bas = j === 0 || !this.levee, L = this.st[j], pris = new Set(L.map(q => q.rang)); let i = 0, d = this.depuis?.shift(); while (pris.has(i)) i++;
    if (!o && j && this.levee && this.montees?.length) { o = this.montees.shift(); if (o.mort) o = this.pierre(o.s); else d = [o.x, o.y, o.z, o.a]; } if (!o && this.finie) { o = this.finie; this.finie = null; if (this.prises_.has(o.s)) { R.jette(o); o = null; } } o ||= this.pierre(this.suivante(j));
    const [x, y0, z, a, n] = this.coin(bas, i), y = this.socle(L, i, n, y0) + o.bas; o.montre(true); o.pose(x, y, z, a); o.rang = i; L.push(o); this.sale = 1;
    if (d) R.anime(.42, k => { if (!o.mort && !o.tenu && o.rang === i && L.includes(o)) o.pose(lerp(d[0], x, k), lerp(d[1], y, k) + .24 * sin(k * PI), lerp(d[2], z, k), lerp(d[3] ?? a, a, k)); }).then(() => { if (!o.mort) R.J.son('pose', [x, y, z]); }).catch(() => { }); return o;
  }
  /** On a pris une pierre au tas : celle qui était dessus descend d'un rang. */
  tasse(j) { const L = this.st[j], bas = !this.levee; for (const o of L.slice().sort((a, b) => a.rang - b.rang)) { const [x, y0, z, a, n] = this.coin(j === 0 || bas, o.rang); if (o.rang >= n && !L.some(q => q.rang === o.rang - n)) { o.rang -= n; const y = this.socle(L, o.rang, n, y0) + o.bas, y1 = o.y; this.R.anime(.16, k => { if (!o.mort && L.includes(o)) o.pose(x, lerp(y1, y, k * k), z, a); }).catch(() => { }); } } }
  /** À la corde, on prend d'abord celles dont le mur a besoin d'abord. */
  sors(j) { const L = this.st[j], P = this.C.suite; if (!L?.length) return null; let b = 0; L.forEach((o, i) => { if (P.indexOf(o.s) < P.indexOf(L[b].s)) b = i; }); const o = L.splice(b, 1)[0]; this.tasse(j); return o; }
  /** Ce que porte le plateau : les pierres que le joueur a prises (moi), ou celles de qui tire pour lui. */
  charges(moi) { return this.cordee.findLast(c => c.moi === moi)?.L || []; }
  engage(j, par, x, z, moi = 1) { const g = super.engage(j, par, x, z, moi); if (g && j === 1) this.cordee.push({ moi, L: g.L }); return g; }
  rend(j) { const e = this.enj; if (j === 1 && e?.j === 1) { this.enj = null; this.d[1] -= e.q; this.cordee = this.cordee.filter(c => c.L !== e.L); for (const o of e.L) this.range(0, o.mort ? this.pierre(o.s) : o); return; } super.rend(j); }
  /** La pierre du tas qu'on peut poser maintenant : celles qui la portent sont en place. loin : à l'écart de celles que d'autres posent. */
  bonne(loin = false) { if (!this.C || this.d[2] >= this.borne) return null; const P = this.C.suite, L = this.st[1].filter(o => o.s < this.borne && this.C.tient(o.s)).sort((a, b) => P.indexOf(a.s) - P.indexOf(b.s)); if (!loin) return L[0] || null; const U = this.C.U, P2 = [...this.port].map(o => U[o.s].c); return L.find(o => { const c = U[o.s].c; return P2.every(q => hypot(c[0] - q[0], c[2] - q[2]) > 1.9); }) || (this.port.size > 1 ? null : L[0]) || null; }
  /** Quelqu'un l'a dans les bras. */
  saisie(o) { this.st[1].splice(this.st[1].indexOf(o), 1); this.port.add(o); this.d[2]++; this.tasse(1); this.sale = 1; }
  posee(o, moi) { this.port.delete(o); this.C.pose(o.s); if (this.pl.relief) this.pl.releve(this.C.n); this.C.montre(); this.passe(2, moi, 1); }

  // ── La chaîne ──────────────────────────────────────────────────────────────
  dispo(j) { return j === 1 ? min(this.t.f[0], this.plein) - this.d[1] : j ? this.t.f[1] - this.d[2] : this.N - this.d[0]; }
  peut(j) {
    const d = this.d; if (!this.C || this.fini) return false; if (j === 0) return this.levee ? d[0] < this.N && d[0] - d[1] < TAS : d[0] < (this.M[0]?.r ?? this.N) && d[0] - d[2] < TAS;
    return this.dispo(j) > 0 && (j === 1 ? this.levee && !!this.L && d[1] - d[2] < LAHAUT : d[2] < this.borne);
  }
  passe(j, moi, q) {
    if (j === 0 && !moi) { const B = this.B2; this.depuis = [[B.x, B.y + .2, B.z, B.a]]; setTimeout(() => this.R.travail === this && !this.fini && this.brute2(), 0); }
    if (j === 0 && !this.levee) { /* au ras du sol : du tas, elle ira droit au mur */ if (moi) this.enj = null; for (let i = 0; i < q; i++) this.range(1); this.depuis = null; this.t.f[1] += q; this.d[1] += q; this.acheve(0, moi, q); if (moi) this.paye(0, q); return; }
    if (j === 1) { const c = this.cordee.find(c => c.moi === moi); this.cordee = this.cordee.filter(x => x !== c); this.montees = c?.L.slice(); } super.passe(j, moi, q);
  }
  acheve(j, moi, q) { super.acheve(j, moi, q); this.fini = this.complet; if (this.decide && this.mt !== this.mtVu && !this.main) this.decide(async () => { }); /* vos gens ont posé la dernière pierre qu'on pouvait : au bois, maintenant */ }
  monte() { super.monte(); this.C?.montre(); }

  // ── Ce qu'on peut faire ────────────────────────────────────────────────────
  async choisit() { const X = this.mt, t = this.t; if (X && !this.main && t.md !== t.m) { t.md = t.m; const L = this.dits_(X); if (L) { await this.R.dits(...L.filter(d => this.R.P[d[0]])); this.R.garde(); } } this.mtVu = this.mt; return super.choisit(); }
  actions(met) {
    const E = this.E, X = this.mt, M = this.marque; if (this.main) { met({ ou: () => M.c, nom: 'Poser la pierre', ic: 'pose', r: M.r }, 2, () => this.maconne()); return; }
    let la = [0, -99, 0]; const prends = () => { const o = this.bonne(); return la = o ? [o.x, o.y, o.z] : la; /* quelqu'un vient de la prendre : le doigt ne file pas ailleurs */ };
    if (X && (!this.haut || X.g !== 'decintre')) { const S = this.geste_(X); met({ ou: () => this.haut ? en(this.q0, .1, .45, this.pl.haut() + 1.2) : S.ou(this, X), nom: S.nom(X), ic: S.ic || 'frappe', r: this.haut ? 1.6 : 2.6 }, 9, () => this.bati(X, S)); }
    if (this.haut) { const [x, z] = this.pl.arrivee; met({ ou: prends, nom: 'Prendre une pierre', ic: 'main', r: 1.3, si: () => !!this.bonne() }, 2, () => this.prendre()); met({ ou: () => [x - .35, this.pl.haut() + .7, z + .25], nom: 'Descendre', ic: 'marche', r: 1.1 }, 11, () => this.echelle(false)); return; }
    met({ ou: () => E[0].ou(this), nom: 'Tailler', ic: 'frappe', r: 1.9, si: () => this.peut(0) }, 0, () => this.geste(0));
    if (this.levee) met({ ou: () => E[1].ou(this), nom: 'Tirer la corde', ic: 'corde', r: 2.6, si: () => this.peut(1) }, 1, () => this.geste(1));
    if (this.etage) met({ ou: () => { const [x, z] = this.pl.bas(); return [x, GND + 1.3, z]; }, nom: 'Monter à l’échelle', ic: 'marche', r: 1.5 }, 11, () => this.echelle(true)); else met({ ou: prends, nom: 'Prendre une pierre', ic: 'main', r: 1.3, si: () => !!this.bonne() }, 2, () => this.prendre());
  }
  annexes(met) { if (!this.haut) super.annexes(met); }
  /** Là-haut aussi, on apprend que la bourse suffit pour engager quelqu'un : on le dit un moment, puis on laisse travailler. */
  annonce_() {
    const r = super.annonce_(); if (r || !this.haut || this.main || this.frais) return r; const o = this.offre, q = o?.j === -1 && this.acts.find(x => x.nom === 'Descendre'); if (!q) return null; const D = this.ditHaut ||= {}, t = this.R.J.t; D[o.cle] ??= t; if (t - D[o.cle] > 14) return null;
    this.dite = o.cle; return [q, 'Vos deniers suffisent pour engager quelqu’un : redescendez.'];
  }
  /** Assez de pierres taillées pour l'instant : on lâche le ciseau, et l'on va les poser, ou les monter. */
  annonce() { const pris = j => this.eq.some(q => q.a.j === j); return super.annonce() || (this.levee ? !pris(1) && this.peut(1) && this.dispo(1) >= FOURNEE : !pris(2) && this.pretes >= this.assez); }
  /** Celles qu'on peut aller poser, et combien on en attend avant d'y aller : la première toute seule, puis trois ; là-haut, de quoi remplir le plancher. */
  get pretes() { return this.st[1].filter(o => o.s < this.borne).length; }
  get assez() { return min(this.etage ? LAHAUT : this.t.f[2] < 1 ? 1 : FOURNEE, this.borne - this.d[2]); }
  /** Le bois d'abord, quand la pierre l'attend ; sinon la pierre qu'on a dans les bras ; sinon quelques pierres à tailler, à lever, puis à poser. */
  conseil1() {
    const A = this.acts, de = j => A.find(x => x.j === j && (!x.si || x.si())), pris = j => this.eq.some(q => q.a.j === j), X = this.mt; if (this.main) return [de(2), 'Portez-la jusqu’à sa place, et posez-la.'];
    if (X && de(9)) return [de(9), this.geste_(X).but(X)]; if (this.haut) { if (de(2) && !X) return [de(2), 'Prenez une pierre.']; return !X && pris(1) && (this.dispo(1) > 0 || pris(0)) && this.d[2] < this.plein ? [null, 'Attendez : d’autres pierres montent.'] : [de(11), X ? 'Descendez.' : 'Il n’y a plus de pierre ici. Redescendez.']; }
    const E = this.E, pret = this.pretes, tas = this.dispo(1), ok = j => de(j) && this.peut(j); if (!pret) this.plein_ = 0;
    if (pret >= this.assez) this.plein_ = 1; const poser = pret && (this.etage ? de(11) : de(2)) && [this.etage ? de(11) : de(2), this.etage ? 'Montez à l’échelle pour poser les pierres.' : 'Prenez une pierre au tas.'];
    if (poser && (this.plein_ || this.eq.some(q => q.a.j < 2) && !ok(0) && !ok(1))) return poser; const lever = ok(1) && [de(1), E[1].but], tailler = ok(0) && [de(0), E[0].but];
    if (lever && !pris(1) && (tas >= FOURNEE || !tailler || pris(0))) return lever; if (tailler && !pris(0)) return tailler; return poser || lever || tailler || null;
  }

  // ── Monter, descendre ──────────────────────────────────────────────────────
  /** Les murs sont montés : on passe sur leur tête, puis sur la voûte. */
  get large() { return this.etage === HAUT && !!this.C.U[min(this.t.f[2], this.N - 1)].fam && !this.mt; }
  /** Le plancher sous nos pieds est celui de l'étage où en est le chantier. */
  deplace() { const m = this.R.Ma, n = m.niv, l = this.large; if (!this.haut || n && n.etage === this.etage && !!n.large === l) return; if (l) this.pl.releve(this.C.n); m.change(this.pl.niveau(l)); if (!m.fixe) { const p = m.abord(m.x, m.z) || this.pl.arrivee; m.x = p[0]; m.z = p[1]; m.y = m.hauteur(...p); } }
  async echelle(haut) {
    const R = this.R, m = R.Ma, P = this.pl; R.but(null); R.J.son('pasBois'); await R.cligne(() => { this.haut = haut; if (haut) { this.deplace(); m.pose(...P.arrivee, [44.4, 4.6], m.niv); } else { m.change(null); const [x, z] = P.bas(); m.pose(x + P.dir[0] * .8, z + P.dir[1] * .8, [this.B.x, this.B.z]); } R.J.son('pasBois'); }); this.vu = null;
  }

  // ── Tailler ────────────────────────────────────────────────────────────────
  /** Celle que taille l'ouvrier, sur l'autre tréteau. */
  brute2() { const B = this.B2, s = this.eq.some(q => q.a.j === 0) ? this.suivante(1, 1) : -1; if (B.b) this.R.jette(B.b); B.b = null; if (s < 0) return; const o = B.b = this.pierre(s, 0); o.pose(B.x, B.y + .005 + o.bas, B.z, B.a); }
  /** La pierre qui attend sur le tréteau, après k coups de ciseau. entre : elle arrive, d'à côté. */
  brute(s, k, entre = false) {
    const R = this.R, B = this.B; if (B.b) R.jette(B.b); const o = B.b = this.pierre(s, k), y = B.y + .005 + o.bas, a = B.s ?? B.a, c = cos(B.a), n = sin(B.a); B.k = k; o.pose(B.x, y, B.z, a); if (entre) R.anime(.24, v => { if (B.b !== o || o.mort) return; const e = 1 - v; o.pose(B.x - c * .9 * e, y - .42 * e + .30 * sin(v * PI), B.z + n * .9 * e, a + .5 * e); }).catch(() => { }); return o;
  }

  // ── Prendre, porter, poser ─────────────────────────────────────────────────
  async prendre() { const o = this.bonne(); if (!o) return; const R = this.R; R.but(null); this.occ = true; try { this.saisie(o); await souleve(R, o); this.main = { j: 2, o, q: 1 }; this.marque = await this.vise(o.s); this.t.m0 ??= 0; } finally { this.occ = false; this.vu = null; } }
  /** Marque la place de la pierre s, et cherche d'où on la pose : le sol libre le plus commode, à un bon pas d'elle. */
  async vise(s) {
    const R = this.R, m = R.Ma, C = this.C, u = C.U[s], c = u.c, Q = C.poste(u).p, large = !!m.niv?.large, cherche = () => {
      let b = null, bs = 1e9; for (const l of [.9, 1.1, 1.3, 1.5, 1.75, 2, 2.3, 2.7, 3.1]) for (let i = 0; i < 24; i++) { const a = i / 24 * 2 * PI, x = c[0] + sin(a) * l, z = c[2] + cos(a) * l, y = m.hauteur(x, z); if (!m.libre(x, z, y)) continue; const w = abs(l - 1.15) * 1.4 + (large ? abs(y - c[1]) * .25 : hypot(x - Q[0], z - Q[2]) * .5) + hypot(x - m.x, z - m.z) * .02; if (w < bs) { bs = w; b = [x, z, l]; } } return b; };
    if (large) this.pl.passe(0); let b = cherche(); if (large && (!b || b[2] > 1.6)) { const z = c[2] < -.05 ? -1 : 1; this.pl.passe(z, max(.95, min(1.7, (z > 0 ? u.hi[2] : -u.lo[2]) + .05))); b = cherche() || b; }
    const o = R.suit(new Marque(R.M, C, s)); o.c = c; o.ou = b; o.r = clamp((b?.[2] ?? 1.6) - .30, .85, 2.2); return o;
  }
  /** D'où l'on regarde la pierre u entrer dans le mur : de là où l'on est, en se penchant ; si quelque chose la cache, d'un peu plus haut, ou d'un pas de côté. */
  /** Du côté du vide, vers la clef : de là on voit descendre la pierre, que la tête du mur cacherait. */
  vide(c, l) { const k = this.C.F.find(f => f.genre === 'voute')?.c || [43.49, 0, 0], x = k[0] - c[0], z = k[2] - c[2], d = hypot(x, z); return d < .5 ? [0, 0] : [x / d * l, z / d * l]; }
  async penche(s, bas) {
    const R = this.R, C = this.C, u = C.U[s], c = u.c, m = R.Ma, y0 = m.hauteur(m.x, m.z), d = hypot(m.x - c[0], m.z - c[2]) || .01, l = d > 1.35 ? max(1.30, d - .55) : max(d, .88), ux = (m.x - c[0]) / d, uz = (m.z - c[2]) / d, h = clamp(u.hi[1] + .66, y0 + .98, y0 + 1.80), p = (a, l, h) => { const q = cos(a), n = sin(a); return [c[0] + (ux * q + uz * n) * l, h, c[2] + (uz * q - ux * n) * l]; };
    if (bas) { /* à genoux au bord, penché au-dessus du vide : on suit la pierre au bout de sa corde */
      let b = null, bs = 1e9; for (const [e, l, h, w] of [[.42, 0, .80, 0], [.70, 0, .80, .1], [.95, 0, .9, .3], [.42, .3, 1.1, .4], [0, .34, .8, .5], [.42, -.3, 1.1, .6], [0, .6, 1.2, .9]]) { if (w >= bs) break; const [x, z] = this.vide(c, e), q = [c[0] + x + ux * l, y0 + h, c[2] + z + uz * l], n = C.gene(q, u, 3) + w; if (n < bs) { bs = n; b = q; } await R.attend(.001); } return b;
    }
    let b = null, bs = 1e9; for (const [a, k, v, w] of [[0, 0, 0, 0], [0, 0, .35, .3], [.4, 0, .1, .4], [-.4, 0, .1, .4], [0, -.25, .6, .7], [0, 0, .85, .9], [.7, 0, .4, .9], [-.7, 0, .4, .9]]) { if (w >= bs) break; const q = p(a, max(.85, l + k), h + v), n = C.gene(q, u, 3) + w; if (n < bs) { bs = n; b = q; } await R.attend(.001); } return b;
  }
  /** Là où l'on se retrouve, debout : où l'on était ; ou, si la pierre vient d'y prendre place, tout près, là d'où l'on peut encore redescendre. */
  debout_(x, z) { const m = this.R.Ma, ok = (x, z) => m.libre(x, z, m.hauteur(x, z)); if (ok(x, z)) return [x, z]; const A = m.niv ? this.pl.arrivee : [this.B.x, this.B.z + 1.4]; for (let r = .2; r < 3; r += .2) for (let i = 0; i < 16; i++) { const X = x + sin(i * PI / 8) * r, Z = z + cos(i * PI / 8) * r; if (ok(X, Z) && m.chemin(X, Z, ...A)) return [X, Z]; } return A; }
  /** On pose : la pierre à ses pieds, le mortier, la pierre à sa place, un coup de maillet. Trop bas pour les bras, on la descend à la corde. On ne bouge que le buste. */
  async maconne() {
    const R = this.R, M = R.M, m = R.Ma, C = this.C, { o } = this.main, F = o.F, u = C.U[F.s], K = this.marque, E = M.P.camera.position, tr = R.chose('truelle').montre(false), mt = R.chose('maillet').montre(false), li = litM(R, [.25, .16], .035); li.haut(0); R.but(null); this.occ = true; const x0 = m.x, z0 = m.z, leve = () => m.poste([x0, y0 + OEIL, z0], u.c.slice(), .26);
    const y0 = m.hauteur(m.x, m.z), bas = y0 - u.c[1] > .95, p = await this.penche(F.s, bas), a = atan2(p[0] - u.c[0], p[2] - u.c[2]), ca = cos(a), sa = sin(a), W = (x, y, z) => [u.c[0] + ca * x + sa * z, y, u.c[2] - sa * x + ca * z], w = [0, 1, 2].map(i => (u.hi[i] - u.lo[i]) / 2), wx = abs(ca) * w[0] + abs(sa) * w[2], wz = abs(sa) * w[0] + abs(ca) * w[2], d = hypot(E.x - p[0], E.y - p[1], E.z - p[2]);
    const pres = v => { const e = [v[0] - E.x, v[1] - E.y + .35, v[2] - E.z], l = hypot(...e), k = min(1, .95 / l); return [E.x + e[0] * k, E.y - .35 + e[1] * k, E.z + e[2] * k]; }, tient = () => { const g = prises(o); for (const c of ['d', 'g']) if (g[c]) g[c].g = pres(g[c].g); return g; };
    const pv = bas ? this.vide(u.c, .30) : null, H = enBras(m, o), un = 1 / F.e; let ph = 0, k = 0, v = 0, s = 1, e = .42, A = H, dit = 0; const une = (n, f) => { if (dit < n) { dit = n; f(); } }, tour = H.q.clone();
    R.lache(); m.poste(p, u.c.slice(), clamp(d * .5, .16, .42)); let cd = null, corde = null; if (bas) { cd = R.corde(.016, 10); corde = () => { const q = [o.x, o.y + o.demi[1] * lerp(1, F.e, k) + .02, o.z], f = [E.x - sa * .42, E.y - .52, E.z - ca * .42]; cd.tend(f, q, 0); return { d: { g: f, ax: [0, 1, 0], dn: [-ca, 0, sa] }, g: { g: [f[0], f[1] - .20, f[2]], ax: [0, 1, 0], dn: [ca, 0, -sa] } }; }; }
    const P0 = [p[0] - sa * .50, y0 + o.pied + .02, p[2] - ca * .50], R0 = u.lo[1] > y0 + .5 ? [p[0] - sa * .46, min(u.lo[1] - .1, p[1] - .62), p[2] - ca * .46] : P0; /* elle repose à ses pieds, ou contre le mur, à hauteur du genou */
    R.mainsScene = mains(() => {
      if (ph === 0) { mene(o, A.p, A.q, 1, R0, tour, 1, k); return tient(); }
      if (ph === 1) { const q = W(s * min(wx, .30) * .8, u.lo[1] + .055 + .13 * (1 - v), min(wz, .25) * .5 + .08 + .05 * (1 - v)); tr.pose(...q, a - s * .5, -.22 * (1 - v), -s * .18); return prises(tr, TR); }
      if (ph === 2) { mene(o, R0, tour, 1, F.p, F.q, F.e, k, .16); return tient(); }
      if (ph === 3) return { d: brandit(mt, { a }, W(0, u.hi[1], 0), e) };
      if (ph === 4) { const q = k < .3 ? k / .3 : 1, h = [F.p[0] + pv[0], y0 + .10, F.p[2] + pv[1]]; if (k < .3) mene(o, A.p, A.q, 1, h, tour, 1, q); else mene(o, h, tour, 1, F.p, F.q, F.e, (k - .3) / .7); return corde(); } return {};
    });
    try {
      if (bas) { ph = 4; m.auBord = true; R.J.son('tendue'); await R.anime(1.15, g => { k = g; if (g > .95) une(1, () => R.J.son('pose')); if (g > .75) K.montre(false); }); }
      else {
        li.pose(...W(0, u.lo[1], 0), a); li.d[0] = min(.42, wx * .9); li.d[2] = min(.20, wz * .8); const lit = u.fam !== TOIT || u.lo[1] < 9;
        await R.anime(.18, g => { k = g; }); R.J.son('pose'); ph = 1; tr.montre(true);
        await R.anime(.34, g => { v = fil(g, [[0, 0], [.25, 1], [.80, 1], [1, 0]]); s = fil(g, [[0, 1], [.18, 1], [.85, -1], [1, -1]]); const h = clamp((g - .15) / .65); if (lit) li.haut(h ? .35 + .65 * h : 0, .55 + .45 * h); if (g > .15) une(1, () => R.J.son('truelle')); }, false);
        tr.montre(false); k = 0; ph = 2; await R.anime(.46, g => { k = g; if (g > .6) K.montre(false); }); R.J.son('pose'); const q = W(0, u.lo[1] + .02, wz); M.fx.puff(...q, .26, [.80, .76, .66], [0, .1, 0], .6); R.eclats('mortier', ...q, { n: 4, v: [sa * .5, .3, ca * .5], e: .4, t: .012, sol: q[1] - .02, dure: 1.5 });
      }
      R.jette(K); this.marque = null; this.main = null; this.posee(o, 1); R.jette(o);
      if (!bas) { ph = 3; mt.montre(true); li.haut(.3, 1.02); await R.anime(.28, g => { e = elan(g, .55); if (g > .5) une(4, () => { R.J.son('maillet'); M.shake = .03; li.haut(0); leve(); }); }, false); } else leve(); await R.attend(.12);
    } finally { R.mainsScene = null; m.auBord = false; for (const x of [tr, mt, li, cd]) if (x) R.jette(x); this.deplace(); m.defige(...this.debout_(x0, z0)); this.occ = false; this.vu = null; }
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
      t.m++; t.mi = 0; this.etat(0); this.d = this.t.f.map((v, j) => max(v, this.d[j])); R.paie(X.paie); R.J.son('fini'); this.fini = this.complet; await R.attend(.35);
    } finally { R.geste = null; R.mainsScene = null; this.tenu = null; for (const f of Q.fin) f(); this.etat(0); if (Q.haut) await R.cligne(() => { m.defige(Q.x0, Q.z0); m.a = Q.a0; }); else m.defige(); this.occ = false; this.vu = null; }
  }
  /** Se place : p, l'œil ; v, ce qu'on regarde. De loin, d'un battement de paupières. */
  async campe(p, v, { haut = this.quoi.haut, d = null } = {}) { const R = this.R, m = R.Ma, E = R.M.P.camera.position, l = hypot(E.x - p[0], E.y - p[1], E.z - p[2]); if (haut !== this.quoi.haut || l > 4.2) { await R.cligne(() => { if (this.quoi.haut && !haut) { m.defige(); } this.quoi.haut = haut; m.poste(p, v, .01); m.fixe.vu = 0; m.fixe.main = 0; }); return; } const s = d ?? clamp(l * .16, .06, .5); m.poste(p, v, s); if (s > .12) await R.attend(s * .7); }

  // ── Les aides ──────────────────────────────────────────────────────────────
  vie(q) { return q.a.j === 2 ? this.macon(q) : super.vie(q); }
  /** Il va à sa place : à pied par terre, par le tour du plancher là-haut, et par l'échelle de l'un à l'autre. porte : il a une pierre dans les bras. */
  async va(A, x, z, a, y, porte = 0) {
    const R = this.R, vite = porte ? 1 : 1; if (y == null) { if (A.sol != null) { A.p.ft = 0; await R.attend(.5); A.sol = null; const [X, Z] = this.pl.bas(); A.p.x = X + this.pl.dir[0]; A.p.z = Z + this.pl.dir[1]; A.p.y = R.M.C.ground(A.p.x, A.p.z); A.p.ft = 1; } if (hypot(A.x - x, A.z - z) < .25) { if (a != null) A.tourne(a); return; } const v = A.va(x, z, { a, vite, porte }); if (porte) hold(A.p, 0); await v; return; }
    if (A.sol == null || abs(A.sol - y) > .1) { const [X, Z] = this.pl.arrivee; A.p.ft = 0; await R.attend(.5); A.route = null; A.sol = y; A.p.x = X; A.p.y = y; A.p.z = Z; A.p.ft = 1; }
    if (hypot(A.x - x, A.z - z) < .25) { A.a1 = a; return; } await new Promise(ok => { A.route = { L: this.pl.chemin(A.x, A.z, x, z), i: 0, a, vite, ok, porte }; });
  }
  /** Où se tient quelqu'un pour poser la pierre u, ou pour prendre celle qui est en p : au plus près, sur le plancher ou par terre. */
  cote(c, haut) {
    const m = this.R.Ma; let b = null, bs = 1e9; for (const l of [.8, 1, 1.25, 1.5, 1.8, 2.2, 2.7]) { for (let i = 0; i < 20; i++) { const a = i / 20 * 2 * PI, x = c[0] + sin(a) * l, z = c[2] + cos(a) * l; if (haut ? !this.pl.tour(x, z) : hypot(x - 43.49, z) < 3.9 && x > 41.6 || !m.auSol(() => m.libre(x, z, GND))) continue; const w = l + hypot(x - 43.49, z) * -.02; if (w < bs) { bs = w; b = [x, z]; } } if (b) break; } return b || [c[0], c[2] + 2];
  }
  /** Un maçon engagé : il prend une pierre au tas, la porte à sa place, à l'écart de la vôtre, et la pose. */
  async macon({ a, A }) {
    const R = this.R, C = this.C, h = this.E[2].aide, fin = () => this.fini || R.travail !== this || R.P[a.id] !== A, vers = (x, z, c) => atan2(c[0] - x, c[2] - z);
    try {
      while (!fin()) {
        const o = this.peut(2) ? this.bonne(true) : null; if (!o) { A.fait('repos'); await R.attend(.3); continue; }
        const k = this.etage, y = k ? this.pl.haut() : null, P = [o.x, o.y, o.z], [x0, z0] = this.cote(P, k); this.saisie(o); await this.va(A, x0, z0, vers(x0, z0, P), y); if (fin()) return;
        let e = 0; const T = [o.x, o.y, o.z, o.a], suit = R.chaque(dt => { if (o.mort) return; e = min(1, e + dt / .3); const s = sin(A.p.a), c = cos(A.p.a), v = .34 + o.demi[2]; o.pose(lerp(T[0], A.x + s * v, e), lerp(T[1], A.y + .98 * A.p.s, e), lerp(T[2], A.z + c * v, e), lerp(T[3], A.p.a, e)); }); R.J.son('prend', P); await R.attend(.3);
        const u = C.U[o.s], [x, z] = this.cote(u.c, k); await this.va(A, x, z, vers(x, z, u.c), y, 'BEAM'); suit(); if (fin()) return; A.fait('pose', 'TROWEL'); await R.attend(h.s * RYTHME / this.lot * .55);
        const p = [o.x, o.y, o.z], q = o.cap; await R.anime(.34, v => { if (!o.mort) mene(o, p, q, 1, o.F.p, o.F.q, o.F.e, v, .12); }); if (fin()) return; R.jette(o); this.posee(o, 0); await R.attend(.18);
      }
    } catch (x) { if (!x?.fin) throw x; }
  }
}
/** Tailler, au tréteau : une pierre brute, de travers ; trois coups de ciseau, et elle est droite. Elle va alors par terre, à côté, et une autre prend sa place. */
export async function* tailler(R, T, j) {
  const M = R.M, m = R.Ma, B = T.B, D = .40, q = await campe(R, B.x, B.y + .17, B.z, .98, { a: B.a, cotes: 1, h: 1.60 }), c = cos(q.a), s = sin(q.a), ab = B.a + (cos(q.a - B.a) > 0 ? 0 : PI), cb = cos(ab), sb = sin(ab), HT = .30, ci = R.chose('ciseau'), mt = R.chose('maillet'); let u = .42, r = 0, X = [.62, -.05, -.66], x = X[B.k || 0], o = B.b; B.s = ab; if (o) o.pose(B.x, o.y, B.z, ab);
  const pied = () => { const [a, b, d] = o.demi; return [B.x + cb * x * a + sb * d * .92, B.y + b * 2 + .015 - r * .022, B.z - sb * x * a + cb * d * .92]; };
  R.mainsScene = mains(() => { if (!o || o.mort) return {}; const p = pied(); ci.pose(p[0], p[1], p[2], q.a, .42, -.52); const e = ci.m.matrixWorld.elements, h = [p[0] + e[4] * HT, p[1] + e[5] * HT, p[2] + e[6] * HT]; return { d: brandit(mt, q, h, u), g: { g: [p[0] + e[4] * .17, p[1] + e[5] * .17, p[2] + e[6] * .17], ax: [e[4], e[5], e[6]], dn: [c * .8, -.1, -s * .8] } }; });
  try {
    for (; ;) {
      if (!T.engage(j)) return; const n = T.suivante(); if (!o || o.mort || o.s !== n) o = T.brute(n, B.k || 0);
      while (B.k < 3) {
        const k = B.k, x0 = x, x1 = X[k]; let dit = 0;
        await R.anime(D, v => {
          x = lerp(x0, x1, clamp(v * 3)); u = elan(v); r = v < .5 ? 0 : max(0, 1 - (v - .5) * 5);
          if (v >= .5 && !dit) { dit = 1; const p = pied(), w = [s * .9 + (Math.random() - .5) * .5, .9, c * .9 + (Math.random() - .5) * .5]; R.J.son('ciseau'); M.shake = .035; R.eclats('pierre', p[0], p[1] + .01, p[2], { n: 9, v: w, e: .9, t: .016, sol: q.g }); M.fx.puff(p[0], p[1] + .03, p[2], .26, [.80, .75, .64], [w[0] * .3, .4, w[2] * .3], .7); o = T.brute(T.suivante(), k + 1); }
        }, false);
        if (k < 2) yield 0;
      }
      // droite : on la voit un instant, puis elle va par terre, à côté
      R.J.son('fini'); await R.attend(.16); T.finie = o; T.depuis = [[o.x, o.y, o.z, o.a]]; B.b = null; B.k = 0; x = X[0]; yield 1; const v = T.peut(0) ? T.suivante() : -1; if (v < 0) { o = null; return; } o = T.brute(v, 0, true); await R.attend(.14);
    }
  } finally { R.mainsScene = null; R.jette(mt); R.jette(ci); m.defige(); if (!B.b && T.B === B && !T.fini && T.peut(0)) T.brute(T.suivante(), 0, true); }
}

// ── Les montages ─────────────────────────────────────────────────────────────
const MARTEAU = .40;
/** Un coup de maillet vertical sur le point P(k) ; fn(k) : ce qu'il enfonce. */
export async function frappe(T, P, fn, son = 'bois') { const R = T.R, Q = T.quoi, mt = Q.mt ||= (Q.fin.push(() => R.jette(Q.mt)), R.chose('maillet')), q = { a: Q.a }; let e = .42, k = 0, dit = 0; mt.montre(true); R.mainsScene = Q.mains = Q.mains && Q.genre === 'mt' ? Q.mains : mains(() => Q.tape?.()); Q.genre = 'mt'; Q.tape = () => ({ d: brandit(mt, q, P(k), e) }); await R.anime(MARTEAU, v => { e = elan(v); if (v >= .5 && !dit) { dit = 1; R.J.son(son); R.M.shake = .045; } if (v >= .46) { k = clamp((v - .46) * 9); fn(k); } }, false); }
/** Un geste où l'on tient une chose à deux mains : tiens(k) la place et rend les prises. */
export async function porte(T, s, tiens, fn, doux = false) { const R = T.R, Q = T.quoi; Q.mt?.montre(false); let k = 0; Q.genre = 'porte'; R.mainsScene = mains(() => tiens(k)); await R.anime(s, v => { k = v; fn?.(v); }, doux); R.mainsScene = null; }
/** On dresse des perches, ou l'on pose des claies (pose), en regardant v depuis p ; bas : le plancher où l'on se tient. */
export async function echafaude(T, pose, p, v, bas) {
  const R = T.R, o = R.chose(pose ? 'claie' : 'etai'), a = atan2(p[0] - v[0], p[2] - v[2]), c = cos(a), s = sin(a); let dit = 0; T.quoi.fin.push(() => { if (!o.mort) R.jette(o); });
  await porte(T, .50, k0 => {
    if (!pose) { const u = fil(k0, [[0, 0], [.62, 1], [1, 1]]), w = fil(k0, [[.55, 0], [1, 1]]), d = lerp(.62, 1.5, w), x = p[0] - s * d, z = p[2] - c * d, y = bas + lerp(.95, 1.22, u); o.oriente(x, y, z, quat(0, a, lerp(.12, PI / 2, u))); return k0 > .82 ? {} : prises(o, { d: { g: [.22, 0, 0], ax: [1, 0, 0], dn: [0, 0, -1] }, g: { g: [-.24, 0, 0], ax: [1, 0, 0], dn: [0, 0, -1] } }); }
    const u = fil(k0, [[0, 0], [1, 1]]), d = lerp(.60, 1.6, u); o.oriente(p[0] - s * d, bas + lerp(1.02, 1.86, u), p[2] - c * d, quat(lerp(.35, 0, u), a, 0)); return k0 > .72 ? {} : prises(o, { d: { g: [.40, 0, .36], ax: [1, 0, 0], dn: [0, .3, -1], ouv: 1 }, g: { g: [-.40, 0, .36], ax: [1, 0, 0], dn: [0, .3, -1], ouv: 1 } });
  }, k0 => { T.etat(clamp((k0 - .45) / .55) * .999); if (k0 > .55 && !dit) { dit = 1; R.J.son(pose ? 'bois' : 'mat'); R.M.shake = .03; } }); R.jette(o);
}
/** On lève un bout de cintre vers v, depuis p. t : sa longueur. */
export async function cintrer(T, p, v, t) {
  const R = T.R, o = R.chose('solive'), w = atan2(p[0] - v[0], p[2] - v[2]), c = cos(w), sn = sin(w); let dit = 0; T.quoi.fin.push(() => { if (!o.mort) R.jette(o); });
  await porte(T, .52, k => { const u = fil(k, [[0, 0], [1, 1]]), d = lerp(.66, 1.35, u); o.oriente(p[0] - sn * d, lerp(p[1] - .62, v[1], u), p[2] - c * d, quat(0, w + .25 * (1 - u), .30 * u), v0.set(t, .8, .8).clone()); return k > .8 ? {} : prises(o, { d: { g: [.36, -.02, .05], ax: [1, 0, 0], dn: [0, .3, -1], ouv: 1 }, g: { g: [-.36, -.02, .05], ax: [1, 0, 0], dn: [0, .3, -1], ouv: 1 } }); }, k => { T.etat(clamp((k - .4) / .6) * .999); if (k > .6 && !dit) { dit = 1; R.J.son('bois'); } }); R.jette(o);
}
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
      return { but: SUITES.etage.but(X), nom: pose ? 'Poser les claies' : 'Dresser les perches', va: () => T.campe(p, v, { haut: k > 1 }), fait: () => echafaude(T, pose, p, v, bas) };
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
      return { but: SUITES.cintre.but(X), nom: 'Poser le cintre', va, fait: () => cintrer(T, p, v, X.genre === 'baie' ? .42 : .62) };
    },
  },
  // tout est fermé : on fait tomber les coins, le bois descend, et la pierre se tient seule
  decintre: {
    ic: 'frappe', nom: () => 'Ôter les cintres', but: () => 'Entrez ôter le bois, sous la voûte.', ou: () => [40.6, GND + 1.1, 0],
    pas: (T, X, i) => { const R = T.R, p = [42.6, OEIL, .9], v = [44.4, i < 3 ? 1.3 : 6.6, -.4]; return { but: i < 3 ? 'Chassez les coins, sous le cintre.' : null, nom: 'Chasser les coins', va: () => { T.quoi.a = atan2(p[0] - v[0], p[2] - v[2]); return T.campe(p, v, { haut: true, d: i === 3 ? .7 : null }); }, async fait() { if (i < 3) { const a = T.quoi.a; await frappe(T, k => [p[0] - sin(a) * .95, p[1] - .45 - .03 * (i + k), p[2] - cos(a) * .95], k => T.etat(k * .999)); R.M.fx.puff(44.2, 6.2, 0, 1.0, [.7, .66, .58], [0, -.4, 0], 1.4); return; } T.quoi.mt?.montre(false); R.mainsScene = null; R.J.son('craque'); await R.anime(1.1, k => T.etat(k * .999)); await R.attend(.9); } }; },
  },
};
/** La cheville qui lie le bras de la potence à son mât, à l'étage k : trois coups. Quand on a monté d'un étage, la potence vient d'y être hissée. */
export function cheville(T, X, i, k, but = 'Remontez la poulie, et chevillez-la.') {
  const P = T.piece, q = T.q0, u0 = T.u0, L = T.place(k), h = u => L.y - 1.12 + .36 + lerp(.24, -.06, (i + u) / 3), c = r => en(q, u0, 1.05 + .17, r); return { but, nom: 'Cheviller', va: () => { const p = en(q, u0 > .1 ? u0 - .92 : u0 < -.1 ? u0 + .92 : -.92, 1.28, L.sol + 1.66), v = c(L.sol + 1.50); /* de côté : le mât ne cache pas la cheville */ T.quoi.a = atan2(p[0] - v[0], p[2] - v[2]); return T.campe(p, v, { haut: true }); }, fait: () => frappe(T, u => c(h(u)), u => { T.etat(u * .999); if (P.ch) P.ch.montre(true).pose(...en(q, u0, 1.05 + .17, h(u) - .36), L.a); }) };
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
