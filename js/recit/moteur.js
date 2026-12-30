import * as THREE from 'three';
import { Acteur, GENS, vivant } from './acteurs.js';
import { Chose, Corde, porter } from './objets.js';
import { OEIL } from './marche.js';
import { Travail } from './travail.js';
import { TRAVAUX } from './travaux.js';
import { Eclats } from '../world/eclats.js';
import { GND } from '../world/terrain.js';
import { G } from '../gfx/pipeline.js';
import { POINTE, migre } from './etat.js';
import { etape, passe, reprend } from './passe.js';
import { clamp, damp, lerp } from '../core/util.js';
const { PI, sin, cos, abs, min, max, hypot, atan2, round } = Math;

/** Page de fin tant que le dernier chapitre n'est pas écrit. */
const SUITE = { titre: { rang: 'À suivre', nom: 'Le chantier', image: 'eglise' }, texte: 'La suite du chantier se prépare. Votre partie est gardée, elle reprendra ici. En attendant, l’église est à vous.' };
const parler = n => 'Parler ' + (n.startsWith('Le ') ? 'au ' + n.slice(3) : 'à ' + n);

/** Les ouvrages dont un chapitre a besoin jusqu'à sa scène i (toutes, par défaut). */
const tout = (C, i = 99) => [...(C.intro ? [] : POINTE), ...(C.ouvrages || []), ...C.scenes.slice(0, i + 1).flatMap(c => c.ouvrages || [])];

/** Gestes qui ne sont pas de l'ouvrage : regarder, toucher, écouter. */
const OISIF = /^(Toucher|Écouter|Regarder|Goûter|Prier|Ouvrir|Sonner|Tenir|Compter|Recompter|Plisser|Essayer|Donner|Cacher|Écoute|J’ai|S’|Se |Qui|Le |La |Merci|Une? )/;
/** Levée quand une scène est interrompue (on quitte, ou l'image doit être refaite). */
export class Fin extends Error { constructor() { super('scène interrompue'); this.fin = true; } }
/** Ce qui bougeait dans un coin de la scène quand on l'a quittée s'arrête sans rien dire. */
globalThis.addEventListener?.('unhandledrejection', e => { if (e.reason?.fin) e.preventDefault(); });

// Le fil du récit. Un chapitre est une suite de scènes ; une scène est une fonction asynchrone qui parle, attend, donne et
// demande. La partie est gardée au début de chaque scène et après chaque besoin réglé : on reprend là.
export class Recit {
  constructor(J, S, chapitres, notes) { this.J = J; this.S = S; this.C = chapitres; this.N = notes; this.P = {}; this.choses = []; this.tics = []; this.cib = []; this.att = new Set(); this.qd = []; this.an = []; this.tenu = null; this.h = 9; this.dh = .0035; this.but_ = null; this.face = null; this.masque = true; this.v2 = new THREE.Vector3(); this.fr = new THREE.Frustum(); this.mx = new THREE.Matrix4(); this.sph = new THREE.Sphere(new THREE.Vector3(), .8); { const s = S.s, C = chapitres[s.ch]; if (s.bourse == null) { s.bourse = 0; const w = C && (C.scenes[s.sc] || C).travail; if (w) s.faits['t_' + w] = 1; /* partie d'avant les deniers : cet ouvrage-là est déjà fait */ } } migre(S.s); this.snap = JSON.stringify(S.s); }
  get M() { return this.J.M; } get Ma() { return this.J.Ma; } get ui() { return this.J.ui; } get s() { return this.S.s; }

