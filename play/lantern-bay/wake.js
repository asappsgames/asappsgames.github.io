// The first lights of a finish, in every bay that has no lanterns or glass balloons of its own: they rise from the lamps and from the open water before the tower, soon enough to be seen before the card comes.
// They go up only where they hide neither a thing nor a beam, and after six seconds they have gone out.
import { FLARE, MOTE, SOFT } from './fx.js';
import { TAU, clamp, ease, lin, random } from './tools.js';

const MANY = 18, LIFE = 6, HUE = { lagoon: ['#ffb7d0', '#ffe2a4'], sky: ['#ffb03c', '#ff7fa0'], deep: ['#a4ffee', '#d4c4ff'], grotto: ['#9cf6ff', '#c9b8ff'], garden: ['#ffdc8c', '#ffc0cf'], festival: ['#ffc46a', '#ff8f7a'] };

export function makeWake(place, painter) {
  const { fx, bay } = place, hues = HUE[place.id]?.map((h) => lin(h)), rnd = random(12), list = [], fine = () => painter.tier.motes > 1.2;          // phones do without the second glow
  const course = (p, a) => [p.x + 0.45 * Math.sin(a * 0.9 + p.ph), p.y + p.up * (a < 1 ? a * a / 2 : a - 0.5), p.z + 0.4 * Math.cos(a * 0.7 + p.ph)];
  return {
    begin() {
      list.length = 0; if (bay.little) bay.little.count = 0; if (!hues) return; const tall = bay.lay.kind === 'tall';
      for (let i = 0; i < MANY; i++) for (let k = 0; k < 40; k++) {
        const l = i % 3 === 0 ? bay.lamps[(i / 3) % bay.lamps.length] : null, a = rnd() * TAU, r = 1.6 + rnd() * 2, p = { x: l ? l.x + r * Math.cos(a) : (tall ? 0 : 3) + (rnd() - 0.5) * (tall ? 20 : 56), y: (l ? l.y - 1.5 : (place.sea || 0) + 0.5), z: l ? l.z + r * Math.sin(a) : -24 + (rnd() - 0.5) * 22, up: 1.7 + rnd() * 0.9, born: 1.1 + i * 0.07, ph: rnd() * 9, c: hues[i % 2], s: (l ? 0.9 : 1.5) + 0.4 * rnd() };
        let out = false; for (let q = 0.2; q < 5 && !out && bay.hides; q += 0.6) out = bay.hides(...course(p, q), 0.5 * p.s); if (!out) { list.push(p); break; }
      }
    },
    /** t: seconds since the last lamp, below 0 when nothing is to be seen. */
    move(t) {
      if (t < 0) { if (bay.little) bay.little.count = 0; return; }
      const silk = bay.little; if (silk) silk.count = t > 1 && t < 9 ? list.length : 0;                       // in the sky harbour small silk balloons rise instead of lights
      list.forEach((p, i) => { const a = t - p.born; if (silk) { const [x, y, z] = course(p, Math.max(0, a)), k = ease(a / 0.8) * (1 - ease((a - 4.2) / 1.6)); silk.put(i, x, y, z, 0.85 * p.s * k, ease(a / 0.9), 0.9 * k, i % 4, null); if (k > 0.02 && fine()) fx.sprite(x, y, z, 1.5 * p.s, p.c, 0.20 * k, SOFT); return; } if (a < 0 || a > LIFE) return; const k = ease(a / 0.4) * (1 - ease(clamp((a - 3.6) / 2.2))) * (0.88 + 0.12 * Math.sin(a * 7 + p.ph)), [x, y, z] = course(p, a); fx.sprite(x, y, z, 0.42 * p.s, p.c, 3.0 * k, MOTE); fx.sprite(x, y, z, 1.6 * p.s, p.c, 0.40 * k, SOFT); if (fine()) fx.sprite(x, y, z, 1.1 * p.s, p.c, 0.5 * k, FLARE, 0.04); fx.spot(x, z, 3.4, 0.24 * k * Math.exp(-Math.max(y - 1, 0) * 0.3)); }); if (silk?.done && list.length) silk.done();
    },
  };
}
