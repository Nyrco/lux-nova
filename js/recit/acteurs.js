import { PART, VISAGE, hold } from '../world/people.js';
import { marche as marcheVers, pivote } from '../world/allure.js';
import { GND } from '../world/terrain.js';
import { ecart, OEIL } from './marche.js';
import { clamp, damp, lerp } from '../core/util.js';
const { PI, sin, cos, abs, min, max, hypot, atan2, random, floor } = Math;

// Les personnages du récit : une figure à chacun, une conduite simple (aller, attendre, suivre,
// travailler),
// un regard qui cherche le joueur, et une bouche qui bouge quand ils parlent.
const bits = (...liste) => liste.reduce((total, valeur) => (total | (1 << PART[valeur])) >>> 0, 1);
const ton = (c, h) => ((c & 0xffffff) | (clamp(Math.round(h * 255), 0, 255) << 24)) >>> 0;
const homme = (vis, peau, pieces, tun, coiffe, poil, chausses, options = {}) => ({
  kind: 'court',
  vis: VISAGE[vis],
  peau,
  mask: bits(...pieces),
  look: [ton(tun, 0.3), ton(coiffe, poil), chausses],
  s: 1,
  barbe: 0.8,
  ...options,
});
const robe = (...a) => {
  const d = homme(...a);
  d.kind = 'long';
  d.mask = (d.mask | (1 << 27)) >>> 0;
  return d;
};

const dame = (...a) => {
  const d = homme(...a);
  d.kind = 'femme';
  d.mask = (d.mask | (1 << 27)) >>> 0;
  return d;
};

