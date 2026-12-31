# Lux Nova : le jeu à pied (conception, décembre 2026)

Le joueur est le maître d'œuvre. Il marche sur le chantier à hauteur d'homme, parle aux gens, répond à leurs besoins,
décide avec ce qu'on lui a appris. Le bâtiment monte pierre à pierre devant lui. L'ancienne version (gestion vue du ciel)
est gardée dans `.cache/ancien/`.

## Règles
1. Vue à la première personne par défaut, jamais de vue du ciel. Œil à 1,64 m. Le joueur voit ses mains, ses outils, son ombre.
2. Un écran presque vide : une tablette de cire avec UNE phrase, une manicule (main à l'encre) qui montre où aller, un bouton quand on est à portée.
3. Une réplique = une ou deux phrases courtes. Jamais plus de trois répliques de suite sans que le joueur agisse.
4. On commence à trois personnes, dans un pré. Un métier nouveau par chapitre, pas plus.
5. L'étape suivante est proposée par le parlier, une fois qu'on a pratiqué. « Pas encore » est permis.
6. Tout choix est préparé par une chose vue ou entendue plus tôt, notée au carnet (« Ce qu'on m'a dit »). On ne dit jamais « bon » ou « mauvais » : on voit la suite (fissure, retard, belle lumière). Une erreur coûte du temps et une scène de réparation, jamais la partie.
7. Pas de jauges. Les effets passent par les gens, le bâtiment, la chronique finale. Deux exceptions, pour le travail : la bourse, et les crans sous la tablette.
8. L'argent ne tombe jamais tout seul. Chaque geste du joueur qui sert la cathédrale est payé, et rien d'autre.

## Commandes
- Téléphone : toucher le sol = y aller ; toucher quelqu'un ou une chose = y aller et agir ; pouce gauche glissé = marcher ; glisser ailleurs = regarder ; un bouton d'action à portée.
- Ordinateur : ZQSD/WASD/flèches, souris pour regarder, E ou Espace ou clic pour agir, C pour le carnet.

## Boucle d'un chapitre
Arrivée (30 s) → besoins des gens, deux ou trois visibles à la fois, dans l'ordre qu'on veut → à chaque besoin réglé l'ouvrage monte sous les yeux →
une décision → le parlier propose la suite → ellipse (page de chronique) → chapitre suivant.

## Personnages
Oudart, vieux parlier (meurt au chapitre 8). Colin, neuf ans au début, apprenti, grandit et finit maître. Thibaud, chanoine. Perrin, puisatier.
Aélis, mortelière. Renaud, tailleur de pierre. Guérin, forgeron. Mahaut, charpentière (veuve qui tient l'atelier). Héloïse, verrière. Gautier, évêque. Lambert, sculpteur.

## Chapitres
1 Le cordeau (1163, aube ; pré, vieille église) · 2 Les fondations · 3 Les murs · 4 Les arcs · 5 Le toit et la voûte · 6 La lumière (vitraux, première messe)
7 Le transept et la nef : au soir du 2 avril 1196 le maître, dont la vue baisse, donne son carnet à Colin. Dès lors le joueur EST Colin (`s.qui='colin'`), Jehanne est son apprentie · 8 La façade · 9 Les cloches · 10 La dédicace (visite, chronique).

### Chapitre 8, La façade (1199-1215)
1 « La première » (avril 1199, début d'après-midi, le soleil sur la façade) : Jehanne réveille Colin, sa pierre au seau est la première du mur ; arrivée de Lambert ; trois personnes disent ce qu'elles veulent voir au-dessus de la porte ; choix `porte` (0 Jugement, 1 Vierge, 2 mois), éclairé par la vieille pierre gardée au chapitre 7.
2 « Les têtes » (1203) : Lambert n'a plus d'idées de nez ; on cherche un prophète (`tete`) et une reine (`reine`) parmi les gens ; on sculpte soi-même un visage ; règle « on ôte, on ne remet pas » ; choix du dernier coup au nez (`nez`).
3 « Le trou » (1207) : le cercle de tonneau entier tient, entamé il s'ouvre ; trois cercles tracés au sol en vraie grandeur, `rose` 0 petit, 1 bon, 2 trop grand (mord l'arc : réparation) ; la roue de pierre montée à blanc par terre.
4 « Le banc » (décembre 1209) : Oudart et le vieux maître hissés sur leur banc devant la façade, la ville sous la neige.
4 bis « Le dégel » (hiver 1208) : la rose posée trop tôt sur mortier gelé s'effondre (`casse`), ou l'on attend ; le décintrement.
5 « Quarante » (mars 1210) : Oudart est mort assis, au soleil ; on compte les assises, on grave sa marque « vers quarante » (`marque` 0 pige, 1 banc).
6 « Rouge » (juin 1215) : portail peint, on peint les yeux ; la lumière de la rose avance sur le sol, on assoit le vieux maître là où elle va passer.
Notes : avant (on sculpte à terre), nez, cercle.

### Chapitre 9, Les cloches (1219, 1221 si la rose est tombée ; un an de plus si la cloche est refondue)
Josse, fondeur sourd, et sa fille Aude passent d'une ville à l'autre avec deux clochettes d'essai.
1 « Le fondeur » (avril) : frapper les deux clochettes, demander aux gens ce qu'ils entendent encore ; choix `voix` (0 grave, 1 claire).
2 « La terre » : la planche tourne, la fausse cloche en terre puis en suif ; le nom (`nom` 0 Oudarde, 1 Ameline, 2 Marie), une lettre à l'envers (`lettre`).
3 « Le bronze » : trois barres d'essai (note `bronze`), les dons de la ville (`faits` 9pot, 9diner, 9grelot), compter l'étain sur la table (`etain` 1-5, `bronze` 0 trop de cuivre, 1 juste, 2 trop d'étain) ; histoire du « clac » (note `froid`).
4 « La coulée » (nuit) : danse sur la fosse, flamme verte, percée, coulée (`fossette` si l'on déborde).
5 « Trois jours » : l'évêque est pressé ; `froid` 0 on attend, 1 on creuse tout de suite (fêlée) ; ôter la croûte, premier coup.
6 « La refonte » (seulement si la cloche est ratée) : on la casse, on recompte, un an passe (`faits['9refonte']`).
7 « La montée » (septembre) : combien d'hommes dans les roues (note `roue` du chapitre 4), retenir la cloche à la corde (note `branle`).
8 « Le branle » : la cage de chêne à un doigt du mur (`coins` 0 on laisse le vide, 1 on cale : le mortier tombe), sonner en cadence, départ du vieux maître vers le soir.

### Chapitre 10, La dédicace (juin 1230, un à trois ans plus tard selon les accidents ; puis six ans après)
Le joueur est Colin, 76 ans, puis Jehanne. Une seule question revient : « C'est qui… ? ».
1 « La douzième croix » (après-midi, le 20 juin) : Oudin réveille Colin comme Colin réveillait le maître ; trois murs nus, trois avis ; `croix` 0 près de la porte (ça souffle), 1 sur la première pierre, 2 dans le coin froid ; tracer la croix au clou, à la corde, au rouge.
2 « Pour qui ? » (nuit) : cinq chandelles, cinq réponses (`dit`, une par personne), le feu repris à celle d'Oudart, la dalle du maître sous son drap, onze flammes vues de la croisée. La douzième attend.
3 « On frappe » (matin) : verser la cendre, trois coups, `entrez` 0 on demande qui c'est, 1 on crie « Entrez », tourner le fléau, l'évêque écrit l'alphabet.
4 « Cinq lettres » (soir) : chercher dans la cendre les lettres de COLIN, les écrire du doigt sous la rose, donner le carnet, s'asseoir à la place du maître, fermer les yeux.
5 « C'est qui, Colin ? » (six ans après) : le joueur est Jehanne ; la petite récite, chandelle après chandelle, ce que le joueur a répondu la nuit de la scène 2 ; il allume la douzième ; elle lit le nom gravé, et c'est presque le sien. Dernière image : le pré du premier matin.
Fin : une page faite des choix, une page aujourd'hui, les crédits. Promenade du soir : chaque chandelle redit une phrase de la personne.

## Le travail payé (entre les scènes)
Vingt travaux couvrent tout l'édifice, de la fouille du chœur au beffroi. Un travail = 5 à 14 lots de 3 unités (`lot`) ; une unité = 2 ou 3 étapes à la chaîne (tailler, lever, poser). Un appui = un petit coup, en moins d'une seconde et d'un seul mouvement ; bouton tenu, le coup se refait tout seul ; pousser la manette arrête. Le regard reste au joueur, et vider une brouette ou un seau est presque instantané. On transporte à la brouette ou au plateau, par trois. `js/recit/travail.js` fait marcher la chaîne, `travaux.js` et `travaux2.js` disent ce qu'on fait, `chaine.js` et `metiers*.js` portent les gestes, `mouvement.js` de quoi les écrire d'un seul mouvement, `charges.js` les états des pierres et des charges, `js/world/eclats.js` ce qui saute sous l'outil.
Le joueur peut tout faire seul : c'est long. Pour engager, il va au tableau : une affiche par personne, son métier dessiné, son prix. Il touche « Engager », paie, l'affiche est arrachée et la personne arrive à pied. L'aide engagé tient son étape jusqu'à la fin du travail ; ce qu'il fait n'est pas payé au joueur. Personne ne vient se proposer tout seul.
Paie : 2 à 12 deniers par geste, plus haut d'un chapitre à l'autre (`gages`). Prix des gens : écrits un par un dans `js/reglages-outils.js` (au départ, 45, 58 puis 70 centièmes de ce que rapporte le travail entier fait seul), avec un réglage général en pour cent, et leur rythme (`VITESSE_OUVRIERS`). À trois, un ouvrage prend moitié moins de temps. Engager est un vrai choix : on ne peut pas payer tout le monde. Les gestes de l'histoire paient 2 deniers, sauf les scènes `gratuit` (la mort d'Oudart, la messe, la sonnerie, la dédicace).
Un travail commence avant la scène qui le montre (`travail:` sur la scène ou sur le chapitre), et il se garde à chaque unité.

## La chapelle de la pointe (chapitre un)
Premier bâtiment, entier et petit : la chapelle d'axe, tout au bout du chœur. Le joueur la creuse, la fonde, la monte, ouvre sa porte et y allume la première chandelle. Une cloison de planches ferme l'arc ; elle tombe quand le chœur arrive (chapitre trois) et la chapelle devient la pointe de la cathédrale. Ouvrages `cx-fond`, `cx-murs`, `cx-sol`. Le chapitre deux ne commence qu'après ; la grande fosse du chœur, elle, est creusée par trente hommes payés par le chapitre.
Anciennes parties : `migre` (etat.js) donne la chapelle toute bâtie à qui a passé le chapitre un.

### Ses murs, pierre par pierre (`js/recit/pierres.js`, `js/recit/murs.js`)
Règle : une pierre posée est une pierre du mur, à sa place exacte ; rien ne se bâtit tout seul, ni la pierre, ni le bois ; et rien ne marche à la place du joueur. 709 pierres, 2 484 deniers pour qui fait tout seul (environ deux heures ; trois quarts d'heure à une heure en engageant du monde).
Le trajet d'une pierre (`js/recit/trajet.js`) : elle est brute et de travers sur le tréteau ; trois coups de ciseau la mettent droite ; elle va par terre, à côté ; le joueur la prend à deux mains, marche jusqu'à sa place, marquée en clair dans le mur, et la pose (la pierre à ses pieds, la truelle, la pierre, le maillet : une seconde et quart). Il reste où il est. Là-haut, la pierre monte d'abord à la corde ; on grimpe à l'échelle, et l'on fait le tour du mur sur les planches (`Planches`), puis sur la tête des murs et la voûte. C'est toujours la vraie pierre qu'on voit, du tréteau au mur : même forme, même teinte. Les plus grosses sont portées un peu réduites et reprennent leur taille en entrant dans le mur.
Le modèle garde, pour chaque sommet, la pierre à laquelle il appartient (`Mason.suivi`, `sid`, `loc`). `ranger` en tire l'ordre de pose : chaque lit fait le tour, chaque pierre porte sur le sol, sur une pierre déjà posée ou sur un cintre. Moulures, blocage et départs de voûte pris dans le mur viennent avec leur bloc. `Carriere` tient le compte et choisit d'où l'on regarde (`oeil` : ni mur ni cintre devant).
Montages, chacun quand le mur l'attend, geste par geste, toujours de la main du joueur, même avec trois personnes engagées :
- rang 103, le mur passe la portée des bras : damer le sol, dresser le premier échafaudage, construire la poulie (roue entre les joues, axe chassé au maillet, mât dressé à la corde, bras, cheville, corde dans la gorge, nœuds au plateau) ;
- rangs 216, 312, 430, 533 : un étage d'échafaudage de plus, la potence suit ;
- rangs 336 et 372 à 390 : le cintre du grand arc, puis celui de chaque baie ; rang 605 : le cintre de la voûte ;
- à la fin : chasser les coins et ôter tous les cintres.
- voûte : le bord d'un voûtain s'attache au flanc de la nervure tant qu'elle monte droit, puis passe sur son dos ; tout en bas, où il n'est qu'une lame, il fait corps avec elle (le tas-de-charge). Le dos brut d'un voûtain s'arrête au milieu de la nervure : il ne traverse jamais la face du voisin ;
- matière : chaque face d'une pierre, même un joint ou un bout de moulure, a ses vraies coordonnées de texture (`grain`, dans `pleines.js`) ;
Avant la poulie, la pierre taillée va droit du tas au mur : il n'y a rien à lever. État gardé : `t.v = 2`, `t.m` (montage), `t.mi` (geste du montage). Une partie d'avant ce système reprend à la première pierre. Essais : `tests/murs.test.mjs`.

### Les murs des chapitres trois à neuf (`js/recit/pans.js`, `js/recit/pan.js`)
Même règle que la chapelle, même trajet, même moteur (`Pan` prolonge `Murs`). La cathédrale est trop grande pour une seule paire de bras : le joueur bâtit un pan entier de chaque ouvrage, toutes ses pierres, et le reste du mur ne bouge pas pendant qu'il travaille. Rien n'apparaît à côté.
Les pans : murs 156 pierres, hauts 102, tribunes 130, transept 97, nef 127, portails 199, couchant 95, rose 146, tours 71. Chacun a son arc : cintre d'abord, étages d'échafaudage quand le pan passe la portée des bras, puis on chasse les coins et l'on ôte le bois, après la dernière pierre et de jour.
`PANS` dit où est le pan, par rapport à son arc et jamais en hauteur absolue : il suit donc la hauteur et la largeur d'église choisies par le joueur. `ensemble` : pierres qui vont d'un bloc ; `acces` : une échelle de plus pour atteindre un plancher déjà haut ; `gauche` : le tas du côté libre.
En bas, tout près du sol, la corde se tire à la main ; plus haut, c'est la grande roue (`gestes({ roue: 1 })`). Aux portails et à la rose, tailler devient sculpter.
Une partie commencée avant ce système reprend au début du pan, avec les gens déjà engagés. Essais : `tests/pans.test.mjs` (compte, appui de chaque pierre, portée des bras, taille dans les bras, autres tailles d'église).

## La fouille (toute la fosse, motte par motte)
`js/world/terre.js` : 252 mottes irrégulières par lit (`js/world/mottes.js`, écrit par `tools/mottes.mjs`), quatre lits de 27 cm, 1008 mottes en tout, une rampe, un tas. Une motte fait environ 40 cm de large ; ses bords sont mous et mangés, jamais droits, et l'on ne creuse pas un endroit de plus d'un lit sous ses voisins : la fosse descend par marches. Le gravier paraît au fond. Un trait de chaux montre ce que le prochain coup prendra. État gardé : `s.fosse` {l : profondeur de chaque motte, v : mottes versées, b : mottes dans le panier}. L'ordre des mottes compte pour les parties gardées : ne pas refaire `mottes.js` sans convertir. `enMottes` (etat.js) convertit les anciennes fosses en carrés.
`js/recit/fouille.js` : les gestes, et les outils (`OUTILS`) : bêche au fer large, bêche au fer trempé, grande corbeille, brouette. Un coup de bêche dure moins d'une seconde, d'un seul mouvement, sans jamais prendre le regard au joueur ; bouton appuyé, on creuse là où l'on regarde, et l'on fait seul les pas qui manquent. Vider un panier prend un tiers de seconde. Prix et puissance se règlent dans `js/reglages-outils.js`, nulle part ailleurs ; les phrases de l'échoppe en découlent. 1 denier les quatre mottes creusées, 1 les quatre versées : 504 en tout. Joué sans s'arrêter : seul et sans outil, 24 minutes ; avec outils et aides, 11.
`js/recit/echoppe.js` : l'échoppe de Basile le taillandier, entre la fosse et la ville. `js/recit/embauche.js` : le tableau d'affiches. Les deux ouvrent le même panneau (`etal`, parchemin.js).

## Remplir les fosses (chapitres un, deux et huit)
Règle : ce qu'on voit au fond est exactement ce qu'on y a mis. Un seau versé fait un lit de mortier, une pierre jetée va à sa place et y reste, que ce soit le joueur ou quelqu'un d'engagé. Rien ne se pose tout seul.
La première fosse (chapelle, chapitre un) commence vide, au gravier, comme le joueur l'a laissée, ou comme il la trouve s'il a passé la fouille : rien n'y est bâti d'avance. On y fait le pied des murs, une bande de 96 cm qui suit le bord : deux lits de 14 lots, 84 pierres et 28 seaux, 294 deniers. Le premier lit part du nord et finit devant la rampe ; le second revient. `semelle` en calcule les places, `bord` suit les coins de la fosse (`pan.tour`), et le joueur, la brouette et les gens engagés avancent avec l'ouvrage. Seul : un peu moins de cinq minutes ; avec trois aides, moins de trois. Le trou se referme entre deux ouvrages, et la page suivante le dit.
Les deux autres (chœur, façade) demanderaient des centaines de pierres : l'histoire dit que ses gens en ont rempli presque tout, il reste un pan de 2,70 m sur 1,65 m, au bord, devant le joueur. `js/recit/lits.js` : `dispose` calcule la place de chaque chose (un lit = trois rangs de deux lots, un lot = un seau et trois pierres), `Lits` les montre (un seul maillage pour le mortier, six formes de moellons répétées). Le compte de l'ouvrage (`t.f`) suffit à tout remettre en place à la reprise.
`fonder` (chaine.js) prend ce pan en réglage (`pan`) : chœur 54 pierres, façade 36. Pendant l'ouvrage, `Building.tiens` tient les vraies fondations en retrait et `Trenches.plein` rend le reste de la fosse infranchissable. Une fosse ajoutée en cours de partie est tracée par `Trenches.etend`.

## Rien ne flotte
Le sol intérieur est à 90 cm au-dessus de l'herbe. Une nappe de terre qui monte à cette hauteur a donc toujours un bord : `talus` (site.js) la fait descendre jusqu'à l'herbe, en pente raide, dans l'épaisseur des murs à venir, qui la cachent une fois bâtis. Dans la chapelle, plus petite, le sol ne monte que derrière les murs (`cx-murs` de .08 à .20) ; avant, on voit la terre remise dans la fosse, damée, au ras de l'herbe (`Terre.remet`).
La potence a toujours les pieds quelque part (`poulie`, chaine.js). Sans échafaudage, son mât est planté en terre. Avec, il est debout sur le plancher (`matE`) : l'échafaudage monte d'abord, la potence suit, et il ne redescend pas tant qu'elle y est (`tient`). En haut d'une tour, elle est debout sur la tête du mur ; pour les tribunes, la nef et le toit, sur un contrefort (`CULEE`) ; à l'intérieur, sur le dallage (`matH`). `tests/appuis.test.mjs` le vérifie.
Au début d'un ouvrage, rien n'est commencé d'avance : `premier` donne la place de la première pierre.

## Passer un chapitre, ou une seule étape
« Passer ce chapitre » : lien sur la page de titre de chaque chapitre et dans le carnet (L'ouvrage). « Passer l'étape » : bouton dans le coin, sous la tablette (touche P à l'ordinateur) ; une étape, c'est un travail payé ou une scène de l'histoire, et l'on arrive à la suivante avec ses quelques mots habituels. Les deux se font en deux temps, et l'on n'y gagne aucun denier. Tablette repliée, le bouton se range avec elle ; pendant l'introduction, « Passer l'intro » prend sa place.
`js/recit/passe.js` : la table `LAISSE` dit, scène par scène, ce que chacune laisse à la suite (choix par défaut, besoins réglés, notes ; `fixe` : une scène de réparation et ce qu'elle remet d'aplomb). `passe` finit le chapitre, `etape` la seule étape en cours ; ils n'écrivent que ce qui manque, les choix déjà faits restent, même ceux de la scène qu'on quitte (`reprend`). Si un choix change les mesures de l'église (hauteur, longueur, rose, arcs), `s.refaire` ou le `fait` de la scène la fait rebâtir. Une nouvelle scène, un nouveau choix ou un nouveau besoin s'ajoute aussi dans cette table (des tests le vérifient).

## Les matières
Dix surfaces photographiées (Poly Haven, domaine public ; auteurs et retouches dans `assets/matieres/SOURCES.md`) : chemin, terre, pierre, bois, pavé, moellon, chaume, enduit, fer, manche. `tools/matieres.py` les prépare, `js/gfx/photos.js` les charge dans une seule texture à étages, `PHOTO` (`js/gfx/glsl.js`) les lit : `photo(PIERRE, uv)` rend une teinte rapportée à sa moyenne, un relief et une hauteur. Le ton reste celui du jeu ; la photo donne le détail, et s'efface au loin.
Ce que le joueur tient reste à cinquante centimètres de l'œil : ces objets (`fin` dans `js/arch/builder.js`, `OBJET` dans `js/gfx/materials.js`) prennent le bois et le fer à leur taille, des arêtes adoucies, un tranchant poli, de la rouille, de l'osier tressé. Les vêtements vus de près reçoivent un fil et des plis (`js/world/people.js`).
Téléphone : textures serrées en ASTC, 12 Mo pour les dix ; les visages le sont aussi (1,3 Mo au lieu de 8), si bien que le jeu ne prend pas plus de mémoire qu'avant. Finesse retenue : 1024 points par carreau, parce qu'un téléphone affiche au plus 300 à 430 points par mètre. Réseau lent : on entre au bout de trente secondes, les matières se posent en arrivant.

## Le ciel
Le bleu, le soleil, la lune, les voiles d'altitude, le ciel couvert et la pluie sont calculés : ils suivent l'heure, la saison et le temps qu'il fait.
Les nuages de beau temps, eux, viennent d'une photographie dont on a retiré le bleu (`tools/ciel.py`) : elle donne leur forme et leur modelé, le jeu les éclaire avec son propre soleil, roses au couchant, gris bleu sous la lune.
La couche tourne avec le soleil et dérive un peu : elle est tournée de façon que le soleil reste toujours dans le bleu. Elle se retourne d'une scène à l'autre, ce qui fait deux ciels.
Entre 50 et 78 % de couverture, le gris calculé monte derrière les nuages photographiés, qui s'effacent ensuite. Si la photo n'arrive pas, les nuages calculés prennent toute la place.
Pourquoi pas le panorama entier : une seule heure, un seul temps, et plus de 60 Mo sur la carte graphique, contre 2,4.

## Ce qui doit rester vrai dans les gestes
- **Mains** (`tests/mains.test.mjs`) : elles tiennent l'outil ou la charge ; le corps se penche si la prise est trop loin.
- **Marche** (`js/world/allure.js`, `tests/allure.test.mjs`) : le pied posé ne glisse pas, le rythme des jambes suit le chemin fait ; on part et on s'arrête d'aplomb sur un pied.
- **Grande roue** (`js/recit/engins.js`, `tests/engins.test.mjs`) : l'homme marche à la vitesse de la roue, la roue enroule la corde qu'il faut, la corde quitte le tambour à la tangente et ne traverse ni la roue ni son chevalet.
- **Commandes** (`tools/commandes.mjs`) : un appui bref n'est jamais perdu ; en quittant le jeu (appel, autre onglet, menu), tout se relâche.

## Technique
`js/recit/etat.js` état du chantier lu par `Monde.chantier` ; `marche.js` marche, collisions, chemins, corps du joueur ; `acteurs.js` personnages ;
`objets.js` choses à porter ; `moteur.js` scènes (fonctions asynchrones, reprise au début de la scène) ; `gestes.js` gestes à la première personne ; `ch/ch*.js` textes et scènes.
`js/ui/parchemin.js` interface. Zones de l'édifice bâties à la demande, au changement de chapitre. Téléphone : moins de 150 Mo de mémoire graphique.
Sauvegarde à part (`luxnova.recit`), à chaque début de scène. Les anciennes parties restent intactes mais ne se reprennent pas ici.
Chargement (`js/core/reseau.js`) : chaque fichier est redemandé s'il manque ou s'il se tait ; quand le réseau est tombé, le jeu le dit, attend son retour et propose « Réessayer ». Sans une matière, sans les polices ou sans les nuages photographiés, il s'ouvre quand même.
Dessiner moins sans rien enlever de visible : `js/world/semis.js` ne garde des maisons et des arbres que ceux qui se voient (chaque ombre a sa propre liste, prise dans le champ du soleil), et un modèle allégé quand la différence ferait moins d'un point à l'écran.
Mesurer : `tools/passes.mjs` (triangles, appels et temps, passe par passe), `tools/poses.mjs` (mêmes regards avant et après), `tools/memoire.mjs`, `tools/commandes.mjs`, `tools/reseau.mjs`, `tools/stricte.mjs`.
