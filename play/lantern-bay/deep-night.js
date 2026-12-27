// The night tide of the sunken city (chapter deep-night): a strong current comes and goes, and whatever it touches lights up. In the sand lie eggs that glow, more of them with every puzzle.
// After the last one they hatch: over a hundred small turtles dig themselves out all over the town and climb round the pearl towards the moon, while the one they belong to opens her eye and watches.
import { TAU, clamp, damp, ease, lerp, random } from './tools.js';

/** How strong the current is in d21 to d40: it swells, falls asleep, and comes back stronger. */
const FORCE = [0.25, 0.40, 0.55, 0.65, 0.50, 0.30, 0.20, 0.35, 0.55, 0.70, 0.80, 0.60, 0.40, 0.25, 0.35, 0.55, 0.75, 0.90, 1.0, 0.85];
const LITTLE = 130, EGGS = 40;

export const nightShaders = (COMMON) => {
  // the way of a small turtle: out of the sand, over to the tower, and up round it in a wide spiral. a: how long it has been on its way
  const WAY = /* glsl */`
attribute vec4 iS, iT;           // iS: where its egg lay (x, z), when it sets off, where in the ring. iT: how wide its ring, how fast, how high it starts, size
uniform float uHatch;
vec3 way(float a) {
  float dig = smoothstep(0., 1.5, a), go = smoothstep(1.2, 5.4, a), th = iS.w + a * (.34 + .22 * iT.y), near = step(iT.x, 0.), h = mix(2.6, 8.5, near) + mod(iT.z * 27. + a * (.75 + .5 * iT.y), mix(27., 15., near)), r = abs(iT.x) * (1.12 - .018 * h); vec2 mid = mix(uPearl.xz, vec2(uPearl.x * .25, -15.), near);        // some swim in a wide ring over the town instead, nearer to us
  vec3 from = vec3(iS.x + sin(a * 1.7 + iS.w) * .5 * dig, -.45 + 2.2 * dig + a * .22, iS.y + cos(a * 1.3 + iS.w) * .5 * dig), ring = vec3(mid.x + cos(th) * r, h, mid.y + sin(th) * r * mix(1., .8, near));
  return mix(from, ring, go) + vec3(sin(a * .9 + iS.w * 3.), .6 * sin(a * 1.1 + iS.w * 5.), cos(a * .8 + iS.w * 2.)) * .35;
}
float seen(float a, vec3 p) { float go = smoothstep(1.2, 5.4, a), near = step(iT.x, 0.); return step(0., a) * mix(1., mix(smoothstep(2.6, 5., p.y) * smoothstep(29.6, 25., p.y), smoothstep(8.3, 10., p.y) * smoothstep(23.6, 21., p.y), near), go); }
`;
  return {
    LITTLE_VERT: COMMON + WAY + /* glsl */`
attribute vec4 aCol, aMat; varying vec3 vN, vP, vO; varying vec3 vC; varying float vSeen;
void main() {
  float a = uHatch - iS.z, ph = iS.w * 9., s; vec3 q = way(a), dir = way(a + .08) - q; dir = normalize(dir + vec3(1e-4, 0., 0.)); s = iT.w * smoothstep(0., .5, a); vSeen = seen(a, q);
  vec3 p = position, n = normal; float out_ = max(abs(p.z) - .24, 0.), front = step(0., p.x), beat = sin(uTime * (7.5 + 2. * iT.y) + ph - front * .3) * mix(-.35, .95, front); p.y += out_ * beat; p.x -= out_ * abs(beat) * .22 * front; n.z -= sign(p.z) * beat * step(.24, abs(p.z)) * .5;
  vec3 z = normalize(cross(dir, vec3(0., 1., 0.))), y = cross(z, dir); float roll = .35 * sin(uTime * .8 + ph) + .25; vec3 z2 = z * cos(roll) + y * sin(roll), y2 = y * cos(roll) - z * sin(roll); mat3 m = mat3(dir, y2, z2);
  vP = q + m * p * s * vSeen; vN = m * n; vO = position; vC = aCol.rgb; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`,
    LITTLE_FRAG: COMMON + /* glsl */`
varying vec3 vN, vP, vO; varying vec3 vC; varying float vSeen;
void main() {
  vec3 N = unit(vN), V = normalize(cameraPosition - vP); if (dot(N, V) < 0.) N = -N; vec3 alb = pow(vC, vec3(2.2)); vec4 l = lightAt(vP.xz); vec3 near = l.rgb * .5 + PEARL * l.a * .3; near /= 1. + luma(near); { vec3 d = uPearl - vP; near += PEARL * uPearlK * 1.1 * max(dot(N, normalize(d)) + .35, 0.) / (1. + dot(d, d) * .016); }
  vec2 h = vO.xz * 5.2; vec2 g = abs(fract(vec2(h.x + .5 * step(1., mod(h.y, 2.)), h.y)) - .5); float back = smoothstep(.04, .10, vO.y) * step(abs(vO.z), .30), seam = back * smoothstep(.36, .47, max(g.x, g.y));
  vec3 c = alb * (HAZE + MID * .8 + SUN * (.5 + .9 * max(N.y, 0.)) + near) + vec3(.16, 1., .74) * (seam * .85 + .03 + .42 * graze(N, V, 2.2)); gl_FragColor = vec4(mix(c * 1.35, air(c, vP, 0.), .42), 1.);
}`,
    HALO_VERT: COMMON + WAY + /* glsl */`
varying vec2 vQ; varying float vK;
void main() { float a = uHatch - iS.z; vec3 q = way(a); vK = seen(a, q) * smoothstep(0., .6, a) * (.75 + .25 * sin(uTime * 3. + iS.w * 7.)); vQ = position.xy; vec4 v = viewMatrix * vec4(q, 1.); v.xy += position.xy * iT.w * 1.9 * step(.001, vK); gl_Position = projectionMatrix * v; }`,
    HALO_FRAG: COMMON + /* glsl */`varying vec2 vQ; varying float vK; void main() { float r = length(vQ); if (r > 1.) discard; gl_FragColor = vec4(vec3(.10, .80, .62) * pow(1. - r, 2.2) * .115 * vK, 1.); }`,
    EGG_VERT: COMMON + /* glsl */`
attribute vec2 aInst; varying vec3 vN, vP; varying vec2 vInst; varying float vPh;
void main() { vec4 w = instanceMatrix * vec4(position, 1.); vP = w.xyz; vN = normalize(mat3(instanceMatrix) * normal); vInst = aInst; vPh = fract(instanceMatrix[3].x * .73 + instanceMatrix[3].z * .37); gl_Position = projectionMatrix * viewMatrix * w; }`,
    // Pale shell with light inside. When it glows one sees somebody small in it.
    EGG_FRAG: COMMON + /* glsl */`
varying vec3 vN, vP; varying vec2 vInst; varying float vPh;       // vInst: how bright, how far it has opened
void main() {
  vec3 N = unit(vN), V = normalize(cameraPosition - vP), side = normalize(vec3(V.z, 0., -V.x)), up = cross(V, side); float nv = clamp(dot(N, V), 0., 1.), k = vInst.x, a = uTime * .5 + vPh * 6.28; vec2 u = vec2(dot(N, side), dot(N, up)), q = mat2(cos(a), -sin(a), sin(a), cos(a)) * u; q.y = abs(q.y);
  float body = smoothstep(.42, .30, length(q * vec2(.85, 1.15))), head = smoothstep(.17, .10, length(q - vec2(.50, 0.))), arm = smoothstep(.12, .05, abs(q.y - .34 - .5 * (.18 - q.x)) ) * smoothstep(.62, .45, q.y) * step(abs(q.x - .10), .24), kid = max(body, max(head, arm)) * smoothstep(.25, .8, k);
  vec4 l = lightAt(vP.xz); vec3 near = l.rgb * .6 + PEARL * l.a * .4; near /= 1. + luma(near); float spots = texture2D(uNoise, N.xy * .6 + vPh).g;
  float speck = smoothstep(.56, .66, texture2D(uNoise, vec2(atan(N.x, N.z) * .55, N.y * .7) + vPh * 2.).b), low = smoothstep(-.35, .55, N.y); vec3 r = reflect(-V, N);
  vec3 c = mix(vec3(.86, .80, .68), vec3(.50, .42, .34), speck * .55) * (.85 + .25 * spots) * (HAZE * .8 + MID * .55 + vec3(.012, .012, .010) + SUN * (.25 + 1.25 * max(N.y, 0.)) + near) * mix(.42, 1., low);
  c += vec3(.12, 1., .72) * k * (.10 + 1.05 * pow(nv, 1.7)) * (1. - .86 * kid) * mix(.55, 1., low) + vec3(.55, 1., .85) * k * k * pow(nv, 6.) * .35 * (1. - kid) + skyBase(vec3(r.x, abs(r.y), r.z)) * (.10 + .8 * graze(N, V, 3.)) + (TOP * 1.5 + .25) * pow(max(dot(N, normalize(vec3(-.35, .80, .50))), 0.), 40.); float crack = smoothstep(.045, .0, abs(texture2D(uNoise, N.xz * .42 + vPh * 3.).b - .5)) * vInst.y; c += vec3(.7, 1., .8) * crack * 2.2;
  gl_FragColor = vec4(air(c, vP, 0.), 1.);
}`,
  };
};

