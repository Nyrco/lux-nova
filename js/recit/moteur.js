// Le moteur du récit. Il déroule les chapitres scène après scène, fait parler les personnages,
// attend le joueur,
// lance les ouvrages payés et garde la partie. Les scènes elles-mêmes sont dans js/recit/ch/.

import * as THREE from 'three';
import { Acteur, GENS, vivant } from './acteurs.js';
import { Chose, Corde, porter } from './objets.js';
import { OEIL } from './marche.js';
import { Travail } from './travail.js';
import { TRAVAUX } from './travaux.js';
import { Eclats } from '../world/eclats.js';
import { GND } from '../world/terrain.js';
import { G } from '../gfx/pipeline.js';
import { POINTE, migre } from './etat.js';
import { etape, passe, reprend } from './passe.js';
import { clamp, damp, lerp } from '../core/util.js';
const { PI, sin, cos, abs, min, max, hypot, atan2, round } = Math;

/** Page de fin tant que le dernier chapitre n'est pas écrit. */
const SUITE = {
  titre: { rang: 'À suivre', nom: 'Le chantier', image: 'eglise' },
  texte:
    'La suite du chantier se prépare. Votre partie est gardée, elle reprendra ici. En attendant, l’église est à vous.',
};
const parler = (texte) =>
  'Parler ' + (texte.startsWith('Le ') ? 'au ' + texte.slice(3) : 'à ' + texte);

/** Les ouvrages dont un chapitre a besoin jusqu'à sa scène i (toutes, par défaut). */
const tout = (chapitre, i = 99) => [
  ...(chapitre.intro ? [] : POINTE),
  ...(chapitre.ouvrages || []),
  ...chapitre.scenes.slice(0, i + 1).flatMap((scene) => scene.ouvrages || []),
];

/** Gestes qui ne sont pas de l'ouvrage : regarder, toucher, écouter. */
const OISIF =
  /^(Toucher|Écouter|Regarder|Goûter|Prier|Ouvrir|Sonner|Tenir|Compter|Recompter|Plisser|Essayer|Donner|Cacher|Écoute|J’ai|S’|Se |Qui|Le |La |Merci|Une? )/;
/** Levée quand une scène est interrompue (on quitte, ou l'image doit être refaite). */
export class Fin extends Error {
  constructor() {
    super('scène interrompue');
    this.fin = true;
  }
}
/** Ce qui bougeait dans un coin de la scène quand on l'a quittée s'arrête sans rien dire. */
globalThis.addEventListener?.('unhandledrejection', (evenement) => {
  if (evenement.reason?.fin) {
    evenement.preventDefault();
  }
});

// Le fil du récit. Un chapitre est une suite de scènes ; une scène est une fonction asynchrone qui
// parle, attend, donne et
// demande. La partie est gardée au début de chaque scène et après chaque besoin réglé : on reprend
// là.
export class Recit {
  constructor(jeu, sauvegarde, chapitres, notes) {
    this.jeu = jeu;
    this.sauvegarde = sauvegarde;
    this.chapitres = chapitres;
    this.notes = notes;
    this.personnages = {};
    this.choses = [];
    this.tics = [];
    this.cibles = [];
    this.attentes = new Set();
    this.conditions = [];
    this.animations = [];
    this.tenu = null;
    this.horloge = 9;
    this.vitesseHeure = 0.0035;
    this.butCourant = null;
    this.face = null;
    this.masque = true;
    this.vecteurEssai = new THREE.Vector3();
    this.champVision = new THREE.Frustum();
    this.matriceVue = new THREE.Matrix4();
    this.sphereEssai = new THREE.Sphere(new THREE.Vector3(), 0.8);
    {
      const s = sauvegarde.s;
      const chapitre = chapitres[s.ch];
      if (s.bourse == null) {
        s.bourse = 0;
        const w = chapitre && (chapitre.scenes[s.sc] || chapitre).travail;
        if (w) {
          s.faits['t_' + w] = 1;
        } // partie d'avant les deniers : cet ouvrage-là est déjà fait
      }
    }

    migre(sauvegarde.s);
    this.snap = JSON.stringify(sauvegarde.s);
  }

  get monde() {
    return this.jeu.monde;
  }

  get joueur() {
    return this.jeu.joueur;
  }

  get ui() {
    return this.jeu.ui;
  }

  get partie() {
    return this.sauvegarde.s;
  }

