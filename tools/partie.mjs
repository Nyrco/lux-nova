/**
 * Joue toute seule : avance le temps sans dessiner, répond, marche, agit. Sert aux images et aux
 * essais de bout en bout.
 */
/** Arrête l'essai dès qu'une scène casse ou reste bloquée. */
const fini = (r, o) => {
  if (r.casse || (r.bloque && !o.souple)) {
    throw new Error(
      (r.casse
        ? 'scène cassée : ' + r.casse
        : 'bloqué : ' + JSON.stringify({ ...r, log: undefined })) +
        '\n' +
        (r.log || []).slice(-6).join('\n'),
    );
  }

  return r;
};

export async function jouer(
  { p, ev, T, ouvre, dors, photo },
  { ch = 0, sc = 0, s = null, q = '', propre = true } = {},
) {
  await ouvre(q);
  await p.evaluate(
    async ({ ch, sc, s, propre }) => {
      const J = window.jeu;
      const dodo = (ms) => new Promise((r) => setTimeout(r, ms));
      J.boucle = () => {};
      J.regle_ = () => {};
      J.panne = (e) => {
        window.__T.casse = String(e?.stack || e).slice(0, 500);
      };

      const M = () => J.monde;
      const vide = () => {};
      if (propre) {
        M().rendu.resScale = 1;
        M().rendu.applyScale();
      }

      window.__T = {
        n: 0,
        err: [],
        log: [],
        async avance(d, dt = 1 / 20) {
          for (let t = 0; t < d; t += dt) {
            if (globalThis.__dessin && this.n % __dessin === 0) {
              J.image(dt);
              for (const q of M().rendu.renderer.info.programs || []) {
                (globalThis.__vus ||= new Set()).add(q.name);
              }
            } else {
              M().render = vide;
              J.image(dt);
              delete M().render;
            }

            if (++this.n % 5 === 0) {
              await dodo(0);
            } else {
              await null;
            }
          }
        },
        async image(n = 1) {
          M().rendu.settle(1);
          for (let i = 0; i < n; i++) {
            J.image(0.016);
          }

          await dodo(30);
        },
        etat() {
          const R = J.recit;
          const u = J.ui;
          return !R
            ? { quoi: 'titre' }
            : u.pageOuverte
              ? { quoi: 'page', ok: !u.pageOuverte.el.querySelector('.tourner').hidden }
              : u.etalOuvert
                ? {
                    quoi: 'etal',
                    L: [...u.etalOuvert.querySelectorAll('.taillebois')].map(
                      (b) => b.closest('li').querySelector('h3').textContent,
                    ),
                    txt: u.etalOuvert.getAttribute('aria-label'),
                  }
                : u.carnetOuvert
                  ? { quoi: 'carnet' }
                  : u.choixOfferts
                    ? {
                        quoi: 'choix',
                        L: u.choixOfferts.map((c) => c.t || c),
                        txt: [...u.bulle.querySelectorAll('.nom,.paroles')]
                          .map((e) => e.textContent)
                          .join(' : '),
                      }
                    : u.apresParole
                      ? {
                          quoi: 'dit',
                          txt: u.bulle.querySelector('.paroles').getAttribute('aria-label'),
                          nom: u.bulle.querySelector('.nom')?.textContent,
                        }
                      : u.gestesOfferts
                        ? {
                            quoi: 'rang',
                            L: u.gestesOfferts.map((b) => b.nom + (b.non ? ' (non)' : '')),
                            but: R.butCourant?.txt,
                          }
                        : R.geste?.act?.tenu
                          ? { quoi: 'tenu', nom: R.geste.act.nom, but: R.butCourant?.txt }
                          : R.geste
                            ? { quoi: 'geste', nom: R.geste.act?.nom, but: R.butCourant?.txt }
                            : R.signes?.length
                              ? { quoi: 'besoins', L: R.signes.map((a) => a.id) }
                              : R.cibles.length
                                ? {
                                    quoi: 'cible',
                                    nom: R.cibles[0].nom,
                                    L: R.cibles.map((c) => c.nom),
                                    but: R.butCourant?.txt,
                                  }
                                : { quoi: 'rien', but: R.butCourant?.txt, ou: !!R.butCourant?.ou };
        },
        /**
         * Une décision du joueur automatique. o.choix(texte, réponses) → rang ; o.quel(personnes) →
         * rang.
         */
        pas(o = {}) {
          const R = J.recit;
          const u = J.ui;
          const m = J.joueur;
          const e = this.etat();
          if (e.quoi === 'page') {
            if (e.ok) {
              u.pageOuverte.tourne();
            }
          } else if (e.quoi === 'etal') {
            const b = window.__seul ? null : u.etalOuvert.querySelector('.taillebois');
            if (b) {
              b.click();
            } else {
              u.etalOuvert.ferme();
            }
          } else if (e.quoi === 'dit') {
            u.debutParole = 0;
            u.finParole = 0;
            u.suite();
          } else if (e.quoi === 'choix') {
            const i = o.choix ? (o.choix(e.txt, e.L) ?? 0) : 0;
            u.debutParole = 0;
            u.bulle.querySelectorAll('.voie')[i].click();
            return { ...e, i };
          } else if (e.quoi === 'rang') {
            const i = o.rang
              ? (o.rang(e.but || '', e.L, R) ?? 0)
              : /haut|fil/.test(e.but || '')
                ? R.pente > 0
                  ? 1
                  : 0
                : 0;
            u.blocGestes.querySelectorAll('button')[i].click();
            return { ...e, i };
          } else if (e.quoi === 'tenu') {
            R.presse(o.tenu ? !!o.tenu(R) : R.bonTenu ? !!R.bonTenu() : true);
          } else if (e.quoi === 'geste') {
            R.agis();
          } else if (m.chem) {
            return e;
          } else if (e.quoi === 'besoins') {
            const i = o.quel ? o.quel(e.L) : 0;
            const A = R.signes[i];
            const c = R.cibles.find((c) => c.qui === A);
            this.vers(c);
          } else if (e.quoi === 'cible' || e.quoi === 'rien') {
            if (o.main?.(R, m, e)) {
              return e;
            }

            if (
              /ombre jusqu/.test(e.but || '') &&
              R.scene.o &&
              Math.hypot(m.x - 31.25 + R.scene.o.L - 0.85, m.z) > 0.5
            ) {
              m.vers(31.25 - R.scene.o.L + 0.85, 0);
              return e;
            }

            const c = R.travail
              ? R.travail.conseil && R.cibles.includes(R.travail.conseil)
                ? R.travail.conseil
                : null
              : R.bonne &&
                  (window.__faux =
                    (window.__faux || 0) +
                    (R.bonne === window.__fx ? 0 : ((window.__fx = R.bonne), 1))) &&
                  !(window.__faux === 1 && !window.__f1 && (window.__f1 = 1))
                ? R.cibles.find((c) => c.ou === R.bonne.ou)
                : R.cibles.find((c) => !c.si || c.si());
            if (c) {
              this.vers(c);
            } else if (R.travail?.acts?.[0]?.j === 0 && R.travail.surPlace && R.travail.peut(0)) {
              R.visee = R.travail.acts[0];
              R.agis();
            } else if (R.butCourant?.ou && !R.travail) {
              const q = R.lieu(R.butCourant.ou);
              m.vers(q[0], q[2]);
            }
          }

          return e;
        },
        vers(c) {
          const R = J.recit;
          const m = J.joueur;
          const q = R.centre(c);
          if (Math.hypot(q[0] - m.x, q[2] - m.z) <= c.r + 0.5) {
            R.visee = c;
            R.agis();
          } else {
            const ok = m.vers(q[0], q[2], {
              r: c.r * 0.82,
              fin: () => {
                if (R.cibles.includes(c)) {
                  R.visee = c;
                  R.agis();
                }
              },
            });
            if (!ok) {
              this.err.push('pas de chemin vers ' + c.nom);
            }
          }
        },
      };
      if (s || ch || sc) {
        const n = JSON.parse(JSON.stringify(J.sauvegarde.s));
        const p0 = n.par;
        Object.assign(n, { ch, sc }, s || {});
        n.par = { ...p0, ...(s?.par || {}) };
        J.garde = { s: n };
        J.sauvegarde.s = n;
        if (
          ['H', 'naveD', 'arc', 'rose', 'fleche', 'fleches', 'verre'].some(
            (k) => n.par[k] !== J.monde.par[k],
          )
        ) {
          await J.monde.batir({ ...n.par });
          J.joueur.cache.clear();
        }
      }
    },
    { ch, sc, s, propre },
  );
  const W = {
    avance: (d, dt) => p.evaluate(([d, dt]) => __T.avance(d, dt), [d, dt]),
    etat: () => p.evaluate(() => __T.etat()),
    photo: async (f, n = 1) => {
      await p.evaluate((n) => __T.image(n), n);
      await photo(f);
    },
    entre: async () => {
      await p.evaluate(() => {
        document.querySelector('.entrer')?.click();
      });
      for (let i = 0; i < 80; i++) {
        await dors(250);
        const e = await W.etat();
        if (e.quoi === 'page' && e.ok) {
          return;
        }

        if (
          e.quoi !== 'page' &&
          e.quoi !== 'titre' &&
          !(await p.evaluate(() => document.getElementById('voile').classList.contains('oui')))
        ) {
          return;
        }

        await W.avance(0.1);
      }
    },
    /** Joue jusqu'à ce que cond(état) soit vrai. */
    joue: async (o = {}) =>
      fini(
        await p.evaluate(
          async ({ choix, quel, main, rang, tenu, cond, max, dt, trace, chaque }) => {
            const f = (s) => (s ? (0, eval)('(' + s + ')') : null);
            const O = {
              choix: f(choix),
              quel: f(quel),
              main: f(main),
              rang: f(rang),
              tenu: f(tenu),
            };
            const C = f(cond);
            const X = f(chaque);
            const t0 = performance.now();
            const J = window.jeu;
            const T = window.__T;
            let der = '';
            let t = 0;
            let bloc = 0;
            const vus = {};
            while (performance.now() - t0 < max * 1000) {
              if (T.casse) {
                return { casse: T.casse, log: T.log };
              }

              const e = T.etat();
              e.ch = J.sauvegarde.s.ch;
              e.sc = J.sauvegarde.s.sc;
              if (C?.(e, J.recit, J)) {
                return { ...e, t: Math.round(t), bon: 1, err: T.err, log: T.log };
              }

              const k = JSON.stringify([
                e.quoi,
                e.txt,
                e.nom,
                e.but,
                e.L,
                e.ch,
                e.sc,
                J.recit?.travail ? [J.sauvegarde.s.travail?.f, J.sauvegarde.s.bourse] : 0,
              ]);
              if (k !== der) {
                der = k;
                bloc = 0;
                if ((vus[k] = (vus[k] || 0) + 1) > 26) {
                  return { ...e, boucle: 1, bloque: 1, log: T.log };
                }

                if (trace) {
                  T.log.push(
                    Math.round(t) +
                      ' ' +
                      e.ch +
                      '.' +
                      e.sc +
                      ' ' +
                      e.quoi +
                      ' ' +
                      (e.nom || '') +
                      ' ' +
                      (e.txt || e.but || ''),
                  );
                }
              } else if (J.arret) {
                bloc = 0;
              } // on taille les pierres : ce n'est pas un blocage
              else if ((bloc += dt * 4) > 90) {
                return {
                  ...e,
                  t: Math.round(t),
                  bloque: 1,
                  x: J.joueur.x,
                  z: J.joueur.z,
                  err: T.err,
                  log: T.log,
                };
              }

              X?.(e, J.recit, J);
              T.pas(O);
              await T.avance(dt * 4, dt);
              t += dt * 4;
              if (document.getElementById('voile').classList.contains('oui')) {
                bloc = 0;
                await new Promise((r) => setTimeout(r, 40));
              } // le voile se lève en temps réel
            }

            return { ...T.etat(), t: Math.round(t), temps: 1, err: T.err, log: T.log };
          },
          {
            choix: o.choix?.toString(),
            quel: o.quel?.toString(),
            main: o.main?.toString(),
            rang: o.rang?.toString(),
            tenu: o.tenu?.toString(),
            chaque: o.chaque?.toString(),
            cond: o.cond?.toString(),
            max: o.max || 60,
            dt: o.dt || 1 / 15,
            trace: !!o.trace,
          },
        ),
        o,
      ),
  };
  return W;
}
