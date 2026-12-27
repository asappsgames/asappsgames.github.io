// The levers of the drowned valley, for both missions: a wheel with a lamp over every sluice. A hit turns it, the lake answers at once, and after a while it goes back to where it was. The wheels themselves: valley-village.js.
import * as THREE from 'three';
import { RAD } from './core.js';
import { WATERY } from './dam-machines.js';

export const STEPS = [408, 401, 394, 387, 380];      // height of the lake with 0 to 4 sluices open
/** hold: seconds a lever stays where it was shot */
export function createSluices(G, { hold = 12.5, later = (p) => G.later(p) * 0.45 } = {}) {
  const { fx, R, place } = G, { lake, built } = place, V = new THREE.Vector3();
  // home: where a sluice goes back to by itself (true: open)
  const gates = built.sluices.map((o, i) => ({ o, i, home: false, hold: 0, t: { kind: 'lever', on: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), aim: new THREE.Vector3(), r: 5.2, view: 34, rank: 1.2 + i * 0.05, rate: 0.95, worth: 60, sound: 'bell', slow: 1.0 } }));
  gates.forEach((g) => { g.t.g = g; });
  const L = {
    gates, targets: gates.map((g) => g.t), pulling: false,
    opened: () => gates.reduce((n, g) => n + (g.o.goal ? 1 : 0), 0),
    settle(secs = 4.4) { lake.to(STEPS[L.opened()], secs); },
    turn(g, yes, byHand) {
      if (!!g.o.goal === yes) return;
      g.o.set(yes); g.o.shine = byHand ? 4 : 1.5; L.settle();
      const p = g.o.mouth;
      lake.ring(p.x, p.z, yes ? 1.3 : 0.9);
      if (yes) lake.flow(p.x, p.z + 6, 1);
      for (let i = 0; i < 7; i++) fx.blow(p.x + (R() - 0.5) * 8, lake.level + 0.5, p.z + 4 + R() * 5, (R() - 0.5) * 6, 3 + R() * 7, 2 + R() * 5, 1.6, 4, 1.6, WATERY, { alpha: 0.6, fall: 7 });
      place.voice.say(yes ? 'valley-gush' : 'valley-lever', { volume: yes ? 0.55 : 0.5, delay: later(p), pan: G.pan(p) });
    },
    step(w) {
      for (const g of gates) {
        if (!g.o.goal === !g.home) { g.hold = 0; continue; }
        g.hold -= w;
        // the lamp blinks before it falls back
        if (g.hold < 3.2) g.o.shine = 0.35 + 1.6 * (Math.sin(g.hold * 12) > 0 ? 1 : 0);
        if (g.hold <= 0) L.turn(g, g.home, false);
      }
      if (lake.fall > -0.3 && !L.pulling) lake.flow(0, -850, 0);
    },
    /** all at once and without a word: yes = open now, home = where they go back to */
    all(yes, home) { gates.forEach((g) => { g.home = home; g.hold = 0; g.o.set(yes, true); }); L.settle(5); },      // the lake follows; lake.set() after it if it shall stand at once
    /** a bullet has hit the wheel */
    hit(g, p) {
      g.hold = hold; L.turn(g, !g.home, true); G.kick(0.8, 0);
      for (let i = 0; i < 26; i++) fx.spark(p.x, p.y, p.z, (R() - 0.5) * 30, R() * 22, 5 + R() * 20, 0.5 + R() * 0.7, 0.07);
    },
    aim(on) { for (const g of gates) { g.t.on = on && g.hold <= 0; g.t.pos.copy(g.o.at).addScaledVector(V.set(Math.sin(g.o.a * RAD), 0, Math.cos(g.o.a * RAD)), 1.4); } },
  };
  return L;
}