  // ── Dérouler ───────────────────────────────────────────────────────────────
  /** Joue depuis l'endroit gardé jusqu'au bout. */
  async joue() {
    const T = this.tour = {}; try {
      for (; ;) {
        const C = this.C[this.s.ch]; if (!C) break; const i = this.s.sc; if (i >= C.scenes.length && !this.doit(C, i)) { this.s.ch++; this.s.sc = 0; continue; } await this.p(ok => this.ui.voile(true, ok)); this.masque = true; this.menage(); const mot = i ? this.relais : null, page = i ? mot && this.ui.page(null, mot) : this.ui.page(C.titre, typeof C.texte === 'function' ? C.texte(this) : C.texte); this.relais = null; await this.J.respire(); if (this.s.refaire) { await this.J.rebatit(this.s.refaire); if (T !== this.tour) return; delete this.s.refaire; } if (!this.doit(C, i)) await C.scenes[i]?.fait?.(this); await this.J.prepare(tout(C, i)); if (T !== this.tour) return; this.M.jourFixe = null; this.M.force = null; this.branche(); const w0 = this.doit(C, i), D0 = w0 && TRAVAUX[w0]; if (w0) { if (D0.ouvrages) await this.J.prepare(D0.ouvrages); await D0.fait?.(this); this.dresse(w0); } else C.pose(this, i); this.J.fige(); this.Ma.releve(); this.garde(); if (page) { if (!i) page.passe(() => this.passeChapitre()); await this.p(ok => page.attend(ok)); } this.masque = false; this.libere(); this.ui.voile(false);
        for (let n = 0; this.s.sc < C.scenes.length; this.s.sc++, n++) { const c = C.scenes[this.s.sc]; if (c.si && !c.si(this)) continue; let w = null; for (let v; (v = this.doit(C, this.s.sc)); w = v) { await this.travaille(v, n || w); if (T !== this.tour) return; } if ((n || w) && c.avant) await this.saute(C, c); this.garde(); this.libere(); if (C.intro && !this.s.flags.passe && !c.travail) this.ui.passer(() => this.sauteIntro(), 'Passer l’intro'); else this.ui.passer(() => this.passeEtape()); this.sansPaie = c.gratuit || C.gratuit ? 1 : 0; await (c.joue || c)(this); this.ui.passer(null); this.but(null); this.sansPaie = 0; if (T !== this.tour) return; }
        for (let w; (w = this.doit(C, this.s.sc));) { await this.travaille(w, this.enPlace !== w); if (T !== this.tour) return; } this.s.ch++; this.s.sc = 0; this.garde();
      }
      await this.finit();
    } catch (e) { if (!e?.fin) { console.error(e); this.J.panne?.(e); } }
  }
  /** L'ouvrage que le joueur doit faire de ses mains avant la scène i (ou après la dernière), s'il ne l'a pas déjà fait. */
  doit(C, i) { const L = i < C.scenes.length ? C.scenes[i].travail : C.travail; for (const w of [L || []].flat()) if (TRAVAUX[w] && !this.s.faits['t_' + w] && !(TRAVAUX[w].si && !TRAVAUX[w].si(this))) return w; return null; }
  dresse(w = this.doit(this.C[this.s.ch], this.s.sc)) { this.enPlace = w; this.echoppe = null; const D = TRAVAUX[w]; this.tv = new (D.classe || Travail)(this, w, D); this.tv.pose(); this.tv.affiche(); }
  /** Le nom de quelqu'un, même s'il n'est pas encore là. */
  nomDe(id) { return GENS[id]?.nom || ''; }
  /** Une tâche payée, d'un bout à l'autre. */
  async travaille(w, passe) {
    const D = TRAVAUX[w]; if (passe || this.enPlace !== w) await this.ellipse(D.avant ? D.avant(this) : null, async () => { if (D.ouvrages) await this.J.prepare(D.ouvrages); await D.fait?.(this); this.menage(); this.branche(); this.dresse(w); });
    this.enPlace = null; this.garde(); this.libere(); this.ui.passer(() => this.passeEtape()); await this.tv.joue(); this.ui.passer(null); this.tv = null; this.s.faits['t_' + w] = 1; this.s.travail = null; this.garde();
  }
  /** Des deniers dans la bourse (ou qui en sortent). Une fois par geste achevé. */
  paie(n) { const s = this.s; s.bourse = max(0, (s.bourse || 0) + n); this.ui.gain(n, s.bourse); this.J.son('pieces'); }
  /** Au bout des chapitres : une dernière page, puis on se promène dans ce qu'on a bâti, aussi longtemps qu'on veut. */
  async finit() {
    const C = this.C[this.C.length - 1], f = C.fin || SUITE; await this.p(ok => this.ui.voile(true, ok)); this.masque = true; this.menage(); const T = [typeof f.texte === 'function' ? f.texte(this) : f.texte].flat(), page = this.ui.page(f.titre, T[0]); await this.J.respire(); await this.J.prepare(tout(C)); this.M.jourFixe = null; this.M.force = null; this.branche(); C.apres?.(this); this.J.fige(); this.Ma.releve(); this.garde(); await this.p(ok => page.attend(ok)); for (const t of T.slice(1)) { const q = this.ui.page(t.titre || null, t.txt ?? t, t.petit); await this.p(ok => q.attend(ok)); } this.masque = false; this.libere(); this.ui.voile(false); C.promenade?.(this); await this.p(() => { });
  }
  /** Quelqu'un à qui l'on parle quand on veut ; ses phrases reviennent à tour de rôle. */
  cause(id, L) { const A = this.P[id]; let n = 0; const c = this.cible({ qui: A, nom: parler(A.nom), ic: 'parle', fn: async () => { this.retire(c); A.halte(); try { await this.dit(id, L[n++ % L.length]); this.tait(); this.cib.push(c); } catch (e) { if (!e?.fin) throw e; } } }); return c; }
  /** Retient l'état du chantier pour pouvoir reprendre ici. */
  garde() { this.snap = JSON.stringify(this.s); this.J.garder(); }
  /** Interrompt tout : les attentes en cours tombent. */
  arrete() { if (this.clin) { this.clin = 0; this.ui.bat(false); } this.tour = null; for (const q of [...this.att]) q(new Fin()); this.att.clear(); this.qd = []; this.an = []; this.cib = []; this.but_ = null; this.geste = null; this.mainsScene = null; this.signes = null; this.lieux = null; this.tics = []; this.travail = null; this.tv = null; this.enPlace = null; this.sansPaie = 0; this.solTouche = null; this.appuie = 0; this.echoppe = null; this.ui.efface(); }
  /** Reprend la scène en cours depuis son début. */
  relance() { this.arrete(); Object.assign(this.S, { s: JSON.parse(this.snap) }); this.S.date(); return this.joue(); }
  /** Passe l'introduction du chapitre : ce qu'elle aurait appris est écrit d'un coup, et l'on reprend juste après. */
  sauteIntro() { const C = this.C[this.s.ch]; if (!C?.intro) return; this.J.son('page'); this.arrete(); const s = JSON.parse(this.snap); C.intro(s); this.S.s = s; this.S.date(); this.garde(); return this.joue(); }
  /** Passe le chapitre : ses gens le finissent sans lui (passe.js), et l'on reprend au début du suivant. */
  passeChapitre() { const C = this.C[this.s.ch], w = this.tv; if (!C) return; this.J.son('page'); this.arrete(); this.S.s = passe(reprend(this.snap, this.s, !!w), C); this.S.date(); this.garde(); return this.joue(); }
  /** Passe la seule étape en cours, un ouvrage payé ou une scène : ses gens la finissent sans lui, et la suite arrive comme d'habitude, avec ses quelques mots. */
  passeEtape() {
    const C = this.C[this.s.ch], w = this.tv?.id || null; if (!C || this.masque) return; this.J.son('page'); this.arrete(); const s = this.S.s = etape(reprend(this.snap, this.s, !!w), C, w); this.S.date(); const n = this.doit(C, s.sc), a = (n ? TRAVAUX[n] : C.scenes[s.sc])?.avant; this.relais = typeof a === 'function' ? a(this) : a; this.garde(); return this.joue();
  }
  /** Remet la foule du récit et ses crochets sur le monde courant. */
  branche() { this.Ma.moi = null; const C = this.M.C; C.perso = Object.values(this.P); C.moi = dt => { if (this.J.etat !== 'jeu' || this.Ma.sansCorps) return null; this.porte(dt); return this.Ma.corps(dt); }; C.vie = (p, dt) => { const c = this.M.P.camera.position, dx = p.x - c.x, dz = p.z - c.z; if (dx * dx + dz * dz < 200) vivant(p, dt, c.x, c.z, c.y); }; }
  /** Met le monde à jour avec l'état qu'on vient d'écrire, avant de poser gens et choses dessus. */
  pret() { this.J.fige(); }
  menage() { this.oeuvre = 0; if (this.M) this.M.pose = 1; if (this.J.son_) this.J.son_.notre = null; G.uFeu.value.w = 0; for (const b of G.uBout.value) b.w = 0; for (const o of this.choses) o.ote(); this.tics = []; this.sansGeste = 0; this.choses = []; this.tenu = null; this.P = {}; this.Ma.porte = null; this.Ma.mains = null; this.Ma.relief = null; if (this.M?.C) this.M.C.perso = []; }
  /** Rend la main au joueur entre deux scènes. */
  libere() { this.oeuvre = 0; this.cib = []; this.geste = null; this.mainsScene = null; this.but(null); this.face = null; this.Ma.defige(); this.Ma.libreA = true; this.ui.ferme(); }
  gens() { const L = []; for (const k in this.P) { const p = this.P[k]; if (p.p.fade > .4) L.push(p.p); } const m = this.Ma; for (const p of this.M.C.A) if (p.fade > .5 && abs(p.x - m.x) < 2 && abs(p.z - m.z) < 2) L.push(p); return L; }

