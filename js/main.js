// Le départ du jeu : ce fichier est lu en premier. Il ouvre la page de titre, choisit la finesse de
// l'image,
// charge la partie, puis fait tourner la boucle : à chaque image, on avance le monde, le récit et
// le joueur, puis on dessine.

import { Monde } from './game/monde.js';
import { reglages, nuage, mesure, recits } from './game/sauve.js';
import { G } from './gfx/pipeline.js';
import { creer, remplir, ecrire, polices, calme } from './ui/dom.js';
import { Parchemin, matieres } from './ui/parchemin.js';
import { Etat, neuf } from './recit/etat.js';
import { Marche } from './recit/marche.js';
import { Recit } from './recit/moteur.js';
import { CHAPITRES, NOTES } from './recit/chapitres.js';
import { Son } from './audio/son.js';
import { clamp } from './core/util.js';
import { reseau } from './core/reseau.js';
const { min, max, round } = Math;
const $id = (i) => document.getElementById(i);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Finesses d'image, de la plus riche à la plus sobre. Après une coupure on descend d'un cran, et on
 * s'en souvient.
 */
const CRANS = ['haute', 'moyenne', 'basse', 'legere', 'minime'];
/** Ce que l'appareil sait faire. Un seul contexte d'essai, rendu aussitôt. */
const puce = (() => {
  const o = { ok: false, nom: '' };
  try {
    const toile = document.createElement('canvas').getContext('webgl2');
    if (toile) {
      o.ok = true;
      const e = toile.getExtension('WEBGL_debug_renderer_info');
      o.nom = String(toile.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : toile.RENDERER));
      o.tex = toile.getParameter(toile.MAX_TEXTURE_SIZE);
      o.unites = toile.getParameter(toile.MAX_TEXTURE_IMAGE_UNITS);
      toile.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {}

  return o;
})();
const mobile = () =>
  matchMedia('(pointer: coarse)').matches && min(screen.width, screen.height) < 900;

/**
 * Choisit une finesse d'image selon l'appareil. Un téléphone partage sa mémoire graphique avec
 * l'application qui montre la page : il reçoit toujours une version légère.
 */
function qualite() {
  const u = new URLSearchParams(location.search).get('q');
  if (u) {
    return u;
  }

  const nom = puce.nom;
  const mem = navigator.deviceMemory || 8;
  let q = reglages.v.qualite;
  if (!q) {
    q = mobile()
      ? 'legere'
      : /swiftshader|llvmpipe|software|basic render/i.test(nom)
        ? 'basse'
        : /intel/i.test(nom) && !/arc/i.test(nom)
          ? 'moyenne'
          : mem < 4
            ? 'basse'
            : 'haute';
  }

  const palier = reglages.v.palier;
  return palier && CRANS.indexOf(palier) > CRANS.indexOf(q) ? palier : q;
}

class Jeu {
  constructor() {
    this.etat = 'charge';
    this.temps = 0;
    this.qnom = qualite();
    this.surOrdinateur = !mobile();
    this.v = 1;
    this.reglages = reglages;
  }

  async demarre(chaud) {
    if (!puce.ok) {
      ecrire(
        $id('etape'),
        'Ce navigateur ne sait pas afficher la 3D (WebGL 2). Essayez avec une version récente de Chrome, Firefox, Safari ou Edge.',
      );
      return;
    }

    matieres();
    const pol = polices();
    const fait = document.querySelector('#charge .fait');
    const avance = (f) => {
      fait.style.strokeDashoffset = 100 - 100 * f;
    };

    const promesse = nuage.ouvre();
    this.son_ = new Son(reglages.v);
    this.ui = new Parchemin(this);
    this.joueur = new Marche(this);
    const garde = (this.garde = chaud?.s ? { s: chaud.s } : recits.charge());
    this.sauvegarde = new Etat(garde ? garde.s : neuf());
    await this.moteur(this.sauvegarde.s.par, (f, t) => {
      avance(f);
      if (t) {
        ecrire($id('etape'), t);
      }
    });
    await pol;
    this.ecouteurs();
    window.claude?.hot?.snapshot?.(() => (this.recit ? { s: JSON.parse(this.recit.snap) } : {}));
    this.titre();
    $id('charge').classList.add('parti');
    setTimeout(() => $id('charge').remove(), 1000);
    requestAnimationFrame((t) => this.boucle(t));
    window.__ready = true;
    if (chaud?.s) {
      this.entre(false);
    } else {
      promesse.then((neuf_) => {
        if (neuf_ && this.etat === 'titre' && !this.part) {
          this.garde = recits.charge();
          if (this.garde) {
            this.titre();
          }
        }
      });
    }
  }

  ecouteurs() {
    addEventListener('resize', () => {
      if (!this.eteint && !this.renait) {
        this.monde.resize();
        this.champ();
      }
    });
    addEventListener('pointerdown', () => this.son_.reveille(), { capture: true });
    addEventListener('keydown', () => this.son_.reveille(), { capture: true });
    document.addEventListener('visibilitychange', () => {
      clearTimeout(this.minuterieVue);
      if (document.hidden) {
        this.garder(true);
        this.son_.dort(true);
        this.minuterieVue = setTimeout(() => {
          if (document.hidden) {
            this.eteindre();
          }
        }, 60000);
      } else {
        this.derniereImage = 0;
        this.son_.dort(false);
        this.rallumer();
      }
    });
    addEventListener('pagehide', () => {
      this.garder(true);
      this.eteindre();
    });
    addEventListener('pageshow', () => this.rallumer());
  }

  // ── Moteur graphique : l'allumer, le rendre, le rallumer ────────────────────
  /**
   * Monte le monde sur une toile neuve. Si la carte graphique lâche pendant le chargement, on
   * recommence un cran plus bas.
   */
  async moteur(par, pas) {
    for (let n = 0; ; n++) {
      const v = $id('c');
      const toileM = v.cloneNode(false);
      v.replaceWith(toileM);
      this.perdu = false;
      toileM.addEventListener('webglcontextlost', (evenement) => {
        evenement.preventDefault();
        this.coupure(toileM);
      });
      this.joueur.ecoute(toileM);
      try {
        this.monde = new Monde(toileM, this.qnom);
        this.toileM = toileM;
        await this.monde.init({ ...par }, pas);
        this.monde.cameraLibre.enabled = false;
        this.monde.rendu.camera.near = 0.12;
        this.champ();
        if (!this.perdu) {
          this.eteint = false;
          this.joueur.cache.clear();
          return;
        }
      } catch (erreur) {
        if (n > 2 || (!this.perdu && this.monde?.toile === toileM)) {
          throw erreur;
        }
      }

      this.monde?.eteint();
      if (n > 2) {
        throw new Error('la carte graphique de cet appareil refuse l’image.');
      }

      this.descendre();
      await pause(500);
    }
  }

  descendre() {
    const i = CRANS.indexOf(this.qnom);
    this.qnom = CRANS[min(CRANS.length - 1, mobile() ? max(3, i + 1) : i + 1)];
    reglages.set('palier', this.qnom);
  }

  /**
   * L'appareil vient de reprendre la carte graphique : l'image est perdue. On garde la partie et on
   * redessine, plus léger.
   */
  coupure(c) {
    if (this.eteint || this.perdu || c !== $id('c')) {
      return;
    }

    this.perdu = true;
    mesure.perte({ q: this.qnom, etat: this.etat, s: round(performance.now() / 1000) });
    if (this.etat === 'charge') {
      return;
    }

    this.garder(true);
    this.descendre();
    this.renaitre('L’image s’est interrompue. On la redessine, plus légère.');
  }

  /**
   * Rend la mémoire graphique quand on quitte le jeu ; sans cela c'est l'application autour qui
   * peut tomber.
   */
  eteindre() {
    if (this.eteint || !this.monde || this.etat === 'charge') {
      return;
    }

    this.eteint = true;
    this.arret = true;
    this.monde.eteint();
  }

  rallumer() {
    if (this.eteint && !this.renait && !document.hidden) {
      this.renaitre('On rouvre le chantier.');
    }
  }

  async renaitre(txt) {
    if (this.renait) {
      return;
    }

    this.renait = true;
    this.arret = true;
    const element = $id('attente');
    const p = element.querySelector('p');
    ecrire(p, txt);
    remplir(element.querySelector('div'));
    element.hidden = false;
    this.joueur.lache();
    this.recit?.arrete();
    this.ui.fermeCarnet();
    if (this.recit) {
      this.sauvegarde.s = JSON.parse(this.recit.snap);
      this.sauvegarde.date();
    }

    this.monde.eteint();
    await pause(120);
    try {
      await this.moteur(this.sauvegarde.s.par, (f, t) => {
        if (t) {
          ecrire(p, t);
        }
      });
      element.hidden = true;
      this.renait = false;
      this.arret = false;
      this.derniereImage = 0;
      if (this.recit) {
        this.fige();
        this.recit.joue();
      } else {
        this.titre();
      }

      if (this.eteint) {
        this.rallumer();
      }
    } catch (erreur) {
      console.error(erreur);
      this.renait = false;
      ecrire(
        p,
        'L’appareil a coupé l’image. Votre partie est gardée. Fermez les autres applications, puis touchez le bouton.',
      );
      const bouton = creer(
        'button.taillebois',
        { type: 'button', onclick: () => this.renaitre('On rouvre le chantier.') },
        'Réessayer',
      );
      remplir(element.querySelector('div'), bouton);
      bouton.focus();
    }
  }

  /** Champ de vision d'un homme qui marche. */
  champ() {
    const camera = this.monde.rendu.camera;
    const a = innerWidth / innerHeight;
    camera.fov = a >= 1 ? 60 : a > 0.62 ? 72 : 80;
    this.monde.fov0 = camera.fov + 1;
    camera.updateProjectionMatrix();
  }

  // ── Titre ──────────────────────────────────────────────────────────────────
  titre() {
    this.etat = 'titre';
    this.part = false;
    const monde = this.monde;
    const sauvegarde = this.sauvegarde;
    const garde = this.garde;
    this.ui.montre(false);
    $id('titre')?.remove();
    this.fige();
    const dims = monde.plan.D;
    const bati = (monde.avancements['ch-murs'] || 0) > 0.3;
    monde.lock = monde.heure = 6.62;
    monde.jourFixe = 118;
    const p = bati ? [-6, 30, dims.xC * 0.7, 9, 0] : [22, 10, -26, 6, -1];
    this.vt = p;
    this.joueur.niveau = null;
    const court = (t) =>
      creer('button.autre', { type: 'button', onclick: () => this.entre(true, true) }, t);
    const element = creer(
      'section#titre',
      creer('h1', 'Lux Nova'),
      creer(
        'div.seuil',
        creer(
          'p',
          garde
            ? CHAPITRES[garde.s.ch]
              ? `${CHAPITRES[garde.s.ch].titre.rang} : ${CHAPITRES[garde.s.ch].titre.nom}`
              : CHAPITRES.at(-1).fin?.seuil || 'La cathédrale est debout.'
            : 'En 1163, on vous confie une cathédrale. Il n’y a encore qu’un pré.',
        ),
        creer(
          'button.taillebois.entrer',
          { type: 'button', onclick: () => this.entre(false) },
          garde ? 'Reprendre le chantier' : 'Entrer sur le chantier',
        ),
        garde
          ? creer(
              'button.autre',
              {
                type: 'button',
                onclick: (e) => {
                  if (e.target.dataset.sur) {
                    this.entre(true);
                  } else {
                    e.target.dataset.sur = 1;
                    ecrire(e.target, 'Oui, depuis le premier jour');
                    e.target.after(court('Oui, mais en passant l’intro'));
                  }
                },
              },
              'Recommencer depuis le début',
            )
          : court('Passer l’intro et creuser'),
      ),
    );
    document.body.append(element);
    if (matchMedia('(pointer: fine)').matches) {
      element.querySelector('.entrer').focus({ preventScroll: true, focusVisible: false });
    }
  }

  /** neuve : une partie neuve ; court : sans l'introduction, bêche en main. */
  async entre(neuve, court) {
    if (this.part) {
      return;
    }

    this.part = true;
    this.son('page');
    this.ui.voile(true);
    await pause(calme() ? 60 : 720);
    $id('titre')?.remove();
    if (neuve || !this.garde) {
      this.sauvegarde.s = neuf();
    }

    if (court) {
      CHAPITRES[0].intro(this.sauvegarde.s);
    }

    this.sauvegarde.date();
    this.monde.jourFixe = null;
    this.etat = 'jeu';
    this.ui.montre(true);
    this.joueur.actif = true;
    const recit = (this.recit = new Recit(this, this.sauvegarde, CHAPITRES, NOTES));
    recit.joue();
  }

  async quitter() {
    this.garder(true);
    this.ui.voile(true);
    await pause(700);
    this.recit?.arrete();
    this.recit?.menage();
    this.sauvegarde.s = JSON.parse(this.recit.snap);
    this.recit = null;
    this.joueur.actif = false;
    this.joueur.fixe = null;
    this.monde.habitants.moi = this.monde.habitants.vie = null;
    this.garde = recits.charge();
    this.titre();
    this.ui.voile(false);
  }

  /** Bâtit ce qu'il faut pour un chapitre (l'écran est voilé). */
  async prepare(ids) {
    const monde = this.monde;
    const manque = ids.filter((i) => !monde.batiment.by[i]);
    if (!manque.length) {
      return;
    }

    const element = $id('attente');
    ecrire(element.querySelector('p'), 'On taille les pierres.');
    remplir(element.querySelector('div'));
    const t = setTimeout(() => {
      element.hidden = false;
    }, 700);
    this.arret = true;
    await monde.etend(manque);
    this.sauvegarde.s.par.ouvrages = [
      ...new Set([...(this.sauvegarde.s.par.ouvrages || []), ...ids]),
    ];
    this.joueur.cache.clear();
    clearTimeout(t);
    element.hidden = true;
    this.arret = false;
    this.derniereImage = 0;
  }

  /** Refait l'édifice quand le maître en change les mesures (l'écran est voilé). */
  async rebatit(par) {
    const s = this.sauvegarde.s;
    Object.assign(s.par, par);
    this.arret = true;
    await this.monde.batir({ ...s.par });
    this.joueur.cache.clear();
    this.arret = false;
    this.derniereImage = 0;
  }

  /** Met le monde d'accord avec l'état, d'un coup. */
  fige() {
    const monde = this.monde;
    const sauvegarde = this.sauvegarde;
    for (let i = 0; i < 14; i++) {
      monde.ciel(0.25, sauvegarde, 1);
    }

    monde.chantier(0.05, sauvegarde, 1, true);
    if (monde.rendu.q.leger) {
      monde.batiment.serre();
    }

    monde.lod(true);
    this.net = 3;
  }

  respire() {
    return new Promise((r) => setTimeout(r, 30));
  }

  garder(vite) {
    if (this.recit) {
      recits.garde(this.recit.snap, vite);
    }
  }

  panne(e) {
    const element = $id('attente');
    ecrire(
      element.querySelector('p'),
      'Quelque chose s’est mal passé dans cette scène. On la reprend.',
    );
    remplir(
      element.querySelector('div'),
      creer(
        'button.taillebois',
        {
          type: 'button',
          onclick: () => {
            element.hidden = true;
            this.recit.relance();
          },
        },
        'Reprendre la scène',
      ),
    );
    element.hidden = false;
    mesure.note({ panne: String(e?.stack || e).slice(0, 400) });
  }

  // ── Son ────────────────────────────────────────────────────────────────────
  get partie() {
    return this.etat === 'jeu';
  }

  son(n, P) {
    this.son_.joue(n, P);
  }

  voix(A, txt) {
    this.son_.parole?.(A, txt);
  }

  regle(k, v) {
    reglages.set(k, v);
    this.son_.regle({ [k]: v });
  }

  // ── Boucle ─────────────────────────────────────────────────────────────────
  /**
   * Sur ordinateur, au moins 12,9 ms entre deux images : 60 par seconde sur un écran de 60, 120 ou
   * 240 Hz, 72 sur 144, 55 sur 165. Sans cela, la carte graphique tourne à fond pour rien, chauffe
   * et grésille.
   */
  boucle(t) {
    requestAnimationFrame((t) => this.boucle(t));
    if (this.arret) {
      this.derniereImage = 0;
      return;
    }

    if (!this.derniereImage) {
      this.derniereImage = t;
      return;
    }

    const br = (t - this.derniereImage) / 1000;
    if (br < 0.0129 && this.surOrdinateur) {
      this.saut = (this.saut || 0) + 1;
      return;
    }

    this.derniereImage = t;
    if (br > 2) {
      return;
    }

    this.image(min(0.1, br));
    this.regle_(br);
  }

  image(dt) {
    const monde = this.monde;
    const sauvegarde = this.sauvegarde;
    const jeu = this.etat === 'jeu';
    this.temps += dt;
    monde.ciel(dt, sauvegarde, 1);
    if (jeu) {
      this.recit.maj(dt);
      this.joueur.maj(dt);
    } else {
      const [x, z, tx, ty, tz] = this.vt;
      const camera = monde.rendu.camera;
      const y = monde.habitants.ground(x, z) + 1.64;
      const b = Math.sin(this.temps * 0.1) * 0.7;
      camera.position.set(x + b, y, z);
      camera.lookAt(tx, ty, tz);
      camera.updateMatrixWorld();
      const cam = monde.cameraLibre;
      cam.c.x = cam.g.x = x;
      cam.c.y = cam.g.y = y;
      cam.c.z = cam.g.z = z;
      cam.c.d = 12;
      this.joueur.x = x;
      this.joueur.z = z;
      this.joueur.y = y - 1.64;
      this.joueur.cap = Math.atan2(-(tx - x), -(tz - z));
    }

    monde.chantier(dt, sauvegarde, 1);
    monde.focus(this.joueur.foyer());
    if (this.net) {
      this.net--;
      if (!this.net) {
        monde.rendu.settle(1);
      }
    }

    monde.render(dt);
    this.son_.maj(dt, this);
  }

  /** Note de temps en temps comment l'appareil s'en sort. */
  releve() {
    const i = this.monde.rendu.renderer.info;
    mesure.note({
      puce: puce.nom,
      tex: puce.tex,
      unites: puce.unites,
      memoire: navigator.deviceMemory || 0,
      coeurs: navigator.hardwareConcurrency || 0,
      ecran: [innerWidth, innerHeight, round(devicePixelRatio * 100) / 100],
      q: this.qnom,
      etat: this.etat,
      ch: this.sauvegarde.s.ch,
      sc: this.sauvegarde.s.sc,
      ms: round(this.msParImage || 0),
      res: round(this.monde.rendu.resScale * 100) / 100,
      dessins: i.render.calls,
      tri: round(i.render.triangles / 1000),
      min: round(performance.now() / 60000),
    });
  }

  /** Résolution dynamique : garde l'image fluide. */
  regle_(br) {
    if ((this.tm = (this.tm || 0) + br) > (this.releves ? 60 : 12)) {
      this.tm = 0;
      this.releves = 1;
      this.releve();
    }

    const fps = this.cadence || (this.cadence = { n: 0, t: 0, a: 0 });
    if (br > 0.5) {
      return;
    }

    fps.n++;
    fps.t += br;
    if (fps.t < 1.2) {
      return;
    }

    const ms = (fps.t / fps.n) * 1000;
    const aise = ms < 17.6 || this.saut > fps.n * 0.8;
    fps.n = fps.t = this.saut = 0;
    this.msParImage = ms;
    const rendu = this.monde.rendu;
    let resScale = rendu.resScale;
    if (
      this.qnom === 'legere' &&
      !this.monde.fin &&
      resScale === 1 &&
      devicePixelRatio > 1.6 &&
      !reglages.v.palier &&
      (navigator.deviceMemory || 0) >= 6
    ) {
      this.imagesVives = ms < 11.5 ? (this.imagesVives || 0) + 1 : 0;
      if (this.imagesVives > 7) {
        this.imagesVives = 0;
        this.monde.affine();
        this.champ();
        fps.a = 0;
        return;
      }
    }

    if (ms > 26 && resScale > 0.5) {
      resScale = max(0.5, resScale * (ms > 40 ? 0.82 : 0.92));
    } else if (aise && resScale < 1 && ++fps.a > 5) {
      resScale = min(1, resScale * 1.05);
      fps.a = 0;
    }

    if (resScale !== rendu.resScale) {
      rendu.resScale = resScale;
      rendu.applyScale();
      fps.a = 0;
      const herbe = this.monde.herbe;
      herbe?.regle(herbe.plein * max(0.4, resScale));
    }
  }
}

/**
 * Le réseau a coupé pendant qu'on charge : on le dit là où le joueur regarde, avec de quoi
 * réessayer.
 */
reseau.dit = (encore) => {
  document.querySelector('.coupure')?.remove();
  const o = $id('charge') || $id('attente');
  if (encore && o) {
    o.append(
      creer(
        'div.coupure',
        creer('p', 'Le réseau ne répond plus. Le chantier attend qu’il revienne.'),
        creer('button.taillebois', { type: 'button', onclick: encore }, 'Réessayer'),
      ),
    );
  }
};

const jeu = (window.jeu = new Jeu());
window.panne?.(null);
let parti = 0;
const ouvrir = (d) => {
  if (parti++) {
    return;
  }

  jeu.demarre(d || {}).catch((erreur) => {
    console.error(erreur);
    reseau.dit(null);
    window.panne?.('Le chantier n’a pas pu ouvrir. Votre partie est gardée.');
  });
};

const chaud = window.claude?.hot;
if (chaud?.ready) {
  chaud.ready(ouvrir);
  setTimeout(ouvrir, 5000);
} else {
  ouvrir(chaud?.data);
}
