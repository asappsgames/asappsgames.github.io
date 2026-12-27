// The night tide of the sky harbour (chapter sky-night): it is night up here, and far below a thunderstorm goes by. Nobody sees a bolt, only clouds that light up from inside, islands that are lit
// from underneath for a moment, and before every flash the cold blue fire that sailors know, on the tips of masts and roofs.
// The storm grows from k21 on, draws breath twice, is at its worst in k38, and has passed when the last puzzle begins.
import { FLARE, MOTE, SOFT } from './fx.js';
import { TIPS } from './sky-plan.js';
import { TAU, clamp, damp, ease, random } from './tools.js';

const FORCE = [0.30, 0.38, 0.48, 0.58, 0.66, 0.50, 0.34, 0.42, 0.55, 0.68, 0.80, 0.60, 0.40, 0.52, 0.68, 0.82, 0.92, 1.0, 0.72, 0.16], FIRE = [0.30, 0.40, 1.0], PALE = [0.62, 0.70, 1.0];

export function makeStorm({ THREE, painter: { U }, fx, bay, hear }) {
  const V4 = THREE.Vector4, at = [new V4(), new V4(), new V4()]; U.uDark ||= { value: 0 }; U.uFlash = { value: at }; let rnd = random(1), force = 0, on = false, first = true, clock = 0, loud = false; const tips = [];
  // Light that calms nobody down is not wanted here: a flash rises in an eighth of a second and dies slowly, near ones come at least 1.6 seconds apart, and who wants less motion gets fewer and softer ones.
  const gentle = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, RISE = gentle ? 0.5 : 0.13, FALL = gentle ? 1.1 : 0.42;
  const flashes = [{ wait: 2, age: 99 }, { wait: 4.5, age: 99 }, { wait: 1.2, age: 99, far: true }].map((f) => ({ x: 0, z: 0, r: 14, power: 0, ...f }));
  const shape = (u) => (u < RISE ? ease(u / RISE) : Math.exp(-(u - RISE) / FALL) + 0.22 * ease((u - 0.42) / 0.16) * Math.exp(-Math.max(0, u - 0.58) / FALL));
  function strike(f) {
    const wide = bay.lay.kind === 'wide'; f.age = 0; if (f.far) { f.x = (rnd() - 0.5) * (wide ? 250 : 130); f.z = -205 - 30 * rnd(); f.r = 24 + 22 * rnd(); f.power = (0.55 + 0.75 * rnd()) * (0.5 + 0.5 * force); f.wait = 2.2 + 5 * rnd() / (0.4 + force); return; }
    f.x = (rnd() - 0.5) * (wide ? 52 : 34); f.z = 2 - 62 * rnd() ** 0.8; f.r = 8 + 9 * rnd(); f.power = (0.35 + 0.65 * rnd()) * (0.35 + 0.65 * force) * (gentle ? 0.5 : 1); f.wait = (3.2 + 7 * rnd()) / (0.45 + force) * (gentle ? 1.8 : 1);
    for (const g of flashes) if (g !== f && !g.far) g.wait = Math.max(g.wait, 1.6); if (f.power > 0.3) hear?.play('sky-rumble', { volume: 0.10 + 0.30 * f.power, rate: 0.84 + 0.3 * rnd(), pan: clamp(f.x / 40, -0.7, 0.7), delay: 0.5 + rnd() * 1.4 });
  }
  return {
    get on() { return on; }, get force() { return force; },
    /** A flash now, where you like it (for photographs). */
    strike(i, x, z, power, age = 0) { Object.assign(flashes[i], { x, z, power, age, r: i === 2 ? 40 : 14, wait: 9 }); },
    arrange(level) {
      on = level.mood === 'tide'; const n = parseInt(level.id?.slice(1)) - 21; force = on ? FORCE[n] ?? 0.6 : 0; rnd = random((level.seed || 1) * 31 + 7); if (first) { U.uDark.value = on ? 1 : 0; first = false; } tips.length = 0; if (!on) return;
      const put = (model, x, z, turn, size = 1, y = 0, e = null) => { for (const [a, b, c] of TIPS[model] || []) { const co = Math.cos(turn), si = Math.sin(turn); tips.push({ x: x + (a * co + c * si) * size, y: y + b * size, z: z + (c * co - a * si) * size, ph: rnd() * TAU, e }); } };
      for (const [m, x, z, turn, size] of bay.lay.plan.still) put(m, x, z, turn, size); for (const e of bay.extras) if (!e.floats) put(e.model, e.x, e.z, e.turn, e.size, e.y || 0, e);
    },
    /** calm: 0 while the storm goes on ... 1 when nothing flashes any more (the finish). */
    move(t, dt, calm) {
      U.uDark.value = damp(U.uDark.value, on ? 1 : 0, 1.4, dt); const now = force * (1 - calm); if (!on) { for (const v of at) v.z = 0; if (loud) { loud = false; hear?.loop?.('storm-below', 0, 2); } return; } clock += dt; loud = true; hear?.loop?.('storm-below', 0.10 + 0.34 * now, 1.5);
      let load = 0; flashes.forEach((f, i) => { f.age += dt; f.wait -= dt * (calm > 0.6 ? 0 : 1); if (f.wait < 0) strike(f); const k = f.age < 5 ? shape(f.age) * f.power * (1 - calm) : 0; at[i].set(f.x, f.z, k, 1 / f.r); if (!f.far) load = Math.max(load, clamp(1 - f.wait / 2.6) * (f.wait < 2.6 ? 1 : 0), 0.35 * Math.exp(-f.age * 2)); });
      // St. Elmo's fire: it grows on everything pointed while the air charges itself, and is gone with the flash
      const fire = (0.20 + 0.80 * load * load) * Math.min(1, now * 1.25); if (fire > 0.02) for (const p of tips) { if (p.e && bay.up < 1) continue; const f = fire * (0.62 + 0.38 * Math.sin(clock * 9 + p.ph) * Math.sin(clock * 5.3 + p.ph * 3)); fx.sprite(p.x, p.y + 0.20, p.z, 1.9, FIRE, 0.42 * f, SOFT); fx.sprite(p.x, p.y + 0.14, p.z, 1.0 + 0.9 * f, PALE, 0.95 * f, FLARE, 0.02);
        for (let k = 0; k < 4; k++) { const u = (clock * (1.5 + 0.2 * k) + p.ph + k * 0.25) % 1, a = p.ph * 7 + k * 2.4 + Math.floor(clock * (1.5 + 0.2 * k) + p.ph + k * 0.25) * 1.7; fx.sprite(p.x + Math.cos(a) * 0.30 * u, p.y + 0.10 + 0.75 * u, p.z + Math.sin(a) * 0.25 * u, 0.15, PALE, 1.1 * f * (1 - u), MOTE); } }
    },
    dispose() { U.uDark.value = 0; for (const v of at) v.set(0, 0, 0, 0); },
  };
}
