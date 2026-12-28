import { GND } from '../world/terrain.js';
import { PART, hold } from '../world/people.js';
import { clamp, lerp } from '../core/util.js';
import { Tableau } from './embauche.js';
import { PRIX_OUVRIERS, REGLAGES_OUVRIERS } from '../reglages-outils.js';
const { hypot, min, max, abs, floor } = Math;

// Le travail payé à la tâche. Entre deux scènes, un ouvrage se fait pour de bon : une chaîne de quelques étapes (façonner,
// porter, poser) que le joueur peut toutes faire lui-même. Chaque étape qu'il achève lui est payée. Avec ces deniers, il engage
// des gens, un par un, au tableau d'embauche : ils prennent une étape de la chaîne à leur compte. Le travail des autres ne lui rapporte rien.
//
// Une tâche (voir travaux.js) :
//   n        nombre d'unités (paniers, pierres…) à mettre en place ;  lot : combien d'unités font une paie (1, sauf pour la terre)
//   pose     (R, T)    remet le monde au point où en est l'ouvrage : date, réserves, personnes, joueur
//   avance   (R, k)    l'ouvrage à la part k, de 0 à 1
//   debut    (R, T)    quelques mots avant de commencer ;  fin (R, T) : quelques mots après
//   etapes   voir ci-dessous
//   aides    gens à engager, dans l'ordre : { id, j: étape, dit, oui } ; leur prix est dans js/reglages-outils.js
//   tableau  (T) → [x, z, a] : la place du tableau d'embauche ; sinon, près de l'endroit où le joueur commence
//   classe   une façon de faire à part (la fouille, dans fouille.js)
// Une étape :
//   nom, ic, but, paie, cap (combien d'objets peuvent attendre après elle)
//   ou(T, j)            où le joueur agit → [x, y, z]
//   fait(R, T, P, it)   son geste ; it : l'objet pris dans la réserve d'avant
//   objet, range(T, n)  ce qu'elle produit, et où on le pose → [x, y, z, a, rx, rz]
//   porte               vrai : on prend l'objet précédent et on le porte jusqu'à ou()
//   aide                { ou(T, i) → [x, z, vers], geste, outil, s, porte }