export const GENS = {
  oudart: {
    nom: 'Oudart',
    de: 'le parlier',
    voix: 92,
    ...homme('h_vieux', 2, ['HAIR', 'CAP', 'BEARD', 'APRON'], 0x6a463e, 0x4a5868, 0.92, 0x4b4038, {
      barbe: 1.15,
      s: 0.98,
    }),
  },
  colin: {
    nom: 'Colin',
    de: 'l’apprenti',
    voix: 265,
    ...homme('h_gamin', 0, ['HAIR'], 0x9c7634, 0x6b5a48, 0.52, 0x5a4a52, { petit: true, s: 0.72 }),
  },
  colin2: {
    nom: 'Colin',
    de: 'compagnon',
    voix: 150,
    ...homme('h_jeune', 0, ['HAIR', 'CAP', 'APRON'], 0x9c7634, 0x74453a, 0.52, 0x5a4a52, {
      s: 0.99,
    }),
  },
  colin3: {
    nom: 'Colin',
    de: 'le parlier',
    voix: 118,
    ...homme('h_fin', 1, ['HAIR', 'BEARD', 'APRON'], 0x9c7634, 0x74453a, 0.52, 0x4b4038, {
      s: 1.01,
      barbe: 0.62,
    }),
  },
  thibaud: {
    nom: 'Thibaud',
    de: 'chanoine',
    voix: 128,
    ...robe('h_large', 1, ['TONSURE', 'CAPE'], 0xd8d2c2, 0x2f2b29, 0.6, 0x222222),
  },
  thibaud2: {
    nom: 'Thibaud',
    de: 'chanoine',
    voix: 122,
    ...robe('h_large', 2, ['TONSURE', 'CAPE'], 0xd8d2c2, 0x2f2b29, 0.9, 0x222222),
  },
  basile: {
    nom: 'Basile',
    de: 'le taillandier',
    voix: 100,
    ...homme('h_large', 1, ['CAP', 'BEARD', 'APRON'], 0x6e5648, 0x4a5868, 0.3, 0x4b4038, {
      barbe: 0.9,
      s: 1.0,
    }),
  },
  perrin: {
    nom: 'Perrin',
    de: 'le puisatier',
    voix: 104,
    ...homme('h_fort', 1, ['COIF', 'BEARD'], 0x7d6a52, 0x9c8a70, 0.3, 0x4b4038, {
      barbe: 0.55,
      s: 1.03,
    }),
  },
  aelis: {
    nom: 'Aélis',
    de: 'la mortelière',
    voix: 205,
    ...dame('f_mure', 4, ['VEIL'], 0x66694a, 0xb0a084, 0.5, 0x4b4038, { s: 0.95 }),
  },
  renaud: {
    nom: 'Renaud',
    de: 'tailleur de pierre',
    voix: 116,
    ...homme('h_sec', 1, ['HAIR', 'CAP', 'BEARD', 'APRON'], 0x8a7a66, 0x6a463e, 0.35, 0x3e4552, {
      barbe: 0.6,
    }),
  },
  guerin: {
    nom: 'Guérin',
    de: 'le forgeron',
    voix: 84,
    ...homme('h_large', 1, ['COIF', 'BEARD', 'APRON'], 0x5a4a3c, 0x5a4a3c, 0.2, 0x4b4038, {
      barbe: 1.25,
      s: 1.06,
    }),
  },
  mahaut: {
    nom: 'Mahaut',
    de: 'la charpentière',
    voix: 182,
    ...dame('f_ronde', 4, ['VEIL', 'GUIMPE'], 0x74453a, 0x9c8a70, 0.6, 0x4b4038, { s: 0.99 }),
  },
  heloise: {
    nom: 'Héloïse',
    de: 'la verrière',
    voix: 214,
    ...dame('f_jeune', 3, ['HAIR', 'TRESSE'], 0x35507e, 0x586874, 0.74, 0x4b4038, { s: 0.96 }),
  },
  gautier: {
    nom: 'Gautier',
    de: 'l’évêque',
    voix: 110,
    ...robe(
      'h_vieux_rond',
      2,
      ['MITRE', 'CAPE', 'CROZIER', 'TONSURE'],
      0xe4decd,
      0x7c1f2e,
      0.92,
      0x222222,
    ),
  },
  perrin2: {
    nom: 'Perrin',
    de: 'le puisatier',
    voix: 100,
    ...homme('h_fort', 2, ['COIF', 'BEARD'], 0x7d6a52, 0x9c8a70, 0.92, 0x4b4038, {
      barbe: 0.75,
      s: 1.0,
    }),
  },
  aelis2: {
    nom: 'Aélis',
    de: 'la mortelière',
    voix: 196,
    ...dame('f_vieille', 4, ['VEIL'], 0x66694a, 0xb0a084, 0.95, 0x4b4038, { s: 0.92 }),
  },
  mahaut2: {
    nom: 'Mahaut',
    de: 'la charpentière',
    voix: 174,
    ...dame('f_ronde', 4, ['VEIL', 'GUIMPE'], 0x74453a, 0x9c8a70, 0.92, 0x4b4038, { s: 0.97 }),
  },
  heloise2: {
    nom: 'Héloïse',
    de: 'la verrière',
    voix: 204,
    ...dame('f_mure', 3, ['HAIR', 'TRESSE'], 0x35507e, 0x586874, 0.86, 0x4b4038, { s: 0.96 }),
  },
  ameline2: {
    nom: 'Ameline',
    de: 'votre mère',
    voix: 184,
    ...dame('f_vieille', 1, ['VEIL', 'APRON'], 0x4f5f6e, 0xc9bda2, 0.95, 0x4b4038, { s: 0.9 }),
  },
  lambert2: {
    nom: 'Lambert',
    de: 'l’imagier',
    voix: 116,
    ...homme('h_fin', 1, ['HAIR', 'BEARD', 'APRON'], 0x4a5868, 0x6b5a48, 0.74, 0x5a4a52, {
      barbe: 0.6,
    }),
  },
  lambert: {
    nom: 'Lambert',
    de: 'l’imagier',
    voix: 124,
    ...homme('h_fin', 0, ['HAIR', 'APRON'], 0x4a5868, 0x6b5a48, 0.1, 0x5a4a52),
  },
  jehanne: {
    nom: 'Jehanne',
    de: 'porteuse d’eau',
    voix: 290,
    ...dame('f_jeune', 4, ['HAIR', 'TRESSE'], 0x4c6656, 0x9c8a70, 0.3, 0x4b4038, {
      petit: true,
      s: 0.76,
    }),
  },
  jehanne2: {
    nom: 'Jehanne',
    de: 'l’apprentie',
    voix: 244,
    ...dame('f_jeune', 4, ['HAIR', 'TRESSE'], 0x4c6656, 0x9c8a70, 0.3, 0x4b4038, { s: 0.92 }),
  },
  jehanne3: {
    nom: 'Jehanne',
    de: 'la parlière',
    voix: 226,
    ...dame('f_jeune', 4, ['HAIR', 'TRESSE', 'APRON'], 0x4c6656, 0x9c8a70, 0.3, 0x4b4038, {
      s: 0.97,
    }),
  },
  ameline: {
    nom: 'Ameline',
    de: 'la mère de Colin',
    voix: 190,
    ...dame('f_ronde', 1, ['VEIL', 'APRON'], 0x4f5f6e, 0xc9bda2, 0.6, 0x4b4038, { s: 0.92 }),
  },
  maitre: {
    nom: 'Le maître',
    de: 'maître d’œuvre',
    voix: 96,
    ...robe('h_sec', 2, ['HAIR', 'CAP', 'BEARD'], 0x31486e, 0x2b2f38, 0.97, 0x4b4038, {
      barbe: 1.05,
      s: 1.0,
    }),
  },
  raoul: {
    nom: 'Raoul',
    de: 'maçon',
    voix: 112,
    ...homme('h_large', 2, ['COIF', 'APRON'], 0x5a5240, 0xb0a084, 0.3, 0x4b4038, { s: 1.0 }),
  },
  odon: {
    nom: 'Odon',
    de: 'maçon',
    voix: 134,
    ...homme('h_sec', 0, ['HAIR', 'BEARD', 'APRON'], 0x6e5648, 0x6b5a48, 0.22, 0x3e4552, {
      barbe: 0.5,
      s: 1.02,
    }),
  },
  gerbert: {
    nom: 'Gerbert',
    de: 'maçon',
    voix: 102,
    ...homme('h_fort', 1, ['STRAWHAT', 'BEARD', 'APRON'], 0x7f6b4c, 0x9c8a70, 0.4, 0x4b4038, {
      barbe: 0.7,
      s: 0.99,
    }),
  },
  bertin: {
    nom: 'Bertin',
    de: 'apprenti maçon',
    voix: 168,
    ...homme('h_jeune', 1, ['CAP', 'HAIR', 'APRON'], 0x667058, 0x74453a, 0.6, 0x5a4a52, {
      s: 0.95,
    }),
  },
  hugues: {
    nom: 'Hugues',
    de: 'tailleur de pierre',
    voix: 138,
    ...homme('h_jeune', 1, ['HAIR', 'BEARD', 'APRON'], 0x4f5f4a, 0x6b5a48, 0.44, 0x4b4038, {
      barbe: 0.5,
      s: 1.0,
    }),
  },
  martin: {
    nom: 'Martin',
    de: 'tailleur de pierre',
    voix: 98,
    ...homme('h_fort', 2, ['COIF', 'APRON'], 0x7a4f3a, 0xb0a084, 0.16, 0x3e4552, {
      barbe: 0.9,
      s: 1.02,
    }),
  },
  josse: {
    nom: 'Josse',
    de: 'le fondeur',
    voix: 80,
    ...homme('h_sec', 3, ['HAIR', 'APRON'], 0x4a3a32, 0x3c302a, 0.88, 0x3a322e, { s: 1.03 }),
  },
  aude: {
    nom: 'Aude',
    de: 'la fille du fondeur',
    voix: 300,
    ...dame('f_jeune', 1, ['HAIR', 'TRESSE', 'APRON'], 0xa0603a, 0x9c8a70, 0.74, 0x4b4038, {
      petit: true,
      s: 0.75,
    }),
  },
  oudin: {
    nom: 'Oudin',
    de: 'le fils de Jehanne',
    voix: 312,
    ...homme('h_gamin', 3, ['HAIR'], 0x6a463e, 0x6b5a48, 0.34, 0x4b4038, { petit: true, s: 0.66 }),
  },
  // la dédicace : tout le monde a vieilli, sauf la petite
  oudin2: {
    nom: 'Oudin',
    de: 'le fils de Jehanne',
    voix: 152,
    ...homme('h_jeune', 3, ['HAIR', 'APRON'], 0x6a463e, 0x6b5a48, 0.34, 0x4b4038, { s: 0.98 }),
  },
  jehanne4: {
    nom: 'Jehanne',
    de: 'maître d’œuvre',
    voix: 214,
    ...dame('f_mure', 4, ['HAIR', 'TRESSE', 'APRON'], 0x4c6656, 0x9c8a70, 0.62, 0x4b4038, {
      s: 0.97,
    }),
  },
  perrin3: {
    nom: 'Perrin',
    de: 'le puisatier',
    voix: 94,
    ...homme('h_vieux', 2, ['COIF', 'BEARD'], 0x7d6a52, 0x9c8a70, 0.98, 0x4b4038, {
      barbe: 1.1,
      s: 0.96,
    }),
  },
  heloise3: {
    nom: 'Héloïse',
    de: 'la verrière',
    voix: 194,
    ...dame('f_vieille', 3, ['VEIL', 'GUIMPE'], 0x35507e, 0xa9b6c2, 0.95, 0x4b4038, { s: 0.92 }),
  },
  lambert3: {
    nom: 'Lambert',
    de: 'l’imagier',
    voix: 108,
    ...homme('h_fin', 1, ['HAIR', 'BEARD', 'APRON'], 0x4a5868, 0x6b5a48, 0.92, 0x5a4a52, {
      barbe: 0.95,
      s: 0.98,
    }),
  },
  eveque: {
    nom: 'L’évêque',
    de: 'le nouveau',
    voix: 126,
    ...robe(
      'h_sec',
      1,
      ['MITRE', 'CAPE', 'CROZIER', 'TONSURE'],
      0xe4decd,
      0x35507e,
      0.58,
      0x222222,
    ),
  },
  coline: {
    nom: 'La petite',
    de: 'la fille d’Oudin',
    voix: 330,
    ...dame('h_gamin', 3, ['HAIR', 'TRESSE'], 0x9c7634, 0x9c8a70, 0.42, 0x4b4038, {
      petit: true,
      s: 0.62,
    }),
  },
  // ceux qui cherchent de l'ouvrage, et qu'on engage
  gontier: {
    nom: 'Gontier',
    de: 'terrassier',
    voix: 106,
    ...homme('h_fort', 2, ['STRAWHAT', 'HAIR', 'BEARD'], 0x7a5a3c, 0x9c8a70, 0.24, 0x4b4038, {
      barbe: 0.7,
      s: 1.04,
    }),
  },
  odon: {
    nom: 'Odon',
    de: 'terrassier',
    voix: 96,
    ...homme('h_large', 0, ['HAIR', 'BEARD'], 0x5a6a4e, 0x8a7458, 0.24, 0x4b4038, {
      barbe: 0.5,
      s: 1.02,
    }),
  },
  ermengarde: {
    nom: 'Ermengarde',
    de: 'porteuse',
    voix: 176,
    ...dame('f_ronde', 2, ['VEIL', 'APRON'], 0x5c4a5e, 0xc2b392, 0.6, 0x4b4038, { s: 1.0 }),
  },
  baudouin: {
    nom: 'Baudouin',
    de: 'gâcheur',
    voix: 122,
    ...homme('h_vieux_rond', 1, ['COIF', 'APRON'], 0x6b7258, 0xb0a084, 0.3, 0x4b4038, { s: 0.98 }),
  },
  herve: {
    nom: 'Hervé',
    de: 'porteur de pierres',
    voix: 88,
    ...homme('h_large', 1, ['HAIR', 'BEARD'], 0x5a4a3c, 0x6b5a48, 0.2, 0x3e4552, {
      barbe: 0.9,
      s: 1.08,
    }),
  },
  ysabeau: {
    nom: 'Ysabeau',
    de: 'porteuse d’eau',
    voix: 202,
    ...dame('f_mure', 1, ['VEIL'], 0x8a5a3e, 0xc9bda2, 0.5, 0x4b4038, { s: 0.97 }),
  },
  thierry: {
    nom: 'Thierry',
    de: 'tailleur de pierre',
    voix: 130,
    ...homme('h_sec', 0, ['CAP', 'HAIR', 'APRON'], 0x6e5648, 0x35507e, 0.46, 0x4b4038, { s: 1.0 }),
  },
  mathilde: {
    nom: 'Mathilde',
    de: 'porteuse',
    voix: 188,
    ...dame('f_jeune', 2, ['VEIL', 'APRON'], 0x4a5f52, 0xb0a084, 0.4, 0x4b4038, { s: 1.02 }),
  },
  gaucher: {
    nom: 'Gaucher',
    de: 'maçon, cousin de Garin',
    voix: 92,
    ...homme('h_large', 0, ['HAIR', 'BEARD', 'APRON'], 0x5f6a4c, 0x4a4438, 0.34, 0x4b4038, {
      barbe: 0.9,
      s: 1.05,
    }),
  },
  landry: {
    nom: 'Landry',
    de: 'maçon, l’autre cousin de Garin',
    voix: 128,
    ...homme('h_sec', 0, ['STRAWHAT', 'HAIR', 'APRON'], 0x8a6a3e, 0x5a6470, 0.24, 0x4b4038, {
      s: 1.01,
    }),
  },
  garin: {
    nom: 'Garin',
    de: 'maçon',
    voix: 100,
    ...homme('h_fort', 1, ['CAP', 'HAIR', 'BEARD', 'APRON'], 0x7a4f3a, 0x4a5868, 0.3, 0x4b4038, {
      barbe: 0.8,
      s: 1.03,
    }),
  },
  guibert: {
    nom: 'Guibert',
    de: 'haleur',
    voix: 78,
    ...homme('h_large', 0, ['HAIR', 'BEARD', 'HOOD'], 0x4d5a44, 0x6b5a48, 0.24, 0x3e4552, {
      barbe: 1,
      s: 1.1,
    }),
  },
  aubry: {
    nom: 'Aubry',
    de: 'marcheur de roue',
    voix: 148,
    ...homme('h_fin', 1, ['STRAWHAT', 'HAIR'], 0x8a6d3e, 0xb0a084, 0.3, 0x4b4038, { s: 0.97 }),
  },
  pernelle: {
    nom: 'Pernelle',
    de: 'marcheuse de roue',
    voix: 210,
    ...dame('f_ronde', 1, ['VEIL', 'APRON'], 0x7a3e3a, 0xc9bda2, 0.4, 0x4b4038, { s: 0.98 }),
  },
  alix: {
    nom: 'Alix',
    de: 'couvreuse',
    voix: 186,
    ...dame('f_jeune', 0, ['TRESSE', 'APRON'], 0x3e5670, 0x6b5a48, 0.3, 0x4b4038, { s: 1.0 }),
  },
  foulques: {
    nom: 'Foulques',
    de: 'charpentier',
    voix: 104,
    ...homme('h_vieux', 1, ['HAIR', 'BEARD', 'APRON'], 0x6b4a2e, 0x5a4a3c, 0.6, 0x3e4552, {
      barbe: 0.8,
      s: 1.02,
    }),
  },
  robin: {
    nom: 'Robin',
    de: 'apprenti',
    voix: 205,
    ...homme('h_jeune', 1, ['CAP', 'HAIR', 'APRON'], 0x5c7a4a, 0x4a5868, 0.3, 0x4b4038, {
      s: 0.95,
    }),
  },
  clemence: {
    nom: 'Clémence',
    de: 'verrière',
    voix: 198,
    ...dame('f_mure', 0, ['VEIL', 'APRON'], 0x35507e, 0xc9bda2, 0.4, 0x4b4038, { s: 0.99 }),
  },
  gilles: {
    nom: 'Gilles',
    de: 'le charpentier',
    voix: 142,
    ...homme('h_jeune', 2, ['CAP', 'HAIR', 'APRON'], 0x5f6a72, 0x5a5240, 0.3, 0x4b4038, { s: 1.0 }),
  },
  anselme: {
    nom: 'Anselme',
    de: 'charpentier',
    voix: 136,
    ...homme('h_jeune', 1, ['COIF', 'HAIR', 'APRON'], 0x5a5f44, 0x6b5a48, 0.26, 0x3e4552, {
      s: 1.01,
    }),
  },
  // leurs enfants, une génération plus tard
  colas: {
    nom: 'Colas',
    de: 'tailleur, fils de Thierry',
    voix: 138,
    ...homme('h_fin', 0, ['CAP', 'HAIR', 'APRON'], 0x7a6a52, 0x35507e, 0.34, 0x4b4038, { s: 1.0 }),
  },
  agnes: {
    nom: 'Agnès',
    de: 'marcheuse de roue, fille de Pernelle',
    voix: 214,
    ...dame('f_jeune', 1, ['VEIL', 'APRON'], 0x8a4a3e, 0xb0a084, 0.36, 0x4b4038, { s: 1.0 }),
  },
  martin: {
    nom: 'Martin',
    de: 'maçon, petit cousin de Garin',
    voix: 112,
    ...homme('h_fort', 2, ['CAP', 'HAIR', 'APRON'], 0x6e4c3c, 0x4a5868, 0.22, 0x4b4038, {
      s: 1.05,
    }),
  },
  odette: {
    nom: 'Odette',
    de: 'porteuse, fille de Mathilde',
    voix: 196,
    ...dame('f_mure', 2, ['VEIL', 'APRON'], 0x4f6a58, 0xc2b392, 0.38, 0x4b4038, { s: 1.03 }),
  },
  bastien: {
    nom: 'Bastien',
    de: 'gâcheur, fils de Baudouin',
    voix: 150,
    ...homme('h_vieux_rond', 1, ['HAIR', 'APRON'], 0x7a8060, 0xb0a084, 0.24, 0x4b4038, { s: 0.97 }),
  },
  lucie: {
    nom: 'Lucie',
    de: 'tailleuse d’images',
    voix: 192,
    ...dame('f_jeune', 2, ['TRESSE', 'APRON'], 0x6a5478, 0x9c8a70, 0.26, 0x4b4038, { s: 0.98 }),
  },
  renart: {
    nom: 'Renart',
    de: 'marcheur de roue',
    voix: 126,
    ...homme('h_sec', 1, ['STRAWHAT', 'HAIR', 'BEARD'], 0x9a5a34, 0xb0a084, 0.3, 0x4b4038, {
      barbe: 0.5,
      s: 1.0,
    }),
  },
  tiphaine: {
    nom: 'Tiphaine',
    de: 'charpentière',
    voix: 176,
    ...dame('f_mure', 1, ['HAIR', 'TRESSE', 'APRON'], 0x5f6a4a, 0x5a5240, 0.44, 0x4b4038, {
      s: 1.0,
    }),
  },
  gobert: {
    nom: 'Gobert',
    de: 'le carrier',
    voix: 90,
    ...homme('h_vieux_rond', 2, ['STRAWHAT', 'HAIR', 'BEARD'], 0x8a7348, 0x9c8a70, 0.85, 0x4b4038, {
      barbe: 0.7,
      s: 1.02,
    }),
  },
};
/** Ce qui reste à marcher après chaque point d'un chemin. */
const restes = (liste) => {
  const R = liste.map(() => 0);
  for (let i = liste.length - 2; i >= 0; i--) {
    R[i] = R[i + 1] + hypot(liste[i + 1][0] - liste[i][0], liste[i + 1][1] - liste[i][1]);
  }

  return R;
};

