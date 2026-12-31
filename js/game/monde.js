// Le monde en trois dimensions. Il réunit le terrain, l'église, les échafaudages, la ville et les
// habitants,
// et les met à jour d'après l'état du chantier, l'heure et la saison.

import * as THREE from 'three';
import { Pipeline, G, QUALITY } from '../gfx/pipeline.js';
import { bakeTextures } from '../gfx/textures.js';
import { amorce, amorceNuages, photos, nuages, neutre, lit } from '../gfx/photos.js';
import {
  setTextures,
  stoneMaterial,
  craftMaterial,
  ghostMaterial,
  S as U,
} from '../gfx/materials.js';
import { glassMaterials, glassTextures, GL } from '../arch/glass.js';
import { OrbitCam } from '../gfx/camera.js';
import { buildPlan } from '../arch/plan.js';
import { Building } from '../arch/building.js';
import { M, W as DW, R2, HEMI } from '../arch/cathedral.js';
import { Terrain, DIG, USURE, GND, height } from '../world/terrain.js';
import { Herbe } from '../world/herbe.js';
import { Town, CHAUMIERE } from '../world/town.js';
import { Trees } from '../world/trees.js';
import { Works, TOWH } from '../world/works.js';
import { Trenches, Yard, Fill, YARD } from '../world/site.js';
import { loadGens, Folk } from '../world/people.js';
import { Crowd } from '../world/crowd.js';
import { Fx } from '../world/fx.js';
import { metre } from './info.js';
import { MATS, kindOf, zoneOf, KINDS } from './data.js';
import { clamp, lerp, damp, smooth, noise2, breathe } from '../core/util.js';
const { PI, cos, sin, hypot, abs, max, min, floor, round, atan2, ceil, sign } = Math;
const LODD = { haute: 105, moyenne: 62, essai: 80, basse: 34, legere: 26, minime: 16 };
const LOIN = { haute: 900, moyenne: 600, essai: 600, basse: 520, legere: 90, minime: 50 };

/**
 * Le monde visible : bâtit la scène, puis traduit l'état de la simulation en pierres, en gens et en
 * saisons.
 */
export class Monde {
  constructor(canvas, q) {
    this.rendu = new Pipeline(canvas, q);
    this.qualite = q;
    this.cameraLibre = new OrbitCam(this.rendu.camera, canvas);
    this.heure = 9;
    this.jour = 150;
    this.temps = 0;
    this.avancements = {};
    this.fondsRemplis = {};
    for (const z of ['ch', 'tr', 'n1', 'n2', 'fa']) {
      this['z' + z] = null;
    }

    this.decoffrages = {};
    this.goals = [];
    this.night = 0;
    this.meteo = { pluie: 0, neige: 0, feuilles: 0, vent: 1, dir: 0.4 };
    this.cover = 0.4;
    this.snow = 0;
    this.mouille = 0;
    this.straw = 0;
    this.paint = 0;
    this.wallP = 0;
    this.vieilleEglise = { est: 1, ouest: 1 };
    this.force = null;
    this.lock = null;
    this.ghosts = [];
    this.matiereFantome = ghostMaterial();
    this.speed = 1;
    this.acc = 0;
    this.shake = 0;
    this.cg = {};
    this.lay = { n: 0, x: 0, y: 0, z: 0 };
    this.lis = {};
  }

  async init(par, step) {
    const rendu = this.rendu;
    const go = async (f, t) => {
      step?.(f, t);
      await breathe();
    };

    await go(0.02, 'On prépare les couleurs');
    setTextures(bakeTextures(rendu.renderer, rendu.q.aniso, rendu.q.tex));
    G.tPh.value = neutre();
    amorce(lit(rendu.renderer), rendu.q.photo);
    amorceNuages(rendu.renderer, rendu.q);
    const gm = glassMaterials();
    this.mats = { stone: stoneMaterial(), craft: craftMaterial(), glass: gm.main, tint: gm.tint };
    const texture = new THREE.DataTexture(
      new Float32Array(4).fill(1),
      1,
      1,
      THREE.RGBAFormat,
      THREE.FloatType,
    );
    texture.needsUpdate = true;
    DIG.tDig.value = texture;
    await go(0.06, 'On lève la terre');
    this.terrain = new Terrain(rendu);
    this.herbe = rendu.q.grass ? new Herbe(rendu, this.terrain.splat, rendu.q.grass) : null;
    await go(0.1, 'On bâtit la ville');
    const town = (this.town = new Town(rendu, this.mats));
    let k = 0;
    for (const _ of town.build()) {
      if (++k % 4 === 0) {
        await go(0.1 + min(0.16, k * 0.004), 'On bâtit la ville');
      }
    }

    await go(0.27, 'On plante les arbres');
    this.trees = new Trees(rendu, rendu.q.trees, town.placed);
    await go(0.3, 'On habille les gens');
    this.gens = await loadGens('assets/gens.json', lit(rendu.renderer));
    this.folk = new Folk(rendu, this.gens, rendu.q.crowd);
    this.fx = new Fx(rendu, town, rendu.q.crowd);
    await this.batir(par, (f, t) => step?.(0.34 + f * 0.6, t));
    await go(0.94, 'On apporte la pierre et la terre');
    {
      const value = G.tPh.value;
      const p = photos(rendu.renderer, rendu.q, (f) => {
        if (G.tPh.value === value && !tard) {
          step?.(0.94 + f * 0.03, 'On apporte la pierre et la terre');
        }
      }).then((resultat) => {
        if (G.tPh.value === value) {
          G.tPh.value = resultat;
          value.dispose();
        } else {
          resultat.dispose();
        }
      });
      const ciel = nuages(rendu.renderer, rendu.q).then((resultat) => rendu.nuages(resultat));
      let tard = false;
      await Promise.race([Promise.all([p, ciel]), new Promise((r) => setTimeout(r, 30000))]);
      tard = true;
    } // réseau lent : on entre quand même, les matières se posent en arrivant

    await go(0.97, 'Le soleil se lève');
    this.resize();
    this.cameraLibre.ground = (x, z) => height(x, z);
    rendu.settle(rendu.q.probeEvery > 2 ? 1 : 2);
    step?.(1, '');
  }