/** Ce que rapporte une unité de paie, en deniers. */
const DENIER = 4;
export const gage = (D, e) => Math.round((e.paie ?? 2) * (D.gages || 1) * (D.denier || DENIER));
/** Ce que l'ouvrage entier rapporte à qui fait tout de ses mains. */
export const seul = D => D.n / (D.lot || 1) * D.etapes.reduce((s, e) => s + gage(D, e), 0);
/** Ce que coûte quelqu'un, pour un ouvrage : js/reglages-outils.js. */
export const prixDe = (id, qui, table = REGLAGES_OUVRIERS, tous = PRIX_OUVRIERS) => Math.round(clamp((+table[id]?.[qui] || 1) * tous / 100, 1, 9999));
/** Le dessin de l'affiche, d'après ce que l'étape demande. */
const image = e => e.dessin || { equarrit: 'hache', table: 'verre' }[e.aide.geste] || (/cheviller/.test(e.nom) ? 'marteau' : e.aide.geste) || 'porte';
/** Sur l'affiche, le nom est déjà écrit en grand : on ne le répète pas. */
const sansNom = (t, n) => { if (!t.startsWith(n + '.') && !t.startsWith(n + ',')) return t; const r = t.slice(n.length + 1).trim(); return r[0].toUpperCase() + r.slice(1); };
export class Travail {
  constructor(R, id, D) {
    this.R = R; this.id = id; this.D = D; this.N = D.n; const s = R.s; let t = s.travail; if (!t || t.id !== id) t = s.travail = { id, f: D.etapes.map(() => 0), eq: [], moi: D.etapes.map(() => 0), vus: [] };
    this.t = t; this.d = t.f.slice(); this.st = D.etapes.map(() => []); this.eq = []; this.tc = 0; this.main = null; this.att = 0; this.fini = false;
  }
  /** Ce que vaut une étape : le chapitre paie mieux un maître qui a bâti. */
  gage(e) { return gage(this.D, e); }
  get n() { return this.t.f[this.t.f.length - 1]; } get k() { return this.n / this.N; } get E() { return this.D.etapes; } get der() { return this.E.length - 1; }
  /** Y a-t-il de quoi faire l'étape j ? */
  peut(j) { const f = this.t.f, d = this.d; if (d[j] >= this.N || this.E[j].pret && !this.E[j].pret(this)) return false; if (j ? f[j - 1] <= d[j] : false) return false; return j === this.der || f[j] - d[j + 1] + (d[j] - f[j]) < (this.E[j].cap ?? 4); }
  /** Objets qui attendent après l'étape j, le plus proche d'abord. */
  sors(j, x, z) { const L = this.st[j]; if (!L) return null; let b = 0, bd = 1e9; for (let i = 0; i < L.length; i++) { const d = hypot(L[i].x - x, L[i].z - z); if (d < bd) { bd = d; b = i; } } const o = L.splice(b, 1)[0]; if (o) o.libre?.(); return o; }
  /** Un objet neuf : un nom, ou de quoi le fabriquer. */
  objet(x) { const o = typeof x === 'function' ? this.R.suit(x(this.R, this)) : this.R.chose(x); o.genre = x; return o; }
  proche(j) { const m = this.R.Ma; let b = null, bd = 1e9; for (const o of this.st[j]) { const d = hypot(o.x - m.x, o.z - m.z); if (d < bd) { bd = d; b = o; } } return b; }
  /** Pose un objet façonné dans la réserve de l'étape j. */
  range(j, o = null) { const e = this.E[j]; if (!e.objet) return null; const pris = new Set(this.st[j].map(q => q.rang)); let i = 0; while (pris.has(i)) i++; const p = this.ici || e.range(this, i), d = this.depuis; this.ici = this.depuis = null; o ||= this.objet(e.objet); o.montre(true); o.pose(...p); o.rang = i; if (d) this.R.anime(.8, k => { if (!o.mort && !o.tenu && o.rang === i) o.pose(lerp(d[0], p[0], k), lerp(d[1], p[1], k) + .22 * Math.sin(k * Math.PI), lerp(d[2], p[2], k), p[3] || 0); }).catch(() => { }); this.st[j].push(o); this.sale = 1; return o; }
  /** q unités de plus passent l'étape j. */
  acheve(j, moi, q = 1) { const t = this.t, n0 = this.n; t.f[j] += q; if (moi) t.moi[j] += q; if (j === this.der) { if (!this.gele) this.monte(); this.crans(); if (this.n >= this.N) this.fini = true; for (const k in this.D.mots || {}) if (k > n0 && k <= this.n) { const w = this.D.mots[k]; if (!this.fini && this.R.P[w[0]]) this.R.crie(w[0], w[1], 3.4); } } this.vu = null; }
  /** La taille, au bord de la tablette : un cran par unité, ou douze pour tout l'ouvrage. */
  crans() { const N = min(this.N, this.N > 14 ? 12 : 14); this.R.J.ui.crans(floor(this.n / this.N * N + 1e-6), N); }
  monte() { this.D.avance(this.R, this.k, this); this.D.suit?.(this.R, this); }
  /** Pendant qu'on pose une pierre, le mur ne bouge pas sous la main. */
  gel(oui) { this.gele = oui; if (!oui) this.monte(); }

