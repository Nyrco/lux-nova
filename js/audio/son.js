import { YARD } from '../world/site.js';
import { clamp, damp } from '../core/util.js';
const { PI, sin, cos, pow, min, max, abs, floor, hypot, random: R, exp } = Math;
const pick = (liste) => liste[floor(R() * liste.length)];
const entre = (a, b) => a + (b - a) * R();

// Tout est fabriqué à la volée : aucun enregistrement. Pierre, fer, bois, vent, cloches et voix
// d'hommes.
/** Formants des voyelles chantées : fréquence, force, largeur. */
const VOY = {
  a: [[690, 1, 95], [1110, 0.52, 110], [2650, 0.34, 170], [3350, 0.15, 220]],
  o: [[430, 1, 75], [800, 0.4, 90], [2600, 0.2, 170], [3250, 0.1, 220]],
  e: [[410, 1, 75], [1720, 0.34, 120], [2560, 0.3, 170], [3300, 0.13, 220]],
  i: [[290, 1, 60], [2020, 0.26, 120], [2800, 0.26, 170], [3400, 0.1, 220]],
  u: [[320, 1, 65], [700, 0.24, 80], [2500, 0.1, 170], [3200, 0.05, 220]],
};
/** Partiels d'une cloche fondue au trousseau : bourdon, prime, tierce mineure, quinte, nominal… */
const CLOCHE = [
  [0.5, 0.55, 1], [1, 0.8, 0.72], [1.19, 0.62, 0.56], [1.5, 0.3, 0.42], [2, 1, 0.38],
  [2.52, 0.26, 0.24], [3.01, 0.34, 0.2], [4.1, 0.22, 0.13], [5.4, 0.12, 0.08], [6.8, 0.07, 0.05],
];
const DORIEN = [1, 9 / 8, 32 / 27, 4 / 3, 3 / 2, 27 / 16, 16 / 9];
const deg = (n, base) => {
  const o = floor(n / 7);
  return base * DORIEN[n - o * 7] * pow(2, o);
};

export class Son {
  constructor(v, ctx = null) {
    this.v = { musique: 0.7, bruits: 0.8, ...v };
    this.x = null;
    this.pan = 0;
    this.t = 0;
    this.th = 0;
    this.hv = null;
    this.mus = 0;
    this.att = 14;
    this.sil = 0;
    this.ear = { x: 0, y: 10, z: 60, rx: 1, rz: 0 };
    if (ctx) {
      this.monte(ctx);
    }
  }

  /** À appeler depuis un geste de l'utilisateur : les navigateurs l'exigent. */
  reveille() {
    if (this.x) {
      if (this.x.state === 'suspended' && !document.hidden) {
        this.x.resume?.().catch(() => {});
      }

      return;
    }

    const audioContext = window.AudioContext || window.webkitAudioContext;
    if (!audioContext) {
      return;
    }

    try {
      this.monte(new audioContext({ latencyHint: 'playback' }));
      this.x.resume?.().catch?.(() => {});
    } catch {
      this.x = null;
    }
  }

  dort(b) {
    if (!this.x) {
      return;
    }

    (b ? this.x.suspend?.() : this.x.resume?.())?.catch?.(() => {});
  }

  regle(v) {
    Object.assign(this.v, v);
    if (!this.x) {
      return;
    }

    const t = this.x.currentTime;
    this.gm.gain.setTargetAtTime(this.v.musique ** 1.6, t, 0.08);
    this.gb.gain.setTargetAtTime(this.v.bruits ** 1.6, t, 0.08);
  }

  // ── Table de mixage ────────────────────────────────────────────────────────
  monte(x) {
    this.x = x;
    const g = (v = 1) => {
      const volume = x.createGain();
      volume.gain.value = v;
      return volume;
    };

    const out = (this.out = g(0.9));
    const co = x.createDynamicsCompressor();
    co.threshold.value = -15;
    co.ratio.value = 5;
    co.attack.value = 0.004;
    co.release.value = 0.22;
    out.connect(co).connect(x.destination);
    this.gm = g(this.v.musique ** 1.6);
    this.gb = g(this.v.bruits ** 1.6);
    this.duc = g(1);
    this.gm.connect(out);
    this.gb.connect(this.duc).connect(out);
    const noeud = (this.cv = x.createConvolver());
    noeud.buffer = this.nef(4.6);
    this.rev = g(0.5);
    noeud.connect(this.rev).connect(out);
    this.em = g(0.55);
    this.gm.connect(this.em).connect(noeud);
    this.eb = g(0.08);
    this.duc.connect(this.eb).connect(noeud);
    this.sourd = x.createBiquadFilter();
    this.sourd.type = 'lowpass';
    this.sourd.frequency.value = 16000;
    this.sourd.connect(this.gb); // bruits du dehors, étouffés par les murs
    const nombre = floor(x.sampleRate * 3.1);
    this.blanc = x.createBuffer(1, nombre, x.sampleRate);
    this.brun = x.createBuffer(1, nombre, x.sampleRate);
    const w = this.blanc.getChannelData(0);
    const b = this.brun.getChannelData(0);
    let q = 0;
    for (let i = 0; i < nombre; i++) {
      w[i] = R() * 2 - 1;
      q = (q + 0.022 * w[i]) / 1.022;
      b[i] = q * 3.4;
    }

    for (let i = 0; i < 2400; i++) {
      const k = i / 2400;
      w[i] = w[i] * k + w[nombre - 2400 + i] * (1 - k);
      b[i] = b[i] * k + b[nombre - 2400 + i] * (1 - k);
    }

    const boucle = (buf, f1, q1, type, bus) => {
      const source = x.createBufferSource();
      const filtre = x.createBiquadFilter();
      const a = g(0);
      source.buffer = buf;
      source.loop = true;
      source.loopEnd = (nombre - 2400) / x.sampleRate;
      filtre.type = type;
      filtre.frequency.value = f1;
      filtre.Q.value = q1;
      source.connect(filtre).connect(a).connect(bus);
      source.start(0, R() * 2);
      return { f: filtre, a };
    };

    this.vent = boucle(this.brun, 420, 0.6, 'bandpass', this.sourd);
    this.vent2 = boucle(this.blanc, 900, 2.4, 'bandpass', this.sourd);
    this.pluie = boucle(this.blanc, 3300, 0.35, 'bandpass', this.sourd);
    this.gens = boucle(this.brun, 640, 1.1, 'bandpass', this.sourd);
    this.eau = boucle(this.blanc, 780, 0.5, 'bandpass', this.sourd);
    this.feu = boucle(this.brun, 180, 0.7, 'lowpass', this.sourd);
  }

  /** Réponse d'une nef : premières réflexions, puis longue traîne qui s'assombrit. */
  nef(d) {
    const x = this.x;
    const nombre = floor(x.sampleRate * d);
    const tampon = x.createBuffer(2, nombre, x.sampleRate);
    for (let c = 0; c < 2; c++) {
      const a = tampon.getChannelData(c);
      let l = 0;
      for (let i = 0; i < nombre; i++) {
        const t = i / x.sampleRate;
        const k = clamp(0.75 - t * 0.22, 0.12, 0.75);
        l += (R() * 2 - 1 - l) * k;
        a[i] = l * exp(-t * 1.55) * min(1, t / 0.025);
      }

      for (const [t, v] of [
        [0.017, 0.5], [0.031, 0.42], [0.043, 0.36], [0.061, 0.3], [0.083, 0.24], [0.112, 0.18],
      ]) {
        a[floor((t + c * 0.0037) * x.sampleRate)] += v * (c ? -1 : 1);
      }
    }

    return tampon;
  }

  /** Sortie placée dans l'espace, relative à la caméra. */
  lieu(p, v = 1, bus = null, portee = 34) {
    const x = this.x;
    const ear = this.ear;
    const volume = x.createGain();
    let d = 0;
    let pan = 0;
    if (p) {
      const dx = p[0] - ear.x;
      const dy = p[1] - ear.y;
      const dz = p[2] - ear.z;
      d = hypot(dx, dy, dz);
      pan = clamp(((dx * ear.rx + dz * ear.rz) / max(d, 4)) * 0.85, -0.85, 0.85);
    }

    const att = p ? 1 / (1 + pow(d / portee, 1.5)) : 1;
    volume.gain.value = v * att;
    volume._v = v * att;
    let noeud = volume;
    if (d > 30) {
      const filtre = x.createBiquadFilter();
      filtre.type = 'lowpass';
      filtre.frequency.value = max(1400, 15000 - (d * 82 * 34) / portee);
      noeud.connect(filtre);
      noeud = filtre;
    }

    if (x.createStereoPanner && p) {
      const s = x.createStereoPanner();
      s.pan.value = pan;
      noeud.connect(s);
      noeud = s;
    }

    noeud.connect(bus || (p ? this.sourd : this.gb));
    return volume;
  }

