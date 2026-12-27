// The drowned valley: a green mountain valley full of still water, church towers that look out of it, a great dam at its end. Used by missions c15 and c16. The height of the lake belongs to the player: `place.lake.to(height)`.
// Files (made in dev/canyon-sniper/valley): valley/land.bin (land.sh), valley/dam.bin (make_dam.py), valley/village.bin (make_village.py); spruces of the fjord (fjord/shore.bin), clouds of the canyon.
// Parts: valley-lake.js (water), valley-land.js (ground, firs), valley-village.js (all that was built), valley-sky.js (sky, rain, mist). Units are metres; the rifle lies at (0, 452, 0) and looks along -z, the dam stands at z = -862.
import * as THREE from 'three';
import { clamp, damp, lerp, lin, rng, sstep } from './core.js';
import { DUST, SAND } from './fx.js';
import { FULL, HIGH, LOW, EMPTY, createLake, damZ } from './valley-lake.js';
import { createLife } from './life.js';
import { valleyLife } from './life-valley.js';
import { createVoice } from './valley-sounds.js';
import { createValleyLand } from './valley-land.js';
import { createValleySky } from './valley-sky.js';
import { createVillage } from './valley-village.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), SUN = V(-0.300, 0.400, 0.866).normalize();   // the same in land_bake.py
export const LIGHTS = {
  // a storm at noon: slate blue and dark, one sulphur gap in the clouds over the dam, one ray that wanders over the water
  rain: {
    sun: SUN, air: [0.00010, 0.00052, 120, 0.10], cloud: [0, 0.5], shaft: V(0, 0, 0), spot: 0.10, gap: 1, exposure: 0.98, cool: V(0.90, 0.99, 1.10), warm: V(1.09, 1.0, 0.86), sat: 1.15, open: 0, wet: 1, stars: 0, night: 0, mist: 0.8,
    colours: { uSunCol: V(4.6, 3.2, 1.40), uAmbSky: V(0.31, 0.42, 0.53), uBounce: V(0.24, 0.29, 0.17), uAmbLow: V(0.060, 0.080, 0.075), uZenith: V(0.10, 0.145, 0.205), uMidSky: V(0.24, 0.31, 0.37), uHorizon: V(0.50, 0.54, 0.52), uHazeNear: V(0.09, 0.155, 0.195), uHazeFar: V(0.29, 0.36, 0.40), uGlow: V(0.10, 0.08, 0.04), uLakeC: V(0.012, 0.070, 0.082), uLakeM: V(1.30, 0.94, 0.42) },
  },
  // the lid is torn: a warm sun from behind the left shoulder, everything steams and shines
  clear: {
    sun: SUN, air: [0.00012, 0.00060, 120, 0.25], cloud: [0.55, 0.53], shaft: V(0.16, 0.14, 0.09), spot: 1, gap: 0, exposure: 0.70, cool: V(0.95, 0.985, 1.06), warm: V(1.035, 1.0, 0.95), sat: 1.12, open: 1, wet: 0.35, stars: 0, night: 0, mist: 0.6,
    colours: { uSunCol: V(4.5, 3.75, 2.60), uAmbSky: lin('#8fb9e2', 0.92), uBounce: V(0.95, 1.02, 0.55), uAmbLow: V(0.055, 0.080, 0.060), uZenith: lin('#2f74c4', 0.92), uMidSky: lin('#8cc0e6', 1.10), uHorizon: lin('#e8f0e2', 1.30), uHazeNear: lin('#5f94b8', 0.62), uHazeFar: lin('#bcd6e0', 0.98), uGlow: V(0.50, 0.40, 0.20), uLakeC: V(0.020, 0.150, 0.165), uLakeM: V(1.18, 1.18, 1.08) },
  },
  // the blue hour: the lamps of the village burn under the water
  lamps: {
    sun: SUN, air: [0.00014, 0.00080, 120, 0.10], cloud: [0, 0.5], shaft: V(0, 0, 0), spot: 1, gap: 0, exposure: 1.10, cool: V(0.91, 0.98, 1.12), warm: V(1.05, 0.99, 0.94), sat: 1.14, open: 0.86, wet: 0.2, stars: 0.75, night: 1, mist: 0.75,
    colours: { uSunCol: V(0.10, 0.14, 0.24), uAmbSky: V(0.115, 0.200, 0.385), uBounce: V(0.07, 0.10, 0.14), uAmbLow: V(0.010, 0.024, 0.036), uZenith: V(0.018, 0.045, 0.145), uMidSky: V(0.10, 0.155, 0.36), uHorizon: V(0.62, 0.40, 0.42), uHazeNear: V(0.030, 0.075, 0.135), uHazeFar: V(0.16, 0.20, 0.34), uGlow: V(0.16, 0.08, 0.08), uLakeC: V(0.006, 0.060, 0.085), uLakeM: V(0.58, 0.40, 0.42) },
  },
};