  // ── Attendre ───────────────────────────────────────────────────────────────
  p(f) { const P = new Promise((ok, ko) => { const q = e => { this.att.delete(q); ko(e); }; this.att.add(q); f(v => { this.att.delete(q); ok(v); }, q); }); P.catch(() => { }); /* une attente que personne n'attend peut tomber sans bruit */ return P; }
  /** s secondes de jeu. */
  attend(s) { return this.p(ok => this.an.push({ t: 0, d: s, ok })); }
  /** Mouvement réglé : f(k) reçoit 0..1. */
  anime(s, f, doux = true) { return this.p(ok => this.an.push({ t: 0, d: s, f, ok, doux })); }
  /** Jusqu'à ce que f() soit vrai. */
  quand(f) { return this.p(ok => this.qd.push({ f, ok })); }
  /** Jusqu'à ce que le joueur arrive près d'un endroit. */
  async pres(x, z, r, txt) { if (txt) this.but(txt, [x, (this.M.C.ground(x, z)) + 1.2, z]); await this.quand(() => hypot(this.Ma.x - x, this.Ma.z - z) < r); }

  // ── Personnages ────────────────────────────────────────────────────────────
  /** Fait entrer quelqu'un (ou le retrouve). */
  qui(id, look) { let A = this.P[id]; if (!A) { A = this.P[id] = new Acteur(this, id, look || id); this.M.C.perso = Object.values(this.P); } else if (look && A.look !== look) A.vetu(look); A.look = look || A.look || id; return A; }
  /** Des gens autour, sans nom : L = [[métier, x, z, vers, geste]…]. Ils regardent `vise` si on le donne. */
  foule(L, vise = null, k = 'f') { return L.map(([role, x, z, a, g = 'repos', o = 0], i) => { const A = this.qui(k + i, role).pose(x, z, a, g, o); A.vise = vise; A.salue = 0; if (!vise && i % 3) A.vu = 0; return A; }); }
  sort(id) { this.P[id]?.part(); }
  /** Fait disparaître quelqu'un d'un coup, quand on ne le voit pas. */
  oublie(id) { const A = this.P[id]; if (!A) return; A.p.fade = 0; A.part(); delete this.P[id]; this.M.C.perso = Object.values(this.P); }
  /** Une réplique. Le joueur touche l'écran pour la suite. */
  async dit(id, txt, o = {}) {
    const A = this.P[id]; if (!A) throw new Error('absent : ' + id); this.but(null); this.face = A; if (o.vise) { A.vise = o.vise; } if (o.humeur != null) A.humeur = o.humeur; const d = A.dist(); if (o.montre) this.Ma.regarde(...o.montre, 2.6, 3); else if (!o.libre && !this.Ma.fixe) this.Ma.regarde(A.x, A.tete - .10, A.z, 1.1, 5); if (d > 5 && !o.loin && !this.Ma.fixe) this.J.son('appel');
    A.parle(.35 + txt.length * .052); this.J.voix?.(A, txt); await this.p((ok, ko) => this.ui.dire(A.nom, txt, ok)); A.dit = 0; if (o.vise) A.vise = null; if (o.humeur != null) A.humeur = undefined; this.J.voix?.(null);
  }
  /** Plusieurs répliques à la suite : dits(['oudart','…'], ['colin','…']). */
  async dits(...L) { for (const [a, t, o] of L) await this.dit(a, t, o); this.tait(); }
  tait() { this.face = null; this.ui.ferme(); }
  /** Referme une bulle déjà lue ou une question déjà répondue ; ne touche pas à celle qui attend encore le joueur. */
  clos() { const u = this.ui; if (!u.bul.hidden && !u.okS && !u.cho) this.tait(); }
  /** Question posée au joueur ; renvoie le rang de la réponse. */
  async choix(id, txt, L, o = {}) { const A = id && this.P[id]; if (A) { this.face = A; if (!this.Ma.fixe) this.Ma.regarde(A.x, A.tete - .10, A.z, 1.1, 5); A.parle(.3 + txt.length * .05); this.J.voix?.(A, txt); } const r = await this.p(ok => this.ui.choix(A?.nom, txt, L, ok, o)); if (A) A.dit = 0; this.tait(); return r; }
  /** On entend quelqu'un appeler ; cela n'arrête pas le joueur. */
  crie(id, txt, s = 4) { const A = this.P[id]; A.parle(.3 + txt.length * .05); this.J.voix?.(A, txt); this.ui.appel(A.nom, txt, s); }