  // ── Matières ───────────────────────────────────────────────────────────────
  /** Partiel amorti. */
  ton(o, f, t, d, v, f2 = 0, type = 'sine') {
    const x = this.x;
    const oscillateur = x.createOscillator();
    const volume = x.createGain();
    oscillateur.type = type;
    oscillateur.frequency.setValueAtTime(f, t);
    if (f2) {
      oscillateur.frequency.exponentialRampToValueAtTime(max(20, f2), t + d * 0.8);
    }

    volume.gain.setValueAtTime(0, t);
    volume.gain.linearRampToValueAtTime(v, t + 0.0018);
    volume.gain.exponentialRampToValueAtTime(0.0001, t + d);
    oscillateur.connect(volume).connect(o);
    oscillateur.start(t);
    oscillateur.stop(t + d + 0.03);
    return oscillateur;
  }

  /** Souffle filtré. */
  bruit(o, t, d, v, f, q = 1, type = 'bandpass', f2 = 0, att = 0.002, brun = false) {
    const x = this.x;
    const source = x.createBufferSource();
    const filtre = x.createBiquadFilter();
    const volume = x.createGain();
    source.buffer = brun ? this.brun : this.blanc;
    filtre.type = type;
    filtre.Q.value = q;
    filtre.frequency.setValueAtTime(f, t);
    if (f2) {
      filtre.frequency.exponentialRampToValueAtTime(max(30, f2), t + d);
    }

    volume.gain.setValueAtTime(0, t);
    volume.gain.linearRampToValueAtTime(v, t + att);
    volume.gain.exponentialRampToValueAtTime(0.0001, t + max(att + 0.01, d));
    source.connect(filtre).connect(volume).connect(o);
    source.start(t, R() * 2.2, d + 0.1);
  }

  tac(o, t, v = 1, h = 1) {
    const f = entre(2300, 3100) * h;
    this.bruit(o, t, 0.018, 0.5 * v, 5200, 0.7);
    this.ton(o, f, t, 0.055, 0.2 * v);
    this.ton(o, f * 1.71, t, 0.035, 0.13 * v);
    this.ton(o, f * 0.43, t, 0.05, 0.16 * v);
  }

  coup(o, t, v = 1, f = 170) {
    this.ton(o, f * entre(0.94, 1.06), t, 0.13, 0.7 * v, f * 0.6);
    this.ton(o, f * 2.7, t, 0.05, 0.22 * v);
    this.bruit(o, t, 0.03, 0.4 * v, 1500, 0.8);
  }

  enclume(o, t, v = 1) {
    const f = entre(1010, 1060);
    for (const [k, a, d] of [
      [1, 0.22, 0.9], [2.76, 0.2, 0.7], [4.12, 0.13, 0.5], [5.4, 0.1, 0.36], [8.9, 0.05, 0.2],
    ]) {
      this.ton(o, f * k, t, d, a * v);
    }

    this.bruit(o, t, 0.02, 0.3 * v, 6000, 0.8);
  }

  sourde(o, t, v = 1) {
    this.ton(o, entre(72, 88), t, 0.32, 0.95 * v, 44);
    this.bruit(o, t, 0.14, 0.5 * v, 420, 0.8, 'lowpass');
    this.bruit(o, t + 0.012, 0.22, 0.12 * v, 2400, 0.8);
  }

  grincement(o, t, d = 0.9, v = 1, f = 74) {
    const x = this.x;
    const oscillateur = x.createOscillator();
    const filtre = x.createBiquadFilter();
    const volume = x.createGain();
    oscillateur.type = 'sawtooth';
    oscillateur.frequency.setValueAtTime(f, t);
    let u = 0;
    while (u < d) {
      u += entre(0.04, 0.12);
      oscillateur.frequency.linearRampToValueAtTime(f * entre(0.82, 1.35), t + u);
    }

    filtre.type = 'bandpass';
    filtre.Q.value = 7;
    filtre.frequency.setValueAtTime(entre(520, 760), t);
    filtre.frequency.linearRampToValueAtTime(entre(700, 1050), t + d);
    volume.gain.setValueAtTime(0, t);
    volume.gain.linearRampToValueAtTime(0.5 * v, t + d * 0.3);
    volume.gain.linearRampToValueAtTime(0.28 * v, t + d * 0.7);
    volume.gain.linearRampToValueAtTime(0, t + d);
    oscillateur.connect(filtre).connect(volume).connect(o);
    oscillateur.start(t);
    oscillateur.stop(t + d + 0.02);
  }

  cloche(o, f, t, v = 1, long = 1) {
    for (const [k, a, d] of CLOCHE) {
      const w = (k < 1 ? 0.9 : 0.7) * a * v * 0.17;
      const dd = max(0.4, 11 * d * long * pow(300 / f, 0.3));
      this.ton(o, f * k, t, dd, w);
      if (k <= 2) {
        this.ton(o, f * k * 1.0016, t, dd * 0.9, w * 0.5);
      }
    }

    this.bruit(o, t, 0.05, 0.12 * v, f * 7, 0.7);
  }

  /**
   * Une cloche nommée. f : sa note ; sorte : 0 juste, 1 trop de cuivre (elle tousse), 2 trop
   * d'étain (haute et dure), 3 fêlée ; ou : d'où elle vient.
   */
  sonne(f, { v = 1, long = 1, sorte = 0, ou = null, portee = 60 } = {}) {
    const x = this.x;
    if (!x || (x.state === 'suspended' && !this.test)) {
      return;
    }

    const t = x.currentTime + 0.005;
    const g = this.lieu(ou, 1.25 * v, this.gb, portee);
    if (sorte === 1) {
      this.cloche(g, f * 0.97, t, 0.55, 0.045);
      this.coup(g, t, 0.9, f * 0.62);
      this.ton(g, f * 1.12, t, 0.22, 0.2, f * 1.02);
      this.bruit(g, t, 0.1, 0.3, f * 2.4, 0.8);
      return;
    }

    if (sorte === 2) {
      this.cloche(g, f * 1.19, t, 0.95, long * 0.5);
      for (const k of [4.1, 5.4, 6.8]) {
        this.ton(g, f * 1.19 * k, t, 0.7, 0.07);
      }

      this.tac(g, t, 0.5, 1.2);
      return;
    }

    if (sorte === 3) {
      for (const [k, a, d] of [
        [0.5, 0.5, 0.5], [1, 0.7, 0.42], [1.19, 0.55, 0.38], [1.5, 0.3, 0.3], [2, 0.8, 0.26],
        [2.6, 0.3, 0.2],
      ]) {
        for (const e of [1, 1.034]) {
          this.ton(g, f * k * e, t, d, a * 0.16);
        }
      }

      for (let i = 0; i < 11; i++) {
        this.bruit(g, t + 0.004 + i * 0.026, 0.022, 0.42 * (1 - i / 11), f * 6.5, 2.2);
      }

      this.coup(g, t, 0.5, f * 0.8);
      return;
    }

    this.cloche(g, f, t, 1, long);
    this.coup(g, t, 0.22, f * 1.4);
  }

  corde(o, f, t, d = 1.6, v = 1) {
    for (let k = 1; k < 7; k++) {
      this.ton(
        o,
        f * k * (1 + k * k * 0.0003),
        t,
        d / pow(k, 0.8),
        (v * 0.26) / pow(k, 1.25),
        0,
        k === 1 ? 'triangle' : 'sine',
      );
    }

    this.bruit(o, t, 0.012, 0.12 * v, 3000, 1);
  }

  piece(o, t, v = 1) {
    const f = entre(4100, 5600);
    this.ton(o, f, t, 0.22, 0.1 * v);
    this.ton(o, f * 1.47, t, 0.16, 0.08 * v);
    this.ton(o, f * 2.11, t, 0.1, 0.05 * v);
  }

