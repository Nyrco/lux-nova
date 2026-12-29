import { Monde } from './game/monde.js';
import { reglages, nuage, mesure, recits } from './game/sauve.js';
import { G } from './gfx/pipeline.js';
import { h, put, say, polices, calme } from './ui/dom.js';
import { Parchemin, matieres } from './ui/parchemin.js';
import { Etat, neuf } from './recit/etat.js';
import { Marche } from './recit/marche.js';
import { Recit } from './recit/moteur.js';
import { CHAPITRES, NOTES } from './recit/chapitres.js';
import { Son } from './audio/son.js';
import { clamp } from './core/util.js';
import { reseau } from './core/reseau.js';
const { min, max, round } = Math, $id = i => document.getElementById(i), pause = ms => new Promise(r => setTimeout(r, ms));

/** Finesses d'image, de la plus riche à la plus sobre. Après une coupure on descend d'un cran, et on s'en souvient. */
const CRANS = ['haute', 'moyenne', 'basse', 'legere', 'minime'];
/** Ce que l'appareil sait faire. Un seul contexte d'essai, rendu aussitôt. */
const puce = (() => { const o = { ok: false, nom: '' }; try { const g = document.createElement('canvas').getContext('webgl2'); if (g) { o.ok = true; const e = g.getExtension('WEBGL_debug_renderer_info'); o.nom = String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)); o.tex = g.getParameter(g.MAX_TEXTURE_SIZE); o.unites = g.getParameter(g.MAX_TEXTURE_IMAGE_UNITS); g.getExtension('WEBGL_lose_context')?.loseContext(); } } catch { } return o; })();
const mobile = () => matchMedia('(pointer: coarse)').matches && min(screen.width, screen.height) < 900;
/** Choisit une finesse d'image selon l'appareil. Un téléphone partage sa mémoire graphique avec l'application qui montre la page : il reçoit toujours une version légère. */
function qualite() {
  const u = new URLSearchParams(location.search).get('q'); if (u) return u; const g = puce.nom, mem = navigator.deviceMemory || 8; let q = reglages.v.qualite;
  if (!q) q = mobile() ? 'legere' : /swiftshader|llvmpipe|software|basic render/i.test(g) ? 'basse' : /intel/i.test(g) && !/arc/i.test(g) ? 'moyenne' : mem < 4 ? 'basse' : 'haute';
  const p = reglages.v.palier; return p && CRANS.indexOf(p) > CRANS.indexOf(q) ? p : q;
}

class Jeu {
  constructor() { this.etat = 'charge'; this.t = 0; this.qnom = qualite(); this.pc = !mobile(); this.v = 1; this.reglages = reglages; }
  async demarre(chaud) {
    if (!puce.ok) { say($id('etape'), 'Ce navigateur ne sait pas afficher la 3D (WebGL 2). Essayez avec une version récente de Chrome, Firefox, Safari ou Edge.'); return; }
    matieres(); const pol = polices(), fait = document.querySelector('#charge .fait'), avance = f => { fait.style.strokeDashoffset = 100 - 100 * f; }, nu = nuage.ouvre(); this.son_ = new Son(reglages.v); this.ui = new Parchemin(this); this.Ma = new Marche(this);
    const sv = this.garde = chaud?.s ? { s: chaud.s } : recits.charge(); this.S = new Etat(sv ? sv.s : neuf()); await this.moteur(this.S.s.par, (f, t) => { avance(f); if (t) say($id('etape'), t); }); await pol; this.ecouteurs();
    window.claude?.hot?.snapshot?.(() => this.R ? { s: JSON.parse(this.R.snap) } : {}); this.titre(); $id('charge').classList.add('parti'); setTimeout(() => $id('charge').remove(), 1000); requestAnimationFrame(t => this.boucle(t)); window.__ready = true; if (chaud?.s) this.entre(false);
    else nu.then(neuf_ => { if (neuf_ && this.etat === 'titre' && !this.part) { this.garde = recits.charge(); if (this.garde) this.titre(); } });
  }
  ecouteurs() {
    addEventListener('resize', () => { if (!this.eteint && !this.renait) { this.M.resize(); this.champ(); } }); addEventListener('pointerdown', () => this.son_.reveille(), { capture: true }); addEventListener('keydown', () => this.son_.reveille(), { capture: true });
    document.addEventListener('visibilitychange', () => { clearTimeout(this.tv); if (document.hidden) { this.garder(true); this.son_.dort(true); this.tv = setTimeout(() => { if (document.hidden) this.eteindre(); }, 60000); } else { this.t0 = 0; this.son_.dort(false); this.rallumer(); } }); addEventListener('pagehide', () => { this.garder(true); this.eteindre(); }); addEventListener('pageshow', () => this.rallumer());
  }