  // ── Dérouler ───────────────────────────────────────────────────────────────
  /** Met tout en place, voile baissé. */
  pose() { const R = this.R, D = this.D; D.avance(R, this.k, this); D.pose(R, this); this.E.forEach((e, j) => { if (j < this.der) for (let i = this.t.f[j] - this.t.f[j + 1]; i > 0; i--) this.range(j); }); for (const id of this.t.eq) { const a = D.aides.find(q => q.id === id); if (a) this.loge(a); } }
  loge(a) { const A = this.R.qui(a.id), e = this.E[a.j], p = e.aide.ou(this, this.eq.filter(q => q.a.j === a.j).length); A.la = false; A.pose(p[0], p[1], p[2] ?? null); A.salue = 0; const h = e.aide.perche?.(this, 0); if (h) { A.sol = h.y; A.p.x = h.x; A.p.y = h.y; A.p.z = h.z; A.p.a = A.a1 = h.a; } this.eq.push({ a, A }); return A; }
  /** Dresse le tableau d'embauche, là où le joueur le voit en commençant. */
  affiche() {
    const R = this.R, m = R.Ma; if (!this.D.aides.length) return; let p = this.D.tableau?.(this); if (!p) { const x0 = m.x, z0 = m.z, ous = this.E.map(e => { try { return e.ou(this, 0); } catch { return null; } }).filter(Boolean); let bs = 1e9; for (let i = 0; i < 20; i++) for (const r of [3.4, 4.4, 5.6]) { const u = m.a + (i / 20 - .5) * 2 * Math.PI, x = x0 - Math.sin(u) * r, z = z0 - Math.cos(u) * r, a = Math.atan2(x0 - x, z0 - z), c = Math.cos(a), s = Math.sin(a); if (![-.9, -.45, 0, .45, .9].every(k => m.libre(x + c * k, z - s * k, m.hauteur(x, z)) && abs(m.hauteur(x + c * k, z - s * k) - m.hauteur(x0, z0)) < .3) || !m.libre(x + s * 1.2, z + c * 1.2, m.hauteur(x, z))) continue; const w = abs(abs(i / 20 - .5) - .12) * 8 + r * .2 + ous.reduce((q, o) => q + max(0, 2.6 - hypot(o[0] - x, o[2] - z)) * 4, 0) + Object.values(R.P).reduce((q, A) => q + max(0, 1.6 - hypot(A.x - x, A.z - z)) * 4, 0); if (w < bs) { bs = w; p = [x, z, a]; } } }
    if (p) { this.tb = R.suit(new Tableau(R.M, this.D.aides.map(a => ({ id: a.id, dessin: image(this.E[a.j]) })), ...p)); this.tb.maj(this.t.eq); }
  }
  async joue() {
    const R = this.R, D = this.D, t = this.t; R.travail = this; R.sansPaie = 1; if (!t.vu) { await D.debut?.(R, this); t.vu = 1; R.tait(); R.garde(); }
    R.J.ui.bourse(R.s.bourse, true); this.crans(); for (const q of this.eq) this.vie(q); const stop = R.chaque(dt => this.tic(dt));
    try {
      while (!this.fini) { const c = await this.choisit(); if (!c) break; await c(); if (!this.fini) R.garde(); }
    } finally { stop(); R.travail = null; R.sansPaie = 0; R.solTouche = null; R.mainsScene = null; R.J.ui.crans(0, 0); }
    R.cib = []; R.signes = null; R.but(null); if (this.main) { R.lache(); this.main = null; } R.lache0(); R.J.son('fini'); D.avance(R, 1, this); await R.attend(.9); await D.fin?.(R, this); R.tait(); R.J.ui.bourse(R.s.bourse, false);
  }
  /** Attend que le joueur se décide ; rend ce qu'il faut faire, ou rien quand l'ouvrage est fini. */
  choisit() {
    const R = this.R; return R.p(ok => {
      const L = []; this.acts = []; const clos = () => { for (const x of L) R.retire(x); this.acts = []; this.decide = null; R.solTouche = null; };
      this.decide = fn => { clos(); if (!this.suite) R.but(null); ok(fn); }; this.sortie = () => { clos(); ok(null); };
      const met = (c, j, fn) => { const q = R.cible(c); q.j = j; q.fn = () => this.decide?.(fn); L.push(q); this.acts.push(q); return q; };
      this.actions(met); if (!this.main) this.annexes(met); R.solTouche = q => this.touche?.(q) || false; this.vu = null;
    });
  }
  /** Les gestes de l'ouvrage. */
  actions(met) {
    const m = this.main; if (m) { const e = this.E[m.j]; met({ ou: () => e.ou(this, m.j), nom: e.nom2 || 'Poser', ic: e.ic2 || 'pose', r: e.r2 ?? e.r ?? 1.9 }, m.j, () => this.arrive(m)); return; }
    this.E.forEach((e, j) => { met({ ou: () => { if (e.source) return e.source(this); if (e.porte) { const o = this.proche(j - 1); return o ? [o.x, o.y + .2, o.z] : [0, -99, 0]; } return e.ou(this, j); }, nom: e.nom, ic: e.ic || 'main', r: e.r ?? 1.9, si: () => this.peut(j) }, j, () => e.porte ? this.prend(j) : this.geste(j)); });
  }
  /** Ce qu'on trouve à côté de l'ouvrage : le tableau d'embauche, et l'échoppe quand elle est ouverte. */
  annexes(met) {
    const R = this.R, b = this.tb; if (b) met({ ou: () => [b.x, b.y + 1.35, b.z], nom: 'Lire les affiches', ic: 'affiche', r: 2.3, si: () => this.libres.length > 0 }, -1, () => this.embauche());
    const e = R.echoppe; if (e) met({ qui: e.A, nom: 'Parler au taillandier', ic: 'parle', r: 2.8, si: () => e.A.la }, -2, () => e.vend(this));
  }
  /** Le joueur fait une étape sur place. */
  async geste(j) { const R = this.R, e = this.E[j]; if (!this.peut(j)) return; this.d[j]++; const it = j ? this.sors(j - 1, R.Ma.x, R.Ma.z) : null, P = e.ou(this, j); await e.fait(R, this, P, it); if (it && !it.garde) R.jette(it); if (e.objet) this.range(j); this.acheve(j, 1); R.paie(this.gage(e)); }
  async prend(j) { const R = this.R, e = this.E[j]; if (!this.peut(j)) return; this.d[j]++; let o = this.sors(j - 1, R.Ma.x, R.Ma.z); if (e.source) { if (o) R.jette(o); const q = e.source(this); o = this.objet(e.charge).pose(...q); } R.tient(o); this.main = { j, o }; this.sale = 1; }
  async arrive({ j, o }) { const R = this.R, e = this.E[j]; this.main = null; if (e.fait) await e.fait(R, this, e.ou(this, j), o); else { R.lache(); R.J.son('pose'); } if (e.objet) { if (e.objet === (o.genre || o.type)) this.range(j, o); else { R.jette(o); this.range(j); } } else R.jette(o); this.acheve(j, 1); R.paie(this.gage(e)); }