  // ── Le but et la manicule ──────────────────────────────────────────────────
  /** Ce qu'il y a à faire, en une phrase, et l'endroit que la main montre. Un ouvrage fait de ses mains (oeuvre) est payé quand il s'achève. */
  but(txt, ou = null) { if (this.oeuvre && txt !== this.but_?.txt) { this.oeuvre = 0; if (!this.sansPaie) this.paie(2); } this.but_ = txt ? { txt, ou } : null; this.ui.tablette(txt); }
  lieu(o) { return !o ? null : o instanceof Acteur ? [o.x, o.tete + .34, o.z] : o instanceof Chose ? [o.x, o.y + .55, o.z] : typeof o === 'function' ? o() : o; }

  // ── Agir ───────────────────────────────────────────────────────────────────
  /** Propose une action : c = { qui | chose | ou, nom, ic, r, fn }. */
  cible(c) { this.clos(); c.r ??= c.qui ? 2.1 : 1.8; this.cib.push(c); return c; }
  retire(c) { const i = this.cib.indexOf(c); if (i >= 0) this.cib.splice(i, 1); }
  /** Attend qu'on vienne parler à quelqu'un. */
  rejoint(id, txt, nom) { const A = this.P[id]; if (txt) this.but(txt, A); return this.p(ok => { const c = this.cible({ qui: A, nom: nom || parler(A.nom), ic: 'parle', fn: () => { this.retire(c); this.but(null); A.halte(); ok(); } }); }); }
  /** Attend un geste sur un objet ou un endroit. ou : [x,y,z] ou Chose. */
  agit(ou, nom, txt, { ic = 'main', r = 1.8, montre = true } = {}) { if (txt) this.but(txt, montre ? ou : null); return this.p(ok => { const c = this.cible({ [ou instanceof Chose ? 'chose' : 'ou']: ou, nom, ic, r, fn: () => { this.retire(c); if (ic === 'pose') this.oeuvre = 1; ok(); } }); }); }
  /** Choix par les actes : plusieurs gestes possibles, le premier fait l'emporte. L = [{ou,nom,cle}…] */
  un(L, txt, ou, { montre } = {}) { if (txt) this.but(txt, ou ?? null); if (montre) this.lieux = L.map(q => q.qui || q.ou); return this.p(ok => { const cs = L.map(q => this.cible({ [q.qui ? 'qui' : q.ou instanceof Chose ? 'chose' : 'ou']: q.qui || q.ou, nom: q.nom, ic: q.ic || 'main', r: q.r, si: q.si, fn: () => { this.lieux = null; for (const c of cs) this.retire(c); ok(q.cle); } })); }); }
  chose(type, mat) { const o = new Chose(this.M, type, mat); this.choses.push(o); return o; }
  corde(r, n) { const o = new Corde(this.M, r, n); this.choses.push(o); return o; }
  jette(o) { if (this.tenu === o) this.lache(); o.ote(); const i = this.choses.indexOf(o); if (i >= 0) this.choses.splice(i, 1); }
  /** Prend une chose en main. */
  tient(o) { this.tenu = o; o.k = 0; o.montre(true); this.Ma.porte = o.tenue; this.J.son('prend'); }
  lache() { this.tenu = null; this.Ma.porte = null; this.Ma.mains = null; }
  async prend(o, nom, txt) { await this.agit(o, nom, txt); this.but(null); this.tient(o); }
  /** Pose ce qu'on porte à l'endroit dit. */
  async depose(ou, nom, txt, { r = 1.9, a = 0, garde = true, dy = 0 } = {}) { await this.agit(ou, nom, txt, { ic: 'pose', r }); this.but(null); const o = this.tenu; this.lache(); if (o) { if (garde) o.pose(ou[0], ou[1] + dy, ou[2], a); else this.jette(o); } this.J.son('pose'); return o; }
  porte(dt) { const Ma = this.Ma, o = this.tenu; if (this.mainsScene) { Ma.mains = this.mainsScene(dt); return; } if (!o) { Ma.mains = null; return; } Ma.mains = porter(Ma, o, dt); }

