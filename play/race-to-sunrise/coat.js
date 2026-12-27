// What a road leaves on the paint: drops of rain that run back, dust or mud from below, snow on whatever looks up or into the wind. It comes slowly, the wind and the rain take it off again, and at the start of a race every car is clean.
// Only two numbers for the shader (uFilm: water, dust, snow, how far the drops have run; uSoil: colour of the dust); how it lies on the car is in CAR_FS in shaders.js. The others wear the same as the player, without his splashes and slides.
import * as THREE from 'three';
import { clamp, damp, lin, V3 } from './util.js';

/** soil: colour; dust, snow: how much of it a road has (1: a car is covered after about a minute), a number or [[from, to, amount], ...] in parts of the way. A road may say road.coat. */
const COAT = {
  r1: { soil: '#625a52', dust: 0.12 }, r1b: { soil: '#86755a', dust: [[0, 0.6, 0.05], [0.6, 1, 0.4]] }, r2: { soil: '#d3a06a', dust: 1.2 }, r2b: { soil: '#d3a06a', dust: 1.2 }, r3: { soil: '#6d4f3a', dust: [[0, 0.5, 0.35]], snow: [[0.5, 1, 1]] }, r3b: { soil: '#6d4f3a', dust: [[0.45, 1, 0.4]], snow: [[0, 0.45, 1]] },
  r4: { soil: '#c3cbc9', dust: [[0.5, 1, 0.3]] }, r4b: { soil: '#c3cbc9', dust: [[0.5, 1, 0.3]] }, r5: { snow: 1 }, r5b: { snow: 1 }, r6: { soil: '#8a7d72', dust: 1.2 }, r6b: { soil: '#8a7d72', dust: 1.2 }, r7: { soil: '#b8a688', dust: 0.45 }, r7b: { soil: '#b8a688', dust: 0.45 }, r8: { soil: '#6e4c2e', dust: 1.4 }, r8b: { soil: '#6e4c2e', dust: 1.4 },
};
const much = (k, p) => (typeof k === 'number' ? k : (k || []).reduce((m, [a, b, q]) => (p >= a && p < b ? q : m), 0));

export class Coat {
  constructor() { const v = () => ({ value: new THREE.Vector4() }); this.mine = v(); this.theirs = v(); this.soil = { value: new V3(0.2, 0.17, 0.14) }; }
  use(road) { const c = road.coat || COAT[road.id] || (road.dust ? { soil: null, dust: 0.5 } : {}); this.what = c; if (c.soil) this.soil.value.copy(lin(c.soil)); else if (road.dust) this.soil.value.set(road.dust[0] * 0.5, road.dust[1] * 0.5, road.dust[2] * 0.5); this.round = !!road.weather?.round; this.clean(); }
  clean() { this.mine.value.set(0, 0, 0, 0); this.theirs.value.set(0, 0, 0, 0); }
  /** A puddle or a drift: water for a moment, or a handful of snow or dust. */
  splash(k = 1) { const q = this.mine.value; if (much(this.what.snow, this.p) > 0) q.z = Math.min(1, q.z + 0.16 * k); else if (this.round) q.y = Math.min(1, q.y + 0.12 * k); /* dry flakes that are no snow: ash, chaff, leaves */ else { q.x = Math.min(1, q.x + 0.7 * k); q.y *= 1 - 0.3 * k; } }
  /** h: seconds, p: part of the way, v: speed, rain 0..1, wet 0..1, slide: the player slides now. */
  update(h, p, v, rain, wet, slide) {
    this.p = p; const fast = clamp(v / 75, 0, 1.2), water = this.round ? 0 : rain, dust = much(this.what.dust, p) * (1 - 0.75 * water), snow = Math.max(much(this.what.snow, p), 0); for (const [q, own] of [[this.mine.value, true], [this.theirs.value, false]]) {
      q.x = water > q.x ? damp(q.x, water, 1.1, h) : Math.max(0, q.x - h * (0.05 + 0.09 * fast)); q.w = (q.w + h * (0.05 + 0.75 * fast)) % 64;
      q.y = clamp(q.y + h * fast * (0.020 * dust * (own && slide ? 2.6 : 1) * (1 - q.y) - (dust > 0 ? 0.002 : 0.014)) - h * 0.16 * q.x * q.x, 0, 1); q.z = clamp(q.z + h * fast * (0.020 * snow * (own && slide ? 2 : 1) * (1 - q.z) - (snow > 0 ? 0.002 : 0.024)), 0, 1);
    }
  }
}
