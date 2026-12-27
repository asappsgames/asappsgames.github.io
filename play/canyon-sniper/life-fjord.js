// What lives in the storm fjord (life.js, critters.js): seals on the skerries who slide into the water, goats on the meadow under the spruces, puffins at the edge, gulls in the wind. And what one finds only through the glass:
// the tin traveller in a rowing boat under a yellow umbrella, a pipe with an eye that comes up to look, the old one of the fjord, a whale. Maps: dev/canyon-sniper/life/spots.mjs, see NOTES.md.
import { BEASTS } from './beasts.js';
import { clamp, damp, lerp, sstep } from './core.js';
import { SEA } from './fjord-sea.js';
import { SPRAY } from './fjord-kit.js';
import { boat, periscope, serpent, traveller, umbrella, whale } from './finds.js';
import { tin } from './tin.js';

const ISLE = { x: -162.5, z: -610.5, c: 1.5, n: 30, y: 374.07, s: 0.0499, d: 'MTc8QUZOVVxjbHR8g4qRmJ+mrbS7wsjQ2N/n7/f/LDI3PUNKUltkbXV9hYyTm6KpsLe+wcPL1Nvj6/P7JSsyOEFKU1xlbnd+ho2VnaSrsri6vL/Fztff5+/2HSMqNEBLVF1mb3h/h4+WnqatsbO1t7q/yNHa4+vvFRwmLztIVV5ncHmBiJCYn6aqq62wsrW5wsvU3ebqDxghKzdDUFxocXqCiZGZnqOlpqiqrbG0vMXO19/lCxQdJjI/S1hkcXuDi5CWm6CgoaOlqayvtr/I0dfeCQ8YIi06R1NgbHmDiY6TmZucnJ6gpKeqsLnCytDWBgwUHSg1Qk5baHN+houRlZaXl5mcn6KmqrO8wsnPBAoQGSQwPUpWYW54gImOkJGSkpOXmp6hpK20u8HHAQcOFR8sOURPW2lyeoOKjI2Oj5CTlpmcoKats7nAAAULERomMj1JVGNrcnmAh4uMjY6Qk5aZnJ+lq7K4BQoPExYgKzdCUFphaG92fYSKi4yOkZSXmZygpKqwCg8UFBYaJTA8SVBXXmVsc3qBiIqMj5GUl5mcoKWpEBMUFBYaHyo3PkVMU1phaXB3foWKjI+RlJaZnKGlExMUFRUaHyQsMztBSE9WXWRrcnmEioyOkZOWmJyhFRQUFRYaHyIjJy41PENKUFdeZXKAiouMjpGTlpidGhcVFRYaHh8fICEoLzY9REtSX258iYqLjI6Qk5WZHhwZFxYZGhscHR4fIikwNz5MW2l4hoqLjI2OkJOVIyAeGxgVFhcYGRobHB0jKzpIV2VzgoqLjI2Oj5CSJiMgHRkWExQVFhcYGRocJzZEU2FvfomKi4yOj5CRKCUhHhsYFRIREhMUFRcdJDJBT11sen+ChIaIiYuNLCckIB0aFxQRDxAREhkfJi49S1pocXZ6fH1/gYOFOS0mIyAcGRYSDwwNFBohKC45SFZjZ2xxc3V3eXt9RzsuJiIfHBgVEg4OFRwjKTA3RFNZXmJna21vcXN5VEg8LyUiHhsYEQsOFRwjKjI5QUtPVFleYmVmaW91TkhBOjEkIR0VDQwPFRwjKjI5QERHSk9UWVxfZWtwSEI7NC0nIBkRDAwQFRwjKjE5QEVIS05RVFdbYWZsQzw1LigjHRUNDA0RFRwjKjE5P0ZIS05RVFhaXGJoPTYvKiQfGREMDA4SFhwjKjE4P0ZJTE9SVVlcXmBjqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpqqqqqqqqqqpaqqqqqqqmqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' };   // -140, 378.8, -588: 609 m away, -13 degrees, 896 cells in view, 4 hidden, 12.7 m high
const ROCK = { x: 162.6, z: -484.4, c: 1.2, n: 24, y: 370.71, s: 0.0238, d: 'AAoVJTZIWmx6gIiRmaGnoJiQiIBsVkAqAwwYJjdJW2x5f4aPl5+koJuTi4N5Y002BQ4cKTdKW215foWNlp6inZmUjoZ+cFpBBxIfLTpKXG54foSLlJyfmpaRjIiBeWdMChUjMD5LXW93fYOKkpucmJOOioWAfHRXDBkmNEFPXW92fIKJkZmalZCLh4J+eXRvDxwqN0RSX291e4GIj5eXko6JhIB7eX6EEiAtOkhVY250eoGHjZaUkIuGgX6EiY6TFSIvPElWY250eoCGjJSRjYiEiY+UmZ+kFiIvPUpXYm10eX+Fi5KPio+Ump+kqq+0FiMwPUpWYWxzeX+Fi5GVmqClqq+1ur/FFiMwPUpVYGpzeX+Fi5OfpqyyuL/FytDVFiQxPUlUX2lzeX6EipWjrba7wsjO1dvhFiQxPUhTXWhzeX6EipelsbvFy9HY3uToFiQxPEdSXGdyeH6Ei5mntcDK1Nrh5unsFiUwO0ZQW2ZxeH6EjZupt8TO2OLn6u3wECUvOkRPWmVweH6Ej52rucfS3Ofq7vH1FSgxOUNOWWRvd32EkZ+tu8nW4Oru8fX4GSo3PUJNWGNud32Gk6GvvcvZ5e3x9fj8HS07Q0hOV2Fsd32IlqOxv83b6fH1+Pv/IC8+Sk9UWWFrdnyKmKazwc/d6/X4+vr6IzFAT1VaYGVqdX6Mmqi2wcvU3d/a2trbJTRCUVthZmxxdn+IkZukrbbAycjDvbu7JzZDTVRZX2RqbG50fYaQmaKrtbOtp6Gcqqqqqqpaqqqqqqpqqqqqqqpqqqqqqqpqqqqqqqpqqqqqqqpqqqqqqqpaqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' };   // 177, 373.9, -470: 508 m away, 21 degrees, 567 cells in view, 9 hidden, 6.1 m high
const MEADOW = { x: 265.4, z: -259.6, c: 1.4, n: 28, y: 489.78, s: 0.0648, d: 'AAAAAAAAAAAAAAAAAAAAAACCipOcpa63v8jR2gAAAAAAAAAAAAAAAAAAAAB9hY2VnqewucHK090AAAAAAAAAAAAAAAAAAAB3f4iQmKCpsrvEzdbgAAAAAAAAAAAAAAAAAAAAeoKKk5ujq7W+x9DZ4wAAAAAAAAAAAAAAAAAAAH2FjZWepa22wMrT3OUAAAAAAAAAAAAkAAAAAHiAiJCYn6aut8HL1d7oAAAAAAAAABgjLgAAAAB6g4uSmaCnr7nCzNbf6QAAAAAADBciLjlEAAAAfYWNlJqhqLC6xM3X4ewAAAAAAA8dKzhDTlloeICHjpWco6mxu8XO2eTvAAAAAAARHyw6SFZjbnqBiI+WnaSrs7zH0dzn8gAAAAAIFCEuPEpYZXJ5gYiQl56lrLS/ydTf6fcAAAAADBcjMD5MWmVvd36FjZSbo6qzwMzX4ez8AAAAAA8aJjJATVhibXV8g4qRmKCnsLzI1ODt/AAAAAASHik1QEtVYGtzeoGIjpadpK25xdHe6vgAAAAAFSAqMz5JU15ocXh/hYyTmqGqtsLP2+j1AAAAChMdJzE7RlFbZm91fIOKkZifp7PAzNnl8gAABwsRGiQuOENOWWRsc3qBh46VnKOwvcrW4+8AAAsPExghKzZBS1Zha3F3foWLkpmgrLnH1ODtAAwQExcbHygzPklUX2lvdXuCiY+Wnai1w9Dd6gwQFBgcHyMlMTxHUl1nbXR6gIaNk5qksr/M2ecRFBcZGx0fISo2Qk5aZWxyeH6EipCXoK67ydjnDxETFhgaHB4kMDxHU2NrcXd9g4mPlZyrusrZ6AAOEBIVFhgaHSk1QQAAanB2fIKIjpSgrbvK2ekAAA0PERMVFhgiLjoAAGlvdXuBh46YpbK/zNrpAAAAAA0PERMVHCgAAABobnR6gIiSnKm3xNHe6wAAAAAAAA0PERUhAAAAZ21zeoGLlaGuu8jW4/AAAAAAAAAAAAAPAAAAAGdtc3uFj5mms8DN2+n3AAAAAAAAAAAACwAAAABmbHV/iJKeq7jF0+Lw/wAAAACoqqoAAAAAqqqqAAAAgKqqqgAAAICqqqoAAACAqqqqAAAIoKqqqgCACqCqqqoAqCqgqqqqAKiqqqqqqgCoqqqqqqoAqqqqqqqqAKqqqqqqqgCqqqqqqqoAqqqqqqqqAKqqqqqqqoCqqqqqqqqgqaqqqqqqYKmqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqoqqqgqqqqoKqqoKqqqgCqKqCqqqoAoCqgqqqqAAAIoKqqqgAACKCqqqo=' };   // 285, 497.4, -240: 375 m away, 50 degrees, 585 cells in view, 3 hidden, 16.5 m high

