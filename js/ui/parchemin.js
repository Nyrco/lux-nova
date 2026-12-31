// L'interface du jeu : la tablette du but, la bourse, le bouton d'action, les paroles, les choix,
// le carnet, l'échoppe.
// Les dessins viennent de dessins.js, les couleurs et les tailles de css/jeu.css.

import { creer, remplir, ecrire, typographie, calme } from './dom.js';
import {
  affiche,
  vignette,
  manicule,
  signe,
  livre,
  fleuron,
  lettrine,
  edifice,
  bourse,
  denier,
} from './dessins.js';
const parId = (i) => document.getElementById(i);
const { min, max, abs, hypot, atan2, PI, random } = Math;
const clamp = (x, a = 0, b = 1) => min(b, max(a, x));

/** Grain du vélin et de la cire, peints une fois. */
export function matieres() {
  const peindre = (largeur, hauteur, action) => {
    const element = document.createElement('canvas');
    element.width = largeur;
    element.height = hauteur;
    action(element.getContext('2d'), largeur, hauteur);
    return `url(${element.toDataURL('image/webp', 0.82)})`;
  };

  const style = document.documentElement.style;
  let graine = 5;
  const alea = () => (graine = (graine * 16807) % 2147483647) / 2147483647;
  const nuage = (toile, largeur, hauteur, nombre, couleur, opacite, taille) => {
    for (let i = 0; i < nombre; i++) {
      const centreX = alea() * largeur;
      const centreY = alea() * hauteur;
      const rayon = (0.3 + alea()) * taille;
      for (const decalageX of [-largeur, 0, largeur]) {
        for (const decalageY of [-hauteur, 0, hauteur]) {
          if (
            centreX + decalageX + rayon < 0 ||
            centreX + decalageX - rayon > largeur ||
            centreY + decalageY + rayon < 0 ||
            centreY + decalageY - rayon > hauteur
          ) {
            continue;
          }

          const degrade = toile.createRadialGradient(
            centreX + decalageX,
            centreY + decalageY,
            0,
            centreX + decalageX,
            centreY + decalageY,
            rayon,
          );
          degrade.addColorStop(0, `rgba(${couleur},${opacite * (0.4 + alea() * 0.6)})`);
          degrade.addColorStop(1, `rgba(${couleur},0)`);
          toile.fillStyle = degrade;
          toile.fillRect(
            centreX + decalageX - rayon,
            centreY + decalageY - rayon,
            2 * rayon,
            2 * rayon,
          );
        }
      }
    }
  };

  style.setProperty(
    '--velin',
    peindre(384, 384, (toile, largeur, hauteur) => {
      toile.fillStyle = '#ecdfc0';
      toile.fillRect(0, 0, largeur, hauteur);
      nuage(toile, largeur, hauteur, 26, '190,150,90', 0.16, 90);
      nuage(toile, largeur, hauteur, 20, '255,250,232', 0.34, 80);
      nuage(toile, largeur, hauteur, 9, '140,96,50', 0.1, 46);
      for (let i = 0; i < 1500; i++) {
        toile.fillStyle = `rgba(110,74,38,${0.05 + alea() * 0.13})`;
        const opacite = alea() * largeur;
        const b = alea() * hauteur;
        toile.fillRect(opacite, b, 0.8 + alea() * 0.8, 0.8 + alea());
      }

      toile.lineWidth = 0.6;
      for (let i = 0; i < 60; i++) {
        toile.strokeStyle = `rgba(120,84,44,${0.03 + alea() * 0.06})`;
        toile.beginPath();
        const opacite = alea() * largeur;
        const b = alea() * hauteur;
        toile.moveTo(opacite, b);
        toile.quadraticCurveTo(
          opacite + 20 * (alea() - 0.5),
          b + 20 * (alea() - 0.5),
          opacite + 60 * (alea() - 0.5),
          b + 60 * (alea() - 0.5),
        );
        toile.stroke();
      }
    }),
  );
  style.setProperty(
    '--cire',
    peindre(256, 128, (toile, largeur, hauteur) => {
      toile.fillStyle = '#3a4032';
      toile.fillRect(0, 0, largeur, hauteur);
      nuage(toile, largeur, hauteur, 16, '96,104,78', 0.3, 60);
      nuage(toile, largeur, hauteur, 12, '22,24,18', 0.3, 50);
      toile.lineWidth = 0.7;
      for (let i = 0; i < 46; i++) {
        toile.strokeStyle = alea() < 0.5 ? 'rgba(214,206,170,.07)' : 'rgba(10,12,8,.16)';
        toile.beginPath();
        const opacite = alea() * largeur;
        const b = alea() * hauteur;
        toile.moveTo(opacite, b);
        toile.lineTo(opacite + 70 * (alea() - 0.5), b + 14 * (alea() - 0.5));
        toile.stroke();
      }
    }),
  );
  style.setProperty(
    '--chene',
    peindre(256, 96, (toile, largeur, hauteur) => {
      toile.fillStyle = '#6e4a2a';
      toile.fillRect(0, 0, largeur, hauteur);
      for (let i = 0; i < 150; i++) {
        const y = alea() * hauteur;
        const couleur = alea();
        toile.strokeStyle =
          couleur < 0.5
            ? `rgba(40,22,10,${0.1 + alea() * 0.22})`
            : `rgba(190,140,88,${0.06 + alea() * 0.14})`;
        toile.lineWidth = 0.5 + alea() * 1.6;
        toile.beginPath();
        toile.moveTo(-5, y);
        for (let rayon = 0; rayon <= largeur + 20; rayon += 32) {
          toile.lineTo(rayon, y + Math.sin(rayon * 0.02 + i) * 2.4);
        }

        toile.stroke();
      }
    }),
  );
}

