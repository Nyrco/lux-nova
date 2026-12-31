// Les fichiers du jeu, par un réseau qui peut couper : une coupure se retente toute seule, puis
// attend un geste. Rien de ce qui est arrivé n'est redemandé.
/**
 * dit : prévenu quand le réseau ne répond plus (reçoit de quoi réessayer tout de suite), puis quand
 * il revient (null). silence : secondes sans rien recevoir, tous fichiers confondus, avant de
 * couper court ; attentes : millisecondes entre deux essais, puis l'on attend le joueur.
 */
export const reseau = { dit: null, silence: 15, seconde: 1000, attentes: [400, 900, 1800, 3500] };
// Quand douze fichiers arrivent ensemble, certains patientent longtemps : seul un silence de tous
// veut dire que la ligne est morte.
// On compte des battements et non des heures : un téléphone occupé à bâtir la ville, ou en veille,
// ne compte pas pour du silence.
const lus = new Set();
let calme = 0;
let horloge = 0;
const bat = () => {
  if (!globalThis.document?.hidden && ++calme >= reseau.silence) {
    calme = 0;
    for (const A of [...lus]) {
      A.abort();
    }
  }
};

async function lis(f, neuf) {
  const abortController = new AbortController();
  lus.add(abortController);
  calme = 0;
  horloge ||= setInterval(bat, reseau.seconde);
  try {
    const r = await fetch(f, {
      signal: abortController.signal,
      ...(neuf ? { cache: 'reload' } : {}),
    });
    if (!r.ok) {
      throw Object.assign(new Error(f + ' : ' + r.status), { statut: r.status });
    }

    const liste = [];
    const R = r.body.getReader();
    for (;;) {
      const { done, value } = await R.read();
      if (done) {
        break;
      }

      calme = 0;
      liste.push(value);
    }

    return new Blob(liste, { type: r.headers.get('content-type') || '' });
  } finally {
    lus.delete(abortController);
    if (!lus.size) {
      clearInterval(horloge);
      horloge = 0;
    }
  }
}

const dorment = new Set();
const relance = () => {
  for (const f of [...dorment]) {
    f();
  }
};

globalThis.addEventListener?.('online', relance);
globalThis.document?.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    relance();
  }
});
/** Attend le prochain essai : ms, ou le retour du réseau, ou un doigt sur le bouton. */
const souffle = (ms) =>
  new Promise((action) => {
    let t = 0;
    const fin = () => {
      clearTimeout(t);
      dorment.delete(fin);
      action();
    };

    if (ms < Infinity) {
      t = setTimeout(fin, ms);
    }

    dorment.add(fin);
  });
let muets = 0;
const muet = (n) => {
  const a = muets;
  muets += n;
  if (!a) {
    reseau.dit?.(relance);
  } else if (!muets) {
    reseau.dit?.(null);
  }
};

/**
 * Un fichier du jeu, lu par ouvre(blob). essais : après quoi l'on s'en passe (sinon l'on attend le
 * joueur). Un fichier absent, ou illisible bien qu'il arrive entier, finit par une erreur.
 */
export async function fichier(f, ouvre = (b) => b, { essais = Infinity } = {}) {
  let sourd = 0;
  try {
    for (let i = 0; ; i++) {
      let b = null;
      try {
        b = await lis(f, i > 0);
        return await ouvre(b);
      } catch (erreur) {
        const absent =
          erreur.statut >= 400 &&
          erreur.statut < 500 &&
          erreur.statut !== 408 &&
          erreur.statut !== 429;
        if (i + 1 >= essais || ((absent || b) && i > 1)) {
          throw erreur;
        }
      }

      if (i === 1 && essais === Infinity) {
        sourd = 1;
        muet(1);
      }

      await souffle(reseau.attentes[i] ?? Infinity);
    }
  } finally {
    if (sourd) {
      muet(-1);
    }
  }
}

export const enJson = async (b) => JSON.parse(await b.text());
