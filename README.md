# Lux Nova

Un jeu en 3D, dans le navigateur : en 1163, on vous confie une cathédrale. Il n'y a encore qu'un pré.

Vous marchez sur le chantier, en vue subjective. Vous creusez, vous taillez, vous levez, vous posez, et chaque geste est payé. Avec vos deniers, vous achetez de meilleurs outils et vous engagez des gens. Le premier bâtiment est une petite chapelle ; elle deviendra le bout du chœur. Dix chapitres plus loin, la cathédrale est debout.

![La façade](docs/images/facade.jpg)
![Une rue du bourg](docs/images/ville.jpg)
![La chapelle, premier bâtiment](docs/images/chapelle.jpg)

## Jouer

Il faut [Node.js](https://nodejs.org) pour servir les fichiers, et un navigateur récent avec WebGL 2.

```sh
npm run serve
```

Puis ouvrez <http://localhost:8080>. Pour jouer, il n'y a rien à installer ni à compiler : n'importe quel serveur de fichiers statiques convient aussi.

- **Au téléphone** : le pouce gauche marche, le droit regarde, le sceau rouge agit.
- **À l'ordinateur** : flèches ou WASD pour marcher (ZQSD sur un clavier français), souris pour regarder et agir.

La partie se garde toute seule dans le navigateur. Le jeu choisit la finesse de l'image selon l'appareil ; `?q=haute`, `moyenne`, `basse`, `legere` ou `minime` dans l'adresse l'impose.

## Régler les prix

Tout est dans [`js/reglages-outils.js`](js/reglages-outils.js) : prix et puissance des outils, prix de chaque ouvrier, vitesse des ouvriers. Changez les nombres, rechargez la page.

## Où trouver quoi

| Dossier | Contenu |
|---|---|
| `js/recit/` | l'histoire : chapitres, personnages, gestes, travail payé, outils, embauche |
| `js/arch/` | l'église, pierre par pierre : murs, voûtes, vitraux, portails, charpente |
| `js/world/` | le terrain, la fouille, la ville, les gens, les saisons |
| `js/gfx/` | l'image : lumière, ombres, ciel, matières |
| `js/ui/`, `css/` | l'interface |
| `js/audio/` | les sons et la musique, calculés en direct |
| `js/core/` | les bases communes : calculs, hasard, chargement des fichiers |
| `assets/` | corps et visages, polices, matières et nuages photographiés |
| `tools/`, `dev*.html` | outils de fabrication et d'essai, inutiles pour jouer |
| `docs/LIRE-LE-CODE.md` | par où commencer pour lire le code, et le sens des mots |
| `docs/CONCEPTION.md` | comment le jeu est pensé |

`etapes-construction-cathedrale.xlsx` décrit chaque étape de la construction, ligne par ligne.

## Essais

```sh
npm install
npm test
```

Les outils qui ouvrent un navigateur (`tools/*.mjs`) demandent en plus [Playwright](https://playwright.dev).

## D'où vient ce qui n'a pas été écrit ici

| Quoi | Source | Licence |
|---|---|---|
| Moteur 3D (`vendor/`) | [three.js](https://threejs.org) 0.180 | MIT, `vendor/three-licence.txt` |
| Pierre, terre, bois, fer, pavés… (`assets/matieres/`) | [Poly Haven](https://polyhaven.com) : Rob Tuytel, Amal Kumar, Dimitrios Savva, Rico Cilliers | CC0, détail dans [`SOURCES.md`](assets/matieres/SOURCES.md) |
| Nuages de beau temps (`assets/ciel.*`) | [Poly Haven](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) : Greg Zaal, Jarod Guest | CC0, détail dans [`SOURCES.md`](assets/matieres/SOURCES.md) |
| Visages et mains (dans `assets/gens.json`, `assets/peaux.*`) | [MakeHuman](http://www.makehumancommunity.org) | CC0 |
| Lettres (`assets/fontes.json`) | Metamorphous, Alegreya, Alegreya Sans | SIL OFL 1.1, `docs/licences/` |

Ces licences ne concernent que ces éléments.