  // ── À chaque image ─────────────────────────────────────────────────────────
  tic(dt) {
    const R = this.R, D = this.D; if (this.fini && this.acts?.length) { this.sortie(); return; } if (D.heure) { const h = lerp(D.heure[0], D.heure[1], this.k); if (R.h < h) R.h += min(h - R.h, dt * .05); }
    if ((this.tc -= dt) > 0 && this.vu) return; this.tc = .3; D.tic?.(R, this); if (!this.acts?.length || R.geste) return; this.conseille();
  }
  /** Montre l'action la plus utile. */
  conseille() { const R = this.R, [q, txt] = this.annonce_() || this.conseil1() || [null, this.D.attend || 'Laissez faire vos gens, ou regardez monter l’ouvrage.']; this.conseil = q?.fn ? q : null; const ou = q?.fn ? q.qui || q.ou : null; if (this.vu !== (q || 1) || R.but_?.txt !== txt) { this.vu = q || 1; R.but(txt, ou); } }
  /** Ce qu'il y a de mieux à faire de ses mains : [l'action, la phrase]. */
  conseil1() {
    const A = this.acts, pris = j => this.eq.some(q => q.a.j === j); if (this.main) return [A[0], this.E[this.main.j].but2]; let q = null, bs = -1e9;
    for (const x of A) { if (x.j < 0 || !this.peut(x.j)) continue; const s = x.j * 2 - (pris(x.j) ? 9 : 0) + (x.j ? min(3, this.st[x.j - 1].length) : 0) * .8; if (s > bs) { bs = s; q = x; } } return q && [q, this.E[q.j].but];
  }

