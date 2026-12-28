import { h, put, say, nb, calme, $, romain } from './dom.js';
import { icone } from './icones.js';
import { portrait } from './portraits.js';
import { seg } from './panneaux.js';
import { MARQUES, pierre, graver } from '../gfx/marque.js';
import { NOMS, LIEUX, TRAITS, VILLES, MODES } from '../game/data.js';
import { menuReglages, mesChantiers } from './outils.js';
import { chantiers } from '../game/sauve.js';
const { random, floor, min, max } = Math;
const A = () => document.getElementById('accueil'), pick = L => L[floor(random() * L.length)];

/** Écran-titre : l'édifice achevé, à l'aube. */
export function titre(J) {
  const el = A(), g = J.garde, n = chantiers().length; el.hidden = false; const an = g ? floor(g.s.t) : 0; J.accueil = () => { if (J.etat === 'titre') titre(J); };
  put(el, h('div.affiche', h('h1', 'Lux Nova'), h('p', 'Au printemps 1163, un chapitre vous confie une prairie, un trésor et l’idée d’une église qui tiendrait par la lumière. Bâtissez-la, pierre après pierre.'),
    h('div.actions', g ? h('button.b.r', { type: 'button', onclick: () => J.reprendre() }, g.s.fini ? `Retrouver ${g.s.nom}` : `Reprendre ${g.s.nom}, ${an}`) : null, h('button.b' + (g ? '' : '.r'), { type: 'button', onclick: () => J.nouvelle() }, 'Bâtir une cathédrale'), n > 1 ? h('button.b', { type: 'button', onclick: () => mesChantiers(J) }, 'Vos chantiers') : null, h('button.b.n', { type: 'button', onclick: () => menuReglages(J) }, 'Réglages'))));
}

const VOC = ['Notre-Dame', 'Saint-Étienne', 'Saint-Pierre', 'Sainte-Marie', 'Saint-Maurice', 'Saint-Jean'];
const HAUT = [{ H: 24, n: '24 mètres', d: 'La mesure de Laon. Sage, solide, plus rapide.' }, { H: 30, n: '30 mètres', d: 'Presque Paris. Il faudra des arcs-boutants bien réglés.' }, { H: 36, n: '36 mètres', d: 'Chartres et au-delà : personne n’a encore osé en 1163.' }];
const LONG = [{ v: 2, n: 'Courte', d: 'Quatre travées de nef.' }, { v: 3, n: 'Longue', d: 'Six travées de nef.' }, { v: 4, n: 'Immense', d: 'Huit travées. Comptez une vie de plus.' }];
const VERRE = [{ v: 'bleu', n: 'Bleu', d: 'Le bleu de Saint-Denis et de Chartres.' }, { v: 'rubis', n: 'Rubis', d: 'Rouges et ors, comme un feu tenu dans le plomb.' }, { v: 'grisaille', n: 'Grisaille', d: 'Verre presque blanc, à la manière des cisterciens.' }];

