// RÉGLAGES DU JEU : les outils du taillandier, puis les ouvriers du tableau (plus bas)
//
// Changez seulement les nombres. La virgule s'écrit avec un point : 2.4
// Un nombre hors des limites est ramené à la limite la plus proche.
//
// ═══ 1. LES OUTILS ═══
//
//   prix      ce que l'outil coûte, en deniers                              (de 1 à 9999)
//   mottes    pour une bêche : les mottes de terre ôtées d'un seul coup     (de 1 à 12)
//             pour un panier : les mottes de terre portées à chaque voyage  (de 1 à 200)
//   secondes  la durée d'un coup de bêche ; plus petit = plus rapide        (de 0.5 à 10)
//
// Une motte, c'est une bonne pelletée : 40 centimètres de large, un fer de bêche de profondeur.
// Pour doser les prix : la fosse entière fait 1008 mottes. Quatre mottes creusées rapportent 1 denier, et 1 autre une fois versées
// sur le tas : 504 deniers en tout, si l'on fait tout soi-même.
//
// Une bêche ne prend jamais plus de terre qu'il ne reste de place dans le panier.
// Les phrases de l'échoppe (« Deux mottes de terre d'un coup ») suivent ces nombres toutes seules.

export const REGLAGES_OUTILS = {
  // Les bêches
  beche:          {           mottes: 1,  secondes: 0.95 }, // celle du départ
  becheFerLarge:  { prix: 25, mottes: 2,  secondes: 0.85 }, // 1re amélioration
  becheFerTrempe: { prix: 70, mottes: 3,  secondes: 0.75 }, // 2e amélioration

  // Les paniers
  panier:          {           mottes: 16 }, // celui du départ
  grandeCorbeille: { prix: 30, mottes: 32 }, // 1re amélioration
  brouette:        { prix: 80, mottes: 64 }, // 2e amélioration
};

// ═══ 2. LES OUVRIERS ═══
//
// Le prix qu'il faut payer, une seule fois, pour engager quelqu'un jusqu'à la fin de l'ouvrage (de 1 à 9999 deniers).
// « Fait seul » : ce que l'ouvrage entier rapporte à qui fait tout de ses mains. C'est le bon repère pour doser :
// au départ, le premier ouvrier coûte un peu moins de la moitié de cette somme, le troisième un peu plus des deux tiers
// (sauf pour les murs de la chapelle, bien plus longs que le reste). Les murs se bâtissent pierre par pierre : le nombre de pierres est celui d'une église de trente mètres de haut.
// La même personne peut avoir un prix différent d'un ouvrage à l'autre.

/** Pour changer tous les prix d'un coup, en pour cent. 100 : comme écrit ci-dessous. 150 : moitié plus cher. 50 : moitié prix. */
export const PRIX_OUVRIERS = 100;

/** Le rythme des ouvriers, en pour cent (de 20 à 500). 100 : à peu près celui du joueur. 200 : deux fois plus vite. La fosse du chapitre 1 a son propre rythme. */
export const VITESSE_OUVRIERS = 100;

