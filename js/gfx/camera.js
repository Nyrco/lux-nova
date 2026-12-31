import * as THREE from 'three';
import { clamp, damp, lerp } from '../core/util.js';

// Caméra de maître d'œuvre : orbite fluide autour d'un point, au toucher comme à la souris.
export class OrbitCam {
  constructor(cam, element) {
    this.cam = cam;
    this.el = element;
    this.t = new THREE.Vector3(0, 10, 0);
    this.g = { x: 0, y: 10, z: 0, d: 150, a: 0.7, e: 0.35 };
    this.c = { ...this.g };
    this.enabled = true;
    this.ground = () => 0;
    this.limit = 420;
    this.auto = 0;
    this.fov = 42;
    this.dec = { x: 0, y: 0 };
    this.dc = { x: 0, y: 0 };
    this.ptr = new Map();
    this.keys = new Set();
    this.moved = 0;
    this.idle = 0;
    element.addEventListener('pointerdown', (evenement) => {
      if (!this.enabled) {
        return;
      }

      element.setPointerCapture?.(evenement.pointerId);
      this.ptr.set(evenement.pointerId, {
        x: evenement.clientX,
        y: evenement.clientY,
        b: evenement.button,
      });
      this.moved = 0;
      this.idle = 0;
      this.fly = null;
    });
    element.addEventListener('pointermove', (evenement) => {
      const p = this.ptr.get(evenement.pointerId);
      if (!p || !this.enabled) {
        return;
      }

      const dx = evenement.clientX - p.x;
      const dy = evenement.clientY - p.y;
      this.moved += Math.abs(dx) + Math.abs(dy);
      this.idle = 0;
      const size = this.ptr.size;
      if (size === 1) {
        if (p.b === 2 || p.b === 1 || evenement.shiftKey) {
          this.pan(dx, dy);
        } else {
          this.g.a -= dx * 0.0052;
          this.g.e = clamp(this.g.e + dy * 0.0042, 0.015, 1.5);
        }
      } else if (size === 2) {
        const trouve = [...this.ptr.values()].find((q) => q !== p);
        const distance = Math.hypot(p.x - trouve.x, p.y - trouve.y);
        const d1 = Math.hypot(evenement.clientX - trouve.x, evenement.clientY - trouve.y);
        if (d1 > 4) {
          this.zoom(distance / d1);
        }

        this.pan(dx * 0.5, dy * 0.5);
      }

      p.x = evenement.clientX;
      p.y = evenement.clientY;
    });
    const up = (evenement) => this.ptr.delete(evenement.pointerId);
    element.addEventListener('pointerup', up);
    element.addEventListener('pointercancel', up);
    element.addEventListener('contextmenu', (evenement) => evenement.preventDefault());
    element.addEventListener(
      'wheel',
      (evenement) => {
        if (!this.enabled) {
          return;
        }

        evenement.preventDefault();
        this.idle = 0;
        this.fly = null;
        this.zoom(Math.exp(clamp(evenement.deltaY, -120, 120) * 0.0016));
      },
      { passive: false },
    );
    addEventListener('keydown', (evenement) => {
      if (evenement.target.closest?.('input,textarea,select')) {
        return;
      }

      this.keys.add(evenement.code);
    });
    addEventListener('keyup', (evenement) => this.keys.delete(evenement.code));
    addEventListener('blur', () => this.keys.clear());
  }

  zoom(k) {
    this.g.d = clamp(this.g.d * k, 5, 620);
  }

  pan(dx, dy) {
    const s = this.g.d * 0.00125;
    const a = this.g.a;
    const sx = Math.cos(a);
    const sz = -Math.sin(a);
    const fx = -Math.sin(a);
    const fz = -Math.cos(a);
    const part = clamp(1.15 - this.g.e, 0.0, 1);
    this.g.x -= dx * s * sx;
    this.g.z -= dx * s * sz;
    const up = part * 0.75;
    this.g.y = clamp(this.g.y + dy * s * up, 0, 90);
    this.g.x += -fx * -dy * s * (1 - up * 0.6);
    this.g.z += -fz * -dy * s * (1 - up * 0.6);
    this.bound();
  }