  // ── Dérouler ───────────────────────────────────────────────────────────────
  /** Joue depuis l'endroit gardé jusqu'au bout. */
  async joue() {
    const tour = (this.tour = {});
    try {
      for (;;) {
        const chapitre = this.chapitres[this.partie.ch];
        if (!chapitre) {
          break;
        }

        const i = this.partie.sc;
        if (i >= chapitre.scenes.length && !this.doit(chapitre, i)) {
          this.partie.ch++;
          this.partie.sc = 0;
          continue;
        }

        await this.promesse((fini) => this.ui.voile(true, fini));
        this.masque = true;
        this.menage();
        const mot = i ? this.relais : null;
        const page = i
          ? mot && this.ui.page(null, mot)
          : this.ui.page(
              chapitre.titre,
              typeof chapitre.texte === 'function' ? chapitre.texte(this) : chapitre.texte,
            );
        this.relais = null;
        await this.jeu.respire();
        if (this.partie.refaire) {
          await this.jeu.rebatit(this.partie.refaire);
          if (tour !== this.tour) {
            return;
          }

          delete this.partie.refaire;
        }

        if (!this.doit(chapitre, i)) {
          await chapitre.scenes[i]?.fait?.(this);
        }

        await this.jeu.prepare(tout(chapitre, i));
        if (tour !== this.tour) {
          return;
        }

        this.monde.jourFixe = null;
        this.monde.force = null;
        this.branche();
        const w0 = this.doit(chapitre, i);
        const D0 = w0 && TRAVAUX[w0];
        if (w0) {
          if (D0.ouvrages) {
            await this.jeu.prepare(D0.ouvrages);
          }

          await D0.fait?.(this);
          this.dresse(w0);
        } else {
          chapitre.pose(this, i);
        }

        this.jeu.fige();
        this.joueur.releve();
        this.garde();
        if (page) {
          if (!i) {
            page.passe(() => this.passeChapitre());
          }

          await this.promesse((fini) => page.attend(fini));
        }

        this.masque = false;
        this.libere();
        this.ui.voile(false);
        for (let compte = 0; this.partie.sc < chapitre.scenes.length; this.partie.sc++, compte++) {
          const c = chapitre.scenes[this.partie.sc];
          if (c.si && !c.si(this)) {
            continue;
          }

          let w = null;
          for (let v; (v = this.doit(chapitre, this.partie.sc)); w = v) {
            await this.travaille(v, compte || w);
            if (tour !== this.tour) {
              return;
            }
          }

          if ((compte || w) && c.avant) {
            await this.saute(chapitre, c);
          }

          this.garde();
          this.libere();
          if (chapitre.intro && !this.partie.flags.passe && !c.travail) {
            this.ui.passer(() => this.sauteIntro(), 'Passer l’intro');
          } else {
            this.ui.passer(() => this.passeEtape());
          }

          this.sansPaie = c.gratuit || chapitre.gratuit ? 1 : 0;
          await (c.joue || c)(this);
          this.ui.passer(null);
          this.but(null);
          this.sansPaie = 0;
          if (tour !== this.tour) {
            return;
          }
        }

        for (let w; (w = this.doit(chapitre, this.partie.sc));) {
          await this.travaille(w, this.enPlace !== w);
          if (tour !== this.tour) {
            return;
          }
        }

        this.partie.ch++;
        this.partie.sc = 0;
        this.garde();
      }

      await this.finit();
    } catch (erreur) {
      if (!erreur?.fin) {
        console.error(erreur);
        this.jeu.panne?.(erreur);
      }
    }
  }

  /**
   * L'ouvrage que le joueur doit faire de ses mains avant la scène i (ou après la dernière), s'il
   * ne l'a pas déjà fait.
   */
  doit(chapitre, i) {
    const L = i < chapitre.scenes.length ? chapitre.scenes[i].travail : chapitre.travail;
    for (const w of [L || []].flat()) {
      if (TRAVAUX[w] && !this.partie.faits['t_' + w] && !(TRAVAUX[w].si && !TRAVAUX[w].si(this))) {
        return w;
      }
    }

    return null;
  }

  dresse(enPlace = this.doit(this.chapitres[this.partie.ch], this.partie.sc)) {
    this.enPlace = enPlace;
    this.echoppe = null;
    const ouvrage = TRAVAUX[enPlace];
    this.travailEnCours = new (ouvrage.classe || Travail)(this, enPlace, ouvrage);
    this.travailEnCours.pose();
    this.travailEnCours.affiche();
  }

  /** Le nom de quelqu'un, même s'il n'est pas encore là. */
  nomDe(id) {
    return GENS[id]?.nom || '';
  }

  /** Une tâche payée, d'un bout à l'autre. */
  async travaille(w, passe) {
    const ouvrage = TRAVAUX[w];
    if (passe || this.enPlace !== w) {
      await this.ellipse(ouvrage.avant ? ouvrage.avant(this) : null, async () => {
        if (ouvrage.ouvrages) {
          await this.jeu.prepare(ouvrage.ouvrages);
        }

        await ouvrage.fait?.(this);
        this.menage();
        this.branche();
        this.dresse(w);
      });
    }

    this.enPlace = null;
    this.garde();
    this.libere();
    this.ui.passer(() => this.passeEtape());
    await this.travailEnCours.joue();
    this.ui.passer(null);
    this.travailEnCours = null;
    this.partie.faits['t_' + w] = 1;
    this.partie.travail = null;
    this.garde();
  }

  /** Des deniers dans la bourse (ou qui en sortent). Une fois par geste achevé. */
  paie(n) {
    const s = this.partie;
    s.bourse = max(0, (s.bourse || 0) + n);
    this.ui.gain(n, s.bourse);
    this.jeu.son('pieces');
  }

  /**
   * Au bout des chapitres : une dernière page, puis on se promène dans ce qu'on a bâti, aussi
   * longtemps qu'on veut.
   */
  async finit() {
    const C = this.chapitres[this.chapitres.length - 1];
    const fin = C.fin || SUITE;
    await this.promesse((fini) => this.ui.voile(true, fini));
    this.masque = true;
    this.menage();
    const T = [typeof fin.texte === 'function' ? fin.texte(this) : fin.texte].flat();
    const page = this.ui.page(fin.titre, T[0]);
    await this.jeu.respire();
    await this.jeu.prepare(tout(C));
    this.monde.jourFixe = null;
    this.monde.force = null;
    this.branche();
    C.apres?.(this);
    this.jeu.fige();
    this.joueur.releve();
    this.garde();
    await this.promesse((fini) => page.attend(fini));
    for (const t of T.slice(1)) {
      const q = this.ui.page(t.titre || null, t.txt ?? t, t.petit);
      await this.promesse((fini) => q.attend(fini));
    }

    this.masque = false;
    this.libere();
    this.ui.voile(false);
    C.promenade?.(this);
    await this.promesse(() => {});
  }