  // ── Moteur graphique : l'allumer, le rendre, le rallumer ────────────────────
  /** Monte le monde sur une toile neuve. Si la carte graphique lâche pendant le chargement, on recommence un cran plus bas. */
  async moteur(par, pas) {
    for (let n = 0; ; n++) {
      const v = $id('c'), c = v.cloneNode(false); v.replaceWith(c); this.perdu = false; c.addEventListener('webglcontextlost', e => { e.preventDefault(); this.coupure(c); }); this.Ma.ecoute(c);
      try { this.M = new Monde(c, this.qnom); this.toileM = c; await this.M.init({ ...par }, pas); this.M.cam.enabled = false; this.M.P.camera.near = .12; this.champ(); if (!this.perdu) { this.eteint = false; this.Ma.cache.clear(); return; } } catch (e) { if (n > 2 || !this.perdu && this.M?.toile === c) throw e; }
      this.M?.eteint(); if (n > 2) throw new Error('la carte graphique de cet appareil refuse l’image.'); this.descendre(); await pause(500);
    }
  }
  descendre() { const i = CRANS.indexOf(this.qnom); this.qnom = CRANS[min(CRANS.length - 1, mobile() ? max(3, i + 1) : i + 1)]; reglages.set('palier', this.qnom); }
  /** L'appareil vient de reprendre la carte graphique : l'image est perdue. On garde la partie et on redessine, plus léger. */
  coupure(c) { if (this.eteint || this.perdu || c !== $id('c')) return; this.perdu = true; mesure.perte({ q: this.qnom, etat: this.etat, s: round(performance.now() / 1000) }); if (this.etat === 'charge') return; this.garder(true); this.descendre(); this.renaitre('L’image s’est interrompue. On la redessine, plus légère.'); }
  /** Rend la mémoire graphique quand on quitte le jeu ; sans cela c'est l'application autour qui peut tomber. */
  eteindre() { if (this.eteint || !this.M || this.etat === 'charge') return; this.eteint = true; this.arret = true; this.M.eteint(); }
  rallumer() { if (this.eteint && !this.renait && !document.hidden) this.renaitre('On rouvre le chantier.'); }
  async renaitre(txt) {
    if (this.renait) return; this.renait = true; this.arret = true; const A = $id('attente'), p = A.querySelector('p'); say(p, txt); put(A.querySelector('div')); A.hidden = false; this.Ma.lache(); this.R?.arrete(); this.ui.fermeCarnet(); if (this.R) { this.S.s = JSON.parse(this.R.snap); this.S.date(); } this.M.eteint(); await pause(120);
    try { await this.moteur(this.S.s.par, (f, t) => { if (t) say(p, t); }); A.hidden = true; this.renait = false; this.arret = false; this.t0 = 0; if (this.R) { this.fige(); this.R.joue(); } else this.titre(); if (this.eteint) this.rallumer(); }
    catch (e) { console.error(e); this.renait = false; say(p, 'L’appareil a coupé l’image. Votre partie est gardée. Fermez les autres applications, puis touchez le bouton.'); const b = h('button.taillebois', { type: 'button', onclick: () => this.renaitre('On rouvre le chantier.') }, 'Réessayer'); put(A.querySelector('div'), b); b.focus(); }
  }
  /** Champ de vision d'un homme qui marche. */
  champ() { const C = this.M.P.camera, a = innerWidth / innerHeight; C.fov = a >= 1 ? 60 : a > .62 ? 72 : 80; this.M.fov0 = C.fov + 1; C.updateProjectionMatrix(); }

