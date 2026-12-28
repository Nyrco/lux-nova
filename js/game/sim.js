import { TRADES, T, MATS, K, SHOPS, TECHS, KINDS, NEEDS, ORDER, kindOf, zoneOf, titleOf, TRAITS, NOMS, LIEUX, EVEQUES, PACES, MODES, MOIS } from './data.js';
import { EVENTS } from './events.js';
import { clamp, lerp, smooth } from '../core/util.js';
const { min, max, floor, round, abs, cos, PI, ceil } = Math;

// Le chantier comme une horloge : saisons, métiers, charrois, mortier qui prend, trésor qui fond.
// L'état (this.s) est un objet simple, sérialisable ; le temps se compte en années.
export const T0 = 1163.27;
export const STONE_START = .205, STONE_END = .862; // de la mi-mars à la Saint-Martin

export class Sim {
  constructor(o, info) {
    this.info = info; this.lis = []; if (o.s) { this.s = o.s; this.fresh(); return; }
    const m = MODES[o.mode] || MODES.compagnon, rich = o.mode === 'contemplation';
    this.s = { v: 1, seed: (o.seed ?? 1163) >>> 0, rs: (o.seed ?? 1163) >>> 0, mode: o.mode || 'compagnon', nom: o.nom || 'Notre-Dame', ville: o.ville || 'Aubeval', par: { H: 30, naveD: 2, fleche: true, fleches: false, verre: 'bleu', ...(o.par || {}) }, mark: o.mark || null,
      t: T0, or: rich ? 4000 : o.mode === 'maitre' ? 760 : 980, ferveur: 58, renom: 12, foi: 0, staff: Object.fromEntries(T.map(k => [k, 0])), want: Object.fromEntries(T.map(k => [k, 0])), stock: Object.fromEntries(K.map(k => [k, 0])), cde: Object.fromEntries(K.map(k => [k, 2])), auto: m.auto, teams: 5,
      shops: { loge: 1 }, tech: {}, etude: null, works: {}, pace: 1, maitre: null, maitres: [], eveque: EVEQUES[0], ev: { next: T0 + 1.15, seen: {}, q: [], real: 0 }, now: null, log: [], comptes: [], an: null, stats: { morts: 0, depense: 0, recette: 0, voutes: 0, chutes: 0, m3: 0 }, flags: {}, boost: [], fini: 0 };
    Object.assign(this.s.staff, { manoeuvres: 16, macons: 8, tailleurs: 6, charpentiers: 3, forgerons: 1 }); Object.assign(this.s.want, this.s.staff); Object.assign(this.s.stock, { pierre: 240, taille: 40, chaux: 26, bois: 48, fer: 1.4 });
    this.s.eveque = EVEQUES[floor(this.rnd() * EVEQUES.length)]; this.s.maitre = o.maitre || this.candidat(); if (o.maitreNom) this.s.maitre.nom = o.maitreNom; this.s.maitre.depuis = T0; this.s.an = this.compte0(1163); for (const id of this.ids()) this.s.works[id] = { p: 0, d: 0, st: 0, q: 0, art: 0, cure: 0, prio: 1 }; this.fresh();
  }
  // ── Outils ────────────────────────────────────────────────────────────────
  rnd() { let a = this.s.rs = (this.s.rs + 0x6D2B79F5) >>> 0; a = Math.imul(a ^ a >>> 15, a | 1); a ^= a + Math.imul(a ^ a >>> 7, a | 61); return ((a ^ a >>> 14) >>> 0) / 4294967296; }
  pick(a) { return a[floor(this.rnd() * a.length)]; }
  on(f) { this.lis.push(f); return this; }
  emit(k, d) { for (const f of this.lis) f(k, d); }
  note(txt, k = 'info') { this.s.log.push({ t: this.s.t, txt, k }); if (this.s.log.length > 160) this.s.log.splice(0, this.s.log.length - 160); this.emit('note', { txt, k }); }
  /** Ouvrages prévus par le parti choisi. */
  ids() { const p = this.s.par; return ORDER.filter(id => this.info[id] && (id !== 'fleche' || p.fleche) && (!/flec[NS]$/.test(id) || p.fleches)); }
  fresh() { this.L = this.ids(); this.all = this.L.reduce((s, id) => s + this.poids(id), 0); this.flow = { gages: 0, achats: 0, rente: 0, dons: 0, taille: 0 }; this.why = {}; this.alloc = {}; }
  poids(id) { const i = this.info[id], k = KINDS[kindOf(id)]; return k.w ? i.vol * 2.2 : k.g ? i.verre * .9 : max(i.vol, k.min || 0); }
  /** Édifice achevé, montré à l'accueil. */
  static termine(info, par) { const S = new Sim({ mode: 'contemplation', seed: 1163, par }, info), s = S.s; s.t = 1206.40; for (const id of S.L) Object.assign(s.works[id], { p: 1, d: 1, st: 2, q: .95, art: .92, cure: 1, strike: 1 }); for (const k of T) s.staff[k] = s.want[k] = 0; for (const k of K) s.stock[k] = 0; s.shops = {}; s.teams = 1; s.flags = { sacre: 1182, laby: 1200 }; s.fini = s.t; S.bel = 1; return S; }
  // ── Gestes du maître ──────────────────────────────────────────────────────
  /** Axe tracé au soleil levant ; écart en degrés. */
  axe(d) { this.s.flags.axe = d; if (d < 1) { this.add('ferveur', 3); this.add('renom', 1); } else if (d < 3) this.add('ferveur', 1); this.note(d < 1 ? 'L’axe est tracé, droit sur le soleil levant.' : `L’axe est tracé, à ${d < 3 ? 'peu de chose' : round(d) + ' degrés'} du soleil levant.`, 'work'); }
  /** Première pierre posée de niveau en n coups. */
  niveau(n) { const b = clamp((10 - n) / 40, 0, .1); for (const id of this.L) if (/^ch-(fond|murs)$/.test(id)) this.s.works[id].q = clamp(this.s.works[id].q + b, 0, 1); this.s.flags.niveau = n; if (n <= 6) this.add('ferveur', 2); }
  /** Clef posée par le maître, précision 0..1. */
  clef(id, pr) { const w = this.s.works[id]; if (!w) return; w.q = clamp(w.q + (pr - .5) * .12, 0, 1); w.art = clamp(w.art + (pr - .5) * .08, 0, 1); this.add('ferveur', 1 + 3 * pr); this.note(`${titleOf(id)} : la clef est posée. ${pr > .9 ? 'Le maître l’a descendue lui-même, sans un heurt.' : 'Les ogives se serrent.'}`, 'good'); }
  static load(json, info) { return new Sim({ s: typeof json === 'string' ? JSON.parse(json) : json }, info); }
  save() { return JSON.stringify(this.s); }
  /** Réserves visées, gardées dans l'état : une partie reprise suit exactement le même cours. */
  get C() { return this.s.C; }

