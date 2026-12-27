// The carp made of light: as large as an island, it swims under the water of the lagoon once, when the last puzzle of the night tide is solved. One flat picture on the water like the small ones
// (koi.js), but it only adds light, so islets, rafts and leaves stand dark in front of it.
import { clamp, ease } from './tools.js';

const SIZE = 12.5, SPEED = 13;                                                        // half its length in metres, and how fast it swims

export function makeGreatKoi({ THREE, G, mat, keep, scene, bay, fx, look }) {
  const COMMON = G.HILL_FRAG.split('\nvarying')[0], king = { value: new THREE.Vector4() }, more = { value: new THREE.Vector4() }, g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute([-1.25, 0, -0.62, -1.25, 0, 0.62, 1.05, 0, 0.62, 1.05, 0, -0.62], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const material = mat(`uniform vec4 uKing; varying vec2 vQ; varying vec3 vP; void main() { vQ = position.xz; float c = cos(uKing.z), s = sin(uKing.z); vP = vec3(uKing.x + (c * vQ.x - s * vQ.y) * uKing.w, .03, uKing.y + (s * vQ.x + c * vQ.y) * uKing.w); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
  `${COMMON}
    varying vec2 vQ; varying vec3 vP; uniform vec4 uKing2;      // beat of the tail, light, how much it bends, how deep
    float blob(vec2 p, vec2 r) { return 1. - length(p / r); }
    void main() {
      if (uClip > -1.) discard; vec2 q = vQ; float back = clamp(.66 - q.x, 0., 2.); q.y += (.075 * sin(uKing2.x - q.x * 2.4) + uKing2.z * back * .16) * back; float x = q.x, y = abs(q.y), t = uTime;
      float w = x > .24 ? .195 * sqrt(max(1. - pow((x - .24) / .50, 2.), 0.)) : .195 * mix(.18, 1., smoothstep(-.66, .20, x)), body = smoothstep(-.012, .030, w - y) * step(-.62, x) * step(x, .74), round_ = clamp(1. - y / max(w, .02), 0., 1.);
      float silk = .55 + .45 * sin(y * 70. - x * 16. + sin(x * 9. + t * 1.7) * 1.4), ta = atan(q.y, -(x + .42)), tr = length(vec2(x + .42, q.y)), tl = max(.66 * (1. - .42 * exp(-ta * ta * 14.)) * (1. - smoothstep(.40, .98, abs(ta))) + .012 * sin(ta * 23. + t), .002), tail = smoothstep(tl, tl * .30, tr) * smoothstep(.02, .14, tr) * step(x, -.40) * smoothstep(-1.24, -1.02, vQ.x) * smoothstep(.61, .46, abs(vQ.y)), rays = .5 + .5 * sin(ta * 30. + sin(tr * 8. - t * 2.) * 1.1), fins = max(smoothstep(0., .5, blob(vec2(x - .20 + y * .85, y - .27), vec2(.13, .20))), .7 * smoothstep(0., .5, blob(vec2(x + .24 + y * .7, y - .17), vec2(.085, .11))));
      vec2 sc = vec2(x * 30. + mod(floor(q.y * 30.), 2.) * .5, q.y * 30.), cell = fract(sc) - .5; float scale = smoothstep(.62, .30, length(cell + vec2(.25, 0.))) * smoothstep(.74, .30, x) * smoothstep(-.60, -.2, x), n = texture2D(uNoise, q * vec2(.42, .6) + .17).r * .7 + texture2D(uNoise, q * vec2(1.1, 1.4) + .5).g * .3, spot = smoothstep(.50, .57, n + .08 * smoothstep(.1, .6, x));
      float pulse = .75 + .25 * sin(t * 2.1 - x * 5.), rim = exp(-pow((w - y) / .020, 2.)) * step(-.60, x) * step(x, .74), spine = exp(-pow(q.y / .012, 2.)) * smoothstep(-.6, -.2, x) * smoothstep(.62, .2, x), eye = smoothstep(.020, .010, length(vec2(x - .60, y - .085)));
      vec3 gold = vec3(1., .60, .20), rose = vec3(1., .34, .42), c = mix(VEIN * vec3(.7, .95, 1.1), mix(gold, rose, .25), spot) * body * (.12 + .34 * round_ + .55 * scale * pulse) + VEIN * rim * .85 + vec3(.9, 1., .95) * spine * .8 + vec3(1., .95, .8) * eye * 1.6;
      c += mix(VEIN, vec3(.55, .75, 1.3), .35) * (tail * (.26 + .26 * rays) + fins * (.16 + .45 * silk)) * (1. - body) * .8; float halo = exp(-length(vec2(x * .55, q.y * 1.9)) * 4.2) * smoothstep(1.25, .7, abs(vQ.x)) * smoothstep(.62, .3, abs(vQ.y)); c += VEIN * halo * .26;
      float ripple = .72 + .56 * texture2D(uNoise, vP.xz * .16 + t * vec2(.03, .05)).r, d = length(vP - cameraPosition); gl_FragColor = vec4(c * ripple * uKing2.y * exp(-max(d - 60., 0.) * .012), 1.);
    }`, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }); material.uniforms.uKing = king; material.uniforms.uKing2 = more;
  const m = new THREE.Mesh(g, material); m.renderOrder = 5.9; m.frustumCulled = false; m.visible = false; scene.add(m); let way = null, done = 0, head = 0, beat = 0, bend = 0, light = 0;

  return {
    get at() { return king.value; }, get out() { return light > 0.02; },
    /** Which way it takes through this bay: out from under the sleeping flower, once through all the islets, and home again, where it circles for good. */
    begin() {
      const { x, z, size } = bay.lagoon.giant, wide = bay.lay.kind === 'wide', turn = wide ? [[14, -37], [23, -15], [15, 4], [2, 9.5], [-12, 6], [-22, -9], [-15, -40]] : [[8, -35], [11, -15], [9, 4], [2, 11.5], [-6.5, 10], [-13, -3], [-11, -34]], home = Array.from({ length: 13 }, (_, i) => { const a = -2.4 + i * Math.PI / 6 * -1; return [x + Math.cos(a) * size * 2.1, z + size * 0.6 + Math.sin(a) * size * 1.5]; });
      way = new THREE.CatmullRomCurve3([[x + 2, z + size * 0.8], ...turn, ...home].map(([a, b]) => new THREE.Vector3(a, 0, b)), false, 'centripetal'); way.arcLengthDivisions = 400; done = 0; light = 0; head = Math.atan2(turn[0][1] - z, turn[0][0] - x);
    },
    stop() { way = null; },
    /** on: is it there? Returns how far on its way it is, 0 to 1. */
    move(t, dt, on) {
      light = clamp(light + (on && way ? dt / 1.4 : -dt / 0.7)); m.visible = light > 0.01; if (!m.visible || !way) return 0; const l = way.getLength(), loop = 0.80; let u = done / l; if (u > 0.985) { done = l * loop; u = loop; } done += dt * SPEED * (u > loop - 0.08 ? 0.55 : 1);
      const p = way.getPointAt(Math.min(1, u)), d = way.getTangentAt(Math.min(1, u)), want = Math.atan2(d.z, d.x), by = Math.atan2(Math.sin(want - head), Math.cos(want - head)); head += by * (1 - Math.exp(-4 * dt)); bend += (-by * 1.5 - bend) * (1 - Math.exp(-3 * dt)); beat += dt * 3.4;
      king.value.set(p.x, p.z, head, SIZE); more.value.set(beat, ease(light) * 0.88, bend, 0); fx.spot(p.x, p.z, 9, 0.10 * light); fx.glow(p.x, p.z, 13, look.vein, 0.55 * light); return u;
    },
  };
}