  /** Chœur d'hommes sur une ligne : notes liées, une voyelle par ligne. */
  chant(o, liste, t0, { v = 1, voy = 'a', n: nombre = 3, souffle = 0.12 } = {}) {
    if (!liste.length) {
      return t0;
    }

    const x = this.x;
    const fin = liste.reduce((total, valeur) => max(total, valeur.t + valeur.d), 0) + t0;
    const mix = x.createGain();
    const env = x.createGain();
    mix.gain.value = 0.16 / nombre;
    env.gain.setValueAtTime(0, t0);
    const filtre = x.createBiquadFilter();
    filtre.type = 'lowpass';
    filtre.frequency.value = 4200;
    mix.connect(filtre);
    for (const [f, a, w] of VOY[voy]) {
      const b = x.createBiquadFilter();
      const g = x.createGain();
      b.type = 'bandpass';
      b.frequency.value = f;
      b.Q.value = f / w;
      g.gain.value = a * 3.2;
      filtre.connect(b).connect(g).connect(env);
    }

    const volume = x.createGain();
    volume.gain.value = 0.1;
    filtre.connect(volume).connect(env);
    env.connect(o);
    {
      const source = x.createBufferSource();
      const wg = x.createGain();
      source.buffer = this.blanc;
      source.loop = true;
      wg.gain.value = 0.045 * nombre;
      source.connect(wg).connect(filtre);
      source.start(t0, R() * 2);
      source.stop(fin + 1);
    }

    for (let i = 0; i < nombre; i++) {
      const oscillateur = x.createOscillator();
      const l = x.createOscillator();
      const lg = x.createGain();
      oscillateur.type = 'sawtooth';
      oscillateur.detune.value = (i - (nombre - 1) / 2) * 9 + entre(-3, 3);
      l.frequency.value = entre(4.7, 5.7);
      lg.gain.value = 9;
      l.connect(lg).connect(oscillateur.detune);
      {
        const q = x.createOscillator();
        const qg = x.createGain();
        q.frequency.value = entre(0.21, 0.43);
        qg.gain.value = 7;
        q.connect(qg).connect(oscillateur.detune);
        q.start(t0);
        q.stop(fin + 1);
      }

      oscillateur.frequency.setValueAtTime(liste[0].f, t0);
      for (const q of liste) {
        oscillateur.frequency.setTargetAtTime(q.f, t0 + q.t + i * 0.008 + R() * 0.012, 0.028);
      }

      oscillateur.connect(mix);
      oscillateur.start(t0);
      l.start(t0);
      oscillateur.stop(fin + 1);
      l.stop(fin + 1);
    }

    for (const q of liste) {
      const a = t0 + q.t;
      env.gain.setTargetAtTime(v * (q.v || 1), a, q.lie ? 0.05 : 0.09);
      if (!q.tenu) {
        env.gain.setTargetAtTime(v * (q.v || 1) * 0.72, a + q.d * 0.55, 0.16);
      }

      if (q.fin) {
        env.gain.setTargetAtTime(0.0001, a + q.d - souffle, 0.09);
      }
    }

    return fin;
  }

  // ── Musique : organum à deux voix ──────────────────────────────────────────
  /**
   * Teneur en valeurs longues, déchant en longues et brèves (premier mode), repos sur les
   * consonances.
   */
  organum({ long = 5, v = 1, bus = this.gm } = {}) {
    const t0 = this.x.currentTime + 0.25;
    const base = 146.83;
    const morceau = pick([
      [0, 2, 3, 4, 3, 2, 0], [4, 3, 4, 5, 4, 2, 0], [0, -1, 0, 2, 3, 1, 0], [3, 4, 2, 3, 1, 0, 0],
    ]).slice(-long);
    const u = 0.33;
    const ten = [];
    const dup = [];
    let t = 0;
    let c = morceau[0] + 7;
    const CONS = [0, 3, 4, 7];
    morceau.forEach((q, i) => {
      const der = i === morceau.length - 1;
      const no = der ? 1 : pick([1, 2, 2]);
      const t1 = t;
      for (let o = 0; o < no; o++) {
        const but = q + (der ? pick([0, 7]) : o === no - 1 ? pick([4, 7, 7, 4]) : pick([3, 4, 7]));
        const nombre = der ? 7 : pick([5, 7, 7]);
        for (let k = 0; k < nombre; k++) {
          const lg = k % 2 === 0;
          const last = k === nombre - 1;
          if (last) {
            c = but;
          } else if (k || o || i) {
            const d = but - c;
            const reste = nombre - 1 - k;
            let s =
              abs(d) >= reste
                ? Math.sign(d) * (abs(d) > reste + 1 ? 2 : 1)
                : pick([1, -1, d > 0 ? 1 : -1, lg ? 0 : 1]);
            if (c + s - q > 10) {
              s = -1;
            }

            if (c + s - q < -1) {
              s = 1;
            }

            c += s;
            if (lg && !CONS.includes((((c - q) % 7) + 7) % 7) && (((c - q) % 7) + 7) % 7 !== 0) {
              c += R() < 0.5 ? 1 : -1;
            }
          }

          const dur = last ? (der ? 7 : 2.6) : lg ? 2 : 1;
          dup.push({ f: deg(c, base), t, d: dur * u, v: lg ? 1 : 0.82, lie: 1, fin: last ? 1 : 0 });
          t += dur * u + (last ? 0.32 : 0);
        }
      }

      ten.push({ f: deg(q, base), t: t1, d: t - t1, tenu: 1, v: 0.95, fin: der ? 1 : 0 });
    });
    const a = this.lieu(null, 0.9 * v, bus);
    const b = this.lieu(null, 0.82 * v, bus);
    this.chant(a, ten, t0, { voy: 'o', n: 4 });
    return this.chant(b, dup, t0, { voy: pick(['a', 'a', 'e']), n: 2 }) - this.x.currentTime;
  }

  /** Estampie pour les jours de fête : flûte, bourdon et tambour. */
  estampie() {
    const o = this.lieu([-89, 2, 0], 0.95, this.gm, 60);
    const x = this.x;
    const t0 = x.currentTime + 0.1;
    const u = 0.165;
    const b = 293.66;
    const A = [4, 0, 5, 4, 0, 3, 2, 0, 3, 4, 0, 0, 4, 0, 5, 6, 0, 5, 4, 2, 3, 1, 0, 0];
    const B = [7, 0, 6, 5, 0, 4, 5, 6, 5, 4, 0, 0, 3, 0, 4, 2, 0, 3, 1, 2, 1, 0, 0, 0];
    const liste = [...A, ...A, ...B, ...B, ...A];
    const oscillateur = x.createOscillator();
    const s2 = x.createOscillator();
    const volume = x.createGain();
    const g2 = x.createGain();
    oscillateur.type = 'triangle';
    s2.type = 'sine';
    volume.gain.value = 0;
    g2.gain.value = 0.3;
    oscillateur.connect(volume);
    s2.connect(g2).connect(volume);
    volume.connect(o);
    let p = 0;
    liste.forEach((n, i) => {
      const t = t0 + i * u;
      const q = i % 3 === 1 && n === 0 ? null : n;
      if (q === null) {
        return;
      }

      oscillateur.frequency.setValueAtTime(deg(q, b), t);
      s2.frequency.setValueAtTime(deg(q, b) * 2, t);
      volume.gain.setTargetAtTime(0.17, t, 0.008);
      volume.gain.setTargetAtTime(
        0.05,
        t + u * (liste[i + 1] === 0 && i % 3 === 0 ? 1.7 : 0.8),
        0.03,
      );
      this.bruit(o, t, 0.04, 0.03, 3200, 1);
      p = i;
    });
    const fin = t0 + liste.length * u;
    volume.gain.setTargetAtTime(0, fin, 0.05);
    for (const q of [oscillateur, s2]) {
      q.start(t0);
      q.stop(fin + 0.4);
    }

    for (const f of [73.4, 110.1, 146.9]) {
      const d = x.createOscillator();
      const k = x.createGain();
      const filtre = x.createBiquadFilter();
      d.type = 'sawtooth';
      d.frequency.value = f;
      filtre.type = 'lowpass';
      filtre.frequency.value = 900;
      k.gain.setValueAtTime(0, t0);
      k.gain.linearRampToValueAtTime(0.028, t0 + 0.6);
      k.gain.setTargetAtTime(0, fin - 0.2, 0.2);
      d.connect(filtre).connect(k).connect(o);
      d.start(t0);
      d.stop(fin + 1);
    }

    for (let i = 0; i < liste.length; i += 3) {
      const t = t0 + i * u;
      this.ton(o, 92, t, 0.2, 0.42, 58);
      this.bruit(o, t, 0.05, 0.1, 900, 0.8);
      if (i % 6 === 3) {
        this.ton(o, 150, t + u * 2, 0.1, 0.2, 110);
        this.bruit(o, t + u * 2, 0.03, 0.08, 1800, 0.8);
      }
    }
  }