  /** Quelqu'un à qui l'on parle quand on veut ; ses phrases reviennent à tour de rôle. */
  cause(id, liste) {
    const A = this.personnages[id];
    let compte = 0;
    const c = this.cible({
      qui: A,
      nom: parler(A.nom),
      ic: 'parle',
      fn: async () => {
        this.retire(c);
        A.halte();
        try {
          await this.dit(id, liste[compte++ % liste.length]);
          this.tait();
          this.cibles.push(c);
        } catch (erreur) {
          if (!erreur?.fin) {
            throw erreur;
          }
        }
      },
    });
    return c;
  }

  /** Retient l'état du chantier pour pouvoir reprendre ici. */
  garde() {
    this.snap = JSON.stringify(this.partie);
    this.jeu.garder();
  }

  /** Interrompt tout : les attentes en cours tombent. */
  arrete() {
    if (this.clin) {
      this.clin = 0;
      this.ui.bat(false);
    }

    this.tour = null;
    for (const q of [...this.attentes]) {
      q(new Fin());
    }

    this.attentes.clear();
    this.conditions = [];
    this.animations = [];
    this.cibles = [];
    this.butCourant = null;
    this.geste = null;
    this.mainsScene = null;
    this.signes = null;
    this.lieux = null;
    this.tics = [];
    this.travail = null;
    this.travailEnCours = null;
    this.enPlace = null;
    this.sansPaie = 0;
    this.solTouche = null;
    this.appuie = 0;
    this.echoppe = null;
    this.ui.efface();
  }

  /** Reprend la scène en cours depuis son début. */
  relance() {
    this.arrete();
    Object.assign(this.sauvegarde, { s: JSON.parse(this.snap) });
    this.sauvegarde.date();
    return this.joue();
  }

  /**
   * Passe l'introduction du chapitre : ce qu'elle aurait appris est écrit d'un coup, et l'on
   * reprend juste après.
   */
  sauteIntro() {
    const C = this.chapitres[this.partie.ch];
    if (!C?.intro) {
      return;
    }

    this.jeu.son('page');
    this.arrete();
    const donnees = JSON.parse(this.snap);
    C.intro(donnees);
    this.sauvegarde.s = donnees;
    this.sauvegarde.date();
    this.garde();
    return this.joue();
  }

  /**
   * Passe le chapitre : ses gens le finissent sans lui (passe.js), et l'on reprend au début du
   * suivant.
   */
  passeChapitre() {
    const C = this.chapitres[this.partie.ch];
    const w = this.travailEnCours;
    if (!C) {
      return;
    }

    this.jeu.son('page');
    this.arrete();
    this.sauvegarde.s = passe(reprend(this.snap, this.partie, !!w), C);
    this.sauvegarde.date();
    this.garde();
    return this.joue();
  }

  /**
   * Passe la seule étape en cours, un ouvrage payé ou une scène : ses gens la finissent sans lui,
   * et la suite arrive comme d'habitude, avec ses quelques mots.
   */
  passeEtape() {
    const chapitre = this.chapitres[this.partie.ch];
    const w = this.travailEnCours?.id || null;
    if (!chapitre || this.masque) {
      return;
    }

    this.jeu.son('page');
    this.arrete();
    const s = (this.sauvegarde.s = etape(reprend(this.snap, this.partie, !!w), chapitre, w));
    this.sauvegarde.date();
    const n = this.doit(chapitre, s.sc);
    const avant = (n ? TRAVAUX[n] : chapitre.scenes[s.sc])?.avant;
    this.relais = typeof avant === 'function' ? avant(this) : avant;
    this.garde();
    return this.joue();
  }

  /** Remet la foule du récit et ses crochets sur le monde courant. */
  branche() {
    this.joueur.moi = null;
    const habitants = this.monde.habitants;
    habitants.perso = Object.values(this.personnages);
    habitants.moi = (dt) => {
      if (this.jeu.etat !== 'jeu' || this.joueur.sansCorps) {
        return null;
      }

      this.porte(dt);
      return this.joueur.corps(dt);
    };

    habitants.vie = (point, dt) => {
      const position = this.monde.rendu.camera.position;
      const dx = point.x - position.x;
      const dz = point.z - position.z;
      if (dx * dx + dz * dz < 200) {
        vivant(point, dt, position.x, position.z, position.y);
      }
    };
  }

  /** Met le monde à jour avec l'état qu'on vient d'écrire, avant de poser gens et choses dessus. */
  pret() {
    this.jeu.fige();
  }

  menage() {
    this.oeuvre = 0;
    if (this.monde) {
      this.monde.pose = 1;
    }

    if (this.jeu.son_) {
      this.jeu.son_.notre = null;
    }

    G.uFeu.value.w = 0;
    for (const b of G.uBout.value) {
      b.w = 0;
    }

    for (const chose of this.choses) {
      chose.ote();
    }

    this.tics = [];
    this.sansGeste = 0;
    this.choses = [];
    this.tenu = null;
    this.personnages = {};
    this.joueur.porte = null;
    this.joueur.mains = null;
    this.joueur.relief = null;
    if (this.monde?.habitants) {
      this.monde.habitants.perso = [];
    }
  }

  /** Rend la main au joueur entre deux scènes. */
  libere() {
    this.oeuvre = 0;
    this.cibles = [];
    this.geste = null;
    this.mainsScene = null;
    this.but(null);
    this.face = null;
    this.joueur.defige();
    this.joueur.libreA = true;
    this.ui.ferme();
  }

  gens() {
    const liste = [];
    for (const cle in this.personnages) {
      const p = this.personnages[cle];
      if (p.p.fade > 0.4) {
        liste.push(p.p);
      }
    }

    const joueur = this.joueur;
    for (const p of this.monde.habitants.A) {
      if (p.fade > 0.5 && abs(p.x - joueur.x) < 2 && abs(p.z - joueur.z) < 2) {
        liste.push(p);
      }
    }

    return liste;
  }