  /** (Re)construit l'édifice selon le parti choisi. */
  async batir(par, step) {
    const rendu = this.rendu;
    if (this.scope) {
      this.raser();
    }

    this.scope = rendu.scope = [];
    this.par = { ...par };
    const [a, b] = glassTextures(rendu.renderer, par.verre || 'bleu', 1163, rendu.q.vit);
    GL.tL.value?.dispose?.();
    GL.tR.value?.dispose?.();
    GL.tL.value = a;
    GL.tR.value = b;
    const plan = (this.plan = buildPlan(par));
    {
      const D = plan.D;
      const u = G.uPlan.value;
      u[0].set(D.xF + 0.05, D.yE - 0.1, D.yC, D.xN);
      u[1].set(D.yCap + 1.87, D.yT - 0.35, D.yW + 0.3, 0);
    }

    const batiment = (this.batiment = new Building(rendu, this.mats, plan));
    await batiment.generate((f) => step?.(f * 0.72, 'On taille les pierres'), par.ouvrages);
    step?.(0.76, 'On dresse les échafaudages');
    await breathe();
    this.echafaudages = new Works(rendu, batiment, this.mats.craft);
    this.fouilles = new Trenches(rendu, batiment);
    await breathe();
    this.yard = new Yard(rendu, batiment, this.mats);
    this.fill = new Fill(rendu, plan.D);
    step?.(0.9, 'On embauche');
    await breathe();
    this.habitants = new Crowd(
      rendu,
      this.folk,
      { B: batiment, W: this.echafaudages, yard: this.yard, tr: this.fouilles, fill: this.fill },
      rendu.q.crowd,
    );
    rendu.scope = null;
    this.info = par.ouvrages ? null : metre(batiment);
    this.avancements = {};
    this.fondsRemplis = {};
    for (const z of ['ch', 'tr', 'n1', 'n2', 'fa']) {
      this['z' + z] = null;
    }

    this.decoffrages = {};
    this.cg = {};
    this.goals = [];
    this.vieilleEglise = { est: 1, ouest: 1 };
    this.wallP = 0;
    const dims = plan.D;
    U.uLab.value.set(-DW - M * dims.naveD, 0, 5.4, 0);
    const box = { min: { x: dims.xF - 8, y: -1.5, z: -27 }, max: { x: 52, y: dims.H + 17, z: 27 } };
    rendu.probes?.dispose?.();
    rendu.initProbes(box);
    this.habitants.town.forEach((element) => (element.init = 0));
    this.identifiants = Object.keys(batiment.by);
    step?.(1, '');
  }

  /** Ajoute au monde les ouvrages d'un nouveau chapitre, sans toucher à ce qui est debout. */
  async etend(ids, step) {
    const batiment = this.batiment;
    const liste = ids.filter((i) => !batiment.by[i]);
    if (!liste.length) {
      return;
    }

    const rendu = this.rendu;
    rendu.scope = this.scope;
    const neufs = await batiment.generate((f) => step?.(f, 'On taille les pierres'), liste);
    this.echafaudages.ajoute(neufs);
    if (neufs.some((i) => i.p.found)) {
      this.fouilles.etend(batiment);
    }

    rendu.scope = null;
    this.identifiants = Object.keys(batiment.by);
    if (this.par.ouvrages) {
      this.par.ouvrages = [...new Set([...this.par.ouvrages, ...liste])];
    }
  }

  /** Retaille les tympans quand le chapitre a choisi leur sujet. */
  retailler(sj) {
    const batiment = this.batiment;
    this.plan.art.sujet = sj;
    for (const item of batiment.items) {
      if (/^tymp[CNS]$/.test(item.p.key)) {
        batiment.remplace(item);
      }
    }

    if (batiment.prog['fa-port']) {
      batiment.set('fa-port', batiment.prog['fa-port'], 1e-4);
    }
  }

  raser() {
    const rendu = this.rendu;
    const seen = new Set();
    const free = (g) => {
      if (g && !seen.has(g)) {
        seen.add(g);
        g.dispose?.();
      }
    };

    for (const maillage of this.scope) {
      rendu.remove(maillage);
      free(maillage.geometry);
      const u = maillage.userData;
      free(u.full);
      free(u.sgeo);
      free(u.coarse);
      free(u.fin);
      if (maillage.isInstancedMesh) {
        maillage.dispose();
      }
    }

    for (const c of this.batiment.cache.values()) {
      for (const k of ['geo', 'done', 'coarse', 'mid']) {
        free(c[k]);
      }

      for (const g of c.formSets || []) {
        free(g.geo);
      }
    }

    rendu.scene.remove(this.batiment.group);
    this.clearGhost();
  }

  /** Rend toute la mémoire graphique du monde. */
  eteint() {
    this.rendu.eteint();
    this.cameraLibre.enabled = false;
  }

  /** L'appareil a de la marge : image plus fine. */
  affine() {
    this.fin = 2;
    if (this.herbe) {
      this.herbe.regle((this.herbe.plein = 1));
    }

    this.rendu.q = { ...this.rendu.q, scale: 1 };
    this.resize();
  }

  resize() {
    const canvas = this.rendu.canvas;
    const clientWidth = canvas.clientWidth || innerWidth;
    const clientHeight = canvas.clientHeight || innerHeight;
    const fin =
      this.fin || { basse: 1.5, moyenne: 1.6, legere: 1.5, minime: 1.25 }[this.qualite] || 2;
    const camera = this.rendu.camera;
    const a = clientWidth / clientHeight;
    const f =
      a >= 1 ? 42 : (2 * Math.atan(Math.tan((21 * PI) / 180) * min(1.56, a ** -0.62)) * 180) / PI;
    if (!this.fov0 || abs(camera.fov - this.fov0) < 0.01) {
      camera.fov = f;
    }

    this.fov0 = f;
    this.rendu.resize(clientWidth, clientHeight, min(devicePixelRatio || 1, fin));
  }