  /** Fait monter un ouvrage jusqu'à p en s secondes, sous les yeux du joueur. */
  async monte(id, p, s = 6, o) { this.M.W.nu = null; const w = this.S.ouvrage(id, this.s.works[id]?.p || .001, o), p0 = w.p; await this.anime(s, k => { w.p = lerp(p0, p, k); }); this.S.ouvrage(id, p, o); }
  async creuse(id, d, s = 5) { const w = this.S.ouvrage(id, this.s.works[id]?.p || 0), d0 = w.d; await this.anime(s, k => { w.d = lerp(d0, d, k); }); w.d = d; }
  /** Retient quelque chose au carnet. */
  apprend(k) { if (this.s.su.includes(k)) return; this.s.su.push(k); this.ui.note(this.N[k]); this.J.son('plume'); }
  sait(k) { return this.s.su.includes(k); }
  val(k, d) { this.s.val[k] = (this.s.val[k] || 0) + d; }

  /** Le temps passe : l'image se voile, une page de chronique, puis la suite. f : ce qui change pendant ce temps. */
  async ellipse(txt, f, { h = null, titre = null, clair = 0 } = {}) { this.but(null); this.cib = []; this.ui.ferme(); await this.p(ok => this.ui.voile(true, ok, clair)); this.masque = true; const page = txt || titre ? this.ui.page(titre, txt) : null; await this.J.respire(); await f?.(); this.M.fx?.vide(); if (h != null) this.heure(h, true); this.J.fige(); this.Ma.releve(); if (page) await this.p(ok => page.attend(ok)); else await this.attend(.3); this.masque = false; await this.p(ok => this.ui.voile(false, ok)); }
  /** Page de chronique entre deux scènes, quand le lieu ou la saison changent : c = { avant: texte, ouvrages, fait, joue }. */
  async saute(C, c) { await this.ellipse(typeof c.avant === 'function' ? c.avant(this) : c.avant, async () => { await c.fait?.(this); if (c.ouvrages) await this.J.prepare(typeof c.ouvrages === 'function' ? c.ouvrages(this) : c.ouvrages); this.menage(); this.branche(); C.pose(this, this.s.sc); }); }
  heure(h, net) { this.h = h; if (net) this.M.h = h; this.M.lock = h; }
  meteo(o, s = 1e6) { this.M.force = o ? { t: s, net: this.masque, ...o } : null; }

