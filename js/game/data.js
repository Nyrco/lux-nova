// Données de jeu : métiers, matériaux, ateliers, savoirs, ouvrages. Aucune dépendance au rendu.
// Monnaie : livre parisis (240 deniers). Volumes en mètres cubes, masses en tonnes, surfaces en mètres carrés.

export const TRADES = {
  manoeuvres: { nom: 'Manœuvres', un: 'manœuvre', gage: 3.4, hiver: .55, d: 'Ils creusent, gâchent le mortier, portent la pierre et marchent dans la roue.' },
  macons: { nom: 'Maçons', un: 'maçon', gage: 6.6, hiver: .25, d: 'Ils posent à la truelle, au niveau et au fil à plomb. Le gel les arrête.' },
  tailleurs: { nom: 'Tailleurs de pierre', un: 'tailleur', gage: 7, hiver: .9, d: 'Ils équarrissent les blocs à la loge, été comme hiver, et signent ceux qu’on leur paie à la pièce.' },
  charpentiers: { nom: 'Charpentiers', un: 'charpentier', gage: 7, hiver: .8, d: 'Échafaudages, cintres, engins de levage, puis la forêt des combles.' },
  forgerons: { nom: 'Forgerons', un: 'forgeron', gage: 7.6, hiver: .9, d: 'Ils réaffûtent les ciseaux chaque jour et forgent agrafes, tirants et barlotières.' },
  couvreurs: { nom: 'Couvreurs', un: 'couvreur', gage: 7.4, hiver: .5, d: 'Ils coulent le plomb en tables et le déroulent sur les toits.' },
  verriers: { nom: 'Verriers', un: 'verrier', gage: 8.6, hiver: .9, d: 'Ils coupent le verre au fer rouge, le peignent à la grisaille et le sertissent de plomb.' },
  imagiers: { nom: 'Imagiers', un: 'imagier', gage: 9.5, hiver: .9, d: 'Ils tirent de la pierre les prophètes, les feuillages et les bêtes.' },
};
export const T = Object.keys(TRADES);

export const MATS = {
  pierre: { nom: 'Pierre brute', u: 'm³', prix: .30, charge: 1, max: 620, d: 'Calcaire tendre tiré de la carrière, à une lieue. Le charroi coûte plus cher que la pierre.' },
  taille: { nom: 'Pierre taillée', u: 'm³', prix: 0, charge: 0, max: 420, d: 'Blocs dressés à la loge, prêts à poser.' },
  chaux: { nom: 'Chaux', u: 't', prix: .85, charge: .8, max: 90, d: 'Calcaire cuit trois jours, éteint à l’eau, mêlé au sable de rivière.' },
  bois: { nom: 'Chêne', u: 'm³', prix: .95, charge: .5, max: 240, d: 'Abattu vert en hiver, équarri à la doloire, posé dans l’année.' },
  fer: { nom: 'Fer', u: 't', prix: 11, charge: .7, max: 9, d: 'Barres venues des forges de la forêt. Outils, agrafes, armatures.' },
  plomb: { nom: 'Plomb', u: 't', prix: 7, charge: .7, max: 60, d: 'Il arrive par la rivière, en saumons, souvent d’Angleterre.' },
  verre: { nom: 'Verre', u: 'm²', prix: .30, charge: .03, max: 260, d: 'Sable et cendre de hêtre ; le cobalt du bleu vient de très loin.' },
};
export const K = Object.keys(MATS);

export const SHOPS = {
  loge: { nom: 'Loge des tailleurs', cout: 0, bois: 0, an: .3, d: 'Un toit pour tailler à l’abri. Le premier bâtiment de tout chantier.', eff: 'Douze établis' },
  puits: { nom: 'Puits', cout: 12, bois: 2, an: .15, d: 'Le mortier boit beaucoup d’eau.', eff: 'Manœuvres : +8 %' },
  traits: { nom: 'Aire aux traits', cout: 26, bois: 6, an: .3, d: 'Un sol de plâtre où le maître trace arcs et profils grandeur nature.', eff: 'Nécessaire aux voûtes et aux arcs-boutants' },
  charpente: { nom: 'Charpenterie', cout: 34, bois: 12, an: .4, d: 'Tréteaux, fosse de scieurs de long, épure des fermes.', eff: 'Nécessaire aux cintres et aux combles' },
  forge: { nom: 'Forge', cout: 38, bois: 7, an: .35, d: 'Un ciseau ne tient pas la journée : il faut le rebattre au feu.', eff: 'Taille et pose : +18 % ; ouvre les agrafes' },
  chaux: { nom: 'Four à chaux', cout: 44, bois: 9, an: .4, d: 'On y cuit sur place les éclats de la loge.', eff: 'Chaux deux fois moins chère' },
  hotel: { nom: 'Hôtel de l’œuvre', cout: 72, bois: 18, an: .55, d: 'Réfectoire, dortoir, coffre des comptes.', eff: 'Loge quatre-vingt-dix ouvriers de plus' },
  etable: { nom: 'Étables', cout: 40, bois: 14, an: .4, d: 'Bœufs de trait, foin, charrons.', eff: 'Six attelages de plus' },
  verrerie: { nom: 'Atelier des verriers', cout: 58, bois: 9, an: .45, d: 'Un four, des tables blanchies à la craie où l’on dessine la verrière.', eff: 'Nécessaire aux vitraux', apres: 'charpente' },
};

