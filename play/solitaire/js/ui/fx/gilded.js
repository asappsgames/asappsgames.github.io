/**
 * A · Gilded Ceremony helpers — the app's fx_helpers.dart (card physics, the
 * light sweep, gold leaf, tumbling cards with contact shadows), which ports
 * the approved mockups (engine.js, cel_a.js) 1:1. Names stay the mockups'.
 */

import { D2R, TAU, bal, c01, lerp } from './math.js';
import { spr } from './sprites.js';

// ── card physics (simCards / sampleSim) ─────────────────────────────────

/**
 * A card for simCards: start state plus the simulation's samples.
 * @param {{ x:number, y:number, vx:number, vy:number, r?:number, vr?:number, w?:number, h?:number, t0:number }} o
 */
export function simCard(o) {
  return {
    x: o.x, y: o.y, vx: o.vx, vy: o.vy, r: o.r ?? 0, vr: o.vr ?? 0, w: o.w ?? 50, h: o.h ?? 75, t0: o.t0,
    n: 0, X: null, Y: null, R: null, A: null, land: null, restT: null, restY: null, rest: false,
  };
}

/**
 * Gravity, floor bounces with restitution, side walls, air drag, a loose
 * pile (later cards land on earlier ones) and a 3D tumble that dies on every
 * bounce — computed once, then read back with sampleSim.
 */
export function simCards(list, o) {
  const dt = 1 / 240, hz = 120, end = o.until / 1000, maxHits = o.maxHits ?? 4, drag = o.drag ?? 0;
  const bins = new Float32Array(80);
  // the pile's height field spans the phone (0..390), or the walls when wider
  const walls = o.walls;
  const bx0 = Math.min(0, (walls ? walls[0] : 4) - 4), bx1 = Math.max(390, (walls ? walls[1] : 386) + 4);
  const binW = (bx1 - bx0) / 80;
  const bin = (x) => Math.floor((x - bx0) / binW);
  const pileAt = (x, hw) => {
    let m = 0;
    for (let b = Math.max(0, bin(x - hw)); b <= Math.min(79, bin(x + hw)); b++) m = Math.max(m, bins[b]);
    return m;
  };
  for (const c of list) {
    c.n = Math.max(2, Math.ceil((end - c.t0 / 1000) * hz) + 2);
    c.X = new Float32Array(c.n);
    c.Y = new Float32Array(c.n);
    c.R = new Float32Array(c.n);
    c.A = new Float32Array(c.n);
    c.st = { x: c.x, y: c.y, vx: c.vx, vy: c.vy, r: c.r, vr: c.vr, amp: 1, hits: 0, next: 0 };
    c.rest = false;
    c.land = null;
    c.restT = null;
    c.restY = null;
  }
  const steps = Math.ceil(end / dt);
  for (let i = 0; i <= steps; i++) {
    const t = i * dt;
    for (const c of list) {
      const ts = t - c.t0 / 1000;
      if (ts < 0) continue;
      const s = c.st;
      while (s.next < c.n && s.next / hz <= ts) {
        const k = s.next++;
        c.X[k] = s.x;
        c.Y[k] = s.y;
        c.R[k] = s.r;
        c.A[k] = s.amp;
      }
      if (!c.rest) {
        s.vy += o.g * dt;
        if (drag) {
          s.vx *= 1 - drag * dt;
          s.vy *= 1 - drag * dt;
        }
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.r += s.vr * dt;
        const hw = c.w / 2, hh = c.h / 2, rr = s.r * D2R;
        const eh = hh * Math.abs(Math.cos(rr)) + hw * Math.abs(Math.sin(rr));
        const ew = hw * Math.abs(Math.cos(rr)) + hh * Math.abs(Math.sin(rr));
        const fl = o.floor - pileAt(s.x, hw * 0.55);
        if (s.y + eh > fl && s.vy > 0) {
          s.y = fl - eh;
          if (!c.land) c.land = { t: t * 1000, x: s.x, y: fl };
          s.hits++;
          if (s.vy < o.restV || s.hits >= maxHits) {
            s.vy = 0;
            s.vx *= 0.5;
            c.rest = true;
            c.restT = t * 1000;
            c.restY = s.y;
            const b0 = Math.max(0, bin(s.x - hw * 0.8)), b1 = Math.min(79, bin(s.x + hw * 0.8));
            const top = o.floor - (s.y - eh);
            for (let b = b0; b <= b1; b++) bins[b] = Math.max(bins[b], Math.min(top, bins[b] + o.pile));
          } else {
            s.vy = -s.vy * o.rest;
            s.vx *= o.fric;
            s.vr *= 0.45;
            s.amp *= 0.3;
          }
        }
        if (walls) {
          if (s.x - ew < walls[0] && s.vx < 0) {
            s.x = walls[0] + ew;
            s.vx = -s.vx * 0.5;
            s.vr *= -0.6;
          }
          if (s.x + ew > walls[1] && s.vx > 0) {
            s.x = walls[1] - ew;
            s.vx = -s.vx * 0.5;
            s.vr *= -0.6;
          }
        }
      } else {
        s.x += s.vx * dt;
        s.vx *= 1 - 9 * dt;
        s.amp *= 1 - 12 * dt;
      }
    }
  }
  for (const c of list) {
    for (let k = Math.max(1, c.st.next); k < c.n; k++) {
      c.X[k] = c.X[k - 1];
      c.Y[k] = c.Y[k - 1];
      c.R[k] = c.R[k - 1];
      c.A[k] = c.A[k - 1];
    }
    delete c.st;
  }
}

