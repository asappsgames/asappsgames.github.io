// White birds that sail round the islands in the morning. Two small flocks; every bird follows its own place in the swarm, beats its wings when it climbs and holds them still when it glides.
import { TAU, damp, ease, lerp, random } from './tools.js';

const MOST = 26;

export function makeFlock({ THREE, G, mat, keep, live, scene, bay, geos }) {
  // body along +x, wings out to both sides; the third number of aWing says how far out on a wing a corner lies (0 body .. 1 tip)
  const pos = [], wing = [], idx = [], quad = (a) => { const o = pos.length / 3; for (const [x, y, z, w] of a) { pos.push(x, y, z); wing.push(w); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  for (const s of [-1, 1]) { quad([[0.16, 0, 0.03 * s, 0], [-0.10, 0, 0.03 * s, 0], [-0.07, 0, 0.36 * s, 0.5], [0.12, 0, 0.34 * s, 0.5]]); quad([[0.12, 0, 0.34 * s, 0.5], [-0.07, 0, 0.36 * s, 0.5], [-0.20, 0, 0.82 * s, 1], [-0.14, 0, 0.84 * s, 1]]); quad([[0.34, 0.0, 0, 0], [0.12, -0.05, 0.055 * s, 0], [-0.18, -0.02, 0.045 * s, 0], [-0.40, 0.01, 0.07 * s, 0]]); quad([[0.34, 0.0, 0, 0], [0.12, 0.06, 0.02 * s, 0], [-0.18, 0.04, 0.02 * s, 0], [-0.40, 0.015, 0.0, 0]]); }
  const g = keep(new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aWing', new THREE.Float32BufferAttribute(wing, 1)); g.setIndex(idx); const A = live(MOST, 4), B = live(MOST, 4); g.setAttribute('iAt', A); g.setAttribute('iFly', B); g.instanceCount = 0; geos.push(g);
  const m = new THREE.Mesh(g, mat(`attribute float aWing; attribute vec4 iAt, iFly; varying vec3 vP; varying float vW;
    void main() { vec3 p = position; float beat = iFly.z, a = sin(beat) * .46 * iFly.w + .10, b = sin(beat - .9) * .42 * iFly.w - .12, s = sign(p.z), z = abs(p.z);
      if (aWing > .01) { float in_ = min(z, .35), out_ = max(z - .35, 0.); p.y += sin(a) * in_ + sin(a + b) * out_; p.z = s * (cos(a) * in_ + cos(a + b) * out_); }
      float cy = cos(iFly.y), sy = sin(iFly.y); p.yz = vec2(p.y * cy - p.z * sy, p.y * sy + p.z * cy); float c = cos(iFly.x), n = sin(iFly.x); p = vec3(p.x * c - p.z * n, p.y, p.x * n + p.z * c); vP = iAt.xyz + p * iAt.w; vW = aWing; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
  `${G.COMMON}
    varying vec3 vP; varying float vW; uniform vec3 uMoonDir; void main() { vec3 N = normalize(cross(dFdx(vP), dFdy(vP))), V = normalize(cameraPosition - vP); if (dot(N, V) < 0.) N = -N; vec3 alb = mix(vec3(.92, .88, .90), vec3(.26, .24, .34), smoothstep(.80, .98, vW)); vec4 l = lightAt(vP.xz);
      vec3 L = mix(vec3(.15, .11, .20), vec3(.26, .25, .46), N.y * .5 + .5) * mix(.95, 1.4, uDusk) + MOON * (.35 * max(dot(N, uMoonDir), 0.) + .45 * pow(max(dot(-V, uMoonDir), 0.), 2.)) + l.rgb * .5 * exp(-abs(vP.y - 3.) * .4); gl_FragColor = vec4(air(alb * L, vP, .2), 1.); }`, { side: THREE.DoubleSide })); m.renderOrder = 5.2; m.frustumCulled = false; scene.add(m);
  const birds = []; let lift = 0;
  return {
    arrange(seed, wide, asleep = false) {                                                 // asleep: at night no bird is about
      const r = random(seed * 53 + 9), s = bay.source; birds.length = 0; const homes = [{ x: s.x - (wide ? 16 : 7), y: 9.5, z: s.z + 8, a: wide ? 17 : 10, b: 7, v: 0.13 }, { x: s.x + 1, y: 15, z: s.z - 2, a: 8, b: 6.5, v: -0.20 }];
      for (let i = 0; i < (asleep ? 0 : wide ? 22 : 15); i++) { const h = homes[i % 5 < 3 ? 0 : 1]; birds.push({ h, off: (r() - 0.5) * 0.75, side: (r() - 0.5) * 2.4, up: (r() - 0.5) * 1.8, ph: r() * TAU, size: 0.72 + 0.25 * r(), beat: r() * TAU, amp: 1, rate: 8 + 3 * r() }); } g.instanceCount = birds.length;
    },
    /** joy: 0..1, in the finish they climb round the tower. */
    move(t, dt, joy) {
      lift = damp(lift, joy, 0.6, dt); birds.forEach((b, i) => {
        const { h } = b, at = (u) => { const a = u * TAU, w = 1 - 0.35 * lift; return [lerp(h.x, bay.source.x, 0.8 * lift) + Math.cos(a) * (h.a * w + b.side), h.y + b.up + 1.6 * Math.sin(a * 2 + h.a) + lift * (3 + 3 * Math.sin(a + b.ph)), lerp(h.z, bay.source.z, 0.5 * lift) + Math.sin(a) * (h.b * w + b.side * 0.7)]; };
        const u = t * h.v * (0.18 + 0.10 * lift) * 1.6 + b.off * 0.35 + 0.01 * Math.sin(t * 0.5 + b.ph), d = 0.004 * Math.sign(h.v), [x, y, z] = at(u), [x2, y2, z2] = at(u + d), climb = (y2 - y) / 0.25; const glide = ease(0.5 + 0.5 * Math.sin(t * 0.7 + b.ph * 3)); b.amp = damp(b.amp, climb > -0.05 || glide < 0.45 ? 1 : 0.12, 3, dt); b.beat += dt * b.rate * (0.6 + 0.4 * b.amp);
        A.setXYZW(i, x + 0.15 * Math.sin(t * 1.3 + b.ph), y, z, b.size); B.setXYZW(i, Math.atan2(z2 - z, x2 - x), 0.45 * Math.sign(h.v), b.beat, b.amp);
      }); A.needsUpdate = B.needsUpdate = true;
    },
  };
}