export const TECHS = {
  brouette: { nom: 'La brouette', cout: 30, an: .8, ou: 'les chantiers du Nord', eff: 'Manœuvres : +30 %', d: 'Une roue à la place d’un porteur. Elle se répand en France au tournant du XIIIe siècle.' },
  arcs: { nom: 'L’arc-boutant', cout: 46, an: 1, ou: 'Paris, chevet de Saint-Germain-des-Prés', eff: 'Autorise les arcs-boutants, sans lesquels la grande voûte pousse les murs', d: 'Un arc de pierre jeté dans le vide pour porter la poussée jusqu’à terre.', apres: 'traits' },
  gabarits: { nom: 'Gabarits de bois', cout: 34, an: .7, ou: 'Reims et Laon', eff: 'Tailleurs : +22 %', d: 'Un patron par profil : tous les tailleurs coupent la même moulure, même l’hiver.', apres: 'traits' },
  agrafes: { nom: 'Agrafes de fer', cout: 40, an: .7, ou: 'Paris, Notre-Dame', eff: 'Solidité des murs ; consomme du fer', d: 'Des milliers de crampons scellés au plomb relient les pierres des assises.', apres: 'forge' },
  roue: { nom: 'La grande roue', cout: 95, an: 1.1, ou: 'la Lombardie, puis Canterbury', eff: 'Levage doublé au-dessus de douze mètres', d: 'Deux hommes marchant dans une cage lèvent une demi-tonne. Première mention d’archives en France vers 1225.', apres: 'charpente' },
  voutains: { nom: 'Voûtains légers', cout: 60, an: 1, ou: 'Saint-Denis et Noyon', eff: 'Voûtes plus rapides et moins poussantes', d: 'Des moellons tendres, minces, posés entre des nervures dures.', apres: 'arcs' },
  chauffe: { nom: 'Loge close et chauffée', cout: 36, an: .4, ou: 'le chantier même', eff: 'Tailleurs : pleine cadence en hiver', d: 'Des claies, du torchis, un brasero : la taille d’hiver remplit le parc à pierres.' },
  scie: { nom: 'Scie à eau', cout: 70, an: 1, ou: 'les moulins de la rivière', eff: 'Charpentiers : +25 % ; chêne moins cher', d: 'Un arbre à cames, une lame, le courant. Villard de Honnecourt en dessinera une vers 1230.', apres: 'charpente' },
};