export function createDrowned(core, metals, { land, dam, village, shore, clouds }, G) {
  const { U, cam, tier, shadow } = core, own = core.scope(), V3 = V(0, 0, 0);
  for (const p of [land, dam, village, shore]) own.pack(p);
  const light = LIGHTS.rain;
  const voice = createVoice(G);
  const area = shadow.area, dust_ = [[DUST, [...DUST]], [SAND, [...SAND]]];
  shadow.area = { at: V(0, 400, -480), half: 700, depth: 2400 };
  for (const [c] of dust_) c.splice(0, 3, 0.24, 0.24, 0.20);
  const sky = createValleySky(core, own, G, clouds), rain = { uRain: sky.uRain };
  const lake = createLake(core, own, G, { bed: land.data.bed, rainUniform: sky.uRain, gapUniform: sky.uGap, homes: [...village.js.houses.map(([x, z]) => [x, z, 0.62, 10]), ...village.js.lamps.map(([x, , z]) => [x, z, 0.5, 7]), [-46, -398, 0.9, 13], [-48, -420, 0.8, 14], [56, -462, 0.9, 15], [-142, -548, 0.5, 9], [106, -350, 0.5, 9]] }), ground_ = createValleyLand(core, own, G, { land, shore }, rain), built = createVillage(core, own, G, { village, dam }, lake, rain);
  lake.coarse(ground_.coarse); lake.thin = ground_.all;
  createReeds(own, lake);
  const LEDGE = { colours: [[0.36, 0.355, 0.34], [0.52, 0.50, 0.45], [0.44, 0.36, 0.26], [0.10, 0.15, 0.045], [0.085, 0.14, 0.035], [0.17, 0.21, 0.06]], cover: 0.62, lichen: 0.7, wet: 0.5 };
  G.rifle?.setLedge?.(LEDGE);
  /** what a bullet or a stone meets: rock, roofs only roughly, the dam, else the water */
  const solid = (x, z) => { const wall = damZ(x); if (Math.abs(x) < 214 && z < wall + 2 && z > wall - 12) return 480; if (z < wall - 12 && Math.abs(x) < 300) return 240; return z > -920 && x > -450 && x < 270 && z < 30 ? Math.min(lake.floor(x, z), ground_.ground(x, z) + 40) : ground_.ground(x, z); }, ground = (x, z) => Math.max(solid(x, z), z > damZ(x) - 2 && Math.abs(x) < 470 ? lake.level : -1e4);
  const FX = G.post.FX, mix = { a: null, b: null, k: 0 };
  /** goes over from one light to another: k 0..1 */
  function blend(a, b, k) {
    for (const c in a.colours) U[c].value.lerpVectors(a.colours[c], b.colours[c], k);
    U.uAir.value.set(...a.air.map((v, i) => lerp(v, b.air[i], k)));
    U.uCloud.value.z = lerp(a.cloud[0], b.cloud[0], k); U.uCloud.value.w = lerp(a.cloud[1], b.cloud[1], k);
    sky.uOpen.value = lerp(a.open, b.open, k); sky.uRain.value = Math.max(0, lerp(a.wet, b.wet, k) * 1.7 - 0.7); sky.uStars.value = lerp(a.stars, b.stars, k); lake.uNight.value = lerp(a.night, b.night, k); sky.uMist.value = lerp(a.mist, b.mist, k);
    U.uSunRay.value.w = lerp(a.spot, b.spot, k ** 3); sky.uGap.value = lerp(a.gap, b.gap, k); place.light = { ...a, shaft: V3.lerpVectors(a.shaft, b.shaft, k).clone() };
    FX.uExp.value = lerp(a.exposure, b.exposure, k); FX.uCool.value.lerpVectors(a.cool, b.cool, k); FX.uWarm.value.lerpVectors(a.warm, b.warm, k);
  }
  const STANDS = [{ x: -46, z: -398, r: 11 }, { x: -48, z: -422, r: 15 }, { x: 56, z: -462, r: 16 }, { x: -142, z: -548, r: 12 }, { x: 106, z: -350, r: 12 }, ...[[-21, -400], [29, -400], [-23, -488], [24, -490], [-226, -684], [-289, -676], [-236, -592], [-300, -604]].map(([x, z]) => ({ x, z, r: 3 })), ...village.js.trees.map(([x, , z]) => ({ x, z, r: 12 })), ...[0, 0.25, 0.5, 0.75, 1].map((k) => ({ x: lerp(-40, -9, k), z: lerp(-50, -101, k), r: 9 }))], wander = { t: 40 };
  const place = {
    id: 'valley', heat: 0.1, voice,
    /** loops of the place: rain by day, crickets at night, its music */
    sounds: () => voice.loops({ 'valley-rain': [0.55 * Math.max(0, sky.uRain.value) * (G.S.sc > 0.5 && G.S.cam === 'eye' ? 0.7 : 1)], ...(lake.uNight.value > 0.05 ? { 'valley-night': [0.6 * lake.uNight.value] } : {}), 'music-valley': [0.42] }),
    street: land.data.street.a, own, lake, sky_: sky, built, ground, solid, LIGHTS, ledges: land.js.ledges, ledge: LEDGE, evening: 'clear', mirrorLevel: FULL, photoFloor: 0, light,
    /** where a golden bell can hang: the ledge nearest to this place */
    shelf(x, z) { const [a, y, b] = land.js.ledges.reduce((m, l) => Math.hypot(l[0] - x, l[2] - z) < Math.hypot(m[0] - x, m[2] - z) ? l : m); return [a, y + 3.9, b]; },
    /** what stands or floats in the water, for whoever looks for free water: { x, z, r } */
    get stands() { return [...STANDS, ...built.swims.filter((o) => !o.m.userData.gone).map((o) => ({ x: o.x, z: o.z, r: 5 }))]; },
    /** another level begins in the same place: nothing of the last one stays */
    whole() { lake.set(FULL); lake.flow(0, -850, 0); lake.uDark.value.set(0, -430, 1e4); lake.uInk.value.set(0, 0, 0, 0); for (const r of lake.rings) r.set(0, 0, -1, 0); built.whole(); },
    setLight(name) { const L = LIGHTS[name] || LIGHTS.rain; core.setLight(L); blend(L, L, 0); sky.uBow.value = 0; place.light = L; shadow.stale = true; },
    blend: (a, b, k) => blend(LIGHTS[a], LIGHTS[b], k),
    /** a bullet, a stone or a machine meets the water: k = how large */
    splash(p, k = 1) {
      const { fx } = G, R = fx.R, wet = p.y < lake.level + 1.5 && solid(p.x, p.z) < lake.level;
      if (!wet) { fx.dust(p.x, p.y, p.z, 6 * k, 1.5 * k, 1.4); for (let i = 0; i < 10; i++) fx.spark(p.x, p.y + 0.5, p.z, (R() - 0.5) * 16, 5 + R() * 12, (R() - 0.5) * 16, 0.4 + R() * 0.5, 0.05); for (let i = 0; i < 4; i++) fx.scrap(3, p.x, p.y + 1, p.z, (R() - 0.5) * 9, 6 + R() * 9, 4 + R() * 6, 0.3 + R() * 0.5, 6); return; }
      const y = lake.at(p.x, p.z), white = [0.52, 0.60, 0.63];
      lake.ring(p.x, p.z, Math.min(2.2, 0.35 * k));
      for (let i = 0; i < 7 * k * tier.many + 1; i++) fx.blow(p.x + (R() - 0.5) * 1.4 * k, y, p.z + (R() - 0.5) * 1.4 * k, (R() - 0.5) * 3.4 * k, (8 + R() * 12) * Math.sqrt(k), (R() - 0.5) * 3.4 * k, 0.8 * k, 2.4 * k, 1.4 + 0.25 * k, white, { alpha: 0.62, drag: 0.7, fall: 9, heat: -0.6 });
      for (let i = 0; i < 24 * k; i++) { const a = R() * 6.283, s = (2 + R() * 7) * Math.sqrt(k); fx.spark(p.x, y + 0.3, p.z, Math.cos(a) * s, (9 + R() * 14) * Math.sqrt(k), Math.sin(a) * s, 0.9 + R() * 1.0, 0.06 + 0.05 * k, 2); }
    },
    step(w, time, wind) {
      // the one ray: over the village, up the dam and back over the water before the rifle
      wander.t += w; const t = wander.t; U.uSunRay.value.set(66 * Math.sin(t * 0.052) + 26 * Math.sin(t * 0.021 + 1), -520 + 300 * Math.cos(t * 0.037), 74, U.uSunRay.value.w);
      lake.step(w, wind); place.mirrorLevel = lake.level; built.step(w, wind); sky.step(w, wind, lake.level); life.step(w, wind); },
    sky(inverse) { lake.begins(); sky.mat.uniforms.uInv.value = inverse; },
    wantsMirror() { return cam.position.y > lake.level + 1 && core.seen(V3.set(-20, lake.level, -420), 470) && lake.reflect(place.sky); },
    look(glass, frame) { lake.look(glass); if (lake.uMirror.value && glass) lake.uMirror.value = 0; ground_.look(glass, frame); built.look(glass); sky.look(glass); life.look(glass, frame); },
    dispose() { U.uSunRay.value.set(0, 0, 1, 1); life.dispose(); G.rifle?.setLedge?.(); dust_.forEach(([c, was]) => c.splice(0, 3, ...was)); lake.dispose(); sky.dispose(); shadow.area = area; own.dispose(); },
  };
  const life = place.life = createLife(G, place, valleyLife(lake, { night: () => lake.uNight.value > 0.5, basin: [64, 384.7, -372], pole: [29, 414.5, -400] }));
  return place;
}

