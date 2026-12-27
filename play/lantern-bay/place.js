// One bay with everything in it: still land, the islets of the puzzle, mirrors, prisms and lamps, water, sky and mist.
// It shows whatever arrangement it is given; the rules, the camera and the player's hands are in game.js.
import { dress } from './dress.js';
import { survey } from './land.js';
import { makeFx, DIAL, FLARE, MOTE, RING, SOFT } from './fx.js';
import { makeLight } from './light.js';
import { makeShade } from './shade.js';
import { shaders } from './shaders.js';
import { ADD } from './painter.js';
import { layOut, mirrorAngle } from './view.js';
import { CAST, DYE, signCode } from './colour.js';
import { TAU, clamp, damp, ease, lerp, lin, random } from './tools.js';

const COOL = lin('#7fe6dc');                                                         // the light of a lamp that still waits

const MOST = 12;                                                                  // mirrors in one puzzle

export function openPlace({ painter, models, place, hear }) {
  const { THREE, U, quad, renderer } = painter, { look } = place, { pieces } = place.plan, FLOATS = pieces.floats.map((p) => p[0]), LAND = [...new Set([...pieces.isles.mirror, ...pieces.isles.other, pieces.isles.tree, ...pieces.loose.map((p) => p[0]), pieces.fore])].filter(Boolean), G = { ...shaders(look), ...place.shaders?.(look) }, bin = [], geos = [], V3 = THREE.Vector3; const keep = (x) => { bin.push(x); return x; };
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(50, 1, 1, 900); scene.matrixWorldAutoUpdate = false;
  const mat = (vertexShader, fragmentShader, o = {}, defines = {}) => keep(new THREE.ShaderMaterial({ uniforms: U, vertexShader, fragmentShader, defines: { TAU_: '6.2831853', ...defines }, ...o }));
  const mesh = (g, m, order = 0) => { const o = new THREE.Mesh(g, m); o.renderOrder = order; o.frustumCulled = false; scene.add(o); return o; };
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), S = new V3(), P0 = new V3(), X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1);

  // ───────────────────────── materials ─────────────────────────
  // Solid things come in up to three versions of shader detail. A new version is compiled beside the running picture and takes over when it is ready.
  const detailed = [], versions = {}, tierKey = () => ['FINE', 'RICH'].filter((d) => painter.tier[d]).join(); let detail = tierKey();
  const solidMat = (defines) => { const m = mat(G.SOLID_VERT, G.SOLID_FRAG, {}, { ...defines, ...Object.fromEntries(detail.split(',').filter(Boolean).map((d) => [d, 1])) }); detailed.push([m, defines]); return m; };
  const landMat = solidMat({ SHADED: 1 }), woodMat = solidMat({ INST: 1 }), brassMat = solidMat({ INST: 1, TOUCH: 1 }), globeMat = mat(G.SOLID_VERT, G.GLOBE_FRAG, {}, { INST: 1 });
  function setDetail() {
    const key = tierKey(); if (key === detail) return; versions[detail] ||= detailed.map(([m]) => m); const old = versions[detail]; detail = key;
    const next = versions[key] ||= detailed.map(([, defines]) => mat(G.SOLID_VERT, G.SOLID_FRAG, {}, { ...defines, ...Object.fromEntries(key.split(',').filter(Boolean).map((d) => [d, 1])) }));
    const users = scene.children.filter((o) => detailed.some((_, i) => o.material === old[i] || Object.values(versions).some((v) => v[i] === o.material))), kindOf = (o) => detailed.findIndex((_, i) => Object.values(versions).some((v) => v[i] === o.material));
    const was = users.map((o) => o.material), kinds = users.map(kindOf); users.forEach((o, n) => { o.material = next[kinds[n]]; }); const ready = renderer.compileAsync(scene, cam); users.forEach((o, n) => { o.material = was[n]; });
    ready.then(() => { if (detail === key && !gone) users.forEach((o, n) => { o.material = next[kinds[n]]; }); });
  }
  let gone = false;

  // ───────────────────────── models, many of each ─────────────────────────
  const geometry = (d, extra = {}) => {
    const g = keep(new THREE.BufferGeometry()); geos.push(g); g.setAttribute('position', new THREE.BufferAttribute(d.position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(d.normal, 4, true)); g.setAttribute('aCol', new THREE.BufferAttribute(d.color, 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(d.mat, 4, true));
    for (const k in extra) g.setAttribute(k, extra[k]); g.setIndex(new THREE.BufferAttribute(d.index, 1)); return g;
  };
  const live = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
  const many = (g, m, n, order = 0) => { const o = new THREE.InstancedMesh(g, m, n); o.count = 0; o.renderOrder = order; o.frustumCulled = false; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(o); return o; };
  /** Land: a model that may stand in several places and knows its own shadows. */
  const landPool = {}, lists = [];                                                 // kinds: full, fine (grass, needles), low (fewer facets, for phones), dim (coarse, for the reflection)
  function land(name, most) {
    if (landPool[name] || !models[name]) return landPool[name];
    const only = models[name] === models[name + '_low'];        // only: the full model is not here (models.js), the light one does its work
    const parts = [name, name + '_fine', name + '_low', name + '_dim'].filter((k) => models[k] && !(only && k === name)).map((k) => { const d = models[k], g = geometry(d, { aBase: live(most, 1) }), dots = keep(new THREE.BufferGeometry()); dots.setAttribute('position', g.attributes.position); dots.setAttribute('normal', g.attributes.normal); const o = many(g, landMat, most, 5), kind = k.slice(name.length + 1) || 'full'; lists.push({ mesh: o, kind, only, hasLow: !!models[name + '_low'], hasDim: !!models[name + '_dim'], far: /headland|archland|stacks/.test(name) }); return { mesh: o, dots, count: d.count, kind, bases: new Float32Array(most) }; });
    const p = models[name].position; let r = 0; for (let i = 0; i < p.length; i += 3) r = Math.max(r, p[i] ** 2 + p[i + 1] ** 2 + p[i + 2] ** 2); return landPool[name] = { only, parts, spots: [], most, r: Math.sqrt(r), key: '' };
  }
  /** Things to play with and boats: aInst.x is touch or light, aInst.y the order in which windows wake. */
  const prop = (name, m, n, order = 0, extra = {}) => Object.assign(many(geometry(models[name], { aInst: live(n, 2), ...extra }), m, n, order), { name });
  const mirrorBase = prop('mirror_base', brassMat, MOST), mirrorHead = prop('mirror_head', brassMat, MOST), mirrorPin = prop('mirror_pinion', brassMat, MOST), mirrorGlass = prop('mirror_glass', mat(G.SOLID_VERT, G.GLASS_FRAG, {}, { INST: 1 }), MOST);
  const lampBase = prop('lamp_base', woodMat, 4), lampGlobe = prop('lamp_globe', globeMat, 4), prismBase = prop('prism_base', woodMat, 4), prismGlass = prop('prism_glass', mat(G.SOLID_VERT, G.GLASS_FRAG, {}, { INST: 1, PRISM: 1, CUT: 1 }), 4, 0, { aCut: cutCorners(models.prism_glass) });
  const lens = prop('lens', globeMat, 1), boats = Object.fromEntries(FLOATS.map((k) => [k, prop(k, woodMat, 8)]));
  // the hint: a mirror of light that stands the way the real one should
  const LIT = { ...ADD(THREE), blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide }, ghostMat = mat(G.SOLID_VERT, G.GHOST_FRAG, LIT, { INST: 1 }), ghost = many(mirrorHead.geometry, ghostMat, 1, 9), ghostPane = many(mirrorGlass.geometry, mat(G.SOLID_VERT, G.GHOST_FRAG, LIT, { INST: 1, FILL: 1 }), 1, 8.9), hoops = many(hoop(), ghostMat, 3, 9), GHOST = [ghost, ghostPane, hoops]; ghost.count = ghostPane.count = 1; hoops.count = 3; for (const o of GHOST) o.visible = false;          // three plain hoops, and on `high` the whole frame of the mirror with them (for a phone it is too many triangles for too few pixels): the smaller the mirror is on the screen, the further they stand apart, and the thicker the line
  function hoop() { const g = keep(new THREE.TorusGeometry(1, 0.055, 6, 32)), n = g.attributes.position.count, zero = () => new THREE.BufferAttribute(new Uint8Array(n * 4), 4, true); g.deleteAttribute('uv'); g.setAttribute('aCol', zero()); g.setAttribute('aMat', zero()); g.setAttribute('aInst', live(3, 2)); geos.push(g); return g; }
  const wish = { mirror: null, angle: 0, glow: 0, left: 0, wait: 0, px: 40 };   // px: how large the mirror is on the screen (radius in CSS pixels)
                  // wait: until the spark of the hint is there (guide.js)
  /** Corner coordinates on every cut face of the prism, for its bright edges. */
  function cutCorners(d) {
    const out = new Float32Array(d.count * 2).fill(0.5), faces = {}; for (let i = 0; i < d.count; i++) (faces[[0, 1, 2].map((k) => Math.round(d.normal[i * 4 + k] / 6)).join()] ||= []).push(i);
    for (const f of Object.values(faces)) if (f.length === 4) { const p = f.map((i) => new V3().fromArray(d.position, i * 3)), n = new V3(...d.normal.subarray(f[0] * 4, f[0] * 4 + 3)).normalize(), mid = p.reduce((a, b) => a.add(b), new V3()).multiplyScalar(0.25), u = p[0].clone().sub(mid).normalize(), v = n.clone().cross(u); f.map((i, k) => [i, Math.atan2(p[k].clone().sub(mid).dot(v), p[k].clone().sub(mid).dot(u))]).sort((a, b) => a[1] - b[1]).forEach(([i], k) => { out[i * 2] = k === 1 || k === 2 ? 1 : 0; out[i * 2 + 1] = k > 1 ? 1 : 0; }); }
    return new THREE.BufferAttribute(out, 2);
  }

  // ───────────────────────── sky, water, mist ─────────────────────────
  const rnd = random(20); mesh(keep(new THREE.SphereGeometry(600, 24, 16)), mat('varying vec3 vP; void main() { vP = position + vec3(cameraPosition.x, 0., cameraPosition.z); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); gl_Position.z = gl_Position.w * .99999; }', G.SKY_FRAG, { side: THREE.BackSide, depthWrite: false }), 7);
  const coast = mesh(place.hills(THREE, keep), mat(G.HILL_VERT || 'attribute float aK; varying float vK; varying vec3 vP; void main() { vK = aK; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', G.HILL_FRAG, { side: THREE.DoubleSide }), 6);
  const water = mesh(keep(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2)), mat(G.WATER_VERT || 'uniform float uTide; varying vec3 vP; void main() { vP = position + vec3(0., uTide, 0.); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }', G.WATER_FRAG), 5.5);
  const mistGeo = keep(new THREE.InstancedBufferGeometry()); mistGeo.index = quad.index; mistGeo.setAttribute('position', quad.attributes.position); const mist = mesh(mistGeo, mat(G.MIST_VERT, G.MIST_FRAG, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), 10);
  const fx = makeFx({ painter, mat, mesh, keep, G }), shade = makeShade({ THREE, renderer, U, moon: painter.tier.moon });

  // Where stone meets water: photograph the rocks from above and blur the picture into a soft distance.
  const shore = [0, 1].map(() => keep(painter.rt(640, 640, { type: THREE.UnsignedByteType }))); U.uShore.value = shore[0].texture;
  const shoreMat = mat('uniform vec4 uMap; uniform float uTide; varying float vY; void main() { vec4 w = instanceMatrix * vec4(position, 1.); vY = w.y - uTide; gl_Position = vec4((w.xz - uMap.xy) / uMap.zw * 2. - 1., 0., 1.); }', 'varying float vY; void main() { if (vY < -.25 || vY > 1.6) discard; gl_FragColor = vec4(1.); }', { side: THREE.DoubleSide, depthTest: false });
  const blur = keep(painter.screen('uniform sampler2D uTex; uniform vec2 uDir; void main() { float s = 0., w = 0.; for (float i = -8.; i <= 8.; i++) { float k = exp(-i * i / 26.); s += texture2D(uTex, vUv + uDir * i).r * k; w += k; } gl_FragColor = vec4(s / w); }', { uTex: { value: null }, uDir: { value: new THREE.Vector2() } }));
  const solids = [];                                                                // land without grass and needles: what throws shadows and meets the water
  function only(list, run) { const was = scene.children.map((c) => c.visible); for (const c of scene.children) c.visible = list.includes(c); run(); scene.children.forEach((c, i) => { c.visible = was[i]; }); }
  function drawShore() {
    only(solids, () => { scene.overrideMaterial = shoreMat; renderer.setClearColor(0, 0); renderer.setRenderTarget(shore[0]); renderer.clear(); renderer.render(scene, painter.flatCam); scene.overrideMaterial = null; });
    for (const [from, to, x, y] of [[0, 1, 0.082 / U.uMap.value.z, 0], [1, 0, 0, 0.082 / U.uMap.value.w]]) { blur.uniforms.uTex.value = shore[from].texture; blur.uniforms.uDir.value.set(x, y); painter.pass(blur, shore[to]); }
    renderer.setRenderTarget(null);
  }

  // ───────────────────────── arranging a puzzle ─────────────────────────
  const bay = { things: [], mirrors: [], lamps: [], prisms: [], source: new V3(), reach: () => 95, lay: null, up: 1, woke: { calm: 1.05, play: 0 }, late: 0, /* the lamp that was lit last, or the first */ get last() { return bay.lamps[bay.late] || bay.source; } }, maps = {}, afloat = [];
  const light = makeLight({ fx, look, bay });
  const survey_ = (kind) => (maps[kind] ||= survey(models, (place.plan[kind] || place.plan.tall).still, place.plan[kind] ? kind : 'tall'));

  /** Puts a level on the water, with the mirrors in these positions. up: 0 while everything is still under water. night: 0 evening ... 1 before dawn. clear: which rocks and leaves must not be there, because the small guest needs the room (friends.js). ship: one more boat (remember.js). bay.woke: how many windows are lit behind the menus and while somebody plays, 0 to 1.05. */
  function arrange(level, kind, turns, up = 1, night = 0, clear = null, ship = null) {
    const lay = layOut(level, kind), plan = lay.plan, look_ = dress(lay, survey_(kind), level.seed || 1, clear); Object.assign(bay, { lay, up, reach: look_.reach, extras: look_.extras, afloat, night, moving: true }); bay.source.set(...plan.source); light.clear(); fx.clear(); wish.mirror = null;
    { // the sky of this hour; from one puzzle to the next it changes gently (moveRest)
      const mood = place.moods?.[level.mood], n = mood?.nights || look.nights, k = Math.min(night, 0.999) * (n.length - 1), i = Math.floor(k), mix = (name) => n[i][name].map((v, j) => lerp(v, n[i + 1][name][j], k - i)), [m0, m1] = mood?.moon?.[lay.kind] || plan.moon; bay.lift = lay.lift; if (!bay.shown) U.uLift.value = lay.lift; bay.sky = { uHaze: mix('haze'), uMid: mix('mid'), uTop: mix('top'), uMoonAt: new V3(lerp(m0[0], m1[0], night), lerp(m0[1], m1[1], night) - 0.75 * lay.lift, -1).normalize().toArray() };
      bay.sky0 = { ...bay.sky }; if (!bay.shown) { bay.shown = true; for (const k in bay.sky) U[k].value.set(...bay.sky[k]); } }
     U.uMoonDir.value.set(...place.moonlight).normalize(); U.uHeart.value.set(plan.still[0][1] + 6, 0, plan.still[0][2] + 6); U.uMap.value.set(...plan.map);
    mistGeo.setAttribute('iPos', new THREE.InstancedBufferAttribute(new Float32Array(plan.mist.flatMap((b, i) => [b[0], 0, b[1], i * 0.137 % 1])), 4)); mistGeo.setAttribute('iSize', new THREE.InstancedBufferAttribute(new Float32Array(plan.mist.flatMap((b) => [b[2], b[3]])), 2)); mistGeo.instanceCount = plan.mist.length;
    // things
    bay.things = lay.things.map((t, i) => ({ ...t, id: t.kind[0] + i, i, on: false, incoming: null, met: [], lit: 0 }));
    for (const k of ['mirror', 'lamp', 'prism', 'pane']) { bay[k + 's'] = bay.things.filter((t) => (k === 'mirror' ? t.i < lay.puzzle.mirrors : t.kind === k)); bay[k + 's'].forEach((t, i) => { t.n = i; }); }                   // bay.mirrors: everything the player turns, shells too (they stand behind the mirrors)
    bay.mirrors.forEach((m, i) => { Object.assign(m, { vel: 0, lift: 0, liftV: 0, touch: 0, glow: 0, tilt: 0, held: false, sway: 0, slip: null, graze: 0, hover: 0, chosen: 0, spin: i ? 0 : lay.spin }); m.angle = m.goal = mirrorAngle(lay, turns[i] - m.spin); });
    for (const t of bay.things) if (t.kind === 'shell') { Object.assign(t, { twin: bay.things[lay.puzzle.twin[t.i]], sent: [], wall: null, carry: 0 }); if (t.i >= bay.mirrors.length) t.angle = mirrorAngle(lay, t.value); }                  // see lookAngle in view.js, shells.js
    bay.lamps.forEach((l, i) => { Object.assign(l, { glow: 0, flash: 0, awake: false, tint: l.value ? DYE[l.value] : look.lamps[i % look.lamps.length], rest: l.value ? DYE[l.value] : look.asleep, shiver: 0, spill: (r, k) => (l.value ? fx.glow(l.x, l.z, r, CAST[l.value], 0.8 * k) : fx.spot(l.x, l.z, r, k)) }); U.uLampPos.value[i].set(l.x, l.y, l.z); U.uLampCol.value[i].set(0, 0, 0); }); U.uLamps.value = bay.lamps.length; bay.prisms.forEach((p) => { p.yaw = 0; });
    // land
    for (const k in landPool) landPool[k].spots = []; solids.length = 0;
    const stand = (name, s, most) => { const p = land(name, most); if (p && p.spots.length < p.most) p.spots.push(s); };
    for (const [name, x, z, turn, size = 1] of plan.still) stand(name, { x, y: 0, z, turn, size, wait: -1 }, name === 'knoll' ? 8 : 3);
    const order = bay.things.map((t, i) => (bay.brisk ? bay.things.filter((q) => q.z < t.z).length : i) / Math.max(1, bay.things.length)); for (const o of lay.islands) { const first = Math.min(...o.on.map((i) => order[i])); for (const i of o.on) order[i] = first; } /* a turning island comes up with everything on it */ bay.things.forEach((t, i) => { t.wait = order[i]; }); /* brisk: from the back to the front */ look_.isles.forEach((s) => stand(s.model, { ...s, wait: order[s.i] }, 8)); afloat.length = 0;
    for (const e of look_.extras) if (e.floats) afloat.push({ ...e, wait: rnd() }); else stand(e.model, Object.assign(e, { y: e.model === 'lilies' ? place.moods?.[level.mood]?.tide || 0 : place.lifts?.(e.model, level) ?? e.y, wait: rnd() }), 8);         // leaves float on the high tide
    if (ship) afloat.push(ship); for (const [model, x, z, turn, y = 0, size = 1] of plan.boats) afloat.push({ model, x, y, z, turn, size, wait: -1 });                      // y: some boats fly
    let base = 0; const parts = [];
    for (const k in landPool) { const p = landPool[k]; p.key = ''; for (const q of p.parts) { q.mesh.count = 0; if (p.spots.length && q.kind === (p.only ? 'low' : 'full')) solids.push(q.mesh); p.spots.forEach((s, i) => { q.bases[i] = base; parts.push({ dots: q.dots, base, where: matrix(s, new THREE.Matrix4(), 1) }); base += q.count; }); } }
    writeLand(1, true); only(solids, () => shade.bake(scene, parts, base, P0.set(plan.map[0] + plan.map[2] / 2, 0, plan.map[1] + plan.map[3] / 2), 62)); writeLand(up, true); drawShore(); extra?.arrange?.(bay, level, night);
    for (const o of [mirrorBase, mirrorPin]) o.count = bay.mirrors.length; for (const o of [mirrorHead, mirrorGlass]) o.count = bay.mirrors.filter((m) => m.kind === 'mirror').length; lampBase.count = lampGlobe.count = bay.lamps.length; prismBase.count = prismGlass.count = bay.prisms.length; lens.count = 1;
    for (const k of FLOATS) boats[k].count = Math.min(8, afloat.filter((a) => a.model === k).length);
  }
  /** How far a piece has come out of the water: one after the other, each with a small bounce. */
  const risen = (s, up) => (s.wait < 0 ? 1 : ease(clamp(up * 1.75 - s.wait * 0.75))), DEEP = 5.5 - (place.sea || 0);
  const matrix = (s, m, up) => m.compose(P0.set(s.x, s.y - (1 - risen(s, up)) * DEEP, s.z), Q.setFromAxisAngle(Y, s.turn), S.setScalar(s.size));
  const view = new THREE.Frustum(), ball = new THREE.Sphere();
  /** Writes where the land stands. all: also what the camera does not see (for shadows and shore line). */
  function writeLand(up, all) {
    if (!all) view.setFromProjectionMatrix(M4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const k in landPool) {
      const p = landPool[k]; if (!p.spots.length) continue; let key = up < 1 ? up.toFixed(4) : 'up'; const shown = [];
      p.spots.forEach((s, i) => { if (all || view.intersectsSphere(ball.set(P0.set(s.x, s.y, s.z), p.r * s.size + 0.5)) || view.intersectsSphere(ball.set(P0.set(s.x, -s.y, s.z), p.r * s.size + 0.5))) { shown.push(i); key += ',' + i; } }); if (all) key = 'all ' + up; if (key === p.key) continue; p.key = key;
      for (const q of p.parts) { q.mesh.count = shown.length; shown.forEach((i, n) => { q.mesh.setMatrixAt(n, matrix(p.spots[i], M4, up)); q.mesh.geometry.attributes.aBase.setX(n, q.bases[i]); }); q.mesh.instanceMatrix.needsUpdate = q.mesh.geometry.attributes.aBase.needsUpdate = true; }
    }
  }
  for (const k of LAND) land(k, 8);

  // ───────────────────────── things that move ─────────────────────────
  const sink = (t) => (1 - risen(t, bay.up)) * DEEP;
  function moveMirrors(t, dt) {
    for (const m of bay.mirrors) {
      const i = m.n;
      if (m.held) { m.vel = 0; m.angle = damp(m.angle, m.goal, 60, dt); m.lift = damp(m.lift, 0.04, 12, dt); }
      else { const n = Math.max(1, Math.ceil(dt / 0.009)), h = dt / n; for (let k = 0; k < n; k++) { m.vel += ((m.goal + (m.sway || 0) - m.angle) * 150 - m.vel * 15) * h; m.angle += m.vel * h; m.liftV += (-m.lift * 190 - m.liftV * 15) * h; m.lift += m.liftV * h; } }   // a heavy gear that falls into its notch
      m.touch = damp(m.touch, m.held ? 0.8 : 0, m.held ? 20 : 5, dt); m.lit = damp(m.lit, m.incoming !== null ? 1 : 0, 9, dt); m.glow = Math.max(damp(m.glow, m.hover, 16, dt), 0);
      let tilt = 0; if (m.incoming !== null && m.fromSource) { const c = Math.abs(Math.cos(m.angle - m.incoming)); tilt = Math.min(0.42, 0.5 * Math.atan2(bay.source.y - m.y, Math.hypot(bay.source.x - m.x, bay.source.z - m.z)) / Math.max(c, 0.5)) * -Math.sign(Math.cos(m.angle - m.incoming)); }
      m.tilt = damp(m.tilt, tilt, 9, dt); const s = m.size, low = m.y - sink(m), y = low + Math.max(m.lift, -0.03) * 0.8 * s, hot = m.touch * 0.35 + m.glow * 0.20 + m.chosen * 0.16 + m.graze * 0.22;
      Q.setFromAxisAngle(Y, Math.PI / 2 - m.angle); P0.set(m.x, y, m.z); mirrorHead.setMatrixAt(i, M4.compose(P0, Q, S.setScalar(s * (1 + 0.05 * m.touch)))); Q2.setFromAxisAngle(X, -m.tilt); mirrorGlass.setMatrixAt(i, M4.compose(P0, Q.multiply(Q2), S));
      mirrorBase.setMatrixAt(i, M4.compose(P0.set(m.x, low, m.z), Q.identity(), S.setScalar(s)));
      Q.setFromAxisAngle(Y, 0.6); Q2.setFromAxisAngle(Z, m.angle * 26 / 11); P0.set(m.x + 0.86 * s, low - 0.98 * s, m.z + 0.62 * s); mirrorPin.setMatrixAt(i, M4.compose(P0, Q.multiply(Q2), S.setScalar(s)));
      for (const o of [mirrorHead, mirrorPin]) o.geometry.attributes.aInst.setXY(i, hot, 0); mirrorBase.geometry.attributes.aInst.setXY(i, hot * 0.4, 0); mirrorGlass.geometry.attributes.aInst.setXY(i, m.lit * (1 + m.touch * 0.3), 0);
      if (m.lit > 0.01) { const f = 0.88 + 0.12 * Math.sin(t * 3.1 + i * 2); fx.sprite(m.x, y, m.z, 1.35 * s, look.gold, 0.42 * m.lit * f, FLARE, 0.02 + 0.015 * Math.sin(t * 0.4 + i)); fx.sprite(m.x, y, m.z, 2.0 * s, look.warm, 0.04 * m.lit, SOFT); fx.spot(m.x, m.z, 4.5 * s, 0.30 * m.lit); }
      // edge-on: the light slides past on both sides, and the ring glints where it comes and where it goes
      if (m.slip !== null) m.slid = m.slip; m.graze = damp(m.graze, m.slip !== null ? 1 : 0, 9, dt); if (m.graze > 0.01) { const f = m.graze * (0.86 + 0.14 * Math.sin(t * 4.3 + i * 2)), c = Math.cos(m.slid) * 1.02 * s, n = Math.sin(m.slid) * 1.02 * s; for (const side of [-1, 1]) { fx.sprite(m.x + c * side, y, m.z + n * side, 0.85 * s, look.gold, 0.85 * f, FLARE, 0.06); fx.sprite(m.x + c * side, y, m.z + n * side, 1.1 * s, look.warm, 0.22 * f, SOFT); } fx.spot(m.x, m.z, 3.4 * s, 0.22 * m.graze); }
      // the ring round its foot: soft under the mouse, clear for the keys, with eight marks while it is being turned
      const foot = low - 1.42 * s, dial = Math.max(m.held ? 1 : 0, m.chosen); m.dial = damp(m.dial || 0, dial, 12, dt); if (m.glow > 0.02) fx.sprite(m.x, foot, m.z, 1.55 * s, look.gold, 0.42 * m.glow * (1 - m.dial), RING); if (m.dial > 0.02) fx.sprite(m.x, foot, m.z, 1.75 * s, look.gold, 0.85 * m.dial, DIAL, ((mirrorAngle(bay.lay, 0) / TAU * 16) % 1 + 1) % 1 * 0.98);
    }
    for (const o of [mirrorHead, mirrorGlass, mirrorPin, mirrorBase]) { o.instanceMatrix.needsUpdate = true; o.geometry.attributes.aInst.needsUpdate = true; }
    // the wish: how the mirror of the hint should stand
    wish.left -= dt; wish.wait -= dt; const on = wish.mirror && wish.left > 0 && wish.wait <= 0; wish.glow = damp(wish.glow, on ? 1 : 0, on ? 5 : 8, dt); const seen = wish.glow > 0.02 && !!wish.mirror && wish.mirror.kind !== 'shell'; for (const o of GHOST) o.visible = seen; ghost.visible &&= !painter.tier.low;
    if (seen) {
      const m = wish.mirror, far = clamp((42 - wish.px) / 20), fresh = wish.wait < 0 ? 1 - ease((-wish.wait - 1.2) / 0.8) : 0, b = wish.glow * (0.74 + 0.26 * Math.sin(t * 3.4)) * (0.85 + 0.25 * far + 0.35 * fresh);      // far: a small mirror; fresh: the hint has just come and the rest is dark
      P0.set(m.x, m.y, m.z); Q.setFromAxisAngle(Y, Math.PI / 2 - wish.angle); ghost.setMatrixAt(0, M4.compose(P0, Q, S.setScalar(m.size * (1.07 + 0.04 * far)))); for (let i = 0; i < 3; i++) hoops.setMatrixAt(i, M4.compose(P0, Q, S.setScalar(m.size * (1.07 + 0.04 * far + (i - 1) * (0.045 + 0.040 * far))))); ghostPane.setMatrixAt(0, M4.compose(P0, Q, S.setScalar(m.size * 1.05)));
      for (const o of GHOST) o.instanceMatrix.needsUpdate = true; mirrorHead.geometry.attributes.aInst.setY(0, 0); U.uGhost.value = b;
      fx.sprite(m.x, m.y, m.z, (2.4 + 0.8 * far) * m.size, look.warm, (0.14 + 0.05 * far + 0.05 * fresh) * b, SOFT); fx.sprite(m.x, m.y - 1.42 * m.size, m.z, (1.75 + 0.25 * far) * m.size, look.gold, (0.62 + 0.45 * far + 0.25 * fresh) * b, RING); fx.spot(m.x, m.z, 6, (0.5 + 0.3 * far) * b); }
  }

  /** Returns how many lamps burn; `woke` is called for each lamp that starts to. */
  function moveLamps(t, dt, stay, woke) {
    let lit = 0;
    for (const l of bay.lamps) {
      const on = l.on || stay; l.glow = clamp(l.glow + (on ? dt / 0.45 : -dt / 0.6)); const was = l.awake; l.awake = l.glow > (was ? 0.35 : 0.65) && on; if (l.awake) lit++;
      if (l.awake && !was) { l.flash = 1; fx.ripple(l.x, l.z, 0.55, 1.0, 2.6, 3.4); fx.ripple(l.x, l.z, 0.3, 0.8, 2.0, 3.4, 0.25); for (let k = 0; k < 26; k++) { const a = rnd() * TAU, v = 0.5 + rnd() * 1.9; fx.spark(l.x, l.y, l.z, Math.cos(a) * v, 0.8 + rnd() * 2.2, Math.sin(a) * v, 0.9 + rnd() * 1.1, 0.08 + rnd() * 0.08, l.value ? l.tint : look.gold, 0.6, 1.6); } woke(l, bay.lamps.filter((q) => q.awake).length); }
      l.flash = damp(l.flash, 0, 2.6, dt); const y = l.y - sink(l), e = ease(l.glow), k = e * (1 + 1.3 * l.flash) * (1 + 0.03 * Math.sin(t * 5 + l.n * 2)); M4.compose(P0.set(l.x, y, l.z), Q.setFromAxisAngle(Y, l.n * 0.4), S.setScalar(l.size)); lampBase.setMatrixAt(l.n, M4); lampGlobe.setMatrixAt(l.n, M4);
      l.shiver = damp(l.shiver, l.got && !on ? 1 : 0, 7, dt); lampGlobe.geometry.attributes.aInst.setXY(l.n, e + 0.7 * l.flash, signCode(l.value, l.got >> 1, l.shiver));   // shiver: light reaches it, but not the one it wishes for
      U.uLampCol.value[l.n].set(...(l.value ? CAST[l.value] : l.tint)).multiplyScalar(3.9 * k);
      // Asleep, one rule in every bay: no warm light, a cool core in the glass and a thin ring round its foot. So one sees at once what has to be reached, and warm light on a lamp means that it is done.
      const wait = (1 - e) * (y > (place.sea || 0) + 0.5 ? 1 : 0); if (wait > 0.01) {
        const b = 0.80 + 0.20 * Math.sin(t * 1.3 + l.n * 1.7), c = l.value ? l.tint : COOL, near = l.near * (1 - l.shiver), s = l.size, dx = cam.position.x - l.x, dy = cam.position.y - y, dz = cam.position.z - l.z, q = 0.62 * s / Math.hypot(dx, dy, dz);
        fx.sprite(l.x + dx * q, y + dy * q, l.z + dz * q, 0.42 * s, c, (l.value ? 0.25 : 0.95) * wait * b, MOTE); fx.sprite(l.x, y, l.z, 1.55 * s, c, 0.17 * wait * b, SOFT); fx.sprite(l.x, y - 1.36 * s, l.z, 1.3 * s, COOL, 0.42 * wait, RING);
        if (near > 0.01) { const w = l.value ? l.tint : look.gold; fx.sprite(l.x, y, l.z, 1.7 * s, w, 0.75 * near * wait, SOFT); fx.sprite(l.x, y, l.z, 1.3 * s, w, 0.8 * near * near * wait, FLARE, 0.03); }      // light that swings towards it: warmer, warmer. No glow for a lamp that has the wrong light: it stays dull and only its glass sputters (colour.js)
        l.value ? l.spill(3.4 * s, 0.10 * wait * b) : fx.glow(l.x, l.z, 3.4 * s, COOL, 0.16 * wait * b);
      } if (k < 0.004) continue;
      fx.sprite(l.x, y, l.z, 2.5 * l.size, l.tint, 0.24 * k, SOFT); fx.sprite(l.x, y, l.z, 1.6 * l.size, l.value ? l.tint : look.gold, 0.33 * k, FLARE, 0.06); l.spill(9.5 * l.size * (0.55 + 0.45 * e), 1.5 * k);
    }
    for (const p of bay.prisms) {
      p.lit = damp(p.lit, p.on ? 1 : 0, 8, dt); if (p.incoming !== null) { const d = Math.PI * -0.5 - p.incoming - p.yaw; p.yaw += Math.atan2(Math.sin(d * 3), Math.cos(d * 3)) / 3 * (1 - Math.exp(-6 * dt)); }        // the crystal turns a corner to the light
      const y = p.y - sink(p); M4.compose(P0.set(p.x, y, p.z), Q.setFromAxisAngle(Y, p.yaw), S.setScalar(p.size)); prismGlass.setMatrixAt(p.n, M4); prismBase.setMatrixAt(p.n, M4.compose(P0, Q.identity(), S)); prismGlass.geometry.attributes.aInst.setXY(p.n, p.lit, 0); if (p.lit < 0.01) continue;
      fx.sprite(p.x, y, p.z, 1.7, look.gold, 0.38 * p.lit, FLARE, 0.1 + 0.02 * Math.sin(t * 0.5)); for (let k = 0; k < 5; k++) { const a = t * 0.25 + k * 0.34; fx.sprite(p.x + Math.cos(a) * 0.75, y + (k - 2) * 0.16, p.z + Math.sin(a) * 0.75, 0.75, look.spectrum[k], 0.20 * p.lit, SOFT); } fx.spot(p.x, p.z, 5.5, 0.4 * p.lit);
    }
    for (const o of [lampBase, lampGlobe, prismBase, prismGlass]) { o.instanceMatrix.needsUpdate = true; o.geometry.attributes.aInst.needsUpdate = true; } return lit;
  }

  let lensTurn = 0; const counts = {};
  function moveRest(t, dt, flare) {
    const soft = 1 - Math.exp(-1.6 * dt); for (const k in bay.sky) { const u = U[k].value, to = bay.sky[k]; u.set(lerp(u.x, to[0], soft), lerp(u.y, to[1], soft), lerp(u.z, to[2], soft)); } U.uLift.value = lerp(U.uLift.value, bay.lift || 0, soft);                  // uLift: how much more from above this puzzle is seen; what hangs high in the sky comes down with it
    extra?.move?.(t, dt); const s = bay.source; lensTurn += dt * 0.5; lens.setMatrixAt(0, M4.compose(s, Q.setFromAxisAngle(Y, lensTurn), S.setScalar(1))); lens.instanceMatrix.needsUpdate = true; lens.geometry.attributes.aInst.setXY(0, 1.15 + flare, 0); lens.geometry.attributes.aInst.needsUpdate = true;
    fx.sprite(s.x, s.y, s.z, 5.2 + 3 * flare, look.warm, 0.52 + 0.5 * flare, SOFT); fx.sprite(s.x, s.y, s.z, 4.6 + 4 * flare, look.gold, 0.75 + flare, FLARE, 0.03 + 0.02 * Math.sin(t * 0.3)); fx.spot(s.x, s.z, 8, 0.5 + flare);
    for (const k of FLOATS) counts[k] = 0; for (const f of afloat) { const i = counts[f.model]++, p = t * 0.8 + i * 2 + f.x, o = boats[f.model]; if (i >= 8) continue; Q.setFromAxisAngle(Y, f.turn + Math.sin(p * 0.31) * 0.06); Q2.setFromAxisAngle(Z, Math.sin(p) * (0.045 + 0.09 * U.uWind.value) * (place.lights[f.model]?.[4] ? 2.4 : 1)); o.setMatrixAt(i, M4.compose(P0.set(f.x, (f.y || 0) + U.uTide.value + Math.sin(p * 0.9) * (0.035 + 0.05 * U.uWind.value) - (1 - risen(f, bay.up)) * (DEEP - 2.5), f.z), Q.multiply(Q2), S.setScalar(f.size))); (f.m ||= new THREE.Matrix4()).copy(M4);                                                   // f.m: for what rides on it
      // a lantern burns on every boat, and buoys blink: a few warm points in the sleeping bay
      if (!place.lights[f.model]) { o.geometry.attributes.aInst.setXY(i, 0, 2); continue; }
      const [lx, ly, lz, glow, blinks] = place.lights[f.model], past = (U.uWoke.value.z - Math.hypot(f.x - U.uWoke.value.x, f.z - U.uWoke.value.y)) / 25, on = (blinks ? ease(Math.sin(p * 1.7) * 3 - 1.4) : 0.8 + 0.12 * Math.sin(p * 5.3) * Math.sin(p * 2.9)) + (past > 0 ? 0.35 + 2.4 * ease(past / 0.12) * Math.exp(-past * 1.5) : 0) /* the wave of the finish: past = seconds since it came by */, y = Math.sin(p * 0.9) * 0.035 - (1 - risen(f, bay.up)) * (DEEP - 2.5); o.geometry.attributes.aInst.setXY(i, 0, on > 0.25 ? -1 - (f.tone || 0) : 2 + (f.tone || 0));
      if (y > -0.4) { const c = Math.cos(f.turn), n = Math.sin(f.turn), x = f.x + (lx * c + lz * n) * f.size, z = f.z + (lz * c - lx * n) * f.size; fx.sprite(x, y + (f.y || 0) + ly * f.size, z, glow * (1 + 0.25 * Math.max(0, on - 1)), look.warm, 0.34 * on, SOFT); if (on > 1.05) fx.sprite(x, y + (f.y || 0) + ly * f.size, z, glow * 1.1, look.gold, 0.55 * (on - 1), FLARE, 0.03); if (past > 0 && past - dt <= 0) fx.ripple(f.x, f.z, 0.4, 1, 2.2, 2.6); fx.spot(x, z, 3.2 + Math.max(0, on - 1), 0.24 * on); } }
    for (const k of FLOATS) { boats[k].instanceMatrix.needsUpdate = true; boats[k].geometry.attributes.aInst.needsUpdate = true; }
    if (Math.floor(t / 1.9) !== Math.floor((t - dt) / 1.9) && bay.lay) { const w = bay.lay.plan.water, a = w[Math.floor(rnd() * w.length)], b = w[Math.floor(rnd() * w.length)], k = rnd(); fx.ripple(lerp(a[0], b[0], k), lerp(a[1], b[1], k), 0.22, 0.05, 0.8, 3.4); }            // fish and drips, now and then
  }

  // What only this bay has: kit.things(api) may return { arrange(bay, level), move(t, dt), dispose() }.
  const api = { hear, survey: survey_, geos, brassMat, mirrorParts: [mirrorBase, mirrorHead, mirrorPin, mirrorGlass], THREE, painter, scene, cam, fx, bay, look, models, mesh, mat, many, geometry, live, keep, prop, G, sink, wish, materials: { land: landMat, wood: woodMat, brass: brassMat, globe: globeMat } }, extra = place.things?.(api, hear);

  return {
    coast, sea: place.sea || 0, reflect: place.reflect ?? true, scene, cam, fx, light, bay, lists, extra, water, mist, wish, dryNames: place.dry || [], dry: [...GHOST, ...(place.dry ? scene.children.filter((o) => place.dry.includes(o.name)) : []), ...(extra?.dry || [])], geos, models, look, mesh, mat, many, geometry, live, keep, prop, G, U, THREE, wood: woodMat, floats: FLOATS, flat: fx.flat, rings: fx.rings, ringCount: fx.ringCount, arrange, setDetail, survey: survey_,
    /** The other half of the models has come (addTwins): the land is made again. The puzzle has to be arranged again after this. */
    grow() { for (const k in landPool) { for (const { mesh: o, dots } of landPool[k].parts) { scene.remove(o); o.geometry.dispose(); dots.dispose(); o.dispose(); lists.splice(lists.findIndex((l) => l.mesh === o), 1); } delete landPool[k]; } },
    /** Lets everything rise or sink: up from 0 to 1. */
    lift(up) { if (up === bay.up && !bay.moving) return; const was = bay.up; bay.up = up; writeLand(up, true); drawShore(); bay.moving = up > 0 && up < 1; if (up > was) for (const m of bay.things) { const a = risen(m, was), b = risen(m, up); if (a < 0.55 && b >= 0.55) for (let k = 0; k < 3; k++) fx.ripple(m.x, m.z, 0.8 - 0.2 * k, 1.6, 2.6, 2.8, k * 0.13); } },
    /** Everything that stands in the bay besides its still land, as round blocks: [x, z, radius, height]. */
    blocks() {
      const out = bay.things.map((t) => [t.x, t.z, 1.3 * t.size, t.y + 1.4 * t.size]); for (const k in landPool) { const p = landPool[k], spots = p.spots.filter((s) => s.wait >= 0); if (!spots.length) continue; if (!p.wide) { const q = models[k].position; p.wide = p.tall = 0; for (let i = 0; i < q.length; i += 3) { p.tall = Math.max(p.tall, q[i + 1]); if (q[i + 1] > 0.2) p.wide = Math.max(p.wide, Math.hypot(q[i], q[i + 2])); } } for (const s of spots) out.push([s.x, s.z, p.wide * s.size, s.y + p.tall * s.size]); }
      for (const f of afloat) { const [, r, h] = pieces.floats.find((q) => q[0] === f.model) || [0, 2.4, 3.6]; out.push([f.x, f.z, r * f.size, (f.y || 0) + h * f.size]); } return out;
    },
    /** Drops land outside the picture; call when the camera has moved. */
    trim() { writeLand(bay.up); },
    moveMirrors, moveLamps, moveRest, megabytes: () => shade.megabytes() + 640 * 640 * 8 / 1048576,
    /** Compiles every shader without stopping the page. */
    warm: () => Promise.all([scene, fx.flat, fx.rings].map((o) => renderer.compileAsync(o, cam))),
    dispose() { gone = true; extra?.dispose?.(); shade.dispose(); bin.forEach((x) => { if (x.index && x.index === quad.index) { x.setIndex(null); x.deleteAttribute('position'); } x.dispose?.(); }); /* the quad belongs to the painter and lives on: without this the next bay stays black */ scene.traverse((o) => o.dispose?.()); },
  };
}
