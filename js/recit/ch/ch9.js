import { Cloche, Tour, Fosse, Four, Chape, hauteurMoule, SAILLIE, PEND, portique, Brisee, Volante, cage, coinDebout, hautAxe, CAGE, ECART, marmite, clochette, grelot, pain } from '../bronze.js';
import { Brouette, Barres, Compte, Soufflerie, Ronde, tape, trousse, lettres, danse, enfourne, coule, decroute, frappe, Levage, sonner } from '../fondeur.js';
import { devant, verse, gache, touche, beche } from '../gestes.js';
import { vitrer } from '../vitrail.js';
import { TENUES } from '../objets.js';
import { tetes } from '../imagier.js';
import { bancRond } from '../rose.js';
import { OEIL } from '../marche.js';
import { GND } from '../../world/terrain.js';
import { G } from '../../gfx/pipeline.js';
import { moundGeo } from '../../world/site.js';
import { plante } from '../../world/trees.js';
import { freeCraft } from '../../world/pool.js';
import { WM } from '../../world/works.js';
import { clamp, lerp } from '../../core/util.js';
const { PI, sin, cos, atan2, hypot, random, min, max, floor } = Math, O = -PI / 2;
// Chapitre neuf. Le joueur est Colin, soixante-cinq ans. Deux tours muettes, un fondeur sourd, sa fille qui écoute pour lui.
// Une cloche faite trois fois, en terre, en suif et en bronze, et que chacun dans la ville aura un peu nourrie.
const CHOEUR = ['ch-fond', 'ch-murs', 'ch-vbas', 'ch-trib', 'ch-haut', 'ch-char', 'ch-arcs', 'ch-vout', 'ch-ver', 'ch-sol'];
const NEF = ['tr-fond', 'tr-murs', 'tr-haut', 'tr-char', 'tr-vout', 'tr-sol', 'tr-ver', ...['n1', 'n2'].flatMap(n => ['fond', 'murs', 'vbas', 'trib', 'haut', 'char', 'arcs', 'vout', 'ver', 'sol'].map(k => n + '-' + k))];
const FACADE = ['fa-fond', 'fa-port', 'fa-rose', 'fa-tourN', 'fa-tourS', 'fa-ver', 'fa-sol'];
const TOUT = [...CHOEUR, ...NEF, ...FACADE];
const AGE = { thibaud: 'thibaud2', perrin: 'perrin2', ameline: 'ameline2', jehanne: 'jehanne3', mahaut: 'mahaut2', heloise: 'heloise2' };
/** Un banc, tourné vers un point : a2(u, d) donne une place, u à gauche ou à droite, d devant. */
const assise = (x, z, vx, vz) => { const a = atan2(vx - x, vz - z), s = sin(a), c = cos(a); return { x, z, a, a2: (u, d = 0) => [x + c * u + s * d, z - s * u + c * d] }; };
/** Les scènes, dans l'ordre, et leur moment. */
const SC = ['fondeur', 'terre', 'bronze', 'coulee', 'trois', 'refonte', 'montee', 'branle'], TEMPS = {
  fondeur: { an: 1219, f: .29, j: 108, h: 14.4, c: .24 }, terre: { an: 1219, f: .39, j: 141, h: 14.9, c: .26 },
  bronze: { an: 1219, f: .53, j: 195, h: 15.2, c: .22 }, coulee: { an: 1219, f: .545, j: 200, h: 22.3, c: .12 },
  trois: { an: 1219, f: .548, j: 201, h: 7.4, c: .30 }, refonte: { an: 1219, f: .562, j: 206, h: 15.4, c: .34 },
  montee: { an: 1219, f: .70, j: 252, h: 14.8, c: .26 }, branle: { an: 1219, f: .712, j: 258, h: 16.9, c: .22 },
};
/** Une suite d'actions à part, que la scène n'attend pas ; elle tombe sans bruit si la scène s'arrête. */
const fil = f => f().catch(e => { if (!e?.fin) throw e; });
/** La cloche choisie : 0 la grande, 1 la petite. Rayon, note, poids en hommes. */
const RAYON = [.95, .66], NOTE = [196, 392];
/** Le nom, le texte coulé dans le bronze, et la lettre qui dort la tête en bas. */
const NOMS = [{ n: 'Oudarde', t: `OVDARDE`, e: 6 }, { n: 'Ameline', t: `AMELINE`, e: 5 }, { n: 'Marie', t: `MARIE`, e: 4 }];
const devise = n => '+ ' + NOMS[n].t + ' · AI · NOM · IOSSE · ME · FIST · ';

/** La cloche pendue à son portique, au pied de la tour : le nom vers le joueur, à l'ouest. o : { croute } */
const pendue = (Q, o = {}) => {
  const k = Q.k, M = Q.M, s = Q.s, [tx, tz] = k.T, n = s.choix.nom ?? 0, al = k.sain ? 0 : [-.5, 0, .55][s.choix.bronze ?? 1], c = new Cloche(M, k.R, { mode: 2, poli: o.croute ? .30 : .82, croute: o.croute, alliage: al }); Q.choses.push(c); k.po ||= Q.chose(portique(k.R), freeCraft()).pose(tx, GND, tz, PI / 2);
  const r = c.nomme(devise(n), s.choix.lettre ? NOMS[n].e : -1), u = 1 - (r.X[2] + r.X[1 + NOMS[n].t.length]) / 2; c.pose(tx, GND + PEND, tz, u * 2 * PI - PI); c.face = u; k.c = c; k.po.d = [1.35 * k.R, 2, 1.35 * k.R]; return c;
};
/** Où le vieux maître va s'asseoir pour l'écouter : au bout du pré, à l'ouest. */
const LOIN = [-98, 5];
/** Le plancher de la cage, dans la tour du midi. */
const HAUT = 41.0, axeTour = w => [w + 6.25, 12.5];
/** La cloche dans sa cage, là-haut. */
const perchee = (Q, o = {}) => {
  const k = Q.k, M = Q.M, s = Q.s, [x, z] = axeTour(k.w), n = s.choix.nom ?? 0, H = hautAxe(k.R), c = new Cloche(M, k.R, { mode: 2, poli: .86, n: o.n }); Q.choses.push(c); c.nomme(devise(n), s.choix.lettre ? NOMS[n].e : -1); Q.chose(cage(H), freeCraft()).pose(x, HAUT, z, 0); k.c = c; k.v = new Volante(Q, c, x, HAUT + H, z, 0, { l: 1.86, bz: 1.68, bras: 1.7 }); return k.v;
};
/** Elle sonne toute seule, vue d'en bas, entre les abat-sons. s : durée d'une demi-volée ; dure, repos : on la laisse souffler. */
const auLoin = (Q, v = .8, { s = 1.24, dure = 1e9, repos = 0 } = {}) => {
  const [x, z] = axeTour(Q.k.w), V = Q.k.v; let t = 0, i = 0, A = .9; return Q.chaque(dt => {
    const u = t % (dure + repos); t += dt; A += ((u < dure ? .9 : 0) - A) * min(1, dt * (u < dure ? .5 : .28)); const q = floor(t / s); V?.pose(A * Math.cos(t / s * PI), A * .47 * Math.cos(t / s * PI - .3)); if (q !== i) { i = q; if (A > .42) Q.J.son_?.sonne(Q.k.f, { v: v * (i % 2 ? 1 : .86) * min(1, A + .15), long: .9, ou: [x, HAUT + 3, z], portee: 220 }); }
  });
};
/** La voix de la cloche, telle qu'on l'a faite. */
const sorte = Q => { const c = Q.s.choix; return Q.k.sain ? 0 : c.froid ? 3 : [1, 0, 2][c.bronze ?? 1]; };
const sonne = (Q, v = 1.2, long = 1.3, st = sorte(Q)) => { const c = Q.k.c; Q.J.son_?.sonne(Q.k.f, { v, long, sorte: st, ou: [c.x, c.y + 1, c.z], portee: 160 }); };
/** Elle a sa voix : chacun l'entend à sa façon. */
const juste = async (Q, f) => {
  const S = Q.s, claire = S.choix.voix === 1; await Q.attend(1.6); if (!claire) { Q.crie('maitre', 'Entrez, entrez ! C’est ouvert !', 3.2); await Q.attend(2.6); } else await Q.attend(1.2); f.fin(); await Q.dit('josse', 'Alors ? Elle tremble bien. Mais comment elle est ?'); await Q.dit('aude', claire ? 'Elle a ma voix, papa.' : 'Elle a ta voix, papa.'); await Q.dit('josse', claire ? 'Ah. Alors, c’est comme ça.' : 'Je ne m’en souviens plus.'); if (!claire) await Q.dit('aude', 'Moi, si.'); Q.tait(); await Q.attend(1.0);
};
/** On propose de la monter. */
const monter = async Q => { await Q.rejoint('gilles', 'Gilles, le charpentier, regarde la tour.'); while (await Q.choix('gilles', 'La cage est prête, là-haut. On monte la cloche en septembre ?', ['En septembre.', 'Pas encore.'])) { await Q.dit('gilles', 'Elle a attendu quatre-vingts ans. Elle peut attendre le dîner.'); Q.tait(); await Q.attend(1); await Q.rejoint('gilles', 'Prévenez Gilles quand vous serez prêt.', 'Lui parler'); } Q.tait(); await Q.attend(.6); };