  // ── Calendrier ────────────────────────────────────────────────────────────
  get an() { return floor(this.s.t); }
  get f() { return this.s.t - floor(this.s.t); }
  /** Rigueur de l'hiver de l'année, -1..1 (déterministe). */
  rude(y = floor(this.s.t + .3)) { let a = Math.imul(y ^ this.s.seed, 0x9E3779B1) >>> 0; a = Math.imul(a ^ a >>> 15, 0x85EBCA6B) >>> 0; return ((a >>> 8) % 1000) / 500 - 1; }
  /** Le mortier peut-il prendre ? 0 = gel, 1 = belle saison. */
  belle(t = this.s.t) { const f = t - floor(t), r = this.rude(floor(t + .3)) * .022, a = STONE_START + r, b = STONE_END - r; return min(smooth(a - .012, a + .018, f), 1 - smooth(b - .018, b + .012, f)); }
  date() { const d = floor(this.f * 365.25), m = min(11, floor(this.f * 12)); return { jour: max(1, floor(d - m * 30.44) + 1), mois: MOIS[m], an: this.an }; }
  // ── État des ouvrages ─────────────────────────────────────────────────────
  /** Peut-on ouvrir cet ouvrage ? { ok, txt } */
  peut(id) {
    const s = this.s, w = s.works[id], k = KINDS[kindOf(id)]; if (!w) return { ok: false, txt: '' }; if (w.st) return { ok: false, txt: 'Déjà ouvert' };
    for (const [d, p, , strike] of NEEDS[id]) { const o = s.works[d]; if (!o) continue; if (o.p < p) return { ok: false, txt: p >= 1 ? `Attend : ${titleOf(d)}` : `Attend l’avancée : ${titleOf(d)}` , dep: d }; if (strike && !o.strike) return { ok: false, txt: `Il faut d’abord décintrer : ${titleOf(d)}`, dep: d }; }
    if (k.shop && !(s.shops[k.shop] >= 1)) return { ok: false, txt: `Il manque l’atelier : ${SHOPS[k.shop].nom}`, shop: k.shop }; if (k.tech && !s.tech[k.tech]) return { ok: false, txt: `Savoir à apprendre : ${TECHS[k.tech].nom}`, tech: k.tech }; if (k.cintre && !(s.shops.charpente >= 1)) return { ok: false, txt: `Il manque l’atelier : ${SHOPS.charpente.nom}`, shop: 'charpente' }; if (kindOf(id) === 'char' && !(s.shops.charpente >= 1)) return { ok: false, txt: `Il manque l’atelier : ${SHOPS.charpente.nom}`, shop: 'charpente' };
    if (k.or && s.or < k.or) return { ok: false, txt: `Le bronze coûte ${k.or} livres` }; return { ok: true, txt: '' };
  }
  /** Plafond d'avancement imposé par les ouvrages porteurs. */
  plafond(id) { let c = 1; const S = this.s.works; for (const [d, p, k] of NEEDS[id]) { const o = S[d]; if (!o || o.p >= 1) continue; c = min(c, k * (p < 1 ? .25 + .75 * clamp((o.p - p) / (1 - p)) : 0)); } return c; }
  open(id) { const r = this.peut(id); if (!r.ok) return r; const s = this.s, w = s.works[id], k = KINDS[kindOf(id)]; w.st = 1; w.t0 = s.t; if (k.or) { this.pay(k.or, 'achats'); } this.note(`${titleOf(id)} : le chantier est ouvert.`, 'work'); this.emit('open', id); return r; }
  prio(id, v) { this.s.works[id].prio = v; }
  /** Retire les cintres d'une voûte. adresse : 0..1, tour de main du joueur. */
  strike(id, adresse = .6) {
    const s = this.s, w = s.works[id]; if (!w || w.p < 1 || w.strike) return null; const arcs = s.works[zoneOf(id) + '-arcs'], epaule = zoneOf(id) === 'tr' ? 1 : arcs ? (arcs.p >= 1 ? 1 : 0) : 1; const vert = 1 - clamp(w.cure); let r = vert * .85 + (.80 - w.q) * .9 + (epaule ? -.05 : .4) + (.55 - adresse) * .30; if (s.tech.voutains) r -= .08; if (s.maitre.trait === 'geometre') r -= .08; r = clamp(r, 0, .95) * MODES[s.mode].danger; const fall = this.rnd() < r; w.strike = 1; s.stock.bois = min(MATS.bois.max, s.stock.bois + this.info[id].vol * .35);
    if (fall) { w.strike = 0; w.p = .34; w.cure = 0; w.st = 1; w.q = .7; s.stats.chutes++; const n = 1 + floor(this.rnd() * 5); this.mort(n, 'l’effondrement de la voûte'); this.add('ferveur', -11); this.add('renom', -5); this.note(`La voûte s’effondre avec ses cintres. ${n > 1 ? n + ' morts' : 'Un mort'}. Le mortier était trop vert.`, 'bad'); this.emit('collapse', { id, n }); return { fall, r }; }
    s.stats.voutes++; w.solid = clamp(w.q + (adresse - .5) * .08 - vert * .2, 0, 1); this.add('ferveur', 5); this.add('renom', 3); this.note(`${titleOf(id)} : les cintres descendent, la pierre se tient seule.`, 'good'); this.emit('strike', { id }); return { fall, r };
  }
  // ── Personnes ─────────────────────────────────────────────────────────────
  candidat(old = false) { const s = this.s; let nom; for (let i = 0; i < 30; i++) { nom = this.pick(NOMS) + ' ' + this.pick(LIEUX); if (!s.maitres.some(m => m.nom === nom) && s.maitre?.nom !== nom) break; } return { nom, age: 30 + floor(this.rnd() * (old ? 14 : 8)), trait: this.pick(Object.keys(TRAITS)), depuis: s.t }; }
  avail(k) { const s = this.s, r = s.renom, f = s.ferveur, b = { manoeuvres: 34 + f * .9, macons: 12 + r * .62, tailleurs: 12 + r * .5, charpentiers: 7 + r * .24, forgerons: 2 + r * .05, couvreurs: 4 + r * .12, verriers: 3 + r * .1, imagiers: 2 + r * .09 }[k]; return floor(b); }
  hire(k, n) { this.s.want[k] = clamp(round(n), 0, this.avail(k)); }
  get total() { return T.reduce((a, k) => a + this.s.staff[k], 0); }
  get lits() { return 60 + (this.s.shops.hotel >= 1 ? 90 : 0); }
  mort(n, cause) { this.s.stats.morts += n; this.s.flags.mortCause = cause; const k = this.pick(['macons', 'manoeuvres', 'manoeuvres', 'charpentiers']); this.s.staff[k] = max(0, this.s.staff[k] - min(n, 2)); }
  add(k, v) { const s = this.s; if (k === 'or') { if (v > 0) this.gain(v, 'dons'); else this.pay(-v, 'divers'); return; } s[k] = clamp(s[k] + v, 0, 100); }
  pay(v, k = 'achats') { const s = this.s; s.or -= v; s.stats.depense += v; if (s.an) s.an[k] = (s.an[k] || 0) + v; }
  gain(v, k = 'rente') { const s = this.s; s.or += v; s.stats.recette += v; if (s.an) s.an[k] = (s.an[k] || 0) + v; }
  compte0(an) { return { an, rente: 0, offrandes: 0, dons: 0, gages: 0, achats: 0, charroi: 0, divers: 0, fin: 0 }; }
  build(id) { const s = this.s, q = SHOPS[id], c = this.prixShop(id); if (s.shops[id] != null) return { ok: false, txt: 'Déjà bâti' }; if (q.apres && !(s.shops[q.apres] >= 1)) return { ok: false, txt: `Après : ${SHOPS[q.apres].nom}` }; if (s.or < c) return { ok: false, txt: `Il faut ${c} livres` }; if (s.stock.bois < q.bois) return { ok: false, txt: `Il faut ${q.bois} m³ de chêne` }; this.pay(c, 'divers'); s.stock.bois -= q.bois; s.shops[id] = .001; this.note(`On bâtit : ${q.nom}.`, 'work'); this.emit('shop', id); return { ok: true }; }
  prixShop(id) { return round(SHOPS[id].cout * (this.s.maitre.trait === 'econome' ? .86 : 1)); }
  study(id) { const s = this.s, q = TECHS[id]; if (s.tech[id]) return { ok: false, txt: 'Déjà connu' }; if (s.etude) return { ok: false, txt: 'Un compagnon est déjà en route' }; if (q.apres && !s.tech[q.apres] && !(s.shops[q.apres] >= 1)) return { ok: false, txt: `Après : ${(TECHS[q.apres] || SHOPS[q.apres]).nom}` }; if (s.or < q.cout) return { ok: false, txt: `Il faut ${q.cout} livres` }; this.pay(q.cout, 'divers'); s.etude = { id, t0: s.t, fin: s.t + q.an }; this.note(id === 'chauffe' ? 'On clôt la loge de claies et de torchis.' : `Un compagnon part pour ${q.ou}, une planche de cire dans son sac.`, 'work'); return { ok: true }; }
  quete() { const s = this.s; if (!this.queteOk()) return { ok: false }; s.flags.quete = s.t; const v = round((70 + s.ferveur * 1.9 + s.renom * .8) * MODES[s.mode].rente * (.8 + this.rnd() * .4)); this.gain(v, 'dons'); this.add('ferveur', -5); this.note(`Les chanoines promènent la châsse de village en village et rapportent ${v} livres.`, 'good'); this.emit('quete', v); return { ok: true, v }; }
  queteOk() { return this.s.t - (this.s.flags.quete ?? 1160) > 2.4; }
  emprunt() { const s = this.s; if (s.flags.dette) return { ok: false, txt: 'La première dette court encore' }; s.flags.dette = { v: 345, fin: s.t + 4 }; this.gain(300, 'dons'); this.note('Les Templiers prêtent 300 livres. Il faudra en rendre 345 dans quatre ans.', 'work'); return { ok: true }; }
  /** Décor peint : badigeon ocre à faux joints blancs, filets rouges, clefs dorées. */
  peindre() { const s = this.s, c = this.prixPeindre(); if (s.flags.peint || !(s.works['ch-vout']?.strike) || s.or < c) return { ok: false, txt: s.flags.peint ? 'Déjà peint' : !s.works['ch-vout']?.strike ? 'Il faut une voûte décintrée' : `Il faut ${c} livres` }; this.pay(c, 'divers'); s.flags.peint = s.t; for (const id of this.L) s.works[id].art = min(1, s.works[id].art + .12); this.add('ferveur', 6); this.add('renom', 5); this.note('Des peintres montent dans les hauteurs : ocre jaune, faux joints blancs, clefs dorées.', 'good'); this.emit('peint'); return { ok: true }; }
  prixPeindre() { return round(280 * this.cher / 10) * 10; }
  /** Fête du chantier : vin, viande, un jour chômé. */
  fete() { const s = this.s, c = round(6 + this.total * .16); if (s.or < c || s.t - (s.flags.fete ?? 1160) < .9) return { ok: false }; s.flags.fete = s.t; this.pay(c, 'divers'); this.add('ferveur', 6); s.boost.push({ k: .06, fin: s.t + .5 }); this.note(`Vin et viande pour tout le chantier (${c} livres). On chante tard à la loge.`, 'good'); return { ok: true }; }

