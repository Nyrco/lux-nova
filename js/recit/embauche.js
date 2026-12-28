import * as THREE from 'three';
import { litMaterial } from '../gfx/pipeline.js';
import { T as TX } from '../gfx/materials.js';
import { Mason, frame } from '../arch/builder.js';
import { beam } from '../arch/roof.js';
import { slope, TM } from '../world/town.js';
import { freeCraft } from '../world/pool.js';
import { enseigne } from '../ui/dessins.js';
const { PI, sin, cos, min, max } = Math;

// Le tableau d'embauche : des planches entre deux poteaux, un petit toit contre la pluie, et une affiche par personne qui cherche de l'ouvrage.
// Personne ne sait lire : on y a dessiné ce que chacun sait faire. L'affiche s'en va avec celui qu'on engage.
const LARG = 1.86, HAUT = .98, BAS = .92, PX = 220;
let gB = null;
const bois = () => gB ||= (() => {
  const b = new Mason(1203); b.f = frame(0, 0, 0); b.o = 1; for (const s of [-1, 1]) { beam(b, [s * 1.0, -.25, 0], [s * 1.0, 2.22, 0], .11, .11, 1); beam(b, [s * 1.0, 2.05, -.34], [s * 1.0, 2.05, .40], .08, .08, 1); beam(b, [s * 1.0, .20, -.05], [s * 1.0, .78, -.42], .07, .07, 1); beam(b, [s * 1.0, .0, -.40], [s * 1.0, .12, -.40], .12, .12, 1); }
  const n = 5, h = (HAUT + .10) / n; for (let i = 0; i < n; i++) { b.tint = i * 3 % 4 === 1 ? 1 : 0; const y = BAS - .05 + (i + .5) * h; beam(b, [-1.04 + (i % 2) * .02, y, .062], [1.04 - (i % 3) * .015, y, .062], .034, h - .012, 1); } b.tint = 0;
  slope(b, [-1.22, 2.02, .52], [1.22, 2.02, .52], [1.22, 2.42, -.02], [-1.22, 2.42, -.02], TM.OAK, 1, .035); slope(b, [1.22, 2.10, -.42], [-1.22, 2.10, -.42], [-1.22, 2.42, .02], [1.22, 2.42, .02], TM.OAK, 2, .035); beam(b, [-1.25, 2.45, 0], [1.25, 2.45, 0], .09, .07, 1); return b.finish().geo;
})();