  // ── Attendre ───────────────────────────────────────────────────────────────
  promesse(action) {
    const promesse = new Promise((action2, ko) => {
      const q = (e) => {
        this.attentes.delete(q);
        ko(e);
      };

      this.attentes.add(q);
      action((v) => {
        this.attentes.delete(q);
        action2(v);
      }, q);
    });
    promesse.catch(() => {}); // une attente que personne n'attend peut tomber sans bruit
    return promesse;
  }

  /** s secondes de jeu. */
  attend(s) {
    return this.promesse((fini) => this.animations.push({ t: 0, d: s, ok: fini }));
  }

  /** Mouvement réglé : f(k) reçoit 0..1. */
  anime(s, f, doux = true) {
    return this.promesse((fini) => this.animations.push({ t: 0, d: s, f, ok: fini, doux }));
  }

  /** Jusqu'à ce que f() soit vrai. */
  quand(f) {
    return this.promesse((fini) => this.conditions.push({ f, ok: fini }));
  }

  /** Jusqu'à ce que le joueur arrive près d'un endroit. */
  async pres(x, z, r, txt) {
    if (txt) {
      this.but(txt, [x, this.monde.habitants.ground(x, z) + 1.2, z]);
    }

    await this.quand(() => hypot(this.joueur.x - x, this.joueur.z - z) < r);
  }

  // ── Personnages ────────────────────────────────────────────────────────────
  /** Fait entrer quelqu'un (ou le retrouve). */
  qui(id, look) {
    let A = this.personnages[id];
    if (!A) {
      A = this.personnages[id] = new Acteur(this, id, look || id);
      this.monde.habitants.perso = Object.values(this.personnages);
    } else if (look && A.look !== look) {
      A.vetu(look);
    }

    A.look = look || A.look || id;
    return A;
  }

  /**
   * Des gens autour, sans nom : L = [[métier, x, z, vers, geste]…]. Ils regardent `vise` si on le
   * donne.
   */
  foule(liste, vise = null, k = 'f') {
    return liste.map(([role, x, z, a, g = 'repos', o = 0], i) => {
      const A = this.qui(k + i, role).pose(x, z, a, g, o);
      A.vise = vise;
      A.salue = 0;
      if (!vise && i % 3) {
        A.vu = 0;
      }

      return A;
    });
  }

  sort(id) {
    this.personnages[id]?.part();
  }

  /** Fait disparaître quelqu'un d'un coup, quand on ne le voit pas. */
  oublie(id) {
    const acteur = this.personnages[id];
    if (!acteur) {
      return;
    }

    acteur.p.fade = 0;
    acteur.part();
    delete this.personnages[id];
    this.monde.habitants.perso = Object.values(this.personnages);
  }

  /** Une réplique. Le joueur touche l'écran pour la suite. */
  async dit(id, txt, options = {}) {
    const acteur = this.personnages[id];
    if (!acteur) {
      throw new Error('absent : ' + id);
    }

    this.but(null);
    this.face = acteur;
    if (options.vise) {
      acteur.vise = options.vise;
    }

    if (options.humeur != null) {
      acteur.humeur = options.humeur;
    }

    const d = acteur.dist();
    if (options.montre) {
      this.joueur.regarde(...options.montre, 2.6, 3);
    } else if (!options.libre && !this.joueur.fixe) {
      this.joueur.regarde(acteur.x, acteur.tete - 0.1, acteur.z, 1.1, 5);
    }

    if (d > 5 && !options.loin && !this.joueur.fixe) {
      this.jeu.son('appel');
    }

    acteur.parle(0.35 + txt.length * 0.052);
    this.jeu.voix?.(acteur, txt);
    await this.promesse((fini, ko) => this.ui.dire(acteur.nom, txt, fini));
    acteur.dit = 0;
    if (options.vise) {
      acteur.vise = null;
    }

    if (options.humeur != null) {
      acteur.humeur = undefined;
    }

    this.jeu.voix?.(null);
  }

  /** Plusieurs répliques à la suite : dits(['oudart','…'], ['colin','…']). */
  async dits(...L) {
    for (const [a, t, o] of L) {
      await this.dit(a, t, o);
    }

    this.tait();
  }

  tait() {
    this.face = null;
    this.ui.ferme();
  }

  /**
   * Referme une bulle déjà lue ou une question déjà répondue ; ne touche pas à celle qui attend
   * encore le joueur.
   */
  clos() {
    const u = this.ui;
    if (!u.bulle.hidden && !u.apresParole && !u.choixOfferts) {
      this.tait();
    }
  }

  /** Question posée au joueur ; renvoie le rang de la réponse. */
  async choix(id, txt, L, options = {}) {
    const acteur = id && this.personnages[id];
    if (acteur) {
      this.face = acteur;
      if (!this.joueur.fixe) {
        this.joueur.regarde(acteur.x, acteur.tete - 0.1, acteur.z, 1.1, 5);
      }

      acteur.parle(0.3 + txt.length * 0.05);
      this.jeu.voix?.(acteur, txt);
    }

    const r = await this.promesse((fini) => this.ui.choix(acteur?.nom, txt, L, fini, options));
    if (acteur) {
      acteur.dit = 0;
    }

    this.tait();
    return r;
  }

  /** On entend quelqu'un appeler ; cela n'arrête pas le joueur. */
  crie(id, txt, s = 4) {
    const acteur = this.personnages[id];
    acteur.parle(0.3 + txt.length * 0.05);
    this.jeu.voix?.(acteur, txt);
    this.ui.appel(acteur.nom, txt, s);
  }