/** Toute l'interface du jeu à pied : une tablette, une main, un sceau, des paroles sur vélin. */
export class Parchemin {
  constructor(jeu) {
    this.jeu = jeu;
    this.occupe = false;
    this.aides = {};
    const racine = (this.racine = parId('jeu'));
    remplir(racine);
    racine.append(
      creer(
        'div#coin',
        (this.blocTablette = creer(
          'button#tablette',
          {
            type: 'button',
            hidden: true,
            onclick: () => {
              this.blocTablette.classList.toggle('pliee');
              jeu.son('clic');
            },
          },
          creer('span'),
          (this.blocCrans = creer('i.crans', { hidden: true })),
        )),
        (this.boutonPasser = creer(
          'button#passer',
          { type: 'button', hidden: true, onclick: () => this.appuiePasser() },
          creer('span'),
          creer('small', { hidden: true }, 'Vos gens la finiront sans vous, et sans vous payer.'),
        )),
      ),
      (this.boutonCarnet = creer(
        'button#ouvre-livre',
        {
          type: 'button',
          'aria-label': 'Ouvrir le carnet',
          onclick: () => {
            jeu.son('page');
            this.carnet();
          },
        },
        livre(),
      )),
      (this.blocBourse = creer(
        'div#bourse',
        { hidden: true, role: 'status' },
        bourse(),
        creer('b'),
      )),
      (this.mainMontre = creer(
        'div#main-montre',
        { hidden: true, 'aria-hidden': 'true' },
        manicule(),
      )),
      (this.blocSignes = creer('div#signes', { 'aria-hidden': 'true' })),
      (this.boutonAgir = creer(
        'button#agir',
        {
          type: 'button',
          hidden: true,
          onclick: () => this.faireAction?.(),
          onpointerdown: () => jeu.recit?.bouton?.(true),
          onpointerup: () => jeu.recit?.bouton?.(false),
          onpointercancel: () => jeu.recit?.bouton?.(false),
          onpointerleave: () => jeu.recit?.bouton?.(false),
          oncontextmenu: (evenement) => evenement.preventDefault(),
        },
        creer('span.dit'),
        creer('span.sceau'),
      )),
      (this.bulle = creer('div#phyl', {
        hidden: true,
        role: 'dialog',
        'aria-live': 'polite',
        onclick: (e) => {
          if (!e.target.closest('button')) {
            this.suite();
          }
        },
      })),
      (this.blocAppel = creer('p#appel', { hidden: true, role: 'status' })),
      (this.blocNote = creer('p#noter', { hidden: true, role: 'status' })),
      (this.blocManette = creer(
        'div#manette',
        { hidden: true, 'aria-hidden': 'true' },
        creer('i'),
      )),
      (this.blocGestes = creer('div#geste', { hidden: true })),
      (this.blocLecon = creer('p#lecon', { hidden: true, role: 'status' })),
    );
    addEventListener('keydown', (evenement) => {
      if (evenement.target.closest?.('input,textarea')) {
        return;
      }

      if (
        this.gestesOfferts &&
        /^(Digit|Numpad)[1-4]$|^Arrow(Left|Right)$|^Key[AD]$/.test(evenement.code)
      ) {
        const nombre = this.gestesOfferts.length;
        const i = /Left|KeyA/.test(evenement.code)
          ? 0
          : /Right|KeyD/.test(evenement.code)
            ? nombre - 1
            : +evenement.code.slice(-1) - 1;
        if (!evenement.repeat && this.gestesOfferts[i]) {
          this.blocGestes.querySelectorAll('button')[i]?.click();
        }

        return;
      }

      if (this.choixOfferts && /^(Digit|Numpad)[1-4]$/.test(evenement.code)) {
        const voie = this.bulle.querySelectorAll('button.voie')[+evenement.code.slice(-1) - 1];
        voie?.click();
        return;
      }

      if (/^(KeyE|Enter|Space)$/.test(evenement.code)) {
        if (evenement.target.closest?.('button,[role=slider]') && evenement.code !== 'KeyE') {
          return;
        }

        evenement.preventDefault();
        if (this.pageOuverte) {
          if (!evenement.repeat) {
            this.pageOuverte.tourne?.();
          }
        } else if (this.jeu.recit?.geste?.act?.tenu) {
          this.jeu.recit.presse(true);
        } else if (!this.choixOfferts && !evenement.repeat) {
          if (this.jeu.recit) {
            this.jeu.recit.appuie = 1;
          } // la touche tenue continue l'ouvrage

          this.jeu.recit?.agis();
        }
      } else if (evenement.code === 'KeyP' && jeu.etat === 'jeu') {
        if (
          !evenement.repeat &&
          !this.boutonPasser.hidden &&
          !this.carnetOuvert &&
          !this.etalOuvert &&
          !this.pageOuverte
        ) {
          this.appuiePasser();
        }
      } else if (evenement.code === 'KeyC' && jeu.etat === 'jeu') {
        if (this.carnetOuvert) {
          this.fermeCarnet();
        } else {
          if (!this.occupe) {
            this.carnet();
          }
        }
      } else if (evenement.code === 'Escape' && (this.carnetOuvert || this.etalOuvert)) {
        if (this.carnetOuvert) {
          this.fermeCarnet();
        } else {
          this.etalOuvert.ferme();
        }
      }
    });
    addEventListener('keyup', (evenement) => {
      if (/^(KeyE|Enter|Space)$/.test(evenement.code)) {
        this.jeu.recit?.presse?.(false);
      }
    });
  }

