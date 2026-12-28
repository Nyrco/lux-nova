import { partie } from './prep.mjs';
export default async ({ p, ev, dors, joue, snap, stop, clic, bouton, T }) => {
  T(await partie(ev, 1168.4)); await clic('#dock button:has-text("Vues")'); await snap('vues'); await p.keyboard.press('Escape'); await clic('#dock button:has-text("Photo")'); await snap('photo'); await bouton('Prendre la photo'); await dors(3500); await snap('photo_prise'); await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await clic('#dock button:has-text("Réglages")'); await snap('reglages'); await bouton('Comment jouer'); await snap('aide'); await p.keyboard.press('Escape'); await snap('retour');
};
