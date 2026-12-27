// The village in the needles: who lives here has nothing to do with the machines. White houses with blue roofs hold on to the rock on slanting legs, bridges and strings of prayer flags go from one to the other, water falls out of the cliffs
// into the clouds. And stairs with lanterns wind around the four needles that carry the wheels: they show how big everything is. Everything here is seen, nothing can be hit, and nothing stands before a bell or a target.
// Models: needles/village.bin (dev/canyon-sniper/needles/make_village.py). Places: found by dev/canyon-sniper/needles/sites.mjs, picked by sites-pick.mjs.
import * as THREE from 'three';
import { TAU, YUP, clamp, rng } from './core.js';
import { PREMUL } from './fx.js';
import { SEA } from './needles-sea.js';
import { VILLAGE } from './needles-kit.js';
import { lit, villageKit } from './village-kit.js';

// what, on which needle, x y z of the floor, which way it looks, how much bigger than its model (one has to find it at eight hundred metres)
const HOUSES = [
  ['hut', 's1', 56.8, 415.0, -791.8, -0.07, 1.45], ['hut', 's1', 75.4, 358.9, -795.4, -0.09, 1.45], ['hut', 's2', -346.3, 440.8, -683.2, 0.47, 1.75], ['tower', 's2', -376.1, 444.1, -578.7, 0.58, 1.75],
  ['hut', 's2', -415.2, 452.2, -530.3, 0.66, 1.75], ['shrine', 's2', -403.3, 490.7, -600.4, 0.70, 1.75], ['hut', 's2', -375.4, 383.4, -570.8, 0.97, 1.75], ['mill', 's2', -306.1, 337.4, -617.1, 1.18, 1.75],
  ['hut', 's2', -332.5, 425.4, -585.1, 0.79, 1.75], ['tower', 's2', -350.5, 361.9, -576.0, -0.21, 1.75], ['hut', 's2', -413.5, 408.4, -597.4, 0.61, 1.75], ['shrine', 's3', 391.4, 468.8, -757.6, -0.70, 1.95],
  ['hut', 's3', 521.7, 508.4, -808.2, -0.57, 1.95], ['mill', 's3', 484.3, 519.2, -776.5, -0.56, 1.95], ['hut', 's3', 432.7, 611.0, -791.6, -0.42, 1.95], ['tower', 's3', 334.5, 427.7, -872.0, -0.37, 1.95],
  ['hut', 's3', 398.3, 488.8, -849.7, -0.44, 1.95], ['shrine', 's3', 349.0, 410.6, -765.1, -0.43, 1.95], ['hut', 's3', 451.2, 422.7, -845.5, -0.49, 1.95], ['mill', 's3', 396.0, 360.4, -744.6, -0.49, 1.95],
  ['hut', 's3', 409.6, 393.5, -693.3, 0.22, 1.95], ['tower', 's4', -116.7, 358.6, -274.4, 0.40, 1.05], ['hut', 's4', -103.6, 332.1, -268.9, 1.06, 1.05], ['shrine', 's4', -116.4, 381.1, -259.7, 0.42, 1.05],
  ['hut', 's5', 242.0, 393.0, -187.4, -0.91, 1.05], ['mill', 's5', 197.5, 344.6, -214.4, -0.74, 1.05], ['hut', 's5', 234.9, 352.4, -178.0, -0.53, 1.05], ['tower', 's5', 216.3, 407.2, -214.4, -0.79, 1.05],
  ['hut', 's6', -458.2, 474.9, -1403.6, 0.32, 2.6], ['shrine', 's6', -471.7, 384.6, -1463.5, 0.31, 2.6], ['hut', 's6', -498.0, 392.7, -1384.1, -0.41, 2.6], ['mill', 's6', -520.4, 456.1, -1469.1, 0.34, 2.6],
  ['hut', 's6', -551.3, 337.6, -1457.7, -0.39, 2.6], ['tower', 's7', 518.5, 398.0, -1511.8, -0.33, 2.6], ['hut', 's7', 573.0, 430.9, -1512.8, -0.09, 2.6], ['shrine', 's7', 497.5, 454.2, -1545.7, -0.78, 2.6],
  ['hut', 's7', 530.2, 518.6, -1536.3, -1.08, 2.6]
];
// stairs around the needles of the wheels: how often they go around (minus: the other way), where they begin, and how far out the stone stands on the way up, in decimetres
const STAIRS = {
  n1: [2.6, 0.4, 360, 383, 354, 300, 255, 309, 371, 345, 303, 260, 251, 306, 361, 381, 339, 355, 371, 349, 327, 307, 291, 353, 341, 329, 316, 313, 261, 209, 204, 201, 222, 251, 248, 226, 213, 201, 201, 240, 278, 276, 240, 208, 210, 209, 209, 213, 218, 210, 203, 210, 220, 239, 260, 242, 225, 208, 195, 186, 181, 178, 175, 173, 165, 161, 156],
  n2: [-2.4, 5.6, 283, 249, 220, 191, 260, 329, 361, 318, 329, 339, 364, 324, 273, 235, 301, 381, 394, 294, 196, 224, 253, 300, 305, 309, 289, 241, 203, 216, 204, 194, 195, 196, 220, 246, 242, 248, 256, 132, 101, 193, 198, 193, 193, 193, 194, 194, 194, 194, 193, 193, 192, 193, 202, 210, 194, 192, 192, 195, 199, 202, 206, 199, 189, 180, 176],
  n3: [2.7, 5.2, 278, 326, 382, 326, 255, 195, 205, 247, 292, 296, 299, 318, 303, 252, 219, 247, 243, 217, 194, 232, 274, 288, 251, 214, 242, 270, 348, 266, 224, 188, 210, 234, 276, 248, 236, 254, 232, 231, 247, 252, 221, 189, 188, 187, 194, 189, 185, 187, 189, 189, 189, 188, 187, 186, 185, 178, 174, 173, 165, 160, 155, 149, 146, 147, 143],
  n4: [-2.4, 3.4, 330, 321, 295, 280, 265, 298, 294, 238, 183, 181, 179, 184, 197, 216, 214, 227, 239, 250, 215, 189, 201, 223, 242, 262, 250, 225, 215, 248, 291, 252, 228, 203, 192, 188, 184, 186, 188, 183, 184, 185, 183, 181, 179, 179, 182, 183, 185, 185, 182, 178, 176, 171, 167, 164, 160, 157, 155, 154, 157, 149, 141, 138, 136, 138, 141]
};
// bridges: from house to house (numbers in HOUSES)
const BRIDGES = [[3, 4], [3, 8], [6, 10], [7, 9], [12, 13], [19, 20], [11, 16], [24, 27], [25, 26], [29, 30], [33, 34]];
// flags in five colours: from the roof of one to the roof of the other, how many
const STRINGS = [[5, 4, 22], [5, 3, 20], [5, 10, 16], [9, 6, 10], [11, 17, 18], [11, 20, 26], [13, 12, 12], [14, 13, 24], [16, 11, 24], [15, 17, 24], [23, 21, 8], [23, 22, 16], [27, 24, 12], [27, 26, 18], [27, 25, 18], [29, 28, 18], [29, 30, 18], [35, 36, 16], [35, 34, 16]], ROOF = { hut: 6.2, tower: 16, shrine: 9.6, mill: 12 };
// water: needle, how far to the side (share of its radius), from which height, how wide, and how far the stone stands out towards the rifle, every 12 m downwards
const FALLS = [
  ['s2', -0.15, 542, 6.5, 10, 14, 13, 13, 12, 10, 11, 13, 10, 15, 11, 13, 14, 13, 11, 17, 11, 9, 8, 10, 15], ['s2', 0.45, 494, 9, 56, 53, 49, 47, 53, 54, 56, 69, 67, 69, 72, 74, 71, 68, 69, 70, 71, 77],
  ['s3', 0.30, 537, 9, 36, 34, 33, 30, 32, 52, 55, 34, 60, 61, 63, 68, 69, 66, 67, 66, 67, 69, 72, 77, 73], ['s3', -0.30, 501, 7, 94, 91, 91, 100, 100, 101, 95, 95, 105, 105, 105, 105, 107, 108, 110, 112, 113, 114],
  ['s6', 0.15, 474, 13, 69, 73, 73, 77, 77, 78, 80, 80, 80, 79, 79, 79, 79, 78, 77, 77], ['s7', 0.15, 518, 13, 49, 48, 55, 58, 59, 57, 56, 49, 46, 47, 51, 55, 56, 55, 55, 59, 61, 62, 62], ['s5', 0.30, 412, 2.4, 19, 17, 21, 17, 17, 20, 21, 20, 25, 25]
];
const GROUPS = ['n1', 'n2', 'n3', 'n4', 's1'], group = (n) => GROUPS.indexOf(n) + 1, CLOTH = [[0.10, 0.28, 0.72], [0.92, 0.90, 0.86], [0.80, 0.07, 0.05], [0.10, 0.50, 0.20], [0.95, 0.66, 0.08]];      // 0: always there

