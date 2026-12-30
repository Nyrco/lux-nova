import { PART, VISAGE, hold } from '../world/people.js';
import { marche as marcheVers, pivote } from '../world/allure.js';
import { GND } from '../world/terrain.js';
import { ecart, OEIL } from './marche.js';
import { clamp, damp, lerp } from '../core/util.js';
const { PI, sin, cos, abs, min, max, hypot, atan2, random, floor } = Math;

// Les personnages du récit : une figure à chacun, une conduite simple (aller, attendre, suivre, travailler),
// un regard qui cherche le joueur, et une bouche qui bouge quand ils parlent.
const bits = (...L) => L.reduce((m, k) => (m | (1 << PART[k])) >>> 0, 1), ton = (c, h) => ((c & 0xffffff) | (clamp(Math.round(h * 255), 0, 255) << 24)) >>> 0;
const homme = (vis, peau, pieces, tun, coiffe, poil, chausses, o = {}) => ({ kind: 'court', vis: VISAGE[vis], peau, mask: bits(...pieces), look: [ton(tun, .3), ton(coiffe, poil), chausses], s: 1, barbe: .8, ...o }), robe = (...a) => { const d = homme(...a); d.kind = 'long'; d.mask = (d.mask | 1 << 27) >>> 0; return d; }, dame = (...a) => { const d = homme(...a); d.kind = 'femme'; d.mask = (d.mask | 1 << 27) >>> 0; return d; };
export const GENS = {
  oudart: { nom: 'Oudart', de: 'le parlier', voix: 92, ...homme('h_vieux', 2, ['HAIR', 'CAP', 'BEARD', 'APRON'], 0x6a463e, 0x4a5868, .92, 0x4b4038, { barbe: 1.15, s: .98 }) },
  colin: { nom: 'Colin', de: 'l’apprenti', voix: 265, ...homme('h_gamin', 0, ['HAIR'], 0x9c7634, 0x6b5a48, .52, 0x5a4a52, { petit: true, s: .72 }) },
  colin2: { nom: 'Colin', de: 'compagnon', voix: 150, ...homme('h_jeune', 0, ['HAIR', 'CAP', 'APRON'], 0x9c7634, 0x74453a, .52, 0x5a4a52, { s: .99 }) },
  colin3: { nom: 'Colin', de: 'le parlier', voix: 118, ...homme('h_fin', 1, ['HAIR', 'BEARD', 'APRON'], 0x9c7634, 0x74453a, .52, 0x4b4038, { s: 1.01, barbe: .62 }) },
  thibaud: { nom: 'Thibaud', de: 'chanoine', voix: 128, ...robe('h_large', 1, ['TONSURE', 'CAPE'], 0xd8d2c2, 0x2f2b29, .6, 0x222222) },
  thibaud2: { nom: 'Thibaud', de: 'chanoine', voix: 122, ...robe('h_large', 2, ['TONSURE', 'CAPE'], 0xd8d2c2, 0x2f2b29, .9, 0x222222) },
  basile: { nom: 'Basile', de: 'le taillandier', voix: 100, ...homme('h_large', 1, ['CAP', 'BEARD', 'APRON'], 0x6e5648, 0x4a5868, .30, 0x4b4038, { barbe: .9, s: 1.0 }) },
  perrin: { nom: 'Perrin', de: 'le puisatier', voix: 104, ...homme('h_fort', 1, ['COIF', 'BEARD'], 0x7d6a52, 0x9c8a70, .3, 0x4b4038, { barbe: .55, s: 1.03 }) },
  aelis: { nom: 'Aélis', de: 'la mortelière', voix: 205, ...dame('f_mure', 4, ['VEIL'], 0x66694a, 0xb0a084, .5, 0x4b4038, { s: .95 }) },
  renaud: { nom: 'Renaud', de: 'tailleur de pierre', voix: 116, ...homme('h_sec', 1, ['HAIR', 'CAP', 'BEARD', 'APRON'], 0x8a7a66, 0x6a463e, .35, 0x3e4552, { barbe: .6 }) },
  guerin: { nom: 'Guérin', de: 'le forgeron', voix: 84, ...homme('h_large', 1, ['COIF', 'BEARD', 'APRON'], 0x5a4a3c, 0x5a4a3c, .2, 0x4b4038, { barbe: 1.25, s: 1.06 }) },
  mahaut: { nom: 'Mahaut', de: 'la charpentière', voix: 182, ...dame('f_ronde', 4, ['VEIL', 'GUIMPE'], 0x74453a, 0x9c8a70, .6, 0x4b4038, { s: .99 }) },
  heloise: { nom: 'Héloïse', de: 'la verrière', voix: 214, ...dame('f_jeune', 3, ['HAIR', 'TRESSE'], 0x35507e, 0x586874, .74, 0x4b4038, { s: .96 }) },
  gautier: { nom: 'Gautier', de: 'l’évêque', voix: 110, ...robe('h_vieux_rond', 2, ['MITRE', 'CAPE', 'CROZIER', 'TONSURE'], 0xe4decd, 0x7c1f2e, .92, 0x222222) },
  perrin2: { nom: 'Perrin', de: 'le puisatier', voix: 100, ...homme('h_fort', 2, ['COIF', 'BEARD'], 0x7d6a52, 0x9c8a70, .92, 0x4b4038, { barbe: .75, s: 1.0 }) },
  aelis2: { nom: 'Aélis', de: 'la mortelière', voix: 196, ...dame('f_vieille', 4, ['VEIL'], 0x66694a, 0xb0a084, .95, 0x4b4038, { s: .92 }) },
  mahaut2: { nom: 'Mahaut', de: 'la charpentière', voix: 174, ...dame('f_ronde', 4, ['VEIL', 'GUIMPE'], 0x74453a, 0x9c8a70, .92, 0x4b4038, { s: .97 }) },
  heloise2: { nom: 'Héloïse', de: 'la verrière', voix: 204, ...dame('f_mure', 3, ['HAIR', 'TRESSE'], 0x35507e, 0x586874, .86, 0x4b4038, { s: .96 }) },
  ameline2: { nom: 'Ameline', de: 'votre mère', voix: 184, ...dame('f_vieille', 1, ['VEIL', 'APRON'], 0x4f5f6e, 0xc9bda2, .95, 0x4b4038, { s: .90 }) },
  lambert2: { nom: 'Lambert', de: 'l’imagier', voix: 116, ...homme('h_fin', 1, ['HAIR', 'BEARD', 'APRON'], 0x4a5868, 0x6b5a48, .74, 0x5a4a52, { barbe: .6 }) },
  lambert: { nom: 'Lambert', de: 'l’imagier', voix: 124, ...homme('h_fin', 0, ['HAIR', 'APRON'], 0x4a5868, 0x6b5a48, .1, 0x5a4a52) },
  jehanne: { nom: 'Jehanne', de: 'porteuse d’eau', voix: 290, ...dame('f_jeune', 4, ['HAIR', 'TRESSE'], 0x4c6656, 0x9c8a70, .3, 0x4b4038, { petit: true, s: .76 }) },
  jehanne2: { nom: 'Jehanne', de: 'l’apprentie', voix: 244, ...dame('f_jeune', 4, ['HAIR', 'TRESSE'], 0x4c6656, 0x9c8a70, .3, 0x4b4038, { s: .92 }) },
  jehanne3: { nom: 'Jehanne', de: 'la parlière', voix: 226, ...dame('f_jeune', 4, ['HAIR', 'TRESSE', 'APRON'], 0x4c6656, 0x9c8a70, .3, 0x4b4038, { s: .97 }) },
  ameline: { nom: 'Ameline', de: 'la mère de Colin', voix: 190, ...dame('f_ronde', 1, ['VEIL', 'APRON'], 0x4f5f6e, 0xc9bda2, .6, 0x4b4038, { s: .92 }) },
  maitre: { nom: 'Le maître', de: 'maître d’œuvre', voix: 96, ...robe('h_sec', 2, ['HAIR', 'CAP', 'BEARD'], 0x31486e, 0x2b2f38, .97, 0x4b4038, { barbe: 1.05, s: 1.0 }) },
  raoul: { nom: 'Raoul', de: 'maçon', voix: 112, ...homme('h_large', 2, ['COIF', 'APRON'], 0x5a5240, 0xb0a084, .3, 0x4b4038, { s: 1.0 }) },
  odon: { nom: 'Odon', de: 'maçon', voix: 134, ...homme('h_sec', 0, ['HAIR', 'BEARD', 'APRON'], 0x6e5648, 0x6b5a48, .22, 0x3e4552, { barbe: .5, s: 1.02 }) },
  gerbert: { nom: 'Gerbert', de: 'maçon', voix: 102, ...homme('h_fort', 1, ['STRAWHAT', 'BEARD', 'APRON'], 0x7f6b4c, 0x9c8a70, .40, 0x4b4038, { barbe: .7, s: .99 }) },
  bertin: { nom: 'Bertin', de: 'apprenti maçon', voix: 168, ...homme('h_jeune', 1, ['CAP', 'HAIR', 'APRON'], 0x667058, 0x74453a, .60, 0x5a4a52, { s: .95 }) },
  hugues: { nom: 'Hugues', de: 'tailleur de pierre', voix: 138, ...homme('h_jeune', 1, ['HAIR', 'BEARD', 'APRON'], 0x4f5f4a, 0x6b5a48, .44, 0x4b4038, { barbe: .5, s: 1.0 }) },
  martin: { nom: 'Martin', de: 'tailleur de pierre', voix: 98, ...homme('h_fort', 2, ['COIF', 'APRON'], 0x7a4f3a, 0xb0a084, .16, 0x3e4552, { barbe: .9, s: 1.02 }) },
  josse: { nom: 'Josse', de: 'le fondeur', voix: 80, ...homme('h_sec', 3, ['HAIR', 'APRON'], 0x4a3a32, 0x3c302a, .88, 0x3a322e, { s: 1.03 }) },
  aude: { nom: 'Aude', de: 'la fille du fondeur', voix: 300, ...dame('f_jeune', 1, ['HAIR', 'TRESSE', 'APRON'], 0xa0603a, 0x9c8a70, .74, 0x4b4038, { petit: true, s: .75 }) },
  oudin: { nom: 'Oudin', de: 'le fils de Jehanne', voix: 312, ...homme('h_gamin', 3, ['HAIR'], 0x6a463e, 0x6b5a48, .34, 0x4b4038, { petit: true, s: .66 }) },
  // la dédicace : tout le monde a vieilli, sauf la petite
  oudin2: { nom: 'Oudin', de: 'le fils de Jehanne', voix: 152, ...homme('h_jeune', 3, ['HAIR', 'APRON'], 0x6a463e, 0x6b5a48, .34, 0x4b4038, { s: .98 }) },
  jehanne4: { nom: 'Jehanne', de: 'maître d’œuvre', voix: 214, ...dame('f_mure', 4, ['HAIR', 'TRESSE', 'APRON'], 0x4c6656, 0x9c8a70, .62, 0x4b4038, { s: .97 }) },
  perrin3: { nom: 'Perrin', de: 'le puisatier', voix: 94, ...homme('h_vieux', 2, ['COIF', 'BEARD'], 0x7d6a52, 0x9c8a70, .98, 0x4b4038, { barbe: 1.1, s: .96 }) },
  heloise3: { nom: 'Héloïse', de: 'la verrière', voix: 194, ...dame('f_vieille', 3, ['VEIL', 'GUIMPE'], 0x35507e, 0xa9b6c2, .95, 0x4b4038, { s: .92 }) },
  lambert3: { nom: 'Lambert', de: 'l’imagier', voix: 108, ...homme('h_fin', 1, ['HAIR', 'BEARD', 'APRON'], 0x4a5868, 0x6b5a48, .92, 0x5a4a52, { barbe: .95, s: .98 }) },
  eveque: { nom: 'L’évêque', de: 'le nouveau', voix: 126, ...robe('h_sec', 1, ['MITRE', 'CAPE', 'CROZIER', 'TONSURE'], 0xe4decd, 0x35507e, .58, 0x222222) },
  coline: { nom: 'La petite', de: 'la fille d’Oudin', voix: 330, ...dame('h_gamin', 3, ['HAIR', 'TRESSE'], 0x9c7634, 0x9c8a70, .42, 0x4b4038, { petit: true, s: .62 }) },
  // ceux qui cherchent de l'ouvrage, et qu'on engage
  gontier: { nom: 'Gontier', de: 'terrassier', voix: 106, ...homme('h_fort', 2, ['STRAWHAT', 'HAIR', 'BEARD'], 0x7a5a3c, 0x9c8a70, .24, 0x4b4038, { barbe: .7, s: 1.04 }) },
  odon: { nom: 'Odon', de: 'terrassier', voix: 96, ...homme('h_large', 0, ['HAIR', 'BEARD'], 0x5a6a4e, 0x8a7458, .24, 0x4b4038, { barbe: .5, s: 1.02 }) },
  ermengarde: { nom: 'Ermengarde', de: 'porteuse', voix: 176, ...dame('f_ronde', 2, ['VEIL', 'APRON'], 0x5c4a5e, 0xc2b392, .6, 0x4b4038, { s: 1.0 }) },
  baudouin: { nom: 'Baudouin', de: 'gâcheur', voix: 122, ...homme('h_vieux_rond', 1, ['COIF', 'APRON'], 0x6b7258, 0xb0a084, .3, 0x4b4038, { s: .98 }) },
  herve: { nom: 'Hervé', de: 'porteur de pierres', voix: 88, ...homme('h_large', 1, ['HAIR', 'BEARD'], 0x5a4a3c, 0x6b5a48, .20, 0x3e4552, { barbe: .9, s: 1.08 }) },
  ysabeau: { nom: 'Ysabeau', de: 'porteuse d’eau', voix: 202, ...dame('f_mure', 1, ['VEIL'], 0x8a5a3e, 0xc9bda2, .5, 0x4b4038, { s: .97 }) },
  thierry: { nom: 'Thierry', de: 'tailleur de pierre', voix: 130, ...homme('h_sec', 0, ['CAP', 'HAIR', 'APRON'], 0x6e5648, 0x35507e, .46, 0x4b4038, { s: 1.0 }) },
  mathilde: { nom: 'Mathilde', de: 'porteuse', voix: 188, ...dame('f_jeune', 2, ['VEIL', 'APRON'], 0x4a5f52, 0xb0a084, .4, 0x4b4038, { s: 1.02 }) },
  gaucher: { nom: 'Gaucher', de: 'maçon, cousin de Garin', voix: 92, ...homme('h_large', 0, ['HAIR', 'BEARD', 'APRON'], 0x5f6a4c, 0x4a4438, .34, 0x4b4038, { barbe: .9, s: 1.05 }) },
  landry: { nom: 'Landry', de: 'maçon, l’autre cousin de Garin', voix: 128, ...homme('h_sec', 0, ['STRAWHAT', 'HAIR', 'APRON'], 0x8a6a3e, 0x5a6470, .24, 0x4b4038, { s: 1.01 }) },
  garin: { nom: 'Garin', de: 'maçon', voix: 100, ...homme('h_fort', 1, ['CAP', 'HAIR', 'BEARD', 'APRON'], 0x7a4f3a, 0x4a5868, .30, 0x4b4038, { barbe: .8, s: 1.03 }) },
  guibert: { nom: 'Guibert', de: 'haleur', voix: 78, ...homme('h_large', 0, ['HAIR', 'BEARD', 'HOOD'], 0x4d5a44, 0x6b5a48, .24, 0x3e4552, { barbe: 1, s: 1.10 }) },
  aubry: { nom: 'Aubry', de: 'marcheur de roue', voix: 148, ...homme('h_fin', 1, ['STRAWHAT', 'HAIR'], 0x8a6d3e, 0xb0a084, .3, 0x4b4038, { s: .97 }) },
  pernelle: { nom: 'Pernelle', de: 'marcheuse de roue', voix: 210, ...dame('f_ronde', 1, ['VEIL', 'APRON'], 0x7a3e3a, 0xc9bda2, .4, 0x4b4038, { s: .98 }) },
  alix: { nom: 'Alix', de: 'couvreuse', voix: 186, ...dame('f_jeune', 0, ['TRESSE', 'APRON'], 0x3e5670, 0x6b5a48, .3, 0x4b4038, { s: 1.0 }) },
  foulques: { nom: 'Foulques', de: 'charpentier', voix: 104, ...homme('h_vieux', 1, ['HAIR', 'BEARD', 'APRON'], 0x6b4a2e, 0x5a4a3c, .6, 0x3e4552, { barbe: .8, s: 1.02 }) },
  robin: { nom: 'Robin', de: 'apprenti', voix: 205, ...homme('h_jeune', 1, ['CAP', 'HAIR', 'APRON'], 0x5c7a4a, 0x4a5868, .3, 0x4b4038, { s: .95 }) },
  clemence: { nom: 'Clémence', de: 'verrière', voix: 198, ...dame('f_mure', 0, ['VEIL', 'APRON'], 0x35507e, 0xc9bda2, .4, 0x4b4038, { s: .99 }) },
  gilles: { nom: 'Gilles', de: 'le charpentier', voix: 142, ...homme('h_jeune', 2, ['CAP', 'HAIR', 'APRON'], 0x5f6a72, 0x5a5240, .30, 0x4b4038, { s: 1.0 }) },
  anselme: { nom: 'Anselme', de: 'charpentier', voix: 136, ...homme('h_jeune', 1, ['COIF', 'HAIR', 'APRON'], 0x5a5f44, 0x6b5a48, .26, 0x3e4552, { s: 1.01 }) },
  // leurs enfants, une génération plus tard
  colas: { nom: 'Colas', de: 'tailleur, fils de Thierry', voix: 138, ...homme('h_fin', 0, ['CAP', 'HAIR', 'APRON'], 0x7a6a52, 0x35507e, .34, 0x4b4038, { s: 1.0 }) },
  agnes: { nom: 'Agnès', de: 'marcheuse de roue, fille de Pernelle', voix: 214, ...dame('f_jeune', 1, ['VEIL', 'APRON'], 0x8a4a3e, 0xb0a084, .36, 0x4b4038, { s: 1.0 }) },
  martin: { nom: 'Martin', de: 'maçon, petit cousin de Garin', voix: 112, ...homme('h_fort', 2, ['CAP', 'HAIR', 'APRON'], 0x6e4c3c, 0x4a5868, .22, 0x4b4038, { s: 1.05 }) },
  odette: { nom: 'Odette', de: 'porteuse, fille de Mathilde', voix: 196, ...dame('f_mure', 2, ['VEIL', 'APRON'], 0x4f6a58, 0xc2b392, .38, 0x4b4038, { s: 1.03 }) },
  bastien: { nom: 'Bastien', de: 'gâcheur, fils de Baudouin', voix: 150, ...homme('h_vieux_rond', 1, ['HAIR', 'APRON'], 0x7a8060, 0xb0a084, .24, 0x4b4038, { s: .97 }) },
  lucie: { nom: 'Lucie', de: 'tailleuse d’images', voix: 192, ...dame('f_jeune', 2, ['TRESSE', 'APRON'], 0x6a5478, 0x9c8a70, .26, 0x4b4038, { s: .98 }) },
  renart: { nom: 'Renart', de: 'marcheur de roue', voix: 126, ...homme('h_sec', 1, ['STRAWHAT', 'HAIR', 'BEARD'], 0x9a5a34, 0xb0a084, .30, 0x4b4038, { barbe: .5, s: 1.0 }) },
  tiphaine: { nom: 'Tiphaine', de: 'charpentière', voix: 176, ...dame('f_mure', 1, ['HAIR', 'TRESSE', 'APRON'], 0x5f6a4a, 0x5a5240, .44, 0x4b4038, { s: 1.0 }) },
  gobert: { nom: 'Gobert', de: 'le carrier', voix: 90, ...homme('h_vieux_rond', 2, ['STRAWHAT', 'HAIR', 'BEARD'], 0x8a7348, 0x9c8a70, .85, 0x4b4038, { barbe: .7, s: 1.02 }) },
};
/** Ce qui reste à marcher après chaque point d'un chemin. */
const restes = L => { const R = L.map(() => 0); for (let i = L.length - 2; i >= 0; i--) R[i] = R[i + 1] + hypot(L[i + 1][0] - L[i][0], L[i + 1][1] - L[i][1]); return R; };
/** Ce qu'on quitte volontiers des pieds pour se tourner. */
const DEBOUT = /^(repos|parle|montre|paume|veille|guide|pose|taille|gache|table|equarrit)$/;
const POSTURE = /^(repos|parle|montre|assis|chauffe|paume|veille)$/;

