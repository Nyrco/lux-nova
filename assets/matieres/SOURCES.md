# D'où viennent ces matières

Photographies de surfaces de [Poly Haven](https://polyhaven.com), domaine public (CC0, voir https://polyhaven.com/license). Cette licence ne concerne que les images : le code du jeu est à part.

| Fichiers | Source | Taille réelle | Auteurs | Emploi et retouches |
|---|---|---|---|---|
| `chemin` | [Rocky Trail](https://polyhaven.com/a/rocky_trail) | 2 m | Amal Kumar | sol du chantier et des rues |
| `terre` | [Brown Mud Dry](https://polyhaven.com/a/brown_mud_dry) | 1,3 m | Rob Tuytel | fouilles, mottes, tas de terre |
| `pierre` | [Worn Rock Natural 01](https://polyhaven.com/a/worn_rock_natural_01) | 2 m, montrée sur 0,9 m | Dimitrios Savva (photographie), Rob Tuytel (traitement) | pierre taillée ; les sillons du marteau taillant ont été ajoutés |
| `bois` | [Rough Wood](https://polyhaven.com/a/rough_wood) | 0,5 m, montrée sur 1,25 m de long et 0,77 m de large | Rob Tuytel | charpentes, planches, portes, troncs ; image tournée d’un quart de tour |
| `pave` | [Cobblestone Floor 04](https://polyhaven.com/a/cobblestone_floor_04) | 1,5 m, montrée sur 2,4 m | Rob Tuytel | rues et parvis ; la mousse des joints a été ramenée vers la terre |
| `moellon` | [Medieval Blocks 05](https://polyhaven.com/a/medieval_blocks_05) | 2 m | Rob Tuytel | murs de moellons, cœur des murs |
| `chaume` | [Reed Roof 04](https://polyhaven.com/a/reed_roof_04) | 2,5 m, bande centrale raccordée | Rob Tuytel | toits de chaume |
| `enduit` | [Medieval Wall 01](https://polyhaven.com/a/medieval_wall_01) | 2 m | Rob Tuytel | murs de torchis et de plâtre |
| `fer` | [Rust Coarse 01](https://polyhaven.com/a/rust_coarse_01) | 2,2 m | Dimitrios Savva (photographie), Rico Cilliers (traitement) | fer des outils, clous, cercles de seau ; couleur presque retirée, le jeu pose la rouille lui-même |
| `manche` | [Fine Grained Wood](https://polyhaven.com/a/fine_grained_wood) | 0,6 m | Rob Tuytel | manches, petits objets de bois, fil des vêtements vus de près ; hauteur tirée de la teinte |

Pour chacune, `tools/matieres.py` part des images de 2048 points (teinte, relief, hauteur), les ramène à 1024, divise la teinte par sa moyenne, adoucit les grandes taches et modère les écarts de couleur.

- `<nom>.json` : pour les cartes graphiques qui lisent l'ASTC (téléphones). Deux étages en blocs de 6×6 avec tous leurs niveaux de réduction : teinte et hauteur, puis relief.
- `<nom>.webp` et `<nom>-relief.webp` : pour les autres. Le relief empile x, y et hauteur.

`../peaux.json` contient les visages de `../peaux.webp` (MakeHuman, CC0) serrés de la même façon.

## Les nuages (`../ciel.json`, `../ciel.webp`)

[Kloofendal 48d Partly Cloudy (Pure Sky)](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky), Greg Zaal (photographie) et Jarod Guest (retouche du ciel), Poly Haven, CC0. Panorama de 4096 × 2048 points en haute dynamique.

Le jeu n'affiche pas le panorama tel quel : une photo n'a qu'une heure, qu'un temps et qu'un soleil, et pèserait plus de 60 Mo sur la carte graphique d'un téléphone. `tools/ciel.py` en retire le bleu et ne garde que les nuages : leur épaisseur et leur modelé, 2048 × 2048 points pour la moitié haute du ciel, soit 2,4 Mo en ASTC, à peu près la finesse de la photo. Le nuage qui touchait le soleil a été raccourci. Le jeu éclaire ensuite ces nuages avec son propre soleil, sa propre heure et sa lune ; la couche tourne avec le soleil, dérive avec le vent et se retourne d'une scène à l'autre. Le bleu, les voiles d'altitude, le ciel couvert et la pluie restent calculés (`js/gfx/sky.js`).