export const SHAPES = { seal: BEASTS.seal, snowgoat: BEASTS.snowgoat, puffin: BEASTS.puffin, gull: BEASTS.gull, tin: traveller((c) => { boat(c); umbrella()(c); }), periscope: periscope, serpent, whale: whale() };

export const fjordLife = (swell, WET = [0.10, 0.11, 0.12]) => {
  const lean = { x: 0, z: 0 }, wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
  const spray = (life, x, y, z, k = 1) => { const { fx } = life.G, R = life.R; for (let i = 0; i < 4 * k; i++) fx.blow(x + (R() - 0.5) * 2 * k, y, z + (R() - 0.5) * 2 * k, (R() - 0.5) * 4, 4 + R() * 5 * k, (R() - 0.5) * 4, 0.7 * k, 1.8 * k, 1.1, SPRAY, { drag: 1.0, alpha: 0.55, fall: 6 }); for (let i = 0; i < 12 * k; i++) fx.spark(x, y + 0.2, z, (R() - 0.5) * 8 * k, 4 + R() * 7 * k, (R() - 0.5) * 8 * k, 0.6 + R() * 0.6, 0.06, 2); };
  /** something that floats: takes the height and the lean of the water */
  const float = (o, w, deep, stiff = 0.7) => { o.p.y = SEA + swell.at(o.p.x, o.p.z) - deep * o.size; swell.lean(o.p.x, o.p.z, lean, 4); const s = Math.sin(o.turn), c = Math.cos(o.turn); o.nod = damp(o.nod, -Math.atan(lean.x * s + lean.z * c) * stiff, 4, w); o.roll = damp(o.roll, Math.atan(lean.x * c - lean.z * s) * stiff, 4, w); };
  const bark = (o, life) => spray(life, o.x + Math.sin(o.th) * 3, SEA + swell.at(o.x, o.z), o.z + Math.cos(o.th) * 3, 0.8);
  return {
    shapes: SHAPES, seed: 31, lift: 0.11, kinds: { seal: 14, snowgoat: 7, puffin: 8, gull: 14, tin: 1, periscope: 1, serpent: 1, whale: 1 },
    herds: [
      { kind: 'seal', way: 'seal', map: ISLE, n: 7, size: 2.6, males: 2, young: 1, dive: bark, shy: 80 },
      { kind: 'seal', way: 'seal', map: ROCK, n: 4, size: 2.4, males: 1, dive: bark, shy: 80 },
      { kind: 'snowgoat', map: MEADOW, n: 6, size: 1.8, males: 1, young: 2 },
    ],
    birds: [
      { kind: 'gull', n: 12, home: [-20, 402, -400], ring: 105, up: 22, flat: 0.8, pace: 14, beat: 2.6, glide: 0.75, size: 2.7 },
      { kind: 'puffin', n: 7, home: [215, 470, -235], seats: [[260.2, 483.4, -230.4, -0.85], [260.2, 486.2, -229.8, -0.6], [288.4, 496, -211.8, -0.94], [261.5, 485.3, -231.5, -1.2], [-249.4, 431.2, -184.2, 0.93], [-249.4, 431.5, -181.8, 1.2], [-247.6, 431.2, -176.4, 0.6]], ring: 40, up: 12, pace: 15, beat: 6.5, glide: 0, size: 3.4, stand: -0.75 },
    ],
    finds: [
      { id: 'fjord-traveller', waves: true, kind: 'tin', at: [196, SEA, -292], turn: 0.4, size: 2.2, r: 2.2, mid: 0.9, step(o, w, life) {
        o.turn += Math.sin(o.t * 0.11) * 0.03 * w;
        const nod = o.nod, roll = o.roll;
        tin(o, w, life, { ll: -1.32, lr: -1.32, lk: 0.55, lq: 0.55, al: -0.5, ae: -0.7, ar: -0.55, ax: -0.75, prop: 1.3 });
        o.nod = nod; o.roll = roll;
        float(o, w, 0.10, 0.8);
        const L = life.G.fx.lamp, s = Math.sin(o.turn), c = Math.cos(o.turn);
        if (life.inView(o.p, 6)) L(life.tmp.set(o.p.x + s * 1.63 * o.size, o.p.y + 0.99 * o.size, o.p.z + c * 1.63 * o.size), 1.9, 2.0, 1.1, 0.35, 1);
      } },
      // comes up for a look around. When it finds that somebody looks back, it stares, and is gone
      { id: 'fjord-periscope', kind: 'periscope', at: [96, SEA, -238], size: 2.1, r: 1.9, mid: 1.5, step(o, w, life) {
        const EP = life.G.gun.EP, to = Math.atan2(EP.x - o.p.x, EP.z - o.p.z), t = o.t % 24;
        if (o.seen > 1.5 || life.shots && life.heard < 2) o.away = 13;
        o.away = Math.max(0, (o.away || 0) - w);
        const up = t > 5 && !o.away ? 1 : 0, was = o.rise || 0;
        o.rise = damp(was, up, up ? 1.6 : 5, w);
        if (!up && was > 0.7 && o.rise <= 0.7) spray(life, o.p.x, SEA + swell.at(o.p.x, o.p.z), o.p.z, 0.7);
        const want = o.seen > 0.25 ? to : to + 2.4 * Math.sin(o.t * 0.5);
        o.look = o.look == null ? want : o.look + clamp(wrap(want - o.look), -4 * w, 4 * w);
        float(o, w, 1.9 * (1 - o.rise) + 0.1, 0.25);
        o.turn = 0;
        o.a[o.n.turn] = o.look;
        o.k = o.rise > 0.03 ? 1 : 0;
      } },
      // nobody believes it. It rises, looks about for a while, and goes down slowly once it has been seen
      { id: 'fjord-serpent', kind: 'serpent', at: [-112, SEA, -372], size: 2.7, r: 6.5, mid: 1.6, step(o, w, life) {
        const t = (o.t + 26) % 58, up = t > 34 && t < 56 && !(o.seen > 3.2) && !o.away ? 1 : 0;
        if (o.seen > 3.2 || life.shots && life.heard < 1) o.away = 20;
        o.away = Math.max(0, (o.away || 0) - w);
        o.rise = damp(o.rise || 0, up, up ? 0.8 : 1.1, w);
        o.k = o.rise > 0.03 ? 1 : 0;
        if (!o.k) { o.turn = 1.2 + life.R() * 1.2; return; }
        o.p.x += Math.sin(o.turn) * 1.3 * w; o.p.z += Math.cos(o.turn) * 1.3 * w;
        if (o.rise > 0.5 && o.p.distanceTo(life.tmp.set(-112, SEA, -372)) > 45) o.turn += 0.25 * w;
        const a = o.a, n = o.n, EP = life.G.gun.EP, to = clamp(wrap(Math.atan2(EP.x - o.p.x, EP.z - o.p.z) - o.turn), -1.5, 1.5);
        o.p.y = SEA + swell.at(o.p.x, o.p.z) * 0.8 - (1 - o.rise) * 4.6 * o.size;
        a[n.neck] = 0.10 + 0.08 * Math.sin(o.t * 0.8); a[n.look] = damp(a[n.look], o.seen > 1.2 ? to : 0.7 * Math.sin(o.t * 0.45), 2.5, w); a[n.head] = 0.05 + 0.12 * Math.sin(o.t * 0.7 + 1) + (o.seen > 1.6 ? 0.15 : 0); a[n.jaw] = 0.05 + 0.35 * sstep(0.8, 1, Math.sin(o.t * 0.9));
      } },
      // rolls over, blows, and shows its tail when it goes down
      { id: 'fjord-whale', kind: 'whale', at: [105, SEA, -400], size: 24, r: 0.62, mid: 0, step(o, w, life) {
        const t = (o.t + 14) % 44 - 30, a = o.a, n = o.n, k = clamp(t / 9, 0, 1);
        o.k = t > 0 && t < 9 ? 1 : 0;
        if (!o.k) { o.blown = false; if (t < 0) { o.p.set(108 + 24 * Math.sin(o.t), SEA, -400); o.turn = -1.9 + 0.5 * Math.sin(o.t * 3); o.x0 = o.p.x; o.z0 = o.p.z; } return; }
        const go = (k - 0.5) * 34;
        o.p.set(o.x0 + Math.sin(o.turn) * go, SEA + swell.at(o.p.x, o.p.z) + lerp(-6.4, -0.5, Math.sin(k * Math.PI) ** 0.8), o.z0 + Math.cos(o.turn) * go);
        o.nod = lerp(-0.30, 0.62, k * k);
        a[n.back] = -0.25 + 0.55 * k + 0.1 * Math.sin(o.t); a[n.fluke] = 0.4 * Math.sin(o.t * 1.1) - 0.9 * sstep(0.72, 1, k); a[n.l] = -0.3; a[n.r] = 0.3;
        if (k > 0.26 && k < 0.42) { const { fx } = life.G, R = life.R; if ((o.puff = (o.puff || 0) - w) <= 0) { o.puff = 0.09; const s = Math.sin(o.turn), c = Math.cos(o.turn); fx.blow(o.p.x + s * 8, o.p.y + 2.6, o.p.z + c * 8, (R() - 0.5) * 2, 13 + R() * 5, (R() - 0.5) * 2, 1.1, 3.4, 1.9, SPRAY, { drag: 1.5, alpha: 0.7 }); } }
        if (k > 0.94 && !o.blown) { o.blown = true; spray(life, o.p.x - Math.sin(o.turn) * 9, SEA + swell.at(o.p.x, o.p.z), o.p.z - Math.cos(o.turn) * 9, 2.2); }
      } },
    ],
    struck(p, slope, life) { if (p.y > SEA + 6 && slope > 0.6) life.slide(p, { rgb: WET, stone: 3, big: 2, long: 2.4, soft: 0.6 }); },
    falls: [[262, 428, -560], [-246, 428, -250], [250, 470, -330]], fall: { rgb: WET, stone: 3, big: 3, long: 3, soft: 0.6 },
  };
};