/** A simulated card at t (ms): [x, y, rot°, tumble amplitude]. */
export function sampleSim(c, t) {
  const f = ((t - c.t0) / 1000) * 120;
  if (f <= 0) return [c.X[0], c.Y[0], c.R[0], 1];
  const i = Math.min(c.n - 2, Math.floor(f)), u = Math.min(1, f - i);
  return [lerp(c.X[i], c.X[i + 1], u), lerp(c.Y[i], c.Y[i + 1], u), lerp(c.R[i], c.R[i + 1], u), lerp(c.A[i], c.A[i + 1], u)];
}

// ── the light sweep ─────────────────────────────────────────────────────

export const SWEEP_ANG = 22;
const SWEEP_TAN = Math.tan(SWEEP_ANG * D2R), SWEEP_Y = 422;

/** The band's x at t (linear: light sweeps are the one linear motion). */
const sweepX = (t, t0, dur) => lerp(-260, 650, c01((t - t0) / dur));

/** Signed horizontal distance from the band's centre line. */
export const sweepD = (x, y, X) => x - (X + (SWEEP_Y - y) * SWEEP_TAN);

/**
 * The single warm light sweep: a soft warm band leaning 22°, moving left to
 * right, with a brighter core (screen).
 */
export class Sweep {
  /** @param {import('./stage.js').Stage} ph */
  constructor(ph) {
    this.el = ph.light(1);
  }

  /** Positions the band; returns its x, or null when it is off screen. */
  frame(t, t0, dur) {
    const u = (t - t0) / dur;
    if (u <= 0 || u >= 1) {
      this.el.paint = null;
      return null;
    }
    const X = sweepX(t, t0, dur), a = c01(u * 5) * c01((1 - u) * 5);
    this.el.paint = (g) => {
      g.translate(X, 420);
      g.rotate(SWEEP_ANG * D2R);
      g.globalAlpha = a;
      const soft = g.createLinearGradient(-170, 0, 170, 0);
      soft.addColorStop(0, 'rgba(255,226,160,0)');
      soft.addColorStop(0.35, 'rgba(255,226,160,0.18)');
      soft.addColorStop(0.5, 'rgba(255,240,200,0.322)');
      soft.addColorStop(0.65, 'rgba(255,226,160,0.18)');
      soft.addColorStop(1, 'rgba(255,226,160,0)');
      g.fillStyle = soft;
      g.fillRect(-170, -740, 340, 1480);
      g.globalCompositeOperation = 'screen';
      const core = g.createLinearGradient(-60, 0, 60, 0);
      core.addColorStop(0, 'rgba(255,236,190,0)');
      core.addColorStop(0.4, 'rgba(255,236,190,0.078)');
      core.addColorStop(0.5, 'rgba(255,246,222,0.141)');
      core.addColorStop(0.6, 'rgba(255,236,190,0.078)');
      core.addColorStop(1, 'rgba(255,236,190,0)');
      g.fillStyle = core;
      g.fillRect(-60, -740, 120, 1480);
    };
    return X;
  }
}

