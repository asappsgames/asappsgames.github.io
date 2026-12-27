// What lives in the jungle ravine (life.js, critters.js): monkeys on two terraces, red and green parrots, butterflies near the rifle, leaves that come down where a bullet strikes. And what one finds only through the glass:
// the tin traveller in his hammock, a golden monkey among the brown ones, a chameleon that changes its colour when it is looked at, a head of stone that is not asleep. Maps: dev/canyon-sniper/life/spots.mjs, see NOTES.md.
import { BEASTS } from './beasts.js';
import { damp, sstep } from './core.js';
import { chameleon, hammock, idol, leaf, traveller } from './finds.js';
import { tin } from './tin.js';

const NEAR = { x: 137, z: -108, c: 1.2, n: 30, y: 360.73, s: 0.0681, d: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPCwcDAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB4aFhIOCgcDAAAAAAAAAAAAAAAAAAAAAAAAAAAwLCglIR0ZFRIOCgYAAAAAAAAAAAAAAAAAAAAAAD87NzMwLCgkIBwZFRENCQAAAAAAAAAAAAAAAAAATkpGQj46NzMvKyckIBwYFBENAAAAAAAAAAAAAABcWVVRTUlFQj46NjIvKycjHxsYFBAMAAQDAAAAaWtnY2BcWFRQTUlFQT05NjIuKiYjHxsWDAgGAAAAb3BybmtnY19bWFRQTEhEQT05NTEuKSQAAAwKAAB0dXZ4eXVybmpmYl9bV1NPS0hEQDw3MSwAABENAHh5e3x+f4B9eXVxbWpmYl5aVlNPSkU/OgAAABUSAH5/gYKEhYaIhIB8eHRxbWllYV1YU01IQgAAABoWgoSFh4iJi4yOj4uHg397eHRwa2ZgW1ZQAAAAAB8biIqLjY6PkZKUlZaSjoqHg355dG5pY15ZAAAAJyMgjo+RkpSVl5iZm5ydmZWRjIeBfHdxbGYAAAAALCgkkpOVl5ianJ2foKKjpJ+alY+KhH95c24AAAAAMC0pn5qZm5yeoKGjpKaopZ+blZCKhH55c21oAAAANTEuq6ein6CipKWnqKqoopyXk4+JhH54c21nAAAAOjYyt7OuqaWmqKmrraymoJqTj4uHg354cm1nYQAAPjs3wr+6trGtrK2vsKmjnZeRi4eDf3p2cmxmYVtPQz88zczHwr65tLGzraehm5SOiIN/e3ZybmpmYFpTSERA2NjTzsrFwbyyq6SemJKMhn97d3JuamZiXllUTEhF4uLf29bSzcG1rKSclo+Jg313c25qZmJeWlVRUE1J7e3s5+Pe0sW5r6aelY2HgHp0b2pmYl5aVlNTU1FN9/f39O7i1sm9sqmhmJCHf3hya2ZiXlpWVlVVVVVRAAAA//Pm2s7Btaykm5OKgnlxaWNeWlhYWFhYWFdVAAAAAPfr3tLGua+mnpWNhXx0a2NbW1taWlpaWlpZAAAAAO7v49bKvrKpoZiQh393bmZlYV1dXV1cXFxcAAAAAAAAAAAAAAAAAAAAAAAAAgAAAAAAAKgCAAAAAACgqgoAAAAAoKqqCgAAAICqqqoKAAAAqqqqqgoAAKiqqqqqFgmoqqqqqqpVgKqqqqqqBgWqqqqqqqpQqKqqqqqqAoWqqqqqqipQqqqqqqqqAKWqqqqqqgpUqqqqqqoqQKWqqqqqqgJUqqqqqqqqQKmqqqqqqgqkqqqqqqqqQqqqqqqqqqqqqqpqVaqqqqqqWlWVqqqqqmpVVaWqqqqqVVVVqaqqqlZVVVWqqgqoVVVVpaqqAGpVVVWpqgqgWlVVpaqq' };   // 155, 369.4, -90: 198 m away, 60 degrees, 534 cells in view, 124 hidden, 17.4 m high
const TERRACE = { x: 202, z: -413, c: 1.2, n: 30, y: 298.26, s: 0.018, d: 'AAAAAADQzcrHxMG+u7i1samjnJWOh4B5dG1ocIKRAAAAAAC7uLWyr6yppqOhmpWPiYN9d3FramhqeYqXAAAAAKmno6GdmpqanJiSjIaAenRva2ppaGlxgpCdAAAAAJWSk5SUlZaWkIqEfnhybWxramhnaGt6iZajAAAAAI6Pj5CQko2IgXt1cG5tbGtqaGdoa22Dj5yrAAAAAIqLi4yLhX95c3BvbWxramloZ2hqbXqJlaS0AAAAhYaHiIN8dnJxcG9tbGtqaGdmaGpsb4KPnq69AAAAgYKAenRycXBvbm1sa2loZ2ZnamxveoiYp7fHAAAAfnd1dHJxcG9tbGtqaWhmZmdqbG5wgZKhscHQAAB2dXRzcnFwb21sa2poZ2ZlZ2lrbXByiZurusraAAB1dHJxcG9ubWxqaWhnZmVmaGttcHKAi6G0xNTjAAB0cnFwb21sa2ppaGZlZWZoa21vcnSFkJ23zt3tN2JycXBvbWxramhnZmVkZmhqbG9xdHqKlaG1zuf3MFxwb25tbGtqaGdmZWNlZ2psb3F0doOPmqayy+X+KVVvbWxramloZ2ZkY2VnamxucXN1eIiTn6u2yeL8Ik5tbGtqaGdmZWRjZWdpbG5wcnV3gY2YpLC7x9/5HEdsa2poZ2ZlY2JkZmlrbXBydXd6hpKdqbXAzN32FUBqaWhnZmVjYmNmaGttcHJ0d3l7i5eirrrF0dzzDjllZ2ZlZGNiY2Zoa21vcXR2eXuFkJyns7/K1uHxBzNeZmVjYmFjZWhqbG9xdHZ5e32KlaGsuMTP2ubyACtXZWNiYWNlZ2psb3Fzdnh6fIOPmqaxvcnU3+v3ACVQY2JhYmVnamxucHN1d3p8f4iUn6u2ws7Z5PD8AABJYWBiZWdpa25wcnV3enx+gY2YpLC7x9Pe6QAAAAAAAAAAAABrbXBydXd5fH6AhpKdqbUAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAKiqqqqqqgqAqqqqqqqqAKqqqqqqqgqgqqqqqqqqAKqqqqqqqgqgqqqqqqqqgKqqqqqqqgqoqqqqqqqqgKqqqqqqqgqqqqqqqqqqoKqqqqqqqgqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqoqqqqqqqqqqoKqqqqqqqgAAoKqqqgIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' };   // 220, 300.2, -395: 477 m away, 29 degrees, 659 cells in view, 0 hidden, 4.6 m high
const GLADE = { x: 292, z: -183, c: 1.2, n: 30, y: 291.52, s: 0.0495, d: 'Cg8NAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACQ4SAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAwRFRoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABwsQFBkdIgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABgoPExgcJjAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAkOEhYgLjg9QgAAAAAAAAAAAAAAAAAAAAAAAAAAAwgMERkoNkFFSk8AAAAAAAAAAAAAAAAAAAAAAAAAAgcLEyIwPUlOUldcYAAAAAAAAAAAAAAAAAAAAAAAAQYNGyo4RVFWW19kaW1yAAAAAAAAAAAAAAAAAAAAAAcVJDJATVleY2hscXZ6fwAAAAAAAAAAAAAAAAAAAQ8dLDpIVWJma3B1eX6DiIyRAAAAAAAAAAAAAAAACRcmNEJPXWpvc3h9goaLkJSZngAAAAAAAAAAAAAAER8uPEpXZXJ3fICFio+TmJ2hpquwAAAAAAAAAAAAGSg2RFJfbHp/hImNkpecoKWqr7O4urGiAAAAAAAAIzA+TFlndIGIjJGWm5+kqa2yt7u9t7ChkYJyAAAALzhHVGFvfImQlZmeo6essba6v8G6tK2fkIBxYVJCO0BPXGl3hJGYnaKmq7C0ub7DxL63saqej39wYFFBR0lWZHF+jJmgpaqvs7i9wsbHwbq0rqedjX5uX09AU1FebHmGk6GprrK3vMDFysvEvrexqqScjH1tXk4/AABmc4GOm6mxtrq/xMnNzsjBu7Sup6Gai3tsXU09AAAAe4mWo7G5vsPHzNHRy8S+t7GrpJ6XinprW0w8AAAAAJCeq7jCxsvQ1dXOyMG7tK6noZqUiHlpWks7AAAAAACms8DKz9PY2NHLxb64sauknpeRh3hoWUo7AAAAAAAAu8jS19zb1c7Iwbu0rqehmpSNhnZnWEo8AAAAAAAAANDb39/Y0svFvrixq6Sel5GKhHZnWUo8AAAAAAAAAADj4tvVzsjCu7axrKeinZiTiXxvX04+AAAAAAAAAAAA5eDb1tHMx8K9uLOuqaSajoF1aFtLAAAAAAAAAAAAAADn4t3Z1M7KxcC7tqufk4Z6bWFUAAAAAAAAAAAAAAAA7+rl4NvW0czHvbCkmIt/c2ZZAAAAAAAAAAAAAAAA//bx7Ofi3djOwrWpnZCEeGtfFQAAAAAAAFABAAAAAAAAVQEAAAAAAFBVAQAAAAAAVVUAAAAAAFBVlQAAAAAAVVUlAAAAAFBVVSoAAAAAVVWVKgAAAFBVVakKAAAAVVVVqgoAAFBVVaWqAgAAVVVVqaoCAFBVVVWqqgoAVVVVlaqqFlBVVVWlqlpVVVVVValVVVVVVVVVVVVVVVVVVVVVVQVVVVVVVVVVQFVVVVVVVQVQVVVVVVVVAFRVVVVVVQUAVVVVVVVVAEBVVVVVVQUAUFVVVVVVAABUVVVVVQUAAFRVVVVVAAAAVVVVVQUAAFBVVVVV' };   // 310, 300.0, -165: 383 m away, 62 degrees, 66 cells in view, 505 hidden, 12.6 m high

export const SHAPES = { monkey: BEASTS.monkey, goldmonkey: BEASTS.goldmonkey, parrot: BEASTS.parrot, greenparrot: BEASTS.greenparrot, bluefly: BEASTS.bluefly, sunfly: BEASTS.sunfly, tin: traveller(hammock), chameleon, idol, leaf: leaf() };

export const ravineLife = (lights) => ({
  shapes: SHAPES, lights, seed: 47, still: true, lift: 0.03, kinds: { monkey: 14, goldmonkey: 1, parrot: 9, greenparrot: 9, bluefly: 6, sunfly: 6, tin: 1, chameleon: 1, idol: 1, leaf: 24 },
  herds: [
    { kind: 'monkey', way: 'monkey', map: NEAR, n: 6, size: 2.6, males: 1, young: 2 },
    { id: 'ravine-goldmonkey', kind: 'goldmonkey', way: 'monkey', map: NEAR, n: 1, size: 2.7 },
    { kind: 'monkey', way: 'monkey', map: TERRACE, n: 6, size: 3.6, males: 2, young: 1 },
  ],
  birds: [
    { kind: 'parrot', n: 8, on: TERRACE, home: [120, 325, -380], ring: 85, up: 26, flat: 0.7, pace: 15, beat: 3.6, glide: 0.3, size: 4.2 },
    { kind: 'greenparrot', n: 7, on: NEAR, home: [105, 372, -150], ring: 40, up: 16, flat: 0.8, pace: 12, beat: 4.4, glide: 0.2, size: 3.0 },
    { kind: 'bluefly', n: 5, home: [44, 419, -28], ring: 6, up: 1.6, pace: 1.7, beat: 4.6, glide: 0, size: 2.4 },
    { kind: 'sunfly', n: 5, home: [52, 418, -24], ring: 5, up: 1.4, pace: 1.5, beat: 5.0, glide: 0, size: 2.0 },
  ],
  finds: [
    { id: 'ravine-traveller', waves: true, kind: 'tin', at: [225, 300.4, -388], turn: -1.9, size: 2.3, r: 2.2, mid: 0.7, spot: [1.3, 0.6], step(o, w, life) {
      tin(o, w, life, { ll: -1.45, lr: -1.35, lk: 0.10, lq: 0.35, al: -0.35, ae: -1.7, ar: 0.25, ax: -0.4 });
      o.roll = 0.10 * Math.sin(o.t * 1.1) + o.duck * 0.12 * Math.sin(o.t * 9);
    } },
    // green among the green. Look at it, and it shows what it can do; and now and then the tongue
    { id: 'ravine-chameleon', kind: 'chameleon', at: [150, 369, -92], turn: -0.9, size: 3.4, r: 1.7, mid: 0.6, spot: [1.0, 0.3], step(o, w) {
      const { a, n } = o, show = o.seen > 0.8;
      o.hue = (o.hue ?? 0.47) + (show ? w * 0.22 : 0);
      if (!show) o.hue = damp(o.hue, 0.47 + Math.round(o.hue - 0.47), 1.2, w);
      o.seed = 11 + ((o.hue % 1) + 1) % 1;
      a[n.el] = 0.9 * Math.sin(o.t * 0.7) + 0.4 * Math.sin(o.t * 1.9); a[n.er] = 0.9 * Math.sin(o.t * 0.9 + 2) + 0.4 * Math.sin(o.t * 1.5 + 1);
      const t = o.t % 13;
      a[n.tongue] = Math.max(0.001, sstep(11.5, 11.62, t) * sstep(12.1, 11.85, t));
      a[n.head] = 0.06 * Math.sin(o.t * 0.6); a[n.tail] = 0.05 * Math.sin(o.t * 0.8); o.nod = 0.03 * Math.sin(o.t * 2.6) * (Math.sin(o.t * 0.4) > 0 ? 1 : 0);
    } },
    // its eyes are shut as long as one looks. Whoever waits long enough gets a wink
    { id: 'ravine-idol', kind: 'idol', at: [206, 299.6, -394], turn: -0.48, size: 3.4, r: 1.7, mid: 1.4, spot: [0.6, 0.7], step(o, w) {
      const { a, n } = o, near = o.seen > 0.35, wink = o.seen > 3.4 && o.seen < 4.3;
      const L = near && !(o.seen > 3.4) ? 1 : 0, R_ = near && !wink && !(o.seen > 4.3) ? 1 : 0;
      a[n.lidl] = damp(a[n.lidl], wink ? 0.02 : L || o.seen > 4.6 ? 1 : 0.02, 10, w); a[n.lidr] = damp(a[n.lidr], wink ? 1 : R_ || o.seen > 4.6 ? 1 : 0.02, 10, w);
      a[n.glow] = 0.9 + 0.1 * Math.sin(o.t * 2.2);
    } },
  ],
  struck(p, slope, life) { life.shed('leaf', p, 16, { wide: 3, up: 7, out: 5, size: 3.4, lasts: 6 }); life.place.startle(p.x, p.y, p.z); if (slope > 0.7) life.slide(p, { stone: 0, rgb: [0.10, 0.12, 0.06], big: 1.8, long: 2, soft: 0.6 }); },
  leave(o, F, life) { if (o.i % 3 === 0 && F.size > 2.5) life.shed('leaf', o.p, 2, { wide: 1, up: 3, out: 2, size: 2.4, lasts: 5 }); },
  rain: { every: 95, lasts: 19, dim: 0.38 },
  light: {
    morning: { over: 230, uSunCol: [1.12, 1.10, 1.05], uZenith: [1.05, 1.02, 1.0], uHorizon: [1.0, 1.0, 1.0], uMidSky: [1.0, 1.0, 1.0], uHazeFar: [0.94, 0.97, 1.0] },
    dusk: { over: 260, uSunCol: [0.94, 0.80, 0.72], uZenith: [0.90, 0.90, 0.98], uHorizon: [1.02, 0.88, 0.88], uMidSky: [0.96, 0.92, 0.98], uHazeFar: [1, 0.94, 0.96] },
  },
});
