// The balloons of the valley in the storm. They pull at their ropes and lean in the wind, the crews haul them down as we come. One tears loose at the start: the owl. It drifts along with us over the valley, takes the harvest crown away over the village with its anchor, and hangs over the line at the finish.
// Shape, silk and fire are those of r12 (Balloons); what they do is reckoned from the metre of the car here, nothing is remembered.
import * as THREE from 'three';
import { V3, clamp, keyed, lerp, rng, sstep } from '../../util.js';
import { Balloons } from '../r12/balloons.js';
import { floorAt } from '../r12/land.js';
import { ROPE_VS, ROPE_FS } from './storm.js';
import { AT, FROM, TO } from './shape.js';

/** kind: pattern of the silk (7: the owl). s, lat: where it is tied. hang: metres above the ground before it is hauled down. fill, limp: some are already half empty and lie in the grass. far: free ones in the morning, height above the road. */
export function tied(course) {
  const L = [], r = rng(1212), order = [1, 4, 0, 2, 5, 3, 6], add = (kind, s, lat, size, hang, o = {}) => L.push({ kind, s, lat, size, hang, seed: r(), sway: r() * 6, ...o });
  L.push({ kind: 7, s: 5486, lat: -17, size: 25, hang: 4, seed: 0.42, sway: 2, runaway: true });
  for (let i = 0; i < 15; i++) { const s = 5652 - 54 * i - 8 * r(), sd = i % 2 ? 1 : -1; if (Math.abs(s - 5486) < 24 && sd < 0) continue; add(order[i % 7], s, sd * (23.5 + 3 * r()), 25 + 5 * r(), 22 + 26 * r(), { near: true }); }
  for (let i = 0; i < 18; i++) { const s = 5600 - 42 * i - 24 * r(), sd = i % 2 ? -1 : 1; add(order[(i + 3) % 7], s, sd * (48 + 36 * r()), 25 + 7 * r(), 16 + 46 * r()); } for (let i = 0; i < 24; i++) { const s = 5560 - 32 * i - 30 * r(), sd = i % 2 ? 1 : -1; add(order[(i + 5) % 7], s, sd * (96 + 120 * r()), 26 + 9 * r(), 12 + 70 * r()); }
  for (const [k, s, lat, size, hang, fill] of [[6, 4752, 26, 25, 0, 0.62], [5, 4706, -25, 25, 10, 1], [2, 4646, 26, 25, 0, 0.4], [4, 4592, -26, 24, 16, 1], [1, 4538, 25, 24, 0, 0.7], [3, 4478, -26, 25, 12, 1], [0, 4424, 26, 24, 0, 0.45]]) add(k, s, lat, size, hang, { near: true, fill });
  for (let i = 0; i < 21; i++) { const sd = i % 2 ? 1 : -1; add(order[(i * 2) % 7], AT.finish - 260 - 60 * i, sd * (70 + 190 * r()), 24 + 9 * r(), 0, { free: 6 + 74 * r() }); }
  return L.map((b) => { const e = Math.abs(b.lat) - course.edge(b.s, Math.sign(b.lat)); b.ground = b.free ? course.y(b.s) : floorAt(course, b.s, Math.sign(b.lat), e); return b; });
}
/** The way of the owl: metre of the car -> how far ahead of it, metres to the right in the direction of driving, metres above the road. Over the village the first number is the old metre itself. */
const AHEAD = [[4600, 330], [4680, 220], [4760, 124], [4850, 78], [5000, 64], [5150, 60], [5300, 58], [5440, 48], [5500, 26], [5530, 44], [5560, 74]], RIGHT = [[4600, 44], [4680, 30], [4760, 13], [4850, 5], [5000, -9], [5150, 10], [5300, -11], [5440, -1], [5500, 9], [5530, 16], [5560, 17]], UP = [[4600, 170], [4680, 110], [4760, 50], [4850, 24], [5000, 17], [5150, 21], [5300, 17], [5440, 19], [5500, 13], [5524, 5], [5560, 4]];
const TOWN = [[1660, 1470], [1760, 1640], [1860, 1786], [1954, 1922], [1996, 1950], [2030, 1954], [2070, 1955], [2130, 1950], [2250, 1890]], TRIGHT = [[1660, 60], [1760, 20], [1860, 3], [1954, 0], [2070, 0], [2130, 9], [2250, 52]], TUP = [[1660, 120], [1760, 70], [1860, 48], [1954, 35], [2000, 27.6], [2024, 26.4], [2070, 27.5], [2130, 34], [2250, 60]];
/** Rope of the anchor: metres from the basket down to the crown's ring. The crown itself is 8.2 m high. */
const ROPE = 9, RING = 8.2;

