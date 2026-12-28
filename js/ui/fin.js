import { h, put, say, nb, pct, romain, calme, de } from './dom.js';
import { medaillon } from './icones.js';
import { trace } from '../gfx/marque.js';
import { westRose } from '../arch/west.js';
import { fenetre } from './outils.js';
import { M as T, W } from '../arch/cathedral.js';
import { clamp, lerp } from '../core/util.js';
const { PI, floor, round, max, min } = Math, Z = () => document.getElementById('scene');
const pause = ms => new Promise(r => setTimeout(r, ms)), doux = t => t * t * (3 - 2 * t);

/** Enchaîne des plans de caméra. Chaque plan : { p:[x,y,z]→, q, l, m, h, d, txt, fov, avant }. */
async function film(J, plans) {
  const M = J.M, C = M.P.camera, av = { fov: C.fov, lock: M.lock, force: M.force, g: { ...M.cam.g } }; let saut = 0, cur = null, t = 0; J.bloque++; J.outil?.(); if (J.P.nom) J.P.ferme(); document.body.classList.add('muet-ui'); M.ghost(null); M.cam.enabled = false; M.cam.auto = 0;
  const leg = h('div.fin', { role: 'status' }), b = h('button.b.p.n', { type: 'button', style: { position: 'absolute', right: 'calc(16px + var(--sr))', top: 'calc(14px + var(--st))' }, onclick: () => { saut = 1; } }, 'Passer');
  J.cine = dt => { if (!cur) return; t += dt; const k = cur.lin ? clamp(t / cur.d) : lerp(clamp(t / cur.d), doux(clamp(t / cur.d)), .6), p = cur.p.map((v, i) => lerp(v, cur.q[i], k)), l = cur.l.map((v, i) => lerp(v, cur.m[i], k)); C.position.set(...p); C.lookAt(...l); C.updateMatrixWorld(); const g = M.cam; g.c.x = g.g.x = l[0]; g.c.y = g.g.y = l[1]; g.c.z = g.g.z = l[2]; g.c.d = g.g.d = max(14, Math.hypot(p[0] - l[0], p[1] - l[1], p[2] - l[2])); };
  for (const s of plans) {
    J.voile(true); await pause(calme() ? 60 : 640); if (saut) break; cur = s; t = 0; C.fov = (innerWidth < innerHeight ? 1.28 : 1) * (s.fov || 46); C.updateProjectionMatrix(); M.lock = M.h = s.h; M.jourFixe = s.j ?? null; M.force = { t: 1e9, cover: s.nuages ?? .36, pluie: 0, vent: .7 }; M.cover = s.nuages ?? .36; s.avant?.(); for (let i = 0; i < 12; i++) M.ciel(.25, J.S, 1); J.cine(0); M.focus(); M.P.settle(1); put(Z(), leg, b); put(leg, s.titre ? h('h2', s.titre) : null, s.txt ? h('p', s.txt) : null); J.voile(false);
    while (t < s.d - (calme() ? .05 : .65) && !saut) await pause(60); if (saut) break;
  }
  J.voile(true); await pause(calme() ? 60 : 640); J.cine = null; put(Z()); C.fov = av.fov; C.updateProjectionMatrix(); M.lock = av.lock; M.jourFixe = null; M.force = null; document.body.classList.remove('muet-ui'); M.cam.enabled = true; M.cam.set(av.g); for (let i = 0; i < 10; i++) M.ciel(.25, J.S, 1); M.P.settle(1); J.bloque = max(0, J.bloque - 1); J.voile(false);
}