  // ── Dépenser ───────────────────────────────────────────────────────────────
  /** Les gens qu'on peut encore engager. */
  get libres() { return this.D.aides.filter(a => !this.t.eq.includes(a.id)); }
  /** Ce que la bourse permet, et qu'on n'a pas encore refusé : d'abord les outils, puis les bras. */
  get offre() { const R = this.R, b = R.s.bourse, vu = this.t.vus ||= []; const o = R.echoppe?.offre(b, vu); if (o) return o; const a = this.n < this.N - 2 && this.tb && this.libres.find(a => prixDe(this.id, a.id) <= b && !vu.includes(a.id)); return a ? { j: -1, cle: a.id, txt: 'Vos deniers suffisent pour engager quelqu’un : allez au tableau.' } : null; }
  /** Une nouvelle chose à acheter : de quoi lâcher un instant son ouvrage. */
  annonce() { const o = this.offre; if (!o || this.dite === o.cle) return false; this.dite = o.cle; return true; }
  annonce_() { if (this.main || this.frais) return null; const o = this.offre, q = o && this.acts.find(x => x.j === o.j && (!x.si || x.si())); if (!q) return null; this.dite = o.cle; return [q, o.txt]; }
  /** Au tableau : on lit les affiches, et l'on engage si la bourse le permet. */
  async embauche() {
    const R = this.R, t = this.t, D = this.D; if (!R.s.flags.affiches) { R.s.flags.affiches = 1; const q = R.P.colin ? 'colin' : null; if (q && R.P[q].dist() < 12) { await R.dits([q, 'Personne ne sait lire, ici. Alors ils ont dessiné.']); } }
    const L = D.aides.map(a => ({ cle: a.id, dessin: image(this.E[a.j]), nom: R.nomDe(a.id), dit: sansNom(a.dit, R.nomDe(a.id)), prix: prixDe(this.id, a.id), fait: t.eq.includes(a.id) && 'Engagé' })), i = await R.p(ok => R.ui.etal({ titre: 'On cherche de l’ouvrage', L, faire: 'Engager' }, ok)); R.tait();
    if (i < 0) { for (const a of this.libres) if (prixDe(this.id, a.id) <= R.s.bourse) t.vus.push(a.id); return; }
    const a = D.aides[i]; R.paie(-prixDe(this.id, a.id)); t.eq.push(a.id); this.tb.maj(this.t.eq); const b = this.tb, A = R.qui(a.id), s = Math.sin(b.a), c = Math.cos(b.a), p = R.Ma.abord(b.x - s * 1.6 + c * 1.5, b.z - c * 1.6 - s * 1.5) || [b.x, b.z]; A.la = false; A.pose(p[0], p[1], [R.Ma.x, R.Ma.z]); A.p.fade = 0; A.salue = 0; const q = { a, A }; this.eq.push(q); if (a.oui) R.crie(a.id, a.oui, 2.6); await R.attend(1.2); this.vie(q);
  }
  /** Fait monter quelqu'un à son poste : il s'en va au pied de l'échelle, et on le retrouve là-haut. */
  async juche(A, P, pied) { if (!P || A.sol != null && hypot(A.x - P.x, A.z - P.z) < 1 && abs(A.sol - P.y) < .3) return; if (A.sol == null && hypot(A.x - pied[0], A.z - pied[1]) > 1) await A.va(pied[0], pied[1], { a: pied[2] ?? null }); A.p.ft = 0; await this.R.attend(.55); A.sol = P.y; A.p.x = P.x; A.p.y = P.y; A.p.z = P.z; A.p.a = A.a1 = P.a; A.p.ft = 1; }
  /** Ce que fait quelqu'un qu'on a engagé : son étape, encore et encore, tant qu'il y a de quoi. */
  async vie({ a, A }) {
    const R = this.R, j = a.j, e = this.E[j], h = e.aide, i = this.eq.filter(q => q.a.j === j).findIndex(q => q.A === A), fin = () => this.fini || R.travail !== this || R.P[a.id] !== A;
    try {
      for (let vite = a.vite || 1; !fin();) {
        if (!this.peut(j)) { const p = A.sol != null ? [A.x, A.z] : h.ou(this, i); if (hypot(A.x - p[0], A.z - p[1]) > 1.2) await A.va(p[0], p[1], { a: p[2] ?? null }); A.fait('repos'); await R.quand(() => fin() || this.peut(j)); await R.attend(.3); continue; }
        if (h.perche) await this.juche(A, h.perche(this, i), h.ou(this, i));
        this.d[j]++; let it = null;
        if (j || e.source) { it = this.sors(j - 1, A.x, A.z); this.sale = 1; if (e.source) { if (it) R.jette(it); const q = e.source(this); it = this.objet(e.charge).pose(...q).montre(false); } if (e.porte) { const b = R.Ma.abord(it.x, it.z, .55, 2.2) || [it.x, it.z]; await A.va(b[0], b[1], { a: [it.x, it.z] }); it.montre(true); const p = h.ou(this, i), va = A.va(p[0], p[1], { a: p[2] ?? null, porte: h.porte || 'BEAM' }); if (!h.porte) hold(A.p, 0); const [dy, dv] = h.charge || [.98, .40], suit = R.chaque(() => { const s = Math.sin(A.p.a), c = Math.cos(A.p.a); it.pose(A.x + s * dv, A.y + dy * A.p.s, A.z + c * dv, A.p.a); }); await va; suit(); if (h.verse) { await h.verse(R, this, A, it); hold(A.p, 0); if (fin()) return; } else { R.jette(it); hold(A.p, 0); h.pose?.(R, this, A); await R.attend(.5); } } }
        if (!e.porte) { const p = A.sol != null ? [A.x, A.z, null] : h.ou(this, i); if (hypot(A.x - p[0], A.z - p[1]) > .5) await A.va(p[0], p[1], { a: p[2] ?? null }); else if (p[2] != null) A.tourne(p[2]); A.fait(h.geste, h.outil || 0); h.debut?.(R, this, A, it); await R.attend((h.s || 9) / vite); if (it) R.jette(it); h.pose?.(R, this, A); }
        if (fin()) return; if (e.objet) this.range(j); this.acheve(j, 0);
      }
    } catch (x) { if (!x?.fin) throw x; }
  }
}

/** Une place pour ranger des objets côte à côte : n par rang, écart e, depuis (x, z), le long de l'angle a. */
export const rang = (x, z, a, n = 3, e = .62, f = .62) => i => { const u = (i % n) * e, v = floor(i / n) * f, c = Math.cos(a), s = Math.sin(a); return [x + c * u + s * v, z - s * u + c * v]; };