export class Acteur {
  constructor(R, id, look = id) { this.R = R; this.id = id; this.vetu(look); this.route = null; this.dit = 0; this.cl = 1 + random() * 3; this.geste = 'repos'; this.outil = 0; this.vu = 1; this.suis = 0; this.salue = 1; this.hy = 0; }
  /** Change d'apparence (le petit Colin grandit). */
  vetu(look) { const G = GENS[look] || { nom: '', voix: 150, foule: 1 }, R = this.R, o = this.p, p = R.M.C.spawn(GENS[look] ? 'manant' : look, o?.x || 0, o?.y ?? GND, o?.z || 0, o?.a || 0, o ? 1 : 0); this.def = G; this.nom = G.nom; Object.assign(p, G, { nom: undefined, role: 'recit', petit: G.foule ? p.petit : !!G.petit, rate: 1, mine: .16, ft: 1 }); p.mask0 = p.mask; this.p = p; if (this.outil) hold(p, PART[this.outil]); }
  get x() { return this.p.x; } get y() { return this.p.y; } get z() { return this.p.z; }
  /** Hauteur des yeux. */
  get tete() { return this.p.y + (this.assis ? 1.22 : 1.62) * this.p.s * (this.p.petit ? 1.03 : 1); }
  dist() { const m = this.R.Ma; return hypot(m.x - this.p.x, m.z - this.p.z); }
  /** Place le personnage. S'il est déjà là et qu'on le voit, il s'y rend à pied. */
  pose(x, z, vers = null, geste = 'repos', outil = 0) { const p = this.p, neuf = !this.la, d = hypot(p.x - x, p.z - z); this.geste = geste; this.outil = outil; this.suis = 0; const a = vers == null ? p.a : Array.isArray(vers) ? atan2(vers[0] - x, vers[1] - z) : vers; this.la = true; p.gone = 0; p.ft = 1; if (!neuf && d < .3) { this.a1 = a; this.prend(); return this; } if (!neuf && d < 60 && !this.R.masque && this.R.voit(p.x, p.y + 1, p.z)) { this.va(x, z, { a }); return this; } this.route = null; p.x = x; p.z = z; p.y = this.R.M.C.ground(x, z); p.a = this.a1 = a; if (neuf) p.fade = this.R.masque ? 1 : 0; this.prend(); return this; }
  prend() { hold(this.p, this.outil ? PART[this.outil] : 0); this.p.clip = this.geste; this.assis = /^(assis|tend|hisse)$/.test(this.geste); }
  /** Change d'occupation sur place. */
  fait(geste, outil = 0) { this.geste = geste; this.outil = outil; if (!this.route) this.prend(); return this; }
  tourne(v) { this.a1 = Array.isArray(v) ? atan2(v[0] - this.p.x, v[1] - this.p.z) : v; return this; }
  /** Va quelque part à pied ; promesse tenue à l'arrivée. */
  va(x, z, { a = null, vite = 0, geste, outil, porte = 0 } = {}) { if (geste) this.geste = geste; if (outil != null) this.outil = outil; this.suis = 0; const m = this.R.Ma, L = m.auSol(() => m.chemin(this.p.x, this.p.z, x, z)) || [[x, z]]; const aa = Array.isArray(a) ? atan2(a[0] - x, a[1] - z) : a; hold(this.p, porte ? PART[porte] : 0); return new Promise(ok => { this.route = { L, i: 0, a: aa, vite, ok, porte }; }); }
  /** Suit le joueur de près. */
  accompagne(oui = true) { this.cote = oui && Object.values(this.R.P).some(A => A !== this && A.suis && !A.cote) ? 1 : 0; this.suis = oui ? 1 : 0; this.tr = 0; if (oui) { this.geste = 'repos'; this.outil = 0; this.prend(); } return this; }
  /** On lui parle : il s'arrête là où il est. */
  halte() { const q = this.route; if (q && !this.suis) { this.route = null; this.a1 = this.p.a; this.prend(); q.ok?.(); } return this; }
  /** Il fait un pas de côté, de k mètres vers (ux, uz) ; mais on ne le pousse ni dans un trou, ni dans un mur : il s'écarte alors le long du bord. */
  ecarte(ux, uz, k) { const p = this.p, m = this.R.Ma, ok = (x, z) => m.libre(x, z, m.hauteur(x, z)); let v = [ux, uz]; if (this.sol == null && ok(p.x, p.z)) { v = [[ux, uz], [-uz, ux], [uz, -ux]].find(q => ok(p.x + q[0] * k, p.z + q[1] * k)); if (!v) return; } p.x += v[0] * k; p.z += v[1] * k; }
  part() { this.p.ft = 0; this.la = false; }
  /** Fait parler : la bouche suit le débit du texte. */
  parle(n) { this.dit = n; this.dt0 = 0; }

