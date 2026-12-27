// What lives among the sky needles (life.js, critters.js): cranes in a wedge over the clouds, swifts around the rocks, ibex on two tops, rags of cloud that drift by. And what one finds only through the glass:
// the tin traveller who looks back through his own telescope, a nest whose mother comes and goes, a whale that swims in the clouds, somebody's lost kite. Maps: dev/canyon-sniper/life/spots.mjs with STEEP=1.5, see NOTES.md.
import { BEASTS } from './beasts.js';
import { TAU, clamp, damp, lerp, sstep } from './core.js';
import { crust, kite, nest, telescope, traveller, whale } from './finds.js';
import { SEA } from './needles-sea.js';
import { tin } from './tin.js';

const CROWN = { x: 218.6, z: -201.2, c: 1.1, n: 20, y: 433.8, s: 0.0535, d: 'AAAAAAcPFh4lAAAAAAAAAAAAAAAAAAAUGyMqMjg9AAAAAAAAAAAAAAAAACcvNj5ESU1SAAAAAAAAAAAAAAAUMENKUFRZXWIAAAAAAAAAAAAAAB05VQBgZWlucncAAAAAAAAAAAAAJgAAAAAAAAAAhwAAAAAAAAAAAAAAAAAAAAAAAACkAAAAAAAAAAAAAAAAAAAAAAAAAMEAAAAAAAAAAAAAAAAAAODo7+ri2gAAAAAAAAAAAAAAAAAAAAD6+vT0AAAAAAAAAAAAAAAAAAAAAAAA/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIBWAQAAgFYFAACAWhUAAKBaFQAAoFJVAAAgAEAAAAAAQAAAAABAAAAAoFYAAAAAagAAAAAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=' };   // 229.6, 447.3, -190.2: 298 m away, 50 degrees, 22 cells in view, 32 hidden, 13.6 m high
const FARTOP = { x: -432.4, z: -546.8, c: 1.1, n: 20, y: 451.65, s: 0.0325, d: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/58uvl3gAAAAAAAAAAAAAAAAAAAODZ08zFtwAAAAAAAAAAAAAAAAAAx8G6s62eAAAAAAAAAAAAAAAAAACrqKGalIRtAAAAAAAAAAAAAAAAAI2PiYJ7a1M8AAAAAAAAAAAAAAAAb3JwaWJSOgAAAAAAAAAAAAAAAABSVVdRSjghAAAAAAAAAAAAAAAAAAA3OjgxHwAAAAAAAAAAAAAAAAAAAAAcHxkAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACqCgAAAKgqAAAAqCoAAACoqgAAAKiqAgAAqKoAAACoqgAAAKAqAAAAgAoAAAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=' };   // -421.4, 454.8, -535.8: 682 m away, -38 degrees, 56 cells in view, 0 hidden, 8.3 m high

export const SHAPES = { crane: BEASTS.crane, swallow: BEASTS.swallow, ibex: BEASTS.ibex, raven: BEASTS.raven, tin: traveller(telescope), nest, whale: whale({ coat: '#4a4f86', under: '#f0c9c0' }), kite, pebble: crust };

const MIST = [0.92, 0.70, 0.72];
export const needlesLife = (lights, needles) => {
  const rags = Object.values(needles).filter(([x, z]) => z < -200), puff = (life, x, z, n, k) => { const { fx } = life.G, R = life.R; for (let i = 0; i < n * Math.min(1, life.G.core.tier.many); i++) { const a = R() * TAU, d = (5 + R() * 14) * k; fx.blow(x + Math.cos(a) * d, SEA + 2 + R() * 6, z + Math.sin(a) * d, Math.cos(a) * 7 * k, (5 + R() * 9) * k, Math.sin(a) * 7 * k, (4 + R() * 5) * k, 3.2 * k, 2.6 + R() * 2, MIST, { heat: -0.9, drag: 0.9, alpha: 0.55, fall: 1.2 }); } };
  let next = 0;
  return {
    shapes: SHAPES, lights, seed: 61, lift: 0.02, kinds: { crane: 14, swallow: 22, ibex: 7, raven: 1, tin: 1, nest: 1, whale: 1, kite: 1, pebble: 24 },
    herds: [{ kind: 'ibex', map: CROWN, n: 3, size: 1.5, males: 1, young: 1 }, { kind: 'ibex', map: FARTOP, n: 3, size: 2.4, males: 1 }],
    birds: [
      { kind: 'crane', n: 9, form: true, home: [20, 430, -760], ring: 330, up: 30, flat: 0.72, pace: 16, beat: 1.5, glide: 0.35, size: 4.0, dangle: 0.95, reach: 1.2 },
      { kind: 'swallow', n: 11, home: [-118, 392, -262], ring: 34, up: 14, pace: 22, beat: 6, glide: 0.3, size: 5 },
      // a second, smaller wedge between the wheels and the right massif, and those that nest under the roofs of the left one
      { kind: 'crane', n: 5, form: true, home: [150, 408, -640], ring: 210, up: 22, flat: 0.8, pace: 14, beat: 1.4, glide: 0.4, size: 4.2, dangle: 0.95, reach: 1.2 },
      { kind: 'swallow', n: 9, home: [-352, 430, -560], ring: 52, up: 26, pace: 22, beat: 6, glide: 0.3, size: 7 },
    ],
    finds: [
      { id: 'needles-traveller', waves: true, kind: 'tin', at: [254, 367, -181], turn: -0.95, size: 2.1, r: 1.7, mid: 0.8, spot: [0.4, 0.3], step(o, w, life) {
        // he bends to his glass; when somebody waves... he is found, comes up and waves back
        tin(o, w, life, { ll: 0, lr: 0, lk: 0, lq: 0, al: -1.1, ae: -1.1, ar: -1.1, ax: -1.1 });
        if (!o.greets) { o.a[o.n.look] = damp(o.a[o.n.look], 0.04 * Math.sin(o.t), 6, w); o.a[o.n.head] = 0.10 + 0.03 * Math.sin(o.t * 0.8); }
      } },
      { id: 'needles-nest', kind: 'nest', at: [-123.0, 396.3, -261.6], turn: 0.42, size: 2.6, r: 1.0, mid: 0.35, step(o, w, life) {
        // the mother is away for a while, comes, feeds, and flies off again
        const { a, n } = o, t = o.t % 26, here = t > 14 && t < 21, scared = life.shots && life.heard < 7, beg = here ? 1 : t > 11.5 && t <= 14 ? 0.7 : Math.sin(o.t * 0.7) > 0.8 ? 0.4 : 0;
        o.beg = damp(o.beg || 0, scared ? 0 : beg, scared ? 14 : 5, w);
        for (let i = 1; i < 4; i++) { const s = Math.sin(o.t * 9 + i * 2.1); a[n['n' + i]] = 0.15 - 0.42 * o.beg + 0.08 * s * o.beg + (scared ? 0.7 : 0); a[n['b' + i]] = Math.max(0.001, o.beg * (0.65 + 0.35 * s)); }
        const q = o.mum ||= { x: 0, y: 0, z: 0, k: 0, a: null };
        q.k = scared ? 0 : sstep(11.5, 14, t) * sstep(23.5, 21, t);
      }, more(o, cr, life) {
        const q = o.mum, K = cr.kinds.raven, n = K.names;
        if (!q || q.k < 0.01) return;
        const a = q.a ||= K.zero.slice(), f = 1 - q.k, land = q.k > 0.985, s = Math.sin(life.time * 15), side = o.t % 26 > 17 ? 1 : -1;
        a[n.open] = a[n.openr] = land ? 0.001 : 1; a[n.fold] = land ? 1 : 0.25; a[n.legs] = land ? 1 : 0.2; a[n.l] = 0.2 + 0.7 * s; a[n.r] = -a[n.l]; a[n.lt] = -0.2 + 0.5 * Math.sin(life.time * 15 - 1); a[n.rt] = -a[n.lt];
        a[n.neck] = land ? 0.5 + 0.5 * Math.max(0, Math.sin(life.time * 3.4)) : 0; a[n.look] = land ? 0.3 * Math.sin(life.time * 2) : 0;
        cr.add('raven', o.p.x + side * f * 40 - 0.9 * o.size * 0.62, o.p.y + 0.30 * o.size + f * f * 22, o.p.z - f * 30, 3.0, land ? 1.4 : side > 0 ? 1.9 : 1.1, land ? -0.35 : -0.1, 0, 0.4, a);
      } },
      // the clouds are deep enough to swim in
      { id: 'needles-whale', kind: 'whale', far: true, at: [-60, SEA, -880], size: 92, r: 0.62, mid: 0, step(o, w, life) {
        const t = (o.t + 20) % 62 - 40, a = o.a, n = o.n, k = clamp(t / 17, 0, 1);
        o.k = t > 0 && t < 17 ? 1 : 0;
        if (!o.k) { if (t < 0) { o.p.set(-40 + 110 * Math.sin(o.t), SEA, -900 + 60 * Math.cos(o.t * 2)); o.turn = 1.35 + 0.5 * Math.sin(o.t * 3); o.x0 = o.p.x; o.z0 = o.p.z; } o.out = o.in = false; return; }
        const go = (k - 0.5) * 150, s = Math.sin(o.turn), c = Math.cos(o.turn);
        o.p.set(o.x0 + s * go, SEA + lerp(-26, 9, Math.sin(k * Math.PI) ** 0.8), o.z0 + c * go);
        o.nod = lerp(-0.38, 0.55, k * k * (3 - 2 * k));
        a[n.back] = -0.25 + 0.55 * k; a[n.fluke] = 0.35 * Math.sin(o.t * 0.9) - 0.8 * sstep(0.72, 1, k); a[n.l] = -0.3 + 0.15 * Math.sin(o.t); a[n.r] = 0.3 - 0.15 * Math.sin(o.t);
        if (k > 0.10 && !o.out) { o.out = true; puff(life, o.p.x + s * 30, o.p.z + c * 30, 9, 1.6); }
        if (k > 0.30 && k < 0.40 && (o.puff = (o.puff || 0) - w) <= 0) { o.puff = 0.12; const { fx } = life.G, R = life.R; fx.blow(o.p.x + s * 30, o.p.y + 10, o.p.z + c * 30, (R() - 0.5) * 3, 17 + R() * 6, (R() - 0.5) * 3, 3, 5, 3, MIST, { drag: 1.0, alpha: 0.6 }); }
        if (k > 0.86 && !o.in) { o.in = true; puff(life, o.p.x + s * 24, o.p.z + c * 24, 12, 1.9); }
      } },
      { id: 'needles-kite', kind: 'kite', at: [62.3, 429.6, -798.4], turn: 0.1, size: 4.2, r: 2.1, mid: 0.6, step(o, w, life) {
        const { a, n } = o, g = clamp(life.wind / 3, -1.5, 1.5), s = Math.sin(o.t * 2.1), u = Math.sin(o.t * 5.3);
        a[n.all] = 0.22 + 0.07 * s; o.turn = 0.1 + 0.25 * Math.sin(o.t * 0.8); o.roll = 0.28 + 0.10 * Math.sin(o.t * 1.3) + g * 0.12;
        a[n.t1] = 0.75 * g + 0.35 * s + 0.25; a[n.t2] = 0.45 * Math.sin(o.t * 2.1 - 0.9) + 0.12 * u; a[n.t3] = 0.60 * Math.sin(o.t * 2.1 - 1.8) + 0.2 * u;
      } },
    ],
    step(life, w) {
      if ((next -= w) > 0 || life.film()) return;
      next = 2.4 / Math.min(1, life.G.core.tier.many + 0.3);
      const [x, z, r] = life.pick(rags), R = life.R, a = R() * TAU;
      life.G.fx.blow(x + Math.cos(a) * r * 1.4, SEA + 22 + R() * 90, z + Math.sin(a) * r * 1.4 + r, 4 + life.wind * 2 + R() * 3, 0.5, 0, 16 + R() * 20, 1.4, 13 + R() * 6, MIST, { heat: -1, alpha: 0.20, drag: 0.02 });
    },
    struck(p, slope, life) { if (p.y > SEA + 12) life.shed('pebble', p, 9, { wide: 1.2, up: 7, out: 6, size: 3.0, lasts: 9, heavy: true }); },
    /** what falls into the clouds leaves a small ring */
    meets(o, life) { if (o.p.y > SEA + 1) return false; life.G.fx.blow(o.p.x, SEA + 3, o.p.z, 0, 3, 0, 2.2, 3.4, 1.8, MIST, { heat: -0.9, drag: 1.2, alpha: 0.4 }); return true; },
    light: { dawn: { over: 240, uSunCol: [1.12, 1.22, 1.24], uAmbSky: [1.04, 1.10, 1.08], uHorizon: [1.04, 1.06, 1.0], uZenith: [1.0, 1.18, 1.16], uMidSky: [1.03, 1.10, 1.08] }, sunrise: { over: 260, uSunCol: [1.02, 1.08, 1.16], uAmbSky: [1.02, 1.06, 1.05], uZenith: [1.0, 1.10, 1.12] } },
  };
};