/** Consécration du chœur, ou dédicace de l'église entière. */
export async function ceremonie(J, quoi) {
  const M = J.M, S = J.S, s = S.s, D = M.plan.D, an = S.an, H = D.H; J.son('cloches');
  if (quoi === 'sacre') {
    const tour = [[2, 20.6], [14, 21.4], [28, 22], [44, 20.2], [54, 10], [56.5, 0], [54, -10], [44, -20.2], [28, -22], [6, -21.4]]; return film(J, [
      { p: [66, 4.2, 25], q: [60, 6.8, 31], l: [38, 7, 6], m: [34, 12, 2], h: 8.6, d: 11, fov: 50, titre: `${an}`, txt: 'L’évêque fait trois fois le tour des murs en les aspergeant. À chaque tour, il frappe à la porte.', avant: () => { M.C.cortege = null; const c = M.C.procession(tour, { n: 18, lay: 26, speed: 1.5 }); c.s = 54; J.son('chant'); } },
      { p: [W + .8, 1.9, .6], q: [W + 7, 3.4, .2], l: [D.xC + 3, 5.4, 0], m: [D.xC + 3, H * .56, 0], h: 9.2, d: 10, fov: 56, txt: 'À l’intérieur, un seul diacre attend, et la lumière. « Qui est ce roi de gloire ? », répond-il à travers le bois.' },
      { p: [D.xC - 3, 6.5, 2.2], q: [D.xC - 6.5, 8.5, -1.6], l: [D.xC + 8, H * .6, -6], m: [D.xC + 7, H * .66, 5], h: 9.8, d: 9.5, fov: 54, txt: 'On répand de la cendre sur le pavé, en croix, d’un angle à l’autre, et l’évêque y trace l’alphabet du bout de sa crosse.' },
      { p: [D.xC - 9, 2.2, -2.6], q: [D.xC - 5.6, 1.9, -1.2], l: [D.xC - 1.2, 1.9, 0], m: [D.xC - 1.2, 2.2, 0], h: 18.9, d: 9, fov: 44, txt: 'Puis douze cierges, devant douze croix peintes. L’office ne quittera plus ces murs.' }]).then(() => { if (M.C.cortege) M.C.cortege.out = 1; });
  }
  const R = westRose(D), n = max(1, round(s.t - 1163.27)), nm = s.maitres.length, m1 = nm ? s.maitres[0].nom : s.maitre.nom, morts = s.stats.morts;
  return film(J, [
    { p: [D.xF - 54, 2.8, 10], q: [D.xF - 38, 3.6, 15.5], l: [D.xF, 17, 0], m: [D.xF, 20, 0], h: 16.3, j: 48, d: 11, fov: 54, titre: `${an}`, txt: `${s.nom} ${de(s.ville)} est finie, ${n} ans après la première pierre.`, avant: () => { M.C.cortege = null; const c = M.C.procession([[-122, 4], [-86, 2], [D.xF - 18, .6], [D.xF - 3, .2], [D.xF + 10, 0], [-6, 0], [W + 4, 0]], { n: 20, lay: 34, speed: 1.6 }); c.s = 34; J.son('chant'); } },
    { p: [D.xF + 7, 2.0, 0], q: [D.xF + 21, 3.6, 0], l: [0, 8.5, 0], m: [12, 11.5, 0], h: 9.4, d: 11, fov: 60, lin: 1, txt: nm ? `Maître ${m1} avait tracé l’axe au soleil levant. ${nm > 1 ? 'Ceux qui l’ont suivi' : 'Celui qui l’a suivi'}, aujourd’hui, n’en parle${nm > 1 ? 'nt' : ''} qu’à voix basse.` : `Maître ${m1} avait tracé l’axe au soleil levant. Il marche devant, à petits pas, et regarde en l’air.` },
    { p: [-24, 3.2, 1.2], q: [-9, 4.6, 0], l: [3, H - 5, -1.2], m: [18, H - 8, 0], h: 10.6, d: 11, fov: 66, lin: 1, txt: `${nb(S.posees())} pierres, montées une à une à la force des bras et des jambes.` },
    { p: [D.xC - 12, 4.2, -2.2], q: [D.xC - 6, 6.4, 1.2], l: [D.xC + 6, H * .5, 1], m: [D.xC + 6, H * .62, -1], h: 8.4, d: 9.5, fov: 56, txt: morts > 1 ? `${nb(morts)} hommes y ont laissé leur vie. Leurs noms ne sont écrits nulle part ; leurs marques, si.` : morts ? 'Un homme y a laissé sa vie. Son nom n’est écrit nulle part ; sa marque, si.' : 'Personne n’est mort sur ce chantier. Les vieux compagnons disent que cela ne s’est jamais vu.' },
    { p: [D.xF + 32, 9, .8], q: [D.xF + 23, 12, 0], l: [D.xF, R.y - 2, 0], m: [D.xF, R.y, 0], h: 18.6, nuages: .2, d: 9.5, fov: 48, txt: 'Le soir, la rose traverse la nef et se pose sur les dalles. Personne ne parle.' },
    { p: [-112, 34, 84], q: [-74, 50, 118], l: [-12, 25, 0], m: [-8, 27, 0], h: 16.5, j: 48, nuages: .42, d: 13, fov: 44, titre: s.nom, txt: `${s.ville}, ${romain(1163)} – ${romain(an)}` }]).then(() => { if (M.C.cortege) M.C.cortege.out = 1; });
}