  voix(o, t, f, liste, v = 1) {
    let u = 0;
    const q = liste.map(([d, k]) => {
      const r = { t: u, d, f: f * k, v: 1, lie: 1 };
      u += d;
      return r;
    });
    q[q.length - 1].fin = 1;
    this.chant(o, q, t, { v, voy: 'o', n: 4 });
  }

  // ── Sons nommés ────────────────────────────────────────────────────────────
  joue(nom, P = null) {
    const x = this.x;
    if (!x || (x.state === 'suspended' && !this.test)) {
      return;
    }

    const t = x.currentTime + 0.005;
    const o = (v = 1, bus) => this.lieu(P, v, bus, P ? 5 : 34);
    switch (nom) {
      case 'clic':
        this.coup(o(0.55), t, 1, 420);
        break;
      case 'non':
        this.coup(o(0.4), t, 1, 120);
        this.coup(o(0.32), t + 0.13, 1, 104);
        break;
      case 'page':
        this.bruit(o(0.34), t, 0.22, 0.5, 1500, 0.7, 'bandpass', 5200, 0.09);
        this.bruit(o(0.26), t + 0.19, 0.12, 0.5, 3800, 0.8, 'bandpass', 1500, 0.02);
        break;
      case 'pose':
        this.sourde(o(0.7), t);
        this.tac(o(0.3), t + 0.16);
        break;
      case 'choc':
        this.sourde(o(0.55), t);
        this.tac(o(0.8), t, 1, 0.7);
        this.tac(o(0.4), t + 0.07, 1, 0.62);
        break;
      case 'ciseau':
        this.tac(o(1.3), t);
        break;
      case 'maillet':
        this.coup(o(1.2), t, 1, 190);
        break;
      case 'ouvre': {
        const g = o(0.55);
        for (let i = 0; i < 5; i++) {
          this.tac(g, t + i * 0.17 + R() * 0.02, 0.6 + i * 0.1);
        }

        this.sourde(o(0.5), t + 0.92);
        break;
      }

      case 'fini': {
        this.cloche(o(0.5, this.gm), 392, t, 1, 0.5);
        this.cloche(o(0.42, this.gm), 587.3, t + 0.26, 1, 0.4);
        this.accord(0.62);
        break;
      }

      case 'savoir':
        [0, 2, 4, 7, 9].forEach((n, i) =>
          this.corde(o(0.5, this.gm), deg(n, 293.66), t + i * 0.12, 2),
        );
        break;
      case 'photo':
        this.corde(o(0.45, this.gm), 440, t, 1.4);
        this.corde(o(0.4, this.gm), 660, t + 0.07, 1.4);
        break;
      case 'pieces': {
        const g = o(0.7);
        for (let i = 0; i < 9; i++) {
          this.piece(g, t + i * 0.055 + R() * 0.04, 0.5 + R() * 0.6);
        }

        break;
      }

      case 'bois':
        this.grincement(o(0.5), t, 1.1);
        for (let i = 0; i < 4; i++) {
          this.coup(o(0.5), t + 0.5 + i * 0.23 + R() * 0.06, 1, 150);
        }

        break;
      case 'grince':
        this.grincement(o(0.7), t, 0.7, 1, entre(62, 96));
        break;
      case 'accord':
        this.accord(1);
        break;
      case 'silence':
        this.sil = 2.2;
        break;
      case 'goutte': {
        const g = o(0.3);
        const f = 820 + R() * 260;
        this.ton(g, f, t, 0.1, 0.5, f * 2.1);
        this.ton(g, f * 1.7, t + 0.035, 0.07, 0.22, f * 2.7);
        break;
      }

      case 'ecroule': {
        const g = o(1.25);
        for (let i = 0; i < 5; i++) {
          this.sourde(g, t + i * 0.11, 1.1 - i * 0.12);
        }

        this.bruit(g, t, 6.8, 1.15, 190, 0.5, 'lowpass', 48, 0.05, true);
        this.bruit(g, t + 0.05, 4.2, 0.62, 900, 0.5, 'bandpass', 260, 0.1);
        this.bruit(g, t + 0.5, 7.5, 0.16, 2600, 0.4, 'bandpass', 900, 0.9);
        for (let i = 0; i < 34; i++) {
          this.sourde(g, t + 0.1 + pow(R(), 1.7) * 3.8, 0.35 + R() * 0.7);
        }

        for (let i = 0; i < 26; i++) {
          this.tac(g, t + 0.4 + pow(R(), 1.3) * 6.5, 0.42, 0.5 + R() * 0.4);
        }

        break;
      }

      case 'chute': {
        const g = o(1.1);
        this.bruit(g, t, 3.4, 1, 300, 0.5, 'lowpass', 70, 0.12, true);
        this.bruit(g, t + 0.1, 2.4, 0.5, 1100, 0.6, 'bandpass', 420, 0.2);
        for (let i = 0; i < 22; i++) {
          this.sourde(g, t + 0.1 + pow(R(), 1.5) * 2.6, 0.3 + R() * 0.6);
        }

        for (let i = 0; i < 12; i++) {
          this.tac(g, t + 0.3 + R() * 3, 0.5, 0.6);
        }

        break;
      }

      case 'tonnerre': {
        const g = o(1);
        this.bruit(g, t, 0.5, 0.7, 900, 0.5, 'lowpass', 160, 0.01);
        this.bruit(g, t + 0.08, 5.2, 1.3, 170, 0.5, 'lowpass', 45, 0.4, true);
        this.bruit(g, t + 0.9, 3, 0.7, 120, 0.5, 'lowpass', 50, 0.5, true);
        break;
      }

      case 'glas': {
        const g = this.lieu(this.tour, 1.3, this.gm, 140);
        for (let i = 0; i < 4; i++) {
          this.cloche(g, 174.6, t + i * 2.9, 1, 1.1);
        }

        break;
      }

      case 'tocsin': {
        const g = this.lieu(this.tour, 1.2, this.gm, 140);
        for (let i = 0; i < 26; i++) {
          this.cloche(g, 330, t + i * 0.37 + R() * 0.02, 0.8, 0.3);
        }

        break;
      }

      case 'cloches':
        this.volee();
        break;
      case 'chant':
        this.mus = 0;
        this.att = this.organum({ long: 6, v: 1.15 }) + 25;
        break;
      case 'fete':
        this.estampie();
        this.att = max(this.att, 40);
        break;
      case 'oiseau':
        this.merle(o(0.5), t);
        break;
      /*
       * battement d'ailes qui claque puis s'éloigne ; roucoulement : une voix sourde, trois
       * souffles
       */
      case 'ailes': {
        const g = o(1.1);
        for (let i = 0; i < 13; i++) {
          const k = 1 - i / 15;
          this.bruit(
            g,
            t + i * 0.068 + R() * 0.008,
            0.055,
            0.95 * k,
            entre(700, 1300),
            0.8,
            'bandpass',
            420,
            0.004,
          );
          if (i < 6) {
            this.bruit(g, t + i * 0.068, 0.02, 0.5 * k, 2600, 1.2, 'bandpass', 1500, 0.002);
          }
        }

        break;
      }

      case 'roucoule': {
        const g = o(0.42);
        const c = this.x;
        for (const [d, l, f0, f1] of [
          [0, 0.26, 285, 330], [0.3, 0.62, 345, 292], [1.0, 0.3, 300, 330], [1.34, 0.7, 350, 286],
        ]) {
          const oscillateur = c.createOscillator();
          const volume = c.createGain();
          const w = c.createOscillator();
          const wg = c.createGain();
          oscillateur.type = 'triangle';
          oscillateur.frequency.setValueAtTime(f0, t + d);
          oscillateur.frequency.linearRampToValueAtTime(f1, t + d + l);
          w.frequency.value = 23;
          wg.gain.value = 0.22;
          w.connect(wg);
          wg.connect(volume.gain);
          volume.gain.setValueAtTime(0.0001, t + d);
          volume.gain.linearRampToValueAtTime(0.55, t + d + l * 0.3);
          volume.gain.linearRampToValueAtTime(0.0001, t + d + l);
          oscillateur.connect(volume);
          volume.connect(g);
          oscillateur.start(t + d);
          w.start(t + d);
          oscillateur.stop(t + d + l + 0.02);
          w.stop(t + d + l + 0.02);
        }

        break;
      }

      case 'plume': {
        const g = o(0.34);
        for (let i = 0; i < 5; i++) {
          this.bruit(
            g,
            t + i * 0.085 + R() * 0.02,
            0.07,
            0.5,
            entre(3600, 5200),
            1.6,
            'bandpass',
            entre(2600, 4600),
            0.012,
          );
        }

        break;
      }

      case 'prend':
        this.bruit(o(0.5), t, 0.07, 0.5, 900, 0.8, 'bandpass', 1700, 0.012);
        this.coup(o(0.22), t + 0.05, 0.6, 240);
        break;
      case 'appel':
        this.bruit(o(0.3), t, 0.06, 0.3, 1200, 0.8);
        break;
      /*
       * la bêche : le fer posé, la lame qui s'enfonce sous le pied, la motte qui se décolle, la
       * terre qui tombe
       */
      case 'lame':
        this.bruit(o(0.24), t, 0.05, 0.5, entre(2300, 3000), 1.4, 'bandpass', 1500, 0.004);
        this.ton(o(0.1), entre(1450, 1700), t, 0.07, 0.16);
        this.sourde(o(0.16), t + 0.01);
        break;
      case 'enfonce': {
        const g = o(0.95);
        this.bruit(g, t, 0.34, 0.8, entre(620, 820), 0.8, 'lowpass', 190, 0.05);
        for (let i = 0; i < 6; i++) {
          this.bruit(
            g,
            t + 0.02 + R() * 0.26,
            0.035,
            0.16 + R() * 0.22,
            entre(1500, 3600),
            2.2,
            'bandpass',
            900,
            0.003,
          );
        }

        this.sourde(g, t + 0.22, 0.5);
        break;
      }

      case 'motte': {
        const g = o(0.8);
        this.bruit(g, t + 0.08, 0.42, 0.6, 260, 0.8, 'lowpass', 620, 0.14);
        this.bruit(g, t + 0.3, 0.3, 0.34, 1300, 1.1, 'bandpass', 2400, 0.1);
        for (let i = 0; i < 7; i++) {
          this.bruit(
            g,
            t + 0.16 + R() * 0.4,
            0.03,
            0.1 + R() * 0.16,
            entre(1700, 4200),
            2.6,
            'bandpass',
            1200,
            0.003,
          );
        }

        break;
      }

      case 'jetee': {
        const g = o(0.6);
        this.sourde(g, t, 0.42);
        this.bruit(g, t, 0.12, 0.34, entre(420, 640), 0.8, 'lowpass', 180, 0.01);
        for (let i = 0; i < 6; i++) {
          this.bruit(
            g,
            t + 0.02 + R() * 0.14,
            0.03,
            0.1 + R() * 0.16,
            entre(700, 2400),
            1.6,
            'bandpass',
            500,
            0.003,
          );
        }

        break;
      }

      case 'versee': {
        const g = o(0.8);
        this.bruit(g, t + 0.05, 0.6, 0.3, 900, 0.6, 'bandpass', 520, 0.12);
        for (let i = 0; i < 17; i++) {
          const u = t + 0.06 + pow(R(), 0.8) * 0.62;
          this.bruit(g, u, 0.045, 0.12 + R() * 0.34, entre(300, 1500), 1.1, 'lowpass', 180, 0.003);
        }

        for (let i = 0; i < 3; i++) {
          this.sourde(g, t + 0.14 + R() * 0.4, 0.22 + R() * 0.2);
        }

        break;
      }

      case 'terre':
        this.bruit(o(1.1), t, 0.26, 0.8, 520, 0.7, 'lowpass', 170, 0.02);
        this.sourde(o(0.55), t + 0.1);
        this.bruit(o(0.3), t + 0.03, 0.2, 0.4, 2100, 0.9, 'bandpass', 1200, 0.03);
        break;
      case 'argile':
        this.bruit(o(1.2), t, 0.5, 0.8, 330, 0.9, 'lowpass', 120, 0.06);
        this.bruit(o(0.35), t + 0.12, 0.3, 0.5, 760, 3, 'bandpass', 420, 0.05);
        break;
      case 'gravier': {
        const g = o(0.75);
        this.enclume(g, t, 0.55);
        this.bruit(g, t, 0.05, 0.8, 2900, 0.8);
        for (let i = 0; i < 5; i++) {
          this.tac(g, t + 0.05 + R() * 0.16, 0.3, entre(0.5, 0.8));
        }

        break;
      }

      case 'fond': {
        const g = this.lieu(null, 0.7, this.cv);
        this.enclume(g, t + 0.62, 0.6);
        this.enclume(o(0.16), t + 0.62, 0.5);
        this.bruit(o(0.2), t + 0.62, 0.06, 0.6, 2600, 0.8);
        break;
      }

      case 'tendue':
        this.corde(o(0.8), 98, t, 0.7, 0.7);
        this.bruit(o(0.4), t, 0.09, 0.5, 700, 1.4);
        break;
      case 'eau': {
        const g = o(0.8);
        this.bruit(g, t, 0.5, 0.5, 900, 0.7, 'bandpass', 420, 0.05);
        for (let i = 0; i < 9; i++) {
          this.ton(g, entre(420, 1300), t + 0.05 + R() * 0.5, 0.07, 0.12, entre(700, 2000));
        }

        break;
      }

      case 'gachis':
        this.bruit(o(0.9), t, 0.34, 0.6, 620, 1.1, 'bandpass', 260, 0.05);
        this.bruit(o(0.35), t + 0.1, 0.22, 0.5, 2400, 0.8, 'bandpass', 1400, 0.05);
        break;
      case 'sable':
        this.bruit(o(0.8), t, 0.5, 0.6, 3000, 0.6, 'bandpass', 1500, 0.05);
        break;
      case 'soufflet':
        this.bruit(o(1.0), t, 0.75, 0.8, 340, 0.8, 'bandpass', 620, 0.22);
        this.bruit(o(0.35), t + 0.1, 0.7, 0.5, 1900, 0.7, 'bandpass', 900, 0.2);
        this.grincement(o(0.14), t, 0.5, 1, 62);
        break;
      case 'rafale':
        this.bruit(o(1), t, 1.7, 0.85, 330, 0.9, 'bandpass', 620, 0.45);
        this.bruit(o(0.5), t + 0.15, 1.4, 0.5, 1500, 0.8, 'bandpass', 900, 0.4);
        break;
      case 'raye':
        this.bruit(o(0.5), t, 0.5, 0.34, 5200, 1.2, 'bandpass', 3600, 0.06);
        this.tac(o(0.22), t + 0.1 + R() * 0.2, 0.5, 1.5);
        break;
      case 'toile': {
        const g = o(1);
        this.bruit(g, t, 0.5, 0.5, 700, 0.8, 'bandpass', 380, 0.05);
        for (let i = 0; i < 6; i++) {
          this.bruit(
            g,
            t + 0.22 + i * 0.13 + R() * 0.05,
            0.16,
            0.75 - i * 0.08,
            420 + R() * 260,
            0.9,
            'bandpass',
            240,
            0.02,
          );
        }

        this.coup(o(0.6), t + 1.05, 1, 74);
        break;
      }

      case 'trempe':
        this.bruit(o(1), t, 1.5, 0.9, 4200, 0.5, 'bandpass', 1500, 0.02);
        break;
      case 'enclume':
        this.enclume(o(0.9), t, 1);
        break;
      /*
       * le fondeur : cloches d'essai, barres, terre qu'on racle, moule qui gronde, bronze qui court
       */
      case 'petite':
        this.sonne(1174.7, { v: 0.8, long: 0.3 });
        break;
      case 'grande':
        this.sonne(523.3, { v: 0.62, long: 0.46 });
        break;
      case 'barre0': {
        const g = o(0.8);
        this.ton(g, 395, t, 0.13, 0.5, 372);
        this.ton(g, 910, t, 0.07, 0.22);
        this.bruit(g, t, 0.05, 0.5, 1300, 0.8);
        this.ton(g, 188, t, 0.1, 0.4, 120);
        break;
      }

      case 'barre1': {
        const g = o(0.62);
        for (const [k, a, d] of [
          [1, 0.34, 2.9], [2.76, 0.24, 1.9], [5.4, 0.13, 1.0], [8.9, 0.05, 0.5],
        ]) {
          this.ton(g, 880 * k, t, d, a);
          this.ton(g, 881.6 * k, t, d * 0.9, a * 0.5);
        }

        this.tac(g, t, 0.25);
        break;
      }

      case 'barre2': {
        const g = o(0.6);
        for (const [k, a, d] of [
          [1, 0.34, 2.2], [2.76, 0.3, 1.6], [5.4, 0.2, 0.9], [8.9, 0.1, 0.5],
        ]) {
          this.ton(g, 1318.5 * k, t, d, a);
        }

        this.tac(g, t, 0.3, 1.3);
        break;
      }

      case 'casse': {
        const g = o(0.8);
        this.tac(g, t, 1, 1.1);
        this.bruit(g, t, 0.03, 0.8, 4200, 0.7);
        this.ton(g, 2100, t, 0.07, 0.25);
        this.ton(g, 3150, t + 0.01, 0.06, 0.2);
        this.tac(g, t + 0.34, 0.7, 0.8);
        this.ton(g, 1650, t + 0.34, 0.16, 0.16);
        this.tac(g, t + 0.43, 0.35, 0.9);
        break;
      }

      case 'clac': {
        const g = o(1.05);
        this.tac(g, t, 1, 0.46);
        this.bruit(g, t, 0.022, 1, 1500, 0.6);
        this.ton(g, 96, t, 0.34, 0.95, 50);
        this.bruit(o(0.5), t + 0.02, 0.5, 0.6, 280, 0.7, 'lowpass', 90, 0.01, true);
        break;
      }

      case 'heurt': {
        const g = this.lieu(null, 1.0, this.cv);
        const h = o(1.0);
        this.coup(h, t, 1, 92);
        this.ton(h, 58, t, 0.42, 0.85, 41);
        this.bruit(h, t, 0.05, 0.5, 900, 0.8);
        this.coup(g, t, 1, 104);
        this.bruit(g, t, 0.16, 0.55, 520, 0.8, 'lowpass');
        for (let i = 0; i < 3; i++) {
          this.bruit(h, t + 0.05 + i * 0.05, 0.03, 0.16, 2300, 1.6);
        }

        break;
      }

      case 'raclage':
        this.bruit(o(1.5), t, 0.46, 0.8, 460, 1.1, 'bandpass', 300, 0.1, true);
        this.bruit(o(0.2), t + 0.05, 0.36, 0.5, 1500, 1.2, 'bandpass', 900, 0.12);
        break;
      case 'gronde': {
        const g = o(1.35);
        this.bruit(g, t, 1.25, 1.25, 130, 0.6, 'lowpass', 66, 0.22, true);
        this.ton(g, 49, t, 0.95, 0.55, 40);
        for (let i = 0; i < 4; i++) {
          this.sourde(g, t + 0.1 + R() * 0.8, 0.3);
        }

        break;
      }

      case 'coule': {
        const g = o(0.75);
        this.bruit(g, t, 0.75, 0.7, 520, 0.7, 'bandpass', 340, 0.16, true);
        this.bruit(g, t, 0.65, 0.1, 3800, 0.5, 'bandpass', 2600, 0.12);
        for (let i = 0; i < 5; i++) {
          this.ton(g, entre(110, 250), t + R() * 0.55, 0.09, 0.22, entre(210, 430));
        }

        break;
      }

      case 'flambe':
        this.bruit(o(1.1), t, 1.3, 0.9, 380, 0.6, 'bandpass', 950, 0.12);
        this.bruit(o(0.4), t + 0.05, 1.1, 0.5, 2400, 0.6, 'bandpass', 1200, 0.2);
        break;
      case 'tousse':
        this.bruit(o(0.5), t, 0.16, 0.6, 640, 1.4, 'bandpass', 380, 0.01);
        this.bruit(o(0.45), t + 0.24, 0.2, 0.6, 560, 1.4, 'bandpass', 330, 0.01);
        break;
      /* la ronde qui dame la terre : une voix lance, toutes répondent, les pieds font le reste */
      case 'carole': {
        this.att = max(this.att, 40);
        const u = 0.283;
        const A = [[0, 2], [1, 1], [2, 2], [1, 1], [0, 2], [-1, 1], [0, 3]];
        const B = [[2, 2], [3, 1], [4, 2], [3, 1], [2, 2], [1, 1], [0, 3]];
        const C = [[4, 2], [4, 1], [5, 2], [4, 1], [3, 2], [2, 1], [1, 3]];
        const ph = (liste, t0) => {
          let q = 0;
          return liste.map(([n, d], i) => {
            const r = { f: deg(n, 220), t: q * u + t0, d: d * u, v: d > 1 ? 1 : 0.8, lie: 0 };
            q += d;
            if (i === liste.length - 1) {
              r.fin = 1;
            }

            return r;
          });
        };

        const T = 12 * u;
        const a = this.lieu(null, 0.62, this.gm);
        const b = this.lieu(null, 0.95, this.gm);
        const p = o(0.62);
        this.chant(a, [...ph(A, 0), ...ph(C, T * 2), ...ph(A, T * 4)], t, {
          voy: 'a',
          n: 2,
          souffle: 0.05,
        });
        this.chant(b, [...ph(B, T), ...ph(B, T * 3), ...ph(B, T * 5)], t, {
          voy: 'e',
          n: 6,
          souffle: 0.05,
        });
        for (let i = 0; i < 24; i++) {
          this.sourde(p, t + i * 3 * u, i % 2 ? 0.75 : 1);
          if (i % 2) {
            this.bruit(p, t + i * 3 * u, 0.05, 0.5, 1500, 0.9);
          }
        }

        break;
      }

      case 'creux':
        this.ton(o(0.8), 210, t, 0.1, 0.7, 130);
        this.bruit(o(0.5), t, 0.05, 0.5, 900, 0.8);
        break;
      case 'clair': {
        const g = o(0.7);
        this.ton(g, 1480, t, 0.42, 0.3);
        this.ton(g, 3320, t, 0.22, 0.16);
        this.ton(g, 610, t, 0.1, 0.3);
        this.tac(g, t, 0.5);
        break;
      }

      case 'mat': {
        const g = o(0.85);
        this.ton(g, 520, t, 0.16, 0.42, 470);
        this.ton(g, 1130, t, 0.07, 0.16);
        this.bruit(g, t, 0.04, 0.5, 1700, 0.8);
        break;
      }

      case 'fendue': {
        const g = o(0.8);
        this.ton(g, 205, t, 0.1, 0.7, 128);
        this.bruit(g, t, 0.06, 0.5, 900, 0.8);
        this.bruit(g, t + 0.035, 0.12, 0.34, 2300, 3);
        break;
      }

      case 'truelle':
        this.bruit(o(0.6), t, 0.3, 0.5, 2300, 1.6, 'bandpass', 3500, 0.05);
        this.bruit(o(0.4), t + 0.1, 0.22, 0.5, 700, 1, 'bandpass', 400, 0.04);
        break;
      case 'roue':
        this.grincement(o(0.6), t, 0.8, 1, entre(52, 66));
        this.coup(o(0.4), t + 0.3, 0.8, 120);
        break;
      case 'craque':
        for (let i = 0; i < 3; i++) {
          this.tac(o(0.8), t + i * 0.05 + R() * 0.03, 0.8 - i * 0.2, 0.55);
        }

        this.grincement(o(0.5), t + 0.05, 0.5, 1, 90);
        break;
      case 'verre': {
        const g = o(0.7);
        for (let i = 0; i < 3; i++) {
          this.piece(g, t + i * 0.04, 0.8);
        }

        break;
      }

      case 'pas':
        this.bruit(o(1.7), t, 0.09, 0.5, entre(300, 460), 0.8, 'lowpass', 0, 0.006);
        this.bruit(o(0.42), t + 0.02, 0.1, 0.5, entre(1500, 2600), 0.8, 'bandpass', 0, 0.01);
        break;
      case 'pasPierre':
        this.ton(o(0.6), entre(150, 190), t, 0.05, 0.5, 90);
        this.bruit(o(0.6), t, 0.035, 0.6, entre(1700, 2500), 0.9);
        this.bruit(o(0.3), t + 0.07, 0.06, 0.4, 3200, 0.8);
        break;
      case 'pasBois':
        this.coup(o(0.6), t, 0.8, entre(110, 140));
        break;
    }
  }