export class Tableau {
  /** L : [{ id, dessin }] ; (x, z) : le pied ; a : vers qui l'on se tourne. */
  constructor(M, L, x, z, a) {
    this.M = M; this.L = L; this.x = x; this.z = z; this.a = a; this.type = 'tableau'; const y = this.y = M.C.ground(x, z), c = cos(a), s = sin(a), mk = (g, mat, sh) => { const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false; const e = m.matrixWorld.elements; e[0] = c; e[2] = -s; e[8] = s; e[10] = c; e[12] = x; e[13] = y; e[14] = z; m.ws = new THREE.Sphere(new THREE.Vector3(x, y + 1.3, z), 1.9); M.P.add(m, sh ? { shadow: [0] } : {}); return m; };
    this.m = mk(bois(), freeCraft(), 1); const cv = this.cv = document.createElement('canvas'); cv.width = Math.round(LARG * PX); cv.height = Math.round(HAUT * PX); const t = this.t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
    const g = this.g = new THREE.PlaneGeometry(LARG, HAUT); g.translate(0, BAS + HAUT / 2, .092);
    this.p = mk(g, litMaterial({ name: 'affiches', side: THREE.DoubleSide, uniforms: { tA: { value: t }, tNoise: TX.noise }, vert: 'in vec3 position;in vec2 uv;out vec3 vP;out vec2 vU;out vec3 vN;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vN=mat3(modelMatrix)*vec3(0.,0.,1.);gl_Position=projectionMatrix*viewMatrix*w;}', frag: /* glsl */`in vec3 vP;in vec2 vU;in vec3 vN;uniform sampler2D tA,tNoise;void main(){vec4 a=texture(tA,vU);if(a.a<.5)discard;vec4 n=texture(tNoise,vU*vec2(2.1,1.2));Surf s;s.P=vP;s.Ng=normalize(vN);s.N=normalize(s.Ng+vec3(n.x-.5,n.y-.5,0.)*.14);s.V=normalize(cameraPosition-vP);vec3 c=a.rgb/max(a.a,.01);s.alb=c*c*(.86+.24*n.z);s.rough=.9;s.f0=.03;s.metal=0.;s.ao=1.;s.trans=0.;s.emis=vec3(0.);vec4 o=shade(s);o.rgb=applyFog(o.rgb,vP);oCol=o;}` }), 0); this.peint([]);
  }
  /** Repeint les affiches ; pris : ceux qui sont déjà engagés. */
  maj(pris) { this.peint(pris); }
  peint(pris) {
    const cv = this.cv, x = cv.getContext('2d'), W = cv.width, H = cv.height, n = this.L.length, w = min(W / n * .86, H * .74), h = H * .90; x.clearRect(0, 0, W, H);
    this.L.forEach((q, i) => {
      const cx = (i + .5) / n * W, r = [-.045, .03, -.02, .05][i % 4], parti = pris.includes(q.id); x.save(); x.translate(cx, H / 2 + [2, -4, 5, 0][i % 4]); x.rotate(r);
      if (parti) { /* il n'en reste qu'un coin, sous son clou */ x.fillStyle = '#d9c79c'; x.beginPath(); x.moveTo(-w * .20, -h / 2); x.lineTo(w * .22, -h / 2); x.lineTo(w * .10, -h * .38); x.lineTo(-w * .02, -h * .33); x.lineTo(-w * .13, -h * .40); x.closePath(); x.fill(); }
      else {
        const g = x.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2); g.addColorStop(0, '#efe2c2'); g.addColorStop(.6, '#e3d2a8'); g.addColorStop(1, '#cdb685'); x.fillStyle = g; x.beginPath(); x.moveTo(-w / 2, -h / 2 + 3); for (let k = 0; k <= 6; k++) x.lineTo(-w / 2 + w * k / 6, -h / 2 + (k * 5 % 4)); for (let k = 0; k <= 6; k++) x.lineTo(w / 2 - (k * 7 % 4), -h / 2 + h * k / 6); for (let k = 0; k <= 6; k++) x.lineTo(w / 2 - w * k / 6, h / 2 - (k * 3 % 5)); x.closePath(); x.fill();
        const e = w * .84 / 96; x.save(); x.translate(-48 * e, -h * .44); x.scale(e, e); for (const [d, c, l] of enseigne(q.dessin)) { const P = new Path2D(d); if (c === 'lavis') { x.fillStyle = l; x.fill(P); } else { x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#2a1a10'; x.lineWidth = l * 1.25; x.stroke(P); } } x.restore();
        x.strokeStyle = 'rgba(42,26,16,.62)'; x.lineWidth = 1.6; for (let k = 0; k < 2; k++) { x.beginPath(); for (let u = 0; u <= 14; u++) x.lineTo(-w * .34 + w * .68 * u / 14 * (k ? .7 : 1), h * (.25 + k * .10) + (u * 37 % 5 - 2) * 1.1); x.stroke(); }
      }
      x.fillStyle = '#1b1714'; x.beginPath(); x.arc(0, -h * .455, 3.4, 0, 6.3); x.fill(); x.fillStyle = 'rgba(255,240,210,.5)'; x.beginPath(); x.arc(-1, -h * .455 - 1, 1.1, 0, 6.3); x.fill(); x.restore();
    }); this.t.needsUpdate = true;
  }
  ote() { if (this.mort) return; this.mort = true; this.M.P.remove(this.m); this.M.P.remove(this.p); this.g.dispose(); this.t.dispose(); this.p.material.dispose(); this.cv.width = this.cv.height = 1; }
}