/** api: from place.js. free(x, z, r): is there open sand? -> { arrange(level), move(t, dt), rest(), want } */
export function makeNight(api, hear) {
  const { THREE, painter, bay, fx, mat, mesh, live, keep, geometry, models, many, G, survey } = api, { U, quad } = painter, rnd = random(97); Object.assign(U, { uGale: { value: 0 }, uDrift: { value: new THREE.Vector2() }, uHatch: { value: -1 } });
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler();
  const shell = keep(new THREE.SphereGeometry(0.42, 18, 14)); shell.setAttribute('aInst', live(EGGS, 2)); const eggs = many(shell, mat(G.EGG_VERT, G.EGG_FRAG), EGGS); let nest = [];
  const g = (() => { const d = models.little; if (!d) return null; const o = keep(new THREE.InstancedBufferGeometry()); o.setAttribute('position', new THREE.BufferAttribute(d.position, 3)); o.setAttribute('normal', new THREE.BufferAttribute(d.normal, 4, true)); o.setAttribute('aCol', new THREE.BufferAttribute(d.color, 4, true)); o.setIndex(new THREE.BufferAttribute(d.index, 1)); return o; })(), h = keep(new THREE.InstancedBufferGeometry()); h.index = quad.index; h.setAttribute('position', quad.attributes.position);
  const iS = live(LITTLE, 4), iT = live(LITTLE, 4); for (const o of [g, h]) if (o) { o.setAttribute('iS', iS); o.setAttribute('iT', iT); o.instanceCount = LITTLE; }
  const little = g ? mesh(g, mat(G.LITTLE_VERT, G.LITTLE_FRAG, { side: THREE.DoubleSide }), 5) : null, halo = mesh(h, mat(G.HALO_VERT, G.HALO_FRAG, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide }), 11.4); if (little) little.visible = false; halo.visible = false;
  let force = 0, on = false, pulse = 0; const night = {
    want: { hush: 0, hatch: -1 }, get on() { return on; }, get force() { return force; },
    rest() { night.want.hush = 0; night.want.hatch = -1; U.uHatch.value = -1; },
    arrange(level) {
      on = level.mood === 'tide'; const n = +(/^d(\d+)$/.exec(level.id)?.[1] ?? 30) - 21; force = on ? FORCE[n] ?? 0.5 : 0; night.rest(); nest = []; if (!on) { eggs.count = 0; return; }
      // nests in free sand: a few eggs close together, half buried; more of them as the night goes on
      const { lay } = bay, land = survey(lay.shape), r = random((level.seed || 1) * 53 + n), wide = lay.kind === 'wide', water = lay.plan.water, xs = water.map((p) => p[0]), zs = water.map((p) => p[1]), open = (x, z, k) => land.near(x, z, k) < -0.3 && bay.things.every((t) => Math.hypot(t.x - x, t.z - z) > 1.9 * t.size + k) && bay.extras.every((e) => Math.hypot(e.x - x, e.z - z) > (e.r || 1) * 0.8 + k * 0.6);
      for (let k = 0, left = 2 + Math.floor(clamp(n, 0, 19) / 19 * (wide ? 7 : 5)); k < 400 && left && nest.length < EGGS - 5; k++) { const x = lerp(Math.min(...xs) - (wide ? 4 : 0), Math.max(...xs) + (wide ? 4 : 0), r()), z = lerp(-24, Math.max(...zs) - 1, r()); if (!open(x, z, 1.0) || nest.some((e) => Math.hypot(e.x - x, e.z - z) < 5)) continue; left--; const many_ = 3 + Math.floor(r() * 3); for (let i = 0; i < many_; i++) { const a = i * TAU / many_ + r(), d = i ? 0.42 + r() * 0.18 : 0; nest.push({ x: x + Math.cos(a) * d * 1.25, z: z + Math.sin(a) * d * 1.25, y: 0.10 + r() * 0.14, size: 0.85 + r() * 0.35, ph: r() * 6, turn: r() * 6, glow: 0, jump: 0 }); } }
      eggs.count = nest.length;
      // who will come out where: from the nests first, the rest from anywhere in the sand
      for (let i = 0; i < LITTLE; i++) { const e = i < nest.length * 2 ? nest[i % nest.length] : { x: lerp(Math.min(...xs) - (wide ? 9 : 1), Math.max(...xs) + (wide ? 9 : 1), r()), z: lerp(-30, Math.max(...zs), r()) }; iS.setXYZW(i, e.x, e.z, (i < nest.length * 2 ? 0.2 : 1.0) + r() * 4.2, r() * TAU); { const near = i % 5 === 4; iT.setXYZW(i, near ? -((wide ? 15 : 8) + r() * (wide ? 9 : 3)) : (wide ? 6.5 : 4.4) + r() * (wide ? 6 : 3.6), r(), r(), (near ? 1.0 : 1.25) + r() * 0.75); } } iS.needsUpdate = iT.needsUpdate = true;
    },
    move(t, dt) {
      const w = night.want, wind = force * (1 - w.hush), gust = 0.70 + 0.30 * Math.sin(t * 0.27) * Math.sin(t * 0.11 + 2); U.uGale.value = damp(U.uGale.value, wind * gust, 0.8, dt); U.uDrift.value.x += dt * (0.4 + 9.5 * U.uGale.value) * (on ? 1 : 0); U.uDrift.value.y += dt * 0.6 * U.uGale.value; night.push = 1.05 * U.uGale.value;
      if (w.hatch >= 0) w.hatch += dt; U.uHatch.value = w.hatch; halo.visible = w.hatch > 0 && painter.tier.motes > 0.6; if (little) little.visible = w.hatch > 0; if (w.hatch > 0) for (const o of [g, h]) if (o) o.instanceCount = Math.round(LITTLE * Math.min(1, 0.25 + 0.55 * painter.tier.motes)); if (on || night.sang) { night.sang = on; hear.loop?.('deep-current', on ? 0.06 + 0.40 * U.uGale.value : 0, 1.2); } if (!on) return;
      pulse = Math.max(...bay.lamps.map((l) => l.flash), damp(pulse, 0, 1.2, dt)); for (let i = 0; i < nest.length; i++) { const e = nest[i], beat = Math.max(0, Math.sin(t * 1.25 + e.ph * 0.35)) ** 3, crack = w.hatch < 0 ? 0 : clamp((w.hatch + 1.4 - (i % 7) * 0.22) / 1.2), gone = w.hatch < 0 ? 0 : ease((w.hatch - 0.4 - (i % 7) * 0.4) / 0.7), glow = 0.16 + 0.42 * beat + 0.9 * pulse + 1.1 * crack; e.glow = damp(e.glow, glow, 5, dt); const shake = (pulse * 0.10 + crack * 0.20) * Math.sin(t * 19 + e.ph * 9), y = (e.y - 1.2 * (1 - ease(bay.up * 2 - 0.8))) * e.size - 0.45 * gone;
        eggs.setMatrixAt(i, M.compose(P.set(e.x, y, e.z), Q.setFromEuler(E.set(shake, e.turn, 0.25 + shake * 0.6)), S.set(e.size, e.size * 1.12, e.size).multiplyScalar(1 - 0.55 * gone))); shell.attributes.aInst.setXY(i, e.glow * (1 - 0.7 * gone), crack * (1 - gone)); if (i % 3 === 0) fx.glow(e.x, e.z, 3.0, [0.10, 0.72, 0.55], 0.34 * e.glow); if (w.hatch >= 0 && !e.burst && gone > 0.3) { e.burst = true; bay.bubbles(e.x, 0.3, e.z, 5, 0.5, 6, 0.4, 0.10); } if (w.hatch < 0) e.burst = false; }
      eggs.instanceMatrix.needsUpdate = shell.attributes.aInst.needsUpdate = true;
    },
    dispose() { U.uGale.value = 0; U.uHatch.value = -1; },
  };
  return night;
}