// ── gold leaf ───────────────────────────────────────────────────────────

/**
 * A gold-leaf flake: ballistic with heavy air drag, a side-to-side flutter,
 * tumbling. Its defaults are drawn from R after the overrides were evaluated
 * (the caller's object literal), exactly as the mockup and the app do.
 */
export function leaf(R, o) {
  const d = { k: 2.6, g: 280, s: 6 + R() * 6, r0: R() * TAU, wr: (R() - 0.5) * 5, f0: R() * TAU, wf: 5 + R() * 8, life: 1900 + R() * 700, v: (R() * 3) | 0, fl: 5 + R() * 8, ff: 1.6 + R() * 2.2 };
  return Object.assign(d, o);
}

/**
 * A tumbling flake: flip turns it edge-on and shows its shaded back; it
 * flashes when it faces the light.
 */
function flake(ph, g, x, y, s, rot, flip, a, v, boost = 0) {
  if (a <= 0.004) return;
  const c = Math.cos(flip), lit = c >= 0, sx = Math.max(0.12, Math.abs(c));
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(sx, 1);
  g.globalAlpha = a > 1 ? 1 : a;
  g.drawImage(ph.a.flake[v % 3][lit ? 0 : 1].img, -s / 2, -s / 2, s, s);
  g.restore();
  const sparkle = (lit ? c ** 14 : 0) + boost;
  if (sparkle > 0.05) {
    const op = g.globalCompositeOperation;
    g.globalCompositeOperation = 'lighter';
    spr(g, ph.a.glint, x, y, s * (1.2 + sparkle), s * (1.2 + sparkle), a * Math.min(1, sparkle) * 0.95, rot);
    g.globalCompositeOperation = op;
  }
}

/** Draws gold leaf; X is the sweep's x (flakes near it flash), or null. */
export function drawFlakes(ph, g, L, t, X) {
  for (const p of L) {
    const age = (t - p.t0) / 1000;
    if (age < 0 || age * 1000 > p.life) continue;
    const [x0, y] = bal(p, age);
    const x = x0 + p.fl * Math.sin(p.ff * TAU * age + p.f0) * c01(age * 2);
    const a = c01(age / 0.12) * c01((p.life / 1000 - age) / 0.45);
    const boost = X == null ? 0 : Math.max(0, 1 - Math.abs(sweepD(x, y, X)) / 46) * 1.3;
    flake(ph, g, x, y, p.s, p.r0 + p.wr * age, p.f0 + p.wf * age, a, p.v, boost);
  }
}

// ── tumbling cards ──────────────────────────────────────────────────────

/** A card's 3D tumble that dies with each bounce. */
export const tumble = (R, big = 1) => ({ ax: (16 + R() * 16) * big, ay: (20 + R() * 18) * big, wx: 7 + R() * 5, wy: 6 + R() * 5, px: R() * TAU, py: R() * TAU });

/**
 * A tumbling card from the physics: 3D tilt that dies with each bounce, its
 * own shadow, and a contact shadow on the velvet.
 */
export function drawSimCard(ph, cd, c, tu, t, X, o) {
  const [x, y, rz, amp] = sampleSim(c, t);
  const age = (t - c.t0) / 1000;
  const rx = amp * tu.ax * Math.sin(tu.wx * age + tu.px), ry = amp * tu.ay * Math.sin(tu.wy * age + tu.py);
  const restB = c.restY != null ? c.restY + c.h / 2 : ph.FLOOR;
  const lift = c01((restB - (y + c.h / 2)) / 280);
  ph.setC(cd, x, y, { z: o.z, rz, rx, ry, sh: Math.min(1, lift * 1.5), sn: X == null ? null : sweepD(x, y, X), s: o.s ?? 1, op: o.op ?? 1 });
  if (lift > 0.02 && lift < 0.9) {
    spr(ph.gU, ph.a.contact, x, restB + 1, c.w * 1.5 + 24 * (1 - lift), 15, 0.55 * (1 - lift) ** 2);
  }
}
