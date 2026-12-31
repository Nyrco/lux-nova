# Lire le code

Ce guide aide à trouver son chemin dans les fichiers, même sans être programmeur.

## Par où commencer

1. `js/reglages-outils.js` : les prix et la puissance des outils. C'est le fichier le plus simple, et celui qu'on change le plus.
2. `js/recit/ch/ch1.js` : le premier chapitre. On y lit les phrases du jeu et l'ordre des scènes.
3. `js/recit/moteur.js` : ce qui fait avancer les chapitres.
4. `js/ui/parchemin.js` : ce qui s'affiche par-dessus l'image.
5. `js/main.js` : le départ du jeu.

Chaque fichier commence par quelques lignes qui disent à quoi il sert.

## Les mots qui reviennent partout

| Mot | Ce que c'est |
|---|---|
| `jeu` | le jeu entier, d'où l'on atteint tout le reste |
| `recit` | l'histoire en cours : chapitre, scène, personnages, choses portées |
| `monde` | ce qu'on voit : terrain, église, ville, saisons |
| `joueur` | vous : où vous êtes, où vous regardez |
| `partie` | ce qui est gardé d'une fois sur l'autre |
| `scene` | ce dont une scène a besoin, le temps qu'elle dure |
| `travail` | l'ouvrage payé en cours |
| `acteur` | un personnage du récit |
| `macon` | l'outil qui fabrique les formes de pierre |
| `dims` | les dimensions de l'église |
| `rendu` | ce qui dessine l'image |

## Les noms courts qui restent

Certains noms sont restés courts, surtout dans les calculs de formes.

| Nom | Sens habituel |
|---|---|
| `x`, `y`, `z` | la place dans l'espace ; `y` est la hauteur, en mètres |
| `i`, `j` | un numéro dans une liste |
| `t` | un moment, ou une avancée de 0 à 1 |
| `k` | une avancée de 0 à 1, ou un nom dans une table |
| `dt` | le temps passé depuis l'image d'avant, en secondes |
| `a`, `r`, `d` | un angle, un rayon, une distance |
| `n`, `s` | un nombre, une taille ou un sens (1 ou -1) |
| `p`, `q` | un point ou un élément, le temps d'une ligne |
| `GND` | la hauteur du sol du chantier |

Dans un ouvrage payé (`js/recit/travail.js`), quelques champs sont aussi restés courts :

| Champ | Sens |
|---|---|
| `D` | la description de l'ouvrage (étapes, prix, nombre de gestes) |
| `E` | la liste de ses étapes |
| `N` | le nombre total d'unités à faire |
| `t.f` | ce qui est fait, étape par étape |
| `t.eq` | les gens engagés |

## Changer une phrase du jeu

Les phrases sont entre apostrophes droites, dans `js/recit/ch/`. On peut changer le texte entre les deux apostrophes, puis recharger la page. Dans le texte, écrivez l'apostrophe courbe ’ et non l'apostrophe droite, qui terminerait la phrase.

## Ce qui ne se lit pas

- `js/recit/doigt.js` et `js/world/mottes.js` : des listes de nombres écrites par un outil.
- Dans `js/ui/dessins.js`, les suites comme `M12 46a36 36 0 1 0 72 0` : ce sont des tracés, comme une main qui va d'un point à l'autre.
- Les passages qui commencent par `uniform` ou `void main` : des calculs faits par la carte graphique, dans une autre langue.
- `vendor/` : le moteur 3D, qui n'a pas été écrit ici.
