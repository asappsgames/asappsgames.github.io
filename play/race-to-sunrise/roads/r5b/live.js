// The rules of the way back over Northern lake. Ice everywhere outside the village: the car answers a little later. Over the drowned village time stretches while the old one passes below.
import { lerp, sstep } from '../../util.js';
import { NOW } from '../r5/shape.js';
import { AT, m } from './shape.js';

export function live(race) {
  const S = race.me, s = m(S.s); NOW.n++; NOW.tip = 0; NOW.up = 0; const loose = S.air || (s < AT.shore && s > -330) ? 0 : s > AT.lip && s < AT.out ? 0.03 : 0.065; if (S.aqua < loose) S.aqua = loose;
}
export const slow = (race) => { const s = m(race.me.s); return race.me.v > 35 ? lerp(1, 0.46, sstep(1330, 1270, s) * sstep(1105, 1160, s)) : 1; };
/** How far the camera rises to look down into the ice, by metre of this race. */
export const over = (at) => { const s = m(at); return sstep(1500, 1400, s) * sstep(985, 1070, s); };