/** Ce qu'on quitte volontiers des pieds pour se tourner. */
const DEBOUT = /^(repos|parle|montre|paume|veille|guide|pose|taille|gache|table|equarrit)$/;
const POSTURE = /^(repos|parle|montre|assis|chauffe|paume|veille)$/;

export class Acteur {
  constructor(recit, id, look = id) {
    this.recit = recit;
    this.id = id;
    this.vetu(look);
    this.route = null;
    this.dit = 0;
    this.cl = 1 + random() * 3;
    this.geste = 'repos';
    this.outil = 0;
    this.vu = 1;
    this.suis = 0;
    this.salue = 1;
    this.hy = 0;
  }

  /** Change d'apparence (le petit Colin grandit). */
  vetu(look) {
    const def = GENS[look] || { nom: '', voix: 150, foule: 1 };
    const recit = this.recit;
    const point = this.p;
    const p = recit.monde.habitants.spawn(
      GENS[look] ? 'manant' : look,
      point?.x || 0,
      point?.y ?? GND,
      point?.z || 0,
      point?.a || 0,
      point ? 1 : 0,
    );
    this.def = def;
    this.nom = def.nom;
    Object.assign(p, def, {
      nom: undefined,
      role: 'recit',
      petit: def.foule ? p.petit : !!def.petit,
      rate: 1,
      mine: 0.16,
      ft: 1,
    });
    p.mask0 = p.mask;
    this.p = p;
    if (this.outil) {
      hold(p, PART[this.outil]);
    }
  }

