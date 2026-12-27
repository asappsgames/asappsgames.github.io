// The winter village in the ice gorge: huts of logs under thick snow on the hill over the pass, firs, lamps, smoke, and stairs with lanterns that go down the wall under the road. Who lives here has nothing to do with the walkers and the eye.
// In c4 the village is afraid of the light too: where the beam comes near, one window after the other goes dark, and lights up again behind it. That is what the player has to do as well.
// Everything here is only seen: nothing can be hit, and no house or fir stands before a target or a bell (dev/canyon-sniper/gorge/village-sites.mjs picks the places). Models: gorge/huts.bin (dev/canyon-sniper/gorge/make_huts.py).
import * as THREE from 'three';
import { TAU, YUP, clamp, rng } from './core.js';
import { lit, villageKit } from './village-kit.js';

const HUTS = { 0: ['#4d535c', 0.8, 0.45], 1: ['#e8b45a', 1, 0.28], 2: ['#1f6a96', 0, 0.45], 8: ['#7f8898', 0, 0.9], 11: ['#e6eefc', 0, 0.85], 12: ['#12141a', 0, 0.9], 13: ['#1d4038', 0, 0.85], 14: ['#6e4a30', 0, 0.85] };
// what, x, height of the snow, z, how much bigger than its model (the hill lies nine hundred metres away)
const HOUSES = [
  ['hut', -60, 497.4, -844, 2.0], ['hut', -36, 482.7, -820, 2.0], ['lodge', -78, 497.5, -868, 2.0], ['hut', -114, 496.2, -868, 2.0], ['hut', -30, 513.8, -880, 2.0], ['hut', -30, 497.3, -850, 2.0],
  ['hut', -144, 496.5, -904, 2.0], ['lodge', -168, 497.3, -922, 2.0], ['hut', -78, 513.8, -904, 2.0], ['lodge', -42, 515.7, -910, 2.0], ['hut', -54, 529.2, -940, 2.0], ['hut', -108, 504.8, -916, 2.0],
  ['chapel', -96, 518.9, -952, 2.0], ['hut', -234, 481.6, -976, 2.0], ['lodge', -72, 528.8, -970, 2.0], ['hut', -132, 514.1, -958, 2.0], ['hut', -192, 496.5, -940, 2.0], ['hut', -664, 449.6, -520, 1.7],
  ['lodge', -652, 448.9, -484, 1.7], ['hut', -694, 459.1, -484, 1.7], ['hut', -712, 459.2, -514, 1.7], ['hut', -652, 446.4, -610, 1.7], ['hut', -748, 462.3, -490, 1.7], ['hut', -682, 452.8, -586, 1.7],
  ['hut', -664, 446.4, -646, 1.7], ['hut', -718, 459, -598, 1.7], ['hut', -280, 368.2, -922, 1.9]
];
const CHIMNEY = { hut: [2.3, 8.6, -1.6], lodge: [-3.2, 11.4, -1.5] }, TOP = { hut: 8.4, lodge: 11.4, chapel: 20 };
// strings of lamps from roof to roof, how many lamps
const STRINGS = [[3, 0, 9], [0, 5, 6], [2, 8, 7], [12, 9, 8], [11, 3, 8], [6, 11, 7], [7, 16, 6], [12, 15, 6], [18, 17, 7], [20, 23, 7]], BULBS = [[2.8, 1.5, 0.45], [0.5, 1.9, 1.1], [2.9, 2.3, 1.3], [0.55, 1.1, 2.6]];
// the stairs, every seven metres: s along the road, height, how far from the middle of the road the stone stands (minus: towards the open)
const STAIRS = [
  70, 366, -39.5, 77, 364, -41.7, 84, 362, -42.8, 91, 360, -42, 98, 359, -39.8, 105, 357, -37.1, 112, 355, -35.5, 118, 353, -34.6, 125, 351, -34.6, 132, 349, -36.1, 139, 348, -41.1, 146, 346, -48.7, 153, 344, -53,
  160, 342, -53.6, 167, 340, -51.4, 174, 338, -46.4, 181, 336, -43, 188, 335, -42.3, 195, 333, -42.1, 202, 331, -42.1, 208, 329, -42.6, 215, 327, -43, 222, 325, -42.7, 229, 324, -41.7, 236, 322, -39.7,
  243, 320, -37.6, 250, 318, -36.8, 243, 315, -38.5, 236, 313, -42.3, 229, 310, -46.1, 222, 308, -47.9, 215, 305, -48.2, 208, 303, -47.5, 201, 300, -47.2, 194, 298, -48.8, 187, 295, -51.4, 180, 293, -53.3,
  173, 290, -54.8, 166, 287, -55.8, 159, 285, -57.4, 152, 282, -59.8, 145, 280, -62.2, 138, 277, -63.6, 131, 275, -64.3, 124, 272, -66.8, 117, 270, -71, 110, 267, -72.9, 103, 265, -72.4, 96, 262, -73.1,
  103, 260, -75.5, 110, 257, -76.9, 117, 255, -78.7, 124, 253, -82.2, 131, 250, -84.2, 138, 248, -84.3, 144, 246, -79, 151, 243, -67.3, 158, 241, -59.2, 165, 239, -56.4, 172, 236, -55.2, 179, 234, -54.1,
  186, 232, -51.8, 193, 229, -48.1, 200, 227, -45.8, 207, 225, -48.6, 214, 222, -53.6, 221, 220, -55.8, 227, 218, -56, 234, 215, -53.4, 241, 213, -49.1, 248, 211, -52.4, 255, 208, -61.5, 262, 206, -65.6,
  255, 203, -61.8, 248, 200, -52.3, 241, 197, -48.1, 234, 194, -52.8, 227, 191, -56.5, 219, 188, -56.8, 212, 185, -54.4, 205, 182, -48.6, 198, 179, -45.3, 191, 176, -48.3, 184, 173, -53.4, 177, 170, -56.7,
  170, 167, -57.6, 163, 164, -58.6, 156, 161, -63.3, 148, 158, -69.8, 141, 155, -75.2, 134, 152, -81, 127, 149, -85.3, 120, 146, -86.4, 127, 143, -85.3, 134, 140, -80.8, 141, 138, -74.5, 148, 135, -69.6,
  155, 132, -67.3, 163, 129, -69.1, 170, 126, -70.9, 177, 123, -70.4, 184, 121, -66.7, 191, 118, -61.4, 198, 115, -62.6, 205, 112, -69.3, 212, 109, -74.4, 219, 107, -75.8, 226, 104, -74.5, 233, 101, -70.3,
  241, 98, -71.6, 248, 95, -83.1, 255, 92, -94.5, 262, 90, -100.2, 269, 87, -102.2, 276, 84, -102.3, 269, 75, -102.1, 261, 67, -100.5, 254, 58, -95.2, 247, 49, -86, 239, 41, -80.5, 232, 32, -83.5, 225, 23, -86.8,
  217, 15, -87.2, 210, 6, -87.5
];
// where firs may grow: x from, to, z from, to, height from, to, how many
const WOODS = [[-310, 10, -1130, -815, 476, 560, 74], [-770, -590, -780, -470, 438, 470, 34], [-520, -250, -1180, -880, 362, 520, 22]], AMBER = [2.6, 1.25, 0.42];

