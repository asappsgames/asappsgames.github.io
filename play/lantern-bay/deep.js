// Bay 6, the sunken city: far below the waves stands an old town of warm stone, grown over with corals and weed. A pearl in an open shell on the highest tower is its light.
// New here are whirls (lens.js), glass balls that take a beam round by one step. When all lamps burn, what lives here wakes: a wave of light runs through the joints of the floor and through every coral.
// After the last puzzle one sees what the city has been standing on all the time: she wakes, looks at us, and swims on with everything on her back.
import { PLANS } from './plan.js';
import { MARKS } from './deep-marks.js';
import { deepShaders } from './deep-shaders.js';
import { shaders } from './shaders.js';
import { makePanes } from './colour.js';
import { lensShaders, makeLenses } from './lens.js';
import { makeNight, nightShaders } from './deep-night.js';
import { FLARE, MIST, MOTE, SOFT } from './fx.js';
import { TAU, clamp, damp, ease, lerp, lin, random, windows } from './tools.js';

const GOLD = lin('#ffdca6'), WARM = lin('#ffb066'), SAND = [0.20, 0.26, 0.22], TEAL = [0.10, 0.92, 0.70], NOTES = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3], SCHOOLS = 6, FISH = 132, BURST = 220;

export default {
  id: 'deep', plan: PLANS.deep, file: 'deep.bin', split: true, moonlight: [-0.30, 0.90, -0.30], air: 'deep', music: 'music-deep', reflect: false,
  look: { // from bright day over a golden evening above the waves to deep blue night
    nights: [{ haze: [.0045, .070, .098], mid: [.008, .125, .160], top: [.030, .330, .360] }, { haze: [.0045, .052, .086], mid: [.007, .090, .138], top: [.018, .230, .290] }, { haze: [.0075, .037, .080], mid: [.013, .064, .122], top: [.215, .160, .118] }, { haze: [.0070, .024, .066], mid: [.0080, .040, .108], top: [.014, .100, .200] }],
    moon: [.16, .46, .48], core: [1, 0.93, 0.76],
    beam: lin('#ffc98a'), gold: GOLD, warm: WARM, asleep: [0.40, 0.85, 0.85], halves: [lin('#ffc796'), lin('#ffdcaa'), lin('#ffe9c8')], lamps: [lin('#ffc27a'), lin('#ffb868'), lin('#ffc584'), lin('#ffbe72')],
    spectrum: [[1, 0.35, 0.3], [1, 0.75, 0.25], [0.35, 1, 0.6], [0.2, 0.7, 1], [0.75, 0.4, 1]],
  },
  /** The night tide: moonlight instead of sun, sometimes hardly any, and a current that lights up what it touches (deep-night.js). */
  moods: { tide: { nights: [{ haze: [.0060, .027, .070], mid: [.0080, .047, .116], top: [.040, .135, .225] }, { haze: [.0052, .021, .058], mid: [.0065, .034, .092], top: [.024, .084, .160] }, { haze: [.0070, .025, .067], mid: [.0105, .042, .112], top: [.072, .122, .212] }, { haze: [.0052, .019, .055], mid: [.0065, .031, .087], top: [.021, .074, .148] }, { haze: [.0065, .025, .069], mid: [.0095, .044, .118], top: [.056, .120, .215] }] } },
  lights: {},
  shaders(look) { const base = shaders(look), deep = deepShaders(look, base); return { ...deep, ...lensShaders(deep.COMMON), ...nightShaders(deep.COMMON) }; },

  /** Ruins on the way to the horizon: walls, towers, domes, arches. aRow: where each stands (x, z), so that it can come towards us; aK: how dark it is. */
  hills(THREE, keep) {
    const r = random(47), pos = [], k = [], row = [], idx = []; let at = [0, 0, 0];
    const add = (pts, tris) => { const o = pos.length / 3; for (const [x, y, z] of pts) { pos.push(x, y, z); row.push(at[0], at[1]); k.push(at[2]); } for (const t of tris) idx.push(o + t[0], o + t[1], o + t[2]); };
    const block = (x, w, y0, y1, d = 3) => add([[x - w / 2, y0, d / 2], [x + w / 2, y0, d / 2], [x + w / 2, y1, d / 2], [x - w / 2, y1, d / 2], [x - w / 2, y0, -d / 2], [x + w / 2, y0, -d / 2], [x + w / 2, y1, -d / 2], [x - w / 2, y1, -d / 2]], [[0, 1, 2], [0, 2, 3], [1, 5, 6], [1, 6, 2], [4, 0, 3], [4, 3, 7], [3, 2, 6], [3, 6, 7]]);
    const cap = (x, w, y0, h, n = 14) => { const p = [[x, y0, 0]]; for (let i = 0; i <= n; i++) { const a = Math.PI * i / n; p.push([x + Math.cos(a) * w / 2, y0 + Math.sin(a) ** 0.9 * h, 1.6]); } add(p, Array.from({ length: n }, (_, i) => [0, i + 1, i + 2])); };
    const arch = (x, w, y0, h) => { block(x - w / 2, w * 0.2, y0, y0 + h * 0.62); block(x + w / 2, w * 0.2, y0, y0 + h * 0.62); const n = 10, p = []; for (let i = 0; i <= n; i++) { const a = Math.PI * i / n; p.push([x + Math.cos(a) * w * 0.4, y0 + h * 0.62 + Math.sin(a) * w * 0.4, 1.5], [x + Math.cos(a) * w * 0.6, y0 + h * 0.62 + Math.sin(a) * w * 0.55, 1.5]); } add(p, Array.from({ length: n }, (_, i) => [[i * 2, i * 2 + 1, i * 2 + 3], [i * 2, i * 2 + 3, i * 2 + 2]]).flat()); };
    for (let i = 0; i < 46; i++) {
      const z = -72 - i * 5.6, side = i % 2 ? 1 : -1, far = -z; at = [side * (13 + r() * far * 0.40) + (r() - 0.5) * 8, z, 0.1 + 0.8 * r()]; if (i % 5 === 4) at[0] *= 0.35; const big = 0.85 + far / 210 + r() * 0.5, kind = r();
      if (kind < 0.30) { const w = 5 * big, h = (5 + r() * 5) * big; block(0, w, -2, h, 5); block(0, w * 1.12, h - 0.5, h + 0.2, 5.4); cap(0, w * 0.82, h + 0.2, w * 0.46); block(0, 0.25, h + w * 0.4, h + w * 0.4 + 2.2 * big, 0.3); block(-w * 0.9, w * 0.8, -2, h * 0.5, 4); }
      else if (kind < 0.55) { const h = (13 + r() * 12) * big, w = 2.3 * big; block(0, w * 1.3, -2, h * 0.35, 3); block(0, w, -2, h, 3); const whole = r() < 0.72; if (whole) { block(0, w * 1.22, h, h + 0.5 * big, 3.4); cap(0, w * 1.12, h + 0.5 * big, w * (0.7 + 0.5 * r())); block(0, 0.2 * big, h + w * 0.9, h + w * 0.9 + 1.8 * big, 0.3); } else add([[-w / 2, h, 1.5], [w / 2, h, 1.5], [w * 0.38, h + w * 0.35, 1.5], [w * 0.05, h + w * 0.2, 1.5], [-w * 0.2, h + w * 0.95, 1.5], [-w / 2, h + w * 1.15, 1.5]], [[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 5]]); }        // with its dome, or broken off at the top
      else if (kind < 0.80) { const n = 3 + Math.floor(r() * 3), w = 4.4 * big, h = 8.5 * big; for (let j = 0; j < n; j++) if (r() < 0.86) { arch((j - n / 2) * w, w, -2, h); block((j - n / 2) * w, w * 1.02, h * 0.62 + w * 0.5 - 2, h * 0.62 + w * 0.72 - 2, 3); } }
      else for (let j = 0; j < 5; j++) { const h = (4 + r() * 8) * big; block((j - 2) * 2.7 * big, 0.85 * big, -2, h, 1); if (r() < 0.5) block((j - 2) * 2.7 * big, 1.3 * big, h, h + 0.5 * big, 1.3); }
      add([[-9 * big, -2, 2], [-5 * big, 1.6 * big, 1], [0, 0.7 * big, 2], [4 * big, 2.0 * big, 1], [10 * big, -2, 2]], [[0, 4, 1], [1, 4, 2], [2, 4, 3]]);                              // a heap of sand and rubble round its foot
    }
    const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(k, 1)); g.setAttribute('aRow', new THREE.Float32BufferAttribute(row, 2)); g.setIndex(idx); return g;
  },

  /** What only this bay has: whirls, panes, shafts of light, fish, jellyfish, bubbles, specks in the water, and her. */
  things(api, hear) {
    const { THREE, painter, fx, bay, sink, mat, mesh, keep, live, many, geometry, models, G, materials } = api, { U, quad } = painter, V3 = THREE.Vector3, V4 = THREE.Vector4, rnd = random(5), lenses = makeLenses(api, hear), panes = models.pane_glass ? makePanes(api, hear) : null, tide = bay.tide = makeNight(api, hear), ADD = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide };
    Object.assign(U, { uCaust: { value: null }, uLive: { value: 0.5 }, uGlowRing: { value: new V4() }, uSwim: { value: 0 }, uHerUp: { value: 0 }, uTravel: { value: 0 }, uStream: { value: new THREE.Vector2() }, uPearl: { value: bay.source }, uPearlK: { value: 1 }, uNight: { value: 0 }, uUp: { value: 1 }, uEasy: { value: 0 }, uShell: { value: new V4(0, -14, 40, 44) }, uSchool: { value: Array.from({ length: SCHOOLS }, () => new V4(0, -50, 0, 1)) }, uHead: { value: Array.from({ length: SCHOOLS }, () => new V4(1, 0, 0, 0)) } });
    /** What the reward asks for; here everything gets there. */
    const city = bay.city = { live: 1, swim: 0, speed: 0, rise: 0, eye: 0, look: 0, turn: 0, whirl: 0, flood: [0, 0], calm() { Object.assign(city, { live: 1, swim: 0, speed: 0, rise: 0, eye: 0, look: 0, turn: 0, whirl: 0, flood: [0, 0] }); U.uGlowRing.value.w = 0; bay.nudge = null; } }, now = { speed: 0, rise: 0, eye: 0, look: 0, turn: 0, beat: 0 };

    // the net of light: worked out once
    const net = keep(painter.rt(512, 512, { type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 })), pass = painter.screen(G.CAUST_FRAG, { uNoise: U.uNoise }); painter.pass(pass, net); painter.renderer.setRenderTarget(null); U.uCaust.value = net.texture;
    const cards = (n, attributes, vert, frag, order, o = ADD) => { const g = keep(new THREE.InstancedBufferGeometry()); g.index = quad.index; g.setAttribute('position', quad.attributes.position); for (const k in attributes) g.setAttribute(k, attributes[k]); g.instanceCount = n; mesh(g, mat(vert, frag, o), order); return g; };
    const fixed = (n, k, fill) => new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * k }, (_, i) => fill(Math.floor(i / k), i % k)), k);

    // shafts, the ones that matter most first: each stands where one likes to look, never close to the eye
    const places = [[-13, -30, 3.4], [2, -44, 4.2], [15, -52, 5.0], [-24, -48, 5.4], [26, -36, 4.4], [-4, -20, 2.4], [11, -14, 2.6], [-17, -8, 2.8], [34, -56, 5.6], [-38, -34, 5.0], [6, -62, 6.0], [21, -4, 2.4]], shafts = cards(places.length, { iS: fixed(places.length, 4, (i, k) => (k < 3 ? places[i][k] : (i * 0.377) % 1)) }, G.SHAFT_VERT, G.SHAFT_FRAG, 8.5);
    const motes = cards(420, { iS: fixed(420, 4, (i, k) => rnd() * [60, 15, 60, 1][k]) }, G.MOTE_VERT, G.MOTE_FRAG, 11.5);

    // bubbles: a few streams that never end, and bursts
    const STREAMS = 70, bS = live(STREAMS + BURST, 4), bT = live(STREAMS + BURST, 4); let nextBubble = 0, clock = 0; for (let i = 0; i < STREAMS + BURST; i++) { bS.setXYZW(i, 0, -90, 0, 0); bT.setXYZW(i, 1, 1, 0.01, 1); } cards(STREAMS + BURST, { iS: bS, iT: bT }, G.BUBBLE_VERT, G.BUBBLE_FRAG, 11.8);
    const bubble = (x, y, z, wait, high, fast, size) => { const i = STREAMS + nextBubble++ % BURST; bS.setXYZW(i, x, y, z, clock + wait); bT.setXYZW(i, high, fast, size, 1); bS.needsUpdate = bT.needsUpdate = true; };
    bay.bubbles = (x, y, z, n, wide = 0.5, high = 6, wait = 0.6, size = 0.10) => { for (let i = 0; i < n; i++) { const a = rnd() * TAU, r = wide * Math.sqrt(rnd()), k = rnd(); bubble(x + Math.cos(a) * r, y + rnd() * 0.4, z + Math.sin(a) * r, rnd() * wait, high * (0.5 + 0.6 * rnd()), 1.2 + 1.3 * k, size * (0.35 + 0.9 * k * k)); } };

    // fish
    const fishGeo = (() => { const d = models.fish, g = keep(new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(d.position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(d.normal, 4, true)); g.setAttribute('aCol', new THREE.BufferAttribute(d.color, 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(d.mat, 4, true)); g.setIndex(new THREE.BufferAttribute(d.index, 1)); const ball = () => { for (;;) { const p = [rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1]; if (Math.hypot(...p) < 1) return p; } }, S = [], T = [], sizes = [0.85, 0.58, 1.05, 0.50, 0.75, 1.25]; for (let i = 0; i < FISH; i++) { const k = i % SCHOOLS, p = ball(); S.push(k, p[0], p[1] * 0.6, p[2]); T.push(sizes[k] * (0.75 + 0.5 * rnd()), rnd(), (k * 0.41 + 0.1) % 1); } g.setAttribute('iS', new THREE.InstancedBufferAttribute(new Float32Array(S), 4)); g.setAttribute('iT', new THREE.InstancedBufferAttribute(new Float32Array(T), 3)); g.instanceCount = FISH; mesh(g, mat(G.FISH_VERT, G.FISH_FRAG, { side: THREE.DoubleSide }), 5); return g; })();
    /** Where each school likes to swim: middle, half axes of its round, how long it takes, how high, how far it spreads. */
    const ROUNDS = [[-4, -30, 17, 9, 71, 8.5, 2.6], [8, -22, 13, 8, -57, 6.6, 1.7], [0, -46, 26, 10, 96, 11.5, 3.6], [-9, -12, 8, 7, -49, 5.6, 1.3], [12, -38, 9, 7, 63, 12.0, 2.2], [0, -62, 34, 12, -120, 9.0, 4.4]];
    function moveFish(t, dt) {
      for (let i = 0; i < SCHOOLS; i++) { const [x, z, a, b, time, high, wide] = ROUNDS[i], w = TAU / time, ph = i * 2.1, s = U.uSchool.value[i], h = U.uHead.value[i], k = city.whirl, u = t * w + ph; let px = x + Math.cos(u) * a, pz = z + Math.sin(u) * b, py = high + Math.sin(t * 0.13 + ph) * 1.4, dx = -Math.sin(u) * a * w, dz = Math.cos(u) * b * w; const l = Math.hypot(dx, dz) || 1;
        // called by the light they swim in a ring round the tower
        const c = bay.source, up = 3 + i * 2.5 + Math.sin(t * 0.5 + i) * 0.6; px = lerp(px, c.x, k); pz = lerp(pz, c.z, k); py = lerp(py, up, k); s.set(px, py, pz, lerp(wide, 4.2 + i * 0.5, k)); h.set(dx / l, 0.12 * Math.cos(t * 0.13 + ph), dz / l, k); }
      fishGeo.instanceCount = Math.round(FISH * Math.min(1, 0.20 + painter.tier.motes * 0.60));
    }

    // jellyfish drift high up
    const JELLIES = { tall: [[-6, -52, 25, 1.9], [12, -66, 31, 2.3], [-14, -46, 17, 1.2], [3, -70, 20, 1.5]], wide: [[-30, -44, 16, 1.6], [2, -62, 19, 1.8], [31, -52, 17, 1.4], [-11, -54, 14, 1.0], [44, -42, 12, 1.1]] }; let jellies = []; const jelly = many(geometry(models.jelly), mat(G.JELLY_VERT, G.JELLY_FRAG, { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), 5, 8.7);

    // her: head, eyes, front legs
    const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), P = new V3(), S = new V3(), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1), one = (name, n, m) => many(geometry(models[name], { aInst: live(n, 2) }), m, n), skin = mat(G.SOLID_VERT, G.SOLID_FRAG, {}, { INST: 1, FINE: 1, HER: 1 });
    const head = one('head', 1, skin), hill = one('head', 1, materials.wood), moss = one('moss', 1, materials.wood), eyes = one('eye', 2, mat(G.SOLID_VERT, G.EYE_FRAG, {}, { INST: 1 })), legs = one('flipper', 2, mat(G.SOLID_VERT.replace('mat4 m = modelMatrix;', BEAT + 'mat4 m = modelMatrix;'), G.SOLID_FRAG, { side: THREE.DoubleSide }, { INST: 1, HER: 0 })); head.count = hill.count = moss.count = 1;                                  // hill: how she looks asleep, painted with the plain stone shader; her scales cost more and are only drawn when they show
     eyes.count = legs.count = 2; let where = [0, -60, 1, 8];
    function moveHer(t, dt) {
      for (const k of ['speed', 'rise', 'eye', 'look', 'turn']) now[k] = damp(now[k], city[k], k === 'eye' ? 5 : k === 'speed' ? 0.7 : 1.1, dt); U.uSwim.value = damp(U.uSwim.value, city.swim, 0.9, dt); U.uTravel.value += now.speed * dt * (1 + 0.28 * Math.sin(now.beat)); if (city.swim > 0 && U.uSwim.value < 0.03) now.beat = -0.9;                      /* the first stroke starts when she does */
      now.beat += dt * lerp(0.5, 1.15, clamp(now.speed / 7)); const awake = now.rise > 0.003; legs.visible = U.uSwim.value > 0.01;
      const [x, z, size, high] = where, r = now.rise, lean = 0.02 + 0.30 * r + 0.02 * Math.sin(t * 0.7), rest = 4.0 - 8 * size, risen = high - (13.62 * Math.sin(lean) + 5.05 * Math.cos(lean)) * size; U.uHerUp.value = r; const breath = Math.sin(t * 0.55) * 0.05 * (1 - r), bob = Math.sin(now.beat) * 0.5 * U.uSwim.value; Q.setFromAxisAngle(Y, lerp(0.10, 0.10 + now.turn, r)); Q2.setFromAxisAngle(Z, lean); Q.multiply(Q2);
      M.compose(P.set(x, lerp(rest, risen, r) + breath + bob, z), Q, S.setScalar(size)); M2.makeTranslation(10, 0, 0); M.multiply(M2); hill.visible = !awake; head.visible = eyes.visible = awake; for (const o of [head, hill, moss]) o.setMatrixAt(0, M); for (const o of [head, hill, moss]) o.geometry.attributes.aInst.setXY(0, 0, 0);
      for (let i = 0; i < 2; i++) { M2.makeRotationY(i ? Math.PI : 0).setPosition(3.62, 5.05, i ? -3.42 : 3.42); eyes.setMatrixAt(i, M2.premultiply(M)); eyes.geometry.attributes.aInst.setXY(i, now.eye, i ? -now.look : now.look); }
      const [cx, cz, rx, rz] = U.uShell.value.toArray(), beat = now.beat; for (let i = 0; i < 2; i++) { const s = i ? -1 : 1; Q.setFromAxisAngle(Y, s * 0.40); legs.setMatrixAt(i, M.compose(P.set(cx + s * rx * (rx > 40 ? 0.74 : 0.50), -5.5 + 4.0 * U.uSwim.value + bob * 0.6, cz - rz * 0.76), Q, S.set(s, 1, 1).multiplyScalar(rx > 40 ? 1.25 : 0.85))); legs.geometry.attributes.aInst.setXY(i, beat, U.uSwim.value); }
      for (const o of [head, hill, moss, eyes, legs]) o.instanceMatrix.needsUpdate = o.geometry.attributes.aInst.needsUpdate = true; return awake;
    }

    let vents = [], night = 0.5; const clouds = [];
    function arrange(bay_, level) {
      const { plan } = bay.lay; night = +(/^d(\d+)$/.exec(level.id)?.[1] ?? 9) / 20; { const r = random((level.seed || 1) * 31 + 7), all = JELLIES[bay.lay.kind], skip = Math.floor(r() * all.length); jellies = all.filter((_, i) => i !== skip).map(([x, z, y, s]) => [x + (r() - 0.5) * 11, z - r() * 9, y + (r() - 0.5) * 6, s * (0.75 + 0.5 * r())]); jelly.count = jellies.length; } if (night > 1) night = 0.8 + 0.2 * (night - 1); lenses.arrange(); panes?.arrange(); city.calm(); tide.arrange(level); city.live = tide.on ? 2.3 : 1; where = plan.head; U.uShell.value.set(...plan.shell); clouds.length = 0; Object.assign(now, { speed: 0, rise: 0, eye: 0, look: 0, turn: 0 }); U.uSwim.value = 0; U.uTravel.value = 0;
      vents = plan.still.flatMap(([model, x, z, turn, k = 1]) => (MARKS[model]?.vent || []).map(([a, b, c]) => [x + (a * Math.cos(turn) + c * Math.sin(turn)) * k, b * k, z + (c * Math.cos(turn) - a * Math.sin(turn)) * k])); for (const e of bay.extras) if (e.model === 'corals' || e.model === 'treasures') vents.push([e.x + 0.3, 0.4, e.z + 0.2]); vents.length = Math.min(vents.length, 10);
      for (let i = 0; i < STREAMS; i++) { const v = vents[i % Math.max(1, vents.length)]; if (!v) { bS.setXYZW(i, 0, -90, 0, 0); continue; } const k = rnd(); bS.setXYZW(i, v[0] + (rnd() - 0.5) * 0.3, v[1], v[2] + (rnd() - 0.5) * 0.3, Math.floor(i / vents.length) * 0.11 + rnd() * 0.05); bT.setXYZW(i, 13 + 3 * (i % 3), 1.5 + (i % vents.length) * 0.07, 0.05 + 0.085 * k * k, 0); } bS.needsUpdate = bT.needsUpdate = true;
    }
    return {
      arrange,
      move(t, dt) {
        clock = t; const { up } = bay, { motes: many_ } = painter.tier; U.uUp.value = bay.moving ? damp(U.uUp.value, 0, 9, dt) : damp(U.uUp.value, 1, 3, dt); U.uNight.value = damp(U.uNight.value, night, 1.2, dt); U.uLive.value = damp(U.uLive.value, city.live, 1.6, dt); const st = U.uStream.value; tide.move(t, dt); st.set(damp(st.x, city.flood[0] + tide.push, 1.3, dt), damp(st.y, city.flood[1], 1.3, dt)); U.uPearlK.value = 1 + 0.05 * Math.sin(t * 0.9) + 0.4 * U.uWin.value;
        lenses.move(t, dt); panes?.move(t, dt); moveFish(t, dt); moveHer(t, dt); U.uEasy.value = painter.tier.FINE ? 0 : 1; shafts.instanceCount = many_ < 0.8 ? 6 : places.length; motes.instanceCount = Math.round(420 * Math.min(1, 0.4 + many_ * 0.5));
        for (let i = 0; i < jellies.length; i++) { const [x, z, y, s] = jellies[i], beat = Math.sin(t * 1.5 + i * 2.2), px = x + Math.sin(t * 0.07 + i * 2) * 3.5, py = y + Math.sin(t * 0.11 + i) * 1.6 + beat * 0.10; Q.setFromAxisAngle(Z, Math.sin(t * 0.16 + i) * 0.16); jelly.setMatrixAt(i, M.compose(P.set(px, py, z), Q, S.setScalar(s))); fx.sprite(px, py, z, 3.4 * s, i % 2 ? [0.55, 0.25, 0.9] : [0.9, 0.3, 0.55], (0.05 + 0.10 * night) * (0.8 + 0.2 * beat), SOFT); } jelly.instanceMatrix.needsUpdate = true;
        // what comes up breaks through the sand: a cloud of it, and air that was caught below
        for (const q of bay.things) { const deep = sink(q); if (deep > 3.4) q.broke = false; else if (!q.broke && deep < 2.3) { q.broke = true; if (up < 1) { bay.bubbles(q.x, 0.2, q.z, 9, 1.3 * q.size, 5, 0.7, 0.13); clouds.push({ x: q.x, z: q.z, size: q.size, age: 0, ph: rnd() }); } } }
        for (let i = clouds.length - 1; i >= 0; i--) { const q = clouds[i], a = (q.age += dt) / (q.long || 2.0); if (a > 1) { clouds.splice(i, 1); continue; } for (let j = 0; j < 6; j++) { const b = j * 1.047 + q.ph * 6, r = (1.0 + ease(a) * 1.4) * q.size; fx.sprite(q.x + Math.cos(b) * r, (q.y || 0) + 0.3 + a * 0.8, q.z + Math.sin(b) * r, (0.9 + a * 1.3) * q.size, SAND, 0.22 * ease(a * 6) * (1 - a) ** 1.4, MIST, (q.ph + j * 0.17) % 1); } }
        for (const l of bay.lamps) if (l.flash > 0.98) { bay.bubbles(l.x, l.y + 0.4, l.z, 12, 0.6 * l.size, 7, 0.5, 0.11); }
      },
      cloud: (x, y, z, size, long = 3) => clouds.push({ x, y, z, size, long, age: 0, ph: rnd() }),
      dispose() { panes?.dispose?.(); tide.dispose(); },
    };
  },

  /** All lamps burn. */
  reward({ U }, place, hear) {
    const { fx, bay } = place, ear = random(77), passed = (at, now, dt) => now >= at && now - dt < at; let t = -1, full = false, hatch = false, awake = 0; const hub = { x: 0, z: 0 };
    /** The end of the night tide: the current dies, the moon comes through, the eggs open, and their mother wakes to see it. */
    function hatching(dt) {
      const { city, tide } = bay, w = tide.want; w.hush = ease((t - 0.6) / 1.4); if (passed(1.6, t, dt)) { hear.play('deep-hatch', { volume: 0.6 }); w.hatch = -1.0; bay.sky = { ...bay.sky0, uHaze: [.006, .034, .078], uMid: [.010, .068, .132], uTop: [.110, .215, .310] }; } if (passed(1.6, t, dt)) w.hatch = 0; if (passed(4.2, t, dt)) hear.play('deep-little', { volume: 0.6 }); if (passed(9.0, t, dt)) hear.play('swell', { volume: 0.5 }); if (passed(7.0, t, dt)) hear.play('deep-turtle', { volume: 0.45 });
      city.rise = ease((t - 5.4) / 3.4); city.turn = -0.30 * ease((t - 6.4) / 2.6); city.eye = t < 7.3 ? 0 : (t > 10.2 && t < 10.45) || (t > 14.6 && t < 14.8) || (t > 19 && t < 19.2) ? 0 : 0.70 + 0.30 * ease((t - 8.6) / 1.2); city.look = 0.55 * Math.sin((t - 7) * 0.7) * ease((t - 7.4) / 1); city.whirl = 0; city.live = 3.2; city.flood = [0, 0];
      const [hx, hz, hs] = bay.lay.plan.head; if (t > 5.4 && t < 8.6) for (let k = 0; k < 2; k++) if (ear() < dt * 11) place.extra.cloud(hx + ear() * 19 * hs, 0.6 + ear() * 3, hz + 4.6 * hs + ear() * 2, 1.0 + ear() * 1.1, 2.8);
    }
    return {
      prepare() {},
      begin(all, level) { t = 0; full = all; hatch = all && level?.mood === 'tide'; hub.x = bay.last.x; hub.z = bay.last.z; },
      stop() { t = -1; hatch = false; bay.city?.calm(); bay.tide?.rest(); if (bay.city && bay.tide?.on) bay.city.live = 2.3; if (bay.sky0) bay.sky = { ...bay.sky0 }; },
      get time() { return t; },
      update(now, dt, calm) {
        const { city } = bay; awake = damp(awake, t > 0.2 || calm ? 1 : 0, calm ? 1.5 : t < 0 ? 3 : 0.9, dt); U.uWake.value = awake; if (!city) return;
        if (t < 0) { U.uWin.value = damp(U.uWin.value, calm ? bay.woke.calm : bay.woke.play, calm ? 1.2 : 3.5, dt); if (calm) city.live = 2.2; return; }
        t += dt; if (passed(0.05, t, dt)) hear.loops?.({ music: 0.6, hum: 0.10 }, 2.5); if (passed(full ? 15 : 6, t, dt)) hear.loops?.({ music: 0.40, harbour: 0.40 }, 4); U.uWin.value = windows(bay, t);
        for (let i = 0; i < (full ? 14 : 8); i++) if (passed(0.55 + (full ? 2.8 : 1.9) * (i / 13) ** 0.85, t, dt)) hear.play('window', { volume: 0.16 + 0.10 * ear(), rate: NOTES[i % NOTES.length] * (i > 7 ? 2 : 1), pan: -0.4 + 0.8 * ear() });
        if (passed(0.35, t, dt)) hear.play('deep-bloom', { volume: full ? 0.55 : 0.45 }); if (passed(0.9, t, dt)) hear.play('deep-bubbles', { volume: 0.28 });
        // the wave of light: from the lamps through the joints of the floor and every coral
        { const n = Math.min(full ? 5 : 1, Math.floor(Math.max(0, t - 0.4) / 2.6)), a = t - 0.4 - n * 2.6; U.uGlowRing.value.set(hub.x, hub.z, a * 21, a > 0 && a < 3.2 ? 1.25 * ease(a / 0.2) * (1 - ease((a - 1.9) / 1.3)) : 0); }
        city.live = 1 + 2.4 * ease((t - 0.4) / 1.6) - (full ? 0 : 0.8) * ease((t - 5) / 3); city.whirl = full ? ease((t - 1.6) / 2.6) - ease((t - 9.5) / 3) : 0.85 * ease((t - 0.9) / 2.0) * (1 - ease((t - 7) / 3));
        if (bay.tide?.on && !hatch) bay.tide.want.hush = ease((t - 0.2) / 1.0) * (1 - ease((t - 7) / 3));                        // the current holds still while everything shines
        if (hatch) { hatching(dt); return; }
        if (!full) { city.flood = [0.35 * Math.exp(-Math.max(0, t - 1) * 0.6) * ease(t), 0]; return; }
        // the long finish: she wakes
        const { plan } = bay.lay, [hx, hz, hs] = plan.head;
        if (passed(3.3, t, dt)) hear.play('deep-sand', { volume: 0.6 }); if (passed(5.6, t, dt)) hear.play('deep-turtle', { volume: 0.55 }); if (passed(8.2, t, dt)) hear.play('deep-glide', { volume: 0.55 }); if (passed(8.8, t, dt)) hear.play('swell', { volume: 0.5 });
        city.rise = ease((t - 3.4) / 3.2); city.turn = -0.46 * ease((t - 4.4) / 2.4) + 0.62 * ease((t - 8.6) / 3.5); city.eye = t < 5.7 ? 0 : t > 7.35 && t < 7.55 ? 0 : t > 13.2 && t < 13.35 ? 0 : 0.62 + 0.38 * ease((t - 7.6) / 1); city.look = -0.5 * ease((t - 6.0) / 0.5) + 0.7 * ease((t - 6.7) / 0.5) - 0.2 * ease((t - 9) / 1.5);
        city.swim = ease((t - 7.6) / 1.6); city.speed = 7.5 * ease((t - 8.2) / 2.6); city.flood = [0.12, 0.9 * ease((t - 8.0) / 1.6) - 0.35 * ease((t - 13) / 5)];
        // sand runs off her, air comes out from under the shell
        if (t > 3.4 && t < 7.4) for (let k = 0; k < 2; k++) if (ear() < dt * 13) { const u = ear(), x = hx + u * 19 * hs; place.extra.cloud(x, 0.6 + ear() * 3.5, hz + 4.6 * hs + ear() * 2, 1.1 + ear() * 1.2, 2.8); if (ear() < 0.6) bay.bubbles(x, 0.2, hz + 4.2 * hs, 5, 1.6, 11, 0.8, 0.26); }
        { const k = 0.055 * ease((t - 3.2) / 0.8) * (1 - ease((t - 5) / 1)), s = U.uSwim.value; bay.nudge = [Math.sin(t * 47) * k, Math.sin(t * 61) * k + Math.sin(t * 0.72) * 0.42 * s, Math.sin(t * 0.72 + 0.8) * 0.006 * s]; }        // the ground trembles; later everything rises and sinks with her strokes
        if (t > 7.6 && t < 11 && ear() < dt * 9) { const a = ear() * TAU, [cx, cz, rx, rz] = plan.shell; bay.bubbles(cx + Math.cos(a) * rx * 0.86, -0.5, cz + Math.sin(a) * rz * 0.8 - 6, 7, 2.4, 13, 0.9, 0.24); }
        const s = bay.source; for (let i = 0; i < 7; i++) { const a = i * TAU / 7 + t * 0.5, k = ease((t - 2) / 2) * (1 - ease((t - 12) / 4)) * 0.5; if (k > 0.01) fx.sprite(s.x + Math.cos(a) * 2.3, s.y + Math.sin(t * 1.3 + i * 2) * 0.8, s.z + Math.sin(a) * 2.3, 0.30, TEAL, 1.5 * k, MOTE); }
      },
    };
  },
};

/** Vertex shader of her front legs. aInst.x: where in the beat, aInst.y: how much. The tip follows the shoulder. */
const BEAT = /* glsl */`
  { float u = p.x / 24., a = aInst.y * (.62 * sin(aInst.x - u * 1.1) * (.30 + u) + .30); float ca = cos(a * u), sa = sin(a * u); float x = p.x; p.x = x * ca - p.y * sa * .4; p.y += x * sa; float tw = aInst.y * .55 * cos(aInst.x - u * 1.2) * u; p.y += p.z * sin(tw) * .5; n.xy = mat2(ca, sa, -sa, ca) * n.xy;
    float ro = aInst.y * (.90 + .30 * cos(aInst.x)) * smoothstep(0., .35, u), cr = cos(ro), sr = sin(ro), y0 = p.x * 0. + a * u * 24. * .55; p.y -= y0; p.yz = mat2(cr, sr, -sr, cr) * p.yz; n.yz = mat2(cr, sr, -sr, cr) * n.yz; p.y += y0; }      // the broad side turns to us
  `;