export class Tied extends Balloons {
  constructor(place, tools, U) {
    super(place, tools, U, tied(place.course)); const { put, keep, material } = tools, n = this.list.length * 3 + 2, quad = keep(new THREE.PlaneGeometry(2, 2, 1, 6)), g = keep(new THREE.InstancedBufferGeometry()); g.index = quad.index; g.setAttribute('position', quad.attributes.position); for (const k of ['iA', 'iB']) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage)); g.boundingSphere = new THREE.Sphere(new V3(), 1); g.instanceCount = 0;
    this.ropes = put(g, material(ROPE_VS, ROPE_FS, U, { side: THREE.DoubleSide }), 2.6, false); this.owl = { x: 0, y: 0, z: 0, on: false, crown: false, loose: false }; this.crown = place.mine.lively.by.crown.items[0]; this.crownAt = { ...this.crown }; this.hook = place.kits.by.hook.items[0]; this.hang = null;
  }
  /** s: old metre of the car. gale: { x, z, k } the way the wind goes and how hard it blows now. */
  move(t, h, s, past, gale) {
    const { list, course, p, place, burn } = this, calm = place.calm, K = place.kits.by.basket, cam = place.light.U.uCam.value, dawn = place.light.U.uDawn.value, count = [0, 0, 0], M = [this.near, this.far, this.mir], R = this.ropes.geometry.attributes, F = this.fire.geometry.attributes, down = Math.atan2(gale.x, -gale.z) - Math.PI / 2; let f3 = 0, n = 0, flare = 0; burn[0].set(0, 0, 0, 0); burn[1].set(0, 0, 0, 0);
    const rope = (x, y, z, a, b, c, sag, k) => { R.iA.setXYZW(n, x, y, z, k); R.iB.setXYZW(n++, a, b, c, sag); }, O = this.owl, valley = s > 4590, town = s < 2250 && s > 1662, end = s < 900; O.on = valley || town || end; O.crown = (town && s < 2026) || end; O.loose = valley && s < 5512;
    list.forEach((b, i) => {
      let m = b.s, lat = b.lat, up, fill = b.fill ?? 1, stand = 0.985, tug = 0, on = true, d, ground = b.ground, yaw = down + 0.25 * Math.sin(t * 0.4 + b.sway); const flick = 0.5 + 0.5 * Math.sin(t * (3.1 + 2 * b.seed) + b.sway * 9) * Math.sin(t * 1.7 + b.sway);
      if (b.runaway) { on = O.on; if (valley) { m = s - keyed(AHEAD, s); lat = -keyed(RIGHT, s); up = keyed(UP, s); tug = s > 5512 ? 1 : 0.4; } else if (town) { m = keyed(TOWN, s); lat = -keyed(TRIGHT, s); up = keyed(TUP, s); } else { m = AT.finish - 4; lat = 0; up = 31; } up += (calm ? 0.4 : 1) * (0.7 * Math.sin(t * 0.9) + 0.4 * Math.sin(t * 1.7)); lat += (calm ? 0.4 : 1) * (end ? 0.5 : 1.3) * Math.sin(t * 0.6); stand = 0.965 + 0.02 * Math.sin(t * 1.1); }
      else if (b.free !== undefined) { on = s < 300; while (m > s - past + 80) m -= 1260; m += past; up = b.free + 2 * Math.sin(t * 0.3 + b.sway); lat += 8 * Math.sin(t * 0.05 + b.sway); }
      else { on = s < b.s + 1300 && s > b.s - 70 && s > 4300; const ahead = s - b.s, low = 1.2 + 1.6 * b.seed, k = sstep(330, 40, ahead); up = b.hang < 1 ? 0.1 : lerp(b.hang, b.near ? low : Math.max(low, b.hang * 0.55), k); tug = 1; fill = b.fill !== undefined && b.fill < 1 ? b.fill + 0.10 * Math.sin(t * 2.3 + b.sway) * gale.k : b.near ? 1 - 0.10 * k * (0.6 + 0.4 * Math.sin(t * 3 + b.sway)) : 1; stand = b.hang < 1 ? 0.36 + 0.20 * fill + 0.05 * Math.sin(t * 1.9 + b.sway) : 0.955 - (0.045 + 0.05 * flick) * Math.min(1.6, gale.k); }
      d = s - m; if (!on || d > 1500 || d < -90) { b.shown = false; if (this.baskets[i].from !== 1e9) { this.baskets[i].from = 1e9; place.kits.write(K, i); } return; } b.shown = true;
      const q = clamp(m, FROM + 10, TO - 10); course.place(q, 0, 0, p); const th = course.th(q), push = tug * (calm ? 0.4 : 1) * Math.min(up * 0.16, 5) * (0.7 + 0.5 * flick) * Math.min(1.5, gale.k), wob = b.runaway || b.free !== undefined ? 0 : (calm ? 0.3 : 1) * Math.min(1.6, up * 0.06) * Math.sin(t * 0.9 + b.sway); let x = p.x + Math.cos(th) * (lat + wob) + gale.x * push, z = p.z + Math.sin(th) * (lat + wob) + gale.z * push; if (m !== q) { x += Math.sin(th) * (m - q); z -= Math.cos(th) * (m - q); }
      const y0 = (b.runaway || b.free !== undefined ? p.y : ground) + up, mouth = y0 + lerp(0.35, 3.45, clamp(stand, 0, 1)); if (b.runaway) yaw = th + Math.PI + 0.22 * Math.sin(t * 0.5);
      const pass = b.near ? Math.exp(-(((d - 20) / 30) ** 2)) : 0, own = Math.max(0, Math.sin(t * (0.9 + 0.5 * b.seed) + b.sway * 4)) ** 5, burst = Math.max(own, pass, b.runaway ? 0.35 + 0.45 * flick : 0), glow = b.free !== undefined ? 0.35 + 0.5 * own : b.hang < 1 && !b.runaway ? 0.30 + 0.25 * flick : 0.40 + 0.28 * flick + 0.55 * burst, sz = b.size * 0.94, dx = x - cam.x, dz = z - cam.z, D = Math.hypot(dx, dz);
      if (b.runaway) { O.x = x; O.y = y0; O.z = z; O.th = th; O.m = m; O.base = p.y; }
      const write = (g, o) => { const A = g.geometry.attributes; A.iA.setXYZW(o, x, mouth, z, p.y); A.iB.setXYZW(o, sz, clamp(fill, 0, 1), stand, glow); A.iC.setXYZW(o, b.kind, b.seed, yaw, 0); }, k = D < this.split ? 0 : 1; write(M[k], count[k]++); if (d < 420) write(M[2], count[2]++);
      const c = this.baskets[i]; c.x = x; c.y = y0; c.z = z; c.s = null; c.from = -1e9; c.yaw = yaw; c.base = p.y; c.street = 0; place.kits.write(K, i);
      F.iA.setXYZW(f3, x, mouth - 0.3 + 1.2 * stand, z, 0); F.iB.setXYZW(f3++, glow * (0.30 + 1.1 * burst), 1.7 + 0.9 * burst, b.seed, p.y); F.iA.setXYZW(f3, x, mouth + sz * lerp(0.3, 0.5, stand), z, 1); F.iB.setXYZW(f3++, 0.15 * glow * (1 - 0.7 * dawn), sz * 1.35, b.seed, p.y); if (up < 30 && !b.free) { F.iA.setXYZW(f3, x, ground + 1.2, z, 1); F.iB.setXYZW(f3++, 0.5 * glow * Math.exp(-up / 9) * (1 - 0.7 * dawn), 10, b.seed, p.y); }
      flare += glow * Math.exp(-D / 75) * Math.exp(-up / 60); if (D < 110 && glow > 0.05) { const w = glow * (0.45 + 1.4 * burst) * sstep(110, 60, D) * Math.exp(-Math.max(0, up - 14) / 30), o = burn[0].w < burn[1].w ? 0 : 1; if (w > burn[o].w) burn[o].set(x, mouth + 1.5, z, w); }
      if (b.free === undefined && !b.runaway && D < 330) for (let a = 0; a < 3; a++) { const w = down + 2.1 * a + b.sway, l = 8 + 4 * b.seed + up * 0.18; course.place(m, 0, 0, p); const gx = p.x + Math.cos(th) * b.lat + Math.cos(w) * l, gz = p.z + Math.sin(th) * b.lat + Math.sin(w) * l; rope(x, y0 + 0.9, z, gx, ground - 0.3, gz, 0.3 + 0.9 * (a === 0 ? 0 : 1) * (1 - 0.5 * flick), b.seed + a * 0.3); }
      if (h > 0 && b.near && !calm && d < 34 && b.was >= 34 && b.was < 60) place.say?.('nitro', { volume: 0.26, rate: 0.48 + 0.1 * b.seed, pan: -Math.sign(b.lat) * 0.5 }); b.was = d;
    });
    // the owl's anchor: it trails below the basket; over the square it takes the crown
    { const k = this.hook, low = O.loose || town || end ? ROPE : 4; if (O.on) { const drag = O.crown ? 0.4 : 2.2 * (calm ? 0.4 : 1), sx = Math.sin(t * 1.3) * drag, sz = Math.cos(t * 1.1) * drag; k.x = O.x + sx; k.y = O.y - low; k.z = O.z + sz; k.base = O.base; k.yaw = t * 0.3; if (O.loose || town || end) rope(O.x, O.y + 0.6, O.z, k.x, k.y + 1.5, k.z, O.crown ? 0 : 0.8, 0.5); else k.y = -60; } else k.y = -60; place.kits.write(place.kits.by.hook, 0);
      const c = this.crown, a = this.crownAt; if (O.crown) { c.x = k.x; c.z = k.z; c.y = Math.max(end ? -1e9 : a.y, k.y - RING); c.s = O.m; c.base = O.base; c.yaw = O.th + 0.35 * Math.sin(t * 0.7); } else { c.x = a.x; c.y = a.y; c.z = a.z; c.s = a.s; c.base = a.base; c.yaw = a.yaw + 0.10 * Math.sin(t * 1.9); } c.seed = 0.05; if (O.crown || s < 2500) place.mine.lively.write('crown', 0); this.taken = O.crown; }
    M.forEach((q, k) => this.send(q, count[k], ['iA', 'iB', 'iC'])); this.send(this.fire, f3, ['iA', 'iB']); this.send(this.ropes, n, ['iA', 'iB']); this.flare = clamp(flare * 0.5, 0, 1.1);
  }
  send(m, n, names) { m.geometry.instanceCount = n; m.visible = n > 0; if (n) for (const k of names) { const a = m.geometry.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; } }
}
