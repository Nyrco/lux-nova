import { PARTI, POINTE } from './etat.js';

// Passer un chapitre : ses gens le finissent sans le joueur. Chaque chapitre repose lui-même son décor ; il ne lui manque que ce que le
// précédent aurait décidé, réglé et appris. On n'écrit que ce que le joueur n'a pas déjà fait : ses propres choix restent les siens.

/** Ce que laisse chaque chapitre : les choix pris à sa place, les besoins réglés, ce qui s'écrit au carnet. */
export const LAISSE = [
  { choix: { fond: 2 }, faits: '1mur 1puits', su: 'mur gravier' },
  { choix: { poche: 0, mortier: 'bon', sous: 0 }, faits: '2mortier 2etai', su: 'mortier gel' },
  { choix: { pierre: 1, haut: 30 }, faits: '3lit 3fer 3paie', su: 'dure lit' },
  { choix: { chene: 1, lune: 1 }, faits: '4cintre 4roue 4joint 4ote', su: 'fil roue lune' },
  { choix: { toit: 0, arc: 1, clef: 0, colin: 1 }, faits: '5clef 5colin', su: 'pluie mains poussee' },
  { choix: { filet: 0, cote: 0, place: 0 }, faits: '6sud 6nord 6vn 6vs', su: 'cotes verres filet' },
  { choix: { garde: 0, equipe: 0, long: 1 }, faits: '7garde 7ombre 7chapeau 7poteau 7tendre 7debout 7gel 7bonne', su: 'ombre compte rose' },
  { choix: { porte: 0, tete: 'oudart', nez: 0, reine: 'mahaut2', rose: 1, mot: 0, marque: 0 }, faits: '8juge 8mere 8mois 8place yeux', su: 'avant nez cercle rouge' },
  { choix: { voix: 1, nom: 0, lettre: 0, etain: 2, bronze: 1, fossette: 0, froid: 0, coins: 0 }, faits: '9maitre 9perrin 9thibaud 9pot 9diner 9grelot', su: 'voix bronze froid branle' },
  { choix: { croix: 0, dit: [0, 0, 0, 0, 0], entrez: 0, lune10: 0 }, faits: '10porte 10froid 10pierre', su: 'croix cendre' },
];

/** Amène l'état s à la fin de son chapitre C, prêt pour le suivant. s.refaire : les mesures de l'église à reprendre, si un choix d'avant n'était pas encore bâti. */
export function passe(s, C) {
  const L = LAISSE[s.ch], F = s.faits, q = s.choix, tard = q.arc != null && q.arc !== 1; for (const k in L.choix) q[k] ??= structuredClone(L.choix[k]); for (const k of L.faits.split(' ')) F[k] ||= 1; for (const k of L.su.split(' ')) if (!s.su.includes(k)) s.su.push(k);
  for (const w of [...C.scenes, C].flatMap(c => c.travail || [])) F['t_' + w] = 1;
  if (s.ch === 0) { for (const id of POINTE) s.works[id] = { p: 1, st: 2, d: 1, prio: 1 }; s.flags.passe = 1; s.flags.pointe = 1.45; } if (s.ch === 4 && tard) F['5arc'] = 1; if (s.ch === 7) s.flags.portail ??= ['jugement', 'enfant', 'mois'][q.porte];
  const veut = { H: q.haut || PARTI.H, naveD: q.long === 0 ? 2 : 3, rose: q.rose === 0 ? .62 : 1, arc: q.arc === 2 && !F['5arc'] ? 1 : 0 }, a = { H: PARTI.H, naveD: PARTI.naveD, rose: 1, arc: 0, ...s.par }, d = Object.keys(veut).filter(k => (a[k] || 0) !== veut[k]);
  if (d.length) s.refaire = Object.fromEntries(d.map(k => [k, veut[k]])); s.prof = 1; s.travail = null; s.ch++; s.sc = 0; return s;
}