  /** Murmure : une voix fabriquée suit les syllabes de la réplique, sans dire les mots. */
  parole(A, txt) {
    const x = this.x;
    if (this.dite) {
      const g = this.dite;
      this.dite = null;
      g.gain.cancelScheduledValues(x.currentTime);
      g.gain.setTargetAtTime(0, x.currentTime, 0.05);
    }

    if (!A || !txt || !x || (x.state !== 'running' && !this.test)) {
      return;
    }

    const voix = A.def?.voix || 120;
    const t0 = x.currentTime + 0.07;
    const dite = this.lieu([A.x, A.tete, A.z], 1.25, this.gb, 9);
    const mix = x.createGain();
    const filtre = x.createBiquadFilter();
    const src = x.createOscillator();
    const volume = x.createGain();
    const source = x.createBufferSource();
    const ng = x.createGain();
    this.dite = dite;
    filtre.type = 'lowpass';
    filtre.frequency.value = 3000;
    mix.connect(filtre).connect(dite);
    src.type = 'sawtooth';
    volume.gain.value = 0;
    source.buffer = this.blanc;
    source.loop = true;
    ng.gain.value = 0;
    const aigu = voix > 170 ? 1.14 : 1;
    const liste = [[500, 1, 8], [1500, 0.42, 11], [2550, 0.2, 14]].map(([f, a, q]) => {
      const b = x.createBiquadFilter();
      const k = x.createGain();
      b.type = 'bandpass';
      b.frequency.value = f;
      b.Q.value = q * 0.62;
      k.gain.value = a * 1.6;
      volume.connect(b).connect(k).connect(mix);
      return b;
    });
    const hb = x.createBiquadFilter();
    hb.type = 'highpass';
    hb.frequency.value = 1700;
    src.connect(volume);
    source.connect(hb).connect(ng).connect(mix);
    const V = {
      a: [700, 1300, 2500],
      e: [480, 1800, 2520],
      i: [290, 2150, 2900],
      o: [430, 880, 2450],
      u: [310, 1750, 2200],
      w: [320, 780, 2250],
      x: [390, 1430, 2300],
    };
    const L =
      txt
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .match(/[bcdfghjklmnpqrstvwxz]*(?:eau|au|ou|oi|eu|ai|ei|[aeiouy])|[.!?…,;:]/g) || [];
    let t = t0;
    let k = 0;
    const nombre = L.length;
    const quest = /\?\s*$/.test(txt);
    src.frequency.setValueAtTime(voix, t0);
    for (const s of L) {
      if (/[.!?…]/.test(s)) {
        t += 0.26;
        continue;
      }

      if (/[,;:]/.test(s)) {
        t += 0.14;
        continue;
      }

      const v = /eau|au$/.test(s)
        ? 'o'
        : /ou$/.test(s)
          ? 'w'
          : /oi$/.test(s)
            ? 'a'
            : /eu$/.test(s)
              ? 'x'
              : /ai$|ei$/.test(s)
                ? 'e'
                : s.slice(-1) === 'y'
                  ? 'i'
                  : s.slice(-1);
      const q = V[v];
      const u = k++ / max(1, nombre);
      const d = entre(0.125, 0.175);
      const pente = quest ? 1.02 + 0.22 * max(0, u - 0.6) * 2 : 1.12 - 0.22 * u;
      const h = voix * pente * (1 + 0.07 * sin(k * 2.3) + entre(-0.025, 0.025));
      if (/[sfzcxt]/.test(s[0])) {
        ng.gain.setTargetAtTime(0.055, t, 0.008);
        ng.gain.setTargetAtTime(0, t + 0.035, 0.012);
      }

      src.frequency.setTargetAtTime(h, t, 0.035);
      liste.forEach((element, i) => element.frequency.setTargetAtTime(q[i] * aigu, t, 0.022));
      volume.gain.setTargetAtTime(0.3 * entre(0.7, 1), t + 0.015, 0.018);
      volume.gain.setTargetAtTime(0.05, t + d * 0.74, 0.022);
      t += d;
    }

    volume.gain.setTargetAtTime(0, t, 0.03);
    src.connect;
    src.start(t0);
    source.start(t0, R());
    src.stop(t + 0.4);
    source.stop(t + 0.4);
    src.onended = () => {
      try {
        dite.disconnect();
      } catch {}
    };
  }