export function createGorgeVillage(core, metals, own, place, pack, L) {
  const { tier } = core, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), V1 = V(), V2 = V(), S1 = V(), Q1 = new THREE.Quaternion(), M1 = new THREE.Matrix4(), r = rng(12), uGone = { value: new Float32Array(2) };      // group 0: strings and posts, 1: the stairs
  own.pack(pack);
  // the searchlight of c4: near it nobody keeps a light on, and what it hits stands there white
  const dim = { uniforms: { uBeamP: L.uBeamP, uBeamD: L.uBeamD, uBeamC: L.uBeamC }, glsl: `uniform vec4 uBeamP, uBeamD; uniform vec3 uBeamC;
    float dim(vec3 p) { return 1. - smoothstep(.9775, .9925, dot(normalize(p - uBeamP.xyz), uBeamD.xyz)) * smoothstep(.2, 1., uBeamC.z); }
  `, add: '{ vec3 b_ = normalize(vP - uBeamP.xyz); float k_ = smoothstep(uBeamP.w, mix(uBeamP.w, 1., uBeamD.w), dot(b_, uBeamD.xyz)); col += alb * uBeamC * k_ * (max(-dot(N, b_), 0.) * .7 + .1); }' };
  const mat = lit(metals.metal(own, { HOME: 1 }, { uKit: metals.kitWith(HUTS) }), 0, dim), kit = villageKit(core, metals, own, pack, { uGone, dim, snow: true, seed: 8, cloths: [[1, 1, 1]] });
  const stand = (x, y, z, k, yaw, squeeze = 1) => new Float32Array(M1.compose(V1.set(x, y, z), Q1.setFromAxisAngle(YUP, yaw), S1.set(k * squeeze, k, k * squeeze)).elements);
  const homes = HOUSES.map(([kind, x, y, z, k]) => { const yaw = Math.atan2(-x, -z) + (r() - 0.5) * 0.8; return { kind, x, y, z, k, e: stand(x, y, z, k, yaw), q: new THREE.Quaternion().setFromAxisAngle(YUP, yaw), pos: V(x, y + 6 * k, z), r: 13 * k, roof: V(x, y + TOP[kind] * k, z) }; });
  const firs = [];
  for (const [x0, x1, z0, z1, y0, y1, most] of WOODS) for (let i = 0, n = 0; i < most * 14 && n < most; i++) {
    const x = x0 + (x1 - x0) * r(), z = z0 + (z1 - z0) * r(), y = place.ground(x, z), k = 0.9 + r() * r() * 0.9;
    if (y < y0 || y > y1 || Math.abs(place.ground(x + 5, z) - y) + Math.abs(place.ground(x, z + 5) - y) > 6 || homes.some((h) => Math.hypot(h.x - x, h.z - z) < 10 * h.k) || !place.clear(x, y + 7 * k, z, 6 * k)) continue;
    let near = 1e9; for (let s = -30; s < 420; s += 15) { place.roadAt(s, 0, 0, V2); near = Math.min(near, Math.hypot(V2.x - x, V2.z - z)); }
    if (near < 26) continue;
    firs.push({ kind: 'fir', x, y, z, e: stand(x, y - 0.6, z, k * 1.25, r() * TAU, 0.85 + r() * 0.3), pos: V(x, y + 8 * k, z), r: 11 * k });
    n++;
  }
  const kinds = {};
  for (const h of [...homes, ...firs]) (kinds[h.kind] ||= { list: [] }).list.push(h);
  for (const k in kinds) kinds[k].mesh = kit.crowd(k, kinds[k].list.length, mat);

  // ================================================================ lamps from roof to roof, one beside every door, and the stairs
  for (const [i, j, n] of STRINGS) { const A = homes[i].roof, B = homes[j].roof, at = kit.strip(A, B, A.distanceTo(B) * 0.10, 0, 0, 0.4, (p, q) => { const w = V(0, 0.14, 0); kit.quad(p, q, q.clone().sub(w), p.clone().sub(w), 0, 0.35); }); for (let t = 0; t < n; t++) { const p = at((t + 0.7) / (n + 0.4)); kit.lamp(p.setY(p.y - 0.5), 3.4, BULBS[(t + i) % 4], 0); } }
  for (const h of homes) for (const [x, y, z, s] of { hut: [[1.75, 2.0, 4.2, 4.2], [0, 4.9, 4.0, 2.6], [-2.95, 2.9, 4.3, 2.2]], lodge: [[0, 5.0, 5.2, 6.4], [0, 1.7, 5.0, 4.4], [-5.7, 2.7, 5.8, 2.2], [5.7, 2.7, 5.8, 2.2]], chapel: [[0, 11.5, 2.4, 6.5], [0, 6.4, 3.2, 2.6]] }[h.kind]) kit.lamp(V(x, y, z).multiplyScalar(h.k).applyQuaternion(h.q).add(V2.set(h.x, h.y, h.z)), s * h.k, AMBER, 0);
  {
    const n = STAIRS.length / 3, at = (i, out, up) => { const s = STAIRS[i * 3], q = STAIRS[i * 3 + 2]; return place.roadAt(s, q - out, STAIRS[i * 3 + 1] + up, V()); };
    let way = 0;
    for (let i = 0; i + 1 < n; i++) {
      const a = at(i, -2.5, 0), b = at(i + 1, -2.5, 0), c = at(i + 1, 2.6, 0), d = at(i, 2.6, 0), l = c.distanceTo(d), down = V(0, -0.9, 0);
      kit.quad(a, b, c, d, 1, 1, way, way + l); kit.quad(d, c, c.clone().add(down), d.clone().add(down), 1, 0.6, way, way + l); kit.quad(at(i, 2.5, 1.5), at(i + 1, 2.5, 1.5), at(i + 1, 2.5, 1.28), at(i, 2.5, 1.28), 1, 0.7);
      way += l;
      if (i % 3 === 1) { const p = at(i, 2.4, 0); kit.post(p, 4.2, 0.14, 1); kit.lamp(p.setY(p.y + 4.0), 3.6, AMBER, 1); }
    }
  }
  const still = kit.build();

  let t = 0, puff = 0, was = -1, bare = false;
  const smokers = homes.filter((h) => CHIMNEY[h.kind]), at = V();
  return {
    homes, firs, uGone,
    step(w, wind, fx, quiet) {
      if ((puff -= w) > 0 || quiet) return;
      puff = 0.42 / Math.min(1, tier.many);
      const h = smokers[Math.floor(r() * smokers.length)];
      if (h.off) return;
      at.set(...CHIMNEY[h.kind]).multiplyScalar(h.k).applyQuaternion(h.q).add(V2.set(h.x, h.y, h.z));
      fx.blow(at.x, at.y, at.z, wind * 0.7, 2.2 + r(), 0, 0.7 * h.k, 1.15 * h.k, 6 + r() * 2, [0.44, 0.50, 0.62], { heat: -0.9, rise: 1.0, drag: 0.3, alpha: 0.36 });
    },
    look(glass) {
      if (++t % 6 && glass === was && !this.again && bare === !!place.bare) return;
      bare = !!place.bare;
      was = glass; this.again = false;
      still.lamps.visible = still.wood.visible = !place.bare;
      for (const k in kinds) {
        const { list, mesh } = kinds[k], A = mesh.instanceMatrix; let n = 0;
        for (const h of list) if (!h.off && core.seen(h.pos, h.r, glass)) A.array.set(h.e, 16 * n++);
        mesh.count = n; mesh.visible = n > 0 && !bare; A.needsUpdate = true; mesh.geometry = glass || place.close ? mesh.userData.near : mesh.userData.far;
      }
    },
    /** today's bullet: nothing of the village on the way to its target, or beside it */
    glade(plan) {
      const d = plan ? [plan.x, plan.y - 452.4, plan.z] : null, D2 = plan ? d[0] ** 2 + d[1] ** 2 + d[2] ** 2 : 1, near = (x, y, z, m) => { const f = clamp((x * d[0] + (y - 452.4) * d[1] + z * d[2]) / D2, 0.03, 1); return Math.hypot(x - d[0] * f, y - 452.4 - d[1] * f, z - d[2] * f) < m; };
      for (const h of [...homes, ...firs]) h.off = !!plan && (near(h.pos.x, h.pos.y, h.pos.z, h.r + 6) || Math.hypot(h.x - plan.x, h.z - plan.z) < 34);
      for (const g of [0, 1]) uGone.value[g] = plan && kit.lamps.some((l) => l[7] === g && near(l[0], l[1], l[2], 10)) ? 1 : 0;
      this.again = true;
    },
  };
}