  montre(visible) {
    this.racine.hidden = !visible;
  }

  /** Poussière dans les yeux : v de 0 à 1. */
  poudre(force) {
    let element = parId('poudre');
    if (force <= 0.002) {
      element?.remove();
      return;
    }

    if (!element) {
      element = creer('div#poudre', { 'aria-hidden': 'true' });
      parId('voile').before(element);
    }

    element.style.opacity = Math.min(1, force).toFixed(3);
  }

  /** Le noir vient : v de 0 à 1. */
  /**
   * Les paupières qui se ferment : k de 0 à 1 ; lumiere : ce qui reste de lumière au travers, de 1
   * à 0.
   */
  paupieres(fermeture, lumiere = 1) {
    let element = parId('paup');
    if (fermeture <= 0.002) {
      element?.remove();
      return;
    }

    if (!element) {
      element = creer('div#paup', { 'aria-hidden': 'true' }, creer('i'), creer('i'));
      parId('voile').before(element);
    }

    const nuance = (a, b) => Math.round(b + (a - b) * lumiere);
    element.style.setProperty('--c', `rgb(${nuance(118, 11)},${nuance(24, 7)},${nuance(10, 5)})`);
    element.children[0].style.height = `${(-8 + fermeture * 66).toFixed(2)}%`;
    element.children[1].style.height = `${(-8 + fermeture * 56).toFixed(2)}%`;
    for (const paupiere of element.children) {
      paupiere.style.visibility = fermeture * 60 > 8 ? '' : 'hidden';
    }
  }

  noir(force) {
    let element = parId('noir');
    if (force <= 0.002) {
      element?.remove();
      return;
    }

    if (!element) {
      element = creer('div#noir', { 'aria-hidden': 'true' });
      parId('voile').before(element);
    }

    element.style.opacity = Math.min(1, force).toFixed(3);
  }

  /** Le carnet est-il encore à la ceinture ? */
  livre(present) {
    this.boutonCarnet.classList.toggle('absent', !present);
    if (present) {
      this.boutonCarnet.classList.remove('bouge');
      void this.boutonCarnet.offsetWidth;
      this.boutonCarnet.classList.add('bouge');
    }
  }

  /** La vue baisse : v de 0 à 1. */
  flou(force) {
    parId('c').style.filter =
      force > 0.01
        ? `blur(${(force * Math.min(innerWidth, innerHeight) * 0.022).toFixed(1)}px)`
        : '';
  }

  efface() {
    this.passer(null);
    this.poudre(0);
    this.noir(0);
    this.paupieres(0);
    this.flou(0);
    this.boutonCarnet.classList.remove('absent', 'bouge');
    this.blocBourse.hidden = true;
    this.bourseReste = false;
    clearTimeout(this.minuterieBourse);
    this.crans(0, 0);
    this.ferme();
    this.lecon(null);
    this.tablette(null);
    this.action(null);
    this.manicule(null);
    this.signes(null);
    this.blocGestes.hidden = true;
    remplir(this.blocGestes);
    this.gestesOfferts = null;
    this.pageOuverte?.ote?.();
    this.etalOuvert?.remove();
    this.etalOuvert = null;
    clearTimeout(this.minuterieAppel);
    this.blocAppel.hidden = true;
  }

  // ── La bourse et la taille ──────────────────────────────────────────────────
  /**
   * Ce qu'il y a dans la bourse. reste : elle demeure à l'écran ; sinon elle se range d'elle-même.
   */
  bourse(deniers, reste = this.bourseReste) {
    const bloc = this.blocBourse;
    this.bourseReste = !!reste;
    ecrire(bloc.lastChild, String(deniers));
    bloc.setAttribute('aria-label', deniers + (deniers > 1 ? ' deniers' : ' denier'));
    clearTimeout(this.minuterieBourse);
    if (reste) {
      bloc.hidden = false;
    } else {
      this.minuterieBourse = setTimeout(
        () => {
          bloc.hidden = true;
        },
        bloc.hidden ? 0 : 3200,
      );
    }
  }

  /** Quelques deniers de plus, ou de moins : ils tombent dans la bourse. */
  gain(deniers, total) {
    const bloc = this.blocBourse;
    bloc.hidden = false;
    bloc.classList.remove('neuf');
    void bloc.offsetWidth;
    bloc.classList.add('neuf');
    this.bourse(total);
    const piece = creer(
      'div.gain' + (deniers < 0 ? '.moins' : ''),
      { 'aria-hidden': 'true' },
      denier(),
      creer('b', (deniers > 0 ? '+' : '−') + abs(deniers)),
    );
    this.racine.append(piece);
    setTimeout(() => piece.remove(), 1500);
  }

