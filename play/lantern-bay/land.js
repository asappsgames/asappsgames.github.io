// The still land of a bay seen from above, as two small maps: how high it reaches, and what stands in the way of light at beam height.
// Made from the models themselves, so they can never disagree with the picture: in the game while loading, or once by dev/lantern-bay/tight/pack.mjs, which puts them into the model file.
import { BEAM, HIGH } from './plan.js';

const X0 = -62, Z0 = -66, CELL = 0.25, NX = 496, NZ = 376;
export const FAR = 95;                                                              // light that meets nothing fades out over the open sea

/** models: from models.js. still: [[name, x, z, turn, size], ...]. shape: tall, short or wide; when the file brings the map of it, that one counts. */
export function survey(models, still, shape) { const map = models.maps?.[shape]; if (map && map.sign !== signOf(still)) console.warn(`the land map ${shape} is older than the plan: run dev/lantern-bay/tight/pack.mjs`); return read(map || raster(models, still)); }
/** Tells whether a map still belongs to a plan. */
export function signOf(still) { let h = 7; for (const c of JSON.stringify(still)) h = (h * 31 + c.charCodeAt(0)) | 0; return h; }
/** The two maps. top: height, -1 over water. wall: bit 1 stops light at BEAM, bit 2 at HIGH */
export function raster(models, still) {
  const top = new Float32Array(NX * NZ).fill(-1), wall = new Uint8Array(NX * NZ);
  for (const [name, x, z, turn, size = 1] of still) {
    const { position: p, index } = models[name], c = Math.cos(turn) * size, s = Math.sin(turn) * size, n = p.length / 3, w = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const a = p[i * 3], b = p[i * 3 + 2]; w[i * 3] = (x + a * c + b * s - X0) / CELL; w[i * 3 + 1] = p[i * 3 + 1] * size; w[i * 3 + 2] = (z - a * s + b * c - Z0) / CELL; }
    for (let t = 0; t < index.length; t += 3) {
      const a = index[t] * 3, b = index[t + 1] * 3, d = index[t + 2] * 3, ux = w[b] - w[a], uy = w[b + 1] - w[a + 1], uz = w[b + 2] - w[a + 2], vx = w[d] - w[a], vy = w[d + 1] - w[a + 1], vz = w[d + 2] - w[a + 2];
      const m = Math.ceil(Math.max(Math.abs(ux), Math.abs(uz), Math.abs(vx), Math.abs(vz), Math.abs(uy) / CELL, Math.abs(vy) / CELL)) + 1;
      for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) {
        const u = i / m, v = j / m, k = (w[a] + ux * u + vx * v | 0) + (w[a + 2] + uz * u + vz * v | 0) * NX, y = w[a + 1] + uy * u + vy * v; if (!(k >= 0 && k < top.length)) continue;
        if (y > top[k]) top[k] = y; if (y > BEAM - 0.25 && y < BEAM + 0.25) wall[k] |= 1; if (y > HIGH - 0.25 && y < HIGH + 0.25) wall[k] |= 2;
      }
    }
  }
  return { top, wall, w: NX, h: NZ };
}
function read({ top, wall }) {
  const at = (x, z) => { const i = (x - X0) / CELL | 0, j = (z - Z0) / CELL | 0; return i >= 0 && j >= 0 && i < NX && j < NZ ? j * NX + i : -1; };
  return {
    /** How high the land is here; -1 over open water. */
    height: (x, z) => { const k = at(x, z); return k < 0 ? -1 : top[k]; },
    /** Highest land within a circle. */
    near(x, z, r) { let h = -1; for (let b = -r; b <= r; b += CELL) for (let a = -r; a <= r; a += CELL) if (a * a + b * b <= r * r) { const k = at(x + a, z + b); if (k >= 0 && top[k] > h) h = top[k]; } return h; },
    /** How far a beam runs before it lands on something. */
    reach(x, z, angle, beam = BEAM) { const bit = beam === HIGH ? 2 : 1, c = Math.cos(angle) * CELL / 2, s = Math.sin(angle) * CELL / 2; for (let i = 2; i < FAR * 8; i++) { const k = at(x + c * i, z + s * i); if (k >= 0 && wall[k] & bit) return i * CELL / 2; } return FAR; },
    /** Does land hide this place from the eye? */
    hides(eye, x, y, z) {
      const dx = eye.x - x, dy = eye.y - y, dz = eye.z - z, l = Math.hypot(dx, dz), n = Math.ceil(l / CELL);
      for (let i = 2; i < n; i++) { const h = y + dy * i / n; if (h > 20) return false; const k = at(x + dx * i / n, z + dz * i / n); if (k >= 0 && top[k] > h) return true; } return false;
    },
  };
}