  bound() {
    const distance = Math.hypot(this.g.x, this.g.z);
    if (distance > this.limit) {
      this.g.x *= this.limit / distance;
      this.g.z *= this.limit / distance;
    }
  }

  /** Trajet doux vers un point de vue. */
  flyTo(v, dur = 2.2) {
    const from = { ...this.c };
    const to = { ...this.g, ...v };
    let da = (to.a - from.a) % (Math.PI * 2);
    if (da > Math.PI) {
      da -= Math.PI * 2;
    }

    if (da < -Math.PI) {
      da += Math.PI * 2;
    }

    to.a = from.a + da;
    this.fly = { from, to, t: 0, dur };
    Object.assign(this.g, to);
  }

  /**
   * Décale l'image sans toucher à la perspective : fractions d'écran, vers la droite et vers le
   * haut.
   */
  cadre(x = 0, y = 0, net) {
    this.dec.x = x;
    this.dec.y = y;
    if (net) {
      this.dc.x = x;
      this.dc.y = y;
    }
  }

  set(v) {
    Object.assign(this.g, v);
    this.c = { ...this.g };
    this.fly = null;
    this.apply();
  }

  update(idle) {
    const g = this.g;
    const c = this.c;
    this.idle += idle;
    if (this.enabled) {
      const k = this.keys;
      const v = g.d * 0.55 * idle;
      let compte = 0;
      let compte2 = 0;
      if (k.has('KeyW') || k.has('ArrowUp')) {
        compte2++;
      }

      if (k.has('KeyS') || k.has('ArrowDown')) {
        compte2--;
      }

      if (k.has('KeyA') || k.has('ArrowLeft')) {
        compte--;
      }

      if (k.has('KeyD') || k.has('ArrowRight')) {
        compte++;
      }

      if (k.has('KeyQ')) {
        g.a += idle * 1.1;
      }

      if (k.has('KeyE')) {
        g.a -= idle * 1.1;
      }

      if (k.has('KeyR')) {
        g.y = clamp(g.y + v * 0.6, 0, 90);
      }

      if (k.has('KeyF')) {
        g.y = clamp(g.y - v * 0.6, 0, 90);
      }

      if (compte || compte2) {
        this.fly = null;
        this.idle = 0;
        g.x += (Math.cos(g.a) * compte - Math.sin(g.a) * compte2) * v;
        g.z += (-Math.sin(g.a) * compte - Math.cos(g.a) * compte2) * v;
        this.bound();
      }
    }

    this.dc.x = damp(this.dc.x, this.dec.x, 3.2, idle);
    this.dc.y = damp(this.dc.y, this.dec.y, 3.2, idle);
    if (this.auto && !this.ptr.size) {
      g.a += this.auto * idle;
    }

    if (this.fly) {
      const fly = this.fly;
      fly.t += idle / fly.dur;
      const t = clamp(fly.t);
      const s = t * t * t * (t * (t * 6 - 15) + 10);
      for (const cle in c) {
        c[cle] = lerp(fly.from[cle], fly.to[cle] ?? c[cle], s);
      }

      if (fly.t >= 1) {
        this.fly = null;
      }
    } else {
      for (const cle in c) {
        c[cle] = damp(c[cle], g[cle], 9, idle);
      }
    }

    this.apply();
  }

  apply() {
    const c = this.c;
    const ce = Math.cos(c.e);
    this.t.set(c.x, c.y, c.z);
    const position = this.cam.position;
    position.set(
      c.x + Math.sin(c.a) * ce * c.d,
      c.y + Math.sin(c.e) * c.d,
      c.z + Math.cos(c.a) * ce * c.d,
    );
    const gy = this.ground(position.x, position.z) + 1.4;
    if (position.y < gy) {
      position.y = gy;
    }

    this.cam.lookAt(this.t);
    this.cam.updateMatrixWorld();
    const cam = this.cam;
    const d = this.dc;
    cam.updateProjectionMatrix();
    if (Math.abs(d.x) + Math.abs(d.y) > 0.0005) {
      const elements = cam.projectionMatrix.elements;
      elements[8] = -2 * d.x;
      elements[9] = -2 * d.y;
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    }
  }
}