/** Le parti : ce que l'on veut bâtir, qui le conduit, et comment on signe. */
export function atelier(J) {
  const el = A(), M = J.M, P = { ...M.par }, o = { nom: pick(VOC), ville: pick(VILLES), mode: 'compagnon', marque: 'croix', mark: MARQUES.croix }; let page = 0, occupe = null, cible = null;
  const vus = new Set(), noms = Array.from({ length: 3 }, () => { let n; do n = pick(NOMS) + ' ' + pick(LIEUX); while (vus.has(n)); vus.add(n); return n; }), traits = Object.keys(TRAITS).sort(() => random() - .5).slice(0, 3), maitres = noms.map((nom, i) => ({ nom, age: 31 + floor(random() * 13), trait: traits[i] })); o.maitre = maitres[0];
  const corps = h('div', { style: { display: 'grid', gap: '15px' } }), t = h('h2'), pied = h('div.actions', { style: { margin: 0, justifyContent: 'space-between' } }), etat = h('small.doux', { role: 'status' }), box = h('section.atelier.verre', { 'aria-label': 'Choisir l’œuvre' }, t, corps, etat, pied);
  /** Reconstruit l'édifice montré derrière, sans jamais lancer deux chantiers à la fois. */
  const rebatir = async () => { cible = { ...P }; if (occupe) return occupe; occupe = (async () => { while (cible) { const c = cible; cible = null; if (['H', 'naveD', 'verre', 'fleche', 'fleches'].every(k => c[k] === M.par[k])) continue; say(etat, 'Les tailleurs reprennent le dessin.'); await J.rebatir(c, true); } say(etat, ''); occupe = null; })(); return occupe; };
  const choix = (nom, L, get, set) => { const d = h('small'), s = seg(L.map(x => x.n), i => { set(L[i]); s.set(i); say(d, L[i].d); J.son('clic'); }, nom), i = max(0, L.findIndex(get)); s.set(i); say(d, L[i].d); return h('div.champ', h('span', nom), s.el, d); };
  const p0 = () => { const nom = h('input', { type: 'text', id: 'onom', value: o.nom, maxLength: 28, autocomplete: 'off', oninput: e => o.nom = e.target.value }), vil = h('input', { type: 'text', id: 'ovil', value: o.ville, maxLength: 24, autocomplete: 'off', oninput: e => o.ville = e.target.value }), fl = seg(['Aucune', 'À la croisée', 'Sur les tours', 'Les trois'], i => { P.fleche = i === 1 || i === 3; P.fleches = i >= 2; fl.set(i); J.son('clic'); rebatir(); }, 'Flèches'); fl.set((P.fleche ? 1 : 0) + (P.fleches ? 2 : 0));
    return [h('div.deux', h('div.champ', h('label', { htmlFor: 'onom' }, 'Vocable'), nom), h('div.champ', h('label', { htmlFor: 'ovil' }, 'Ville'), vil)), choix('Hauteur sous voûte', HAUT, x => x.H === P.H, x => { P.H = x.H; rebatir(); }), choix('Nef', LONG, x => x.v === P.naveD, x => { P.naveD = x.v; rebatir(); }), h('div.champ', h('span', 'Flèches'), fl.el), choix('Vitraux', VERRE, x => x.v === P.verre, x => { P.verre = x.v; rebatir(); })]; };
  const p1 = () => { const L = maitres.map(m => h('button', { type: 'button', 'aria-pressed': m === o.maitre, onclick: () => { o.maitre = m; L.forEach((b, i) => b.setAttribute('aria-pressed', maitres[i] === m)); J.son('clic'); } }, h('b', `Maître ${m.nom}`), h('span', `${m.age} ans, ${TRAITS[m.trait].nom.toLowerCase()}. ${TRAITS[m.trait].d}`), h('span', { style: { fontWeight: 700 } }, TRAITS[m.trait].eff))); const K = Object.keys(MODES), md = h('small'), sg = seg(K.map(k => MODES[k].nom), i => { o.mode = K[i]; sg.set(i); say(md, MODES[K[i]].d); J.son('clic'); }, 'Conduite du chantier'); sg.set(K.indexOf(o.mode)); say(md, MODES[o.mode].d); return [h('p.doux', 'Il ne verra sans doute pas la fin. D’autres prendront le compas après lui.'), h('div.maitres', L), h('div.champ', h('span', 'Conduite du chantier'), sg.el, md)]; };
  const p2 = () => { const cv = h('canvas.pierre-marque', { width: 720, height: 480, role: 'img', 'aria-label': 'Pierre où graver votre marque', tabindex: 0 }); let l = null; const dess = () => pierre(cv, o.mark), pt = e => { const r = cv.getBoundingClientRect(), s = r.height; return [min(.96, max(.04, (e.clientX - r.left - (r.width - s) / 2) / s)), min(.96, max(.04, (e.clientY - r.top) / s))]; };
    cv.addEventListener('pointerdown', e => { e.preventDefault(); cv.setPointerCapture?.(e.pointerId); if (o.marque) { o.marque = null; o.mark = []; } if (o.mark.length > 9) o.mark = o.mark.slice(1); l = [pt(e)]; o.mark = [...o.mark, l]; dess(); J.son('ciseau'); }); cv.addEventListener('pointermove', e => { if (!l) return; const p = pt(e), q = l[l.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > .022 && l.length < 60) { l.push(p.map(v => Math.round(v * 1000) / 1000)); dess(); if (l.length % 5 === 0) J.son('ciseau'); } }); for (const k of ['pointerup', 'pointercancel']) cv.addEventListener(k, () => { l = null; }); dess();
    return [h('p', 'Trois coups de ciseau suffisent. Votre marque sera gravée sur certaines pierres : on la retrouve en s’approchant des murs.'), cv, h('div.deux', { style: { gridTemplateColumns: 'repeat(4, 1fr)' } }, Object.keys(MARQUES).map((k, i) => h('button.b.p', { type: 'button', onclick: () => { o.marque = k; o.mark = MARQUES[k]; dess(); J.son('ciseau'); } }, ['Croix', 'Flèche', 'Équerre', 'Étoile'][i])))]; };
  const aller = i => { page = i; say(t, ['L’église à bâtir', 'Le maître de l’œuvre', 'Votre marque'][i]); put(corps, [p0, p1, p2][i]()); put(pied, h('button.b.n', { type: 'button', onclick: () => i ? aller(i - 1) : (J.son('clic'), retour()) }, icone('retour'), i ? 'Précédent' : 'Retour'), h('button.b.r', { type: 'button', onclick: async e => { if (i < 2) { J.son('clic'); aller(i + 1); return; } e.target.disabled = true; if (occupe) await occupe; J.son('pose'); graver(o.mark); fini({ nom: (o.nom || '').trim() || 'Notre-Dame', ville: (o.ville || '').trim() || 'Aubeval', mode: o.mode, par: { ...P }, mark: o.mark, maitre: { ...o.maitre } }); } }, i < 2 ? 'Suivant' : 'Commencer en 1163')); box.scrollTop = 0; if (i === 1) M.cam.flyTo({ x: M.plan.D.xF + 6, y: 20, z: 0, d: 88, a: -1.18, e: .05 }, 3.4); else if (i === 0) M.cam.flyTo({ x: -16, y: 19, z: 0, d: 168, a: -.72, e: .16 }, 3.4); };
  let fini, retour; const p = new Promise(r => { fini = o => r(o); retour = () => r(null); }); put(el, box); el.hidden = false; aller(0);
  return p.then(async r => { if (!r) { if (occupe) await occupe; J.versTitre(); return; } await J.commencer(r); });
}

/** Le retour à 1163 : l'édifice rêvé se défait pendant que l'on raconte. */
export function prologue(J) {
  const S = J.S, s = S.s, el = A(), D = calme() ? 0 : 1; el.hidden = false; const L = [`À ${s.ville}, l’ancienne église est trop basse, trop sombre, trop petite. Le chapitre a voté.`, `On a fait chercher maître ${s.maitre.nom}. Il a vu Saint-Denis, et il ne pense plus qu’à cela : ouvrir les murs.`, `Vous avez une prairie, ${Math.round(S.total)} hommes, ${nb(s.or)} livres, et tout le temps que Dieu voudra bien vous donner.`];
  return new Promise(r => { const b = h('button.b.r', { type: 'button', onclick: () => { J.son('pose'); put(el); r(); } }, 'Au travail'); put(el, h('div.prologue', { role: 'group' }, h('p', { style: { font: '400 clamp(44px, 9vw, 92px)/1 var(--titre)', animationDelay: '.1s' } }, romain(1163)), L.map((t, i) => h('p', { style: { animationDelay: D * (1.3 + i * 2.1) + 's' } }, t)), h('p', { style: { animationDelay: D * 7.6 + 's' } }, b))); });
}
