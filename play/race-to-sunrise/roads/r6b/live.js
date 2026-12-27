// What the mountain does to the race on its way out: bombs that come over from behind and fall ahead, and lava that spurts up through the skin of the river, where the short cut runs. The rules themselves are those of r6.
import { AT, CUT } from './shape.js';
import { rules, NOW, FLY } from '../r6/live.js';

/** Like BOMBS in ../r6/live.js. up: metres the lava spurts (only in the short cut, so drip: true). */
export const BOMBS = [
  { s: AT.touch + 210, half: 6.0, lat: -4.6, wide: 5.2, at: 32.8 }, { s: AT.touch + 335, half: 6.0, lat: 4.6, wide: 5.2, at: 34.4 }, { s: AT.touch + 455, half: 6.5, lat: -1.0, wide: 5.6, at: 36.0 }, { s: AT.touch + 575, half: 6.0, lat: 5.0, wide: 5.2, at: 37.6 },
  { s: CUT.from + 62, half: 5.0, lat: -(9.4 + 1 + 5.6), wide: 3.6, at: 40.3, drip: true, up: 6.5 }, { s: CUT.from + 158, half: 5.0, lat: -(9.4 + 1 + 1.9), wide: 3.6, at: 41.4, drip: true, up: 7.5 },
];
export const { since, live, pools } = rules({ bombs: BOMBS, draught: 10 });
export { NOW, FLY };
