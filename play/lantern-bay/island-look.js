// How a turning island looks. Without models of its own (garden_plate in the model file of the bay) it is a plain round garden: a disc with a toothed rim, stones under everything that stands on it, a wheel in the middle.
import { RING, SOFT } from './fx.js';
import { TAU, clamp, ease, random } from './tools.js';

const MOST = 3, TEETH = 40;

export function makeIslandLook(place) {
  const { THREE, bay, fx, look } = place, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  /** A body of revolution with a colour for each ring of its outline: [[radius, height, colour, gloss], ...]. teeth: every other step of the ring where `cog` is set stands out. */
  function turn(rows, n, cog = -1, out = 0) {
    const pos = [], col = [], mat = [], idx = []; rows.forEach(([r, y, c, g], k) => { for (let i = 0; i <= n; i++) { const a = i / n * TAU, q = k === cog || k === cog + 1 ? r + (i % 4 < 2 ? out : 0) : r; pos.push(Math.cos(a) * q, y, Math.sin(a) * q); col.push(...c, 255); mat.push(0, g, 0, 0); if (k && i < n) { const o = k * (n + 1) + i, p = o - n - 1; idx.push(p, p + 1, o, o, p + 1, o + 1); } } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const nn = g.attributes.normal.array, n4 = new Int8Array(nn.length / 3 * 4); for (let i = 0; i < nn.length / 3; i++) for (let k = 0; k < 3; k++) n4[i * 4 + k] = nn[i * 3 + k] * 127; g.setAttribute('normal', new THREE.BufferAttribute(n4, 4, true));
    g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(col), 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(mat), 4, true)); g.setAttribute('aInst', place.live(8 * MOST, 2)); place.keep(g); place.geos.push(g); return g;
  }
  const moss = [104, 134, 92], dark = [70, 96, 78], stone = [150, 146, 150], brass = [214, 166, 88], wood = [120, 86, 60], own = place.models.plate, model = (name, n) => Object.assign(place.many(place.geometry(place.models[name], { aInst: place.live(n, 2) }), place.wood, n), { name }), dry = (o) => { if (o && place.dryNames.includes(o.name)) place.dry.push(o); };
  // the wheel garden has its own: lawn and path (plate), the rim with its teeth (plate_rim), the wheel in the middle (plate_hub), a step under everything that stands there (plate_stand)
  const disc = own ? model('plate', MOST) : place.many(turn([[0.0, 0.90, moss, 20], [0.80, 0.90, moss, 20], [0.86, 0.86, dark, 20], [0.88, 0.80, stone, 60], [0.95, 0.80, stone, 60], [0.955, 0.52, brass, 170], [0.955, 0.24, brass, 170], [0.86, 0.22, wood, 40], [0.80, -0.6, wood, 40]], TEETH * 4, 5, 0.045), place.wood, MOST), rim = own ? model('plate_rim', MOST) : null;
  const step = own ? model('plate_stand', 5 * MOST) : place.many(turn([[0, 1.36, stone, 60], [0.98, 1.36, stone, 60], [1.05, 1.28, stone, 60], [1.12, 0.8, stone, 50]], 8), place.wood, 5 * MOST), hub = own ? model('plate_hub', MOST) : place.many(turn([[0, 1.22, brass, 180], [0.34, 1.20, brass, 180], [0.40, 1.08, brass, 180], [0.62, 1.04, wood, 60], [0.66, 0.86, wood, 60]], 24), place.wood, MOST), all = [disc, step, hub, rim].filter(Boolean); all.forEach(dry); const rnd = random(21); let isles = [], mates = [];                // mates: the garden that turns along with this one
  return {
    arrange(list) { isles = list; mates = []; /* the teeth of a geared garden stand in the gaps of the other */ for (const [a, b] of bay.lay.gears || []) { const p = list[a], q = list[b], turn = Math.atan2(q.o.z - p.o.z, q.o.x - p.o.x), T = TAU / 30; q.tooth = T / 2 + 2 * turn; mates[a] = q; mates[b] = p; } disc.count = hub.count = list.length; if (rim) rim.count = list.length; step.count = list.reduce((n, g) => n + g.o.on.length, 0); },
    move(t, dt) {
      let n = 0; const { up } = bay; for (const g of isles) {
        const { o } = g, low = (1 - ease(clamp(up * 1.75 - (bay.things[o.on[0]]?.wait || 0) * 0.75))) * 5.5, a = g.phi + g.sway, y = g.dip * 0.5 - low, hot = g.hover * 0.10 + g.touch * 0.14; Q.setFromAxisAngle(Y, -a - (g.tooth || 0)); disc.setMatrixAt(g.k, M.compose(P.set(o.x, y, o.z), Q, S.set(o.rim, 1, o.rim))); disc.geometry.attributes.aInst.setXY(g.k, hot, 2); if (rim) { rim.setMatrixAt(g.k, M.compose(P.set(o.x, y, o.z), Q, S.set(o.rim, 1, o.rim))); rim.geometry.attributes.aInst.setXY(g.k, hot * 1.4 + (mates[g.k] ? 0.16 + 0.05 * Math.sin(t * 1.7) : 0), 2); } hub.setMatrixAt(g.k, M.compose(P.set(o.x, y + (own ? 0.90 : 0), o.z), Q, S.setScalar(o.size))); hub.geometry.attributes.aInst.setXY(g.k, hot * 2 + 0.1, 2);
        for (const i of o.on) { const q = bay.things[i]; step.setMatrixAt(n, M.compose(P.set(q.x, y + (own ? 0.90 : 0.02), q.z), Q, S.set(q.size, 1, q.size))); step.geometry.attributes.aInst.setXY(n++, hot, 2); }
        { const m = mates[g.k]; if (m && m.k > g.k && low < 1) { const l = Math.hypot(m.o.x - o.x, m.o.z - o.z), k = o.rim / (o.rim + m.o.rim), x = o.x + (m.o.x - o.x) * k, z = o.z + (m.o.z - o.z) * k, v = Math.min(1, Math.abs(g.v)); fx.sprite(x, 0.75 + y, z, 1.5, look.gold, 0.30 + 0.5 * v, SOFT); if (v > 0.15 && rnd() < dt * 26) fx.spark(x, 0.7, z, (rnd() - 0.5) * 2.2, 1.2 + rnd() * 1.6, (rnd() - 0.5) * 2.2, 0.5 + 0.4 * rnd(), 0.09, look.gold, 4); } }                      // where the teeth meet it glows, and sparks fly when they turn
        if (low < 1) { fx.sprite(o.x, 1.0 + y, o.z, o.rim * 1.06, look.gold, 0.12 + 0.30 * g.hover + 0.45 * g.touch, RING); const asks = g.hint !== null ? 1 : mates[g.k]?.hint != null ? 0.45 : 0; if (asks) fx.sprite(o.x, 1.05 + y, o.z, o.rim * 1.18, look.gold, (0.5 + 0.25 * Math.sin(t * 3.4)) * asks, RING); fx.spot(o.x, o.z, o.rim * 1.3, 0.10 + 0.22 * g.hover + 0.25 * g.touch); }
      }
      for (const m of all) { m.instanceMatrix.needsUpdate = true; m.geometry.attributes.aInst.needsUpdate = true; }
    },
  };
}
