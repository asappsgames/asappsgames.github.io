// Thumbs, mouse and keys, turned into four numbers: steer (-1..1), quick (1: throw it into a slide), brake (0..1), fire (true once).
// Stepped with the race at a fixed rate, so the same input always gives the same run.
//   one thumb   drag sideways, measured from where it landed; a hard turn slides; a flick up fires the nitro
//   other thumb a tap brakes, holding it down (or flicking it up) fires the nitro
//   keys        arrows or WASD; holding a turn slides; down brakes, down with a turn slides at once; space fires the nitro
//   mouse       drag like a thumb, right button fires the nitro
//   nobody told them: whoever taps, clicks or presses beside the car instead of dragging steers to that side, as if it were a key
import { clamp } from './util.js';

const TAP = 0.13, SLIP = 12, PUSH = 0.20;                        // a thumb that moved less than 12 pixels has not dragged (up and down is a flick, not a tap); a tap steers this many seconds

export class Controls {
  constructor() { this.out = { steer: 0, quick: 0, brake: 0, fire: false }; this.keys = { left: false, right: false, down: false }; this.hist = new Float32Array(32); this.reset(); }
  reset() { this.id = null; this.id2 = null; this.t = 0; this.drag = 0; this.hold = 0; this.kb = 0; this.kbT = 0; this.stab = 0; this.fire = false; this.used = false; this.hist.fill(0); this.n = 0; this.kind = ''; this.moved = false; this.t0 = 0; this.x0 = 0.5; this.taps = 0; this.push = 0; this.side = 0; this.dragT = -9; }
  /** Somebody who presses instead of dragging. */
  get presses() { return !this.moved && this.t - this.dragT > 2 && Math.abs(this.x0 - 0.5) > 0.06; }
  get busy() { return this.id !== null || this.keys.left || this.keys.right || this.keys.down || !!this.pad; }

  pointer(e, reach) {
    if (e.type === 'down') {
      this.used = true; this.kind = e.kind === 'mouse' ? 'mouse' : 'touch'; if (e.kind === 'mouse' && e.button === 2) { this.fire = true; return; }
      if (this.id === null || (this.taps > 0 && this.presses)) { this.moved = false; this.t0 = this.t; this.x0 = e.x ?? 0.5; this.y0 = e.py; this.id = e.id; this.ox = e.px; this.fy = e.py; this.fx = e.px; this.ft = this.t; this.flicked = false; this.drag = 0; this.hist.fill(0); return; }
      if (this.id2 === null) { this.id2 = e.id; this.t2 = this.t; this.y2 = e.py; this.done2 = false; } return;
    }
    if (e.type === 'up') { if (e.id === this.id) { if (this.presses && this.t - this.t0 < 1.3) { this.side = Math.sign(this.x0 - 0.5); if (this.t - this.t0 < PUSH || !this.taps) this.push = PUSH; this.taps++; } this.id = null; this.drag = 0; this.hold = 0; } if (e.id === this.id2) { this.id2 = null; if (!this.done2) this.stab = 0.34; } return; }
    if (e.type !== 'move') return;
    if (e.id === this.id2) { if (!this.done2 && this.y2 - e.py > 26) { this.done2 = true; this.fire = true; } return; } if (e.id !== this.id) return;
    if (this.moved || Math.abs(e.px - this.ox) > SLIP) { this.moved = true; this.dragT = this.t; this.push = 0; } else if (Math.abs(e.py - this.y0) > SLIP) this.moved = true; let d = (e.px - this.ox) / reach; if (Math.abs(d) > 1.12) { this.ox += (d - Math.sign(d) * 1.12) * reach; d = Math.sign(d) * 1.12; }                             // the centre follows a long drag, so turning back answers at once
    this.drag = Math.sign(d) * Math.pow(Math.min(Math.abs(d), 1), 1.25);
    if (this.t - this.ft > 0.30) { this.ft = this.t; this.fy = e.py; this.fx = e.px; this.flicked = false; } if (!this.flicked && this.fy - e.py > 46 && this.fy - e.py > Math.abs(e.px - this.fx) * 1.3) { this.flicked = true; this.fire = true; }
  }
  key(name, down) {
    if (down) { this.used = true; this.kind = 'keys'; } if (name in this.keys) this.keys[name] = down; else if (down && (name === 'action' || name === 'shift' || name === 'up')) this.fire = true;
  }
  /** The stick of a gamepad: -1 to 1. Held at the edge it throws the car into a slide, like a thumb. */
  axis(x) { if (x) { this.used = true; this.kind = 'keys'; } this.pad = x; }
  /** Hands off everything (pause, end of the run). */
  release() { this.pad = 0; this.id = this.id2 = null; this.drag = 0; this.keys.left = this.keys.right = this.keys.down = false; this.kb = 0; this.push = 0; this.fire = false; }

  step(h) {
    const press = this.id !== null && this.taps > 0 && this.presses && this.t - this.t0 > 0.1 ? Math.sign(this.x0 - 0.5) : this.push > 0 ? this.side : 0; this.push = Math.max(0, this.push - h);
    const o = this.out, K = this.keys, kd = clamp((K.right ? 1 : 0) - (K.left ? 1 : 0) + press, -1, 1); this.t += h; this.stab = Math.max(0, this.stab - h);
    // keys ramp up quickly: a tap steers a little, holding on slides
    if (kd) { const same = Math.sign(this.kb) === kd || !this.kb; this.kbT = same ? this.kbT + h : 0; this.kb = clamp(this.kb + kd * h * (same ? 6.5 : 15), -1, 1); } else { this.kbT = 0; this.kb = Math.abs(this.kb) < h * 10 ? 0 : this.kb - Math.sign(this.kb) * h * 10; }
    o.steer = clamp(this.drag + this.kb + (this.pad || 0), -1, 1); o.quick = 0; this.padT = Math.abs(this.pad || 0) > 0.93 ? (this.padT || 0) + h : 0; o.key = this.id === null || press ? kd : 0; o.brake = this.stab > 0 ? 1 : 0;
    if (K.down) { if (kd) { o.quick = 1; o.brake = 0.35; } else o.brake = 1; }
    this.hist[this.n++ % 32] = this.drag;                          // a quarter of a second of thumb: 31 steps back
    if (this.id !== null) { const was = this.hist[this.n % 32]; if (Math.abs(this.drag) > 0.78 && Math.abs(this.drag - was) > 0.55) o.quick = 1; this.hold = Math.abs(this.drag) > 0.93 ? this.hold + h : 0; if (this.hold > 0.34) o.quick = 1; } if (this.kbT > 0.36 || this.padT > 0.3) o.quick = 1;
    if (this.id2 !== null && !this.done2 && this.t - this.t2 > TAP) { this.done2 = true; this.fire = true; }
    o.fire = this.fire; this.fire = false; return o;
  }
}
