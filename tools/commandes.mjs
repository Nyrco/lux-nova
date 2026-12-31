/**
 * Les commandes, avec de vrais événements : rien ne doit rester enfoncé quand on quitte le jeu.
 * node tools/tel.mjs tools/commandes.mjs minime 360 666 .4
 */
import { jouer } from './partie.mjs';
export default async (c) => {
  const { p, T, cdp } = c;
  const s = { ch: 1, sc: 0 };
  const W = await jouer(c, { ...s });
  const dodo = (ms) => new Promise((r) => setTimeout(r, ms));
  const L = [];
  await W.entre();
  const note = (nom, ok, vu) => {
    L.push(ok);
    T(`${ok ? 'bon ' : 'NON '} ${nom}${ok ? '' : ' : ' + JSON.stringify(vu)}`);
  };

  const libre = () =>
    p.evaluate(async () => {
      const J = jeu;
      const m = J.joueur;
      J.recit.arrete();
      J.ui.fermeCarnet?.();
      document.querySelectorAll('.folio').forEach((e) => e.remove());
      J.ui.pageOuverte = null;
      J.ui.voile(false);
      J.ui.montre(true);
      J.ui.occupe = false;
      m.actif = true;
      m.libreA = true;
      m.fixe = null;
      m.x = -40;
      m.z = 60;
      m.y = m.hauteur(-40, 60);
      m.cap = 0;
      m.vitesse = [0, 0];
      m.touches.clear();
      m.doigts.clear();
      m.manche = null;
      J.recit.appuie = 0;
      await __T.avance(0.1);
    });
  const marche = () =>
    p.evaluate(async () => {
      const m = jeu.joueur;
      await __T.avance(0.6);
      const x = m.x;
      const z = m.z;
      await __T.avance(0.5);
      return +Math.hypot(m.x - x, m.z - z).toFixed(2);
    });
  const doigt = (type, x, y) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x == null ? [] : [{ x, y }] });
  const perd = {
    'perte de focus': () => dispatchEvent(new Event('blur')),
    'jeu mis en arrière-plan': () => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    },
    'image redessinée': () => {
      const v = jeu.joueur.toile;
      const c = v.cloneNode(false);
      v.replaceWith(c);
      jeu.joueur.ecoute(c);
    },
  };
  for (const [nom, f] of Object.entries(perd)) {
    await libre();
    await p.evaluate(() => {
      window.R_ = jeu.recit;
    });
    if (nom !== 'image redessinée') {
      await p.keyboard.down('KeyW');
      const a = await marche();
      await p.evaluate(f);
      const b = await marche();
      note(`clavier, ${nom}`, a > 0.5 && b < 0.05, [a, b]);
      await p.keyboard.up('KeyW');
    }

    await libre();
    await doigt('touchStart', 80, 520);
    await doigt('touchMove', 80, 500);
    await doigt('touchMove', 80, 440);
    await dodo(80);
    const a = await marche();
    const vu = await p.evaluate(() => !document.getElementById('manette').hidden);
    await p.evaluate(f);
    const b = await marche();
    note(`marche au doigt, ${nom}`, a > 0.5 && b < 0.05, [a, b]);
    note(
      `dessin de la manette, ${nom}`,
      vu && (await p.evaluate(() => document.getElementById('manette').hidden)),
      vu,
    );
    await doigt('touchEnd');
    await libre();
    const h = await p.evaluate(async () => {
      const e = document.getElementById('agir');
      e.hidden = false;
      await new Promise((r) => setTimeout(r, 60));
      const r = e.getBoundingClientRect();
      return [r.x + r.width - 40, r.y + r.height / 2];
    });
    await doigt('touchStart', ...h);
    await dodo(60);
    const q = await p.evaluate(() => jeu.recit.appuie);
    await p.evaluate(f);
    const r = await p.evaluate(() => jeu.recit.appuie);
    note(`bouton tenu, ${nom}`, q === 1 && !r, [q, r]);
    await doigt('touchEnd');
  }

  await libre();
  const n = await p.evaluate(() => {
    let n = 0;
    jeu.ui.pageOuverte = { tourne: () => n++ };
    for (let i = 0; i < 6; i++) {
      dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: i > 0, bubbles: true }));
    }

    jeu.ui.pageOuverte = null;
    return n;
  });
  note('la barre tenue ne tourne qu’une page', n === 1, n);
  T(`${L.filter(Boolean).length} sur ${L.length}`);
};
