// What lives in the frozen gorge (life.js, critters.js): penguins on the snow hill who slide away on their bellies, ibex on the sunny shelf, a white fox, ravens. And what one finds only through the glass:
// the tin traveller and the snowman he has built (who has turned round whenever one looks again), a mammoth in the ice, and somebody white behind the hill. Maps: dev/canyon-sniper/life/spots.mjs, see NOTES.md.
import { BEASTS } from './beasts.js';
import { damp, sstep } from './core.js';
import { mammoth, snowman, traveller, winter, yeti } from './finds.js';
import { tin } from './tin.js';

const HILL = { x: -286, z: -166, c: 1.4, n: 30, y: 440.74, s: 0.0439, d: '9/Dp4tG7ppKJgHduZQAAAAAAAAAAAAAAAAAAAAAA+/ny693Is6qhmI+GfQAAAAAAAAAAAAAAAAAAAAAA/Pv69erUysG4r6adlAAAAAAAAAAAAAAAAAAAAAAA/fz7+vbr4tnQx760rAAAAAAAAAAAAAAAAAAAAAAA/v38+fTu5t7Wzsa+tq6iAAAAAAAAAAAAAAAAAAAA//338u3p4tnRycG5saqilYh7bmEAAAAAAAAAAAAA+/Xw6+bi3dXNxb21rKaglol8b2JVSDsuIQAAAAAA8+7p5N/b2NDIwLiwqaKclYl8b2JVSDsuIRMAAAAA7Ofi3djU0czEu7OspJ6YkYl8b2JVSDotHxIAAAAA5eDb1dHNysa/t6+noZqUjYd8b2FURjkrHhAAAAAA3djTzsrGw7+7sqqjnZaQioJ7bmBSRTcqHAAAAAAA1dDLxsK/u7i0rqafmZKKg3p0bF9RQzYoGgAAAAAAzcjDvrq3s7CtqaKblIuDe3NsZ11PQjQnFQAAAAAAxcC7trKvrKilopyUjIR8dGxlYFtOQDMkEAAAAAAAvbizrqqnpKGdmZSNhX11bWVeWVRMPzEfDAAAAAAAtbCrpqKfnJmVkIqFfnZuZV1XUkxHPS4aAAAAAAAAraijnpqXlJCLhoF7dm5mXlZPSkVAOykVAAAAAAAApaCblpKPi4aBfHdybWdfV09IQz45MSQRAAAAAAAAnZiTjoqHgn14cm1oY15YUEhBPDcvJx8MAAAAAAAAlZCLhoJ9eHNuaWReWVRPSEA6NS4lHRQHAAAAAAAAjIiEgXpzbmlkX1pVT0pFQDkzLCQbEwoCAAAAAAAAlZKQjIB4cWpkXVZQSUI8NjEqIhkRCAAAAAAAAAAAoZ6bl4p9dm9oYVtUTUdAOTQwJx4VDAMAAAAAAAAArKmmoZSHenNtZl9ZUktGQTw4MyohFw4EAAAAAAAAt7Sxq56RhHhxamRdV1JNSERAPDUsIxoKAAAAAAAAwr+8taibjoF2b2lkX1pVUExIREA4LyQPAAAAAAAAzMvIv7KlmIt+dXBrZmFcV1RQTEhEOykVAAAAAAAA1NPTybuuoJKFe3dzbmlkX1tXVFBMRC8aBQAAAAAA2dfU0MO1p5qMgX16dXFsZ2NfXFdRSzQfCgAAAAAA2NbTz8q8r6GTh4N/fHhzb2tmYFpUTwAADwAAAAAAqlqlAgAAAKCqVSoAAAAAqqqqAgAAAKCqqioAAAAAqqqqKgAAAKCqqqqqCgAAqqqqqqqqAqCqqqqqqqoAqqqqqqqqCqCqqqqqqqoAqqqqqqqqAqCqqqqqqioAqqqqqqqqAqCqqqqqqioAqqqqqqqqAqCqqqqqqgoAqqqqqqqqAKCqqqqqqgoAqqqqqqqqAKCqqqqqqgoAqqqqqqqqAKCqqqqqqgIAqqqqqqoqAKCqqqqqqgoAqqqqqqqqAKCqqqqqqgoAqqqqqqqqAKCqqqqqqioAqqqqqqqqAqCqqqqqqiAA' };   // -265, 445.5, -145: 302 m away, -61 degrees, 666 cells in view, 8 hidden, 11.2 m high
const DELL = { x: -313, z: -226, c: 1.4, n: 30, y: 440.81, s: 0.0459, d: 'Li0qJyQgHRseISQnKy4vLywpJSIbFQ8IAgAAAAAANDEuKickIR4cHyIlKSwvMi0mIBkTDQYAAAAAAAAAODUyLywpJSIfHSAjJiktMCkgGBEKBAAAAAAAAAAAPDk2My8sKSYjIB4hJCcqLSUcEwoCAAAAAAAAAAAAQD06NjMwLSonJCAfIiUoKSAYDwAAAAAAAAAAAAAAREE+Ozg1MS4rKCQhICMmJRwTAAAAAAAAAAAAAAAASEVCPzs4NTIvLCglIiEkIAAAAAAAAAAAAAAAAAAATElGQj88OTYzMCwpJiMiAAAAAAAAAAAAAAAAAAAAUE1KR0RAPTo3NDAtKiclIwAAAAAAAAAAAAAAAAAAVVFOS0dEQT47ODUxLi4vLSoAAAAAAAAAAAAAAAAAWVZST0xJRUI/PDg2Nzg5ODUyLywpAAAAAAAAAAAAXVpWU1BNSUZDQD9AQUJCQj88OTYzMTEvAAAAAAAAYV5bV1RRTkpHSElKS0tMTElGQ0BAQEE9LwAAAAAAZmJfXFhWVVVUVFNTVFVWVlRRTk5PUFBMPS8AAAAAamZlZGRjYmJhYWBgX19gYF5cXV5fX2BaTD4vIQAAdnNycnFwcG9ubm1tbGxra2tsbG1ub29pWkw+MAAAioN/fn59fHx7e3p6eXh2dXZ5fH19fn93aVtMOQAAn5iRi4uKiYmIiIeGhIKAfn+DhoqNjo6Gd2VRPSoVs6ylnpiXl5aVk5GPjYuJiIiLj5OWmp2RfWlVQi4ax8C5squkoqCenJuZl5WTkZGUmJyfoZ+TgW1aRjIe29LKwbiyrquppqSioZ+dm5qeoaSioZ+Ug3JeSjYi597VzcTAvLi1s7Cuq6mmpKOmpqSioJ+VhHNiTjon8urh2NLOysbCv726uLWysK2npaOioJ6VhHNiUT8r+PXs5ODc2NTQzMnHxMG/vLmppaOhn56WhXRjUkEv+fn48u7q5uLe29bT0M7LycW1paOhn56WhXRjUkEw+vr5+fr49PHs6OXg3dvY1dHBsaKhn52XhnVkU0Iw+vn4+Pn6+/z79vLv6+fk4tzNva2gnp2XhnVkU0Ev+vn3+Pf4+fr7/P39+fXx7ujYyLionpyYh3ZlUkAt+fj2+Pf39/n6+/z9/v//+/Tk1MS0pJyYh3ZkUT8s+ff1+Pf29vf4+fr7/P3+//vt39DAsKCZiHViUD4rVVWqqqqqAlBVlaqqqgoAVVWlqqoKAFBVVaWqKgAAVVVVqSoAAFBVVVWqAAAAVVVVVQAAAFBVVVUBAAAAVVVVVQAAAFBVVVUVAAAAVVVVVVUBAFBVVVVVVQoAVVVVVVWlAlBVVVVVVaoAVVVVVVWlqlBVVVVVVaoKVVVVVVWlqlBVVVVVlaqqVVVVVZWqqlpVVVVVqqqqVVVVqaqqqlpVVVWqqqqqVlVVpaqqqqpVVVWqqqqqqlZVqaqqqqqqWpWqqqqqqqpqqaqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' };   // -292, 445.4, -205: 357 m away, -55 degrees, 355 cells in view, 408 hidden, 11.7 m high
const SHELF = { x: 354, z: -266, c: 1.4, n: 30, y: 367.92, s: 0.0136, d: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAKsAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIeqzgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGKGqcvpAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABihaPC4QAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+Xnybutn3AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAYN1V0k7LQ7wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGTlZeZq52vkAAAAAAAAAAAAAAAAAAAAAAAAAAAAADCxMbIyszOwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB8/X36fv9/+AAAAAAAAAAAAAAAAAAAAAAAAAAAAABIxUnGSsdLxAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQkRGSEpMTkAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAXN1d3l7bX9gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAKKkppiqnJ6QAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAHTxcfJy83PsAAAAAAAAAAAAAAAAAAAAAAAAAAAAADy9Pbo+uzu4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAByVDYYGhweAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB49W3mXttUAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABg2VXOSsM4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAABIwT22LqcgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAsqSGaEo8EAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAUjQWB+nb8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAdPFp4lsYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAXNVNyncwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQLk1zo9MAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAKKEp6AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAAAAAAACoAAAAAAACgKgAAAAAAAKgKAAAAAACAqgoAAAAAAKiqAgAAAAAAqqoAAAAAAKCqCgAAAAAAqKoCAAAAAICqKgAAAAAAqKoCAAAAAACqqgAAAAAAoKoKAAAAAACoqgIAAAAAgKoqAAAAAACoqgIAAAAAgKoqAAAAAACgqgIAAAAAAKoqAAAAAACgqgIAAAAAAKoqAAAAAACAqgIAAAAAAKgqAAAAAACAqgIAAAAAAKgCAAAAAAAAAgAAAAAAAAAAAAAAAAAAAAAA' };   // 375, 368.0, -245: 456 m away, 57 degrees, 168 cells in view, 0 hidden, 3.5 m high

export const SHAPES = { ibex: BEASTS.ibex, penguin: BEASTS.penguin, icefox: BEASTS.icefox, raven: BEASTS.raven, tin: traveller(winter), snowman, mammoth, yeti };

export const gorgeLife = (lights, snow, sky = { t: 0, k: 0 }) => ({
  shapes: SHAPES, lights, seed: 23, kinds: { ibex: 6, penguin: 14, icefox: 2, raven: 10, tin: 1, snowman: 1, mammoth: 1, yeti: 1 },
  herds: [
    { kind: 'penguin', way: 'penguin', map: HILL, n: 13, size: 1.9, males: 13 },
    { kind: 'ibex', map: SHELF, n: 5, size: 1.9, males: 2, young: 1 },
    { kind: 'icefox', way: 'fox', map: DELL, n: 1, size: 3.0 },
  ],
  birds: [{ kind: 'raven', n: 9, home: [300, 345, -372], seats: [[227.6, 272.7, -416.4, -0.5], [230.6, 272.6, -412.2, -0.7], [234, 272.6, -409, -0.4], [238.4, 272.2, -411, -0.6], [292.4, 322.5, -356, -0.7], [377.4, 367.4, -227.6, -1.0]], ring: 46, up: 34, flat: 0.5, pace: 11, beat: 3.0, glide: 0.65, size: 3.4 }],
  finds: [
    { id: 'gorge-traveller', waves: true, kind: 'tin', at: [294.4, 324.85, -358.6], turn: 1.5, size: 2.1, r: 1.6, mid: 0.6, spot: [0.3, 0.25], step(o, w, life) {
      // pats the snow into shape, steps back, looks at it
      const t = o.t % 9, pat = t < 6 ? Math.sin(o.t * 7) * sstep(0, 0.4, t) * sstep(6, 5.6, t) : 0;
      tin(o, w, life, { ll: 0, lr: 0, lk: 0, lq: 0, al: -1.35 + 0.25 * pat, ae: -0.35, ar: -1.35 - 0.25 * pat, ax: -0.35, prop: 0 });
    } },
    // it never moves while somebody looks. Whenever one comes back it has turned
    { id: 'gorge-snowman', kind: 'snowman', at: [296.5, 325.2, -356.5], turn: -2.2, size: 2.0, r: 1.8, mid: 0.9, spot: [0.5, 0.5], step(o, w, life) {
      if (o.unseen > 2.5 && o.looks > (o.done || 0)) { o.done = o.looks; const EP = life.G.gun.EP, to = Math.atan2(EP.x - o.p.x, EP.z - o.p.z); o.turn = to + [0.9, 0, 0, -0.5][o.done % 4]; o.a[o.n.look] = [-0.7, 0, 0.35, 0.6][o.done % 4]; o.a[o.n.l] = [0, 0.5, 0.9, 0][o.done % 4]; o.a[o.n.r] = [0, -0.5, 0.3, -0.2][o.done % 4]; }
    } },
    { id: 'gorge-mammoth', kind: 'mammoth', at: [-58, 445, -796.4], size: 3.3, r: 2.9, mid: 1.5, seed: 0.3, step(o, w) { o.lid = damp(o.lid || 0, o.seen > 2.2 ? 1 : 0, 9, w); o.a[o.n.eye] = 0.001 + o.lid * (o.t % 3.1 < 0.12 ? 0.1 : 1); } },
    // for the last picture of c4: some of the penguins have come down to look at what fell from the sky (life.guests, set by the mission: [x, y, z, size, turn])
    { kind: 'penguin', far: true, at: [0, -900, 0], size: 4.5, r: 30, step(o, w, life) { const l = life.guests; o.k = l ? 1 : 0; if (l) { o.p.set(l[0][0], l[0][1], l[0][2]); o.turn = l[0][4]; } }, more(o, cr, life) {
      life.guests?.slice(1).forEach(([x, y, z, size, turn], i) => { const a = o.b ||= cr.kinds.penguin.zero.slice(), n = o.n, t = o.t + i * 1.7, hop = Math.max(0, Math.sin(t * 1.1 + i)) ** 12; a[n.look] = 0.5 * Math.sin(t * 0.6 + i * 2); a[n.head] = -0.25 + 0.15 * Math.sin(t * 0.9); a[n.l] = 0.2 + 0.9 * hop; a[n.r] = -a[n.l]; cr.add('penguin', x, y + hop * 0.35 * size, z, size, turn, 0, 0.06 * Math.sin(t * 1.3), 0.2 + i * 0.17, a); });
    } },
    // peeps over the crest; as soon as he is found he ducks, and waits a good while
    { id: 'gorge-yeti', kind: 'yeti', at: [-322, 448.2, -200], size: 2.6, r: 1.6, mid: 2.1, k: 1, step(o, w, life) {
      const hide = o.seen > 0.55 || life.heard < 6 && life.shots;
      if (hide) o.shy = 9;
      o.shy = Math.max(0, (o.shy ?? 0) - w);
      o.rise = damp(o.rise ?? 0, o.shy > 0 ? 0 : 1, o.shy > 0 ? 9 : 0.9, w);
      o.y0 ??= o.p.y;
      const { a, n } = o, EP = life.G.gun.EP;
      o.p.y = o.y0 - (1 - o.rise) * 1.6 * o.size;
      o.turn = Math.atan2(EP.x - o.p.x, EP.z - o.p.z);
      a[n.look] = (1 - o.rise) * 0.4 + 0.5 * Math.sin(o.t * 0.4);
      a[n.head] = 0.1 + 0.05 * Math.sin(o.t);
      a[n.al] = a[n.ar] = -1.15; a[n.ae] = a[n.ax] = -0.8;
    } },
  ],
  // every minute or so a shower of snow comes over: more flakes, longer plumes on the crests, and it blows over again
  step(life, w) {
    sky.t += w;
    const t = sky.t % 74, k = sstep(40, 46, t) * sstep(70, 62, t);
    if (k === sky.k) return;
    if (Math.abs(snow.gust.value - (1 + 0.75 * sky.k)) < 0.02) snow.gust.value = 1 + 0.75 * k;      // unless a mission makes its own wind
    snow.shower = sky.k = k;
  },
  // snow comes down where a bullet strikes a slope, and now and then by itself
  struck(p, slope, life) { if (slope > 0.4) life.slide(p, { stone: 0, big: 3.6, long: 3.8, wide: 2.2, soft: 0.95, fast: 1.3 }); },
  falls: [[150, 480, -600], [-380, 446, -330], [330, 420, -400]], fall: { stone: 0, big: 5, long: 4.5, wide: 3, soft: 0.9, fast: 1.4 },
  light: { dawn: { over: 240, uSunCol: [1.10, 1.22, 1.30], uAmbSky: [1.08, 1.05, 1.02], uHorizon: [1.0, 1.06, 1.08], uHazeFar: [1.04, 1.05, 1.02], uGlow: [0.8, 0.9, 1.0] } },
});
