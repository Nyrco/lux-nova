// Le rendu : dans quel ordre l'image se dessine (ombres, ciel, scène, retouches finales) et avec
// quelle finesse.

import * as THREE from 'three';
import { Sky, SKY_DOME_FRAG } from './sky.js';
import { Cascades, LAYER } from './shadows.js';
import { Probes } from './probes.js';
import { Post } from './post.js';
import { FRAG_LIT, FRAG_HEAD, NOISE, LIGHT_UNIFORMS } from './glsl.js';

export const QUALITY = {
  haute: {
    msaa: 4,
    ao: true,
    vol: true,
    fxaa: false,
    sh: [2048, 2048, 1024],
    scale: 1,
    sky: 1280,
    dirs: 128,
    probeEvery: 1,
    aniso: 8,
    grass: 1,
    trees: 1,
    crowd: 1,
  },
  moyenne: {
    msaa: 2,
    ao: true,
    vol: true,
    fxaa: false,
    sh: [1536, 2048, 1024],
    scale: 0.85,
    sky: 1024,
    dirs: 96,
    probeEvery: 1,
    aniso: 4,
    grass: 0.5,
    trees: 0.7,
    crowd: 0.75,
  },
  essai: {
    msaa: 4,
    ao: true,
    vol: true,
    fxaa: false,
    sh: [1536, 1536, 512],
    scale: 1,
    sky: 640,
    dirs: 34,
    probeEvery: 1,
    aniso: 4,
    grass: 0.5,
    trees: 0.7,
    crowd: 1,
  },
  // téléphones : en tout moins de 150 Mo de mémoire graphique, là où « moyenne » en prend 380
  legere: {
    msaa: 0,
    ao: true,
    vol: false,
    fxaa: true,
    sh: [1024, 1024, 512],
    sh8: true,
    scale: 0.8,
    sky: 512,
    dirs: 40,
    pas: 2,
    sonde: 384,
    probeEvery: 3,
    aniso: 2,
    tex: 512,
    vit: 0.5,
    grass: 0.2,
    trees: 0.4,
    crowd: 0.5,
    leger: true,
    photo: 512,
    pierres: 26,
  },
  minime: {
    msaa: 0,
    ao: false,
    vol: false,
    fxaa: true,
    sh: [768, 768, 256],
    sh8: true,
    scale: 0.62,
    sky: 256,
    dirs: 24,
    pas: 2.6,
    sonde: 256,
    probeEvery: 4,
    aniso: 1,
    tex: 256,
    vit: 0.35,
    grass: 0.1,
    trees: 0.25,
    crowd: 0.35,
    leger: true,
    photo: 256,
    pierres: 14,
  },
  basse: {
    msaa: 0,
    ao: true,
    vol: false,
    fxaa: true,
    sh: [1024, 1536, 512],
    scale: 0.72,
    sky: 768,
    dirs: 64,
    probeEvery: 2,
    aniso: 2,
    grass: 0.3,
    trees: 0.5,
    crowd: 0.5,
    photo: 512,
  },
};

const V3 = () => new THREE.Vector3();
const V4 = () => new THREE.Vector4();
/** Uniformes globaux partagés par référence entre tous les matériaux. */
export const G = {
  uTime: { value: 0 },
  uSunDir: { value: V3() },
  uSunCol: { value: V3() },
  uSH: { value: Array.from({ length: 9 }, V3) },
  uSky: { value: null },
  tPh: { value: null },
  uSh0: { value: null },
  uSh1: { value: null },
  uSh2: { value: null },
  uGl0: { value: null },
  uGl1: { value: null },
  uShM0: { value: new THREE.Matrix4() },
  uShM1: { value: new THREE.Matrix4() },
  uShM2: { value: new THREE.Matrix4() },
  uShTex: { value: V4() },
  uShRes: { value: V3() },
  uPr0: { value: null },
  uPr1: { value: null },
  uPr2: { value: null },
  uPrMin: { value: V4() },
  uPrN: { value: V4() },
  uPrAtl: { value: V4() },
  uPrY: { value: 1 },
  uPlan: { value: [new THREE.Vector4(1e9, 0, 0, 0), V4()] },
  uBord: { value: 0 },
  uFog: { value: new THREE.Vector4(0.00016, 160, 1, 0) },
  uFogCol: { value: V3() },
  uSeason: { value: V4() },
  uCloudTex: { value: null },
  uCloud: { value: new THREE.Vector4(0.4, 0, 0, 0.7) },
  uIndoor: { value: 0 },
  uCier: { value: [V4(), V4(), V4()] }, // feux de cire : l'autel, la couronne de lumière, puis les cinq chapelles (rayon, hauteur, centre du rond-point, force)
  uBout: { value: Array.from({ length: 8 }, () => V4()) }, // cierge à la main et chandelles proches : place, force ; la première à zéro coupe tout
  uFeu: { value: new THREE.Vector4(0, 0, 0, 0) }, // incendie ou feu de joie : place, force
};