  // ── Le but et la manicule ──────────────────────────────────────────────────
  /**
   * Ce qu'il y a à faire, en une phrase, et l'endroit que la main montre. Un ouvrage fait de ses
   * mains (oeuvre) est payé quand il s'achève.
   */
  but(txt, ou = null) {
    if (this.oeuvre && txt !== this.butCourant?.txt) {
      this.oeuvre = 0;
      if (!this.sansPaie) {
        this.paie(2);
      }
    }

    this.butCourant = txt ? { txt, ou } : null;
    this.ui.tablette(txt);
  }

  lieu(o) {
    return !o
      ? null
      : o instanceof Acteur
        ? [o.x, o.tete + 0.34, o.z]
        : o instanceof Chose
          ? [o.x, o.y + 0.55, o.z]
          : typeof o === 'function'
            ? o()
            : o;
  }

  // ── Agir ───────────────────────────────────────────────────────────────────
  /** Propose une action : c = { qui | chose | ou, nom, ic, r, fn }. */
  cible(c) {
    this.clos();
    c.r ??= c.qui ? 2.1 : 1.8;
    this.cibles.push(c);
    return c;
  }

  retire(c) {
    const i = this.cibles.indexOf(c);
    if (i >= 0) {
      this.cibles.splice(i, 1);
    }
  }

  /** Attend qu'on vienne parler à quelqu'un. */
  rejoint(id, txt, nom) {
    const A = this.personnages[id];
    if (txt) {
      this.but(txt, A);
    }

    return this.promesse((action) => {
      const c = this.cible({
        qui: A,
        nom: nom || parler(A.nom),
        ic: 'parle',
        fn: () => {
          this.retire(c);
          this.but(null);
          A.halte();
          action();
        },
      });
    });
  }

  /** Attend un geste sur un objet ou un endroit. ou : [x,y,z] ou Chose. */
  agit(ou, nom, txt, { ic = 'main', r = 1.8, montre = true } = {}) {
    if (txt) {
      this.but(txt, montre ? ou : null);
    }

    return this.promesse((action) => {
      const c = this.cible({
        [ou instanceof Chose ? 'chose' : 'ou']: ou,
        nom,
        ic,
        r,
        fn: () => {
          this.retire(c);
          if (ic === 'pose') {
            this.oeuvre = 1;
          }

          action();
        },
      });
    });
  }

  /**
   * Choix par les actes : plusieurs gestes possibles, le premier fait l'emporte. L =
   * [{ou,nom,cle}…]
   */
  un(liste, txt, ou, { montre } = {}) {
    if (txt) {
      this.but(txt, ou ?? null);
    }

    if (montre) {
      this.lieux = liste.map((element) => element.qui || element.ou);
    }

    return this.promesse((action) => {
      const cs = liste.map((element) =>
        this.cible({
          [element.qui ? 'qui' : element.ou instanceof Chose ? 'chose' : 'ou']:
            element.qui || element.ou,
          nom: element.nom,
          ic: element.ic || 'main',
          r: element.r,
          si: element.si,
          fn: () => {
            this.lieux = null;
            for (const c of cs) {
              this.retire(c);
            }

            action(element.cle);
          },
        }),
      );
    });
  }

  chose(type, mat) {
    const chose = new Chose(this.monde, type, mat);
    this.choses.push(chose);
    return chose;
  }

  corde(r, n) {
    const corde = new Corde(this.monde, r, n);
    this.choses.push(corde);
    return corde;
  }

  jette(o) {
    if (this.tenu === o) {
      this.lache();
    }

    o.ote();
    const i = this.choses.indexOf(o);
    if (i >= 0) {
      this.choses.splice(i, 1);
    }
  }

  /** Prend une chose en main. */
  tient(tenu) {
    this.tenu = tenu;
    tenu.k = 0;
    tenu.montre(true);
    this.joueur.porte = tenu.tenue;
    this.jeu.son('prend');
  }

  lache() {
    this.tenu = null;
    this.joueur.porte = null;
    this.joueur.mains = null;
  }

  async prend(o, nom, txt) {
    await this.agit(o, nom, txt);
    this.but(null);
    this.tient(o);
  }

  /** Pose ce qu'on porte à l'endroit dit. */
  async depose(ou, nom, txt, { r = 1.9, a = 0, garde = true, dy = 0 } = {}) {
    await this.agit(ou, nom, txt, { ic: 'pose', r });
    this.but(null);
    const tenu = this.tenu;
    this.lache();
    if (tenu) {
      if (garde) {
        tenu.pose(ou[0], ou[1] + dy, ou[2], a);
      } else {
        this.jette(tenu);
      }
    }

    this.jeu.son('pose');
    return tenu;
  }

  porte(dt) {
    const joueur = this.joueur;
    const tenu = this.tenu;
    if (this.mainsScene) {
      joueur.mains = this.mainsScene(dt);
      return;
    }

    if (!tenu) {
      joueur.mains = null;
      return;
    }

    joueur.mains = porter(joueur, tenu, dt);
  }

  /** Fait monter un ouvrage jusqu'à p en s secondes, sous les yeux du joueur. */
  async monte(id, p, s = 6, o) {
    this.monde.echafaudages.nu = null;
    const w = this.sauvegarde.ouvrage(id, this.partie.works[id]?.p || 0.001, o);
    const p0 = w.p;
    await this.anime(s, (avancee) => {
      w.p = lerp(p0, p, avancee);
    });
    this.sauvegarde.ouvrage(id, p, o);
  }

  async creuse(id, d, s = 5) {
    const w = this.sauvegarde.ouvrage(id, this.partie.works[id]?.p || 0);
    const d0 = w.d;
    await this.anime(s, (avancee) => {
      w.d = lerp(d0, d, avancee);
    });
    w.d = d;
  }

  /** Retient quelque chose au carnet. */
  apprend(k) {
    if (this.partie.su.includes(k)) {
      return;
    }

    this.partie.su.push(k);
    this.ui.note(this.notes[k]);
    this.jeu.son('plume');
  }