  get x() {
    return this.p.x;
  }

  get y() {
    return this.p.y;
  }

  get z() {
    return this.p.z;
  }

  /** Hauteur des yeux. */
  get tete() {
    return this.p.y + (this.assis ? 1.22 : 1.62) * this.p.s * (this.p.petit ? 1.03 : 1);
  }

  dist() {
    const joueur = this.recit.joueur;
    return hypot(joueur.x - this.p.x, joueur.z - this.p.z);
  }

  /** Place le personnage. S'il est déjà là et qu'on le voit, il s'y rend à pied. */
  pose(x, z, vers = null, geste = 'repos', outil = 0) {
    const p = this.p;
    const neuf = !this.la;
    const distance = hypot(p.x - x, p.z - z);
    this.geste = geste;
    this.outil = outil;
    this.suis = 0;
    const a = vers == null ? p.a : Array.isArray(vers) ? atan2(vers[0] - x, vers[1] - z) : vers;
    this.la = true;
    p.gone = 0;
    p.ft = 1;
    if (!neuf && distance < 0.3) {
      this.a1 = a;
      this.prend();
      return this;
    }

    if (!neuf && distance < 60 && !this.recit.masque && this.recit.voit(p.x, p.y + 1, p.z)) {
      this.va(x, z, { a });
      return this;
    }

    this.route = null;
    p.x = x;
    p.z = z;
    p.y = this.recit.monde.habitants.ground(x, z);
    p.a = this.a1 = a;
    if (neuf) {
      p.fade = this.recit.masque ? 1 : 0;
    }

    this.prend();
    return this;
  }