  /** Une taille : bâton entaillé d'un cran par pierre posée, au bord de la tablette. */
  crans(faits, total) {
    const element = this.blocCrans;
    element.hidden = !total;
    if (!total) {
      remplir(element);
      return;
    }

    while (element.children.length < total) {
      element.append(creer('b'));
    }

    while (element.children.length > total) {
      element.lastChild.remove();
    }

    [...element.children].forEach((cran, rang) => cran.classList.toggle('fait', rang < faits));
  }

  /**
   * Le bouton qui saute l'introduction, ou la seule étape en cours ; fn : ce qu'il fait, ou rien
   * pour l'ôter. Une étape se passe en deux temps : le doigt traîne souvent par là.
   */
  passer(action, nom = null) {
    this.fairePasser = action;
    this.nomPasser = nom;
    this.boutonPasser.hidden = !action;
    this.demandeConfirmation(false);
  }

  demandeConfirmation(oui) {
    const bouton = this.boutonPasser;
    clearTimeout(this.minuteriePasser);
    bouton.classList.toggle('sur', oui || !!this.nomPasser);
    bouton.lastChild.hidden = !oui;
    ecrire(bouton.firstChild, oui ? 'Oui, passer l’étape' : this.nomPasser || 'Passer l’étape');
    this.debutConfirmation = performance.now();
    if (oui) {
      this.minuteriePasser = setTimeout(() => this.demandeConfirmation(false), 6000);
    }
  }

  appuiePasser() {
    const bouton = this.boutonPasser;
    if (
      !this.fairePasser ||
      (parId('voile').classList.contains('oui') &&
        !this.jeu.recit?.clin) /* un battement de paupières n'arrête personne */
    ) {
      return;
    }

    bouton.blur();
    if (this.nomPasser || bouton.classList.contains('sur')) {
      if (this.nomPasser || performance.now() - this.debutConfirmation > 350) {
        this.fairePasser();
      }

      return;
    }

    this.jeu.son('clic');
    this.demandeConfirmation(true);
  }

  // ── But et repères ─────────────────────────────────────────────────────────
  tablette(texte) {
    if (this.texteTablette === texte) {
      return;
    }

    this.texteTablette = texte;
    const bloc = this.blocTablette;
    if (!texte) {
      bloc.hidden = true;
      return;
    }

    ecrire(bloc.firstChild, texte);
    bloc.hidden = false;
    bloc.classList.remove('pliee', 'neuf');
    void bloc.offsetWidth;
    bloc.classList.add('neuf');
  }

  /** Place la main au-dessus du but, ou au bord de l'image quand il est hors de vue. */
  manicule(but, dt = 0) {
    const main = this.mainMontre;
    if (!but) {
      if (!main.hidden) {
        main.hidden = true;
      }

      this.placeManicule = null;
      return;
    }

    const camera = this.jeu.monde.rendu.camera;
    const largeur = innerWidth;
    const hauteur = innerHeight;
    const vue = camera.matrixWorldInverse.elements;
    const projection = camera.projectionMatrix.elements;
    const x = vue[0] * but[0] + vue[4] * but[1] + vue[8] * but[2] + vue[12];
    const y = vue[1] * but[0] + vue[5] * but[1] + vue[9] * but[2] + vue[13];
    const z = vue[2] * but[0] + vue[6] * but[1] + vue[10] * but[2] + vue[14];
    const devant = z < -0.3;
    let ecranX = devant ? (((projection[0] * x) / -z) * 0.5 + 0.5) * largeur : 0;
    let ecranY = devant ? (0.5 - ((projection[5] * y) / -z) * 0.5) * hauteur : 0;
    let rotation = 90;
    let distance = hypot(x, y, z);
    this.tempsManicule = (this.tempsManicule || 0) + dt;
    const balancement = calme() ? 0 : Math.sin(this.tempsManicule * 3.4) * 4;
    const bord = 34;
    const haut = this.blocBourse.hidden ? 92 : 118;
    const bas = hauteur - (this.boutonAgir.hidden ? 60 : 150);
    if (
      devant &&
      ecranX > bord &&
      ecranX < largeur - bord &&
      ecranY > haut - 30 &&
      ecranY < hauteur - 40
    ) {
      ecranY -= 26 - balancement;
      main.classList.remove('bord');
    } else {
      const cote = x < 0 ? -1 : 1;
      if (devant && ecranX > bord && ecranX < largeur - bord) {
        rotation = ecranY <= haut - 30 ? -90 : 90;
        ecranY = ecranY <= haut - 30 ? haut + balancement : bas - balancement;
      } else {
        ecranX = cote < 0 ? bord - 4 + abs(balancement) : largeur - bord + 4 - abs(balancement);
        ecranY = clamp(devant ? ecranY : hauteur * 0.46, haut + 30, bas - 30);
        rotation = cote < 0 ? 180 : 0;
      }

      main.classList.add('bord');
    }

    const place = (this.placeManicule ||= { X: ecranX, Y: ecranY });
    const suivi = main.classList.contains('bord') ? 1 - Math.exp(-14 * dt) : 1;
    place.X += (ecranX - place.X) * suivi;
    place.Y += (ecranY - place.Y) * suivi;
    const taille = clamp(1.12 - distance * 0.008, 0.74, 1.05);
    main.hidden = false;
    main.style.transform = `translate(${place.X.toFixed(1)}px, ${place.Y.toFixed(1)}px) translate(-50%,-50%) rotate(${rotation}deg) scale(${taille.toFixed(2)}${rotation === 180 ? ',' + (-taille).toFixed(2) : ''})`;
  }