/** beds of reed that swim on the lake below the rifle, on both sides of the jetty; when the water is gone they lie on the ground. One draw */
function createReeds(own, lake) {
  const r = rng(12), BEDS = [[-33, -64, 7, 70], [-22, -76, 5, 46], [-41, -84, 6, 50], [22, -72, 6, 60], [33, -88, 7, 60], [-2, -70, 3.5, 24]], A = [], K = [], n = BEDS.reduce((k, b) => k + b[3], 0);
  for (const [x, z, R, k] of BEDS) for (let i = 0; i < k; i++) { const a = r() * 6.283, d = R * Math.sqrt(r()), px = x + Math.cos(a) * d * 1.3, pz = z + Math.sin(a) * d; A.push(px, lake.floor(px, pz), pz, (3.6 + 3.4 * r()) * (1 - 0.35 * d / R)); K.push(r() * 6.283, 0.25 + 0.5 * r(), r(), r() < 0.22 ? 1 : 0); }
  const g = own.keep(new THREE.InstancedBufferGeometry()), P = [], I = []; for (let i = 0; i <= 4; i++) for (const s of [-1, 1]) P.push(s, i / 4, 0); for (let i = 0; i < 4; i++) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('iK', new THREE.InstancedBufferAttribute(new Float32Array(K), 4)); g.instanceCount = n;
  const m = own.add(new THREE.Mesh(g, own.shader({ side: THREE.DoubleSide, uniforms: {}, vertexShader: `
    in vec4 iA, iK; out vec3 vP, vN; out vec3 vK;
    void main() { float h = position.y, y0 = max(uLake.x - .5, iA.y), t = uTime * 1.1 + iA.x * .21 + iA.z * .13; vec3 lean = vec3(cos(iK.x), 0., sin(iK.x)) * iK.y + vec3(sin(t) * .22 + .18, 0., cos(t * .8) * .12), side = normalize(vec3(-lean.z, 0., lean.x) + 1e-4); float w = mix(.085, .012, h * h) * (1. + iK.w * 2.4 * smoothstep(.70, .76, h) * smoothstep(.97, .92, h)); vec3 c = vec3(iA.x, y0, iA.z) + vec3(0., h * iA.w, 0.) + lean * h * h * iA.w * .45; w = max(w, length(c - uCam) * uPix * .7); vP = c + side * position.x * w; vN = normalize(cross(side, vec3(0., 1., 0.)) + lean); vK = vec3(h, iK.z, iK.w); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`, fragmentShader: `
    in vec3 vP, vN, vK;
    void main() { vec3 N = normalize(vN), V = normalize(uCam - vP); if (dot(N, V) < 0.) N = -N; vec3 alb = mix(vec3(.10, .15, .045), vec3(.34, .30, .13), smoothstep(.3, 1., vK.x + vK.y * .5)); if (vK.z > .5) alb = mix(alb, vec3(.16, .075, .035), smoothstep(.72, .76, vK.x) * smoothstep(.97, .93, vK.x)); float sh = cloudShade(vP); vec3 c = alb * (uSunCol * sh * (.35 + .65 * abs(dot(N, uSun))) + uAmbSky * (.6 + .5 * vK.x) + uBounce * .3); o = vec4(haze(c, vP), 1.); }` })), 2);
  m.frustumCulled = false; m.userData.mirror = true;
}