const Z = { ch: 'du chœur', tr: 'du transept', n1: 'de la nef', n2: 'de la nef, à l’ouest', fa: 'de la façade' };
export const ZONES = { ch: 'Chœur', tr: 'Transept', n1: 'Nef, première moitié', n2: 'Nef, seconde moitié', fa: 'Façade' };
/** Natures d'ouvrage. r : m³ posés par maçon et par saison pleine ; front : équipe la plus nombreuse utile. */
export const KINDS = {
  fond: { nom: 'Fondations', r: 84, front: 26, pierre: .92, taille: .14, chaux: .10, bois: .02, serve: .75, cure: .1, d: 'Tranchées jusqu’au bon sol, libages noyés dans la chaux.' },
  murs: { nom: 'Piles et murs', r: 21, front: 34, pierre: .46, taille: .56, chaux: .105, bois: .045, serve: .8, cure: .3, d: 'Deux parements de pierre taillée, du blocage au milieu, une assise après l’autre.' },
  vbas: { nom: 'Voûtes basses', r: 11, front: 20, pierre: .05, taille: .95, chaux: .15, bois: .5, serve: .8, cure: .35, cintre: 1, d: 'Les voûtes des bas-côtés, montées sur cintres, premières à contrebuter les piles.' },
  trib: { nom: 'Tribunes', r: 21, front: 30, pierre: .36, taille: .66, chaux: .105, bois: .07, serve: 1.0, cure: .3, d: 'Un étage voûté au-dessus des bas-côtés, qui épaule le vaisseau.' },
  haut: { nom: 'Triforium et fenêtres hautes', r: 17, front: 28, pierre: .26, taille: .76, chaux: .11, bois: .08, serve: 1.25, cure: .35, d: 'Le mur s’amincit, la baie s’ouvre : c’est là que la lumière entre.' },
  char: { nom: 'Combles et couverture', w: 8.5, front: 24, chene: 1.18, plomb: .36, serve: .35, cure: 0, d: 'La forêt de chêne puis les tables de plomb. On couvre avant de voûter : le chantier est au sec.' },
  arcs: { nom: 'Arcs-boutants', r: 12, front: 20, pierre: .06, taille: .97, chaux: .12, bois: .3, serve: 1.25, cure: .4, cintre: 1, tech: 'arcs', shop: 'traits', d: 'Culées et arcs reçoivent la poussée avant que la grande voûte ne la donne.' },
  vout: { nom: 'Grandes voûtes', r: 9.5, front: 20, pierre: .03, taille: 1.0, chaux: .18, bois: .9, serve: 1.45, cure: .7, cintre: 1, shop: 'traits', d: 'Six voûtains sur des ogives, fermés par une clef. Puis il faut attendre avant de décintrer.' },
  ver: { nom: 'Vitraux', g: 30, front: 14, verre: 1.06, plomb: .008, fer: .010, serve: .1, cure: 0, shop: 'verrerie', d: 'Chaque panneau est peint, cuit, serti, puis scellé dans les barlotières.' },
  sol: { nom: 'Pavement', r: 26, front: 12, min: 28, taille: 1.0, chaux: .1, serve: .5, cure: 0, d: 'Dalles de pierre dure. Au chœur, l’autel et les stalles.' },
  fleche: { nom: 'Flèche', w: 6, front: 14, chene: 1.2, plomb: .5, serve: .5, cure: 0, shop: 'charpente', d: 'Une aiguille de charpente et de plomb posée sur la croisée.' },
  port: { nom: 'Portails et tours basses', r: 21, front: 40, pierre: .5, taille: .54, chaux: .105, bois: .05, serve: 1.0, cure: .3, img: 1, d: 'Trois portails sculptés entre quatre contreforts. La Bible de ceux qui ne lisent pas.' },
  rose: { nom: 'Rose et galerie', r: 14, front: 24, pierre: .2, taille: .82, chaux: .11, bois: .12, serve: 1.4, cure: .4, cintre: 1, shop: 'traits', d: 'Une roue de pierre tenue par sa propre poussée.' },
  tour: { nom: 'Tour', r: 15, front: 20, pierre: .2, taille: .82, chaux: .11, bois: .09, serve: 1.6, cure: .3, d: 'Quatre faces ajourées qui laissent passer la voix des cloches.' },
  cloches: { nom: 'Beffroi et cloches', w: 9, front: 12, chene: 1.2, fer: .03, serve: .8, cure: 0, or: 190, shop: 'charpente', d: 'Le beffroi de bois encaisse le branle ; le bronze est fondu au pied des tours.' },
  flec: { nom: 'Flèche de pierre', r: 9, front: 14, pierre: 0, taille: 1.02, chaux: .11, bois: .3, serve: 1.8, cure: 0, shop: 'traits', d: 'Huit pans de pierre, minces comme une main au sommet.' },
};
/** Dépendances : [ouvrage, avancement qui permet d'ouvrir, part autorisée tant qu'il n'est pas achevé]. */
const chain = z => ({
  [z + '-murs']: [[z + '-fond', .5, .34]], [z + '-vbas']: [[z + '-murs', .86, .25]], [z + '-trib']: [[z + '-vbas', .8, .2]], [z + '-haut']: [[z + '-trib', .82, .2]], [z + '-char']: [[z + '-haut', 1]], [z + '-arcs']: [[z + '-haut', .85, .25]],
  [z + '-vout']: [[z + '-char', 1], [z + '-arcs', 1]], [z + '-ver']: [[z + '-char', 1], [z + '-vout', 0, .55]], [z + '-sol']: [[z + '-vout', 1, 0, 'strike']],
});
export const NEEDS = {
  'ch-fond': [], ...chain('ch'),
  'tr-fond': [['ch-murs', .7, .8]], 'tr-murs': [['tr-fond', .6, .3], ['ch-murs', 1]], 'tr-haut': [['tr-murs', 1], ['ch-vbas', 1]], 'tr-char': [['tr-haut', 1]], 'tr-vout': [['tr-char', 1], ['ch-arcs', 1]], 'tr-ver': [['tr-char', 1], ['tr-vout', 0, .55]], 'tr-sol': [['tr-vout', 1, 0, 'strike']], fleche: [['tr-char', 1]],
  'n1-fond': [['tr-fond', 1], ['ch-haut', .5, .6]], ...chain('n1'), 'n2-fond': [['n1-fond', 1]], ...chain('n2'),
  'fa-fond': [['n2-fond', .5, .5]], 'fa-port': [['fa-fond', .7, .3]], 'fa-rose': [['fa-port', 1]], 'fa-tourN': [['fa-rose', .85, .2]], 'fa-tourS': [['fa-rose', .85, .2]], cloches: [['fa-tourN', 1], ['fa-tourS', 1]], 'fa-ver': [['fa-rose', 1]], 'fa-sol': [['fa-rose', 1]], 'fa-flecN': [['cloches', 1]], 'fa-flecS': [['cloches', 1]],
};
NEEDS['n1-murs'].push(['tr-murs', .45, .5]); NEEDS['n1-haut'].push(['tr-haut', .6, .5]); NEEDS['n2-murs'].push(['n1-murs', .6, .5]); NEEDS['n2-haut'].push(['n1-haut', .6, .5]);
export const ORDER = Object.keys(NEEDS);
export const kindOf = id => id === 'fleche' ? 'fleche' : id === 'cloches' ? 'cloches' : /tour/.test(id) ? 'tour' : /flec/.test(id) ? 'flec' : id.slice(3);
export const zoneOf = id => id === 'fleche' ? 'tr' : id === 'cloches' ? 'fa' : id.slice(0, 2);
export function titleOf(id) { const k = kindOf(id), z = zoneOf(id); if (k === 'tour') return id.endsWith('N') ? 'Tour nord' : 'Tour sud'; if (k === 'flec') return id.endsWith('N') ? 'Flèche nord' : 'Flèche sud'; if (k === 'fleche') return 'Flèche de la croisée'; if (k === 'cloches' || k === 'port' || k === 'rose') return KINDS[k].nom; return KINDS[k].nom + ' ' + Z[z]; }

