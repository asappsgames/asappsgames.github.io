/**
 * A1 · Card Shower — the app's first celebration (lib/ui/celebrations/defs/
 * fx_gilded.dart `_CardShowerA`, "the app's reference port" of the approved
 * mockup cel_a.js DEFS.a1). Each pile tosses its top cards one by one; they
 * fall with real weight, bounce softly and settle into a loose pile while gold
 * leaf drifts down; one warm sweep of light ends it.
 *
 * Ported line for line from the Dart; the seeded generator is the mockup's, so
 * every layout matches the app's.
 */

import { E, lerp, seg } from './math.js';
import { CARD_H, CARD_W, RANKS, SUITS, card } from './stage.js';
import { Sweep, drawFlakes, drawSimCard, leaf, simCard, simCards, tumble } from './gilded.js';

export function cardShower() {
  const cards = [];
  const flakes = [];
  let sweep = null;
  return {
    seed: 11,
    /** When the Victory panel arrives (ms). */
    P: 3350,
    /** The best single still (ms). */
    poster: 2950,
    /** The whole run: the panel's entrance plays over its last part. */
    get T() { return this.P + 1900; },
    /** The sounds a designer would make (labels only; the app plays none). */
    cues: [],

    /** @param {import('./stage.js').Stage} ph @param {() => number} R */
    setup(ph, R) {
      for (let i = 0; i < 4; i++) ph.staticAt(card('7', SUITS[i]), i, 2);
      for (let r = 0; r < 6; r++) {
        for (let f = 0; f < 4; f++) {
          const i = r * 4 + f, L = 220 + i * 92;
          const cd = ph.mkCard(card(RANKS[12 - r], SUITS[f]), { shadow: true });
          const sim = simCard({
            t0: L,
            x: ph.FX[f],
            y: ph.FY - 3,
            vx: -70 + R() * 190 + f * 50,
            vy: -(270 + R() * 190),
            vr: (R() - 0.5) * 380,
            w: CARD_W,
            h: CARD_H,
          });
          cards.push({ cd, sim, tu: tumble(R), f, r, i, z: 40 + i, L });
          for (let j = 0; j < 4; j++) {
            flakes.push(leaf(R, {
              t0: L + R() * 80,
              x: ph.FX[f] + (R() - 0.5) * 34,
              y: ph.FY - 26 + R() * 30,
              vx: (R() - 0.5) * 110 + 25,
              vy: -(50 + R() * 150),
            }));
          }
        }
      }
      for (let j = 0; j < 30; j++) {
        flakes.push(leaf(R, {
          t0: 2400 + R() * 500,
          x: 20 + R() * 350,
          y: 190 + R() * 260,
          vx: (R() - 0.5) * 30,
          vy: -(10 + R() * 40),
          g: 150,
          k: 2.2,
          life: 1500 + R() * 500,
        }));
      }
      simCards(cards.map((c) => c.sim), {
        g: 1750, rest: 0.32, fric: 0.7, restV: 150, floor: ph.FLOOR, walls: [ph.xMin + 4, ph.xMax - 4], pile: 11, until: this.T, maxHits: 3,
      });
      sweep = new Sweep(ph);
      const lands = cards.filter((c) => c.sim.land).map((c) => c.sim.land.t);
      this.cues = [
        { t: 80, label: 'lift' },
        { t: 220, to: 220 + 23 * 92, label: 'toss ×24' },
        ...(lands.length ? [{ t: Math.min(...lands), to: Math.max(...lands), label: 'clack ×24' }] : []),
        { t: 2850, label: 'shimmer' },
      ];
    },

    /** @param {import('./stage.js').Stage} ph @param {number} t */
    frame(ph, t) {
      const X = sweep.frame(t, 2850, 850);
      for (const c of cards) {
        if (t < c.L) {
          const u = E.outC(seg(t, c.L - 140, 140));
          ph.setC(c.cd, ph.FX[c.f], ph.FY - 3 * u, { z: 20 + (6 - c.r), s: ph.PK * (1 + 0.05 * u), rx: -7 * u, sh: u * 0.3 });
          continue;
        }
        // from the pile's own size to the flight size
        const grow = lerp(ph.PK, 1, E.outC(seg(t, c.L, 250)));
        drawSimCard(ph, c.cd, c.sim, c.tu, t, X, { z: c.z, s: grow * (1 + 0.05 * (1 - seg(t, c.L, 260))) });
      }
      drawFlakes(ph, ph.gO, flakes, t, X);
    },
  };
}