  surMain(x, y) {
    if (this.mainMontre.hidden) {
      return false;
    }

    const cadre = this.mainMontre.getBoundingClientRect();
    return (
      x > cadre.left - 16 && x < cadre.right + 16 && y > cadre.top - 16 && y < cadre.bottom + 16
    );
  }

  /** Petites mains sur plusieurs personnes à la fois. */
  signes(liste) {
    const nombre = liste?.length || 0;
    while (this.blocSignes.children.length < nombre) {
      this.blocSignes.append(creer('div', manicule('.petite')));
    }

    while (this.blocSignes.children.length > nombre) {
      this.blocSignes.lastChild.remove();
    }

    if (!nombre) {
      return;
    }

    const camera = this.jeu.monde.rendu.camera;
    const largeur = innerWidth;
    const hauteur = innerHeight;
    const vue = camera.matrixWorldInverse.elements;
    const projection = camera.projectionMatrix.elements;
    const balancement = calme() ? 0 : Math.sin(performance.now() * 0.0034) * 4;
    liste.forEach((but, rang) => {
      const main = this.blocSignes.children[rang];
      const x = vue[0] * but[0] + vue[4] * but[1] + vue[8] * but[2] + vue[12];
      const y = vue[1] * but[0] + vue[5] * but[1] + vue[9] * but[2] + vue[13];
      const z = vue[2] * but[0] + vue[6] * but[1] + vue[10] * but[2] + vue[14];
      const devant = z < -0.3;
      let ecranX = devant
        ? (((projection[0] * x) / -z) * 0.5 + 0.5) * largeur
        : x < 0
          ? -1
          : largeur + 1;
      let ecranY = devant ? (0.5 - ((projection[5] * y) / -z) * 0.5) * hauteur : hauteur * 0.46;
      let rotation = 90;
      if (ecranX < 26 || ecranX > largeur - 26) {
        rotation = ecranX < 26 ? 180 : 0;
        ecranX = ecranX < 26 ? 26 + abs(balancement) : largeur - 26 - abs(balancement);
        ecranY = clamp(ecranY, 130 + rang * 52, hauteur - 190 + rang * 20);
      } else {
        ecranY = clamp(ecranY - 20 + balancement, 84, hauteur - 60);
      }

      main.style.transform = `translate(${ecranX.toFixed(1)}px, ${ecranY.toFixed(1)}px) translate(-50%,-50%) rotate(${rotation}deg)${rotation === 180 ? ' scaleY(-1)' : ''}`;
    });
  }

  action(geste, faire) {
    const bouton = this.boutonAgir;
    this.faireAction = faire;
    if (!geste) {
      if (!bouton.hidden) {
        bouton.hidden = true;
        this.actionMontree = null;
      }

      return;
    }

    if (this.actionMontree !== geste.nom + geste.ic) {
      this.actionMontree = geste.nom + geste.ic;
      ecrire(bouton.firstChild, geste.nom);
      remplir(bouton.lastChild, signe(geste.ic));
      bouton.hidden = false;
      bouton.classList.remove('neuf');
      void bouton.offsetWidth;
      bouton.classList.add('neuf');
    }
  }

  /** Boutons de bois posés en bas de l'image : les gestes possibles. */
  rang(gestes, action) {
    this.gestesOfferts = gestes;
    remplir(this.blocGestes);
    this.blocGestes.hidden = !gestes;
    if (gestes) {
      this.blocGestes.append(
        creer(
          'div.rang',
          gestes.map((geste) =>
            creer(
              'button.taillebois',
              { type: 'button', disabled: !!geste.non, onclick: () => action(geste.cle) },
              geste.nom,
            ),
          ),
        ),
      );
    }
  }

  // ── Paroles ────────────────────────────────────────────────────────────────
  cadre(nom) {
    this.occupe = true;
    this.choixOfferts = null;
    const bulle = this.bulle;
    bulle.hidden = false;
    bulle.className = '';
    this.jeu.joueur?.arrete();
    this.racine.classList.add('parle');
    return bulle;
  }

  /** Une réplique. ok() quand le joueur passe à la suite. */
  dire(nom, texte, apres) {
    const bulle = this.cadre(nom);
    texte = typographie(texte);
    const mots = texte.split(/(\s+)/);
    const paragraphe = creer(
      'p.paroles',
      { 'aria-label': texte },
      mots.map((mot, rang) =>
        /\S/.test(mot)
          ? creer(
              'span.m',
              { style: { animationDelay: calme() ? '0s' : (rang * 0.042).toFixed(2) + 's' } },
              mot,
            )
          : mot,
      ),
    );
    remplir(bulle, nom ? creer('p.nom', nom) : null, paragraphe, creer('span.suite', fleuron()));
    this.finParole = calme() ? 0 : performance.now() + mots.length * 42 + 120;
    this.debutParole = performance.now();
    this.apresParole = apres;
  }