  // ── Ciel et saisons ────────────────────────────────────────────────────────
  /** Avance le jour. Le cycle du soleil suit la montre du joueur, pas le calendrier. */
  ciel(dt, S, sp) {
    const sky = this.rendu.sky;
    this.temps += dt;
    if (this.lock != null) {
      let d = this.lock - this.heure;
      if (d > 12) {
        d -= 24;
      }

      if (d < -12) {
        d += 24;
      }

      this.heure += clamp(d, -dt * 7, dt * 7);
    } else if (sp > 0) {
      const nuit = this.heure > 20.6 || this.heure < 5.2;
      const v = nuit ? 8.6 / (sp > 4 ? 5 : sp > 1.5 ? 9 : 18) : 15.4 / 150;
      this.heure += dt * v;
    }

    this.heure = ((this.heure % 24) + 24) % 24;
    const f = S ? S.f : 0.47;
    const amp = sp > 4 ? 0.35 : sp > 1.5 ? 0.7 : 1;
    const d0 = f * 365;
    const eq = f < 0.5 ? 81 : 265;
    const dj = lerp(eq, d0, amp);
    let dd = dj - this.jour;
    if (dd > 182) {
      dd -= 365;
    }

    if (dd < -182) {
      dd += 365;
    }

    this.jour += dd * min(1, dt * 0.8);
    if (this.jourFixe != null) {
      this.jour = this.jourFixe;
    }

    sky.setTime(this.heure, this.jour);
    this.night = sky.night ?? 0;
    // temps qu'il fait
    const n = noise2(this.temps * 0.021, 3.7);
    const n2 = noise2(this.temps * 0.05, 9.1);
    const hum = 0.52 + 0.16 * cos((f - 0.93) * 2 * PI);
    let cover = clamp(0.12 + n * 1.02);
    let progres = smooth(1.02 - hum * 0.52, 1.12 - hum * 0.52, n * 0.8 + n2 * 0.28);
    let vent = 0.6 + n2 * 1.3;
    const hiv = f > 0.5 ? smooth(0.905, 0.955, f) : 1 - smooth(0.115, 0.175, f);
    const rude = S ? clamp(0.62 + S.rude() * 0.7) : 0.7;
    const gel = hiv * rude > 0.3;
    if (this.force) {
      const force = this.force;
      force.t -= dt;
      if (force.cover != null) {
        cover = force.cover;
      }

      if (force.pluie != null) {
        progres = force.pluie;
      }

      if (force.vent) {
        vent = force.vent;
      }

      if (force.net) {
        force.net = false;
        this.cover = cover;
        this.meteo.pluie = !gel && cover > 0.5 ? progres * 0.9 : 0;
        this.mouille = this.meteo.pluie > 0.1 ? 1 : 0;
        this.meteo.vent = vent;
      }

      if (force.t <= 0) {
        this.force = null;
      }
    }

    this.cover = damp(this.cover, cover, 0.35, dt);
    sky.cover = this.cover;
    const w = this.meteo;
    w.vent = damp(w.vent, vent, 0.5, dt);
    const pn = this.cover > 0.5 ? progres : 0;
    w.pluie = damp(w.pluie, gel ? 0 : pn * 0.9, 0.7, dt);
    w.neige = damp(
      w.neige,
      gel ? max(pn, hiv * rude * 0.25 * (this.cover > 0.45 ? 1 : 0.2)) : 0,
      0.7,
      dt,
    );
    w.feuilles = smooth(0.74, 0.8, f) * (1 - smooth(0.89, 0.93, f)) * 0.035;
    if (w.pluie < 0.01) {
      w.pluie = 0;
    }

    if (w.neige < 0.01) {
      w.neige = 0;
    }

    const k = max(1, sp * 0.8);
    this.snow = damp(this.snow, clamp(hiv * rude * 1.25), 0.5 * k, dt);
    this.mouille = damp(
      this.mouille,
      w.pluie > 0.1 ? 1 : hiv > 0.2 && this.snow < 0.4 ? 0.35 : 0,
      w.pluie > 0.1 ? 0.5 : 0.12,
      dt,
    );
    const aut = smooth(0.69, 0.79, f) * (1 - smooth(0.86, 0.93, f));
    const veg = f < 0.5 ? smooth(0.215, 0.335, f) : 1 - smooth(0.8, 0.895, f);
    G.uSeason.value.set(this.snow, this.mouille, aut, veg);
    const brume = smooth(4.6, 6.2, this.heure) * (1 - smooth(7.6, 9.6, this.heure));
    G.uFog.value.x = 0.00016 * (1 + brume * 3.2 + w.pluie * 2.6 + w.neige * 3.5 + this.cover * 0.5);
    this.hiver = hiv;
    if (this.flash) {
      this.flash = max(0, this.flash - dt);
    }
  }