  // ── Titre ──────────────────────────────────────────────────────────────────
  titre() {
    this.etat = 'titre'; this.part = false; const M = this.M, S = this.S, g = this.garde; this.ui.montre(false); $id('titre')?.remove(); this.fige(); const D = M.plan.D, bati = (M.vp['ch-murs'] || 0) > .3; M.lock = M.h = 6.62; M.jourFixe = 118; const p = bati ? [-6, 30, D.xC * .7, 9, 0] : [22, 10, -26, 6, -1]; this.vt = p; this.Ma.niv = null;
    const court = t => h('button.autre', { type: 'button', onclick: () => this.entre(true, true) }, t), E = h('section#titre', h('h1', 'Lux Nova'), h('div.seuil', h('p', g ? CHAPITRES[g.s.ch] ? `${CHAPITRES[g.s.ch].titre.rang} : ${CHAPITRES[g.s.ch].titre.nom}` : CHAPITRES.at(-1).fin?.seuil || 'La cathédrale est debout.' : 'En 1163, on vous confie une cathédrale. Il n’y a encore qu’un pré.'), h('button.taillebois.entrer', { type: 'button', onclick: () => this.entre(false) }, g ? 'Reprendre le chantier' : 'Entrer sur le chantier'), g ? h('button.autre', { type: 'button', onclick: e => { if (e.target.dataset.sur) this.entre(true); else { e.target.dataset.sur = 1; say(e.target, 'Oui, depuis le premier jour'); e.target.after(court('Oui, mais en passant l’intro')); } } }, 'Recommencer depuis le début') : court('Passer l’intro et creuser'))); document.body.append(E); if (matchMedia('(pointer: fine)').matches) E.querySelector('.entrer').focus({ preventScroll: true, focusVisible: false });
  }
  /** neuve : une partie neuve ; court : sans l'introduction, bêche en main. */
  async entre(neuve, court) {
    if (this.part) return; this.part = true; this.son('page'); this.ui.voile(true); await pause(calme() ? 60 : 720); $id('titre')?.remove(); if (neuve || !this.garde) this.S.s = neuf(); if (court) CHAPITRES[0].intro(this.S.s); this.S.date(); this.M.jourFixe = null; this.etat = 'jeu'; this.ui.montre(true); this.Ma.actif = true; const R = this.R = new Recit(this, this.S, CHAPITRES, NOTES); R.joue();
  }
  async quitter() { this.garder(true); this.ui.voile(true); await pause(700); this.R?.arrete(); this.R?.menage(); this.S.s = JSON.parse(this.R.snap); this.R = null; this.Ma.actif = false; this.Ma.fixe = null; this.M.C.moi = this.M.C.vie = null; this.garde = recits.charge(); this.titre(); this.ui.voile(false); }
  /** Bâtit ce qu'il faut pour un chapitre (l'écran est voilé). */
  async prepare(ids) { const M = this.M, manque = ids.filter(i => !M.B.by[i]); if (!manque.length) return; const A = $id('attente'); say(A.querySelector('p'), 'On taille les pierres.'); put(A.querySelector('div')); const t = setTimeout(() => { A.hidden = false; }, 700); this.arret = true; await M.etend(manque); this.S.s.par.ouvrages = [...new Set([...(this.S.s.par.ouvrages || []), ...ids])]; this.Ma.cache.clear(); clearTimeout(t); A.hidden = true; this.arret = false; this.t0 = 0; }
  /** Refait l'édifice quand le maître en change les mesures (l'écran est voilé). */
  async rebatit(par) { const s = this.S.s; Object.assign(s.par, par); this.arret = true; await this.M.batir({ ...s.par }); this.Ma.cache.clear(); this.arret = false; this.t0 = 0; }
  /** Met le monde d'accord avec l'état, d'un coup. */
  fige() { const M = this.M, S = this.S; for (let i = 0; i < 14; i++) M.ciel(.25, S, 1); M.chantier(.05, S, 1, true); if (M.P.q.leger) M.B.serre(); M.lod(true); this.net = 3; }
  respire() { return new Promise(r => setTimeout(r, 30)); }
  garder(vite) { if (this.R) recits.garde(this.R.snap, vite); }
  panne(e) { const A = $id('attente'); say(A.querySelector('p'), 'Quelque chose s’est mal passé dans cette scène. On la reprend.'); put(A.querySelector('div'), h('button.taillebois', { type: 'button', onclick: () => { A.hidden = true; this.R.relance(); } }, 'Reprendre la scène')); A.hidden = false; mesure.note({ panne: String(e?.stack || e).slice(0, 400) }); }

  // ── Son ────────────────────────────────────────────────────────────────────
  get partie() { return this.etat === 'jeu'; }
  son(n, P) { this.son_.joue(n, P); }
  voix(A, txt) { this.son_.parole?.(A, txt); }
  regle(k, v) { reglages.set(k, v); this.son_.regle({ [k]: v }); }