export function createVillage(core, metals, own, place, pack) {
  const { cam, tier } = core, { needles } = place, r = rng(31), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), V1 = V(), V2 = V(), V3 = V(), Q1 = new THREE.Quaternion(), M1 = new THREE.Matrix4(), M2 = new THREE.Matrix4(), S1 = V(), uGone = { value: new Float32Array(GROUPS.length + 1) };
  own.pack(pack);
  const free = (x, y, z) => place.clear(x, y - 4, z), kit = villageKit(core, metals, own, pack, { free, uGone, cloths: CLOTH }), { crowd, quad, post, lamp, lamps, cloth } = kit, AMBER = [2.6, 1.25, 0.42], RED = [3.6, 0.95, 0.20];
  const mat = lit(metals.metal(own, { HOME: 1 }, { uKit: metals.kitWith(VILLAGE) })), sailMat = metals.metal(own, {}, { uKit: metals.kitWith(VILLAGE) }), homes = HOUSES.map(([kind, n, x, y, z, yaw, k], i) => {
    const q = new THREE.Quaternion().setFromAxisAngle(YUP, yaw);
    return { i, kind, n, x, y, z, k, yaw, q, e: new Float32Array(new THREE.Matrix4().compose(V1.set(x, y, z), q, S1.setScalar(k)).elements), pos: V(x, y + 4 * k, z), roof: V(x, y + ROOF[kind] * k, z), on: free(x, y + 5 * k, z), a: i };
  });

  // ================================================================ houses
  const kinds = {};
  for (const h of homes) (kinds[h.kind] ||= { list: [] }).list.push(h);
  for (const k in kinds) kinds[k].mesh = crowd(k, kinds[k].list.length, mat);
  const sails = crowd('sail', kinds.mill.list.length, sailMat);

  // ================================================================ wood and rope: stairs, bridges, strings. One mesh, a corner knows on which needle it stands
  for (const n in STAIRS) {
    const [turns, a0, ...R] = STAIRS[n], [cx, cz, , top] = needles[n], g = group(n), at = (i, out, up) => { const k = clamp(i, 0, R.length - 1), j = Math.min(R.length - 2, Math.floor(k)), f = k - j, rr = (R[j] * (1 - f) + R[j + 1] * f) / 10 + out, a = a0 + turns * TAU * k / (R.length - 1); return V(cx + Math.sin(a) * rr, 306 + (top - 307.5) * k / (R.length - 1) + up, cz + Math.cos(a) * rr); };
    let way = 0;
    for (let i = 0; i < R.length - 1; i++) {
      const a = at(i, -1.6, 0), b = at(i + 1, -1.6, 0), c = at(i + 1, 2.0, 0), d = at(i, 2.0, 0), l = d.distanceTo(c), down = V(0, -0.55, 0);
      quad(a, b, c, d, g, 1, way, way + l); quad(d, c, c.clone().add(down), d.clone().add(down), g, 0.85, way, way + l); quad(a.clone().add(down), b.clone().add(down), c.clone().add(down), d.clone().add(down), g, 0.45);
      quad(at(i, 1.95, 1.15), at(i + 1, 1.95, 1.15), at(i + 1, 1.95, 1.0), at(i, 1.95, 1.0), g, 0.8);
      way += l;
      if (i % 2 === 0) { const p = at(i + 0.5, 1.9, 0); post(p, 2.9, 0.10, g); lamp(p.setY(p.y + 2.6), 3.4, RED, g); }
    }
  }
  for (const [i, j] of BRIDGES) {
    const A = homes[i], B = homes[j]; if (!A.on || !B.on) continue;
    const k = (A.k + B.k) / 2, d = V(B.x - A.x, 0, B.z - A.z).normalize();
    kit.bridge(V(A.x, A.y - 0.2, A.z).addScaledVector(d, 3.4 * A.k), V(B.x, B.y - 0.2, B.z).addScaledVector(d, -3.4 * B.k), k, AMBER);
  }
  for (const [i, j, n] of STRINGS) {
    const A = homes[i], B = homes[j]; if (!A.on || !B.on) continue;
    kit.string(A.roof, B.roof, n, A.k);
  }
  for (const h of homes) if (h.on) for (const [x, y, z, s] of { hut: [[0, 2.2, 2.6, 5], [-4.4, 3.2, 3.2, 2.4], [4.4, 3.2, 3.2, 2.4]], tower: [[0, 9.6, 2.6, 6], [4.0, 11.1, 4.0, 2.4], [-4.0, 11.1, 4.0, 2.4]], shrine: [[0, 1.9, 3.0, 3.6]], mill: [[0, 4.7, 3.0, 3.4]] }[h.kind]) lamp(V(x, y, z).multiplyScalar(h.k).applyQuaternion(h.q).add(V2.set(h.x, h.y, h.z)), s * h.k, AMBER, group(h.n));
  const { uWind, flags: flagMesh } = kit.build();

  // ================================================================ water that falls into the clouds
  {
    const p = [], q = [], ix = [];
    FALLS.forEach(([n, i, y0, w, ...out], f) => {
      const [cx, cz, R] = needles[n], l = Math.hypot(cx, cz), to = [-cx / l, -cz / l], s = [-to[1], to[0]]; let far = -99;
      const m = out.length, rows = m + 1;
      for (let j = 0; j < rows; j++) { far = Math.max(far, (out[j] ?? out[m - 1]) + 1.4); const y = y0 - 12 * j, k = j / m, ww = w * (0.45 + 0.55 * k + 1.1 * Math.max(0, k - 0.72) / 0.28), x = cx + s[0] * i * R + to[0] * far, z = cz + s[1] * i * R + to[1] * far; for (const e of [-1, 0, 1]) { p.push(x + s[0] * e * ww, Math.max(y, SEA - 6), z + s[1] * e * ww); q.push(e, 12 * j, ww, k + f * 2); } if (j) { const b = (p.length / 3) - 6; ix.push(b, b + 1, b + 3, b + 1, b + 4, b + 3, b + 1, b + 2, b + 4, b + 2, b + 5, b + 4); } }
    });
    const g = own.keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(q, 4)); g.setIndex(ix);
    own.add(new THREE.Mesh(g, own.shader({
      ...PREMUL, side: THREE.DoubleSide, vertexShader: `in vec4 aF; out vec3 vP; out vec4 vF; void main() { vP = position; vF = aF; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); vec4 n = projectionMatrix * viewMatrix * vec4(position + normalize(uCam - position) * 11., 1.); gl_Position.z = n.z / n.w * gl_Position.w; }   // water runs over the stone, never through it
     `, fragmentShader: `
      in vec3 vP; in vec4 vF;
      void main() {
        float k = mod(vF.w, 2.), id = floor(vF.w * .5), px = distance(uCam, vP) * uPix, u = vF.x * vF.z, fall = vF.y - uTime * 26., t1 = texture(uNoise, vec2(u / 9. + id * .37, fall / 95.)).r, t2 = texture(uNoise, vec2(u / 3.1 + id * .7, fall / 41. - uTime * .12)).r, t3 = texture(uNoise, vec2(u / 17., vF.y / 60. - uTime * .33)).r;
        float mist = smoothstep(.70, 1., k), body = smoothstep(1., .35, abs(vF.x) + (t1 - .5) * .9), a = body * mix(smoothstep(.30, .62, t1 * .55 + t2 * .45 + .12), smoothstep(.25, .75, t3), mist) * smoothstep(.0, .03, k) * mix(1., .55, mist) * smoothstep(1., .94, k);
        vec3 V = normalize(uCam - vP); float back = pow(max(dot(-V, uSun), 0.), 2.); vec3 c = uAmbSky * (1.3 + 1.3 * t2) + uSunCol * (.030 + .075 * back) + uBounce * (.05 + .30 * k) * (.5 + .9 * t1);
        a *= mix(.80, .62, mist); o = vec4(haze(c, vP) * a, a);
      }`
    }), 5));
  }

  // ================================================================
  const at = V(), E = new THREE.Euler();
  let time = 0, puff = 0;
  return {
    homes, uGone, step(w, wind, fx, quiet) {
      time += w; uWind.value = wind;
      for (const h of kinds.mill.list) h.a += w * (0.55 + 0.12 * Math.abs(wind));
      if ((puff -= w) > 0 || quiet) return;
      puff = 0.5 / Math.min(1, tier.many);
      const h = kinds.hut.list[Math.floor(r() * kinds.hut.list.length)];      // somebody puts the kettle on
      if (!h.on || uGone.value[group(h.n)] || Math.hypot(h.x, h.z) > 1000) return;
      at.set(1.7, 7.8, -1.9).multiplyScalar(h.k).applyQuaternion(h.q).add(V2.set(h.x, h.y, h.z));
      fx.blow(at.x, at.y, at.z, wind * 0.6, 1.8 + r(), 0, 0.55 * h.k, 1.0 * h.k, 5 + r() * 2, [0.56, 0.53, 0.66], { heat: -0.9, rise: 0.9, drag: 0.3, alpha: 0.34 });
    },
    /** which needles are gone; hide: more names to leave out (c12 hangs a ring around s1) */
    who() { GROUPS.forEach((n, i) => { uGone.value[i + 1] = place.gone.has(n) || place.bare?.includes(n) ? 1 : 0; }); },
    pick(glass) {
      this.who();
      const near = glass > 0 || place.close;
      for (const k in kinds) {
        const { list, mesh } = kinds[k], A = mesh.instanceMatrix; let n = 0;
        for (const h of list) { if (!h.on || h.off || uGone.value[group(h.n)] || !core.seen(h.pos, 11 * h.k, glass)) continue; A.array.set(h.e, 16 * n++); }
        mesh.count = n; mesh.visible = n > 0; A.needsUpdate = true; mesh.geometry = near ? mesh.userData.near : mesh.userData.far;
      }
    },
    /** every picture: the wheels of the mills */
    turn(glass) {
      let n = 0;
      for (const h of kinds.mill.list) { if (!h.on || h.off || !core.seen(h.pos, 11 * h.k, glass)) continue; M1.fromArray(h.e).multiply(M2.makeRotationZ(h.a).setPosition(0, 8.6, 3.2)); M1.toArray(sails.instanceMatrix.array, 16 * n++); }
      sails.count = n; sails.visible = n > 0; sails.instanceMatrix.needsUpdate = true; sails.geometry = glass ? sails.userData.near : sails.userData.far;
    },
    /** today's bullet: no house on the way to its target, or beside it */
    glade(plan) {
      const near = (p, m) => { const u = clamp((p[0] * d[0] + (p[1] - 452.4) * d[1] + p[2] * d[2]) / D2, 0.03, 1); return Math.hypot(p[0] - d[0] * u, p[1] - 452.4 - d[1] * u, p[2] - d[2] * u) < m; };
      const d = plan ? [plan.x, plan.y - 452.4, plan.z] : null, D2 = plan ? d[0] ** 2 + d[1] ** 2 + d[2] ** 2 : 1;
      for (const h of homes) { const p = h.pos, f = plan ? clamp((p.x * d[0] + (p.y - 452.4) * d[1] + p.z * d[2]) / D2, 0.03, 1) : 0; h.off = !!plan && (Math.hypot(p.x - d[0] * f, p.y - 452.4 - d[1] * f, p.z - d[2] * f) < 9 + 8 * h.k || Math.hypot(p.x - plan.x, p.z - plan.z) < 36); }
      const shut = !!plan && (cloth.some((c) => near(c, 9)) || lamps.some((l) => !l[7] && near(l, 9)));      // a string or a bridge before it: all of them are taken in
      uGone.value[0] = shut ? 1 : 0; flagMesh.visible = !shut;
    },
  };
}
