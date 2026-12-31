// Petits outils d'interface : création d'éléments, typographie française, nombres, polices.
import { fichier, enJson } from '../core/reseau.js';
const ESPACE_SVG = 'http://www.w3.org/2000/svg';
const BALISES_SVG = new Set([
  'svg', 'g', 'path', 'circle', 'rect', 'line', 'polygon', 'polyline', 'ellipse', 'text', 'defs',
  'clipPath', 'linearGradient', 'radialGradient', 'stop', 'use', 'pattern', 'title', 'mask',
]);

/**
 * Crée un élément : h('button.rubis', { onclick }, 'Texte', enfant). Les textes sont toujours
 * insérés comme du texte.
 */
export function creer(selecteur, proprietes, ...enfants) {
  if (
    proprietes &&
    (typeof proprietes !== 'object' || proprietes.nodeType || Array.isArray(proprietes))
  ) {
    enfants.unshift(proprietes);
    proprietes = null;
  }

  const [tete, ...classes] = selecteur.split('.');
  const [balise, id] = tete.split('#');
  const nomBalise = balise || 'div';
  const estSvg =
    (BALISES_SVG.has(nomBalise) && nomBalise !== 'title') || (proprietes && proprietes.svg);
  const element = estSvg
    ? document.createElementNS(ESPACE_SVG, nomBalise)
    : document.createElement(nomBalise);
  if (id) {
    element.id = id;
  }

  if (classes.length) {
    element.setAttribute('class', classes.join(' '));
  }

  for (const cle in proprietes) {
    const valeur = proprietes[cle];
    if (valeur == null || valeur === false || cle === 'svg') {
      continue;
    }

    if (cle.startsWith('on')) {
      element.addEventListener(cle.slice(2), valeur);
    } else if (cle === 'style' && typeof valeur === 'object') {
      for (const regle in valeur) {
        if (regle.startsWith('--')) {
          element.style.setProperty(regle, valeur[regle]);
        } else {
          element.style[regle] = valeur[regle];
        }
      }
    } else if (cle === 'data') {
      Object.assign(element.dataset, valeur);
    } else if (
      !estSvg &&
      cle in element &&
      !cle.startsWith('aria') &&
      cle !== 'list' &&
      cle !== 'form'
    ) {
      element[cle] = valeur;
    } else {
      element.setAttribute(cle, valeur === true ? '' : valeur);
    }
  }

  ajouter(element, enfants);
  return element;
}

export function ajouter(element, enfants) {
  for (const enfant of enfants.flat(9)) {
    if (enfant != null && enfant !== false) {
      element.append(enfant.nodeType ? enfant : typographie(String(enfant)));
    }
  }

  return element;
}

/** Remplace le contenu d'un élément. */
export const remplir = (element, ...enfants) => {
  element.replaceChildren();
  return ajouter(element, enfants);
};

/** Met à jour un texte seulement s'il change. */
export const ecrire = (element, texte) => {
  texte = typographie(String(texte));
  if (element._t !== texte) {
    element._t = texte;
    element.textContent = texte;
  }
};

/** Espaces fines insécables devant la ponctuation double et à l'intérieur des guillemets. */
export const typographie = (texte) =>
  texte
    .replace(
      / ?([;!?])(?!\w)/g,
      (tout, signe, position, phrase) =>
        (position && /[\s\u202f]/.test(phrase[position - 1]) ? '' : '\u202f') + signe,
    )
    .replace(/ :/g, '\u00a0:')
    .replace(/« ?/g, '«\u202f')
    .replace(/ ?»/g, '\u202f»')
    .replace(/(\d) (?=\d{3}\b)/g, '$1\u202f')
    .replace(/(\d) (?=(livres?|ans?|mois|m³|m²|t|m|%|jours?|deniers?)\b|%)/g, '$1\u00a0')
    .replace(/'/g, '’');
/** Charge les polices embarquées sans passer par une feuille de style (fonctionne hors ligne). */
export async function polices(url = 'assets/fontes.json') {
  try {
    const liste = await fichier(url, enJson, { essais: 3 });
    await Promise.all(
      liste.map(async (police) => {
        const texte = atob(police.d);
        const octets = new Uint8Array(texte.length);
        for (let i = 0; i < texte.length; i++) {
          octets[i] = texte.charCodeAt(i);
        }

        const fontFace = new FontFace(police.f, octets.buffer, {
          weight: String(police.w),
          style: police.s,
        });
        await fontFace.load();
        document.fonts.add(fontFace);
      }),
    );
  } catch (erreur) {
    console.warn('polices', erreur.message);
  }
}

let reglageCalme = null;
export const calme = () =>
  (reglageCalme ||= matchMedia('(prefers-reduced-motion: reduce)')).matches;