  prend() {
    hold(this.p, this.outil ? PART[this.outil] : 0);
    this.p.clip = this.geste;
    this.assis = /^(assis|tend|hisse)$/.test(this.geste);
  }

  /** Change d'occupation sur place. */
  fait(geste, outil = 0) {
    this.geste = geste;
    this.outil = outil;
    if (!this.route) {
      this.prend();
    }

    return this;
  }

  tourne(v) {
    this.a1 = Array.isArray(v) ? atan2(v[0] - this.p.x, v[1] - this.p.z) : v;
    return this;
  }

  /** Va quelque part à pied ; promesse tenue à l'arrivée. */
  va(x, z, { a = null, vite = 0, geste, outil, porte = 0 } = {}) {
    if (geste) {
      this.geste = geste;
    }

    if (outil != null) {
      this.outil = outil;
    }

    this.suis = 0;
    const joueur = this.recit.joueur;
    const L = joueur.auSol(() => joueur.chemin(this.p.x, this.p.z, x, z)) || [[x, z]];
    const aa = Array.isArray(a) ? atan2(a[0] - x, a[1] - z) : a;
    hold(this.p, porte ? PART[porte] : 0);
    return new Promise((ok) => {
      this.route = { L, i: 0, a: aa, vite, ok, porte };
    });
  }