  /** Besoins des gens, dans l'ordre que veut le joueur. L = [{ k, qui, nom?, appel?, but, fait(R) }] ; combien : nombre à régler avant la suite. */
  async besoins(k0, L, { combien = L.length, txt } = {}) {
    const F = this.s.faits, reste = () => L.filter(b => !F[k0 + b.k] && (!b.si || b.si(this))), n = () => L.length - L.filter(b => !F[k0 + b.k]).length; let der = null;
    while (n() < combien) {
      const R = reste(); if (!R.length) break; const b = await this.p(ok => { const cs = R.map(q => { const A = this.P[q.qui]; return this.cible({ qui: A, besoin: 1, nom: q.nom || parler(A.nom), ic: 'parle', fn: () => { for (const c of cs) this.retire(c); A.halte(); ok(q); } }); }); this.but(R.length > 1 ? txt || 'Des gens ont besoin de vous.' : R[0].but || txt, null); this.signes = R.map(q => this.P[q.qui]); if (R[0].appel && der !== R[0].k) { der = R[0].k; this.crie(R[0].qui, R[0].appel); } });
      this.signes = null; this.but(null); await b.fait(this); F[k0 + b.k] = 1; this.lache0(); this.tait(); this.garde();
    }
    this.signes = null;
  }
  lache0() { if (this.tenu) this.jette(this.tenu); this.mainsScene = null; this.Ma.defige(); }