  sait(k) {
    return this.partie.su.includes(k);
  }

  val(k, d) {
    this.partie.val[k] = (this.partie.val[k] || 0) + d;
  }

  /**
   * Le temps passe : l'image se voile, une page de chronique, puis la suite. f : ce qui change
   * pendant ce temps.
   */
  async ellipse(txt, f, { h = null, titre = null, clair = 0 } = {}) {
    this.but(null);
    this.cibles = [];
    this.ui.ferme();
    await this.promesse((fini) => this.ui.voile(true, fini, clair));
    this.masque = true;
    const page = txt || titre ? this.ui.page(titre, txt) : null;
    await this.jeu.respire();
    await f?.();
    this.monde.fx?.vide();
    if (h != null) {
      this.heure(h, true);
    }

    this.jeu.fige();
    this.joueur.releve();
    if (page) {
      await this.promesse((fini) => page.attend(fini));
    } else {
      await this.attend(0.3);
    }

    this.masque = false;
    await this.promesse((fini) => this.ui.voile(false, fini));
  }

  /**
   * Page de chronique entre deux scènes, quand le lieu ou la saison changent : c = { avant: texte,
   * ouvrages, fait, joue }.
   */
  async saute(chapitre, c) {
    await this.ellipse(typeof c.avant === 'function' ? c.avant(this) : c.avant, async () => {
      await c.fait?.(this);
      if (c.ouvrages) {
        await this.jeu.prepare(typeof c.ouvrages === 'function' ? c.ouvrages(this) : c.ouvrages);
      }

      this.menage();
      this.branche();
      chapitre.pose(this, this.partie.sc);
    });
  }

  heure(h, net) {
    this.horloge = h;
    if (net) {
      this.monde.heure = h;
    }

    this.monde.lock = h;
  }

  meteo(o, s = 1e6) {
    this.monde.force = o ? { t: s, net: this.masque, ...o } : null;
  }

  /**
   * Besoins des gens, dans l'ordre que veut le joueur. L = [{ k, qui, nom?, appel?, but, fait(R) }]
   * ; combien : nombre à régler avant la suite.
   */
  async besoins(k0, liste, { combien = liste.length, txt } = {}) {
    const faits = this.partie.faits;
    const reste = () =>
      liste.filter((element) => !faits[k0 + element.k] && (!element.si || element.si(this)));
    const n = () => liste.length - liste.filter((element) => !faits[k0 + element.k]).length;
    let der = null;
    while (n() < combien) {
      const R = reste();
      if (!R.length) {
        break;
      }

      const b = await this.promesse((action) => {
        const cs = R.map((element) => {
          const A = this.personnages[element.qui];
          return this.cible({
            qui: A,
            besoin: 1,
            nom: element.nom || parler(A.nom),
            ic: 'parle',
            fn: () => {
              for (const c of cs) {
                this.retire(c);
              }

              A.halte();
              action(element);
            },
          });
        });
        this.but(R.length > 1 ? txt || 'Des gens ont besoin de vous.' : R[0].but || txt, null);
        this.signes = R.map((element) => this.personnages[element.qui]);
        if (R[0].appel && der !== R[0].k) {
          der = R[0].k;
          this.crie(R[0].qui, R[0].appel);
        }
      });
      this.signes = null;
      this.but(null);
      await b.fait(this);
      faits[k0 + b.k] = 1;
      this.lache0();
      this.tait();
      this.garde();
    }

    this.signes = null;
  }

  lache0() {
    if (this.tenu) {
      this.jette(this.tenu);
    }

    this.mainsScene = null;
    this.joueur.defige();
  }

  // ── Chaque image ───────────────────────────────────────────────────────────
  voit(x, y, z) {
    const camera = this.monde.rendu.camera;
    this.matriceVue.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.champVision.setFromProjectionMatrix(this.matriceVue);
    this.sphereEssai.center.set(x, y, z);
    return this.champVision.intersectsSphere(this.sphereEssai);
  }

  centre(c) {
    return c.qui
      ? [c.qui.x, c.qui.y + 1.15 * c.qui.p.s, c.qui.z]
      : c.chose
        ? [c.chose.x, c.chose.y + 0.15, c.chose.z]
        : typeof c.ou === 'function'
          ? c.ou()
          : c.ou;
  }

  /** Avance les attentes, l'heure, la cible à portée. */
  maj(dt) {
    for (let i = 0; i < this.animations.length; i++) {
      const a = this.animations[i];
      a.t += dt;
      const k = clamp(a.t / max(1e-3, a.d));
      a.f?.(a.doux ? k * k * (3 - 2 * k) : k);
      if (k >= 1) {
        this.animations.splice(i--, 1);
        a.ok?.();
      }
    }

    for (let i = 0; i < this.conditions.length; i++) {
      if (this.conditions[i].f()) {
        const q = this.conditions.splice(i--, 1)[0];
        q.ok();
      }
    }

    this.horloge += this.vitesseHeure * dt;
    if (this.monde.lock != null) {
      this.monde.lock = this.horloge;
    }

    this.partie.joue += dt;
    for (const f of [...this.tics]) {
      f(dt);
    }

    if (this.eclatsPierre && !this.eclatsPierre.mort) {
      this.eclatsPierre.maj(dt);
    }

    this.vise();
    const u = this.ui;
    u.manicule(this.butCourant?.ou && !u.occupe ? this.lieu(this.butCourant.ou) : null, dt);
    {
      const signes = this.signes || this.lieux;
      u.signes(signes && !u.occupe ? signes.map((signe) => this.lieu(signe)) : null);
    }
  }

  /** Chose à refaire à chaque image ; renvoie de quoi l'arrêter. */
  chaque(f) {
    this.tics.push(f);
    return () => {
      const i = this.tics.indexOf(f);
      if (i >= 0) {
        this.tics.splice(i, 1);
      }
    };
  }