  // ── Traduction de l'état ───────────────────────────────────────────────────
  /** S : simulation ; sp : allure (0 pause) ; now : applique d'un coup. */
  chantier(dt, S, sp, now = false) {
    const batiment = this.batiment;
    const Q = S.s;
    const W = Q.works;
    const k = max(0.7, sp);
    if ((Q.flags.portail || null) !== this.plan.art.sujet) {
      this.retailler(Q.flags.portail || null);
    }

    const calme = this.night > 0.62 && sp < 1.5 && this.lock == null ? 0.06 : 1;
    let haut = 0;
    this.actifs = [];
    for (const id of this.identifiants) {
      const w = W[id];
      let p = w ? w.p : 0;
      let v = this.avancements[id] ?? 0;
      if (this.fige?.id === id) {
        p = v = this.fige.p;
      }

      if (v !== p) {
        const o = v;
        if (now || p < v - 0.04) {
          v = p;
        } else {
          const d = p - v;
          v += clamp(
            d,
            -dt * 0.5,
            max(dt * 0.004 * k, d * min(1, dt * 1.4 * calme * max(1, sp * 0.5))),
          );
          if (p >= 1 && v > 0.9992) {
            v = 1;
          }

          if (abs(p - v) < 1e-6) {
            v = p;
          }
        }

        this.avancements[id] = v;
        this.rythmes = this.rythmes || {};
        const r = (this.rythmes[id] = lerp(
          this.rythmes[id] || 0,
          max(1e-5, (v - o) / max(dt, 1e-3)),
          0.1,
        ));
        batiment.set(id, v, v === p ? 0 : now ? 1e-4 : clamp(r, 2e-5, 0.2)); // arrivé : plus aucune pierre en l'air
      } else if (batiment.prog[id] !== v) {
        batiment.set(id, v, 1e-4);
      }

      if (v > 0 && v < 1) {
        this.actifs.push(id);
      }
    }

    // fosses, remblais, vieille église, clôture
    this.fouilles.prof(Q.prof ?? 1);
    const Z = ['ch', 'tr', 'n1', 'n2', 'fa'];
    let dirty = this.fouilles.dirty;
    for (const z of Z) {
      const f = W[z + '-fond'];
      const d = f ? (f.p >= 1 ? 1 : f.d) : 0;
      let y = this.fondsRemplis[z] ?? 0;
      const t = f && f.p >= 1 && this.avancements[z + '-fond'] >= 0.999 ? 1 : 0;
      if (now) {
        y = t;
      } else if (y !== t) {
        y = clamp(y + sign(t - y) * dt * 0.1 * k);
      }

      this.fondsRemplis[z] = y;
      const key = ((d * 400) | 0) + '_' + ((y * 100) | 0);
      if (this['z' + z] !== key) {
        this['z' + z] = key;
        this.fouilles.set(z, d, y);
        this.fill.set(z, y);
        dirty = true;
      }
    }

    if (dirty) {
      this.fouilles.update();
    }

    {
      /* le sol de la chapelle monte à l'abri de ses murs, jamais avant eux : son socle est debout dès .08 */ const y =
        this.solCx ??
        (W['cx-fond']?.p >= 1 ? clamp(((this.avancements['cx-murs'] || 0) - 0.08) / 0.12) : 0); // solCx : le joueur le remblaie lui-même
      this.fill.set('cx', y);
      this.fill.m.cx.visible = !!y && this.fondsRemplis.ch < 1;
      this.yard.cloison(
        this.avancements['cx-murs'] >= 1 && !(this.avancements['ch-vbas'] >= 1),
        Q.flags.pointe || 0,
      );
    }

    const vieille = Q.flags.vieille;
    const oe = vieille ? vieille[0] : W['n1-fond']?.st ? 0 : 1;
    const oo = vieille ? vieille[1] : W['n2-fond']?.st || W['fa-fond']?.st ? 0 : 1;
    for (const [e, t] of [['est', oe], ['ouest', oo]]) {
      let v = this.vieilleEglise[e];
      if (v !== t || now || v !== this.vieilleEglise['_' + e]) {
        v = now ? t : clamp(v + sign(t - v) * dt * 0.13 * k);
        if (abs(v - t) < 0.004) {
          v = t;
        }

        this.vieilleEglise[e] = this.vieilleEglise['_' + e] = v;
        this.yard.setOld(e, v);
        if (!now && v > 0.02 && v < 0.98 && Math.random() < dt * 7) {
          this.fx.puff(
            (e === 'est' ? -26 : -50) + (Math.random() - 0.5) * 18,
            GND + 1 + v * 10 * Math.random(),
            (Math.random() - 0.5) * 14,
            2.6,
            [0.62, 0.57, 0.48],
            [1, 1.4, 1],
            4,
          );
        }
      }
    }

    if (this.gate !== oe + oo) {
      this.gate = oe + oo;
    }

    this.yard.setMaison(Q.flags.maison === 0 ? 0 : 1, ...(Q.flags.portes || []));
    const mur = Q.flags.mur ?? (Q.flags.sacre && !(W['tr-sol']?.p >= 1) ? 1 : 0);
    if (this.wallP !== mur || now) {
      const d = mur - this.wallP;
      const q = dt * 0.12 * k;
      this.wallP = now || abs(d) <= q ? mur : this.wallP + sign(d) * q;
    }

    this.yard.setWall(this.wallP, Q.flags.bouche !== 0);
    // cintres des grandes voûtes
    for (const id of this.identifiants) {
      if (/(vout|vbas)$/.test(id)) {
        const w = W[id];
        let v = this.decoffrages[id] ?? 0;
        const t = w?.strike != null ? +w.strike : /vbas$/.test(id) ? 1 : 0;
        v = now ? t : v + clamp(t - v, -dt * 2, dt * 0.22 * k);
        this.decoffrages[id] = this.echafaudages.strike[id] = v;
      }
    }

    for (const id of this.identifiants) {
      this.echafaudages.live[id] = S.bel > 0.1 || /char|fleche|cloches/.test(id);
    }

    // réserves et ateliers
    const stock = Q.stock;
    const table = {};
    for (const cle in MATS) {
      table[cle] = clamp(stock[cle] / MATS[cle].max);
    }

    const has = {};
    for (const cle in YARD) {
      has[cle] = Q.shops[cle] != null && Q.shops[cle] > 0.08;
    }

    has.cour = Q.cour ?? 1;
    this.yard.update(
      now ? 9 : dt * k,
      {
        pierre: clamp(table.taille * 0.75 + table.pierre * 0.35),
        moellon: table.pierre,
        bois: table.bois,
        chaux: table.chaux,
        sable: 0.35 + 0.5 * table.chaux,
        fer: table.fer,
        plomb: table.plomb,
        verre: table.verre,
      },
      has,
    );
    this.echafaudages.wheel = !!Q.tech.roue;
    this.goals = this.engins(S);
    this.echafaudages.update(dt, sp > 0 ? clamp(sp, 0.8, 4) : 0, this.goals);
    if (now) {
      for (let i = 0; i < 30; i++) {
        this.echafaudages.update(0.4, 6, this.goals);
      }
    }

    // gens
    const works = [];
    for (const id of this.actifs) {
      const n = S.alloc[id] || 0;
      if (n > 0.3 && calme === 1) {
        works.push({ id, p: this.avancements[id], crew: clamp(round(n * 1.05), 2, 26) });
      }
    }

    const digs = [];
    for (const z of Z) {
      const f = W[z + '-fond'];
      if (f?.st === 1 && f.d < 1 && f.d > 0.004 && S.bel > 0.02 && Q.staff.manoeuvres > 0) {
        digs.push({ zone: z, dug: f.d, crew: clamp(round(Q.staff.manoeuvres * 0.5), 3, 14) });
      }
    }

    const dims = this.plan.D;
    const vp = this.avancements;
    let open = null;
    if ((vp['fa-port'] || 0) < 0.12) {
      open =
        (vp['n2-murs'] || 0) > 0.05
          ? dims.xF - 2
          : (vp['n1-murs'] || 0) > 0.05
            ? dims.xM - 2
            : (vp['tr-murs'] || 0) > 0.02
              ? -DW - 2.4
              : 3.4;
    }

    if (open != null && Q.flags.sacre && open > 0) {
      open = null;
    }

    const staff = {};
    for (const cle in Q.staff) {
      staff[cle] = round(Q.staff[cle]);
    }

    const Bel = S.bel ?? 1;
    this.ctx = {
      works,
      digs,
      open,
      night: this.night,
      staff,
      has,
      cold: Bel < 0.3,
      sacred: !!Q.flags.sacre && Q.flags.sacre !== 2 && this.night < 0.4,
      barrows: !!Q.tech.brouette,
      bois: this.actifs.some((i) => /char|fleche/.test(i)),
      carts: Q.cour != null && !Q.teams ? 0 : clamp(ceil(Q.teams * 0.45), 1, 8),
      recit: Q.cour != null,
      still: Bel < 0.05 && !this.actifs.some((i) => /char|fond|fleche|ver|sol/.test(i)),
      look: this.regard(),
      now,
    };
    this.habitants.update(dt, this.ctx, sp > 0 ? clamp(sp, 0.8, 2.4) : 0);
    // sous les voûtes : la pierre n'y a pas reçu la pluie, l'air y est plus clair, l'œil s'y
    // habitue à la nuit
    {
      const position = this.rendu.camera.position;
      const z = this.habitants.zone(position.x);
      const ferme =
        this.habitants.inside(position.x, position.z) &&
        position.y > -1 &&
        position.y < this.plan.D.H + 1
          ? (this.avancements[z + '-haut'] ?? this.avancements['fa-rose'] ?? 0) *
            (0.35 + 0.65 * (this.avancements[z + '-char'] ?? this.avancements['fa-rose'] ?? 0))
          : this.yard.maison.m.visible &&
              abs(position.x - CHAUMIERE.x) < CHAUMIERE.L &&
              abs(position.z - CHAUMIERE.z) < CHAUMIERE.l &&
              position.y < 4
            ? 0.85
            : 0;
      G.uIndoor.value = now ? ferme : damp(G.uIndoor.value, ferme, 1.8, dt);
      this.rendu.post.expo.u.uE.value.x =
        0.36 *
        (1 + 1.1 * this.night * G.uIndoor.value) *
        (1 - 0.7 * (this.rendu.sky.voile || 0)) *
        (this.pose ?? 1);
    }

    // lumières, fumées
    this.straw = damp(this.straw, Bel < 0.3 ? 1 : 0, 0.9, dt);
    U.uStraw.value = this.straw;
    this.paint = now ? (Q.flags.peint ? 1 : 0) : damp(this.paint, Q.flags.peint ? 1 : 0, 0.25, dt);
    U.uPaint.value = this.paint;
    U.uAge.value = clamp(0.08 + (Q.t - 1163) * 0.006, 0, 0.5);
    U.uLit.value = damp(U.uLit.value, this.night > 0.35 ? 1 : 0, 2, dt);
    U.uLab.value.w = damp(U.uLab.value.w, Q.flags.laby ? 1 : 0, 0.6, dt);
    this.fx.setSmoke('forge', Q.shops.forge >= 1 && this.night < 0.5 && staff.forgerons ? 1 : 0);
    this.fx.setSmoke('verrerie', Q.shops.verrerie >= 1 && staff.verriers ? 0.8 : 0);
    this.fx.setSmoke('chaux', Q.shops.chaux >= 1 ? 0.42 : 0);
    this.fx.setSmoke('ville', clamp(0.3 + this.hiver * 0.7 + (this.night > 0.3 ? 0.2 : 0)));
    this.fx.spark.u.uAt.value.w =
      Q.shops.forge >= 1 && staff.forgerons && this.night < 0.5 && sp > 0 ? 1 : 0;
    this.feux(Q, dt);
    this.usure(
      Q.fini ? 0.4 : 0.1 + 0.7 * (1 - Math.exp(-max(0, Q.t - 1163.3) * 0.4)),
      now ? 0 : dt,
    );
    this.poussieres(dt, sp);
    this.toits();
    this.gouttes(dt);
  }