  // ── Chaque image ───────────────────────────────────────────────────────────
  voit(x, y, z) { const c = this.M.P.camera; this.mx.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.mx); this.sph.center.set(x, y, z); return this.fr.intersectsSphere(this.sph); }
  centre(c) { return c.qui ? [c.qui.x, c.qui.y + 1.15 * c.qui.p.s, c.qui.z] : c.chose ? [c.chose.x, c.chose.y + .15, c.chose.z] : typeof c.ou === 'function' ? c.ou() : c.ou; }
  /** Avance les attentes, l'heure, la cible à portée. */
  maj(dt) {
    for (let i = 0; i < this.an.length; i++) { const a = this.an[i]; a.t += dt; const k = clamp(a.t / max(1e-3, a.d)); a.f?.(a.doux ? k * k * (3 - 2 * k) : k); if (k >= 1) { this.an.splice(i--, 1); a.ok?.(); } } for (let i = 0; i < this.qd.length; i++) if (this.qd[i].f()) { const q = this.qd.splice(i--, 1)[0]; q.ok(); }
    this.h += this.dh * dt; if (this.M.lock != null) this.M.lock = this.h; this.s.joue += dt; for (const f of [...this.tics]) f(dt); if (this.ecl && !this.ecl.mort) this.ecl.maj(dt); this.vise(); const u = this.ui; u.manicule(this.but_?.ou && !u.occupe ? this.lieu(this.but_.ou) : null, dt); { const L = this.signes || this.lieux; u.signes(L && !u.occupe ? L.map(a => this.lieu(a)) : null); }
  }
  /** Chose à refaire à chaque image ; renvoie de quoi l'arrêter. */
  chaque(f) { this.tics.push(f); return () => { const i = this.tics.indexOf(f); if (i >= 0) this.tics.splice(i, 1); }; }
  /** Le doigt qui glisse sert au geste en cours, pas à regarder ni à marcher. */
  glisse() { return !!this.geste?.doigt; }
  /** Garde un objet fait à part (trait, fente…) pour l'enlever avec les autres. */
  suit(o) { this.choses.push(o); return o; }
  /** Attend un coup donné : un doigt n'importe où, le sceau, ou la touche d'action. Tant qu'on reste appuyé, le même geste se refait tout seul. */
  toc(nom, ic = 'frappe') { this.clos(); return this.p(ok => { const f = () => { this.geste = null; this.meme = nom; if (!OISIF.test(nom)) this.oeuvre = 1; ok(); }, g = this.geste = { act: { nom, ic }, agis: f, touche: f }; if (this.appuie && this.meme === nom && !this.marche() && !OISIF.test(nom)) this.attend(.02).then(() => { if (this.geste === g && this.appuie) f(); }).catch(() => { }); }); }
  /** Le joueur veut-il marcher ? */
  marche() { const m = this.Ma; return !!m.j && hypot(m.j.x, m.j.y) > .16 || ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown'].some(k => m.k.has(k)); }
  /** Des éclats qui sautent sous l'outil. */
  eclats(quoi, x, y, z, o) { if (!this.ecl || this.ecl.mort) this.ecl = this.suit(new Eclats(this.M)); this.ecl.jette(quoi, x, y, z, o); }
  /** Geste tenu : f(dt, appuyé) à chaque image, jusqu'à ce qu'elle renvoie vrai. Un toucher bref compte un petit moment. */
  tiens(nom, ic, f, o = {}) { this.clos(); return this.p(ok => { this.pr = 0; this.prb = false; const stop = this.chaque(dt => { this.pr = this.prb ? .22 : max(0, this.pr - dt); if (f(dt, this.pr > 0)) { stop(); this.geste = null; this.prb = false; if (!OISIF.test(nom)) this.oeuvre = 1; ok(); } }); this.geste = { act: { nom, ic, tenu: 1 }, agis: () => { }, touche: () => { }, ...o }; }); }
  presse(b) { this.appuie = b ? 1 : 0; if (!b) this.meme = null; if (!this.geste?.act?.tenu) { this.prb = false; return; } this.prb = b; if (b) this.pr = .22; }
  /** Un doigt sur l'image. seul : seul le bouton compte, le doigt sert à regarder. */
  appui(x, y, b) { if (this.geste?.seul && matchMedia('(pointer: coarse)').matches) return; if (document.pointerLockElement) this.bouton(b); else this.presse(b); }
  /** Le sceau, dès qu'on pose le doigt dessus : un coup d'outil part tout de suite. Le clic qui arrive au relâchement ne compte plus. */
  bouton(b) { this.presse(b); clearTimeout(this.tdj); if (!b) { this.tdj = setTimeout(() => { this.deja = 0; }, 350); return; } this.deja = 0; if (this.ui.occupe) return; const g = this.geste; if (g ? !g.act?.tenu && !g.seul : this.travail?.direct?.(this.visee)) { this.deja = 1; this.agis(); } }
  clic() { if (this.deja) { this.deja = 0; return; } this.agis(); }
  /** Un battement de paupières : fn change le monde pendant qu'on ne voit rien. */
  async cligne(fn) { this.clin = 1; this.ui.bat(true); await this.attend(.17); await fn?.(); await this.attend(.06); this.ui.bat(false); this.clin = 0; }
  /** Choix par le geste : quelques boutons de bois en bas ; avec deux, on peut aussi toucher le côté voulu. L = [{ nom, cle }] */
  parmi(L, txt) { this.clos(); if (txt) this.but(txt); return this.p(ok => { const fin = c => { this.geste = null; this.ui.rang(null); this.J.son('clic'); ok(c); }; this.ui.rang(L, fin); this.geste = { act: null, agis: () => { }, touche: x => { if (L.length === 2) fin(L[x < innerWidth / 2 ? 0 : 1].cle); } }; }); }
  /** Une phrase d'aide qui reste jusqu'à ce que le geste soit fait. */
  async lecon(k, txt, n = 1) { const a = this.ui.aides, v = () => [k].flat().reduce((s, q) => s + (a[q] || 0), 0); if (v() >= n) return; this.ui.lecon(txt); try { await this.quand(() => v() >= n); await this.attend(.6); } catch { } this.ui.lecon(null); }
  vise() { const m = this.Ma, ag = !!this.geste; if (ag !== this.ag) { this.ag = ag; this.ui.z.classList.toggle('agit', ag); } if (ag) { this.visee = null; this.ui.action(this.ui.occupe ? null : this.geste.act || null, () => this.clic()); return; } let b = null, bs = 9; if (!this.ui.occupe && !m.fixe) { const d = m.dir; for (const c of this.cib) { if (c.si && !c.si()) continue; const p = this.centre(c), dx = p[0] - m.x, dz = p[2] - m.z, h = hypot(dx, dz); if (h > c.r + .75) continue; const l = hypot(d[0], d[2]) || 1, a = h < .7 ? 0 : Math.acos(clamp((dx * d[0] + dz * d[2]) / (h * l), -1, 1)); const g = c.large?.(); if (a > 1.15 && !g) continue; const s = (g ? .2 : a * 1.3) + h * .3; if (s < bs) { bs = s; b = c; } } } if (b !== this.visee) { this.visee = b; } this.ui.action(b ? { nom: b.nom, ic: b.ic } : null, () => this.clic()); }
  /** Bouton d'action, touche E, ou clic au centre. */
  agis() { if (this.ui.occupe) return this.ui.suite(); if (this.geste) return this.geste.agis?.(); const c = this.visee; if (!c) return; this.Ma.arrete(); const p = this.centre(c); this.Ma.regarde(p[0], c.qui ? c.qui.tete - .1 : p[1], p[2], .6, 6); this.visee = null; c.fn(); }
  /** Un doigt (ou un clic) sur l'image. */
  touche(x, y, type) {
    if (this.deja) { this.deja = 0; return; }
    if (this.geste?.touche) return this.geste.touche(x, y); if (this.ui.occupe) return this.ui.suite(); const m = this.Ma; if (m.fixe) return; if (type === 'mouse') { if (document.pointerLockElement) return this.agis(); }
    const C = this.M.P.camera, w = innerWidth, h = innerHeight; let b = null, bd = 1e9; for (const c of this.cib) { if (c.si && !c.si()) continue; const p = this.centre(c), v = this.v2.set(...p); const d = v.distanceTo(C.position); if (d > 90) continue; v.project(C); if (v.z > 1) continue; const px = (v.x * .5 + .5) * w, py = (.5 - v.y * .5) * h, r = max(46, (c.qui ? 1.0 : .5) / d / Math.tan(C.fov * PI / 360) * h * .5), q = hypot((x - px), (y - py) * (c.qui ? .62 : 1)); if (q < r && q / r + d * .004 < bd) { bd = q / r + d * .004; b = c; } }
    if (!b && this.but_?.ou && this.ui.surMain?.(x, y)) { const o = this.but_.ou, p = this.lieu(o), c = this.cib.find(c => c.qui === o || c.chose === o || c.ou === o); if (c) b = c; else { m.vers(p[0], p[2]); this.ui.aide('toucher'); return; } }
    if (b) { const p = this.centre(b); this.J.son('clic'); if (hypot(p[0] - m.x, p[2] - m.z) <= b.r + .5) { this.visee = b; this.agis(); } else { m.vers(p[0], p[2], { r: b.r * .82, fin: () => { if (this.cib.includes(b)) { this.visee = b; this.agis(); } } }); this.ui.aide('toucher'); } return; }
    if (type === 'mouse') { m.saisit(); if (!m.sansPrise) return; } const q = this.solVise(x, y); if (q && this.solTouche?.(q)) { this.ui.pas?.(x, y); this.ui.aide('toucher'); return; } if (q && m.vers(q[0], q[1])) { this.ui.pas?.(x, y); this.ui.aide('toucher'); }
  }
  /** Point du sol sous le doigt. */
  solVise(x, y) { const C = this.M.P.camera, d = this.v2.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2, .5).unproject(C).sub(C.position).normalize(), o = C.position, m = this.Ma; if (d.y > -.012) { if (d.y > .25) return null; const l = 26; return m.abord(o.x + d.x * l, o.z + d.z * l, 0, 9); } let t = 0, g = 0; for (let i = 0; i < 90; i++) { t += max(.12, (o.y + d.y * t - g) * .5); const X = o.x + d.x * t, Z = o.z + d.z * t; g = m.hauteur(X, Z); if (o.y + d.y * t <= g + .03) break; if (t > 70) break; } t = min(t, 45); return [o.x + d.x * t, o.z + d.z * t]; }
}