/**
 * Fabrique un matériau éclairé et ses variantes d'ombre.
 * vert : code sommet complet (sans l'en-tête) ; frag : corps complet utilisant FRAG_LIT.
 */
export function litMaterial({
  name,
  vert,
  frag,
  uniforms = {},
  side = THREE.FrontSide,
  depthFrag = null,
  transparent = false,
  depthSide = THREE.DoubleSide,
  defines,
  head = FRAG_LIT,
  ...rest
}) {
  const vh = `
precision highp float;
precision highp int;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
uniform float uTime;
`;
  const rawShaderMaterial = new THREE.RawShaderMaterial({
    name,
    glslVersion: THREE.GLSL3,
    vertexShader: vh + vert,
    fragmentShader: head + frag,
    uniforms: { ...G, ...uniforms },
    side,
    transparent,
    defines: defines || {},
    ...rest,
  });
  const dv =
    vh.replace('uniform float uTime;', 'uniform float uTime;\n#define DEPTH_PASS\n') + vert;
  rawShaderMaterial.userData.depth = new THREE.RawShaderMaterial({
    name: name + '-ombre',
    glslVersion: THREE.GLSL3,
    vertexShader: dv,
    fragmentShader:
      'precision highp float;precision highp int;out vec4 oCol;\n' +
      (depthFrag || 'void main(){oCol=vec4(1.);}'),
    uniforms: rawShaderMaterial.uniforms,
    side: depthSide,
    colorWrite: false,
    defines: defines || {},
  });
  return rawShaderMaterial;
}