/** Ce que les siècles font de l'édifice, selon la manière dont il a été bâti. */
export function siecles(S, b) {
  const s = S.s, L = [], so = b.solidite, be = b.beaute, H = b.H, ab = s.flags.abandon, add = (a, t) => L.push({ a, t }), an = S.an;
  if (ab) { const c = s.works['ch-vout']?.p >= 1; add(an + 12, c ? 'Le chapitre ferme le chœur d’un mur de planches et s’en contente. On y dit la messe tous les matins.' : 'Les murs restent à hauteur d’homme. Les enfants du faubourg y jouent au siège d’Antioche.'); add(1231, c ? 'Un nouveau maître reprend l’ouvrage, dans un goût plus léger. Il garde vos piles, et corrige vos moulures sans rien dire.' : 'L’évêque vend les pierres taillées à une abbaye voisine. Elles y sont encore, sous d’autres voûtes.'); add(1789, c ? 'La nef n’a jamais été finie. On y met du foin, puis des chevaux, puis rien.' : 'Le terrain devient un marché. Il s’appelle toujours la place du Grand-Œuvre.'); add(2026, 'Une plaque, devant laquelle les groupes s’arrêtent une minute. Une enfant demande qui avait eu l’idée. Personne ne sait répondre.'); return { L, v: c ? 'Un chœur sans église, et qui tient encore.' : 'Il en reste une place, et une rue qui descend vers la rivière.' }; }
  const effondre = so < .42 || (H >= 36 && so < .56), fort = so > .72;
  add(max(1232, an + 7), be > .66 ? 'Un voyageur picard, Villard de Honnecourt, s’arrête une journée devant vos tours. Il les dessine dans son carnet et écrit : je n’en ai vu de telles nulle part.' : 'Les fenêtres hautes paraissent déjà petites. Le chapitre parle de les rouvrir, puis l’argent manque, et elles restent.');
  if (effondre) add(1284, H >= 36 ? 'Un vendredi de novembre, à huit heures du soir, les grandes voûtes du chœur tombent. On les relève plus serrées, avec deux fois plus de piles.' : 'Un hiver de gel et de vent fait descendre deux travées. On les refait, un peu plus lourdes, un peu moins belles.'); else add(1284, H >= 36 ? 'À Beauvais, un chœur trop haut s’écroule. On vient mesurer le vôtre pour comprendre pourquoi il tient.' : 'La foudre brûle une partie du comble. Les voûtes, dessous, n’ont pas bougé.');
  add(1348, b.ferveur > 60 ? 'La peste. On porte les malades dans la nef, parce que c’est le seul lieu où ils n’ont pas peur.' : 'La peste. La moitié du chapitre meurt en une saison, et l’on ferme les portes jusqu’à la Toussaint.');
  add(1562, be > .55 ? 'Des bandes armées mutilent les figures des portails. Un tisserand cache deux têtes sous son plancher : on les retrouvera quatre siècles plus tard.' : 'Des bandes armées passent, trouvent peu de statues à briser, et repartent.');
  add(1793, s.works.cloches?.p >= 1 ? 'Les cloches partent à la fonte, sauf la plus grosse, que personne n’a su descendre. L’église devient un magasin à fourrage.' : 'L’église devient un magasin à fourrage. Le plomb du toit part pour faire des balles.');
  add(1845, fort ? 'Un jeune architecte vient relever l’état des murs. Il note dans la marge : rien à reprendre au chœur.' : 'On étaie le bas-côté nord et l’on change une pierre sur six. L’architecte ajoute des gargouilles qui n’y avaient jamais été.');
  add(1918, fort ? 'Un obus traverse la voûte de la nef et n’éclate pas. Elle reste ouverte trois hivers, et ne tombe pas.' : 'Un obus emporte trois travées de la nef. On les remontera avec les pierres ramassées, numérotées dans l’herbe.');
  add(2026, 'Une enfant pose la main sur un pilier et sent, sous ses doigts, une marque gravée. Elle la recopie dans son cahier. C’est la vôtre.');
  return { L: L.filter(x => x.a > an), v: effondre ? 'Elle est tombée une fois, et on l’a relevée. C’est peut-être cela, une cathédrale.' : fort && be > .66 ? 'Elle est debout, entière, et l’on vient de loin pour s’y taire.' : fort ? 'Elle est debout. Elle n’a jamais demandé qu’un peu de chaux.' : 'Elle est debout, un peu penchée, rapiécée à chaque siècle, et on l’aime ainsi.' };
}