  /** Usure de la prairie : 0,1 au premier jour, 0,8 au plus fort du chantier. */
  usure(v, dt = 0) {
    const u = USURE.uUse;
    u.value = dt ? damp(u.value, v, 0.35, dt) : v;
  }

  /** Où regarde le maître : au pied de l'ouvrage le plus visible. */
  regard() {
    const id = this.actifs.find((i) => !/ver$|sol$/.test(i));
    if (!id) {
      return null;
    }

    const t = this.habitants.target(id);
    return t ? [clamp(t.x + 4, -60, 40), t.z + 3.4] : null;
  }

  feux(Q, dt) {
    this.tf = (this.tf || 0) - dt;
    if (this.tf > 0) {
      return;
    }

    this.tf = 0.6;
    const liste = [];
    const n = this.night > 0.3;
    if (n || this.ctx.cold) {
      liste.push(
        [3.6, GND + 0.16, 31.5, 0.72, 6.5],
        [3.44, GND + 0.1, 31.62, 0.46, 0],
        [3.79, GND + 0.11, 31.4, 0.52, 0],
        [3.66, GND + 0.1, 31.68, 0.34, 0],
        [3.5, GND + 0.1, 31.34, 0.38, 0],
      );
    }

    if (Q.shops.forge >= 1 && Q.staff.forgerons > 0.5) {
      liste.push([YARD.forge.x + 1.9, GND + 1.0, YARD.forge.z + 1.35, 0.34, n ? 4 : 0]);
    }

    if (Q.shops.chaux >= 1) {
      for (const [x, z, k] of [[-0.22, 2.02, 0.2], [0.24, 1.86, 0.25], [0.02, 1.62, 0.3]]) {
        liste.push([YARD.chaux.x - x, GND + 0.3, YARD.chaux.z - z, k, k > 0.28 && n ? 5 : 0]);
      }
    }

    if (n) {
      for (const [x, z] of [
        [-8, 27.4], [-3.4, 27.6], [7.4, 27], [-34, 29.4], [33, 29.6], [-79, 4.5], [-79, -4.5],
        [60, 10],
      ]) {
        liste.push([x, GND + 1.9, z, 0.26, 3.4]);
      }
    }

    const xa = this.plan.D.xC - 1.6;
    const nk = 1 + 15 * this.night;
    G.uCier.value[0].set(xa - 0.35, 2.35, 0, Q.flags.sacre ? 0.13 * nk : 0);
    G.uCier.value[1].set(0, 7.9, 0, Q.flags.sacre ? 0.18 * nk : 0);
    G.uCier.value[2].set(this.plan.D.oR + 2.0, 2.0, this.plan.D.xC, Q.flags.sacre ? 0.07 * nk : 0);
    if (Q.flags.sacre) {
      for (let i = 0; i < 24; i++) {
        if (i % 3) {
          const a = (i / 24) * 2 * Math.PI;
          liste.push([1.7 * Math.cos(a), 7.925, 1.7 * Math.sin(a), 0.05, 0]);
        }
      }
    }

    if (Q.flags.sacre) {
      for (const z of [-1.12, 1.12]) {
        liste.push([xa - 0.2, 2.41, z, 0.075, 0]);
      }

      for (const [x, z] of [[-3.7, -2.2], [-3.7, 2.2], [-6, -2.6], [-6, 2.6]]) {
        liste.push([xa + x, 1.75, z, 0.1, n ? 2.6 : 0, 0.05]);
      }

      const dims = this.plan.D;
      const r = dims.oR + 2.12;
      for (const a of HEMI.bays) {
        for (const s of [-0.62, 0.62]) {
          liste.push([
            dims.xC + r * Math.cos(a) - s * Math.sin(a), 1.795, r * Math.sin(a) + s * Math.cos(a),
            0.058, 0,
          ]);
        }
      }
    }

    if (this.brasier) {
      liste.push(...this.brasier);
    }

    this.fx.setFlames(liste);
  }