export const REGLAGES_OUVRIERS = {
  // ── Chapitre 1, Le cordeau ──
  // La fosse de la chapelle. Fait seul : 504 deniers.
  fosse: {
    gontier:    120, // bêche
    ermengarde: 150, // porte la terre
    odon:       190, // bêche
  },
  // Les fondations de la chapelle. Fait seul : 294 deniers.
  socle: {
    baudouin:   120, // gâche le mortier
    herve:      155, // jette les pierres
    ermengarde: 195, // porte les seaux
  },
  // Les murs de la chapelle, 709 pierres, une par une : le plus long ouvrage du chapitre. On y engage plus de monde. Fait seul : 2484 deniers.
  pointe: {
    thierry:    170, // taille
    guibert:    215, // tire la corde
    garin:      260, // pose
    gaucher:    300, // pose
    landry:     340, // pose
  },

  // ── Chapitre 2, Les fondations ──
  // Les fondations du chœur. Fait seul : 252 deniers.
  fondations: {
    baudouin:   115, // gâche le mortier
    herve:      145, // porte
    ysabeau:    175, // porte les seaux
  },

  // ── Chapitre 3, Les murs ──
  // Le bas des murs, 156 pierres, une par une. Fait seul : 468 deniers.
  murs: {
    thierry:    210, // taille
    mathilde:   270, // pose
    garin:      330, // pose
  },
  // Le haut des murs, 102 pierres. Fait seul : 365 deniers.
  hauts: {
    thierry:    160, // taille
    guibert:    210, // tire la corde
    garin:      260, // pose
  },

  // ── Chapitre 4, Le bois et la pierre ──
  // Les voûtes basses. Fait seul : 288 deniers.
  basses: {
    mathilde:   130, // porte
    aubry:      165, // monte les charges à la roue
    garin:      200, // pose
  },
  // Le haut du grand mur, 130 pierres. Fait seul : 463 deniers.
  tribunes: {
    thierry:    210, // taille
    pernelle:   270, // monte les charges à la roue
    garin:      320, // pose
  },

  // ── Chapitre 5, Le toit et la voûte ──
  // La charpente. Fait seul : 320 deniers.
  charpente: {
    foulques:   145, // équarrit
    pernelle:   185, // monte les charges à la roue
    anselme:    225, // cheville
  },
  // Le toit de plomb. Fait seul : 252 deniers.
  plomb: {
    herve:      115, // porte
    pernelle:   145, // monte les charges à la roue
    alix:       175, // couvre
  },
  // Les grandes voûtes. Fait seul : 320 deniers.
  ogives: {
    baudouin:   145, // gâche le mortier
    aubry:      185, // monte les charges à la roue
    garin:      225, // pose
  },

  // ── Chapitre 6, La lumière ──
  // Le verre à l’atelier. Fait seul : 336 deniers.
  verre: {
    clemence:   150, // coupe le verre
    robin:      195, // met en plomb
    ysabeau:    235, // porte
  },
  // Les vitraux à poser. Fait seul : 288 deniers.
  vitraux: {
    mathilde:   130, // porte
    guibert:    165, // tire la corde
    clemence:   200, // scelle
  },
  // Le dallage. Fait seul : 252 deniers.
  dallage: {
    baudouin:   115, // gâche le mortier
    herve:      145, // porte
  },

  // ── Chapitre 7, Le transept et la nef ──
  // Le haut du transept, 97 pierres. Fait seul : 707 deniers.
  transept: {
    colas:      320, // taille
    pernelle:   410, // monte les charges à la roue
    martin:     490, // pose
  },
  // La grande arcade de la nef, 127 pierres. Fait seul : 917 deniers.
  nef: {
    bastien:    410, // taille
    agnes:      530, // monte les charges à la roue
    martin:     640, // pose
  },
  // Les fondations de la façade. Fait seul : 336 deniers.
  facade: {
    bastien:    150, // gâche le mortier
    odette:     195, // porte
    agnes:      235, // porte les seaux
  },

  // ── Chapitre 8, La façade ──
  // Le portail du midi, 199 pierres sculptées. Fait seul : 1926 deniers.
  portails: {
    colas:      870, // sculpte
    agnes:      1120, // monte les charges à la roue
    martin:     1350, // pose
  },
  // Les fenêtres de la tour, 95 pierres. Fait seul : 855 deniers.
  couchant: {
    lucie:      380, // taille
    renart:     500, // monte les charges à la roue
    martin:     600, // pose
  },
  // La grande rose, 146 pierres sculptées. Fait seul : 1443 deniers.
  rose: {
    lucie:      650, // sculpte
    renart:     840, // monte les charges à la roue
    martin:     1010, // pose
  },
  // Le haut du clocher, 71 pierres. Fait seul : 784 deniers.
  tours: {
    odette:     350, // taille
    agnes:      450, // monte les charges à la roue
    martin:     550, // pose
  },
  // La charpente des cloches. Fait seul : 720 deniers.
  beffroi: {
    tiphaine:   325, // équarrit
    renart:     420, // monte les charges à la roue
    gilles:     505, // cheville
  },
};
