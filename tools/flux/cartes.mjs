import { partie } from './prep.mjs';
export default async ({ p, ev, dors, joue, snap, stop, clic, bouton, T }) => {
  T(await partie(ev, 1168.4)); for (const id of ['premiere', 'cobalt', 'succession']) { await ev(`jeu.S.s.now=null;jeu.S.pop('${id}')`); await joue(3.3); await snap('carte_' + id); } await p.locator('#fenetre .choix .b').first().click({ noWaitAfter: true }); await snap('carte_suite'); await p.locator('#fenetre .actions .b').first().click({ noWaitAfter: true }); await snap('carte_close');
};
