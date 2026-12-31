import { PARTI, POINTE } from './etat.js';

// Passer un chapitre, ou une seule de ses étapes : ses gens finissent sans le joueur. Chaque scène
// repose elle-même son décor ; il ne lui
// manque que ce que la précédente aurait décidé, réglé et appris. On n'écrit que ce que le joueur
// n'a pas déjà fait : ses propres choix restent les siens.

/** Ce que laisse chaque scène de chaque chapitre : les choix pris à sa place, les besoins réglés, ce qui s'écrit au carnet. fixe : une scène
 *  qui ne vient que pour réparer un mauvais choix, et ce qu'elle remet d'aplomb. */
export const LAISSE = [
  [{}, {}, { faits: '1mur 1puits', su: 'mur gravier' }, {}, { choix: { fond: 2 } }],
  [
    { choix: { poche: 0 } },
    { choix: { mortier: 'bon' }, faits: '2mortier 2etai', su: 'mortier' },
    { choix: { sous: 0 } },
    { su: 'gel' },
  ],
  [
    { choix: { pierre: 1 }, su: 'dure' },
    { faits: '3lit 3fer 3paie', su: 'lit' },
    { choix: { haut: 30 } },
    {},
  ],
  [
    { choix: { chene: 1 }, su: 'fil' },
    { faits: '4cintre 4roue 4joint', su: 'roue lune' },
    { choix: { lune: 1 }, faits: '4ote' },
    { fixe: { repris: 1 } },
    {},
  ],
  [
    { choix: { toit: 0 }, su: 'pluie' },
    { su: 'mains' },
    { fixe: { pied: 1 } },
    { choix: { arc: 1 }, su: 'poussee' },
    { choix: { clef: 0, colin: 1 }, faits: '5clef 5colin' },
    {},
  ],
  [
    { faits: '6sud 6nord', su: 'cotes' },
    { su: 'verres' },
    { su: 'filet' },
    { choix: { filet: 0 } },
    { choix: { cote: 0 } },
    { choix: { place: 0 }, faits: '6vn 6vs' },
  ],
  [
    { choix: { garde: 0, equipe: 0 }, faits: '7garde 7ombre 7chapeau', su: 'ombre' },
    { choix: { long: 1 }, faits: '7poteau', su: 'compte' },
    { faits: '7tendre 7debout 7gel 7bonne' },
    {},
    { su: 'rose' },
  ],
  [
    { choix: { porte: 0 }, faits: '8juge 8mere 8mois 8place', su: 'avant' },
    { choix: { tete: 'oudart', nez: 0, reine: 'mahaut2' }, su: 'nez' },
    { choix: { rose: 1 }, su: 'cercle' },
    { choix: { mot: 0 } },
    { fixe: { rose: 1, casse: 1 } },
    {},
    { choix: { marque: 0 } },
    { faits: 'yeux', su: 'rouge' },
  ],
  [
    { choix: { voix: 1 }, faits: '9maitre 9perrin 9thibaud', su: 'voix' },
    { choix: { nom: 0, lettre: 0 } },
    { choix: { etain: 2, bronze: 1 }, faits: '9pot 9diner 9grelot', su: 'bronze froid' },
    { choix: { fossette: 0 } },
    { choix: { froid: 0 } },
    { fixe: { etain: 2 }, faits: '9refonte' },
    { su: 'branle' },
    { choix: { coins: 0 } },
  ],
  [
    { choix: { croix: 0 }, faits: '10porte 10froid 10pierre', su: 'croix' },
    { choix: { dit: [0, 0, 0, 0, 0] } },
    { choix: { entrez: 0, lune10: 0 }, su: 'cendre' },
    {},
    {},
  ],
];

const mots = (t) => (t ? t.split(' ') : []);
/**
 * Une scène que l'histoire n'appelle pas : elle ne vient que pour réparer, et rien n'est à réparer.
 */
const absente = (c, s) => !!c?.si && !c.si({ partie: s });

