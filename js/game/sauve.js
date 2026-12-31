// Sauvegardes. Chaque chantier a sa fiche dans le navigateur ; si la page a droit à une base, le
// joueur y garde aussi une copie
// privée, qui le suit d'un appareil à l'autre. Tout échec est silencieux : le jeu continue.
const PRE = 'luxnova.chantier.';
const REG = 'luxnova.reglages';
const MAXI = 20;
const lit = (k) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};

const ecrit = (k, v) => {
  try {
    if (v == null) {
      localStorage.removeItem(k);
    } else {
      localStorage.setItem(k, v);
    }

    return true;
  } catch {
    return false;
  }
};

const lire = (t) => {
  try {
    return JSON.parse(t);
  } catch {
    return null;
  }
};

const bonne = (o) => !!(o && o.s && o.s.v === 1 && o.s.works && o.s.par);
export const reglages = (() => {
  const o = lire(lit(REG) || '{}') || {};
  return {
    v: { musique: 0.7, bruits: 0.8, conseil: 1, ...o },
    set(k, v) {
      this.v[k] = v;
      ecrit(REG, JSON.stringify(this.v));
    },
  };
})();

/** Tous les chantiers gardés, le dernier joué en tête. */
export function chantiers() {
  const liste = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k.startsWith(PRE)) {
        continue;
      }

      const o = lire(lit(k));
      if (bonne(o)) {
        liste.push(o);
      }
    }
  } catch {}

  return liste.sort((premier, second) => second.le - premier.le);
}

export const charger = () => chantiers()[0] || null;
const cle = (o) => String(o.s.seed);
const range = (o) => {
  if (ecrit(PRE + cle(o), JSON.stringify(o))) {
    return true;
  }

  const liste = chantiers().filter((x) => cle(x) !== cle(o));
  while (liste.length) {
    ecrit(PRE + cle(liste.pop()), null);
    if (ecrit(PRE + cle(o), JSON.stringify(o))) {
      return true;
    }
  }

  return false;
};

/** Garde le chantier. vite : ne pas attendre pour la copie en ligne (on quitte la page). */
export function sauver(S, vite = false) {
  const s = S.s;
  const o = { v: 1, le: Date.now(), bati: Math.round(S.avancement() * 100), s };
  range(o);
  for (const x of chantiers().slice(MAXI)) {
    ecrit(PRE + cle(x), null);
  }

  nuage.pose(o, vite);
}

export function oublier(o) {
  if (!o) {
    return;
  }

  ecrit(PRE + cle(o), null);
  nuage.efface(cle(o));
}

/**
 * État de l'affichage sur cet appareil (puce graphique, finesse retenue, coupures). Gardé dans
 * l'espace privé du joueur : c'est ce qui permet de réparer un défaut qu'on ne voit que chez lui.
 */
export const mesure = {
  d: lire(lit('luxnova.mesure')) || { v: 2, pertes: [] },
  note(k) {
    Object.assign(this.d, k, { v: 2, le: Date.now() });
    ecrit('luxnova.mesure', JSON.stringify(this.d));
    nuage.mesure(this.d);
  },
  perte(p) {
    this.note({ pertes: [...(this.d.pertes || []), { le: Date.now(), ...p }].slice(-12) });
  },
};

const attendre = (p, ms) =>
  Promise.race([p, new Promise((_, action) => setTimeout(() => action(new Error('délai')), ms))]);