  // ── Pas de temps ──────────────────────────────────────────────────────────
  step(dt, real = dt * 60) { if (this.s.now || this.s.fini) return; let n = ceil(dt / .008); const h = dt / n; for (let i = 0; i < n && !this.s.now; i++) this.tick(h, real / n); }
  tick(h, real) {
    const s = this.s, M = MODES[s.mode], y0 = floor(s.t); s.t += h; s.ev.real += real; const belle = this.belle(), f = this.f, tr = s.maitre.trait, P = PACES[s.pace]; this.bel = belle; const W = s.works, st = s.staff;
    // embauche et départs
    for (const k of T) { const w = min(s.want[k], this.avail(k)), d = w - st[k]; if (abs(d) > .001) { const v = (d > 0 ? 5 + w * 1.6 : 26) * h; if (d > 0 && s.or > -40) { const a = min(d, v); st[k] += a; this.pay(a * TRADES[k].gage * .08, 'gages'); } else if (d < 0) st[k] += max(d, -v); if (abs(w - st[k]) < .04) st[k] = w; } }
    // humeur du chantier et outillage
    let boost = 1; s.boost = s.boost.filter(b => b.fin > s.t); for (const b of s.boost) boost += b.k; const faim = s.or < 0 ? clamp(1 + s.or / 260, .35, 1) : 1, tasse = this.total > this.lits ? .86 : 1, elan = lerp(.86, 1.12, s.ferveur / 100) * boost * tasse * faim * (tr === 'meneur' ? 1.09 : 1), jour = 1 + .10 * cos((f - .47) * 2 * PI);
    const nf = (st.tailleurs + st.macons) / 17, forge = s.shops.forge >= 1 ? 1.18 : .92, outil = forge * lerp(.76, 1, clamp(st.forgerons / max(.5, nf)));
    // la loge
    const hivT = belle > .5 ? 1 : s.tech.chauffe ? 1 : .78; let vt = st.tailleurs * 10.4 * hivT * outil * elan * jour * P.v * (s.tech.gabarits ? 1.22 : 1) * h; s.tc = (s.tc ?? 0) - h; if (s.tc <= 0 || !s.C) { s.C = this.cibles(); s.tc = .04; } vt = min(vt, max(0, this.C.taille - s.stock.taille), max(0, s.stock.pierre - 6) / 1.1); this.avance = s.stock.taille > this.C.taille * .97; s.stock.taille += vt; s.stock.pierre -= vt * 1.1; if (s.shops.chaux >= 1) s.stock.chaux = min(MATS.chaux.max, s.stock.chaux + vt * .03); this.rate = this.rate || {}; this.rate.taille = lerp(this.rate.taille || 0, vt / h, .04);
    this.labour(h, { belle, elan, jour, outil, P, tr });
    // mortier qui prend
    for (const id of this.L) { const w = W[id]; if (w.p >= 1 && w.cure < 1) { const c = KINDS[kindOf(id)].cure; w.cure = c ? min(1, w.cure + h / c * (belle > .5 ? 1 : .45)) : 1; if (w.cure >= 1 && /vout$/.test(id)) { this.note(`${titleOf(id)} : le mortier a pris. On peut décintrer.`, 'good'); this.emit('cured', id); } } }
    // charroi
    this.haul(h, belle, tr);
    // ateliers, voyages
    for (const k in s.shops) if (s.shops[k] < 1) { s.shops[k] = min(1, s.shops[k] + h / SHOPS[k].an); if (s.shops[k] >= 1) { this.note(`${SHOPS[k].nom} : achevé.`, 'good'); this.emit('shopDone', k); } }
    if (s.etude && s.t >= s.etude.fin) { const id = s.etude.id; s.tech[id] = 1; s.etude = null; this.note(id === 'chauffe' ? 'La loge est close : on taillera tout l’hiver.' : `Le compagnon est revenu. Vous savez maintenant : ${TECHS[id].nom}.`, 'good'); this.emit('tech', id); }
    // trésor
    const wage = this.cher * T.reduce((a, k) => a + st[k] * TRADES[k].gage * (belle > .5 ? 1 : TRADES[k].hiver), 0); this.pay(wage * h, 'gages'); this.pay(s.teams * 8.5 * this.cher * h * (tr === 'econome' ? .86 : 1), 'charroi'); const rente = this.rente(), off = this.offrandes(); this.gain(rente * h, 'rente'); this.gain(off * h, 'offrandes');
    if (s.or < -90) { const v = clamp((-90 - s.or) / 260, 0, 1.6) * h; for (const k of T) if (st[k] > 1) { st[k] = max(1, st[k] * (1 - v)); if (s.want[k] > st[k] + 1) s.want[k] = ceil(st[k]); } if (s.teams > 2 && s.or < -200) s.teams = max(2, s.teams - (this.rnd() < h * 3 ? 1 : 0)); if (s.t - (s.flags.fuite ?? 1160) > 1.5) { s.flags.fuite = s.t; this.note('Faute de paie, des compagnons font leur paquet et quittent le chantier.', 'bad'); } }
    if (s.flags.dette && s.t > s.flags.dette.fin) { this.pay(s.flags.dette.v, 'divers'); this.note(`Les Templiers sont remboursés : ${s.flags.dette.v} livres.`, 'work'); s.flags.dette = null; }
    s.ferveur = clamp(s.ferveur + (48 - s.ferveur) * .055 * h + (s.or < 0 ? -9 * h : 0) + (tasse < 1 ? -4 * h : 0) - (s.pace === 2 ? 2.5 * h : 0), 0, 100);
    // accidents
    const haut = this.L.reduce((a, id) => a + (W[id].st && W[id].p < 1 ? (this.alloc[id] || 0) * clamp(this.haut(id) / 24, .1, 1.6) : 0), 0); if (this.rnd() < haut * .0052 * P.acc * (tr === 'prudent' ? .4 : 1) * h * 8 * M.danger * .5) { this.mort(1, 'une chute'); this.add('ferveur', -1.5); this.note(this.pick(['Un maçon tombe d’un échafaudage. La loge fait dire une messe.', 'Une corde cède. Un manœuvre est tué.', 'Un compagnon glisse sur le givre du mur haut et meurt au soir.']), 'bad'); this.emit('accident'); }
    // année révolue
    if (floor(s.t) > y0) { s.an.fin = s.or; s.comptes.push(s.an); if (s.comptes.length > 90) s.comptes.shift(); this.emit('year', s.an); s.an = this.compte0(floor(s.t)); s.maitre.age++; this.age(); }
    if (s.or < -260 && s.mode === 'maitre' && !s.flags.ruine) { s.flags.ruine = 1; s.ev.q.push('ruine'); }
    // événements
    if (!s.ev.seen.premiere && W['ch-fond'].p > .3) s.ev.q.push('premiere');
    if (M.seul) this.seul(h); if (s.ev.q.length) this.pop(s.ev.q.shift()); else if (!M.seul && s.t >= s.ev.next && s.ev.real > 24) this.draw();
    if (!s.flags.acheve && this.L.every(id => W[id].p >= 1 && (!/vout$/.test(id) || W[id].strike))) { s.flags.acheve = s.t; this.note('La dernière pierre est posée.', 'good'); this.emit('acheve'); if (!M.seul) s.ev.q.push('dedicace'); else this.finir(); }
  }
  haut(id) { const i = this.info[id], w = this.s.works[id]; return max(0, lerp(i.bas ?? 0, i.top, w.p)); }
  /** Renchérissement des gages et des denrées, un pour cent par an environ. */
  get cher() { return 1 + .012 * (this.s.t - T0); }
  rente() { const s = this.s; return (330 + s.renom * 3.9 + (s.flags.rente || 0)) * (s.flags.sacre ? lerp(1, .74, clamp((s.t - s.flags.sacre) / 3)) : 1) * MODES[s.mode].rente; }
  offrandes() { const s = this.s; return s.ferveur / 100 * (110 + 260 * s.foi + 240 * this.avancement()) * MODES[s.mode].rente; }
  avancement() { let a = 0; for (const id of this.L) a += this.s.works[id].p * this.poids(id); return a / this.all; }
  /** Répartit les métiers entre les ouvrages ouverts, consomme les matériaux, fait monter les murs. */
  labour(h, c) {
    const s = this.s, W = s.works, st = s.staff, open = this.L.filter(id => W[id].st === 1 && W[id].p < 1), K0 = id => KINDS[kindOf(id)]; this.alloc = {}; const why = this.why = {}; if (!open.length) return; const lift = s.tech.roue, bras = (s.tech.brouette ? 1.3 : 1) * (s.shops.puits >= 1 ? 1.08 : 1);
    const rem = id => max(0, this.plafond(id) - W[id].p); const act = open.filter(id => { if (rem(id) <= 1e-6) { why[id] = 'appui'; return false; } return true; }); act.sort((a, b) => W[b].prio - W[a].prio);
    const split = (L, n, cap) => { const o = {}; let left = n, S = L.slice(); for (let k = 0; k < 4 && S.length && left > .01; k++) { const tw = S.reduce((a, id) => a + W[id].prio, 0); let used = 0; const N = []; for (const id of S) { const q = min(cap(id) - (o[id] || 0), left * W[id].prio / tw); o[id] = (o[id] || 0) + q; used += q; if (o[id] < cap(id) - .01) N.push(id); } left -= used; S = N; } return o; };
    const isMas = id => K0(id).r, char = id => K0(id).w, bel = c.belle; const mas = act.filter(isMas), M = split(bel > .02 ? mas : [], st.macons, id => K0(id).front);
    // terrassement en tête, puis service des maçons
    const digs = act.filter(id => K0(id) === KINDS.fond && W[id].d < 1), serve = id => (M[id] || 0) * K0(id).serve * (this.haut(id) > 12 ? (lift ? .8 : 1.45) : 1) / bras; let need = mas.reduce((a, id) => a + serve(id), 0) + act.filter(id => char(id)).length * 3 + s.teams * .5; const nd = min(st.manoeuvres * (need > .1 ? .62 : 1), digs.length * 34), D = split(digs, digs.length ? nd : 0, () => 34); const eff = clamp((st.manoeuvres - (digs.length ? nd : 0)) / max(.5, need)), service = lerp(.3, 1, eff);
    for (const id of digs) { const V = this.info[id].vol * 2.1, w = W[id]; w.d = min(1, w.d + D[id] * 128 * bras * c.elan * c.jour * (bel > .5 ? 1 : .5) * h / V); }
    // charpentiers : service des échafaudages et des cintres d'abord
    const cn = mas.reduce((a, id) => a + (M[id] || 0) * (K0(id).cintre ? .2 : this.haut(id) > 5 ? .09 : .02), 0), ce = lerp(.45, 1, clamp(st.charpentiers / max(.4, cn))); let cl = max(0, st.charpentiers - cn); const chL = act.filter(id => char(id) && W[id].p < .56), C = split(chL, cl, id => K0(id).front), coL = act.filter(id => char(id) && W[id].p >= .56), O = split(coL, st.couvreurs, id => 14), G = split(act.filter(id => K0(id).g), st.verriers, id => K0(id).front);
    const img = st.imagiers; let imgN = 0; for (const id of mas) imgN += ({ port: 7, haut: 2, trib: 2, murs: 1.6, vout: 1, rose: 2.4, tour: 1.4 }[kindOf(id)] || .3) * ((M[id] || 0) / K0(id).front + .1); const art = clamp(img / max(.4, imgN)); let paceV = c.P.v;
    for (const id of act) {
      const k = K0(id), kd = kindOf(id), w = W[id], i = this.info[id], V = max(i.vol, k.min || 0); let v = 0, r = null, n = 0; const u = {};
      if (k.r) { n = M[id] || 0; v = n * k.r * bel * c.jour * c.elan * c.outil * service * ce * paceV / V; if (c.tr === 'audacieux') v *= 1.2; if (c.tr === 'geometre' && /vout|arcs|rose/.test(kd)) v *= 1.2; if (s.tech.voutains && /vout|vbas/.test(kd)) v *= 1.18; if (k.img) v *= lerp(.55, 1, clamp(img / 5)) * (c.tr === 'imagier' ? 1.12 : 1); r = bel < .05 ? 'gel' : n < .5 ? 'macons' : service < .75 ? 'manoeuvres' : ce < .8 ? 'charpentiers' : null; if (kd === 'fond') { const lim = w.d * 1.06 - .05 - w.p; if (v * h > lim) { v = max(0, lim / h); r = r || 'fouille'; } } u.pierre = (k.pierre || 0) * V; u.taille = (k.taille || 0) * V; u.chaux = (k.chaux || 0) * V; u.bois = (k.bois || 0) * V; if (s.tech.agrafes && /murs|haut|trib|port|rose|tour/.test(kd)) u.fer = .0024 * V; }
      else if (k.w) { const lead = w.p >= .56; n = lead ? O[id] || 0 : C[id] || 0; v = lead ? n * 8.5 / (k.plomb ? k.plomb * V : V * .3) * .44 : n * k.w / V * .56; v *= c.elan * c.jour * (bel > .5 ? 1 : .55) * paceV * (s.tech.scie && !lead ? 1.25 : 1); r = n < .4 ? (lead ? 'couvreurs' : 'charpentiers') : null; if (lead) u.plomb = (k.plomb || 0) * V / .44; else { u.bois = k.chene * V / .56; u.fer = (k.fer || .008) * V / .56; } }
      else if (k.g) { n = G[id] || 0; v = n * k.g * c.elan * (c.tr === 'imagier' ? 1.25 : 1) / i.verre; r = n < .4 ? 'verriers' : null; u.verre = k.verre * i.verre; u.plomb = k.plomb * i.verre; u.fer = k.fer * i.verre; }
      let dp = min(v * h, rem(id)); if (s.or < -120 && dp > 0) { dp *= .4; r = r || 'argent'; } let lim = 1; for (const m in u) if (u[m] > 0) { const q = s.stock[m] / (u[m] * max(dp, 1e-9)); if (q < lim) { lim = q; r = m; } } if (lim < 1) { dp *= clamp(lim); w.sh = lerp(w.sh ?? 1, lim, .12); } else w.sh = lerp(w.sh ?? 1, 1, .12); if (lim >= 1 || w.sh > .86) { if (MATS[r]) r = null; }
      for (const m in u) s.stock[m] = max(0, s.stock[m] - u[m] * dp); this.alloc[id] = n * (dp > 0 ? 1 : .0); w.v = lerp(w.v || 0, dp / h, .03); why[id] = r; if (dp <= 0) continue;
      let q = .80 + c.P.q + (s.tech.agrafes && u.fer ? .08 : 0) + (c.tr === 'prudent' ? .07 : 0) - (c.tr === 'audacieux' ? .06 : 0) + (c.tr === 'geometre' ? .03 : 0); for (const [d] of NEEDS[id]) { const o = W[d]; if (o && o.p >= 1 && o.cure < 1) q -= .16 * (1 - o.cure); } q = clamp(q, .2, 1); const p1 = w.p + dp; w.q = (w.q * w.p + q * dp) / p1; w.art = (w.art * w.p + art * dp) / p1; w.p = p1 > 1 - 1e-5 ? 1 : p1; s.stats.m3 += dp * (k.r ? V : 0);
      if (w.p >= 1) this.done(id);
    }
  }
  done(id) { const s = this.s, w = s.works[id], V = this.poids(id), kd = kindOf(id); w.st = 2; w.t1 = s.t; w.v = 0; if (!KINDS[kd].cure) w.cure = 1; this.add('ferveur', 1.5 + V / 260); this.add('renom', .6 + V / 560 * (.6 + w.art * .8)); this.note(`${titleOf(id)} : achevé${/s$/.test(titleOf(id).split(' ')[0]) ? 's' : ''} en ${this.duree(w.t1 - w.t0)}.`, 'good'); this.emit('done', id); if (/vout$/.test(id)) return; if (id === 'ch-sol' || id === 'ch-ver') { if (s.works['ch-sol'].p >= 1 && s.works['ch-ver'].p > .5 && !s.flags.sacre) s.ev.q.push('sacre'); } }
  duree(a) { const y = floor(a), m = round((a - y) * 12); return y < 1 ? `${max(1, m)} mois` : m < 1 || m > 11 ? `${round(a)} an${round(a) > 1 ? 's' : ''}` : `${y} an${y > 1 ? 's' : ''} et ${m} mois`; }
  // ── Approvisionnement ─────────────────────────────────────────────────────
  besoin(id, dp) { const k = KINDS[kindOf(id)], i = this.info[id], V = max(i.vol, k.min || 0), w = this.s.works[id], u = {}; if (k.r) { for (const m of ['pierre', 'taille', 'chaux', 'bois']) u[m] = (k[m] || 0) * V * dp; if (this.s.tech.agrafes && /murs|haut|trib|port|rose|tour/.test(kindOf(id))) u.fer = .0024 * V * dp; } else if (k.w) { const a = clamp(.56 - w.p, 0, dp) / .56, b = (dp - clamp(.56 - w.p, 0, dp)) / .44; u.bois = k.chene * V * a; u.fer = (k.fer || .008) * V * a; u.plomb = (k.plomb || 0) * V * b; } else { u.verre = k.verre * i.verre * dp; u.plomb = k.plomb * i.verre * dp; u.fer = k.fer * i.verre * dp; } return u; }
  /** Stock visé par matériau. */
  cibles() { const s = this.s, o = Object.fromEntries(K.map(k => [k, 0])); for (const id of this.L) { const w = s.works[id], near = w.st === 1 ? .34 : !w.st && NEEDS[id].every(([d, p]) => !s.works[d] || s.works[d].p >= min(p, .8) - .15) ? .16 : 0; if (!near || w.p >= 1) continue; const u = this.besoin(id, min(1 - w.p, near)); for (const m in u) o[m] += u[m]; if (w.st === 1) { const g = this.besoin(id, 1 - w.p); for (const m of ['plomb', 'verre', 'fer']) if (g[m]) o[m] += (g[m] - (u[m] || 0)) * .8; } } const tl = clamp(o.taille * 1.2 + 24, 24, MATS.taille.max); o.pierre += max(0, tl - s.stock.taille) * 1.1 + s.staff.tailleurs * 3 + 20; o.bois += 18; o.chaux += 8; o.fer += .6 + s.staff.tailleurs * .02; if (!s.auto) for (const k of K) o[k] = [0, .22, .5, .95][s.cde[k]] * MATS[k].max; o.taille = tl; for (const k of K) o[k] = min(o[k], MATS[k].max * .97); return o; }
  prix(k) { const s = this.s; return MATS[k].prix * this.cher * (s.maitre.trait === 'econome' ? .86 : 1) * (k === 'chaux' && s.shops.chaux >= 1 ? .5 : 1) * (k === 'bois' && s.tech.scie ? .8 : 1) * (s.flags['cher_' + k] > s.t ? 1.7 : 1) * (s.flags['don_' + k] > s.t ? .35 : 1); }
  haul(h, belle, tr) { const s = this.s, C = this.C; let cap = s.teams * 58 * (belle > .5 ? 1 : .55) * (s.flags.route > s.t ? .35 : 1) * h; const L = K.filter(k => k !== 'taille' && s.stock[k] < C[k]).map(k => ({ k, d: (C[k] - s.stock[k]) * MATS[k].charge, u: 1 - s.stock[k] / C[k] })); if (!L.length || s.or < -60) { this.charroi = 0; return; } const tw = L.reduce((a, l) => a + l.d * (.25 + l.u), 0); let used = 0; for (const l of L) { const q = min(l.d, cap * l.d * (.25 + l.u) / tw); if (q <= 0) continue; const n = q / MATS[l.k].charge; s.stock[l.k] += n; this.pay(n * this.prix(l.k), 'achats'); used += q; } this.charroi = lerp(this.charroi || 0, used / max(1e-9, cap), .05); }
  // ── Événements ────────────────────────────────────────────────────────────
  draw() { const s = this.s, L = []; let tw = 0; for (const id in EVENTS) { const e = EVENTS[id]; if (!e.w || (s.ev.seen[id] && (e.once !== false || s.t - s.ev.seen[id] < (e.gap || 12)))) continue; const w = e.when && !e.when(this) ? 0 : typeof e.w === 'function' ? e.w(this) : e.w; if (w > 0) { L.push([id, w]); tw += w; } } s.ev.next = s.t + .75 + this.rnd() * .9; if (!L.length) return; let r = this.rnd() * tw; for (const [id, w] of L) { r -= w; if (r <= 0) return this.pop(id); } }
  pop(id) { const s = this.s, e = EVENTS[id]; if (!e) return; if (e.valid && !e.valid(this)) return; s.ev.seen[id] = s.t; s.ev.real = 0; s.now = { id, a: e.args ? e.args(this) : null }; if (MODES[s.mode].seul) { this.choose(e.auto ?? 0); if (s.now) this.choose(max(0, this.view().choix.findIndex(c => !c.off))); return; } this.emit('event', this.view()); }
  /** Événement en cours, prêt à afficher. */
  view() { const s = this.s; if (!s.now) return null; const e = EVENTS[s.now.id], a = s.now.a, C = typeof e.c === 'function' ? e.c(this, a) : e.c; return { id: s.now.id, img: e.img, titre: typeof e.titre === 'function' ? e.titre(this, a) : e.titre, txt: typeof e.txt === 'function' ? e.txt(this, a) : e.txt, note: e.note, fx: e.fx, choix: C.map(c => ({ t: c.t, d: typeof c.d === 'function' ? c.d(this, a) : c.d, off: c.si ? !c.si(this, a) : false })) }; }
  choose(i) { const s = this.s; if (!s.now) return null; const e = EVENTS[s.now.id], a = s.now.a, id = s.now.id, C = typeof e.c === 'function' ? e.c(this, a) : e.c, c = C[i] || C[0]; if (c.si && !c.si(this, a)) return null; s.now = null; const r = c.f ? c.f(this, a) : null, txt = typeof r === 'string' ? r : typeof c.r === 'function' ? c.r(this, a) : c.r; if (txt) this.note(txt, c.k || 'info'); this.emit('chosen', { id, i, txt }); return txt; }
  after(id, an) { (this.s.flags.suite ||= []).push([this.s.t + an, id]); }
  age() { const s = this.s, m = s.maitre; for (const q of s.flags.suite || []) if (q[0] <= s.t && !q[2]) { q[2] = 1; s.ev.q.push(q[1]); } if (m.age > 57 && this.rnd() < (m.age - 56) * .022 + (m.mal ? .3 : 0)) s.ev.q.push('succession'); if (this.rnd() < .055) { const L = EVEQUES.filter(e => e !== s.eveque); const n = this.pick(L); this.note(`L’évêque ${s.eveque} est mort. Le chapitre élit ${n}.`, 'info'); s.eveque = n; } }
  /** Atteinte à la solidité d'une zone. */
  use(z, v) { for (const id of this.L) if ((!z || zoneOf(id) === z) && this.s.works[id].p > 0) this.s.works[id].q = clamp(this.s.works[id].q + v, 0, 1); }
  get solidite() { let a = 0, b = 0; for (const id of this.L) { const w = this.s.works[id], v = this.poids(id) * w.p; a += v * (w.solid ?? w.q); b += v; } return b ? a / b : .8; }
  get beaute() { let a = 0, b = 0; for (const id of this.L) { const w = this.s.works[id], k = kindOf(id), v = this.poids(id) * w.p * (/port|haut|trib|rose|tour|ver/.test(k) ? 2 : .6); a += v * (k === 'ver' ? .9 : w.art); b += v; } return b ? a / b : .4; }
  finir() { this.s.fini = this.s.t; this.emit('fin', this.bilan()); }
  /** Pierres en place, comptées sur le modèle de l'édifice. */
  posees() { let n = 0; for (const id of this.L) if (KINDS[kindOf(id)].r) n += this.s.works[id].p * (this.info[id].pierres || 0); return round(n); }
  bilan() { const s = this.s; return { annees: s.t - T0, solidite: this.solidite, beaute: this.beaute, ferveur: s.ferveur, renom: s.renom, morts: s.stats.morts, maitres: [...s.maitres, s.maitre], m3: s.stats.m3, pierres: this.posees(), chutes: s.stats.chutes, avancement: this.avancement(), H: s.par.H }; }
  // ── Prévisions et conseils ────────────────────────────────────────────────
  /** Durée et coût approximatifs d'un ouvrage avec l'équipe actuelle. */
  devis(id) { const s = this.s, k = KINDS[kindOf(id)], i = this.info[id], V = max(i.vol, k.min || 0), u = this.besoin(id, 1); let c = 0; for (const m in u) c += u[m] * (m === 'taille' ? .75 : this.prix(m)); let hj = 0, n = 1; if (k.r) { n = clamp(s.staff.macons, 1, k.front); hj = V / (k.r * .62); c += hj * (6.6 + k.serve * 3.4 + 2.4); } else if (k.w) { n = clamp(s.staff.charpentiers, 1, k.front); hj = V / k.w * 1.5; c += hj * 9; } else { n = clamp(s.staff.verriers, 1, k.front); hj = i.verre / k.g; c += hj * 9; } return { cout: round((c + (k.or || 0)) / 10) * 10, an: hj / n, n: k.front, besoin: u }; }
  dispo() { return this.L.filter(id => !this.s.works[id].st && this.peut(id).ok); }
  /** Besoin raisonnable d'effectifs pour les ouvrages ouverts. */
  equipe() { const s = this.s, W = s.works, o = Object.fromEntries(T.map(k => [k, 0])), act = this.L.filter(id => W[id].st === 1 && W[id].p < 1); let vt = 0; for (const id of act) { const k = KINDS[kindOf(id)], V = max(this.info[id].vol, k.min || 0); if (k.r) { const n = min(k.front, max(4, V / 26)); o.macons += n; o.manoeuvres += n * k.serve * (this.haut(id) > 12 && !s.tech.roue ? 1.45 : 1) / (s.tech.brouette ? 1.3 : 1) + (kindOf(id) === 'fond' && W[id].d < 1 ? 16 : 0); o.charpentiers += n * (k.cintre ? .22 : .1); vt += n * k.r * .64 * (k.taille || 0); if (k.img) o.imagiers += 5; else o.imagiers += .8; } else if (k.w) { if (W[id].p < .56) o.charpentiers += min(k.front, max(3, V / 11)); else o.couvreurs += 6; o.manoeuvres += 3; } else o.verriers += min(k.front, max(2, this.info[id].verre / 60)); } const taux = 10.4 * (s.tech.gabarits ? 1.22 : 1) * (s.shops.forge >= 1 ? 1.18 : .92); o.tailleurs = max(4, vt / taux * .95); o.manoeuvres += s.teams * .5 + 3; o.forgerons = max(1, (o.tailleurs + o.macons) / 17); for (const k of T) o[k] = min(ceil(o[k]), this.avail(k)); return o; }
  /** Salaires d'une année pour des effectifs donnés. */
  masse(o) { return this.cher * T.reduce((a, k) => a + (o[k] || 0) * TRADES[k].gage * (.62 + .38 * TRADES[k].hiver), 0); }
  /** Effectifs utiles que le trésor peut nourrir : le besoin des ouvrages ouverts, ramené aux moyens. */
  equipeSage() { const s = this.s, e = this.equipe(), R = this.rente() + this.offrandes() + 60 * MODES[s.mode].rente, B = max(90, R * .60 - s.teams * 5) + max(0, s.or - 70) * .55, w = this.masse(e), g = clamp(B / max(1, w), .16, 1), o = {}; for (const k of T) { const v = e[k] * g; o[k] = e[k] <= 0 ? 0 : max(1, round(v)); } return o; }
  /** Solde prévisible de l'année, au train actuel. */
  solde() { const s = this.s, a = s.comptes[s.comptes.length - 1], ach = a ? a.achats * .7 : 120; return this.rente() + this.offrandes() - this.masse(s.staff) - s.teams * 8.5 * this.cher - ach; }
  /** Conduite automatique (mode contemplation, essais). */
  seul(h) { const s = this.s; s.ta = (s.ta || 0) + h; if (s.ta < .06) return; s.ta = 0; const W = s.works, nb = this.L.filter(id => W[id].st === 1 && W[id].p < 1).length; for (const id of this.L) if (/vout$/.test(id) && W[id].p >= 1 && W[id].cure >= 1 && !W[id].strike) this.strike(id, .8); if (nb < (s.or > 500 ? 6 : 4)) { const L = this.dispo(); if (L.length) this.open(L[0]); } const e = this.equipe(), g = clamp((s.or + 160) / 520, .25, 1); for (const k of T) this.hire(k, ceil(e[k] * (k === 'tailleurs' ? max(.6, g) : g))); for (const k of ['puits', 'charpente', 'forge', 'traits', 'chaux', 'etable', 'hotel', 'verrerie']) if (s.shops[k] == null && s.or > SHOPS[k].cout + 120) { if (this.build(k).ok) break; } if (!s.etude) for (const k of ['arcs', 'brouette', 'gabarits', 'roue', 'chauffe', 'agrafes', 'voutains', 'scie']) if (!s.tech[k] && s.or > TECHS[k].cout + 160) { if (this.study(k).ok) break; } s.teams = min(s.shops.etable >= 1 ? 14 : 8, max(4, round(4 + nb * 2))); if (this.queteOk() && s.or < 500) this.quete(); if (s.or < 40 && !s.flags.dette) this.emprunt(); }
}