/** La scène j du chapitre C est finie sans le joueur. */
function finie(s, chapitre, j) {
  if (absente(chapitre.scenes[j], s)) {
    return;
  }

  const L = LAISSE[s.ch][j];
  const choix = s.choix;
  const fin = j === chapitre.scenes.length - 1;
  const arcs = choix.arc != null && choix.arc !== 1;
  for (const cle in L.choix) {
    const v = L.choix[cle];
    choix[cle] = Array.isArray(v) ? v.map((x, i) => choix[cle]?.[i] ?? x) : (choix[cle] ?? v);
  }

  Object.assign(choix, L.fixe);
  for (const k of mots(L.faits)) {
    s.faits[k] ||= 1;
  }

  for (const k of mots(L.su)) {
    if (!s.su.includes(k)) {
      s.su.push(k);
    }
  }

  if (s.ch === 0 && fin) {
    for (const id of POINTE) {
      s.works[id] = { p: 1, st: 2, d: 1, prio: 1 };
    }

    s.flags.passe = 1;
    s.flags.pointe = 1.45;
    s.prof = [0.4, 0.74, 1][choix.fond];
  }

  if (s.ch === 1 && !j) {
    s.prof = 1;
  }

  if (s.ch === 4 && fin && arcs) {
    s.faits['5arc'] = 1;
  }

  if (s.ch === 7 && !j) {
    s.flags.portail ??= ['jugement', 'enfant', 'mois'][choix.porte];
  }
}

/** Les mesures de l'église que les choix demandent, et qui ne sont pas encore bâties. */
function mesures(s, liste) {
  const choix = s.choix;
  const veut = {
    H: choix.haut || PARTI.H,
    naveD: choix.long === 0 ? 2 : 3,
    rose: choix.rose === 0 ? 0.62 : 1,
    arc: choix.arc === 2 && !s.faits['5arc'] ? 1 : 0,
  };
  const a = { H: PARTI.H, naveD: PARTI.naveD, rose: 1, arc: 0, ...s.par };
  const d = liste.filter((k) => (a[k] || 0) !== veut[k]);
  if (d.length) {
    s.refaire = Object.fromEntries(d.map((k) => [k, veut[k]]));
  }
}

/**
 * Amène l'état s à la fin de son chapitre C, prêt pour le suivant. s.refaire : les mesures de
 * l'église à reprendre, si un choix d'avant n'était pas encore bâti.
 */
export function passe(s, C) {
  for (const w of [...C.scenes, C].flatMap((element) => element.travail || [])) {
    s.faits['t_' + w] = 1;
  }

  C.scenes.forEach((scene, j) => finie(s, C, j));
  mesures(s, ['H', 'naveD', 'rose', 'arc']);
  s.travail = null;
  s.ch++;
  s.sc = 0;
  return s;
}

/**
 * Passe la seule étape en cours du chapitre C : l'ouvrage payé w s'il y en a un, la scène sinon. La
 * suite bâtit elle-même ce qui dépend des mesures (fait, dans chaque scène), sauf les arcs, qu'on
 * change sur le moment.
 */
export function etape(s, C, w = null) {
  s.travail = null;
  if (w) {
    s.faits['t_' + w] = 1;
    return s;
  }

  finie(s, C, s.sc++);
  while (absente(C.scenes[s.sc], s)) {
    s.sc++;
  }

  mesures(s, ['arc']);
  return s;
}

/**
 * L'état d'où l'on repart quand on lâche tout : le dernier qu'on a gardé, plus ce que le joueur a
 * dit, appris et gagné depuis.
 */
export function reprend(garde, vif, paye = false) {
  const donnees = JSON.parse(garde);
  const v = JSON.parse(JSON.stringify(vif));
  for (const k of ['par', 'choix', 'faits', 'su']) {
    donnees[k] = v[k];
  }

  if (paye) {
    donnees.bourse = v.bourse;
    donnees.outils = v.outils;
  }

  return donnees;
}