  accord(v = 1) {
    const t = this.x.currentTime + 0.05;
    const L = (f, d) => [{ f, t: 0, d, tenu: 1, v: 1, fin: 1 }];
    this.chant(this.lieu(null, 0.7 * v, this.gm), L(146.83, 3.4), t, { voy: 'o', n: 4 });
    this.chant(this.lieu(null, 0.6 * v, this.gm), L(220.25, 3.2), t + 0.16, { voy: 'a', n: 3 });
    this.chant(this.lieu(null, 0.42 * v, this.gm), L(293.66, 3), t + 0.34, { voy: 'a', n: 2 });
  }

  /** Volée : chaque cloche a son propre balancement. */
  volee(d = 11) {
    const g = this.lieu(this.tour, 1.15, this.gm, 140);
    const t = this.x.currentTime + 0.1;
    for (const [f, p, v, d0] of [
      [196, 1.93, 1, 0], [246.9, 1.62, 0.8, 0.7], [293.7, 1.41, 0.7, 1.5],
    ]) {
      for (let u = d0; u < d; u += p * entre(0.985, 1.015)) {
        this.cloche(g, f, t + u, v * min(1, 0.45 + u / 4), 0.55);
      }
    }
  }

  merle(o, t) {
    let u = 0;
    for (let i = 0; i < 6; i++) {
      const f = entre(1700, 2700);
      const d = entre(0.09, 0.24);
      this.ton(o, f, t + u, d, 0.3, f * entre(0.8, 1.3));
      if (R() < 0.4) {
        this.ton(o, f * 2.02, t + u, d * 0.5, 0.06);
      }

      u += d + entre(0.02, 0.1);
    }

    for (let i = 0; i < 5; i++) {
      this.ton(o, entre(4300, 5600), t + u + i * 0.05, 0.045, 0.1, 3800);
    }
  }