  /** Suit le joueur de près. */
  accompagne(oui = true) {
    this.cote =
      oui &&
      Object.values(this.recit.personnages).some(
        (element) => element !== this && element.suis && !element.cote,
      )
        ? 1
        : 0;
    this.suis = oui ? 1 : 0;
    this.tr = 0;
    if (oui) {
      this.geste = 'repos';
      this.outil = 0;
      this.prend();
    }

    return this;
  }

  /** On lui parle : il s'arrête là où il est. */
  halte() {
    const route = this.route;
    if (route && !this.suis) {
      this.route = null;
      this.a1 = this.p.a;
      this.prend();
      route.ok?.();
    }

    return this;
  }

  /**
   * Il fait un pas de côté, de k mètres vers (ux, uz) ; mais on ne le pousse ni dans un trou, ni
   * dans un mur : il s'écarte alors le long du bord.
   */
  ecarte(ux, uz, k) {
    const point = this.p;
    const joueur = this.recit.joueur;
    const ok = (x, z) => joueur.libre(x, z, joueur.hauteur(x, z));
    let v = [ux, uz];
    if (this.sol == null && ok(point.x, point.z)) {
      v = [[ux, uz], [-uz, ux], [uz, -ux]].find((q) => ok(point.x + q[0] * k, point.z + q[1] * k));
      if (!v) {
        return;
      }
    }

    point.x += v[0] * k;
    point.z += v[1] * k;
  }

  part() {
    this.p.ft = 0;
    this.la = false;
  }