  poussieres(dt, sp) {
    if (sp <= 0 || this.night > 0.6 || this.meteo.pluie > 0.3 || this.hiver > 0.4) {
      return;
    }

    if (Math.random() < dt * 1.6 * sp) {
      const a = this.ctx.digs[0];
      const w = this.ctx.works[0];
      if (a && Math.random() < 0.6) {
        const trouve = this.habitants.A.find(
          (element) => element.key?.startsWith('dig') && Math.random() < 0.3,
        );
        if (trouve) {
          this.fx.puff(
            trouve.x,
            trouve.y + 0.5,
            trouve.z,
            0.8,
            [0.46, 0.37, 0.25],
            [0.2, 0.5, 0.2],
            1.8,
          );
        }
      } else if (w) {
        const liste = this.batiment.active(w.id);
        const i = liste[floor(Math.random() * liste.length)];
        const point = i && this.batiment.front(i);
        if (point && i.p.mat !== 'craft') {
          this.fx.puff(
            point.x,
            point.y + 0.2,
            point.z,
            0.7,
            [0.72, 0.67, 0.56],
            [0.1, 0.3, 0.1],
            1.6,
          );
        }
      }
    }

    if (this.ctx.has.loge && Math.random() < dt * 2.2 * sp) {
      const i = floor(Math.random() * min(12, this.ctx.staff.tailleurs));
      this.fx.puff(
        YARD.loge.x - 7.2 + (i % 6) * 2.9,
        GND + 1,
        YARD.loge.z + (i < 6 ? -1.7 : 1.6),
        0.45,
        [0.8, 0.76, 0.66],
        [0, 0.2, 0],
        1.3,
      );
    }
  }

  /** Chaque goutte éclate au sol, devant l'œil, là où rien ne l'arrête. */
  gouttes(dt) {
    const pluie = this.meteo.pluie;
    const camera = this.rendu.camera;
    const position = camera.position;
    if (pluie < 0.05 || !dt || !this.habitants) {
      return;
    }

    const elements = camera.matrixWorld.elements;
    const angle = Math.atan2(-elements[8], -elements[10]);
    const value = this.fx.cover.value;
    this.gt = (this.gt || 0) + min(0.05, dt) * 620 * pluie * (this.qualite.pluie ?? 1);
    for (; this.gt > 1; this.gt--) {
      const r = 1.3 + 13 * Math.random() ** 1.5;
      const b = angle + (Math.random() - 0.5) * (camera.aspect < 1 ? 0.85 : 1.7);
      const x = position.x + Math.sin(b) * r;
      const z = position.z + Math.cos(b) * r;
      const y = this.habitants.ground(x, z);
      if (position.y - y > 6) {
        continue;
      }

      let sec = 0;
      for (let i = 0; i < 5; i++) {
        const q = value[i];
        if (x > q.x && x < q.y && abs(z) < q.z && y < q.w) {
          sec = 1;
        }
      }

      {
        const q = value[5];
        const h = x > q.y ? Math.hypot(x - q.y, z) : abs(z);
        if (x > q.x && h > 6.1 && h < q.z && y < q.w) {
          sec = 1;
        }
      }

      {
        const q = this.fx.abri.value;
        if (abs(x - q.x) < q.z && abs(z - q.y) < q.w) {
          sec = 1;
        }
      }

      if (!sec) {
        this.fx.goutte(x, y, z);
      }
    }
  }

  /** Zones couvertes : la pluie s'y arrête. */
  toits() {
    {
      const maison = this.yard.maison;
      const C = CHAUMIERE;
      if (maison.m.visible) {
        this.fx.abri.value.set(C.x, C.z, C.L + 0.5, C.l + 0.5);
      } else {
        this.fx.abri.value.set(0, 0, -1, -1);
      }
    }

    const dims = this.plan.D;
    const value = this.fx.cover.value;
    const v = this.avancements;
    const xm = dims.xM;
    const s = (i, x0, x1, z, id, y) => value[i].set(x0, x1, z, (v[id] || 0) >= 0.98 ? y : -99);
    s(0, DW, dims.xC + 11.5, 12.4, 'ch-char', dims.yW + 4);
    s(1, -DW, DW, dims.zT, 'tr-char', dims.yW + 4);
    s(2, xm, -DW, 12.4, 'n1-char', dims.yW + 4);
    s(3, dims.xN, xm, 12.4, 'n2-char', dims.yW + 4);
    s(4, dims.xF, dims.xN, 18, 'fa-rose', dims.yW);
    value[5].set(DW, dims.xC, 13.1, (v['ch-vbas'] || 0) >= 0.98 ? dims.yT : -99);
  }

  // ── Engins de levage ───────────────────────────────────────────────────────
  engins(S) {
    if (S.s.grue === false) {
      return [];
    }

    const liste = [];
    const used = new Set();
    const mx = this.qualite === 'basse' || this.rendu.q.leger ? 2 : 3;
    if (S.bel < 0.05 && !this.actifs.some((i) => /char|fleche/.test(i))) {
      return liste;
    }

    const ids = this.actifs
      .filter((id) => !/fond$|sol$|ver$|vbas$|flec[NS]$|^fleche$/.test(id))
      .sort(
        (premier, second) =>
          S.s.works[second].prio - S.s.works[premier].prio ||
          this.avancements[premier] - this.avancements[second],
      );
    for (const id of ids) {
      if (liste.length >= mx) {
        break;
      }

      const point = this.poste(id);
      if (!point) {
        continue;
      }

      const k = round(point.x / 9) + '_' + round(point.z / 9);
      if (used.has(k)) {
        continue;
      }

      used.add(k);
      liste.push(point);
    }

    return liste;
  }