  // ── Boucle ─────────────────────────────────────────────────────────────────
  /** Sur ordinateur, au moins 12,9 ms entre deux images : 60 par seconde sur un écran de 60, 120 ou 240 Hz, 72 sur 144, 55 sur 165. Sans cela, la carte graphique tourne à fond pour rien, chauffe et grésille. */
  boucle(t) { requestAnimationFrame(t => this.boucle(t)); if (this.arret) { this.t0 = 0; return; } if (!this.t0) { this.t0 = t; return; } const br = (t - this.t0) / 1000; if (br < .0129 && this.pc) { this.saut = (this.saut || 0) + 1; return; } this.t0 = t; if (br > 2) return; this.image(min(.1, br)); this.regle_(br); }
  image(dt) {
    const M = this.M, S = this.S, jeu = this.etat === 'jeu'; this.t += dt; M.ciel(dt, S, 1); if (jeu) { this.R.maj(dt); this.Ma.maj(dt); } else { const [x, z, tx, ty, tz] = this.vt, C = M.P.camera, y = M.C.ground(x, z) + 1.64, b = Math.sin(this.t * .10) * .7; C.position.set(x + b, y, z); C.lookAt(tx, ty, tz); C.updateMatrixWorld(); const g = M.cam; g.c.x = g.g.x = x; g.c.y = g.g.y = y; g.c.z = g.g.z = z; g.c.d = 12; this.Ma.x = x; this.Ma.z = z; this.Ma.y = y - 1.64; this.Ma.a = Math.atan2(-(tx - x), -(tz - z)); }
    M.chantier(dt, S, 1); M.focus(this.Ma.foyer()); if (this.net) { this.net--; if (!this.net) M.P.settle(1); } M.render(dt); this.son_.maj(dt, this);
  }
  /** Note de temps en temps comment l'appareil s'en sort. */
  releve() { const i = this.M.P.renderer.info; mesure.note({ puce: puce.nom, tex: puce.tex, unites: puce.unites, memoire: navigator.deviceMemory || 0, coeurs: navigator.hardwareConcurrency || 0, ecran: [innerWidth, innerHeight, round(devicePixelRatio * 100) / 100], q: this.qnom, etat: this.etat, ch: this.S.s.ch, sc: this.S.s.sc, ms: round(this.ms || 0), res: round(this.M.P.resScale * 100) / 100, dessins: i.render.calls, tri: round(i.render.triangles / 1000), min: round(performance.now() / 60000) }); }
  /** Résolution dynamique : garde l'image fluide. */
  regle_(br) { if ((this.tm = (this.tm || 0) + br) > (this.releves ? 60 : 12)) { this.tm = 0; this.releves = 1; this.releve(); } const r = this.fps || (this.fps = { n: 0, t: 0, a: 0 }); if (br > .5) return; r.n++; r.t += br; if (r.t < 1.2) return; const ms = r.t / r.n * 1000, aise = ms < 17.6 || this.saut > r.n * .8; r.n = r.t = this.saut = 0; this.ms = ms; const P = this.M.P; let s = P.resScale; if (this.qnom === 'legere' && !this.M.fin && s === 1 && devicePixelRatio > 1.6 && !reglages.v.palier && (navigator.deviceMemory || 0) >= 6) { this.vif = ms < 11.5 ? (this.vif || 0) + 1 : 0; if (this.vif > 7) { this.vif = 0; this.M.affine(); this.champ(); r.a = 0; return; } } if (ms > 26 && s > .5) s = max(.5, s * (ms > 40 ? .82 : .92)); else if (aise && s < 1 && ++r.a > 5) { s = min(1, s * 1.05); r.a = 0; } if (s !== P.resScale) { P.resScale = s; P.applyScale(); r.a = 0; const h = this.M.herbe; h?.regle(h.plein * max(.4, s)); } }
}
/** Le réseau a coupé pendant qu'on charge : on le dit là où le joueur regarde, avec de quoi réessayer. */
reseau.dit = encore => { document.querySelector('.coupure')?.remove(); const o = $id('charge') || $id('attente'); if (encore && o) o.append(h('div.coupure', h('p', 'Le réseau ne répond plus. Le chantier attend qu’il revienne.'), h('button.taillebois', { type: 'button', onclick: encore }, 'Réessayer'))); };
const J = window.jeu = new Jeu(); window.panne?.(null); let parti = 0; const ouvrir = d => { if (parti++) return; J.demarre(d || {}).catch(e => { console.error(e); reseau.dit(null); window.panne?.('Le chantier n’a pas pu ouvrir. Votre partie est gardée.'); }); };
const chaud = window.claude?.hot; if (chaud?.ready) { chaud.ready(ouvrir); setTimeout(ouvrir, 5000); } else ouvrir(chaud?.data);