  // ── À chaque image ─────────────────────────────────────────────────────────
  maj(sil, jeu) {
    const x = this.x;
    if (!x || (x.state !== 'running' && !this.test)) {
      return;
    }

    const monde = jeu.monde;
    const camera = monde.rendu.camera;
    const elements = camera.matrixWorld.elements;
    const ear = this.ear;
    ear.x = camera.position.x;
    ear.y = camera.position.y;
    ear.z = camera.position.z;
    ear.rx = elements[0];
    ear.rz = elements[2];
    const dims = monde.plan.D;
    const vp = monde.avancements;
    const cl = (vp.cloches || 0) >= 1;
    this.tour = cl ? [dims.xN - 6, dims.yW + 14, 0] : [-150, 14, 66];
    this.t += sil;
    if (this.sil > 0) {
      this.sil -= sil;
    }

    this.th += sil;
    if (this.th > 0.12) {
      const p = this.th;
      this.th = 0;
      this.ambiance(p, monde, jeu);
    }

    const sp = (jeu.v === 0 && jeu.etat !== 'titre') || (jeu.bloque && !jeu.cine) ? 0 : 1;
    if (sp && this.sil <= 0) {
      this.gestes(sil * min(1.8, [0, 1, 1.4, 1.8][jeu.v] || 1), monde, jeu);
    }

    // heures
    const h = monde.heure;
    const notre = this.notre;
    if (this.sonneur && (this.sonneur.t -= sil) < 0) {
      const sonneur = this.sonneur;
      sonneur.t = 2.1;
      if (notre) {
        this.sonne(notre.f, { v: 0.62, long: 1, ou: notre.ou, portee: 200 });
      }

      if (!--sonneur.n || !notre) {
        this.sonneur = null;
      }
    }

    if (this.hv != null && monde.lock == null && jeu.partie && this.sil <= 0) {
      for (const q of [6, 12, 18]) {
        if (this.hv < q && h >= q && h - this.hv < 1) {
          if (notre) {
            this.sonneur = { n: q === 12 ? 6 : 3, t: 0.1 };
            continue;
          }

          const g = this.lieu(this.tour, cl ? 0.42 : 0.5, this.gb, 110);
          const nombre = q === 12 ? 6 : 3;
          for (let i = 0; i < nombre; i++) {
            this.cloche(g, cl ? 233 : 523, x.currentTime + 0.1 + i * 1.7, 0.8, cl ? 0.8 : 0.45);
          }
        }
      }
    }

    this.hv = h;
    // musique : de courtes pièces, puis du silence
    this.att -= sil;
    if (this.att <= 0 && this.v.musique > 0.02) {
      const t = jeu.etat === 'titre' || jeu.etat === 'atelier';
      const ds = this.dedans > 0.5 && jeu.sauvegarde.s.flags.sacre;
      this.att =
        this.organum({ long: t ? 6 : pick([4, 5, 5]), v: t || jeu.cine ? 1 : ds ? 1.15 : 0.72 }) +
        (t ? entre(5, 10) : ds ? entre(14, 30) : entre(48, 95));
    }
  }