  /** Le doigt qui glisse sert au geste en cours, pas à regarder ni à marcher. */
  glisse() {
    return !!this.geste?.doigt;
  }

  /** Garde un objet fait à part (trait, fente…) pour l'enlever avec les autres. */
  suit(o) {
    this.choses.push(o);
    return o;
  }

  /**
   * Attend un coup donné : un doigt n'importe où, le sceau, ou la touche d'action. Tant qu'on reste
   * appuyé, le même geste se refait tout seul.
   */
  toc(nom, ic = 'frappe') {
    this.clos();
    return this.promesse((action) => {
      const f = () => {
        this.geste = null;
        this.meme = nom;
        if (!OISIF.test(nom)) {
          this.oeuvre = 1;
        }

        action();
      };

      const geste = (this.geste = { act: { nom, ic }, agis: f, touche: f });
      if (this.appuie && this.meme === nom && !this.marche() && !OISIF.test(nom)) {
        this.attend(0.02)
          .then(() => {
            if (this.geste === geste && this.appuie) {
              f();
            }
          })
          .catch(() => {});
      }
    });
  }

  /** Le joueur veut-il marcher ? */
  marche() {
    const joueur = this.joueur;
    return (
      (!!joueur.manche && hypot(joueur.manche.x, joueur.manche.y) > 0.16) ||
      ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown'].some((k) => joueur.touches.has(k))
    );
  }

  /** Des éclats qui sautent sous l'outil. */
  eclats(quoi, x, y, z, o) {
    if (!this.eclatsPierre || this.eclatsPierre.mort) {
      this.eclatsPierre = this.suit(new Eclats(this.monde));
    }

    this.eclatsPierre.jette(quoi, x, y, z, o);
  }

  /**
   * Geste tenu : f(dt, appuyé) à chaque image, jusqu'à ce qu'elle renvoie vrai. Un toucher bref
   * compte un petit moment.
   */
  tiens(nom, ic, action, options = {}) {
    this.clos();
    return this.promesse((fini) => {
      this.restePresse = 0;
      this.boutonTenu = false;
      const stop = this.chaque((dt) => {
        this.restePresse = this.boutonTenu ? 0.22 : max(0, this.restePresse - dt);
        if (action(dt, this.restePresse > 0)) {
          stop();
          this.geste = null;
          this.boutonTenu = false;
          if (!OISIF.test(nom)) {
            this.oeuvre = 1;
          }

          fini();
        }
      });
      this.geste = { act: { nom, ic, tenu: 1 }, agis: () => {}, touche: () => {}, ...options };
    });
  }

  presse(prb) {
    this.appuie = prb ? 1 : 0;
    if (!prb) {
      this.meme = null;
    }

    if (!this.geste?.act?.tenu) {
      this.boutonTenu = false;
      return;
    }

    this.boutonTenu = prb;
    if (prb) {
      this.restePresse = 0.22;
    }
  }

  /** Un doigt sur l'image. seul : seul le bouton compte, le doigt sert à regarder. */
  appui(x, y, b) {
    if (this.geste?.seul && matchMedia('(pointer: coarse)').matches) {
      return;
    }

    if (document.pointerLockElement) {
      this.bouton(b);
    } else {
      this.presse(b);
    }
  }

  /**
   * Le sceau, dès qu'on pose le doigt dessus : un coup d'outil part tout de suite. Le clic qui
   * arrive au relâchement ne compte plus.
   */
  bouton(b) {
    this.presse(b);
    clearTimeout(this.minuterieFace);
    if (!b) {
      this.minuterieFace = setTimeout(() => {
        this.deja = 0;
      }, 350);
      return;
    }

    this.deja = 0;
    if (this.ui.occupe) {
      return;
    }

    const geste = this.geste;
    if (geste ? !geste.act?.tenu && !geste.seul : this.travail?.direct?.(this.visee)) {
      this.deja = 1;
      this.agis();
    }
  }

  clic() {
    if (this.deja) {
      this.deja = 0;
      return;
    }

    this.agis();
  }

  /** Un battement de paupières : fn change le monde pendant qu'on ne voit rien. */
  async cligne(fn) {
    this.clin = 1;
    this.ui.bat(true);
    await this.attend(0.17);
    await fn?.();
    await this.attend(0.06);
    this.ui.bat(false);
    this.clin = 0;
  }

  /**
   * Choix par le geste : quelques boutons de bois en bas ; avec deux, on peut aussi toucher le côté
   * voulu. L = [{ nom, cle }]
   */
  parmi(liste, txt) {
    this.clos();
    if (txt) {
      this.but(txt);
    }

    return this.promesse((action) => {
      const fin = (c) => {
        this.geste = null;
        this.ui.rang(null);
        this.jeu.son('clic');
        action(c);
      };

      this.ui.rang(liste, fin);
      this.geste = {
        act: null,
        agis: () => {},
        touche: (x) => {
          if (liste.length === 2) {
            fin(liste[x < innerWidth / 2 ? 0 : 1].cle);
          }
        },
      };
    });
  }

  /** Une phrase d'aide qui reste jusqu'à ce que le geste soit fait. */
  async lecon(k, txt, nombre = 1) {
    const aides = this.ui.aides;
    const v = () => [k].flat().reduce((total, valeur) => total + (aides[valeur] || 0), 0);
    if (v() >= nombre) {
      return;
    }

    this.ui.lecon(txt);
    try {
      await this.quand(() => v() >= nombre);
      await this.attend(0.6);
    } catch {}

    this.ui.lecon(null);
  }