  /**
   * Poste de la grue servant un ouvrage. Les postes bougent par paliers pour laisser la machine
   * travailler.
   */
  poste(id) {
    const batiment = this.batiment;
    const dims = this.plan.D;
    const k = kindOf(id);
    const A = batiment.active(id);
    if (!A.length) {
      return null;
    }

    let point = null;
    let it = null;
    for (const i of A) {
      if (/frontButt|turret/.test(i.p.key) && A.length > 1) {
        continue;
      }

      const q = batiment.front(i);
      if (q && (!point || (i.p.z > 0.5 && !(it.p.z > 0.5)))) {
        point = q;
        it = i;
      }
    }

    if (!point) {
      return null;
    }

    const sens = point.z >= -0.5 ? 1 : -1;
    const qx = (v) => round(v / 3.125) * 3.125;
    const load =
      k === 'char' || k === 'cloches' ? (this.avancements[id] > 0.56 ? 'plomb' : 'bois') : 'bloc';
    let g = null;
    const tow = (y, top = 22) => GND + max(0, ceil((min(y - 4.6, top) - GND) / TOWH)) * TOWH;
    if (/^(murs|trib|arcs)$/.test(k) && zoneOf(id) !== 'tr') {
      if (point.x > dims.xC + 1) {
        const part = clamp(round(atan2(point.z, point.x - dims.xC) / 0.3) * 0.3, -1.25, 1.25);
        const r = R2 + 10.2;
        const cosinus = cos(part);
        const n = sin(part);
        const at = (q, y) => [dims.xC + cosinus * q, y, n * q];
        const p = at(r, tow(point.y));
        const dr = at(r - 5.4, min(point.y + 0.3, p[1] + 6));
        const pk = [p[0] - n * 4.6, GND, p[2] + cosinus * 4.6];
        g = { x: p[0], y: p[1], z: p[2], tower: 1, pick: pk, drop: dr };
      } else {
        const x = qx(point.x) + 1.6;
        const y = tow(point.y);
        g = {
          x,
          y,
          z: sens * 18.9,
          tower: 1,
          pick: [x + 4.2, GND, sens * 21.6],
          drop: [clamp(point.x, x - 3, x + 2), min(point.y + 0.3, y + 6), sens * 14.2],
        };
      }
    } else if (k === 'haut' && zoneOf(id) !== 'tr') {
      const x = qx(point.x);
      const y = dims.yF + 0.12;
      if (point.x > dims.xC + 1) {
        const part = clamp(round(atan2(point.z, point.x - dims.xC) / 0.3) * 0.3, -1.3, 1.3);
        const cosinus = cos(part);
        const n = sin(part);
        g = {
          x: dims.xC + cosinus * 9.5,
          y,
          z: n * 9.5,
          pick: [dims.xC + cosinus * 15.3, GND, n * 15.3],
          drop: [dims.xC + cosinus * 6.9 - n * 1.6, min(point.y, y + 5.8), n * 6.9 + cosinus * 1.6],
        };
      } else {
        g = {
          x,
          y,
          z: sens * 9.4,
          pick: [x + 0.6, GND, sens * 15.1],
          drop: [x - 1.4, min(point.y, y + 5.8), sens * 7.0],
        };
      }
    } else if (k === 'char' && zoneOf(id) !== 'tr') {
      const x = clamp(qx(point.x), dims.xF + 5, dims.xC - 2);
      g = {
        x,
        y: dims.yW + 0.5,
        z: 0,
        deck: 0,
        pick: [x + 4.4, 0.1, 2.2],
        drop: [x - 4.4, dims.yW + 1.6, -1.4],
      };
    } else if (/^(murs|haut)$/.test(k)) {
      const cote = point.x >= 0 ? 1 : -1;
      const y = tow(point.y, 26);
      g = {
        x: cote * 11.6,
        y,
        z: sens * 19.6,
        tower: 1,
        pick: [cote * 14.8, GND, sens * 23.2],
        drop: [cote * 7.4, min(point.y + 0.3, y + 6), sens * 16.4],
      };
    } else if (k === 'char' || k === 'cloches') {
      const c = k === 'cloches';
      if (c) {
        return null;
      }

      g = {
        x: 0,
        y: dims.yW + 0.5,
        z: 0,
        deck: 0,
        pick: [4.4, 0.1, 2.2],
        drop: [-4.4, dims.yW + 1.6, -1.4],
      };
    } else if (k === 'port' && point.y < 15) {
      const y = tow(point.y, 12);
      g = {
        x: dims.xF - 8.4,
        y,
        z: sens * 6.3,
        tower: 1,
        pick: [dims.xF - 12, GND, sens * 9.6],
        drop: [dims.xF - 2.9, min(point.y + 0.3, y + 6), sens * 6.3],
      };
    } else if (/^(port|rose|tour)$/.test(k)) {
      const z = k === 'tour' ? (id.endsWith('N') ? -12.5 : 12.5) : sens * 12.5;
      const xm = dims.xN - M;
      const y = round((point.y - 0.8) / 1.6) * 1.6;
      g = {
        x: xm,
        y: max(3, y),
        z,
        deck: 0,
        pick: [xm + 3.6, 0.1, z + 2.4],
        drop: [xm - 4.4, y + 1.6, z - 3.2],
      };
    } else {
      return null;
    }

    g.load = load;
    g.id = id;
    const o = this.cg[id];
    if (o && hypot(o.x - g.x, o.y - g.y, o.z - g.z) < 2.2) {
      o.drop = g.drop;
      return o;
    }

    const trouve = this.echafaudages.cranes.find((crane) => crane.goal === o);
    if (o && trouve && trouve.has && (this.tg = (this.tg || 0) + 1) < 900) {
      return o;
    }

    this.tg = 0;
    return (this.cg[id] = g);
  }

  // ── Image ──────────────────────────────────────────────────────────────────
  /** Géométrie simplifiée au loin. */
  lod(tout = false) {
    const position = this.rendu.camera.position;
    const k0 = ((this.photo ? 3 : 1) * 40) / max(12, this.rendu.camera.fov);
    const D = LODD[this.qualite] * k0;
    const D2 = LOIN[this.qualite] * k0;
    const items = this.batiment.items;
    const nombre = items.length;
    const s = this.li || 0;
    const point = (this.ou_ ||= { x: 1e6, y: 0, z: 0 });
    const m =
      tout || hypot(position.x - point.x, position.y - point.y, position.z - point.z) > 5
        ? nombre
        : min(nombre, 180);
    point.x = position.x;
    point.y = position.y;
    point.z =
      position.z; /* le regard saute ailleurs : tout de suite les bons modèles, sinon ceux du lointain restent un instant sous le nez, pleins de trous */
    const vu = (it) => {
      const maillage = it.m;
      if (!maillage.visible || it.p.mat === 'glass') {
        return;
      }

      const u = maillage.userData;
      const w = maillage.ws;
      const d =
        (hypot(w.center.x - position.x, w.center.y - position.y, w.center.z - position.z) -
          w.radius) /
        (it.p.prox || 1);
      const f = u.far || 0;
      const far = d > D2 * (f > 1 ? 0.94 : 1.04) ? 2 : d > D * (f ? 0.94 : 1.04) ? 1 : 0;
      u.far = far;
      const part = it.part;
      const g =
        it.prog < 1.5
          ? part.geo
          : far === 2
            ? part.coarse
            : far
              ? part.mid || part.coarse
              : part.done;
      if (g && maillage.geometry !== g) {
        maillage.geometry = g;
        u.full = g;
      }
    };

    for (let k = 0; k < m; k++) {
      vu(items[(s + k) % nombre]);
    }

    this.town.pieces.forEach(vu);
    this.li = (s + m) % nombre;
  }

  focus(v) {
    const rendu = this.rendu;
    const g = this.cameraLibre.c;
    if (v) {
      rendu.focus[0] = v;
      return;
    }

    const part = clamp(g.d * 0.55, 9, 92);
    rendu.focus[0] = { x: g.x, y: g.y, z: g.z, half: part };
    rendu.focus[1] = { x: (this.plan.D.xF + 34) / 2, y: 18, z: 0, half: 100 };
  }

