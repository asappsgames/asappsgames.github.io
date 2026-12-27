// What lives in the red canyon (life.js, critters.js): bighorn sheep on the terraces, a pair of foxes, swallows around the viaduct, and what one finds only through the glass:
// the tin traveller who fishes over the edge, bones in the wall, a balloon behind the mesas. Maps: dev/canyon-sniper/life/spots.mjs, see NOTES.md.
import { BEASTS } from './beasts.js';
import { balloon, fossil, rod, traveller } from './finds.js';
import { sstep } from './core.js';
import { fisher } from './tin.js';

const TERRACE = { x: 64.5, z: -201.5, c: 1.5, n: 34, y: 315.84, s: 0.0116, d: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADRYdJS01AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEiEpMTlBSAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB0zPERMVFE8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABIpPlBYYGdUPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAdM0lgbHRsV0IAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAKT5UaoCDblpGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAHTNJYHaNhnJdSDQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFi1DWnGHn4x0YUw3AAAAAAAAAAAAAAAAAAAAAAAAAAAAFSk+VWyCma2TeWNOOgAAAAAAAAAAAAAAAAAAAAAAAAAAFSk8UGd+lKu0moBnUj0AAAAAAAAAAAAAAAAAAAAAAAAAFSk8T2N5j6a9vKKIblRAKwAAAAAAAAAAAAAAAAAAAAAAFSg7T2N3i6G4z8Sqj3VbQy8AAAAAAAAAAAAAAAAAAAAAFCg7T2N3ip6yyuDLsZd9Y0kyAAAAAAAAAAAAAAAAAAAAFCg7T2J2ip6yxdvs0rifhWtQNgAAAAAAAAAAAAAAAAAADCI2S2F1ip6yxdjt9NrApoxyWD4kAAAAAAAAAAAAAAAAAxguQlhtgZeswNbq//zix62TemBGKwAAAAAAAAAAAAAAABAlOk5keY2juMzf8v/33cOpj3VbQikAAAAAAAAAAAAAAAAcMUZbcIWZrL/R5Pf18di+pIpwVjwiAAAAAAAAAAAAAAATKT1TZnmMn7HE1+ru6ubSuJ+Fa1E3IAAAAAAAAAAAAAAAHzJFWGt+kaO2ydzn5N/bzLOZgGZMMgAAAAAAAAAAAAAAFSQ3Sl1wgpWou87g3NjU0cetk3phRy8AAAAAAAAAAAAAFh8uPU9idIearcDT1dHNycXBqI50W0ItAAAAAAAAAAAAGiApOUhXZ3qNn7LFzsvGwr+6tqOJb1U/KgAAAAAAAAAAACMpNUNSYXCAkqW4x8O/u7izr6yehGpQPCgAAAAAAAAAAAAuND9OXWx7ipmqvby4tLCsqKSgmX9lTjolFAAAAAAAAAAANz1JWWd2hpSksrayrammoZ2ZlZF6YEw3Kh0RDAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAKoKAAAAAAAAqKoAAAAAAACAqioAAAAAAACqqgIAAAAAAKCqKgAAAAAAAKqqAgAAAAAAqKqqAAAAAACgqqoKAAAAAICqqqoAAAAAAKqqqgoAAAAAqKqqqgIAAACgqqqqKgAAAKCqqqqqAgAAgKqqqqoqAAAAqKqqqqoKAACgqqqqqqoAAACqqqqqqgoAAKCqqqqqqgAAgKqqqqqqCgAAqKqqqqoqAACgqqqqqqoCAICqqqqqqioAAKqqqqqqqgIAoKqqqqqqKgAAqqqqqqqqCgCgqqqqqqqqCgA=' };   // 90, 317.6, -176: 239 m away, 27 degrees, 453 cells in view, 0 hidden, 3.0 m high
const TABLE = { x: 29.5, z: -247.5, c: 1.5, n: 34, y: 308.01, s: 0.0347, d: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADH29nXAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA2tnXAAAAAAAAAAAAAAAAAAAAAAAAAAAAn7LF1+Hi397c2tjXAAAAAAAAAAAAAAAAAAAAAAAAAAAAALjL3t/e4N3c2tgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAL7R3t3c49/b2tgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADX3Nvb2uLe2tgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADb3drZ2OXh3QAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADc2tja3+XV1QAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAODe29nX1dfT0wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA5ePg3tvZ1tTRy7MAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOjl4+Dd29jW0wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOnq5+Xi393a2NXSAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOjr7Onn5OLf3NrX1AAAAAAAAAAAAAAAAAAAAAAAAAAAAADq7e7r6ebk4d7c2dbTAAAAAAAAAAAAAAAAAAAAAAAAAADq7O/w7evo5uPg3drY1AAAAAAAAAAAAAAAAAAAAAAAAAAA7O/x8u/t6+jl4t/c2dbUAAAAAAAAAAAAAAAAAAAAAAAA6+7x8/Ty7+3q5+Th3tvY1QAAAAAAAAAAAAAAAAAAAAAAAO3w8/X29PHv7Onm4+Dd2tfUAAAAAAAAAAAAAAAAAAAAAAAA8vX3+Pb08e7r6OXi39zZ1gAAAAAAAAAAAAAAAAAAAAAAAAD3+fv49vLv7ern5OHe29gAAAAAAAAAAAAAAAAAAAAAAAAAAPz9+vf08e7r6eXi39zYAAAAAAAAAAAAAAAAAAAAAAAAAAAA//z59vPw7Onm49/cAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+vbz8O3p5uPf3LycAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA9PDt6ebj3wAAiQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA7erm4wAAAHZhAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADq5wAAAABjTgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAUDsAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD0oAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8qFQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAsFwIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAJAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACoAgAAAAAAAIAKAAAAAICqqioAAAAAAKiqKgAAAAAAoKqqAAAAAAAAqqoCAAAAAACoqgIAAAAAAKCqCgAAAAAAoKoqAAAAAACgqqoCAAAAAACqqgIAAAAAAKiqqgAAAAAAoKqqCgAAAAAAqqqqAgAAAACoqqoqAAAAAICqqqoKAAAAAKqqqqoAAAAAoKqqqioAAAAAqKqqqgIAAAAAqqqqKgAAAACAqqqqAgAAAACgqqoKAAAAAACgqqoKAAAAAACgqoIAAAAAAACgCigAAAAAAAAogAIAAAAAAAAAKAAAAAAAAACAAgAAAAAAAACqAAAAAAAAAKACAAAAAAAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=' };   // 55, 316.1, -222: 266 m away, 14 degrees, 290 cells in view, 0 hidden, 8.8 m high
const FAR = { x: -300.6, z: -565.6, c: 1.2, n: 26, y: 315.78, s: 0.01, d: 'r7CxsbGxsbGxsbGxsrO0tre6vsPHv7asn5KrrKysrKysrKysrq+wsrO0t7vAxMe/tq2ilKanqKioqKioqausra+wsbS5vcHGx7+2rqSXoqOjo6Okpaeoqaqsra6xtrq+w8fHv7aupZqen5+goaKkpaaoqaqrr7O3vMDEyci/tq6lnJycnZ6goaKjpaanqaywtLm9wcbKyL+2rqWdmZqbnZ6foaKjpKaprbK2ur/Dx8zIv7aupZ2XmJqbnJ6foKKjpqqvs7e8wMTJzci/t66lnZWXmJqbnJ2foKOorLC1ub3CxsrPyL+3rqWdlJWXmJmbnJ2hpamtsra6v8PHzNDIv7eupZ2Sk5WWmJmanqKmq6+zuLzAxcnN0ci/t66lnZCSk5WWl5ufo6issLW5vcLGys/RyL+3rqaTjpCRk5WYnKGlqa6ytru/w8jM0NHIv7etmIOLjI6PkJWboKarr7O4vMDFyc3S0cjAsp2IdIeIiYqLkJacoqits7m+wsbLz9PRyLeijXlkgoOEhoeMkpido6mvtLrAxszQ1dG8p5F7ZlB9foCBgoiNk5mfpKqwtrzBx83PvqiTfWdSPHl6e3x9g4mPlJqgpqyxt73DwbmqlH9pUz4odHV2eHl/hIqQlpyhp62zuLSso5aAa1U/KhRvcXJzdHqAhoyRl52jqK6mnpaOgmxXQSsWAGtsbW5wdnuBh42TmJ6hmZGIgHhuWEMtFwIAamdoamtxd32DiI6UlIuDe3NrY1pELxkDAABrY2RlZ21zeH6EioZ+dm5lXVVNRTAbBQAAAGtiX2BjaG50en95cWhgWFBIPzcvHAcAAAAAa2JbXF5kam9za2NbU0tCOjIqIhkIAAAAAABrY1pXWl9lZl5WTUU9NS0lHBQMBAAAAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqiqqqqqqoKqqqqqqoqoKqqqqqqAKqqqqqqAqCqqqqqCgA=' };   // -285, 317.6, -550: 634 m away, -28 degrees, 655 cells in view, 0 hidden, 2.1 m high
const BANK = { x: -85.6, z: -500.6, c: 1.2, n: 26, y: 2.69, s: 0.0926, d: 'AAD/+fLs5uDZ1AAAAAAAAAAAAACIf3dwamMAAPjy6+Xf2NLMAAAAAAAAAAAAAH94cWpkXQAA8uzl39nTzce/uLGqo5yUAIZ/eXJrZF5XAADu5uDa1M7Iwru0rKWel5CIgXlzbGVeWFH/9ezj29XPycO9tq+ooZmSi4R8dG1mX1hSS/306+LZ0MrEvrexqqOclY6Gf3dwaGBZUkxF+/Lp4djPxr+4sqymn5eQiYJ6cmtjXFRMRj/68ejf1s3Eu7Otp6Gak4yEfXVuZl5XT0hAOfjv597VzMO6saiinJWOh4B4cGlhWlJKQzw29+7l3NPKwbmwp56XkYqCe3NsZFxVTkdAOTP17eTb0snAt66lnJOMhX52bmdgWVJLRD02MPTr4tnQx762raSbkomAeXJrZF1WT0hBOjQuAAAAAAAAAAAAAAAAgHp2b2hhWlNMRT43MSsAAAAAAAAAAAAAAAB4c29rZV5XUElCOzQuKAAAAAAAAAAAAAAAdnFtaWVhW1RNRj84MSslAAAAAAAAAAAAAHRvamZiXlpWUUpDPDUvKSMAAAAAAAAAAABybWhjYFxYVFBMR0A5MiwmIAAAAAAAAAAAcGtmYV1ZVlJNSUVBPTYvKSMdAAAAAAAAAG9pZF9aV1NPS0dDPzs3MywmIBoAAAAAAAAAaGJdWFRQTElFQTw4NDEtKSMdGAAAAAAAAGZhW1ZRTUlGQj46NjIvKyklHxkUAAAAAABkX1pUT0pHQz88ODQwLSkmJCEbFRAAAAAAYl1YU01IREA8OTYyLysnJCIgHRcSDAAAAGBbVlFLRkE9OjYzMC0pJSEfHRsZEw4IAAAAWVRPSkQ/OzczMC0qJyMgHRoYFhQQCgQAVlRSTUhDPTg0MC0qJyUhHhoYFhQSEAwGAKCqCgAAqgqqqgAAoKqgqqqqoqoKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqgAAAKqqqgoAAKCqqqoAAICqqqoKAACqqqqqAACoqqqqCgCgqqqqqgCAqqqqqgoAqKqqqqoAoKqqqqoFgKqqqqpVAKqqqlpVBaiqqlZVVYCqalVVVYWqWlVVVVU=' };   // -70, 13.9, -485: 658 m away, -8 degrees, 491 cells in view, 58 hidden, 23.6 m high

export const SHAPES = { bighorn: BEASTS.bighorn, fox: BEASTS.fox, swallow: BEASTS.swallow, tin: traveller(rod(9)), balloon: balloon(), fossil };

export const canyonLife = (lights, wind = {}) => ({
  shapes: SHAPES, lights, seed: 11, kinds: { bighorn: 16, fox: 3, swallow: 22, tin: 1, balloon: 1, fossil: 1 },
  herds: [
    { kind: 'bighorn', map: TERRACE, n: 7, size: 1.7, males: 1, young: 2 },
    { kind: 'bighorn', map: FAR, n: 5, size: 2.3, males: 2, young: 0 },
    { kind: 'fox', way: 'fox', map: TABLE, n: 2, size: 2.4, males: 2 },
  ],
  birds: [{ kind: 'swallow', n: 14, home: [-30, 325, -430], ring: 62, up: 22, flat: 0.8, pace: 24, beat: 5.5, glide: 0.35, size: 6 }],
  finds: [
    { id: 'canyon-traveller', waves: true, kind: 'tin', at: [65.2, 308.5, -201.7], turn: -0.31, size: 2.2, r: 3, mid: 0.4, step: fisher },
    // it drifts from one side of the sky to the other, and rises whenever it burns
    { id: 'canyon-balloon', kind: 'balloon', far: true, at: [-560, 610, -1750], size: 2.3, r: 9, mid: 8, step(o, w, life) {
      const flame = o.seen > 0.6 && o.t % 7 > 2 ? sstep(0.6, 0.9, o.seen) * sstep(3.2, 2.6, o.seen % 5) : sstep(0, 0.2, o.t % 11) * sstep(1.9, 1.6, o.t % 11);
      o.up = (o.up ?? 0) + (flame * 2.2 - 0.45 - (o.up || 0) * 0.5) * w;
      o.p.y = Math.min(690, Math.max(560, o.p.y + o.up * w));
      o.p.x += (1.6 + life.wind * 0.8) * w;
      if (o.p.x > 700) o.p.x = -900;
      if (o.p.x < -900) o.p.x = 700;
      o.turn += 0.03 * w;
      o.roll = 0.02 * Math.sin(o.t * 0.5);
      o.a[o.n.flame] = flame * (0.8 + 0.25 * Math.sin(o.t * 31)) + 0.001;
      o.flame = flame;
    } },
    { id: 'canyon-bones', kind: 'fossil', at: [-294, 244.5, -526.2], turn: 0.16, nod: -0.03, size: 2.1, r: 6.5, mid: 0.6, seed: 0.4 },
  ],
  // a small whirlwind walks over the high terrace
  step(life, w) { life.whirl(wind, w, { from: [-420, -640], to: [-190, -560], high: 26, every: 38 }); },
  // a miss on a slope takes stones with it
  struck(p, slope, life) { if (slope > 0.55) life.slide(p, { big: 2.2, long: 2.8 }); },
  falls: [[80, 300, -230], [-240, 300, -500], [300, 280, -420]], fall: { big: 3.2, long: 3.4 },
  light: {
    // noon goes on towards the afternoon, gold towards the evening
    noon: { over: 230, uSunCol: [1.05, 0.85, 0.58], uAmbSky: [0.96, 0.94, 1.0], uHorizon: [1.22, 0.98, 0.76], uMidSky: [1.05, 0.98, 0.96], uHazeFar: [1.18, 0.97, 0.80], uHazeNear: [1.10, 0.97, 0.90], uGlow: [1.5, 1.2, 1.0] },
    gold: { over: 240, uSunCol: [0.94, 0.74, 0.60], uAmbSky: [0.94, 0.90, 1.02], uHorizon: [1.04, 0.82, 0.78], uHazeFar: [1.02, 0.84, 0.86], uGlow: [1.1, 0.9, 0.9], uZenith: [0.86, 0.86, 0.96] },
  },
});