export const nuage = {
  col: null,
  file: new Map(),
  occupe: false,
  fait: 0,
  /**
   * Relie la page à l'espace privé du joueur et réunit les deux jeux de fiches. Renvoie vrai si la
   * liste locale a changé.
   */
  async ouvre() {
    const claude = globalThis.claude;
    if (!claude?.use) {
      return false;
    }

    try {
      const [db, qui] = await Promise.all([claude.use('db'), claude.use('user')]);
      const id = db && (await qui?.id?.());
      if (!id) {
        return false;
      }

      const col = db.collection(`data/users/${id}`);
      const q = await attendre(col.limit(60).get(), 12000);
      const table = new Map();
      let neuf = false;
      this.col = col;
      for (const d of q.docs) {
        const x = d.data();
        if (d.id === 'recit' && x?.v === 3) {
          const moi = lire(lit(RECIT));
          const s = lire(x.partie);
          if (s?.v === 3 && !(moi?.le >= x.le)) {
            ecrit(RECIT, JSON.stringify({ v: 3, le: x.le, s }));
            neuf = true;
          }

          continue;
        }

        if (!x || x.v !== 1) {
          continue;
        }

        table.set(d.id, x);
        const moi = lire(lit(PRE + d.id.slice(1)));
        if (x.efface) {
          if (moi && moi.le <= x.le) {
            ecrit(PRE + d.id.slice(1), null);
            neuf = true;
          }

          continue;
        }

        if (moi && moi.le >= x.le) {
          continue;
        }

        const s = lire(x.partie);
        const o = { v: 1, le: x.le, bati: x.bati, s };
        if (bonne(o) && 'p' + cle(o) === d.id) {
          range(o);
          neuf = true;
        }
      }

      for (const o of chantiers()) {
        const x = table.get('p' + cle(o));
        if (!x || x.le < o.le) {
          this.pose(o, true);
        }
      }

      return neuf;
    } catch {
      return false;
    }
  },
  pose(o, vite) {
    if (!this.col) {
      return;
    }

    const s = o.s;
    this.file.set('p' + cle(o), {
      v: 1,
      le: o.le,
      bati: o.bati,
      nom: s.nom,
      an: Math.floor(s.t),
      partie: JSON.stringify(s),
    });
    if (vite || Date.now() - this.fait > 45000) {
      this.vide();
    }
  },
  recit(o, vite) {
    if (!this.col) {
      return;
    }

    this.file.set('recit', {
      v: 3,
      le: o.le,
      an: o.s.an,
      ch: o.s.ch,
      sc: o.s.sc,
      partie: JSON.stringify(o.s),
    });
    if (vite || Date.now() - this.fait > 30000) {
      this.vide();
    }
  },
  mesure(d) {
    if (!this.col) {
      return;
    }

    this.file.set('mesure', JSON.parse(JSON.stringify(d)));
    this.vide();
  },
  efface(k) {
    if (!this.col) {
      return;
    }

    this.file.set('p' + k, { v: 1, le: Date.now(), efface: true });
    this.vide();
  },
  /**
   * Une seule écriture à la fois ; un chantier qui attend est remplacé par sa version la plus
   * récente.
   */
  async vide() {
    if (this.occupe || !this.col) {
      return;
    }

    this.occupe = true;
    try {
      while (this.file.size) {
        const [k, d] = this.file.entries().next().value;
        this.file.delete(k);
        this.fait = Date.now();
        await this.col.doc(k).set(d);
      }
    } catch (erreur) {
      if (!/^(unavailable|resource_exhausted)$/.test(erreur?.code)) {
        this.col = null;
        this.file.clear();
      }
    } finally {
      this.occupe = false;
    }
  },
};

/**
 * La partie racontée, à pied : une seule, gardée ici et dans l'espace privé du joueur. Les anciens
 * chantiers restent où ils sont.
 */
const RECIT = 'luxnova.recit';
export const recits = {
  charge() {
    const o = lire(lit(RECIT));
    return o && o.s && o.s.v === 3 ? o : null;
  },
  garde(txt, vite) {
    const o = { v: 3, le: Date.now(), s: lire(txt) };
    if (!o.s) {
      return;
    }

    ecrit(RECIT, JSON.stringify(o));
    nuage.recit(o, vite);
  },
};

/** Copie lisible à garder soi-même. */
export const exporter = (S) => {
  const u = new TextEncoder().encode(JSON.stringify({ s: S.s }));
  let b = '';
  for (let i = 0; i < u.length; i += 8192) {
    b += String.fromCharCode(...u.subarray(i, i + 8192));
  }

  return btoa(b);
};

export function importer(txt) {
  try {
    const b = atob(txt.replace(/\s+/g, ''));
    const u = Uint8Array.from(b, (texte) => texte.charCodeAt(0));
    const o = lire(new TextDecoder().decode(u));
    return bonne(o) ? { v: 1, le: Date.now(), bati: null, s: o.s } : null;
  } catch {
    return null;
  }
}