const ch = {
  titre: { rang: 'Chapitre neuf', nom: 'Les cloches', image: 'cloche' },
  texte: Q => (Q.s.choix.casse ? 'Avril 1221. Vous avez soixante-sept ans, Colin, et deux tours.' : 'Avril 1219. Vous avez soixante-cinq ans, Colin, et deux tours.') + ' On les voit à une demi-journée de marche. On ne les entend pas.',
  ouvrages: TOUT,
  pose(Q, i) {
    const M = Q.M, S = Q.S, s = Q.s, k = Q.k = {}, w = k.w = M.plan.D.xF, n = SC[i], t = TEMPS[n], voix = s.choix.voix ?? 0; s.prof = 1; s.rude = .1; s.bel = t.bel ?? .8; s.grue = false; s.cour = .5; s.qui = 'colin'; for (const id of TOUT) S.ouvrage(id, 1, { eq: 0, ...(/fond$/.test(id) ? { d: 1 } : /vout|vbas/.test(id) ? { strike: 1 } : {}) });
    s.flags.sacre = 2; s.flags.vieille = [0, 0]; s.flags.maison = s.choix.long ? 0 : 1; s.flags.peint = 1; for (const f of ['mur', 'bouche', 'portes']) delete s.flags[f];
    k.an = t.an + (s.choix.casse ? 2 : 0) + (i > 5 && s.faits['9refonte'] ? 1 : 0); S.date(k.an, t.f); S.atelier('puits', 'loge', 'forge'); S.gens({ tailleurs: 1, sculpteurs: 0, charpentiers: 1, forgerons: 1, verriers: 0, manoeuvres: 1 }); S.reserve({ pierre: .1, bois: .15, chaux: .05, fer: .1, plomb: 0, verre: 0, taille: .05 });
    Q.meteo({ cover: t.c, pluie: 0, vent: .32 }); M.jourFixe = t.j; Q.heure(t.h, true); Q.dh = .002; M.brasier = null; Q.pret(); k.ev = vitrer(Q); tetes(Q, { peint: 1, yeux: s.choix.yeux ?? 1 }); { const o = plante(M.P, M.trees.mat, w - 14.9, 14.7, 7.4); Q.suit({ ote() { M.P.remove(o); } }); }
    const pers = (id, x, z, v, g, o) => Q.qui(id, AGE[id] || id).pose(x, z, v, g, o); k.pers = pers; k.R = RAYON[voix]; k.f = NOTE[voix]; k.r = 1.10 * k.R + .37; k.P = [w - 12.5, 8.6]; k.T = [w - 8.6, 3.6]; k.F = [w - 15.6, 7.4]; k.sain = i > 5;
    { const b = k.b = i > 1 ? assise(w - 20.6, 12.4, k.P[0], k.P[1]) : assise(w - 17.6, 9.8, w - 5, 4.6); (s.choix.rose === 2 || s.choix.casse ? bancRond(Q) : Q.chose('banc')).pose(b.x, GND, b.z, b.a); }
    if (n === 'fondeur') {
      Q.Ma.pose(w - 24, 1.6, [w, 5]); Q.Ma.p = .82; pers('jehanne', w - 21.7, -.6, [w - 24, 1.6]); k.br = new Brouette(Q, w - 39.8, 4.0, PI / 2); pers('josse', w - 41, 4.0, PI / 2); pers('aude', w - 39.6, 1.6, PI / 2); Q.P.josse.salue = 0;
      pers('maitre', ...k.b.a2(.36, -.03), k.b.a, 'assis'); pers('perrin', w - 13.4, 12.9, [w - 18, 6]); pers('thibaud', w - 8.2, -5.0, [w, -3]);
    }
    if (n === 'terre') {
      const [tx, tz] = k.T, [px, pz] = k.P; Q.Ma.pose(w - 18.2, 3.6, [px + 1, pz - 2]); k.t = new Tour(Q, tx, tz, k.R, .5, { bal: 0 }); k.fo = new Fosse(Q, px, pz, k.r, hauteurMoule(k.R) - SAILLIE); Q.Ma.relief = (x, z) => k.fo.creux(x, z); Q.chose(moundGeo(1.35, .8, 4), freeCraft()).pose(px + 3.1, GND, pz + 2.4, .4);
      pers('perrin', px - 2.0, pz - 1.0, [w - 18, 3.6], 'repos', 'SHOVEL'); pers('josse', tx - 2.3, tz + 2.2, k.T); Q.P.josse.salue = 0; const A = k.au = [w - 13.9, 1.0]; k.aa = .35; Q.chose('auge').pose(A[0], GND, A[1], k.aa); pers('aude', A[0] - .9, A[1] + 1.5, [w - 18, 3.6]); pers('jehanne', w - 11.6, -.6, k.T); pers('maitre', ...k.b.a2(.36, -.03), k.b.a, 'assis'); pers('thibaud', w - 9.0, -7.6, [w - 12, -2]);
      k.pa = Q.chose(moundGeo(.50, .24, 9), freeCraft()).pose(A[0], GND + .10, A[1], k.aa); k.cr = [A[0] - 1.25, A[1] - .75]; Q.chose(moundGeo(.66, .40, 12), freeCraft()).pose(k.cr[0] - .3, GND, k.cr[1] - .3, 1); Q.chose(moundGeo(.50, .36, 14, WM.HAY), freeCraft()).pose(k.cr[0] - .62, GND, k.cr[1] - .62, 2);
    }
    if (n === 'montee') {
      const c = k.c = new Cloche(M, k.R, { mode: 2, poli: .84 }), q = s.choix.nom ?? 0, r = (Q.choses.push(c), c.nomme(devise(q), s.choix.lettre ? NOMS[q].e : -1)), u = 1 - (r.X[2] + r.X[1 + NOMS[q].t.length]) / 2; k.lv = new Levage(Q, c, [w - 5.4, 43.95, 10.45], 4.85, [[w - 9.4, 23.0], [w - 9.4, 26.3]], u * 2 * PI - PI);
      Q.Ma.pose(w - 17.4, 6.2, [w - 6, 12]); pers('gilles', w - 14.0, 21.0, [w - 17, 7]); pers('josse', w - 8.4, 8.4, [w - 5.4, 10.45]); Q.P.josse.salue = 0; pers('aude', w - 9.4, 7.0, [w - 5.4, 10.45]); pers('jehanne', w - 7.6, 6.2, [w - 3, 11]); pers('thibaud', w - 11.0, 4.6, [w - 5.4, 10.45]); pers('perrin', w - 16.4, 12.6, [w - 8, 16]); pers('maitre', ...k.b.a2(.36, -.03), k.b.a, 'assis'); pers('oudin', ...k.b.a2(-1.25, .1), k.b.a);
      k.eq = Q.foule(Array.from({ length: 12 }, (_, j) => [['macon', 'manoeuvre', 'charpentier', 'manoeuvre', 'terrassier', 'macon'][j % 6], w - 17.4 + .8 * (j % 6), 25.4 + .8 * floor(j / 6), [w - 13, 19]]), null, 'eq'); for (const A of k.eq) A.dehors = [A.p.x, A.p.z];
    }
    if (n === 'branle') {
      const [x, z] = axeTour(w), y = HAUT + .01, pl = (a, b) => Math.abs(a - x) < 5.15 && Math.abs(b - z) < 5.15 ? y : y - 30, ici = (id, a, b, v) => { const A = pers(id, x + a, z + b, v); A.sol = y; return A; }; perchee(Q); Q.Ma.pose(x + 4.4, z + 4.0, [x + 1.2, z + .4], { y, sol: pl, bois: 1 }); ici('gilles', 3.7, -3.4, [x + 4, z + 3]); ici('josse', 2.4, 3.9, [x + 4, z + 4]); ici('aude', 3.6, 2.6, [x + 4.4, z + 4]); ici('thibaud', 4.75, -4.7, [x + 4, z + 3]); Q.P.josse.salue = 0;
    }
    if (n === 'trois' || n === 'refonte') {
      const [px, pz] = k.P, [tx, tz] = k.T, [fx, fz] = k.F; k.fo = new Fosse(Q, px, pz, k.r, hauteurMoule(k.R) - SAILLIE); Q.Ma.relief = (x, z) => k.fo.creux(x, z); k.fr = new Four(Q, fx, fz, px, pz, SAILLIE, k.R); k.fr.am = .4; k.fr.r.montre(false); Q.chose(moundGeo(1.35, .8, 4), freeCraft()).pose(px + 3.1, GND, pz + 2.4, .4).montre(n === 'refonte');
      if (n === 'trois') {
        M.pose = .80; k.fo.comble(1); k.fr.monte(1, .015); Q.Ma.pose(w - 10.4, 3.4, [px, pz]); pers('perrin', px + .15, pz + (voix ? .62 : .80), PI / 2, 'gisant'); Q.P.perrin.salue = 0; pers('josse', px + 1.9, pz - 1.3, k.P); Q.P.josse.salue = 0; pers('aude', px - .5, pz - 2.3, k.P); pers('maitre', ...k.b.a2(.36, -.03), k.b.a, 'assis'); pers('jehanne', w - 5.6, -2.4, k.P); pers('thibaud', w - 4.8, -1.2, k.P);
      } else {
        k.fo.comble(0); const c = pendue(Q); if (s.choix.froid) c.u.uA.value.w = 1.05; else if (s.choix.bronze === 2) c.u.uA.value.w = 1.3; c.u.uB.value.z = c.face + .035; Q.Ma.pose(tx - 4.6, tz + .5, k.T); pers('josse', tx - 1.2, tz - 2.1, k.T); Q.P.josse.salue = 0; pers('aude', tx - 2.6, tz - 2.5, [tx - 4, tz]); pers('perrin', tx - 2.0, tz + 2.6, k.T); pers('jehanne', tx - 3.2, tz + 2.2, k.T); pers('thibaud', tx + 1.4, tz + 3.0, k.T); pers('gilles', w - 12.4, -1.6, [w, 9]); pers('maitre', ...k.b.a2(.36, -.03), k.b.a, 'assis'); pers('oudin', ...k.b.a2(-1.25, .1), k.b.a);
      }
    }
    if (n === 'bronze' || n === 'coulee') {
      const [px, pz] = k.P, [fx, fz] = k.F, nuit = n === 'coulee'; k.fo = new Fosse(Q, px, pz, k.r, hauteurMoule(k.R) - SAILLIE); Q.Ma.relief = (x, z) => k.fo.creux(x, z); k.mo = new Chape(Q, k.R).pose(px, GND - k.fo.h, pz, .4); k.fr = new Four(Q, fx, fz, px, pz, SAILLIE, k.R); k.fr.am = .4; k.fr.r.montre(false);
      k.sf = new Soufflerie(Q, k.fr); k.tb = new Compte(Q, w - 18.4, 3.9, PI); if (!nuit) Q.chose(moundGeo(1.35, .8, 4), freeCraft()).pose(px + 3.1, GND, pz + 2.4, .4);
    }
    if (n === 'bronze') {
      k.sf.stop(); k.ba = new Barres(Q, w - 11.4, 1.8, O); Q.Ma.pose(w - 17.6, .6, [w - 10, 2.6]); pers('josse', w - 10.4, .5, [w - 14, 1.8]); Q.P.josse.salue = 0; pers('aude', w - 10.5, 3.1, [w - 13, 1.8]); pers('jehanne', w - 14.4, 3.9, [w - 17, 2]); pers('maitre', ...k.b.a2(.36, -.03), k.b.a, 'assis');
      pers('oudin', ...k.b.a2(-1.25, .1), k.b.a); pers('ameline', w - 20.6, 7.2, [w - 17, 4]); k.pot = Q.suit(marmite(M)).pose(w - 20.15, GND, 6.75, .6); k.pot.tenue = TENUES.marmite; pers('thibaud', w - 9.4, -3.6, [w - 14, 0]); pers('perrin', w - 13.6, 11.4, k.P, 'repos', 'SHOVEL');
    }
    if (n === 'coulee') {
      for (const o of k.tb.cu) o.montre(false); k.et = s.choix.etain ?? [1, 2, 4][s.choix.bronze ?? 1]; k.tb.et.forEach((o, j) => o.montre(j < k.et)); k.fo.comble(1); k.pn = Q.chose('panier').pose(k.P[0], GND + .47, k.P[1], .7, PI); k.fr.flammes(1); G.uFeu.value.set(k.F[0], GND + 2.0, k.F[1], .55);
      Q.Ma.pose(w - 20.2, 2.6, [w - 14, 7.4]); pers('josse', ...[0, 2].map(j => k.fr.au(-.5, 0, -2.1)[j]), [w - 18, 4]); Q.P.josse.salue = 0; k.sf.monte(pers('thibaud', w - 19, 6, 0)); pers('maitre', ...k.b.a2(.36, -.03), k.b.a, 'assis'); pers('ameline', ...k.b.a2(-.36, -.03), k.b.a, 'assis');
      const L = [pers('perrin', 0, 0, 0), pers('aude', 0, 0, 0), pers('mahaut', 0, 0, 0), pers('jehanne', 0, 0, 0), ...(voix ? [] : [pers('oudin', 0, 0, 0), pers('gilles', 0, 0, 0)])]; k.ro = new Ronde(Q, k.P, k.r - .22, L, -1.85).pose(); if (voix) { pers('oudin', ...k.b.a2(-1.25, .1), k.b.a); }
      Q.foule([['femme', .35], ['bourgeois', .62], ['manant', .90, 1], ['enfant', 1.10], ['femme', 1.34, 1], ['moine', 2.25], ['macon', 2.50], ['femme', 2.72, 1]].map(([r, t, q], j) => { const d = j < 5 ? 5.4 + .5 * (j % 2) : 6.6; return [r, k.P[0] + cos(t) * d, k.P[1] + sin(t) * d, k.P, q ? 'frappe' : 'repos']; }), [k.F[0], GND + 1.4, k.F[1]], 'nuit');
    }
  },
  scenes: [
    // ── Le fondeur ──────────────────────────────────────────────────────────
    async Q => {
      const k = Q.k, m = Q.Ma, S = Q.s, w = k.w, j = Q.P.jehanne, J = Q.P.josse, A = Q.P.aude, br = k.br; await Q.attend(2.4);
      await Q.dits(['jehanne', 'Maître, vous allez tomber en arrière.'], ['jehanne', 'Écoutez, plutôt. Derrière vous.']); Q.tait(); br.suit(J); let la = 0; fil(async () => { await J.va(w - 20.6, 4.2, { porte: 'BROUETTE' }); await J.va(w - 18.2, 3.0, { porte: 'BROUETTE', a: PI }); br.suit(null); await Q.attend(.4); await J.va(w - 16.9, 2.6); await J.va(w - 16.8, 1.2, { a: O }); la = 1; });
      A.va(m.x - 2.3, m.z + .5, { a: [m.x, m.z], vite: 1 }); Q.but('Retournez-vous : quelqu’un arrive par la rue.', A); { let t = 0; const f = Q.chaque(dt => { t += dt; }); await Q.quand(() => { const x = A.x - m.x, z = A.z - m.z, d = hypot(x, z) || 1; return t > 1.2 && (-sin(m.a) * x - cos(m.a) * z) / d > .72 || t > 9; }); f(); } Q.but(null); await Promise.race([Q.quand(() => hypot(A.x - m.x, A.z - m.z) < 3.4), Q.attend(7)]); A.halte(); A.tourne([m.x, m.z]);
      { const r = await Q.choix('aude', 'C’est ici, les deux tours qui ne disent rien ?', ['C’est ici.', 'Elles réfléchissent.']); await Q.dit('aude', r ? 'Papa aussi. Il fait ça très bien.' : 'Elles sont grandes, pour ne rien dire.'); }
      await Q.dits(['aude', 'Lui, c’est Josse. Il fait des cloches depuis trente ans. Il n’entend plus rien.'], ['aude', 'Parlez bien en face, il lit sur les lèvres. Avec les barbus, il devine.']); Q.tait(); A.va(w - 19.0, 3.5, { a: [w - 19.6, 1.4], vite: 1 }); j.va(w - 19.8, -.9, { a: [w - 18.2, 1.4] });
      Q.but('Suivez la brouette, jusqu’aux portes.', () => [br.x, GND + 1.5, br.z]); await Promise.race([Q.quand(() => la), Q.attend(15)]); await Q.rejoint('josse', 'Josse a posé sa brouette, devant les portes.'); { const r = await Q.choix('josse', 'Alors. Quelle voix voulez-vous ?', ['Une voix qu’on entende de loin.', 'Comment faites-vous, sans oreilles ?']); if (r) await Q.dit('aude', 'Il pose la main dessus. Moi, j’écoute.'); await Q.dit('josse', r ? 'Alors ? De loin ? Tout dépend par qui.' : 'De loin. Tout dépend par qui.'); } Q.tait(); J.tourne(O);
      const lieu = i => () => br.pt(i, O), quoi = i => ({ ou: lieu(i), nom: i ? 'Frapper la grande' : 'Frapper la petite', cle: i, ic: 'frappe', r: 1.45 }), coup = i => tape(Q, br.pt(i, O), 1, null, { a: O, tout: 1, d: .98, h: 1.46, son: i ? 'grande' : 'petite', fn: () => br.pousse(i, 1.7), vue: [br.pt(i, O)[0], GND + 1.12, br.pt(i, O)[2]] }), vu = {};
      while (!vu[0] || !vu[1]) { const i = await Q.un([0, 1].filter(q => !vu[q]).map(quoi), vu[0] || vu[1] ? 'Et l’autre ?' : 'Frappez les deux cloches de la brouette.', lieu(vu[0] ? 1 : 0)); Q.but(null); vu[i] = 1; const g = coup(i); await Q.attend(1.15); if (i) Q.crie('maitre', 'Oui ? Entrez !', 2.8); await g; await Q.attend(.5); await Q.dit('aude', i ? 'Grande, elle parle.' : 'Petite, elle chante.'); Q.tait(); }
      await Q.dit('josse', 'Moi, je fais la voix qu’on me demande. Demandez à ceux qui l’entendront.'); Q.tait();
      await Q.besoins('9', [
        { k: 'maitre', qui: 'maitre', nom: 'Parler au maître', but: 'Le maître est sur le banc. Il attend que quelqu’un entre.', async fait() { const r = await Q.choix('maitre', 'On a frappé, non ? J’ai dit d’entrer.', ['C’était une cloche.', 'Je suis entré.']); await Q.dit('maitre', r ? 'Bien. Il y a de la place, sur le banc.' : 'Ah. Alors elle est forte.'); await Q.dit('maitre', 'Les merles, je ne les entends plus. Les charrettes, encore.'); } },
        { k: 'perrin', qui: 'perrin', nom: 'Parler à Perrin', but: 'Perrin regarde pousser son tilleul.', async fait() { await Q.dits(['perrin', 'De ma vigne, j’entends le tonnerre. Les enfants qui crient, jamais.'], ['perrin', 'C’est même pour ça que j’ai pris une vigne.']); } },
        { k: 'thibaud', qui: 'thibaud', nom: 'Parler à Thibaud', but: 'Thibaud vous attend, devant les portes.', async fait() { await Q.dits(['thibaud', 'Et qui va la sonner, votre cloche ? Moi. Tous les matins.'], ['thibaud', 'Une petite, je la sonne seul. Une grande, il faudra être trois.']); } },
      ], { txt: 'Demandez aux gens ce qu’ils entendent encore.' }); Q.apprend('voix'); await Q.attend(.5);
      await Q.rejoint('josse', 'Retournez voir Josse, et ses deux cloches.'); await Q.dit('josse', 'Alors ? Frappez celle qu’il vous faut.'); Q.tait(); let c = null;
      while (c == null) { const i = await Q.un([quoi(0), quoi(1)], 'Quelle voix, pour la tour ? Frappez-la.', lieu(1)); Q.but(null); await coup(i); await Q.attend(.4); if (!await Q.choix('josse', i ? 'La grande. Elle pèsera soixante hommes.' : 'La petite. Elle pèsera vingt hommes.', ['Celle-là.', 'Je frappe encore.'])) c = i; }
      S.choix.voix = c ? 0 : 1; await Q.dit('aude', c ? 'Sans compter la corde.' : 'On la montera avant midi.'); await Q.dit('josse', 'Il me faut un trou, de la terre et du crottin.'); Q.tait(); await Q.attend(.4); Q.crie('perrin', 'Un trou ? J’arrive !', 3); Q.P.perrin.va(w - 14.6, 5.4, { a: [w - 17, 1.3], vite: 1 }); await Q.attend(2.2); await Q.rejoint('jehanne', 'Jehanne attend votre signe pour commencer.');
      while (await Q.choix('jehanne', 'On commence, maître ?', ['On commence.', 'Pas encore.'])) { await Q.dit('jehanne', 'Prenez votre temps. Perrin a déjà pris sa pelle.'); Q.tait(); await Q.attend(1); await Q.rejoint('jehanne', 'Prévenez Jehanne quand vous serez prêt.', 'Lui parler'); } Q.tait(); await Q.attend(.6);
    },

    // ── La terre ────────────────────────────────────────────────────────────
    { avant: 'Une cloche se fait dehors, au pied de sa tour. Finie, elle est trop lourde pour voyager. En mai, Perrin creuse, Josse pétrit, et Aude commande.', async joue(Q) {
      const k = Q.k, M = Q.M, m = Q.Ma, S = Q.s, w = k.w, T = k.t, [tx, tz] = k.T, [px, pz] = k.P, J = Q.P.josse, A = Q.P.aude, [ax, az] = k.au; await Q.attend(1.2);
      await Q.rejoint('perrin', 'Perrin vous appelle, au bord de sa fosse.'); await Q.dits(['perrin', 'Regardez-moi ça. Rond.', { montre: [px, GND - .6, pz] }], ['perrin', 'C’est mon dernier trou. Je l’ai soigné.']); Q.tait();
      await Q.rejoint('aude', 'Aude vous attend, les mains dans la terre.'); await Q.dits(['aude', 'Papa fait trois cloches, l’une sur l’autre. Une en terre, une en suif, une en terre.'], ['aude', 'Après, on chauffe. Le suif s’en va, et le bronze prend sa place.'], ['aude', 'Mais d’abord, il manque le crottin. Ne faites pas cette tête.', { montre: [k.cr[0], GND + .3, k.cr[1]] }]); Q.tait();
      await Q.agit([ax, GND + .35, az], 'Mêler la terre', 'Mettez du crottin dans la terre de Josse.', { ic: 'main', r: 1.5 }); Q.but(null); const q = devant(Q, ax, GND + .30, az, 1.16, { h: 1.52, a: atan2(-1, .55) }); await Q.attend(.8);
      for (let i = 0; i < 2; i++) { await Q.toc(i ? 'Encore' : 'Verser', 'main'); await verse(Q, 'panier', [k.cr[0], GND + .10, k.cr[1]], [ax, GND + .16, az], q, [.34, .27, .14], v => { k.pa.oriente(ax, GND + .10, az, k.pa.m.quaternion, { x: 1 + .10 * (i + v), y: 1 + .22 * (i + v), z: 1 + .10 * (i + v) }); }); if (!i) { Q.P.thibaud.va(ax + 2.1, az - 1.5, { a: [ax, az], vite: 1 }); } }
      Q.crie('aude', 'La terre seule se fend en séchant. Avec le crottin, elle respire.', 5); await gache(Q, ax, GND + .10, az, q, 3, 'Mêlez bien le tout.'); m.defige(q.x, q.z); await Q.attend(.3); await Q.dits(['thibaud', 'C’est du crottin ? Dans la cloche de Notre-Dame ?'], ['aude', 'Ça brûle avant d’être bénit.']); Q.tait(); Q.P.thibaud.va(w - 10.6, -4.6, { a: k.T });
      await Q.rejoint('josse', 'Josse vous attend, près de sa cloche de terre.'); J.tourne([m.x, m.z]); await Q.dits(['josse', 'Mon père tournait ses cloches couchées, comme une broche.'], ['josse', 'Moi, je laisse la cloche tranquille. C’est la planche qui tourne. Poussez.']); Q.tait(); J.va(tx - 3.1, tz + 1.5, { a: k.T }); A.va(tx - 2.9, tz - 1.9, { a: k.T, vite: 1 });
      { const p = T.au(T.rj, .9, -.1); await Q.agit([p[0], p[1], p[2]], 'Pousser la planche', 'Prenez la barre de la planche.', { ic: 'main', r: 1.6 }); Q.but(null); let n = 0; const D = ['Le ventre d’abord. Doucement, il est chatouilleux.', 'Un tour pour l’ôter, un tour pour lisser.', 'Encore un. Papa regarde.']; await trousse(Q, T, 2, 'Poussez la planche, tout autour.', { fn: v => { if (n < 3 && v > [.22, .85, 1.35][n]) Q.crie('aude', D[n++], 3.2); } }); }
      await Q.attend(.4); J.tourne(k.T); await Q.dit('josse', 'Ronde. Je ne l’entends pas, mais je la vois.'); Q.tait(); await Q.attend(.4);
      await Q.ellipse('La terre sèche. Dessus, on met du suif, et on retourne la planche. En trois semaines la cloche est là, toute blanche. Elle sent la chandelle.', async () => {
        M.jourFixe = 163; Q.S.date(k.an, .45); T.planche(false); T.c.montre(false); k.c = new Cloche(M, k.R, { mode: 1 }); Q.choses.push(k.c); k.c.pose(tx, GND + .16, tz, 2.30); k.pa.montre(false); m.pose(tx - 5.6, tz + 1.4, k.T); const p = k.pers; Q.P.josse.p.fade = 0; p('josse', tx - 2.6, tz + 1.8, [tx - 5, tz + 1]); p('aude', tx - 2.7, tz - 1.5, [tx - 5, tz + 1]); p('jehanne', tx - 4.2, tz - 2.4, k.T); p('thibaud', tx - 1.4, tz - 3.6, k.T); p('ameline', tx - 2.9, tz - 3.9, k.T); p('maitre', tx - 5.4, tz - 1.6, k.T); p('perrin', px - 1.9, pz - 1.4, k.T);
      }, { h: 10.9 });
      await Q.rejoint('aude', 'Aude garde la cloche blanche.'); await Q.dits(['aude', 'Ne respirez pas trop près. Elle fond.'], ['jehanne', 'Il lui faut un nom. Sans nom, on ne sait pas qui appelle.'], ['ameline', 'Pas le mien. On me crierait dessus tous les matins.']); Q.tait(); await Q.dits(['thibaud', 'Marie. C’est l’usage. J’en connais quarante.'], ['maitre', 'Oudarde. Il disait que le soleil repasse.']); Q.tait(); await Q.attend(.3);
      const n = S.choix.nom = await Q.choix('jehanne', 'Alors, maître ? Comment on l’appelle ?', ['Oudarde.', 'Ameline.', 'Marie.']); await Q.dit(['maitre', 'ameline', 'thibaud'][n], ['Elle sera toujours en avance.', 'Colin ! … Bon. Mais pas avant six heures.', 'Quarante et une.'][n]); Q.tait();
      await Q.rejoint('josse', 'Josse a préparé les lettres, en cire.'); J.tourne([m.x, m.z]); await Q.dit('josse', 'Oudarde ai nom, Josse me fit. Posez, moi j’ai de trop gros doigts.'.replace('Oudarde', NOMS[n].n)); Q.tait(); J.va(tx - 2.2, tz + 2.6, { a: k.T });
      const tx0 = devise(n), L = NOMS[n].t.length, fins = [2 + L + 2, 2 + L + 14, tx0.length]; await lettres(Q, k.c, [tx0, NOMS[n].e], fins, 'Posez les lettres sur le suif, une par une.'); await Q.attend(.3);
      { const r = k.c.nomme(tx0, NOMS[n].e), u = 1 - r.X[NOMS[n].e], e = k.c.peau(u, 1.42, .55), v = k.c.peau(u, 1.42, 0); m.fige([e[0], e[1] + .06, e[2]], v, 1.3); await Q.attend(1.5); Q.J.son('appel'); await Q.dit('aude', 'Il y en a une qui dort la tête en bas.'); const c = S.choix.lettre = await Q.choix('aude', 'On la réveille ?', ['On la redresse.', 'Qu’elle dorme.']); if (!c) { Q.J.son('pose'); k.c.nomme(tx0, -1); await Q.attend(.7); await Q.dit('josse', 'Bien. Bien droite.'); } else await Q.dits(['josse', 'Personne ne la verra, là-haut.'], ['aude', 'Les pigeons.']); Q.tait(); const d = k.c.peau(u, 1.42, 1.3); m.defige(d[0], d[2]); }
      await Q.attend(.4); await Q.rejoint('josse', 'Josse attend votre signe.'); J.tourne([m.x, m.z]); while (await Q.choix('josse', 'On l’habille de terre, et on la descend. Prêt ?', ['On la descend.', 'Pas encore.'])) { await Q.dit('josse', 'Regardez-la bien. Elle ne sera plus jamais blanche.'); Q.tait(); await Q.attend(1); await Q.rejoint('josse', 'Prévenez Josse quand vous serez prêt.', 'Lui parler'); } Q.tait(); await Q.attend(.6);
    } },

    // ── Quatre pour un ──────────────────────────────────────────────────────
    { avant: 'Juillet. Le moule est au fond du trou, vidé de son suif. À côté, Josse a bâti un four plus haut que lui. Reste à savoir ce qu’on y met.', async joue(Q) {
      const k = Q.k, M = Q.M, m = Q.Ma, S = Q.s, B = k.ba, fr = k.fr, J = Q.P.josse, vu = {}; await Q.attend(1.2);
      await Q.rejoint('josse', 'Josse a pendu trois barres. Allez voir.'); J.tourne([m.x, m.z]); await Q.dits(['josse', 'Une cloche, c’est du cuivre, et un peu d’étain. Tout est dans le peu.'], ['josse', 'J’en ai fondu trois. Frappez. Moi, je regarde votre tête.']); Q.tait();
      const NM = ['Frapper la rouge', 'Frapper la dorée', 'Frapper la blanche'], DJ = ['Huit parts de cuivre, une part d’étain.', 'Quatre parts de cuivre, une part d’étain.', 'Deux parts de cuivre, une part d’étain.'], DA = ['Elle tousse.', 'Celle-là, elle chante.', 'Oh ! Elle chante encore plus haut.'];
      const coup = (i, son, fn) => tape(Q, B.pt(i), 1, null, { a: B.a, tout: 1, d: .92, h: 1.48, son, fn, vue: [B.x, GND + 1.12, B.pt(i)[2] * .7 + B.z * .3] }), nb = () => Object.keys(vu).length;
      while (nb() < 3) {
        const i = await Q.un([0, 1, 2].filter(q => !vu[q]).map(q => ({ ou: () => B.pt(q), nom: NM[q], cle: q, ic: 'frappe', r: 1.35 })), nb() ? 'Et les autres ?' : 'Frappez les trois barres.', () => B.pt([0, 1, 2].find(q => !vu[q]))); Q.but(null); vu[i] = 1; await coup(i, 'barre' + i, () => B.pousse(i, 2.4)); await Q.attend(.5); await Q.dit('josse', DJ[i]); await Q.dit('aude', DA[i]); Q.tait();
        if (i === 2) { await Q.agit(() => B.pt(2), 'Frapper encore', 'Encore un coup sur la blanche, pour voir.', { ic: 'frappe', r: 1.35 }); Q.but(null); await coup(2, 'casse', () => B.casse()); await Q.attend(.6); await Q.dits(['aude', 'Elle chantait bien, pourtant.'], ['josse', 'Trop d’étain, c’est du verre.']); Q.tait(); }
      }
      Q.apprend('bronze'); await Q.attend(.6);
      await Q.rejoint('aude', 'Aude ramasse les morceaux.'); await Q.dits(['aude', 'L’autre fois, c’était une bonne barre. Il l’a mise chaude dans l’eau, pour aller plus vite. Clac.'], ['josse', 'J’étais jeune.'], ['aude', 'C’était l’an dernier.']); Q.tait(); Q.apprend('froid'); await Q.attend(.5);
      Q.crie('jehanne', 'Maître ! Les gens ont apporté du bronze.', 3.2); await Q.attend(1.4); const F = () => [fr.x, GND + 1.35, fr.z], sn = (f, v, l) => Q.J.son_?.sonne(f, { v, long: l, ou: F(), portee: 30 });
      const porte = async (o, nom, txt, son) => { Q.tient(o); await Q.agit(F, nom, txt, { ic: 'pose', r: 2.2 }); Q.but(null); await enfourne(Q, fr, o, { froid: son }); };
      await Q.besoins('9', [
        { k: 'pot', qui: 'ameline', nom: 'Parler à Ameline', but: 'Ameline a posé sa marmite par terre. Elle ne la quitte pas.', async fait() { await Q.dit('ameline', 'Elle a fait soixante ans de soupe. Elle peut bien faire une note.'); Q.tait(); await porte(k.pot, 'La mettre au four', 'Portez la marmite d’Ameline au four.', () => { Q.J.son('clair'); sn(415, .5, .5); }); Q.crie('perrin', 'Et la soupe, ce soir ?', 3); } },
        { k: 'diner', qui: 'thibaud', nom: 'Parler à Thibaud', but: 'Thibaud cache quelque chose dans sa manche.', async fait() { await Q.dit('thibaud', 'C’est la cloche du dîner. C’est dire si j’y crois.'); Q.tait(); const o = Q.suit(clochette(M, .085)); o.tenue = TENUES.clochette; await porte(o, 'La mettre au four', 'Portez la cloche du dîner au four.', () => sn(1396, .7, .8)); Q.crie('thibaud', 'J’ai déjà faim.', 3); } },
        { k: 'grelot', qui: 'oudin', nom: 'Parler à Oudin', but: 'Le fils de Jehanne attend, le poing fermé.', async fait() { await Q.dit('oudin', 'C’est mon grelot. Tout seul, il ne sonne pas fort.'); Q.tait(); await porte(Q.suit(grelot(M)), 'Le mettre au four', 'Portez le grelot d’Oudin au four.', () => sn(2637, .35, .25)); Q.crie('oudin', 'Maintenant, on va l’entendre.', 3); } },
      ], { txt: 'Des gens ont apporté du bronze pour la cloche.' }); await Q.attend(.5);
      J.va(k.tb.x - 1.6, k.tb.z - .3, { a: [k.tb.x, k.tb.z - 1.2] }); await Q.rejoint('josse', 'Josse compte le cuivre, sur la table.'); J.tourne([m.x, m.z]); await Q.dits(['josse', 'Huit pains de cuivre. L’étain vient d’Angleterre, et il se fait payer.'], ['josse', 'Combien de pains d’étain ? C’est vous, le maître.']); Q.tait();
      await Q.agit(k.tb.au(0, .85, .1), 'Compter l’étain', 'Comptez l’étain, devant les pains de cuivre.', { ic: 'main', r: 1.5 }); Q.but(null); const n = S.choix.etain = await k.tb.joue('Huit pains de cuivre. Et combien d’étain ?'); S.choix.bronze = n < 2 ? 0 : n > 2 ? 2 : 1;
      await Q.dit('josse', ['', 'Un pain.', 'Deux pains.', 'Trois pains.', 'Quatre pains.', 'Cinq pains.'][n] + ' Bien. C’est vous qui l’écouterez.'); Q.tait(); await Q.attend(.5); await Q.rejoint('jehanne', 'Jehanne attend votre signe.');
      while (await Q.choix('jehanne', 'On allumera la nuit. Josse dit que le feu se lit mieux dans le noir. Prêt ?', ['À cette nuit.', 'Pas encore.'])) { await Q.dit('jehanne', 'Reposez-vous. La nuit sera longue, et chaude.'); Q.tait(); await Q.attend(1); await Q.rejoint('jehanne', 'Prévenez Jehanne quand vous serez prêt.', 'Lui parler'); } Q.tait(); await Q.attend(.6);
    } },

    // ── La coulée ───────────────────────────────────────────────────────────
    { avant: 'La fosse est rebouchée. Depuis midi, le four gronde. La nuit est tombée, et personne en ville n’a envie de dormir.', async joue(Q) {
      const k = Q.k, M = Q.M, m = Q.Ma, S = Q.s, fr = k.fr, fo = k.fo, D = k.ro, J = Q.P.josse, A = Q.P.aude, P = Q.P.perrin, sol = q => fr.au(...q); await Q.attend(1.4); Q.crie('thibaud', 'Un chanoine, c’est plein d’air !', 3.5);
      await Q.rejoint('josse', 'Josse vous attend, près du four.'); J.tourne([m.x, m.z]); await Q.dits(['josse', 'Le feu est presque prêt. La terre, non. Elle est molle.'], ['josse', 'Le bronze pousse. Si la terre cède, le moule s’ouvre, et on a une flaque.'], ['aude', 'Il faut la tasser. Papa a une méthode.']); Q.tait(); await Q.attend(.3); await Q.dit('perrin', 'C’est mon dernier trou. Je veux bien danser dessus.', { loin: 1 }); Q.tait();
      { const q = D.place(0); await Q.agit([q[0], GND + .9, q[1]], 'Entrer dans la ronde', 'On vous garde une place, sur la fosse.', { ic: 'marche', r: 1.5 }); Q.but(null); let e = 0; const b = .27 / fo.h; await danse(Q, D, 15, 'Dansez. La terre se tasse sous les pieds.', v => { D.y = -.27 * v; fo.comble(1 - b * v); if (!e && v > .25) { e = 1; Q.crie('mahaut', 'Cette fois, on regarde ses pieds.', 3.2); } else if (e === 1 && v > .62) { e = 2; Q.crie('aude', 'Papa tape à côté. Il n’entend pas la chanson.', 3.4); } });
        D.fini(); await Q.attend(.4); await Q.dit('perrin', 'Un pied de moins. Et moi, vingt ans de moins.'); Q.tait(); P.fait('pelle', 'SHOVEL'); for (let i = 0; i < 3; i++) { Q.J.son('terre'); for (let j = 0; j < 5; j++) M.fx.puff(k.P[0] + (random() - .5) * 2, GND, k.P[1] + (random() - .5) * 2, .6, [.42, .33, .22], [0, .25, 0], 1.2); await Q.anime(.8, v => { fo.comble(1 - b * (1 - (i + v) / 3)); }); } P.fait('repos'); k.pn.montre(false); fr.r.montre(true); Q.J.son('argile'); }
      const va = (A, q, v) => { const [x, , z] = sol(q); return A.va(x, z, { a: v || k.P }); }; va(J, [3.7, 0, -1.35], sol([0, 0, 0])); va(A, [3.6, 0, .35], sol([0, 0, 0])); va(Q.P.jehanne, [1.9, 0, 2.5]); P.va(k.P[0] - .4, k.P[1] + 2.9, { a: k.P }); Q.P.mahaut.va(k.P[0] + 1.2, k.P[1] + 2.7, { a: k.P }); Q.P.gilles?.va(k.P[0] + 2.2, k.P[1] + 2.0, { a: k.P }); if (S.choix.voix !== 1) Q.P.oudin.va(...k.b.a2(-1.25, .1), { a: k.b.a });
      { await Q.attend(.6); const o = k.tb.et[0]; await Q.prend(o, 'Prendre l’étain', 'Prenez l’étain, sur la table.'); await Q.dits(['aude', 'La flamme est jaune. Quand elle verdit, le cuivre est fondu.', { libre: 1 }], ['aude', 'L’étain, c’est à la fin. Il brûle vite.', { libre: 1 }]); Q.tait(); let v = 0, t = 0, e = 0; const f = Q.chaque(dt => { t += dt; const q = t > 11 ? 7 : t > 8 ? 3 : 0; if (q !== v) { v = q; fr.flammes(q > 3 ? 1.15 : 1, q); } if (e < 1 && t > 22) { e = 1; Q.crie('aude', 'Elle est verte, non ?', 3); } });
        for (let i = 0; ; i++) { await Q.agit(() => [fr.x, GND + 1.35, fr.z], 'Jeter l’étain', 'Jetez l’étain quand la flamme sera verte.', { ic: 'pose', r: 2.2 }); if (v > 3) break; Q.crie('josse', ['Pas encore. Elle est jaune.', 'Patience.', 'Regardez-la bien.'][i % 3], 2.4); await Q.attend(1.5); } f(); Q.but(null); await enfourne(Q, fr, o, { vif: 1.1 }); for (let i = 1; i < k.et; i++) { const q = k.tb.et[i]; Q.tient(q); await Q.toc('Encore un', 'pose'); await enfourne(Q, fr, q, { vif: 1.1, fort: 1.2 }); } }
      await Q.dit('josse', 'Maintenant ! Percez !', { loin: 1 }); Q.tait(); await Q.agit(sol([0, .42, .1]), 'Prendre la barre', 'Percez le bouchon du four, vite.', { ic: 'main', r: 1.5 }); Q.but(null);
      const dit = e => { if (e === 'mi') Q.crie('josse', 'D’un seul trait ! Elle a soif !', 2.8); if (e === 'gronde') Q.crie('josse', 'Je l’entends. Par les pieds !', 3); if (e === 'plein') Q.crie('aude', 'Elle est pleine ! Lâchez !', 2.4); if (e === 'encore') Q.crie('josse', 'Encore ! Elle n’est pas pleine !', 2.4); if (e === 'deborde') Q.crie('aude', 'Lâchez ! Elle recrache !', 2.4); };
      const r = await coule(Q, fr, 3, ['Enfoncez le bouchon du four.', 'Tenez : tant que vous tenez, le bronze coule.'], dit); S.choix.fossette = r.bave ? 1 : 0; const q = sol([-.1, 0, 1.5]); m.defige(q[0], q[2]); { const U = G.uFeu.value, w0 = U.w; Q.anime(14, v => { U.w = lerp(w0, .45, v); fr.monte(1, lerp(1, .12, v)); }, false); }
      await Q.attend(.9); await Q.dit('jehanne', 'Regardez les statues. On dirait qu’elles ont chaud.', { montre: [k.w - 1.6, 3.3, 2.0] }); Q.tait(); await Q.attend(1.6); await Q.rejoint('josse', 'Josse a posé la main sur la terre.'); J.tourne([m.x, m.z]); await Q.dits(['josse', 'Elle est dedans.'], ['aude', 'Il l’a entendue. C’est la première fois depuis longtemps.']); Q.tait(); await Q.attend(.5);
      await Q.rejoint('jehanne', 'Jehanne reste là, à regarder la terre.'); while (await Q.choix('jehanne', 'Et maintenant ? On va dormir ?', ['On va dormir.', 'Je reste encore un peu.'])) { await Q.dit('jehanne', 'Moi non plus, je n’ai pas envie de rentrer.'); Q.tait(); await Q.attend(1); await Q.rejoint('jehanne', 'Prévenez Jehanne quand vous voudrez dormir.', 'Lui parler'); } Q.tait(); await Q.attend(.6);
    } },

    // ── Trois jours ─────────────────────────────────────────────────────────
    { avant: 'Le matin. La ville s’est couchée tard. Au pied de la tour, la terre fume encore un peu.', async joue(Q) {
      const k = Q.k, M = Q.M, m = Q.Ma, S = Q.s, [px, pz] = k.P, [tx, tz] = k.T, J = Q.P.josse, A = Q.P.aude, P = Q.P.perrin; await Q.attend(1.4);
      await Q.rejoint('perrin', 'Perrin dort sur la fosse. Allez voir.', 'Réveiller Perrin'); await Q.dits(['perrin', 'Je ne dors pas. Je surveille.'], ['perrin', 'À mon âge, une terre chaude, ça ne se refuse pas.']); Q.tait();
      { const p = [px - .55, GND + .02, pz - .45]; await Q.agit(p, 'Toucher la terre', 'Posez la main sur la terre.', { r: 1.7 }); Q.but(null); const a = atan2(m.x - p[0], m.z - p[2]); m.fige([p[0] + sin(a) * .62, GND + .98, p[2] + cos(a) * .62], p, .7); await Q.attend(.6); await touche(Q, p[0], p[1] + .02, p[2], [-sin(a), -cos(a)], 1.5, [-cos(a), .1, sin(a)]); m.defige(p[0] + sin(a) * 1.3, p[2] + cos(a) * 1.3); await Q.dit('aude', 'C’est tiède ? Dessous, elle est encore rouge.'); Q.tait(); }
      Q.P.jehanne.va(px + .9, pz - 3.3, { a: [px, pz - 2], vite: 1 }); Q.P.thibaud.va(px + 2.3, pz - 3.5, { a: [px, pz - 2], vite: 1 }); await Q.attend(1.2); Q.crie('thibaud', 'Maître ! L’évêque !', 2.6); await Q.attend(1.6);
      await Q.rejoint('thibaud', 'Thibaud arrive en courant, avec Jehanne.'); await Q.dits(['thibaud', 'L’évêque passe demain. Il veut l’entendre. Elle est faite, non ?'], ['josse', 'On me presse ? Je n’entends pas.'], ['perrin', 'Moi, j’ai déjà ma pelle.']); Q.tait();
      const c = S.choix.froid = await Q.choix('jehanne', 'Alors, maître ? On la sort quand ?', ['Quand elle sera froide.', 'Ce matin. On creuse.']); Q.tait();
      if (c) {
        P.fait('repos'); P.va(px - 1.5, pz + 1.3, { a: k.P }); await Q.dit('perrin', 'Ah. Bon. Je me levais, justement.'); Q.tait(); const p = [px + .35, pz - .55]; await Q.agit([p[0], GND + .3, p[1]], 'Bêcher', 'Aidez Perrin à rouvrir la fosse.', { r: 1.7 }); Q.but(null); await beche(Q, p[0], p[1], 'Rouvrez la fosse. La terre est chaude, dessous.', 3);
        await Q.attend(.5); Q.J.son('clac'); M.shake = .05; for (let i = 0; i < 6; i++) M.fx.puff(px + (random() - .5) * 1.6, GND, pz + (random() - .5) * 1.6, .7, [.75, .74, .70], [0, .5, 0], 2.2); for (const A of [P, Q.P.jehanne, Q.P.thibaud, Q.P.aude]) A.vise = [px, GND, pz]; await Q.attend(2.6); await Q.dit('josse', 'Qu’est-ce que vous avez, tous ?'); await Q.dit('aude', 'Rien, papa.'); Q.tait(); await Q.attend(.9); for (const A of [P, Q.P.jehanne, Q.P.thibaud, Q.P.aude]) A.vise = null;
      } else { await Q.dit('thibaud', 'Et je lui montre quoi, moi, demain ? Un tas de terre ?'); Q.tait(); await Q.attend(.5); }
      await Q.ellipse(c ? 'À midi, la cloche est dehors. On la pend au pied de la tour, dans son manteau de terre brûlée. Personne ne dit rien.' : 'Trois jours. Perrin a dormi trois nuits sur la fosse. L’évêque est passé, et il a béni un tas de terre. Puis on a sorti la cloche.', async () => {
        if (!c) M.jourFixe = 204; M.pose = 1; k.fo.comble(0); k.fr.monte(0, 0); const o = pendue(Q, { croute: 1 }); m.pose(tx - 5.0, tz + .6, k.T); const p = pers => Q.P[pers]; J.p.fade = 0; k.pers('josse', tx - 1.3, tz - 2.2, k.T); k.pers('aude', tx - 2.7, tz - 2.5, [tx - 5, tz]); k.pers('jehanne', tx - 3.0, tz + 2.5, k.T); k.pers('perrin', tx - 1.7, tz + 2.8, k.T); k.pers('thibaud', tx + 1.5, tz + 3.1, k.T); k.pers('gilles', k.w - 12.4, -1.6, [k.w, 9]); k.pers('oudin', ...k.b.a2(-1.25, .1), k.b.a); void o; void p;
        Q.foule([['femme', -3.6, 4.2, k.T], ['bourgeois', -5.2, 4.0, k.T], ['manant', -4.4, -3.6, k.T], ['femme', -5.8, -2.8, k.T], ['macon', -3.2, -4.6, k.T], ['enfant', -6.4, 2.8, k.T], ['moine', 2.6, -3.2, k.T]].map(([r, x, z, a]) => [r, tx + x, tz + z, a]), [tx, GND + 1.6, tz], 'voir');
      }, { h: 16.6 });
      await Q.rejoint('josse', 'Josse vous attend, près de la cloche.'); J.tourne([m.x, m.z]); await Q.dit('josse', 'Elle a encore son manteau. Ôtez-le-lui. Franchement, elle ne craint rien.'); Q.tait(); const o = k.c, f0 = o.face, L = [[f0 + .10, .42], [f0 + .11, 1.22], [f0, 1.30], [f0 - .01, .50], [f0 - .11, 1.25], [f0 - .12, .40]];
      await Q.agit(() => o.peau(f0, .8), 'Casser la croûte', 'Cassez la terre brûlée, au maillet.', { ic: 'frappe', r: 1.7 }); Q.but(null); const e = await decroute(Q, o, L, 'Cassez la terre brûlée, tout autour.', { fn: i => { o.ecroute(f0 + .5 + .12 * (i % 3 - 1), i < 3 ? .5 : 1.3, .9); if (i === 1) Q.crie('perrin', 'De l’or ! … Ah non. Mieux.', 3); if (i === 4) Q.crie('aude', 'Les lettres ! Elles sont toutes là.', 3); } });
      for (let i = 0; i < 60; i++) o.ecroute((i * .37) % 1, .15 + (i * .61) % 1.7, .5); await Q.anime(1.6, v => { o.u.uA.value.z = lerp(.30, .82, v); }); e.fin(); await Q.attend(.3); J.va(tx - 1.0, tz - 1.35, { a: k.T, geste: 'guide' }); if (S.choix.fossette) { await Q.dits(['aude', 'Elle a une fossette, sur l’épaule.'], ['josse', 'Quelqu’un a tenu la barre un peu longtemps.']); Q.tait(); }
      await Q.agit(() => o.peau(f0, .13), 'La faire sonner', 'Toute la ville attend. Frappez-la.', { ic: 'frappe', r: 1.7 }); Q.but(null); for (const id of ['jehanne', 'perrin', 'thibaud', 'aude']) Q.P[id].vise = [tx, GND + 1.4, tz]; const st = sorte(Q), sn = i => { if (st === 2 && i) { Q.J.son('casse'); o.u.uB.value.z = f0 + .035; o.u.uA.value.w = 1.3; } else { if (st === 3) { o.u.uB.value.z = f0 + .035; o.u.uA.value.w = 1.05; } sonne(Q); } };
      const f = await frappe(Q, o, f0, { son: () => sn(0) }); for (const id of ['jehanne', 'perrin', 'thibaud', 'aude']) Q.P[id].vise = null;
      if (st === 0) { await juste(Q, f); await monter(Q); return; }
      await Q.attend(1.7); f.fin();
      if (st === 1) await Q.dits(['josse', 'Elle tousse. Je le vois à vos têtes.'], ['aude', 'Un tout petit peu, papa.'], ['josse', 'Huit pour un. Elle a manqué d’étain.']);
      if (st === 3) await Q.dits(['thibaud', 'On dirait ma cloche du dîner.'], ['josse', 'Elle a fait clac, n’est-ce pas ? Personne n’osait me le dire.']);
      if (st === 2) { await Q.dit('aude', 'Oh ! Elle chante haut !'); await Q.dit('josse', 'Haut ? Encore un coup. Doucement.'); Q.tait(); await Q.agit(() => o.peau(f0, .13), 'Frapper encore', 'Encore un coup. Doucement.', { ic: 'frappe', r: 1.7 }); Q.but(null); const g = await frappe(Q, o, f0, { son: () => sn(1) }); await Q.attend(1.5); g.fin(); await Q.dits(['aude', 'Elle chantait bien, pourtant.'], ['josse', 'Trop d’étain. Du verre.']); }
      Q.tait(); await Q.attend(.5); await Q.rejoint('jehanne', 'Jehanne ne dit rien.'); await Q.choix('jehanne', 'Et maintenant, maître ?', ['On recommence.', 'On la casse, et on recommence.']); Q.tait(); await Q.attend(.6);
    } },

    // ── La refonte : seulement quand la cloche n'a pas sa voix ──────────────
    { si: Q => (Q.s.choix.bronze ?? 1) !== 1 || !!Q.s.choix.froid, fait(Q) { Q.s.faits['9refonte'] = 1; }, avant: 'Le bronze n’est pas rancunier. Une cloche ratée, on la casse, et on en refait une avec les morceaux.', async joue(Q) {
      const k = Q.k, M = Q.M, m = Q.Ma, S = Q.s, [tx, tz] = k.T, J = Q.P.josse, o = k.c, f0 = o.face; await Q.attend(1.2);
      await Q.rejoint('josse', 'Josse a sorti la grosse masse.'); J.tourne([m.x, m.z]); await Q.dits(['josse', 'C’est au maître de le faire. Visez la fente, et fermez les yeux.'.replace('Visez la fente', S.choix.froid || S.choix.bronze === 2 ? 'Visez la fente' : 'Visez le bas')], ['aude', 'Lui aussi, il ferme les yeux. Tout le temps.']); Q.tait();
      await Q.agit(() => o.peau(f0, .3), 'Prendre la masse', 'Cassez la cloche.', { ic: 'frappe', r: 1.7 }); Q.but(null); const br = new Brisee(Q, o, { alliage: o.u.uA.value.y, poli: .82 }); const f = await frappe(Q, o, f0, { v: .30, type: 'masse', n: 3, txt: 'Trois coups. Francs.', son: i => { if (i < 2) sonne(Q, .9, .5, 3); else { Q.J.son('casse'); Q.J.son('ecroule'); } }, fn: i => { o.u.uB.value.z = f0 + .035; o.u.uA.value.w = 1.3; M.shake = .12; if (i === 2) br.tombe(.7); } });
      await Q.attend(1.4); f.fin(); await Q.dit('thibaud', 'On vient de casser une cloche, et personne n’a crié.'); Q.tait(); await Q.attend(.4);
      if ((S.choix.bronze ?? 1) !== 1) {
        k.tb = new Compte(Q, tx - 7.2, tz - 1.6, PI); Q.J.son('pose'); await Q.rejoint('josse', 'Josse veut recompter l’étain avec vous.'); J.tourne([m.x, m.z]); await Q.dit('josse', 'On recompte. Votre carnet s’en souvient, lui.'); Q.tait(); J.va(k.tb.x - 1.5, k.tb.z - .4, { a: [k.tb.x, k.tb.z - 1] }); await Q.agit(k.tb.au(0, .85, .1), 'Recompter', 'Huit pains de cuivre, sur la table. Recomptez l’étain.', { ic: 'main', r: 1.5 }); Q.but(null);
        const n = await k.tb.joue('Huit pains de cuivre. Et combien d’étain ?'); if (n === 2) await Q.dit('josse', 'Quatre pour un. Celle-là, on ne la cassera pas.'); else { await Q.dit('josse', n < 2 ? 'Encore un. Quatre pour un. Laissez, je le pose.' : 'Moins. Quatre pour un. Laissez, je l’ôte.'); } S.choix.etain = 2; Q.tait();
      } else { await Q.rejoint('perrin', 'Perrin a quelque chose à vous dire.'); await Q.dit('perrin', 'Cette fois, je dors dessus. Trois nuits. Et personne ne me réveille.'); Q.tait(); }
      await Q.attend(.5); await Q.ellipse('Il faut tout refaire : la terre, le suif, les lettres, la danse. Un an. Cette fois, on compte bien, et personne ne presse la terre.', async () => {
        k.sain = 1; for (const { e } of br.L) e.montre(false); for (const t of k.tb ? [k.tb.t, ...k.tb.cu, ...k.tb.et] : []) t.montre(false); if (k.tb) { k.tb.t.d = null; k.tb.t.murs = false; } S.faits['9refonte'] = 1; Q.S.date(k.an + 1, .56); M.jourFixe = 204; pendue(Q); m.pose(tx - 5.0, tz + .6, k.T); J.p.fade = 0; k.pers('josse', tx - 1.0, tz - 1.35, k.T, 'guide'); k.pers('aude', tx - 2.7, tz - 2.5, [tx - 5, tz]); k.pers('jehanne', tx - 3.0, tz + 2.5, k.T); k.pers('perrin', tx - 1.7, tz + 2.8, k.T);
      }, { h: 16.6 });
      await Q.agit(() => k.c.peau(k.c.face, .13), 'La faire sonner', 'Un an plus tard. Frappez-la.', { ic: 'frappe', r: 1.7 }); Q.but(null); const g = await frappe(Q, k.c, k.c.face, { son: () => sonne(Q) }); await juste(Q, g); await monter(Q);
    } },

    // ── La montée ───────────────────────────────────────────────────────────
    { avant: 'Septembre. Gilles a sorti une potence par la baie du beffroi, et monté deux grandes roues au pied de la tour.', async joue(Q) {
      const k = Q.k, m = Q.Ma, S = Q.s, w = k.w, L = k.lv, J = Q.P.josse, grave = S.choix.voix !== 1, bon = grave ? 6 : 2; await Q.attend(1.4);
      await Q.rejoint('gilles', 'Gilles compte ses hommes, devant les roues.'); await Q.dit('gilles', grave ? 'Elle pèse soixante hommes. Et moi, j’en ai douze.' : 'Elle pèse vingt hommes. Et moi, j’en ai douze.'); let L0 = grave ? [2, 6, 12] : [1, 2, 6];
      for (const NB = { 1: 'Un seul.', 2: 'Deux.', 6: 'Six.', 12: 'Tous les douze.' }; ;) {
        const r = await Q.choix('gilles', L0.length > 2 ? 'Combien j’en mets, dans les roues ?' : 'Alors, combien ?', L0.map(n => NB[n])), n = L0[r]; Q.tait(); L.equipe(k.eq, n); await Q.attend(.4); await L.essai(Math.sign(n - bon)); if (n === bon) break; m.defige(w - 11.6, 17.2); await Q.dit(n < bon ? 'perrin' : 'josse', n < bon ? 'Ce n’est pas elle qui monte. C’est la roue qui descend.' : 'Doucement. C’est une cloche, pas un bouchon.'); await Q.rejoint('gilles', 'Gilles fait redescendre tout le monde.'); L0 = L0.filter(q => q !== n);
      }
      m.defige(w - 11.4, 16.4); Q.crie('gilles', 'Elle monte ! Il faut quelqu’un à la corde !', 3.2); await Q.attend(.6); const oe = [w - 13.8, GND + OEIL, 7.6]; await Q.agit([oe[0] + .5, GND + 1.0, oe[2] + .2], 'Prendre la corde', 'Prenez la corde qui la retient.', { ic: 'corde', r: 1.6 }); Q.but(null);
      const nb = await L.guide(oe, 12.5, 'Retenez-la quand elle va vers les statues.', { fn: (e, n) => { if (e === 'touche') Q.crie('jehanne', ['Attention à mes saints !', 'Encore ! Retenez-la !', 'Elle va les décoiffer !'][(n - 1) % 3], 2.4); if (e === 'mi') Q.crie('aude', 'Elle se balance déjà !', 2.6); if (e === 'haut') Q.crie('gilles', 'Lâchez ! Elle a passé la porte.', 2.8); } });
      await L.finit(25, 5.2); m.defige(oe[0], oe[2]); await Q.attend(.2); await Q.dit('jehanne', nb ? 'Il me manque un doigt, sur un saint. Il ne s’en servait pas.' : 'Pas une éraflure. Mes saints vous remercient.'); Q.tait(); Q.P.gilles.va(w - 13.6, 10.6, { a: [oe[0], oe[2]], vite: 1 }); await Q.attend(1.2);
      await Q.rejoint('gilles', 'Gilles revient de la roue, en nage.'); await Q.dits(['gilles', 'Vous l’avez sentie ? Elle pousse à gauche, puis à droite.'], ['gilles', 'Là-haut, ce sera tous les jours. Ma cage pliera un peu. C’est fait pour.']); Q.tait(); Q.apprend('branle'); await Q.attend(.6); await Q.rejoint('thibaud', 'Thibaud regarde la tour, tout là-haut.');
      while (await Q.choix('thibaud', 'Ils l’auront pendue samedi. Il faudra monter la voir. Deux cent trente marches.', ['Je monterai.', 'Je souffle d’abord.'])) { await Q.dit('thibaud', 'Moi, je souffle depuis ce matin. Et je n’ai rien monté.'); Q.tait(); await Q.attend(1); await Q.rejoint('thibaud', 'Prévenez Thibaud quand vous serez prêt.', 'Lui parler'); } Q.tait(); await Q.attend(.6);
    } },

    // ── Le branle ───────────────────────────────────────────────────────────
    { gratuit: 1, avant: 'Samedi. La cloche est dans sa cage de chêne, en haut de la tour. Deux cent trente marches. Vous avez soufflé à la centième, et à la deux centième.', async joue(Q) {
      const k = Q.k, M = Q.M, m = Q.Ma, S = Q.s, w = k.w, [x, z] = axeTour(w), y = HAUT, V = k.v, f0 = HAUT + 1.62, bout = s => m.fige([x + CAGE - .16, y + .98, z + s * (ECART - .82)], [x + CAGE + .03, y + .20, z + s * ECART], 1.0); await Q.attend(1.4); Q.crie('thibaud', 'J’ai prié à chaque marche.', 3);
      await Q.rejoint('gilles', 'Gilles vous montre sa cage.'); bout(-1); await Q.attend(.7); await Q.dit('gilles', 'Regardez le bout des poutres. J’ai laissé un doigt de vide, avant le mur.', { libre: 1 }); m.defige(x + 4.3, z - .2); await Q.dit('thibaud', 'Mais ça ne tient à rien ! Il faut la caler, votre cage !'); const c = S.choix.coins = await Q.choix('gilles', 'Tout le monde me dit de la caler. Je fais quoi ?', ['Laissez le vide.', 'Calez-la contre le mur.']); let co = null;
      if (c) { await Q.dit('gilles', 'Bon. C’est vous, le maître.'); Q.tait(); const X = x + CAGE + .018; co = [-1, 1].map(s => Q.chose(coinDebout(), freeCraft()).pose(X, y + .30, z + s * ECART, 0)); bout(-1); await Q.attend(1.0);
        for (let i = 0; i < 4; i++) { Q.J.son('maillet'); M.shake = .05; for (const o of co) o.pose(X, y + .30 - .035 * (i + 1), o.z, 0); await Q.attend(.42); } m.defige(x + 4.3, z - .2); await Q.dit('thibaud', 'Voilà. Là, ça tient.'); Q.tait(); } else { await Q.dit('gilles', 'Merci. Vous êtes le premier.'); Q.tait(); }
      await Q.attend(.4); await Q.rejoint('josse', 'Josse a accroché la corde.'); await Q.dits(['josse', 'Tirez quand elle descend. Lâchez quand elle remonte.'], ['josse', 'Bouchez-vous les oreilles. Moi, c’est fait.']); Q.tait(); const ma = [x + 2.35, y + 1.42, z + 1.62], P = { oeil: [x + 3.05, f0, z + 1.95], vise: [x - .30, y + 1.98, z - .10], main: ma, voix: v => Q.J.son_?.sonne(k.f, { v: 1.1 * v, long: 1, ou: [x, y + 2, z], portee: 90 }) };
      await Q.agit([ma[0], ma[1] - .2, ma[2]], 'Prendre la corde', 'Prenez la corde, et sonnez.', { ic: 'corde', r: 1.5 }); Q.but(null); let dl = 0, stop = 0; const fn = (e, n) => { if (e === 'leve' && !dl) { dl = 1; Q.crie('aude', 'Lâchez ! Elle vous emmène !', 2.4); } if (e === 'aide') Q.crie('josse', 'Laissez-moi tirer avec vous.', 3); if (e === 'coup' && n === 1) Q.crie('aude', 'Elle parle ! Papa, elle parle !', 2.8); if (co && e === 'coup' && n > 1) { for (let i = 0; i < 7; i++) M.fx.puff(x + 5.2, y + .5 + random() * 2.4, z + (random() - .5) * 5, .7, [.72, .68, .58], [-.5, -.5, 0], 2.2); Q.J.son('gravier'); M.shake = .14; if (n > 3) stop = 1; } if (e === 'stop') return !!stop; };
      if (co) {
        const r = await sonner(Q, V, { ...P, txt: 'Tirez quand la corde descend.', coups: 30, fn }); r.lache(); r.laisse(0); m.defige(x + 4.1, z + 2.6); Q.crie('gilles', 'Arrêtez ! C’est le mur qui sonne !', 3); Q.J.son('ecroule'); await Q.attend(2.6); await Q.dit('thibaud', 'Il pleut du mortier. J’en ai dans le col.'); await Q.dit('gilles', 'Elle pousse, le mur se fend. Il faut ôter les coins.'); Q.tait();
        for (let i = 0; i < 2; i++) { const o = co[i], p = [x + CAGE - .06, y + .42, z + (i ? 1 : -1) * ECART]; await Q.agit(p, 'Ôter le coin', i ? 'Et l’autre coin.' : 'Ôtez les deux coins, au bout des poutres.', { ic: 'frappe', r: 1.5 }); Q.but(null); await tape(Q, p, 1, null, { a: atan2(m.x - p[0], m.z - p[2]), sol: y, d: .85, h: 1.35, tout: 1, son: 'maillet' }); Q.J.son('pose'); Q.jette(o); } r.cd.montre(false); V.pose(0, 0); await Q.dit('gilles', 'Là. Un doigt de vide. Recommencez.'); Q.tait(); await Q.agit([ma[0], ma[1] - .2, ma[2]], 'Prendre la corde', 'Reprenez la corde, et sonnez.', { ic: 'corde', r: 1.5 }); Q.but(null); co = null;
      }
      const r = await sonner(Q, V, { ...P, txt: 'Tirez quand la corde descend, lâchez quand elle remonte.', coups: 9, fn }); r.lache(); r.laisse(14); await Q.attend(3.4); m.defige(x + 4.1, z + 2.6); Q.P.josse.fait('guide'); await Q.attend(.4); await Q.dit('aude', 'Toute la ville s’est arrêtée. Même les charrettes.', { montre: [x + .3, y - 1.4, z + 30] }); await Q.attend(.4); await Q.dit('josse', 'Alors, on nous entend. Moi compris.'); Q.tait(); await Q.attend(1.2);
      await Q.ellipse('Vous êtes redescendu. Derrière vous, elle sonne encore.', async () => {
        M.jourFixe = 258; const P2 = k.pers, b = k.b; for (const id of ['gilles', 'josse', 'aude', 'thibaud']) Q.sort(id); P2('maitre', ...b.a2(.36, -.03), b.a, 'assis'); P2('jehanne', w - 17.0, 11.9, [k.w, 12]); P2('perrin', w - 16.4, 14.4, [k.w, 12]); P2('ameline', w - 20.0, 9.0, [k.w, 12]); m.pose(w - 14.6, 8.2, [b.x, b.z]); k.fin = auLoin(Q, .8);
      }, { h: 18.05 });
      const claire = S.choix.voix === 1, b = k.b, A = Q.P.maitre; await Q.rejoint('maitre', 'Le maître est resté sur son banc.');
      if (claire) { await Q.dit('maitre', 'Il paraît qu’elle sonne. On me l’a dit deux fois.'); Q.tait(); const p = [b.a2(-.30, .02)[0], GND + .45, b.a2(-.30, .02)[1]]; await Q.agit(p, 'Lui prendre la main', 'Posez sa main sur le banc, avec la vôtre.', { r: 1.7 }); Q.but(null); const a = b.a; m.fige([p[0] + sin(a) * .72, GND + 1.12, p[2] + cos(a) * .72], [p[0], p[1] + .10, p[2]], .8); await Q.attend(.7); await touche(Q, p[0], p[1], p[2], [-sin(a), -cos(a)], 2.6, [-cos(a), .1, sin(a)]); m.defige(p[0] + sin(a) * 1.4, p[2] + cos(a) * 1.4); await Q.dit('maitre', S.choix.rose === 2 || S.choix.casse ? 'Ah. La pierre bourdonne. … Oui. Je l’entends.' : 'Ah. Le bois bourdonne. … Oui. Je l’entends.'); }
      else await Q.dit('maitre', 'Celle-là, je ne lui ai pas dit d’entrer. Elle est entrée quand même.');
      await Q.dits(['maitre', 'Moi, j’ai toujours dit : demain.'], ['maitre', 'Elle, elle dit : maintenant.']); Q.tait(); await Q.attend(1.6); await Q.dit('maitre', 'Je vais l’écouter d’un peu plus loin.'); Q.tait(); A.salue = 0; A.assis = 0; A.fait('repos', 'STAFF'); await Q.attend(.9); A.va(...LOIN, { outil: 'STAFF', geste: 'repos', a: -PI / 2 }); for (let i = 0; i < 26; i++) { m.regarde(A.p.x, GND + 1.25, A.p.z, .5, 4); await Q.attend(.25); }
      await Q.rejoint('jehanne', 'Jehanne le regarde partir.'); await Q.dit('jehanne', 'Il marche en mesure. Vous avez vu ?'); while (await Q.choix('jehanne', 'On l’attend pour souper ?', ['Il connaît le chemin.', 'Restons encore un peu.'])) { await Q.dit('jehanne', 'Oui. On est bien, là.'); Q.tait(); await Q.attend(2.5); await Q.rejoint('jehanne', 'Jehanne écoute la cloche avec vous.', 'Lui parler'); } Q.tait(); await Q.attend(.8);
    } },
  ],
  fin: { titre: { rang: 'À suivre', nom: 'La dédicace', image: 'eglise' }, texte: 'Le dernier chapitre s’écrit. Votre partie est gardée, elle reprendra ici. En attendant, l’église est à vous.', seuil: 'La cloche est montée. La dédicace se prépare.' },
  /** La promenade : le soir du premier samedi. La cloche va et vient dans la baie, le vieux maître écoute au bout du pré. */
  apres(Q) {
    ch.pose(Q, 7); const k = Q.k, w = k.w, P = k.pers; for (const id of ['josse', 'aude', 'gilles', 'thibaud']) Q.P[id].sol = null; Q.heure(17.6, true); Q.dh = .0012; Q.Ma.pose(w - 13.4, 7.4, [w - 40, 4]);
    const br = new Brouette(Q, w - 26.4, 1.4, -PI / 2); P('josse', w - 25.0, -.6, [w - 13, 7]); P('aude', w - 26.2, 3.6, [w - 13, 7]); void br; P('gilles', w - 8.2, 6.4, [w - 14, 7]); P('thibaud', w - 9.0, 3.8, [w - 14, 7]); P('jehanne', w - 17.6, 9.6, LOIN); P('perrin', w - 16.4, 13.4, [w - 14.9, 14.7]); Q.chose('blocM').pose(LOIN[0], GND - .10, LOIN[1], PI / 2); P('maitre', LOIN[0] + .08, LOIN[1], PI / 2, 'assis');
  },
  promenade(Q) {
    const S = Q.s; auLoin(Q, .8, { dure: 34, repos: 70 }); { const [x, z] = axeTour(Q.k.w); if (Q.J.son_) Q.J.son_.notre = { f: Q.k.f, ou: [x, HAUT + 3, z] }; } Q.but('L’église est à vous. Promenez-vous.');
    Q.cause('jehanne', ['Il s’est assis au bout du pré. Il écoute.', 'Les lavandières se taisent quand elle sonne. C’est nouveau.', S.choix.lettre ? 'Il y a une lettre qui dort la tête en bas. Je la trouve bien, comme ça.' : 'On lit son nom d’en bas, le matin. Il faut de bons yeux.']);
    Q.cause('maitre', ['D’ici, elle a la bonne taille.', 'Assieds-toi. Elle recommence toujours.', 'Elle ne dit qu’un mot. Mais elle le dit bien.']);
    Q.cause('josse', ['Moi, je l’entends avec les pieds. Elle est juste.', 'On s’en va demain. Une cloche, ça n’a plus besoin de son fondeur.']); Q.cause('aude', ['On va à Sens. Il paraît qu’ils sont jaloux.', 'La prochaine, c’est moi qui trace la lettre.']);
    Q.cause('gilles', S.choix.coins ? ['J’ai gardé vos deux coins. Ils calent ma table.', 'Elle pousse, ma cage plie, le mur dort.'] : ['J’ai mesuré. La cage plie d’un doigt. Pas deux.', 'Le mur ne s’est aperçu de rien.']);
    Q.cause('thibaud', ['Deux cent trente marches. J’y retourne demain. Peut-être.', 'Maintenant, plus personne n’arrive en retard. Sauf moi.']); Q.cause('perrin', ['Mon tilleul fait de l’ombre. Il était temps, je commençais à en chercher.', 'Un trou, une cloche. C’est le seul que j’aie creusé vers le haut.']);
  },
};
void clamp; void pain; void min; void max; void floor; void OEIL;
export { perchee, auLoin, axeTour, HAUT, RAYON, NOTE, NOMS };
export default ch;
