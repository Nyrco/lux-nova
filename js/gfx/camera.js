import * as THREE from 'three';
import { clamp, damp, lerp } from '../core/util.js';

// Caméra de maître d'œuvre : orbite fluide autour d'un point, au toucher comme à la souris.
export class OrbitCam {
  constructor(cam, el) {
    this.cam = cam; this.el = el; this.t = new THREE.Vector3(0, 10, 0); this.g = { x: 0, y: 10, z: 0, d: 150, a: .7, e: .35 }; this.c = { ...this.g }; this.enabled = true; this.ground = () => 0; this.limit = 420; this.auto = 0; this.fov = 42; this.dec = { x: 0, y: 0 }; this.dc = { x: 0, y: 0 };
    this.ptr = new Map(); this.keys = new Set(); this.moved = 0; this.idle = 0;
    el.addEventListener('pointerdown', e => { if (!this.enabled) return; el.setPointerCapture?.(e.pointerId); this.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button }); this.moved = 0; this.idle = 0; this.fly = null; });
    el.addEventListener('pointermove', e => { const p = this.ptr.get(e.pointerId); if (!p || !this.enabled) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; this.moved += Math.abs(dx) + Math.abs(dy); this.idle = 0; const n = this.ptr.size;
      if (n === 1) { if (p.b === 2 || p.b === 1 || e.shiftKey) this.pan(dx, dy); else { this.g.a -= dx * .0052; this.g.e = clamp(this.g.e + dy * .0042, .015, 1.5); } }
      else if (n === 2) { const o = [...this.ptr.values()].find(q => q !== p); const d0 = Math.hypot(p.x - o.x, p.y - o.y), d1 = Math.hypot(e.clientX - o.x, e.clientY - o.y); if (d1 > 4) this.zoom(d0 / d1); this.pan(dx * .5, dy * .5); }
      p.x = e.clientX; p.y = e.clientY; });
    const up = e => this.ptr.delete(e.pointerId); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('wheel', e => { if (!this.enabled) return; e.preventDefault(); this.idle = 0; this.fly = null; this.zoom(Math.exp(clamp(e.deltaY, -120, 120) * .0016)); }, { passive: false });
    addEventListener('keydown', e => { if (e.target.closest?.('input,textarea,select')) return; this.keys.add(e.code); }); addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => this.keys.clear());
  }
  zoom(k) { this.g.d = clamp(this.g.d * k, 5, 620); }
  pan(dx, dy) { const s = this.g.d * .00125, a = this.g.a, sx = Math.cos(a), sz = -Math.sin(a); const fx = -Math.sin(a), fz = -Math.cos(a); const lo = clamp(1.15 - this.g.e, .0, 1); this.g.x -= dx * s * sx; this.g.z -= dx * s * sz; const up = lo * .75; this.g.y = clamp(this.g.y + dy * s * up, 0, 90); this.g.x += -fx * -dy * s * (1 - up * .6); this.g.z += -fz * -dy * s * (1 - up * .6); this.bound(); }
  bound() { const r = Math.hypot(this.g.x, this.g.z); if (r > this.limit) { this.g.x *= this.limit / r; this.g.z *= this.limit / r; } }
  /** Trajet doux vers un point de vue. */
  flyTo(v, dur = 2.2) { const from = { ...this.c }; const to = { ...this.g, ...v }; let da = (to.a - from.a) % (Math.PI * 2); if (da > Math.PI) da -= Math.PI * 2; if (da < -Math.PI) da += Math.PI * 2; to.a = from.a + da; this.fly = { from, to, t: 0, dur }; Object.assign(this.g, to); }
  /** Décale l'image sans toucher à la perspective : fractions d'écran, vers la droite et vers le haut. */
  cadre(x = 0, y = 0, net) { this.dec.x = x; this.dec.y = y; if (net) { this.dc.x = x; this.dc.y = y; } }
  set(v) { Object.assign(this.g, v); this.c = { ...this.g }; this.fly = null; this.apply(); }
  update(dt) {
    const g = this.g, c = this.c; this.idle += dt;
    if (this.enabled) { const k = this.keys, v = g.d * .55 * dt; let mx = 0, mz = 0; if (k.has('KeyW') || k.has('ArrowUp')) mz++; if (k.has('KeyS') || k.has('ArrowDown')) mz--; if (k.has('KeyA') || k.has('ArrowLeft')) mx--; if (k.has('KeyD') || k.has('ArrowRight')) mx++; if (k.has('KeyQ')) g.a += dt * 1.1; if (k.has('KeyE')) g.a -= dt * 1.1; if (k.has('KeyR')) g.y = clamp(g.y + v * .6, 0, 90); if (k.has('KeyF')) g.y = clamp(g.y - v * .6, 0, 90);
      if (mx || mz) { this.fly = null; this.idle = 0; g.x += (Math.cos(g.a) * mx - Math.sin(g.a) * mz) * v; g.z += (-Math.sin(g.a) * mx - Math.cos(g.a) * mz) * v; this.bound(); } }
    this.dc.x = damp(this.dc.x, this.dec.x, 3.2, dt); this.dc.y = damp(this.dc.y, this.dec.y, 3.2, dt);
    if (this.auto && !this.ptr.size) g.a += this.auto * dt;
    if (this.fly) { const f = this.fly; f.t += dt / f.dur; const t = clamp(f.t), s = t * t * t * (t * (t * 6 - 15) + 10); for (const k in c) c[k] = lerp(f.from[k], f.to[k] ?? c[k], s); if (f.t >= 1) this.fly = null; }
    else for (const k in c) c[k] = damp(c[k], g[k], 9, dt);
    this.apply();
  }
  apply() { const c = this.c, ce = Math.cos(c.e); this.t.set(c.x, c.y, c.z); const p = this.cam.position; p.set(c.x + Math.sin(c.a) * ce * c.d, c.y + Math.sin(c.e) * c.d, c.z + Math.cos(c.a) * ce * c.d); const gy = this.ground(p.x, p.z) + 1.4; if (p.y < gy) p.y = gy; this.cam.lookAt(this.t); this.cam.updateMatrixWorld(); const C = this.cam, d = this.dc; C.updateProjectionMatrix(); if (Math.abs(d.x) + Math.abs(d.y) > .0005) { const m = C.projectionMatrix.elements; m[8] = -2 * d.x; m[9] = -2 * d.y; C.projectionMatrixInverse.copy(C.projectionMatrix).invert(); } }
}