/** Dernière page. Renvoie 'visite' ou 'nouvelle'. */
export function epilogue(J, b) {
  const S = J.S, s = S.s, { L, v } = siecles(S, b), ab = s.flags.abandon; J.son(ab ? 'glas' : 'cloches');
  return new Promise(fin => {
    let r = 'visite'; const cv = h('canvas', { width: 132, height: 132, role: 'img', 'aria-label': 'Votre marque de tailleur', style: { width: '66px', height: '66px', flex: 'none' } }); trace(cv.getContext('2d'), s.mark, 132, 132, 9, '#fff'); const m = (a, l) => h('div', h('b', a), h('span', l));
    const ferme = fenetre(J, ab ? `${s.nom}, inachevée` : `${s.nom} ${de(s.ville)}`, h('div.poster', h('div.ligne', { style: { justifyContent: 'flex-start', gap: '16px' } }, s.mark?.length ? cv : null, h('p', { style: { font: '400 21px/1.36 var(--recit)' } }, v)),
      h('div.mesures', m(`${nb(b.annees)} ans`, 'de chantier'), m(`${b.H} m`, 'sous voûte'), m(nb(b.pierres), 'pierres posées'), m(nb(b.maitres.length), b.maitres.length > 1 ? 'maîtres' : 'maître'), m(nb(b.morts), b.morts > 1 ? 'morts' : 'mort'), m(pct(b.solidite), 'solidité'), m(pct(b.beaute), 'beauté'), m(nb(b.renom), 'renommée')),
      h('ul.siecles', L.map(x => h('li', h('b', x.a), h('span', x.t)))), h('p.doux', b.maitres.length > 1 ? `Maîtres de l’œuvre : ${b.maitres.map(x => x.nom).join(', ')}.` : `Maître de l’œuvre : ${b.maitres[0]?.nom}.`),
      h('div.actions', { style: { margin: 0 } }, h('button.b.n', { type: 'button', onclick: () => { r = 'nouvelle'; ferme(); } }, 'Bâtir une autre cathédrale'), h('button.b.r', { type: 'button', onclick: () => ferme() }, 'Visiter librement'))), { fin: () => fin(r) });
  });
}
