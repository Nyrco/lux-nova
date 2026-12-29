import * as THREE from 'three';
import { Sky, SKY_DOME_FRAG } from './sky.js';
import { Cascades, LAYER } from './shadows.js';
import { Probes } from './probes.js';
import { Post } from './post.js';
import { FRAG_LIT, FRAG_HEAD, NOISE, LIGHT_UNIFORMS } from './glsl.js';

export const QUALITY = {
  haute: { msaa: 4, ao: true, vol: true, fxaa: false, sh: [2048, 2048, 1024], scale: 1, sky: 1280, dirs: 128, probeEvery: 1, aniso: 8, grass: 1, trees: 1, crowd: 1 },
  moyenne: { msaa: 2, ao: true, vol: true, fxaa: false, sh: [1536, 2048, 1024], scale: .85, sky: 1024, dirs: 96, probeEvery: 1, aniso: 4, grass: .5, trees: .7, crowd: .75 },
  essai: { msaa: 4, ao: true, vol: true, fxaa: false, sh: [1536, 1536, 512], scale: 1, sky: 640, dirs: 34, probeEvery: 1, aniso: 4, grass: .5, trees: .7, crowd: 1 },
  // téléphones : en tout moins de 150 Mo de mémoire graphique, là où « moyenne » en prend 380
  legere: { msaa: 0, ao: true, vol: false, fxaa: true, sh: [1024, 1024, 512], sh8: true, scale: .8, sky: 512, dirs: 40, pas: 2, sonde: 384, probeEvery: 3, aniso: 2, tex: 512, vit: .5, grass: .2, trees: .4, crowd: .5, leger: true, photo: 512, pierres: 26 },
  minime: { msaa: 0, ao: false, vol: false, fxaa: true, sh: [768, 768, 256], sh8: true, scale: .62, sky: 256, dirs: 24, pas: 2.6, sonde: 256, probeEvery: 4, aniso: 1, tex: 256, vit: .35, grass: .1, trees: .25, crowd: .35, leger: true, photo: 256, pierres: 14 },
  basse: { msaa: 0, ao: true, vol: false, fxaa: true, sh: [1024, 1536, 512], scale: .72, sky: 768, dirs: 64, probeEvery: 2, aniso: 2, grass: .3, trees: .5, crowd: .5, photo: 512 }
};

const V3 = () => new THREE.Vector3(), V4 = () => new THREE.Vector4();
/** Uniformes globaux partagés par référence entre tous les matériaux. */
export const G = {
  uTime: { value: 0 }, uSunDir: { value: V3() }, uSunCol: { value: V3() }, uSH: { value: Array.from({ length: 9 }, V3) }, uSky: { value: null }, tPh: { value: null },
  uSh0: { value: null }, uSh1: { value: null }, uSh2: { value: null }, uGl0: { value: null }, uGl1: { value: null }, uShM0: { value: new THREE.Matrix4() }, uShM1: { value: new THREE.Matrix4() }, uShM2: { value: new THREE.Matrix4() },
  uShTex: { value: V4() }, uShRes: { value: V3() }, uPr0: { value: null }, uPr1: { value: null }, uPr2: { value: null }, uPrMin: { value: V4() }, uPrN: { value: V4() }, uPrAtl: { value: V4() }, uPrY: { value: 1 }, uPlan: { value: [new THREE.Vector4(1e9, 0, 0, 0), V4()] }, uBord: { value: 0 },
  uFog: { value: new THREE.Vector4(.00016, 160, 1, 0) }, uFogCol: { value: V3() }, uSeason: { value: V4() }, uCloudTex: { value: null }, uCloud: { value: new THREE.Vector4(.4, 0, 0, .7) }, uIndoor: { value: 0 },
  uCier: { value: [V4(), V4(), V4()] }, // feux de cire : l'autel, la couronne de lumière, puis les cinq chapelles (rayon, hauteur, centre du rond-point, force)
  uBout: { value: Array.from({ length: 8 }, () => V4()) }, // cierge à la main et chandelles proches : place, force ; la première à zéro coupe tout
  uFeu: { value: new THREE.Vector4(0, 0, 0, 0) } // incendie ou feu de joie : place, force
};

/**
 * Fabrique un matériau éclairé et ses variantes d'ombre.
 * vert : code sommet complet (sans l'en-tête) ; frag : corps complet utilisant FRAG_LIT.
 */