export const TRAITS = {
  geometre: { nom: 'Géomètre', eff: 'Voûtes et arcs : +20 %, plus sûrs', d: 'Trace au compas ce que d’autres devinent.' },
  econome: { nom: 'Économe', eff: 'Matériaux et charroi : −14 %', d: 'Compte les blocs, les clous et les chandelles.' },
  meneur: { nom: 'Meneur d’hommes', eff: 'Tous les métiers : +9 %', d: 'Sait le nom de chaque manœuvre.' },
  audacieux: { nom: 'Audacieux', eff: 'Maçons : +20 %, solidité en retrait', d: 'Monte plus haut, plus mince, plus vite.' },
  imagier: { nom: 'Imagier', eff: 'Sculpture et vitraux : +25 %, renommée', d: 'A gravé la pierre avant de l’ordonner.' },
  prudent: { nom: 'Prudent', eff: 'Solidité +, accidents rares', d: 'Fait refaire un mur pour un doigt de faux aplomb.' },
};
export const NOMS = ['Guillaume', 'Renaud', 'Aubert', 'Gautier', 'Hugues', 'Thibaut', 'Anseau', 'Robert', 'Étienne', 'Bernard', 'Garnier', 'Raoul', 'Pierre', 'Jean', 'Mathieu', 'Simon', 'Eudes', 'Geoffroy', 'Lambert', 'Drogon'];
export const LIEUX = ['de Sens', 'de Noyon', 'de Laon', 'de Soissons', 'le Normand', 'de Senlis', 'de Montreuil', 'le Champenois', 'de Corbie', 'l’Anglais', 'de Braine', 'de Meaux', 'de Longpont', 'de Mantes'];
export const EVEQUES = ['Gautier', 'Étienne', 'Hugues', 'Renaud', 'Barthélemy', 'Henri', 'Guérin', 'Milon', 'Anselme'];
export const VILLES = ['Aubeval', 'Montclair-sur-Oise', 'Valombre', 'Hautefontaine', 'Rochebrune', 'Clairmarais'];
export const PACES = [{ nom: 'Prudente', v: .82, q: .07, acc: .5 }, { nom: 'Soutenue', v: 1, q: 0, acc: 1 }, { nom: 'Forcée', v: 1.24, q: -.13, acc: 2.4 }];
export const MODES = {
  compagnon: { nom: 'Compagnon', d: 'L’intendant commande les matériaux pour vous. Le trésor pardonne.', rente: 1.3, auto: true, danger: .55 },
  maitre: { nom: 'Maître d’œuvre', d: 'Les comptes, les commandes et les risques sont à vous.', rente: 1, auto: false, danger: 1 },
  contemplation: { nom: 'Contemplation', d: 'Le chantier se conduit seul. Regardez, promenez-vous, écoutez.', rente: 9, auto: true, danger: 0, seul: true },
};
export const SAISONS = ['Hiver', 'Printemps', 'Été', 'Automne'];
export const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