export class Pipeline {
  constructor(canvas, qname = 'haute') {
    this.tourS = 0;
    this.q = { ...QUALITY[qname] };
    this.qname = qname;
    this.canvas = canvas;
    const renderer = (this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      stencil: false,
      depth: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    }));
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.info.autoReset = false;
    renderer.autoClear = false;
    renderer.sortObjects = true;
    renderer.debug.checkShaderErrors = true;
    this.scene = new THREE.Scene();
    this.scene.matrixWorldAutoUpdate = false;
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.25, 9000);
    this.sky = new Sky(renderer, this.q.sky);
    this.casc = new Cascades(renderer, this.q.sh, this.q.sh8);
    this.post = new Post(renderer, G, this.q);
    G.uCloudTex.value = this.sky.ombre.texture;
    for (let i = 0; i < 3; i++) {
      G['uSh' + i].value = this.casc.t[i].depthTexture;
    }

    G.uGl0.value = this.casc.t[0].texture;
    G.uGl1.value = this.casc.t[1].texture;
    G.uShRes.value.fromArray(this.q.sh);
    G.uSH.value = this.sky.sh;
    G.uSunDir.value = this.sky.keyDir;
    G.uSunCol.value = this.sky.keyCol;
    this.semis = this.casc.semis = [];
    this.swapList = [];
    this.glassList = [];
    this.focus = [0, 1, 2].map(() => ({ x: 0, y: 12, z: 0, half: 50 }));
    this.focus[1] = { x: -6, y: 18, z: 0, half: 100 };
    this.focus[2] = { x: 0, y: 0, z: 40, half: 430 };
    this.swapped = false;
    this.swap = (m, light) => {
      if (m === 'glass') {
        G.uBord.value = light;
        for (const maillage of this.glassList) {
          maillage.material = maillage.userData.glassMat;
        }
      } else if (m) {
        this.swapped = !!light;
        for (const maillage of this.swapList) {
          const u = maillage.userData;
          maillage.material = u.mat.userData.depth;
          if (u.sgeo) {
            maillage.geometry = u.sgeo;
          } else if (light && u.coarse) {
            maillage.geometry = u.coarse;
          }
        }
      } else {
        const swapped = this.swapped;
        this.swapped = false;
        for (const maillage of this.swapList) {
          const u = maillage.userData;
          maillage.material = u.mat;
          if (u.sgeo || (swapped && u.coarse)) {
            maillage.geometry = u.full;
          }
        }

        for (const maillage of this.glassList) {
          maillage.material = maillage.userData.mat;
        }
      }
    };

    this.frame = 0;
    this.resScale = 1;
    this.dome();
  }

  dome() {
    this.domeU = {
      uTrueSun: { value: this.sky.sunDir },
      uSunDisk: { value: V3() },
      uMoonDir: { value: this.sky.moonDir },
      uMoonCol2: { value: V3() },
      uNight: { value: 0 },
      uVoile: { value: 0 },
      uAmbC: { value: this.sky.amb },
      tNu: { value: null },
      uNu: { value: V4() },
      uNu2: { value: V4() },
    };
    const rawShaderMaterial = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { ...G, ...this.domeU },
      vertexShader: `
precision highp float;
uniform mat4 viewMatrix, projectionMatrix;
in vec3 position;
out vec3 vD;
void main() {
  vD = position;
  vec4 p = projectionMatrix*vec4(mat3(viewMatrix)*position, 1.);
  gl_Position = p.xyww;
}
`,
      fragmentShader: FRAG_HEAD + NOISE + LIGHT_UNIFORMS + SKY_DOME_FRAG(),
    });
    const domeMesh = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 32), rawShaderMaterial);
    domeMesh.frustumCulled = false;
    domeMesh.renderOrder = 50;
    domeMesh.matrixAutoUpdate = false;
    this.scene.add(domeMesh);
    this.domeMesh = domeMesh;
  }

  /**
   * Ajoute un maillage : couches d'ombre voulues (0 proche, 1 édifice, 2 lointain) et participation
   * aux sondes.
   */
  add(mesh, { shadow = [], probe = false, parent = null } = {}) {
    this.scope?.push(mesh);
    mesh.userData.mat = mesh.material;
    for (const i of shadow) {
      mesh.layers.enable(LAYER.SH0 + i);
    }

    if (probe) {
      mesh.layers.enable(LAYER.PROBE);
    }

    if (shadow.length || probe) {
      this.swapList.push(mesh);
    }

    (parent || this.scene).add(mesh);
    if (!mesh.matrixAutoUpdate) {
      mesh.matrixWorldNeedsUpdate = false;
    }

    return mesh;
  }

  addGlass(mesh, glassMat, parent = null) {
    this.scope?.push(mesh);
    mesh.userData.mat = mesh.material;
    mesh.userData.glassMat = glassMat;
    mesh.layers.enable(LAYER.GLASS);
    this.glassList.push(mesh);
    (parent || this.scene).add(mesh);
    return mesh;
  }

  remove(mesh) {
    mesh.parent?.remove(mesh);
    let i = this.swapList.indexOf(mesh);
    if (i >= 0) {
      this.swapList.splice(i, 1);
    }

    i = this.glassList.indexOf(mesh);
    if (i >= 0) {
      this.glassList.splice(i, 1);
    }
  }

  initProbes(box) {
    this.probes = new Probes(this.renderer, G, {
      ...box,
      dirs: this.q.dirs,
      step: this.q.pas || 1.4,
      res: this.q.sonde || 640,
    });
  }

  /** Rend toute la mémoire graphique d'un coup ; ce moteur ne servira plus. */
  eteint() {
    if (this.mort) {
      return;
    }

    this.mort = true;
    const renderer = this.renderer;
    try {
      renderer.setAnimationLoop(null);
      renderer.dispose();
      renderer.forceContextLoss();
    } catch {}

    this.scene.clear();
  }

  resize(largeur, hauteur, dpr = 1) {
    this.cw = largeur;
    this.ch = hauteur;
    this.dpr = dpr;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(largeur, hauteur, false);
    this.camera.aspect = largeur / hauteur;
    this.camera.updateProjectionMatrix();
    this.applyScale();
  }

  applyScale() {
    const s = this.q.scale * this.resScale * this.dpr;
    const w = Math.max(16, Math.round(this.cw * s));
    const h = Math.max(16, Math.round(this.ch * s));
    if (this.post.w !== w || this.post.h !== h) {
      this.post.resize(w, h);
    }
  }

  /** Prépare lumière et ombres (sans dessiner l'image). */
  prepare(dt, force = false) {
    const sky = this.sky;
    sky.update(dt, force);
    this.post.expo.u.uE.value.z =
      (7 - 2.9 * sky.night) * (1 + 0.55 * G.uIndoor.value * (1 - sky.night)); // dedans, l'œil s'ouvre davantage
    G.uSky.value = sky.texture;
    G.uCloud.value.set(
      sky.photo(),
      sky.wind[0],
      sky.wind[1],
      0.62 * Math.min(1, (1 - sky.night) * 1.2),
    );
    const k = Math.max(0, 1 - sky.cover * 0.2);
    this.domeU.uSunDisk.value.copy(sky.sunCol).multiplyScalar(4 * k);
    this.domeU.uMoonCol2.value.copy(sky.moonCol);
    this.domeU.uNight.value = Math.max(
      sky.night,
      (0.8 * Math.max(0, (sky.voile || 0) - 0.6)) / 0.4,
    );
    this.domeU.uVoile.value = sky.voile || 0;
    {
      const w = sky.photo();
      const a = Math.atan2(sky.sunDir.z, sky.sunDir.x) + 0.2 * Math.sin(sky.wind[0] / 3100);
      if (force) {
        this.sens = (Math.floor(sky.day / 30.5) + Math.floor((sky.hour + 0.6) / 3.5)) & 1 ? -1 : 1;
      } // deux ciels pour un ; ce décalage laisse du bleu derrière le titre

      this.domeU.uNu.value.set(w * sky.density, Math.cos(a), Math.sin(a), this.sens || 1);
      this.domeU.uNu2.value.set(
        0.8 * Math.max(0, 1 - sky.cover / 0.3),
        (sky.wind[0] / 900) % 512,
        0,
        0,
      );
    }

    const h = sky.sh;
    const q = (c) => h[0][c] * 0.886227 + h[1][c] * 1.023328 + h[6][c] * 0.495416;
    G.uPrY.value = Math.max(1e-6, (0.2126 * q('x') + 0.7152 * q('y') + 0.0722 * q('z')) / Math.PI);
    this.scene.updateMatrixWorld();
    const casc = this.casc;
    casc.update(this.scene, sky.keyDir, this.focus, this.swap, force);
    G.uShM0.value.copy(casc.mats[0]);
    G.uShM1.value.copy(casc.mats[1]);
    G.uShM2.value.copy(casc.mats[2]);
    G.uShTex.value.set(
      (2 * casc.half[0]) / casc.res[0],
      (2 * casc.half[1]) / casc.res[1],
      (2 * casc.half[2]) / casc.res[2],
      0,
    );
    // une image sur deux pour l'ombre proche, l'autre pour les sondes : le travail reste égal d'une
    // image à la suivante
    this.tourS++;
    if (
      this.probes &&
      !force &&
      (casc.last[0].f !== casc.frame ? this.tourS >= 2 * this.q.probeEvery - 1 : this.tourS > 8)
    ) {
      this.tourS = 0;
      this.probes.update(this.scene, this.swap, 1);
    }
  }

  render(dt) {
    const renderer = this.renderer;
    this.frame++;
    renderer.info.reset();
    this.prepare(dt);
    renderer.setRenderTarget(this.post.main);
    renderer.setClearColor(0, 0);
    renderer.clear(true, true, false);
    this.camera.layers.set(0);
    this.camera.updateMatrixWorld();
    for (const semi of this.semis) {
      semi.vise(this.camera);
    }

    renderer.render(this.scene, this.camera);
    this.post.render(this.camera, dt, null);
  }

  /** Pose les nuages photographiés (gfx/photos.js), ou garde les nuages calculés. */
  nuages(t) {
    this.domeU.tNu.value = t;
    this.sky.nuages = !!t;
  }

  /** Rétablit tout l'éclairage d'un coup (chargement, changement brusque). */
  settle(cycles = 2) {
    this.sky.neuf = true;
    this.prepare(0, true);
    if (this.probes) {
      this.probes.bake(this.scene, this.swap, cycles);
    }

    this.post.first = true;
  }
}