  ambiance(dt, monde, jeu) {
    const x = this.x;
    const t = x.currentTime;
    const D = monde.plan.D;
    const ear = this.ear;
    const vp = monde.avancements;
    const set = (p, v, k = 0.5) => p.setTargetAtTime(v, t, k);
    const in_ = monde.habitants.inside(ear.x, ear.z) && ear.y < D.H + 1 ? 1 : 0;
    const z = monde.habitants.zone(ear.x);
    const mur = in_ * (vp[z + '-haut'] ?? vp['fa-rose'] ?? 0);
    const clos = mur * (0.35 + 0.65 * (vp[z + '-char'] ?? vp['fa-rose'] ?? 0));
    this.dedans = damp(this.dedans || 0, clos, 2.2, dt);
    const k = this.dedans;
    set(this.eb.gain, 0.05 + k * 0.75);
    set(this.em.gain, 0.42 + k * 0.3);
    set(this.sourd.frequency, 16000 * pow(0.09, k));
    set(this.duc.gain, this.sil > 0 ? 0.05 : 1, 0.12);
    const w = monde.meteo;
    const haut = clamp((ear.y - 6) / 70);
    const v = clamp(w.vent / 2.4);
    const raf = 0.55 + 0.45 * sin(this.t * 0.37) * sin(this.t * 0.91 + 1);
    const hv = (monde.snow > 0.3 ? 1.2 : 1) * (jeu.etat === 'titre' || jeu.cine ? 0.5 : 1);
    set(this.vent.a.gain, (0.05 + 0.16 * v * raf + 0.1 * haut) * hv * (1 - k * 0.75));
    set(this.vent.f.frequency, 260 + 260 * v * raf + 160 * haut);
    set(this.vent2.a.gain, max(0, v * raf - 0.35) * 0.05 * hv + haut * 0.012 * min(1, hv));
    set(this.vent2.f.frequency, 700 + 500 * raf);
    set(this.pluie.a.gain, w.pluie * 0.065);
    const dr = min(200, abs(ear.z - 200));
    set(this.eau.a.gain, 0.05 * exp(-dr / 45));
    const foule =
      monde.night > 0.5 || (jeu.v === 0 && jeu.etat === 'jeu')
        ? 0
        : clamp((jeu.sauvegarde.total || 0) / 160) +
          (jeu.fete > 0 ? 1.2 : 0) +
          (monde.habitants.cortege && !monde.habitants.cortege.out ? 0.5 : 0);
    const distance = hypot(ear.x, ear.y, ear.z - 20);
    set(
      this.gens.a.gain,
      ((0.055 * foule) / (1 + pow(distance / 60, 1.4))) *
        (0.7 + 0.3 * sin(this.t * 1.7) * sin(this.t * 0.63)),
    );
    set(this.gens.f.frequency, 560 + 160 * sin(this.t * 2.3));
    set(this.feu.a.gain, jeu.feu ? 0.5 : 0);
  }

  /** Bruits ponctuels, d'autant plus nombreux que l'atelier est peuplé. */
  gestes(dt, monde, jeu) {
    const ctx = monde.ctx;
    if (!ctx) {
      return;
    }

    const x = this.x;
    const t = x.currentTime + 0.02;
    const jour = monde.night < 0.45;
    const P = (n) => R() < dt * n;
    const staff = ctx.staff || {};
    const at = (k, dx = 0, y = 0, dz = 0) => [YARD[k].x + dx, y, YARD[k].z + dz];
    const partie = jeu.partie || jeu.demonte;
    if (jour && partie && !ctx.still) {
      if (ctx.has.loge && staff.tailleurs && P(min(3.4, 0.35 + staff.tailleurs * 0.1))) {
        const g = this.lieu(at('loge', entre(-7, 7), 0, entre(-2, 2)), 0.75);
        const nombre = floor(entre(3, 8));
        const p = entre(0.21, 0.33);
        for (let i = 0; i < nombre; i++) {
          this.tac(g, t + i * p + R() * 0.018, 0.6 + R() * 0.5, entre(0.92, 1.08));
        }
      }

      if (ctx.has.forge && staff.forgerons && P(0.42)) {
        const g = this.lieu(at('forge'), 0.85);
        const nombre = floor(entre(2, 5));
        for (let i = 0; i < nombre; i++) {
          this.enclume(g, t + i * 0.62, 1);
          this.enclume(g, t + i * 0.62 + 0.2, 0.3);
          this.enclume(g, t + i * 0.62 + 0.3, 0.18);
        }
      }

      if (ctx.has.charpente && staff.charpentiers && P(0.34)) {
        const g = this.lieu(at('charpente', entre(-5, 5)), 0.8);
        if (R() < 0.5) {
          const nombre = floor(entre(4, 8));
          for (let i = 0; i < nombre; i++) {
            this.bruit(g, t + i * 0.72, 0.34, 0.34, 1150, 1.6, 'bandpass', 760, 0.12);
            this.bruit(g, t + i * 0.72 + 0.36, 0.26, 0.16, 1500, 1.6, 'bandpass', 1900, 0.1);
          }
        } else {
          const nombre = floor(entre(3, 6));
          for (let i = 0; i < nombre; i++) {
            this.coup(g, t + i * 0.44 + R() * 0.03, 0.9, 165);
          }
        }
      }

      const w = ctx.works?.[0];
      if (w && (staff.macons || jeu.sauvegarde.alloc?.[w.id]) && P(0.8)) {
        const point = monde.habitants.target?.(w.id);
        const g = this.lieu(point ? [point.x, point.y ?? 6, point.z] : [0, 8, 14], 0.8);
        if (R() < 0.6) {
          this.coup(g, t, 0.7, 210);
          this.coup(g, t + entre(0.35, 0.5), 0.7, 210);
        } else {
          this.sourde(g, t, 0.7);
        }
      }

      const trouve = monde.echafaudages.cranes.find((crane) => crane.vis > 0.5);
      if (trouve && P(0.26)) {
        this.grincement(
          this.lieu([trouve.pos.x, trouve.pos.y + 3, trouve.pos.z], 0.5),
          t,
          entre(0.6, 1.6),
          1,
          entre(56, 90),
        );
      }

      if (trouve && trouve.ph === 2 && P(0.09)) {
        const g = this.lieu([trouve.pos.x, trouve.pos.y, trouve.pos.z + 3], 0.55);
        this.voix(g, t, 140, [[0.42, 1], [0.5, 1.33]]);
      }

      if (ctx.digs?.length && P(0.7)) {
        const g = this.lieu([20, 0, 12], 0.7);
        this.bruit(g, t, 0.16, 0.5, 900, 0.7, 'bandpass', 500, 0.02);
        this.sourde(g, t + 0.34, 0.35);
      }
    }

    // bêtes, selon l'heure et la saison
    const f = jeu.sauvegarde.f;
    const bel = f > 0.2 && f < 0.72;
    const ear = this.ear;
    const loin = (r) => [ear.x + entre(-r, r), entre(6, 26), ear.z + entre(-r, r)];
    if (monde.meteo.pluie < 0.2) {
      if (jour && bel && P(monde.heure < 9 ? 0.3 : 0.12)) {
        this.merle(this.lieu(loin(60), 0.5), t);
      }

      if (jour && f > 0.32 && f < 0.68 && P(0.1)) {
        const g = this.lieu(loin(40), 0.3);
        const nombre = floor(entre(2, 5));
        for (let i = 0; i < nombre; i++) {
          this.ton(g, entre(4700, 5400), t + i * 0.16, 0.15, 0.22, 6300);
        }
      }

      if (jour && !bel && P(0.06)) {
        const g = this.lieu(loin(80), 0.7);
        const nombre = floor(entre(2, 4));
        for (let i = 0; i < nombre; i++) {
          this.bruit(g, t + i * 0.42, 0.24, 0.6, 1250, 5, 'bandpass', 940, 0.03);
        }
      }

      if (monde.night > 0.6 && f > 0.38 && f < 0.72 && P(1.6)) {
        const g = this.lieu(loin(40), 0.14);
        for (let i = 0; i < 3; i++) {
          this.ton(g, 4350, t + i * 0.055, 0.035, 0.3);
        }
      }

      if (monde.night > 0.6 && P(0.03)) {
        const g = this.lieu(loin(90), 0.6);
        this.ton(g, 390, t, 0.34, 0.3, 360);
        this.ton(g, 392, t + 0.62, 0.7, 0.34, 350);
      }
    }

    if (jeu.feu && P(9)) {
      this.bruit(this.lieu([20, 20, 0], 0.8), t, 0.03, 0.6, entre(1200, 3600), 1.2);
    }
  }
}
