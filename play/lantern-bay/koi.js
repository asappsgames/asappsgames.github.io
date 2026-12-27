// Koi that swim just under the water of the lagoon. Each one is a flat picture on the surface, drawn by the shader: a bending body, patches of red and gold, fins like wet silk.
// They keep to open water, turn slowly, and shine where a beam falls on them.
import { TAU, random } from './tools.js';

const MOST = 14;

export function makeKoi({ THREE, G, mat, keep, live, scene, bay, fx, painter, hear }) {
  const COMMON = G.HILL_FRAG.split('\nvarying')[0], g = keep(new THREE.InstancedBufferGeometry()), at = live(MOST, 4), look = live(MOST, 4);
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1.15, 0, -0.5, -1.15, 0, 0.5, 1.05, 0, 0.5, 1.05, 0, -0.5], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iAt', at); g.setAttribute('iLook', look); g.instanceCount = 0;
  const m = new THREE.Mesh(g, mat(`attribute vec4 iAt, iLook; varying vec2 vQ; varying vec3 vP; varying vec4 vK;
    void main() { vQ = position.xz; vK = iLook; float c = cos(iAt.z), s = sin(iAt.z); vP = vec3(iAt.x + (c * vQ.x - s * vQ.y) * iAt.w, .035, iAt.y + (s * vQ.x + c * vQ.y) * iAt.w); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
  `${COMMON}
    varying vec2 vQ; varying vec3 vP; varying vec4 vK;     // vK: a number of its own, colour, how deep, beat of the tail
    float blob(vec2 p, vec2 r) { return 1. - length(p / r); }
    void main() {
      if (uClip > -1.) discard; vec2 q = vQ; float back = clamp(.62 - q.x, 0., 2.); q.y += .070 * sin(vK.w - q.x * 2.6) * back + .018 * sin(vK.w); float x = q.x, y = abs(q.y);
      float w = x > .24 ? .195 * sqrt(max(1. - pow((x - .24) / .50, 2.), 0.)) : .195 * mix(.20, 1., smoothstep(-.66, .20, x)), body = smoothstep(-.004, .022, w - y) * step(-.62, x) * step(x, .74);
      float tail = smoothstep(.0, .05, (-.50 - x) * .62 + .02 - y) * smoothstep(-1.12, -.92, x + .55 * y) * step(x, -.46), fins = smoothstep(0., .25, blob(vec2(x - .22 + y * .75, y - .235), vec2(.105, .135))) + .7 * smoothstep(0., .25, blob(vec2(x + .22 + y * .6, y - .15), vec2(.07, .085)));
      float n = texture2D(uNoise, vec2(q.x * .34, q.y * .5) + vK.x).r * .7 + texture2D(uNoise, vec2(q.x * .9, q.y * 1.1) + vK.x * 3.).g * .3, patch_ = smoothstep(.50, .56, n + .10 * smoothstep(.2, .7, x)), ink = smoothstep(.66, .70, texture2D(uNoise, q * vec2(.6, .8) + vK.x * 5.).b);
      vec3 white = vec3(.98, .90, .86), red = mix(vec3(1., .20, .045), vec3(1., .50, .06), step(.5, vK.y)), c = mix(white, red, patch_ * step(vK.y, .85)); c = mix(c, vec3(1., .62, .12), step(.85, vK.y)); c = mix(c, vec3(.05, .04, .09), ink * step(.3, vK.y) * step(vK.y, .7));
      c *= .62 + .50 * smoothstep(.0, 1., 1. - y / max(w, .02)) * body; c *= 1. - .5 * smoothstep(.02, .0, length(vec2(x - .60, y - .070)) - .012);                                     // rounded back, two eyes
      vec4 lm = lightAt(vP.xz); vec3 L = mix(vec3(.46, .36, .52), vec3(.26, .22, .40), uDusk) + (lm.rgb * .9 + vec3(1., .55, .36) * lm.a * .5) / (1. + .6 * luma(lm.rgb)); float a = max(body * .86, max(tail, min(fins, 1.)) * .40) * vK.z;
      c = mix(c * L, vec3(.012, .050, .085), .22 + .20 * (1. - vK.z)); c = air(c, vP, .4); gl_FragColor = vec4(c * a, a);
    }`, { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); m.renderOrder = 5.8; m.frustumCulled = false; scene.add(m); const fish = [];

  return {
    mesh: m,
    /** free(x, z, d): is there open water within d of this place? */
    arrange(seed, free) {
      const r = random(seed * 71 + 3), { things } = bay.lay, mx = things.reduce((s, t) => s + t.x, 0) / things.length; fish.length = 0; const cut = bay.lay.kind === 'wide' ? 5 : 4;
      for (let k = 0; k < 500 && fish.length < MOST; k++) { const x = mx + (r() - 0.5) * (bay.lay.kind === 'wide' ? 38 : 17), z = -24 + r() * 38; if (!free(x, z, 2.6) || fish.some((f) => Math.hypot(f.cx - x, f.cz - z) < cut)) continue; for (let i = 0; i < (r() < 0.4 ? 2 : 1) && fish.length < MOST; i++) fish.push({ cx: x + i * 0.5, cz: z + i * 0.4, a: 1.1 + r() * 0.8, b: 0.9 + r() * 0.7, p: r() * TAU, q: r() * TAU, v: (0.16 + r() * 0.12) * (r() < 0.5 ? -1 : 1), size: 0.78 + r() * 0.40, own: r() * 7, hue: r(), deep: 0.72 + r() * 0.28, beat: r() * TAU, x, z, head: 0, next: 2 + r() * 9 }); }
    },
    move(t, dt) {
      const n = Math.min(fish.length, painter.tier.motes < 0.8 ? 5 : painter.tier.motes > 1.2 ? MOST : 9), up = bay.up; g.instanceCount = up < 0.5 ? 0 : n;
      for (let i = 0; i < n; i++) {
        const f = fish[i], a = t * f.v; const x = f.cx + Math.cos(a + f.p) * f.a + Math.sin(a * 0.43 + f.q) * 0.55, z = f.cz + Math.sin(a * 1.13 + f.p) * f.b + Math.cos(a * 0.37 + f.q) * 0.5, dx = x - f.x, dz = z - f.z, d = Math.hypot(dx, dz); if (d > 1e-5) f.head = Math.atan2(dz, dx); f.x = x; f.z = z;
        f.beat += dt * (2.2 + Math.min(d / Math.max(dt, 1e-4), 1) * 7); f.next -= dt; if (f.next < 0) { f.next = 7 + 9 * ((f.own * 13.7 + t) % 1); fx.ripple(x + Math.cos(f.head) * 0.6 * f.size, z + Math.sin(f.head) * 0.6 * f.size, 0.16, 0.04, 0.7, 2.4); if (i % 3 === 0) hear?.play('koi', { volume: 0.10, rate: 0.9 + 0.3 * (f.own % 1), pan: hear.pan(x, 0, z) }); }
        at.setXYZW(i, x, z, f.head, f.size); look.setXYZW(i, f.own, f.hue, f.deep * Math.min(1, up * 2 - 1), f.beat);
      }
      at.needsUpdate = look.needsUpdate = true;
    },
  };
}