  render(dt) {
    this.lod();
    this.batiment.range();
    this.W2(dt);
    this.herbe?.update(this.jour);
    const G0 = this.matiereFantome.uniforms.uK;
    const t = this.ghostOn ? 1 : 0;
    G0.value = damp(G0.value, t, 6, dt);
    if (!t && G0.value < 0.01 && this.ghosts.length) {
      this.clearGhost();
    }

    if (this.shake > 0) {
      this.shake = max(0, this.shake - dt);
      const k = this.shake * 0.12;
      const position = this.rendu.camera.position;
      position.x += (Math.random() - 0.5) * k;
      position.y += (Math.random() - 0.5) * k;
      this.rendu.camera.updateMatrixWorld();
    }

    this.rendu.render(dt);
  }

  W2(dt) {
    G.uTime.value += dt;
    this.fx.update(dt, this.meteo, this.night);
  }

  // ── Épure (aperçu d'un ouvrage) ────────────────────────────────────────────
  /** Montre en transparence un ouvrage à venir, ou plusieurs à la fois. */
  ghost(gid, col) {
    const ids = Array.isArray(gid) ? gid : gid ? [gid] : [];
    gid = ids.join() || null;
    if (this.gid === gid) {
      this.ghostOn = !!gid;
      return;
    }

    this.clearGhost();
    this.gid = gid;
    this.ghostOn = !!gid;
    if (!gid) {
      return;
    }

    if (col) {
      this.matiereFantome.uniforms.uCol.value.fromArray(col);
    }

    let y0 = 99;
    let y1 = -9;
    for (const it of ids.flatMap((i) => this.batiment.by[i] || [])) {
      const maillage = new THREE.Mesh(it.part.coarse || it.part.geo, this.matiereFantome);
      maillage.matrixAutoUpdate = false;
      maillage.matrixWorldAutoUpdate = false;
      maillage.matrixWorld.copy(it.m.matrixWorld);
      maillage.ws = it.m.ws;
      maillage.renderOrder = 65;
      this.rendu.scene.add(maillage);
      this.ghosts.push(maillage);
      y0 = min(y0, it.m.ws.center.y - it.m.ws.radius);
      y1 = max(y1, it.m.ws.center.y + it.m.ws.radius);
    }

    this.matiereFantome.uniforms.uSweep.value.set(y0, y1 + 4);
    this.matiereFantome.uniforms.uK.value = 0;
  }

  clearGhost() {
    for (const ghost of this.ghosts) {
      this.rendu.scene.remove(ghost);
    }

    this.ghosts = [];
    this.gid = null;
  }

  /** Point de vue sur un ouvrage. */
  vue(id) {
    const L = this.batiment.by[id];
    if (!L) {
      return null;
    }

    const dims = this.plan.D;
    let x0 = 1e9;
    let x1 = -1e9;
    let y0 = 1e9;
    let y1 = -1e9;
    let zs = 0;
    const A = this.batiment.active(id);
    const S = A.length ? A : L;
    for (const it of S) {
      const c = it.m.ws;
      x0 = min(x0, c.center.x - c.radius * 0.6);
      x1 = max(x1, c.center.x + c.radius * 0.6);
      y0 = min(y0, c.center.y - c.radius * 0.5);
      y1 = max(y1, c.center.y + c.radius * 0.5);
    }

    const x = (x0 + x1) / 2;
    const y = clamp((y0 + y1) / 2, 1, 70);
    const sz = max(x1 - x0, (y1 - y0) * 1.3, 14);
    const k = kindOf(id);
    const dedans =
      /vout|sol|ver/.test(k) &&
      (this.avancements[zoneOf(id) + '-haut'] || this.avancements['tr-haut'] || 0) > 0.9;
    if (dedans) {
      return {
        x: clamp(x, dims.xF + 8, dims.xC - 4),
        y: k === 'vout' ? 14 : 8,
        z: 0,
        d: 17,
        a: -PI / 2 + 0.12,
        e: k === 'vout' ? 0.02 : 0.1,
      };
    }

    const a = zoneOf(id) === 'fa' ? -1.05 : zoneOf(id) === 'ch' ? 0.62 : 0.1;
    return {
      x,
      y,
      z: 0,
      d: clamp(sz * 1.25 + 26, 34, 150),
      a,
      e: k === 'fond' ? 0.62 : k === 'char' ? 0.5 : 0.3,
    };
  }

  /** Ouvrage sous le pointeur (coordonnées normalisées). */
  pick(nx, ny) {
    const camera = this.rendu.camera;
    const position = camera.position;
    const point = new THREE.Vector3(nx, ny, 0.5).unproject(camera).sub(position).normalize();
    let best = null;
    let bt = 1e9;
    for (const item of this.batiment.items) {
      const m = item.m;
      if (!m.visible || item.p.flat || item.p.found) {
        continue;
      }

      const w = m.ws;
      const lx = w.center.x - position.x;
      const ly = w.center.y - position.y;
      const lz = w.center.z - position.z;
      const b = lx * point.x + ly * point.y + lz * point.z;
      if (b < 0 && lx * lx + ly * ly + lz * lz > w.radius * w.radius) {
        continue;
      }

      if (lx * lx + ly * ly + lz * lz - b * b > w.radius * w.radius) {
        continue;
      }

      const boundingBox = item.part.geo.boundingBox;
      const cosinus = cos(item.p.ang);
      const sinus = sin(item.p.ang);
      const px = position.x - item.p.x;
      const pz = position.z - item.p.z;
      const O = [cosinus * px - sinus * pz, position.y - item.p.y, sinus * px + cosinus * pz];
      const V = [cosinus * point.x - sinus * point.z, point.y, sinus * point.x + cosinus * point.z];
      const A = [boundingBox.min.x, boundingBox.min.y, boundingBox.min.z];
      const E = [boundingBox.max.x, boundingBox.max.y, boundingBox.max.z];
      let t0 = 0;
      let t1 = 1e9;
      for (let k = 0; k < 3; k++) {
        const iv = 1 / (V[k] || 1e-9);
        let a = (A[k] - O[k]) * iv;
        let e = (E[k] - O[k]) * iv;
        if (a > e) {
          [a, e] = [e, a];
        }

        t0 = max(t0, a);
        t1 = min(t1, e);
      }

      if (t0 < t1 && t0 < bt) {
        bt = t0;
        best = item;
      }
    }

    return best
      ? {
          id: best.p.o,
          it: best,
          t: bt,
          x: position.x + point.x * bt,
          y: position.y + point.y * bt,
          z: position.z + point.z * bt,
        }
      : null;
  }
}