  /** Fait parler : la bouche suit le débit du texte. */
  parle(dit) {
    this.dit = dit;
    this.dt0 = 0;
  }

  tic(dit) {
    const p = this.p;
    const recit = this.recit;
    const joueur = recit.joueur;
    const habitants = recit.monde.habitants;
    p.fade = clamp(p.fade + clamp((p.ft ?? 1) - p.fade, -dit * 2, dit * 2));
    if (p.fade <= 0) {
      return;
    }

    const dx = joueur.x - p.x;
    const dz = joueur.z - p.z;
    const distance = hypot(dx, dz);
    if (this.suis && (this.tr = (this.tr || 0) - dit) < 0) {
      this.tr = 0.45;
      if (distance > 3.4) {
        const sinus = sin(joueur.cap);
        const cosinus = cos(joueur.cap);
        const sens = this.cote ? -1 : 1;
        const trouve = [
          [joueur.x + sinus * 1.5 + cosinus * 1.2 * sens, joueur.z + cosinus * 1.5 - sinus * 1.2 * sens],
          [joueur.x + sinus * 1.6 - cosinus * 1.2 * sens, joueur.z + cosinus * 1.6 + sinus * 1.2 * sens],
        ].find((q) => joueur.libre(q[0], q[1], joueur.hauteur(q[0], q[1]))) || [joueur.x, joueur.z];
        const Q = joueur.chemin(p.x, p.z, trouve[0], trouve[1]);
        if (Q) {
          this.route = { L: Q, i: 0, a: null, vite: distance > 7 ? 2 : 1 };
        }

        if (distance > 45 && !recit.voit(p.x, p.y + 1, p.z)) {
          p.x = joueur.x + sinus * 7;
          p.z = joueur.z + cosinus * 7;
          const b = joueur.abord(p.x, p.z);
          if (b) {
            p.x = b[0];
            p.z = b[1];
          }

          p.y = habitants.ground(p.x, p.z);
          this.route = null;
        }
      }
    }

    const route = this.route;
    p.cale = !route && this.geste === 'roue' && this.cale ? this.cale() : null;
    if (route) {
      let w = route.L[route.i];
      let ex = w[0] - p.x;
      let ez = w[1] - p.z;
      let e = hypot(ex, ez);
      while (route.i < route.L.length - 1 && e < 0.35) {
        w = route.L[++route.i];
        ex = w[0] - p.x;
        ez = w[1] - p.z;
        e = hypot(ex, ez);
      }

      const der = route.i === route.L.length - 1;
      const R0 = (route.R ||= restes(route.L));
      const loin = e + R0[route.i];
      if (loin < (route.m ?? 1e9) - 0.004) {
        route.m = loin;
        route.b = 0;
      } else {
        route.b = (route.b || 0) + dit;
      } // on le pousse, ou quelqu'un tient la place : il est arrivé

      const bute = der && ((e < 0.9 && route.b > 0.25) || route.b > 3);
      if (
        (this.suis && distance < 1.9) ||
        bute ||
        (der && (e < 0.012 || (e < 0.8 && distance < 0.75)))
      ) {
        /* le joueur occupe la place : à côté, c'est aussi bien */ this.route = null;
        if (route.a != null) {
          this.a1 = route.a;
        } else {
          this.a1 = p.a;
        }

        this.prend();
        route.ok?.();
      } else {
        const marche = route.porte
          ? { BUCKET: 'seau', BROUETTE: 'brouette', CANDLE: 'procession', CROZIER: 'crosse' }[
              route.porte
            ] || 'porte'
          : route.vite
            ? 'court'
            : 'va';
        const v =
          route.porte && route.vite ? 1.9 : route.vite === 2 ? 3.9 : route.vite ? 2.9 : 1.62;
        const angle = atan2(ex, ez);
        const t = ecart(p.a, angle);
        p.a += t * min(1, dit * 7);
        const pas = min(
          e,
          marcheVers(p, e + R0[route.i], v * (abs(t) > 1.1 ? 0.35 : 1), marche, dit),
        );
        if (e > 0) {
          p.x += (ex / e) * pas;
          p.z += (ez / e) * pas;
        }

        if (distance < 0.62 && !this.suis) {
          this.ecarte(-dx / (distance || 1), -dz / (distance || 1), 0.62 - distance);
        }
      }
    } else {
      p.vm = 0;
      p.rate = this.allure ?? 1;
      const libre = POSTURE.test(this.geste);
      let a = this.a1 ?? p.a;
      if (
        libre &&
        this.salue &&
        distance < 4.6 &&
        (this.dit > 0 || distance < 3.4 || recit.face === this)
      ) {
        a = atan2(dx, dz);
      }

      const tour = !this.assis && pivote(p, ecart(p.a, a), dit);
      p.clip =
        tour && DEBOUT.test(this.geste)
          ? 'pietine'
          : this.dit > 0 && this.geste === 'repos'
            ? 'parle'
            : this.geste;
    }

    if (this.suis) {
      for (const id in recit.personnages) {
        const acteur = recit.personnages[id];
        const ex = p.x - acteur.p.x;
        const ez = p.z - acteur.p.z;
        const e = hypot(ex, ez);
        if (acteur === this || !(acteur.p.fade > 0.4) || e > 0.72 || abs(acteur.p.y - p.y) > 1) {
          continue;
        }

        const k = min(0.72 - e, dit * 1.8);
        const u = e || 1;
        p.x += ((e ? ex : 1) / u) * k;
        p.z += (ez / u) * k;
      }
    } // deux personnes ne tiennent pas dans la même robe

    const fixe = joueur.fixe;
    if (fixe && !this.pres) {
      const ex = p.x - fixe.p[0];
      const ez = p.z - fixe.p[2];
      const e = hypot(ex, ez);
      const t = 0.84 - e;
      if (t > 0 && abs(p.y + 1.6 - fixe.p[1]) < 1.5) {
        this.ecarte((e ? ex : 1) / (e || 1), ez / (e || 1), min(t, dit * 2.6));
      }
    } // on s'écarte de qui se penche sur son ouvrage

    const y = habitants.ground(p.x, p.z) + this.hy + (joueur.relief?.(p.x, p.z) || 0);
    p.y = this.sol != null ? this.sol : abs(y - p.y) > 2 ? y : damp(p.y, y, 10, dit);
    // regard : la tête, puis les yeux, puis un clignement
    let tl = 0;
    let tt = 0;
    let oe = 0;
    const v = this.vise;
    if ((v || (this.vu && distance < 9)) && !/^(prie|gisant)$/.test(this.geste)) {
      const tx = v ? v[0] - p.x : dx;
      const tz = v ? v[2] - p.z : dz;
      const ty = (v ? v[1] : joueur.y + OEIL) - this.tete;
      const l = ecart(p.a, atan2(tx, tz));
      if (abs(l) < 1.9 || v) {
        tl = clamp(l, -1.05, 1.05);
        oe = clamp(l - tl, -0.35, 0.35);
        tt = clamp(atan2(ty, hypot(tx, tz)), -0.6, 0.6);
        if (!libre0(this.geste)) {
          tl *= 0.75;
          tt *= 0.5;
        }
      }
    }

    p.tl = damp(p.tl || 0, tl, 5, dit);
    p.tt = damp(p.tt || 0, tt, 5, dit);
    p.oeil = damp(p.oeil || 0, oe + (this.dit > 0 ? 0 : this.ox || 0), 14, dit);
    if ((this.to = (this.to || 0) - dit) < 0) {
      this.to = 0.8 + random() * 2.6;
      this.ox = random() < 0.6 ? 0 : (random() - 0.5) * 0.34;
    }

    this.cl -= dit;
    if (this.cl < 0) {
      this.cl = random() < 0.14 ? 0.22 : 2.2 + random() * 3.6;
      this.clt = 0.19;
    }

    this.clt = max(0, (this.clt || 0) - dit);
    const c = this.clt ? sin(PI * (1 - this.clt / 0.19)) : 0;
    p.cil = this.geste === 'prie' ? 1 : c;
    if (this.dit > 0) {
      this.dit -= dit;
      this.dt0 += dit;
      const u = this.dt0 * 6.2;
      const k = abs(sin(u) * 0.62 + sin(u * 1.73 + 1) * 0.38);
      p.bouche = damp(
        p.bouche || 0,
        0.08 + 0.62 * k * (sin(this.dt0 * 1.1 + 2) > -0.72 ? 1 : 0.1),
        22,
        dit,
      );
    } else {
      p.bouche = damp(p.bouche || 0, 0, 12, dit);
    }

    p.mine = damp(p.mine || 0, this.humeur ?? 0.16, 3, dit);
  }
}
const libre0 = (g) => POSTURE.test(g);
/**
 * Petites marques de vie pour la foule autour du joueur : battre des paupières, lever les yeux sur
 * qui passe.
 */
export function vivant(p, dt, cx, cz, cy) {
  p.vb = (p.vb ?? random() * 4) - dt;
  if (p.vb < 0) {
    p.vb = 2 + random() * 4;
    p.vc = 0.19;
    p.vg = random();
  }

  p.vc = max(0, (p.vc || 0) - dt);
  p.cil = p.vc ? sin(PI * (1 - p.vc / 0.19)) : 0;
  p.mine ??= 0.12;
  const dx = cx - p.x;
  const dz = cz - p.z;
  const distance = hypot(dx, dz);
  let l = 0;
  let t = 0;
  if (distance < 5.5 && p.vg < 0.62) {
    const q = ecart(p.a, atan2(dx, dz));
    if (abs(q) < 1.5) {
      l = clamp(q, -0.95, 0.95);
      t = clamp(atan2(cy - p.y - 1.6 * p.s, distance), -0.4, 0.4);
    }
  }

  p.tl = damp(p.tl || 0, l, 3.4, dt);
  p.tt = damp(p.tt || 0, t, 3.4, dt);
}