  /** Touche ou clic : montre tout, puis passe à la suite. */
  suite() {
    if (this.pageOuverte) {
      this.pageOuverte.tourne?.();
      return;
    }

    if (this.carnetOuvert || this.etalOuvert || this.choixOfferts || !this.apresParole) {
      return;
    }

    const maintenant = performance.now();
    if (maintenant - this.debutParole < 180) {
      return;
    }

    if (maintenant < this.finParole - 150) {
      this.finParole = 0;
      this.bulle.classList.add('tout');
      return;
    }

    const apres = this.apresParole;
    this.apresParole = null;
    this.jeu.son('clic');
    apres();
  }

  choix(nom, question, reponses, action, options = {}) {
    const bulle = this.cadre(nom);
    bulle.classList.add('demande');
    this.apresParole = null;
    this.choixOfferts = reponses;
    this.jeu.joueur?.lache();
    remplir(
      bulle,
      nom ? creer('p.nom', nom) : null,
      question ? creer('p.paroles', typographie(question)) : null,
      creer(
        'div.voies',
        reponses.map((reponse, rang) =>
          creer(
            'button.voie',
            {
              type: 'button',
              onclick: () => {
                if (performance.now() - this.debutParole < 260) {
                  return;
                }

                this.choixOfferts = null;
                this.jeu.son('plume');
                action(rang);
              },
            },
            creer('i.pied', { 'aria-hidden': 'true' }, '¶'),
            creer('span', typeof reponse === 'string' ? reponse : reponse.t),
          ),
        ),
      ),
    );
    this.debutParole = performance.now();
    if (options.grave) {
      bulle.classList.add('grave');
    }
  }

  ferme() {
    this.bulle.hidden = true;
    this.apresParole = null;
    this.choixOfferts = null;
    this.occupe = !!this.carnetOuvert || !!this.pageOuverte || !!this.etalOuvert;
    this.racine.classList.remove('parle');
  }

  appel(nom, texte, secondes = 4) {
    const bloc = this.blocAppel;
    remplir(bloc, creer('b', nom), ' ', texte);
    bloc.hidden = false;
    bloc.classList.remove('neuf');
    void bloc.offsetWidth;
    bloc.classList.add('neuf');
    clearTimeout(this.minuterieAppel);
    this.minuterieAppel = setTimeout(
      () => {
        bloc.hidden = true;
      },
      secondes * 1000 + texte.length * 30,
    );
  }

  /** Aide au premier geste : reste jusqu'à ce que le joueur l'ait fait. */
  lecon(texte) {
    const bloc = this.blocLecon;
    if (!texte) {
      bloc.hidden = true;
      return;
    }

    remplir(bloc, typographie(texte));
    bloc.hidden = false;
  }

  note(note) {
    if (!note) {
      return;
    }

    const bloc = this.blocNote;
    remplir(bloc, creer('b', 'Au carnet'), ' ', note.t);
    bloc.hidden = false;
    bloc.classList.remove('neuf');
    void bloc.offsetWidth;
    bloc.classList.add('neuf');
    this.boutonCarnet.classList.remove('bouge');
    void this.boutonCarnet.offsetWidth;
    this.boutonCarnet.classList.add('bouge');
    clearTimeout(this.minuterieNote);
    this.minuterieNote = setTimeout(
      () => {
        bloc.hidden = true;
      },
      4200 + note.t.length * 40,
    );
  }

