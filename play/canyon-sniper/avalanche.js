// What the glacier becomes when it lets go: a cloud of powder that runs along the road both ways, over the edge and four hundred metres down to the river, and the snow that lies on the pass afterwards.
import * as THREE from 'three';
import { TAU, lerp, rng, sstep } from './core.js';
import { POWDER } from './snow.js';

const KEY = 548, A = 384, B = 702;   // along the road: where it starts, first and last metre that is buried

export function createAvalanche(G, own, shards) {
  const { core, place, fx } = G, { roadAt, RY } = place, R = rng(17), V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), D = new THREE.Vector3(), U = { uRise: { value: 0 } };
  // ---------------------------------------------------------------- the new slope: from the scar of the glacier down over the road and its edge
  const mesh = (() => {
    const ns = 96, nq = 30, P = [], Y = [], I = [], n1 = (x, y) => Math.sin(x * 0.11 + y * 0.07) * 0.5 + Math.sin(x * 0.047 - y * 0.13 + 1) * 0.5 + Math.sin(x * 0.31 + y * 0.21 + 2) * 0.22;
    // in section, from the scar over the road to a lip that hangs over its edge: [metres beside the road, metres over it]
    const LINE = [[46, 82], [34, 60], [22, 41], [8, 25], [-6, 15], [-17, 9.5], [-23, 7], [-27, 3.5], [-28.6, -1.5], [-27.5, -7], [-24, -15]];
    const at = (v) => { const u = v * (LINE.length - 1), i = Math.min(u | 0, LINE.length - 2), f = u - i, k = f * f * (3 - 2 * f) * 0.3 + f * 0.7; return [lerp(LINE[i][0], LINE[i + 1][0], k), lerp(LINE[i][1], LINE[i + 1][1], k)]; };
    for (let i = 0; i < ns; i++) for (let j = 0; j < nq; j++) {
      const s = A + (B - A) * i / (ns - 1), [q0, h] = at(j / (nq - 1)), edge = 16 * n1(q0 * 1.7 + 3, 9), w = sstep(A + edge, A + 74 + edge, s) * sstep(B - edge * 0.5, B - 46 - edge * 0.5, s), q = q0 - (h < 12 ? (n1(s * 1.3, 4) * 3.2 + n1(s * 3.1, 8) * 1.4) * w : 0) + (1 - w) * (h < 9 ? 8 : 0);
      const y = RY - 6 + (h + 6) * (h > 0 ? w : 1) + n1(s, q0) * (h > 50 ? 1.2 : 3.2) * w * (h > 4 ? 1 : 0.3), p = roadAt(s, q, y, V1);
      P.push(p.x, p.y, p.z);
      Y.push(Math.min(y, RY) - 16);
      if (i && j) { const a = i * nq + j; I.push(a - nq - 1, a - nq, a - 1, a - nq, a, a - 1); }
    }
    const g = own.keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('aY', new THREE.Float32BufferAttribute(Y, 1));
    g.setIndex(I);
    g.computeVertexNormals();
    if (g.attributes.normal.getY(nq * 40 + 8) < 0) for (let i = 0, n = g.attributes.normal.array; i < n.length; i++) n[i] *= -1;
    const mat = place.landMat(U, { DRIFT: 1 }, 'uniform float uRise; in float aY; out vec3 vP, vL, vU; out vec4 vN, vC; void main() { vP = position; vP.y = mix(aY, position.y, uRise); vL = position; vN = vec4(normal, 0.); vC = vec4(.86, .10, .52, 0.); vU = vec3(0.); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }');
    mat.side = THREE.DoubleSide;
    const m = own.add(new THREE.Mesh(g, mat), 0.95);      // after the rock that stands before it
    m.visible = false;
    m.matrixAutoUpdate = false;
    return m;
  })();

  const st = { on: false, spill: 0, t: 0 };
  /** seconds after the hit until the cloud has come to s on the road */
  const reaches = (s) => s < KEY ? 1.5 + (KEY - s) / 58 : 1.7 + (s - KEY) / 22;
  const DOWN = 9.8, low = (t) => Math.max(0, RY * (1 - (Math.max(0, t - 1.9) / (DOWN - 1.9)) ** 2));   // how far down the wall its head is; it reaches the river DOWN seconds after the hit
  const puff = (p, vx, vy, vz, size, grow, life, o) => fx.blow(p.x, p.y, p.z, vx, vy, vz, size, grow, life, POWDER, { heat: -0.55, drag: 0.7, alpha: 0.95, ...o });
  return {
    mesh, reaches,
    start() { Object.assign(st, { on: true, spill: 0, t: 0 }); mesh.visible = true; U.uRise.value = 0; },
    step(w, t) {
      if (!st.on || w <= 0) return;
      st.t = t;
      U.uRise.value = sstep(7.3, 10.5, t);   // while the cloud hides the road, and never before the camera that stands on it
      const rate = core.tier.puffs / 4.7 * sstep(0.7, 2.4, t) * (1 - sstep(14, 16, t)) * (core.tier.name === 'high' ? 1 : lerp(0.86, 0.7, sstep(DOWN, DOWN + 2, t)));   // on the river they are so big that fewer do on a phone
      st.spill += w * rate;
      const sA = KEY - Math.max(0, t - 1.5) * 58, sB = Math.min(B - 14, KEY + Math.max(0, t - 1.7) * 22), y = low(t);
      for (; st.spill > 1; st.spill--) {
        const k = R(), s = lerp(Math.max(A + 30, sA), Math.min(sB + 6, 664), R());
        if (k < 0.24 && t < 8) {
          // from the front itself: down and out
          roadAt(s, -4 - R() * 10, 400 + R() * 90 * (1 - sstep(2, 6, t)), V1, D);
          puff(V1, -D.z * -14 * R() - 4, -16 - R() * 14, D.x * 12 * R(), 9 + R() * 7, 11, 3.8 + R() * 1.4);
        } else if (k < 0.42 && t < 8.2 && sB < B - 18) {
          // its head on the road, towards the gate
          roadAt(sB + R() * 7, -18 + R() * 32, RY + 3 + R() * R() * 46, V1, D);
          puff(V1, D.x * (24 + R() * 12), 3 + R() * 11, D.z * (24 + R() * 12), 8 + R() * 8, 15, 3.4 + R(), { drag: 0.5 });
          if (R() < 0.5) shards.shard(V1.x, RY + 8 + R() * 14, V1.z, D.x * (24 + R() * 16), 6 + R() * 12, D.z * (24 + R() * 16), 0.8 + R() * R() * 3, 6);
        } else if (y > 6) {
          // over the edge and down the wall: head first, a veil behind it
          const h = R() < 0.6 ? y + R() * 26 : lerp(y, RY - 8, R()), out = 30 + (RY - h) * 0.27 + R() * 16;
          roadAt(s, -out, h, V1, D);
          puff(V1, -D.z * -1 * -9 - 3, -20 - R() * 26, D.x * -1 * -9 + 6, 11 + R() * 9, 14, 3.6 + R() * 1.6, { drag: 0.35 });
        } else {
          // on the ice of the river: it bursts outwards, rises, and comes up the gorge until it stands before the rifle
          const e = t - DOWN, a = (R() - 0.5) * 2.3 - 0.55, d = (16 + e * 88) * (0.5 + 0.5 * Math.sqrt(R())), up = 6 + R() * Math.min(230, 30 + e * 62) * (1 - d / 900);
          V1.set(64 + Math.sin(a) * d, up, -508 + Math.cos(a) * d);
          puff(V1, Math.sin(a) * 34, 8 + R() * 16, Math.cos(a) * 34 + 6, 21 + R() * 17 + e * 4, 20, 4.4 + R() * 1.8, { drag: 0.4 });
        }
      }
    },
    settle() { U.uRise.value = 1; },
    /** the pass as it is after the glacier came down: for c4 */
    closed() { st.on = false; mesh.visible = true; U.uRise.value = 1; place.front.show(false); },
    reset() { st.on = false; mesh.visible = false; U.uRise.value = 0; },
    dispose() {}
  };
}