  vise() {
    const joueur = this.joueur;
    const ag = !!this.geste;
    if (ag !== this.agissait) {
      this.agissait = ag;
      this.ui.racine.classList.toggle('agit', ag);
    }

    if (ag) {
      this.visee = null;
      this.ui.action(this.ui.occupe ? null : this.geste.act || null, () => this.clic());
      return;
    }

    let visee = null;
    let bs = 9;
    if (!this.ui.occupe && !joueur.fixe) {
      const dir = joueur.dir;
      for (const cible of this.cibles) {
        if (cible.si && !cible.si()) {
          continue;
        }

        const p = this.centre(cible);
        const dx = p[0] - joueur.x;
        const dz = p[2] - joueur.z;
        const distance = hypot(dx, dz);
        if (distance > cible.r + 0.75) {
          continue;
        }

        const l = hypot(dir[0], dir[2]) || 1;
        const a =
          distance < 0.7
            ? 0
            : Math.acos(clamp((dx * dir[0] + dz * dir[2]) / (distance * l), -1, 1));
        const g = cible.large?.();
        if (a > 1.15 && !g) {
          continue;
        }

        const s = (g ? 0.2 : a * 1.3) + distance * 0.3;
        if (s < bs) {
          bs = s;
          visee = cible;
        }
      }
    }

    if (visee !== this.visee) {
      this.visee = visee;
    }

    this.ui.action(visee ? { nom: visee.nom, ic: visee.ic } : null, () => this.clic());
  }

  /** Bouton d'action, touche E, ou clic au centre. */
  agis() {
    if (this.ui.occupe) {
      return this.ui.suite();
    }

    if (this.geste) {
      return this.geste.agis?.();
    }

    const visee = this.visee;
    if (!visee) {
      return;
    }

    this.joueur.arrete();
    const p = this.centre(visee);
    this.joueur.regarde(p[0], visee.qui ? visee.qui.tete - 0.1 : p[1], p[2], 0.6, 6);
    this.visee = null;
    visee.fn();
  }

  /** Un doigt (ou un clic) sur l'image. */
  touche(x, y, type) {
    if (this.deja) {
      this.deja = 0;
      return;
    }

    if (this.geste?.touche) {
      return this.geste.touche(x, y);
    }

    if (this.ui.occupe) {
      return this.ui.suite();
    }

    const joueur = this.joueur;
    if (joueur.fixe) {
      return;
    }

    if (type === 'mouse') {
      if (document.pointerLockElement) {
        return this.agis();
      }
    }

    const camera = this.monde.rendu.camera;
    const w = innerWidth;
    const h = innerHeight;
    let visee = null;
    let bd = 1e9;
    for (const cible of this.cibles) {
      if (cible.si && !cible.si()) {
        continue;
      }

      const p = this.centre(cible);
      const v = this.vecteurEssai.set(...p);
      const d = v.distanceTo(camera.position);
      if (d > 90) {
        continue;
      }

      v.project(camera);
      if (v.z > 1) {
        continue;
      }

      const px = (v.x * 0.5 + 0.5) * w;
      const py = (0.5 - v.y * 0.5) * h;
      const r = max(
        46,
        ((cible.qui ? 1.0 : 0.5) / d / Math.tan((camera.fov * PI) / 360)) * h * 0.5,
      );
      const distance = hypot(x - px, (y - py) * (cible.qui ? 0.62 : 1));
      if (distance < r && distance / r + d * 0.004 < bd) {
        bd = distance / r + d * 0.004;
        visee = cible;
      }
    }

    if (!visee && this.butCourant?.ou && this.ui.surMain?.(x, y)) {
      const o = this.butCourant.ou;
      const p = this.lieu(o);
      const trouve = this.cibles.find(
        (cible) => cible.qui === o || cible.chose === o || cible.ou === o,
      );
      if (trouve) {
        visee = trouve;
      } else {
        joueur.vers(p[0], p[2]);
        this.ui.aide('toucher');
        return;
      }
    }

    if (visee) {
      const p = this.centre(visee);
      this.jeu.son('clic');
      if (hypot(p[0] - joueur.x, p[2] - joueur.z) <= visee.r + 0.5) {
        this.visee = visee;
        this.agis();
      } else {
        joueur.vers(p[0], p[2], {
          r: visee.r * 0.82,
          fin: () => {
            if (this.cibles.includes(visee)) {
              this.visee = visee;
              this.agis();
            }
          },
        });
        this.ui.aide('toucher');
      }

      return;
    }

    if (type === 'mouse') {
      joueur.saisit();
      if (!joueur.sansPrise) {
        return;
      }
    }

    const q = this.solVise(x, y);
    if (q && this.solTouche?.(q)) {
      this.ui.pas?.(x, y);
      this.ui.aide('toucher');
      return;
    }

    if (q && joueur.vers(q[0], q[1])) {
      this.ui.pas?.(x, y);
      this.ui.aide('toucher');
    }
  }

  /** Point du sol sous le doigt. */
  solVise(x, y) {
    const camera = this.monde.rendu.camera;
    const point = this.vecteurEssai
      .set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5)
      .unproject(camera)
      .sub(camera.position)
      .normalize();
    const position = camera.position;
    const joueur = this.joueur;
    if (point.y > -0.012) {
      if (point.y > 0.25) {
        return null;
      }

      const l = 26;
      return joueur.abord(position.x + point.x * l, position.z + point.z * l, 0, 9);
    }

    let t = 0;
    let g = 0;
    for (let i = 0; i < 90; i++) {
      t += max(0.12, (position.y + point.y * t - g) * 0.5);
      const X = position.x + point.x * t;
      const Z = position.z + point.z * t;
      g = joueur.hauteur(X, Z);
      if (position.y + point.y * t <= g + 0.03) {
        break;
      }

      if (t > 70) {
        break;
      }
    }

    t = min(t, 45);
    return [position.x + point.x * t, position.z + point.z * t];
  }
}