export function litMaterial({ name, vert, frag, uniforms = {}, side = THREE.FrontSide, depthFrag = null, transparent = false, depthSide = THREE.DoubleSide, defines, head = FRAG_LIT, ...rest }) {
  const vh = 'precision highp float;precision highp int;uniform mat4 modelMatrix,viewMatrix,projectionMatrix;uniform float uTime;\n';
  const m = new THREE.RawShaderMaterial({ name, glslVersion: THREE.GLSL3, vertexShader: vh + vert, fragmentShader: head + frag, uniforms: { ...G, ...uniforms }, side, transparent, defines: defines || {}, ...rest });
  const dv = vh.replace('uniform float uTime;', 'uniform float uTime;\n#define DEPTH_PASS\n') + vert;
  m.userData.depth = new THREE.RawShaderMaterial({ name: name + '-ombre', glslVersion: THREE.GLSL3, vertexShader: dv, fragmentShader: 'precision highp float;precision highp int;out vec4 oCol;\n' + (depthFrag || 'void main(){oCol=vec4(1.);}'), uniforms: m.uniforms, side: depthSide, colorWrite: false, defines: defines || {} });
  return m;
}

export class Pipeline {
  constructor(canvas, qname = 'haute') {
    this.tourS = 0;
    this.q = { ...QUALITY[qname] }; this.qname = qname; this.canvas = canvas;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false; r.autoClear = false; r.sortObjects = true; r.debug.checkShaderErrors = true;
    this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false; this.camera = new THREE.PerspectiveCamera(42, 1, .25, 9000);
    this.sky = new Sky(r, this.q.sky); this.casc = new Cascades(r, this.q.sh, this.q.sh8); this.post = new Post(r, G, this.q);
    G.uCloudTex.value = this.sky.ombre.texture; for (let i = 0; i < 3; i++) G['uSh' + i].value = this.casc.t[i].depthTexture; G.uGl0.value = this.casc.t[0].texture; G.uGl1.value = this.casc.t[1].texture; G.uShRes.value.fromArray(this.q.sh);
    G.uSH.value = this.sky.sh; G.uSunDir.value = this.sky.keyDir; G.uSunCol.value = this.sky.keyCol;
    this.semis = this.casc.semis = []; this.swapList = []; this.glassList = []; this.focus = [0, 1, 2].map(() => ({ x: 0, y: 12, z: 0, half: 50 })); this.focus[1] = { x: -6, y: 18, z: 0, half: 100 }; this.focus[2] = { x: 0, y: 0, z: 40, half: 430 };
    this.swapped = false; this.swap = (m, light) => { if (m === 'glass') { G.uBord.value = light; for (const o of this.glassList) o.material = o.userData.glassMat; } else if (m) { this.swapped = !!light; for (const o of this.swapList) { const u = o.userData; o.material = u.mat.userData.depth; if (u.sgeo) o.geometry = u.sgeo; else if (light && u.coarse) o.geometry = u.coarse; } } else { const g = this.swapped; this.swapped = false; for (const o of this.swapList) { const u = o.userData; o.material = u.mat; if (u.sgeo || (g && u.coarse)) o.geometry = u.full; } for (const o of this.glassList) o.material = o.userData.mat; } };
    this.frame = 0; this.resScale = 1; this.dome();
  }
  dome() {
    this.domeU = { uTrueSun: { value: this.sky.sunDir }, uSunDisk: { value: V3() }, uMoonDir: { value: this.sky.moonDir }, uMoonCol2: { value: V3() }, uNight: { value: 0 }, uVoile: { value: 0 }, uAmbC: { value: this.sky.amb }, tNu: { value: null }, uNu: { value: V4() }, uNu2: { value: V4() } };
    const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.BackSide, depthWrite: false, uniforms: { ...G, ...this.domeU }, vertexShader: 'precision highp float;uniform mat4 viewMatrix,projectionMatrix;in vec3 position;out vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}', fragmentShader: FRAG_HEAD + NOISE + LIGHT_UNIFORMS + SKY_DOME_FRAG() });
    const s = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 32), m); s.frustumCulled = false; s.renderOrder = 50; s.matrixAutoUpdate = false; this.scene.add(s); this.domeMesh = s;
  }
  /** Ajoute un maillage : couches d'ombre voulues (0 proche, 1 édifice, 2 lointain) et participation aux sondes. */
  add(mesh, { shadow = [], probe = false, parent = null } = {}) {
    this.scope?.push(mesh);    mesh.userData.mat = mesh.material; for (const i of shadow) mesh.layers.enable(LAYER.SH0 + i); if (probe) mesh.layers.enable(LAYER.PROBE);
    if (shadow.length || probe) this.swapList.push(mesh); (parent || this.scene).add(mesh); if (!mesh.matrixAutoUpdate) mesh.matrixWorldNeedsUpdate = false; return mesh;
  }
  addGlass(mesh, glassMat, parent = null) { this.scope?.push(mesh); mesh.userData.mat = mesh.material; mesh.userData.glassMat = glassMat; mesh.layers.enable(LAYER.GLASS); this.glassList.push(mesh); (parent || this.scene).add(mesh); return mesh; }
  remove(mesh) { mesh.parent?.remove(mesh); let i = this.swapList.indexOf(mesh); if (i >= 0) this.swapList.splice(i, 1); i = this.glassList.indexOf(mesh); if (i >= 0) this.glassList.splice(i, 1); }
  initProbes(box) { this.probes = new Probes(this.renderer, G, { ...box, dirs: this.q.dirs, step: this.q.pas || 1.4, res: this.q.sonde || 640 }); }
  /** Rend toute la mémoire graphique d'un coup ; ce moteur ne servira plus. */
  eteint() { if (this.mort) return; this.mort = true; const r = this.renderer; try { r.setAnimationLoop(null); r.dispose(); r.forceContextLoss(); } catch { } this.scene.clear(); }
  resize(w, h, dpr = 1) {
    this.cw = w; this.ch = h; this.dpr = dpr; this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.applyScale();
  }
  applyScale() { const s = this.q.scale * this.resScale * this.dpr, w = Math.max(16, Math.round(this.cw * s)), h = Math.max(16, Math.round(this.ch * s)); if (this.post.w !== w || this.post.h !== h) this.post.resize(w, h); }
  /** Prépare lumière et ombres (sans dessiner l'image). */
  prepare(dt, force = false) {
    const s = this.sky; s.update(dt, force); this.post.expo.u.uE.value.z = (7 - 2.9 * s.night) * (1 + .55 * G.uIndoor.value * (1 - s.night)); /* dedans, l'œil s'ouvre davantage */ G.uSky.value = s.texture; G.uCloud.value.set(s.photo(), s.wind[0], s.wind[1], .62 * Math.min(1, (1 - s.night) * 1.2));
    const k = Math.max(0, 1 - s.cover * .2); this.domeU.uSunDisk.value.copy(s.sunCol).multiplyScalar(4 * k); this.domeU.uMoonCol2.value.copy(s.moonCol); this.domeU.uNight.value = Math.max(s.night, .8 * Math.max(0, (s.voile || 0) - .6) / .4); this.domeU.uVoile.value = s.voile || 0;
    { const w = s.photo(), a = Math.atan2(s.sunDir.z, s.sunDir.x) + .2 * Math.sin(s.wind[0] / 3100); if (force) this.sens = (Math.floor(s.day / 30.5) + Math.floor((s.hour + .6) / 3.5)) & 1 ? -1 : 1; /* deux ciels pour un ; ce décalage laisse du bleu derrière le titre */ this.domeU.uNu.value.set(w * s.density, Math.cos(a), Math.sin(a), this.sens || 1); this.domeU.uNu2.value.set(.8 * Math.max(0, 1 - s.cover / .30), (s.wind[0] / 900) % 512, 0, 0); }
    const h = s.sh, q = c => h[0][c] * .886227 + h[1][c] * 1.023328 + h[6][c] * .495416; G.uPrY.value = Math.max(1e-6, (.2126 * q('x') + .7152 * q('y') + .0722 * q('z')) / Math.PI);
    this.scene.updateMatrixWorld(); const c = this.casc; c.update(this.scene, s.keyDir, this.focus, this.swap, force);
    G.uShM0.value.copy(c.mats[0]); G.uShM1.value.copy(c.mats[1]); G.uShM2.value.copy(c.mats[2]); G.uShTex.value.set(2 * c.half[0] / c.res[0], 2 * c.half[1] / c.res[1], 2 * c.half[2] / c.res[2], 0);
    // une image sur deux pour l'ombre proche, l'autre pour les sondes : le travail reste égal d'une image à la suivante
    this.tourS++; if (this.probes && !force && (c.last[0].f !== c.frame ? this.tourS >= 2 * this.q.probeEvery - 1 : this.tourS > 8)) { this.tourS = 0; this.probes.update(this.scene, this.swap, 1); }
  }
  render(dt) {
    const r = this.renderer; this.frame++; r.info.reset(); this.prepare(dt);
    r.setRenderTarget(this.post.main); r.setClearColor(0, 0); r.clear(true, true, false); this.camera.layers.set(0); this.camera.updateMatrixWorld(); for (const s of this.semis) s.vise(this.camera); r.render(this.scene, this.camera);
    this.post.render(this.camera, dt, null);
  }
  /** Pose les nuages photographiés (gfx/photos.js), ou garde les nuages calculés. */
  nuages(t) { this.domeU.tNu.value = t; this.sky.nuages = !!t; }
  /** Rétablit tout l'éclairage d'un coup (chargement, changement brusque). */
  settle(cycles = 2) { this.sky.neuf = true; this.prepare(0, true); if (this.probes) this.probes.bake(this.scene, this.swap, cycles); this.post.first = true; }
}
