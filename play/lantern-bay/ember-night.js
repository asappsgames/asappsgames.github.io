// The night tide of Ember isle: the lava stands high, a hot wind drives embers over the sand, lightning lives in the smoke of the mountain.
// It ends with warm rain, and where the rain falls the lava turns into coloured glass: first round the lighthouse, then the whole isle, at last the mountain itself.
import { FLARE, MIST, MOTE, SOFT } from './fx.js';
import { ADD } from './painter.js';
import { TAU, clamp, damp, ease, lerp, lin, random } from './tools.js';

const EMBERS = 420, RAIN = 640, PANES = [lin('#58d7c8'), lin('#ffb04a'), lin('#b98af0'), lin('#ff7f97'), lin('#7fb4ff')], STEAM = [0.16, 0.17, 0.21], BOLT = [0.62, 0.50, 1.0];
/** The sky when the rain has gone. */
const CLEAR = { uHaze: [0.034, 0.066, 0.096], uMid: [0.013, 0.030, 0.080], uTop: [0.006, 0.010, 0.046] };

export function emberNight({ THREE, painter, fx, bay, mesh, mat, keep, peak }, hear) {
  const { U, quad } = painter, V4 = THREE.Vector4; Object.assign(U, { uFlood: { value: 0 }, uGlass: { value: new V4(0, 0, 0, 0) }, uMoonOpen: { value: 0 }, uSpark: { value: new V4(0, 0, 0, 0) }, uGust: { value: new V4(0, 0, 0, 0) }, uPanes: { value: null } });
  // the glass: 16 by 16 panes of uneven shape between strips of lead, worked out once and repeated. a: a number of its own for every pane
  const tile = keep(painter.rt(512, 512, { type: THREE.UnsignedByteType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 })); U.uPanes.value = tile.texture;
  const cut = keep(painter.screen(`float roll(vec2 p) { p = mod(p, 16.); return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
    void main() { vec2 q = vUv * 16., i = floor(q), f = fract(q), id = i; float a = 9., b = 9.; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(float(x), float(y)), o = vec2(roll(i + g), roll(i + g + 7.)) * .86 + .07; float d = length(g + o - f); if (d < a) { b = a; a = d; id = i + g; } else b = min(b, d); }
      float h = roll(id + 3.) * 5.; vec3 c = h < 1. ? vec3(.055, .72, .60) : h < 2. ? vec3(1., .46, .065) : h < 3. ? vec3(.42, .20, .92) : h < 4. ? vec3(1., .16, .27) : vec3(.12, .36, 1.); gl_FragColor = vec4(sqrt(c * smoothstep(.035, .10, b - a) * (.22 + 1.25 * exp(-a * 2.6)) / 1.6), roll(id + 5.)); }`, {})); let baked = false;
  // uGlass: where the glass began (x, z), how far it has come, how strongly. uSpark: lightning in the smoke: which one, how high it reaches, how bright. uGust: embers, rain, the clock of the wind
  const field = (n, vert, look, seed) => { const g = keep(new THREE.InstancedBufferGeometry()), r = random(seed); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('aDrop', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, r), 4)); const m = mesh(g, mat(vert, look, { ...ADD(THREE), side: THREE.DoubleSide }), 13); m.visible = false; return { m, g, n }; };
  const HEAD = 'uniform float uTime; uniform vec4 uMap, uGust; uniform sampler2D uLight; attribute vec4 aDrop; varying vec2 vQ; varying vec3 vC;\n', SHOW = 'varying vec2 vQ; varying vec3 vC; void main() { gl_FragColor = vec4(vC * (1. - abs(vQ.x)) * (1. - vQ.y * vQ.y), 1.); }', PUT = 'gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }';
  const embers = field(EMBERS, HEAD + `void main() { vec3 box = vec3(52., 13., 46.); vec3 p = aDrop.xyz; float fast = .7 + .8 * aDrop.w; p.x = fract(p.x + uGust.z * fast * .11); p.y = fract(p.y + uGust.z * .012 * fast + .06 * sin(uTime * (1. + aDrop.w) + aDrop.x * 40.)); vec3 mid = vec3(cameraPosition.x, box.y * .5 + .2, cameraPosition.z - 26.); float low = p.y; p = mid + (p - .5) * box; p.z += sin(uTime * .8 + aDrop.y * 30.) * .5;
    vec3 along = normalize(vec3(1., .16 * cos(uTime * (1. + aDrop.w) + aDrop.x * 40.), .10)), side = normalize(cross(along, cameraPosition - p)); float far = length(cameraPosition - p), glow = .55 + .45 * sin(uTime * (7. + 9. * aDrop.w) + aDrop.y * 60.);
    vQ = position.xy; vC = mix(vec3(1., .20, .035), vec3(1., .50, .13), aDrop.x) * glow * step(aDrop.w, uGust.x) * (1. - low * .7) * 1.25; p += along * position.y * (.10 + .34 * uGust.x) + side * position.x * max(.018, far * .00075); ` + PUT, SHOW, 5);
  const rain = field(RAIN, HEAD + `void main() { vec3 box = vec3(46., 24., 42.); vec3 p = aDrop.xyz; float fast = 1. + .35 * aDrop.w; p.y = fract(p.y - uTime * .85 * fast); vec3 mid = vec3(cameraPosition.x, 11., cameraPosition.z - 25.); p = mid + (p - .5) * box; vec3 along = vec3(.05, -1., 0.), side = normalize(cross(along, cameraPosition - p)); float far = length(cameraPosition - p); vec4 l = texture2D(uLight, (p.xz - uMap.xy) / uMap.zw);
    vQ = position.xy; vC = (vec3(.44, .50, .62) + l.rgb * 1.7 + vec3(1., .6, .3) * l.a * .7) * step(aDrop.w, uGust.y) * .17; p += along * position.y * .70 + side * position.x * max(.010, far * .00045); ` + PUT, SHOW, 6);
  let rnd = random(1), force = 0, on = false, wait = 6, bolt = -1, at = [0, 0], ripple = 0; const steam = [], show = { t: -1, full: false, x: 0, z: 0 };

  /** Clouds of steam that rise where glass is being made. */
  function puff(x, z, size, up = 1) { if (steam.length < 10 + 22 * painter.tier.motes) steam.push({ x, z, y: 0.2, size, up, age: 0, life: 2.2 + rnd() * 1.8, ph: rnd() }); }
  function drift(dt) { for (let i = steam.length - 1; i >= 0; i--) { const p = steam[i]; p.age += dt; const k = p.age / p.life; if (k > 1) { steam[i] = steam.at(-1); steam.pop(); continue; } p.y += p.up * dt * (1 - k * 0.6); p.x += 0.25 * dt; fx.sprite(p.x, p.y, p.z, p.size * (0.6 + 1.5 * k), STEAM, 0.75 * ease(k * 5) * (1 - k) ** 1.4, MIST, p.ph); } }

  /** The rain and the glass. Everything that belongs to the finish; t in seconds since the last lamp. */
  function glaze(dt) {
    const { t, full } = show, g = U.uGlass.value; g.x = show.x; g.y = show.z; g.w = 1; const was = g.z; g.z = full ? (t < 2.6 ? 0 : Math.min(320, 2 + 5.2 * (t - 2.6) ** 1.75)) : 9.5 * ease((t - 0.8) / 4.5);
    U.uGust.value.y = full ? 0.9 * ease((t - 1.2) / 1.6) * (1 - ease((t - 10.5) / 3.5)) : 0; const wet = U.uGust.value.y, passed = (when) => t >= when && t - dt < when;
    if (passed(1.0)) hear.play('glaze', { volume: full ? 0.55 : 0.30, delay: full ? 1.4 : 0, rate: full ? 1 : 1.2 }); hear.loop?.('drizzle', 0.5 * wet);
    if (g.z < 70 && g.z > was) for (let i = 0; i < 2; i++) { const a = rnd() * TAU, x = g.x + Math.cos(a) * g.z, z = g.y + Math.sin(a) * g.z; if (z > -52 && z < 16 && Math.abs(x) < 34) { if (rnd() < 0.6) puff(x, z, 0.8 + rnd() * 0.8); fx.spark(x, 0.15, z, (rnd() - 0.5) * 0.8, 1 + rnd() * 1.6, (rnd() - 0.5) * 0.8, 0.7 + rnd() * 0.6, 0.07, PANES[i * 2 + (rnd() < 0.5 ? 1 : 0)], 1.6); } }
    if (!full) return;
    if ((ripple -= dt * wet * 26) < 0) { ripple = 1; const w = bay.lay.plan.water, p = w[Math.floor(rnd() * w.length)], q = w[Math.floor(rnd() * w.length)], k = rnd(); fx.ripple(lerp(p[0], q[0], k), lerp(p[1], q[1], k), 0.20, 0.02, 0.8, 1.1); }
    // the mountain lets the fire go; its crater is a bowl of glass with a light in it
    const cold = ease((t - 7.5) / 3), top = 0.65 + 0.35 * Math.sin(t * 0.9), c = PANES[Math.floor(t * 0.22) % 5], d = PANES[(Math.floor(t * 0.22) + 1) % 5], k = ease((t * 0.22) % 1); fx.sprite(peak.x, peak.y + 1, peak.z, 24, c.map((v, i) => lerp(v, d[i], k)), 0.26 * cold * top, SOFT); fx.sprite(peak.x, peak.y + 3, peak.z, 40, [0.7, 0.9, 1], 0.12 * cold, FLARE, 0.01);
    if (t > 7.5 && t < 11.5 && rnd() < 0.5) { const a = rnd() * TAU, r = 6 + rnd() * 26; fx.sprite(peak.x + Math.cos(a) * r, peak.y - r * 0.8, peak.z + Math.abs(Math.sin(a)) * r, 3, [1, 1, 1], 0.9 * rnd(), FLARE, rnd() * 0.9); }
    const open = ease((t - 10) / 8); U.uMoonOpen.value = open; for (const n in CLEAR) bay.sky[n] = bay.sky0[n].map((v, i) => lerp(v, CLEAR[n][i], ease((t - 6.5) / 8)));
  }

  return {
    show, get on() { return on; }, get force() { return force; },
    arrange(level, night) { rnd = random((level.seed || 1) * 29 + 3); on = level.mood === 'flood'; if (on && !baked) { painter.pass(cut, tile); painter.renderer.setRenderTarget(null); baked = true; } force = on ? 0.35 + 0.65 * Math.max(0, Math.sin(Math.PI * Math.min(1, night * 1.04))) ** 0.8 : 0; if (!on) this.rest(); wait = 3 + rnd() * 5; },
    /** Back to fire: the glass melts again (move). */
    rest() { show.t = -1; U.uGlass.value.z = Math.min(U.uGlass.value.z, 60); },
    begin(full) { Object.assign(show, { t: 0, full }); const { lamps, source } = bay; show.x = full ? source.x : lamps.reduce((s, l) => s + l.x, 0) / lamps.length; show.z = full ? source.z + 4 : lamps.reduce((s, l) => s + l.z, 0) / lamps.length; },
    /** How hot the rivers run now, beside what the kit wants. */
    get heat() { return show.t >= 0 && show.full ? lerp(1.35, 0.12, ease((show.t - 6.5) / 4)) : 1 + 0.45 * force; },
    move(t, dt) {
      const calm = show.t >= 0 && show.full ? 1 - ease(show.t / 2.5) : 1, g = U.uGust.value, want = force * calm; U.uFlood.value = damp(U.uFlood.value, on ? 0.35 + 0.65 * force : 0, 1.2, dt); g.x = damp(g.x, want, 1.4, dt); g.z += dt * (0.6 + 1.5 * g.x);
      embers.m.visible = g.x > 0.01; embers.g.instanceCount = Math.round(EMBERS * Math.min(1, 0.5 * painter.tier.motes)); rain.m.visible = g.y > 0.01; rain.g.instanceCount = Math.round(RAIN * Math.min(1, 0.5 * painter.tier.motes)); hear.loop?.('hotwind', on ? 0.30 * g.x : 0);
      // lightning in the smoke: two or three strokes, then a long quiet
      if (on && calm > 0.9 && (wait -= dt * force) < 0) { wait = 6 + rnd() * 9; bolt = 0; at = [rnd(), 0.10 + rnd() * 0.16]; hear.play('static', { volume: 0.18 + 0.16 * force, rate: 0.85 + rnd() * 0.3, delay: 1.2 + rnd() * 1.2, pan: -0.4 + 0.3 * rnd() }); }
      let k = 0; if (bolt >= 0) { bolt += dt; k = Math.max(ease(bolt / 0.05) * (1 - ease((bolt - 0.06) / 0.16)), 0.8 * ease((bolt - 0.24) / 0.05) * (1 - ease((bolt - 0.30) / 0.14)), 0.5 * ease((bolt - 0.52) / 0.05) * (1 - ease((bolt - 0.58) / 0.5))); if (bolt > 1.2) bolt = -1; } U.uSpark.value.set(at[0], at[1], k, 0); if (k > 0.05) fx.sprite(peak.x + 6, peak.y + 10, peak.z, 42, BOLT, 0.30 * k, SOFT);
      if (show.t >= 0) { show.t += dt; glaze(dt); } else { const q = U.uGlass.value; if (q.w) { q.z -= dt * (8 + q.z); if (q.z <= 0) q.set(0, 0, 0, 0); } g.y = damp(g.y, 0, 2, dt); U.uMoonOpen.value = damp(U.uMoonOpen.value, 0, 2, dt); } drift(dt);
    },
  };
}