  tic(dt) {
    const p = this.p, R = this.R, m = R.Ma, C = R.M.C; p.fade = clamp(p.fade + clamp((p.ft ?? 1) - p.fade, -dt * 2, dt * 2)); if (p.fade <= 0) return; const dx = m.x - p.x, dz = m.z - p.z, d = hypot(dx, dz);
    if (this.suis && (this.tr = (this.tr || 0) - dt) < 0) { this.tr = .45; if (d > 3.4) { const s = sin(m.a), c = cos(m.a), g = this.cote ? -1 : 1, L = [[m.x + s * 1.5 + c * 1.2 * g, m.z + c * 1.5 - s * 1.2 * g], [m.x + s * 1.6 - c * 1.2 * g, m.z + c * 1.6 + s * 1.2 * g]].find(q => m.libre(q[0], q[1], m.hauteur(q[0], q[1]))) || [m.x, m.z], Q = m.chemin(p.x, p.z, L[0], L[1]); if (Q) this.route = { L: Q, i: 0, a: null, vite: d > 7 ? 2 : 1 }; if (d > 45 && !R.voit(p.x, p.y + 1, p.z)) { p.x = m.x + s * 7; p.z = m.z + c * 7; const b = m.abord(p.x, p.z); if (b) { p.x = b[0]; p.z = b[1]; } p.y = C.ground(p.x, p.z); this.route = null; } } }
    const q = this.route; p.cale = !q && this.geste === 'roue' && this.cale ? this.cale() : null; if (q) {
      let w = q.L[q.i], ex = w[0] - p.x, ez = w[1] - p.z, e = hypot(ex, ez); while (q.i < q.L.length - 1 && e < .35) { w = q.L[++q.i]; ex = w[0] - p.x; ez = w[1] - p.z; e = hypot(ex, ez); } const der = q.i === q.L.length - 1, R0 = q.R ||= restes(q.L), loin = e + R0[q.i]; if (loin < (q.m ?? 1e9) - .004) { q.m = loin; q.b = 0; } else q.b = (q.b || 0) + dt; /* on le pousse, ou quelqu'un tient la place : il est arrivé */ const bute = der && (e < .9 && q.b > .25 || q.b > 3); if (this.suis && d < 1.9 || bute || der && (e < .012 || e < .8 && d < .75)) { /* le joueur occupe la place : à côté, c'est aussi bien */ this.route = null; if (q.a != null) this.a1 = q.a; else this.a1 = p.a; this.prend(); q.ok?.(); } else {
        const marche = q.porte ? ({ BUCKET: 'seau', BROUETTE: 'brouette', CANDLE: 'procession', CROZIER: 'crosse' }[q.porte] || 'porte') : q.vite ? 'court' : 'va', v = q.porte && q.vite ? 1.9 : q.vite === 2 ? 3.9 : q.vite ? 2.9 : 1.62, a = atan2(ex, ez), t = ecart(p.a, a); p.a += t * min(1, dt * 7); const pas = min(e, marcheVers(p, e + R0[q.i], v * (abs(t) > 1.1 ? .35 : 1), marche, dt)); if (e > 0) { p.x += ex / e * pas; p.z += ez / e * pas; } if (d < .62 && !this.suis) this.ecarte(-dx / (d || 1), -dz / (d || 1), .62 - d); }
    } else { p.vm = 0; p.rate = this.allure ?? 1; const libre = POSTURE.test(this.geste); let a = this.a1 ?? p.a; if (libre && this.salue && d < 4.6 && (this.dit > 0 || d < 3.4 || R.face === this)) a = atan2(dx, dz); const tour = !this.assis && pivote(p, ecart(p.a, a), dt); p.clip = tour && DEBOUT.test(this.geste) ? 'pietine' : this.dit > 0 && this.geste === 'repos' ? 'parle' : this.geste; }
    if (this.suis) for (const id in R.P) { const A = R.P[id], ex = p.x - A.p.x, ez = p.z - A.p.z, e = hypot(ex, ez); if (A === this || !(A.p.fade > .4) || e > .72 || abs(A.p.y - p.y) > 1) continue; const k = min(.72 - e, dt * 1.8), u = e || 1; p.x += (e ? ex : 1) / u * k; p.z += ez / u * k; } // deux personnes ne tiennent pas dans la même robe
    const f = m.fixe; if (f && !this.pres) { const ex = p.x - f.p[0], ez = p.z - f.p[2], e = hypot(ex, ez), t = .84 - e; if (t > 0 && abs(p.y + 1.6 - f.p[1]) < 1.5) { this.ecarte((e ? ex : 1) / (e || 1), ez / (e || 1), min(t, dt * 2.6)); } } // on s'écarte de qui se penche sur son ouvrage
    const y = C.ground(p.x, p.z) + this.hy + (m.relief?.(p.x, p.z) || 0); p.y = this.sol != null ? this.sol : abs(y - p.y) > 2 ? y : damp(p.y, y, 10, dt);
    // regard : la tête, puis les yeux, puis un clignement
    let tl = 0, tt = 0, oe = 0; const v = this.vise; if ((v || this.vu && d < 9) && !/^(prie|gisant)$/.test(this.geste)) { const tx = v ? v[0] - p.x : dx, tz = v ? v[2] - p.z : dz, ty = (v ? v[1] : m.y + OEIL) - this.tete, l = ecart(p.a, atan2(tx, tz)); if (abs(l) < 1.9 || v) { tl = clamp(l, -1.05, 1.05); oe = clamp(l - tl, -.35, .35); tt = clamp(atan2(ty, hypot(tx, tz)), -.6, .6); if (!libre0(this.geste)) { tl *= .75; tt *= .5; } } } p.tl = damp(p.tl || 0, tl, 5, dt); p.tt = damp(p.tt || 0, tt, 5, dt); p.oeil = damp(p.oeil || 0, oe + (this.dit > 0 ? 0 : (this.ox || 0)), 14, dt); if ((this.to = (this.to || 0) - dt) < 0) { this.to = .8 + random() * 2.6; this.ox = random() < .6 ? 0 : (random() - .5) * .34; }
    this.cl -= dt; if (this.cl < 0) { this.cl = random() < .14 ? .22 : 2.2 + random() * 3.6; this.clt = .19; } this.clt = max(0, (this.clt || 0) - dt); const c = this.clt ? sin(PI * (1 - this.clt / .19)) : 0; p.cil = this.geste === 'prie' ? 1 : c;
    if (this.dit > 0) { this.dit -= dt; this.dt0 += dt; const u = this.dt0 * 6.2, k = abs(sin(u) * .62 + sin(u * 1.73 + 1) * .38); p.bouche = damp(p.bouche || 0, .08 + .62 * k * (sin(this.dt0 * 1.1 + 2) > -.72 ? 1 : .1), 22, dt); } else p.bouche = damp(p.bouche || 0, 0, 12, dt); p.mine = damp(p.mine || 0, this.humeur ?? .16, 3, dt);
  }
}
const libre0 = g => POSTURE.test(g);
/** Petites marques de vie pour la foule autour du joueur : battre des paupières, lever les yeux sur qui passe. */
export function vivant(p, dt, cx, cz, cy) { p.vb = (p.vb ?? random() * 4) - dt; if (p.vb < 0) { p.vb = 2 + random() * 4; p.vc = .19; p.vg = random(); } p.vc = max(0, (p.vc || 0) - dt); p.cil = p.vc ? sin(PI * (1 - p.vc / .19)) : 0; p.mine ??= .12; const dx = cx - p.x, dz = cz - p.z, d = hypot(dx, dz); let l = 0, t = 0; if (d < 5.5 && p.vg < .62) { const q = ecart(p.a, atan2(dx, dz)); if (abs(q) < 1.5) { l = clamp(q, -.95, .95); t = clamp(atan2(cy - p.y - 1.6 * p.s, d), -.4, .4); } } p.tl = damp(p.tl || 0, l, 3.4, dt); p.tt = damp(p.tt || 0, t, 3.4, dt); }