  manette(x, y, dx = 0, dy = 0) {
    const bloc = this.blocManette;
    if (x == null) {
      bloc.hidden = true;
      return;
    }

    bloc.hidden = false;
    bloc.style.transform = `translate(${x}px, ${y}px)`;
    bloc.firstChild.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  pas(x, y) {
    if (calme()) {
      return;
    }

    const marque = creer('i.pas');
    marque.style.left = x + 'px';
    marque.style.top = y + 'px';
    this.racine.append(marque);
    setTimeout(() => marque.remove(), 700);
  }

  /** Premiers gestes : le mode d'emploi s'efface dès que le joueur a compris. */
  aide(nom, nombre = 1) {
    this.aides[nom] = (this.aides[nom] || 0) + nombre;
    this.jeu.recit?.fait?.(nom);
  }

  // ── Voile, pages de chronique ──────────────────────────────────────────────
  /** Un battement de paupières : le voile, en bien plus vif. */
  bat(ferme) {
    const voile = parId('voile');
    clearTimeout(this.minuteriePaupieres);
    voile.style.transitionDuration = '.15s';
    voile.classList.toggle('oui', ferme);
    if (!ferme) {
      this.minuteriePaupieres = setTimeout(() => {
        voile.style.transitionDuration = '';
      }, 240);
    }
  }

  voile(ferme, apres, clair = 0) {
    parId('voile').style.transitionDuration = '';
    const voile = parId('voile');
    const dejaFerme = voile.classList.contains('oui');
    const estClair = ferme && !dejaFerme ? !!clair : voile.classList.contains('clair');
    voile.classList.toggle('clair', estClair);
    voile.classList.toggle('oui', ferme);
    clearTimeout(this.minuterieVoile);
    if (!ferme && estClair) {
      this.minuterieVoile = setTimeout(() => voile.classList.remove('clair'), 1700);
    }

    setTimeout(
      () => apres?.(),
      calme() ? 60 : ferme ? (estClair && !dejaFerme ? 1650 : 720) : estClair ? 900 : 480,
    );
  }

  /**
   * De quoi passer le chapitre, en deux temps pour que rien ne parte par mégarde : ce qu'on y perd
   * s'écrit d'abord, puis l'on confirme.
   */
  passeur(action) {
    const avertissement = creer(
      'p.legende',
      { hidden: true, role: 'status' },
      'Vos gens finiront l’ouvrage sans vous, et sans vous payer.',
    );
    const bouton = creer(
      'button.encre',
      {
        type: 'button',
        onclick: (evenement) => {
          evenement.stopPropagation();
          if (bouton.dataset.sur) {
            action();
            return;
          }

          bouton.dataset.sur = 1;
          this.jeu.son('clic');
          avertissement.hidden = false;
          ecrire(bouton, 'Oui, passer au suivant');
        },
      },
      'Passer ce chapitre',
    );
    return creer('div.passeur', avertissement, bouton);
  }

  /** Une page : lettrine, titre, quelques lignes, un dessin. */
  page(titre, texte, petitsTextes = null) {
    const corps = String(texte || '');
    const initiale = corps.charAt(0);
    const boutonTourner = creer(
      'button.tourner',
      { type: 'button', hidden: true, 'aria-label': 'Continuer' },
      fleuron(),
    );
    const element = creer(
      'section.folio',
      { role: 'dialog', 'aria-label': titre?.nom || 'Chronique' },
      creer(
        'div.feuille',
        titre
          ? [
              creer('p.rubrique', titre.rang),
              creer('h2', titre.nom),
              titre.image ? vignette(titre.image) : null,
            ]
          : null,
        corps
          ? creer(
              'p.chronique',
              lettrine(initiale, titre ? 'lapis' : 'garance'),
              creer('span', corps.slice(1)),
            )
          : null,
        petitsTextes
          ? creer(
              'ul.merci',
              petitsTextes.map((ligne) => creer('li', creer('b', ligne.t), creer('span', ligne.p))),
            )
          : null,
        boutonTourner,
      ),
    );
    parId('pages').append(element);
    this.occupe = true;
    requestAnimationFrame(() => element.classList.add('la'));
    let apres = null;
    const debut = performance.now();
    const page = (this.pageOuverte = {
      el: element,
      passe: (action) => boutonTourner.after(this.passeur(action)),
      attend: (action) => {
        apres = action;
        boutonTourner.hidden = false;
      },
      tourne: () => {
        if (!apres || performance.now() - debut < 700) {
          return;
        }

        const action = apres;
        apres = null;
        this.jeu.son('page');
        page.ote();
        action();
      },
      ote: () => {
        element.classList.remove('la');
        this.pageOuverte = null;
        this.occupe = !this.bulle.hidden;
        setTimeout(() => element.remove(), 500);
      },
    });
    element.addEventListener('click', () => page.tourne());
    this.jeu.joueur?.lache();
    return page;
  }

  // ── Étal et tableau : ce qu'on peut prendre contre des deniers ──────────────
  /**
   * etalage : { titre, L: [{ dessin, nom, dit, prix, fait }], faire }. ok(i) : le rang choisi, ou
   * -1 si l'on repart.
   */
  etal(etalage, action) {
    const jeu = this.jeu;
    const enBourse = jeu.recit.partie.bourse;
    const debut = performance.now();
    const fin = (rang) => {
      if (this.etalOuvert !== etal || performance.now() - debut < 260) {
        return;
      }

      this.etalOuvert = null;
      etal.classList.remove('la');
      setTimeout(() => etal.remove(), 400);
      this.occupe = !this.bulle.hidden;
      jeu.son(rang < 0 ? 'page' : 'plume');
      action(rang);
    };

    const etal = (this.etalOuvert = creer(
      'section.folio.etal',
      {
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': etalage.titre,
        onclick: (evenement) => {
          if (evenement.target === etal) {
            fin(-1);
          }
        },
      },
      creer(
        'div.planches',
        creer('h2', etalage.titre),
        creer(
          'ul.affiches',
          etalage.L.map((article, rang) => {
            const manque = (article.prix || 0) - enBourse;
            return creer(
              'li' + (article.fait ? '.fait' : ''),
              affiche(article.dessin),
              creer(
                'div',
                creer('h3', article.nom),
                creer('p', typographie(article.dit)),
                article.fait
                  ? creer('p.sceau-fait', article.fait)
                  : manque > 0
                    ? creer(
                        'p.manque',
                        creer('span', denier(), creer('b', String(article.prix))),
                        `Il vous manque ${manque} ${manque > 1 ? 'deniers' : 'denier'}.`,
                      )
                    : creer(
                        'button.taillebois',
                        { type: 'button', onclick: () => fin(rang) },
                        etalage.faire,
                        creer('span.cout', denier(), creer('b', String(article.prix))),
                      ),
              ),
            );
          }),
        ),
        creer('button.partir', { type: 'button', onclick: () => fin(-1) }, 'Revenir au chantier'),
      ),
    ));
    etal.ferme = () => fin(-1);
    parId('pages').append(etal);
    this.occupe = true;
    jeu.joueur?.arrete();
    jeu.joueur?.lache();
    requestAnimationFrame(() => etal.classList.add('la'));
  }

  // ── Carnet ─────────────────────────────────────────────────────────────────
  carnet(onglet = 'dit') {
    const jeu = this.jeu;
    const recit = jeu.recit;
    const partie = recit.partie;
    if (this.etalOuvert || (this.occupe && !this.carnetOuvert)) {
      return;
    }

    this.jeu.joueur.arrete();
    this.jeu.joueur.lache();
    const pages = { dit: 'Appris', bati: 'L’ouvrage', regl: 'Réglages' };
    if (!this.carnetOuvert) {
      this.carnetOuvert = creer('section.folio.livre-ouvert', {
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': 'Carnet',
        onclick: (evenement) => {
          if (evenement.target === this.carnetOuvert) {
            this.fermeCarnet();
          }
        },
      });
      parId('pages').append(this.carnetOuvert);
      requestAnimationFrame(() => this.carnetOuvert?.classList.add('la'));
      this.occupe = true;
    }

    const element = creer('div.feuille');
    const corps = creer('div.corps');
    remplir(this.carnetOuvert, element);
    element.append(
      creer(
        'nav.signets',
        Object.entries(pages).map(([cle, nom]) =>
          creer(
            'button',
            {
              type: 'button',
              'aria-pressed': String(cle === onglet),
              onclick: () => {
                jeu.son('page');
                this.carnet(cle);
              },
            },
            nom,
          ),
        ),
      ),
      corps,
      creer(
        'button.fermer',
        { type: 'button', onclick: () => this.fermeCarnet() },
        'Fermer le carnet',
      ),
    );
    if (onglet === 'dit') {
      const liste = partie.su.map((cle) => recit.notes[cle]).filter(Boolean);
      if (recit.butCourant || this.texteTablette) {
        corps.append(
          creer(
            'p.afaire',
            creer('b', 'À faire'),
            ' ',
            recit.butCourant?.txt || this.texteTablette,
          ),
        );
      }

      remplir(
        corps,
        [...corps.childNodes],
        liste.length
          ? creer(
              'ul.notes',
              liste
                .slice()
                .reverse()
                .map((nom) => creer('li', creer('p', nom.t), creer('small', nom.q))),
            )
          : creer('p.vide', 'Rien encore. Ce que les gens vous apprendront viendra s’écrire ici.'),
      );
    } else if (onglet === 'bati') {
      const chapitre = recit.chapitres[partie.ch] || recit.chapitres[recit.chapitres.length - 1];
      remplir(
        corps,
        creer('p.rubrique', chapitre?.titre.rang),
        creer('h2', chapitre?.titre.nom),
        edifice(partie.works, jeu.monde.plan.D),
        creer('p.legende', 'À l’encre, ce qui est debout. En pointillé, ce qui reste à faire.'),
        partie.bourse > 0
          ? creer(
              'p.legende',
              `Dans votre bourse : ${partie.bourse} ${partie.bourse > 1 ? 'deniers' : 'denier'}.`,
            )
          : null,
        recit.chapitres[partie.ch]
          ? this.passeur(() => {
              this.fermeCarnet();
              recit.passeChapitre();
            })
          : null,
      );
    } else {
      const reglages = jeu.reglages.v;
      const curseur = (nom, cle) =>
        creer(
          'label.reglage',
          creer('span', nom),
          creer('input', {
            type: 'range',
            min: 0,
            max: 1,
            step: 0.05,
            value: reglages[cle],
            oninput: (evenement) => jeu.regle(cle, +evenement.target.value),
          }),
        );
      remplir(
        corps,
        curseur('Musique', 'musique'),
        curseur('Bruits', 'bruits'),
        creer(
          'p.modes',
          creer('b', matchMedia('(pointer: coarse)').matches ? 'Avec les doigts' : 'Au clavier'),
          ' ',
          matchMedia('(pointer: coarse)').matches
            ? 'Touchez le sol pour y aller, une personne pour lui parler. Glissez à droite pour regarder, à gauche pour marcher.'
            : 'ZQSD ou les flèches pour marcher, Maj pour presser le pas, la souris pour regarder, E pour agir, P pour passer l’étape, C pour ce carnet.',
        ),
        creer(
          'button.encre',
          {
            type: 'button',
            onclick: () => {
              this.fermeCarnet();
              jeu.quitter();
            },
          },
          'Revenir au titre',
        ),
      );
    }
  }

  fermeCarnet() {
    const carnet = this.carnetOuvert;
    if (!carnet) {
      return;
    }

    this.carnetOuvert = null;
    carnet.classList.remove('la');
    setTimeout(() => carnet.remove(), 400);
    this.occupe = !this.bulle.hidden;
    this.jeu.son('page');
  }
}
export { vignette, manicule, signe, fleuron, lettrine, edifice };
